// Šablony obrazovek. Vše, co napsali lidé, musí projít esc().
import { ALL_SCHOOLS, CITIES, HABITS, NO_SCHOOL, QUESTIONS, REASONS, SCHOOLS, answered, areas, clashes, fit, gap, near, socialLink } from './constants.js';
import { face, room } from './drawings.js';
import { around, hasPlace } from './geo.js';
import { locale, plural, tr } from './i18n.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const kc = (n) => `${Number(n || 0).toLocaleString(locale())} Kč`;
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const date = (s) => {
  if (!s || s <= today()) return tr('ihned');
  return tr('od {date}', { date: day(`${s}T12:00:00`) });
};
const day = (s) => new Date(s).toLocaleDateString(locale());
const inCity = (city) => (city === 'Brno' ? tr('v Brně') : tr('v Olomouci'));

const photoUrl = (path) => `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/fotky/${path}`;
const img = (path, alt) => `<img src="${esc(photoUrl(path))}" alt="${esc(alt)}" loading="lazy" decoding="async">`;

export const isFlat = (x) => x.kind === 'byty';
export const total = (x) => x.rent + x.fees;
export const link = (x) => (isFlat(x) ? '#byt-' : '#clovek-') + x.id;
const matesText = (n) => (n === 0 ? tr('bez dalších lidí') : plural('mates', n));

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
export const loading = () => body(`<p class="muted" role="status">${tr('Načítám…')}</p>`);

const names = (list) => list.map((h) => tr(h[0]).toLocaleLowerCase(locale())).join(', ');
// Kouření a zvířata jsou stopka, procenta by u nich klamala. Bez odpovědí není co počítat.
const clashText = (x, S) => {
  const bad = clashes(S.profile.hab, x.hab);
  return bad.length ? tr('Nesedí: {list}', { list: names(bad) }) : '';
};
const fitLabel = (x, S) => {
  if (!answered(S.profile.hab)) return '';
  const bad = clashText(x, S);
  return `<span class="fit${bad ? ' no' : ''}">${bad || tr('Shoda {n} %', { n: fit(S.profile.hab, x.hab) })}</span>`;
};
const askHabits = () => `<a href="#uvod">${tr('Odpověz na pět otázek a uvidíš shodu')}</a>`;
const heart = (x, S) => `<button class="save" data-save="${x.id}" aria-pressed="${S.saved.includes(x.id)}" aria-label="${tr('Uložit')}: ${esc(x.title || x.name)}"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20S3 14.500 3 8.500A4.700 4.700 0 0 1 12 6a4.700 4.700 0 0 1 9 2.500C21 14.500 12 20 12 20z"/></svg></button>`;

// Do jména u pokoje se dá napsat víc lidí („Marek a Ondra“). Každý dostane tvář, zbytek se dopočítá.
export const people = (x) => {
  const names = x.name.split(/\s*,\s*|\s+a\s+/).filter(Boolean);
  return names.length ? names : [x.name];
};
const group = (x) => {
  const more = Math.max(0, x.mates - people(x).length);
  return x.name + (more === 0 ? '' : ` ${tr('a')} ${plural('more', more)}`);
};
const faces = (x) => `<div class="faces">${people(x).slice(0, 3).map((n) => face(n + x.id)).join('')}</div>`;

// Věk a škola patří tomu, kdo inzerát dal, tedy prvnímu jménu.
const bio = (x) => {
  const parts = [isFlat(x) && x.age && plural('age', x.age), x.school !== NO_SCHOOL && x.school].filter(Boolean).join(', ');
  return parts && `<span class="bio">${esc(isFlat(x) && people(x).length > 1 ? `${people(x)[0]}: ${parts}` : parts)}</span>`;
};

const minutes = (p) => tr('asi {n} min pěšky', { n: p.min });
const kindOf = (a) => (a.tram.min <= 15 ? ['tram', tr('Tramvaj')] : ['bus', tr('Autobus')]);
const ride = (x) => {
  const a = around(x);
  if (!a) return '';
  const [k, label] = kindOf(a);
  return `<p class="muted small">${label} ${esc(a[k].name)}, ${minutes(a[k])}</p>`;
};

export const card = (x, S) => {
  const mine = x.owner_id === S.user?.id;
  const label = `${mine ? `<span class="fit">${tr('Tvůj inzerát')}</span>` : fitLabel(x, S)}${x.sample ? ` <span class="tag">${tr('Ukázka')}</span>` : ''}`;
  const save = mine ? '' : heart(x, S);
  return isFlat(x)
    ? `<article class="card"><div class="who">${faces(x)}<div><h3><a href="${link(x)}">${esc(group(x))}</a></h3>${bio(x)}${label}</div><b class="cost">${kc(total(x))}</b></div><div class="pic">${x.photos?.length ? img(x.photos[0], `${tr('Fotka')}: ${x.title}`) : room(x)}${save}</div><p class="name">${esc(x.title)}</p><p class="muted small">${esc(tr(x.area))} · ${x.m2} m² · ${date(x.available_from)}</p>${ride(x)}</article>`
    : `<article class="card person">${save}<div class="who">${face(x.id)}<div><h3><a href="${link(x)}">${esc(x.name)}, ${x.age}</a></h3><p class="muted small">${esc(tr(x.school))}</p></div></div>${x.description ? `<p>${esc(x.description)}</p>` : ''}<p class="muted">${esc(tr(x.area))} · ${tr('do')} ${kc(x.rent)} · ${date(x.available_from)}</p>${label && `<p>${label}</p>`}</article>`;
};

