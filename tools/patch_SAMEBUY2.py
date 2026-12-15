#!/usr/bin/env python3
"""patch SAMEBUY2 (coordinator fixes 12/15 before SAMEBUY can ship; owner decisions):
  A. NO browser timer: the same-purchase check runs when the expenses CHANGE (a save, an import, a cloud sync — the CRM's own state-change
     hook window.__gcCrmBox, one deferred run per burst of changes) and when 📧 Receipts e-mailed in opens. Archiving writes happen only
     as a result of that change / open. (The server's pass is in the scheduled mail sync: netlify/functions/mail-all.js → money-box.sameSweep.)
  B1. Any staff (by role: not a sub / customer / vendor) can "↪ Move to another job" an e-mailed receipt's expense — To-Do →
     "↪ E-mailed receipts on jobs (n)" (last 45 days; amounts only for the office + admins). The rest of 📧 Receipts stays office + admins.
  B3. The old "Duplicate expense/charge detector" is folded into the one check (window._gcSameBuy): its look-alike list comes from the check,
     its Delete ARCHIVES the extra copy (linked to the one kept: archived, _dupOf, status 'duplicate'), its merge archives instead of
     dropping. Never deletes. The dashboard's "👯 possible duplicate charges" opens the ⚠ Same purchase? list (office + admins).
  B5. A dropped statement (📥 Drop invoices & receipts: the reader says "statement") goes to the server as kind 'statement' — kept, never
     booked, the same bank / supplier statement check and notice as an e-mailed one; the drop list says so (🏦).
  Also: "not the same" (notSameAs) keeps every id (the list helper dropped strings).
Idempotent: a 2nd run says "already patched". Needs tools/patch_ALLRECEIPTS.py and tools/patch_SAMEBUY.py first.
"""
import sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'index.html')
MARK = '/*SAMEBUY2*/'

src = open(P, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)
if '/*SAMEBUY*/' not in src:
    sys.exit('patch_SAMEBUY2: run tools/patch_SAMEBUY.py first')

def rep(old, new, count=1):
    global src
    n = src.count(old)
    if n != count:
        sys.exit('patch_SAMEBUY2: expected %d of %r, found %d' % (count, old[:90], n))
    src = src.replace(old, new)

