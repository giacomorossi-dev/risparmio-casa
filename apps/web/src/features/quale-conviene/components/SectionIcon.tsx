import type { ReactNode } from 'react';

export default function SectionIcon({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="bg-app text-app-foreground shadow-glow inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl [&>svg]:h-4 [&>svg]:w-4"
    >
      {children}
    </span>
  );
}
