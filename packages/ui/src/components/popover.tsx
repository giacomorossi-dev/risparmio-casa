// Wrapper applicativo: isola l'app dal primitivo shadcn (./ui/popover).
// Importa sempre da @rc/ui/components/popover, mai dal primitivo.

export {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from './ui/popover.tsx';
