// Note precompilate: ogni voce è un elenco di blocchi di testo che si inseriscono nelle "Note finali" e poi si modificano liberamente.
const p = (text) => ({ kind: 'p', text });
const h2 = (text) => ({ kind: 'h2', text });
const h3 = (text) => ({ kind: 'h3', text });
const ul = (items) => ({ kind: 'ul', items });

export const NOTE_PRESETS = [
  { id: 'np-passi', title: 'Obiettivo passi', blocks: [p('Obiettivo passi: 10.000 al giorno')] },
  {
    id: 'np-idrata',
    title: 'Obiettivo idratazione',
    blocks: [p('Obiettivo idratazione: > 2 L di acqua al giorno (puoi aiutarti con infusi)')],
  },
  {
    id: 'np-gramm',
    title: 'Grammature orientative',
    blocks: [
      p(
        'Le grammature indicate sono da intendersi come linee guida orientative, non vincoli rigidi. Tra sport, lavoro, emozioni e ritmi diversi, è importante ascoltare anche l’appetito e il senso di sazietà. Se un giorno hai più fame, non è un errore: è un segnale da accogliere. Se invece hai meno fame, non forzarti: il corpo sa regolarsi. L’obiettivo non è la perfezione, ma l’equilibrio.',
      ),
    ],
  },
  {
    id: 'np-varieta',
    title: 'Varietà',
    blocks: [
      h3('Varietà'),
      p('Varia spesso i colori di frutta e verdura: ogni colore apporta nutrienti diversi e complementari.'),
    ],
  },
  {
    id: 'np-reflusso',
    title: 'Reflusso gastroesofageo',
    blocks: [
      h2('Indicazioni pratiche per chi soffre di reflusso gastroesofageo'),
      h3('1. Comportamenti a tavola'),
      ul([
        'Mangiare lentamente e masticare bene.',
        'Fare pasti piccoli e frequenti.',
        'Evitare pasti abbondanti e ricchi di grassi, soprattutto la sera.',
        'Bere poca acqua alla volta durante il giorno, evitando grandi quantità durante i pasti.',
        'Preferire cotture leggere: vapore, piastra, forno.',
        'Usare erbe aromatiche delicate, non forti: basilico, prezzemolo, rosmarino.',
      ]),
      h3('2. Alimenti consigliati'),
      ul([
        'Cereali semplici: riso, pasta, avena, pane bianco.',
        'Verdure ben cotte: zucchine, carote, finocchi, patate, zucca.',
        'Frutta non acida: mela, pera, banana, melone.',
        'Carni magre: pollo, tacchino, coniglio etc.',
        'Pesce bianco: merluzzo, sogliola, orata, platessa.',
        'Latticini magri se tollerati: yogurt bianco, ricotta, fiocchi di latte.',
        'Olio EVO a crudo, in piccole quantità.',
        'Acqua naturale, tisane non mentolate.',
      ]),
      h3('3. Alimenti da limitare'),
      ul([
        'Pomodoro (passata, sughi, crudo).',
        'Agrumi (arancia, limone, mandarino, pompelmo).',
        'Cipolla, aglio, peperoni, cavoli se danno fastidio.',
        'Cioccolato.',
        'Menta (tisane, caramelle, gomme).',
        'Caffè, tè nero, bevande energetiche, integratori energetici.',
        'Fritti, impanati, cibi molto grassi.',
        'Spezie piccanti (peperoncino, curry piccante, paprika, pepe).',
        'Alcolici.',
        'Bevande gassate.',
      ]),
      h3('4. Abitudini'),
      ul([
        'Tenere un diario dei sintomi per capire cosa scatena il reflusso (di solito i sintomi compaiono entro 2-3 ore).',
        'Il reflusso è molto individuale: alcuni cibi considerati “trigger” possono essere tollerati.',
        'Ridurre il peso corporeo se in eccesso (anche pochi kg aiutano).',
        'Non sdraiarsi per 2–3 ore dopo aver mangiato.',
        'Non fare attività fisica a stomaco pieno.',
        'Evitare di fumare.',
        'Evitare di indossare abiti o cinture molto stretti.',
        'Se possibile sollevare la testata del letto di 10–15 cm (non solo cuscini).',
      ]),
    ],
  },
  {
    id: 'np-fuori',
    title: 'Quando esci a mangiare',
    blocks: [
      h3('Quando esci a mangiare'),
      p('Quando mangi fuori, prediligi un secondo con contorno, scelti il più possibile semplici.'),
      p(
        'I primi, nei ristoranti, sono spesso molto conditi (olio, burro, panna, soffritti), quindi meglio limitarli o sceglierli solo quando sono davvero leggeri.',
      ),
      p('Preferisci:'),
      ul([
        'Tagli magri (pollo, tacchino, manzo magro, pesce semplice)',
        'Cotture griglia / piastra / forno / vapore',
        'Verdure come contorno',
        'Pane in piccola quantità',
      ]),
      p('Evita quando puoi: panati, fritti, piatti elaborati o con salse pesanti.'),
    ],
  },
];

// modifica come testo semplice: "# " titolo grande, "## " sottotitolo, "- " voce di elenco, altro = paragrafo
export function blocksToText(blocks) {
  const out = [];
  (blocks || []).forEach((b) => {
    if (b.kind === 'ul') (b.items || []).forEach((x) => out.push('- ' + x));
    else if (b.kind === 'h2') out.push('# ' + (b.text || ''));
    else if (b.kind === 'h3') out.push('## ' + (b.text || ''));
    else out.push(b.text || '');
  });
  return out.join('\n');
}
export function textToBlocks(text) {
  const out = [];
  String(text || '')
    .split('\n')
    .forEach((raw) => {
      const l = raw.replace(/\s+$/, '');
      if (!l.trim()) return;
      let m;
      if ((m = /^- (.*)$/.exec(l))) {
        const last = out[out.length - 1];
        if (last && last.kind === 'ul') last.items.push(m[1]);
        else out.push({ kind: 'ul', items: [m[1]] });
      } else if ((m = /^## (.*)$/.exec(l))) out.push({ kind: 'h3', text: m[1] });
      else if ((m = /^# (.*)$/.exec(l))) out.push({ kind: 'h2', text: m[1] });
      else out.push({ kind: 'p', text: l });
    });
  return out;
}
