// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toaster } from "@/components/ui/toaster";
import { sampleConfigs, sampleUsage } from "@/test/data-dir";
import { waitForEscListener } from "@/test/dialog";
import { renderPage } from "@/test/render";
import { ProductDialog } from "./product-dialog";

type Categories = Record<string, string[]>;

const primer = sampleUsage[0];
const shaded = { ...primer, shade: "Berry" };

function renderDialog({
  product,
  categories = sampleConfigs.categories,
  loader = vi.fn(() => ({ categories })),
  onSaved,
}: {
  product?: typeof primer;
  categories?: Categories;
  loader?: () => { categories?: Categories };
  onSaved?: (id: number) => void;
} = {}) {
  function Page() {
    const { categories: loaded } = useLoaderData() as { categories?: Categories };
    const { revalidate } = useRevalidator();
    const [open, setOpen] = useState(true);
    return (
      <>
        <button onClick={() => revalidate()}>Refresh</button>
        <ProductDialog
          open={open}
          product={product}
          categories={loaded}
          onClose={() => setOpen(false)}
          onSaved={onSaved}
        />
      </>
    );
  }
  renderPage(Page, loader);
  return loader;
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

// Native selects can't be driven by text, so find the option's value first.
function choose(label: string, optionText: string) {
  const select = screen.getByLabelText(label) as HTMLSelectElement;
  const option = within(select).getByRole("option", { name: optionText }) as HTMLOptionElement;
  fireEvent.change(select, { target: { value: option.value } });
}

function optionTexts(label: string) {
  return Array.from((screen.getByLabelText(label) as HTMLSelectElement).options)
    .filter((option) => !option.disabled && option.value !== "")
    .map((option) => option.textContent);
}

function selectedText(label: string) {
  const select = screen.getByLabelText(label) as HTMLSelectElement;
  return select.options[select.selectedIndex]?.textContent;
}

function button(name: string) {
  return screen.getByRole("button", { name });
}

async function dialogReady() {
  await screen.findByRole("dialog");
  await screen.findByLabelText("Name");
}

async function fillProduct(name = "Dew Serum", brand = "Saie") {
  await dialogReady();
  fill("Name", name);
  fill("Brand", brand);
}

async function fillValidNewProduct() {
  await fillProduct();
  choose("Category", "Cleanser");
}

async function fillNewCategory(categoryName: string, group: string) {
  await fillProduct();
  choose("Category", "New category");
  fill("New category name", categoryName);
  choose("Group", group);
}

function requestsTo(path: string) {
  return fetchMock.mock.calls.filter(([url]) => String(url).endsWith(path));
}

function bodyOf(call: unknown[]) {
  return JSON.parse((call[1] as RequestInit).body as string);
}

function respond({ configs, products }: { configs?: () => Promise<Response>; products?: () => Promise<Response> }) {
  fetchMock.mockImplementation((url: unknown) => {
    const handler = String(url).endsWith("/api/configs") ? configs : products;
    return handler ? handler() : Promise.resolve(new Response("null", { status: 200 }));
  });
}

function errorResponse(message: string, status: number) {
  return () => Promise.resolve(new Response(JSON.stringify({ error: message }), { status }));
}

const never = () => new Promise<Response>(() => {});

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  respond({});
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  toaster.remove();
});

