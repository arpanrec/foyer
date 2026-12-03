// @vitest-environment jsdom

import { render, screen, waitFor } from "@testing-library/react";
import ICAL from "ical.js";
import { DateTime } from "luxon";
import { describe, expect, it, vi } from "vitest";

const { useWidgetAPI } = vi.hoisted(() => ({
    useWidgetAPI: vi.fn(),
}));

vi.mock("@/utils/proxy/use-widget-api", () => ({ default: useWidgetAPI }));

import Integration, { toDateTime } from "@/widgets/calendar/integrations/ical";
import type { CalendarEventsMap } from "@/widgets/calendar/types";

describe("widgets/calendar/integrations/ical", () => {
    it("reports a missing calendar payload without mutating the response", () => {
        const data = {};
        useWidgetAPI.mockReturnValue({ data, error: undefined });

        render(
            <Integration
                config={{ name: "Work", type: "ical" }}
                params={{ start: "2099-01-01", end: "2099-01-02" }}
                setEvents={vi.fn()}
                hideErrors={false}
                timezone="utc"
            />
        );

        expect(screen.getByText(/'Work': calendar\.errorWhenLoadingData/)).toBeInTheDocument();
        expect(data).toEqual({});
    });

    it("reports a calendar with no events without mutating the response", () => {
        const data = {
            data: ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Test//EN", "END:VCALENDAR", ""].join("\n"),
        };
        const originalData = structuredClone(data);
        useWidgetAPI.mockReturnValue({ data, error: undefined });

        render(
            <Integration
                config={{ name: "Empty", type: "ical" }}
                params={{ start: "2099-01-01", end: "2099-01-02" }}
                setEvents={vi.fn()}
                hideErrors={false}
                timezone="utc"
            />
        );

        expect(screen.getByText(/'Empty': calendar\.noEventsFound/)).toBeInTheDocument();
        expect(data).toEqual(originalData);
    });

    it("adds parsed events within the date range", async () => {
        useWidgetAPI.mockReturnValue({
            data: {
                data: [
                    "BEGIN:VCALENDAR",
                    "VERSION:2.0",
                    "PRODID:-//Test//EN",
                    "BEGIN:VEVENT",
                    "UID:uid1",
                    "DTSTAMP:20990101T000000Z",
                    "DTSTART:20990101T130000Z",
                    "DTEND:20990101T140000Z",
                    "SUMMARY:Test Event",
                    "LOCATION:Office",
                    "URL:https://example.com",
                    "END:VEVENT",
                    "END:VCALENDAR",
                    "",
                ].join("\n"),
            },
            error: undefined,
        });

        const setEvents = vi.fn();
        render(
            <Integration
                config={{ name: "Work", type: "ical", color: "blue", params: { showName: true } }}
                params={{ start: "2099-01-01T00:00:00.000Z", end: "2099-01-02T00:00:00.000Z" }}
                setEvents={setEvents}
                hideErrors
                timezone="utc"
            />
        );

        await waitFor(() => expect(setEvents).toHaveBeenCalled());

        const updater = setEvents.mock.calls[0]![0] as (prev: CalendarEventsMap) => CalendarEventsMap;
        const next = updater({});
        const entries = Object.values(next);
        expect(entries).toHaveLength(1);

        const [event] = entries;
        expect(event!.title).toBe("Work: Test Event");
        expect(event!.color).toBe("blue");
        expect(event!.type).toBe("ical");
        expect(event!.additional).toBe("Office");
        expect(event!.url).toBe("https://example.com");
        expect(event!.isCompleted).toBe(false);
    });

    it("adds an all-day event on every day before its exclusive end date", async () => {
        useWidgetAPI.mockReturnValue({
            data: {
                data: [
                    "BEGIN:VCALENDAR",
                    "VERSION:2.0",
                    "PRODID:-//Foyer Test//iCal Multi-Day Event//EN",
                    "BEGIN:VEVENT",
                    "UID:multi-day-all-day@example.test",
                    "DTSTAMP:20260716T000000Z",
                    "DTSTART;VALUE=DATE:20260716",
                    "DTEND;VALUE=DATE:20260719",
                    "SUMMARY:Three-day PTO",
                    "END:VEVENT",
                    "END:VCALENDAR",
                    "",
                ].join("\n"),
            },
            error: undefined,
        });

        const setEvents = vi.fn();
        render(
            <Integration
                config={{ name: "PTO", type: "ical", color: "red" }}
                params={{ start: "2026-04-16", end: "2026-10-16" }}
                setEvents={setEvents}
                hideErrors
                timezone="America/Los_Angeles"
            />
        );

        await waitFor(() => expect(setEvents).toHaveBeenCalled());

        const updater = setEvents.mock.calls[0]![0] as (prev: CalendarEventsMap) => CalendarEventsMap;
        const entries = Object.values(updater({}));
        expect(entries.map((event) => event.date.toISODate()).sort()).toEqual([
            "2026-07-16",
            "2026-07-17",
            "2026-07-18",
        ]);
        expect(entries.every((event) => event.date.zoneName === "America/Los_Angeles")).toBe(true);
    });

    async function renderCalendar(lines: string[], params: { start: string; end: string }, timezone?: string) {
        useWidgetAPI.mockReturnValue({
            data: {
                data: ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Test//EN", ...lines, "END:VCALENDAR", ""].join(
                    "\n"
                ),
            },
            error: undefined,
        });

        const setEvents = vi.fn();
        render(
            <Integration
                config={{ name: "Family", type: "ical", color: "blue" }}
                params={params}
                setEvents={setEvents}
                hideErrors
                timezone={timezone}
            />
        );

        await waitFor(() => expect(setEvents).toHaveBeenCalled());

        const updater = setEvents.mock.calls[0]![0] as (prev: CalendarEventsMap) => CalendarEventsMap;
        return Object.values(updater({}));
    }

    it("expands recurring VTODO items via rrule", async () => {
        const entries = await renderCalendar(
            [
                "BEGIN:VTODO",
                "UID:todo@test",
                "SUMMARY:Daily chore",
                "DTSTART:20261120T090000Z",
                "RRULE:FREQ=DAILY;COUNT=2",
                "STATUS:NEEDS-ACTION",
                "END:VTODO",
            ],
            { start: "2026-11-19T00:00:00.000Z", end: "2026-11-25T00:00:00.000Z" },
            "UTC"
        );

        expect(entries.map((event) => [event.date.toISODate(), event.title]).sort()).toEqual([
            ["2026-11-20", "Daily chore"],
            ["2026-11-21", "Daily chore"],
        ]);
    });

    it("shows overrides with their own details, even when the series rule ends before it starts", async () => {
        const entries = await renderCalendar(
            [
                "BEGIN:VEVENT",
                "UID:ended@test",
                "DTSTART;TZID=America/New_York:20261120T150000",
                "DTEND;TZID=America/New_York:20261120T153000",
                "RRULE:FREQ=WEEKLY;UNTIL=20261114T045959Z;BYDAY=FR",
                "SUMMARY:Ended",
                "END:VEVENT",
                "BEGIN:VEVENT",
                "UID:ended@test",
                "RECURRENCE-ID;TZID=America/New_York:20261120T150000",
                "DTSTART;TZID=America/New_York:20261120T150000",
                "DTEND;TZID=America/New_York:20261120T153000",
                "SUMMARY:Ended override",
                "END:VEVENT",
                "BEGIN:VEVENT",
                "UID:daily@test",
                "DTSTART;TZID=America/New_York:20261121T203000",
                "DTEND;TZID=America/New_York:20261121T213000",
                "RRULE:FREQ=DAILY;COUNT=3",
                "SUMMARY:Daily",
                "LOCATION:Home",
                "END:VEVENT",
                "BEGIN:VEVENT",
                "UID:daily@test",
                "RECURRENCE-ID;TZID=America/New_York:20261122T203000",
                "DTSTART;TZID=America/New_York:20261122T203000",
                "DTEND;TZID=America/New_York:20261122T213000",
                "SUMMARY:Daily edited",
                "LOCATION:Office",
                "END:VEVENT",
            ],
            { start: "2026-11-15T00:00:00.000Z", end: "2026-11-30T00:00:00.000Z" },
            "America/New_York"
        );

        expect(
            entries.map((event) => [event.date.toFormat("yyyy-MM-dd'T'HH:mm"), event.title, event.additional]).sort()
        ).toEqual([
            ["2026-11-20T15:00", "Ended override", null],
            ["2026-11-21T20:30", "Daily", "Home"],
            ["2026-11-22T20:30", "Daily edited", "Office"],
            ["2026-11-23T20:30", "Daily", "Home"],
        ]);
    });

    it("folds RECURRENCE-ID overrides into the series instead of duplicating moved occurrences", async () => {
        const entries = await renderCalendar(
            [
                "BEGIN:VEVENT",
                "UID:series@test",
                "SUMMARY:Weekly test event",
                "DTSTART;TZID=America/New_York:20261106T104500",
                "DTEND;TZID=America/New_York:20261106T111000",
                "RRULE:FREQ=WEEKLY;WKST=SU;UNTIL=20261114T045959Z;INTERVAL=1;BYDAY=FR",
                "SEQUENCE:2",
                "END:VEVENT",
                "BEGIN:VEVENT",
                "UID:series@test",
                "SUMMARY:Weekly test event",
                "DTSTART;TZID=America/New_York:20261106T103000",
                "DTEND;TZID=America/New_York:20261106T105500",
                "RECURRENCE-ID;TZID=America/New_York:20261106T104500",
                "SEQUENCE:3",
                "END:VEVENT",
                "BEGIN:VEVENT",
                "UID:series@test",
                "SUMMARY:Weekly test event",
                "DTSTART;TZID=America/New_York:20261112T100000",
                "DTEND;TZID=America/New_York:20261112T102500",
                "RECURRENCE-ID;TZID=America/New_York:20261113T104500",
                "SEQUENCE:3",
                "END:VEVENT",
            ],
            { start: "2026-11-01T00:00:00.000Z", end: "2026-11-20T00:00:00.000Z" },
            "America/New_York"
        );

        const times = entries.map((event) => event.date.toFormat("yyyy-MM-dd'T'HH:mm")).sort();

        // Each moved occurrence appears once, at its new time; the original 10:45 slot is gone
        expect(times).toEqual(["2026-11-06T10:30", "2026-11-12T10:00"]);
        expect(entries.every((event) => event.title === "Weekly test event")).toBe(true);
    });

    it("drops an occurrence that an override moves past the end of the range", async () => {
        const entries = await renderCalendar(
            [
                "BEGIN:VEVENT",
                "UID:moved@test",
                "SUMMARY:Daily",
                "DTSTART:20261102T090000Z",
                "DTEND:20261102T091500Z",
                "RRULE:FREQ=DAILY;COUNT=2",
                "END:VEVENT",
                "BEGIN:VEVENT",
                "UID:moved@test",
                "SUMMARY:Daily",
                "DTSTART:20261130T090000Z",
                "DTEND:20261130T091500Z",
                "RECURRENCE-ID:20261103T090000Z",
                "END:VEVENT",
            ],
            { start: "2026-11-01T00:00:00.000Z", end: "2026-11-10T00:00:00.000Z" },
            "utc"
        );

        expect(entries.map((event) => event.date.toISODate())).toEqual(["2026-11-02"]);
    });

    it("dates a task by its due or completed time, or by now when it has neither", async () => {
        const now = DateTime.now().toUTC();
        const stamp = (date: DateTime) => date.toFormat("yyyyMMdd'T'HHmmss'Z'");
        const entries = await renderCalendar(
            [
                "BEGIN:VTODO",
                "UID:due@test",
                "SUMMARY:Due task",
                `DUE:${stamp(now.plus({ hours: 2 }))}`,
                "END:VTODO",
                "BEGIN:VTODO",
                "UID:done@test",
                "SUMMARY:Done task",
                `COMPLETED:${stamp(now.minus({ hours: 2 }))}`,
                "STATUS:COMPLETED",
                "END:VTODO",
                "BEGIN:VTODO",
                "UID:undated@test",
                "SUMMARY:Undated task",
                "END:VTODO",
            ],
            { start: now.minus({ days: 1 }).toISO()!, end: now.plus({ days: 1 }).toISO()! },
            "utc"
        );

        const byTitle = Object.fromEntries(entries.map((event) => [event.title, event]));
        expect(Object.keys(byTitle).sort()).toEqual(["Done task", "Due task", "Undated task"]);
        expect(byTitle["Due task"]!.date.toSeconds()).toBe(Math.floor(now.plus({ hours: 2 }).toSeconds()));
        expect(byTitle["Done task"]!.date.toSeconds()).toBe(Math.floor(now.minus({ hours: 2 }).toSeconds()));
        expect(byTitle["Done task"]!.isCompleted).toBe(true);
        // ICAL.Time.now() is a floating local time, so it is read in the display timezone rather than kept as an instant
        expect(Math.abs(byTitle["Undated task"]!.date.diff(now).as("hours"))).toBeLessThan(15);
    });

    it("shows an override whose series is missing as an event of its own", async () => {
        const entries = await renderCalendar(
            [
                "BEGIN:VEVENT",
                "UID:orphan@test",
                "SUMMARY:Moved meeting",
                "DTSTART:20261106T150000Z",
                "DTEND:20261106T160000Z",
                "RECURRENCE-ID:20261106T140000Z",
                "END:VEVENT",
            ],
            { start: "2026-11-01T00:00:00.000Z", end: "2026-11-20T00:00:00.000Z" },
            "utc"
        );

        expect(entries.map((event) => event.title)).toEqual(["Moved meeting"]);
        expect(entries[0]!.date.toISO()).toBe("2026-11-06T15:00:00.000Z");
    });

    it("omits a recurring occurrence cancelled with EXDATE", async () => {
        const entries = await renderCalendar(
            [
                "BEGIN:VEVENT",
                "UID:standup@test",
                "SUMMARY:Standup",
                "DTSTART;TZID=America/New_York:20261102T090000",
                "DTEND;TZID=America/New_York:20261102T091500",
                "RRULE:FREQ=DAILY;COUNT=3",
                "EXDATE;TZID=America/New_York:20261103T090000",
                "END:VEVENT",
            ],
            { start: "2026-11-01T00:00:00.000Z", end: "2026-11-10T00:00:00.000Z" },
            "America/New_York"
        );

        expect(entries.map((event) => event.date.toUTC().toISODate()).sort()).toEqual(["2026-11-02", "2026-11-04"]);
    });

    it.each([
        ["winter TZID", "2026-10-27T14:00:00", "Europe/Berlin", "2026-10-27T06:00:00.000-07:00"],
        ["summer TZID", "2026-07-27T14:00:00", "Europe/Berlin", "2026-07-27T05:00:00.000-07:00"],
        ["UTC", "2026-10-27T01:00:00Z", undefined, "2026-10-26T18:00:00.000-07:00"],
        ["floating time", "2026-10-27T09:00:00", undefined, "2026-10-27T09:00:00.000-07:00"],
        ["all-day date", "2026-07-16", undefined, "2026-07-16T00:00:00.000-07:00"],
        ["unknown TZID", "2026-10-27T09:00:00", "Not/AZone", "2026-10-27T09:00:00.000-07:00"],
    ])("converts %s to the configured timezone", (_name, value, sourceTimezone, expected) => {
        const date = ICAL.Time.fromString(value, null);
        expect(toDateTime(date, "America/Los_Angeles", sourceTimezone).toISO()).toBe(expected);
    });

    it("uses the local timezone when none is configured", () => {
        const date = ICAL.Time.fromString("2026-10-27T01:00:00Z", null);
        const converted = toDateTime(date);

        expect(converted.zoneName).toBe(DateTime.local().zoneName);
        expect(converted.toMillis()).toBe(Date.UTC(2026, 9, 27, 1));
    });
});
