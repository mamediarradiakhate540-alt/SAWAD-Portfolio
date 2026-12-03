import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, Download, Eye, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  ContactChannels,
  useLanguage,
  usePortfolioCmsContent,
  usePortfolioSiteControls,
} from "./shell";
import { ProjectPannableImage } from "./project-pannable-image";
import { trackPortfolioEvent } from "@/lib/portfolio-analytics-client";
import {
  projects,
  type DocumentAttachment,
  type LocalizedText,
  type PortfolioProject,
  type ProjectFilterId,
  type VideoAttachment,
} from "@/lib/portfolio";
import type {
  PortfolioAdminResource,
  PublishedPortfolioResourcesResult,
} from "@/lib/supabase/portfolio-admin-resources";

function SectionHeading({
  number,
  eyebrow,
  title,
}: {
  number: string;
  eyebrow: string;
  title: string;
}) {
  return (
    <div className="section-heading">
      <p className="eyebrow">
        <span>{number}</span> {eyebrow}
      </p>
      <h1>{title}</h1>
    </div>
  );
}

type ProjectToolCategory = "creative" | "ui-ux" | "project" | "communication" | "ai" | "other";

const projectToolCategories: Record<ProjectToolCategory, LocalizedText> = {
  creative: { fr: "Création graphique et audiovisuelle", en: "Graphic and audiovisual creation" },
  "ui-ux": { fr: "UI/UX et conception", en: "UI/UX and design" },
  project: { fr: "Gestion de projet et collaboration", en: "Project management and collaboration" },
  communication: {
    fr: "Communication digitale et community management",
    en: "Digital communication and community management",
  },
  ai: { fr: "Intelligence artificielle", en: "Artificial intelligence" },
  other: { fr: "Autres outils documentés", en: "Other documented tools" },
};

const projectToolCatalog: Array<{
  aliases: string[];
  label: string;
  mark: string;
  category: ProjectToolCategory;
}> = [
  { aliases: ["photoshop"], label: "Adobe Photoshop", mark: "Ps", category: "creative" },
  { aliases: ["illustrator"], label: "Adobe Illustrator", mark: "Ai", category: "creative" },
  { aliases: ["premiere pro"], label: "Adobe Premiere Pro", mark: "Pr", category: "creative" },
  { aliases: ["after effects"], label: "Adobe After Effects", mark: "Ae", category: "creative" },
  {
    aliases: ["davinci resolve", "da vinci resolve"],
    label: "DaVinci Resolve",
    mark: "DR",
    category: "creative",
  },
  { aliases: ["filmora"], label: "Filmora", mark: "F", category: "creative" },
  { aliases: ["capcut"], label: "CapCut", mark: "C", category: "creative" },
  { aliases: ["canva"], label: "Canva", mark: "C", category: "creative" },
  { aliases: ["figma"], label: "Figma", mark: "F", category: "ui-ux" },
  { aliases: ["trello"], label: "Trello", mark: "T", category: "project" },
  { aliases: ["jira"], label: "Jira", mark: "J", category: "project" },
  { aliases: ["clickup"], label: "ClickUp", mark: "C", category: "project" },
  { aliases: ["monday.com", "monday"], label: "Monday.com", mark: "M", category: "project" },
  { aliases: ["miro"], label: "Miro", mark: "M", category: "project" },
  { aliases: ["notion"], label: "Notion", mark: "N", category: "project" },
  {
    aliases: ["meta business suite"],
    label: "Meta Business Suite",
    mark: "M",
    category: "communication",
  },
  {
    aliases: ["meta ads manager"],
    label: "Meta Ads Manager",
    mark: "M",
    category: "communication",
  },
  {
    aliases: ["google analytics"],
    label: "Google Analytics",
    mark: "GA",
    category: "communication",
  },
  { aliases: ["chatgpt"], label: "ChatGPT", mark: "GPT", category: "ai" },
  { aliases: ["claude"], label: "Claude", mark: "Cl", category: "ai" },
  { aliases: ["gemini"], label: "Gemini", mark: "G", category: "ai" },
  { aliases: ["google flow"], label: "Google Flow", mark: "F", category: "ai" },
];

