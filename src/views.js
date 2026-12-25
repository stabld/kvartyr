// Šablony obrazovek. Vše, co napsali lidé, musí projít esc().
import { AREAS, HABITS, NEAR, NO_SCHOOL, QUESTIONS, REASONS, SCHOOLS, fit, socialLink } from './constants.js';
import { face, room } from './drawings.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const kc = (n) => `${Number(n || 0).toLocaleString('cs-CZ')} Kč`;
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const date = (s) => {
  if (!s || s <= today()) return 'ihned';
  const [y, m, d] = s.split('-');
  return `od ${+d}. ${+m}. ${y}`;
};

const photoUrl = (path) => `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/fotky/${path}`;
const img = (path, alt) => `<img src="${esc(photoUrl(path))}" alt="${esc(alt)}" loading="lazy" decoding="async">`;

export const isFlat = (x) => x.kind === 'byty';
export const total = (x) => x.rent + x.fees;
export const link = (x) => (isFlat(x) ? '#byt-' : '#clovek-') + x.id;
const matesText = (n) => (n === 0 ? 'bez dalších lidí' : n < 5 ? `${n} spolubydlící` : `${n} spolubydlících`);

const options = (list, value, any) =>
  [...(any ? [['', any]] : []), ...list.map((o) => (Array.isArray(o) ? o : [String(o), String(o)]))]
    .map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(value ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('');
const range = (from, to, step, format) =>
  Array.from({ length: (to - from) / step + 1 }, (_, i) => [String(from + i * step), format(from + i * step)]);
// Hodnota mimo nabídku (starší inzerát) nesmí při úpravě tiše změnit cenu.
const withValue = (list, value, format) =>
  value === '' || value == null || list.some(([k]) => k === String(value)) ? list : [[String(value), format(value)], ...list];

const top = (title, text = '') =>
  `<section class="top"><div class="w"><h1 tabindex="-1">${esc(title)}</h1>${text ? `<p>${text}</p>` : ''}</div></section>`;
const body = (html) => `<div class="w body">${html}</div>`;

export const message = (title, text, action = '') =>
  body(`<div class="empty"><h1 tabindex="-1">${esc(title)}</h1><p>${esc(text)}</p>${action}</div>`);
export const loading = () => body('<p class="muted" role="status">Načítám…</p>');

const fitLabel = (x, S) => `Shoda ${fit(S.profile.hab, x.hab)} %`;
const heart = (x, S) => `<button class="save" data-save="${x.id}" aria-pressed="${S.saved.includes(x.id)}" aria-label="Uložit: ${esc(x.title || x.name)}"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20S3 14.500 3 8.500A4.700 4.700 0 0 1 12 6a4.700 4.700 0 0 1 9 2.500C21 14.500 12 20 12 20z"/></svg></button>`;

// Do jména u pokoje se dá napsat víc lidí („Marek a Ondra“). Každý dostane tvář, zbytek se dopočítá.
export const people = (x) => {
  const names = x.name.split(/\s*,\s*|\s+a\s+/).filter(Boolean);
  return names.length ? names : [x.name];
};
const group = (x) => {
  const more = Math.max(0, x.mates - people(x).length);
  return x.name + (more === 0 ? '' : more === 1 ? ' a 1 další' : more < 5 ? ` a ${more} další` : ` a ${more} dalších`);
};
const faces = (x) => `<div class="faces">${people(x).slice(0, 3).map((n) => face(n + x.id)).join('')}</div>`;

// Věk a škola patří tomu, kdo inzerát dal, tedy prvnímu jménu.
const bio = (x) => {
  const parts = [isFlat(x) && x.age && `${x.age} let`, x.school !== NO_SCHOOL && x.school].filter(Boolean).join(', ');
  return parts && `<span class="bio">${esc(isFlat(x) && people(x).length > 1 ? `${people(x)[0]}: ${parts}` : parts)}</span>`;
};

export const card = (x, S) => {
  const mine = x.owner_id === S.user?.id;
  const label = `<span class="fit">${mine ? 'Tvůj inzerát' : fitLabel(x, S)}</span>${x.sample ? ' <span class="tag">Ukázka</span>' : ''}`;
  const save = mine ? '' : heart(x, S);
  return isFlat(x)
    ? `<article class="card"><div class="who">${faces(x)}<div><h3><a href="${link(x)}">${esc(group(x))}</a></h3>${bio(x)}${label}</div><b class="cost">${kc(total(x))}</b></div><div class="pic">${x.photos?.length ? img(x.photos[0], `Fotka: ${x.title}`) : room(x)}${save}</div><p class="name">${esc(x.title)}</p><p class="muted small">${esc(x.area)} · ${x.m2} m² · ${date(x.available_from)}</p></article>`
    : `<article class="card person">${save}<div class="who">${face(x.id)}<div><h3><a href="${link(x)}">${esc(x.name)}, ${x.age}</a></h3><p class="muted small">${esc(x.school)}</p></div></div>${x.description ? `<p>${esc(x.description)}</p>` : ''}<p class="muted">${esc(x.area)} · do ${kc(x.rent)} · ${date(x.available_from)}</p><p>${label}</p></article>`;
};

export const filterText = (kind, f) => [
  f.area || 'Celé Brno', f.near && (kind === 'byty' ? `u ${f.near}` : f.near),
  f.max && `${kind === 'byty' ? 'do' : 'od'} ${kc(f.max)}`,
].filter(Boolean).join(', ');

export const list = (kind, f, open) => {
  const flat = kind === 'byty';
  return `<section class="top"><div class="w"><h1 tabindex="-1">${flat ? 'S kým chceš bydlet?' : 'Lidé, kteří hledají pokoj'}</h1><p>${flat ? 'Volné pokoje v Brně podle toho, jak si budete rozumět.' : 'Máš volný pokoj? Napiš jim, nebo přidej inzerát.'}</p>
<button id="fold" type="button" data-fold aria-expanded="${Boolean(open)}" aria-controls="flt"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16.500 16.500 4.500 4.500"/></svg><span id="fold-text">${filterText(kind, f)}</span></button>
<form class="filters${open ? ' open' : ''}" id="flt" data-k="${kind}"><label>Čtvrť<select id="q-area" name="area">${options(AREAS, f.area, 'Celé Brno')}</select></label>
<label>${flat ? 'Blízko školy' : 'Škola'}<select id="q-near" name="near">${options(SCHOOLS, f.near, 'Všechny')}</select></label>
<label>${flat ? 'Nejvýš měsíčně' : 'Rozpočet aspoň'}<select id="q-max" name="max">${options(range(5000, 15000, 1000, kc), f.max, 'Nerozhoduje')}</select></label>
<label>${flat ? 'Volné nejpozději' : 'Nastěhování do'}<input id="q-by" name="by" type="date" value="${esc(f.by)}"></label>
<label>Řadit podle<select id="q-sort" name="sort">${options([['fit', 'Shody'], ['price', flat ? 'Ceny' : 'Rozpočtu'], ['date', 'Data nastěhování']], f.sort)}</select></label></form></div></section><div class="w body" id="list"></div>`;
};

const modes = (S, saved) => `<div class="seg modes" role="group" aria-label="Zobrazení">${[['karty', 'Swipovat'], ['seznam', 'Seznam'], ['ulozene', `Uložené${saved ? ` ${saved}` : ''}`]].map(([k, t]) => `<button type="button" data-view="${k}" aria-pressed="${S.view === k}">${t}</button>`).join('')}</div>`;
export const savedList = (kind, rows, S) => modes(S, rows.length) + (rows.length
  ? `<div class="grid">${rows.map((x) => card(x, S)).join('')}</div>`
  : `<div class="empty"><h2>Zatím nemáš nic uložené</h2><p>Ulož si, co se ti líbí, a najdeš to tady.</p><button class="main" data-view="karty">Začít swipovat</button></div>`);

// Karta na swipování. Další v pořadí je vidět pod ní.
const swipeCard = (x, S, front) => {
  const flat = isFlat(x);
  const near = NEAR[x.area] ?? [];
  const facts = flat
    ? [x.area, `${x.m2} m²`, date(x.available_from), matesText(x.mates)]
    : [`chce ${x.area}`, date(x.available_from)];
  const more = flat ? [x.dep ? `kauce ${kc(x.dep)}` : 'bez kauce', near.length && `blízko ${near.join(', ')}`].filter(Boolean) : [];
  const habit = (h, i) => {
    const gap = Math.abs(x.hab[i] - S.profile.hab[i]);
    const [cls, mark, text] = [['same', '✓', 'shoda'], ['near', '≈', 'skoro'], ['far', '✕', 'rozdíl']][gap];
    return `<li class="${cls}"><i aria-hidden="true">${mark}</i><b>${h[0]}</b><span>${h[2][x.hab[i]]}</span><em class="sr">${text}</em></li>`;
  };
  return `<article class="swipe${front ? ' front' : ''}" data-id="${x.id}"${front ? '' : ' aria-hidden="true" inert'}>
<div class="shot">${!flat ? face(x.id) : x.photos?.length ? img(x.photos[0], `Fotka: ${x.title}`) : room(x)}<span class="stamp yes" aria-hidden="true">Uložit</span><span class="stamp nope" aria-hidden="true">Přeskočit</span>${x.sample ? '<span class="tag">Ukázka</span>' : ''}</div>
<div class="info"><div class="who">${flat ? faces(x) : ''}<div><h2><a href="${link(x)}" draggable="false">${esc(flat ? group(x) : `${x.name}, ${x.age}`)}</a></h2>${bio(x)}<span class="fit">${fitLabel(x, S)}</span></div><b class="cost">${flat ? kc(total(x)) : `do ${kc(x.rent)}`}<small>${flat ? 's energiemi' : 'měsíčně'}</small></b></div>
${flat ? `<p class="name">${esc(x.title)}</p>` : ''}<p class="muted small">${esc(facts.join(' · '))}${more.length ? `<span class="wide"> · ${esc(more.join(' · '))}</span>` : ''}</p>
${x.description ? `<p class="about">${esc(x.description)}</p>` : ''}<ul class="fits" aria-label="Návyky ve srovnání s tvými">${HABITS.map(habit).join('')}</ul></div></article>`;
};
export const deck = (kind, rows, S, { saved, skipped, any }) => modes(S, saved) + (rows.length
  ? `<div class="swiper"><div class="deck" aria-live="polite">${rows.slice(0, 2).map((x, i) => swipeCard(x, S, i === 0)).reverse().join('')}</div>
<div class="moves"><button type="button" data-skip aria-label="Přeskočit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><button type="button" data-back aria-label="Vrátit poslední"${S.last ? '' : ' disabled'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button><button type="button" class="main" data-like aria-label="Uložit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20S3 14.500 3 8.500A4.700 4.700 0 0 1 12 6a4.700 4.700 0 0 1 9 2.500C21 14.500 12 20 12 20z"/></svg></button></div></div>
<p class="note mid">Doprava uložíš, doleva přeskočíš. Klepnutím otevřeš celý inzerát.</p>`
  : `<div class="empty"><h2>${any ? 'To je všechno' : 'Tady nic není'}</h2><p>${saved ? `Uložené máš ${saved}. Vyber si a ozvi se.` : skipped ? 'Nic se ti nelíbilo? Můžeš je projít ještě jednou.' : any ? 'Všechno odpovídající už znáš.' : 'Zkus jiné filtry, nebo přidej inzerát.'}</p><div class="acts mid">${saved ? '<button class="main" data-view="ulozene">Ukázat uložené</button>' : ''}${skipped ? '<button data-again-deck>Projít přeskočené</button>' : ''}${S.last ? '<button data-back>Vrátit poslední</button>' : ''}<button data-reset="${kind}">Zrušit filtry</button></div></div>`);

// Úvod: kdo jsi, pět návyků, ukázka gesta.
export const intro = (step, S) => {
  const steps = HABITS.length + 2;
  const bar = `<div class="bar" role="progressbar" aria-label="Postup úvodem" aria-valuemin="1" aria-valuemax="${steps}" aria-valuenow="${step + 1}"><i style="width:${Math.round(((step + 1) / steps) * 100)}%"></i></div>`;
  const back = '<button type="button" data-intro="back">Zpět</button>';
  if (step === 0) {
    return body(`<div class="intro">${bar}<h1 tabindex="-1">Najdi lidi, se kterými se ti bude dobře bydlet</h1>
<ol class="how"><li><b>Řekni, jak žiješ.</b> Pět rychlých otázek, stačí klepat.</li><li><b>Swipuj.</b> U každé nabídky vidíš, na kolik procent si sednete.</li><li><b>Ozvi se.</b> Napíšeš přímo na Instagram nebo Facebook.</li></ol>
<div class="picks"><button class="main" data-intro="byty">Hledám pokoj</button><button class="main" data-intro="lide">Sháním spolubydlícího</button></div><button class="quiet" data-intro="end">Přeskočit úvod</button></div>`);
  }
  if (step <= HABITS.length) {
    const i = step - 1;
    return body(`<div class="intro">${bar}<h1 tabindex="-1">${QUESTIONS[i]}</h1><div class="picks">${HABITS[i][2].map((t, j) => `<button data-answer="${j}" aria-pressed="${S.profile.hab[i] === j}">${t}</button>`).join('')}</div>${back}</div>`);
  }
  return body(`<div class="intro">${bar}<h1 tabindex="-1">Hotovo, teď swipuj</h1>
<div class="demo" aria-hidden="true"><div class="hand">${room({ id: 'r1' })}</div></div>
<ul class="how plain"><li><b>Doprava</b> si nabídku uložíš.</li><li><b>Doleva</b> ji přeskočíš.</li><li><b>Klepnutím</b> otevřeš detail a napíšeš.</li></ul>
<div class="picks"><button class="main" data-intro="start">Začít</button></div>${back}</div>`);
};

export const results = (kind, rows, any, S, saved) =>
  modes(S, saved) +
  `<div class="count"><span>Nalezeno: ${rows.length}</span><span>Shoda podle <a href="#profil">tvých návyků</a></span></div>` +
  (rows.length ? `<div class="grid">${rows.map((x) => card(x, S)).join('')}</div>`
    : any ? `<div class="empty"><h2>Tady nic neodpovídá filtrům</h2><p>Zkus jinou čtvrť nebo uprav částku.</p><button data-reset="${kind}">Zrušit filtry</button></div>`
      : `<div class="empty"><h2>${kind === 'byty' ? 'Zatím tu není žádný pokoj' : 'Zatím tu nikdo nehledá bydlení'}</h2><p>Přidej první inzerát, zabere to minutu.</p><a class="btn main" href="#pridat">Přidat inzerát</a></div>`);

const NETS = [['instagram', 'Napsat na Instagramu'], ['facebook', 'Napsat na Facebooku']];
const contactButtons = (x, S, contact) => {
  if (!S.user && !x.sample) return '<button class="main" data-login>Přihlásit a zobrazit kontakt</button>';
  const nets = NETS.filter(([k]) => contact[k]);
  return nets.map(([k, t], i) => `<a class="btn${i ? '' : ' main'}" ${x.sample ? `href="#ukazka-${x.id}"` : `href="${esc(socialLink(k, contact[k]))}" target="_blank" rel="noopener noreferrer"`}>${t}</a>`).join('')
    || '<p class="note">Kontakt se nepodařilo najít. Zkus to později.</p>';
};
const contactFields = (c, prefix) => `<div class="row"><label>Instagram<input id="${prefix}-instagram" name="instagram" value="${esc(c.instagram)}" maxlength="200" placeholder="jméno účtu nebo odkaz" autocapitalize="none" autocomplete="off" spellcheck="false"></label>
<label>Facebook<input id="${prefix}-facebook" name="facebook" value="${esc(c.facebook)}" maxlength="300" placeholder="odkaz na profil" autocapitalize="none" autocomplete="off" spellcheck="false"></label></div>
<p class="note">Stačí jedna síť. Uvidí ji jen přihlášení, a jen dokud máš platný inzerát.</p>`;

export const detail = (x, S, contact) => {
  const flat = isFlat(x);
  const mine = x.owner_id === S.user?.id;
  const write = contactButtons(x, S, contact);
  return body(`<a class="back" href="#${x.kind}">Zpět na ${flat ? 'pokoje' : 'lidi'}</a>${x.sample ? '<p class="note" style="margin:8px 0 16px"><span class="tag">Ukázka</span> Tenhle inzerát je vymyšlený.</p>' : ''}<div class="two"><div class="stack2">
<div class="who">${flat ? faces(x) : face(x.id)}<div><h1 tabindex="-1">${esc(flat ? x.title : `${x.name}, ${x.age}`)}</h1><p class="muted">${flat ? `${esc(group(x))} · ${esc(x.area)}</p>${bio(x)}<p>` : `${esc(x.school)} · chce bydlet: ${esc(x.area)}`}</p></div></div>
${!flat ? '' : x.photos?.length
    ? `<div class="gallery" role="group" aria-label="Fotky" tabindex="0">${x.photos.map((p, i) => `<a href="${esc(photoUrl(p))}" target="_blank" rel="noopener">${img(p, `Fotka ${i + 1} z ${x.photos.length}`)}</a>`).join('')}</div>`
    : `<div class="hero">${room(x)}</div>`}
${x.description ? `<p style="max-width:65ch;white-space:pre-wrap;overflow-wrap:anywhere">${esc(x.description)}</p>` : ''}
${mine ? '' : `<div class="reach mob">${write}</div>`}
<section><h2>${mine ? 'Návyky v inzerátu' : `Shoda soužití ${fit(S.profile.hab, x.hab)} %`}</h2><div class="hab">${mine ? '' : `<div class="muted"><span></span><span>${flat ? 'Byt' : esc(x.name)}</span><span>Ty</span></div>`}
${HABITS.map((h, i) => `<div><span class="muted">${h[0]}</span><span>${h[2][x.hab[i]]}</span>${mine ? '' : `<span class="${Math.abs(x.hab[i] - S.profile.hab[i]) > 1 ? 'no' : ''}">${h[2][S.profile.hab[i]]}</span>`}</div>`).join('')}</div>
${mine ? '' : '<p class="note" style="margin-top:10px">Červeně jsou věci, o kterých si promluv předem.</p>'}</section></div>
<aside class="panel"><p class="price">${flat ? kc(total(x)) : `Do ${kc(x.rent)}`} <small>měsíčně</small></p><dl>
${flat ? `<div><dt>Nájem</dt><dd>${kc(x.rent)}</dd></div><div><dt>Energie a služby</dt><dd>${kc(x.fees)}</dd></div><div><dt>Vratná kauce</dt><dd>${kc(x.dep)}</dd></div><div><dt>Pokoj</dt><dd>${x.m2} m²</dd></div><div><dt>V bytě</dt><dd>${matesText(x.mates)}</dd></div><div><dt>Nabízí</dt><dd>${esc(x.name)}</dd></div>` : ''}
<div><dt>Nastěhování</dt><dd>${date(x.available_from)}</dd></div>${x.created_at ? `<div><dt>Přidáno</dt><dd>${new Date(x.created_at).toLocaleDateString('cs-CZ')}</dd></div>` : ''}</dl>
${mine ? `<div class="acts"><button class="main" data-edit="${x.id}">Upravit</button><button data-share="${x.id}">Sdílet</button><button data-del="${x.id}">Smazat</button></div><p class="note">Inzerát je vidět do ${new Date(x.expires_at).toLocaleDateString('cs-CZ')}. Uložením úprav ho prodloužíš o 60 dní.</p>`
    : `<div class="reach desk">${write}</div><button data-save="${x.id}" data-text aria-pressed="${S.saved.includes(x.id)}">${S.saved.includes(x.id) ? 'Uloženo' : 'Uložit na později'}</button>${x.sample ? '' : `<button data-share="${x.id}">Sdílet inzerát</button>`}
${flat ? '<p class="small">Neposílej kauci, dokud byt neuvidíš a nemáš podepsanou smlouvu.</p>' : ''}
${x.sample ? '' : `<details><summary>Nahlásit inzerát</summary><div class="acts" style="margin-top:10px">${REASONS.map(([k, t]) => `<button data-report="${x.id}" data-reason="${k}">${t}</button>`).join('')}</div></details>`}`}</aside></div>`);
};

const segment = (name, list, value, cls = '') =>
  `<div class="seg ${cls}">${list.map(([k, t]) => `<label><input type="radio" id="${name}-${k}" name="${name}" value="${k}"${String(k) === String(value) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
const habits = (value, prefix) =>
  HABITS.map((h, i) => `<fieldset><legend>${h[0]}</legend>${segment(prefix + i, h[2].map((t, j) => [j, t]), value[i])}</fieldset>`).join('');

export const photos = (list, busy) => `<legend>Fotky pokoje (aspoň jedna)</legend>${list.length ? `<div class="shots">${list.map((p, i) => `<div>${img(p, `Fotka ${i + 1}`)}<div class="acts">${i ? `<button type="button" data-cover="${esc(p)}">Dát první</button>` : '<span class="small">Hlavní</span>'}<button type="button" data-unphoto="${esc(p)}" aria-label="Odebrat fotku ${i + 1}">Odebrat</button></div></div>`).join('')}</div>` : ''}
${busy ? '<p class="muted" role="status">Nahrávám…</p>' : list.length < 5 ? `<label class="btn pick">${list.length ? 'Přidat další' : 'Vybrat fotky'}<input id="photo-input" type="file" accept="image/jpeg,image/png,image/webp" multiple></label>` : ''}
<p class="note">Nejvýš pět. Vidí je každý, tak na nich ať nejsou lidé ani osobní věci.</p>`;

const REASON = Object.fromEntries(REASONS);
export const admin = (reports, listings) => {
  const rows = listings.map((x) => [x, reports.filter((r) => r.listing_id === x.id)]).filter(([, r]) => r.length).sort((a, b) => b[1].length - a[1].length);
  return top('Nahlášené inzeráty', 'Po třech nahlášeních se inzerát sám skryje, dokud ho neposoudíš.') + body(rows.length
    ? `<div class="grid">${rows.map(([x, r]) => `<article class="report"><h2><a href="${link(x)}">${esc(x.title || x.name)}</a></h2><p class="muted">${esc(x.name)} · ${esc(x.area)}</p>${x.description ? `<p>${esc(x.description)}</p>` : ''}<p><b>Nahlášeno ${r.length}×</b>${r.length >= 3 ? ' <span class="tag">Skrytý</span>' : ''}<br>${[...new Set(r.map((y) => REASON[y.reason]))].join(', ')}</p><div class="acts"><button data-keep="${x.id}">Nechat</button><button data-ban="${x.id}">Smazat inzerát</button></div></article>`).join('')}</div>`
    : '<div class="empty"><h2>Nic tu nečeká</h2><p>Až někdo inzerát nahlásí, ukáže se tady.</p></div>');
};

export const listingForm = (d) => {
  const flat = d.kind === 'byty';
  const select = (k, label, list, format = String) => `<label>${label}<select id="f-${k}" name="${k}">${options(withValue(list, d[k], format), d[k])}</select></label>`;
  const pick = (k, label, list) => `<label>${label}<select id="f-${k}" name="${k}" required>${options(d[k] ? withValue(list, d[k], String) : list, d[k], 'Vyber')}</select></label>`;
  const input = (k, label, attrs = '') => `<label>${label}<input id="f-${k}" name="${k}" value="${esc(d[k])}" ${attrs}></label>`;
  const m2 = (n) => `${n} m²`;
  return top(d.id ? 'Upravit inzerát' : 'Přidat inzerát') + body(`<form class="f" id="add">
${d.id ? '' : `<fieldset><legend>Co potřebuješ?</legend>${segment('kind', [['byty', 'Mám volný pokoj'], ['lide', 'Hledám bydlení']], d.kind, 's2')}</fieldset>`}
${flat ? input('name', 'Kdo v bytě bydlí, třeba Marek a Ondra', 'required maxlength="40" autocomplete="off"')
    : input('name', 'Jméno', 'required maxlength="40" autocomplete="given-name"')}
<div class="row">${pick('age', 'Tvůj věk', range(18, 60, 1, String))}${pick('school', 'Tvoje škola', [...SCHOOLS, NO_SCHOOL].map((s) => [s, s]))}</div>
<div class="row">${select('area', 'Čtvrť', AREAS.map((a) => [a, a]))}${select('rent', flat ? 'Nájem měsíčně' : 'Rozpočet měsíčně', range(3000, 20000, 500, kc), kc)}</div>
${flat ? `<div class="row">${select('fees', 'Energie a služby', range(0, 5000, 250, kc), kc)}${select('dep', 'Vratná kauce', range(0, 40000, 1000, kc), kc)}</div>
<div class="row">${select('m2', 'Velikost pokoje', range(6, 40, 1, m2), m2)}${select('mates', 'Kolik lidí už v bytě bydlí', range(0, 8, 1, String))}</div>` : ''}
${input('available_from', 'Nastěhování od', 'type="date" required')}
<h2>${flat ? 'Jak to u vás chodí' : 'Jak bydlíš'}</h2>${habits(d.hab, 'fh')}
${flat ? `<fieldset id="photos">${photos(d.photos ?? [])}</fieldset>${input('title', 'Název inzerátu (nepovinný)', 'maxlength="70"')}` : ''}
<label>Popis (nepovinný)<textarea id="f-description" name="description" maxlength="800">${esc(d.description)}</textarea></label>
<h2>Kde tě zastihnou</h2>${contactFields(d, 'f')}
<p class="note">Přesnou adresu ani telefon do inzerátu nepiš, pošli je až soukromě.</p>
<div class="acts"><button class="main">${d.id ? 'Uložit změny' : 'Zveřejnit'}</button><button type="button" data-clear>Zahodit</button></div></form>`);
};

export const profile = (S) => {
  const mine = S.user ? S.listings.filter((x) => x.owner_id === S.user.id) : [];
  return top('Tvůj profil', 'Podle návyků se počítá shoda u každé nabídky. Změny se ukládají hned.') + body(`<form class="f" id="prof">
<div class="row"><label>Jméno<input id="p-name" name="name" maxlength="40" autocomplete="given-name" value="${esc(S.profile.name)}"></label>
<label>Škola<select id="p-school" name="school">${options([...SCHOOLS, NO_SCHOOL], S.profile.school, 'Vyber')}</select></label></div>${habits(S.profile.hab, 'ph')}${S.user ? `<h2>Kde tě zastihnou</h2>${contactFields(S.contact, 'p')}` : ''}</form>
${mine.length ? `<h2 style="margin:36px 0 16px">Tvoje inzeráty</h2><div class="grid">${mine.map((x) => card(x, S)).join('')}</div>` : ''}
<h2 style="margin:36px 0 16px">Účet</h2>
${S.user ? `<p style="margin-bottom:12px">Přihlášení: ${esc(S.user.email)}</p><div class="acts">${S.admin ? '<a class="btn" href="#sprava">Nahlášené inzeráty</a>' : ''}<button data-signout>Odhlásit</button><button data-delete-account>Smazat účet</button></div>
<details><summary>Nastavit nové heslo</summary><form class="f" id="pass" style="max-width:420px;margin-top:10px"><label>Nové heslo (aspoň 8 znaků)<input id="n-password" name="password" type="password" required minlength="8" autocomplete="new-password"></label><button>Uložit heslo</button></form></details>`
    : '<div class="acts"><a class="btn main" href="#prihlaseni">Přihlásit nebo registrovat</a></div><p class="note" style="margin-top:10px">Bez přihlášení se návyky ukládají jen v tomto prohlížeči.</p>'}`);
};

export const confirmDelete = () =>
  body(`<div class="prose"><h1 tabindex="-1">Smazat účet?</h1><p>Smažou se tvoje inzeráty, fotky, kontakt i uložené nabídky. Vrátit to nejde.</p><div class="acts"><button data-delete-account-yes>Ano, smazat vše</button><a class="btn main" href="#profil">Nechat účet</a></div></div>`);

export const login = (sent, signup) => sent
  ? message('Podívej se do e-mailu', `Na ${sent} jsme poslali odkaz. Klepnutím na něj se přihlásíš. Když nedorazí, zkontroluj spam.`, '<button data-again>Zpět na přihlášení</button>')
  : top(signup ? 'Nový účet' : 'Přihlášení', signup ? 'Stačí e-mail a heslo.' : '') + body(`<form class="f" id="login" style="max-width:420px"><label>E-mail<input id="l-email" name="email" type="email" required autocomplete="email" inputmode="email"></label>
<label>Heslo${signup ? ' (aspoň 8 znaků)' : ''}<input id="l-password" name="password" type="password" required ${signup ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"'}></label>
<button class="main">${signup ? 'Založit účet' : 'Přihlásit'}</button>
${signup ? '<p class="note">Založením účtu souhlasíš s <a href="#soukromi">pravidly</a> a potvrzuješ, že je ti aspoň 18 let.</p>' : ''}
<div class="acts"><button type="button" data-mode>${signup ? 'Už mám účet' : 'Založit nový účet'}</button>${signup ? '' : '<button type="button" data-link>Přihlásit odkazem z e-mailu</button>'}</div></form>`);

export const rules = () => body(`<div class="prose"><h1 tabindex="-1">Soukromí a pravidla</h1>
<h2>Co je vidět ostatním</h2><p>Inzeráty na pokoje vidí každý. Inzeráty lidí, kteří hledají bydlení, vidí jen přihlášení. Tvůj e-mail ostatním neukazujeme. Instagram a Facebook vidí jen přihlášení, a jen dokud máš platný inzerát.</p>
<h2>Co ukládáme</h2><p>E-mail, profil, návyky, odkazy na sociální sítě, inzeráty, fotky, uložené nabídky a nahlášení. Inzerát zmizí z nabídky po 60 dnech. Účet i s daty smažeš v profilu.</p>
<h2>Kdo aplikaci provozuje</h2><p>Provozuje ji David. S dotazem, žádostí o svoje údaje nebo jejich smazání napiš na <a href="mailto:stabld@seznam.cz">stabld@seznam.cz</a>. Data jsou uložená u služby Supabase v Německu a web běží u služby Netlify.</p>
<p>Údaje používáme jen k tomu, aby se lidé v aplikaci našli. Nikomu je neprodáváme a nepoužíváme sledovací cookies.</p>
<h2>Pravidla</h2><p>Aplikace je zdarma a bez reklam. Je pro lidi od 18 let. Uživatele neověřujeme, proto nikdy neposílej peníze, dokud byt neuvidíš a nemáš smlouvu. Podvody a nevhodné inzeráty nahlas přímo u inzerátu. Po třech nahlášeních se inzerát skryje, dokud ho neposoudíme.</p></div>`);
