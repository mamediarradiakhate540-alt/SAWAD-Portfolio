const configuredAdminPath = import.meta.env["VITE_ADMIN_PATH"] ?? "espace-prive-sawad";
const reservedPaths = new Set([
  "admin",
  "a-propos",
  "competences",
  "contact",
  "parcours",
  "projets",
]);

if (
  !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(configuredAdminPath) ||
  reservedPaths.has(configuredAdminPath)
) {
  throw new Error(
    "VITE_ADMIN_PATH must be a non-reserved lowercase URL segment containing only letters, numbers, and hyphens.",
  );
}

export const ADMIN_PATH = configuredAdminPath;
export const ADMIN_BASE_PATH = `/${ADMIN_PATH}`;

export function isConfiguredAdminPath(value: unknown): boolean {
  return value === ADMIN_PATH;
}
