/* ===========================================================
   app2.js — login, cadastro, senha, criação do espaço, convite,
   carregamento dos dados e tempo real
   =========================================================== */

// Código de convite vindo do link (?convite=XXXX) fica guardado até a pessoa entrar
(function captureInvite() {
  const u = new URL(location.href);
  const code = u.searchParams.get('convite');
  if (code && /^[A-Za-z0-9]{6,20}$/.test(code)) {
    localStorage.setItem('nd-invite', code.toUpperCase());
    u.searchParams.delete('convite');
    history.replaceState(null, '', u.pathname + u.search + location.hash);
  }
})();

function showScreen(html) {
  $('#app').innerHTML = html;
  $('#app').className = 'screen-auth';
}

function authScreen(mode, msg) {
  mode = mode || 'login';
  const invite = localStorage.getItem('nd-invite');
  const titles = { login: 'Entrar', signup: 'Criar conta', forgot: 'Recuperar senha' };
  showScreen(`
  <div class="auth-wrap">
    <div class="auth-card">
      <div class="brand"><img src="icons/icon-192.png" alt="" width="56" height="56"><h1>Nosso Dinheiro</h1><p>Controle financeiro do casal</p></div>
      ${invite ? '<div class="notice">Você recebeu um convite. Entre ou crie sua conta para participar.</div>' : ''}
      ${msg ? `<div class="notice ok">${esc(msg)}</div>` : ''}
      <h2>${titles[mode]}</h2>
      <form id="auth-form" novalidate>
        ${field('E-mail', '<input name="email" type="email" autocomplete="email" required>')}
        ${mode !== 'forgot' ? field('Senha', `<input name="password" type="password" minlength="8" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" required>`, mode === 'signup' ? 'Mínimo de 8 caracteres' : '') : ''}
        ${mode === 'signup' ? field('Repita a senha', '<input name="password2" type="password" minlength="8" autocomplete="new-password" required>') : ''}
        <button class="btn primary block" type="submit">${mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Enviar link'}</button>
      </form>
      <div class="auth-links">
        ${mode !== 'login' ? '<a href="#" data-mode="login">Já tenho conta — entrar</a>' : '<a href="#" data-mode="signup">Criar uma conta</a>'}
        ${mode !== 'forgot' ? '<a href="#" data-mode="forgot">Esqueci minha senha</a>' : ''}
        ${mode === 'login' ? '<a href="#" id="resend">Não recebi o e-mail de confirmação</a>' : ''}
      </div>
    </div>
  </div>`);
  $$('[data-mode]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); authScreen(a.dataset.mode); }));
  const form = $('#auth-form');
  const r = $('#resend');
  if (r) r.addEventListener('click', async e => {
    e.preventDefault();
    const email = form.elements.email.value.trim();
    if (!email) return toast('Digite seu e-mail acima.', 'error');
    try { await DB.auth.resend(email); toast('E-mail reenviado.'); } catch (err) { fail(err); }
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const email = form.elements.email.value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast('E-mail inválido.', 'error');
    busy($('button[type=submit]', form), async () => {
      if (mode === 'forgot') {
        await DB.auth.forgot(email);
        authScreen('login', 'Se o e-mail estiver cadastrado, enviamos um link para criar uma nova senha.');
        return;
      }
      const pw = form.elements.password.value;
      if (pw.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
      if (mode === 'signup') {
        if (pw !== form.elements.password2.value) throw new Error('As senhas não são iguais.');
        const d = await DB.auth.signUp(email, pw);
        if (d.session) return; // confirmação desligada: já entra
        authScreen('login', 'Conta criada! Abra o e-mail que enviamos e clique no link de confirmação. Depois volte aqui e entre.');
        return;
      }
      await DB.auth.signIn(email, pw);
    });
  });
}

function newPasswordScreen() {
  showScreen(`<div class="auth-wrap"><div class="auth-card">
    <div class="brand"><img src="icons/icon-192.png" alt="" width="56" height="56"><h1>Nova senha</h1></div>
    <form id="np-form">
      ${field('Nova senha', '<input name="p1" type="password" minlength="8" autocomplete="new-password" required>', 'Mínimo de 8 caracteres')}
      ${field('Repita a nova senha', '<input name="p2" type="password" minlength="8" autocomplete="new-password" required>')}
      <button class="btn primary block">Salvar nova senha</button>
    </form></div></div>`);
  const f = $('#np-form');
  f.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button', f), async () => {
      if (f.elements.p1.value.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
      if (f.elements.p1.value !== f.elements.p2.value) throw new Error('As senhas não são iguais.');
      await DB.auth.updatePassword(f.elements.p1.value);
      toast('Senha alterada!');
      S.recovering = false;
      start();
    });
  });
}

function onboardingScreen() {
  const invite = localStorage.getItem('nd-invite') || '';
  showScreen(`<div class="auth-wrap"><div class="auth-card">
    <div class="brand"><img src="icons/icon-192.png" alt="" width="56" height="56"><h1>Bem-vindo(a)!</h1><p>${esc(S.user.email)}</p></div>
    <form id="ob-form">
      ${field('Como você quer ser chamado(a)?', '<input name="name" maxlength="40" required placeholder="Ex.: Erick">')}
      <fieldset class="seg-field"><legend>O que você quer fazer?</legend>
        <label class="radio"><input type="radio" name="mode" value="create" ${invite ? '' : 'checked'}> Criar nosso espaço (sou o primeiro)</label>
        <label class="radio"><input type="radio" name="mode" value="join" ${invite ? 'checked' : ''}> Entrar no espaço com um código de convite</label>
      </fieldset>
      <div id="ob-create" ${invite ? 'hidden' : ''}>${field('Nome do espaço', '<input name="hh" maxlength="80" value="Nosso Dinheiro">')}</div>
      <div id="ob-join" ${invite ? '' : 'hidden'}>${field('Código do convite', `<input name="code" maxlength="20" value="${esc(invite)}" autocapitalize="characters">`)}</div>
      <button class="btn primary block">Continuar</button>
    </form>
    <div class="auth-links"><a href="#" id="ob-out">Sair</a></div></div></div>`);
  const f = $('#ob-form');
  $$('input[name=mode]', f).forEach(r => r.addEventListener('change', () => {
    $('#ob-create').hidden = f.elements.mode.value !== 'create';
    $('#ob-join').hidden = f.elements.mode.value !== 'join';
  }));
  $('#ob-out').addEventListener('click', e => { e.preventDefault(); DB.auth.signOut(); });
  f.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button', f), async () => {
      const name = f.elements.name.value.trim();
      if (!name) throw new Error('Digite seu nome.');
      if (f.elements.mode.value === 'create') {
        await DB.rpc('create_household', { p_name: f.elements.hh.value.trim(), p_display_name: name });
      } else {
        const code = f.elements.code.value.trim();
        if (!code) throw new Error('Digite o código do convite.');
        await DB.rpc('accept_invite', { p_code: code, p_display_name: name });
        localStorage.removeItem('nd-invite');
      }
      await start();
    });
  });
}

// ---------- Carregamento ----------
async function loadAll() {
  const hid = S.member.household_id;
  const [{ household, members }, ...lists] = await Promise.all([DB.loadHousehold(hid), ...DB.TABLES.map(t => DB.fetchAll(t, hid))]);
  S.household = household; S.members = members;
  DB.TABLES.forEach((t, i) => { S[t] = lists[i]; });
  S.member = members.find(m => m.user_id === S.user.id) || S.member;
  await generateRecurring();
  loadUsage();
}

// Uso de armazenamento (não trava a abertura do app)
async function loadUsage() {
  try {
    S.usage = await DB.rpc('storage_usage');
    S.usageAt = Date.now();
    if ($('#view') && ['ajustes', 'painel'].includes(S.route)) render({ keepScroll: true });
  } catch (e) { console.warn('uso', e); }
}
function storageStatus() {
  const u = S.usage; if (!u) return null;
  const cfg = window.APP_CONFIG || {};
  const MB = 1048576;
  const dbLimit = (cfg.LIMITE_BANCO_MB || 500) * MB, fileLimit = (cfg.LIMITE_ARQUIVOS_MB || 1024) * MB;
  const days = Math.max(7, Math.min(90, C.daysBetween((S.household.created_at || '').slice(0, 10) || today(), today())));
  const months = days / 30;
  const db = C.storageForecast(u.db_bytes, dbLimit, (u.tx_last90 * C.BYTES_POR_LANCAMENTO) / months);
  const files = C.storageForecast(u.files_bytes, fileLimit, u.files_last90 / months);
  const worst = [db, files].sort((a, b) => b.pct - a.pct)[0];
  const next = [db.monthsTo80, files.monthsTo80].filter(m => m != null);
  return { u, dbLimit, fileLimit, db, files, worst, monthsTo80: next.length ? Math.min(...next) : null };
}

async function reloadTable(t) {
  const hid = S.member.household_id;
  if (t === 'households' || t === 'household_members') {
    const { household, members } = await DB.loadHousehold(hid);
    S.household = household; S.members = members;
    S.member = members.find(m => m.user_id === S.user.id) || S.member;
  } else S[t] = await DB.fetchAll(t, hid);
}

// Contas fixas: cria os lançamentos que faltam até o mês atual (sem duplicar, garantido pelo banco)
let generating = false;
async function generateRecurring() {
  if (generating) return;
  generating = true;
  try {
    const keys = new Set(S.transactions.filter(t => t.recurring_id).map(t => t.recurring_id + '|' + t.recurring_month));
    const upto = C.monthOf(today());
    const rows = [];
    for (const r of S.recurring) {
      for (const d of C.recurringDue(r, keys, upto)) {
        const card = r.card_id ? byId(S.cards, r.card_id) : null;
        if (r.kind === 'expense' && !card && !r.account_id) continue;
        rows.push({
          household_id: S.household.id, kind: r.kind, description: r.description, amount_cents: r.amount_cents,
          date: d.date, category_id: r.category_id, account_id: card ? null : r.account_id, card_id: card ? card.id : null,
          invoice_month: card ? C.invoiceMonthFor(card, d.date) : null,
          recurring_id: r.id, recurring_month: d.recurring_month,
          paid: card ? true : false, private: r.private, shared: r.shared, paid_by: r.paid_by || S.user.id,
        });
      }
    }
    if (rows.length) {
      const ins = await DB.upsertIgnore('transactions', rows, 'recurring_id,recurring_month');
      if (ins && ins.length) S.transactions = S.transactions.concat(ins);
    }
  } catch (e) { console.warn('contas fixas', e); }
  finally { generating = false; }
}

// ---------- Tempo real ----------
const pending = new Set(); let rtTimer = null;
function onRealtime(table, payload) {
  if (table === '__status') {
    S.realtime = payload === 'SUBSCRIBED' ? 'on' : (payload === 'CLOSED' || payload === 'CHANNEL_ERROR' || payload === 'TIMED_OUT') ? 'off' : S.realtime;
    updateSyncBadge();
    if (payload === 'CHANNEL_ERROR' || payload === 'TIMED_OUT') setTimeout(() => S.member && resubscribe(), 5000);
    return;
  }
  if (payload && payload.eventType === 'DELETE') {
    const id = payload.old && payload.old.id;
    const list = S[table];
    if (Array.isArray(list) && id && !list.some(x => x.id === id)) return; // não é nosso
  }
  pending.add(table);
  clearTimeout(rtTimer);
  rtTimer = setTimeout(flushRealtime, 350);
}
async function flushRealtime() {
  const tables = Array.from(pending); pending.clear();
  try {
    await Promise.all(tables.map(reloadTable));
    if (tables.includes('recurring')) await generateRecurring();
    render({ keepScroll: true });
  } catch (e) { console.warn(e); }
}
function resubscribe() { DB.subscribe(S.household.id, onRealtime); }

async function refreshEverything() {
  if (!S.member) return;
  try { await loadAll(); render({ keepScroll: true }); } catch (e) { console.warn(e); }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.member) {
    refreshEverything();
    if (S.realtime !== 'on') resubscribe();
  }
});
window.addEventListener('online', () => { S.online = true; updateSyncBadge(); refreshEverything(); if (S.member) resubscribe(); });
window.addEventListener('offline', () => { S.online = false; updateSyncBadge(); });

function updateSyncBadge() {
  const b = $('#sync'); if (!b) return;
  const ok = S.online && S.realtime === 'on';
  b.className = 'sync ' + (ok ? 'ok' : 'off');
  b.title = !S.online ? 'Sem internet' : ok ? 'Sincronizado em tempo real' : 'Reconectando…';
  b.textContent = !S.online ? 'offline' : ok ? 'ao vivo' : '…';
}

// ---------- Início ----------
let starting = false;
async function start() {
  if (starting) return; starting = true;
  try {
    if (!DB.configured) {
      showScreen(`<div class="auth-wrap"><div class="auth-card"><h1>Falta configurar</h1><p>Preencha o arquivo <b>config.js</b> com o Project URL e a Publishable key do Supabase.</p></div></div>`);
      return;
    }
    const session = await DB.auth.session();
    S.session = session; S.user = session ? session.user : null;
    if (S.recovering) return newPasswordScreen();
    if (!S.user) { DB.unsubscribe(); S.member = null; return authScreen('login'); }
    S.member = await DB.myMembership(S.user.id);
    if (!S.member) {
      const code = localStorage.getItem('nd-invite');
      return onboardingScreen(code);
    }
    localStorage.removeItem('nd-invite');
    showScreen('<div class="loading"><span class="spinner big"></span><p>Carregando…</p></div>');
    await loadAll();
    resubscribe();
    mountShell();
    render();
  } catch (e) {
    fail(e);
    showScreen(`<div class="auth-wrap"><div class="auth-card"><h2>Não foi possível carregar</h2><p>${esc(DB.niceError(e))}</p>
      <button class="btn primary block" id="retry">Tentar de novo</button><button class="btn block" id="out">Sair</button></div></div>`);
    $('#retry').onclick = () => start();
    $('#out').onclick = () => DB.auth.signOut();
  } finally { starting = false; }
}

if (DB.configured) {
  DB.auth.onChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') { S.recovering = true; setTimeout(newPasswordScreen, 0); return; }
    if (event === 'SIGNED_OUT') { DB.unsubscribe(); Object.assign(S, { session: null, user: null, member: null }); setTimeout(() => authScreen('login'), 0); return; }
    if (event === 'SIGNED_IN' && (!S.user || S.user.id !== session.user.id)) setTimeout(start, 0);
    if (session) S.session = session;
  });
}
