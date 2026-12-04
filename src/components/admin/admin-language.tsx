import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type AdminLanguage = "fr" | "en";

const languageStorageKey = "sawad-admin-language";
type AdminLanguageContextValue = {
  language: AdminLanguage;
  setLanguage: (language: AdminLanguage) => void;
};
const AdminLanguageContext = createContext<AdminLanguageContextValue | null>(null);

const englishTranslations: Record<string, string> = {
  Administration: "Administration",
  Administratrice: "Administrator",
  "Site public": "Public site",
  Déconnexion: "Sign out",
  "Déconnexion…": "Signing out…",
  "Voir le portfolio public": "View the public portfolio",
  "Navigation de l’administration": "Admin navigation",
  "Tableau de bord": "Dashboard",
  Accueil: "Home",
  Compétences: "Skills",
  Formation: "Education",
  Certifications: "Certifications",
  Messagerie: "Inbox",
  Projets: "Projects",
  Médias: "Media",
  "Mon profil": "My profile",
  "Badge professionnel": "Professional status",
  Maintenance: "Maintenance",
  "Contact et réseaux": "Contact and social links",
  "Paramètres du site": "Site settings",
  "Fichier sélectionné": "Selected file",
  "Fichier actuel": "Current file",
  "Téléversement…": "Uploading…",
  "Aperçu du fichier PDF": "Preview PDF",
  "Aperçu": "Preview",
  "Espace protégé — les accès sont vérifiés côté serveur.":
    "Protected area — access is verified on the server.",
  "Déconnexion impossible pour le moment.": "Unable to sign out right now.",
  "Cette session n’est pas autorisée à accéder à cet espace.":
    "This session is not authorized to access this area.",
  "La vérification de l’accès est momentanément indisponible.":
    "Access verification is temporarily unavailable.",
  "Accès indisponible": "Access unavailable",
  "Vue d’ensemble": "Overview",
  "Statistiques et activité chargées depuis les contenus Supabase.":
    "Statistics and activity loaded from Supabase content.",
  "Gérer les projets": "Manage projects",
  "Chargement des indicateurs…": "Loading metrics…",
  Réessayer: "Try again",
  "Modifier l’accueil": "Edit home page",
  Statistiques: "Statistics",
  "Activité récente": "Recent activity",
  "Projets et ressources classés par dernière mise à jour.":
    "Projects and resources ordered by last update.",
  "Tous les projets": "All projects",
  "Aucun contenu enregistré n’a été retourné par Supabase.": "Supabase returned no saved content.",
  "Projets publiés": "Published projects",
  "Projets brouillons": "Draft projects",
  "Médias de projet": "Project media",
  "Cours et ressources": "Courses and resources",
  "Rechercher une ressource": "Search resources",
  "Nom, thème ou compétence": "Name, topic, or competency",
  "Filtrer par module": "Filter by module",
  "Filtrer par thématique": "Filter by topic",
  "Filtrer par compétence": "Filter by competency",
  "Tous les modules": "All modules",
  "Toutes les thématiques": "All topics",
  "Toutes les compétences": "All competencies",
  "Aucune ressource ne correspond aux filtres.": "No resources match these filters.",
  "Nom de la ressource": "Resource name",
  Catégorie: "Category",
  "Type de fichier": "File type",
  "Date d’ajout": "Date added",
  Actions: "Actions",
  "Lien externe": "External link",
  "Date non renseignée": "Date not provided",
  "Date indisponible": "Date unavailable",
  Projet: "Project",
  Certification: "Certification",
  Cours: "Course",
  Ressource: "Resource",
  Publié: "Published",
  Brouillon: "Draft",
  Ouvrir: "Open",
  Communication: "Communication",
  "Les messages du formulaire de contact, enregistrés dans Supabase.":
    "Contact form messages stored in Supabase.",
  "Boîte de réception": "Inbox",
  Archivés: "Archived",
  "Rechercher par nom, e-mail ou sujet": "Search by name, email, or subject",
  "Nom, e-mail ou sujet": "Name, email, or subject",
  "Messages archivés": "Archived messages",
  "Messages reçus": "Received messages",
  "Chargement des messages…": "Loading messages…",
  "Aucun message ne correspond à la recherche.": "No messages match your search.",
  "Aucun message archivé.": "No archived messages.",
  "Aucun message reçu pour le moment.": "No messages received yet.",
  "Sélectionnez un message pour le lire.": "Select a message to read.",
  "Détail du message": "Message details",
  "Marquer non lu": "Mark as unread",
  "Marquer comme lu": "Mark as read",
  Désarchiver: "Unarchive",
  Archiver: "Archive",
  "Charger plus de messages": "Load more messages",
  "Non lu": "Unread",
  "Reçu le": "Received",
  "Le statut du message n’a pas pu être enregistré.": "The message status could not be saved.",
  "La messagerie Admin n’a pas pu joindre Supabase.":
    "The Admin inbox could not connect to Supabase.",
  "Le réglage du badge n’a pas pu être chargé.": "Could not load the status setting.",
  "Supabase n’a pas confirmé l’enregistrement du badge.":
    "Supabase did not confirm the status update.",
  "Le badge professionnel a été retiré.": "Professional status removed.",
  "Situation publique": "Public status",
  "Choisissez le statut affiché sur l’accueil du portfolio ou retirez complètement le badge.":
    "Choose the status shown on the portfolio home page or remove it completely.",
  "Chargement du badge…": "Loading status…",
  "Situation actuelle": "Current status",
  "Aucun badge n’est actuellement affiché.": "No status is currently displayed.",
  "Statut à afficher": "Status to display",
  "Aucun badge": "No status",
  "Enregistrement…": "Saving…",
  "Enregistrer le badge": "Save status",
  "Retirer le badge": "Remove status",
  "En poste": "Employed",
  "En stage": "Intern",
  Disponible: "Available",
  "Disponible en freelance": "Available for freelance work",
  "Le mode maintenance bloque les pages visiteurs et conserve l’accès à l’espace Administration.":
    "Maintenance mode blocks visitor pages while keeping Admin access available.",
  "Les réglages du site n’ont pas pu être chargés.": "Could not load the site settings.",
  "État actuel": "Current state",
  "Maintenance activée : les visiteurs voient l’écran dédié.":
    "Maintenance is enabled: visitors see the maintenance screen.",
  "Le portfolio public est normalement accessible.": "The public portfolio is available.",
  ACTIVÉ: "ENABLED",
  DÉSACTIVÉ: "DISABLED",
  "Activer le mode maintenance ? Les visiteurs verront l’écran de maintenance.":
    "Enable maintenance mode? Visitors will see the maintenance screen.",
  "Désactiver le mode maintenance ? Le portfolio redeviendra accessible aux visiteurs.":
    "Disable maintenance mode? The portfolio will be available to visitors again.",
  "Désactiver la maintenance": "Disable maintenance",
  "Activer la maintenance": "Enable maintenance",
  "Les réglages ont été rechargés depuis Supabase.": "Settings have been reloaded from Supabase.",
  "Supabase n’a pas confirmé l’enregistrement des réglages.":
    "Supabase did not confirm the settings update.",
  "Langue de l’administration": "Admin language",
  "Sélectionner la langue de l’administration": "Select the Admin language",
  Français: "French",
  English: "English",
  "Performances du portfolio": "Portfolio performance",
  "Mesurez les visites et les interactions, sans enregistrer d’adresse IP ni de données de formulaire.":
    "Track visits and interactions without storing IP addresses or form data.",
  Actualiser: "Refresh",
  "Filtres de période": "Date range filters",
  "Aujourd’hui": "Today",
  "7 jours": "7 days",
  "30 jours": "30 days",
  "3 mois": "3 months",
  "12 mois": "12 months",
  "Chargement des statistiques…": "Loading statistics…",
  "La période statistique sélectionnée est invalide.": "The selected analytics period is invalid.",
  "Le stockage des statistiques est momentanément indisponible.":
    "Analytics storage is temporarily unavailable.",
  "Les statistiques n’ont pas pu être chargées depuis Supabase.":
    "Analytics could not be loaded from Supabase.",
  "La requête Admin des statistiques a échoué.": "The Admin analytics request failed.",
  "Supabase a refusé l’accès au tableau de bord des statistiques.":
    "Supabase denied access to the analytics dashboard.",
  "Le SQL des statistiques n’a pas encore été installé ou n’est pas encore visible dans Supabase.":
    "The analytics SQL has not been installed or is not visible to Supabase yet.",
  "Supabase a renvoyé un format de statistiques invalide.":
    "Supabase returned analytics in an invalid format.",
  "Évolution du trafic": "Traffic over time",
  "Visites et clics par heure": "Visits and clicks by hour",
  "Visites et clics par jour": "Visits and clicks by day",
  "Visites et clics par mois": "Visits and clicks by month",
  "Graphique des visites et des clics": "Visits and clicks chart",
  Visites: "Visits",
  Clics: "Clicks",
  "Visiteurs uniques sur la période": "Unique visitors in the selected period",
  "Messages sur la période": "Messages in the selected period",
  "Messages au total": "Total messages",
  Interactions: "Interactions",
  "Visites sur la période": "Visits in selected period",
  "Visites au total": "Total visits",
  "Visiteurs uniques": "Unique visitors",
  "Visiteurs uniques au total": "Total unique visitors",
  "Visiteurs actifs · 5 min": "Active visitors · 5 min",
  "Clics sur la période": "Clicks in selected period",
  "Clics au total": "Total clicks",
  "Messages reçus au total": "Total messages received",
  "Cette semaine": "This week",
  "Ce mois": "This month",
  "Cette année": "This year",
  "Clics sur les projets": "Project clicks",
  "Clics sur les contacts": "Contact clicks",
  "Clics sur les réseaux sociaux": "Social media clicks",
  "Consultations du CV": "CV views",
  "Téléchargements du CV": "CV downloads",
  "Messages envoyés": "Messages sent",
  "Formulaires envoyés": "Forms submitted",
  "Projets les plus consultés": "Most viewed projects",
  "Sélectionnez un projet pour consulter ses chiffres sur la période.":
    "Select a project to view its figures for the selected period.",
  "Consultations du projet sélectionné": "Selected project views",
  "Clics sur le projet sélectionné": "Selected project clicks",
  "Aucune consultation de projet sur cette période.": "No project views in this period.",
  Consultations: "Views",
  "Sources de trafic": "Traffic sources",
  "Moteurs de recherche": "Search engines",
  "Réseaux sociaux": "Social media",
  "Accès direct": "Direct",
  "Sites référents": "Referrals",
  "Autres sources": "Other sources",
  Appareils: "Devices",
  Téléphone: "Phone",
  Tablette: "Tablet",
  Ordinateur: "Desktop",
  "Autre appareil": "Other device",
  Navigateurs: "Browsers",
  "Aucune source disponible sur cette période.": "No traffic source data for this period.",
  "Aucune donnée d’appareil disponible sur cette période.": "No device data for this period.",
  "Aucune donnée de navigateur disponible sur cette période.": "No browser data for this period.",
  "Pays et villes": "Countries and cities",
  "Aucune donnée de localisation disponible; aucune adresse IP n’est enregistrée.":
    "No location data is available; IP addresses are not stored.",
  "message non lu": "unread message",
  "messages non lus": "unread messages",
  "Disponibilité publique": "Public availability",
  "Chargement des réglages…": "Loading settings…",
  "Chargement…": "Loading…",
  "Disponibilité du portfolio": "Portfolio availability",
  "Retour au portfolio SAWĀD": "Back to the SAWĀD portfolio",
  "Espace administrateur": "Administrator area",
  Connexion: "Sign in",
  "Accès réservé à l’administratrice du portfolio.":
    "Access reserved for the portfolio administrator.",
  "Mot de passe": "Password",
  "Masquer le mot de passe": "Hide password",
  "Afficher le mot de passe": "Show password",
  "Connexion en cours…": "Signing in…",
  "Se connecter": "Sign in",
  "Adresse e-mail ou mot de passe incorrect.": "Incorrect email address or password.",
  "Trop de tentatives de connexion.": "Too many sign-in attempts.",
  "Réessayez dans": "Try again in",
  "La connexion est momentanément indisponible. Réessayez.":
    "Sign-in is temporarily unavailable. Please try again.",
  "Adresse e-mail ou mot de passe incorrect, ou service momentanément indisponible.":
    "Incorrect email address or password, or the service is temporarily unavailable.",
  "Retour au portfolio": "Back to portfolio",
  "Profil public": "Public profile",
  "Ces données utilisent le CMS existant. Enregistrez le brouillon puis publiez-le pour les rendre visibles.":
    "This data uses the existing CMS. Save the draft, then publish it to make it visible.",
  "Enregistrer le brouillon": "Save draft",
  "Publier le profil": "Publish profile",
  "Identité et titre professionnel": "Identity and professional title",
  "Affichés sur l’accueil du portfolio.": "Displayed on the portfolio home page.",
  Prénom: "First name",
  Nom: "Last name",
  "Titre professionnel": "Professional title",
  "Présentation et biographie": "Introduction and biography",
  "La présentation est affichée sur l’accueil et la page À propos.":
    "The introduction appears on the home page and the About page.",
  "Présentation de l’accueil": "Home page introduction",
  "Biographie (un paragraphe par ligne vide)": "Biography (separate paragraphs with blank lines)",
  "Photo et CV": "Photo and CV",
  "Les fichiers privés sont référencés dans le CMS et leurs liens sont renouvelés à chaque lecture publique.":
    "Private files are referenced in the CMS and their links are renewed for each public request.",
  "Photo de profil": "Profile photo",
  "CV (PDF)": "CV (PDF)",
  "Téléversement de la photo": "Uploading photo",
  "Téléversement du CV": "Uploading CV",
  "Coordonnées et réseaux sociaux": "Contact details and social media",
  "Les coordonnées actives sont visibles dans la rubrique Contact publique.":
    "Active contact details appear in the public Contact section.",
  "E-mail professionnel": "Professional email",
  "Numéro WhatsApp": "WhatsApp number",
  "Nom du réseau": "Social network name",
  "Afficher ce lien sur le portfolio public": "Show this link on the public portfolio",
  "Aperçu photo indisponible": "Photo preview unavailable",
  "Consulter le CV": "View CV",
  "Aperçu du CV indisponible": "CV preview unavailable",
  "Aperçu du portrait": "Portrait preview",
  "Fichier signé prêt.": "Signed file is ready.",
  "Ouvrir le fichier": "Open file",
  "Média privé lié par référence CMS.": "Private media linked by CMS reference.",
  "Restaurer le fichier par défaut": "Restore default file",
  "URL actuelle": "Current URL",
  "Utiliser un fichier déjà téléversé": "Use an uploaded file",
  "Sélectionner un média": "Select media",
  "Téléverser depuis l’ordinateur": "Upload from computer",
  "Le statut du badge est enregistré :": "Status saved:",
  "Gestion de contenu": "Content management",
  "Certifications et attestations": "Certifications and credentials",
  "Les fiches sont stockées dans Supabase. Seules celles marquées « Publié » sont récupérables par le site public.":
    "Records are stored in Supabase. Only those marked “Published” are available to the public site.",
  Ajouter: "Add",
  "Chargement des contenus…": "Loading content…",
  Supprimer: "Delete",
  "Modifier la fiche": "Edit record",
  "Nouvelle fiche": "New record",
  Type: "Type",
  "Cours / support pédagogique": "Course / learning material",
  "Ressource externe": "External resource",
  "Titre — français *": "Title — French *",
  "Titre — anglais *": "Title — English *",
  "Description — français": "Description — French",
  "Description — anglais": "Description — English",
  Module: "Module",
  Thématique: "Topic",
  "URL externe (YouTube, article, tutoriel ou plateforme)":
    "External URL (YouTube, article, tutorial, or platform)",
  "Organisme émetteur *": "Issuing organization *",
  "Date d’obtention *": "Date awarded *",
  "Lien de vérification (facultatif)": "Verification link (optional)",
  Fichier: "File",
  Consulter: "View",
  "Retirer le fichier": "Remove file",
  "Importer le certificat (PDF ou image)": "Upload certificate (PDF or image)",
  "Importer un support": "Upload material",
  "Publier sur le portfolio public": "Publish on the public portfolio",
  Téléversement: "Uploading",
  Enregistrer: "Save",
  Annuler: "Cancel",
  "Contenus enregistrés": "Saved content",
  "Aucun contenu enregistré. Les données existantes ne sont pas remplacées.":
    "No saved content. Existing data is not replaced.",
  "Ouvrir le lien": "Open link",
  Vérifier: "Verify",
  Modifier: "Edit",
  "Le titre doit être renseigné en français et en anglais.":
    "A title is required in both French and English.",
  "Une certification nécessite son organisme et sa date d’obtention.":
    "A certification requires its issuing organization and award date.",
  "Ajoutez un lien HTTPS ou un fichier à cette ressource.":
    "Add an HTTPS link or a file to this resource.",
  "Un certificat doit être un fichier PDF ou une image.": "A certificate must be a PDF or image.",
  "La ressource est enregistrée, mais un ancien fichier reste à nettoyer dans Storage.":
    "The resource was saved, but an old file still needs to be cleaned up in Storage.",
  "La ressource est enregistrée et publiée.": "The resource was saved and published.",
  "La ressource est enregistrée comme brouillon.": "The resource was saved as a draft.",
  "L’enregistrement de la ressource a échoué.": "Could not save the resource.",
  "La fiche est supprimée, mais le nettoyage du fichier Storage a échoué. Vérifiez le dossier portfolio-resources.":
    "The record was deleted, but Storage cleanup failed. Check the portfolio-resources folder.",
  "La ressource et son fichier éventuel ont été supprimés.":
    "The resource and any attached file were deleted.",
  "La suppression de la ressource a échoué.": "Could not delete the resource.",
  "Contenu éditorial": "Editorial content",
  "Modifiez le contenu français et anglais. Les changements sont enregistrés en brouillon; seule l’action Publier les rend visibles sur le portfolio public.":
    "Edit the French and English content. Changes are saved as a draft; only publishing makes them visible on the public portfolio.",
  "Modifications non enregistrées": "Unsaved changes",
  "Brouillon enregistré — une version publiée reste visible sur le site":
    "Draft saved — the published version remains visible on the site",
  "Brouillon et version publiée à jour": "Draft and published version are up to date",
  "Aucune version CMS publiée — le site garde son contenu statique actuel":
    "No CMS version is published — the site keeps its current static content",
  "Dernier brouillon": "Last draft",
  "Fermer l’aperçu": "Close preview",
  Prévisualiser: "Preview",
  "Publication…": "Publishing…",
  Publier: "Publish",
  "Aperçu du brouillon": "Draft preview",
  "Identité et accueil": "Identity and home page",
  "Prénom affiché": "Displayed first name",
  "Nom affiché": "Displayed last name",
  "Fonction / rôle": "Position / role",
  "Introduction du hero": "Hero introduction",
  "Signature SAWĀD": "SAWĀD signature",
  "Texte alternatif du portrait": "Portrait alt text",
  "Lien vers les projets": "Link to projects",
  "Lien vers le contact": "Link to contact",
  "Lien de consultation du CV": "CV view link",
  "Lien de téléchargement du CV": "CV download link",
  "Titre du lecteur de CV": "CV viewer title",
  "Description du lecteur de CV": "CV viewer description",
  "Surtitre de présentation": "Introduction eyebrow",
  "Titre de présentation": "Introduction title",
  "Sous-titre de présentation": "Introduction subtitle",
  "Texte de présentation longue": "Long introduction text",
  "Lien vers À propos": "Link to About",
  "Surtitre des projets sélectionnés": "Selected projects eyebrow",
  "Titre des projets sélectionnés": "Selected projects title",
  "Lien vers tous les projets": "Link to all projects",
  "Surtitre des compétences": "Skills eyebrow",
  "À propos": "About",
  "Biographie — un paragraphe par ligne": "Biography — one paragraph per line",
  "Présentation des compétences": "Skills introduction",
  "Groupes et compétences": "Groups and skills",
  Outils: "Tools",
  "Présentation du parcours": "Background introduction",
  "Formation académique": "Education",
  "Formation complémentaire": "Additional training",
  Élément: "Item",
  "Ajouter une formation": "Add education",
  Intitulé: "Title",
  Détails: "Details",
  "Contact public": "Public contact",
  Surtitre: "Eyebrow",
  Titre: "Title",
  Introduction: "Introduction",
  "Adresse e-mail": "Email address",
  "Titre du formulaire": "Form title",
  "Introduction du formulaire": "Form introduction",
  "URL du service de formulaire": "Form service URL",
  "Le formulaire actuel utilise Formspree. L’URL doit être HTTPS; aucune clé secrète n’est demandée ici.":
    "The current form uses Formspree. The URL must use HTTPS; no secret key is required here.",
  Réseau: "Network",
  Affiché: "Visible",
  "Supprimer le lien": "Delete link",
  Position: "Position",
  Principale: "Primary",
  Secondaire: "Secondary",
  "Ajouter un réseau": "Add a network",
  "Les icônes disponibles sont LinkedIn, Behance, Instagram et WhatsApp; chaque identifiant ne peut apparaître qu’une fois.":
    "Available icons are LinkedIn, Behance, Instagram, and WhatsApp; each ID can only appear once.",
  "Identité et référencement": "Identity and SEO",
  "Nom de marque": "Brand name",
  "Auteur SEO": "SEO author",
  "Titre SEO": "SEO title",
  "Description SEO": "SEO description",
  "Logo, images et documents": "Logo, images, and documents",
  "Logo de navigation": "Navigation logo",
  "Logo du pied de page": "Footer logo",
  Favicon: "Favicon",
  "Image d’arrière-plan de l’accueil": "Home page background image",
  Portrait: "Portrait",
  "CV / document PDF": "CV / PDF document",
  "Les médias sont téléversés dans le bucket privé Supabase, puis enregistrés dans le brouillon. Ils restent conservés tant qu’aucun nouveau fichier n’est importé; publiez pour les afficher sur le site.":
    "Media files are uploaded to the private Supabase bucket and saved in the draft. Existing files are kept until replaced; publish to show them on the site.",
  "Navigation et pied de page": "Navigation and footer",
  Navigation: "Navigation",
  "Pied de page": "Footer",
  "Textes des pages Projets et des fiches": "Projects page and project details text",
  "Page Projets": "Projects page",
  "Fiche projet": "Project details",
  "Instructions du visualiseur d’image": "Image viewer instructions",
  "Libellé de réinitialisation de l’image": "Image reset label",
  "Filtres de projets": "Project filters",
  "Ajouter un outil": "Add a tool",
  "cet outil": "this tool",
  "Supprimer l’outil": "Delete tool",
  "Supprimer ce réseau": "Delete this network",
  "Supprimer la formation": "Delete education entry",
  "Supprimer cet élément de formation ?": "Delete this education entry?",
  "Déplacer vers le haut": "Move up",
  "Déplacer vers le bas": "Move down",
  "Chargement du contenu éditorial…": "Loading editorial content…",
  "Brouillon enregistré dans Supabase.": "Draft saved to Supabase.",
  "L’enregistrement du brouillon a échoué avant la réponse de Supabase.":
    "Saving the draft failed before Supabase responded.",
  "Contenu publié. Le site public le chargera à sa prochaine visite.":
    "Content published. The public site will load it on its next visit.",
  "La publication du contenu a échoué.": "Could not publish the content.",
  Groupe: "Group",
  "Supprimer ce groupe de compétences ?": "Delete this skills group?",
  "Ajouter un groupe": "Add a group",
  "Titre des outils": "Tools title",
  "Texte de fin": "Closing text",
  "Titre des compétences": "Skills title",
  "Compétences — une par ligne": "Skills — one per line",
  "Titre du groupe": "Group title",
  Sigle: "Abbreviation",
  "Supprimer le groupe": "Delete group",
  "Navigation — home": "Navigation — home",
  "Navigation — about": "Navigation — About",
  "Navigation — skills": "Navigation — Skills",
  "Navigation — projects": "Navigation — Projects",
  "Navigation — background": "Navigation — Background",
  "Navigation — contact": "Navigation — Contact",
  Filtre: "Filter",
  "Filtre identité": "Identity filter",
  "Filtre audiovisuel": "Audiovisual filter",
  "Filtre community": "Community filter",
  "Filtre graphic": "Graphic filter",
  "Filtre reproduction": "Reproduction filter",
  "Bibliothèque de médias": "Media library",
  "Les fichiers privés sont associés à leurs références dans media_assets. Les liens d’aperçu sont signés et renouvelés automatiquement.":
    "Private files are associated with their references in media_assets. Preview links are signed and renewed automatically.",
  "Actualiser les aperçus": "Refresh previews",
  "Ajouter un média": "Add media",
  "Sélectionnez le projet de rattachement. Les fichiers de profil sont stockés comme rôles dédiés et ne sont pas ajoutés à la galerie publique du projet.":
    "Select the associated project. Profile files use dedicated roles and are not added to the project's public gallery.",
  "Projet de rattachement": "Associated project",
  "Choisir un projet": "Choose a project",
  "Type de média": "Media type",
  "Fichier depuis votre ordinateur": "File from your computer",
  "Un projet doit exister avant de pouvoir rattacher un fichier au stockage.":
    "A project must exist before a file can be associated with storage.",
  "Téléversement en cours…": "Uploading…",
  "Téléverser le média": "Upload media",
  "Rechercher un média": "Search media",
  "Tous les formats": "All formats",
  Images: "Images",
  Vidéos: "Videos",
  "Chargement des médias et renouvellement des aperçus signés…":
    "Loading media and renewing signed previews…",
  "Objets présents dans Storage": "Objects present in Storage",
  "objet(s) récupéré(s) directement depuis le bucket privé.":
    "object(s) retrieved directly from the private bucket.",
  "Ouvrir l’objet": "Open object",
  "URL signée indisponible": "Signed URL unavailable",
  Chemin: "Path",
  "Cet objet n’est pas encore référencé dans media_assets.":
    "This object is not yet referenced in media_assets.",
  "Aucun média n’a été retrouvé dans media_assets ni dans le listing du bucket.":
    "No media was found in media_assets or in the bucket listing.",
  "Aucune référence média n’a été trouvée et le listing du bucket n’a pas pu être confirmé. Consultez le diagnostic ci-dessus.":
    "No media references were found, and the bucket listing could not be confirmed. See the diagnostic above.",
  "Aucun média ne correspond aux filtres.": "No media matches the selected filters.",
  "Aperçu indisponible. Actualisez les liens signés.":
    "Preview unavailable. Refresh the signed links.",
  "Ouvrir le PDF": "Open PDF",
  "Masquer les détails": "Hide details",
  "Copier le lien temporaire": "Copy temporary link",
  "Copier le chemin": "Copy path",
  "Réutiliser / gérer": "Reuse / manage",
  "Chemin Storage": "Storage path",
  Bucket: "Bucket",
  privé: "private",
  Libellé: "Label",
  "Non renseigné": "Not provided",
  "Visibilité du média": "Media visibility",
  "Public signé": "Public via signed URL",
  "Admin seulement": "Admin only",
  "L’URL copiée est un jeton signé temporaire (1 h), pas une URL publique permanente.":
    "The copied URL is a temporary signed token (1 hour), not a permanent public URL.",
  "Le type de fichier ne correspond pas au rôle média sélectionné.":
    "The file type does not match the selected media role.",
  "Les fichiers du profil doivent être associés à un projet déjà publié pour rester accessibles publiquement.":
    "Profile files must be associated with a published project to remain publicly accessible.",
  "Aucun lien signé n’est disponible. Actualisez la bibliothèque puis réessayez.":
    "No signed link is available. Refresh the library and try again.",
  "Lien temporaire copié. Il expirera après une heure.":
    "Temporary link copied. It expires after one hour.",
  "Le navigateur n’a pas autorisé la copie du lien.":
    "The browser did not allow the link to be copied.",
  "Le navigateur n’autorise pas la copie du chemin.":
    "The browser does not allow the path to be copied.",
  "Chemin Storage copié.": "Storage path copied.",
  "Le chemin Storage n’a pas pu être copié.": "Could not copy the Storage path.",
  "Couverture de projet": "Project cover",
  "Image de galerie": "Gallery image",
  "Vidéo de projet": "Project video",
  "Document de projet": "Project document",
  "CV public": "Public CV",
  image: "image",
  video: "video",
  pdf: "PDF",
  "La bibliothèque média n’a pas pu être chargée.": "Could not load the media library.",
  "La liste des projets n’a pas pu être chargée.": "Could not load the project list.",
  "Le bucket sawad-portfolio-media est introuvable.":
    "The sawad-portfolio-media bucket could not be found.",
  "Le bucket sawad-portfolio-media doit rester privé.":
    "The sawad-portfolio-media bucket must remain private.",
  "Supabase a refusé l’accès au stockage. Vérifiez la session Admin et les politiques Storage.":
    "Supabase denied storage access. Check the Admin session and Storage policies.",
  "La configuration du stockage n’a pas pu être vérifiée.":
    "Could not verify the storage configuration.",
  "Rechercher par nom ou slug": "Search by name or slug",
  "Nom du projet ou mon-projet": "Project name or my-project",
  Statut: "Status",
  Tous: "All",
  Brouillons: "Drafts",
  Publiés: "Published",
  "Aucun projet ne correspond à ces critères.": "No projects match these criteria.",
  "Supabase n’a retourné aucun projet pour cette session.":
    "Supabase returned no projects for this session.",
  "Choisissez un projet pour gérer ses images, vidéos, documents et métadonnées.":
    "Choose a project to manage its images, videos, documents, and metadata.",
  "Consultation et gestion des projets enregistrés dans Supabase.":
    "View and manage projects saved in Supabase.",
  "Importer depuis le portfolio statique": "Import from the static portfolio",
  "Import des projets…": "Importing projects…",
  "Nouveau projet": "New project",
  "Gérer les médias": "Manage media",
  "Consulter le projet": "View project",
  "Mise en avant": "Featured",
  "Créé / mis à jour": "Created / updated",
  "Catégories associées": "Linked categories",
  Numéro: "Number",
  "Aucune catégorie": "No categories",
  "Libellé non accessible.": "Category label unavailable.",
  "Voulez-vous vraiment supprimer ce projet ? Cette action est irréversible.":
    "Are you sure you want to delete this project? This action cannot be undone.",
  "Ce projet n'existe plus.": "This project no longer exists.",
  "Ce projet possède des médias associés. La suppression est bloquée pour les préserver.":
    "This project has linked media. Deletion is blocked to preserve them.",
  "L’identifiant du projet est invalide.": "The project ID is invalid.",
  "La suppression a échoué. Vérifiez votre accès ou la connexion à Supabase.":
    "Deletion failed. Check your access or connection to Supabase.",
  "Une erreur est survenue pendant la suppression.": "An error occurred while deleting.",
  "← Retour aux médias": "← Back to media",
  "← Retour aux projets": "← Back to projects",
  "Chargement du projet…": "Loading project…",
  "Les informations du projet n’ont pas pu être chargées.": "Could not load project information.",
  "Ce projet est introuvable ou n’est pas accessible.": "This project cannot be found or accessed.",
  "Les modifications du projet ont été enregistrées.": "Project changes have been saved.",
  "Médias du projet": "Project media",
  "Modifier le projet": "Edit project",
  "Suppression…": "Deleting…",
  "Supprimer le projet": "Delete project",
  "Détail du projet": "Project details",
  "Numéro d’affichage": "Display number",
  "Numéro d'affichage": "Display number",
  Ordre: "Order",
  "Mis en avant": "Featured",
  "Créé le": "Created",
  "Mis à jour le": "Updated",
  "Publié le": "Published",
  "Libellé de catégorie du projet": "Project category label",
  Résumé: "Summary",
  "Les références média locales sont conservées dans les détails. Les fichiers ne sont pas hébergés dans Supabase Storage.":
    "Local media references are preserved in the details. Files are not hosted in Supabase Storage.",
  "Résumé narratif": "Narrative summary",
  Contexte: "Context",
  Objectif: "Objective",
  Problématique: "Problem statement",
  Collaboration: "Collaboration",
  Résultats: "Results",
  Approche: "Approach",
  Livrables: "Deliverables",
  Rôle: "Role",
  Missions: "Responsibilities",
  "Valeur indisponible": "Value unavailable",
  "Saisissez un élément par ligne.": "Enter one item per line.",
  "Contenu détaillé bilingue": "Bilingual project details",
  "Rôle dans le projet *": "Role in the project *",
  "Outils utilisés": "Tools used",
  "Champs éditoriaux complémentaires": "Additional editorial fields",
  "Introduction détaillée": "Detailed introduction",
  "Une erreur est survenue pendant la création.": "An error occurred while creating the project.",
  "Nom du projet *": "Project name *",
  "Slug *": "Slug *",
  "Résumé en français *": "Summary in French *",
  "Résumé en anglais *": "Summary in English *",
  "Ajouter des fichiers au nouveau projet": "Add files to the new project",
  "Choisissez une ou plusieurs images, vidéos ou PDF. Ils seront téléversés après la création du projet dans le bucket privé.":
    "Choose one or more images, videos, or PDFs. They will be uploaded to the private bucket after the project is created.",
  "Fichiers médias à ajouter": "Media files to add",
  "type inconnu": "unknown type",
  Retirer: "Remove",
  "Catégories *": "Categories *",
  "Chargement des catégories…": "Loading categories…",
  "Aucune catégorie active n’est disponible.": "No active categories are available.",
  "Ordre d’affichage *": "Display order *",
  "Mettre ce projet en avant": "Feature this project",
  "Ouvrir le projet et terminer la gestion des médias":
    "Open the project to finish managing its media",
  "Création…": "Creating…",
  "Créer le projet": "Create project",
  "Modification du projet": "Edit project",
  "Enregistrer les modifications": "Save changes",
  "Modification des métadonnées": "Edit metadata",
  "Média principal": "Main media",
  Galerie: "Gallery",
  Document: "Document",
  "Le bucket privé sawad-portfolio-media doit être créé dans Supabase Storage.":
    "Create the sawad-portfolio-media private bucket in Supabase Storage.",
  "Le bucket sawad-portfolio-media est public. Rendez-le privé avant d’y téléverser des médias.":
    "The sawad-portfolio-media bucket is public. Make it private before uploading media.",
  "La lecture de la configuration Storage est refusée. Vérifiez la politique SELECT du bucket pour les administrateurs.":
    "Reading the Storage configuration was denied. Check the bucket SELECT policy for administrators.",
  "La configuration du bucket Storage n’a pas pu être vérifiée.":
    "Could not verify the Storage bucket configuration.",
  "Vérification du bucket Storage…": "Checking the Storage bucket…",
  "Bucket privé prêt. Limite par fichier :": "Private bucket ready. Per-file limit:",
  "non définie par le bucket": "not set by the bucket",
  "Les téléversements de plus de 6 Mio utilisent le protocole reprenable TUS.":
    "Uploads larger than 6 MiB use the resumable TUS protocol.",
  "Ajoutez un seul fichier à la fois. Les images, vidéos et PDF acceptés sont vérifiés par la limite du bucket.":
    "Add one file at a time. Accepted images, videos, and PDFs are checked against the bucket limit.",
  "Sélectionner une image, une vidéo ou un PDF": "Select an image, video, or PDF",
  "Une copie sera créée pour ce projet; les fichiers d’origine resteront associés à leur projet actuel.":
    "A copy will be created for this project; the original files will remain linked to their current project.",
  "Copier les éléments sélectionnés": "Copy selected items",
  "Références locales à associer manuellement": "Local references to link manually",
  "Ces chemins locaux ne sont pas des URL publiques. Sélectionnez chaque fichier individuellement; aucun téléversement automatique n’est lancé.":
    "These local paths are not public URLs. Select each file individually; no automatic upload will start.",
  "Fichier hébergé :": "Hosted file:",
  "Choisir le fichier correspondant": "Choose the matching file",
  "Remplacer le fichier associé": "Replace the linked file",
  Principal: "Primary",
  "Fermer la bibliothèque": "Close library",
  "Choisir des médias": "Choose media",
  "Aucun média hébergé n’est disponible.": "No hosted media are available.",
  "Le média a été ajouté.": "Media added.",
  "Le média a été supprimé.": "Media deleted.",
  "Le média a été remplacé.": "Media replaced.",
  "Le média principal du projet a été modifié.": "The project's main media has been changed.",
  "Les médias du projet ont été mis à jour.": "Project media have been updated.",
  "Le nettoyage Storage a été terminé.": "Storage cleanup is complete.",
  "Réessayer le nettoyage": "Retry cleanup",
  "Fermer les métadonnées": "Close metadata",
  "Modifier les métadonnées": "Edit metadata",
  "Les métadonnées du média ont été enregistrées.": "Media metadata saved.",
  "Enregistrer les métadonnées": "Save metadata",
  "Chargement des projets…": "Loading projects…",
  "Import annulé : impossible de vérifier les catégories actives dans Supabase.":
    "Import canceled: could not verify active categories in Supabase.",
  "Le fichier choisi ne correspond pas au type de cette référence locale.":
    "The selected file does not match the type of this local reference.",
  "La référence locale a été associée au nouveau fichier hébergé.":
    "The local reference has been linked to the new hosted file.",
  "Le média et son fichier Storage ont été supprimés.":
    "The media and its Storage file have been deleted.",
  "La suppression du média ou de son fichier Storage a échoué. Les métadonnées ont été conservées pour permettre une nouvelle tentative.":
    "Could not delete the media or its Storage file. Metadata was retained so you can retry.",
  "La modification du média principal a échoué.": "Could not change the main media.",
  "La modification des métadonnées a échoué. Vérifiez l’accès administrateur.":
    "Could not update metadata. Check administrator access.",
  "Une erreur est survenue pendant l’enregistrement des métadonnées.":
    "An error occurred while saving metadata.",
  "Import annulé : impossible de préparer les projets statiques.":
    "Import canceled: could not prepare static projects.",
  "La requête Admin a échoué avant de recevoir une réponse de Supabase.":
    "The Admin request failed before receiving a response from Supabase.",
  "Impossible de charger les catégories. Vérifiez l’accès administrateur.":
    "Could not load categories. Check administrator access.",
  "Impossible de charger les catégories.": "Could not load categories.",
  "Choisissez au moins une catégorie.": "Choose at least one category.",
  "Le bucket sawad-portfolio-media n’existe pas encore. Créez-le dans Supabase Storage.":
    "The sawad-portfolio-media bucket does not exist yet. Create it in Supabase Storage.",
  "Accès refusé à Storage. Vérifiez la session Admin et les politiques Supabase.":
    "Storage access denied. Check the Admin session and Supabase policies.",
  "Impossible de vérifier le bucket sawad-portfolio-media.":
    "Could not verify the sawad-portfolio-media bucket.",
  "Vérifiez les champs. Pour publier, indiquez un numéro de 1 à 4 chiffres et choisissez uniquement une catégorie publique reconnue.":
    "Check the fields. To publish, enter a 1–4 digit number and select only a recognized public category.",
  "La création a échoué. Vérifiez votre accès ou la connexion à Supabase.":
    "Creation failed. Check your access or connection to Supabase.",
  "La modification a échoué. Vérifiez votre accès ou la connexion à Supabase.":
    "Update failed. Check your access or connection to Supabase.",
  "Une erreur est survenue pendant la modification.": "An error occurred while updating.",
  "Les détails actuels contiennent des champs ou un format non pris en charge. La modification est bloquée pour éviter de perdre des données.":
    "The current details contain unsupported fields or formats. Editing is blocked to prevent data loss.",
  "inactif — retirer pour enregistrer": "inactive — remove to save",
  résultat: "result",
  résultats: "results",
  "Choisissez une image, une vidéo ou un fichier PDF pris en charge.":
    "Choose a supported image, video, or PDF file.",
  "Le téléversement ou l’enregistrement du média a échoué.":
    "Could not upload the file or save the media.",
  "la copie a échoué.": "copy failed.",
  "Le nouveau fichier est actif, mais l’ancien fichier reste à nettoyer. Utilisez « Réessayer le nettoyage ».":
    "The new file is active, but the old file still needs cleanup. Select “Retry cleanup.”",
  "Le fichier associé à la référence locale a été remplacé.":
    "The file linked to the local reference has been replaced.",
  "Le téléversement de la référence locale a échoué.":
    "Could not upload the file for the local reference.",
  "Le média a été remplacé. L’ancien fichier n’a été supprimé qu’après la mise à jour réussie.":
    "The media was replaced. The old file was removed only after the update succeeded.",
  "Le remplacement du média a échoué.": "Could not replace the media.",
  "Impossible de définir ce média comme image principale.":
    "Could not set this media as the main image.",
  "Ce média n’existe plus.": "This media no longer exists.",
  "Une erreur est survenue pendant la suppression du média.":
    "An error occurred while deleting the media.",
  "Le nettoyage Storage n’a pas abouti. La référence est conservée pour réessayer.":
    "Storage cleanup failed. The reference was kept so you can try again.",
  "Aperçu indisponible. Le fichier n’est pas présenté comme hébergé.":
    "Preview unavailable. This file is not represented as hosted.",
  "Un ancien fichier reste à nettoyer dans Storage.":
    "An old file still needs to be cleaned up in Storage.",
  "Ouvrir le PDF hébergé": "Open hosted PDF",
  "Aucun média n’a encore été téléversé dans Storage.":
    "No media have been uploaded to Storage yet.",
  "Téléversement en cours": "Upload in progress",
  "Libellé — français": "Label — French",
  "Libellé — anglais": "Label — English",
  "Texte alternatif — français": "Alt text — French",
  "Texte alternatif — anglais": "Alt text — English",
  "Ordre d’affichage": "Display order",
  "Visible publiquement lorsque le projet est publié":
    "Visible publicly when the project is published",
  "Définir comme média principal": "Set as main media",
  "Supprimer le média": "Delete media",
  "Ajoutez un réseau": "Add a social network",
  "Coordonnées publiques": "Public contact details",
  "Contact et réseaux sociaux": "Contact and social networks",
  Oui: "Yes",
  Non: "No",
  Fermer: "Close",
  "Ajouter depuis la bibliothèque": "Add from library",
  "Chargement de la bibliothèque…": "Loading library…",
  Vidéo: "Video",
  "Remplacer le fichier": "Replace file",
  "Chargement du profil…": "Loading profile…",
  "Aperçu du profil public": "Public profile preview",
};

