import { createFileRoute, notFound } from "@tanstack/react-router";
import { ProjectPage, type ProjectPageData } from "@/components/portfolio/pages";
import { adaptPublishedProject } from "@/lib/supabase/public-project-adapter";
import {
  getPublishedProjectBySlug,
  listPublishedProjects,
} from "@/lib/supabase/public-project-functions";
import { portfolioHead, projects, type PortfolioProject } from "@/lib/portfolio";

type ProjectDetailLoaderData = ProjectPageData | { status: "not-found" };

type PublishedProjectNavigation = {
  publishedProjects: PortfolioProject[];
  navigationUnavailable: boolean;
  rejectedNavigationProjectCount: number;
};

async function loadPublishedProjectNavigation(): Promise<PublishedProjectNavigation> {
  try {
    const result = await listPublishedProjects();
    if (!result.ok) {
      return {
        publishedProjects: [],
        navigationUnavailable: true,
        rejectedNavigationProjectCount: 0,
      };
    }

    const publishedProjects: PortfolioProject[] = [];
    let rejectedNavigationProjectCount = 0;
    for (const publishedProject of result.projects) {
      const adaptedProject = adaptPublishedProject(publishedProject);
      if (!adaptedProject) {
        rejectedNavigationProjectCount += 1;
        continue;
      }
      publishedProjects.push(adaptedProject);
    }

    return {
      publishedProjects,
      navigationUnavailable: false,
      rejectedNavigationProjectCount,
    };
  } catch {
    return {
      publishedProjects: [],
      navigationUnavailable: true,
      rejectedNavigationProjectCount: 0,
    };
  }
}

export const Route = createFileRoute("/projets_/$slug")({
  loader: async ({ params }): Promise<ProjectDetailLoaderData> => {
    const staticProject = projects.find((project) => project.slug === params.slug);

    let result: Awaited<ReturnType<typeof getPublishedProjectBySlug>>;
    try {
      result = await getPublishedProjectBySlug({ data: { slug: params.slug } });
    } catch {
      return staticProject
        ? { status: "ready", project: staticProject, ...await loadPublishedProjectNavigation() }
        : { status: "unavailable" };
    }

    if (!result.ok) {
      if (result.code === "not_found") return { status: "not-found" };
      if (result.code === "unavailable" && staticProject) {
        return {
          status: "ready",
          project: staticProject,
          ...await loadPublishedProjectNavigation(),
        };
      }
      return result.code === "unavailable" ? { status: "unavailable" } : { status: "not-found" };
    }

    const project = adaptPublishedProject(result.project);
    if (!project) {
      return { status: "rejected" };
    }

    const navigation = await loadPublishedProjectNavigation();
    if (!navigation.publishedProjects.some((item) => item.slug === project.slug)) {
      navigation.publishedProjects.push(project);
    }

    return { status: "ready", project, ...navigation };
  },
  head: ({ loaderData }) => {
    const project = loaderData?.status === "ready" ? loaderData.project : undefined;
    return portfolioHead(
      project?.name ?? "Projet indisponible",
      project?.details.summary.fr ?? "Ce projet n’est pas disponible.",
    );
  },
  component: ProjectRoute,
});

function ProjectRoute() {
  const result = Route.useLoaderData();
  if (result.status === "not-found") {
    throw notFound();
  }
  return <ProjectPage result={result} />;
}
