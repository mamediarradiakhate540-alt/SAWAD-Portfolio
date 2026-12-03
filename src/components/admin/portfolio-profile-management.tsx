import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminLanguage } from "@/components/admin/admin-language";
import {
  clonePortfolioCmsDocument,
  defaultPortfolioCmsDocument,
} from "@/lib/portfolio-cms-defaults";
import {
  makePortfolioMediaReference,
  parsePortfolioMediaReference,
} from "@/lib/portfolio-cms-types";
import type { Language, LocalizedText } from "@/lib/portfolio";
import type { PortfolioCmsDocument } from "@/lib/portfolio-cms-types";
import {
  getAdminPortfolioContent,
  publishAdminPortfolioContent,
  saveAdminPortfolioContent,
} from "@/lib/supabase/portfolio-content-functions";
import {
  getAdminPortfolioMediaBucket,
  listAdminPortfolioMediaLibrary,
  listAdminProjects,
  type AdminPortfolioMediaLibraryItem,
  type AdminProjectListItem,
} from "@/lib/supabase/admin-project-functions";
import { getPortfolioMediaKind, validatePortfolioMediaFile } from "@/lib/supabase/media-storage";
import { uploadAndCreateAdminMedia } from "@/lib/supabase/media-upload-client";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      document: PortfolioCmsDocument;
      published: PortfolioCmsDocument | null;
      updatedAt: string | null;
      dirty: boolean;
      mediaItems: AdminPortfolioMediaLibraryItem[];
      mediaError: string;
      projects: AdminProjectListItem[];
      projectsError: string;
      notice: { kind: "success" | "error"; message: string } | null;
    };

type ProfileAssetRole = "profile_photo" | "cv";

function updateLocalizedText(
  current: LocalizedText,
  language: Language,
  value: string,
): LocalizedText {
  return { ...current, [language]: value };
}

function readLabel(value: unknown): string {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return "";
  const localized = value as Record<string, unknown>;
  return typeof localized["fr"] === "string" ? localized["fr"] : "";
}

function profileAssetUrl(
  value: string,
  role: ProfileAssetRole,
  mediaItems: AdminPortfolioMediaLibraryItem[],
): string | null {
  const mediaId = parsePortfolioMediaReference(value);
  if (mediaId) {
    const asset = mediaItems.find((item) => item.media.id === mediaId);
    if (!asset || asset.media.role !== role) return null;
    return asset.media.signed_url;
  }
  return value;
}

