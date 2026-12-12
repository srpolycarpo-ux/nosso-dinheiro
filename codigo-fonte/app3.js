/* ===========================================================
   app3.js — estrutura da tela, navegação, painel e lançamentos
   =========================================================== */

const ROUTES = [
  { id: 'painel', label: 'Início', icon: '🏠' },
  { id: 'lancamentos', label: 'Lançamentos', icon: '📋' },
  { id: 'cartoes', label: 'Cartões', icon: '💳' },
  { id: 'contas', label: 'Contas', icon: '🏦' },
  { id: 'fixas', label: 'Contas fixas', icon: '🔁' },
  { id: 'orcamento', label: 'Orçamento', icon: '🎯' },
  { id: 'divisao', label: 'Divisão do casal', icon: '⚖️' },
  { id: 'investimentos', label: 'Investimentos', icon: '📈' },
  { id: 'metas', label: 'Metas', icon: '⭐' },
  { id: 'relatorios', label: 'Relatórios', icon: '📊' },
  { id: 'ajustes', label: 'Ajustes', icon: '⚙️' },
];
const MOBILE_TABS = ['painel', 'lancamentos', 'cartoes'];

function mountShell() {
  $('#app').className = 'shell';
  $('#app').innerHTML = `
  <aside class="sidebar" aria-label="Menu">
    <div class="side-brand"><img src="icons/icon-192.png" alt="" width="32" height="32"><span>Nosso Dinheiro</span></div>
    <nav>${ROUTES.map((r, i) => `${i === 4 ? '<div class="nav-sep">Mais</div>' : ''}<a href="#${r.id}" data-route="${r.id}"><span class="ico" aria-hidden="true">${r.icon}</span>${esc(r.label)}</a>`).join('')}</nav>
  </aside>
  <div class="main">
    <header class="topbar">
      <h1 id="page-title"></h1>
      <span id="sync" class="sync off">…</span>
      <button class="icon-btn" id="theme-btn" aria-label="Alternar tema claro/escuro">🌓</button>
    </header>
    <main id="view" tabindex="-1"></main>
  </div>
  <button class="fab" id="fab" aria-label="Novo lançamento">+</button>
  <nav class="tabbar" aria-label="Navegação">
    ${MOBILE_TABS.map(id => { const r = ROUTES.find(x => x.id === id); return `<a href="#${id}" data-route="${id}"><span aria-hidden="true">${r.icon}</span>${esc(r.label)}</a>`; }).join('')}
    <a href="#" id="more-btn"><span aria-hidden="true">☰</span>Mais</a>
  </nav>`;
  $('#fab').addEventListener('click', () => txForm());
  $('#theme-btn').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    localStorage.setItem('nd-theme', cur === 'dark' ? 'light' : 'dark'); applyTheme();
  });
  $('#more-btn').addEventListener('click', e => {
    e.preventDefault();
    openModal('Menu', `<div class="menu-grid">${ROUTES.filter(r => !MOBILE_TABS.includes(r.id)).map(r => `<a href="#${r.id}" class="menu-item" data-close><span aria-hidden="true">${r.icon}</span>${esc(r.label)}</a>`).join('')}</div>`, { noFocus: true });
    $$('.menu-item').forEach(a => a.addEventListener('click', closeModal));
  });
  updateSyncBadge();
}

function currentRoute() {
  const h = location.hash.replace('#', '');
  if (/access_token|error|type=/.test(h)) return 'painel';
  return ROUTES.some(r => r.id === h) ? h : 'painel';
}
window.addEventListener('hashchange', () => { if (!$('#modal').hidden) closeModal(); if (S.household && $('#view')) render(); });

const VIEWS = {}; // preenchido nos outros arquivos

function render(opts) {
  if (!$('#view')) return;
  opts = opts || {};
  const y = window.scrollY;
  S.route = currentRoute();
  const r = ROUTES.find(x => x.id === S.route);
  $('#page-title').textContent = r.label;
  document.title = r.label + ' · Nosso Dinheiro';
  $$('[data-route]').forEach(a => a.classList.toggle('active', a.dataset.route === S.route));
  const v = $('#view');
  try { v.innerHTML = VIEWS[S.route](); (VIEWS[S.route + '_bind'] || (() => {}))(v); }
  catch (e) { console.error(e); v.innerHTML = `<div class="empty"><p>Erro ao mostrar a tela: ${esc(e.message)}</p></div>`; }
  bindMonthNav(v);
  if (opts.keepScroll) window.scrollTo(0, y); else if (S.lastRoute !== S.route) window.scrollTo(0, 0);
  S.lastRoute = S.route;
}

