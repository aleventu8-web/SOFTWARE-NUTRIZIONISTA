// Sezione «Salute»: condizioni, farmaci, integratori, patologie e familiarità. Il programma non dà indicazioni cliniche: le ricorda nei piani.
import React from 'react';
import { Ic } from '../ui.jsx';
import { CONDITIONS, MENO } from '../../../src/constraints.js';
import { Sec, Grow, Drop, Fld } from './fields.jsx';

export function SezSalute({ f }) {
  const { a, tog, addX, dropX, one, text } = f;
  return (
    <Sec
      id="salute"
      icon="heart"
      title="Salute"
      sub="Il programma non dà indicazioni cliniche: ricorda queste condizioni nei piani, la valutazione resta tua."
    >
      <Fld label="Condizioni">
        <Drop
          multi
          items={CONDITIONS}
          value={a.conds}
          onPick={(id) => tog('conds', id)}
          dk="cond"
          label="Condizioni"
          empty="Nessuna"
          others={a.condsX}
          onAddOther={(t) => addX('condsX', t)}
          onDropOther={(t) => dropX('condsX', t)}
        />
      </Fld>
      {a.conds.includes('dca') && (
        <p className="callout warn">
          <Ic n="alert" s={14} />
          <span>
            Disturbi alimentari: valuta con cautela restrizioni, conteggi e pesate, e coinvolgi lo specialista. Lo
            ricordo in cima ai piani.
          </span>
        </p>
      )}
      <div className="grid2">
        <Fld label="Farmaci in corso" hint="(nome, dose, da quando)">
          <Grow multi className="inp" rows={1} value={a.meds} onChange={text('meds')} data-f="meds" />
        </Fld>
        <Fld label="Integratori in corso" hint="(nome, dose, da quando)">
          <Grow multi className="inp" rows={1} value={a.supp} onChange={text('supp')} data-f="supp" />
        </Fld>
      </div>
      <div className="grid2">
        <Fld label="Patologie pregresse">
          <Grow className="inp" value={a.past} onChange={text('past')} data-f="past" />
        </Fld>
        <Fld label="Disturbi intestinali">
          <Grow
            className="inp"
            value={a.gut}
            onChange={text('gut')}
            placeholder="gonfiore, stitichezza, diarrea…"
            data-f="gut"
          />
        </Fld>
        <Fld label="Sovrappeso o obesità in famiglia">
          <Grow className="inp" value={a.famObese} onChange={text('famObese')} data-f="famObese" />
        </Fld>
        <Fld label="Complicanze in famiglia" hint="(diabete, cuore…)">
          <Grow className="inp" value={a.famComp} onChange={text('famComp')} data-f="famComp" />
        </Fld>
        {a.sex !== 'M' && (
          <>
            <Fld label="Gravidanze">
              <Grow className="inp" value={a.preg} onChange={text('preg')} data-f="preg" />
            </Fld>
            <Fld label="Menopausa">
              <Drop
                items={MENO.map(([id, l]) => ({ id, label: l }))}
                value={a.meno}
                onPick={(id) => one('meno', id)}
                dk="meno"
                label="Menopausa"
              />
            </Fld>
          </>
        )}
      </div>
      <Fld label="Altre note sanitarie" hint="(interventi, familiarità, apparato digerente, ciclo…)">
        <Grow multi className="inp" rows={1} value={a.health} onChange={text('health')} data-f="health" />
      </Fld>
    </Sec>
  );
}
