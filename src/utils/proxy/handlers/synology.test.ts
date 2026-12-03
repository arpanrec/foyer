import { beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "@/test-utils/create-mock-res";
import type { ApiResponse } from "@/types/api";

const { httpProxy, getServiceWidget, logger } = vi.hoisted(() => {
    return {
        httpProxy: vi.fn(),
        getServiceWidget: vi.fn(),
        logger: { debug: vi.fn(), warn: vi.fn(), info: vi.fn(), error: vi.fn() },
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
        synology: {
            api: "{url}/webapi/{cgiPath}?api={apiName}&version={maxVersion}&method={apiMethod}",
            mappings: {
                download: { apiName: "SYNO.DownloadStation2.Task", apiMethod: "list" },
            },
        },
    },
}));

import cache from "@/utils/cache";
import synologyProxyHandler from "@/utils/proxy/handlers/synology";

describe("utils/proxy/handlers/synology", () => {
    beforeEach(async () => {
        vi.clearAllMocks();
        await cache.clear();
    });

    it("returns 400 when group/service are missing", async () => {
        const req = { query: { endpoint: "download", index: "0" } };
        const res = createMockRes();

        await synologyProxyHandler(req, res as ApiResponse);

        expect(res.statusCode).toBe(400);
        expect(res.body).toEqual({ error: "Invalid proxy service type" });
    });

    it("returns 400 when the widget cannot be resolved", async () => {
        getServiceWidget.mockResolvedValue(false);

        const req = { query: { group: "g", service: "svc", endpoint: "download", index: "0" } };
        const res = createMockRes();

        await synologyProxyHandler(req, res as ApiResponse);

        expect(res.statusCode).toBe(400);
        expect(res.body).toEqual({ error: "Invalid proxy service type" });
    });

    it("returns 403 when the endpoint is not mapped", async () => {
        getServiceWidget.mockResolvedValue({ type: "synology", url: "http://nas", username: "u", password: "p" });

        const req = { query: { group: "g", service: "svc", endpoint: "nope", index: "0" } };
        const res = createMockRes();

        await synologyProxyHandler(req, res as ApiResponse);

        expect(res.statusCode).toBe(403);
        expect(res.body).toEqual({ error: "Service does not support API calls" });
    });

    it("calls the mapped API when api info is available and success is true", async () => {
        getServiceWidget.mockResolvedValue({ type: "synology", url: "http://nas", username: "u", password: "p" });

        httpProxy
            // info query
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(
                    JSON.stringify({ data: { "SYNO.DownloadStation2.Task": { path: "entry.cgi", maxVersion: 2 } } })
                ),
            ])
            // api call
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(JSON.stringify({ success: true, data: { ok: true } })),
            ]);

        const req = { query: { group: "g", service: "svc", endpoint: "download", index: "0" } };
        const res = createMockRes<Buffer>();

        await synologyProxyHandler(req, res as ApiResponse);

        expect(httpProxy).toHaveBeenCalledTimes(2);
        expect(httpProxy.mock.calls[1]![0]).toContain("/webapi/entry.cgi?api=SYNO.DownloadStation2.Task");
        expect(res.statusCode).toBe(200);
        expect(JSON.parse(res.body.toString()).data.ok).toBe(true);
    });

    it("caches api info lookups to avoid repeated query calls", async () => {
        getServiceWidget.mockResolvedValue({ type: "synology", url: "http://nas", username: "u", password: "p" });

        httpProxy
            // first call info query
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(
                    JSON.stringify({ data: { "SYNO.DownloadStation2.Task": { path: "entry.cgi", maxVersion: 2 } } })
                ),
            ])
            // first call api
            .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify({ success: true }))])
            // second call api only (info should be cached)
            .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify({ success: true }))]);

        const req = { query: { group: "g", service: "svc", endpoint: "download", index: "0" } };
        const res1 = createMockRes();
        const res2 = createMockRes();

        await synologyProxyHandler(req, res1 as ApiResponse);
        await synologyProxyHandler(req, res2 as ApiResponse);

        expect(httpProxy).toHaveBeenCalledTimes(3);
        // second invocation should not re-fetch api info
        expect(httpProxy.mock.calls[2]![0]).toContain("/webapi/entry.cgi?api=SYNO.DownloadStation2.Task");
    });

    it("asks for api info once per call when the answer has no version, and does not cache it", async () => {
        getServiceWidget.mockResolvedValue({ type: "synology", url: "http://nas", username: "u", password: "p" });
        httpProxy.mockResolvedValue([
            200,
            "application/json",
            Buffer.from(JSON.stringify({ data: { "SYNO.DownloadStation2.Task": { path: "entry.cgi" } } })),
        ]);

        const req = { query: { group: "g", service: "svc", endpoint: "download", index: "0" } };
        const first = createMockRes();
        await synologyProxyHandler(req, first as ApiResponse);
        expect(first.statusCode).toBe(400);
        expect(httpProxy).toHaveBeenCalledTimes(1);

        await synologyProxyHandler(req, createMockRes() as ApiResponse);
        expect(httpProxy).toHaveBeenCalledTimes(2);
    });

    it("returns non-200 proxy responses as plain text", async () => {
        getServiceWidget.mockResolvedValue({ type: "synology", url: "http://nas", username: "u", password: "p" });

        httpProxy
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(
                    JSON.stringify({ data: { "SYNO.DownloadStation2.Task": { path: "entry.cgi", maxVersion: 2 } } })
                ),
            ])
            .mockResolvedValueOnce([503, "text/html", Buffer.from("nope")]);

        const req = { query: { group: "g", service: "svc", endpoint: "download", index: "0" } };
        const res = createMockRes();

        await synologyProxyHandler(req, res as ApiResponse);

        expect(res.headers["Content-Type"]).toBe("text/plain; charset=utf-8");
        expect(res.statusCode).toBe(503);
        expect(res.body).toEqual(Buffer.from("nope"));
    });

    it("returns 400 when the API name is unrecognized", async () => {
        getServiceWidget.mockResolvedValue({ type: "synology", url: "http://nas", username: "u", password: "p" });

        httpProxy.mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify({ data: {} }))]);

        const req = { query: { group: "g", service: "svc", endpoint: "download", index: "0" } };
        const res = createMockRes();

        await synologyProxyHandler(req, res as ApiResponse);

        expect(res.statusCode).toBe(400);
        expect(res.body).toEqual({ error: "Unrecognized API name: SYNO.DownloadStation2.Task" });
    });

    it("logs a warning when API info returns invalid JSON and treats the API name as unrecognized", async () => {
        getServiceWidget.mockResolvedValue({ type: "synology", url: "http://nas", username: "u", password: "p" });

        httpProxy.mockResolvedValueOnce([200, "application/json", Buffer.from("{not json")]);

        const req = { query: { group: "g", service: "svc", endpoint: "download", index: "0" } };
        const res = createMockRes();

        await synologyProxyHandler(req, res as ApiResponse);

        expect(logger.warn).toHaveBeenCalled();
        expect(res.statusCode).toBe(400);
        expect(res.body).toEqual({ error: "Unrecognized API name: SYNO.DownloadStation2.Task" });
    });

    it("returns a generic authentication error when login fails", async () => {
        getServiceWidget.mockResolvedValue({ type: "synology", url: "http://nas", username: "u", password: "p" });

        httpProxy
            // info query for mapping api name
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(
                    JSON.stringify({
                        data: {
                            "SYNO.DownloadStation2.Task": { path: "entry.cgi", maxVersion: 2 },
                            "SYNO.API.Auth": { path: "auth.cgi", maxVersion: 7 },
                        },
                    })
                ),
            ])
            // api call returns success false -> triggers login
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(JSON.stringify({ success: false, error: { code: 106 } })),
            ])
            // info query for auth api name
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(JSON.stringify({ data: { "SYNO.API.Auth": { path: "auth.cgi", maxVersion: 7 } } })),
            ])
            // login returns success false with 2fa-required code
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(JSON.stringify({ success: false, error: { code: 403 } })),
            ]);

        const req = { query: { group: "g", service: "svc", endpoint: "download", index: "0" } };
        const res = createMockRes();

        await synologyProxyHandler(req, res as ApiResponse);

        expect(res.statusCode).toBe(500);
        expect(res.body).toEqual({ code: 403, error: "Authentication failed, check the DSM logs for details." });
        expect(logger.warn).toHaveBeenCalledWith("Unable to login to %s.  Code: %d", "http://nas/webapi/auth.cgi", 403);
    });

    it("handles non-200 login responses and surfaces a synology error code", async () => {
        getServiceWidget.mockResolvedValue({ type: "synology", url: "http://nas", username: "u", password: "p" });

        httpProxy
            // info query for mapping api name
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(
                    JSON.stringify({
                        data: {
                            "SYNO.DownloadStation2.Task": { path: "entry.cgi", maxVersion: 2 },
                            "SYNO.API.Auth": { path: "auth.cgi", maxVersion: 7 },
                        },
                    })
                ),
            ])
            // api call returns success false -> triggers login
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(JSON.stringify({ success: false, error: { code: 106 } })),
            ])
            // info query for auth api name
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(JSON.stringify({ data: { "SYNO.API.Auth": { path: "auth.cgi", maxVersion: 7 } } })),
            ])
            // login is non-200 => login() returns early
            .mockResolvedValueOnce([
                503,
                "application/json",
                Buffer.from(JSON.stringify({ success: false, error: { code: 103 } })),
            ]);

        const req = { query: { group: "g", service: "svc", endpoint: "download", index: "0" } };
        const res = createMockRes();

        await synologyProxyHandler(req, res as ApiResponse);

        expect(res.statusCode).toBe(500);
        expect(res.body).toEqual({ code: 103, error: "The requested method does not exist." });
    });

    it("attempts login and retries when the initial response is unsuccessful", async () => {
        getServiceWidget.mockResolvedValue({ type: "synology", url: "http://nas", username: "u", password: "p" });

        httpProxy
            // info query for mapping api name
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(
                    JSON.stringify({
                        data: {
                            "SYNO.DownloadStation2.Task": { path: "entry.cgi", maxVersion: 2 },
                            "SYNO.API.Auth": { path: "auth.cgi", maxVersion: 7 },
                        },
                    })
                ),
            ])
            // api call returns success false
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(JSON.stringify({ success: false, error: { code: 106 } })),
            ])
            // info query for auth api name
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(JSON.stringify({ data: { "SYNO.API.Auth": { path: "auth.cgi", maxVersion: 7 } } })),
            ])
            // login success
            .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify({ success: true }))])
            // retry still fails
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(JSON.stringify({ success: false, error: { code: 106 } })),
            ]);

        const req = { query: { group: "g", service: "svc", endpoint: "download", index: "0" } };
        const res = createMockRes();

        await synologyProxyHandler(req, res as ApiResponse);

        expect(res.statusCode).toBe(500);
        expect(res.body).toEqual({ code: 106, error: "Session timeout." });
    });

    function mockLoginFlow(authInfo: unknown = { data: { "SYNO.API.Auth": { path: "auth.cgi", maxVersion: 7 } } }) {
        httpProxy
            // info query for mapping api name
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(
                    JSON.stringify({
                        data: {
                            "SYNO.DownloadStation2.Task": { path: "entry.cgi", maxVersion: 2 },
                            "SYNO.API.Auth": { path: "auth.cgi", maxVersion: 7 },
                        },
                    })
                ),
            ])
            // api call returns success false -> triggers login
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(JSON.stringify({ success: false, error: { code: 106 } })),
            ])
            // info query for auth api name
            .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify(authInfo))])
            // login success
            .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify({ success: true }))])
            // retry succeeds
            .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify({ success: true, data: {} }))]);
    }

    it("url-encodes the username and password in the login request", async () => {
        getServiceWidget.mockResolvedValue({
            type: "synology",
            url: "http://nas",
            username: "us&er",
            password: "p&a+s s#%{url}",
        });
        mockLoginFlow();

        const req = { query: { group: "g", service: "svc", endpoint: "download", index: "0" } };
        const res = createMockRes();

        await synologyProxyHandler(req, res as ApiResponse);

        const loginUrl = String(httpProxy.mock.calls[3]![0]);
        const params = new URL(loginUrl).searchParams;
        expect(params.get("account")).toBe("us&er");
        expect(params.get("passwd")).toBe("p&a+s s#%{url}");
        expect(loginUrl).toContain("&account=us%26er&passwd=p%26a%2Bs%20s%23%25%7Burl%7D&");
    });

    it("sends empty credentials to the default auth path when the widget has none and DSM omits the auth API", async () => {
        getServiceWidget.mockResolvedValue({ type: "synology", url: "http://nas" });
        mockLoginFlow({ data: {} });

        const req = { query: { group: "g", service: "svc", endpoint: "download", index: "0" } };
        const res = createMockRes();

        await synologyProxyHandler(req, res as ApiResponse);

        const loginUrl = String(httpProxy.mock.calls[3]![0]);
        expect(loginUrl).toContain("http://nas/webapi/entry.cgi?api=SYNO.API.Auth&version=7&");
        expect(loginUrl).toContain("&account=&passwd=&");
    });

    it.each([
        [102, "The requested API does not exist."],
        [104, "The requested version does not support the functionality."],
        [105, "The logged in session does not have permission."],
        [107, "Session interrupted by duplicated login."],
        [119, "Invalid session or SID not found."],
    ])("maps synology error code %s to a friendly error", async (code, expected) => {
        getServiceWidget.mockResolvedValue({ type: "synology", url: "http://nas", username: "u", password: "p" });

        httpProxy
            // info query for mapping api name
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(
                    JSON.stringify({
                        data: {
                            "SYNO.DownloadStation2.Task": { path: "entry.cgi", maxVersion: 2 },
                            "SYNO.API.Auth": { path: "auth.cgi", maxVersion: 7 },
                        },
                    })
                ),
            ])
            // api call returns success false -> triggers login
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(JSON.stringify({ success: false, error: { code } })),
            ])
            // info query for auth api name
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(JSON.stringify({ data: { "SYNO.API.Auth": { path: "auth.cgi", maxVersion: 7 } } })),
            ])
            // login success
            .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify({ success: true }))])
            // retry still fails with the same code
            .mockResolvedValueOnce([
                200,
                "application/json",
                Buffer.from(JSON.stringify({ success: false, error: { code } })),
            ]);

        const req = { query: { group: "g", service: "svc", endpoint: "download", index: "0" } };
        const res = createMockRes();

        await synologyProxyHandler(req, res as ApiResponse);

        expect(res.statusCode).toBe(500);
        expect(res.body).toEqual({ code, error: expected });
    });
});
