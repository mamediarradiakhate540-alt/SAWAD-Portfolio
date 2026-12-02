import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";

import { requireAdminMiddleware } from "./admin-middleware";
import { createSupabaseServerClient } from "./server";
import {
  isStaticPortfolioMediaReferenceList,
  type StaticPortfolioMediaReference,
} from "@/lib/static-media-references";
import {
  getPortfolioMediaKind,
  isPortfolioObjectPath,
  PORTFOLIO_MEDIA_BUCKET,
  type PortfolioMediaKind,
} from "./media-storage";
import type { Language, LocalizedText, ProjectDetails } from "@/lib/portfolio";

type JsonValue = null | boolean | number | string | JsonValue[] | JsonObject;
type JsonObject = { [key: string]: JsonValue };

type ProjectStatus = "draft" | "published";
type MediaKind = "image" | "video" | "pdf" | "file";
type MediaRole =
  "cover" | "gallery" | "project_video" | "project_document" | "profile_photo" | "cv";
export type AdminProjectDetailsInput = Omit<ProjectDetails, "summary"> & {
  static_media_references?: StaticPortfolioMediaReference[];
};

export type AdminProjectCategory = {
  id: string;
  label: JsonValue | null;
};

export type AdminProjectListItem = {
  id: string;
  slug: string;
  name: string;
  display_number: string | null;
  status: ProjectStatus;
  sort_order: number;
  is_featured: boolean;
  created_at: string | null;
  updated_at: string | null;
  categories: AdminProjectCategory[];
};

export type AdminProjectMedia = {
  id: string;
  object_path: string;
  signed_url: string | null;
  kind: MediaKind;
  role: MediaRole;
  label: JsonValue | null;
  alt_text: JsonValue | null;
  sort_order: number;
  is_public: boolean;
  metadata: JsonObject;
  created_at: string | null;
  updated_at: string | null;
};

export type AdminProjectDetail = AdminProjectListItem & {
  category_label: JsonValue;
  summary: JsonValue;
  details: JsonObject;
  published_at: string | null;
  media: AdminProjectMedia[];
};

type AdminFunctionFailure = {
  ok: false;
  code: "unavailable" | "not_found" | "invalid_input";
  message?: string;
};

export type AdminProjectListStage =
  | "projects"
  | "project_category_assignments"
  | "project_categories"
  | "configuration"
  | "connection";

export type AdminProjectListFailure = {
  ok: false;
  code: "permission_denied" | "missing_schema" | "invalid_data" | "unavailable";
  stage: AdminProjectListStage;
  message: string;
  diagnosticCode?: string;
};

type ProjectListResult = { ok: true; projects: AdminProjectListItem[] } | AdminProjectListFailure;

type ProjectDetailResult = { ok: true; project: AdminProjectDetail } | AdminFunctionFailure;

type SupabaseServerClient = ReturnType<typeof createSupabaseServerClient>;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const publicProjectCategoryIds = new Set<string>([
  "identity",
  "ui-ux",
  "audiovisual",
  "community",
  "graphic",
  "reproduction",
]);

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

function parseLocalizedText(value: unknown): LocalizedText | null {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 2 ||
    typeof value["fr"] !== "string" ||
    typeof value["en"] !== "string"
  ) {
    return null;
  }

  return { fr: value["fr"], en: value["en"] };
}

function parseLocalizedStringList(value: unknown): Record<Language, string[]> | null {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 2 ||
    !Array.isArray(value["fr"]) ||
    !value["fr"].every((item) => typeof item === "string") ||
    !Array.isArray(value["en"]) ||
    !value["en"].every((item) => typeof item === "string")
  ) {
    return null;
  }

  return { fr: value["fr"], en: value["en"] };
}

