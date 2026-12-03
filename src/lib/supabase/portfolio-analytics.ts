import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";

import { requireAdminMiddleware } from "./admin-middleware";
import { createSupabaseServerClient } from "./server";

export type PortfolioAnalyticsPeriod = "today" | "7d" | "30d" | "3m" | "12m";
export type PortfolioAnalyticsEventType =
  | "page_view"
  | "project_view"
  | "project_click"
  | "contact_click"
  | "social_click"
  | "cv_view"
  | "cv_download"
  | "contact_submit";

export type PortfolioAnalyticsSnapshot = {
  period: PortfolioAnalyticsPeriod;
  summary: {
    totalVisits: number;
    uniqueVisitors: number;
    totalClicks: number;
    projectClicks: number;
    contactClicks: number;
    socialClicks: number;
    cvViews: number;
    cvDownloads: number;
    contactSubmissions: number;
    messagesTotal: number;
    messagesToday: number;
    messagesWeek: number;
    messagesMonth: number;
    messagesYear: number;
    messagesRange: number;
    visitsToday: number;
    visitsWeek: number;
    visitsMonth: number;
    visitsYear: number;
    rangeVisits: number;
    rangeUniqueVisitors: number;
    rangeClicks: number;
    rangeProjectClicks: number;
    rangeContactClicks: number;
    rangeSocialClicks: number;
    rangeCvViews: number;
    rangeCvDownloads: number;
    rangeContactSubmissions: number;
    activeVisitors: number;
  };
  series: Array<{
    bucket: string;
    visits: number;
    uniqueVisitors: number;
    clicks: number;
  }>;
  topProjects: Array<{ slug: string; views: number; clicks: number }>;
  sources: Array<{ source: string; visits: number }>;
  devices: Array<{ device: string; visits: number }>;
  browsers: Array<{ browser: string; visits: number }>;
  locations: Array<{ countryCode: string | null; cityName: string | null; visits: number }>;
};

type AnalyticsFailure = {
  ok: false;
  code: "invalid_input" | "permission_denied" | "unavailable";
  message: string;
};

