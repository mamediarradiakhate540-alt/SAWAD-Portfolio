import {
  trackPublicPortfolioAnalyticsEvent,
  type PortfolioAnalyticsEventType,
} from "@/lib/supabase/portfolio-analytics";

const visitorStorageKey = "sawad-analytics-visitor";
const referrerSessionKey = "sawad-analytics-referrer-read";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let cachedVisitorId: string | null = null;
let cachedReferrerHost: string | null = null;
let referrerConsumed = false;

function getVisitorId(): string {
  if (cachedVisitorId) return cachedVisitorId;

  try {
    const stored = window.localStorage.getItem(visitorStorageKey);
    if (stored && uuidPattern.test(stored)) {
      cachedVisitorId = stored;
      return stored;
    }

    const created = window.crypto.randomUUID();
    window.localStorage.setItem(visitorStorageKey, created);
    cachedVisitorId = created;
    return created;
  } catch (error) {
    console.error("Could not persist the anonymous analytics visitor ID.", error);
    cachedVisitorId = window.crypto.randomUUID();
    return cachedVisitorId;
  }
}

function getExternalReferrerHost(): string {
  if (referrerConsumed) return "";
  referrerConsumed = true;
  if (cachedReferrerHost !== null) return cachedReferrerHost;
  cachedReferrerHost = "";

  try {
    if (window.sessionStorage.getItem(referrerSessionKey)) return cachedReferrerHost;
    window.sessionStorage.setItem(referrerSessionKey, "1");
    if (!document.referrer) return cachedReferrerHost;

    const referrer = new URL(document.referrer);
    if (referrer.origin !== window.location.origin) {
      cachedReferrerHost = referrer.hostname.toLowerCase();
    }
  } catch (error) {
    console.error("Could not read the analytics referral source.", error);
  }

  return cachedReferrerHost;
}

function getDeviceType(): "mobile" | "tablet" | "desktop" | "other" {
  const userAgent = navigator.userAgent;
  if (
    /ipad|tablet|playbook|silk/i.test(userAgent) ||
    (/android/i.test(userAgent) && !/mobile/i.test(userAgent))
  ) {
    return "tablet";
  }
  if (/mobile|iphone|ipod|android/i.test(userAgent)) return "mobile";
  if (userAgent.length > 0) return "desktop";
  return "other";
}

function getBrowserName(): "Chrome" | "Safari" | "Firefox" | "Edge" | "Other" {
  const userAgent = navigator.userAgent;
  if (/edg\//i.test(userAgent)) return "Edge";
  if (/firefox\/|fxios\//i.test(userAgent)) return "Firefox";
  if (/chrome\/|crios\//i.test(userAgent) && !/chromium|edg\//i.test(userAgent)) return "Chrome";
  if (/safari\//i.test(userAgent) && !/chrome\/|crios\//i.test(userAgent)) return "Safari";
  return "Other";
}

export async function trackPortfolioEvent(
  eventType: PortfolioAnalyticsEventType,
  pagePath: string,
  projectSlug = "",
  eventId?: string,
): Promise<boolean> {
  if (typeof window === "undefined") return false;

  try {
    const eventIdentifier = eventId ?? window.crypto.randomUUID();
    const result = await trackPublicPortfolioAnalyticsEvent({
      data: {
        eventId: eventIdentifier,
        visitorId: getVisitorId(),
        eventType,
        pagePath,
        projectSlug,
        referrerHost: eventType === "page_view" ? getExternalReferrerHost() : "",
        deviceType: getDeviceType(),
        browserName: getBrowserName(),
      },
    });

    if (!result.ok) {
      console.error("Portfolio analytics event was not recorded.", {
        code: result.code,
      });
      return false;
    }
    return true;
  } catch (error) {
    console.error("Portfolio analytics event request failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return false;
  }
}
