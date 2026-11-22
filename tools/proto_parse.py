# Converte i fogli-protocollo (dump testuale dell'Excel) in documenti a blocchi.
# uso: python3 -I proto_parse.py <dump> <foods_raw.json> <out.json>
import csv, io, json, re, sys
from collections import Counter

SRC, FOODS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
txt = open(SRC, encoding='utf-8').read()
parts = re.split(r'^## Sheet name: (.*)$', txt, flags=re.M)
sheets = {parts[i].strip(): parts[i + 1] for i in range(1, len(parts), 2)}
FD = json.load(open(FOODS, encoding='utf-8'))
foods = FD['foods']; pz_alias = {k: tuple(v) for k, v in FD['pzAlias'].items()}
by_id = {f['id']: f for f in foods}

def norm(s): return re.sub(r'\s+', ' ', (s or '').replace('’', "'").strip()).lower()
by_name = {}
for f in foods: by_name.setdefault(norm(f['name']), f)
by_label = {}
for f in foods:
    for k, lab in (f.get('labels') or {}).items():
        if lab: by_label.setdefault(norm(lab), (f, k))
pz_norm = {norm(k): v for k, v in pz_alias.items()}
MANUAL = {  # nome nel foglio -> (id alimento, unita'); motivo: il foglio usa un nome diverso da TAB (nell'Excel => #N/A)
    'porzione di frutta (solo consentita)': ('f-frutta', 'porzione'),
    'pane senza glutine (se fatto con farina di riso, mais, amaranto, quinoa o grano saraceno)': ('f-pane-meglio-se-integrale', None),
    'frutta secca (solo quella consentita)': ('f-frutta-secca', None),
    'frutta secca o crema di frutta secca 100% (solo quella consentita)': ('f-frutta-secca', None),
    'gallette di riso o quinoa': ('f-gallette-crackers-grissini-fette-biscottat', None),
    'tofu': ('f-tofu-naturale', None),
    'pesce o molluschi (qualsiasi tipo)': ('f-pesce-qualsiasi-tipo', None),
    'formaggio fresco (mozzarella, ricotta, stracchino, feta, ecc.)': ('f-formaggio-fresco-fiocchi-di-latte-ricotta-light-mozza', None),
    'formaggio fresco (fiocchi di latte, ricotta light, mozzarella, stracchino, quark, altri formaggi light o proteici)': ('f-formaggio-fresco-fiocchi-di-latte-ricotta-light-mozza', None),
    'frutta secca o cacao amaro': ('f-frutta-secca', None),
}
MANUAL_USED = Counter()

def resolve(name):
    n = norm(name)
    if n in pz_norm: fid, un = pz_norm[n]; return by_id[fid], un
    if n in by_name: return by_name[n], None
    if n in by_label: return by_label[n][0], None
    if n in MANUAL:
        fid, un = MANUAL[n]
        if fid not in by_id:
            cands = [f for f in foods if f['id'].startswith(fid[:30])]
            if len(cands) == 1: fid = cands[0]['id']
        if fid in by_id: MANUAL_USED[(name, by_id[fid]['name'])] += 1; return by_id[fid], un
    # prefisso (nomi tagliati nel foglio): unico alimento che inizia con il testo
    cands = [f for k, f in by_name.items() if k.startswith(n) or n.startswith(k)]
    if len(cands) == 1 and len(n) > 8: return cands[0], None
    return None, None

def num(s):
    s = (s or '').strip()
    if s in ('', '-'): return None
    try: return float(s.replace(',', '.'))
    except ValueError: return None
ERR = ('#N/A', '#REF!', '#VALUE!', '#DIV/0!', '#NAME?')
def numlike(s):
    s = (s or '').strip()
    return s != '' and (num(s) is not None or s in ERR)
S = lambda x: (x or '').strip()
QTY = re.compile(r'^(\d+(?:[.,]\d+)?)\s*(g|ml)?$')
LABEL = re.compile(r'^\d+\s*Kcal\s+\d+\s*P\s+\d+\s*G\s+\d+\s*C$', re.I)
EMOJI = re.compile(r'^[\U0001F300-\U0001FAFF☀-➿️‍\s]+')
def clean(s): return EMOJI.sub('', S(s)).strip()
def cells(r): return (r + [''] * 16)[:16]

