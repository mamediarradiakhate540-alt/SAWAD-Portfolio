import { createFileRoute } from '@tanstack/react-router';
import { HomePage, type PublishedPortfolioProjectsResult } from '@/components/portfolio/pages';
import { portfolioHead } from '@/lib/portfolio';
import { adaptPublishedProjectList } from '@/lib/supabase/public-project-adapter';
import { listPublishedProjects } from '@/lib/supabase/public-project-functions';

export const Route = createFileRoute('/')({
  loader: async (): Promise<PublishedPortfolioProjectsResult> => {
    try {
      const result = await listPublishedProjects();
      if (!result.ok) return result;
      return { ok: true, ...adaptPublishedProjectList(result.projects) };
    } catch {
      return { ok: false, code: 'unavailable' };
    }
  },
  head: () => portfolioHead('Mame Diarra DIAKHATÉ', 'Portfolio de Mame Diarra DIAKHATÉ, référente digitale : communication digitale, gestion de projet, outils collaboratifs, design, UI/UX et audiovisuel. SAWĀD est son univers créatif.'),
  component: HomeRoute,
});

function HomeRoute() {
  return <HomePage publishedProjectsResult={Route.useLoaderData()} />;
}
