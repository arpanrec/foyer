// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import TabContent from "components/tab-content";
import { TabContext } from "utils/contexts/tab";

vi.mock("next-i18next/pages", () => ({
  useTranslation: () => ({ t: (key) => key }),
}));

const never = new Promise(() => {});

function Suspending() {
  throw never;
}

function renderWithTab(isPending, children) {
  return render(
    <TabContext.Provider value={{ activeTab: "one", setActiveTab: () => {}, isPending }}>
      <TabContent>{children}</TabContent>
    </TabContext.Provider>,
  );
}

describe("components/tab-content", () => {
  it("shows the content without dimming while no tab switch is pending", () => {
    const { container } = renderWithTab(false, <div>groups</div>);

    expect(screen.getByText("groups")).toBeInTheDocument();
    expect(container.firstChild).toHaveAttribute("aria-busy", "false");
    expect(container.firstChild).not.toHaveClass("opacity-60");
  });

  it("dims the old content and marks it busy while a tab switch is pending", () => {
    const { container } = renderWithTab(true, <div>groups</div>);

    expect(screen.getByText("groups")).toBeInTheDocument();
    expect(container.firstChild).toHaveAttribute("aria-busy", "true");
    expect(container.firstChild).toHaveClass("opacity-60");
  });

  it("shows one spinner while the content suspends", () => {
    renderWithTab(false, <Suspending />);

    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});
