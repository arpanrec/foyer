import { PHASE_PRODUCTION_BUILD } from "next/constants";

import { CUSTOM_FILE_MEMBERS, loadConfig, toLoadedConfig } from "utils/config/core";

// The loaded config, kept once it loads without errors. The first clean load stores it, a clean reload replaces it,
// and nothing else changes it. It sits on globalThis because Next.js bundles each route separately, so a module-level
// variable would be one config per route. Every reader here is synchronous: rendering and parsing the file are.
const STORE_KEY = Symbol.for("foyer.config");

// next build prerenders a few pages, with no config file to read
const EMPTY = toLoadedConfig({});

function currentStore() {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return EMPTY;
  const stored = globalThis[STORE_KEY];
  if (stored) return stored;
  // loadConfig never throws. A config with errors is handed to its readers but not stored, so the next read loads
  // the file again and a fixed file shows up without a reload or restart.
  const loaded = loadConfig();
  if (loaded.errors.length === 0) globalThis[STORE_KEY] = loaded;
  return loaded;
}

export function setConfigStore(values, errors = []) {
  globalThis[STORE_KEY] = toLoadedConfig(values, errors);
}

export function clearConfigStore() {
  delete globalThis[STORE_KEY];
}

// Loads the config file again. The stored config is replaced only when the whole file loads cleanly; otherwise this
// throws with every reason and the stored config stays as it was.
export function reloadConfigs() {
  const next = loadConfig();
  if (next.errors.length > 0) {
    throw new Error(next.errors.map(({ config, reason }) => `${config}: ${reason}`).join("; "));
  }
  globalThis[STORE_KEY] = next;
}

// A copy of the loaded config, so callers may change what they get
export function getConfig(name) {
  const value = currentStore().values[name];
  return value === undefined ? undefined : structuredClone(value);
}

// The source of custom.css or custom.js, empty when the config has none
export function getCustomFile(file) {
  const value = currentStore().values[CUSTOM_FILE_MEMBERS[file]];
  return typeof value === "string" ? value : "";
}

export function getConfigErrors() {
  return currentStore().errors;
}

export function getConfigHash() {
  return currentStore().hash;
}
