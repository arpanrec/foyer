export function getEnv(name) {
  return process.env[`FOYER_${name}`];
}

// FOYER_DATA_DIR, or /tmp/foyer when unset. Logs and other on-disk state live under it.
export function dataDir() {
  return getEnv("DATA_DIR") || "/tmp/foyer";
}

export function isAuthEnabled() {
  return process.env.FOYER_AUTH_ENABLED === "true";
}

// Frozen at module load, so map them before anything imports it
export function applyNextAuthEnv() {
  if (!process.env.NEXTAUTH_SECRET && process.env.FOYER_AUTH_SECRET) {
    process.env.NEXTAUTH_SECRET = process.env.FOYER_AUTH_SECRET;
  }
  if (!process.env.NEXTAUTH_URL && process.env.FOYER_EXTERNAL_URL) {
    process.env.NEXTAUTH_URL = process.env.FOYER_EXTERNAL_URL;
  }
}
