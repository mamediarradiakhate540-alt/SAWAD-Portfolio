import { createFileRoute } from "@tanstack/react-router";
import { ProjectsPage, type PublishedPortfolioProjectsResult } from "@/components/portfolio/pages";
import { portfolioHead } from "@/lib/portfolio";
import { adaptPublishedProjectList } from "@/lib/supabase/public-project-adapter";
import { listPublishedProjects } from "@/lib/supabase/public-project-functions";

export const Route = createFileRoute("/projets")({
  loader: async (): Promise<PublishedPortfolioProjectsResult> => {
    try {
      const result = await listPublishedProjects();
      if (!result.ok) {
        return result;
      }

      return { ok: true as const, ...adaptPublishedProjectList(result.projects) };
    } catch {
      return { ok: false as const, code: "unavailable" as const };
    }
  },
  head: () =>
    portfolioHead(
      "Projets",
      "Découvrez les projets UI/UX, d’identité visuelle, d’audiovisuel et de communication digitale de Mame Diarra DIAKHATÉ, ainsi que ses exercices de reproduction.",
    ),
  component: ProjectsRoute,
});

function ProjectsRoute() {
  const publishedProjectsResult = Route.useLoaderData();
  return <ProjectsPage publishedProjectsResult={publishedProjectsResult} />;
}
