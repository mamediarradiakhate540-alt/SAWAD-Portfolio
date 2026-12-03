import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminLanguage } from "@/components/admin/admin-language";
import {
  getAdminPortfolioMediaBucket,
  listAdminPortfolioMediaLibrary,
  listAdminProjects,
  type AdminPortfolioMediaLibraryItem,
  type AdminPortfolioMediaLibraryResult,
  type AdminPortfolioStorageItem,
  type AdminProjectListItem,
} from "@/lib/supabase/admin-project-functions";
import {
  formatFileSize,
  getPortfolioMediaKind,
  validatePortfolioMediaFile,
} from "@/lib/supabase/media-storage";
import { uploadAndCreateAdminMedia } from "@/lib/supabase/media-upload-client";

type MediaKindFilter = "all" | "image" | "video" | "pdf";
type LibraryUploadRole =
  "cover" | "gallery" | "project_video" | "project_document" | "profile_photo" | "cv";

type LibraryState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      items: AdminPortfolioMediaLibraryItem[];
      storageItems: AdminPortfolioStorageItem[];
      storageReadSucceeded: boolean;
      storageWarning: string | null;
    };

const roleLabels: Record<LibraryUploadRole, string> = {
  cover: "Couverture de projet",
  gallery: "Image de galerie",
  project_video: "Vidéo de projet",
  project_document: "Document de projet",
  profile_photo: "Photo de profil",
  cv: "CV public",
};

function mediaName(item: AdminPortfolioMediaLibraryItem): string {
  const originalName = item.media.metadata["original_name"];
  return typeof originalName === "string"
    ? originalName
    : (item.media.object_path.split("/").pop() ?? item.media.object_path);
}

function readLabel(value: unknown): string {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return "";
  const localized = value as Record<string, unknown>;
  return typeof localized["fr"] === "string" ? localized["fr"] : "";
}

function uploadMessage(code: string, detail?: string): string {
  let message: string;
  switch (code) {
    case "bucket_missing":
      message = "Le bucket sawad-portfolio-media est introuvable.";
      break;
    case "bucket_public":
      message = "Le bucket sawad-portfolio-media doit rester privé.";
      break;
    case "permission_denied":
      message =
        "Supabase a refusé l’accès au stockage. Vérifiez la session Admin et les politiques Storage.";
      break;
    default:
      message = "La configuration du stockage n’a pas pu être vérifiée.";
  }
  return detail ? `${message} Détail Supabase : ${detail}` : message;
}

function roleMatchesKind(role: LibraryUploadRole, kind: string | null): boolean {
  if (role === "cover" || role === "gallery" || role === "profile_photo") return kind === "image";
  if (role === "project_video") return kind === "video";
  return kind === "pdf";
}

function getReadyLibraryState(
  result: Extract<AdminPortfolioMediaLibraryResult, { ok: true }>,
): LibraryState {
  return {
    status: "ready",
    items: result.items,
    storageItems: result.storageItems,
    storageReadSucceeded: result.storageReadSucceeded,
    storageWarning: result.storageWarning,
  };
}

