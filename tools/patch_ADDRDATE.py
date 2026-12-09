#!/usr/bin/env python3
"""Idempotent patch ADDRDATE (owner 12/9: "we do NOT move until the END OF JANUARY 2027"). Runs AFTER patch ADDR5792.

ADDR5792 (r156) put 5792 Ferguson Rd everywhere. Until the move GrayCo is at 4007 Broadway Rd, Bartlett, TN 38135. This
patch makes the CRM date-driven, with ONE helper and ONE Owner-only setting:
  1. the inline company-address helper (the same text as /gc-address.js, copied from that file): 4007 Broadway before the
     move day, 5792 Ferguson from it (Central time; default 2027-02-01); .cityLine(), .rewrite(text); only the server's
     checked answer is kept (a raw gc_kv value is never trusted).
  2. ⚙ Admin → 🏢 Company address: read from and saved through /.netlify/functions/company-address (the server checks the
     Owner and signs the setting); only the Owner sees the inputs and the Save button; others see it read-only.
  3. the papers: the contract templates, the legal library (E-SIGN consent, portal / bid-site terms and privacy, the MSA,
     the riders, the Mississippi notice to owner) and the "Bartlett, TN" notice line use the helper; a paper saved or
     printed with another office address shows the address of the day (GC_BRAND brandHtml, the company letterhead);
     GC_BRAND.zip follows the address; the welcome packet's Office line falls back to the address of the day.
  4. fallbacks (used only if the helper is missing) say 4007 Broadway; the Facebook group template says "Bartlett".
Usage: python3 tools/patch_ADDRDATE.py [index.html]"""
import os, sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '/* patch ADDRDATE */'
if 'patch ADDRDATE (index.html)' in t:
    print('ADDRDATE: already patched'); sys.exit(0)
assert '/* patch ADDR5792 */' in t, 'ADDRDATE runs after ADDR5792'

OLD = '5792 Ferguson Rd, Bartlett, TN 38134'
NOW = '4007 Broadway Rd, Bartlett, TN 38135'
JS_ADDR = '(window._gcCompanyAddress?window._gcCompanyAddress():"' + NOW + '")'
JS_CITY = '(window._gcCompanyAddress&&window._gcCompanyAddress.cityLine?window._gcCompanyAddress.cityLine():"Bartlett, TN 38135")'


def once(old, new):
    global t
    c = t.count(old)
    assert c == 1, ('ADDRDATE anchor', c, old[:100])
    t = t.replace(old, new)


def within(start, end, old, new, n=1):
    """replace old (exactly n times) inside the piece that starts at the one `start` anchor and ends at the next `end`"""
    global t
    assert t.count(start) == 1, ('ADDRDATE start anchor', t.count(start), start[:100])
    a = t.index(start)
    b = t.index(end, a + len(start)) + len(end)
    seg = t[a:b]
    assert seg.count(old) == n, ('ADDRDATE anchor in piece', seg.count(old), n, start[:60], old[:60])
    t = t[:a] + seg.replace(old, new) + t[b:]


# ── 1. the inline helper = /gc-address.js ───────────────────────────────────────────────────────────────────────────
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '..', 'gc-address.js'), encoding='utf-8').read()
assert "switchOn: '2027-02-01' };   /* patch ADDRDATE */" in src and src.endswith('})();\n'), 'gc-address.js is the ADDRDATE version'
HEAD = '<script id="gc-addr2-early">/* patch ADDRFERG */window.__GC_ADDR_NO_FETCH__ = true;\n'
assert t.count(HEAD) == 1, ('ADDRDATE helper anchor', t.count(HEAD))
a = t.index(HEAD) + len(HEAD)
b = t.index('\n})();\n</script>', a) + len('\n})();\n')
old_helper = t[a:b]
assert old_helper.startswith('/* gc-address.js') and "var DEF = { current: '" + OLD + "', next: '" + OLD + "', switchOn: '' };" in old_helper, 'the ADDR5792 helper'
t = t[:a] + src.replace('/* gc-address.js — ', '/* gc-address.js (patch ADDRDATE (index.html): the same text as /gc-address.js) — ', 1) + t[b:]

