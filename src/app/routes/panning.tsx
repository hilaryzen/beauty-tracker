import { Container, Heading } from "@chakra-ui/react";
import type { Route } from "./+types/panning";
import { PanningSummary } from "@/features/panning/panning-summary";
import type { Product } from "@/features/products/types";
import type { Categories } from "@/features/products/use-product-editor";
import { getFile } from "@/utils/files.server";

// Reads usage.json directly, not through usage's loader, so loading this page applies no rollover.
// @spec SHELL-PAN-003, SHELL-PAN-004
export async function loader() {
  const configs = await getFile("configs.json");
  const usage: Product[] | undefined = await getFile("usage.json");
  if (configs === undefined || usage === undefined) {
    throw new Response(null, { status: 500, statusText: "Your data could not be loaded." });
  }
  return { usage, categories: configs.categories as Categories | undefined };
}

// @spec SHELL-PAN-001, SHELL-PAN-002
export default function Panning({ loaderData }: Route.ComponentProps) {
  return (
    <Container as="main" pt="8" pb="4">
      <Heading as="h1" size="2xl" mb="2">Panning</Heading>
      <PanningSummary usage={loaderData.usage} categories={loaderData.categories} />
    </Container>
  );
}
