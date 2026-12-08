import { createHash } from "crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";

function sha256(input) {
  return createHash("sha256").update(input).digest("hex");
}

const { getConfigHash } = vi.hoisted(() => ({
  getConfigHash: vi.fn(() => "abcd"),
}));

vi.mock("utils/config/store", () => ({
  getConfigHash,
}));

import handler from "pages/api/hash";

describe("pages/api/hash", () => {
  const originalBuildTime = process.env["FOYER_BUILDTIME"];

  beforeEach(() => {
    vi.clearAllMocks();
    process.env["FOYER_BUILDTIME"] = originalBuildTime;
  });

  it("hashes the config hash and the build time", async () => {
    process.env["FOYER_BUILDTIME"] = "build-1";

    const res = createMockRes();
    await handler({ query: {} }, res);

    expect(res.body).toEqual({ hash: sha256("abcd" + "build-1") });
  });

  it("changes when the loaded config changes", async () => {
    const first = createMockRes();
    await handler({ query: {} }, first);

    getConfigHash.mockReturnValueOnce("efgh");
    const second = createMockRes();
    await handler({ query: {} }, second);

    expect(second.body).not.toEqual(first.body);
  });
});
