import { createMiddleware } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import { AdminAuthError, requirePortfolioAdmin } from "./admin-auth";

const statusByCode: Record<AdminAuthError["code"], number> = {
  unauthenticated: 401,
  not_admin: 403,
  verification_failed: 503,
};

export const requireAdminMiddleware = createMiddleware({
  type: "function",
}).server(async ({ next }) => {
  const admin = await requirePortfolioAdmin().catch((error: unknown) => {
    if (error instanceof AdminAuthError) {
      setResponseStatus(statusByCode[error.code]);
      throw Object.assign(error, { statusCode: statusByCode[error.code] });
    }

    throw error;
  });

  return next({ context: { adminUserId: admin.id } });
});