# ── A. the sweep: on change / on open, never on a timer ──
i = src.index('var SB_AT = 0;\n')
j = src.index('function sbLine(e){', i)
src = src[:i] + r'''/* patch SAMEBUY2: runs when the expenses change (the CRM's state-change hook: a save, an import, a cloud sync) and when 📧 Receipts opens —
   never on a timer. One deferred run per burst of changes; it writes only when a pair needs it (so its own write does not start it again). */ ''' + MARK + r'''
var SB_SIG = '', SB_LAST = null, SB_DUE = 0;
function strs(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null && typeof x !== 'object'; }).map(s) : []; }
function sbExp(id){ return arr(crm().expenses).filter(function(e){ return e && s(e.id) === s(id); })[0] || null; }
function sbList(){ var B = W._gcSameBuy; if (!B) return [];
  return arr(crm().expenses).filter(function(e){ if (!e || e.deleted) return false;
    if (e._dupOf && e.sameBuy && !e.sameBuy.ok) return true;   /* archived by the check: shown so a person can undo it */
    return !!s(e.maybeDupOf) && B.live(e) && strs(e.notSameAs).indexOf(s(e.maybeDupOf)) < 0 && !!sbExp(e.maybeDupOf); }); }
function sbSet(id, f){ if (typeof W._setExpenses !== 'function') return false; W._setExpenses(function(prev){ return (Array.isArray(prev) ? prev : []).map(function(e){ return e && s(e.id) === s(id) ? f(e) : e; }); }); try { if (W._gcPushAll) later(function(){ W._gcPushAll(); }, 900); } catch (er) {} return true; }
function sbSig(l){ var h = 0, n = 0; l.forEach(function(e){ n++; var k = s(e.id) + '|' + s(e.amt) + '|' + (e.archived ? 1 : 0) + '|' + s(e._dupOf) + '|' + s(e.maybeDupOf) + '|' + strs(e.notSameAs).length + '|' + s(e.status) + '|' + s(e.invNum || e.ticketNo) + '|' + s(e.date); for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) | 0; }); return n + ':' + h; }
function sbSweep(force){
  var B = W._gcSameBuy; if (!B || typeof W._setExpenses !== 'function' || !moneyPerson()) return 0;
  var list = arr(crm().expenses), sg = sbSig(list);
  if (!force && sg === SB_SIG) return 0;
  SB_SIG = sg;
  var r = B.sweep(list), auto = !!(W._gcAutoOn && W._gcAutoOn('mailed_invoice_booking'));
  if (!auto) { r.flag = r.flag.concat(r.archive.map(function(x){ return { id: x.id, other: x.keep, why: x.why + ' (sure)' }; })); r.archive = []; }
  var by = {}; list.forEach(function(e){ by[s(e.id)] = e; });
  var A = {}, F = {}, K = {}, at = nowIso();
  r.archive.forEach(function(x){ A[x.id] = x; (K[x.keep] = K[x.keep] || []).push(x); });
  r.flag.forEach(function(x){ var e = by[x.id]; if (e && s(e.maybeDupOf) !== s(x.other) && !F[x.id]) F[x.id] = x; });
  var n = Object.keys(A).length + Object.keys(F).length;
  if (!n) return 0;
  W._setExpenses(function(prev){ return (Array.isArray(prev) ? prev : []).map(function(e){ if (!e) return e; var id = s(e.id);
    if (A[id]) return Object.assign({}, e, { archived: true, _dupOf: A[id].keep, statusWas: s(e.status), status: 'duplicate', sameBuy: { keep: A[id].keep, why: A[id].why, at: at, by: 'same-purchase check' }, updatedAt: at });
    if (K[id]) return Object.assign({}, e, { sameAs: arr(e.sameAs).concat(K[id].map(function(x){ return { id: x.id, why: x.why, at: at }; })).slice(-20), updatedAt: at });
    if (F[id] && s(e.maybeDupOf) !== s(F[id].other)) return Object.assign({}, e, { maybeDupOf: F[id].other, maybeDupWhy: F[id].why, updatedAt: at });
    return e; }); });
  try { if (W._gcPushAll) later(function(){ W._gcPushAll(); }, 900); } catch (er) {}
  return n;
}
function sbChanged(){ if (SB_DUE) return; SB_DUE = later(function(){ SB_DUE = 0; try { sbSweep(); } catch (e) {} }, 300); }
(function(){ var prev = W.__gcCrmBox; W.__gcCrmBox = function(o){ var r = typeof prev === 'function' ? prev(o) : o; try { if (o && o.expenses && o.expenses !== SB_LAST) { SB_LAST = o.expenses; sbChanged(); } } catch (e) {} return r; }; })();
W._gcOpenSameBuy = function(){ if (!moneyPerson()) { if (typeof W._gcOpenDuplicates === 'function') W._gcOpenDuplicates(); return; } AR_TAB = 'same'; openReceipts(); };
/* patch SAMEBUY2 (owner: "so they can move to correct job"): ANY staff (by role) moves an e-mailed receipt's expense to another job */
function arStaff(){ var u = me(); if (isMM() || (!s(u.name) && !s(u.email))) return false; return !/^(sub|subcontractor|customer|client|vendor|portal|guest)\b/i.test(s(u.role)); }
function arMovable(){ var cut = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
  return arr(crm().expenses).filter(function(e){ return e && s(e.mailId) && e.deleted !== true && !e.archived && !e._dupOf && !/void|reject|denied|duplicate/i.test(s(e.status)) && s(e.date || e.enteredAt).slice(0, 10) >= cut; })
    .sort(function(a, b){ return s(b.date || b.enteredAt).localeCompare(s(a.date || a.enteredAt)); }).slice(0, 60); }
function openMove(){
  if (!arStaff()) return;
  var old = D.querySelector('.gc-mm-ov'); if (old) old.remove(); css();
  var L = arMovable(), mp = moneyPerson();
  var ov = D.createElement('div'); ov.className = 'gc-mm-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gc-linked', '1'); ov.setAttribute('data-ar-moveov', '1');
  ov.innerHTML = '<div class="gc-mm-card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font-size:16px">↪ E-mailed receipts on jobs (' + L.length + ')</b><button type="button" data-mm-x style="border:none;background:none;font-size:18px;cursor:pointer" aria-label="Close">✕</button></div>' +
    '<div style="font-size:12.5px;color:#475569;margin-top:4px">On the wrong job? Pick the right one and ↪ Move — only the job changes, and the old job is kept in its history. Nothing is sent to anyone.</div>' +
    L.map(function(e, i){ var p = projects().filter(function(q){ return s(q.id) === s(e.pid); })[0];
      return '<div class="gc-mm-row" data-i="' + i + '"><div style="font-weight:600">' + esc(s(e.vendor || e.payee) || 'Receipt') + (mp && e.amt != null ? ' · ' + (Number(e.amt) < 0 ? '−$' : '$') + Math.abs(Number(e.amt) || 0).toFixed(2) : '') + '</div>' +
        '<div style="font-size:12px;color:#64748b">' + esc(s(e.date).slice(0, 10)) + ' · ' + (p ? 'On ' + esc(s(p.name)) : e.overhead ? 'Office / overhead' : 'No job yet') + (e.matchWhy ? ' — ' + esc(s(e.matchWhy).slice(0, 90)) : '') + (arr(e.moves).length ? ' · moved ' + arr(e.moves).length + '×' : '') + '</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center"><select data-ar-to style="flex:1;min-width:200px;padding:6px">' + arJobOptions('', []) + '</select><button type="button" class="gcx-b gcx-p" data-ar-move>↪ Move to another job</button></div><div data-mm-msg style="font-size:12.5px;margin-top:4px"></div></div>'; }).join('') +
    (L.length ? '' : '<div style="padding:16px;text-align:center;color:#16a34a">None in the last 45 days.</div>') + '</div>';
  D.body.appendChild(ov);
  ov.addEventListener('click', function(ev){
    if (ev.target === ov || (ev.target.closest && ev.target.closest('[data-mm-x]'))) { ov.remove(); return; }
    var row = ev.target.closest && ev.target.closest('.gc-mm-row'); if (!row || !ev.target.closest('[data-ar-move]')) return;
    var e = L[+row.getAttribute('data-i')], to = s(row.querySelector('[data-ar-to]').value), msg = row.querySelector('[data-mm-msg]');
    if (!to) { msg.textContent = 'Pick the job to move it to.'; return; }
    if (arMove(e.id, to)) msg.textContent = '✓ Moved' + (to === '__office' ? ' to office / overhead' : ' to ' + s((projects().filter(function(p){ return s(p.id) === to; })[0] || {}).name)) + ' — the old job is kept in its history.';
    else msg.textContent = 'The CRM is still loading — try again in a moment.';
  });
}
''' + src[j:]

