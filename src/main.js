import * as api from './api.js';
import * as view from './views.js';
import { DEFAULT_HAB, NEAR, SCHOOLS, fit } from './constants.js';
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

const emptyFilter = () => ({ area: '', near: '', max: '', by: '', sort: 'fit', saved: false });
const guestProfile = () => store.get('profile', { name: '', school: '', hab: [...DEFAULT_HAB] });
const S = {
  user: null, listings: [], profile: guestProfile(), saved: store.get('saved', []),
  filters: { byty: emptyFilter(), lide: emptyFilter() },
  draft: store.get('draft', null), chat: null, sentTo: null, returnTo: null, fold: false, poll: 0,
};

// Obrazovka -------------------------------------------------------------------

let turn = 0; // Pomalá odpověď serveru nesmí překreslit stránku, ze které už člověk odešel.
const show = (html, focus = true) => {
  app.innerHTML = html;
  if (focus) { scrollTo(0, 0); app.querySelector('h1')?.focus({ preventScroll: true }); }
};
const go = (hash) => (location.hash === hash ? route() : (location.hash = hash));

let toastTimer;
let undo;
const toast = (text, onUndo) => {
  undo = onUndo;
  $('toast').innerHTML = `<span>${view.esc(text)}</span>${onUndo ? '<button data-undo>Vrátit</button>' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').innerHTML = ''), 7000);
};
const attempt = async (work) => {
  try { return await work(); } catch (e) { console.error(e); toast(api.explain(e)); return undefined; }
};

const needLogin = () => {
  if (S.user) return false;
  store.set('next', location.hash);
  show(view.login(S.sentTo));
  return true;
};

function drawList(kind) {
  const f = S.filters[kind];
  const flat = kind === 'byty';
  const all = S.listings.filter((x) => x.kind === kind && new Date(x.expires_at) > new Date());
  const rows = all.filter((x) =>
    (!f.area || x.area === f.area) &&
    (!f.near || (flat ? NEAR[x.area]?.includes(f.near) : x.school === f.near)) &&
    (!f.max || (flat ? view.total(x) <= +f.max : x.rent >= +f.max)) &&
    (!f.by || x.available_from <= f.by) &&
    (!f.saved || S.saved.includes(x.id)));
  const mine = (x) => Number(x.owner_id === S.user?.id);
  const score = (x) => fit(S.profile.hab, x.hab);
  rows.sort({
    fit: (a, b) => mine(b) - mine(a) || score(b) - score(a),
    price: (a, b) => (view.total(a) - view.total(b)) * (flat ? 1 : -1),
    date: (a, b) => a.available_from.localeCompare(b.available_from),
  }[f.sort]);
  $('fold-text').textContent = view.filterText(kind, f);
  $('list').innerHTML = view.results(kind, rows, all.length > 0, S);
}

const newDraft = () => ({
  kind: 'byty', area: 'Veveří', title: '', rent: 6000, fees: 1500, dep: 12000, m2: 14, mates: 2,
  available_from: view.today(), description: '', name: S.profile.name, age: 21,
  school: S.profile.school || SCHOOLS[0], hab: [...S.profile.hab],
});

async function openChat(id, mine) {
  show(view.loading(), false);
  const c = await api.getConversation(id);
  if (mine !== turn) return;
  if (!c) return show(view.message('Konverzace už neexistuje', 'Druhá strana si mohla smazat účet.'));
  const partner_id = c.owner_id === S.user.id ? c.seeker_id : c.owner_id;
  const [partner, blocked, messages] = await Promise.all([api.getProfile(partner_id), api.isBlocked(partner_id), api.getMessages(id)]);
  if (mine !== turn) return;
  const listing = S.listings.find((x) => x.id === c.listing_id);
  S.chat = { id, me: S.user.id, title: c.title, listing_id: listing?.id, kind: listing?.kind, partner_id, partner: partner?.name || 'Uživatel', blocked, messages };
  show(view.chat(S.chat));
  $('messages').lastElementChild?.scrollIntoView({ block: 'center' });
  await api.markRead(id);
  await refreshInbox();
}

const drawMessages = () => {
  $('messages').innerHTML = view.messages(S.chat);
  if ($('quick')) $('quick').innerHTML = view.quick(S.chat);
};

async function refreshInbox() {
  if (!S.user) return [];
  const rows = await api.getInbox();
  document.querySelector('nav a[href="#zpravy"]').toggleAttribute('data-new', rows.some((r) => r.unread));
  return rows;
}

async function route() {
  const mine = ++turn;
  S.chat = null;
  const hash = location.hash.slice(1) || 'byty';
  const [, page, id] = hash.match(new RegExp(`^(byt|clovek|psat|chat)-(${UUID})$`)) ?? [];
  if (page) S.returnTo = null;
  const listing = id && S.listings.find((x) => x.id === id);
  const tab = page === 'chat' || page === 'psat' ? 'zpravy' : page === 'clovek' ? 'lide' : page ? 'byty' : hash;
  document.querySelectorAll('nav a').forEach((a) => (a.hash === `#${tab}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  try {
    if (page === 'chat') { if (!needLogin()) await openChat(id, mine); return; }
    if (page === 'clovek' && needLogin()) return;
    if (page && !listing) return show(view.message('Inzerát už tu není', 'Mohl vypršet nebo ho majitel smazal.', '<a class="btn main" href="#byty">Prohlédnout pokoje</a>'));
    if (page === 'psat' && listing.sample) return show(view.message('Tohle je jen ukázka', 'Inzerát je vymyšlený, takže za ním nikdo není. U skutečného inzerátu se tady otevře chat.', `<a class="btn main" href="${view.link(listing)}">Zpět na inzerát</a>`));
    if (page === 'psat') {
      if (needLogin()) return;
      if (!S.profile.name) { S.returnTo = location.hash; toast('Nejdřív vyplň jméno, ať druhá strana ví, kdo píše.'); return go('#profil'); }
      const rows = await refreshInbox();
      if (mine !== turn) return;
      const open = rows.find((r) => r.listing_id === id);
      if (open) return location.replace(`#chat-${open.id}`);
      S.chat = { me: S.user.id, title: listing.title || 'Zobrazit profil', listing_id: id, kind: listing.kind, partner: listing.name, messages: [] };
      return show(view.chat(S.chat));
    }
    if (page) return show(view.detail(listing, S));
    if (hash === 'lide' || hash === 'byty') {
      if (hash === 'lide' && needLogin()) return;
      show(view.list(hash, S.filters[hash], S.fold));
      return drawList(hash);
    }
    if (hash === 'pridat') { if (needLogin()) return; S.draft ??= newDraft(); return show(view.listingForm(S.draft)); }
    if (hash === 'zpravy') {
      if (needLogin()) return;
      show(view.loading(), false);
      const rows = await refreshInbox();
      if (mine === turn) show(view.inbox(rows));
      return;
    }
    if (hash === 'profil') return show(view.profile(S));
    if (hash === 'smazat-ucet' && S.user) return show(view.confirmDelete());
    if (hash === 'prihlaseni') return S.user ? go('#profil') : show(view.login(S.sentTo));
    if (hash === 'soukromi') return show(view.rules());
    go('#byty');
  } catch (e) {
    console.error(e);
    if (mine === turn) show(view.message('Nepodařilo se načíst', api.explain(e), '<button class="main" data-retry>Zkusit znovu</button>'));
  }
}

