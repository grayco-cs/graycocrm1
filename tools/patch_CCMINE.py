#!/usr/bin/env python3
"""patch CCMINE (owner 12/23: "company cam isnt tranfering some of biffles jobs"): on GrayCo Photos a PM sees their OWN CompanyCam projects that
are waiting (the server sends a PM only their own), and a project with no customer phone / e-mail asks for one right on its row
("＋ Create job" alone never made it). index.html only; the server half is in companycam-sync.js / companycam-webhook.js. Idempotent."""
import sys
p = 'index.html'; t = open(p, encoding='utf-8').read()
if 'patch CCMINE' in t: print('CCMINE: already patched'); sys.exit(0)
def r(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:80]); t = t.replace(a, b)
r("function linkAllowed(){ if (isOffice()) return true; try { return !!(window._gcRP && typeof window._gcRP.role === 'function' && /office|admin|owner/i.test(s(window._gcRP.role()))); } catch (e) { return false; } }",
  "function linkAllowed(){ if (isOffice()) return true; try { return !!(window._gcRP && typeof window._gcRP.role === 'function' && /office|admin|owner|project manager/i.test(s(window._gcRP.role()))); } catch (e) { return false; } }   /* patch CCMINE: + a PM (the server sends only their own) */")
r("LK.list = arr(j.review).filter(function(x){ return x && x.cc && x.kind !== 'pm'; }); LK.at = Date.now();",
  "LK.list = arr(j.review).filter(function(x){ return x && x.cc && x.kind !== 'pm'; }); LK.mine = j.mine === true; LK.at = Date.now();")
r("""'<div class="pv-sec" id="pv-link"><div class="pv-h"><h2>Link these photo projects</h2><span class="pv-ct">' + l.length + '</span></div>' +
    '<div class="pv-sub" style="margin:0 0 8px">Photo projects that look like a job here. Link one and its photos show on that job.</div>' +""",
  """'<div class="pv-sec" id="pv-link"><div class="pv-h"><h2>' + (LK.mine ? 'Your CompanyCam projects not in the CRM yet' : 'Link these photo projects') + '</h2><span class="pv-ct">' + l.length + '</span></div>' +
    '<div class="pv-sub" style="margin:0 0 8px">' + (LK.mine ? 'Add the customer’s phone or e-mail, or pick the job it belongs to.' : 'Photo projects that look like a job here. Link one and its photos show on that job.') + '</div>' +""")
r("""ccmPicker(x) +
    '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">' + ccmBtn('lkmake', x.cc, '', '＋ Create job', false) + '</div></div>';
}""", """(x.kind === 'contact' ? ccmContact(x) + '<div class="pv-sub" style="margin-top:10px">Already a job here?</div>' + ccmPicker(x) + '</div>' : ccmPicker(x) +
    '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">' + ccmBtn('lkmake', x.cc, '', '＋ Create job', false) + '</div></div>');
}
/* patch CCMINE: no customer phone / e-mail in CompanyCam → typed here, then it is a job (one is enough) */
function ccmContact(x){
  var I = 'flex:1 1 150px;min-width:0;min-height:40px;border:1px solid #CBD2DC;border-radius:10px;padding:0 10px;font:inherit;font-size:16px;background:#fff;box-sizing:border-box';
  return '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px"><input data-lkph type="tel" inputmode="tel" placeholder="Customer phone" aria-label="Customer phone" style="' + I + '"><input data-lkem type="email" placeholder="or e-mail" aria-label="Customer e-mail" style="' + I + '">' + ccmBtn('lkcontact', x.cc, '', 'Make the job', true) + '</div>';
}""")
r("""  if (a === 'lkmake') { LK.done[cc] = 1; LK.msg = 'It becomes a new job on the next sync (within 15 minutes).';""",
  """  if (a === 'lkcontact') {   /* patch CCMINE */
    var bx = b && b.parentElement, ph = bx && bx.querySelector('[data-lkph]'), em = bx && bx.querySelector('[data-lkem]'); ph = ph ? s(ph.value) : ''; em = em ? s(em.value) : '';
    if (!ph && !em) { toast('Type the customer’s phone or e-mail first.'); return; }
    if (b) b.disabled = true;
    return ccmPost({ cc: cc, act: 'contact', phone: ph, email: em, kind: 'contact' }).then(function(j){
      if (j && j.ok) { LK.done[cc] = 1; LK.msg = 'Saved. It is a job within 15 minutes.'; renderMain(); emit('cc'); return; }
      if (b) b.disabled = false; toast((j && j.error) || 'Could not save it. Try again.'); });
  }
  if (a === 'lkmake') { LK.done[cc] = 1; LK.msg = 'It becomes a new job on the next sync (within 15 minutes).';""")
r("case 'lkmake': case 'lkpick':", "case 'lkmake': case 'lkcontact': case 'lkpick':")
open(p, 'w', encoding='utf-8').write(t); print('CCMINE: patched')
