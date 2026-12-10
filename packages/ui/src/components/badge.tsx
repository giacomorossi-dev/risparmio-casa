// Wrapper applicativo: isola l'app dal primitivo shadcn (./ui/badge).
// Importa sempre da @rc/ui/components/badge, mai dal primitivo.

export { Badge, badgeVariants } from './ui/badge.tsx';