function parseProjectDetailsInput(value: unknown): AdminProjectDetailsInput | null {
  const allowedFields = new Set([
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
  if (!isRecord(value) || Object.keys(value).some((key) => !allowedFields.has(key))) {
    return null;
  }

  const role = parseLocalizedText(value["role"]);
  const missions = parseLocalizedStringList(value["missions"]);
  const tools = parseLocalizedStringList(value["tools"]);
  if (!role || !role.fr.trim() || !role.en.trim() || !missions || !tools) {
    return null;
  }

  const detailIntro =
    value["detailIntro"] === undefined ? undefined : parseLocalizedText(value["detailIntro"]);
  const context = value["context"] === undefined ? undefined : parseLocalizedText(value["context"]);
  const objective =
    value["objective"] === undefined ? undefined : parseLocalizedText(value["objective"]);
  const problem = value["problem"] === undefined ? undefined : parseLocalizedText(value["problem"]);
  const collaboration =
    value["collaboration"] === undefined ? undefined : parseLocalizedText(value["collaboration"]);
  const approach =
    value["approach"] === undefined ? undefined : parseLocalizedStringList(value["approach"]);
  const deliverables =
    value["deliverables"] === undefined
      ? undefined
      : parseLocalizedStringList(value["deliverables"]);
  const results = value["results"] === undefined ? undefined : parseLocalizedText(value["results"]);
  const staticMediaReferences =
    value["static_media_references"] === undefined
      ? undefined
      : isStaticPortfolioMediaReferenceList(value["static_media_references"])
        ? value["static_media_references"]
        : null;

  if (
    (value["detailIntro"] !== undefined && !detailIntro) ||
    (value["context"] !== undefined && !context) ||
    (value["objective"] !== undefined && !objective) ||
    (value["problem"] !== undefined && !problem) ||
    (value["collaboration"] !== undefined && !collaboration) ||
    (value["approach"] !== undefined && !approach) ||
    (value["deliverables"] !== undefined && !deliverables) ||
    (value["results"] !== undefined && !results) ||
    (value["static_media_references"] !== undefined && !staticMediaReferences)
  ) {
    return null;
  }

  return {
    role,
    missions,
    tools,
    ...(detailIntro ? { detailIntro } : {}),
    ...(context ? { context } : {}),
    ...(objective ? { objective } : {}),
    ...(problem ? { problem } : {}),
    ...(collaboration ? { collaboration } : {}),
    ...(approach ? { approach } : {}),
    ...(deliverables ? { deliverables } : {}),
    ...(results ? { results } : {}),
    ...(staticMediaReferences ? { static_media_references: staticMediaReferences } : {}),
  };
}

function parseProjectListItem(value: unknown): AdminProjectListItem | null {
  if (
    !isRecord(value) ||
    typeof value["id"] !== "string" ||
    !uuidPattern.test(value["id"]) ||
    typeof value["slug"] !== "string" ||
    typeof value["name"] !== "string" ||
    !isNullableString(value["display_number"]) ||
    (value["status"] !== "draft" && value["status"] !== "published") ||
    typeof value["sort_order"] !== "number" ||
    !Number.isInteger(value["sort_order"]) ||
    value["sort_order"] < 0 ||
    typeof value["is_featured"] !== "boolean" ||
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
    status: value["status"],
    sort_order: value["sort_order"],
    is_featured: value["is_featured"],
    created_at: value["created_at"],
    updated_at: value["updated_at"],
    categories: [],
  };
}

function parseProjectList(value: unknown): AdminProjectListItem[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const projects: AdminProjectListItem[] = [];
  for (const row of value) {
    const project = parseProjectListItem(row);
    if (!project) {
      return null;
    }
    projects.push(project);
  }

  return projects;
}

function parseCategories(value: unknown): AdminProjectCategory[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const categories: AdminProjectCategory[] = [];
  for (const row of value) {
    if (!isRecord(row) || typeof row["id"] !== "string" || !isJsonValue(row["label"])) {
      return null;
    }
    categories.push({ id: row["id"], label: row["label"] });
  }

  return categories;
}

function parseAssignments(
  value: unknown,
): Array<{ project_id: string; category_id: string }> | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const assignments: Array<{ project_id: string; category_id: string }> = [];
  for (const row of value) {
    if (
      !isRecord(row) ||
      typeof row["project_id"] !== "string" ||
      !uuidPattern.test(row["project_id"]) ||
      typeof row["category_id"] !== "string"
    ) {
      return null;
    }
    assignments.push({
      project_id: row["project_id"],
      category_id: row["category_id"],
    });
  }

  return assignments;
}

function attachCategories(
  projects: AdminProjectListItem[],
  assignments: Array<{ project_id: string; category_id: string }>,
  categories: AdminProjectCategory[],
) {
  const categoriesById = new Map(categories.map((category) => [category.id, category]));
  const projectsById = new Map(projects.map((project) => [project.id, project]));

  for (const assignment of assignments) {
    const project = projectsById.get(assignment.project_id);
    if (!project) {
      continue;
    }
    project.categories.push(
      categoriesById.get(assignment.category_id) ?? {
        id: assignment.category_id,
        label: null,
      },
    );
  }
}

function parseProjectDetail(value: unknown): AdminProjectDetail | null {
  const project = parseProjectListItem(value);
  if (
    !project ||
    !isRecord(value) ||
    !isJsonValue(value["category_label"]) ||
    !isJsonValue(value["summary"]) ||
    !isJsonObject(value["details"]) ||
    !isNullableString(value["published_at"])
  ) {
    return null;
  }

  return {
    ...project,
    category_label: value["category_label"],
    summary: value["summary"],
    details: value["details"],
    published_at: value["published_at"],
    media: [],
  };
}

function parseMedia(value: unknown): AdminProjectMedia[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const media: AdminProjectMedia[] = [];
  for (const row of value) {
    if (
      !isRecord(row) ||
      typeof row["id"] !== "string" ||
      typeof row["object_path"] !== "string" ||
      row["object_path"].length === 0 ||
      (row["kind"] !== "image" &&
        row["kind"] !== "video" &&
        row["kind"] !== "pdf" &&
        row["kind"] !== "file") ||
      (row["role"] !== "cover" &&
        row["role"] !== "gallery" &&
        row["role"] !== "project_video" &&
        row["role"] !== "project_document" &&
        row["role"] !== "profile_photo" &&
        row["role"] !== "cv") ||
      !isNullableJsonValue(row["label"]) ||
      !isNullableJsonValue(row["alt_text"]) ||
      typeof row["sort_order"] !== "number" ||
      !Number.isInteger(row["sort_order"]) ||
      typeof row["is_public"] !== "boolean" ||
      !isJsonObject(row["metadata"]) ||
      !isNullableString(row["created_at"]) ||
      !isNullableString(row["updated_at"])
    ) {
      return null;
    }

    media.push({
      id: row["id"],
      object_path: row["object_path"],
      signed_url: null,
      kind: row["kind"],
      role: row["role"],
      label: row["label"],
      alt_text: row["alt_text"],
      sort_order: row["sort_order"],
      is_public: row["is_public"],
      metadata: row["metadata"],
      created_at: row["created_at"],
      updated_at: row["updated_at"],
    });
  }

  return media;
}

async function createSignedUrlMap(
  supabase: SupabaseServerClient,
  objectPaths: string[],
): Promise<{ signedUrls: Map<string, string>; failedPaths: string[] }> {
  if (objectPaths.length === 0) {
    return { signedUrls: new Map(), failedPaths: [] };
  }

  const storage = supabase.storage.from(PORTFOLIO_MEDIA_BUCKET);
  const signedUrls = new Map<string, string>();
  const batchErrors = new Map<string, string>();
  try {
    const { data, error } = await storage.createSignedUrls(objectPaths, 3600);
    if (!error && Array.isArray(data)) {
      for (const item of data) {
        if (
          typeof item.path === "string" &&
          typeof item.signedUrl === "string" &&
          item.signedUrl.length > 0
        ) {
          signedUrls.set(item.path, item.signedUrl);
        } else if (typeof item.path === "string" && item.error) {
          batchErrors.set(item.path, item.error);
        }
      }
    }
  } catch {
    // Retry each path below so one failed batch does not hide the rest.
  }

  const failedPaths: string[] = [];
  for (const objectPath of new Set(objectPaths)) {
    if (signedUrls.has(objectPath)) continue;
    try {
      const { data, error } = await storage.createSignedUrl(objectPath, 3600);
      if (!error && typeof data?.signedUrl === "string" && data.signedUrl.length > 0) {
        signedUrls.set(objectPath, data.signedUrl);
      } else {
        failedPaths.push(
          `${objectPath} (${error?.message ?? batchErrors.get(objectPath) ?? "aucune URL signée retournée"})`,
        );
      }
    } catch (error) {
      failedPaths.push(
        `${objectPath} (${error instanceof Error ? error.message : "erreur inconnue"})`,
      );
    }
  }

  return { signedUrls, failedPaths };
}

async function attachAdminMediaUrls(
  supabase: SupabaseServerClient,
  media: AdminProjectMedia[],
): Promise<{ media: AdminProjectMedia[]; failedPaths: string[] }> {
  const { signedUrls, failedPaths } = await createSignedUrlMap(
    supabase,
    media.map((item) => item.object_path),
  );
  return {
    media: media.map((item) => ({
      ...item,
      signed_url: signedUrls.get(item.object_path) ?? null,
    })),
    failedPaths,
  };
}

type AdminMediaBucketConfig = {
  fileSizeLimit: number | null;
  allowedMimeTypes: string[] | null;
};

type AdminMediaBucketFailure = {
  ok: false;
  code: "bucket_missing" | "bucket_public" | "permission_denied" | "unavailable";
  message?: string;
};

async function getPrivatePortfolioMediaBucket(
  supabase: SupabaseServerClient,
): Promise<{ ok: true; config: AdminMediaBucketConfig } | AdminMediaBucketFailure> {
  const { data, error: bucketError } = await supabase.storage.getBucket(PORTFOLIO_MEDIA_BUCKET);
  if (!bucketError) {
    if (data.public) {
      return { ok: false, code: "bucket_public" };
    }

    return {
      ok: true,
      config: {
        fileSizeLimit: data.file_size_limit ?? null,
        allowedMimeTypes: data.allowed_mime_types ?? null,
      },
    };
  }

  // Bucket metadata needs storage.buckets SELECT; the Admin policy grants access to storage.objects.
  const { error: objectsError } = await supabase.storage
    .from(PORTFOLIO_MEDIA_BUCKET)
    .list("", { limit: 1 });
  if (!objectsError) {
    return {
      ok: true,
      config: {
        fileSizeLimit: null,
        allowedMimeTypes: null,
      },
    };
  }

  const statusCode = isRecord(objectsError) ? objectsError["statusCode"] : undefined;
  const message = isRecord(objectsError) ? objectsError["message"] : undefined;
  const detail = typeof message === "string" ? message : undefined;
  if (String(statusCode) === "404" || message === "Bucket not found") {
    return {
      ok: false,
      code: "bucket_missing",
      ...(detail ? { message: detail } : {}),
    };
  }
  if (String(statusCode) === "401" || String(statusCode) === "403") {
    return {
      ok: false,
      code: "permission_denied",
      ...(detail ? { message: detail } : {}),
    };
  }
  return {
    ok: false,
    code: "unavailable",
    ...(detail ? { message: detail } : {}),
  };
}

function isProjectMediaRole(
  value: unknown,
): value is "cover" | "gallery" | "project_video" | "project_document" {
  return (
    value === "cover" ||
    value === "gallery" ||
    value === "project_video" ||
    value === "project_document"
  );
}

function isCompatibleMediaRole(
  kind: PortfolioMediaKind,
  role: unknown,
): role is "cover" | "gallery" | "project_video" | "project_document" | "profile_photo" | "cv" {
  return (
    (kind === "image" && (role === "cover" || role === "gallery" || role === "profile_photo")) ||
    (kind === "video" && role === "project_video") ||
    (kind === "pdf" && (role === "project_document" || role === "cv"))
  );
}

function getPendingStorageCleanup(metadata: JsonObject): string[] {
  const value = metadata["pending_storage_cleanup"];
  return Array.isArray(value) && value.every((path) => typeof path === "string") ? value : [];
}

async function setProjectMediaCover(
  supabase: SupabaseServerClient,
  projectId: string,
  mediaId: string,
): Promise<boolean> {
  const { data: currentCovers, error: coversError } = await supabase
    .from("media_assets")
    .select("id")
    .eq("project_id", projectId)
    .eq("role", "cover")
    .neq("id", mediaId);

  if (coversError || !Array.isArray(currentCovers)) {
    return false;
  }

  const previousCoverIds = currentCovers
    .map((item) => (isRecord(item) ? item["id"] : undefined))
    .filter((id): id is string => typeof id === "string");

  if (previousCoverIds.length > 0) {
    const { error } = await supabase
      .from("media_assets")
      .update({ role: "gallery" })
      .eq("project_id", projectId)
      .in("id", previousCoverIds);
    if (error) {
      return false;
    }
  }

  const { error: targetError } = await supabase
    .from("media_assets")
    .update({ role: "cover" })
    .eq("id", mediaId)
    .eq("project_id", projectId);

  if (targetError && previousCoverIds.length > 0) {
    await supabase
      .from("media_assets")
      .update({ role: "cover" })
      .eq("project_id", projectId)
      .in("id", previousCoverIds);
  }

  return !targetError;
}

async function loadCategories(
  supabase: SupabaseServerClient,
  projectIds: string[],
): Promise<
  | {
      ok: true;
      assignments: Array<{ project_id: string; category_id: string }>;
      categories: AdminProjectCategory[];
    }
  | {
      ok: false;
      stage: "project_category_assignments" | "project_categories";
      error?: unknown;
      invalidData?: true;
    }
> {
  if (projectIds.length === 0) {
    return { ok: true, assignments: [], categories: [] };
  }

  const { data: assignmentData, error: assignmentError } = await supabase
    .from("project_category_assignments")
    .select("project_id,category_id,sort_order")
    .in("project_id", projectIds)
    .order("sort_order", { ascending: true });

  if (assignmentError) {
    return { ok: false, stage: "project_category_assignments", error: assignmentError };
  }

  const assignments = parseAssignments(assignmentData);
  if (!assignments) {
    return { ok: false, stage: "project_category_assignments", invalidData: true };
  }

  const categoryIds = [...new Set(assignments.map((item) => item.category_id))];
  if (categoryIds.length === 0) {
    return { ok: true, assignments, categories: [] };
  }

  const { data: categoryData, error: categoryError } = await supabase
    .from("project_categories")
    .select("id,label")
    .in("id", categoryIds)
    .order("sort_order", { ascending: true });

  if (categoryError) {
    return { ok: false, stage: "project_categories", error: categoryError };
  }

  const categories = parseCategories(categoryData);
  return categories
    ? { ok: true, assignments, categories }
    : { ok: false, stage: "project_categories", invalidData: true };
}

function unavailable(message?: string): { ok: false; code: "unavailable"; message?: string } {
  setResponseStatus(503);
  return message ? { ok: false, code: "unavailable", message } : { ok: false, code: "unavailable" };
}

function projectListFailure(
  stage: AdminProjectListStage,
  error?: unknown,
  invalidData = false,
): AdminProjectListFailure {
  const rawDiagnosticCode =
    isRecord(error) && typeof error["code"] === "string" ? error["code"] : undefined;
  const diagnosticCode =
    rawDiagnosticCode && /^[a-z0-9]{3,10}$/i.test(rawDiagnosticCode)
      ? rawDiagnosticCode
      : undefined;
  const code = invalidData
    ? "invalid_data"
    : diagnosticCode === "42501"
      ? "permission_denied"
      : diagnosticCode === "42P01" || diagnosticCode === "42703" || diagnosticCode === "PGRST205"
        ? "missing_schema"
        : "unavailable";
  const stageLabels: Record<AdminProjectListStage, string> = {
    projects: "la table projects",
    project_category_assignments: "les associations de catégories",
    project_categories: "les catégories",
    configuration: "la configuration Supabase",
    connection: "la connexion Supabase",
  };
  const message =
    code === "permission_denied"
      ? `Supabase a refusé la lecture de ${stageLabels[stage]} (permissions ou RLS).`
      : code === "missing_schema"
        ? `Le schéma Supabase ne contient pas la table ou la colonne attendue pour ${stageLabels[stage]}.`
        : code === "invalid_data"
          ? `Les données retournées pour ${stageLabels[stage]} ne correspondent pas au format attendu par l’application.`
          : stage === "configuration"
            ? "La configuration serveur de Supabase est incomplète."
            : `La requête vers ${stageLabels[stage]} a échoué. Vérifiez la connexion et les journaux serveur.`;
  const messageWithCode = diagnosticCode
    ? `${message} Code Supabase : ${diagnosticCode}.`
    : message;

  setResponseStatus(code === "permission_denied" ? 403 : code === "invalid_data" ? 502 : 503);
  return {
    ok: false,
    code,
    stage,
    message: messageWithCode,
    ...(diagnosticCode ? { diagnosticCode } : {}),
  };
}

export const listAdminProjects = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .handler(async (): Promise<ProjectListResult> => {
    try {
      const supabase = createSupabaseServerClient();
      const { data, error } = await supabase
        .from("projects")
        .select("id,slug,name,display_number,status,sort_order,is_featured,created_at,updated_at")
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });

      if (error) {
        return projectListFailure("projects", error);
      }

      const projects = parseProjectList(data);
      if (!projects) {
        return projectListFailure("projects", undefined, true);
      }

      const categories = await loadCategories(
        supabase,
        projects.map((project) => project.id),
      );
      if (!categories.ok) {
        return projectListFailure(categories.stage, categories.error, categories.invalidData);
      }

      attachCategories(projects, categories.assignments, categories.categories);
      return { ok: true, projects };
    } catch (error) {
      const isConfigurationError =
        error instanceof Error && error.message.startsWith("Missing required");
      return projectListFailure(isConfigurationError ? "configuration" : "connection");
    }
  });

