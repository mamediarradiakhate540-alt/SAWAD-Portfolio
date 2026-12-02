import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { ProjectManagement } from "@/components/admin/project-management";
import { PortfolioResourceManagement } from "@/components/admin/portfolio-resource-management";
import { PortfolioSiteControlsManagement } from "@/components/admin/portfolio-site-controls-management";
import { PortfolioProfileManagement } from "@/components/admin/portfolio-profile-management";
import { PortfolioBadgeManagement } from "@/components/admin/portfolio-badge-management";
import { PortfolioMessageInbox } from "@/components/admin/portfolio-message-inbox";
import {
  PortfolioContentManagement,
  type PortfolioCmsSection,
} from "@/components/admin/portfolio-content-management";
import {
  getAdminDashboardSnapshot,
  type AdminDashboardSnapshot,
} from "@/lib/supabase/portfolio-admin-resources";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cmsSections = new Set<PortfolioCmsSection>([
  "home",
  "about",
  "skills",
  "background",
  "contact",
  "settings",
]);

export const Route = createFileRoute("/admin/")({
  validateSearch: (search: Record<string, unknown>) => {
    const projectId = search["projectId"];
    const section = search["section"];
    return {
      ...(section === "projects" ||
      section === "media" ||
      section === "learning" ||
      section === "certifications" ||
      section === "maintenance" ||
      section === "messages" ||
      section === "profile" ||
      section === "badge" ||
      isCmsSection(section)
        ? { section }
        : {}),
      ...(typeof projectId === "string" && uuidPattern.test(projectId) ? { projectId } : {}),
    };
  },
  component: AdminDashboard,
});

function AdminDashboard() {
  const { section, projectId } = Route.useSearch();
  const navigate = useNavigate({ from: "/admin" });

  function showProjects(id?: string, section: "projects" | "media" = "projects") {
    return navigate({
      to: "/admin",
      search: {
        section,
        ...(id ? { projectId: id } : {}),
      },
    });
  }

  function showCmsSection(section: PortfolioCmsSection) {
    return navigate({ to: "/admin", search: { section } });
  }

  function showFeatureSection(
    section: "learning" | "certifications" | "profile" | "badge" | "maintenance",
  ) {
    return navigate({ to: "/admin", search: { section } });
  }

  function showDashboard() {
    return navigate({
      to: "/admin",
      search: {},
    });
  }

  if (section === "projects" || section === "media") {
    return (
      <ProjectManagement
        mode={section}
        onBackToDashboard={() => void showDashboard()}
        onBackToProjects={() => void showProjects(undefined, section)}
        onOpenProject={(id) => void showProjects(id, section)}
        {...(projectId ? { projectId } : {})}
      />
    );
  }
  if (section && isCmsSection(section)) {
    return <PortfolioContentManagement section={section} />;
  }
  if (section === "learning" || section === "certifications") {
    return <PortfolioResourceManagement mode={section} />;
  }
  if (section === "profile") {
    return <PortfolioProfileManagement />;
  }
  if (section === "badge") {
    return <PortfolioBadgeManagement />;
  }
  if (section === "maintenance") {
    return <PortfolioSiteControlsManagement />;
  }
  if (section === "messages") {
    return <PortfolioMessageInbox />;
  }

  return (
    <div>
      <AdminDashboardOverview
        onOpenProjects={showProjects}
        onOpenCmsSection={showCmsSection}
        onOpenFeatureSection={showFeatureSection}
      />
    </div>
  );
}

function isCmsSection(value: unknown): value is PortfolioCmsSection {
  return typeof value === "string" && cmsSections.has(value as PortfolioCmsSection);
}

type DashboardState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; snapshot: AdminDashboardSnapshot };

