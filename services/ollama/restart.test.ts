import { describe, expect, it } from 'vitest';

import { afterDeath, QUICK_RUN, systemdUnusable } from './restart.ts';

describe('afterDeath', () => {
  it('riavvia con attesa crescente: 2 s, 10 s, 30 s, poi 30 s', () => {
    let quickDeaths = 0;
    const delays: (number | null)[] = [];
    for (let i = 0; i < 4; i++) {
      const next = afterDeath(quickDeaths, 1_000);
      quickDeaths = next.quickDeaths;
      delays.push(next.restartIn);
    }
    expect(delays).toEqual([2_000, 10_000, 30_000, 30_000]);
  });

  it('alla 5ª morte di fila entro 2 minuti dall’avvio smette', () => {
    expect(afterDeath(4, 1_000)).toEqual({ quickDeaths: 5, restartIn: null });
    expect(afterDeath(4, QUICK_RUN)).toEqual({ quickDeaths: 5, restartIn: null });
  });

  it('un avvio che dura più di 2 minuti azzera il conteggio', () => {
    expect(afterDeath(4, QUICK_RUN + 1)).toEqual({ quickDeaths: 0, restartIn: 2_000 });
    expect(afterDeath(0, 1_000)).toEqual({ quickDeaths: 1, restartIn: 2_000 });
  });
});

describe('systemdUnusable', () => {
  const exit = { spawnFailed: false, code: 1, uptimeMs: 500, answered: false };

  it('non parte, o esce con errore entro 2 s senza che Ollama abbia mai risposto', () => {
    expect(systemdUnusable({ ...exit, spawnFailed: true, code: null })).toBe(true);
    expect(systemdUnusable(exit)).toBe(true);
  });

  it('altrimenti è Ollama che si è fermato', () => {
    expect(systemdUnusable({ ...exit, answered: true })).toBe(false);
    expect(systemdUnusable({ ...exit, uptimeMs: 5_000 })).toBe(false);
    expect(systemdUnusable({ ...exit, code: 0 })).toBe(false);
    // Ucciso da un segnale (OOM killer, kill -9): non è systemd-run.
    expect(systemdUnusable({ ...exit, code: null })).toBe(false);
  });
});