export const getAdminProject = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown) => {
    if (!isRecord(input) || typeof input["projectId"] !== "string") {
      return null;
    }
    return uuidPattern.test(input["projectId"]) ? { projectId: input["projectId"] } : null;
  })
  .handler(async ({ data }): Promise<ProjectDetailResult> => {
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
        .eq("id", data.projectId)
        .maybeSingle();

      if (projectError) {
        return unavailable();
      }

      if (!projectData) {
        setResponseStatus(404);
        return { ok: false, code: "not_found" };
      }

      const project = parseProjectDetail(projectData);
      if (!project) {
        return unavailable();
      }

      const categories = await loadCategories(supabase, [project.id]);
      if (!categories.ok) {
        return unavailable();
      }
      attachCategories([project], categories.assignments, categories.categories);

      const { data: mediaData, error: mediaError } = await supabase
        .from("media_assets")
        .select(
          "id,object_path,kind,role,label,alt_text,sort_order,is_public,metadata,created_at,updated_at",
        )
        .eq("project_id", project.id)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });

      if (mediaError) {
        return unavailable();
      }

      const parsedMedia = parseMedia(mediaData);
      if (!parsedMedia) {
        return unavailable();
      }

      const projectMedia = parsedMedia.filter(
        (item) => item.role !== "profile_photo" && item.role !== "cv",
      );
      const { media } = await attachAdminMediaUrls(supabase, projectMedia);

      return {
        ok: true,
        project: {
          ...project,
          media,
        },
      };
    } catch {
      return unavailable();
    }
  });

