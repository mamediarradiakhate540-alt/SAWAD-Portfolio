import type { Language } from './portfolio';

export type NavigationId = 'home' | 'about' | 'skills' | 'projects' | 'background' | 'contact';

interface SkillGroup {
  title: string;
  skills: string[];
}

interface ToolEntry {
  name: string;
  mark: string;
}

interface EducationItem {
  title: string;
  detail: string;
}

interface PortfolioPageContent {
  navigation: Record<NavigationId, string>;
  imageViewer: {
    instructions: string;
    reset: string;
  };
  footer: {
    overline: string;
    heading: string;
    description: string;
    signature: string;
    navigationTitle: string;
    about: string;
    contact: string;
    backToTop: string;
  };
  home: {
    firstName: string;
    lastName: string;
    role: string;
    introduction: string;
    signature: string;
    photoAlt: string;
    projectsCta: string;
    contactCta: string;
    cvViewCta: string;
    cvCta: string;
    cvViewerTitle: string;
    cvViewerDescription: string;
    introEyebrow: string;
    introTitle: string;
    introMutedTitle: string;
    introBody: string;
    aboutLink: string;
    selectionEyebrow: string;
    selectionTitle: string;
    allProjects: string;
    skillsEyebrow: string;
  };
  about: {
    eyebrow: string;
    title: string;
    paragraphs: string[];
    signatureLabel: string;
    photoAlt: string;
    photoCaption: string;
    contactCta: string;
  };
  skills: {
    eyebrow: string;
    title: string;
    introduction: string;
    groups: SkillGroup[];
    toolsHeading: string;
    tools: ToolEntry[];
    toolsMore: string;
  };
  projects: {
    eyebrow: string;
    title: string;
    introduction: string;
    editorialNote: string;
    discover: string;
    roleLabel: string;
    toolsLabel: string;
  };
  detail: {
    projectHeading: string;
    back: string;
    context: string;
    objective: string;
    problem: string;
    role: string;
    collaboration: string;
    missions: string;
    approach: string;
    tools: string;
    toolsEmpty: string;
    deliverables: string;
    results: string;
    toComplete: string;
    gallery: string;
    documents: string;
    nextProject: string;
    openDocument: string;
  };
  background: {
    eyebrow: string;
    title: string;
    introduction: string;
    educationHeading: string;
    trainingHeading: string;
    education: EducationItem[];
    additionalTraining: EducationItem[];
    practiceHeading: string;
    practiceDescription: string;
    pendingNote: string;
  };
  contact: {
    eyebrow: string;
    title: string;
    introduction: string;
    emailLabel: string;
    socialLabel: string;
    formName: string;
    formEmail: string;
    formSubject: string;
    formSubjectPlaceholder: string;
    formMessage: string;
    formNamePlaceholder: string;
    formMessagePlaceholder: string;
    formTitle: string;
    formIntroduction: string;
    formSubmitButton: string;
    formSending: string;
    formSent: string;
    formError: string;
  };
}

