import * as api from './api.js';
import * as view from './views.js';
import { CITIES, answered, areas, clashes, fit, near, noHabits, socialName } from './constants.js';
import { hasPlace, loadGeo } from './geo.js';
import { LANGS, guessLang, lang, setLang, tr } from './i18n.js';
import { pickPlace, showAll, showPlace } from './map.js';
import { shrink } from './photo.js';
import { SAMPLES } from './samples.js';

const $ = (id) => document.getElementById(id);
const app = $('app');
const UUID = '[0-9a-f-]{36}';
const samples = import.meta.env.VITE_SAMPLES ? SAMPLES : [];
const isSample = (id) => samples.some((x) => x.id === id);

// Místní úložiště: návyky a uložené nabídky nepřihlášeného, rozepsaný inzerát, kam se vrátit po přihlášení.
const store = {
  get: (k, fallback) => { try { return JSON.parse(localStorage.getItem(`kvartyr.${k}`)) ?? fallback; } catch { return fallback; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(`kvartyr.${k}`) : localStorage.setItem(`kvartyr.${k}`, JSON.stringify(v)); } catch { /* soukromé okno */ } },
};

const emptyFilter = () => ({ area: '', near: '', max: '', by: '', sort: 'fit' });
const guestProfile = () => store.get('profile', { name: '', school: '', hab: noHabits() });
const S = {
  city: CITIES.includes(store.get('city')) ? store.get('city') : CITIES[0],
  user: null, admin: false, listings: [], profile: guestProfile(), saved: store.get('saved', []),
  filters: { byty: emptyFilter(), lide: emptyFilter() },
  contact: { instagram: '', facebook: '' }, draft: store.get('draft', null), sentTo: null, resetTo: null, email: '', recover: false, signup: false, fold: false,
  view: store.get('view', 'seznam'), skipped: store.get('skipped', []), last: null, intro: { step: 0, kind: 'byty' },
};

// Obrazovka -------------------------------------------------------------------

let turn = 0; // Pomalá odpověď serveru nesmí překreslit stránku, ze které už člověk odešel.
const show = (html, focus = true) => {
  app.classList.remove('swiping');
  app.innerHTML = html;
  const title = app.querySelector('h1')?.textContent;
  document.title = title && location.hash.length > 1 && location.hash !== '#byty' ? `${title} · Naprivátě` : tr('Naprivátě, studentské spolubydlení v Brně a Olomouci');
  if (focus) { scrollTo(0, 0); app.querySelector('h1')?.focus({ preventScroll: true }); }
};
const go = (hash) => (location.hash === hash ? route() : (location.hash = hash));

