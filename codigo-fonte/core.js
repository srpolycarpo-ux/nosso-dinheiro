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
