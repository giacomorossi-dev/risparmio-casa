// La voce dello storico di un'utilità qualsiasi, dai campi e dai risultati del kit: i
// risultati mostrati in grassetto, i numeri scritti (col nome del campo) sotto.

export interface ToolField {
  kind: 'input' | 'result';
  label: string;
  /** Il testo che si vede; null se il campo è vuoto o il risultato non è testo. */
  text: string | null;
  /** Un risultato ancora da calcolare («—»). */
  muted?: boolean | undefined;
}

export interface EntrySummary {
  result: string;
  detail: string;
}

/** «Prezzo prima (€)» → «Prezzo prima». */
const shortLabel = (label: string) => label.replace(/\s*\([^)]*\)$/, '');

export function genericSummary(fields: Iterable<ToolField>): EntrySummary | null {
  const all = [...fields];
  const results = all.filter((f) => f.kind === 'result' && !f.muted && f.text);
  if (results.length === 0) return null;
  return {
    result: results.map((f) => (f.label ? `${f.label}: ${f.text}` : f.text)).join(' · '),
    detail: all
      .filter((f) => f.kind === 'input' && f.text)
      .map((f) => `${shortLabel(f.label)} ${f.text}`)
      .join(' · '),
  };
}
