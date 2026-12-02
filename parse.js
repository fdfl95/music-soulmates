// Estrae i dati dal testo OCR delle card Wrapped. Funziona nel browser e in Node.
const LOCALES = ['it', 'en', 'es', 'fr', 'de', 'pt', 'nl'];

export const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const words = (s) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim();

export const ZODIAC = {
  aries:       ['ariete', 'aries', 'belier', 'widder', 'carneiro', 'ram'],
  taurus:      ['toro', 'taurus', 'tauro', 'taureau', 'stier', 'touro', 'stier'],
  gemini:      ['gemelli', 'gemini', 'geminis', 'gemeaux', 'zwillinge', 'gemeos', 'tweelingen'],
  cancer:      ['cancro', 'cancer', 'krebs', 'cancer', 'kreeft'],
  leo:         ['leone', 'leo', 'lion', 'lowe', 'leao', 'leeuw'],
  virgo:       ['vergine', 'virgo', 'vierge', 'jungfrau', 'virgem', 'maagd'],
  libra:       ['bilancia', 'libra', 'balance', 'waage', 'weegschaal'],
  scorpio:     ['scorpione', 'scorpio', 'escorpio', 'scorpion', 'skorpion', 'escorpiao', 'schorpioen'],
  sagittarius: ['sagittario', 'sagittarius', 'sagitario', 'sagittaire', 'schutze', 'boogschutter'],
  capricorn:   ['capricorno', 'capricorn', 'capricornio', 'capricorne', 'steinbock', 'steenbok'],
  aquarius:    ['acquario', 'aquarius', 'acuario', 'verseau', 'wassermann', 'aquario', 'waterman'],
  pisces:      ['pesci', 'pisces', 'piscis', 'poissons', 'fische', 'peixes', 'vissen'],
};
export const ZODIAC_IT = { aries: 'Ariete', taurus: 'Toro', gemini: 'Gemelli', cancer: 'Cancro', leo: 'Leone', virgo: 'Vergine',
  libra: 'Bilancia', scorpio: 'Scorpione', sagittarius: 'Sagittario', capricorn: 'Capricorno', aquarius: 'Acquario', pisces: 'Pesci' };

export const MOMENTS = {
  morning:   ['mattina', 'mattino', 'morning', 'manana', 'matin', 'morgen', 'vormittag', 'manha', 'ochtend'],
  afternoon: ['pomeriggio', 'afternoon', 'tarde', 'apres midi', 'nachmittag', 'middag'],
  evening:   ['sera', 'serata', 'evening', 'soir', 'soiree', 'abend', 'avond'],
  night:     ['notte', 'night', 'noche', 'nuit', 'nacht', 'noite', 'late night'],
};
export const MOMENT_IT = { morning: 'Mattina', afternoon: 'Pomeriggio', evening: 'Sera', night: 'Notte' };

// nome mese (qualsiasi lingua) -> 1..12
const MONTHS = new Map();
for (const loc of LOCALES) for (let m = 0; m < 12; m++) for (const style of ['long', 'short']) {
  const name = words(new Intl.DateTimeFormat(loc, { month: style, timeZone: 'UTC' }).format(Date.UTC(2020, m, 15)));
  if (name.length >= 3) MONTHS.set(name, m + 1);
}

// nome paese (qualsiasi lingua) -> codice ISO
const NOT_COUNTRIES = new Set(['EU', 'EZ', 'UN', 'QO', 'XA', 'XB', 'ZZ', 'AN', 'BU', 'CS', 'DD', 'FX', 'NT', 'QU', 'SU', 'TP', 'YD', 'YU', 'ZR', 'XK']);
export const COUNTRY_CODES = [];
const COUNTRIES = new Map();
{
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const dn = Object.fromEntries(LOCALES.map((l) => [l, new Intl.DisplayNames([l], { type: 'region', fallback: 'none' })]));
  for (const a of A) for (const b of A) {
    const code = a + b;
    if (NOT_COUNTRIES.has(code)) continue;
    let name;
    try { name = dn.it.of(code); } catch { continue; }
    if (!name || name === code) continue;
    COUNTRY_CODES.push(code);
    for (const l of LOCALES) { const n = dn[l].of(code); if (n) COUNTRIES.set(words(n), code); }
  }
  COUNTRIES.set('usa', 'US'); COUNTRIES.set('stati uniti', 'US'); COUNTRIES.set('uk', 'GB'); COUNTRIES.set('regno unito', 'GB');
}
export const countryName = (code) => new Intl.DisplayNames(['it'], { type: 'region' }).of(code);