// ---------- Gráficos (SVG simples, sem biblioteca) ----------
function barChartMonths(data) {
  // data: [{month, income, expense}] — duas séries, um eixo
  const W = 640, H = 220, P = { l: 8, r: 8, t: 12, b: 28 };
  const max = Math.max(1, ...data.map(d => Math.max(d.income, d.expense)));
  const gw = (W - P.l - P.r) / data.length;
  const bw = Math.min(22, gw / 3);
  const yv = v => P.t + (H - P.t - P.b) * (1 - v / max);
  let bars = '';
  data.forEach((d, i) => {
    const x = P.l + gw * i + gw / 2;
    const tip = `${C.monthLabel(d.month)} — Receitas ${brl(d.income)} · Despesas ${brl(d.expense)}`;
    bars += `<g class="bar-g"><title>${esc(tip)}</title>
      <rect x="${x - gw / 2}" y="${P.t}" width="${gw}" height="${H - P.t - P.b}" fill="transparent"/>
      <path class="s1" d="${roundedBar(x - bw - 1, yv(d.income), bw, H - P.b - yv(d.income))}"/>
      <path class="s2" d="${roundedBar(x + 1, yv(d.expense), bw, H - P.b - yv(d.expense))}"/>
      <text x="${x}" y="${H - 8}" text-anchor="middle" class="axis-t">${esc(C.monthLabel(d.month, true))}</text></g>`;
  });
  return `<div class="chart"><div class="legend"><span><i class="sw s1"></i>Receitas</span><span><i class="sw s2"></i>Despesas</span></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Receitas e despesas por mês">
      <line x1="${P.l}" x2="${W - P.r}" y1="${H - P.b}" y2="${H - P.b}" class="axis-l"/>${bars}</svg></div>`;
}
function roundedBar(x, y, w, h) {
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
function categoryBars(map, total, limit) {
  const rows = Object.entries(map).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return emptyState('Sem despesas neste período.');
  const shown = rows.slice(0, limit || 8);
  const rest = rows.slice(limit || 8).reduce((s, r) => s + r[1], 0);
  if (rest) shown.push(['__outros', rest]);
  const max = shown[0][1];
  return `<ul class="hbars">${shown.map(([id, v]) => `<li title="${esc((id === '__outros' ? 'Outras' : catName(id)) + ': ' + brl(v))}">
    <div class="hb-label"><i class="dot" style="background:${esc(id === '__outros' ? '#9ca3af' : catColor(id))}"></i>${esc(id === '__outros' ? 'Outras' : catName(id))}</div>
    <div class="hb-track"><div class="hb-fill" style="width:${Math.max(2, v * 100 / max).toFixed(1)}%"></div></div>
    <div class="hb-val">${brl(v)} <small>${total ? Math.round(v * 100 / total) : 0}%</small></div></li>`).join('')}</ul>`;
}

// ---------- Alertas ----------
function computeAlerts() {
  const out = [];
  const t = today();
  for (const b of C.budgetStatus(S.categories, S.transactions, S.month)) {
    if (b.level >= 50) out.push({ level: b.level >= 100 ? 'danger' : b.level >= 80 ? 'warn' : 'info', text: `Orçamento de ${b.category.name}: ${b.pct}% usado (${brl(b.spent)} de ${brl(b.budget)})` });
  }
  const late = [];
  for (const tx of S.transactions) {
    if (tx.kind !== 'expense' || tx.paid !== false || tx.card_id) continue;
    const d = C.daysBetween(t, tx.date);
    if (d < 0) late.push(tx);
    else if (d <= 3) out.push({ level: 'warn', text: `Vence ${d === 0 ? 'hoje' : 'em ' + d + ' dia(s)'}: ${tx.description} (${brl(tx.amount_cents)})`, id: tx.id });
  }
  if (late.length === 1) out.push({ level: 'danger', text: `Conta atrasada: ${late[0].description} (${brl(late[0].amount_cents)}) venceu em ${dbr(late[0].date)}` });
  else if (late.length > 1) out.push({ level: 'danger', text: `${late.length} contas atrasadas somando ${brl(late.reduce((s, x) => s + x.amount_cents, 0))}. Veja em Lançamentos › Pendentes.` });
  for (const card of activeCards()) {
    for (const m of [C.addMonths(C.monthOf(t), -1), C.monthOf(t), C.addMonths(C.monthOf(t), 1)]) {
      const st = C.invoiceStatus(card, S.transactions, m, t);
      if (st.remaining <= 0) continue;
      const d = C.daysBetween(t, st.due);
      if (st.status === 'atrasada') out.push({ level: 'danger', text: `Fatura ${card.name} atrasada: ${brl(st.remaining)} (venceu ${dbr(st.due)})` });
      else if (d >= 0 && d <= 5 && t >= st.closing) out.push({ level: 'warn', text: `Fatura ${card.name} vence ${d === 0 ? 'hoje' : 'em ' + d + ' dia(s)'}: ${brl(st.remaining)}` });
    }
    if (card.limit_cents > 0) {
      const used = C.cardDebt(S.transactions, card.id);
      if (used >= card.limit_cents * 0.9) out.push({ level: 'warn', text: `Cartão ${card.name}: ${Math.round(used * 100 / card.limit_cents)}% do limite usado` });
    }
  }
  const ss = storageStatus();
  if (ss && ss.worst.level !== 'ok') out.push({ level: ss.worst.level === 'critico' ? 'danger' : 'warn', text: `Armazenamento ${ss.worst.pct}% cheio. Veja em Ajustes › Armazenamento o que fazer.` });
  for (const inv of S.investments) {
    const d = C.daysBetween(inv.updated_on, t);
    if (d > 35) out.push({ level: 'info', text: `Investimento "${inv.name}" sem atualização há ${d} dias` });
  }
  const order = { danger: 0, warn: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

// ---------- Painel ----------
VIEWS.painel = function () {
  const t = today();
  const sum = C.monthSummary(S.transactions, S.month);
  const nw = C.netWorth(S.accounts, S.cards, S.transactions, S.investments);
  const bills = S.transactions.filter(x => x.kind === 'expense' && x.paid === false && !x.card_id && C.monthOf(x.date) <= S.month);
  const invoices = activeCards().map(card => {
    const m = C.openInvoiceMonth(card, t);
    const prev = C.invoiceStatus(card, S.transactions, C.addMonths(m, -1), t);
    return { card, st: prev.remaining > 0 ? prev : C.invoiceStatus(card, S.transactions, m, t) };
  }).filter(i => i.st.remaining > 0);
  const toPay = bills.reduce((s, x) => s + x.amount_cents, 0) + invoices.reduce((s, i) => s + i.st.remaining, 0);
  const payList = bills.map(b => ({ date: b.date, html: txRow(b) }))
    .concat(invoices.map(({ card, st }) => ({ date: st.due, html: `<li class="row" data-goto="cartoes" role="button" tabindex="0"><i class="dot" style="background:var(--series-1)"></i><div class="row-main"><strong>Fatura ${esc(card.name)}</strong><small>Vence ${dbr(st.due)} · ${invoiceBadge(st.status)}</small></div><div class="row-val neg">−${brl(st.remaining)}</div></li>` })))
    .sort((a, b) => a.date.localeCompare(b.date));
  const months = []; for (let i = 5; i >= 0; i--) months.push(C.addMonths(S.month, -i));
  const series = months.map(m => { const x = C.monthSummary(S.transactions, m); return { month: m, income: x.income, expense: x.expense }; });
  const alerts = computeAlerts();
  const free = sum.income - sum.expense;
  const last = S.transactions.slice().sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')).slice(0, 5);
  return `
  ${monthNav()}
  ${S.members.length < 2 ? `<div class="notice">Falta convidar seu par. <a href="#ajustes">Convidar agora</a></div>` : ''}
  ${!S.transactions.length ? `<div class="notice">Comece tocando no <b>+</b> para lançar um gasto ou uma receita.</div>` : ''}
  <section class="kpis">
    <div class="kpi hero"><span>Saldo nas contas</span><strong>${brl(nw.cash)}</strong></div>
    ${sum.income ? `<div class="kpi"><span>Ainda dá para gastar</span><strong class="${free < 0 ? 'neg' : 'pos'}">${brl(free)}</strong><small>receitas − gastos do mês</small></div>`
      : `<div class="kpi" data-goto="fixas" role="button" tabindex="0"><span>Ainda dá para gastar</span><strong class="sm">Lance o salário</strong><small>toque aqui para cadastrar a renda do mês</small></div>`}
    <div class="kpi"><span>Gastos do mês</span><strong>${brl(sum.expense)}</strong></div>
    <div class="kpi"><span>A pagar</span><strong>${brl(toPay)}</strong></div>
    <div class="kpi"><span>Receitas do mês</span><strong>${brl(sum.income)}</strong></div>
  </section>
  ${alerts.length ? `<ul class="alerts">${alerts.slice(0, 3).map(a => `<li class="al ${a.level}"><span aria-hidden="true">${a.level === 'danger' ? '⛔' : a.level === 'warn' ? '⚠️' : 'ℹ️'}</span>${esc(a.text)}</li>`).join('')}</ul>` : ''}
  ${payList.length ? `<section class="card"><h3>A pagar</h3><ul class="list">${payList.slice(0, 6).map(p => p.html).join('')}</ul>${payList.length > 6 ? '<p><a href="#lancamentos">Ver todas</a></p>' : ''}</section>` : ''}
  <div class="grid2">
    <section class="card"><h3>Gastos por categoria</h3>${categoryBars(C.byCategory(S.transactions, S.month, 'expense'), sum.expense, 6)}</section>
    <section class="card"><h3>Últimos 6 meses</h3>${barChartMonths(series)}</section>
  </div>
  ${(nw.investments || nw.debt) ? `<section class="card"><div class="mini-stats"><a href="#investimentos"><span>Investido</span><b>${brl(nw.investments)}</b></a><span><span>Patrimônio</span><b>${brl(nw.total)}</b></span></div></section>` : ''}
  ${last.length ? `<section class="card"><div class="card-head"><h3>Últimos lançamentos</h3><a href="#lancamentos">Ver todos</a></div><ul class="list">${last.map(txRow).join('')}</ul></section>` : ''}`;
};
VIEWS.painel_bind = root => { bindTxRows(root); $$('[data-goto]', root).forEach(el => el.addEventListener('click', () => { location.hash = el.dataset.goto; })); };

function invoiceBadge(status) {
  const map = { aberta: 'aberta', fechada: 'fechada', paga: 'paga', atrasada: 'atrasada', vazia: 'sem compras' };
  return `<span class="badge b-${status}">${map[status]}</span>`;
}

// ---------- Linha de lançamento ----------
function txRow(t) {
  const sign = t.kind === 'income' || (t.kind === 'adjustment' && t.amount_cents > 0) ? 'pos' : (t.kind === 'transfer' || t.kind === 'settlement' || t.kind === 'card_payment') ? 'neutral' : 'neg';
  let sub = [];
  if (t.kind === 'transfer') sub.push(`${accName(t.account_id)} → ${accName(t.to_account_id)}`);
  else if (t.kind === 'card_payment') sub.push(`Pagamento fatura ${cardName(t.card_id)} (${C.monthLabel(t.invoice_month, true)})`);
  else if (t.kind === 'settlement') sub.push(`Acerto: ${memberName(t.paid_by)} → ${memberName(t.to_user)}`);
  else if (t.kind === 'adjustment') sub.push(`Ajuste de saldo · ${accName(t.account_id)}`);
  else {
    sub.push(catName(t.category_id));
    sub.push(t.card_id ? `${cardName(t.card_id)} · fatura ${C.monthLabel(t.invoice_month, true)}` : accName(t.account_id));
  }
  if (t.installment_total > 1) sub.push(`${t.installment_no}/${t.installment_total}`);
  if (S.members.length > 1 && t.paid_by && ['expense', 'income'].includes(t.kind)) sub.push(memberName(t.paid_by));
  const tags = [];
  if (t.private) tags.push('<span class="badge b-priv">privado</span>');
  if (t.paid === false && !t.card_id) tags.push(`<span class="badge ${t.date < today() ? 'b-atrasada' : 'b-fechada'}">${t.kind === 'income' ? 'a receber' : 'a pagar'}</span>`);
  if (t.recurring_id) tags.push('<span class="badge">fixa</span>');
  if (t.receipt_path) tags.push('<span class="badge" title="Tem comprovante">📎</span>');
  const val = t.kind === 'adjustment' ? (t.amount_cents > 0 ? '+' : '') + brl(t.amount_cents) : (sign === 'pos' ? '+' : sign === 'neg' ? '−' : '') + brl(t.amount_cents).replace('-', '');
  return `<li class="row tx" data-tx="${esc(t.id)}" tabindex="0" role="button">
    <i class="dot" style="background:${esc(catColor(t.category_id))}"></i>
    <div class="row-main"><strong>${esc(t.description || kindLabel(t.kind))}</strong><small>${esc(dbr(t.date))} · ${esc(sub.join(' · '))} ${tags.join(' ')}</small></div>
    <div class="row-val ${sign}">${val}</div></li>`;
}
function kindLabel(k) { return { expense: 'Despesa', income: 'Receita', transfer: 'Transferência', card_payment: 'Pagamento de fatura', adjustment: 'Ajuste', settlement: 'Acerto' }[k] || k; }
function bindTxRows(root) {
  $$('[data-tx]', root).forEach(el => {
    const open = () => { const t = byId(S.transactions, el.dataset.tx); if (t) txDetails(t); };
    el.addEventListener('click', open);
    el.addEventListener('keydown', e => { if (e.key === 'Enter') open(); });
  });
}

// ---------- Lista de lançamentos ----------
VIEWS.lancamentos = function () {
  const f = S.filters;
  const q = f.text.trim().toLowerCase();
  let list = S.transactions.filter(t => C.txMonth(t) === S.month);
  if (f.kind) list = list.filter(t => f.kind === 'pending' ? (t.paid === false && !t.card_id) : f.kind === 'card' ? !!t.card_id : t.kind === f.kind);
  if (f.category) list = list.filter(t => t.category_id === f.category);
  if (f.account) list = list.filter(t => t.account_id === f.account || t.to_account_id === f.account || t.card_id === f.account);
  if (f.person) list = list.filter(t => t.paid_by === f.person);
  if (q) list = list.filter(t => (t.description + ' ' + (t.notes || '') + ' ' + catName(t.category_id)).toLowerCase().includes(q) || brl(t.amount_cents).includes(q));
  list.sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''));
  const sum = list.reduce((s, t) => { if (t.kind === 'income' && !t.card_id) s.in += t.amount_cents; else if (t.kind === 'expense') s.out += t.amount_cents; return s; }, { in: 0, out: 0 });
  // agrupa por dia
  const groups = {};
  list.forEach(t => { (groups[t.date] = groups[t.date] || []).push(t); });
  const sources = activeAccounts().map(a => ({ value: a.id, label: a.name })).concat(activeCards().map(c => ({ value: c.id, label: '💳 ' + c.name })));
  return `${monthNav()}
  <div class="filters">
    <input type="search" id="f-text" placeholder="Buscar…" value="${esc(f.text)}" aria-label="Buscar">
    <select id="f-kind" aria-label="Tipo">${options([{ value: 'expense', label: 'Despesas' }, { value: 'income', label: 'Receitas' }, { value: 'transfer', label: 'Transferências' }, { value: 'card', label: 'No cartão' }, { value: 'pending', label: 'Pendentes' }, { value: 'card_payment', label: 'Pagamentos de fatura' }], f.kind, 'Todos os tipos')}</select>
    <select id="f-cat" aria-label="Categoria">${options(S.categories.filter(c => !c.archived).map(c => ({ value: c.id, label: c.name })), f.category, 'Todas as categorias')}</select>
    <select id="f-acc" aria-label="Conta ou cartão">${options(sources, f.account, 'Contas e cartões')}</select>
    ${S.members.length > 1 ? `<select id="f-person" aria-label="Pessoa">${options(S.members.map(m => ({ value: m.user_id, label: m.display_name })), f.person, 'Os dois')}</select>` : ''}
  </div>
  <div class="sumline"><span>Entradas <b class="pos">${brl(sum.in)}</b></span><span>Saídas <b class="neg">${brl(sum.out)}</b></span><span>${list.length} lançamento(s)</span></div>
  ${list.length ? Object.keys(groups).map(d => `<h4 class="day">${esc(dbr(d))}</h4><ul class="list card">${groups[d].map(txRow).join('')}</ul>`).join('') : emptyState('Nenhum lançamento encontrado neste mês.', '<button class="btn primary" id="add-first">Novo lançamento</button>')}`;
};
VIEWS.lancamentos_bind = root => {
  bindTxRows(root);
  const set = (k, v) => { S.filters[k] = v; render({ keepScroll: true }); };
  const ft = $('#f-text', root);
  let timer; ft.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { set('text', ft.value); const n = $('#f-text'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); });
  $('#f-kind', root).addEventListener('change', e => set('kind', e.target.value));
  $('#f-cat', root).addEventListener('change', e => set('category', e.target.value));
  $('#f-acc', root).addEventListener('change', e => set('account', e.target.value));
  if ($('#f-person', root)) $('#f-person', root).addEventListener('change', e => set('person', e.target.value));
  const af = $('#add-first', root); if (af) af.addEventListener('click', () => txForm());
};