describe("product dialog fields", () => {
  // @spec PROD-EDIT-001
  it("opens empty when adding a product", async () => {
    renderDialog();
    await dialogReady();
    expect(screen.getByLabelText("Name")).toHaveValue("");
    expect(screen.getByLabelText("Shade")).toHaveValue("");
    expect(screen.getByLabelText("Brand")).toHaveValue("");
    expect((screen.getByLabelText("Category") as HTMLSelectElement).value).toBe("");
  });

  // @spec PROD-EDIT-002
  it("shows the product's name, shade, brand, and category when editing", async () => {
    renderDialog({ product: shaded });
    await dialogReady();
    expect(screen.getByLabelText("Name")).toHaveValue(shaded.name);
    expect(screen.getByLabelText("Shade")).toHaveValue("Berry");
    expect(screen.getByLabelText("Brand")).toHaveValue(shaded.brand);
    expect(selectedText("Category")).toBe(shaded.category);
  });

  // @spec PROD-EDIT-002
  it("shows an empty shade when editing a product without one", async () => {
    renderDialog({ product: primer });
    await dialogReady();
    expect(screen.getByLabelText("Shade")).toHaveValue("");
  });

  // @spec PROD-EDIT-019
  it("shows the name, shade, brand, and category inputs in that order", async () => {
    renderDialog();
    await dialogReady();
    const labels = Array.from(screen.getByRole("dialog").querySelectorAll("label")).map((label) => label.textContent);
    expect(labels.slice(0, 4)).toEqual(["Name", "Shade", "Brand", "Category"]);
  });

  // @spec PROD-EDIT-003
  it("is modal, hiding the rest of the page from interaction", async () => {
    renderDialog();
    await dialogReady();
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Refresh" })).toBeNull());
  });

  // @spec PROD-EDIT-004
  it("lists categories under their groups in configured order, then New category", async () => {
    renderDialog({ categories: { makeup: ["Primer", "Foundation"], skincare: ["Cleanser"] } });
    await dialogReady();
    expect(optionTexts("Category")).toEqual(["Primer", "Foundation", "Cleanser", "New category"]);
    const groups = (screen.getByLabelText("Category") as HTMLSelectElement).querySelectorAll("optgroup");
    expect(Array.from(groups).map((group) => group.label)).toEqual(["makeup", "skincare"]);
    expect(within(groups[1] as HTMLElement).getByRole("option", { name: "Cleanser" })).toBeInTheDocument();
  });

  // @spec PROD-EDIT-004, PROD-EDIT-005
  it("offers only New category and New group when no categories are configured", async () => {
    renderDialog({ loader: () => ({}) });
    await dialogReady();
    expect(optionTexts("Category")).toEqual(["New category"]);
    choose("Category", "New category");
    expect(optionTexts("Group")).toEqual(["New group"]);
  });

  // @spec PROD-EDIT-005
  it("shows a category name input and group dropdown only after choosing New category", async () => {
    renderDialog();
    await dialogReady();
    expect(screen.queryByLabelText("New category name")).toBeNull();
    expect(screen.queryByLabelText("Group")).toBeNull();
    choose("Category", "New category");
    expect(screen.getByLabelText("New category name")).toBeInTheDocument();
    expect(optionTexts("Group")).toEqual(["skincare", "makeup", "lips", "New group"]);
  });

  // @spec PROD-EDIT-006
  it("shows a group name input only after choosing New group", async () => {
    renderDialog();
    await dialogReady();
    choose("Category", "New category");
    expect(screen.queryByLabelText("New group name")).toBeNull();
    choose("Group", "New group");
    expect(screen.getByLabelText("New group name")).toBeInTheDocument();
  });

  // @spec PROD-EDIT-012
  it("shows the group of an existing category typed as new, ignoring capitalization", async () => {
    renderDialog();
    await fillProduct();
    choose("Category", "New category");
    fill("New category name", "cleanser");
    expect(selectedText("Group")).toBe("skincare");
  });

  // @spec PROD-EDIT-012
  it("returns to the user's own group choice when the typed name stops matching", async () => {
    renderDialog();
    await fillNewCategory("cleanser", "makeup");
    expect(selectedText("Group")).toBe("skincare");
    fill("New category name", "Toner");
    expect(selectedText("Group")).toBe("makeup");
  });

  // @spec PROD-EDIT-013
  it("disables the group dropdown only while the typed name matches an existing category", async () => {
    renderDialog();
    await fillProduct();
    choose("Category", "New category");
    fill("New category name", "CLEANSER");
    expect(screen.getByLabelText("Group")).toBeDisabled();
    fill("New category name", "Toner");
    expect(screen.getByLabelText("Group")).toBeEnabled();
  });

  // @spec PROD-EDIT-014
  it("hides the group name input while the typed name matches an existing category", async () => {
    renderDialog();
    await fillNewCategory("Toner", "New group");
    expect(screen.getByLabelText("New group name")).toBeInTheDocument();
    fill("New category name", "Cleanser");
    expect(screen.queryByLabelText("New group name")).toBeNull();
    expect(button("Save")).toBeEnabled();
  });

  // @spec PROD-EDIT-018
  it("keeps the fields' contents when the page's data refreshes while open", async () => {
    const loader = vi
      .fn()
      .mockReturnValueOnce({ categories: sampleConfigs.categories })
      .mockReturnValue({ categories: { ...sampleConfigs.categories, hair: ["Oil"] } });
    renderDialog({ product: primer, loader });
    await dialogReady();
    fill("Name", "Half typed");
    fill("Brand", "Half brand");
    choose("Category", "Foundation");
    fireEvent.click(screen.getByText("Refresh"));
    await waitFor(() => expect(optionTexts("Category")).toContain("Oil"));
    expect(screen.getByLabelText("Name")).toHaveValue("Half typed");
    expect(screen.getByLabelText("Brand")).toHaveValue("Half brand");
    expect(selectedText("Category")).toBe("Foundation");
  });
});

describe("product dialog dates", () => {
  const dated = { ...primer, opened: "2026-10-01", expires: "2027-10-01", removed: "2026-11-02" };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 7, 12)); // 7 November 2026, local time
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function bodySent() {
    return bodyOf(requestsTo("/api/products")[0]);
  }

  // @spec PROD-EDIT-021
  it("shows date opened, date expiring, and date removed pickers, in that order, after the category", async () => {
    renderDialog();
    await dialogReady();
    const labels = Array.from(screen.getByRole("dialog").querySelectorAll("label")).map((label) => label.textContent);
    expect(labels.slice(0, 8)).toEqual(["Name", "Shade", "Brand", "Category", "Status", "Date opened", "Date expiring", "Date removed"]);
    for (const label of ["Date opened", "Date expiring", "Date removed"]) {
      expect(screen.getByLabelText(label)).toHaveAttribute("type", "date");
    }
  });

  // @spec PROD-EDIT-022
  it("opens with empty date pickers when adding a product", async () => {
    renderDialog();
    await dialogReady();
    for (const label of ["Date opened", "Date expiring", "Date removed"]) {
      expect(screen.getByLabelText(label)).toHaveValue("");
    }
  });

  // @spec PROD-EDIT-023
  it("shows the product's dates when editing", async () => {
    renderDialog({ product: dated });
    await dialogReady();
    expect(screen.getByLabelText("Date opened")).toHaveValue("2026-10-01");
    expect(screen.getByLabelText("Date expiring")).toHaveValue("2027-10-01");
    expect(screen.getByLabelText("Date removed")).toHaveValue("2026-11-02");
  });

  // @spec PROD-EDIT-023
  it("leaves a picker empty when the edited product has no such date", async () => {
    renderDialog({ product: { ...primer, expires: "2027-10-01" } });
    await dialogReady();
    expect(screen.getByLabelText("Date opened")).toHaveValue("");
    expect(screen.getByLabelText("Date expiring")).toHaveValue("2027-10-01");
    expect(screen.getByLabelText("Date removed")).toHaveValue("");
  });

  // @spec PROD-EDIT-024
  it("offers no opened or removed date after today, and any expiry date", async () => {
    renderDialog();
    await dialogReady();
    expect(screen.getByLabelText("Date opened")).toHaveAttribute("max", "2026-11-07");
    expect(screen.getByLabelText("Date removed")).toHaveAttribute("max", "2026-11-07");
    expect(screen.getByLabelText("Date expiring")).not.toHaveAttribute("max");
  });

  // @spec PROD-EDIT-025
  it("disables Save while the opened or removed date is after today", async () => {
    renderDialog();
    await fillValidNewProduct();
    for (const label of ["Date opened", "Date removed"]) {
      fill(label, "2026-11-08");
      expect(button("Save")).toBeDisabled();
      fill(label, "2026-11-07");
      expect(button("Save")).toBeEnabled();
    }
    fill("Date expiring", "2030-01-01");
    expect(button("Save")).toBeEnabled();
  });

  // @spec PROD-EDIT-026
  it("keeps Save enabled while the date pickers are empty", async () => {
    renderDialog({ product: dated });
    await dialogReady();
    for (const label of ["Date opened", "Date expiring", "Date removed"]) fill(label, "");
    expect(button("Save")).toBeEnabled();
  });

  // @spec PROD-SAVE-018
  it("sends each date a picker holds with a new product", async () => {
    renderDialog();
    await fillValidNewProduct();
    fill("Date opened", "2026-11-01");
    fill("Date expiring", "2027-05-01");
    fill("Date removed", "2026-11-06");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    expect(bodySent()).toEqual({
      name: "Dew Serum", brand: "Saie", category: "Cleanser", status: "Backlog",
      opened: "2026-11-01", expires: "2027-05-01", removed: "2026-11-06",
    });
  });

  // @spec PROD-SAVE-018
  it("sends each date a picker holds when editing a product", async () => {
    renderDialog({ product: dated });
    await dialogReady();
    fill("Date removed", "2026-11-05");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    expect(bodySent()).toEqual({
      id: dated.id, name: dated.name, brand: dated.brand, category: dated.category, status: dated.status,
      opened: "2026-10-01", expires: "2027-10-01", removed: "2026-11-05",
    });
  });

  // @spec PROD-SAVE-019
  it("leaves out each date whose picker is empty", async () => {
    renderDialog({ product: dated });
    await dialogReady();
    fill("Date opened", "");
    fill("Date removed", "");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    expect(bodySent()).toEqual({
      id: dated.id, name: dated.name, brand: dated.brand, category: dated.category, status: dated.status, expires: "2027-10-01",
    });
  });

  // @spec PROD-SAVE-019
  it("sends no dates for a new product with empty pickers", async () => {
    renderDialog();
    await fillValidNewProduct();
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    const body = bodySent();
    for (const key of ["opened", "expires", "removed"]) expect(body).not.toHaveProperty(key);
  });
});

