#!/usr/bin/env python3
"""patch HELDMAIL (owner side 12/24): e-mails to an adjuster that data-entry mode kept back while the CRM wrote "sent" (their number from the mail service starts with
paused-, golive- or jan-). They never went out and nothing sends them later. The claim now says so, "This one did not go out", with "Send again": a person presses it on
that one e-mail; "Retry all" leaves them alone. The server's half: netlify/functions/integrations.js (take, send), _lib/claimsend.js (log). Idempotent."""
import os, sys
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
t = open(P, encoding='utf-8', newline='').read()
if 'patch HELDMAIL' in t: print('HELDMAIL: already patched'); sys.exit(0)
def r(a, b):
    global t
    if t.count(a) != 1: sys.exit('HELDMAIL: found %d times: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b)
r("function outbox(){ return OB.all().filter(function(x){ return x && x.deleted !== true; }); }",
  "/* patch HELDMAIL: marked \"sent\", but data-entry mode kept it back: it never went out. Only a person sends it again, one by one */\n"
  "function neverWent(x){ return !!x && x.status === 'sent' && /^(paused|golive|jan)-/.test(s(x.remoteId)); }\n"
  "function outbox(){ return OB.all().filter(function(x){ return x && x.deleted !== true; }).map(function(x){ return neverWent(x) ? Object.assign({}, x, { status: 'failed', never: true, nextAt: 8.64e15, lastError: 'This one did not go out. Data-entry mode kept it back.' }) : x; }); }")
r("if (!x || x.status === 'sent' || x.status === 'approval' || x.status === 'denied') return; delete OB_NOTYOU[id]; OB.put(Object.assign({}, x, { status: 'queued',",
  "if (!x || (x.status === 'sent' && !neverWent(x)) || x.status === 'approval' || x.status === 'denied') return; delete OB_NOTYOU[id]; OB.put(Object.assign({}, x, neverWent(x) ? { sentAt: '', remoteId: '', again: nowIso() } : {}, { status: 'queued',")
r("case 'retryall': return retry(outbox().filter(function(x){ return x.status === 'failed'", "case 'retryall': return retry(outbox().filter(function(x){ return !x.never && (x.status === 'failed'")
i = t.index("case 'retryall':"); j = t.index("x.status === 'needs-access'; })", i); t = t[:j] + "x.status === 'needs-access'); })" + t[j + len("x.status === 'needs-access'; })"):]
r("""data-v="' + esc(x.id) + '">Retry</button>' : ''); }).join('') +""", """data-v="' + esc(x.id) + '">' + (x.never ? 'Send again' : 'Retry') + '</button>' : ''); }).join('') +""")
r("(items.some(function(x){ return x.status === 'failed' || x.status === 'needs-access'; }) ? '<button class=\"gcbb-btn sm\" data-a=\"retry\" data-v=\"' + esc(items.filter(function(x){ return x.status === 'failed' || x.status === 'needs-access'; })",
  "(items.some(function(x){ return !x.never && (x.status === 'failed' || x.status === 'needs-access'); }) ? '<button class=\"gcbb-btn sm\" data-a=\"retry\" data-v=\"' + esc(items.filter(function(x){ return !x.never && (x.status === 'failed' || x.status === 'needs-access'); })")
r("esc(x.lastError) + (x.tries ? ' · try ' + x.tries : '') + '</div>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p style=\"color:var(--muted);margin:0\">Nothing sent yet.</p>')",
  "esc(x.lastError) + (x.tries && !x.never ? ' · try ' + x.tries : '') + '</div>' : '') + (x.never ? '<button class=\"gcbb-btn sm\" data-a=\"retry\" data-v=\"' + esc(x.id) + '\">Send again</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p style=\"color:var(--muted);margin:0\">Nothing sent yet.</p>')")
r("    if (ob.failed) t.push('<button class=\"gcbb-tag bad\" data-a=\"retryall\" style=\"border:0\">✕ ' + ob.failed + ' not sent — retry</button>');",
  "    var nv = outbox().filter(function(x){ return x.never; }).length; ob.failed -= nv;   /* patch HELDMAIL */\n"
  "    if (ob.failed) t.push('<button class=\"gcbb-tag bad\" data-a=\"retryall\" style=\"border:0\">✕ ' + ob.failed + ' not sent — retry</button>');\n"
  "    if (nv) t.push('<span class=\"gcbb-tag warn\">' + nv + ' did not go out. Look in the claim’s Sync tab</span>');")
open(P, 'w', encoding='utf-8', newline='').write(t); print('HELDMAIL: patched')
