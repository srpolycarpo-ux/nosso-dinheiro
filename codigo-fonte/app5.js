/* ===========================================================
   app5.js — relatórios, exportação (CSV/PDF), backup, importação
   OFX/CSV, ajustes (perfil, convite, categorias, senha) e início
   =========================================================== */

// ======================= RELATÓRIOS =======================
function periodTxs(from, to) { return S.transactions.filter(t => { const m = C.txMonth(t); return m >= from && m <= to; }); }
VIEWS.relatorios = function () {
  S.rep = S.rep || { from: C.addMonths(S.month, -5), to: S.month };
  const { from, to } = S.rep;
  const txs = periodTxs(from, to);
  const months = []; for (let m = from; m <= to && months.length < 36; m = C.addMonths(m, 1)) months.push(m);
  const series = months.map(m => { const s = C.monthSummary(S.transactions, m); return { month: m, income: s.income, expense: s.expense }; });
  const income = series.reduce((s, x) => s + x.income, 0), expense = series.reduce((s, x) => s + x.expense, 0);
  const catMap = C.byCategory(txs, null, 'expense');
  const incMap = C.byCategory(txs, null, 'income');
  const byPerson = {};
  txs.filter(t => t.kind === 'expense').forEach(t => { byPerson[t.paid_by] = (byPerson[t.paid_by] || 0) + t.amount_cents; });
  return `<div class="filters">
    <label class="inline">De ${monthInput('rep-from', from)}</label><label class="inline">até ${monthInput('rep-to', to)}</label>
    <button class="btn" id="rep-csv">Exportar CSV</button><button class="btn" id="rep-pdf">Exportar PDF</button></div>
  <section class="kpis small"><div class="kpi"><span>Receitas</span><strong class="pos">${brl(income)}</strong></div><div class="kpi"><span>Despesas</span><strong class="neg">${brl(expense)}</strong></div>
    <div class="kpi"><span>Resultado</span><strong class="${income - expense < 0 ? 'neg' : 'pos'}">${brl(income - expense)}</strong></div>
    <div class="kpi"><span>Média de despesas/mês</span><strong>${brl(Math.round(expense / Math.max(1, months.length)))}</strong></div></section>
  <section class="card"><h3>Evolução mensal</h3>${barChartMonths(series)}
    <details><summary>Ver tabela</summary><table class="tbl"><thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Resultado</th></tr></thead><tbody>${series.map(s => `<tr><td>${esc(C.monthLabel(s.month, true))}</td><td>${brl(s.income)}</td><td>${brl(s.expense)}</td><td>${brl(s.income - s.expense)}</td></tr>`).join('')}</tbody></table></details></section>
  <div class="grid2">
    <section class="card"><h3>Despesas por categoria</h3>${categoryBars(catMap, expense, 12)}</section>
    <section class="card"><h3>Receitas por categoria</h3>${Object.keys(incMap).length ? categoryBars(incMap, income, 8) : emptyState('Sem receitas no período.')}</section>
  </div>
  ${S.members.length > 1 ? `<section class="card"><h3>Despesas por pessoa (quem pagou)</h3><ul class="list compact">${S.members.map(m => `<li class="row"><div class="row-main">${esc(m.display_name)}</div><div class="row-val">${brl(byPerson[m.user_id] || 0)}</div></li>`).join('')}</ul></section>` : ''}`;
};
VIEWS.relatorios_bind = root => {
  const upd = () => {
    let from = $('[name=rep-from]', root).value, to = $('[name=rep-to]', root).value;
    if (!from || !to) return;
    if (from > to) [from, to] = [to, from];
    if (C.monthDiff(from, to) > 35) from = C.addMonths(to, -35);
    S.rep = { from, to }; render({ keepScroll: true });
  };
  $('[name=rep-from]', root).addEventListener('change', upd);
  $('[name=rep-to]', root).addEventListener('change', upd);
  $('#rep-csv', root).addEventListener('click', exportCSV);
  $('#rep-pdf', root).addEventListener('click', e => busy(e.currentTarget, exportPDF));
};

