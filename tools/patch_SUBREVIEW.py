#!/usr/bin/env python3
"""patch SUBREVIEW — the owner's sub & bid portal decisions (12/14) in the CRM page.

  python3 tools/patch_SUBREVIEW.py [index.html]

  1. Sub pay rule: in by Wednesday → paid the NEXT week's Friday (the check run, the ADP sub schedule, every sub-facing text);
     moving ONE invoice EARLIER than the rule (📅 Pay date by hand / ⚡ Pay ASAP) is an Admin's call (logged as before).
  2. Expired COI on an active job: the Friday pay list asks window._gcSubPayHold (subreview.js) — pay held; the job page banner.
  3. One expiry-reminder system: the page's own old "insurance expiring" e-mail drafts (coi_requests) are off; the ⚡ Automations rows.
  5. No "not selected" notes: the award sheet's "Tell the other bidders …" tick is gone.
  7. Lien waivers: OFF by default (no commercial default); the PM of the job may turn them on; the check waits for the signed waiver.
  8. 🏆 Award: + the PM on their own job (the server lists them in me.canAwardJobs).
  + <script src="subreview.js" defer>.
Each replacement must match exactly once; a second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '<script src="subreview.js" defer></script>'
if MARK in src:
    print('already patched'); sys.exit(0)

R = [
 # 1. the pay rule — the ADP sub schedule
 ("  return addDays(cut, (crs.payDay - crs.cutoffDay) + 7 * (crs.weeksAfter || 0));",
  "  return addDays(cut, (crs.payDay - crs.cutoffDay) + 7 * 1);   /* patch SUBREVIEW (owner 12/14): the NEXT week's pay day, whatever an old saved weeksAfter says */", 1),
 ("' are paid that ' + DN[crs.payDay] + '.", "' are paid the next week\\'s ' + DN[crs.payDay] + '.", 1),
 # 1. the check run's rule
 ("  pay.setDate(cut.getDate() + (s.payDay - s.cutoffDay) + 7*s.weeksAfter);",
  "  pay.setDate(cut.getDate() + (s.payDay - s.cutoffDay) + 7*1);   /* patch SUBREVIEW (owner 12/14): the NEXT week's Friday (sub invoices; commissions keep their own rule) */", 1),
 ("    rule: made ? 'in by Wed '+iso(cut).slice(5)+', paid that Friday'", "    rule: made ? 'in by Wed '+iso(cut).slice(5)+', paid the next week\\'s Friday'", 1),
 ("Invoices in by Wednesday are paid that Friday. An admin can move any single one with “Change date”.",
  "Invoices in by Wednesday are paid the Friday of the following week. Only an admin can move one up to the same-week Friday (logged).", 1),
 # 1. sub-facing texts (bid invites, the sub packet, the agreement)
 ("paid that Friday; later invoices the following Friday", "paid the Friday of the following week; later invoices the Friday after that", 7),
 ("standard GrayCo sub pay schedule (in by Wednesday: paid that Friday)", "standard GrayCo sub pay schedule (in by Wednesday: paid the Friday of the following week)", 1),
 ("is paid that Friday; an invoice received Thursday through Sunday is paid the following Friday. GrayCo may mark an invoice Pay ASAP (placed on the next Friday pay list; GrayCo\\'s normal approval still applies).",
  "is paid the Friday of the following week; an invoice received Thursday through Sunday is paid the Friday after that. A GrayCo admin may move one invoice up to the same-week Friday (GrayCo\\'s normal approval still applies).", 1),
 ("weekly: 'Weekly (in by Wednesday, paid that Friday)'", "weekly: 'Weekly (in by Wednesday, paid the next week\\'s Friday)'", 1),
 # 1. an earlier pay date = an admin's call
 ("  if (!canSet()) return { ok: false, why: 'Only an Admin or the Office can change a pay date.' };\n  var d = day(date); if (!d) return { ok: false, why: 'Pick a date.' };",
  "  if (!canSet()) return { ok: false, why: 'Only an Admin or the Office can change a pay date.' };\n  var d = day(date); if (!d) return { ok: false, why: 'Pick a date.' };\n  if (W._gcSubPayEarlyOk && !W._gcSubPayEarlyOk(invOf(invId), d)) return { ok: false, why: 'Only an Admin can pay an invoice earlier than the rule (the same-week Friday). The Office can move it later.' };   /* patch SUBREVIEW (owner 12/14) */", 1),
 ("  var rule = day(inv.payDateOverride) || day(inv.payDate);",
  "  var rule = day(inv.payDateOverride) || day(inv.payDate);\n  if (rule && day(o.date) < rule && W._gcSubPayEarlyOk && !W._gcSubPayEarlyOk(inv, o.date)) return inv;   /* patch SUBREVIEW: earlier than the rule = an Admin only */", 1),
 ("function canSet(){ var u = me(); return !!(u && (u.role === 'Admin' || low(u.payType) === 'owner' || /office/i.test(s(u.role)))); }",
  "function canSet(){ var u = me(); return !!(u && (u.role === 'Admin' || low(u.payType) === 'owner')); }   /* patch SUBREVIEW (owner 12/14): ⚡ Pay ASAP = the same-week Friday → an Admin only (was + the Office) */", 1),
 # 2. the Friday pay list asks about holds (expired COI on an active job, a lien waiver still to sign)
 ("    var c = compliance(iv.sub);",
  "    var c = compliance(iv.sub);\n    try { if (window._gcSubPayHold) c = window._gcSubPayHold(iv, c) || c; } catch (e) {}   /* patch SUBREVIEW: ⛔ expired COI on an active job / 📝 lien waiver to sign */", 1),
 # 3. one expiry-reminder system: the page's own old e-mail drafts are off
 ("  if (!(window._gcAutoOn && window._gcAutoOn('coi_requests'))) return;   /* patch AUTOPANEL */",
  "  return;   /* patch SUBREVIEW (owner 12/14): ONE expiry-reminder system — the server's sub_doc_expiry (portal 30 / 14, e-mail + text 7 / 0, weekly); this old draft maker is off */", 1),
 # 5. no "not selected" notes
 ("    + (others ? '<label class=\"ck\"><input type=\"checkbox\" data-be-others> <span>Tell the other ' + others + ' bidder' + (others === 1 ? '' : 's') + ' in this trade they were not selected <span class=\"mut\">(a short polite e-mail — no prices, no names)</span></span></label>' : '')",
  "    + ''   /* patch SUBREVIEW (owner 12/14): no \"not selected\" notes to the other bidders */", 1),
 # 7. lien waivers: off by default, the PM of the job may turn them on, the check waits
 ("function comOn(pid){", "function comOn(pid){ return false;   /* patch SUBREVIEW (owner 12/14): OFF by default for every job — the PM / an admin turns it on per job */", 1),
 ("  if (!p || !(isAdmin() || isOffice())) return '';", "  if (!p || !(isAdmin() || isOffice() || (W._gcSubReview && W._gcSubReview.isJobPm(p)))) return '';   /* patch SUBREVIEW: + the PM of this job */", 1),
 ("(comOn(p.id) ? '— on by default for commercial jobs (untick to turn off)' : '— optional; off unless you turn it on')",
  "((p.isCommercial === true || p.commercial === true) && !jobOn ? '— off; this is a commercial job — tick below to require them' : '— off unless the PM or an admin turns it on (meant for commercial jobs)')", 1),
 ("> Every sub on this job must sign one</label>", "> Require lien waivers on this job — each payment waits for the sub’s signed waiver (in their portal)</label>", 1),
 ("else if (on) tag = '<span style=\"font-size:11px;color:#b45309;font-weight:700;margin-left:6px\">⚠ no lien waiver yet</span>';",
  "else if (on) tag = '<span style=\"font-size:11px;color:#b91c1c;font-weight:700;margin-left:6px\">⛔ pay waits for the signed lien waiver</span>';   /* patch SUBREVIEW */", 1),
 ("ST.call(W, function(){ if (isAdmin() || isOffice()) load(true); }, 9000);",
  "ST.call(W, function(){ if (isAdmin() || isOffice() || (W._gcSubReview && W._gcSubReview.pmRole())) load(true); }, 9000);   /* patch SUBREVIEW: + PMs (their job's switch) — one read */", 1),
 # 8. award on the PM's own job
 ("  var aw = canPublic();", "  var aw = canPublic() || !!(BP.me && Array.isArray(BP.me.canAwardJobs) && BP.me.canAwardJobs.indexOf(String(jobId)) > -1);   /* patch SUBREVIEW: + the PM on their own job (the server's list) */", 1),
 ("if (st && st.me && st.me.canPublic) return true; if (st && /estimat|^admin$/i.test(s(st.role))) return true; } catch (e) {} return false; }",
  "if (st && st.me && st.me.canPublic) return true; if (st && st.me && Array.isArray(st.me.canAwardJobs) && st.me.canAwardJobs.indexOf(s(UI.jobId)) > -1) return true; if (st && /estimat|^admin$/i.test(s(st.role))) return true; } catch (e) {} return false; }   /* patch SUBREVIEW: + the PM on their own job */", 1),
 # the page script
 ('<script src="apprinbox.js" defer></script>   <!-- patch APPRINBOX: the Approvals inbox -->', '<script src="apprinbox.js" defer></script>   <!-- patch APPRINBOX: the Approvals inbox -->\n' + MARK + '   <!-- patch SUBREVIEW: sub & bid portal decisions (owner 12/14) -->', 1),   # r232: the whole line, so the APPRINBOX comment stays on it (other patches anchor on it)
]
for a, b, n in R:
    c = src.count(a)
    assert c == n, ('expected %d, found %d' % (n, c), a[:90])
    src = src.replace(a, b)

# 3 / 7. the ⚡ Automations rows (the page keeps a copy of the server's list)
ROWS = {
 "  ['lien_waiver_requests',": "  ['lien_waiver_requests', 'sub', 'A', 0, 1, 'both', 'Lien waiver requests', 'Owner 12/14: OFF for every job unless the PM or an admin turns it on for that job (meant for commercial jobs). On such a job each approved sub invoice puts a lien waiver in the sub’s portal to sign and the check waits until it is signed. Nothing happens on a job that is not turned on.'],   /* patch SUBREVIEW */",
 "  ['coi_requests',": "  ['coi_requests', 'sub', 'A', 0, 0, 'server', 'Paper expiry reminders — old run (replaced)', 'Owner 12/14: replaced by “Sub document expiry reminders” (one system). This older run no longer sends anything.'],   /* patch SUBREVIEW */",
 "  ['sub_doc_expiry',": "  ['sub_doc_expiry', 'sub', 'A', 0, 1, 'server', 'Sub document expiry reminders (COI / WC / license / W-9)', 'Owner 12/14 — the ONE reminder system: 30 and 14 days before a paper runs out a notice in the sub’s portal (no e-mail); 7 days before and on the day an e-mail plus a text (the text only when Twilio is set up; STOP honoured); then once a week while expired. E-mails weekdays 8 AM–5 PM, no texts in quiet hours. An expired COI while on an active job: no new schedule dates and pay held until a current one is on file (an admin can override, logged).'],   /* patch SUBREVIEW */",
}
lines = src.split('\n'); hit = dict((k, 0) for k in ROWS)
for i, l in enumerate(lines):
    for k, v in ROWS.items():
        if l.startswith(k):
            lines[i] = v; hit[k] += 1
assert all(n == 1 for n in hit.values()), hit
src = '\n'.join(lines)
open(path, 'w', encoding='utf-8').write(src)
print('SUBREVIEW ok')
