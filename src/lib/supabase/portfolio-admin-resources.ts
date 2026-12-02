import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";

import { requireAdminMiddleware } from "./admin-middleware";
import { createSupabaseServerClient } from "./server";
import { isPortfolioResourceObjectPath, PORTFOLIO_MEDIA_BUCKET } from "./media-storage";
import type { LocalizedText } from "@/lib/portfolio";

export type PortfolioAdminResourceType = "course" | "resource" | "certification";

export type PortfolioAdminResource = {
  id: string;
  resource_type: PortfolioAdminResourceType;
  title: LocalizedText;
  description: LocalizedText | null;
  module: string | null;
  topic: string | null;
  competency: string | null;
  external_url: string | null;
  object_path: string | null;
  issuer: string | null;
  obtained_at: string | null;
  verification_url: string | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
  signed_url: string | null;
};

export type PublishedPortfolioResourcesResult = ResourceSuccess | ResourceFailure;

type ResourceFailureCode =
  "schema_missing" | "permission_denied" | "invalid_input" | "not_found" | "unavailable";

type ResourceFailure = {
  ok: false;
  code: ResourceFailureCode;
  message: string;
};

type ResourceSuccess = {
  ok: true;
  resources: PortfolioAdminResource[];
};

type ResourceInput = Omit<
  PortfolioAdminResource,
  "id" | "created_at" | "updated_at" | "signed_url"
>;

const resourceTypes = new Set<PortfolioAdminResourceType>(["course", "resource", "certification"]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseLocalizedText(value: unknown): LocalizedText | null {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 2 ||
    typeof value["fr"] !== "string" ||
    typeof value["en"] !== "string" ||
    value["fr"].trim().length === 0 ||
    value["en"].trim().length === 0 ||
    value["fr"].length > 240 ||
    value["en"].length > 240
  ) {
    return null;
  }
  return { fr: value["fr"].trim(), en: value["en"].trim() };
}

function parseNullableLocalizedText(value: unknown): LocalizedText | null | undefined {
  if (value === null) return null;
  return parseLocalizedText(value) ?? undefined;
}

function isNullableText(value: unknown, maxLength: number): value is string | null {
  return value === null || (typeof value === "string" && value.length <= maxLength);
}

