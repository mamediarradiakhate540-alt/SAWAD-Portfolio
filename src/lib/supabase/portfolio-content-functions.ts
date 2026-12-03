import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";

import { requireAdminMiddleware } from "./admin-middleware";
import { createSupabaseServerClient } from "./server";
import {
  isPortfolioCmsDocument,
  parsePortfolioMediaReference,
  type PortfolioCmsDocument,
} from "@/lib/portfolio-cms-types";
import { isPortfolioObjectPath, PORTFOLIO_MEDIA_BUCKET } from "./media-storage";
import {
  assemblePortfolioCmsVersions,
  assemblePublishedPortfolioCmsDocument,
  makePortfolioCmsUpsertRows,
  parsePortfolioCmsStorageRows,
  portfolioCmsSectionNames,
} from "@/lib/portfolio-cms-storage";

type CmsFailureCode = "schema_missing" | "permission_denied" | "invalid_data" | "unavailable";

export type AdminPortfolioContentResult =
  | {
      ok: true;
      draft: PortfolioCmsDocument | null;
      published: PortfolioCmsDocument | null;
      updatedAt: string | null;
    }
  | { ok: false; code: CmsFailureCode; message: string };

type SavePortfolioContentResult =
  { ok: true; updatedAt: string | null } | { ok: false; code: CmsFailureCode; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isJsonValue(value: unknown): boolean {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isJsonValue);
  return isRecord(value) && Object.values(value).every(isJsonValue);
}

async function resolvePublishedProfileMedia(
  supabase: ReturnType<typeof createSupabaseServerClient>,
  content: PortfolioCmsDocument,
): Promise<PortfolioCmsDocument | null> {
  const references = [
    {
      field: "portrait" as const,
      id: parsePortfolioMediaReference(content.site.media.portrait),
      kind: "image",
      role: "profile_photo",
    },
    {
      field: "cv" as const,
      id: parsePortfolioMediaReference(content.site.media.cv),
      kind: "pdf",
      role: "cv",
    },
  ].filter(
    (
      reference,
    ): reference is typeof reference & {
      id: string;
    } => reference.id !== null,
  );
  if (references.length === 0) return content;

  const mediaIds = [...new Set(references.map((reference) => reference.id))];
  const { data: mediaData, error: mediaError } = await supabase
    .from("media_assets")
    .select("id,project_id,object_path,kind,role,is_public")
    .in("id", mediaIds)
    .eq("is_public", true);
  if (mediaError || !Array.isArray(mediaData) || mediaData.length !== mediaIds.length) {
    return null;
  }

  const mediaById = new Map<string, { projectId: string; objectPath: string }>();
  for (const reference of references) {
    const row = mediaData.find(
      (item) => isRecord(item) && item["id"] === reference.id,
    );
    if (
      !isRecord(row) ||
      typeof row["project_id"] !== "string" ||
      typeof row["object_path"] !== "string" ||
      row["kind"] !== reference.kind ||
      row["role"] !== reference.role ||
      row["is_public"] !== true ||
      !isPortfolioObjectPath(row["object_path"], row["project_id"])
    ) {
      return null;
    }
    mediaById.set(reference.id, {
      projectId: row["project_id"],
      objectPath: row["object_path"],
    });
  }

  const projectIds = [...new Set([...mediaById.values()].map((item) => item.projectId))];
  const { data: projectData, error: projectError } = await supabase
    .from("projects")
    .select("id")
    .eq("status", "published")
    .in("id", projectIds);
  if (projectError || !Array.isArray(projectData)) return null;
  const visibleProjectIds = new Set<string>();
  for (const project of projectData) {
    if (isRecord(project) && typeof project["id"] === "string") {
      visibleProjectIds.add(project["id"]);
    }
  }
  if (visibleProjectIds.size !== projectIds.length) return null;

  const objectPaths: string[] = [];
  for (const reference of references) {
    const media = mediaById.get(reference.id);
    if (!media) return null;
    objectPaths.push(media.objectPath);
  }
  const { data: signedUrls, error: signingError } = await supabase.storage
    .from(PORTFOLIO_MEDIA_BUCKET)
    .createSignedUrls(objectPaths, 3600);
  if (
    signingError ||
    !Array.isArray(signedUrls) ||
    signedUrls.length !== references.length ||
    signedUrls.some((item) => typeof item.signedUrl !== "string" || item.signedUrl.length === 0)
  ) {
    return null;
  }

  const resolved = structuredClone(content);
  references.forEach((reference, index) => {
    const signedUrl = signedUrls[index]?.signedUrl;
    if (signedUrl) resolved.site.media[reference.field] = signedUrl;
  });
  return resolved;
}

