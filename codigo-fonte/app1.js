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
