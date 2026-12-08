import cache from "utils/cache";
import { cachedSession } from "utils/proxy/session";

// What a test can ask of the shared cache now that values only go in and out through getOrFetch

// The cached value, or undefined. Nothing is loaded or stored.
export function peek(key, type) {
  return cache.getOrFetch(key, async () => undefined, { type });
}

// Puts a login's value in place for a key, as a service proxy's login would
export function seedSession(key, value, ttlMs) {
  return cache.getOrFetch(key, async () => ({ value, ttlMs }), { type: "session", refresh: true });
}

// Puts any value in place for a key and type
export function seed(key, value, type, ttlMs) {
  return cache.getOrFetch(key, async () => value, { type, ttlMs, refresh: true });
}

// The value a service proxy's login kept under the key, or undefined
export function peekSession(key) {
  return cachedSession(key, async () => undefined);
}
