import { isAuthSessionMissingError } from "@supabase/auth-js";

import { createSupabaseServerClient } from "./server";

export type AdminAuthErrorCode =
  | "unauthenticated"
  | "not_admin"
  | "verification_failed";

const errorMessages: Record<AdminAuthErrorCode, string> = {
  unauthenticated: "Authentication is required.",
  not_admin: "Administrator access is required.",
  verification_failed: "Administrator authorization could not be verified.",
};

export class AdminAuthError extends Error {
  constructor(readonly code: AdminAuthErrorCode) {
    super(errorMessages[code]);
    this.name = "AdminAuthError";
  }
}

export async function requirePortfolioAdmin() {
  const supabase = createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();

  if (error) {
    if (isAuthSessionMissingError(error)) {
      throw new AdminAuthError("unauthenticated");
    }

    throw new AdminAuthError("verification_failed");
  }

  if (!data.user) {
    throw new AdminAuthError("unauthenticated");
  }

  const { data: isAdmin, error: adminCheckError } = await supabase.rpc(
    "sawad_is_portfolio_admin",
  );

  if (adminCheckError) {
    throw new AdminAuthError("verification_failed");
  }

  if (isAdmin !== true) {
    throw new AdminAuthError("not_admin");
  }

  return data.user;
}
