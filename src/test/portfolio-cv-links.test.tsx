import { fireEvent, render, screen } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    params: _params,
    search: _search,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    to: string;
    children: ReactNode;
    params?: unknown;
    search?: unknown;
  }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useLocation: (options: { select: (location: { pathname: string }) => unknown }) =>
    options.select({ pathname: "/" }),
}));

vi.mock("@/lib/portfolio-analytics-client", () => ({
  trackPortfolioEvent: vi.fn(async () => true),
}));

import { HomePage } from "@/components/portfolio/pages";
import { PortfolioShell } from "@/components/portfolio/shell";
import { defaultPortfolioCmsDocument } from "@/lib/portfolio-cms-defaults";
import { cvDownloadUrl } from "@/lib/portfolio-cv";

function renderHome(cv = defaultPortfolioCmsDocument.site.media.cv) {
  const cmsContent = structuredClone(defaultPortfolioCmsDocument);
  cmsContent.site.media.cv = cv;

  return render(
    <PortfolioShell cmsContent={cmsContent} siteControls={null}>
      <HomePage />
    </PortfolioShell>,
  );
}

describe("portfolio CV links", () => {
  it("opens the CV in a new tab and uses a download URL", () => {
    renderHome();

    const viewLink = screen.getByRole("link", { name: "Consulter mon CV" });
    const downloadLink = screen.getByRole("link", { name: "Télécharger mon CV" });

    expect(viewLink).toHaveAttribute("href", cvDownloadUrl);
    expect(viewLink).toHaveAttribute("target", "_blank");
    expect(viewLink).toHaveAttribute("rel", "noopener noreferrer");
    expect(downloadLink).toHaveAttribute("href", cvDownloadUrl);
    expect(downloadLink).toHaveAttribute("download", "CV.pdf");
  });

  it("replaces a stale development-only CV path with the bundled production asset", () => {
    renderHome("/src/assets/CV_2026-11-14_Mame Diarra_Diakhate.pdf");

    expect(screen.getByRole("link", { name: "Consulter mon CV" })).toHaveAttribute(
      "href",
      cvDownloadUrl,
    );
    expect(screen.getByRole("link", { name: "Télécharger mon CV" })).toHaveAttribute(
      "href",
      cvDownloadUrl,
    );
  });
});
