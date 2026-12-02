import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it.each(["/", "/a-propos", "/competences", "/projets", "/parcours", "/contact"])(
    "matches public page %s",
    (path) => {
      const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

      const matches = router.matchRoutes(path);

      expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
    },
  );

  it("keeps the admin login route outside the protected admin layout", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const matches = router.matchRoutes("/admin/login");

    expect(matches.at(-1)?.routeId).toBe("/admin_/login");
    expect(matches.some((match) => match.routeId === "/admin")).toBe(false);
  });

  it("matches the protected admin dashboard route", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const matches = router.matchRoutes("/admin");

    expect(matches.some((match) => match.routeId === "/admin")).toBe(true);
  });
});

describe("Project detail routing", () => {
  it.each([
    "joj-dakar-2026",
    "ina-store",
    "yaay-clip",
    "welcome-tech-deal",
    "joj-gameflow",
    "tok-tok",
    "xelcom",
    "autres-creations-graphiques",
    "reproductions-graphiques",
  ])("matches standalone detail %s", (slug) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const matches = router.matchRoutes(`/projets/${slug}`);
    expect(matches.at(-1)?.routeId).toBe("/projets_/$slug");
    expect(matches.some((match) => match.routeId === "/projets")).toBe(false);
  });
});
