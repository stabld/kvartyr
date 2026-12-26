import { createClient } from '@supabase/supabase-js';
import { tr } from './i18n.js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = Boolean(url && key);
// Implicitní přihlášení funguje, i když e-mail otevře odkaz v jiném prohlížeči.
export const sb = configured ? createClient(url, key, { auth: { flowType: 'implicit' } }) : null;

export const MESSAGES = {
  too_many_listings: 'Můžeš mít nejvýš 10 inzerátů. Nejdřív nějaký smaž.',
  too_many_contacts: 'Dnes už sis zobrazil/a hodně kontaktů. Další uvidíš zítra.',
  too_many_reports: 'Dnes už máš nahlášení dost. Zkus to zítra.',
  under_review: 'Tvůj inzerát nahlásilo víc lidí, takže teď nový přidat nejde.',
  'Invalid login credentials': 'E-mail nebo heslo nesedí.',
  'already registered': 'Tenhle e-mail už účet má. Přihlas se.',
  'should be different': 'Tohle heslo už máš nastavené.',
  'not authorized': 'Na tuhle adresu teď odkaz poslat nejde.',
  'security purposes': 'Další odkaz můžeš poslat až za minutu.',
  'Email link is invalid': 'Odkaz už neplatí. Pošli si nový.',
  bad_photo: 'Tuhle fotku nejde načíst. Zkus jinou, nejlépe JPG nebo PNG.',
  'row-level security': 'Tohle teď nejde uložit. Zkus se odhlásit a znovu přihlásit.',
  rate: 'Příliš mnoho pokusů. Zkus to za chvíli.',
};
export const explain = (e) => {
  const text = String(e?.message ?? e);
  const hit = Object.keys(MESSAGES).find((k) => text.includes(k));
  return hit ? tr(MESSAGES[hit]) : tr('Něco se nepovedlo. Zkontroluj připojení a zkus to znovu.');
};

const run = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

export const signIn = (email, password) => run(sb.auth.signInWithPassword({ email, password }));
// Bez přihlášení v odpovědi čeká účet na potvrzení e-mailu.
export const signUp = async (email, password) => Boolean((await run(sb.auth.signUp({ email, password }))).session);
export const setPassword = (password) => run(sb.auth.updateUser({ password }));
export const sendReset = (email) => run(sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
export const useReset = (token_hash) => run(sb.auth.verifyOtp({ type: 'recovery', token_hash }));
export const signOutOthers = () => sb.auth.signOut({ scope: 'others' });
export const signOut = () => sb.auth.signOut();

export const getListings = () =>
  run(sb.from('listings').select('*').order('created_at', { ascending: false }).limit(500));
export const saveListing = ({ id, ...row }) =>
  run((id ? sb.from('listings').update(row).eq('id', id) : sb.from('listings').insert(row)).select().single());
export const deleteListing = (id) => run(sb.from('listings').delete().eq('id', id));

// Fotky jsou veřejné soubory ve složce pojmenované podle majitele.
const bucket = () => sb.storage.from('fotky');
export const uploadPhoto = async (user, blob) => {
  const path = `${user}/${crypto.randomUUID()}.jpg`;
  await run(bucket().upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
  return path;
};
export const removePhotos = (paths) => run(bucket().remove(paths));
export const listPhotos = async (user) =>
  (await run(bucket().list(user, { limit: 100 }))).map((f) => ({ path: `${user}/${f.name}`, created_at: f.created_at }));

export const isAdmin = () => run(sb.rpc('is_admin'));
export const getReports = () => run(sb.from('reports').select('listing_id,reason').not('listing_id', 'is', null));
export const clearReports = (listing) => run(sb.from('reports').delete().eq('listing_id', listing));

export const getProfile = (id) => run(sb.from('profiles').select('*').eq('id', id).maybeSingle());
export const saveProfile = (row) => run(sb.from('profiles').upsert(row).select().single());

export const getContact = (user) => run(sb.from('contacts').select('instagram,facebook').eq('user_id', user).maybeSingle());
// Cizí kontakt vydává databáze po jednom a s denním limitem.
export const getListingContact = (listing) => run(sb.rpc('listing_contact', { p_listing: listing }).maybeSingle());
export const saveContact = (row) => run(sb.from('contacts').upsert(row).select('instagram,facebook').single());

export const getSaved = async () => (await run(sb.from('saved').select('listing_id'))).map((r) => r.listing_id);
export const addSaved = (ids) =>
  run(sb.from('saved').upsert(ids.map((listing_id) => ({ listing_id })), { onConflict: 'user_id,listing_id', ignoreDuplicates: true }));
export const removeSaved = (id) => run(sb.from('saved').delete().eq('listing_id', id));

export const report = (listing_id, reason) => run(sb.from('reports').insert({ listing_id, reason }));
export const deleteAccount = () => run(sb.rpc('delete_account'));
