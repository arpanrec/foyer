// A query parameter repeated in the URL arrives as an array; the first value wins
export function firstQueryValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

// A cache duration in minutes, left undefined so the callee's default applies
export function numericQueryValue(value) {
  const first = firstQueryValue(value);
  return first === undefined ? undefined : Number(first);
}
