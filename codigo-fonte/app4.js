/* ===========================================================
   app4.js — cartões, contas, contas fixas, orçamento, divisão,
   investimentos e metas
   =========================================================== */

// Salvar genérico (inserir ou atualizar) e atualizar o estado local
async function saveRow(table, id, data) {
  if (id) {
    const [row] = await DB.update(table, id, data);
    S[table] = S[table].map(x => x.id === id ? row : x);
    return row;
  }
  const [row] = await DB.insert(table, [Object.assign({ household_id: S.household.id }, data)]);
  S[table] = S[table].concat([row]);
  return row;
}
async function deleteRow(table, id, question) {
  if (!(await confirmBox(question, 'Excluir', true))) return false;
  try { await DB.remove(table, id); S[table] = S[table].filter(x => x.id !== id); render({ keepScroll: true }); toast('Excluído.'); return true; }
  catch (e) { fail(e); return false; }
}

// ======================= CARTÕES =======================
VIEWS.cartoes = function () {
  const t = today();
  const cards = S.cards.filter(c => !c.archived);
  if (!cards.length) return emptyState('Nenhum cartão cadastrado.', '<button class="btn primary" id="card-new">Cadastrar cartão</button>');
  S.cardSel = byId(cards, S.cardSel) ? S.cardSel : cards[0].id;
  const card = byId(cards, S.cardSel);
  const open = C.openInvoiceMonth(card, t);
  S.invMonth = S.invMonth && S.invMonthCard === card.id ? S.invMonth : open;
  S.invMonthCard = card.id;
  const st = C.invoiceStatus(card, S.transactions, S.invMonth, t);
  const items = S.transactions.filter(x => x.card_id === card.id && x.invoice_month === S.invMonth).sort((a, b) => b.date.localeCompare(a.date) || (a.installment_no || 0) - (b.installment_no || 0));
  const debt = C.cardDebt(S.transactions, card.id);
  const next = []; for (let i = 0; i < 6; i++) { const m = C.addMonths(open, i); next.push({ m, total: C.invoiceTotal(S.transactions, card.id, m) }); }
  return `
  <div class="chips">${cards.map(c => `<button class="chip ${c.id === card.id ? 'on' : ''}" data-card="${esc(c.id)}">💳 ${esc(c.name)}</button>`).join('')}<button class="chip" id="card-new">+ Cartão</button></div>
  <section class="card">
    <div class="card-head"><h3>${esc(card.name)}</h3><button class="btn small" id="card-edit">Editar cartão</button></div>
    <p class="muted">Fecha dia ${card.closing_day} · vence dia ${card.due_day}${card.limit_cents ? ` · limite ${brl(card.limit_cents)} · disponível <b>${brl(card.limit_cents - debt)}</b>` : ''}</p>
    ${card.limit_cents ? `<div class="progress"><div style="width:${Math.min(100, Math.max(0, debt * 100 / card.limit_cents)).toFixed(1)}%"></div></div>` : ''}
  </section>
  <div class="month-nav"><button class="icon-btn" data-inv="-1" aria-label="Fatura anterior">‹</button><strong>Fatura de ${esc(C.monthLabel(S.invMonth))}</strong><button class="icon-btn" data-inv="1" aria-label="Próxima fatura">›</button></div>
  <section class="kpis small">
    <div class="kpi"><span>Total da fatura</span><strong>${brl(st.total)}</strong><small>${invoiceBadge(st.status)}</small></div>
    <div class="kpi"><span>Pago</span><strong>${brl(st.paid)}</strong></div>
    <div class="kpi"><span>Falta pagar</span><strong class="${st.remaining ? 'neg' : ''}">${brl(st.remaining)}</strong></div>
    <div class="kpi"><span>Fecha / vence</span><strong class="sm">${dbr(st.closing)} · ${dbr(st.due)}</strong></div>
  </section>
  <div class="form-actions left">
    <button class="btn primary" id="inv-buy">+ Compra no cartão</button>
    ${st.remaining > 0 ? '<button class="btn" id="inv-pay">Pagar fatura</button>' : ''}
    ${S.invMonth !== open ? '<button class="btn" id="inv-open">Ir para a fatura aberta</button>' : ''}
  </div>
  <section class="card"><h3>Compras desta fatura</h3>${items.length ? `<ul class="list">${items.map(txRow).join('')}</ul>` : emptyState('Nenhuma compra nesta fatura.')}</section>
  <section class="card"><h3>Próximas faturas (parcelas já lançadas)</h3><ul class="list compact">${next.map(n => `<li class="row" data-invm="${n.m}"><div class="row-main">${esc(C.monthLabel(n.m))}</div><div class="row-val">${brl(n.total)}</div></li>`).join('')}</ul></section>`;
};
VIEWS.cartoes_bind = root => {
  bindTxRows(root);
  const nb = $('#card-new', root); if (nb) nb.addEventListener('click', () => cardForm());
  $$('[data-card]', root).forEach(b => b.addEventListener('click', () => { S.cardSel = b.dataset.card; S.invMonth = null; render(); }));
  if (!S.cardSel) return;
  const card = byId(S.cards, S.cardSel); if (!card) return;
  $('#card-edit', root).addEventListener('click', () => cardForm(card));
  $$('[data-inv]', root).forEach(b => b.addEventListener('click', () => { S.invMonth = C.addMonths(S.invMonth, Number(b.dataset.inv)); render({ keepScroll: true }); }));
  $$('[data-invm]', root).forEach(b => b.addEventListener('click', () => { S.invMonth = b.dataset.invm; render(); }));
  const io = $('#inv-open', root); if (io) io.addEventListener('click', () => { S.invMonth = null; render(); });
  $('#inv-buy', root).addEventListener('click', () => txForm(null, { kind: 'expense', card_id: card.id, account_id: null }));
  const pay = $('#inv-pay', root); if (pay) pay.addEventListener('click', () => payInvoiceForm(card, S.invMonth));
};

