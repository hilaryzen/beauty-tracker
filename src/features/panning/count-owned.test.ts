import { describe, expect, it } from "vitest";
import type { Product } from "@/features/products/types";
import { countOwned } from "./count-owned";

// Records as stored; `status` may be any value, since a hand edit can store one.
function product(id: number, status: unknown, category = "Blush"): Product {
  return { id, name: `Product ${id}`, brand: "Brand", category, status, uses: {}, currentMonth: "2026-12", usesThisMonth: 0 } as Product;
}

describe("which products count as still owned", () => {
  // @spec PAN-OWN-001
  it("counts products that are In Progress, Opened, or Backlog", () => {
    const usage = [product(0, "In Progress"), product(1, "Opened"), product(2, "Backlog")];
    expect(countOwned(usage, { makeup: ["Blush"] }).overall).toBe(3);
  });

  // @spec PAN-OWN-002
  it("does not count products that are Panned, Decluttered, missing a status, or have any other status", () => {
    const missing = product(2, undefined);
    delete (missing as Partial<Product>).status;
    const usage = [product(0, "Panned"), product(1, "Decluttered"), missing, product(3, "Used up"), product(4, "in progress"), product(5, "Opened")];
    expect(countOwned(usage, { makeup: ["Blush"] }).overall).toBe(1);
  });
});
