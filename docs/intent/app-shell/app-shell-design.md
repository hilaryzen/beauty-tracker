---
parent: high-level-design
prefix: SHELL
---

# App Shell

## Context and Design Philosophy

The app shell is everything around the features: the HTML document, theme, fonts, error page, route table, navigation header, notifications, and the pages that place the feature components together. It also holds small UI controls shared by more than one feature.

The app has one page per tracked area — the home page for inventory and logging uses, a purchases page, and a panning page — plus a settings page for editing how the data is organized, all reached from a header on every page. The shell composes features but owns none of their behavior. Each page's loader reads the data its features need and hands it to their components, which decide what to display and how changes are made.

## Stack

- **Framework** — React Router v8 in framework mode with server-side rendering (`react-router.config.ts`, `ssr: true`), app directory `src/app`.
- **Build** — Vite with the React Router plugin (`vite.config.ts`).
- **UI and styling** — Chakra UI v3, the app's only styling system. A Chakra system based on the default system sets Inter as the body and heading font; Chakra's global styles provide the page background in light and dark mode.
- **Path aliases** — `@/*` → `src/*`, `~/*` → `src/app/*` (`tsconfig.json`).

## Routes

| Path | Module | Purpose |
|---|---|---|
| `/` | `routes/home.tsx` | Home page (inventory and logging) |
| `/purchases` | `routes/purchases.tsx` | Purchases page |
| `/panning` | `routes/panning.tsx` | Panning page |
| `/settings` | `routes/settings.tsx` | Settings page |
| `/api/usage` | `routes/api.usage.ts` | Usage data API (usage segment) |
| `/api/products` | `routes/api.products.ts` | Product add and edit API (products segment) |
| `/api/purchases` | `routes/api.purchases.ts` | Purchase add API (purchases segment) |
| `/api/configs` | `routes/api.configs.ts` | Configuration API (data-store segment) |
| `/api/categories` | `routes/api.categories.ts` | Category rename API (products segment) |

## Root Layout

`src/app/root.tsx` renders the HTML document for every route:

