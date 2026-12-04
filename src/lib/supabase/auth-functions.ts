import {
  isAuthApiError,
  isAuthRetryableFetchError,
} from "@supabase/auth-js";
import { createServerFn } from "@tanstack/react-start";

type Credentials = {
  email: string;
  password: string;
};

type SignInResult =
  | { ok: true }
  | { ok: false; code: "invalid_credentials" | "unavailable" }
  | { ok: false; code: "rate_limited"; retryAfterSeconds: number };

const signInApiErrorCategories = {
  invalid_credentials: "SIGNIN_INVALID_CREDENTIALS",
  email_not_confirmed: "SIGNIN_API_EMAIL_NOT_CONFIRMED",
  user_banned: "SIGNIN_API_USER_BANNED",
  email_provider_disabled: "SIGNIN_API_PROVIDER_DISABLED",
  provider_disabled: "SIGNIN_API_PROVIDER_DISABLED",
  over_request_rate_limit: "SIGNIN_API_RATE_LIMITED",
  validation_failed: "SIGNIN_API_VALIDATION_FAILED",
  email_address_invalid: "SIGNIN_API_VALIDATION_FAILED",
  email_address_not_authorized: "SIGNIN_API_CONFIGURATION_ERROR",
  no_authorization: "SIGNIN_API_CONFIGURATION_ERROR",
  captcha_failed: "SIGNIN_API_CAPTCHA_ERROR",
  request_timeout: "SIGNIN_API_TIMEOUT",
  unexpected_failure: "SIGNIN_API_SERVER_ERROR",
} as const;

type SignInApiErrorCode = keyof typeof signInApiErrorCategories;
type SignInApiErrorCategory =
  (typeof signInApiErrorCategories)[SignInApiErrorCode];
type SignInApiDiagnosticMarker =
  | SignInApiErrorCategory
  | "SIGNIN_NETWORK_ERROR"
  | "SIGNIN_API_ERROR_UNCLASSIFIED";

type SignInDiagnosticEvent =
  | "SIGNIN_SUCCESS"
  | "SIGNIN_UNKNOWN_ERROR"
  | "GETUSER_SUCCESS"
  | "GETUSER_ERROR"
  | "GETUSER_EMPTY"
  | "RPC_TRUE"
  | "RPC_FALSE"
  | "RPC_UNEXPECTED"
  | "RPC_ERROR"
  | "RATE_LIMIT_ERROR";

type SignInDiagnosticStep =
  | "CLIENT_CREATE"
  | "SIGNIN"
  | "GETUSER"
  | "RPC"
  | "RATE_LIMIT"
  | "SSR_SESSION";

function isSignInApiErrorCode(code: string): code is SignInApiErrorCode {
  return Object.prototype.hasOwnProperty.call(signInApiErrorCategories, code);
}

function getHttpStatus(status: unknown): number | undefined {
  return typeof status === "number" &&
    Number.isInteger(status) &&
    status >= 100 &&
    status <= 599
    ? status
    : undefined;
}

function logSignInApiDiagnostic(
  marker: SignInApiDiagnosticMarker,
  status?: number,
  code?: SignInApiErrorCode,
) {
  if (!import.meta.env.DEV) {
    return;
  }

  const details = [`[admin-auth-diagnostic] ${marker}`];
  if (status !== undefined) {
    details.push(`status=${status}`);
  }
  if (code !== undefined) {
    details.push(`code=${code}`);
  }
  console.info(details.join(" "));
}

function logSignInError(error: unknown) {
  if (isAuthRetryableFetchError(error)) {
    logSignInApiDiagnostic(
      "SIGNIN_NETWORK_ERROR",
      getHttpStatus(error.status),
    );
    return;
  }

  if (isAuthApiError(error)) {
    const status = getHttpStatus(error.status);
    const code = error.code;

    if (typeof code === "string" && isSignInApiErrorCode(code)) {
      logSignInApiDiagnostic(signInApiErrorCategories[code], status, code);
    } else {
      logSignInApiDiagnostic("SIGNIN_API_ERROR_UNCLASSIFIED", status);
    }

    return;
  }

  logSignInDiagnostic("SIGNIN_UNKNOWN_ERROR");
}

