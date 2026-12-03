import ICAL from "ical.js";
import { DateTime } from "luxon";
import { useTranslation } from "next-i18next/pages";
import { useEffect, useMemo } from "react";

import Error from "@/components/services/widget/error";
import useWidgetAPI from "@/utils/proxy/use-widget-api";
import type { CalendarEventsMap, IcalResponse, IntegrationProps } from "@/widgets/calendar/types";

// The occurrence as a date in the display timezone. A date with its own zone keeps its instant; a floating time or an
// all-day date is read in its event's TZID when the feed has no VTIMEZONE for it, and otherwise in the display timezone.
export function toDateTime(icalDate: ICAL.Time, timezone?: string | undefined, sourceTimezone?: string | undefined) {
    const zone = timezone || "local";
    if (!icalDate.isDate && icalDate.zone?.tzid !== "floating") {
        return DateTime.fromJSDate(icalDate.toJSDate(), { zone });
    }

    // Handle missing VTIMEZONE
    const value = icalDate.toString();
    const sourceZone = icalDate.isDate ? zone : sourceTimezone || zone;
    const date = DateTime.fromISO(value, { zone: sourceZone });
    if (!date.isValid) {
        return DateTime.fromISO(value, { zone });
    }
    return date.setZone(zone);
}

function simpleHash(str: string) {
    let hash = 0;
    const prime = 31;

    for (let i = 0; i < str.length; i++) {
        hash = (hash * prime + str.charCodeAt(i)) % 2_147_483_647;
    }

    return Math.abs(hash).toString(36);
}

function buildEvent(event: ICAL.Component, type: string) {
    const startProperty =
        event.getFirstProperty("dtstart") || event.getFirstProperty("due") || event.getFirstProperty("completed");
    const tzid: unknown = startProperty?.getParameter("tzid");

    return {
        id: event.getFirstPropertyValue("uid") as string | null,
        type,
        title: (event.getFirstPropertyValue("summary") as string | null) ?? "",
        rrule: event.getFirstPropertyValue("rrule") as ICAL.Recur | null,
        dtstart: (startProperty?.getFirstValue() as ICAL.Time | null | undefined) || ICAL.Time.now(), // handles events without a date
        sourceTimezone: typeof tzid === "string" ? tzid : undefined,
        dtend:
            ((event.getFirstPropertyValue("dtend") ||
                event.getFirstPropertyValue("due") ||
                event.getFirstPropertyValue("completed")) as ICAL.Time | null) || ICAL.Time.now(), // handles events without a date
        location: event.getFirstPropertyValue("location") as string | null,
        status: event.getFirstPropertyValue("status") as string | null,
        url: event.getFirstPropertyValue("url") as string | null,
    };
}

type ParsedIcalEvent = ReturnType<typeof buildEvent> & { recurringEvent?: ICAL.Event };