// ---------- Detalhes ----------
async function txDetails(t) {
  const canEdit = !t.private || t.created_by === S.user.id;
  const rows = [
    ['Tipo', kindLabel(t.kind)], ['Valor', brl(t.amount_cents)], ['Data', dbr(t.date)],
    t.category_id ? ['Categoria', catName(t.category_id)] : null,
    t.account_id ? ['Conta', accName(t.account_id)] : null,
    t.to_account_id ? ['Para a conta', accName(t.to_account_id)] : null,
    t.card_id ? ['Cartão', cardName(t.card_id) + ' · fatura de ' + C.monthLabel(t.invoice_month)] : null,
    t.installment_total > 1 ? ['Parcela', t.installment_no + ' de ' + t.installment_total] : null,
    t.paid_by ? ['Quem pagou', memberName(t.paid_by)] : null,
    ['expense', 'income'].includes(t.kind) && !t.card_id ? ['Situação', t.paid ? (t.kind === 'income' ? 'Recebido' : 'Pago') : (t.kind === 'income' ? 'A receber' : 'A pagar')] : null,
    t.kind === 'expense' ? ['Divisão', t.shared ? 'Compartilhada pelo casal' : 'Só de quem pagou'] : null,
    ['Visibilidade', t.private ? 'Privado (só você vê)' : 'Os dois veem'],
    t.notes ? ['Observação', t.notes] : null,
    ['Lançado por', memberName(t.created_by)],
  ].filter(Boolean);
  const isInst = t.installment_group && t.installment_total > 1;
  openModal(t.description || kindLabel(t.kind), `
    <dl class="details">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    ${t.receipt_path ? `<p class="form-actions left"><button class="btn" id="d-receipt">📎 Ver comprovante</button>${canEdit ? '<button class="btn" id="d-rmreceipt">Apagar comprovante</button>' : ''}</p>` : ''}
    ${canEdit ? `<div class="form-actions wrap">
      ${t.paid === false && !t.card_id ? `<button class="btn primary" id="d-pay">${t.kind === 'income' ? 'Marcar como recebido' : 'Marcar como pago'}</button>` : ''}
      ${t.paid === true && !t.card_id && ['expense', 'income'].includes(t.kind) ? `<button class="btn" id="d-unpay">Marcar como pendente</button>` : ''}
      ${isInst ? '<button class="btn" id="d-inst">Parcelas…</button>' : ''}
      <button class="btn" id="d-edit">Editar</button>
      <button class="btn danger" id="d-del">Excluir</button></div>` : ''}`, { noFocus: true });
  const on = (id, fn) => { const b = $(id); if (b) b.addEventListener('click', () => fn(b)); };
  on('#d-receipt', b => busy(b, async () => { const url = await DB.receiptUrl(t.receipt_path); window.open(url, '_blank', 'noopener'); }));
  on('#d-rmreceipt', async b => {
    if (!(await confirmBox('Apagar o comprovante deste lançamento? O lançamento continua.', 'Apagar', true))) return;
    try { await DB.deleteReceipt(t.receipt_path); await saveTx(t.id, { receipt_path: null }); loadUsage(); toast('Comprovante apagado.'); } catch (e) { fail(e); }
  });
  on('#d-pay', b => busy(b, async () => { await saveTx(t.id, { paid: true }); closeModal(); toast('Feito!'); }));
  on('#d-unpay', b => busy(b, async () => { await saveTx(t.id, { paid: false }); closeModal(); }));
  on('#d-edit', () => { closeModal(); txForm(t); });
  on('#d-inst', () => { closeModal(); installmentsDialog(t); });
  on('#d-del', async () => {
    if (isInst) return installmentsDialog(t, true);
    if (!(await confirmBox('Excluir este lançamento?', 'Excluir', true))) return;
    try {
      await DB.remove('transactions', t.id);
      if (t.receipt_path) DB.deleteReceipt(t.receipt_path);
      S.transactions = S.transactions.filter(x => x.id !== t.id);
      render({ keepScroll: true }); toast('Excluído.');
    } catch (e) { fail(e); }
  });
}

