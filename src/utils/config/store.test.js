import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { loadConfig } = vi.hoisted(() => ({ loadConfig: vi.fn() }));

vi.mock("utils/config/core", async (importOriginal) => ({
  ...(await importOriginal()),
  loadConfig,
}));

import { toLoadedConfig } from "utils/config/core";
import {
  clearConfigStore,
  getConfig,
  getConfigErrors,
  getConfigHash,
  getCustomFile,
  reloadConfigs,
  setConfigStore,
} from "utils/config/store";

const broken = { config: "file", name: "SyntaxError", reason: "CommaExpected at line 2, column 1" };

describe("utils/config/store", () => {
  const originalPhase = process.env["NEXT_PHASE"];

  beforeEach(() => {
    clearConfigStore();
    vi.clearAllMocks();
    loadConfig.mockReturnValue(toLoadedConfig({ settings: { title: "one" }, customCss: "body{}" }));
  });

  afterEach(() => {
    clearConfigStore();
    if (originalPhase === undefined) delete process.env["NEXT_PHASE"];
    else process.env["NEXT_PHASE"] = originalPhase;
  });

  it("loads the config on the first read and keeps it", () => {
    expect(loadConfig).not.toHaveBeenCalled();

    expect(getConfig("settings")).toEqual({ title: "one" });
    expect(getConfig("services")).toBeUndefined();
    expect(getCustomFile("custom.css")).toBe("body{}");
    expect(getCustomFile("custom.js")).toBe("");
    expect(getConfigErrors()).toEqual([]);
    expect(getConfigHash()).toMatch(/^[0-9a-f]{64}$/);

    expect(loadConfig).toHaveBeenCalledOnce();
  });

  it("hands out a copy each reader may change", () => {
    getConfig("settings").title = "changed";

    expect(getConfig("settings")).toEqual({ title: "one" });
  });

  it("hands out a config that failed to load without storing it, so the next read loads the file again", () => {
    loadConfig.mockReturnValue(toLoadedConfig({}, [broken]));

    expect(getConfigErrors()).toEqual([broken]);
    expect(getConfig("settings")).toBeUndefined();
    expect(loadConfig).toHaveBeenCalledTimes(2);

    loadConfig.mockReturnValue(toLoadedConfig({ settings: { title: "fixed" } }));

    expect(getConfigErrors()).toEqual([]);
    expect(getConfig("settings")).toEqual({ title: "fixed" });
    expect(loadConfig).toHaveBeenCalledTimes(3);
  });

  it("does not store a config whose members failed, but hands out the members that loaded", () => {
    const memberError = { config: "customCss", name: "Error", reason: "customCss must be a string, not a number" };
    loadConfig.mockReturnValue(toLoadedConfig({ settings: { title: "one" } }, [memberError]));

    expect(getConfig("settings")).toEqual({ title: "one" });
    expect(getConfigErrors()).toEqual([memberError]);
  });

  it("replaces the config on a clean reload", () => {
    const before = getConfigHash();
    loadConfig.mockReturnValue(toLoadedConfig({ settings: { title: "two" } }));

    reloadConfigs();

    expect(getConfig("settings")).toEqual({ title: "two" });
    expect(getConfigHash()).not.toBe(before);
  });

  it("keeps the config and throws every reason when a reload finds errors", () => {
    const before = getConfigHash();
    loadConfig.mockReturnValue(
      toLoadedConfig({ settings: { title: "two" } }, [
        broken,
        { config: "customCss", name: "Error", reason: "customCss must be a string, not a number" },
      ]),
    );

    expect(() => reloadConfigs()).toThrow(
      "file: CommaExpected at line 2, column 1; customCss: customCss must be a string, not a number",
    );
    expect(getConfig("settings")).toEqual({ title: "one" });
    expect(getConfigHash()).toBe(before);
  });

  it("loads nothing while next build prerenders pages", () => {
    process.env["NEXT_PHASE"] = PHASE_PRODUCTION_BUILD;

    expect(getConfig("settings")).toBeUndefined();
    expect(getConfigErrors()).toEqual([]);
    expect(loadConfig).not.toHaveBeenCalled();
  });

  it("stores values set directly, as tests do", () => {
    setConfigStore({ settings: { layout: [{ A: {} }] } });

    expect(getConfig("settings")).toEqual({ layout: { A: {} } });
    expect(loadConfig).not.toHaveBeenCalled();
  });
});