function cardForm(c) {
  c = c || {};
  const m = openModal(c.id ? 'Editar cartão' : 'Novo cartão', `<form id="card-form">
    ${field('Nome', `<input name="name" maxlength="60" required value="${esc(c.name || '')}" placeholder="Ex.: Nubank Erick">`)}
    <div class="row2">${field('Dia do fechamento', `<input name="closing_day" type="number" min="1" max="31" required value="${esc(c.closing_day || '')}">`, 'Compras a partir deste dia vão para a fatura seguinte')}
    ${field('Dia do vencimento', `<input name="due_day" type="number" min="1" max="31" required value="${esc(c.due_day || '')}">`)}</div>
    ${field('Limite (R$)', moneyInput('limit', c.limit_cents || 0))}
    ${field('Conta usada para pagar', `<select name="pay_account_id">${accOptions(c.pay_account_id, 'Escolher na hora')}</select>`)}
    ${c.id ? check('archived', 'Arquivar (esconder) este cartão', c.archived) : ''}
    <div class="form-actions">${c.id ? '<button type="button" class="btn danger" id="card-del">Excluir</button>' : ''}<button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  const f = $('#card-form', m);
  f.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button.primary', f), async () => {
      const cd = Number(f.elements.closing_day.value), dd = Number(f.elements.due_day.value);
      if (!(cd >= 1 && cd <= 31 && dd >= 1 && dd <= 31)) throw new Error('Dias devem ser entre 1 e 31.');
      if (!f.elements.name.value.trim()) throw new Error('Digite o nome do cartão.');
      const row = await saveRow('cards', c.id, { name: f.elements.name.value.trim(), closing_day: cd, due_day: dd, limit_cents: readMoney(f, 'limit'), pay_account_id: f.elements.pay_account_id.value || null, archived: f.elements.archived ? f.elements.archived.checked : false });
      S.cardSel = row.id; closeModal(); render(); toast('Cartão salvo.');
    });
  });
  const del = $('#card-del', m);
  if (del) del.addEventListener('click', async () => {
    closeModal();
    await deleteRow('cards', c.id, 'Excluir o cartão e TODAS as compras e pagamentos dele? Se quiser só esconder, use "Arquivar".');
    await reloadTable('transactions'); render();
  });
}

function payInvoiceForm(card, month) {
  const st = C.invoiceStatus(card, S.transactions, month, today());
  if (!activeAccounts().length) return toast('Cadastre uma conta bancária primeiro.', 'error');
  const m = openModal('Pagar fatura ' + card.name, `<form id="pay-form">
    <p class="muted">Fatura de ${esc(C.monthLabel(month))} · falta ${brl(st.remaining)}. O pagamento sai da conta, mas <b>não conta como despesa</b> (as compras já contaram).</p>
    ${field('Valor pago (R$)', moneyInput('amount', st.remaining, 'required'))}
    <div class="row2">${field('Data', `<input type="date" name="date" value="${today()}" required>`)}
    ${field('Conta', `<select name="account_id">${accOptions(card.pay_account_id)}</select>`)}</div>
    <div class="form-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Registrar pagamento</button></div></form>`);
  const f = $('#pay-form', m);
  f.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button.primary', f), async () => {
      const amount = readMoney(f, 'amount');
      if (amount <= 0) throw new Error('Informe o valor.');
      const [row] = await DB.insert('transactions', [{ household_id: S.household.id, kind: 'card_payment', amount_cents: amount, date: f.elements.date.value, account_id: f.elements.account_id.value, card_id: card.id, invoice_month: month, description: 'Pagamento fatura ' + card.name, paid: true, shared: false, paid_by: S.user.id }]);
      S.transactions.push(row); closeModal(); render({ keepScroll: true }); toast('Pagamento registrado.');
    });
  });
}

