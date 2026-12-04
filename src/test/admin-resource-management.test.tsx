import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getResourcesMock, createResourceMock, updateResourceMock, deleteResourceMock } = vi.hoisted(
  () => ({
    getResourcesMock: vi.fn(),
    createResourceMock: vi.fn(),
    updateResourceMock: vi.fn(),
    deleteResourceMock: vi.fn(),
  }),
);

vi.mock("@/lib/supabase/portfolio-admin-resources", () => ({
  getAdminPortfolioResources: getResourcesMock,
  createAdminPortfolioResource: createResourceMock,
  updateAdminPortfolioResource: updateResourceMock,
  deleteAdminPortfolioResource: deleteResourceMock,
}));

vi.mock("@/lib/supabase/admin-project-functions", () => ({
  getAdminPortfolioMediaBucket: vi.fn(),
}));

vi.mock("@/lib/supabase/media-upload-client", () => ({
  removePortfolioObject: vi.fn(),
  uploadPortfolioObject: vi.fn(),
}));

import { AdminLanguageProvider } from "@/components/admin/admin-language";
import { PortfolioResourceManagement } from "@/components/admin/portfolio-resource-management";

const resources = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    resource_type: "course" as const,
    title: { fr: "Cours Alpha", en: "Course Alpha" },
    description: null,
    module: "Design",
    topic: "Identité",
    competency: "Illustrator",
    external_url: null,
    object_path: "portfolio-resources/11111111-1111-4111-8111-111111111111-support.pdf",
    issuer: null,
    obtained_at: null,
    verification_url: null,
    is_published: true,
    created_at: "2026-03-15T12:00:00.000Z",
    updated_at: "2026-03-15T12:00:00.000Z",
    signed_url: "https://example.com/course.pdf",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    resource_type: "resource" as const,
    title: { fr: "Guide Beta", en: "Guide Beta EN" },
    description: null,
    module: "Web",
    topic: "Accessibilité",
    competency: "HTML",
    external_url: "https://example.com/guide",
    object_path: null,
    issuer: null,
    obtained_at: null,
    verification_url: null,
    is_published: false,
    created_at: "2026-02-01T12:00:00.000Z",
    updated_at: "2026-02-01T12:00:00.000Z",
    signed_url: null,
  },
];

describe("PortfolioResourceManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getResourcesMock.mockResolvedValue({ ok: true, resources });
  });

  it("searches and filters the resource table by module, topic, and competency", async () => {
    render(
      <AdminLanguageProvider>
        <PortfolioResourceManagement mode="learning" />
      </AdminLanguageProvider>,
    );

    const table = await screen.findByRole("table");
    expect(within(table).getByText("Cours Alpha")).toBeInTheDocument();
    expect(within(table).getByText("Guide Beta")).toBeInTheDocument();
    expect(within(table).getByText("PDF")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Rechercher une ressource"), {
      target: { value: "cours alpha" },
    });
    fireEvent.change(screen.getByLabelText("Filtrer par module"), {
      target: { value: "Design" },
    });
    fireEvent.change(screen.getByLabelText("Filtrer par thématique"), {
      target: { value: "Identité" },
    });
    fireEvent.change(screen.getByLabelText("Filtrer par compétence"), {
      target: { value: "Illustrator" },
    });

    await waitFor(() => {
      expect(within(table).getByText("Cours Alpha")).toBeInTheDocument();
      expect(within(table).queryByText("Guide Beta")).not.toBeInTheDocument();
    });
    expect(within(table).getByRole("link", { name: "Ouvrir le fichier" })).toHaveAttribute(
      "href",
      "https://example.com/course.pdf",
    );
    expect(within(table).getByRole("button", { name: "Modifier" })).toBeInTheDocument();
    expect(within(table).getByRole("button", { name: "Supprimer" })).toBeInTheDocument();
  });
});
