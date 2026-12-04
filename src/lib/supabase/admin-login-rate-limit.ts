import { createClient } from "@supabase/supabase-js";

type LoginAttemptOperation = "begin" | "success";
type LoginAttemptResult = {
  allowed: boolean;
  blockedUntil: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function fingerprint(
  secret: string,
  scope: "account" | "client",
  value: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${scope}:${value}`),
  );
  return toHex(new Uint8Array(signature));
}

export async function registerAdminLoginAttempt(
  email: string,
  clientIp: string,
  operation: LoginAttemptOperation,
): Promise<LoginAttemptResult> {
  const url = import.meta.env["VITE_SUPABASE_URL"];
  const serviceRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  const fingerprintSecret = process.env["ADMIN_RATE_LIMIT_HMAC_SECRET"];

  if (!url || !serviceRoleKey || !fingerprintSecret) {
    throw new Error("Admin login rate-limit server configuration is incomplete.");
  }

  const [accountFingerprint, clientFingerprint] = await Promise.all([
    fingerprint(fingerprintSecret, "account", email.trim().toLowerCase()),
    fingerprint(fingerprintSecret, "client", clientIp),
  ]);
  const supabase = createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
  const { data, error } = await supabase.rpc("sawad_admin_login_rate_limit_v1", {
    p_account_fingerprint: accountFingerprint,
    p_client_fingerprint: clientFingerprint,
    p_operation: operation,
  });

  if (error || !Array.isArray(data) || data.length !== 1 || !isRecord(data[0])) {
    throw new Error("Admin login rate-limit storage is unavailable.");
  }

  const result = data[0];
  if (
    typeof result["allowed"] !== "boolean" ||
    (result["blocked_until"] !== null && typeof result["blocked_until"] !== "string")
  ) {
    throw new Error("Admin login rate-limit storage returned an invalid response.");
  }

  return {
    allowed: result["allowed"],
    blockedUntil: result["blocked_until"],
  };
}
