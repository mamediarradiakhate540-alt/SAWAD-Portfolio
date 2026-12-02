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
