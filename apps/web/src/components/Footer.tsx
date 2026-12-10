import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { APPS } from '../apps.ts';

export const Footer = () => {
  const { t } = useTranslation();
  const year = new Date().getFullYear();

  const staticSections = [
    {
      title: t('footer.sections.company'),
      links: [
        { label: t('footer.links.home'), to: '/' },
        { label: t('footer.links.contact'), to: '/contatti' },
      ],
    },
    {
      title: t('footer.sections.legal'),
      links: [
        { label: t('footer.links.privacy'), to: '/privacy' },
        { label: t('footer.links.terms'), to: '/termini' },
        { label: t('footer.links.cookie'), to: '/cookie' },
      ],
    },
  ] as const;

  return (
    <footer className="bg-muted/30 border-t">
      <div className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-12">
        <div className="grid gap-10 sm:grid-cols-2 md:grid-cols-4">
          <div className="flex flex-col gap-2">
            <span className="text-lg font-semibold">{t('app.name')}</span>
            <p className="text-muted-foreground max-w-xs text-sm">{t('app.tagline')}</p>
          </div>

          <nav className="flex flex-col gap-3" aria-label={t('footer.sections.apps')}>
            <span className="text-sm font-medium">{t('footer.sections.apps')}</span>
            <ul className="flex flex-col gap-2">
              {APPS.map((app) => (
                <li key={app.slug}>
                  <Link
                    to={`/${app.slug}`}
                    className="text-muted-foreground hover:text-foreground text-sm transition-colors"
                  >
                    {t(`subapps.${app.slug}.title`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {staticSections.map((section) => (
            <nav key={section.title} className="flex flex-col gap-3" aria-label={section.title}>
              <span className="text-sm font-medium">{section.title}</span>
              <ul className="flex flex-col gap-2">
                {section.links.map((link) => (
                  <li key={link.to}>
                    <Link
                      to={link.to}
                      className="text-muted-foreground hover:text-foreground text-sm transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="text-muted-foreground flex flex-col items-center justify-between gap-2 border-t pt-6 text-xs sm:flex-row">
          <span>
            © {year} {t('app.name')}. {t('footer.rights')}
          </span>
          <nav className="flex gap-4" aria-label={t('footer.sections.legal')}>
            <Link to="/privacy" className="hover:text-foreground transition-colors">
              {t('footer.links.privacy')}
            </Link>
            <Link to="/cookie" className="hover:text-foreground transition-colors">
              {t('footer.links.cookie')}
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
};
