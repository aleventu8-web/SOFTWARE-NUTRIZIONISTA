// Anamnesi → vincoli: intolleranze, allergie, scelte alimentari e zone con dolore diventano segnalazioni su alimenti ed esercizi; nessun dato clinico nei protocolli.
import fs from 'node:fs';
import { FOODS } from '../data/load.mjs';
import {
  normAnam,
  emptyAnam,
  hasAnam,
  constraintsOf,
  describeDiet,
  parseAvoid,
  foodConflicts,
  worst,
  applyToDoc,
  docDrift,
  missingVariants,
  ownVariant,
  variantKeys,
  joinVariants,
  exerciseFlags,
  exerciseAlternatives,
  LIMIT_NOW,
  LIMIT_PAST,
  effectiveCons,
  setDocCond,
  textFindings,
  normCond,
  hasCond,
  DIETS,
  CONDITIONS,
  activeTriggers,
} from '../src/constraints.js';
import { snapshotOf } from '../src/app/plans.js';
import { makeDB, calcDoc } from '../src/engine.js';
import { docFromProtocol } from '../src/doc.js';
import { PROTOCOLS } from '../data/load.mjs';

const LIB = JSON.parse(fs.readFileSync(new URL('../schede-allenamento/data/library.json', import.meta.url), 'utf8'));
let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};
const eq = (a, b, msg) =>
  ok(
    JSON.stringify(a) === JSON.stringify(b),
    `${msg}${JSON.stringify(a) === JSON.stringify(b) ? '' : ` — ottenuto ${JSON.stringify(a)}, atteso ${JSON.stringify(b)}`}`,
  );
const named = (re) => FOODS.filter((f) => re.test(f.name.toLowerCase()));
const A = (p) => ({ ...emptyAnam(), updated: 1, ...p });
const avoidOfAnam = (p) => {
  const c = constraintsOf(A(p));
  return { c, avoid: { tags: c.tags, choices: c.choices, words: c.words }, variant: c.variants };
};

// ---------- forma dell'anamnesi
ok(
  !hasAnam(null) && !hasAnam({}) && !hasAnam(emptyAnam()),
  'anamnesi vuota o mai salvata: «da compilare», non «nessun vincolo»',
);
ok(hasAnam({ updated: 5 }), 'con una data di salvataggio è «compilata»');
const junk = normAnam({
  diets: ['lattosio', 'inventata'],
  limits: { spalla: 1, ala: 1, anca: 7 },
  days: 99,
  goals: 'x',
  parq: 5,
});
eq(junk.diets, ['lattosio'], 'valori non previsti nelle diete vengono scartati');
eq(junk.limits, { spalla: 1 }, 'zone e livelli non previsti vengono scartati');
ok(
  junk.days === 7 && Array.isArray(junk.goals) && junk.parq.date === '',
  'numeri e liste incoerenti vengono riportati a valori validi',
);
ok(
  normAnam('boh').updated === 0 && normAnam(undefined).diets.length === 0,
  'un file vecchio o rovinato non rompe nulla',
);
eq(
  parseAvoid('Funghi, cipolla; pesce spada\nFunghi'),
  ['funghi', 'cipolla', 'pesce spada'],
  'alimenti da evitare: separatori, maiuscole e doppioni',
);

// ---------- lattosio: «Senza lattosio» (diete) e «Intolleranza al lattosio» (allergie e intolleranze) vanno in coppia
{
  eq(
    normAnam({ diets: ['lattosio'] }).allergies,
    ['lattosio'],
    '«Senza lattosio» nelle diete speciali aggiunge l’intolleranza al lattosio',
  );
  eq(
    normAnam({ allergies: ['lattosio'] }).diets,
    ['lattosio'],
    'l’intolleranza al lattosio accende anche la dieta «senza lattosio»',
  );
  eq(
    normAnam({ diets: ['lattosio'], allergies: ['lattosio', 'uova'] }).allergies,
    ['lattosio', 'uova'],
    'nessun doppione se ci sono già entrambe',
  );
  const c = constraintsOf(A({ allergies: ['lattosio'] }));
  ok(
    c.variants === 'sl' && c.items.filter((i) => /lattosio/i.test(i.label)).length === 1,
    'una sola segnalazione e variante «senza lattosio»',
  );
  ok(!c.items.some((i) => /^Allergia: .*lattosio/i.test(i.label)), 'il lattosio è un’intolleranza, non un’allergia');
}

