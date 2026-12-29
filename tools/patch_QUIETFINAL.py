#!/usr/bin/env python3
"""patch QUIETFINAL (12/28): a job whose papers hold the final invoice (Job > Paperwork) and a saved draft of that invoice: about 8 seconds after ANYBODY opened the CRM the browser's own pop-up
came up ("The final invoice for ... waits for ... go ahead anyway?"), though nobody pressed anything: the CRM's own look for new drafts asked the question. That look now holds the invoice without
asking (the same as Cancel). A person who presses Send still gets the question. Idempotent. usage: python3 tools/patch_QUIETFINAL.py [index.html | dir]"""
import os, sys
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'index.html')
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch QUIETFINAL' in t: print('index.html: already patched'); sys.exit(0)
R = [("  var m = finalMissing(p); if (!m.length) return false;\n", "  var m = finalMissing(p); if (!m.length) return false;\n  if (W.__gcQuietScan) return true;   /* patch QUIETFINAL: the CRM's own look for new drafts: held, no pop-up */\n"),
     ("""        window._gcQueueInvoiceApproval(iv);
      }
    });
    } finally {""", """        window.__gcQuietScan=true;   /* patch QUIETFINAL */
        try{ window._gcQueueInvoiceApproval(iv); } finally { window.__gcQuietScan=false; }
      }
    });
    } finally {""")]
for a, b in R:
    assert t.count(a) == 1, (t.count(a), a[:80]); t = t.replace(a, b)
open(p, 'w', encoding='utf-8', newline='').write(t); print('index.html: patched')
