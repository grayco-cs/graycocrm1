#!/usr/bin/env python3
"""patch TPAJOBS (owner 12/28: "we need to be able to receive jobs from accuserve tpa programs into our crm … make sure when we get jobs into those systems they automatically go
into our system too"): the page half. The server half is netlify/functions/_lib/tpajobs.js (claim-inbox.js). Here only the places where tpajobs-ui.js shows itself:
the claim (both views), the claims mail list, Insurance > Integrations. Needs CLAIMBOX, CLAIMWAY, CLAIMSWITCH. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(R, 'index.html'); n = 0
t = open(P, encoding='utf-8', newline='').read()
def once(a, b, what, k=1):
    global t, n
    if b in t: return
    if t.count(a) != k: sys.exit('TPAJOBS: %s found %d times' % (what, t.count(a)))
    t = t.replace(a, b); n += 1
once('<script src="claimfacts-ui.js" defer></script>', '<script src="claimfacts-ui.js" defer></script><script src="tpajobs-ui.js" defer></script>', 'the script')
once("""      (window._gcClaimWay ? window._gcClaimWay.giveHtml(A, c) : '') + /* patch CLAIMWAY */
""", """      (window._gcClaimWay ? window._gcClaimWay.giveHtml(A, c) : '') + /* patch CLAIMWAY */
      (window._gcTpaJobs ? window._gcTpaJobs.claimHtml(c) : '') + /* patch TPAJOBS */
""", 'the claim, wide view')
once("""  return next + auto + (window._gcClaimWay ? window._gcClaimWay.giveHtml(A, c) : '') /* patch CLAIMWAY */ + suggPanel(c)""", """  return next + auto + (window._gcClaimWay ? window._gcClaimWay.giveHtml(A, c) : '') /* patch CLAIMWAY */ + (window._gcTpaJobs ? window._gcTpaJobs.claimHtml(c) : '') /* patch TPAJOBS */ + suggPanel(c)""", 'the claim, easy view')
once("""esc(SCOPES[c.scope] || 'Reconstruction') + '</span>' + (c.program""", """esc(SCOPES[c.scope] || (c.progNotice ? 'Kind of work not set' : 'Reconstruction') /* patch TPAJOBS */) + '</span>' + (c.program""", 'the kind of work on the claim')
once("""var hold = x.status === 'loading' || !!(x.sender && x.sender.hold); return '<div class="gcbb-panel gcbb-mail\"""", """var hold = x.status === 'loading' || !!(x.sender && x.sender.hold), tj = !hold && window._gcTpaJobs ? window._gcTpaJobs.card(A, x) : ''; /* patch TPAJOBS */ return '<div class="gcbb-panel gcbb-mail\"""", 'the card in the claims mail')
once("""(hold ? '' : (/not confirmed/i.test(s(x.sender && x.sender.label))""", """(tj ? tj + '</div>' : hold ? '' : (/not confirmed/i.test(s(x.sender && x.sender.label))""", 'the card in place of the guess')
once("""      eqSettingsPanel() + P2PANELS.contacts(A, null) +
      '<div class="gcbb-panel"><h3>Outbox</h3>""", """      (window._gcTpaJobs ? window._gcTpaJobs.settings(A) : '') + /* patch TPAJOBS */
      eqSettingsPanel() + P2PANELS.contacts(A, null) +
      '<div class="gcbb-panel"><h3>Outbox</h3>""", 'Integrations')
if not n: print('already patched'); sys.exit(0)
open(P, 'w', encoding='utf-8', newline='').write(t); print('patched, %d places' % n)
