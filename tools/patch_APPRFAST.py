#!/usr/bin/env python3
"""Idempotent patch APPRFAST (stage 1 r10f + stage 2 owner 12/11 — see below): the Approvals tab answers a tap in well under 100 ms with ~100-150 approvals.

The order of importance (patch APPRORDER) looked each row's own record up again for every row: rawFor() asked
_gcCustApprovals() for the whole customer queue (a copy of it, plus the "waiting on me" list SORTED again) and
re-read gc_sub_approvals from this computer's storage, once per row, and twice per row per sort (tier + date), so a
sort of n rows was n x (copy + sort of the queue). 140 approvals: 150-250 ms per tap on the tab's chips plus 300-600 ms
of busy page. The queue, the sub approvals and the invoices are now indexed by id once (kept 300 ms, so one paint
reads them once); the same first match wins as before, so the order and the chips are exactly the same."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '/* patch APPRFAST: one index'   # stage 1 (r10f)
MARK2 = '__GC_PATCH_APPRFAST2__'          # stage 2 (owner 12/11)
if MARK in t and MARK2 in t: print('APPRFAST: already patched'); sys.exit(0)
import os
HERE = os.path.dirname(os.path.abspath(__file__))

def once(old, new):
    global t
    n = t.count(old)
    assert n == 1, ('APPRFAST anchor count != 1', n, old[:90])
    t = t.replace(old, new)

if MARK not in t:
    once("""function queueAll(){ try { var c = W._gcCustApprovals ? W._gcCustApprovals() : null; return arr(c && c.all); } catch (e) { return []; } }
    function invById(id){ var l = arr((W._crm || {}).invoices); for (var i = 0; i < l.length; i++) if (l[i] && s(l[i].id) === s(id)) return l[i]; return null; }
    function rawFor(r){
      if (!r) return null;
      if (r.__raw) return r.__raw;
      var id = s(r.id);
      if (r.src === 'queue') return queueAll().filter(function(x){ return s(x.id) === id; })[0] || null;
      if (r.src === 'sub') return lsList('gc_sub_approvals').filter(function(x){ return s(x.id) === id || s(x.invId) === id; })[0] || null;
      if (r.src === 'inv') return invById(id);""",
    """function queueAll(){ try { var c = W._gcCustApprovals ? W._gcCustApprovals() : null; return arr(c && c.all); } catch (e) { return []; } }
    /* patch APPRFAST: one index of the queue / sub approvals / invoices per paint (300 ms), the first match wins as before */
    var IDX = null;
    function idx(){
      var now = Date.now(), inv = (W._crm || {}).invoices;
      if (IDX && now - IDX.at < 300 && IDX.invL === inv) return IDX;
      var q = {}, sub = {}, iv = {};
      queueAll().forEach(function(x){ var k = s(x && x.id); if (!(k in q)) q[k] = x; });
      lsList('gc_sub_approvals').forEach(function(x){ if (!x) return; var a = s(x.id), b = s(x.invId); if (!(a in sub)) sub[a] = x; if (!(b in sub)) sub[b] = x; });
      arr(inv).forEach(function(x){ if (!x) return; var k = s(x.id); if (!(k in iv)) iv[k] = x; });
      IDX = { at: now, invL: inv, q: q, sub: sub, inv: iv };
      return IDX;
    }
    function invById(id){ return idx().inv[s(id)] || null; }
    function rawFor(r){
      if (!r) return null;
      if (r.__raw) return r.__raw;
      var id = s(r.id);
      if (r.src === 'queue') return idx().q[id] || null;
      if (r.src === 'sub') return idx().sub[id] || null;
      if (r.src === 'inv') return invById(id);""")

# ════ stage 2 (owner 12/11, ✅ Approvals "slow and lags", ~60-150 cards): measured in tools/tests/test_APPRFAST.mjs ════
#  · window._gcCustApprovals sorted the whole queue TWICE on every call (mine() for .mine and again for .count) and the tab
#    asked it once per row from many hooks (queue(), apmItem, adQueueItem, apLeadBox, denyTo, gSig …): memo per list version.
#  · the tab rebuilt EVERY card's HTML every second (tick → tabHtml) and only then compared; now a cheap data signature gates
#    the 1-s tick (a real change, or 30 s), and the mount is patched by card: a card whose HTML did not change keeps its node
#    (no re-decoration by the other patches' observers, focus and scroll kept). Cards stay paginated (25 + Show more).
#  · the sub-invoice job check (JOBMATCH state) kept ONE cached answer, so 20 sub cards re-ran the matcher every paint: a keyed cache.
#  · send-back: a reason is required (the 10-s quick deny with an empty box no longer sends it back), the server checks it
#    (sendBack), and a sent-back card goes back on Approvals only after a real edit (↩ Sent back → ✏️ Fix & resend), never by
#    itself when its To-Do is ticked (that was the "", fixed and resubmitted" line).
#  · 🚫 Spam — archive / ⛔ Block sender on lead cards (tools/apprfast_block.js), the "What they sent" spam badge from the real rules.
if MARK2 not in t:
    once("window._gcCustApprovals = function(){ return { all: list.slice(), mine: mine(), count: mine().length, admin: isAdmin(), name: myName(), loadedAt: loadedAt }; };",
"""/* APPRFAST2: one sort per list version (the list, its length, when it loaded, the outbox, who) — kept 1 s; paint() clears it */
var CAM = null;
window._gcCustApprovals = function(){
  var ob = ''; try{ ob = localStorage.getItem('gc_appr_outbox') || ''; }catch(e){}
  var k = list.length + '|' + loadedAt + '|' + myEmail() + '|' + ob;
  if(!(CAM && CAM.l === list && CAM.k === k && Date.now() - CAM.at < 1000)){ var m0 = mine(); CAM = { l: list, k: k, at: Date.now(), mine: m0, admin: isAdmin(), name: myName() }; }
  return { all: list.slice(), mine: CAM.mine.slice(), count: CAM.mine.length, admin: CAM.admin, name: CAM.name, loadedAt: loadedAt }; };""")
    once("function paint(){\n  try{\n    var show = showButton(), n = mine().length, txt = label();",
         "function paint(){\n  CAM = null;   /* APPRFAST2 */\n  try{\n    var show = showButton(), n = mine().length, txt = label();")
    # apx: queue memo
    once("function queue(){ try { var c = W._gcCustApprovals ? W._gcCustApprovals() : null; return arr(c && c.all); } catch (e) { return []; } }\nfunction ap2Mine()",
         "var QMEMO = null;   /* APPRFAST2: one read of the queue per paint (300 ms) */\nfunction queue(){ if (QMEMO && Date.now() - QMEMO.at < 300) return QMEMO.v; var v = []; try { var c = W._gcCustApprovals ? W._gcCustApprovals() : null; v = arr(c && c.all); } catch (e) { v = []; } QMEMO = { at: Date.now(), v: v }; return v; }\nfunction ap2Mine()")
    once("function fresh(){ setMemo = null; buildMemo = null; }", "function fresh(){ setMemo = null; buildMemo = null; QMEMO = null; }   /* APPRFAST2 */")
    # rows wrapped (keyed patch)
    once("list.slice(0, lim).map(function(r){ return rowHtml(r, now, 'tab'); }).join('')",
         "(ROWH = list.slice(0, lim).map(function(r){ return { k: r.key, h: rowHtml(r, now, 'tab') }; })).map(function(o){ return '<div class=\"apx-ri\" data-ri=\"' + esc(o.k) + '\" style=\"display:contents\">' + o.h + '</div>'; }).join('')   /* APPRFAST2: one wrapper per card */")
    once("  var rec = recent(sc, now), rh = ''; try { rh = W._gcApprHist",
         "  h += sentBackHtml(sc);   /* APPRFAST2: ↩ Sent back — needs a fix */\n  var rec = recent(sc, now), rh = ''; try { rh = W._gcApprHist")
    once("  var h = tabHtml();\n  var sig = h.replace(/⏱ [^<]*/g, '') + '|' + Math.floor(Date.now() / 60000);\n  if (!force && sig === tabSig) return;\n  tabSig = sig; m.innerHTML = h;\n}",
"""  if (!force && ae && m.contains(ae) && ae.tagName === 'TEXTAREA') return;   /* APPRFAST2: never under a box being typed in */
  var ds = dataSig();   /* APPRFAST2: the 1-s tick builds the cards only when something they show changed (or every 30 s) */
  if (!force && ds === DSIG && Date.now() - DSAT < 30000) return;
  DSIG = ds; DSAT = Date.now(); ROWH = null;
  var h = tabHtml();
  var sig = h.replace(/⏱ [^<]*/g, '') + '|' + Math.floor(Date.now() / 60000);
  if (!force && sig === tabSig) return;
  tabSig = sig; patchMount(m, h, ROWH);
}
/* APPRFAST2: what the cards are drawn from — compared, never parsed (strings and list references) */
var DSIG = '', DSAT = 0, ROWH = null, LFP = [];
function hs(h, v){ v = v == null ? '' : String(v); for (var i = 0; i < v.length; i++) h = (h * 31 + v.charCodeAt(i)) | 0; return h; }
function lfp(l){   /* a number for a list's rows (id, when changed, status, stage, PM, amount) — kept while it is the same list object */
  l = arr(l); for (var j = 0; j < LFP.length; j++) if (LFP[j].l === l && LFP[j].n === l.length) return LFP[j].f;
  var h = l.length;
  for (var i = 0; i < l.length; i++) { var x = l[i]; if (!x) continue; h = hs(h, x.id); h = hs(h, x.updatedAt); h = hs(h, x.status); h = hs(h, x.stage); h = hs(h, x.pm); h = hs(h, x.amt); h = hs(h, x.pid); h = hs(h, x.name); }
  LFP.unshift({ l: l, n: l.length, f: h }); LFP.length = Math.min(LFP.length, 8); return h;
}
function dataSig(){
  var c = null; try { c = W._gcCustApprovals ? W._gcCustApprovals() : null; } catch (e) {}
  var q = arr(c && c.all), parts = [q.length, c && c.loadedAt, UI.f, UI.job, UI.kind, UI.pm, UI.previewPm, UI.lim];
  for (var i = 0; i < q.length; i++) { var x = q[i]; if (x) parts.push(s(x.id) + s(x.status) + s(x.step) + s(x.updatedAt)); }
  var st = theSet(); if (st && st.groups) { parts.push(st.total); Object.keys(st.groups).forEach(function(g){ arr(st.groups[g]).forEach(function(e){ parts.push(s(e && e.id)); }); }); }
  ['projects', 'invoices', 'leads', 'users', 'expenses', 'changeOrders'].forEach(function(k){ parts.push(lfp(crm()[k])); });   /* the content, not the list object (a sync hands a new list with the same rows) */
  ['gc_sub_approvals', 'gc_office_tasks', 'gc_expense_approvals', 'gc_email_queue', 'gc_apx_denies'].forEach(function(k){ var v = ''; try { v = localStorage.getItem(k) || ''; } catch (e) {} parts.push(v.length + ':' + v.slice(-64)); });
  parts.push(Object.keys(GONE).join(','), Object.keys(DPEND).join(','));
  return parts.join('|');
}
/* APPRFAST2: patch the mount card by card — a card whose HTML did not change keeps its node */
function patchMount(m, h, rows){
  var full = function(){ m.innerHTML = h; var r0 = m.firstElementChild; if (r0) Array.prototype.forEach.call(r0.children, function(c){ c.__src = c.outerHTML; }); var L0 = m.querySelector('.apx-list'); if (L0 && rows) Array.prototype.forEach.call(L0.children, function(c, i){ if (rows[i]) c.__src = rows[i].h; }); };
  var tp = D.createElement('template'); tp.innerHTML = h;
  var nr = tp.content.firstElementChild, or = m.firstElementChild;
  if (!nr || !or || m.childElementCount !== 1 || tp.content.childElementCount !== 1 || or.className !== nr.className || or.childElementCount !== nr.childElementCount) { full(); return; }
  var nk = Array.prototype.slice.call(nr.children), ok = Array.prototype.slice.call(or.children);
  for (var i = 0; i < nk.length; i++) {
    var a = ok[i], b = nk[i];
    if (a.tagName !== b.tagName || a.className !== b.className) { full(); return; }
    if (b.classList.contains('apx-list') && rows) { patchList(a, b, rows); continue; }
    var src = b.outerHTML; if (a.__src !== src) { b.__src = src; or.replaceChild(b, a); }
  }
}
function patchList(ol, nl, rows){
  var have = {}; Array.prototype.forEach.call(ol.children, function(c){ var k = c.getAttribute('data-ri'); if (k != null && !have[k]) have[k] = c; });
  var nkids = Array.prototype.slice.call(nl.children), keep = [], ref = ol.firstChild;
  for (var i = 0; i < nkids.length; i++) {
    var src = rows[i] ? rows[i].h : nkids[i].outerHTML, k = nkids[i].getAttribute('data-ri'), o = k != null ? have[k] : null, use;
    if (o && o.__src === src) { use = o; delete have[k]; } else { use = nkids[i]; use.__src = src; }
    keep.push(use);
    if (use !== ref) ol.insertBefore(use, ref); else ref = ref.nextSibling;
  }
  var kp = new Set(keep); Array.prototype.slice.call(ol.children).forEach(function(c){ if (!kp.has(c)) c.remove(); });
}""")
    # JOBMATCH keyed cache
    once("var C = { k: '', v: null };", "var C = { k: '', v: null }, CM = {}, CMN = 0, PF = { p: null, n: -1, f: '' };   /* APPRFAST2: one answer per invoice (keyed), not one for all */\nfunction pfp(P){   /* the jobs the check reads, as one string — kept while it is the same list */\n  if (PF.p === P && PF.n === P.length) return PF.f;\n  var f = P.length + ':' + P.map(function(p){ return p ? [p.id, p.name, p.address, p.client, p.status, p.autoPO, p.po, p.deleted].join('|') : ''; }).join('~');\n  PF = { p: P, n: P.length, f: f }; return f;\n}")
    once("  if (C.k === key && C.p === P) return C.v;", "  if (C.k === key && C.p === P) return C.v;\n  var pf = pfp(P), cm = CM[key]; if (cm && cm.f === pf) return cm.v;   /* APPRFAST2: the same jobs (by content) → the same answer */")
    once("  C = { k: key, p: P, v: v };\n  return v;", "  C = { k: key, p: P, v: v };\n  if (++CMN > 500) { CM = {}; CMN = 0; } CM[key] = { f: pf, v: v };   /* APPRFAST2 */\n  return v;")
    # send-back: a reason is required
    once("  var to = denyTo(r) || 'the office', me = myName() || myEmail(), at = new Date().toISOString(), title = s(r.title).slice(0, 120);",
         "  if (s(why).length < 3) { DENYBOX[r.key] = 1; toast('↩ A send-back needs a reason — type what needs fixing (the PM sees it).'); paintBox(); return; }   /* APPRFAST2 */\n  var to = denyTo(r) || 'the office', me = myName() || myEmail(), at = new Date().toISOString(), title = s(r.title).slice(0, 120);")
    once("W._gcApprovalAct(s(r.id), 'reject', { reason: why.slice(0, 500) })", "W._gcApprovalAct(s(r.id), 'reject', { reason: why.slice(0, 500), sendBack: true })")
    once("var x = queue().filter(function(y){ return s(y.id) === d.id; })[0]; if (x && x.status !== 'rejected') { sent[d.id + '|' + d.at] = Date.now(); return; }",
         "var x = queue().filter(function(y){ return s(y.id) === d.id; })[0]; if (x && x.status !== 'rejected') { sent[d.id + '|' + d.at] = Date.now(); return; }\n    if (!x || x.noResubmit || x.spam || !(s(x.editedAt) && s(x.rejectedAt) && s(x.editedAt) > s(x.rejectedAt))) return;   /* APPRFAST2: never back on Approvals unedited (↩ Sent back → ✏️ Fix & resend) */")
    once("/* a customer queue item whose \"fix and resend\" To-Do is done goes back to \"waiting\" (server op resubmit), once */",
"""/* APPRFAST2: ↩ Sent back — needs a fix: the customer e-mails sent back from here (the To-Do open or ticked), each with ✏️ Fix & resend.
   It goes back on Approvals only with an edit (the server refuses an unchanged one); its To-Do is ticked then. */
var SB = { open: {}, msg: {}, busy: {} };
function sentBackHtml(sc){
  if (!sc || sc.preview || sc.kind === 'none') return '';
  var c = denyTodos(), seen = {}, rows = [];
  var add = function(d){ if (!d || d.src !== 'queue' || seen[d.id]) return; var x = queue().filter(function(y){ return s(y.id) === s(d.id); })[0];
    if (!x || x.status !== 'rejected' || x.noResubmit || x.spam) return;
    if (!(realAdmin() || isOfficePerson() || samePerson(d.to, myName()) || samePerson(x.pm, myName()))) return; seen[d.id] = 1; rows.push({ d: d, x: x }); };
  Object.keys(c.open).forEach(function(k){ add(c.open[k]); });
  Object.keys(c.done).forEach(function(k){ arr(c.done[k]).forEach(add); });
  if (!rows.length) return '';
  return '<div class="apx-rh" data-apx-sb-h="1">↩ Sent back — needs a fix <span>(back on Approvals only after someone edits it)</span></div>' + rows.map(function(o){
    var x = o.x, id = s(x.id), m = SB.msg[id];
    var h = '<div class="apx-rr apx-sb" data-apx-sb="' + esc(id) + '"><div><b>↩ ' + esc(s(x.title) || s(x.subject) || kindLabel(x.kind)) + '</b>' + (x.jobName ? ' <span class="apx-j2">· ' + esc(x.jobName) + '</span>' : '') + '</div>'
      + '<div class="apx-ch">Sent back by ' + esc(s(x.rejectedBy) || s(o.d.by)) + ' ' + esc(when(x.rejectedAt || o.d.at)) + ': “' + esc(s(x.reason || o.d.reason).slice(0, 160)) + '”</div>';
    h += SB.open[id] ? '<div class="apx-sbf"><label>Subject<input type="text" data-apx-sb-subj="' + esc(id) + '" value="' + esc(x.subject) + '"></label><label>Message<textarea rows="6" data-apx-sb-text="' + esc(id) + '">' + esc(x.text) + '</textarea></label>'
        + '<div class="apx-bs"><button type="button" class="apx-b go" data-apx-sb-go="' + esc(id) + '">' + (SB.busy[id] ? 'Working…' : '↩ Resend with my edits') + '</button><button type="button" class="apx-b op" data-apx-sb-x="' + esc(id) + '">Cancel</button></div></div>'
      : '<div class="apx-bs"><button type="button" class="apx-b ed" data-apx-sb-open="' + esc(id) + '">✏️ Fix &amp; resend</button></div>';
    if (m) h += '<div class="apx-okmsg' + (m.bad ? ' bad' : '') + '" data-apx-sb-msg="' + esc(id) + '">' + esc(m.t) + '</div>';
    return h + '</div>'; }).join('');
}
function sbTick(id){   /* the "↩ Fix and resend" To-Do of this item: ticked done */
  try { var ot = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]'), ch = 0, at = new Date().toISOString();
    arr(ot).forEach(function(t){ if (t && t._deny && s(t._deny.id) === id && !t.done && !t.completed) { t.done = true; t.completedAt = at; t.completedBy = myName() || myEmail(); ch++; } });
    if (ch) { localStorage.setItem('gc_office_tasks', JSON.stringify(ot)); try { if (typeof W._gcOfficeTasksPush === 'function') W._gcOfficeTasksPush(); } catch (e) {} DENYC.at = 0; } } catch (e) { warn(e); }
}
D.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return; var b, id;
  if ((b = t.closest('[data-apx-sb-open]'))) { id = b.getAttribute('data-apx-sb-open'); SB.open[id] = 1; delete SB.msg[id]; paintBox(); return; }
  if ((b = t.closest('[data-apx-sb-x]'))) { delete SB.open[b.getAttribute('data-apx-sb-x')]; paintBox(); return; }
  if ((b = t.closest('[data-apx-sb-go]'))) {
    id = b.getAttribute('data-apx-sb-go'); if (SB.busy[id] || typeof W._gcApprovalAct !== 'function') return;
    var x = queue().filter(function(y){ return s(y.id) === id; })[0] || {}, sj = D.querySelector('[data-apx-sb-subj="' + cssq(id) + '"]'), tx = D.querySelector('[data-apx-sb-text="' + cssq(id) + '"]'), e = {};
    if (sj && s(sj.value) && s(sj.value) !== s(x.subject)) e.subject = s(sj.value);
    if (tx && s(tx.value) && String(tx.value) !== String(x.text || '')) e.text = String(tx.value);
    if (!Object.keys(e).length) { SB.msg[id] = { t: 'Change what was sent back first — nothing goes back unedited.', bad: true }; paintBox(); return; }
    SB.busy[id] = 1; paintBox();
    Promise.resolve(W._gcApprovalAct(id, 'resubmit', { edit: e })).then(function(j){ delete SB.busy[id];
      if (j && j.ok) { delete SB.open[id]; SB.msg[id] = { t: '↩ Back on Approvals with your edits.' }; sbTick(id); try { if (typeof W._gcApprovalsRefresh === 'function') W._gcApprovalsRefresh(); } catch (er) {} }
      else SB.msg[id] = { t: s(j && j.error) || 'Not resent — try again.', bad: true };
      fresh(); paintBox(); }, function(){ delete SB.busy[id]; SB.msg[id] = { t: 'No connection — not resent.', bad: true }; paintBox(); });
  }
}, true);
/* a customer queue item whose "fix and resend" To-Do is done goes back to "waiting" (server op resubmit), once */""")
    # spam / block buttons on lead cards
    once("  h += apmBtn(r, b);   /* patch APPRPM */\n  return '<div class=\"apx-bs\">' + h + '</div>' + apmBox(r, where) + apm2Box(r, where);",
         "  h += apmBtn(r, b);   /* patch APPRPM */\n  var apfX = r.src === 'queue' && W._gcApprFast ? apmItem(r) : null;   /* APPRFAST2: 🚫 Spam — archive · ⛔ Block sender */\n  if (apfX) { try { h += W._gcApprFast.btns(r, b, apfX); } catch (e) { warn(e); } }\n  return '<div class=\"apx-bs\">' + h + '</div>' + (apfX ? W._gcApprFast.box(r, b, apfX) : '') + apmBox(r, where) + apm2Box(r, where);")
    # "What they sent": the real rules
    once("    if (!spam) { try { spam = /\\b(bookkeep|seo\\b|backlink|web ?design|marketing services|crypto|loan offer|guest post|rank (your|on) google)/i.test(msg + ' ' + name); } catch (e) {} }",
         "    var spamWhy = ''; if (!spam && msg) { try { var sgc = W._gcSalesBlock && W._gcSalesBlock.classify ? W._gcSalesBlock.classify(msg, { email: low(email) }) : null; if (sgc && /^(sales|job)$/.test(sgc.kind)) { spam = true; spamWhy = s(sgc.why); } } catch (e) {} }   /* APPRFAST2: the Sales & spam rules (the server's) */")
    once("⚠ Looks like spam — Deny?", "🚫 Sales pitch / spam' + (spamWhy ? ' — ' + esc(spamWhy.slice(0, 140)) : '') + (W._gcApprFast ? ' — use 🚫 Spam — archive' : '') + '")
    # one search at a time (owner 12/11: the job picker's "Type to search…" box stayed open on top of the global search → two boxes, the top one "No matches")
    once("console.log('[GC] One searchable dropdown active — single list, one click to pick.');",
"""/* APPRFAST2: one search at a time — focus or typing anywhere outside this list (the global search, another search box) closes it,
   and so does a window drawn over its select (the select is no longer the thing on top) */