async function saveTx(id, patch) {
  const [row] = await DB.update('transactions', id, patch);
  S.transactions = S.transactions.map(x => x.id === id ? row : x);
  render({ keepScroll: true });
  return row;
}

// ---------- Parcelas: antecipar / cancelar ----------
function installmentsDialog(t, deleting) {
  const card = byId(S.cards, t.card_id);
  const group = S.transactions.filter(x => x.installment_group === t.installment_group).sort((a, b) => a.installment_no - b.installment_no);
  const open = card ? C.openInvoiceMonth(card, today()) : C.monthOf(today());
  const future = group.filter(x => x.invoice_month > open);
  const futureTotal = future.reduce((s, x) => s + x.amount_cents, 0);
  openModal('Parcelas', `
    <ul class="list compact">${group.map(x => `<li class="row"><div class="row-main"><strong>${x.installment_no}/${x.installment_total}</strong><small>Fatura ${esc(C.monthLabel(x.invoice_month))}${x.invoice_month > open ? '' : ' · já lançada'}</small></div><div class="row-val">${brl(x.amount_cents)}</div></li>`).join('')}</ul>
    <p class="muted">Parcelas futuras (depois da fatura aberta de ${esc(C.monthLabel(open))}): <b>${future.length}</b>, total <b>${brl(futureTotal)}</b>.</p>
    <div class="form-actions wrap">
      ${future.length && !deleting ? `<button class="btn" id="i-ant">Antecipar para a fatura atual</button>` : ''}
      ${future.length ? `<button class="btn" id="i-cancel">Cancelar parcelas futuras</button>` : ''}
      <button class="btn danger" id="i-one">Excluir só esta parcela</button>
      <button class="btn danger" id="i-all">Excluir a compra inteira</button>
    </div>`, { noFocus: true });
  const ant = $('#i-ant');
  if (ant) ant.addEventListener('click', () => busy(ant, async () => {
    const plan = C.anticipatePlan(future, open);
    if (!(await confirmBox(`Mover ${plan.length} parcela(s) (${brl(futureTotal)}) para a fatura de ${C.monthLabel(open)}?`, 'Antecipar'))) return;
    await DB.updateWhere('transactions', 'id', plan.map(p => p.id), { invoice_month: open });
    await reloadTable('transactions'); closeModal(); render(); toast('Parcelas antecipadas.');
  }));
  const cancel = $('#i-cancel');
  if (cancel) cancel.addEventListener('click', () => busy(cancel, async () => {
    if (!(await confirmBox(`Cancelar ${future.length} parcela(s) futura(s), total ${brl(futureTotal)}? As já lançadas continuam.`, 'Cancelar parcelas', true))) return;
    await DB.removeWhere('transactions', 'id', future.map(x => x.id));
    await reloadTable('transactions'); closeModal(); render(); toast('Parcelas futuras canceladas.');
  }));
  $('#i-one').addEventListener('click', e => busy(e.currentTarget, async () => {
    if (!(await confirmBox('Excluir só esta parcela?', 'Excluir', true))) return;
    await DB.remove('transactions', t.id); await reloadTable('transactions'); closeModal(); render();
  }));
  $('#i-all').addEventListener('click', e => busy(e.currentTarget, async () => {
    if (!(await confirmBox(`Excluir todas as ${group.length} parcelas desta compra?`, 'Excluir tudo', true))) return;
    await DB.removeWhere('transactions', 'id', group.map(x => x.id));
    if (t.receipt_path) DB.deleteReceipt(t.receipt_path);
    await reloadTable('transactions'); closeModal(); render(); toast('Compra excluída.');
  }));
}

