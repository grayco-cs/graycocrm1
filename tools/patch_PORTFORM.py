#!/usr/bin/env python3
"""patch PORTFORM — ONE "put on the portal" form for every entry point (owner 12/8, from ✅ Approvals → a lead → 📢 Put on bid portal:
"When I put it on the portal I need to assign the estimator and PM too. All info the portal needs, I need to enter it here just as much
as on the bid portal button.")

  python3 tools/patch_PORTFORM.py [index.html]

  1. tools/portform_block.js (window._gcPortForm) goes in just before patch BIDPOST: the shared part of the form — 👷 People (Estimator,
     PM), ⏰ Dates (our bid due, questions due, site walk / pre-bid, start, duration), 📋 Job (project type, owner / GC + show to subs,
     how to bid, specs), ✅ Requirements (bond, prevailing wage, certified payroll, MBE / WBE, COI, licenses, alternates, unit prices,
     bid form lines), 🔒 Staff notes — in tabs, no popups.
  2. 📢 Put on bid portal (BIDPOST: a lead from ✅ Approvals / the Leads page / its drawer, a job, an estimate) and 🏗 Bid portal →
     ＋ New bid job (NEWBIDJOB) both mount it, check it inline (the error line, its tab opens) and send its details with the post
     (bid-hub postjob → details, only what changed); after the post the Estimator / PM are saved on the lead / job through the Leads
     page's normal assign (patch ASGTEXT's text fires there — no second texting path).
  3. Required fields are marked (* Job title, * Trades, the sub due date for 🌐 Public); "Take off bid portal" asks inline (tap again)
     — no confirm().
  4. The Lead Inbox's "Publish to bid portal" opens the same form for that lead (its draft bid job), not the old one-line dialog.
  5. A PM picked by someone who is not an Owner waits on ✅ Approvals (pmPending) — see tools/portform_block.js.
  6. ✉️ Invite subs (patch SYS's picker): inline "Send N invite e-mails? [Send] [Cancel]" instead of confirm(), the result on the
     picker, the invited subs marked; the change-order sheet's confirm stand-in is put back (it could stay and say "no" to every confirm).
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_PORTFORM__'
if MARK in src:
    print('already patched'); sys.exit(0)

def once(old, new, label):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', label, n)
    src = src.replace(old, new)

block = open(os.path.join(HERE, 'portform_block.js'), encoding='utf-8').read()
assert MARK in block
once('<script id="gc-patch-bidpost">', block.rstrip('\n') + '\n<script id="gc-patch-bidpost">', 'block before BIDPOST')

# ── BIDPOST (📢 Put on bid portal) ──
once("""var DF = ['gcbp-title', 'gcbp-due', 'gcbp-duet', 'gcbp-addr', 'gcbp-scope', 'gcbp-specs', 'gcbp-link', 'gcbp-trade'];""",
     """var DF = ['gcbp-title', 'gcbp-due', 'gcbp-duet', 'gcbp-addr', 'gcbp-scope', 'gcbp-specs', 'gcbp-link', 'gcbp-trade'].concat(W._gcPortForm ? W._gcPortForm.ids : []);   /* PORTFORM: its boxes are kept in the draft too */""",
     'bidpost draft ids')
once("""  return { pid: p ? s(p.id) : '', p: p, leadId: l ? s(l.id) : s(c.leadId), l: l, estId: e ? s(e.id) : s(c.estId), e: e };""",
     """  return { pid: p ? s(p.id) : '', p: p, leadId: l ? s(l.id) : s(c.leadId), l: l, estId: e ? s(e.id) : s(c.estId), e: e, jobId: s(c.jobId) };   /* PORTFORM: + the bid job (the Lead Inbox's draft) */""",
     'bidpost ctx jobId')
once("""(c.p && c.p.bidJobId && j.id === c.p.bidJobId)); });""",
     """(c.p && c.p.bidJobId && j.id === c.p.bidJobId) || (c.jobId && j.id === c.jobId)); });   /* PORTFORM: + the bid job the Lead Inbox names */""",
     'bidpost postedFor')
once("""    var j = postedFor(c);""",
     """    var j = postedFor(c) || (c.jobId ? { id: c.jobId } : null);   /* PORTFORM: the Lead Inbox's draft bid job */""",
     'bidpost open job')
once("""var what = e ? 'estimate “'""",
     """UI.pf = W._gcPortForm ? W._gcPortForm.create({ c: c, job: J, our: our, host: 'bidpost' }) : null;   /* PORTFORM */
  var what = e ? 'estimate “'""",
     'bidpost create form')
once("""    + '<label class="f">Who sees it</label><div class="vis" data-bp-vis>'""",
     """    + (UI.pf ? UI.pf.html() : '')   /* PORTFORM: estimator, PM and everything else the portal needs */
    + '<label class="f">Who sees it</label><div class="vis" data-bp-vis>'""",
     'bidpost form html')
once("""for="gcbp-title">Job title</label>""", """for="gcbp-title">Job title <span class="gcpf-req" title="Required">*</span></label>""", 'bidpost title req')
once("""+ '<label class="f">Trades we need priced</label>' + (sugg.length""", """+ '<label class="f">Trades we need priced <span class="gcpf-req" title="Required">*</span></label>' + (sugg.length""", 'bidpost trades req')
once("""for="gcbp-due">Sub bid due date <span class="mut">(what subs see)</span></label>""",
     """for="gcbp-due">Sub bid due date <span class="mut">(what subs see — <span class="gcpf-req">*</span> for 🌐 Public)</span></label>""", 'bidpost due req')
once("""  box.querySelectorAll('input[name="gcbp-vis"]').forEach(function(r){ r.addEventListener('change'""",
     """  if (UI.pf) UI.pf.bind(box);   /* PORTFORM */
  box.querySelectorAll('input[name="gcbp-vis"]').forEach(function(r){ r.addEventListener('change'""",
     'bidpost bind form')
once("""  err.textContent = ''; go.disabled = true; go.textContent = 'Posting…';""",
     """  var pfx = UI.pf ? UI.pf.apply(body) : ''; if (pfx) { err.textContent = pfx; return; }   /* PORTFORM: checked inline; the details go with the post */
  err.textContent = ''; go.disabled = true; go.textContent = 'Posting…';""",
     'bidpost apply form')
once("""close(); W._gcSheetDraft(dkey(c)).clear();""",
     """try { if (UI.pf) UI.pf.assign(r); } catch (e) { warn(e); }   /* PORTFORM: estimator / PM → the lead / job */
    close(); W._gcSheetDraft(dkey(c)).clear();""",
     'bidpost assign')
once("""  if (!W.confirm('Take "' + (J.title || 'this job') + '" off the bid portal?\\n\\nSubs stop seeing it. Nothing is deleted: it moves to 🗄 Archived, and 📢 Put on bid portal puts it back.')) return;""",
     """  var ub = D.querySelector('#gcbp-modal [data-bp="unpost"]'), ue = D.querySelector('#gcbp-modal [data-bp-err]');   /* PORTFORM: asked inline — no confirm() */
  if (ub && !ub.__sure) { ub.__sure = 1; ub.textContent = 'Tap again to take it off'; if (ue) ue.textContent = 'Subs stop seeing it. Nothing is deleted: it moves to 🗄 Archived, and 📢 Put on bid portal puts it back.'; return; }""",
     'bidpost unpost inline')
once("""W._gcBidPost = { upload: upload,""", """W._gcBidPost = { ctx: ctxOf, upload: upload,""", 'bidpost api ctx')

# ── NEWBIDJOB (🏗 Bid portal → ＋ New bid job) ──
once("""var b = box(); if (!b) { fresh(); F.inv = """,
     """var b = box(); if (!b) { fresh(); F.pf = W._gcPortForm ? W._gcPortForm.create({ c: {}, job: null, host: 'newbid', specs: true }) : null;   /* PORTFORM */
    F.inv = """,
     'newbid create form')
once("""b.addEventListener('click', onClick); b.addEventListener('input', onInput); b.addEventListener('change', onChange);""",
     """b.addEventListener('click', onClick); b.addEventListener('input', onInput); b.addEventListener('change', onChange); if (F.pf) F.pf.bind(b);   /* PORTFORM */""",
     'newbid bind form')
once("""    + '<label class="f">Who sees it</label><div class="vis">'""",
     """    + (F.pf ? F.pf.html() : '')   /* PORTFORM: the same part as 📢 Put on bid portal */
    + '<label class="f">Who sees it</label><div class="vis">'""",
     'newbid form html')
once("""for="gcnb-title">Job title</label>""", """for="gcnb-title">Job title <span class="gcpf-req" title="Required">*</span></label>""", 'newbid title req')
once("""+ '<label class="f">Trades we need priced</label><div class="chips" data-nb-trades>'""",
     """+ '<label class="f">Trades we need priced <span class="gcpf-req" title="Required">*</span></label><div class="chips" data-nb-trades>'""", 'newbid trades req')
once("""for="gcnb-due">Bid due <span class="mut">(subs)</span></label>""",
     """for="gcnb-due">Bid due <span class="mut">(subs — <span class="gcpf-req">*</span> 🌐)</span></label>""", 'newbid due req')
once("""  F.auto = A1;""",
     """  F.auto = A1; if (F.pf) F.pf.setCtx(k.kind === 'pid' ? { pid: k.id } : { leadId: k.id });   /* PORTFORM: the estimator / PM of that lead / job */""",
     'newbid link ctx')
once("""F.link = null; F.existing = null; F.auto = {}; draw(); putVals(u0); return; }""",
     """F.link = null; F.existing = null; F.auto = {}; if (F.pf) F.pf.setCtx({}); draw(); putVals(u0); return; }""",
     'newbid unlink ctx')
once("""  var go = b.querySelector('[data-nb-a="save"]'); F.busy = true; setErr('');""",
     """  var pfx = F.pf ? F.pf.apply(body) : ''; if (pfx) { setErr(pfx); return; }   /* PORTFORM */
  var go = b.querySelector('[data-nb-a="save"]'); F.busy = true; setErr('');""",
     'newbid apply form')
once("""try { if (p && W._gcBidEst && W._gcBidEst.link) W._gcBidEst.link(r.jobId, s(p.id)); } catch (e) { warn(e); }""",
     """try { if (F.pf) F.pf.assign(r); } catch (e) { warn(e); }   /* PORTFORM */
    try { if (p && W._gcBidEst && W._gcBidEst.link) W._gcBidEst.link(r.jobId, s(p.id)); } catch (e) { warn(e); }""",
     'newbid assign')

# ── Lead Inbox: "Publish to bid portal" → the same form ──
once("""if (a === 'publish') return dlgPublish(id);""",
     """if (a === 'publish') { var lP = findLead(id); try { if (lP && window._gcBidPost && window._gcBidPost.open && window._gcBidPost.canPost({ leadId: lP.id })) { var pP = portalOf(lP); window._gcBidPost.open({ leadId: lP.id, jobId: s(pP && pP.jobId) || s(lP.bidPortalJob) }); return; } } catch (x) {} return dlgPublish(id); }   /* PORTFORM: the one form */""",
     'lead inbox publish')

# ── ✉️ Invite subs (patch SYS's picker — 📂 the lead drawer's "✉️ Invite subs", 🏗 Bid portal → Invite): owner 12/8 "invited isn't working"
#    from ✅ Approvals. Its picked + pasted / all-in-these-trades / all asked with window.confirm — on a computer where the change-order
#    sheet's "no pop-ups" stand-in (return false) stayed behind (the TOMB / RSL wrappers wrap it within 3–5 s, so the put-back never
#    matched), every confirm said "no" and the invite silently never left. Now: an inline "Send 8 invite e-mails? [Send] [Cancel]" row,
#    the result shown on the picker ("✉️ 8 subs e-mailed" / the server's reason) with the invited subs marked, the picker above any other
#    sheet; and the stand-in is never wrapped, so it is put back.
once("""    var noBox = function(){ return false; }; W.confirm = noBox;""",
     """    var noBox = function(){ return false; }; noBox.__gcxTomb = true; noBox.__gcRSL = true; W.confirm = noBox;   /* PORTFORM: never wrapped → always put back */""",
     'co sheet confirm stand-in')
once("""/* patch BIDINVITE2: never everybody */""",
     """/* patch BIDINVITE2: never everybody */
  b.insertAdjacentHTML('beforeend', invAskHtml()); var mInv = D.getElementById('gcsys-modal'); if (mInv) mInv.style.zIndex = '100400';   /* PORTFORM: the inline ask + the result; above any other sheet */""",
     'sys invite ask row')
old_send = """function sendInvite(body){
  var bt = D.querySelectorAll('#gcsys-modal [data-sys^=send]'); Array.prototype.forEach.call(bt, function(x){ x.disabled = true; });
  fn('bid-hub', Object.assign({ op: 'invite', jobId: INV.jobId }, body)).then(function(r){
    closeModal(); toast(r.invited ? '✉️ ' + r.mailed + ' sub' + (r.mailed === 1 ? '' : 's') + ' e-mailed' + (r.spanish ? ' (' + r.spanish + ' in Spanish)' : '') : (r.skipped || 'Nobody new to invite'));
    loadJobs(true);
  }, function(e){ toast(e.message, true); Array.prototype.forEach.call(bt, function(x){ x.disabled = false; }); });
}"""
new_send = """/* PORTFORM: asked inline (no confirm()), the result stays on the picker */
function invAskHtml(){
  return '<div data-sys-invask>' + (INV.ask ? '<div class="bar" style="background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;padding:8px 10px;margin-top:6px;align-items:center"><span style="flex:1;min-width:180px;font-weight:600">' + esc(INV.ask.q) + '</span><button type="button" class="b pri" data-sys="invgo">Send</button><button type="button" class="b" data-sys="invno">Cancel</button></div>' : '') + '</div>'
    + '<div data-sys-invmsg role="status" style="margin-top:6px;font-weight:600;color:' + (INV.bad ? '#b91c1c' : '#166534') + '">' + esc(INV.msg || '') + '</div>';
}
function invAsk(q, body){ INV.ask = { q: q, body: body }; INV.msg = ''; INV.bad = false; drawInvite(); }
function invSay(m, bad){ INV.msg = m; INV.bad = !!bad; var x = D.querySelector('#gcsys-modal [data-sys-invmsg]'); if (x) { x.textContent = m; x.style.color = bad ? '#b91c1c' : '#166534'; } }
function sendInvite(body){
  if (!INV.jobId) {   /* the lead is not a bid job yet: the one 📢 form posts it, then invites the subs ticked there */
    var lo = ''; try { lo = s(W._gcLeadsHub && W._gcLeadsHub.ui && W._gcLeadsHub.ui().open); } catch (e) {}
    if (lo && W._gcBidPost && W._gcBidPost.open) { closeModal(); W._gcBidPost.open({ leadId: lo }); toast('Not on the bid portal yet — 📢 put it on here and tick the subs to invite (they are invited when it posts)'); return; }
    invSay('Put it on the bid portal first (📢 Put on bid portal), then invite.', true); return; }
  INV.ask = null; INV.busy = true; drawInvite(); invSay('⏳ Sending the invites…');
  var bt = D.querySelectorAll('#gcsys-modal [data-sys^=send]'); Array.prototype.forEach.call(bt, function(x){ x.disabled = true; });
  return fn('bid-hub', Object.assign({ op: 'invite', jobId: INV.jobId }, body)).then(function(r){
    INV.busy = false;
    var m = r.invited ? '✉️ ' + (r.mailOff ? r.invited + ' sub' + (r.invited === 1 ? '' : 's') + ' invited — invite e-mails are switched off (Admin → 📧 Bid site e-mails)' : (+r.mailed || 0) + ' sub' + (+r.mailed === 1 ? '' : 's') + ' e-mailed' + (r.spanish ? ' (' + r.spanish + ' in Spanish)' : '') + (+r.mailed < +r.invited ? ' · ' + r.invited + ' invited' : '')) : 'Nobody new to invite — ' + (r.skipped || 'everyone picked is already invited');
    if (r.invited) { INV.pick = {}; INV.paste = ''; }
    invSay(m, !r.invited); toast(m, !r.invited);
    loadJobs(true);
    return fn('bid-hub?subs=1&job=' + encodeURIComponent(INV.jobId)).then(function(x){ INV.all = arr(x.subs); INV.subs = INV.all.filter(function(y){ return !y.dupOf && !y.noInvite; }); drawInvite(); }, function(){ drawInvite(); });
  }, function(e){ INV.busy = false; drawInvite(); invSay('Not sent: ' + s(e && e.message), true); toast(e.message, true); });
}"""
once(old_send, new_send, 'sys sendInvite inline')
once("""var a = t.getAttribute('data-sys'), job = t.getAttribute('data-job');""",
     """var a = t.getAttribute('data-sys'), job = t.getAttribute('data-job');
  if (/^(pick|pickall|picknone|trade)$/.test(a) && INV.ask) INV.ask = null;   /* PORTFORM: a changed pick asks again */""",
     'sys onClick ask reset')
once("""if (a === 'send') {   /* + the pasted e-mails (subs not on file yet) */""",
     """if (a === 'invgo') { var ak = INV.ask; if (!ak) return; return sendInvite(ak.body); }   /* PORTFORM */
  if (a === 'invno') { INV.ask = null; INV.msg = ''; return drawInvite(); }
  if (a === 'send') {   /* + the pasted e-mails (subs not on file yet) */""",
     'sys onClick invgo')
once("""    if (!em.length) { toast('Pick subs or paste their e-mails first.', true); return; }
    if (pasted.length && !W.confirm('Send ' + em.length + ' invite e-mail' + (em.length === 1 ? '' : 's') + ' (' + pasted.length + ' pasted)? Each sub gets their own.')) return;
    return sendInvite({ emails: em });""",
     """    if (!em.length) { invSay('Pick subs or paste their e-mails first.', true); return; }
    return invAsk('Send ' + em.length + ' invite e-mail' + (em.length === 1 ? '' : 's') + (pasted.length ? ' (' + pasted.length + ' pasted)' : '') + '? Each sub gets their own.', { emails: em });   /* PORTFORM: inline, no confirm() */""",
     'sys send inline')
once("""  if (a === 'sendtrades') { var ts = Object.keys(INV.trades); if (!W.confirm('E-mail every sub in ' + ts.join(', ') + ' who is not invited yet? Each gets their own e-mail.')) return; return sendInvite({ all: true, trades: ts }); }
  if (a === 'sendall') { if (!W.confirm('E-mail EVERY sub who is not invited yet (⛔ Do not use subs are skipped)? Each gets their own e-mail.')) return; return sendInvite({ all: true }); }""",
     """  if (a === 'sendtrades') { var ts = Object.keys(INV.trades), nt = invShown().filter(function(x){ return !x.invited; }).length; if (!ts.length) { invSay('Pick the trades first.', true); return; } return invAsk('Send ' + nt + ' invite e-mail' + (nt === 1 ? '' : 's') + ' — every sub in ' + ts.join(', ') + ' not invited yet? Each gets their own.', { all: true, trades: ts }); }   /* PORTFORM */
  if (a === 'sendall') { return invAsk('E-mail EVERY sub who is not invited yet (⛔ Do not use subs are skipped)? Each gets their own e-mail.', { all: true }); }""",
     'sys sendtrades/all inline')

# ── the Leads table's Assigned cell: the estimator too when the PM is shown, and a PM pick waiting on an Owner ──
once("""📐 Estimating: ' + esc(en) + '</div>' : '');""",
     """📐 Estimating: ' + esc(en) + '</div>' : '')
    + (function(){ var e2 = s(l.estimator).trim(), p2 = s(l.pm).trim(); return e2 && p2 && low(e2) !== low(p2) && low(r.who) === low(p2) && !(hasEst && low(en) === low(e2)) ? '<div class="gclu-nt" data-lead-est2="' + esc(l.id) + '">📐 Estimator: ' + esc(e2) + '</div>' : ''; })()   /* PORTFORM: estimator + PM both show */
    + (l.pmPending && s(l.pmPending.name).trim() ? '<div class="gclu-nt" data-lead-pmpending="' + esc(l.id) + '" style="color:#92400e">⏳ PM: ' + esc(l.pmPending.name) + ' — waiting for Owner approval</div>' : '');""",
     'leads table assigned cell')

open(path, 'w', encoding='utf-8').write(src)
print('patched PORTFORM')
