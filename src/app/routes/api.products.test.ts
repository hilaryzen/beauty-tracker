import { chmod, rename, rm } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dataDir, readData, sampleConfigs, sampleUsage, settle, writeData } from "@/test/data-dir";
import { action } from "./api.products";
import { modifyFile } from "@/utils/files.server";

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return { ...actual, rename: vi.fn(actual.rename) };
});

function send(method: "POST" | "PUT" | "PATCH" | "DELETE", rawBody: string) {
  const request = new Request("http://localhost/api/products", {
    method,
    headers: { "Content-Type": "application/json" },
    body: rawBody,
  });
  return settle(() => action({ request } as Parameters<typeof action>[0]));
}

function post(body: unknown) {
  return send("POST", JSON.stringify(body));
}

function put(body: unknown) {
  return send("PUT", JSON.stringify(body));
}

async function expectError(result: unknown, status: number) {
  expect(result).toBeInstanceOf(Response);
  const response = result as Response;
  expect(response.status).toBe(status);
  const body = await response.json();
  expect(typeof body.error).toBe("string");
  expect(body.error.length).toBeGreaterThan(0);
}

const newProduct = { name: "Dew Serum", brand: "Saie", category: "Cleanser", status: "Backlog" };
const changes = { id: 0, name: "Renamed Primer", brand: "New Brand", category: "Foundation", status: "Panned" };
const statuses = ["Backlog", "Opened", "In Progress", "Panned", "Decluttered"];
// The tests run on 2026-10-26.
const dates = { opened: "2026-10-01", expires: "2027-10-01", removed: "2026-10-26" };
const details = { size: { amount: 1.7, unit: "fl oz" }, rating: 4, notes: "Pills under sunscreen.\n\nGreat alone." };

