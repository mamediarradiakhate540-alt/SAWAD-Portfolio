import type { LocalizedText } from "@/lib/portfolio";

export type StaticPortfolioMediaReference =
  | {
      kind: "image";
      source_path: string;
      label: LocalizedText;
      alt: LocalizedText;
    }
  | {
      kind: "document";
      source_path: string;
      label: LocalizedText;
    }
  | {
      kind: "video";
      source_path: string;
      label: LocalizedText;
      loadingLabel: LocalizedText;
      loadError: LocalizedText;
    };

export type StaticPortfolioImportProject = {
  slug: string;
  name: string;
  display_number: string;
  category_label: LocalizedText;
  summary: LocalizedText;
  details: {
    detailIntro?: LocalizedText;
    context?: LocalizedText;
    objective?: LocalizedText;
    problem?: LocalizedText;
    role: LocalizedText;
    collaboration?: LocalizedText;
    approach?: Record<"fr" | "en", string[]>;
    deliverables?: Record<"fr" | "en", string[]>;
    results?: LocalizedText;
    missions: Record<"fr" | "en", string[]>;
    tools: Record<"fr" | "en", string[]>;
    static_media_references: StaticPortfolioMediaReference[];
  };
  categoryIds: string[];
  status: "draft";
  sort_order: number;
  is_featured: false;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLocalizedText(value: unknown): value is LocalizedText {
  return (
    isRecord(value) &&
    Object.keys(value).length === 2 &&
    typeof value["fr"] === "string" &&
    typeof value["en"] === "string"
  );
}

function hasExpectedKeys(value: Record<string, unknown>, keys: string[]) {
  return (
    Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key))
  );
}

function isSourcePath(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.startsWith("src/assets/") &&
    !value.split("/").some((segment) => segment === "." || segment === "..")
  );
}

export function isStaticPortfolioMediaReference(
  value: unknown,
): value is StaticPortfolioMediaReference {
  if (!isRecord(value) || !isSourcePath(value["source_path"]) || !isLocalizedText(value["label"])) {
    return false;
  }

  if (value["kind"] === "image") {
    return (
      hasExpectedKeys(value, ["kind", "source_path", "label", "alt"]) &&
      isLocalizedText(value["alt"])
    );
  }

  if (value["kind"] === "document") {
    return hasExpectedKeys(value, ["kind", "source_path", "label"]);
  }

  return (
    value["kind"] === "video" &&
    hasExpectedKeys(value, ["kind", "source_path", "label", "loadingLabel", "loadError"]) &&
    isLocalizedText(value["loadingLabel"]) &&
    isLocalizedText(value["loadError"])
  );
}

export function isStaticPortfolioMediaReferenceList(
  value: unknown,
): value is StaticPortfolioMediaReference[] {
  return Array.isArray(value) && value.every(isStaticPortfolioMediaReference);
}
