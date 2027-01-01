import { createRouter } from '@tanstack/react-router';

import { routeTree } from './routeTree.gen.ts';

/**
 * La prima volta che la pagina si attiva nel browser la posizione non si tocca: l'ha già
 * messa lo script del server, e intanto chi legge può aver scorso. Senza, il router riporta
 * in cima e un clic finisce su un altro elemento.
 * Da togliere con la versione di @tanstack/router-core che contiene la correzione:
 * https://github.com/TanStack/router/pull/9416
 */
function keepFirstPosition() {
  let first = typeof window !== 'undefined';
  return () => {
    const restore = !first;
    first = false;
    return restore;
  };
}

export function getRouter() {
  const router = createRouter({
    routeTree,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    scrollRestoration: keepFirstPosition(),
  });
  return router;
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