const periods = new Set<PortfolioAnalyticsPeriod>(["today", "7d", "30d", "3m", "12m"]);
const eventTypes = new Set<PortfolioAnalyticsEventType>([
  "page_view",
  "project_view",
  "project_click",
  "contact_click",
  "social_click",
  "cv_view",
  "cv_download",
  "contact_submit",
]);
const deviceTypes = new Set(["mobile", "tablet", "desktop", "other"]);
const browserNames = new Set(["Chrome", "Safari", "Firefox", "Edge", "Other"]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pathPattern = /^\/[a-zA-Z0-9/_-]{0,199}$/;
const slugPattern = /^[a-z0-9][a-z0-9-]{0,119}$/;
const hostPattern = /^[a-z0-9.-]{1,253}$/;

type AnalyticsEventInput = {
  eventId: string;
  visitorId: string;
  eventType: PortfolioAnalyticsEventType;
  pagePath: string;
  projectSlug: string;
  referrerHost: string;
  deviceType: "mobile" | "tablet" | "desktop" | "other";
  browserName: "Chrome" | "Safari" | "Firefox" | "Edge" | "Other";
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseAnalyticsEvent(value: unknown): AnalyticsEventInput | null {
  if (
    !isRecord(value) ||
    typeof value["eventId"] !== "string" ||
    !uuidPattern.test(value["eventId"]) ||
    typeof value["visitorId"] !== "string" ||
    !uuidPattern.test(value["visitorId"]) ||
    typeof value["eventType"] !== "string" ||
    !eventTypes.has(value["eventType"] as PortfolioAnalyticsEventType) ||
    typeof value["pagePath"] !== "string" ||
    !pathPattern.test(value["pagePath"]) ||
    typeof value["projectSlug"] !== "string" ||
    (value["projectSlug"] !== "" && !slugPattern.test(value["projectSlug"])) ||
    typeof value["referrerHost"] !== "string" ||
    (value["referrerHost"] !== "" && !hostPattern.test(value["referrerHost"])) ||
    typeof value["deviceType"] !== "string" ||
    !deviceTypes.has(value["deviceType"]) ||
    typeof value["browserName"] !== "string" ||
    !browserNames.has(value["browserName"])
  ) {
    return null;
  }

  const eventType = value["eventType"] as PortfolioAnalyticsEventType;
  const projectSlug = value["projectSlug"];
  if ((eventType === "project_view" || eventType === "project_click") && projectSlug.length === 0) {
    return null;
  }

  return {
    eventId: value["eventId"],
    visitorId: value["visitorId"],
    eventType,
    pagePath: value["pagePath"],
    projectSlug,
    referrerHost: value["referrerHost"].toLowerCase(),
    deviceType: value["deviceType"] as AnalyticsEventInput["deviceType"],
    browserName: value["browserName"] as AnalyticsEventInput["browserName"],
  };
}

function parsePeriod(value: unknown): PortfolioAnalyticsPeriod | null {
  return typeof value === "string" && periods.has(value as PortfolioAnalyticsPeriod)
    ? (value as PortfolioAnalyticsPeriod)
    : null;
}

function parseCount(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function parseCountRecord(value: unknown, keys: readonly string[]): Record<string, number> | null {
  if (!isRecord(value)) return null;
  const result: Record<string, number> = {};
  for (const key of keys) {
    const count = parseCount(value[key]);
    if (count === null) return null;
    result[key] = count;
  }
  return result;
}

function parseBreakdown<T extends Record<string, string>>(
  value: unknown,
  key: keyof T,
): Array<T & { visits: number }> | null {
  if (!Array.isArray(value)) return null;
  const rows: Array<T & { visits: number }> = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item[key as string] !== "string") return null;
    const visits = parseCount(item["visits"]);
    if (visits === null) return null;
    rows.push({ [key]: item[key as string], visits } as T & { visits: number });
  }
  return rows;
}

function parsePortfolioAnalyticsSnapshot(
  value: unknown,
  expectedPeriod: PortfolioAnalyticsPeriod,
): PortfolioAnalyticsSnapshot | null {
  if (!isRecord(value) || value["period"] !== expectedPeriod) return null;

  const summaryKeys = [
    "totalVisits",
    "uniqueVisitors",
    "totalClicks",
    "projectClicks",
    "contactClicks",
    "socialClicks",
    "cvViews",
    "cvDownloads",
    "contactSubmissions",
    "messagesTotal",
    "messagesToday",
    "messagesWeek",
    "messagesMonth",
    "messagesYear",
    "messagesRange",
    "visitsToday",
    "visitsWeek",
    "visitsMonth",
    "visitsYear",
    "rangeVisits",
    "rangeUniqueVisitors",
    "rangeClicks",
    "rangeProjectClicks",
    "rangeContactClicks",
    "rangeSocialClicks",
    "rangeCvViews",
    "rangeCvDownloads",
    "rangeContactSubmissions",
    "activeVisitors",
  ] as const;
  const summary = parseCountRecord(value["summary"], summaryKeys);
  const series: PortfolioAnalyticsSnapshot["series"] = [];
  if (!Array.isArray(value["series"])) return null;
  for (const item of value["series"]) {
    if (!isRecord(item) || typeof item["bucket"] !== "string") return null;
    const visits = parseCount(item["visits"]);
    const uniqueVisitors = parseCount(item["uniqueVisitors"]);
    const clicks = parseCount(item["clicks"]);
    if (visits === null || uniqueVisitors === null || clicks === null) return null;
    series.push({ bucket: item["bucket"], visits, uniqueVisitors, clicks });
  }

  if (!summary) return null;
  const topProjects = value["topProjects"];
  if (!Array.isArray(topProjects)) return null;
  const parsedProjects: PortfolioAnalyticsSnapshot["topProjects"] = [];
  for (const item of topProjects) {
    if (!isRecord(item) || typeof item["slug"] !== "string") return null;
    const views = parseCount(item["views"]);
    const clicks = parseCount(item["clicks"]);
    if (views === null || clicks === null) return null;
    parsedProjects.push({ slug: item["slug"], views, clicks });
  }

  const sources = parseBreakdown<{ source: string }>(value["sources"], "source");
  const devices = parseBreakdown<{ device: string }>(value["devices"], "device");
  const browsers = parseBreakdown<{ browser: string }>(value["browsers"], "browser");
  if (!sources || !devices || !browsers || !Array.isArray(value["locations"])) return null;
  const locations: PortfolioAnalyticsSnapshot["locations"] = [];
  for (const item of value["locations"]) {
    if (
      !isRecord(item) ||
      (item["countryCode"] !== null && typeof item["countryCode"] !== "string") ||
      (item["cityName"] !== null && typeof item["cityName"] !== "string")
    ) {
      return null;
    }
    const visits = parseCount(item["visits"]);
    if (visits === null) return null;
    locations.push({
      countryCode: item["countryCode"],
      cityName: item["cityName"],
      visits,
    });
  }

  return {
    period: expectedPeriod,
    summary: summary as PortfolioAnalyticsSnapshot["summary"],
    series,
    topProjects: parsedProjects,
    sources,
    devices,
    browsers,
    locations,
  };
}

function setFailureStatus(code: AnalyticsFailure["code"]) {
  setResponseStatus(code === "permission_denied" ? 403 : code === "invalid_input" ? 400 : 503);
}

export const trackPublicPortfolioAnalyticsEvent = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => parseAnalyticsEvent(input))
  .handler(async ({ data }): Promise<{ ok: true; accepted: boolean } | AnalyticsFailure> => {
    if (!data) {
      setResponseStatus(400);
      return {
        ok: false,
        code: "invalid_input",
        message: "L’événement statistique est invalide.",
      };
    }

    try {
      const { data: accepted, error } = await createSupabaseServerClient().rpc(
        "track_sawad_analytics_event",
        {
          p_event_id: data.eventId,
          p_visitor_id: data.visitorId,
          p_event_type: data.eventType,
          p_page_path: data.pagePath,
          p_project_slug: data.projectSlug,
          p_referrer_host: data.referrerHost,
          p_device_type: data.deviceType,
          p_browser_name: data.browserName,
          p_country_code: null,
          p_city_name: null,
        },
      );
      if (error || typeof accepted !== "boolean") {
        console.error("Public analytics event could not be stored", {
          code: error?.code ?? "invalid_response",
        });
        setResponseStatus(503);
        return {
          ok: false,
          code: "unavailable",
          message: "Le stockage des statistiques est momentanément indisponible.",
        };
      }

      return { ok: true, accepted };
    } catch (error) {
      console.error("Public analytics event request failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      setResponseStatus(503);
      return {
        ok: false,
        code: "unavailable",
        message: "Le stockage des statistiques est momentanément indisponible.",
      };
    }
  });

export const getAdminPortfolioAnalytics = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .inputValidator((input: unknown) => (isRecord(input) ? parsePeriod(input["period"]) : null))
  .handler(
    async ({
      data,
    }): Promise<{ ok: true; snapshot: PortfolioAnalyticsSnapshot } | AnalyticsFailure> => {
      if (!data) {
        setResponseStatus(400);
        return {
          ok: false,
          code: "invalid_input",
          message: "La période statistique sélectionnée est invalide.",
        };
      }

      try {
        const { data: result, error } = await createSupabaseServerClient().rpc(
          "get_sawad_admin_analytics",
          { p_period: data },
        );
        if (error) {
          console.error("Admin analytics query failed", { code: error.code });
          const code = error.code === "42501" ? "permission_denied" : "unavailable";
          setFailureStatus(code);
          return {
            ok: false,
            code,
            message:
              error.code === "PGRST202" || error.code === "PGRST205" || error.code === "42883"
                ? "Le SQL des statistiques n’a pas encore été installé ou n’est pas encore visible dans Supabase."
                : code === "permission_denied"
                  ? "Supabase a refusé l’accès au tableau de bord des statistiques."
                  : "Les statistiques n’ont pas pu être chargées depuis Supabase.",
          };
        }
        const snapshot = parsePortfolioAnalyticsSnapshot(result, data);
        if (!snapshot) {
          console.error("Admin analytics returned an invalid response.");
          setResponseStatus(502);
          return {
            ok: false,
            code: "unavailable",
            message: "Supabase a renvoyé un format de statistiques invalide.",
          };
        }

        return { ok: true, snapshot };
      } catch (error) {
        console.error("Admin analytics request failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        setResponseStatus(503);
        return {
          ok: false,
          code: "unavailable",
          message: "Les statistiques n’ont pas pu être chargées depuis Supabase.",
        };
      }
    },
  );