function exportCSV() {
  const { from, to } = S.rep;
  const rows = [['Data', 'Mês de referência', 'Tipo', 'Descrição', 'Categoria', 'Conta', 'Cartão', 'Parcela', 'Valor', 'Situação', 'Quem pagou', 'Do casal', 'Privado', 'Observação']];
  periodTxs(from, to).sort((a, b) => a.date.localeCompare(b.date)).forEach(t => rows.push([
    dbr(t.date), C.txMonth(t), kindLabel(t.kind), t.description, t.category_id ? catName(t.category_id) : '',
    t.account_id ? accName(t.account_id) + (t.to_account_id ? ' → ' + accName(t.to_account_id) : '') : '', t.card_id ? cardName(t.card_id) : '',
    t.installment_total > 1 ? t.installment_no + '/' + t.installment_total : '',
    C.centsToInput(t.kind === 'expense' || t.kind === 'card_payment' ? -t.amount_cents : t.amount_cents),
    t.paid ? 'ok' : 'pendente', memberName(t.paid_by), t.shared ? 'sim' : 'não', t.private ? 'sim' : 'não', t.notes || '',
  ]));
  download(`nosso-dinheiro_${from}_a_${to}.csv`, C.toCSV(rows), 'text/csv;charset=utf-8');
}

async function exportPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const { from, to } = S.rep;
  const txs = periodTxs(from, to);
  let y = 18;
  const line = (txt, size, bold, x) => {
    if (y > 282) { doc.addPage(); y = 18; }
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size || 10);
    doc.text(String(txt), x || 14, y); y += (size || 10) * 0.5 + 1.5;
  };
  const row = (cols, xs, bold) => {
    if (y > 282) { doc.addPage(); y = 18; }
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(9);
    cols.forEach((c, i) => doc.text(String(c), xs[i], y, xs[i] > 150 ? { align: 'right' } : undefined)); y += 5.2;
  };
  line('Nosso Dinheiro — Relatório', 16, true);
  line(`${C.monthLabel(from)} a ${C.monthLabel(to)} · gerado em ${dbr(today())}`, 9);
  y += 3;
  let inc = 0, exp = 0;
  const months = []; for (let m = from; m <= to; m = C.addMonths(m, 1)) months.push(m);
  line('Resumo mensal', 12, true);
  row(['Mês', 'Receitas', 'Despesas', 'Resultado'], [14, 110, 150, 196], true);
  months.forEach(m => { const s = C.monthSummary(S.transactions, m); inc += s.income; exp += s.expense; row([C.monthLabel(m), brl(s.income), brl(s.expense), brl(s.income - s.expense)], [14, 110, 150, 196]); });
  row(['Total', brl(inc), brl(exp), brl(inc - exp)], [14, 110, 150, 196], true);
  y += 4;
  line('Despesas por categoria', 12, true);
  Object.entries(C.byCategory(txs, null, 'expense')).sort((a, b) => b[1] - a[1]).forEach(([id, v]) => row([catName(id), exp ? Math.round(v * 100 / exp) + '%' : '', brl(v)], [14, 150, 196]));
  y += 4;
  line('Lançamentos', 12, true);
  row(['Data', 'Descrição', 'Categoria', 'Valor'], [14, 36, 120, 196], true);
  txs.filter(t => ['expense', 'income'].includes(t.kind)).sort((a, b) => a.date.localeCompare(b.date)).forEach(t => {
    const d = (t.description + (t.installment_total > 1 ? ` (${t.installment_no}/${t.installment_total})` : '')).slice(0, 48);
    row([dbr(t.date), d, catName(t.category_id).slice(0, 28), (t.kind === 'expense' ? '-' : '') + brl(t.amount_cents)], [14, 36, 120, 196]);
  });
  doc.save(`nosso-dinheiro_${from}_a_${to}.pdf`);
}