COLAZ = re.compile(r'^(COLAZIONE)\s*$', re.I)
SEC_HEAD = re.compile(r'^(SPUNTINI|PASTI PRINCIPALI|SPUNTINI CONSIGLIATI|I giorni in cui ti alleni)', re.I)
MEAL = re.compile(r'^(pranzo|cena|pasto post.?allenamento|pasto pre.?allenamento)\s*:?\s*$', re.I)
SNACK = re.compile(r'^(\d+\s+)?(spuntino|merenda)\b[^()]*$', re.I)
NOTE_START = re.compile(r'^(note:?|nutrizione peri.?allenamento)\s*$', re.I)

def classify(c):
    c0, c1, c3, c5, c6, c7 = S(c[0]), S(c[1]), S(c[3]), S(c[5]), S(c[6]), S(c[7])
    if not any(S(x) for x in c): return 'blank'
    if c6 == 'KCAL':
        return 'opttitle' if (c0 and not c1 and c5 != 'GR') else 'colhdr'
    if LABEL.match(c0) or LABEL.match(c3): return 'label'
    if c5.upper() == 'MED': return 'avg'
    if c0 == '' and c1 == '' and c5 == '' and numlike(c6): return 'total'
    if c0 == '' and c1 and len(c1) > 40 and numlike(c6) and resolve(c1)[0] is None: return 'avg'
    if c1 and (numlike(c6) or numlike(c7)) and (c0 == '' or QTY.match(c0) or c0.startswith('#')): return 'food'
    if c0 == '' and c1 == '' and QTY.match(c5) and numlike(c6): return 'vegqty'
    if c0 and c5.startswith('Verdure'): return 'vegtitle'
    if c0 and not c1: return 'text'
    if c0 == '' and c1 and not any(numlike(x) for x in c[6:10]): return 'notel'
    return 'other'

class Doc:
    def __init__(self): self.n = 0
    def nid(self, p): self.n += 1; return f'{p}{self.n}'

def text_block(D, kind, text=None, items=None):
    b = dict(id=D.nid('b'), type='text', kind=kind)
    if text is not None: b['text'] = text
    if items is not None: b['items'] = items
    return b

def general_blocks(D, rows, shift5=False):
    """righe (celle) -> blocchi testo/tabella/elenco"""
    blocks = []; i = 0; n = len(rows)
    def cc(r):
        c = cells(r)
        if shift5 and not any(S(x) for x in c[:5]) and S(c[5]): c = [c[5]] + [''] * 15
        return c
    while i < n:
        c = cc(rows[i]); non = [k for k, x in enumerate(c[:5]) if S(x)]
        if not non: i += 1; continue
        marker = S(c[0]) in ('-', 'o', '•')
        if len(non) >= 2 and not (marker and len(non) == 2):
            tbl = []
            while i < n:
                x = cc(rows[i]); nn = [k for k, y in enumerate(x[:5]) if S(y)]
                if len(nn) >= 2 and not (S(x[0]) in ('-', 'o', '•') and len(nn) == 2): tbl.append(x[:5]); i += 1
                else: break
            used = [k for k in range(5) if any(S(r[k]) for r in tbl)]
            data = [[S(r[k]) for k in used] for r in tbl]
            blocks.append(dict(id=D.nid('b'), type='table', header=bool(data and norm(data[0][0]) in ('animale', 'settimana', 'giornata', 'fase', 'tipo di allenamento')), rows=data)); continue
        if marker and S(c[1]):
            items = []
            while i < n:
                x = cc(rows[i])
                if S(x[0]) in ('-', 'o', '•') and S(x[1]): items.append(S(x[1])); i += 1
                else: break
            blocks.append(text_block(D, 'ul', items=items)); continue
        grp = []
        while i < n:
            x = cc(rows[i]); nn = [k for k, y in enumerate(x[:5]) if S(y)]
            if len(nn) == 1 and S(x[0]) and S(x[0]) not in ('-', 'o', '•'): grp.append(S(x[0])); i += 1
            else: break
        if not grp: i += 1; continue
        is_head = lambda t: len(t) < 70 and '\n' not in t and (t.endswith(':') or t.isupper() or re.match(r'^(TEST|Test|FASE|Fase)\s*\d', t) is not None)
        head1 = lambda t: len(t) < 70 and '\n' not in t and not t.endswith(('.', '!', '?'))
        if len(grp) == 1:
            t = grp[0]; blocks.append(text_block(D, 'h3' if head1(t) else 'p', text=clean(t) if head1(t) else t))
        else:
            buf = []
            def flush():
                if not buf: return
                if len(buf) > 1 and all(len(t) < 260 for t in buf): blocks.append(text_block(D, 'ul', items=list(buf)))
                else:
                    for t in buf: blocks.append(text_block(D, 'p', text=t))
                buf.clear()
            for t in grp:
                if is_head(t): flush(); blocks.append(text_block(D, 'h3', text=clean(t)))
                else: buf.append(t)
            flush()
    return blocks

