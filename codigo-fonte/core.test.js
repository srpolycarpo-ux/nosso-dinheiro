// Testes dos cálculos. Rodar com:  node --test   (dentro da pasta codigo-fonte)
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('./core.js');

test('toCents entende formatos brasileiros', () => {
  assert.equal(C.toCents('1.234,56'), 123456);
  assert.equal(C.toCents('R$ 10,5'), 1050);
  assert.equal(C.toCents('10'), 1000);
  assert.equal(C.toCents('-25,90'), -2590);
  assert.equal(C.toCents('12.5'), 1250);
  assert.equal(C.toCents('1.234'), 123400);
  assert.equal(C.toCents('1,234.56'), 123456);
  assert.equal(C.toCents('0,01'), 1);
  assert.ok(Number.isNaN(C.toCents('abc')));
});

test('formatBRL', () => {
  assert.equal(C.formatBRL(123456), 'R$ 1.234,56');
  assert.equal(C.formatBRL(5), 'R$ 0,05');
  assert.equal(C.formatBRL(-100000000), '-R$ 1.000.000,00');
});

test('parcelas somam o total exato', () => {
  const p = C.splitInstallments(10000, 3);
  assert.deepEqual(p, [3334, 3333, 3333]);
  assert.equal(p.reduce((a, b) => a + b), 10000);
});

test('datas', () => {
  assert.equal(C.addMonths('2026-11', 3), '2027-02');
  assert.equal(C.addMonths('2026-01', -1), '2025-12');
  assert.equal(C.clampDay('2026-02', 31), '2026-02-28');
  assert.equal(C.clampDay('2028-02', 31), '2028-02-29');
  assert.equal(C.formatDateBR('2026-03-07'), '07/03/2026');
  assert.equal(C.parseDateBR('7/3/2026'), '2026-03-07');
  assert.equal(C.parseDateBR('31/02/2026'), null);
  assert.equal(C.monthDiff('2026-11', '2027-02'), 3);
});

test('fatura pelo dia de fechamento (vencimento depois do fechamento)', () => {
  const card = { id: 'c', closing_day: 3, due_day: 10 };
  assert.equal(C.invoiceMonthFor(card, '2026-01-02'), '2026-01');
  assert.equal(C.invoiceMonthFor(card, '2026-01-03'), '2026-02'); // no dia do fechamento já vai p/ próxima
  assert.equal(C.invoiceClosingDate(card, '2026-02'), '2026-02-03');
  assert.equal(C.invoiceDueDate(card, '2026-02'), '2026-02-10');
});

test('fatura pelo dia de fechamento (vencimento no mês seguinte)', () => {
  const card = { id: 'c', closing_day: 25, due_day: 5 };
  assert.equal(C.invoiceMonthFor(card, '2026-01-24'), '2026-02');
  assert.equal(C.invoiceMonthFor(card, '2026-01-25'), '2026-03');
  assert.equal(C.invoiceMonthFor(card, '2026-12-30'), '2027-02');
  assert.equal(C.invoiceClosingDate(card, '2026-02'), '2026-01-25');
});

test('fechamento dia 31 em fevereiro', () => {
  const card = { id: 'c', closing_day: 31, due_day: 8 };
  assert.equal(C.invoiceMonthFor(card, '2026-02-27'), '2026-03');
  assert.equal(C.invoiceMonthFor(card, '2026-02-28'), '2026-04'); // fecha dia 28
});

test('parcelamento 3/10 cai em faturas consecutivas', () => {
  const card = { id: 'c', closing_day: 3, due_day: 10 };
  const inst = C.buildInstallments(card, { amount_cents: 100000, installments: 10, date: '2026-01-15' });
  assert.equal(inst.length, 10);
  assert.equal(inst[0].invoice_month, '2026-02');
  assert.equal(inst[2].invoice_month, '2026-04');
  assert.equal(inst[2].installment_no, 3);
  assert.equal(inst[9].invoice_month, '2026-11');
  assert.equal(inst.reduce((s, i) => s + i.amount_cents, 0), 100000);
});

test('antecipar parcelas move só as futuras', () => {
  const plan = C.anticipatePlan([
    { id: 1, invoice_month: '2026-02' }, { id: 2, invoice_month: '2026-03' }, { id: 3, invoice_month: '2026-04' },
  ], '2026-02');
  assert.deepEqual(plan, [{ id: 2, invoice_month: '2026-02' }, { id: 3, invoice_month: '2026-02' }]);
});

