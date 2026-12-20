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
const volantini = defaultVolantiniDeps();
if (!startVolantiniJobs({ env: process.env, ...volantini })) {
  // Lavori spenti: un volantino rimasto "in scaricamento" da un riavvio torna in
  // coda, e la coda resta ferma finché non si preme Riprendi.
  volantini.queue
    .hold("Coda non ripartita all'avvio (VOLANTINI_JOBS=off): premi Riprendi")
    .catch((err: unknown) => {
      console.error('Volantini: coda non rimessa in ordine all’avvio', err);
    });
}