// ======================= AJUSTES =======================
VIEWS.ajustes = function () {
  const other = otherMember();
  const theme = localStorage.getItem('nd-theme') || 'auto';
  return `
  ${storageCard()}
  <section class="card"><h3>Meu perfil</h3>
    <p class="muted">${esc(S.user.email)}</p>
    <form id="prof-form" class="row2">${field('Meu nome', `<input name="name" maxlength="40" value="${esc(S.member.display_name)}">`)}${field('Minha renda mensal (R$)', moneyInput('income', S.member.income_cents), 'Usada na divisão proporcional')}
      <div class="form-actions left"><button class="btn primary">Salvar perfil</button></div></form>
  </section>
  <section class="card"><h3>Casal</h3>
    <p>Espaço: <b>${esc(S.household.name)}</b></p>
    <p>Pessoas: ${S.members.map(m => esc(m.display_name)).join(' e ')}</p>
    ${!other ? `<p>Gere um link de convite e envie para seu par (WhatsApp, por exemplo). Ele vale por 7 dias e só pode ser usado uma vez.</p>
      <div class="form-actions left"><button class="btn primary" id="inv-gen">Gerar link de convite</button></div><div id="inv-box"></div>` : '<p class="muted">O espaço está completo (2 pessoas).</p>'}
  </section>
  <section class="card"><h3>Aparência</h3>
    <div class="seg">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']].map(([v, l]) => `<label><input type="radio" name="theme" value="${v}" ${theme === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
  </section>
  <section class="card"><h3>Categorias</h3>
    <div class="form-actions left"><button class="btn" id="cat-new">+ Categoria</button></div>
    ${['expense', 'income'].map(k => `<h4>${k === 'expense' ? 'Despesas' : 'Receitas'}</h4><ul class="list compact">${S.categories.filter(c => c.kind === k).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map(c => `<li class="row ${c.archived ? 'archived' : ''}" data-catedit="${esc(c.id)}" role="button" tabindex="0"><i class="dot" style="background:${esc(c.color)}"></i><div class="row-main">${esc(c.name)}${c.archived ? ' <small>(arquivada)</small>' : ''}</div></li>`).join('')}</ul>`).join('')}
  </section>
  <section class="card"><h3>Dados</h3>
    <div class="form-actions left wrap">
      <button class="btn" id="bk-export">Baixar backup (JSON)</button>
      <label class="btn">Restaurar backup<input type="file" id="bk-import" accept=".json,application/json" hidden></label>
      <label class="btn">Importar extrato (OFX/CSV)<input type="file" id="ofx-import" accept=".ofx,.csv,.txt" hidden></label>
    </div>
    <p class="muted">CSV aceito: colunas Data; Descrição; Valor (valor negativo = despesa).</p>
  </section>
  <section class="card"><h3>Instalar no celular</h3>
    <p><b>iPhone (Safari):</b> toque em Compartilhar <span aria-hidden="true">⬆︎</span> → "Adicionar à Tela de Início".</p>
    <p><b>Android (Chrome):</b> toque no menu ⋮ → "Instalar app" ou "Adicionar à tela inicial".</p>
    ${S.installPrompt ? '<button class="btn primary" id="pwa-install">Instalar agora</button>' : ''}
  </section>
  <section class="card"><h3>Segurança</h3>
    <div class="form-actions left wrap"><button class="btn" id="pw-change">Trocar senha</button><button class="btn danger" id="logout">Sair</button></div>
  </section>
  <p class="muted center">Nosso Dinheiro · seus dados ficam no seu Supabase</p>`;
};
VIEWS.ajustes_bind = root => {
  if (!S.usageAt || Date.now() - S.usageAt > 60000) { S.usageAt = Date.now(); loadUsage(); }
  const ur = $('#usage-refresh', root); if (ur) ur.addEventListener('click', () => busy(ur, loadUsage));
  const pf = $('#prof-form', root);
  pf.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button', pf), async () => {
      const name = pf.elements.name.value.trim(); if (!name) throw new Error('Digite seu nome.');
      const [mm] = await DB.updateMember(S.household.id, S.user.id, { display_name: name, income_cents: readMoney(pf, 'income') });
      S.member = mm; S.members = S.members.map(x => x.user_id === S.user.id ? mm : x); render({ keepScroll: true }); toast('Perfil salvo.');
    });
  });
  const ig = $('#inv-gen', root);
  if (ig) ig.addEventListener('click', () => busy(ig, async () => {
    const code = await DB.rpc('create_invite');
    const link = DB.appUrl() + '?convite=' + encodeURIComponent(code);
    $('#inv-box').innerHTML = `<div class="invite"><p>Código: <b class="code">${esc(code)}</b></p><input readonly value="${esc(link)}" id="inv-link" aria-label="Link do convite">
      <div class="form-actions left wrap"><button class="btn primary" id="inv-copy">Copiar link</button>${navigator.share ? '<button class="btn" id="inv-share">Compartilhar</button>' : ''}
      <a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Entre no nosso controle financeiro: ' + link)}">WhatsApp</a></div></div>`;
    $('#inv-copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(link); toast('Link copiado!'); } catch (e) { $('#inv-link').select(); document.execCommand('copy'); toast('Link copiado!'); } });
    const sh = $('#inv-share'); if (sh) sh.addEventListener('click', () => navigator.share({ title: 'Nosso Dinheiro', text: 'Entre no nosso controle financeiro:', url: link }).catch(() => {}));
  }));
  $$('input[name=theme]', root).forEach(r => r.addEventListener('change', () => { localStorage.setItem('nd-theme', r.value); applyTheme(); }));
  $('#cat-new', root).addEventListener('click', () => categoryForm());
  $$('[data-catedit]', root).forEach(el => el.addEventListener('click', () => categoryForm(byId(S.categories, el.dataset.catedit))));
  $('#bk-export', root).addEventListener('click', exportBackup);
  $('#bk-import', root).addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importBackup(f); });
  $('#ofx-import', root).addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importStatement(f); });
  const ins = $('#pwa-install', root); if (ins) ins.addEventListener('click', async () => { S.installPrompt.prompt(); S.installPrompt = null; });
  $('#pw-change', root).addEventListener('click', changePasswordForm);
  $('#logout', root).addEventListener('click', async () => { if (await confirmBox('Sair do app neste aparelho?', 'Sair')) DB.auth.signOut(); });
};

