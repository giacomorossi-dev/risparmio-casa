import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OLLAMA_DEFAULT_URL } from '@rc/reader';

export const OLLAMA_VERSION = '0.40.4';

/** <repo>/.ollama: programma e modelli, fuori da git. */
export const ROOT = fileURLToPath(new URL('../../.ollama', import.meta.url));
export const BIN = join(ROOT, 'bin', 'ollama');
export const MODELS = join(ROOT, 'models');
/** Cache locale con una copia già scaricata (evita il download). */
export const CACHE = join(homedir(), '.cache', 'dvc-extraction-test');

/** Dove ascolta l'Ollama del progetto e dove lo cerca l'API: `OLLAMA_URL`, se impostato. */
export const ollamaUrl = (): string => process.env.OLLAMA_URL ?? OLLAMA_DEFAULT_URL;

export function serveEnv(): Record<string, string> {
  return {
    OLLAMA_MODELS: MODELS,
    OLLAMA_VULKAN: '1',
    OLLAMA_IGPU_ENABLE: '1',
    OLLAMA_HOST: new URL(ollamaUrl()).host,
    OLLAMA_KEEP_ALIVE: '10m',
    OLLAMA_MAX_LOADED_MODELS: '1',
  };
}

export function hasModel(): boolean {
  return existsSync(
    join(MODELS, 'manifests', 'registry.ollama.ai', 'library', 'qwen3-vl', '4b-instruct'),
  );
}
