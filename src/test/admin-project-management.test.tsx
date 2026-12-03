import {
  fireEvent,
  render as testingLibraryRender,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getAdminProjectMock,
  createAdminProjectMock,
  listAdminProjectCategoriesMock,
  listAdminProjectsMock,
  buildStaticProjectImportPayloadMock,
  updateAdminProjectMock,
  updateAdminProjectMediaMock,
  getAdminPortfolioMediaBucketMock,
  uploadAndCreateAdminMediaMock,
} = vi.hoisted(() => ({
  getAdminProjectMock: vi.fn(),
  createAdminProjectMock: vi.fn(),
  listAdminProjectCategoriesMock: vi.fn(),
  listAdminProjectsMock: vi.fn(),
  buildStaticProjectImportPayloadMock: vi.fn(),
  updateAdminProjectMock: vi.fn(),
  updateAdminProjectMediaMock: vi.fn(),
  getAdminPortfolioMediaBucketMock: vi.fn(),
  uploadAndCreateAdminMediaMock: vi.fn(),
}));

vi.mock("@/lib/supabase/admin-project-functions", () => ({
  createAdminProject: createAdminProjectMock,
  getAdminProject: getAdminProjectMock,
  listAdminProjectCategories: listAdminProjectCategoriesMock,
  listAdminProjects: listAdminProjectsMock,
  updateAdminProject: updateAdminProjectMock,
  updateAdminProjectMedia: updateAdminProjectMediaMock,
  getAdminPortfolioMediaBucket: getAdminPortfolioMediaBucketMock,
}));

vi.mock("@/lib/static-project-import", () => ({
  buildStaticProjectImportPayload: buildStaticProjectImportPayloadMock,
}));

vi.mock("@/lib/supabase/media-upload-client", () => ({
  uploadAndCreateAdminMedia: uploadAndCreateAdminMediaMock,
}));

import { ProjectManagement } from "@/components/admin/project-management";
import { AdminLanguageProvider } from "@/components/admin/admin-language";

function render(ui: ReactElement) {
  return testingLibraryRender(<AdminLanguageProvider>{ui}</AdminLanguageProvider>);
}

const projects = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    slug: "alpha-draft",
    name: "Projet Alpha",
    display_number: null,
    status: "draft",
    sort_order: 0,
    is_featured: false,
    created_at: null,
    updated_at: null,
    categories: [],
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    slug: "beta-published",
    name: "Projet Beta",
    display_number: "02",
    status: "published",
    sort_order: 1,
    is_featured: true,
    created_at: null,
    updated_at: null,
    categories: [
      {
        id: "identity",
        label: { fr: "Identité", en: "Identity" },
      },
    ],
  },
];

