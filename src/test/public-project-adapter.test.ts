import { describe, expect, it } from "vitest";

import { adaptPublishedProject } from "@/lib/supabase/public-project-adapter";
import type { PublishedProject } from "@/lib/supabase/public-project-functions";

const publishedProject: PublishedProject = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "joj-dakar-2026",
  name: "Projet statique",
  display_number: "01",
  category_label: { fr: "Identité", en: "Identity" },
  summary: { fr: "Résumé", en: "Summary" },
  details: {
    role: { fr: "Création", en: "Design" },
    missions: { fr: [], en: [] },
    tools: { fr: [], en: [] },
    static_media_references: [
      {
        kind: "image",
        source_path: "src/assets/projects/joj-dakar/Logo JOJ Dakar 2026-05.jpg",
        label: {
          fr: "Identité visuelle JOJ Dakar 2026",
          en: "Dakar 2026 Youth Olympic Games visual identity",
        },
        alt: {
          fr: "Identité visuelle JOJ Dakar 2026",
          en: "Dakar 2026 Youth Olympic Games visual identity",
        },
      },
      {
        kind: "document",
        source_path: "src/assets/projects/joj-dakar/CHARTE GRAPHIQUE.pdf",
        label: {
          fr: "Charte graphique JOJ Dakar 2026 (PDF)",
          en: "Dakar 2026 visual guidelines (PDF)",
        },
      },
    ],
  },
  status: "published",
  sort_order: 0,
  is_featured: false,
  published_at: "2026-01-01T00:00:00.000Z",
  created_at: null,
  updated_at: null,
  categories: [{ id: "identity", label: { fr: "Identité", en: "Identity" } }],
  media: [],
};

describe("adaptPublishedProject", () => {
  it("resolves validated local media references when hosted media is not attached", () => {
    const adapted = adaptPublishedProject(publishedProject);

    expect(adapted).not.toBeNull();
    expect(adapted?.details).not.toHaveProperty("static_media_references");
    expect(adapted?.gallery).toHaveLength(1);
    expect(adapted?.gallery[0]?.src).toBeTruthy();
    expect(adapted?.attachments.map((attachment) => attachment.kind)).toEqual(["document"]);
  });

  it("rejects malformed local media metadata", () => {
    const adapted = adaptPublishedProject({
      ...publishedProject,
      details: {
        ...publishedProject.details,
        static_media_references: [{ kind: "image", source_path: "../outside.png" }],
      },
    });

    expect(adapted).toBeNull();
  });

  it("orders the hosted cover first and adapts hosted videos and PDFs", async () => {
    const adapted = adaptPublishedProject({
      ...publishedProject,
      media: [
        {
          id: "44444444-4444-4444-8444-444444444444",
          kind: "pdf",
          role: "project_document",
          content_type: "application/pdf",
          label: { fr: "Dossier", en: "Case study" },
          alt_text: null,
          sort_order: 2,
          signed_url: "https://example.supabase.co/storage/v1/object/sign/sawad-portfolio-media/case.pdf",
        },
        {
          id: "33333333-3333-4333-8333-333333333333",
          kind: "video",
          role: "project_video",
          content_type: "video/mp4",
          label: { fr: "Vidéo", en: "Video" },
          alt_text: null,
          sort_order: 1,
          signed_url:
            "https://example.supabase.co/storage/v1/object/sign/sawad-portfolio-media/video.mp4",
        },
        {
          id: "22222222-2222-4222-8222-222222222222",
          kind: "image",
          role: "gallery",
          content_type: "image/jpeg",
          label: { fr: "Galerie", en: "Gallery" },
          alt_text: null,
          sort_order: 0,
          signed_url:
            "https://example.supabase.co/storage/v1/object/sign/sawad-portfolio-media/gallery.jpg",
        },
        {
          id: "11111111-1111-4111-8111-111111111112",
          kind: "image",
          role: "cover",
          content_type: "image/png",
          label: { fr: "Couverture", en: "Cover" },
          alt_text: { fr: "Visuel principal", en: "Main artwork" },
          sort_order: 3,
          signed_url:
            "https://example.supabase.co/storage/v1/object/sign/sawad-portfolio-media/cover.png",
        },
      ],
    });

    expect(adapted?.gallery.map((item) => item.src)).toEqual([
      "https://example.supabase.co/storage/v1/object/sign/sawad-portfolio-media/cover.png",
      "https://example.supabase.co/storage/v1/object/sign/sawad-portfolio-media/gallery.jpg",
    ]);
    expect(adapted?.attachments.map((item) => item.kind)).toEqual(["video", "document"]);
    const video = adapted?.attachments[0];
    expect(video?.kind).toBe("video");
    if (video?.kind === "video") {
      expect(video.contentType).toBe("video/mp4");
      expect(video.src).toContain("video.mp4");
    }
  });

  it("rejects non-HTTPS hosted media URLs", () => {
    const adapted = adaptPublishedProject({
      ...publishedProject,
      media: [
        {
          id: "11111111-1111-4111-8111-111111111112",
          kind: "image",
          role: "cover",
          content_type: "image/png",
          label: { fr: "Couverture", en: "Cover" },
          alt_text: null,
          sort_order: 0,
          signed_url: "http://example.test/cover.png",
        },
      ],
    });

    expect(adapted).toBeNull();
  });
});
