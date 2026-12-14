#!/usr/bin/env bun
/* biome-ignore-all lint/suspicious/noConsole: dev tool output */

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BIN, CACHE, hasModel, MODELS, OLLAMA_VERSION, ROOT, serveEnv } from './paths.ts';

const URL_VERSION = 'http://127.0.0.1:11434/api/version';

/** Copia con hard link (nessuno spazio in più); se non si può, copia vera. */
function copyTree(from: string, to: string) {
  mkdirSync(join(to, '..'), { recursive: true });
  if (spawnSync('cp', ['-al', from, to], { stdio: 'inherit' }).status === 0) return;
  console.log('   hard link non possibili, copio');
  const r = spawnSync('cp', ['-a', from, to], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`copia di ${from} fallita`);
}

function installProgram() {
  if (existsSync(BIN)) return;
  if (existsSync(join(CACHE, 'ollama'))) {
    console.log(`   copio Ollama da ${CACHE}/ollama`);
    copyTree(join(CACHE, 'ollama'), ROOT);
    return;
  }
  const url = `https://github.com/ollama/ollama/releases/download/v${OLLAMA_VERSION}/ollama-linux-amd64.tar.zst`;
  console.log(`   scarico ${url}`);
  mkdirSync(ROOT, { recursive: true });
  const r = spawnSync('sh', ['-c', `curl -fL "${url}" | tar --zstd -x -C "${ROOT}"`], {
    stdio: 'inherit',
  });
  if (r.status !== 0 || !existsSync(BIN)) throw new Error('download di Ollama fallito');
}

function checkVersion() {
  const out = spawnSync(BIN, ['--version'], { encoding: 'utf8' });
  if (!`${out.stdout}${out.stderr}`.includes(OLLAMA_VERSION)) {
    console.warn(`   attenzione: la versione di Ollama non è la ${OLLAMA_VERSION}`);
  }
}

async function pullModel() {
  const server = spawn(BIN, ['serve'], { env: { ...process.env, ...serveEnv() }, stdio: 'ignore' });
  try {
    const deadline = Date.now() + 30_000;
    let up = false;
    while (Date.now() < deadline && !up) {
      up = await fetch(URL_VERSION).then(
        (r) => r.ok,
        () => false,
      );
      if (!up) await new Promise((r) => setTimeout(r, 500));
    }
    if (!up) throw new Error('Ollama non risponde dopo 30 s');
    const r = spawnSync(BIN, ['pull', 'qwen3-vl:4b-instruct'], {
      stdio: 'inherit',
      env: { ...process.env, ...serveEnv() },
    });
    if (r.status !== 0) throw new Error('pull del modello fallito');
  } finally {
    server.kill();
  }
}

installProgram();
checkVersion();
if (hasModel()) {
  console.log('   modello già presente');
} else if (existsSync(join(CACHE, 'models'))) {
  console.log(`   copio i modelli da ${CACHE}/models`);
  copyTree(join(CACHE, 'models'), MODELS);
} else {
  await pullModel();
}