function apfCovered(){ try{ if(!popSel || !popSel.isConnected) return true; var r = popSel.getBoundingClientRect(); var x = r.left + Math.min(r.width / 2, 20), y = r.top + r.height / 2; if(y < 0 || y > (window.innerHeight || 0)) return false; var h = document.elementFromPoint(x, y); return !!(h && h !== popSel && !popSel.contains(h) && !(pop && pop.contains(h)) && !(h.contains && h.contains(popSel))); }catch(e){ return false; } }
document.addEventListener('focusin', function(e){ try{ if(pop && e.target && !pop.contains(e.target) && e.target !== popSel) close(); }catch(_e){} }, true);
document.addEventListener('input', function(e){ try{ if(pop && e.target && !pop.contains(e.target)) close(); }catch(_e){} }, true);
window._gcOnePickerClose = function(){ try{ if(pop) close(); }catch(e){} };
window._gcOnePickerCovered = function(){ return !!pop && apfCovered(); };
console.log('[GC] One searchable dropdown active — single list, one click to pick.');""")
    once("  if(popView !== null && curView() !== popView) return true;", "  if(popView !== null && curView() !== popView) return true;\n  if(apfCovered()) return true;   /* APPRFAST2: a window (the global search …) was drawn over its select */")
    # the new block
    BLOCK = open(os.path.join(HERE, 'apprfast_block.js'), encoding='utf-8').read()
    once('<script id="gc-patch-x10">', '<script id="gc-patch-apprfast2">\n' + BLOCK + '</script>\n<script id="gc-patch-x10">')
open(p, 'w', encoding='utf-8').write(t); print('APPRFAST: patched')
