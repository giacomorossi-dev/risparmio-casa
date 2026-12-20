import { createFileRoute, redirect } from '@tanstack/react-router';

// I preset ora si scelgono e si modificano nella scheda Offerte.
export const Route = createFileRoute('/volantini/preset')({
  beforeLoad: () => {
    throw redirect({ to: '/volantini', replace: true });
  },
});
