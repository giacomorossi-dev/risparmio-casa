import {
  applianceCost,
  drippingTap,
  gasCost,
  gasM3ToKwh,
  recommendedBtu,
  tripFuelCost,
} from '../../../lib/calc/energy.ts';
import { useToolState } from '../history/ToolSession.tsx';
import { eur, NumberField, nf, Result, ToolBody, toNum } from './kit.tsx';

export function CostoElettrodomestico() {
  const [watts, setWatts] = useToolState('watts', '');
  const [hours, setHours] = useToolState('hours', '');
  const [price, setPrice] = useToolState('price', '0,25');
  const vals = [watts, hours, price].map(toNum);
  const valid = !vals.some(Number.isNaN);
  const r = valid
    ? applianceCost({
        watts: vals[0] as number,
        hoursPerDay: vals[1] as number,
        pricePerKwh: vals[2] as number,
      })
    : null;
  return (
    <ToolBody>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Potenza (W)" value={watts} onChange={setWatts} />
        <NumberField label="Ore al giorno" value={hours} onChange={setHours} />
      </div>
      <NumberField label="€/kWh" value={price} onChange={setPrice} />
      <Result label="Al mese" value={r ? eur.format(r.costMonth) : '—'} muted={!r} />
      <Result label="All'anno" value={r ? eur.format(r.costYear) : '—'} muted={!r} />
    </ToolBody>
  );
}

export function Gas() {
  const [m3, setM3] = useToolState('m3', '');
  const [price, setPrice] = useToolState('price', '');
  const [nm, np] = [toNum(m3), toNum(price)];
  const valid = !Number.isNaN(nm);
  return (
    <ToolBody>
      <NumberField label="Consumo (m³)" value={m3} onChange={setM3} />
      <NumberField label="€/kWh (facolt.)" value={price} onChange={setPrice} />
      <Result
        label="Energia"
        value={valid ? `${nf.format(gasM3ToKwh(nm))} kWh` : '—'}
        muted={!valid}
      />
      <Result
        label="Costo"
        value={valid && !Number.isNaN(np) ? eur.format(gasCost(nm, np)) : '—'}
        muted={!valid || Number.isNaN(np)}
      />
    </ToolBody>
  );
}

export function RubinettoCheGocciola() {
  const [drops, setDrops] = useToolState('drops', '10');
  const [price, setPrice] = useToolState('price', '1,5');
  const [nd, np] = [toNum(drops), toNum(price)];
  const r = !Number.isNaN(nd) && !Number.isNaN(np) ? drippingTap(nd, np) : null;
  return (
    <ToolBody>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Gocce/minuto" value={drops} onChange={setDrops} />
        <NumberField label="€/m³ acqua" value={price} onChange={setPrice} />
      </div>
      <Result label="Litri/anno" value={r ? nf.format(r.litersPerYear) : '—'} muted={!r} />
      <Result label="Spreco/anno" value={r ? eur.format(r.costPerYear) : '—'} muted={!r} />
    </ToolBody>
  );
}

export function Condizionatore() {
  const [mq, setMq] = useToolState('mq', '');
  const n = toNum(mq);
  const out = Number.isNaN(n) ? '—' : `${nf.format(recommendedBtu(n))} BTU`;
  return (
    <ToolBody>
      <NumberField label="Superficie stanza (m²)" value={mq} onChange={setMq} />
      <Result label="Consigliati" value={out} muted={out === '—'} />
    </ToolBody>
  );
}

export function Carburante() {
  const [km, setKm] = useToolState('km', '');
  const [cons, setCons] = useToolState('cons', '6');
  const [price, setPrice] = useToolState('price', '1,8');
  const vals = [km, cons, price].map(toNum);
  const valid = !vals.some(Number.isNaN);
  const out = valid
    ? eur.format(tripFuelCost(vals[0] as number, vals[1] as number, vals[2] as number))
    : '—';
  return (
    <ToolBody>
      <NumberField label="Distanza (km)" value={km} onChange={setKm} />
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Consumo (l/100km)" value={cons} onChange={setCons} />
        <NumberField label="€/litro" value={price} onChange={setPrice} />
      </div>
      <Result label="Costo" value={out} muted={out === '—'} />
    </ToolBody>
  );
}
