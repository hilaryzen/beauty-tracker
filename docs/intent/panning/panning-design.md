---
parent: high-level-design
prefix: PAN
---

# Panning

## Context and Design Philosophy

The panning segment shows how much is left to use up before buying more (HLD *Approach*, panning): the number of products still owned in each category, in each category group, and overall. It answers "how many do I already have in this category?" in one place, before a purchase.

A product is **still owned** when its `status` is `In Progress`, `Opened`, or `Backlog` (products design, *Product Status*). Products that are `Panned` or `Decluttered` are no longer owned and are not counted. A product with no `status`, or one that is not one of the five (possible only by a hand edit), is not counted either: the count follows the three owned statuses exactly, and the inventory table shows such a product with an empty Status cell, where it can be found and fixed.

The segment only reads product records and categories; it changes no data and has no API route. The products segment owns the record, its `status`, and `configs.json → categories` (products design, *Product Record*, *Categories*).

## Panning Summary

`PanningSummary` (`src/features/panning/panning-summary.tsx`) renders one table with a Category column and an Owned column. The counts come from `countOwned()` (`src/features/panning/count-owned.ts`), a pure function of the product records and the configured categories.

```
Category          Owned
skincare              6
  Cleanser            2
  Moisturizer         4
makeup                3
  Blush               3
Glitter               1
No category           1
Overall              11
```

- **Rows** — every row has its label in the Category column and its count in the Owned column.
- **Group rows** — the category groups of `configs.json → categories`, in configured order. Each group shown has a heading row with the group name and the sum of its category rows, followed by its category rows.
- **Category rows** — under its group, one row per configured category, in the group's configured order, with the number of products still owned whose `category` is that category.
- **Categories with none owned** — a category with no product still owned is not listed. A group with no category listed has no heading row.
- **Unlisted categories** — a still-owned product whose `category` is text that does not exactly equal a category in `configs.json → categories` (possible only by a hand edit) is counted in a row of its own for that category name, after the last group. A name that differs from a configured category only in capitalization, such as `blush` beside `Blush`, is unlisted. Such rows have no group heading, and are in alphabetical order by category name (`localeCompare`). When `configs.json` has no `categories` key, every still-owned product's category is unlisted.
- **No category** — still-owned products whose `category` is missing or is not text (possible only by a hand edit) are counted in one row labeled `No category`, after the unlisted category rows.
- **Style** — category rows' names are indented under their group heading. Group heading rows and the Overall row are in bold, both label and count. Unlisted category rows and the No category row are not indented.
- **Overall row** — the last row, labeled `Overall`, with the number of products still owned. Because every still-owned product is counted in exactly one category row or in the No category row, those rows always sum to Overall.
- **Nothing owned** — when no product is still owned, the page shows the message "No products still owned." in place of the table.

## Page Data

The panning page loader (app-shell design, *Panning Page*) reads `usage.json` and `configs.json` through the data store and passes the product records and categories to `PanningSummary`. It reads `usage.json` directly rather than through usage's loader, so loading the page applies no month rollover; the page uses only each product's category and status.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|----------|--------|------------------------|-----------|
| What is counted | Products whose status is `In Progress`, `Opened`, or `Backlog` | Panned products; owned and panned side by side; one count per status | The page answers how much is left to use up before buying more, which only the products still owned measure |
| Products with no or an unrecognized status | Not counted | Counted as owned, as `isFinished()` treats them as not finished | Counting only the three owned statuses keeps the definition exact. Only a hand edit can store such a status, and the inventory table shows the product with an empty Status cell, where editing it fixes it |
| Layout | One table, each group's heading row carrying the group's total above its categories, then an Overall row | A subtotal row after each group's categories, with an empty heading row; group headings without totals; a flat list of categories | Groups match how products are browsed (the inventory's group tabs). Putting the group's total on its heading row answers "how much skincare do I have?" without adding up rows and without a row of its own, so the table stays short |
| Categories with none owned | Not listed, and a group with none listed is not shown | Listed with 0 | The page is about what is left to use up, so a fully panned category has nothing to show. The settings page's category editor still lists every configured category |
| Products in an unlisted category | A row of their own after the groups, ordered by category name | Counted in Overall only; not counted | The category rows always sum to Overall, and a hand-edited category is visible rather than hidden in the total |
| Matching a product's category to the configured ones | Exact match: a name differing only in capitalization is an unlisted category | Match ignoring capitalization | Matches how the inventory table's tabs and filter treat categories, and shows the hand-edited spelling where it can be noticed |
| Products with no category | One `No category` row after the unlisted rows | Counted in Overall only | Keeps the rows summing to Overall, as for unlisted categories |
| Month rollover on load | Not applied | Load through usage's loader | The page uses no use counts, so rollover would only add a write to a read-only page, as on the purchases page |

## References

- src/features/panning/panning-summary.tsx
- src/features/panning/count-owned.ts
- src/features/products/product-status.ts
- docs/intent/products/products-design.md
- docs/intent/app-shell/app-shell-design.md
