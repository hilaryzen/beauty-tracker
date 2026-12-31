# Arrow: panning

The panning page: how many products are still owned (status `In Progress`, `Opened`, or `Backlog`) in each category, in each category group, and overall.

## Status

**MAPPED** — not yet audited; sampled 2026-12-31. All specs implemented with tests.

## References

### HLD
- docs/high-level-design.md

### LLD
- docs/intent/panning/panning-design.md

### EARS
- docs/intent/panning/panning-specs.md (16 specs)

### Tests
- src/features/panning/count-owned.test.ts
- src/features/panning/panning-summary.test.tsx

### Code
- src/features/panning/count-owned.ts
- src/features/panning/panning-summary.tsx

## Architecture

**Purpose:** Show, before a purchase, how much is left to use up: the number of products still owned per configured category under a heading row carrying its group's total, then rows for categories not in `configs.json` and for products with no category, then an Overall count. Reads only; depends on the products segment for the product record, its status, and the configured categories.

**Key Components:**
1. `countOwned()` — a pure function of the product records and configured categories that returns the group, category, unlisted, no-category, and overall counts (`src/features/panning/count-owned.ts`)
2. `PanningSummary` — the table of those counts, or "No products still owned." when there are none (`src/features/panning/panning-summary.tsx`)

## Spec Coverage

| Category | Spec IDs | Implemented | Deferred | Gaps |
|----------|----------|-------------|----------|------|
| Still owned | PAN-OWN-001, PAN-OWN-002 | 2 | 0 | 0 |
| Panning summary | PAN-UI-001 to PAN-UI-015 (no PAN-UI-004) | 14 | 0 | 0 |

**Summary:** 16 specs, all `[x]`.

## Key Findings

None open.
