import { projects } from "@/lib/portfolio";
import type {
  StaticPortfolioImportProject,
  StaticPortfolioMediaReference,
} from "./static-media-references";

const staticAssetUrls = import.meta.glob("/src/assets/**/*", {
  eager: true,
  import: "default",
  query: "?url",
}) as Record<string, string>;

const assetUrlBySourcePath = new Map(
  Object.entries(staticAssetUrls).map(([sourcePath, url]) => [sourcePath.replace(/^\/+/, ""), url]),
);

function normalizeAssetUrl(value: string): string {
  try {
    const url = new URL(value, "https://portfolio-assets.invalid");
    if (url.origin === "https://portfolio-assets.invalid") {
      return decodeURIComponent(url.pathname);
    }
    return value;
  } catch {
    return value;
  }
}

const sourcePathByUrl = new Map(
  [...assetUrlBySourcePath].map(([sourcePath, url]) => [normalizeAssetUrl(url), sourcePath]),
);

export function resolveStaticPortfolioAssetUrl(sourcePath: string): string | null {
  return assetUrlBySourcePath.get(sourcePath) ?? null;
}

function getSourcePath(url: string): string {
  const sourcePath = sourcePathByUrl.get(normalizeAssetUrl(url));
  if (!sourcePath) {
    throw new Error("Une référence média du portfolio ne correspond à aucun fichier local.");
  }
  return sourcePath;
}

async function getMediaReferences(
  project: (typeof projects)[number],
): Promise<StaticPortfolioMediaReference[]> {
  const galleryReferences: StaticPortfolioMediaReference[] = project.gallery.map((item) => ({
    kind: "image",
    source_path: getSourcePath(item.src),
    label: item.label,
    alt: item.alt,
  }));
  const attachmentReferences = await Promise.all(
    project.attachments.map(async (attachment): Promise<StaticPortfolioMediaReference> => {
      if (attachment.kind === "document") {
        return {
          kind: "document",
          source_path: getSourcePath(attachment.src),
          label: attachment.label,
        };
      }

      return {
        kind: "video",
        source_path: getSourcePath(attachment.src),
        label: attachment.label,
        loadingLabel: attachment.loadingLabel,
        loadError: attachment.loadError,
      };
    }),
  );

  return [...galleryReferences, ...attachmentReferences];
}

export async function buildStaticProjectImportPayload(): Promise<StaticPortfolioImportProject[]> {
  return Promise.all(
    projects.map(async (project, sortOrder) => {
      const { summary, ...details } = project.details;
      return {
        slug: project.slug,
        name: project.name,
        display_number: project.number,
        category_label: project.category,
        summary,
        details: {
          ...details,
          static_media_references: await getMediaReferences(project),
        },
        categoryIds: [...project.categories],
        status: "draft",
        sort_order: sortOrder,
        is_featured: false,
      };
    }),
  );
}