export const portfolioContent: Record<Language, PortfolioPageContent> = {
  fr: {
    navigation: { home: 'Accueil', about: 'À propos', skills: 'Compétences', projects: 'Projets', background: 'Formation', contact: 'Contact' },
    imageViewer: {
      instructions: 'Faites glisser pour explorer l’image. Utilisez les flèches du clavier pour la déplacer et Début pour réinitialiser.',
      reset: 'Réinitialiser la position de l’image',
    },
    footer: {
      overline: 'SAWĀD · PORTFOLIO',
      heading: 'Un projet numérique à faire avancer ?',
      description: 'Référente digitale, je relie communication, gestion de projet et création numérique.',
      signature: 'La créativité naît dans la profondeur.',
      navigationTitle: 'Explorer',
      about: 'À propos',
      contact: 'Contact',
      backToTop: 'Retour en haut',
    },
    home: {
      firstName: 'Mame Diarra',
      lastName: 'DIAKHATÉ',
      role: 'Référente digitale',
      introduction: 'Je relie coordination digitale et création pour faire avancer les projets numériques.',
      signature: 'La créativité naît dans la profondeur.',
      photoAlt: 'Portrait professionnel de Mame Diarra DIAKHATÉ',
      projectsCta: 'Découvrir mes projets',
      contactCta: 'Me contacter',
      cvViewCta: 'Consulter mon CV',
      cvCta: 'Télécharger mon CV',
      cvViewerTitle: 'Mon CV',
      cvViewerDescription: 'Utilisez les commandes du lecteur PDF pour parcourir les pages et ajuster le zoom.',
      introEyebrow: '01 · MON APPROCHE',
      introTitle: 'Une approche transversale du numérique.',
      introMutedTitle: 'De la coordination à la création.',
      introBody: 'J’aborde les projets à partir de leurs besoins, en reliant communication digitale, gestion de projet et outils collaboratifs. Ma formation en Référent Digital à l’Orange Digital Center et mes études en Ingénierie Multimédia à l’Université Cheikh Anta Diop de Dakar (ISFAD-UCAD) sont deux parcours distincts qui nourrissent cette approche. Je mobilise aussi des compétences en design, UI/UX et audiovisuel, et m’intéresse aux solutions numériques et aux nouvelles technologies.',
      aboutLink: 'En savoir plus sur mon approche',
      selectionEyebrow: '02 · PROJETS SÉLECTIONNÉS',
      selectionTitle: 'Une sélection de réalisations.',
      allProjects: 'Tous les projets',
      skillsEyebrow: '03 · DOMAINES DE PRATIQUE',
    },
    about: {
      eyebrow: 'À PROPOS',
      title: 'Une approche transversale du numérique.',
      paragraphs: [
        'Je suis Mame Diarra DIAKHATÉ, référente digitale. Mon parcours comprend une formation en Référent Digital à l’Orange Digital Center et, distinctement, des études en Ingénierie Multimédia à l’Université Cheikh Anta Diop de Dakar (ISFAD-UCAD).',
        'J’aborde les projets en partant de leurs besoins et de leurs objectifs, puis en mobilisant communication digitale, gestion de projet et outils collaboratifs. Je souhaite contribuer à des projets numériques en faisant dialoguer ces compétences.',
        'Le design graphique, l’UI/UX, l’audiovisuel, le montage vidéo, le motion design et le community management complètent mon profil. Je m’intéresse aux solutions numériques et aux nouvelles technologies.',
        'SAWĀD est mon univers créatif et ma signature artistique. Il rassemble ces disciplines autour d’une même intention : « La créativité naît dans la profondeur. »',
      ],
      signatureLabel: 'MON UNIVERS CRÉATIF',
      photoAlt: 'Portrait professionnel de Mame Diarra DIAKHATÉ',
      photoCaption: 'Mame Diarra DIAKHATÉ',
      contactCta: 'Échanger autour d’un projet',
    },
    skills: {
      eyebrow: 'COMPÉTENCES',
      title: 'Compétences digitales et multimédia.',
      introduction: 'Mon profil associe compétences numériques, communication et gestion de projet à la création multimédia.',
      groups: [
        { title: 'Compétences digitales et gestion de projet', skills: ['Compétences numériques', 'Gestion de projet', 'Outils collaboratifs', 'Marketing digital', 'Initiation à l’intelligence artificielle'] },
        { title: 'Communication digitale', skills: ['Community management', 'Ligne éditoriale', 'Calendrier éditorial', 'Création de contenus', 'Reporting et KPI'] },
        { title: 'UI/UX Design', skills: ['Conception d’interfaces', 'Wireframes', 'Maquettes', 'Prototypage', 'Design system'] },
        { title: 'Audiovisuel', skills: ['Montage vidéo', 'Cadrage', 'Habillage vidéo', 'Sous-titrage', 'Storyboard'] },
        { title: 'Design graphique', skills: ['Identité visuelle', 'Création de logos', 'Affiches et flyers', 'Brochures et kakemonos', 'Mise en page', 'Illustration vectorielle'] },
        { title: 'Motion design', skills: ['Animation graphique', 'Animation typographique'] },
      ],
      toolsHeading: 'Outils',
      tools: [
        { name: 'Figma', mark: 'Fi' },
        { name: 'Adobe Illustrator', mark: 'Ai' },
        { name: 'Photoshop', mark: 'Ps' },
        { name: 'Premiere Pro', mark: 'Pr' },
        { name: 'After Effects', mark: 'Ae' },
        { name: 'CapCut', mark: 'Cc' },
        { name: 'DaVinci Resolve', mark: 'DR' },
        { name: 'Jira', mark: 'Ji' },
        { name: 'Trello', mark: 'Tr' },
        { name: 'Meta Business Suite', mark: 'Mb' },
        { name: 'Microsoft Office', mark: 'MO' },
        { name: 'ChatGPT', mark: 'GPT' },
        { name: 'Claude', mark: 'Cl' },
      ],
      toolsMore: 'Et bien d’autres outils utilisés selon les projets.',
    },
    projects: {
      eyebrow: 'PORTFOLIO',
      title: 'Projets numériques et multimédia.',
      introduction: 'Parcourez des projets d’UI/UX, d’identité visuelle, d’audiovisuel et de communication digitale, ainsi que des exercices de reproduction clairement identifiés.',
      editorialNote: 'Les contextes, objectifs ou outils non documentés sont signalés comme à préciser. Les exercices de reproduction ne sont pas présentés comme des commandes clients.',
      discover: 'Découvrir le projet',
      roleLabel: 'Mon rôle',
      toolsLabel: 'Outils',
    },
    detail: {
      projectHeading: 'Le projet',
      back: 'Retour aux projets',
      context: 'Contexte',
      objective: 'Objectif',
      problem: 'Problématique',
      role: 'Mon rôle',
      collaboration: 'Collaboration',
      missions: 'Missions réalisées',
      approach: 'Démarche',
      tools: 'Outils utilisés',
      toolsEmpty: 'Aucun outil précis n’est renseigné pour ce projet.',
      deliverables: 'Livrables et réalisations',
      results: 'Résultats et apprentissages',
      toComplete: 'Information à préciser',
      gallery: 'Galerie des réalisations',
      documents: 'Documents et médias',
      nextProject: 'Projet suivant',
      openDocument: 'Ouvrir le fichier',
    },
    background: {
      eyebrow: 'FORMATION',
      title: 'Formation digitale et multimédia.',
      introduction: 'J’ai suivi une formation en Référent Digital à l’Orange Digital Center. J’ai également étudié l’Ingénierie Multimédia à l’Université Cheikh Anta Diop de Dakar (ISFAD-UCAD).',
      educationHeading: 'Formation académique',
      trainingHeading: 'Orange Digital Center (ODC)',
      education: [
        { title: 'BTS en Ingénierie Multimédia', detail: 'Université Cheikh Anta Diop de Dakar (ISFAD-UCAD) · Mention Très Bien · Bases en design, motion design, audiovisuel, montage vidéo et community management.' },
        { title: 'Baccalauréat série L-AR', detail: '2023 · Mention Bien' },
      ],
      additionalTraining: [
        { title: 'Formation en Référent Digital', detail: 'Communication digitale, marketing digital, gestion de projet, outils collaboratifs, intelligence artificielle et compétences numériques.' },
      ],
      practiceHeading: 'Compétences mises en pratique',
      practiceDescription: 'Les projets du portfolio illustrent mes pratiques en identité visuelle, UI/UX, audiovisuel et communication digitale, avec les rôles précisés dans chaque fiche.',
      pendingNote: 'Les dates de formation à l’ODC et à l’ISFAD-UCAD, ainsi que les projets réalisés spécifiquement dans le cadre de l’ODC, restent à préciser.',
    },
    contact: {
      eyebrow: 'CONTACT',
      title: 'Parlons de votre projet.',
      introduction: 'Pour une collaboration, une opportunité ou une question sur mon travail, vous pouvez préparer un message ici.',
      emailLabel: 'EMAIL PROFESSIONNEL',
      socialLabel: 'RÉSEAUX & CONTACT',
      formName: 'Votre nom',
      formEmail: 'Votre email',
      formSubject: 'Sujet',
      formSubjectPlaceholder: 'Ex. demande de collaboration',
      formMessage: 'Votre message',
      formNamePlaceholder: 'Nom et prénom',
      formMessagePlaceholder: 'Parlez-moi de votre projet…',
      formTitle: 'Écrivez-moi',
      formIntroduction: 'Présentez brièvement votre demande.',
      formSubmitButton: 'Envoyer le message',
      formSending: 'Envoi en cours…',
      formSent: "Votre message a bien été envoyé. Merci de m'avoir contactée !",
      formError: 'Une erreur est survenue lors de l’envoi. Veuillez réessayer.',
    },
  },
  en: {
    navigation: { home: 'Home', about: 'About', skills: 'Skills', projects: 'Projects', background: 'Education', contact: 'Contact' },
    imageViewer: {
      instructions: 'Drag to explore the image. Use the arrow keys to pan and Home to reset.',
      reset: 'Reset image position',
    },
    footer: {
      overline: 'SAWĀD · PORTFOLIO',
      heading: 'A digital project to move forward?',
      description: 'Digital coordinator connecting communication, project management and digital creation.',
      signature: 'Creativity is born in depth.',
      navigationTitle: 'Explore',
      about: 'About',
      contact: 'Contact',
      backToTop: 'Back to top',
    },
    home: {
      firstName: 'Mame Diarra',
      lastName: 'DIAKHATÉ',
      role: 'Digital Coordinator',
      introduction: 'I connect digital coordination and creative thinking to move digital projects forward.',
      signature: 'Creativity is born in depth.',
      photoAlt: 'Professional portrait of Mame Diarra DIAKHATÉ',
      projectsCta: 'Explore my projects',
      contactCta: 'Contact me',
      cvViewCta: 'View my CV',
      cvCta: 'Download my CV',
      cvViewerTitle: 'My CV',
      cvViewerDescription: 'Use the PDF viewer controls to browse pages and adjust the zoom.',
      introEyebrow: '01 · MY APPROACH',
      introTitle: 'A transversal approach to digital projects.',
      introMutedTitle: 'From coordination to creation.',
      introBody: 'I approach projects by understanding their needs and connecting digital communication, project management and collaborative tools. My Digital Referent training at Orange Digital Center and my Multimedia Engineering studies at Cheikh Anta Diop University of Dakar (ISFAD-UCAD) are distinct paths that inform this approach. I also draw on skills in design, UI/UX and audiovisual work, and am interested in digital solutions and new technologies.',
      aboutLink: 'Learn more about my approach',
      selectionEyebrow: '02 · SELECTED PROJECTS',
      selectionTitle: 'A selection of work.',
      allProjects: 'All projects',
      skillsEyebrow: '03 · AREAS OF PRACTICE',
    },
    about: {
      eyebrow: 'ABOUT',
      title: 'A transversal approach to digital projects.',
      paragraphs: [
        'I am Mame Diarra DIAKHATÉ, a digital coordinator. My education includes Digital Referent training at Orange Digital Center and, separately, Multimedia Engineering studies at Cheikh Anta Diop University of Dakar (ISFAD-UCAD).',
        'I approach projects by considering their needs and goals, then bringing together digital communication, project management and collaborative tools. I aim to contribute to digital projects by connecting these areas.',
        'Graphic design, UI/UX, audiovisual work, video editing, motion design and community management complement my profile. I am interested in digital solutions and new technologies.',
        'SAWĀD is my creative world and artistic signature. It brings these disciplines together around one intention: “Creativity is born in depth.”',
      ],
      signatureLabel: 'MY CREATIVE WORLD',
      photoAlt: 'Professional portrait of Mame Diarra DIAKHATÉ',
      photoCaption: 'Mame Diarra DIAKHATÉ',
      contactCta: 'Discuss a project',
    },
    skills: {
      eyebrow: 'SKILLS',
      title: 'Digital and multimedia skills.',
      introduction: 'My profile combines digital skills, communication and project management with multimedia creation.',
      groups: [
        { title: 'Digital skills and project management', skills: ['Digital skills', 'Project management', 'Collaborative tools', 'Digital marketing', 'Introduction to artificial intelligence'] },
        { title: 'Digital communication', skills: ['Community management', 'Editorial direction', 'Editorial calendar', 'Content creation', 'Reporting and KPIs'] },
        { title: 'UI/UX design', skills: ['Interface design', 'Wireframes', 'Mockups', 'Prototyping', 'Design systems'] },
        { title: 'Audiovisual', skills: ['Video editing', 'Framing', 'Video graphics', 'Subtitling', 'Storyboards'] },
        { title: 'Graphic design', skills: ['Visual identity', 'Logo creation', 'Posters and flyers', 'Brochures and kakemonos', 'Layout', 'Vector illustration'] },
        { title: 'Motion design', skills: ['Graphic animation', 'Animated typography'] },
      ],
      toolsHeading: 'Tools',
      tools: [
        { name: 'Figma', mark: 'Fi' },
        { name: 'Adobe Illustrator', mark: 'Ai' },
        { name: 'Photoshop', mark: 'Ps' },
        { name: 'Premiere Pro', mark: 'Pr' },
        { name: 'After Effects', mark: 'Ae' },
        { name: 'CapCut', mark: 'Cc' },
        { name: 'DaVinci Resolve', mark: 'DR' },
        { name: 'Jira', mark: 'Ji' },
        { name: 'Trello', mark: 'Tr' },
        { name: 'Meta Business Suite', mark: 'Mb' },
        { name: 'Microsoft Office', mark: 'MO' },
        { name: 'ChatGPT', mark: 'GPT' },
        { name: 'Claude', mark: 'Cl' },
      ],
      toolsMore: 'And many other tools are used depending on the project.',
    },
    projects: {
      eyebrow: 'PORTFOLIO',
      title: 'Digital and multimedia projects.',
      introduction: 'Explore UI/UX, visual identity, audiovisual and digital communication projects, alongside clearly identified reproduction exercises.',
      editorialNote: 'Undocumented context, goals or tools are marked for clarification. Reproduction exercises are not presented as client commissions.',
      discover: 'Discover the project',
      roleLabel: 'My role',
      toolsLabel: 'Tools',
    },
    detail: {
      projectHeading: 'The project',
      back: 'Back to projects',
      context: 'Context',
      objective: 'Objective',
      problem: 'Problem statement',
      role: 'My role',
      collaboration: 'Collaboration',
      missions: 'Work completed',
      approach: 'Approach',
      tools: 'Tools used',
      toolsEmpty: 'No specific tools are documented for this project.',
      deliverables: 'Deliverables',
      results: 'Results and learning',
      toComplete: 'To be confirmed',
      gallery: 'Project gallery',
      documents: 'Documents and media',
      nextProject: 'Next project',
      openDocument: 'Open the file',
    },
    background: {
      eyebrow: 'EDUCATION',
      title: 'Digital and multimedia education.',
      introduction: 'I trained as a Digital Referent at Orange Digital Center. Separately, I studied Multimedia Engineering at Cheikh Anta Diop University of Dakar (ISFAD-UCAD).',
      educationHeading: 'Academic education',
      trainingHeading: 'Orange Digital Center (ODC)',
      education: [
        { title: 'BTS in Multimedia Engineering', detail: 'Cheikh Anta Diop University of Dakar (ISFAD-UCAD) · Mention Très Bien · Foundations in design, motion design, audiovisual work, video editing and community management.' },
        { title: 'Baccalaureate, L-AR stream', detail: '2023 · Mention Bien (Good)' },
      ],
      additionalTraining: [
        { title: 'Digital Referent training', detail: 'Digital communication, digital marketing, project management, collaborative tools, artificial intelligence and digital skills.' },
      ],
      practiceHeading: 'Skills applied through projects',
      practiceDescription: 'The portfolio projects demonstrate my practice in visual identity, UI/UX, audiovisual work and digital communication, with my role specified on each project page.',
      pendingNote: 'The ODC and ISFAD-UCAD study dates, and projects completed specifically as part of the ODC program, remain to be confirmed.',
    },
    contact: {
      eyebrow: 'CONTACT',
      title: 'Let’s discuss your project.',
      introduction: 'For a collaboration, an opportunity or a question about my work, you can prepare a message here.',
      emailLabel: 'PROFESSIONAL EMAIL',
      socialLabel: 'SOCIAL & CONTACT',
      formName: 'Your name',
      formEmail: 'Your email',
      formSubject: 'Subject',
      formSubjectPlaceholder: 'e.g. collaboration request',
      formMessage: 'Your message',
      formNamePlaceholder: 'Full name',
      formMessagePlaceholder: 'Tell me about your project…',
      formTitle: 'Send a message',
      formIntroduction: 'Briefly tell me what you have in mind.',
      formSubmitButton: 'Send message',
      formSending: 'Sending…',
      formSent: 'Your message has been sent. Thank you for getting in touch!',
      formError: 'An error occurred while sending. Please try again.',
    },
  },
};

