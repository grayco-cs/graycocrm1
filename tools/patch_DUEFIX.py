#!/usr/bin/env python3
"""patch DUEFIX (owner 12/10, on the bid site's Edit Job Details: "it keeps going back to this for some reason i keep changing it" —
Bid Due Date 05/12/2026, months past).

A date a person set wins; an automatic source never puts an older date back.
  1. The Lead Inbox import (the CRM's fromItem): a lead whose bid date a person set kept the INBOX's date whenever the inbox's date
     differed from both the lead's and the inbox date it replaced — e.g. an old addendum e-mail read again put 05/12 back on the inbox
     item — and the lead kept the PERSON's bidDueAt stamp, so the bid-job sync (BIDDUE) sent the old date to the bid site as a newer
     person's change. Now the lead keeps the person's date unless the inbox's date was set LATER (a person through the Lead Inbox, or a
     new addendum the server stamped — bidDueAt / bidDueManual / bidDueAddendum) and has not passed; when it does take it, the lead is
     stamped with the inbox's time and who (never the old person's stamp).
  2. The bid-job sync (BIDDUE syncWants): never sends a date that has passed over a bid job whose date is today or later.
  3. The 📢 Put on bid portal sheet: sends the date it was drawn with (baseDue — bid-hub keeps the job's newer date when the sheet did
     not change it), and a restored sheet draft never brings back a due date from before the job's date moved.
Idempotent; every anchor must appear exactly once.
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch DUEFIX v1 */'
if MARK in src:
    print('already patched'); sys.exit(0)


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', old[:90], n)
    src = src.replace(old, new)


# 1. the Lead Inbox import: a person's lead date stays unless the inbox's own date is newer (and stamped)
rep("l.bidDue = (prev && prev.bidDueManual && (s(it.bidDue) === s(prev.bidDueInboxWas) || s(it.bidDue) === s(prev.bidDue))) ? s(prev.bidDue) : s(it.bidDue);   /* LA: a date typed on the lead stays */ l.bidDueWas = s(it.bidDueWas);",
    MARK + r''' (function(){   /* LA: a date typed on the lead stays — unless the Lead Inbox's own date is NEWER (a person there, or a new addendum, stamped) */
    var pm = !!(prev && prev.bidDueManual && s(prev.bidDue)), id = s(it.bidDue), pd = pm ? s(prev.bidDue) : '';
    var tms = function(v){ var t = Date.parse(s(v)); return isFinite(t) ? t : 0; };
    var td = (function(){ try { return new Date().toLocaleString('sv-SE', { timeZone: 'America/Chicago' }).slice(0, 10); } catch (e) { return new Date().toISOString().slice(0, 10); } })();
    var newer = pm && id && (it.bidDueManual === true || Number(it.bidDueAddendum) > 0) && tms(it.bidDueAt) > tms(prev.bidDueAt) && !(id.slice(0, 10) < td && pd.slice(0, 10) >= td);
    if (pm && id !== pd && !newer) { l.bidDue = pd; l.bidDueWas = s(prev.bidDueWas); return; }   /* the person's date stays (and its own stamp) */
    l.bidDue = id; l.bidDueWas = s(it.bidDueWas);
    if (pm && id !== pd) { l.bidDueAt = s(it.bidDueAt); l.bidDueBy = s(it.bidDueBy) || 'Lead Inbox'; if (Number(it.bidDueAddendum) > 0 && !it.bidDueManual) l.bidDueVia = 'addendum'; else delete l.bidDueVia; }   /* stamped as the inbox's change, never with the old person's time */
  })();''')

# 2. the bid-job sync: a date that has passed never goes over a live one
rep("    var manual = !!(l.bidDueManual && s(l.bidDueAt)), auto = false;",
    "    var tdy = (function(){ try { return new Date().toLocaleString('sv-SE', { timeZone: 'America/Chicago' }).slice(0, 10); } catch (e) { return new Date().toISOString().slice(0, 10); } })();\n"
    "    if (o.date < tdy && s(j.due) >= tdy) return;   /* patch DUEFIX: an old (passed) lead date never goes over the bid site's live date */\n"
    "    var manual = !!(l.bidDueManual && s(l.bidDueAt)), auto = false;")

# 3. the 📢 sheet: the date it was drawn with; a restored draft never brings back a date from before the job's date moved
rep("  UI.our = our;", "  UI.our = our; UI.baseDue = J ? s(J.due) + '|' + s(J.dueTime) : null;   /* patch DUEFIX: the date this sheet was drawn with */")
rep("var d = { vis: UI.vis, trades: Object.keys(UI.trades)", "var d = { baseDue: UI.baseDue, vis: UI.vis, trades: Object.keys(UI.trades)")
rep("DF.forEach(function(id){ var e = D.getElementById(id); if (e && d.f && typeof d.f[id] === 'string') e.value = d.f[id]; });",
    "var dueOk = (d.baseDue == null && UI.baseDue == null) || d.baseDue === UI.baseDue;   /* patch DUEFIX: the job's date moved since this draft → the draft's date is not put back */\n"
    "  DF.forEach(function(id){ if (!dueOk && (id === 'gcbp-due' || id === 'gcbp-duet')) return; var e = D.getElementById(id); if (e && d.f && typeof d.f[id] === 'string') e.value = d.f[id]; });")
rep("    due: val('gcbp-due'), dueTime: val('gcbp-duet'), ourDue: s(UI.our && UI.our.date),",
    "    due: val('gcbp-due'), dueTime: val('gcbp-duet'), baseDue: typeof UI.baseDue === 'string' ? UI.baseDue : undefined, ourDue: s(UI.our && UI.our.date),")

open(path, 'w', encoding='utf-8').write(src)
print('patched')