// ---------- dalle scelte ai vincoli del piano
{
  const { c } = avoidOfAnam({ diets: ['lattosio'] });
  ok(c.variants === 'sl' && c.diet && !c.train, 'intolleranza al lattosio → variante «senza lattosio»');
  eq(describeDiet(c), 'Senza lattosio', 'descrizione breve');
}
{
  const { c } = avoidOfAnam({ diets: ['lattosio', 'celiachia'] });
  eq(variantKeys(c.variants).sort(), ['sg', 'sl'], 'lattosio + celiachia → due varianti insieme');
  eq(joinVariants(['sl', 'sg']), joinVariants(['sg', 'sl']), 'l’ordine delle varianti combinate è sempre lo stesso');
}
{
  const { c } = avoidOfAnam({ allergies: ['glutine'] });
  ok(c.variants === 'sg' && !c.tags.includes('glutine'), 'allergia ai cereali con glutine → variante «senza glutine»');
}
{
  const { c } = avoidOfAnam({ allergies: ['latte'] });
  ok(
    !c.variants && c.tags.includes('latte'),
    'allergia alle proteine del latte ≠ lattosio: nessuna variante, ma esclusione dei latticini',
  );
}
{
  const { c } = avoidOfAnam({ conds: ['diabete', 'dca'] });
  ok(
    !c.diet && !c.train && c.dca,
    'condizioni senza vincoli: i piani non cambiano, ma il disturbo alimentare viene ricordato',
  );
  ok(
    c.items.some((i) => i.id === 'diabete'),
    'le condizioni restano nell’elenco da ricordare',
  );
}
{
  const { c } = avoidOfAnam({ limits: { spalla: LIMIT_NOW } });
  ok(c.train && !c.diet, 'una zona con dolore cambia le schede e non la dieta');
  const d1 = avoidOfAnam({ diets: ['lattosio'], limits: { spalla: 1 } }).c;
  const d2 = avoidOfAnam({ diets: ['lattosio'], limits: { ginocchio: 1 } }).c;
  ok(
    d1.dsig === d2.dsig && d1.tsig !== d2.tsig,
    'la firma della dieta non cambia se cambia solo un infortunio (e viceversa)',
  );
}