export type CreateAdminProjectInput = {
  name: string;
  slug: string;
  display_number: string | null;
  category_label?: LocalizedText;
  summary: { fr: string; en: string };
  details: AdminProjectDetailsInput;
  categoryIds: string[];
  status: "draft" | "published";
  sort_order: number;
  is_featured: boolean;
};

export type CreateAdminProjectResult = { ok: true; projectId: string } | AdminFunctionFailure;

export const createAdminProject = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown): CreateAdminProjectInput | null => {
    const details = isRecord(input) ? parseProjectDetailsInput(input["details"]) : null;
    const categoryLabel =
      isRecord(input) && input["category_label"] !== undefined
        ? parseLocalizedText(input["category_label"])
        : undefined;
    if (
      !isRecord(input) ||
      typeof input["name"] !== "string" ||
      typeof input["slug"] !== "string" ||
      !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(input["slug"]) ||
      !isRecord(input["summary"]) ||
      typeof input["summary"]["fr"] !== "string" ||
      typeof input["summary"]["en"] !== "string" ||
      !details ||
      (input["category_label"] !== undefined &&
        (!categoryLabel || !categoryLabel.fr.trim() || !categoryLabel.en.trim())) ||
      !Array.isArray(input["categoryIds"]) ||
      input["categoryIds"].length === 0 ||
      !input["categoryIds"].every(
        (id) => typeof id === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id),
      ) ||
      (input["status"] !== "draft" && input["status"] !== "published") ||
      typeof input["sort_order"] !== "number" ||
      !Number.isInteger(input["sort_order"]) ||
      input["sort_order"] < 0 ||
      typeof input["is_featured"] !== "boolean"
    ) {
      return null;
    }

    const name = input["name"].trim();
    const fr = input["summary"]["fr"].trim();
    const en = input["summary"]["en"].trim();
    const displayNumber = input["display_number"];

    if (
      name.length < 1 ||
      name.length > 180 ||
      !fr ||
      !en ||
      (displayNumber !== null &&
        (typeof displayNumber !== "string" || !/^[0-9]{1,4}$/.test(displayNumber)))
    ) {
      return null;
    }

    if (
      input["status"] === "published" &&
      (displayNumber === null ||
        !(input["categoryIds"] as string[]).every((id) => publicProjectCategoryIds.has(id)))
    ) {
      return null;
    }

    return {
      name,
      slug: input["slug"],
      display_number: displayNumber as string | null,
      ...(categoryLabel ? { category_label: categoryLabel } : {}),
      summary: { fr, en },
      details,
      categoryIds: [...new Set(input["categoryIds"] as string[])],
      status: input["status"],
      sort_order: input["sort_order"],
      is_featured: input["is_featured"],
    };
  })
  .handler(async ({ data }): Promise<CreateAdminProjectResult> => {
    if (!data) {
      setResponseStatus(400);
      return { ok: false, code: "invalid_input" };
    }

    try {
      const supabase = createSupabaseServerClient();

      const { data: categoryData, error: categoryError } = await supabase
        .from("project_categories")
        .select("id,label")
        .in("id", data.categoryIds)
        .eq("is_active", true);

      if (categoryError || !Array.isArray(categoryData)) {
        return unavailable();
      }

      const categories = parseCategories(categoryData);

      if (!categories || categories.length !== data.categoryIds.length) {
        setResponseStatus(400);
        return { ok: false, code: "invalid_input" };
      }

      const labels = categories.map((category) => category.label);

      if (
        labels.some(
          (label) =>
            !isRecord(label) || typeof label["fr"] !== "string" || typeof label["en"] !== "string",
        )
      ) {
        return unavailable();
      }

      const categoryLabel =
        data.category_label ??
        ({
          fr: labels.map((label) => (label as Record<string, string>)["fr"]).join(", "),
          en: labels.map((label) => (label as Record<string, string>)["en"]).join(", "),
        } satisfies LocalizedText);

      const { data: projectData, error: projectError } = await supabase
        .from("projects")
        .insert({
          name: data.name,
          slug: data.slug,
          display_number: data.display_number,
          category_label: categoryLabel,
          summary: data.summary,
          details: data.details,
          status: data.status,
          sort_order: data.sort_order,
          is_featured: data.is_featured,
          published_at: data.status === "published" ? new Date().toISOString() : null,
        })
        .select("id")
        .single();

      if (projectError || !projectData || typeof projectData["id"] !== "string") {
        return unavailable();
      }

      const projectId = projectData["id"];

      const { error: assignmentError } = await supabase.from("project_category_assignments").insert(
        data.categoryIds.map((categoryId, index) => ({
          project_id: projectId,
          category_id: categoryId,
          sort_order: index,
        })),
      );

      if (assignmentError) {
        await supabase.from("projects").delete().eq("id", projectId);
        return unavailable();
      }

      return { ok: true, projectId };
    } catch {
      return unavailable();
    }
  });
export const listAdminProjectCategories = createServerFn({
  method: "GET",
})
  .middleware([requireAdminMiddleware])
  .handler(
    async (): Promise<
      { ok: true; categories: AdminProjectCategory[] } | { ok: false; code: "unavailable" }
    > => {
      try {
        const supabase = createSupabaseServerClient();

        const { data, error } = await supabase
          .from("project_categories")
          .select("id,label")
          .eq("is_active", true)
          .order("sort_order", { ascending: true });

        if (error || !Array.isArray(data)) {
          return unavailable();
        }

        const categories = parseCategories(data);
        return categories ? { ok: true, categories } : unavailable();
      } catch {
        return unavailable();
      }
    },
  );

export type UpdateAdminProjectInput = CreateAdminProjectInput & {
  projectId: string;
};

export type UpdateAdminProjectResult = { ok: true } | AdminFunctionFailure;

