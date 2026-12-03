// Grafici e relazione da consegnare al paziente: stanno nell'Andamento, accanto ai dati da cui nascono.
// DATI SANITARI: grafici e PDF contengono solo misure e peso, con l'intestazione dello studio; mai anamnesi né patologie.
import React, { useState, useMemo } from 'react';
import { Ic, cx, toast } from './ui.jsx';
import { reportModel, itDate, addDays } from '../../src/misure.js';
import { patientCharts, plabel, CHART_GROUPS } from '../../src/measCharts.js';
import { svgToPng, blobBytes, blobDataUrl } from './measImg.js';
import { saveFile, saveMessage } from './host.js';
import { zip } from '../../src/zip.js';

const slug = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
const cap = (s, n) => (s.length > n ? s.slice(0, n) : s);

export function Grafici({ m, ctx, p, prac, onReport }) {
  const rows = m.rows;
  const [from, setFrom] = useState('');
  const [unit, setUnit] = useState('%'); // grasso e massa magra sempre nella stessa unità: % del peso oppure kg
  const [useName, setUseName] = useState(true);
  const [showGoal, setShowGoal] = useState(true);
  const [showTrend, setShowTrend] = useState(true);
  const [off, setOff] = useState(() => new Set());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const fromOk = from && rows.some((r) => r.d === from) ? from : '';
  const last = rows.length ? rows[rows.length - 1].d : '';
  const model = useMemo(() => {
    const md = reportModel(m, ctx, { from: fromOk });
    if (md && !showTrend) md.trend = null;
    return md;
  }, [m, ctx, fromOk, showTrend]);
  const studio = [prac && prac.name, prac && prac.title].filter(Boolean).join(' · ');
  const name = useName ? p.first || '' : '';
  const fullName = useName ? p.full || '' : '';
  const charts = useMemo(
    () => patientCharts(model, { studio, name, unit, goalWeight: showGoal ? undefined : false }),
    [model, studio, name, unit, showGoal],
  );
  const quick = (months) => {
    if (!rows.length) return;
    const lim = addDays(last, -Math.round(months * 30.4375));
    const r = rows.find((x) => x.d >= lim);
    setFrom(r && r.d !== rows[0].d ? r.d : '');
  };
  const fname = (c, ext) =>
    `${useName && p.surname ? slug(p.surname) + (p.first ? '-' + slug(p.first) : '') + '-' : ''}${c}-${last}.${ext}`;
  const chosen = charts.filter((c) => !off.has(c.id));
  const tog = (id) =>
    setOff((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const guard = async (key, fn) => {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast(e && e.code ? saveMessage(e) : (e && e.message) || 'Operazione non riuscita', { tone: 'bad' });
    } finally {
      setBusy('');
    }
  };
  const png = (c) =>
    guard('png:' + c.id, async () => {
      const blob = await svgToPng(c.svg, 2);
      await saveFile(fname(c.id, 'png'), blob);
      toast('Immagine salvata');
    });
  const zipAll = () =>
    guard('zip', async () => {
      const files = [];
      for (const c of chosen) files.push({ name: fname(c.id, 'png'), data: await blobBytes(await svgToPng(c.svg, 2)) });
      await saveFile(
        cap(`Grafici-${useName && p.surname ? slug(p.surname) + '-' : ''}${last}`, 80) + '.zip',
        zip(files),
      );
      toast(`${files.length} ${files.length === 1 ? 'immagine salvata' : 'immagini salvate'} (ZIP)`);
    });
  const pdf = () =>
    guard('pdf', async () => {
      const list = chosen.filter((c) => c.id !== 'riepilogo');
      const imgs = [];
      for (const c of list) imgs.push({ id: c.id, title: c.title, png: await blobDataUrl(await svgToPng(c.svg, 2)) });
      const slim = {
        from: model.from,
        to: model.to,
        days: model.days,
        visits: model.visits,
        usesSkin: model.usesSkin,
        tiles: model.tiles.map((t) => ({ ...t, label: plabel(t) })),
        steps: model.steps,
        trend: model.trend ? { perWeek: model.trend.perWeek, perMonth: model.trend.perMonth, n: model.trend.n } : null,
      };
      await onReport({ name, fullName, model: slim, charts: imgs, note, file: fname('percorso', 'pdf') });
    });
  const hasComp = charts.some((c) => c.g === 'comp');

  return (
    <section className="card trk-ch" id="trk-ch" data-ms-charts>
      <h2>
        <Ic n="image" s={16} /> Grafici da inviare al paziente
      </h2>
      {!model ? (
        <p className="hint">Inserisci almeno un controllo: i grafici compaiono da soli.</p>
      ) : (
        <>
          <p className="hint">
            Scegli periodo e unità, spunta i grafici da consegnare e scarica le immagini o la relazione in PDF.
            Contengono solo misure e peso, con l’intestazione del tuo studio: niente anamnesi né patologie. Sono
            comunque dati sanitari: consegnali solo al paziente.
          </p>
          <div className="ch-opts">
            <div className="ch-per">
              <span className="ch-l">Periodo</span>
              <div className="pills">
                <button
                  type="button"
                  className={cx('pill', !fromOk && 'on')}
                  onClick={() => setFrom('')}
                  data-ch-per="all"
                >
                  Tutto
                </button>
                {[12, 6, 3].map((mo) => (
                  <button type="button" key={mo} className="pill" onClick={() => quick(mo)} data-ch-per={mo}>
                    Ultimi {mo} mesi
                  </button>
                ))}
              </div>
              {rows.length > 2 && (
                <select
                  className="sel ch-from"
                  value={fromOk}
                  onChange={(e) => setFrom(e.target.value)}
                  aria-label="Parti dal controllo"
                  data-ch-from
                >
                  <option value="">Dal primo controllo ({itDate(rows[0].d)})</option>
                  {rows.slice(1, -1).map((r) => (
                    <option key={r.d} value={r.d}>
                      Dal {itDate(r.d)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="ch-per" data-ch-unit-box>
              <span className="ch-l">Grasso e massa magra in</span>
              <div className="pills" role="radiogroup" aria-label="Unità di grasso e massa magra">
                <button
                  type="button"
                  role="radio"
                  aria-checked={unit === '%'}
                  className={cx('pill', unit === '%' && 'on')}
                  onClick={() => setUnit('%')}
                  data-ch-unit="pct"
                >
                  % del peso
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={unit === 'kg'}
                  className={cx('pill', unit === 'kg' && 'on')}
                  onClick={() => setUnit('kg')}
                  data-ch-unit="kg"
                >
                  Chilogrammi
                </button>
              </div>
              <span className="hint">
                {unit === '%'
                  ? 'Le due linee sommano sempre 100: mostra come cambia la composizione.'
                  : 'Mostra quanti kg di grasso e di muscolo e altri tessuti magri si guadagnano o si perdono.'}
              </span>
            </div>
            <div className="ch-chk">
              <label className="chk">
                <input type="checkbox" checked={useName} onChange={(e) => setUseName(e.target.checked)} data-ch-name />{' '}
                Scrivi il nome del paziente
              </label>
              {m.goals && m.goals.peso != null && (
                <label className="chk">
                  <input
                    type="checkbox"
                    checked={showGoal}
                    onChange={(e) => setShowGoal(e.target.checked)}
                    data-ch-goal
                  />{' '}
                  Mostra il peso obiettivo
                </label>
              )}
              <label className="chk">
                <input
                  type="checkbox"
                  checked={showTrend}
                  onChange={(e) => setShowTrend(e.target.checked)}
                  data-ch-trend
                />{' '}
                Mostra la tendenza del peso
              </label>
            </div>
          </div>
          {CHART_GROUPS.map((g) => {
            const list = charts.filter((c) => c.g === g.id);
            if (!list.length) return null;
            return (
              <div className="ch-group" key={g.id} data-ch-group={g.id}>
                <h3>{g.label}</h3>
                <div className="ch-grid">
                  {list.map((c) => (
                    <figure key={c.id} className={cx('ch-fig', off.has(c.id) && 'off')} data-ch={c.id}>
                      <div className="ch-svg" dangerouslySetInnerHTML={{ __html: c.svg }} />
                      <figcaption>
                        <label className="chk" title={c.desc}>
                          <input
                            type="checkbox"
                            checked={!off.has(c.id)}
                            onChange={() => tog(c.id)}
                            data-ch-pick={c.id}
                          />{' '}
                          {c.title}
                        </label>
                        <button
                          type="button"
                          className="btn sm"
                          onClick={() => png(c)}
                          disabled={!!busy}
                          data-ch-png={c.id}
                        >
                          <Ic n="download" s={13} /> {busy === 'png:' + c.id ? 'Preparo…' : 'PNG'}
                        </button>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </div>
            );
          })}
          {!charts.length && <p className="hint">Per il primo grafico serve almeno una pesata.</p>}
          {charts.length > 0 && !hasComp && (
            <p className="hint" data-ch-nocomp>
              Grasso e massa magra compaiono con peso e % di grasso (misurata o stimata dalle pliche) in almeno due
              controlli. Il rapporto vita/altezza richiede l’altezza nell’anamnesi.
            </p>
          )}
          <label className="fld ch-note">
            <span>Commento per il paziente nel PDF (facoltativo)</span>
            <textarea
              className="inp"
              rows={3}
              maxLength={600}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ad esempio: ottimo lavoro, la vita è scesa di 5 cm. Il peso oscilla: guardiamo la tendenza."
              data-ch-note
            />
          </label>
          <div className="ch-act">
            <button type="button" className="btn primary" onClick={pdf} disabled={!!busy || !chosen.length} data-ch-pdf>
              <Ic n="download" s={14} /> {busy === 'pdf' ? 'Preparo il PDF…' : 'Relazione per il paziente (PDF)'}
            </button>
            <button type="button" className="btn" onClick={zipAll} disabled={!!busy || !chosen.length} data-ch-zip>
              <Ic n="download" s={14} />{' '}
              {busy === 'zip'
                ? 'Preparo le immagini…'
                : `Scarica ${chosen.length} ${chosen.length === 1 ? 'immagine' : 'immagini'} (ZIP)`}
            </button>
            <button
              type="button"
              className="link small"
              onClick={() => setOff(new Set(charts.map((c) => c.id)))}
              data-ch-none
            >
              Deseleziona tutti
            </button>
            <button type="button" className="link small" onClick={() => setOff(new Set())} data-ch-all>
              Seleziona tutti
            </button>
          </div>
          <p className="hint">
            Il PDF contiene tabella riassuntiva, i grafici spuntati (senza «Riepilogo», già presente come tabella), il
            peso visita per visita e una nota su come leggere le stime.
          </p>
        </>
      )}
    </section>
  );
}
