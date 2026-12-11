import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { defaultVolantiniDeps } from './modules/volantini/deps.ts';
import { startVolantiniJobs } from './modules/volantini/jobs.ts';

const port = Number(process.env.API_PORT ?? 4101);
// Solo in locale: senza API_HOST non si è raggiungibili dalla rete.
const hostname = process.env.API_HOST ?? '127.0.0.1';

serve({ fetch: createApp().fetch, port, hostname }, (info) => {
  // biome-ignore lint/suspicious/noConsole: dev bootstrap output
  console.log(`API in ascolto su http://${hostname}:${info.port}`);
});

// I lavori in background partono solo da qui, mai da createApp() (test, OpenAPI).
startVolantiniJobs({ env: process.env, ...defaultVolantiniDeps() });
