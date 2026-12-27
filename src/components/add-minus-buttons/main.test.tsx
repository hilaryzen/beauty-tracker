// @vitest-environment jsdom
import { Button } from "@chakra-ui/react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Provider } from "@/components/ui/provider";
import { stubMatchMedia } from "@/test/render";
import { AddMinusButtons } from "./main";

// jsdom ignores the CSS layers that hold Chakra's recipe styles, so computed
// styles cannot tell button variants apart. Chakra generates one class per set of
// recipe styles instead: a button shares a reference button's class exactly when
// it is styled the same.
function variantClass(element: Element) {
  return element.className;
}

function renderWithReferences() {
  stubMatchMedia();
  render(
    <Provider>
      <AddMinusButtons onAddClick={() => {}} onMinusClick={() => {}} />
      <Button variant="outline">outline reference</Button>
      <Button>solid reference</Button>
    </Provider>,
  );
}

describe("AddMinusButtons", () => {
  // @spec SHELL-CTRL-001
  it("labels the minus button with the minus sign, not a hyphen", () => {
    renderWithReferences();
    expect(screen.getByRole("button", { name: "−" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "-" })).not.toBeInTheDocument();
  });

  // @spec SHELL-CTRL-002
  it("displays the + and − buttons in Chakra's outline variant", () => {
    renderWithReferences();
    const outline = variantClass(screen.getByRole("button", { name: "outline reference" }));
    const solid = variantClass(screen.getByRole("button", { name: "solid reference" }));
    // The classes must tell the two variants apart, or the check below proves nothing.
    expect(outline).not.toBe(solid);
    expect(variantClass(screen.getByRole("button", { name: "+" }))).toBe(outline);
    expect(variantClass(screen.getByRole("button", { name: /^[-−]$/ }))).toBe(outline);
  });
});
