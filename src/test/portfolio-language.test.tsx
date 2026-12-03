import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    search: _search,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    to: string;
    children: ReactNode;
    search?: unknown;
  }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useLocation: (options: { select: (location: { pathname: string }) => unknown }) =>
    options.select({ pathname: "/" }),
}));

import { PortfolioShell } from "@/components/portfolio/shell";
import { defaultPortfolioCmsDocument } from "@/lib/portfolio-cms-defaults";

const savedValues = new Map<string, string>();
const localStorageMock = {
  clear: () => savedValues.clear(),
  getItem: (key: string) => savedValues.get(key) ?? null,
  setItem: (key: string, value: string) => savedValues.set(key, value),
};

function renderPortfolio() {
  return render(
    <PortfolioShell cmsContent={defaultPortfolioCmsDocument} siteControls={null}>
      <div />
    </PortfolioShell>,
  );
}

describe("Portfolio language", () => {
  beforeEach(() => {
    localStorageMock.clear();
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: localStorageMock,
    });
  });

  it("switches all shared content to English and restores the choice after remounting", async () => {
    const firstRender = renderPortfolio();

    expect(await screen.findByRole("heading", { name: "Écrivez-moi" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "EN" }));

    expect(await screen.findByRole("heading", { name: "Send a message" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Main navigation" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Switch between light and dark theme" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement.lang).toBe("en"));
    expect(window.localStorage.getItem("sawad-language")).toBe("en");

    firstRender.unmount();
    renderPortfolio();

    expect(await screen.findByRole("heading", { name: "Send a message" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Footer navigation" })).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement.lang).toBe("en"));
  });

  it("switches back to French across the page shell", async () => {
    window.localStorage.setItem("sawad-language", "en");
    renderPortfolio();

    fireEvent.click(await screen.findByRole("button", { name: "FR" }));

    expect(await screen.findByRole("heading", { name: "Écrivez-moi" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Navigation principale" })).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement.lang).toBe("fr"));
    expect(window.localStorage.getItem("sawad-language")).toBe("fr");
  });
});