# the old 30-second tick call goes
rep("    try { sbSweep(); } catch (e) {}   /*SAMEBUY*/\n", "")
# 📧 Receipts opens → the check runs once (writes only if a pair needs it)
rep("function openReceipts(){\n  var old = D.querySelector('.gc-mm-ov'); if (old) old.remove();",
    "function openReceipts(){\n  try { sbSweep(true); } catch (e) {}   " + MARK + "\n  var old = D.querySelector('.gc-mm-ov'); if (old) old.remove();")
# "not the same" keeps every id
rep("notSameAs: arr(x.notSameAs).concat(", "notSameAs: strs(x.notSameAs).concat(", 4)
# B1: the To-Do chip for staff who are not office / admins
rep("  var n = moneyPerson() ? receipts().length : 0;\n  if (!mount || !n) { if (host) host.remove(); return; }",
    "  var mp = moneyPerson(), n = mp ? receipts().length : 0, mv = !mp && arStaff() ? arMovable().length : 0;   " + MARK + "\n  if (!mount || !(n || mv)) { if (host) host.remove(); return; }")
rep("host.addEventListener('click', function(ev){ if (ev.target.closest && ev.target.closest('[data-mm-open]')) openReceipts(); });",
    "host.addEventListener('click', function(ev){ if (ev.target.closest && ev.target.closest('[data-mm-open]')) openReceipts(); else if (ev.target.closest && ev.target.closest('[data-mv-open]')) openMove(); });")
