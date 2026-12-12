import { describe, expect, it } from "vitest";
import { sampleUsage } from "@/test/data-dir";
import { stampUpdatedAt } from "./updated-at";

const now = new Date(Date.UTC(2026, 11, 7, 14, 14, 3, 120));

describe("stampUpdatedAt", () => {
  // @spec PROD-UPD-001
  it("gives the id at position n the time plus n milliseconds", () => {
    const stamped = stampUpdatedAt(sampleUsage, [2, 0, 1], now);
    const byId = (id: number) => stamped.find((record) => record.id === id)!.updatedAt;
    expect(byId(2)).toBe("2026-12-07T14:14:03.120Z");
    expect(byId(0)).toBe("2026-12-07T14:14:03.121Z");
    expect(byId(1)).toBe("2026-12-07T14:14:03.122Z");
  });

  // @spec PROD-UPD-001
  it("replaces an existing updatedAt", () => {
    const records = [{ ...sampleUsage[0], updatedAt: "2026-01-01T00:00:00.000Z" }];
    expect(stampUpdatedAt(records, [0], now)[0].updatedAt).toBe("2026-12-07T14:14:03.120Z");
  });

  // @spec PROD-UPD-002
  it("writes the time in UTC in YYYY-MM-DDTHH:mm:ss.sssZ form", () => {
    const local = new Date(2026, 11, 7, 9, 5, 0, 7);
    const [record] = stampUpdatedAt([sampleUsage[0]], [0], local);
    expect(record.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(record.updatedAt).toBe(local.toISOString());
  });

  // @spec PROD-UPD-003
  it("changes no other field and no record it is not given", () => {
    const stamped = stampUpdatedAt(sampleUsage, [1], now);
    const { updatedAt: _updatedAt, ...rest } = stamped[1];
    expect(rest).toEqual(sampleUsage[1]);
    expect(stamped[0]).toEqual(sampleUsage[0]);
    expect(stamped[2]).toEqual(sampleUsage[2]);
    expect(stamped).toHaveLength(sampleUsage.length);
  });
});
