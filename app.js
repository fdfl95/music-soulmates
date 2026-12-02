import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import * as P from './parse.js';
import { t, lang, setLang, LANGS, OCR_LANG, applyStatic } from './i18n.js';

const $ = (s, el = document) => el.querySelector(s);
const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
const STORE_KEY = 'anime-gemelle-entry';

applyStatic();
const langSel = $('#lang');
langSel.append(...Object.entries(LANGS).map(([k, v]) => Object.assign(document.createElement('option'), { value: k, textContent: v })));
langSel.value = lang;
langSel.addEventListener('change', () => { setLang(langSel.value); const u = new URL(location.href); u.searchParams.delete('lang'); location.replace(u); });

const errText = (msg) => (/^(not_found|too_many)$/.test(msg) ? t(`err_${msg}`) : msg);

// ---------- Backend: Supabase o demo locale ----------
async function rpc(fn, args) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json',
      // le vecchie chiavi anon sono JWT e vanno anche in Authorization; le nuove sb_publishable_ no
      ...(SUPABASE_ANON_KEY.startsWith('eyJ') ? { Authorization: `Bearer ${SUPABASE_ANON_KEY}` } : {}),
    },
    body: JSON.stringify(args),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(errText(body?.message) || t('errServer', { status: res.status }));
  return body;
}
const supabaseApi = {
  submit: (p) => rpc('submit_entry', { p }),
  check: (id, token) => rpc('check_entry', { p_id: id, p_token: token }),
  remove: (id, token) => rpc('delete_entry', { p_id: id, p_token: token }),
};
const demoDb = { load: () => JSON.parse(localStorage.getItem('anime-gemelle-demo-db') || '[]'),
                 save: (rows) => localStorage.setItem('anime-gemelle-demo-db', JSON.stringify(rows)) };
const side = (r, pre) => ({ country: r[`${pre}_country`], age: r[`${pre}_age`], zodiac: r[`${pre}_zodiac`], moment: r[`${pre}_moment`] || null, signup: r[`${pre}_signup`] || null });
const demoApi = {
  async submit(p) {
    const rows = demoDb.load(); const row = { ...p, id: crypto.randomUUID(), token: crypto.randomUUID(), created_at: new Date().toISOString() };
    rows.push(row); demoDb.save(rows); return { id: row.id, token: row.token };
  },
  async check(id, token) {
    const rows = demoDb.load(); const a = rows.find((r) => r.id === id && r.token === token);
    if (!a) throw new Error(t('err_not_found'));
    const same = rows.filter((b) => b.id !== a.id && b.bond_key === a.bond_key);
    const matches = same.filter((b) => P.profileFits(side(a, 'card'), side(b, 'self')) && P.profileFits(side(b, 'card'), side(a, 'self')))
      .map(({ nickname, contact, created_at }) => ({ nickname, contact, created_at }));
    return { matches, near_misses: same.length - matches.length };
  },
  async remove(id, token) {
    const rows = demoDb.load(); const left = rows.filter((r) => !(r.id === id && r.token === token));
    demoDb.save(left); return left.length < rows.length;
  },
};
const api = SUPABASE_URL ? supabaseApi : demoApi;
if (!SUPABASE_URL) $('#demo-banner').hidden = false;

// ---------- Select ----------
const opt = (value, label) => Object.assign(document.createElement('option'), { value, textContent: label });
function fillSelects(group, required) {
  const blank = required ? t('choose') : t('dontKnow');
  const countries = P.COUNTRY_CODES.map((c) => [c, P.countryName(c, lang)]).sort((a, b) => a[1].localeCompare(b[1], lang));
  $('[name=country]', group).append(opt('', t('choose')), ...countries.map(([c, n]) => opt(c, n)));
  $('[name=zodiac]', group).append(opt('', t('choose')), ...Object.keys(P.ZODIAC).map((k, i) => opt(k, t('z')[i])));
  $('[name=moment]', group).append(opt('', blank), ...Object.keys(P.MOMENTS).map((k, i) => opt(k, t('m')[i])));
  const months = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(lang, { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2020, i, 15)));
  $('[name=signupMonth]', group).append(opt('', required ? t('month') : t('dontKnow')), ...months.map((m, i) => opt(String(i + 1).padStart(2, '0'), m[0].toUpperCase() + m.slice(1))));
  const thisYear = new Date().getFullYear();
  $('[name=signupYear]', group).append(opt('', t('year')), ...Array.from({ length: thisYear - 2007 }, (_, i) => opt(String(thisYear - i), String(thisYear - i))));
}
const cardGroup = $('[data-profile=card]'), selfGroup = $('[data-profile=self]');
fillSelects(cardGroup, true); fillSelects(selfGroup, false);