const txs = [
  { kind: 'income', amount_cents: 500000, date: '2026-03-05', account_id: 'a1', paid: true },
  { kind: 'expense', amount_cents: 20000, date: '2026-03-06', account_id: 'a1', paid: true, category_id: 'mercado' },
  { kind: 'expense', amount_cents: 15000, date: '2026-03-20', account_id: 'a1', paid: false, category_id: 'luz' },
  { kind: 'expense', amount_cents: 30000, date: '2026-02-20', card_id: 'c1', invoice_month: '2026-03', category_id: 'mercado' },
  { kind: 'card_payment', amount_cents: 30000, date: '2026-03-10', account_id: 'a1', card_id: 'c1', invoice_month: '2026-03' },
  { kind: 'transfer', amount_cents: 100000, date: '2026-03-11', account_id: 'a1', to_account_id: 'a2' },
  { kind: 'adjustment', amount_cents: -500, date: '2026-03-12', account_id: 'a1' },
];

test('pagamento de fatura não conta como despesa duas vezes', () => {
  const s = C.monthSummary(txs, '2026-03');
  assert.equal(s.income, 500000);
  assert.equal(s.expense, 20000 + 15000 + 30000); // a compra no cartão conta 1x; o pagamento não
  assert.equal(s.pending, 15000);
  assert.equal(s.canSpend, 500000 - 65000);
});

test('saldo da conta considera transferências, fatura paga e ajuste; ignora pendentes', () => {
  const b1 = C.accountBalance({ id: 'a1', initial_balance_cents: 10000 }, txs);
  assert.equal(b1, 10000 + 500000 - 20000 - 30000 - 100000 - 500);
  const b2 = C.accountBalance({ id: 'a2', initial_balance_cents: 0 }, txs);
  assert.equal(b2, 100000);
});

test('fatura: total, pago e dívida do cartão', () => {
  assert.equal(C.invoiceTotal(txs, 'c1', '2026-03'), 30000);
  assert.equal(C.invoicePaid(txs, 'c1', '2026-03'), 30000);
  assert.equal(C.cardDebt(txs, 'c1'), 0);
  const st = C.invoiceStatus({ id: 'c1', closing_day: 1, due_day: 10 }, txs, '2026-03', '2026-03-15');
  assert.equal(st.status, 'paga');
});

test('conciliação gera o ajuste da diferença', () => {
  assert.equal(C.reconcileAdjustment(100000, 98750), -1250);
});

test('orçamento com alertas em 50, 80 e 100%', () => {
  assert.equal(C.budgetLevel(4999, 10000), 0);
  assert.equal(C.budgetLevel(5000, 10000), 50);
  assert.equal(C.budgetLevel(8000, 10000), 80);
  assert.equal(C.budgetLevel(10000, 10000), 100);
  assert.equal(C.budgetLevel(100, 0), null);
  const st = C.budgetStatus([{ id: 'mercado', kind: 'expense', budget_cents: 60000 }], txs, '2026-03');
  assert.equal(st[0].spent, 50000);
  assert.equal(st[0].level, 80);
});

test('contas fixas não duplicam lançamentos', () => {
  const rec = { id: 'r1', active: true, start_month: '2026-01', end_month: null, day_of_month: 31 };
  const existing = new Set(['r1|2026-01', 'r1|2026-02']);
  const due = C.recurringDue(rec, existing, '2026-04');
  assert.deepEqual(due.map(d => d.recurring_month), ['2026-03', '2026-04']);
  assert.equal(due[0].date, '2026-03-31');
  assert.equal(due[1].date, '2026-04-30');
  assert.equal(C.recurringDue({ ...rec, active: false }, existing, '2026-04').length, 0);
  assert.equal(C.recurringDue({ ...rec, end_month: '2026-02' }, existing, '2026-04').length, 0);
});

const members = [{ user_id: 'erick', income_cents: 600000 }, { user_id: 'amanda', income_cents: 400000 }];
const shared = [
  { kind: 'expense', shared: true, amount_cents: 10000, paid_by: 'erick', date: '2026-03-01' },
  { kind: 'expense', shared: true, private: true, amount_cents: 99999, paid_by: 'erick', date: '2026-03-01' },
  { kind: 'expense', shared: false, amount_cents: 5000, paid_by: 'amanda', date: '2026-03-01' },
];

test('divisão 50/50', () => {
  const r = C.splitBalance(shared, members, { split_mode: 'equal' }, '2026-03');
  assert.equal(r.total, 10000);
  assert.equal(r.debtor, 'amanda');
  assert.equal(r.amount, 5000);
});

