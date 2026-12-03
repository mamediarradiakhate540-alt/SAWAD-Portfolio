import adidas from "@/assets/graphic-design/Logo ADIDAS.jpg";
import airbnb from "@/assets/graphic-design/Logo Airbnb.jpg";
import bp from "@/assets/graphic-design/Logo Bp.jpg";
import brochureMockup from "@/assets/graphic-design/Brochure Mockup 01.jpg";
import brochureOne from "@/assets/graphic-design/Brochure-01.jpg";
import brochureTwo from "@/assets/graphic-design/Brochure-02.jpg";
import birthdayPoster from "@/assets/graphic-design/1er affiche.jpg";
import worldCupPoster from "@/assets/graphic-design/Affiche coupe du monde.jpg";
import junglePoster from "@/assets/graphic-design/Affiche de la jungle.jpg";
import kfcPoster from "@/assets/graphic-design/Affiche KFC.jpg";
import nikePoster from "@/assets/graphic-design/Affiche nike.jpg";
import octoberPoster from "@/assets/graphic-design/Affiche Octobre rose.png";
import restaurantPoster from "@/assets/graphic-design/Affiche restaurant.jpg";
import spritePoster from "@/assets/graphic-design/Affiche sprit.jpg";
import kakemonoMockup from "@/assets/graphic-design/Mockup 02 kakemono.jpg";
import mockupBrochure from "@/assets/graphic-design/Mockup 02 brochure.jpg";
import mastercard from "@/assets/graphic-design/Logo mastercard.jpg";
import mozilla from "@/assets/graphic-design/Logo mozilla.jpg";
import starbucks from "@/assets/graphic-design/Logo Starbuks.jpg";
import twitter from "@/assets/graphic-design/Logo Twitter JPG.jpg";
import cvPdf from "@/assets/CV_2026-11-14_Mame Diarra_Diakhate.pdf";
import jojIdentity from "@/assets/projects/joj-dakar/Logo JOJ Dakar 2026-05.jpg";
import inaLogo from "@/assets/projects/ina-store/Logo INA.png";
import inaDesktop from "@/assets/projects/ina-store/Maquette Desktop.pdf";
import inaMobile from "@/assets/projects/ina-store/Maquette Mobile.pdf";
import tokTokLogoLight from "@/assets/projects/tok-tok/les logo tok tok.jpg";
import tokTokLogoDark from "@/assets/projects/tok-tok/les logo tok tok 02-06.png";
import tokTokSignature from "@/assets/projects/tok-tok/email signature .jpg";
import tokTokBusinessCard from "@/assets/projects/tok-tok/Carte de visite tok tok.jpg";
import techDealLogo from "@/assets/projects/welcome-tech-deal/Logo TECH-DEAL 03.png";
import gameFlowLogo from "@/assets/projects/welcome-tech-deal/GAME FLOW 03.png";
import gameFlowMap from "@/assets/projects/welcome-tech-deal/Carte.png";
import gameFlowSplash from "@/assets/projects/welcome-tech-deal/Splash Screen.png";
import gameFlowAppScreens from "@/assets/projects/welcome-tech-deal/Maquettes appli (Community)@2x.png";
import gameFlowLogin from "@/assets/projects/welcome-tech-deal/Connexion@2x.png";
import gameFlowLoginAlt from "@/assets/projects/welcome-tech-deal/Connexion@2x-1.png";
import xelcomFlyer from "@/assets/projects/Xelcom/AFFICHE PUB.jpg";
import xelcomBanner from "@/assets/projects/Xelcom/Banniére page linkedin.jpg";
import yaayPoster from "@/assets/projects/yaay-clip/affiche sortie clip Yaay.png";

export type Language = "fr" | "en";
export type LocalizedText = Record<Language, string>;
export type ProjectCategoryId =
  "identity" | "ui-ux" | "audiovisual" | "community" | "graphic" | "reproduction";
export type ProjectFilterId = "all" | ProjectCategoryId;

export const cvDownloadUrl = cvPdf;

export const portfolioContact = {
  email: "mamediarradiakhate540@gmail.com",
  emailHref: "mailto:mamediarradiakhate540@gmail.com",
  whatsappNumber: "+221 76 758 60 42",
};