function findKeyword(text, dict) {
  const t = ` ${words(text)} `;
  let best = null;
  for (const [key, list] of Object.entries(dict)) for (const w of list) {
    const i = t.indexOf(` ${w} `);
    if (i >= 0 && (!best || w.length > best.len)) best = { key, len: w.length };
  }
  return best?.key ?? null;
}

function findCountry(text) {
  const lines = text.split('\n');
  // prima la riga "Città, Paese"
  for (const line of lines) {
    const parts = line.split(',');
    if (parts.length < 2) continue;
    const code = COUNTRIES.get(words(parts.at(-1)));
    if (code) return { code, city: parts.slice(0, -1).join(',').trim() };
  }
  const t = ` ${words(text)} `;
  let best = null;
  for (const [name, code] of COUNTRIES) if (name.length > 3 && t.includes(` ${name} `) && (!best || name.length > best.n)) best = { code, n: name.length };
  return best ? { code: best.code, city: '' } : { code: null, city: '' };
}

const AGE_LABELS = /\b(eta|age|edad|alter|idade|leeftijd)\b/;
function findAge(text) {
  const lines = text.split('\n').map(norm);
  const i = lines.findIndex((l) => AGE_LABELS.test(l.replace(/[^a-z ]/g, ' ')));
  const two = /(?<![\d:.,])(\d{2})(?![\d:.,%])/;
  if (i >= 0) for (const l of lines.slice(i, i + 3)) { const m = l.match(two); if (m && +m[1] >= 13) return +m[1]; }
  for (const l of lines.slice(1)) { const m = l.match(two); if (m && +m[1] >= 13 && +m[1] <= 99) return +m[1]; }
  return null;
}

function findSignup(text) {
  const toks = words(text).split(' ');
  for (let i = 0; i < toks.length - 1; i++) {
    const m = MONTHS.get(toks[i]);
    if (m && /^(19|20)\d\d$/.test(toks[i + 1])) return `${toks[i + 1]}-${String(m).padStart(2, '0')}`;
  }
  return null;
}

// Card "La tua anima gemella musicale si trova nei pressi di ..."
export function parseSoulmateCard(text) {
  const { code, city } = findCountry(text);
  return {
    country: code, city,
    age: findAge(text),
    zodiac: findKeyword(text, ZODIAC),
    moment: findKeyword(text, MOMENTS),
    signup: findSignup(text),
  };
}

// Card "Il vostro legame"
export function parseBondCard(text) {
  const t = text.replace(/\s+/g, ' ');
  const pair = t.match(/\bda\s+(.+?)\s+a\s+(.+?)\s+senza\b/i)
            || t.match(/\bfrom\s+(.+?)\s+to\s+(.+?)\s+(?:without|and|,)/i)
            || t.match(/\bde\s+(.+?)\s+a\s+(.+?)\s+(?:sin|sans|sem)\b/i)
            || t.match(/\bvon\s+(.+?)\s+zu\s+(.+?)\s+(?:ohne|und)\b/i);
  const genre = t.match(/condividete\s+(.+?)\s+come\s+genere/i)
             || t.match(/\bshare\s+(.+?)\s+as\s+(?:your\s+)?(?:top|most)/i)
             || t.match(/\bcompart[ei]\w*\s+(.+?)\s+com[oe]\s+g[eé]nero/i);
  const count = t.match(/(\d{1,3})\s+artist[ie]?\s+in\s+comune/i)
             || t.match(/(\d{1,3})\s+(?:\w+\s+){0,3}artists?\s+in\s+common/i)
             || t.match(/(\d{1,3})\s+(?:\w+\s+){0,3}(?:artistas|artistes|k[üu]nstler)/i);
  const clean = (s) => s?.replace(/^[\s*"«»“”]+|[\s*"«»“”.,]+$/g, '') ?? '';
  return {
    artistA: clean(pair?.[1]), artistB: clean(pair?.[2]),
    genre: clean(genre?.[1]),
    count: count ? +count[1] : null,
  };
}

// Chiave simmetrica: stessa per entrambe le persone, indipendente dall'ordine degli artisti.
export function bondKeyMaterial({ artistA, artistB, genre, count }) {
  const k = (s) => norm(s).replace(/[^a-z0-9]/g, '');
  const pair = [k(artistA), k(artistB)].sort();
  return `v1|${pair[0]}|${pair[1]}|${k(genre)}|${Number(count)}`;
}
export async function sha256hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Stessa regola di profile_fits() in supabase.sql
export function profileFits(card, self) {
  return card.country === self.country && Math.abs(card.age - self.age) <= 1 && card.zodiac === self.zodiac
    && (!card.moment || !self.moment || card.moment === self.moment)
    && (!card.signup || !self.signup || card.signup === self.signup);
}