export const updateAdminProject = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown): UpdateAdminProjectInput | null => {
    const details = isRecord(input) ? parseProjectDetailsInput(input["details"]) : null;
    if (
      !isRecord(input) ||
      typeof input["projectId"] !== "string" ||
      !uuidPattern.test(input["projectId"]) ||
      typeof input["name"] !== "string" ||
      typeof input["slug"] !== "string" ||
      !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(input["slug"]) ||
      !isRecord(input["summary"]) ||
      typeof input["summary"]["fr"] !== "string" ||
      typeof input["summary"]["en"] !== "string" ||
      !details ||
      !Array.isArray(input["categoryIds"]) ||
      input["categoryIds"].length === 0 ||
      !input["categoryIds"].every(
        (id) => typeof id === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id),
      ) ||
      (input["status"] !== "draft" && input["status"] !== "published") ||
      typeof input["sort_order"] !== "number" ||
      !Number.isInteger(input["sort_order"]) ||
      input["sort_order"] < 0 ||
      typeof input["is_featured"] !== "boolean"
    ) {
      return null;
    }

    const name = input["name"].trim();
    const fr = input["summary"]["fr"].trim();
    const en = input["summary"]["en"].trim();
    const displayNumber = input["display_number"];

    if (
      name.length < 1 ||
      name.length > 180 ||
      !fr ||
      !en ||
      (displayNumber !== null &&
        (typeof displayNumber !== "string" || !/^[0-9]{1,4}$/.test(displayNumber)))
    ) {
      return null;
    }

    if (
      input["status"] === "published" &&
      (displayNumber === null ||
        !(input["categoryIds"] as string[]).every((id) => publicProjectCategoryIds.has(id)))
    ) {
      return null;
    }

    return {
      projectId: input["projectId"],
      name,
      slug: input["slug"],
      display_number: displayNumber as string | null,
      summary: { fr, en },
      details,
      categoryIds: [...new Set(input["categoryIds"] as string[])],
      status: input["status"],
      sort_order: input["sort_order"],
      is_featured: input["is_featured"],
    };
  })
  .handler(async ({ data }): Promise<UpdateAdminProjectResult> => {
    if (!data) {
      setResponseStatus(400);
      return { ok: false, code: "invalid_input" };
    }

    try {
      const supabase = createSupabaseServerClient();

      const { data: existingProject, error: existingError } = await supabase
        .from("projects")
        .select("id,status,published_at")
        .eq("id", data.projectId)
        .maybeSingle();

      if (existingError) {
        return { ok: false, code: "unavailable" };
      }

      if (!existingProject) {
        setResponseStatus(404);
        return { ok: false, code: "not_found" };
      }

      const { data: categoryData, error: categoryError } = await supabase
        .from("project_categories")
        .select("id,label")
        .in("id", data.categoryIds)
        .eq("is_active", true);

      if (categoryError || !Array.isArray(categoryData)) {
        return { ok: false, code: "unavailable" };
      }

      const categories = parseCategories(categoryData);

      if (!categories || categories.length !== data.categoryIds.length) {
        setResponseStatus(400);
        return { ok: false, code: "invalid_input" };
      }

      const labels = categories.map((category) => category.label);

      if (
        labels.some(
          (label) =>
            !isRecord(label) || typeof label["fr"] !== "string" || typeof label["en"] !== "string",
        )
      ) {
        return { ok: false, code: "unavailable" };
      }

      const categoryLabel = {
        fr: labels.map((label) => (label as Record<string, string>)["fr"]).join(", "),
        en: labels.map((label) => (label as Record<string, string>)["en"]).join(", "),
      };

      const { data: currentAssignments, error: assignmentsError } = await supabase
        .from("project_category_assignments")
        .select("category_id")
        .eq("project_id", data.projectId);

      if (assignmentsError || !Array.isArray(currentAssignments)) {
        return { ok: false, code: "unavailable" };
      }

      const currentCategoryIds = currentAssignments
        .map((item) => item.category_id)
        .filter((id): id is string => typeof id === "string");

      const categoriesToAdd = data.categoryIds.filter((id) => !currentCategoryIds.includes(id));

      const categoriesToRemove = currentCategoryIds.filter((id) => !data.categoryIds.includes(id));

      if (categoriesToAdd.length > 0) {
        const { error } = await supabase.from("project_category_assignments").insert(
          categoriesToAdd.map((categoryId) => ({
            project_id: data.projectId,
            category_id: categoryId,
            sort_order: data.categoryIds.indexOf(categoryId),
          })),
        );

        if (error) {
          return { ok: false, code: "unavailable" };
        }
      }

      const publishedAt =
        data.status === "draft"
          ? null
          : existingProject.status === "published" && existingProject.published_at
            ? existingProject.published_at
            : new Date().toISOString();

      const { error: updateError } = await supabase
        .from("projects")
        .update({
          name: data.name,
          slug: data.slug,
          display_number: data.display_number,
          category_label: categoryLabel,
          summary: data.summary,
          details: data.details,
          status: data.status,
          sort_order: data.sort_order,
          is_featured: data.is_featured,
          published_at: publishedAt,
        })
        .eq("id", data.projectId);

      if (updateError) {
        return { ok: false, code: "unavailable" };
      }

      if (categoriesToRemove.length > 0) {
        const { error } = await supabase
          .from("project_category_assignments")
          .delete()
          .eq("project_id", data.projectId)
          .in("category_id", categoriesToRemove);

        if (error) {
          return { ok: false, code: "unavailable" };
        }
      }

      return { ok: true };
    } catch {
      return { ok: false, code: "unavailable" };
    }
  });

export type UpdateAdminProjectMediaInput = {
  projectId: string;
  mediaId: string;
  label: JsonValue | null;
  alt_text: JsonValue | null;
  sort_order: number;
  is_public: boolean;
};

export type UpdateAdminProjectMediaResult = { ok: true } | AdminFunctionFailure;

export const updateAdminProjectMedia = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown): UpdateAdminProjectMediaInput | null => {
    if (
      !isRecord(input) ||
      typeof input["projectId"] !== "string" ||
      !uuidPattern.test(input["projectId"]) ||
      typeof input["mediaId"] !== "string" ||
      !uuidPattern.test(input["mediaId"]) ||
      !isNullableJsonValue(input["label"]) ||
      !isNullableJsonValue(input["alt_text"]) ||
      typeof input["sort_order"] !== "number" ||
      !Number.isInteger(input["sort_order"]) ||
      input["sort_order"] < 0 ||
      typeof input["is_public"] !== "boolean"
    ) {
      return null;
    }

    return {
      projectId: input["projectId"],
      mediaId: input["mediaId"],
      label: input["label"],
      alt_text: input["alt_text"],
      sort_order: input["sort_order"],
      is_public: input["is_public"],
    };
  })
  .handler(async ({ data }): Promise<UpdateAdminProjectMediaResult> => {
    if (!data) {
      setResponseStatus(400);
      return { ok: false, code: "invalid_input" };
    }

    try {
      const supabase = createSupabaseServerClient();
      const { data: existingMedia, error: existingError } = await supabase
        .from("media_assets")
        .select("id")
        .eq("id", data.mediaId)
        .eq("project_id", data.projectId)
        .maybeSingle();

      if (existingError) {
        return unavailable();
      }

      if (!existingMedia) {
        setResponseStatus(404);
        return { ok: false, code: "not_found" };
      }

      const { data: updatedMedia, error: updateError } = await supabase
        .from("media_assets")
        .update({
          label: data.label,
          alt_text: data.alt_text,
          sort_order: data.sort_order,
          is_public: data.is_public,
        })
        .eq("id", data.mediaId)
        .eq("project_id", data.projectId)
        .select("id")
        .maybeSingle();

      if (updateError) {
        return unavailable();
      }

      if (!updatedMedia) {
        setResponseStatus(404);
        return { ok: false, code: "not_found" };
      }

      return { ok: true };
    } catch {
      return unavailable();
    }
  });

export type AdminMediaBucketResult =
  | {
      ok: true;
      fileSizeLimit: number | null;
      allowedMimeTypes: string[] | null;
    }
  | AdminMediaBucketFailure;

export const getAdminPortfolioMediaBucket = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .handler(async (): Promise<AdminMediaBucketResult> => {
    try {
      const result = await getPrivatePortfolioMediaBucket(createSupabaseServerClient());
      if (!result.ok) {
        setResponseStatus(
          result.code === "permission_denied" ? 403 : result.code === "bucket_public" ? 409 : 503,
        );
        return result;
      }

      return {
        ok: true,
        fileSizeLimit: result.config.fileSizeLimit,
        allowedMimeTypes: result.config.allowedMimeTypes,
      };
    } catch {
      return { ok: false, code: "unavailable" };
    }
  });

export type AdminPortfolioMediaLibraryItem = {
  projectId: string;
  projectName: string;
  projectSlug: string;
  media: AdminProjectMedia;
};

export type AdminPortfolioStorageItem = {
  objectPath: string;
  name: string;
  kind: "image" | "video" | "pdf" | "file";
  size: number | null;
  updatedAt: string | null;
  metadata: JsonObject;
  signedUrl: string | null;
  linkedToMediaAsset: boolean;
};

export type AdminPortfolioMediaLibraryResult =
  | {
      ok: true;
      items: AdminPortfolioMediaLibraryItem[];
      storageItems: AdminPortfolioStorageItem[];
      storageReadSucceeded: boolean;
      storageWarning: string | null;
    }
  | {
      ok: false;
      code: "permission_denied" | "unavailable";
      message: string;
    };