export const filterText = (kind, f, city) => [
  f.area ? tr(f.area) : inWhole(city), f.near && (kind === 'byty' ? tr('u {school}', { school: f.near }) : f.near),
  f.max && `${kind === 'byty' ? tr('do') : tr('od')} ${kc(f.max)}`,
].filter(Boolean).join(', ');
const inWhole = (city) => (city === 'Brno' ? tr('Celé Brno') : tr('Celá Olomouc'));
export const cityPick = (city) => `<div class="seg cities" role="group" aria-label="${tr('Město')}">${CITIES.map((c) => `<button type="button" data-city="${c}" aria-pressed="${c === city}">${tr(c)}</button>`).join('')}</div>`;

export const list = (kind, f, open, city) => {
  const flat = kind === 'byty';
  return `<section class="top"><div class="w"><h1 tabindex="-1">${flat ? tr('S kým chceš bydlet?') : tr('Lidé, kteří hledají pokoj')}</h1><p>${flat ? tr('Volné pokoje {city} podle toho, jak si budete rozumět.', { city: inCity(city) }) : tr('Máš volný pokoj? Napiš jim, nebo přidej inzerát.')}</p>
${cityPick(city)}
<button id="fold" type="button" data-fold aria-expanded="${Boolean(open)}" aria-controls="flt"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16.500 16.500 4.500 4.500"/></svg><span id="fold-text">${filterText(kind, f, city)}</span></button>
<form class="filters${open ? ' open' : ''}" id="flt" data-k="${kind}"><label>${tr('Čtvrť')}<select id="q-area" name="area">${options(areaOptions(city), f.area, inWhole(city))}</select></label>
<label>${flat ? tr('Blízko školy') : tr('Škola')}<select id="q-near" name="near">${options(SCHOOLS[city], f.near, tr('Všechny'))}</select></label>
<label>${flat ? tr('Nejvýš měsíčně') : tr('Rozpočet aspoň')}<select id="q-max" name="max">${options(range(5000, 15000, 1000, kc), f.max, tr('Nerozhoduje'))}</select></label>
<label>${flat ? tr('Volné nejpozději') : tr('Nastěhování do')}<input id="q-by" name="by" type="date" value="${esc(f.by)}"></label>
<label>${tr('Řadit podle')}<select id="q-sort" name="sort">${options([['fit', tr('Shody')], ['price', flat ? tr('Ceny') : tr('Rozpočtu')], ['date', tr('Data nastěhování')]], f.sort)}</select></label></form></div></section><div class="w body" id="list"></div>`;
};
const areaOptions = (city) => areas(city).map((a) => [a, tr(a)]);

const modes = (S, saved, kind) => `<div class="seg modes" role="group" aria-label="${tr('Zobrazení')}">${[['karty', tr('Swipovat')], ['seznam', tr('Seznam')], ...(kind === 'byty' ? [['mapa', tr('Mapa')]] : []), ['ulozene', `${tr('Uložené')}${saved ? ` ${saved}` : ''}`]].map(([k, t]) => `<button type="button" data-view="${k}" aria-pressed="${S.view === k}">${t}</button>`).join('')}</div>`;
export const savedList = (kind, rows, S) => modes(S, rows.length, kind) + (rows.length
  ? `<div class="grid">${rows.map((x) => card(x, S)).join('')}</div>`
  : `<div class="empty"><h2>${tr('Zatím nemáš nic uložené')}</h2><p>${tr('Ulož si, co se ti líbí, a najdeš to tady.')}</p><button class="main" data-view="karty">${tr('Začít swipovat')}</button></div>`);
export const mapList = (rows, missing, S, saved) => modes(S, saved, 'byty') + `<div id="map" class="map tall"></div>
<p class="note mid">${rows.length ? tr('Klepnutím na cenu otevřeš pokoj. Místa jsou přibližná.') : tr('Žádný pokoj s polohou neodpovídá filtrům.')}${missing ? ` ${tr('Bez polohy: {n}.', { n: missing })}` : ''}</p>`;