let toastTimer;
let undo;
const toast = (text, onUndo) => {
  undo = onUndo;
  $('toast').innerHTML = `<span>${view.esc(text)}</span>${onUndo ? `<button data-undo>${tr('Vrátit')}</button>` : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').innerHTML = ''), 7000);
};
const attempt = async (work) => {
  try { return await work(); } catch (e) { console.error(e); toast(api.explain(e)); return undefined; }
};

const needLogin = () => {
  if (S.user) return false;
  store.set('next', location.hash);
  show(view.login(S.sentTo, S.signup));
  return true;
};

function drawList(kind) {
  const f = S.filters[kind];
  const flat = kind === 'byty';
  const all = S.listings.filter((x) => x.kind === kind && x.city === S.city && new Date(x.expires_at) > new Date());
  const rows = all.filter((x) =>
    (!f.area || x.area === f.area) &&
    (!f.near || (flat ? near(x.city, x.area).includes(f.near) : x.school === f.near)) &&
    (!f.max || (flat ? view.total(x) <= +f.max : x.rent >= +f.max)) &&
    (!f.by || x.available_from <= f.by));
  const mine = (x) => Number(x.owner_id === S.user?.id);
  // Nabídky, které kvůli kouření nebo zvířatům nesedí, jsou až na konci.
  const score = (x) => (answered(S.profile.hab) ? fit(S.profile.hab, x.hab) - 100 * clashes(S.profile.hab, x.hab).length : 0);
  rows.sort({
    fit: (a, b) => mine(b) - mine(a) || score(b) - score(a),
    price: (a, b) => (view.total(a) - view.total(b)) * (flat ? 1 : -1),
    date: (a, b) => a.available_from.localeCompare(b.available_from),
  }[f.sort]);
  $('fold-text').textContent = view.filterText(kind, f, S.city);
  const saved = all.filter((x) => S.saved.includes(x.id));
  const mode = !flat && S.view === 'mapa' ? 'seznam' : S.view;
  app.classList.toggle('swiping', mode === 'karty');
  $('fold').hidden = $('flt').hidden = mode === 'ulozene';
  if (mode === 'ulozene') $('list').innerHTML = view.savedList(kind, saved, S);
  else if (mode === 'mapa') {
    const placed = rows.filter(hasPlace);
    $('list').innerHTML = view.mapList(placed, rows.length - placed.length, S, saved.length);
    drawMap(showAll($('map'), S.city, placed, (x) => view.kc(view.total(x)), view.link));
  }
  else if (mode === 'karty') {
    const fresh = rows.filter((x) => !mine(x) && !S.saved.includes(x.id));
    const deck = fresh.filter((x) => !S.skipped.includes(x.id));
    $('list').innerHTML = view.deck(kind, deck, S, { saved: saved.length, skipped: fresh.length - deck.length, any: rows.length > 0 });
  } else $('list').innerHTML = view.results(kind, rows, all.length > 0, { ...S, view: mode }, saved.length);
}
// Když mapa nejde načíst, zbytek stránky má fungovat dál.
const drawMap = (work) => work.catch((e) => {
  console.warn(e);
  if ($('map')) $('map').innerHTML = `<p class="note">${tr('Mapu se nepodařilo načíst.')}</p>`;
});
const geo = (city) => loadGeo(city).catch((e) => console.warn(e));

const setCity = (city) => {
  S.city = city;
  store.set('city', city);
  S.last = null;
  for (const f of Object.values(S.filters)) { f.area = ''; f.near = ''; }
};

function drawForm(focus = true) {
  const d = S.draft;
  show(view.listingForm(d), focus);
  if (d.kind !== 'byty') return;
  const status = () => { if (S.draft === d && $('picked')) $('picked').innerHTML = view.picked(d); };
  drawMap(pickPlace($('pick'), $('pick-center'), d, (lat, lng) => {
    Object.assign(d, { lat, lng });
    store.set('draft', d);
    status();
  }));
  geo(d.city).then(status);
}

const newDraft = () => ({
  kind: 'byty', city: S.city, area: areas(S.city)[0], lat: null, lng: null, title: '', rent: 6000, fees: 1500, dep: 12000, m2: 14, mates: 2,
  available_from: view.today(), description: '', photos: [], name: S.profile.name, age: '',
  school: S.profile.school, hab: [...S.profile.hab],
});

// Odkaz z e-mailu. Kód se použije až při uložení hesla, takže ho nespotřebuje kontrola odkazů v poště.
const RESET = /^obnova-([\w-]{20,})$/;
async function saveNewPassword(password) {
  const token = location.hash.slice(1).match(RESET)?.[1];
  if (token) {
    S.recover = true;
    await api.useReset(token);
    history.replaceState(null, '', '#nove-heslo');
  }
  await api.setPassword(password);
  S.recover = false;
  await api.signOutOthers();
}

async function route() {
  const mine = ++turn;
  const hash = location.hash.slice(1) || 'byty';
  const [, page, id] = hash.match(new RegExp(`^(byt|clovek|ukazka)-(${UUID})$`)) ?? [];
  const listing = id && S.listings.find((x) => x.id === id);
  const tab = page === 'clovek' || (page && listing?.kind === 'lide') ? 'lide' : page ? 'byty' : hash;
  document.querySelectorAll('nav a').forEach((a) => (a.hash === `#${tab}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  try {
    if (page === 'clovek' && needLogin()) return;
    if (page && !listing) return show(view.message(tr('Inzerát už tu není'), tr('Mohl vypršet nebo ho majitel smazal.'), `<a class="btn main" href="#byty">${tr('Prohlédnout pokoje')}</a>`));
    if (page === 'ukazka' && listing.sample) return show(view.message(tr('Tohle je jen ukázka'), tr('Inzerát je vymyšlený, takže za ním nikdo není. U skutečného se otevře profil na síti.'), `<a class="btn main" href="${view.link(listing)}">${tr('Zpět na inzerát')}</a>`));
    if (page) {
      let contact = listing.contact;
      // Kvůli chybě kontaktu se inzerát nesmí skrýt.
      if (S.user && !listing.sample && listing.owner_id !== S.user.id) contact = await api.getListingContact(id).catch((e) => { console.warn(e); return { limited: String(e?.message).includes('too_many_contacts') }; });
      await geo(listing.city);
      if (mine !== turn) return;
      show(view.detail(listing, S, contact ?? {}));
      if ($('map')) drawMap(showPlace($('map'), listing));
      return;
    }
    if (hash === 'lide' || hash === 'byty') {
      if (hash === 'lide' && needLogin()) return;
      await geo(S.city);
      if (mine !== turn) return;
      show(view.list(hash, S.filters[hash], S.fold, S.city));
      return drawList(hash);
    }
    if (hash === 'pridat') { if (needLogin()) return; S.draft = { ...S.contact, ...newDraft(), ...S.draft }; return drawForm(); }
    if (hash === 'sprava' && S.admin) {
      show(view.loading(), false);
      const reports = await api.getReports();
      if (mine === turn) show(view.admin(reports, S.listings));
      return;
    }
    if (hash === 'profil') return show(view.profile(S));
    if (hash === 'smazat-ucet' && S.user) return show(view.confirmDelete());
    if (hash === 'prihlaseni') return S.user ? go('#profil') : show(view.login(S.sentTo, S.signup));
    if (hash === 'zapomenute-heslo') return show(view.forgot(S.resetTo, S.email));
    if (RESET.test(hash) || (hash === 'nove-heslo' && S.user)) return show(view.newPassword());
    if (hash === 'nove-heslo' || /(^|&)error_code=/.test(hash)) return show(view.badLink());
    if (hash === 'uvod') return show(view.intro(S.intro.step, S));
    if (hash === 'soukromi') return show(view.rules());
    go('#byty');
  } catch (e) {
    console.error(e);
    if (mine === turn) show(view.message(tr('Nepodařilo se načíst'), api.explain(e), `<button class="main" data-retry>${tr('Zkusit znovu')}</button>`));
  }
}

