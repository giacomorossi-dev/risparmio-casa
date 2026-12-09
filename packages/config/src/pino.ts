import pino, { type LoggerOptions } from 'pino';

type CreateLoggerArgs = {
  service: string;
  level?: pino.LevelWithSilent | undefined;
};

export const createLogger = ({ service, level }: CreateLoggerArgs) => {
  const isDev = process.env.NODE_ENV !== 'production';

  const options: LoggerOptions = {
    level: level ?? (isDev ? 'debug' : 'info'),
    base: { service },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        '*.password',
        '*.token',
        '*.secret',
      ],
      censor: '[REDACTED]',
    },
  };

  if (isDev) {
    options.transport = {
      target: 'pino-pretty',
      options: { colorize: true, translateTime: 'HH:MM:ss.l' },
    };
  }

  return pino(options);
};

export type Logger = ReturnType<typeof createLogger>;