export const listAdminPortfolioMediaLibrary = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .handler(async (): Promise<AdminPortfolioMediaLibraryResult> => {
    try {
      const supabase = createSupabaseServerClient();
      const [mediaResult, projectResult] = await Promise.all([
        supabase
          .from("media_assets")
          .select(
            "id,project_id,object_path,kind,role,label,alt_text,sort_order,is_public,metadata,created_at,updated_at",
          )
          .order("updated_at", { ascending: false }),
        supabase.from("projects").select("id,name,slug"),
      ]);
      const warnings: string[] = [];
      const describeError = (error: unknown) =>
        isRecord(error) && typeof error["message"] === "string"
          ? error["message"]
          : "erreur inconnue";
      const projectById = new Map<string, { name: string; slug: string }>();
      if (projectResult.error) {
        warnings.push(
          `Les noms des projets n’ont pas pu être chargés (${projectResult.error.code ?? "Supabase"}: ${describeError(projectResult.error)}).`,
        );
      } else if (Array.isArray(projectResult.data)) {
        for (const project of projectResult.data) {
          if (
            isRecord(project) &&
            typeof project["id"] === "string" &&
            typeof project["name"] === "string" &&
            typeof project["slug"] === "string"
          ) {
            projectById.set(project["id"], {
              name: project["name"],
              slug: project["slug"],
            });
          }
        }
      } else {
        warnings.push("Supabase a renvoyé une liste de projets invalide.");
      }

      const mediaEntries: Array<{ projectId: string; media: AdminProjectMedia }> = [];
      if (mediaResult.error) {
        warnings.push(
          `Les références de media_assets n’ont pas pu être chargées (${mediaResult.error.code ?? "Supabase"}: ${describeError(mediaResult.error)}).`,
        );
      } else if (Array.isArray(mediaResult.data)) {
        let invalidRows = 0;
        for (const row of mediaResult.data) {
          const parsed = parseMedia([row])?.[0];
          const projectId = isRecord(row) ? row["project_id"] : undefined;
          if (!parsed || typeof projectId !== "string") {
            invalidRows += 1;
            continue;
          }
          mediaEntries.push({ projectId, media: parsed });
        }
        if (invalidRows > 0) {
          warnings.push(
            `${invalidRows} référence(s) media_assets invalide(s) ont été ignorées; les autres médias restent visibles.`,
          );
        }
      } else {
        warnings.push("Supabase a renvoyé une liste media_assets invalide.");
      }

      const signedMediaResult = await attachAdminMediaUrls(
        supabase,
        mediaEntries.map((entry) => entry.media),
      );
      if (signedMediaResult.failedPaths.length > 0) {
        warnings.push(
          `Les aperçus signés sont indisponibles pour ${signedMediaResult.failedPaths.length} média(s): ${signedMediaResult.failedPaths.join(", ")}.`,
        );
      }

      const items: AdminPortfolioMediaLibraryItem[] = [];
      for (const [index, entry] of mediaEntries.entries()) {
        const project = projectById.get(entry.projectId);
        const signedMediaItem = signedMediaResult.media[index];
        if (!signedMediaItem) continue;
        items.push({
          projectId: entry.projectId,
          projectName: project?.name ?? "Projet inaccessible",
          projectSlug: project?.slug ?? "inconnu",
          media: signedMediaItem,
        });
      }
      const linkedPaths = new Set(mediaEntries.map((entry) => entry.media.object_path));
      const storageItems: AdminPortfolioStorageItem[] = [];
      const storageByPath = new Map<string, AdminPortfolioStorageItem>();
      let storageReadSucceeded = false;
      try {
        const storage = supabase.storage.from(PORTFOLIO_MEDIA_BUCKET);
        const directories = [""];
        const visitedDirectories = new Set<string>([""]);
        for (let directoryIndex = 0; directoryIndex < directories.length; directoryIndex += 1) {
          const directory = directories[directoryIndex];
          if (directory === undefined) continue;
          let offset = 0;
          while (true) {
            const page = await storage.list(directory, {
              limit: 1000,
              offset,
              sortBy: { column: "updated_at", order: "desc" },
            });
            if (page.error) {
              warnings.push(
                `Le listing Storage du${directory ? ` dossier « ${directory} »` : " bucket"} a échoué (${page.error.message}).`,
              );
              break;
            }
            if (!Array.isArray(page.data)) {
              warnings.push(
                `Supabase a renvoyé un listing Storage invalide pour ${directory || "la racine"}.`,
              );
              break;
            }
            if (directoryIndex === 0 && offset === 0) storageReadSucceeded = true;
            for (const entry of page.data) {
              const objectPath = directory ? `${directory}/${entry.name}` : entry.name;
              if (entry.id === null) {
                if (!visitedDirectories.has(objectPath)) {
                  visitedDirectories.add(objectPath);
                  directories.push(objectPath);
                }
                continue;
              }
              const metadata: JsonObject = isJsonObject(entry.metadata) ? entry.metadata : {};
              const contentType =
                typeof metadata["mimetype"] === "string"
                  ? metadata["mimetype"]
                  : typeof metadata["content_type"] === "string"
                    ? metadata["content_type"]
                    : "";
              const kind = getPortfolioMediaKind(contentType);
              storageByPath.set(objectPath, {
                objectPath,
                name: entry.name,
                kind: kind ?? "file",
                size: typeof metadata["size"] === "number" ? metadata["size"] : null,
                updatedAt: typeof entry.updated_at === "string" ? entry.updated_at : null,
                metadata,
                signedUrl: null,
                linkedToMediaAsset: linkedPaths.has(objectPath),
              });
            }
            if (page.data.length < 1000) break;
            offset += 1000;
          }
        }
      } catch (storageError) {
        warnings.push(`Le listing Storage a échoué : ${describeError(storageError)}.`);
      }
      storageItems.push(...storageByPath.values());
      if (storageReadSucceeded && storageItems.length > 0) {
        const { signedUrls, failedPaths } = await createSignedUrlMap(
          supabase,
          storageItems.map((item) => item.objectPath),
        );
        for (const item of storageItems) {
          item.signedUrl = signedUrls.get(item.objectPath) ?? null;
        }
        if (failedPaths.length > 0) {
          warnings.push(
            `Les aperçus signés sont indisponibles pour ${failedPaths.length} objet(s) Storage: ${failedPaths.join(", ")}.`,
          );
        }
      }

      const mediaReadSucceeded = !mediaResult.error && Array.isArray(mediaResult.data);
      if (!mediaReadSucceeded && !storageReadSucceeded) {
        setResponseStatus(503);
        return {
          ok: false,
          code: "unavailable",
          message: warnings.join(" ") || "Aucune source média Supabase n’a pu être lue.",
        };
      }
      return {
        ok: true,
        items,
        storageItems,
        storageReadSucceeded,
        storageWarning: warnings.length > 0 ? warnings.join(" ") : null,
      };
    } catch (error) {
      setResponseStatus(503);
      return {
        ok: false,
        code: "unavailable",
        message:
          error instanceof Error && error.message.trim().length > 0
            ? `La bibliothèque média n’a pas pu être chargée : ${error.message}`
            : "La bibliothèque média n’a pas pu être chargée (erreur Supabase inconnue).",
      };
    }
  });

type ProjectMediaRole =
  "cover" | "gallery" | "project_video" | "project_document" | "profile_photo" | "cv";

type CreateAdminProjectMediaInput = {
  projectId: string;
  objectPath: string;
  kind: PortfolioMediaKind;
  role: ProjectMediaRole;
  label: JsonValue;
  alt_text: JsonValue | null;
  sort_order: number;
  is_public: boolean;
  metadata: JsonObject;
};

