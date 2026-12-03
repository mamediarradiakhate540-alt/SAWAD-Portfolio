import { fireEvent, render as testingLibraryRender, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listMediaMock, listProjectsMock, getBucketMock, uploadMediaMock } = vi.hoisted(() => ({
  listMediaMock: vi.fn(),
  listProjectsMock: vi.fn(),
  getBucketMock: vi.fn(),
  uploadMediaMock: vi.fn(),
}));

vi.mock("@/lib/supabase/admin-project-functions", () => ({
  getAdminPortfolioMediaBucket: getBucketMock,
  listAdminPortfolioMediaLibrary: listMediaMock,
  listAdminProjects: listProjectsMock,
}));

vi.mock("@/lib/supabase/media-upload-client", () => ({
  uploadAndCreateAdminMedia: uploadMediaMock,
}));

import { PortfolioMediaLibrary } from "@/components/admin/portfolio-media-library";
import { AdminLanguageProvider } from "@/components/admin/admin-language";

function render(ui: ReactElement) {
  return testingLibraryRender(<AdminLanguageProvider>{ui}</AdminLanguageProvider>);
}

describe("Portfolio media library", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getBucketMock.mockResolvedValue({
      ok: true,
      fileSizeLimit: 50 * 1024 * 1024,
      allowedMimeTypes: ["image/png"],
    });
    listProjectsMock.mockResolvedValue({
      ok: true,
      projects: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          slug: "alpha",
          name: "Projet Alpha",
          display_number: "01",
          status: "published",
          sort_order: 0,
          is_featured: true,
          created_at: null,
          updated_at: null,
          categories: [],
        },
      ],
    });
  });

  it("renders an existing image with its signed preview and project details", async () => {
    listMediaMock.mockResolvedValue({
      ok: true,
      items: [
        {
          projectId: "11111111-1111-4111-8111-111111111111",
          projectName: "Projet Alpha",
          projectSlug: "alpha",
          media: {
            id: "22222222-2222-4222-8222-222222222222",
            object_path: "11111111-1111-4111-8111-111111111111/cover.png",
            signed_url: "https://example.test/signed/cover.png",
            kind: "image",
            role: "cover",
            label: { fr: "Couverture", en: "Cover" },
            alt_text: { fr: "Aperçu de couverture", en: "Cover preview" },
            sort_order: 0,
            is_public: true,
            metadata: {
              original_name: "cover.png",
              content_type: "image/png",
              file_size: 1024,
            },
            created_at: null,
            updated_at: null,
          },
        },
      ],
      storageItems: [],
      storageReadSucceeded: true,
      storageWarning: null,
    });

    render(<PortfolioMediaLibrary onBackToDashboard={vi.fn()} onOpenProject={vi.fn()} />);

    expect(await screen.findByRole("img", { name: "Aperçu de couverture" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Rechercher un média"), {
      target: { value: "couverture" },
    });
    expect(screen.getByText("cover.png")).toBeInTheDocument();
  });

  it("shows the actual error when the media library request is rejected", async () => {
    listMediaMock.mockRejectedValue(new Error("Session Supabase absente"));

    render(<PortfolioMediaLibrary onBackToDashboard={vi.fn()} onOpenProject={vi.fn()} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Session Supabase absente");
  });

  it("renders Storage objects even when they have no media_assets reference", async () => {
    listMediaMock.mockResolvedValue({
      ok: true,
      items: [],
      storageItems: [
        {
          objectPath: "11111111-1111-4111-8111-111111111111/legacy.png",
          name: "legacy.png",
          kind: "image",
          size: 1024,
          updatedAt: null,
          metadata: { mimetype: "image/png", size: 1024 },
          signedUrl: "https://example.test/signed/legacy.png",
          linkedToMediaAsset: false,
        },
      ],
      storageReadSucceeded: true,
      storageWarning: "Certaines références media_assets n’ont pas pu être lues.",
    });

    render(<PortfolioMediaLibrary onBackToDashboard={vi.fn()} onOpenProject={vi.fn()} />);

    expect(await screen.findByRole("img", { name: "legacy.png" })).toBeInTheDocument();
    expect(screen.getByText("legacy.png")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("media_assets");
  });

  it("confirms an upload only after its media reference is reloaded", async () => {
    const uploadedMediaId = "22222222-2222-4222-8222-222222222222";
    listMediaMock
      .mockResolvedValueOnce({
        ok: true,
        items: [],
        storageItems: [],
        storageReadSucceeded: true,
        storageWarning: null,
      })
      .mockResolvedValueOnce({
        ok: true,
        items: [
          {
            projectId: "11111111-1111-4111-8111-111111111111",
            projectName: "Projet Alpha",
            projectSlug: "alpha",
            media: {
              id: uploadedMediaId,
              object_path: "11111111-1111-4111-8111-111111111111/new.png",
              signed_url: "https://example.test/signed/new.png",
              kind: "image",
              role: "gallery",
              label: { fr: "new.png", en: "new.png" },
              alt_text: null,
              sort_order: 0,
              is_public: true,
              metadata: {
                original_name: "new.png",
                content_type: "image/png",
                file_size: 10,
              },
              created_at: null,
              updated_at: null,
            },
          },
        ],
        storageItems: [],
        storageReadSucceeded: true,
        storageWarning: null,
      });
    uploadMediaMock.mockResolvedValue({
      id: uploadedMediaId,
      object_path: "11111111-1111-4111-8111-111111111111/new.png",
    });

    render(<PortfolioMediaLibrary onBackToDashboard={vi.fn()} onOpenProject={vi.fn()} />);

    await screen.findByLabelText("Rechercher un média");
    fireEvent.change(screen.getByLabelText("Fichier depuis votre ordinateur"), {
      target: { files: [new File(["image"], "new.png", { type: "image/png" })] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Téléverser le média" }));

    expect(
      await screen.findByText("« new.png » a été téléversé et ajouté à la bibliothèque."),
    ).toBeInTheDocument();
    expect(screen.getByText("new.png")).toBeInTheDocument();
  });
});
