// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Provider } from "@/components/ui/provider";
import type { Product } from "@/features/products/types";
import type { Categories } from "@/features/products/use-product-editor";
import { responsiveStyles } from "@/test/css";
import { stubMatchMedia } from "@/test/render";
import { PanningSummary } from "./panning-summary";

let nextId = 0;

// Records as stored; `category` and `status` may be any value, since a hand edit can store one.
function product(category: unknown, status: unknown = "Opened"): Product {
  return { id: nextId++, name: "Product", brand: "Brand", category, status, uses: {}, currentMonth: "2026-12", usesThisMonth: 0 } as Product;
}

function noCategory(): Product {
  const record = product(undefined);
  delete (record as Partial<Product>).category;
  return record;
}

// Groups and categories in an order that is not alphabetical, so configured order is observable.
const categories: Categories = {
  skincare: ["Moisturizer", "Cleanser"],
  makeup: ["Primer", "Blush"],
  lips: ["Lipstick"],
};

const usage = [
  product("Moisturizer"),
  product("Moisturizer", "In Progress"),
  product("Cleanser", "Backlog"),
  product("Blush"),
  product("Primer", "Panned"),
  product("Lipstick", "Decluttered"),
  product("Glitter"),
  product("blush"),
  product("Brow gel"),
  noCategory(),
  product(42),
];

// Pass `null` for `configured` to render with no categories, as when configs.json has no `categories` key.
function renderSummary(records: Product[] = usage, configured: Categories | null = categories) {
  stubMatchMedia();
  return render(
    <Provider>
      <PanningSummary usage={records} categories={configured ?? undefined} />
    </Provider>,
  );
}

// The body rows of the table, each as the text of its cells.
function bodyRows() {
  const table = screen.getByRole("table");
  const [, body] = within(table).getAllByRole("rowgroup");
  return within(body).getAllByRole("row").map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent));
}

function rowCells(label: string) {
  const table = screen.getByRole("table");
  const [, body] = within(table).getAllByRole("rowgroup");
  const row = within(body).getAllByRole("row").find((tr) => within(tr).getAllByRole("cell")[0].textContent === label);
  if (!row) throw new Error(`No row labeled ${label}`);
  return within(row).getAllByRole("cell");
}

const indent = (cell: Element) => responsiveStyles(cell).base["padding-inline-start"];
const weight = (cell: Element) => responsiveStyles(cell).base["font-weight"] ?? "";

const expectedRows = [
  ["skincare", "3"],
  ["Moisturizer", "2"],
  ["Cleanser", "1"],
  ["makeup", "1"],
  ["Blush", "1"],
  ["blush", "1"],
  ["Brow gel", "1"],
  ["Glitter", "1"],
  ["No category", "2"],
  ["Overall", "9"],
];

describe("the panning summary", () => {
  // @spec PAN-UI-001
  it("shows a table with a Category column followed by an Owned column", () => {
    renderSummary();
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["Category", "Owned"]);
  });

  // @spec PAN-UI-002
  it("shows a heading row for each group with a still-owned product, in configured order, with the group's total", () => {
    renderSummary();
    const rows = bodyRows();
    expect(rows).toContainEqual(["skincare", "3"]);
    expect(rows).toContainEqual(["makeup", "1"]);
    expect(rows.findIndex(([label]) => label === "skincare")).toBeLessThan(rows.findIndex(([label]) => label === "makeup"));
  });

  // @spec PAN-UI-003
  it("shows each group's categories with still-owned products after its heading row, in configured order", () => {
    renderSummary();
    expect(bodyRows().slice(0, 5)).toEqual(expectedRows.slice(0, 5));
  });

  // @spec PAN-UI-005
  it("does not show a configured category with no still-owned product", () => {
    renderSummary();
    expect(bodyRows().map(([label]) => label)).not.toContain("Primer");
  });

  // @spec PAN-UI-006
  it("does not show a group none of whose categories has a still-owned product", () => {
    renderSummary();
    const labels = bodyRows().map(([label]) => label);
    expect(labels).not.toContain("lips");
    expect(labels).not.toContain("Lipstick");
  });

  // @spec PAN-UI-007
  it("shows categories that are not configured, matched exactly, after the groups in alphabetical order", () => {
    renderSummary();
    expect(bodyRows().slice(5, 8)).toEqual([["blush", "1"], ["Brow gel", "1"], ["Glitter", "1"]]);
  });

  // @spec PAN-UI-008
  it("shows every category as unconfigured, with no group rows, when configs.json has no categories", () => {
    renderSummary([product("Moisturizer"), product("Moisturizer"), product("Cleanser")], null);
    expect(bodyRows()).toEqual([["Cleanser", "1"], ["Moisturizer", "2"], ["Overall", "3"]]);
  });

  // @spec PAN-UI-009
  it("counts products with no category, or one that is not text, in a No category row after the unconfigured categories", () => {
    renderSummary();
    expect(bodyRows()[8]).toEqual(["No category", "2"]);
  });

  // @spec PAN-UI-010
  it("shows Overall, the number of still-owned products, as the last row", () => {
    renderSummary();
    expect(bodyRows().at(-1)).toEqual(["Overall", "9"]);
    expect(bodyRows()).toEqual(expectedRows);
  });

  // @spec PAN-UI-011
  it("shows a message in place of the table when no product is still owned", () => {
    renderSummary([product("Blush", "Panned"), product("Cleanser", "Decluttered")]);
    expect(screen.getByText("No products still owned.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  // @spec PAN-UI-012
  it("indents configured category names under their group heading", () => {
    renderSummary();
    const heading = indent(rowCells("skincare")[0]);
    expect(indent(rowCells("Moisturizer")[0])).toBeDefined();
    expect(indent(rowCells("Moisturizer")[0])).not.toBe(heading);
    expect(indent(rowCells("Blush")[0])).toBe(indent(rowCells("Moisturizer")[0]));
  });

  // @spec PAN-UI-013
  it("does not indent unconfigured category names or No category", () => {
    renderSummary();
    const heading = indent(rowCells("skincare")[0]);
    expect(indent(rowCells("Glitter")[0])).toBe(heading);
    expect(indent(rowCells("No category")[0])).toBe(heading);
  });

  // @spec PAN-UI-014
  it("shows group heading rows and the Overall row in bold, both label and count", () => {
    renderSummary();
    for (const label of ["skincare", "makeup", "Overall"]) {
      for (const cell of rowCells(label)) expect(weight(cell)).toMatch(/bold/);
    }
    for (const label of ["Moisturizer", "Glitter", "No category"]) {
      for (const cell of rowCells(label)) expect(weight(cell)).not.toMatch(/bold/);
    }
  });

  // @spec PAN-UI-015
  it("shows each row's label in the Category column and its count in the Owned column", () => {
    renderSummary();
    for (const cells of bodyRows()) {
      expect(cells).toHaveLength(2);
      expect(cells[1]).toMatch(/^\d+$/);
    }
  });
});
