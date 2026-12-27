// I quattro livelli di una voce a occhio (Finito, Poco, Medio, Tanto): un clic sceglie,
// quello scelto resta acceso.
import { Button } from '@rc/ui/components/button';
import { ButtonGroup } from '@rc/ui/components/button-group';

import { LEVELS, type Level, levelOf } from '../lib/stock.ts';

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
          aria-pressed={current === i}
          onClick={() => onChoose(i as Level)}
        >
          {label}
        </Button>
      ))}
    </ButtonGroup>
  );
}
