# High-Level Design: beauty-tracker

## Problem

It is hard to judge whether a beauty product was worth what it cost, and easy to buy another product in a category you already have covered. A receipt says what you paid, and a drawer says what you own, but neither says how much you actually use each product. Without that, "was this worth it?" and "do I need another one?" are guesses.

## Approach

Track three things per product and combine them:

- **Usage** — a running count of how often each product is used, kept per month. Logging must be fast enough to do every day: one click per product, or one click per routine for products used together.
- **Purchases** — what each product cost: the date it was bought, the store, and the price paid. Each product record is bought at most once; buying the same item again means adding a new product record, so each bottle has its own uses and its own price. Products bought on the same date at the same store show together as one purchase. Combined with usage, this gives **cost per use**: the product's purchase price divided by its total uses.
- **Inventory** — every tracked product, grouped by category, with the products in use listed first and those used up or gotten rid of listed last. Before buying, you can see what you already have in that category and how much each is used. Above the table, a last-updated line names the most recently changed product and when it changed, so you can confirm a change was recorded and see when the data was last touched.

**Panning** means using a product up before buying more. A panning page counts the products still owned (status `In Progress`, `Opened`, or `Backlog`) in each category and overall, so you can see how much is left to use up in a category before buying another product for it.

All data is entered by hand in the app. The app shows numbers; the user draws conclusions.

## Target Users

A single person tracking their own skincare and makeup collection, using the app on their own computer.

## Goals

1. Logging a use takes one click — per product, or per routine.
2. For every product with a recorded price, the app shows its cost per use.
3. For any category, the app shows every product you own in it, with its use counts.
4. Every kind of data — products, uses, routines, categories, purchases — can be created and edited in the app, without opening a data file.

## Non-Goals

- **Multiple users or accounts.** One person's collection only.
- **Remote or mobile access.** The app runs locally on the user's computer.
- **Product catalog lookups.** No fetching product details, ingredients, or prices from external sources.
- **Automatic imports.** No importing purchases from receipts, email, or order history.
- **Recommendations.** The app does not suggest what to buy, discard, or use next.

## Tenets

In priority order — when two conflict, the higher one wins.

1. **The app is the only writer.** Data changes go through the app, which validates them; data files are storage, not an editing surface.
2. **Low friction over precision.** When logging must trade effort against exactness, choose fewer clicks and let the user correct mistakes afterward.
3. **Simplicity over robustness.** For a single local user, accept rare edge cases rather than adding machinery to prevent them.

## System Design

A React Router app rendered on the server, storing all data as JSON files on the local machine. Eight segments, all at the root level of the design tree:

| Segment | Purpose | Design | Spec prefix |
|---|---|---|---|
| products | Product records, categories, adding and editing products, the category editor | [products-design.md](intent/products/products-design.md) | `PROD` |
| usage | Monthly use counts, month rollover, logging a use | [usage-design.md](intent/usage/usage-design.md) | `USAGE` |
| inventory | The inventory table on the home page: every product with its details and use counts, category-group tabs, a category filter, the +/- logging controls, and the last-updated line | [inventory-design.md](intent/inventory/inventory-design.md) | `INV` |
| routines | Named product groups logged together in one click, the routine editor | [routines-design.md](intent/routines/routines-design.md) | `ROUT` |
| purchases | A product's purchase, adding purchases, the purchase list | [purchases-design.md](intent/purchases/purchases-design.md) | `PURCH` |
| panning | The panning page: how many products are still owned in each category and overall | [panning-design.md](intent/panning/panning-design.md) | `PAN` |
| data-store | JSON file storage, dev/prod data folders, configuration API | [data-store-design.md](intent/data-store/data-store-design.md) | `STORE` |
| app-shell | Root layout, theme, error page, routes, navigation, page composition, shared controls | [app-shell-design.md](intent/app-shell/app-shell-design.md) | `SHELL` |

```mermaid
flowchart TD
  shell[app-shell: pages] --> routines
  shell -->|settings page shows the category editor| products
  shell -->|settings page shows the routine editor| routines
  shell --> inventory
  shell --> purchases
  shell --> panning
  panning -->|counts product records by category and status| products
  purchases -->|opens the product dialog, finds products by id| products
  purchases -->|/api/purchases| store
  routines -->|logs via useUsage| usage
  routines -->|finds products by id| products
  routines -->|shows purchase dates in the routine editor| purchases
  inventory -->|logs via useUsage| usage
  inventory -->|opens the product dialog| products
  inventory -->|shows purchase prices and dates| purchases
  usage -->|reads the product record type| products
  usage -->|/api/usage| store[data-store: JSON files]
  products -->|/api/products, /api/configs, /api/categories| store
  shell -->|page loaders read| store
```

