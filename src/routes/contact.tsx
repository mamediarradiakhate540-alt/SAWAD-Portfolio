import { createFileRoute } from '@tanstack/react-router';
import { ContactPage } from '@/components/portfolio/pages';
import { portfolioHead } from '@/lib/portfolio';
export const Route = createFileRoute('/contact')({ head: () => portfolioHead('Contact', 'Contacter Mame Diarra DIAKHATÉ au sujet d’un projet, d’une opportunité ou d’une collaboration.'), component: ContactPage });
