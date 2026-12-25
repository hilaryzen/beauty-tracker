import { Button, CloseButton, Dialog, Field, HStack, Input, NativeSelect, Portal, Stack, Text, Textarea } from "@chakra-ui/react";
import { type FormEvent, useState } from "react";
import { today } from "@/utils/today";
import { formatAmount, isProductSize, isRating, parseSizeAmount, SIZE_UNITS } from "./product-details";
import { isStatus, STATUSES } from "./product-status";
import type { Product } from "./types";
import { formatUpdatedAt, updatedTime } from "./updated-at";
import { type Categories, findCategory, useProductEditor } from "./use-product-editor";

const NEW_CATEGORY = "__new_category__";
const NEW_GROUP = "__new_group__";

type ProductDialogProps = {
  open: boolean;
  /** The product to edit; adds a new product when absent. */
  product?: Product;
  categories?: Categories;
  onClose: () => void;
  /** Called with a newly added product's id, after the page's data has reloaded. */
  onSaved?: (id: number) => void;
};

type ProductFormProps = Pick<ProductDialogProps, "product" | "categories" | "onSaved"> & {
  saving: boolean;
  onSavingChange: (saving: boolean) => void;
  onClose: () => void;
};

function isConfigured(categories: Categories | undefined, category: string) {
  return Object.values(categories ?? {}).flat().includes(category);
}

