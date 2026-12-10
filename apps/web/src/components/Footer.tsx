import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { APPS } from '../apps.ts';

export const Footer = () => {
  const { t } = useTranslation();

  return (
    <footer className="bg-muted/30 border-t">
      <div className="mx-auto grid max-w-5xl gap-10 px-6 py-12 sm:grid-cols-2">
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
      </div>
    </footer>
  );
};
