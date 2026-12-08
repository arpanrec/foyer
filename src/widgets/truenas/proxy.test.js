import { beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";

const { getServiceWidget, validateWidgetData, logger, wsOptions } = vi.hoisted(() => ({
  getServiceWidget: vi.fn(),
  wsOptions: [],
  validateWidgetData: vi.fn(() => true),
  logger: { debug: vi.fn(), error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock("utils/logger", () => ({
  default: () => logger,
}));
vi.mock("utils/config/service-helpers", () => ({
  default: getServiceWidget,
}));
vi.mock("utils/proxy/validate-widget-data", () => ({
  default: validateWidgetData,
}));
vi.mock("utils/proxy/handlers/credentialed", () => ({
  default: vi.fn(),
}));
vi.mock("widgets/widgets", () => ({
  default: {
    truenas: {
      wsAPI: "{url}/websocket",
      mappings: {
        stats: { endpoint: "stats", wsMethod: "system.info" },
      },
    },
  },
}));

vi.mock("ws", () => {
  class FakeWebSocket {
    url;
    _handlers;

    constructor(url, options) {
      this.url = url;
      wsOptions.push(options);
      this._handlers = new Map();
    }
    on(event, cb) {
      const set = this._handlers.get(event) ?? new Set();
      set.add(cb);
      this._handlers.set(event, set);
      if (event === "open") {
        queueMicrotask(() => cb());
      }
    }
    off(event, cb) {
      const set = this._handlers.get(event);
      if (set) set.delete(cb);
    }
    send(payload) {
      const msg = JSON.parse(payload);
      let result = true;
      if (msg.method === "system.info") {
        result = { ok: true };
      }
      queueMicrotask(() => {
        const set = this._handlers.get("message");
        if (!set) return;
        set.forEach((cb) => cb(JSON.stringify({ id: msg.id, result })));
      });
    }
    close() {}
  }

  return { default: FakeWebSocket };
});

import truenasProxyHandler from "widgets/truenas/proxy";

describe("widgets/truenas/proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    wsOptions.length = 0;
    validateWidgetData.mockReturnValue(true);
  });

  it("uses websocket calls for v2+ and returns JSON result", async () => {
    getServiceWidget.mockResolvedValue({
      type: "truenas",
      url: "http://tn",
      version: 2,
      key: "apikey",
    });

    const req = { query: { group: "g", service: "svc", endpoint: "stats", index: "0" } };
    const res = createMockRes();

    await truenasProxyHandler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it("validates the TLS certificate by default", async () => {
    getServiceWidget.mockResolvedValue({ type: "truenas", url: "https://tn", version: 2, key: "apikey" });

    await truenasProxyHandler(
      { query: { group: "g", service: "svc", endpoint: "stats", index: "0" } },
      createMockRes(),
    );

    expect(wsOptions).toEqual([{ rejectUnauthorized: true }]);
  });

  it.each([true, "true"])("skips TLS certificate validation when ignoreTls is %j", async (ignoreTls) => {
    getServiceWidget.mockResolvedValue({
      type: "truenas",
      url: "https://tn",
      version: 2,
      key: "apikey",
      ignoreTls,
    });

    await truenasProxyHandler(
      { query: { group: "g", service: "svc", endpoint: "stats", index: "0" } },
      createMockRes(),
    );

    expect(wsOptions).toEqual([{ rejectUnauthorized: false }]);
  });
});
