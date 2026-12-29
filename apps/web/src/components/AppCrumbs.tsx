import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@rc/ui/components/breadcrumb';
import { Link } from '@tanstack/react-router';
import { Fragment, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { type AppDef, appBySlug } from '../apps.ts';

type Props = {
  app: AppDef['slug'];
  /** Le pagine tra l'app e questa: il nome e il suo `Link` (senza figli, li mette il nome). */
  trail?: readonly { label: string; link: ReactElement }[] | undefined;
  /** Questa pagina. */
  current: string;
};

// Le breadcrumb delle pagine dentro un'app (Breadcrumb di shadcn): la prima voce è l'app, col suo
// cerchietto colorato (il cerchio del banner, in piccolo). È l'unico segno del colore dell'app in
// queste pagine: dice dove si è senza un banner in cima.
export function AppCrumbs({ app, trail = [], current }: Props) {
  const { t } = useTranslation();
  const def = appBySlug(app);
  const Icon = def.mascot;
  return (
    <Breadcrumb aria-label="Sei qui">
      <BreadcrumbList className="gap-2">
        <BreadcrumbItem>
          <BreadcrumbLink
            render={<Link to={def.path} activeOptions={{ exact: true }} />}
            className="text-foreground inline-flex items-center gap-2 font-medium"
          >
            <span
              aria-hidden="true"
              className="bg-app text-app-foreground shadow-glow inline-flex size-6 items-center justify-center rounded-full"
            >
              <Icon className="size-3.5" />
            </span>
            {t(`subapps.${app}.title`)}
          </BreadcrumbLink>
        </BreadcrumbItem>
        {trail.map(({ label, link }) => (
          <Fragment key={label}>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink render={link}>{label}</BreadcrumbLink>
            </BreadcrumbItem>
          </Fragment>
        ))}
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>{current}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