rep("  var html = '<button type=\"button\" class=\"gcx-b gcx-p\" data-mm-open style=\"border:1px solid #0f766e;background:#0f766e;color:#fff;border-radius:8px;padding:7px 12px;font-weight:700;cursor:pointer\">📧 Receipts e-mailed in (' + n + ')</button>';",
    "  var html = mp ? '<button type=\"button\" class=\"gcx-b gcx-p\" data-mm-open style=\"border:1px solid #0f766e;background:#0f766e;color:#fff;border-radius:8px;padding:7px 12px;font-weight:700;cursor:pointer\">📧 Receipts e-mailed in (' + n + ')</button>'\n"
    "    : '<button type=\"button\" class=\"gcx-b\" data-mv-open style=\"border:1px solid #0f766e;background:#fff;color:#0f766e;border-radius:8px;padding:7px 12px;font-weight:700;cursor:pointer\">↪ E-mailed receipts on jobs (' + mv + ')</button>';")
rep("W._gcMoneyMail = { sbSweep: sbSweep, sbList: sbList,", "W._gcMoneyMail = { openMove: openMove, arMovable: arMovable, arStaff: arStaff, sbSweep: sbSweep, sbList: sbList,")

# ── B3. the old duplicate detector: folded in, archive never delete ──
rep("/* ===== Duplicate expense/charge detector: flag look-alikes, let user merge or delete ===== */",
    "/* ===== Duplicate expense/charge detector: flag look-alikes, let user merge or archive (patch SAMEBUY2: never delete) ===== */")
rep('''            +'<button onclick="window._gcDeleteDuplicate(\\''+e.id+'\\')" style="flex:none;background:#fee2e2;color:#991b1b;border:none;border-radius:6px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer">Delete</button>\'''',
    '''            +'<button onclick="window._gcDeleteDuplicate(\\''+e.id+'\\')" style="flex:none;background:#fef3c7;color:#92400e;border:none;border-radius:6px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer">Archive (same purchase)</button>\'''')
