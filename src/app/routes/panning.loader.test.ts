import { rm } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dataDir, readData, sampleConfigs, settle, writeData } from "@/test/data-dir";
import { loader } from "./panning";

// A record from last month: loading through usage's loader would roll it over.
const lastMonth = {
  id: 0,
  name: "Hydro Grip Primer",
  brand: "Milk Makeup",
  category: "Primer",
  status: "Opened",
  uses: {},
  currentMonth: "2026-11",
  usesThisMonth: 2,
};

describe("panning page", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 31));
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function expectDataError() {
    const result = await settle(() => loader());
    expect(result).toBeInstanceOf(Response);
    const response = result as Response;
    expect(response.status).toBe(500);
    expect(response.statusText).toBe("Your data could not be loaded.");
  }

  // @spec SHELL-PAN-003
  it("responds 500 with 'Your data could not be loaded.' when configs.json or usage.json cannot be read", async () => {
    await writeData("usage.json", [lastMonth]);
    await expectDataError();

    await rm(`${dataDir()}/usage.json`);
    await writeData("configs.json", sampleConfigs);
    await expectDataError();
  });

  // @spec SHELL-PAN-004
  it("loads the product records and categories, leaving usage.json unchanged", async () => {
    await writeData("usage.json", [lastMonth]);
    await writeData("configs.json", sampleConfigs);
    expect(await loader()).toEqual({ usage: [lastMonth], categories: sampleConfigs.categories });
    expect(await readData("usage.json")).toEqual([lastMonth]);
  });
});
