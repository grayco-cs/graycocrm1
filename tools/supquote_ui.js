/* __GC_PATCH_SUPQUOTE__ */
/* ── patch SUPQUOTE (owner 12/18) — the CRM side of netlify/functions/_lib/supquote.js + supquote-box.js (tools/supquote_ui.js, inserted by
   tools/patch_SUPQUOTE.py). "See this if we were to send it to bids@ it should auto match the job to Belltower cabins cuz it says it in
   the name dates and address can help match too."
   1. The job page → "🧾 Supplier quotes & orders": each vendor quote / order / invoice e-mailed to bids@ that is on this job — vendor,
      quote #, date, the Job / PO text on the paper, lines, subtotal, tax, total, terms, Quote / Ordered / Invoiced, WHY it matched, the
      line items (🔵 stated on the paper — never a guessed number), a ⚠ when the paper does not add up, the original file (private),
      and "Wrong job? Move it" (logged on the row; archive, never delete).
   2. Leads → 📨 Sub bids → "🧾 Supplier quotes — which job?": a close call (the top 3, one click), no match (suggestions + any job), or
      "looks like a supplier quote" (yes → pick the job · no → archive; it stays in Unsorted bids@ mail to sort as before).
   Staff only, by ROLE (the server answers 403 to marketing, crew, subs, customers — prices never leave staff). No alert / confirm / prompt.
   API: window._gcSupQuote = { load, rows(pid), jobHtml(pid), confirmHtml(), mountConfirm(el), act(op, body), paint } ─────────────── */
