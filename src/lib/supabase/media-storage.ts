export const PORTFOLIO_MEDIA_BUCKET = "sawad-portfolio-media";
export const STANDARD_UPLOAD_LIMIT_BYTES = 6 * 1024 * 1024;
export const RESUMABLE_UPLOAD_CHUNK_BYTES = 6 * 1024 * 1024;
export const FALLBACK_UPLOAD_LIMIT_BYTES = 50 * 1024 * 1024;

export type PortfolioMediaKind = "image" | "video" | "pdf";
export type PortfolioSiteAssetField =
  | "logo"
  | "footerLogo"
  | "favicon"
  | "heroImage"
  | "portrait"
  | "cv";

const siteAssetMimeTypes: Record<PortfolioSiteAssetField, readonly string[]> = {
  logo: ["image/png", "image/jpeg", "image/webp", "image/avif"],
  footerLogo: ["image/png", "image/jpeg", "image/webp", "image/avif"],
  favicon: ["image/png", "image/webp"],
  heroImage: ["image/png", "image/jpeg", "image/webp", "image/avif"],
  portrait: ["image/png", "image/jpeg", "image/webp", "image/avif"],
  cv: ["application/pdf"],
};

const extensionByMimeType: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/avif": "avif",
  "application/pdf": "pdf",
};

const maxBytesBySiteAssetField: Record<PortfolioSiteAssetField, number> = {
  logo: 5 * 1024 * 1024,
  footerLogo: 5 * 1024 * 1024,
  favicon: 1024 * 1024,
  heroImage: 25 * 1024 * 1024,
  portrait: 10 * 1024 * 1024,
  cv: 20 * 1024 * 1024,
};

const siteAssetReferencePattern =
  /^sawad-site-media:\/\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}-[A-Za-z0-9._-]{1,120}\.(?:png|jpg|webp|avif|pdf))$/i;
const siteAssetPathPattern =
  /^portfolio-site-assets\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}-[A-Za-z0-9._-]{1,120}\.(?:png|jpg|webp|avif|pdf)$/i;

const mimeTypeByKind: Record<PortfolioMediaKind, Set<string>> = {
  image: new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]),
  video: new Set(["video/mp4", "video/quicktime", "video/webm"]),
  pdf: new Set(["application/pdf"]),
};

export function getPortfolioMediaKind(contentType: string): PortfolioMediaKind | null {
  for (const kind of ["image", "video", "pdf"] as const) {
    if (mimeTypeByKind[kind].has(contentType)) {
      return kind;
    }
  }
  return null;
}

export function validatePortfolioMediaFile(
  file: Pick<File, "name" | "size" | "type">,
  bucketLimit: number | null,
): string | null {
  if (!getPortfolioMediaKind(file.type)) {
    return "Format non pris en charge. Choisissez une image JPEG, PNG, WebP, AVIF ou GIF, une vidéo MP4, MOV ou WebM, ou un PDF.";
  }

  const maxBytes =
    bucketLimit !== null && Number.isFinite(bucketLimit) && bucketLimit > 0
      ? bucketLimit
      : FALLBACK_UPLOAD_LIMIT_BYTES;

  if (file.size > maxBytes) {
    return `Fichier trop volumineux (${formatFileSize(file.size)}). La limite Storage configurée est ${formatFileSize(maxBytes)}. Vérifiez le forfait et la limite du bucket avant de réessayer.`;
  }

  return null;
}

export function createPortfolioObjectPath(projectId: string, fileName: string): string {
  const safeName = sanitizeFileName(fileName);

  return `${projectId}/${crypto.randomUUID()}-${safeName}`;
}

export function createPortfolioResourceObjectPath(fileName: string): string {
  return `portfolio-resources/${crypto.randomUUID()}-${sanitizeFileName(fileName)}`;
}

export function validatePortfolioSiteAssetFile(
  file: Pick<File, "name" | "size" | "type">,
  field: PortfolioSiteAssetField,
  bucketLimit: number | null,
): string | null {
  const allowedTypes = siteAssetMimeTypes[field];
  if (!allowedTypes.includes(file.type)) {
    return field === "cv"
      ? "Le CV doit être un fichier PDF."
      : "Choisissez une image PNG, JPG, WebP ou AVIF adaptée à ce média.";
  }

  const extension = file.name.split(".").pop()?.toLowerCase();
  const expectedExtension = extensionByMimeType[file.type];
  if (
    !extension ||
    (extension !== expectedExtension && !(file.type === "image/jpeg" && extension === "jpeg"))
  ) {
    return "L’extension du fichier ne correspond pas à son format.";
  }

  const configuredLimit =
    bucketLimit !== null && Number.isFinite(bucketLimit) && bucketLimit > 0
      ? bucketLimit
      : FALLBACK_UPLOAD_LIMIT_BYTES;
  const maxBytes = Math.min(configuredLimit, maxBytesBySiteAssetField[field]);
  if (file.size <= 0 || file.size > maxBytes) {
    return `Fichier trop volumineux (${formatFileSize(file.size)}). La limite pour ce média est ${formatFileSize(maxBytes)}.`;
  }
  return null;
}

export function createPortfolioSiteAssetUploadTarget(file: Pick<File, "name" | "type">): {
  objectPath: string;
  reference: string;
} {
  const extension = extensionByMimeType[file.type];
  if (!extension) {
    throw new Error("Le type de fichier du média global n’est pas pris en charge.");
  }
  let safeName = sanitizeFileName(file.name);
  if (file.type === "image/jpeg" && safeName.toLowerCase().endsWith(".jpeg")) {
    safeName = `${safeName.slice(0, -5)}.jpg`;
  }
  if (
    !safeName.toLowerCase().endsWith(`.${extension}`) &&
    !(file.type === "image/jpeg" && safeName.toLowerCase().endsWith(".jpeg"))
  ) {
    throw new Error("L’extension du fichier ne correspond pas à son format.");
  }
  const fileName = `${crypto.randomUUID()}-${safeName}`;
  return {
    objectPath: `portfolio-site-assets/${fileName}`,
    reference: `sawad-site-media://${fileName}`,
  };
}

export function parsePortfolioSiteAssetReference(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = siteAssetReferencePattern.exec(value);
  return match ? `portfolio-site-assets/${match[1]}` : null;
}

export function isPortfolioSiteAssetObjectPath(value: unknown): value is string {
  return typeof value === "string" && siteAssetPathPattern.test(value);
}

function sanitizeFileName(fileName: string): string {
  return (
    fileName
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(-120) || "media"
  );
}

export function isPortfolioResourceObjectPath(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 160 &&
    /^portfolio-resources\/[0-9a-f-]{36}-[A-Za-z0-9._-]{1,120}$/i.test(value)
  );
}

export function isPortfolioObjectPath(value: unknown, projectId?: string): value is string {
  if (typeof value !== "string" || value.length > 240) {
    return false;
  }

  const pattern = projectId
    ? new RegExp(
        `^${projectId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/[0-9a-f-]{36}-[A-Za-z0-9._-]{1,120}$`,
        "i",
      )
    : /^[0-9a-f-]{36}\/[0-9a-f-]{36}-[A-Za-z0-9._-]{1,120}$/i;

  return pattern.test(value);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "taille inconnue";
  }

  if (bytes < 1024) {
    return `${bytes} o`;
  }

  const units = ["Ko", "Mo", "Go", "To"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`;
}
