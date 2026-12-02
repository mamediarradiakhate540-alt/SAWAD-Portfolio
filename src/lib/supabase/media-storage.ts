export const PORTFOLIO_MEDIA_BUCKET = "sawad-portfolio-media";
export const STANDARD_UPLOAD_LIMIT_BYTES = 6 * 1024 * 1024;
export const RESUMABLE_UPLOAD_CHUNK_BYTES = 6 * 1024 * 1024;
export const FALLBACK_UPLOAD_LIMIT_BYTES = 50 * 1024 * 1024;

export type PortfolioMediaKind = "image" | "video" | "pdf";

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
