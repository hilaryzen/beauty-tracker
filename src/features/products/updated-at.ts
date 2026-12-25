import type { Product } from "./types";

/**
 * Sets `updatedAt` on the records whose ids are listed, in list order: the first gets `now`, and each one
 * after it 1 ms more than the one before, so the last id listed has the latest time.
 * Callers read `now` inside the `usage.json` update queue, so a later write never gets an earlier time.
 */
// @spec PROD-UPD-001, PROD-UPD-002, PROD-UPD-003
export function stampUpdatedAt(records: Product[], ids: number[], now: Date): Product[] {
  const times = new Map(ids.map((id, position) => [id, new Date(now.getTime() + position).toISOString()]));
  return records.map((record) => {
    const updatedAt = times.get(record.id);
    return updatedAt === undefined ? record : { ...record, updatedAt };
  });
}

const UPDATED_AT_FORM = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/**
 * The record's `updatedAt` as a time, or undefined when it is missing, not in `YYYY-MM-DDTHH:mm:ss.sssZ`
 * form, or not a real time. A real time in that form writes back to the same string; `2026-13-45T…` does not.
 */
// @spec PROD-UPD-005, PROD-UPD-006
export function updatedTime(record: Product): Date | undefined {
  if (record.updatedAt === undefined || !UPDATED_AT_FORM.test(record.updatedAt)) return undefined;
  const time = new Date(record.updatedAt);
  return !Number.isNaN(time.getTime()) && time.toISOString() === record.updatedAt ? time : undefined;
}

// The purchases page's date format with the time added, in the browser's time zone: `Dec 7, 2026, 9:14 AM`.
const updatedFormat = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
});

// @spec PROD-UPD-007
export function formatUpdatedAt(time: Date): string {
  return updatedFormat.format(time);
}