export default function Integration({ config, params, setEvents, hideErrors, timezone }: IntegrationProps) {
    const { t } = useTranslation();
    const { data: icalData, error: icalError } = useWidgetAPI<IcalResponse>(config, config.name, {
        refreshInterval: 300000, // 5 minutes
    });

    const { events, dataError } = useMemo(() => {
        if (icalError || !icalData || icalData.error) {
            return { events: [], dataError: undefined };
        }

        if (!icalData.data) {
            return {
                events: [],
                dataError: { message: `'${config.name}': ${t("calendar.errorWhenLoadingData")}` },
            };
        }

        const jCal = ICAL.parse(icalData.data);
        const vCalendar = new ICAL.Component(jCal);

        // Use RECURRENCE-ID to keep track of exceptions and relate them to their recurring master events
        const recurringMasters = new Map<string, ICAL.Event>();
        const exceptionEvents: ICAL.Event[] = [];
        const plainComponents: ICAL.Component[] = [];
        vCalendar.getAllSubcomponents("vevent").forEach((component) => {
            // Empty list stops ical.js from relating every RECURRENCE-ID in the calendar, regardless of UID
            const icalEvent = new ICAL.Event(component, { exceptions: [] });
            if (icalEvent.isRecurrenceException()) {
                exceptionEvents.push(icalEvent);
            } else if (icalEvent.isRecurring()) {
                recurringMasters.set(icalEvent.uid, icalEvent);
            } else {
                plainComponents.push(component);
            }
        });
        exceptionEvents.forEach((exception) => {
            const master = recurringMasters.get(exception.uid);
            if (master) {
                master.relateException(exception);
            } else {
                plainComponents.push(exception.component); // e.g. override so show on its own
            }
        });

        const parsedEvents: ParsedIcalEvent[] = [
            ...[...recurringMasters.values()].map((icalEvent) => ({
                ...buildEvent(icalEvent.component, "vevent"),
                recurringEvent: icalEvent,
            })),
            ...plainComponents.map((component) => buildEvent(component, "vevent")),
            ...vCalendar.getAllSubcomponents("vtodo").map((todo) => buildEvent(todo, "vtodo")),
        ];

        return {
            events: parsedEvents,
            dataError:
                parsedEvents.length === 0 ? { message: `'${config.name}': ${t("calendar.noEventsFound")}` } : undefined,
        };
    }, [icalData, icalError, config.name, t]);

    useEffect(() => {
        const { showName = false } = config?.params || {};

        const startDate = DateTime.fromISO(params.start);
        const endDate = DateTime.fromISO(params.end);

        if (events.length === 0 || !startDate.isValid || !endDate.isValid) {
            return;
        }

        const rangeStart = ICAL.Time.fromJSDate(startDate.toJSDate());
        const rangeEnd = ICAL.Time.fromJSDate(endDate.toJSDate());

        const getOcurrencesFromRange = (
            event: ParsedIcalEvent
        ): Array<{ date: ICAL.Time; source?: ParsedIcalEvent }> => {
            // Get all occurrences of the event within the specified range, including moved instances (exceptions)
            if (event.recurringEvent) {
                const master = event.recurringEvent;
                const iterator = master.iterator();
                const unvisited: Record<string, ICAL.Event> = {
                    ...(master.exceptions as unknown as Record<string, ICAL.Event>),
                };
                const occurrences: Array<{ date: ICAL.Time; source?: ParsedIcalEvent }> = [];
                const addOccurrence = (date: ICAL.Time, item: ICAL.Event) => {
                    if (date.compare(rangeStart) >= 0 && date.compare(rangeEnd) < 0) {
                        occurrences.push({
                            date,
                            source: item === master ? event : buildEvent(item.component, "vevent"),
                        });
                    }
                };

                for (let next = iterator.next(); next && next.compare(rangeEnd) < 0; next = iterator.next()) {
                    delete unvisited[next.toString()];
                    const { startDate, item } = master.getOccurrenceDetails(next);
                    addOccurrence(startDate, item);
                }

                Object.values(unvisited).forEach((exception) => addOccurrence(exception.startDate, exception));

                return occurrences;
            }

            if (!event.rrule) {
                if (event.dtstart.compare(rangeStart) >= 0 && event.dtend.compare(rangeEnd) <= 0) {
                    if (event.type === "vevent" && event.dtstart.isDate && event.dtend.isDate) {
                        const occurrences: Array<{ date: ICAL.Time; source?: ParsedIcalEvent }> = [];
                        for (const date = event.dtstart.clone(); date.compare(event.dtend) < 0; date.day += 1) {
                            occurrences.push({ date: date.clone() });
                        }
                        return occurrences;
                    }

                    return [{ date: event.dtstart }];
                }

                return [];
            }

            const iterator = event.rrule.iterator(event.dtstart);

            const occurrences: Array<{ date: ICAL.Time; source?: ParsedIcalEvent }> = [];
            for (let next = iterator.next(); next && next.compare(rangeEnd) < 0; next = iterator.next()) {
                if (next.compare(rangeStart) < 0) {
                    continue;
                }

                occurrences.push({ date: next.clone() });
            }

            return occurrences;
        };

        const eventsToAdd: CalendarEventsMap = {};
        events.forEach((event) => {
            const occurrences = getOcurrencesFromRange(event);

            occurrences.forEach(({ date: icalDate, source = event }) => {
                const eventDate = toDateTime(icalDate, timezone, source.sourceTimezone);

                const occurrenceTimestamp = icalDate.toJSDate().getTime();
                const eventIdentifier =
                    event.id ??
                    simpleHash(
                        `${event.title ?? ""}-${event.type ?? ""}-${event.status ?? ""}-${event.url ?? ""}-${event.location ?? ""}`
                    );
                const hash = simpleHash(`${eventIdentifier}-${occurrenceTimestamp}`);

                let title = source.title;
                if (showName) {
                    title = `${config.name}: ${title}`;
                }

                const getIsCompleted = () => {
                    if (event.type === "vtodo") {
                        return event.status === "COMPLETED";
                    }

                    return eventDate < DateTime.now();
                };

                eventsToAdd[hash] = {
                    title,
                    date: eventDate,
                    color: config?.color ?? "zinc",
                    isCompleted: getIsCompleted(),
                    additional: source.location,
                    type: "ical",
                    url: source.url,
                };
            });
        });

        setEvents((prevEvents) => ({ ...prevEvents, ...eventsToAdd }));
    }, [events, config, params, setEvents, timezone]);

    const error = icalError ?? icalData?.error ?? dataError;
    return error && !hideErrors && <Error error={{ message: `${config.type}: ${error.message ?? error}` }} />;
}
