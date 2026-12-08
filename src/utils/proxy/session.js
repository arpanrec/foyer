import cache from "utils/cache";

// The session cached under `key`, or the one `login` creates. `login` returns undefined when it fails, which caches
// nothing. Callers that ask while a login is running share it, and `refresh` logs in again whatever is cached.
export async function cachedSession(key, login, refresh = false) {
  const session = await cache.getOrFetch(key, login, {
    type: "session",
    refresh,
    ttlMs: ({ ttlMs }) => (ttlMs === undefined ? undefined : Number.isNaN(ttlMs) ? 1 : Math.max(1, ttlMs)),
  });
  return session?.value;
}

// Forgets the session, so the next cachedSession logs in
export async function dropSession(key) {
  return cache.del(key, "session");
}
