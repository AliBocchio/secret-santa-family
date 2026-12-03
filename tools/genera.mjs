#!/usr/bin/env node
// Genera l'estrazione del Secret Santa.
//
//   node tools/genera.mjs            -> crea data.js (cifrato) e PRIVATO/codici.txt
//   node tools/genera.mjs --force    -> rigenera l'estrazione E i codici (quelli già inviati NON valgono più!)
//   node tools/genera.mjs --force --riusa-codici
//                                    -> rigenera solo l'estrazione, mantenendo i codici di PRIVATO/codici.txt
//
// Nel sito pubblicato NON c'è nessun abbinamento in chiaro: per ogni persona c'è
// solo un "bigliettino" cifrato (PBKDF2 + AES-GCM) che si apre soltanto con il
// suo codice personale. PRIVATO/ è in .gitignore: non va mai pubblicato.

import { randomInt, randomBytes, pbkdf2Sync, createCipheriv, createDecipheriv } from 'node:crypto';
import { writeFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.SS_OUT_DIR || join(dirname(fileURLToPath(import.meta.url)), '..');
const ITER = 150000;

const PARTECIPANTI = [
  'Alice', 'Pietro', 'Chiara', 'Lucia', 'Nonno Peppino', 'Nonna Adele',
  'Cristina', 'Diego', 'Lucilla', 'Roberto', 'Silvia', 'Zio Gigi',
];

// Coppie che NON devono pescarsi a vicenda (es. marito e moglie). Vuoto = nessun vincolo.
// Esempio: [['Nonno Peppino', 'Nonna Adele'], ['Roberto', 'Silvia']]
const ESCLUSIONI = [];

// Divieti a senso unico: [chi pesca, chi NON può pescare]. Esempio: [['Alice', 'Andrea']]
const VIETATI = [];

const PAROLE = [
  'RENNA', 'ALBERO', 'ADDOBBI', 'FIOCCO', 'STELLA', 'PANETTONE', 'BABBO', 'CAMINO',
  'VISCHIO', 'CANDELA', 'PRESEPE', 'CAMPANELLA', 'NEVE', 'PACCO', 'REGALO', 'TOMBOLA',
  'TORRONE', 'PANDORO', 'SLITTA', 'ELFO', 'BEFANA', 'GHIRLANDA', 'CALZA', 'MAGIA',
  'ANGELO', 'COMETA', 'CANNELLA', 'ZENZERO', 'BISCOTTO', 'GHIACCIO', 'AGRIFOGLIO',
  'NATALE', 'LUCINE', 'NASTRO', 'PALLINA', 'CIOCCOLATA', 'MANDARINO', 'ZAMPOGNA',
];

if (existsSync(join(ROOT, 'data.js')) && !process.argv.includes('--force')) {
  console.error('data.js esiste già: rigenerando, i codici già inviati non funzionerebbero più.\nUsa --force se è davvero quello che vuoi.');
  process.exit(1);
}

const n = PARTECIPANTI.length;
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = randomInt(0, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Ciclo unico (algoritmo di Sattolo): nessuno pesca sé stesso e nessuno scambio A<->B.
function estrai() {
  for (let tentativo = 0; tentativo < 100000; tentativo++) {
    const ordine = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = randomInt(0, i); [ordine[i], ordine[j]] = [ordine[j], ordine[i]]; }
    const a = {};
    ordine.forEach((p, k) => { a[PARTECIPANTI[p]] = PARTECIPANTI[ordine[(k + 1) % n]]; });
    const vietato = ESCLUSIONI.some(([x, y]) => a[x] === y || a[y] === x) || VIETATI.some(([x, y]) => a[x] === y);
    if (!vietato) return a;
  }
  throw new Error('Impossibile rispettare le esclusioni indicate.');
}

const abbinamenti = estrai();
let codici;
if (process.argv.includes('--riusa-codici')) {
  const f = join(ROOT, 'PRIVATO', 'codici.txt');
  if (!existsSync(f)) throw new Error('PRIVATO/codici.txt non trovato: impossibile riusare i codici');
  const letti = Object.fromEntries(readFileSync(f, 'utf8').split('\n').slice(2).filter(Boolean).map((l) => [l.slice(0, 16).trim(), l.slice(16).trim()]));
  for (const p of PARTECIPANTI) if (!letti[p]) throw new Error('codice mancante per ' + p);
  codici = Object.fromEntries(PARTECIPANTI.map((p) => [p, letti[p]])); // chi non partecipa più viene ignorato
} else {
  const scelte = shuffle([...PAROLE]).slice(0, n);
  codici = Object.fromEntries(PARTECIPANTI.map((p, i) => [p, scelte[i]]));
}
if (new Set(Object.values(codici)).size !== n) throw new Error('codici duplicati');

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function cifra(code, to) {
  const salt = randomBytes(16), iv = randomBytes(12);
  const key = pbkdf2Sync(norm(code), salt, ITER, 32, 'sha256');
  const c = createCipheriv('aes-256-gcm', key, iv);
  // padding a lunghezza fissa: il testo cifrato non rivela quanto è lungo il nome estratto
  const plain = JSON.stringify({ to }).padEnd(64, ' ');
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final(), c.getAuthTag()]);
  return { salt: salt.toString('base64'), iv: iv.toString('base64'), ct: ct.toString('base64') };
}

const people = PARTECIPANTI.map((name, i) => ({ id: 'p' + i, name, ...cifra(codici[name], abbinamenti[name]) }));

// Verifica interna (non stampa nessun abbinamento)
function apri(code, p) {
  const raw = Buffer.from(p.ct, 'base64'), tag = raw.subarray(raw.length - 16);
  const key = pbkdf2Sync(norm(code), Buffer.from(p.salt, 'base64'), ITER, 32, 'sha256');
  const d = createDecipheriv('aes-256-gcm', key, Buffer.from(p.iv, 'base64')); d.setAuthTag(tag);
  return JSON.parse(Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString('utf8')).to;
}
const visti = new Set();
for (const p of people) {
  const to = apri(codici[p.name], p);
  if (to === p.name) throw new Error('verifica fallita: qualcuno pesca sé stesso');
  if (VIETATI.some(([x, y]) => p.name === x && to === y)) throw new Error('verifica fallita: divieto violato');
  if (!PARTECIPANTI.includes(to)) throw new Error('verifica fallita: destinatario sconosciuto');
  visti.add(to);
  const altro = people.find((q) => q.name !== p.name);
  try { apri(codici[altro.name], p); throw new Error('verifica fallita: codice sbagliato accettato'); } catch (e) { if (/verifica/.test(e.message)) throw e; }
}
if (visti.size !== n) throw new Error('verifica fallita: qualcuno non viene pescato da nessuno (o da più persone)');

mkdirSync(join(ROOT, 'PRIVATO'), { recursive: true });
writeFileSync(join(ROOT, 'data.js'), '// Generato da tools/genera.mjs. Contiene solo dati cifrati.\nwindow.SS_DATA = ' + JSON.stringify({ kdf: { iter: ITER }, people }, null, 1) + ';\n');
writeFileSync(join(ROOT, 'PRIVATO', 'codici.txt'),
  'CODICI PERSONALI (da mandare in privato a ciascuno, NON pubblicare)\n\n' +
  PARTECIPANTI.map((p) => p.padEnd(16) + codici[p]).join('\n') + '\n');
console.log(`OK: ${n} partecipanti, estrazione verificata (nessuno pesca sé stesso, ognuno è pescato una volta sola).`);
console.log('Codici in PRIVATO/codici.txt (non finisce su GitHub).');
