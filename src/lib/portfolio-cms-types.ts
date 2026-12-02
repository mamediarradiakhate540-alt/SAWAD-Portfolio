import { portfolioContent } from "@/lib/portfolio-content";
import type { Language, LocalizedText, ProjectFilterId } from "@/lib/portfolio";

export type PortfolioCmsPages = typeof portfolioContent;

export type PortfolioCmsSocialProfile = {
  id: "linkedin" | "behance" | "instagram" | "whatsapp";
  label: string;
  href: string;
  priority: "primary" | "secondary";
  is_active: boolean;
};

export type PortfolioCmsDocument = {
  pages: PortfolioCmsPages;
  site: {
    brandName: string;
    media: {
      logo: string;
      footerLogo: string;
      favicon: string;
      heroImage: string;
      portrait: string;
      cv: string;
    };
    seo: {
      title: LocalizedText;
      description: LocalizedText;
      author: string;
    };
    contact: {
      email: string;
      whatsappNumber: string;
      formEndpoint: string;
    };
    socialProfiles: PortfolioCmsSocialProfile[];
    projectFilters: Array<{
      id: ProjectFilterId;
      label: LocalizedText;
      is_active: boolean;
    }>;
  };
};

const portfolioMediaReferencePattern =
  /^sawad-media:\/\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;

export function makePortfolioMediaReference(mediaId: string): string {
  return `sawad-media://${mediaId}`;
}

export function parsePortfolioMediaReference(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return portfolioMediaReferencePattern.exec(value)?.[1] ?? null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function matchesTemplate(value: unknown, template: unknown): boolean {
  if (typeof template === "string") return typeof value === "string";
  if (typeof template === "number") return typeof value === "number" && Number.isFinite(value);
  if (typeof template === "boolean") return typeof value === "boolean";
  if (template === null) return value === null;

  if (Array.isArray(template)) {
    return (
      Array.isArray(value) &&
      value.every((item) =>
        template.length === 0
          ? isJsonValue(item)
          : matchesTemplate(item, template[0]),
      )
    );
  }

  if (!isRecord(template) || !isRecord(value)) return false;
  const expectedKeys = Object.keys(template);
  return (
    expectedKeys.length === Object.keys(value).length &&
    expectedKeys.every(
      (key) => Object.hasOwn(value, key) && matchesTemplate(value[key], template[key]),
    )
  );
}

function isJsonValue(value: unknown): boolean {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isJsonValue);
  return isRecord(value) && Object.values(value).every(isJsonValue);
}

function isLocalizedText(value: unknown): value is LocalizedText {
  return (
    isRecord(value) &&
    Object.keys(value).length === 2 &&
    typeof value["fr"] === "string" &&
    typeof value["en"] === "string"
  );
}

export function isSafePortfolioUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  if (parsePortfolioMediaReference(value)) return true;
  if (value.startsWith("/") && !value.startsWith("//")) return true;

  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function isPortfolioCmsDocument(value: unknown): value is PortfolioCmsDocument {
  if (!isRecord(value) || Object.keys(value).length !== 2) return false;
  const pages = value["pages"];
  const site = value["site"];

  if (
    !isRecord(pages) ||
    Object.keys(pages).length !== 2 ||
    !matchesTemplate(pages["fr"], portfolioContent.fr) ||
    !matchesTemplate(pages["en"], portfolioContent.en) ||
    !isRecord(site) ||
    Object.keys(site).length !== 6
  ) {
    return false;
  }

  const media = site["media"];
  const seo = site["seo"];
  const contact = site["contact"];
  const socialProfiles = site["socialProfiles"];
  const projectFilters = site["projectFilters"];

  if (
    typeof site["brandName"] !== "string" ||
    site["brandName"].trim().length === 0 ||
    site["brandName"].length > 80 ||
    !isRecord(media) ||
    Object.keys(media).length !== 6 ||
    !["logo", "footerLogo", "favicon", "heroImage", "portrait", "cv"].every(
      (key) => isSafePortfolioUrl(media[key]),
    ) ||
    ["logo", "footerLogo", "favicon", "heroImage"].some((key) =>
      parsePortfolioMediaReference(media[key]),
    ) ||
    !isRecord(seo) ||
    Object.keys(seo).length !== 3 ||
    !isLocalizedText(seo["title"]) ||
    !isLocalizedText(seo["description"]) ||
    typeof seo["author"] !== "string" ||
    !isRecord(contact) ||
    Object.keys(contact).length !== 3 ||
    typeof contact["email"] !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact["email"]) ||
    typeof contact["whatsappNumber"] !== "string" ||
    contact["whatsappNumber"].length > 40 ||
    typeof contact["formEndpoint"] !== "string" ||
    !isSafePortfolioUrl(contact["formEndpoint"]) ||
    !contact["formEndpoint"].startsWith("https://") ||
    !Array.isArray(socialProfiles) ||
    !Array.isArray(projectFilters)
  ) {
    return false;
  }

  const socialIds = new Set(["linkedin", "behance", "instagram", "whatsapp"]);
  const filterIds = new Set(["all", "identity", "ui-ux", "audiovisual", "community", "graphic", "reproduction"]);

  return (
    socialProfiles.every(
      (profile) =>
        isRecord(profile) &&
        Object.keys(profile).length === 5 &&
        typeof profile["id"] === "string" &&
        socialIds.has(profile["id"]) &&
        typeof profile["label"] === "string" &&
        isSafePortfolioUrl(profile["href"]) &&
        (profile["priority"] === "primary" || profile["priority"] === "secondary") &&
        typeof profile["is_active"] === "boolean",
    ) &&
    new Set(socialProfiles.map((profile) => (isRecord(profile) ? profile["id"] : ""))).size ===
      socialProfiles.length &&
    projectFilters.every(
      (filter) =>
        isRecord(filter) &&
        Object.keys(filter).length === 3 &&
        typeof filter["id"] === "string" &&
        filterIds.has(filter["id"]) &&
        isLocalizedText(filter["label"]) &&
        typeof filter["is_active"] === "boolean",
    ) &&
    new Set(projectFilters.map((filter) => (isRecord(filter) ? filter["id"] : ""))).size ===
      projectFilters.length &&
    isJsonValue(value)
  );
}

export function isPortfolioLanguage(value: string): value is Language {
  return value === "fr" || value === "en";
}
