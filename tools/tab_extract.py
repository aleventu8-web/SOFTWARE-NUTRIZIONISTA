# Estrae il foglio TAB in un database alimenti normalizzato (per 100 g + unità di misura)
import csv, io, json, re, sys, unicodedata
SRC = sys.argv[1]
OUT = sys.argv[2]
txt = open(SRC, encoding='utf-8').read()
parts = re.split(r'^## Sheet name: (.*)$', txt, flags=re.M)
sheets = {}
for i in range(1, len(parts), 2):
    sheets[parts[i].strip()] = parts[i+1]
tab_rows = list(csv.reader(io.StringIO(sheets['TAB'].lstrip('\n'))))

def num(s):
    s = (s or '').strip()
    if s == '' or s in ('-', '#N/A', '#REF!'): return None
    try: return float(s.replace(',', '.'))
    except: return None

def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii','ignore').decode().lower()
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')
    return s[:42] or 'x'

foods = []; by_name = {}; ids = set(); issues = []
cat = 'Altri alimenti'
pz_alias = {}   # nome riga PZ -> (food_id, unit)
def new_id(name):
    base = 'f-' + slug(name); k = base; n = 2
    while k in ids: k = f'{base}-{n}'; n += 1
    ids.add(k); return k

PZ_RULES = {  # nome riga PZ -> (nome alimento base di destinazione o None se nuovo, nome unità, plurale)
 'Porzione di frutta': ('Frutta', 'porzione', 'porzioni'),
 'Cucchiaio di olio': ('Olio EVO', 'cucchiaio', 'cucchiai'),
 'Cucchiai di olio': ('Olio EVO', 'cucchiaio', 'cucchiai'),
 'Uovo intero': ('Uova', 'uovo', 'uova'),
 'Uova intere': ('Uova', 'uovo', 'uova'),
 'Banana': (None, 'banana', 'banane'),
 'Biscotti': (None, 'biscotto', 'biscotti'),
 'Dessert proteico Milk Pro (200g)': ('Dessert proteico Milk Pro', 'vasetto', 'vasetti'),
 'Pancake proteici Milk Pro (40g)': ('Pancake proteici Milk Pro', 'pancake', 'pancake'),
 'Enervit Protein Bar 50%': (None, 'barretta', 'barrette'),
 'Enervit Protein Bar 26%': (None, 'barretta', 'barrette'),
 'Brioches da 250kcal': (None, 'brioche', 'brioche'),
}
skip_names = {'-', '6 muffin', 'MUFFIN STEFY'}  # i muffin sono stati tolti su richiesta
LAB = ['sl','sg','rf','fm','ck']
header_seen = False
for r in tab_rows:
    r = (r + ['']*16)[:16]
    name = r[0].strip(); g = r[1].strip()
    if name == 'ALIMENTO': header_seen = True; continue
    if not header_seen: continue
    if name == '' and r[1].strip().startswith('  ') or (name == '' and g and not num(g) and 'PZ' not in g and r[2]==''):
        # intestazione di sezione: la 2a colonna contiene il titolo
        t = r[1].strip()
        if t: cat = t.capitalize()
        continue
    if name == '' :
        if not any(x.strip() for x in r[:13]) and foods and cat != 'Aggiunte personali' and len(foods) > 150: cat = 'Aggiunte personali'
        continue
    if name in skip_names:
        if name == '6 muffin': issues.append({'sev':'info','where':'TAB','msg':'Riga "6 muffin" non importata (duplica MUFFIN STEFY ×6).'})
        continue
    labels = {}
    for k, lab in zip(LAB, r[8:13]):
        lab = lab.strip()
        if lab == '-': labels[k] = None
        elif lab: labels[k] = lab
    pro, fat, cho, fib, chol, kcal = (num(x) for x in r[2:8])
    unit = None; per = {}
    m = re.match(r'^PZ \((?:(\d+)x)?(\d+(?:[.,]\d+)?)g\)$', g)
    approx = None
    if m:
        w = float(m.group(2).replace(',', '.'))
        div = w
        unit_w = w
    elif g in ('100', '100.0', '100,0'):
        div = 100.0; unit_w = None
    elif num(g) is not None and num(g) != 100:
        div = num(g); unit_w = num(g)          # valori riferiti alla porzione ×100
    elif g == '1 PZ':
        div = 100.0; unit_w = 100.0; approx = 'Peso del pezzo non indicato nel foglio TAB: assunto 1 pezzo = 100 g (da correggere).'
    else:
        issues.append({'sev':'warn','where':'TAB','msg':f'Riga "{name}" con GRAMMI non interpretabile ({g!r}): non importata.'}); continue
    def d(v): return None if v is None else v / div * (1 if (m or (unit_w and not approx and g != "100")) else 1)
    # per-100g: se la riga è per porzione/pezzo, i valori memorizzati sono (per porzione ×100): per100 = stored / peso
    if g in ('100', '100.0', '100,0'):
        per = dict(pro=pro, fat=fat, cho=cho, fib=fib, chol=chol, kcal=kcal)
    else:
        per = dict(pro=None if pro is None else pro/div, fat=None if fat is None else fat/div, cho=None if cho is None else cho/div,
                   fib=None if fib is None else fib/div, chol=None if chol is None else chol/div, kcal=None if kcal is None else kcal/div)
    per = {k: (None if v is None else round(v, 4)) for k, v in per.items()}
    # target
    tgt = None
    if name in PZ_RULES:
        base, un, up = PZ_RULES[name]
        if base is not None:
            tgt = by_name.get(base)
            if tgt is None: issues.append({'sev':'warn','where':'TAB','msg':f'PZ "{name}": alimento base "{base}" non trovato.'})
        if tgt is not None:
            # verifica coerenza coi valori dell'alimento base
            for k in ('pro','fat','cho','kcal'):
                a, b = per.get(k), tgt['per100'].get(k)
                if a is not None and b is not None and abs(a-b) > 0.6:
                    issues.append({'sev':'warn','where':'TAB','msg':f'"{name}": {k} per 100 g = {a:.1f} ≠ {b:.1f} dell\'alimento base "{tgt["name"]}"'})
            tgt['units'].append({'name': un, 'plural': up, 'grams': unit_w})
            pz_alias[name] = (tgt['id'], un)
            continue
    if name in by_name:
        o = by_name[name]
        diff = [k for k in ('pro','fat','cho','kcal') if per.get(k) is not None and o['per100'].get(k) is not None and abs(per[k]-o['per100'][k])>0.05]
        issues.append({'sev':'warn' if diff else 'info','where':'TAB','msg':f'Nome duplicato "{name}" (vale la prima occorrenza, come il VLOOKUP dell\'Excel)' + (f'; valori diversi: {diff}' if diff else '; valori identici')})
        continue
    f = dict(id=new_id(name), name=name, cat=cat, per100=per, labels=labels, units=[])
    if approx: f['note'] = approx; issues.append({'sev':'warn','where':'TAB','msg':f'"{name}": {approx}'})
    if unit_w and name in PZ_RULES:
        un, up = PZ_RULES[name][1], PZ_RULES[name][2]
        f['units'].append({'name': un, 'plural': up, 'grams': unit_w}); pz_alias[name] = (f['id'], un)
    elif unit_w and g != '100':
        un, up = ('porzione','porzioni') if not approx else ('pezzo','pezzi')
        if name.startswith('High Protein Drink'): un, up = 'bottiglia','bottiglie'
        if name.startswith('Yogurt Proteico'): un, up = 'vasetto','vasetti'
        if name.startswith('MUFFIN'): un, up = 'muffin','muffin'
        f['units'].append({'name': un, 'plural': up, 'grams': unit_w}); pz_alias[name] = (f['id'], un)
    foods.append(f); by_name[name] = f

