import { buttonVariants } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { APPS } from '../apps.ts';
import { MascotSlot } from '../components/MascotSlot.tsx';

export const Route = createFileRoute('/')({
  component: HomePage,
});

// La home dello stile «Morbido» (docs/superpowers/specs/2026-12-27-stile-morbido-design.md):
// il banner lilla coi quattro cerchi delle app che si accendono, «Le app» scritto a mano e una
// scheda per app, tinta del suo colore.
function HomePage() {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-16">
      <section className="bg-app-soft text-app-soft-foreground relative flex items-center gap-12 rounded-[2rem] px-6 py-12 sm:px-12 sm:py-16">
        <span
          aria-hidden="true"
          className="absolute -top-4 left-[calc(50%-4.5rem)] h-8 w-36 -rotate-2 border border-black/5 bg-white/60 dark:border-white/10 dark:bg-white/15"
        />
        <div className="flex max-w-2xl flex-1 flex-col gap-4">
          <h1 className="text-4xl leading-[1.04] font-bold tracking-tight md:text-6xl">
            {t('home.heroTitle')}
          </h1>
          <p className="max-w-[30em] text-base sm:text-lg">{t('home.heroSubtitle')}</p>
          <div className="pt-2">
            {/* Un link, non un pulsante: porta alle schede qui sotto. */}
            <a
              href="#subapps"
              className={cn(buttonVariants({ size: 'lg' }), 'h-12 px-6 text-base')}
            >
              {t('home.ctaSecondary')}
            </a>
          </div>
        </div>
        {/* Un cerchio per app, tre per riga e il resto centrato sotto. */}
        <div
          aria-hidden="true"
          className="hidden w-[272px] shrink-0 flex-wrap justify-center gap-4 lg:flex"
        >
          {APPS.map((app) => {
            const Icon = app.mascot;
            return (
              <span
                key={app.slug}
                className={`theme-${app.theme} bg-app text-app-foreground shadow-glow flex size-20 items-center justify-center rounded-full`}
              >
                <Icon className="size-8" />
              </span>
            );
          })}
        </div>
      </section>

      <section id="subapps" aria-labelledby="subapps-title" className="flex flex-col gap-6">
        <h2 id="subapps-title" className="font-hand text-5xl leading-none font-bold">
          {t('home.appsTitle')}
        </h2>
        <div className="grid gap-6 sm:grid-cols-2">
          {APPS.map((app) => (
            <div
              key={app.slug}
              className={`theme-${app.theme} bg-app-soft text-app-soft-foreground flex flex-col gap-4 rounded-[1.75rem] p-6`}
            >
              <MascotSlot icon={app.mascot} label={t(`subapps.${app.slug}.title`)} />
              <div className="flex flex-col gap-2">
                <h3 className="text-2xl font-bold">{t(`subapps.${app.slug}.title`)}</h3>
                <p className="text-base">{t(`subapps.${app.slug}.description`)}</p>
              </div>
              <div className="mt-auto pt-2">
                {/* Un link vero (Base UI con nativeButton={false} gli darebbe il ruolo di pulsante),
                    col nome dell'app per chi usa un lettore di schermo: quattro «Apri» uguali non dicono dove. */}
                <Link
                  to={app.path}
                  aria-label={`${t('common.open')} ${t(`subapps.${app.slug}.title`)}`}
                  className={buttonVariants()}
                >
                  {t('common.open')} <ArrowRight aria-hidden />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