# ---------------- righe alimento / scambi ----------------
def parse_food(D, c):
    name = S(c[1]); q = S(c[0])
    f, alias = resolve(name)
    qm = QTY.match(q) if q else None
    r = dict(id=D.nid('r'), foodId=f['id'] if f else None, _name=name, _alias=alias,
             _q=float(qm.group(1).replace(',', '.')) if qm else None, _qunit=qm.group(2) if qm else None,
             _qerr=q.startswith('#'), _F=num(S(c[5]).replace('g', '')) if S(c[5]) else None)
    if not f: r['label'] = name; r['free'] = bool(re.search(r'\bqb\.?$', name))
    return r

def finalize_row(r):
    f = by_id.get(r['foodId']) if r['foodId'] else None
    q, qu, alias = r['_q'], r['_qunit'], r['_alias']
    r['unit'] = 'g'; r['qty'] = None
    if q is None: return r
    if f and (alias or qu is None):
        uname = alias or (f['units'][0]['name'] if f['units'] else None)
        u = next((u for u in f['units'] if u['name'] == uname), None) if uname else None
        if u: r['unit'] = u['name']; r['qty'] = q; return r
    r['qty'] = q; return r

def row_grams(r):
    f = by_id.get(r['foodId']) if r['foodId'] else None
    if r['qty'] is None: return None
    if r['unit'] == 'g' or not f: return r['qty']
    u = next((u for u in f['units'] if u['name'] == r['unit']), None)
    return r['qty'] * (u['grams'] if u else 1)

M = dict(kcal='kcal', pro='pro', fat='fat', cho='cho')
def detect_rule(rows):
    ref = rows[0]; rf = by_id.get(ref['foodId']) if ref['foodId'] else None
    rg = row_grams(ref)
    autos = [r for r in rows[1:] if r['foodId'] and r['_F'] is not None]
    if rf is None or not autos or not rg: return 'free'
    best = ('free', 0)
    for rule in ('kcal', 'pro', 'cho', 'fat'):
        m0 = rf['per100'][rule]
        if not m0: continue
        ok = 0
        for r in autos:
            m = by_id[r['foodId']]['per100'][rule]
            if m and abs(m0 * rg / m - r['_F']) <= 1.01: ok += 1
        if ok > best[1]: best = (rule, ok)
    return best[0] if best[1] >= max(1, len(autos) * 0.6) else 'free'

def mround(x, s): return int(x / s + 0.5) * s

def finalize_exchange(ex):
    rows = ex.pop('opts')
    for r in rows: finalize_row(r)
    ex['rows'] = rows
    if not rows: return
    rule = detect_rule(rows)
    ref = rows[0]; rf = by_id.get(ref['foodId']) if ref['foodId'] else None; rg = row_grams(ref)
    repaired = False
    if rule == 'free' and rf and rg and any(r['qty'] is None and r['foodId'] for r in rows[1:]):
        rule = 'kcal'; repaired = True
    ex['rule'] = rule; ex['count'] = 'avg'
    if repaired: ex['repaired'] = True
    ex['refId'] = ref['id']
    for idx, r in enumerate(rows):
        r['auto'] = False
        if idx == 0 or rule == 'free' or not r['foodId'] or not rf or not rg: continue
        f = by_id[r['foodId']]; m0 = rf['per100'][rule]; m = f['per100'][rule]
        if not m or not m0: continue
        exact = m0 * rg / m
        shown = row_grams(r)
        step = 5
        if r['unit'] != 'g':
            ug = next(u['grams'] for u in f['units'] if u['name'] == r['unit'])
            step = 1
            for s in (1, 0.5, 0.25):
                if r['qty'] is not None and abs(mround(exact / ug, s) - r['qty']) < 1e-6: step = s; break
        elif shown is not None:
            step = 5
            for s in (5, 50, 25, 10, 1):
                if abs(mround(exact, s) - shown) < 1e-6: step = s; break
        r['auto'] = True; r['step'] = step
        if repaired: r['qty'] = None
    for r in rows:
        for k in [k for k in r if k.startswith('_')]: del r[k]