# ── 2. ⚙ Admin → 🏢 Company address: the server (Owner-only, signed) ─────────────────────────────────────────────────
once("""function pull(){
  return kvRead(AKEY).then(function(v){
    if (v && typeof v === 'object') { var before = JSON.stringify(A.config()); A.set(v); if (JSON.stringify(A.config()) !== before) addrChanged(); }
    return A.config();
  });
}""", """/* patch ADDRDATE: the setting comes from the server, which only counts the Owner's signed save (a raw gc_kv value can be
   written by any signed-in browser, so it is never read here); ACAN = the server's answer to "may this person change it" */
var ACAN = null, AFN = '/.netlify/functions/company-address';
function fnHdr(){ var h = { 'Content-Type': 'application/json' }; try { var tk = W.__GC_AUTH__ && W.__GC_AUTH__.token && W.__GC_AUTH__.token(); if (tk) h.Authorization = 'Bearer ' + tk; } catch (e) {} return h; }
function getJ(u, o){ if (!W.fetch) return Promise.resolve(null); return within(W.fetch(u, o).then(function(r){ return r && r.ok ? r.json() : null; }, function(){ return null; }).then(null, function(){ return null; }), null, 15000); }
function pull(){
  return getJ(AFN, { headers: fnHdr(), cache: 'no-store' }).then(function(j){
    if (j && j.ok && j.config) { ACAN = !!j.canEdit; return j; }
    return getJ('/.netlify/functions/mkt-public?company=1', { cache: 'no-store' });
  }).then(function(j){
    if (j && j.ok && j.config) { var before = JSON.stringify(A.config()); A.set(j.config); if (JSON.stringify(A.config()) !== before) addrChanged(); }
    return A.config();
  });
}
/* the Owner (not the office, not an Executive admin tier); the server decides once it answered */
function isOwnerNow(){
  if (ACAN != null) return ACAN;
  var u = meUser(); if (!u) return false;
  var own = typeof W._gcIsOwnerUser === 'function' ? W._gcIsOwnerUser(u) : isAdminUser(u);
  return !!own && !isOfficeUser(u) && low(u.adminTier) !== 'executive' && low(u.tier) !== 'executive';
}""")

a = t.index('function renderAddr(box){')
b = t.index('function addSection(){', a)
assert t.count('function renderAddr(box){') == 1
t = t[:a] + r"""function renderAddr(box){
  var c = A.config(), own = isOwnerNow(), inp = 'width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box';
  box.innerHTML = '<div style="font:14px/1.5 Arial,sans-serif;color:#14202E;max-width:620px" data-gca-owner="' + (own ? '1' : '0') + '">' +
    '<p style="margin:0 0 10px">The ONE company address on e-mails, PDFs, invoices, estimates, the portal, the bid site, website forms, flyers, marketing and the CRM. Before the move day everything shows the current address; from that day on (Central time) the new one — by itself.</p>' +
    '<label style="display:block;font-weight:700;margin:8px 0 2px">Current address</label><input id="gca-cur" type="text" style="' + inp + '" value="' + esc(c.current) + '"' + (own ? '' : ' disabled') + '>' +
    '<label style="display:block;font-weight:700;margin:10px 0 2px">New address</label><input id="gca-next" type="text" style="' + inp + '" value="' + esc(c.next) + '"' + (own ? '' : ' disabled') + '>' +
    '<label style="display:block;font-weight:700;margin:10px 0 2px">Move day</label><input id="gca-day" type="date" style="padding:8px;border:1px solid #cbd5e1;border-radius:8px" value="' + esc(c.switchOn) + '"' + (own ? '' : ' disabled') + '>' +
    '<div id="gca-now" style="margin:12px 0;padding:10px;border-radius:8px;background:#F5F1E8">' + esc(summary()) + '<br><small>Showing today: <b>' + esc(A()) + '</b></small></div>' +
    (own ? '<button id="gca-save" type="button" style="background:#0f766e;color:#fff;border:0;border-radius:8px;padding:10px 16px;font-weight:700;cursor:pointer">Save</button> <span id="gca-msg" style="margin-left:8px"></span>' : '<small id="gca-ro">Only the Owner can change the address or the move day.</small>') +
    '<p style="margin:12px 0 0;color:#55626F;font-size:12px">The print pack (crm.grayco-cs.com/print/) has a copy with each address; its page switches by itself. On the move day run <code>python3 tools/addr_switch.py</code> once so the direct PDF links show the new address too.</p></div>';
  var b = box.querySelector('#gca-save'); if (!b) return;
  b.onclick = function(){
    var m = box.querySelector('#gca-msg'), v = { current: s(box.querySelector('#gca-cur').value), next: s(box.querySelector('#gca-next').value), switchOn: s(box.querySelector('#gca-day').value) };
    if (!v.current) { m.textContent = 'The current address is needed.'; return; }
    if (v.switchOn && !/^\d{4}-\d{2}-\d{2}$/.test(v.switchOn)) { m.textContent = 'Pick a date.'; return; }
    b.disabled = true; m.textContent = 'Saving…';
    var done = function(j, err){
      b.disabled = false;
      if (j && j.ok && j.config) { A.set(j.config); addrChanged(); m.textContent = '✓ Saved for everyone'; var n = box.querySelector('#gca-now'); if (n) n.innerHTML = esc(summary()) + '<br><small>Showing today: <b>' + esc(A()) + '</b></small>'; }
      else m.textContent = (j && j.error) || err || 'Not saved — try again.';
    };
    if (!W.fetch) return done(null, 'Not saved — no connection.');
    within(W.fetch(AFN, { method: 'POST', headers: fnHdr(), body: JSON.stringify(v) }).then(function(r){ return r.json().then(null, function(){ return { ok: false, error: 'Not saved (' + r.status + ').' }; }); }, function(){ return null; }), null, 20000)
      .then(function(j){ done(j, 'Not saved — the server did not answer.'); });
  };
}
""" + t[b:]
once("W._gcAdmAddSection({ id: 'address', after: 'security', ic: '🏢', t: 'Company address', d: 'Current address, the new one and the day it switches everywhere', render: renderAddr, count: summary });",
     "W._gcAdmAddSection({ id: 'address', after: 'security', ic: '🏢', t: 'Company address', d: 'Current address, the new one and the move day (Owner)', render: renderAddr, count: summary });   " + MARK)

