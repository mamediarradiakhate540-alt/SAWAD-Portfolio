import { useState } from "react";
import type { ReactNode } from "react";
import {
  createFileRoute,
  Link,
  notFound,
  redirect,
  useNavigate,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { Outlet } from "@tanstack/react-router";
import {
  BarChart3,
  ContactRound,
  Award,
  BadgeCheck,
  BookOpen,
  FolderKanban,
  GraduationCap,
  House,
  ExternalLink,
  Image,
  LayoutDashboard,
  Languages,
  Mail,
  Settings,
  ShieldCheck,
  Sparkles,
  UserRound,
  Wrench,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { AdminLanguageProvider, useAdminLanguage } from "@/components/admin/admin-language";
import { ADMIN_PATH, isConfiguredAdminPath } from "@/lib/admin-path";
import { checkPortfolioAdminSession, signOutPortfolioAdmin } from "@/lib/supabase/auth-functions";

export const Route = createFileRoute("/$adminPath")({
  head: () => ({
    meta: [{ title: "Administration SAWĀD" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  beforeLoad: async ({ params }) => {
    if (!isConfiguredAdminPath(params.adminPath)) {
      throw notFound();
    }

    const session = await checkPortfolioAdminSession();

    if (session.isAdmin) {
      return;
    }

    if (session.error === "unauthenticated") {
      throw redirect({
        to: "/$adminPath/login",
        params: { adminPath: ADMIN_PATH },
        replace: true,
      });
    }

    if (session.error === "not_admin") {
      throw new Response("Forbidden", { status: 403 });
    }

    throw new Response("Service unavailable", { status: 503 });
  },
  component: AdminLayout,
  errorComponent: AdminAccessError,
});

function AdminLayout() {
  return (
    <AdminLanguageProvider>
      <AdminLayoutContent />
    </AdminLanguageProvider>
  );
}

function AdminLayoutContent() {
  const { language, setLanguage, t } = useAdminLanguage();

  return (
    <div className="admin-shell min-h-svh bg-[#FFFFFF] text-[#000000]" data-admin-shell>
      <header className="border-b border-[#E8E8E8] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-4 py-5 sm:px-8">
          <div className="flex items-baseline gap-3">
            <span className="font-display text-lg font-semibold tracking-[0.16em]">SAWĀD</span>
            <span className="hidden text-xs uppercase tracking-[0.14em] text-[#6B6B6B] sm:inline">
              {t("Administration")}
            </span>
          </div>
          <div className="flex items-center gap-3 sm:gap-5">
            <div className="hidden items-center gap-2 text-sm sm:flex">
              <ShieldCheck aria-hidden="true" className="size-4 text-[#E8E8E8]" />
              <span>{t("Administratrice")}</span>
            </div>
            <div
              aria-label={t("Langue de l’administration")}
              className="flex items-center gap-1 border border-[#E8E8E8] p-1"
            >
              <Languages aria-hidden="true" className="mx-1 size-4" />
              <Button
                aria-pressed={language === "fr"}
                className="px-2 py-1 text-xs"
                onClick={() => setLanguage("fr")}
                type="button"
                variant="plain"
              >
                FR
              </Button>
              <span aria-hidden="true">/</span>
              <Button
                aria-pressed={language === "en"}
                className="px-2 py-1 text-xs"
                onClick={() => setLanguage("en")}
                type="button"
                variant="plain"
              >
                EN
              </Button>
            </div>
            <Button
              asChild
              className="border border-[#000000] bg-[#FFFFFF] px-3 py-2 text-[#000000] hover:bg-[#F7F7F7]"
              variant="plain"
            >
              <Link aria-label={t("Voir le portfolio public")} to="/">
                <ExternalLink aria-hidden="true" />
                <span className="hidden sm:inline">{t("Site public")}</span>
              </Link>
            </Button>
            <LogoutButton />
          </div>
        </div>
      </header>
      <div className="mx-auto min-h-[calc(100svh-73px)] max-w-[1600px] lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="border-b border-[#E8E8E8] bg-[#FFFFFF] p-3 sm:p-5 lg:sticky lg:top-6 lg:max-h-[calc(100svh-3rem)] lg:overflow-x-hidden lg:overflow-y-auto lg:border-b-0 lg:border-r">
          <nav
            aria-label={t("Navigation de l’administration")}
            className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-x-visible"
          >
            <Link
              className="flex shrink-0 items-center gap-3 border border-transparent px-4 py-3 text-sm text-[#6B6B6B] transition-colors hover:border-[#E8E8E8] hover:bg-[#F7F7F7] hover:text-[#000000]"
              params={{ adminPath: ADMIN_PATH }}
              search={{}}
              to="/$adminPath"
            >
              <LayoutDashboard aria-hidden="true" className="size-4" />
              {t("Tableau de bord")}
            </Link>
            <Link
              className="flex shrink-0 items-center gap-3 border border-transparent px-4 py-3 text-sm text-[#6B6B6B] transition-colors hover:border-[#E8E8E8] hover:bg-[#F7F7F7] hover:text-[#000000]"
              params={{ adminPath: ADMIN_PATH }}
              search={{ section: "analytics" }}
              to="/$adminPath"
            >
              <BarChart3 aria-hidden="true" className="size-4" />
              {t("Statistiques")}
            </Link>
            <AdminNavigationLink
              section="home"
              icon={<House aria-hidden="true" className="size-4" />}
            >
              {t("Accueil")}
            </AdminNavigationLink>
            <AdminNavigationLink
              section="about"
              icon={<UserRound aria-hidden="true" className="size-4" />}
            >
              {t("À propos")}
            </AdminNavigationLink>
            <AdminNavigationLink
              section="skills"
              icon={<Sparkles aria-hidden="true" className="size-4" />}
            >
              {t("Compétences")}
            </AdminNavigationLink>
            <AdminNavigationLink
              section="background"
              icon={<GraduationCap aria-hidden="true" className="size-4" />}
            >
              {t("Formation")}
            </AdminNavigationLink>
            <AdminNavigationLink
              section="learning"
              icon={<BookOpen aria-hidden="true" className="size-4" />}
            >
              {t("Cours et ressources")}
            </AdminNavigationLink>
            <AdminNavigationLink
              section="certifications"
              icon={<Award aria-hidden="true" className="size-4" />}
            >
              {t("Certifications")}
            </AdminNavigationLink>
            <Link
              className="flex shrink-0 items-center gap-3 border border-transparent px-4 py-3 text-sm text-[#6B6B6B] transition-colors hover:border-[#E8E8E8] hover:bg-[#F7F7F7] hover:text-[#000000]"
              params={{ adminPath: ADMIN_PATH }}
              search={{ section: "messages" }}
              to="/$adminPath"
            >
              <Mail aria-hidden="true" className="size-4" />
              {t("Messagerie")}
            </Link>
            <Link
              className="flex shrink-0 items-center gap-3 border border-transparent px-4 py-3 text-sm text-[#6B6B6B] transition-colors hover:border-[#E8E8E8] hover:bg-[#F7F7F7] hover:text-[#000000]"
              params={{ adminPath: ADMIN_PATH }}
              search={{ section: "projects" }}
              to="/$adminPath"
            >
              <FolderKanban aria-hidden="true" className="size-4" />
              {t("Projets")}
            </Link>
            <Link
              className="flex shrink-0 items-center gap-3 border border-transparent px-4 py-3 text-sm text-[#6B6B6B] transition-colors hover:border-[#E8E8E8] hover:bg-[#F7F7F7] hover:text-[#000000]"
              params={{ adminPath: ADMIN_PATH }}
              search={{ section: "media" }}
              to="/$adminPath"
            >
              <Image aria-hidden="true" className="size-4" />
              {t("Médias")}
            </Link>
            <Link
              className="flex shrink-0 items-center gap-3 border border-transparent px-4 py-3 text-sm text-[#6B6B6B] transition-colors hover:border-[#E8E8E8] hover:bg-[#F7F7F7] hover:text-[#000000]"
              params={{ adminPath: ADMIN_PATH }}
              search={{ section: "profile" }}
              to="/$adminPath"
            >
              <UserRound aria-hidden="true" className="size-4" />
              {t("Mon profil")}
            </Link>
            <Link
              className="flex shrink-0 items-center gap-3 border border-transparent px-4 py-3 text-sm text-[#6B6B6B] transition-colors hover:border-[#E8E8E8] hover:bg-[#F7F7F7] hover:text-[#000000]"
              params={{ adminPath: ADMIN_PATH }}
              search={{ section: "badge" }}
              to="/$adminPath"
            >
              <BadgeCheck aria-hidden="true" className="size-4" />
              {t("Badge professionnel")}
            </Link>
            <Link
              className="flex shrink-0 items-center gap-3 border border-transparent px-4 py-3 text-sm text-[#6B6B6B] transition-colors hover:border-[#E8E8E8] hover:bg-[#F7F7F7] hover:text-[#000000]"
              params={{ adminPath: ADMIN_PATH }}
              search={{ section: "maintenance" }}
              to="/$adminPath"
            >
              <Wrench aria-hidden="true" className="size-4" />
              {t("Maintenance")}
            </Link>
            <AdminNavigationLink
              section="contact"
              icon={<ContactRound aria-hidden="true" className="size-4" />}
            >
              {t("Contact et réseaux")}
            </AdminNavigationLink>
            <AdminNavigationLink
              section="settings"
              icon={<Settings aria-hidden="true" className="size-4" />}
            >
              {t("Paramètres du site")}
            </AdminNavigationLink>
          </nav>
          <footer className="mt-8 hidden border-t border-[#6B6B6B] pt-5 text-xs leading-5 text-[#6B6B6B] lg:block">
            {t("Espace protégé — les accès sont vérifiés côté serveur.")}
          </footer>
        </aside>
        <main className="min-w-0 px-4 py-8 sm:px-8 sm:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function AdminNavigationLink({
  section,
  icon,
  children,
}: {
  section:
    | "home"
    | "about"
    | "skills"
    | "background"
    | "contact"
    | "settings"
    | "learning"
    | "certifications";
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <Link
      className="flex shrink-0 items-center gap-3 border border-transparent px-4 py-3 text-sm text-[#6B6B6B] transition-colors hover:border-[#E8E8E8] hover:bg-[#F7F7F7] hover:text-[#000000]"
      params={{ adminPath: ADMIN_PATH }}
      search={{ section }}
      to="/$adminPath"
    >
      {icon}
      {children}
    </Link>
  );
}

function LogoutButton() {
  const { t } = useAdminLanguage();
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);
  const navigate = useNavigate();

  async function handleSignOut() {
    setPending(true);
    setError(false);

    try {
      const result = await signOutPortfolioAdmin();
      if (!result.ok) {
        setError(true);
        return;
      }

      await navigate({
        to: "/$adminPath/login",
        params: { adminPath: ADMIN_PATH },
        replace: true,
      });
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      {error && (
        <p className="text-sm text-[#E8E8E8]" role="alert">
          {t("Déconnexion impossible pour le moment.")}
        </p>
      )}
      <Button
        className="border border-[#6B6B6B] px-3 py-2 text-[#FFFFFF] hover:bg-[#172A46] disabled:opacity-60"
        disabled={pending}
        onClick={handleSignOut}
        type="button"
        variant="plain"
      >
        {pending ? t("Déconnexion…") : t("Déconnexion")}
      </Button>
    </div>
  );
}

function AdminAccessError(props: ErrorComponentProps) {
  return (
    <AdminLanguageProvider>
      <AdminAccessErrorContent {...props} />
    </AdminLanguageProvider>
  );
}

function AdminAccessErrorContent({ error }: ErrorComponentProps) {
  const { t } = useAdminLanguage();
  const status =
    error instanceof Response
      ? error.status
      : typeof error === "object" &&
          error !== null &&
          "status" in error &&
          typeof error.status === "number"
        ? error.status
        : 503;
  const message =
    status === 403
      ? "Cette session n’est pas autorisée à accéder à cet espace."
      : "La vérification de l’accès est momentanément indisponible.";

  return (
    <main className="flex min-h-svh items-center justify-center bg-[#000000] px-4 text-[#FFFFFF]">
      <section className="w-full max-w-lg border border-[#6B6B6B] p-6 sm:p-10">
        <p className="text-xs uppercase tracking-[0.16em] text-[#E8E8E8]">
          SAWĀD · {t("Administration")}
        </p>
        <h1 className="mt-5 text-2xl font-semibold">{t("Accès indisponible")}</h1>
        <p className="mt-3 text-sm leading-6 text-[#E8E8E8]" role="alert">
          {t(message)}
        </p>
      </section>
    </main>
  );
}
