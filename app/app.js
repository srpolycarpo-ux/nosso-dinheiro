/* Nosso Dinheiro — gerado por build.sh em 20261212233410. NÃO edite aqui: edite codigo-fonte/. */

/* ===== core.js ===== */
/* ===========================================================
   Nosso Dinheiro — core.js
   Cálculos puros (sem banco, sem tela). Todos os valores em
   CENTAVOS INTEIROS. Datas no formato 'AAAA-MM-DD' e meses
   no formato 'AAAA-MM'. Testado em core.test.js.
   =========================================================== */
(function (root) {
  'use strict';

  // ---------- Dinheiro ----------
  function toCents(input) {
    if (typeof input === 'number') return Math.round(input * 100);
    if (input == null) return 0;
    let s = String(input).trim().replace(/R\$\s?/i, '').replace(/\s/g, '');
    if (!s) return 0;
    let neg = false;
    if (s.startsWith('-')) { neg = true; s = s.slice(1); }
    if (s.startsWith('(') && s.endsWith(')')) { neg = true; s = s.slice(1, -1); }
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > -1 && lastComma > lastDot) {
      // formato brasileiro 1.234,56
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (lastDot > -1 && lastComma > -1) {
      // formato 1,234.56
      s = s.replace(/,/g, '');
    } else if (lastDot > -1) {
      // só ponto: "1.234" (milhar) ou "12.5" (decimal)
      const parts = s.split('.');
      if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) s = s.replace(/\./g, '');
    }
    if (!/^\d*(\.\d*)?$/.test(s)) return NaN;
    const [int, dec = ''] = s.split('.');
    const cents = parseInt(int || '0', 10) * 100 + parseInt((dec + '00').slice(0, 2), 10)
      + ((dec.length > 2 && parseInt(dec[2], 10) >= 5) ? 1 : 0);
    return neg ? -cents : cents;
  }

  function formatBRL(cents) {
    const n = Number(cents) || 0;
    const neg = n < 0;
    const abs = Math.abs(Math.round(n));
    const int = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const dec = String(abs % 100).padStart(2, '0');
    return (neg ? '-' : '') + 'R$ ' + int + ',' + dec;
  }

  function centsToInput(cents) {
    const n = Math.abs(Math.round(Number(cents) || 0));
    return (cents < 0 ? '-' : '') + Math.floor(n / 100) + ',' + String(n % 100).padStart(2, '0');
  }

  // Divide um valor em n partes inteiras; a diferença de centavos vai para a 1ª parcela.
  function splitInstallments(totalCents, n) {
    n = Math.max(1, Math.floor(n));
    const base = Math.floor(totalCents / n);
    const rest = totalCents - base * n;
    const arr = new Array(n).fill(base);
    arr[0] += rest;
    return arr;
  }

  // ---------- Datas ----------
  function pad(n) { return String(n).padStart(2, '0'); }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); } // m = 1..12
  function parseDate(s) { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; }
  function ymd(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  function monthOf(dateStr) { return dateStr.slice(0, 7); }
  function addMonths(month, n) {
    const [y, m] = month.split('-').map(Number);
    const idx = y * 12 + (m - 1) + n;
    return Math.floor(idx / 12) + '-' + pad((idx % 12) + 1);
  }
  function monthDiff(a, b) { // b - a em meses
    const [ya, ma] = a.split('-').map(Number), [yb, mb] = b.split('-').map(Number);
    return (yb * 12 + mb) - (ya * 12 + ma);
  }
  function clampDay(month, day) {
    const [y, m] = month.split('-').map(Number);
    return ymd(y, m, Math.min(day, daysInMonth(y, m)));
  }
  function todayStr(d) {
    d = d || new Date();
    return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
  function formatDateBR(s) {
    if (!s) return '';
    const { y, m, d } = parseDate(s.slice(0, 10));
    return pad(d) + '/' + pad(m) + '/' + y;
  }
  function parseDateBR(s) {
    s = String(s || '').trim();
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
    if (m) {
      let y = Number(m[3]); if (y < 100) y += 2000;
      if (Number(m[2]) < 1 || Number(m[2]) > 12) return null;
      if (Number(m[1]) < 1 || Number(m[1]) > daysInMonth(y, Number(m[2]))) return null;
      return ymd(y, Number(m[2]), Number(m[1]));
    }
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = s.match(/^(\d{4})(\d{2})(\d{2})/); // OFX 20240131...
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    return null;
  }
  const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function monthLabel(month, short) {
    const [y, m] = month.split('-').map(Number);
    const name = MONTHS[m - 1];
    return short ? name.slice(0, 3) + '/' + String(y).slice(2) : name.charAt(0).toUpperCase() + name.slice(1) + ' de ' + y;
  }
  function daysBetween(a, b) { // b - a em dias
    const pa = parseDate(a), pb = parseDate(b);
    return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000);
  }

  // ---------- Cartão de crédito ----------
  // Fatura identificada pelo MÊS DE VENCIMENTO ('AAAA-MM').
  // Compra feita NO dia do fechamento ou depois entra na fatura seguinte.
  function invoiceClosingDate(card, invoiceMonth) {
    // mês em que a fatura fecha
    const closeMonth = card.due_day > card.closing_day ? invoiceMonth : addMonths(invoiceMonth, -1);
    return clampDay(closeMonth, card.closing_day);
  }
  function invoiceDueDate(card, invoiceMonth) { return clampDay(invoiceMonth, card.due_day); }
  function invoiceMonthFor(card, purchaseDate) {
    const pm = monthOf(purchaseDate);
    const closeThisMonth = clampDay(pm, card.closing_day);
    const closeMonth = purchaseDate < closeThisMonth ? pm : addMonths(pm, 1);
    return card.due_day > card.closing_day ? closeMonth : addMonths(closeMonth, 1);
  }
  // Fatura "aberta" hoje = a que receberia uma compra feita hoje.
  function openInvoiceMonth(card, today) { return invoiceMonthFor(card, today); }

  // Cria as parcelas de uma compra.
  function buildInstallments(card, purchase) {
    const n = Math.max(1, purchase.installments || 1);
    const parts = splitInstallments(purchase.amount_cents, n);
    const first = invoiceMonthFor(card, purchase.date);
    return parts.map((amt, i) => ({
      amount_cents: amt,
      installment_no: i + 1,
      installment_total: n,
      invoice_month: addMonths(first, i),
      date: purchase.date,
    }));
  }

  // Total de uma fatura (compras - estornos). Pagamentos à parte.
  function invoiceTotal(txs, cardId, invoiceMonth) {
    let total = 0;
    for (const t of txs) {
      if (t.card_id !== cardId || t.invoice_month !== invoiceMonth) continue;
      if (t.kind === 'expense') total += t.amount_cents;
      else if (t.kind === 'income') total -= t.amount_cents; // estorno/crédito no cartão
    }
    return total;
  }
  function invoicePaid(txs, cardId, invoiceMonth) {
    let paid = 0;
    for (const t of txs) if (t.kind === 'card_payment' && t.card_id === cardId && t.invoice_month === invoiceMonth) paid += t.amount_cents;
    return paid;
  }
  // Dívida total do cartão (tudo comprado - tudo pago), usada no patrimônio e no limite.
  function cardDebt(txs, cardId) {
    let d = 0;
    for (const t of txs) {
      if (t.card_id !== cardId) continue;
      if (t.kind === 'expense') d += t.amount_cents;
      else if (t.kind === 'income') d -= t.amount_cents;
      else if (t.kind === 'card_payment') d -= t.amount_cents;
    }
    return d;
  }
  function invoiceStatus(card, txs, invoiceMonth, today) {
    const total = invoiceTotal(txs, card.id, invoiceMonth);
    const paid = invoicePaid(txs, card.id, invoiceMonth);
    const closing = invoiceClosingDate(card, invoiceMonth);
    const due = invoiceDueDate(card, invoiceMonth);
    let status;
    if (total <= 0 && paid === 0) status = 'vazia';
    else if (paid >= total) status = 'paga';
    else if (today < closing) status = 'aberta';
    else if (today > due) status = 'atrasada';
    else status = 'fechada';
    return { month: invoiceMonth, total, paid, remaining: Math.max(0, total - paid), closing, due, status };
  }

  // Antecipar: leva parcelas futuras para uma fatura alvo. Retorna atualizações {id, invoice_month}.
  function anticipatePlan(installments, targetMonth) {
    return installments
      .filter(t => t.invoice_month > targetMonth)
      .map(t => ({ id: t.id, invoice_month: targetMonth }));
  }

  // ---------- Contas bancárias ----------
  // Efeito de um lançamento no saldo de uma conta.
  function accountEffect(t, accountId) {
    if (t.kind === 'transfer') {
      let e = 0;
      if (t.account_id === accountId) e -= t.amount_cents;
      if (t.to_account_id === accountId) e += t.amount_cents;
      return e;
    }
    if (t.account_id !== accountId) return 0;
    if (t.card_id && t.kind !== 'card_payment') return 0; // compra no cartão não mexe na conta
    if (t.paid === false) return 0; // conta a pagar / a receber ainda pendente
    switch (t.kind) {
      case 'income': return t.amount_cents;
      case 'expense': return -t.amount_cents;
      case 'card_payment': return -t.amount_cents;
      case 'adjustment': return t.amount_cents; // pode ser negativo
      default: return 0;
    }
  }
  function accountBalance(account, txs, untilDate) {
    let b = account.initial_balance_cents || 0;
    for (const t of txs) {
      if (untilDate && t.date > untilDate) continue;
      b += accountEffect(t, account.id);
    }
    return b;
  }
  // Conciliação: valor do ajuste para o saldo do app bater com o do banco.
  function reconcileAdjustment(appBalance, bankBalance) { return bankBalance - appBalance; }

  // ---------- Mês de referência ----------
  // Compra no cartão conta no mês da fatura; o resto, no mês da data.
  function txMonth(t) { return t.card_id && t.invoice_month ? t.invoice_month : monthOf(t.date); }
  function isExpense(t) { return t.kind === 'expense'; }
  function isIncome(t) { return t.kind === 'income' && !t.card_id; }

  function monthSummary(txs, month) {
    let income = 0, expense = 0, pending = 0, cardExpense = 0;
    for (const t of txs) {
      if (txMonth(t) !== month) continue;
      if (isIncome(t)) income += t.amount_cents;
      else if (t.kind === 'expense') {
        expense += t.amount_cents;
        if (t.card_id) cardExpense += t.amount_cents;
        else if (t.paid === false) pending += t.amount_cents;
      } else if (t.kind === 'income' && t.card_id) {
        expense -= t.amount_cents; cardExpense -= t.amount_cents; // estorno reduz despesa
      }
    }
    return { income, expense, pending, cardExpense, balance: income - expense, canSpend: Math.max(0, income - expense) };
  }

  function byCategory(txs, month, kind) {
    kind = kind || 'expense';
    const map = {};
    for (const t of txs) {
      if (month && txMonth(t) !== month) continue;
      if (t.kind !== kind) continue;
      if (kind === 'income' && t.card_id) continue;
      const k = t.category_id || 'sem';
      map[k] = (map[k] || 0) + t.amount_cents;
    }
    return map;
  }

  // ---------- Orçamento ----------
  function budgetLevel(spent, budget) {
    if (!budget || budget <= 0) return null;
    const pct = spent / budget;
    if (pct >= 1) return 100;
    if (pct >= 0.8) return 80;
    if (pct >= 0.5) return 50;
    return 0;
  }
  function budgetStatus(categories, txs, month) {
    const spent = byCategory(txs, month, 'expense');
    return categories
      .filter(c => c.kind === 'expense' && c.budget_cents > 0)
      .map(c => {
        const s = spent[c.id] || 0;
        return { category: c, spent: s, budget: c.budget_cents, pct: Math.round(s * 100 / c.budget_cents), level: budgetLevel(s, c.budget_cents) };
      });
  }

  // ---------- Contas fixas (recorrentes) ----------
  // Retorna os lançamentos que faltam criar até o mês informado, sem duplicar.
  function recurringDue(rec, existingKeys, uptoMonth) {
    const out = [];
    if (!rec.active) return out;
    let m = rec.start_month;
    const end = rec.end_month && rec.end_month < uptoMonth ? rec.end_month : uptoMonth;
    let guard = 0;
    while (m <= end && guard++ < 600) {
      const key = rec.id + '|' + m;
      if (!existingKeys.has(key)) out.push({ recurring_id: rec.id, recurring_month: m, date: clampDay(m, rec.day_of_month) });
      m = addMonths(m, 1);
    }
    return out;
  }

  // ---------- Divisão entre o casal ----------
  // members: [{user_id, income_cents}], settings: {split_mode, split_percent, split_percent_user}
  // Retorna a fração (0..1) que cabe a cada membro.
  function shareRatios(members, settings) {
    const ids = members.map(m => m.user_id);
    const r = {};
    if (ids.length === 0) return r;
    if (ids.length === 1) { r[ids[0]] = 1; return r; }
    const mode = settings.split_mode || 'equal';
    if (mode === 'income') {
      const total = members.reduce((s, m) => s + Math.max(0, m.income_cents || 0), 0);
      if (total > 0) { members.forEach(m => { r[m.user_id] = Math.max(0, m.income_cents || 0) / total; }); return r; }
    }
    if (mode === 'percent') {
      const p = Math.min(100, Math.max(0, Number(settings.split_percent) || 50)) / 100;
      const first = settings.split_percent_user && ids.includes(settings.split_percent_user) ? settings.split_percent_user : ids[0];
      ids.forEach(id => { r[id] = id === first ? p : (1 - p) / (ids.length - 1); });
      return r;
    }
    ids.forEach(id => { r[id] = 1 / ids.length; });
    return r;
  }
  // Calcula quanto cada um pagou, quanto devia e quem deve a quem.
  // Considera só despesas compartilhadas (shared=true, não privadas) e acertos (settlement).
  function splitBalance(txs, members, settings, month) {
    const ratios = shareRatios(members, settings);
    const paid = {}, owed = {};
    members.forEach(m => { paid[m.user_id] = 0; owed[m.user_id] = 0; });
    let total = 0;
    for (const t of txs) {
      if (month && txMonth(t) !== month) continue;
      if (t.kind === 'expense' && t.shared && !t.private && t.paid_by in paid) {
        total += t.amount_cents;
        paid[t.paid_by] += t.amount_cents;
        // arredondamento: divide em centavos inteiros
        let rest = t.amount_cents;
        const ids = Object.keys(ratios);
        ids.forEach((id, i) => {
          const part = i === ids.length - 1 ? rest : Math.round(t.amount_cents * ratios[id]);
          owed[id] += part; rest -= part;
        });
      } else if (t.kind === 'settlement' && t.paid_by in paid && t.to_user in paid) {
        // quem paga o acerto "paga" ao outro
        paid[t.paid_by] += t.amount_cents;
        paid[t.to_user] -= t.amount_cents;
      }
    }
    const net = {}; // positivo = tem a receber
    members.forEach(m => { net[m.user_id] = paid[m.user_id] - owed[m.user_id]; });
    let debtor = null, creditor = null, amount = 0;
    if (members.length === 2) {
      const [a, b] = members.map(m => m.user_id);
      if (net[a] > 0) { creditor = a; debtor = b; amount = net[a]; }
      else if (net[b] > 0) { creditor = b; debtor = a; amount = net[b]; }
    }
    return { total, paid, owed, net, ratios, debtor, creditor, amount };
  }

  // ---------- Metas ----------
  function goalProgress(goal, today) {
    const pct = goal.target_cents > 0 ? Math.min(100, Math.round(goal.saved_cents * 100 / goal.target_cents)) : 0;
    const remaining = Math.max(0, goal.target_cents - goal.saved_cents);
    let perMonth = null;
    if (goal.deadline && remaining > 0) {
      const months = Math.max(1, monthDiff(monthOf(today), monthOf(goal.deadline)) + 1);
      perMonth = Math.ceil(remaining / months);
    }
    return { pct, remaining, perMonth };
  }

  // ---------- Investimentos / patrimônio ----------
  function investmentsTotal(list) { return list.reduce((s, i) => s + (i.current_cents || 0), 0); }
  function netWorth(accounts, cards, txs, investments) {
    const cash = accounts.filter(a => !a.archived).reduce((s, a) => s + accountBalance(a, txs), 0);
    const debt = cards.reduce((s, c) => s + Math.max(0, cardDebt(txs, c.id)), 0);
    const inv = investmentsTotal(investments);
    return { cash, debt, investments: inv, total: cash + inv - debt };
  }

  // ---------- Armazenamento ----------
  // Estima uso (%) e em quantos meses chega a 80% do limite, pelo ritmo dos últimos 90 dias.
  const BYTES_POR_LANCAMENTO = 1500; // linha + índices, estimativa conservadora
  function storageForecast(usedBytes, limitBytes, growthPerMonth) {
    const pct = limitBytes > 0 ? Math.min(100, Math.round(usedBytes * 1000 / limitBytes) / 10) : 0;
    const level = pct >= 95 ? 'critico' : pct >= 80 ? 'atencao' : 'ok';
    let monthsTo80 = null;
    if (pct < 80 && growthPerMonth > 0) monthsTo80 = Math.floor((limitBytes * 0.8 - usedBytes) / growthPerMonth);
    return { pct, level, monthsTo80 };
  }
  function formatBytes(b) {
    if (b < 1024 * 1024) return Math.max(0, Math.round(b / 1024)) + ' KB';
    if (b < 1024 * 1024 * 1024) return (b / 1048576).toFixed(b < 10485760 ? 1 : 0).replace('.', ',') + ' MB';
    return (b / 1073741824).toFixed(1).replace('.', ',') + ' GB';
  }
  function formatMonths(m) {
    if (m == null) return 'sem previsão (uso parado)';
    if (m > 120) return 'mais de 10 anos';
    if (m >= 24) return 'cerca de ' + Math.floor(m / 12) + ' anos';
    if (m >= 1) return 'cerca de ' + m + (m === 1 ? ' mês' : ' meses');
    return 'menos de 1 mês';
  }

  // ---------- Importação ----------
  function parseOFX(text) {
    const out = [];
    const blocks = text.split(/<STMTTRN>/i).slice(1);
    for (const b of blocks) {
      const get = tag => { const m = b.match(new RegExp('<' + tag + '>([^<\\r\\n]*)', 'i')); return m ? m[1].trim() : ''; };
      const amount = toCents(get('TRNAMT').replace(',', '.'));
      const date = parseDateBR(get('DTPOSTED'));
      if (!date || isNaN(amount)) continue;
      out.push({
        date,
        amount_cents: Math.abs(amount),
        kind: amount < 0 ? 'expense' : 'income',
        description: (get('MEMO') || get('NAME') || 'Lançamento importado').slice(0, 120),
        import_id: get('FITID') || null,
      });
    }
    return out;
  }
  function splitCSVLine(line, sep) {
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === sep) { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out.map(s => s.trim());
  }
  // CSV simples: data;descrição;valor (negativo = despesa). Detecta cabeçalho e separador.
  function parseCSV(text) {
    const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
    if (!lines.length) return [];
    const sep = (lines[0].match(/;/g) || []).length >= (lines[0].match(/,/g) || []).length ? ';' : ',';
    let header = splitCSVLine(lines[0], sep).map(h => h.toLowerCase());
    let iDate = header.findIndex(h => /data|date/.test(h));
    let iDesc = header.findIndex(h => /descri|hist|memo|lan/.test(h));
    let iVal = header.findIndex(h => /valor|amount|quantia/.test(h));
    let start = 1;
    if (iDate < 0 || iVal < 0) { iDate = 0; iDesc = 1; iVal = 2; start = 0; }
    const out = [];
    for (let i = start; i < lines.length; i++) {
      const cols = splitCSVLine(lines[i], sep);
      const date = parseDateBR(cols[iDate]);
      const amount = toCents(cols[iVal]);
      if (!date || isNaN(amount) || amount === 0) continue;
      out.push({ date, amount_cents: Math.abs(amount), kind: amount < 0 ? 'expense' : 'income', description: (cols[iDesc] || 'Lançamento importado').slice(0, 120), import_id: null });
    }
    return out;
  }
  function csvEscape(v) {
    const s = v == null ? '' : String(v);
    // evita injeção de fórmula ao abrir no Excel
    const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s) ? "'" + s : s;
    return /[";\n\r]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
  }
  function toCSV(rows) { return '﻿' + rows.map(r => r.map(csvEscape).join(';')).join('\r\n'); }

  const Core = {
    toCents, formatBRL, centsToInput, splitInstallments,
    pad, daysInMonth, ymd, monthOf, addMonths, monthDiff, clampDay, todayStr, formatDateBR, parseDateBR, monthLabel, daysBetween,
    invoiceMonthFor, invoiceClosingDate, invoiceDueDate, openInvoiceMonth, buildInstallments, invoiceTotal, invoicePaid, cardDebt, invoiceStatus, anticipatePlan,
    accountEffect, accountBalance, reconcileAdjustment,
    txMonth, monthSummary, byCategory, budgetLevel, budgetStatus, recurringDue,
    shareRatios, splitBalance, goalProgress, investmentsTotal, netWorth,
    BYTES_POR_LANCAMENTO, storageForecast, formatBytes, formatMonths,
    parseOFX, parseCSV, splitCSVLine, csvEscape, toCSV,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
  else root.Core = Core;
})(typeof window !== 'undefined' ? window : globalThis);