export function PortfolioProfileManagement() {
  const { t } = useAdminLanguage();
  const [state, setState] = useState<State>({ status: "loading" });
  const [saving, setSaving] = useState(false);
  const [uploadingRole, setUploadingRole] = useState<ProfileAssetRole | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    void Promise.all([
      getAdminPortfolioContent(),
      listAdminPortfolioMediaLibrary(),
      listAdminProjects(),
    ])
      .then(([contentResult, mediaResult, projectResult]) => {
        if (!active) return;
        if (!contentResult.ok) {
          setState({ status: "error", message: contentResult.message });
          return;
        }
        setState({
          status: "ready",
          document: clonePortfolioCmsDocument(contentResult.draft ?? defaultPortfolioCmsDocument),
          published: contentResult.published,
          updatedAt: contentResult.updatedAt,
          dirty: false,
          mediaItems: mediaResult.ok ? mediaResult.items : [],
          mediaError: mediaResult.ok ? "" : mediaResult.message,
          projects: projectResult.ok ? projectResult.projects : [],
          projectsError: projectResult.ok ? "" : projectResult.message,
          notice: null,
        });
      })
      .catch(() => {
        if (active) {
          setState({
            status: "error",
            message: "Les informations du profil n’ont pas pu être chargées depuis Supabase.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  function editDocument(update: (document: PortfolioCmsDocument) => PortfolioCmsDocument) {
    setState((current) =>
      current.status === "ready"
        ? { ...current, document: update(current.document), dirty: true, notice: null }
        : current,
    );
  }

  async function saveDraft(): Promise<boolean> {
    if (state.status !== "ready") return false;
    setSaving(true);
    try {
      const result = await saveAdminPortfolioContent({
        data: { content: state.document },
      });
      if (!result.ok) {
        setState((current) =>
          current.status === "ready"
            ? { ...current, notice: { kind: "error", message: result.message } }
            : current,
        );
        return false;
      }
      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              updatedAt: result.updatedAt,
              dirty: false,
              notice: {
                kind: "success",
                message: "Le brouillon du profil est enregistré dans Supabase.",
              },
            }
          : current,
      );
      return true;
    } catch {
      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              notice: {
                kind: "error",
                message: "Supabase n’a pas confirmé l’enregistrement du profil.",
              },
            }
          : current,
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await saveDraft();
  }

  async function publishProfile() {
    if (state.status !== "ready" || saving || uploadingRole) return;
    if ((state.dirty || !state.updatedAt) && !(await saveDraft())) return;
    setSaving(true);
    try {
      const result = await publishAdminPortfolioContent();
      if (!result.ok) {
        setState((current) =>
          current.status === "ready"
            ? { ...current, notice: { kind: "error", message: result.message } }
            : current,
        );
        return;
      }
      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              published: current.document,
              updatedAt: result.updatedAt,
              dirty: false,
              notice: {
                kind: "success",
                message: "Le profil est publié. Les visiteurs verront ces informations.",
              },
            }
          : current,
      );
    } catch {
      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              notice: { kind: "error", message: "La publication du profil a échoué." },
            }
          : current,
      );
    } finally {
      setSaving(false);
    }
  }

  async function uploadProfileAsset(file: File | undefined, role: ProfileAssetRole) {
    if (!file || state.status !== "ready" || uploadingRole) return;
    const publishedProject = state.projects.find((project) => project.status === "published");
    if (!publishedProject) {
      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              notice: {
                kind: "error",
                message:
                  "Un projet publié est nécessaire pour rendre un fichier de profil visible avec le bucket privé.",
              },
            }
          : current,
      );
      return;
    }
    const expectedKind = role === "profile_photo" ? "image" : "pdf";
    if (getPortfolioMediaKind(file.type) !== expectedKind) {
      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              notice: {
                kind: "error",
                message:
                  role === "profile_photo"
                    ? "Choisissez une image pour le portrait."
                    : "Choisissez un fichier PDF pour le CV.",
              },
            }
          : current,
      );
      return;
    }

    setUploadingRole(role);
    setUploadProgress(0);
    try {
      const bucketResult = await getAdminPortfolioMediaBucket();
      if (!bucketResult.ok) {
        const message =
          bucketResult.code === "permission_denied"
            ? "Accès Storage refusé. Vérifiez la session Admin et les politiques Supabase."
            : `Le bucket sawad-portfolio-media n’est pas prêt (${bucketResult.code}).`;
        throw new Error(
          bucketResult.message ? `${message} Détail Supabase : ${bucketResult.message}` : message,
        );
      }
      const validationError = validatePortfolioMediaFile(file, bucketResult.fileSizeLimit);
      if (validationError) throw new Error(validationError);
      if (bucketResult.allowedMimeTypes && !bucketResult.allowedMimeTypes.includes(file.type)) {
        throw new Error(`Le format ${file.type} n’est pas autorisé dans le bucket.`);
      }
      const sortOrder = state.mediaItems.filter(
        (item) => item.projectId === publishedProject.id,
      ).length;
      const media = await uploadAndCreateAdminMedia({
        projectId: publishedProject.id,
        file,
        role,
        sortOrder,
        bucket: bucketResult,
        label: {
          fr: role === "profile_photo" ? "Photo de profil" : "CV",
          en: role === "profile_photo" ? "Profile photo" : "CV",
        },
        altText:
          role === "profile_photo"
            ? { fr: "Portrait professionnel", en: "Professional portrait" }
            : null,
        onProgress: setUploadProgress,
      });
      const field = role === "profile_photo" ? "portrait" : "cv";
      editDocument((document) => ({
        ...document,
        site: {
          ...document.site,
          media: {
            ...document.site.media,
            [field]: makePortfolioMediaReference(media.id),
          },
        },
      }));

      const libraryResult = await listAdminPortfolioMediaLibrary();
      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              mediaItems: libraryResult.ok ? libraryResult.items : current.mediaItems,
              mediaError: libraryResult.ok ? "" : libraryResult.message,
              notice: {
                kind: libraryResult.ok ? "success" : "error",
                message: libraryResult.ok
                  ? `${role === "profile_photo" ? "La photo" : "Le CV"} est téléversé et ajouté au brouillon du profil. Enregistrez puis publiez pour le rendre visible.`
                  : `Le fichier est téléversé, mais son aperçu n’a pas pu être renouvelé : ${libraryResult.message}`,
              },
            }
          : current,
      );
    } catch (error) {
      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              notice: {
                kind: "error",
                message:
                  error instanceof Error ? error.message : "Le fichier n’a pas pu être téléversé.",
              },
            }
          : current,
      );
    } finally {
      setUploadingRole(null);
      setUploadProgress(0);
    }
  }

  if (state.status === "loading") {
    return (
      <p className="border border-[#6B6B6B] p-5 text-sm" role="status">
        {t("Chargement du profil…")}
      </p>
    );
  }
  if (state.status === "error") {
    return (
      <section>
        <h1 className="text-3xl font-semibold">{t("Mon profil")}</h1>
        <p className="mt-6 border border-[#6B6B6B] p-5 text-sm" role="alert">
          {t(state.message)}
        </p>
        <Button
          className="mt-4 border border-[#6B6B6B] text-[#FFFFFF]"
          onClick={() => setReloadKey((key) => key + 1)}
          type="button"
          variant="plain"
        >
          {t("Réessayer")}
        </Button>
      </section>
    );
  }

  const { document } = state;
  const selectedPhoto = profileAssetUrl(
    document.site.media.portrait,
    "profile_photo",
    state.mediaItems,
  );
  const selectedCv = profileAssetUrl(document.site.media.cv, "cv", state.mediaItems);
  const canPublish =
    state.dirty ||
    state.published === null ||
    JSON.stringify(state.published) !== JSON.stringify(document);

  return (
    <section>
      <p className="text-xs uppercase tracking-[0.16em] text-[#E8E8E8]">{t("Profil public")}</p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">{t("Mon profil")}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#E8E8E8]">
            {t(
              "Ces données utilisent le CMS existant. Enregistrez le brouillon puis publiez-le pour les rendre visibles.",
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            className="border border-[#6B6B6B] text-[#FFFFFF]"
            disabled={saving || uploadingRole !== null || !state.dirty}
            form="portfolio-profile-form"
            type="submit"
            variant="plain"
          >
            {t("Enregistrer le brouillon")}
          </Button>
          <Button
            className="bg-[#000000] text-[#FFFFFF]"
            disabled={saving || Boolean(uploadingRole) || !canPublish}
            onClick={() => void publishProfile()}
            type="button"
            variant="editorial"
          >
            {t("Publier le profil")}
          </Button>
        </div>
      </div>

      <form
        className="mt-6 grid gap-6"
        id="portfolio-profile-form"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <fieldset className="grid gap-6" disabled={saving || Boolean(uploadingRole)}>
          <section className="grid gap-5 border border-[#6B6B6B] p-5 sm:p-6">
            <div>
              <h2 className="text-xl font-medium">{t("Identité et titre professionnel")}</h2>
              <p className="mt-1 text-sm text-[#E8E8E8]">
                {t("Affichés sur l’accueil du portfolio.")}
              </p>
            </div>
            <LocalizedTextFields
              label={t("Prénom")}
              onChange={(value) =>
                editDocument((current) => ({
                  ...current,
                  pages: {
                    ...current.pages,
                    fr: {
                      ...current.pages.fr,
                      home: { ...current.pages.fr.home, firstName: value.fr },
                    },
                    en: {
                      ...current.pages.en,
                      home: { ...current.pages.en.home, firstName: value.en },
                    },
                  },
                }))
              }
              value={{ fr: document.pages.fr.home.firstName, en: document.pages.en.home.firstName }}
            />
            <LocalizedTextFields
              label={t("Nom")}
              onChange={(value) =>
                editDocument((current) => ({
                  ...current,
                  pages: {
                    ...current.pages,
                    fr: {
                      ...current.pages.fr,
                      home: { ...current.pages.fr.home, lastName: value.fr },
                    },
                    en: {
                      ...current.pages.en,
                      home: { ...current.pages.en.home, lastName: value.en },
                    },
                  },
                }))
              }
              value={{ fr: document.pages.fr.home.lastName, en: document.pages.en.home.lastName }}
            />
            <LocalizedTextFields
              label={t("Titre professionnel")}
              onChange={(value) =>
                editDocument((current) => ({
                  ...current,
                  pages: {
                    ...current.pages,
                    fr: { ...current.pages.fr, home: { ...current.pages.fr.home, role: value.fr } },
                    en: { ...current.pages.en, home: { ...current.pages.en.home, role: value.en } },
                  },
                }))
              }
              value={{ fr: document.pages.fr.home.role, en: document.pages.en.home.role }}
              required
            />
          </section>

          <section className="grid gap-5 border border-[#6B6B6B] p-5 sm:p-6">
            <div>
              <h2 className="text-xl font-medium">{t("Présentation et biographie")}</h2>
              <p className="mt-1 text-sm text-[#E8E8E8]">
                {t("La présentation est affichée sur l’accueil et la page À propos.")}
              </p>
            </div>
            <LocalizedTextFields
              label={t("Présentation de l’accueil")}
              multiline
              onChange={(value) =>
                editDocument((current) => ({
                  ...current,
                  pages: {
                    ...current.pages,
                    fr: {
                      ...current.pages.fr,
                      home: { ...current.pages.fr.home, introduction: value.fr },
                    },
                    en: {
                      ...current.pages.en,
                      home: { ...current.pages.en.home, introduction: value.en },
                    },
                  },
                }))
              }
              value={{
                fr: document.pages.fr.home.introduction,
                en: document.pages.en.home.introduction,
              }}
            />
            <LocalizedTextFields
              label={t("Biographie (un paragraphe par ligne vide)")}
              multiline
              onChange={(value) =>
                editDocument((current) => ({
                  ...current,
                  pages: {
                    ...current.pages,
                    fr: {
                      ...current.pages.fr,
                      about: {
                        ...current.pages.fr.about,
                        paragraphs: value.fr
                          .split(/\n\s*\n/)
                          .map((text) => text.trim())
                          .filter(Boolean),
                      },
                    },
                    en: {
                      ...current.pages.en,
                      about: {
                        ...current.pages.en.about,
                        paragraphs: value.en
                          .split(/\n\s*\n/)
                          .map((text) => text.trim())
                          .filter(Boolean),
                      },
                    },
                  },
                }))
              }
              value={{
                fr: document.pages.fr.about.paragraphs.join("\n\n"),
                en: document.pages.en.about.paragraphs.join("\n\n"),
              }}
            />
          </section>

          <section className="grid gap-5 border border-[#6B6B6B] p-5 sm:p-6">
            <div>
              <h2 className="text-xl font-medium">{t("Photo et CV")}</h2>
              <p className="mt-1 text-sm text-[#E8E8E8]">
                {t(
                  "Les fichiers privés sont référencés dans le CMS et leurs liens sont renouvelés à chaque lecture publique.",
                )}
              </p>
            </div>
            <ProfileAssetField
              accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
              currentValue={document.site.media.portrait}
              label="Photo de profil"
              onChangeUrl={(value) =>
                editDocument((current) => ({
                  ...current,
                  site: { ...current.site, media: { ...current.site.media, portrait: value } },
                }))
              }
              onUpload={(file) => void uploadProfileAsset(file, "profile_photo")}
              previewUrl={selectedPhoto}
              signedAssets={state.mediaItems.filter((item) => item.media.role === "profile_photo")}
              uploading={uploadingRole === "profile_photo"}
            />
            <ProfileAssetField
              accept="application/pdf"
              currentValue={document.site.media.cv}
              label="CV (PDF)"
              onChangeUrl={(value) =>
                editDocument((current) => ({
                  ...current,
                  site: { ...current.site, media: { ...current.site.media, cv: value } },
                }))
              }
              onUpload={(file) => void uploadProfileAsset(file, "cv")}
              previewUrl={selectedCv}
              signedAssets={state.mediaItems.filter((item) => item.media.role === "cv")}
              uploading={uploadingRole === "cv"}
            />
            {uploadingRole && (
              <div className="grid gap-2" role="status" aria-live="polite">
                <div className="flex justify-between text-sm">
                  <span>
                    {uploadingRole === "profile_photo"
                      ? t("Téléversement de la photo")
                      : t("Téléversement du CV")}
                  </span>
                  <span>{uploadProgress}%</span>
                </div>
                <progress
                  className="h-2 w-full accent-[#172A46]"
                  max={100}
                  value={uploadProgress}
                />
              </div>
            )}
            {state.mediaError && (
              <p className="text-sm text-red-600" role="alert">
                {state.mediaError}
              </p>
            )}
            {state.projectsError && (
              <p className="text-sm text-red-600" role="alert">
                {state.projectsError}
              </p>
            )}
          </section>

          <section className="grid gap-5 border border-[#6B6B6B] p-5 sm:p-6">
            <div>
              <h2 className="text-xl font-medium">{t("Coordonnées et réseaux sociaux")}</h2>
              <p className="mt-1 text-sm text-[#E8E8E8]">
                {t("Les coordonnées actives sont visibles dans la rubrique Contact publique.")}
              </p>
            </div>
            <label className="grid max-w-xl gap-2 text-sm">
              {t("E-mail professionnel")}
              <Input
                autoComplete="email"
                maxLength={320}
                onChange={(event) => {
                  const email = event.currentTarget.value;
                  editDocument((current) => ({
                    ...current,
                    site: { ...current.site, contact: { ...current.site.contact, email } },
                  }));
                }}
                required
                type="email"
                value={document.site.contact.email}
              />
            </label>
            <label className="grid max-w-xl gap-2 text-sm">
              {t("Numéro WhatsApp")}
              <Input
                maxLength={40}
                onChange={(event) => {
                  const whatsappNumber = event.currentTarget.value;
                  editDocument((current) => ({
                    ...current,
                    site: { ...current.site, contact: { ...current.site.contact, whatsappNumber } },
                  }));
                }}
                value={document.site.contact.whatsappNumber}
              />
            </label>
            <div className="grid gap-4">
              {document.site.socialProfiles.map((profile, index) => (
                <div
                  className="grid gap-3 border-t border-[#6B6B6B] pt-4 sm:grid-cols-2"
                  key={profile.id}
                >
                  <label className="grid gap-2 text-sm">
                    {t("Nom du réseau")}
                    <Input
                      onChange={(event) => {
                        const label = event.currentTarget.value;
                        editDocument((current) => ({
                          ...current,
                          site: {
                            ...current.site,
                            socialProfiles: current.site.socialProfiles.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, label } : item,
                            ),
                          },
                        }));
                      }}
                      value={profile.label}
                    />
                  </label>
                  <label className="grid gap-2 text-sm">
                    URL
                    <Input
                      onChange={(event) => {
                        const href = event.currentTarget.value;
                        editDocument((current) => ({
                          ...current,
                          site: {
                            ...current.site,
                            socialProfiles: current.site.socialProfiles.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, href } : item,
                            ),
                          },
                        }));
                      }}
                      type="url"
                      value={profile.href}
                    />
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      checked={profile.is_active}
                      onChange={(event) => {
                        const isActive = event.currentTarget.checked;
                        editDocument((current) => ({
                          ...current,
                          site: {
                            ...current.site,
                            socialProfiles: current.site.socialProfiles.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, is_active: isActive } : item,
                            ),
                          },
                        }));
                      }}
                      type="checkbox"
                    />
                    {t("Afficher ce lien sur le portfolio public")}
                  </label>
                </div>
              ))}
            </div>
          </section>
        </fieldset>
      </form>

      <section className="mt-6 border border-[#6B6B6B] p-5 sm:p-6">
        <h2 className="text-xl font-medium"> {t("Aperçu du profil public")}</h2>
        <div className="mt-4 grid gap-5 sm:grid-cols-[12rem_minmax(0,1fr)]">
          {selectedPhoto ? (
            <img
              alt={document.pages.fr.home.photoAlt}
              className="aspect-square w-full max-w-48 border border-[#6B6B6B] object-cover"
              src={selectedPhoto}
            />
          ) : (
            <p className="flex aspect-square max-w-48 items-center justify-center border border-[#6B6B6B] p-4 text-sm">
              {t("Aperçu photo indisponible")}
            </p>
          )}
          <div className="grid content-start gap-2">
            <h3 className="text-2xl font-semibold">
              {document.pages.fr.home.firstName} {document.pages.fr.home.lastName}
            </h3>
            <p className="text-sm text-[#6B6B6B]">{document.pages.fr.home.role}</p>
            <p className="max-w-2xl text-sm leading-6">{document.pages.fr.home.introduction}</p>
            <a
              className="mt-2 w-fit underline"
              href={selectedCv ?? "#"}
              target="_blank"
              rel="noreferrer"
            >
              {t(selectedCv ? "Consulter le CV" : "Aperçu du CV indisponible")}
            </a>
            <a className="w-fit underline" href={`mailto:${document.site.contact.email}`}>
              {document.site.contact.email}
            </a>
          </div>
        </div>
      </section>

      {state.notice && (
        <p
          className={`mt-5 border border-[#6B6B6B] p-4 text-sm ${state.notice.kind === "error" ? "text-red-600" : "text-[#000000]"}`}
          role={state.notice.kind === "error" ? "alert" : "status"}
        >
          {t(state.notice.message)}
        </p>
      )}
    </section>
  );
}

