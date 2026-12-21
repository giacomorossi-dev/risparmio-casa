import { describe, expect, it, vi } from 'vitest';

import { createSaver, type SaveState } from './saver.ts';

/** Lascia girare le promesse già risolte. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Un salvataggio lento: ogni chiamata resta in corso finché il test non la fa finire. */
function slowSave() {
  const calls: number[] = [];
  const running: (() => void)[] = [];
  const save = (value: number) => {
    calls.push(value);
    return new Promise<void>((resolve) => running.push(resolve));
  };
  const finish = async () => {
    running.shift()?.();
    await flush();
  };
  return { calls, save, finish };
}

describe('createSaver', () => {
  it('manda i salvataggi in ordine, saltando quelli superati', async () => {
    const { calls, save, finish } = slowSave();
    const states: SaveState[] = [];
    const saver = createSaver(save, (s) => states.push(s));

    saver.push(1);
    saver.push(2);
    saver.push(3);
    // Uno alla volta: 2 e 3 aspettano che 1 finisca.
    expect(calls).toEqual([1]);
    expect(states.at(-1)).toEqual({ saving: true, error: null });

    await finish();
    expect(calls).toEqual([1, 3]);
    expect(states.at(-1)?.saving).toBe(true);

    await finish();
    expect(calls).toEqual([1, 3]);
    expect(states.at(-1)).toEqual({ saving: false, error: null });
  });

  it('segnala un salvataggio fallito e lo pulisce al successivo riuscito', async () => {
    let fail = true;
    const save = async () => {
      if (fail) {
        fail = false;
        throw new Error('il server non risponde');
      }
    };
    const states: SaveState[] = [];
    const saver = createSaver(save, (s) => states.push(s));

    saver.push(1);
    await flush();
    expect(states.at(-1)).toEqual({
      saving: false,
      error: 'Non salvato: il server non risponde',
    });

    saver.push(2);
    await flush();
    expect(states.at(-1)).toEqual({ saving: false, error: null });
  });

  it('senza push non salva niente', async () => {
    const save = vi.fn(async () => {});
    const states: SaveState[] = [];
    createSaver(save, (s) => states.push(s));

    await flush();
    expect(save).not.toHaveBeenCalled();
    expect(states).toEqual([]);
  });

  it('idle aspetta che finisca il salvataggio in corso e quello in attesa', async () => {
    const { calls, save, finish } = slowSave();
    const saver = createSaver(save, () => {});
    let idle = false;
    await saver.idle();
    saver.push(1);
    saver.push(2);
    void saver.idle().then(() => {
      idle = true;
    });
    await flush();
    expect(idle).toBe(false);
    await finish();
    expect(calls).toEqual([1, 2]);
    expect(idle).toBe(false);
    await finish();
    expect(idle).toBe(true);
  });

  it('saved() toglie l’errore: il server ha già il valore, arrivato per un’altra strada', async () => {
    const states: SaveState[] = [];
    const saver = createSaver(
      () => Promise.reject(new Error('giù')),
      (s) => states.push(s),
    );
    saver.push(1);
    await flush();
    expect(states.at(-1)).toEqual({ saving: false, error: 'Non salvato: giù' });
    saver.saved();
    expect(states.at(-1)).toEqual({ saving: false, error: null });
  });
});
