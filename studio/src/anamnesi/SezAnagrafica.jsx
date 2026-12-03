// Sezione «Anagrafica»: sesso, nascita, contatti, residenza, studio, «come ci ha trovato» e chi l'ha consigliato.
// Peso e altezza arrivano dalle Misurazioni. Gli studi sono quelli scritti nel Profilo (più «Online» e quelli già usati).
import React, { useState } from 'react';
import { SOURCES } from '../../../src/constraints.js';
import { fmtDay, smartCase, normName } from '../util.js';
import { Pill, Sec, Drop, Fld } from './fields.jsx';
import { SEXES, ageOf, bmiOf } from './helpers.js';
import { kv } from '../../../src/kv.js';

export function SezAnagrafica({ f, p, snap, onOpenMeas, studios = [], onAddStudio }) {
  const { a, set, tog, addX, dropX, one, text, flush } = f;
  const { pRow, height: hNow, kg: kgNow } = snap;
  const age = ageOf(a.born);
  const bmi = bmiOf(hNow, kgNow);
  // voci aggiunte da te in «come ci ha trovato»: restano nell'elenco per tutti i pazienti (un nuovo studio va invece nel Profilo)
  const [mine, setMine] = useState(() => {
    try {
      const o = JSON.parse(kv.getItem('anam.custom.v1') || '{}') || {};
      return {
        ...o,
        studios: Array.isArray(o.studios) ? o.studios : [],
        sources: Array.isArray(o.sources) ? o.sources : [],
        hiddenSources: Array.isArray(o.hiddenSources) ? o.hiddenSources : [],
      };
    } catch (e) {
      return { studios: [], sources: [], hiddenSources: [] };
    }
  });
  const saveMine = (n) => {
    try {
      kv.setItem('anam.custom.v1', JSON.stringify(n));
    } catch (e) {
      /* resta in pagina */
    }
    return n;
  };
  // voci di «come ci ha trovato» già scelte in qualche cartella (anche in questa): quelle non si cancellano dall'elenco
  const usedSources = () => {
    const u = new Set([...a.source, ...a.sourceX.map((x) => 'x:' + x.toLowerCase())]);
    try {
      for (const q of JSON.parse(kv.getItem('studio.patients.v1') || '[]') || []) {
        const an = (q && q.anam) || {};
        (Array.isArray(an.source) ? an.source : []).forEach((x) => u.add(x));
        (Array.isArray(an.sourceX) ? an.sourceX : []).forEach(
          (x) => typeof x === 'string' && u.add('x:' + x.toLowerCase()),
        );
      }
    } catch (e) {
      /* niente */
    }
    return u;
  };
  const used = usedSources();
  const canDelSource = (id) => !used.has(id.startsWith('x:') ? 'x:' + id.slice(2).toLowerCase() : id);
  const delSource = (id) =>
    setMine((m) =>
      saveMine(
        id.startsWith('x:')
          ? { ...m, sources: m.sources.filter((x) => x !== id.slice(2)) }
          : { ...m, hiddenSources: [...new Set([...m.hiddenSources, id])] },
      ),
    );
  const known = (t) => studios.some((x) => normName(x) === normName(t));
  const addMine = (k, t) => {
    const v = String(t).trim().slice(0, 60);
    if (!v) return;
    setMine((m) => {
      if (m[k].some((x) => x.toLowerCase() === v.toLowerCase())) return m;
      const def = k === 'sources' && SOURCES.find(([, l]) => l.toLowerCase() === v.toLowerCase());
      if (def) return saveMine({ ...m, hiddenSources: m.hiddenSources.filter((x) => x !== def[0]) }); // voce di serie cancellata e riscritta: torna
      return saveMine({ ...m, [k]: [...m[k], v] });
    });
  };
  return (
    <Sec id="ana" icon="user" title="Anagrafica">
      <div className="grid2">
        <Fld label="Sesso">
          <div className="pills">
            {SEXES.map(([v, l]) => (
              <Pill key={v} on={a.sex === v} onClick={() => one('sex', v)} dk={'sex:' + v}>
                {l}
              </Pill>
            ))}
          </div>
        </Fld>
        <Fld label="Data di nascita" hint={age != null ? `${age} anni` : ''}>
          <input className="inp" type="date" value={a.born} onChange={text('born')} data-f="born" />
        </Fld>
      </div>
      <p className="hint" data-anam-weight-from-meas>
        {pRow ? (
          <>
            Ultimo peso: {String(pRow.v.peso).replace('.', ',')} kg ({fmtDay(pRow.d)}). Peso e altezza li aggiorni
            dalle{' '}
          </>
        ) : (
          <>Peso e altezza si inseriscono dalle </>
        )}
        <button
          type="button"
          className="link"
          onClick={() => {
            flush();
            onOpenMeas();
          }}
        >
          Misurazioni
        </button>
        .{bmi != null && <> BMI {String(bmi).replace('.', ',')} (solo indicativo).</>}
      </p>
      <div className="grid2">
        <Fld label="Codice fiscale">
          <input
            className="inp"
            maxLength={16}
            value={a.cf}
            onChange={(e) => set({ cf: e.target.value.toUpperCase().replace(/\s+/g, '') })}
            placeholder="RSSMRA80A01F205X"
            autoComplete="off"
            data-f="cf"
          />
        </Fld>
        <Fld label="Telefono">
          <input
            className="inp"
            inputMode="tel"
            maxLength={30}
            value={a.phone}
            onChange={text('phone')}
            placeholder="es. 333 1234567"
            autoComplete="off"
            data-f="phone"
          />
          {!a.phone && p.contact && (
            <button type="button" className="link small" onClick={() => set({ phone: p.contact })} data-phone-use>
              Usa «{p.contact}» salvato in precedenza
            </button>
          )}
        </Fld>
        <Fld label="Email">
          <input
            className="inp"
            type="email"
            inputMode="email"
            maxLength={80}
            value={a.email}
            onChange={text('email')}
            placeholder="es. nome@email.it"
            autoComplete="off"
            data-f="email"
          />
        </Fld>
      </div>
      <Fld label="Residenza" hint="(via e numero civico)">
        <input
          className="inp"
          value={a.addr}
          onChange={text('addr')}
          placeholder="es. Via Roma 12"
          autoComplete="off"
          data-f="addr"
        />
      </Fld>
      <div className="grid3" style={{ gridTemplateColumns: '110px 1fr 90px' }}>
        <Fld label="CAP">
          <input
            className="inp"
            inputMode="numeric"
            maxLength={5}
            value={a.cap}
            onChange={(e) => set({ cap: e.target.value.replace(/\D/g, '') })}
            placeholder="20015"
            autoComplete="off"
            data-f="cap"
          />
        </Fld>
        <Fld label="Città">
          <input
            className="inp"
            value={a.city}
            onChange={text('city')}
            onBlur={() => a.city && a.city !== smartCase(a.city) && set({ city: smartCase(a.city) })}
            placeholder="es. Milano"
            autoComplete="off"
            data-f="city"
          />
        </Fld>
        <Fld label="Provincia">
          <input
            className="inp"
            maxLength={2}
            value={a.prov}
            onChange={(e) => set({ prov: e.target.value.toUpperCase().replace(/[^A-Z]/g, '') })}
            placeholder="MI"
            autoComplete="off"
            data-f="prov"
          />
        </Fld>
      </div>
      <div className="grid2" style={{ alignItems: 'start' }}>
        <Fld label="Studio" hint="(dove viene seguito)">
          <Drop
            items={studios.map((x) => ({ id: x, label: x }))}
            value={known(a.studio) ? studios.find((x) => normName(x) === normName(a.studio)) : a.studio}
            onPick={(id) => one('studio', id)}
            dk="studio"
            label="Studio"
            empty="Scegli o scrivi un nuovo studio"
            others={a.studio && !known(a.studio) ? [a.studio] : []}
            onAddOther={(t) => {
              if (onAddStudio) onAddStudio(t.slice(0, 60));
              set({ studio: t.slice(0, 60) });
            }}
            onDropOther={() => set({ studio: '' })}
          />
        </Fld>
        <Fld label="Come ci ha trovato">
          <Drop
            multi
            canDelete={canDelSource}
            onDelete={delSource}
            items={[
              ...SOURCES.filter(([id]) => !mine.hiddenSources.includes(id) || a.source.includes(id)).map(([id, l]) => ({
                id,
                label: l,
              })),
              ...mine.sources.map((x) => ({ id: 'x:' + x, label: x })),
            ]}
            value={[...a.source, ...a.sourceX.filter((x) => mine.sources.includes(x)).map((x) => 'x:' + x)]}
            onPick={(id) =>
              id.startsWith('x:')
                ? a.sourceX.includes(id.slice(2))
                  ? dropX('sourceX', id.slice(2))
                  : addX('sourceX', id.slice(2))
                : tog('source', id)
            }
            dk="source"
            label="Come ci ha trovato"
            empty="Scegli o scrivi una nuova voce"
            others={a.sourceX.filter((x) => !mine.sources.includes(x))}
            onAddOther={(t) => {
              const def = SOURCES.find(([, l]) => l.toLowerCase() === t.trim().toLowerCase());
              addMine('sources', t);
              if (def) {
                if (!a.source.includes(def[0])) tog('source', def[0]);
              } else addX('sourceX', t);
            }}
            onDropOther={(t) => dropX('sourceX', t)}
          />
        </Fld>
      </div>
      <Fld label="Consigliato da" hint="(paziente, medico, palestra…: per il Marketing, non va nel PDF)">
        <input
          className="inp"
          value={a.ref}
          onChange={text('ref')}
          maxLength={80}
          placeholder="es. il medico di famiglia"
          autoComplete="off"
          data-f="ref"
        />
      </Fld>
    </Sec>
  );
}