/* ===== data.js ===== */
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

/* ===== app1.js ===== */
/* ===========================================================
   app1.js — estado, utilidades de tela, janelas (modal), avisos
   =========================================================== */
'use strict';
const C = window.Core;
const $ = (sel, el) => (el || document).querySelector(sel);
const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));

// Estado global do app
const S = {
  session: null, user: null, member: null, household: null, members: [],
  categories: [], accounts: [], cards: [], recurring: [], transactions: [], investments: [], goals: [],
  month: C.monthOf(C.todayStr()),
  route: 'painel',
  filters: { text: '', kind: '', category: '', account: '', person: '' },
  online: navigator.onLine, realtime: 'off',
};

// ---------- Texto seguro (evita XSS): TODO texto do usuário passa por esc() ----------
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const brl = c => C.formatBRL(c);
const dbr = d => C.formatDateBR(d);
const today = () => C.todayStr();
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));

// ---------- Buscas no estado ----------
const byId = (list, id) => list.find(x => x.id === id);
const catName = id => (byId(S.categories, id) || {}).name || 'Sem categoria';
const catColor = id => (byId(S.categories, id) || {}).color || '#9ca3af';
const accName = id => (byId(S.accounts, id) || {}).name || '—';
const cardName = id => (byId(S.cards, id) || {}).name || '—';
const memberName = uid => { const m = S.members.find(m => m.user_id === uid); return m ? m.display_name : '—'; };
const otherMember = () => S.members.find(m => m.user_id !== S.user.id);
const activeAccounts = () => S.accounts.filter(a => !a.archived);
const activeCards = () => S.cards.filter(c => !c.archived);
const cats = kind => S.categories.filter(c => c.kind === kind && !c.archived).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