// ======================= CONTAS =======================
const ACC_TYPES = { corrente: 'Conta corrente', poupanca: 'Poupança', carteira: 'Dinheiro / carteira', outra: 'Outra' };
VIEWS.contas = function () {
  const list = S.accounts.slice().sort((a, b) => (a.archived - b.archived) || a.name.localeCompare(b.name, 'pt-BR'));
  const total = list.filter(a => !a.archived).reduce((s, a) => s + C.accountBalance(a, S.transactions), 0);
  const sel = byId(S.accounts, S.accSel);
  let statement = '';
  if (sel) {
    const txs = S.transactions.filter(t => (t.account_id === sel.id || t.to_account_id === sel.id) && C.monthOf(t.date) === S.month && C.accountEffect(Object.assign({}, t, { paid: true }), sel.id) !== 0)
      .sort((a, b) => b.date.localeCompare(a.date));
    statement = `<section class="card"><div class="card-head"><h3>Extrato — ${esc(sel.name)}</h3><button class="btn small" id="acc-close">Fechar</button></div>${monthNav()}
      ${txs.length ? `<ul class="list">${txs.map(txRow).join('')}</ul>` : emptyState('Sem movimentação neste mês.')}</section>`;
  }
  return `<section class="kpis small"><div class="kpi hero"><span>Saldo total</span><strong class="${total < 0 ? 'neg' : ''}">${brl(total)}</strong></div></section>
  <div class="form-actions left"><button class="btn primary" id="acc-new">+ Conta</button><button class="btn" id="acc-transfer">Transferir entre contas</button></div>
  <section class="card"><ul class="list">${list.map(a => {
    const b = C.accountBalance(a, S.transactions);
    return `<li class="row ${a.archived ? 'archived' : ''}"><div class="row-main"><strong>${esc(a.name)}</strong><small>${esc(ACC_TYPES[a.type] || '')}${a.archived ? ' · arquivada' : ''}</small></div>
      <div class="row-val ${b < 0 ? 'neg' : ''}">${brl(b)}</div>
      <div class="row-actions"><button class="btn small" data-stmt="${esc(a.id)}">Extrato</button><button class="btn small" data-rec="${esc(a.id)}">Conciliar</button><button class="btn small" data-edit="${esc(a.id)}">Editar</button></div></li>`;
  }).join('')}</ul></section>${statement}`;
};
VIEWS.contas_bind = root => {
  bindTxRows(root);
  $('#acc-new', root).addEventListener('click', () => accountForm());
  $('#acc-transfer', root).addEventListener('click', () => {
    if (activeAccounts().length < 2) return toast('Cadastre pelo menos duas contas.', 'error');
    txForm(null, { kind: 'transfer' });
  });
  $$('[data-edit]', root).forEach(b => b.addEventListener('click', () => accountForm(byId(S.accounts, b.dataset.edit))));
  $$('[data-rec]', root).forEach(b => b.addEventListener('click', () => reconcileForm(byId(S.accounts, b.dataset.rec))));
  $$('[data-stmt]', root).forEach(b => b.addEventListener('click', () => { S.accSel = b.dataset.stmt; render({ keepScroll: true }); }));
  const cl = $('#acc-close', root); if (cl) cl.addEventListener('click', () => { S.accSel = null; render({ keepScroll: true }); });
};

function accountForm(a) {
  a = a || {};
  const m = openModal(a.id ? 'Editar conta' : 'Nova conta', `<form id="acc-form">
    ${field('Nome', `<input name="name" maxlength="60" required value="${esc(a.name || '')}" placeholder="Ex.: Itaú conjunta">`)}
    ${field('Tipo', `<select name="type">${options(Object.entries(ACC_TYPES).map(([value, label]) => ({ value, label })), a.type || 'corrente')}</select>`)}
    ${field('Saldo inicial (R$)', moneyInput('initial', a.initial_balance_cents || 0), 'Saldo da conta no dia em que você começou a usar o app. Pode ser negativo.')}
    ${a.id ? check('archived', 'Arquivar (esconder) esta conta', a.archived) : ''}
    <div class="form-actions">${a.id ? '<button type="button" class="btn danger" id="acc-del">Excluir</button>' : ''}<button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  const f = $('#acc-form', m);
  f.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button.primary', f), async () => {
      if (!f.elements.name.value.trim()) throw new Error('Digite o nome.');
      await saveRow('accounts', a.id, { name: f.elements.name.value.trim(), type: f.elements.type.value, initial_balance_cents: readMoney(f, 'initial', true), archived: f.elements.archived ? f.elements.archived.checked : false });
      closeModal(); render(); toast('Conta salva.');
    });
  });
  const del = $('#acc-del', m);
  if (del) del.addEventListener('click', async () => {
    closeModal();
    if (await deleteRow('accounts', a.id, 'Excluir a conta e TODOS os lançamentos dela? Se quiser só esconder, use "Arquivar".')) { await reloadTable('transactions'); render(); }
  });
}

function reconcileForm(a) {
  const appBal = C.accountBalance(a, S.transactions);
  const m = openModal('Conciliar ' + a.name, `<form id="rec-form">
    <p>Saldo no app: <b>${brl(appBal)}</b>. Digite o saldo que aparece no app/extrato do banco hoje. A diferença vira um lançamento de <b>ajuste</b> (não conta como receita nem despesa).</p>
    ${field('Saldo real no banco (R$)', moneyInput('bank', appBal, 'required'))}
    <div class="form-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Conciliar</button></div></form>`);
  const f = $('#rec-form', m);
  f.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button.primary', f), async () => {
      const diff = C.reconcileAdjustment(appBal, readMoney(f, 'bank', true));
      if (diff === 0) { closeModal(); return toast('Saldo já confere. 👍'); }
      const [row] = await DB.insert('transactions', [{ household_id: S.household.id, kind: 'adjustment', amount_cents: diff, date: today(), account_id: a.id, description: 'Ajuste de conciliação', paid: true, shared: false, paid_by: S.user.id }]);
      S.transactions.push(row); closeModal(); render(); toast('Ajuste de ' + brl(diff) + ' lançado.');
    });
  });
}

