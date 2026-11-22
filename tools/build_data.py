# Assembla i dati dell'app: src/data.js (alimenti + protocolli) e test/xl.json (valori Excel per i test)
import json
P = json.load(open('/home/claude/app/data/protocols_raw.json', encoding='utf-8'))
F = json.load(open('/home/claude/app/data/foods_raw.json', encoding='utf-8'))
P.pop('_manual', None)
META = {
 'MED 1300':       dict(id='med-1300',  group='Mediterranea', name='Mediterranea 1300 kcal', variant=None, notesShow=False),
 'MED 1500':       dict(id='med-1500',  group='Mediterranea', name='Mediterranea 1500 kcal', variant=None, notesShow=False),
 'Bodybuilding 1': dict(id='bb-1',      group='Bodybuilding', name='Bodybuilding 1',          variant=None, notesShow=True),
 'Bodybuilding 2': dict(id='bb-2',      group='Bodybuilding', name='Bodybuilding 2',          variant=None, notesShow=True),
 'CHETO (1)':      dict(id='cheto-1',   group='Chetogenica',  name='Chetogenica · fase 1',     variant='ck', notesShow=False),
 'CHETO (2)':      dict(id='cheto-2',   group='Chetogenica',  name='Chetogenica · fase 2 (transizione)', variant='ck', notesShow=False),
 'FODMAP 1':       dict(id='fodmap-1',  group='FODMAP',       name='FODMAP · fase 1 (eliminazione)',     variant='fm', notesShow=False),
 'FODMAP 2':       dict(id='fodmap-2',  group='FODMAP',       name='FODMAP · fase 2 (reintroduzione)',   variant='fm', notesShow=False),
 'ENDURANCE':      dict(id='endurance', group='Sport',        name='Endurance',                variant=None, notesShow=False),
}
def strip(o, xl, pid):
    if isinstance(o, dict):
        if 'xl' in o and o.get('id'): xl[o['id']] = o['xl']
        return {k: strip(v, xl, pid) for k, v in o.items() if k not in ('xl',)}
    if isinstance(o, list): return [strip(x, xl, pid) for x in o]
    return o
protocols = []; XL = {}
for sn, m in META.items():
    d = P[sn]; xl = {}
    p = dict(m); p['sheet'] = sn
    p['general'] = strip(d['general'], xl, m['id']); p['plan'] = strip(d['plan'], xl, m['id']); p['notes'] = strip(d['notes'], xl, m['id'])
    day = d.get('xlDay')
    p['kcal'] = round(day[0]) if day and day[0] else None
    if day: xl['_day'] = day
    XL[m['id']] = xl
    protocols.append(p)
foods = [{k: v for k, v in f.items() if k != 'note' or v} for f in F['foods']]
VARIANTS = [dict(key='sl', name='Senza lattosio'), dict(key='sg', name='Senza glutine'), dict(key='rf', name='Reflusso'), dict(key='fm', name='FODMAP'), dict(key='ck', name='Chetogenica')]
js = 'export const FOODS = ' + json.dumps(foods, ensure_ascii=False, separators=(',', ':')) + ';\n'
js += 'export const PROTOCOLS = ' + json.dumps(protocols, ensure_ascii=False, separators=(',', ':')) + ';\n'
js += 'export const VARIANTS = ' + json.dumps(VARIANTS, ensure_ascii=False) + ';\n'
open('/home/claude/app/src/data.js', 'w', encoding='utf-8').write(js)
json.dump(XL, open('/home/claude/app/test/xl.json', 'w', encoding='utf-8'), ensure_ascii=False)
print('data.js', len(js) // 1024, 'KB;', len(foods), 'alimenti;', len(protocols), 'protocolli; xl blocks:', sum(len(v) for v in XL.values()))
