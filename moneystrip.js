/* ============================================================================
   GrayCo — THE JOB'S MONEY STRIP READS RIGHT (patch MONEYSTRIP, owner 12/14).   /moneystrip.js
   Loaded at the end of index.html (tools/patch_MONEYSTRIP.py).

   The owner read "⏳ WAITING FOR APPROVAL $10,500.00" on a job as the job's price ("I don't know what it's for but I know it's
   more than 10k"). That tile is costs (sub bills + expenses) still waiting for a PM / office OK — window._gcCostPending.
   1. The tile says what it is: "⏳ Costs waiting for approval", sub-line "sub bills & expenses not yet approved".
   2. Tap the amount → a panel with each one (who / what, date, amount, kind) and ✅ Approve / ✕ Deny / Open — the same approval
      actions as everywhere else (_gcPmDecideSub for a sub bill, _gcExpApproveHere / _gcApproveExpense / _gcRejectExpense for an
      expense). Approve / Deny only for the people who may decide the job's costs today (Admin, the office, the job's PM — the
      same canSee the strip already uses for Profit); everyone else sees the list and Open. A link opens the 📥 Approvals inbox
      showing only this job.
   3. A "Contract" tile first in the strip: the job's sale amount — signed contract, accepted (signed) estimate, or typed — with
      where it came from on the sub-line. None yet → "Add contract amount" (the contract amount entry the Projects list uses:
      _gcCAmt.camt2.enter — logged, ↩ Undo there), so Profit / Margin can be worked out.
   4. No contract amount → Profit / Margin say "needs contract amount" instead of a bare dash.
   Staff CRM only (the strip is never on the sub / customer portals); nothing here contacts anybody.
   Console: _gcMoneyStrip.state()
   ========================================================================== */