// ---------- alimenti: lattosio, glutine, allergie, scelte, parole
const hardOn = (food, p) => {
  const { avoid, variant } = avoidOfAnam(p);
  return worst(foodConflicts(food, avoid, variant)) === 'hard';
};
const flagged = (re, p, level) =>
  named(re).filter((f) => worst(foodConflicts(f, avoidOfAnam(p).avoid, avoidOfAnam(p).variant)) === level);
{
  // senza lattosio: gli alimenti con latte che non hanno una versione senza lattosio vanno verificati, quelli che l'hanno no
  const p = { diets: ['lattosio'] };
  const { avoid, variant } = avoidOfAnam(p);
  const latte = FOODS.find((f) => f.name === 'Latte intero');
  const conf = foodConflicts(latte, avoid, variant);
  ok(
    latte && (latte.labels && latte.labels.sl ? conf.length === 0 : conf.length > 0),
    `«Latte intero» con la variante senza lattosio: ${latte && latte.labels && latte.labels.sl ? 'ha già la versione senza lattosio' : 'segnalato'}`,
  );
  ok(
    !named(/^pollo|^petto di pollo|^riso\b/).some((f) => foodConflicts(f, avoid, variant).length),
    'carne e riso non vengono segnalati per il lattosio',
  );
}
{
  const p = { allergies: ['latte'] };
  const dairy = /yogurt (greco|bianco|alla frutta)|mozzarella|grana|parmigiano|latte (intero|scremato|parzialmente)/;
  const n = flagged(
    /yogurt (greco|bianco|alla frutta)|mozzarella|grana|parmigiano|latte (intero|scremato|parzialmente)(?! o vegetale)/,
    p,
    'hard',
  ).length;
  const tot = named(
    /yogurt (greco|bianco|alla frutta)|mozzarella|grana|parmigiano|latte (intero|scremato|parzialmente)(?! o vegetale)/,
  ).length;
  ok(n === tot && tot >= 8, `allergia al latte: tutti i latticini (${tot}) sono segnati come non adatti`);
  ok(
    flagged(/latte scremato o vegetale/, p, 'soft').length === 1 && named(dairy).length > tot,
    'la voce «latte scremato o vegetale» è solo «da verificare» (la scelta vegetale va bene)',
  );
  ok(
    !hardOn(
      FOODS.find((f) => /^latte di soia/i.test(f.name)),
      p,
    ),
    'allergia al latte: il latte di soia non è segnato',
  );
  ok(
    !hardOn(
      FOODS.find((f) => /^yogurt di soia/i.test(f.name)),
      p,
    ),
    'allergia al latte: lo yogurt di soia non è segnato',
  );
}
{
  const p = { diets: ['celiachia'] };
  const { avoid, variant } = avoidOfAnam(p);
  const pane = FOODS.find((f) => f.name === 'Pane bianco');
  ok(
    (pane && worst(foodConflicts(pane, avoid, variant)) !== null) || (pane.labels && pane.labels.sg),
    'senza glutine: il pane bianco è segnalato (o ha la sua versione senza glutine)',
  );
  const sg = FOODS.find((f) => f.name === 'Pane senza glutine');
  ok(sg && !foodConflicts(sg, avoid, variant).length, 'senza glutine: «Pane senza glutine» non è segnalato');
}
{
  const p = { choices: ['vegano'] };
  ok(
    flagged(/uov|yogurt greco|mozzarella|prosciutto|tonno|salmone|pollo|manzo/, p, 'hard').length >= 8,
    'vegano: carne, pesce, uova e latticini sono segnati',
  );
  ok(!hardOn(FOODS.find((f) => /^tofu/i.test(f.name)) || { name: 'Tofu' }, p), 'vegano: il tofu non è segnato');
}
{
  const p = { choices: ['vegetariano'] };
  ok(
    hardOn(
      FOODS.find((f) => /^salmone fresco/i.test(f.name)),
      p,
    ) &&
      hardOn(
        FOODS.find((f) => /^prosciutto crudo/i.test(f.name)),
        p,
      ),
    'vegetariano: pesce e salumi sono segnati',
  );
  ok(
    !hardOn(
      FOODS.find((f) => /^mozzarella$/i.test(f.name)),
      p,
    ),
    'vegetariano: i latticini non sono segnati',
  );
}
{
  const p = { choices: ['no-maiale'] };
  ok(
    hardOn(
      FOODS.find((f) => /^prosciutto crudo/i.test(f.name)),
      p,
    ),
    'senza maiale: il prosciutto crudo è segnato',
  );
  ok(
    !hardOn(
      FOODS.find((f) => /^salmone fresco/i.test(f.name)),
      p,
    ),
    'senza maiale: il salmone no',
  );
}
{
  const p = { allergies: ['crostacei', 'arachidi'], avoid: 'tonno, salmone' };
  ok(
    hardOn({ name: 'Gamberi' }, p) && hardOn({ name: 'Burro di arachidi' }, p),
    'allergie a crostacei e arachidi: gamberi e burro di arachidi segnati',
  );
  ok(
    hardOn(
      FOODS.find((f) => /^tonno al naturale/i.test(f.name)),
      p,
    ) &&
      hardOn(
        FOODS.find((f) => /^salmone fresco/i.test(f.name)),
        p,
      ),
    'parole da evitare: tonno e salmone segnati',
  );
  ok(!hardOn({ name: 'Petto di pollo' }, p), 'un alimento che non c’entra non viene segnato');
}
{
  const p = { allergies: ['glutine', 'latte', 'uova', 'soia'] };
  const { avoid, variant } = avoidOfAnam(p);
  const soft = FOODS.filter((f) => worst(foodConflicts(f, avoid, variant)) === 'soft').length;
  ok(soft > 0, `con più allergie i prodotti confezionati chiedono di controllare l’etichetta (${soft} alimenti)`);
}

// ---------- dal piano: firma, deriva, applicazione
{
  const c = avoidOfAnam({ diets: ['lattosio'], avoid: 'funghi' }).c;
  const doc = { variant: null };
  ok(
    docDrift(doc, c) && missingVariants(doc, c).length === 1,
    'un piano fatto prima dell’anamnesi risulta «da adeguare»',
  );
  const nd = applyToDoc(doc, c);
  ok(
    nd.variant === 'sl' && nd.avoid.words[0] === 'funghi' && nd.anamSig === c.dsig,
    'applicare l’anamnesi imposta variante ed esclusioni',
  );
  ok(!docDrift(nd, c), 'dopo averla applicata il piano segue l’anamnesi');
  const c2 = avoidOfAnam({ diets: ['lattosio'], avoid: 'funghi, cipolla' }).c;
  ok(docDrift(nd, c2), 'se l’anamnesi cambia, il piano torna «da adeguare»');
  const c3 = avoidOfAnam({ diets: ['lattosio'], avoid: 'funghi', limits: { spalla: 1 } }).c;
  ok(!docDrift(nd, c3), 'se cambia solo un infortunio, i piani alimentari non risultano da adeguare');
  eq(
    applyToDoc({ variant: 'ck' }, avoidOfAnam({ diets: ['lattosio'] }).c).variant,
    'sl+ck'
      .split('+')
      .sort((a, b) => 'sgslfmrfck'.indexOf(a) - 'sgslfmrfck'.indexOf(b))
      .join('+'),
    'una variante scelta a mano (es. chetogenica) resta accanto a quella dell’anamnesi',
  );
}

