import { describe, expect, it } from "vitest";

import normalizeGlancesData, { normalizeGlancesUptime } from "@/widgets/glances/normalize";

describe("widgets/glances/normalize", () => {
    it("returns a payload that is not a Glances 5 list response unchanged", () => {
        const list = [{ label: "cpu_thermal", value: 50 }];
        const object = { total: 1, time_since_update: 2 };
        const dataNotList = { data: "nope", _key: "name" };

        expect(normalizeGlancesData("sensors", list)).toBe(list);
        expect(normalizeGlancesData("cpu", object)).toBe(object);
        expect(normalizeGlancesData("fs", dataNotList)).toBe(dataNotList);
        expect(normalizeGlancesData("fs", null)).toBeNull();
        expect(normalizeGlancesData("fs", "text")).toBe("text");
    });

    it("unwraps the list and gives each item the key field name", () => {
        const payload = {
            data: [{ mnt_point: "/", size: 10, free: 4 }],
            time_since_update: 30,
            _key: "mnt_point",
        };

        expect(normalizeGlancesData("fs", payload)).toEqual([{ mnt_point: "/", size: 10, free: 4, key: "mnt_point" }]);
    });

    it("keeps an item's own key and leaves it out when the response names none", () => {
        expect(normalizeGlancesData("processlist", { data: [{ pid: 1, key: "pid" }], _key: "other" })).toEqual([
            { pid: 1, key: "pid" },
        ]);
        expect(normalizeGlancesData("sensors", { data: [{ label: "a" }] })).toEqual([{ label: "a" }]);
    });

    it("passes through items that are not objects", () => {
        expect(normalizeGlancesData("fs", { data: [1, null, "x", ["y"]], _key: "mnt_point" })).toEqual([
            1,
            null,
            "x",
            ["y"],
        ]);
    });

    it("sets a one second interval on the plugins that report rates", () => {
        expect(
            normalizeGlancesData("network", {
                data: [{ interface_name: "eno1", bytes_recv: 100, bytes_sent: 50 }],
                time_since_update: 5.6,
                _key: "interface_name",
            })
        ).toEqual([
            { interface_name: "eno1", bytes_recv: 100, bytes_sent: 50, key: "interface_name", time_since_update: 1 },
        ]);

        expect(
            normalizeGlancesData("diskio", {
                data: [{ disk_name: "sda", read_bytes: 1, write_bytes: 2, time_since_update: 9 }],
                _key: "disk_name",
            })
        ).toEqual([{ disk_name: "sda", read_bytes: 1, write_bytes: 2, key: "disk_name", time_since_update: 1 }]);
    });

    it("builds the nested memory object for containers", () => {
        const result = normalizeGlancesData("containers", {
            data: [
                { name: "a", memory_usage: 300, memory_inactive_file: 100 },
                { name: "b" },
                { name: "c", memory: { usage: 7, inactive_file: 2 }, memory_usage: 300 },
            ],
            _key: "name",
        });

        expect(result).toEqual([
            {
                name: "a",
                key: "name",
                memory_usage: 300,
                memory_inactive_file: 100,
                memory: { usage: 300, inactive_file: 100 },
            },
            { name: "b", key: "name", memory: { usage: 0, inactive_file: 0 } },
            { name: "c", key: "name", memory: { usage: 7, inactive_file: 2 }, memory_usage: 300 },
        ]);
    });

    it("formats the Glances 5 uptime as text", () => {
        expect(normalizeGlancesUptime({ seconds: 827 })).toBe("0:13:47");
        expect(normalizeGlancesUptime({ seconds: 86400 + 3600 + 62.9 })).toBe("1 day, 1:01:02");
        expect(normalizeGlancesUptime({ seconds: 3 * 86400 + 4 * 3600 + 5 * 60 + 6 })).toBe("3 days, 4:05:06");
        expect(normalizeGlancesUptime({ seconds: -5 })).toBe("0:00:00");
    });

    it("returns an uptime that is not a Glances 5 response unchanged", () => {
        const noSeconds = { seconds: "827" };

        expect(normalizeGlancesUptime("3 days, 4:05:06")).toBe("3 days, 4:05:06");
        expect(normalizeGlancesUptime(noSeconds)).toBe(noSeconds);
        expect(normalizeGlancesUptime(null)).toBeNull();
    });
});
