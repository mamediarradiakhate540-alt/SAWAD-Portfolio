import cvPdf from "@/assets/CV_2026-11-14_Mame Diarra_Diakhate.pdf";

const legacyDevelopmentCvPath = "/src/assets/CV_2026-11-14_Mame Diarra_Diakhate.pdf";

export const cvDownloadUrl = cvPdf;

export function resolvePortfolioCvUrl(value: string): string {
  try {
    const path = decodeURIComponent(new URL(value, "https://portfolio.invalid").pathname);
    return path === legacyDevelopmentCvPath ? cvDownloadUrl : value;
  } catch {
    return value;
  }
}
