// The cache store, built on CacheableMemory from @cacheable/memory. Each entry has its own TTL, and there is no limit
// on the number or size of entries.
//
// An entry is stored under its key and its artifact type, so the same key under two types is two entries, and a whole
// type can be listed or cleared on its own. An entry without a type belongs to no type. The types:
//   image            downloaded icons, backgrounds and other images
//   feed             parsed RSS and Atom feeds
//   dashboard        the rendered dashboard payload
//   session          logins, tokens and cookies for an upstream service
//   response         an upstream service's answer to a widget request
//   image-allowlist  an address the server allowed itself, or a third party, to fetch through /api/icon-proxy
//
// getOrFetch(key, load, { type, ttlMs, refresh, label }) returns the cached value, or what `load` returns, stored for
// next time. A loader that returns undefined stores nothing, and one that throws stores nothing and passes the error
// on. Callers that ask for the same missing key while it loads share one load. `ttlMs` is milliseconds, or a function
// of the loaded value; without one the type's policy applies, and without that the entry never expires. `refresh`
// runs the loader even when a value is cached. `label` is what the debug log shows instead of the key.

import { serialize } from "node:v8";

import { CacheableMemory } from "@cacheable/memory";

import createLogger from "utils/logger";

const logger = createLogger("cache");

// How often expired entries are removed, so an entry that is never read again does not stay in the cache. The timer is
// unref'd, so it never keeps the process alive.
export const EXPIRY_CHECK_INTERVAL_MS = 60_000;
// CacheableMemory evicts the least recently used entry once it holds this many; 0 turns that off, so the cache has no
// limit on the number of entries.
export const LRU_SIZE = 0;

// An entry is live until the millisecond it expires
function isLive(item, now) {
  return item.expires === undefined || item.expires > now;
}

// The bytes a value takes once serialized, or 0 for one the serializer cannot hold, such as a function
function bytesOf(value) {
  try {
    return serialize(value).length;
  } catch {
    return 0;
  }
}

const UNTYPED = "untyped";
const SEPARATOR = "\u0000";

// The key an entry is stored under: the same key under two types is two entries
function recordKey(key, type) {
  return `${type ?? ""}${SEPARATOR}${key}`;
}

function splitKey(stored) {
  const at = stored.indexOf(SEPARATOR);
  const type = stored.slice(0, at);
  return { type: type === "" ? undefined : type, key: stored.slice(at + 1) };
}

export class MemoryCacheStore {
  memory = new CacheableMemory({
    // Values are stored as they are, never cloned, so a caller must not change what it gets back
    useClone: false,
    lruSize: LRU_SIZE,
    checkInterval: EXPIRY_CHECK_INTERVAL_MS,
  });
  loading = new Map();
  policies = new Map();

  // The live entry stored under a key, checked against this codebase's own now >= expires convention:
  // CacheableMemory's own check treats the exact expiry millisecond as still live.
  live(id) {
    const item = this.memory.getRaw(id);
    return item !== undefined && isLive(item, Date.now()) ? item : undefined;
  }

  async getOrFetch(key, load, options = {}) {
    const { type, ttlMs, refresh } = options;
    const id = recordKey(key, type);
    const label = `${type ?? UNTYPED} ${options.label ?? key}`;

    // Checked and registered synchronously, with no await in between, so two concurrent calls for the same key
    // cannot both miss this and each start their own load.
    const running = this.loading.get(id);
    if (running) {
      logger.debug("Cache load shared: %s", label);
      return await running;
    }

    // A hit is never registered as a running load, so a refresh that starts while it is being returned still loads
    if (!refresh) {
      const item = this.live(id);
      if (item?.value !== undefined) {
        logger.debug("Cache hit: %s", label);
        return item.value;
      }
    }

    logger.debug(refresh ? "Cache refresh: %s" : "Cache miss: %s", label);
    const run = {};
    const loaded = (run.promise = (async () => {
      const value = await load();
      if (value === undefined) return undefined;
      // a key that was deleted or cleared while it loaded is not brought back by the old load
      if (this.loading.get(id) !== run.promise) return value;
      const ttl =
        typeof ttlMs === "function"
          ? ttlMs(value)
          : (ttlMs ?? (type === undefined ? undefined : this.policies.get(type)?.ttlMs));
      if (ttl !== undefined && (typeof ttl !== "number" || Number.isNaN(ttl) || ttl <= 0)) {
        throw new Error("Cache timeout must be a positive number");
      }
      this.memory.set(id, value, ttl);
      return value;
    })());

    this.loading.set(id, loaded);
    try {
      return await loaded;
    } finally {
      if (this.loading.get(id) === loaded) this.loading.delete(id);
    }
  }

  async del(key, type) {
    const id = recordKey(key, type);
    this.loading.delete(id);
    const live = this.live(id) !== undefined;
    this.memory.delete(id);
    return live;
  }

  async clear(type) {
    for (const id of this.loading.keys()) {
      if (type === undefined || id.startsWith(`${type}${SEPARATOR}`)) this.loading.delete(id);
    }
    if (type === undefined) {
      this.memory.clear();
      return;
    }
    for (const id of this.memory.keys) {
      if (splitKey(id).type === type) this.memory.delete(id);
    }
  }

  // The live entries, with their type and key split out
  list(type) {
    const now = Date.now();
    return [...this.memory.items]
      .filter((item) => isLive(item, now))
      .map((item) => ({ ...splitKey(item.key), expires: item.expires, value: item.value }))
      .filter((entry) => type === undefined || entry.type === type);
  }

  async keys(type) {
    return this.list(type).map((entry) => entry.key);
  }

  async entries() {
    const now = Date.now();
    return this.list().map(({ key, type, expires, value }) => ({
      key,
      type,
      expiresInMs: expires === undefined ? undefined : Math.max(0, expires - now),
      value,
    }));
  }

  async size(type) {
    return this.list(type).length;
  }

  async setPolicy(type, policy) {
    this.policies.set(type, policy);
  }

  async policy(type) {
    return this.policies.get(type);
  }

  async stats(type) {
    const entries = this.list(type);
    return {
      hits: 0,
      misses: 0,
      entries: entries.length,
      bytes: entries.reduce((sum, entry) => sum + bytesOf(entry.value), 0),
    };
  }

  // Stops the expiry timer
  close() {
    this.memory.stopIntervalCheck();
  }
}

// Next.js bundles each route separately, so a module-level instance would be one cache per route.
const globalForCache = globalThis;
const cache = (globalForCache.__foyerCache ??= new MemoryCacheStore());

export default cache;
