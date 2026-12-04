import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { PortfolioShell } from "@/components/portfolio/shell";
import { ADMIN_BASE_PATH } from "@/lib/admin-path";
import { defaultPortfolioCmsDocument } from "@/lib/portfolio-cms-defaults";
import { getPublishedPortfolioContent } from "@/lib/supabase/portfolio-content-functions";
import { getPublicPortfolioSiteControls } from "@/lib/supabase/portfolio-site-controls";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: async ({ location }) => {
    if (
      location.pathname === ADMIN_BASE_PATH ||
      location.pathname.startsWith(`${ADMIN_BASE_PATH}/`)
    ) {
      return { cmsContent: null, siteControls: null };
    }

    try {
      const [contentResult, controlsResult] = await Promise.all([
        getPublishedPortfolioContent(),
        getPublicPortfolioSiteControls(),
      ]);
      return {
        cmsContent: contentResult.ok ? contentResult.content : null,
        cvDownloadUrl: contentResult.ok ? contentResult.cvDownloadUrl : null,
        siteControls: controlsResult.ok ? controlsResult.controls : null,
      };
    } catch {
      return { cmsContent: null, cvDownloadUrl: null, siteControls: null };
    }
  },
  head: ({ loaderData }) => {
    const site = loaderData?.cmsContent?.site ?? defaultPortfolioCmsDocument.site;
    return {
      // Replace these placeholders with the app's name and description when first building the app.
      // Each content route, / included, must still set its own head(). Never add og:image or
      // twitter:image here: every page without its own would inherit the root's preview image.
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { title: site.seo.title.fr },
        { name: "description", content: site.seo.description.fr },
        { name: "author", content: site.seo.author },
        { property: "og:title", content: site.seo.title.fr },
        { property: "og:description", content: site.seo.description.fr },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      links: [
        {
          rel: "stylesheet",
          href: appCss,
        },
        { rel: "icon", href: site.media.favicon, type: "image/png" },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Montserrat:wght@400;500;600;700;800&display=swap",
        },
      ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{const theme=localStorage.getItem("sawad-theme");document.documentElement.dataset.theme=theme==="light"?"light":"dark"}catch{document.documentElement.dataset.theme="dark"}`,
          }}
        />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { cmsContent, cvDownloadUrl, siteControls } = Route.useLoaderData();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      {isAdminRoute ? (
        <Outlet />
      ) : siteControls?.maintenance_enabled ? (
        <MaintenanceScreen />
      ) : (
        <PortfolioShell
          cmsContent={cmsContent}
          cvDownloadUrl={cvDownloadUrl ?? null}
          siteControls={siteControls}
        >
          <Outlet />
        </PortfolioShell>
      )}
    </QueryClientProvider>
  );
}

function MaintenanceScreen() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-[#000000] px-5 py-16 text-[#FFFFFF]">
      <section className="w-full max-w-2xl border border-[#6B6B6B] p-8 text-center sm:p-14">
        <p className="font-display text-sm font-semibold tracking-[0.24em]">SAWĀD</p>
        <p className="mt-10 text-xs uppercase tracking-[0.18em] text-[#E8E8E8]">Maintenance</p>
        <h1 className="mt-4 text-3xl font-semibold sm:text-5xl">Le portfolio revient bientôt.</h1>
        <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-[#E8E8E8]">
          Le site est momentanément en maintenance afin de préparer une expérience renouvelée. Merci
          de revenir un peu plus tard.
        </p>
        <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-[#6B6B6B]">
          This portfolio is temporarily under maintenance. Please check back soon.
        </p>
        <a
          className="mt-10 inline-flex border border-[#172A46] px-5 py-3 text-sm transition-colors hover:bg-[#172A46]"
          href="mailto:mamediarradiakhate540@gmail.com"
        >
          Contacter SAWĀD
        </a>
      </section>
    </main>
  );
}
