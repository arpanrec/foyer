// Glances 5 changed the shape of its list plugins (containers, fs, diskio, network, sensors, gpu,
// processlist): the list sits under `data` in an object that also carries the name of each item's
// identifying field (`_key`). The widgets read the Glances 4 shape, a bare list whose items carry
// `key` themselves, so the server reshapes a Glances 5 response into it.

// Plugins whose byte counters Glances 5 reports as a rate per second. The widgets divide those
// counters by `time_since_update`, so each item gets an interval of one second.
const RATE_PLUGINS = new Set(["diskio", "network"]);

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function numberOrZero(value: unknown): number {
    return typeof value === "number" ? value : 0;
}

/**
 * Reshapes a Glances 5 list plugin response into the Glances 4 shape the widgets read.
 *
 * @param plugin The Glances plugin the response came from, such as `containers` or `network`.
 * @param payload The parsed response body.
 * @returns The list of items for a Glances 5 list response, or the payload unchanged for anything else.
 */
export default function normalizeGlancesData(plugin: string, payload: unknown): unknown {
    if (!isRecord(payload) || !Array.isArray(payload["data"])) {
        return payload;
    }

    const key = payload["_key"];

    return payload["data"].map((item: unknown) => {
        if (!isRecord(item)) {
            return item;
        }

        const normalized: Record<string, unknown> = { ...item };

        if (typeof key === "string" && normalized["key"] === undefined) {
            normalized["key"] = key;
        }

        if (RATE_PLUGINS.has(plugin)) {
            normalized["time_since_update"] = 1;
        }

        if (plugin === "containers" && !isRecord(normalized["memory"])) {
            normalized["memory"] = {
                usage: numberOrZero(normalized["memory_usage"]),
                inactive_file: numberOrZero(normalized["memory_inactive_file"]),
            };
        }

        return normalized;
    });
}

/**
 * Turns the Glances 5 uptime response, a number of seconds, into the text Glances 4 sends, such as `3 days, 4:05:06`.
 *
 * @param payload The parsed response body.
 * @returns The uptime text for a Glances 5 response, or the payload unchanged for anything else.
 */
export function normalizeGlancesUptime(payload: unknown): unknown {
    if (!isRecord(payload) || typeof payload["seconds"] !== "number") {
        return payload;
    }

    const total = Math.max(0, Math.floor(payload["seconds"]));
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
    const seconds = String(total % 60).padStart(2, "0");
    const clock = `${hours}:${minutes}:${seconds}`;

    if (days === 0) {
        return clock;
    }

    return `${days} ${days === 1 ? "day" : "days"}, ${clock}`;
}
