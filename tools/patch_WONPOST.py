#!/usr/bin/env python3
"""patch WONPOST (owner 12/11):
  1. "bid items and upload plan set keeps switching and lagging" — ROOT CAUSE: two 1.5 s paint loops each insisted on owning the
     slot right after ✏️ Edit Project: patch BPBTNS (topRow, ⬆ Upload plan set / 📦 Archive job) moved ⬆ there when it was not
     ed.nextSibling, and patch ESTTYPES (paintJobBI, 📢 Bid items) moved 📢 there when ed was not its previousSibling. Each tick
     the other one's move undid the first, so the two buttons traded places every ~1.5 s (remove + reinsert churn, layout each time).
     Now ONE placer (window._gcTopSlots) puts the keyed buttons after ✏️ Edit Project in a fixed order —
     📢 Bid items · ⬆ Upload plan set · 📦 Archive job — and moves a node only when it is out of place (idempotent, no ping-pong).
  2. "post on our bid portal when a job is won and we are taking bids … subtle … like a star next to the name":
     (a) 📢 Put on bid portal on a WON job (approved / won / active / contract / signed / in progress) sends takeBids, so a bid job
         the bid site had marked WON opens for sub bids again (bid-hub postjob; same roles as before). The sheet's scope prefill on a
         won job never falls back to the job's internal notes (no contract / customer amounts go to subs — the post carries none).
     (b) A won job that is on the bid portal: a small gold ★ right after its name (DATAFULL's 🧾 chip accepts it in between) — the job page header and the Projects list name
         cell — titled "On the bid portal — taking sub bids". Staff with the 📢 roles only (admin / office / estimator / the job's PM);
         never on a customer page. Painted by the existing BIDPOST 1.5 s page loop (no new timer, no cloud call).
     (c) A won job does not get the bidding look for being on the portal: the header button reads "📢 Bid portal · Manage" (not
         "On bid portal ✓"), no "📐 Estimating: …" chip; the BID STAGE tile stays bidding / estimating only (unchanged).
Applies to index.html (and the same lines in tools/bigplans_block.js / tools/esttypes_tail.js when they have them).
A re-run prints "already patched".
  python3 tools/patch_WONPOST.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
P_HTML = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
MARK = '__GC_PATCH_WONPOST__'

SLOTS = '''<script id="gc-patch-wonpost-slots">
/* __GC_PATCH_WONPOST__ (see tools/patch_WONPOST.py): the job page's top row after ✏️ Edit Project — ONE placer, a fixed order:
   📢 Bid items (#jbi-btn) · ⬆ Upload plan set (#gc-bp-up) · 📦 Archive job (#gc-bp-arcbtn). A node moves only when it is out of place,
   so the two paint loops that add them never trade places again. window._gcTopSlots(ed, ...own) → nodes moved (0 when in place). */
(function(W){
'use strict';
if (W._gcTopSlots) return;
var ORDER = ['jbi-btn', 'gc-bp-up', 'gc-bp-arcbtn'];
function slots(ed){
  var row = ed && ed.parentNode; if (!row) return 0;
  var own = {}, i, prev = ed, moved = 0;
  for (i = 1; i < arguments.length; i++) { var x = arguments[i]; if (x && x.id) own[x.id] = x; }
  for (i = 0; i < ORDER.length; i++) {
    var el = own[ORDER[i]] || W.document.getElementById(ORDER[i]); if (!el) continue;
    if (prev.nextSibling !== el || el.parentNode !== row) { row.insertBefore(el, prev.nextSibling); moved++; }
    prev = el;
  }
  slots.moves += moved; return moved;
}
slots.moves = 0; slots.order = ORDER.slice();
W._gcTopSlots = slots;
})(window);
</script>
'''

WP_FUNCS = '''/* __GC_PATCH_WONPOST__ (b)/(c): a WON job on the bid portal — a subtle gold ★ after its name (job header, Projects list), staff with the
   📢 roles only; no bidding look. Painted from paint() below (the existing 1.5 s loop) and JOBTOP2's header hook; no timer, no fetch. */
var WP_WON = /^(approved|won|active|contract|signed|awarded|in[ _-]?progress)/i, WP_TITLE = 'On the bid portal \\u2014 taking sub bids';
function wpWon(p){ return !!p && p.deleted !== true && p.archived !== true && WP_WON.test(s(p.status || p.stage)); }
function wpOn(j){ return !!j && !j.deleted && !j.archived && !j.draft && !j.autoDraft && low(j.visibility) !== 'draft' && !/^(deleted|archived)$/i.test(s(j.status)); }
var WPS = { at: -1, n: -1, on: {} };
function wpOnSet(){
  var L = arr(JOBS.list); if (WPS.at === JOBS.at && WPS.n === L.length) return WPS.on;
  var on = {}; L.forEach(function(j){ if (!wpOn(j)) return; if (s(j.crmProjectId)) on[s(j.crmProjectId)] = 1; if (s(j.id)) on['#' + s(j.id)] = 1; });
  WPS = { at: JOBS.at, n: L.length, on: on }; return on;
}
function wpStar(p){
  if (!wpWon(p)) return false; var on = wpOnSet();
  if (!(on[s(p.id)] || (s(p.bidJobId) && on['#' + s(p.bidJobId)]))) return false;
  try { return canPost({ p: p, pid: s(p.id), l: null, leadId: '', estId: '', e: null }); } catch (e) { return false; }
}
function wpMk(pid){
  var x = D.createElement('span'); x.setAttribute('data-gc-wonpost-star', pid); x.setAttribute('data-gc-keep', '1');
  x.title = WP_TITLE; x.setAttribute('aria-label', WP_TITLE); x.textContent = '\\u2605';
  x.style.cssText = 'color:#c9a227;font-size:13px;font-weight:400;line-height:1;margin-left:5px;cursor:default;vertical-align:middle;user-select:none';
  return x;
}
function wpAfter(anchor, pid, want, scope){   /* one ★ right after anchor, or none; moves / makes a node only when it is not so */
  var ex = scope ? scope.querySelector('[data-gc-wonpost-star]') : null;
  if (!want || !anchor || !anchor.parentNode) { if (ex) ex.remove(); return; }
  var nx = anchor.nextSibling;
  if (nx && nx.getAttribute && nx.getAttribute('data-gc-wonpost-star') === pid) { if (ex && ex !== nx) ex.remove(); return; }
  if (ex) ex.remove(); anchor.parentNode.insertBefore(wpMk(pid), anchor.nextSibling);
}
var WPST = { paints: 0 };
function wpPaint(){
  var main = D.querySelector('main'); if (!main) return; WPST.paints++;
  var by = {}; arr(crm().projects).forEach(function(p){ if (p && s(p.id)) by[s(p.id)] = p; });
  var hd = main.querySelector('.gc-jobhead'), op = W._gcOpenProject, p = hd && op && op.id ? by[s(op.id)] : null, h1 = hd ? hd.querySelector('h1') : null;
  if (hd) wpAfter(h1, p ? s(p.id) : '', !!(p && h1 && wpStar(p)), hd);
  var btns = main.querySelectorAll('.__gcListMsgBtn[data-pid]');
  for (var i = 0; i < btns.length && i < 2000; i++) {
    var tr = btns[i].closest ? btns[i].closest('tr') : null; if (!tr) continue;
    var pid = s(btns[i].getAttribute('data-pid')), q = by[pid], nm = q ? s(q.name) : '', b = null;
    if (q) { var bs = tr.querySelectorAll('td > b'); for (var k = 0; k < bs.length; k++) if (s(bs[k].textContent) === nm) { b = bs[k]; break; } }
    wpAfter(b, pid, !!(q && b && wpStar(q)), tr);
  }
}
W._gcWonPost = { won: wpWon, on: wpOn, star: wpStar, paint: wpPaint, onSet: wpOnSet, state: function(){ return Object.assign({ stars: D.querySelectorAll('[data-gc-wonpost-star]').length, moves: W._gcTopSlots ? W._gcTopSlots.moves : null }, WPST); } };
'''

REPL_HTML = [
  # 1. the one placer, before the BPBTNS script
  ('<script id="gc-patch-bigplans">', SLOTS + '<script id="gc-patch-bigplans">'),
  # 1. BPBTNS topRow uses it
  ("  if (up.parentNode !== row || ed.nextSibling !== up) row.insertBefore(up, ed.nextSibling);\n"
   "  if (ar && (ar.parentNode !== row || up.nextSibling !== ar)) row.insertBefore(ar, up.nextSibling);",
   "  if (W._gcTopSlots) W._gcTopSlots(ed, up, ar);   /* patch WONPOST: one placer, fixed order (it was a tug of war with 📢 Bid items) */\n"
   "  else { if (up.parentNode !== row || ed.nextSibling !== up) row.insertBefore(up, ed.nextSibling);\n"
   "  if (ar && (ar.parentNode !== row || up.nextSibling !== ar)) row.insertBefore(ar, up.nextSibling); }"),
  # 1. ESTTYPES paintJobBI uses it
  ("  if (btn.previousSibling !== ed) ed.parentNode.insertBefore(btn, ed.nextSibling);",
   "  if (W._gcTopSlots) W._gcTopSlots(ed, btn); else if (btn.previousSibling !== ed) ed.parentNode.insertBefore(btn, ed.nextSibling);   /* patch WONPOST */"),
  # 2b. the ★ painter in BIDPOST, run by its existing loop and JOBTOP2's header hook
  ("function paint(){ try { paintEst(); } catch (e) { warn(e); } try { paintJob(); } catch (e) { warn(e); } try { paintHead(); } catch (e) { warn(e); } try { paintLead(); }",
   WP_FUNCS + "function paint(){ try { paintEst(); } catch (e) { warn(e); } try { paintJob(); } catch (e) { warn(e); } try { paintHead(); } catch (e) { warn(e); } try { wpPaint(); } catch (e) { warn(e); } try { paintLead(); }"),
  ("W._gcBpHeadPaint = function(){ try { paintHead(); } catch (e) {} };",
   "W._gcBpHeadPaint = function(){ try { paintHead(); } catch (e) {} try { wpPaint(); } catch (e) {} };"),
  # 2b. DATAFULL's 🧾 chip keeps its place after the name when the ★ sits between them (both wanted h1.nextSibling: a tug of war)
  ("  if (cur && cur.__pid === p.id && cur.__h === html && cur.previousElementSibling === h) return;",
   "  if (cur && cur.__pid === p.id && cur.__h === html && (cur.previousElementSibling === h || (cur.previousElementSibling && cur.previousElementSibling.hasAttribute('data-gc-wonpost-star') && cur.previousElementSibling.previousElementSibling === h))) return;   /* patch WONPOST: the ★ may sit between */"),
  # 2c. no bidding look on a won job
  ("var j = postedFor(c), on = !!(j && !j.deleted), t = on ? '📢 On bid portal ✓ · Manage' : '📢 Put on bid portal';",
   "var j = postedFor(c), on = !!(j && !j.deleted), t = on ? (wpWon(p) ? '📢 Bid portal · Manage' : '📢 On bid portal ✓ · Manage') : '📢 Put on bid portal';   /* patch WONPOST */"),
  ("function btnHtml(c){ var j = postedFor(c), on = j && !j.deleted, en = ''; try { en = estOfCtx({ leadId: c.leadId, pid: c.pid, estId: c.estId }); } catch (e) {}",
   "function btnHtml(c){ var j = postedFor(c), on = j && !j.deleted, en = ''; try { en = estOfCtx({ leadId: c.leadId, pid: c.pid, estId: c.estId }); } catch (e) {} if (wpWon(c.p)) en = '';   /* patch WONPOST: no 📐 Estimating chip on a won job */"),
  ("(on ? 'On bid portal · ' + (j.visibility", "(on ? (wpWon(c.p) ? 'Bid portal · ' : 'On bid portal · ') + (j.visibility"),
  # 2a. a won job's post: takeBids; no internal notes in the scope prefill
  ("  if (!parts.length && p) parts.push(scopeTidy(s(p.scope || p.description || p.desc || p.notes), p));",
   "  if (!parts.length && p) parts.push(scopeTidy(s(p.scope || p.description || p.desc || (wpWon(p) ? '' : p.notes)), p));   /* patch WONPOST: a won job's notes stay in the CRM */"),
  ("  body.pmName = pmN; body.pmEmail = low(pmU && pmU.email) || low(c.p && c.p.pmEmail);\n",
   "  body.pmName = pmN; body.pmEmail = low(pmU && pmU.email) || low(c.p && c.p.pmEmail);\n"
   "  if (wpWon(c.p)) body.takeBids = true;   /* patch WONPOST: a won job — taking sub bids (bid-hub opens a bid job marked won) */\n"),
  ("  if (p && s(p.pm)) { var pu = arr(W._crm && W._crm.users).filter(function(u){ return u && low(u.name) === low(p.pm); })[0]; body.pmName = s(p.pm); body.pmEmail = low(pu && pu.email) || low(p.pmEmail); }\n  return hubFn('bid-hub', body)",
   "  if (p && s(p.pm)) { var pu = arr(W._crm && W._crm.users).filter(function(u){ return u && low(u.name) === low(p.pm); })[0]; body.pmName = s(p.pm); body.pmEmail = low(pu && pu.email) || low(p.pmEmail); }\n"
   "  if (p && /^(approved|won|active|contract|signed|awarded|in[ _-]?progress)/i.test(s(p.status || p.stage))) body.takeBids = true;   /* patch WONPOST */\n  return hubFn('bid-hub', body)"),
]
# the same lines in the source blocks (only those a block has)
BLOCKS = {'bigplans_block.js': [REPL_HTML[1]], 'esttypes_tail.js': [REPL_HTML[2], REPL_HTML[-1]]}

def apply(path, repl, need_all):
    t = open(path, encoding='utf-8').read()
    if 'patch WONPOST' in t or MARK in t: print('WONPOST: already patched', os.path.basename(path)); return
    for a, b in repl:
        n = t.count(a)
        if not need_all and n == 0: continue
        assert n == 1, (os.path.basename(path), a[:70], n)
        t = t.replace(a, b)
    open(path, 'w', encoding='utf-8').write(t); print('WONPOST: patched', os.path.basename(path))

apply(P_HTML, REPL_HTML, True)
for f, r in BLOCKS.items():
    fp = os.path.join(HERE, f)
    if os.path.exists(fp): apply(fp, r, False)
