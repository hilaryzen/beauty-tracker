---
parent: high-level-design
prefix: INV
---

# Inventory

## Context and Design Philosophy

The inventory segment answers "what do I already have in this category, and how much do I use it?" (HLD Goal 3) from one screen: the inventory table on the home page. It lists every product record with its details, purchase, and use counts, grouped by category, with the products in use first.

The inventory owns how products are shown and ordered, not the data behind them. The products segment owns the record, its rules, and the product dialog (products design, *Product Record*). The purchases segment owns the `purchase` field (purchases design, *Purchase Field*). The usage segment owns the use counts and every change to them (usage design, *Logging a Use*). The inventory table reads all of these, and its +/- controls are the per-product way to log a use (HLD Goal 1). Above the table, the last-updated line names the product that changed most recently and when, read from each record's `updatedAt` (products design, *Last Updated Time*).

The table lists every product record, including products that are used up or gotten rid of (`Panned`, `Decluttered`; products design, *Product Status*). Status order sorts the products in use first and those no longer owned last, so the top of the table is what is owned now, and a product's history stays visible below.

## Inventory Table

`InventoryTable` (`src/features/inventory/inventory-table.tsx`) renders an Add product button, a row of group tabs, and one row per product shown on the selected tab, with columns: Status, Category, Brand, Product, Size, Cost, Rating, Purchased, Opened, Expires, Removed, Uses, Overall, +/- controls, and an edit button.

- **Status** — the product's `status` as stored (`In Progress`), shown as a Chakra `Badge` in its `subtle` variant (a tinted background with text in the same color) whose color palette follows the status: `In Progress` green, `Opened` blue, `Backlog` purple, `Panned` orange, `Decluttered` gray. Empty, with no badge, when the product has no `status`, or one that is not one of the five.
- **Product** — the product's name with its shade (products design, *Product Name with Shade*).
- **Size** — the product's `size` (products design, *Product Record*) as its amount written without trailing zeros, a space, and its unit (`1.7 fl oz`, `50 mL`). Empty when the product has no size, or a size that breaks the products record rules (possible only by a hand edit), matching how the product dialog treats one.
- **Cost** — the product's purchase price (`purchase.price`, purchases design, *Purchase Field*) as US dollars with two decimal places (`$32.00`), the format the purchases page uses (`formatDollars`). `$0.00` for a gift or free sample. Empty when the product has no purchase. The table only shows the price; it is changed on the purchases page.
- **Rating** — the product's `rating` as a bare number (`4`). Empty when the product has no rating, or a rating that is not an integer from 1 to 5.
- **Purchased, Opened, Expires, Removed** — the product's purchase date (`purchase.date`, purchases design, *Purchase Field*) and its `opened`, `expires`, and `removed` dates (products design, *Product Record*), each shown as stored, in `YYYY-MM-DD` form. A cell is empty when the product has no such date. The table only shows these dates; they are changed in the product dialog and, for the purchase date, on the purchases page.
- **Uses** — this month's use count, `usesThisMonth`.
- **Overall** — overall uses: the sum of all values in `uses`, plus `usesThisMonth`.
- **+/- controls** — the shared `AddMinusButtons` (app-shell design, *Shared Controls*). + calls `useUsage().addUsesToItems([id])` and − calls `removeUsesFromItems([id])` with the row's product id. What a click changes, how it is saved, and how a failed save is reported belong to the usage segment (usage design, *Logging a Use*).
- **Add product and edit buttons** — open the products segment's `ProductDialog`, to add a product or to edit that row's product.

## Last-Updated Line

A line of text on the row that holds the Categories dropdown and the Add product button, immediately before the Categories dropdown (or before the Add product button when the dropdown is not shown), reads `Last updated: <time> — <product>`, for example `Last updated: Dec 7, 2026, 9:14 AM — Hydro Grip Primer – Berry`.

- **Which product** — the product record with the latest valid `updatedAt` among all product records, whatever tab is selected and whatever categories are checked: the line reports the last change to the data, not to the rows on screen. A record with no valid time — its `updatedAt` missing, not in `YYYY-MM-DDTHH:mm:ss.sssZ` form, or not a real time, such as `2026-13-45T99:00:00.000Z` (possible only by a hand edit; products design, *Last Updated Time*) — is skipped. If two records share the latest time (possible only by a hand edit), the one later in `usage.json` is named.
- **Time** — the latest `updatedAt`, shown in the browser's time zone as month abbreviation, day, year, hour, and minute with AM or PM (`Dec 7, 2026, 9:14 AM`): the purchases page's date format with the time added, written by products' `formatUpdatedAt()` (products design, *Last Updated Time*).
- **Product** — the product's name with its shade (products design, *Product Name with Shade*), as in the Product column.
- **No time recorded** — when no product record has a valid `updatedAt`, the line is not shown.
- **Freshness** — the line is computed from the products the home page loader returns, so it changes when the page's loaders revalidate after logging a use or saving a product. A purchase changed on the purchases page shows when the home page is next loaded.

## Sort Order

