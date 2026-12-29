#!/usr/bin/env python3
"""patch INVPHOTOS (owner 12/28): "View job photos from invoice should open up GrayCo Photos, right now it opens up CompanyCam".
The invoice page (index.html _gcViewInvoicePDF): View Job Photos opens this job in GrayCo Photos, in the CRM that is already open.
The copy saved for a customer points to the customer's own portal. The design block stays word for word (_lib/invoice-view.js has the same one)."""
import sys
F = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(F, encoding='utf-8', newline='').read()
if 'patch INVPHOTOS' in t: print('INVPHOTOS: already patched'); sys.exit(0)
def sub(a, b):
    global t
    n = t.count(a)
    if n != 1: print('INVPHOTOS: expected 1, found', n, 'of', a[:70]); sys.exit(1)
    t = t.replace(a, b)
HEAD = "// View a specific client invoice as a professional PDF, right from the list\nwindow._gcViewInvoicePDF = function(invId, pid){\n"
FN = r"""/* patch INVPHOTOS (owner 12/28): "View Job Photos" on the invoice opens the job in GrayCo Photos, never CompanyCam */
window._gcInvPhotosLink = function(html, proj, inv, forCustomer){
  var had = false, pid = String((proj && proj.id) || (inv && inv.pid) || ''), n = 0;
  html = html.replace(/<a class="act-btn act-cc"[^>]*>[^<]*<\/a>/, function(){ had = true; return ''; });
  try { n = window._gcPhotoStats ? window._gcPhotoStats(pid).total : 0; } catch (e) {}
  if (!pid || !(had || n)) return html;
  var q = encodeURIComponent(pid).replace(/'/g, '%27'), a;
  if (forCustomer) a = '<a class="act-btn act-cc" href="https://' + (window.GC_PORTAL_HOST || 'portal.grayco-cs.com') + '/" target="_blank" rel="noopener">\uD83D\uDCF7 View Job Photos</a>';
  else a = '<a class="act-btn act-cc" data-gc-photos="1" href="' + location.origin + '/?app=photos&amp;job=' + q + '" target="_blank" onclick="' +
    "try{var w=(window.opener&&!window.opener.closed)?window.opener:(window.parent!==window?window.parent:null);if(w&&w._gcInvPhotosOpen&&w._gcInvPhotosOpen('" + q + "',window)){if(w===window.opener){if(!w.name)w.name='gc-crm';window.open('',w.name);}return false;}}catch(e){}" +
    '">\uD83D\uDCF7 View Job Photos</a>';
  return html.replace('<div class="actions">', function(m){ return m + a; });
};
/* called by the invoice's window: the job's photos over the CRM that is already open; true = done here */
window._gcInvPhotosOpen = function(q, from){
  if (!window._gcPhotos || typeof window._gcPhotos.open !== 'function') return false;
  var ok = window._gcPhotos.open(decodeURIComponent(q)) === true;
  if (ok && from && from !== window) try { var f = from.frameElement; if (f && f.parentElement) f.parentElement.remove(); } catch (e) {}   /* the invoice shown inside the CRM closes */
  return ok;
};

"""
sub(HEAD, FN + HEAD)
A = "      // If a caller wants the raw standalone HTML (to save as a file for the customer), hand it back.\n      if(window.__gcInvoiceReturnHTML){"
sub(A, "      html = window._gcInvPhotosLink(html, proj, inv, !!window.__gcInvoiceReturnHTML);   /* patch INVPHOTOS */\n" + A)
sub("    clearInterval(iv); open();\n  }, 500);\n}\nif (LAUNCH) launchWhenReady();",
    "    clearInterval(iv); var jm = /[?&]job=([^&#]+)/.exec(location.search), jid = ''; try { jid = jm ? decodeURIComponent(jm[1]) : ''; } catch (e) {}\n    open(jid && itemById(jid) ? jid : undefined);   /* patch INVPHOTOS: /?app=photos&job=<id> opens that job */\n  }, 500);\n}\nif (LAUNCH) launchWhenReady();")
open(F, 'w', encoding='utf-8', newline='').write(t); print('INVPHOTOS: patched')
