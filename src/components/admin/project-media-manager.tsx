import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminLanguage } from "@/components/admin/admin-language";
import {
  deleteAdminProjectMedia,
  getAdminPortfolioMediaBucket,
  listAdminPortfolioMediaLibrary,
  retryAdminProjectMediaCleanup,
  setAdminProjectMediaCover,
  updateAdminProjectMedia,
  type AdminMediaBucketResult,
  type AdminPortfolioMediaLibraryItem,
  type AdminProjectDetail,
  type AdminProjectMedia,
} from "@/lib/supabase/admin-project-functions";
import {
  formatFileSize,
  getPortfolioMediaKind,
  validatePortfolioMediaFile,
} from "@/lib/supabase/media-storage";
import {
  uploadAndCreateAdminMedia,
  uploadAndReplaceAdminMedia,
} from "@/lib/supabase/media-upload-client";
import { isStaticPortfolioMediaReferenceList } from "@/lib/static-media-references";
import type { LocalizedText } from "@/lib/portfolio";

type BucketState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; bucket: Extract<AdminMediaBucketResult, { ok: true }> };

type StaticReference = {
  kind: "image" | "video" | "document";
  source_path: string;
  label: LocalizedText;
  alt?: LocalizedText;
};

function getBucketErrorMessage(code: string): string {
  if (code === "bucket_missing") {
    return "Le bucket privé sawad-portfolio-media doit être créé dans Supabase Storage.";
  }
  if (code === "bucket_public") {
    return "Le bucket sawad-portfolio-media est public. Rendez-le privé avant d’y téléverser des médias.";
  }
  if (code === "permission_denied") {
    return "La lecture de la configuration Storage est refusée. Vérifiez la politique SELECT du bucket pour les administrateurs.";
  }
  return "La configuration du bucket Storage n’a pas pu être vérifiée.";
}

function readLocalizedText(value: unknown, language: "fr" | "en" = "fr"): string {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return "";
  }
  const localizedValue = (value as Record<string, unknown>)[language];
  return typeof localizedValue === "string" ? localizedValue : "";
}

function getLocalizedValue(value: unknown, fallback: string): LocalizedText {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { fr: fallback, en: fallback };
  }
  const localized = value as Record<string, unknown>;
  return {
    fr: typeof localized["fr"] === "string" ? localized["fr"] : fallback,
    en: typeof localized["en"] === "string" ? localized["en"] : fallback,
  };
}

function mediaFileName(media: AdminProjectMedia): string {
  const name = media.metadata["original_name"];
  return typeof name === "string"
    ? name
    : (media.object_path.split("/").pop() ?? media.object_path);
}

function mediaContentType(media: AdminProjectMedia): string {
  const type = media.metadata["content_type"];
  return typeof type === "string" ? type : "Type inconnu";
}

function mediaFileSize(media: AdminProjectMedia): string {
  const size = media.metadata["file_size"];
  return typeof size === "number" ? formatFileSize(size) : "Taille inconnue";
}

function getLocalReferences(project: AdminProjectDetail): StaticReference[] {
  const refs = project.details["static_media_references"];
  return isStaticPortfolioMediaReferenceList(refs) ? refs : [];
}

function getMediaAccept(kind?: StaticReference["kind"]): string {
  if (kind === "image") return "image/jpeg,image/png,image/webp,image/avif,image/gif";
  if (kind === "video") return "video/mp4,video/quicktime,video/webm";
  if (kind === "document") return "application/pdf";
  return "image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/quicktime,video/webm,application/pdf";
}

function getRoleForReference(
  reference: StaticReference,
  hasCover: boolean,
): "cover" | "gallery" | "project_video" | "project_document" {
  if (reference.kind === "image") return hasCover ? "gallery" : "cover";
  if (reference.kind === "video") return "project_video";
  return "project_document";
}