test('divisão proporcional à renda', () => {
  const r = C.splitBalance(shared, members, { split_mode: 'income' }, '2026-03');
  assert.equal(r.owed.erick, 6000);
  assert.equal(r.owed.amanda, 4000);
  assert.equal(r.amount, 4000);
});

test('divisão percentual fixo e acerto', () => {
  const r = C.splitBalance(shared, members, { split_mode: 'percent', split_percent: 70, split_percent_user: 'amanda' }, '2026-03');
  assert.equal(r.owed.amanda, 7000);
  const withSettle = shared.concat([{ kind: 'settlement', amount_cents: 7000, paid_by: 'amanda', to_user: 'erick', date: '2026-03-02' }]);
  const r2 = C.splitBalance(withSettle, members, { split_mode: 'percent', split_percent: 70, split_percent_user: 'amanda' }, '2026-03');
  assert.equal(r2.amount, 0);
});

test('divisão: soma das partes = total (sem perder centavo)', () => {
  const t = [{ kind: 'expense', shared: true, amount_cents: 1001, paid_by: 'erick', date: '2026-03-01' }];
  const r = C.splitBalance(t, members, { split_mode: 'equal' }, '2026-03');
  assert.equal(r.owed.erick + r.owed.amanda, 1001);
});

test('metas', () => {
  const g = C.goalProgress({ target_cents: 120000, saved_cents: 30000, deadline: '2026-12-31' }, '2026-04-10');
  assert.equal(g.pct, 25);
  assert.equal(g.remaining, 90000);
  assert.equal(g.perMonth, 10000);
});

test('patrimônio = contas + investimentos - dívida dos cartões', () => {
  const t = [{ kind: 'expense', amount_cents: 5000, card_id: 'c1', invoice_month: '2026-04', date: '2026-03-20' }];
  const nw = C.netWorth([{ id: 'a1', initial_balance_cents: 100000 }], [{ id: 'c1' }], t, [{ current_cents: 20000 }]);
  assert.equal(nw.total, 100000 + 20000 - 5000);
});

test('importação OFX', () => {
  const ofx = `<OFX><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260305120000[-3:BRT]<TRNAMT>-45.90<FITID>abc1<MEMO>PADARIA
</STMTTRN><STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20260306<TRNAMT>1500.00<FITID>abc2<MEMO>SALARIO</STMTTRN></BANKTRANLIST></OFX>`;
  const r = C.parseOFX(ofx);
  assert.equal(r.length, 2);
  assert.deepEqual(r[0], { date: '2026-03-05', amount_cents: 4590, kind: 'expense', description: 'PADARIA', import_id: 'abc1' });
  assert.equal(r[1].kind, 'income');
  assert.equal(r[1].amount_cents, 150000);
});

test('importação CSV', () => {
  const csv = 'Data;Descrição;Valor\n05/03/2026;"Mercado; filial 2";-123,45\n06/03/2026;Salário;3.000,00\n';
  const r = C.parseCSV(csv);
  assert.equal(r.length, 2);
  assert.equal(r[0].description, 'Mercado; filial 2');
  assert.equal(r[0].amount_cents, 12345);
  assert.equal(r[1].amount_cents, 300000);
});

test('CSV exportado escapa campos e bloqueia fórmulas', () => {
  assert.equal(C.csvEscape('a;b'), '"a;b"');
  assert.equal(C.csvEscape('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(C.csvEscape('-12,50'), '-12,50');
});

test('armazenamento: porcentagem, nível e previsão', () => {
  const MB = 1048576;
  const f = C.storageForecast(100 * MB, 500 * MB, 10 * MB);
  assert.equal(f.pct, 20);
  assert.equal(f.level, 'ok');
  assert.equal(f.monthsTo80, 30); // (400-100)/10
  assert.equal(C.storageForecast(410 * MB, 500 * MB, 1 * MB).level, 'atencao');
  assert.equal(C.storageForecast(490 * MB, 500 * MB, 1 * MB).level, 'critico');
  assert.equal(C.storageForecast(10 * MB, 500 * MB, 0).monthsTo80, null);
  assert.equal(C.formatBytes(12 * MB), '12 MB');
  assert.equal(C.formatBytes(1.5 * MB), '1,5 MB');
  assert.equal(C.formatMonths(30), 'cerca de 2 anos');
  assert.equal(C.formatMonths(200), 'mais de 10 anos');
});
