import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";

import { requireAdminMiddleware } from "./admin-middleware";
import { createSupabaseServerClient } from "./server";

export type ProfessionalStatus = "employed" | "internship" | "available" | "freelance";

export type PortfolioSiteControls = {
  maintenance_enabled: boolean;
  professional_status: ProfessionalStatus | null;
};

type ControlsFailure = {
  ok: false;
  message: string;
};

type ControlsError = {
  code?: string;
  message?: string;
};

type ControlsFailureOptions = {
  admin?: boolean;
  rpcName?: string;
};

const defaultControls: PortfolioSiteControls = {
  maintenance_enabled: false,
  professional_status: null,
};

const professionalStatuses = new Set<ProfessionalStatus>([
  "employed",
  "internship",
  "available",
  "freelance",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseControls(value: unknown): PortfolioSiteControls | null {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 2 ||
    typeof value["maintenance_enabled"] !== "boolean" ||
    (value["professional_status"] !== null &&
      (typeof value["professional_status"] !== "string" ||
        !professionalStatuses.has(value["professional_status"] as ProfessionalStatus)))
  ) {
    return null;
  }
  return {
    maintenance_enabled: value["maintenance_enabled"],
    professional_status: value["professional_status"] as ProfessionalStatus | null,
  };
}

function parseStoredControls(value: unknown): PortfolioSiteControls | null {
  if (!isRecord(value) || Object.keys(value).length !== 2) return null;
  const french = parseControls(value["fr"]);
  const english = parseControls(value["en"]);
  if (
    !french ||
    !english ||
    french.maintenance_enabled !== english.maintenance_enabled ||
    french.professional_status !== english.professional_status
  ) {
    return null;
  }
  return french;
}

function controlFailure(
  error: ControlsError | null,
  options: ControlsFailureOptions = {},
): ControlsFailure {
  if (error?.code === "42P01" || error?.code === "PGRST205") {
    return {
      ok: false,
      message:
        "La configuration de site n’est pas encore accessible. Vérifiez le SQL Admin préparé.",
    };
  }
  if (error?.code === "42501") {
    return {
      ok: false,
      message:
        "Supabase a refusé la modification. Vérifiez la session Admin et les politiques RLS.",
    };
  }
  if (options.admin && (error?.code === "PGRST202" || error?.code === "42883") && options.rpcName) {
    return {
      ok: false,
      message: `La fonction ${options.rpcName} est absente ou non actualisée dans Supabase (code ${error.code}). Vérifiez son installation et le cache du schéma PostgREST.`,
    };
  }
  if (
    options.admin &&
    error?.code === "23514" &&
    error.message?.includes("portfolio_site_content_content_check")
  ) {
    return {
      ok: false,
      message:
        "Supabase refuse la sauvegarde : portfolio_site_content.content doit contenir des objets fr et en selon sawad_is_bilingual_object(). La RPC actuelle écrit les réglages à la racine; elle doit les placer sous fr et en.",
    };
  }
  if (options.admin && error?.message) {
    const code = error.code ? ` (${error.code})` : "";
    return {
      ok: false,
      message: `Supabase n’a pas pu traiter les réglages du site${code} : ${error.message}`,
    };
  }
  return {
    ok: false,
    message: "Les réglages du site sont momentanément indisponibles.",
  };
}

export const getPublicPortfolioSiteControls = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ok: true; controls: PortfolioSiteControls } | ControlsFailure> => {
    try {
      const { data, error } = await createSupabaseServerClient().rpc(
        "get_sawad_portfolio_site_controls",
      );
      if (error) return controlFailure(error);
      if (data === null) return { ok: true, controls: defaultControls };
      const controls = parseControls(data);
      return controls
        ? { ok: true, controls }
        : { ok: false, message: "Supabase a renvoyé des réglages de site invalides." };
    } catch {
      return { ok: false, message: "Les réglages publics du site n’ont pas pu être lus." };
    }
  },
);

export const getAdminPortfolioSiteControls = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .handler(async (): Promise<{ ok: true; controls: PortfolioSiteControls } | ControlsFailure> => {
    try {
      const { data, error } = await createSupabaseServerClient()
        .from("portfolio_site_content")
        .select("content")
        .eq("section", "site_controls")
        .maybeSingle();
      if (error) return controlFailure(error, { admin: true });
      if (!data) return { ok: true, controls: defaultControls };
      const controls = parseStoredControls(data["content"]);
      return controls
        ? { ok: true, controls }
        : { ok: false, message: "Les réglages enregistrés ont un format invalide." };
    } catch {
      return { ok: false, message: "Les réglages Admin n’ont pas pu être chargés." };
    }
  });

export const saveAdminPortfolioSiteControls = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown) => parseControls(input))
  .handler(
    async ({ data }): Promise<{ ok: true; controls: PortfolioSiteControls } | ControlsFailure> => {
      if (!data) {
        setResponseStatus(400);
        return { ok: false, message: "Le statut ou l’état du mode maintenance est invalide." };
      }
      try {
        const { error } = await createSupabaseServerClient().rpc(
          "set_sawad_portfolio_site_controls",
          {
            p_maintenance_enabled: data.maintenance_enabled,
            p_professional_status: data.professional_status,
          },
        );
        if (error) {
          setResponseStatus(error.code === "42501" ? 403 : 503);
          return controlFailure(error, {
            admin: true,
            rpcName: "set_sawad_portfolio_site_controls",
          });
        }
        return { ok: true, controls: data };
      } catch {
        setResponseStatus(503);
        return { ok: false, message: "La mise à jour des réglages a échoué." };
      }
    },
  );
