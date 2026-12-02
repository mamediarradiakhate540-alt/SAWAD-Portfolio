import { clonePortfolioCmsDocument } from "@/lib/portfolio-cms-defaults";
import { isPortfolioCmsDocument, type PortfolioCmsDocument } from "@/lib/portfolio-cms-types";

export const portfolioCmsSectionNames = [
  "home",
  "about",
  "skills",
  "background",
  "projects",
  "contact",
  "settings",
] as const;

export type PortfolioCmsSectionName = (typeof portfolioCmsSectionNames)[number];

type CmsPage = PortfolioCmsDocument["pages"]["fr"];

type CmsSectionPatch = {
  pages: {
    fr: Partial<CmsPage>;
    en: Partial<CmsPage>;
  };
  site?: Partial<PortfolioCmsDocument["site"]>;
};

type CmsVersionedContent = {
  draft: CmsSectionPatch;
  published: CmsSectionPatch | null;
};

export type PortfolioCmsStorageRow = {
  section: PortfolioCmsSectionName;
  content: CmsVersionedContent;
  updatedAt: string | null;
};

export type PortfolioCmsUpsertRow = {
  section: PortfolioCmsSectionName;
  content: CmsVersionedContent;
  is_published: false;
  updated_at: string;
};

const pageKeysBySection: Record<PortfolioCmsSectionName, readonly string[]> = {
  home: ["home"],
  about: ["about"],
  skills: ["skills"],
  background: ["background"],
  projects: ["projects", "detail", "imageViewer"],
  contact: ["contact"],
  settings: ["navigation", "footer"],
};

const siteKeysBySection: Partial<Record<PortfolioCmsSectionName, readonly string[]>> = {
  contact: ["contact", "socialProfiles"],
  settings: ["brandName", "media", "seo", "projectFilters"],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  const keys = Object.keys(value);
  return keys.length === expected.length && expected.every((key) => Object.hasOwn(value, key));
}

function isSectionName(value: unknown): value is PortfolioCmsSectionName {
  return (
    typeof value === "string" && (portfolioCmsSectionNames as readonly string[]).includes(value)
  );
}

function makeSectionPatch(
  document: PortfolioCmsDocument,
  section: PortfolioCmsSectionName,
): CmsSectionPatch {
  switch (section) {
    case "home":
      return {
        pages: {
          fr: { home: document.pages.fr.home },
          en: { home: document.pages.en.home },
        },
      };
    case "about":
      return {
        pages: {
          fr: { about: document.pages.fr.about },
          en: { about: document.pages.en.about },
        },
      };
    case "skills":
      return {
        pages: {
          fr: { skills: document.pages.fr.skills },
          en: { skills: document.pages.en.skills },
        },
      };
    case "background":
      return {
        pages: {
          fr: { background: document.pages.fr.background },
          en: { background: document.pages.en.background },
        },
      };
    case "projects":
      return {
        pages: {
          fr: {
            projects: document.pages.fr.projects,
            detail: document.pages.fr.detail,
            imageViewer: document.pages.fr.imageViewer,
          },
          en: {
            projects: document.pages.en.projects,
            detail: document.pages.en.detail,
            imageViewer: document.pages.en.imageViewer,
          },
        },
      };
    case "contact":
      return {
        pages: {
          fr: { contact: document.pages.fr.contact },
          en: { contact: document.pages.en.contact },
        },
        site: {
          contact: document.site.contact,
          socialProfiles: document.site.socialProfiles,
        },
      };
    case "settings":
      return {
        pages: {
          fr: {
            navigation: document.pages.fr.navigation,
            footer: document.pages.fr.footer,
          },
          en: {
            navigation: document.pages.en.navigation,
            footer: document.pages.en.footer,
          },
        },
        site: {
          brandName: document.site.brandName,
          media: document.site.media,
          seo: document.site.seo,
          projectFilters: document.site.projectFilters,
        },
      };
  }
}

function isSectionPatch(
  value: unknown,
  section: PortfolioCmsSectionName,
): value is CmsSectionPatch {
  if (!isRecord(value)) return false;

  const siteKeys = siteKeysBySection[section];
  if (!hasExactKeys(value, siteKeys ? ["pages", "site"] : ["pages"])) return false;

  const pages = value["pages"];
  if (!isRecord(pages) || !hasExactKeys(pages, ["fr", "en"])) return false;

  for (const language of ["fr", "en"] as const) {
    const pagePatch = pages[language];
    if (!isRecord(pagePatch) || !hasExactKeys(pagePatch, pageKeysBySection[section])) {
      return false;
    }
  }

  if (siteKeys) {
    const site = value["site"];
    if (!isRecord(site) || !hasExactKeys(site, siteKeys)) return false;
  }

  return true;
}

