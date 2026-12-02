# Anime Gemelle

Web app statica per ritrovare la propria anima gemella musicale del Wrapped 2026.

## Come funziona il match

1. **Card «Il vostro legame»**: coppia di artisti (senza ordine), genere e numero di artisti in comune
   diventano un hash SHA-256 calcolato nel browser. È la stessa per entrambe le persone.
2. **Card «La tua anima gemella»**: descrive l'altra persona (paese, età, segno, momento d'ascolto, iscrizione).
3. **I tuoi dati**: gli stessi campi su di te.

Il contatto viene rivelato solo se l'hash coincide **e** la card di A descrive B **e** quella di B descrive A
(età ±1 anno, campi «Non so» trattati come jolly). Chi ha visto la tua card in una storia Instagram non basta a trovarti.

Gli screenshot sono letti con Tesseract.js nel browser e non lasciano il dispositivo.

## Messa online

1. Crea un progetto gratuito su supabase.com.
2. SQL Editor → incolla `supabase.sql` → Run.
3. Project Settings → API: copia URL e chiave `anon` in `config.js`.
4. Pubblica la cartella su Netlify, Vercel, GitHub Pages o Cloudflare Pages (nessuna build).

Senza `config.js` compilato l'app gira in modalità demo (dati solo nel browser).
Per provarla in locale: `python3 -m http.server` nella cartella e apri http://localhost:8000.

## Limiti noti

- Il parser della card «legame» conosce bene la frase italiana; per le altre lingue i campi vanno spesso corretti a mano.
- Il genere fa parte della chiave: se Spotify lo traduce diversamente nelle due lingue dell'app, il match non scatta.
- Max 25 iscrizioni per stessa card «legame»; non c'è altro rate limiting.
