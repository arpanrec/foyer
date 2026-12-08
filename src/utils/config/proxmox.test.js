import { describe, expect, it, vi } from "vitest";

const { fs, yaml, config, checkAndCopyConfig } = vi.hoisted(() => ({
  fs: {
    readFileSync: vi.fn(() => "proxmox-yaml"),
  },
  yaml: {
    load: vi.fn(),
  },
  config: {
    CONF_DIR: "/conf",
    substituteEnvironmentVars: vi.fn((s) => s),
  },
  checkAndCopyConfig: vi.fn(),
}));

vi.mock("fs", () => ({
  readFileSync: fs.readFileSync,
}));

vi.mock("utils/config/store", () => ({ getConfig: yaml.load }));

vi.mock("utils/config/config", () => ({
  default: checkAndCopyConfig,
  ...config,
}));

import { getProxmoxConfig } from "./proxmox";

describe("utils/config/proxmox", () => {
  it("reads the proxmox config member", () => {
    yaml.load.mockReturnValueOnce({ pve: { url: "http://pve" } });

    expect(getProxmoxConfig()).toEqual({ pve: { url: "http://pve" } });
    expect(yaml.load).toHaveBeenCalledWith("proxmox");
  });
});
