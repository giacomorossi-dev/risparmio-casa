// Wrapper applicativo: isola l'app dal primitivo shadcn (./ui/empty).
// Importa sempre da @rc/ui/components/empty, mai dal primitivo.

export {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from './ui/empty.tsx';
