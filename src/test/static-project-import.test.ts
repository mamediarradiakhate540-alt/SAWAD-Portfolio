import { describe, expect, it } from "vitest";

import { projects as staticProjects } from "@/lib/portfolio";
import { buildStaticProjectImportPayload } from "@/lib/static-project-import";

describe("buildStaticProjectImportPayload", () => {
  it("preserves every static project, its categories, draft status, and local media references", async () => {
    const payload = await buildStaticProjectImportPayload();

    expect(payload).toHaveLength(staticProjects.length);

    payload.forEach((project, index) => {
      const source = staticProjects[index];
      expect(source).toBeDefined();
      expect(project).toMatchObject({
        slug: source?.slug,
        name: source?.name,
        display_number: source?.number,
        category_label: source?.category,
        summary: source?.details.summary,
        categoryIds: source?.categories,
        status: "draft",
        sort_order: index,
        is_featured: false,
      });
      expect(project.details.static_media_references.length).toBe(
        (source?.gallery.length ?? 0) + (source?.attachments.length ?? 0),
      );
      expect(
        project.details.static_media_references.every((media) =>
          media.source_path.startsWith("src/assets/"),
        ),
      ).toBe(true);
    });
  });

});
