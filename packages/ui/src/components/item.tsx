// Wrapper applicativo: isola l'app dal primitivo shadcn (./ui/item).
// Importa sempre da @rc/ui/components/item, mai dal primitivo.

export {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemHeader,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from './ui/item.tsx';