// ---------- Formulário de lançamento ----------
function txForm(t, preset) {
  const editing = !!(t && t.id);
  t = Object.assign({ kind: 'expense', date: today(), paid: true, shared: true, private: false, paid_by: S.user.id }, preset || {}, t || {});
  if (!editing && !preset) {
    // lembra a última forma de pagamento usada
    const last = JSON.parse(localStorage.getItem('nd-last-src') || '{}');
    if (last.card && byId(S.cards, last.card)) t.card_id = last.card;
    else if (last.acc && byId(S.accounts, last.acc)) t.account_id = last.acc;
  }
  if (!t.account_id && !t.card_id) t.account_id = (activeAccounts()[0] || {}).id;
  const kinds = editing ? [t.kind] : ['expense', 'income', 'transfer'];
  if (!['expense', 'income', 'transfer'].includes(t.kind)) return simpleEditForm(t);
  const isInst = editing && t.installment_total > 1;
  const src = t.card_id ? 'card:' + t.card_id : 'acc:' + (t.account_id || '');
  const srcOpts = activeAccounts().map(a => ({ value: 'acc:' + a.id, label: '🏦 ' + a.name }))
    .concat(activeCards().map(c => ({ value: 'card:' + c.id, label: '💳 ' + c.name })));
  const m = openModal(editing ? 'Editar lançamento' : 'Novo lançamento', `
  <form id="tx-form" novalidate>
    <div class="seg" role="radiogroup">${kinds.map(k => `<label><input type="radio" name="kind" value="${k}" ${t.kind === k ? 'checked' : ''}><span>${kindLabel(k)}</span></label>`).join('')}</div>
    <div class="row2">
      ${field('Valor (R$)', moneyInput('amount', editing ? t.amount_cents : null, 'required class="big"'))}
      ${field('Data', `<input type="date" name="date" value="${esc(t.date)}" required>`)}
    </div>
    ${field('Descrição', `<input name="description" maxlength="120" value="${esc(t.description || '')}" placeholder="Ex.: Mercado">`)}
    <div data-show="expense income">${field('Categoria', `<select name="category_id"></select>`)}</div>
    <div data-show="expense income">${field('Pago com / recebido em', `<select name="source" ${isInst ? 'disabled' : ''}>${options(t.kind === 'income' ? srcOpts.filter(o => o.value.startsWith('acc:')) : srcOpts, src)}</select>`, isInst ? 'Para trocar o cartão de uma compra parcelada, exclua e lance de novo.' : '')}</div>
    <div data-show="expense" data-card class="row2">
      ${!editing ? field('Parcelas', `<select name="installments">${Array.from({ length: 24 }, (_, i) => `<option value="${i + 1}">${i === 0 ? 'À vista' : (i + 1) + 'x'}</option>`).join('')}</select>`) : ''}
      ${field('Fatura', `<input type="month" name="invoice_month" value="${esc(t.invoice_month || '')}">`, 'Calculada pelo fechamento; mude só se precisar.')}
    </div>
    <div data-show="transfer" class="row2">
      ${field('De', `<select name="from_acc">${accOptions(t.account_id)}</select>`)}
      ${field('Para', `<select name="to_acc">${accOptions(t.to_account_id || (activeAccounts()[1] || {}).id)}</select>`)}
    </div>
    <div data-show="expense income" data-acc>${check('paid', 'Já está pago / recebido', t.paid)}</div>
    <details class="more" ${t.notes || t.receipt_path || t.private || (t.paid_by && t.paid_by !== S.user.id) ? 'open' : ''}><summary>Mais opções</summary>
      ${S.members.length > 1 ? `<div data-show="expense income">${field('Quem gastou / recebeu', `<select name="paid_by">${memberOptions(t.paid_by)}</select>`)}</div>
      ${S.household.split_mode !== 'joint' ? `<div data-show="expense">${check('shared', 'Despesa do casal (entra na divisão)', t.shared)}</div>` : ''}` : ''}
      <div data-show="expense income transfer">${check('private', 'Privado — só eu vejo', t.private)}</div>
      ${field('Observação', `<textarea name="notes" maxlength="500" rows="2">${esc(t.notes || '')}</textarea>`)}
      ${field('Comprovante (foto ou PDF, até 5 MB)', '<input type="file" name="receipt" accept="image/*,application/pdf">', t.receipt_path ? 'Já existe um comprovante; enviar outro substitui.' : '')}
    </details>
    <div class="form-actions">
      <button type="button" class="btn" data-close>Cancelar</button>
      <button class="btn primary" type="submit">Salvar</button>
    </div>
  </form>`, { noFocus: false });
  const f = $('#tx-form', m);
  const refresh = () => {
    const kind = f.elements.kind.value;
    const isCard = f.elements.source && f.elements.source.value.startsWith('card:');
    $$('[data-show]', f).forEach(el => { el.hidden = !el.dataset.show.split(' ').includes(kind); });
    $$('[data-card]', f).forEach(el => { if (kind === 'expense') el.hidden = !isCard; });
    $$('[data-acc]', f).forEach(el => { if (kind !== 'transfer') el.hidden = isCard; });
    const cs = f.elements.category_id; const cur = cs.value || t.category_id;
    cs.innerHTML = catOptions(kind === 'income' ? 'income' : 'expense', cur);
    // receita só em conta
    if (f.elements.source && !isInst) {
      const sel = f.elements.source.value;
      const opts = kind === 'income' ? srcOpts.filter(o => o.value.startsWith('acc:')) : srcOpts;
      f.elements.source.innerHTML = options(opts, opts.some(o => o.value === sel) ? sel : (opts[0] || {}).value);
    }
    updateInvoice();
  };
  const updateInvoice = () => {
    const s = f.elements.source && f.elements.source.value;
    if (!s || !s.startsWith('card:') || isInst) return;
    const card = byId(S.cards, s.slice(5));
    if (card && f.elements.date.value && !f.elements.invoice_month.dataset.touched) f.elements.invoice_month.value = C.invoiceMonthFor(card, f.elements.date.value);
  };
  $$('input[name=kind]', f).forEach(r => r.addEventListener('change', refresh));
  if (f.elements.source) f.elements.source.addEventListener('change', () => { f.elements.invoice_month.dataset.touched = ''; refresh(); });
  f.elements.date.addEventListener('change', updateInvoice);
  f.elements.invoice_month.addEventListener('change', () => { f.elements.invoice_month.dataset.touched = '1'; });
  f.elements.date.addEventListener('change', () => { if (!editing) f.elements.paid.checked = f.elements.date.value <= today(); });
  refresh();
  if (editing && t.invoice_month) f.elements.invoice_month.value = t.invoice_month;

  const submit = (btn, again) => busy(btn, async () => {
    const kind = f.elements.kind.value;
    const amount = readMoney(f, 'amount');
    if (amount <= 0) throw new Error('Informe um valor maior que zero.');
    const date = f.elements.date.value;
    if (!date) throw new Error('Informe a data.');
    const base = {
      kind, amount_cents: amount, date, description: f.elements.description.value.trim(),
      notes: f.elements.notes.value.trim() || null, private: f.elements.private.checked,
    };
    if (kind === 'transfer') {
      Object.assign(base, { account_id: f.elements.from_acc.value, to_account_id: f.elements.to_acc.value, category_id: null, card_id: null, invoice_month: null, paid: true, shared: false, paid_by: S.user.id });
      if (!base.account_id || !base.to_account_id) throw new Error('Escolha as duas contas.');
      if (base.account_id === base.to_account_id) throw new Error('As contas de origem e destino precisam ser diferentes.');
      if (!base.description) base.description = 'Transferência';
    } else {
      const s = isInst ? (t.card_id ? 'card:' + t.card_id : 'acc:' + t.account_id) : f.elements.source.value;
      if (!s || s.endsWith(':')) throw new Error('Cadastre uma conta ou cartão primeiro (menu Contas / Cartões).');
      const isCard = s.startsWith('card:');
      Object.assign(base, {
        category_id: f.elements.category_id.value || null,
        account_id: isCard ? null : s.slice(4), card_id: isCard ? s.slice(5) : null,
        to_account_id: null,
        paid: isCard ? true : f.elements.paid.checked,
        paid_by: f.elements.paid_by ? f.elements.paid_by.value : S.user.id,
        shared: kind === 'expense' && f.elements.shared ? f.elements.shared.checked : (kind === 'expense'),
      });
      if (isCard) {
        const card = byId(S.cards, base.card_id);
        base.invoice_month = f.elements.invoice_month.value || C.invoiceMonthFor(card, date);
      } else base.invoice_month = null;
      if (!base.description) base.description = catName(base.category_id) !== 'Sem categoria' ? catName(base.category_id) : kindLabel(kind);
      localStorage.setItem('nd-last-src', JSON.stringify(isCard ? { card: base.card_id } : { acc: base.account_id }));
    }
    const file = f.elements.receipt.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) throw new Error('O comprovante precisa ter até 5 MB.');
      base.receipt_path = await DB.uploadReceipt(S.household.id, await compressImage(file));
      if (editing && t.receipt_path) DB.deleteReceipt(t.receipt_path);
    }
    if (editing) {
      await saveTx(t.id, base);
      toast('Lançamento atualizado.');
    } else {
      const n = base.card_id ? Number(f.elements.installments.value) : 1;
      let rows;
      if (n > 1) {
        const card = byId(S.cards, base.card_id);
        const group = uuid();
        const first = base.invoice_month;
        rows = C.buildInstallments(card, { amount_cents: amount, installments: n, date }).map((p, i) => Object.assign({}, base, {
          amount_cents: p.amount_cents, invoice_month: C.addMonths(first, i), installment_group: group, installment_no: p.installment_no, installment_total: n,
        }));
      } else rows = [base];
      rows.forEach(r => { r.household_id = S.household.id; });
      const ins = await DB.insert('transactions', rows);
      S.transactions = S.transactions.concat(ins);
      toast(n > 1 ? `Compra lançada em ${n} parcelas.` : 'Lançado!');
    }
    closeModal(); render({ keepScroll: true });
    if (again) txForm(null, { kind: base.kind });
  });
  f.addEventListener('submit', e => { e.preventDefault(); submit($('button[type=submit]', f)); });
  const more = $('#tx-save-more', f); if (more) more.addEventListener('click', () => submit(more, true));
}

// Edição simples (pagamento de fatura, ajuste, acerto): valor, data, descrição
function simpleEditForm(t) {
  const m = openModal('Editar ' + kindLabel(t.kind).toLowerCase(), `<form id="se-form">
    ${field('Valor (R$)', moneyInput('amount', t.amount_cents, 'required'))}
    ${field('Data', `<input type="date" name="date" value="${esc(t.date)}" required>`)}
    ${field('Descrição', `<input name="description" maxlength="120" value="${esc(t.description || '')}">`)}
    <div class="form-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  const f = $('#se-form', m);
  f.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button.primary', f), async () => {
      const amount = readMoney(f, 'amount', t.kind === 'adjustment');
      if (amount === 0) throw new Error('Valor inválido.');
      await saveTx(t.id, { amount_cents: amount, date: f.elements.date.value, description: f.elements.description.value.trim() });
      closeModal(); toast('Atualizado.');
    });
  });
}