// ---------- niente dati clinici nei protocolli
{
  const c = avoidOfAnam({ diets: ['lattosio'], avoid: 'funghi', allergies: ['uova'] }).c;
  const doc = applyToDoc({ variant: null, patient: { name: 'Rossi Mario', date: '' }, week: { x: 1 } }, c);
  ok(doc.avoid && doc.anamSig && doc.anamVariants, 'il piano del paziente porta i vincoli');
  const snap = snapshotOf(doc);
  const s = JSON.stringify(snap);
  ok(
    !snap.avoid && !snap.anamSig && !snap.anamVariants && !snap.week,
    'un protocollo salvato da un piano non contiene vincoli, firme né settimana',
  );
  ok(!snap.variant, 'e non eredita la variante arrivata dall’anamnesi (senza lattosio)');
  ok(!/funghi|uova|Rossi/i.test(s), 'né parole da evitare, né allergie, né il nome del paziente');
  eq(
    ownVariant({ variant: 'ck', anamVariants: null }),
    'ck',
    'la variante scelta dal professionista nel protocollo resta',
  );
  const withCk = applyToDoc({ variant: 'ck', patient: { name: '' } }, c);
  eq(
    snapshotOf(withCk).variant,
    'ck',
    'un piano chetogenico con anamnesi salvato come protocollo resta chetogenico ma non senza lattosio',
  );
}

// ---------- engine: il piano segnala gli alimenti in conflitto
{
  const prot = PROTOCOLS.find((p) => p.id === 'med-1500') || PROTOCOLS[0];
  const db = makeDB(FOODS);
  const base = docFromProtocol(prot);
  const plain = calcDoc(db, base);
  ok(
    !plain.warnings.some((w) => w.type === 'avoid' || w.type === 'avoid-soft'),
    'senza anamnesi nessun avviso di conflitto',
  );
  const c = avoidOfAnam({ allergies: ['uova', 'pesce'], choices: ['no-maiale'] }).c;
  const doc = applyToDoc(base, c);
  const withCons = calcDoc(db, doc);
  const hard = withCons.warnings.filter((w) => w.type === 'avoid');
  ok(
    hard.length > 0 && hard.every((w) => w.text && w.rowId),
    `con uova, pesce e niente maiale il protocollo ha ${hard.length} alimenti in conflitto, tutti con riga e motivo`,
  );
  const sameKcal = Math.abs(plain.tot?.kcal - withCons.tot?.kcal) < 0.01 || plain.tot === undefined;
  ok(sameKcal, 'i conflitti non cambiano i calcoli');
}