function applySectionPatch(
  document: PortfolioCmsDocument,
  section: PortfolioCmsSectionName,
  value: unknown,
): PortfolioCmsDocument | null {
  if (!isSectionPatch(value, section)) return null;

  const patch = value as CmsSectionPatch;
  const candidate: PortfolioCmsDocument = {
    ...document,
    pages: {
      ...document.pages,
      fr: { ...document.pages.fr, ...patch.pages.fr },
      en: { ...document.pages.en, ...patch.pages.en },
    },
    site: { ...document.site, ...patch.site },
  };

  return isPortfolioCmsDocument(candidate) ? candidate : null;
}

function parseVersionedContent(
  value: unknown,
  section: PortfolioCmsSectionName,
): CmsVersionedContent | null {
  if (!isRecord(value) || !hasExactKeys(value, ["draft", "published"])) return null;

  const draft = value["draft"];
  const published = value["published"];
  if (!isSectionPatch(draft, section)) return null;
  if (published !== null && !isSectionPatch(published, section)) return null;

  return { draft, published };
}

export function parsePortfolioCmsStorageRows(value: unknown): PortfolioCmsStorageRow[] | null {
  if (!Array.isArray(value)) return null;

  const sections = new Set<PortfolioCmsSectionName>();
  const rows: PortfolioCmsStorageRow[] = [];

  for (const row of value) {
    if (
      !isRecord(row) ||
      !isSectionName(row["section"]) ||
      row["is_published"] !== false ||
      (row["updated_at"] !== null && typeof row["updated_at"] !== "string")
    ) {
      return null;
    }

    const section = row["section"];
    const content = parseVersionedContent(row["content"], section);
    if (!content || sections.has(section)) return null;

    sections.add(section);
    rows.push({
      section,
      content,
      updatedAt: typeof row["updated_at"] === "string" ? row["updated_at"] : null,
    });
  }

  return rows;
}

export function assemblePortfolioCmsVersions(rows: PortfolioCmsStorageRow[]): {
  draft: PortfolioCmsDocument;
  published: PortfolioCmsDocument | null;
  updatedAt: string | null;
} | null {
  let draft = clonePortfolioCmsDocument();
  let published = clonePortfolioCmsDocument();
  let hasPublishedSnapshot = false;
  let updatedAt: string | null = null;
  let updatedTime = Number.NEGATIVE_INFINITY;

  for (const row of rows) {
    const nextDraft = applySectionPatch(draft, row.section, row.content.draft);
    if (!nextDraft) return null;
    draft = nextDraft;

    if (row.content.published !== null) {
      const nextPublished = applySectionPatch(published, row.section, row.content.published);
      if (!nextPublished) return null;
      published = nextPublished;
      hasPublishedSnapshot = true;
    }

    if (row.updatedAt) {
      const timestamp = Date.parse(row.updatedAt);
      if (Number.isFinite(timestamp) && timestamp > updatedTime) {
        updatedAt = row.updatedAt;
        updatedTime = timestamp;
      }
    }
  }

  return {
    draft,
    published: hasPublishedSnapshot ? published : null,
    updatedAt,
  };
}

export function makePortfolioCmsUpsertRows(
  document: PortfolioCmsDocument,
  existingRows: PortfolioCmsStorageRow[],
  updatedAt: string,
): PortfolioCmsUpsertRow[] {
  const existingBySection = new Map(
    existingRows.map((row) => [row.section, row.content.published]),
  );

  return portfolioCmsSectionNames.map((section) => ({
    section,
    content: {
      draft: makeSectionPatch(document, section),
      published: existingBySection.get(section) ?? null,
    },
    is_published: false,
    updated_at: updatedAt,
  }));
}

export function assemblePublishedPortfolioCmsDocument(value: unknown): PortfolioCmsDocument | null {
  if (!isRecord(value) || Object.keys(value).length !== portfolioCmsSectionNames.length) {
    return null;
  }

  let document = clonePortfolioCmsDocument();

  for (const section of portfolioCmsSectionNames) {
    if (!Object.hasOwn(value, section)) return null;
    const nextDocument = applySectionPatch(document, section, value[section]);
    if (!nextDocument) return null;
    document = nextDocument;
  }

  return isPortfolioCmsDocument(document) ? document : null;
}
