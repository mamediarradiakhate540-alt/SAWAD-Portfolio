import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";

import { createSupabaseServerClient } from "./server";
import {
  getPortfolioMediaKind,
  isPortfolioObjectPath,
  PORTFOLIO_MEDIA_BUCKET,
} from "./media-storage";

type JsonValue = null | boolean | number | string | JsonValue[] | JsonObject;
type JsonObject = { [key: string]: JsonValue };

export type PublishedProjectCategory = {
  id: string;
  label: JsonValue;
};

export type PublishedProjectMedia = {
  id: string;
  kind: "image" | "video" | "pdf";
  role: "cover" | "gallery" | "project_video" | "project_document";
  content_type: string;
  label: JsonValue;
  alt_text: JsonValue | null;
  sort_order: number;
  signed_url: string;
};

export type PublishedProject = {
  id: string;
  slug: string;
  name: string;
  display_number: string | null;
  category_label: JsonValue;
  summary: JsonValue;
  details: JsonObject;
  status: "published";
  sort_order: number;
  is_featured: boolean;
  published_at: string;
  created_at: string | null;
  updated_at: string | null;
  categories: PublishedProjectCategory[];
  media: PublishedProjectMedia[];
};

type PublicFunctionFailure = {
  ok: false;
  code: "unavailable" | "not_found" | "invalid_input";
};

type PublishedProjectListResult =
  { ok: true; projects: PublishedProject[] } | { ok: false; code: "unavailable" };

type PublishedProjectResult = { ok: true; project: PublishedProject } | PublicFunctionFailure;

type SupabaseServerClient = ReturnType<typeof createSupabaseServerClient>;
type ProjectCategoryAssignment = {
  project_id: string;
  category_id: string;
  sort_order: number;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isJsonValue(value: unknown): value is JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return true;
  }

  if (typeof value === "number") {
    return Number.isFinite(value);
  }

  if (Array.isArray(value)) {
    return value.every(isJsonValue);
  }

  return isRecord(value) && Object.values(value).every(isJsonValue);
}