rep("background:#0f1d2f;color:#fff;border:none;border-radius:7px;padding:9px", "background:#0f766e;color:#fff;border:none;border-radius:7px;padding:9px")
rep("Same vendor + same amount within 3 days. Delete the extra", "The same purchase (the same e-mail, file or receipt #), or the same vendor + amount within 3 days. Archive the extra")
rep("  console.log('[GC] Duplicate charge detector ready.');",
    r'''  /* patch SAMEBUY2 (owner decision 12/15): folded into THE one same-purchase check (window._gcSameBuy). Never deletes: the extra copy is
     archived and linked to the one kept (archived, _dupOf, status 'duplicate'); a pair someone marked "not the same" is left alone. */ ''' + MARK + r'''
  (function(){
    function S(v){ return String(v==null?'':v); }
    function strs(v){ return Array.isArray(v) ? v.filter(function(x){ return x!=null && typeof x!=='object'; }).map(S) : []; }
    function who(){ try{ var u=window._gcMeUser&&window._gcMeUser(); return (u&&(u.name||u.email))||'office'; }catch(e){ return 'office'; } }
    var oldFind=window._gcFindDuplicateExpenses;
    window._gcFindDuplicateExpenses=function(){
      var B=window._gcSameBuy; if(!B) return oldFind();
      var ex=(crm().expenses)||[], by={}; ex.forEach(function(e){ if(e&&e.id) by[S(e.id)]=e; });
      var r=B.sweep(ex), sets={}, order=[], pairs=r.archive.map(function(x){ return [x.keep,x.id]; }).concat(r.flag.map(function(x){ return [x.other,x.id]; }));
      ex.forEach(function(e){ if(e&&e.maybeDupOf&&B.live(e)&&by[S(e.maybeDupOf)]&&B.live(by[S(e.maybeDupOf)])&&strs(e.notSameAs).indexOf(S(e.maybeDupOf))<0) pairs.push([S(e.maybeDupOf),S(e.id)]); });
      pairs.forEach(function(p){ var k=S(p[0]), o=by[S(p[1])]; if(!by[k]||!o) return; if(!sets[k]){ sets[k]=[by[k]]; order.push(k); } if(sets[k].indexOf(o)<0) sets[k].push(o); });
      return order.map(function(k){ return sets[k]; });
    };
    function archiveOne(e, keepId, why){ var at=new Date().toISOString(); return Object.assign({}, e, { archived:true, _dupOf:keepId, statusWas:S(e.status), status:'duplicate', sameBuy:{ keep:keepId, why:why, at:at, by:who(), ok:true }, updatedAt:at }); }
    function write(map){
      if(typeof window._setExpenses!=='function') return false;
      window._setExpenses(function(prev){ return (Array.isArray(prev)?prev:[]).map(function(e){ return e&&map[S(e.id)]?map[S(e.id)](e):e; }); });
      try{ if(window._gcPushAll) setTimeout(function(){ window._gcPushAll(); }, 900); }catch(er){}
      return true;
    }
    function reopen(){ try{ if(document.getElementById('_dupWrap')) window._gcOpenDuplicates(); }catch(e){} }
    window._gcDeleteDuplicate=function(id){   /* archive, never delete */
      id=S(id); var keep='';
      window._gcFindDuplicateExpenses().forEach(function(set){ if(!keep&&set.some(function(e){ return S(e.id)===id; })){ var k=set.filter(function(e){ return S(e.id)!==id; })[0]; if(k) keep=S(k.id); } });
      var m={}; m[id]=function(e){ return archiveOne(e, keep, 'archived as the same charge'); };
      write(m); reopen();
    };
    window._gcMergeDuplicateSet=function(ids){   /* keep the most complete one; the others archived (linked to it), never dropped */
      var idList; try{ idList=JSON.parse(decodeURIComponent(ids)); }catch(e){ idList=[]; }
      var ex=(crm().expenses)||[], set=ex.filter(function(e){ return e&&idList.indexOf(e.id)>=0; });
      if(set.length<2) return;
      var keeper=set.find(function(e){ return e.pid; })||set.find(function(e){ return e.desc; })||set[0], fill={};
      set.forEach(function(e){ if(e.id===keeper.id) return; if(!keeper.pid&&e.pid&&!fill.pid){ fill.pid=e.pid; fill.projName=e.projName||keeper.projName; } if(!keeper.desc&&e.desc&&!fill.desc) fill.desc=e.desc; if(!keeper.category&&e.category&&!fill.category) fill.category=e.category; if(!keeper.vendor&&e.vendor&&!fill.vendor) fill.vendor=e.vendor; });
      var m={}, at=new Date().toISOString(), others=set.filter(function(e){ return e.id!==keeper.id; });
      m[S(keeper.id)]=function(e){ return Object.assign({}, e, fill, { sameAs:(Array.isArray(e.sameAs)?e.sameAs:[]).concat(others.map(function(o){ return { id:S(o.id), why:'merged into one', at:at }; })).slice(-20), updatedAt:at }); };
      others.forEach(function(o){ m[S(o.id)]=function(e){ return archiveOne(e, S(keeper.id), 'merged into one'); }; });
      write(m); reopen();
    };
  })();
  console.log('[GC] Duplicate charge detector ready.');''')