function logSignInDiagnostic(event: SignInDiagnosticEvent) {
  if (import.meta.env.DEV) {
    console.info(`[admin-auth-diagnostic] ${event}`);
  }
}

function logSignInException(step: SignInDiagnosticStep) {
  if (import.meta.env.DEV) {
    console.info("[admin-auth-diagnostic] EXCEPTION", step);
  }
}

function validateCredentials(input: unknown): Credentials | null {
  try {
    if (input === null || typeof input !== "object" || Array.isArray(input)) {
      return null;
    }

    const credentials = input as Record<string, unknown>;
    const email = credentials["email"];
    const password = credentials["password"];

    if (
      typeof email !== "string" ||
      email.trim().length === 0 ||
      email.length > 320 ||
      typeof password !== "string" ||
      password.length === 0 ||
      password.length > 1024
    ) {
      return null;
    }

    return { email: email.trim(), password };
  } catch {
    return null;
  }
}

async function getTrustedClientIp(): Promise<string | null> {
  const { getRequestHeader } = await import("@tanstack/react-start/server");
  const forwardedFor = getRequestHeader("x-forwarded-for");
  const candidate =
    getRequestHeader("x-real-ip")?.trim() ||
    (typeof forwardedFor === "string" ? forwardedFor.split(",").at(-1)?.trim() : undefined);

  if (!candidate && import.meta.env.DEV) {
    return "127.0.0.1";
  }
  if (!candidate) {
    return null;
  }

  const { isIP } = await import("node:net");
  return isIP(candidate) ? candidate : null;
}

function rateLimitedResult(blockedUntil: string | null): SignInResult | null {
  const timestamp = blockedUntil ? Date.parse(blockedUntil) : NaN;
  const retryAfterSeconds = Number.isFinite(timestamp)
    ? Math.ceil((timestamp - Date.now()) / 1000)
    : 0;
  if (retryAfterSeconds <= 0) return null;

  return { ok: false, code: "rate_limited", retryAfterSeconds };
}

