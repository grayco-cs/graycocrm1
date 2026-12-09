#!/usr/bin/env python3
"""Idempotent patch BIDPLANS (owner 12/9 on the bid "Apartment fire": "Why are they asking for plans? Shouldn't they be on there?").

The bid job had no plan files and no plan link, so every sub opening it on the bid site got "The plans are not here yet. Ask for
them" and asked. Staff saw the requests but nothing on the job's 📂 Manage panel said the plans were missing.

1. 📂 Manage panel: a job with no plans a sub can see (no visible file, no visible plan link) shows "📐 No plans uploaded yet — add
   plans" on every tab, with ＋ Add plans / 📐 Plans & specs and how many subs are waiting for them (bid-hub manage → subPlans).
2. Our bid due before the sub due date (an old date from the lead, e.g. a bid date from months ago) is flagged in the panel header
   and on the 🏗 Bid portal list, instead of reading "Subs due 12/9 · Our bid due 5/13" as if both were current.
3. 📢 Put on bid portal no longer copies a lead's bid date that has already passed into "our bid due" (and the sub due date one
   business day before it); the form says the old date was left out.
4. The panel header is no longer navy (staff UI rule).
5. BIDCONTACT: the People checkbox says subs see the estimator while bidding.
6. SUBAPPR: the account sheet's CRM-sub link picker asks for pending sign-ups too (invite pickers never get them).
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch BIDPLANS v1 */'
if MARK in src:
    print('already patched'); sys.exit(0)

def once(s, old, new):
    assert s.count(old) == 1, ('anchor count != 1', old[:80], s.count(old))
    return s.replace(old, new)

# 4. header colour (no navy)
src = once(src, "#gcsys2 .hd{background:#241968;", "#gcsys2 .hd{background:#0b4a57;")

# 1. the "No plans uploaded yet" bar on every tab of 📂 Manage
src = once(src, "'<div class=\"bd\" data-tab=\"' + M.tab + '\">' + (r && r.paused ?",
           "'<div class=\"bd\" data-tab=\"' + M.tab + '\">' + noPlansBar(r) + (r && r.paused ?")
src = once(src, "function plansHtml(){\n  var r = M.data, ps = arr(r.plans)", MARK + """ /* a job with no plans a sub can see → staff are told, on every tab */
function plansForSubs(r){
  if (!r) return -1; if (typeof r.subPlans === 'number') return r.subPlans;
  return arr(r.plans).filter(function(p){ return p && !p.staffOnly; }).length + arr(job().plansLinks).length;
}
function noPlansBar(r){
  var j = job(); if (!r || !j || j.deleted || plansForSubs(r) !== 0) return '';
  var w = arr(r.planreqs).filter(function(q){ return q && q.open && (!arr(q.needs).length || arr(q.needs).indexOf('plans') > -1); }).length;
  return '<div data-noplans style="background:#fffbeb;border:1px solid #fcd34d;color:#78350f;border-radius:10px;padding:8px 10px;margin:0 0 10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">'
    + '<b>📐 No plans uploaded yet — add plans</b><span style="flex:1;min-width:180px;font-size:13px">Subs see "Plans coming soon" on the bid site.'
    + (w ? ' <b data-noplans-waiting>' + w + ' sub' + (w === 1 ? ' is' : 's are') + ' waiting for them</b> — adding the plans answers ' + (w === 1 ? 'that request' : 'each request') + ' on the bid site.' : '') + '</span>'
    + '<button type="button" class="b pri" data-a="pick">＋ Add plans</button>' + (M.tab === 'plans' ? '' : '<button type="button" class="b" data-a="tab" data-t="plans">📐 Plans &amp; specs</button>') + '</div>';
}
/* our bid due before the sub due date: an old date (e.g. the lead's bid date from months ago) */
function ourDueOld(j){ return !!(j && s(j.ourDue) && s(j.due) && s(j.ourDue).slice(0, 10) < s(j.due).slice(0, 10)); }
function plansHtml(){
  var r = M.data, ps = arr(r.plans)""")

# 2. the header flag
src = once(src, "(j.ourDue ? ' · Our bid due ' + j.ourDue + (j.ourDueTime ? ' ' + j.ourDueTime : '') : '') + '</span>'   /* patch PLANREQ-F */",
           "(j.ourDue ? ' · Our bid due ' + j.ourDue + (j.ourDueTime ? ' ' + j.ourDueTime : '') : '') + '</span>'   /* patch PLANREQ-F */"
           " + (ourDueOld(j) ? ' <span class=\"pill warn\" data-hdr-ourdue-old title=\"Our bid can\\'t be due before the subs\\' bids — fix it in ✏️ Due (📝 Details → Our bid due)\">⚠ Our bid due is before the sub due date — an old date?</span>' : '')   /* patch BIDPLANS */")
# 2b. the 🏗 Bid portal list
src = once(src, "    + (j.ourDue ? '<div class=\"mut\" data-ourdue=\"' + esc(j.id) + '\">Our bid due ' + esc(mdy(j.ourDue) + (j.ourDueTime ? ' ' + j.ourDueTime : '')) + '</div>' : '');",
           "    + (j.ourDue ? '<div class=\"mut\" data-ourdue=\"' + esc(j.id) + '\">Our bid due ' + esc(mdy(j.ourDue) + (j.ourDueTime ? ' ' + j.ourDueTime : '')) + (j.due && s(j.ourDue).slice(0, 10) < s(j.due).slice(0, 10) ? ' <b data-ourdue-old style=\"color:#b45309\" title=\"Before the sub due date — an old date? Fix it in 📂 Manage → 📝 Details\">⚠ before the subs\\' date</b>' : '') + '</div>' : '');   /* patch BIDPLANS */")

# 3. a lead's past bid date is not copied into a new posting
src = once(src, "  var our = (J && J.ourDue) ? { date: J.ourDue, time: s(J.ourDueTime) } : ourDueOf(l || (e && e.leadId ? lead(e.leadId) : null) || p);   /* patch PLANREQ-F */",
           "  var our = (J && J.ourDue) ? { date: J.ourDue, time: s(J.ourDueTime) } : ourDueOf(l || (e && e.leadId ? lead(e.leadId) : null) || p);   /* patch PLANREQ-F */\n"
           "  UI.ourOld = ''; if (!J && our.date) { var td0 = new Date(), today0 = td0.getFullYear() + '-' + ('0' + (td0.getMonth() + 1)).slice(-2) + '-' + ('0' + td0.getDate()).slice(-2); if (our.date < today0) { UI.ourOld = our.date; our = { date: '', time: '' }; } }   /* patch BIDPLANS: a bid date that has passed is an old one — not our bid due */")
src = once(src, "      + (our.date ? '<div class=\"mut\" data-bp-ourdue>Our bid due: <b>'",
           "      + (UI.ourOld ? '<div class=\"mut\" data-bp-ourold style=\"color:#b45309\">⚠ The lead\\'s bid date (' + esc(md(UI.ourOld)) + ') has passed, so it was left out — set the sub due date here and update the lead\\'s bid date.</div>' : '')   /* patch BIDPLANS */\n"
           "      + (our.date ? '<div class=\"mut\" data-bp-ourdue>Our bid due: <b>'")

# 5. BIDCONTACT (owner 12/9: "While these jobs are in bidding I don't want them calling PMs"): the bid site shows subs the estimator
#    while bidding (the server leaves the PM out); the checkbox says so
src = once(src, "chk('showContacts', 'Subs see them as the contacts (staff phone / e-mail only)')",
           "chk('showContacts', 'Subs see the estimator as the contact while bidding (staff phone / e-mail only; the PM shows once the job is won)')   /* patch BIDCONTACT */")
# 6. SUBAPPR: the bid-site account sheet's 🔗 CRM sub picker still lists a sign-up waiting for approval (linking is part of approving it);
#    every invite picker / suggestion leaves those out (server)
src = once(src, "api('crm-subs', {})", "api('crm-subs', { withPending: true })")
open(path, 'w', encoding='utf-8').write(src)
print('patched')