function storageCard() {
  const st = storageStatus();
  if (!st) return `<section class="card"><h3>💾 Armazenamento</h3><p class="muted">Calculando…</p></section>`;
  const bar = (label, f, used, limit, extra) => `<div class="usage"><div class="b-top"><span>${esc(label)}</span><span>${C.formatBytes(used)} de ${C.formatBytes(limit)}</span></div>
    <div class="progress ${f.level === 'critico' ? 'lvl100' : f.level === 'atencao' ? 'lvl80' : ''}"><div style="width:${Math.max(1, f.pct)}%"></div></div><small>${String(f.pct).replace('.', ',')}% usado${extra ? ' · ' + extra : ''}</small></div>`;
  const msg = st.worst.level === 'critico'
    ? '<div class="al danger">⛔ <span><b>Quase cheio.</b> Aumente o plano agora (veja abaixo) para não parar de salvar.</span></div>'
    : st.worst.level === 'atencao'
      ? '<div class="al warn">⚠️ <span><b>Está enchendo.</b> Hora de planejar o aumento (veja abaixo).</span></div>'
      : `<div class="al ok">✅ <span><b>Tudo certo.</b> ${st.monthsTo80 == null ? 'Ainda não há uso suficiente para prever quando vai encher.' : 'No ritmo atual, chega a 80% em ' + esc(C.formatMonths(st.monthsTo80)) + '.'} Cabem ainda cerca de ${Math.max(0, Math.floor((st.dbLimit * 0.8 - st.u.db_bytes) / C.BYTES_POR_LANCAMENTO / 1000)).toLocaleString('pt-BR')} mil lançamentos.</span></div>`;
  return `<section class="card"><div class="card-head"><h3>💾 Armazenamento</h3><button class="btn small" id="usage-refresh">Atualizar</button></div>
    ${msg}
    ${bar('Dados (lançamentos, contas…)', st.db, st.u.db_bytes, st.dbLimit, st.u.tx_count + ' lançamentos')}
    ${bar('Comprovantes (fotos e PDFs)', st.files, st.u.files_bytes, st.fileLimit, st.u.files_count + ' arquivos')}
    <details ${st.worst.level !== 'ok' ? 'open' : ''}><summary>Quando e como aumentar</summary>
      <p>O app avisa na tela inicial quando passar de <b>80%</b>. Aí vocês têm duas opções:</p>
      <ol class="steps">
        <li><b>Liberar espaço (grátis):</b> apague comprovantes antigos que não precisam mais (toque no lançamento › Apagar comprovante).</li>
        <li><b>Aumentar o plano:</b> no Supabase, mude para o plano <b>Pro</b> (US$ 25/mês: 8 GB de dados e 100 GB de arquivos). Nada muda no app e nenhum dado se perde.
          <br><a class="btn small" href="https://supabase.com/dashboard/org/_/billing" target="_blank" rel="noopener">Abrir plano no Supabase</a></li>
      </ol>
      <p class="muted">Depois de mudar de plano, peça para ajustar os limites em <code>config.js</code>. No plano grátis, o Supabase pausa o projeto se ninguém usar o app por 7 dias seguidos; basta abrir o app de vez em quando.</p>
    </details></section>`;
}