## Key Design Decisions

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| Deployment | Local server-rendered web app | Hosted web app; native mobile app | Single user on one computer; no hosting, accounts, or sync needed |
| Storage | JSON files on local disk | SQLite; hosted database | Small data, one writer, no infrastructure; consistent with *Simplicity over robustness* |
| Usage granularity | Counts per product per month | Timestamped log of each use; a single lifetime total | Monthly counts answer cost-per-use and usage-trend questions at a fraction of the data; per-use timestamps add nothing the goals need |
| Write validation | Each segment validates writes to the data it owns, at the API route that accepts them; the data store only reads and writes files | Central per-file schemas enforced by the data store; validation only in editing forms | Keeps data rules with the segment that defines the data and adds no dependency; form-only validation would let other callers bypass *The app is the only writer* |
| Product ownership | A products segment owns the record and categories; usage depends on it and owns changes to counts, and purchases owns changes to the purchase field | Products depends on usage; product editing stays inside usage | A count belongs to a product, not the reverse, so purchases can build on products without depending on usage. Each segment's fields share one record in `usage.json`, so no data migration is needed |
| Purchase model | Each product record carries at most one purchase (date, optional store, price) in `usage.json`; products with the same date and store show as one purchase | Purchase records in their own `purchases.json`, each with line items naming products by `id` | With one purchase per product, a field on the record enforces that rule by its shape, and adding a purchase is one write to one file. The cost is that two trips to the same store on the same day show as one purchase, and allowing several purchases per product would need a data migration |
| Purchases per product | At most one purchase per product record; a repurchase is a new product record | Several purchases per product, with cost per use as total spent divided by total uses | Each bottle keeps its own price and uses, so cost per use describes one bottle. A product already tracked can be given its purchase afterward, so past purchases can be recorded, until the product is marked used up or gotten rid of |
| New products during a purchase | The purchase form opens the product dialog, which saves the product before the purchase | One purchase request that also creates products; the browser chaining product and purchase requests in one save | Products keep one validated write path (*The app is the only writer*), and a failed or abandoned purchase never duplicates a product. The cost is one dialog per new product |
| Cross-file writes | A write that changes several data files holds every one of those files' update queues, and orders its steps so that data left by a failure partway through still satisfies every segment's rules | Hold both queues but write once per file, accepting invalid data if the second write fails; write each file through its own queue only | Renaming a category in use changes both `configs.json` and `usage.json`. Ordered steps mean a failure leaves at worst an unused category, which the app already accepts, so no hand edit is ever needed (*The app is the only writer* outranks *Simplicity over robustness*). Holding every queue keeps another write from slipping between the steps or between a check and the write it guards |
| Last-updated record | Each product record carries an `updatedAt` time, set from the server's clock by whichever segment's write changes that record — logging a use (usage, including routine logs), saving a product (products), and adding, editing, or deleting a purchase (purchases). When one write changes several records, they are stamped in the request's order, each 1 ms after the one before, so the last product named in the request has the latest time. Month rollover does not set it. The products segment defines the field and shows each product's own time in the product dialog; the inventory shows the record with the latest time | A single "last change" value in its own data file; a timestamped log of every change; keeping the last change in browser memory only | Every change the line reports already writes `usage.json` and only that file, so a field on the record adds no cross-file write (see *Cross-file writes*). Stamping in request order lets a multi-product change name one product — the routine's last product, or a purchase's last item — without storing a second value. A log would reverse the *Usage granularity* decision, and browser memory would lose the record on reload. Records written before the field existed have no time, so the line is empty until the first change |
| Panning counts | A panning segment of its own, with its own page | Counts in the inventory segment, as a second view of the same products; counts on the home page above the inventory table | The inventory segment is the home page's table, used every day for logging; the panning page is looked at before buying and can grow on its own, as the purchases page did. Both read the same product records, so a separate segment adds no data and no write path |
| Bulk logging | Routines that log every product in them at once | Per-product logging only | Daily routines would otherwise take a click per product, against *Low friction over precision* |

## Success Metrics

- Day-to-day use never requires opening a data file. Falsified if any routine kind of change — adding a product, logging a use, editing a routine or category — still needs a hand edit.
- Before a purchase, "what do I already own in this category, and how much do I use it?" is answerable from one screen.
- Cost per use is visible for every product with a recorded price.

## References

- README.md
- docs/arrows/index.yaml
