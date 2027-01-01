#!/usr/bin/env python3
"""patch BPREADY (owner 12/28: "Everything need to be auto filled out and plans have to be attached to bid portal" · "We can post it but it's
only private. It can only be public if there are plans" · "Priority 9 we can post too. But approve. Priority 10 go auto doesn't need approve
we set it to 10 so that is the approval" · "9 needs approval for portal to admin").

The CRM page (the server refuses the same: netlify/functions/_lib/bidready.js, _lib/planspub.js, _lib/prio10.js, bid-hub.js, subportal.js):
  1. a new <script id="gc-patch-bpready"> after the last script: tools/bpready_block.js word for word (window._gcBidReady).
  2. PPLOGIN's one read also keeps what the server says about posts that run by themselves and jobs without plans (bp); the admins' cards
     are one row there, not single ones.
  3. A lead set to 10: "Goes on the bid portal in a few minutes · Undo" (RESBIDS p10; tools/resbids_block.js is changed the same way).
  4. The Put on bid portal sheet: no plans → Post private / Add the plans; not an admin → the filled-in card goes to the admins; starred
     subs are not ticked while there are no plans.
  5. The Bid portal tab: the red No plans mark and filter, the lines above the filters, public without plans → the two ways on.
Idempotent: a second run says "already patched". Every anchor must appear exactly once.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(HERE), 'index.html')
src = open(path, encoding='utf-8').read()
if 'id="gc-patch-bpready"' in src:
    print('already patched'); sys.exit(0)
BLOCK = open(os.path.join(HERE, 'bpready_block.js'), encoding='utf-8').read()
assert '</script' not in BLOCK.lower()


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', old[:110], n)
    src = src.replace(old, new)


# 1. the one place answers are read: the server's reason travels with the error
rep("function(j){ if (!r.ok) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });\n}\nfunction go(v){",
    "function(j){ if (!r.ok) { var er = new Error(j.error || ('The server answered ' + r.status)); er.extra = j; /* patch BPREADY */ throw er; } return j; }); });\n}\nfunction go(v){")

# 2. PPLOGIN: the read keeps bp; the admins' cards are one row (_gcBidReady)
rep("    return [r, m.role, m.profile, m.title].some(function(x){ return /estimat/i.test(s(x)); });\n",
    "    if ([r, m.role, m.profile, m.title].some(function(x){ return /estimat/i.test(s(x)); })) return true;\n    return arr((W._crm || {}).leads).some(function(l){ return l && s(l.estimatorEmail) && s(l.estimatorEmail).toLowerCase() === s(a.email).toLowerCase(); });   /* patch BPREADY (owner 12/28): whoever is the assigned estimator of a bid, any role (an assistant PM who estimates) */\n")
rep("if (j && j.ok) { var was = JSON.stringify(RDY.v); RDY.v = arr(j.drafts);",
    "if (j && j.ok) { var was = JSON.stringify(RDY.v); RDY.v = arr(j.drafts); RDY.bp = j.bp || null; /* patch BPREADY */")
rep("  rdyLoad(false);\n  return arr(RDY.v).map(function(d){",
    "  rdyLoad(false);\n  var RV = arr(RDY.v).filter(function(d){ return !(d && d.group === 'bid' && W._gcBidReady); });   /* patch BPREADY: the admins' cards are one row, \"Ready for the bid portal (n)\" */\n  return RV.map(function(d){")
rep("  }).map(function(row, i){ try { var d = arr(RDY.v)[i];", "  }).map(function(row, i){ try { var d = RV[i];")
rep("W._gcPPLogin = { ready: function(){ return arr(RDY.v); },",
    "W._gcPPLogin = { bp: function(){ return RDY.bp; }, take: function(d){ RDY.v = arr(RDY.v).map(function(x){ return x.id === d.id ? d : x; }); }, drop: function(id){ RDY.v = arr(RDY.v).filter(function(x){ return x.id !== id; }); }, /* patch BPREADY */ ready: function(){ return arr(RDY.v); },")

# 3. a lead set to 10
rep("  p = Math.round(+p); if (!(p >= 1 && p <= 10)) return Promise.resolve(false);\n  var l0 = leads()",
    "  p = Math.round(+p); if (!(p >= 1 && p <= 10)) return Promise.resolve(false); var was0 = 0;   /* patch BPREADY: Undo puts it back */\n  var l0 = leads()")
rep("  if (prioOf(l0) === p) return Promise.resolve(true);\n  var at = nowIso();", "  if (prioOf(l0) === p) return Promise.resolve(true);\n  var at = nowIso(); was0 = prioOf(l0);")
rep("W._gcResBids.p10(id); } catch (e) { warn(e); }", "W._gcResBids.p10(id, was0); } catch (e) { warn(e); }")
rep("function p10(leadId){\n", "function p10(leadId, was){\n")
OPEN = "      if (j && j.state === 'open') { toast('⭐ Priority 10 — filled in for the bid portal: review it on ✅ Approvals (nothing is posted yet)');"
rep(OPEN, "      if (j && j.state === 'waiting') { toast('🏗 Goes on the bid portal in a few minutes. Undo is on the lead.'); if (W._gcBidReady) W._gcBidReady.setWaiting(leadId, was); }   /* patch BPREADY: an admin set it = the approval */\n" + OPEN)

# 4. the sheet
rep("  if (p10On(c.job)) return false;\n  if (p10Admin()) return false;\n",
    "  if (p10On(c.job)) return false;\n  if (p10Admin()) return false;\n"
    "  var bl = c.l || lead(c.leadId), bRes = !!(W._gcResBidsCore && bl && W._gcResBidsCore.isResidential(bl)); if (bl && !bRes && (p10Prio(bl) >= 9 || s(bl.estimator) || s(bl.estimatorEmail))) return false;   /* patch BPREADY: a bid of ours — the server sends it to an admin */\n")
rep("  try { if (W._gcResBids) W._gcResBids.sheet(box, UI, c, on); } catch (e) { warn(e); }   /* patch RESBIDS: 🔒 private, trade by trade / 🏠 whole job */\n",
    "  try { if (W._gcResBids) W._gcResBids.sheet(box, UI, c, on); } catch (e) { warn(e); }   /* patch RESBIDS: 🔒 private, trade by trade / 🏠 whole job */\n"
    "  try { if (W._gcBidReady && !p10Blocked({ leadId: c.leadId, pid: c.pid, l: c.l, job: on ? J : null })) W._gcBidReady.sheet(box, { on: on, res: UI.res, leadId: c.leadId, pid: c.pid }); } catch (e) { warn(e); }   /* patch BPREADY */\n"
    "  box.addEventListener('change', function(ev){ if (UI.inv && ev.target && ev.target.hasAttribute && ev.target.hasAttribute('data-bp-file')) UI.inv.refresh(); });   /* patch BPREADY: starred subs only with plans */\n")
rep("fresh: !on, trades: function(){ return Object.keys(UI.trades).filter(function(t){ return UI.trades[t]; }); },",
    "fresh: !on, plans: function(){ if (UI.res || !W._gcBidReady) return true; keepTicks(); return W._gcBidReady.hasPlans(UI.files) || !!val('gcbp-link'); } /* patch BPREADY */, trades: function(){ return Object.keys(UI.trades).filter(function(t){ return UI.trades[t]; }); },")
rep("    if (!I.fresh) return;\n    Object.keys(I.auto).forEach(function(e){ var x = byMail(e); if (!I.touched[e] && (!x || !hitTrade(x))) { delete I.on[e]; delete I.pick[e]; delete I.auto[e]; } });\n",
    "    if (!I.fresh) return; var noPl = false; try { noPl = !!(o.plans && !o.plans()); } catch (e) {}   /* patch BPREADY: an invite without plans gets no bids */\n"
    "    Object.keys(I.auto).forEach(function(e){ var x = byMail(e); if (!I.touched[e] && (noPl || !x || !hitTrade(x))) { delete I.on[e]; delete I.pick[e]; delete I.auto[e]; } }); if (noPl) return;\n")
rep("then(function(){ redrawFiles(); upMsg((n ? '✓ ' + n + ' file'", "then(function(){ redrawFiles(); if (n && UI.inv) UI.inv.refresh(); /* patch BPREADY */ upMsg((n ? '✓ ' + n + ' file'")
rep("  }, function(e){ go.disabled = false; go.textContent = '📢 Put on bid portal';\n",
    "  }, function(e){ go.disabled = false; go.textContent = UI.goWas || '📢 Put on bid portal';\n"
    "    if (W._gcBidReady && W._gcBidReady.sheetErr(e, { err: err, close: function(){ close(); W._gcSheetDraft(dkey(c)).clear(); }, add: function(){ var f = m.querySelector('[data-bp-upfile]'); if (f) f.click(); }, priv: function(){ var r = m.querySelector('input[name=\"gcbp-vis\"][value=\"private\"]'); if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); } UI.vis = 'private'; post(); } })) return;   /* patch BPREADY: Post private / Add the plans · sent to an admin */\n")
rep("  err.textContent = ''; go.disabled = true; go.textContent = 'Posting…';\n  var ivEm", "  err.textContent = ''; UI.goWas = go.textContent; go.disabled = true; go.textContent = 'Posting…';\n  var ivEm")
rep("    return fn('bid-hub', body).then(function(){ done++; if (W._gcOnePlan) W._gcOnePlan.fresh({ lead: id }); /* patch ONEPLAN: its plans go with it */ }, function(e){ fail.push(",
    "    return fn('bid-hub', body).then(function(){ done++; if (W._gcOnePlan) W._gcOnePlan.fresh({ lead: id }); /* patch ONEPLAN: its plans go with it */ }, function(e){ if (e && e.extra && e.extra.toAdmin) { toAdm++; return; } /* patch BPREADY */ fail.push(")
rep("var done = 0, fail = [], low10 = 0, resN = 0;", "var done = 0, fail = [], low10 = 0, resN = 0, toAdm = 0;")
rep("toast('📢 ' + done + ' on the bid portal (🔒 private)' + (skip", "toast('📢 ' + done + ' on the bid portal (🔒 private)' + (toAdm ? ' · ' + toAdm + ' sent to an admin to approve' : '') + (skip")
rep("W._gcBidPost = { jobsNow:", "W._gcBidPost = { saveDoc: saveDoc, catOf: catOf, /* patch BPREADY */ jobsNow:")

# 5. the Bid portal tab
rep("    if (BP.f === 'draft' && j.visibility !== 'draft') return false;\n",
    "    if (BP.f === 'draft' && j.visibility !== 'draft') return false;\n    if (BP.f === 'noplans' && !j.noPlans) return false;   /* patch BPREADY */\n")
rep("+ [['draft', '📝 Drafts'], ['archived', '🗄 Archived'], ['deleted', '🗑 Deleted']].map(", "+ [['noplans', '🔴 No plans'], ['draft', '📝 Drafts'], ['archived', '🗄 Archived'], ['deleted', '🗑 Deleted']].map(")
RB = "{ admin: realAdmin() || isAdminish() }); } catch (e) { warn(e); }   /* patch RESBIDS: 🔔 residential leads on the public bid site */\n"
rep(RB, RB + "  try { if (W._gcBidReady) W._gcBidReady.tab(fbar, all); } catch (e) { warn(e); }   /* patch BPREADY */\n")
rep("(del ? '<span class=\"pill draft\">🗑 Deleted</span>' : visToggle(j)) + ((j.openAsk || j.openReq) > 0", "(del ? '<span class=\"pill draft\">🗑 Deleted</span>' : visToggle(j) + (W._gcBidReady ? W._gcBidReady.mark(j) : '') /* patch BPREADY */) + ((j.openAsk || j.openReq) > 0")
rep("W._gcSys2.state().jobId === jobId) W._gcSys2.reload(); } catch (e) {} }, function(e){ toast(e.message, true); });\n}\nfunction award(",
    "W._gcSys2.state().jobId === jobId) W._gcSys2.reload(); } catch (e) {} }, function(e){ if (e && e.extra && e.extra.noPlans && W._gcBidReady) return W._gcBidReady.offer(jobId, e.message); /* patch BPREADY */ toast(e.message, true); });\n}\nfunction award(")

# 6. the block, after the last script
src = src + ('' if src.endswith('\n') else '\n') + '<script id="gc-patch-bpready">\n' + BLOCK.rstrip('\n') + '\n</script>\n'
open(path, 'w', encoding='utf-8').write(src)
print('patched')
