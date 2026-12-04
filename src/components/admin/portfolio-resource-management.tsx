import { useEffect, useState, type FormEvent } from "react";
import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminLanguage } from "@/components/admin/admin-language";
import {
  createAdminPortfolioResource,
  deleteAdminPortfolioResource,
  getAdminPortfolioResources,
  updateAdminPortfolioResource,
  type PortfolioAdminResource,
  type PortfolioAdminResourceType,
} from "@/lib/supabase/portfolio-admin-resources";
import {
  createPortfolioResourceObjectPath,
  formatFileSize,
  getPortfolioMediaKind,
  validatePortfolioMediaFile,
} from "@/lib/supabase/media-storage";
import { getAdminPortfolioMediaBucket } from "@/lib/supabase/admin-project-functions";
import { removePortfolioObject, uploadPortfolioObject } from "@/lib/supabase/media-upload-client";
import type { LocalizedText } from "@/lib/portfolio";

type Props = {
  mode: "learning" | "certifications";
};

type FormValues = {
  resource_type: PortfolioAdminResourceType;
  titleFr: string;
  titleEn: string;
  descriptionFr: string;
  descriptionEn: string;
  module: string;
  topic: string;
  competency: string;
  externalUrl: string;
  objectPath: string | null;
  fileLabel: string;
  issuer: string;
  obtainedAt: string;
  verificationUrl: string;
  isPublished: boolean;
};

type PageState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; resources: PortfolioAdminResource[] };

function blankForm(mode: Props["mode"]): FormValues {
  return {
    resource_type: mode === "certifications" ? "certification" : "course",
    titleFr: "",
    titleEn: "",
    descriptionFr: "",
    descriptionEn: "",
    module: "",
    topic: "",
    competency: "",
    externalUrl: "",
    objectPath: null,
    fileLabel: "",
    issuer: "",
    obtainedAt: "",
    verificationUrl: "",
    isPublished: false,
  };
}

function makeForm(resource: PortfolioAdminResource): FormValues {
  return {
    resource_type: resource.resource_type,
    titleFr: resource.title.fr,
    titleEn: resource.title.en,
    descriptionFr: resource.description?.fr ?? "",
    descriptionEn: resource.description?.en ?? "",
    module: resource.module ?? "",
    topic: resource.topic ?? "",
    competency: resource.competency ?? "",
    externalUrl: resource.external_url ?? "",
    objectPath: resource.object_path,
    fileLabel:
      typeof resource.object_path === "string"
        ? (resource.object_path.split("/").pop() ?? "Fichier enregistré")
        : "",
    issuer: resource.issuer ?? "",
    obtainedAt: resource.obtained_at ?? "",
    verificationUrl: resource.verification_url ?? "",
    isPublished: resource.is_published,
  };
}

function localize(fr: string, en: string): LocalizedText {
  return { fr: fr.trim(), en: en.trim() };
}

function dateLabel(value: string, language: "fr" | "en"): string {
  const date = new Date(`${value}T00:00:00`);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(language === "fr" ? "fr-FR" : "en", { dateStyle: "long" }).format(
        date,
      )
    : "Date indisponible";
}

function addedDateLabel(value: string, language: "fr" | "en"): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(language === "fr" ? "fr-FR" : "en", { dateStyle: "medium" }).format(
        date,
      )
    : language === "fr"
      ? "Date indisponible"
      : "Date unavailable";
}

function getResourceTypeLabel(type: PortfolioAdminResourceType): string {
  if (type === "certification") return "Certification";
  return type === "course" ? "Cours" : "Ressource";
}

function getResourceFormat(resource: PortfolioAdminResource): string {
  if (resource.object_path) {
    const extension = resource.object_path.split(".").pop()?.toLowerCase();
    return extension === "pdf" ? "PDF" : "Fichier";
  }
  return resource.external_url ? "Lien externe" : "—";
}