(function (W, D) {
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function money(v){ var x = r2(v); return (x < 0 ? '−' : '') + '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function ts(v){ var t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function day(v){ var t = s(v); if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10); if (+v > 1e11) { try { return new Date(+v).toISOString().slice(0, 10); } catch (e) {} } return ''; }

var WAIT_OLD = '⏳ Waiting for approval', WAIT = '⏳ Costs waiting for approval', WAIT_SUB = 'sub bills & expenses not yet approved';
var NEED = 'needs contract amount', AMBER = '#b45309';

/* ── pure core (the test loads this file in node too) ─────────────────────── */
/* where the contract amount came from: 'signed contract' | 'accepted estimate' | 'typed' */
function sourceOf(p){
  if (!p) return 'typed';
  var f = p.contractFrom && typeof p.contractFrom === 'object' && !p.contractFrom.cleared ? p.contractFrom : null;
  var typed = ts(p.contractTypedAt);
  if (typed && (!f || typed >= ts(f.at))) return 'typed';
  if (f) {
    if (s(f.estId) || /estimate|activated|est/.test(low(f.kind))) return 'accepted estimate';
    if (/typed/.test(low(f.kind))) return 'typed';
    return 'signed contract';
  }
  if (p.contractSetFrom && typeof p.contractSetFrom === 'object' && num(p.contractSetFrom.amount) > 0) return 'accepted estimate';
  if (s(p.contractSignedAt) || /^(signed|executed)$/.test(low(p.contractStatus)) || (p.contractSigned && num(p.contractSigned.amount) > 0)) return 'signed contract';
  return 'typed';
}
/* patch SIGNFIRST: never "signed contract" or "accepted estimate" next to "Not signed yet": one meaning of signed (/signfirst-core.js) */
function srcSay(src, pid){ if (!/signed|accepted/.test(src)) return src; try { var F = W && W._gcSignFirst, r = F && F.papers(pid); if (r && r.ok === false) return 'not signed yet'; } catch (e) {} return src; }
/* the job's contract (sale) amount: { amount, src, cos } — amount 0 = not known yet.
   ktContract = what the job page already counts (contract + approved COs); price = _gcAutoStage.price(p) */
function contractOf(p, ktContract, ktCos, price){
  var k = r2(ktContract), field = r2(p && (p.contract != null && p.contract !== '' ? p.contract : p.contractAmount));
  if (k > 0) return { amount: k, src: sourceOf(p), cos: r2(ktCos) };
  if (price && price.kind === 'signed' && num(price.amount) > 0) return { amount: r2(price.amount), src: 'accepted estimate', cos: 0 };
  if (p && p.estSigned && num(p.estSigned.amount) > 0) return { amount: r2(p.estSigned.amount), src: 'accepted estimate', cos: 0 };
  if (field > 0) return { amount: field, src: sourceOf(p), cos: 0 };
  return { amount: 0, src: '', cos: 0 };
}
function profitOf(amount, spent){
  var a = r2(amount); if (!(a > 0)) return null;
  var pr = r2(a - num(spent));
  return { profit: pr, margin: Math.round(pr / a * 100) };
}
/* the job's customer invoices (paid + unpaid; not drafts, void or sub bills): { total, n, list } */
function invoicedOf(pid, invs){
  var seen = {}, list = [];
  arr(invs).forEach(function(r){
    var id = s(r.id); if (id && seen[id]) return; if (id) seen[id] = 1;
    if (s(r.pid || r.projectId) !== s(pid) || r.deleted === true) return;
    var ty = low(r.type) || 'client'; if (/sub|supplier|vendor/.test(ty)) return;
    if (/void|cancel|deleted|draft|denied|rejected/.test(low(r.status))) return;
    var a = r2(r.amt != null ? r.amt : (r.amount != null ? r.amount : r.total)); if (!(a > 0)) return;
    list.push({ id: id, num: s(r.invNum || r.number || r.num), date: day(r.date || r.sentDate || r.createdAt), amt: a, paid: r.paid === true || /^paid$/.test(low(r.status)) });
  });
  return { total: r2(list.reduce(function(t, x){ return t + x.amt; }, 0)), n: list.length, list: list };
}
/* patch OFFICEINV: what is left to bill on a job, the same everywhere: contract (with its approved change orders), minus what is billed before, minus
   this invoice once (cur; it may already be in the list, or be a draft that does not count yet). Never a negative "left": more billed than the
   contract is `over`, said in words. known = the job has a contract amount. */
function billOf(contract, cos, total, list, cur, paid){
  var id = cur ? s(cur.id) : '', on = id ? arr(list).filter(function(x){ return x.id === id; })[0] : null, now = cur ? r2(cur.amt != null ? cur.amt : cur.amount) : 0;
  var c = r2(contract), before = r2(num(total) - (on ? on.amt : 0)), left = r2(c - before - now), known = c > 0, over = known && left < 0 ? r2(-left) : 0;
  return { known: known, contract: c, cos: r2(cos), before: before, now: now, paid: r2(paid), left: over ? 0 : left, over: over,
    say: over ? money(over) + ' more is billed than the contract' + (r2(cos) ? ' with its approved change orders' : '') + '. A change order that is not approved yet does not count.' : '' };
}
/* patch FINALLEFT: what the CRM may still bill on a job (its draws and the final invoice): the contract with its approved change orders, minus every invoice that is not
   void, drafts too (a draft is billed later). A change order that has its own invoice stays out on both sides (that invoice bills it), a minus paper (less
   work) counts only when the customer has it: then it already comes off what he owes. As a draft it is never sent, so the deduct lowers the next bill instead. An
   invoice for a change order nobody approved counts on neither. left is never below zero.
   → { contract, cos, own (on their own invoices), base (what the draws are shares of), billed, left, over (billed too much: he gets this back) } */
/* a customer's invoice, by the customer's own rule (onesource-core.js); an old or imported one has no type */
function cust(r){ var t = low(r.type); return t ? !/sub|vendor|bill|expense|cost|review/.test(t) && /client|customer|draw|progress|final|invoice/.test(t) : !(r.sub || r.subId || r.vendor); }
/* the customer has it, or gets it back when its work is done (cardsrc.js) */
function hasIt(r){ var st = low(r.status); return r.needsReview !== true && r.reviewHold !== true && (!/draft|pm_review/.test(st) || !!(r.coWait && s(r.coWaitWas) && !/draft/.test(low(r.coWaitWas)))); }
function coYes(v){ v = low(v); return /approv|sign|accept/.test(v) && !/unsign|unapprov|pending|declin|reject|await|wait|need|review|for approval|not |void|cancel|archiv|draft|deleted/.test(v); }   /* as the customer's own total: onesource-core.js contractWith */
/* patch BILLPO: an invoice typed with only the job's PO number (no job picked) is this job's too: without it the job was billed a second time */
function onPo(r, p){ var a = low(r.po || r.autoPO || r.poNumber).replace(/[^a-z0-9]/g, ''); return !s(r.pid || r.projectId) && a.length > 2 && a === low(p && (p.autoPO || p.po)).replace(/[^a-z0-9]/g, ''); }
/* patch SIGNFIRST (owner 12/28: "change orders count after customer signs"): one rule for every total, /signfirst-core.js: signed by the customer, or billed / paid already */
function coIn(x, o){ var R = W && W._gcSignFirstCore; if (!R && typeof require === 'function') { try { R = require('./signfirst-core.js'); } catch (e) { R = null; } } return R ? R.coCounts(x, o) : coYes(x.status); }
function toBill(p, invs, cos){
  var rule = { invs: arr(invs), job: p, cos: arr(cos) };
  var pid = s(p && p.id), seen = {}, ok = [], own = 0, add = 0, billed = 0, c = r2(num(p && p.contract) || num(p && p.contractAmount) || num(p && p.contractAmt)), amt = function(r){ return r2(r.amt != null && r.amt !== '' ? r.amt : r.amount != null ? r.amount : r.total); };
  arr(cos).forEach(function(x){ var id = s(x.id); if (s(x.pid || x.projectId) !== pid || (id && seen['c' + id]) || x.deleted === true || x.archived === true || !coIn(x, rule)) return; if (id) seen['c' + id] = 1; ok.push({ id: id, amt: amt(x), used: false }); if (!x._filed) add += amt(x); });
  var rest = [];
  arr(invs).forEach(function(r){ var id = s(r.id); if (!(s(r.pid || r.projectId) === pid || onPo(r, p)) || (id && seen['i' + id]) || !cust(r) || r.deleted === true || r.archived === true || r._pmDenied === true || /void|deleted|declined|denied|cancel|rejected/.test(low(r.status))) return;
    if (id) seen['i' + id] = 1; if (amt(r) < 0 && !hasIt(r)) return;   /* a minus typed by hand, still a draft: the customer does not have it */
    if (low(r.drawType) !== 'change_order' && !s(r.coId)) { billed += amt(r); return; } if (!(amt(r) > 0) && !hasIt(r)) return;
    var hit = s(r.coId) ? ok.filter(function(x){ return x.id === s(r.coId); })[0] : null; if (hit) { hit.used = true; own += amt(r); } else if (!s(r.coId)) rest.push(amt(r)); });
  rest.forEach(function(a){ var hit = ok.filter(function(x){ return !x.used && Math.abs(x.amt - a) < 1; })[0]; if (hit) { hit.used = true; own += a; } });
  var base = c > 0 ? Math.max(0, r2(c + add - own)) : 0;
  return { contract: c, cos: r2(add), own: r2(own), base: base, billed: r2(billed), left: Math.max(0, r2(base - billed)), over: c > 0 ? Math.max(0, r2(billed - base)) : 0 };
}
var core = { toBill: toBill, billOf: billOf, invoicedOf: invoicedOf, sourceOf: sourceOf, contractOf: contractOf, profitOf: profitOf, WAIT: WAIT, WAIT_SUB: WAIT_SUB, NEED: NEED };
if (!W || !D) { if (typeof module !== 'undefined') module.exports = core; return; }
if (W._gcMoneyStrip) return;

var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function crm(){ return W._crm || {}; }
function warn(e){ try { console.warn('[GC MONEYSTRIP]', e && e.message || e); } catch (x) {} }
function projById(id){ return arr(crm().projects).filter(function(p){ return s(p.id) === s(id); })[0] || null; }
function toast(m){
  try { if (typeof W.showToast === 'function') { W.showToast(m); return; } } catch (e) {}
  try { if (typeof W._toast === 'function') { W._toast(m); return; } } catch (e) {}
  try { var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.setAttribute('data-gc-ms-toast', '1'); t.textContent = m;
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483600;background:#1f2937;color:#fff;padding:10px 16px;border-radius:10px;font:600 13px system-ui,sans-serif;max-width:92vw;box-shadow:0 6px 20px rgba(0,0,0,.25)';
    D.body.appendChild(t); later(function(){ t.remove(); }, 3500); } catch (e) {}
}
/* never on a sub / customer screen (the strip lives in the staff CRM only; belt and braces) */
function outsider(){ try { var r = W._gcRP && W._gcRP.role ? low(W._gcRP.role()) : ''; return /^(sub|subcontractor|customer|client|vendor)/.test(r); } catch (e) { return false; } }

var S = { can: {}, done: {}, deny: '', note: '', err: '', pid: '', wraps: 0, opened: 0, acted: [] };

/* ── the waiting rows, with their date / what ── */
function rowsOf(pid){
  var base = null; try { base = typeof W._gcCostPending === 'function' ? W._gcCostPending(pid) : null; } catch (e) { warn(e); }
  if (!base) return { total: 0, rows: [] };
  var ex = {}, iv = {};
  arr(crm().expenses).forEach(function(e){ var id = s(e.id || e._id); if (id) ex[id] = e; });
  arr(crm().invoices).concat(arr(crm().invs)).forEach(function(r){ var id = s(r.id); if (id && !iv[id]) iv[id] = r; });
  var rows = arr(base.rows).map(function(r){
    var sub = r.kind === 'sub invoice', rec = sub ? (iv[r.id] || {}) : (ex[r.id] || {});
    var subId = sub ? r.id : s(rec.subInvId);
    var what = sub ? s(rec.desc || rec.description || (rec.invNum ? 'Invoice #' + rec.invNum : '')) : s(rec.desc || rec.description || rec.category || rec.cat);
    return { id: r.id, subId: subId, kind: sub || subId ? 'sub' : 'exp', kindL: sub || subId ? 'Sub bill' : 'Expense', who: r.who || s(rec.sub || rec.vendor || rec.payee) || (sub ? 'Sub' : 'Vendor'),
      what: what, date: day(rec.recvDate || rec.date || rec.invDate || rec.enteredAt || rec.createdAt), amt: r.amt };
  });
  return { total: base.total, rows: rows };
}

/* ── the strip ── */
function R(){ return W.React && typeof W.React.createElement === 'function' ? W.React : null; }
var LINK = { background: 'none', border: 'none', padding: 0, margin: 0, font: 'inherit', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline', textDecorationStyle: 'dotted', textUnderlineOffset: 3 };
function waitV(pid, txt){
  var r = R(); if (!r) return txt;
  return r.createElement('button', { type: 'button', 'data-gc-ms': 'wait', title: 'See each bill / expense — approve, deny or open it', style: Object.assign({}, LINK, { color: AMBER, fontSize: 15 }),
    onClick: function(ev){ try { ev.stopPropagation(); ev.preventDefault(); } catch (x) {} openPanel(pid); } }, txt + ' ›');
}
function addV(pid){
  var r = R(); if (!r) return 'Not set';
  return r.createElement('button', { type: 'button', 'data-gc-ms': 'addcontract', title: 'Type the contract (sale) amount — Profit and Margin are worked out from it',
    style: { background: '#fff', color: '#166534', border: '1px solid #86efac', borderRadius: 7, padding: '3px 8px', font: 'inherit', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'normal' },
    onClick: function(ev){ try { ev.stopPropagation(); ev.preventDefault(); } catch (x) {} openContract(pid); } }, '＋ Add contract amount');
}
function amtV(pid, txt){
  var r = R(); if (!r) return txt;
  return r.createElement('button', { type: 'button', 'data-gc-ms': 'savecontract', title: 'Accepted estimate — tap to save it as the contract amount', style: Object.assign({}, LINK, { color: '#166534', fontSize: 15 }),
    onClick: function(ev){ try { ev.stopPropagation(); ev.preventDefault(); } catch (x) {} openContract(pid); } }, txt + ' ›');
}
function needV(){ var r = R(); return r ? r.createElement('span', { 'data-gc-ms': 'need', style: { fontSize: 11, fontWeight: 600, color: AMBER } }, NEED) : NEED; }
var CON_RE = /^Contract( \+ COs)?(\s*\(.*\))?$|^Contract \/ Bid$/;

function fix(t, j, kt, ue, u, canSee){
  if (!Array.isArray(t) || !j || !j.id || outsider()) return t;
  kt = kt || {}; var p = projById(j.id) || j, pid = s(j.id), fmt = typeof ue === 'function' ? ue : money;
  S.can[pid] = canSee !== false && !!canSee;
  /* 1 · the waiting tile says what it is */
  var wi = -1; t.forEach(function(x, i){ if (x && (x.l === WAIT_OLD || x.l === WAIT) && wi < 0) wi = i; });
  if (wi >= 0) {
    var pend = rowsOf(pid), amt = pend.total > 0 ? fmt(pend.total) : (typeof t[wi].v === 'string' ? t[wi].v : '');
    t[wi] = { l: WAIT, v: waitV(pid, amt), h: WAIT_SUB, c: AMBER, gcMS: 'wait' };
    t = t.filter(function(x, i){ return i === wi || !(x && (x.l === WAIT_OLD || x.l === WAIT)); });
  }
  /* 3 · the contract first */
  if (!t.some(function(x){ return x && x.gcMS === 'contract'; })) {
    var pipe = false; try { pipe = typeof W._gcIsPipelineJob === 'function' && W._gcIsPipelineJob(p); } catch (e) {}
    var price = null; try { price = W._gcAutoStage && W._gcAutoStage.price ? W._gcAutoStage.price(p) : null; } catch (e) {}
    var c = contractOf(p, kt.contract, kt.cos, price);
    var unsigned = null;
    if (c.amount > 0 || !pipe) {
      t = t.filter(function(x){ if (x && !x.gcMS && CON_RE.test(s(x.l))) { if (x.l === 'Contract / Bid' && price && price.kind === 'estimate') unsigned = x.v; return false; } return true; });
      var inv = invoicedOf(pid, arr(crm().invoices).concat(arr(crm().invs))), saved = r2(kt.contract) > 0 || r2(p.contract != null && p.contract !== '' ? p.contract : p.contractAmount) > 0;
      var tile = c.amount > 0
        ? { l: 'Contract', v: (!saved && S.can[pid]) ? amtV(pid, fmt(c.amount)) : fmt(c.amount), h: srcSay(c.src, pid) + (c.cos > 0 ? ' · incl. ' + fmt(c.cos) + ' COs' : '') + (!saved ? ' · not saved as the contract yet' : ''), gcMS: 'contract' }
        : { l: 'Contract', v: S.can[pid] ? addV(pid) : 'Not set', h: inv.total > 0 ? 'invoiced so far ' + fmt(inv.total) + ' (' + inv.n + ' invoice' + (inv.n === 1 ? '' : 's') + ')' : unsigned && typeof unsigned === 'string' ? 'estimate ' + unsigned + ' not signed' : 'not entered yet', c: S.can[pid] ? undefined : AMBER, gcMS: 'contract' };
      t.unshift(tile);
    }
    /* 4 · Profit / Margin */
    var grn = (u && u.grn) || '#16a34a', red = (u && u.red) || '#dc2626';
    var pm = c.src === 'accepted estimate' && !(r2(kt.contract) > 0) ? profitOf(c.amount, kt.spent) : null;
    t = t.map(function(x){
      if (!x || (x.l !== 'Profit' && x.l !== 'Margin')) return x;
      if (!(c.amount > 0)) return { l: x.l, v: needV(), gcMS: 'need' };
      if (pm && (x.v === '—' || x.v === '-' || !x.v)) return x.l === 'Profit' ? { l: 'Profit', v: fmt(pm.profit), c: pm.profit >= 0 ? grn : red, h: 'on the accepted estimate' } : { l: 'Margin', v: pm.margin + '%', h: 'on the accepted estimate' };
      return x;
    });
  }
  /* patch ONESOURCE: the job's 🧮 Data check tile (portal ↔ CRM, money) — /onesource.js; the people who may see the job's money */
  try { if (S.can[pid] && W._gcOneSrc && !t.some(function(x){ return x && x.gcMS === 'onesrc'; })) { var os = W._gcOneSrc.tile(p); if (os) t.push(os); } } catch (e) { warn(e); }
  return t;
}

/* the wrapper stays the outermost one (a strip wrapper added later is wrapped again; fix() is idempotent) */
var MINE = null;
function install(){
  var f = W._gcJobMoneyTiles; if (typeof f !== 'function') return false; if (f === MINE) return true;
  var w = function(j, kt, ue, u, canSee){ var t = f.apply(this, arguments); try { t = fix(t, j, kt, ue, u, canSee); } catch (e) { warn(e); } return t; };
  for (var k in f) { if (k.slice(0, 2) === '__') w[k] = f[k]; }   /* TILEDUP: the inner wrappers' markers stay visible */
  w.__gcMS = true; MINE = w; W._gcJobMoneyTiles = w; S.wraps++; return true;
}
(function tick(n){ try { install(); } catch (e) { warn(e); } if (n < 90) later(function(){ tick(n + 1); }, 1000); })(0);   /* this page only, for the first 90 s; no cloud request */
try { W.addEventListener('gc-sync-updated', function(){ install(); }); } catch (e) {}

/* ── shared modal bits ── */
function css(){
  if (D.getElementById('gc-ms-css')) return;
  var st = D.createElement('style'); st.id = 'gc-ms-css';
  st.textContent = [
    '.gc-ms-ov{position:fixed;inset:0;z-index:2147483200;background:rgba(17,24,39,.45);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font:14px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111827}',
    '.gc-ms-w{background:#fff;border-radius:12px;width:100%;max-width:620px;max-height:calc(100vh - 32px);overflow-y:auto;box-shadow:0 10px 40px rgba(0,0,0,.25);box-sizing:border-box;padding:16px}',
    '.gc-ms-w h3{margin:0;font-size:17px;flex:1;min-width:0}.gc-ms-top{display:flex;align-items:flex-start;gap:10px}',
    '.gc-ms-sub{color:#4b5563;font-size:13px;margin:4px 0 12px}',
    '.gc-ms-row{border:1px solid #e5e7eb;border-left:4px solid #f59e0b;border-radius:9px;padding:10px 11px;margin-bottom:8px}',
    '.gc-ms-row.ok{border-left-color:#16a34a;opacity:.75}.gc-ms-row.no{border-left-color:#9ca3af;opacity:.75}',
    '.gc-ms-l1{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}.gc-ms-who{font-weight:700;flex:1;min-width:140px;word-break:break-word}.gc-ms-amt{font-weight:800}',
    '.gc-ms-l2{color:#4b5563;font-size:12.5px;margin-top:2px;word-break:break-word}.gc-ms-k{display:inline-block;background:#f3f4f6;border-radius:6px;padding:0 6px;font-weight:700;font-size:11.5px;color:#374151;margin-right:4px}',
    '.gc-ms-bs{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}',
    '.gc-ms-b{border:1px solid #d1d5db;background:#fff;color:#111827;border-radius:8px;padding:7px 12px;font:inherit;font-weight:700;font-size:13px;cursor:pointer;min-height:36px}',
    '.gc-ms-b.go{background:#166534;border-color:#166534;color:#fff}.gc-ms-b.no{color:#b91c1c;border-color:#fca5a5}',
    '.gc-ms-in{border:1px solid #d1d5db;border-radius:8px;padding:8px 10px;font:inherit;width:100%;box-sizing:border-box;margin-top:6px;color:#111827;background:#fff}',
    '.gc-ms-foot{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px;border-top:1px solid #f3f4f6;padding-top:10px}',
    '.gc-ms-tot{flex:1;min-width:160px;font-size:13px;color:#4b5563}.gc-ms-err{color:#b91c1c;font-size:12.5px;margin-top:6px}',
    '@media(max-width:600px){.gc-ms-ov{align-items:flex-end;padding:0}.gc-ms-w{border-radius:14px 14px 0 0;max-height:88vh}}'
  ].join('');
  D.head.appendChild(st);
}
function overlay(id){
  css(); var old = D.getElementById(id); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = id; ov.className = 'gc-ms-ov'; ov.setAttribute('data-gc-keep', '1');
  ov.addEventListener('click', function(ev){ if (ev.target === ov) ov.remove(); });
  D.body.appendChild(ov); return ov;
}
function closeAll(){ ['gc-ms-pend', 'gc-ms-camt'].forEach(function(id){ var el = D.getElementById(id); if (el) el.remove(); }); }
try { D.addEventListener('keydown', function(ev){ if (ev.key === 'Escape') closeAll(); }); } catch (e) {}

/* ── 2 · the waiting panel ── */
function openPanel(pid){
  S.pid = s(pid); S.deny = ''; S.note = ''; S.err = ''; S.opened++;
  var ov = overlay('gc-ms-pend');
  ov.addEventListener('click', onPanel);
  ov.addEventListener('input', function(ev){ if (ev.target && ev.target.hasAttribute('data-ms-note')) S.note = ev.target.value; });
  paintPanel();
}
function paintPanel(){
  var ov = D.getElementById('gc-ms-pend'); if (!ov) return;
  var pid = S.pid, p = projById(pid) || { id: pid }, can = !!S.can[pid], P = rowsOf(pid);
  var shown = P.rows.slice(), seen = {};
  shown.forEach(function(r){ seen[r.id] = 1; });
  Object.keys(S.done).forEach(function(id){ var d = S.done[id]; if (d.pid === pid && !seen[id]) shown.push(Object.assign({}, d.row, { decided: d.how })); });
  var h = '<div class="gc-ms-w" role="dialog" aria-label="Costs waiting for approval"><div class="gc-ms-top"><h3>⏳ Costs waiting for approval</h3><button type="button" class="gc-ms-b" data-ms="close">Close</button></div>';
  h += '<div class="gc-ms-sub">' + esc(p.name || 'This job') + ' — sub bills and expenses someone sent in that are <b>not approved yet</b>. They are not in Spent, Profit or Margin until approved. This is <b>not</b> the job’s price.</div>';
  if (!shown.length) h += '<div class="gc-ms-sub">✅ Nothing waiting on this job.</div>';
  shown.forEach(function(r){
    var dec = r.decided || (S.done[r.id] && S.done[r.id].how) || '';
    h += '<div class="gc-ms-row' + (dec === 'approved' ? ' ok' : dec === 'denied' ? ' no' : '') + '" data-ms-row="' + esc(r.id) + '"><div class="gc-ms-l1"><span class="gc-ms-who">' + esc(r.who) + '</span><span class="gc-ms-amt">' + esc(money(r.amt)) + '</span></div>';
    h += '<div class="gc-ms-l2"><span class="gc-ms-k">' + esc(r.kindL) + '</span>' + esc(r.what || '') + (r.date ? (r.what ? ' · ' : '') + esc(r.date) : '') + '</div>';
    if (dec) h += '<div class="gc-ms-l2" style="font-weight:700;color:' + (dec === 'approved' ? '#166534' : '#4b5563') + '">' + (dec === 'approved' ? '✓ Approved — now in Spent' : '✕ Denied — sent back') + '</div>';
    else if (S.deny === r.id) {
      h += '<input class="gc-ms-in" data-ms-note type="text" maxlength="300" placeholder="Why not? (goes back to who sent it)" value="' + esc(S.note) + '">';
      h += '<div class="gc-ms-bs"><button type="button" class="gc-ms-b no" data-ms="denygo" data-id="' + esc(r.id) + '">✕ Deny it</button><button type="button" class="gc-ms-b" data-ms="denyx">Cancel</button></div>';
    } else {
      h += '<div class="gc-ms-bs">' + (can ? '<button type="button" class="gc-ms-b go" data-ms="ok" data-id="' + esc(r.id) + '">✅ Approve</button><button type="button" class="gc-ms-b no" data-ms="deny" data-id="' + esc(r.id) + '">✕ Deny</button>' : '')
        + '<button type="button" class="gc-ms-b" data-ms="open" data-id="' + esc(r.id) + '">Open</button></div>';
    }
    h += '</div>';
  });
  if (S.err) h += '<div class="gc-ms-err">' + esc(S.err) + '</div>';
  h += '<div class="gc-ms-foot"><span class="gc-ms-tot">' + (P.rows.length ? P.rows.length + ' waiting · ' + esc(money(P.total)) : 'Nothing waiting') + (can ? '' : '<br>The job’s PM or the office approves these.') + '</span>'
    + '<button type="button" class="gc-ms-b" data-ms="inbox">📥 Approvals inbox — this job</button></div></div>';
  ov.innerHTML = h;
  var inp = ov.querySelector('[data-ms-note]'); if (inp) { try { inp.focus(); } catch (e) {} }
}
function rowById(id){ var r = rowsOf(S.pid).rows.filter(function(x){ return x.id === id; })[0]; return r || null; }
function settled(r, how){
  S.done[r.id] = { how: how, pid: S.pid, row: r, at: new Date().toISOString() }; S.acted.push({ id: r.id, how: how });
  try { W.dispatchEvent(new Event('gc-approvals-changed')); } catch (e) {}
  try { if (W.__GC_REFRESH_UI__) later(W.__GC_REFRESH_UI__, 150); } catch (e) {}
  paintPanel(); later(paintPanel, 1700);   /* the cost gate reads the approval lists again after 1.5 s */
}
function approve(r){
  if (!S.can[S.pid]) { S.err = 'The job’s PM or the office approves these.'; return paintPanel(); }
  try {
    if (r.kind === 'sub') {
      if (typeof W._gcPmDecideSub !== 'function') throw new Error('Reload the page and try again.');
      W._gcPmDecideSub(r.subId || r.id, true);
    } else if (typeof W._gcExpApproveHere === 'function') {
      if (W._gcExpApproveHere(r.id, null) === false && D.querySelector('.gc-aip-pick')) throw new Error('Pick the job in Accounting → To Match first.');
    } else if (typeof W._gcApproveExpense === 'function') W._gcApproveExpense(r.id);
    else throw new Error('Reload the page and try again.');
  } catch (e) { S.err = 'Not approved: ' + (e && e.message || e); return paintPanel(); }
  S.err = ''; toast('✅ Approved — ' + r.who + ' ' + money(r.amt) + ' is in Spent now'); settled(r, 'approved');
}
function deny(r, note){
  if (!S.can[S.pid]) { S.err = 'The job’s PM or the office approves these.'; return paintPanel(); }
  try {
    if (r.kind === 'sub') { if (typeof W._gcPmDecideSub !== 'function') throw new Error('Reload the page and try again.'); W._gcPmDecideSub(r.subId || r.id, false, note); }
    else if (typeof W._gcRejectExpense === 'function') W._gcRejectExpense(r.id, note);
    else throw new Error('Reload the page and try again.');
  } catch (e) { S.err = 'Not denied: ' + (e && e.message || e); return paintPanel(); }
  S.err = ''; S.deny = ''; S.note = ''; toast('✕ Denied — ' + r.who + ' ' + money(r.amt)); settled(r, 'denied');
}
/* Open: the approval itself (📋 Approvals deep link #apx=<key>), else its own approval screen */
function openRow(r){
  var key = '';
  try {
    if (W._gcAPX && W._gcAPX.rows) {
      var want = r.kind === 'sub' ? 'sub:' + (r.subId || r.id) : '';
      W._gcAPX.rows().some(function(x){ var k = s(x.key).replace(/#\d+$/, ''); if ((want && k === want) || (!want && k.indexOf(r.id) >= 0)) { key = s(x.key); return true; } return false; });
    }
  } catch (e) { warn(e); }
  closeAll();
  if (key) { try { location.hash = '#apx=' + encodeURIComponent(key); } catch (e) {} return; }
  var fn = r.kind === 'sub' ? W._gcOpenSubApprovals : W._gcOpenExpenseApprovals;
  if (typeof fn === 'function') { try { fn(); } catch (e) { warn(e); } return; }
  try { location.hash = '#apx=mine'; } catch (e) {}
}
function openInbox(){
  var pid = S.pid, p = projById(pid) || {}, rows = rowsOf(pid).rows, keys = [], ids = [];
  rows.forEach(function(r){ ids.push(r.id); if (r.subId) { ids.push(r.subId); keys.push('sub:' + r.subId); } if (r.kind === 'exp') keys.push('exp:' + r.id); });
  closeAll();
  if (W._gcInbox && typeof W._gcInbox.open === 'function') { W._gcInbox.open('', { job: { pid: pid, name: s(p.name), keys: keys, ids: ids } }); return; }
  if (W._gcAPX && W._gcAPX.open) { W._gcAPX.open(''); return; }
  try { location.hash = '#apx=mine'; } catch (e) {}
}
function onPanel(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-ms]') : null; if (!b) return;
  var a = b.getAttribute('data-ms'), id = b.getAttribute('data-id') || '', r = id ? rowById(id) : null;
  if (a === 'close') return closeAll();
  if (a === 'inbox') return openInbox();
  if (a === 'denyx') { S.deny = ''; S.note = ''; return paintPanel(); }
  if (id && !r) { S.err = 'That one is not waiting any more.'; return paintPanel(); }
  if (a === 'ok') return approve(r);
  if (a === 'deny') { S.deny = id; S.note = ''; S.err = ''; return paintPanel(); }
  if (a === 'denygo') return deny(r, s(S.note).slice(0, 300));
  if (a === 'open') return openRow(r);
}

/* ── 3 · add the contract amount (the Projects list's contract amount entry: logged, ↩ Undo there) ── */
function acceptedOf(p){
  var pr = null; try { pr = W._gcAutoStage && W._gcAutoStage.price ? W._gcAutoStage.price(p) : null; } catch (e) {}
  if (pr && pr.kind === 'signed' && num(pr.amount) > 0) return r2(pr.amount);
  if (p && p.estSigned && num(p.estSigned.amount) > 0) return r2(p.estSigned.amount);
  return 0;
}
function openContract(pid){
  var p = projById(pid) || { id: pid }, ov = overlay('gc-ms-camt');
  var inv = invoicedOf(pid, arr(crm().invoices).concat(arr(crm().invs))), est = acceptedOf(p), sug = '';
  if (inv.total > 0) sug += '<button type="button" class="gc-ms-b" data-mc="use" data-v="' + inv.total + '" data-why="invoiced so far">Use invoiced so far ' + esc(money(inv.total)) + ' (' + inv.n + ' invoice' + (inv.n === 1 ? '' : 's') + ')</button>';
  if (est > 0) sug += '<button type="button" class="gc-ms-b" data-mc="use" data-v="' + est + '" data-why="accepted estimate">Use accepted estimate ' + esc(money(est)) + '</button>';
  ov.innerHTML = '<div class="gc-ms-w" role="dialog" aria-label="Contract amount" style="max-width:420px"><div class="gc-ms-top"><h3>Contract amount</h3><button type="button" class="gc-ms-b" data-mc="x">Close</button></div>'
    + '<div class="gc-ms-sub">' + esc(p.name || 'This job') + ' — what the customer agreed to pay (the signed contract or accepted estimate). Profit and Margin are worked out from it. Logged with your name; ↩ Undo on the Projects list.</div>'
    + (sug ? '<div class="gc-ms-l2" style="margin-bottom:2px">Fill it from what is on the job (you still check it and tap Save):</div><div class="gc-ms-bs" data-mc-sug>' + sug + '</div>' : '')
    + '<input class="gc-ms-in" data-mc-amt type="text" inputmode="decimal" placeholder="Enter amount, e.g. 18500" aria-label="Contract amount">'
    + '<div class="gc-ms-err" data-mc-err></div><div class="gc-ms-bs"><button type="button" class="gc-ms-b go" data-mc="save">Save contract amount</button><button type="button" class="gc-ms-b" data-mc="x">Cancel</button></div></div>';
  var inp = ov.querySelector('[data-mc-amt]'), err = ov.querySelector('[data-mc-err]');
  try { inp.focus(); } catch (e) {}
  var save = function(){
    var v = r2(inp.value);
    if (!(v > 0)) { err.textContent = 'Enter the amount from the contract (numbers only).'; try { inp.focus(); } catch (e) {} return; }
    var f = W._gcCAmt && W._gcCAmt.camt2 && W._gcCAmt.camt2.enter;
    if (typeof f !== 'function') { err.textContent = 'Reload the page and try again.'; return; }
    err.textContent = 'Saving…';
    Promise.resolve(f(String(pid), '', v)).then(function(ok){
      if (!ok) { err.textContent = 'Not saved — only the office, a PM or an admin can set it, and not on a closed job.'; return; }
      ov.remove(); toast('Contract ' + money(v) + ' saved — Profit and Margin use it now');
      try { if (W.__GC_REFRESH_UI__) later(W.__GC_REFRESH_UI__, 150); } catch (e) {}
    }, function(e){ err.textContent = 'Not saved: ' + s(e && e.message || e); });
  };
  ov.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest ? ev.target.closest('[data-mc]') : null; if (!b) return; var a = b.getAttribute('data-mc'); if (a === 'x') return ov.remove();
    if (a === 'use') { inp.value = b.getAttribute('data-v'); err.style.color = '#374151'; err.textContent = 'Save ' + money(b.getAttribute('data-v')) + ' (' + b.getAttribute('data-why') + ') as the contract? Check it, then tap Save.'; try { inp.focus(); } catch (e) {} return; }
    err.style.color = ''; save(); });
  inp.addEventListener('keydown', function(ev){ if (ev.key === 'Enter') save(); });
}

function bill(p, o){
  o = o || {}; p = p && typeof p === 'object' ? p : projById(p); if (!p || !p.id) return billOf(0, 0, 0, [], null, 0);
  var l = invoicedOf(p.id, arr(o.invs).concat(arr(crm().invoices), arr(crm().invs))), f = function(n){ try { return typeof W[n] === 'function' ? num(W[n](p.id)) : 0; } catch (e) { warn(e); return 0; } };
  return billOf(f('_gcContractWithCOs') || num(p.contract), f('_gcApprovedCOs'), l.total, l.list, o.cur, f('_gcJobCollected'));
}
W._gcMoneyStrip = { core: core, bill: bill, toBill: function(p, o){ o = o || {}; return toBill(p, arr(o.invs || crm().invoices), arr(crm().changeOrders)); }, money: money, invoiced: function(pid){ return invoicedOf(pid, arr(crm().invoices).concat(arr(crm().invs))); }, fix: fix, rows: rowsOf, open: openPanel, contract: openContract, install: install,
  state: function(){ return { wraps: S.wraps, opened: S.opened, acted: S.acted.slice(-20), outermost: W._gcJobMoneyTiles === MINE }; } };
try { console.log('[GC] 💵 Job money strip (patch MONEYSTRIP): Contract first · costs waiting for approval → tap to approve — _gcMoneyStrip.state()'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
