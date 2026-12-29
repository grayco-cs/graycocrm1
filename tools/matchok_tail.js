<script id="gc-patch-matchok-screen">
/*__GC_PATCH_MATCHOK__ (owner 12/8: "Accounting is a little confusing for office. Make it easier to use. Her biggest thing is matching invoices
  to jobs, approving CRM matches, and making sure our P&L is correct. CRM should do it but office will approve things that have questions —
  no guessing to match." · QuickBooks is ONE file with classes Construction / Mitigation / Environmental · reports accrual).
  ✅ MATCH & APPROVE — one screen in Accounting (desktop; tabs, no pop-ups, light colors) for the office and the owners (by role, never a name):
    1. QUESTIONS — every item that needs a person's answer, from all the old lists in one feed: CRM bills and costs with no job (card
       charges, receipts, sub / supplier bills, QuickBooks costs — QuickBooks is fact for amounts, never for jobs), Accounting → Needs a
       match (QuickBooks upload rows, supplier statement lines, A/R checks), 📥 Needs a job (e-mailed bills, receipts, invoices, sub
       invoices). Each card: the question in plain words, the evidence (source, vendor, date, amount, memo, address, PO, the file), the
       likely jobs with why (none picked), the effect on that job's profit, and one tap: ✓ Approve · Pick another job (search) · Split
       across jobs (must add up to the cent) · Not a job cost (category) · Skip for now. "Remember this" (unticked) makes a rule.
    2. DONE BY THE CRM — what the CRM filed by itself lately (a job number / PO, an exact invoice #, a remembered rule), with the reason;
       ↩ Undo makes it a question again (kept for good: the decisions ledger, patch ACCTSTICK).
    3. RULES — the remembered rules (vendor + words / address on it → job), used how often, Off / Archive (never deleted).
    5. WRONG JOB? (patch QBJOB, owner 12/28) — "Invoices that look like they are on the wrong job": imported records whose own text names
       another place than their job, that sit on a pipeline job, or that only the customer's name put there. Read-only: nothing moves by
       itself; a person presses one row, or ticks some; every move has ↩ Undo; never a job a person picked. Worked out when the tab opens.
    4. P&L CHECK — what makes the P&L uncertain now, per company (QuickBooks class) and in total; "P&L is clean" when all zero.
  The rule itself: netlify/functions/_lib/matchok.js (window._gcMatchOk). Records: gc_kv gc_match_rules (rules + settings) · gc_match_log
  (every answer). Writes to the money lists go through the decisions ledger (window._gcDecide) and the lists' own save, so another
  computer's older copy cannot undo an answer. Nothing reaches the cloud on a timer: the two keys are read when the screen opens (at most
  once a minute). Owner-only items (owner pay, draws, bank, payroll) never show to the office.
  API: window._gcMatchOkUI = { open(tab), close(), questions(), answer(id, action, arg), done(), undoDone(id), rules(), setRule(id, ch), pnl(), state } */
