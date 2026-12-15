#!/usr/bin/env python3
"""PHONEBIDEDIT (owner 12/14): "We should be able to edit these bid portal jobs from the app, and the PMs and estimators and APMs need a
bid portal button on their app mode that shows the jobs they are linked to on the bid portal."
 • 🏗 Bid portal is a big tile on the phone Home (PM / APM simple Home: next to 🎤 Speak; it was under ➕ More).
 • The phone 🏗 Bid portal page opens on "My bid jobs" — the ones I am linked to (I posted it, I am its PM / estimator, or I am the PM /
   APM / estimator on its CRM lead or job) — with an "All open" switch.
 • Each bid job's phone page: ✏️ Edit — job name, site address, subs due (date + time), our bid due (date + time, staff only), trades.
   Saved through bid-hub op details (the same rule and the same 📣 update to subs as 📂 Manage). Shown to whoever the server lets
   change it (admin / estimator / office, or someone linked to the job); the server decides.
By role and by link, never by a name. Idempotent."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8').read()
MARK = '/* PHONEBIDEDIT */'
if MARK in s:
    print('PHONEBIDEDIT already patched'); sys.exit(0)

PAIRS = []
def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    if n != cnt:
        print('PHONEBIDEDIT: anchor found %d times (want %d): %s' % (n, cnt, old[:90])); sys.exit(1)
    s = s.replace(old, new); PAIRS.append((old, new))

# 1. the simple Home: 🎤 Speak + 🏗 Bid portal side by side; Bid portal out of ➕ More
rep("""  ['data-ra-a="speak"', '🎤', 'Speak', 'Say it — pick the job, it goes in the CRM', 'gc-fs-wide']
];""", """  ['data-ra-a="speak"', '🎤', 'Speak', 'Say it — pick the job, it goes in the CRM'],
  ['data-pmf-a="bidportal"', '🏗', 'Bid portal', 'My bid jobs · due dates · edit']   /* PHONEBIDEDIT */
];""")
rep("""(showBid ? mbtn('data-pmf-a="bidportal"', '🏗', 'Bid portal') : '') +""", """'' /* PHONEBIDEDIT: 🏗 Bid portal is a Home tile now */ +""")

# 2. the phone bid pages
NEWFN = r"""/* ═════ PHONEBIDEDIT: my bid jobs · ✏️ edit a bid job ═════ */
var BPV = { all: false };
function bpEm(){ try { var A = W.__GC_AUTH__; var e = A && A.email && A.email(); if (e) return low(e); } catch (e) {} return ''; }
function bpNm(){ var em = bpEm(); if (!em) return ''; var u = arr(C().users).filter(function(x){ return low(x.email) === em; })[0]; return low(u && u.name); }
function bpMe(){ try { var st = W._gcSys && W._gcSys.state ? W._gcSys.state() : null; return (st && st.me) || {}; } catch (e) { return {}; } }
function bpAllRole(){ var m = bpMe(); return !!(m.canInvite || m.admin || m.estimator || m.office); }
function bpMine(j){
  var em = bpEm(), nm = bpNm(); if (!em && !nm) return false;
  var eq = function(v){ v = low(v).trim(); return !!v && (v === em || (!!nm && v === nm)); };
  if ([j.postedBy, j.pmEmail, j.pmName, j.postedByName].some(eq)) return true;
  var l = j.crmLeadId ? leadById(j.crmLeadId) : null;
  if (l && [l.pm, l.estimator, l.apm, l.assistantPm, l.pmEmail, l.estimatorEmail, l.apmEmail].some(eq)) return true;
  var p = j.crmProjectId ? proj(j.crmProjectId) : null;
  if (p && [p.pm, p.apm, p.assistantPm, p.estimator, p.pmEmail, p.apmEmail].some(eq)) return true;
  return false;
}
function bpCanEdit(j){ return bpAllRole() || bpMine(j); }
function bpJob(id){ return bpJobs().filter(function(x){ return s(x.id) === s(id); })[0] || null; }
function bpEdit(id){
  var j = bpJob(id); if (!j) { toast('That bid job is not on this phone yet.'); return null; }
  var f = function(k, lab, v, type, hint){ return '<label class="bpe" style="display:block;margin:0 0 12px"><span style="display:block;font-weight:800;font-size:14px;margin:0 2px 6px;color:#374151">' + esc(lab) + (hint ? ' <small style="font-weight:600;color:#6b7280">' + esc(hint) + '</small>' : '') + '</span>' +
    (type === 'ta' ? '<textarea data-bpe="' + k + '" rows="4">' + esc(v) + '</textarea>' : '<input type="' + (type || 'text') + '" data-bpe="' + k + '" value="' + esc(v) + '" style="width:100%;min-height:50px;border:1px solid #d1d5db;border-radius:12px;padding:10px 14px;font:16px Inter,-apple-system,Arial,sans-serif;color:#111827;background:#fff">') + '</label>'; };
  var tr = Array.isArray(j.trades) ? j.trades.map(function(x){ return typeof x === 'object' ? s(x.trade || x.name) : s(x); }).filter(Boolean).join(', ') : s(j.trades);
  var h = f('title', 'Job name', s(j.title)) + f('address', 'Site address', s(j.address), 'text', '(subs see it)') +
    '<div class="two">' + f('due', 'Subs due', s(j.due).slice(0, 10), 'date') + f('dueTime', 'Time', s(j.dueTime), 'time') + '</div>' +
    '<div class="two">' + f('ourDue', 'Our bid due', s(j.ourDue).slice(0, 10), 'date', '(staff only)') + f('ourDueTime', 'Time', s(j.ourDueTime), 'time') + '</div>' +
    f('trades', 'Trades', tr, 'ta', '(comma between trades)') +
    '<div class="m" data-bpe-msg style="color:#b91c1c;font-weight:700;margin:0 2px 10px"></div>' +
    '<button type="button" class="big pri" data-ps-bpsave="' + esc(j.id) + '">💾 Save</button>' +
    '<p class="m" style="color:#6b7280;font-size:14px;margin:4px 2px 0">A change subs see (the due date, the address) sends the invited subs an update — the same as 📂 Manage on a computer. Plans, addenda and invites: 🏗 the full Bid portal.</p>';
  return page('bidedit', '✏️ Edit bid job', h, function(){ return bpPage(id); });
}
function bpSave(btn){
  var id = btn.getAttribute('data-ps-bpsave'), o = D.getElementById('gc-ps-page'), j = bpJob(id); if (!o || !j) return;
  var v = function(k){ var e = o.querySelector('[data-bpe="' + k + '"]'); return e ? s(e.value).trim() : ''; };
  var say = function(m){ var e = o.querySelector('[data-bpe-msg]'); if (e) e.textContent = m; };
  var tr0 = Array.isArray(j.trades) ? j.trades.map(function(x){ return typeof x === 'object' ? s(x.trade || x.name) : s(x); }).filter(Boolean).join(', ') : s(j.trades);
  var split = function(t){ return t.split(/[,\n;]/).map(function(x){ return x.trim(); }).filter(Boolean); };
  if (!v('title')) { say('Give the job a name.'); return; }
  var body = { op: 'details', jobId: id }, n = 0;
  if (v('title') !== s(j.title).trim()) { body.title = v('title'); n++; }
  if (v('address') !== s(j.address).trim()) { body.address = v('address'); n++; }
  if (v('due') !== s(j.due).slice(0, 10) || v('dueTime') !== s(j.dueTime)) { body.due = v('due'); body.dueTime = v('dueTime'); n++; }
  if (v('ourDue') !== s(j.ourDue).slice(0, 10) || v('ourDueTime') !== s(j.ourDueTime)) { body.ourDue = v('ourDue'); body.ourDueTime = v('ourDueTime'); n++; }
  if (split(v('trades')).join('|').toLowerCase() !== split(tr0).join('|').toLowerCase()) { body.trades = split(v('trades')); n++; }
  if (!n) { toast('Nothing changed.'); bpPage(id); return; }
  if ((body.due !== undefined || body.ourDue !== undefined) && v('due') && v('ourDue') && v('ourDue') < v('due')) { say('Our bid due (' + md(v('ourDue')) + ') is before the subs\' due date (' + md(v('due')) + ') — check the dates.'); return; }
  var F = W._gcSys && W._gcSys.fn; if (!F) { say('The bid portal is not on this phone yet — try again in a moment.'); return; }
  btn.disabled = true; btn.textContent = '⏳ Saving…'; say('');
  F('bid-hub', body).then(function(r){
    ['title', 'address', 'due', 'dueTime', 'ourDue', 'ourDueTime'].forEach(function(k){ if (body[k] !== undefined) j[k] = body[k]; });
    if (r && r.due !== undefined) j.due = r.due; if (r && r.dueTime !== undefined) j.dueTime = r.dueTime; if (r && r.trades) j.trades = r.trades.join(', ');
    var nt = (r && r.notice) || {};
    toast('✓ Saved' + (nt.status === 'waiting' ? ' — the subs\' update waits in ✅ Approvals' : nt.sent ? ' — the invited subs were told' : ''));
    try { var X = BPX(); if (X && X.load) X.load(true); } catch (e) {}
    bpPage(id);
  }, function(e){ btn.disabled = false; btn.textContent = '💾 Save'; say(s(e && e.message) || 'Not saved — try again.'); });
}