// Akce --------------------------------------------------------------------------

// Nedokončené odpovědi do databáze nejdou.
const profileRow = () => ({
  id: S.user.id, name: S.profile.name.trim(), school: S.profile.school,
  ...(answered(S.profile.hab) ? { hab: S.profile.hab } : {}),
});
let profileTimer;
const flushProfile = () => {
  clearTimeout(profileTimer);
  profileTimer = null;
  if (S.user) return attempt(() => api.saveProfile(profileRow()));
  store.set('profile', S.profile);
};

// Swipování: doprava uložit, doleva přeskočit.
const setView = (name) => { S.view = name; store.set('view', name); };
const setSkipped = (ids) => { S.skipped = ids.slice(-500); store.set('skipped', S.skipped); };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function decide(like) {
  const el = document.querySelector('.swipe.front');
  if (!el || el.dataset.gone) return;
  el.dataset.gone = '1';
  const { id } = el.dataset;
  const kind = $('flt').dataset.k;
  S.last = { id, like };
  if (like) toggleSaved(id); else setSkipped([...S.skipped, id]);
  el.classList.add('out', like ? 'like' : 'skip');
  el.style.transform = `translate(${like ? 130 : -130}%, 20px) rotate(${like ? 18 : -18}deg)`;
  setTimeout(() => { if ($('flt')?.dataset.k === kind && S.view === 'karty') drawList(kind); }, calm.matches ? 0 : 260);
}
function undoDecision() {
  if (!S.last) return;
  const { id, like } = S.last;
  S.last = null;
  if (like) { if (S.saved.includes(id)) toggleSaved(id); } else setSkipped(S.skipped.filter((x) => x !== id));
  if ($('flt')) drawList($('flt').dataset.k);
}

