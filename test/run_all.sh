#!/bin/sh
# Esegue tutti i test: motore di calcolo + interfaccia in Chrome headless (i processi Chrome vengono chiusi a fine prova)
cd "$(dirname "$0")/.."
node test/engine.test.mjs > /tmp/engine.log 2>&1; echo "motore: $(grep -c '✗' /tmp/engine.log) righe fuori tolleranza (il test ne stampa al massimo 6 per protocollo; attese: 6 colazioni med-1300/med-1500 con totale Excel errato o alimenti corretti nell'audit; BB/endurance a 0)"
for t in ui.flow ui.flow2 ui.flow3 ui.flow4; do
  timeout 110 node test/$t.mjs > /tmp/$t.log 2>&1; code=$?; pkill -f google-chrome 2>/dev/null
  echo "$t: exit $code · $(grep -c '^OK' /tmp/$t.log) OK · $(grep -c '^FAIL' /tmp/$t.log) FAIL"; grep '^FAIL' /tmp/$t.log
done
node test/pdf.all.mjs | tail -1
node test/ui.flow7.mjs | tail -1
node test/ui.flow8.mjs | tail -1
node test/ui.flow9.mjs | tail -1
node test/ui.flow10.mjs | tail -1
node test/ui.flow11.mjs | tail -1
node test/ui.flow12.mjs | tail -1
node test/ui.flow13.mjs | tail -1
node test/week.mix.mjs | tail -1
node test/week.all.mjs | tail -2
node test/week.pdf.mjs | tail -2
