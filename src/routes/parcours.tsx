import { createFileRoute } from "@tanstack/react-router";
import { BackgroundPage } from "@/components/portfolio/pages";
import { portfolioHead } from "@/lib/portfolio";
import { getPublishedPortfolioResources } from "@/lib/supabase/portfolio-admin-resources";

export const Route = createFileRoute("/parcours")({
  head: () =>
    portfolioHead(
      "Formation",
      "Formation en Référent Digital à Orange Digital Center. Études en Ingénierie Multimédia à l’Université Cheikh Anta Diop de Dakar (ISFAD-UCAD).",
    ),
  loader: () => getPublishedPortfolioResources(),
  component: BackgroundRoute,
});

function BackgroundRoute() {
  const resourcesResult = Route.useLoaderData();
  return <BackgroundPage resourcesResult={resourcesResult} />;
}