// Karta na swipování. Další v pořadí je vidět pod ní.
const swipeCard = (x, S, front) => {
  const flat = isFlat(x);
  const schools = near(x.city, x.area);
  const a = around(x);
  const facts = flat
    ? [tr(x.area), `${x.m2} m²`, date(x.available_from), a ? `${kindOf(a)[1]} ${minutes(a[kindOf(a)[0]])}` : matesText(x.mates)]
    : [tr('chce {area}', { area: tr(x.area) }), date(x.available_from)];
  const more = flat ? [a && matesText(x.mates), x.dep ? `${tr('kauce')} ${kc(x.dep)}` : tr('bez kauce'), schools.length && tr('blízko {school}', { school: schools.join(', ') })].filter(Boolean) : [];
  const habit = (h, i) => {
    const [cls, mark, text] = [['same', '✓', tr('shoda')], ['near', '≈', tr('skoro')], ['far', '✕', tr('rozdíl')]][gap(i, x.hab, S.profile.hab)];
    return `<li class="${cls}"><i aria-hidden="true">${mark}</i><b>${tr(h[0])}</b><span>${tr(h[2][x.hab[i]])}</span><em class="sr">${text}</em></li>`;
  };
  return `<article class="swipe${front ? ' front' : ''}" data-id="${x.id}"${front ? '' : ' aria-hidden="true" inert'}>
<div class="shot">${!flat ? face(x.id) : x.photos?.length ? img(x.photos[0], `${tr('Fotka')}: ${x.title}`) : room(x)}<span class="stamp yes" aria-hidden="true">${tr('Uložit')}</span><span class="stamp nope" aria-hidden="true">${tr('Přeskočit')}</span>${x.sample ? `<span class="tag">${tr('Ukázka')}</span>` : ''}</div>
<div class="info"><div class="who">${flat ? faces(x) : ''}<div><h2><a href="${link(x)}" draggable="false">${esc(flat ? group(x) : `${x.name}, ${x.age}`)}</a></h2>${bio(x)}${fitLabel(x, S)}</div><b class="cost">${flat ? kc(total(x)) : `${tr('do')} ${kc(x.rent)}`}<small>${flat ? tr('s energiemi') : tr('měsíčně')}</small></b></div>
${flat ? `<p class="name">${esc(x.title)}</p>` : ''}<p class="muted small">${esc(facts.join(' · '))}${more.length ? `<span class="wide"> · ${esc(more.join(' · '))}</span>` : ''}</p>
${x.description ? `<p class="about">${esc(x.description)}</p>` : ''}${answered(S.profile.hab) ? `<ul class="fits" aria-label="${tr('Návyky ve srovnání s tvými')}">${HABITS.map(habit).join('')}</ul>` : `<p class="ask">${askHabits()}</p>`}</div></article>`;
};
export const deck = (kind, rows, S, { saved, skipped, any }) => modes(S, saved, kind) + (rows.length
  ? `<div class="swiper"><div class="deck" aria-live="polite">${rows.slice(0, 2).map((x, i) => swipeCard(x, S, i === 0)).reverse().join('')}</div>
<div class="moves"><button type="button" data-skip aria-label="${tr('Přeskočit')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><button type="button" data-back aria-label="${tr('Vrátit poslední')}"${S.last ? '' : ' disabled'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button><button type="button" class="main" data-like aria-label="${tr('Uložit')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20S3 14.500 3 8.500A4.700 4.700 0 0 1 12 6a4.700 4.700 0 0 1 9 2.500C21 14.500 12 20 12 20z"/></svg></button></div></div>
<p class="note mid">${tr('Doprava uložíš, doleva přeskočíš. Klepnutím otevřeš celý inzerát.')}</p>`
  : `<div class="empty"><h2>${any ? tr('To je všechno') : tr('Tady nic není')}</h2><p>${saved ? tr('Uložené máš {n}. Vyber si a ozvi se.', { n: saved }) : skipped ? tr('Nic se ti nelíbilo? Můžeš je projít ještě jednou.') : any ? tr('Všechno odpovídající už znáš.') : tr('Zkus jiné filtry, nebo přidej inzerát.')}</p><div class="acts mid">${saved ? `<button class="main" data-view="ulozene">${tr('Ukázat uložené')}</button>` : ''}${skipped ? `<button data-again-deck>${tr('Projít přeskočené')}</button>` : ''}${S.last ? `<button data-back>${tr('Vrátit poslední')}</button>` : ''}<button data-reset="${kind}">${tr('Zrušit filtry')}</button></div></div>`);

// Úvod: kdo jsi, pět návyků, ukázka gesta.
export const intro = (step, S) => {
  const steps = HABITS.length + 2;
  const bar = `<div class="bar" role="progressbar" aria-label="${tr('Postup úvodem')}" aria-valuemin="1" aria-valuemax="${steps}" aria-valuenow="${step + 1}"><i style="width:${Math.round(((step + 1) / steps) * 100)}%"></i></div>`;
  const back = `<button type="button" data-intro="back">${tr('Zpět')}</button>`;
  if (step === 0) {
    return body(`<div class="intro">${bar}<h1 tabindex="-1">${tr('Najdi lidi, se kterými se ti bude dobře bydlet')}</h1>
<ol class="how"><li><b>${tr('Řekni, jak žiješ.')}</b> ${tr('Pět rychlých otázek, stačí klepat.')}</li><li><b>${tr('Swipuj.')}</b> ${tr('U každé nabídky vidíš, na kolik procent si sednete.')}</li><li><b>${tr('Ozvi se.')}</b> ${tr('Napíšeš přímo na Instagram nebo Facebook.')}</li></ol>
${cityPick(S.city)}<div class="picks"><button class="main" data-intro="byty">${tr('Hledám pokoj')}</button><button class="main" data-intro="lide">${tr('Sháním spolubydlícího')}</button></div><button class="quiet" data-intro="end">${tr('Přeskočit úvod')}</button></div>`);
  }
  if (step <= HABITS.length) {
    const i = step - 1;
    return body(`<div class="intro">${bar}<h1 tabindex="-1">${tr(QUESTIONS[i])}</h1><div class="picks">${HABITS[i][2].map((t, j) => `<button data-answer="${j}" aria-pressed="${S.profile.hab[i] === j}">${tr(t)}</button>`).join('')}</div>${back}</div>`);
  }
  return body(`<div class="intro">${bar}<h1 tabindex="-1">${tr('Hotovo, teď swipuj')}</h1>
<div class="demo" aria-hidden="true"><div class="hand">${room({ id: 'r1' })}</div></div>
<ul class="how plain"><li><b>${tr('Doprava')}</b> ${tr('si nabídku uložíš.')}</li><li><b>${tr('Doleva')}</b> ${tr('ji přeskočíš.')}</li><li><b>${tr('Klepnutím')}</b> ${tr('otevřeš detail a napíšeš.')}</li></ul>
<div class="picks"><button class="main" data-intro="start">${tr('Začít')}</button></div>${back}</div>`);
};

