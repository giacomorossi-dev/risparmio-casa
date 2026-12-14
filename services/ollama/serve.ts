#!/usr/bin/env bun
/* biome-ignore-all lint/suspicious/noConsole: dev tool output */

// Ollama per `bun run dev`. Qualunque cosa gli succeda, questo processo esce
// con 0: con un errore turbo fermerebbe anche l'API e il sito, che senza Ollama
// funzionano (ricerca, elenco); la coda dice da sé che Ollama non risponde.

import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { OLLAMA_DEFAULT_URL } from '@rc/reader';
import { BIN, serveEnv } from './paths.ts';
import { afterDeath, systemdUnusable } from './restart.ts';

if (!existsSync(BIN)) {
  console.log('Ollama non preparato: lancia `bun run dev:bootstrap`');
  process.exit(0);
}

const url = process.env.OLLAMA_URL ?? OLLAMA_DEFAULT_URL;
const answers = () =>
  fetch(`${url}/api/version`).then(
    (r) => r.ok,
    () => false,
  );
if (await answers()) {
  console.log(`Ollama già avviato su ${url}`);
  process.exit(0);
}

const env = Object.entries(serveEnv()).map(([k, v]) => `${k}=${v}`);
const serve = ['nice', '-n', '10', BIN, 'serve'];
// Una scope transitoria di systemd tiene Ollama sotto controllo dell'utente (niente unità fisse:
// una rimasta da un'uscita brusca bloccherebbe il riavvio). OOMPolicy=continue: se il kernel
// uccide per memoria il runner del modello, il server resta su (lo user manager, con
// DefaultOOMPolicy=stop, fermerebbe tutta la scope).
let viaSystemd = spawnSync('systemd-run', ['--version'], { stdio: 'ignore' }).status === 0;
const systemdArgs = ['--user', '--scope', '--collect', '-q', '-p', 'OOMPolicy=continue'];

const launch = (): ChildProcess =>
  viaSystemd
    ? spawn('systemd-run', [...systemdArgs, 'env', ...env, ...serve], { stdio: 'inherit' })
    : spawn(serve[0] as string, serve.slice(1), {
        stdio: 'inherit',
        env: { ...process.env, ...serveEnv() },
      });

let child: ChildProcess | null = null;
let restartTimer: ReturnType<typeof setTimeout> | undefined;
let stopping = false;
/** Morti di fila entro 2 minuti dall'avvio. */
let quickDeaths = 0;

function start(): void {
  const startedAt = Date.now();
  const withSystemd = viaSystemd;
  const proc = launch();
  child = proc;
  let spawnError: Error | null = null;
  let answered = false;
  // Con systemd-run: finché Ollama non risponde, lo si chiede ogni mezzo secondo
  // (un'uscita con errore prima di allora è di systemd-run).
  const probe = withSystemd
    ? setInterval(() => {
        void answers().then((ok) => {
          if (!ok) return;
          answered = true;
          clearInterval(probe);
        });
      }, 500)
    : undefined;

  proc.on('error', (err) => {
    spawnError = err;
  });
  // 'close' arriva sempre, anche dopo un 'error' all'avvio.
  proc.on('close', (code, signal) => {
    clearInterval(probe);
    child = null;
    if (stopping) process.exit(0);

    const uptimeMs = Date.now() - startedAt;
    if (
      withSystemd &&
      systemdUnusable({ spawnFailed: spawnError !== null, code, uptimeMs, answered })
    ) {
      console.log('Ollama: systemd-run non funziona qui, lo avvio direttamente con nice');
      viaSystemd = false;
      start();
      return;
    }

    const how = spawnError?.message ?? (signal ? `segnale ${signal}` : `codice ${code}`);
    const next = afterDeath(quickDeaths, uptimeMs);
    quickDeaths = next.quickDeaths;
    if (next.restartIn === null) {
      console.log(
        `Ollama non riparte: si è fermato ${quickDeaths} volte di fila appena avviato (l'ultima: ${how}). API e sito restano accesi.`,
      );
      process.exit(0);
    }
    console.log(`Ollama si è fermato (${how}): riparte fra ${next.restartIn / 1000} s`);
    restartTimer = setTimeout(start, next.restartIn);
  });
}

// Ctrl+C / stop di turbo: Ollama si ferma e non riparte; si esce con 0.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    stopping = true;
    clearTimeout(restartTimer);
    // Il 'close' di Ollama fa uscire; senza Ollama acceso si esce subito.
    if (child) child.kill(signal);
    else process.exit(0);
  });
}

start();