function uniqueResourceValues(
  resources: PortfolioAdminResource[],
  field: "module" | "topic" | "competency",
): string[] {
  return Array.from(
    new Set(
      resources.flatMap((resource) => {
        const value = resource[field];
        return value ? [value] : [];
      }),
    ),
  ).sort((a, b) => a.localeCompare(b, "fr"));
}

export function PortfolioResourceManagement({ mode }: Props) {
  const { language, t } = useAdminLanguage();
  const [page, setPage] = useState<PageState>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState<PortfolioAdminResource | null>(null);
  const [form, setForm] = useState<FormValues>(() => blankForm(mode));
  const [formOpen, setFormOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [competencyFilter, setCompetencyFilter] = useState("");

  useEffect(() => {
    let active = true;
    setPage({ status: "loading" });
    void getAdminPortfolioResources()
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setPage({ status: "error", message: result.message });
          return;
        }
        setPage({ status: "ready", resources: result.resources });
      })
      .catch(() => {
        if (active) {
          setPage({
            status: "error",
            message: "La liste des ressources Admin n’a pas pu être chargée.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  function startNew() {
    setEditing(null);
    setSelectedFile(null);
    setForm(blankForm(mode));
    setFormOpen(true);
    setMessage(null);
  }

  function startEdit(resource: PortfolioAdminResource) {
    setEditing(resource);
    setSelectedFile(null);
    setForm(makeForm(resource));
    setFormOpen(true);
    setMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    if (!form.titleFr.trim() || !form.titleEn.trim()) {
      setMessage({
        kind: "error",
        text: "Le titre doit être renseigné en français et en anglais.",
      });
      return;
    }
    if (form.resource_type === "certification" && (!form.issuer.trim() || !form.obtainedAt)) {
      setMessage({
        kind: "error",
        text: "Une certification nécessite son organisme et sa date d’obtention.",
      });
      return;
    }
    if (
      form.resource_type !== "certification" &&
      !form.externalUrl.trim() &&
      !form.objectPath &&
      !selectedFile
    ) {
      setMessage({ kind: "error", text: "Ajoutez un lien HTTPS ou un fichier à cette ressource." });
      return;
    }

    setBusy(true);
    let uploadedPath: string | null = null;
    try {
      if (selectedFile) {
        const bucket = await getAdminPortfolioMediaBucket();
        if (!bucket.ok) {
          const message =
            bucket.code === "bucket_missing"
              ? "Le bucket privé sawad-portfolio-media doit être créé dans Supabase Storage."
              : bucket.code === "bucket_public"
                ? "Le bucket sawad-portfolio-media doit rester privé."
                : "La configuration Storage est inaccessible à la session Admin.";
          throw new Error(
            bucket.message ? `${message} Détail Supabase : ${bucket.message}` : message,
          );
        }
        const validationError = validatePortfolioMediaFile(selectedFile, bucket.fileSizeLimit);
        if (validationError) throw new Error(validationError);
        const kind = getPortfolioMediaKind(selectedFile.type);
        if (form.resource_type === "certification" && kind !== "image" && kind !== "pdf") {
          throw new Error("Un certificat doit être un fichier PDF ou une image.");
        }
        if (bucket.allowedMimeTypes && !bucket.allowedMimeTypes.includes(selectedFile.type)) {
          throw new Error(`Le type ${selectedFile.type} n’est pas autorisé dans le bucket.`);
        }
        uploadedPath = createPortfolioResourceObjectPath(selectedFile.name);
        await uploadPortfolioObject(selectedFile, uploadedPath, setProgress);
      }

      const description =
        form.descriptionFr.trim() || form.descriptionEn.trim()
          ? localize(
              form.descriptionFr.trim() || form.descriptionEn,
              form.descriptionEn.trim() || form.descriptionFr,
            )
          : null;
      const resource = {
        resource_type: mode === "certifications" ? "certification" : form.resource_type,
        title: localize(form.titleFr, form.titleEn),
        description,
        module: form.module.trim() || null,
        topic: form.topic.trim() || null,
        competency: form.competency.trim() || null,
        external_url: form.externalUrl.trim() || null,
        object_path: uploadedPath ?? form.objectPath,
        issuer: form.resource_type === "certification" ? form.issuer.trim() || null : null,
        obtained_at: form.resource_type === "certification" ? form.obtainedAt || null : null,
        verification_url: form.verificationUrl.trim() || null,
        is_published: form.isPublished,
      };
      const result = editing
        ? await updateAdminPortfolioResource({ data: { id: editing.id, resource } })
        : await createAdminPortfolioResource({ data: resource });

      if (!result.ok) {
        if (uploadedPath) {
          try {
            await removePortfolioObject(uploadedPath);
          } catch {
            throw new Error(
              `${result.message} Le nouveau fichier reste dans Storage : ${uploadedPath}`,
            );
          }
        }
        throw new Error(result.message);
      }

      const cleanupWarning = "cleanupWarning" in result && result.cleanupWarning;
      setMessage({
        kind: "success",
        text: cleanupWarning
          ? "La ressource est enregistrée, mais un ancien fichier reste à nettoyer dans Storage."
          : form.isPublished
            ? "La ressource est enregistrée et publiée."
            : "La ressource est enregistrée comme brouillon.",
      });
      setEditing(null);
      setSelectedFile(null);
      setForm(blankForm(mode));
      setFormOpen(false);
      setReloadKey((key) => key + 1);
    } catch (saveError) {
      setMessage({
        kind: "error",
        text:
          saveError instanceof Error
            ? saveError.message
            : "L’enregistrement de la ressource a échoué.",
      });
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function handleDelete(resource: PortfolioAdminResource) {
    if (!window.confirm(`${t("Supprimer")} « ${resource.title.fr} » ?`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await deleteAdminPortfolioResource({ data: { id: resource.id } });
      if (!result.ok) {
        setMessage({ kind: "error", text: result.message });
        return;
      }
      setMessage({
        kind: result.cleanupWarning ? "error" : "success",
        text: result.cleanupWarning
          ? "La fiche est supprimée, mais le nettoyage du fichier Storage a échoué. Vérifiez le dossier portfolio-resources."
          : "La ressource et son fichier éventuel ont été supprimés.",
      });
      setReloadKey((key) => key + 1);
    } catch {
      setMessage({ kind: "error", text: "La suppression de la ressource a échoué." });
    } finally {
      setBusy(false);
    }
  }

  const title =
    mode === "certifications" ? "Certifications et attestations" : "Cours et ressources";
  const resources =
    page.status === "ready"
      ? page.resources.filter((resource) =>
          mode === "certifications"
            ? resource.resource_type === "certification"
            : resource.resource_type !== "certification",
        )
      : [];
  const modules = uniqueResourceValues(resources, "module");
  const topics = uniqueResourceValues(resources, "topic");
  const competencies = uniqueResourceValues(resources, "competency");
  const normalizedSearch = search.trim().toLocaleLowerCase(language === "fr" ? "fr" : "en");
  const filteredResources = resources.filter((resource) => {
    const searchable = [
      resource.title.fr,
      resource.title.en,
      resource.description?.fr ?? "",
      resource.description?.en ?? "",
      resource.module ?? "",
      resource.topic ?? "",
      resource.competency ?? "",
      resource.issuer ?? "",
      resource.object_path?.split("/").pop() ?? "",
    ]
      .join(" ")
      .toLocaleLowerCase(language === "fr" ? "fr" : "en");

    return (
      (!normalizedSearch || searchable.includes(normalizedSearch)) &&
      (!moduleFilter || resource.module === moduleFilter) &&
      (!topicFilter || resource.topic === topicFilter) &&
      (!competencyFilter || resource.competency === competencyFilter)
    );
  });

  return (
    <section>
      <p className="text-xs uppercase tracking-[0.16em] text-[#E8E8E8]">
        {t("Gestion de contenu")}
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">{t(title)}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#E8E8E8]">
            {t(
              "Les fiches sont stockées dans Supabase. Seules celles marquées « Publié » sont récupérables par le site public.",
            )}
          </p>
        </div>
        <Button
          className="border border-[#FFFFFF] text-[#FFFFFF] hover:bg-[#172A46]"
          disabled={busy}
          onClick={startNew}
          type="button"
          variant="plain"
        >
          + {t("Ajouter")}
        </Button>
      </div>

      {message && (
        <p
          className="mt-5 border border-[#6B6B6B] p-4 text-sm"
          role={message.kind === "error" ? "alert" : "status"}
        >
          {t(message.text)}
        </p>
      )}

      {page.status === "loading" && (
        <p className="mt-6 border border-[#6B6B6B] p-5 text-sm" role="status">
          {t("Chargement des contenus…")}
        </p>
      )}
      {page.status === "error" && (
        <div className="mt-6 border border-[#6B6B6B] p-5" role="alert">
          <p>{t(page.message)}</p>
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

      {formOpen && (
        <form className="mt-6 grid gap-5 border border-[#6B6B6B] p-5" onSubmit={handleSubmit}>
          <h2 className="text-xl font-medium">
            {t(editing ? "Modifier la fiche" : "Nouvelle fiche")}
          </h2>
          {mode === "learning" && (
            <label className="grid gap-2 text-sm">
              {t("Type")}
              <select
                className="h-10 border border-[#6B6B6B] bg-black px-3"
                onChange={(event) => {
                  const resourceType =
                    event.currentTarget.value === "resource" ? "resource" : "course";
                  setForm((current) => ({
                    ...current,
                    resource_type: resourceType,
                  }));
                }}
                value={form.resource_type}
              >
                <option value="course">{t("Cours / support pédagogique")}</option>
                <option value="resource">{t("Ressource externe")}</option>
              </select>
            </label>
          )}
          <label className="grid gap-2 text-sm">
            {t("Titre — français *")}
            <Input
              maxLength={240}
              onChange={(event) => {
                const titleFr = event.currentTarget.value;
                setForm((current) => ({ ...current, titleFr }));
              }}
              required
              value={form.titleFr}
            />
          </label>
          <label className="grid gap-2 text-sm">
            {t("Titre — anglais *")}
            <Input
              maxLength={240}
              onChange={(event) => {
                const titleEn = event.currentTarget.value;
                setForm((current) => ({ ...current, titleEn }));
              }}
              required
              value={form.titleEn}
            />
          </label>
          <label className="grid gap-2 text-sm">
            {t("Description — français")}
            <textarea
              className="min-h-24 border border-[#6B6B6B] bg-transparent p-3"
              onChange={(event) => {
                const descriptionFr = event.currentTarget.value;
                setForm((current) => ({ ...current, descriptionFr }));
              }}
              value={form.descriptionFr}
            />
          </label>
          <label className="grid gap-2 text-sm">
            {t("Description — anglais")}
            <textarea
              className="min-h-24 border border-[#6B6B6B] bg-transparent p-3"
              onChange={(event) => {
                const descriptionEn = event.currentTarget.value;
                setForm((current) => ({ ...current, descriptionEn }));
              }}
              value={form.descriptionEn}
            />
          </label>

          {mode === "learning" ? (
            <>
              {(["module", "topic", "competency"] as const).map((field) => (
                <label className="grid gap-2 text-sm" key={field}>
                  {t(
                    field === "module" ? "Module" : field === "topic" ? "Thématique" : "Compétence",
                  )}
                  <Input
                    maxLength={120}
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      setForm((current) => ({ ...current, [field]: value }));
                    }}
                    value={form[field]}
                  />
                </label>
              ))}
              <label className="grid gap-2 text-sm">
                {t("URL externe (YouTube, article, tutoriel ou plateforme)")}
                <Input
                  onChange={(event) => {
                    const externalUrl = event.currentTarget.value;
                    setForm((current) => ({ ...current, externalUrl }));
                  }}
                  placeholder="https://…"
                  type="url"
                  value={form.externalUrl}
                />
              </label>
            </>
          ) : (
            <>
              <label className="grid gap-2 text-sm">
                {t("Organisme émetteur *")}
                <Input
                  maxLength={160}
                  onChange={(event) => {
                    const issuer = event.currentTarget.value;
                    setForm((current) => ({ ...current, issuer }));
                  }}
                  required
                  value={form.issuer}
                />
              </label>
              <label className="grid gap-2 text-sm">
                {t("Date d’obtention *")}
                <Input
                  onChange={(event) => {
                    const obtainedAt = event.currentTarget.value;
                    setForm((current) => ({ ...current, obtainedAt }));
                  }}
                  required
                  type="date"
                  value={form.obtainedAt}
                />
              </label>
              <label className="grid gap-2 text-sm">
                {t("Lien de vérification (facultatif)")}
                <Input
                  onChange={(event) => {
                    const verificationUrl = event.currentTarget.value;
                    setForm((current) => ({
                      ...current,
                      verificationUrl,
                    }));
                  }}
                  placeholder="https://…"
                  type="url"
                  value={form.verificationUrl}
                />
              </label>
            </>
          )}

          {form.objectPath && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="break-all">
                {t("Fichier")} : {form.fileLabel || form.objectPath}
              </span>
              {editing?.signed_url && (
                <a
                  className="underline underline-offset-4"
                  href={editing.signed_url}
                  rel="noreferrer"
                  target="_blank"
                >
                  {t("Consulter")}
                </a>
              )}
              <Button
                className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
                onClick={() =>
                  setForm((current) => ({ ...current, objectPath: null, fileLabel: "" }))
                }
                type="button"
                variant="plain"
              >
                {t("Retirer le fichier")}
              </Button>
            </div>
          )}
          <label className="grid gap-2 text-sm">
            {mode === "certifications"
              ? t("Importer le certificat (PDF ou image)")
              : t("Importer un support")}
            <Input
              accept={
                mode === "certifications"
                  ? "application/pdf,image/jpeg,image/png,image/webp,image/avif"
                  : "application/pdf,image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/quicktime,video/webm"
              }
              disabled={busy}
              onChange={(event) => {
                setSelectedFile(event.currentTarget.files?.[0] ?? null);
                event.currentTarget.value = "";
              }}
              type="file"
            />
            {selectedFile && (
              <span className="text-xs text-[#E8E8E8]">
                {selectedFile.name} · {formatFileSize(selectedFile.size)}
              </span>
            )}
          </label>
          <label className="flex items-center gap-3 text-sm">
            <input
              checked={form.isPublished}
              onChange={(event) => {
                const isPublished = event.currentTarget.checked;
                setForm((current) => ({ ...current, isPublished }));
              }}
              type="checkbox"
            />
            {t("Publier sur le portfolio public")}
          </label>
          {progress !== null && (
            <p className="text-sm" role="status">
              {t("Téléversement")} : {progress} %
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button
              className="border border-[#FFFFFF] text-[#FFFFFF] hover:bg-[#172A46]"
              disabled={busy}
              type="submit"
              variant="plain"
            >
              {busy ? t("Enregistrement…") : t("Enregistrer")}
            </Button>
            <Button
              className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
              disabled={busy}
              onClick={() => {
                setFormOpen(false);
                setEditing(null);
                setSelectedFile(null);
              }}
              type="button"
              variant="plain"
            >
              {t("Annuler")}
            </Button>
          </div>
        </form>
      )}

      {page.status === "ready" && (
        <section className="mt-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-medium">
              {t("Contenus enregistrés")} ({filteredResources.length}/{resources.length})
            </h2>
            <Button
              className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
              onClick={() => setReloadKey((key) => key + 1)}
              type="button"
              variant="plain"
            >
              {t("Actualiser")}
            </Button>
          </div>
          {resources.length > 0 && (
            <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <label className="flex min-h-11 items-center gap-2 border border-[#6B6B6B] px-3 sm:col-span-2">
                <Search aria-hidden="true" className="size-4 shrink-0 text-[#E8E8E8]" />
                <input
                  aria-label={t("Rechercher une ressource")}
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#E8E8E8]"
                  onChange={(event) => setSearch(event.currentTarget.value)}
                  placeholder={t("Nom, thème ou compétence")}
                  type="search"
                  value={search}
                />
              </label>
              {mode === "learning" && (
                <>
                  <select
                    aria-label={t("Filtrer par module")}
                    className="h-11 min-w-0 border border-[#6B6B6B] bg-[#000000] px-3 text-sm text-[#FFFFFF]"
                    onChange={(event) => setModuleFilter(event.currentTarget.value)}
                    value={moduleFilter}
                  >
                    <option value="">{t("Tous les modules")}</option>
                    {modules.map((module) => (
                      <option key={module} value={module}>
                        {module}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={t("Filtrer par thématique")}
                    className="h-11 min-w-0 border border-[#6B6B6B] bg-[#000000] px-3 text-sm text-[#FFFFFF]"
                    onChange={(event) => setTopicFilter(event.currentTarget.value)}
                    value={topicFilter}
                  >
                    <option value="">{t("Toutes les thématiques")}</option>
                    {topics.map((topic) => (
                      <option key={topic} value={topic}>
                        {topic}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={t("Filtrer par compétence")}
                    className="h-11 min-w-0 border border-[#6B6B6B] bg-[#000000] px-3 text-sm text-[#FFFFFF]"
                    onChange={(event) => setCompetencyFilter(event.currentTarget.value)}
                    value={competencyFilter}
                  >
                    <option value="">{t("Toutes les compétences")}</option>
                    {competencies.map((competency) => (
                      <option key={competency} value={competency}>
                        {competency}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          )}
          {resources.length === 0 ? (
            <p className="border border-[#6B6B6B] p-5 text-sm">
              {t("Aucun contenu enregistré. Les données existantes ne sont pas remplacées.")}
            </p>
          ) : filteredResources.length === 0 ? (
            <p className="border border-[#6B6B6B] p-5 text-sm" role="status">
              {t("Aucune ressource ne correspond aux filtres.")}
            </p>
          ) : (
            <>
              <div className="hidden overflow-x-auto border border-[#6B6B6B] md:block">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm text-white">
                  <thead className="!bg-[#242424] text-xs uppercase tracking-wide !text-white">
                    <tr>
                      <th className="px-4 py-3 font-medium text-white">
                        {t("Nom de la ressource")}
                      </th>
                      <th className="px-4 py-3 font-medium text-white">{t("Catégorie")}</th>
                      <th className="px-4 py-3 font-medium text-white">{t("Type de fichier")}</th>
                      <th className="px-4 py-3 font-medium text-white">{t("Date d’ajout")}</th>
                      <th className="px-4 py-3 font-medium text-white">{t("Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#6B6B6B] text-white">
                    {filteredResources.map((resource) => (
                      <tr key={resource.id}>
                        <td className="max-w-[20rem] px-4 py-4">
                          <p className="break-words font-medium">{resource.title.fr}</p>
                          <p className="mt-1 break-words text-xs text-[#E8E8E8]">
                            {resource.title.en}
                          </p>
                          {resource.description?.fr && (
                            <p className="mt-2 line-clamp-2 text-xs text-[#E8E8E8]">
                              {resource.description.fr}
                            </p>
                          )}
                          {(resource.module || resource.topic || resource.competency) && (
                            <p className="mt-1 text-xs text-[#E8E8E8]">
                              {[resource.module, resource.topic, resource.competency]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                          <p className="mt-1 text-xs text-[#E8E8E8]">
                            {t(resource.is_published ? "Publié" : "Brouillon")}
                          </p>
                        </td>
                        <td className="px-4 py-4">
                          {t(getResourceTypeLabel(resource.resource_type))}
                        </td>
                        <td className="px-4 py-4">{t(getResourceFormat(resource))}</td>
                        <td className="whitespace-nowrap px-4 py-4">
                          {addedDateLabel(resource.created_at, language)}
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex flex-wrap gap-x-3 gap-y-2">
                            {resource.signed_url && (
                              <a
                                className="underline underline-offset-4"
                                href={resource.signed_url}
                                rel="noreferrer"
                                target="_blank"
                              >
                                {t("Ouvrir le fichier")}
                              </a>
                            )}
                            {resource.external_url && (
                              <a
                                className="underline underline-offset-4"
                                href={resource.external_url}
                                rel="noreferrer"
                                target="_blank"
                              >
                                {t("Ouvrir le lien")}
                              </a>
                            )}
                            {resource.verification_url && (
                              <a
                                className="underline underline-offset-4"
                                href={resource.verification_url}
                                rel="noreferrer"
                                target="_blank"
                              >
                                {t("Vérifier")}
                              </a>
                            )}
                            <button
                              className="underline underline-offset-4 disabled:opacity-50"
                              disabled={busy}
                              onClick={() => startEdit(resource)}
                              type="button"
                            >
                              {t("Modifier")}
                            </button>
                            <button
                              className="underline underline-offset-4 disabled:opacity-50"
                              disabled={busy}
                              onClick={() => void handleDelete(resource)}
                              type="button"
                            >
                              {t("Supprimer")}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="grid gap-3 md:hidden">
                {filteredResources.map((resource) => (
                  <li className="border border-[#6B6B6B] p-4" key={resource.id}>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="break-words font-medium">{resource.title.fr}</h3>
                      <span className="shrink-0 border border-[#6B6B6B] px-2 py-1 text-xs">
                        {t(resource.is_published ? "Publié" : "Brouillon")}
                      </span>
                    </div>
                    <p className="mt-1 break-words text-sm text-[#E8E8E8]">{resource.title.en}</p>
                    {resource.description?.fr && (
                      <p className="mt-2 line-clamp-2 text-sm text-[#E8E8E8]">
                        {resource.description.fr}
                      </p>
                    )}
                    {(resource.module || resource.topic || resource.competency) && (
                      <p className="mt-2 text-xs text-[#E8E8E8]">
                        {[resource.module, resource.topic, resource.competency]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                    <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
                      <dt className="text-[#E8E8E8]">{t("Catégorie")}</dt>
                      <dd>{t(getResourceTypeLabel(resource.resource_type))}</dd>
                      <dt className="text-[#E8E8E8]">{t("Type de fichier")}</dt>
                      <dd>{t(getResourceFormat(resource))}</dd>
                      <dt className="text-[#E8E8E8]">{t("Date d’ajout")}</dt>
                      <dd>{addedDateLabel(resource.created_at, language)}</dd>
                    </dl>
                    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                      {resource.signed_url && (
                        <a
                          className="underline underline-offset-4"
                          href={resource.signed_url}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {t("Ouvrir le fichier")}
                        </a>
                      )}
                      {resource.external_url && (
                        <a
                          className="underline underline-offset-4"
                          href={resource.external_url}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {t("Ouvrir le lien")}
                        </a>
                      )}
                      {resource.verification_url && (
                        <a
                          className="underline underline-offset-4"
                          href={resource.verification_url}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {t("Vérifier")}
                        </a>
                      )}
                      <button
                        className="underline underline-offset-4 disabled:opacity-50"
                        disabled={busy}
                        onClick={() => startEdit(resource)}
                        type="button"
                      >
                        {t("Modifier")}
                      </button>
                      <button
                        className="underline underline-offset-4 disabled:opacity-50"
                        disabled={busy}
                        onClick={() => void handleDelete(resource)}
                        type="button"
                      >
                        {t("Supprimer")}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </section>
  );
}
