import { Table, Text } from "@chakra-ui/react";
import type { Product } from "@/features/products/types";
import type { Categories } from "@/features/products/use-product-editor";
import { countOwned } from "./count-owned";

type PanningSummaryProps = {
  usage: Product[];
  categories?: Categories;
};

function CountRow({ label, count, bold = false, indent = false }: { label: string; count: number; bold?: boolean; indent?: boolean }) {
  const weight = bold ? "bold" : undefined;
  return (
    <Table.Row>
      <Table.Cell fontWeight={weight} ps={indent ? "8" : undefined}>{label}</Table.Cell>
      <Table.Cell fontWeight={weight} textAlign="end">{count}</Table.Cell>
    </Table.Row>
  );
}

/** How many products are still owned in each category, in each category group, and overall. */
// @spec PAN-UI-001, PAN-UI-002, PAN-UI-003, PAN-UI-005, PAN-UI-006, PAN-UI-007, PAN-UI-008, PAN-UI-009, PAN-UI-010, PAN-UI-011, PAN-UI-012, PAN-UI-013, PAN-UI-014, PAN-UI-015
export function PanningSummary({ usage, categories }: PanningSummaryProps) {
  const { groups, unlisted, noCategory, overall } = countOwned(usage, categories);
  if (overall === 0) return <Text>No products still owned.</Text>;

  return (
    <Table.Root size="sm" maxW="md">
      <Table.Header>
        <Table.Row>
          <Table.ColumnHeader>Category</Table.ColumnHeader>
          <Table.ColumnHeader textAlign="end">Owned</Table.ColumnHeader>
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {groups.flatMap((group) => [
          <CountRow key={`group:${group.name}`} label={group.name} count={group.count} bold />,
          ...group.categories.map((category) => (
            <CountRow key={`category:${category.name}`} label={category.name} count={category.count} indent />
          )),
        ])}
        {unlisted.map((category) => (
          <CountRow key={`unlisted:${category.name}`} label={category.name} count={category.count} />
        ))}
        {noCategory > 0 && <CountRow label="No category" count={noCategory} />}
        <CountRow label="Overall" count={overall} bold />
      </Table.Body>
    </Table.Root>
  );
}