describe("/api/products", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 26));
    await writeData("usage.json", sampleUsage);
    await writeData("configs.json", sampleConfigs);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("adding a product", () => {
    // @spec PROD-API-001
    it("appends a record with the body's name, brand, and category", async () => {
      await post(newProduct);
      const usage = await readData("usage.json");
      expect(usage).toHaveLength(sampleUsage.length + 1);
      expect(usage.slice(0, sampleUsage.length)).toEqual(sampleUsage);
      expect(usage.at(-1)).toMatchObject(newProduct);
    });

    // @spec PROD-API-002
    it("assigns one more than the highest existing id, regardless of order or gaps", async () => {
      await writeData("usage.json", [
        { ...sampleUsage[0], id: 7 },
        { ...sampleUsage[1], id: 2 },
      ]);
      await post(newProduct);
      expect((await readData("usage.json")).at(-1).id).toBe(8);
    });

    // @spec PROD-API-002
    it("assigns id 0 when there are no products", async () => {
      await writeData("usage.json", []);
      await post(newProduct);
      expect((await readData("usage.json"))[0].id).toBe(0);
    });

    // @spec PROD-API-003
    it("starts the record with no history, the server's current month, and 0 uses", async () => {
      vi.setSystemTime(new Date(2026, 10, 3));
      await post(newProduct);
      expect((await readData("usage.json")).at(-1)).toMatchObject({
        uses: {},
        currentMonth: "2026-11",
        usesThisMonth: 0,
      });
    });

    // @spec PROD-API-020
    it("responds with the new record's id", async () => {
      const result = await post(newProduct);
      expect(result).toBeInstanceOf(Response);
      expect((result as Response).status).toBe(200);
      expect(await (result as Response).json()).toEqual({ id: 3 });
      expect((await readData("usage.json")).at(-1).id).toBe(3);
    });

    // @spec PROD-API-021
    it("gives the new record no purchase", async () => {
      await post(newProduct);
      expect((await readData("usage.json")).at(-1)).not.toHaveProperty("purchase");
    });

    // @spec PROD-API-024
    it("gives the new record the body's shade", async () => {
      await post({ ...newProduct, shade: "Berry" });
      expect((await readData("usage.json")).at(-1)).toMatchObject({ ...newProduct, shade: "Berry" });
    });

    // @spec PROD-API-025
    it("gives the new record no shade when the body has none", async () => {
      await post(newProduct);
      expect((await readData("usage.json")).at(-1)).not.toHaveProperty("shade");
    });

    // @spec PROD-005, PROD-API-031
    it("gives the new record each date the body has", async () => {
      await post({ ...newProduct, ...dates });
      expect((await readData("usage.json")).at(-1)).toMatchObject({ ...newProduct, ...dates });

      await post({ ...newProduct, expires: "2027-01-31" });
      expect((await readData("usage.json")).at(-1).expires).toBe("2027-01-31");
    });

    // @spec PROD-API-032
    it("gives the new record no date field the body does not have", async () => {
      await writeData("usage.json", []);
      await post(newProduct);
      await post({ ...newProduct, opened: "2026-10-01" });
      const usage = await readData("usage.json");
      for (const key of ["opened", "expires", "removed"]) expect(usage[0]).not.toHaveProperty(key);
      expect(usage[1]).not.toHaveProperty("expires");
      expect(usage[1]).not.toHaveProperty("removed");
    });

    // @spec PROD-006, PROD-007, PROD-008, PROD-API-040
    it("gives the new record each of size, rating, and notes the body has", async () => {
      await post({ ...newProduct, ...details });
      expect((await readData("usage.json")).at(-1)).toMatchObject({ ...newProduct, ...details });

      await post({ ...newProduct, rating: 1 });
      expect((await readData("usage.json")).at(-1).rating).toBe(1);
    });

    // @spec PROD-API-041
    it("gives the new record no size, rating, or notes field the body does not have", async () => {
      await writeData("usage.json", []);
      await post(newProduct);
      await post({ ...newProduct, rating: 5 });
      const usage = await readData("usage.json");
      for (const key of ["size", "rating", "notes"]) expect(usage[0]).not.toHaveProperty(key);
      expect(usage[1]).not.toHaveProperty("size");
      expect(usage[1]).not.toHaveProperty("notes");
    });

    // @spec PROD-001, PROD-API-045
    it("gives the new record the body's status", async () => {
      for (const status of statuses) {
        await post({ ...newProduct, status });
        expect((await readData("usage.json")).at(-1).status).toBe(status);
      }
    });

    // @spec PROD-API-017
    it("gives overlapping adds different ids", async () => {
      await Promise.all([post(newProduct), post(newProduct), post(newProduct)]);
      const ids = (await readData("usage.json")).map((record: { id: number }) => record.id);
      expect(ids).toEqual([0, 1, 2, 3, 4, 5]);
    });
  });

  describe("the time a product last changed", () => {
    // @spec PROD-API-047
    it("sets a new product's updatedAt to the server's current time", async () => {
      await post(newProduct);
      expect((await readData("usage.json")).at(-1).updatedAt).toBe(new Date(2026, 9, 26).toISOString());
    });

    // @spec PROD-API-048
    it("sets an edited product's updatedAt to the server's current time", async () => {
      await writeData("usage.json", [{ ...sampleUsage[0], updatedAt: "2026-10-01T00:00:00.000Z" }, ...sampleUsage.slice(1)]);
      expect(await put(changes)).toBeNull();
      const usage = await readData("usage.json");
      expect(usage[0].updatedAt).toBe(new Date(2026, 9, 26).toISOString());
      expect(usage.slice(1)).toEqual(sampleUsage.slice(1));
    });

    // @spec PROD-API-048
    it("sets updatedAt even when every value in the body equals the stored value", async () => {
      const { id, name, brand, category, status } = sampleUsage[1];
      expect(await put({ id, name, brand, category, status })).toBeNull();
      expect((await readData("usage.json"))[1].updatedAt).toBe(new Date(2026, 9, 26).toISOString());
    });

    // @spec PROD-UPD-004
    it("reads the time for updatedAt after the write's turn in the usage.json queue begins", async () => {
      const later = new Date(2026, 9, 26, 12);
      const blocker = modifyFile<typeof sampleUsage>("usage.json", async (usage) => {
        await new Promise((resolve) => setTimeout(resolve, 30));
        vi.setSystemTime(later);
        return usage;
      });
      const result = put(changes);
      await blocker;
      await result;
      expect((await readData("usage.json"))[0].updatedAt).toBe(later.toISOString());
    });
  });

  describe("editing a product", () => {
    // @spec PROD-API-004
    it("replaces the name, brand, and category of the matching record", async () => {
      expect(await put(changes)).toBeNull();
      const usage = await readData("usage.json");
      expect(usage[0]).toMatchObject({ name: "Renamed Primer", brand: "New Brand", category: "Foundation" });
      expect(usage.slice(1)).toEqual(sampleUsage.slice(1));
    });

    // @spec PROD-API-046
    it("sets the matching record's status to the body's status", async () => {
      expect(await put({ ...changes, status: "Decluttered" })).toBeNull();
      const usage = await readData("usage.json");
      expect(usage[0].status).toBe("Decluttered");
      expect(usage.slice(1)).toEqual(sampleUsage.slice(1));
    });

    // @spec PROD-003, PROD-API-022
    it("leaves the record's purchase, or its absence, unchanged", async () => {
      const purchase = { date: "2026-10-02", store: "Sephora", price: 3200 };
      await writeData("usage.json", [{ ...sampleUsage[0], purchase }, ...sampleUsage.slice(1)]);
      expect(await put(changes)).toBeNull();
      expect(await put({ ...changes, id: 1 })).toBeNull();
      const usage = await readData("usage.json");
      expect(usage[0].purchase).toEqual(purchase);
      expect(usage[1]).not.toHaveProperty("purchase");
    });

    // @spec PROD-004, PROD-API-026
    it("sets the matching record's shade to the body's shade", async () => {
      await writeData("usage.json", [{ ...sampleUsage[0], shade: "Berry" }, ...sampleUsage.slice(1)]);
      expect(await put({ ...changes, shade: "Plum" })).toBeNull();
      expect(await put({ ...changes, id: 1, shade: "Light" })).toBeNull();
      const usage = await readData("usage.json");
      expect(usage[0].shade).toBe("Plum");
      expect(usage[1].shade).toBe("Light");
    });

    // @spec PROD-API-027
    it("removes the matching record's shade when the body has none", async () => {
      await writeData("usage.json", [{ ...sampleUsage[0], shade: "Berry" }, ...sampleUsage.slice(1)]);
      expect(await put(changes)).toBeNull();
      expect(await put({ ...changes, id: 1 })).toBeNull();
      const usage = await readData("usage.json");
      expect(usage[0]).not.toHaveProperty("shade");
      expect(usage[1]).not.toHaveProperty("shade");
    });

    // @spec PROD-API-033
    it("sets each date the body has on the matching record", async () => {
      await writeData("usage.json", [{ ...sampleUsage[0], opened: "2026-01-01", expires: "2026-12-01" }, ...sampleUsage.slice(1)]);
      expect(await put({ ...changes, ...dates })).toBeNull();
      expect(await put({ ...changes, id: 1, removed: "2026-09-30" })).toBeNull();
      const usage = await readData("usage.json");
      expect(usage[0]).toMatchObject(dates);
      expect(usage[1].removed).toBe("2026-09-30");
    });

    // @spec PROD-API-034
    it("removes from the matching record each date the body does not have", async () => {
      await writeData("usage.json", [{ ...sampleUsage[0], ...dates }, ...sampleUsage.slice(1)]);
      expect(await put({ ...changes, expires: "2027-02-01" })).toBeNull();
      const usage = await readData("usage.json");
      expect(usage[0].expires).toBe("2027-02-01");
      expect(usage[0]).not.toHaveProperty("opened");
      expect(usage[0]).not.toHaveProperty("removed");
    });

    // @spec PROD-API-042
    it("sets each of size, rating, and notes the body has on the matching record", async () => {
      await writeData("usage.json", [{ ...sampleUsage[0], size: { amount: 30, unit: "mL" }, rating: 2 }, ...sampleUsage.slice(1)]);
      expect(await put({ ...changes, ...details })).toBeNull();
      expect(await put({ ...changes, id: 1, size: { amount: 0.25, unit: "g" } })).toBeNull();
      const usage = await readData("usage.json");
      expect(usage[0]).toMatchObject(details);
      expect(usage[1].size).toEqual({ amount: 0.25, unit: "g" });
    });

    // @spec PROD-API-043
    it("removes from the matching record each of size, rating, and notes the body does not have", async () => {
      await writeData("usage.json", [{ ...sampleUsage[0], ...details }, ...sampleUsage.slice(1)]);
      expect(await put({ ...changes, rating: 3 })).toBeNull();
      const usage = await readData("usage.json");
      expect(usage[0].rating).toBe(3);
      expect(usage[0]).not.toHaveProperty("size");
      expect(usage[0]).not.toHaveProperty("notes");
    });

    // @spec PROD-002, PROD-API-004
    it("finds the record by id, not by position", async () => {
      await writeData("usage.json", [
        { ...sampleUsage[0], id: 7 },
        { ...sampleUsage[1], id: 0 },
      ]);
      await put(changes);
      const usage = await readData("usage.json");
      expect(usage[0].name).toBe(sampleUsage[0].name);
      expect(usage[1].name).toBe("Renamed Primer");
    });

    // @spec PROD-API-005
    it("leaves the id and counts unchanged, without rolling the record over", async () => {
      vi.setSystemTime(new Date(2026, 10, 3));
      await put(changes);
      const { id, uses, currentMonth, usesThisMonth } = (await readData("usage.json"))[0];
      const before = sampleUsage[0];
      expect({ id, uses, currentMonth, usesThisMonth }).toEqual({
        id: before.id,
        uses: before.uses,
        currentMonth: before.currentMonth,
        usesThisMonth: before.usesThisMonth,
      });
    });
  });

  // @spec PROD-API-006
  it("writes usage.json once per request", async () => {
    vi.mocked(rename).mockClear();
    await post(newProduct);
    expect(rename).toHaveBeenCalledTimes(1);

    vi.mocked(rename).mockClear();
    await put(changes);
    expect(rename).toHaveBeenCalledTimes(1);
  });

  describe("validation", () => {
    // @spec PROD-API-007
    it("rejects a POST missing a required key or with any other key", async () => {
      await expectError(await post({ brand: "Saie", category: "Cleanser", status: "Backlog" }), 400);
      await expectError(await post({ name: "Dew", category: "Cleanser", status: "Backlog" }), 400);
      await expectError(await post({ name: "Dew", brand: "Saie", status: "Backlog" }), 400);
      await expectError(await post({ name: "Dew", brand: "Saie", category: "Cleanser" }), 400);
      await expectError(await post({ ...newProduct, id: 4 }), 400);
      await expectError(await post({ ...newProduct, usesThisMonth: 3 }), 400);
    });

    // @spec PROD-API-008
    it("rejects a PUT missing a required key or with any other key", async () => {
      await expectError(await put({ name: "Dew", brand: "Saie", category: "Cleanser", status: "Backlog" }), 400);
      await expectError(await put({ id: 0, brand: "Saie", category: "Cleanser", status: "Backlog" }), 400);
      await expectError(await put({ id: 0, name: "Dew", category: "Cleanser", status: "Backlog" }), 400);
      await expectError(await put({ id: 0, name: "Dew", brand: "Saie", status: "Backlog" }), 400);
      await expectError(await put({ id: 0, name: "Dew", brand: "Saie", category: "Cleanser" }), 400);
      await expectError(await put({ ...changes, usesThisMonth: 3 }), 400);
      await expectError(await put({ ...changes, uses: {} }), 400);
    });

    // @spec PROD-API-007, PROD-API-008
    it("accepts shade, opened, expires, removed, size, rating, and notes as optional keys on a POST or PUT", async () => {
      const added = await post({ ...newProduct, shade: "Berry", ...dates, ...details });
      expect(added).toBeInstanceOf(Response);
      expect((added as Response).status).toBe(200);
      expect(await put({ ...changes, shade: "Berry", ...dates, ...details })).toBeNull();
    });

    // @spec PROD-009, PROD-API-044
    it("rejects a status other than the five, matching capitalization exactly", async () => {
      for (const bad of ["in progress", "IN PROGRESS", "InProgress", "Used up", "", null, 2]) {
        await expectError(await post({ ...newProduct, status: bad }), 400);
        await expectError(await put({ ...changes, status: bad }), 400);
      }
      expect(await readData("usage.json")).toEqual(sampleUsage);

      for (const status of statuses) expect(await put({ ...changes, status })).toBeNull();
    });

    // @spec PROD-API-035
    it("rejects a size that is not an object with exactly amount and unit", async () => {
      for (const bad of ["1.7 fl oz", 1.7, null, [], {}, { amount: 1.7 }, { unit: "g" }, { amount: 1.7, unit: "g", note: "x" }]) {
        await expectError(await post({ ...newProduct, size: bad }), 400);
        await expectError(await put({ ...changes, size: bad }), 400);
      }
      expect(await readData("usage.json")).toEqual(sampleUsage);
    });

    // @spec PROD-API-036
    it("rejects a size amount that is not a finite number greater than 0", async () => {
      for (const bad of [0, -1, "1.7", null]) {
        await expectError(await post({ ...newProduct, size: { amount: bad, unit: "g" } }), 400);
        await expectError(await put({ ...changes, size: { amount: bad, unit: "g" } }), 400);
      }
      // JSON cannot carry Infinity; 1e999 parses to it.
      await expectError(await send("POST", JSON.stringify(newProduct).replace(/}$/, ',"size":{"amount":1e999,"unit":"g"}}')), 400);
      expect(await readData("usage.json")).toEqual(sampleUsage);

      expect(await put({ ...changes, size: { amount: 0.333, unit: "g" } })).toBeNull();
    });

    // @spec PROD-API-037
    it("rejects a size unit other than oz, fl oz, g, and mL, matching exactly", async () => {
      for (const bad of ["ml", "ML", "floz", "fl. oz", "lb", "", null]) {
        await expectError(await post({ ...newProduct, size: { amount: 1, unit: bad } }), 400);
        await expectError(await put({ ...changes, size: { amount: 1, unit: bad } }), 400);
      }
      expect(await readData("usage.json")).toEqual(sampleUsage);

      for (const unit of ["oz", "fl oz", "g", "mL"]) expect(await put({ ...changes, size: { amount: 1, unit } })).toBeNull();
    });

    // @spec PROD-API-038
    it("rejects a rating that is not an integer from 1 to 5", async () => {
      for (const bad of [0, 6, 3.5, "4", null]) {
        await expectError(await post({ ...newProduct, rating: bad }), 400);
        await expectError(await put({ ...changes, rating: bad }), 400);
      }
      expect(await readData("usage.json")).toEqual(sampleUsage);

      for (const rating of [1, 5]) expect(await put({ ...changes, rating })).toBeNull();
    });

    // @spec PROD-API-039
    it("rejects notes that are not a string, are blank, or have surrounding whitespace", async () => {
      for (const bad of ["", "   ", " Nice", "Nice ", "Nice\n", 3, null]) {
        await expectError(await post({ ...newProduct, notes: bad }), 400);
        await expectError(await put({ ...changes, notes: bad }), 400);
      }
      expect(await readData("usage.json")).toEqual(sampleUsage);

      expect(await put({ ...changes, notes: "Line one\n\nLine two" })).toBeNull();
    });

    // @spec PROD-API-029
    it("rejects a date that is not a real calendar date in YYYY-MM-DD form", async () => {
      for (const key of ["opened", "expires", "removed"]) {
        for (const bad of ["", "2026-02-30", "2026-1-05", "2026-10-1", "Oct 1, 2026", "2026-13-01", 20261001, null]) {
          await expectError(await post({ ...newProduct, [key]: bad }), 400);
          await expectError(await put({ ...changes, [key]: bad }), 400);
        }
      }
      expect(await readData("usage.json")).toEqual(sampleUsage);
    });

    // @spec PROD-API-030
    it("rejects an opened or removed date after today, but accepts today and any expiry date", async () => {
      for (const key of ["opened", "removed"]) {
        await expectError(await post({ ...newProduct, [key]: "2026-10-27" }), 400);
        await expectError(await put({ ...changes, [key]: "2026-10-27" }), 400);
      }
      expect(await readData("usage.json")).toEqual(sampleUsage);

      expect(await put({ ...changes, opened: "2026-10-26", removed: "2026-10-26", expires: "2030-01-01" })).toBeNull();
    });

    // @spec PROD-API-023
    it("rejects a shade that is not a string, is blank, or has surrounding whitespace", async () => {
      for (const bad of ["", "   ", " Berry", "Berry ", 3, null]) {
        await expectError(await post({ ...newProduct, shade: bad }), 400);
        await expectError(await put({ ...changes, shade: bad }), 400);
      }
      expect(await readData("usage.json")).toEqual(sampleUsage);
    });

    // @spec PROD-API-009
    it("rejects a name or brand that is not a string, is blank, or has surrounding whitespace", async () => {
      for (const bad of ["", "   ", " Dew", "Dew ", 3, null]) {
        await expectError(await post({ ...newProduct, name: bad }), 400);
        await expectError(await post({ ...newProduct, brand: bad }), 400);
        await expectError(await put({ ...changes, name: bad }), 400);
        await expectError(await put({ ...changes, brand: bad }), 400);
      }
    });

    // @spec PROD-API-010
    it("rejects a category that is not configured, matching its spelling exactly", async () => {
      await expectError(await post({ ...newProduct, category: "Moisturizer" }), 400);
      await expectError(await post({ ...newProduct, category: "cleanser" }), 400);
      await expectError(await put({ ...changes, category: "Moisturizer" }), 400);
    });

    // @spec PROD-API-010
    it("rejects every category when none are configured", async () => {
      await writeData("configs.json", { routines: {} });
      await expectError(await post(newProduct), 400);
    });

    // @spec PROD-API-011
    it("rejects a PUT id that is not an integer matching a product", async () => {
      await expectError(await put({ ...changes, id: 99 }), 400);
      await expectError(await put({ ...changes, id: "0" }), 400);
      await expectError(await put({ ...changes, id: 0.5 }), 400);
      await expectError(await put({ ...changes, id: null }), 400);
    });

    // @spec PROD-API-012
    it("rejects a body that is not valid JSON or not an object", async () => {
      for (const method of ["POST", "PUT"] as const) {
        await expectError(await send(method, "{not json"), 400);
        await expectError(await send(method, "[]"), 400);
        await expectError(await send(method, "null"), 400);
        await expectError(await send(method, '"text"'), 400);
      }
    });

    // @spec PROD-API-013
    it("responds 400 with an error message on validation failure", async () => {
      await expectError(await post({ ...newProduct, category: "Moisturizer" }), 400);
    });

    // @spec PROD-API-014
    it("leaves usage.json unchanged on validation failure", async () => {
      await post({ ...newProduct, name: "" });
      await put({ ...changes, id: 99 });
      await send("POST", "{not json");
      expect(await readData("usage.json")).toEqual(sampleUsage);
    });
  });

  describe("holding both files", () => {
    // @spec PROD-API-028
    it("checks the category and writes the product without a category edit landing in between", async () => {
      await writeData("configs.json", { ...sampleConfigs, categories: { ...sampleConfigs.categories, lips: ["Toner"] } });

      // A slow category edit that removes Toner, already holding configs.json when the product save arrives.
      const removal = modifyFile("configs.json", async (configs: typeof sampleConfigs) => {
        await new Promise((resolve) => setTimeout(resolve, 30));
        return { ...configs, categories: sampleConfigs.categories };
      });
      const result = await put({ ...changes, category: "Toner" });
      await removal;

      await expectError(result, 400);
      expect((await readData("usage.json"))[0].category).toBe("Primer");
    });
  });

  describe("other methods", () => {
    // @spec PROD-API-018
    it.each(["PATCH", "DELETE"] as const)("responds 405 with an error message to %s", async (method) => {
      await expectError(await send(method, JSON.stringify(changes)), 405);
    });

    // @spec PROD-API-019
    it.each(["PATCH", "DELETE"] as const)("leaves usage.json unchanged on %s", async (method) => {
      // A body that POST would accept, so only the method can be what stops the write.
      await send(method, JSON.stringify(newProduct));
      expect(await readData("usage.json")).toEqual(sampleUsage);
    });
  });

  describe("storage failures", () => {
    beforeEach(() => {
      vi.spyOn(console, "error").mockImplementation(() => {});
    });

    // @spec PROD-API-015
    it("responds 500 when configs.json cannot be read", async () => {
      await rm(`${dataDir()}/configs.json`);
      await expectError(await post(newProduct), 500);
      await expectError(await put(changes), 500);
    });

    // @spec PROD-API-015
    it("responds 500 when usage.json cannot be read", async () => {
      await rm(`${dataDir()}/usage.json`);
      await expectError(await post(newProduct), 500);
      await expectError(await put(changes), 500);
    });

    // @spec PROD-API-015
    it("responds 500 when usage.json cannot be written", async () => {
      await chmod(dataDir(), 0o555);
      try {
        await expectError(await post(newProduct), 500);
        await expectError(await put(changes), 500);
      } finally {
        await chmod(dataDir(), 0o755);
      }
    });

    // @spec PROD-API-016
    it("leaves usage.json unchanged when it cannot be written", async () => {
      await chmod(dataDir(), 0o555);
      try {
        await post(newProduct);
        await put(changes);
      } finally {
        await chmod(dataDir(), 0o755);
      }
      expect(await readData("usage.json")).toEqual(sampleUsage);
    });

    // @spec PROD-API-016
    it("leaves usage.json unchanged when configs.json cannot be read", async () => {
      await rm(`${dataDir()}/configs.json`);
      await post(newProduct);
      await put(changes);
      expect(await readData("usage.json")).toEqual(sampleUsage);
    });
  });
});