once("W._gcADDR2 = { state: function(){ return { config: A.config(), now: A(), street: A.street(), admin: isAdmin(), me: myEmail(), mine: mine().length }; }, pull: pull,",
     "W._gcADDR2 = { state: function(){ return { config: A.config(), now: A(), street: A.street(), admin: isAdmin(), owner: isOwnerNow(), me: myEmail(), mine: mine().length }; }, pull: pull, render: renderAddr, isOwner: isOwnerNow,")

# ── 3. the papers ───────────────────────────────────────────────────────────────────────────────────────────────────
# 3a. the contract templates (template literals): the right-to-cancel line and the "Bartlett, TN" notice line
LINE = 'deliver, mail or e-mail it to GrayCo Construction Services, LLC, ' + OLD + ', office@'
LINE_NEW = 'deliver, mail or e-mail it to GrayCo Construction Services, LLC, ${' + JS_ADDR + '}, office@'
NOTICE = 'at the mailing address shown at the top of this Agreement (Bartlett, TN 38134)'
NOTICE_NEW = 'at the mailing address shown at the top of this Agreement (${' + JS_CITY + '})'
within('before final payment is due."],contract:`CONSTRUCTION AGREEMENT', '`', LINE, LINE_NEW)
within('before final payment is due."],contract:`CONSTRUCTION AGREEMENT', '`', NOTICE, NOTICE_NEW)
within('above the proposed estimate."],contract:`CONSTRUCTION AGREEMENT', '`', NOTICE, NOTICE_NEW)
within('carriers."],contract:`INSURANCE RESTORATION AGREEMENT & DIRECT', '`', LINE, LINE_NEW)
within('carriers."],contract:`INSURANCE ROOF AGREEMENT (CONTINGENCY)', '`', LINE, LINE_NEW)
within('carriers."],contract:`WATER DAMAGE RESTORATION AGREEMENT & DI', '`', LINE, LINE_NEW)
within('line item."],contract:`FIRE DAMAGE RESTORATION AGREEMENT & DIR', '`', LINE, LINE_NEW)
# the same notice line in the proposal builder (a quoted string)
within("    L.push('15. NOTICE, CLAIMS & PROJECT RECORDS:", '\n', NOTICE, "at the mailing address shown at the top of this Agreement (' + " + JS_CITY + " + ')")
# 3b. the legal library (one line per document; the text is in double quotes)
for doc, n in [('lien_notice_ms', 1), ('esign_consent', 1), ('portal_tou', 2), ('subportal_tou', 2), ('subportal_privacy', 2), ('msa', 1), ('rider_tn', 1), ('rider_ms', 1), ('rider_ar', 1)]:
    within('\nT("' + doc + '", ', '\n', OLD, '" + ' + JS_ADDR + ' + "', n)