let drag = null;
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest?.('.swipe.front');
  if (el && !el.dataset.gone && e.isPrimary && e.button === 0) drag = { el, x: e.clientX, y: e.clientY, at: e.timeStamp, dx: 0, on: false };
});
document.addEventListener('pointermove', (e) => {
  if (!drag || !e.isPrimary) return;
  drag.dx = e.clientX - drag.x;
  if (!drag.on) {
    if (Math.abs(drag.dx) < 8 || Math.abs(drag.dx) < Math.abs(e.clientY - drag.y)) return;
    drag.on = true;
    drag.el.classList.add('held');
  }
  const pull = Math.max(-1, Math.min(1, drag.dx / 110));
  drag.el.style.transform = `translateX(${drag.dx}px) rotate(${drag.dx / 18}deg)`;
  drag.el.style.setProperty('--yes', Math.max(0, pull));
  drag.el.style.setProperty('--nope', Math.max(0, -pull));
});
const drop = (e) => {
  if (!drag) return;
  const { el, dx, on, at } = drag;
  drag = null;
  if (!on) return;
  // Kliknutí po tažení by otevřelo detail.
  addEventListener('click', (c) => { if (el.contains(c.target)) { c.preventDefault(); c.stopPropagation(); } }, { capture: true, once: true });
  el.classList.remove('held');
  const fast = Math.abs(dx) > 40 && Math.abs(dx) / Math.max(1, e.timeStamp - at) > 0.6;
  if (e.type === 'pointerup' && (Math.abs(dx) > 100 || fast)) return decide(dx > 0);
  el.style.transform = '';
  el.style.setProperty('--yes', 0);
  el.style.setProperty('--nope', 0);
};
document.addEventListener('pointerup', drop);
document.addEventListener('pointercancel', drop);
document.addEventListener('keydown', (e) => {
  if (!document.querySelector('.swipe.front') || e.target.closest('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'ArrowRight') decide(true);
  if (e.key === 'ArrowLeft') decide(false);
});

function introMove(where) {
  const i = S.intro;
  if (where === 'byty' || where === 'lide') { i.kind = where; i.step = 1; } else if (where === 'back') i.step -= 1;
  else {
    store.set('intro', true);
    if (where === 'start') setView('karty');
    i.step = 0;
    return go(`#${i.kind}`);
  }
  show(view.intro(i.step, S));
}

async function toggleSaved(id, button) {
  const on = !S.saved.includes(id);
  const apply = (value) => {
    S.saved = value ? [...S.saved, id] : S.saved.filter((x) => x !== id);
    button?.setAttribute('aria-pressed', value);
    if (button && 'text' in button.dataset) button.textContent = value ? tr('Uloženo') : tr('Uložit na později');
    // Ukázky nejsou v databázi, pamatuje si je jen prohlížeč.
    store.set('saved', S.user ? S.saved.filter(isSample) : S.saved);
  };
  apply(on);
  const kind = $('flt')?.dataset.k;
  if (kind && S.view === 'ulozene') drawList(kind);
  if (S.user && !isSample(id) && (await attempt(async () => { await (on ? api.addSaved([id]) : api.removeSaved(id)); return true; })) === undefined) apply(!on);
}

// Vrátí false, když kontakt nejde uložit. Beze změny databázi nevolá.
async function saveContact(values, publishing = false) {
  const next = { instagram: socialName('instagram', values.instagram ?? ''), facebook: socialName('facebook', values.facebook ?? '') };
  const bad = Object.keys(next).find((k) => next[k] === null);
  if (bad) { toast(bad === 'instagram' ? tr('Instagram: vlož odkaz na profil nebo jméno účtu.') : tr('Facebook: vlož odkaz na svůj profil.')); return false; }
  const listed = publishing || S.listings.some((x) => x.owner_id === S.user.id);
  if (listed && !next.instagram && !next.facebook) { toast(tr('Přidej Instagram nebo Facebook, jinak se ti nikdo neozve.')); return false; }
  if (next.instagram === S.contact.instagram && next.facebook === S.contact.facebook) return true;
  const saved = await attempt(() => api.saveContact({ user_id: S.user.id, ...next }));
  if (saved) S.contact = saved;
  return Boolean(saved);
}

let uploading = false;
async function addPhotos(files) {
  const d = S.draft;
  const free = 5 - (d.photos ?? []).length;
  if (files.length > free) toast(tr('Fotek může být nejvýš pět.'));
  uploading = true;
  for (const file of files.slice(0, free)) {
    drawPhotos();
    const path = await attempt(async () => api.uploadPhoto(S.user.id, await shrink(file)));
    if (path) d.photos = [...(d.photos ?? []), path];
    if (S.draft === d) store.set('draft', d);
  }
  uploading = false;
  drawPhotos();
}
const drawPhotos = () => { if ($('photos')) $('photos').innerHTML = view.photos(S.draft.photos ?? [], uploading); };

// Smaže soubory, které už žádný inzerát ani rozepsaný formulář nepoužívá.
async function dropPhotos(paths) {
  const used = new Set([...S.listings, S.draft ?? {}].flatMap((x) => x.photos ?? []));
  const unused = paths.filter((p) => !used.has(p));
  if (unused.length) await api.removePhotos(unused).catch((e) => console.warn(e));
}
// Úklid po nedokončených formulářích. Den stará fotka už nemůže být právě rozepsaná jinde.
async function tidyPhotos() {
  const files = await api.listPhotos(S.user.id);
  await dropPhotos(files.filter((f) => Date.now() - new Date(f.created_at) > 864e5).map((f) => f.path));
}

async function publish() {
  const d = S.draft;
  const flat = d.kind === 'byty';
  const row = {
    id: d.id, kind: d.kind, city: d.city, area: d.area, lat: flat ? d.lat : null, lng: flat ? d.lng : null, rent: +d.rent, available_from: d.available_from,
    description: d.description.trim(), name: d.name.trim(), hab: d.hab,
    fees: flat ? +d.fees : 0, dep: flat ? +d.dep : 0, m2: flat ? +d.m2 : null, mates: flat ? +d.mates : null,
    photos: flat ? d.photos ?? [] : [],
    title: flat ? d.title.trim() || `Volný pokoj, ${d.area}` : '',
    age: +d.age, school: d.school,
  };
  if (!row.name) return toast(tr('Vyplň jméno.'));
  if (uploading) return toast(tr('Počkej, až se fotky nahrají.'));
  if (flat && !hasPlace(row)) {
    $('place').scrollIntoView({ block: 'center' });
    $('pick-center').focus({ preventScroll: true });
    return toast(tr('Označ na mapě, kde pokoj je.'));
  }
  if (flat && !row.photos.length) {
    $('photos').scrollIntoView({ block: 'center' });
    $('photo-input').focus({ preventScroll: true });
    return toast(tr('Přidej aspoň jednu fotku pokoje.'));
  }
  const before = S.listings.find((x) => x.id === d.id)?.photos ?? [];
  if (!(await saveContact(d, true))) return;
  const saved = await attempt(() => api.saveListing(row));
  if (!saved) return;
  S.listings = [saved, ...S.listings.filter((x) => x.id !== saved.id)];
  dropPhotos(before);
  S.draft = null;
  store.set('draft', null);
  // Co v profilu chybí, doplní se z inzerátu.
  if (!S.profile.name || !answered(S.profile.hab)) {
    S.profile.name ||= view.people(row)[0];
    if (!answered(S.profile.hab)) S.profile.hab = [...row.hab];
    flushProfile();
  }
  go(view.link(saved));
  toast(d.id ? tr('Změny jsou uložené.') : tr('Inzerát je zveřejněný.'));
}

async function removeListing(id) {
  const listing = S.listings.find((x) => x.id === id);
  if ((await attempt(async () => { await api.deleteListing(id); return true; })) === undefined) return;
  S.listings = S.listings.filter((x) => x.id !== id);
  go(`#${listing.kind}`);
  setTimeout(() => dropPhotos(listing.photos ?? []), 8000); // Až nejde vrátit.
  toast(tr('Inzerát je smazaný.'), async () => {
    const { created_at, expires_at, owner_id, ...row } = listing;
    const { id: _, ...fresh } = row;
    const back = await attempt(() => api.saveListing(fresh));
    if (back) { S.listings.unshift(back); go(view.link(back)); }
  });
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.save) toggleSaved(d.save, b);
  else if (d.reset) { S.filters[d.reset] = emptyFilter(); show(view.list(d.reset, S.filters[d.reset], S.fold, S.city)); drawList(d.reset); }
  else if (d.edit) { S.draft = { ...S.listings.find((x) => x.id === d.edit) }; S.draft.hab = [...S.draft.hab]; go('#pridat'); }
  else if (d.del) removeListing(d.del);
  else if (d.city) {
    setCity(d.city);
    if ($('flt')) await route(); else show(view.intro(S.intro.step, S), false);
    document.querySelector(`[data-city="${d.city}"]`)?.focus();
  }
  else if (d.view) { setView(d.view); const k = $('flt').dataset.k; drawList(k); document.querySelector(`[data-view="${d.view}"]`)?.focus(); }
  else if ('like' in d) decide(true);
  else if ('skip' in d) decide(false);
  else if ('back' in d) undoDecision();
  else if ('againDeck' in d) { setSkipped([]); S.last = null; drawList($('flt').dataset.k); }
  else if (d.intro) introMove(d.intro);
  else if (d.answer) { S.profile.hab[S.intro.step - 1] = +d.answer; flushProfile(); S.intro.step += 1; show(view.intro(S.intro.step, S)); }
  else if (d.share) {
    const listing = S.listings.find((x) => x.id === d.share);
    const url = location.origin + location.pathname + view.link(listing);
    if (navigator.share) navigator.share({ title: listing.title || listing.name, url }).catch(() => {});
    else if (await attempt(async () => { await navigator.clipboard.writeText(url); return true; })) toast(tr('Odkaz je zkopírovaný.'));
  }
  else if (d.unphoto) { S.draft.photos = S.draft.photos.filter((p) => p !== d.unphoto); store.set('draft', S.draft); drawPhotos(); }
  else if (d.cover) { S.draft.photos = [d.cover, ...S.draft.photos.filter((p) => p !== d.cover)]; store.set('draft', S.draft); drawPhotos(); }
  else if (d.keep) { if (await attempt(async () => { await api.clearReports(d.keep); return true; })) { toast(tr('Inzerát zůstává.')); route(); } }
  else if (d.ban) {
    if (!('sure' in d)) { d.sure = ''; b.textContent = tr('Opravdu smazat'); return; }
    const listing = S.listings.find((x) => x.id === d.ban);
    if (await attempt(async () => { await api.deleteListing(d.ban); return true; })) {
      S.listings = S.listings.filter((x) => x.id !== d.ban);
      dropPhotos(listing?.photos ?? []);
      toast(tr('Inzerát je smazaný.'));
      route();
    }
  }
  else if ('fold' in d) {
    S.fold = !S.fold;
    b.setAttribute('aria-expanded', S.fold);
    $('flt').classList.toggle('open', S.fold);
  }
  else if ('undo' in d) { $('toast').innerHTML = ''; undo?.(); }
  else if ('clear' in d) {
    const old = S.draft;
    S.draft = null; store.set('draft', null); route();
    toast(tr('Formulář je prázdný.'), () => { S.draft = old; go('#pridat'); });
  }
  else if (d.report) {
    try { await api.report(d.report, d.reason); toast(tr('Děkujeme, inzerát je nahlášený.')); }
    catch (err) {
      if (!S.user) { store.set('next', location.hash); go('#prihlaseni'); toast(tr('Pro nahlášení se přihlas.')); }
      else toast(err?.code === '23505' ? tr('Tento inzerát už máš nahlášený.') : api.explain(err));
    }
  }
  else if ('signout' in d) { if (profileTimer) await flushProfile(); await api.signOut(); }
  else if ('deleteAccount' in d) go('#smazat-ucet');
  else if ('deleteAccountYes' in d) {
    if (await attempt(async () => {
      const files = await api.listPhotos(S.user.id);
      if (files.length) await api.removePhotos(files.map((f) => f.path));
      await api.deleteAccount(); return true; })) { await api.signOut(); toast(tr('Účet je smazaný.')); }
  }
  else if ('login' in d) { store.set('next', location.hash); go('#prihlaseni'); }
  else if ('mode' in d) {
    const email = $('l-email').value;
    S.signup = !S.signup;
    show(view.login(null, S.signup));
    $('l-email').value = email;
  }
  else if ('again' in d) { S.sentTo = S.resetTo = null; route(); }
  else if ('retry' in d) load();
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.type === 'file') return;
  const form = t.form?.id;
  const value = t.type === 'checkbox' ? t.checked : t.value;
  if (t.id === 'l-email') S.email = t.value.trim();
  if (form === 'flt') { const k = t.form.dataset.k; S.filters[k][t.name] = value; drawList(k); }
  if (form === 'add') {
    const h = t.name.match(/^fh(\d)$/);
    if (h) S.draft.hab[h[1]] = +value;
    else S.draft[t.name] = value;
    store.set('draft', S.draft);
    if (t.name === 'kind') { drawForm(false); $(`kind-${value}`).focus(); }
    if (t.name === 'city') { Object.assign(S.draft, { area: areas(value)[0], lat: null, lng: null }); store.set('draft', S.draft); drawForm(false); $(`city-${value}`).focus(); }
    if (t.name === 'area' && S.draft.kind === 'byty' && !hasPlace(S.draft)) { drawForm(false); $('f-area').focus(); }
  }
  if (form === 'prof' && !(t.name in S.contact)) {
    const h = t.name.match(/^ph(\d)$/);
    if (h) {
      S.profile.hab[h[1]] = +value;
      $('hab-note').hidden = answered(S.profile.hab);
    }
    else S.profile[t.name] = value;
    clearTimeout(profileTimer);
    profileTimer = setTimeout(flushProfile, 500);
  }
});