def finalize_plain_rows(rows):
    for r in rows:
        finalize_row(r)
        for k in [k for k in r if k.startswith('_')]: del r[k]

def parse_sheet(name, text):
    D = Doc(); rows = list(csv.reader(io.StringIO(text.lstrip('\n'))))
    rep = dict(name=name, unresolved=[], notes=[])
    # --- individua inizio piano
    plan_idx = None
    for k, r in enumerate(rows):
        c = cells(r)
        if COLAZ.match(clean(c[0])) and not S(c[1]): plan_idx = k; break
    if plan_idx is None:
        for k, r in enumerate(rows):
            c = cells(r)
            if S(c[6]) == 'KCAL' and S(c[0]): plan_idx = k; break
    start = 0
    while start < len(rows):
        c0 = norm(cells(rows[start])[0])
        if c0 in ('cognome e nome', '', 'piano alimentare personalizzato') or re.match(r'^\d{1,2}/\d{1,2}/\d{4}$', c0): start += 1
        else: break
    general = general_blocks(D, rows[start:plan_idx] if plan_idx else rows[start:])
    # --- piano
    plan = []; cls = [classify(cells(r)) for r in rows]
    N = len(rows)
    def nxt(i):
        j = i + 1
        while j < N and cls[j] == 'blank': j += 1
        return cls[j] if j < N else None
    def prv(i):
        j = i - 1
        while j >= 0 and cls[j] in ('blank', 'label'): j -= 1
        return cls[j] if j >= 0 else None
    st = dict(alts=None, opt=None, meal=None, ex=None, foods=None, label=None, pend_hdr=False, notes=[], tail=False, xlDay=None, mealExcl=False, intro_ok=False)
    def target():
        if st['opt'] is not None: return st['opt']['children']
        if st['meal'] is not None: return st['meal']['children']
        return plan
    def close_foods():
        fb = st['foods']; st['foods'] = None
        if fb and fb['rows']:
            finalize_plain_rows(fb['rows']); fb.pop('veg', None); target().append(fb)
    def close_ex():
        ex = st['ex']; st['ex'] = None
        if ex is None: return
        if ex['opts']: finalize_exchange(ex); target().append(ex)
    def close_opt():
        close_foods(); close_ex()
        o = st['opt']; st['opt'] = None
        if o is None: return
        if st['alts'] is not None: st['alts']['options'].append(o)
        else:
            m = dict(id=D.nid('b'), type='meal', title=o['title'], children=o['children'])
            if o.get('xl'): m['xl'] = o['xl']
            if st['meal'] is not None: st['meal']['children'].append(m)
            else: plan.append(m)
    def close_alts():
        close_opt()
        a = st['alts']; st['alts'] = None
        if a is None: return
        if len(a['options']) == 1:
            o = a['options'][0]
            m = dict(id=D.nid('b'), type='meal', title=a['title'], children=([text_block(D, 'p', a['intro'])] if a.get('intro') else []) + o['children'])
            if o.get('xl'): m['xl'] = o['xl']
            plan.append(m)
        elif a['options']:
            if not a.get('intro'): a.pop('intro', None)
            plan.append(a)
    def close_meal():
        close_alts(); close_ex(); close_foods()
        m = st['meal']; st['meal'] = None
        if m is not None and m['children']:
            if st['mealExcl']: m['inTotal'] = False
            plan.append(m)
    def close_all(): close_meal(); close_alts(); close_ex(); close_foods()
    def new_opt(title):
        close_opt(); st['opt'] = dict(id=D.nid('o'), title=title, children=[])
    i = plan_idx if plan_idx is not None else N
    notes_rows = []; notes_explicit = False; pend_label = None
    while i < N:
        c = cells(rows[i]); k = cls[i]; c0 = S(c[0]); c5 = S(c[5])
        if st['tail'] or notes_explicit:
            if notes_explicit or not any(S(x) for x in c[6:]):
                notes_rows.append(c[:6] + [''] * 10 if notes_explicit else c)
            i += 1; continue
        if k == 'blank' or (k == 'label' and not numlike(S(c[6]))): i += 1; continue
        if k == 'label':  # etichetta con totale numerico: totale del pasto
            k = 'total'
        if k in ('text',) and (NOTE_START.match(clean(c0)) or norm(c0) in ('timing:',) ):
            close_all(); notes_explicit = True; notes_rows.append(c[:6] + [''] * 10); i += 1; continue
        if k == 'text' and numlike(S(c[6])) and S(c[6]) not in ERR and SEC_HEAD.match(clean(c0)):
            # intestazione che porta il totale giornaliero ("I giorni in cui ti alleni")
            xl = [num(x) for x in c[6:10]]
            if all(v is not None for v in xl): st['xlDay'] = xl
            c = c[:6] + [''] * 10; k = 'text'
        if k == 'text':
            t = clean(c0)
            if COLAZ.match(t): close_all(); st['alts'] = dict(id=D.nid('b'), type='alts', title='Colazione', count='first', options=[], intro=None); st['intro_ok'] = True
            elif SNACK.match(t) and not S(c[1]):
                close_all(); st['alts'] = dict(id=D.nid('b'), type='alts', title=t, count='first', options=[], intro=None); st['intro_ok'] = True
            elif SEC_HEAD.match(t):
                close_all()
                if re.match(r'^i giorni in cui ti alleni', t, re.I): st['mealExcl'] = True
                plan.append(text_block(D, 'h2', t.capitalize() if t.isupper() else t))
            elif MEAL.match(t):
                close_all(); st['meal'] = dict(id=D.nid('b'), type='meal', title=t.rstrip(':').capitalize(), children=[])
            elif re.search(r'\(scegli', t, re.I) or re.search(r'scegli (una|uno) (delle|dei)', t, re.I) and S(c[6]) == '':
                close_foods(); close_ex(); st['ex'] = dict(id=D.nid('b'), type='exchange', title=t.rstrip(': ').strip(), opts=[]); st['pend_hdr'] = False
            elif st['pend_hdr'] and st['ex'] is None:
                close_foods(); st['ex'] = dict(id=D.nid('b'), type='exchange', title=t.rstrip(':'), opts=[]); st['pend_hdr'] = False
            elif re.match(r'^condimento', t, re.I):
                close_ex(); close_foods(); st['foods'] = dict(id=D.nid('b'), type='foods', title='Condimento', rows=[])
            elif st['alts'] is not None and st['opt'] is None and not st['alts']['options'] and st['intro_ok'] and st['alts']['intro'] is None:
                st['alts']['intro'] = t
            elif nxt(i) == 'opttitle' and st['alts'] is not None and st['alts']['options'] and len(t) <= 30 and not t.endswith(('.', ':')):
                pend_label = t   # etichetta di gruppo che precede il titolo dell'opzione (es. "Porridge")
            elif (st['alts'] is not None and prv(i) == 'total' and nxt(i) == 'food' and len(t) < 60 and not t.endswith(':')):
                new_opt(t)
            else:
                close_ex(); close_foods(); target().append(text_block(D, 'h3' if (len(t) < 50 and not t.endswith(('.', ':')) and False) else 'p', text=t if len(t) > 90 else t))
            i += 1; continue
        if k == 'opttitle':
            t = clean(c0)
            if st['alts'] is None and st['meal'] is None and st['ex'] is None: pass
            if re.search(r'\(scegli', t, re.I):      # gruppo di scambio con intestazione KCAL
                close_foods(); close_ex()
                st['ex'] = dict(id=D.nid('b'), type='exchange', title=t.rstrip(': ').strip(), opts=[]); i += 1; continue
            title = pend_label or t.rstrip(':')
            new_opt(title)
            if pend_label and t.endswith(':'): st['opt']['children'].append(text_block(D, 'p', text=t))
            pend_label = None; i += 1; continue
        if k == 'colhdr':
            if st['ex'] is None: st['pend_hdr'] = True
            i += 1; continue
        if k == 'vegtitle':
            close_ex(); close_foods()
            st['foods'] = dict(id=D.nid('b'), type='foods', title=clean(c0), rows=[], veg=True, vegname=c5); i += 1; continue
        if k == 'vegqty':
            fb = st['foods']
            if fb is None or not fb.get('veg'): close_foods(); fb = st['foods'] = dict(id=D.nid('b'), type='foods', title=None, rows=[], veg=True, vegname='Verdure')
            r = parse_food(D, ['', fb.get('vegname') or 'Verdure', '', '', '', '', *c[6:10]])
            qm = QTY.match(c5); r['_q'] = float(qm.group(1).replace(',', '.')); r['_qunit'] = 'g'
            r['hidden'] = True; fb['rows'].append(r); close_foods(); i += 1; continue
        if k == 'food':
            if S(c[1]) == '-': i += 1; continue
            r = parse_food(D, c)
            if st['ex'] is None and st['pend_hdr']:
                close_foods(); st['ex'] = dict(id=D.nid('b'), type='exchange', title=None, opts=[]); st['pend_hdr'] = False
            if st['ex'] is not None: st['ex']['opts'].append(r)
            else:
                if st['foods'] is None: st['foods'] = dict(id=D.nid('b'), type='foods', title=None, rows=[])
                st['foods']['rows'].append(r)
            i += 1; continue
        if k == 'notel':
            close_ex(); close_foods(); target().append(text_block(D, 'note', text=S(c[1]))); i += 1; continue
        if k == 'avg':
            if st['ex'] is not None:
                st['ex']['xl'] = [num(x) for x in c[6:10]]
                if S(c[1]): st['ex']['note'] = S(c[1])
                close_ex()
            i += 1; continue
        if k == 'total':
            xl = [num(x) for x in c[6:10]]
            if st['ex'] is not None: st['ex']['xl'] = xl; close_ex()
            elif st['opt'] is not None: close_foods(); st['opt']['xl'] = xl; close_opt()
            elif st['meal'] is not None:
                close_foods(); close_alts()
                if st['meal'].get('xl') is None: st['meal']['xl'] = xl
                else: st['xlDay'] = xl; st['tail'] = True
            else:
                close_foods(); st['xlDay'] = xl; st['tail'] = True
            i += 1; continue
        i += 1
    close_all()
    notes = general_blocks(D, notes_rows, shift5=True) if notes_rows else []
    # rapporto alimenti non risolti
    def walk(bl):
        for b in bl:
            for r in b.get('rows', []) + b.get('children', []) if False else b.get('rows', []):
                if r.get('label') and not r.get('free'): rep['unresolved'].append(r['label'])
            for o in b.get('options', []): walk(o['children'])
            walk(b.get('children', []))
    walk(plan)
    return dict(general=general, plan=plan, notes=notes, xlDay=st['xlDay'], rep=rep)

