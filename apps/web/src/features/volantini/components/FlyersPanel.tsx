// The flyers found near the preset's place, with their state: scan, download
// (one or all), cancel, retry, the queue notice and how much of the computer
// the downloads may use. Downloaded flyers can be left out of the results.

import { DOWNLOAD_LEVELS, type DownloadLevel, flyerLabel, type SavedFlyer } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { Checkbox } from '@rc/ui/components/checkbox';
import { Spinner } from '@rc/ui/components/spinner';
import { cn } from '@rc/ui/lib/utils';
import { actionFor, panelSummary, queueNotice, statusText, toDownload } from '../lib/flyers.ts';
import type { FlyersState } from '../lib/useFlyers.ts';
import { ServerText } from './ServerText.tsx';

interface Props {
  flyers: FlyersState;
  /** URLs of the downloaded flyers left out of the results. */
  excluded: ReadonlySet<string>;
  onToggle: (url: string, included: boolean) => void;
  onAll: () => void;
}

const LEVELS = Object.keys(DOWNLOAD_LEVELS) as DownloadLevel[];

const AMBER =
  'grid gap-1 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900';

function Progress({ flyer }: { flyer: SavedFlyer }) {
  const { pagesRead, pagesTotal } = flyer;
  return (
    <div
      role="progressbar"
      aria-label={`Pagine lette di ${flyer.retailerName}`}
      aria-valuemin={0}
      {...(pagesTotal !== null && { 'aria-valuemax': pagesTotal, 'aria-valuenow': pagesRead })}
      className="bg-muted h-1.5 overflow-hidden rounded-full"
    >
      <div
        className="bg-primary h-full transition-[width] duration-300"
        style={{ width: pagesTotal ? `${Math.min(100, (100 * pagesRead) / pagesTotal)}%` : '0%' }}
      />
    </div>
  );
}

interface RowProps extends Pick<Props, 'excluded' | 'onToggle'> {
  flyer: SavedFlyer;
  flyers: FlyersState;
}

function FlyerRow({ flyer: f, flyers, excluded, onToggle }: RowProps) {
  const action = actionFor(f);
  const label = flyerLabel(f.retailerName, f.title ?? undefined);
  const included = !excluded.has(f.url);
  return (
    <li className="flex items-center gap-3 py-2">
      <img
        src={f.imageUrl}
        alt=""
        loading="lazy"
        className="bg-muted h-14 w-10 rounded object-cover object-top"
      />
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="truncate text-sm font-medium">
          {f.retailerName}
          {f.title && <span className="text-muted-foreground font-normal"> · {f.title}</span>}
        </p>
        <p className="text-muted-foreground text-xs">
          {[statusText(f), f.distance].filter(Boolean).join(' · ')}
        </p>
        {f.status === 'downloading' && <Progress flyer={f} />}
        {f.status === 'error' && !f.expired && f.error && (
          <p className="text-destructive text-xs">
            <ServerText text={f.error} />
          </p>
        )}
      </div>
      {f.status === 'downloaded' && (
        // biome-ignore lint/a11y/noLabelWithoutControl: the Checkbox inside is a Base UI control, not a native input
        <label className="flex items-center gap-1.5 text-xs">
          <Checkbox
            checked={included}
            aria-label={`nei risultati: ${label}`}
            onCheckedChange={(checked) => onToggle(f.url, checked)}
          />
          nei risultati
        </label>
      )}
      {action === 'download' && (
        <Button
          variant="outline"
          size="sm"
          aria-label={`Scarica ${label}`}
          onClick={() => flyers.download([f.id])}
        >
          Scarica
        </Button>
      )}
      {action === 'retry' && (
        <Button
          variant="outline"
          size="sm"
          aria-label={`Riprova ${label}`}
          onClick={() => flyers.download([f.id])}
        >
          Riprova
        </Button>
      )}
      {action === 'readAll' && (
        <Button
          variant="outline"
          size="sm"
          aria-label={`Leggi comunque ${label}`}
          onClick={() => flyers.readAll(f.id)}
        >
          Leggi comunque
        </Button>
      )}
      {action === 'cancel' && (
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Annulla ${label}`}
          onClick={() => flyers.cancel(f.id)}
        >
          Annulla
        </Button>
      )}
    </li>
  );
}

export const FlyersPanel = ({ flyers, excluded, onToggle, onAll }: Props) => {
  const { data, scanning, error, scanErrors, canScan } = flyers;
  const notice = data ? queueNotice(data.queue) : null;
  const pending = data ? toDownload(data.flyers) : [];
  const summary = data ? panelSummary(data, new Date()) : null;
  return (
    <section aria-label="Volantini vicini" className="grid min-w-0 gap-3 border-t pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Volantini vicini{summary && ` · ${summary}`}</h3>
        <div className="flex items-center gap-2">
          {excluded.size > 0 && (
            <Button variant="ghost" size="sm" onClick={onAll}>
              Tutti
            </Button>
          )}
          {scanning && <Spinner />}
          <Button variant="outline" size="sm" onClick={flyers.scan} disabled={scanning || !canScan}>
            Scansiona
          </Button>
          <Button
            size="sm"
            onClick={() => flyers.download(pending)}
            disabled={pending.length === 0}
          >
            Scarica tutti
          </Button>
        </div>
      </div>
      {!canScan && (
        <p className="text-muted-foreground text-sm">
          Scegli almeno un'insegna nel preset per cercare i volantini vicini.
        </p>
      )}
      {error && <p className="text-destructive text-sm">{error}</p>}
      {data && (
        <fieldset aria-label="Risorse" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Risorse</span>
          {LEVELS.map((level) => (
            <Button
              key={level}
              size="sm"
              variant={data.level === level ? 'default' : 'outline'}
              aria-pressed={data.level === level}
              onClick={() => flyers.setLevel(level)}
            >
              {DOWNLOAD_LEVELS[level].label}
            </Button>
          ))}
        </fieldset>
      )}
      {notice && (
        <div className={cn(AMBER, 'flex flex-wrap items-center justify-between gap-2')}>
          <p>
            <ServerText text={notice} />
          </p>
          {data?.queue.state === 'stopped' && (
            <Button variant="outline" size="sm" onClick={flyers.resume}>
              Riprendi
            </Button>
          )}
        </div>
      )}
      {scanErrors.length > 0 && (
        <div className={AMBER}>
          {scanErrors.map((e, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: messages that may repeat
            <p key={i}>{e}</p>
          ))}
        </div>
      )}
      {data && data.flyers.length > 0 && (
        <ul className="divide-y">
          {data.flyers.map((f) => (
            <FlyerRow
              key={f.id}
              flyer={f}
              flyers={flyers}
              excluded={excluded}
              onToggle={onToggle}
            />
          ))}
        </ul>
      )}
    </section>
  );
};