# ---- unità di misura aggiuntive: legenda dei protocolli + uova/parmigiano (usate dall'Excel con F/60) ----
def add_unit(food_name, name, plural, grams, **kw):
    f = by_name.get(food_name)
    if not f: issues.append({'sev':'warn','where':'UNITA','msg':f'Alimento "{food_name}" non trovato per l\'unità {name}'}); return
    if any(u['name']==name for u in f['units']): return
    u = {'name': name, 'plural': plural, 'grams': grams}; u.update(kw); f['units'].append(u)
for nm in ('Latte scremato o vegetale','Latte scremato','Latte parzialmente scremato o vegetale','Latte parzialmente scremato','Latte intero','Latte proteico','Latte di soia (non zuccherato)','Latte di soia (arricchito con calcio)','Latte di mandorla/cocco (non zuccherati)'):
    add_unit(nm, 'bicchiere', 'bicchieri', 200.0, src='legenda: 200 ml latte = 1 bicchiere pieno')
    add_unit(nm, 'tazza', 'tazze', 200.0, est=True, src='convenzione da confermare (tazza da colazione ≈ 200 ml)')
add_unit('Marmellata', 'cucchiaio', 'cucchiai', 10.0, src='legenda: 10 g marmellata = 1 cucchiaio')
add_unit('Pane (meglio se integrale)', 'panino piccolo', 'panini piccoli', 50.0, src='legenda: 50 g pane = 1 panino piccolo')
for nm in ('Fette biscottate','Gallette/crackers/grissini/fette biscottate','Gallette o fette biscottate'):
    add_unit(nm, 'fetta', 'fette', 10.0, src='legenda: 10 g fette biscottate/gallette = 1 fetta')