// ======================= CONTAS FIXAS =======================
VIEWS.fixas = function () {
  const list = S.recurring.slice().sort((a, b) => (b.active - a.active) || a.day_of_month - b.day_of_month);
  const total = list.filter(r => r.active && r.kind === 'expense').reduce((s, r) => s + r.amount_cents, 0);
  return `<p class="muted">Contas que se repetem todo mês (aluguel, luz, internet, salário…). O app cria o lançamento de cada mês automaticamente, uma única vez, como <b>conta a pagar</b>.</p>
  <section class="kpis small"><div class="kpi"><span>Despesas fixas por mês</span><strong>${brl(total)}</strong></div></section>
  <div class="form-actions left"><button class="btn primary" id="rec-new">+ Conta fixa</button></div>
  <section class="card">${list.length ? `<ul class="list">${list.map(r => `<li class="row ${r.active ? '' : 'archived'}" data-rec="${esc(r.id)}" role="button" tabindex="0">
    <i class="dot" style="background:${esc(catColor(r.category_id))}"></i>
    <div class="row-main"><strong>${esc(r.description)}</strong><small>Todo dia ${r.day_of_month} · ${esc(r.card_id ? '💳 ' + cardName(r.card_id) : accName(r.account_id))} · ${esc(catName(r.category_id))}${r.active ? '' : ' · pausada'}${r.end_month ? ' · até ' + esc(C.monthLabel(r.end_month, true)) : ''} ${r.private ? '<span class="badge b-priv">privado</span>' : ''}</small></div>
    <div class="row-val ${r.kind === 'income' ? 'pos' : 'neg'}">${brl(r.amount_cents)}</div></li>`).join('')}</ul>` : emptyState('Nenhuma conta fixa cadastrada.')}</section>`;
};
VIEWS.fixas_bind = root => {
  $('#rec-new', root).addEventListener('click', () => recurringForm());
  $$('[data-rec]', root).forEach(el => el.addEventListener('click', () => recurringForm(byId(S.recurring, el.dataset.rec))));
};
function recurringForm(r) {
  const editing = !!(r && r.id);
  r = Object.assign({ kind: 'expense', active: true, shared: true, private: false, start_month: C.monthOf(today()), day_of_month: 10, paid_by: S.user.id, account_id: (activeAccounts()[0] || {}).id }, r || {});
  if (editing && r.private && r.created_by !== S.user.id) return;
  const src = r.card_id ? 'card:' + r.card_id : 'acc:' + (r.account_id || '');
  const srcOpts = activeAccounts().map(a => ({ value: 'acc:' + a.id, label: '🏦 ' + a.name })).concat(activeCards().map(c => ({ value: 'card:' + c.id, label: '💳 ' + c.name })));
  const m = openModal(editing ? 'Editar conta fixa' : 'Nova conta fixa', `<form id="rec-form">
    <div class="seg">${['expense', 'income'].map(k => `<label><input type="radio" name="kind" value="${k}" ${r.kind === k ? 'checked' : ''}><span>${kindLabel(k)}</span></label>`).join('')}</div>
    ${field('Descrição', `<input name="description" maxlength="120" required value="${esc(r.description || '')}" placeholder="Ex.: Aluguel">`)}
    <div class="row2">${field('Valor (R$)', moneyInput('amount', r.amount_cents, 'required'))}${field('Dia do mês', `<input type="number" name="day" min="1" max="31" value="${esc(r.day_of_month)}" required>`)}</div>
    ${field('Categoria', `<select name="category_id">${catOptions(r.kind, r.category_id)}</select>`)}
    ${field('Pago com / recebido em', `<select name="source">${options(srcOpts, src)}</select>`)}
    <div class="row2">${field('Começa em', monthInput('start', r.start_month))}${field('Termina em (opcional)', monthInput('end', r.end_month))}</div>
    ${S.members.length > 1 ? field('Quem paga', `<select name="paid_by">${memberOptions(r.paid_by)}</select>`) + (S.household.split_mode !== 'joint' ? check('shared', 'Despesa do casal (entra na divisão)', r.shared) : '') : ''}
    ${check('private', 'Privado — só eu vejo', r.private)}
    ${check('active', 'Ativa', r.active)}
    <p class="muted">Mudanças valem para os próximos meses; lançamentos já criados não mudam.</p>
    <div class="form-actions">${editing ? '<button type="button" class="btn danger" id="rec-del">Excluir</button>' : ''}<button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  const f = $('#rec-form', m);
  $$('input[name=kind]', f).forEach(x => x.addEventListener('change', () => { f.elements.category_id.innerHTML = catOptions(f.elements.kind.value); }));
  f.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button.primary', f), async () => {
      const amount = readMoney(f, 'amount'); if (amount <= 0) throw new Error('Informe o valor.');
      const day = Number(f.elements.day.value); if (!(day >= 1 && day <= 31)) throw new Error('Dia inválido.');
      const s = f.elements.source.value; if (!s || s.endsWith(':')) throw new Error('Cadastre uma conta primeiro.');
      const isCard = s.startsWith('card:');
      if (f.elements.kind.value === 'income' && isCard) throw new Error('Receita precisa entrar numa conta, não no cartão.');
      const start = f.elements.start.value; if (!start) throw new Error('Informe o mês de início.');
      const end = f.elements.end.value || null;
      if (end && end < start) throw new Error('O mês final é antes do inicial.');
      await saveRow('recurring', r.id, {
        kind: f.elements.kind.value, description: f.elements.description.value.trim(), amount_cents: amount, day_of_month: day,
        category_id: f.elements.category_id.value || null, account_id: isCard ? null : s.slice(4), card_id: isCard ? s.slice(5) : null,
        start_month: start, end_month: end, active: f.elements.active.checked, private: f.elements.private.checked,
        shared: f.elements.shared ? f.elements.shared.checked : true, paid_by: f.elements.paid_by ? f.elements.paid_by.value : S.user.id,
      });
      await generateRecurring();
      closeModal(); render(); toast('Conta fixa salva.');
    });
  });
  const del = $('#rec-del', m);
  if (del) del.addEventListener('click', async () => { closeModal(); await deleteRow('recurring', r.id, 'Excluir esta conta fixa? Os lançamentos já criados continuam.'); });
}

// ======================= ORÇAMENTO =======================
VIEWS.orcamento = function () {
  const status = C.budgetStatus(S.categories, S.transactions, S.month);
  const spent = C.byCategory(S.transactions, S.month, 'expense');
  const totalBudget = status.reduce((s, b) => s + b.budget, 0);
  const totalSpent = status.reduce((s, b) => s + b.spent, 0);
  const noBudget = cats('expense').filter(c => !(c.budget_cents > 0));
  return `${monthNav()}
  <p class="muted">Defina um limite mensal por categoria. Você recebe alerta ao chegar em 50%, 80% e 100%.</p>
  ${totalBudget ? `<section class="kpis small"><div class="kpi"><span>Orçado</span><strong>${brl(totalBudget)}</strong></div><div class="kpi"><span>Gasto</span><strong>${brl(totalSpent)}</strong></div><div class="kpi"><span>Sobra</span><strong class="${totalBudget - totalSpent < 0 ? 'neg' : 'pos'}">${brl(totalBudget - totalSpent)}</strong></div></section>` : ''}
  <section class="card">${status.length ? `<ul class="budgets">${status.map(b => `<li data-cat="${esc(b.category.id)}" role="button" tabindex="0">
    <div class="b-top"><span><i class="dot" style="background:${esc(b.category.color)}"></i>${esc(b.category.name)}</span><span>${brl(b.spent)} de ${brl(b.budget)}</span></div>
    <div class="progress lvl${b.level}"><div style="width:${Math.min(100, b.pct)}%"></div></div>
    <small>${b.pct}% ${b.level === 100 ? '⛔ estourou' : b.level === 80 ? '⚠️ atenção' : b.level === 50 ? '· metade' : ''} · restam ${brl(Math.max(0, b.budget - b.spent))}</small></li>`).join('')}</ul>` : emptyState('Nenhum orçamento definido ainda. Toque numa categoria abaixo.')}</section>
  ${noBudget.length ? `<section class="card"><h3>Categorias sem orçamento</h3><ul class="list compact">${noBudget.map(c => `<li class="row" data-cat="${esc(c.id)}" role="button" tabindex="0"><i class="dot" style="background:${esc(c.color)}"></i><div class="row-main">${esc(c.name)}</div><div class="row-val">${brl(spent[c.id] || 0)}</div></li>`).join('')}</ul></section>` : ''}`;
};
VIEWS.orcamento_bind = root => {
  $$('[data-cat]', root).forEach(el => el.addEventListener('click', () => {
    const c = byId(S.categories, el.dataset.cat);
    const m = openModal('Orçamento: ' + c.name, `<form id="bud-form">${field('Limite mensal (R$)', moneyInput('budget', c.budget_cents || 0), 'Use 0 para remover o orçamento')}
      <div class="form-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
    const f = $('#bud-form', m);
    f.addEventListener('submit', e => { e.preventDefault(); busy($('button.primary', f), async () => { await saveRow('categories', c.id, { budget_cents: readMoney(f, 'budget') }); closeModal(); render(); }); });
  }));
};