export function PortfolioMediaLibrary({
  onOpenProject,
  onBackToDashboard,
}: {
  onOpenProject: (projectId: string) => void;
  onBackToDashboard: () => void;
}) {
  const { t } = useAdminLanguage();
  const [state, setState] = useState<LibraryState>({ status: "loading" });
  const [projects, setProjects] = useState<AdminProjectListItem[]>([]);
  const [projectsError, setProjectsError] = useState("");
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<MediaKindFilter>("all");
  const [projectFilter, setProjectFilter] = useState("all");
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [selectedRole, setSelectedRole] = useState<LibraryUploadRole>("gallery");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const [expandedMediaId, setExpandedMediaId] = useState<string | null>(null);
  const [previewErrors, setPreviewErrors] = useState<Set<string>>(() => new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    void listAdminPortfolioMediaLibrary()
      .then((result) => {
        if (active) {
          setState(
            result.ok ? getReadyLibraryState(result) : { status: "error", message: result.message },
          );
          setPreviewErrors(new Set());
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            status: "error",
            message:
              error instanceof Error && error.message.trim().length > 0
                ? error.message
                : "La bibliothèque média n’a pas pu être chargée.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  useEffect(() => {
    let active = true;
    void listAdminProjects()
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setProjectsError(result.message);
          return;
        }
        setProjects(result.projects);
        setSelectedProjectId((current) => current || result.projects[0]?.id || "");
      })
      .catch((error: unknown) => {
        if (active) {
          setProjectsError(
            error instanceof Error && error.message.trim().length > 0
              ? error.message
              : "La liste des projets n’a pas pu être chargée.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(
      () => {
        setReloadKey((key) => key + 1);
      },
      50 * 60 * 1000,
    );
    return () => window.clearInterval(timer);
  }, []);

  const items = useMemo(() => {
    if (state.status !== "ready") return [];
    const needle = query.trim().toLocaleLowerCase();
    return state.items.filter((item) => {
      const matchesQuery =
        needle.length === 0 ||
        mediaName(item).toLocaleLowerCase().includes(needle) ||
        item.projectName.toLocaleLowerCase().includes(needle) ||
        item.projectSlug.toLocaleLowerCase().includes(needle) ||
        readLabel(item.media.label).toLocaleLowerCase().includes(needle);
      const matchesKind = kindFilter === "all" || item.media.kind === kindFilter;
      const matchesProject = projectFilter === "all" || item.projectId === projectFilter;
      return matchesQuery && matchesKind && matchesProject;
    });
  }, [kindFilter, projectFilter, query, state]);

  async function handleUpload() {
    if (!selectedFile || !selectedProjectId || uploading) return;
    setNotice(null);
    const kind = getPortfolioMediaKind(selectedFile.type);
    if (!roleMatchesKind(selectedRole, kind)) {
      setNotice({
        kind: "error",
        message: "Le type de fichier ne correspond pas au rôle média sélectionné.",
      });
      return;
    }

    const selectedProject = projects.find((project) => project.id === selectedProjectId);
    if (
      (selectedRole === "profile_photo" || selectedRole === "cv") &&
      selectedProject?.status !== "published"
    ) {
      setNotice({
        kind: "error",
        message:
          "Les fichiers du profil doivent être associés à un projet déjà publié pour rester accessibles publiquement.",
      });
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      const bucketResult = await getAdminPortfolioMediaBucket();
      if (!bucketResult.ok) {
        setNotice({
          kind: "error",
          message: uploadMessage(bucketResult.code, bucketResult.message),
        });
        return;
      }
      const validationError = validatePortfolioMediaFile(selectedFile, bucketResult.fileSizeLimit);
      if (validationError) {
        setNotice({ kind: "error", message: validationError });
        return;
      }
      if (
        bucketResult.allowedMimeTypes &&
        !bucketResult.allowedMimeTypes.includes(selectedFile.type)
      ) {
        setNotice({
          kind: "error",
          message: `Le format ${selectedFile.type} n’est pas autorisé dans sawad-portfolio-media.`,
        });
        return;
      }

      const sortOrder =
        state.status === "ready"
          ? state.items.filter((item) => item.projectId === selectedProjectId).length
          : 0;
      const uploadedMedia = await uploadAndCreateAdminMedia({
        projectId: selectedProjectId,
        file: selectedFile,
        role: selectedRole,
        sortOrder,
        bucket: bucketResult,
        label: {
          fr:
            selectedRole === "profile_photo"
              ? "Photo de profil"
              : selectedRole === "cv"
                ? "CV"
                : selectedFile.name,
          en:
            selectedRole === "profile_photo"
              ? "Profile photo"
              : selectedRole === "cv"
                ? "CV"
                : selectedFile.name,
        },
        altText:
          selectedRole === "profile_photo"
            ? { fr: "Portrait professionnel", en: "Professional portrait" }
            : null,
        onProgress: setProgress,
      });
      const refreshedLibrary = await listAdminPortfolioMediaLibrary();
      if (!refreshedLibrary.ok) {
        throw new Error(
          `Le fichier a été téléversé, mais la bibliothèque n’a pas pu confirmer sa référence : ${refreshedLibrary.message}`,
        );
      }
      if (!refreshedLibrary.items.some((item) => item.media.id === uploadedMedia.id)) {
        throw new Error(
          `Le fichier a été téléversé dans Storage, mais sa référence n’a pas été relue depuis media_assets.${refreshedLibrary.storageWarning ? ` ${refreshedLibrary.storageWarning}` : ""}`,
        );
      }
      setState(getReadyLibraryState(refreshedLibrary));
      setPreviewErrors(new Set());
      setNotice({
        kind: "success",
        message: `« ${selectedFile.name} » a été téléversé et ajouté à la bibliothèque.`,
      });
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (error) {
      setNotice({
        kind: "error",
        message: error instanceof Error ? error.message : "Le téléversement a échoué.",
      });
    } finally {
      setUploading(false);
    }
  }

  async function copySignedUrl(item: AdminPortfolioMediaLibraryItem) {
    if (!item.media.signed_url || !navigator.clipboard) {
      setNotice({
        kind: "error",
        message: "Aucun lien signé n’est disponible. Actualisez la bibliothèque puis réessayez.",
      });
      return;
    }

    try {
      await navigator.clipboard.writeText(item.media.signed_url);
      setNotice({
        kind: "success",
        message: "Lien temporaire copié. Il expirera après une heure.",
      });
    } catch {
      setNotice({
        kind: "error",
        message: "Le navigateur n’a pas autorisé la copie du lien.",
      });
    }
  }

  async function copyObjectPath(item: AdminPortfolioMediaLibraryItem) {
    if (!navigator.clipboard) {
      setNotice({
        kind: "error",
        message: "Le navigateur n’autorise pas la copie du chemin.",
      });
      return;
    }
    try {
      await navigator.clipboard.writeText(item.media.object_path);
      setNotice({
        kind: "success",
        message: "Chemin Storage copié.",
      });
    } catch {
      setNotice({
        kind: "error",
        message: "Le chemin Storage n’a pas pu être copié.",
      });
    }
  }

  function markPreviewError(mediaId: string) {
    setPreviewErrors((current) => new Set(current).add(mediaId));
  }

  return (
    <section>
      <button
        className="text-sm text-[#E8E8E8] underline underline-offset-4 hover:text-[#FFFFFF]"
        onClick={onBackToDashboard}
        type="button"
      >
        ← {t("Tableau de bord")}
      </button>
      <p className="mt-6 text-xs uppercase tracking-[0.16em] text-[#E8E8E8]">{t("Gestion de contenu")}</p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">{t("Bibliothèque de médias")}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#E8E8E8]">
            {t("Les fichiers privés sont associés à leurs références dans media_assets. Les liens d’aperçu sont signés et renouvelés automatiquement.")}
          </p>
        </div>
        <Button
          className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
          onClick={() => setReloadKey((key) => key + 1)}
          type="button"
          variant="plain"
        >
          {t("Actualiser les aperçus")}
        </Button>
      </div>

      <section className="mt-6 border border-[#6B6B6B] p-5 sm:p-6">
        <h2 className="text-xl font-medium">{t("Ajouter un média")}</h2>
        <p className="mt-2 text-sm leading-6 text-[#E8E8E8]">
          {t("Sélectionnez le projet de rattachement. Les fichiers de profil sont stockés comme rôles dédiés et ne sont pas ajoutés à la galerie publique du projet.")}
        </p>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-sm">
            {t("Projet de rattachement")}
            <select
              className="min-h-11 border border-[#6B6B6B] bg-black px-3 text-white"
              disabled={uploading || projects.length === 0}
              onChange={(event) => setSelectedProjectId(event.currentTarget.value)}
              value={selectedProjectId}
            >
              <option value="">{t("Choisir un projet")}</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name} · {t(project.status === "published" ? "Publié" : "Brouillon")}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm">
            {t("Type de média")}
            <select
              className="min-h-11 border border-[#6B6B6B] bg-black px-3 text-white"
              disabled={uploading}
              onChange={(event) => setSelectedRole(event.currentTarget.value as LibraryUploadRole)}
              value={selectedRole}
            >
              {Object.entries(roleLabels).map(([role, label]) => (
                <option key={role} value={role}>
                  {t(label)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm md:col-span-2">
            {t("Fichier depuis votre ordinateur")}
            <Input
              accept="image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/quicktime,video/webm,application/pdf"
              disabled={uploading}
              onChange={(event) => setSelectedFile(event.currentTarget.files?.[0] ?? null)}
              ref={fileInputRef}
              type="file"
            />
          </label>
        </div>
        {projectsError && (
          <p className="mt-3 text-sm text-red-600" role="alert">
            {t(projectsError)}
          </p>
        )}
        {projects.length === 0 && !projectsError && (
          <p className="mt-3 text-sm text-[#E8E8E8]">
            {t("Un projet doit exister avant de pouvoir rattacher un fichier au stockage.")}
          </p>
        )}
        {uploading && (
          <div className="mt-4 grid gap-2" role="status" aria-live="polite">
            <div className="flex justify-between text-sm">
              <span>{selectedFile?.name ?? t("Téléversement")}</span>
              <span>{progress}%</span>
            </div>
            <progress className="h-2 w-full accent-[#172A46]" max={100} value={progress} />
          </div>
        )}
        <Button
          className="mt-5 bg-[#000000] text-[#FFFFFF] hover:bg-[#172A46]"
          disabled={!selectedFile || !selectedProjectId || uploading}
          onClick={() => void handleUpload()}
          type="button"
          variant="editorial"
        >
          {t(uploading ? "Téléversement en cours…" : "Téléverser le média")}
        </Button>
        {notice && (
          <p
            className={`mt-4 border border-[#6B6B6B] p-3 text-sm ${notice.kind === "error" ? "text-red-600" : "text-[#000000]"}`}
            role={notice.kind === "error" ? "alert" : "status"}
          >
            {t(notice.message)}
          </p>
        )}
      </section>

      {state.status === "ready" && (
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <label className="grid gap-2 text-sm">
            {t("Rechercher un média")}
            <Input
              onChange={(event) => setQuery(event.currentTarget.value)}
              type="search"
              value={query}
            />
          </label>
          <label className="grid gap-2 text-sm">
            {t("Type")}
            <select
              className="min-h-11 border border-[#6B6B6B] bg-black px-3 text-white"
              onChange={(event) => setKindFilter(event.currentTarget.value as MediaKindFilter)}
              value={kindFilter}
            >
              <option value="all">{t("Tous les formats")}</option>
              <option value="image">{t("Images")}</option>
              <option value="video">{t("Vidéos")}</option>
              <option value="pdf">PDF</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm">
            {t("Projet")}
            <select
              className="min-h-11 border border-[#6B6B6B] bg-black px-3 text-white"
              onChange={(event) => setProjectFilter(event.currentTarget.value)}
              value={projectFilter}
            >
              <option value="all">{t("Tous les projets")}</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {state.status === "loading" && (
        <p className="mt-6 border border-[#6B6B6B] p-5 text-sm" role="status">
          {t("Chargement des médias et renouvellement des aperçus signés…")}
        </p>
      )}
      {state.status === "error" && (
        <div className="mt-6 border border-[#6B6B6B] p-5" role="alert">
          <p>{t(state.message)}</p>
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
      {state.status === "ready" && state.storageWarning && (
        <p className="mt-6 border border-[#E8E8E8] p-4 text-sm" role="alert">
          {t(state.storageWarning)}
        </p>
      )}
      {state.status === "ready" && state.storageItems.length > 0 && (
        <section className="mt-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-medium">{t("Objets présents dans Storage")}</h2>
              <p className="mt-1 text-sm text-[#000000]">
                {state.storageItems.length} {t("objet(s) récupéré(s) directement depuis le bucket privé.")}
              </p>
            </div>
          </div>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {state.storageItems
              .filter((item) => !item.linkedToMediaAsset)
              .map((item) => (
                <li className="min-w-0 border border-[#E8E8E8] p-4" key={item.objectPath}>
                  <div className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-[#F7F7F7]">
                    {item.signedUrl && item.kind === "image" ? (
                      <img
                        alt={item.name}
                        className="h-full w-full object-contain"
                        src={item.signedUrl}
                      />
                    ) : item.signedUrl && item.kind === "video" ? (
                      <video className="max-h-full max-w-full" controls preload="none">
                        <source src={item.signedUrl} />
                      </video>
                    ) : item.signedUrl ? (
                      <a
                        className="text-sm underline"
                        href={item.signedUrl}
                        rel="noreferrer"
                        target="_blank"
                      >
                        {t("Ouvrir l’objet")}
                      </a>
                    ) : (
                      <p className="px-4 text-center text-sm">{t("URL signée indisponible")}</p>
                    )}
                  </div>
                  <h3 className="mt-4 break-words text-sm font-medium">{item.name}</h3>
                  <p className="mt-1 text-xs text-[#000000]">
                    {t(item.kind)}
                    {item.size !== null ? ` · ${formatFileSize(item.size)}` : ""}
                  </p>
                  <p className="mt-2 break-all text-xs">{t("Chemin")} : {item.objectPath}</p>
                  <p className="mt-2 text-xs text-[#000000]">
                    {t("Cet objet n’est pas encore référencé dans media_assets.")}
                  </p>
                </li>
              ))}
          </ul>
        </section>
      )}
      {state.status === "ready" && items.length === 0 && (
        <p className="mt-6 border border-[#6B6B6B] p-5 text-sm">
          {state.items.length === 0 && state.storageItems.length === 0
            ? state.storageReadSucceeded
              ? t("Aucun média n’a été retrouvé dans media_assets ni dans le listing du bucket.")
              : t("Aucune référence média n’a été trouvée et le listing du bucket n’a pas pu être confirmé. Consultez le diagnostic ci-dessus.")
            : t("Aucun média ne correspond aux filtres.")}
        </p>
      )}
      {state.status === "ready" && items.length > 0 && (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => {
            const name = mediaName(item);
            const isExpanded = expandedMediaId === item.media.id;
            const previewError = previewErrors.has(item.media.id);
            const fileSize = item.media.metadata["file_size"];
            return (
              <li className="min-w-0 border border-[#6B6B6B] p-4" key={item.media.id}>
                <div className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-[#172A46]">
                  {previewError || !item.media.signed_url ? (
                    <p className="px-4 text-center text-sm">
                      {t("Aperçu indisponible. Actualisez les liens signés.")}
                    </p>
                  ) : item.media.kind === "image" ? (
                    <img
                      alt={readLabel(item.media.alt_text) || name}
                      className="h-full w-full object-contain"
                      loading="lazy"
                      onError={() => markPreviewError(item.media.id)}
                      src={item.media.signed_url}
                    />
                  ) : item.media.kind === "video" ? (
                    <video
                      className="max-h-full max-w-full"
                      controls
                      onError={() => markPreviewError(item.media.id)}
                      preload="none"
                    >
                      <source
                        src={item.media.signed_url}
                        type={
                          typeof item.media.metadata["content_type"] === "string"
                            ? item.media.metadata["content_type"]
                            : undefined
                        }
                      />
                    </video>
                  ) : (
                    <a
                      className="text-sm underline"
                      href={item.media.signed_url}
                      rel="noreferrer"
                      target="_blank"
                    >
                      {t("Ouvrir le PDF")}
                    </a>
                  )}
                </div>
                <h3 className="mt-4 break-words text-sm font-medium">{name}</h3>
                <p className="mt-1 text-xs text-[#E8E8E8]">
                  {t(roleLabels[item.media.role as LibraryUploadRole] ?? item.media.role)} ·{" "}
                  {t(item.media.kind)}
                  {typeof fileSize === "number" ? ` · ${formatFileSize(fileSize)}` : ""}
                </p>
                <p className="mt-1 break-words text-xs text-[#E8E8E8]">
                  {t("Projet")} : {item.projectName} ({item.projectSlug})
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
                    onClick={() => setExpandedMediaId(isExpanded ? null : item.media.id)}
                    type="button"
                    variant="plain"
                  >
                    {t(isExpanded ? "Masquer les détails" : "Détails")}
                  </Button>
                  <Button
                    className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
                    disabled={!item.media.signed_url}
                    onClick={() => void copySignedUrl(item)}
                    type="button"
                    variant="plain"
                  >
                    {t("Copier le lien temporaire")}
                  </Button>
                  <Button
                    className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
                    onClick={() => void copyObjectPath(item)}
                    type="button"
                    variant="plain"
                  >
                    {t("Copier le chemin")}
                  </Button>
                  <Button
                    className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
                    onClick={() => onOpenProject(item.projectId)}
                    type="button"
                    variant="plain"
                  >
                    {t("Réutiliser / gérer")}
                  </Button>
                </div>
                {isExpanded && (
                  <dl className="mt-4 grid gap-3 border-t border-[#6B6B6B] pt-4 text-xs">
                    <div>
                      <dt className="font-medium">{t("Chemin Storage")}</dt>
                      <dd className="mt-1 break-all">{item.media.object_path}</dd>
                    </div>
                    <div>
                      <dt className="font-medium">{t("Bucket")}</dt>
                      <dd className="mt-1">sawad-portfolio-media · {t("privé")}</dd>
                    </div>
                    <div>
                      <dt className="font-medium">{t("Libellé")}</dt>
                      <dd className="mt-1">{readLabel(item.media.label) || t("Non renseigné")}</dd>
                    </div>
                    <div>
                      <dt className="font-medium">{t("Visibilité du média")}</dt>
                      <dd className="mt-1">
                        {t(item.media.is_public ? "Public signé" : "Admin seulement")}
                      </dd>
                    </div>
                    <p className="text-[#6B6B6B]">
                      {t("L’URL copiée est un jeton signé temporaire (1 h), pas une URL publique permanente.")}
                    </p>
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
