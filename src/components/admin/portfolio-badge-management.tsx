import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useAdminLanguage } from "@/components/admin/admin-language";
import {
  getAdminPortfolioSiteControls,
  saveAdminPortfolioSiteControls,
  type PortfolioSiteControls,
  type ProfessionalStatus,
} from "@/lib/supabase/portfolio-site-controls";

const statusLabels: Record<ProfessionalStatus, string> = {
  employed: "En poste",
  internship: "En stage",
  available: "Disponible",
  freelance: "Disponible en freelance",
};

type BadgeState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; controls: PortfolioSiteControls; notice: string };

export function PortfolioBadgeManagement() {
  const { t } = useAdminLanguage();
  const [state, setState] = useState<BadgeState>({ status: "loading" });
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
            message: "Le réglage du badge n’a pas pu être chargé.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  async function save(professionalStatus: ProfessionalStatus | null) {
    if (state.status !== "ready" || saving) return;
    setSaving(true);
    try {
      const result = await saveAdminPortfolioSiteControls({
        data: {
          maintenance_enabled: state.controls.maintenance_enabled,
          professional_status: professionalStatus,
        },
      });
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
        notice:
          reloaded.controls.professional_status === null
            ? t("Le badge professionnel a été retiré.")
            : `${t("Le statut du badge est enregistré :")} ${t(statusLabels[reloaded.controls.professional_status])}`,
      });
    } catch {
      setState({
        status: "error",
        message: "Supabase n’a pas confirmé l’enregistrement du badge.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section>
      <p className="text-xs uppercase tracking-[0.16em] text-[#000000]">
        {t("Situation publique")}
      </p>
      <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">{t("Badge professionnel")}</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[#000000]">
        {t(
          "Choisissez le statut affiché sur l’accueil du portfolio ou retirez complètement le badge.",
        )}
      </p>

      {state.status === "loading" && (
        <p className="mt-6 border border-[#E8E8E8] p-5 text-sm" role="status">
          {t("Chargement du badge…")}
        </p>
      )}
      {state.status === "error" && (
        <div className="mt-6 border border-[#E8E8E8] p-5" role="alert">
          <p>{t(state.message)}</p>
          <Button
            className="mt-4 border border-[#000000] text-[#000000]"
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
            <h2 className="text-xl font-medium">{t("Situation actuelle")}</h2>
            <div className="mt-4 flex min-h-24 items-center">
              {state.controls.professional_status ? (
                <p
                  className="professional-status-badge"
                  data-status={state.controls.professional_status}
                >
                  {t(statusLabels[state.controls.professional_status])}
                </p>
              ) : (
                <p className="text-sm text-[#000000]">
                  {t("Aucun badge n’est actuellement affiché.")}
                </p>
              )}
            </div>
            <label className="grid max-w-xl gap-2 text-sm">
              {t("Statut à afficher")}
              <select
                className="min-h-11 border border-[#000000] bg-[#FFFFFF] px-3 text-[#000000]"
                disabled={saving}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setState((current) =>
                    current.status === "ready"
                      ? {
                          ...current,
                          controls: {
                            ...current.controls,
                            professional_status:
                              value === "" ? null : (value as ProfessionalStatus),
                          },
                          notice: "",
                        }
                      : current,
                  );
                }}
                value={state.controls.professional_status ?? ""}
              >
                <option value="">{t("Aucun badge")}</option>
                {Object.entries(statusLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </label>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button
                className="border border-[#000000] bg-[#000000] text-[#FFFFFF]"
                disabled={saving}
                onClick={() => void save(state.controls.professional_status)}
                type="button"
                variant="plain"
              >
                {saving ? t("Enregistrement…") : t("Enregistrer le badge")}
              </Button>
              <Button
                className="border border-[#000000] bg-[#FFFFFF] text-[#000000]"
                disabled={saving || state.controls.professional_status === null}
                onClick={() => void save(null)}
                type="button"
                variant="plain"
              >
                {t("Retirer le badge")}
              </Button>
            </div>
          </section>
          {state.notice && (
            <p className="border border-[#E8E8E8] p-4 text-sm" role="status">
              {state.notice}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
