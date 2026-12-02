# Music Soulmates

A static web app for finding your Spotify Wrapped 2026 "music soulmate", the person Wrapped tells you about without saying who they are.

Available in Italian, English, Spanish, French, German, Portuguese and Dutch. The language is picked from the browser and can be changed from the menu or with `?lang=xx`.

## How matching works

1. **The shared-artists card** ("Il vostro legame" in Italian). The two artists (in any order), the shared genre and the number of artists in common are hashed with SHA-256 in the browser. Both people see the same card, so both produce the same hash.
2. **The soulmate card**: city/country, age, zodiac sign, favourite listening time and Spotify join date of the *other* person.
3. **About you**: the same fields, about yourself.

A contact is revealed only when the hash matches **and** A's soulmate card describes B **and** B's describes A (age within ±1 year; "Don't know" fields act as wildcards). Seeing someone's card in an Instagram story isn't enough to find them.

Screenshots are read in the browser with Tesseract.js and never leave the device.

## Going live

1. Create a free project at supabase.com.
2. SQL Editor → paste `supabase.sql` → Run.
3. Project Settings → API: copy the URL and the `anon` key into `config.js`.
4. Deploy the folder to Netlify, Vercel, GitHub Pages or Cloudflare Pages (no build step).

With an empty `config.js` the app runs in demo mode (data stays in the browser).
To try it locally: run `python3 -m http.server` in this folder and open http://localhost:8000.

## Adding a language

Copy a block in `i18n.js`, translate it, and add the code to `LANGS` and `OCR_LANG`. Card parsing (`parse.js`) already recognises months, countries and zodiac signs in all seven languages.

## Known limits

- The shared-artists sentence is parsed reliably only in Italian, the one real card seen so far. In other languages the patterns are guesses, so users may need to correct the fields by hand.
- The genre is part of the key: if Spotify translates it differently for two people using different app languages, they won't match.
- Max 25 entries per shared-artists card; no other rate limiting.