- `<html lang="en">` with `suppressHydrationWarning` (required by next-themes class switching).
- Google Fonts preconnect and stylesheet links for Inter.
- Body content wrapped in `Shell` — `Provider` (`ChakraProvider` with the app's Chakra system, plus `ColorModeProvider`: next-themes, `attribute="class"`), the navigation header, and `<Toaster />` — inside `Layout`. React Router renders `Layout` around both the normal route tree and `ErrorBoundary`, so the error page gets Chakra styling, color mode, and the header too. Color mode follows the system's light/dark preference; there is no in-app toggle.
- `<Toaster />` rendered once inside `Shell`, so any feature can show notifications through the shared `toaster` (`src/components/ui/toaster.tsx`). Notifications appear at the bottom-right of the page.

**Document title and description.** Every page, including the error page, has the title "Beauty Tracker" and the meta description "Track beauty product usage, purchases, and inventory". Both are set in the root layout rather than by individual routes, so they are present even when a route's loader fails.

## Navigation Header

`AppHeader` (`src/components/app-header/main.tsx`) renders above the page content on every page, including the error page. It shows the app name "Beauty Tracker" as plain text — not a link and not a heading — and one link per page, in this order:

| Link | Goes to |
|---|---|
| Inventory | `/` |
| Purchases | `/purchases` |
| Panning | `/panning` |
| Settings | `/settings` |

The link for the page being shown is highlighted and marked as the current page (`aria-current="page"`). Which link is current follows the path, not what the page renders: on `/`, Inventory is current even when the home page fails to load and the error page shows instead. The Inventory link matches `/` exactly, so it is not highlighted on `/purchases`, `/panning`, or `/settings`. On a path that matches no route, no link is highlighted. Links navigate on the client without a full page reload.

## Error Page

`ErrorBoundary` in `root.tsx` renders a heading and message, styled with Chakra:

| Error | Heading | Message |
|---|---|---|
| Route response 404 | "404" | "The requested page could not be found." |
| Other route response | "Error" | The response's status text, or "An unexpected error occurred." |
| Thrown `Error` in development | "Oops!" | The error message, plus the stack trace |
| Anything else | "Oops!" | "An unexpected error occurred." |

## Home Page

`src/app/routes/home.tsx`:

- **Loader** (server) — loads product records through the usage segment's server-side loader, which applies month rollover (usage design, *Month Rollover*), and reads `configs.json` through the data store. If either file is unreadable, it throws a response with status 500 and status text "Your data could not be loaded.", which the error page shows under the heading "Error". If the rollover write fails, the loader's error propagates to the error page. Returns `{ usage, categories, routines }`.
- **Component** — renders `RoutineCard` (routines segment) above `InventoryTable` (inventory segment), passing each the loader data it needs.

## Purchases Page

`src/app/routes/purchases.tsx`:

- **Loader** (server) — reads `usage.json` and `configs.json` through the data store, without month rollover (purchases design, *Page Data*). If either file is unreadable, it throws a response with status 500 and status text "Your data could not be loaded.", which the error page shows under the heading "Error". Returns `{ usage, categories }`.
- **Component** — shows the top-level heading "Purchases", then `PurchaseList` (purchases segment), passing it the loader data.

## Panning Page

`src/app/routes/panning.tsx`:

- **Loader** (server) — reads `usage.json` and `configs.json` through the data store, without month rollover (panning design, *Page Data*). If either file is unreadable, it throws a response with status 500 and status text "Your data could not be loaded.", which the error page shows under the heading "Error". Returns `{ usage, categories }`.
- **Component** — shows the top-level heading "Panning", then `PanningSummary` (panning segment), passing it the loader data.

## Settings Page

`src/app/routes/settings.tsx`:

- **Loader** (server) — reads `usage.json` and `configs.json` through the data store, without month rollover; the page uses no counts, only each product's id, name, shade, and category. If either file is unreadable, it throws a response with status 500 and status text "Your data could not be loaded.", which the error page shows under the heading "Error". Returns `{ usage, categories, routines }`.
- **Component** — shows the top-level heading "Settings", then `CategoryEditor` (products segment) and `RoutineEditor` (routines segment) under it, passing them the loader data. In windows at least Chakra's `lg` breakpoint wide, the two sit side by side in equal-width columns, the category editor on the left and the routine editor on the right. In narrower windows they stack, the routine editor first. The category editor comes first in the page's source, so keyboard focus moves from the category editor to the routine editor at every width; only the narrow layout reorders them visually.

## Shared Controls

`AddMinusButtons` (`src/components/add-minus-buttons/main.tsx`) renders a "+" button and a "−" button, calling `onAddClick` / `onMinusClick`. The "−" label is the minus sign (U+2212), not a hyphen. Both buttons use Chakra's `outline` button variant, the same as the inventory table's Edit button. Used by the inventory table rows and routine cards.

`src/components/ui/` holds Chakra snippets the app uses: `provider.tsx`, `ColorModeProvider` in `color-mode.tsx`, and `toaster.tsx`.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|----------|--------|------------------------|-----------|
| Rendering | Server-side rendering with route loaders | SPA mode | Loaders read data files directly on the local server (HLD Key Design Decisions: local server-rendered app) |
| Styling system | Chakra UI only | Chakra plus Tailwind; Tailwind only | One system to learn and maintain; Chakra already supplies every component the features use |
| Color mode | Follow the system preference; no toggle | In-app toggle | Nothing to build or remember; the system setting already expresses the preference |
| Notifications | One shared Chakra toaster mounted in the root layout | Per-feature inline error messages | Any feature (first, usage save failures) can notify without its own UI |
| Unreadable page data | 500 with "Your data could not be loaded." | 404 Not Found | The page exists; a 404 message would misdescribe the failure |
| Document title | "Beauty Tracker", set in the root layout for every page | Per-route titles | One app, one title; root placement keeps it on the error page |
| Meta description | One description, set in the root layout for every page | Per-route descriptions | The description names the whole app, so it fits every page; root placement keeps it on the error page |
| App name in the header | Plain text | A link to `/` | The Inventory link already goes to `/`; one way there is enough |
| Home page link label | "Inventory" | "Usage"; "Home" | The inventory table is the home page's main content, and the label says what is there rather than where it sits |
| Page structure | One page per tracked area (the home page for inventory and logging, purchases, panning) plus a settings page, linked from a header | Everything on one page; inventory at `/inventory` with `/` redirecting | Each area's content grows independently. The home page stays at `/` because uses are logged there every day |
| Category and routine editing placement | Both on a settings page at `/settings` | A `/categories` page; routine editing on the home page beside the routine cards | One page for how the data is organized, reached from one header link |
| Settings page layout | Category editor left and routine editor right in wide windows; stacked with the routine editor first in narrow ones | One column; tabs | Both editors stay in view without switching. Routines are changed more often than categories, so they come first when only one fits |
| Settings page source order | Category editor first, with the narrow layout moving the routine editor up | Routine editor first, with the wide layout moving the category editor left | Keyboard focus follows the wide layout's left-to-right reading order |
| Routines placement | On the home page, above the inventory table | Their own page | Routines are a way of logging usage, which happens on the home page |
| Navigation | A header on every page, including the error page | Sidebar; header on normal pages only | Few pages fit in a header; on the error page it gives a way back |
| Shared +/− control | One `AddMinusButtons` component | Per-feature buttons | [inferred] Identical control in both features |
| +/− button style | Chakra's `outline` variant, as on the inventory table's Edit button | Chakra's default solid variant | A row's buttons share one style, so no control in the row stands out more than the others |
| Unused generated snippets | Delete them | Keep for possible future use | The Chakra CLI regenerates any snippet on demand |

## References

- src/app/root.tsx, src/app/routes.ts, src/app/routes/home.tsx, src/app/routes/purchases.tsx, src/app/routes/panning.tsx, src/app/routes/settings.tsx
- src/components/app-header/main.tsx
- src/components/add-minus-buttons/main.tsx
- src/components/ui/
- react-router.config.ts, vite.config.ts, tsconfig.json
- docs/intent/inventory/inventory-design.md
- docs/intent/usage/usage-design.md
- docs/intent/purchases/purchases-design.md
- docs/intent/panning/panning-design.md
- docs/intent/routines/routines-design.md
- docs/arrows/app-shell.md