function ProjectTools({ project }: { project: PortfolioProject }) {
  const { language } = useLanguage();
  const { pages } = usePortfolioCmsContent();
  const content = pages[language].detail;
  const groupedTools = new Map<ProjectToolCategory, string[]>();

  for (const documentedTool of project.details.tools[language]) {
    const normalizedName = documentedTool.toLowerCase();
    const definition = projectToolCatalog.find((tool) =>
      tool.aliases.some((alias) => normalizedName.includes(alias)),
    );
    const category = definition?.category ?? "other";
    const tools = groupedTools.get(category) ?? [];
    tools.push(definition?.label ?? documentedTool);
    groupedTools.set(category, tools);
  }

  if (groupedTools.size === 0) return null;

  return (
    <section className="project-tools-section">
      <h2>{content.tools}</h2>
      <div className="project-tool-groups">
        {(Object.keys(projectToolCategories) as ProjectToolCategory[])
          .filter((category) => groupedTools.has(category))
          .map((category) => (
            <div className="project-tool-group" key={category}>
              <h3>{projectToolCategories[category][language]}</h3>
              <ul className="project-tool-list">
                {groupedTools.get(category)?.map((tool) => (
                  <li className="project-tool-item" key={tool}>
                    <span>{tool}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
      </div>
    </section>
  );
}

function ProjectListSection({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;

  return (
    <section className="project-detail-list">
      <h2>{title}</h2>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

function ProjectVisual({
  project,
  variant = "card",
}: {
  project: PortfolioProject;
  variant?: "card" | "detail";
}) {
  const { language } = useLanguage();
  const { pages, site } = usePortfolioCmsContent();
  const image = project.gallery[0];
  const mediaClass = variant === "detail" ? "project-detail-media" : "project-card-media";
  const imageViewer = pages[language].imageViewer;
  const categoryLabel = getProjectCategoryLabel(project, language, site.projectFilters);

  if (project.slug === "ina-store") {
    const mockups = project.attachments.filter(
      (attachment): attachment is DocumentAttachment => attachment.kind === "document",
    );

    return (
      <div className={`ina-home-preview ${mediaClass}`}>
        {variant === "detail" && image && (
          <div className="ina-preview-brand">
            <ProjectPannableImage
              viewportClassName="project-ina-preview-brand-pan"
              src={image.src}
              alt={image.alt[language]}
              loading="lazy"
              instructions={imageViewer.instructions}
              resetLabel={imageViewer.reset}
            />
          </div>
        )}
        <div
          className="ina-preview-documents"
          role="region"
          aria-label={
            language === "fr"
              ? "Faire défiler les maquettes INA Store verticalement"
              : "Scroll through INA Store mockups vertically"
          }
          tabIndex={0}
        >
          {mockups.map((attachment) => (
            <div className="ina-preview-document" key={attachment.src}>
              {variant === "detail" && <span>{attachment.label[language]}</span>}
              <iframe
                src={`${attachment.src}#page=1&view=FitH&toolbar=0&navpanes=0`}
                title={attachment.label[language]}
                loading="lazy"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (image) {
    return (
      <div className={`original-artwork ${mediaClass}`} data-project-slug={project.slug}>
        <ProjectPannableImage
          viewportClassName={
            variant === "detail" ? "project-detail-image-pan" : "project-card-image-pan"
          }
          src={image.src}
          alt={image.alt[language]}
          loading="lazy"
          instructions={imageViewer.instructions}
          resetLabel={imageViewer.reset}
        />
      </div>
    );
  }

  return (
    <div className={`project-visual project-placeholder ${mediaClass}`}>
      <span>{categoryLabel}</span>
      <strong>{project.name}</strong>
      <small>
        {language === "fr"
          ? "Maquettes disponibles dans la fiche"
          : "Mockups available on the project page"}
      </small>
    </div>
  );
}

function ProjectGrid({
  compact = false,
  projects: projectList,
}: {
  compact?: boolean;
  projects?: PortfolioProject[];
}) {
  const { language } = useLanguage();
  const { pages, site } = usePortfolioCmsContent();
  const items = projectList ?? (compact ? projects.slice(0, 7) : projects);

  return (
    <div className={compact ? "project-grid compact-grid" : "project-grid"}>
      {items.map((project) => (
        <article className="project-item" key={project.slug}>
          <ProjectVisual project={project} />
          <div className="project-caption">
            <div className="project-card-content">
              <p className="project-card-category">
                {getProjectCategoryLabel(project, language, site.projectFilters)}
              </p>
              <Link
                className="project-card-title"
                to="/projets/$slug"
                params={{ slug: project.slug }}
                onClick={() =>
                  void trackPortfolioEvent(
                    "project_click",
                    window.location.pathname,
                    project.slug,
                  )
                }
              >
                <h3>{project.name}</h3>
              </Link>
              <p className="project-card-summary">{project.details.summary[language]}</p>
            </div>
            <Link
              to="/projets/$slug"
              params={{ slug: project.slug }}
              className="project-card-cta"
              onClick={() =>
                void trackPortfolioEvent(
                  "project_click",
                  window.location.pathname,
                  project.slug,
                )
              }
              aria-label={`${pages[language].projects.discover}: ${project.name}`}
            >
              <span>{pages[language].projects.discover}</span>
              <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}

export type PublishedPortfolioProjectsResult =
  | { ok: true; projects: PortfolioProject[]; rejectedProjectCount: number }
  | { ok: false; code: "unavailable" };

export function HomePage({
  publishedProjectsResult,
}: {
  publishedProjectsResult?: PublishedPortfolioProjectsResult;
}) {
  const { language } = useLanguage();
  const { pages, site } = usePortfolioCmsContent();
  const { professional_status: professionalStatus } = usePortfolioSiteControls();
  const content = pages[language].home;
  const background = pages[language].background;
  const contact = pages[language].contact;
  const selectedProjects = publishedProjectsResult?.ok
    ? publishedProjectsResult.projects.filter((project) => project.isFeatured).slice(0, 7)
    : projects.slice(0, 7);
  const featuredProjects =
    publishedProjectsResult?.ok && selectedProjects.length === 0
      ? publishedProjectsResult.projects.slice(0, 7)
      : selectedProjects;

  return (
    <>
      <section className="home-hero" style={{ backgroundImage: `url("${site.media.heroImage}")` }}>
        <div className="hero-content">
          <h1 className="home-name" aria-label={`${content.firstName} ${content.lastName}`}>
            <span>{content.firstName}</span>
            <span>{content.lastName}</span>
          </h1>
          <p className="hero-role">{content.role}</p>
          {professionalStatus && (
            <p className="professional-status-badge" data-status={professionalStatus}>
              {
                {
                  employed: language === "fr" ? "En poste" : "Employed",
                  internship: language === "fr" ? "En stage" : "In internship",
                  available: language === "fr" ? "Disponible" : "Available",
                  freelance:
                    language === "fr" ? "Disponible en freelance" : "Available for freelance",
                }[professionalStatus]
              }
            </p>
          )}
          <p className="hero-description">{content.introduction}</p>
          <div className="hero-actions">
            <Button variant="hero" asChild>
              <Link to="/projets">
                {content.projectsCta}
                <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
            <Button variant="plain" className="hero-contact-button" asChild>
              <Link
                to="/contact"
                onClick={() =>
                  void trackPortfolioEvent("contact_click", window.location.pathname)
                }
              >
                {content.contactCta}
                <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
            <Dialog>
              <DialogTrigger asChild>
                <Button
                  variant="plain"
                  className="hero-contact-button"
                  onClick={() =>
                    void trackPortfolioEvent("cv_view", window.location.pathname)
                  }
                >
                  {content.cvViewCta}
                  <Eye aria-hidden="true" />
                </Button>
              </DialogTrigger>
              <DialogContent className="cv-viewer-content">
                <DialogHeader className="cv-viewer-header">
                  <DialogTitle>{content.cvViewerTitle}</DialogTitle>
                  <DialogDescription className="sr-only">
                    {content.cvViewerDescription}
                  </DialogDescription>
                </DialogHeader>
                <iframe src={site.media.cv} title={content.cvViewerTitle} />
              </DialogContent>
            </Dialog>
            <a
              className="hero-cv-link"
              href={site.media.cv}
              download
              onClick={() =>
                void trackPortfolioEvent("cv_download", window.location.pathname)
              }
            >
              {content.cvCta}
              <Download aria-hidden="true" />
            </a>
          </div>
        </div>
        <figure className="hero-photo">
          <span className="hero-photo-shape" aria-hidden="true" />
          <div className="hero-photo-frame">
            <img
              className="hero-image"
              src={site.media.portrait}
              alt={content.photoAlt}
              fetchPriority="high"
            />
          </div>
        </figure>
      </section>

      <section className="home-intro content-width">
        <p className="eyebrow">{content.introEyebrow}</p>
        <div>
          <h2>
            {content.introTitle}
            <br />
            <span className="muted-text">{content.introMutedTitle}</span>
          </h2>
          <div className="intro-bottom">
            <p>{content.introBody}</p>
            <Link to="/a-propos" className="text-link">
              {content.aboutLink}
              <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section id="selection" className="selected-section content-width">
        <div className="section-line">
          <div>
            <p className="eyebrow">{content.selectionEyebrow}</p>
            <h2>{content.selectionTitle}</h2>
          </div>
          <Link to="/projets" className="text-link">
            {content.allProjects}
            <ArrowUpRight aria-hidden="true" />
          </Link>
        </div>
        <ProjectGrid compact projects={featuredProjects} />
      </section>

      <section className="expertise-band content-width">
        <p className="eyebrow">{content.skillsEyebrow}</p>
        {pages[language].skills.groups.map((group, index) => (
          <Link to="/competences" className="discipline-row" key={group.title}>
            <span className="discipline-number">0{index + 1}</span>
            <h2>{group.title}</h2>
            <ArrowUpRight aria-hidden="true" />
          </Link>
        ))}
      </section>

      <section className="home-next content-width">
        <article>
          <p className="eyebrow">04 · {pages[language].navigation.background}</p>
          <h2>{background.title}</h2>
          <p>
            {background.trainingHeading}
            {background.additionalTraining[0]?.title
              ? ` · ${background.additionalTraining[0].title}`
              : ""}
          </p>
          <Link to="/parcours" className="text-link">
            {pages[language].navigation.background}
            <ArrowUpRight aria-hidden="true" />
          </Link>
        </article>
        <article>
          <p className="eyebrow">05 · {pages[language].navigation.contact}</p>
          <h2>{contact.title}</h2>
          <p>{contact.introduction}</p>
          <Link
            to="/contact"
            className="text-link"
            onClick={() => void trackPortfolioEvent("contact_click", window.location.pathname)}
          >
            {content.contactCta}
            <ArrowUpRight aria-hidden="true" />
          </Link>
        </article>
      </section>
    </>
  );
}

export function AboutPage() {
  const { language } = useLanguage();
  const { pages, site } = usePortfolioCmsContent();
  const content = pages[language].about;

  return (
    <div className="content-width interior-page">
      <SectionHeading number="01" eyebrow={content.eyebrow} title={content.title} />
      <div className="about-layout">
        <figure className="about-photo">
          <img src={site.media.portrait} alt={content.photoAlt} loading="lazy" />
          <figcaption>{content.photoCaption}</figcaption>
        </figure>
        <div className="about-copy">
          <span className="eyebrow">{content.signatureLabel}</span>
          <h2>SAWĀD</h2>
          <blockquote>{pages[language].home.signature}</blockquote>
          {content.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          <Button variant="editorial" asChild>
            <Link
              to="/contact"
              onClick={() => void trackPortfolioEvent("contact_click", window.location.pathname)}
            >
              {content.contactCta}
              <ArrowUpRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

export function SkillsPage() {
  const { language } = useLanguage();
  const { pages } = usePortfolioCmsContent();
  const content = pages[language].skills;
  const [expanded, setExpanded] = useState<number | null>(null);

  return (
    <div className="content-width interior-page">
      <SectionHeading number="02" eyebrow={content.eyebrow} title={content.title} />
      <p className="page-lead">{content.introduction}</p>
      <div className="skill-list">
        {content.groups.map((group, index) => (
          <section className="skill-item" key={group.title}>
            <Button
              variant="plain"
              className="skill-button"
              onClick={() => setExpanded(expanded === index ? null : index)}
              aria-expanded={expanded === index}
            >
              <span className="discipline-number">0{index + 1}</span>
              <h2>{group.title}</h2>
              <Plus className={expanded === index ? "rotate-45" : ""} aria-hidden="true" />
            </Button>
            {expanded === index && (
              <ul className="skill-detail">
                {group.skills.map((skill) => (
                  <li key={skill}>{skill}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      <section className="tools-section">
        <h2>{content.toolsHeading}</h2>
        <ul className="tool-list">
          {content.tools.map((tool) => (
            <li className="tool-card" key={tool.name}>
              <span className="tool-mark" aria-hidden="true">
                {tool.mark}
              </span>
              <span className="tool-name">{tool.name}</span>
            </li>
          ))}
        </ul>
        <p className="tools-more">{content.toolsMore}</p>
      </section>
    </div>
  );
}

export function ProjectsPage({
  publishedProjectsResult,
}: {
  publishedProjectsResult?: PublishedPortfolioProjectsResult;
}) {
  const { language } = useLanguage();
  const { pages, site } = usePortfolioCmsContent();
  const content = pages[language].projects;
  const [filter, setFilter] = useState<ProjectFilterId>("all");
  useEffect(() => {
    if (!publishedProjectsResult) {
      return;
    }
    if (!publishedProjectsResult.ok) {
      console.error("Published Supabase projects are unavailable; showing static projects.");
      return;
    }
    if (publishedProjectsResult.rejectedProjectCount > 0) {
      console.error("Some published Supabase projects could not be adapted and were omitted.");
    }
  }, [publishedProjectsResult]);

  const allProjects = publishedProjectsResult?.ok ? publishedProjectsResult.projects : projects;
  const filteredProjects = allProjects.filter(
    (project) => filter === "all" || project.categories.includes(filter),
  );
  const activeFilters = site.projectFilters.filter((item) => item.is_active);

  return (
    <div className="content-width interior-page">
      <SectionHeading number="03" eyebrow={content.eyebrow} title={content.title} />
      <p className="page-lead">{content.introduction}</p>
      <div className="project-toolbar">
        <div
          className="project-filters"
          aria-label={
            language === "fr" ? "Filtrer les projets par catégorie" : "Filter projects by category"
          }
        >
          {activeFilters.map((category) => (
            <Button
              key={category.id}
              variant="filter"
              aria-pressed={filter === category.id}
              onClick={() => setFilter(category.id)}
            >
              {category.label[language]}
            </Button>
          ))}
        </div>
        <span className="muted-text" aria-live="polite">
          {String(filteredProjects.length).padStart(2, "0")}{" "}
          {language === "fr" ? "projets" : "projects"}
        </span>
      </div>
      <ProjectGrid projects={filteredProjects} />
      <p className="editorial-note">{content.editorialNote}</p>
    </div>
  );
}

function ProjectVideo({ attachment }: { attachment: VideoAttachment }) {
  const { language } = useLanguage();
  const { pages } = usePortfolioCmsContent();
  const [loadError, setLoadError] = useState(false);

  return (
    <figure className="project-video">
      {!loadError ? (
        <video controls playsInline preload="none" onError={() => setLoadError(true)}>
          <source src={attachment.src} type={attachment.contentType ?? "video/quicktime"} />
        </video>
      ) : (
        <p role="alert" aria-live="polite">
          {attachment.loadError[language]}
        </p>
      )}
      <figcaption>
        {attachment.label[language]}
        {!loadError && (
          <>
            {" "}
            · <a href={attachment.src}>{pages[language].detail.openDocument}</a>
          </>
        )}
      </figcaption>
    </figure>
  );
}

function ProjectGallery({ project }: { project: PortfolioProject }) {
  const { language } = useLanguage();
  const { pages } = usePortfolioCmsContent();
  const content = pages[language].detail;
  const imageViewer = pages[language].imageViewer;
  const gallery = project.gallery.slice(1);

  return (
    <>
      {gallery.length > 0 && (
        <section className="project-gallery-section">
          <h2>{content.gallery}</h2>
          <div className="project-gallery">
            {gallery.map((item, index) => (
              <figure
                className="project-gallery-item"
                data-project-slug={project.slug}
                key={`${project.slug}-${index}`}
              >
                <ProjectPannableImage
                  viewportClassName="project-gallery-image-pan"
                  src={item.src}
                  alt={item.alt[language]}
                  loading="lazy"
                  instructions={imageViewer.instructions}
                  resetLabel={imageViewer.reset}
                />
                <figcaption>{item.label[language]}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
      {project.attachments.length > 0 && (
        <section className="project-materials">
          <h2>{content.documents}</h2>
          <div className="project-attachments">
            {project.attachments.map((attachment, index) =>
              attachment.kind === "video" ? (
                <ProjectVideo attachment={attachment} key={`${project.slug}-${index}`} />
              ) : (
                <a
                  className="project-document"
                  href={attachment.src}
                  target="_blank"
                  rel="noreferrer"
                  key={`${project.slug}-${index}`}
                >
                  <span>{attachment.label[language]}</span>
                  <ArrowUpRight aria-hidden="true" />
                </a>
              ),
            )}
          </div>
        </section>
      )}
    </>
  );
}

export type ProjectPageData =
  | {
      status: "ready";
      project: PortfolioProject;
      publishedProjects: PortfolioProject[];
      navigationUnavailable: boolean;
      rejectedNavigationProjectCount: number;
    }
  | { status: "unavailable" }
  | { status: "rejected" };

export function ProjectPage({ result }: { result: ProjectPageData }) {
  const { language } = useLanguage();
  const { pages, site } = usePortfolioCmsContent();
  const content = pages[language];
  useEffect(() => {
    if (result.status === "unavailable") {
      console.error("The published Supabase project is unavailable.");
    } else if (result.status === "rejected") {
      console.error("The published Supabase project could not be adapted.");
    } else {
      void trackPortfolioEvent(
        "project_view",
        `/projets/${result.project.slug}`,
        result.project.slug,
      );
      if (result.navigationUnavailable) {
        console.error("Published Supabase projects are unavailable for project navigation.");
      }
      if (result.rejectedNavigationProjectCount > 0) {
        console.error("Some published Supabase projects could not be adapted for navigation.");
      }
    }
  }, [result]);

  if (result.status === "unavailable") {
    return (
      <div className="content-width interior-page project-detail">
        <p className="page-lead">
          {language === "fr"
            ? "Ce projet est temporairement indisponible."
            : "This project is temporarily unavailable."}
        </p>
      </div>
    );
  }
  if (result.status === "rejected") {
    return (
      <div className="content-width interior-page project-detail">
        <p className="page-lead">
          {language === "fr"
            ? "Les données de ce projet ne peuvent pas être affichées."
            : "This project’s data cannot be displayed."}
        </p>
      </div>
    );
  }

  const { project } = result;
  const navigationProjects = result.publishedProjects;
  const projectIndex = navigationProjects.findIndex((item) => item.slug === project.slug);

  const details = project.details;
  const nextProject =
    projectIndex >= 0 && navigationProjects.length > 1
      ? navigationProjects[(projectIndex + 1) % navigationProjects.length]
      : undefined;
  const fields = [
    { label: content.detail.context, value: details.context?.[language] },
    { label: content.detail.objective, value: details.objective?.[language] },
    { label: content.detail.problem, value: details.problem?.[language] },
    { label: content.detail.role, value: details.role[language] },
    { label: content.detail.collaboration, value: details.collaboration?.[language] },
  ].filter((field): field is { label: string; value: string } => Boolean(field.value));
  const showMissions =
    details.missions[language].length > 0 &&
    !details.approach?.[language].length &&
    !details.deliverables?.[language].length;

  return (
    <div className="content-width interior-page project-detail">
      <Link to="/projets" className="text-link">
        <ArrowLeft aria-hidden="true" />
        {content.detail.back}
      </Link>
      <div className="project-title">
        <div>
          <p className="eyebrow">
            {getProjectCategoryLabel(project, language, site.projectFilters)}
          </p>
          <h1>{project.name}</h1>
        </div>
        <span className="project-index">/{project.number}</span>
      </div>
      <ProjectVisual project={project} variant="detail" />
      <p className="page-lead project-summary">
        {details.detailIntro?.[language] ?? details.summary[language]}
      </p>
      {(fields.length > 0 || showMissions) && (
        <div className="project-info">
          <h2>{content.detail.projectHeading}</h2>
          <div>
            <dl>
              {fields.map((field) => (
                <div key={field.label}>
                  <dt>{field.label}</dt>
                  <dd>{field.value}</dd>
                </div>
              ))}
              {showMissions && (
                <div>
                  <dt>{content.detail.missions}</dt>
                  <dd>
                    <ul>
                      {details.missions[language].map((mission) => (
                        <li key={mission}>{mission}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      )}
      {details.approach && (
        <ProjectListSection title={content.detail.approach} items={details.approach[language]} />
      )}
      <ProjectTools project={project} />
      {details.deliverables && (
        <ProjectListSection
          title={content.detail.deliverables}
          items={details.deliverables[language]}
        />
      )}
      {details.results && (
        <section className="project-detail-result">
          <h2>{content.detail.results}</h2>
          <p>{details.results[language]}</p>
        </section>
      )}
      <ProjectGallery project={project} />
      {nextProject && (
        <Link to="/projets/$slug" params={{ slug: nextProject.slug }} className="next-project">
          <span>{content.detail.nextProject}</span>
          <h2>{nextProject.name}</h2>
          <ArrowUpRight aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

export function BackgroundPage({
  resourcesResult,
}: {
  resourcesResult?: PublishedPortfolioResourcesResult;
}) {
  const { language } = useLanguage();
  const { pages } = usePortfolioCmsContent();
  const content = pages[language].background;
  const publishedResources = resourcesResult?.ok ? resourcesResult.resources : [];
  const learningResources = publishedResources.filter(
    (resource) => resource.resource_type !== "certification",
  );
  const certifications = publishedResources.filter(
    (resource) => resource.resource_type === "certification",
  );

  return (
    <div className="content-width interior-page">
      <SectionHeading number="04" eyebrow={content.eyebrow} title={content.title} />
      <p className="page-lead">{content.introduction}</p>
      <section className="background-group">
        <h2>{content.trainingHeading}</h2>
        <div className="background-list">
          {content.additionalTraining.map((item) => (
            <article className="background-item" key={item.title}>
              <span className="discipline-number">+</span>
              <div>
                <h3>{item.title}</h3>
                <p>{item.detail}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="background-group">
        <h2>{content.educationHeading}</h2>
        <div className="background-list">
          {content.education.map((item, index) => (
            <article className="background-item" key={item.title}>
              <span className="discipline-number">0{index + 1}</span>
              <div>
                <h3>{item.title}</h3>
                <p>{item.detail}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
      {learningResources.length > 0 && (
        <section className="background-group">
          <h2>{language === "fr" ? "Ressources pédagogiques" : "Learning resources"}</h2>
          <div className="background-list">
            {learningResources.map((resource) => (
              <article className="background-item" key={resource.id}>
                <span className="discipline-number">R</span>
                <div>
                  <h3>{resource.title[language]}</h3>
                  {resource.description?.[language] && <p>{resource.description[language]}</p>}
                  <p className="mt-2 text-sm text-[#6B6B6B]">
                    {[resource.module, resource.topic, resource.competency]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <ResourceLinks resource={resource} language={language} />
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {certifications.length > 0 && (
        <section className="background-group">
          <h2>{language === "fr" ? "Certifications et attestations" : "Certifications"}</h2>
          <div className="background-list">
            {certifications.map((certification) => (
              <article className="background-item" key={certification.id}>
                <span className="discipline-number">C</span>
                <div>
                  <h3>{certification.title[language]}</h3>
                  <p>
                    {certification.issuer}
                    {certification.obtained_at
                      ? ` · ${formatPortfolioDate(certification.obtained_at, language)}`
                      : ""}
                  </p>
                  {certification.description?.[language] && (
                    <p className="mt-2">{certification.description[language]}</p>
                  )}
                  <ResourceLinks resource={certification} language={language} />
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {resourcesResult && !resourcesResult.ok && (
        <p className="editorial-note" role="status">
          {language === "fr"
            ? "Les ressources et certifications publiées sont momentanément indisponibles."
            : "Published resources and certifications are temporarily unavailable."}
        </p>
      )}
      <section className="background-group practice-section">
        <h2>{content.practiceHeading}</h2>
        <p>{content.practiceDescription}</p>
        <Link to="/projets" className="text-link">
          {pages[language].navigation.projects}
          <ArrowUpRight aria-hidden="true" />
        </Link>
      </section>
      <p className="editorial-note">{content.pendingNote}</p>
    </div>
  );
}

function ResourceLinks({
  resource,
  language,
}: {
  resource: PortfolioAdminResource;
  language: "fr" | "en";
}) {
  const fileLabel = language === "fr" ? "Ouvrir le fichier" : "Open file";
  const linkLabel = language === "fr" ? "Ouvrir la ressource" : "Open resource";
  const verifyLabel = language === "fr" ? "Vérifier l’attestation" : "Verify credential";
  return (
    <div className="mt-3 flex flex-wrap gap-4 text-sm">
      {resource.signed_url && (
        <a
          className="text-link"
          href={resource.signed_url}
          rel="noopener noreferrer"
          target="_blank"
        >
          {fileLabel}
        </a>
      )}
      {resource.external_url && (
        <a
          className="text-link"
          href={resource.external_url}
          rel="noopener noreferrer"
          target="_blank"
        >
          {linkLabel}
        </a>
      )}
      {resource.verification_url && (
        <a
          className="text-link"
          href={resource.verification_url}
          rel="noopener noreferrer"
          target="_blank"
        >
          {verifyLabel}
        </a>
      )}
    </div>
  );
}

function formatPortfolioDate(value: string, language: "fr" | "en"): string {
  const date = new Date(`${value}T00:00:00`);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(language === "fr" ? "fr-FR" : "en", {
        dateStyle: "long",
      }).format(date)
    : value;
}

export function ContactPage() {
  const { language } = useLanguage();
  const { pages, site } = usePortfolioCmsContent();
  const content = pages[language].contact;

  return (
    <div className="content-width interior-page">
      <SectionHeading number="05" eyebrow={content.eyebrow} title={content.title} />
      <div className="contact-information">
        <p className="page-lead">{content.introduction}</p>
        <div className="contact-details">
          <span className="eyebrow">{content.emailLabel}</span>
          <a
            className="contact-email-link"
            href={`mailto:${site.contact.email}`}
            onClick={() =>
              void trackPortfolioEvent("contact_click", window.location.pathname)
            }
          >
            {site.contact.email}
          </a>
          <span className="eyebrow">{content.socialLabel}</span>
          <ContactChannels />
        </div>
      </div>
    </div>
  );
}

function getProjectCategoryLabel(
  project: PortfolioProject,
  language: "fr" | "en",
  filters: Array<{ id: ProjectFilterId; label: LocalizedText; is_active: boolean }>,
): string {
  const categoryLabels = project.categories
    .map((categoryId) => filters.find((filter) => filter.id === categoryId)?.label[language])
    .filter((label): label is string => Boolean(label));
  return categoryLabels.length > 0 ? categoryLabels.join(", ") : project.category[language];
}
