import { fireEvent, render as testingLibraryRender, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getAdminPortfolioContentMock,
  saveAdminPortfolioContentMock,
  getAdminPortfolioMediaBucketMock,
  uploadPortfolioSiteAssetMock,
} = vi.hoisted(() => ({
  getAdminPortfolioContentMock: vi.fn(),
  saveAdminPortfolioContentMock: vi.fn(),
  getAdminPortfolioMediaBucketMock: vi.fn(),
  uploadPortfolioSiteAssetMock: vi.fn(),
}));

vi.mock("@/lib/supabase/portfolio-content-functions", () => ({
  getAdminPortfolioContent: getAdminPortfolioContentMock,
  publishAdminPortfolioContent: vi.fn(),
  saveAdminPortfolioContent: saveAdminPortfolioContentMock,
}));
vi.mock("@/lib/supabase/admin-project-functions", () => ({
  getAdminPortfolioMediaBucket: getAdminPortfolioMediaBucketMock,
}));
vi.mock("@/lib/supabase/media-upload-client", () => ({
  uploadPortfolioSiteAsset: uploadPortfolioSiteAssetMock,
}));

import { PortfolioContentManagement } from "@/components/admin/portfolio-content-management";
import { AdminLanguageProvider } from "@/components/admin/admin-language";
import {
  clonePortfolioCmsDocument,
  defaultPortfolioCmsDocument,
} from "@/lib/portfolio-cms-defaults";

function render(ui: ReactElement) {
  return testingLibraryRender(<AdminLanguageProvider>{ui}</AdminLanguageProvider>);
}

describe("PortfolioContentManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAdminPortfolioContentMock.mockResolvedValue({
      ok: true,
      draft: clonePortfolioCmsDocument(defaultPortfolioCmsDocument),
      published: clonePortfolioCmsDocument(defaultPortfolioCmsDocument),
      mediaPreviewUrls: {},
      updatedAt: "2026-03-22T12:00:00.000Z",
    });
    saveAdminPortfolioContentMock.mockResolvedValue({
      ok: true,
      updatedAt: "2026-03-22T12:01:00.000Z",
    });
    getAdminPortfolioMediaBucketMock.mockResolvedValue({
      ok: true,
      fileSizeLimit: 50 * 1024 * 1024,
      allowedMimeTypes: ["image/png"],
    });
    uploadPortfolioSiteAssetMock.mockResolvedValue(
      "sawad-site-media://11111111-1111-4111-8111-111111111111-brand.png",
    );
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:site-asset-preview"),
    });
  });

  it("saves social profile changes from form events", async () => {
    render(<PortfolioContentManagement section="contact" />);

    const [activeCheckbox] = await screen.findAllByRole("checkbox", { name: "Affiché" });
    expect(activeCheckbox).toBeDefined();
    if (!activeCheckbox) throw new Error("No social profile visibility checkbox was rendered.");
    const [prioritySelect] = screen.getAllByLabelText("Position");
    expect(prioritySelect).toBeDefined();
    if (!prioritySelect) throw new Error("No social profile priority selector was rendered.");

    fireEvent.click(activeCheckbox);
    fireEvent.change(prioritySelect, { target: { value: "secondary" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le brouillon" }));

    await waitFor(() => expect(saveAdminPortfolioContentMock).toHaveBeenCalledTimes(1));
    const savedDocument = saveAdminPortfolioContentMock.mock.calls[0]?.[0].data.content;
    expect(savedDocument.site.socialProfiles[0]?.is_active).toBe(false);
    expect(savedDocument.site.socialProfiles[0]?.priority).toBe("secondary");
  });

  it("translates the editorial contact page into English", async () => {
    window.localStorage.setItem("sawad-admin-language", "en");

    render(<PortfolioContentManagement section="contact" />);

    expect(
      await screen.findByRole("heading", { name: "Contact and social networks" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Public contact")).toBeInTheDocument();
    expect(screen.getByText("Email address")).toBeInTheDocument();
  });

  it("uploads a global site logo and saves its private asset reference in the CMS draft", async () => {
    render(<PortfolioContentManagement section="settings" />);

    const file = new File(["logo"], "brand.png", { type: "image/png" });
    fireEvent.change(await screen.findByLabelText("Logo de navigation"), {
      target: { files: [file] },
    });

    await waitFor(() => expect(uploadPortfolioSiteAssetMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("brand.png")).toBeInTheDocument();
    expect(await screen.findByRole("img", { name: "Aperçu — Logo de navigation" })).toHaveAttribute(
      "src",
      "blob:site-asset-preview",
    );

    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le brouillon" }));
    await waitFor(() => expect(saveAdminPortfolioContentMock).toHaveBeenCalledTimes(1));
    expect(saveAdminPortfolioContentMock.mock.calls[0]?.[0].data.content.site.media.logo).toBe(
      "sawad-site-media://11111111-1111-4111-8111-111111111111-brand.png",
    );
  });

  it("shows a signed preview for a saved global media reference after reload", async () => {
    getAdminPortfolioContentMock.mockResolvedValueOnce({
      ok: true,
      draft: {
        ...clonePortfolioCmsDocument(defaultPortfolioCmsDocument),
        site: {
          ...clonePortfolioCmsDocument(defaultPortfolioCmsDocument).site,
          media: {
            ...clonePortfolioCmsDocument(defaultPortfolioCmsDocument).site.media,
            logo: "sawad-site-media://11111111-1111-4111-8111-111111111111-brand.png",
          },
        },
      },
      published: clonePortfolioCmsDocument(defaultPortfolioCmsDocument),
      mediaPreviewUrls: { logo: "https://example.test/signed/brand.png" },
      updatedAt: "2026-03-22T12:00:00.000Z",
    });

    render(<PortfolioContentManagement section="settings" />);

    expect(
      await screen.findByRole("img", { name: "Aperçu — Logo de navigation" }),
    ).toHaveAttribute("src", "https://example.test/signed/brand.png");
  });
});