# 3c. a paper saved / printed with another office address → the address of the day
once("""    .replace(/\\b5796(\\s+)Ferguson\\b/g, '5792$1Ferguson');   /* patch ADDR5792 */ /* the owner 12/9: the address is 5792, never 5796 */
  return out;""", """    .replace(/\\b5796(\\s+)Ferguson\\b/g, '5792$1Ferguson');   /* patch ADDR5792 */ /* the owner 12/9: the address is 5792, never 5796 */
  try { if (W._gcCompanyAddress && W._gcCompanyAddress.rewrite) out = W._gcCompanyAddress.rewrite(out); } catch (e) {}   /* patch ADDRDATE: 4007 Broadway until the move day, then 5792 Ferguson */
  return out;""")
once("/* patch ADDR5792: every company falls back to the office address */ if (!a) {",
     "/* patch ADDR5792: every company falls back to the office address */ try { if (a && W._gcCompanyAddress && W._gcCompanyAddress.rewrite) a = W._gcCompanyAddress.rewrite(a); } catch (e) {}   /* patch ADDRDATE */ if (!a) {")
once("get street(){ return W._gcCompanyStreet(); }, city: 'Bartlett', state: 'TN', zip: '38134', get address(){ return W._gcCompanyAddress(); },",
     "get street(){ return W._gcCompanyStreet(); }, city: 'Bartlett', state: 'TN', get zip(){ var m = /(\\d{5})\\s*$/.exec(W._gcCompanyAddress()); return m ? m[1] : ''; }, get address(){ return W._gcCompanyAddress(); },   /* patch ADDRDATE: zip follows the move */")
once('"GrayCo Construction Services, LLC\\n" + window._gcCompanyStreet() + "\\nBartlett, TN 38134\\n\\n" +',
     '"GrayCo Construction Services, LLC\\n" + window._gcCompanyStreet() + "\\n" + (window._gcCompanyAddress.cityLine ? window._gcCompanyAddress.cityLine() : "Bartlett, TN 38135") + "\\n\\n" +   /* patch ADDRDATE */')
once('${g.companyAddress||(window._gcCompanyAddress?window._gcCompanyAddress():"' + OLD + '")}',
     '${g.companyAddress||(window._gcCompanyAddress?window._gcCompanyAddress():"' + NOW + '")}')

# ── 4. fallbacks and wording ────────────────────────────────────────────────────────────────────────────────────────
once("function addrCfg(){ try { return W._gcCompanyAddress.config(); } catch (e) { return { current: '" + OLD + "', next: '" + OLD + "', switchOn: '' }; } }",
     "function addrCfg(){ try { return W._gcCompanyAddress.config(); } catch (e) { return { current: '" + NOW + "', next: '" + OLD + "', switchOn: '2027-02-01' }; } }   " + MARK)
once("var OFFICE_FALLBACK = { lat: 35.2010, lng: -89.8703, a: '" + OLD + "' };",
     "var OFFICE_FALLBACK = { lat: 35.2046, lng: -89.8668, a: '" + NOW + "' };   /* patch ADDRDATE: only until the office address of the day is looked up */")
once("function addr(){ try { return W._gcCompanyAddress ? W._gcCompanyAddress() : '" + OLD + "'; } catch (e) { return '" + OLD + "'; } }",
     "function addr(){ try { return W._gcCompanyAddress ? W._gcCompanyAddress() : '" + NOW + "'; } catch (e) { return '" + NOW + "'; } }   " + MARK)
once("GrayCo Construction here (we are on Ferguson Rd in Bartlett).", "GrayCo Construction here (we are right here in Bartlett).")
once("name / address / phone checked — the 4014 Broadway move'", "name / address / phone checked — the office move (⚙ Admin → 🏢 Company address)'")

assert OLD not in t.replace("next: '" + OLD + "'", ''), ('ADDRDATE: 5792 left in index.html', t.replace("next: '" + OLD + "'", '').count(OLD))
open(p, 'w', encoding='utf-8').write(t)
print('ADDRDATE: patched')
