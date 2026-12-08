import { beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";

const { credentialedProxyHandler } = vi.hoisted(() => ({
  credentialedProxyHandler: vi.fn(),
}));

vi.mock("utils/proxy/handlers/credentialed", () => ({
  default: credentialedProxyHandler,
}));

import glancesProxyHandler from "widgets/glances/proxy";

function request(endpoint) {
  return { query: { group: "g", service: "s", ...(endpoint === undefined ? {} : { endpoint }) } };
}

describe("widgets/glances/proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    credentialedProxyHandler.mockResolvedValue("sent");
  });

  it("proxies older API versions without a map", async () => {
    const res = createMockRes();

    for (const endpoint of ["3/cpu", "4/containers", ["4/fs"], undefined, "cpu"]) {
      const req = request(endpoint);
      await expect(glancesProxyHandler(req, res)).resolves.toBe("sent");
      expect(credentialedProxyHandler).toHaveBeenLastCalledWith(req, res);
    }
  });

  it("reshapes the response of API version 5 and later", async () => {
    const res = createMockRes();

    for (const endpoint of ["5/containers", ["12/containers"]]) {
      const req = request(endpoint);
      await expect(glancesProxyHandler(req, res)).resolves.toBe("sent");

      expect(credentialedProxyHandler).toHaveBeenLastCalledWith(req, res, expect.any(Function));
      const map = credentialedProxyHandler.mock.lastCall[2];
      const body = Buffer.from(
        JSON.stringify({ data: [{ name: "a", memory_usage: 3, memory_inactive_file: 1 }], _key: "name" }),
      );

      expect(map(body)).toEqual([
        {
          name: "a",
          key: "name",
          memory_usage: 3,
          memory_inactive_file: 1,
          memory: { usage: 3, inactive_file: 1 },
        },
      ]);
    }
  });

  it("leaves a version 5 response that is not a list as it is", async () => {
    const req = request("5/cpu");
    await glancesProxyHandler(req, createMockRes());

    const map = credentialedProxyHandler.mock.lastCall[2];

    expect(map(Buffer.from(JSON.stringify({ total: 4 })))).toEqual({ total: 4 });
  });
});
