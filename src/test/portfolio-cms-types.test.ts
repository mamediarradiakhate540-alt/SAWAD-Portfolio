import { describe, expect, it } from "vitest";

import { clonePortfolioCmsDocument } from "@/lib/portfolio-cms-defaults";
import { isPortfolioCmsDocument } from "@/lib/portfolio-cms-types";

describe("isPortfolioCmsDocument", () => {
  it("accepts the editor's complete static-content defaults", () => {
    expect(isPortfolioCmsDocument(clonePortfolioCmsDocument())).toBe(true);
  });

  it("rejects unsafe resource URLs before publishing", () => {
    const document = clonePortfolioCmsDocument();
    document.site.media.logo = "javascript:alert(1)";

    expect(isPortfolioCmsDocument(document)).toBe(false);
  });

  it("accepts private site-asset references for all six media fields", () => {
    const document = clonePortfolioCmsDocument();
    const reference =
      "sawad-site-media://11111111-1111-4111-8111-111111111111-brand.png";
    document.site.media.logo = reference;
    document.site.media.footerLogo = reference;
    document.site.media.favicon = reference;
    document.site.media.heroImage = reference;
    document.site.media.portrait = reference;
    document.site.media.cv =
      "sawad-site-media://22222222-2222-4222-8222-222222222222-cv.pdf";

    expect(isPortfolioCmsDocument(document)).toBe(true);
  });

  it("rejects a site-asset reference with a media type that does not match its field", () => {
    const document = clonePortfolioCmsDocument();
    document.site.media.favicon =
      "sawad-site-media://11111111-1111-4111-8111-111111111111-cv.pdf";

    expect(isPortfolioCmsDocument(document)).toBe(false);
  });

  it("rejects an incomplete page shape", () => {
    const document = clonePortfolioCmsDocument();
    const invalid = {
      ...document,
      pages: {
        ...document.pages,
        fr: {
          ...document.pages.fr,
          home: { ...document.pages.fr.home, introduction: 42 },
        },
      },
    };

    expect(isPortfolioCmsDocument(invalid)).toBe(false);
  });
});
