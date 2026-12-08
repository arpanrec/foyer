// @vitest-environment jsdom

import { Disclosure } from "@headlessui/react";
import { render, screen } from "@testing-library/react";
import { useContext } from "react";
import { describe, expect, it } from "vitest";

import LazyDisclosurePanel from "components/lazy-disclosure-panel";
import { WidgetVisibilityContext } from "utils/contexts/widget-visibility";

function Probe() {
  return <span data-testid="probe">{String(useContext(WidgetVisibilityContext))}</span>;
}

function renderPanel(open, parentVisible = true) {
  return render(
    <WidgetVisibilityContext.Provider value={parentVisible}>
      <Disclosure defaultOpen>
        <LazyDisclosurePanel open={open} static>
          <Probe />
        </LazyDisclosurePanel>
      </Disclosure>
    </WidgetVisibilityContext.Provider>,
  );
}

describe("components/lazy-disclosure-panel", () => {
  it("mounts its children as visible when the group is open", () => {
    renderPanel(true);

    expect(screen.getByTestId("probe")).toHaveTextContent("true");
  });

  it("does not mount its children while the group has never been open", () => {
    renderPanel(false);

    expect(screen.queryByTestId("probe")).toBeNull();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("marks its children hidden when the group closes or a parent group is hidden", () => {
    const { rerender } = renderPanel(true);
    rerender(
      <WidgetVisibilityContext.Provider value={true}>
        <Disclosure defaultOpen>
          <LazyDisclosurePanel open={false} static>
            <Probe />
          </LazyDisclosurePanel>
        </Disclosure>
      </WidgetVisibilityContext.Provider>,
    );
    expect(screen.getByTestId("probe")).toHaveTextContent("false");

    renderPanel(true, false);
    expect(screen.getAllByTestId("probe").at(-1)).toHaveTextContent("false");
  });
});
