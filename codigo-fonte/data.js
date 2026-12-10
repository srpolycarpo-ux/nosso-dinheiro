/* ===========================================================
   data.js — conversa com o Supabase (login, leitura, gravação,
   tempo real). Nada de tela aqui.
   =========================================================== */
const DB = (function () {
  'use strict';
  const cfg = window.APP_CONFIG || {};
  const configured = /^https:\/\/.+\.supabase\.co$/.test(cfg.SUPABASE_URL || '') && !!cfg.SUPABASE_KEY && !/COLE_AQUI/.test(cfg.SUPABASE_KEY);
  if (configured && /service_role|sb_secret_/.test(cfg.SUPABASE_KEY)) {
    alert('ATENÇÃO: config.js está com a chave SECRETA. Troque pela Publishable key.');
    throw new Error('secret key no app');
  }
  const sb = configured ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
  }) : null;

  const TABLES = ['categories', 'accounts', 'cards', 'recurring', 'transactions', 'investments', 'goals'];

  function appUrl() { return location.origin + location.pathname; }

  function niceError(e) {
    const m = (e && (e.message || e.error_description || e.msg)) || String(e);
    const map = [
      [/Invalid login credentials/i, 'E-mail ou senha incorretos.'],
      [/Email not confirmed/i, 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada e o spam).'],
      [/User already registered/i, 'Este e-mail já tem cadastro. Use "Entrar" ou "Esqueci minha senha".'],
      [/Password should be at least/i, 'A senha precisa ter pelo menos 8 caracteres.'],
      [/rate limit|too many/i, 'Muitas tentativas. Espere alguns minutos e tente de novo.'],
      [/Failed to fetch|NetworkError|Load failed/i, 'Sem conexão com a internet.'],
      [/duplicate key/i, 'Este registro já existe.'],
      [/violates row-level security/i, 'Você não tem permissão para isso.'],
      [/JWT expired/i, 'Sua sessão expirou. Entre novamente.'],
      [/New password should be different/i, 'A nova senha precisa ser diferente da atual.'],
    ];
    for (const [re, txt] of map) if (re.test(m)) return txt;
    return m;
  }
  function check(res) { if (res.error) throw new Error(niceError(res.error)); return res.data; }

  // ---------- Login ----------
  const auth = {
    session: async () => (await sb.auth.getSession()).data.session,
    signIn: async (email, password) => check(await sb.auth.signInWithPassword({ email, password })),
    signUp: async (email, password) => check(await sb.auth.signUp({ email, password, options: { emailRedirectTo: appUrl() } })),
    resend: async (email) => check(await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: appUrl() } })),
    forgot: async (email) => check(await sb.auth.resetPasswordForEmail(email, { redirectTo: appUrl() })),
    updatePassword: async (password) => check(await sb.auth.updateUser({ password })),
    signOut: async () => { try { await sb.auth.signOut(); } catch (e) { /* sai mesmo offline */ } },
    onChange: (fn) => sb.auth.onAuthStateChange(fn),
  };

  // ---------- Espaço / convite ----------
  async function myMembership(userId) {
    return check(await sb.from('household_members').select('*').eq('user_id', userId).maybeSingle());
  }
  const rpc = async (fn, args) => check(await sb.rpc(fn, args || {}));

  // ---------- Leitura ----------
  async function fetchAll(table, householdId) {
    const out = []; const size = 1000;
    for (let from = 0; ; from += size) {
      const data = check(await sb.from(table).select('*').eq('household_id', householdId).order('id').range(from, from + size - 1));
      out.push(...data);
      if (data.length < size) break;
    }
    return out;
  }
  async function loadHousehold(householdId) {
    const [hh, members] = await Promise.all([
      sb.from('households').select('*').eq('id', householdId).single().then(check),
      sb.from('household_members').select('*').eq('household_id', householdId).order('joined_at').then(check),
    ]);
    return { household: hh, members };
  }

  // ---------- Gravação ----------
  const insert = async (table, rows) => check(await sb.from(table).insert(rows).select());
  const update = async (table, id, patch) => check(await sb.from(table).update(patch).eq('id', id).select());
  const updateWhere = async (table, col, ids, patch) => check(await sb.from(table).update(patch).in(col, ids).select());
  const remove = async (table, id) => check(await sb.from(table).delete().eq('id', id));
  const removeWhere = async (table, col, ids) => check(await sb.from(table).delete().in(col, ids));
  const upsertIgnore = async (table, rows, onConflict) => check(await sb.from(table).upsert(rows, { onConflict, ignoreDuplicates: true }).select());
  const upsert = async (table, rows) => check(await sb.from(table).upsert(rows).select());
  const updateMember = async (householdId, userId, patch) => check(await sb.from('household_members').update(patch).eq('household_id', householdId).eq('user_id', userId).select());
  const updateHousehold = async (id, patch) => check(await sb.from('households').update(patch).eq('id', id).select());

  // ---------- Comprovantes ----------
  async function uploadReceipt(householdId, file) {
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5);
    const path = householdId + '/' + crypto.randomUUID() + '.' + ext;
    check(await sb.storage.from('comprovantes').upload(path, file, { contentType: file.type || undefined, upsert: false }));
    return path;
  }
  async function receiptUrl(path) {
    const d = check(await sb.storage.from('comprovantes').createSignedUrl(path, 300));
    return d.signedUrl;
  }
  async function deleteReceipt(path) { await sb.storage.from('comprovantes').remove([path]); }

  // ---------- Tempo real ----------
  let channel = null;
  function subscribe(householdId, onChange) {
    unsubscribe();
    channel = sb.channel('hh-' + householdId);
    TABLES.concat(['household_members']).forEach(t => {
      channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: t, filter: 'household_id=eq.' + householdId }, p => onChange(t, p));
      channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: t, filter: 'household_id=eq.' + householdId }, p => onChange(t, p));
      // exclusões não aceitam filtro: chega só o id e o app confere se é dele
      channel.on('postgres_changes', { event: 'DELETE', schema: 'public', table: t }, p => onChange(t, p));
    });
    channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'households', filter: 'id=eq.' + householdId }, p => onChange('households', p));
    channel.subscribe(status => onChange('__status', status));
    return channel;
  }
  function unsubscribe() { if (channel) { sb.removeChannel(channel); channel = null; } }

  return {
    sb, configured, TABLES, appUrl, niceError, auth, myMembership, rpc,
    fetchAll, loadHousehold, insert, update, updateWhere, remove, removeWhere, upsertIgnore, upsert, updateMember, updateHousehold,
    uploadReceipt, receiptUrl, deleteReceipt, subscribe, unsubscribe,
  };
})();
