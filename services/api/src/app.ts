import { OpenAPIHono } from '@hono/zod-openapi';
import { createLogger, type Logger } from '@rc/config/pino';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { requestId } from 'hono/request-id';
import { localUser, type UserContext } from './lib/user.ts';
import { dispensaRouter } from './modules/dispensa/router.ts';
import { meRouter } from './modules/me/router.ts';
import type { VolantiniDeps } from './modules/volantini/deps.ts';
import { volantiniRouter } from './modules/volantini/router.ts';

type AppContext = UserContext & {
  Variables: UserContext['Variables'] & {
    logger: Logger;
    requestId: string;
  };
};

const log = createLogger({ service: 'api' });

export const createApp = (options: { volantini?: () => VolantiniDeps } = {}) => {
  const app = new OpenAPIHono<AppContext>();

  app.use('*', requestId());

  // CORS: il web gira su un'altra porta e chiama l'API. Origini ammesse da
  // WEB_ORIGIN (CSV), fallback all'origine di sviluppo.
  const allowedOrigins = (process.env.WEB_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim());
  app.use(
    '/api/*',
    cors({
      origin: (origin) => (allowedOrigins.includes(origin) ? origin : allowedOrigins[0]),
      allowHeaders: ['Content-Type'],
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    }),
  );

  app.use('*', async (c, next) => {
    const id = c.get('requestId');
    c.set('logger', log.child({ requestId: id, route: c.req.path }));
    return next();
  });

  app.onError((err, c) => {
    const logger = c.get('logger') ?? log;
    if (err instanceof HTTPException) {
      logger.warn({ status: err.status, msg: err.message }, 'http error');
      return c.json({ code: err.status, message: err.message }, err.status);
    }
    logger.error({ err }, 'unhandled error');
    return c.json({ code: 500, message: 'Errore interno del server' }, 500);
  });

  app.notFound((c) => c.json({ code: 404, message: 'Risorsa non trovata' }, 404));

  app.get('/api/health', (c) => c.json({ ok: true }));

  app.use('/api/me/*', localUser());
  app.route('/api/me', meRouter());

  app.use('/api/dispensa/*', localUser());
  app.route('/api/dispensa', dispensaRouter());

  app.use('/api/volantini/*', localUser());
  app.route('/api/volantini', volantiniRouter(options.volantini));

  // Generatore 3.1, come la versione dichiarata: i null escono come tipo `null`,
  // che openapi-typescript traduce in `T | null` anche per i riferimenti.
  app.doc31('/api/openapi.json', {
    openapi: '3.1.0',
    info: { title: 'risparmiocasa API', version: '0.0.0' },
  });

  return app;
};
