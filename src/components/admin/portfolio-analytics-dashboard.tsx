import { useEffect, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAdminLanguage } from "@/components/admin/admin-language";
import {
  getAdminPortfolioAnalytics,
  type PortfolioAnalyticsPeriod,
  type PortfolioAnalyticsSnapshot,
} from "@/lib/supabase/portfolio-analytics";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; snapshot: PortfolioAnalyticsSnapshot };

const periods: Array<{ value: PortfolioAnalyticsPeriod; label: string }> = [
  { value: "today", label: "Aujourd’hui" },
  { value: "7d", label: "7 jours" },
  { value: "30d", label: "30 jours" },
  { value: "3m", label: "3 mois" },
  { value: "12m", label: "12 mois" },
];

export function PortfolioAnalyticsDashboard() {
  const { language, t } = useAdminLanguage();
  const [period, setPeriod] = useState<PortfolioAnalyticsPeriod>("30d");
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedProjectSlug, setSelectedProjectSlug] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    void getAdminPortfolioAnalytics({ data: { period } })
      .then((result) => {
        if (!active) return;
        setState(
          result.ok
            ? { status: "ready", snapshot: result.snapshot }
            : { status: "error", message: result.message },
        );
      })
      .catch(() => {
        if (active) {
          setState({
            status: "error",
            message: "Les statistiques n’ont pas pu être chargées depuis Supabase.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [period, reloadKey]);

  const selectedProject =
    state.status === "ready"
      ? (state.snapshot.topProjects.find((project) => project.slug === selectedProjectSlug) ??
        state.snapshot.topProjects[0] ??
        null)
      : null;

  return (
    <section aria-labelledby="analytics-title">
      <p className="text-xs uppercase tracking-[0.16em] text-[#6B6B6B]">
        {t("Performances du portfolio")}
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl" id="analytics-title">
            {t("Statistiques")}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6B6B6B]">
            {t(
              "Mesurez les visites et les interactions, sans enregistrer d’adresse IP ni de données de formulaire.",
            )}
          </p>
        </div>
        <Button
          className="border border-[#000000] px-3 py-2 text-[#000000] hover:bg-[#F7F7F7]"
          onClick={() => setReloadKey((key) => key + 1)}
          type="button"
          variant="plain"
        >
          <RefreshCw aria-hidden="true" className="size-4" />
          {t("Actualiser")}
        </Button>
      </div>

      <div className="mt-7 flex flex-wrap gap-2" aria-label={t("Filtres de période")}>
        {periods.map((option) => (
          <Button
            aria-pressed={period === option.value}
            className="border border-[#6B6B6B] px-3 py-2 text-sm text-[#000000] hover:bg-[#F7F7F7]"
            key={option.value}
            onClick={() => setPeriod(option.value)}
            type="button"
            variant="plain"
          >
            {t(option.label)}
          </Button>
        ))}
      </div>

      {state.status === "loading" && (
        <p className="mt-6 border border-[#E8E8E8] p-5 text-sm" role="status">
          {t("Chargement des statistiques…")}
        </p>
      )}
      {state.status === "error" && (
        <div className="mt-6 border border-[#E8E8E8] p-5" role="alert">
          <p>{t(state.message)}</p>
          <Button
            className="mt-4 border border-[#000000] px-3 py-2 text-[#000000]"
            onClick={() => setReloadKey((key) => key + 1)}
            type="button"
            variant="plain"
          >
            {t("Réessayer")}
          </Button>
        </div>
      )}
      {state.status === "ready" && (
        <AnalyticsContent
          language={language}
          period={period}
          snapshot={state.snapshot}
          selectedProject={selectedProject}
          onProjectChange={setSelectedProjectSlug}
        />
      )}
    </section>
  );
}

function AnalyticsContent({
  language,
  period,
  snapshot,
  selectedProject,
  onProjectChange,
}: {
  language: "fr" | "en";
  period: PortfolioAnalyticsPeriod;
  snapshot: PortfolioAnalyticsSnapshot;
  selectedProject: PortfolioAnalyticsSnapshot["topProjects"][number] | null;
  onProjectChange: (slug: string) => void;
}) {
  const { t } = useAdminLanguage();
  const { summary } = snapshot;
  const summaryCards = [
    { label: "Visites sur la période", value: summary.rangeVisits },
    { label: "Visiteurs uniques", value: summary.rangeUniqueVisitors },
    { label: "Visiteurs actifs · 5 min", value: summary.activeVisitors },
    { label: "Clics sur la période", value: summary.rangeClicks },
  ];
  const totalCards = [
    { label: "Visites au total", value: summary.totalVisits },
    { label: "Visiteurs uniques au total", value: summary.uniqueVisitors },
    { label: "Clics au total", value: summary.totalClicks },
    { label: "Messages reçus au total", value: summary.messagesTotal },
  ];
  const visitCards = [
    { label: "Aujourd’hui", value: summary.visitsToday },
    { label: "Cette semaine", value: summary.visitsWeek },
    { label: "Ce mois", value: summary.visitsMonth },
    { label: "Cette année", value: summary.visitsYear },
  ];
  const interactionCards = [
    { label: "Clics sur les projets", value: summary.rangeProjectClicks },
    { label: "Clics sur les contacts", value: summary.rangeContactClicks },
    { label: "Clics sur les réseaux sociaux", value: summary.rangeSocialClicks },
    { label: "Consultations du CV", value: summary.rangeCvViews },
    { label: "Téléchargements du CV", value: summary.rangeCvDownloads },
    { label: "Formulaires envoyés", value: summary.rangeContactSubmissions },
    { label: "Messages envoyés", value: summary.messagesRange },
  ];

  return (
    <>
      <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => (
          <MetricCard key={card.label} label={t(card.label)} value={card.value} />
        ))}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {totalCards.map((card) => (
          <MetricCard key={card.label} label={t(card.label)} value={card.value} />
        ))}
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {visitCards.map((card) => (
          <MetricCard key={card.label} label={t(card.label)} value={card.value} />
        ))}
      </div>

      <section className="mt-8 border border-[#E8E8E8] p-4 sm:p-6">
        <div className="mb-5">
          <h2 className="text-xl font-medium">{t("Évolution du trafic")}</h2>
          <p className="mt-1 text-sm text-[#6B6B6B]">
            {t(
              period === "today"
                ? "Visites et clics par heure"
                : period === "12m"
                  ? "Visites et clics par mois"
                  : "Visites et clics par jour",
            )}
          </p>
        </div>
        <div
          className="h-72 w-full"
          role="img"
          aria-label={t("Graphique des visites et des clics")}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={snapshot.series}
              margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
            >
              <CartesianGrid stroke="#E8E8E8" strokeDasharray="3 3" />
              <XAxis
                dataKey="bucket"
                minTickGap={24}
                tick={{ fill: "#6B6B6B", fontSize: 11 }}
                tickFormatter={(value: string) => formatBucket(value, period, language)}
              />
              <YAxis allowDecimals={false} tick={{ fill: "#6B6B6B", fontSize: 11 }} />
              <Tooltip
                labelFormatter={(value) => formatBucket(String(value), period, language, true)}
              />
              <Area
                dataKey="visits"
                fill="#E8E8E8"
                fillOpacity={0.75}
                name={t("Visites")}
                stroke="#000000"
                type="monotone"
              />
              <Line
                dataKey="clicks"
                dot={false}
                name={t("Clics")}
                stroke="#6B6B6B"
                strokeWidth={2}
                type="monotone"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          <span>
            {t("Visiteurs uniques sur la période")}:{" "}
            <strong>{summary.rangeUniqueVisitors.toLocaleString(language)}</strong>
          </span>
          <span>
            {t("Messages sur la période")}:{" "}
            <strong>{summary.messagesRange.toLocaleString(language)}</strong>
          </span>
          <span>
            {t("Messages au total")}:{" "}
            <strong>{summary.messagesTotal.toLocaleString(language)}</strong>
          </span>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="mb-4 text-xl font-medium">{t("Interactions")}</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {interactionCards.map((card) => (
            <MetricCard key={card.label} label={t(card.label)} value={card.value} />
          ))}
        </div>
      </section>

      <section className="mt-8 border border-[#E8E8E8] p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-medium">{t("Projets les plus consultés")}</h2>
            <p className="mt-1 text-sm text-[#6B6B6B]">
              {t("Sélectionnez un projet pour consulter ses chiffres sur la période.")}
            </p>
          </div>
          {snapshot.topProjects.length > 0 && (
            <label className="grid gap-1 text-sm">
              <span>{t("Projet")}</span>
              <select
                className="min-h-10 border border-[#6B6B6B] bg-[#FFFFFF] px-3"
                value={selectedProject?.slug ?? ""}
                onChange={(event) => onProjectChange(event.currentTarget.value)}
              >
                {snapshot.topProjects.map((project) => (
                  <option key={project.slug} value={project.slug}>
                    {project.slug}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {selectedProject && (
          <div className="mt-5 grid gap-4 border-t border-[#E8E8E8] pt-5 sm:grid-cols-2">
            <MetricCard
              label={t("Consultations du projet sélectionné")}
              value={selectedProject.views}
            />
            <MetricCard
              label={t("Clics sur le projet sélectionné")}
              value={selectedProject.clicks}
            />
          </div>
        )}
        {snapshot.topProjects.length === 0 ? (
          <p className="mt-5 border-t border-[#E8E8E8] pt-5 text-sm text-[#6B6B6B]">
            {t("Aucune consultation de projet sur cette période.")}
          </p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead>
                <tr className="border-b border-[#E8E8E8] text-[#6B6B6B]">
                  <th className="py-3 pr-4 font-medium">{t("Projet")}</th>
                  <th className="py-3 pr-4 font-medium">{t("Consultations")}</th>
                  <th className="py-3 font-medium">{t("Clics")}</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.topProjects.map((project) => (
                  <tr className="border-b border-[#E8E8E8]" key={project.slug}>
                    <td className="py-3 pr-4 font-medium">{project.slug}</td>
                    <td className="py-3 pr-4">{project.views.toLocaleString(language)}</td>
                    <td className="py-3">{project.clicks.toLocaleString(language)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <Breakdown
          title={t("Sources de trafic")}
          rows={snapshot.sources.map((row) => ({
            label: t(sourceLabel(row.source)),
            visits: row.visits,
          }))}
          language={language}
          emptyLabel={t("Aucune source disponible sur cette période.")}
        />
        <Breakdown
          title={t("Appareils")}
          rows={snapshot.devices.map((row) => ({
            label: t(deviceLabel(row.device)),
            visits: row.visits,
          }))}
          language={language}
          emptyLabel={t("Aucune donnée d’appareil disponible sur cette période.")}
        />
        <Breakdown
          title={t("Navigateurs")}
          rows={snapshot.browsers.map((row) => ({ label: row.browser, visits: row.visits }))}
          language={language}
          emptyLabel={t("Aucune donnée de navigateur disponible sur cette période.")}
        />
        <section className="border border-[#E8E8E8] p-5">
          <h2 className="text-lg font-medium">{t("Pays et villes")}</h2>
          {snapshot.locations.length === 0 ? (
            <p className="mt-4 text-sm text-[#6B6B6B]">
              {t("Aucune donnée de localisation disponible; aucune adresse IP n’est enregistrée.")}
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#E8E8E8]">
              {snapshot.locations.map((location, index) => (
                <li
                  className="flex justify-between gap-4 py-3 text-sm"
                  key={`${location.countryCode}-${location.cityName}-${index}`}
                >
                  <span>
                    {[location.cityName, location.countryCode].filter(Boolean).join(", ")}
                  </span>
                  <strong>{location.visits.toLocaleString(language)}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

function MetricCard({ label, value }: { label: string; value: number }) {
  const { language } = useAdminLanguage();
  return (
    <article className="border border-[#E8E8E8] p-5 sm:p-6">
      <p className="text-xs uppercase tracking-wide text-[#6B6B6B]">{label}</p>
      <p className="mt-4 font-display text-4xl font-semibold">{value.toLocaleString(language)}</p>
    </article>
  );
}

function Breakdown({
  title,
  rows,
  language,
  emptyLabel,
}: {
  title: string;
  rows: Array<{ label: string; visits: number }>;
  language: "fr" | "en";
  emptyLabel: string;
}) {
  return (
    <section className="border border-[#E8E8E8] p-5">
      <h2 className="text-lg font-medium">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-[#6B6B6B]">{emptyLabel}</p>
      ) : (
        <ul className="mt-4 divide-y divide-[#E8E8E8]">
          {rows.map((row) => (
            <li className="flex justify-between gap-4 py-3 text-sm" key={row.label}>
              <span>{row.label}</span>
              <strong>{row.visits.toLocaleString(language)}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function formatBucket(
  value: string,
  period: PortfolioAnalyticsPeriod,
  language: "fr" | "en",
  tooltip = false,
) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  const locale = language === "fr" ? "fr-FR" : "en";
  if (period === "today") {
    return new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      ...(tooltip ? { minute: "2-digit" } : {}),
    }).format(date);
  }
  return new Intl.DateTimeFormat(locale, {
    month: tooltip ? "long" : "short",
    ...(period === "12m" ? { year: tooltip ? "numeric" : undefined } : { day: "numeric" }),
  }).format(date);
}

function sourceLabel(source: string) {
  switch (source) {
    case "google":
      return "Moteurs de recherche";
    case "social":
      return "Réseaux sociaux";
    case "direct":
      return "Accès direct";
    case "referral":
      return "Sites référents";
    default:
      return "Autres sources";
  }
}

function deviceLabel(device: string) {
  switch (device) {
    case "mobile":
      return "Téléphone";
    case "tablet":
      return "Tablette";
    case "desktop":
      return "Ordinateur";
    default:
      return "Autre appareil";
  }
}