function isSafeHttpsUrl(value: unknown): value is string | null {
  if (value === null || value === "") return true;
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function isValidDate(value: unknown): value is string | null {
  if (value === null || value === "") return true;
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00Z`))
  );
}

function parseResourceInput(value: unknown): ResourceInput | null {
  if (!isRecord(value)) return null;
  const resourceType = value["resource_type"];
  const title = parseLocalizedText(value["title"]);
  const description = parseNullableLocalizedText(value["description"]);
  const module = value["module"];
  const topic = value["topic"];
  const competency = value["competency"];
  const externalUrl = value["external_url"];
  const objectPath = value["object_path"];
  const issuer = value["issuer"];
  const obtainedAt = value["obtained_at"];
  const verificationUrl = value["verification_url"];
  const isPublished = value["is_published"];

  if (
    typeof resourceType !== "string" ||
    !resourceTypes.has(resourceType as PortfolioAdminResourceType) ||
    !title ||
    description === undefined ||
    !isNullableText(module, 120) ||
    !isNullableText(topic, 120) ||
    !isNullableText(competency, 120) ||
    !isSafeHttpsUrl(externalUrl) ||
    (objectPath !== null &&
      (typeof objectPath !== "string" || !isPortfolioResourceObjectPath(objectPath))) ||
    !isNullableText(issuer, 160) ||
    !isValidDate(obtainedAt) ||
    !isSafeHttpsUrl(verificationUrl) ||
    typeof isPublished !== "boolean"
  ) {
    return null;
  }

  const type = resourceType as PortfolioAdminResourceType;
  const hasExternalUrl = typeof externalUrl === "string" && externalUrl.length > 0;
  const hasObjectPath = typeof objectPath === "string";

  if (
    (type !== "certification" && !hasExternalUrl && !hasObjectPath) ||
    (type === "certification" &&
      (!issuer?.trim() || !obtainedAt || (issuer as string).length === 0))
  ) {
    return null;
  }

  return {
    resource_type: type,
    title,
    description,
    module: module === "" ? null : module,
    topic: topic === "" ? null : topic,
    competency: competency === "" ? null : competency,
    external_url: hasExternalUrl ? externalUrl : null,
    object_path: objectPath,
    issuer: issuer === "" ? null : issuer,
    obtained_at: obtainedAt === "" ? null : obtainedAt,
    verification_url:
      typeof verificationUrl === "string" && verificationUrl.length > 0 ? verificationUrl : null,
    is_published: isPublished,
  };
}

function parseResource(value: unknown): PortfolioAdminResource | null {
  if (
    !isRecord(value) ||
    typeof value["id"] !== "string" ||
    !uuidPattern.test(value["id"]) ||
    typeof value["created_at"] !== "string" ||
    typeof value["updated_at"] !== "string"
  ) {
    return null;
  }
  const input = parseResourceInput({
    resource_type: value["resource_type"],
    title: value["title"],
    description: value["description"],
    module: value["module"],
    topic: value["topic"],
    competency: value["competency"],
    external_url: value["external_url"],
    object_path: value["object_path"],
    issuer: value["issuer"],
    obtained_at: value["obtained_at"],
    verification_url: value["verification_url"],
    is_published: value["is_published"],
  });
  if (!input) return null;
  return {
    ...input,
    id: value["id"],
    created_at: value["created_at"],
    updated_at: value["updated_at"],
    signed_url: null,
  };
}

function failureFromSupabase(error: { code?: string; status?: number } | null): ResourceFailure {
  if (error?.code === "42P01" || error?.code === "PGRST205") {
    return {
      ok: false,
      code: "schema_missing",
      message:
        "La table des ressources Admin n’existe pas encore. Préparez puis appliquez le SQL local fourni.",
    };
  }
  if (error?.code === "42501" || error?.status === 401 || error?.status === 403) {
    return {
      ok: false,
      code: "permission_denied",
      message:
        "Supabase a refusé cette opération. Vérifiez la session Admin et les politiques RLS.",
    };
  }
  return {
    ok: false,
    code: "unavailable",
    message: "Les ressources Admin sont momentanément indisponibles dans Supabase.",
  };
}

function setFailureStatus(code: ResourceFailureCode) {
  setResponseStatus(
    code === "permission_denied"
      ? 403
      : code === "invalid_input"
        ? 400
        : code === "not_found"
          ? 404
          : 503,
  );
}

async function attachSignedUrls(
  resources: PortfolioAdminResource[],
): Promise<PortfolioAdminResource[] | null> {
  const paths = resources.flatMap((resource) =>
    resource.object_path ? [resource.object_path] : [],
  );
  if (paths.length === 0) return resources;

  const supabase = createSupabaseServerClient();
  const { data, error } = await supabase.storage
    .from(PORTFOLIO_MEDIA_BUCKET)
    .createSignedUrls(paths, 3600);
  if (error || !Array.isArray(data) || data.length !== paths.length) return null;

  const urlsByPath = new Map(data.map((item) => [item.path, item.signedUrl || null] as const));
  if (paths.some((path) => !urlsByPath.get(path))) return null;
  return resources.map((resource) => ({
    ...resource,
    signed_url: resource.object_path ? (urlsByPath.get(resource.object_path) ?? null) : null,
  }));
}

export const getAdminPortfolioResources = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .handler(async (): Promise<ResourceSuccess | ResourceFailure> => {
    try {
      const { data, error } = await createSupabaseServerClient()
        .from("portfolio_admin_resources")
        .select(
          "id,resource_type,title,description,module,topic,competency,external_url,object_path,issuer,obtained_at,verification_url,is_published,created_at,updated_at",
        )
        .order("updated_at", { ascending: false });
      if (error) {
        const failure = failureFromSupabase(error);
        setFailureStatus(failure.code);
        return failure;
      }
      if (!Array.isArray(data)) {
        setResponseStatus(502);
        return {
          ok: false,
          code: "unavailable",
          message: "Supabase a renvoyé un format de ressources invalide.",
        };
      }
      const resources = data.map(parseResource);
      if (resources.some((resource) => resource === null)) {
        setResponseStatus(502);
        return {
          ok: false,
          code: "unavailable",
          message: "Une ressource enregistrée ne respecte pas le format attendu.",
        };
      }
      const withUrls = await attachSignedUrls(resources as PortfolioAdminResource[]);
      if (!withUrls) {
        setResponseStatus(503);
        return {
          ok: false,
          code: "unavailable",
          message: "Les fichiers privés des ressources n’ont pas pu être ouverts.",
        };
      }
      return { ok: true, resources: withUrls };
    } catch {
      setResponseStatus(503);
      return {
        ok: false,
        code: "unavailable",
        message: "La liste des ressources Admin n’a pas pu être chargée.",
      };
    }
  });

export const getPublishedPortfolioResources = createServerFn({ method: "GET" }).handler(
  async (): Promise<ResourceSuccess | ResourceFailure> => {
    try {
      const { data, error } = await createSupabaseServerClient()
        .from("portfolio_admin_resources")
        .select(
          "id,resource_type,title,description,module,topic,competency,external_url,object_path,issuer,obtained_at,verification_url,is_published,created_at,updated_at",
        )
        .eq("is_published", true)
        .order("updated_at", { ascending: false });
      if (error) return failureFromSupabase(error);
      if (!Array.isArray(data)) {
        return {
          ok: false,
          code: "unavailable",
          message: "Supabase a renvoyé un format public invalide.",
        };
      }
      const resources = data.map(parseResource);
      if (resources.some((resource) => resource === null)) {
        return {
          ok: false,
          code: "unavailable",
          message: "Une ressource publiée ne respecte pas le format attendu.",
        };
      }
      const withUrls = await attachSignedUrls(resources as PortfolioAdminResource[]);
      return withUrls
        ? { ok: true, resources: withUrls }
        : { ok: false, code: "unavailable", message: "Un fichier publié n’a pas pu être ouvert." };
    } catch {
      return {
        ok: false,
        code: "unavailable",
        message: "Les ressources publiques sont momentanément indisponibles.",
      };
    }
  },
);

export const createAdminPortfolioResource = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown) => parseResourceInput(input))
  .handler(
    async ({ data }): Promise<{ ok: true; resource: PortfolioAdminResource } | ResourceFailure> => {
      if (!data) {
        setResponseStatus(400);
        return {
          ok: false,
          code: "invalid_input",
          message: "Vérifiez les champs de la ressource.",
        };
      }
      try {
        const { data: row, error } = await createSupabaseServerClient()
          .from("portfolio_admin_resources")
          .insert({ ...data, updated_at: new Date().toISOString() })
          .select(
            "id,resource_type,title,description,module,topic,competency,external_url,object_path,issuer,obtained_at,verification_url,is_published,created_at,updated_at",
          )
          .single();
        if (error) {
          const failure = failureFromSupabase(error);
          setFailureStatus(failure.code);
          return failure;
        }
        const resource = parseResource(row);
        if (!resource) {
          setResponseStatus(502);
          return {
            ok: false,
            code: "unavailable",
            message: "La ressource enregistrée est invalide.",
          };
        }
        return { ok: true, resource };
      } catch {
        setResponseStatus(503);
        return { ok: false, code: "unavailable", message: "La ressource n’a pas pu être créée." };
      }
    },
  );

export const updateAdminPortfolioResource = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown) => {
    if (!isRecord(input) || typeof input["id"] !== "string" || !uuidPattern.test(input["id"])) {
      return null;
    }
    const resource = parseResourceInput(input["resource"]);
    return resource ? { id: input["id"], resource } : null;
  })
  .handler(async ({ data }): Promise<{ ok: true; cleanupWarning: boolean } | ResourceFailure> => {
    if (!data) {
      setResponseStatus(400);
      return { ok: false, code: "invalid_input", message: "Vérifiez les champs de la ressource." };
    }
    try {
      const supabase = createSupabaseServerClient();
      const { data: previous, error: previousError } = await supabase
        .from("portfolio_admin_resources")
        .select("object_path")
        .eq("id", data.id)
        .maybeSingle();
      if (previousError || !previous) {
        const failure = previousError
          ? failureFromSupabase(previousError)
          : {
              ok: false as const,
              code: "not_found" as const,
              message: "Cette ressource n’existe plus.",
            };
        setFailureStatus(failure.code);
        return failure;
      }
      const { error } = await supabase
        .from("portfolio_admin_resources")
        .update({ ...data.resource, updated_at: new Date().toISOString() })
        .eq("id", data.id);
      if (error) {
        const failure = failureFromSupabase(error);
        setFailureStatus(failure.code);
        return failure;
      }
      const oldPath = typeof previous["object_path"] === "string" ? previous["object_path"] : null;
      let cleanupWarning = false;
      if (oldPath && oldPath !== data.resource.object_path) {
        const { count, error: referenceError } = await supabase
          .from("portfolio_admin_resources")
          .select("id", { count: "exact", head: true })
          .eq("object_path", oldPath);
        if (referenceError) {
          cleanupWarning = true;
        } else if (count === 0) {
          const { error: storageError } = await supabase.storage
            .from(PORTFOLIO_MEDIA_BUCKET)
            .remove([oldPath]);
          cleanupWarning = Boolean(storageError);
        }
      }
      return { ok: true, cleanupWarning };
    } catch {
      setResponseStatus(503);
      return { ok: false, code: "unavailable", message: "La ressource n’a pas pu être modifiée." };
    }
  });

export const deleteAdminPortfolioResource = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown) =>
    isRecord(input) && typeof input["id"] === "string" && uuidPattern.test(input["id"])
      ? input["id"]
      : null,
  )
  .handler(async ({ data }): Promise<{ ok: true; cleanupWarning: boolean } | ResourceFailure> => {
    if (!data) {
      setResponseStatus(400);
      return {
        ok: false,
        code: "invalid_input",
        message: "L’identifiant de la ressource est invalide.",
      };
    }
    try {
      const supabase = createSupabaseServerClient();
      const { data: previous, error: previousError } = await supabase
        .from("portfolio_admin_resources")
        .select("object_path")
        .eq("id", data)
        .maybeSingle();
      if (previousError || !previous) {
        const failure = previousError
          ? failureFromSupabase(previousError)
          : {
              ok: false as const,
              code: "not_found" as const,
              message: "Cette ressource n’existe plus.",
            };
        setFailureStatus(failure.code);
        return failure;
      }
      const { error: deleteError } = await supabase
        .from("portfolio_admin_resources")
        .delete()
        .eq("id", data);
      if (deleteError) {
        const failure = failureFromSupabase(deleteError);
        setFailureStatus(failure.code);
        return failure;
      }
      const objectPath =
        typeof previous["object_path"] === "string" ? previous["object_path"] : null;
      if (!objectPath) return { ok: true, cleanupWarning: false };

      const { count, error: referenceError } = await supabase
        .from("portfolio_admin_resources")
        .select("id", { count: "exact", head: true })
        .eq("object_path", objectPath);
      if (referenceError) return { ok: true, cleanupWarning: true };
      if (count === 0) {
        const { error: storageError } = await supabase.storage
          .from(PORTFOLIO_MEDIA_BUCKET)
          .remove([objectPath]);
        if (storageError) return { ok: true, cleanupWarning: true };
      }
      return { ok: true, cleanupWarning: false };
    } catch {
      setResponseStatus(503);
      return { ok: false, code: "unavailable", message: "La ressource n’a pas pu être supprimée." };
    }
  });

export type AdminDashboardSnapshot = {
  projects: { total: number; published: number; drafts: number };
  resources: number;
  certifications: number;
  media: number;
  recent: Array<{
    id: string;
    title: string;
    type: "project" | PortfolioAdminResourceType;
    status: "draft" | "published";
    updated_at: string | null;
  }>;
};

export const getAdminDashboardSnapshot = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .handler(async (): Promise<{ ok: true; snapshot: AdminDashboardSnapshot } | ResourceFailure> => {
    try {
      const supabase = createSupabaseServerClient();
      const [
        projectsResult,
        publishedProjectsResult,
        draftProjectsResult,
        resourcesResult,
        learningResourcesResult,
        certificationsResult,
        mediaResult,
      ] = await Promise.all([
        supabase
          .from("projects")
          .select("id,name,status,created_at,updated_at", { count: "exact" })
          .order("updated_at", { ascending: false })
          .limit(10),
        supabase
          .from("projects")
          .select("id", { count: "exact", head: true })
          .eq("status", "published"),
        supabase
          .from("projects")
          .select("id", { count: "exact", head: true })
          .eq("status", "draft"),
        supabase
          .from("portfolio_admin_resources")
          .select(
            "id,resource_type,title,description,module,topic,competency,external_url,object_path,issuer,obtained_at,verification_url,is_published,created_at,updated_at",
            { count: "exact" },
          )
          .order("updated_at", { ascending: false })
          .limit(10),
        supabase
          .from("portfolio_admin_resources")
          .select("id", { count: "exact", head: true })
          .in("resource_type", ["course", "resource"]),
        supabase
          .from("portfolio_admin_resources")
          .select("id", { count: "exact", head: true })
          .eq("resource_type", "certification"),
        supabase.from("media_assets").select("id", { count: "exact", head: true }),
      ]);
      const failed =
        projectsResult.error ??
        publishedProjectsResult.error ??
        draftProjectsResult.error ??
        resourcesResult.error ??
        learningResourcesResult.error ??
        certificationsResult.error ??
        mediaResult.error;
      if (failed) {
        const failure = failureFromSupabase(failed);
        setFailureStatus(failure.code);
        return failure;
      }
      if (!Array.isArray(projectsResult.data) || !Array.isArray(resourcesResult.data)) {
        setResponseStatus(502);
        return {
          ok: false,
          code: "unavailable",
          message: "Les statistiques Supabase ont un format invalide.",
        };
      }
      const resourceRows = resourcesResult.data.map(parseResource);
      if (resourceRows.some((row) => row === null)) {
        setResponseStatus(502);
        return {
          ok: false,
          code: "unavailable",
          message: "Une ressource enregistrée est invalide.",
        };
      }
      const projects = projectsResult.data.filter(
        (row) =>
          isRecord(row) &&
          typeof row["id"] === "string" &&
          typeof row["name"] === "string" &&
          (row["status"] === "draft" || row["status"] === "published"),
      );
      const resources = resourceRows as PortfolioAdminResource[];
      const recent = [
        ...projects.map((row) => ({
          id: row["id"] as string,
          title: row["name"] as string,
          type: "project" as const,
          status: row["status"] as "draft" | "published",
          updated_at: typeof row["updated_at"] === "string" ? row["updated_at"] : null,
        })),
        ...resources.map((resource) => ({
          id: resource.id,
          title: resource.title.fr,
          type: resource.resource_type,
          status: resource.is_published ? ("published" as const) : ("draft" as const),
          updated_at: resource.updated_at,
        })),
      ]
        .sort(
          (left, right) => Date.parse(right.updated_at ?? "") - Date.parse(left.updated_at ?? ""),
        )
        .slice(0, 6);
      const projectsTotal = projectsResult.count ?? 0;
      return {
        ok: true,
        snapshot: {
          projects: {
            total: projectsTotal,
            published: publishedProjectsResult.count ?? 0,
            drafts: draftProjectsResult.count ?? 0,
          },
          resources: learningResourcesResult.count ?? 0,
          certifications: certificationsResult.count ?? 0,
          media: mediaResult.count ?? 0,
          recent,
        },
      };
    } catch {
      setResponseStatus(503);
      return {
        ok: false,
        code: "unavailable",
        message: "Les statistiques du tableau de bord n’ont pas pu être chargées.",
      };
    }
  });