(function(W, D){
'use strict';
if (W.__GC_PATCH_MATCHOK__) return; W.__GC_PATCH_MATCHOK__ = true;
var MO = W._gcMatchOk; if (!MO || !D) return;
var ST = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); };
var SI = function(f, ms){ return (W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval).call(W, f, ms); };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return MO.money(n); }
function usd0(n){ var v = Math.round(num(n)); return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US'); }
function nowIso(){ return new Date().toISOString(); }
function p2(n){ return ('0' + n).slice(-2); }
function ymd(d){ return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
function today(){ return ymd(new Date()); }
function day(v){ var m = /(\d{4}-\d\d-\d\d)/.exec(s(v)); return m ? m[1] : ''; }
function lsGet(k){ try { return W.localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v){ try { W.localStorage.setItem(k, v); } catch (e) {} }
function jget(k, d){ try { var v = JSON.parse(lsGet(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
function crm(){ return W._crm || {}; }
function invoices(){ var a = arr(crm().invs); return a.length ? a : arr(crm().invoices); }
function projects(){ return arr(crm().projects).filter(function(p){ return !p.deleted; }); }
var PJ = { n: -1, m: {} };
function proj(pid){ var L = projects(); if (PJ.n !== L.length || PJ.src !== crm().projects) { PJ = { n: L.length, src: crm().projects, m: {} }; L.forEach(function(p){ PJ.m[s(p.id)] = p; }); } return PJ.m[s(pid)] || null; }
function jobLabel(pid){ var p = proj(pid); return p ? s(p.name) + (s(p.autoPO || p.po) ? ' (' + s(p.autoPO || p.po) + ')' : '') : ''; }
function me(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u) return u; } } catch (e) {} return jget('grayco_user', {}) || {}; }
function myName(){ var u = me(); return s(u.name) || s(u.email).split('@')[0] || 'office'; }
function userKey(){ var e = ''; try { e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (x) {} return e || low(me().email) || 'me'; }
function viewingAs(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
/* who: the office and the owners — the accounting roles, as Accounting's own doors (never a name) */
function isOwner(){ if (viewingAs()) return false; try { if (typeof W.__gcAuthIsAdmin === 'function') return !!W.__gcAuthIsAdmin(); } catch (e) {} return /^(admin|owner)/i.test(s(me().role)); }
function canUse(){
  if (viewingAs()) return false;
  if (isOwner()) return true;
  try { if (W._gcAcctSimple && W._gcAcctSimple.canUse && W._gcAcctSimple.canUse()) return true; } catch (e) {}
  try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {}
  return /^(office|bookkeep|account)/i.test(s(me().role));
}
/* owner-only money: owner pay / draws, payroll, bank transfers, loans — never on the office's screen */
var OWNER_RE = /\b(owner'?s?\s*(pay|draw|distribution|comp)|draws?\b|distribution|shareholder|officer\s*comp|payroll|wages?|salar(y|ies)|bank\s*transfer|transfer\s*to\s*(savings|checking)|loan\s*payment|owner\s*equity)\b/i;
function ownerOnly(r){ if (!r) return false; if (r.ownerOnly === true || r.private === true || r.adminOnly === true) return true; return OWNER_RE.test(s(r.category) + ' ' + s(r.cat) + ' ' + s(r.account) + ' ' + s(r.qbAccount) + ' ' + s(r.type)); }

/* ── gc_kv (the tests swap in window._gcOT_kv, like ACCTSIMPLE / QBCSV) ── */
function sbBase(){ return s(lsGet('grayco_sb_url') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function authHdr(k){ var h = { apikey: k }; try { var t = W.__GC_AUTH__ && W.__GC_AUTH__.token && W.__GC_AUTH__.token(); if (t) h.Authorization = 'Bearer ' + t; } catch (e) {} return h; }
function kvGet(key){
  if (W._gcOT_kv) return Promise.resolve(W._gcOT_kv.get(key));
  var k = s(lsGet('grayco_sb_key')); if (!k || !W.fetch) return Promise.resolve(undefined);
  return W.fetch(sbBase() + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&select=value', { headers: authHdr(k), cache: 'no-store' })
    .then(function(r){ return r && r.ok ? r.json() : undefined; }).then(function(rows){ if (!Array.isArray(rows)) return undefined; var v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }, function(){ return undefined; });
}
function kvPut(key, value){
  if (W._gcOT_kv) { W._gcOT_kv.put(key, value); return Promise.resolve(true); }
  var k = s(lsGet('grayco_sb_key')); if (!k || !W.fetch) return Promise.resolve(false);
  return W.fetch(sbBase() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: Object.assign(authHdr(k), { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({ key: key, value: value, updated_at: nowIso() }) }).then(function(r){ return !!(r && r.ok); }, function(){ return false; });
}
/* rules + settings + the answer log: merged by id, the newer item wins (never a whole-list overwrite) */
var KEYS = { rules: 'gc_match_rules', log: 'gc_match_log' };
var S = { rules: {}, log: {}, at: 0, tried: 0, loading: null };
function newer(a, b){ return s(a && (a.upd || a.at)) >= s(b && (b.upd || b.at)) ? a : b; }
function mergeMap(mine, theirs){ var o = Object.assign({}, obj(theirs)); Object.keys(obj(mine)).forEach(function(k){ o[k] = o[k] ? newer(mine[k], o[k]) : mine[k]; }); return o; }
function trim(m, n){ var ks = Object.keys(m); if (ks.length <= n) return m; ks.sort(function(a, b){ return s(m[b].at) < s(m[a].at) ? -1 : 1; }); var o = {}; ks.slice(0, n).forEach(function(k){ o[k] = m[k]; }); return o; }
function loadLocal(){ var v = jget('gc_matchok_cache', null); if (v) { S.rules = obj(v.rules); S.log = obj(v.log); } MO.setRules(S.rules); }
function saveLocal(){ lsSet('gc_matchok_cache', JSON.stringify({ rules: S.rules, log: trim(S.log, 300) })); MO.setRules(S.rules); }
function pull(force){
  if (S.loading) return S.loading;
  if (!force && ((S.at && Date.now() - S.at < 60000) || (S.tried && Date.now() - S.tried < 60000))) return Promise.resolve(S);
  S.tried = Date.now();
  S.loading = Promise.all([kvGet(KEYS.rules), kvGet(KEYS.log)]).then(function(r){
    S.rules = mergeMap(S.rules, obj(r[0]).items); S.log = mergeMap(S.log, obj(r[1]).items); S.at = Date.now(); S.loading = null; saveLocal(); return S;
  }, function(){ S.loading = null; return S; });
  return S.loading;
}
function push(which, changed){
  S[which] = Object.assign({}, S[which], changed); saveLocal();
  return kvGet(KEYS[which]).then(function(cur){ var m = mergeMap(S[which], obj(cur).items); S[which] = m; saveLocal(); return kvPut(KEYS[which], { items: which === 'log' ? trim(m, 3000) : m, at: nowIso() }); });
}
loadLocal();
function cfg(){ return obj(S.rules.__cfg); }
function sinceDay(){ var d = day(cfg().since); if (d) return d; var t = new Date(Date.now() - 90 * 864e5); return ymd(t); }
function logIt(e){ var o = {}; e.id = e.id || 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); e.at = e.at || nowIso(); e.by = e.by || myName(); o[e.id] = e; return push('log', o); }

/* ── saving the CRM lists (as ACCTSIMPLE / QBCSV save them: this computer, the screen, the cloud) — every answer is a decision first ── */
var SETTER = { invs: '_setInvoices', expenses: '_setExpenses' };
function memList(k){ return k === 'invs' ? invoices() : arr(crm()[k]); }
function getList(k){
  var mem = memList(k);
  return Promise.resolve(W.idbGet ? W.idbGet(k) : null).then(function(v){ v = arr(v); return (v.length >= mem.length ? v : mem).slice(); }, function(){ return mem.slice(); });
}
function saveList(k, list, why){
  try { if (W._gcManualNow) W._gcManualNow(why || 'Match & approve'); } catch (e) {}
  try { W.__GC_MANUAL_SAVE__ = true; if (typeof W._gcHerOwnNow === 'function') W._gcHerOwnNow(); } catch (e) {}
  try { var f = W[SETTER[k]]; if (typeof f === 'function') f(list.slice()); } catch (e) {}
  try { if (W._crm) { if (k === 'invs') { if (Array.isArray(W._crm.invs)) W._crm.invs = list; if (Array.isArray(W._crm.invoices) || !Array.isArray(W._crm.invs)) W._crm.invoices = list; } else W._crm[k] = list; } } catch (e) {}
  try { var up = W._supaUpsertNow || W._supaUpsert; if (up) up(k, list); } catch (e) {}
  ST(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
  try { if (W._gcPushAll) ST(function(){ W._gcPushAll(); }, 900); } catch (e) {}
  return Promise.resolve(W.idbSet ? W.idbSet(k, list) : null).then(null, function(){});
}
function decideIt(list, id, fields, what){
  try { if (typeof W._gcDecide === 'function') { var f = {}; Object.keys(fields).forEach(function(k){ f[k] = fields[k] === undefined ? null : fields[k]; }); W._gcDecide(list, id, f, { src: 'person', what: what || 'Match & approve', by: myName() }); } } catch (e) {}
}
/* fields → one record (undefined clears a field); extra records appended (a split) */
function setRec(list, id, fields, what, extra){
  return getList(list).then(function(L){
    var i = L.findIndex(function(x){ return x && s(x.id) === s(id); }); if (i < 0) return { ok: false, error: 'That record is not in the CRM any more.' };
    var x = Object.assign({}, L[i]), at = nowIso(); Object.keys(fields).forEach(function(k){ if (fields[k] === undefined) delete x[k]; else x[k] = fields[k]; }); x.updatedAt = at; L[i] = x;
    decideIt(list, id, fields, what);
    arr(extra).forEach(function(n){ n.updatedAt = at; L.push(n); decideIt(list, n.id, { pid: n.pid, amt: n.amt, splitOf: n.splitOf }, what); });
    return saveList(list, L, what).then(function(){ return { ok: true, rec: x }; });
  });
}

/* ════════════════ THE QUESTIONS FEED ════════════════ */
var GONE = /^(void|voided|deleted|denied|rejected|cancell?ed|archived)$/i;
function overhead(r){ try { if (typeof W._gcIsOverheadExpense === 'function' && W._gcIsOverheadExpense(r)) return true; } catch (e) {} return r.overhead === true || r.notJobCost === true || low(r.category) === 'overhead' || r.pid === '__overhead__'; }
function fromQB(r){ return /quickbooks/i.test(s(r.source) + ' ' + s(r.by)) || /^QB:/.test(s(r.qbKey)) || !!s(r.qbcsvKey); }
function cardCharge(e){ return /credit card|card/i.test(s(e.payMethod)) || /cc import|card|statement/i.test(s(e.by) + ' ' + s(e.source)) || !!e.ccRef || !!e.cardId; }
function amtOf(r){ return num(r.amt != null && r.amt !== '' ? r.amt : r.amount != null ? r.amount : r.total); }
function recDay(r){ return day(r.date) || day(r.recvDate) || day(r.createdAt) || day(r.created); }
function billQ(v, since){
  if (!/^(sub|supplier)$/i.test(s(v.type)) || v.deleted || v.archived || v._archived || v.qbJunk || GONE.test(s(v.status)) || s(v.pid) || overhead(v) || !(amtOf(v) > 0)) return false;
  return v.mqAsk === true || recDay(v) >= since;
}
/* patch QBJOB: an imported customer invoice with no job is a question too (it used to sit there without anyone being asked) */
function PL(){ return W._gcBillMatch && W._gcBillMatch.place || null; }
function invQ(v, since){
  if (!/^(client|customer)$/i.test(s(v.type)) || v.deleted || v.archived || v._archived || v._dupOf || v.qbJunk || GONE.test(s(v.status)) || s(v.pid) || overhead(v) || !(amtOf(v) > 0) || !PL() || !PL().imported(v)) return false;
  return v.mqAsk === true || recDay(v) >= since || day(v.importedAt || v.savedAt) >= since;
}
function expQ(e, since){
  if (e.deleted || e.archived || s(e.pid) || overhead(e) || GONE.test(s(e.status)) || /^(payment|mpo|cardpayment|income)$/i.test(s(e.type)) || !amtOf(e)) return false;
  if (s(e.subInvId) || s(e.srcInvId) || s(e._fromInvId)) return false;   /* its bill is the question */
  return e.mqAsk === true || recDay(e) >= since;
}
function fileOf(r){
  var f = arr(r.files)[0] || arr(r.attachments)[0] || null; if (f && (f.ref || f.url)) return { ref: s(f.ref), url: s(f.url), name: s(f.name) || 'file' };
  var ref = s(r.fileRef || r.receiptRef || r.pdfRef || r.ref && /^(gcf|sb|file|stor)/i.test(s(r.ref)) && r.ref), url = s(r.receiptUrl || r.fileUrl || r.pdfUrl);
  return ref || url ? { ref: ref, url: url, name: s(r.fileName) || 'file' } : null;
}
function lineJob(r){ var L = [s(r.qbCust)].concat(arr(r.qbLines).map(function(l){ return s(l.customer); })).filter(Boolean); return L.filter(function(x, i){ return L.indexOf(x) === i; }).slice(0, 3).join(' · '); }   /* the customer / job on the line, as imported */
function recItem(list, r){
  var bill = list === 'invs', cl = bill && /^(client|customer)$/i.test(s(r.type));
  return { id: 'rec:' + list + ':' + s(r.id), src: 'rec', list: list, rid: s(r.id), kind: cl ? 'invoice' : bill ? 'bill' : cardCharge(r) ? 'card' : 'receipt', vendor: (cl ? s(r.client || r.customer) : '') || s(r.sub || r.vendor || r.payee || r.merchant) || s(r.desc).slice(0, 40),
    amount: r2(amtOf(r)), date: recDay(r), line: lineJob(r), memo: [r.desc, r.description, r.memo, r.qbMemo, r.notes].map(s).filter(Boolean).filter(function(x, i, a){ return a.indexOf(x) === i; }).join(' — ').slice(0, 300),
    address: s(r.jobAddress || r.shipTo || r.siteAddress || (r.read && r.read.jobAddress)), po: s(r.po || r.poRef || (r.read && r.read.po)), invNum: s(r.invNum || r.qbNum),
    source: fromQB(r) ? 'accounting import' : r.mailId || /e-?mail/i.test(s(r.source)) ? 'e-mail' : cardCharge(r) ? 'card statement' : s(r.source) || 'typed in', klass: s(r.qbClass || r.klass),
    file: fileOf(r), why: r.mqAsk ? 'the CRM\'s automatic match was undone — which job is it?' : '', rec: r, owner: ownerOnly(r), canSplit: !bill };
}
function acctItem(n){
  var x = obj(n.rec), kind = n.src === 'stmtflag' ? 'stmtflag' : n.kind === 'check' || n.src === 'aging' || n.src === 'mail' ? 'check' : n.kind === 'pay' ? 'pay' : n.src === 'stmtline' ? 'line' : x.side === 'income' ? 'invoice' : 'bill';
  return { id: 'acct:' + s(n.id), src: 'acct', nid: s(n.id), kind: kind, vendor: s(x.name || x.cust) || s(n.title).split(' — ')[0], amount: r2(n.amount != null ? n.amount : x.amount), date: day(n.date || x.date), memo: [x.memo, x.desc].map(s).filter(Boolean).join(' — '),
    address: s(x.address), po: '', invNum: s(x.num), invRef: s(x.invRef), source: n.src === 'qb' ? 'QuickBooks upload' + (n.file ? ' (' + s(n.file) + ')' : '') : n.src === 'stmtline' || n.src === 'stmtflag' ? 'Supplier statement' : n.src === 'aging' ? 'QuickBooks A/R aging' : 'e-mail',
    klass: s(x.klass), title: s(n.title), why: s(n.why), sug: n.sug || null, need: n, owner: ownerOnly(x), canSplit: false };
}
function moneyItem(n){
  var r = obj(n.rec), si = obj(r.si), rd = obj(si.read);
  return { id: 'money:' + s(n.k) + ':' + s(n.id), src: 'money', mk: n, kind: n.k === 'subinv' ? 'bill' : n.k === 'client' ? 'invoice' : n.k === 'receipt' ? 'receipt' : 'bill', vendor: s(n.who), amount: r2(n.amt), date: day(n.at),
    memo: [rd.memo, rd.description].map(s).filter(Boolean).join(' — '), address: s(rd.jobAddress), po: s(rd.po), invNum: s(rd.invoiceNumber), source: r.via === 'bulk drop' ? 'dropped in' : 'e-mail',
    file: arr(r.files)[0] && arr(r.files)[0].ref ? { ref: s(r.files[0].ref), name: s(r.files[0].name) || 'file' } : null, why: s(n.why), top: arr(n.top), owner: false, canSplit: false };
}
/* MONEY's 📥 Needs a job without its card charges (those are CRM records here — and their per-charge guesses are not needed) */
function moneyNeeds(){
  var M = W._gcMoney; if (!M || typeof M.needs !== 'function') return [];
  var c = W._crm, L = [];
  try { if (c) W._crm = Object.assign({}, c, { expenses: [] }); L = arr(M.needs()); } catch (e) { L = []; } finally { if (c) W._crm = c; }
  return L.filter(function(n){ return n.k !== 'card'; });
}
function skips(){ var o = obj(jget('gc_mok_skip_' + userKey(), {})), t = today(), out = {}; Object.keys(o).forEach(function(k){ if (o[k] === t) out[k] = 1; }); return out; }
function skip(id){ var o = skips(); o[id] = today(); lsSet('gc_mok_skip_' + userKey(), JSON.stringify(o)); }
var QC = { sig: '', list: null, at: 0 };
function qSig(){
  var A = W._gcAcctSimple, st = null; try { st = A && A.state ? A.state() : null; } catch (e) {}
  var nd = st ? Object.keys(obj(st.needs)).map(function(k){ return st.needs[k] && st.needs[k].state; }).join('').length + ':' + Object.keys(obj(st.needs)).filter(function(k){ return st.needs[k] && st.needs[k].state === 'open'; }).length : '';
  return [invoices().length, arr(crm().expenses).length, nd, W._gcMoney && W._gcMoney.state ? arr(W._gcMoney.state().list).length : '', projects().length, isOwner() ? 1 : 0, Object.keys(skips()).length, sinceDay()].join('|');
}
function questions(force){
  var sig = qSig(); if (!force && QC.list && QC.sig === sig && Date.now() - QC.at < 20000) return QC.list;
  var since = sinceDay(), out = [], owner = isOwner();
  invoices().forEach(function(v){ if (billQ(v, since) || invQ(v, since)) out.push(recItem('invs', v)); });
  arr(crm().expenses).forEach(function(e){ if (expQ(e, since)) out.push(recItem('expenses', e)); });
  try { if (W._gcAcctSimple && W._gcAcctSimple.needs) arr(W._gcAcctSimple.needs()).forEach(function(n){ out.push(acctItem(n)); }); } catch (e) {}
  moneyNeeds().forEach(function(n){ out.push(moneyItem(n)); });
  if (!owner) out = out.filter(function(it){ return !it.owner; });
  var sk = skips(); out.forEach(function(it){ it.skipped = !!sk[it.id]; });
  out.sort(function(a, b){ return (a.skipped - b.skipped) || (s(a.date) || '9') .localeCompare(s(b.date) || '9'); });   /* oldest first; skipped ones last */
  QC = { sig: sig, list: out, at: Date.now() };
  return out;
}

/* ── the likely jobs for one question, each with why (the ONE rule decides; nothing pre-picked) ── */
var CX = { sig: '', idx: null, usual: null };
function ctx(){
  var sig = projects().length + '|' + arr(crm().expenses).length + '|' + (crm().projects === CX.p ? 1 : 0);
  if (!CX.idx || CX.sig !== sig) CX = { sig: sig, p: crm().projects, idx: MO.index(projects()), usual: MO.usualMap(crm().expenses, today()) };
  return CX;
}
/* patch QBJOB: what the matcher may read of an item: the bill's / invoice's own memo, its lines and the job on them (never the vendor) */
function memoTxt(it){ var r = it.src === 'rec' ? it.rec : {}; return s(r.qbMemo) || s(it.memo).replace(/^QuickBooks [a-z ]+(#\S+)?\s*(—\s*)?/i, ''); }   /* as shown on the card */
function askRec(it){
  var r = it.src === 'rec' ? it.rec : it.src === 'acct' && it.need ? obj(it.need.rec) : {}, o = { memo: it.memo };
  if (it.kind === 'invoice') { o.type = 'client'; o.client = it.vendor; } else if (it.kind === 'bill') { o.type = 'sub'; o.sub = it.vendor; }
  if (it.src === 'rec') ['source', 'qbKey', 'qbcsvKey', 'qbKind', 'qbMemo', 'qbCust', 'qbClass', 'qbLines', 'jobAddress'].forEach(function(k){ if (r[k]) o[k] = r[k]; });
  if (it.src === 'rec' && o.qbMemo) o.memo = o.qbMemo;
  if (it.src === 'acct' && o.type) { o.qbCust = s(r.cust); o.qbClass = s(r.klass); o.qbLines = arr(r.lines).map(function(l){ return { desc: s(l.desc) || s(l.memo), customer: s(l.cust), cls: s(l.klass) }; }); }
  return o;
}
function candsFor(it){
  if (it.cands) return it.cands;
  var X = ctx(), extra = [];
  if (it.sug && it.sug.pid) extra.push({ pid: it.sug.pid, why: s(it.sug.why) || 'the importer\'s suggestion', score: 58, how: 'hint' });
  arr(it.top).slice(0, 3).forEach(function(t){ if (t && t.pid) extra.push({ pid: t.pid, why: s(t.why) || 'the reader\'s suggestion', score: Math.min(55, num(t.conf) || 40), how: 'hint' }); });
  var d = MO.decide(Object.assign(askRec(it), { vendor: it.vendor, desc: it.title, address: it.address, po: it.po, text: [it.address, it.memo, it.klass].join(' \n ') }), { idx: X.idx, usual: X.usual, extra: extra });
  it.decision = d;
  it.cands = d.auto ? [{ pid: d.pid, name: jobLabel(d.pid), why: d.why + ' (the CRM would file it by itself — approve it)', score: 99, how: d.how }] : arr(d.cands);
  return it.cands;
}

/* ── a job's money now (the job page's own numbers), and the effect of an answer ── */
var MC = {};
function jobMoney(pid){
  if (MC[pid]) return MC[pid]; var p = proj(pid); if (!p) return null; var m = null;
  try { if (W._gcFpMoney && W._gcFpMoney.of) { var x = W._gcFpMoney.of(p); m = { contract: num(x.contract), co: num(x.co), billed: num(x.invoiced), cost: num(x.costs) }; } } catch (e) { m = null; }
  if (!m) {
    var billed = 0; invoices().forEach(function(v){ if (s(v.pid) === s(pid) && !v.deleted && /^(client|customer)?$/i.test(s(v.type))) billed += amtOf(v); });
    var cost = 0; try { cost = typeof W._gcJobCost === 'function' ? W._gcJobCost(pid).total : typeof W._gcJobSpent === 'function' ? num(W._gcJobSpent(pid)) : 0; } catch (e) {}   /* patch ONECOST */
    m = { contract: num(p.contract || p.contractAmount), co: 0, billed: billed, cost: cost };
  }
  return (MC[pid] = m);
}
function effectHtml(pid, amount, side){
  var m = jobMoney(pid); if (!m) return '';
  var e = MO.effect(m, amount, side);
  var h = '<span class="mok-eff">' + (side === 'income' ? 'billed ' + usd0(e.billed) + ' → <b>' + usd0(e.billedAfter) + '</b>' : 'cost so far ' + usd0(e.cost) + ' → <b>' + usd0(e.costAfter) + '</b>');
  if (e.contract > 0) h += ' · profit ' + usd0(e.profitBefore) + ' → <b>' + usd0(e.profitAfter) + '</b> (' + e.marginBefore + '% → ' + e.marginAfter + '%) · contract ' + usd0(e.contract) + ' · billed ' + usd0(e.billed);
  else h += ' · no contract on the job yet';
  return h + '</span>';
}
function sideOf(it){ return it.kind === 'invoice' || it.kind === 'pay' ? 'income' : 'cost'; }

/* ════════════════ ANSWERS ════════════════ */
function ruleFrom(it, pid, pattern){ var r = MO.makeRule({ vendor: it.vendor }, pid, pattern, myName()); if (!r) return null; var cur = S.rules[r.id]; if (cur && !cur.archived) r = Object.assign({}, cur, { pid: s(pid), pattern: s(pattern), on: true, upd: nowIso(), by: myName() }); return r; }
function remember(it, pid, opt){
  if (!opt || !opt.remember) return Promise.resolve(null);
  var r = ruleFrom(it, pid, s(opt.pattern) || MO.patternFor({ vendor: it.vendor, memo: it.memo, address: it.address })); if (!r) return Promise.resolve({ error: 'The rule needs the vendor and a few words or the address on it.' });
  var o = {}; o[r.id] = r; return push('rules', o).then(function(){ return r; });
}
function jobFields(pid, extra){ var p = proj(pid); return Object.assign({ pid: s(pid), po: p ? s(p.autoPO || p.po) || undefined : undefined, overhead: false, pidManual: true, _matchConfirmed: true, matchedBy: myName(), matchedAt: nowIso(), mqAsk: undefined }, extra || {}); }
function done(it, what, res, logExtra){
  return Promise.resolve(res).then(function(r){
    if (r && r.ok === false) return r;
    QC.list = null; MC = {};
    return logIt(Object.assign({ item: it.id, what: what, title: MO.question(it), amount: it.amount }, logExtra || {})).then(function(){ return Object.assign({ ok: true }, r || {}); });
  });
}
function approve(it, pid, opt){
  opt = opt || {};
  if (it.kind === 'pay') { if (!opt.inv) return Promise.resolve({ ok: false, error: 'Pick the invoice this payment is for.' }); }
  else if (!pid || !proj(pid)) return Promise.resolve({ ok: false, error: 'Pick the job.' });
  var by = myName(), how = opt.how || 'approved';
  var go;
  if (it.src === 'rec') go = setRec(it.list, it.rid, jobFields(pid, { matchWhy: 'approved by ' + by + (opt.why ? ' — ' + opt.why : '') }), 'Match & approve: job');
  else if (it.src === 'acct') go = W._gcAcctSimple.confirm(it.nid, it.kind === 'pay' ? { inv: opt.inv } : { pid: pid });
  else if (it.src === 'money') {
    var n = it.mk;
    if (n.k === 'subinv') { var si = obj(obj(n.rec).si), sb = obj(si.sub); var inv = W._gcSubInv && W._gcSubInv.place ? W._gcSubInv.place(n.id, { pid: pid, subId: s(sb.id), sub: s(sb.name) }) : null; go = Promise.resolve(inv ? { ok: true } : { ok: false, error: 'This sub invoice needs its sub picked too — open it in 🧾 Match this invoice.', open: 'subinv' }); }
    else { var r = W._gcMoney.place(n, pid, false); go = Promise.resolve(r === 'ok' ? { ok: true } : { ok: false, error: r === 'open' ? 'It opened in its own screen to finish.' : 'The CRM is still loading — try again in a moment.' }); }
  } else go = Promise.resolve({ ok: false, error: 'This one is answered in its own list.' });
  return go.then(function(r){
    if (r && r.ok === false) return r;
    return (it.kind === 'pay' ? Promise.resolve(null) : remember(it, pid, opt)).then(function(rule){ return done(it, how === 'picked' ? 'picked another job' : 'approved', r, { pid: s(pid), rule: rule && rule.id || '' }).then(function(x){ if (rule && rule.error) x.note = rule.error; else if (rule) x.note = 'Remembered: ' + MO.ruleText(rule) + '.'; return x; }); });
  });
}
function split(it, parts){
  var c = MO.splitCheck(it.amount, parts); if (!c.ok) return Promise.resolve({ ok: false, error: c.error });
  if (!(it.src === 'rec' && it.list === 'expenses')) return Promise.resolve({ ok: false, error: 'Splitting works for card charges and receipts. A bill stays one bill — put it on the job that has most of it, or ask the vendor for separate bills.' });
  var r = it.rec, at = nowIso(), by = myName(), P = c.parts, neg = amtOf(r) < 0 ? -1 : 1, gid = 'SPL' + Date.now().toString(36);
  var first = jobFields(P[0].pid, { amt: r2(neg * P[0].amount), amount: r2(neg * P[0].amount), splitTotal: r2(amtOf(r)), splitGroup: gid, splitParts: P.map(function(x){ return { pid: x.pid, amount: x.amount }; }), splitBy: by, splitAt: at });
  var extra = P.slice(1).map(function(x, i){
    var n = Object.assign({}, r); ['ccRef', 'qbKey', 'qbKeys', 'qbcsvKey', 'qbId', 'subInvId', 'srcInvId', '_fromInvId', 'invId', 'mailId', 'splitParts', 'mqAsk', 'cardTxId'].forEach(function(k){ delete n[k]; });
    return Object.assign(n, jobFields(x.pid), { id: s(r.id) + '-S' + (i + 2), amt: r2(neg * x.amount), amount: r2(neg * x.amount), splitOf: s(r.id), splitGroup: gid, splitTotal: r2(amtOf(r)), createdAt: at, splitBy: by, splitAt: at, desc: s(r.desc) + ' (split ' + (i + 2) + ' of ' + P.length + ')' });
  });
  return done(it, 'split', setRec('expenses', r.id, first, 'Match & approve: split', extra), { parts: P });
}
var CATS = ['Office / overhead', 'Vehicles & fuel', 'Tools & small equipment', 'Shop supplies', 'Insurance', 'Rent & utilities', 'Phones & software', 'Meals & travel', 'Marketing', 'Bank & card fees', 'Licenses & fees', 'Other overhead'];
var OWNER_CATS = ['Owner pay / draw', 'Loan payment', 'Transfer between accounts'];
function notJob(it, cat){
  cat = s(cat); if (!cat) return Promise.resolve({ ok: false, error: 'Pick a category.' });
  if (OWNER_CATS.indexOf(cat) >= 0 && !isOwner()) return Promise.resolve({ ok: false, error: 'Only an owner can use that category.' });
  var by = myName(), at = nowIso(), go;
  if (it.src === 'rec') go = setRec(it.list, it.rid, { pid: '', overhead: true, notJobCost: true, category: cat === 'Office / overhead' ? 'Overhead' : cat, ohCategory: cat, notJobCostBy: by, notJobCostAt: at, mqAsk: undefined, ownerOnly: OWNER_CATS.indexOf(cat) >= 0 ? true : undefined }, 'Match & approve: not a job cost');
  else if (it.src === 'acct') go = W._gcAcctSimple.dismiss(it.nid).then(function(r){ return r && r.ok === false ? { ok: false, error: 'It could not be set aside.' } : { ok: true, note: 'Not a job cost (' + cat + ') — it stays in QuickBooks, off the job P&L.' }; });
  else if (it.src === 'money') { var r0 = it.mk.k === 'subinv' ? (W._gcSubInv && W._gcSubInv.dismiss ? (W._gcSubInv.dismiss(it.mk.id, 'not a job cost: ' + cat), 'ok') : '') : W._gcMoney.place(it.mk, '', true); go = Promise.resolve(r0 === 'ok' || r0 === true ? { ok: true } : { ok: false, error: 'It could not be saved — try again in a moment.' }); }
  else go = Promise.resolve({ ok: false, error: 'This one is answered in its own list.' });
  return done(it, 'not a job cost', go, { cat: cat });
}
function checked(it){
  if (it.src !== 'acct') return Promise.resolve({ ok: false });
  if (it.kind === 'stmtflag') return Promise.resolve(W._gcAcctSimple.confirm(it.nid)).then(function(){ return { ok: true, note: 'The statement opened.' }; });
  return done(it, 'checked', W._gcAcctSimple.confirm(it.nid));
}
function realBill(it){ return done(it, 'a real separate bill', W._gcAcctSimple.notStatement(it.need.invId)); }
/* ════════════════ patch QBJOB: PLACES THE CRM HAS NO JOB FOR, AND INVOICES ON THE WRONG JOB ════════════════ */
function PM(){ return W._gcAcctJob && W._gcAcctJob.add ? W._gcAcctJob : null; }
/* what to propose when no job has the place the text names: a small job in the customer's running account, else a new job */
function proposal(it){
  candsFor(it); var d = it.decision || {}; if (!d.noJobAt || (it.src !== 'rec' && it.src !== 'acct')) return null;
  var a = PL() && PL().accountFor ? PL().accountFor(askRec(it), projects()) : null;
  return { place: d.noJobAt, work: s(d.work), acct: a && PM() ? s(a.id) : '', acctName: a ? s(a.name) : '' };
}
/* the small job for one place in a running account: the open one with the same place and work, else a new one (done, no price: nobody guesses one) */
function smallJob(acctPid, place, work, memo, date){
  var A = PM(), p = A && (A.proj ? A.proj(acctPid) : proj(acctPid)) || proj(acctPid); if (!A || !p || p.acctJob !== true) return { ok: false, error: 'That job is not a running account any more.' };
  var title = (s(work) || 'Work at ' + s(place)).slice(0, 120), unit = s(place).slice(0, 160);
  var ex = arr(p.workOrders).filter(function(w){ return !w.archived && !w.movedTo && MO.nk(w.title) === MO.nk(title) && MO.nk(w.unit) === MO.nk(unit); })[0];
  if (ex) return { ok: true, id: s(ex.id), wo: ex, made: false };
  var r = A.add(acctPid, { title: title, unit: unit, what: s(memo).slice(0, 1000), status: 'done', requestedAt: s(date) }); if (!r || r.ok === false) return { ok: false, error: s(r && r.error) || 'The small job could not be made.' };
  return { ok: true, id: s(r.id), wo: r.wo || {}, made: true };
}
/* move one record to a job (or to a small job in an account); its job cost follows; what it was before is kept for ↩ Undo */
function moveRec(list, rec, to, why){
  var f = jobFields(to.pid, { matchWhy: 'moved by ' + myName() + (why ? ' — ' + why : ''), linkedBy: 'picked by ' + myName(), autoLinked: undefined, qbNeedsHome: undefined }), sj = null;
  if (to.acct) { sj = smallJob(to.pid, to.place, to.work, to.memo, recDay(rec)); if (!sj.ok) return Promise.resolve(sj); f.woId = sj.id; f.woTitle = s(sj.wo.title); f.woUnit = s(sj.wo.unit); }
  else if (s(rec.woId)) { f.woId = undefined; f.woTitle = undefined; f.woUnit = undefined; }
  var before = {}; Object.keys(f).forEach(function(k){ before[k] = rec[k] === undefined ? null : rec[k]; });
  var U = { list: list, id: s(rec.id), before: before, exp: [], wo: sj && sj.made ? { pid: to.pid, id: sj.id } : null };
  return setRec(list, rec.id, f, 'Match & approve: moved to its job').then(function(r){
    if (r && r.ok === false) { if (U.wo) try { PM().archive(U.wo.pid, U.wo.id); } catch (e) {} return r; }
    if (list !== 'invs' || !/^(sub|supplier)$/i.test(s(rec.type))) return r;
    var c = arr(crm().expenses).filter(function(e){ return s(e.subInvId) === s(rec.id) && !e.deleted; })[0]; if (!c) return r;
    var g = { pid: f.pid, po: f.po, woId: f.woId }, b = {}; Object.keys(g).forEach(function(k){ b[k] = c[k] === undefined ? null : c[k]; }); U.exp.push({ id: s(c.id), before: b });
    return setRec('expenses', c.id, g, 'Match & approve: its bill moved').then(function(){ return r; });
  }).then(function(r){
    if (r && r.ok === false) return r; WC.list = null; QC.list = null; MC = {};
    return logIt({ item: 'rec:' + list + ':' + s(rec.id), what: to.stay ? 'kept on its job' : 'moved to its job', pid: s(to.pid), from: s(rec.pid), title: recTitle(list, rec), why: s(why), undo: U }).then(function(){ return { ok: true, undo: U }; });
  });
}
function findRec(list, id){ return (list === 'invs' ? invoices() : arr(crm()[list])).filter(function(x){ return s(x.id) === s(id); })[0] || null; }
function recTitle(list, r){ var n = s(r.invNum || r.qbNum || r.ref), cl = /^(client|customer)$/i.test(s(r.type)); return (cl ? 'Invoice ' : list === 'invs' ? 'Bill ' : 'Cost ') + (n ? '#' + n + ' ' : '') + (cl ? 'to ' : 'from ') + (s(cl ? r.client || r.customer : r.sub || r.vendor || r.payee) || 'someone') + ' · ' + money(amtOf(r)) + (recDay(r) ? ' · ' + recDay(r) : ''); }
/* the list: worked out when the tab is open (and again only after something changed), never on a timer, never when the page loads */
var WC = { sig: '', list: null };
function wrongSig(){ return [invoices().length, arr(crm().expenses).length, projects().length, crm().invs === WC.a && crm().expenses === WC.b && crm().projects === WC.c ? 1 : 0].join('|'); }
function byPersonLedger(r){ try { var D0 = W._gcDecisions && W._gcDecisions.get('invs', s(r.id)), x = D0 && D0.pid; return !!x && x.src === 'person' && !/undo/i.test(s(x.what)) && s(x.v) === s(r.pid); } catch (e) { return false; } }
function wrong(force){
  if (!PL()) return []; if (!force && WC.list && WC.sig === wrongSig()) return WC.list;
  var P = projects(), out = [], owner = isOwner(), A = !!PM();
  [['invs', invoices()], ['expenses', arr(crm().expenses)]].forEach(function(L){ L[1].forEach(function(r){
    if (r.archived || r._archived || r._dupOf || (!owner && ownerOnly(r))) return; var x = PL().review(r, { jobs: P, person: byPersonLedger }); if (!x) return;
    x.list = L[0]; x.key = L[0] + ':' + x.id; x.memo = s(r.qbMemo) || PL().wordsOf(r).raw.join(' ').slice(0, 300); if (x.prop && x.prop.acct && !A) x.prop = null; out.push(x);
  }); });
  var rank = { place: 0, pipeline: 1, name: 2 }; out.sort(function(a, b){ return rank[a.kind] - rank[b.kind] || (b.prop ? 1 : 0) - (a.prop ? 1 : 0) || recDay(b.rec).localeCompare(recDay(a.rec)); });
  WC = { a: crm().invs, b: crm().expenses, c: crm().projects, sig: '', list: out }; WC.sig = wrongSig(); return out;
}
function wrongBy(key){ return wrong().filter(function(x){ return x.key === key; })[0] || null; }
/* one press on one row: 'ok' takes the proposal · 'pick' another job · 'stay' it is right where it is */
function wrongDo(key, act, pid){
  if (!canUse()) return Promise.resolve({ ok: false, error: 'Match & approve is for the office and the owners.' });
  var x = wrongBy(key), r = x && findRec(x.list, x.id); if (!x || !r || s(r.pid) !== x.pid) return Promise.resolve({ ok: false, error: 'That one changed in the meantime. Look again.' });
  if (act === 'stay') return moveRec(x.list, r, { pid: x.pid, stay: true }, 'it is right on this job').then(function(q){ return q.ok === false ? q : { ok: true, note: 'It stays on ' + x.job + ' and is not asked about again.' }; });
  if (act === 'pick') { if (!proj(pid)) return Promise.resolve({ ok: false, error: 'Pick the job.' }); return moveRec(x.list, r, { pid: s(pid) }, 'picked in the wrong-job list').then(function(q){ return q.ok === false ? q : { ok: true, note: 'Moved to ' + jobLabel(pid) + '. ↩ Undo is under "Moved lately".' }; }); }
  if (!x.prop) return Promise.resolve({ ok: false, error: 'There is no job to move it to yet. Pick one, or make the job.' });
  if (x.prop.acct) return moveRec(x.list, r, { pid: x.prop.acct, acct: true, place: x.prop.place, work: x.prop.work, memo: x.memo }, x.why).then(function(q){ return q.ok === false ? q : { ok: true, note: 'A small job at ' + x.prop.place + ' is in ' + x.prop.name + ', with this on it. ↩ Undo is under "Moved lately".' }; });
  return moveRec(x.list, r, { pid: x.prop.pid }, x.prop.why).then(function(q){ return q.ok === false ? q : { ok: true, note: 'Moved to ' + jobLabel(x.prop.pid) + '. ↩ Undo is under "Moved lately".' }; });
}
/* the ticked rows, one after the other (a list is saved once per row, so nothing is half done) */
function wrongMany(keys){
  var n = 0, bad = ''; return arr(keys.map(function(k){ return { k: k }; })).reduce(function(p, o){ return p.then(function(){ return wrongDo(o.k, 'ok').then(function(r){ if (r && r.ok) n++; else bad = bad || s(r && r.error); }); }); }, Promise.resolve()).then(function(){ return n || !bad ? { ok: true, note: n + ' moved.' + (bad ? ' Not all: ' + bad : ' ↩ Undo is under "Moved lately".') } : { ok: false, error: bad }; });
}
function movedLately(){ var since = Date.now() - 30 * 864e5; return Object.keys(S.log).map(function(k){ return S.log[k]; }).filter(function(l){ return l && l.undo && l.undo.id && !l.undone && Date.parse(l.at) >= since; }).sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); }); }
function undoMove(logId){
  if (!canUse()) return Promise.resolve({ ok: false, error: 'Match & approve is for the office and the owners.' });
  var l = S.log[logId], U = l && l.undo; if (!U || l.undone) return Promise.resolve({ ok: false, error: 'Nothing to undo.' });
  var r = findRec(U.list, U.id); if (!r) return Promise.resolve({ ok: false, error: 'That record is not in the CRM any more.' });
  if (s(r.pid) !== s(l.pid)) return Promise.resolve({ ok: false, error: 'It was moved again since. Move it from where it is now.' });
  var back = function(b){ var o = {}; Object.keys(b).forEach(function(k){ o[k] = b[k] === null ? undefined : b[k]; }); if (!('pid' in b) || b.pid === null) o.pid = ''; return o; };
  return setRec(U.list, U.id, back(U.before), 'Match & approve: undo').then(function(q){ if (q && q.ok === false) return q;
    return arr(U.exp).reduce(function(p, e){ return p.then(function(){ return setRec('expenses', e.id, back(e.before), 'Match & approve: undo'); }); }, Promise.resolve()).then(function(){
      if (U.wo && PM()) { var used = invoices().some(function(i){ return s(i.pid) === s(U.wo.pid) && s(i.woId) === s(U.wo.id) && s(i.id) !== s(U.id) && !i.deleted; }), p = proj(U.wo.pid), w = arr(p && p.workOrders).filter(function(z){ return s(z.id) === s(U.wo.id); })[0]; if (!used && w && !w.archived) try { PM().archive(U.wo.pid, U.wo.id); } catch (e) {} }
      WC.list = null; QC.list = null; MC = {}; var o = {}; o[logId] = Object.assign({}, l, { undone: nowIso(), undoneBy: myName(), upd: nowIso() }); return push('log', o).then(function(){ return { ok: true, note: 'Undone: it is back where it was.' }; });
    }); });
}
/* ➕ the job for a place no job has: the normal new-project form, filled in; the person saves it, then the record goes on it */
function makeJob(o, then){
  if (typeof W._gcNewProjectFor !== 'function') return say({ ok: false, error: 'The new project form is not ready yet.' });
  var r = o.rec || {}, cl = /^(client|customer)$/i.test(s(r.type)), c = cl ? s(r.client || r.customer) : s(r.qbCust).split(':')[0];
  W._gcNewProjectFor({ id: s(r.id), kind: cl ? 'client' : 'sub', client: c, vendor: cl ? '' : s(r.sub || r.vendor), memo: s(o.memo), name: [s(o.work), s(o.place)].filter(Boolean).join(' — ').slice(0, 120), address: s(o.place), amount: amtOf(r), amt: amtOf(r), invNum: s(r.invNum || r.qbNum), date: recDay(r), status: s(r.status), source: 'Match & approve' }, function(p){ if (p && s(p.id)) then(s(p.id)); });
}
function wrongHtml(){
  var L = wrong(), sh = L.slice(0, UI.shown), nt = Object.keys(UI.tick).filter(function(k){ return UI.tick[k] && L.some(function(x){ return x.key === k && x.prop; }); }).length, ML = movedLately();
  var h = '<h3 class="mok-h3">Invoices that look like they are on the wrong job</h3><div class="mok-sub" style="margin-bottom:10px">From the accounting import. Nothing here moves by itself: press OK on a row, or tick rows and press OK once. A job somebody picked is never listed.</div>';
  if (!L.length) h += '<div class="mok-clean">No imported invoice looks like it is on the wrong job. ✅</div>';
  else h += '<div class="mok-filter mok-bar"><b data-mok-wn>' + L.length + (L.length === 1 ? ' record' : ' records') + '</b><button type="button" class="mok-a go" data-mok="wmany"' + (nt ? '' : ' disabled') + '>✓ OK for the ' + (nt || '') + ' ticked</button></div>';
  h += sh.map(wrongCard).join('');
  if (L.length > UI.shown) h += '<button type="button" class="mok-a" data-mok="more">Show ' + Math.min(25, L.length - UI.shown) + ' more (' + (L.length - UI.shown) + ' left)</button>';
  if (ML.length) h += '<h3 class="mok-h3">Moved lately</h3>' + ML.slice(0, 40).map(function(l){ return '<div class="mok-cand" data-mok-mv="' + esc(l.id) + '"><div class="t"><b>' + esc(l.title) + '</b><div class="mok-sub">' + (l.what === 'kept on its job' ? 'Stays on ' + esc(jobLabel(l.pid)) : esc(jobLabel(l.from) || 'no job') + ' → ' + esc(jobLabel(l.pid))) + (l.undo.wo ? ' (a small job was made)' : '') + ' · ' + esc(s(l.by)) + ', ' + esc(s(l.at).slice(0, 10)) + '</div></div><button type="button" class="mok-a" data-mok="mvundo">↩ Undo</button></div>'; }).join('');
  return h;
}
function wrongCard(x){
  var r = x.rec, p = x.prop, t = '', op = UI.open['w:' + x.key], tick = p ? '<label class="mok-tick"><input type="checkbox" data-mok-tick="' + esc(x.key) + '"' + (UI.tick[x.key] ? ' checked' : '') + ' aria-label="Tick this one"></label>' : '';
  if (p && p.acct) t = '<div class="mok-cand prop"><div class="t"><b>Make a small job in this account</b><div class="mok-sub"><b>' + esc(p.name) + '</b> · ' + esc(p.place) + (p.work ? ' · ' + esc(p.work) : '') + '<br>' + esc(p.why) + ', and no job is at that place. The invoice goes on the small job and counts in the account.</div></div><button type="button" class="mok-a go" data-mok="wok">✓ Make it and move</button></div>';
  else if (p) t = '<div class="mok-cand prop"><div class="t"><b>→ ' + esc(jobLabel(p.pid) || p.name) + '</b><div class="mok-sub">Why: ' + esc(p.why) + '</div></div><button type="button" class="mok-a go" data-mok="wok">✓ OK, move it</button></div>';
  else if (x.noJobAt) t = '<div class="mok-cand prop"><div class="t"><b>No job has this address: ' + esc(x.noJobAt) + '</b><div class="mok-sub">Make the job' + (x.work ? ' (' + esc(x.work) + ')' : '') + ', then this goes on it. The form opens filled in; you save it.</div></div><button type="button" class="mok-a" data-mok="wmake">＋ Make the job</button></div>';
  else t = '<div class="mok-sub" style="margin:6px 0">Its text names no job. Say it is right here, or pick the job.</div>';
  var C = p ? [] : arr(x.cands).slice(0, 3);
  return '<div class="mok-card" data-mok-w="' + esc(x.key) + '"><div class="mok-wt">' + tick + '<div class="mok-q">' + esc(recTitle(x.list, r)) + '</div></div>' +
    '<div class="mok-ev">' + ev('Job now', jobLabel(x.pid)) + ev('Memo', x.memo.slice(0, 200)) + '</div><div class="mok-why">' + esc(x.why.charAt(0).toUpperCase() + x.why.slice(1)) + '.</div>' + t +
    C.map(function(c){ return '<div class="mok-cand" data-mok-pid="' + esc(c.pid) + '"><div class="t"><b>' + esc(jobLabel(c.pid) || c.name) + '</b><div class="mok-sub">Maybe: ' + esc(c.why) + '</div></div><button type="button" class="mok-a" data-mok="wpick">Use this job</button></div>'; }).join('') +
    '<div class="mok-acts"><button type="button" class="mok-a" data-mok="wstay">It is right here</button><button type="button" class="mok-a" data-mok="wpickopen">Pick another job</button></div>' +
    (op ? '<div class="mok-more"><input class="mok-in" data-mok-wsearch placeholder="Type a job name, PO, address or customer" style="width:340px"><div data-mok-whits><div class="mok-sub">Type at least 2 letters.</div></div></div>' : '') + '</div>';
}
/* on a question card: the place the text names has no job */
function proposalHtml(it){
  var q = proposal(it); if (!q) return '';
  if (q.acct && it.src === 'rec') return '<div class="mok-cand prop"><div class="t"><b>Make a small job in this account</b><div class="mok-sub"><b>' + esc(q.acctName) + '</b> · ' + esc(q.place) + (q.work ? ' · ' + esc(q.work) : '') + '<br>No job is at that place, and this customer has a running account.</div></div><button type="button" class="mok-a go" data-mok="small">✓ Make it and file</button></div>';
  return '<div class="mok-cand prop"><div class="t"><b>No job has this address: ' + esc(q.place) + '</b><div class="mok-sub">' + (q.acct ? 'This customer has a running account (' + esc(q.acctName) + '): put it there, or make the job.' : 'Make the job' + (q.work ? ' (' + esc(q.work) + ')' : '') + ', then this goes on it. The form opens filled in; you save it.') + '</div></div><button type="button" class="mok-a" data-mok="makejob">＋ Make the job</button></div>';
}
function byId(id){ return questions().filter(function(x){ return x.id === id; })[0] || null; }
/* one entry for every answer (tests and other screens): action approve | pick | split | notjob | skip | checked | realbill */
function answer(id, action, arg){
  if (!canUse()) return Promise.resolve({ ok: false, error: 'Match & approve is for the office and the owners.' });
  var it = byId(id); if (!it) return Promise.resolve({ ok: false, error: 'That item is not waiting any more.' });
  arg = arg || {};
  if (action === 'approve' || action === 'pick') return approve(it, arg.pid, Object.assign({}, arg, { how: action === 'pick' ? 'picked' : 'approved' }));
  if (action === 'small') { var q0 = proposal(it); if (!q0 || !q0.acct || it.src !== 'rec') return Promise.resolve({ ok: false, error: 'This customer has no running account.' }); return moveRec(it.list, it.rec, { pid: q0.acct, acct: true, place: q0.place, work: q0.work, memo: s(it.rec.qbMemo) || it.memo }, 'no job is at ' + q0.place).then(function(r){ return r.ok === false ? r : { ok: true, note: 'A small job at ' + q0.place + ' is in ' + q0.acctName + ', with this on it. ↩ Undo is in "Wrong job?".' }; }); }
  if (action === 'split') return split(it, arg.parts);
  if (action === 'notjob') return notJob(it, arg.cat);
  if (action === 'checked') return checked(it);
  if (action === 'realbill') return realBill(it);
  if (action === 'skip') { skip(it.id); QC.list = null; return Promise.resolve({ ok: true, note: 'Skipped for today — it is at the end of the list.' }); }
  return Promise.resolve({ ok: false, error: 'Unknown answer.' });
}

/* ════════════════ DONE BY THE CRM ════════════════ */
function placedByPerson(r){ try { return !!(W._gcBillMatch && W._gcBillMatch.placedByPerson(r)); } catch (e) { return false; } }
function autoWhy(r){
  var w = s(r.postedHow) || (r.autoFiledByPo ? 'Auto-filed by PO ' + s(r.autoFiledByPo) : '') || s(r.jobWhy) || s(r.linkedBy) || s(r.matchWhy);
  if (!(r.autoLinked === true || r.autoMatched === true || r.autoFiledByPo || /auto|finder|router|by po|\bpo\b|rule/i.test(w))) return '';
  return w || 'filed by the CRM';
}
function doneList(){
  var since = Date.now() - 14 * 864e5, out = [];
  [['invs', invoices()], ['expenses', arr(crm().expenses)]].forEach(function(L){ L[1].forEach(function(r){
    if (!s(r.pid) || r.deleted || r.archived || placedByPerson(r) || r.pidManual === true) return;
    if (L[0] === 'invs' && !/^(sub|supplier)$/i.test(s(r.type))) return;
    var t = Date.parse(s(r.postedAt || r.matchedAt || r.updatedAt || r.createdAt || r.date)); if (!isFinite(t) || t < since) return;
    var w = autoWhy(r); if (!w) return;
    var it = recItem(L[0], r); it.id = 'done:' + L[0] + ':' + s(r.id); it.pid = s(r.pid); it.reason = w; it.at = new Date(t).toISOString();
    if (!isOwner() && it.owner) return; out.push(it);
  }); });
  try { if (W._gcAcctSimple && W._gcAcctSimple.auto) arr(W._gcAcctSimple.auto()).forEach(function(e){ out.push({ id: 'done:auto:' + s(e.id), src: 'auto', aid: s(e.id), title: s(e.title), reason: s(e.why), pid: s(e.pid), at: s(e.at), amount: r2(obj(e.rec).amount), vendor: s(obj(e.rec).name), date: day(obj(e.rec).date), kind: 'bill' }); }); } catch (e) {}
  return out.sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); });
}
function undoDone(id){
  if (!canUse()) return Promise.resolve({ ok: false, error: 'Match & approve is for the office and the owners.' });
  var it = doneList().filter(function(x){ return x.id === id; })[0]; if (!it) return Promise.resolve({ ok: false, error: 'Nothing to undo.' });
  var go = it.src === 'auto' ? W._gcAcctSimple.undo(it.aid)
    : setRec(it.list, it.rid, { pid: '', mqAsk: true, mqUndoneBy: myName(), mqUndoneAt: nowIso(), mqUndonePid: it.pid, autoLinked: undefined, autoMatched: undefined }, 'Match & approve: undo the CRM\'s match');
  return Promise.resolve(go).then(function(r){ if (r && r.ok === false) return r; QC.list = null; MC = {}; return logIt({ item: it.id, what: 'undid the CRM\'s match', pid: it.pid, title: it.title || MO.question(it) }).then(function(){ return { ok: true, note: 'Undone — it is a question again.' }; }); });
}

/* ════════════════ RULES ════════════════ */
function rulesAll(){ return Object.keys(S.rules).filter(function(k){ return k !== '__cfg'; }).map(function(k){ return S.rules[k]; }).filter(function(r){ return r && r.id; }).sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); }); }
function usesOf(r){ var n = 0; Object.keys(S.log).forEach(function(k){ if (S.log[k] && S.log[k].rule === r.id) n++; }); return n; }
function setRule(id, ch){
  if (!canUse()) return Promise.resolve({ ok: false });
  var r = S.rules[id]; if (!r) return Promise.resolve({ ok: false, error: 'No such rule.' });
  var o = {}; o[id] = Object.assign({}, r, ch, { upd: nowIso(), changedBy: myName() }); return push('rules', o).then(function(){ return { ok: true }; });
}
function setSince(d){ d = day(d); if (!d) return Promise.resolve({ ok: false, error: 'Pick a date.' }); return push('rules', { __cfg: Object.assign({}, cfg(), { id: '__cfg', since: d, upd: nowIso(), by: myName() }) }).then(function(){ QC.list = null; return { ok: true }; }); }

/* ════════════════ P&L CHECK ════════════════ */
function companyOfItem(it){ if (it.pid && proj(it.pid)) return MO.companyOf(proj(it.pid)); var k = low(it.klass); return /mitig/.test(k) ? 'Mitigation' : /enviro/.test(k) ? 'Environmental' : /construct/.test(k) ? 'Construction' : ''; }
var UNCAT = /^(|uncategori[sz]ed( expense)?|other|other expense|misc(ellaneous)?|ask my accountant|expense)$/i;
function pnl(){
  var since = sinceDay(), owner = isOwner(), Q = questions().filter(function(it){ return it.kind !== 'check' && it.kind !== 'stmtflag'; });
  var q = Q.map(function(it){ return { id: it.id, amount: it.amount, company: companyOfItem(it), t: MO.question(it) }; });
  var exp = arr(crm().expenses).filter(function(e){ return !e.deleted && !e.archived && !GONE.test(s(e.status)) && !/^(payment|mpo|cardpayment|income)$/i.test(s(e.type)) && recDay(e) >= since && (owner || !ownerOnly(e)); });
  var bills = invoices().filter(function(v){ return /^(sub|supplier)$/i.test(s(v.type)) && !v.deleted && !v.archived && !GONE.test(s(v.status)) && recDay(v) >= since; });
  var unc = exp.filter(function(e){ return (s(e.pid) || overhead(e)) && UNCAT.test(s(e.category || e.cat)) && !(s(e.ohCategory)); }).map(function(e){ return { id: e.id, amount: amtOf(e), company: e.pid && proj(e.pid) ? MO.companyOf(proj(e.pid)) : '', t: (s(e.vendor || e.payee) || s(e.desc).slice(0, 40)) + ' ' + money(amtOf(e)) + ' (' + recDay(e) + ')' }; });
  var cost = {}; arr(crm().expenses).forEach(function(e){ if (s(e.pid) && !e.deleted && !GONE.test(s(e.status))) cost[s(e.pid)] = (cost[s(e.pid)] || 0) + Math.abs(amtOf(e)); });
  invoices().forEach(function(v){ if (/^(sub|supplier)$/i.test(s(v.type)) && s(v.pid) && !v.deleted && !GONE.test(s(v.status))) cost[s(v.pid)] = (cost[s(v.pid)] || 0) + Math.abs(amtOf(v)); });
  var billedJobs = {}; invoices().forEach(function(v){ if (/^(client|customer)$/i.test(s(v.type) || 'client') && s(v.pid) && !v.deleted && !GONE.test(s(v.status)) && recDay(v) >= since) billedJobs[s(v.pid)] = (billedJobs[s(v.pid)] || 0) + amtOf(v); });
  var noCost = Object.keys(billedJobs).filter(function(pid){ var p = proj(pid); return p && !p.overhead && !(cost[pid] > 0); }).map(function(pid){ return { id: pid, amount: billedJobs[pid], company: MO.companyOf(proj(pid)), t: jobLabel(pid) + ' — billed ' + money(billedJobs[pid]) + ', no costs recorded' }; });
  var dupIn = exp.map(function(e){ return { id: 'e:' + e.id, rid: e.id, vendor: s(e.vendor || e.payee) || s(e.desc).slice(0, 30), amount: amtOf(e), date: recDay(e), pid: s(e.pid), grp: s(e.splitGroup), inv: '' }; })
    .concat(bills.map(function(v){ return { id: 'b:' + v.id, rid: v.id, vendor: s(v.sub || v.vendor || v.payee), amount: amtOf(v), date: recDay(v), pid: s(v.pid), grp: '', inv: s(v.invNum) }; }));
  var dups = MO.dupGroups(dupIn, 3).filter(function(g){ var grp = g[0].grp; if (grp && g.every(function(x){ return x.grp === grp; })) return false; var nums = g.map(function(x){ return x.inv; }).filter(Boolean); return !(nums.length === g.length && nums.filter(function(n, i){ return nums.indexOf(n) === i; }).length === nums.length); })
    .map(function(g){ return { id: g.map(function(x){ return x.id; }).join(','), amount: g[0].amount, company: g[0].pid && proj(g[0].pid) ? MO.companyOf(proj(g[0].pid)) : '', t: g[0].vendor + ' ' + money(g[0].amount) + ' × ' + g.length + ' (' + g.map(function(x){ return x.date; }).join(', ') + ')' }; });
  var R = MO.pnlCheck({ questions: q, uncategorized: unc, billedNoCost: noCost, dups: dups, qbDiff: null });
  R.rows = { questions: q, uncat: unc, nocost: noCost, dups: dups, qb: [] }; R.since = since;
  return R;
}

/* ════════════════ THE SCREEN ════════════════ */
var CSS = [
'#gck-root.mok-on #gck-body,#gck-root.mok-on #gas-panel{display:none!important}',
'#gas-bar [data-gas="needs"]{display:none!important}',
'.gas-b.mok-b{background:#15803d;border-color:#15803d;color:#fff}.gas-b.mok-b .gas-n{background:#fff;color:#15803d}',
'#mok{padding:14px 16px 24px;color:#0f172a;font-size:14px}',
'#mok .mok-hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px}#mok .mok-hd h2{margin:0;font-size:19px;flex:1}',
'#mok .mok-tabs{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid #e2e8f0;margin-bottom:12px}',
'#mok .mok-tab{border:none;background:none;padding:9px 14px;font:700 14px inherit;color:#475569;cursor:pointer;border-bottom:3px solid transparent}#mok .mok-tab.on{color:#0f172a;border-bottom-color:#15803d}',
'#mok .mok-n{display:inline-block;min-width:20px;padding:1px 7px;border-radius:999px;background:#e2e8f0;color:#0f172a;font-size:12px;margin-left:4px}#mok .mok-n.hot{background:#b45309;color:#fff}#mok .mok-n.ok{background:#dcfce7;color:#166534}',
'#mok .mok-card{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;margin-bottom:10px}#mok .mok-card.skipped{opacity:.7}',
'#mok .mok-q{font-size:15.5px;font-weight:700;margin-bottom:6px}',
'#mok .mok-ev{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12.5px;color:#475569;margin-bottom:6px}#mok .mok-ev b{color:#0f172a;font-weight:600}',
'#mok .mok-why{font-size:12.5px;color:#92400e;margin-bottom:8px}',
'#mok .mok-cand{display:flex;gap:10px;align-items:center;flex-wrap:wrap;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;margin:6px 0;background:#f8fafc}',
'#mok .mok-cand .t{flex:1 1 300px;min-width:0}#mok .mok-cand .t b{font-size:13.5px}#mok .mok-sub{font-size:12px;color:#5b6b82;margin-top:2px;line-height:1.45}',
'#mok .mok-eff{display:block;font-size:12px;color:#334155;margin-top:3px}',
'#mok button.mok-a{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 12px;font:700 13px inherit;cursor:pointer;color:#0f172a;min-height:36px}#mok button.mok-a.go{background:#15803d;border-color:#15803d;color:#fff}#mok button.mok-a:disabled{opacity:.5;cursor:default}',
'#mok .mok-acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;align-items:center}',
'#mok .mok-more{margin-top:8px;padding:10px;border:1px dashed #cbd5e1;border-radius:8px;background:#fff}',
'#mok input.mok-in,#mok select.mok-in{padding:7px 8px;border:1px solid #94a3b8;border-radius:8px;font-size:13px;max-width:100%}',
'#mok .mok-msg{padding:8px 10px;border-radius:8px;font-size:13px;margin:6px 0}#mok .mok-msg.good{background:#f0fdf4;color:#166534}#mok .mok-msg.bad{background:#fef2f2;color:#b91c1c}',
'#mok .mok-rem{font-size:12.5px;color:#334155;display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px}',
'#mok table.mok-t{border-collapse:collapse;width:100%;font-size:13px;background:#fff}#mok table.mok-t th,#mok table.mok-t td{border-bottom:1px solid #e2e8f0;padding:7px 8px;text-align:left;vertical-align:top}#mok table.mok-t th{color:#475569;font-size:12px}',
'#mok .mok-clean{padding:14px;border-radius:10px;background:#f0fdf4;color:#166534;font-weight:700;font-size:15px;margin-bottom:10px}',
'#mok .mok-filter{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}',
'#mok .mok-h3{margin:6px 0 4px;font-size:16px}#mok .mok-cand.prop{background:#f0fdf4;border-color:#86efac}#mok .mok-wt{display:flex;gap:8px;align-items:flex-start}#mok .mok-wt .mok-q{flex:1;min-width:0}#mok .mok-tick{display:flex;align-items:center;justify-content:center;min-width:32px;min-height:32px;margin:-6px 0 0 -6px}#mok .mok-tick input{width:20px;height:20px}#mok .mok-ev span,#mok .mok-why{overflow-wrap:anywhere;min-width:0}',
'#mok .mok-tag{display:inline-block;font-size:11px;font-weight:700;color:#475569;background:#f1f5f9;border-radius:6px;padding:1px 6px;margin-left:6px}'
].join('\n');
function css(){ if (D.getElementById('mok-css')) return; var st = D.createElement('style'); st.id = 'mok-css'; st.textContent = CSS; D.head.appendChild(st); }
var UI = { on: false, tab: 'q', shown: 25, kind: '', find: '', msg: '', bad: false, tick: {}, open: {}, focus: '', rem: {}, cat: {} };
/* Accounting redraws its own area after a save (the lists change): while this screen is open, put it straight back (same tab, message,
   ticked boxes) — a page-only check (getElementById), nothing reaches the cloud */
var MOB = null;
function watch(on){
  if (!on) { if (MOB) { MOB.disconnect(); MOB = null; } return; }
  if (MOB || !W.MutationObserver || !D.body) return;
  var due = false;
  MOB = new W.MutationObserver(function(){ if (due || !UI.on || D.getElementById('mok')) return; due = true; ST(function(){ due = false; if (UI.on && !D.getElementById('mok') && root()) draw(); }, 0); });
  MOB.observe(D.body, { childList: true, subtree: true });
}
function root(){ return D.getElementById('gck-root'); }
function host(){
  var r = root(); if (!r) return null;
  var h = D.getElementById('mok'); if (h) return h;
  var body = r.querySelector('#gas-panel') || r.querySelector('#gck-body'); if (!body) return null;
  h = D.createElement('div'); h.id = 'mok'; h.setAttribute('data-gc-keep', '1'); body.parentNode.insertBefore(h, body); return h;
}
function count(){ try { return canUse() ? questions().filter(function(x){ return !x.skipped; }).length : 0; } catch (e) { return 0; } }
function paint(){
  var r = root(); if (!r) return;
  if (!canUse()) { var ob = D.getElementById('mok-btn'); if (ob) ob.remove(); r.classList.remove('mok-on'); return; }
  css();
  var bar = D.getElementById('gas-bar');
  if (bar && !D.getElementById('mok-btn')) {
    var b = D.createElement('button'); b.type = 'button'; b.id = 'mok-btn'; b.className = 'gas-b mok-b'; b.setAttribute('data-mok', 'open');
    b.innerHTML = '✅ Match &amp; approve <span class="gas-n" data-mok-n>0</span>';
    var up = bar.querySelector('[data-gas="upload"]'); bar.insertBefore(b, up ? up.nextSibling : bar.firstChild);
  }
  var more = D.getElementById('gas-more');
  if (more && !more.querySelector('[data-mok-old]')) { var o = D.createElement('button'); o.type = 'button'; o.setAttribute('data-mok-old', 'needs'); o.textContent = 'Needs a match (old list)'; more.appendChild(o); }
  var n = D.querySelector('[data-mok-n]'); if (n) { var c = count(); if (n.textContent !== String(c)) n.textContent = String(c); }
  r.classList.toggle('mok-on', UI.on);
  var h = D.getElementById('mok'); if (h && !UI.on && h.innerHTML) h.innerHTML = '';
  if (UI.on && !h) draw();
}
function open(tab){
  if (!canUse()) return false;
  UI.on = true; if (tab) UI.tab = tab; UI.msg = ''; UI.shown = 25; watch(true);
  try { if (W._gcAcctSimple && W._gcAcctSimple.state && W._gcAcctSimple.state().at === 0 && W._gcAcctSimple.pull) W._gcAcctSimple.pull().then(function(){ QC.list = null; draw(); }); } catch (e) {}
  pull().then(function(){ draw(); });
  var r = root(); if (r) r.classList.add('mok-on');
  draw(); var h = D.getElementById('mok'); if (h && h.scrollIntoView) try { h.scrollIntoView({ block: 'start' }); } catch (e) {}
  return true;
}
function close(){ UI.on = false; watch(false); var r = root(); if (r) r.classList.remove('mok-on'); var h = D.getElementById('mok'); if (h) h.innerHTML = ''; }
function tabBtn(k, t, n, cls){ return '<button type="button" class="mok-tab' + (UI.tab === k ? ' on' : '') + '" data-mok-tab="' + k + '">' + t + (n != null ? ' <span class="mok-n' + (cls ? ' ' + cls : '') + '">' + n + '</span>' : '') + '</button>'; }
function draw(){
  if (!UI.on) return; var h = host(); if (!h) return;
  MC = {};
  var Q = questions(), live = Q.filter(function(x){ return !x.skipped; }).length, P = UI.tab === 'pnl' ? pnl() : null, DN = UI.tab === 'done' ? doneList() : null;
  if (UI.tab === 'wrong') wrong();   /* only while its tab is open */
  var html = '<div class="mok-hd"><h2>✅ Match &amp; approve</h2><button type="button" class="mok-a" data-mok="close">← Back to Accounting</button></div>' +
    '<div class="mok-sub" style="margin-bottom:8px">The CRM files an item by itself only on an exact job number / PO, an exact invoice number, a rule you approved, or (invoices and bills) a claim number, an address of one job or the job on the line. Everything else waits here as a question — nothing is guessed.</div>' +
    '<div class="mok-tabs">' + tabBtn('q', 'Questions', live, live ? 'hot' : 'ok') + tabBtn('done', 'Done by the CRM', null) + tabBtn('wrong', 'Wrong job?', WC.list ? WC.list.length : null, WC.list && WC.list.length ? 'hot' : 'ok') + tabBtn('rules', 'Rules', rulesAll().filter(function(r){ return !r.archived; }).length) + tabBtn('pnl', 'P&amp;L check', null) + '</div>';
  if (UI.msg) html += '<div class="mok-msg ' + (UI.bad ? 'bad' : 'good') + '" data-mok-msg>' + esc(UI.msg) + '</div>';
  if (UI.tab === 'q') html += qHtml(Q);
  else if (UI.tab === 'done') html += doneHtml(DN);
  else if (UI.tab === 'wrong') html += wrongHtml();
  else if (UI.tab === 'rules') html += rulesHtml();
  else if (UI.tab === 'pnl') html += pnlHtml(P);
  h.innerHTML = html;
  paint();
}
var KINDS = [['', 'Everything'], ['card', 'Card charges'], ['receipt', 'Receipts'], ['bill', 'Bills'], ['invoice', 'Customer invoices'], ['pay', 'Payments'], ['line', 'Statement lines'], ['check', 'Checks']];
function qHtml(Q){
  var f = low(UI.find), L = Q.filter(function(it){ return (!UI.kind || it.kind === UI.kind || (UI.kind === 'check' && it.kind === 'stmtflag')) && (!f || low([it.vendor, it.memo, it.title, it.amount, it.date, it.source].join(' ')).indexOf(f) >= 0); });
  var h = '<div class="mok-filter"><select class="mok-in" data-mok-kind>' + KINDS.map(function(k){ return '<option value="' + k[0] + '"' + (UI.kind === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') + '</select>' +
    '<input class="mok-in" data-mok-find placeholder="Find a vendor, memo or amount" value="' + esc(UI.find) + '" style="min-width:240px">' +
    '<span class="mok-sub">Asking about items from ' + esc(sinceDay()) + ' on (Rules tab).</span></div>';
  if (!L.length) return h + '<div class="mok-clean">Nothing is waiting for an answer. ✅</div>';
  h += L.slice(0, UI.shown).map(cardHtml).join('');
  if (L.length > UI.shown) h += '<button type="button" class="mok-a" data-mok="more">Show ' + Math.min(25, L.length - UI.shown) + ' more (' + (L.length - UI.shown) + ' left)</button>';
  return h;
}
function ev(k, v){ return v ? '<span>' + k + ': <b>' + esc(v) + '</b></span>' : ''; }
function cardHtml(it){
  var h = '<div class="mok-card' + (it.skipped ? ' skipped' : '') + '" data-mok-q="' + esc(it.id) + '">';
  h += '<div class="mok-q">' + esc(MO.question(it)) + (it.skipped ? '<span class="mok-tag">skipped today</span>' : '') + '</div>';
  h += '<div class="mok-ev">' + ev('From', it.source) + ev(it.kind === 'invoice' ? 'Customer' : 'Vendor', it.vendor) + ev('Date', it.date) + ev('Amount', money(it.amount)) + ev('Memo', memoTxt(it).slice(0, 160)) + ev('Line customer / job', it.line) + ev('Address', it.address) + ev('PO', it.po) + ev('Invoice #', it.invNum) +
    (it.file ? '<span><button type="button" class="mok-a" style="min-height:0;padding:2px 8px;font-size:12px" data-mok="file">📄 ' + esc(it.file.name || 'Open the file') + '</button></span>' : '') + '</div>';
  if (it.src === 'rec' && (it.kind === 'invoice' || it.kind === 'bill') && !it.why) { candsFor(it); if (it.decision && !it.decision.auto && it.decision.noJobAt) it.why = 'Its text names a place no job has.'; else if (it.decision && !it.decision.auto && it.kind === 'invoice') it.why = 'The customer\'s name alone does not say which job.'; }
  if (it.why || it.title) h += '<div class="mok-why">' + esc(it.why || it.title) + '</div>';
  if (it.kind === 'check') return h + '<div class="mok-acts"><button type="button" class="mok-a go" data-mok="checked">✓ Checked</button><button type="button" class="mok-a" data-mok="skip">Skip for now</button></div></div>';
  if (it.kind === 'stmtflag') return h + '<div class="mok-acts"><button type="button" class="mok-a go" data-mok="checked">This is a statement for several jobs</button><button type="button" class="mok-a" data-mok="realbill">It is a real separate bill</button><button type="button" class="mok-a" data-mok="skip">Skip for now</button></div></div>';
  if (it.kind === 'pay') return h + payHtml(it) + '</div>';
  var C = candsFor(it), side = sideOf(it), op = UI.open[it.id] || '';
  h += proposalHtml(it);
  if (C.length) h += C.map(function(c){ return '<div class="mok-cand" data-mok-pid="' + esc(c.pid) + '"><div class="t"><b>' + esc(jobLabel(c.pid) || c.name) + '</b><div class="mok-sub">Why: ' + esc(c.why) + '</div>' + effectHtml(c.pid, it.amount, side) + '</div><button type="button" class="mok-a go" data-mok="approve">✓ Approve</button></div>'; }).join('');
  else if (!proposal(it)) h += '<div class="mok-sub">No likely job found — pick the job, split it, or mark it not a job cost.</div>';
  var rm = UI.rem[it.id] || {};
  h += '<div class="mok-rem"><label><input type="checkbox" data-mok-rem' + (rm.on ? ' checked' : '') + '> Remember this: always file <b>' + esc(it.vendor || 'this vendor') + '</b> with</label><input class="mok-in" data-mok-pat value="' + esc(rm.pat != null ? rm.pat : MO.patternFor({ vendor: it.vendor, memo: it.memo, address: it.address })) + '" style="width:200px"><span>on it to the job I approve</span></div>';
  h += '<div class="mok-acts"><button type="button" class="mok-a" data-mok="pickopen">Pick another job</button>' +
    (it.canSplit ? '<button type="button" class="mok-a" data-mok="splitopen">Split across jobs</button>' : '') +
    (side === 'cost' ? '<button type="button" class="mok-a" data-mok="notjobopen">Not a job cost</button>' : '') +
    '<button type="button" class="mok-a" data-mok="skip">Skip for now</button></div>';
  if (op === 'pick') h += '<div class="mok-more" data-mok-box="pick"><input class="mok-in" data-mok-search placeholder="Type a job name, PO, address or customer" style="width:340px" value="' + esc(UI.focus === it.id ? UI.search || '' : '') + '"><div data-mok-hits>' + hitsHtml(it, UI.focus === it.id ? UI.search : '') + '</div></div>';
  if (op === 'split') h += splitHtml(it);
  if (op === 'notjob') h += '<div class="mok-more" data-mok-box="notjob"><select class="mok-in" data-mok-cat><option value="">Pick the category…</option>' + CATS.concat(isOwner() ? OWNER_CATS : []).map(function(c){ return '<option' + (UI.cat[it.id] === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select> <button type="button" class="mok-a go" data-mok="notjob">Save: not a job cost</button></div>';
  return h + '</div>';
}
function hitsHtml(it, q){
  q = low(q); if (q.length < 2) return '<div class="mok-sub">Type at least 2 letters.</div>';
  var L = projects().filter(function(p){ return !p.archived && low([p.name, p.autoPO, p.po, p.address, p.client, p.customer].join(' ')).indexOf(q) >= 0; }).slice(0, 8);
  if (!L.length) return '<div class="mok-sub">No job matches “' + esc(q) + '”.</div>';
  return L.map(function(p){ return '<div class="mok-cand" data-mok-pid="' + esc(p.id) + '"><div class="t"><b>' + esc(jobLabel(p.id)) + '</b><div class="mok-sub">' + esc([s(p.address).split(',')[0], s(p.client || p.customer), s(p.status)].filter(Boolean).join(' · ')) + '</div>' + effectHtml(p.id, it.amount, sideOf(it)) + '</div><button type="button" class="mok-a go" data-mok="pick">Use this job</button></div>'; }).join('');
}
function splitHtml(it){
  var rows = UI.split && UI.split.id === it.id ? UI.split.rows : [{ pid: '', amount: '' }, { pid: '', amount: '' }];
  UI.split = { id: it.id, rows: rows };
  var opts = function(sel){ return '<option value="">Pick a job…</option>' + projects().filter(function(p){ return !p.archived && MO.liveJob(p); }).sort(function(a, b){ return s(a.name).localeCompare(s(b.name)); }).map(function(p){ return '<option value="' + esc(p.id) + '"' + (s(sel) === s(p.id) ? ' selected' : '') + '>' + esc(jobLabel(p.id)) + '</option>'; }).join(''); };
  var sum = rows.reduce(function(t, r){ return t + Math.round(num(r.amount) * 100); }, 0) / 100, left = r2(Math.abs(it.amount) - sum);
  return '<div class="mok-more" data-mok-box="split">' + rows.map(function(r, i){ return '<div style="display:flex;gap:6px;margin:4px 0;flex-wrap:wrap"><select class="mok-in" data-mok-sp="' + i + '">' + opts(r.pid) + '</select><input class="mok-in" data-mok-sa="' + i + '" inputmode="decimal" placeholder="Amount" value="' + esc(r.amount) + '" style="width:110px"></div>'; }).join('') +
    '<div class="mok-sub" data-mok-left>' + (left === 0 ? 'Adds up to ' + money(Math.abs(it.amount)) + ' ✓' : 'Left to place: ' + money(left) + ' of ' + money(Math.abs(it.amount))) + '</div>' +
    '<div class="mok-acts"><button type="button" class="mok-a" data-mok="splitadd">＋ Another job</button><button type="button" class="mok-a go" data-mok="split">Save the split</button></div></div>';
}
function payHtml(it){
  var ref = s(it.invRef), nm = MO.nk(it.vendor);
  var L = invoices().filter(function(v){ return /^(client|customer)$/i.test(s(v.type) || 'client') && !v.deleted && openOf(v) > 0.004; });
  L.sort(function(a, b){ return (s(b.invNum) === ref) - (s(a.invNum) === ref) || (MO.nk(b.client).indexOf(nm.split(' ')[0]) === 0) - (MO.nk(a.client).indexOf(nm.split(' ')[0]) === 0) || Math.abs(openOf(a) - it.amount) - Math.abs(openOf(b) - it.amount); });
  var top = L.slice(0, 3);
  var h = top.map(function(v){ var why = s(v.invNum) === ref && ref ? 'the payment names invoice #' + ref : MO.nk(v.client).indexOf(nm.split(' ')[0]) === 0 ? 'the same customer' + (Math.abs(openOf(v) - it.amount) < 0.01 ? ', the same amount' : '') : 'an open invoice'; var over = it.amount > openOf(v) + 0.004;
    return '<div class="mok-cand" data-mok-inv="' + esc(v.id) + '" data-mok-pid="' + esc(v.pid) + '"><div class="t"><b>Invoice #' + esc(s(v.invNum) || v.id) + ' · ' + esc(v.client) + ' · still owes ' + money(openOf(v)) + '</b><div class="mok-sub">Why: ' + esc(why) + (v.pid ? ' · job: ' + esc(jobLabel(v.pid)) : '') + (over ? ' · <b style="color:#b91c1c">the payment is more than it owes</b>' : '') + '</div></div><button type="button" class="mok-a go" data-mok="payinv"' + (over ? ' disabled' : '') + '>✓ Approve</button></div>'; }).join('');
  h += '<div class="mok-acts"><select class="mok-in" data-mok-invpick><option value="">Pick another invoice…</option>' + L.slice(0, 300).map(function(v){ return '<option value="' + esc(v.id) + '">' + esc('#' + (s(v.invNum) || v.id) + ' · ' + s(v.client) + ' · owes ' + money(openOf(v))) + '</option>'; }).join('') + '</select><button type="button" class="mok-a" data-mok="skip">Skip for now</button></div>';
  return h;
}
function openOf(r){ if (/^paid$/i.test(s(r.status)) || r.paid === true) return 0; if (r.openBalance != null && r.openBalance !== '' && isFinite(parseFloat(r.openBalance))) return r2(r.openBalance); return r2(amtOf(r) - num(r.amountPaid)); }
function doneHtml(L){
  var h = '<div class="mok-sub" style="margin-bottom:8px">What the CRM filed by itself in the last 14 days, and why. ↩ Undo makes it a question again.</div>';
  if (!L.length) return h + '<div class="mok-clean">The CRM filed nothing by itself lately.</div>';
  return h + '<table class="mok-t"><tr><th>What</th><th>Job</th><th>Why the CRM was sure</th><th>When</th><th></th></tr>' + L.slice(0, 300).map(function(it){
    return '<tr data-mok-done="' + esc(it.id) + '"><td>' + esc(it.title || ((it.vendor || '') + ' ' + money(it.amount) + (it.date ? ' (' + it.date + ')' : ''))) + '</td><td>' + esc(jobLabel(it.pid) || '—') + '</td><td>' + esc(it.reason) + '</td><td>' + esc(s(it.at).slice(0, 10)) + '</td><td><button type="button" class="mok-a" data-mok="undo">↩ Undo</button></td></tr>'; }).join('') + '</table>';
}
function rulesHtml(){
  var L = rulesAll(), on = L.filter(function(r){ return !r.archived; }), arch = L.filter(function(r){ return r.archived; });
  var h = '<div class="mok-sub" style="margin-bottom:8px">A rule is made only when you tick “Remember this”. It files an item by itself only when the vendor AND the words / address match. Turn one off, or archive it (kept, never deleted).</div>';
  h += on.length ? '<table class="mok-t"><tr><th>Vendor</th><th>Words / address on it</th><th>→ Job</th><th>Made</th><th>Used</th><th></th></tr>' + on.map(function(r){ return '<tr data-mok-rule="' + esc(r.id) + '"><td>' + esc(r.vendor) + '</td><td>“' + esc(r.pattern) + '”</td><td>' + esc(jobLabel(r.pid) || '(job gone)') + '</td><td>' + esc(s(r.at).slice(0, 10)) + ' · ' + esc(r.by) + '</td><td>' + usesOf(r) + '</td><td><button type="button" class="mok-a" data-mok="ruleonoff">' + (r.on === false ? 'Turn on' : 'Turn off') + '</button> <button type="button" class="mok-a" data-mok="rulearch">Archive</button></td></tr>'; }).join('') + '</table>' : '<div class="mok-msg good">No rules yet.</div>';
  if (arch.length) h += '<details style="margin-top:10px"><summary>Archived rules (' + arch.length + ')</summary><table class="mok-t">' + arch.map(function(r){ return '<tr data-mok-rule="' + esc(r.id) + '"><td>' + esc(r.vendor) + '</td><td>“' + esc(r.pattern) + '”</td><td>' + esc(jobLabel(r.pid)) + '</td><td><button type="button" class="mok-a" data-mok="rulerestore">Restore</button></td></tr>'; }).join('') + '</table></details>';
  h += '<div class="mok-more" style="margin-top:14px"><b>Ask about items from</b> <input type="date" class="mok-in" data-mok-since value="' + esc(sinceDay()) + '"> <button type="button" class="mok-a" data-mok="since">Save</button><div class="mok-sub">Older items without a job are not asked about (they were filed before this screen).</div></div>';
  return h;
}
function pnlHtml(P){
  var cos = MO.COMPANIES.slice();
  var h = P.clean ? '<div class="mok-clean" data-mok-clean>P&amp;L is clean — nothing open since ' + esc(P.since) + '. ✅</div>' : '<div class="mok-msg bad" style="font-weight:700">' + P.open + ' thing' + (P.open === 1 ? '' : 's') + ' make the P&amp;L uncertain since ' + esc(P.since) + '.</div>';
  h += '<table class="mok-t" data-mok-pnl><tr><th>What makes the P&amp;L uncertain</th>' + cos.map(function(c){ return '<th>' + c + '</th>'; }).join('') + '<th>Company not known</th><th>Total</th><th></th></tr>' + P.lines.map(function(l){
    var tot = P.by.Total[l.k], known = cos.reduce(function(t, c){ return t + P.by[c][l.k].n; }, 0), unk = tot.n - known;
    return '<tr data-mok-line="' + l.k + '"><td>' + esc(l.t) + (l.later ? '<div class="mok-sub">Comes with the QuickBooks comparison (later).</div>' : '') + '</td>' + cos.map(function(c){ var x = P.by[c][l.k]; return '<td>' + (x.n ? x.n + ' · ' + usd0(x.amt) : '0') + '</td>'; }).join('') + '<td>' + unk + '</td><td><b data-mok-cnt="' + l.k + '">' + tot.n + '</b>' + (tot.n ? ' · ' + usd0(tot.amt) : '') + '</td><td>' + (tot.n ? (l.k === 'questions' ? '<button type="button" class="mok-a" data-mok-tab="q">Answer them</button>' : '<button type="button" class="mok-a" data-mok="pnlshow">Show</button>') : '') + '</td></tr>' +
      (UI.pnlShow === l.k ? '<tr><td colspan="' + (cos.length + 4) + '">' + arr(P.rows[l.k]).slice(0, 100).map(function(x){ return '<div class="mok-sub">' + esc(x.t) + '</div>'; }).join('') + '</td></tr>' : ''); }).join('') + '</table>';
  return h;
}

/* ── clicks / typing ── */
function say(r){ UI.msg = r && r.ok !== false ? (r.note || 'Done.') : ((r && r.error) || 'That did not work.'); UI.bad = !(r && r.ok !== false); draw(); return r; }
function patOf(card, raw){ var c = card && card.querySelector('[data-mok-rem]'), p = card && card.querySelector('[data-mok-pat]'); if (raw) return { on: !!(c && c.checked), pat: p ? p.value : '' }; return { remember: !!(c && c.checked), pattern: p ? s(p.value) : '' }; }
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-mok],[data-mok-tab],[data-mok-old]') : null; if (!t) return;
  var a = t.getAttribute('data-mok'), tb = t.getAttribute('data-mok-tab'), old = t.getAttribute('data-mok-old');
  if (old) { e.preventDefault(); close(); try { W._gcAcctSimple.open(old); } catch (x) {} return; }
  if (tb) { e.preventDefault(); UI.tab = tb; UI.shown = 25; UI.msg = ''; UI.pnlShow = ''; draw(); return; }
  if (!a) return;
  if (a === 'open') { e.preventDefault(); open('q'); return; }
  if (a === 'close') { close(); return; }
  if (a === 'more') { UI.shown += 25; draw(); return; }
  if (a === 'since') { var dv = D.querySelector('[data-mok-since]'); setSince(dv && dv.value).then(say); return; }
  if (a === 'pnlshow') { var ln = t.closest('[data-mok-line]'); UI.pnlShow = ln ? ln.getAttribute('data-mok-line') : ''; draw(); return; }
  var rr = t.closest('[data-mok-rule]');
  if (rr) { var rid = rr.getAttribute('data-mok-rule'), R = S.rules[rid] || {};
    if (a === 'ruleonoff') setRule(rid, { on: R.on === false }).then(function(x){ say({ ok: x.ok, note: R.on === false ? 'The rule is on.' : 'The rule is off — it files nothing until it is on again.' }); });
    if (a === 'rulearch') setRule(rid, { archived: true, on: false, archivedBy: myName(), archivedAt: nowIso() }).then(function(){ say({ ok: true, note: 'Archived (kept, not deleted).' }); });
    if (a === 'rulerestore') setRule(rid, { archived: false, on: true }).then(function(){ say({ ok: true, note: 'Restored.' }); });
    return; }
  var dr = t.closest('[data-mok-done]'); if (dr && a === 'undo') { t.disabled = true; undoDone(dr.getAttribute('data-mok-done')).then(say); return; }
  var mv = t.closest('[data-mok-mv]'); if (mv && a === 'mvundo') { t.disabled = true; undoMove(mv.getAttribute('data-mok-mv')).then(say); return; }
  if (a === 'wmany') { t.disabled = true; var ks = wrong().filter(function(x){ return x.prop && UI.tick[x.key]; }).map(function(x){ return x.key; }); wrongMany(ks).then(function(r){ UI.tick = {}; say(r); }); return; }
  var wc = t.closest('[data-mok-w]');
  if (wc) { var wk = wc.getAttribute('data-mok-w'), wx = wrongBy(wk); if (!wx) return say({ ok: false, error: 'That one changed in the meantime. Look again.' });
    if (a === 'wpickopen') { var wo = UI.open['w:' + wk]; UI.open = {}; UI.open['w:' + wk] = !wo; draw(); var wi = D.querySelector('[data-mok-w="' + wk.replace(/"/g, '') + '"] [data-mok-wsearch]'); if (wi) wi.focus(); return; }
    if (a === 'wmake') { makeJob({ rec: wx.rec, memo: wx.memo, work: wx.work, place: wx.noJobAt }, function(pid){ wrongDo(wk, 'pick', pid).then(say); }); return; }
    t.disabled = true; var wp = t.closest('[data-mok-pid]');
    wrongDo(wk, a === 'wok' ? 'ok' : a === 'wstay' ? 'stay' : 'pick', wp ? wp.getAttribute('data-mok-pid') : '').then(function(r){ delete UI.tick[wk]; UI.open = {}; say(r); }); return; }
  var card = t.closest('[data-mok-q]'); if (!card) return;
  var id = card.getAttribute('data-mok-q'), it = byId(id); if (!it) return say({ ok: false, error: 'That item is not waiting any more.' });
  if (a === 'file') { var f = it.file; try { if (f.ref && typeof W._gcOpenRef === 'function') W._gcOpenRef(f.ref, f.name); else if (f.url) W.open(f.url, '_blank'); } catch (x) {} return; }
  if (a === 'pickopen' || a === 'splitopen' || a === 'notjobopen') { var k = a.replace('open', ''), was = UI.open[id]; UI.open = {}; UI.open[id] = was === k ? '' : k; UI.focus = id; UI.search = ''; if (k === 'split') UI.split = null; draw(); var inp = D.querySelector('[data-mok-q="' + id.replace(/"/g, '') + '"] [data-mok-search]'); if (inp) inp.focus(); return; }
  if (a === 'makejob') { var pj = proposal(it); if (pj) makeJob({ rec: it.src === 'rec' ? it.rec : { id: it.id, type: it.kind === 'invoice' ? 'client' : 'sub', client: it.vendor, sub: it.vendor, amt: it.amount, invNum: it.invNum, date: it.date, qbCust: s(obj(it.need && it.need.rec).cust) }, memo: it.memo, work: pj.work, place: pj.place }, function(pid){ var again = byId(id); if (again) approve(again, pid, { how: 'picked', why: 'its job was just made' }).then(say); else draw(); }); return; }
  if (a === 'splitadd') { if (UI.split && UI.split.id === id) UI.split.rows.push({ pid: '', amount: '' }); draw(); return; }
  t.disabled = true;
  var cand = t.closest('[data-mok-pid]'), pid = cand ? cand.getAttribute('data-mok-pid') : '';
  if (a === 'approve' || a === 'pick') { var c0 = arr(it.cands).filter(function(c){ return c.pid === pid; })[0]; answer(id, a, Object.assign({ pid: pid, why: c0 ? c0.why : 'picked by search' }, patOf(card))).then(say); return; }
  if (a === 'payinv') { answer(id, 'approve', { pid: pid || 'x', inv: cand.getAttribute('data-mok-inv') }).then(say); return; }
  if (a === 'split') { answer(id, 'split', { parts: arr(UI.split && UI.split.rows).map(function(r){ return { pid: r.pid, amount: num(r.amount) }; }) }).then(function(r){ if (r && r.ok) { UI.split = null; UI.open = {}; } say(r); }); return; }
  if (a === 'notjob') { var sel = card.querySelector('[data-mok-cat]'); answer(id, 'notjob', { cat: sel ? sel.value : '' }).then(say); return; }
  if (a === 'checked' || a === 'realbill' || a === 'skip' || a === 'small') { answer(id, a).then(say); return; }
}, true);
D.addEventListener('input', function(e){
  var t = e.target; if (!t || !t.closest || !t.closest('#mok')) return;
  if (t.hasAttribute('data-mok-find')) { UI.find = t.value; UI.shown = 25; clearTimeout(UI.ft); UI.ft = ST(function(){ draw(); var f = D.querySelector('[data-mok-find]'); if (f) { f.focus(); try { f.setSelectionRange(f.value.length, f.value.length); } catch (x) {} } }, 250); return; }
  if (t.hasAttribute('data-mok-pat')) { var pc = t.closest('[data-mok-q]'); if (pc) UI.rem[pc.getAttribute('data-mok-q')] = patOf(pc, true); return; }
  if (t.hasAttribute('data-mok-wsearch')) { var wb = t.closest('[data-mok-w]'), wq = low(t.value), hb = wb && wb.querySelector('[data-mok-whits]'); if (hb) hb.innerHTML = wq.length < 2 ? '<div class="mok-sub">Type at least 2 letters.</div>' : projects().filter(function(p){ return !p.archived && low([p.name, p.autoPO, p.po, p.address, p.client, p.customer].join(' ')).indexOf(wq) >= 0; }).slice(0, 8).map(function(p){ return '<div class="mok-cand" data-mok-pid="' + esc(p.id) + '"><div class="t"><b>' + esc(jobLabel(p.id)) + '</b><div class="mok-sub">' + esc([s(p.address).split(',')[0], s(p.client || p.customer), s(p.status)].filter(Boolean).join(' · ')) + '</div></div><button type="button" class="mok-a go" data-mok="wpick">Use this job</button></div>'; }).join('') || '<div class="mok-sub">No job matches.</div>'; return; }
  if (t.hasAttribute('data-mok-search')) { var card = t.closest('[data-mok-q]'), it = card && byId(card.getAttribute('data-mok-q')); UI.search = t.value; UI.focus = it ? it.id : ''; var box = card && card.querySelector('[data-mok-hits]'); if (box && it) box.innerHTML = hitsHtml(it, t.value); return; }
  if (t.hasAttribute('data-mok-sa')) { var i = +t.getAttribute('data-mok-sa'); if (UI.split && UI.split.rows[i]) UI.split.rows[i].amount = t.value; var c2 = t.closest('[data-mok-q]'), it2 = c2 && byId(c2.getAttribute('data-mok-q')), lf = c2 && c2.querySelector('[data-mok-left]'); if (lf && it2) { var sum = UI.split.rows.reduce(function(x, r){ return x + Math.round(num(r.amount) * 100); }, 0) / 100, left = r2(Math.abs(it2.amount) - sum); lf.textContent = left === 0 ? 'Adds up to ' + money(Math.abs(it2.amount)) + ' ✓' : 'Left to place: ' + money(left) + ' of ' + money(Math.abs(it2.amount)); } return; }
}, true);
D.addEventListener('change', function(e){
  var t = e.target; if (!t || !t.closest || !t.closest('#mok')) return;
  if (t.hasAttribute('data-mok-tick')) { UI.tick[t.getAttribute('data-mok-tick')] = t.checked; var bm = D.querySelector('[data-mok="wmany"]'), nk0 = wrong().filter(function(x){ return x.prop && UI.tick[x.key]; }).length; if (bm) { bm.disabled = !nk0; bm.textContent = '✓ OK for the ' + (nk0 || '') + ' ticked'; } return; }
  if (t.hasAttribute('data-mok-kind')) { UI.kind = t.value; UI.shown = 25; draw(); return; }
  if (t.hasAttribute('data-mok-rem') || t.hasAttribute('data-mok-pat')) { var rc = t.closest('[data-mok-q]'); if (rc) UI.rem[rc.getAttribute('data-mok-q')] = patOf(rc, true); return; }
  if (t.hasAttribute('data-mok-cat')) { var cc = t.closest('[data-mok-q]'); if (cc) UI.cat[cc.getAttribute('data-mok-q')] = t.value; return; }   /* kept across redraws */
  if (t.hasAttribute('data-mok-sp')) { var i = +t.getAttribute('data-mok-sp'); if (UI.split && UI.split.rows[i]) UI.split.rows[i].pid = t.value; return; }
  if (t.hasAttribute('data-mok-invpick') && t.value) { var card = t.closest('[data-mok-q]'); var v = invoices().filter(function(x){ return s(x.id) === t.value; })[0]; answer(card.getAttribute('data-mok-q'), 'pick', { pid: s(v && v.pid) || 'x', inv: t.value }).then(say); }
}, true);
/* the button only (page-side, like ACCTSIMPLE's own 1.5 s paint) — nothing here reaches the cloud */
SI(function(){ if (!D.hidden && root()) paint(); }, 1500);
W._gcMatchOkUI = { open: open, close: close, draw: draw, paint: paint, questions: function(){ return questions(true); }, answer: answer, done: doneList, undoDone: undoDone, rules: rulesAll, setRule: setRule, setSince: setSince, pnl: pnl, pull: pull,
  state: function(){ return { S: S, UI: UI }; }, canUse: canUse, count: count,
  wrong: function(){ return wrong(true); }, wrongDo: wrongDo, wrongMany: wrongMany, moved: movedLately, undoMove: undoMove, proposal: function(id){ var it = byId(id); return it ? proposal(it) : null; } };
try { console.log('[GC] ✅ Match & approve — one certain-match rule, the office answers the rest (patch MATCHOK)'); } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
</script>
