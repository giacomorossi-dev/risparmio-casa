import { Card, CardContent, CardHeader, CardTitle } from '@rc/ui/components/card';
import { Checkbox } from '@rc/ui/components/checkbox';
import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { makeApiClient } from '../lib/api.ts';

export const Route = createFileRoute('/impostazioni')({
  head: () => ({
    meta: [{ title: 'Impostazioni · Risparmio Casa' }],
  }),
  component: SettingsPage,
});

/**
 * The site's settings. For now one section, Volantini, with the "solo spesa"
 * switch: read from the API, saved at once; disabled until the server answers.
 */
function SettingsPage() {
  const { t } = useTranslation();
  const client = useMemo(() => makeApiClient(), []);
  const hintId = useId();
  /** null until the server answers. */
  const [onlyGroceries, setOnlyGroceries] = useState<boolean | null>(null);
  const [unreachable, setUnreachable] = useState(false);

  useEffect(() => {
    let current = true;
    client.GET('/api/volantini/queue/groceries').then(
      ({ data, response }) => {
        if (!current) return;
        if (response.ok && data) setOnlyGroceries(data.onlyGroceries);
        else setUnreachable(true);
      },
      () => {
        if (current) setUnreachable(true);
      },
    );
    return () => {
      current = false;
    };
  }, [client]);

  const change = async (value: boolean) => {
    const before = onlyGroceries;
    setOnlyGroceries(value);
    setUnreachable(false);
    const saved = await client
      .PUT('/api/volantini/queue/groceries', { body: { onlyGroceries: value } })
      .then(
        ({ response }) => response.ok,
        () => false,
      );
    if (!saved) {
      setOnlyGroceries(before);
      setUnreachable(true);
    }
  };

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
        <CardContent className="grid gap-1">
          {/* biome-ignore lint/a11y/noLabelWithoutControl: the Checkbox inside is a Base UI control, not a native input */}
          <label className="flex items-center gap-2 text-sm font-medium">
            <Checkbox
              checked={onlyGroceries ?? false}
              disabled={onlyGroceries === null}
              aria-label={t('settings.volantini.onlyGroceries')}
              aria-describedby={hintId}
              onCheckedChange={(checked) => void change(checked)}
            />
            {t('settings.volantini.onlyGroceries')}
          </label>
          <p id={hintId} className="text-muted-foreground pl-6 text-sm">
            {t('settings.volantini.onlyGroceriesHint')}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
