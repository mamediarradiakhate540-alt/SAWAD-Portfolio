import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Save, Send, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PortfolioSiteAssetFieldInput } from "@/components/admin/portfolio-site-asset-field";
import { useAdminLanguage } from "@/components/admin/admin-language";
import {
  clonePortfolioCmsDocument,
  defaultPortfolioCmsDocument,
} from "@/lib/portfolio-cms-defaults";
import {
  getAdminPortfolioContent,
  publishAdminPortfolioContent,
  saveAdminPortfolioContent,
} from "@/lib/supabase/portfolio-content-functions";
import type { Language, LocalizedText } from "@/lib/portfolio";
import type {
  PortfolioCmsDocument,
  PortfolioCmsMediaField,
} from "@/lib/portfolio-cms-types";

export type PortfolioCmsSection =
  "home" | "about" | "skills" | "background" | "contact" | "settings";
type PortfolioCmsMediaPreviews = Partial<Record<PortfolioCmsMediaField, string>>;

type CmsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      document: PortfolioCmsDocument;
      published: PortfolioCmsDocument | null;
      mediaPreviewUrls: PortfolioCmsMediaPreviews;
      updatedAt: string | null;
      dirty: boolean;
      notice: { kind: "success" | "error"; message: string } | null;
    };

type SkillTool = PortfolioCmsDocument["pages"]["fr"]["skills"]["tools"][number];

const sectionTitles: Record<PortfolioCmsSection, string> = {
  home: "Accueil",
  about: "À propos",
  skills: "Compétences",
  background: "Formation",
  contact: "Contact et réseaux sociaux",
  settings: "Paramètres du site",
};

const navigationIds = ["home", "about", "skills", "projects", "background", "contact"] as const;

function updatePageSection<K extends keyof PortfolioCmsDocument["pages"]["fr"]>(
  document: PortfolioCmsDocument,
  language: Language,
  section: K,
  update: (value: PortfolioCmsDocument["pages"]["fr"][K]) => PortfolioCmsDocument["pages"]["fr"][K],
): PortfolioCmsDocument {
  return {
    ...document,
    pages: {
      ...document.pages,
      [language]: {
        ...document.pages[language],
        [section]: update(document.pages[language][section]),
      },
    },
  };
}

