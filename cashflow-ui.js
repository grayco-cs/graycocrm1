/* ============================================================================
   GrayCo — CASH FLOW FORECAST screen (patch CASHFLOW).   /cashflow-ui.js
   Accounting → 📈 Cash Forecast. Owners (admins) — and the office only where the existing accounting gate already
   opens the cash screens for her (patch OFFICEFULL, _gcIsOfficeFull). Anyone else: the tab is not there and this
   screen draws nothing.

   • The numbers: /cashflow-core.js (pure) over the records the CRM already has — read only. Nothing here writes an
     invoice, a bill, a payroll run or anything to QuickBooks.
   • Starting balance: the existing "cash on hand" (gc_cash_anchor, owners' vault) — typed by staff. No bank connection.
   • Kept in public.gc_cashflow (docs/cashflow.sql): recurring expenses, one-off manual items, what-ifs, the low-balance
     line (admins only). Until the SQL has run the screen still works, says "Run docs/cashflow.sql first" and keeps
     changes on this screen only (lost on reload).
   • Read once when the tab opens and after each save. No timers, no polling. No alert / confirm / prompt.
   ========================================================================== */
(function (W, D) {
'use strict';
if (W._gcCashflow) return;
var SB = 'https://ieeonhpfahmwwecizdut.supabase.co';
var TABLE = 'gc_cashflow';
function C(){ return W._gcCashflowCore; }
function K(){ return W._gcAcctCF || {}; }
function crm(){ return W._crm || {}; }
function arr(v){ return Array.isArray(v) ? v : []; }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function n2(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function esc(v){ return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function money(v){ var x = Math.round(n2(v) * 100) / 100; var t = '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return x < 0 ? '−' + t : t; }
function money0(v){ var x = Math.round(n2(v)); var t = '$' + Math.abs(x).toLocaleString('en-US'); return x < 0 ? '−' + t : t; }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function fmtDay(v){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); if (!m) return '—'; var d = new Date(+m[1], +m[2] - 1, +m[3], 12); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ' ' + (+m[2]) + '/' + (+m[3]); }
function nowIso(){ return new Date().toISOString(); }
function me(){ try { return s(localStorage.getItem('grayco_user')) || 'staff'; } catch (e) { return 'staff'; } }
function uid(p){ return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

/* ── who may look / change ─────────────────────────────────────────────── */
function mayView(){ try { if (K().isAdmin) return !!K().isAdmin(); } catch (e) {} return false; }
function realAdmin(){
  try { if (typeof W._gcCashVaultAdmin === 'function') return !!W._gcCashVaultAdmin(); } catch (e) {}
  try { if (typeof W.__gcAuthIsAdmin === 'function') return !!W.__gcAuthIsAdmin(); } catch (e) {}
  return false;
}

/* ── the store: public.gc_cashflow ─────────────────────────────────────── */
var ST = { state: 'idle', rows: {}, loadedAt: 0, err: '', ui: { filter: 'all', week: '', cat: '', edit: '', open: { rec: false, man: false } } };
function rowsOf(kind){ return Object.keys(ST.rows).map(function(k){ return ST.rows[k]; }).filter(function(r){ return r && r.kind === kind && !r.archived; }); }
function dataOf(kind){ return rowsOf(kind).map(function(r){ return Object.assign({ id: r.id }, r.data || {}); }); }
function missing(st, body){ return st === 404 || /PGRST205|42P01|does not exist|Could not find the table/i.test(body || ''); }
function load(){
  if (ST.state === 'loading') return Promise.resolve();
  ST.state = 'loading';
  return W.fetch(SB + '/rest/v1/' + TABLE + '?select=id,kind,data,archived,updated_at,updated_by&archived=eq.false', { cache: 'no-store' }).then(function(r){
    return r.text().then(function(t){
      if (!r.ok) { ST.state = missing(r.status, t) ? 'missing' : 'error'; ST.err = 'HTTP ' + r.status; return; }
      var L = []; try { L = JSON.parse(t); } catch (e) {}
      var keepLocal = {}; Object.keys(ST.rows).forEach(function(k){ if (ST.rows[k] && ST.rows[k]._local) keepLocal[k] = ST.rows[k]; });
      ST.rows = {}; arr(L).forEach(function(x){ if (x && x.id) ST.rows[x.id] = x; });
      Object.keys(keepLocal).forEach(function(k){ if (!ST.rows[k]) ST.rows[k] = keepLocal[k]; });
      ST.state = 'ready'; ST.loadedAt = Date.now();
    });
  }, function(){ ST.state = 'offline'; });
}
function save(row){
  row = Object.assign({}, row, { updated_at: nowIso(), updated_by: me() });
  ST.rows[row.id] = row;
  if (ST.state !== 'ready') { row._local = true; return Promise.resolve({ ok: false, local: true }); }
  var body = { id: row.id, kind: row.kind, data: row.data || {}, archived: !!row.archived, updated_at: row.updated_at, updated_by: row.updated_by };
  return W.fetch(SB + '/rest/v1/' + TABLE + '?on_conflict=id', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal,resolution=merge-duplicates' }, body: JSON.stringify([body]) })
    .then(function(r){ return r.text().then(function(t){ if (!r.ok) { row._local = true; if (missing(r.status, t)) ST.state = 'missing'; return { ok: false, status: r.status }; } delete row._local; return { ok: true }; }); }, function(){ row._local = true; return { ok: false }; });
}
function archive(id){ var r = ST.rows[id]; if (!r) return Promise.resolve(); return save(Object.assign({}, r, { archived: true })).then(function(x){ if (ST.rows[id]) ST.rows[id].archived = true; return x; }); }

/* ── the starting balance = the existing "cash on hand" ────────────────── */
function anchor(){ try { if (W._gcGetCashAnchor) return W._gcGetCashAnchor(); } catch (e) {} return null; }
function setAnchor(a, d){ try { if (W._gcSetCashAnchor) return W._gcSetCashAnchor(a, d); } catch (e) {} return null; }
function lowLine(){ var r = ST.rows['setting:low']; var v = r && !r.archived && r.data ? r.data.amount : null; return v == null || v === '' ? null : n2(v); }

/* ── the model ─────────────────────────────────────────────────────────── */
function baseOf(p){ return n2(p.contract) || n2(p.contractAmt) || n2(p.bidAmount) || n2(p.drawPlan && p.drawPlan.total); }
function hooks(){
  var R = W._gcAcctRules || null;
  return {
    rules: R,
    tomb: function(id){ try { return !!(R && (R.tomb('invs', id) || R.tomb('invoices', id) || (R.folded && R.folded('invs', id)))); } catch (e) { return false; } },
    subPayDate: function(iv){ try { if (W._gcSubPayDate) return W._gcSubPayDate(iv); } catch (e) {} var d = s(iv.recvDate || iv.date); return d ? C().util.addDays(d, (5 - new Date(d.slice(0, 10) + 'T12:00:00').getDay() + 7) % 7) : ''; },
    payAnchor: function(){ var c = W._gcCurrentPayPeriod && W._gcCurrentPayPeriod(); return c && (c.nominal || c.payday); },
    paydays: W._gcPayPeriodFor && W._gcNextPayPeriod ? function(from, to){ var out = [], p = W._gcPayPeriodFor(from), i = 0; for (; p && p.payday && p.payday <= to && i < 40; p = W._gcNextPayPeriod(p), i++) out.push({ payday: p.payday, weeks: p.weeks && p.weeks.length ? p.weeks.length : 2, perYear: p.old ? 26 : 24 }); return out; } : null,   /* patch PAYREL */
    payDateAdjust: W._gcPayDateAdjust ? function(d){ return W._gcPayDateAdjust(d); } : null,
    drawsOf: function(p){ var T = W._gcPropTerms; if (!T || !T.drawsOf || !p.drawPlan || !p.drawPlan.key) return []; return T.drawsOf(p.drawPlan.key, baseOf(p), p); },
    depositPaid: function(p){ var T = W._gcPropTerms; return !!(T && T.depositPaid && T.depositPaid(p)); },
    approved: W._gcInvoiceApproved ? function(iv){ return W._gcInvoiceApproved(iv); } : null
  };
}
function model(){
  var X = {}; try { X = (K().extra && K().extra()) || {}; } catch (e) {}
  var c = crm(), an = anchor();
  var col = C().collect({ today: today(), invoices: arr(c.invoices), projects: arr(c.projects), payrollRuns: arr(X.runs), payrollProfiles: arr(X.profiles),
    cards: arr(X.cards), charges: arr(X.charges), reg: arr(X.reg), recurring: dataOf('recurring'), manual: dataOf('manual') }, hooks());
  var f = C().forecast(col, { start: an ? an.amount : null, low: lowLine(), whatifs: dataOf('whatif') });
  f.anchor = an; return f;
}

/* ── the chart: weekly money in / out bars + the projected balance line + the low-balance line ── */
function chart(f){
  var Wd = 960, H = 300, padL = 64, padR = 16, padT = 16, padB = 34, wk = f.weeks, n = wk.length;
  var hasStart = f.start != null;
  var vals = [0]; wk.forEach(function(w){ vals.push(w.in, -w.out); if (hasStart) vals.push(w.balance); });
  if (hasStart) vals.push(f.start); if (f.low != null && hasStart) vals.push(f.low);
  var mx = Math.max.apply(null, vals), mn = Math.min.apply(null, vals); if (mx === mn) { mx += 1; mn -= 1; }
  var span = mx - mn; mx += span * 0.06; mn -= span * 0.06;
  var y = function(v){ return padT + (mx - v) / (mx - mn) * (H - padT - padB); };
  var bw = (Wd - padL - padR) / n, x = function(i){ return padL + i * bw; };
  var ticks = []; var step = Math.pow(10, Math.floor(Math.log10((mx - mn) / 4 || 1))); var m = (mx - mn) / step; step *= m > 20 ? 5 : m > 8 ? 2 : 1;
  for (var tv = Math.ceil(mn / step) * step; tv <= mx; tv += step) ticks.push(tv);
  var g = '<svg class="gccf-svg" viewBox="0 0 ' + Wd + ' ' + H + '" role="img" aria-label="Projected balance and money in and out by week">';
  ticks.forEach(function(tv){ g += '<line x1="' + padL + '" x2="' + (Wd - padR) + '" y1="' + y(tv).toFixed(1) + '" y2="' + y(tv).toFixed(1) + '" class="gccf-grid' + (tv === 0 ? ' z' : '') + '"/><text x="' + (padL - 6) + '" y="' + (y(tv) + 4).toFixed(1) + '" class="gccf-ax" text-anchor="end">' + esc(money0(tv).replace(/,000$/, 'k').replace(/\$(\d+),(\d{3})k$/, '$$$1.$2M')) + '</text>'; });
  wk.forEach(function(w, i){
    var cx = x(i), b = Math.max(2, bw * 0.34), gap = 2, y0 = y(0);
    if (w.in > 0) g += '<rect class="gccf-in" x="' + (cx + bw / 2 - b - gap / 2).toFixed(1) + '" y="' + y(w.in).toFixed(1) + '" width="' + b.toFixed(1) + '" height="' + Math.max(1, y0 - y(w.in)).toFixed(1) + '" rx="3"/>';
    if (w.out > 0) g += '<rect class="gccf-out" x="' + (cx + bw / 2 + gap / 2).toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + b.toFixed(1) + '" height="' + Math.max(1, y(-w.out) - y0).toFixed(1) + '" rx="3"/>';
    if (i % (n > 9 ? 2 : 1) === 0) g += '<text x="' + (cx + bw / 2).toFixed(1) + '" y="' + (H - 12) + '" class="gccf-ax" text-anchor="middle">' + esc(fmtDay(w.from).slice(4)) + '</text>';
  });
  if (f.low != null && hasStart) g += '<line class="gccf-low" x1="' + padL + '" x2="' + (Wd - padR) + '" y1="' + y(f.low).toFixed(1) + '" y2="' + y(f.low).toFixed(1) + '"/><text class="gccf-lowt" x="' + (Wd - padR - 4) + '" y="' + (y(f.low) - 6).toFixed(1) + '" text-anchor="end">⚠ Low-balance line ' + esc(money0(f.low)) + '</text>';
  if (hasStart) {
    var pts = wk.map(function(w, i){ return (x(i) + bw / 2).toFixed(1) + ',' + y(w.balance).toFixed(1); });
    g += '<polyline class="gccf-bal" points="' + pts.join(' ') + '"/>';
    wk.forEach(function(w, i){ g += '<circle class="gccf-dot' + (w.below ? ' bad' : '') + '" cx="' + (x(i) + bw / 2).toFixed(1) + '" cy="' + y(w.balance).toFixed(1) + '" r="4.5"/>'; });
  }
  /* hit targets (bigger than the marks): hover = tooltip, click = that week's items */
  wk.forEach(function(w, i){ g += '<rect class="gccf-hit" data-cf="week" data-week="' + esc(w.from) + '" x="' + x(i).toFixed(1) + '" y="' + padT + '" width="' + bw.toFixed(1) + '" height="' + (H - padT - padB) + '"><title>Week of ' + esc(fmtDay(w.from)) + ' — in ' + esc(money(w.in)) + ', out ' + esc(money(w.out)) + (hasStart ? ', balance ' + esc(money(w.balance)) : '') + '</title></rect>'; });
  return g + '</svg>';
}

/* ── drawing ───────────────────────────────────────────────────────────── */
var CSS = [
'#gccf-root{font-family:Inter,-apple-system,Arial,sans-serif;color:#0f172a;max-width:1240px}',
'#gccf-root *{box-sizing:border-box}',
'.gccf-head{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin:4px 0 12px}',
'.gccf-head h2{margin:0;font-size:18px;flex:1 1 260px}',
'.gccf-head h2 small{display:block;font-size:12px;color:#64748b;font-weight:500;margin-top:2px}',
'.gccf-f{display:flex;flex-direction:column;gap:3px;font-size:12px;color:#475569;font-weight:600}',
'.gccf-f input,.gccf-f select,.gccf-in{border:1px solid #cbd5e1;border-radius:8px;padding:7px 9px;font:14px Inter,-apple-system,Arial,sans-serif;color:#0f172a;background:#fff;min-width:0}',
'.gccf-row{display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap}',
'.gccf-btn{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:7px 12px;font:600 13px Inter,-apple-system,Arial,sans-serif;cursor:pointer;min-height:34px}',
'.gccf-btn:hover{background:#f8fafc}.gccf-btn.p{background:#047857;border-color:#047857;color:#fff}.gccf-btn.s{padding:4px 8px;min-height:28px;font-size:12px}',
'.gccf-btn.on{background:#ecfdf5;border-color:#047857;color:#065f46}',
'.gccf-ban{border-radius:10px;padding:10px 12px;margin:0 0 12px;font-size:13px;line-height:1.45}',
'.gccf-ban.warn{background:#fffbeb;border:1px solid #fcd34d;color:#78350f}.gccf-ban.bad{background:#fef2f2;border:1px solid #fca5a5;color:#7f1d1d}.gccf-ban.info{background:#f8fafc;border:1px solid #e2e8f0;color:#334155}',
'.gccf-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:12px}',
'.gccf-k{border:1px solid #e2e8f0;border-radius:12px;padding:12px;background:#fff}',
'.gccf-k h3{margin:0 0 6px;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:.04em}',
'.gccf-k .big{font-size:22px;font-weight:800}.gccf-k .big.neg{color:#b91c1c}',
'.gccf-k .sub{font-size:12px;color:#475569;margin-top:4px;line-height:1.5}',
'.gccf-card{border:1px solid #e2e8f0;border-radius:12px;background:#fff;padding:12px;margin-bottom:12px}',
'.gccf-card h3{margin:0 0 8px;font-size:15px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
'.gccf-card h3 .r{margin-left:auto;display:flex;gap:6px;flex-wrap:wrap}',
'.gccf-legend{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:#334155;margin:0 0 6px}',
'.gccf-legend i{display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:-2px;margin-right:5px}',
'.gccf-svg{width:100%;height:auto;display:block}',
'.gccf-grid{stroke:#e2e8f0;stroke-width:1}.gccf-grid.z{stroke:#94a3b8}',
'.gccf-ax{font-size:11px;fill:#64748b}',
'.gccf-in{fill:#16a34a}.gccf-out{fill:#dc2626}',
'.gccf-bal{fill:none;stroke:#334155;stroke-width:2.5;stroke-linejoin:round}',
'.gccf-dot{fill:#334155;stroke:#fff;stroke-width:2}.gccf-dot.bad{fill:#b45309}',
'.gccf-low{stroke:#d97706;stroke-width:2;stroke-dasharray:6 5}.gccf-lowt{font-size:12px;font-weight:700;fill:#92400e}',
'.gccf-hit{fill:transparent;cursor:pointer}.gccf-hit:hover{fill:rgba(15,23,42,.05)}',
'.gccf-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}',
'.gccf-t{width:100%;border-collapse:collapse;font-size:13px}',
'.gccf-t th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#64748b;border-bottom:1px solid #e2e8f0;padding:6px 8px;white-space:nowrap}',
'.gccf-t td{border-bottom:1px solid #f1f5f9;padding:7px 8px;vertical-align:top}',
'.gccf-t .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}',
'.gccf-t tr.skip td{color:#94a3b8;text-decoration:line-through}.gccf-t tr.skip td.act{text-decoration:none}',
'.gccf-t tr.tot td{font-weight:800;border-top:2px solid #e2e8f0}',
'.gccf-tag{display:inline-block;font-size:11px;font-weight:700;border-radius:999px;padding:1px 7px;margin:1px 3px 1px 0;background:#f1f5f9;color:#334155;white-space:nowrap}',
'.gccf-tag.in{background:#dcfce7;color:#14532d}.gccf-tag.out{background:#fee2e2;color:#7f1d1d}.gccf-tag.late{background:#fef3c7;color:#78350f}.gccf-tag.est{background:#e0f2fe;color:#0c4a6e}.gccf-tag.wi{background:#ede9fe;color:#4c1d95}',
'.gccf-sm{font-size:12px;color:#64748b}',
'.gccf-chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}',
'.gccf-a{background:none;border:0;padding:0;color:#047857;font:inherit;font-weight:600;cursor:pointer;text-align:left;text-decoration:underline;text-underline-offset:2px}',
'.gccf-ed{background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin-top:6px}',
'.gccf-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end}',
'.gccf-toast{position:fixed;bottom:calc(96px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);background:#fff;color:#111827;border:1px solid #e5e7eb;padding:10px 16px;border-radius:10px;z-index:2147483300;font:600 14px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.18);max-width:calc(100vw - 32px)}',
'@media (max-width:760px){.gccf-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.gccf-k .big{font-size:18px}.gccf-head h2{flex-basis:100%}.gccf-hide-m{display:none}.gccf-t{font-size:12px}.gccf-t td,.gccf-t th{padding:6px 5px}}'
].join('\n');
function css(){ if (D.getElementById('gccf-css')) return; var st = D.createElement('style'); st.id = 'gccf-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }
function toast(msg){ try { if (typeof W._toast === 'function') { W._toast(msg); return; } } catch (e) {} var t = D.createElement('div'); t.className = 'gccf-toast'; t.setAttribute('role', 'status'); t.textContent = msg; D.body.appendChild(t); setTimeout(function(){ t.remove(); }, 3500); }

function searchQ(){ var el = D.getElementById('gck-q'); return low(el && el.value); }
function itemTags(it){
  var t = '<span class="gccf-tag ' + it.dir + '">' + (it.dir === 'in' ? 'in' : 'out') + '</span>';
  if (it.pastDue) t += '<span class="gccf-tag late">past due</span>';
  if (it.est) t += '<span class="gccf-tag est">estimate</span>';
  if (it.whatif) t += '<span class="gccf-tag wi">what-if: ' + esc(it.whatif) + '</span>';
  return t;
}
function whatifOf(key){ return rowsOf('whatif').filter(function(r){ return r.data && r.data.key === key; })[0] || null; }
function itemRow(it, F){
  var wi = whatifOf(it.key), open = ST.ui.edit === it.key;
  var ref = it.ref || {}, what = esc(it.label);
  if (ref.kind === 'inv' && ref.id) what = '<button type="button" class="gccf-a" data-cf="openinv" data-id="' + esc(ref.id) + '">' + what + '</button>';
  else if (ref.kind === 'job' && ref.id) what = '<button type="button" class="gccf-a" data-cf="openjob" data-id="' + esc(ref.id) + '">' + what + '</button>';
  var h = '<tr class="' + (it.skipped ? 'skip' : '') + '" data-key="' + esc(it.key) + '"><td class="n">' + (it.date ? esc(fmtDay(it.date)) + (it.pastDue ? '<div class="gccf-sm">' + esc(it.date) + '</div>' : '') : '<span class="gccf-sm">undated</span>') + '</td>' +
    '<td>' + what + '<div class="gccf-sm">' + esc(it.who) + (it.job ? ' · ' + esc(it.job) : '') + '</div><div>' + itemTags(it) + '</div></td>' +
    '<td class="gccf-hide-m"><span class="gccf-sm">' + esc(C().CAT[it.cat].label) + '<br>' + esc(it.basis) + (it.note ? ' · ' + esc(it.note) : '') + '</span></td>' +
    '<td class="n">' + (it.dir === 'out' ? '−' : '') + money(it.amount) + '</td>' +
    '<td class="act n">' + (it.manual ? '<button type="button" class="gccf-btn s" data-cf="delman" data-id="' + esc(it.ref.id) + '">Remove</button> ' : '') +
    (wi ? '<button type="button" class="gccf-btn s" data-cf="wioff" data-id="' + esc(wi.id) + '">Undo what-if</button>' : '<button type="button" class="gccf-btn s" data-cf="wi" data-key="' + esc(it.key) + '" aria-expanded="' + open + '">What if…</button>') + '</td></tr>';
  if (open) h += '<tr><td colspan="5"><div class="gccf-ed" data-wi-for="' + esc(it.key) + '"><div class="gccf-row">' +
    '<label class="gccf-f">What if<select id="gccf-wik"><option value="delay">it is late by…</option><option value="move">it moves to a date</option><option value="skip">it does not happen (leave it out)</option><option value="amount">the amount is different</option></select></label>' +
    '<label class="gccf-f">Days late<input id="gccf-wid" type="number" inputmode="numeric" placeholder="enter days" style="width:110px"></label>' +
    '<label class="gccf-f">New date<input id="gccf-widt" type="date"></label>' +
    '<label class="gccf-f">New amount<input id="gccf-wia" type="number" step="0.01" inputmode="decimal" placeholder="enter value" style="width:130px"></label>' +
    '<button type="button" class="gccf-btn p" data-cf="wisave" data-key="' + esc(it.key) + '">Apply what-if</button><button type="button" class="gccf-btn" data-cf="wicancel">Cancel</button></div>' +
    '<div class="gccf-sm" style="margin-top:6px">A what-if changes only this forecast. The invoice / bill itself is not touched.</div></div></td></tr>';
  return h;
}
function listFiltered(f){
  var q = searchQ(), U = ST.ui, out = f.items.filter(function(it){
    if (U.week) { var w = f.weeks.filter(function(x){ return x.from === U.week; })[0]; if (!w || !it.when || it.when < w.from || it.when > w.to) return false; }
    if (U.filter === 'in' && it.dir !== 'in') return false;
    if (U.filter === 'out' && it.dir !== 'out') return false;
    if (U.filter === 'undated' && (it.date || it.skipped)) return false;
    if (U.filter === 'whatif' && !it.whatif) return false;
    if (U.filter !== 'undated' && U.filter !== 'whatif' && !it.date && !it.skipped) return false;
    if (U.filter !== 'undated' && it.beyond) return false;
    if (U.cat && it.cat !== U.cat) return false;
    if (q && [it.label, it.who, it.job, it.note, String(it.amount)].join(' ').toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
  return out.sort(function(a, b){ var x = a.when || a.date || '9999', y = b.when || b.date || '9999'; return x < y ? -1 : x > y ? 1 : (a.dir === b.dir ? b.amount - a.amount : a.dir === 'in' ? -1 : 1); });
}

function draw(root){
  var f = model(), adm = realAdmin(), an = f.anchor, U = ST.ui, t = today();
  var stale = an && an.asOf && C().util.daysBetween(an.asOf, t) > 7;
  var h = '<div class="gccf-head"><h2>📈 Cash forecast — next 90 days<small>Expected money in and out from the records in the CRM (read only — nothing is sent to QuickBooks). Starting balance is typed in; there is no bank connection.</small></h2>' +
    '<div class="gccf-row"><label class="gccf-f">Starting balance (cash on hand)<input id="gccf-start" type="number" step="0.01" inputmode="decimal" placeholder="enter value" value="' + (an ? esc(an.amount) : '') + '" style="width:150px"></label>' +
    '<label class="gccf-f">As of<input id="gccf-asof" type="date" value="' + esc((an && an.asOf) || t) + '"></label><button type="button" class="gccf-btn" data-cf="savestart">Save</button></div>' +
    '<div class="gccf-row"><label class="gccf-f">Low-balance warning line' + (adm ? '' : ' (set by an owner)') + '<input id="gccf-low" type="number" step="100" inputmode="decimal" placeholder="' + (adm ? 'enter value' : 'not set') + '" value="' + (f.low != null ? esc(f.low) : '') + '" style="width:140px"' + (adm ? '' : ' disabled') + '></label>' + (adm ? '<button type="button" class="gccf-btn" data-cf="savelow">Save</button>' : '') + '</div></div>';
  if (ST.state === 'missing') h += '<div class="gccf-ban warn"><b>Run docs/cashflow.sql first.</b> The forecast works, but recurring expenses, manual items, what-ifs and the low-balance line are kept on this screen only until the owner runs <b>docs/cashflow.sql</b> in Supabase (they are lost on reload).</div>';
  else if (ST.state === 'error' || ST.state === 'offline') h += '<div class="gccf-ban warn">Could not read the saved forecast items (' + esc(ST.err || ST.state) + '). The numbers below use the CRM records only. <button type="button" class="gccf-btn s" data-cf="reload">Try again</button></div>';
  if (f.start == null) h += '<div class="gccf-ban info">Enter the <b>starting balance</b> (cash in the bank today) to see the projected balance. Until then the chart shows money in and out only.</div>';
  else if (stale) h += '<div class="gccf-ban warn">The starting balance is from <b>' + esc(an.asOf) + '</b>. Money that came in or went out since then is not in it — update it for a better forecast.</div>';
  if (f.belowWeeks.length) h += '<div class="gccf-ban bad">⚠ <b>Below the low-balance line</b> in ' + f.belowWeeks.length + ' week' + (f.belowWeeks.length === 1 ? '' : 's') + ', first the week of <b>' + esc(fmtDay(f.belowWeeks[0])) + '</b>. Lowest point ' + money(f.lowest.balance) + ' (week of ' + esc(fmtDay(f.lowest.week)) + ').</div>';
  /* 30 / 60 / 90 */
  h += '<div class="gccf-kpis">' + [30, 60, 90].map(function(nd){ var x = f.totals[nd]; return '<div class="gccf-k" data-kpi="' + nd + '"><h3>Next ' + nd + ' days</h3><div class="big' + (x.net < 0 ? ' neg' : '') + '">' + (x.net >= 0 ? '+' : '') + money0(x.net) + '</div><div class="sub">In ' + money0(x.in) + ' · Out ' + money0(x.out) + (x.end != null ? '<br>Balance on ' + esc(fmtDay(x.to)) + ': <b' + (f.low != null && x.end < f.low ? ' style="color:#b91c1c"' : '') + '>' + money0(x.end) + '</b>' : '') + '</div></div>'; }).join('') +
    '<div class="gccf-k" data-kpi="undated"><h3>Undated</h3><div class="big">' + money0(f.undated.in - f.undated.out) + '</div><div class="sub">In ' + money0(f.undated.in) + ' · Out ' + money0(f.undated.out) + '<br>' + f.undated.items.length + ' item' + (f.undated.items.length === 1 ? '' : 's') + ' with no date — not in the weeks <button type="button" class="gccf-a" data-cf="filter" data-v="undated">see them</button></div></div></div>';
  /* chart */
  h += '<div class="gccf-card"><h3>Week by week<span class="r"><span class="gccf-sm">Click a week to see its items</span></span></h3><div class="gccf-legend"><span><i style="background:#16a34a"></i>Money in</span><span><i style="background:#dc2626"></i>Money out</span>' + (f.start != null ? '<span><i style="background:#334155;height:3px;vertical-align:3px"></i>Projected balance (end of week)</span>' : '') + (f.low != null && f.start != null ? '<span><i style="background:none;border-top:2px dashed #d97706;height:0;vertical-align:3px"></i>Low-balance line</span>' : '') + '</div>' + chart(f) + '</div>';
  /* by category */
  var cats = Object.keys(C().CAT).filter(function(k){ return f.byCat[k]; }).map(function(k){ return f.byCat[k]; });
  h += '<div class="gccf-card"><h3>Next 90 days by kind</h3><div class="gccf-wrap"><table class="gccf-t"><thead><tr><th>Kind</th><th class="n">Items</th><th class="n">In</th><th class="n">Out</th></tr></thead><tbody>' +
    (cats.length ? cats.map(function(c){ return '<tr><td><button type="button" class="gccf-a" data-cf="cat" data-v="' + esc(c.cat) + '">' + esc(c.label) + '</button></td><td class="n">' + c.n + '</td><td class="n">' + (c.dir === 'in' ? money(c.amount) : '') + '</td><td class="n">' + (c.dir === 'out' ? money(c.amount) : '') + '</td></tr>'; }).join('') : '<tr><td colspan="4" class="gccf-sm">Nothing expected in the next 90 days.</td></tr>') +
    '<tr class="tot"><td>Total</td><td></td><td class="n">' + money(f.totals[90].in) + '</td><td class="n">' + money(f.totals[90].out) + '</td></tr></tbody></table></div></div>';
  /* drill-down */
  var L = listFiltered(f), wsel = U.week ? f.weeks.filter(function(x){ return x.from === U.week; })[0] : null;
  var nolag = rowsOf('whatif').filter(function(r){ return r.data && r.data.kind === 'nolag'; })[0];
  h += '<div class="gccf-card" id="gccf-list"><h3>Every item' + (wsel ? ' — week of ' + esc(fmtDay(wsel.from)) + ' <button type="button" class="gccf-btn s" data-cf="week" data-week="">Show all weeks</button>' : '') + (U.cat ? ' — ' + esc(C().CAT[U.cat].label) + ' <button type="button" class="gccf-btn s" data-cf="cat" data-v="">All kinds</button>' : '') +
    '<span class="r"><button type="button" class="gccf-btn s' + (nolag ? ' on' : '') + '" data-cf="nolag" aria-pressed="' + !!nolag + '">What if customers pay on the due date</button></span></h3>' +
    '<div class="gccf-chips">' + [['all', 'All dated'], ['in', 'Money in'], ['out', 'Money out'], ['undated', 'Undated (' + f.undated.items.length + ')'], ['whatif', 'What-ifs']].map(function(c){ return '<button type="button" class="gccf-btn s' + (U.filter === c[0] ? ' on' : '') + '" data-cf="filter" data-v="' + c[0] + '" aria-pressed="' + (U.filter === c[0]) + '">' + esc(c[1]) + '</button>'; }).join('') + '</div>';
  if (U.filter === 'undated') h += '<div class="gccf-ban info">These have <b>no date</b> on file (no due date, no release date, no pay day). They are not spread over the weeks or counted in the 30 / 60 / 90 totals. Add the date on the record itself, or use <b>What if… → it moves to a date</b> to place one in this forecast.</div>';
  var tin = 0, tout = 0; L.forEach(function(it){ if (it.skipped) return; if (it.dir === 'in') tin += it.amount; else tout += it.amount; });
  h += '<div class="gccf-wrap"><table class="gccf-t" data-cf-list="1"><thead><tr><th class="n">Date</th><th>What</th><th class="gccf-hide-m">Kind · how it is dated</th><th class="n">Amount</th><th></th></tr></thead><tbody>' +
    (L.length ? L.slice(0, 600).map(function(it){ return itemRow(it, f); }).join('') : '<tr><td colspan="5" class="gccf-sm">Nothing here.</td></tr>') +
    (L.length ? '<tr class="tot"><td></td><td>' + L.length + ' item' + (L.length === 1 ? '' : 's') + (L.length > 600 ? ' (first 600 shown)' : '') + '</td><td class="gccf-hide-m"></td><td class="n">In ' + money(tin) + '<br>Out ' + money(tout) + '</td><td></td></tr>' : '') + '</tbody></table></div></div>';
  /* recurring expenses */
  var rec = dataOf('recurring');
  h += '<div class="gccf-card" id="gccf-rec"><h3>🔁 Recurring expenses<span class="r"><button type="button" class="gccf-btn s" data-cf="recadd">+ Add</button><button type="button" class="gccf-btn s" data-cf="recoh" title="Copy the lines of the Monthly overhead list (the day each is paid still has to be entered)">Copy from Monthly overhead list</button></span></h3>' +
    '<div class="gccf-wrap"><table class="gccf-t"><thead><tr><th>Expense</th><th class="n">Amount</th><th>How often</th><th>When</th><th></th></tr></thead><tbody>' +
    (rec.length ? rec.map(function(r){ var when = r.freq === 'weekly' || r.freq === 'biweekly' ? (r.start ? 'from ' + esc(r.start) : '<span class="gccf-tag late">enter a start date</span>') : (r.day ? 'day ' + esc(r.day) + (r.start ? ' · from ' + esc(r.start) : '') : (r.start ? 'from ' + esc(r.start) : '<span class="gccf-tag late">enter the day</span>')); return '<tr><td>' + esc(r.label || '—') + (r.note ? '<div class="gccf-sm">' + esc(r.note) + '</div>' : '') + '</td><td class="n">' + (n2(r.amount) > 0 ? money(r.amount) : '<span class="gccf-tag late">enter value</span>') + '</td><td>' + esc(r.freq || 'monthly') + '</td><td>' + when + (r.until ? ' · until ' + esc(r.until) : '') + '</td><td class="n"><button type="button" class="gccf-btn s" data-cf="recedit" data-id="' + esc(r.id) + '">Edit</button> <button type="button" class="gccf-btn s" data-cf="recdel" data-id="' + esc(r.id) + '">Remove</button></td></tr>'; }).join('') : '<tr><td colspan="5" class="gccf-sm">No recurring expenses yet. Add rent, insurance, truck notes, loans, software…</td></tr>') + '</tbody></table></div>';
  if (U.open.rec) { var e = U.open.rec === true ? {} : (dataOf('recurring').filter(function(r){ return r.id === U.open.rec; })[0] || {});
    h += '<div class="gccf-ed" id="gccf-recform"><div class="gccf-grid2"><label class="gccf-f">Expense<input id="gccf-rl" value="' + esc(e.label || '') + '" placeholder="e.g. Office rent"></label><label class="gccf-f">Amount<input id="gccf-ra" type="number" step="0.01" inputmode="decimal" placeholder="enter value" value="' + esc(e.amount || '') + '"></label>' +
      '<label class="gccf-f">How often<select id="gccf-rf">' + ['monthly', 'weekly', 'biweekly', 'quarterly', 'yearly'].map(function(x){ return '<option' + ((e.freq || 'monthly') === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>' +
      '<label class="gccf-f">Day of the month<input id="gccf-rd" type="number" min="1" max="31" inputmode="numeric" placeholder="1–31" value="' + esc(e.day || '') + '"></label><label class="gccf-f">Start / first date<input id="gccf-rs" type="date" value="' + esc(e.start || '') + '"></label><label class="gccf-f">Until (optional)<input id="gccf-ru" type="date" value="' + esc(e.until || '') + '"></label>' +
      '<label class="gccf-f">Note<input id="gccf-rn" value="' + esc(e.note || '') + '"></label></div><div class="gccf-row" style="margin-top:8px"><button type="button" class="gccf-btn p" data-cf="recsave" data-id="' + esc(e.id || '') + '">Save</button><button type="button" class="gccf-btn" data-cf="reccancel">Cancel</button><span class="gccf-sm">Monthly: the day of the month. Weekly / every 2 weeks: the first date. Quarterly / yearly: the first date. Without them it stays undated.</span></div></div>'; }
  h += '</div>';
  /* manual items */
  var man = dataOf('manual');
  h += '<div class="gccf-card" id="gccf-man"><h3>✍ One-off items<span class="r"><button type="button" class="gccf-btn s" data-cf="manadd">+ Add item</button></span></h3>' +
    (man.length ? '<div class="gccf-sm" style="margin-bottom:6px">' + man.length + ' item' + (man.length === 1 ? '' : 's') + ' entered — they are in the list above (kind “Manual items”).</div>' : '<div class="gccf-sm">A payment you expect, a tax bill, an equipment purchase, a loan… anything the CRM does not know about.</div>');
  if (U.open.man) h += '<div class="gccf-ed" id="gccf-manform"><div class="gccf-grid2"><label class="gccf-f">In or out<select id="gccf-md"><option value="out">Money out</option><option value="in">Money in</option></select></label><label class="gccf-f">What<input id="gccf-ml" placeholder="e.g. Truck down payment"></label>' +
    '<label class="gccf-f">Amount<input id="gccf-ma" type="number" step="0.01" inputmode="decimal" placeholder="enter value"></label><label class="gccf-f">Date (leave empty if unknown)<input id="gccf-mdt" type="date"></label><label class="gccf-f">Note<input id="gccf-mn"></label></div>' +
    '<div class="gccf-row" style="margin-top:8px"><button type="button" class="gccf-btn p" data-cf="mansave">Add</button><button type="button" class="gccf-btn" data-cf="mancancel">Cancel</button></div></div>';
  h += '</div>';
  /* what-ifs */
  var wis = rowsOf('whatif');
  if (wis.length) h += '<div class="gccf-card" id="gccf-wis"><h3>🧪 What-ifs in this forecast</h3><div class="gccf-wrap"><table class="gccf-t"><tbody>' + wis.map(function(r){ var d = r.data || {}, it = f.items.filter(function(x){ return x.key === d.key; })[0];
    var what = d.kind === 'nolag' ? 'Customers pay on the due date (pay history ignored)' : (it ? esc(it.label) + ' · ' + esc(it.who) : '<span class="gccf-sm">(the item is no longer open)</span>') + ' — ' + (d.kind === 'skip' ? 'left out' : d.kind === 'delay' ? 'late by ' + esc(d.days) + ' days' : d.kind === 'move' ? 'moved to ' + esc(d.date) : d.kind === 'amount' ? 'amount ' + money(d.amount) : '');
    return '<tr><td>' + what + '<div class="gccf-sm">by ' + esc(r.updated_by || 'staff') + '</div></td><td class="n"><button type="button" class="gccf-btn s" data-cf="wioff" data-id="' + esc(r.id) + '">Remove</button></td></tr>'; }).join('') + '</tbody></table></div></div>';
  if (f.unknown.length) h += '<div class="gccf-card"><h3>Not counted — amount unknown</h3><div class="gccf-sm">' + f.unknown.map(function(u){ return esc(u.label) + (u.job ? ' · ' + esc(u.job) : '') + ' (' + esc(u.why) + ')'; }).join('<br>') + '</div></div>';
  h += '<div class="gccf-sm" style="margin:4px 2px 30px;line-height:1.55">How it is worked out: open invoices on their due date, moved by the customer’s own pay history when there are at least ' + C().LAG_MIN_SAMPLES + ' paid invoices to learn from; pay apps waiting / sent; retainage held; deposits on signed jobs with no deposit invoice; sub bills on their pay Friday; supplier bills on their pay date (else due date); payroll runs, and an estimate from each pay profile for the Fridays with no run yet (gross and employer taxes on their own lines); card payments on the card’s due day; recurring and one-off items above. Anything past due is counted this week. Anything with no date is in “Undated”. Nothing on this screen changes an invoice, a bill or QuickBooks.</div>';
  root.innerHTML = h;
  CSV_ROWS = [['Date', 'In/Out', 'Kind', 'What', 'Who', 'Job', 'How dated', 'Amount', 'Past due', 'Estimate', 'What-if']].concat(f.items.filter(function(it){ return !it.skipped && !it.beyond; }).map(function(it){ return [it.date || 'undated', it.dir, C().CAT[it.cat].label, it.label, it.who, it.job, it.basis, it.amount.toFixed(2), it.pastDue ? 'yes' : '', it.est ? 'yes' : '', it.whatif || '']; }));
  ST.last = f;
}
var CSV_ROWS = [];

/* ── clicks ────────────────────────────────────────────────────────────── */
function val(id){ var el = D.getElementById(id); return el ? el.value : ''; }
function onClick(ev){
  var el = ev.target.closest('[data-cf]'); if (!el || !ROOT || !ROOT.contains(el)) return;
  ev.stopPropagation();
  var a = el.getAttribute('data-cf'), U = ST.ui;
  if (a === 'week') { U.week = el.getAttribute('data-week') || ''; if (U.filter === 'undated') U.filter = 'all'; redraw(); if (U.week) { var L = D.getElementById('gccf-list'); if (L && L.scrollIntoView) L.scrollIntoView({ block: 'start', behavior: 'smooth' }); } return; }
  if (a === 'filter') { U.filter = el.getAttribute('data-v') || 'all'; if (U.filter === 'undated') U.week = ''; redraw(); if (U.filter === 'undated') { var L2 = D.getElementById('gccf-list'); if (L2 && L2.scrollIntoView) L2.scrollIntoView({ block: 'start', behavior: 'smooth' }); } return; }
  if (a === 'cat') { U.cat = el.getAttribute('data-v') || ''; redraw(); return; }
  if (a === 'openinv') { try { K().openInvoice && K().openInvoice(el.getAttribute('data-id')); } catch (e) {} return; }
  if (a === 'openjob') { try { K().openJob && K().openJob(el.getAttribute('data-id')); } catch (e) {} return; }
  if (a === 'reload') { load().then(redraw); return; }
  if (a === 'savestart') {
    var v = val('gccf-start'); if (s(v) === '' || !isFinite(parseFloat(v))) { toast('Enter the starting balance first.'); return; }
    setAnchor(parseFloat(v), val('gccf-asof') || today()); toast('✓ Starting balance saved'); redraw(); return;
  }
  if (a === 'savelow') {
    if (!realAdmin()) { toast('Only an owner sets the low-balance line.'); return; }
    var lv = val('gccf-low');
    save({ id: 'setting:low', kind: 'setting', data: { amount: s(lv) === '' ? null : parseFloat(lv) } }).then(function(r){ toast(r.ok ? '✓ Low-balance line saved' : '✓ Low-balance line set on this screen (Run docs/cashflow.sql to keep it)'); redraw(); }); return;
  }
  if (a === 'nolag') { var ex = rowsOf('whatif').filter(function(r){ return r.data && r.data.kind === 'nolag'; })[0]; (ex ? archive(ex.id) : save({ id: uid('wi_'), kind: 'whatif', data: { kind: 'nolag' } })).then(redraw); redraw(); return; }
  if (a === 'wi') { U.edit = el.getAttribute('data-key'); redraw(); setTimeout(function(){ var x = D.getElementById('gccf-wik'); if (x) x.focus(); }, 0); return; }
  if (a === 'wicancel') { U.edit = ''; redraw(); return; }
  if (a === 'wisave') {
    var key = el.getAttribute('data-key'), k = val('gccf-wik'), d = { key: key, kind: k };
    if (k === 'delay') { var dd = parseInt(val('gccf-wid'), 10); if (!dd) { toast('Enter how many days late.'); return; } d.days = dd; }
    if (k === 'move') { if (!val('gccf-widt')) { toast('Pick the new date.'); return; } d.date = val('gccf-widt'); }
    if (k === 'amount') { var am = val('gccf-wia'); if (s(am) === '' || !isFinite(parseFloat(am))) { toast('Enter the new amount.'); return; } d.amount = parseFloat(am); }
    U.edit = '';
    save({ id: uid('wi_'), kind: 'whatif', data: d }).then(function(r){ toast(r.ok ? '✓ What-if added to the forecast' : '✓ What-if added on this screen only'); redraw(); }); redraw(); return;
  }
  if (a === 'wioff') { archive(el.getAttribute('data-id')).then(redraw); redraw(); return; }
  if (a === 'recadd') { U.open.rec = true; redraw(); return; }
  if (a === 'recedit') { U.open.rec = el.getAttribute('data-id'); redraw(); return; }
  if (a === 'reccancel') { U.open.rec = false; redraw(); return; }
  if (a === 'recsave') {
    var id = el.getAttribute('data-id') || uid('rec_'), lab = s(val('gccf-rl')), amt = val('gccf-ra');
    if (!lab) { toast('Name the expense.'); return; }
    var day = parseInt(val('gccf-rd'), 10);
    var rd = { label: lab, amount: s(amt) === '' ? null : parseFloat(amt), freq: val('gccf-rf') || 'monthly', day: day >= 1 && day <= 31 ? day : null, start: val('gccf-rs') || '', until: val('gccf-ru') || '', note: s(val('gccf-rn')) };
    var prev = ST.rows[id]; if (prev && prev.data && prev.data.from) rd.from = prev.data.from;
    U.open.rec = false;
    save({ id: id, kind: 'recurring', data: rd }).then(function(r){ toast(r.ok ? '✓ Recurring expense saved' : '✓ Saved on this screen only (Run docs/cashflow.sql to keep it)'); redraw(); }); redraw(); return;
  }
  if (a === 'recdel') { archive(el.getAttribute('data-id')).then(function(){ toast('Removed (kept in the archive)'); redraw(); }); redraw(); return; }
  if (a === 'recoh') {
    var oh = []; try { oh = JSON.parse(localStorage.getItem('gc_overhead_manual') || '[]'); } catch (e) {}
    var have = {}; dataOf('recurring').forEach(function(r){ if (r.from) have[r.from] = 1; have[low(r.label)] = 1; });
    var add = arr(oh).filter(function(m){ return m && s(m.label) && !have['oh:' + low(m.label)] && !have[low(m.label)]; });
    if (!add.length) { toast(arr(oh).length ? 'Every Monthly overhead line is already here.' : 'The Monthly overhead list is empty.'); return; }
    Promise.all(add.map(function(m){ var a2 = n2(m.amt != null ? m.amt : m.amount); return save({ id: uid('rec_'), kind: 'recurring', data: { label: s(m.label), amount: a2 > 0 ? a2 : null, freq: 'monthly', day: null, start: '', until: '', note: 'from the Monthly overhead list' + (m.est ? ' (an estimate)' : '') + ' — enter the day it is paid', from: 'oh:' + low(m.label) } }); }))
      .then(function(){ toast('✓ ' + add.length + ' line' + (add.length === 1 ? '' : 's') + ' copied — enter the day each is paid (until then they are undated)'); redraw(); });
    return;
  }
  if (a === 'manadd') { U.open.man = true; redraw(); return; }
  if (a === 'mancancel') { U.open.man = false; redraw(); return; }
  if (a === 'mansave') {
    var ml = s(val('gccf-ml')), ma = val('gccf-ma');
    if (!ml) { toast('Say what the item is.'); return; }
    if (s(ma) === '' || !(parseFloat(ma) > 0)) { toast('Enter the amount.'); return; }
    U.open.man = false;
    save({ id: uid('man_'), kind: 'manual', data: { dir: val('gccf-md') === 'in' ? 'in' : 'out', label: ml, amount: parseFloat(ma), date: val('gccf-mdt') || '', note: s(val('gccf-mn')), by: me() } })
      .then(function(r){ toast(r.ok ? '✓ Item added' : '✓ Added on this screen only (Run docs/cashflow.sql to keep it)'); redraw(); }); redraw(); return;
  }
  if (a === 'delman') { archive(el.getAttribute('data-id')).then(function(){ toast('Removed (kept in the archive)'); redraw(); }); redraw(); return; }
}

/* ── mount (called by Accounting's render each time the 📈 tab is drawn) ── */
var ROOT = null;
function redraw(){ if (ROOT && D.contains(ROOT)) { var main = ROOT.closest('main') || D.scrollingElement, ms = main ? main.scrollTop : 0, sy = W.scrollY; draw(ROOT); if (main && main.scrollTop !== ms) main.scrollTop = ms; if (W.scrollY !== sy) W.scrollTo(0, sy); } }
function busy(){ if (!ROOT) return false; var a = D.activeElement; return !!(a && ROOT.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) || !!ST.ui.edit || !!ST.ui.open.rec || !!ST.ui.open.man; }
function mount(container){
  if (!container) return;
  if (!mayView() || !C()) { container.innerHTML = '<div class="gccf-ban info" style="margin:12px;font:14px Inter,Arial,sans-serif">The cash forecast is for the owners.</div>'; return; }
  css();
  var r = container.querySelector('#gccf-root');
  if (r && r === ROOT) { if (!busy()) redraw(); return; }
  container.innerHTML = '<div id="gccf-root"></div>';
  ROOT = container.querySelector('#gccf-root');
  ROOT.addEventListener('click', onClick);
  draw(ROOT);
  var X = {}; try { X = (K().extra && K().extra()) || {}; } catch (e) {}
  var waits = [];
  if (!X.loadedAt && K().loadExtras) waits.push(Promise.resolve(K().loadExtras()).catch(function(){}));
  if (!ST.loadedAt) waits.push(load());
  if (waits.length) Promise.all(waits).then(function(){ if (!busy()) redraw(); });
}

W._gcCashflow = { mount: mount, model: function(){ return C() ? model() : null; }, load: load, state: function(){ return { state: ST.state, rows: Object.keys(ST.rows).length, ui: ST.ui, mounted: !!(ROOT && D.contains(ROOT)) }; },
  csv: function(){ return CSV_ROWS; }, _st: ST };
try { console.log('[GC] patch CASHFLOW: 📈 Accounting → Cash Forecast (30/60/90 days) — _gcCashflow.model()'); } catch (e) {}
})(window, document);