function setProfile(group, p) {
  for (const [k, v] of Object.entries({ country: p.country, age: p.age, zodiac: p.zodiac, moment: p.moment })) if (v != null) $(`[name=${k}]`, group).value = v;
  if (p.signup) { const [y, m] = p.signup.split('-'); $('[name=signupYear]', group).value = y; $('[name=signupMonth]', group).value = m; }
}
function getProfile(group) {
  const v = (n) => $(`[name=${n}]`, group).value;
  const y = v('signupYear'), m = v('signupMonth');
  return { country: v('country'), age: v('age') ? +v('age') : null, zodiac: v('zodiac'), moment: v('moment') || null, signup: y && m ? `${y}-${m}` : null };
}

// ---------- OCR ----------
let tesseractReady;
function loadTesseract() {
  return tesseractReady ??= new Promise((ok, ko) => {
    if (window.Tesseract) return ok(window.Tesseract);
    const s = Object.assign(document.createElement('script'), { src: TESSERACT_URL, onload: () => ok(window.Tesseract), onerror: () => ko(new Error('OCR unavailable')) });
    document.head.append(s);
  });
}
async function ocr(file, onProgress) {
  if (window.__ocrOverride) return window.__ocrOverride(file);   // usato dai test
  const T = await loadTesseract();
  const { data } = await T.recognize(file, lang === 'en' ? 'eng' : `${OCR_LANG[lang]}+eng`, { logger: (m) => m.status === 'recognizing text' && onProgress(m.progress) });
  return data.text;
}

for (const drop of document.querySelectorAll('.drop')) {
  const input = $('input', drop), status = $('.status', drop);
  const handle = async (file) => {
    if (!file) return;
    const img = Object.assign(document.createElement('img'), { src: URL.createObjectURL(file), alt: '' });
    drop.querySelector('.ph, img').replaceWith(img);
    status.className = 'status'; status.textContent = t('reading');
    try {
      const text = await ocr(file, (p) => { status.textContent = `${t('reading')} ${Math.round(p * 100)}%`; });
      if (drop.dataset.kind === 'bond') {
        const b = P.parseBondCard(text);
        for (const k of ['artistA', 'artistB', 'genre', 'count']) if (b[k]) $(`[name=${k}]`).value = b[k];
        const missing = ['artistA', 'artistB', 'genre', 'count'].filter((k) => !b[k]).length;
        status.className = missing ? 'status err' : 'status ok';
        status.textContent = missing ? t('readPartial') : t('readOk');
      } else {
        const s = P.parseSoulmateCard(text);
        setProfile(cardGroup, s);
        const missing = ['country', 'age', 'zodiac', 'moment', 'signup'].filter((k) => !s[k]).length;
        status.className = missing ? 'status err' : 'status ok';
        status.textContent = missing ? t('readPartial') : s.city ? t('readOkCity', { city: s.city }) : t('readOk');
      }
    } catch (e) {
      status.className = 'status err'; status.textContent = t('readFail');
      console.error(e);
    }
  };
  input.addEventListener('change', () => handle(input.files[0]));
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); handle(e.dataTransfer.files[0]); });
}

// ---------- Invio e risultato ----------
const showError = (msg) => { const el = $('#form-error'); el.textContent = msg; el.hidden = !msg; };

