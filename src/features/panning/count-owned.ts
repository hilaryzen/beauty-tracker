import type { ProductStatus } from "@/features/products/product-status";
import type { Product } from "@/features/products/types";
import type { Categories } from "@/features/products/use-product-editor";

/** The statuses of a product that is still owned; any other stored value, or none, is not counted. */
const OWNED_STATUSES: readonly ProductStatus[] = ["In Progress", "Opened", "Backlog"];

export type CategoryCount = { name: string; count: number };
export type GroupCount = { name: string; count: number; categories: CategoryCount[] };

export type OwnedCounts = {
  /** Configured groups with at least one still-owned product, in configured order. */
  groups: GroupCount[];
  /** Text categories that exactly match no configured category, in `localeCompare` order. */
  unlisted: CategoryCount[];
  /** Still-owned products with no category, or one that is not text. */
  noCategory: number;
  overall: number;
};

function isOwned(product: Product) {
  return (OWNED_STATUSES as readonly unknown[]).includes(product.status);
}

// @spec PAN-OWN-001, PAN-OWN-002
export function countOwned(usage: Product[], categories: Categories | undefined): OwnedCounts {
  const byCategory = new Map<string, number>();
  let noCategory = 0;
  let overall = 0;
  for (const product of usage) {
    if (!isOwned(product)) continue;
    overall++;
    const category: unknown = product.category;
    if (typeof category === "string") byCategory.set(category, (byCategory.get(category) ?? 0) + 1);
    else noCategory++;
  }

  const configured = new Set<string>();
  const groups: GroupCount[] = [];
  for (const [name, names] of Object.entries(categories ?? {})) {
    const counted: CategoryCount[] = [];
    for (const category of names) {
      configured.add(category);
      const count = byCategory.get(category);
      if (count) counted.push({ name: category, count });
    }
    if (counted.length > 0) {
      groups.push({ name, count: counted.reduce((sum, { count }) => sum + count, 0), categories: counted });
    }
  }

  const unlisted = [...byCategory]
    .filter(([name]) => !configured.has(name))
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return { groups, unlisted, noCategory, overall };
}
