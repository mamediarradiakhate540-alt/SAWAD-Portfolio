import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useAdminLanguage } from "@/components/admin/admin-language";
import {
  getAdminPortfolioSiteControls,
  saveAdminPortfolioSiteControls,
  type PortfolioSiteControls,
} from "@/lib/supabase/portfolio-site-controls";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; controls: PortfolioSiteControls; notice: string };

export function PortfolioSiteControlsManagement() {
  const { t } = useAdminLanguage();
  const [state, setState] = useState<State>({ status: "loading" });
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    void getAdminPortfolioSiteControls()
      .then((result) => {
        if (!active) return;
        setState(
          result.ok
            ? { status: "ready", controls: result.controls, notice: "" }
            : { status: "error", message: result.message },
        );
      })
      .catch(() => {
        if (active) {
          setState({
            status: "error",
            message: "Les réglages du site n’ont pas pu être chargés.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  async function save(controls: PortfolioSiteControls) {
    setSaving(true);
    setState((current) => (current.status === "ready" ? { ...current, notice: "" } : current));
    try {
      const result = await saveAdminPortfolioSiteControls({ data: controls });
      if (!result.ok) {
        setState({ status: "error", message: result.message });
        return;
      }
      const reloaded = await getAdminPortfolioSiteControls();
      if (!reloaded.ok) {
        setState({ status: "error", message: reloaded.message });
        return;
      }
      setState({
        status: "ready",
        controls: reloaded.controls,
        notice: "Les réglages ont été rechargés depuis Supabase.",
      });
    } catch {
      setState({
        status: "error",
        message: "Supabase n’a pas confirmé l’enregistrement des réglages.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section>
      <p className="text-xs uppercase tracking-[0.16em] text-[#6B6B6B]">
        {t("Disponibilité publique")}
      </p>
      <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">{t("Maintenance")}</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[#E8E8E8]">
        {t(
          "Le mode maintenance bloque les pages visiteurs et conserve l’accès à l’espace Administration.",
        )}
      </p>

      {state.status === "loading" && (
        <p className="mt-6 border border-[#6B6B6B] p-5 text-sm" role="status">
          {t("Chargement des réglages…")}
        </p>
      )}
      {state.status === "error" && (
        <div className="mt-6 border border-[#6B6B6B] p-5" role="alert">
          <p>{t(state.message)}</p>
          <Button
            className="mt-4 border border-[#6B6B6B] text-[#FFFFFF] hover:bg-[#172A46]"
            onClick={() => setReloadKey((key) => key + 1)}
            type="button"
            variant="plain"
          >
            {t("Réessayer")}
          </Button>
        </div>
      )}
      {state.status === "ready" && (
        <div className="mt-6 grid gap-6">
          <section className="border border-[#E8E8E8] bg-[#FFFFFF] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-medium">{t("État actuel")}</h2>
                <p className="mt-2 text-sm text-[#6B6B6B]">
                  {state.controls.maintenance_enabled
                    ? t("Maintenance activée : les visiteurs voient l’écran dédié.")
                    : t("Le portfolio public est normalement accessible.")}
                </p>
              </div>
              <span
                className={`border px-3 py-1.5 text-xs font-medium ${
                  state.controls.maintenance_enabled
                    ? "border-[#000000] bg-[#000000] text-[#FFFFFF]"
                    : "border-[#E8E8E8] bg-[#FFFFFF] text-[#000000]"
                }`}
              >
                {t(state.controls.maintenance_enabled ? "ACTIVÉ" : "DÉSACTIVÉ")}
              </span>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <Button
                className={
                  state.controls.maintenance_enabled
                    ? "border border-[#000000] bg-[#FFFFFF] text-[#000000]"
                    : "border border-[#000000] bg-[#000000] text-[#FFFFFF]"
                }
                disabled={saving}
                onClick={() => {
                  const nextEnabled = !state.controls.maintenance_enabled;
                  const confirmed = window.confirm(
                    nextEnabled
                      ? t(
                          "Activer le mode maintenance ? Les visiteurs verront l’écran de maintenance.",
                        )
                      : t(
                          "Désactiver le mode maintenance ? Le portfolio redeviendra accessible aux visiteurs.",
                        ),
                  );
                  if (!confirmed) return;
                  void save({
                    ...state.controls,
                    maintenance_enabled: nextEnabled,
                  });
                }}
                type="button"
                variant="plain"
              >
                {saving
                  ? t("Enregistrement…")
                  : state.controls.maintenance_enabled
                    ? t("Désactiver la maintenance")
                    : t("Activer la maintenance")}
              </Button>
            </div>
          </section>
          {state.notice && (
            <p className="border border-[#6B6B6B] p-4 text-sm" role="status">
              {state.notice}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