Rows are ordered first by `status`, in status order (`In Progress`, `Opened`, `Backlog`, `Panned`, `Decluttered`; products design, *Product Status*). A product whose `status` is missing or not one of the five (possible only by a hand edit) sorts after `Decluttered`. Rows with the same status are ordered by the position of their `category` in the concatenation of all category groups, taken in the groups' configured order. Rows with equal status and category position keep file order (stable sort). If `configs.json` has no `categories` key, there are no groups: every row has the same category position, so rows are ordered by status and then file order. Sorting applies on every tab.

## Group Tabs

- **Tabs** — an "All" tab comes first, followed by one tab per category group in `configs.json → categories`, in configured order and labeled with the group name. The "All" tab shows every product. A group's tab shows only the products whose `category` is in that group. A group whose tab has no products shows the message "No products in this group." in place of rows. If `configs.json` has no `categories` key, only the "All" tab is shown.
- **Selected tab in the URL** — the selected group is kept in the page URL's `group` search parameter (for example `/?group=lips`), and the "All" tab is selected when the parameter is absent. Choosing a different group tab sets the parameter to the group name, and choosing "All" from another tab removes it. Each such choice adds a browser history entry, so Back returns to the previous tab. Choosing the tab that is already selected does nothing, so an unrecognized parameter stays in the URL until another tab is chosen. With the keyboard, the arrow keys move focus between tabs without selecting them, and Enter or Space selects the focused tab, so passing over tabs adds no history entries. The header's Inventory link points to `/`, so following it shows the "All" tab. Because the selection lives in the URL, it survives the page's loader revalidation after logging a use or saving a product, a page refresh, and returning to the page through a bookmarked link. If the parameter names no configured group (for example, after a group is renamed in `configs.json`), the "All" tab is selected and every product is shown.
- **Scope of the tabs** — the tabs and the category filter filter only the inventory table; the routine cards above it show every routine on every tab and with every category selection.
- **Adding and editing on a group tab** — the Add product button and edit buttons behave the same on every tab and with any categories checked: the product dialog opens as it does from "All" with nothing checked, with no category chosen when adding. A product saved into a category outside the selected group, or outside the checked categories, is saved but not shown until the tab or the checked categories change; the tab and checked categories stay as they were.

## Category Filter

