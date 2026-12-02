import type {
  Language,
  LocalizedText,
  PortfolioProject,
  ProjectCategoryId,
  ProjectDetails,
} from "@/lib/portfolio";
import { projects as staticPortfolioProjects } from "@/lib/portfolio";
import type { PublishedProject } from "./public-project-functions";
import { isStaticPortfolioMediaReferenceList } from "@/lib/static-media-references";

const projectCategoryIds = new Set<string>([
  "identity",
  "ui-ux",
  "audiovisual",
  "community",
  "graphic",
  "reproduction",
]);

const projectDetailFields = new Set([
  "summary",
  "detailIntro",
  "context",
  "objective",
  "problem",
  "role",
  "collaboration",
  "approach",
  "deliverables",
  "results",
  "missions",
  "tools",
  "static_media_references",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLocalizedText(value: unknown): value is LocalizedText {
  return (
    isRecord(value) &&
    Object.keys(value).length === 2 &&
    typeof value["fr"] === "string" &&
    typeof value["en"] === "string"
  );
}

function isLocalizedStringList(value: unknown): value is Record<Language, string[]> {
  return (
    isRecord(value) &&
    Object.keys(value).length === 2 &&
    Array.isArray(value["fr"]) &&
    value["fr"].every((item) => typeof item === "string") &&
    Array.isArray(value["en"]) &&
    value["en"].every((item) => typeof item === "string")
  );
}

function isProjectCategoryId(value: string): value is ProjectCategoryId {
  return projectCategoryIds.has(value);
}

function sameLocalizedText(left: LocalizedText, right: LocalizedText): boolean {
  return left.fr === right.fr && left.en === right.en;
}

function parseProjectDetails(value: unknown, summary: LocalizedText): ProjectDetails | null {
  if (
    !isRecord(value) ||
    Object.keys(value).some((key) => !projectDetailFields.has(key)) ||
    (value["static_media_references"] !== undefined &&
      !isStaticPortfolioMediaReferenceList(value["static_media_references"]))
  ) {
    return null;
  }

  const embeddedSummary = value["summary"];
  const role = value["role"];
  const missions = value["missions"];
  const tools = value["tools"];
  if (
    (embeddedSummary !== undefined &&
      (!isLocalizedText(embeddedSummary) || !sameLocalizedText(embeddedSummary, summary))) ||
    !isLocalizedText(role) ||
    !isLocalizedStringList(missions) ||
    !isLocalizedStringList(tools)
  ) {
    return null;
  }

  const details: ProjectDetails = { summary, role, missions, tools };

  const detailIntro = value["detailIntro"];
  if (detailIntro !== undefined) {
    if (!isLocalizedText(detailIntro)) return null;
    details.detailIntro = detailIntro;
  }

  const context = value["context"];
  if (context !== undefined) {
    if (!isLocalizedText(context)) return null;
    details.context = context;
  }

  const objective = value["objective"];
  if (objective !== undefined) {
    if (!isLocalizedText(objective)) return null;
    details.objective = objective;
  }

  const problem = value["problem"];
  if (problem !== undefined) {
    if (!isLocalizedText(problem)) return null;
    details.problem = problem;
  }

  const collaboration = value["collaboration"];
  if (collaboration !== undefined) {
    if (!isLocalizedText(collaboration)) return null;
    details.collaboration = collaboration;
  }

  const approach = value["approach"];
  if (approach !== undefined) {
    if (!isLocalizedStringList(approach)) return null;
    details.approach = approach;
  }

  const deliverables = value["deliverables"];
  if (deliverables !== undefined) {
    if (!isLocalizedStringList(deliverables)) return null;
    details.deliverables = deliverables;
  }

  const results = value["results"];
  if (results !== undefined) {
    if (!isLocalizedText(results)) return null;
    details.results = results;
  }

  return details;
}

function adaptStaticMediaReferences(
  value: unknown,
  slug: string,
): {
  gallery: PortfolioProject["gallery"];
  attachments: PortfolioProject["attachments"];
} {
  const gallery: PortfolioProject["gallery"] = [];
  const attachments: PortfolioProject["attachments"] = [];
  if (!isStaticPortfolioMediaReferenceList(value)) {
    return { gallery, attachments };
  }

  const staticProject = staticPortfolioProjects.find((project) => project.slug === slug);
  if (
    !staticProject ||
    value.length !== staticProject.gallery.length + staticProject.attachments.length
  ) {
    return { gallery, attachments };
  }

  let referenceIndex = 0;
  for (const item of staticProject.gallery) {
    const reference = value[referenceIndex];
    if (
      !reference ||
      reference.kind !== "image" ||
      !sameLocalizedText(reference.label, item.label) ||
      !sameLocalizedText(reference.alt, item.alt)
    ) {
      return { gallery: [], attachments: [] };
    }
    referenceIndex += 1;
  }

  for (const item of staticProject.attachments) {
    const reference = value[referenceIndex];
    if (
      !reference ||
      reference.kind !== item.kind ||
      !sameLocalizedText(reference.label, item.label)
    ) {
      return { gallery: [], attachments: [] };
    }

    if (
      item.kind === "video" &&
      (reference.kind !== "video" ||
        !sameLocalizedText(reference.loadingLabel, item.loadingLabel) ||
        !sameLocalizedText(reference.loadError, item.loadError))
    ) {
      return { gallery: [], attachments: [] };
    }
    referenceIndex += 1;
  }

  return { gallery: staticProject.gallery, attachments: staticProject.attachments };
}

export function adaptPublishedProject(project: PublishedProject): PortfolioProject | null {
  if (
    project.status !== "published" ||
    typeof project.slug !== "string" ||
    typeof project.name !== "string" ||
    typeof project.display_number !== "string" ||
    project.display_number.trim().length === 0 ||
    !isLocalizedText(project.category_label) ||
    !isLocalizedText(project.summary) ||
    !Array.isArray(project.categories)
  ) {
    return null;
  }

  const categories: ProjectCategoryId[] = [];
  for (const category of project.categories) {
    if (
      !category ||
      typeof category.id !== "string" ||
      !isProjectCategoryId(category.id) ||
      categories.includes(category.id)
    ) {
      return null;
    }
    categories.push(category.id);
  }

  const details = parseProjectDetails(project.details, project.summary);
  if (!details || !Array.isArray(project.media)) {
    return null;
  }

  const localMedia =
    project.media.length === 0
      ? adaptStaticMediaReferences(project.details["static_media_references"], project.slug)
      : { gallery: [], attachments: [] };
  const gallery = localMedia.gallery;
  const attachments = localMedia.attachments;
  const orderedMedia = [...project.media].sort(
    (left, right) =>
      Number(right.role === "cover") - Number(left.role === "cover") ||
      left.sort_order - right.sort_order ||
      left.id.localeCompare(right.id),
  );

  for (const media of orderedMedia) {
    let mediaUrl: URL;
    try {
      mediaUrl = new URL(media.signed_url);
    } catch {
      return null;
    }

    if (mediaUrl.protocol !== "https:" || !isLocalizedText(media.label)) {
      return null;
    }

    if (media.kind === "image") {
      gallery.push({
        src: media.signed_url,
        label: media.label,
        alt: isLocalizedText(media.alt_text) ? media.alt_text : media.label,
      });
    } else if (media.kind === "video") {
      attachments.push({
        kind: "video",
        src: media.signed_url,
        label: media.label,
        contentType: media.content_type,
        loadingLabel: { fr: "Chargement de la vidéo…", en: "Loading video…" },
        loadError: { fr: "La vidéo n’est pas disponible.", en: "The video is unavailable." },
      });
    } else if (media.kind === "pdf") {
      attachments.push({
        kind: "document",
        src: media.signed_url,
        label: media.label,
      });
    }
  }

  return {
    slug: project.slug,
    name: project.name,
    number: project.display_number,
    isFeatured: project.is_featured,
    sortOrder: project.sort_order,
    categories,
    category: project.category_label,
    details,
    gallery,
    attachments,
  };
}

export function adaptPublishedProjectList(publishedProjects: PublishedProject[]): {
  projects: PortfolioProject[];
  rejectedProjectCount: number;
} {
  const projects: PortfolioProject[] = [];
  let rejectedProjectCount = 0;

  for (const publishedProject of publishedProjects) {
    const project = adaptPublishedProject(publishedProject);
    if (!project) {
      rejectedProjectCount += 1;
      continue;
    }
    projects.push(project);
  }

  return { projects, rejectedProjectCount };
}
