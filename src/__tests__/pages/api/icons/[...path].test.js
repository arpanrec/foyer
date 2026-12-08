import { beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";

const { getIcon } = vi.hoisted(() => ({ getIcon: vi.fn() }));

vi.mock("utils/icons", () => ({ DEFAULT_MAX_AGE_SECONDS: 86400, getIcon }));

import handler from "pages/api/icons/[...path]";

describe("pages/api/icons/[...path]", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends the icon with its content type and a restrictive CSP", async () => {
    getIcon.mockResolvedValue({ body: Buffer.from("<svg/>"), contentType: "image/svg+xml" });

    const res = createMockRes();
    await handler({ query: { path: ["mdi", "home.svg"] } }, res);

    expect(getIcon).toHaveBeenCalledWith(["mdi", "home.svg"], false);
    expect(res.headers["Content-Type"]).toBe("image/svg+xml");
    expect(res.headers["Content-Security-Policy"]).toContain("sandbox");
    expect(res.headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(res.body).toEqual(Buffer.from("<svg/>"));
  });

  it("downloads the icon again for a request with Cache-Control: no-cache", async () => {
    getIcon.mockResolvedValue({ body: Buffer.from("<svg/>"), contentType: "image/svg+xml" });

    await handler({ query: { path: ["mdi", "home.svg"] }, headers: { "cache-control": "no-cache" } }, createMockRes());

    expect(getIcon).toHaveBeenCalledWith(["mdi", "home.svg"], true);
  });

  it("answers 404 when the icon does not exist", async () => {
    getIcon.mockResolvedValue(undefined);

    const res = createMockRes();
    await handler({ query: { path: ["mdi", "nope.svg"] } }, res);

    expect(res.statusCode).toBe(404);
  });

  it("passes a single path segment as a one-item list", async () => {
    getIcon.mockResolvedValue(undefined);

    const res = createMockRes();
    await handler({ query: { path: "favicon.svg" } }, res);

    expect(getIcon).toHaveBeenCalledWith(["favicon.svg"], false);
    expect(res.statusCode).toBe(404);
  });

  it("answers 404 without a path", async () => {
    getIcon.mockResolvedValue(undefined);

    const res = createMockRes();
    await handler({ query: {} }, res);

    expect(getIcon).toHaveBeenCalledWith([], false);
    expect(res.statusCode).toBe(404);
  });
});
