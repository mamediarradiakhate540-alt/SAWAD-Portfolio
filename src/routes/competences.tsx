import { createFileRoute } from '@tanstack/react-router';
import { SkillsPage } from '@/components/portfolio/pages';
import { portfolioHead } from '@/lib/portfolio';
export const Route = createFileRoute('/competences')({ head: () => portfolioHead('Compétences', 'Les compétences digitales et multimédia de Mame Diarra DIAKHATÉ : communication, gestion de projet, outils collaboratifs, UI/UX, design graphique et audiovisuel.'), component: SkillsPage });