export const results = (kind, rows, any, S, saved) =>
  modes(S, saved, kind) +
  `<div class="count"><span>${tr('Nalezeno')}: ${rows.length}</span><span>${answered(S.profile.hab) ? `${tr('Shoda podle')} <a href="#profil">${tr('tvých návyků')}</a>` : askHabits()}</span></div>` +
  (rows.length ? `<div class="grid">${rows.map((x) => card(x, S)).join('')}</div>`
    : any ? `<div class="empty"><h2>${tr('Tady nic neodpovídá filtrům')}</h2><p>${tr('Zkus jinou čtvrť nebo uprav částku.')}</p><button data-reset="${kind}">${tr('Zrušit filtry')}</button></div>`
      : `<div class="empty"><h2>${kind === 'byty' ? tr('Zatím tu není žádný pokoj') : tr('Zatím tu nikdo nehledá bydlení')}</h2><p>${tr('Přidej první inzerát, zabere to minutu.')}</p><a class="btn main" href="#pridat">${tr('Přidat inzerát')}</a></div>`);

const NETS = [['instagram', 'Napsat na Instagramu'], ['facebook', 'Napsat na Facebooku']];
const contactButtons = (x, S, contact) => {
  if (!S.user && !x.sample) return `<button class="main" data-login>${tr('Přihlásit a zobrazit kontakt')}</button>`;
  const nets = NETS.filter(([k]) => contact[k]);
  return nets.map(([k, t], i) => `<a class="btn${i ? '' : ' main'}" ${x.sample ? `href="#ukazka-${x.id}"` : `href="${esc(socialLink(k, contact[k]))}" target="_blank" rel="noopener noreferrer"`}>${tr(t)}</a>`).join('')
    || `<p class="note">${contact.limited ? tr('Dnes už sis zobrazil/a hodně kontaktů. Další uvidíš zítra.') : tr('Kontakt se nepodařilo najít. Zkus to později.')}</p>`;
};
const contactFields = (c, prefix) => `<div class="row"><label>Instagram<input id="${prefix}-instagram" name="instagram" value="${esc(c.instagram)}" maxlength="200" placeholder="${tr('jméno účtu nebo odkaz')}" autocapitalize="none" autocomplete="off" spellcheck="false"></label>
<label>Facebook<input id="${prefix}-facebook" name="facebook" value="${esc(c.facebook)}" maxlength="300" placeholder="${tr('odkaz na profil')}" autocapitalize="none" autocomplete="off" spellcheck="false"></label></div>
<p class="note">${tr('Stačí jedna síť. Uvidí ji jen přihlášení, a jen dokud máš platný inzerát.')}</p>`;