add_unit('Frutta secca', 'mandorla', 'mandorle', 1.25, src='legenda: 10 g frutta secca = 8 mandorle')
add_unit('Frutta secca', 'noce', 'noci', 5.0, src='legenda: 10 g frutta secca = 2 noci')
add_unit('Uova e 10g di parmigiano', 'uovo', 'uova', 60.0, src="l'Excel divide i grammi per 60 per esprimere le uova")
add_unit('Legumi cotti (ceci, fagioli, lenticchie, piselli)', 'g di legumi secchi', 'g di legumi secchi', 3.0, kind='resa', src='legenda: 1 g legumi secchi = 3 g cotti')
add_unit('Riso, pasta, cous cous, farro, orzo, quinoa', 'g di pasta cotta (resa 2,5-3 volte)', 'g di pasta cotta (resa 2,5-3 volte)', round(1/2.75,4), kind='resa', est=True, src='legenda: 1 g pasta cruda = 2,5-3 g cotta (resa variabile 2,5-3: il calcolo usa il centro dell'intervallo, 2,75)')
add_unit('Riso', 'g di riso cotto (resa 3-3,5 volte)', 'g di riso cotto (resa 3-3,5 volte)', round(1/3.25,4), kind='resa', est=True, src='legenda: 1 g riso crudo = 3-3,5 g cotto (resa variabile 3-3,5: il calcolo usa il centro dell'intervallo, 3,25)')
# dedup unità
for f in foods:
    seen = set(); out = []
    for u in f['units']:
        k = (u['name'], u['grams'])
        if k in seen: continue
        seen.add(k); out.append(u)
    f['units'] = out

# controllo kcal vs Atwater (4/4/9) = colonna CNTRL dell'Excel
for f in foods:
    p = f['per100']
    if None in (p['pro'], p['fat'], p['cho']): 
        issues.append({'sev':'warn','where':'TAB','msg':f'"{f["name"]}": macro mancanti'}); continue
    at = 4*(p['pro']+p['cho']) + 9*p['fat']
    if p['kcal'] is None: p['kcal'] = round(at,1); f['kcalFilled']=True
    elif abs(at - p['kcal']) > 1.0:
        issues.append({'sev':'warn','where':'TAB','msg':f'"{f["name"]}": kcal {p["kcal"]:.1f} ≠ {at:.1f} da macro (4/4/9)', 'food': f['id']})
json.dump({'foods': foods, 'pzAlias': {k: list(v) for k, v in pz_alias.items()}, 'issues': issues}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('foods', len(foods), 'issues', len(issues))
from collections import Counter
print(Counter(i['sev'] for i in issues))
print(Counter(f['cat'] for f in foods))
for i in issues: print(i['sev'], '|', i['msg'])
