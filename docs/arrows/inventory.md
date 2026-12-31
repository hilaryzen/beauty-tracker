# Arrow: inventory

The inventory table on the home page: every product with its details, purchase, and use counts, grouped by category group and filterable by category, sorted by status, with per-product logging controls and a line naming the most recently updated product.

## Status

**MAPPED** — not yet audited; sampled 2026-11-27. All specs implemented with tests.

## References

### HLD
- docs/high-level-design.md

### LLD
- docs/intent/inventory/inventory-design.md

### EARS
- docs/intent/inventory/inventory-specs.md (74 specs)

### Tests
- src/features/inventory/inventory-table.test.tsx

### Code
- src/features/inventory/inventory-table.tsx
- src/assets/data/configs.json (`categories` key — consumed for tabs, the category filter, and sort order)

## Architecture

**Purpose:** Show every product record in one table, sorted by status and then category with a tab per category group and a multi-select category filter within the selected tab, showing each product's status as a colored badge, size, cost (its purchase price), rating, use counts, and purchase, opened, expiring, and removed dates, show above the table when the data was last changed and which product changed, and let the user add or remove a use. Depends on the products segment for the record, categories, product dialog, and `updatedAt` time format, on the purchases segment for the purchase date and price, and on the usage segment for logging.

**Key Components:**
1. `InventoryTable` — "All" and per-group tabs, with the selected group kept in the URL's `group` parameter, a Categories checkbox menu with the checked categories kept in repeated `category` parameters, a last-updated line before the Categories dropdown naming the product with the latest `updatedAt`, over a table with Status as its first column, shown as a badge colored by status, sorted by status position and then category position across all groups, with per-row +/- controls that call `useUsage` and Edit buttons, plus an Add product button; both open the products segment's dialog (`inventory-table.tsx`)

## Spec Coverage

| Category | Spec IDs | Implemented | Deferred | Gaps |
|----------|----------|-------------|----------|------|
| UI | INV-UI-001 to INV-UI-072 | 72 | 0 | 0 |
| Logging controls | INV-LOG-001, INV-LOG-002 | 2 | 0 | 0 |

**Summary:** 74 specs, all `[x]`.

## Key Findings

None open.
