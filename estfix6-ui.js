/* patch ESTFIX6 — the Estimate Builder side of the owner's 12/14 rules (shared rules: /estfix6-core.js, window.GCEstFix6). Staff only.
     • 🤖 auto-estimate review (replaces ESTFIX5's "Use it" suggestions — NO price book from past estimates / proposals):
         ✅ material priced from YOUR books (Rate Book / Products / Price Log / supplier price list / web price search) with source + date
         ⚠ "Price needed" material → 🔍 Find material price (the Products tab's existing 🔍 Online Price Search) · ↻ Re-price from your books
         ⚠ "🔎 Sub needed" labor / install / sub-trade line (never a number) → 📢 Request sub quotes (the existing 📢 Put on bid portal →
            ✉️ Invite subs) · ↧ Use sub quote (fills the line from a sub bid that came in on the bid site)
         GC block (precon / mobilization / demob): added only when the lead says GrayCo is the PRIME; unknown → "⚠ Are we the prime? Add GC
         items" (marks the lead prime through the existing PRIMESUB setter, then adds the lines — scope only, no price)
     • 📐 Plans → scope text: the bid job's Plans → Scopes drafts written into the builder's OWN scope fields (scope.text / inc / exc),
       trade headings, each line citing its sheet, ✅ / ⚠ — editable like any typed scope.
     • 🧪 Accuracy check (Owners / admins): the live Plans → Scopes reader on picked past bid folders vs. a proposal's scope lines →
       scope % / quantity hits / false extras (no prices compared, nothing posted or sent; results kept for the trend).
   No alert / confirm / prompt, no timers polling the cloud. */