// Mounted only while the dialog is open, so its fields start fresh each time and
// keep their contents when the page's data refreshes.
// @spec PROD-EDIT-001, PROD-EDIT-002, PROD-EDIT-019, PROD-EDIT-020, PROD-EDIT-004, PROD-EDIT-005, PROD-EDIT-006, PROD-EDIT-007, PROD-EDIT-008, PROD-EDIT-009, PROD-EDIT-010, PROD-EDIT-012, PROD-EDIT-013, PROD-EDIT-014, PROD-EDIT-018, PROD-EDIT-021, PROD-EDIT-022, PROD-EDIT-023, PROD-EDIT-024, PROD-EDIT-025, PROD-EDIT-026, PROD-EDIT-027, PROD-EDIT-028, PROD-EDIT-029, PROD-EDIT-030, PROD-EDIT-031, PROD-EDIT-032, PROD-EDIT-033, PROD-EDIT-034, PROD-EDIT-035, PROD-EDIT-036, PROD-EDIT-037, PROD-EDIT-038, PROD-EDIT-039, PROD-EDIT-040, PROD-EDIT-041, PROD-EDIT-042, PROD-EDIT-043, PROD-EDIT-044, PROD-EDIT-045, PROD-EDIT-046, PROD-EDIT-047, PROD-EDIT-048, PROD-EDIT-049, PROD-SAVE-008, PROD-SAVE-010, PROD-SAVE-015
function ProductForm({ product, categories, saving, onSavingChange, onClose, onSaved }: ProductFormProps) {
  const { saveProduct } = useProductEditor(categories);
  const [name, setName] = useState(product?.name ?? "");
  const [shade, setShade] = useState(product?.shade ?? "");
  const [brand, setBrand] = useState(product?.brand ?? "");
  // A new product starts in the backlog; a stored status that is not one of the five can only come from a hand edit, so none is chosen.
  const [status, setStatus] = useState<string>(product ? (isStatus(product.status) ? product.status : "") : "Backlog");
  const [opened, setOpened] = useState(product?.opened ?? "");
  const [expires, setExpires] = useState(product?.expires ?? "");
  const [removed, setRemoved] = useState(product?.removed ?? "");
  // A stored size or rating that breaks the record rules can only come from a hand edit; it starts blank.
  const storedSize = isProductSize(product?.size) ? product.size : undefined;
  const [sizeAmount, setSizeAmount] = useState(storedSize ? formatAmount(storedSize.amount) : "");
  const [sizeUnit, setSizeUnit] = useState<string>(storedSize?.unit ?? "");
  const [rating, setRating] = useState(isRating(product?.rating) ? String(product.rating) : "");
  const [notes, setNotes] = useState(typeof product?.notes === "string" ? product.notes : "");
  const [category, setCategory] = useState(
    product && isConfigured(categories, product.category) ? product.category : "",
  );
  const [newCategory, setNewCategory] = useState("");
  const [group, setGroup] = useState("");
  const [newGroup, setNewGroup] = useState("");

  const isNewCategory = category === NEW_CATEGORY;
  const matched = isNewCategory ? findCategory(categories, newCategory) : undefined;
  const isNewGroup = isNewCategory && !matched && group === NEW_GROUP;

  const maxDate = today();
  const hasSizeAmount = sizeAmount.trim() !== "";
  const invalidSizeAmount = hasSizeAmount && parseSizeAmount(sizeAmount) === undefined;
  const canSave =
    !saving &&
    !invalidSizeAmount &&
    (!hasSizeAmount || sizeUnit !== "") &&
    opened <= maxDate &&
    removed <= maxDate &&
    name.trim() !== "" &&
    brand.trim() !== "" &&
    status !== "" &&
    category !== "" &&
    (!isNewCategory ||
      (newCategory.trim() !== "" && (matched !== undefined || (group !== "" && (!isNewGroup || newGroup.trim() !== "")))));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSave) return;
    onSavingChange(true);
    const saved = await saveProduct({
      id: product?.id,
      name,
      shade,
      opened,
      expires,
      removed,
      sizeAmount,
      sizeUnit,
      rating,
      notes,
      brand,
      status,
      category: isNewCategory ? newCategory : category,
      group: isNewGroup ? newGroup : group,
    });
    onSavingChange(false);
    if (!saved) return;
    if (saved.id !== undefined) onSaved?.(saved.id);
    onClose();
  }

  return (
    <form onSubmit={handleSubmit}>
      <Dialog.Body>
        <Stack gap="4">
          <Field.Root>
            <Field.Label>Name</Field.Label>
            <Input value={name} onChange={(event) => setName(event.target.value)} />
          </Field.Root>
          <Field.Root>
            <Field.Label>Shade</Field.Label>
            <Input value={shade} onChange={(event) => setShade(event.target.value)} />
          </Field.Root>
          <Field.Root>
            <Field.Label>Brand</Field.Label>
            <Input value={brand} onChange={(event) => setBrand(event.target.value)} />
          </Field.Root>
          <Field.Root>
            <Field.Label>Category</Field.Label>
            <NativeSelect.Root>
              <NativeSelect.Field value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="" disabled>Choose a category</option>
                {Object.entries(categories ?? {})
                  .filter(([, names]) => names.length > 0)
                  .map(([groupName, names]) => (
                    <optgroup key={groupName} label={groupName}>
                      {names.map((categoryName) => (
                        <option key={categoryName} value={categoryName}>{categoryName}</option>
                      ))}
                    </optgroup>
                  ))}
                <option value={NEW_CATEGORY}>New category</option>
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
          </Field.Root>
          {isNewCategory && (
            <>
              <Field.Root>
                <Field.Label>New category name</Field.Label>
                <Input value={newCategory} onChange={(event) => setNewCategory(event.target.value)} />
              </Field.Root>
              <Field.Root disabled={matched !== undefined}>
                <Field.Label>Group</Field.Label>
                <NativeSelect.Root>
                  <NativeSelect.Field
                    value={matched?.group ?? group}
                    onChange={(event) => setGroup(event.target.value)}
                  >
                    <option value="" disabled>Choose a group</option>
                    {Object.keys(categories ?? {}).map((groupName) => (
                      <option key={groupName} value={groupName}>{groupName}</option>
                    ))}
                    <option value={NEW_GROUP}>New group</option>
                  </NativeSelect.Field>
                  <NativeSelect.Indicator />
                </NativeSelect.Root>
              </Field.Root>
            </>
          )}
          {isNewGroup && (
            <Field.Root>
              <Field.Label>New group name</Field.Label>
              <Input value={newGroup} onChange={(event) => setNewGroup(event.target.value)} />
            </Field.Root>
          )}
          <Field.Root>
            <Field.Label>Status</Field.Label>
            <NativeSelect.Root>
              <NativeSelect.Field value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="" disabled>Status</option>
                {STATUSES.map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
          </Field.Root>
          <Field.Root>
            <Field.Label>Date opened</Field.Label>
            <Input type="date" max={maxDate} value={opened} onChange={(event) => setOpened(event.target.value)} />
          </Field.Root>
          <Field.Root>
            <Field.Label>Date expiring</Field.Label>
            <Input type="date" value={expires} onChange={(event) => setExpires(event.target.value)} />
          </Field.Root>
          <Field.Root>
            <Field.Label>Date removed</Field.Label>
            <Input type="date" max={maxDate} value={removed} onChange={(event) => setRemoved(event.target.value)} />
          </Field.Root>
          {/* The amount and unit are separate fields so each control gets its own id; the unit is named by aria-label. */}
          <HStack align="end" width="full">
            <Field.Root invalid={invalidSizeAmount}>
              <Field.Label>Size</Field.Label>
              <Input inputMode="decimal" value={sizeAmount} onChange={(event) => setSizeAmount(event.target.value)} />
            </Field.Root>
            <Field.Root width="10rem">
              <NativeSelect.Root>
                <NativeSelect.Field aria-label="Size unit" value={sizeUnit} onChange={(event) => setSizeUnit(event.target.value)}>
                  <option value="" disabled>Unit</option>
                  {SIZE_UNITS.map((unit) => (
                    <option key={unit} value={unit}>{unit}</option>
                  ))}
                </NativeSelect.Field>
                <NativeSelect.Indicator />
              </NativeSelect.Root>
            </Field.Root>
          </HStack>
          <Field.Root>
            <Field.Label>Rating</Field.Label>
            <NativeSelect.Root>
              <NativeSelect.Field value={rating} onChange={(event) => setRating(event.target.value)}>
                <option value=""></option>
                {[1, 2, 3, 4, 5].map((value) => (
                  <option key={value} value={String(value)}>{value}</option>
                ))}
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
          </Field.Root>
          <Field.Root>
            <Field.Label>Notes</Field.Label>
            <Textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </Field.Root>
        </Stack>
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={!canSave}>Save</Button>
      </Dialog.Footer>
    </form>
  );
}

