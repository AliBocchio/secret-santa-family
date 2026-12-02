# 🎅 Secret Santa Famiglia

Mini sito statico per l'estrazione del Secret Santa di famiglia.

1. Scegli il tuo nome
2. Inserisci il tuo codice personale (una parola di Natale)
3. Scopri a chi fai il regalo: una busta con ceralacca si apre e mostra il biglietto

## Come funziona (e perché non si può sbirciare)

L'estrazione è fatta **una volta sola** da `tools/genera.mjs`. Nel sito pubblicato (`data.js`) non c'è
nessun abbinamento in chiaro: per ogni persona c'è solo un biglietto **cifrato** (PBKDF2 + AES-GCM)
che si apre soltanto con il suo codice. Con il codice sbagliato il pulsante resta bloccato.
L'estrazione è un ciclo unico: nessuno pesca sé stesso e nessuno pesca chi lo ha pescato.

## Pubblicare

GitHub → Settings → Pages → *Deploy from a branch* → `main` / `(root)`.

## Rigenerare l'estrazione

```bash
node tools/genera.mjs          # rifiuta di sovrascrivere un'estrazione già esistente
node tools/genera.mjs --force  # rigenera: TUTTI i codici già inviati smettono di funzionare
node tools/genera.mjs --force --riusa-codici  # nuova estrazione, stessi codici (serve PRIVATO/codici.txt)
```

Cambiare il codice di una sola persona (senza toccare l'estrazione):

```bash
node tools/cambia-codice.mjs "Nonna Adele" ALBERO
```

Divieti: in `tools/genera.mjs`, `VIETATI` impedisce che una persona peschi un'altra (a senso unico, es. Alice → Andrea)
ed `ESCLUSIONI` impedisce che due persone si pescano a vicenda (es. marito e moglie).

I codici finiscono in `PRIVATO/codici.txt` (ignorato da git, **non pubblicarlo**). Se aggiungi o togli
una persona (o vuoi evitare certe coppie, vedi `ESCLUSIONI`), modifica `tools/genera.mjs` e rigenera.

## Personalizzare

- Testo del biglietto: funzione `cardHTML` in `app.js`
- Colori e font: variabili in cima a `style.css`. I font (Manrope e Roboto Slab) sono inclusi nella cartella `fonts/`, con le loro licenze, quindi il sito non dipende da Google Fonts.
