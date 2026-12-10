import { afterEach, describe, expect, it, vi } from "vitest";

import { dataDir, envName, getEnv, getEnvs, isAuthEnabled } from "utils/env";

describe("utils/env", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("reads FOYER_* variables", () => {
    vi.stubEnv("FOYER_ALLOWED_HOSTS", "foyer.example");

    expect(getEnv("ALLOWED_HOSTS")).toBe("foyer.example");
  });

  it("returns undefined when unset", () => {
    vi.stubEnv("FOYER_UNSET_FOR_TEST", undefined);

    expect(getEnv("UNSET_FOR_TEST")).toBeUndefined();
  });

  it("builds the full name of a variable", () => {
    expect(envName("DATA_DIR")).toBe("FOYER_DATA_DIR");
  });

  it("lists the set FOYER_* variables without their prefix", () => {
    vi.stubEnv("FOYER_VAR_ENVS_TEST", "value");
    vi.stubEnv("FOYER_ENVS_TEST_UNSET", undefined);
    vi.stubEnv("OTHER_ENVS_TEST", "other");

    const envs = getEnvs();

    expect(envs.VAR_ENVS_TEST).toBe("value");
    expect(envs).not.toHaveProperty("ENVS_TEST_UNSET");
    expect(envs).not.toHaveProperty("OTHER_ENVS_TEST");
    expect(Object.keys(envs).some((name) => name.startsWith("FOYER_"))).toBe(false);
  });

  it("enables auth from FOYER_AUTH_ENABLED", () => {
    vi.stubEnv("FOYER_AUTH_ENABLED", "true");
    expect(isAuthEnabled()).toBe(true);

    vi.stubEnv("FOYER_AUTH_ENABLED", "false");
    expect(isAuthEnabled()).toBe(false);
  });

  it("defaults dataDir to /tmp/foyer unless FOYER_DATA_DIR is set", () => {
    vi.stubEnv("FOYER_DATA_DIR", undefined);
    expect(dataDir()).toBe("/tmp/foyer");

    vi.stubEnv("FOYER_DATA_DIR", "/var/lib/foyer");
    expect(dataDir()).toBe("/var/lib/foyer");
  });
});
