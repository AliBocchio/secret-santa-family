#!/usr/bin/env node
// Cambia il codice di UNA persona senza toccare l'estrazione (gli altri codici restano validi).
//
//   node tools/cambia-codice.mjs "Nonna Adele" ALBERO
//
// Serve PRIVATO/codici.txt (quello generato da genera.mjs). Aggiorna data.js e PRIVATO/codici.txt.
import { pbkdf2Sync, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.SS_OUT_DIR || join(dirname(fileURLToPath(import.meta.url)), '..');
const [nome, nuovo] = process.argv.slice(2);
if (!nome || !nuovo) { console.error('Uso: node tools/cambia-codice.mjs "Nome Cognome" NUOVOCODICE'); process.exit(1); }

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const dataFile = join(ROOT, 'data.js'), codesFile = join(ROOT, 'PRIVATO', 'codici.txt');
const src = readFileSync(dataFile, 'utf8');
const D = JSON.parse(src.replace(/^[\s\S]*?window\.SS_DATA = /, '').replace(/;\s*$/, ''));
const righe = readFileSync(codesFile, 'utf8').split('\n');
const codici = Object.fromEntries(righe.slice(2).filter(Boolean).map((l) => [l.slice(0, 16).trim(), l.slice(16).trim()]));

const p = D.people.find((x) => x.name.toLowerCase() === nome.toLowerCase());
if (!p) { console.error('Persona non trovata: ' + nome); process.exit(1); }
if (norm(nuovo).length < 4) { console.error('Il codice deve avere almeno 4 lettere/numeri.'); process.exit(1); }
const nuovoN = norm(nuovo);
for (const [altro, c] of Object.entries(codici)) if (altro !== p.name && norm(c) === nuovoN) { console.error(`Il codice ${nuovoN} è già di ${altro}.`); process.exit(1); }

// apre col vecchio codice
const raw = Buffer.from(p.ct, 'base64');
const dec = createDecipheriv('aes-256-gcm', pbkdf2Sync(norm(codici[p.name]), Buffer.from(p.salt, 'base64'), D.kdf.iter, 32, 'sha256'), Buffer.from(p.iv, 'base64'));
dec.setAuthTag(raw.subarray(-16));
const plain = Buffer.concat([dec.update(raw.subarray(0, -16)), dec.final()]).toString('utf8');

// ricifra col nuovo
const salt = randomBytes(16), iv = randomBytes(12);
const c = createCipheriv('aes-256-gcm', pbkdf2Sync(nuovoN, salt, D.kdf.iter, 32, 'sha256'), iv);
const ct = Buffer.concat([c.update(plain, 'utf8'), c.final(), c.getAuthTag()]);
p.salt = salt.toString('base64'); p.iv = iv.toString('base64'); p.ct = ct.toString('base64');
codici[p.name] = nuovoN;

writeFileSync(dataFile, '// Generato da tools/genera.mjs. Contiene solo dati cifrati.\nwindow.SS_DATA = ' + JSON.stringify(D, null, 1) + ';\n');
writeFileSync(codesFile, righe.slice(0, 2).join('\n') + '\n' + D.people.map((x) => x.name.padEnd(16) + codici[x.name]).join('\n') + '\n');
console.log(`OK: nuovo codice per ${p.name}: ${nuovoN} (l'estrazione non è cambiata)`);