describe("ProjectManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAdminPortfolioMediaBucketMock.mockResolvedValue({
      ok: false,
      code: "bucket_missing",
    });
  });

  it("searches by name or slug and filters by project status", async () => {
    listAdminProjectsMock.mockResolvedValue({ ok: true, projects });
    const onOpenProject = vi.fn();

    render(
      <ProjectManagement
        onBackToDashboard={vi.fn()}
        onBackToProjects={vi.fn()}
        onOpenProject={onOpenProject}
      />,
    );

    expect(await screen.findByText("Projet Alpha")).toBeInTheDocument();
    expect(screen.getByText("Projet Beta")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Rechercher par nom ou slug"), {
      target: { value: "beta-published" },
    });

    expect(screen.getByText("Projet Beta")).toBeInTheDocument();
    expect(screen.queryByText("Projet Alpha")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Rechercher par nom ou slug"), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText("Statut"), {
      target: { value: "published" },
    });
    expect(screen.getByText("Projet Beta")).toBeInTheDocument();
    expect(screen.queryByText("Projet Alpha")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Consulter le projet" }));
    expect(onOpenProject).toHaveBeenCalledWith("22222222-2222-4222-8222-222222222222");
  });

  it("translates the project administration UI without translating project content", async () => {
    window.localStorage.setItem("sawad-admin-language", "en");
    listAdminProjectsMock.mockResolvedValue({ ok: true, projects });

    render(
      <ProjectManagement
        onBackToDashboard={vi.fn()}
        onBackToProjects={vi.fn()}
        onOpenProject={vi.fn()}
      />,
    );

    expect(await screen.findByLabelText("Search by name or slug")).toBeInTheDocument();
    expect(screen.getByLabelText("Status")).toBeInTheDocument();
    expect(screen.getAllByText("Published").length).toBeGreaterThan(0);
    expect(screen.getByText("Projet Alpha")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "View project" }).length).toBeGreaterThan(0);
  });

  it("shows Supabase read failures instead of presenting an empty project list", async () => {
    listAdminProjectsMock.mockResolvedValue({
      ok: false,
      code: "permission_denied",
      stage: "projects",
      message: "Supabase a refusé la lecture de la table projects (permissions ou RLS).",
    });

    render(
      <ProjectManagement
        onBackToDashboard={vi.fn()}
        onBackToProjects={vi.fn()}
        onOpenProject={vi.fn()}
      />,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Supabase a refusé la lecture de la table projects (permissions ou RLS).",
    );
    expect(screen.queryByText(/0 résultat/)).not.toBeInTheDocument();
  });

  it("explains that an empty Supabase response excludes the static portfolio projects", async () => {
    listAdminProjectsMock.mockResolvedValue({ ok: true, projects: [] });

    render(
      <ProjectManagement
        onBackToDashboard={vi.fn()}
        onBackToProjects={vi.fn()}
        onOpenProject={vi.fn()}
      />,
    );

    expect(
      await screen.findByText(/Supabase n’a retourné aucun projet pour cette session/),
    ).toBeInTheDocument();
    expect(screen.getByText("0 résultats")).toBeInTheDocument();
  });

  it("imports valid static project data as drafts and reports preserved local media references", async () => {
    const staticProject = {
      slug: "static-project",
      name: "Projet statique",
      display_number: "09",
      category_label: { fr: "Identité", en: "Identity" },
      summary: { fr: "Résumé original", en: "Original summary" },
      details: {
        role: { fr: "Direction artistique", en: "Art direction" },
        missions: { fr: [], en: [] },
        tools: { fr: [], en: [] },
        static_media_references: [
          {
            kind: "image",
            source_path: "src/assets/project/cover.png",
            label: { fr: "Couverture", en: "Cover" },
            alt: { fr: "Visuel", en: "Artwork" },
          },
        ],
      },
      categoryIds: ["identity"],
      status: "draft",
      sort_order: 0,
      is_featured: false,
    };
    listAdminProjectsMock.mockResolvedValue({ ok: true, projects: [] });
    listAdminProjectCategoriesMock.mockResolvedValue({
      ok: true,
      categories: [{ id: "identity", label: { fr: "Identité", en: "Identity" } }],
    });
    buildStaticProjectImportPayloadMock.mockResolvedValue([staticProject]);
    createAdminProjectMock.mockResolvedValue({
      ok: true,
      projectId: "44444444-4444-4444-8444-444444444444",
    });

    render(
      <ProjectManagement
        onBackToDashboard={vi.fn()}
        onBackToProjects={vi.fn()}
        onOpenProject={vi.fn()}
      />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "Importer depuis le portfolio statique" }),
    );

    await waitFor(() =>
      expect(createAdminProjectMock).toHaveBeenCalledWith({ data: staticProject }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "1 projet(s) importé(s), 0 déjà présent(s) ignoré(s), 0 erreur(s). 1 référence(s) média conservée(s)",
    );
    expect(createAdminProjectMock).toHaveBeenCalledTimes(1);
  });

  it("skips static projects whose slugs are already present", async () => {
    const staticProject = {
      slug: "existing-static",
      name: "Projet statique",
      display_number: "01",
      category_label: { fr: "Identité", en: "Identity" },
      summary: { fr: "Résumé", en: "Summary" },
      details: {
        role: { fr: "Création", en: "Design" },
        missions: { fr: [], en: [] },
        tools: { fr: [], en: [] },
        static_media_references: [],
      },
      categoryIds: ["identity"],
      status: "draft",
      sort_order: 0,
      is_featured: false,
    };
    buildStaticProjectImportPayloadMock.mockResolvedValue([staticProject]);
    listAdminProjectsMock.mockResolvedValue({
      ok: true,
      projects: [
        {
          ...projects[0],
          slug: "existing-static",
        },
      ],
    });
    listAdminProjectCategoriesMock.mockResolvedValue({
      ok: true,
      categories: [{ id: "identity", label: { fr: "Identité", en: "Identity" } }],
    });

    render(
      <ProjectManagement
        onBackToDashboard={vi.fn()}
        onBackToProjects={vi.fn()}
        onOpenProject={vi.fn()}
      />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "Importer depuis le portfolio statique" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "0 projet(s) importé(s), 1 déjà présent(s) ignoré(s), 0 erreur(s).",
    );
    expect(createAdminProjectMock).not.toHaveBeenCalled();
  });

  it("stops before writing if a static project's category is not active in Supabase", async () => {
    buildStaticProjectImportPayloadMock.mockResolvedValue([
      {
        slug: "needs-category",
        name: "Projet statique",
        display_number: "01",
        category_label: { fr: "Identité", en: "Identity" },
        summary: { fr: "Résumé", en: "Summary" },
        details: {
          role: { fr: "Création", en: "Design" },
          missions: { fr: [], en: [] },
          tools: { fr: [], en: [] },
          static_media_references: [],
        },
        categoryIds: ["identity"],
        status: "draft",
        sort_order: 0,
        is_featured: false,
      },
    ]);
    listAdminProjectsMock.mockResolvedValue({ ok: true, projects: [] });
    listAdminProjectCategoriesMock.mockResolvedValue({ ok: true, categories: [] });

    render(
      <ProjectManagement
        onBackToDashboard={vi.fn()}
        onBackToProjects={vi.fn()}
        onOpenProject={vi.fn()}
      />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "Importer depuis le portfolio statique" }),
    );

    expect(
      await screen.findByText(/Import annulé avant toute écriture : catégories actives absentes/),
    ).toBeInTheDocument();
    expect(createAdminProjectMock).not.toHaveBeenCalled();
  });

  it("shows detail JSON generically and does not create media URLs", async () => {
    getAdminProjectMock.mockResolvedValue({
      ok: true,
      project: {
        ...projects[1],
        category_label: { fr: "Identité", en: "Identity" },
        summary: { fr: "Résumé français", en: "English summary" },
        details: { role: { fr: "Création", en: "Design" } },
        published_at: null,
        media: [
          {
            id: "33333333-3333-4333-8333-333333333333",
            object_path: "22222222-2222-4222-8222-222222222222/cover.png",
            kind: "image",
            role: "cover",
            label: { fr: "Couverture", en: "Cover" },
            alt_text: null,
            sort_order: 0,
            is_public: true,
            metadata: { width: 1200, height: 800 },
            created_at: null,
            updated_at: null,
          },
        ],
      },
    });

    const { container } = render(
      <ProjectManagement
        onBackToDashboard={vi.fn()}
        onBackToProjects={vi.fn()}
        onOpenProject={vi.fn()}
        projectId="22222222-2222-4222-8222-222222222222"
      />,
    );

    expect(await screen.findByText("Résumé français")).toBeInTheDocument();
    expect(screen.getByText("English summary")).toBeInTheDocument();
    expect(screen.getByText("1200")).toBeInTheDocument();
    expect(container.querySelector("a")).toBeNull();
  });

  it("updates existing media metadata without inventing a file URL", async () => {
    getAdminProjectMock.mockResolvedValue({
      ok: true,
      project: {
        ...projects[1],
        category_label: { fr: "Identité", en: "Identity" },
        summary: { fr: "Résumé français", en: "English summary" },
        details: { role: { fr: "Création", en: "Design" } },
        published_at: null,
        media: [
          {
            id: "33333333-3333-4333-8333-333333333333",
            object_path: "22222222-2222-4222-8222-222222222222/cover.png",
            kind: "image",
            role: "cover",
            label: { fr: "Couverture", en: "Cover" },
            alt_text: { fr: "Visuel", en: "Artwork" },
            sort_order: 0,
            is_public: true,
            metadata: { original_name: "cover.png", content_type: "image/png", file_size: 1000 },
            created_at: null,
            updated_at: null,
          },
        ],
      },
    });
    updateAdminProjectMediaMock.mockResolvedValue({ ok: true });

    render(
      <ProjectManagement
        onBackToDashboard={vi.fn()}
        onBackToProjects={vi.fn()}
        onOpenProject={vi.fn()}
        projectId="22222222-2222-4222-8222-222222222222"
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Modifier les métadonnées" }));
    fireEvent.change(screen.getByLabelText("Libellé — français"), {
      target: { value: "Nouvelle couverture" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer les métadonnées" }));

    expect(await screen.findByRole("button", { name: "Modifier les métadonnées" })).toBeVisible();
    expect(updateAdminProjectMediaMock).toHaveBeenCalledWith({
      data: {
        projectId: "22222222-2222-4222-8222-222222222222",
        mediaId: "33333333-3333-4333-8333-333333333333",
        label: { fr: "Nouvelle couverture", en: "Cover" },
        alt_text: { fr: "Visuel", en: "Artwork" },
        sort_order: 0,
        is_public: true,
      },
    });
  });

  it("creates a project with validated bilingual details and real categories", async () => {
    listAdminProjectsMock.mockResolvedValue({ ok: true, projects });
    listAdminProjectCategoriesMock.mockResolvedValue({
      ok: true,
      categories: [{ id: "identity", label: { fr: "Identité", en: "Identity" } }],
    });
    createAdminProjectMock.mockResolvedValue({
      ok: true,
      projectId: "44444444-4444-4444-8444-444444444444",
    });
    const onOpenProject = vi.fn();

    render(
      <ProjectManagement
        onBackToDashboard={vi.fn()}
        onBackToProjects={vi.fn()}
        onOpenProject={onOpenProject}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "+ Nouveau projet" }));
    fireEvent.change(screen.getByLabelText("Nom du projet *"), {
      target: { value: "Projet Gamma" },
    });
    fireEvent.change(screen.getByLabelText("Slug *"), { target: { value: "projet-gamma" } });
    fireEvent.change(screen.getByLabelText("Résumé en français *"), {
      target: { value: "Résumé français" },
    });
    fireEvent.change(screen.getByLabelText("Résumé en anglais *"), {
      target: { value: "English summary" },
    });

    const roleGroup = screen.getByRole("group", { name: "Rôle dans le projet *" });
    fireEvent.change(within(roleGroup).getByLabelText("Français"), {
      target: { value: "Direction artistique" },
    });
    fireEvent.change(within(roleGroup).getByLabelText("English"), {
      target: { value: "Art direction" },
    });
    fireEvent.click(await screen.findByLabelText("identity"));
    fireEvent.click(screen.getByRole("button", { name: "Créer le projet" }));

    await waitFor(() => expect(createAdminProjectMock).toHaveBeenCalled());
    expect(createAdminProjectMock).toHaveBeenCalledWith({
      data: {
        name: "Projet Gamma",
        slug: "projet-gamma",
        display_number: null,
        summary: { fr: "Résumé français", en: "English summary" },
        details: {
          role: { fr: "Direction artistique", en: "Art direction" },
          missions: { fr: [], en: [] },
          tools: { fr: [], en: [] },
        },
        categoryIds: ["identity"],
        status: "draft",
        sort_order: 2,
        is_featured: false,
      },
    });
    expect(onOpenProject).toHaveBeenCalledWith("44444444-4444-4444-8444-444444444444");
  });

  it("uploads selected files after creating a project", async () => {
    listAdminProjectsMock.mockResolvedValue({ ok: true, projects: [] });
    listAdminProjectCategoriesMock.mockResolvedValue({
      ok: true,
      categories: [{ id: "identity", label: { fr: "Identité", en: "Identity" } }],
    });
    getAdminPortfolioMediaBucketMock.mockResolvedValue({
      ok: true,
      fileSizeLimit: 10_000_000,
      allowedMimeTypes: ["image/png"],
    });
    createAdminProjectMock.mockResolvedValue({
      ok: true,
      projectId: "55555555-5555-4555-8555-555555555555",
    });
    uploadAndCreateAdminMediaMock.mockResolvedValue({});
    const onOpenProject = vi.fn();

    render(
      <ProjectManagement
        onBackToDashboard={vi.fn()}
        onBackToProjects={vi.fn()}
        onOpenProject={onOpenProject}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "+ Nouveau projet" }));
    fireEvent.change(screen.getByLabelText("Nom du projet *"), {
      target: { value: "Projet Delta" },
    });
    fireEvent.change(screen.getByLabelText("Slug *"), { target: { value: "projet-delta" } });
    fireEvent.change(screen.getByLabelText("Résumé en français *"), {
      target: { value: "Résumé français" },
    });
    fireEvent.change(screen.getByLabelText("Résumé en anglais *"), {
      target: { value: "English summary" },
    });

    const roleGroup = screen.getByRole("group", { name: "Rôle dans le projet *" });
    fireEvent.change(within(roleGroup).getByLabelText("Français"), {
      target: { value: "Direction artistique" },
    });
    fireEvent.change(within(roleGroup).getByLabelText("English"), {
      target: { value: "Art direction" },
    });
    fireEvent.click(await screen.findByLabelText("identity"));

    const image = new File(["image-content"], "cover.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("Fichiers médias à ajouter"), {
      target: { files: [image] },
    });
    expect(await screen.findByText(/cover\.png · image\/png/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Créer le projet" }));

    await waitFor(() => expect(uploadAndCreateAdminMediaMock).toHaveBeenCalled());
    expect(uploadAndCreateAdminMediaMock).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: "55555555-5555-4555-8555-555555555555",
        file: image,
        role: "cover",
      }),
    );
    expect(onOpenProject).toHaveBeenCalledWith("55555555-5555-4555-8555-555555555555");
  });

  it("requires a public display number before publishing a project", async () => {
    listAdminProjectsMock.mockResolvedValue({ ok: true, projects });
    listAdminProjectCategoriesMock.mockResolvedValue({
      ok: true,
      categories: [{ id: "identity", label: { fr: "Identité", en: "Identity" } }],
    });

    render(
      <ProjectManagement
        onBackToDashboard={vi.fn()}
        onBackToProjects={vi.fn()}
        onOpenProject={vi.fn()}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "+ Nouveau projet" }));
    await screen.findByLabelText("identity");
    const statusControls = await screen.findAllByLabelText("Statut");
    const createStatus = statusControls[0];
    if (!createStatus) throw new Error("Create form status control was not rendered.");
    fireEvent.change(createStatus, { target: { value: "published" } });

    expect(screen.getByLabelText(/Numéro d'affichage/)).toBeRequired();
  });

  it("saves category changes and publication status through the protected update action", async () => {
    const projectId = "11111111-1111-4111-8111-111111111111";
    getAdminProjectMock.mockResolvedValue({
      ok: true,
      project: {
        ...projects[0],
        category_label: { fr: "Identité", en: "Identity" },
        summary: { fr: "Résumé français", en: "English summary" },
        details: {
          role: { fr: "Direction artistique", en: "Art direction" },
          missions: { fr: ["Conception"], en: ["Design"] },
          tools: { fr: ["Figma"], en: ["Figma"] },
        },
        categories: [{ id: "identity", label: { fr: "Identité", en: "Identity" } }],
        published_at: null,
        media: [],
      },
    });
    listAdminProjectCategoriesMock.mockResolvedValue({
      ok: true,
      categories: [
        { id: "identity", label: { fr: "Identité", en: "Identity" } },
        { id: "ui-ux", label: { fr: "UI/UX", en: "UI/UX" } },
      ],
    });
    updateAdminProjectMock.mockResolvedValue({ ok: true });

    render(
      <ProjectManagement
        onBackToDashboard={vi.fn()}
        onBackToProjects={vi.fn()}
        onOpenProject={vi.fn()}
        projectId={projectId}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Modifier le projet" }));
    fireEvent.click(await screen.findByLabelText("ui-ux"));
    fireEvent.change(screen.getByLabelText("Statut"), { target: { value: "published" } });
    fireEvent.change(screen.getByLabelText(/Numéro d'affichage/), { target: { value: "07" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer les modifications" }));

    await waitFor(() => expect(updateAdminProjectMock).toHaveBeenCalled());
    expect(updateAdminProjectMock).toHaveBeenCalledWith({
      data: {
        projectId,
        name: "Projet Alpha",
        slug: "alpha-draft",
        display_number: "07",
        summary: { fr: "Résumé français", en: "English summary" },
        details: {
          role: { fr: "Direction artistique", en: "Art direction" },
          missions: { fr: ["Conception"], en: ["Design"] },
          tools: { fr: ["Figma"], en: ["Figma"] },
        },
        categoryIds: ["identity", "ui-ux"],
        status: "published",
        sort_order: 0,
        is_featured: false,
      },
    });
  });
});