export function translateAdminText(language: AdminLanguage, text: string): string {
  return language === "fr" ? text : (englishTranslations[text] ?? text);
}

export function AdminLanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<AdminLanguage>("fr");

  useEffect(() => {
    try {
      const savedLanguage = window.localStorage.getItem(languageStorageKey);
      if (savedLanguage === "fr" || savedLanguage === "en") {
        setLanguage(savedLanguage);
      }
    } catch (error) {
      console.error("Could not restore the Admin language preference.", error);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <AdminLanguageContext.Provider value={{ language, setLanguage }}>
      {children}
    </AdminLanguageContext.Provider>
  );
}

export function useAdminLanguage() {
  const context = useContext(AdminLanguageContext);
  if (!context) {
    throw new Error("useAdminLanguage must be used within AdminLanguageProvider.");
  }
  const { language } = context;
  const setContextLanguage = context.setLanguage;

  function changeLanguage(nextLanguage: AdminLanguage) {
    setContextLanguage(nextLanguage);
    try {
      window.localStorage.setItem(languageStorageKey, nextLanguage);
    } catch (error) {
      console.error("Could not save the Admin language preference.", error);
    }
  }

  return {
    language,
    setLanguage: changeLanguage,
    t: (text: string) => translateAdminText(language, text),
  };
}