describe("product dialog status", () => {
  const lifecycle = ["Backlog", "Opened", "In Progress", "Panned", "Decluttered"];
  const { status: _status, ...withoutStatus } = primer;
  const noStatus = withoutStatus as unknown as typeof primer;
  const badStatus = { ...primer, status: "Used up" } as unknown as typeof primer;

  function statusValue() {
    return (screen.getByLabelText("Status") as HTMLSelectElement).value;
  }

  async function save() {
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    return bodyOf(requestsTo("/api/products")[0]);
  }

  // @spec PROD-EDIT-042
  it("shows a status dropdown after the category and before date opened", async () => {
    renderDialog();
    await dialogReady();
    const [category, status, opened] = ["Category", "Status", "Date opened"].map((label) => screen.getByLabelText(label));
    expect(status).toHaveProperty("tagName", "SELECT");
    expect(category.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(status.compareDocumentPosition(opened) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // @spec PROD-EDIT-043
  it("offers the five statuses in lifecycle order and no other option", async () => {
    renderDialog();
    await dialogReady();
    const choosable = Array.from((screen.getByLabelText("Status") as HTMLSelectElement).options).filter((option) => !option.disabled);
    expect(choosable.map((option) => option.textContent)).toEqual(lifecycle);
    expect(choosable.map((option) => option.value)).toEqual(lifecycle);
  });

  // @spec PROD-EDIT-044
  it("starts at Backlog when adding a product", async () => {
    renderDialog();
    await dialogReady();
    expect(statusValue()).toBe("Backlog");
    expect(selectedText("Status")).toBe("Backlog");
  });

  // @spec PROD-EDIT-045
  it("shows the product's status when editing", async () => {
    for (const status of lifecycle) {
      renderDialog({ product: { ...primer, status } as typeof primer });
      await dialogReady();
      expect(statusValue()).toBe(status);
      cleanup();
    }
  });

  // @spec PROD-EDIT-046
  it("shows no status chosen when editing a product with no status", async () => {
    renderDialog({ product: noStatus });
    await dialogReady();
    expect(statusValue()).toBe("");
  });

  // @spec PROD-EDIT-046
  it("shows no status chosen when editing a product whose status is not one of the five", async () => {
    renderDialog({ product: badStatus });
    await dialogReady();
    expect(statusValue()).toBe("");
  });

  // @spec PROD-EDIT-049
  it("shows the Status placeholder while no status is chosen", async () => {
    renderDialog({ product: noStatus });
    await dialogReady();
    expect(selectedText("Status")).toBe("Status");
  });

  // @spec PROD-EDIT-047
  it("disables Save while no status is chosen", async () => {
    renderDialog({ product: badStatus });
    await dialogReady();
    expect(button("Save")).toBeDisabled();
    choose("Status", "Opened");
    expect(button("Save")).toBeEnabled();
  });

  // @spec PROD-EDIT-048
  it("leaves the date pickers unchanged when a status is chosen", async () => {
    renderDialog({ product: { ...primer, opened: "2026-10-01", expires: "2027-10-01" } });
    await dialogReady();
    for (const status of ["Panned", "Backlog", "Decluttered", "In Progress"]) {
      choose("Status", status);
      expect(screen.getByLabelText("Date opened")).toHaveValue("2026-10-01");
      expect(screen.getByLabelText("Date expiring")).toHaveValue("2027-10-01");
      expect(screen.getByLabelText("Date removed")).toHaveValue("");
    }
  });

  // @spec PROD-SAVE-026
  it("sends the chosen status with a new product", async () => {
    renderDialog();
    await fillValidNewProduct();
    choose("Status", "In Progress");
    expect((await save()).status).toBe("In Progress");
  });

  // @spec PROD-SAVE-026
  it("sends the starting status with a new product when none is chosen", async () => {
    renderDialog();
    await fillValidNewProduct();
    expect((await save()).status).toBe("Backlog");
  });

  // @spec PROD-SAVE-026
  it("sends the chosen status when editing a product", async () => {
    renderDialog({ product: primer });
    await dialogReady();
    choose("Status", "Panned");
    expect((await save()).status).toBe("Panned");
  });
});

describe("product dialog size, rating, and notes", () => {
  const detailed = { ...primer, size: { amount: 1.7, unit: "fl oz" as const }, rating: 4, notes: "Pills under sunscreen.\n\nGreat alone." };

  function bodySent() {
    return bodyOf(requestsTo("/api/products")[0]);
  }

  function allOptions(label: string) {
    return Array.from((screen.getByLabelText(label) as HTMLSelectElement).options);
  }

  async function save() {
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
  }

  // @spec PROD-EDIT-027
  it("shows the size amount, size unit, rating, and multi-line notes inputs, in that order, after date removed", async () => {
    renderDialog();
    await dialogReady();
    const fields = ["Date removed", "Size", "Size unit", "Rating", "Notes"].map((label) => screen.getByLabelText(label));
    for (let i = 1; i < fields.length; i++) {
      expect(fields[i - 1].compareDocumentPosition(fields[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(screen.getByLabelText("Size")).toHaveProperty("tagName", "INPUT");
    expect(screen.getByLabelText("Size unit")).toHaveProperty("tagName", "SELECT");
    expect(screen.getByLabelText("Rating")).toHaveProperty("tagName", "SELECT");
    expect(screen.getByLabelText("Notes")).toHaveProperty("tagName", "TEXTAREA");
  });

  // @spec PROD-EDIT-028
  it("offers oz, fl oz, g, and mL as size units, in that order, and no other option", async () => {
    renderDialog();
    await dialogReady();
    const choosable = allOptions("Size unit").filter((option) => !option.disabled);
    expect(choosable.map((option) => option.textContent)).toEqual(["oz", "fl oz", "g", "mL"]);
    expect(choosable.map((option) => option.value)).toEqual(["oz", "fl oz", "g", "mL"]);
  });

  // @spec PROD-EDIT-041
  it("shows the Unit placeholder while no size unit is chosen", async () => {
    renderDialog();
    await dialogReady();
    expect(selectedText("Size unit")).toBe("Unit");
    expect((screen.getByLabelText("Size unit") as HTMLSelectElement).value).toBe("");
  });

  // @spec PROD-EDIT-029
  it("offers a blank rating followed by 1 to 5", async () => {
    renderDialog();
    await dialogReady();
    const options = allOptions("Rating");
    expect(options.map((option) => option.textContent?.trim())).toEqual(["", "1", "2", "3", "4", "5"]);
    expect(options.every((option) => !option.disabled)).toBe(true);
  });

  // @spec PROD-EDIT-030
  it("opens with empty size, rating, and notes when adding a product", async () => {
    renderDialog();
    await dialogReady();
    expect(screen.getByLabelText("Size")).toHaveValue("");
    expect((screen.getByLabelText("Size unit") as HTMLSelectElement).value).toBe("");
    expect((screen.getByLabelText("Rating") as HTMLSelectElement).value).toBe("");
    expect(screen.getByLabelText("Notes")).toHaveValue("");
  });

  // @spec PROD-EDIT-031, PROD-EDIT-033, PROD-EDIT-035
  it("shows the product's size, rating, and notes when editing", async () => {
    renderDialog({ product: detailed });
    await dialogReady();
    expect(screen.getByLabelText("Size")).toHaveValue("1.7");
    expect(selectedText("Size unit")).toBe("fl oz");
    expect(selectedText("Rating")).toBe("4");
    expect(screen.getByLabelText("Notes")).toHaveValue(detailed.notes);
  });

  // @spec PROD-EDIT-031
  it("writes a stored size amount without trailing zeros", async () => {
    renderDialog({ product: { ...primer, size: { amount: 50, unit: "mL" } } });
    await dialogReady();
    expect(screen.getByLabelText("Size")).toHaveValue("50");
    expect(selectedText("Size unit")).toBe("mL");
  });

  // @spec PROD-EDIT-032, PROD-EDIT-034, PROD-EDIT-035
  it("leaves size, rating, and notes empty when editing a product without them", async () => {
    renderDialog({ product: primer });
    await dialogReady();
    expect(screen.getByLabelText("Size")).toHaveValue("");
    expect((screen.getByLabelText("Size unit") as HTMLSelectElement).value).toBe("");
    expect((screen.getByLabelText("Rating") as HTMLSelectElement).value).toBe("");
    expect(screen.getByLabelText("Notes")).toHaveValue("");
  });

  // @spec PROD-EDIT-032
  it.each([
    ["a string", "1.7 fl oz"],
    ["an unknown unit", { amount: 30, unit: "ml" }],
    ["a zero amount", { amount: 0, unit: "g" }],
    ["a text amount", { amount: "30", unit: "g" }],
    ["an extra key", { amount: 30, unit: "g", note: "x" }],
  ])("leaves size empty when editing a product whose size is %s", async (_, size) => {
    renderDialog({ product: { ...primer, size } as typeof primer });
    await dialogReady();
    expect(screen.getByLabelText("Size")).toHaveValue("");
    expect((screen.getByLabelText("Size unit") as HTMLSelectElement).value).toBe("");
  });

  // @spec PROD-EDIT-034
  it.each([0, 6, 3.5, "4"])("leaves the rating blank when editing a product whose rating is %s", async (rating) => {
    renderDialog({ product: { ...primer, rating } as typeof primer });
    await dialogReady();
    expect((screen.getByLabelText("Rating") as HTMLSelectElement).value).toBe("");
  });

  // @spec PROD-EDIT-036
  it("marks a size amount not in the size form invalid and disables Save", async () => {
    renderDialog();
    await fillValidNewProduct();
    choose("Size unit", "g");
    for (const bad of ["abc", "1.234", "1..5", "-2", ".", "1,5", "$3"]) {
      fill("Size", bad);
      expect(button("Save")).toBeDisabled();
      expect(screen.getByLabelText("Size")).toHaveAttribute("aria-invalid", "true");
    }
    for (const good of ["2", "1.7", "32.", ".5", "7.50", " 3 "]) {
      fill("Size", good);
      expect(button("Save")).toBeEnabled();
      expect(screen.getByLabelText("Size")).not.toHaveAttribute("aria-invalid", "true");
    }
  });

  // @spec PROD-EDIT-036
  it("marks a stored amount with more than two decimals invalid until corrected", async () => {
    renderDialog({ product: { ...primer, size: { amount: 0.333, unit: "g" } } });
    await dialogReady();
    expect(screen.getByLabelText("Size")).toHaveValue("0.333");
    expect(button("Save")).toBeDisabled();
    fill("Size", "0.33");
    expect(button("Save")).toBeEnabled();
  });

  // @spec PROD-EDIT-037
  it("marks a zero size amount invalid and disables Save", async () => {
    renderDialog();
    await fillValidNewProduct();
    choose("Size unit", "oz");
    for (const zero of ["0", "0.00", ".0", "00"]) {
      fill("Size", zero);
      expect(button("Save")).toBeDisabled();
      expect(screen.getByLabelText("Size")).toHaveAttribute("aria-invalid", "true");
    }
  });

  // @spec PROD-EDIT-038
  it("disables Save while a size amount has no unit", async () => {
    renderDialog();
    await fillValidNewProduct();
    fill("Size", "30");
    expect(button("Save")).toBeDisabled();
    choose("Size unit", "mL");
    expect(button("Save")).toBeEnabled();
  });

  // @spec PROD-EDIT-039
  it("keeps Save enabled while the size amount is empty, with or without a unit", async () => {
    renderDialog();
    await fillValidNewProduct();
    expect(button("Save")).toBeEnabled();
    choose("Size unit", "g");
    fill("Size", "   ");
    expect(button("Save")).toBeEnabled();
  });

  // @spec PROD-EDIT-040
  it("keeps Save enabled while the rating is blank and the notes are empty", async () => {
    renderDialog({ product: detailed });
    await dialogReady();
    choose("Rating", "");
    fill("Notes", "  ");
    expect(button("Save")).toBeEnabled();
  });

  // @spec PROD-SAVE-020, PROD-SAVE-022, PROD-SAVE-024
  it("sends the size, rating, and trimmed notes with a new product", async () => {
    renderDialog();
    await fillValidNewProduct();
    fill("Size", " 7.50 ");
    choose("Size unit", "mL");
    choose("Rating", "5");
    fill("Notes", "  Line one\n\nLine two \n");
    await save();
    expect(bodySent()).toEqual({
      name: "Dew Serum", brand: "Saie", category: "Cleanser", status: "Backlog",
      size: { amount: 7.5, unit: "mL" }, rating: 5, notes: "Line one\n\nLine two",
    });
  });

  // @spec PROD-SAVE-020, PROD-SAVE-022, PROD-SAVE-024
  it("sends the size, rating, and notes when editing a product", async () => {
    renderDialog({ product: detailed });
    await dialogReady();
    fill("Size", "32.");
    choose("Size unit", "oz");
    await save();
    expect(bodySent()).toEqual({
      id: detailed.id, name: detailed.name, brand: detailed.brand, category: detailed.category, status: detailed.status,
      size: { amount: 32, unit: "oz" }, rating: 4, notes: detailed.notes,
    });
  });

  // @spec PROD-SAVE-021, PROD-SAVE-023, PROD-SAVE-025
  it("leaves out the size, rating, and notes when they are cleared", async () => {
    renderDialog({ product: detailed });
    await dialogReady();
    fill("Size", "");
    choose("Rating", "");
    fill("Notes", " \n ");
    await save();
    expect(bodySent()).toEqual({
      id: detailed.id, name: detailed.name, brand: detailed.brand, category: detailed.category, status: detailed.status,
    });
  });

  // @spec PROD-SAVE-021
  it("sends no size when only a unit is chosen", async () => {
    renderDialog();
    await fillValidNewProduct();
    choose("Size unit", "g");
    await save();
    expect(bodySent()).not.toHaveProperty("size");
  });

  // @spec PROD-SAVE-021, PROD-SAVE-023, PROD-SAVE-025
  it("sends no size, rating, or notes for a new product with them empty", async () => {
    renderDialog();
    await fillValidNewProduct();
    await save();
    for (const key of ["size", "rating", "notes"]) expect(bodySent()).not.toHaveProperty(key);
  });
});

describe("when Save is disabled", () => {
  // @spec PROD-EDIT-020
  it("keeps Save enabled while the shade is blank", async () => {
    renderDialog();
    await fillValidNewProduct();
    expect(button("Save")).toBeEnabled();
    fill("Shade", "   ");
    expect(button("Save")).toBeEnabled();
  });

  // @spec PROD-EDIT-007
  it("disables Save while the name or brand is blank after trimming", async () => {
    renderDialog();
    await fillValidNewProduct();
    expect(button("Save")).toBeEnabled();
    fill("Name", "   ");
    expect(button("Save")).toBeDisabled();
    fill("Name", "Dew Serum");
    fill("Brand", "");
    expect(button("Save")).toBeDisabled();
  });

  // @spec PROD-EDIT-007
  it("disables Save while a shown category name or group name is blank", async () => {
    renderDialog();
    await fillNewCategory("Toner", "New group");
    expect(button("Save")).toBeDisabled();
    fill("New group name", "  ");
    expect(button("Save")).toBeDisabled();
    fill("New group name", "hair");
    expect(button("Save")).toBeEnabled();
    fill("New category name", " ");
    expect(button("Save")).toBeDisabled();
  });

  // @spec PROD-EDIT-008
  it("disables Save while no category is chosen", async () => {
    renderDialog();
    await fillProduct();
    expect(button("Save")).toBeDisabled();
  });

  // @spec PROD-EDIT-008
  it("disables Save while a new category has no group chosen", async () => {
    renderDialog();
    await fillProduct();
    choose("Category", "New category");
    fill("New category name", "Toner");
    expect(button("Save")).toBeDisabled();
    choose("Group", "skincare");
    expect(button("Save")).toBeEnabled();
  });

  // @spec PROD-EDIT-009
  it("disables Save while a save is in flight, so a double click sends one request", async () => {
    respond({ products: never });
    renderDialog();
    await fillValidNewProduct();
    fireEvent.click(button("Save"));
    await waitFor(() => expect(button("Save")).toBeDisabled());
    fireEvent.click(button("Save"));
    expect(requestsTo("/api/products")).toHaveLength(1);
  });

  // @spec PROD-SAVE-006
  it("keeps Save enabled when nothing has changed on an existing product", async () => {
    renderDialog({ product: primer });
    await dialogReady();
    expect(button("Save")).toBeEnabled();
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
  });
});

describe("closing the dialog", () => {
  async function expectClosedWithoutRequest() {
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(fetchMock).not.toHaveBeenCalled();
  }

  // @spec PROD-EDIT-010
  it("closes on Cancel without sending a request", async () => {
    renderDialog();
    await fillValidNewProduct();
    fireEvent.click(button("Cancel"));
    await expectClosedWithoutRequest();
  });

  // @spec PROD-EDIT-015
  it("closes on Esc without sending a request", async () => {
    renderDialog();
    await fillValidNewProduct();
    await waitForEscListener(screen.getByRole("dialog"));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await expectClosedWithoutRequest();
  });

  // @spec PROD-EDIT-015
  it("closes on the close control without sending a request", async () => {
    renderDialog();
    await fillValidNewProduct();
    fireEvent.click(button("Close"));
    await expectClosedWithoutRequest();
  });

  // @spec PROD-EDIT-016
  it("stays open when the user clicks outside it", async () => {
    renderDialog();
    await fillValidNewProduct();
    // Outside-click detection attaches just after opening, and jsdom gives the dialog no size,
    // so a click needs a delay and coordinates away from (0, 0) to count as outside.
    await new Promise((resolve) => setTimeout(resolve, 50));
    const outside = { clientX: 500, clientY: 500 };
    fireEvent.pointerDown(document.body, outside);
    fireEvent.pointerUp(document.body, outside);
    fireEvent.click(document.body, outside);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Dew Serum");
  });

  // @spec PROD-EDIT-017
  it("ignores Cancel, Esc, and the close control while a save is in flight", async () => {
    respond({ products: never });
    renderDialog();
    await fillValidNewProduct();
    await waitForEscListener(screen.getByRole("dialog"));
    fireEvent.click(button("Save"));
    await waitFor(() => expect(button("Save")).toBeDisabled());

    fireEvent.click(button("Cancel"));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    fireEvent.click(button("Close"));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("saving a product", () => {
  // @spec PROD-EDIT-011
  it("trims text fields before using them", async () => {
    renderDialog();
    await fillNewCategory("  Toner ", "New group");
    fill("New group name", "  hair ");
    fill("Name", "  Dew Serum ");
    fill("Brand", " Saie  ");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    expect(bodyOf(requestsTo("/api/configs")[0]).categories.hair).toEqual(["Toner"]);
    expect(bodyOf(requestsTo("/api/products")[0])).toEqual({ name: "Dew Serum", brand: "Saie", category: "Toner", status: "Backlog" });
  });

  // @spec PROD-SAVE-001
  it("saves a new category at the end of its group before the product", async () => {
    renderDialog();
    await fillNewCategory("Toner", "skincare");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));

    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/configs$/);
    expect((fetchMock.mock.calls[0][1] as RequestInit).method?.toUpperCase()).toBe("POST");
    expect(bodyOf(fetchMock.mock.calls[0])).toEqual({
      categories: { ...sampleConfigs.categories, skincare: ["Cleanser", "Toner"] },
    });
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/api\/products$/);
  });

  // @spec PROD-SAVE-001
  it("waits for the category request to finish before sending the product", async () => {
    let finish = (_: Response) => {};
    respond({ configs: () => new Promise<Response>((resolve) => (finish = resolve)) });
    renderDialog();
    await fillNewCategory("Toner", "skincare");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/configs")).toHaveLength(1));
    expect(requestsTo("/api/products")).toHaveLength(0);
    finish(new Response("null", { status: 200 }));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
  });

  // @spec PROD-SAVE-002
  it("places a new group after the existing groups", async () => {
    renderDialog();
    await fillNewCategory("Oil", "New group");
    fill("New group name", "hair");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    const { categories } = bodyOf(requestsTo("/api/configs")[0]);
    expect(Object.keys(categories)).toEqual(["skincare", "makeup", "lips", "hair"]);
    expect(categories.hair).toEqual(["Oil"]);
  });

  // @spec PROD-SAVE-002
  it("creates the first group and category when none are configured", async () => {
    renderDialog({ loader: () => ({}) });
    await fillNewCategory("Oil", "New group");
    fill("New group name", "hair");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    expect(bodyOf(requestsTo("/api/configs")[0])).toEqual({ categories: { hair: ["Oil"] } });
  });

  // @spec PROD-SAVE-003
  it("adds to an existing group when the typed group name differs only by capitalization", async () => {
    renderDialog();
    await fillNewCategory("Toner", "New group");
    fill("New group name", "SKINCARE");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    const { categories } = bodyOf(requestsTo("/api/configs")[0]);
    expect(Object.keys(categories)).toEqual(["skincare", "makeup", "lips"]);
    expect(categories.skincare).toEqual(["Cleanser", "Toner"]);
  });

  // @spec PROD-SAVE-004
  it("uses the configured spelling and sends no category request for an existing category typed as new", async () => {
    renderDialog();
    await fillProduct();
    choose("Category", "New category");
    fill("New category name", "cLEANSER");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    expect(requestsTo("/api/configs")).toHaveLength(0);
    expect(bodyOf(requestsTo("/api/products")[0]).category).toBe("Cleanser");
  });

  // @spec PROD-SAVE-005
  it("POSTs a new product's name, brand, and category", async () => {
    renderDialog();
    await fillValidNewProduct();
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    const call = requestsTo("/api/products")[0];
    expect((call[1] as RequestInit).method?.toUpperCase()).toBe("POST");
    expect(bodyOf(call)).toEqual({ name: "Dew Serum", brand: "Saie", category: "Cleanser", status: "Backlog" });
    expect(requestsTo("/api/configs")).toHaveLength(0);
  });

  // @spec PROD-SAVE-006
  it("PUTs an existing product's id, name, brand, and category", async () => {
    renderDialog({ product: primer });
    await dialogReady();
    fill("Name", "Renamed");
    choose("Category", "Foundation");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    const call = requestsTo("/api/products")[0];
    expect((call[1] as RequestInit).method?.toUpperCase()).toBe("PUT");
    expect(bodyOf(call)).toEqual({ id: primer.id, name: "Renamed", brand: primer.brand, category: "Foundation", status: primer.status });
  });

  // @spec PROD-SAVE-016
  it("sends the trimmed shade with a new product", async () => {
    renderDialog();
    await fillValidNewProduct();
    fill("Shade", "  Berry ");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    expect(bodyOf(requestsTo("/api/products")[0])).toEqual({
      name: "Dew Serum", brand: "Saie", category: "Cleanser", status: "Backlog", shade: "Berry",
    });
  });

  // @spec PROD-SAVE-016
  it("sends the trimmed shade when editing a product", async () => {
    renderDialog({ product: shaded });
    await dialogReady();
    fill("Shade", " Plum ");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    expect(bodyOf(requestsTo("/api/products")[0])).toEqual({
      id: shaded.id, name: shaded.name, brand: shaded.brand, category: shaded.category, status: shaded.status, shade: "Plum",
    });
  });

  // @spec PROD-SAVE-017
  it("leaves shade out of a new product's request when it is blank after trimming", async () => {
    renderDialog();
    await fillValidNewProduct();
    fill("Shade", "   ");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    expect(bodyOf(requestsTo("/api/products")[0])).not.toHaveProperty("shade");
  });

  // @spec PROD-SAVE-017
  it("leaves shade out of the request when an edited product's shade is cleared", async () => {
    renderDialog({ product: shaded });
    await dialogReady();
    fill("Shade", "");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    expect(bodyOf(requestsTo("/api/products")[0])).toEqual({
      id: shaded.id, name: shaded.name, brand: shaded.brand, category: shaded.category, status: shaded.status,
    });
  });

  // @spec PROD-SAVE-001, PROD-SAVE-006
  it("can create a new category while editing a product", async () => {
    renderDialog({ product: primer });
    await dialogReady();
    choose("Category", "New category");
    fill("New category name", "Base");
    choose("Group", "makeup");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(1));
    expect(bodyOf(requestsTo("/api/configs")[0]).categories.makeup).toEqual(["Primer", "Foundation", "Base"]);
    expect(bodyOf(requestsTo("/api/products")[0]).category).toBe("Base");
  });

  // @spec PROD-SAVE-007
  it("sends no product request when the category request fails", async () => {
    respond({ configs: errorResponse("Category is invalid", 400) });
    renderDialog();
    await fillNewCategory("Toner", "skincare");
    fireEvent.click(button("Save"));
    await screen.findByText("Category is invalid");
    expect(requestsTo("/api/products")).toHaveLength(0);
  });

  // @spec PROD-SAVE-008
  it("closes the dialog after a successful save", async () => {
    renderDialog();
    await fillValidNewProduct();
    fireEvent.click(button("Save"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  // @spec PROD-SAVE-015
  it("reports a new product's id after reloading the page data", async () => {
    respond({ products: () => Promise.resolve(Response.json({ id: 7 })) });
    const loader = vi.fn(() => ({ categories: sampleConfigs.categories }));
    const loadsWhenReported: number[] = [];
    const onSaved = vi.fn(() => {
      loadsWhenReported.push(loader.mock.calls.length);
    });
    renderDialog({ loader, onSaved });
    await fillValidNewProduct();
    fireEvent.click(button("Save"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(7));
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(loadsWhenReported).toEqual([2]);
  });

  // @spec PROD-SAVE-015
  it("reports no id after editing a product", async () => {
    const onSaved = vi.fn();
    renderDialog({ product: primer, onSaved });
    await dialogReady();
    fireEvent.click(button("Save"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onSaved).not.toHaveBeenCalled();
  });

  // @spec PROD-SAVE-009
  it("reloads the page data after a successful save", async () => {
    const loader = renderDialog();
    await fillValidNewProduct();
    expect(loader).toHaveBeenCalledTimes(1);
    fireEvent.click(button("Save"));
    await waitFor(() => expect(loader).toHaveBeenCalledTimes(2));
  });
});

describe("when a save fails", () => {
  // @spec PROD-SAVE-010
  it("keeps the dialog open with its contents", async () => {
    respond({ products: errorResponse("Nope", 400) });
    renderDialog();
    await fillValidNewProduct();
    fireEvent.click(button("Save"));
    await screen.findByText("Nope");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Dew Serum");
    expect(selectedText("Category")).toBe("Cleanser");
    expect(button("Save")).toBeEnabled();
  });

  // @spec PROD-SAVE-011
  it("shows the server's message for an error status", async () => {
    respond({ products: errorResponse("Your change could not be saved.", 500) });
    renderDialog();
    await fillValidNewProduct();
    fireEvent.click(button("Save"));
    expect(await screen.findByText("Your change could not be saved.")).toBeInTheDocument();
  });

  // @spec PROD-SAVE-012
  it("says the change was not saved when there is no response", async () => {
    respond({ products: () => Promise.reject(new TypeError("Failed to fetch")) });
    renderDialog();
    await fillValidNewProduct();
    fireEvent.click(button("Save"));
    expect(await screen.findByText(/not saved/i)).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  // @spec PROD-SAVE-013
  it("reloads the page data when the category saved but the product did not", async () => {
    respond({ products: errorResponse("Nope", 500) });
    const loader = renderDialog();
    await fillNewCategory("Toner", "skincare");
    fireEvent.click(button("Save"));
    await screen.findByText("Nope");
    await waitFor(() => expect(loader).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  // @spec PROD-SAVE-013, PROD-SAVE-004
  it("doesn't resend the category when retrying after the product failed", async () => {
    let attempts = 0;
    respond({
      products: () =>
        Promise.resolve(
          ++attempts === 1
            ? new Response(JSON.stringify({ error: "Nope" }), { status: 500 })
            : new Response("null", { status: 200 }),
        ),
    });
    const loader = vi
      .fn()
      .mockReturnValueOnce({ categories: sampleConfigs.categories })
      .mockReturnValue({ categories: { ...sampleConfigs.categories, skincare: ["Cleanser", "Toner"] } });
    renderDialog({ loader });
    await fillNewCategory("Toner", "skincare");
    fireEvent.click(button("Save"));
    await screen.findByText("Nope");
    await waitFor(() => expect(loader).toHaveBeenCalledTimes(2));
    // The group locks once the refreshed categories, which now include Toner, reach the form.
    await waitFor(() => expect(screen.getByLabelText("Group")).toBeDisabled());
    await waitFor(() => expect(button("Save")).toBeEnabled());
    fireEvent.click(button("Save"));
    await waitFor(() => expect(requestsTo("/api/products")).toHaveLength(2));
    expect(requestsTo("/api/configs")).toHaveLength(1);
  });

  // @spec PROD-SAVE-014
  it.each(["<html>Server error</html>", "{}", '{"error":""}', '{"error":3}'])(
    "says the change was not saved when the error body is %s",
    async (body) => {
      respond({ products: () => Promise.resolve(new Response(body, { status: 500 })) });
      renderDialog();
      await fillValidNewProduct();
      fireEvent.click(button("Save"));
      expect(await screen.findByText(/not saved/i)).toBeInTheDocument();
    },
  );
});

describe("the last-updated line", () => {
  // Stored times are built from local times, so the expected text does not depend on the test machine's time zone.
  const at = (...parts: [number, number, number, number, number]) => new Date(...parts).toISOString();

  // The browser's formatter may put a narrow no-break space before AM or PM; any space matches.
  function text(element: HTMLElement) {
    return element.textContent!.replace(/\s/g, " ");
  }

  // @spec PROD-EDIT-050
  it("shows the product's own time when editing", async () => {
    renderDialog({ product: { ...primer, updatedAt: at(2026, 11, 7, 9, 14) } });
    await dialogReady();
    expect(text(screen.getByText(/^Last updated:/))).toBe("Last updated: Dec 7, 2026, 9:14 AM");
  });

  // @spec PROD-EDIT-051
  it("shows the line in the dialog's header, after the title", async () => {
    renderDialog({ product: { ...primer, updatedAt: at(2026, 11, 7, 9, 14) } });
    await dialogReady();
    const line = screen.getByText(/^Last updated:/);
    const title = screen.getByRole("heading", { name: "Edit product" });
    const header = title.closest<HTMLElement>(".chakra-dialog__header");
    expect(header).not.toBeNull();
    expect(header).toContainElement(line);
    expect(header).not.toContainElement(screen.getByLabelText("Name"));
    expect(title.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // @spec PROD-EDIT-052
  it.each([
    ["has no updatedAt", undefined],
    ["has a malformed updatedAt", "yesterday"],
    ["has an updatedAt that is not a real time", "2026-13-45T99:00:00.000Z"],
  ])("hides the line when the product %s", async (_label, updatedAt) => {
    renderDialog({ product: { ...primer, updatedAt } });
    await dialogReady();
    expect(screen.queryByText(/^Last updated:/)).not.toBeInTheDocument();
  });

  // @spec PROD-EDIT-053
  it("hides the line when adding a product", async () => {
    renderDialog();
    await dialogReady();
    expect(screen.queryByText(/^Last updated:/)).not.toBeInTheDocument();
  });

  // @spec PROD-EDIT-054
  it("keeps the time the product had when the dialog opened", async () => {
    const opened = { ...primer, updatedAt: at(2026, 11, 7, 9, 14) };
    function Page() {
      const [product, setProduct] = useState(opened);
      return (
        <>
          <button onClick={() => setProduct({ ...opened, updatedAt: at(2026, 11, 8, 10, 0) })}>Touch</button>
          <ProductDialog open product={product} categories={sampleConfigs.categories} onClose={() => {}} />
        </>
      );
    }
    renderPage(Page, () => ({}));
    await dialogReady();
    fireEvent.click(screen.getByRole("button", { name: "Touch", hidden: true }));
    await waitFor(() => expect(text(screen.getByText(/^Last updated:/))).toBe("Last updated: Dec 7, 2026, 9:14 AM"));
  });
});
