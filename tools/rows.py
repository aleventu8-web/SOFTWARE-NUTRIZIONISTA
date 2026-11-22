import csv, io, re, sys
txt = open('/mnt/user-data/uploads/6d300127-software_dieta', encoding='utf-8').read()
parts = re.split(r'^## Sheet name: (.*)$', txt, flags=re.M)
sheets = {parts[i].strip(): parts[i+1] for i in range(1, len(parts), 2)}
name, a, b = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
rows = list(csv.reader(io.StringIO(sheets[name].lstrip('\n'))))
for i in range(a, min(b, len(rows))):
    r = rows[i]
    cells = [f"{j}:{x.strip()[:46]!r}" for j, x in enumerate(r[:16]) if x.strip()]
    print(i, ' '.join(cells) if cells else '·')