// Akce --------------------------------------------------------------------------

let profileTimer;
const flushProfile = () => {
  clearTimeout(profileTimer);
  profileTimer = null;
  if (S.user) return attempt(() => api.saveProfile({ id: S.user.id, name: S.profile.name.trim(), school: S.profile.school, hab: S.profile.hab }));
  store.set('profile', S.profile);
};

async function toggleSaved(id, button) {
  const on = !S.saved.includes(id);
  const apply = (value) => {
    S.saved = value ? [...S.saved, id] : S.saved.filter((x) => x !== id);
    button.setAttribute('aria-pressed', value);
    if ('text' in button.dataset) button.textContent = value ? 'Uloženo' : 'Uložit na později';
    // Ukázky nejsou v databázi, pamatuje si je jen prohlížeč.
    store.set('saved', S.user ? S.saved.filter(isSample) : S.saved);
  };
  apply(on);
  const kind = $('flt')?.dataset.k;
  if (kind && S.filters[kind].saved) drawList(kind);
  if (S.user && !isSample(id) && (await attempt(async () => { await (on ? api.addSaved([id]) : api.removeSaved(id)); return true; })) === undefined) apply(!on);
}

let sending = false;
async function send(text) {
  const chat = S.chat;
  const body = text.trim();
  if (!body || sending || !chat) return false;
  sending = true;
  const sent = await attempt(async () => {
    const id = chat.id ?? (await api.openConversation(chat.listing_id));
    await api.sendMessage(id, body);
    return id;
  });
  sending = false;
  if (!sent) return false;
  if (S.chat !== chat) return true;
  if (!chat.id) { location.replace(`#chat-${sent}`); return true; }
  const rows = await attempt(() => api.getMessages(chat.id));
  if (rows && S.chat === chat) { chat.messages = rows; drawMessages(); }
  return true;
}

