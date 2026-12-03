import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createAdminProject,
  deleteAdminProject,
  getAdminProject,
  getAdminPortfolioMediaBucket,
  listAdminProjectCategories,
  listAdminProjects,
  updateAdminProject,
  type AdminProjectCategory,
  type AdminProjectDetailsInput,
  type AdminProjectDetail,
  type AdminProjectListItem,
  type AdminMediaBucketResult,
} from "@/lib/supabase/admin-project-functions";
import { isStaticPortfolioMediaReferenceList } from "@/lib/static-media-references";
import { ProjectMediaManager } from "@/components/admin/project-media-manager";
import { PortfolioMediaLibrary } from "@/components/admin/portfolio-media-library";
import { useAdminLanguage } from "@/components/admin/admin-language";
import {
  formatFileSize,
  getPortfolioMediaKind,
  validatePortfolioMediaFile,
} from "@/lib/supabase/media-storage";
import { uploadAndCreateAdminMedia } from "@/lib/supabase/media-upload-client";
import type { Language, LocalizedText } from "@/lib/portfolio";

type Props = {
  mode?: "projects" | "media";
  projectId?: string;
  onOpenProject: (projectId: string) => void;
  onBackToProjects: () => void;
  onBackToDashboard: () => void;
};

type ProjectListState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; projects: AdminProjectListItem[] };

type ProjectDetailState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "not_found" }
  | { status: "ready"; project: AdminProjectDetail };

type StatusFilter = "all" | "draft" | "published";

type ImportNotice =
  | { status: "success" | "partial"; message: string; errors: string[] }
  | { status: "error"; message: string };

export function ProjectManagement({
  mode = "projects",
  projectId,
  onOpenProject,
  onBackToProjects,
  onBackToDashboard,
}: Props) {
  return projectId ? (
    <ProjectDetailView
      key={`${mode}-${projectId}`}
      mode={mode}
      projectId={projectId}
      onBackToProjects={onBackToProjects}
      onBackToDashboard={onBackToDashboard}
    />
  ) : mode === "media" ? (
    <PortfolioMediaLibrary onBackToDashboard={onBackToDashboard} onOpenProject={onOpenProject} />
  ) : (
    <ProjectListView
      mode="projects"
      onOpenProject={onOpenProject}
      onBackToDashboard={onBackToDashboard}
    />
  );
}