export const detail = (x, S, contact) => {
  const flat = isFlat(x);
  const mine = x.owner_id === S.user?.id;
  const write = contactButtons(x, S, contact);
  const compare = !mine && answered(S.profile.hab);
  return body(`<a class="back" href="#${x.kind}">${flat ? tr('Zpět na pokoje') : tr('Zpět na lidi')}</a>${x.sample ? `<p class="note" style="margin:8px 0 16px"><span class="tag">${tr('Ukázka')}</span> ${tr('Tenhle inzerát je vymyšlený.')}</p>` : ''}<div class="two"><div class="stack2">
<div class="who">${flat ? faces(x) : face(x.id)}<div><h1 tabindex="-1">${esc(flat ? x.title : `${x.name}, ${x.age}`)}</h1><p class="muted">${flat ? `${esc(group(x))} · ${esc(tr(x.area))}</p>${bio(x)}<p>` : `${esc(tr(x.school))} · ${tr('chce bydlet')}: ${esc(tr(x.area))}`}</p></div></div>
${!flat ? '' : x.photos?.length
    ? `<div class="gallery" role="group" aria-label="${tr('Fotky')}" tabindex="0">${x.photos.map((p, i) => `<a href="${esc(photoUrl(p))}" target="_blank" rel="noopener">${img(p, `${tr('Fotka')} ${i + 1}/${x.photos.length}`)}</a>`).join('')}</div>`
    : `<div class="hero">${room(x)}</div>`}
${x.description ? `<p style="max-width:65ch;white-space:pre-wrap;overflow-wrap:anywhere">${esc(x.description)}</p>` : ''}
${mine ? '' : `<div class="reach mob">${write}</div>`}
${flat ? place(x, S, mine) : ''}
<section><h2>${mine ? tr('Návyky v inzerátu') : !compare ? tr('Návyky') : clashText(x, S) || tr('Shoda soužití {n} %', { n: fit(S.profile.hab, x.hab) })}</h2><div class="hab">${!compare ? '' : `<div class="muted"><span></span><span>${flat ? tr('Byt') : esc(x.name)}</span><span>${tr('Ty')}</span></div>`}
${HABITS.map((h, i) => `<div><span class="muted">${tr(h[0])}</span><span>${tr(h[2][x.hab[i]])}</span>${!compare ? '' : `<span class="${gap(i, x.hab, S.profile.hab) > 1 ? 'no' : ''}">${tr(h[2][S.profile.hab[i]])}</span>`}</div>`).join('')}</div>
${mine ? '' : `<p class="note" style="margin-top:10px">${compare ? tr('Červeně jsou věci, o kterých si promluv předem.') : askHabits()}</p>`}</section></div>
<aside class="panel"><p class="price">${flat ? kc(total(x)) : `${tr('Do')} ${kc(x.rent)}`} <small>${tr('měsíčně')}</small></p><dl>
${flat ? `<div><dt>${tr('Nájem')}</dt><dd>${kc(x.rent)}</dd></div><div><dt>${tr('Energie a služby')}</dt><dd>${kc(x.fees)}</dd></div><div><dt>${tr('Vratná kauce')}</dt><dd>${kc(x.dep)}</dd></div><div><dt>${tr('Pokoj')}</dt><dd>${x.m2} m²</dd></div><div><dt>${tr('V bytě')}</dt><dd>${matesText(x.mates)}</dd></div><div><dt>${tr('Nabízí')}</dt><dd>${esc(x.name)}</dd></div>` : ''}
<div><dt>${tr('Nastěhování')}</dt><dd>${date(x.available_from)}</dd></div>${x.created_at ? `<div><dt>${tr('Přidáno')}</dt><dd>${day(x.created_at)}</dd></div>` : ''}</dl>
${mine ? `<div class="acts"><button class="main" data-edit="${x.id}">${tr('Upravit')}</button><button data-share="${x.id}">${tr('Sdílet')}</button><button data-del="${x.id}">${tr('Smazat')}</button></div><p class="note">${tr('Inzerát je vidět do {date}. Uložením úprav ho prodloužíš o 60 dní.', { date: day(x.expires_at) })}</p>`
    : `<div class="reach desk">${write}</div><button data-save="${x.id}" data-text aria-pressed="${S.saved.includes(x.id)}">${S.saved.includes(x.id) ? tr('Uloženo') : tr('Uložit na později')}</button>${x.sample ? '' : `<button data-share="${x.id}">${tr('Sdílet inzerát')}</button>`}
${flat ? `<p class="small">${tr('Neposílej kauci, dokud byt neuvidíš a nemáš podepsanou smlouvu.')}</p>` : ''}
${x.sample ? '' : `<details><summary>${tr('Nahlásit inzerát')}</summary><div class="acts" style="margin-top:10px">${REASONS.map(([k, t]) => `<button data-report="${x.id}" data-reason="${k}">${tr(t)}</button>`).join('')}</div></details>`}`}</aside></div>`);
};

const segment = (name, list, value, cls = '', attrs = '') =>
  `<div class="seg ${cls}">${list.map(([k, t]) => `<label><input type="radio" id="${name}-${k}" name="${name}" value="${k}"${String(k) === String(value) ? ' checked' : ''}${attrs}><span>${t}</span></label>`).join('')}</div>`;
const habits = (value, prefix, attrs = '') =>
  HABITS.map((h, i) => `<fieldset><legend>${tr(h[0])}</legend>${segment(prefix + i, h[2].map((t, j) => [j, tr(t)]), value[i], '', attrs)}</fieldset>`).join('');

export const photos = (list, busy) => `<legend>${tr('Fotky pokoje (aspoň jedna)')}</legend>${list.length ? `<div class="shots">${list.map((p, i) => `<div>${img(p, `${tr('Fotka')} ${i + 1}`)}<div class="acts">${i ? `<button type="button" data-cover="${esc(p)}">${tr('Dát první')}</button>` : `<span class="small">${tr('Hlavní')}</span>`}<button type="button" data-unphoto="${esc(p)}" aria-label="${tr('Odebrat')} ${tr('Fotka')} ${i + 1}">${tr('Odebrat')}</button></div></div>`).join('')}</div>` : ''}
${busy ? `<p class="muted" role="status">${tr('Nahrávám…')}</p>` : list.length < 5 ? `<label class="btn pick">${list.length ? tr('Přidat další') : tr('Vybrat fotky')}<input id="photo-input" type="file" accept="image/jpeg,image/png,image/webp" multiple></label>` : ''}
<p class="note">${tr('Nejvýš pět. Vidí je každý, tak na nich ať nejsou lidé ani osobní věci.')}</p>`;

