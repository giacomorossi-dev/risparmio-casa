import { DOWNLOAD_LEVELS, type DownloadLevel } from '@rc/dc/model';
import { Card, CardContent, CardHeader, CardTitle } from '@rc/ui/components/card';
import { Checkbox } from '@rc/ui/components/checkbox';
import { cn } from '@rc/ui/lib/utils';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { makeApiClient } from '../lib/api.ts';

export const Route = createFileRoute('/impostazioni')({
  head: () => ({
    meta: [{ title: 'Impostazioni · Risparmio Casa' }],
  }),
  component: SettingsPage,
});

const LEVELS = Object.keys(DOWNLOAD_LEVELS) as DownloadLevel[];

/**
 * A setting kept by the API: read once, saved at once on change, put back if
 * the save fails. null until the server answers. Saves go one after the
 * other, in order; only the latest decides: if it fails, the setting goes
 * back to the last value the server took.
 */
function useApiSetting<T>(
  read: () => Promise<T | null>,
  write: (value: T) => Promise<boolean>,
  onUnreachable: (down: boolean) => void,
) {
  const [value, setValue] = useState<T | null>(null);
  const saved = useRef<T | null>(null);
  const saving = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef(0);
  const io = useRef({ read, write, onUnreachable });
  useEffect(() => {
    io.current = { read, write, onUnreachable };
  });
  useEffect(() => {
    let current = true;
    io.current.read().then(
      (v) => {
        if (!current) return;
        if (v === null) io.current.onUnreachable(true);
        else {
          saved.current = v;
          setValue(v);
        }
      },
      () => current && io.current.onUnreachable(true),
    );
    return () => {
      current = false;
    };
  }, []);
  const change = (next: T) => {
    const turn = ++latest.current;
    setValue(next);
    io.current.onUnreachable(false);
    saving.current = saving.current.then(async () => {
      const ok = await io.current.write(next).catch(() => false);
      if (ok) saved.current = next;
      else if (turn === latest.current) {
        setValue(saved.current);
        io.current.onUnreachable(true);
      }
    });
  };
  return [value, change] as const;
}

/** Un livello di risorse come una scelta: nome, pallino e, sotto, cosa cambia a parole. */
function LevelChoice({
  value,
  chosen,
  disabled,
  onChoose,
}: {
  value: DownloadLevel;
  chosen: boolean;
  disabled: boolean;
  onChoose: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <button
      type="button"
      aria-pressed={chosen}
      aria-labelledby={`${id}-name`}
      aria-describedby={`${id}-hint`}
      disabled={disabled}
      onClick={onChoose}
      className={cn(
        'hover:bg-muted/60 focus-visible:ring-ring/50 grid content-start gap-2 rounded-lg border p-3 text-left text-sm outline-none focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-50',
        chosen && 'border-primary bg-primary/5 hover:bg-primary/5',
      )}
    >
      <span className="flex items-center gap-2 font-medium">
        {/* Il pallino c'è sempre, pieno su quello scelto: come una scelta tra opzioni. */}
        <span
          aria-hidden
          className={cn(
            'size-4 shrink-0 rounded-full border',
            chosen && 'border-primary bg-primary ring-background ring-3 ring-inset',
          )}
        />
        <span id={`${id}-name`}>{DOWNLOAD_LEVELS[value].label}</span>
      </span>
      <span id={`${id}-hint`} className="text-muted-foreground">
        {t(`settings.volantini.levels.${value}`)}
      </span>
    </button>
  );
}

function LevelSetting({
  level,
  onChange,
}: {
  level: DownloadLevel | null;
  onChange: (level: DownloadLevel) => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{t('settings.volantini.level')}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {LEVELS.map((l) => (
          <LevelChoice
            key={l}
            value={l}
            chosen={level === l}
            disabled={level === null}
            onChoose={() => onChange(l)}
          />
        ))}
      </div>
    </fieldset>
  );
}

/**
 * The site's settings. For now one section, Volantini: the "solo spesa"
 * switch and the resource level, read from the API and saved at once
 * (disabled until the server answers), and the link to import old data.
 */
function SettingsPage() {
  const { t } = useTranslation();
  const client = useMemo(() => makeApiClient(), []);
  const hintId = useId();
  const [unreachable, setUnreachable] = useState(false);

  const [onlyGroceries, setOnlyGroceries] = useApiSetting(
    () =>
      client
        .GET('/api/volantini/queue/groceries')
        .then(({ data, response }) => (response.ok && data ? data.onlyGroceries : null)),
    (value) =>
      client
        .PUT('/api/volantini/queue/groceries', { body: { onlyGroceries: value } })
        .then(({ response }) => response.ok),
    setUnreachable,
  );
  const [level, setLevel] = useApiSetting<DownloadLevel>(
    () =>
      client
        .GET('/api/volantini/queue/level')
        .then(({ data, response }) => (response.ok && data ? data.level : null)),
    (value) =>
      client
        .PUT('/api/volantini/queue/level', { body: { level: value } })
        .then(({ response }) => response.ok),
    setUnreachable,
  );

  return (
    <div className="mx-auto grid max-w-2xl gap-6 px-6 py-10">
      <h1 className="font-heading text-2xl font-semibold">{t('settings.title')}</h1>
      {unreachable && (
        <p role="alert" className="text-destructive text-sm">
          {t('settings.unreachable')}
        </p>
      )}
      <Card>
        <CardHeader>
          <CardTitle>{t('settings.volantini.title')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6">
          <div className="grid gap-1">
            {/* biome-ignore lint/a11y/noLabelWithoutControl: the Checkbox inside is a Base UI control, not a native input */}
            <label className="flex items-center gap-2 text-sm font-medium">
              <Checkbox
                checked={onlyGroceries ?? false}
                disabled={onlyGroceries === null}
                aria-label={t('settings.volantini.onlyGroceries')}
                aria-describedby={hintId}
                onCheckedChange={(checked) => void setOnlyGroceries(checked)}
              />
              {t('settings.volantini.onlyGroceries')}
            </label>
            <p id={hintId} className="text-muted-foreground pl-6 text-sm">
              {t('settings.volantini.onlyGroceriesHint')}
            </p>
          </div>
          <LevelSetting level={level} onChange={(l) => void setLevel(l)} />
          <p className="text-sm">
            <Link to="/volantini/importa" className="underline underline-offset-4">
              {t('settings.volantini.import')}
            </Link>
            <span className="text-muted-foreground"> {t('settings.volantini.importHint')}</span>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