// Kontakt v profilu se ukládá až po dopsání, rozepsané jméno by nedávalo smysl.
document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.id === 'photo-input') { const files = [...t.files]; t.value = ''; if (files.length) addPhotos(files); return; }
  if (t.form?.id !== 'prof' || !(t.name in S.contact)) return;
  if (await saveContact({ instagram: t.form.instagram.value, facebook: t.form.facebook.value })) {
    t.form.instagram.value = S.contact.instagram;
    t.form.facebook.value = S.contact.facebook;
    toast(tr('Kontakt je uložený.'));
  }
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const button = form.querySelector('button:not([type])');
  if (button?.disabled) return;
  if (button) button.disabled = true;
  if (form.id === 'add') await publish();
  if (form.id === 'login') {
    const email = form.email.value.trim();
    const inside = await attempt(async () => (S.signup ? api.signUp(email, form.password.value) : (await api.signIn(email, form.password.value), true)));
    if (inside === false) { S.sentTo = email; show(view.login(email)); }
  }
  if (form.id === 'forgot') {
    const email = form.email.value.trim();
    if (await attempt(async () => { await api.sendReset(email); return true; })) { S.resetTo = email; route(); }
  }
  if (form.id === 'reset' && await attempt(async () => { await saveNewPassword(form.password.value); return true; })) {
    const next = store.get('next', null);
    store.set('next', null);
    go(next ?? '#profil');
    toast(tr('Heslo je uložené.'));
  }
  if (form.id === 'pass' && await attempt(async () => { await api.setPassword(form.password.value); return true; })) { form.reset(); toast(tr('Heslo je uložené.')); }
  if (button) button.disabled = false;
});