const REASON = Object.fromEntries(REASONS);
export const admin = (reports, listings) => {
  const rows = listings.map((x) => [x, reports.filter((r) => r.listing_id === x.id)]).filter(([, r]) => r.length).sort((a, b) => b[1].length - a[1].length);
  return top(tr('Nahlášené inzeráty'), tr('Po třech nahlášeních se inzerát sám skryje, dokud ho neposoudíš.')) + body(rows.length
    ? `<div class="grid">${rows.map(([x, r]) => `<article class="report"><h2><a href="${link(x)}">${esc(x.title || x.name)}</a></h2><p class="muted">${esc(x.name)} · ${esc(tr(x.area))}</p>${x.description ? `<p>${esc(x.description)}</p>` : ''}<p><b>${tr('Nahlášeno')} ${r.length}×</b>${r.length >= 3 ? ` <span class="tag">${tr('Skrytý')}</span>` : ''}<br>${[...new Set(r.map((y) => tr(REASON[y.reason])))].join(', ')}</p><div class="acts"><button data-keep="${x.id}">${tr('Nechat')}</button><button data-ban="${x.id}">${tr('Smazat inzerát')}</button></div></article>`).join('')}</div>`
    : `<div class="empty"><h2>${tr('Nic tu nečeká')}</h2><p>${tr('Až někdo inzerát nahlásí, ukáže se tady.')}</p></div>`);
};

const schoolOptions = () => [...ALL_SCHOOLS, NO_SCHOOL].map((s) => [s, tr(s)]);

export const picked = (d) => {
  if (!hasPlace(d)) return `<span class="note">${tr('Místo ještě není označené.')}</span>`;
  return ride(d) || tr('Místo je označené.');
};

export const listingForm = (d) => {
  const flat = d.kind === 'byty';
  const select = (k, label, list, format = String) => `<label>${tr(label)}<select id="f-${k}" name="${k}">${options(withValue(list, d[k], format), d[k])}</select></label>`;
  const pick = (k, label, list) => `<label>${tr(label)}<select id="f-${k}" name="${k}" required>${options(d[k] ? withValue(list, d[k], String) : list, d[k], tr('Vyber'))}</select></label>`;
  const input = (k, label, attrs = '') => `<label>${tr(label)}<input id="f-${k}" name="${k}" value="${esc(d[k])}" ${attrs}></label>`;
  const m2 = (n) => `${n} m²`;
  return top(d.id ? tr('Upravit inzerát') : tr('Přidat inzerát')) + body(`<form class="f" id="add">
${d.id ? '' : `<fieldset><legend>${tr('Co potřebuješ?')}</legend>${segment('kind', [['byty', tr('Mám volný pokoj')], ['lide', tr('Hledám bydlení')]], d.kind, 's2')}</fieldset>`}
${flat ? input('name', 'Kdo v bytě bydlí, třeba Marek a Ondra', 'required maxlength="40" autocomplete="off"')
    : input('name', 'Jméno', 'required maxlength="40" autocomplete="given-name"')}
<div class="row">${pick('age', 'Tvůj věk', range(18, 60, 1, String))}${pick('school', 'Tvoje škola', schoolOptions())}</div>
<fieldset><legend>${tr('Město')}</legend>${segment('city', CITIES.map((c) => [c, tr(c)]), d.city, 's2')}</fieldset>
<div class="row">${select('area', 'Čtvrť', areaOptions(d.city))}${select('rent', flat ? 'Nájem měsíčně' : 'Rozpočet měsíčně', range(3000, 20000, 500, kc), kc)}</div>
${flat ? `<fieldset id="place"><legend>${tr('Kde pokoj je')}</legend><p class="note">${tr('Posuň mapu a klepni na dům. Ostatní uvidí jen kruh, polohu ukládáme s přesností asi 100 metrů.')}</p><div id="pick" class="map"></div><button type="button" id="pick-center">${tr('Označit střed mapy')}</button><p id="picked" role="status">${picked(d)}</p></fieldset>` : ''}
${flat ? `<div class="row">${select('fees', 'Energie a služby', range(0, 5000, 250, kc), kc)}${select('dep', 'Vratná kauce', range(0, 40000, 1000, kc), kc)}</div>
<div class="row">${select('m2', 'Velikost pokoje', range(6, 40, 1, m2), m2)}${select('mates', 'Kolik lidí už v bytě bydlí', range(0, 8, 1, String))}</div>` : ''}
${input('available_from', 'Nastěhování od', 'type="date" required')}
<h2>${flat ? tr('Jak to u vás chodí') : tr('Jak bydlíš')}</h2>${habits(d.hab, 'fh', ' required')}
${flat ? `<fieldset id="photos">${photos(d.photos ?? [])}</fieldset>${input('title', 'Název inzerátu (nepovinný)', 'maxlength="70"')}` : ''}
<label>${tr('Popis (nepovinný)')}<textarea id="f-description" name="description" maxlength="800">${esc(d.description)}</textarea></label>
<h2>${tr('Kde tě zastihnou')}</h2>${contactFields(d, 'f')}
<p class="note">${tr('Přesnou adresu ani telefon do inzerátu nepiš, pošli je až soukromě.')}</p>
<div class="acts"><button class="main">${d.id ? tr('Uložit změny') : tr('Zveřejnit')}</button><button type="button" data-clear>${tr('Zahodit')}</button></div></form>`);
};

