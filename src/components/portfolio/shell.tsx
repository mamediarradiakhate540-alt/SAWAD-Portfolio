import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from '@tanstack/react-router';
import { ArrowUpRight, ArrowUp, BriefcaseBusiness, ExternalLink, Instagram, Linkedin, Menu, MessageCircle, Moon, Sun, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { defaultPortfolioCmsDocument } from '@/lib/portfolio-cms-defaults';
import type { Language } from '@/lib/portfolio';
import { trackPortfolioEvent } from '@/lib/portfolio-analytics-client';
import type { PortfolioCmsDocument } from '@/lib/portfolio-cms-types';
import { resolvePortfolioCvUrl } from '@/lib/portfolio-cv';
import type { PortfolioSiteControls } from '@/lib/supabase/portfolio-site-controls';
import { submitPublicContactMessage } from '@/lib/supabase/contact-messages';

const LanguageContext = createContext<{ language: Language; setLanguage: (language: Language) => void }>({ language: 'fr', setLanguage: () => {} });
export function useLanguage() { return useContext(LanguageContext); }
const LANGUAGE_STORAGE_KEY = "sawad-language";
const PortfolioCmsContext = createContext<PortfolioCmsDocument>(defaultPortfolioCmsDocument);
export function usePortfolioCmsContent() { return useContext(PortfolioCmsContext); }
const PortfolioCvDownloadContext = createContext<string | null>(null);
export function usePortfolioCvDownloadUrl() { return useContext(PortfolioCvDownloadContext); }
const defaultSiteControls: PortfolioSiteControls = {
  maintenance_enabled: false,
  professional_status: null,
};
const PortfolioSiteControlsContext = createContext<PortfolioSiteControls>(defaultSiteControls);
export function usePortfolioSiteControls() { return useContext(PortfolioSiteControlsContext); }
const navigation = [
  { to: '/', id: 'home' as const },
  { to: '/a-propos', id: 'about' as const },
  { to: '/competences', id: 'skills' as const },
  { to: '/projets', id: 'projects' as const },
  { to: '/parcours', id: 'background' as const },
];

const socialIcons = {
  linkedin: Linkedin,
  behance: BriefcaseBusiness,
  instagram: Instagram,
  whatsapp: MessageCircle,
} as const;

function toggleTheme() {
     const nextTheme =
    document.documentElement.dataset["theme"] === "light" ? "dark" : "light";
  document.documentElement.dataset["theme"] = nextTheme;
  try {
    window.localStorage.setItem('sawad-theme', nextTheme);
  } catch (error) {
    console.error('Unable to save the selected color theme', error);
  }
}

export function ContactChannels({ compact = false }: { compact?: boolean }) {
  const { site } = usePortfolioCmsContent();
  return (
    <ul className={compact ? 'contact-social-list contact-social-list-compact' : 'contact-social-list'}>
      {site.socialProfiles.filter(profile => profile.is_active).map(profile => {
        const Icon = socialIcons[profile.id] ?? ExternalLink;
        const accessibleName = profile.id === 'whatsapp'
          ? `${profile.label} ${site.contact.whatsappNumber}`
          : profile.label;

        return (
          <li key={profile.id}>
            <a
              className={`contact-social-link contact-social-link-${profile.priority}`}
              href={profile.href}
              onClick={() =>
                void trackPortfolioEvent("social_click", window.location.pathname)
              }
              target="_blank"
              rel="noopener noreferrer"
              aria-label={accessibleName}
            >
              <Icon aria-hidden="true" />
              <span>{profile.label}</span>
              {profile.id === 'whatsapp' && <span className="contact-social-number">{site.contact.whatsappNumber}</span>}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function ContactFormSection() {
  const { language } = useLanguage();
  const { pages, site } = usePortfolioCmsContent();
  const content = pages[language].contact;
  const isSubmitting = useRef(false);
  const pendingSubmission = useRef<{
    id: string;
    fingerprint: string;
    formspreeSent: boolean;
    stored: boolean;
    analyticsTracked: boolean;
  } | null>(null);
  const [status, setStatus] = useState<
    'idle' | 'sending' | 'sent' | 'error' | 'email-only' | 'admin-only'
  >('idle');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (isSubmitting.current) return;
    isSubmitting.current = true;
    setStatus('sending');

    const formData = new FormData(form);
    const field = (name: string) => {
      const value = formData.get(name);
      return typeof value === 'string' ? value : '';
    };
    const name = field('name');
    const email = field('email');
    const subject = field('_subject');
    const message = field('message');
    const honeypot = field('_gotcha');
    const fingerprint = JSON.stringify([name, email, subject, message, honeypot]);
    let pending = pendingSubmission.current;

    if (!pending || pending.fingerprint !== fingerprint) {
      const id = globalThis.crypto?.randomUUID?.();
      if (!id) {
        isSubmitting.current = false;
        setStatus('error');
        return;
      }
      pending = { id, fingerprint, formspreeSent: false, stored: false, analyticsTracked: false };
      pendingSubmission.current = pending;
    }

    try {
      const formspreeRequest = pending.formspreeSent
        ? Promise.resolve(true)
        : (async () => {
            const response = await fetch(site.contact.formEndpoint, {
              method: 'POST',
              body: formData,
              headers: { Accept: 'application/json' },
            });
            if (!response.ok) {
              throw new Error(`Contact form request failed with status ${response.status}`);
            }
            const result: unknown = await response.json();
            if (!result || typeof result !== 'object' || !('ok' in result) || result.ok !== true) {
              throw new Error('Formspree did not confirm the contact form submission');
            }
            return true;
          })();
      const storageRequest = pending.stored
        ? Promise.resolve({ ok: true as const, id: pending.id })
        : submitPublicContactMessage({
            data: { id: pending.id, name, email, subject, message, honeypot },
          });
      const [formspreeResult, storageResult] = await Promise.allSettled([
        formspreeRequest,
        storageRequest,
      ]);

      if (formspreeResult.status === 'fulfilled') {
        pending.formspreeSent = true;
      } else {
        console.error('Formspree contact submission failed', {
          errorName:
            formspreeResult.reason instanceof Error
              ? formspreeResult.reason.name
              : 'UnknownError',
        });
      }

      if (storageResult.status === 'fulfilled' && storageResult.value.ok) {
        pending.stored = true;
      } else if (storageResult.status === 'fulfilled' && 'code' in storageResult.value) {
        console.error('Contact message was not stored in the Admin inbox', {
          messageId: pending.id,
          code: storageResult.value.code,
        });
      } else if (storageResult.status === 'rejected') {
        console.error('Contact message storage request failed in the browser', {
          messageId: pending.id,
          errorName:
            storageResult.reason instanceof Error
              ? storageResult.reason.name
              : 'UnknownError',
        });
      }

      if ((pending.formspreeSent || pending.stored) && !pending.analyticsTracked) {
        void trackPortfolioEvent(
          "contact_submit",
          window.location.pathname,
          "",
          pending.id,
        ).then((tracked) => {
          if (tracked) pending.analyticsTracked = true;
        });
      }

      if (pending.formspreeSent && pending.stored) {
        form.reset();
        pendingSubmission.current = null;
        setStatus('sent');
      } else if (pending.formspreeSent) {
        setStatus('email-only');
      } else if (pending.stored) {
        setStatus('admin-only');
      } else {
        setStatus('error');
      }
    } catch (error) {
      console.error('Contact form submission failed', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      setStatus('error');
    } finally {
      isSubmitting.current = false;
    }
  };

  const statusMessage = {
    sending: content.formSending,
    sent: content.formSent,
    error: content.formError,
    'email-only': language === 'fr'
      ? 'Le message a bien été envoyé par e-mail, mais son archivage dans la messagerie Admin a échoué. Réessayez pour terminer l’enregistrement.'
      : 'The email was sent, but saving it to the Admin inbox failed. Retry to finish saving it.',
    'admin-only': language === 'fr'
      ? 'Le message est enregistré dans l’Admin, mais l’envoi par e-mail a échoué. Réessayez pour terminer l’envoi.'
      : 'The message is saved in Admin, but email delivery failed. Retry to finish sending it.',
  } as const;

  return (
    <section className="contact-form-section">
      <div className="contact-form-panel">
        <h2>{content.formTitle}</h2>
        <p className="contact-form-introduction">{content.formIntroduction}</p>
        <form className="contact-form-fields" onSubmit={submit}>
          <label className="contact-form-field">
            <span>{content.formName} *</span>
            <input name="name" autoComplete="name" placeholder={content.formNamePlaceholder} required />
          </label>
          <label className="contact-form-field">
            <span>{content.formEmail} *</span>
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label className="contact-form-field contact-form-field-wide">
            <span>{content.formSubject} *</span>
            <input name="_subject" placeholder={content.formSubjectPlaceholder} required />
          </label>
          <label className="contact-form-field contact-form-field-wide">
            <span>{content.formMessage} *</span>
            <textarea name="message" rows={4} placeholder={content.formMessagePlaceholder} required />
          </label>
          <div className="contact-form-honeypot" aria-hidden="true">
            <label>
              Leave this field empty
              <input name="_gotcha" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
          <Button className="contact-form-button" variant="editorial" type="submit" disabled={status === 'sending'}>
            {content.formSubmitButton}<ArrowUpRight aria-hidden="true" />
          </Button>
        </form>
        {status !== 'idle' && (
          <p className={`contact-form-status contact-form-status-${status}`} role={status === 'error' || status === 'email-only' || status === 'admin-only' ? 'alert' : 'status'}>
            {statusMessage[status]}
          </p>
        )}
      </div>
    </section>
  );
}

export function PortfolioShell({
  children,
  cmsContent,
  cvDownloadUrl,
  siteControls,
}: {
  children: ReactNode;
  cmsContent: PortfolioCmsDocument | null;
  cvDownloadUrl?: string | null;
  siteControls: PortfolioSiteControls | null;
}) {
  const contentDocument = cmsContent ?? defaultPortfolioCmsDocument;
  const { pages, site } = contentDocument;
  const [language, setLanguage] = useState<Language>('fr');
  const [open, setOpen] = useState(false);
  const pathname = useLocation({ select: location => location.pathname });
  const content = pages[language];
  useEffect(() => {
    try {
      const savedLanguage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (savedLanguage === "fr" || savedLanguage === "en") {
        setLanguage(savedLanguage);
      }
    } catch (error) {
      console.error("Unable to restore the selected portfolio language", error);
    }
  }, []);
  useEffect(() => {
    void trackPortfolioEvent("page_view", pathname);
  }, [pathname]);
  const changeLanguage = (nextLanguage: Language) => {
    setLanguage(nextLanguage);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
    } catch (error) {
      console.error("Unable to save the selected portfolio language", error);
    }
  };
  useEffect(() => {
    const pageTitle =
      pathname === '/'
        ? site.seo.title[language]
        : pathname.startsWith('/projets/')
          ? document.querySelector('.project-title h1')?.textContent?.trim() || content.projects.title
          : pathname === '/a-propos'
            ? content.about.title
            : pathname === '/competences'
              ? content.skills.title
              : pathname === '/projets'
                ? content.projects.title
                : pathname === '/parcours'
                  ? content.background.title
                  : pathname === '/contact'
                    ? content.contact.title
                    : site.seo.title[language];
    document.title = `${pageTitle} — ${site.seo.author} | ${site.brandName}`;
    setMetaContent('name', 'description', site.seo.description[language]);
    setMetaContent('property', 'og:title', document.title);
    setMetaContent('property', 'og:description', site.seo.description[language]);
    setMetaContent('name', 'author', site.seo.author);
    const faviconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (faviconLink) faviconLink.href = site.media.favicon;
  }, [content, language, pathname, site]);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  useEffect(() => { setOpen(false); }, [pathname]);
  return <PortfolioCmsContext.Provider value={contentDocument}><PortfolioCvDownloadContext.Provider value={cvDownloadUrl ?? resolvePortfolioCvUrl(site.media.cv)}><PortfolioSiteControlsContext.Provider value={siteControls ?? defaultSiteControls}><LanguageContext.Provider value={{ language, setLanguage: changeLanguage }}>
    <header className="site-header">
      <Link to="/" aria-label={language === 'fr' ? 'SAWĀD — accueil' : 'SAWĀD — home'} className="header-logo">
        <img src={site.media.logo} alt={site.brandName} />
      </Link>
      <nav aria-label={language === 'fr' ? 'Navigation principale' : 'Main navigation'} className="desktop-nav">
        {navigation.map(item => <Link key={item.to} to={item.to} className={pathname === item.to ? 'nav-link active' : 'nav-link'}>{content.navigation[item.id]}</Link>)}
      </nav>
      <div className="header-tools">
        <div className="language-switch" aria-label={language === 'fr' ? 'Langue' : 'Language'}>
          <Button variant="plain" size="sm" aria-pressed={language === 'fr'} onClick={() => changeLanguage('fr')}>FR</Button><span>/</span><Button variant="plain" size="sm" aria-pressed={language === 'en'} onClick={() => changeLanguage('en')}>EN</Button>
        </div>
        <Button
          variant="plain"
          size="icon"
          className="theme-toggle"
          aria-label={language === 'fr' ? 'Changer de thème clair ou sombre' : 'Switch between light and dark theme'}
          title={language === 'fr' ? 'Changer de thème' : 'Change theme'}
          onClick={toggleTheme}
        >
          <Sun className="theme-icon-light" aria-hidden="true" />
          <Moon className="theme-icon-dark" aria-hidden="true" />
        </Button>
        <Button variant="editorial" asChild className="header-contact"><Link to="/contact" onClick={() => void trackPortfolioEvent("contact_click", window.location.pathname)}>{content.navigation.contact} <ArrowUpRight /></Link></Button>
        <Button variant="plain" size="icon" className="mobile-menu-button" aria-label={language === 'fr' ? (open ? 'Fermer le menu' : 'Ouvrir le menu') : (open ? 'Close menu' : 'Open menu')} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</Button>
      </div>
      {open && <nav className="mobile-nav" aria-label={language === 'fr' ? 'Navigation mobile' : 'Mobile navigation'}>{navigation.map(item => <Link to={item.to} key={item.to}>{content.navigation[item.id]}</Link>)}<Link to="/contact">{content.navigation.contact} <ArrowUpRight /></Link></nav>}
    </header>
    <main>{children}</main>
    <ContactFormSection />
    <footer className="site-footer">
      <div className="footer-main">
        <section className="footer-brand">
          <Link to="/" className="footer-logo">
            <img src={site.media.footerLogo} alt={site.brandName} />
          </Link>
          <p className="footer-overline">{content.footer.overline}</p>
          <p className="footer-description">{content.footer.description}</p>
          <p className="footer-signature">{content.footer.signature}</p>
        </section>
        <nav className="footer-navigation" aria-label={language === 'fr' ? 'Navigation de pied de page' : 'Footer navigation'}>
          <h2>{content.footer.navigationTitle}</h2>
          {navigation.map(item => <Link key={item.to} to={item.to}>{content.navigation[item.id]}</Link>)}
        </nav>
        <section className="footer-contact">
          <h2>{content.footer.contact}</h2>
          <div className="footer-contact-detail">
            <span>{content.contact.emailLabel}</span>
            <a className="footer-email-link" href={`mailto:${site.contact.email}`}>{site.contact.email}</a>
          </div>
          <div className="footer-contact-detail">
            <span>{content.contact.socialLabel}</span>
            <ContactChannels compact />
          </div>
        </section>
      </div>
      <div className="footer-bottom">
        <span className="footer-copyright">© {new Date().getFullYear()} {content.home.firstName} {content.home.lastName}</span>
        <Button variant="plain" className="footer-back-to-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          {content.footer.backToTop}<ArrowUp aria-hidden="true" />
        </Button>
      </div>
    </footer>
  </LanguageContext.Provider></PortfolioSiteControlsContext.Provider></PortfolioCvDownloadContext.Provider></PortfolioCmsContext.Provider>;
}

function setMetaContent(attribute: 'name' | 'property', key: string, value: string) {
  const selector = `meta[${attribute}="${key}"]`;
  const meta = document.querySelector<HTMLMetaElement>(selector);
  if (meta) meta.content = value;
}
