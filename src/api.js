import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = Boolean(url && key);
// Implicitní přihlášení funguje, i když e-mail otevře odkaz v jiném prohlížeči.
export const sb = configured ? createClient(url, key, { auth: { flowType: 'implicit' } }) : null;

const MESSAGES = {
  too_fast: 'Posíláte zprávy moc rychle. Zkuste to za chvíli.',
  too_many_listings: 'Můžete mít nejvýš 10 inzerátů. Nejdřív nějaký smažte.',
  listing_gone: 'Tento inzerát už není aktivní.',
  own_listing: 'Tohle je váš vlastní inzerát.',
  blocked: 'Tomuto člověku nejde napsat.',
  'row-level security': 'Tohle teď nejde uložit. Konverzace může být zablokovaná.',
  rate: 'Příliš mnoho pokusů. Zkuste to za chvíli.',
};
export const explain = (e) => {
  const text = String(e?.message ?? e);
  const hit = Object.keys(MESSAGES).find((k) => text.includes(k));
  return hit ? MESSAGES[hit] : 'Něco se nepovedlo. Zkontrolujte připojení a zkuste to znovu.';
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

export const getSaved = async () => (await run(sb.from('saved').select('listing_id'))).map((r) => r.listing_id);
export const addSaved = (ids) =>
  run(sb.from('saved').upsert(ids.map((listing_id) => ({ listing_id })), { onConflict: 'user_id,listing_id', ignoreDuplicates: true }));
export const removeSaved = (id) => run(sb.from('saved').delete().eq('listing_id', id));

export const getInbox = () => run(sb.rpc('inbox'));
export const openConversation = (listing) => run(sb.rpc('open_conversation', { p_listing: listing }));
export const getConversation = (id) => run(sb.from('conversations').select('*').eq('id', id).maybeSingle());
export const getMessages = async (conversation) =>
  (await run(sb.from('messages').select('id,sender_id,body,created_at').eq('conversation_id', conversation)
    .order('id', { ascending: false }).limit(200))).reverse();
export const sendMessage = (conversation_id, body) => run(sb.from('messages').insert({ conversation_id, body }));
export const markRead = (conversation) => run(sb.rpc('mark_read', { p_conversation: conversation }));

export const isBlocked = async (user) =>
  (await run(sb.from('blocks').select('blocked_id').eq('blocked_id', user))).length > 0;
export const block = (blocked_id) => run(sb.from('blocks').insert({ blocked_id }));
export const unblock = (user) => run(sb.from('blocks').delete().eq('blocked_id', user));
export const report = (listing_id, reason) => run(sb.from('reports').insert({ listing_id, reason }));
export const deleteAccount = () => run(sb.rpc('delete_account'));