"""
rep("/* ═════ a lead / a bid — its own simple page ═════ */", NEWFN + "/* ═════ a lead / a bid — its own simple page ═════ */")

# bidFlow: mine / all
rep("""function bidFlow(){
  var X = BPX(), t = today(), J = bpJobs(), L = X ? [] : bids();""", """function bidFlow(){
  var X = BPX(), t = today(), J0 = bpJobs(), JM = J0.filter(bpMine), J = (BPV.all || !X) ? J0 : JM, L = X ? [] : bids();   /* PHONEBIDEDIT: my bid jobs first */""")
rep("""  var o = page('bids', '🏗 Bid portal', '<input type="search" data-ps-q placeholder="🔍 Search bid jobs" autocomplete="off"><div class="k">Open bid jobs (' + n + ') — soonest due first</div>""",
    """  var sw = X ? '<div class="two" role="tablist" aria-label="Which bid jobs" style="margin:0 0 10px"><button type="button" class="big' + (BPV.all ? '' : ' pri') + '" data-ps-bpmine="1" role="tab" aria-selected="' + !BPV.all + '" style="min-height:52px;font-size:16px;margin:0">👤 My bid jobs (' + JM.length + ')</button><button type="button" class="big' + (BPV.all ? ' pri' : '') + '" data-ps-bpall="1" role="tab" aria-selected="' + !!BPV.all + '" style="min-height:52px;font-size:16px;margin:0">All open (' + J0.length + ')</button></div>' : '';
  var o = page('bids', '🏗 Bid portal', sw + '<input type="search" data-ps-q placeholder="🔍 Search bid jobs" autocomplete="off"><div class="k">' + (X && !BPV.all ? 'Bid jobs I am on' : 'Open bid jobs') + ' (' + n + ') — soonest due first</div>""")
rep("""(n ? '<div class="empty" data-ps-none hidden>No bid job matches.</div>' : '<div class="empty">' + (wait ? '⏳ Getting the bid jobs…' : 'No open bid jobs right now.') + '</div>') +""",
    """(n ? '<div class="empty" data-ps-none hidden>No bid job matches.</div>' : '<div class="empty">' + (wait ? '⏳ Getting the bid jobs…' : X && !BPV.all ? 'No open bid jobs with you on them — tap All open to see every bid job.' : 'No open bid jobs right now.') + '</div>') +""")

# bpPage: ✏️ Edit
rep("""    (j.leadId && leadById(j.leadId) ? '<button type="button" class="big" data-ps-lead="' + esc(j.leadId) + '">🧲 The lead ›</button>' : '') +""",
    """    (bpCanEdit(j) ? '<button type="button" class="big pri" data-ps-bpedit="' + esc(j.id) + '">✏️ Edit this bid job</button>' : '') +   /* PHONEBIDEDIT */
    (j.leadId && leadById(j.leadId) ? '<button type="button" class="big" data-ps-lead="' + esc(j.leadId) + '">🧲 The lead ›</button>' : '') +""")

# taps
rep("""data-ps-bp]'); if (bj) { stop(ev); bpPage(bj.getAttribute('data-ps-bp')); return; }""",
    """data-ps-bp]'); if (bj) { stop(ev); bpPage(bj.getAttribute('data-ps-bp')); return; }
    var be = t.closest('[data-ps-bpedit]'); if (be) { stop(ev); bpEdit(be.getAttribute('data-ps-bpedit')); return; }   /* PHONEBIDEDIT */
    var bs = t.closest('[data-ps-bpsave]'); if (bs) { stop(ev); if (!bs.disabled) bpSave(bs); return; }
    if (t.closest('[data-ps-bpmine]')) { stop(ev); BPV.all = false; bidFlow(); return; }
    if (t.closest('[data-ps-bpall]')) { stop(ev); BPV.all = true; bidFlow(); return; }""")

# 3. estimators: 🏗 Bid portal on the phone Home (after ⏰ Bids due); a Home tap opens the phone Bid portal page
rep("""  est:    ['speak', 'sendest', 'newcust', 'bids', 'visit', 'myleads', 'quickest', 'roofscout', 'photos'],""",
    """  est:    ['speak', 'sendest', 'newcust', 'bids', 'bidportal', 'visit', 'myleads', 'quickest', 'roofscout', 'photos'],   /* PHONEBIDEDIT: 🏗 Bid portal */""")
rep("""  var b = t.closest('#_gcJobPick.gc-fh .gc-pmf-t[data-pmf-a]'); if (!b) return '';""",
    """  var b = t.closest('#_gcJobPick.gc-fh .gc-pmf-t[data-pmf-a]'); if (!b) return t.closest('#_gcJobPick.gc-fh [data-ra-a="bidportal"]') ? 'bidportal' : '';   /* PHONEBIDEDIT: the estimator's Home tile too */""")
open(p, 'w', encoding='utf-8').write(s)
# the patch blocks' source files (tests compare the page's block to them): the same changes where they apply
import os
here = os.path.dirname(os.path.abspath(__file__))
for f in ('phonesimple.js', 'fieldsimple.js', 'roleapps.js'):
    fp = os.path.join(here, f)
    if not os.path.exists(fp): continue
    src = open(fp, encoding='utf-8').read()
    if MARK in src: continue
    n0 = 0
    for old, new in PAIRS:
        if src.count(old) == 1: src = src.replace(old, new); n0 += 1
    if n0: open(fp, 'w', encoding='utf-8').write(src); print('  + tools/' + f + ' (' + str(n0) + ' changes)')
print('PHONEBIDEDIT patched')