type CreateAdminProjectMediaResult =
  { ok: true; mediaId: string } | AdminFunctionFailure | AdminMediaBucketFailure;

function parseUploadedMediaMetadata(value: unknown): JsonObject | null {
  if (!isRecord(value) || !isJsonObject(value)) {
    return null;
  }

  const allowedFields = new Set([
    "original_name",
    "content_type",
    "file_size",
    "source_static_reference_path",
  ]);
  if (Object.keys(value).some((key) => !allowedFields.has(key))) {
    return null;
  }

  if (
    typeof value["original_name"] !== "string" ||
    value["original_name"].length < 1 ||
    value["original_name"].length > 255 ||
    typeof value["content_type"] !== "string" ||
    typeof value["file_size"] !== "number" ||
    !Number.isSafeInteger(value["file_size"]) ||
    value["file_size"] < 1 ||
    (value["source_static_reference_path"] !== undefined &&
      (typeof value["source_static_reference_path"] !== "string" ||
        !value["source_static_reference_path"].startsWith("src/assets/") ||
        value["source_static_reference_path"]
          .split("/")
          .some((segment) => segment === "." || segment === "..")))
  ) {
    return null;
  }

  return value;
}

function parseCreateAdminProjectMediaInput(value: unknown): CreateAdminProjectMediaInput | null {
  if (
    !isRecord(value) ||
    typeof value["projectId"] !== "string" ||
    !uuidPattern.test(value["projectId"]) ||
    !isPortfolioObjectPath(value["objectPath"], value["projectId"]) ||
    (value["kind"] !== "image" && value["kind"] !== "video" && value["kind"] !== "pdf") ||
    !isCompatibleMediaRole(value["kind"], value["role"]) ||
    !isJsonValue(value["label"]) ||
    !isNullableJsonValue(value["alt_text"]) ||
    typeof value["sort_order"] !== "number" ||
    !Number.isInteger(value["sort_order"]) ||
    value["sort_order"] < 0 ||
    typeof value["is_public"] !== "boolean"
  ) {
    return null;
  }

  const metadata = parseUploadedMediaMetadata(value["metadata"]);
  const mediaKind = getPortfolioMediaKind(
    typeof value["metadata"] === "object" &&
      value["metadata"] !== null &&
      "content_type" in value["metadata"] &&
      typeof value["metadata"]["content_type"] === "string"
      ? value["metadata"]["content_type"]
      : "",
  );
  if (!metadata || mediaKind !== value["kind"]) {
    return null;
  }

  return {
    projectId: value["projectId"],
    objectPath: value["objectPath"],
    kind: value["kind"],
    role: value["role"],
    label: value["label"],
    alt_text: value["alt_text"],
    sort_order: value["sort_order"],
    is_public: value["is_public"],
    metadata,
  };
}

export const createAdminProjectMedia = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator(parseCreateAdminProjectMediaInput)
  .handler(async ({ data }): Promise<CreateAdminProjectMediaResult> => {
    if (!data) {
      setResponseStatus(400);
      return { ok: false, code: "invalid_input" };
    }

    try {
      const supabase = createSupabaseServerClient();
      const bucket = await getPrivatePortfolioMediaBucket(supabase);
      if (!bucket.ok) {
        setResponseStatus(bucket.code === "permission_denied" ? 403 : 503);
        return bucket;
      }

      const { data: project, error: projectError } = await supabase
        .from("projects")
        .select("id,status")
        .eq("id", data.projectId)
        .maybeSingle();
      if (projectError) {
        return unavailable(
          `Lecture du projet refusée (${projectError.code}: ${projectError.message}).`,
        );
      }
      if (!project) {
        setResponseStatus(404);
        return { ok: false, code: "not_found" };
      }
      if (
        (data.role === "profile_photo" || data.role === "cv") &&
        (project.status !== "published" || !data.is_public)
      ) {
        setResponseStatus(400);
        return { ok: false, code: "invalid_input" };
      }

      const initialRole = data.role === "cover" ? "gallery" : data.role;
      const { data: media, error: insertError } = await supabase
        .from("media_assets")
        .insert({
          project_id: data.projectId,
          object_path: data.objectPath,
          kind: data.kind,
          role: initialRole,
          label: data.label,
          alt_text: data.alt_text,
          sort_order: data.sort_order,
          is_public: data.is_public,
          metadata: data.metadata,
        })
        .select("id")
        .single();

      if (insertError || !media || typeof media["id"] !== "string") {
        return unavailable(
          insertError
            ? `Écriture dans media_assets refusée (${insertError.code}: ${insertError.message}).`
            : "Supabase n’a pas confirmé la création de la référence dans media_assets.",
        );
      }

      if (data.role === "cover") {
        const coverUpdated = await setProjectMediaCover(supabase, data.projectId, media["id"]);
        if (!coverUpdated) {
          await supabase.from("media_assets").delete().eq("id", media["id"]);
          return unavailable();
        }
      }

      return { ok: true, mediaId: media["id"] };
    } catch (error) {
      return unavailable(
        error instanceof Error
          ? `L’enregistrement du média a échoué : ${error.message}`
          : undefined,
      );
    }
  });

type ReplaceAdminProjectMediaInput = CreateAdminProjectMediaInput & { mediaId: string };
type ReplaceAdminProjectMediaResult =
  { ok: true; cleanupPending: boolean } | AdminFunctionFailure | AdminMediaBucketFailure;

function parseReplaceAdminProjectMediaInput(value: unknown): ReplaceAdminProjectMediaInput | null {
  const parsed = parseCreateAdminProjectMediaInput(value);
  if (!parsed || !isRecord(value) || typeof value["mediaId"] !== "string") {
    return null;
  }
  return uuidPattern.test(value["mediaId"]) ? { ...parsed, mediaId: value["mediaId"] } : null;
}

export const replaceAdminProjectMedia = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator(parseReplaceAdminProjectMediaInput)
  .handler(async ({ data }): Promise<ReplaceAdminProjectMediaResult> => {
    if (!data) {
      setResponseStatus(400);
      return { ok: false, code: "invalid_input" };
    }

    try {
      const supabase = createSupabaseServerClient();
      const bucket = await getPrivatePortfolioMediaBucket(supabase);
      if (!bucket.ok) {
        setResponseStatus(bucket.code === "permission_denied" ? 403 : 503);
        return bucket;
      }

      const { data: existingMedia, error: existingError } = await supabase
        .from("media_assets")
        .select("id,object_path,kind,role,metadata")
        .eq("id", data.mediaId)
        .eq("project_id", data.projectId)
        .maybeSingle();

      if (existingError) {
        return unavailable();
      }
      if (!existingMedia) {
        setResponseStatus(404);
        return { ok: false, code: "not_found" };
      }
      if (
        typeof existingMedia["object_path"] !== "string" ||
        typeof existingMedia["kind"] !== "string" ||
        typeof existingMedia["role"] !== "string" ||
        !isJsonObject(existingMedia["metadata"])
      ) {
        return unavailable();
      }

      const oldObjectPath = existingMedia["object_path"];
      const existingMetadata = existingMedia["metadata"];
      const pendingPaths = [
        ...new Set([...getPendingStorageCleanup(existingMetadata), oldObjectPath]),
      ];
      const nextMetadata: JsonObject = {
        ...data.metadata,
        pending_storage_cleanup: pendingPaths,
      };

      const { error: updateError } = await supabase
        .from("media_assets")
        .update({
          object_path: data.objectPath,
          kind: data.kind,
          role: data.role === "cover" ? "gallery" : data.role,
          metadata: nextMetadata,
        })
        .eq("id", data.mediaId)
        .eq("project_id", data.projectId);

      if (updateError) {
        return unavailable();
      }

      if (data.role === "cover") {
        const coverUpdated = await setProjectMediaCover(supabase, data.projectId, data.mediaId);
        if (!coverUpdated) {
          await supabase
            .from("media_assets")
            .update({
              object_path: oldObjectPath,
              kind: existingMedia["kind"],
              role: existingMedia["role"],
              metadata: existingMetadata,
            })
            .eq("id", data.mediaId)
            .eq("project_id", data.projectId);
          return unavailable();
        }
      }

      const { error: removeError } = await supabase.storage
        .from(PORTFOLIO_MEDIA_BUCKET)
        .remove(pendingPaths);
      if (removeError) {
        return { ok: true, cleanupPending: true };
      }

      const { error: cleanupError } = await supabase
        .from("media_assets")
        .update({ metadata: data.metadata })
        .eq("id", data.mediaId)
        .eq("project_id", data.projectId);

      return { ok: true, cleanupPending: Boolean(cleanupError) };
    } catch {
      return unavailable();
    }
  });