(function(W, D){
'use strict';
if (W._gcEstFix6) return;
var E6 = W.GCEstFix6 || {};
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC ESTFIX6]', e && e.message || e); } catch (x) {} }
function money(n){ return '$' + (Math.round((+n || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
function toast(t, bad){
  try { if (!bad && typeof W._gcToast === 'function') return W._gcToast(t); } catch (e) {}
  var d = D.createElement('div'); d.setAttribute('role', 'status'); d.setAttribute('data-gc-keep', '1'); d.textContent = t;
  d.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483400;background:' + (bad ? '#a5332a' : '#22272b') + ';color:#fff;padding:9px 14px;border-radius:8px;font:600 13px system-ui,sans-serif;max-width:90vw';
  D.body.appendChild(d); later(function(){ d.remove(); }, 4500);
}
function fn(path, body){
  try { if (W._gcSys && typeof W._gcSys.fn === 'function') return W._gcSys.fn(path, body); } catch (e) { warn(e); }
  return W.fetch('/.netlify/functions/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });
}
function uidL(){ return 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function isAdmin(){ try { var u = W._gcMeNow || {}; if (typeof W._gcIsAdmin === 'function') return !!W._gcIsAdmin(); return /admin|owner/i.test(s(u.role)) || u.isAdmin === true; } catch (e) { return false; } }

/* ── the builder's own state (top-level `lines` / `scope` / `openSlots` / `activeSlot` of the Estimate Builder script) ── */
/* eslint-disable no-undef */
function bLines(){ try { return typeof lines !== 'undefined' && Array.isArray(lines) ? lines : null; } catch (e) { return null; } }
function slot(){ try { return typeof openSlots !== 'undefined' && typeof activeSlot !== 'undefined' && openSlots ? obj(openSlots[activeSlot]) : {}; } catch (e) { return {}; } }
function bScope(){ try { return typeof scope === 'object' && scope ? scope : null; } catch (e) { return null; } }
function bRates(){ try { return typeof rates !== 'undefined' ? arr(rates) : []; } catch (e) { return []; } }
function bMatLog(){ try { return typeof matLog !== 'undefined' ? arr(matLog) : []; } catch (e) { return []; } }
/* eslint-enable no-undef */
function redraw(){ try { if (typeof W.renderLines === 'function') W.renderLines(); } catch (e) { warn(e); } try { var sl = slot(); if (sl && bLines()) sl.lines = bLines(); } catch (e) {} }
function crmData(){ return obj(W._crm); }
/* the estimate in the builder → its lead / project / bid job */
function ctx(){
  var sl = slot(), est = null, estId = s(sl.estId || sl.id);
  try { est = arr(crmData().estimates).filter(function(e){ return e && s(e.id) === estId; })[0] || null; } catch (e) { est = null; }
  var leadId = s(sl.leadId || (est && est.leadId)), pid = s(sl.pid || (est && est.pid)), bidJobId = s(sl.bidJobId || (est && est.bidJobId));
  var lead = leadId ? arr(crmData().leads).filter(function(l){ return l && s(l.id) === leadId; })[0] || null : null;
  return { estId: estId, leadId: leadId, pid: pid, bidJobId: bidJobId, lead: lead };
}
function roleOf(c){ try { var l = c.lead; if (!l) return ''; var r = low(W._gcPrimeSub && W._gcPrimeSub.of ? W._gcPrimeSub.of(l) : l.bidRole); return r === 'prime' || r === 'sub' ? r : ''; } catch (e) { return ''; } }
function bidJob(c){
  if (c.bidJobId) return Promise.resolve(c.bidJobId);
  var BP = W._gcBidPost; if (!BP || typeof BP.jobs !== 'function') return Promise.resolve('');
  return Promise.resolve(BP.jobs(false)).then(function(list){
    var j = arr(list).filter(function(x){ return x && ((c.leadId && s(x.crmLeadId) === c.leadId) || (c.pid && (s(x.pid) === c.pid || s(x.crmPid) === c.pid))); })[0];
    return j ? s(j.id) : '';
  }, function(){ return ''; });
}

/* ── allowed price sources the page holds (rule B) ── */
function myBook(){
  var out = [];
  bRates().forEach(function(r){ if (r && r.desc && low(r.type || 'material') !== 'labor') out.push({ desc: r.desc, cost: +r.cost, unit: r.unit, cat: r.cat, type: 'material', from: 'rate book', date: s(r.updatedAt || r.lastSeen || r.date).slice(0, 10) }); });
  arr(crmData().customProducts || W._gcAllProducts).forEach(function(p){ if (p && p.name) out.push({ desc: p.name, cost: +(p.cost != null ? p.cost : p.price), unit: p.unit, cat: p.cat, type: 'material', from: /web|online|search/i.test(s(p.source || p.src || p.addedFrom)) ? 'web price search' : 'products', date: s(p.priceDate || p.updatedAt || p.lastChecked || p.date).slice(0, 10), store: s(p.store || p.vendor || p.supplier) }); });
  bMatLog().forEach(function(m){ if (m && m.desc && low(m.type || 'material') === 'material') out.push({ desc: m.desc, cost: +m.cost, unit: m.unit, cat: m.cat, type: 'material', from: s(m.supplier) ? 'supplier quote' : 'price log', date: s(m.invoiceDate || m.lastSeen).slice(0, 10), store: s(m.supplier) }); });
  return E6.cleanBook ? E6.cleanBook(out) : [];
}
function words(t){ return low(t).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(function(w){ return w.length > 1 && !/^(and|the|for|with|new|of|material|labor|install|per|ea|sf|lf)$/.test(w); }); }
function matchBook(desc, book){
  var A = words(desc); if (!A.length) return null; var best = null;
  arr(book).forEach(function(e){ var B = {}; words(e.desc).forEach(function(w){ B[w] = 1; }); var hit = A.filter(function(w){ return B[w]; }).length / A.length; if (hit >= 0.6 && (!best || hit > best.hit)) best = { e: e, hit: hit }; });
  return best && best.e;
}

/* ── the review list ── */
var LAST = [], HOST = null, CTX = null;
function css(){
  if (D.getElementById('gc-ef6-css')) return;
  var st = D.createElement('style'); st.id = 'gc-ef6-css';
  st.textContent = '.gc-ef6{margin-top:8px;border:1px solid var(--border,#d5d9dd);border-radius:10px;overflow:hidden;font-size:12.5px;background:var(--bg,#fff);color:var(--text,#1d2125)}'
    + '.gc-ef6 .hd{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:8px 10px;background:var(--bg2,#f6f7f8)}'
    + '.gc-ef6 .pill{border-radius:99px;padding:2px 9px;font-weight:700;font-size:11.5px}.gc-ef6 .ok{background:#e3f6e8;color:#17663a}.gc-ef6 .wn{background:#fff1dc;color:#8a4b00}.gc-ef6 .sb{background:#eef0ff;color:#3a3f8f}'
    + '.gc-ef6 .ln{display:flex;gap:8px;align-items:flex-start;padding:7px 10px;border-top:1px solid var(--border,#e6e8ea);flex-wrap:wrap}.gc-ef6 .ln .mk{width:18px;flex:none}.gc-ef6 .ln .tx{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}'
    + '.gc-ef6 .why{color:var(--text2,#5b6168);font-size:11.5px}.gc-ef6 .acts{display:flex;gap:6px;flex-wrap:wrap}.gc-ef6 button,.gc-ef6t button,.gc-ef6m button{border:1px solid #c9ced3;background:#fff;color:#1d2125;border-radius:7px;padding:5px 10px;font:600 12px inherit;cursor:pointer;flex:none;min-height:30px}'
    + '.gc-ef6 button:focus-visible,.gc-ef6t button:focus-visible,.gc-ef6m button:focus-visible{outline:2px solid #2a7a4b;outline-offset:2px}.gc-ef6 .gcask{padding:8px 10px;border-top:1px solid var(--border,#e6e8ea);background:#fffaf0}'
    + '.gc-ef6t{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:6px 0}.gc-ef6t .lbl{font-size:11.5px;color:var(--text2,#5b6168)}'
    + '.gc-ef6m{position:fixed;inset:0;z-index:2147483000;background:rgba(20,24,28,.45);display:flex;align-items:flex-start;justify-content:center;padding:24px 12px;overflow:auto}'
    + '.gc-ef6m .box{background:#fff;color:#1d2125;border-radius:12px;max-width:760px;width:100%;padding:16px;font:13px system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.25)}.gc-ef6m h3{margin:0 0 8px;font-size:16px}'
    + '.gc-ef6m .muted{color:#5b6168;font-size:12px}.gc-ef6m label.job{display:flex;gap:8px;align-items:center;padding:4px 0}.gc-ef6m textarea,.gc-ef6m select{width:100%;box-sizing:border-box;border:1px solid #c9ced3;border-radius:8px;padding:7px;font:13px inherit}'
    + '.gc-ef6m table{width:100%;border-collapse:collapse;margin-top:8px;font-size:12px}.gc-ef6m td,.gc-ef6m th{border-top:1px solid #e6e8ea;padding:5px;text-align:left;vertical-align:top}.gc-ef6m .pri{background:#2a7a4b;color:#fff;border-color:#2a7a4b}';
  D.head.appendChild(st);
}
function preview(made, host){
  LAST = arr(made); HOST = host || HOST; CTX = ctx(); if (!HOST) return null;
  css();
  /* rule D: the GC block — added automatically only when the lead says PRIME */
  var role = roleOf(CTX), dec = E6.gcDecision ? E6.gcDecision(role) : { add: false, ask: true };
  var hasGc = LAST.some(function(l){ return l.lineKind === 'gc' || l.kind === 'gc'; });
  if (dec.add && !hasGc) addGc(false);
  draw(dec);
  return HOST.querySelector('.gc-ef6');
}
function draw(dec){
  dec = dec || (E6.gcDecision ? E6.gcDecision(roleOf(CTX || ctx())) : { ask: true });
  var ok = LAST.filter(function(l){ return l.reviewMark === '✅'; }).length, sub = LAST.filter(function(l){ return l.subNeeded; }).length, wn = LAST.length - ok;
  var hasGc = LAST.some(function(l){ return l.lineKind === 'gc'; });
  var rows = LAST.slice().sort(function(a, b){ return (a.reviewMark === '✅') - (b.reviewMark === '✅'); }).map(function(l){
    var id = esc(l.id), acts = '';
    if (l.subNeeded) acts = '<button type="button" data-ef6="req" data-id="' + id + '">📢 Request sub quotes</button><button type="button" data-ef6="fill" data-id="' + id + '">↧ Use sub quote</button>';
    else if (l.priceNeeded && l.lineKind !== 'gc') acts = '<button type="button" data-ef6="find" data-id="' + id + '">🔍 Find material price</button><button type="button" data-ef6="reprice" data-id="' + id + '">↻ Re-price</button>';
    var why = l.subNeeded ? E6.SUB_NEEDED + ' — no number until a sub quotes it' : s(l.reviewWhy);
    return '<div class="ln" data-ef6-line="' + id + '"><span class="mk" aria-label="' + (l.reviewMark === '✅' ? 'sure' : 'check') + '">' + esc(l.reviewMark || '⚠') + '</span><div class="tx"><div>' + esc(s(l.desc).replace(/ — price needed$/, ''))
      + (l.cost > 0 && !l.subNeeded ? ' <b>' + money(l.cost) + (l.unit ? '/' + esc(l.unit) : '') + '</b>' : '') + '</div><div class="why">' + esc(why) + '</div></div>' + (acts ? '<div class="acts">' + acts + '</div>' : '') + '</div>';
  }).join('');
  var div = D.createElement('div'); div.className = 'gc-ef6';
  div.innerHTML = '<div class="hd"><span class="pill ok">✅ ' + ok + ' sure</span><span class="pill wn">⚠ ' + wn + ' to review</span>' + (sub ? '<span class="pill sb">🔎 ' + sub + ' sub needed</span>' : '')
    + '<span class="why">Material prices only from your Rate Book / Products / Price Log (source + date). Labor is never priced — a sub\'s quote fills it.</span></div>'
    + (dec.ask && !hasGc ? '<div class="gcask"><button type="button" data-ef6="gc">' + esc(E6.GC_ASK || '⚠ Are we the prime? Add GC items') + '</button> <span class="why">The lead does not say prime or sub — no precon / mobilization / demob lines were added.</span></div>' : '')
    + (dec.add && hasGc ? '<div class="gcask"><span class="why">🏛 GrayCo is the prime — GC items added (scope only; you price them).</span></div>' : '') + rows;
  var old = HOST.querySelector('.gc-ef6'); if (old) old.remove();
  HOST.appendChild(div);
}
function line(id){ return LAST.filter(function(x){ return s(x.id) === s(id); })[0] || null; }
function addGc(markPrime){
  var L = bLines(), made = (E6.gcLines ? E6.gcLines() : []).map(function(g){ return { id: uidL(), desc: g.desc, cost: 0, qty: 1, unit: 'LS', cat: 'General conditions', type: 'other', mult: 'type', priceNeeded: true, subNeeded: false, lineKind: 'gc', reviewMark: '⚠', reviewWhy: g.markWhy, calcNote: 'GC line — scope only (GrayCo is the prime); staff price it' }; });
  made.forEach(function(m){ LAST.push(m); if (L && L !== LAST) L.push(m); });
  redraw();
  if (markPrime && CTX && CTX.leadId && W._gcPrimeSub && W._gcPrimeSub.set) { try { W._gcPrimeSub.set(CTX.leadId, 'prime'); } catch (e) { warn(e); } }
  return made.length;
}
/* rule C: the existing 📢 Put on bid portal (✉️ Invite subs by trade) — the trade ticked when it is on the list */
function requestSubs(c){
  c = c || CTX || ctx();
  var BP = W._gcBidPost; if (!BP || typeof BP.open !== 'function') { toast('Open the job and use 📢 Put on bid portal → ✉️ Invite subs.', true); return null; }
  var p = BP.open({ estId: c.estId, pid: c.pid, leadId: c.leadId, jobId: c.bidJobId || c.jobId });
  Promise.resolve(p).then(function(){ if (!c.trade) return; var t = low(c.trade);
    var b = [].filter.call(D.querySelectorAll('#gcbp-modal [data-bp="trade"]'), function(x){ var n = low(x.getAttribute('data-t')); return n && (n === t || n.indexOf(t) > -1 || t.indexOf(n) > -1); })[0];
    if (b && !b.classList.contains('on')) b.click(); }).catch(warn);
  return p;
}
function tradeOf(l){ return s(l.cat && !/^general$/i.test(l.cat) ? l.cat : s(l.splitFrom || l.desc).replace(/\s+—\s+.*$/, '')); }
function fillFromSub(id){
  var l = line(id); if (!l) return Promise.resolve(false);
  var c = CTX || ctx(), tr = tradeOf(l);
  return bidJob(c).then(function(jobId){
    if (!jobId) { toast('This estimate is not on the bid portal yet — 📢 Request sub quotes first.', true); return false; }
    return fn('planscope?job=' + encodeURIComponent(jobId)).then(function(v){
      var rows = arr(obj(v.autoDraft).rows), t = low(tr);
      var r = rows.filter(function(x){ var n = low(x.trade); return x.sub && x.source === 'sub' && n && (n === t || n.indexOf(t) > -1 || t.indexOf(n) > -1 || words(n).some(function(w){ return words(t).indexOf(w) > -1; })); })[0];
      if (!r) { toast('No sub quote in yet for ' + (tr || 'this line') + ' — request sub quotes first.', true); return false; }
      l.cost = +r.sub.amount; l.qty = 1; l.unit = 'lump sum'; l.type = 'sub'; l.supplier = s(r.sub.company); l.subNeeded = false; l.priceNeeded = false;
      l.reviewMark = '✅'; l.reviewWhy = 'sub quote — ' + s(r.sub.company) + ' (bid site)'; l.calcNote = 'Sub quote — ' + s(r.sub.company) + ' (bid site, ' + s(r.trade) + ')';
      l.bidRef = { from: 'estimate review (sub quote)', key: s(r.sub.key), jobId: jobId, company: s(r.sub.company), trade: s(r.trade), amount: +r.sub.amount, addedAt: new Date().toISOString() };
      redraw(); draw(); toast('✅ Filled from ' + s(r.sub.company) + '\'s quote'); return true;
    });
  }).catch(function(e){ toast(s(e && e.message) || 'Could not read the sub quotes', true); return false; });
}
function reprice(id){
  var l = line(id); if (!l) return false;
  var e = matchBook(l.desc, myBook());
  if (!e) { toast('Still not in your Rate Book / Products / Price Log — 🔍 Find material price, save it to Products, then ↻ Re-price.', true); return false; }
  var lab = (E6.srcLabel ? E6.srcLabel(e) : e.from);
  l.cost = +e.cost; if (!s(l.unit)) l.unit = e.unit; l.priceNeeded = false; l.priceSrc = { from: e.from, label: lab, date: e.date };
  l.reviewMark = l.qtyStated === false ? '⚠' : '✅'; l.reviewWhy = l.qtyStated === false ? 'quantity not stated — check' : 'material price: ' + lab; l.calcNote = 'material price: ' + lab;
  redraw(); draw(); toast('✅ Priced from ' + e.from); return true;
}
/* rule B: the CRM's existing material price search (Products tab → 🔍 Search → Online Price Search) with the line's words filled in */
function setVal(el, v){ try { var d = Object.getOwnPropertyDescriptor(W.HTMLInputElement.prototype, 'value'); d.set.call(el, v); } catch (e) { el.value = v; } el.dispatchEvent(new Event('input', { bubbles: true })); }
function findPrice(id){
  var l = line(id), q = s(l ? l.desc : id).replace(/\s+—\s+(material|price needed)$/i, '');
  var inp = function(){ return [].filter.call(D.querySelectorAll('input'), function(x){ return /^e\.g\. 2x4x8/.test(s(x.placeholder)); })[0]; };
  var btnTxt = function(rx){ return [].filter.call(D.querySelectorAll('button'), function(b){ return rx.test(s(b.textContent)) && b.offsetParent !== null; })[0]; };
  var go = function(){ var i = inp(); if (!i) return false; setVal(i, q); var sb = [].filter.call((i.parentNode || D).querySelectorAll('button'), function(b){ return /^search/i.test(s(b.textContent)); })[0]; if (sb) sb.click(); toast('🔍 Searching supplier prices for “' + q + '” — add the one you want to Products, then ↻ Re-price'); return true; };
  if (go()) return true;
  var nav = btnTxt(/^\W*Products\b/); if (nav) nav.click();
  later(function(){ if (go()) return; var sb = btnTxt(/^🔍 Search$/); if (sb) sb.click(); later(function(){ if (!go()) toast('Open Products → 🔍 Search and look up “' + q + '”; save the price to Products, then ↻ Re-price.', true); }, 400); }, 400);
  return true;
}

/* ── F. 📐 Plans → the builder's scope fields ── */
function writeScope(sec){
  var sc = bScope(); if (!sc) { toast('Open an estimate in the Estimate Builder first.', true); return false; }
  var stamp = '— From the plans (' + new Date().toISOString().slice(0, 10) + ') —';
  var put = function(k, v){ if (!s(v)) return; var cur = s(sc[k]); sc[k] = cur ? cur + '\n\n' + stamp + '\n' + v : v; var el = D.getElementById('scope-' + k); if (el) el.value = sc[k]; };
  put('text', sec.text); put('inc', sec.inc); put('exc', sec.exc);
  try { var sl = slot(); if (sl) sl.scope = Object.assign({}, sc); } catch (e) {}
  try { if (typeof W.saveScope === 'function') W.saveScope(); } catch (e) { warn(e); }
  return true;
}
function plansToScope(){
  var c = ctx();
  return bidJob(c).then(function(jobId){
    if (!jobId) { toast('No bid job with plans for this estimate yet — 📢 Put on bid portal, upload the plans, then 📐 Build scopes.', true); return null; }
    return fn('planscope?job=' + encodeURIComponent(jobId)).then(function(v){
      var ps = obj(v.ps), drafts = arr(ps.drafts);
      if (!drafts.length) { toast('The plans have not been read for this job yet — open 📐 Plans → Scopes and Build.', true); return null; }
      var role = s(v.role) || roleOf(c), sec = E6.scopeSections(drafts, { questions: arr(ps.questions), gcAsk: !role });
      if (!writeScope(sec)) return null;
      toast('📐 ' + sec.n + ' trade scope' + (sec.n === 1 ? '' : 's') + ' written into the scope (' + sec.questions.length + ' ⚠ question' + (sec.questions.length === 1 ? '' : 's') + ') — edit freely');
      return sec;
    });
  }).catch(function(e){ toast(s(e && e.message) || 'Could not read the plan scopes', true); return null; });
}

/* ── G. 🧪 Accuracy check (Owners / admins) ── */
var ACC = { jobs: [], pick: {}, runs: [], res: null, busy: false };
function sentEstimates(){ return arr(crmData().estimates).filter(function(e){ return e && /sent|submitted|signed|won|accepted/i.test(s(e.status)) && arr(e.lines).length; }).slice(0, 200); }
function proposalText(est){ return arr(est && est.lines).map(function(l){ return s(l.desc || l.name) + (l.qty && l.unit && !/^(ls|lump sum|ea)$/i.test(s(l.unit)) ? ' ' + l.qty + ' ' + s(l.unit) : ''); }).join('\n'); }   /* words + stated quantities only — never an amount */
function accDraw(){
  var m = D.getElementById('gc-ef6-acc'); if (!m) return;
  var jobs = ACC.jobs.slice(0, 60).map(function(j){ return '<label class="job"><input type="checkbox" data-acc-job="' + esc(j.id) + '"' + (ACC.pick[j.id] ? ' checked' : '') + '> ' + esc(j.title || j.id) + ' <span class="muted">' + esc(s(j.bidDueDate).slice(0, 10)) + '</span></label>'; }).join('') || '<div class="muted">No bid folders loaded.</div>';
  var ests = sentEstimates().map(function(e){ return '<option value="' + esc(e.id) + '">' + esc(e.name || e.id) + ' · ' + esc(s(e.date).slice(0, 10)) + '</option>'; }).join('');
  var res = ACC.res ? '<table><thead><tr><th>Bid folder</th><th>Scope</th><th>Quantities</th><th>False extras</th><th>Missed</th></tr></thead><tbody>' + arr(ACC.res.jobs).map(function(j){ var t = ACC.jobs.filter(function(x){ return x.id === j.jobId; })[0];
      return '<tr><td>' + esc((t && t.title) || j.jobId) + (j.error ? '<div class="muted">' + esc(j.error) + '</div>' : '') + '</td><td><b>' + (j.scopePct == null ? '—' : j.scopePct + '%') + '</b> <span class="muted">' + (j.scopeHits || 0) + '/' + (j.scopeTotal || 0) + '</span></td><td>' + (j.qtyHits || 0) + '/' + (j.qtyTotal || 0) + '</td><td>' + esc(arr(j.falseExtras).join(', ') || '0') + '</td><td>' + esc(arr(j.missing).join(', ') || '—') + '</td></tr>'; }).join('') + '</tbody></table>' : '';
  var trend = ACC.runs.length ? '<div class="muted" style="margin-top:8px">Trend (newest last): ' + ACC.runs.slice(-10).map(function(r){ var J = arr(r.jobs).filter(function(j){ return j.scopePct != null; }); var avg = J.length ? Math.round(J.reduce(function(a, j){ return a + j.scopePct; }, 0) / J.length) : null; return esc(s(r.at).slice(5, 10)) + ' ' + (avg == null ? '—' : avg + '%'); }).join(' · ') + '</div>' : '';
  m.querySelector('.box').innerHTML = '<h3>🧪 Accuracy check</h3><div class="muted">Runs the live 📐 Plans → Scopes reader on up to 3 past bid folders (nothing is saved on the job, posted or sent) and compares its trade scopes with the proposal you pick. Scope names and stated quantities only — prices are never compared.</div>'
    + '<div style="margin-top:10px"><b>Past bid folders</b></div><div style="max-height:220px;overflow:auto">' + jobs + '</div>'
    + '<div style="margin-top:10px"><b>The proposal to compare with</b></div><select data-acc-est><option value="">Pick a sent estimate…</option>' + ests + '</select><div class="muted" style="margin:6px 0 4px">…or paste the proposal\'s scope lines (amounts are dropped before it is read):</div><textarea data-acc-txt rows="4" placeholder="Metal building erection&#10;Parking lot paving 43,560 SF"></textarea>'
    + '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button type="button" class="pri" data-acc="run"' + (ACC.busy ? ' disabled' : '') + '>' + (ACC.busy ? 'Reading the plans…' : '▶ Run accuracy check') + '</button><button type="button" data-acc="close">Close</button></div>' + res + trend;
}
function accOpen(){
  if (!isAdmin()) { toast('The 🧪 Accuracy check is for Owners / admins.', true); return null; }
  css(); var old = D.getElementById('gc-ef6-acc'); if (old) old.remove();
  var m = D.createElement('div'); m.id = 'gc-ef6-acc'; m.className = 'gc-ef6m'; m.setAttribute('data-gc-keep', '1'); m.innerHTML = '<div class="box" role="dialog" aria-label="Accuracy check"><div class="muted">Loading…</div></div>';
  m.addEventListener('click', function(e){ if (e.target === m) return m.remove(); var b = e.target.closest && e.target.closest('[data-acc]'); var cb = e.target.closest && e.target.closest('[data-acc-job]');
    if (cb) { var on = Object.keys(ACC.pick).filter(function(k){ return ACC.pick[k]; }); if (cb.checked && on.length >= 3) { cb.checked = false; return toast('Up to 3 folders per check.', true); } ACC.pick[cb.getAttribute('data-acc-job')] = cb.checked; return; }
    if (!b) return; var a = b.getAttribute('data-acc'); if (a === 'close') return m.remove(); if (a === 'run') return accRun(m); });
  D.body.appendChild(m);
  var BP = W._gcBidPost;
  Promise.all([BP && BP.jobs ? Promise.resolve(BP.jobs(false)).catch(function(){ return []; }) : [], fn('planscope?accuracy=1').catch(function(){ return { list: [] }; })]).then(function(x){ ACC.jobs = arr(x[0]); ACC.runs = arr(x[1] && x[1].list); accDraw(); });
  return m;
}
function accRun(m){
  var ids = Object.keys(ACC.pick).filter(function(k){ return ACC.pick[k]; }), sel = m.querySelector('[data-acc-est]'), txt = s(m.querySelector('[data-acc-txt]') && m.querySelector('[data-acc-txt]').value);
  var est = sel && sel.value ? sentEstimates().filter(function(e){ return s(e.id) === sel.value; })[0] : null, prop = txt || proposalText(est);
  if (!ids.length) return toast('Pick a past bid folder.', true);
  if (!prop) return toast('Pick the proposal (or paste its scope lines).', true);
  ACC.busy = true; accDraw();
  return fn('planscope', { op: 'accuracy', jobIds: ids, proposal: prop, label: est ? s(est.name) : 'pasted proposal' }).then(function(r){ ACC.res = r.run; ACC.runs = ACC.runs.concat([r.run]); }, function(e){ toast(s(e && e.message) || 'The check did not run', true); })
    .then(function(){ ACC.busy = false; accDraw(); });
}

/* ── the builder toolbar (above the scope text): 📐 Plans → scope text · 🧪 Accuracy check (admins) ── */
function mountBar(){
  var ta = D.getElementById('scope-text'); if (!ta || !ta.parentNode) return; var pv = ta.previousElementSibling; if (pv && pv.getAttribute && pv.getAttribute('data-ef6-bar')) return; css();
  var bar = D.createElement('div'); bar.className = 'gc-ef6t'; bar.setAttribute('data-ef6-bar', '1');
  bar.innerHTML = '<button type="button" data-ef6t="plans">📐 Plans → scope text</button>' + (isAdmin() ? '<button type="button" data-ef6t="acc">🧪 Accuracy check</button>' : '') + '<span class="lbl">Scopes read from the plans, each line citing its sheet (✅ cited · ⚠ check) — edit freely.</span>';
  ta.parentNode.insertBefore(bar, ta);
}
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target : null; if (!t) return;
  var b = t.closest('[data-ef6]'), tb = t.closest('[data-ef6t]');
  if (tb) { e.preventDefault(); var k = tb.getAttribute('data-ef6t'); if (k === 'plans') plansToScope(); else if (k === 'acc') accOpen(); return; }
  if (!b) return; e.preventDefault();
  var a = b.getAttribute('data-ef6'), id = b.getAttribute('data-id'), l = id ? line(id) : null;
  if (a === 'req') return requestSubs(Object.assign({}, CTX || ctx(), { trade: l ? tradeOf(l) : '' }));
  if (a === 'fill') return fillFromSub(id);
  if (a === 'find') return findPrice(id);
  if (a === 'reprice') return reprice(id);
  if (a === 'gc') { var n = addGc(true); draw({ add: true, ask: false }); toast('🏛 ' + n + ' GC items added (scope only — you price them)' + (CTX && CTX.leadId ? ' · lead marked PRIME' : '')); }
});
var moT = 0;   /* a local DOM watch (no cloud calls): the bar comes back whenever the builder redraws its scope box */
try { var mo = new W.MutationObserver(function(){ if (moT) return; moT = 1; later(function(){ moT = 0; if (D.getElementById('scope-text')) mountBar(); }, 250); }); mo.observe(D.documentElement, { childList: true, subtree: true }); } catch (e) { warn(e); }
W._gcEstFix6 = { preview: preview, requestSubs: requestSubs, fillFromSub: fillFromSub, reprice: reprice, findPrice: findPrice, plansToScope: plansToScope, writeScope: writeScope, accOpen: accOpen, mountBar: mountBar, lines: function(){ return LAST; }, book: myBook };
})(window, document);