// ---------- Avisos rápidos ----------
function toast(msg, type) {
  const el = document.createElement('div');
  el.className = 'toast ' + (type || '');
  el.setAttribute('role', 'status');
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), 3200);
  setTimeout(() => el.remove(), 3700);
}
function fail(e) { console.error(e); toast(DB.niceError(e), 'error'); }

// Executa uma ação com o botão travado (evita clique duplo = lançamento duplicado)
async function busy(btn, fn) {
  if (btn && btn.disabled) return;
  const old = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>'; }
  try { return await fn(); }
  catch (e) { fail(e); }
  finally { if (btn) { btn.disabled = false; btn.innerHTML = old; } }
}

// ---------- Janela (modal) ----------
let modalOnClose = null;
function openModal(title, bodyHtml, opts) {
  opts = opts || {};
  const m = $('#modal');
  m.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <div class="modal-head"><h2 id="modal-title">${esc(title)}</h2><button class="icon-btn" data-close aria-label="Fechar">✕</button></div>
    <div class="modal-body">${bodyHtml}</div></div>`;
  m.hidden = false;
  document.body.classList.add('no-scroll');
  modalOnClose = opts.onClose || null;
  $$('[data-close]', m).forEach(b => b.addEventListener('click', closeModal));
  const first = $('input:not([type=hidden]):not([type=checkbox]),select,textarea', m);
  if (first && !opts.noFocus && window.matchMedia('(min-width: 700px)').matches) first.focus();
  return m;
}
function closeModal() {
  const m = $('#modal'); m.hidden = true; m.innerHTML = '';
  document.body.classList.remove('no-scroll');
  if (modalOnClose) { const f = modalOnClose; modalOnClose = null; f(); }
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
document.addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

function confirmBox(text, okLabel, danger) {
  return new Promise(resolve => {
    let done = false;
    const m = openModal('Confirmar', `<p>${esc(text)}</p><div class="form-actions"><button class="btn" data-close>Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}" id="cf-ok">${esc(okLabel || 'Confirmar')}</button></div>`,
      { onClose: () => { if (!done) resolve(false); }, noFocus: true });
    $('#cf-ok', m).addEventListener('click', () => { done = true; closeModal(); resolve(true); });
  });
}