res = {sn: parse_sheet(sn, tx) for sn, tx in sheets.items() if sn != 'TAB'}
res['_manual'] = [dict(sheetName=a, food=b, n=n) for (a, b), n in MANUAL_USED.items()]
json.dump(res, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
res.pop('_manual')

def label(r): return (r.get('label') or by_id[r['foodId']]['name'])[:24] + ':' + (('%g%s' % (r['qty'], '' if r['unit'] == 'g' else ' ' + r['unit'])) if r.get('qty') is not None else '–') + ('*' if r.get('auto') else '')
def outline(bl, ind=0):
    for b in bl:
        pad = '  ' * ind; t = b['type']
        if t == 'text': print(f"{pad}text/{b['kind']}: {(b.get('text') or ' | '.join(b.get('items', [])))[:60]!r}")
        elif t == 'table': print(f"{pad}table {len(b['rows'])}x{len(b['rows'][0]) if b['rows'] else 0}")
        elif t == 'foods': print(f"{pad}foods {str(b.get('title'))[:22]!r} {[label(r) for r in b['rows']]}")
        elif t == 'exchange': print(f"{pad}exchange {str(b['title'])[:34]!r} rule={b.get('rule')} n={len(b['rows'])} xl={b.get('xl')} note={bool(b.get('note'))}{' REPAIRED' if b.get('repaired') else ''}")
        elif t == 'meal': print(f"{pad}meal {b['title']!r} xl={b.get('xl')} inTotal={b.get('inTotal', True)}"); outline(b['children'], ind + 1)
        elif t == 'alts':
            print(f"{pad}alts {b['title']!r} intro={str(b.get('intro'))[:30]!r} options={len(b['options'])}")
            for o in b['options']: print(f"{pad}  option {o['title']!r} xl={o.get('xl')}"); outline(o['children'], ind + 2)
for sn, d in res.items():
    print('=' * 20, sn, 'xlDay=', d['xlDay'], 'unresolved=', d['rep']['unresolved'])
    print('PLAN:'); outline(d['plan'])
    print('NOTES:'); outline(d['notes'])
