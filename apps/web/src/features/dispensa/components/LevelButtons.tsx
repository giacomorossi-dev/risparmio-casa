// I quattro livelli di una voce a occhio (Terminato, Poco, Medio, Tanto): un clic sceglie,
// quello scelto resta acceso.
import { Button } from '@rc/ui/components/button';
import { ButtonGroup } from '@rc/ui/components/button-group';

import { LEVELS, type Level, levelOf } from '../lib/stock.ts';

/** Il livello scelto prende il colore del suo significato (stile «Morbido»): Terminato, Poco, Medio, Tanto. */
const LEVEL_ON = [
  'bg-level-0 text-app-foreground hover:bg-level-0/80',
  'bg-level-1 text-app-foreground hover:bg-level-1/80',
  'bg-level-2 text-app-foreground hover:bg-level-2/80',
  'bg-level-3 text-app-foreground hover:bg-level-3/80',
] as const;

export function LevelButtons({
  name,
  level,
  onChoose,
}: {
  name: string;
  level: number | null;
  onChoose: (level: Level) => void;
}) {
  const current = levelOf(level);
  return (
    <ButtonGroup aria-label={`Quanto ${name} c’è`}>
      {LEVELS.map((label, i) => (
        <Button
          key={label}
          type="button"
          size="sm"
          variant={current === i ? 'default' : 'outline'}
          className={current === i ? LEVEL_ON[i] : undefined}
          aria-pressed={current === i}
          onClick={() => onChoose(i as Level)}
        >
          {label}
        </Button>
      ))}
    </ButtonGroup>
  );
}
