// The prefix of every environment variable Foyer reads. Change it here to rename them all.
const ENV_PREFIX = "FOYER_";

// The full environment variable name for `name`: envName("DATA_DIR") is FOYER_DATA_DIR
export function envName(name) {
  return `${ENV_PREFIX}${name}`;
}

export function getEnv(name) {
  return process.env[envName(name)];
}

// Every set FOYER_* variable, keyed by its name without the prefix: FOYER_VAR_TITLE is VAR_TITLE
export function getEnvs() {
  return Object.fromEntries(
    Object.entries(process.env)
      .filter(([name, value]) => name.startsWith(ENV_PREFIX) && value !== undefined)
      .map(([name, value]) => [name.slice(ENV_PREFIX.length), value]),
  );
}

// FOYER_DATA_DIR, or /tmp/foyer when unset. Logs and other on-disk state live under it.
export function dataDir() {
  return getEnv("DATA_DIR") || "/tmp/foyer";
}

export function isAuthEnabled() {
  return getEnv("AUTH_ENABLED") === "true";
}

// Frozen at module load, so map them before anything imports it
export function applyNextAuthEnv() {
  if (!process.env.NEXTAUTH_SECRET && getEnv("AUTH_SECRET")) {
    process.env.NEXTAUTH_SECRET = getEnv("AUTH_SECRET");
  }
  if (!process.env.NEXTAUTH_URL && getEnv("EXTERNAL_URL")) {
    process.env.NEXTAUTH_URL = getEnv("EXTERNAL_URL");
  }
}