const PALETTE = ['#16a34a', '#2563eb', '#0891b2', '#f59e0b', '#ef4444', '#db2777', '#8b5cf6', '#0d9488', '#ea580c', '#64748b', '#a16207', '#6b7280'];
function categoryForm(c) {
  c = c || { kind: 'expense', color: PALETTE[S.categories.length % PALETTE.length] };
  const m = openModal(c.id ? 'Editar categoria' : 'Nova categoria', `<form id="cat-form">
    ${field('Nome', `<input name="name" maxlength="40" required value="${esc(c.name || '')}">`)}
    ${!c.id ? `<div class="seg">${['expense', 'income'].map(k => `<label><input type="radio" name="kind" value="${k}" ${c.kind === k ? 'checked' : ''}><span>${kindLabel(k)}</span></label>`).join('')}</div>` : ''}
    ${field('Cor', `<input type="color" name="color" value="${esc(c.color)}">`)}
    ${c.id ? check('archived', 'Arquivar (some das listas, mas mantém o histórico)', c.archived) : ''}
    <div class="form-actions">${c.id ? '<button type="button" class="btn danger" id="cat-del">Excluir</button>' : ''}<button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  const f = $('#cat-form', m);
  f.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button.primary', f), async () => {
      const name = f.elements.name.value.trim(); if (!name) throw new Error('Digite o nome.');
      const data = { name, color: f.elements.color.value };
      if (!c.id) data.kind = f.elements.kind.value; else data.archived = f.elements.archived.checked;
      await saveRow('categories', c.id, data); closeModal(); render({ keepScroll: true }); toast('Categoria salva.');
    });
  });
  const del = $('#cat-del', m);
  if (del) del.addEventListener('click', async () => {
    closeModal();
    const used = S.transactions.filter(t => t.category_id === c.id).length;
    if (await deleteRow('categories', c.id, used ? `Esta categoria tem ${used} lançamento(s); eles ficarão "Sem categoria". Excluir mesmo?` : 'Excluir esta categoria?')) await reloadTable('transactions');
    render();
  });
}

function changePasswordForm() {
  const m = openModal('Trocar senha', `<form id="pw-form">
    ${field('Nova senha', '<input type="password" name="p1" minlength="8" autocomplete="new-password" required>', 'Mínimo de 8 caracteres')}
    ${field('Repita a nova senha', '<input type="password" name="p2" minlength="8" autocomplete="new-password" required>')}
    <div class="form-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  const f = $('#pw-form', m);
  f.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button.primary', f), async () => {
      if (f.elements.p1.value.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
      if (f.elements.p1.value !== f.elements.p2.value) throw new Error('As senhas não são iguais.');
      await DB.auth.updatePassword(f.elements.p1.value); closeModal(); toast('Senha alterada.');
    });
  });
}

// ---------- Backup ----------
const BACKUP_TABLES = ['categories', 'accounts', 'cards', 'recurring', 'investments', 'goals', 'transactions'];
function exportBackup() {
  const data = { app: 'nosso-dinheiro', version: 1, exported_at: new Date().toISOString(), household: { name: S.household.name, split_mode: S.household.split_mode, split_percent: S.household.split_percent } };
  BACKUP_TABLES.forEach(t => { data[t] = S[t]; });
  download(`nosso-dinheiro-backup_${today()}.json`, JSON.stringify(data, null, 1), 'application/json');
  toast('Backup baixado. Guarde em lugar seguro.');
}
async function importBackup(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch (e) { return toast('Arquivo inválido.', 'error'); }
  if (!data || data.app !== 'nosso-dinheiro') return toast('Este arquivo não é um backup do Nosso Dinheiro.', 'error');
  const n = BACKUP_TABLES.reduce((s, t) => s + (Array.isArray(data[t]) ? data[t].length : 0), 0);
  if (!(await confirmBox(`Restaurar ${n} registro(s)? Registros com o mesmo código são sobrescritos; os demais são mantidos.`, 'Restaurar'))) return;
  const memberIds = new Set(S.members.map(m => m.user_id));
  const ALLOWED = {
    categories: ['id', 'name', 'kind', 'color', 'budget_cents', 'archived'],
    accounts: ['id', 'name', 'type', 'initial_balance_cents', 'archived'],
    cards: ['id', 'name', 'limit_cents', 'closing_day', 'due_day', 'pay_account_id', 'archived'],
    recurring: ['id', 'kind', 'description', 'amount_cents', 'category_id', 'account_id', 'card_id', 'day_of_month', 'start_month', 'end_month', 'active', 'private', 'shared', 'paid_by'],
    investments: ['id', 'name', 'type', 'institution', 'invested_cents', 'current_cents', 'updated_on', 'private'],
    goals: ['id', 'name', 'target_cents', 'saved_cents', 'deadline'],
    transactions: ['id', 'kind', 'description', 'amount_cents', 'date', 'category_id', 'account_id', 'to_account_id', 'card_id', 'invoice_month', 'installment_group', 'installment_no', 'installment_total', 'recurring_id', 'recurring_month', 'paid', 'private', 'shared', 'paid_by', 'to_user', 'notes', 'import_id'],
  };
  try {
    toast('Restaurando…');
    for (const t of BACKUP_TABLES) {
      const rows = (Array.isArray(data[t]) ? data[t] : []).map(r => {
        const o = { household_id: S.household.id };
        ALLOWED[t].forEach(k => { if (k in r) o[k] = r[k]; });
        if ('paid_by' in o && !memberIds.has(o.paid_by)) o.paid_by = S.user.id;
        if ('to_user' in o && o.to_user && !memberIds.has(o.to_user)) o.to_user = null;
        if (['transactions', 'recurring', 'investments'].includes(t)) o.created_by = S.user.id;
        return o;
      });
      for (let i = 0; i < rows.length; i += 500) await DB.upsert(t, rows.slice(i, i + 500));
    }
    await loadAll(); render(); toast('Backup restaurado!');
  } catch (e) { fail(e); await loadAll(); render(); }
}

