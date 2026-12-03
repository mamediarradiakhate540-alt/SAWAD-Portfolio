import { describe, expect, it } from "vitest";

import { clonePortfolioCmsDocument } from "@/lib/portfolio-cms-defaults";
import {
  assemblePortfolioCmsVersions,
  assemblePublishedPortfolioCmsDocument,
  makePortfolioCmsUpsertRows,
  parsePortfolioCmsStorageRows,
  portfolioCmsSectionNames,
} from "@/lib/portfolio-cms-storage";

describe("portfolio CMS storage mapping", () => {
  it("creates private draft rows for all CMS sections and keeps publication snapshots", () => {
    const publishedDocument = clonePortfolioCmsDocument();
    const initialRows = makePortfolioCmsUpsertRows(
      publishedDocument,
      [],
      "2026-01-01T00:00:00.000Z",
    );
    const publishedRows = initialRows.map((row) => ({
      ...row,
      content: { ...row.content, published: row.content.draft },
    }));
    const existingRows = publishedRows.map((row) => ({
      section: row.section,
      content: row.content,
      updatedAt: row.updated_at,
    }));
    const draftDocument = clonePortfolioCmsDocument();
    draftDocument.site.brandName = "SAWĀD draft";

    const savedRows = makePortfolioCmsUpsertRows(
      draftDocument,
      existingRows,
      "2026-01-02T00:00:00.000Z",
    );

    expect(savedRows.map((row) => row.section)).toEqual([...portfolioCmsSectionNames]);
    expect(savedRows.every((row) => row.is_published === false)).toBe(true);
    expect(savedRows.map((row) => row.content.published)).toEqual(
      publishedRows.map((row) => row.content.published),
    );
    const settingsRow = savedRows.find((row) => row.section === "settings");
    expect(settingsRow?.content.draft).not.toEqual(settingsRow?.content.published);

    const parsedRows = parsePortfolioCmsStorageRows(
      savedRows.map((row) => ({
        ...row,
        updated_at: row.updated_at,
      })),
    );
    expect(parsedRows).not.toBeNull();
  });

  it("rejects CMS storage rows marked publicly published", () => {
    const rows = makePortfolioCmsUpsertRows(
      clonePortfolioCmsDocument(),
      [],
      "2026-01-01T00:00:00.000Z",
    );

    expect(
      parsePortfolioCmsStorageRows(rows.map((row) => ({ ...row, is_published: true }))),
    ).toBeNull();
  });

  it("rejects draft patches with unexpected section keys", () => {
    const rows = makePortfolioCmsUpsertRows(
      clonePortfolioCmsDocument(),
      [],
      "2026-01-01T00:00:00.000Z",
    );
    const malformedRows = rows.map((row) =>
      row.section === "home"
        ? {
            ...row,
            content: {
              ...row.content,
              draft: { ...row.content.draft, unexpected: true },
            },
          }
        : row,
    );

    expect(
      parsePortfolioCmsStorageRows(
        malformedRows.map((row) => ({ ...row, updated_at: row.updated_at })),
      ),
    ).toBeNull();
  });

  it("persists global media references in CMS drafts and parses them after reload", () => {
    const document = clonePortfolioCmsDocument();
    const reference = "sawad-site-media://11111111-1111-4111-8111-111111111111-brand.png";
    document.site.media.logo = reference;
    document.site.media.heroImage =
      "sawad-site-media://22222222-2222-4222-8222-222222222222-hero.webp";
    document.site.media.cv =
      "sawad-site-media://33333333-3333-4333-8333-333333333333-cv.pdf";
    const storedRows = makePortfolioCmsUpsertRows(
      document,
      [],
      "2026-01-03T00:00:00.000Z",
    );
    const reloadedRows = parsePortfolioCmsStorageRows(
      storedRows.map((row) => ({ ...row, updated_at: row.updated_at })),
    );

    expect(reloadedRows).not.toBeNull();
    expect(
      assemblePortfolioCmsVersions(reloadedRows ?? [])?.draft.site.media,
    ).toMatchObject({
      logo: reference,
      heroImage: "sawad-site-media://22222222-2222-4222-8222-222222222222-hero.webp",
      cv: "sawad-site-media://33333333-3333-4333-8333-333333333333-cv.pdf",
    });
  });

  it("requires a complete set of published section snapshots", () => {
    const rows = makePortfolioCmsUpsertRows(
      clonePortfolioCmsDocument(),
      [],
      "2026-01-01T00:00:00.000Z",
    );
    const publishedContent = Object.fromEntries(
      rows.map((row) => [row.section, row.content.draft]),
    );

    expect(assemblePublishedPortfolioCmsDocument(publishedContent)).toEqual(
      clonePortfolioCmsDocument(),
    );
    expect(
      assemblePublishedPortfolioCmsDocument(
        Object.fromEntries(Object.entries(publishedContent).slice(1)),
      ),
    ).toBeNull();
  });
});