export const socialProfiles = [
  {
    id: "linkedin",
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/mamediarradiakhate",
    priority: "primary",
  },
  {
    id: "behance",
    label: "Behance",
    href: "https://www.behance.net/mamedidiakhat2",
    priority: "primary",
  },
  {
    id: "instagram",
    label: "Instagram",
    href: "https://www.instagram.com/noirceur_diarra?avpt=MXMwcWI1OGp5Nm5pdw%3D%3D&utm_source=qr",
    priority: "secondary",
  },
  { id: "whatsapp", label: "WhatsApp", href: "https://wa.me/221767586042", priority: "secondary" },
] as const;

export interface ProjectImage {
  src: string;
  label: LocalizedText;
  alt: LocalizedText;
}

export interface DocumentAttachment {
  src: string;
  label: LocalizedText;
  kind: "document";
}

export interface VideoAttachment {
  src: string;
  label: LocalizedText;
  kind: "video";
  contentType?: string;
  loadingLabel: LocalizedText;
  loadError: LocalizedText;
}

export type ProjectAttachment = DocumentAttachment | VideoAttachment;

export interface ProjectDetails {
  summary: LocalizedText;
  detailIntro?: LocalizedText;
  context?: LocalizedText;
  objective?: LocalizedText;
  problem?: LocalizedText;
  role: LocalizedText;
  collaboration?: LocalizedText;
  approach?: Record<Language, string[]>;
  deliverables?: Record<Language, string[]>;
  results?: LocalizedText;
  missions: Record<Language, string[]>;
  tools: Record<Language, string[]>;
}

export interface PortfolioProject {
  slug: string;
  name: string;
  number: string;
  isFeatured?: boolean;
  sortOrder?: number;
  categories: ProjectCategoryId[];
  category: LocalizedText;
  details: ProjectDetails;
  gallery: ProjectImage[];
  attachments: ProjectAttachment[];
}

const localized = (fr: string, en: string): LocalizedText => ({ fr, en });
const image = (src: string, fr: string, en: string): ProjectImage => ({
  src,
  label: localized(fr, en),
  alt: localized(fr, en),
});
const document = (src: string, fr: string, en: string): DocumentAttachment => ({
  src,
  label: localized(fr, en),
  kind: "document",
});

export const projectFilters: Array<{ id: ProjectFilterId; label: LocalizedText }> = [
  { id: "all", label: localized("Tous les projets", "All projects") },
  { id: "identity", label: localized("Identité visuelle", "Visual identity") },
  { id: "ui-ux", label: localized("UI/UX", "UI/UX") },
  { id: "audiovisual", label: localized("Audiovisuel", "Audiovisual") },
  { id: "community", label: localized("Communication digitale", "Digital communication") },
  { id: "graphic", label: localized("Créations graphiques", "Graphic design") },
  { id: "reproduction", label: localized("Reproductions", "Reproductions") },
];

