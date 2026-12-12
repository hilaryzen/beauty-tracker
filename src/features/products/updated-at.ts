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