// Mounted only while the dialog is open, so it keeps the time the product had when the dialog opened.
// @spec PROD-EDIT-050, PROD-EDIT-051, PROD-EDIT-052, PROD-EDIT-053, PROD-EDIT-054
function LastUpdated({ product }: { product?: Product }) {
  const [time] = useState(() => (product ? updatedTime(product) : undefined));
  if (time === undefined) return null;
  return <Text textStyle="sm" color="fg.muted">Last updated: {formatUpdatedAt(time)}</Text>;
}

// @spec PROD-EDIT-003, PROD-EDIT-015, PROD-EDIT-016, PROD-EDIT-017
export const ProductDialog = ({ open, product, categories, onClose, onSaved }: ProductDialogProps) => {
  const [saving, setSaving] = useState(false);

  return (
    <Dialog.Root
      open={open}
      lazyMount
      unmountOnExit
      closeOnInteractOutside={false}
      closeOnEscape={!saving}
      onOpenChange={(details) => {
        if (!details.open && !saving) onClose();
      }}
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Stack gap="1">
                <Dialog.Title>{product ? "Edit product" : "Add product"}</Dialog.Title>
                <LastUpdated product={product} />
              </Stack>
            </Dialog.Header>
            <ProductForm
              product={product}
              categories={categories}
              saving={saving}
              onSavingChange={setSaving}
              onClose={onClose}
              onSaved={onSaved}
            />
            <Dialog.CloseTrigger asChild>
              <CloseButton size="sm" disabled={saving} />
            </Dialog.CloseTrigger>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
};