// ---------- Formulários ----------
function moneyInput(name, cents, attrs) {
  const v = cents == null || cents === '' ? '' : C.centsToInput(cents);
  return `<input name="${name}" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(v)}" ${attrs || ''}>`;
}
function readMoney(form, name, allowNegative) {
  const raw = form.elements[name].value;
  const c = C.toCents(raw);
  if (raw.trim() === '' || isNaN(c)) throw new Error('Valor inválido. Use o formato 1.234,56');
  if (!allowNegative && c < 0) throw new Error('O valor não pode ser negativo.');
  return c;
}
function options(list, selected, emptyLabel) {
  return (emptyLabel != null ? `<option value="">${esc(emptyLabel)}</option>` : '') +
    list.map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(selected) ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
}
const catOptions = (kind, sel) => options(cats(kind).map(c => ({ value: c.id, label: c.name })), sel, 'Sem categoria');
const accOptions = (sel, empty) => options(activeAccounts().map(a => ({ value: a.id, label: a.name })), sel, empty);
const cardOptions = sel => options(activeCards().map(c => ({ value: c.id, label: c.name })), sel);
const memberOptions = sel => options(S.members.map(m => ({ value: m.user_id, label: m.display_name })), sel);
function field(label, inner, hint) {
  return `<label class="field"><span>${esc(label)}</span>${inner}${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
}
function check(name, label, checked) {
  return `<label class="check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><span>${esc(label)}</span></label>`;
}
function monthInput(name, value) { return `<input type="month" name="${name}" value="${esc(value || '')}">`; }