$('#submit').addEventListener('click', async () => {
  showError('');
  const val = (n) => $(`#form-view [name=${n}]`).value.trim();
  const bond = { artistA: val('artistA'), artistB: val('artistB'), genre: val('genre'), count: +val('count') };
  const card = getProfile(cardGroup), self = getProfile(selfGroup);
  const problems = [];
  if (!bond.artistA || !bond.artistB || !bond.genre || !bond.count) problems.push(t('missBond'));
  if (!card.country || !card.age || !card.zodiac || !card.moment || !card.signup) problems.push(t('missSoul'));
  if (!self.country || !self.age || !self.zodiac) problems.push(t('missSelf'));
  if (val('nickname').length < 1 || val('contact').length < 3) problems.push(t('missContact'));
  if (!$('[name=consent]').checked) problems.push(t('missConsent'));
  if (problems.length) return showError(t('missing', { list: problems.join('; ') }));

  const btn = $('#submit'); btn.disabled = true; btn.textContent = t('searching');
  try {
    const payload = {
      bond_key: await P.sha256hex(P.bondKeyMaterial(bond)),
      self_country: self.country, self_age: self.age, self_zodiac: self.zodiac, self_moment: self.moment, self_signup: self.signup,
      card_country: card.country, card_age: card.age, card_zodiac: card.zodiac, card_moment: card.moment, card_signup: card.signup,
      nickname: val('nickname'), contact: val('contact'),
    };
    const { id, token } = await api.submit(payload);
    localStorage.setItem(STORE_KEY, JSON.stringify({ id, token }));
    await showResult(id, token);
  } catch (e) {
    showError(errText(e.message));
  } finally {
    btn.disabled = false; btn.textContent = t('submit');
  }
});

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
async function showResult(id, token) {
  $('#form-view').hidden = true; $('#result-view').hidden = false;
  const link = new URL(location.href); link.search = `?lang=${lang}`; link.hash = `id=${id}&t=${token}`;
  $('#mylink').value = link.href;
  const box = $('#result'); box.innerHTML = `<p class="hint">${esc(t('checking'))}</p>`;
  try {
    const { matches, near_misses } = await api.check(id, token);
    if (matches.length) {
      box.innerHTML = `<span class="step">${esc(t('found'))}</span><h2>${esc(matches.length > 1 ? t('foundMany') : t('foundOne'))}</h2>`
        + matches.map((m) => `<div class="match"><b>${esc(m.nickname)}</b><br>${esc(m.contact)}</div>`).join('');
    } else {
      box.innerHTML = `<span class="step">${esc(t('waiting'))}</span><h2>${esc(t('waitingH'))}</h2>
        <p>${esc(t('waitingP'))}</p><p class="hint">${esc(t('share'))}</p>`
        + (near_misses ? `<p class="hint">${esc(near_misses === 1 ? t('nearOne') : t('nearMany', { n: near_misses }))}</p>` : '');
    }
  } catch (e) {
    box.innerHTML = `<p class="error">${esc(errText(e.message))}</p>`;
  }
}

$('#copy').addEventListener('click', async () => { await navigator.clipboard?.writeText($('#mylink').value); $('#copy').textContent = t('copied'); });
$('#recheck').addEventListener('click', () => { const s = JSON.parse(localStorage.getItem(STORE_KEY)); showResult(s.id, s.token); });
$('#delete').addEventListener('click', async () => {
  if (!confirm(t('confirmDelete'))) return;
  const s = JSON.parse(localStorage.getItem(STORE_KEY));
  await api.remove(s.id, s.token);
  localStorage.removeItem(STORE_KEY); history.replaceState(null, '', location.pathname + location.search);
  $('#result-view').hidden = true; $('#form-view').hidden = false;
});

// Riapertura: dal link personale (#id=..&t=..) o dal browser
{
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('id') && h.get('t')) localStorage.setItem(STORE_KEY, JSON.stringify({ id: h.get('id'), token: h.get('t') }));
  const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
  if (saved) showResult(saved.id, saved.token);
}