- **Control** — a "Categories" dropdown on the same row as the Add product button, to its left, listing one checkbox per category of the selected tab: every category of every group, in configured order, on "All", and the selected group's categories, in configured order, on a group tab. A category configured in more than one group is listed once on "All", at its first position. Any number of categories can be checked, and the dropdown stays open while boxes are checked and unchecked. The dropdown's button reads "Categories" when no category is checked and "Categories (N)" when N distinct categories are checked. The dropdown lists every configured category of the tab, including categories with no products, so it follows `configs.json` as the tabs do. If `configs.json` has no `categories` key, the dropdown is not shown.
- **What it shows** — with no category checked, the table shows every product of the selected tab. With one or more checked, it shows only the selected tab's products whose `category` is checked. The filter never widens a tab: it narrows the tab's rows. When the tab has products but none has a checked category, the table shows the message "No products in the selected categories." in place of rows; a group tab with no products at all shows its "No products in this group." message whatever is checked. A product whose category is in no configured group shows on "All" only while no category is checked, since it cannot be checked. Sorting is unchanged.
- **Selected categories in the URL** — the checked categories are kept in the page URL as repeated `category` search parameters (for example `/?group=Makeup&category=Blush&category=Mascara`), so they survive loader revalidation after logging a use or saving a product, a refresh, and bookmarks, as the selected tab does. Checking or unchecking a category sets the `category` parameters to exactly the categories then checked, in the dropdown's order, and replaces the current history entry rather than adding one, so Back returns to the previous tab, not to each earlier checkbox state. Like a tab change, each change reruns the home page loader. A `category` value matches a category only when it is exactly equal to the category's name, as `group` values match group names. A `category` value that is not a category of the selected tab is ignored: it is neither shown as checked, counted in the button's label, nor used to filter, and it stays in the URL until the selection next changes.
- **Changing tabs** — choosing a different tab removes every `category` parameter, in the same history entry the tab change adds, so each tab starts unfiltered.
- **Clearing** — unchecking every category shows the whole tab again.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|----------|--------|------------------------|-----------|
| Products no longer owned | Every product record is listed and can be logged, with `Panned` and `Decluttered` products sorted last by status | Hide finished products; dim them; a separate history view | Status order already puts what is owned now at the top, so hiding adds no clarity. Keeping finished products visible shows how much past products were used, which helps judge a repurchase, and a mistaken status can be fixed from the row's edit button |
| Logging from the table | The table's +/- controls call `useUsage`, the usage segment's hook | The table posts to `/api/usage` itself | One logging path for the table and routine cards keeps count changes and their error handling in the usage segment |
| Overall uses | Past months plus current month | Closed months only | Matches the real total used so far, which is what cost per use divides by |
| Table filter | Tabs: "All", then one per category group, with a multi-select category filter that narrows within the selected tab | One tab per category; a category filter in place of the tabs; a category filter independent of the tabs; no filter | Groups match how products are browsed (skincare, makeup, lips) and stay few enough for one row of tabs. A tab per category would make about 20 tabs. The category filter picks out several categories at once, such as blush and highlighter within makeup, and lists only the selected tab's categories so it stays short and cannot select categories the tab already hides |
| Category filter control | A dropdown of checkboxes | A row of toggle chips under the tabs | About 20 categories on the "All" tab would make a second crowded row under the tabs; a dropdown takes one button's width |
| Where the checked categories live | Repeated `category` search parameters in the page URL | Component state | Same reasons as the selected tab: the selection survives revalidation after logging a use, a refresh, and bookmarks |
| History for the category filter | Each change replaces the current history entry; a tab change adds one and clears the categories | Each checkbox adds a history entry; keep the categories across tab changes | Checking several boxes is one act of filtering, so one Back step should undo it with the tab, not one checkbox at a time. Categories checked on one tab are mostly not categories of the next, so carrying them over would leave ignored parameters |
| Categories with no products in the filter | Listed | Hidden | The dropdown follows `configs.json` exactly, matching how tabs for empty groups are shown |
| Where the selected tab lives | The page URL's `group` search parameter | Component state | It survives loader revalidation, refresh, and bookmarks, and Back works. The cost is that choosing a tab reruns the home page loader: cheap for local JSON files, and if a data file cannot be read at that moment, the tab click shows the error page as any other reload would (*Simplicity over robustness*) |
| Keyboard tab selection | Arrow keys move focus; Enter or Space selects | Arrow keys select the tab they reach | Each selection adds a history entry and reruns the loader, so selecting on arrow keys would leave one Back step for every tab passed over |
| Groups with no products | Shown as a tab with an empty-group message | Hidden | The tab row follows `configs.json` exactly, so a new group appears as soon as it is created |
| Last-updated line scope | The latest change among all products, on every tab and filter | The latest change among the rows shown | It answers "was my change saved, and when was the data last touched?", which a change to a product on another tab still answers |
| Last-updated line placement | On the row with the Categories dropdown and Add product button, immediately before them | At the row's far left edge; a footer under the table; a column of times per row | The line is seen before the rows without adding a row of its own, and sitting beside the controls keeps it near the Add product button whose saves it reports. A column of times would widen an already wide table to answer a question about one row |
| Last-updated time format | Month abbreviation, day, year, and time with AM or PM, in the browser's time zone | Relative time (`5 minutes ago`); `YYYY-MM-DD HH:mm` | Relative time goes stale on a page left open, since nothing re-renders it. Extending the purchases page's date format reads the same across pages |
| No time recorded | The line is hidden | `Last updated: never` | Records saved before the field existed have no time, so "never" would be untrue |
| Product dates in the table | Purchased, Opened, Expires, and Removed columns after Rating and before the use counts, in `YYYY-MM-DD` form, empty when absent | After the use counts; `Nov 7, 2026` as on the purchases page | The use counts sit beside the +/- controls that change them, so a click and the number it changes are next to each other. `YYYY-MM-DD` is compact across four columns and lines up row to row |
| Size, cost, and rating in the table | Size, Cost, and Rating columns immediately after Product; notes are not shown | After the dates; a Notes column | Size, cost, and rating describe the product, so they sit with its name and brand, and cost beside size lets two products be compared at a glance. Notes run to several lines and would make rows uneven; they are read in the product dialog |
| Cost column | The purchase price, in the purchases page's dollar format | Cost per use; a cost field on the product | The price is the one recorded cost (HLD *Purchase model*); showing it in the same format means it reads the same on both pages |
| Rating display | The bare number (`4`) | Stars (`★★★★☆`); `4/5` | The column header already says what the number means, and a digit is the narrowest cell |
| Status column and sort | Status is the leftmost column, and rows sort by status before category | Status as a filter or tabs; sort by category only | The products in use come first and the ones no longer owned sink to the bottom, so the table reads as what to reach for now; status first matches the column that drives the sort. Group tabs already filter, and a second row of tabs would crowd them |
| Status colors | Each status a badge in its own color: bright colors for products in use, orange for used up, gray for gotten rid of | Plain text; colored text with no background; a colored dot before the text; one shared muted color for `Panned` and `Decluttered` | A tinted pill can be told apart while scanning down the column, and Chakra's `subtle` badge reads the same in light and dark mode. The colors follow the product's life: the statuses of products in use stand out, and `Decluttered`, the end of the line, fades to gray |
| Rows with an unrecognized status | Shown with an empty Status cell, sorted after `Decluttered` | Treat the file as unreadable; hide the row | Only a hand edit can store one; the row stays visible and loggable, and editing it fixes it |

## References

- src/features/inventory/inventory-table.tsx
- src/features/usage/use-usage.ts
- src/features/purchases/money.ts
- src/features/purchases/format-date.ts
- src/features/products/updated-at.ts
- docs/intent/usage/usage-design.md
- docs/intent/products/products-design.md
- docs/intent/purchases/purchases-design.md
- docs/intent/app-shell/app-shell-design.md
- docs/arrows/inventory.md