// Start ---------------------------------------------------------------------------

// Nový účet převezme návyky a uložené nabídky z doby před přihlášením.
async function loadUser() {
  const id = S.user.id;
  const [profile, saved, contact, admin] = await Promise.all([api.getProfile(id), api.getSaved(), api.getContact(id), api.isAdmin()]);
  S.admin = admin;
  S.contact = contact ?? { instagram: '', facebook: '' };
  const guest = guestProfile();
  S.profile = { ...(profile ?? guest), hab: profile?.hab ?? guest.hab };
  if (!profile || (!profile.hab && answered(guest.hab))) await api.saveProfile(profileRow());
  const kept = store.get('saved', []);
  const shown = kept.filter(isSample);
  const local = kept.filter((x) => !isSample(x) && !saved.includes(x) && S.listings.some((l) => l.id === x));
  if (local.length) await api.addSaved(local);
  S.saved = [...saved, ...local, ...shown];
  store.set('saved', shown.length ? shown : null);
  store.set('profile', null);
}

async function load() {
  show(view.loading(), false);
  try {
    S.listings = [...(await api.getListings()), ...samples];
    if (S.user) await loadUser();
    else { S.admin = false; S.contact = { instagram: '', facebook: '' }; S.profile = guestProfile(); S.saved = store.get('saved', []); }
  } catch (e) {
    console.error(e);
    return show(view.message(tr('Nepodařilo se načíst'), api.explain(e), `<button class="main" data-retry>${tr('Zkusit znovu')}</button>`));
  }
  if (S.user && S.recover) history.replaceState(null, '', '#nove-heslo');
  const next = S.user && !S.recover && store.get('next', null);
  if (next) { store.set('next', null); if (location.hash !== next) { location.hash = next; return; } }
  if (!location.hash.slice(1) && !store.get('intro', false)) { history.replaceState(null, '', '#uvod'); S.intro.step = 0; }
  await route();
  if (S.user) tidyPhotos().catch((e) => console.warn(e));
}