export const profile = (S) => {
  const mine = S.user ? S.listings.filter((x) => x.owner_id === S.user.id) : [];
  return top(tr('Tvůj profil'), tr('Podle návyků se počítá shoda u každé nabídky. Změny se ukládají hned.')) + body(`<form class="f" id="prof">
<div class="row"><label>${tr('Jméno')}<input id="p-name" name="name" maxlength="40" autocomplete="given-name" value="${esc(S.profile.name)}"></label>
<label>${tr('Škola')}<select id="p-school" name="school">${options(schoolOptions(), S.profile.school, tr('Vyber'))}</select></label></div>${habits(S.profile.hab, 'ph')}<p class="note" id="hab-note"${answered(S.profile.hab) ? ' hidden' : ''}>${tr('Shoda se ukáže, až odpovíš na všech pět otázek.')}</p>${S.user ? `<h2>${tr('Kde tě zastihnou')}</h2>${contactFields(S.contact, 'p')}` : ''}</form>
${mine.length ? `<h2 style="margin:36px 0 16px">${tr('Tvoje inzeráty')}</h2><div class="grid">${mine.map((x) => card(x, S)).join('')}</div>` : ''}
<h2 style="margin:36px 0 16px">${tr('Účet')}</h2>
${S.user ? `<p style="margin-bottom:12px">${tr('Přihlášení')}: ${esc(S.user.email)}</p><div class="acts">${S.admin ? `<a class="btn" href="#sprava">${tr('Nahlášené inzeráty')}</a>` : ''}<button data-signout>${tr('Odhlásit')}</button><button data-delete-account>${tr('Smazat účet')}</button></div>
<details><summary>${tr('Nastavit nové heslo')}</summary><form class="f" id="pass" style="max-width:420px;margin-top:10px"><label>${tr('Nové heslo (aspoň 8 znaků)')}<input id="n-password" name="password" type="password" required minlength="8" autocomplete="new-password"></label><button>${tr('Uložit heslo')}</button></form></details>`
    : `<div class="acts"><a class="btn main" href="#prihlaseni">${tr('Přihlásit nebo registrovat')}</a></div><p class="note" style="margin-top:10px">${tr('Bez přihlášení se návyky ukládají jen v tomto prohlížeči.')}</p>`}`);
};

export const confirmDelete = () =>
  body(`<div class="prose"><h1 tabindex="-1">${tr('Smazat účet?')}</h1><p>${tr('Smažou se tvoje inzeráty, fotky, kontakt i uložené nabídky. Vrátit to nejde.')}</p><div class="acts"><button data-delete-account-yes>${tr('Ano, smazat vše')}</button><a class="btn main" href="#profil">${tr('Nechat účet')}</a></div></div>`);

export const login = (sent, signup) => sent
  ? message(tr('Podívej se do e-mailu'), tr('Na {email} jsme poslali odkaz. Klepnutím na něj se přihlásíš. Když nedorazí, zkontroluj spam.', { email: sent }), `<button data-again>${tr('Zpět na přihlášení')}</button>`)
  : top(signup ? tr('Nový účet') : tr('Přihlášení'), signup ? tr('Stačí e-mail a heslo.') : '') + body(`<form class="f" id="login" style="max-width:420px"><label>${tr('E-mail')}<input id="l-email" name="email" type="email" required autocomplete="email" inputmode="email"></label>
<label>${signup ? tr('Heslo (aspoň 8 znaků)') : tr('Heslo')}<input id="l-password" name="password" type="password" required ${signup ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"'}></label>
<button class="main">${signup ? tr('Založit účet') : tr('Přihlásit')}</button>
${signup ? `<p class="note">${tr('Založením účtu souhlasíš s <a href="#soukromi">pravidly</a> a potvrzuješ, že je ti aspoň 18 let.')}</p>` : ''}
<div class="acts"><button type="button" data-mode>${signup ? tr('Už mám účet') : tr('Založit nový účet')}</button>${signup ? '' : `<a class="btn" href="#zapomenute-heslo">${tr('Zapomenuté heslo')}</a>`}</div></form>`);

export const forgot = (sent, email) => sent
  ? message(tr('Podívej se do e-mailu'), tr('Pokud má {email} u nás účet, přijde na něj odkaz pro nové heslo. Když nedorazí, zkontroluj spam.', { email: sent }), `<button data-again>${tr('Poslat znovu')}</button>`)
  : top(tr('Zapomenuté heslo'), tr('Pošleme ti odkaz, přes který si nastavíš nové.')) + body(`<form class="f" id="forgot" style="max-width:420px"><label>${tr('E-mail')}<input id="r-email" name="email" type="email" required autocomplete="email" inputmode="email" value="${esc(email)}"></label>
<button class="main">${tr('Poslat odkaz')}</button><div class="acts"><a class="btn" href="#prihlaseni">${tr('Zpět na přihlášení')}</a></div></form>`);
export const newPassword = () =>
  top(tr('Nastavit nové heslo')) + body(`<form class="f" id="reset" style="max-width:420px"><label>${tr('Nové heslo (aspoň 8 znaků)')}<input id="r-password" name="password" type="password" required minlength="8" autocomplete="new-password"></label><button class="main">${tr('Uložit heslo')}</button></form>`);