async function publish() {
  const d = S.draft;
  const flat = d.kind === 'byty';
  const row = {
    id: d.id, kind: d.kind, area: d.area, rent: +d.rent, available_from: d.available_from,
    description: d.description.trim(), name: d.name.trim(), hab: d.hab,
    fees: flat ? +d.fees : 0, dep: flat ? +d.dep : 0, m2: flat ? +d.m2 : null, mates: flat ? +d.mates : null,
    title: flat ? d.title.trim() || `Volný pokoj, ${d.area}` : '',
    age: flat ? null : +d.age, school: flat ? '' : d.school,
  };
  if (!row.name) return toast('Vyplň jméno.');
  const saved = await attempt(() => api.saveListing(row));
  if (!saved) return;
  S.listings = [saved, ...S.listings.filter((x) => x.id !== saved.id)];
  S.draft = null;
  store.set('draft', null);
  if (!S.profile.name) { [S.profile.name] = view.people(row); flushProfile(); }
  go(view.link(saved));
  toast(d.id ? 'Změny jsou uložené.' : 'Inzerát je zveřejněný.');
}

async function removeListing(id) {
  const listing = S.listings.find((x) => x.id === id);
  if ((await attempt(async () => { await api.deleteListing(id); return true; })) === undefined) return;
  S.listings = S.listings.filter((x) => x.id !== id);
  go(`#${listing.kind}`);
  toast('Inzerát je smazaný.', async () => {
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
  else if (d.quick) send(d.quick);
  else if (d.reset) { S.filters[d.reset] = emptyFilter(); show(view.list(d.reset, S.filters[d.reset], S.fold)); drawList(d.reset); }
  else if (d.edit) { S.draft = { ...S.listings.find((x) => x.id === d.edit) }; S.draft.hab = [...S.draft.hab]; go('#pridat'); }
  else if (d.del) removeListing(d.del);
  else if ('fold' in d) {
    S.fold = !S.fold;
    b.setAttribute('aria-expanded', S.fold);
    $('flt').classList.toggle('open', S.fold);
  }
  else if ('undo' in d) { $('toast').innerHTML = ''; undo?.(); }
  else if ('clear' in d) {
    const old = S.draft;
    S.draft = null; store.set('draft', null); route();
    toast('Formulář je prázdný.', () => { S.draft = old; go('#pridat'); });
  }
  else if (d.report) {
    try { await api.report(d.report, d.reason); toast('Děkujeme, inzerát je nahlášený.'); }
    catch (err) {
      if (!S.user) { store.set('next', location.hash); go('#prihlaseni'); toast('Pro nahlášení se přihlas.'); }
      else toast(err?.code === '23505' ? 'Tento inzerát už máš nahlášený.' : api.explain(err));
    }
  }
  else if (d.block) {
    const chat = S.chat;
    if (await attempt(async () => { await (chat.blocked ? api.unblock : api.block)(d.block); return true; })) go(`#chat-${chat.id}`);
  }
  else if ('signout' in d) { if (profileTimer) await flushProfile(); await api.signOut(); }
  else if ('deleteAccount' in d) go('#smazat-ucet');
  else if ('deleteAccountYes' in d) {
    if (await attempt(async () => { await api.deleteAccount(); return true; })) { await api.signOut(); toast('Účet je smazaný.'); }
  }
  else if ('again' in d) { S.sentTo = null; route(); }
  else if ('retry' in d) load();
});

document.addEventListener('input', (e) => {
  const t = e.target;
  const form = t.form?.id;
  const value = t.type === 'checkbox' ? t.checked : t.value;
  if (form === 'flt') { const k = t.form.dataset.k; S.filters[k][t.name] = value; drawList(k); }
  if (form === 'add') {
    const h = t.name.match(/^fh(\d)$/);
    if (h) S.draft.hab[h[1]] = +value;
    else S.draft[t.name] = value;
    store.set('draft', S.draft);
    if (t.name === 'kind') { show(view.listingForm(S.draft), false); $(`kind-${value}`).focus(); }
  }
  if (form === 'prof') {
    const h = t.name.match(/^ph(\d)$/);
    if (h) S.profile.hab[h[1]] = +value;
    else S.profile[t.name] = value;
    clearTimeout(profileTimer);
    profileTimer = setTimeout(flushProfile, 500);
  }
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const button = form.querySelector('button:not([type])');
  if (button?.disabled) return;
  if (button) button.disabled = true;
  if (form.id === 'add') await publish();
  if (form.id === 'send') { if (await send(form.text.value)) form.text.value = ''; form.text.focus(); }
  if (form.id === 'login') {
    const email = form.email.value.trim();
    if (await attempt(async () => { await api.signIn(email); return true; })) { S.sentTo = email; show(view.login(email)); }
  }
  if (button) button.disabled = false;
});

// Start ---------------------------------------------------------------------------

// Nový účet převezme návyky a uložené nabídky z doby před přihlášením.
async function loadUser() {
  const id = S.user.id;
  const [profile, saved] = await Promise.all([api.getProfile(id), api.getSaved()]);
  S.profile = profile ?? (await api.saveProfile({ id, ...guestProfile() }));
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
    else { S.profile = guestProfile(); S.saved = store.get('saved', []); }
  } catch (e) {
    console.error(e);
    return show(view.message('Nepodařilo se načíst', api.explain(e), '<button class="main" data-retry>Zkusit znovu</button>'));
  }
  const next = S.user && store.get('next', null);
  if (next) { store.set('next', null); if (location.hash !== next) { location.hash = next; return; } }
  await route();
  attempt(refreshInbox);
}