rep('sub:"Tap to review — delete the extra or merge into one"', 'sub:"Tap to review — archive the extra or keep both"')
rep("a._action===\"dupes\"?'onclick=\"window._gcOpenDuplicates()\" '", "a._action===\"dupes\"?'onclick=\"(window._gcOpenSameBuy||window._gcOpenDuplicates)()\" '")

# ── B5. a dropped statement → kind 'statement' (kept, never booked; the statement check + notice) ──
rep("kind: it.read ? it.kind : 'other', read: read }]);", "kind: it.aiKind === 'statement' ? 'statement' : it.read ? it.kind : 'other', read: read }]);   " + MARK)
rep("function outcomeOf(rec, it){\n  var si = rec.si || {};",
    r'''function stmtOut(rec){   /* patch SAMEBUY2: a dropped statement — kept, never booked */
  var st = rec.stmt || {};
  if (rec.bank) { var miss = arr(st.lines).filter(function(l){ return l.status === 'none' || l.status === 'refund-none'; }).length;
    return { k: 'statement', why: 'kept as a card / bank statement — never booked; ' + (miss ? miss + ' line' + (miss === 1 ? '' : 's') + ' with no receipt in the CRM → the office To-Do' : 'every line matches the CRM ✓'), link: { t: 'mm', id: rec.id }, mm: rec.id }; }
  return { k: 'statement', why: 'kept as a supplier statement — never booked; checked against the CRM → Accounting → 🧾 Supplier statements', link: { t: 'mm', id: rec.id }, mm: rec.id };
}
function outcomeOf(rec, it){
  if (rec && rec.kind === 'statement') return stmtOut(rec);
  var si = rec.si || {};''')
rep("var KINDS = [['attached', '📎'], ['subinv', '🧾'], ['expense', '✅'], ['needs', '📥'], ['dup', '♻️'], ['error', '⚠️']];",
    "var KINDS = [['attached', '📎'], ['subinv', '🧾'], ['expense', '✅'], ['needs', '📥'], ['statement', '🏦'], ['dup', '♻️'], ['error', '⚠️']];")
rep("  var L = batchOf(batch || Q.view || lastBatch()), c = { attached: 0, subinv: 0, expense: 0, needs: 0, dup: 0, error: 0 }",
    "  var L = batchOf(batch || Q.view || lastBatch()), c = { attached: 0, subinv: 0, expense: 0, needs: 0, statement: 0, dup: 0, error: 0 }")
rep("  if (c.dup) parts.push({ k: 'dup', t: c.dup + ' duplicate' + (c.dup === 1 ? '' : 's') + ' skipped' });",
    "  if (c.statement) parts.push({ k: 'statement', t: c.statement + ' statement' + (c.statement === 1 ? '' : 's') + ' kept (never booked)' });\n  if (c.dup) parts.push({ k: 'dup', t: c.dup + ' duplicate' + (c.dup === 1 ? '' : 's') + ' skipped' });")
rep("dup: 'already in the CRM — skipped', error: 'not taken' };", "dup: 'already in the CRM — skipped', statement: 'kept as a statement (never booked)', error: 'not taken' };")
rep("  if (c.dup) parts.push(c.dup + ' already in the CRM (skipped)');",
    "  if (c.statement) parts.push(c.statement + ' statement' + (c.statement === 1 ? '' : 's') + ' kept (never booked)');\n  if (c.dup) parts.push(c.dup + ' already in the CRM (skipped)');")

open(P, 'w', encoding='utf-8').write(src)
print('patched')
