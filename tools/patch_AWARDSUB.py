#!/usr/bin/env python3
"""Idempotent patch AWARDSUB (owner 12/3): "Yes, add awarded subs to the job automatically." · "We can accept bids, but that
doesn't mean award. When we win the job, it will automatically award the selected bid." · "For large jobs with estimates in the CRM
with line items, I want to select the sub if possible for the trades."
- The 🏗 Bid portal's own bid-jobs load hands its jobs (+ each job's selected / awarded bids, bid-hub.js) to window._gcAwardSub.
- 🏆 Award (the 📊 Bids confirm sheet, the lead drawer / Bid portal list) → the sub on the job via the shared add (was BIDMULTI's
  addBid: e-mail / near-name match, no new bidder); Undo award → the row archived.
- 📊 Bids: a bid the bid site accepted shows "✅ Selected — pending our win".
- The job's Subs & Vendors tab: "Added automatically from the bid award on <date>".
Runtime: tools/awardsub_tail.js (appended). Server: netlify/functions/bid-hub.js (op award auto / keepSelected, op applied, jobs[].awards),
subportal.js (the award stamps are the server's). Console: window._gcAwardSub.state()"""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_AWARDSUB__'
if MARK in t: print('AWARDSUB: already patched'); sys.exit(0)
assert '__GC_PATCH_SUBJOBS__' in t, 'patch SUBJOBS first'
def once(old, new):
    global t
    n = t.count(old); assert n == 1, ('AWARDSUB anchor', n, old[:100]); t = t.replace(old, new)

# 1. the 🏗 Bid portal's bid-jobs load (no new timer) → the awards
once("fn('bid-hub?jobs=1').then(function(j){ BP.jobs = arr(j.jobs); BP.me = j.me || null; BP.err = ''; BP.at = Date.now(); }, function(e){ BP.err = e.message; })",
     "fn('bid-hub?jobs=1').then(function(j){ BP.jobs = arr(j.jobs); BP.me = j.me || null; BP.err = ''; BP.at = Date.now(); try { if (W._gcAwardSub) W._gcAwardSub.onJobs(BP.jobs, BP.me); } catch (e) {} /* patch AWARDSUB */ }, function(e){ BP.err = e.message; })")

# 2. 🏆 Award (confirm sheet) → the shared add
once("    try { if (C.pid && r && r.ok !== false && W._gcSubConfirm && W._gcSubConfirm.addBid) W._gcSubConfirm.addBid(C.pid, b); } catch (e) {}   /* patch BIDMULTI: the awarded sub on the job */",
     "    try { if (C.pid && r && r.ok !== false && W._gcAwardSub) W._gcAwardSub.manual(C.pid, b, UI.jobId); else if (C.pid && r && r.ok !== false && W._gcSubConfirm && W._gcSubConfirm.addBid) W._gcSubConfirm.addBid(C.pid, b); } catch (e) {}   /* patch BIDMULTI: the awarded sub on the job · patch AWARDSUB: the shared add (id → aliases → exact name; a new bidder gets a Subs record) */")
# 3. Undo award → the row archived
once("    var t = takeLine(key); toast('Award taken off'",
     "    try { if (W._gcAwardSub) W._gcAwardSub.unaward(UI.jobId, b); } catch (e) {}   /* patch AWARDSUB: the job's row archived */\n    var t = takeLine(key); toast('Award taken off'")
# 4. an award made in the lead drawer / Bid portal list
once("  if (!on) { takeLine(key); return Promise.resolve(true); }",
     "  if (!on) { takeLine(key); try { if (W._gcAwardSub) W._gcAwardSub.unaward(jobId, { source: source, id: id }); } catch (e) {} return Promise.resolve(true); }   /* patch AWARDSUB */")
once("    if (res.pid) { said(putLine(res.pid, Object.assign({}, b, { awarded: true }), jobOf(jobId), true, ex), '🏆 Awarded'); return true; }",
     "    if (res.pid) { try { if (W._gcAwardSub) W._gcAwardSub.manual(res.pid, b, jobId); } catch (e) {} /* patch AWARDSUB */ said(putLine(res.pid, Object.assign({}, b, { awarded: true }), jobOf(jobId), true, ex), '🏆 Awarded'); return true; }")
once("    UI.bids = arr(r.bids); picker(function(pid){ link(jobId, pid); UI.pick = null; said(putLine(pid, Object.assign({}, b, { awarded: true }), jobOf(jobId), true), '🏆 Awarded'); draw(); }",
     "    UI.bids = arr(r.bids); picker(function(pid){ link(jobId, pid); UI.pick = null; try { if (W._gcAwardSub) W._gcAwardSub.manual(pid, b, jobId); } catch (e) {} /* patch AWARDSUB */ said(putLine(pid, Object.assign({}, b, { awarded: true }), jobOf(jobId), true), '🏆 Awarded'); draw(); }")
# 5. 📊 Bids: Accept on the bid site = Selected, not awarded
once("(b.partial && b.partLabel ? '✂ ' + esc(b.partLabel) : { awarded: '🏆 Awarded', notselected: 'Not selected', pending: 'Pending' }[b.status])",
     "(b.partial && b.partLabel ? '✂ ' + esc(b.partLabel) : b.selected && b.status !== 'awarded' ? '✅ Selected — pending our win' /* patch AWARDSUB */ : { awarded: '🏆 Awarded', notselected: 'Not selected', pending: 'Pending' }[b.status])")
# 6. the job's Subs & Vendors tab: where an automatic row came from
once('children:Ze.name}),Ze.scope&&e.jsx("div",{style:{fontSize:10,color:u.tx2,marginTop:1,maxWidth:200',
     'children:Ze.name}),Ze.award&&Ze.award.at&&window._gcAwardSub?e.jsx("div",{className:"gc-aws-line","data-gc-awardline":"1",style:{fontSize:10,color:"#166534",marginTop:1},children:window._gcAwardSub.infoLine(Ze)}):null/* patch AWARDSUB */,Ze.scope&&e.jsx("div",{style:{fontSize:10,color:u.tx2,marginTop:1,maxWidth:200')

# 6b. the Estimate Builder's 👷 Subs chips ride on patch BIDEST's existing builder tick (DOM only, no cloud)
once("    if (wrap) panel(); else { var pn = D.getElementById('gc-bidest-panel'); if (pn) pn.remove(); }   /* patch BIDSCOPE */",
     "    try { if (W._gcAwardSub) W._gcAwardSub.strip(); } catch (e) {}   /* patch AWARDSUB: 👷 a Sub per trade (optional) */\n    if (wrap) panel(); else { var pn = D.getElementById('gc-bidest-panel'); if (pn) pn.remove(); }   /* patch BIDSCOPE */")

# 7. the runtime
tail = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'awardsub_tail.js'), encoding='utf-8').read()
assert '</script>' not in tail and MARK in tail
t = t.rstrip('\n') + '\n<script>\n' + tail + '</script>\n'
assert t.count(MARK) == 1
open(p, 'w', encoding='utf-8').write(t)
print('AWARDSUB: patched')
