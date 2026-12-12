---
parent: high-level-design
prefix: USAGE
---

# Usage

## Context and Design Philosophy

The usage segment is the core of beauty-tracker: a running count of how often each product is used each month. The products segment defines the product record and its rules (products design, *Product Record*), and usage owns every change to its count fields: `uses`, `currentMonth`, and `usesThisMonth`. These counts are the denominator of cost per use (HLD Goal 2) and the "how much do I use it" half of the inventory table (Goal 3; inventory design), so they must be trustworthy — never negative, never silently lost.

Logging must stay one click (HLD *Low friction over precision*). A click sends only the change — which products, +1 or −1 — and the server applies it to the current file. The client never rewrites the product list.

## Month Rollover

When a month ends, each product's current count moves into its history. Rollover runs on the server whenever usage data is loaded — by the home page loader, a GET of `/api/usage`, or before a logging change is applied:

1. Determine the current month (`YYYY-MM`) from the server's local clock.
2. For each record whose `currentMonth` is earlier than the current month: add `usesThisMonth` to `uses[currentMonth]`, set `usesThisMonth` to 0, and set `currentMonth` to the current month.
3. If any record changed, write `usage.json` before returning.

Rollover and logging both change `usage.json` through the data store's per-file update queue (data-store design, *Serialized updates*), so a rollover and a click arriving together never overwrite each other. Rollover changes only the count fields — `uses`, `currentMonth`, and `usesThisMonth` — and logging changes only `usesThisMonth` and `updatedAt`; every other field of a record, including fields other segments own such as `purchase`, is kept as it was. Rollover never sets `updatedAt`, since moving counts into history is not a change the user made (HLD *Last-updated record*).

A record whose `currentMonth` equals or is later than the current month is left unchanged — rollover only moves counts forward, so a misset clock never rewrites history. Months with no app activity get no `uses` entry; a missing month means zero uses.

**Malformed records.** If any record's `currentMonth` is missing or not in `YYYY-MM` form, loading treats `usage.json` as unreadable — the home page shows its data error and `/api/usage` responds 500 — until the file is fixed. Without a valid month, rollover cannot tell whether a count belongs to an earlier month, and saving any change on top of the record would bury the problem.

If the rollover write fails, loading fails: the home page shows the error page, and `/api/usage` responds 500. Serving rolled-over data that was never saved would show the user history that disappears on the next load.

The server-side function that loads usage data with rollover applied is the only way other segments read counts from `usage.json`. The products segment does not use counts, so it reads records through the data store instead.

## Logging a Use

`useUsage()` (`src/features/usage/use-usage.ts`) returns `addUsesToItems(ids)` and `removeUsesFromItems(ids)`. Each call POSTs `{ ids, delta }` to `/api/usage`, where `delta` is `1` or `-1`.

Every click counts: each call sends its own request, and a later click never cancels an earlier request still in flight.

The route action, on the server, inside the `usage.json` update queue:

1. Validates the body's shape (see API).
2. Loads `usage.json` with rollover applied, and checks that every id matches a product.
3. For each product whose `id` is in `ids`, adds `delta` to `usesThisMonth`, but never below 0 — a −1 on a product already at 0 leaves it at 0 while the other products in the request still decrease.
4. Sets `updatedAt` on the products whose `usesThisMonth` changed, in the order `ids` lists them, with the products segment's `stampUpdatedAt` (products design, *Last Updated Time*). A product a −1 left at 0 did not change, so it keeps its `updatedAt`. For a routine, `ids` is the routine's products in order (routines design, *Logging a Routine*), so the last product the routine lists that changed gets the latest time.
5. Writes `usage.json` once.

After a successful save, `useUsage` revalidates the page's loaders, so the home page re-reads the file and re-renders.

Callers pass a list of ids, so the same hook serves single-product logging (inventory segment, from the inventory table's +/- controls) and multi-product logging (routines segment).

**Save failures.** When the POST responds with an error (400 or 500), or gets no response at all (for example, the server is not running), `useUsage` shows an error notification saying the change was not saved. The page keeps showing the last saved data, since the loader is revalidated only after a successful action.

## API

| Endpoint | Method | Request | Response |
|---|---|---|---|
| `/api/usage` | GET | — | Full `Product[]`, with rollover applied; 500 with `{ "error": "<message>" }` if unreadable |
| `/api/usage` | POST | `{ "ids": [integer, ...], "delta": 1 \| -1 }` | `null`; changes applied |
| `/api/usage` | POST (invalid) | Body failing validation | 400 with `{ "error": "<message>" }`; file unchanged |
| `/api/usage` | POST (storage failure) | Any | 500 with `{ "error": "<message>" }`; file unchanged |

A POST body is valid when `ids` is a non-empty array of distinct integers that each match a product's `id`, `delta` is `1` or `-1`, and there are no other keys. The error message describes the first failure found.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|----------|--------|------------------------|-----------|
| Logging write model | Client sends `{ ids, delta }`; server applies it to the current file inside the per-file update queue | Client sends the whole updated list | Applying the change on the server, one update at a time, means no click is lost to stale data or overlapping requests; only the small request body needs validating |
| Rapid clicks | Every click sends its own uncancelled request | One shared fetcher that cancels in-flight submissions | Each click is a real use; cancellation would make a double-click count once or twice depending on timing |
| Count floor | Counts never go below 0; −1 at 0 is a no-op | Allow negatives | The − control is an undo for a mistaken +; negative counts would distort cost per use |
| Monthly history shape | Closed months in `uses`; current month in `usesThisMonth` tagged with `currentMonth` | Single map including current month; lifetime total only | The tag lets the server roll counts over without user action; monthly counts serve the goals (HLD Key Design Decisions) |
| Month rollover | Automatic on load, using the server's local clock | Manual "close month" action | No user action needed (*Low friction over precision*) |
| Rollover write failure | Loading fails with an error | Serve rolled-over data unsaved and retry next load | Unsaved rollover would show history that vanishes on reload |
| Duplicate ids in a logging request | Rejected as invalid | Count each occurrence; count once | No caller has a reason to send one — routines may not list a product twice — so a duplicate signals a bug |
| Save failure feedback | Error notification; page keeps last saved data | Silent failure; optimistic update with rollback | The user must know a use wasn't recorded; showing saved data needs no rollback logic |
| `updatedAt` on a −1 at 0 | Left as it was | Set it, since the click was received | Nothing about the product changed, so naming it as the last change would point at a product that is the same as before |
| Typed count corrections | None; the +/- controls are the only way to change a count | A typed count in the inventory table or product dialog | One write path for counts keeps them trustworthy. The cost is that a large miscount takes many clicks. Closed months stay as recorded, so cost per use cannot change by accident |

## References

- src/features/usage/use-usage.ts
- src/features/usage/usage.server.ts
- src/app/routes/api.usage.ts
- docs/intent/products/products-design.md
- docs/intent/inventory/inventory-design.md
- docs/intent/data-store/data-store-design.md
- docs/arrows/usage.md