function isJsonObject(value: unknown): value is JsonObject {
  return isRecord(value) && isJsonValue(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isNullableJsonValue(value: unknown): value is JsonValue | null {
  return value === null || isJsonValue(value);
}

function parsePublishedProject(value: unknown): PublishedProject | null {
  if (
    !isRecord(value) ||
    typeof value["id"] !== "string" ||
    !uuidPattern.test(value["id"]) ||
    typeof value["slug"] !== "string" ||
    !slugPattern.test(value["slug"]) ||
    typeof value["name"] !== "string" ||
    value["name"].length < 1 ||
    value["name"].length > 180 ||
    !isNullableString(value["display_number"]) ||
    value["category_label"] === null ||
    !isJsonValue(value["category_label"]) ||
    value["summary"] === null ||
    !isJsonValue(value["summary"]) ||
    !isJsonObject(value["details"]) ||
    value["status"] !== "published" ||
    typeof value["sort_order"] !== "number" ||
    !Number.isInteger(value["sort_order"]) ||
    value["sort_order"] < 0 ||
    typeof value["is_featured"] !== "boolean" ||
    typeof value["published_at"] !== "string" ||
    value["published_at"].length === 0 ||
    !isNullableString(value["created_at"]) ||
    !isNullableString(value["updated_at"])
  ) {
    return null;
  }

  return {
    id: value["id"],
    slug: value["slug"],
    name: value["name"],
    display_number: value["display_number"],
    category_label: value["category_label"],
    summary: value["summary"],
    details: value["details"],
    status: "published",
    sort_order: value["sort_order"],
    is_featured: value["is_featured"],
    published_at: value["published_at"],
    created_at: value["created_at"],
    updated_at: value["updated_at"],
    categories: [],
    media: [],
  };
}

function parsePublishedProjects(value: unknown): PublishedProject[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const projects: PublishedProject[] = [];
  for (const row of value) {
    const project = parsePublishedProject(row);
    if (!project) {
      return null;
    }
    projects.push(project);
  }

  return projects;
}

function parseAssignments(value: unknown): ProjectCategoryAssignment[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const assignments: ProjectCategoryAssignment[] = [];
  for (const row of value) {
    if (
      !isRecord(row) ||
      typeof row["project_id"] !== "string" ||
      !uuidPattern.test(row["project_id"]) ||
      typeof row["category_id"] !== "string" ||
      row["category_id"].length === 0 ||
      typeof row["sort_order"] !== "number" ||
      !Number.isInteger(row["sort_order"]) ||
      row["sort_order"] < 0
    ) {
      return null;
    }
    assignments.push({
      project_id: row["project_id"],
      category_id: row["category_id"],
      sort_order: row["sort_order"],
    });
  }

  return assignments;
}

function parseCategories(value: unknown): PublishedProjectCategory[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const categories: PublishedProjectCategory[] = [];
  for (const row of value) {
    if (
      !isRecord(row) ||
      typeof row["id"] !== "string" ||
      row["id"].length === 0 ||
      row["label"] === null ||
      !isJsonValue(row["label"])
    ) {
      return null;
    }
    categories.push({ id: row["id"], label: row["label"] });
  }

  return categories;
}

async function attachCategories(
  supabase: SupabaseServerClient,
  projects: PublishedProject[],
): Promise<boolean> {
  if (projects.length === 0) {
    return true;
  }

  const projectIds = projects.map((project) => project.id);
  const { data: assignmentData, error: assignmentError } = await supabase
    .from("project_category_assignments")
    .select("project_id,category_id,sort_order")
    .in("project_id", projectIds)
    .order("sort_order", { ascending: true });

  if (assignmentError) {
    return false;
  }

  const assignments = parseAssignments(assignmentData);
  if (!assignments || assignments.some((item) => !projectIds.includes(item.project_id))) {
    return false;
  }

  const categoryIds = [...new Set(assignments.map((item) => item.category_id))];
  if (categoryIds.length === 0) {
    return true;
  }

  const { data: categoryData, error: categoryError } = await supabase
    .from("project_categories")
    .select("id,label")
    .in("id", categoryIds)
    .order("sort_order", { ascending: true });

  if (categoryError) {
    return false;
  }

  const categories = parseCategories(categoryData);
  if (!categories || categories.length !== categoryIds.length) {
    return false;
  }

  const categoriesById = new Map(categories.map((category) => [category.id, category]));
  const projectsById = new Map(projects.map((project) => [project.id, project]));
  for (const assignment of assignments) {
    const project = projectsById.get(assignment.project_id);
    const category = categoriesById.get(assignment.category_id);
    if (!project || !category) {
      return false;
    }
    project.categories.push(category);
  }

  return true;
}

function parsePublishedProjectMedia(value: unknown): Array<{
  project_id: string;
  object_path: string;
  media: Omit<PublishedProjectMedia, "signed_url">;
}> | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const media: Array<{
    project_id: string;
    object_path: string;
    media: Omit<PublishedProjectMedia, "signed_url">;
  }> = [];
  for (const row of value) {
    if (
      !isRecord(row) ||
      typeof row["id"] !== "string" ||
      !uuidPattern.test(row["id"]) ||
      typeof row["project_id"] !== "string" ||
      !uuidPattern.test(row["project_id"]) ||
      !isPortfolioObjectPath(row["object_path"], row["project_id"]) ||
      (row["kind"] !== "image" && row["kind"] !== "video" && row["kind"] !== "pdf") ||
      !(
        row["role"] === "cover" ||
        row["role"] === "gallery" ||
        row["role"] === "project_video" ||
        row["role"] === "project_document"
      ) ||
      !isJsonValue(row["label"]) ||
      !isNullableJsonValue(row["alt_text"]) ||
      typeof row["sort_order"] !== "number" ||
      !Number.isInteger(row["sort_order"]) ||
      row["sort_order"] < 0 ||
      row["is_public"] !== true ||
      (row["kind"] === "image" && row["role"] !== "cover" && row["role"] !== "gallery") ||
      (row["kind"] === "video" && row["role"] !== "project_video") ||
      (row["kind"] === "pdf" && row["role"] !== "project_document") ||
      !isRecord(row["metadata"]) ||
      typeof row["metadata"]["content_type"] !== "string" ||
      getPortfolioMediaKind(row["metadata"]["content_type"]) !== row["kind"]
    ) {
      return null;
    }

    media.push({
      project_id: row["project_id"],
      object_path: row["object_path"],
      media: {
        id: row["id"],
        kind: row["kind"],
        role: row["role"],
        content_type: row["metadata"]["content_type"],
        label: row["label"],
        alt_text: row["alt_text"],
        sort_order: row["sort_order"],
      },
    });
  }
  return media;
}

async function attachPublishedProjectMedia(
  supabase: SupabaseServerClient,
  projects: PublishedProject[],
): Promise<boolean> {
  if (projects.length === 0) {
    return true;
  }

  const projectIds = projects.map((project) => project.id);
  const { data: mediaData, error: mediaError } = await supabase
    .from("media_assets")
    .select("id,project_id,object_path,kind,role,label,alt_text,sort_order,is_public,metadata")
    .in("project_id", projectIds)
    .in("kind", ["image", "video", "pdf"])
    .in("role", ["cover", "gallery", "project_video", "project_document"])
    .eq("is_public", true)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  if (mediaError) {
    return false;
  }

  const parsedMedia = parsePublishedProjectMedia(mediaData);
  if (!parsedMedia || parsedMedia.some((item) => !projectIds.includes(item.project_id))) {
    return false;
  }

  if (parsedMedia.length === 0) {
    return true;
  }

  const { data: signedUrls, error: signingError } = await supabase.storage
    .from(PORTFOLIO_MEDIA_BUCKET)
    .createSignedUrls(
      parsedMedia.map((item) => item.object_path),
      3600,
    );

  if (signingError || !Array.isArray(signedUrls) || signedUrls.length !== parsedMedia.length) {
    return false;
  }

  const signedUrlById = new Map(
    parsedMedia.map((item, index) => {
      const signedUrl = signedUrls[index]?.signedUrl;
      return [item.media.id, typeof signedUrl === "string" ? signedUrl : null] as const;
    }),
  );
  if ([...signedUrlById.values()].some((url) => url === null)) {
    return false;
  }

  const projectsById = new Map(projects.map((project) => [project.id, project]));
  for (const item of parsedMedia) {
    const project = projectsById.get(item.project_id);
    const signedUrl = signedUrlById.get(item.media.id);
    if (!project || !signedUrl) {
      return false;
    }
    project.media.push({ ...item.media, signed_url: signedUrl });
  }

  return true;
}

function unavailable(): { ok: false; code: "unavailable" } {
  setResponseStatus(503);
  return { ok: false, code: "unavailable" };
}

export const listPublishedProjects = createServerFn({ method: "GET" }).handler(
  async (): Promise<PublishedProjectListResult> => {
    try {
      const supabase = createSupabaseServerClient();
      const { data, error } = await supabase
        .from("projects")
        .select(
          "id,slug,name,display_number,category_label,summary,details,status,sort_order,is_featured,published_at,created_at,updated_at",
        )
        .eq("status", "published")
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });

      if (error) {
        return unavailable();
      }

      const projects = parsePublishedProjects(data);
      if (
        !projects ||
        !(await attachCategories(supabase, projects)) ||
        !(await attachPublishedProjectMedia(supabase, projects))
      ) {
        return unavailable();
      }

      return { ok: true, projects };
    } catch {
      return unavailable();
    }
  },
);

export const getPublishedProjectBySlug = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => {
    if (!isRecord(input) || typeof input["slug"] !== "string") {
      return null;
    }
    return slugPattern.test(input["slug"]) ? { slug: input["slug"] } : null;
  })
  .handler(async ({ data }): Promise<PublishedProjectResult> => {
    if (!data) {
      setResponseStatus(400);
      return { ok: false, code: "invalid_input" };
    }

    try {
      const supabase = createSupabaseServerClient();
      const { data: projectData, error: projectError } = await supabase
        .from("projects")
        .select(
          "id,slug,name,display_number,category_label,summary,details,status,sort_order,is_featured,published_at,created_at,updated_at",
        )
        .eq("slug", data.slug)
        .eq("status", "published")
        .maybeSingle();

      if (projectError) {
        return unavailable();
      }

      if (!projectData) {
        setResponseStatus(404);
        return { ok: false, code: "not_found" };
      }

      const project = parsePublishedProject(projectData);
      if (
        !project ||
        !(await attachCategories(supabase, [project])) ||
        !(await attachPublishedProjectMedia(supabase, [project]))
      ) {
        return unavailable();
      }

      return { ok: true, project };
    } catch {
      return unavailable();
    }
  });
