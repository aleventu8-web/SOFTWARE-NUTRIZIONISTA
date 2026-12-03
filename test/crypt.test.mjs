// Copie protette da password (studio/src/crypt.js): cifratura e decifratura, password sbagliata, nessun dato in chiaro nel file.
import { encryptText, decryptText, isProtected } from '../studio/src/crypt.js';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) fails++;
};
const plain = JSON.stringify({
  studio: 1,
  kind: 'data',
  data: { 'studio.patients.v1': '[{"surname":"Rossi","anam":{"note":"diabete àèé"}}]' },
});
const f1 = await encryptText(plain, 'Prova-1234', { kind: 'data' });
const f2 = await encryptText(plain, 'Prova-1234', { kind: 'data' });
ok(isProtected(f1) && !isProtected(plain), 'riconosce un file protetto');
ok(!/Rossi|diabete|patients/.test(f1), 'nel file cifrato non si legge nessun dato');
ok(JSON.parse(f1).data !== JSON.parse(f2).data, 'ogni salvataggio ha sale e IV nuovi');
ok(
  (await decryptText(f1, 'Prova-1234')) === plain,
  'con la password giusta torna il testo identico (accenti compresi)',
);
let err = null;
try {
  await decryptText(f1, 'prova-1234');
} catch (e) {
  err = e;
}
ok(err && err.code === 'password', 'con la password sbagliata si ferma con un errore chiaro');
const rotto = JSON.stringify({ ...JSON.parse(f1), data: JSON.parse(f1).data.slice(0, -8) + 'AAAAAAA=' });
err = null;
try {
  await decryptText(rotto, 'Prova-1234');
} catch (e) {
  err = e;
}
ok(err && err.code === 'password', 'un file modificato non si apre (integrità)');
console.log(fails ? `crypt: ${fails} controlli falliti` : 'crypt: tutto ok');
process.exit(fails ? 1 : 0);