export const projects: PortfolioProject[] = [
  {
    slug: "joj-dakar-2026",
    name: "JOJ Dakar 2026",
    number: "01",
    categories: ["identity"],
    category: localized("Identité visuelle", "Visual identity"),
    details: {
      summary: localized(
        "Un projet individuel consacré à l’identité visuelle des Jeux Olympiques de la Jeunesse Dakar 2026.",
        "An individual visual identity project for the Dakar 2026 Youth Olympic Games.",
      ),
      detailIntro: localized(
        "Réalisation personnelle d’une identité visuelle complète autour des Jeux Olympiques de la Jeunesse Dakar 2026, avec recherches graphiques et supports disponibles dans les livrables.",
        "A personal creation of a complete visual identity for the Dakar 2026 Youth Olympic Games, including visual research and the supporting work available in the project files.",
      ),
      context: localized(
        "Projet individuel autour de JOJ Dakar 2026.",
        "An individual project focused on Dakar 2026 Youth Olympic Games.",
      ),
      objective: localized(
        "Concevoir une identité visuelle complète et cohérente autour des JOJ Dakar 2026.",
        "Create a complete, coherent visual identity for the Dakar 2026 Youth Olympic Games.",
      ),
      role: localized(
        "Projet individuel : conception de l’identité visuelle et réalisation de supports graphiques.",
        "Individual project: visual identity design and graphic collateral.",
      ),
      approach: {
        fr: [
          "Mener des recherches graphiques autour de Dakar 2026.",
          "Construire une identité visuelle cohérente.",
          "Décliner l’identité sur les supports graphiques disponibles.",
        ],
        en: [
          "Explore visual directions around Dakar 2026.",
          "Build a coherent visual identity.",
          "Apply the identity to the available graphic materials.",
        ],
      },
      deliverables: {
        fr: ["Logo de l’identité visuelle JOJ Dakar 2026.", "Charte graphique au format PDF."],
        en: ["Dakar 2026 Youth Olympic Games identity logo.", "Visual guidelines in PDF format."],
      },
      missions: {
        fr: [
          "Création de l’identité visuelle",
          "Logo et charte graphique disponibles dans les livrables",
        ],
        en: [
          "Created the visual identity",
          "Logo and visual guidelines are available in the project materials",
        ],
      },
      tools: {
        fr: ["Figma", "Illustrator", "Photoshop", "Canva"],
        en: ["Figma", "Illustrator", "Photoshop", "Canva"],
      },
    },
    gallery: [
      image(
        jojIdentity,
        "Identité visuelle JOJ Dakar 2026",
        "Dakar 2026 Youth Olympic Games visual identity",
      ),
    ],
    attachments: [],
  },
  {
    slug: "ina-store",
    name: "INA Store",
    number: "02",
    categories: ["ui-ux"],
    category: localized("UI/UX design", "UI/UX design"),
    details: {
      summary: localized(
        "Un projet UI/UX autour d’INA Store, présenté à travers des maquettes desktop et mobile.",
        "A UI/UX project for INA Store, presented through desktop and mobile mockups.",
      ),
      detailIntro: localized(
        "Reproduction UI/UX d’un site web existant, réalisée dans le cadre d’un exercice pratique. Le travail couvre les fondations visuelles, les maquettes desktop et mobile et un prototype interactif, sans revendiquer la création originale de la plateforme e-commerce.",
        "A UI/UX reproduction of an existing website, created as a practical exercise. The work covers the visual foundations, desktop and mobile mockups, and an interactive prototype, without claiming original creation of the e-commerce platform.",
      ),
      context: localized(
        "Exercice pratique de reproduction de l’interface d’un site web existant.",
        "A practical exercise reproducing the interface of an existing website.",
      ),
      objective: localized(
        "Reproduire l’organisation visuelle et les éléments de l’interface de référence, en suivant les étapes d’un processus de conception UI/UX.",
        "Reproduce the visual organization and interface elements of the reference site through the stages of a UI/UX design process.",
      ),
      role: localized(
        "Conception UI/UX dans le cadre de la reproduction du site de référence.",
        "UI/UX design for the reproduction of the reference website.",
      ),
      approach: {
        fr: [
          "Style Guide — définir la palette, les choix typographiques, les styles graphiques et les règles visuelles.",
          "Design System — organiser les composants, les boutons et les styles réutilisables pour assurer la cohérence.",
          "Maquettage — reproduire les pages et sections du site de référence en versions desktop et mobile.",
          "Prototypage — créer un prototype interactif pour visualiser la navigation et les interactions.",
        ],
        en: [
          "Style Guide — define the color palette, typography, graphic styles, and visual rules.",
          "Design System — organize components, buttons, and reusable styles for a consistent interface.",
          "Mockups — reproduce the reference website’s pages and sections for desktop and mobile.",
          "Prototyping — create an interactive prototype to demonstrate navigation and interactions.",
        ],
      },
      deliverables: {
        fr: [
          "Style Guide et Design System.",
          "Maquette desktop — 1440 × 900.",
          "Maquette mobile — 390 × 844.",
          "Prototype interactif.",
          "Direction artistique crème et terracotta.",
        ],
        en: [
          "Style Guide and Design System.",
          "Desktop mockup — 1440 × 900.",
          "Mobile mockup — 390 × 844.",
          "Interactive prototype.",
          "Cream and terracotta art direction.",
        ],
      },
      missions: {
        fr: ["Style Guide", "Design System", "Maquettes desktop et mobile", "Prototype interactif"],
        en: ["Style Guide", "Design System", "Desktop and mobile mockups", "Interactive prototype"],
      },
      tools: { fr: ["Figma"], en: ["Figma"] },
    },
    gallery: [image(inaLogo, "Logo INA Store", "INA Store logo")],
    attachments: [
      document(inaDesktop, "Maquette desktop (PDF)", "Desktop mockup (PDF)"),
      document(inaMobile, "Maquette mobile (PDF)", "Mobile mockup (PDF)"),
    ],
  },
  {
    slug: "yaay-clip",
    name: "YAAY Clip",
    number: "03",
    categories: ["audiovisual"],
    category: localized("Création audiovisuelle", "Audiovisual creation"),
    details: {
      summary: localized(
        "Recréation audiovisuelle réalisée en équipe de six. J’ai assuré le cadrage et le montage vidéo.",
        "An audiovisual recreation made by a six-person team. I handled framing and video editing.",
      ),
      detailIntro: localized(
        "Reproduction collective du clip « YAAY » d’Ashs The Best feat. Souleymane Faye, réalisée par une équipe de six personnes.",
        "A team recreation of the “YAAY” music video by Ashs The Best feat. Souleymane Faye, produced by a team of six.",
      ),
      context: localized(
        "Projet collectif de reproduction audiovisuelle du clip « YAAY » d’Ashs The Best feat. Souleymane Faye.",
        "A collaborative audiovisual recreation of the “YAAY” music video by Ashs The Best feat. Souleymane Faye.",
      ),
      objective: localized(
        "Reproduire le clip en équipe et retrouver une ambiance visuelle ancienne par le travail de colorimétrie.",
        "Recreate the video as a team and evoke an older visual atmosphere through color grading.",
      ),
      role: localized(
        "Ma contribution personnelle : cadrage et montage vidéo sur Adobe Premiere Pro.",
        "My personal contribution: camera operation and video editing in Adobe Premiere Pro.",
      ),
      collaboration: localized(
        "Projet collectif de six personnes. L’habillage et le sous-titrage font partie du travail collectif.",
        "A six-person team project. The team work also included graphics and subtitles.",
      ),
      approach: {
        fr: [
          "Structurer la reproduction en 10 séquences.",
          "Assurer le cadrage et le montage sur Adobe Premiere Pro.",
          "Travailler la colorimétrie pour retrouver une ambiance visuelle ancienne.",
          "Le travail collectif comprend également l’habillage et le sous-titrage.",
          "Réalisation en moins d’une semaine.",
        ],
        en: [
          "Structure the recreation into 10 sequences.",
          "Handle camera operation and editing in Adobe Premiere Pro.",
          "Grade the color to evoke an older visual atmosphere.",
          "The team also created the graphics and subtitles.",
          "Completed in less than a week.",
        ],
      },
      deliverables: {
        fr: [
          "Reproduction vidéo finale : 3 min 54 s.",
          "Affiche de sortie du clip disponible dans les ressources.",
        ],
        en: [
          "Final video recreation: 3 min 54 sec.",
          "Release poster available in the project assets.",
        ],
      },
      results: localized(
        "Version finale de 3 min 54 s, composée de 10 séquences et réalisée en moins d’une semaine.",
        "A 3 min 54 sec final version, made up of 10 sequences and completed in less than a week.",
      ),
      missions: {
        fr: ["Cadrage", "Montage vidéo sur Adobe Premiere Pro", "Colorimétrie"],
        en: ["Camera operation", "Video editing in Adobe Premiere Pro", "Color grading"],
      },
      tools: { fr: ["Premiere Pro"], en: ["Premiere Pro"] },
    },
    gallery: [image(yaayPoster, "Affiche du projet YAAY Clip", "YAAY Clip project poster")],
    attachments: [],
  },
  {
    slug: "welcome-tech-deal",
    name: "WELCOME / TECH-DEAL",
    number: "04",
    categories: ["identity"],
    category: localized("Identité visuelle", "Visual identity"),
    details: {
      detailIntro: localized(
        "Projet collectif développé dans le cadre des JOJ Dakar 2026 : conception d’une solution numérique web et mobile avec des outils d’intelligence artificielle et de collaboration.",
        "A collaborative project developed for the Dakar 2026 Youth Olympic Games: designing a web and mobile digital solution with AI and collaboration tools.",
      ),
      summary: localized(
        "Projet collectif WELCOME / TECH-DEAL. Ma contribution porte sur l’identité visuelle et la charte graphique de TECH-DEAL.",
        "A collaborative WELCOME / TECH-DEAL project. My contribution was the TECH-DEAL visual identity and visual guidelines.",
      ),
      context: localized(
        "Projet collectif dans le cadre des JOJ Dakar 2026.",
        "A collaborative project within the Dakar 2026 Youth Olympic Games context.",
      ),
      objective: localized(
        "Concevoir une solution numérique web et mobile pour le projet WELCOME / JOJ GAMEFLOW / TECH-DEAL.",
        "Design a web and mobile digital solution for the WELCOME / JOJ GAMEFLOW / TECH-DEAL project.",
      ),
      role: localized(
        "Ma contribution : création de l’identité visuelle complète, charte graphique, brand guidelines et maquette de l’application sur Figma.",
        "My contribution: complete visual identity, visual guidelines, brand guidelines, and the application mockup in Figma.",
      ),
      collaboration: localized(
        "Projet collectif. Les outils collaboratifs utilisés étaient Trello, Jira, ClickUp, Monday.com et Miro.",
        "Collaborative project. The collaboration tools used were Trello, Jira, ClickUp, Monday.com, and Miro.",
      ),
      approach: {
        fr: [
          "Le travail collectif visait une solution numérique web et mobile, avec l’appui d’outils d’intelligence artificielle et collaboratifs.",
          "Ma contribution personnelle a porté sur l’identité visuelle, la charte graphique, le brand guidelines et la maquette de l’application sur Figma.",
        ],
        en: [
          "The team worked on a web and mobile digital solution with AI and collaboration tools.",
          "My personal contribution covered the visual identity, visual guidelines, brand guidelines, and the app mockup in Figma.",
        ],
      },
      deliverables: {
        fr: [
          "Identité visuelle et charte graphique de TECH-DEAL.",
          "Brand guidelines.",
          "Maquettes de l’application JOJ GAMEFLOW disponibles dans les ressources.",
        ],
        en: [
          "TECH-DEAL visual identity and visual guidelines.",
          "Brand guidelines.",
          "JOJ GAMEFLOW application mockups available in the project assets.",
        ],
      },
      missions: {
        fr: [
          "Identité visuelle complète",
          "Charte graphique et brand guidelines",
          "Maquette de l’application sur Figma",
        ],
        en: [
          "Complete visual identity",
          "Visual guidelines and brand guidelines",
          "Application mockup in Figma",
        ],
      },
      tools: {
        fr: ["Figma", "Trello", "Jira", "ClickUp", "Monday.com", "Miro"],
        en: ["Figma", "Trello", "Jira", "ClickUp", "Monday.com", "Miro"],
      },
    },
    gallery: [
      image(techDealLogo, "Logo TECH-DEAL", "TECH-DEAL logo"),
      image(gameFlowSplash, "Écran d’accueil de JOJ GAMEFLOW", "JOJ GAMEFLOW home screen"),
      image(gameFlowMap, "Écran cartographique de JOJ GAMEFLOW", "JOJ GAMEFLOW map screen"),
      image(gameFlowLogo, "Signe graphique JOJ GAMEFLOW", "JOJ GAMEFLOW graphic mark"),
      image(
        gameFlowAppScreens,
        "Maquettes de l’application JOJ GAMEFLOW",
        "JOJ GAMEFLOW app mockups",
      ),
      image(gameFlowLogin, "Écran de connexion JOJ GAMEFLOW", "JOJ GAMEFLOW login screen"),
      image(
        gameFlowLoginAlt,
        "Déclinaison de l’écran de connexion JOJ GAMEFLOW",
        "JOJ GAMEFLOW login screen variation",
      ),
    ],
    attachments: [],
  },
  {
    slug: "joj-gameflow",
    name: "JOJ GAMEFLOW",
    number: "05",
    categories: ["identity", "ui-ux"],
    category: localized("Identité visuelle · UI/UX", "Visual identity · UI/UX"),
    details: {
      summary: localized(
        "Projet individuel : identité visuelle et maquette d’application GameFlow pour les JOJ.",
        "An individual project: visual identity and GameFlow app mockups for the Youth Olympic Games.",
      ),
      detailIntro: localized(
        "JOJ GAMEFLOW est le volet application du projet collectif WELCOME / JOJ GAMEFLOW / TECH-DEAL, développé dans le cadre des JOJ Dakar 2026.",
        "JOJ GAMEFLOW is the app strand of the collaborative WELCOME / JOJ GAMEFLOW / TECH-DEAL project, developed for Dakar 2026.",
      ),
      context: localized(
        "Projet collectif numérique dans le cadre des JOJ Dakar 2026.",
        "A collaborative digital project for the Dakar 2026 Youth Olympic Games.",
      ),
      objective: localized(
        "Contribuer à la conception de la solution web et mobile JOJ GAMEFLOW.",
        "Contribute to the design of the JOJ GAMEFLOW web and mobile solution.",
      ),
      role: localized(
        "Ma contribution au projet : identité visuelle, charte graphique, brand guidelines et maquette de l’application sur Figma.",
        "My contribution to the project: visual identity, visual guidelines, brand guidelines, and the application mockup in Figma.",
      ),
      collaboration: localized(
        "Projet collectif avec des outils d’intelligence artificielle et de collaboration. Les outils collaboratifs documentés sont Trello, Jira, ClickUp, Monday.com et Miro.",
        "A collaborative project using AI and collaboration tools. The documented collaboration tools are Trello, Jira, ClickUp, Monday.com, and Miro.",
      ),
      approach: {
        fr: [
          "Concevoir les écrans de la solution web et mobile.",
          "Organiser la cohérence de l’identité et de l’interface.",
          "Contribuer à la maquette de l’application dans Figma.",
        ],
        en: [
          "Design screens for the web and mobile solution.",
          "Maintain consistency between the identity and the interface.",
          "Contribute to the application mockup in Figma.",
        ],
      },
      deliverables: {
        fr: [
          "Écrans de connexion et maquettes d’application.",
          "Écran d’accueil et écran cartographique.",
          "Identité visuelle JOJ GAMEFLOW.",
        ],
        en: [
          "Login screens and app mockups.",
          "Home and map screens.",
          "JOJ GAMEFLOW visual identity.",
        ],
      },
      missions: {
        fr: [
          "Identité visuelle",
          "Charte graphique et brand guidelines",
          "Maquette de l’application sur Figma",
        ],
        en: [
          "Visual identity",
          "Visual guidelines and brand guidelines",
          "Application mockup in Figma",
        ],
      },
      tools: {
        fr: ["Figma", "Trello", "Jira", "ClickUp", "Monday.com", "Miro"],
        en: ["Figma", "Trello", "Jira", "ClickUp", "Monday.com", "Miro"],
      },
    },
    gallery: [
      image(
        gameFlowSplash,
        "Écran d’accueil de l’application GameFlow",
        "GameFlow app home screen",
      ),
      image(gameFlowMap, "Écran cartographique de GameFlow", "GameFlow map screen"),
      image(gameFlowLogo, "Signe graphique GameFlow", "GameFlow graphic mark"),
      image(gameFlowAppScreens, "Maquettes de l’application GameFlow", "GameFlow app mockups"),
      image(gameFlowLogin, "Écran de connexion GameFlow", "GameFlow login screen"),
      image(
        gameFlowLoginAlt,
        "Déclinaison de l’écran de connexion GameFlow",
        "GameFlow login screen variation",
      ),
    ],
    attachments: [],
  },
  {
    slug: "tok-tok",
    name: "TOK TOK",
    number: "06",
    categories: ["identity"],
    category: localized("Identité visuelle", "Visual identity"),
    details: {
      summary: localized(
        "Un projet d’identité visuelle pour TOK TOK, présenté à travers ses déclinaisons de logo.",
        "A TOK TOK visual identity project presented through logo variations.",
      ),
      detailIntro: localized(
        "Les ressources disponibles pour TOK TOK présentent deux déclinaisons du logo, une carte de visite et une signature e-mail.",
        "The available TOK TOK assets include two logo variations, a business card, and an email signature.",
      ),
      context: localized(
        "Projet d’identité visuelle TOK TOK.",
        "A TOK TOK visual identity project.",
      ),
      objective: localized(
        "Créer une identité visuelle pour TOK TOK.",
        "Create a visual identity for TOK TOK.",
      ),
      role: localized("Projet d’identité visuelle.", "Visual identity project."),
      missions: { fr: ["Création et déclinaison du logo"], en: ["Logo creation and variations"] },
      deliverables: {
        fr: ["Deux déclinaisons du logo.", "Carte de visite TOK TOK.", "Signature e-mail TOK TOK."],
        en: ["Two logo variations.", "TOK TOK business card.", "TOK TOK email signature."],
      },
      tools: { fr: [], en: [] },
    },
    gallery: [
      image(tokTokLogoLight, "Déclinaison claire du logo TOK TOK", "Light TOK TOK logo variation"),
      image(tokTokLogoDark, "Déclinaison sombre du logo TOK TOK", "Dark TOK TOK logo variation"),
      image(tokTokBusinessCard, "Carte de visite TOK TOK", "TOK TOK business card"),
      image(tokTokSignature, "Signature e-mail TOK TOK", "TOK TOK email signature"),
    ],
    attachments: [],
  },
  {
    slug: "xelcom",
    name: "XEL’COM",
    number: "07",
    categories: ["community"],
    category: localized("Communication digitale", "Digital communication"),
    details: {
      summary: localized(
        "Une expérience de communication digitale couvrant l’animation éditoriale, la création de contenus et le suivi des indicateurs.",
        "Digital communication work covering editorial planning, content creation and performance tracking.",
      ),
      detailIntro: localized(
        "Projet de community management centré sur l’organisation éditoriale et le suivi des performances de XEL’COM.",
        "A community management project focused on XEL’COM’s editorial planning and performance tracking.",
      ),
      context: localized(
        "Projet de community management pour XEL’COM.",
        "A community management project for XEL’COM.",
      ),
      objective: localized(
        "Structurer la communication éditoriale et suivre la performance des contenus.",
        "Structure editorial communication and track content performance.",
      ),
      role: localized(
        "Community management : ligne éditoriale, planification, stratégie et suivi des indicateurs.",
        "Community management: editorial direction, planning, strategy, and performance tracking.",
      ),
      approach: {
        fr: [
          "Élaborer la ligne éditoriale et définir les piliers de contenu.",
          "Créer le calendrier éditorial.",
          "Réfléchir aux stratégies de growth hacking.",
          "Suivre les performances, le reporting et les KPI.",
        ],
        en: [
          "Develop the editorial direction and define content pillars.",
          "Create the editorial calendar.",
          "Explore growth-hacking strategies.",
          "Track performance, reporting, and KPIs.",
        ],
      },
      deliverables: {
        fr: [
          "Ligne éditoriale et piliers de contenu.",
          "Calendrier éditorial.",
          "Suivi des performances, reporting et KPI.",
        ],
        en: [
          "Editorial direction and content pillars.",
          "Editorial calendar.",
          "Performance tracking, reporting, and KPIs.",
        ],
      },
      missions: {
        fr: [
          "Ligne éditoriale",
          "Calendrier éditorial",
          "Growth hacking",
          "Reporting et suivi des KPI",
        ],
        en: [
          "Editorial direction",
          "Editorial calendar",
          "Growth hacking",
          "Reporting and KPI tracking",
        ],
      },
      tools: { fr: [], en: [] },
    },
    gallery: [
      image(xelcomFlyer, "Visuel de communication XEL’COM", "XEL’COM communication artwork"),
      image(xelcomBanner, "Bannière LinkedIn XEL’COM", "XEL’COM LinkedIn banner"),
    ],
    attachments: [],
  },
  {
    slug: "autres-creations-graphiques",
    name: "Autres créations graphiques",
    number: "08",
    categories: ["graphic"],
    category: localized("Affiches · édition · supports", "Posters · editorial · collateral"),
    details: {
      summary: localized(
        "Une sélection d’affiches, de brochures, de kakemonos et d’études graphiques issues des ressources disponibles.",
        "A selection of posters, brochures, a kakemono and graphic studies from the available materials.",
      ),
      role: localized("Sélection de créations graphiques.", "Selection of graphic design work."),
      missions: {
        fr: [
          "Affiches et visuels de communication",
          "Brochures et supports imprimés",
          "Logos de marques présentés comme références visuelles, pas comme des identités créées pour ces marques",
        ],
        en: [
          "Posters and communication artwork",
          "Brochures and print collateral",
          "Existing brand marks are shown as visual references, not as identities created for those brands",
        ],
      },
      tools: { fr: [], en: [] },
    },
    gallery: [
      image(birthdayPoster, "Affiche événementielle", "Event poster"),
      image(worldCupPoster, "Affiche autour de la Coupe du monde", "World Cup themed poster"),
      image(octoberPoster, "Affiche Octobre rose", "Pink October poster"),
      image(spritePoster, "Affiche Sprite", "Sprite poster"),
      image(brochureOne, "Brochure — première vue", "Brochure — first view"),
      image(brochureTwo, "Brochure — deuxième vue", "Brochure — second view"),
      image(brochureMockup, "Mise en situation de brochure", "Brochure mockup"),
      image(mockupBrochure, "Mockup de brochure", "Brochure mockup"),
      image(kakemonoMockup, "Mockup de kakemono", "Kakemono mockup"),
      image(adidas, "Étude graphique — Adidas", "Graphic study — Adidas"),
      image(airbnb, "Étude graphique — Airbnb", "Graphic study — Airbnb"),
      image(bp, "Étude graphique — BP", "Graphic study — BP"),
      image(starbucks, "Étude graphique — Starbucks", "Graphic study — Starbucks"),
      image(twitter, "Étude graphique — Twitter", "Graphic study — Twitter"),
      image(mastercard, "Étude graphique — Mastercard", "Graphic study — Mastercard"),
      image(mozilla, "Étude graphique — Mozilla", "Graphic study — Mozilla"),
    ],
    attachments: [],
  },
  {
    slug: "reproductions-graphiques",
    name: "Reproductions graphiques",
    number: "09",
    categories: ["reproduction"],
    category: localized("Exercices de reproduction", "Reproduction exercises"),
    details: {
      summary: localized(
        "Des exercices de reproduction graphique autour de Jungle, KFC, Nike et restaurant. Ces visuels ne sont pas présentés comme des commandes clients.",
        "Graphic reproduction exercises based on Jungle, KFC, Nike and restaurant artwork. These are not presented as client commissions.",
      ),
      context: localized("Exercices de reproduction graphique.", "Graphic reproduction exercises."),
      objective: localized(
        "Étudier et reproduire des compositions graphiques existantes dans un cadre d’exercice.",
        "Study and reproduce existing graphic compositions as exercises.",
      ),
      role: localized(
        "Réalisation d’exercices de reproduction graphique — pas de commande client revendiquée.",
        "Created graphic reproduction exercises — no client commission is claimed.",
      ),
      missions: {
        fr: ["Reproductions graphiques : Jungle, KFC, Nike et restaurant"],
        en: ["Graphic reproductions: Jungle, KFC, Nike and restaurant"],
      },
      tools: { fr: [], en: [] },
    },
    gallery: [
      image(junglePoster, "Exercice de reproduction — Jungle", "Reproduction exercise — Jungle"),
      image(kfcPoster, "Exercice de reproduction — KFC", "Reproduction exercise — KFC"),
      image(nikePoster, "Exercice de reproduction — Nike", "Reproduction exercise — Nike"),
      image(
        restaurantPoster,
        "Exercice de reproduction — restaurant",
        "Reproduction exercise — restaurant",
      ),
    ],
    attachments: [],
  },
];

export function portfolioHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} — Mame Diarra DIAKHATÉ | SAWĀD` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} — Mame Diarra DIAKHATÉ | SAWĀD` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}
