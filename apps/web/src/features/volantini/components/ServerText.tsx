// A message from the server: text between backticks shows as code, without the backticks.

import { codeParts } from '../lib/serverText.ts';

export const ServerText = ({ text }: { text: string }) =>
  codeParts(text).map((p, i) =>
    p.code ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a fixed text never move
      <code key={i} className="text-xs">
        {p.text}
      </code>
    ) : (
      p.text
    ),
  );
