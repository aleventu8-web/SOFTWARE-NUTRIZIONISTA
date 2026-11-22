// Alimenti e protocolli per i test e gli strumenti Node. L'app li legge a runtime da data/*.json (copiati compatti in dist/).
import fs from 'node:fs';

const read = (name) => JSON.parse(fs.readFileSync(new URL(`./${name}.json`, import.meta.url), 'utf8'));

export const FOODS = read('foods');
export const PROTOCOLS = read('protocols');