export const signInPortfolioAdmin = createServerFn({ method: "POST" })
  .inputValidator(validateCredentials)
  .handler(async ({ data }): Promise<SignInResult> => {
    const { setResponseStatus } = await import("@tanstack/react-start/server");
    const unavailable = (): SignInResult => {
      setResponseStatus(503);
      return { ok: false, code: "unavailable" };
    };

    if (!data) {
      setResponseStatus(401);
      return { ok: false, code: "invalid_credentials" };
    }

    const url: string | undefined = import.meta.env["VITE_SUPABASE_URL"];
    const key: string | undefined =
      import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
      import.meta.env["VITE_SUPABASE_ANON_KEY"];

    if (!url || !key) {
      return unavailable();
    }

    let clientIp: string | null;
    let rateAttempt: {
      allowed: boolean;
      blockedUntil: string | null;
    };
    const { registerAdminLoginAttempt } = await import("./admin-login-rate-limit");
    try {
      clientIp = await getTrustedClientIp();
      if (!clientIp) {
        return unavailable();
      }

      rateAttempt = await registerAdminLoginAttempt(data.email, clientIp, "begin");
    } catch {
      logSignInDiagnostic("RATE_LIMIT_ERROR");
      return unavailable();
    }

    const existingBlock = rateLimitedResult(rateAttempt.blockedUntil);
    if (!rateAttempt.allowed && existingBlock) {
      setResponseStatus(429);
      return existingBlock;
    }
    if (!rateAttempt.allowed) {
      logSignInDiagnostic("RATE_LIMIT_ERROR");
      return unavailable();
    }

    let step: SignInDiagnosticStep = "CLIENT_CREATE";

    try {
      const { createClient } = await import("@supabase/supabase-js");
      const authClient = createClient(url, key, {
        auth: {
          autoRefreshToken: false,
          detectSessionInUrl: false,
          persistSession: false,
        },
      });

      step = "SIGNIN";
      const { data: signInData, error: signInError } =
        await authClient.auth.signInWithPassword(data);

      if (signInError || !signInData.user) {
        if (signInError) {
          logSignInError(signInError);
        } else {
          logSignInDiagnostic("SIGNIN_UNKNOWN_ERROR");
        }
        const blocked = rateLimitedResult(rateAttempt.blockedUntil);
        if (blocked) {
          setResponseStatus(429);
          return blocked;
        }
        setResponseStatus(401);
        return { ok: false, code: "invalid_credentials" };
      }

      if (!signInData.session) {
        logSignInDiagnostic("SIGNIN_UNKNOWN_ERROR");
        return unavailable();
      }

      logSignInDiagnostic("SIGNIN_SUCCESS");

      step = "GETUSER";
      const { data: userData, error: userError } =
        await authClient.auth.getUser();

      if (userError) {
        logSignInDiagnostic("GETUSER_ERROR");
        return unavailable();
      }

      if (!userData.user) {
        logSignInDiagnostic("GETUSER_EMPTY");
        return unavailable();
      }

      logSignInDiagnostic("GETUSER_SUCCESS");

      step = "RPC";
      const { data: isAdmin, error: adminCheckError } =
        await authClient.rpc("sawad_is_portfolio_admin");

      if (adminCheckError) {
        logSignInDiagnostic("RPC_ERROR");
        return unavailable();
      }

      if (isAdmin === true) {
        logSignInDiagnostic("RPC_TRUE");
      } else if (isAdmin === false) {
        logSignInDiagnostic("RPC_FALSE");
      } else {
        logSignInDiagnostic("RPC_UNEXPECTED");
      }

      if (isAdmin !== true) {
        setResponseStatus(401);
        const blocked = rateLimitedResult(rateAttempt.blockedUntil);
        if (blocked) {
          setResponseStatus(429);
          return blocked;
        }
        return { ok: false, code: "invalid_credentials" };
      }

      step = "RATE_LIMIT";
      await registerAdminLoginAttempt(data.email, clientIp, "success");

      step = "SSR_SESSION";
      const { createSupabaseServerClient } = await import("./server");
      const cookieClient = createSupabaseServerClient();
      const { error: setSessionError } = await cookieClient.auth.setSession({
        access_token: signInData.session.access_token,
        refresh_token: signInData.session.refresh_token,
      });

      if (setSessionError) {
        return unavailable();
      }

      return { ok: true };
    } catch (error: unknown) {
      if (step === "SIGNIN") {
        logSignInError(error);
      }
      logSignInException(step);
      return unavailable();
    }
  });

export const signOutPortfolioAdmin = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ ok: true } | { ok: false; code: "unavailable" }> => {
    const { setResponseStatus } = await import("@tanstack/react-start/server");

    try {
      const { createSupabaseServerClient } = await import("./server");
      const supabase = createSupabaseServerClient();
      const { error: signOutError } = await supabase.auth.signOut({
        scope: "local",
      });

      if (signOutError) {
        setResponseStatus(503);
        return { ok: false, code: "unavailable" };
      }

      return { ok: true };
    } catch {
      setResponseStatus(503);
      return { ok: false, code: "unavailable" };
    }
  },
);

export const checkPortfolioAdminSession = createServerFn({
  method: "GET",
}).handler(async () => {
  const { setResponseStatus } = await import("@tanstack/react-start/server");
  const { AdminAuthError, requirePortfolioAdmin } = await import("./admin-auth");

  const unavailable = () => {
    setResponseStatus(503);
    return {
      authenticated: null,
      isAdmin: null,
      error: "verification_failed",
    } as const;
  };

  try {
    await requirePortfolioAdmin();
    return { authenticated: true, isAdmin: true } as const;
  } catch (error) {
    if (error instanceof AdminAuthError) {
      const statusByCode = {
        unauthenticated: 401,
        not_admin: 403,
        verification_failed: 503,
      };

      setResponseStatus(statusByCode[error.code]);

      if (error.code === "unauthenticated") {
        return {
          authenticated: false,
          isAdmin: false,
          error: error.code,
        } as const;
      }

      if (error.code === "not_admin") {
        return {
          authenticated: true,
          isAdmin: false,
          error: error.code,
        } as const;
      }

      return {
        authenticated: null,
        isAdmin: null,
        error: error.code,
      } as const;
    }

    return unavailable();
  }
});
