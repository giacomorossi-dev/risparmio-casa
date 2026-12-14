#!/usr/bin/env bun
/* biome-ignore-all lint/suspicious/noConsole: dev tool output */

import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { OLLAMA_DEFAULT_URL } from '@rc/reader';
import { BIN, serveEnv } from './paths.ts';

if (!existsSync(BIN)) {
  console.log('Ollama non preparato: lancia `bun run dev:bootstrap`');
  process.exit(0);
}

const url = process.env.OLLAMA_URL ?? OLLAMA_DEFAULT_URL;
const running = await fetch(`${url}/api/version`).then(
  (r) => r.ok,
  () => false,
);
if (running) {
  console.log(`Ollama già avviato su ${url}`);
  process.exit(0);
}

const env = Object.entries(serveEnv()).map(([k, v]) => `${k}=${v}`);
const serve = ['nice', '-n', '10', BIN, 'serve'];
// Una scope transitoria di systemd tiene Ollama sotto controllo dell'utente (niente unità fisse:
// una rimasta da un'uscita brusca bloccherebbe il riavvio).
const hasSystemd = spawnSync('systemd-run', ['--version'], { stdio: 'ignore' }).status === 0;
const child = hasSystemd
  ? spawn('systemd-run', ['--user', '--scope', '--collect', '-q', 'env', ...env, ...serve], {
      stdio: 'inherit',
    })
  : spawn(serve[0] as string, serve.slice(1), {
      stdio: 'inherit',
      env: { ...process.env, ...serveEnv() },
    });

// Ctrl+C / stop di turbo: il segnale arriva al figlio, che nella scope muore con essa.
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => child.kill(signal));
child.on('exit', (code) => process.exit(code ?? 0));
