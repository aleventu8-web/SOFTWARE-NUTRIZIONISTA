// Scheda «Quadro d'insieme»: peso, BMI, grasso, fabbisogno, tabelle e grafici; da qui si scarica il foglio Excel con tutti i dati.
import React, { useState } from 'react';
import { Ic } from '../ui.jsx';
import { harrisBenedict, mifflin } from '../../../src/energy.js';
import { buildAnamSheet, sheetFileName } from '../../../src/anamSheet.js';
import { RangeBar, Donut, DevBars, Stack } from '../Charts.jsx';
import { fmt0, fmt1 } from './helpers.js';

const COL = { fat: '#b45309', lean: '#0f766e', p: '#0f766e', c: '#b45309', f: '#6d28d9' };

export function QuadroInsieme({ f, p, snap, onExport }) {
  const { aRef, flush, alive } = f;
  const { an, en, kg: kgNow, height: hNow, age: ageNow, sex: sexNow } = snap;
  const [xbusy, setXbusy] = useState(false);
  const doExport = async () => {
    if (!onExport || xbusy) return;
    flush();
    setXbusy(true);
    try {
      const bytes = buildAnamSheet({
        name: `${p.surname || ''} ${p.first || ''}`.trim(),
        anam: aRef.current,
        meas: p.meas,
      });
      await onExport(sheetFileName(`${p.surname || ''} ${p.first || ''}`.trim()), bytes);
    } finally {
      if (alive.current) setXbusy(false);
    }
  };
  return (
    <div className="card an-glance" data-anam-glance>
      <h2>
        <Ic n="trend" s={16} /> Quadro d’insieme
      </h2>
      <div className="gl-k">
        <div>
          <small>Peso</small>
          <b data-gl="kg">{kgNow ? String(Math.round(kgNow * 10) / 10).replace('.', ',') : '—'}</b>
          <em>kg</em>
        </div>
        <div>
          <small>BMI</small>
          <b data-gl="bmi">{an.bmi != null ? String(Math.round(an.bmi * 10) / 10).replace('.', ',') : '—'}</b>
          <em>{an.bmiClass}</em>
        </div>
        <div>
          <small>Grasso</small>
          <b data-gl="fat">{an.fm ? String(Math.round(an.fm.pct * 10) / 10).replace('.', ',') + '%' : '—'}</b>
          <em>{an.fm ? an.fm.source : ''}</em>
        </div>
        <div>
          <small>Obiettivo</small>
          <b data-gl="kcal">{en.ok ? Math.round(en.target).toLocaleString('it-IT') : '—'}</b>
          <em>kcal</em>
        </div>
      </div>
      <div className="gl-tab" data-gl-table>
        <table>
          <tbody>
            <tr className="gt-h">
              <th colSpan="2">Dati</th>
            </tr>
            <tr>
              <td>Altezza (cm)</td>
              <td>{hNow ? fmt0(hNow) : '—'}</td>
            </tr>
            <tr>
              <td>Peso (kg)</td>
              <td>{kgNow ? fmt1(kgNow) : '—'}</td>
            </tr>
            <tr>
              <td>Età (anni)</td>
              <td>{ageNow != null ? Math.floor(ageNow) : '—'}</td>
            </tr>
            <tr>
              <td>Sesso (M o F)</td>
              <td>{sexNow || '—'}</td>
            </tr>
            {hNow > 0 && kgNow > 0 && ageNow > 0 && (
              <>
                <tr className="gt-h">
                  <th colSpan="2">Metabolismo basale</th>
                </tr>
                {[
                  ['Harris-Benedict', harrisBenedict],
                  ['Mifflin-St Jeor', mifflin],
                ].map(([nm, fn]) => (
                  <tr key={nm} data-gl-bmr={nm}>
                    <td>{nm}</td>
                    <td>
                      {(sexNow ? [sexNow] : ['F', 'M']).map((sx, k) => (
                        <span key={sx}>
                          {k > 0 ? ' · ' : ''}
                          {!sexNow && sx + ' '}
                          <b>{fmt0(fn(sx, kgNow, hNow, ageNow))}</b>
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </>
            )}
            {en.ok && (
              <>
                <tr className="gt-h">
                  <th colSpan="2">Risultati</th>
                </tr>
                <tr>
                  <td>BMR</td>
                  <td>
                    <b>{fmt0(en.bmr.avg)}</b>
                  </td>
                </tr>
                <tr>
                  <td>Quota TEF/NEAT</td>
                  <td>
                    <b>{fmt0(en.tef)}</b>
                  </td>
                </tr>
                <tr>
                  <td>Consumo passi</td>
                  <td>
                    <b>{fmt0(en.walk.total)}</b>
                  </td>
                </tr>
                <tr>
                  <td>Sport</td>
                  <td>
                    <b>{fmt0(en.sportDay)}</b>
                  </td>
                </tr>
                <tr>
                  <td>Obiettivo</td>
                  <td>
                    <b>
                      {en.goal > 0 ? '+' : ''}
                      {fmt0(en.goal)}
                    </b>
                  </td>
                </tr>
                <tr className="gt-t">
                  <td>TDEE (fabbisogno)</td>
                  <td>
                    <b>{fmt0(en.target)}</b> kcal
                  </td>
                </tr>
                {en.prot && en.prot.g != null && (
                  <>
                    <tr>
                      <td>Proteine</td>
                      <td>
                        <b>{fmt0(en.prot.g)}</b> g · {fmt0(en.prot.kcal)} kcal
                      </td>
                    </tr>
                    <tr>
                      <td>Carboidrati</td>
                      <td>
                        <b>{fmt0(Math.max(0, en.carb.g))}</b> g · {fmt0(Math.max(0, en.carb.kcal))} kcal
                      </td>
                    </tr>
                    <tr>
                      <td>Grassi</td>
                      <td>
                        <b>{fmt0(en.fat.g)}</b> g · {fmt0(en.fat.kcal)} kcal
                      </td>
                    </tr>
                  </>
                )}
              </>
            )}
          </tbody>
        </table>
      </div>
      {an.band && kgNow && (
        <RangeBar
          label="Peso nell’intervallo BMI"
          value={kgNow}
          unit="kg"
          min={Math.max(0, an.band.min * 0.7)}
          max={an.band.bmi40}
          zones={[
            { from: Math.max(0, an.band.min * 0.7), to: an.band.min, color: '#f3c46b', label: 'sotto' },
            { from: an.band.min, to: an.band.max, color: '#86cf9f', label: 'normale' },
            { from: an.band.max, to: an.band.bmi40, color: '#e58b8b', label: 'sopra' },
          ]}
          text={`intervallo ${Math.round(an.band.min * 10) / 10}–${Math.round(an.band.max * 10) / 10} kg`}
        />
      )}
      {an.fm && an.fatBand && (
        <RangeBar
          label="Massa grassa"
          value={an.fm.pct}
          unit="%"
          min={3}
          max={an.fatBand.top}
          zones={[
            { from: 3, to: an.fatBand.lo, color: '#f3c46b', label: 'bassa' },
            { from: an.fatBand.lo, to: an.fatBand.hi, color: '#86cf9f', label: 'zona di riferimento' },
            { from: an.fatBand.hi, to: an.fatBand.top, color: '#e58b8b', label: 'alta' },
          ]}
          text={`${an.fatClass} · riferimento ${an.fatBand.lo}–${an.fatBand.hi}%`}
        />
      )}
      {an.fm && kgNow && (
        <Donut
          parts={[
            { label: 'Massa grassa', value: an.fm.pct, color: COL.fat, note: `${Math.round(an.fmKg * 10) / 10} kg` },
            {
              label: 'Massa magra',
              value: 100 - an.fm.pct,
              color: COL.lean,
              note: `${Math.round(an.ffmKg * 10) / 10} kg`,
            },
          ]}
          center={`${Math.round(an.fm.pct)}%`}
        />
      )}
      {an.volumes.length > 0 && (
        <div>
          <small className="gl-t">Volumi rispetto all’atleta</small>
          <DevBars rows={an.volumes.map((v) => ({ label: v.label, value: v.dev }))} />
        </div>
      )}
      {en.ok && (
        <div>
          <small className="gl-t">Da dove vengono le kcal</small>
          <Stack
            parts={en.parts.map((x, i) => ({
              label: x.label,
              value: x.kcal,
              color: ['#0f766e', '#6d28d9', '#b45309', '#2563eb'][i],
            }))}
          />
        </div>
      )}
      {en.ok && en.prot && en.prot.g != null && (
        <div>
          <small className="gl-t">Macronutrienti (proposta)</small>
          <Donut
            parts={[
              { label: 'Proteine', value: en.prot.kcal, color: COL.p, note: `${Math.round(en.prot.g)} g` },
              {
                label: 'Carboidrati',
                value: Math.max(0, en.carb.kcal),
                color: COL.c,
                note: `${Math.round(Math.max(0, en.carb.g))} g`,
              },
              { label: 'Grassi', value: en.fat.kcal, color: COL.f, note: `${Math.round(en.fat.g)} g` },
            ]}
            center={`${Math.round(en.target)}`}
          />
          {en.fatDefault && <p className="hint">Grassi al 30 % delle kcal (valore di partenza).</p>}
        </div>
      )}
      {!an.fm && !en.ok && !an.bmi && (
        <p className="hint">
          Inserisci sesso e data di nascita (Anagrafica) e peso e altezza (Misurazioni): compaiono indici e grafici.
        </p>
      )}
      {onExport && (
        <button type="button" className="btn primary" onClick={doExport} disabled={xbusy} data-anam-xlsx>
          <Ic n="download" s={14} /> {xbusy ? 'Preparo il foglio…' : 'Scarica il foglio Excel'}
        </button>
      )}
      <small className="hint">
        Il foglio contiene tutti i dati, le percentuali, le formule e i grafici. Sono dati sanitari: consegnalo solo al
        paziente.
      </small>
    </div>
  );
}