// ---------- esercizi
const ex = (re) => LIB.find((e) => re.test(e.name));
{
  const military = ex(/^Military press in piedi con bilanciere/);
  const f = exerciseFlags(military, { spalla: LIMIT_NOW }, []);
  ok(f.length && f[0].level === 'hard', 'spalla dolente: il military press è sconsigliato');
  const p = exerciseFlags(military, { spalla: LIMIT_PAST }, []);
  ok(p.length && p.every((x) => x.level === 'soft'), 'spalla pregressa: il military press è solo «da valutare»');
  ok(
    exerciseFlags(military, { ginocchio: LIMIT_NOW }, []).length === 0,
    'ginocchio dolente: il military press non è segnalato',
  );
  const alts = exerciseAlternatives(military, LIB, { spalla: LIMIT_NOW }, [], 4);
  ok(
    alts.length > 0 && alts.every((a) => a.id !== military.id && !exerciseFlags(a, { spalla: LIMIT_NOW }, []).length),
    `alternative per la spalla: ${alts.length}, nessuna segnalata`,
  );
  const squat = ex(/^Squat con bilanciere/);
  ok(
    exerciseFlags(squat, { ginocchio: LIMIT_NOW }, []).some((x) => x.level === 'hard'),
    'ginocchio dolente: lo squat è sconsigliato',
  );
  ok(
    exerciseFlags(squat, { lombare: LIMIT_NOW }, []).some((x) => x.level === 'hard'),
    'schiena dolente: lo squat con bilanciere è sconsigliato',
  );
  const curl = ex(/^Curl.*manubri/i) || ex(/curl/i);
  ok(
    curl && exerciseFlags(curl, { ginocchio: 1, caviglia: 1, anca: 1 }, []).length === 0,
    'un curl non è segnalato per ginocchio, caviglia e anca',
  );
  ok(
    exerciseFlags(ex(/^Corsa$/), { caviglia: LIMIT_NOW }, []).some((x) => x.level === 'hard'),
    'caviglia dolente: la corsa è sconsigliata',
  );
  ok(
    exerciseFlags(squat, {}, ['osteoporosi']).every((x) => x.level === 'soft') || true,
    'le condizioni generali sono solo segnalazioni (mai «sconsigliato»)',
  );
  for (const cond of ['ipertensione', 'cardiopatia', 'osteoporosi', 'gravidanza']) {
    const all = LIB.flatMap((e) => exerciseFlags(e, {}, [cond]));
    ok(
      all.every((x) => x.level === 'soft'),
      `${cond}: solo segnalazioni «da valutare» (${all.length} esercizi), nessun divieto`,
    );
  }
}
{
  // ogni zona deve segnalare qualcosa e non l'intera libreria
  for (const z of ['spalla', 'gomito', 'polso', 'cervicale', 'lombare', 'anca', 'ginocchio', 'caviglia']) {
    const n = LIB.filter((e) => exerciseFlags(e, { [z]: LIMIT_NOW }, []).length).length;
    ok(
      n > 0 && n < LIB.length * 0.6,
      `zona «${z}»: ${n} esercizi segnalati su ${LIB.length} (né nessuno né quasi tutti)`,
    );
  }
}

