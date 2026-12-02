import heroImage from "@/assets/Banniére.png";
import cv from "@/assets/CV_2026-11-14_Mame Diarra_Diakhate.pdf";
import footerLogo from "@/assets/identity/Sawad.png";
import logo from "@/assets/identity/LOGO SAWAD 02-01.png";
import portrait from "@/assets/profile/Mon photo profesionnelle.jpeg";
import { portfolioContact, projectFilters, socialProfiles } from "@/lib/portfolio";
import { portfolioContent } from "@/lib/portfolio-content";
import type { PortfolioCmsDocument } from "@/lib/portfolio-cms-types";

export const defaultPortfolioCmsDocument: PortfolioCmsDocument = {
  pages: portfolioContent,
  site: {
    brandName: "SAWĀD",
    media: {
      logo,
      footerLogo,
      favicon: "/favicon.png",
      heroImage,
      portrait,
      cv,
    },
    seo: {
      title: {
        fr: "Mame Diarra DIAKHATÉ — Portfolio | SAWĀD",
        en: "Mame Diarra DIAKHATÉ — Portfolio | SAWĀD",
      },
      description: {
        fr: "Portfolio personnel de Mame Diarra DIAKHATÉ en design graphique, UI/UX et création audiovisuelle. SAWĀD est son identité créative.",
        en: "Portfolio personnel de Mame Diarra DIAKHATÉ en design graphique, UI/UX et création audiovisuelle. SAWĀD est son identité créative.",
      },
      author: "Mame Diarra DIAKHATÉ",
    },
    contact: {
      email: portfolioContact.email,
      whatsappNumber: portfolioContact.whatsappNumber,
      formEndpoint: "https://formspree.io/f/maeozpke",
    },
    socialProfiles: socialProfiles.map((profile) => ({ ...profile, is_active: true })),
    projectFilters: projectFilters.map((filter) => ({ ...filter, is_active: true })),
  },
};

export function clonePortfolioCmsDocument(
  document: PortfolioCmsDocument = defaultPortfolioCmsDocument,
): PortfolioCmsDocument {
  return structuredClone(document);
}