(function(){
var W = window; if (W._gcSupQuote) return;
var D = W.document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ if (n == null || n === '' || !isFinite(+n)) return '—'; var v = Math.round(+n * 100) / 100; return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function F(){ return typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch; }
function toast(t){ try { if (typeof W._gcToast === 'function') return W._gcToast(t); } catch (e) {} var d = D.createElement('div'); d.textContent = t; d.setAttribute('role', 'status'); d.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#1f2937;color:#fff;padding:10px 16px;border-radius:10px;z-index:99999;font:14px Inter,Arial,sans-serif'; D.body.appendChild(d); ST.call(W, function(){ d.remove(); }, 3500); }
function api(method, q, body){
  return Promise.resolve(F()('/.netlify/functions/bid-inbox?supquotes=1' + (q || ''), method === 'GET' ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }))
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j.__s = r.status; return j; }); }, function(){ return { ok: false, error: 'No signal — try again.' }; });
}
var S = { items: [], jobs: [], at: 0, no: false, busy: null, moveOpen: {} };
function load(force){
  if (S.no) return Promise.resolve(S);
  if (!force && S.busy) return S.busy;
  if (!force && Date.now() - S.at < 60000) return Promise.resolve(S);
  S.busy = api('GET').then(function(j){ S.busy = null; S.at = Date.now(); if (j.__s === 403 || j.__s === 401) { S.no = j.__s === 403; S.items = []; return S; } if (j.ok) { S.items = arr(j.items); S.jobs = arr(j.jobs); } return S; });
  return S.busy;
}
function rows(pid){ return S.items.filter(function(x){ return x && !x.archived && x.state === 'filed' && s(x.pid) === s(pid); }); }
function open(){ return S.items.filter(function(x){ return x && !x.archived && /^(confirm|unsorted|maybe)$/.test(s(x.state)); }); }
var BTN = 'border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:6px 10px;font:600 13px Inter,Arial,sans-serif;cursor:pointer;color:#0f172a';
var BTN_GO = 'border:0;background:#0f766e;color:#fff;border-radius:8px;padding:7px 12px;font:700 13px Inter,Arial,sans-serif;cursor:pointer';
var TD = 'padding:5px 7px;border-bottom:1px solid #e2e8f0;vertical-align:top';
function kindWord(x){ return ({ quote: 'Quote', order: 'Order', invoice: 'Invoice' })[s(x.docKind)] || 'Quote'; }
function whyLine(x){
  var m = x.match || {};
  var t = m.how === 'auto' ? '✓ Matched by the CRM: ' : m.how === 'confirmed' ? '✓ Picked: ' : m.how === 'moved' ? '↪ Moved: ' : '';
  return '<div data-sq-why style="font-size:12.5px;color:#065f46;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;padding:5px 8px;margin:6px 0">' + esc(t + s(m.why)) + '</div>';
}
function filesHtml(x){ return arr(x.files).filter(function(f){ return f && f.ref; }).map(function(f){ return '<button type="button" data-sq-file="' + esc(f.ref) + '" data-sq-fname="' + esc(f.name) + '" style="' + BTN + '">📄 ' + esc(f.name || 'Original') + '</button>'; }).join(' '); }
function jobOptions(cur){ return '<option value="">Pick the job…</option>' + S.jobs.filter(function(j){ return j.pid !== cur; }).map(function(j){ return '<option value="' + esc(j.pid) + '">' + esc(j.name) + '</option>'; }).join(''); }
function linesHtml(x){
  var L = arr(x.lines); if (!L.length) return '<div style="font-size:12.5px;color:#64748b">The line items could not be read — open the original.</div>';
  return '<details data-sq-lines><summary style="cursor:pointer;font-size:13px;font-weight:700">' + L.length + ' line item' + (L.length === 1 ? '' : 's') + ' <span style="font-weight:500;color:#1d4ed8">🔵 stated on the paper</span></summary><div style="overflow-x:auto"><table style="border-collapse:collapse;width:100%;font-size:12.5px;margin-top:4px"><thead><tr style="background:#f1f5f9;text-align:left"><th style="' + TD + '">Size</th><th style="' + TD + '">Product</th><th style="' + TD + ';text-align:right">Unit cost</th><th style="' + TD + ';text-align:right">Units</th><th style="' + TD + ';text-align:right">Total</th></tr></thead><tbody>'
    + L.map(function(l){ return '<tr data-sq-line><td style="' + TD + '">' + esc(l.dims) + '</td><td style="' + TD + '">🔵 ' + esc(l.desc) + (l.flag ? ' <span style="color:#b45309">⚠ ' + esc(l.flag) + '</span>' : '') + '</td><td style="' + TD + ';text-align:right">' + money(l.unitCost) + '</td><td style="' + TD + ';text-align:right">' + esc(l.units) + '</td><td style="' + TD + ';text-align:right">' + money(l.total) + '</td></tr>'; }).join('') + '</tbody></table></div></details>';
}
function rowHtml(x){
  var ck = x.check || {}, flags = arr(ck.flags);
  var h = '<div data-sq-row="' + esc(x.id) + '" style="border:1px solid #e2e8f0;border-radius:10px;padding:9px 11px;margin:8px 0;background:#fff">';
  h += '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between"><div><b>' + esc(x.vendor || (x.from && (x.from.name || x.from.email)) || 'Vendor') + '</b> · ' + kindWord(x) + (x.quoteNo ? ' #' + esc(x.quoteNo) : '') + (x.date ? ' · ' + esc(x.date) : '') + '</div>'
    + '<label style="font-size:12.5px">Status <select data-sq-status style="padding:4px 6px;border:1px solid #cbd5e1;border-radius:7px">' + ['Quote', 'Ordered', 'Invoiced'].map(function(t){ return '<option' + (s(x.status) === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label></div>';
  h += '<div style="font-size:13px;color:#334155;margin-top:4px">' + (x.po ? 'Job / PO on the paper: <b>' + esc(x.po) + '</b> · ' : '') + arr(x.lines).length + ' line' + (arr(x.lines).length === 1 ? '' : 's') + ' · Subtotal ' + money(x.subtotal) + ' · Tax ' + money(x.tax) + ' · <b>Total ' + money(x.total) + '</b>' + (x.terms ? ' · Terms ' + esc(x.terms) : '') + (x.shipNote ? ' · ' + esc(x.shipNote) : '') + '</div>';
  h += whyLine(x);
  if (flags.length) h += '<div data-sq-flag style="font-size:12.5px;color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:5px 8px;margin:6px 0">' + flags.map(esc).join('<br>') + '</div>';
  h += linesHtml(x);
  h += '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;align-items:center">' + filesHtml(x) + ' <button type="button" data-sq-move-open style="' + BTN + '">Wrong job? Move it</button></div>';
  if (S.moveOpen[x.id]) h += '<div data-sq-move style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;align-items:center;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px"><select data-sq-move-to style="padding:6px;border:1px solid #cbd5e1;border-radius:7px;max-width:260px">' + jobOptions(x.pid) + '</select><input data-sq-move-why placeholder="Why (optional)" style="padding:6px;border:1px solid #cbd5e1;border-radius:7px;min-width:160px"><button type="button" data-sq-move-go style="' + BTN_GO + '">Move</button><button type="button" data-sq-archive style="' + BTN + '">Archive it</button></div>';
  if (arr(x.moves).length) h += '<div style="font-size:12px;color:#64748b;margin-top:6px">' + arr(x.moves).map(function(m){ return '↪ ' + esc(s(m.at).slice(0, 10)) + ' ' + esc(m.by) + ': ' + esc(m.from && m.from.name) + ' → ' + esc(m.to && m.to.name) + (m.why ? ' (' + esc(m.why) + ')' : ''); }).join('<br>') + '</div>';
  return h + '</div>';
}
function jobHtml(pid){
  var R = rows(pid);
  return '<summary style="cursor:pointer;font-weight:800">🧾 Supplier quotes &amp; orders (' + R.length + ')</summary><div style="font-size:12px;color:#64748b;margin:4px 0">From bids@ — staff only: prices are never shown to subs or customers.</div>' + R.map(rowHtml).join('');
}
function pickHtml(x){
  var head = x.state === 'maybe' ? '🧾 Looks like a supplier quote — is it? ' : x.state === 'confirm' ? '🧾 Close call — which job? ' : '🧾 No job matched — which job? ';
  var h = '<div data-sq-pick="' + esc(x.id) + '" style="border:1px solid #e2e8f0;border-radius:10px;padding:9px 11px;margin:8px 0;background:#fff">';
  h += '<div><b>' + esc(head) + '</b> ' + esc(x.vendor || (x.from && (x.from.name || x.from.email)) || '') + (x.quoteNo ? ' · ' + kindWord(x) + ' #' + esc(x.quoteNo) : '') + (x.date ? ' · ' + esc(x.date) : '') + '</div>';
  h += '<div style="font-size:13px;color:#334155;margin:3px 0">' + (x.po ? 'Job / PO on the paper: <b>' + esc(x.po) + '</b>' : 'The paper names no job / PO') + ' · ' + esc(x.subject) + '</div>';
  if (x.state === 'maybe' && x.cls) h += '<div style="font-size:12px;color:#64748b">Why it may be one: ' + esc(x.cls.why) + '</div>';
  h += '<div style="display:flex;flex-direction:column;gap:6px;margin-top:6px">' + arr(x.top).slice(0, 3).map(function(t, i){ return '<button type="button" data-sq-confirm="' + esc(t.pid) + '" style="' + (i === 0 && x.state === 'confirm' ? BTN_GO : BTN) + ';text-align:left">✓ ' + esc(t.name) + ' <span style="font-weight:400;font-size:12px;opacity:.85">— ' + esc(t.why) + '</span></button>'; }).join('') + '</div>';
  h += '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;align-items:center"><select data-sq-other style="padding:6px;border:1px solid #cbd5e1;border-radius:7px;max-width:260px">' + jobOptions('').replace('Pick the job…', 'Another job…') + '</select>' + filesHtml(x) + '<button type="button" data-sq-archive style="' + BTN + '">' + (x.state === 'maybe' ? 'Not a supplier quote' : 'Archive it') + '</button></div>';
  return h + '</div>';
}
function confirmHtml(){
  var O = open(); if (!O.length) return '';
  return '<div style="border:1px solid #99f6e4;background:#f0fdfa;border-radius:10px;padding:8px 10px;margin-bottom:8px"><b>🧾 Supplier quotes — which job? (' + O.length + ')</b><div style="color:#475569;font-size:12px">Vendors\' quotes / orders / invoices e-mailed to bids@ the CRM could not put on one job by itself. One click files it (staff only).</div>' + O.map(pickHtml).join('') + '</div>';
}
function act(op, body){ return api('POST', '', Object.assign({ op: op }, body || {})).then(function(j){ if (!j.ok) { toast(s(j.error) || 'Could not save — try again.'); return j; } return load(true).then(function(){ paint(true); return j; }); }); }
/* clicks (one listener, the job card and the confirm card) */
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-sq-file],[data-sq-move-open],[data-sq-move-go],[data-sq-archive],[data-sq-confirm]') : null; if (!t) return;
  var row = t.closest('[data-sq-row],[data-sq-pick]'); var id = row ? (row.getAttribute('data-sq-row') || row.getAttribute('data-sq-pick')) : '';
  if (t.hasAttribute('data-sq-file')) { try { if (typeof W._gcOpenRef === 'function') W._gcOpenRef(t.getAttribute('data-sq-file'), t.getAttribute('data-sq-fname')); } catch (x) {} return; }
  if (t.hasAttribute('data-sq-move-open')) { S.moveOpen[id] = !S.moveOpen[id]; paint(true); return; }
  if (t.hasAttribute('data-sq-move-go')) { var to = row.querySelector('[data-sq-move-to]'), why = row.querySelector('[data-sq-move-why]'); if (!to || !to.value) { toast('Pick the job to move it to.'); return; } t.disabled = true; act('move', { id: id, pid: to.value, why: why ? why.value : '' }).then(function(j){ if (j.ok) { S.moveOpen[id] = false; toast('Moved to ' + s(j.item && j.item.jobName)); paint(true); } t.disabled = false; }); return; }
  if (t.hasAttribute('data-sq-archive')) { t.disabled = true; act('archive', { id: id, why: row.hasAttribute('data-sq-pick') ? t.textContent : 'archived from the job' }).then(function(j){ if (j.ok) toast('Archived (kept, not deleted)'); }); return; }
  if (t.hasAttribute('data-sq-confirm')) { t.disabled = true; act('confirm', { id: id, pid: t.getAttribute('data-sq-confirm') }).then(function(j){ if (j.ok) toast('Filed on ' + s(j.item && j.item.jobName)); }); return; }
}, true);
D.addEventListener('change', function(e){
  var t = e.target; if (!t || !t.closest) return;
  if (t.hasAttribute('data-sq-status')) { var id = t.closest('[data-sq-row]').getAttribute('data-sq-row'); act('status', { id: id, status: t.value }); return; }
  if (t.hasAttribute('data-sq-other') && t.value) { var id2 = t.closest('[data-sq-pick]').getAttribute('data-sq-pick'); t.disabled = true; act('confirm', { id: id2, pid: t.value }).then(function(j){ if (j.ok) toast('Filed on ' + s(j.item && j.item.jobName)); }); }
}, true);
function findBack(){ var m = D.querySelector('main'); if (!m) return null; var bs = m.getElementsByTagName('button'); for (var i = 0; i < bs.length && i < 80; i++) if (/^\s*←\s*All Projects\s*$/.test(bs[i].textContent || '')) return bs[i]; return null; }
function paintJob(force){
  var op = W._gcOpenProject, pid = op && op.id ? s(op.id) : '', cur = D.getElementById('gc-supq');
  if (!pid || S.no || !rows(pid).length) { if (cur) cur.remove(); return; }
  var back = findBack(); if (!back || typeof W._gcJobBox !== 'function') return; var box = W._gcJobBox(back); if (!box) return;
  var body = jobHtml(pid);
  if (!force && cur && cur.__b === body && cur.parentElement === box) return;
  if (cur && cur.contains(D.activeElement) && !force) return;
  var was = cur ? cur.open : true;
  if (!cur) { cur = D.createElement('details'); cur.id = 'gc-supq'; cur.setAttribute('data-gc-keep', '1'); cur.style.cssText = 'background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;margin:8px 0;font:14px Inter,Arial,sans-serif;color:#0f172a'; }
  cur.innerHTML = body; cur.__b = body; cur.open = was; if (cur.parentElement !== box) box.appendChild(cur);
}
function mountConfirm(el){
  if (!el || !el.parentNode) return null;
  var box = D.getElementById('gc-supq-confirm');
  if (!box) { box = D.createElement('div'); box.id = 'gc-supq-confirm'; box.style.cssText = 'font:14px Inter,Arial,sans-serif;color:#0f172a'; }
  if (box.nextSibling !== el) el.parentNode.insertBefore(box, el);
  var h = confirmHtml(); if (box.__b !== h && !box.contains(D.activeElement)) { box.innerHTML = h; box.__b = h; }
  return box;
}
function paint(force){
  try { if (D.hidden || D.documentElement.classList.contains('_fieldmode')) return; } catch (e) {}
  try { paintJob(force); } catch (e) {}
  try { var u = D.getElementById('gcbs-unsorted'); if (u) { var b = D.getElementById('gc-supq-confirm'); if (b && force) b.__b = ''; mountConfirm(u); } } catch (e) {}
}
function tick(){ var on = !!(W._gcOpenProject && W._gcOpenProject.id) || !!D.getElementById('gcbs-unsorted'); if (!on) return; load(false).then(function(){ paint(false); }); }
SI.call(W, tick, 1500);
W._gcSupQuote = { load: load, rows: rows, open: open, jobHtml: jobHtml, confirmHtml: confirmHtml, mountConfirm: mountConfirm, act: act, paint: paint, state: function(){ return { n: S.items.length, open: open().length, at: S.at, no: S.no }; }, _S: S };
})();
