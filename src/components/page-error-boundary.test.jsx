// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import PageErrorBoundary from "components/page-error-boundary";

let broken = true;

function Page() {
  if (broken) throw new Error("render failed");
  return <div>page content</div>;
}

describe("components/page-error-boundary", () => {
  beforeEach(() => {
    broken = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("renders its children when nothing throws", () => {
    broken = false;
    render(
      <PageErrorBoundary>
        <Page />
      </PageErrorBoundary>,
    );

    expect(screen.getByText("page content")).toBeInTheDocument();
  });

  it("shows the error in place of a page that throws, and renders the page again on retry", () => {
    render(
      <PageErrorBoundary>
        <Page />
      </PageErrorBoundary>,
    );

    expect(screen.getByText("render failed")).toBeInTheDocument();
    expect(screen.queryByText("page content")).toBeNull();

    broken = false;
    fireEvent.click(screen.getByRole("button", { name: "errorBoundary.retry" }));

    expect(screen.getByText("page content")).toBeInTheDocument();
  });
});