// ======================= DIVISÃO =======================
VIEWS.divisao = function () {
  if (S.members.length < 2) return emptyState('A divisão aparece quando as duas pessoas estiverem no espaço.', '<a class="btn primary" href="#ajustes">Convidar</a>');
  const h = S.household;
  if (h.split_mode === 'joint') return `<section class="card"><h3>Dinheiro junto</h3>
    <p>Vocês usam o dinheiro em conjunto, então ninguém deve nada a ninguém e não há acerto a fazer.</p>
    <p class="muted">Se um dia quiserem dividir as despesas (50/50, proporcional à renda ou percentual), mude a regra abaixo.</p>
    <div class="form-actions left"><button class="btn" id="split-cfg">Mudar regra</button></div></section>`;
  const r = C.splitBalance(S.transactions, S.members, h, S.month);
  const sharedList = S.transactions.filter(t => C.txMonth(t) === S.month && ((t.kind === 'expense' && t.shared && !t.private) || t.kind === 'settlement')).sort((a, b) => b.date.localeCompare(a.date));
  const modeLabel = { joint: 'dinheiro junto', equal: '50/50', income: 'proporcional à renda', percent: 'percentual fixo' }[h.split_mode];
  return `${monthNav()}
  <section class="card"><div class="card-head"><h3>Regra: ${esc(modeLabel)}</h3><button class="btn small" id="split-cfg">Mudar regra</button></div>
    <p class="muted">${S.members.map(m => `${esc(m.display_name)}: ${Math.round((r.ratios[m.user_id] || 0) * 1000) / 10}%`).join(' · ')}</p></section>
  <section class="kpis small">${S.members.map(m => `<div class="kpi"><span>${esc(m.display_name)} pagou</span><strong>${brl(r.paid[m.user_id])}</strong><small>parte dele(a): ${brl(r.owed[m.user_id])}</small></div>`).join('')}
    <div class="kpi hero"><span>Resultado</span><strong class="sm">${r.amount ? `${esc(memberName(r.debtor))} deve ${brl(r.amount)} a ${esc(memberName(r.creditor))}` : 'Tudo certo ✔'}</strong></div></section>
  ${r.amount ? '<div class="form-actions left"><button class="btn primary" id="split-settle">Registrar acerto</button></div>' : ''}
  <section class="card"><h3>Despesas do casal neste mês (${brl(r.total)})</h3>${sharedList.length ? `<ul class="list">${sharedList.map(txRow).join('')}</ul>` : emptyState('Nenhuma despesa compartilhada neste mês.')}</section>
  <p class="muted">Entram na divisão as despesas marcadas como "do casal" e não privadas. Despesas no cartão contam no mês da fatura.</p>`;
};
VIEWS.divisao_bind = root => {
  bindTxRows(root);
  if (S.members.length < 2) return;
  $('#split-cfg', root).addEventListener('click', splitConfigForm);
  if (S.household.split_mode === 'joint') return;
  const st = $('#split-settle', root);
  if (st) st.addEventListener('click', () => {
    const r = C.splitBalance(S.transactions, S.members, S.household, S.month);
    const last = C.clampDay(S.month, 31);
    const m = openModal('Registrar acerto', `<form id="set-form"><p>${esc(memberName(r.debtor))} paga para ${esc(memberName(r.creditor))}.</p>
      ${field('Valor (R$)', moneyInput('amount', r.amount, 'required'))}
      ${field('Data', `<input type="date" name="date" value="${today() < last ? today() : last}" required>`, 'Use uma data dentro do mês do acerto')}
      <div class="form-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Registrar</button></div></form>`);
    const f = $('#set-form', m);
    f.addEventListener('submit', e => {
      e.preventDefault();
      busy($('button.primary', f), async () => {
        const [row] = await DB.insert('transactions', [{ household_id: S.household.id, kind: 'settlement', amount_cents: readMoney(f, 'amount'), date: f.elements.date.value, paid_by: r.debtor, to_user: r.creditor, description: 'Acerto do casal', paid: true, shared: false }]);
        S.transactions.push(row); closeModal(); render(); toast('Acerto registrado.');
      });
    });
  });
};
function splitConfigForm() {
  const h = S.household;
  const m = openModal('Regra de divisão', `<form id="sc-form">
    ${field('Como dividir as despesas do casal', `<select name="mode">${options([{ value: 'joint', label: 'Dinheiro junto (sem divisão)' }, { value: 'equal', label: '50/50 (metade cada)' }, { value: 'income', label: 'Proporcional à renda' }, { value: 'percent', label: 'Percentual fixo' }], h.split_mode)}</select>`)}
    <div id="sc-income">${S.members.map(mm => field('Renda mensal de ' + mm.display_name, moneyInput('inc_' + mm.user_id, mm.income_cents, mm.user_id === S.user.id ? '' : 'disabled'), mm.user_id === S.user.id ? '' : 'Só a própria pessoa altera a renda dela (em Ajustes).')).join('')}</div>
    <div id="sc-pct" class="row2">${field('Pessoa', `<select name="pu">${memberOptions(h.split_percent_user || S.members[0].user_id)}</select>`)}${field('paga (%)', `<input type="number" name="pct" min="0" max="100" value="${esc(h.split_percent)}">`)}</div>
    <div class="form-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  const f = $('#sc-form', m);
  const sync = () => { $('#sc-income', f).hidden = f.elements.mode.value !== 'income'; $('#sc-pct', f).hidden = f.elements.mode.value !== 'percent'; };
  f.elements.mode.addEventListener('change', sync); sync();
  f.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button.primary', f), async () => {
      const pct = Math.round(Number(f.elements.pct.value));
      if (!(pct >= 0 && pct <= 100)) throw new Error('Percentual entre 0 e 100.');
      const [hh] = await DB.updateHousehold(h.id, { split_mode: f.elements.mode.value, split_percent: pct, split_percent_user: f.elements.pu.value });
      S.household = hh;
      const mine = f.elements['inc_' + S.user.id];
      if (mine) { const [mm] = await DB.updateMember(h.id, S.user.id, { income_cents: readMoney(f, 'inc_' + S.user.id) }); S.members = S.members.map(x => x.user_id === S.user.id ? mm : x); }
      closeModal(); render(); toast('Regra salva.');
    });
  });
}

// ======================= INVESTIMENTOS =======================
const INV_TYPES = ['Renda fixa', 'Tesouro Direto', 'CDB', 'Poupança', 'Ações', 'Fundos', 'FII', 'Previdência', 'Cripto', 'Outro'];
VIEWS.investimentos = function () {
  const list = S.investments.slice().sort((a, b) => b.current_cents - a.current_cents);
  const total = C.investmentsTotal(list);
  const invested = list.reduce((s, i) => s + i.invested_cents, 0);
  return `<p class="muted">Os valores são informados por vocês (o app não se conecta a bancos nem corretoras). Atualize de vez em quando.</p>
  <section class="kpis small"><div class="kpi hero"><span>Total investido hoje</span><strong>${brl(total)}</strong></div>
    <div class="kpi"><span>Aplicado</span><strong>${brl(invested)}</strong></div>
    <div class="kpi"><span>Rendimento</span><strong class="${total - invested < 0 ? 'neg' : 'pos'}">${brl(total - invested)}</strong></div></section>
  <div class="form-actions left"><button class="btn primary" id="inv-new">+ Investimento</button></div>
  <section class="card">${list.length ? `<ul class="list">${list.map(i => {
    const age = C.daysBetween(i.updated_on, today());
    return `<li class="row" data-inv="${esc(i.id)}" role="button" tabindex="0"><div class="row-main"><strong>${esc(i.name)}</strong>
      <small>${esc(i.type)}${i.institution ? ' · ' + esc(i.institution) : ''} · atualizado em ${dbr(i.updated_on)}${age > 35 ? ' <span class="badge b-fechada">desatualizado</span>' : ''} ${i.private ? '<span class="badge b-priv">privado</span>' : ''}</small></div>
      <div class="row-val">${brl(i.current_cents)}</div></li>`;
  }).join('')}</ul>` : emptyState('Nenhum investimento cadastrado.')}</section>`;
};
VIEWS.investimentos_bind = root => {
  $('#inv-new', root).addEventListener('click', () => investmentForm());
  $$('[data-inv]', root).forEach(el => el.addEventListener('click', () => investmentForm(byId(S.investments, el.dataset.inv))));
};
function investmentForm(i) {
  i = i || {};
  const m = openModal(i.id ? 'Atualizar investimento' : 'Novo investimento', `<form id="inv-form">
    ${field('Nome', `<input name="name" maxlength="80" required value="${esc(i.name || '')}" placeholder="Ex.: CDB 110% CDI">`)}
    <div class="row2">${field('Tipo', `<select name="type">${options(INV_TYPES.map(t => ({ value: t, label: t })), i.type || 'Renda fixa')}</select>`)}
    ${field('Instituição', `<input name="institution" maxlength="60" value="${esc(i.institution || '')}">`)}</div>
    <div class="row2">${field('Total aplicado (R$)', moneyInput('invested', i.invested_cents || 0))}
    ${field('Valor atual (R$)', moneyInput('current', i.current_cents || 0, 'required'))}</div>
    ${field('Data da última atualização', `<input type="date" name="updated_on" value="${today()}" required>`, 'Data em que você conferiu o valor atual')}
    ${check('private', 'Privado — só eu vejo', i.private)}
    <div class="form-actions">${i.id ? '<button type="button" class="btn danger" id="inv-del">Excluir</button>' : ''}<button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  const f = $('#inv-form', m);
  f.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button.primary', f), async () => {
      if (!f.elements.name.value.trim()) throw new Error('Digite o nome.');
      await saveRow('investments', i.id, { name: f.elements.name.value.trim(), type: f.elements.type.value, institution: f.elements.institution.value.trim() || null, invested_cents: readMoney(f, 'invested'), current_cents: readMoney(f, 'current'), updated_on: f.elements.updated_on.value, private: f.elements.private.checked });
      closeModal(); render(); toast('Investimento salvo.');
    });
  });
  const del = $('#inv-del', m);
  if (del) del.addEventListener('click', async () => { closeModal(); await deleteRow('investments', i.id, 'Excluir este investimento?'); });
}

