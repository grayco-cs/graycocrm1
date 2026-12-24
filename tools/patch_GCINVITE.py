#!/usr/bin/env python3
"""patch GCINVITE — the CRM page's side of the Admins' "BID INVITE" text (owner 12/23; server: netlify/functions/_lib/gcinvite.js).

  python3 tools/patch_GCINVITE.py [index.html]

  1. textMarks: "pass" texted back → the lead is Lost / Not bidding the way the CRM marks it (kept, can be reopened), and "9 Pat" after a pass
     opens it again. (The priority and the person come through what the page already reads: gc_lead_keep and gc_lsa_decisions.)
  2. setPriority: 8, 9 or 10 → after the save the server is asked once to read the lead's plans now (autotakeoff.js lead-start), not at its
     next 10-minute run. No timer. The server checks the priority, the plans and "once per plan set" itself.
  3. A lead's link from a text, opened on a phone by an Admin: that one lead opens (his 12/7 rule "bids on the app: Admins see Priority 10 only"
     answered it with "Open this bid on the desktop"). The lists on the app stay as they are; a PM / the office as before.
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '/* patch GCINVITE' in src:
    print('already patched'); sys.exit(0)

def once(old, new, label):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', label, n)
    src = src.replace(old, new)

once("""      if (!l || (l.lsaDecidedAt && s(l.lsaDecidedAt) >= s(d.at))) return;
""", """      if (!l || (l.lsaDecidedAt && s(l.lsaDecidedAt) >= s(d.at))) return;
      if (d.noBid || d.reopen) {   /* patch GCINVITE: an Admin texted "pass" to a bid invite (or changed his mind) — Lost / Not bidding, kept */
        if (l.pid || /^won$/i.test(s(l.stage))) return;
        if (d.reopen) { if (l.notBiddingVia !== 'text') { saveLead(l.id, { lsaDecidedAt: s(d.at) }); return; } saveLead(l.id, { stage: 'New Lead', stageChangedAt: s(d.at), status: s(l.statusBeforeLost), bidStatus: s(l.bidStatusBeforeLost), notBidding: false, notBiddingVia: '', lostReason: '', lostAt: '', lsaDecidedAt: s(d.at) }); return; }
        saveLead(l.id, { statusBeforeLost: /^(lost|dead)$/i.test(s(l.status)) ? s(l.statusBeforeLost) : s(l.status), bidStatusBeforeLost: s(l.bidStatus) === 'No bid' ? s(l.bidStatusBeforeLost) : s(l.bidStatus), stage: 'Lost', stageChangedAt: s(d.at), bidStatus: 'No bid', notBidding: true, notBiddingBy: s(d.by), notBiddingAt: s(d.at), notBiddingVia: 'text', lostReason: 'Not bidding (' + s(d.by) + ', by text)', lostAt: s(d.at), lsaDecidedAt: s(d.at) }); return;
      }
""", 'textMarks')

once("""if (W._gcResBids && W._gcResBids.p10) W._gcResBids.p10(id); } catch (e) { warn(e); } }); }, 300);""",
     """if (W._gcResBids && W._gcResBids.p10) W._gcResBids.p10(id); } catch (e) { warn(e); } }); if (p >= 8) Promise.resolve(sv).then(null, function(){}).then(function(){ return fn('autotakeoff', { body: { action: 'lead-start', jobId: id, priority: p } }); }).then(null, function(){});   /* patch GCINVITE: its plans are read now */ }, 300);""", 'setPriority')
once("""  return r === 'all' || (r === 'p10' && prioAL(l) === 10);""",
     """  return r === 'all' || (r === 'p10' && (prioAL(l) === 10 || (!u && !!W.__gcLeadLink && (s(l.id) === W.__gcLeadLink || s(l.inboxId).replace(/^LI-/, 'LEADIN-') === W.__gcLeadLink))));   /* patch GCINVITE: an Admin opened this lead's link from a text */""", 'appOkAL')
once("""return appViewAL() ? 'app:' + ruleAL() : 'desk'; } catch (e) { return ''; } };""", """return appViewAL() ? 'app:' + ruleAL() + (W.__gcLeadLink ? ':' + W.__gcLeadLink : '') : 'desk'; } catch (e) { return ''; } };""", 'appKey')
once("""sec: (/[#&]sec=([^&]+)/.exec(h) || [])[1] || '', at: Date.now(), refreshed: false };""", """sec: (/[#&]sec=([^&]+)/.exec(h) || [])[1] || '', at: Date.now(), refreshed: false, link: 1 };""", 'readHash')
once("""  if (byId(WANT.id) && typeof W._gcAppLeadOk === 'function' && !W._gcAppLeadOk(byId(WANT.id)))""", """  if (WANT.link) W.__gcLeadLink = WANT.id;   /* patch GCINVITE: APPLEADS lets an Admin open the lead of a link he was texted */
  if (byId(WANT.id) && typeof W._gcAppLeadOk === 'function' && !W._gcAppLeadOk(byId(WANT.id)))""", 'tickWant')
open(path, 'w', encoding='utf-8').write(src)
print('patched')
