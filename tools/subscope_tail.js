/* ═══ patch SUBSCOPE (owner 12/9) ═════════════════════════════════════════════════════════════════════════════════════════
   "when I'm assigning jobs to subs for their portal have where I can click entire job, their trades, or single line items for their
   scopes by trades they will do"
   Where a sub goes on a job (👷 Subs & portal → ➕ Add a sub to this job · the sub's profile → ➕ Add to a job) and later on every sub
   card of the job (👷 Subs & portal) / every job of the sub's profile (📋 Scope): a scope picker with three choices —
     ◉ Entire job        the sub gets the whole job scope
     ◉ Their trades      every estimate line whose trade matches one of the sub's trades is ticked (the matched trades are named)
     ◉ Pick line items   the job's estimate lines grouped BY TRADE; the trade's box ticks the whole group
   Each line shows its words + qty / unit only — no price, cost or markup (staff never saw prices in the bid-item picker either).
   Saved on the sub's own row of the job (project.subs[]): row.scope = { v, mode, trades, lineIds, lines (words / qty / unit), estId, at,
   by }; a change moves the old one to row.scopeLog (+ replacedAt / replacedBy) — archived, never purged. Several subs may share a job
   with different scopes; a line ticked for two subs is a WARNING (never blocked).
   The sub portal (portal-access.js p-job → _lib/subscope.js) shows the sub only their own lines, grouped by trade, no GrayCo prices.
   Staff by ROLE (window._gcSubJobs.canStaff: admins / Owners, the office, PMs / APMs) — never a name. Nothing here e-mails or texts
   anyone (the existing "You've been added" note of an add is unchanged); no timers; no popups (no alert / confirm).
   Console: window._gcSubScope.state()
   ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(W, D){
'use strict';
if (!W || !D || W._gcSubScope) return;
var MARK = '__GC_PATCH_SUBSCOPE__';
W[MARK] = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(Boolean) : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function norm(v){ return low(v).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function nowIso(){ return new Date().toISOString(); }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
var MODES = ['job', 'trades', 'lines'];
var LABEL = { job: 'Entire job', trades: 'Their trades', lines: 'Pick line items' };
var LOG = [];
function log(what, o){ LOG.push(Object.assign({ at: nowIso(), what: what }, o || {})); if (LOG.length > 60) LOG.shift(); }

/* ── the CRM's own pieces ── */
function crm(){ return W._crm || {}; }
function SJ(){ return W._gcSubJobs || null; }
function HUB(){ return W._gcSubHub || null; }
function proj(pid){ var h = HUB(); if (h && h.proj) { try { var r = h.proj(pid); if (r) return r; } catch (e) {} } return arr(crm().projects).filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function subById(id){ var j = SJ(); if (j && j.subById) return j.subById(id); id = s(id); return arr(crm().subs).concat(arr(crm().vendors)).filter(function(r){ return s(r.id) === id; })[0] || null; }
function canStaff(){ var j = SJ(); try { return !!(j && j.canStaff && j.canStaff()); } catch (e) { return false; } }
function me(){ var h = HUB(); try { if (h && h.me) return h.me(); } catch (e) {} return 'GrayCo'; }
function toast(m, bad){ var h = HUB(); if (h && h.toast) return h.toast(m, bad); try { console.log('[GC SUBSCOPE]', m); } catch (e) {} }
function isRemoved(r){ return !!r && (/^removed/i.test(s(r.status)) || !!s(r.removedAt)); }
function isLive(r){ return !!r && !isRemoved(r) && !/reject|declin/i.test(s(r.status)) && r.deleted !== true; }
function rowIs(r, sb){ var j = SJ(); if (j && j.rowIs) return j.rowIs(r, sb); var rid = s(r && (r.subId || r.vendorId)); return !!rid && rid === s(sb && sb.id); }
function liveRowOf(p, sb){ return arr(p && p.subs).filter(function(r){ return rowIs(r, sb) && isLive(r); })[0] || null; }

/* ── the job's estimate lines (the same estimates the 📢 Bid items picker reads) ── */
function estimatesOf(pid){
  var seen = {}, all = [];
  try { if (typeof estimates !== 'undefined' && Array.isArray(estimates)) all = all.concat(estimates); } catch (e) {}   // eslint-disable-line no-undef
  all = all.concat(arr(W._gcEstimatesState), arr(crm().estimates));
  return all.filter(function(e){ if (!e || s(e.pid) !== s(pid) || e.deleted || !arr(e.lines).length || seen[e.id]) return false; seen[e.id] = 1; return true; })
    .sort(function(a, b){ return s(b.savedAt || b.updatedAt).localeCompare(s(a.savedAt || a.updatedAt)); });
}
function tradeOf(l){ return s(l && l.bidItem && l.bidItem.trade) || s(l && l.cat) || s(l && l.trade) || 'General'; }
function hash(t){ var h = 0; t = s(t); for (var i = 0; i < t.length; i++) h = ((h << 5) - h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function lineKey(l, i){ return s(l && l.id) || ('i' + i + '-' + hash(s(l && l.desc) + '|' + tradeOf(l))); }
/* words / qty / unit ONLY — never cost, price, markup, margin or a supplier */
function linesOf(e){
  return arr(e && e.lines).map(function(l, i){
    if (!l || typeof l !== 'object' || l.deleted || !s(l.desc)) return null;
    return { id: lineKey(l, i), trade: tradeOf(l), desc: s(l.desc).slice(0, 400), qty: l.qty === '' || l.qty == null ? '' : num(l.qty), unit: s(l.unit).slice(0, 20) };
  }).filter(Boolean);
}
function byTrade(lines){ var g = {}, order = []; lines.forEach(function(l){ if (!g[l.trade]) { g[l.trade] = []; order.push(l.trade); } g[l.trade].push(l); }); order.sort(function(a, b){ return a === 'General' ? 1 : b === 'General' ? -1 : a.localeCompare(b); }); return order.map(function(t){ return { trade: t, lines: g[t] }; }); }
function qtyText(l){ var q = l.qty === '' || l.qty == null ? '' : String(Math.round(num(l.qty) * 100) / 100); return [q, s(l.unit)].filter(Boolean).join(' '); }

/* ── the sub's trades and the match ── */
function splitT(v){ var T = W._gcTrades; if (T && T.split) { try { return T.split(v); } catch (e) {} } var out = []; (Array.isArray(v) ? v : [v]).forEach(function(x){ if (typeof x === 'string') x.split(/\s*[,;\n|\/]\s*/).forEach(function(y){ y = s(y); if (y) out.push(y); }); }); return out; }
function subTrades(sb, rowTrade){
  var out = [], seen = {};
  splitT(sb && sb.trade).concat(arr(sb && sb.trades).map(s), splitT(rowTrade)).forEach(function(t){ var k = norm(t); if (!k || k === 'sub' || seen[k]) return; seen[k] = 1; out.push(t); });
  return out;
}
function tradeHit(lineTrade, subT){
  var a = norm(lineTrade); if (!a || a === 'general' || a === 'misc' || a === 'other') return '';
  for (var i = 0; i < subT.length; i++) {
    var b = norm(subT[i]); if (!b) continue;
    if (a === b) return subT[i];
    if (a.length >= 4 && b.length >= 4 && (b.indexOf(a) > -1 || a.indexOf(b) > -1)) return subT[i];
    try { if (W._gcTrades && W._gcTrades.same && W._gcTrades.same([lineTrade], [subT[i]])) return subT[i]; } catch (e) {}
  }
  return '';
}

/* patch GIVESCOPE: the budget is for the money roles and the job's own PM — an APM or a superintendent never sees it (by role) */
function canBudget(pid){
  try { if (typeof W._gcCanSeeMoney === 'function' && W._gcCanSeeMoney()) return true; } catch (e) {}
  var em = ''; try { em = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}
  var u = arr(crm().users).filter(function(x){ return em && low(x.email) === em; })[0], role = low(u && u.role);
  if (!u || /assistant|(^|[^a-z])apm([^a-z]|$)|super/.test(role) || !(/project\s*manager/.test(role) || /(^|[^a-z])pm([^a-z]|$)/.test(role))) return false;
  try { return arr(W._gcMyProjects()).some(function(p){ return s(p.id) === s(pid); }); } catch (e) {}
  var p = proj(pid) || {}; return [p.pm, p.pmEmail].some(function(v){ v = low(v); return !!v && (v === em || v === low(u.name)); });
}
function r2(n){ return Math.round(num(n) * 100) / 100; }
function usd(n){ return '$' + r2(n).toLocaleString('en-US', { minimumFractionDigits: r2(n) % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
/* a line's number: what was typed for it, else our cost on the estimate (never the sell price); none = empty, never made up */
function costs(e){
  var by = {}; arr(e && e.lines).forEach(function(l, i){ if (!l || typeof l !== 'object') return; var q = num(l.qty) || 1, uc = l.uc != null && s(l.uc) !== '' ? num(l.uc) : l.unitCost != null && s(l.unitCost) !== '' ? num(l.unitCost) : num(l.cost);
    by[lineKey(l, i)] = r2(num(l.totalCost) || num(l.extCost) || uc * q || 0); });
  return by;
}
function lineAmt(S, by, id){ return S.lp && S.lp[id] != null ? r2(S.lp[id]) : r2(by[id]); }
function sums(S, C, P){ var by = costs(C.e), o = { by: by, sum: 0, none: 0, cost: 0 }; P.forEach(function(l){ var a = lineAmt(S, by, l.id); if (a > 0) o.sum += a; else o.none++; o.cost += num(by[l.id]); }); o.sum = r2(o.sum); o.cost = r2(o.cost); return o; }
function later(host){ Promise.resolve().then(function(){ W.requestAnimationFrame(function(){ if (host.isConnected && !host.contains(D.activeElement)) paint(host); }); }); }   /* a number typed: the words follow once the person leaves the boxes */
function pricing(S){ return S.price === 'budget' && canBudget(S.pid); }
function priceHtml(S, C, P){
  if (!canBudget(S.pid)) return '';
  var nm = 'gcss-price-' + S.uid, k = sums(S, C, P); if (S.price === 'budget' && !S.amtT) S.amt = k.sum ? String(k.sum) : '';
  var box = function(v, a, b){ return '<label class="gcss-mode' + ((S.price || '') === v ? ' on' : '') + '"><input type="radio" name="' + nm + '" value="' + v + '" data-gcss-price="' + v + '"' + ((S.price || '') === v ? ' checked' : '') + '><span style="min-width:0"><b>' + a + '</b><span>' + b + '</span></span></label>'; };
  return '<div class="gcss-h" style="margin-top:10px">Price</div><div class="gcss-modes" role="radiogroup" aria-label="Price">' + box('', 'No price', 'They give us their price') + box('budget', 'With a budget', 'You set the price') + '</div>'
    + (S.price === 'budget' ? '<div class="gcss-bud"><label for="gcss-amt-' + S.uid + '"><b>' + (S.mode === 'job' || !P.length ? 'Budget' : 'Total') + ' $</b></label> <input id="gcss-amt-' + S.uid + '" data-gcss-amt inputmode="decimal" autocomplete="off" value="' + esc(S.amt) + '" placeholder="0">'
      + '<div class="gcss-m" data-gcss-cost="' + k.cost + '">' + (S.amtT && S.mode !== 'job' && P.length ? 'One total for all of it. Type a price on a line to go back to line prices.' : k.cost ? 'Starts at our cost on the estimate' + (k.none ? ' · ' + k.none + ' line' + (k.none === 1 ? ' has' : 's have') + ' no price yet' : '') + '.' : 'No cost on the estimate for this — type it.') + '</div>'
      + '<label class="gcss-l" style="margin-left:0"><input type="checkbox" data-gcss-show' + (S.show ? ' checked' : '') + '><span class="gcss-d">Let the sub see this pricing</span></label></div>' : '');
}

/* ── who else has these lines (warn, never block) ── */
function others(pid, subId){
  var p = proj(pid), me0 = subById(subId) || { id: subId }, out = [];
  arr(p && p.subs).forEach(function(r){
    if (!isLive(r) || rowIs(r, me0) || !r.scope || MODES.indexOf(r.scope.mode) < 0) return;
    var sb = r.subId ? subById(r.subId) : null;
    out.push({ name: s(r.name) || s(sb && sb.name) || 'another sub', mode: r.scope.mode, estId: s(r.scope.estId), ids: arr(r.scope.lineIds).map(s) });
  });
  return out;
}
function whoElse(O, estId, id){ return O.filter(function(o){ return o.mode === 'job' || (o.estId === s(estId) && o.ids.indexOf(id) > -1); }).map(function(o){ return o.name; }); }

/* ── the picker (state on the host element) ── */
function css(){
  if (D.getElementById('gcss-css')) return;
  var st = D.createElement('style'); st.id = 'gcss-css';
  st.textContent = '.gcss{border:1px solid #d6dde6;border-left:3px solid #0f766e;border-radius:8px;padding:10px 12px;margin:8px 0;background:#fff;color:#1f2937;font:13px Inter,-apple-system,sans-serif;box-sizing:border-box;max-width:100%}'
    + '.gcss *{box-sizing:border-box}.gcss-h{font-weight:800;font-size:13px;margin:0 0 6px}.gcss-m{color:#64748b;font-size:11px}'
    + '.gcss-modes{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}.gcss-mode{flex:1 1 140px;display:flex;gap:6px;align-items:flex-start;border:1px solid #cbd5e1;border-radius:8px;padding:7px 8px;cursor:pointer;background:#fff;min-width:0}'
    + '.gcss-mode.on{border-color:#0f766e;background:#ecfdf5}.gcss-mode.off{opacity:.55;cursor:not-allowed}.gcss-mode b{display:block;font-size:12px}.gcss-mode span{display:block;color:#64748b;font-size:11px;overflow-wrap:anywhere}'
    + '.gcss-g{border-top:1px solid #eef1f5;padding:6px 0}.gcss-gh{display:flex;gap:6px;align-items:center;font-weight:700;cursor:pointer}.gcss-gh .gcss-m{font-weight:400}'
    + '.gcss-l{display:flex;gap:6px;align-items:flex-start;margin:3px 0 3px 20px;cursor:pointer;font-size:12px;overflow-wrap:anywhere}.gcss-l .gcss-d{flex:1;min-width:0}.gcss-q{color:#475569;white-space:nowrap;font-size:11px}'
    + '.gcss-also{display:block;color:#8a5a00;font-size:11px}.gcss-warn{background:#FFF8E6;border:1px solid #F0D58A;border-radius:7px;padding:6px 8px;color:#5B3B00;font-size:12px;margin:6px 0}'
    + '.gcss-ok{background:#ecfdf5;border:1px solid #a7f3d0;border-radius:7px;padding:6px 8px;color:#065f46;font-size:12px;margin:6px 0}.gcss-sel{width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:7px;font:13px inherit;margin:2px 0 6px}'
    + '.gcss-btn{background:#fff;color:#0f766e;border:1px solid #0f766e;border-radius:7px;padding:6px 11px;font:700 12px Inter,-apple-system,sans-serif;cursor:pointer}.gcss-btn.g{background:#0f766e;color:#fff}.gcss-btn[disabled]{opacity:.5;cursor:not-allowed}'
    + '.gcss-card{font-size:12px;margin:6px 0;padding:6px 8px;border:1px dashed #cbd5e1;border-radius:7px;background:#fbfcfd;color:#1f2937;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.gcss-card .gcss-t{flex:1;min-width:0;overflow-wrap:anywhere}'
    + '.gcss-bud{border-top:1px solid #eef1f5;padding-top:8px;margin-bottom:6px}.gcss input.gcss-lp{width:86px;min-height:36px;padding:4px 8px;border:1px solid #cbd5e1;border-radius:7px;font:600 14px Inter,-apple-system,sans-serif;text-align:right}.gcss-bud input[data-gcss-amt]{width:140px;max-width:60%;min-height:40px;padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;font:700 15px Inter,-apple-system,sans-serif}'
    + '.gcss-hist{margin-top:8px}.gcss-hist summary{cursor:pointer;color:#475569;font-size:11px}.gcss-hist div{font-size:11px;color:#64748b;margin:2px 0}'
    + '#gcss-sheet .gcsub-head{background:#0f766e!important}#gcss-sheet .gcsub-body{background:#F6F3EC}';
  D.head.appendChild(st);
}
var UID = 0;
function mount(host, pid, subId, opt){
  if (!host) return null;
  opt = opt || {};
  if (!canStaff()) { host.innerHTML = ''; host.__gcss = null; return null; }
  css();
  var p = proj(pid), sb = subById(typeof subId === 'function' ? subId() : subId);
  var prev = host.__gcss;
  var cur = opt.scope || (p && sb ? (liveRowOf(p, sb) || {}).scope : null) || null;
  var S = { pid: s(pid), subFn: typeof subId === 'function' ? subId : function(){ return subId; }, tradeFn: opt.trade || function(){ return ''; }, mode: '', est: '', sel: {}, touched: false, uid: ++UID, cur: cur };
  if (prev && prev.pid === S.pid && !opt.reset) { S.mode = prev.mode; S.est = prev.est; S.sel = prev.sel; S.touched = prev.touched; S.uid = prev.uid; S.price = prev.price; S.amt = prev.amt; S.amtT = prev.amtT; S.show = prev.show; S.lp = prev.lp; }
  else if (cur && MODES.indexOf(cur.mode) > -1) { S.mode = cur.mode; S.est = s(cur.estId); arr(cur.lineIds).forEach(function(id){ S.sel[s(id)] = true; }); S.touched = true; if (num(cur.budget) > 0) { S.price = 'budget'; S.amt = String(num(cur.budget)); S.show = cur.budgetShow === true; S.lp = {}; var some = false; arr(cur.lines).forEach(function(l){ S.lp[s(l.id)] = num(l.budget) > 0 ? num(l.budget) : 0; if (num(l.budget) > 0) some = true; }); S.amtT = !some; if (!some) S.lp = {}; } }
  host.__gcss = S; host.setAttribute('data-gcss-picker', S.pid);
  if (!host.__gcssWired) { host.__gcssWired = true; host.addEventListener('change', onChange); host.addEventListener('input', function(e){ var t = e.target; var S = host.__gcss; if (!S || !t || !t.hasAttribute) return; if (t.hasAttribute('data-gcss-amt')) { S.amt = t.value; S.amtT = true; } else if (t.hasAttribute('data-gcss-lp')) { (S.lp = S.lp || {})[t.getAttribute('data-gcss-lp')] = t.value; S.amtT = false; var C = ctx(S), k = sums(S, C, picked(S, C)), b = host.querySelector('[data-gcss-amt]'); S.amt = k.sum ? String(k.sum) : ''; if (b) b.value = S.amt; } }); host.addEventListener('click', function(e){ e.stopPropagation(); }, false); }
  paint(host);
  return S;
}
function ctx(S){
  var p = proj(S.pid), sb = subById(S.subFn()), E = estimatesOf(S.pid), e = E.filter(function(x){ return s(x.id) === S.est; })[0] || E[0] || null;
  var L = linesOf(e), rowT = s(S.tradeFn()) || s(((p && sb && liveRowOf(p, sb)) || {}).trade), T = subTrades(sb, rowT);
  var match = {}, hitT = {}; L.forEach(function(l){ var h = tradeHit(l.trade, T); if (h) { match[l.id] = true; hitT[l.trade] = h; } });
  return { p: p, sb: sb, E: E, e: e, L: L, T: T, match: match, hitT: hitT, O: sb ? others(S.pid, sb.id) : [] };
}
function defaultMode(C){ if (!C.L.length) return 'job'; return Object.keys(C.match).length ? 'trades' : 'job'; }
function picked(S, C){
  var mode = S.mode || defaultMode(C);
  if (mode === 'job') return C.L.slice();
  if (mode === 'trades' && !S.touched) return C.L.filter(function(l){ return C.match[l.id]; });
  return C.L.filter(function(l){ return S.sel[l.id]; });
}
function paint(host){
  var S = host.__gcss; if (!S) return;
  var C = ctx(S);
  if (!C.sb) { host.innerHTML = '<div class="gcss" data-gcss-empty="nosub"><div class="gcss-m">Pick a sub to choose their scope.</div></div>'; return; }
  if (!S.mode) S.mode = defaultMode(C);
  if (!C.L.length && S.mode !== 'job') S.mode = 'job';
  if (S.mode === 'trades' && !S.touched) { S.sel = {}; C.L.forEach(function(l){ if (C.match[l.id]) S.sel[l.id] = true; }); }
  var P = picked(S, C), nm = 'gcss-mode-' + S.uid, mt = Object.keys(C.hitT);
  var h = '<div class="gcss" data-gcss-mode="' + S.mode + '"><div class="gcss-h">📋 ' + esc(C.sb.name || 'Their') + '\'s scope on this job <span class="gcss-m">(shows in their portal)</span></div>';
  var tl = C.T.length ? 'their trades: ' + C.T.join(', ') : 'no trade on their profile';
  var modes = [['job', 'Entire job', C.L.length ? 'All ' + C.L.length + ' line' + (C.L.length === 1 ? '' : 's') + ' — the whole job' : 'The whole job scope'],
    ['trades', 'Their trades', !C.L.length ? 'No estimate lines yet' : mt.length ? 'Matched: ' + mt.join(', ') : 'No line matches ' + tl],
    ['lines', 'Pick line items', C.L.length ? 'Tick lines, grouped by trade' : 'No estimate lines yet']];
  h += '<div class="gcss-modes" role="radiogroup" aria-label="Scope">' + modes.map(function(m){ var off = m[0] !== 'job' && !C.L.length;
    return '<label class="gcss-mode' + (S.mode === m[0] ? ' on' : '') + (off ? ' off' : '') + '" data-gcss-modebox="' + m[0] + '"><input type="radio" name="' + nm + '" value="' + m[0] + '" data-gcss-mode-in="' + m[0] + '"' + (S.mode === m[0] ? ' checked' : '') + (off ? ' disabled' : '') + '><span style="min-width:0"><b>' + esc(m[1]) + '</b><span>' + esc(m[2]) + '</span></span></label>'; }).join('') + '</div>';
  if (C.E.length > 1) h += '<label class="gcss-m">From the estimate<select class="gcss-sel" data-gcss-est>' + C.E.map(function(x){ return '<option value="' + esc(x.id) + '"' + (C.e && x.id === C.e.id ? ' selected' : '') + '>' + esc(x.name || x.num || 'Estimate') + '</option>'; }).join('') + '</select></label>';
  else if (C.e) h += '<div class="gcss-m">From the estimate “' + esc(C.e.name || C.e.num || 'Estimate') + '”.</div>';
  else h += '<div class="gcss-m" data-gcss-noest="1">No estimate with line items on this job yet — Entire job is the only choice for now.</div>';
  if (S.mode === 'trades') h += '<div class="' + (mt.length ? 'gcss-ok' : 'gcss-warn') + '" data-gcss-matched="' + esc(mt.join('|')) + '">' + (mt.length ? 'Matched trades: <b>' + mt.map(function(t){ return esc(t) + (norm(C.hitT[t]) !== norm(t) ? ' <span class="gcss-m">(their “' + esc(C.hitT[t]) + '”)</span>' : ''); }).join(', ') + '</b> · ' + esc(tl) : 'No estimate line matches ' + esc(tl) + ' — use Pick line items or Entire job.') + '</div>';
  var G = byTrade(C.L), estId = C.e ? s(C.e.id) : '', LC = pricing(S) ? costs(C.e) : {};
  if (S.mode === 'job') {
    h += '<div class="gcss-m">' + (C.L.length ? G.map(function(g){ return esc(g.trade) + ' (' + g.lines.length + ')'; }).join(' · ') : '') + '</div>';
  } else if (C.L.length) {
    h += G.map(function(g){
      var on = g.lines.filter(function(l){ return S.sel[l.id]; }).length;
      return '<div class="gcss-g" data-gcss-group="' + esc(g.trade) + '"><label class="gcss-gh"><input type="checkbox" data-gcss-trade="' + esc(g.trade) + '"' + (on && on === g.lines.length ? ' checked' : '') + (on && on < g.lines.length ? ' data-gcss-part="1"' : '') + '> <span>' + esc(g.trade) + '</span> <span class="gcss-m">' + on + ' of ' + g.lines.length + (C.hitT[g.trade] ? ' · their trade' : '') + '</span></label>'
        + g.lines.map(function(l){ var also = whoElse(C.O, estId, l.id); return '<label class="gcss-l"><input type="checkbox" data-gcss-line="' + esc(l.id) + '"' + (S.sel[l.id] ? ' checked' : '') + '><span class="gcss-d">' + esc(l.desc) + (also.length ? '<span class="gcss-also" data-gcss-also="' + esc(l.id) + '">⚠ also: ' + esc(also.join(', ')) + '</span>' : '') + '</span><span class="gcss-q">' + esc(qtyText(l)) + '</span>' + (pricing(S) && S.sel[l.id] ? '<span class="gcss-q">$ <input class="gcss-lp" data-gcss-lp="' + esc(l.id) + '" inputmode="decimal" autocomplete="off" aria-label="Price for ' + esc(l.desc.slice(0, 60)) + '" value="' + (S.amtT ? '' : esc(lineAmt(S, LC, l.id) || '')) + '"></span>' : '') + '</label>'; }).join('') + '</div>';
    }).join('');
  }
  var dup = {}; P.forEach(function(l){ whoElse(C.O, estId, l.id).forEach(function(n){ dup[n] = (dup[n] || 0) + 1; }); });
  if (S.mode === 'job' && C.O.length) C.O.forEach(function(o){ dup[o.name] = dup[o.name] || (o.mode === 'job' ? C.L.length || 1 : o.ids.length); });
  var dn = Object.keys(dup);
  if (dn.length) h += '<div class="gcss-warn" data-gcss-overlap="' + dn.length + '">⚠ ' + dn.map(function(n){ return esc(n) + ' also has ' + (dup[n] === 1 ? '1 of these lines' : dup[n] + ' of these lines'); }).join(' · ') + '. You can still save — both subs will see those lines.</div>';
  h += '<div class="gcss-m" data-gcss-sum="' + P.length + '">' + (S.mode === 'job' ? 'Their portal shows: Entire job' + (P.length ? ' (' + P.length + ' lines by trade)' : '') : P.length ? 'Their portal shows ' + P.length + ' line' + (P.length === 1 ? '' : 's') + ' in ' + byTrade(P).length + ' trade' + (byTrade(P).length === 1 ? '' : 's') + '.' : 'Nothing ticked yet.') + '</div>';
  h += priceHtml(S, C, P);   /* patch GIVESCOPE */
  h += '</div>';
  if (host.__h !== h) { host.innerHTML = h; host.__h = h; }
  Array.prototype.forEach.call(host.querySelectorAll('[data-gcss-part]'), function(x){ x.indeterminate = true; });
  if (host.__onPaint) try { host.__onPaint(valueOf(host)); } catch (e) {}
}
function onChange(e){
  var host = e.currentTarget, S = host.__gcss, t = e.target; if (!S || !t || !t.getAttribute) return;
  e.stopPropagation();
  var C = ctx(S);
  if (t.hasAttribute('data-gcss-mode-in')) { var m = t.value; if (MODES.indexOf(m) < 0) return; if (m === 'trades') S.touched = false; if (m === 'lines' && S.mode === 'job') { S.sel = {}; C.L.forEach(function(l){ if (C.match[l.id]) S.sel[l.id] = true; }); } if (m === 'lines') S.touched = true; S.mode = m; return paint(host); }
  if (t.hasAttribute('data-gcss-price')) { S.price = t.value === 'budget' ? 'budget' : ''; if (!S.price) { S.amtT = false; S.show = false; S.lp = {}; } return paint(host); }   /* patch GIVESCOPE */
  if (t.hasAttribute('data-gcss-amt')) { S.amt = t.value; S.amtT = true; return later(host); }
  if (t.hasAttribute('data-gcss-lp')) return later(host);
  if (t.hasAttribute('data-gcss-show')) { S.show = !!t.checked; return paint(host); }
  if (t.hasAttribute('data-gcss-est')) { S.est = s(t.value); S.sel = {}; S.touched = S.mode === 'lines'; return paint(host); }
  var tr = t.getAttribute('data-gcss-trade');
  if (tr != null) { C.L.forEach(function(l){ if (l.trade === tr) S.sel[l.id] = !!t.checked; }); S.touched = true; if (S.mode === 'trades') S.mode = 'lines'; return paint(host); }
  var id = t.getAttribute('data-gcss-line');
  if (id != null) { S.sel[id] = !!t.checked; S.touched = true; if (S.mode === 'trades') S.mode = 'lines'; return paint(host); }
}
/* what the picker would save (null: nothing to save — no sub, or no line ticked) */
function valueOf(host){ return valueOfState(host && host.__gcss); }
function valueOfState(S){
  if (!S) return null;
  var C = ctx(S); if (!C.sb) return null;
  var mode = S.mode || defaultMode(C), P = picked(S, C);
  if (mode !== 'job' && !P.length) return null;
  var trades = []; (mode === 'trades' ? Object.keys(C.hitT) : []).concat(P.map(function(l){ return l.trade; })).forEach(function(t){ if (trades.indexOf(t) < 0) trades.push(t); });
  var bud = {}, lb = {}, cur = S.cur, ids = P.map(function(l){ return l.id; }).sort().join('|');   /* patch GIVESCOPE */
  if (canBudget(S.pid)) { var K = S.price === 'budget' ? sums(S, C, P) : null, amt = K ? (S.amtT ? r2(S.amt) : K.sum) : 0; if (amt > 0) { bud = { budget: amt, budgetShow: S.show === true }; if (!S.amtT) P.forEach(function(l){ var a = lineAmt(S, K.by, l.id); if (a > 0) lb[l.id] = a; }); } }
  else if (cur && num(cur.budget) > 0) bud = { budget: num(cur.budget), budgetShow: cur.budgetShow === true && cur.mode === mode && arr(cur.lineIds).map(s).sort().join('|') === ids }, arr(cur.lines).forEach(function(l){ if (num(l.budget) > 0) lb[s(l.id)] = num(l.budget); });   /* a role that can't see it changed the lines: kept for us, no longer shown to the sub */
  return Object.assign({ v: 1, mode: mode, trades: trades, lineIds: P.map(function(l){ return l.id; }), lines: P.map(function(l){ return Object.assign({ id: l.id, trade: l.trade, desc: l.desc, qty: l.qty, unit: l.unit }, lb[l.id] ? { budget: lb[l.id] } : {}); }),
    estId: C.e ? s(C.e.id) : '', estName: C.e ? s(C.e.name || C.e.num) : '', subTrades: mode === 'trades' ? C.T.slice() : [] }, bud);
}
function sameScope(a, b){ if (!a || !b) return false; if (num(a.budget) !== num(b.budget) || (a.budgetShow === true) !== (b.budgetShow === true)) return false; return a.mode === b.mode && s(a.estId) === s(b.estId) && JSON.stringify(arr(a.lineIds).map(s).sort()) === JSON.stringify(arr(b.lineIds).map(s).sort()) && JSON.stringify(arr(a.lines)) === JSON.stringify(arr(b.lines)); }
/* on a copy of the job (changed in place): the sub's live row gets the scope; the one it replaces is archived in row.scopeLog */
function apply(q, sb, scope, by){
  if (!q || !sb || !scope || MODES.indexOf(scope.mode) < 0) return 'none';
  q.subs = arr(q.subs).slice();
  var i = q.subs.findIndex(function(r){ return rowIs(r, sb) && isLive(r); }); if (i < 0) return 'none';
  var r = Object.assign({}, q.subs[i]);
  if (sameScope(r.scope, scope)) return 'same';
  if (r.scope && typeof r.scope === 'object') r.scopeLog = arr(r.scopeLog).concat([Object.assign({}, r.scope, { replacedAt: nowIso(), replacedBy: s(by) || me() })]);
  r.scope = Object.assign({}, scope, { at: nowIso(), by: s(by) || me() });
  q.subs[i] = r;
  return 'set';
}
function save(pid, fn){
  var h = HUB(); if (!h || !h.saveProjects) { toast('Not ready yet — try again in a moment.', true); return Promise.resolve(false); }
  var o = {}; o[pid] = fn; return h.saveProjects(o, { person: true }).then(function(){ return true; });
}
function setScope(pid, subId, scope){
  if (!canStaff()) { toast('Only an admin, the office or a PM sets a sub\'s scope.', true); return Promise.resolve(null); }
  var sb = subById(subId); if (!sb || !scope) return Promise.resolve(null);
  var res = 'none';
  return save(pid, function(q){ res = apply(q, sb, scope, me()); }).then(function(ok){ log('set', { pid: pid, subId: subId, mode: scope.mode, n: arr(scope.lineIds).length, res: ok ? res : 'fail' }); repaintHosts(pid); return ok ? res : null; });
}

/* ── short text for cards ── */
function summary(sc){
  if (!sc || MODES.indexOf(sc.mode) < 0) return '';
  var n = arr(sc.lines).length, T = arr(sc.trades);
  if (sc.mode === 'job') return 'Entire job';
  return (sc.mode === 'trades' ? 'Their trades' : 'Line items') + ': ' + n + ' line' + (n === 1 ? '' : 's') + (T.length ? ' · ' + T.slice(0, 4).join(', ') + (T.length > 4 ? ' +' + (T.length - 4) : '') : '');
}
function overlapCount(pid, row, sb){
  var sc = row && row.scope; if (!sc || !sb) return [];
  var O = others(pid, sb.id), out = [];
  O.forEach(function(o){ var n = sc.mode === 'job' || o.mode === 'job' ? 1 : arr(sc.lineIds).filter(function(id){ return o.estId === s(sc.estId) && o.ids.indexOf(s(id)) > -1; }).length; if (n) out.push(o.name); });
  return out;
}
/* 👷 Subs & portal: one line on each tied sub's card */
function cardHtml(pid, row, sb){
  if (!row || !sb) return '';
  css();
  var sc = row.scope, ov = overlapCount(pid, row, sb), staff = canStaff();
  return '<div class="gcss-card" data-gcss-card="' + esc(s(sb.id)) + '"><span class="gcss-t">📋 Portal scope: <b>' + (sc ? esc(summary(sc)) : 'not picked yet') + '</b>' + (sc && num(sc.budget) > 0 && canBudget(pid) ? ' · Budget <b>' + usd(sc.budget) + '</b> <span class="gcss-m">(' + (sc.budgetShow === true ? 'they see it' : 'only we see it') + ')</span>' : '') + (sc ? '' : ' <span class="gcss-m">(their portal shows only the scope papers you send)</span>')
    + (ov.length ? ' <span class="gcss-also">⚠ shares lines with ' + esc(ov.join(', ')) + '</span>' : '') + '</span>'
    + (staff ? '<button type="button" class="gcss-btn" data-gcss="edit" data-pid="' + esc(pid) + '" data-sub="' + esc(s(sb.id)) + '">' + (sc ? '✎ Change scope' : '📋 Pick scope') + '</button>' : '') + '</div>' + promptHtml(pid, s(sb.id));
}
/* the sub's profile → 🏗 Jobs: a 📋 Scope button per job */
function profileBtn(pid, subId){
  if (!canStaff()) return '';
  var p = proj(pid), sb = subById(subId), r = p && sb ? liveRowOf(p, sb) : null, sc = r && r.scope;
  return '<button type="button" class="gcsj-btn" data-gcss="edit" data-pid="' + esc(pid) + '" data-sub="' + esc(subId) + '" title="' + esc(sc ? summary(sc) : 'No portal scope picked yet') + '">📋 ' + (sc ? esc(sc.mode === 'job' ? 'Entire job' : arr(sc.lines).length + ' lines') : 'Scope') + '</button>';
}

/* ── the edit sheet (later changes) ── */
function sheetEl(title, back){
  var old = D.getElementById('gcss-sheet'); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = 'gcss-sheet'; ov.className = '_gcSheetOv gcsub-sheet'; ov.setAttribute('data-gc-keep', '');
  ov.style.cssText = 'position:fixed;inset:0;z-index:100030;background:#F6F3EC;display:flex;flex-direction:column;font-family:Inter,-apple-system,sans-serif;color:#1f2937';
  ov.innerHTML = '<div class="gcsub-head" style="display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top,0px)) 12px 10px;background:#0f766e;color:#fff"><button type="button" class="gcsub-back" data-x="back" style="background:none;border:none;color:#fff;font:700 14px inherit;cursor:pointer">‹ Back</button><b class="gcsub-title" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(title) + '</b><button type="button" class="gcsub-x" data-x="close" aria-label="Close" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer">✕</button></div><div class="gcsub-body" style="flex:1 1 auto;overflow-y:auto;padding:12px 14px calc(120px + env(safe-area-inset-bottom,0px));max-width:980px;width:100%;margin:0 auto;box-sizing:border-box"></div>';
  D.body.appendChild(ov);
  function close(){ ov.remove(); if (back) try { back(); } catch (e) {} }
  ov.querySelector('[data-x=back]').onclick = close; ov.querySelector('[data-x=close]').onclick = function(){ ov.remove(); };
  return { el: ov, body: ov.querySelector('.gcsub-body'), close: close };
}
function open(pid, subId, back){
  if (!canStaff()) { toast('Only an admin, the office or a PM sets a sub\'s scope.', true); return null; }
  var p = proj(pid), sb = subById(subId);
  if (!p || !sb) { toast('That job or sub is not loaded yet.', true); return null; }
  var row = liveRowOf(p, sb);
  if (!row) { toast(sb.name + ' is not on this job — add them first.', true); return null; }
  css();
  var sh = sheetEl('📋 Scope — ' + (sb.name || 'Sub') + ' · ' + (p.name || 'Job'), back);
  sh.el.setAttribute('data-pid', pid); sh.el.setAttribute('data-sub', s(sb.id));
  var hist = arr(row.scopeLog).slice().reverse();
  sh.body.innerHTML = '<div id="gcss-edit-host"></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px"><button type="button" class="gcss-btn g" id="gcss-save">Save scope</button><button type="button" class="gcss-btn" id="gcss-cancel">Cancel</button><span class="gcss-m" id="gcss-msg"></span></div>'
    + (hist.length ? '<details class="gcss-hist" data-gcss-hist="' + hist.length + '"><summary>Earlier scopes (' + hist.length + ') — kept in records</summary>' + hist.map(function(x){ return '<div>' + esc(s(x.replacedAt).slice(0, 10)) + ' · ' + esc(summary(x)) + ' · set by ' + esc(x.by || '—') + ' · changed by ' + esc(x.replacedBy || '—') + '</div>'; }).join('') + '</details>' : '');
  var host = sh.body.querySelector('#gcss-edit-host'), go = sh.body.querySelector('#gcss-save'), msg = sh.body.querySelector('#gcss-msg');
  host.__onPaint = function(v){ go.disabled = !v; msg.textContent = v ? '' : 'Tick at least one line (or choose Entire job).'; };
  mount(host, pid, s(sb.id), { scope: row.scope || null, trade: function(){ return s(row.trade); }, reset: true });
  sh.body.querySelector('#gcss-cancel').onclick = function(){ sh.close(); };
  go.onclick = function(){
    var v = valueOf(host); if (!v) return;
    go.disabled = true; msg.textContent = 'Saving…';
    setScope(pid, s(sb.id), v).then(function(r){
      if (!r) { go.disabled = false; msg.textContent = 'Not saved — try again.'; return; }
      toast(r === 'same' ? 'No change' : 'Scope saved — ' + sb.name + '\'s portal shows ' + summary(v));
      sh.close();
    });
  };
  return sh;
}
function repaintHosts(pid){
  try { var hb = D.getElementById('gcsub-hub'); if (hb && hb.__paint && (!pid || s(hb.getAttribute('data-pid')) === s(pid))) hb.__paint(); } catch (e) {}
  try { var j = SJ(); Array.prototype.forEach.call(D.querySelectorAll('[data-gcsj-host]'), function(el){ var w = j && j.subById(el.getAttribute('data-gcsj-host')); if (w && j.profileHtml) { var x = j.profileHtml(w); if (el.innerHTML !== x) el.innerHTML = x; } }); } catch (e) {}
}

/* ── the two add sheets ── */
/* 👷 ➕ Add a sub to this job: the picker under the Trade box, for the sub picked in the list */
function mountAdd(body, pid){
  if (!body || !canStaff()) return null;
  var host = body.querySelector('#gcss-add-host'); if (!host) return null;
  var sel = body.querySelector('#as-sub'), tr = body.querySelector('#as-trade');
  var S = mount(host, pid, function(){ return sel ? sel.value : ''; }, { trade: function(){ return tr ? tr.value : ''; }, reset: true });
  var last = sel ? sel.value : '';
  function again(e){ if (e && host.contains(e.target)) return; var v = sel ? sel.value : ''; mount(host, pid, function(){ return sel ? sel.value : ''; }, { trade: function(){ return tr ? tr.value : ''; }, reset: v !== last }); last = v; }
  body.addEventListener('change', again); body.addEventListener('input', again);
  return S;
}
function applyFromHost(q, sb, body){
  var host = body && body.querySelector('#gcss-add-host, #gcss-host'); if (!host || !host.__gcss || !canStaff()) return 'none';
  var v = valueOf(host); if (!v) return 'none';
  var r = apply(q, sb, v, me()); log('add', { pid: s(q.id), subId: s(sb.id), mode: v.mode, n: v.lineIds.length, res: r }); return r;
}
/* the sub's profile → ➕ Add to a job: the picker once a job is picked */
function mountPick(body, pid, subId){
  if (!body || !canStaff()) return null;
  var host = body.querySelector('#gcss-host'); if (!host) return null;
  var tr = body.querySelector('#gcsj-trade');
  var S = mount(host, pid, subId, { trade: function(){ return tr ? tr.value : ''; }, reset: !host.__gcss || host.__gcss.pid !== s(pid) });
  if (tr && !tr.__gcss) { tr.__gcss = true; tr.addEventListener('input', function(){ if (host.__gcss) paint(host); }); }
  return S;
}
function pickValue(body){ var host = body && body.querySelector('#gcss-host'); return host && canStaff() ? valueOf(host) : null; }

/* ═══ SUBSCOPE part 2 (owner 12/9): "Sometimes subs send invoices and I didn't mark them on the job yet for their portal … that's a real
   invoice — mark them on the job and put in portal and receive the invoice, match by address or PO. If I add them in Schedule … take that
   invoice we got emailed or posted from portal without a job and categorize it correctly in the right spot."
   A. An e-mailed sub invoice whose job is EXACT (its PO, or the one job with that very street address — the server decides:
      _lib/subinv.js si.assignSub) while the sub is not on that job: booked there as before (received, pending approval, job cost
      Subcontractor + the sub's trade) AND the sub goes on the job (row.addedFromInvoice; scope "Their trades", else "Entire job"),
      so the job shows in their portal. One To-Do to the job's PM + the office: "<Sub> invoiced <job> but wasn't assigned — added them
      from the invoice; check the scope." No message to the sub.
   B. A sub invoice that waits (🧾 Match this invoice: no certain job) — when staff later put that sub on a job (the job's sub list, the
      sub's profile, the job's Subs & Vendors form, or a Schedule item naming the sub): its PO / street address / amount (= the sub's
      bid on that job) fits the job EXACTLY → booked on it (same as the office's 🧾 Match) + the same To-Do; otherwise the job shows
      "<Sub> has N unplaced invoice(s) — attach to this job?" with ✓ / ✗ per invoice (✗ is kept on the job: invPromptNo, never purged).
   Never a guess, never paid here (approval as always), nothing deleted. */
var IA = { placed: {}, assigned: {}, busy: false, seen: 0 };
function SI(){ return W._gcSubInv || null; }
function invList(){ return arr(crm().invoices || crm().invs); }
function inCrmRec(rec){ var id = 'INVM-' + s(rec.id).replace(/^MM-/, ''); return invList().some(function(i){ return s(i.id) === id || (i.mailId && s(i.mailId) === s(rec.id)); }); }
function users(){ return arr(crm().users).filter(function(u){ return u.active !== false && s(u.email); }); }
function pmEmailOf(p){ var n = low(p && (p.pm || p.projectManager)); if (!n) return ''; var u = users().filter(function(x){ return low(x.name) === n || low(x.email) === n; })[0]; return u ? low(u.email) : (/@/.test(n) ? n : ''); }
function officeEmails(){ return users().filter(function(u){ return /^office/i.test(s(u.role)) || /^office/i.test(s(u.profile)); }).map(function(u){ return low(u.email); }); }
function tasksLS(){ try { var v = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
/* ONE note: a To-Do for the job's PM + the office, and a line in the job's updates (both kept) */
function noteJob(pid, id, label, note){
  var p = proj(pid) || {}, to = [pmEmailOf(p)].concat(officeEmails()).filter(function(x, i, a){ return x && a.indexOf(x) === i; });
  var tid = 'SUBSCOPE-' + id;
  if (!tasksLS().some(function(t){ return t && t.id === tid; })) {
    var at = nowIso(), rec = { id: tid, label: label.slice(0, 200), note: s(note).slice(0, 600), due: '', addedBy: 'GrayCo CRM (automatic)', addedAt: at, updatedAt: at, done: false,
      kind: 'assigned', assignees: to, assignee: to.join(', '), personal: false, shared: true, self: false, prio: 'med', pid: s(pid), source: 'subscope' };
    try { if (W._gcTD2 && typeof W._gcTD2.addRec === 'function') W._gcTD2.addRec(rec); else { var l = tasksLS(); l.push(rec); localStorage.setItem('gc_office_tasks', JSON.stringify(l)); if (typeof W._supaUpsertNow === 'function') W._supaUpsertNow('gc_office_tasks', JSON.stringify(l)); } } catch (e) {}
  }
  return save(pid, function(q){ q.updates = arr(q.updates).slice(); if (q.updates.some(function(u){ return u && u.id === tid; })) return; q.updates.push({ id: tid, at: nowIso(), by: 'GrayCo CRM', text: label }); });
}
/* the sub's trade on the job cost row (Subcontractor + trade) — the row stays pending like any sub invoice */
function tradeCost(invId, trade){
  trade = s(trade); if (!trade || typeof W._setExpenses !== 'function') return;
  try { W._setExpenses(function(prev){ return (Array.isArray(prev) ? prev : []).map(function(e){ return e && s(e.subInvId) === s(invId) && !s(e.trade) ? Object.assign({}, e, { trade: trade, subTrade: trade, updatedAt: nowIso() }) : e; }); }); } catch (e) {}
}
function autoScope(pid, subId, trade){
  var S = { pid: s(pid), subFn: function(){ return subId; }, tradeFn: function(){ return trade || ''; }, mode: '', est: '', sel: {}, touched: false, uid: 0 };
  var C = ctx(S); S.mode = Object.keys(C.match).length ? 'trades' : 'job';
  var v = valueOfState(S); if (v) v.auto = 'invoice'; return v;
}
/* A: the sub goes on the job from their invoice (once; a live row is left as it is) */
function assignFromInvoice(inv){
  var pid = s(inv.pid), sb = subById(inv.subId), p = proj(pid), sj = SJ();
  if (!sb || !p || !sj || !sj.applyAdd) return Promise.resolve(null);
  var k = pid + '|' + s(sb.id); if (IA.assigned[k]) return Promise.resolve('already');
  if (liveRowOf(p, sb)) { IA.assigned[k] = 'on'; return Promise.resolve('already'); }
  IA.assigned[k] = 'adding';
  var res = '', sc = null, how = s(inv.assignedSubFromInvoice) || 'po';
  return save(pid, function(q){
    res = sj.applyAdd(q, sb, s(sb.trade), { via: 'invoice', by: 'invoice (automatic)', status: 'Awarded' });
    if (res === 'already') return;
    var i = q.subs.findIndex(function(r){ return rowIs(r, sb) && isLive(r); }); if (i < 0) return;
    q.subs[i] = Object.assign({}, q.subs[i], { addedFromInvoice: { invId: s(inv.id), mailId: s(inv.mailId), how: how, amount: num(inv.amt), at: nowIso() } });
    sc = autoScope(pid, s(sb.id), s(sb.trade));
    if (sc) apply(q, sb, sc, 'invoice (automatic)');
  }).then(function(ok){
    IA.assigned[k] = ok ? res || 'added' : '';
    log('inv-assign', { pid: pid, subId: s(sb.id), inv: s(inv.id), how: how, res: res, scope: sc && sc.mode });
    if (!ok || res === 'already') return res;
    tradeCost(inv.id, s(sb.trade));
    noteJob(pid, 'ASSIGN-' + s(inv.id), (sb.name || 'A sub') + ' invoiced ' + (p.name || 'the job') + ' but wasn\'t assigned — added them from the invoice; check the scope.',
      'Matched by ' + (how === 'address' ? 'the exact job address' : 'the job\'s PO') + '. Invoice ' + (inv.invNum ? '#' + inv.invNum + ' ' : '') + '$' + num(inv.amt).toFixed(2) + ' is waiting for approval. Scope set to ' + (sc ? summary(sc) : 'Entire job') + ' — change it in 👷 Subs & portal.');
    repaintHosts(pid);
    return res;
  });
}
/* ── B: the invoices that wait ── */
var SUFX = { cove: 'cv', cv: 'cv', drive: 'dr', dr: 'dr', street: 'st', st: 'st', road: 'rd', rd: 'rd', lane: 'ln', ln: 'ln', avenue: 'ave', ave: 'ave', av: 'ave', boulevard: 'blvd', blvd: 'blvd', court: 'ct', ct: 'ct',
  circle: 'cir', cir: 'cir', place: 'pl', pl: 'pl', parkway: 'pkwy', pkwy: 'pkwy', highway: 'hwy', hwy: 'hwy', trail: 'trl', trl: 'trl', terrace: 'ter', ter: 'ter', way: 'way', loop: 'loop', pass: 'pass', run: 'run', square: 'sq', sq: 'sq', point: 'pt', pt: 'pt' };
var DIRX = { north: 'n', south: 's', east: 'e', west: 'w', n: 'n', s: 's', e: 'e', w: 'w', ne: 'ne', nw: 'nw', se: 'se', sw: 'sw' };
var OWN = ['4007 Broadway Rd', '5792 Ferguson Rd', '5796 Ferguson Rd'];
function street(a){
  var t = low(a).replace(/[#,.]/g, ' ').replace(/\s+/g, ' ').trim(), m = /\b(\d{2,6})\s+(.+)$/.exec(t); if (!m) return null;
  var w = m[2].split(' '), out = [], suf = '';
  for (var i = 0; i < w.length && i < 6; i++) { if (SUFX[w[i]]) { suf = SUFX[w[i]]; break; } out.push(DIRX[w[i]] ? '' : w[i]); }
  if (!suf) return null;
  var name = out.filter(Boolean).join(' '); if (!name) return null;
  return { num: m[1], name: name, suffix: suf, key: m[1] + ' ' + name + ' ' + suf };
}
function zip5(t){ var m = /\b(\d{5})(?:-\d{4})?\s*$/.exec(s(t)) || /\b[A-Z]{2}\s+(\d{5})\b/i.exec(s(t)); return m ? m[1] : ''; }
function ownStreet(a){ return OWN.some(function(o){ var x = street(o); return x && a && x.key === a.key; }); }
function poK(v){ return s(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function waiting(subId){
  var I = SI(), st = I && I.state ? I.state() : null; if (!st) return [];
  var sb = subById(subId), ids = sb && SJ() && SJ().aliasIds ? SJ().aliasIds(sb) : [s(subId)];
  return arr(st.list).filter(function(x){
    var si = x && x.si; if (!si || x.kind !== 'sub_invoice' || ((st.done || {})[x.id] && st.done[x.id].done) || inCrmRec(x)) return false;
    var held = s(st.held && st.held[x.id]);
    if (!(si.route === 'match' || (si.route === 'book' && held === 'match'))) return false;
    return si.sub && num(si.sub.conf) >= 80 && ids.indexOf(s(si.sub.id)) > -1 && num(si.read && si.read.total) > 0 && si.payee !== 'supplier';
  });
}
/* the reason an invoice fits this job EXACTLY ('' = it does not) */
function fitOf(rec, p, row){
  var r = (rec.si && rec.si.read) || {}, po = poK(p.autoPO || p.po);
  if (po.length >= 3 && poK(r.po) === po) return 'po';
  var a = street(r.jobAddress), pa = street(p.address || p.jobAddress || p.siteAddress);
  if (a && pa && !ownStreet(a)) {
    var zA = zip5(r.jobAddress), zP = zip5(p.address || p.jobAddress);
    if (a.num === pa.num && a.name === pa.name && a.suffix === pa.suffix && !(zA && zP && zA !== zP)) return 'address';
    return '';   /* it names another street: never this job by amount */
  }
  if (a && !pa) return '';
  var bid = num(row && row.bidAmt);
  if (bid > 0 && Math.round(bid * 100) === Math.round(num(r.total) * 100) && !s(r.po)) return 'amount';
  return '';
}
function stamp(x){ var t = Date.parse(s(x && (x.createdAt || x.addedAt || x.restoredAt || x.linkedAt))); if (!t && x && x.addedDate) t = Date.parse(x.addedDate + 'T23:59:59'); if (!t && x && /^SCH[0-9a-z]{8,9}/.test(s(x.id))) t = parseInt(s(x.id).slice(3, 11), 36); if (!t) t = Date.parse(s(x && (x.savedAt || x.updatedAt))); return t || 0; }
/* the jobs where the sub was put AFTER the invoice came in: [{ pid, row, via }] */
function laterJobs(subId, recvYmd){
  var sb = subById(subId); if (!sb) return [];
  var since = Date.parse(s(recvYmd).slice(0, 10) + 'T00:00:00') || 0, out = {}, ids = SJ() && SJ().aliasIds ? SJ().aliasIds(sb) : [s(sb.id)];
  arr(crm().projects).forEach(function(p){ if (!p || p.deleted || /lost|dead|cancel|void|archiv/i.test(s(p.status))) return; var r = liveRowOf(p, sb); if (r && stamp(r) >= since) out[s(p.id)] = { pid: s(p.id), row: r, via: 'job' }; });
  arr(crm().schedule).forEach(function(x){
    if (!x || x.deleted || x.tentative || !s(x.pid) || out[s(x.pid)] || s(x.scope) === 'personal') return;
    if (!(ids.indexOf(s(x.subId)) > -1 || (!s(x.subId) && s(x.vendor) && norm(x.vendor) === norm(sb.name)))) return;
    var p = proj(x.pid); if (!p || /lost|dead|cancel|void|archiv/i.test(s(p.status)) || stamp(x) < since) return;
    out[s(p.id)] = { pid: s(p.id), row: liveRowOf(p, sb), via: 'schedule' };
  });
  return Object.keys(out).map(function(k){ return out[k]; });
}
function declined(p, rec){ return arr(p && p.invPromptNo).some(function(x){ return s(x.mailId) === s(rec.id); }); }
function attach(rec, pid, subId, how){
  var I = SI(), sb = subById(subId), p = proj(pid); if (!I || !I.place || !sb || !p) return null;
  if (IA.placed[rec.id]) return null;
  var inv = I.place(rec.id, { pid: pid, subId: s(sb.id), amt: num(rec.si.read.total) });
  if (!inv) return null;
  IA.placed[rec.id] = pid;
  try { W._setInvoices(function(l){ return (Array.isArray(l) ? l : []).map(function(i){ return i && s(i.id) === s(inv.id) ? Object.assign({}, i, { attachedFrom: { how: how, by: how === 'person' ? me() : 'automatic', at: nowIso() }, trade: s(sb.trade) }) : i; }); }); } catch (e) {}
  tradeCost(inv.id, s(sb.trade));
  log('inv-attach', { pid: pid, subId: s(sb.id), mail: rec.id, how: how });
  noteJob(pid, 'ATTACH-' + s(inv.id), (sb.name || 'A sub') + '\'s waiting invoice ' + (inv.invNum ? '#' + inv.invNum + ' ' : '') + '$' + num(inv.amt).toFixed(2) + ' was attached to ' + (p.name || 'the job') + (how === 'person' ? ' by ' + me() : ' (exact ' + (how === 'po' ? 'PO' : how === 'address' ? 'job address' : 'amount = their bid on the job') + ')') + '.',
    'It waits for approval like any sub invoice (Subcontractor' + (sb.trade ? ' · ' + sb.trade : '') + ').');
  return inv;
}
/* after a job / schedule save: exact fits are attached; the rest show on the job */
function runChecks(){
  if (IA.busy || !canStaff()) return 0;
  var I = SI(), st = I && I.state ? I.state() : null; if (!st || !arr(st.list).length || typeof W._setInvoices !== 'function') return 0;
  IA.busy = true; var n = 0;
  try {
    var bySub = {};
    arr(st.list).forEach(function(x){ var id = s(x && x.si && x.si.sub && x.si.sub.id); if (id) bySub[id] = 1; });
    Object.keys(bySub).forEach(function(sid){
      if (!subById(sid)) return;
      waiting(sid).forEach(function(rec){
        if (IA.placed[rec.id]) return;
        var fits = laterJobs(sid, rec.si.recvDate || s(rec.at).slice(0, 10)).map(function(j){ var p = proj(j.pid); return { pid: j.pid, how: p && !declined(p, rec) ? fitOf(rec, p, j.row) : '' }; }).filter(function(f){ return f.how; });
        if (fits.length === 1 && attach(rec, fits[0].pid, sid, fits[0].how)) n++;   /* two exact jobs: a person picks */
      });
    });
  } catch (e) { try { console.warn('[GC SUBSCOPE] invoice check', e); } catch (x) {} }
  IA.busy = false; IA.seen++;
  return n;
}
function prompts(pid){
  var p = proj(pid); if (!p || !canStaff()) return [];
  var out = [], seen = {};
  arr(p.subs).filter(isLive).map(function(r){ return s(r.subId); }).concat(arr(crm().schedule).filter(function(x){ return x && !x.deleted && s(x.pid) === s(pid) && s(x.subId); }).map(function(x){ return s(x.subId); })).forEach(function(sid){
    var sb = subById(sid); if (!sb || seen[sb.id]) return; seen[sb.id] = 1;
    var L = waiting(sb.id).filter(function(rec){ return !IA.placed[rec.id] && !declined(p, rec) && laterJobs(sb.id, rec.si.recvDate || s(rec.at).slice(0, 10)).some(function(j){ return j.pid === s(pid); }); });
    if (L.length) out.push({ sub: sb, list: L });
  });
  return out;
}
function promptHtml(pid, subId){
  var P = prompts(pid).filter(function(g){ return !subId || s(g.sub.id) === s(subId); }); if (!P.length) return '';
  css();
  return P.map(function(g){
    return '<div class="gcss-warn" data-gcss-invprompt="' + esc(g.sub.id) + '" style="display:block;width:100%"><b>🧾 ' + esc(g.sub.name) + ' has ' + g.list.length + ' unplaced invoice' + (g.list.length === 1 ? '' : 's') + ' — attach to this job?</b>'
      + g.list.map(function(rec){ var r = rec.si.read || {}; return '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:4px" data-gcss-inv="' + esc(rec.id) + '"><span style="flex:1;min-width:0">' + (r.invoiceNumber ? '#' + esc(r.invoiceNumber) + ' · ' : '') + '$' + num(r.total).toFixed(2) + ' · ' + esc(s(rec.si.recvDate || rec.at).slice(0, 10)) + (r.jobAddress ? ' · ' + esc(r.jobAddress) : '') + (r.po ? ' · PO ' + esc(r.po) : '') + '</span>'
        + '<button type="button" class="gcss-btn g" data-gcss-invok="' + esc(rec.id) + '" data-pid="' + esc(pid) + '" data-sub="' + esc(g.sub.id) + '">✓ Attach</button><button type="button" class="gcss-btn" data-gcss-invno="' + esc(rec.id) + '" data-pid="' + esc(pid) + '" data-sub="' + esc(g.sub.id) + '">✗ Not this job</button></div>'; }).join('') + '</div>';
  }).join('');
}
function declineInv(pid, mailId, subId){
  return save(pid, function(q){ q.invPromptNo = arr(q.invPromptNo).slice(); if (q.invPromptNo.some(function(x){ return s(x.mailId) === s(mailId); })) return; q.invPromptNo.push({ mailId: s(mailId), subId: s(subId), at: nowIso(), by: me() }); })
    .then(function(ok){ log('inv-decline', { pid: pid, mail: mailId }); repaintHosts(pid); return ok; });
}
/* a sub-portal invoice that is the same as one already booked (same sub, same job, same invoice # — or no # and the same amount within 30 days): not booked twice */
function invNo(v){ return low(v).replace(/[^a-z0-9]/g, '').replace(/^0+/, ''); }
function dropDupInvs(invs, onProj, activity){
  var have = invList().filter(function(i){ return i && i.type === 'sub' && i.deleted !== true && i._pmDenied !== true && !/void|reject|cancel|deleted|declin|denied/i.test(s(i.status)); });   /* patch SUBTWIN: really booked */
  return arr(invs).filter(function(iv){
    if (iv.type !== 'sub' || !/sub-portal/.test(s(iv.source))) return true;
    var k = invNo(iv.invNum), t = Date.parse(s(iv.recvDate || iv.date)) || 0;
    var hit = have.filter(function(h){
      if (s(h.id) === s(iv.id) || /sub-portal/.test(s(h.source)) || !(s(h.subId) && s(h.subId) === s(iv.subId))) return false;
      if (s(h.pid) !== s(iv.pid) && !(k && !s(h.pid) && Math.round(num(h.amt) * 100) === Math.round(num(iv.amt) * 100))) return false;   /* patch SUBTWIN: on this job */   /* patch SUBTWIN2: */ /* or it has no job yet and is the same number and amount */
      if (k) return invNo(h.invNum || h.invNo) === k;
      var th = Date.parse(s(h.recvDate || h.date)) || 0;
      return Math.round(num(h.amt) * 100) === Math.round(num(iv.amt) * 100) && th && t && Math.abs(th - t) <= 30 * 864e5;
    })[0];
    if (!hit) return true;
    log('portal-dup', { inv: iv.id, of: hit.id });
    try { if (onProj && activity) onProj(iv.pid, function(q){ activity(q, 'SSDUP_' + iv.id, '🧾 ' + s(iv.sub) + ' also sent invoice ' + (iv.invNum ? '#' + iv.invNum + ' ' : '') + '$' + num(iv.amt).toFixed(2) + ' in the sub portal — it is already booked (' + s(hit.id) + '); not booked twice.'); }); } catch (e) {}
    return false;
  });
}
/* the hooks: e-mailed invoices booked (take → post / add), and saves of the jobs / the schedule (no timers; a microtask after the save) */
var QUEUED = false;
function queueChecks(){ if (QUEUED) return; QUEUED = true; Promise.resolve().then(function(){ QUEUED = false; try { runChecks(); } catch (e) {} }); }
function hookInv(){
  var I = SI(); if (!I || I.__gcss) return !!I;
  var take0 = I.take, post0 = I.post, add0 = I.add, load0 = I.load;
  if (typeof take0 === 'function') I.take = function(rec, c){
    var tk = take0.apply(this, arguments);
    try { var how = s(rec && rec.si && rec.si.assignSub); if (tk && tk.inv && how && tk.inv.subId) { var p = proj(tk.inv.pid), sb = subById(tk.inv.subId); if (p && sb && !liveRowOf(p, sb)) tk.inv.assignedSubFromInvoice = how; } } catch (e) {}
    return tk;
  };
  function after(invs){ arr(invs).forEach(function(iv){ if (iv && iv.assignedSubFromInvoice && iv.type === 'sub' && iv.pid) assignFromInvoice(iv); }); }
  if (typeof post0 === 'function') I.post = function(invs){ var r = post0.apply(this, arguments); try { after(invs); } catch (e) {} return r; };
  if (typeof add0 === 'function') I.add = function(inv){ var r = add0.apply(this, arguments); try { if (r) after([inv]); } catch (e) {} return r; };
  if (typeof load0 === 'function') I.load = function(){ var r = load0.apply(this, arguments); queueChecks(); return r; };
  I.__gcss = true;
  return true;
}
function hookSave(name){
  var f = W[name]; if (typeof f !== 'function' || f.__gcss) return;
  var w = function(key){ var r = f.apply(this, arguments); try { if (key === 'projects' || key === 'schedule') queueChecks(); } catch (e) {} return r; };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcss = true; W[name] = w;
}
hookInv(); hookSave('_supaUpsert'); hookSave('_supaUpsertNow');
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest && e.target.closest('[data-gcss-invok],[data-gcss-invno]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  if (!canStaff()) return toast('Only an admin, the office or a PM attaches a sub invoice.', true);
  var pid = b.getAttribute('data-pid'), sid = b.getAttribute('data-sub'), mid = b.getAttribute('data-gcss-invok') || b.getAttribute('data-gcss-invno');
  b.disabled = true;
  if (b.hasAttribute('data-gcss-invno')) return declineInv(pid, mid, sid).then(function(){ toast('Kept waiting in 🧾 Match this invoice'); });
  var rec = waiting(sid).filter(function(x){ return s(x.id) === s(mid); })[0];
  var inv = rec ? attach(rec, pid, sid, 'person') : null;
  toast(inv ? 'Attached — waiting for approval like any sub invoice' : 'Could not attach it — open it in 🧾 Match this invoice.', !inv);
  repaintHosts(pid);
}, true);

/* ── clicks ── */
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest && e.target.closest('[data-gcss="edit"]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  var pid = b.getAttribute('data-pid'), subId = b.getAttribute('data-sub');
  var hb = D.getElementById('gcsub-hub'), back = hb && b.closest('#gcsub-hub') && HUB() && HUB().open ? function(){ var x = D.getElementById('gcsub-hub'); if (x && x.__paint) x.__paint(); } : null;
  open(pid, subId, back);
}, true);

W._gcSubScope = { MARK: MARK, MODES: MODES, LABEL: LABEL, mount: mount, paint: paint, valueOf: valueOf, apply: apply, setScope: setScope, open: open, summary: summary, cardHtml: cardHtml, profileBtn: profileBtn,
  mountAdd: mountAdd, applyFromHost: applyFromHost, mountPick: mountPick, pickValue: pickValue, estimatesOf: estimatesOf, linesOf: linesOf, subTrades: subTrades, tradeHit: tradeHit, others: others, canStaff: canStaff, canBudget: canBudget, needsAmt: function(host){ var S = host && host.__gcss; return !!(S && pricing(S) && !num((valueOf(host) || {}).budget)); },
  autoScope: autoScope, assignFromInvoice: assignFromInvoice, runChecks: runChecks, waiting: waiting, fitOf: fitOf, laterJobs: laterJobs, prompts: prompts, promptHtml: promptHtml, attach: attach, declineInv: declineInv, dropDupInvs: dropDupInvs, street: street, hookInv: hookInv,
  state: function(){ return { log: LOG.slice(-30), staff: canStaff(), inv: { placed: IA.placed, assigned: IA.assigned, checks: IA.seen } }; } };
try { console.log('[GC] 📋 Sub scopes — Entire job · Their trades · Pick line items, on the sub\'s job row; the sub portal shows only theirs (patch SUBSCOPE) — _gcSubScope.state()'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