function failureFromSupabase(
  error: { code?: string; status?: number } | null,
  options: { rpcName?: string } = {},
): {
  code: CmsFailureCode;
  message: string;
} {
  const errorCode = error?.code;
  if (options.rpcName && (errorCode === "PGRST202" || errorCode === "42883")) {
    return {
      code: "unavailable",
      message: `La fonction ${options.rpcName} est absente ou non actualisée dans Supabase. Vérifiez le SQL CMS et le cache du schéma PostgREST.`,
    };
  }
  if (errorCode === "42P01" || errorCode === "PGRST205") {
    return {
      code: "schema_missing",
      message:
        "La table portfolio_site_content n’est pas accessible. Vérifiez le schéma CMS préparé dans le dépôt.",
    };
  }
  if (errorCode === "42501" || error?.status === 401 || error?.status === 403) {
    return {
      code: "permission_denied",
      message:
        "Supabase a refusé cette opération. Vérifiez la session Admin et les politiques RLS du CMS.",
    };
  }
  if (errorCode === "23514") {
    return {
      code: "unavailable",
      message:
        "Une contrainte SQL empêche l’enregistrement du format CMS (code 23514). Le schéma de la table doit être vérifié.",
    };
  }
  return {
    code: "unavailable",
    message: errorCode
      ? `Le contenu éditorial n’a pas pu être lu ou enregistré dans Supabase (code ${errorCode}).`
      : "Le contenu éditorial n’a pas pu être lu ou enregistré dans Supabase.",
  };
}

function setFailureStatus(code: CmsFailureCode) {
  setResponseStatus(code === "permission_denied" ? 403 : code === "invalid_data" ? 400 : 503);
}

export const getPublishedPortfolioContent = createServerFn({ method: "GET" }).handler(
  async (): Promise<
    { ok: true; content: PortfolioCmsDocument | null } | { ok: false; code: "unavailable" }
  > => {
    try {
      const supabase = createSupabaseServerClient();
      const { data, error } = await supabase.rpc("get_sawad_published_portfolio_content");

      if (error) return { ok: false, code: "unavailable" };
      if (data === null) {
        return { ok: true, content: null };
      }

      const content = assemblePublishedPortfolioCmsDocument(data);
      if (!content) return { ok: false, code: "unavailable" };
      const resolved = await resolvePublishedProfileMedia(supabase, content);
      return resolved ? { ok: true, content: resolved } : { ok: false, code: "unavailable" };
    } catch {
      return { ok: false, code: "unavailable" };
    }
  },
);

export const getAdminPortfolioContent = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .handler(async (): Promise<AdminPortfolioContentResult> => {
    try {
      const supabase = createSupabaseServerClient();
      const { data, error } = await supabase
        .from("portfolio_site_content")
        .select("section,content,is_published,updated_at")
        .in("section", [...portfolioCmsSectionNames]);

      if (error) {
        const failure = failureFromSupabase(error);
        setFailureStatus(failure.code);
        return { ok: false, ...failure };
      }
      const rows = parsePortfolioCmsStorageRows(data);
      const versions = rows ? assemblePortfolioCmsVersions(rows) : null;
      if (!versions) {
        setResponseStatus(502);
        return {
          ok: false,
          code: "invalid_data",
          message:
            "Le contenu enregistré dans Supabase ne correspond pas au modèle éditorial attendu.",
        };
      }

      return {
        ok: true,
        draft: versions.draft,
        published: versions.published,
        updatedAt: versions.updatedAt,
      };
    } catch {
      setResponseStatus(503);
      return {
        ok: false,
        code: "unavailable",
        message: "La connexion au contenu éditorial Supabase est momentanément indisponible.",
      };
    }
  });

