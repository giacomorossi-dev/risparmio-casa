import { buttonVariants } from '@rc/ui/components/button';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from '@rc/ui/components/navigation-menu';
import { Separator } from '@rc/ui/components/separator';
import { Link } from '@tanstack/react-router';
import { Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { APPS } from '../apps.ts';
import { ToolsButton } from '../features/utilita/panel/ToolsPanel.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

export const Header = () => {
  const { t } = useTranslation();

  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
        {/* Il logo: un pallino per app, nel suo colore, tre per riga e il resto centrato sotto.
            Sul telefono il nome sta su due righe strette, alte quanto i pulsanti accanto. */}
        <Link
          to="/"
          className="flex items-center gap-2 text-base leading-4 font-semibold sm:text-lg sm:leading-7"
        >
          <span
            aria-hidden="true"
            className="flex w-[38px] shrink-0 flex-wrap justify-center gap-1"
          >
            {APPS.map((app) => (
              <span key={app.slug} className={`theme-${app.theme} bg-app size-2.5 rounded-full`} />
            ))}
          </span>
          {t('app.name')}
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          <NavigationMenu>
            <NavigationMenuList>
              <NavigationMenuItem>
                <NavigationMenuTrigger>{t('nav.apps')}</NavigationMenuTrigger>
                <NavigationMenuContent>
                  <ul className="grid w-[22rem] gap-1 p-1">
                    {APPS.map((app) => {
                      const Icon = app.mascot;
                      return (
                        <li key={app.slug} className={`theme-${app.theme}`}>
                          <NavigationMenuLink
                            render={<Link to={`/${app.slug}`} />}
                            className="hover:bg-app-soft hover:text-app-soft-foreground focus:bg-app-soft focus:text-app-soft-foreground"
                          >
                            <span className="bg-app text-app-foreground flex size-8 shrink-0 items-center justify-center rounded-xl">
                              <Icon className="size-4" aria-hidden="true" />
                            </span>
                            <span className="flex flex-col gap-1">
                              <span className="leading-none font-semibold">
                                {t(`subapps.${app.slug}.title`)}
                              </span>
                              <span className="text-xs leading-snug opacity-80">
                                {t(`subapps.${app.slug}.description`)}
                              </span>
                            </span>
                          </NavigationMenuLink>
                        </li>
                      );
                    })}
                  </ul>
                </NavigationMenuContent>
              </NavigationMenuItem>
            </NavigationMenuList>
          </NavigationMenu>

          <ToolsButton />

          <div className="mx-1 hidden h-6 sm:block">
            <Separator orientation="vertical" className="h-full" />
          </div>

          <Link
            to="/impostazioni"
            className={buttonVariants({ variant: 'ghost', size: 'icon' })}
            aria-label={t('nav.settings')}
            title={t('nav.settings')}
          >
            <Settings />
          </Link>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
};
