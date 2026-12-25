import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = Boolean(url && key);
// Implicitní přihlášení funguje, i když e-mail otevře odkaz v jiném prohlížeči.
export const sb = configured ? createClient(url, key, { auth: { flowType: 'implicit' } }) : null;

const MESSAGES = {
  too_many_listings: 'Můžeš mít nejvýš 10 inzerátů. Nejdřív nějaký smaž.',
  'row-level security': 'Tohle teď nejde uložit. Zkus se odhlásit a znovu přihlásit.',
  rate: 'Příliš mnoho pokusů. Zkus to za chvíli.',
};
export const explain = (e) => {
  const text = String(e?.message ?? e);
  const hit = Object.keys(MESSAGES).find((k) => text.includes(k));
  return hit ? MESSAGES[hit] : 'Něco se nepovedlo. Zkontroluj připojení a zkus to znovu.';
};

const run = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

export const signIn = (email) =>
  run(sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } }));
export const signOut = () => sb.auth.signOut();

export const getListings = () =>
  run(sb.from('listings').select('*').order('created_at', { ascending: false }).limit(500));
export const saveListing = ({ id, ...row }) =>
  run((id ? sb.from('listings').update(row).eq('id', id) : sb.from('listings').insert(row)).select().single());
export const deleteListing = (id) => run(sb.from('listings').delete().eq('id', id));

export const getProfile = (id) => run(sb.from('profiles').select('*').eq('id', id).maybeSingle());
export const saveProfile = (row) => run(sb.from('profiles').upsert(row).select().single());

export const getContact = (user) => run(sb.from('contacts').select('instagram,facebook').eq('user_id', user).maybeSingle());
export const saveContact = (row) => run(sb.from('contacts').upsert(row).select('instagram,facebook').single());

export const getSaved = async () => (await run(sb.from('saved').select('listing_id'))).map((r) => r.listing_id);
export const addSaved = (ids) =>
  run(sb.from('saved').upsert(ids.map((listing_id) => ({ listing_id })), { onConflict: 'user_id,listing_id', ignoreDuplicates: true }));
export const removeSaved = (id) => run(sb.from('saved').delete().eq('listing_id', id));

export const report = (listing_id, reason) => run(sb.from('reports').insert({ listing_id, reason }));
export const deleteAccount = () => run(sb.rpc('delete_account'));