// ---------- Importar extrato ----------
async function importStatement(file) {
  if (!activeAccounts().length) return toast('Cadastre uma conta primeiro.', 'error');
  const text = await file.text();
  const items = /<OFX>|<STMTTRN>/i.test(text) ? C.parseOFX(text) : C.parseCSV(text);
  if (!items.length) return toast('Nenhum lançamento encontrado no arquivo.', 'error');
  const m = openModal('Importar extrato', `<form id="imp-form">
    <p>${items.length} lançamento(s) encontrado(s). Lançamentos já importados antes (mesmo código do banco) são ignorados.</p>
    ${field('Conta', `<select name="account_id">${accOptions()}</select>`)}
    <div class="row2">${field('Categoria das despesas', `<select name="cat_exp">${catOptions('expense')}</select>`)}${field('Categoria das receitas', `<select name="cat_inc">${catOptions('income')}</select>`)}</div>
    ${S.household.split_mode !== 'joint' ? check('shared', 'Despesas do casal (entram na divisão)', true) : ''}
    <div class="imp-list"><table class="tbl"><thead><tr><th><input type="checkbox" id="imp-all" checked aria-label="Marcar todos"></th><th>Data</th><th>Descrição</th><th>Valor</th></tr></thead><tbody>
    ${items.map((it, i) => `<tr><td><input type="checkbox" name="sel" value="${i}" checked aria-label="Importar"></td><td>${dbr(it.date)}</td><td>${esc(it.description)}</td><td class="${it.kind === 'income' ? 'pos' : 'neg'}">${it.kind === 'income' ? '+' : '−'}${brl(it.amount_cents)}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="form-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Importar</button></div></form>`);
  const f = $('#imp-form', m);
  $('#imp-all', f).addEventListener('change', e => $$('input[name=sel]', f).forEach(c => { c.checked = e.target.checked; }));
  f.addEventListener('submit', e => {
    e.preventDefault();
    busy($('button.primary', f), async () => {
      const acc = f.elements.account_id.value;
      const sel = $$('input[name=sel]:checked', f).map(c => items[Number(c.value)]);
      if (!sel.length) throw new Error('Nenhum lançamento selecionado.');
      const rows = sel.map(it => ({
        household_id: S.household.id, kind: it.kind, amount_cents: it.amount_cents, date: it.date, description: it.description,
        account_id: acc, category_id: (it.kind === 'income' ? f.elements.cat_inc.value : f.elements.cat_exp.value) || null,
        paid: true, shared: it.kind === 'expense' && (!f.elements.shared || f.elements.shared.checked), private: false, paid_by: S.user.id,
        import_id: it.import_id || ('h' + hashStr(it.date + '|' + it.amount_cents + '|' + it.kind + '|' + it.description)),
      }));
      let count = 0;
      for (let i = 0; i < rows.length; i += 500) { const r = await DB.upsertIgnore('transactions', rows.slice(i, i + 500), 'account_id,import_id'); count += (r || []).length; }
      await reloadTable('transactions'); closeModal(); render();
      toast(`${count} lançamento(s) importado(s)${rows.length - count ? `, ${rows.length - count} já existiam` : ''}.`);
    });
  });
}
function hashStr(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

// ======================= PWA e início =======================
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.installPrompt = e; });
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e)));
}
start();