export function ProjectMediaManager({
  project,
  onChanged,
}: {
  project: AdminProjectDetail;
  onChanged: (message: string) => void;
}) {
  const { t } = useAdminLanguage();
  const [bucketState, setBucketState] = useState<BucketState>({ status: "loading" });
  const [activeTask, setActiveTask] = useState<string | null>(null);
  const [activeFileName, setActiveFileName] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingMediaId, setEditingMediaId] = useState<string | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState("");
  const [libraryItems, setLibraryItems] = useState<AdminPortfolioMediaLibraryItem[]>([]);
  const [selectedLibraryMedia, setSelectedLibraryMedia] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    void getAdminPortfolioMediaBucket()
      .then((result) => {
        if (!active) return;
        setBucketState(
          result.ok
            ? { status: "ready", bucket: result }
            : {
                status: "error",
                message: result.message
                  ? `${getBucketErrorMessage(result.code)} Détail Supabase : ${result.message}`
                  : getBucketErrorMessage(result.code),
              },
        );
      })
      .catch((error: unknown) => {
        if (active) {
          setBucketState({
            status: "error",
            message:
              error instanceof Error && error.message.trim().length > 0
                ? error.message
                : "La configuration Storage est inaccessible pour cette session Admin.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const localReferences = useMemo(() => getLocalReferences(project), [project]);
  const referencesWithMedia = localReferences;

  function beginTask(key: string, fileName = "") {
    setError("");
    setNotice("");
    setProgress(null);
    setActiveTask(key);
    setActiveFileName(fileName);
  }

  function finishTask() {
    setActiveTask(null);
    setActiveFileName("");
    setProgress(null);
  }

  async function handleUploadNewFile(file: File | undefined) {
    if (!file || bucketState.status !== "ready") return;
    const kind = getPortfolioMediaKind(file.type);
    if (!kind) {
      setError("Choisissez une image, une vidéo ou un fichier PDF pris en charge.");
      return;
    }

    const role =
      kind === "image"
        ? project.media.some((media) => media.role === "cover")
          ? "gallery"
          : "cover"
        : kind === "video"
          ? "project_video"
          : "project_document";
    beginTask("new", file.name);

    try {
      await uploadAndCreateAdminMedia({
        projectId: project.id,
        file,
        role,
        sortOrder: project.media.length,
        bucket: bucketState.bucket,
        label: { fr: file.name, en: file.name },
        altText: kind === "image" ? { fr: file.name, en: file.name } : null,
        onProgress: setProgress,
      });
      setNotice(`« ${file.name} » a été téléversé et enregistré.`);
      onChanged("Le média a été ajouté.");
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Le téléversement ou l’enregistrement du média a échoué.",
      );
    } finally {
      finishTask();
    }
  }

  async function handleOpenLibrary() {
    setLibraryOpen((open) => !open);
    if (libraryOpen || libraryItems.length > 0) return;
    setLibraryLoading(true);
    setLibraryError("");
    try {
      const result = await listAdminPortfolioMediaLibrary();
      if (!result.ok) {
        setLibraryError(result.message);
        return;
      }
      setLibraryItems(result.items);
    } catch {
      setLibraryError("La bibliothèque média n’a pas pu être chargée.");
    } finally {
      setLibraryLoading(false);
    }
  }

  async function handleCopyLibraryMedia() {
    if (bucketState.status !== "ready") return;
    const selected = libraryItems.filter((item) => selectedLibraryMedia.includes(item.media.id));
    if (selected.length === 0) return;
    if (
      !window.confirm(
        `Copier ${selected.length} fichier(s) sélectionné(s) dans « ${project.name} » ? Les médias originaux resteront inchangés.`,
      )
    ) {
      return;
    }

    setError("");
    setNotice("");
    setActiveTask("copy-library");
    let copied = 0;
    let hasCover = project.media.some((media) => media.role === "cover");
    const copyErrors: string[] = [];

    for (const item of selected) {
      const fileName = mediaFileName(item.media);
      const contentType = mediaContentType(item.media);
      const kind = getPortfolioMediaKind(contentType);
      if (!item.media.signed_url || !kind) {
        copyErrors.push(`${fileName} : aperçu ou type de fichier indisponible.`);
        continue;
      }
      try {
        const response = await fetch(item.media.signed_url);
        if (!response.ok) {
          throw new Error(`Le téléchargement a répondu ${response.status}.`);
        }
        const blob = await response.blob();
        const file = new File([blob], fileName, { type: contentType });
        const validationError = validatePortfolioMediaFile(file, bucketState.bucket.fileSizeLimit);
        if (validationError) throw new Error(validationError);
        const role =
          kind === "image"
            ? hasCover
              ? "gallery"
              : "cover"
            : kind === "video"
              ? "project_video"
              : "project_document";
        setActiveFileName(fileName);
        await uploadAndCreateAdminMedia({
          projectId: project.id,
          file,
          role,
          sortOrder: project.media.length + copied,
          bucket: bucketState.bucket,
          label: getLocalizedValue(item.media.label, fileName),
          altText: kind === "image" ? getLocalizedValue(item.media.alt_text, fileName) : null,
          onProgress: setProgress,
        });
        copied += 1;
        if (kind === "image" && role === "cover") hasCover = true;
      } catch (copyError) {
        copyErrors.push(
          `${fileName} : ${copyError instanceof Error ? copyError.message : "la copie a échoué."}`,
        );
      }
    }

    setActiveTask(null);
    setActiveFileName("");
    setProgress(null);
    setSelectedLibraryMedia([]);
    if (copied > 0) onChanged(`${copied} média(s) copié(s) depuis la bibliothèque.`);
    if (copyErrors.length > 0) {
      setError(
        `Copie terminée : ${copied} fichier(s) ajouté(s), ${copyErrors.length} échec(s). ${copyErrors.join("; ")}`,
      );
    } else {
      setNotice(`${copied} fichier(s) copié(s). Les médias d’origine sont inchangés.`);
    }
  }

  async function handleUploadReference(
    reference: StaticReference,
    file: File | undefined,
    media?: AdminProjectMedia,
  ) {
    if (!file || bucketState.status !== "ready") return;
    const fileKind = getPortfolioMediaKind(file.type);
    const expectedKind = reference.kind === "document" ? "pdf" : reference.kind;
    if (fileKind !== expectedKind) {
      setError("Le fichier choisi ne correspond pas au type de cette référence locale.");
      return;
    }

    beginTask(`reference:${reference.source_path}`, file.name);
    try {
      if (media) {
        const result = await uploadAndReplaceAdminMedia({
          projectId: project.id,
          media,
          file,
          bucket: bucketState.bucket,
          onProgress: setProgress,
        });
        setNotice(
          result.cleanupPending
            ? "Le nouveau fichier est actif, mais l’ancien fichier reste à nettoyer. Utilisez « Réessayer le nettoyage »."
            : "Le fichier associé à la référence locale a été remplacé.",
        );
      } else {
        await uploadAndCreateAdminMedia({
          projectId: project.id,
          file,
          role: getRoleForReference(
            reference,
            project.media.some((item) => item.role === "cover"),
          ),
          sortOrder: project.media.length,
          bucket: bucketState.bucket,
          label: reference.label,
          altText: reference.kind === "image" ? (reference.alt ?? reference.label) : null,
          sourceStaticReferencePath: reference.source_path,
          onProgress: setProgress,
        });
        setNotice("La référence locale a été associée au nouveau fichier hébergé.");
      }
      onChanged("Les médias du projet ont été mis à jour.");
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Le téléversement de la référence locale a échoué.",
      );
    } finally {
      finishTask();
    }
  }

  async function handleReplaceMedia(media: AdminProjectMedia, file: File | undefined) {
    if (!file || bucketState.status !== "ready") return;
    beginTask(`replace:${media.id}`, file.name);
    try {
      const result = await uploadAndReplaceAdminMedia({
        projectId: project.id,
        media,
        file,
        bucket: bucketState.bucket,
        onProgress: setProgress,
      });
      setNotice(
        result.cleanupPending
          ? "Le nouveau fichier est actif, mais l’ancien fichier reste à nettoyer. Utilisez « Réessayer le nettoyage »."
          : "Le média a été remplacé. L’ancien fichier n’a été supprimé qu’après la mise à jour réussie.",
      );
      onChanged("Le média a été remplacé.");
    } catch (replaceError) {
      setError(
        replaceError instanceof Error ? replaceError.message : "Le remplacement du média a échoué.",
      );
    } finally {
      finishTask();
    }
  }

  async function handleSetCover(mediaId: string) {
    setError("");
    setNotice("");
    setActiveTask(`cover:${mediaId}`);
    try {
      const result = await setAdminProjectMediaCover({
        data: { projectId: project.id, mediaId },
      });
      if (!result.ok) {
        setError("Impossible de définir ce média comme image principale.");
        return;
      }
      setNotice("Le média principal du projet a été modifié.");
      onChanged("Le média principal du projet a été modifié.");
    } catch {
      setError("La modification du média principal a échoué.");
    } finally {
      setActiveTask(null);
    }
  }

  async function handleDeleteMedia(media: AdminProjectMedia) {
    if (
      !window.confirm(
        `Supprimer « ${mediaFileName(media)} » du projet et de Supabase Storage ? Cette action est irréversible.`,
      )
    ) {
      return;
    }

    setError("");
    setNotice("");
    setActiveTask(`delete:${media.id}`);
    try {
      const result = await deleteAdminProjectMedia({
        data: { projectId: project.id, mediaId: media.id },
      });
      if (!result.ok) {
        setError(
          result.code === "not_found"
            ? "Ce média n’existe plus."
            : "La suppression du média ou de son fichier Storage a échoué. Les métadonnées ont été conservées pour permettre une nouvelle tentative.",
        );
        return;
      }
      setNotice("Le média et son fichier Storage ont été supprimés.");
      onChanged("Le média a été supprimé.");
    } catch {
      setError("Une erreur est survenue pendant la suppression du média.");
    } finally {
      setActiveTask(null);
    }
  }

  async function handleRetryCleanup(media: AdminProjectMedia) {
    setError("");
    setNotice("");
    setActiveTask(`cleanup:${media.id}`);
    try {
      const result = await retryAdminProjectMediaCleanup({
        data: { projectId: project.id, mediaId: media.id },
      });
      if (!result.ok) {
        setError("Le nettoyage Storage n’a pas abouti. La référence est conservée pour réessayer.");
        return;
      }
      setNotice("Le nettoyage des anciens fichiers Storage est terminé.");
      onChanged("Le nettoyage Storage a été terminé.");
    } catch {
      setError("Une erreur est survenue pendant le nettoyage Storage.");
    } finally {
      setActiveTask(null);
    }
  }

  return (
    <div className="grid gap-6">
      {bucketState.status === "loading" && (
        <p className="text-sm text-[#E8E8E8]" role="status">
          {t("Vérification du bucket Storage…")}
        </p>
      )}
      {bucketState.status === "error" && (
        <p className="border border-[#6B6B6B] p-4 text-sm" role="alert">
          {t(bucketState.message)}
        </p>
      )}
      {bucketState.status === "ready" && (
        <p className="text-sm text-[#E8E8E8]">
          {t("Bucket privé prêt. Limite par fichier :")}{" "}
          {bucketState.bucket.fileSizeLimit === null
            ? t("non définie par le bucket")
            : formatFileSize(bucketState.bucket.fileSizeLimit)}
          . {t("Les téléversements de plus de 6 Mio utilisent le protocole reprenable TUS.")}
        </p>
      )}

      <fieldset className="grid gap-3 border border-[#6B6B6B] p-4 sm:p-5">
        <legend className="px-2 text-base font-medium">{t("Ajouter un média")}</legend>
        <p className="text-sm text-[#E8E8E8]">
          {t(
            "Ajoutez un seul fichier à la fois. Les images, vidéos et PDF acceptés sont vérifiés par la limite du bucket.",
          )}
        </p>
        <label className="grid max-w-xl gap-2 text-sm">
          {t("Sélectionner une image, une vidéo ou un PDF")}
          <Input
            accept={getMediaAccept()}
            disabled={activeTask !== null || bucketState.status !== "ready"}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              void handleUploadNewFile(file);
            }}
            type="file"
          />
        </label>
      </fieldset>

      <section className="border border-[#6B6B6B] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-medium">{t("Ajouter depuis la bibliothèque")}</h3>
            <p className="mt-1 text-sm text-[#E8E8E8]">
              {t(
                "Une copie sera créée pour ce projet; les fichiers d’origine resteront associés à leur projet actuel.",
              )}
            </p>
          </div>
          <Button
            className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
            disabled={activeTask !== null || bucketState.status !== "ready"}
            onClick={() => void handleOpenLibrary()}
            type="button"
            variant="plain"
          >
            {t(libraryOpen ? "Fermer la bibliothèque" : "Choisir des médias")}
          </Button>
        </div>
        {libraryOpen && (
          <div className="mt-4 grid gap-3">
            {libraryLoading && <p role="status">{t("Chargement de la bibliothèque…")}</p>}
            {libraryError && <p role="alert">{t(libraryError)}</p>}
            {!libraryLoading && !libraryError && libraryItems.length === 0 && (
              <p className="text-sm text-[#E8E8E8]">{t("Aucun média hébergé n’est disponible.")}</p>
            )}
            {libraryItems
              .filter(
                (item) =>
                  item.projectId !== project.id &&
                  !project.media.some((media) => media.id === item.media.id) &&
                  item.media.kind !== "file",
              )
              .map((item) => (
                <label
                  className="flex flex-wrap items-center gap-3 border border-[#6B6B6B] p-3 text-sm"
                  key={item.media.id}
                >
                  <input
                    checked={selectedLibraryMedia.includes(item.media.id)}
                    disabled={activeTask !== null}
                    onChange={(event) => {
                      const selected = event.currentTarget.checked;
                      setSelectedLibraryMedia((current) =>
                        selected
                          ? [...current, item.media.id]
                          : current.filter((id) => id !== item.media.id),
                      );
                    }}
                    type="checkbox"
                  />
                  <span className="min-w-0 flex-1 break-words">
                    {mediaFileName(item.media)} · {item.media.kind} · {item.projectName}
                  </span>
                </label>
              ))}
            {selectedLibraryMedia.length > 0 && (
              <Button
                className="w-fit border border-[#FFFFFF] text-[#FFFFFF] hover:bg-[#172A46]"
                disabled={activeTask !== null}
                onClick={() => void handleCopyLibraryMedia()}
                type="button"
                variant="plain"
              >
                {t("Copier les éléments sélectionnés")} ({selectedLibraryMedia.length})
              </Button>
            )}
          </div>
        )}
      </section>

      {referencesWithMedia.length > 0 && (
        <section className="grid gap-3" aria-labelledby={`local-media-${project.id}`}>
          <h3 className="text-base font-medium" id={`local-media-${project.id}`}>
            {t("Références locales à associer manuellement")} ({referencesWithMedia.length})
          </h3>
          <p className="text-sm text-[#E8E8E8]">
            {t(
              "Ces chemins locaux ne sont pas des URL publiques. Sélectionnez chaque fichier individuellement; aucun téléversement automatique n’est lancé.",
            )}
          </p>
          <ul className="grid gap-3">
            {referencesWithMedia.map((reference, index) => {
              const linkedMedia = project.media.find(
                (media) => media.metadata["source_static_reference_path"] === reference.source_path,
              );
              return (
                <li
                  className="grid gap-3 border border-[#6B6B6B] p-4 sm:grid-cols-[minmax(0,1fr)_minmax(16rem,0.8fr)]"
                  key={`${reference.source_path}-${index}`}
                >
                  <div className="min-w-0">
                    <p className="font-medium">{readLocalizedText(reference.label)}</p>
                    <p className="mt-1 break-all font-mono text-xs text-[#E8E8E8]">
                      {reference.source_path}
                    </p>
                    {linkedMedia && (
                      <p className="mt-2 text-sm" role="status">
                        {t("Fichier hébergé :")} {mediaFileName(linkedMedia)}
                      </p>
                    )}
                  </div>
                  <label className="grid gap-2 text-sm">
                    {linkedMedia
                      ? t("Remplacer le fichier associé")
                      : t("Choisir le fichier correspondant")}
                    <Input
                      accept={getMediaAccept(reference.kind)}
                      disabled={activeTask !== null || bucketState.status !== "ready"}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        void handleUploadReference(reference, file, linkedMedia);
                      }}
                      type="file"
                    />
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {error && (
        <p className="border border-[#6B6B6B] p-4 text-sm" role="alert">
          {t(error)}
        </p>
      )}
      {notice && (
        <p className="border border-[#6B6B6B] p-4 text-sm" role="status">
          {t(notice)}
        </p>
      )}
      {activeTask && <UploadProgress filename={activeFileName} progress={progress} />}

      <ul className="grid gap-4 md:grid-cols-2">
        {project.media.map((media) => {
          const pendingCleanup = Array.isArray(media.metadata["pending_storage_cleanup"])
            ? media.metadata["pending_storage_cleanup"].length > 0
            : false;
          return (
            <li className="grid gap-4 border border-[#6B6B6B] p-4" key={media.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="break-words font-medium">{mediaFileName(media)}</h3>
                  <p className="mt-1 break-all font-mono text-xs text-[#E8E8E8]">
                    {mediaContentType(media)} · {mediaFileSize(media)}
                  </p>
                  <p className="mt-1 text-xs text-[#E8E8E8]">
                    {media.role === "cover"
                      ? t("Média principal")
                      : media.role === "gallery"
                        ? t("Galerie")
                        : media.role === "project_video"
                          ? t("Vidéo")
                          : t("Document")}
                  </p>
                </div>
                {media.role === "cover" && (
                  <span className="border border-[#E8E8E8] px-2 py-1 text-xs">
                    {t("Principal")}
                  </span>
                )}
              </div>

              {Object.keys(media.metadata).length > 0 && (
                <dl className="grid gap-3 border-t border-[#6B6B6B] pt-3 text-xs sm:grid-cols-2">
                  {Object.entries(media.metadata).map(([key, value]) => (
                    <div className="min-w-0" key={key}>
                      <dt className="uppercase tracking-wide text-[#E8E8E8]">{key}</dt>
                      <dd className="mt-1 break-all">{JSON.stringify(value)}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {media.signed_url ? (
                media.kind === "image" ? (
                  <img
                    alt={readLocalizedText(media.alt_text) || readLocalizedText(media.label)}
                    className="max-h-72 w-full object-contain"
                    src={media.signed_url}
                  />
                ) : media.kind === "video" ? (
                  <video className="max-h-72 w-full" controls preload="metadata">
                    <source src={media.signed_url} type={mediaContentType(media)} />
                  </video>
                ) : (
                  <a
                    className="break-all text-sm underline underline-offset-4"
                    href={media.signed_url}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {t("Ouvrir le PDF hébergé")}
                  </a>
                )
              ) : (
                <p className="text-sm text-[#E8E8E8]">
                  {t("Aperçu indisponible. Le fichier n’est pas présenté comme hébergé.")}
                </p>
              )}

              {pendingCleanup && (
                <div className="border border-[#6B6B6B] p-3 text-sm" role="alert">
                  {t("Un ancien fichier reste à nettoyer dans Storage.")}
                  <Button
                    className="mt-3 border border-[#6B6B6B] text-[#FFFFFF]"
                    disabled={activeTask !== null}
                    onClick={() => void handleRetryCleanup(media)}
                    type="button"
                    variant="plain"
                  >
                    {t("Réessayer le nettoyage")}
                  </Button>
                </div>
              )}

              <label className="grid gap-2 text-sm">
                {t("Remplacer le fichier")}
                <Input
                  accept={getMediaAccept()}
                  disabled={activeTask !== null || bucketState.status !== "ready"}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    void handleReplaceMedia(media, file);
                  }}
                  type="file"
                />
              </label>

              <div className="flex flex-wrap gap-2">
                {media.kind === "image" && media.role !== "cover" && (
                  <Button
                    disabled={activeTask !== null}
                    onClick={() => void handleSetCover(media.id)}
                    type="button"
                    variant="plain"
                  >
                    {t("Définir comme média principal")}
                  </Button>
                )}
                <Button
                  disabled={activeTask !== null}
                  onClick={() =>
                    setEditingMediaId((current) => (current === media.id ? null : media.id))
                  }
                  type="button"
                  variant="plain"
                >
                  {editingMediaId === media.id
                    ? t("Fermer les métadonnées")
                    : t("Modifier les métadonnées")}
                </Button>
                <Button
                  disabled={activeTask !== null}
                  onClick={() => void handleDeleteMedia(media)}
                  type="button"
                  variant="plain"
                >
                  {t("Supprimer le média")}
                </Button>
              </div>

              {editingMediaId === media.id && (
                <MediaMetadataForm
                  media={media}
                  onCancel={() => setEditingMediaId(null)}
                  onUpdated={() => {
                    setEditingMediaId(null);
                    onChanged("Les métadonnées du média ont été enregistrées.");
                  }}
                  projectId={project.id}
                />
              )}
            </li>
          );
        })}
      </ul>
      {project.media.length === 0 && (
        <p className="border border-[#6B6B6B] p-4 text-sm">
          {t("Aucun média n’a encore été téléversé dans Storage.")}
        </p>
      )}
    </div>
  );
}

function UploadProgress({ filename, progress }: { filename: string; progress: number | null }) {
  const { t } = useAdminLanguage();
  return (
    <div className="grid gap-2 text-sm" role="status" aria-live="polite">
      <span>
        {t("Téléversement en cours")}
        {filename ? ` : ${filename}` : "…"}
        {progress !== null ? ` ${progress}%` : ""}
      </span>
      <progress className="w-full accent-[#E8E8E8]" max={100} value={progress ?? undefined} />
    </div>
  );
}

function MediaMetadataForm({
  media,
  projectId,
  onCancel,
  onUpdated,
}: {
  media: AdminProjectMedia;
  projectId: string;
  onCancel: () => void;
  onUpdated: () => void;
}) {
  const { t } = useAdminLanguage();
  const [labelFr, setLabelFr] = useState(readLocalizedText(media.label, "fr"));
  const [labelEn, setLabelEn] = useState(readLocalizedText(media.label, "en"));
  const [altFr, setAltFr] = useState(readLocalizedText(media.alt_text, "fr"));
  const [altEn, setAltEn] = useState(readLocalizedText(media.alt_text, "en"));
  const [sortOrder, setSortOrder] = useState(String(media.sort_order));
  const [isPublic, setIsPublic] = useState(media.is_public);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await updateAdminProjectMedia({
        data: {
          projectId,
          mediaId: media.id,
          label:
            labelFr.trim() || labelEn.trim() ? { fr: labelFr.trim(), en: labelEn.trim() } : null,
          alt_text: altFr.trim() || altEn.trim() ? { fr: altFr.trim(), en: altEn.trim() } : null,
          sort_order: Number(sortOrder),
          is_public: isPublic,
        },
      });
      if (!result.ok) {
        setError("La modification des métadonnées a échoué. Vérifiez l’accès administrateur.");
        return;
      }
      onUpdated();
    } catch {
      setError("Une erreur est survenue pendant l’enregistrement des métadonnées.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="grid gap-4 border-t border-[#6B6B6B] pt-4" onSubmit={handleSubmit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-2 text-sm">
          {t("Libellé — français")}
          <Input onChange={(event) => setLabelFr(event.currentTarget.value)} value={labelFr} />
        </label>
        <label className="grid gap-2 text-sm">
          {t("Libellé — anglais")}
          <Input onChange={(event) => setLabelEn(event.currentTarget.value)} value={labelEn} />
        </label>
        {media.kind === "image" && (
          <>
            <label className="grid gap-2 text-sm">
              {t("Texte alternatif — français")}
              <Input onChange={(event) => setAltFr(event.currentTarget.value)} value={altFr} />
            </label>
            <label className="grid gap-2 text-sm">
              {t("Texte alternatif — anglais")}
              <Input onChange={(event) => setAltEn(event.currentTarget.value)} value={altEn} />
            </label>
          </>
        )}
      </div>
      <label className="grid max-w-xs gap-2 text-sm">
        {t("Ordre d’affichage")}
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
          checked={isPublic}
          onChange={(event) => setIsPublic(event.currentTarget.checked)}
          type="checkbox"
        />
        {t("Visible publiquement lorsque le projet est publié")}
      </label>
      {error && (
        <p className="text-sm text-[#E8E8E8]" role="alert">
          {t(error)}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button disabled={saving} type="submit" variant="plain">
          {saving ? t("Enregistrement…") : t("Enregistrer les métadonnées")}
        </Button>
        <Button disabled={saving} onClick={onCancel} type="button" variant="plain">
          {t("Annuler")}
        </Button>
      </div>
    </form>
  );
}