// Texty v index.html, které nepatří žádné obrazovce.
const staticTexts = () => {
  document.querySelectorAll('[data-t]').forEach((el) => (el.textContent = tr(el.dataset.t)));
  document.querySelector('nav').setAttribute('aria-label', tr('Hlavní'));
  $('lang').setAttribute('aria-label', tr('Jazyk'));
  $('lang').value = lang;
};
const useLang = async (code) => {
  await setLang(code).catch((e) => console.error(e));
  staticTexts();
};
$('lang').innerHTML = LANGS.map(([k, name]) => `<option value="${k}">${name}</option>`).join('');
$('lang').addEventListener('change', async (e) => { store.set('lang', e.target.value); await useLang(e.target.value); route(); });
await useLang(store.get('lang') ?? guessLang());

if (!api.configured) {
  show(view.message(tr('Aplikace se připravuje'), 'Chybí připojení k databázi. Nastavte VITE_SUPABASE_URL a VITE_SUPABASE_ANON_KEY.'));
} else {
  addEventListener('hashchange', route);
  let started = false;
  api.sb.auth.onAuthStateChange((event, session) => {
    const changed = (session?.user.id ?? null) !== (S.user?.id ?? null);
    // Odkaz z výchozího e-mailu Supabase přihlásí a rovnou žádá nové heslo.
    if (event === 'PASSWORD_RECOVERY') S.recover = true;
    if (started && !changed) { if (event === 'PASSWORD_RECOVERY') setTimeout(() => go('#nove-heslo'), 0); return; }
    started = true;
    S.user = session?.user ?? null;
    if (event === 'SIGNED_OUT') {
      S.draft = null; S.sentTo = null; store.set('draft', null); store.set('next', null);
    }
    // Volání databáze uvnitř této obsluhy by se zablokovala, proto až po ní.
    setTimeout(load, 0);
  });
}
