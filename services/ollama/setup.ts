#!/usr/bin/env bun
/* biome-ignore-all lint/suspicious/noConsole: dev tool output */

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { BIN, CACHE, hasModel, MODELS, OLLAMA_VERSION, ROOT, serveEnv } from './paths.ts';

const URL_VERSION = 'http://127.0.0.1:11434/api/version';

const answers = () =>
  fetch(URL_VERSION).then(
    (r) => r.ok,
    () => false,
  );

/** Copia con hard link (nessuno spazio in più); se non si può, copia vera. `to` non deve esistere. */
function copyTree(from: string, to: string) {
  rmSync(to, { recursive: true, force: true });
  if (spawnSync('cp', ['-al', from, to], { stdio: 'inherit' }).status === 0) return;
  console.log('   hard link non possibili, copio');
  rmSync(to, { recursive: true, force: true });
  if (spawnSync('cp', ['-a', from, to], { stdio: 'inherit' }).status !== 0) {
    throw new Error(`copia di ${from} fallita`);
  }
}

/** Prepara in una cartella temporanea e sposta a lavoro finito: l'installazione non resta mai a metà. */
function atomically(name: string, fill: (tmp: string) => void, commit: (tmp: string) => void) {
  mkdirSync(ROOT, { recursive: true });
  const tmp = join(ROOT, `.tmp-${name}-${process.pid}`);
  rmSync(tmp, { recursive: true, force: true });
  try {
    fill(tmp);
    commit(tmp);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const programRuns = () =>
  existsSync(BIN) && spawnSync(BIN, ['--version'], { stdio: 'ignore' }).status === 0;

function installProgram() {
  if (programRuns()) return;
  if (existsSync(BIN)) console.log('   il programma installato non parte: lo reinstallo');
  atomically(
    'bin',
    (tmp) => {
      if (existsSync(join(CACHE, 'ollama'))) {
        console.log(`   copio Ollama da ${CACHE}/ollama`);
        copyTree(join(CACHE, 'ollama'), tmp);
        return;
      }
      const url = `https://github.com/ollama/ollama/releases/download/v${OLLAMA_VERSION}/ollama-linux-amd64.tar.zst`;
      console.log(`   scarico ${url}`);
      mkdirSync(tmp, { recursive: true });
      const archive = join(tmp, 'ollama.tar.zst');
      if (spawnSync('curl', ['-fL', '-o', archive, url], { stdio: 'inherit' }).status !== 0) {
        throw new Error('download di Ollama fallito');
      }
      if (
        spawnSync('tar', ['--zstd', '-x', '-f', archive, '-C', tmp], { stdio: 'inherit' })
          .status !== 0
      ) {
        throw new Error('estrazione di Ollama fallita');
      }
    },
    (tmp) => {
      for (const dir of ['bin', 'lib']) {
        rmSync(join(ROOT, dir), { recursive: true, force: true });
        if (existsSync(join(tmp, dir))) renameSync(join(tmp, dir), join(ROOT, dir));
      }
    },
  );
  if (!programRuns()) throw new Error(`Ollama non è installato correttamente in ${ROOT}`);
}

function checkVersion() {
  const out = spawnSync(BIN, ['--version'], { encoding: 'utf8' });
  if (!`${out.stdout}${out.stderr}`.includes(OLLAMA_VERSION)) {
    console.warn(`   attenzione: la versione di Ollama non è la ${OLLAMA_VERSION}`);
  }
}

function copyModels() {
  console.log(`   copio i modelli da ${CACHE}/models`);
  atomically(
    'models',
    (tmp) => copyTree(join(CACHE, 'models'), tmp),
    (tmp) => {
      rmSync(MODELS, { recursive: true, force: true });
      renameSync(tmp, MODELS);
    },
  );
}

async function pullModel() {
  if (await answers()) throw new Error('C’è già un Ollama su 11434: fermalo e rilancia');
  const env = { ...process.env, ...serveEnv() };
  const server = spawn(BIN, ['serve'], { env, stdio: 'ignore' });
  try {
    const deadline = Date.now() + 30_000;
    let up = false;
    while (Date.now() < deadline && !up) {
      up = await answers();
      if (!up) await new Promise((r) => setTimeout(r, 500));
    }
    if (!up) throw new Error('Ollama non risponde dopo 30 s');
    if (spawnSync(BIN, ['pull', 'qwen3-vl:4b-instruct'], { stdio: 'inherit', env }).status !== 0) {
      throw new Error('pull del modello fallito');
    }
  } finally {
    server.kill();
  }
}

installProgram();
checkVersion();
if (hasModel()) {
  console.log('   modello già presente');
} else {
  if (existsSync(join(CACHE, 'models'))) copyModels();
  else await pullModel();
  if (!hasModel()) throw new Error('il modello qwen3-vl:4b-instruct non risulta installato');
}