function ProjectListView({
  mode,
  onOpenProject,
  onBackToDashboard,
}: Pick<Props, "mode" | "onOpenProject" | "onBackToDashboard">) {
  const { t } = useAdminLanguage();
  const [state, setState] = useState<ProjectListState>({ status: "loading" });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [reloadKey, setReloadKey] = useState(0);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [importingStaticProjects, setImportingStaticProjects] = useState(false);
  const [importNotice, setImportNotice] = useState<ImportNotice | null>(null);

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });

    void listAdminProjects()
      .then((result) => {
        if (!active) {
          return;
        }
        setState(
          result.ok
            ? { status: "ready", projects: result.projects }
            : { status: "error", message: result.message },
        );
      })
      .catch(() => {
        if (active) {
          setState({
            status: "error",
            message: "La requête Admin a échoué avant de recevoir une réponse de Supabase.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  const filteredProjects = useMemo(() => {
    if (state.status !== "ready") {
      return [];
    }

    const query = search.trim().toLocaleLowerCase();
    return state.projects.filter((project) => {
      const matchesStatus = statusFilter === "all" || project.status === statusFilter;
      const matchesQuery =
        query.length === 0 ||
        project.name.toLocaleLowerCase().includes(query) ||
        project.slug.toLocaleLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }, [search, state, statusFilter]);

  async function handleImportStaticProjects() {
    setImportNotice(null);
    setImportingStaticProjects(true);

    try {
      const { buildStaticProjectImportPayload } = await import("@/lib/static-project-import");
      const importProjects = await buildStaticProjectImportPayload();
      const [projectResult, categoryResult] = await Promise.all([
        listAdminProjects(),
        listAdminProjectCategories(),
      ]);

      if (!projectResult.ok) {
        setImportNotice({
          status: "error",
          message: `Import annulé : ${projectResult.message}`,
        });
        return;
      }

      if (!categoryResult.ok) {
        setImportNotice({
          status: "error",
          message: "Import annulé : impossible de vérifier les catégories actives dans Supabase.",
        });
        return;
      }

      const activeCategoryIds = new Set(categoryResult.categories.map((category) => category.id));
      const missingCategoryIds = [
        ...new Set(importProjects.flatMap((project) => project.categoryIds)),
      ].filter((categoryId) => !activeCategoryIds.has(categoryId));

      if (missingCategoryIds.length > 0) {
        setImportNotice({
          status: "error",
          message: `Import annulé avant toute écriture : catégories actives absentes — ${missingCategoryIds.join(", ")}.`,
        });
        return;
      }

      const existingSlugs = new Set(projectResult.projects.map((project) => project.slug));
      const errors: string[] = [];
      let imported = 0;
      let skipped = 0;
      let importedMediaReferences = 0;

      for (const project of importProjects) {
        if (existingSlugs.has(project.slug)) {
          skipped += 1;
          continue;
        }

        const result = await createAdminProject({ data: project });
        if (!result.ok) {
          errors.push(`${project.slug} (${result.code})`);
          continue;
        }

        existingSlugs.add(project.slug);
        imported += 1;
        importedMediaReferences += project.details.static_media_references.length;
      }

      setImportNotice({
        status: errors.length > 0 ? "partial" : "success",
        message: `Import terminé : ${imported} projet(s) importé(s), ${skipped} déjà présent(s) ignoré(s), ${errors.length} erreur(s). ${importedMediaReferences} référence(s) média conservée(s) dans les détails; aucun fichier n’a été envoyé dans Supabase Storage.`,
        errors,
      });

      if (imported > 0) {
        setReloadKey((key) => key + 1);
      }
    } catch (error) {
      setImportNotice({
        status: "error",
        message:
          error instanceof Error
            ? `Import annulé : ${error.message}`
            : "Import annulé : impossible de préparer les projets statiques.",
      });
    } finally {
      setImportingStaticProjects(false);
    }
  }

  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <button
            className="text-sm text-[#E8E8E8] underline underline-offset-4 hover:text-[#FFFFFF]"
            onClick={onBackToDashboard}
            type="button"
          >
            ← {t("Tableau de bord")}
          </button>
          <p className="mt-6 text-xs uppercase tracking-[0.16em] text-[#E8E8E8]">
            {t("Gestion de contenu")}
          </p>
          <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">
            {t(mode === "media" ? "Médias" : "Projets")}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#E8E8E8]">
            {mode === "media"
              ? t("Choisissez un projet pour gérer ses images, vidéos, documents et métadonnées.")
              : t("Consultation et gestion des projets enregistrés dans Supabase.")}
          </p>
        </div>
        {mode === "projects" && (
          <div className="flex flex-wrap gap-3">
            <Button
              className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
              disabled={state.status !== "ready" || importingStaticProjects}
              onClick={() => void handleImportStaticProjects()}
              type="button"
              variant="plain"
            >
              {importingStaticProjects
                ? t("Import des projets…")
                : t("Importer depuis le portfolio statique")}
            </Button>
            <Button
              className="border border-[#FFFFFF] text-[#FFFFFF] hover:bg-[#172A46]"
              onClick={() => setShowCreateForm((visible) => !visible)}
              type="button"
              variant="plain"
            >
              {showCreateForm ? t("Fermer") : `+ ${t("Nouveau projet")}`}
            </Button>
          </div>
        )}
        {state.status === "ready" && (
          <p className="text-sm text-[#E8E8E8]" aria-live="polite">
            {filteredProjects.length} {t(filteredProjects.length === 1 ? "résultat" : "résultats")}
          </p>
        )}
      </div>

      {showCreateForm && mode === "projects" && (
        <CreateProjectForm
          onCancel={() => setShowCreateForm(false)}
          nextSortOrder={
            state.status === "ready"
              ? Math.max(-1, ...state.projects.map((project) => project.sort_order)) + 1
              : 0
          }
          onCreated={(projectId) => {
            setShowCreateForm(false);
            setReloadKey((key) => key + 1);
            onOpenProject(projectId);
          }}
        />
      )}
      {importNotice && (
        <div
          className="mt-6 border border-[#6B6B6B] p-4 text-sm"
          role={
            importNotice.status === "error" || importNotice.status === "partial"
              ? "alert"
              : "status"
          }
        >
          <p>{t(importNotice.message)}</p>
          {importNotice.status !== "error" && importNotice.errors.length > 0 && (
            <ul className="mt-3 list-disc pl-5">
              {importNotice.errors.map((error) => (
                <li key={error}>{t(error)}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="mt-8 grid gap-4 border border-[#6B6B6B] p-4 sm:grid-cols-[minmax(0,1fr)_14rem] sm:p-5">
        <label className="block text-sm">
          <span className="mb-2 block">{t("Rechercher par nom ou slug")}</span>
          <Input
            autoComplete="off"
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder={t("Nom du projet ou mon-projet")}
            type="search"
            value={search}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-2 block">{t("Statut")}</span>
          <select
            className="h-9 w-full border border-[#6B6B6B] bg-[#000000] px-3 text-sm text-[#FFFFFF] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E8E8E8]"
            onChange={(event) => {
              const value = event.currentTarget.value;
              setStatusFilter(value === "draft" || value === "published" ? value : "all");
            }}
            value={statusFilter}
          >
            <option value="all">{t("Tous")}</option>
            <option value="draft">{t("Brouillons")}</option>
            <option value="published">{t("Publiés")}</option>
          </select>
        </label>
      </div>

      <div className="mt-6">
        {state.status === "loading" && (
          <p className="border border-[#6B6B6B] p-5 text-sm" role="status">
            {t("Chargement des projets…")}
          </p>
        )}

        {state.status === "error" && (
          <div className="border border-[#6B6B6B] p-5" role="alert">
            <p className="text-sm">{t(state.message)}</p>
            <Button
              className="mt-4 border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
              onClick={() => setReloadKey((key) => key + 1)}
              type="button"
              variant="plain"
            >
              {t("Réessayer")}
            </Button>
          </div>
        )}

        {state.status === "ready" && state.projects.length === 0 && (
          <p className="border border-[#6B6B6B] p-5 text-sm">
            {t("Supabase n’a retourné aucun projet pour cette session.")}
          </p>
        )}

        {state.status === "ready" && state.projects.length > 0 && filteredProjects.length === 0 && (
          <p className="border border-[#6B6B6B] p-5 text-sm">
            {t("Aucun projet ne correspond à ces critères.")}
          </p>
        )}

        {state.status === "ready" && filteredProjects.length > 0 && (
          <ul className="grid gap-4">
            {filteredProjects.map((project) => (
              <li key={project.id}>
                <ProjectListCard
                  project={project}
                  onOpen={() => onOpenProject(project.id)}
                  actionLabel={t(mode === "media" ? "Gérer les médias" : "Consulter le projet")}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function ProjectListCard({
  project,
  onOpen,
  actionLabel,
}: {
  project: AdminProjectListItem;
  onOpen: () => void;
  actionLabel: string;
}) {
  const { t } = useAdminLanguage();
  const updatedAt = project.updated_at ?? project.created_at;

  return (
    <article className="border border-[#6B6B6B] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="break-words text-xl font-medium">{project.name}</h2>
          <p className="mt-1 break-all font-mono text-xs text-[#E8E8E8]">{project.slug}</p>
        </div>
        <Badge className="border-[#6B6B6B] bg-transparent text-[#FFFFFF]" variant="outline">
          {t(project.status === "published" ? "Publié" : "Brouillon")}
        </Badge>
      </div>

      <dl className="mt-5 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {project.display_number !== null && (
          <div>
            <dt className="text-xs uppercase tracking-wide text-[#E8E8E8]">{t("Numéro")}</dt>
            <dd className="mt-1">{project.display_number}</dd>
          </div>
        )}
        <div>
          <dt className="text-xs uppercase tracking-wide text-[#E8E8E8]">{t("Mise en avant")}</dt>
          <dd className="mt-1">{t(project.is_featured ? "Oui" : "Non")}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-[#E8E8E8]">
            {t("Créé / mis à jour")}
          </dt>
          <dd className="mt-1">{formatDate(updatedAt)}</dd>
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <dt className="text-xs uppercase tracking-wide text-[#E8E8E8]">
            {t("Catégories associées")}
          </dt>
          <dd className="mt-2">
            <CategoryList categories={project.categories} />
          </dd>
        </div>
      </dl>

      <Button
        className="mt-5 border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
        onClick={onOpen}
        type="button"
        variant="plain"
      >
        {actionLabel}
      </Button>
    </article>
  );
}

function ProjectDetailView({
  mode = "projects",
  projectId,
  onBackToProjects,
  onBackToDashboard,
}: Pick<Props, "mode" | "projectId" | "onBackToProjects" | "onBackToDashboard"> & {
  projectId: string;
}) {
  const { t } = useAdminLanguage();
  const [state, setState] = useState<ProjectDetailState>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionNotice, setActionNotice] = useState("");

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });

    void getAdminProject({ data: { projectId } })
      .then((result) => {
        if (!active) {
          return;
        }
        if (result.ok) {
          setState({ status: "ready", project: result.project });
        } else if (result.code === "not_found") {
          setState({ status: "not_found" });
        } else {
          setState({ status: "error" });
        }
      })
      .catch(() => {
        if (active) {
          setState({ status: "error" });
        }
      });

    return () => {
      active = false;
    };
  }, [projectId, reloadKey]);

  async function handleDelete() {
    const confirmed = window.confirm(
      t("Voulez-vous vraiment supprimer ce projet ? Cette action est irréversible."),
    );

    if (!confirmed) {
      return;
    }

    setActionError("");
    setActionNotice("");
    setIsDeleting(true);

    try {
      const result = await deleteAdminProject({ data: { projectId } });

      if (!result.ok) {
        setActionError(
          result.code === "not_found"
            ? "Ce projet n'existe plus."
            : result.code === "has_media"
              ? "Ce projet possède des médias associés. La suppression est bloquée pour les préserver."
              : result.code === "invalid_input"
                ? "L’identifiant du projet est invalide."
                : "La suppression a échoué. Vérifiez votre accès ou la connexion à Supabase.",
        );
        return;
      }

      onBackToProjects();
    } catch {
      setActionError("Une erreur est survenue pendant la suppression.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          className="text-sm text-[#E8E8E8] underline underline-offset-4 hover:text-[#FFFFFF]"
          onClick={onBackToDashboard}
          type="button"
        >
          ← {t("Tableau de bord")}
        </button>
        <Button
          className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
          onClick={onBackToProjects}
          type="button"
          variant="plain"
        >
          {t(mode === "media" ? "← Retour aux médias" : "← Retour aux projets")}
        </Button>
      </div>

      {state.status === "loading" && (
        <p className="mt-8 border border-[#6B6B6B] p-5 text-sm" role="status">
          {t("Chargement du projet…")}
        </p>
      )}

      {state.status === "error" && (
        <p className="mt-8 border border-[#6B6B6B] p-5 text-sm" role="alert">
          {t("Les informations du projet n’ont pas pu être chargées.")}
        </p>
      )}

      {state.status === "not_found" && (
        <p className="mt-8 border border-[#6B6B6B] p-5 text-sm" role="alert">
          {t("Ce projet est introuvable ou n’est pas accessible.")}
        </p>
      )}

      {actionError && (
        <p className="mt-6 border border-red-500 p-4 text-sm text-red-400" role="alert">
          {t(actionError)}
        </p>
      )}
      {actionNotice && (
        <p className="mt-6 border border-[#6B6B6B] p-4 text-sm" role="status">
          {t(actionNotice)}
        </p>
      )}

      {state.status === "ready" &&
        (isEditing ? (
          <EditProjectForm
            project={state.project}
            onCancel={() => setIsEditing(false)}
            onUpdated={() => {
              setIsEditing(false);
              setActionNotice("Les modifications du projet ont été enregistrées.");
              setReloadKey((key) => key + 1);
            }}
            onMediaUpdated={(message) => {
              setActionNotice(message);
              setReloadKey((key) => key + 1);
            }}
          />
        ) : (
          <ProjectDetails
            project={state.project}
            mediaOnly={mode === "media"}
            onEdit={() => {
              setActionError("");
              setActionNotice("");
              setIsEditing(true);
            }}
            onDelete={handleDelete}
            deleting={isDeleting}
            onMediaUpdated={(message) => {
              setActionNotice(message);
              setReloadKey((key) => key + 1);
            }}
          />
        ))}
    </section>
  );
}

function ProjectDetails({
  project,
  mediaOnly,
  onEdit,
  onDelete,
  deleting,
  onMediaUpdated,
}: {
  project: AdminProjectDetail;
  mediaOnly: boolean;
  onEdit: () => void;
  onDelete: () => void;
  deleting: boolean;
  onMediaUpdated: (message: string) => void;
}) {
  const { t } = useAdminLanguage();
  return (
    <article className="mt-8">
      {mediaOnly ? (
        <p className="text-xs uppercase tracking-[0.16em] text-[#E8E8E8]">
          {t("Médias du projet")}
        </p>
      ) : (
        <div className="mb-6 flex flex-wrap gap-3">
          <Button
            className="border border-[#FFFFFF] text-[#FFFFFF] hover:bg-[#172A46]"
            onClick={onEdit}
            type="button"
            variant="plain"
          >
            {t("Modifier le projet")}
          </Button>

          <Button
            className="border border-red-500 text-red-400 hover:bg-red-950"
            onClick={onDelete}
            type="button"
            variant="plain"
            disabled={deleting}
          >
            {t(deleting ? "Suppression…" : "Supprimer le projet")}
          </Button>
        </div>
      )}
      {!mediaOnly && (
        <p className="text-xs uppercase tracking-[0.16em] text-[#E8E8E8]">
          {t("Détail du projet")}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="break-words text-3xl font-semibold sm:text-4xl">{project.name}</h1>
          <p className="mt-2 break-all font-mono text-sm text-[#E8E8E8]">{project.slug}</p>
        </div>
        <Badge className="border-[#6B6B6B] bg-transparent text-[#FFFFFF]" variant="outline">
          {t(project.status === "published" ? "Publié" : "Brouillon")}
        </Badge>
      </div>

      {!mediaOnly && (
        <dl className="mt-6 grid gap-5 border border-[#6B6B6B] p-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <DetailField label="ID" value={project.id} />
          <DetailField label="Numéro d’affichage" value={project.display_number} />
          <DetailField label="Ordre" value={String(project.sort_order)} />
          <DetailField label="Mis en avant" value={t(project.is_featured ? "Oui" : "Non")} />
          <DetailField label="Créé le" value={formatDate(project.created_at)} />
          <DetailField label="Mis à jour le" value={formatDate(project.updated_at)} />
          <DetailField label="Publié le" value={formatDate(project.published_at)} />
        </dl>
      )}

      {!mediaOnly && (
        <>
          <DataSection title="Libellé de catégorie du projet">
            <JsonValue value={project.category_label} />
          </DataSection>
          <DataSection title="Résumé">
            <JsonValue value={project.summary} />
          </DataSection>
          <DataSection title="Détails">
            {isStaticPortfolioMediaReferenceList(project.details["static_media_references"]) && (
              <p className="mb-4 text-sm text-[#E8E8E8]">
                {t(
                  "Les références média locales sont conservées dans les détails. Les fichiers ne sont pas hébergés dans Supabase Storage.",
                )}
              </p>
            )}
            <StructuredProjectDetails details={project.details} />
          </DataSection>
          <DataSection title="Catégories associées">
            <CategoryList categories={project.categories} />
          </DataSection>
        </>
      )}
      <DataSection title={`Médias du projet (${project.media.length})`}>
        <ProjectMediaManager project={project} onChanged={onMediaUpdated} />
      </DataSection>
    </article>
  );
}

function DetailField({ label, value }: { label: string; value: string | null }) {
  const { t } = useAdminLanguage();
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-[#E8E8E8]">{t(label)}</dt>
      <dd className="mt-1 break-words">{value ?? "—"}</dd>
    </div>
  );
}

function DataSection({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useAdminLanguage();
  return (
    <section className="mt-6 border border-[#E8E8E8] bg-[#FFFFFF] p-5 sm:p-6">
      <h2 className="text-lg font-medium">{t(title)}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function CategoryList({ categories }: { categories: AdminProjectListItem["categories"] }) {
  const { t } = useAdminLanguage();
  if (categories.length === 0) {
    return <span className="text-sm text-[#E8E8E8]">{t("Aucune catégorie")}</span>;
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {categories.map((category) => (
        <li className="border border-[#E8E8E8] bg-[#FFFFFF] p-4" key={category.id}>
          <p className="text-xs uppercase tracking-wide text-[#6B6B6B]">{category.id}</p>
          {category.label === null ? (
            <p className="mt-2 text-sm text-[#6B6B6B]">{t("Libellé non accessible.")}</p>
          ) : (
            <div className="mt-2">
              <JsonValue value={category.label} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function StructuredProjectDetails({ details }: { details: AdminProjectDetail["details"] }) {
  const { t } = useAdminLanguage();
  const textFields = [
    ["Résumé narratif", "detailIntro"],
    ["Contexte", "context"],
    ["Objectif", "objective"],
    ["Problématique", "problem"],
    ["Collaboration", "collaboration"],
    ["Résultats", "results"],
  ] as const;
  const listFields = [
    ["Approche", "approach"],
    ["Livrables", "deliverables"],
  ] as const;

  return (
    <div className="grid gap-5">
      <dl className="grid gap-4 sm:grid-cols-2">
        {textFields.map(([label, field]) => {
          const value = details[field];
          return (
            <div className="border-l-2 border-[#E8E8E8] pl-4" key={field}>
              <dt className="text-xs uppercase tracking-wide text-[#6B6B6B]">{t(label)}</dt>
              <dd className="mt-2 text-sm leading-6">
                {isLocalizedTextValue(value) ? (
                  <span>
                    <strong>FR :</strong> {value.fr || "—"}
                    <br />
                    <strong>EN :</strong> {value.en || "—"}
                  </span>
                ) : (
                  "—"
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      <div className="grid gap-4 sm:grid-cols-2">
        {listFields.map(([label, field]) => (
          <section key={field}>
            <h3 className="text-xs uppercase tracking-wide text-[#6B6B6B]">{t(label)}</h3>
            {isLocalizedStringList(details[field]) ? (
              <dl className="mt-2 grid gap-2 text-sm">
                <div>
                  <dt className="font-medium">{t("Français")}</dt>
                  <dd>{details[field].fr.join(" · ") || "—"}</dd>
                </div>
                <div>
                  <dt className="font-medium">{t("English")}</dt>
                  <dd>{details[field].en.join(" · ") || "—"}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-2 text-sm">—</p>
            )}
          </section>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {(["role", "missions", "tools"] as const).map((field) => (
          <section key={field}>
            <h3 className="text-xs uppercase tracking-wide text-[#6B6B6B]">
              {t(field === "role" ? "Rôle" : field === "missions" ? "Missions" : "Outils")}
            </h3>
            {field === "role" && isLocalizedTextValue(details[field]) ? (
              <p className="mt-2 text-sm">
                <strong>FR :</strong> {details[field].fr}
                <br />
                <strong>EN :</strong> {details[field].en}
              </p>
            ) : isLocalizedStringList(details[field]) ? (
              <dl className="mt-2 grid gap-2 text-sm">
                <div>
                  <dt className="font-medium">{t("Français")}</dt>
                  <dd>{details[field].fr.join(" · ") || "—"}</dd>
                </div>
                <div>
                  <dt className="font-medium">{t("English")}</dt>
                  <dd>{details[field].en.join(" · ") || "—"}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-2 text-sm">—</p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

function JsonValue({ value }: { value: unknown }) {
  const { t } = useAdminLanguage();
  if (value === null) {
    return <span className="text-sm text-[#E8E8E8]">null</span>;
  }

  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return <span className="break-words text-sm">{String(value)}</span>;
  }

  if (Array.isArray(value)) {
    return value.length === 0 ? (
      <span className="text-sm text-[#E8E8E8]">[]</span>
    ) : (
      <ol className="list-decimal space-y-2 pl-5">
        {value.map((item, index) => (
          <li className="break-words" key={index}>
            <JsonValue value={item} />
          </li>
        ))}
      </ol>
    );
  }

  if (typeof value === "object") {
    const entries = Object.entries(value);
    return entries.length === 0 ? (
      <span className="text-sm text-[#E8E8E8]">{`{}`}</span>
    ) : (
      <dl className="space-y-3">
        {entries.map(([key, item]) => (
          <div className="border-l border-[#6B6B6B] pl-3" key={key}>
            <dt className="font-mono text-xs text-[#E8E8E8]">{key}</dt>
            <dd className="mt-1">
              <JsonValue value={item} />
            </dd>
          </div>
        ))}
      </dl>
    );
  }

  return <span className="text-sm text-[#E8E8E8]">{t("Valeur indisponible")}</span>;
}

function formatDate(value: string | null): string {
  if (!value) {
    return "—";
  }

  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) {
    return "Date indisponible";
  }

  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(timestamp);
}

function getLocalizedStringList(value: unknown, language: Language): string[] {
  if (typeof value !== "object" || value === null || Array.isArray(value) || !(language in value)) {
    return [];
  }
  const items = (value as Record<string, unknown>)[language];
  return Array.isArray(items)
    ? items.filter((item): item is string => typeof item === "string")
    : [];
}

function isLocalizedTextValue(value: unknown): value is LocalizedText {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === 2 &&
    "fr" in value &&
    "en" in value &&
    typeof value.fr === "string" &&
    typeof value.en === "string"
  );
}

function isLocalizedStringList(value: unknown): value is Record<Language, string[]> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === 2 &&
    "fr" in value &&
    "en" in value &&
    Array.isArray(value.fr) &&
    value.fr.every((item) => typeof item === "string") &&
    Array.isArray(value.en) &&
    value.en.every((item) => typeof item === "string")
  );
}

function hasCompatibleProjectDetails(value: AdminProjectDetail["details"]): boolean {
  const allowedFields = new Set([
    "detailIntro",
    "context",
    "objective",
    "problem",
    "role",
    "collaboration",
    "approach",
    "deliverables",
    "results",
    "missions",
    "tools",
    "static_media_references",
  ]);
  if (Object.keys(value).some((key) => !allowedFields.has(key))) return false;
  if (
    value["static_media_references"] !== undefined &&
    !isStaticPortfolioMediaReferenceList(value["static_media_references"])
  ) {
    return false;
  }

  const role = value["role"];
  if (
    !isLocalizedTextValue(role) ||
    !role.fr.trim() ||
    !role.en.trim() ||
    !isLocalizedStringList(value["missions"]) ||
    !isLocalizedStringList(value["tools"])
  ) {
    return false;
  }

  const textFields = ["detailIntro", "context", "objective", "problem", "collaboration", "results"];
  return (
    textFields.every((field) => value[field] === undefined || isLocalizedTextValue(value[field])) &&
    ["approach", "deliverables"].every(
      (field) => value[field] === undefined || isLocalizedStringList(value[field]),
    )
  );
}

function getAdminProjectDetails(value: AdminProjectDetail["details"]): AdminProjectDetailsInput {
  const readText = (field: string) => ({
    fr: getLocalizedText(value[field], "fr"),
    en: getLocalizedText(value[field], "en"),
  });
  const readList = (field: string) => ({
    fr: getLocalizedStringList(value[field], "fr"),
    en: getLocalizedStringList(value[field], "en"),
  });
  const readOptionalText = (field: string): LocalizedText | undefined => {
    const text = readText(field);
    return text.fr || text.en ? text : undefined;
  };
  const readOptionalList = (field: string): Record<Language, string[]> | undefined => {
    const list = readList(field);
    return list.fr.length > 0 || list.en.length > 0 ? list : undefined;
  };
  const detailIntro = readOptionalText("detailIntro");
  const context = readOptionalText("context");
  const objective = readOptionalText("objective");
  const problem = readOptionalText("problem");
  const collaboration = readOptionalText("collaboration");
  const approach = readOptionalList("approach");
  const deliverables = readOptionalList("deliverables");
  const results = readOptionalText("results");

  return {
    role: readText("role"),
    missions: readList("missions"),
    tools: readList("tools"),
    ...(detailIntro ? { detailIntro } : {}),
    ...(context ? { context } : {}),
    ...(objective ? { objective } : {}),
    ...(problem ? { problem } : {}),
    ...(collaboration ? { collaboration } : {}),
    ...(approach ? { approach } : {}),
    ...(deliverables ? { deliverables } : {}),
    ...(results ? { results } : {}),
    ...(isStaticPortfolioMediaReferenceList(value["static_media_references"])
      ? { static_media_references: value["static_media_references"] }
      : {}),
  };
}

function LocalizedTextFields({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string;
  value: LocalizedText;
  onChange: (value: LocalizedText) => void;
  required?: boolean;
}) {
  const { t } = useAdminLanguage();
  return (
    <fieldset className="grid gap-3">
      <legend className="text-sm font-medium">{t(label)}</legend>
      <div className="grid gap-4 md:grid-cols-2">
        {(["fr", "en"] as const).map((language) => (
          <label className="grid gap-2 text-sm" key={language}>
            {t(language === "fr" ? "Français" : "English")}
            <textarea
              className="min-h-20 border border-[#6B6B6B] bg-transparent p-3"
              onChange={(event) => onChange({ ...value, [language]: event.currentTarget.value })}
              required={required}
              value={value[language]}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function LocalizedListFields({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Record<Language, string[]>;
  onChange: (value: Record<Language, string[]>) => void;
}) {
  const { t } = useAdminLanguage();
  return (
    <fieldset className="grid gap-3">
      <legend className="text-sm font-medium">{t(label)}</legend>
      <p className="text-xs text-[#E8E8E8]">{t("Saisissez un élément par ligne.")}</p>
      <div className="grid gap-4 md:grid-cols-2">
        {(["fr", "en"] as const).map((language) => (
          <label className="grid gap-2 text-sm" key={language}>
            {t(language === "fr" ? "Français" : "English")}
            <textarea
              className="min-h-24 border border-[#6B6B6B] bg-transparent p-3"
              onChange={(event) =>
                onChange({
                  ...value,
                  [language]: event.currentTarget.value
                    .split(/\r?\n/)
                    .map((item) => item.trim())
                    .filter(Boolean),
                })
              }
              value={value[language].join("\n")}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ProjectDetailsFields({
  details,
  onChange,
}: {
  details: AdminProjectDetailsInput;
  onChange: (details: AdminProjectDetailsInput) => void;
}) {
  const { t } = useAdminLanguage();
  return (
    <fieldset className="grid gap-5 border border-[#6B6B6B] p-4 sm:p-5">
      <legend className="px-2 text-base font-medium">{t("Contenu détaillé bilingue")}</legend>
      <LocalizedTextFields
        label={t("Rôle dans le projet *")}
        onChange={(role) => onChange({ ...details, role })}
        required
        value={details.role}
      />
      <LocalizedListFields
        label={t("Missions")}
        onChange={(missions) => onChange({ ...details, missions })}
        value={details.missions}
      />
      <LocalizedListFields
        label={t("Outils utilisés")}
        onChange={(tools) => onChange({ ...details, tools })}
        value={details.tools}
      />
      <details className="border-t border-[#6B6B6B] pt-4">
        <summary className="cursor-pointer text-sm font-medium">
          {t("Champs éditoriaux complémentaires")}
        </summary>
        <div className="mt-5 grid gap-5">
          <LocalizedTextFields
            label={t("Introduction détaillée")}
            onChange={(detailIntro) => onChange({ ...details, detailIntro })}
            value={details.detailIntro ?? { fr: "", en: "" }}
          />
          <LocalizedTextFields
            label={t("Contexte")}
            onChange={(context) => onChange({ ...details, context })}
            value={details.context ?? { fr: "", en: "" }}
          />
          <LocalizedTextFields
            label={t("Objectif")}
            onChange={(objective) => onChange({ ...details, objective })}
            value={details.objective ?? { fr: "", en: "" }}
          />
          <LocalizedTextFields
            label={t("Problématique")}
            onChange={(problem) => onChange({ ...details, problem })}
            value={details.problem ?? { fr: "", en: "" }}
          />
          <LocalizedTextFields
            label={t("Collaboration")}
            onChange={(collaboration) => onChange({ ...details, collaboration })}
            value={details.collaboration ?? { fr: "", en: "" }}
          />
          <LocalizedListFields
            label={t("Approche")}
            onChange={(approach) => onChange({ ...details, approach })}
            value={details.approach ?? { fr: [], en: [] }}
          />
          <LocalizedListFields
            label={t("Livrables")}
            onChange={(deliverables) => onChange({ ...details, deliverables })}
            value={details.deliverables ?? { fr: [], en: [] }}
          />
          <LocalizedTextFields
            label={t("Résultats")}
            onChange={(results) => onChange({ ...details, results })}
            value={details.results ?? { fr: "", en: "" }}
          />
        </div>
      </details>
    </fieldset>
  );
}

function CreateProjectForm({
  onCancel,
  onCreated,
  nextSortOrder,
}: {
  onCancel: () => void;
  onCreated: (projectId: string) => void;
  nextSortOrder: number;
}) {
  const { t } = useAdminLanguage();
  const [categories, setCategories] = useState<AdminProjectCategory[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [displayNumber, setDisplayNumber] = useState("");
  const [summaryFr, setSummaryFr] = useState("");
  const [summaryEn, setSummaryEn] = useState("");
  const [details, setDetails] = useState<AdminProjectDetailsInput>({
    role: { fr: "", en: "" },
    missions: { fr: [], en: [] },
    tools: { fr: [], en: [] },
  });
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [status, setStatus] = useState<"draft" | "published">("draft");
  const [sortOrder, setSortOrder] = useState(String(nextSortOrder));
  const [isFeatured, setIsFeatured] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [selectedMediaFiles, setSelectedMediaFiles] = useState<File[]>([]);
  const [uploadStatus, setUploadStatus] = useState("");
  const [createdProjectId, setCreatedProjectId] = useState<string | null>(null);
  const [mediaUploadError, setMediaUploadError] = useState("");

  useEffect(() => {
    let active = true;

    void listAdminProjectCategories()
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setCategories(result.categories);
        } else {
          setError("Impossible de charger les catégories. Vérifiez l’accès administrateur.");
        }
      })
      .catch(() => {
        if (active) setError("Impossible de charger les catégories.");
      })
      .finally(() => {
        if (active) setLoadingCategories(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (categoryIds.length === 0) {
      setError("Choisissez au moins une catégorie.");
      return;
    }

    setSaving(true);
    setUploadStatus("");

    try {
      let mediaBucket: Extract<AdminMediaBucketResult, { ok: true }> | null = null;

      if (selectedMediaFiles.length > 0) {
        const bucketResult = await getAdminPortfolioMediaBucket();
        if (!bucketResult.ok) {
          const message =
            bucketResult.code === "bucket_missing"
              ? "Le bucket sawad-portfolio-media n’existe pas encore. Créez-le dans Supabase Storage."
              : bucketResult.code === "bucket_public"
                ? "Le bucket sawad-portfolio-media doit rester privé."
                : bucketResult.code === "permission_denied"
                  ? "Accès refusé à Storage. Vérifiez la session Admin et les politiques Supabase."
                  : "Impossible de vérifier le bucket sawad-portfolio-media.";
          setError(
            bucketResult.message ? `${message} Détail Supabase : ${bucketResult.message}` : message,
          );
          return;
        }

        mediaBucket = bucketResult;
        for (const file of selectedMediaFiles) {
          const validationError = validatePortfolioMediaFile(file, mediaBucket.fileSizeLimit);
          const kind = getPortfolioMediaKind(file.type);
          if (validationError) {
            setError(validationError);
            return;
          }
          if (mediaBucket.allowedMimeTypes && !mediaBucket.allowedMimeTypes.includes(file.type)) {
            setError(
              `Le type ${file.type} n’est pas autorisé par le bucket sawad-portfolio-media.`,
            );
            return;
          }
          if (!kind) {
            setError(`Le format de ${file.name} n’est pas pris en charge.`);
            return;
          }
        }
      }

      const result = await createAdminProject({
        data: {
          name: name.trim(),
          slug: slug.trim(),
          display_number: displayNumber.trim() || null,
          summary: {
            fr: summaryFr.trim(),
            en: summaryEn.trim(),
          },
          details,
          categoryIds,
          status,
          sort_order: Number(sortOrder),
          is_featured: isFeatured,
        },
      });

      if (!result.ok) {
        setError(
          result.code === "invalid_input"
            ? "Vérifiez les champs. Pour publier, indiquez un numéro de 1 à 4 chiffres et choisissez uniquement une catégorie publique reconnue."
            : "La création a échoué. Vérifiez votre accès ou la connexion à Supabase.",
        );
        return;
      }

      if (mediaBucket) {
        let uploadedCount = 0;
        let hasCover = false;
        const uploadErrors: string[] = [];

        for (const [index, file] of selectedMediaFiles.entries()) {
          const kind = getPortfolioMediaKind(file.type);
          if (!kind) continue;

          setUploadStatus(`Téléversement de ${file.name} — 0 %`);
          try {
            await uploadAndCreateAdminMedia({
              projectId: result.projectId,
              file,
              role:
                kind === "image"
                  ? !hasCover
                    ? "cover"
                    : "gallery"
                  : kind === "video"
                    ? "project_video"
                    : "project_document",
              sortOrder: index,
              bucket: mediaBucket,
              label: { fr: file.name, en: file.name },
              altText: kind === "image" ? { fr: file.name, en: file.name } : null,
              onProgress: (percentage) =>
                setUploadStatus(`Téléversement de ${file.name} — ${percentage} %`),
            });
            uploadedCount += 1;
            if (kind === "image") hasCover = true;
          } catch (uploadError) {
            uploadErrors.push(
              `${file.name} : ${
                uploadError instanceof Error ? uploadError.message : "erreur inconnue"
              }`,
            );
          }
        }

        if (uploadErrors.length > 0) {
          setCreatedProjectId(result.projectId);
          setMediaUploadError(
            `Le projet a été créé. ${uploadedCount} média(s) téléversé(s); certains médias n’ont pas pu être enregistrés : ${uploadErrors.join("; ")}`,
          );
          return;
        }
      }

      onCreated(result.projectId);
    } catch {
      setError("Une erreur est survenue pendant la création.");
    } finally {
      setSaving(false);
      setUploadStatus("");
    }
  }

  return (
    <section className="mt-8 border border-[#6B6B6B] p-5">
      <h2 className="text-2xl font-semibold">{t("Nouveau projet")}</h2>

      <form className="mt-6 grid gap-5" onSubmit={handleSubmit}>
        <label className="grid gap-2 text-sm">
          {t("Nom du projet *")}
          <Input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>

        <label className="grid gap-2 text-sm">
          {t("Slug *")}
          <Input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="mon-projet"
            required
          />
        </label>

        <label className="grid gap-2 text-sm">
          {t("Numéro d'affichage")}
          {status === "published" ? " *" : ""}
          <Input
            inputMode="numeric"
            maxLength={4}
            onChange={(e) => setDisplayNumber(e.target.value)}
            pattern="[0-9]{1,4}"
            placeholder="10"
            required={status === "published"}
            value={displayNumber}
          />
        </label>

        <label className="grid gap-2 text-sm">
          {t("Résumé en français *")}
          <textarea
            className="min-h-24 border border-[#6B6B6B] bg-transparent p-3"
            value={summaryFr}
            onChange={(e) => setSummaryFr(e.target.value)}
            required
          />
        </label>

        <label className="grid gap-2 text-sm">
          {t("Résumé en anglais *")}
          <textarea
            className="min-h-24 border border-[#6B6B6B] bg-transparent p-3"
            value={summaryEn}
            onChange={(e) => setSummaryEn(e.target.value)}
            required
          />
        </label>

        <ProjectDetailsFields details={details} onChange={setDetails} />

        <fieldset className="grid gap-3 border border-[#6B6B6B] p-4">
          <legend className="px-2 text-sm">{t("Médias du projet")}</legend>
          <div>
            <h3 className="text-sm font-medium">{t("Ajouter des fichiers au nouveau projet")}</h3>
            <p className="mt-1 text-sm text-[#333333]">
              {t(
                "Choisissez une ou plusieurs images, vidéos ou PDF. Ils seront téléversés après la création du projet dans le bucket privé.",
              )}
            </p>
          </div>
          <label className="grid gap-2 text-sm">
            {t("Fichiers médias à ajouter")}
            <Input
              accept="image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/quicktime,video/webm,application/pdf"
              className="h-auto min-h-12 cursor-pointer border border-[#6B6B6B] bg-white p-2 text-sm file:mr-3 file:cursor-pointer file:border-0 file:bg-black file:px-3 file:py-2 file:text-white"
              disabled={saving}
              multiple
              onChange={(event) => {
                const selectedFiles = Array.from(event.currentTarget.files ?? []);
                setSelectedMediaFiles((files) => [...files, ...selectedFiles]);
                event.currentTarget.value = "";
              }}
              type="file"
            />
          </label>
          {selectedMediaFiles.length > 0 && (
            <ul className="grid gap-2 text-sm">
              {selectedMediaFiles.map((file, index) => (
                <li
                  className="flex flex-wrap items-center justify-between gap-3 border border-[#6B6B6B] p-3"
                  key={`${file.name}-${file.lastModified}-${index}`}
                >
                  <span className="break-all">
                    {file.name} · {file.type || t("type inconnu")} · {formatFileSize(file.size)}
                  </span>
                  <Button
                    disabled={saving}
                    onClick={() =>
                      setSelectedMediaFiles((files) =>
                        files.filter((_, fileIndex) => fileIndex !== index),
                      )
                    }
                    type="button"
                    variant="plain"
                  >
                    {t("Retirer")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {uploadStatus && (
            <p className="text-sm text-[#E8E8E8]" role="status">
              {uploadStatus}
            </p>
          )}
        </fieldset>

        <fieldset className="grid gap-3">
          <legend className="text-sm">{t("Catégories *")}</legend>

          {loadingCategories && <p>{t("Chargement des catégories…")}</p>}

          {categories.map((category) => (
            <label className="flex items-center gap-3 text-sm" key={category.id}>
              <input
                type="checkbox"
                checked={categoryIds.includes(category.id)}
                onChange={() =>
                  setCategoryIds((current) =>
                    current.includes(category.id)
                      ? current.filter((id) => id !== category.id)
                      : [...current, category.id],
                  )
                }
              />
              {category.id}
            </label>
          ))}
          {!loadingCategories && categories.length === 0 && !error && (
            <p className="text-sm text-[#E8E8E8]">
              {t("Aucune catégorie active n’est disponible.")}
            </p>
          )}
        </fieldset>

        <label className="grid max-w-xs gap-2 text-sm">
          {t("Ordre d’affichage *")}
          <Input
            min="0"
            onChange={(event) => setSortOrder(event.currentTarget.value)}
            required
            type="number"
            value={sortOrder}
          />
        </label>

        <label className="flex items-center gap-3 text-sm">
          <input
            checked={isFeatured}
            onChange={(event) => setIsFeatured(event.currentTarget.checked)}
            type="checkbox"
          />
          {t("Mettre ce projet en avant")}
        </label>

        <label className="grid gap-2 text-sm">
          {t("Statut")}
          <select
            className="h-10 border border-[#6B6B6B] bg-[#000000] px-3"
            value={status}
            onChange={(e) => setStatus(e.target.value === "published" ? "published" : "draft")}
          >
            <option value="draft">{t("Brouillon")}</option>
            <option value="published">{t("Publié")}</option>
          </select>
        </label>

        {error && (
          <p className="text-sm text-red-400" role="alert">
            {t(error)}
          </p>
        )}
        {mediaUploadError && (
          <div className="grid gap-3 border border-amber-500 p-4 text-sm" role="alert">
            <p>{t(mediaUploadError)}</p>
            {createdProjectId && (
              <Button onClick={() => onCreated(createdProjectId)} type="button" variant="plain">
                {t("Ouvrir le projet et terminer la gestion des médias")}
              </Button>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            disabled={
              saving || loadingCategories || categories.length === 0 || createdProjectId !== null
            }
          >
            {saving ? uploadStatus || t("Création…") : t("Créer le projet")}
          </Button>

          <Button type="button" variant="plain" onClick={onCancel} disabled={saving}>
            {t("Annuler")}
          </Button>
        </div>
      </form>
    </section>
  );
}

function getLocalizedText(value: unknown, language: "fr" | "en"): string {
  if (typeof value === "object" && value !== null && !Array.isArray(value) && language in value) {
    const localizedValue = (value as Record<string, unknown>)[language];
    return typeof localizedValue === "string" ? localizedValue : "";
  }

  return "";
}

function EditProjectForm({
  project,
  onCancel,
  onUpdated,
  onMediaUpdated,
}: {
  project: AdminProjectDetail;
  onCancel: () => void;
  onUpdated: () => void;
  onMediaUpdated: (message: string) => void;
}) {
  const { t } = useAdminLanguage();
  const detailsCompatible = hasCompatibleProjectDetails(project.details);
  const [categories, setCategories] = useState<AdminProjectCategory[]>([]);
  const [name, setName] = useState(project.name);
  const [slug, setSlug] = useState(project.slug);
  const [displayNumber, setDisplayNumber] = useState(project.display_number ?? "");
  const [summaryFr, setSummaryFr] = useState(getLocalizedText(project.summary, "fr"));
  const [summaryEn, setSummaryEn] = useState(getLocalizedText(project.summary, "en"));
  const [details, setDetails] = useState(() => getAdminProjectDetails(project.details));
  const [categoryIds, setCategoryIds] = useState<string[]>(
    project.categories.map((category) => category.id),
  );
  const [status, setStatus] = useState<"draft" | "published">(project.status);
  const [sortOrder, setSortOrder] = useState(String(project.sort_order));
  const [isFeatured, setIsFeatured] = useState(project.is_featured);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const inactiveAssignedCategories = project.categories.filter(
    (projectCategory) => !categories.some((category) => category.id === projectCategory.id),
  );
  const selectableCategories = [...categories, ...inactiveAssignedCategories];
  const inactiveCategoryIds = new Set(inactiveAssignedCategories.map((category) => category.id));

  useEffect(() => {
    let active = true;

    void listAdminProjectCategories()
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setCategories(result.categories);
        } else {
          setError("Impossible de charger les catégories. Vérifiez l’accès administrateur.");
        }
      })
      .catch(() => {
        if (active) {
          setError("Impossible de charger les catégories.");
        }
      })
      .finally(() => {
        if (active) {
          setLoadingCategories(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (categoryIds.length === 0) {
      setError("Choisissez au moins une catégorie.");
      return;
    }

    setSaving(true);

    try {
      const result = await updateAdminProject({
        data: {
          projectId: project.id,
          name: name.trim(),
          slug: slug.trim(),
          display_number: displayNumber.trim() || null,
          summary: {
            fr: summaryFr.trim(),
            en: summaryEn.trim(),
          },
          details,
          categoryIds,
          status,
          sort_order: Number(sortOrder),
          is_featured: isFeatured,
        },
      });

      if (!result.ok) {
        setError(
          result.code === "invalid_input"
            ? "Vérifiez les champs. Pour publier, indiquez un numéro de 1 à 4 chiffres et choisissez uniquement une catégorie publique reconnue."
            : result.code === "not_found"
              ? "Ce projet n’existe plus."
              : "La modification a échoué. Vérifiez votre accès ou la connexion à Supabase.",
        );
        return;
      }

      onUpdated();
    } catch {
      setError("Une erreur est survenue pendant la modification.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-8 border border-[#6B6B6B] p-5">
      <h2 className="text-2xl font-semibold">{t("Modifier le projet")}</h2>

      <form className="mt-6 grid gap-5" onSubmit={handleSubmit}>
        <label className="grid gap-2 text-sm">
          {t("Nom du projet *")}
          <Input value={name} onChange={(event) => setName(event.target.value)} required />
        </label>

        <label className="grid gap-2 text-sm">
          {t("Slug *")}
          <Input value={slug} onChange={(event) => setSlug(event.target.value)} required />
        </label>

        <label className="grid gap-2 text-sm">
          {t("Numéro d'affichage")}
          {status === "published" ? " *" : ""}
          <Input
            inputMode="numeric"
            maxLength={4}
            onChange={(event) => setDisplayNumber(event.target.value)}
            pattern="[0-9]{1,4}"
            placeholder="01"
            required={status === "published"}
            value={displayNumber}
          />
        </label>

        <label className="grid gap-2 text-sm">
          {t("Résumé en français *")}
          <textarea
            className="min-h-24 border border-[#6B6B6B] bg-transparent p-3"
            value={summaryFr}
            onChange={(event) => setSummaryFr(event.target.value)}
            required
          />
        </label>

        <label className="grid gap-2 text-sm">
          {t("Résumé en anglais *")}
          <textarea
            className="min-h-24 border border-[#6B6B6B] bg-transparent p-3"
            value={summaryEn}
            onChange={(event) => setSummaryEn(event.target.value)}
            required
          />
        </label>

        <ProjectDetailsFields details={details} onChange={setDetails} />
        <DataSection title={`Médias du projet (${project.media.length})`}>
          <ProjectMediaManager project={project} onChanged={onMediaUpdated} />
        </DataSection>
        {!detailsCompatible && (
          <p className="text-sm text-amber-300" role="alert">
            {t(
              "Les détails actuels contiennent des champs ou un format non pris en charge. La modification est bloquée pour éviter de perdre des données.",
            )}
          </p>
        )}

        <fieldset className="grid gap-3">
          <legend className="text-sm">{t("Catégories *")}</legend>

          {loadingCategories && <p>{t("Chargement des catégories…")}</p>}

          {selectableCategories.map((category) => (
            <label className="flex items-center gap-3 text-sm" key={category.id}>
              <input
                type="checkbox"
                checked={categoryIds.includes(category.id)}
                onChange={() =>
                  setCategoryIds((current) =>
                    current.includes(category.id)
                      ? current.filter((id) => id !== category.id)
                      : [...current, category.id],
                  )
                }
              />
              {category.id}
              {inactiveCategoryIds.has(category.id) &&
                ` (${t("inactif — retirer pour enregistrer")})`}
            </label>
          ))}
          {!loadingCategories && selectableCategories.length === 0 && !error && (
            <p className="text-sm text-[#E8E8E8]">
              {t("Aucune catégorie active n’est disponible.")}
            </p>
          )}
        </fieldset>

        <label className="grid max-w-xs gap-2 text-sm">
          {t("Ordre d’affichage *")}
          <Input
            min="0"
            onChange={(event) => setSortOrder(event.currentTarget.value)}
            required
            type="number"
            value={sortOrder}
          />
        </label>

        <label className="grid gap-2 text-sm">
          {t("Statut")}
          <select
            className="h-10 border border-[#6B6B6B] bg-[#000000] px-3"
            value={status}
            onChange={(event) =>
              setStatus(event.target.value === "published" ? "published" : "draft")
            }
          >
            <option value="draft">{t("Brouillon")}</option>
            <option value="published">{t("Publié")}</option>
          </select>
        </label>

        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={isFeatured}
            onChange={(event) => setIsFeatured(event.target.checked)}
          />
          {t("Mettre ce projet en avant")}
        </label>

        {error && (
          <p className="text-sm text-red-400" role="alert">
            {t(error)}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={saving || loadingCategories || !detailsCompatible}>
            {saving ? t("Enregistrement…") : t("Enregistrer les modifications")}
          </Button>

          <Button type="button" variant="plain" onClick={onCancel} disabled={saving}>
            {t("Annuler")}
          </Button>
        </div>
      </form>
    </section>
  );
}