export const saveAdminPortfolioContent = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown): PortfolioCmsDocument | null => {
    if (!isRecord(input) || !isJsonValue(input["content"])) return null;
    return isPortfolioCmsDocument(input["content"]) ? input["content"] : null;
  })
  .handler(async ({ data }): Promise<SavePortfolioContentResult> => {
    if (!data) {
      setResponseStatus(400);
      return {
        ok: false,
        code: "invalid_data",
        message: "Le formulaire contient des champs incomplets ou invalides.",
      };
    }

    try {
      const supabase = createSupabaseServerClient();
      const { data: current, error: readError } = await supabase
        .from("portfolio_site_content")
        .select("section,content,is_published,updated_at")
        .in("section", [...portfolioCmsSectionNames]);

      if (readError) {
        const failure = failureFromSupabase(readError);
        setFailureStatus(failure.code);
        return { ok: false, ...failure };
      }

      const currentRows = parsePortfolioCmsStorageRows(current);
      if (!currentRows) {
        setResponseStatus(502);
        return {
          ok: false,
          code: "invalid_data",
          message:
            "Les lignes CMS existantes ne respectent pas le format brouillon/publication attendu.",
        };
      }

      const updatedAt = new Date().toISOString();
      const write = await supabase
        .from("portfolio_site_content")
        .upsert(makePortfolioCmsUpsertRows(data, currentRows, updatedAt), {
          onConflict: "section",
        })
        .select("section,updated_at");

      if (write.error) {
        const failure = failureFromSupabase(write.error);
        setFailureStatus(failure.code);
        return { ok: false, ...failure };
      }
      if (!write.data || write.data.length !== portfolioCmsSectionNames.length) {
        setResponseStatus(403);
        return {
          ok: false,
          code: "permission_denied",
          message: "Supabase n’a pas autorisé l’enregistrement du brouillon.",
        };
      }

      return { ok: true, updatedAt };
    } catch {
      setResponseStatus(503);
      return {
        ok: false,
        code: "unavailable",
        message: "Le brouillon n’a pas pu être enregistré dans Supabase.",
      };
    }
  });

export const publishAdminPortfolioContent = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .handler(async (): Promise<SavePortfolioContentResult> => {
    try {
      const supabase = createSupabaseServerClient();
      const { data: current, error: readError } = await supabase
        .from("portfolio_site_content")
        .select("section,content,is_published,updated_at")
        .in("section", [...portfolioCmsSectionNames]);

      if (readError) {
        const failure = failureFromSupabase(readError);
        setFailureStatus(failure.code);
        return { ok: false, ...failure };
      }

      const rows = parsePortfolioCmsStorageRows(current);
      const versions = rows ? assemblePortfolioCmsVersions(rows) : null;
      const hasEverySection =
        rows !== null &&
        rows.length === portfolioCmsSectionNames.length &&
        portfolioCmsSectionNames.every((section) => rows.some((row) => row.section === section));

      if (!versions || !hasEverySection || !isPortfolioCmsDocument(versions.draft)) {
        setResponseStatus(409);
        return {
          ok: false,
          code: "invalid_data",
          message: "Les sept brouillons doivent être présents et valides avant la publication.",
        };
      }

      const { error } = await supabase.rpc("publish_sawad_portfolio_content");
      if (error) {
        const failure = failureFromSupabase(error, {
          rpcName: "publish_sawad_portfolio_content",
        });
        setFailureStatus(failure.code);
        return { ok: false, ...failure };
      }
      return { ok: true, updatedAt: new Date().toISOString() };
    } catch {
      setResponseStatus(503);
      return {
        ok: false,
        code: "unavailable",
        message: "La publication du contenu éditorial a échoué.",
      };
    }
  });