export const badLink = () =>
  message(tr('Odkaz už neplatí'), tr('Každý odkaz funguje jen jednou a jen chvíli. Pošli si nový.'), `<a class="btn main" href="#zapomenute-heslo">${tr('Poslat nový odkaz')}</a>`);

export const rules = () => body(`<div class="prose"><h1 tabindex="-1">${tr('Soukromí a pravidla')}</h1>
<h2>${tr('Co je vidět ostatním')}</h2><p>${tr('Inzeráty na pokoje vidí každý. Inzeráty lidí, kteří hledají bydlení, vidí jen přihlášení. Tvůj e-mail ostatním neukazujeme. Instagram a Facebook vidí jen přihlášení, a jen dokud máš platný inzerát.')}</p>
<h2>${tr('Co ukládáme')}</h2><p>${tr('E-mail, profil, návyky, odkazy na sociální sítě, inzeráty, fotky, uložené nabídky, nahlášení a krátce i to, čí kontakt sis zobrazil/a (kvůli ochraně před hromadným stahováním). Inzerát zmizí z nabídky po 60 dnech. Účet i s daty smažeš v profilu.')}</p><p>${tr('Polohu pokoje ukládáme jen přibližně, asi na 100 metrů. Mapu stahuje tvůj prohlížeč přímo ze serverů OpenStreetMap, ty proto uvidí tvoji IP adresu.')}</p>
<h2>${tr('Kdo aplikaci provozuje')}</h2><p>${tr('Provozuje ji David. S dotazem, žádostí o svoje údaje nebo jejich smazání napiš na <a href="mailto:stabld@seznam.cz">stabld@seznam.cz</a>. Data jsou uložená u služby Supabase v Německu a web běží u služby Netlify.')}</p>
<p>${tr('Údaje používáme jen k tomu, aby se lidé v aplikaci našli. Nikomu je neprodáváme a nepoužíváme sledovací cookies.')}</p>
<h2>${tr('Pravidla')}</h2><p>${tr('Aplikace je zdarma a bez reklam. Je pro lidi od 18 let. Uživatele neověřujeme, proto nikdy neposílej peníze, dokud byt neuvidíš a nemáš smlouvu. Podvody a nevhodné inzeráty nahlas přímo u inzerátu. Po třech nahlášeních se inzerát skryje, dokud ho neposoudíme.')}</p></div>`);

// Shrnutí pokoje. Skládá se jen z údajů v inzerátu a ze skutečných zastávek, obchodů a fakult.
const distance = (m) => (m < 1000 ? `${Math.max(50, Math.round(m / 50) * 50)} m` : `${(m / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })} km`);
const summary = (x, S, mine) => {
  const text = [tr('Pokoj {m2} m² vyjde na {price} měsíčně i s energiemi.', { m2: x.m2, price: kc(total(x)) })];
  const others = S.listings.filter((y) => isFlat(y) && y.city === x.city && y.id !== x.id && Boolean(y.sample) === Boolean(x.sample)).map(total).sort((a, b) => a - b);
  if (others.length >= 5) {
    const ratio = total(x) / others[Math.floor(others.length / 2)];
    text.push(ratio < 0.93 ? tr('To je méně, než je tu obvyklé.') : ratio > 1.07 ? tr('To je víc, než je tu obvyklé.') : tr('To je tu obvyklá cena.'));
  }
  const a = around(x, S.profile.school);
  if (a) {
    const best = kindOf(a);
    text.push(tr('{kind} ze zastávky {stop} je {walk}.', { kind: best[1], stop: a[best[0]].name, walk: minutes(a[best[0]]) }));
  }
  if (!mine && answered(S.profile.hab)) {
    const pick = (n) => names(HABITS.filter((_, i) => gap(i, x.hab, S.profile.hab) === n));
    if (pick(0)) text.push(tr('Shodnete se v tomhle: {list}.', { list: pick(0) }));
    if (pick(2)) text.push(tr('Předem si promluvte o tomhle: {list}.', { list: pick(2) }));
  }
  return text.join(' ');
};
const place = (x, S, mine) => {
  const a = around(x, S.profile.school);
  const line = (label, p) => `<div><dt>${label}<small>${esc(p.name)}</small></dt><dd>${p.min <= 40 ? minutes(p) : distance(p.m)}<small>${p.min <= 40 ? distance(p.m) : tr('vzdušnou čarou')}</small></dd></div>`;
  return `<section class="sum"><h2>${tr('Shrnutí')}</h2><p>${esc(summary(x, S, mine))}</p></section>
${hasPlace(x) ? `<section class="where"><h2>${tr('Kde to je')}</h2><div id="map" class="map"></div>${a ? `<dl>${line(tr('Tramvaj'), a.tram)}${line(tr('Autobus'), a.bus)}${line(tr('Větší obchod'), a.shop)}${line(tr('Škola'), a.school)}</dl>` : ''}<p class="note">${tr('Kruh ukazuje přibližné místo. Metry jsou vzdušnou čarou, čas chůze je odhad. Data: OpenStreetMap a Overture Maps.')}</p></section>` : `<p class="note">${tr('Poloha pokoje není zadaná.')}</p>`}`;
};
