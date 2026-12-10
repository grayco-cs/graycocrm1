#!/usr/bin/env python3
"""patch LEADSRC (owner 12/10): the lead-source check — GrayCo lead or the PM's own lead, decided by the Owner / Admin.

  python3 tools/patch_LEADSRC.py [index.html]

Owner (12/10): "any lead already in the CRM that is given to a PM or anyone is a GrayCo lead". The old rule "a PM entered
the job, so it is his lead" is retired; only a job found nowhere in the system is proposed as the creator's own lead.

What changes (the rule is netlify/functions/_lib/leadcheck.js, inlined here word for word as window.GCLeadCheck; the page
glue is tools/leadsrc_tail.js, window._gcLeadChk):
  1. On create of a job (or lead) its customer is matched against everything that existed before the create date: customers
     and contacts, leads (open / lost / archived / deleted), Lead Inbox, calls / voicemails / texts, web forms, LSA, plan room /
     bid watch / plan scan, bids, prior jobs, 📥 Unsorted and the e-mail the CRM already stores (the mail index, CRM sends).
     10-digit phone, e-mail (any case), address (number + street + zip, no unit, any case), name for commercial work.
     Any match → "GrayCo lead — first seen <date> via <channel>"; no match → "<creator>'s own lead (proposed)".
  2. "Lead-source check" switch (default ON, only Owner / Admin turn it off, no end date). While ON every new job's answer
     is only proposed: a ✅ Approvals card (kind lead_source, never auto-approved) with ✅ GrayCo lead / 👤 <PM>'s own lead /
     🔎 Show matches. Until answered, commission, P&L and PM pay show "⏳ Lead source pending owner OK" and leave the job
     out of payable totals and payroll runs.
  3. A decision recalculates an unpaid commission; a paid one is never changed — a lead_source_adj card proposes an
     adjustment line the owner approves. Every decision is logged (gc_leadsrc_decisions, archived, never purged).
  4. Existing jobs keep their values; ✏️ Edit Project has an Owner / Admin "🔎 Re-check" that only creates a card.
  5. Owner (12/10): "any lead from nick or grayco means grayco leads" / "nick or wesley / admins … we dont get commission": a lead
     person with the Admin role or an Owner 1 / 2 seat (or GrayCo itself) is a GrayCo lead at once — never a card or a review line, never
     an own-lead credit; existing jobs credited that way are mapped to GrayCo by the Owner / Admin's page (logged; no commission change).
  6. 📊 Lead scoreboard → "📋 Leads given to PMs" (Owner / Admin only): one row per lead handed to a PM — date given, PM, GrayCo / own,
     stage, days since the last touch (⚠ 3+ days), value once signed; PM and date filters; per-PM given / contacted / appointment /
     signed / close %.

Anchors are asserted to occur exactly once; a re-run prints "already patched". The same small edits are made to
netlify/functions/_lib/leadsource.js and pmtrack.js (the page carries copies of both).
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_LEADSRC_CHECK__'

LIB = {
  'netlify/functions/_lib/leadsource.js': [
    ("  /* patch PMTRACK: an Admin / Owner's Confirm / Not theirs on an own lead stands */\n",
     "  /* patch LEADSRC-CHECK (owner 12/10): the Owner / Admin's answer on the lead-source check stands */\n"
     "  const lsc = j.leadSrcCheck;\n"
     "  if (lsc && lsc.state === 'confirmed' && lsc.decided && /^(company|self)$/.test(s(lsc.decided.source))) return { source: lsc.decided.source, pm: lsc.decided.source === 'self' ? s(lsc.decided.owner) : '', origin: 'override', decided: true, reason: (lsc.decided.source === 'self' ? 'Own lead' : 'GrayCo lead') + ' — lead-source check, ' + (s(lsc.decided.by) || 'an admin'), evidence: null };\n"
     "  /* patch PMTRACK: an Admin / Owner's Confirm / Not theirs on an own lead stands */\n"),
    ("    if (j.leadSourceOverride || ov[j.id]) return;   /* an admin already set this one by hand */",
     "    if (j.leadSourceOverride || ov[j.id]) return;   /* an admin already set this one by hand */\n"
     "    if (j.leadSrcCheck) return;   /* patch LEADSRC-CHECK: the lead-source check card answers this job */"),
  ],
  'netlify/functions/_lib/pmtrack.js': [
    ("  var c = j.ownLeadClaim;\n  if (c && c.state === 'confirmed') return { source: 'self'",
     "  /* patch LEADSRC-CHECK (owner 12/10): the Owner / Admin's answer on the lead-source check stands */\n"
     "  var lsc = j.leadSrcCheck;\n"
     "  if (lsc && lsc.state === 'confirmed' && lsc.decided && /^(company|self)$/.test(s(lsc.decided.source))) return { source: lsc.decided.source, pm: lsc.decided.source === 'self' ? s(lsc.decided.owner) : '', decided: true, why: (lsc.decided.source === 'self' ? 'Own lead' : 'GrayCo lead') + ' — lead-source check, ' + (s(lsc.decided.by) || 'an admin'), rule: 'lead-source check' };\n"
     "  var c = j.ownLeadClaim;\n  if (c && c.state === 'confirmed') return { source: 'self'"),
    ("function decided(j){ return !!(j && (j.leadSourceOverride ||",
     "function decided(j){ return !!(j && (j.leadSourceOverride || (j.leadSrcCheck && j.leadSrcCheck.state === 'confirmed') /* patch LEADSRC-CHECK */ ||"),
    ("    if (!j || !j.id || j.deleted === true || decided(j) || ccOnly(j) || personSet(j, 'leadSource')) return null;",
     "    if (!j || !j.id || j.deleted === true || decided(j) || j.leadSrcCheck /* patch LEADSRC-CHECK */ || ccOnly(j) || personSet(j, 'leadSource')) return null;"),
    ("function pendingItems(projects){ return arr(projects).filter(function(j){ return j && !j.deleted && j.ownLeadClaim && j.ownLeadClaim.state === 'pending'; })",
     "function pendingItems(projects){ return arr(projects).filter(function(j){ return j && !j.deleted && !j.leadSrcCheck /* patch LEADSRC-CHECK: its own card */ && j.ownLeadClaim && j.ownLeadClaim.state === 'pending'; })"),
  ],
}
LIB_MARK = 'patch LEADSRC-CHECK'

def once(t, a, b, where):
    n = t.count(a)
    assert n == 1, '%s: anchor found %d times: %r' % (where, n, a[:90])
    return t.replace(a, b)

def patch_lib(rel):
    p = os.path.join(ROOT, rel); t = open(p, encoding='utf-8').read()
    if LIB_MARK in t: print(rel + ': already patched'); return
    for a, b in LIB[rel]: t = once(t, a, b, rel)
    open(p, 'w', encoding='utf-8').write(t); print(rel + ': patched')

src = open(path, encoding='utf-8').read()
if MARK in src:
    print('LEADSRC: already patched')
else:
    for rel in LIB:
        for a, b in LIB[rel]: src = once(src, a, b, 'index.html (' + os.path.basename(rel) + ' copy)')

    # 1. the CRM's auto-approve never answers a lead-source card (the server's _lib/autoappr.js has the same line)
    src = once(src, "  if (k === 'lead_first_contact') return 'late';           /* patch GOLIVE2 */\n",
               "  if (k === 'lead_first_contact') return 'late';           /* patch GOLIVE2 */\n"
               "  if (/^lead_source/.test(k) || m.leadSource === true) return 'leadsrc';   /* patch LEADSRC (owner 12/10): the owner's, never automatic */\n", 'autoappr excluded')
    src = once(src, "review: 'thank-you / review request — a person always approves it', late:",
               "review: 'thank-you / review request — a person always approves it', leadsrc: 'lead-source decision — the Owner / Admin always answers it', late:", 'autoappr label')
    # 2. only the Owner / Admin sees and answers these cards
    src = once(src, 'var AP4K_ADMIN = ["offer_letter",', 'var AP4K_ADMIN = ["lead_source","lead_source_adj","offer_letter",', 'AP4K_ADMIN')

    # 3. the rule (the same file the server runs) + the page's part
    core = open(os.path.join(ROOT, 'netlify/functions/_lib/leadcheck.js'), encoding='utf-8').read().rstrip('\n')
    tail = open(os.path.join(HERE, 'leadsrc_tail.js'), encoding='utf-8').read().rstrip('\n')
    for x in (core, tail): assert '</script' not in x.lower(), 'no </script> inside the patch'
    assert src.rstrip().endswith('</script>'), 'page end'
    src = (src.rstrip('\n') + '\n<script id="gc-patch-leadsrc-check">\n' + core + '\n' + tail + '\n</script>\n')
    assert src.count(MARK) == 1 and src.count('<script id="gc-patch-leadsrc-check">') == 1
    open(path, 'w', encoding='utf-8').write(src)
    print('LEADSRC: patched')

for rel in LIB: patch_lib(rel)