function AdminDashboardOverview({
  onOpenProjects,
  onOpenCmsSection,
  onOpenFeatureSection,
}: {
  onOpenProjects: (projectId?: string) => Promise<void>;
  onOpenCmsSection: (section: PortfolioCmsSection) => Promise<void>;
  onOpenFeatureSection: (
    section: "learning" | "certifications" | "profile" | "badge" | "maintenance",
  ) => Promise<void>;
}) {
  const [state, setState] = useState<DashboardState>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });

    void getAdminDashboardSnapshot()
      .then((result) => {
        if (active) {
          setState(
            result.ok
              ? { status: "ready", snapshot: result.snapshot }
              : {
                  status: "error",
                  message: result.message,
                },
          );
        }
      })
      .catch(() => {
        if (active) {
          setState({
            status: "error",
            message: "La requête Admin a échoué avant de recevoir une réponse de Supabase.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  return (
    <section>
      <p className="text-xs uppercase tracking-[0.16em] text-[#E8E8E8]">Vue d’ensemble</p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">Tableau de bord</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#E8E8E8]">
            Statistiques et activité chargées depuis les contenus Supabase.
          </p>
        </div>
        <Button
          className="border border-[#FFFFFF] text-[#FFFFFF] hover:bg-[#172A46]"
          onClick={() => void onOpenProjects()}
          type="button"
          variant="plain"
        >
          Gérer les projets
        </Button>
      </div>

      {state.status === "loading" && (
        <p className="mt-8 border border-[#6B6B6B] p-5 text-sm" role="status">
          Chargement des indicateurs…
        </p>
      )}
      {state.status === "error" && (
        <div className="mt-8 border border-[#6B6B6B] p-5" role="alert">
          <p className="text-sm">{state.message}</p>
          <Button
            className="mt-4 border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
            onClick={() => setReloadKey((key) => key + 1)}
            type="button"
            variant="plain"
          >
            Réessayer
          </Button>
        </div>
      )}

      {state.status === "ready" && (
        <>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
              onClick={() => void onOpenCmsSection("home")}
              type="button"
              variant="plain"
            >
              Modifier l’accueil
            </Button>
            <Button
              className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
              onClick={() => void onOpenCmsSection("contact")}
              type="button"
              variant="plain"
            >
              Contact et réseaux
            </Button>
            <Button
              className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
              onClick={() => void onOpenCmsSection("settings")}
              type="button"
              variant="plain"
            >
              Paramètres du site
            </Button>
            <Button
              className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
              onClick={() => void onOpenFeatureSection("learning")}
              type="button"
              variant="plain"
            >
              Cours et ressources
            </Button>
            <Button
              className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
              onClick={() => void onOpenFeatureSection("certifications")}
              type="button"
              variant="plain"
            >
              Certifications
            </Button>
            <Button
              className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
              onClick={() => void onOpenFeatureSection("profile")}
              type="button"
              variant="plain"
            >
              Mon profil
            </Button>
            <Button
              className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
              onClick={() => void onOpenFeatureSection("badge")}
              type="button"
              variant="plain"
            >
              Badge professionnel
            </Button>
            <Button
              className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
              onClick={() => void onOpenFeatureSection("maintenance")}
              type="button"
              variant="plain"
            >
              Maintenance
            </Button>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[
              { label: "Projets", value: state.snapshot.projects.total },
              { label: "Projets publiés", value: state.snapshot.projects.published },
              { label: "Projets brouillons", value: state.snapshot.projects.drafts },
              { label: "Cours et ressources", value: state.snapshot.resources },
              { label: "Certifications", value: state.snapshot.certifications },
              { label: "Médias de projet", value: state.snapshot.media },
            ].map((stat) => (
              <article className="border border-[#6B6B6B] p-5 sm:p-6" key={stat.label}>
                <p className="text-xs uppercase tracking-wide text-[#E8E8E8]">{stat.label}</p>
                <p className="mt-4 font-display text-4xl font-semibold">{stat.value}</p>
              </article>
            ))}
          </div>

          <section className="mt-10 border border-[#6B6B6B]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#6B6B6B] p-5">
              <div>
                <h2 className="text-xl font-medium">Activité récente</h2>
                <p className="mt-1 text-sm text-[#E8E8E8]">
                  Projets et ressources classés par dernière mise à jour.
                </p>
              </div>
              <Button
                className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
                onClick={() => void onOpenProjects()}
                type="button"
                variant="plain"
              >
                Tous les projets
              </Button>
            </div>
            {state.snapshot.recent.length === 0 ? (
              <p className="p-5 text-sm text-[#E8E8E8]">
                Aucun contenu enregistré n’a été retourné par Supabase.
              </p>
            ) : (
              <ul className="divide-y divide-[#6B6B6B]">
                {state.snapshot.recent.map((item) => (
                  <li
                    className="flex flex-wrap items-center justify-between gap-4 p-5"
                    key={`${item.type}-${item.id}`}
                  >
                    <div className="min-w-0">
                      <p className="break-words font-medium">{item.title}</p>
                      <p className="mt-1 text-xs text-[#E8E8E8]">
                        {item.type === "project"
                          ? "Projet"
                          : item.type === "certification"
                            ? "Certification"
                            : item.type === "course"
                              ? "Cours"
                              : "Ressource"}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <Badge
                        className="border-[#6B6B6B] bg-transparent text-[#FFFFFF]"
                        variant="outline"
                      >
                        {item.status === "published" ? "Publié" : "Brouillon"}
                      </Badge>
                      <span className="text-xs text-[#E8E8E8]">
                        {formatDashboardDate(item.updated_at)}
                      </span>
                      {item.type === "project" && (
                        <Button
                          className="border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
                          onClick={() => void onOpenProjects(item.id)}
                          type="button"
                          variant="plain"
                        >
                          Ouvrir
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </section>
  );
}

function formatDashboardDate(value: string | null): string {
  if (!value) return "Date non renseignée";
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "Date indisponible";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(timestamp);
}
