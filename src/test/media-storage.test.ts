import { describe, expect, it } from "vitest";

import {
  getPortfolioMediaKind,
  isPortfolioObjectPath,
  isPortfolioResourceObjectPath,
  isPortfolioSiteAssetObjectPath,
  createPortfolioSiteAssetUploadTarget,
  createPortfolioResourceObjectPath,
  parsePortfolioSiteAssetReference,
  validatePortfolioMediaFile,
  validatePortfolioSiteAssetFile,
} from "@/lib/supabase/media-storage";

describe("portfolio media storage validation", () => {
  it("accepts supported media types and rejects unsupported types", () => {
    expect(getPortfolioMediaKind("image/webp")).toBe("image");
    expect(getPortfolioMediaKind("video/quicktime")).toBe("video");
    expect(getPortfolioMediaKind("application/pdf")).toBe("pdf");
    expect(getPortfolioMediaKind("application/octet-stream")).toBeNull();
  });

  it("rejects files that exceed the configured bucket limit", () => {
    const largeVideo = {
      name: "portfolio.mov",
      size: 1_500 * 1024 * 1024,
      type: "video/quicktime",
    };

    expect(validatePortfolioMediaFile(largeVideo, 100 * 1024 * 1024)).toContain(
      "La limite Storage configurée est",
    );
    expect(validatePortfolioMediaFile(largeVideo, null)).toContain(
      "La limite Storage configurée est",
    );
  });

  it("accepts only project-scoped object paths", () => {
    const projectId = "11111111-1111-4111-8111-111111111111";
    expect(
      isPortfolioObjectPath(
        `${projectId}/22222222-2222-4222-8222-222222222222-cover.png`,
        projectId,
      ),
    ).toBe(true);
    expect(isPortfolioObjectPath("../cover.png", projectId)).toBe(false);
    expect(
      isPortfolioObjectPath(
        "33333333-3333-4333-8333-333333333333/22222222-2222-4222-8222-222222222222-cover.png",
        projectId,
      ),
    ).toBe(false);
  });

  it("creates and validates resource paths in their dedicated storage namespace", () => {
    const path = createPortfolioResourceObjectPath("support de cours.pdf");

    expect(path).toMatch(/^portfolio-resources\/[0-9a-f-]{36}-support-de-cours\.pdf$/i);
    expect(isPortfolioResourceObjectPath(path)).toBe(true);
    expect(
      isPortfolioResourceObjectPath(
        "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222-document.pdf",
      ),
    ).toBe(false);
  });

  it("creates a dedicated site-asset path and stable CMS reference", () => {
    const target = createPortfolioSiteAssetUploadTarget({
      name: "Sawad logo.png",
      type: "image/png",
    });

    expect(target.objectPath).toMatch(
      /^portfolio-site-assets\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}-Sawad-logo\.png$/i,
    );
    expect(isPortfolioSiteAssetObjectPath(target.objectPath)).toBe(true);
    expect(parsePortfolioSiteAssetReference(target.reference)).toBe(target.objectPath);
  });

  it("validates site media type, extension, and field-specific size", () => {
    expect(
      validatePortfolioSiteAssetFile(
        { name: "logo.pdf", size: 1024, type: "application/pdf" },
        "logo",
        50 * 1024 * 1024,
      ),
    ).toContain("image");
    expect(
      validatePortfolioSiteAssetFile(
        { name: "logo.pdf", size: 1024, type: "image/png" },
        "logo",
        50 * 1024 * 1024,
      ),
    ).toContain("extension");
    expect(
      validatePortfolioSiteAssetFile(
        { name: "logo.png", size: 6 * 1024 * 1024, type: "image/png" },
        "logo",
        50 * 1024 * 1024,
      ),
    ).toContain("limite");
    expect(
      validatePortfolioSiteAssetFile(
        { name: "cv.pdf", size: 1024, type: "application/pdf" },
        "cv",
        50 * 1024 * 1024,
      ),
    ).toBeNull();
  });

  it("accepts supported uploads for each of the six global media fields", () => {
    const uploads = [
      ["logo", "brand.png", "image/png"],
      ["footerLogo", "footer.webp", "image/webp"],
      ["favicon", "favicon.png", "image/png"],
      ["heroImage", "hero.avif", "image/avif"],
      ["portrait", "portrait.jpg", "image/jpeg"],
      ["cv", "portfolio.pdf", "application/pdf"],
    ] as const;

    for (const [field, name, type] of uploads) {
      expect(
        validatePortfolioSiteAssetFile(
          { name, size: 1024, type },
          field,
          50 * 1024 * 1024,
        ),
      ).toBeNull();
    }
  });
});