export function PortfolioContentManagement({ section }: { section: PortfolioCmsSection }) {
  const { language, t } = useAdminLanguage();
  const [state, setState] = useState<CmsState>({ status: "loading" });
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });

    void getAdminPortfolioContent()
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setState({ status: "error", message: result.message });
          return;
        }
        setState({
          status: "ready",
          document: clonePortfolioCmsDocument(result.draft ?? defaultPortfolioCmsDocument),
          published: result.published,
          mediaPreviewUrls: result.mediaPreviewUrls,
          updatedAt: result.updatedAt,
          dirty: false,
          notice: null,
        });
      })
      .catch(() => {
        if (active) {
          setState({
            status: "error",
            message: "La requête Admin n’a pas pu lire le contenu éditorial Supabase.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  function edit(update: (document: PortfolioCmsDocument) => PortfolioCmsDocument) {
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
      const reloaded = await getAdminPortfolioContent();
      if (!reloaded.ok) {
        setState((current) =>
          current.status === "ready"
            ? { ...current, notice: { kind: "error", message: reloaded.message } }
            : current,
        );
        return false;
      }
      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              document: clonePortfolioCmsDocument(reloaded.draft ?? current.document),
              published: reloaded.published,
              mediaPreviewUrls: reloaded.mediaPreviewUrls,
              dirty: false,
              updatedAt: result.updatedAt,
              notice: { kind: "success", message: "Brouillon enregistré dans Supabase." },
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
                message: "L’enregistrement du brouillon a échoué avant la réponse de Supabase.",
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

  async function publish() {
    if (state.status !== "ready" || saving) return;
    const saved = state.dirty || !state.updatedAt ? await saveDraft() : true;
    if (!saved) return;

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
      const reloaded = await getAdminPortfolioContent();
      if (!reloaded.ok) {
        setState((current) =>
          current.status === "ready"
            ? { ...current, notice: { kind: "error", message: reloaded.message } }
            : current,
        );
        return;
      }
      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              document: clonePortfolioCmsDocument(reloaded.draft ?? current.document),
              published: reloaded.published,
              mediaPreviewUrls: reloaded.mediaPreviewUrls,
              dirty: false,
              updatedAt: result.updatedAt,
              notice: {
                kind: "success",
                message: "Contenu publié. Le site public le chargera à sa prochaine visite.",
              },
            }
          : current,
      );
    } catch {
      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              notice: { kind: "error", message: "La publication du contenu a échoué." },
            }
          : current,
      );
    } finally {
      setSaving(false);
    }
  }

  if (state.status === "loading") {
    return (
      <p className="border border-[#6B6B6B] p-5 text-sm" role="status">
        {t("Chargement du contenu éditorial…")}
      </p>
    );
  }
  if (state.status === "error") {
    return (
      <section>
        <SectionIntro section={section} />
        <div className="mt-6 border border-[#6B6B6B] p-5" role="alert">
          <p>{t(state.message)}</p>
          <Button
            className="mt-4 border border-[#6B6B6B] text-white hover:bg-[#172A46]"
            onClick={() => setReloadKey((key) => key + 1)}
            type="button"
            variant="plain"
          >
            {t("Réessayer")}
          </Button>
        </div>
      </section>
    );
  }

  const statusLabel = state.dirty
    ? "Modifications non enregistrées"
    : state.published && !sameContent(state.document, state.published)
      ? "Brouillon enregistré — une version publiée reste visible sur le site"
      : state.published
        ? "Brouillon et version publiée à jour"
        : "Aucune version CMS publiée — le site garde son contenu statique actuel";

  return (
    <section>
      <SectionIntro section={section} />
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border border-[#6B6B6B] p-4">
        <p className="text-sm text-[#E8E8E8]" role="status">
          {t(statusLabel)}
        </p>
        {state.updatedAt && (
          <p className="text-xs text-[#6B6B6B]">
            {t("Dernier brouillon")} : {formatDate(state.updatedAt, language)}
          </p>
        )}
      </div>

      <form className="mt-6 grid gap-6" onSubmit={(event) => void handleSubmit(event)}>
        <fieldset className="grid gap-6" disabled={saving}>
          <ContentEditor
            document={state.document}
            edit={edit}
            mediaPreviewUrls={state.mediaPreviewUrls}
            section={section}
          />
        </fieldset>
        <div className="flex flex-wrap items-center justify-between gap-3 border border-[#6B6B6B] bg-white p-3">
          <Button
            className="border border-[#6B6B6B] text-white hover:bg-[#172A46]"
            onClick={() => setPreviewing((value) => !value)}
            type="button"
            variant="plain"
          >
            {previewing ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            {t(previewing ? "Fermer l’aperçu" : "Prévisualiser")}
          </Button>
          <div className="flex flex-wrap gap-3">
            <Button
              className="border border-[#6B6B6B] text-white hover:bg-[#172A46]"
              disabled={saving || !state.dirty}
              type="submit"
              variant="plain"
            >
              <Save aria-hidden="true" />
              {saving ? t("Enregistrement…") : t("Enregistrer le brouillon")}
            </Button>
            <Button
              className="bg-white text-black hover:bg-[#E8E8E8]"
              disabled={
                saving ||
                (!state.dirty &&
                  state.published !== null &&
                  sameContent(state.document, state.published))
              }
              onClick={() => void publish()}
              type="button"
              variant="editorial"
            >
              <Send aria-hidden="true" />
              {saving ? t("Publication…") : t("Publier")}
            </Button>
          </div>
        </div>
        {state.notice && (
          <p
            className={`border border-[#6B6B6B] p-4 text-sm ${state.notice.kind === "error" ? "text-[#E8E8E8]" : "text-white"}`}
            role={state.notice.kind === "error" ? "alert" : "status"}
          >
            {t(state.notice.message)}
          </p>
        )}
      </form>

      {previewing && <ContentPreview document={state.document} section={section} />}
    </section>
  );
}

function SectionIntro({ section }: { section: PortfolioCmsSection }) {
  const { t } = useAdminLanguage();
  return (
    <>
      <p className="text-xs uppercase tracking-[0.16em] text-[#E8E8E8]">{t("Contenu éditorial")}</p>
      <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">{t(sectionTitles[section])}</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-[#E8E8E8]">
        {t(
          "Modifiez le contenu français et anglais. Les changements sont enregistrés en brouillon; seule l’action Publier les rend visibles sur le portfolio public.",
        )}
      </p>
    </>
  );
}

function ContentEditor({
  document,
  edit,
  mediaPreviewUrls,
  section,
}: {
  document: PortfolioCmsDocument;
  edit: (update: (document: PortfolioCmsDocument) => PortfolioCmsDocument) => void;
  mediaPreviewUrls: PortfolioCmsMediaPreviews;
  section: PortfolioCmsSection;
}) {
  const { t } = useAdminLanguage();
  if (section === "home") {
    return <HomeEditor document={document} edit={edit} />;
  }
  if (section === "about") {
    return <AboutEditor document={document} edit={edit} />;
  }
  if (section === "skills") {
    return <SkillsEditor document={document} edit={edit} />;
  }
  if (section === "background") {
    return <BackgroundEditor document={document} edit={edit} />;
  }
  if (section === "contact") {
    return <ContactEditor document={document} edit={edit} />;
  }
  return (
    <SettingsEditor
      document={document}
      edit={edit}
      mediaPreviewUrls={mediaPreviewUrls}
    />
  );
}

function HomeEditor({
  document,
  edit,
}: {
  document: PortfolioCmsDocument;
  edit: (update: (document: PortfolioCmsDocument) => PortfolioCmsDocument) => void;
}) {
  const fields: Array<{
    key: keyof PortfolioCmsDocument["pages"]["fr"]["home"];
    label: string;
    multiline?: boolean;
  }> = [
    { key: "role", label: "Fonction / rôle" },
    { key: "introduction", label: "Introduction du hero", multiline: true },
    { key: "signature", label: "Signature SAWĀD" },
    { key: "photoAlt", label: "Texte alternatif du portrait" },
    { key: "projectsCta", label: "Lien vers les projets" },
    { key: "contactCta", label: "Lien vers le contact" },
    { key: "cvViewCta", label: "Lien de consultation du CV" },
    { key: "cvCta", label: "Lien de téléchargement du CV" },
    { key: "cvViewerTitle", label: "Titre du lecteur de CV" },
    { key: "cvViewerDescription", label: "Description du lecteur de CV", multiline: true },
    { key: "introEyebrow", label: "Surtitre de présentation" },
    { key: "introTitle", label: "Titre de présentation" },
    { key: "introMutedTitle", label: "Sous-titre de présentation" },
    { key: "introBody", label: "Texte de présentation longue", multiline: true },
    { key: "aboutLink", label: "Lien vers À propos" },
    { key: "selectionEyebrow", label: "Surtitre des projets sélectionnés" },
    { key: "selectionTitle", label: "Titre des projets sélectionnés" },
    { key: "allProjects", label: "Lien vers tous les projets" },
    { key: "skillsEyebrow", label: "Surtitre des compétences" },
  ];

  return (
    <EditorCard title="Identité et accueil">
      <LocalizedInput
        label="Prénom affiché"
        value={{ fr: document.pages.fr.home.firstName, en: document.pages.en.home.firstName }}
        onChange={(value) =>
          edit((current) =>
            updatePageSection(
              updatePageSection(current, "fr", "home", (home) => ({
                ...home,
                firstName: value.fr,
              })),
              "en",
              "home",
              (home) => ({ ...home, firstName: value.en }),
            ),
          )
        }
      />
      <LocalizedInput
        label="Nom affiché"
        value={{ fr: document.pages.fr.home.lastName, en: document.pages.en.home.lastName }}
        onChange={(value) =>
          edit((current) =>
            updatePageSection(
              updatePageSection(current, "fr", "home", (home) => ({ ...home, lastName: value.fr })),
              "en",
              "home",
              (home) => ({ ...home, lastName: value.en }),
            ),
          )
        }
      />
      {fields.map((field) => (
        <PageLocalizedField
          document={document}
          edit={edit}
          key={field.key}
          label={field.label}
          page="home"
          property={field.key}
          {...(field.multiline === undefined ? {} : { multiline: field.multiline })}
        />
      ))}
    </EditorCard>
  );
}

function AboutEditor({
  document,
  edit,
}: {
  document: PortfolioCmsDocument;
  edit: (update: (document: PortfolioCmsDocument) => PortfolioCmsDocument) => void;
}) {
  return (
    <EditorCard title="À propos">
      <PageLocalizedField
        document={document}
        edit={edit}
        label="Titre"
        page="about"
        property="title"
      />
      <PageLocalizedField
        document={document}
        edit={edit}
        label="Surtitre"
        page="about"
        property="eyebrow"
      />
      <LocalizedInput
        label="Biographie — un paragraphe par ligne"
        multiline
        rows={8}
        value={{
          fr: document.pages.fr.about.paragraphs.join("\n"),
          en: document.pages.en.about.paragraphs.join("\n"),
        }}
        onChange={(value) =>
          edit((current) =>
            updatePageSection(
              updatePageSection(current, "fr", "about", (about) => ({
                ...about,
                paragraphs: linesToList(value.fr),
              })),
              "en",
              "about",
              (about) => ({ ...about, paragraphs: linesToList(value.en) }),
            ),
          )
        }
      />
      {(["eyebrow", "signatureLabel", "photoAlt", "photoCaption", "contactCta"] as const).map(
        (property) => (
          <PageLocalizedField
            document={document}
            edit={edit}
            key={property}
            label={localizedLabel(property)}
            page="about"
            property={property}
          />
        ),
      )}
    </EditorCard>
  );
}

function SkillsEditor({
  document,
  edit,
}: {
  document: PortfolioCmsDocument;
  edit: (update: (document: PortfolioCmsDocument) => PortfolioCmsDocument) => void;
}) {
  const { t } = useAdminLanguage();
  const frGroups = document.pages.fr.skills.groups;
  const enGroups = document.pages.en.skills.groups;
  const tools = document.pages.fr.skills.tools;

  function editGroups(
    update: (fr: typeof frGroups, en: typeof enGroups) => [typeof frGroups, typeof enGroups],
  ) {
    edit((current) => {
      const [nextFr, nextEn] = update(
        current.pages.fr.skills.groups,
        current.pages.en.skills.groups,
      );
      return {
        ...current,
        pages: {
          ...current.pages,
          fr: { ...current.pages.fr, skills: { ...current.pages.fr.skills, groups: nextFr } },
          en: { ...current.pages.en, skills: { ...current.pages.en.skills, groups: nextEn } },
        },
      };
    });
  }

  function editTools(update: (items: SkillTool[]) => SkillTool[]) {
    edit((current) => {
      const nextTools = update(current.pages.fr.skills.tools);
      return {
        ...current,
        pages: {
          ...current.pages,
          fr: { ...current.pages.fr, skills: { ...current.pages.fr.skills, tools: nextTools } },
          en: { ...current.pages.en, skills: { ...current.pages.en.skills, tools: nextTools } },
        },
      };
    });
  }

  return (
    <div className="grid gap-6">
      <EditorCard title="Présentation des compétences">
        <PageLocalizedField
          document={document}
          edit={edit}
          label="Surtitre"
          page="skills"
          property="eyebrow"
        />
        <PageLocalizedField
          document={document}
          edit={edit}
          label="Titre"
          page="skills"
          property="title"
        />
        <PageLocalizedField
          document={document}
          edit={edit}
          label="Introduction"
          multiline
          page="skills"
          property="introduction"
        />
        <PageLocalizedField
          document={document}
          edit={edit}
          label="Titre des outils"
          page="skills"
          property="toolsHeading"
        />
        <PageLocalizedField
          document={document}
          edit={edit}
          label="Texte de fin"
          page="skills"
          property="toolsMore"
        />
      </EditorCard>
      <EditorCard title="Groupes et compétences">
        {frGroups.map((group, index) => {
          const englishGroup = enGroups[index];
          if (!englishGroup) return null;
          return (
            <div className="grid gap-3 border-t border-[#6B6B6B] pt-4" key={`group-${index}`}>
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-medium">
                  {t("Groupe")} {index + 1}
                </h3>
                <div className="flex gap-2">
                  <MoveButtons
                    index={index}
                    length={frGroups.length}
                    onMove={(target) =>
                      editGroups((fr, en) => [
                        moveItem(fr, index, target),
                        moveItem(en, index, target),
                      ])
                    }
                  />
                  <RemoveButton
                    label="Supprimer le groupe"
                    onClick={() => {
                      if (!window.confirm(t("Supprimer ce groupe de compétences ?"))) return;
                      editGroups((fr, en) => [
                        fr.filter((_, i) => i !== index),
                        en.filter((_, i) => i !== index),
                      ]);
                    }}
                  />
                </div>
              </div>
              <LocalizedInput
                label="Titre du groupe"
                value={{ fr: group.title, en: englishGroup.title }}
                onChange={(value) =>
                  editGroups((fr, en) => [
                    fr.map((item, i) => (i === index ? { ...item, title: value.fr } : item)),
                    en.map((item, i) => (i === index ? { ...item, title: value.en } : item)),
                  ])
                }
              />
              <LocalizedInput
                label="Compétences — une par ligne"
                multiline
                value={{ fr: group.skills.join("\n"), en: englishGroup.skills.join("\n") }}
                onChange={(value) =>
                  editGroups((fr, en) => [
                    fr.map((item, i) =>
                      i === index ? { ...item, skills: linesToList(value.fr) } : item,
                    ),
                    en.map((item, i) =>
                      i === index ? { ...item, skills: linesToList(value.en) } : item,
                    ),
                  ])
                }
              />
            </div>
          );
        })}
        <Button
          className="w-fit border border-[#6B6B6B] text-white hover:bg-[#172A46]"
          onClick={() =>
            editGroups((fr, en) => [
              [...fr, { title: "", skills: [] }],
              [...en, { title: "", skills: [] }],
            ])
          }
          type="button"
          variant="plain"
        >
          <Plus aria-hidden="true" /> {t("Ajouter un groupe")}
        </Button>
      </EditorCard>
      <EditorCard title="Outils">
        {tools.map((tool, index) => (
          <div
            className="grid gap-3 border-t border-[#6B6B6B] pt-4 sm:grid-cols-[minmax(0,1fr)_8rem_auto_auto]"
            key={`tool-${index}`}
          >
            <TextInput
              label={`Outil ${index + 1}`}
              onChange={(name) =>
                editTools((items) =>
                  items.map((item, i) => (i === index ? { ...item, name } : item)),
                )
              }
              value={tool.name}
            />
            <TextInput
              label="Sigle"
              maxLength={8}
              onChange={(mark) =>
                editTools((items) =>
                  items.map((item, i) => (i === index ? { ...item, mark } : item)),
                )
              }
              value={tool.mark}
            />
            <MoveButtons
              index={index}
              length={tools.length}
              onMove={(target) => editTools((items) => moveItem(items, index, target))}
            />
            <RemoveButton
              label="Supprimer l’outil"
              onClick={() => {
                if (window.confirm(`${t("Supprimer")} ${tool.name || t("cet outil")} ?`)) {
                  editTools((items) => items.filter((_, i) => i !== index));
                }
              }}
            />
          </div>
        ))}
        <Button
          className="w-fit border border-[#6B6B6B] text-white hover:bg-[#172A46]"
          onClick={() => editTools((items) => [...items, { name: "", mark: "" }])}
          type="button"
          variant="plain"
        >
          <Plus aria-hidden="true" /> {t("Ajouter un outil")}
        </Button>
      </EditorCard>
    </div>
  );
}

function BackgroundEditor({
  document,
  edit,
}: {
  document: PortfolioCmsDocument;
  edit: (update: (document: PortfolioCmsDocument) => PortfolioCmsDocument) => void;
}) {
  const { t } = useAdminLanguage();
  function updateRows(
    property: "education" | "additionalTraining",
    update: (
      fr: PortfolioCmsDocument["pages"]["fr"]["background"]["education"],
      en: PortfolioCmsDocument["pages"]["en"]["background"]["education"],
    ) => [
      PortfolioCmsDocument["pages"]["fr"]["background"]["education"],
      PortfolioCmsDocument["pages"]["en"]["background"]["education"],
    ],
  ) {
    edit((current) => {
      const [frRows, enRows] = update(
        current.pages.fr.background[property],
        current.pages.en.background[property],
      );
      return {
        ...current,
        pages: {
          ...current.pages,
          fr: {
            ...current.pages.fr,
            background: { ...current.pages.fr.background, [property]: frRows },
          },
          en: {
            ...current.pages.en,
            background: { ...current.pages.en.background, [property]: enRows },
          },
        },
      };
    });
  }

  return (
    <div className="grid gap-6">
      <EditorCard title="Présentation du parcours">
        <PageLocalizedField
          document={document}
          edit={edit}
          label="Surtitre"
          page="background"
          property="eyebrow"
        />
        <PageLocalizedField
          document={document}
          edit={edit}
          label="Titre"
          page="background"
          property="title"
        />
        <PageLocalizedField
          document={document}
          edit={edit}
          label="Introduction"
          multiline
          page="background"
          property="introduction"
        />
        {(
          [
            "trainingHeading",
            "educationHeading",
            "practiceHeading",
            "practiceDescription",
            "pendingNote",
          ] as const
        ).map((property) => (
          <PageLocalizedField
            document={document}
            edit={edit}
            key={property}
            label={localizedLabel(property)}
            multiline={property.endsWith("Description") || property === "pendingNote"}
            page="background"
            property={property}
          />
        ))}
      </EditorCard>
      {(["additionalTraining", "education"] as const).map((property) => {
        const frRows = document.pages.fr.background[property];
        const enRows = document.pages.en.background[property];
        return (
          <EditorCard
            key={property}
            title={property === "education" ? "Formation académique" : "Formation complémentaire"}
          >
            {frRows.map((row, index) => {
              const englishRow = enRows[index];
              if (!englishRow) return null;
              return (
                <div
                  className="grid gap-3 border-t border-[#6B6B6B] pt-4"
                  key={`${property}-${index}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-medium">
                      {t("Élément")} {index + 1}
                    </h3>
                    <div className="flex gap-2">
                      <MoveButtons
                        index={index}
                        length={frRows.length}
                        onMove={(target) =>
                          updateRows(property, (fr, en) => [
                            moveItem(fr, index, target),
                            moveItem(en, index, target),
                          ])
                        }
                      />
                      <RemoveButton
                        label="Supprimer la formation"
                        onClick={() => {
                          if (!window.confirm(t("Supprimer cet élément de formation ?"))) return;
                          updateRows(property, (fr, en) => [
                            fr.filter((_, i) => i !== index),
                            en.filter((_, i) => i !== index),
                          ]);
                        }}
                      />
                    </div>
                  </div>
                  <LocalizedInput
                    label="Intitulé"
                    value={{ fr: row.title, en: englishRow.title }}
                    onChange={(value) =>
                      updateRows(property, (fr, en) => [
                        fr.map((item, i) => (i === index ? { ...item, title: value.fr } : item)),
                        en.map((item, i) => (i === index ? { ...item, title: value.en } : item)),
                      ])
                    }
                  />
                  <LocalizedInput
                    label="Détails"
                    multiline
                    value={{ fr: row.detail, en: englishRow.detail }}
                    onChange={(value) =>
                      updateRows(property, (fr, en) => [
                        fr.map((item, i) => (i === index ? { ...item, detail: value.fr } : item)),
                        en.map((item, i) => (i === index ? { ...item, detail: value.en } : item)),
                      ])
                    }
                  />
                </div>
              );
            })}
            <Button
              className="w-fit border border-[#6B6B6B] text-white hover:bg-[#172A46]"
              onClick={() =>
                updateRows(property, (fr, en) => [
                  [...fr, { title: "", detail: "" }],
                  [...en, { title: "", detail: "" }],
                ])
              }
              type="button"
              variant="plain"
            >
              <Plus aria-hidden="true" /> {t("Ajouter une formation")}
            </Button>
          </EditorCard>
        );
      })}
    </div>
  );
}

function ContactEditor({
  document,
  edit,
}: {
  document: PortfolioCmsDocument;
  edit: (update: (document: PortfolioCmsDocument) => PortfolioCmsDocument) => void;
}) {
  const { t } = useAdminLanguage();
  function editContact(
    update: (
      contact: PortfolioCmsDocument["site"]["contact"],
    ) => PortfolioCmsDocument["site"]["contact"],
  ) {
    edit((current) => ({
      ...current,
      site: { ...current.site, contact: update(current.site.contact) },
    }));
  }
  function editSocials(
    update: (
      socials: PortfolioCmsDocument["site"]["socialProfiles"],
    ) => PortfolioCmsDocument["site"]["socialProfiles"],
  ) {
    edit((current) => ({
      ...current,
      site: { ...current.site, socialProfiles: update(current.site.socialProfiles) },
    }));
  }

  return (
    <div className="grid gap-6">
      <EditorCard title="Contact public">
        <PageLocalizedField
          document={document}
          edit={edit}
          label="Surtitre"
          page="contact"
          property="eyebrow"
        />
        <PageLocalizedField
          document={document}
          edit={edit}
          label="Titre"
          page="contact"
          property="title"
        />
        <PageLocalizedField
          document={document}
          edit={edit}
          label="Introduction"
          multiline
          page="contact"
          property="introduction"
        />
        {(
          [
            "emailLabel",
            "socialLabel",
            "formName",
            "formEmail",
            "formSubject",
            "formSubjectPlaceholder",
            "formMessage",
            "formNamePlaceholder",
            "formMessagePlaceholder",
            "formSubmitButton",
            "formSending",
            "formSent",
            "formError",
          ] as const
        ).map((property) => (
          <PageLocalizedField
            document={document}
            edit={edit}
            key={property}
            label={localizedLabel(property)}
            multiline={property === "formSent" || property === "formError"}
            page="contact"
            property={property}
          />
        ))}
        <TextInput
          label="Adresse e-mail"
          onChange={(email) => editContact((current) => ({ ...current, email }))}
          type="email"
          value={document.site.contact.email}
        />
        <TextInput
          label="Numéro WhatsApp"
          onChange={(whatsappNumber) => editContact((current) => ({ ...current, whatsappNumber }))}
          value={document.site.contact.whatsappNumber}
        />
        <PageLocalizedField
          document={document}
          edit={edit}
          label="Titre du formulaire"
          page="contact"
          property="formTitle"
        />
        <PageLocalizedField
          document={document}
          edit={edit}
          label="Introduction du formulaire"
          page="contact"
          property="formIntroduction"
        />
        <TextInput
          label="URL du service de formulaire"
          onChange={(formEndpoint) => editContact((current) => ({ ...current, formEndpoint }))}
          type="url"
          value={document.site.contact.formEndpoint}
        />
        <p className="text-xs leading-5 text-[#6B6B6B]">
          {t(
            "Le formulaire actuel utilise Formspree. L’URL doit être HTTPS; aucune clé secrète n’est demandée ici.",
          )}
        </p>
      </EditorCard>
      <EditorCard title="Réseaux sociaux">
        {document.site.socialProfiles.map((profile, index) => (
          <div
            className="grid gap-3 border-t border-[#6B6B6B] pt-4 sm:grid-cols-2"
            key={profile.id}
          >
            <div className="flex items-center justify-between gap-3 sm:col-span-2">
              <h3 className="font-medium">{profile.label || `Réseau ${index + 1}`}</h3>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    checked={profile.is_active}
                    onChange={(event) => {
                      const isActive = event.currentTarget.checked;
                      editSocials((items) =>
                        items.map((item, i) =>
                          i === index ? { ...item, is_active: isActive } : item,
                        ),
                      );
                    }}
                    type="checkbox"
                  />
                  {t("Affiché")}
                </label>
                <MoveButtons
                  index={index}
                  length={document.site.socialProfiles.length}
                  onMove={(target) => editSocials((items) => moveItem(items, index, target))}
                />
                <RemoveButton
                  label="Supprimer ce réseau"
                  onClick={() => {
                    if (window.confirm(`${t("Supprimer le lien")} ${profile.label} ?`)) {
                      editSocials((items) => items.filter((_, i) => i !== index));
                    }
                  }}
                />
              </div>
            </div>
            <TextInput
              label="Nom du réseau"
              onChange={(label) =>
                editSocials((items) =>
                  items.map((item, i) => (i === index ? { ...item, label } : item)),
                )
              }
              value={profile.label}
            />
            <TextInput
              label="URL"
              onChange={(href) =>
                editSocials((items) =>
                  items.map((item, i) => (i === index ? { ...item, href } : item)),
                )
              }
              type="url"
              value={profile.href}
            />
            <label className="grid gap-1 text-sm">
              <span>{t("Position")}</span>
              <select
                className="min-h-10 border border-[#6B6B6B] bg-black px-3 text-white"
                onChange={(event) => {
                  const priority =
                    event.currentTarget.value === "primary" ? "primary" : "secondary";
                  editSocials((items) =>
                    items.map((item, i) => (i === index ? { ...item, priority } : item)),
                  );
                }}
                value={profile.priority}
              >
                <option value="primary">{t("Principale")}</option>
                <option value="secondary">{t("Secondaire")}</option>
              </select>
            </label>
          </div>
        ))}
        <Button
          className="w-fit border border-[#6B6B6B] text-white hover:bg-[#172A46]"
          disabled={document.site.socialProfiles.length >= 4}
          onClick={() => {
            const available = (["linkedin", "behance", "instagram", "whatsapp"] as const).find(
              (id) => !document.site.socialProfiles.some((profile) => profile.id === id),
            );
            if (!available) return;
            editSocials((items) => [
              ...items,
              {
                id: available,
                label: available,
                href: "",
                priority: "secondary",
                is_active: false,
              },
            ]);
          }}
          type="button"
          variant="plain"
        >
          <Plus aria-hidden="true" /> {t("Ajouter un réseau")}
        </Button>
        <p className="text-xs leading-5 text-[#6B6B6B]">
          {t(
            "Les icônes disponibles sont LinkedIn, Behance, Instagram et WhatsApp; chaque identifiant ne peut apparaître qu’une fois.",
          )}
        </p>
      </EditorCard>
    </div>
  );
}

function SettingsEditor({
  document,
  edit,
  mediaPreviewUrls,
}: {
  document: PortfolioCmsDocument;
  edit: (update: (document: PortfolioCmsDocument) => PortfolioCmsDocument) => void;
  mediaPreviewUrls: PortfolioCmsMediaPreviews;
}) {
  const { t } = useAdminLanguage();
  function editSite(update: (site: PortfolioCmsDocument["site"]) => PortfolioCmsDocument["site"]) {
    edit((current) => ({ ...current, site: update(current.site) }));
  }
  function editMedia(key: keyof PortfolioCmsDocument["site"]["media"], value: string) {
    editSite((site) => ({ ...site, media: { ...site.media, [key]: value } }));
  }
  function editSeo(key: "title" | "description", value: LocalizedText) {
    editSite((site) => ({ ...site, seo: { ...site.seo, [key]: value } }));
  }

  return (
    <div className="grid gap-6">
      <EditorCard title="Identité et référencement">
        <TextInput
          label="Nom de marque"
          maxLength={80}
          onChange={(brandName) => editSite((site) => ({ ...site, brandName }))}
          value={document.site.brandName}
        />
        <TextInput
          label="Auteur SEO"
          onChange={(author) => editSite((site) => ({ ...site, seo: { ...site.seo, author } }))}
          value={document.site.seo.author}
        />
        <LocalizedInput
          label="Titre SEO"
          value={document.site.seo.title}
          onChange={(value) => editSeo("title", value)}
        />
        <LocalizedInput
          label="Description SEO"
          multiline
          value={document.site.seo.description}
          onChange={(value) => editSeo("description", value)}
        />
      </EditorCard>
      <EditorCard title="Logo, images et documents">
        {(
          [
            ["logo", "Logo de navigation"],
            ["footerLogo", "Logo du pied de page"],
            ["favicon", "Favicon"],
            ["heroImage", "Image d’arrière-plan de l’accueil"],
            ["portrait", "Portrait"],
            ["cv", "CV / document PDF"],
          ] as const
        ).map(([key, label]) => (
          <PortfolioSiteAssetFieldInput
            field={key}
            key={key}
            label={label}
            onUploaded={(reference) => editMedia(key, reference)}
            {...(mediaPreviewUrls[key] ? { previewUrl: mediaPreviewUrls[key] } : {})}
            value={document.site.media[key]}
          />
        ))}
        <p className="text-xs leading-5 text-[#6B6B6B]">
          {t(
            "Les médias sont téléversés dans le bucket privé Supabase, puis enregistrés dans le brouillon. Ils restent conservés tant qu’aucun nouveau fichier n’est importé; publiez pour les afficher sur le site.",
          )}
        </p>
      </EditorCard>
      <EditorCard title="Navigation et pied de page">
        {navigationIds.map((id) => (
          <LocalizedInput
            key={id}
            label={`${t("Navigation")} — ${t(
              id === "home"
                ? "Accueil"
                : id === "about"
                  ? "À propos"
                  : id === "skills"
                    ? "Compétences"
                    : id === "projects"
                      ? "Projets"
                      : id === "background"
                        ? "Formation"
                        : "Contact",
            )}`}
            value={{
              fr: document.pages.fr.navigation[id],
              en: document.pages.en.navigation[id],
            }}
            onChange={(value) =>
              edit((current) => ({
                ...current,
                pages: {
                  ...current.pages,
                  fr: {
                    ...current.pages.fr,
                    navigation: { ...current.pages.fr.navigation, [id]: value.fr },
                  },
                  en: {
                    ...current.pages.en,
                    navigation: { ...current.pages.en.navigation, [id]: value.en },
                  },
                },
              }))
            }
          />
        ))}
        {(
          [
            "overline",
            "heading",
            "description",
            "signature",
            "navigationTitle",
            "about",
            "contact",
            "backToTop",
          ] as const
        ).map((property) => (
          <LocalizedInput
            key={property}
            label={`${t("Pied de page")} — ${t(localizedLabel(property))}`}
            multiline={property === "description"}
            value={{
              fr: document.pages.fr.footer[property],
              en: document.pages.en.footer[property],
            }}
            onChange={(value) =>
              edit((current) => ({
                ...current,
                pages: {
                  ...current.pages,
                  fr: {
                    ...current.pages.fr,
                    footer: { ...current.pages.fr.footer, [property]: value.fr },
                  },
                  en: {
                    ...current.pages.en,
                    footer: { ...current.pages.en.footer, [property]: value.en },
                  },
                },
              }))
            }
          />
        ))}
      </EditorCard>
      <EditorCard title="Textes des pages Projets et des fiches">
        {(
          [
            "eyebrow",
            "title",
            "introduction",
            "editorialNote",
            "discover",
            "roleLabel",
            "toolsLabel",
          ] as const
        ).map((property) => (
          <PageLocalizedField
            document={document}
            edit={edit}
            key={property}
            label={`${t("Page Projets")} — ${t(localizedLabel(property))}`}
            multiline={property === "introduction" || property === "editorialNote"}
            page="projects"
            property={property}
          />
        ))}
        {(
          [
            "projectHeading",
            "back",
            "context",
            "objective",
            "problem",
            "role",
            "collaboration",
            "missions",
            "approach",
            "tools",
            "toolsEmpty",
            "deliverables",
            "results",
            "toComplete",
            "gallery",
            "documents",
            "nextProject",
            "openDocument",
          ] as const
        ).map((property) => (
          <LocalizedInput
            key={property}
            label={`${t("Fiche projet")} — ${t(localizedLabel(property))}`}
            value={{
              fr: document.pages.fr.detail[property],
              en: document.pages.en.detail[property],
            }}
            onChange={(value) =>
              edit((current) => ({
                ...current,
                pages: {
                  ...current.pages,
                  fr: {
                    ...current.pages.fr,
                    detail: { ...current.pages.fr.detail, [property]: value.fr },
                  },
                  en: {
                    ...current.pages.en,
                    detail: { ...current.pages.en.detail, [property]: value.en },
                  },
                },
              }))
            }
          />
        ))}
        <LocalizedInput
          label="Instructions du visualiseur d’image"
          multiline
          value={{
            fr: document.pages.fr.imageViewer.instructions,
            en: document.pages.en.imageViewer.instructions,
          }}
          onChange={(value) =>
            edit((current) => ({
              ...current,
              pages: {
                ...current.pages,
                fr: {
                  ...current.pages.fr,
                  imageViewer: { ...current.pages.fr.imageViewer, instructions: value.fr },
                },
                en: {
                  ...current.pages.en,
                  imageViewer: { ...current.pages.en.imageViewer, instructions: value.en },
                },
              },
            }))
          }
        />
        <LocalizedInput
          label="Libellé de réinitialisation de l’image"
          value={{
            fr: document.pages.fr.imageViewer.reset,
            en: document.pages.en.imageViewer.reset,
          }}
          onChange={(value) =>
            edit((current) => ({
              ...current,
              pages: {
                ...current.pages,
                fr: {
                  ...current.pages.fr,
                  imageViewer: { ...current.pages.fr.imageViewer, reset: value.fr },
                },
                en: {
                  ...current.pages.en,
                  imageViewer: { ...current.pages.en.imageViewer, reset: value.en },
                },
              },
            }))
          }
        />
      </EditorCard>
      <EditorCard title="Filtres de projets">
        {document.site.projectFilters.map((filter, index) => (
          <div
            className="grid gap-3 border-t border-[#6B6B6B] pt-4 sm:grid-cols-[minmax(0,1fr)_auto]"
            key={filter.id}
          >
            <LocalizedInput
              label={`Filtre ${filter.id}`}
              value={filter.label}
              onChange={(label) =>
                editSite((site) => ({
                  ...site,
                  projectFilters: site.projectFilters.map((item, i) =>
                    i === index ? { ...item, label } : item,
                  ),
                }))
              }
            />
            <div className="flex items-center gap-3">
              <MoveButtons
                index={index}
                length={document.site.projectFilters.length}
                onMove={(target) =>
                  editSite((site) => ({
                    ...site,
                    projectFilters: moveItem(site.projectFilters, index, target),
                  }))
                }
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  checked={filter.is_active}
                  disabled={filter.id === "all"}
                  onChange={(event) => {
                    const isActive = event.currentTarget.checked;
                    editSite((site) => ({
                      ...site,
                      projectFilters: site.projectFilters.map((item, i) =>
                        i === index ? { ...item, is_active: isActive } : item,
                      ),
                    }));
                  }}
                  type="checkbox"
                />
                {t("Affiché")}
              </label>
            </div>
          </div>
        ))}
      </EditorCard>
    </div>
  );
}

function PageLocalizedField({
  document,
  edit,
  label,
  page,
  property,
  multiline = false,
}: {
  document: PortfolioCmsDocument;
  edit: (update: (document: PortfolioCmsDocument) => PortfolioCmsDocument) => void;
  label: string;
  page: "home" | "about" | "skills" | "background" | "contact" | "projects";
  property: string;
  multiline?: boolean;
}) {
  const frValue =
    document.pages.fr[page][property as keyof (typeof document.pages.fr)[typeof page]];
  const enValue =
    document.pages.en[page][property as keyof (typeof document.pages.en)[typeof page]];
  if (typeof frValue !== "string" || typeof enValue !== "string") return null;

  return (
    <LocalizedInput
      label={label}
      multiline={multiline}
      value={{ fr: frValue, en: enValue }}
      onChange={(value) =>
        edit((current) => ({
          ...current,
          pages: {
            ...current.pages,
            fr: {
              ...current.pages.fr,
              [page]: { ...current.pages.fr[page], [property]: value.fr },
            },
            en: {
              ...current.pages.en,
              [page]: { ...current.pages.en[page], [property]: value.en },
            },
          },
        }))
      }
    />
  );
}

function ContentPreview({
  document,
  section,
}: {
  document: PortfolioCmsDocument;
  section: PortfolioCmsSection;
}) {
  const { t } = useAdminLanguage();
  const fr = document.pages.fr;
  return (
    <section
      className="mt-8 border border-[#6B6B6B] p-5 sm:p-8"
      aria-label={t("Aperçu du brouillon")}
    >
      <p className="text-xs uppercase tracking-[0.16em] text-[#E8E8E8]">
        {t("Aperçu du brouillon")} · {t("Français")}
      </p>
      {section === "home" && (
        <div className="mt-4 grid gap-5 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <div>
            <h2 className="text-3xl font-semibold">
              {fr.home.firstName} {fr.home.lastName}
            </h2>
            <p className="mt-2 text-[#E8E8E8]">{fr.home.role}</p>
            <p className="mt-4">{fr.home.introduction}</p>
          </div>
          <img
            alt={fr.home.photoAlt}
            className="max-h-56 w-full object-cover"
            src={document.site.media.portrait}
          />
        </div>
      )}
      {section === "about" && (
        <>
          <h2 className="mt-4 text-2xl font-semibold">{fr.about.title}</h2>
          {fr.about.paragraphs.map((paragraph, index) => (
            <p className="mt-3 text-sm leading-6" key={`preview-${index}`}>
              {paragraph}
            </p>
          ))}
        </>
      )}
      {section === "skills" && (
        <>
          <h2 className="mt-4 text-2xl font-semibold">{fr.skills.title}</h2>
          {fr.skills.groups.map((group, index) => (
            <div className="mt-4" key={`preview-group-${index}`}>
              <h3 className="font-medium">{group.title}</h3>
              <p className="mt-1 text-sm text-[#E8E8E8]">{group.skills.join(" · ")}</p>
            </div>
          ))}
        </>
      )}
      {section === "background" && (
        <>
          <h2 className="mt-4 text-2xl font-semibold">{fr.background.title}</h2>
          <p className="mt-3">{fr.background.introduction}</p>
          {fr.background.education.map((item, index) => (
            <p className="mt-3 text-sm" key={`preview-education-${index}`}>
              <strong>{item.title}</strong> — {item.detail}
            </p>
          ))}
        </>
      )}
      {section === "contact" && (
        <>
          <h2 className="mt-4 text-2xl font-semibold">{fr.contact.title}</h2>
          <p className="mt-3">{fr.contact.introduction}</p>
          <p className="mt-2">{document.site.contact.email}</p>
          <ul className="mt-3 flex flex-wrap gap-3">
            {document.site.socialProfiles
              .filter((profile) => profile.is_active)
              .map((profile) => (
                <li key={profile.id}>{profile.label}</li>
              ))}
          </ul>
        </>
      )}
      {section === "settings" && (
        <>
          <h2 className="mt-4 text-2xl font-semibold">{document.site.brandName}</h2>
          <p className="mt-2 text-sm">{document.site.seo.title.fr}</p>
          <p className="mt-2 text-sm text-[#E8E8E8]">{document.site.seo.description.fr}</p>
          <img
            alt=""
            className="mt-4 max-h-32 max-w-56 object-contain"
            src={document.site.media.logo}
          />
        </>
      )}
    </section>
  );
}

function EditorCard({ children, title }: { children: ReactNode; title: string }) {
  const { t } = useAdminLanguage();
  return (
    <section className="grid gap-5 border border-[#6B6B6B] p-5 sm:p-6">
      <h2 className="text-xl font-medium">{t(title)}</h2>
      {children}
    </section>
  );
}

function LocalizedInput({
  label,
  value,
  onChange,
  multiline = false,
  rows = 4,
}: {
  label: string;
  value: LocalizedText;
  onChange: (value: LocalizedText) => void;
  multiline?: boolean;
  rows?: number;
}) {
  const { t } = useAdminLanguage();
  const Control = multiline ? "textarea" : "input";
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 text-sm font-medium">{t(label)}</legend>
      {(["fr", "en"] as const).map((language) => (
        <label className="grid gap-1 text-sm" key={language}>
          <span>{t(language === "fr" ? "Français" : "English")}</span>
          <Control
            className="min-h-10 w-full border border-[#6B6B6B] bg-black px-3 py-2 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#172A46]"
            onChange={(event) => onChange({ ...value, [language]: event.currentTarget.value })}
            {...(multiline ? { rows } : { type: "text" })}
            value={value[language]}
          />
        </label>
      ))}
    </fieldset>
  );
}

function TextInput({
  label,
  value,
  onChange,
  type = "text",
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  maxLength?: number;
}) {
  const { t } = useAdminLanguage();
  return (
    <label className="grid gap-1 text-sm">
      <span>{t(label)}</span>
      <input
        className="min-h-10 w-full border border-[#6B6B6B] bg-black px-3 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#172A46]"
        maxLength={maxLength}
        onChange={(event) => onChange(event.currentTarget.value)}
        type={type}
        value={value}
      />
    </label>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  const { t } = useAdminLanguage();
  return (
    <Button
      aria-label={t(label)}
      className="border border-[#6B6B6B] text-white hover:bg-[#172A46]"
      onClick={onClick}
      size="icon"
      type="button"
      variant="plain"
    >
      <Trash2 aria-hidden="true" className="size-4" />
    </Button>
  );
}

function MoveButtons({
  index,
  length,
  onMove,
}: {
  index: number;
  length: number;
  onMove: (target: number) => void;
}) {
  const { t } = useAdminLanguage();
  return (
    <div className="flex gap-1">
      <Button
        aria-label={t("Déplacer vers le haut")}
        className="border border-[#6B6B6B] text-white hover:bg-[#172A46]"
        disabled={index === 0}
        onClick={() => onMove(index - 1)}
        size="icon"
        type="button"
        variant="plain"
      >
        <ArrowUp aria-hidden="true" className="size-4" />
      </Button>
      <Button
        aria-label={t("Déplacer vers le bas")}
        className="border border-[#6B6B6B] text-white hover:bg-[#172A46]"
        disabled={index === length - 1}
        onClick={() => onMove(index + 1)}
        size="icon"
        type="button"
        variant="plain"
      >
        <ArrowDown aria-hidden="true" className="size-4" />
      </Button>
    </div>
  );
}

function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length || from < 0 || from >= items.length) return items;
  const updated = [...items];
  const [item] = updated.splice(from, 1);
  if (item === undefined) return items;
  updated.splice(to, 0, item);
  return updated;
}

function linesToList(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function localizedLabel(value: string): string {
  const labels: Record<string, string> = {
    eyebrow: "Surtitre",
    signatureLabel: "Libellé de signature",
    photoAlt: "Texte alternatif du portrait",
    photoCaption: "Légende du portrait",
    contactCta: "Lien vers le contact",
    trainingHeading: "Titre de la formation",
    educationHeading: "Titre de la formation académique",
    practiceHeading: "Titre de la pratique",
    practiceDescription: "Description de la pratique",
    pendingNote: "Note en attente",
    emailLabel: "Libellé de l’adresse e-mail",
    socialLabel: "Libellé des réseaux sociaux",
    formName: "Nom du formulaire",
    formEmail: "E-mail du formulaire",
    formSubject: "Sujet du formulaire",
    formSubjectPlaceholder: "Indication du sujet",
    formMessage: "Message du formulaire",
    formNamePlaceholder: "Indication du nom",
    formMessagePlaceholder: "Indication du message",
    formSubmitButton: "Bouton d’envoi",
    formSending: "Message pendant l’envoi",
    formSent: "Message après envoi",
    formError: "Message d’erreur",
    overline: "Surtitre",
    heading: "Titre",
    description: "Description",
    signature: "Signature",
    navigationTitle: "Titre de navigation",
    about: "À propos",
    contact: "Contact",
    backToTop: "Retour en haut",
    projectHeading: "Titre des projets",
    back: "Retour",
    context: "Contexte",
    objective: "Objectif",
    problem: "Problématique",
    role: "Rôle",
    collaboration: "Collaboration",
    missions: "Missions",
    approach: "Approche",
    tools: "Outils",
    toolsEmpty: "Message sans outils",
    deliverables: "Livrables",
    results: "Résultats",
    toComplete: "Éléments à compléter",
    gallery: "Galerie",
    documents: "Documents",
    nextProject: "Projet suivant",
    openDocument: "Ouvrir le document",
  };
  return (
    labels[value] ??
    value.replace(/([A-Z])/g, " $1").replace(/^./, (character) => character.toUpperCase())
  );
}

function formatDate(value: string, language: "fr" | "en"): string {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return "Date indisponible";
  return new Intl.DateTimeFormat(language === "fr" ? "fr-FR" : "en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(time);
}

function sameContent(left: PortfolioCmsDocument, right: PortfolioCmsDocument): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
