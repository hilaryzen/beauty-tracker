import { chmod } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dataDir, readData, sampleUsage, settle, writeData } from "@/test/data-dir";
import { action, loader } from "./api.usage";
import { modifyFile } from "@/utils/files.server";

function post(body: unknown) {
  const request = new Request("http://localhost/api/usage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return settle(() => action({ request } as Parameters<typeof action>[0]));
}

function get() {
  return settle(() => loader());
}

async function expectError(result: unknown, status: number) {
  expect(result).toBeInstanceOf(Response);
  const response = result as Response;
  expect(response.status).toBe(status);
  const body = await response.json();
  expect(typeof body.error).toBe("string");
  expect(body.error.length).toBeGreaterThan(0);
}

async function usesThisMonth(id: number) {
  const usage: typeof sampleUsage = await readData("usage.json");
  return usage.find((item) => item.id === id)!.usesThisMonth;
}

describe("/api/usage", () => {
  beforeEach(() => {
    // Inside the sample data's current month, so no rollover happens.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 26));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // @spec PROD-001
  it("returns product records with id, name, brand, category, status, uses, current month, and current-month count", async () => {
    await writeData("usage.json", sampleUsage);
    const result = await get();
    const records = result instanceof Response ? await result.json() : result;
    expect(Object.keys(records[0]).sort()).toEqual(
      ["brand", "category", "currentMonth", "id", "name", "status", "uses", "usesThisMonth"].sort(),
    );
  });

  // @spec PROD-002
  it("finds products by id, not by position in usage.json", async () => {
    const reordered = [
      { ...sampleUsage[0], id: 7 },
      { ...sampleUsage[1], id: 0 },
    ];
    await writeData("usage.json", reordered);
    await post({ ids: [0], delta: 1 });
    const usage = await readData("usage.json");
    expect(usage[1].usesThisMonth).toBe(reordered[1].usesThisMonth + 1);
    expect(usage[0].usesThisMonth).toBe(reordered[0].usesThisMonth);
  });

  // @spec USAGE-API-001
  it("returns the full list of product records on GET", async () => {
    await writeData("usage.json", sampleUsage);
    const result = await get();
    const records = result instanceof Response ? await result.json() : result;
    expect(records).toEqual(sampleUsage);
  });

  // @spec USAGE-API-002
  it("responds 500 with an error message when usage.json cannot be read on GET", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expectError(await get(), 500);
  });

  // @spec USAGE-API-003
  it("applies delta to each listed product and writes usage.json", async () => {
    await writeData("usage.json", sampleUsage);
    await post({ ids: [0, 2], delta: 1 });
    expect(await usesThisMonth(0)).toBe(3);
    expect(await usesThisMonth(1)).toBe(0);
    expect(await usesThisMonth(2)).toBe(2);
  });

  // @spec USAGE-LOG-012
  it("keeps every field other than the current-month count and updatedAt when logging a use", async () => {
    const purchased = { ...sampleUsage[0], purchase: { date: "2026-10-02", store: "Sephora", price: 3200 } };
    await writeData("usage.json", [purchased, ...sampleUsage.slice(1)]);
    await post({ ids: [0], delta: 1 });
    const [saved] = await readData("usage.json");
    const { updatedAt: _updatedAt, ...rest } = saved;
    expect(rest).toEqual({ ...purchased, usesThisMonth: purchased.usesThisMonth + 1 });
  });

  // @spec USAGE-LOG-013
  it("stamps the changed products in the order ids lists them, 1 ms apart", async () => {
    await writeData("usage.json", sampleUsage);
    await post({ ids: [2, 0], delta: 1 });
    const usage: typeof sampleUsage = await readData("usage.json");
    const start = new Date(2026, 9, 26).getTime();
    expect(usage[2].updatedAt).toBe(new Date(start).toISOString());
    expect(usage[0].updatedAt).toBe(new Date(start + 1).toISOString());
    expect(usage[1]).not.toHaveProperty("updatedAt");
  });

  // @spec USAGE-LOG-013, USAGE-LOG-014
  it("stamps only the products a -1 changed, keeping them 1 ms apart", async () => {
    // Product 1 is at 0, so the -1 leaves it unchanged.
    const earlier = "2026-10-01T00:00:00.000Z";
    await writeData("usage.json", [sampleUsage[0], { ...sampleUsage[1], updatedAt: earlier }, sampleUsage[2]]);
    await post({ ids: [0, 1, 2], delta: -1 });
    const usage: typeof sampleUsage = await readData("usage.json");
    const start = new Date(2026, 9, 26).getTime();
    expect(usage[0].updatedAt).toBe(new Date(start).toISOString());
    expect(usage[1].updatedAt).toBe(earlier);
    expect(usage[2].updatedAt).toBe(new Date(start + 1).toISOString());
  });

  // @spec USAGE-LOG-014
  it("leaves updatedAt absent on a product a -1 left at 0", async () => {
    await writeData("usage.json", sampleUsage);
    await post({ ids: [1], delta: -1 });
    const usage: typeof sampleUsage = await readData("usage.json");
    expect(usage[1]).not.toHaveProperty("updatedAt");
  });

  // @spec PROD-UPD-004
  it("reads the time for updatedAt after the write's turn in the usage.json queue begins", async () => {
    await writeData("usage.json", sampleUsage);
    const later = new Date(2026, 9, 26, 12);
    const blocker = modifyFile<typeof sampleUsage>("usage.json", async (usage) => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      vi.setSystemTime(later);
      return usage;
    });
    const result = post({ ids: [0], delta: 1 });
    await blocker;
    await result;
    const usage: typeof sampleUsage = await readData("usage.json");
    expect(usage[0].updatedAt).toBe(later.toISOString());
  });

  // @spec PROD-013
  it("keeps a record's updatedAt through a GET", async () => {
    const stamped = [{ ...sampleUsage[0], updatedAt: "2026-10-20T08:00:00.000Z" }, ...sampleUsage.slice(1)];
    await writeData("usage.json", stamped);
    const result = await get();
    const records = result instanceof Response ? await result.json() : result;
    expect(records[0].updatedAt).toBe("2026-10-20T08:00:00.000Z");
  });

  // @spec USAGE-LOG-003
  it("applies a -1 to every product in the set", async () => {
    await writeData("usage.json", sampleUsage);
    await post({ ids: [0, 2], delta: -1 });
    expect(await usesThisMonth(0)).toBe(1);
    expect(await usesThisMonth(2)).toBe(0);
  });

  // @spec USAGE-LOG-006
  it("leaves a count of 0 at 0 and still decrements the other products", async () => {
    await writeData("usage.json", sampleUsage);
    await post({ ids: [0, 1], delta: -1 });
    expect(await usesThisMonth(1)).toBe(0);
    expect(await usesThisMonth(0)).toBe(1);
  });

  describe("validation", () => {
    beforeEach(async () => {
      await writeData("usage.json", sampleUsage);
    });

    // @spec USAGE-API-004
    it("rejects a body missing ids or delta, or with other keys", async () => {
      await expectError(await post({ ids: [0] }), 400);
      await expectError(await post({ delta: 1 }), 400);
      await expectError(await post({ ids: [0], delta: 1, note: "x" }), 400);
    });

    // @spec USAGE-API-005
    it("rejects ids that are not a non-empty array of integers", async () => {
      await expectError(await post({ ids: [], delta: 1 }), 400);
      await expectError(await post({ ids: [1.5], delta: 1 }), 400);
      await expectError(await post({ ids: "0", delta: 1 }), 400);
    });

    // @spec USAGE-API-006
    it("rejects duplicate ids", async () => {
      await expectError(await post({ ids: [0, 0], delta: 1 }), 400);
    });

    // @spec USAGE-API-007
    it("rejects an id that matches no product", async () => {
      await expectError(await post({ ids: [0, 99], delta: 1 }), 400);
    });

    // @spec USAGE-API-008
    it("rejects a delta other than 1 or -1", async () => {
      await expectError(await post({ ids: [0], delta: 2 }), 400);
      await expectError(await post({ ids: [0], delta: "1" }), 400);
    });

    // @spec USAGE-API-009
    it("responds 400 with an error message on validation failure", async () => {
      await expectError(await post({ ids: [99], delta: 1 }), 400);
    });

    // @spec USAGE-API-010
    it("leaves usage.json unchanged on validation failure", async () => {
      await post({ ids: [0, 99], delta: 1 });
      expect(await readData("usage.json")).toEqual(sampleUsage);
    });
  });

  // @spec USAGE-API-011
  it("responds 500 when usage.json cannot be read or written", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expectError(await post({ ids: [0], delta: 1 }), 500);

    await writeData("usage.json", sampleUsage);
    await chmod(dataDir(), 0o555);
    try {
      await expectError(await post({ ids: [0], delta: 1 }), 500);
    } finally {
      await chmod(dataDir(), 0o755);
    }
  });

  // @spec USAGE-API-012
  it("leaves usage.json unchanged when it cannot be written", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await writeData("usage.json", sampleUsage);
    await chmod(dataDir(), 0o555);
    try {
      await post({ ids: [0], delta: 1 });
    } finally {
      await chmod(dataDir(), 0o755);
    }
    expect(await readData("usage.json")).toEqual(sampleUsage);
  });
});
