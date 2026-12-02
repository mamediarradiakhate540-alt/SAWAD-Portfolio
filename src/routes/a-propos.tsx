import { createFileRoute } from '@tanstack/react-router';
import { AboutPage } from '@/components/portfolio/pages';
import { portfolioHead } from '@/lib/portfolio';
export const Route = createFileRoute('/a-propos')({ head: () => portfolioHead('À propos', 'Découvrez Mame Diarra DIAKHATÉ, référente digitale, sa formation à Orange Digital Center et à l’ISFAD-UCAD, et son univers créatif SAWĀD.'), component: AboutPage });
