// `getConfig` returns `unknown`; these are the shapes the config loaders narrow it to.

export function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// The key and value of a single-key config object such as `{ "Group name": [...] }`; undefined when it is empty
export function firstEntry(record) {
  return Object.entries(record)[0];
}
