import { describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";

const { getConfigErrors } = vi.hoisted(() => ({
  getConfigErrors: vi.fn(() => []),
}));

vi.mock("utils/config/store", () => ({ getConfigErrors }));

import handler from "pages/api/validate";

describe("pages/api/validate", () => {
  it("returns an empty list when every config member loaded", async () => {
    const res = createMockRes();
    await handler({}, res);
    expect(res.body).toEqual([]);
  });

  it("returns the errors recorded while loading the config members", async () => {
    getConfigErrors.mockReturnValueOnce([{ name: "SyntaxError", config: "settings", reason: "Unexpected token" }]);

    const res = createMockRes();
    await handler({}, res);

    expect(res.body).toEqual([{ name: "SyntaxError", config: "settings", reason: "Unexpected token" }]);
  });

  it("leaves out widgets errors, which do not stop the dashboard from rendering", async () => {
    getConfigErrors.mockReturnValueOnce([
      { name: "Error", config: "widgets", reason: "boom" },
      { name: "Error", config: "docker", reason: "bad" },
    ]);

    const res = createMockRes();
    await handler({}, res);

    expect(res.body).toEqual([{ name: "Error", config: "docker", reason: "bad" }]);
  });
});