function LocalizedTextFields({
  label,
  value,
  onChange,
  multiline = false,
  required = false,
}: {
  label: string;
  value: LocalizedText;
  onChange: (value: LocalizedText) => void;
  multiline?: boolean;
  required?: boolean;
}) {
  const { t } = useAdminLanguage();
  return (
    <fieldset className="grid gap-3">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="grid gap-4 md:grid-cols-2">
        {(["fr", "en"] as const).map((language) => (
          <label className="grid gap-2 text-sm" key={language}>
            {t(language === "fr" ? "Français" : "English")}
            {multiline ? (
              <textarea
                className="min-h-24 border border-[#6B6B6B] bg-black p-3 text-white"
                onChange={(event) => {
                  const text = event.currentTarget.value;
                  onChange(updateLocalizedText(value, language, text));
                }}
                required={required}
                value={value[language]}
              />
            ) : (
              <Input
                onChange={(event) => {
                  const text = event.currentTarget.value;
                  onChange(updateLocalizedText(value, language, text));
                }}
                required={required}
                value={value[language]}
              />
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ProfileAssetField({
  accept,
  currentValue,
  label,
  onChangeUrl,
  onUpload,
  previewUrl,
  signedAssets,
  uploading,
}: {
  accept: string;
  currentValue: string;
  label: string;
  onChangeUrl: (value: string) => void;
  onUpload: (file: File | undefined) => void;
  previewUrl: string | null;
  signedAssets: AdminPortfolioMediaLibraryItem[];
  uploading: boolean;
}) {
  const { t } = useAdminLanguage();
  const referenceId = parsePortfolioMediaReference(currentValue);
  return (
    <div className="grid gap-3 border-t border-[#6B6B6B] pt-4">
      <h3 className="font-medium">{t(label)}</h3>
      {previewUrl && label.startsWith("Photo") ? (
        <img
          alt={t("Aperçu du portrait")}
          className="aspect-square w-36 border border-[#6B6B6B] object-cover"
          src={previewUrl}
        />
      ) : previewUrl && referenceId ? (
        <p className="text-sm">
          {t("Fichier signé prêt.")}{" "}
          <a className="underline" href={previewUrl} rel="noreferrer" target="_blank">
            {t("Ouvrir le fichier")}
          </a>
        </p>
      ) : null}
      {referenceId ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs text-[#6B6B6B]">{t("Média privé lié par référence CMS.")}</p>
          <Button
            className="border border-[#6B6B6B] text-[#FFFFFF]"
            onClick={() =>
              onChangeUrl(
                defaultPortfolioCmsDocument.site.media[
                  label.startsWith("Photo") ? "portrait" : "cv"
                ],
              )
            }
            type="button"
            variant="plain"
          >
            {t("Restaurer le fichier par défaut")}
          </Button>
        </div>
      ) : (
        <label className="grid max-w-xl gap-2 text-sm">
          {t("URL actuelle")}
          <Input
            onChange={(event) => {
              const url = event.currentTarget.value;
              onChangeUrl(url);
            }}
            type="url"
            value={currentValue}
          />
        </label>
      )}
      <label className="grid max-w-xl gap-2 text-sm">
        {t("Utiliser un fichier déjà téléversé")}
        <select
          className="min-h-11 border border-[#6B6B6B] bg-black px-3 text-white"
          onChange={(event) => {
            const id = event.currentTarget.value;
            if (id) onChangeUrl(makePortfolioMediaReference(id));
          }}
          value={referenceId ?? ""}
        >
          <option value="">{t("Sélectionner un média")}</option>
          {signedAssets.map((item) => (
            <option key={item.media.id} value={item.media.id}>
              {readLabel(item.media.label) ||
                (typeof item.media.metadata["original_name"] === "string"
                  ? item.media.metadata["original_name"]
                  : item.media.object_path)}
            </option>
          ))}
        </select>
      </label>
      <label className="grid max-w-xl gap-2 text-sm">
        {t("Téléverser depuis l’ordinateur")}
        <Input
          accept={accept}
          disabled={uploading}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            onUpload(file);
            event.currentTarget.value = "";
          }}
          type="file"
        />
      </label>
    </div>
  );
}
