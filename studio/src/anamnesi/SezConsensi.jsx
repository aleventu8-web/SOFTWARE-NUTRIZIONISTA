// Sezione «Consensi e note riservate»: date di informativa, consenso ai dati sulla salute, alle comunicazioni promozionali
// e all'invio dei documenti via email (con la data in cui l'indirizzo è stato verificato),
// note solo per il professionista (non compaiono mai nei PDF).
import React from 'react';
import { Sec, Grow, Fld } from './fields.jsx';

export function SezConsensi({ f }) {
  const { a, text } = f;
  return (
    <Sec id="consensi" icon="shield" title="Consensi e note riservate">
      <div className="grid2">
        <Fld label="Informativa privacy consegnata il">
          <input className="inp" type="date" value={a.privacy} onChange={text('privacy')} data-f="privacy" />
        </Fld>
        <Fld label="Consenso ai dati sulla salute firmato il">
          <input className="inp" type="date" value={a.consent} onChange={text('consent')} data-f="consent" />
        </Fld>
        <Fld label="Consenso alle comunicazioni promozionali il" hint="(WhatsApp, email: facoltativo)">
          <input className="inp" type="date" value={a.promo} onChange={text('promo')} data-f="promo" />
        </Fld>
        <Fld label="Consenso a ricevere i documenti via email il" hint="(PDF protetti da password)">
          <input className="inp" type="date" value={a.mailOk} onChange={text('mailOk')} data-f="mailOk" />
        </Fld>
        <Fld label="Indirizzo email verificato con il paziente il">
          <input className="inp" type="date" value={a.mailCheck} onChange={text('mailCheck')} data-f="mailCheck" />
        </Fld>
      </div>
      <p className="hint">
        Promemoria, non un parere legale: per l’attività sanitaria l’informativa va sempre consegnata; per
        l’allenamento, che non è un atto sanitario, conviene raccogliere anche il consenso esplicito. In caso di dubbi
        chiedi al tuo consulente privacy.
      </p>
      <Fld label="Note riservate sull’anamnesi" hint="(non compaiono mai nei PDF)">
        <Grow multi className="inp" rows={1} value={a.note} onChange={text('note')} data-f="note" />
      </Fld>
    </Sec>
  );
}
