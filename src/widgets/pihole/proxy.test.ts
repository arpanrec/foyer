import { beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "@/test-utils/create-mock-res";

const { httpProxy, getServiceWidget, logger } = vi.hoisted(() => {
    return {
        httpProxy: vi.fn(),
        getServiceWidget: vi.fn(),
        logger: { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() },
    };
});

vi.mock("@/utils/logger", () => ({
    default: () => logger,
}));

vi.mock("@/utils/config/service-helpers", () => ({
    default: getServiceWidget,
}));

vi.mock("@/utils/proxy/http", () => ({
    httpProxy,
}));

vi.mock("@/widgets/widgets", () => ({
    default: {
        pihole: {
            apiv5: "{url}/{endpoint}",
            api: "{url}/{endpoint}",
        },
    },
}));

import { peekSession, seedSession } from "@/test-utils/cache";
import cache from "@/utils/cache";
import piholeProxyHandler from "@/widgets/pihole/proxy";

describe("widgets/pihole/proxy", () => {
    beforeEach(async () => {
        vi.clearAllMocks();
        await cache.clear();
    });

    it("proxies Pi-hole v5 via apiv5 summaryRaw and returns raw data", async () => {
        getServiceWidget.mockResolvedValue({ type: "pihole", version: 5, url: "http://pi" });
        httpProxy.mockResolvedValue([200, "application/json", '{"ok":true}']);

        const req = { query: { group: "g", service: "svc", index: "0" } };
        const res = createMockRes();

        await piholeProxyHandler(req, res);

        expect(httpProxy).toHaveBeenCalledWith("http://pi/summaryRaw");
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.send).toHaveBeenCalledWith('{"ok":true}');
    });

    it("proxies Pi-hole v6 without auth when key is missing", async () => {
        getServiceWidget.mockResolvedValue({ type: "pihole", version: 6, url: "http://pi" });
        httpProxy.mockResolvedValue([
            200,
            "application/json",
            JSON.stringify({
                gravity: { domains_being_blocked: 123 },
                queries: { blocked: 4, percent_blocked: 5.5, total: 99 },
            }),
        ]);

        const req = { query: { group: "g", service: "svc", index: "0" } };
        const res = createMockRes();

        await piholeProxyHandler(req, res);

        expect(httpProxy).toHaveBeenCalledWith("http://pi/stats/summary", {
            headers: { "Content-Type": "application/json" },
        });
        expect(res.statusCode).toBe(200);
        expect(res.body).toEqual({
            domains_being_blocked: 123,
            ads_blocked_today: 4,
            ads_percentage_today: 5.5,
            dns_queries_today: 99,
        });
    });

    it("returns 500 when key is provided but login fails and no SID is cached", async () => {
        getServiceWidget.mockResolvedValue({ type: "pihole", version: 6, url: "http://pi", key: "pw" });
        httpProxy.mockResolvedValueOnce([401, "application/json", JSON.stringify({ session: null })]);

        const req = { query: { group: "g", service: "svc", index: "0" } };
        const res = createMockRes();

        await piholeProxyHandler(req, res);

        expect(res.statusCode).toBe(500);
        expect(res.body).toEqual({ error: "Failed to authenticate with Pi-hole" });
    });

    it("logs in and uses X-FTL-SID header for Pi-hole v6 when key is provided", async () => {
        getServiceWidget.mockResolvedValue({ type: "pihole", version: 6, url: "http://pi", key: "pw" });
        httpProxy
            .mockResolvedValueOnce([
                200,
                "application/json",
                JSON.stringify({ session: { sid: "sid123", validity: 1000 } }),
            ])
            .mockResolvedValueOnce([
                200,
                "application/json",
                JSON.stringify({
                    gravity: { domains_being_blocked: 1 },
                    queries: { blocked: 2, percent_blocked: 3, total: 4 },
                }),
            ]);

        const req = { query: { group: "g", service: "svc", index: "0" } };
        const res = createMockRes<{ dns_queries_today: number }>();

        await piholeProxyHandler(req, res);

        // First call: login endpoint
        expect(httpProxy).toHaveBeenNthCalledWith(
            1,
            "http://pi/auth",
            expect.objectContaining({
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ password: "pw" }),
            })
        );

        // Second call: stats/summary with SID header
        expect(httpProxy).toHaveBeenNthCalledWith(
            2,
            "http://pi/stats/summary",
            expect.objectContaining({
                headers: { "Content-Type": "application/json", "X-FTL-SID": "sid123" },
            })
        );

        expect(res.statusCode).toBe(200);
        expect(res.body.dns_queries_today).toBe(4);
    });

    it("logs in again and retries once when the cached SID is rejected", async () => {
        getServiceWidget.mockResolvedValue({ type: "pihole", version: 6, url: "http://pi", key: "pw" });
        await seedSession("piholeProxyHandler__sessionSID.svc", "stale");
        httpProxy
            .mockResolvedValueOnce([401, "application/json", JSON.stringify({ error: { key: "unauthorized" } })])
            .mockResolvedValueOnce([
                200,
                "application/json",
                JSON.stringify({ session: { sid: "fresh", validity: 1000 } }),
            ])
            .mockResolvedValueOnce([
                200,
                "application/json",
                JSON.stringify({
                    gravity: { domains_being_blocked: 1 },
                    queries: { blocked: 2, percent_blocked: 3, total: 4 },
                }),
            ]);

        const req = { query: { group: "g", service: "svc", index: "0" } };
        const res = createMockRes<{ dns_queries_today: number }>();

        await piholeProxyHandler(req, res);

        expect(httpProxy).toHaveBeenCalledTimes(3);
        expect(httpProxy).toHaveBeenNthCalledWith(
            1,
            "http://pi/stats/summary",
            expect.objectContaining({ headers: expect.objectContaining({ "X-FTL-SID": "stale" }) })
        );
        expect(httpProxy).toHaveBeenNthCalledWith(2, "http://pi/auth", expect.objectContaining({ method: "POST" }));
        expect(httpProxy).toHaveBeenNthCalledWith(
            3,
            "http://pi/stats/summary",
            expect.objectContaining({ headers: expect.objectContaining({ "X-FTL-SID": "fresh" }) })
        );
        expect(logger.info).toHaveBeenCalledWith(
            "Pi-hole API rejected the session for service '%s', logging in again",
            "svc"
        );
        expect(res.statusCode).toBe(200);
        expect(res.body.dns_queries_today).toBe(4);
        expect(await peekSession("piholeProxyHandler__sessionSID.svc")).toBe("fresh");
    });

    it("returns 500 and drops the stale SID when logging in again fails", async () => {
        getServiceWidget.mockResolvedValue({ type: "pihole", version: 6, url: "http://pi", key: "pw" });
        await seedSession("piholeProxyHandler__sessionSID.svc", "stale");
        httpProxy
            .mockResolvedValueOnce([403, "application/json", JSON.stringify({ error: { key: "unauthorized" } })])
            .mockResolvedValueOnce([401, "application/json", JSON.stringify({ session: { valid: false } })]);

        const req = { query: { group: "g", service: "svc", index: "0" } };
        const res = createMockRes();

        await piholeProxyHandler(req, res);

        expect(httpProxy).toHaveBeenCalledTimes(2);
        expect(res.statusCode).toBe(500);
        expect(res.body).toEqual({ error: "Failed to authenticate with Pi-hole" });
        expect(await peekSession("piholeProxyHandler__sessionSID.svc")).toBeUndefined();
    });

    it("retries only once when the new SID is rejected too", async () => {
        getServiceWidget.mockResolvedValue({ type: "pihole", version: 6, url: "http://pi", key: "pw" });
        await seedSession("piholeProxyHandler__sessionSID.svc", "stale");
        httpProxy
            .mockResolvedValueOnce([401, "application/json", "{}"])
            .mockResolvedValueOnce([
                200,
                "application/json",
                JSON.stringify({ session: { sid: "fresh", validity: 1000 } }),
            ])
            .mockResolvedValueOnce([401, "application/json", "{}"]);

        const req = { query: { group: "g", service: "svc", index: "0" } };
        const res = createMockRes();

        await piholeProxyHandler(req, res);

        expect(httpProxy).toHaveBeenCalledTimes(3);
        expect(res.statusCode).toBe(401);
        expect(res.body).toEqual({ error: "Pi-Hole API Error", data: "{}" });
    });

    it("does not try to log in on a 401 when no key is configured", async () => {
        getServiceWidget.mockResolvedValue({ type: "pihole", version: 6, url: "http://pi" });
        httpProxy.mockResolvedValueOnce([401, "application/json", "{}"]);

        const req = { query: { group: "g", service: "svc", index: "0" } };
        const res = createMockRes();

        await piholeProxyHandler(req, res);

        expect(httpProxy).toHaveBeenCalledTimes(1);
        expect(res.statusCode).toBe(401);
    });
});
