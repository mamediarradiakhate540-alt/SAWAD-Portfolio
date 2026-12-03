import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff } from "lucide-react";

import { AdminLanguageProvider, useAdminLanguage } from "@/components/admin/admin-language";
import { Button } from "@/components/ui/button";
import { checkPortfolioAdminSession, signInPortfolioAdmin } from "@/lib/supabase/auth-functions";

export const Route = createFileRoute("/admin_/login")({
  head: () => ({
    meta: [
      { title: "Connexion administrateur | SAWĀD" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminLoginPage,
});

function AdminLoginPage() {
  return (
    <AdminLanguageProvider>
      <AdminLoginPageContent />
    </AdminLanguageProvider>
  );
}

function AdminLoginPageContent() {
  const { language, setLanguage, t } = useAdminLanguage();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function redirectExistingAdmin() {
      try {
        const session = await checkPortfolioAdminSession();
        if (!active) return;

        if (session.isAdmin) {
          await navigate({ to: "/admin", replace: true });
        } else if (session.error === "not_admin") {
          setMessage("Cette session n’est pas autorisée à accéder à cet espace.");
        } else if (session.error === "verification_failed") {
          setMessage("La vérification de l’accès est momentanément indisponible.");
        }
      } catch {
        if (active) {
          setMessage("La vérification de l’accès est momentanément indisponible.");
        }
      }
    }

    void redirectExistingAdmin();

    return () => {
      active = false;
    };
  }, [navigate]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");

    try {
      const result = await signInPortfolioAdmin({
        data: { email, password },
      });

      if (!result.ok) {
        setMessage(
          result.code === "invalid_credentials"
            ? "Adresse e-mail ou mot de passe incorrect."
            : "La connexion est momentanément indisponible. Réessayez.",
        );
        return;
      }

      setPassword("");
      await navigate({ to: "/admin", replace: true });
    } catch {
      setMessage(
        "Adresse e-mail ou mot de passe incorrect, ou service momentanément indisponible.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main
      className="admin-shell flex min-h-svh items-center justify-center bg-[#FFFFFF] px-4 py-10 text-[#000000]"
      data-admin-shell
    >
      <section className="w-full max-w-md border border-[#E8E8E8] bg-[#FFFFFF] p-6 sm:p-10">
        <div aria-label={t("Langue de l’administration")} className="mb-5 flex justify-end gap-1">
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
        <Link
          aria-label={t("Retour au portfolio SAWĀD")}
          className="inline-block font-display text-lg font-semibold tracking-[0.18em] text-[#000000]"
          to="/"
        >
          SAWĀD
        </Link>
        <p className="mt-8 text-xs uppercase tracking-[0.16em] text-[#E8E8E8]">
          {t("Espace administrateur")}
        </p>
        <h1 className="mt-3 text-3xl font-semibold">{t("Connexion")}</h1>
        <p className="mt-3 text-sm leading-6 text-[#E8E8E8]">
          {t("Accès réservé à l’administratrice du portfolio.")}
        </p>

        <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
          <div>
            <label className="text-sm font-medium" htmlFor="admin-email">
              {t("Adresse e-mail")}
            </label>
            <input
              autoComplete="username"
              autoCapitalize="none"
              className="mt-2 min-h-12 w-full border border-[#6B6B6B] bg-[#000000] px-4 text-[#FFFFFF] placeholder:text-[#6B6B6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#172A46]"
              id="admin-email"
              maxLength={320}
              onChange={(event) => setEmail(event.currentTarget.value)}
              required
              type="email"
              value={email}
            />
          </div>

          <div>
            <label className="text-sm font-medium" htmlFor="admin-password">
              {t("Mot de passe")}
            </label>
            <div className="relative mt-2">
              <input
                autoComplete="current-password"
                className="min-h-12 w-full border border-[#6B6B6B] bg-[#000000] px-4 pr-14 text-[#FFFFFF] placeholder:text-[#6B6B6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#172A46]"
                id="admin-password"
                maxLength={1024}
                onChange={(event) => setPassword(event.currentTarget.value)}
                required
                type={showPassword ? "text" : "password"}
                value={password}
              />
              <Button
                aria-label={t(
                  showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe",
                )}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-1 text-[#E8E8E8] hover:text-[#FFFFFF]"
                onClick={() => setShowPassword((visible) => !visible)}
                size="icon"
                type="button"
                variant="plain"
              >
                {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </Button>
            </div>
          </div>

          {message && (
            <p
              className="border-l-2 border-[#172A46] pl-3 text-sm leading-6 text-[#E8E8E8]"
              role="alert"
            >
              {t(message)}
            </p>
          )}

          <Button
            className="min-h-12 w-full bg-[#FFFFFF] text-[#000000] hover:bg-[#E8E8E8]"
            disabled={pending}
            type="submit"
            variant="editorial"
          >
            {t(pending ? "Connexion en cours…" : "Se connecter")}
          </Button>
        </form>

        <Link
          className="mt-7 inline-block text-sm text-[#E8E8E8] underline underline-offset-4 hover:text-[#FFFFFF]"
          to="/"
        >
          {t("Retour au portfolio")}
        </Link>
      </section>
    </main>
  );
}