// ======================= METAS =======================
VIEWS.metas = function () {
  const t = today();
  return `<div class="form-actions left"><button class="btn primary" id="goal-new">+ Meta</button></div>
  ${S.goals.length ? `<div class="goals">${S.goals.map(g => {
    const p = C.goalProgress(g, t);
    return `<section class="card goal" data-goal="${esc(g.id)}">
      <div class="card-head"><h3>${esc(g.name)}</h3><button class="btn small" data-gedit="${esc(g.id)}">Editar</button></div>
      <div class="progress ${p.pct >= 100 ? 'done' : ''}"><div style="width:${p.pct}%"></div></div>
      <p><b>${brl(g.saved_cents)}</b> de ${brl(g.target_cents)} (${p.pct}%)</p>
      <p class="muted">${p.remaining ? `Faltam ${brl(p.remaining)}` : 'Meta atingida! 🎉'}${g.deadline ? ' · prazo ' + dbr(g.deadline) : ''}${p.perMonth ? ` · guardar ${brl(p.perMonth)}/mês` : ''}</p>
      <div class="form-actions left"><button class="btn small primary" data-gadd="${esc(g.id)}">Guardar dinheiro</button><button class="btn small" data-gsub="${esc(g.id)}">Retirar</button></div></section>`;
  }).join('')}</div>` : emptyState('Nenhuma meta ainda. Ex.: viagem, reserva de emergência, carro novo.')}`;
};
VIEWS.metas_bind = root => {
  $('#goal-new', root).addEventListener('click', () => goalForm());
  $$('[data-gedit]', root).forEach(b => b.addEventListener('click', () => goalForm(byId(S.goals, b.dataset.gedit))));
  const move = (g, sign) => {
    const m = openModal(sign > 0 ? 'Guardar em ' + g.name : 'Retirar de ' + g.name, `<form id="gm-form">${field('Valor (R$)', moneyInput('amount', null, 'required'))}
      <div class="form-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">OK</button></div></form>`);
    const f = $('#gm-form', m);
    f.addEventListener('submit', e => {
      e.preventDefault();
      busy($('button.primary', f), async () => {
        const v = readMoney(f, 'amount'); if (v <= 0) throw new Error('Informe o valor.');
        const cur = byId(S.goals, g.id);
        await saveRow('goals', g.id, { saved_cents: Math.max(0, cur.saved_cents + sign * v) });
        closeModal(); render();
      });
    });
  };
  $$('[data-gadd]', root).forEach(b => b.addEventListener('click', () => move(byId(S.goals, b.dataset.gadd), 1)));
  $$('[data-gsub]', root).forEach(b => b.addEventListener('click', () => move(byId(S.goals, b.dataset.gsub), -1)));
};
function goalForm(g) {
  g = g || {};
  const m = openModal(g.id ? 'Editar meta' : 'Nova meta', `<form id="goal-form">
    ${field('Nome', `<input name="name" maxlength="80" required value="${esc(g.name || '')}" placeholder="Ex.: Viagem de férias">`)}
    <div class="row2">${field('Valor da meta (R$)', moneyInput('target', g.target_cents, 'required'))}${field('Já guardado (R$)', moneyInput('saved', g.saved_cents || 0))}</div>
    ${field('Prazo (opcional)', `<input type="date" name="deadline" value="${esc(g.deadline || '')}">`)}
    <div class="form-actions">${g.id ? '<button type="button" class="btn danger" id="goal-del">Excluir</button>' : ''}<button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  const f = $('#goal-form', m);
  f.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button.primary', f), async () => {
      const target = readMoney(f, 'target'); if (target <= 0) throw new Error('Informe o valor da meta.');
      if (!f.elements.name.value.trim()) throw new Error('Digite o nome.');
      await saveRow('goals', g.id, { name: f.elements.name.value.trim(), target_cents: target, saved_cents: readMoney(f, 'saved'), deadline: f.elements.deadline.value || null });
      closeModal(); render(); toast('Meta salva.');
    });
  });
  const del = $('#goal-del', m);
  if (del) del.addEventListener('click', async () => { closeModal(); await deleteRow('goals', g.id, 'Excluir esta meta?'); });
}