type SetProjectMediaCoverResult = { ok: true } | AdminFunctionFailure;

export const setAdminProjectMediaCover = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown) => {
    if (
      !isRecord(input) ||
      typeof input["projectId"] !== "string" ||
      !uuidPattern.test(input["projectId"]) ||
      typeof input["mediaId"] !== "string" ||
      !uuidPattern.test(input["mediaId"])
    ) {
      return null;
    }
    return { projectId: input["projectId"], mediaId: input["mediaId"] };
  })
  .handler(async ({ data }): Promise<SetProjectMediaCoverResult> => {
    if (!data) {
      setResponseStatus(400);
      return { ok: false, code: "invalid_input" };
    }

    try {
      const supabase = createSupabaseServerClient();
      const { data: media, error } = await supabase
        .from("media_assets")
        .select("kind")
        .eq("project_id", data.projectId)
        .eq("id", data.mediaId)
        .maybeSingle();
      if (error) {
        return unavailable();
      }
      if (!media) {
        setResponseStatus(404);
        return { ok: false, code: "not_found" };
      }
      if (media["kind"] !== "image") {
        setResponseStatus(400);
        return { ok: false, code: "invalid_input" };
      }
      return (await setProjectMediaCover(supabase, data.projectId, data.mediaId))
        ? { ok: true }
        : unavailable();
    } catch {
      return unavailable();
    }
  });

type DeleteAdminProjectMediaInput = { projectId: string; mediaId: string };
type DeleteAdminProjectMediaResult = { ok: true } | AdminFunctionFailure;

export const deleteAdminProjectMedia = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown): DeleteAdminProjectMediaInput | null => {
    if (
      !isRecord(input) ||
      typeof input["projectId"] !== "string" ||
      !uuidPattern.test(input["projectId"]) ||
      typeof input["mediaId"] !== "string" ||
      !uuidPattern.test(input["mediaId"])
    ) {
      return null;
    }
    return { projectId: input["projectId"], mediaId: input["mediaId"] };
  })
  .handler(async ({ data }): Promise<DeleteAdminProjectMediaResult> => {
    if (!data) {
      setResponseStatus(400);
      return { ok: false, code: "invalid_input" };
    }

    try {
      const supabase = createSupabaseServerClient();
      const { data: media, error: mediaError } = await supabase
        .from("media_assets")
        .select("object_path,metadata")
        .eq("project_id", data.projectId)
        .eq("id", data.mediaId)
        .maybeSingle();
      if (mediaError) {
        return unavailable();
      }
      if (!media) {
        setResponseStatus(404);
        return { ok: false, code: "not_found" };
      }
      if (typeof media["object_path"] !== "string" || !isJsonObject(media["metadata"])) {
        return unavailable();
      }

      const paths = [
        ...new Set([media["object_path"], ...getPendingStorageCleanup(media["metadata"])]),
      ];
      const { error: storageError } = await supabase.storage
        .from(PORTFOLIO_MEDIA_BUCKET)
        .remove(paths);
      if (storageError) {
        return unavailable();
      }

      const { error: deleteError } = await supabase
        .from("media_assets")
        .delete()
        .eq("project_id", data.projectId)
        .eq("id", data.mediaId);
      return deleteError ? unavailable() : { ok: true };
    } catch {
      return unavailable();
    }
  });

export const retryAdminProjectMediaCleanup = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown): DeleteAdminProjectMediaInput | null => {
    if (
      !isRecord(input) ||
      typeof input["projectId"] !== "string" ||
      !uuidPattern.test(input["projectId"]) ||
      typeof input["mediaId"] !== "string" ||
      !uuidPattern.test(input["mediaId"])
    ) {
      return null;
    }
    return { projectId: input["projectId"], mediaId: input["mediaId"] };
  })
  .handler(async ({ data }): Promise<DeleteAdminProjectMediaResult> => {
    if (!data) {
      setResponseStatus(400);
      return { ok: false, code: "invalid_input" };
    }

    try {
      const supabase = createSupabaseServerClient();
      const { data: media, error } = await supabase
        .from("media_assets")
        .select("object_path,metadata")
        .eq("project_id", data.projectId)
        .eq("id", data.mediaId)
        .maybeSingle();
      if (error) {
        return unavailable();
      }
      if (!media) {
        setResponseStatus(404);
        return { ok: false, code: "not_found" };
      }
      if (typeof media["object_path"] !== "string" || !isJsonObject(media["metadata"])) {
        return unavailable();
      }

      const pendingPaths = getPendingStorageCleanup(media["metadata"]);
      if (pendingPaths.length > 0) {
        const { error: storageError } = await supabase.storage
          .from(PORTFOLIO_MEDIA_BUCKET)
          .remove(pendingPaths);
        if (storageError) {
          return unavailable();
        }
      }

      const metadata = { ...media["metadata"] };
      delete metadata["pending_storage_cleanup"];
      const { error: updateError } = await supabase
        .from("media_assets")
        .update({ metadata })
        .eq("project_id", data.projectId)
        .eq("id", data.mediaId);
      return updateError ? unavailable() : { ok: true };
    } catch {
      return unavailable();
    }
  });

export type DeleteAdminProjectResult =
  { ok: true } | AdminFunctionFailure | { ok: false; code: "has_media" };

export const deleteAdminProject = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown): { projectId: string } | null => {
    if (
      !isRecord(input) ||
      typeof input["projectId"] !== "string" ||
      !uuidPattern.test(input["projectId"])
    ) {
      return null;
    }

    return { projectId: input["projectId"] };
  })
  .handler(async ({ data }): Promise<DeleteAdminProjectResult> => {
    if (!data) {
      setResponseStatus(400);
      return { ok: false, code: "invalid_input" };
    }

    try {
      const supabase = createSupabaseServerClient();

      const { data: existingProject, error: projectError } = await supabase
        .from("projects")
        .select("id")
        .eq("id", data.projectId)
        .maybeSingle();

      if (projectError) {
        return { ok: false, code: "unavailable" };
      }

      if (!existingProject) {
        setResponseStatus(404);
        return { ok: false, code: "not_found" };
      }

      const { data: mediaData, error: mediaError } = await supabase
        .from("media_assets")
        .select("id")
        .eq("project_id", data.projectId)
        .limit(1);

      if (mediaError || !Array.isArray(mediaData)) {
        return { ok: false, code: "unavailable" };
      }

      if (mediaData.length > 0) {
        setResponseStatus(409);
        return { ok: false, code: "has_media" };
      }

      const { error: deleteError } = await supabase
        .from("projects")
        .delete()
        .eq("id", data.projectId);

      if (deleteError) {
        return { ok: false, code: "unavailable" };
      }

      return { ok: true };
    } catch {
      return { ok: false, code: "unavailable" };
    }
  });