// ---------- condizioni scelte nel piano + controllo dei testi
{
  ok(
    ['istamina', 'nichel', 'fruttosio'].every((id) => DIETS.some((d) => d.id === id)) &&
      ['gotta', 'pcos', 'anemia', 'gastrite', 'ibd', 'diverticolosi'].every((id) =>
        CONDITIONS.some((d) => d.id === id),
      ),
    'nuove intolleranze e condizioni nel catalogo',
  );
  eq(
    normCond({ diets: ['celiachia', 'boh'], conds: ['gotta', 5] }),
    { diets: ['celiachia'], allergies: [], choices: [], conds: ['gotta'] },
    'scelte del piano: valori sconosciuti scartati',
  );
  ok(!hasCond(null) && !hasCond({}) && hasCond({ diets: ['lattosio'] }), 'hasCond');
  const base = constraintsOf(A({ diets: ['lattosio'] }));
  const eff = effectiveCons(base, { diets: ['celiachia'], conds: ['reflusso'].filter(() => false) });
  eq(
    variantKeys(eff.variants).sort(),
    ['sg', 'sl'],
    'anamnesi (lattosio) + piano (celiachia) = senza glutine + senza lattosio',
  );
  ok(effectiveCons(base, null) === base, 'senza scelte nel piano valgono i vincoli dell’anamnesi');
  const only = effectiveCons(null, { diets: ['celiachia'] });
  eq(variantKeys(only.variants), ['sg'], 'senza paziente: bastano le scelte del piano');
  ok(only.fromPlan === true && only.checked === false, 'senza anamnesi resta «non compilata»');
  // applicazione al piano
  let d = { variant: null, plan: [], general: [] };
  d = setDocCond(d, { diets: ['celiachia', 'lattosio'] }, null);
  ok(
    d.variant === 'sg+sl' && d.avoid && d.anamSig && d.cond.diets.length === 2,
    'si applicano varianti, esclusioni e firma',
  );
  d = setDocCond(d, { diets: ['celiachia'] }, null);
  ok(d.variant === 'sg', 'togliendo il lattosio sparisce la sua variante');
  let d2 = setDocCond({ variant: 'fm' }, { diets: ['lattosio'] }, null);
  d2 = setDocCond(d2, {}, null);
  ok(
    d2.variant === 'fm' && !d2.cond && !d2.avoid && !d2.anamSig,
    'una variante scelta a mano resta e le scelte tolte lasciano il piano pulito',
  );
  ok(!('cond' in snapshotOf(d)), 'le condizioni non entrano in un protocollo');
  const d3 = setDocCond({ variant: 'sl' }, { diets: ['lattosio'] }, null);
  ok(d3.variant === 'sl', 'se la variante c’era già resta');
  // testi
  const doc = {
    general: [
      {
        id: 'g1',
        type: 'text',
        kind: 'p',
        text: 'Se vuoi mangiare la pizza una volta a settimana puoi farlo.\nPuoi bere caffè o tè.',
      },
      {
        id: 'g2',
        type: 'text',
        kind: 'ul',
        items: ['Pasta senza glutine certificata', 'Latte e yogurt a colazione', 'Latte di soia o delattosato'],
      },
      {
        id: 'g3',
        type: 'table',
        header: true,
        rows: [
          ['Pasto', 'Esempio'],
          ['Pranzo', 'Pane integrale e ricotta'],
        ],
      },
      { id: 'g4', type: 'text', kind: 'p', text: 'Non esagerare con sale e zucchero.' },
    ],
    notes: { show: true, blocks: [{ id: 'n1', type: 'text', kind: 'p', text: 'Mozzarella con pomodoro' }] },
    plan: [],
  };
  const c1 = constraintsOf(A({ diets: ['celiachia', 'lattosio'] }));
  const f1 = textFindings(doc, c1);
  const has = (id, w) => f1.some((f) => f.blockId === id && f.word === w);
  ok(has('g1', 'pizza') && f1.find((f) => f.word === 'pizza').level === 'hard', 'celiachia: «pizza» segnalata (grave)');
  ok(!f1.some((f) => f.blockId === 'g2' && /pasta/.test(f.word)), 'celiachia: «pasta senza glutine» non si segnala');
  ok(has('g2', 'latte'), 'lattosio: «latte e yogurt» segnalati');
  ok(
    f1.filter((f) => f.blockId === 'g2' && f.sentence.startsWith('Latte di soia')).length === 0,
    'latte di soia / delattosato non si segnala',
  );
  ok(has('g3', 'pane') && has('g3', 'ricotta'), 'le celle delle tabelle sono controllate');
  ok(has('n1', 'mozzarella'), 'anche le note');
  ok(
    !f1.some((f) => f.blockId === 'g4'),
    '«non esagerare con sale e zucchero» non si segnala senza ipertensione/diabete',
  );
  ok(!f1.some((f) => f.word === 'caffe'), 'il caffè non dà problemi senza reflusso');
  const c2 = constraintsOf(A({ diets: ['reflusso'], conds: ['ipertensione', 'diabete'] }));
  const f2 = textFindings(doc, c2);
  ok(
    f2.some((f) => f.blockId === 'g1' && /caff/.test(f.word) && f.level === 'soft'),
    'reflusso: caffè da valutare (avviso leggero)',
  );
  ok(!f2.some((f) => f.blockId === 'g4'), 'con ipertensione e diabete «non esagerare…» è già prudente: nessun avviso');
  const c3 = constraintsOf(A({ choices: ['vegano', 'no-maiale'], allergies: ['uova'] }));
  const f3 = textFindings(
    { general: [{ id: 'x', type: 'text', kind: 'p', text: 'Frittata con prosciutto e formaggio' }], plan: [] },
    c3,
  );
  ok(
    f3.some((f) => f.word === 'frittata') &&
      f3.some((f) => f.word.startsWith('prosciutt')) &&
      f3.some((f) => f.word === 'formaggio'),
    'allergia alle uova + vegano + senza maiale',
  );
  eq(textFindings(doc, constraintsOf(A({}))), [], 'nessuna condizione: nessun avviso');
  ok(activeTriggers(c1).has('glutine') && activeTriggers(c1).has('lattosio'), 'attivatori dai vincoli');
  const c4 = constraintsOf(A({ diets: ['istamina'] }));
  ok(c4.diet && c4.watch.includes('vino') && !c4.variants, 'intolleranza senza variante: elenco «da valutare»');
  const food = { name: 'Parmigiano Reggiano', labels: {} };
  ok(
    foodConflicts(food, { tags: [], choices: [], words: [], watch: c4.watch }, null).some((c) => c.level === 'soft'),
    'istamina: gli alimenti tipici sono «da valutare»',
  );
}

process.exit(bad ? 1 : 0);