// ---------- Barra de mês ----------
function monthNav() {
  return `<div class="month-nav"><button class="icon-btn" data-month="-1" aria-label="Mês anterior">‹</button>
    <strong>${esc(C.monthLabel(S.month))}</strong>
    <button class="icon-btn" data-month="1" aria-label="Próximo mês">›</button></div>`;
}
function bindMonthNav(root) {
  $$('[data-month]', root).forEach(b => b.addEventListener('click', () => { S.month = C.addMonths(S.month, Number(b.dataset.month)); render(); }));
}

function emptyState(text, btnHtml) { return `<div class="empty"><p>${esc(text)}</p>${btnHtml || ''}</div>`; }

function download(filename, content, mime) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- Tema ----------
function applyTheme() {
  const t = localStorage.getItem('nd-theme') || 'auto';
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const meta = $('meta[name=theme-color]'); if (meta) meta.content = dark ? '#111827' : '#0f766e';
}
applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

// Reduz fotos de comprovante (máx. 1600 px, JPEG) para economizar armazenamento
async function compressImage(file) {
  try {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !window.createImageBitmap) return file;
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.72));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch (e) { return file; }
}

/* ===== app2.js ===== */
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

/* ===== app3.js ===== */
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

/* ===== app4.js ===== */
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

/* ===== app5.js ===== */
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
