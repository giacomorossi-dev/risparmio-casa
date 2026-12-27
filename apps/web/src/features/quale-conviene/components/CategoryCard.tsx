import { Card, CardDescription, CardHeader, CardTitle } from '@rc/ui/components/card';
import { Link } from '@tanstack/react-router';
import { ArrowRight, Sparkles } from 'lucide-react';
import type { CategoryDefinition } from '../lib/pricing.ts';

interface Props {
  category: CategoryDefinition;
  /** Surfaced when a search query matched via this keyword (synonym hint). */
  matchedKeyword?: string | undefined;
}

export default function CategoryCard({ category, matchedKeyword }: Props) {
  return (
    <Link
      to="/quale-conviene/$category"
      params={{ category: category.slug }}
      className="group block"
    >
      <Card className="relative h-full overflow-hidden transition-shadow duration-200">
        {/* Gradient overlay — fades via opacity so the transition is smooth in
            both directions (background-image alone isn't animatable). */}
        <div
          aria-hidden="true"
          className="bg-app-soft pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        />
        <CardHeader className="relative">
          <CardTitle className="flex items-center justify-between gap-2">
            <span className="group-hover:text-app-soft-foreground transition-colors duration-200">
              {category.name}
            </span>
            <ArrowRight className="text-muted-foreground h-6 w-6 shrink-0 transition-all duration-200 group-hover:translate-x-1.5 group-hover:text-app-soft-foreground" />
          </CardTitle>
          <CardDescription className="group-hover:text-app-soft-foreground line-clamp-3 transition-colors duration-200">
            {category.description}
          </CardDescription>
          {matchedKeyword && (
            <p className="mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-xs leading-none font-medium text-emerald-700 transition-colors duration-200 dark:bg-emerald-950/40 dark:text-emerald-300">
              <Sparkles className="h-3 w-3" />
              include <strong className="font-semibold">«{matchedKeyword}»</strong>
            </p>
          )}
        </CardHeader>
      </Card>
    </Link>
  );
}
