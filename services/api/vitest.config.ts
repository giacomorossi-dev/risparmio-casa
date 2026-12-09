import { defineConfig } from 'vitest/config';

export default defineConfig({
  // I test Volantini svuotano tabelle comuni: non possono girare in parallelo.
  test: { fileParallelism: false },
});
