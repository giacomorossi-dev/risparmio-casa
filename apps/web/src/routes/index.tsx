import { buttonVariants } from '@rc/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@rc/ui/components/card';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { APPS } from '../apps.ts';
import { MascotSlot } from '../components/MascotSlot.tsx';

export const Route = createFileRoute('/')({
  component: HomePage,
});

function HomePage() {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-12">
      <section className="flex flex-col gap-4 py-10">
        <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{t('home.heroTitle')}</h1>
        <p className="text-muted-foreground max-w-2xl text-lg">{t('home.heroSubtitle')}</p>
        <div className="flex gap-3 pt-2">
          {/* Un link, non un pulsante: porta alle card qui sotto. */}
          <a href="#subapps" className={buttonVariants({ size: 'lg' })}>
            {t('home.ctaSecondary')}
          </a>
        </div>
      </section>

      <section id="subapps" className="grid gap-6 sm:grid-cols-2">
        {APPS.map((app) => (
          <Card key={app.slug} className={`theme-${app.theme}`}>
            <CardHeader>
              <MascotSlot
                icon={app.mascot}
                label={t(`subapps.${app.slug}.title`)}
                className="mb-2"
              />
              <CardTitle>{t(`subapps.${app.slug}.title`)}</CardTitle>
              <CardDescription>{t(`subapps.${app.slug}.description`)}</CardDescription>
            </CardHeader>
            <CardContent>
              {/* Un link vero (Base UI con nativeButton={false} gli darebbe il ruolo di pulsante),
                  col nome dell'app per chi usa un lettore di schermo: quattro «Apri» uguali non dicono dove. */}
              <Link
                to={app.path}
                aria-label={`${t('common.open')} ${t(`subapps.${app.slug}.title`)}`}
                className={buttonVariants({ variant: 'outline' })}
              >
                {t('common.open')} <ArrowRight aria-hidden />
              </Link>
            </CardContent>
          </Card>
        ))}
      </section>
    </div>
  );
}