// Otevřený chat se obnovuje po 5 sekundách, značka nových zpráv po minutě.
async function tick() {
  if (document.hidden || !S.user) return;
  S.poll += 1;
  const chat = S.chat;
  try {
    if (chat?.id) {
      const rows = await api.getMessages(chat.id);
      if (S.chat === chat && rows.at(-1)?.id !== chat.messages.at(-1)?.id) {
        chat.messages = rows;
        drawMessages();
        await api.markRead(chat.id);
      }
    } else if (S.poll % 12 === 0) await refreshInbox();
  } catch (e) { console.warn(e); }
}

if (!api.configured) {
  show(view.message('Aplikace se připravuje', 'Chybí připojení k databázi. Nastavte VITE_SUPABASE_URL a VITE_SUPABASE_ANON_KEY.'));
} else {
  addEventListener('hashchange', route);
  let started = false;
  api.sb.auth.onAuthStateChange((event, session) => {
    const changed = (session?.user.id ?? null) !== (S.user?.id ?? null);
    if (started && !changed) return;
    started = true;
    S.user = session?.user ?? null;
    if (event === 'SIGNED_OUT') {
      S.draft = null; S.sentTo = null; store.set('draft', null); store.set('next', null);
      document.querySelector('nav a[href="#zpravy"]').removeAttribute('data-new');
    }
    // Volání databáze uvnitř této obsluhy by se zablokovala, proto až po ní.
    setTimeout(load, 0);
  });
  setInterval(tick, 5000);
}
