import { describe, expect, test } from 'vitest';

import { codeParts } from './serverText.ts';

describe('codeParts', () => {
  test('text between backticks is code, without the backticks', () => {
    expect(codeParts('Ollama non è avviato: lancia `bun run dev`')).toEqual([
      { text: 'Ollama non è avviato: lancia ', code: false },
      { text: 'bun run dev', code: true },
    ]);
    expect(codeParts('`a` e `b` poi c')).toEqual([
      { text: 'a', code: true },
      { text: ' e ', code: false },
      { text: 'b', code: true },
      { text: ' poi c', code: false },
    ]);
  });

  test('no backticks, an unpaired one or an empty pair: plain text as it is', () => {
    expect(codeParts('Il volantino non è più su dc')).toEqual([
      { text: 'Il volantino non è più su dc', code: false },
    ]);
    expect(codeParts('a ` b')).toEqual([{ text: 'a ` b', code: false }]);
    expect(codeParts('a `` b')).toEqual([{ text: 'a `` b', code: false }]);
    expect(codeParts('')).toEqual([]);
  });
});
