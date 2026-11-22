#!/bin/sh
# Catena completa: Excel (dump testuale) -> JSON -> data.js -> correzioni -> test motore -> bundle
set -e
cd "$(dirname "$0")/.."
DUMP="${1:-/mnt/user-data/uploads/6d300127-software_dieta}"
python3 -I tools/tab_extract.py "$DUMP" data/foods_raw.json
python3 -I tools/proto_parse.py "$DUMP" data/foods_raw.json data/protocols_raw.json > data/outline.txt
python3 -I tools/build_data.py
node tools/fix_avg.mjs
node tools/fix_general.mjs
node tools/build.mjs
node tools/build.mjs --cdn
