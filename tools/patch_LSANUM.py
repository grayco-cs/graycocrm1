#!/usr/bin/env python3
"""Idempotent patch LSANUM (owner 12/23: "These lsa links our old can't get into them. We cannot do anything with lsa leads if we don't
get phone numbers from them. When I send him a lead it has to have a phone number"). Server: _lib/pmlsa.js need / tellPm, smsalert.js
teamAssignText, sendpm.js, pmtextonly.js. Here, index.html (and the word-for-word copies in tools/):
  1. tools/pmlsa_ui.js again (+ the "phone number" box: _gcPmlsa.need / ask / give);
  2. Leads → Assign, 📤 Send to PM and 📞 Google calls ask for the number of a Google lead that has none, then go on;
  3. the lead page's Google link: an old lead's e-mail link is not used any more (Google's own list of leads instead), and it says where
     Google keeps the list now.
Usage: python3 tools/patch_LSANUM.py [index.html]"""
import os, sys
H = os.path.dirname(os.path.abspath(__file__)); path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'index.html')
src = open(path, encoding='utf-8').read(); did = []
ui = open(os.path.join(H, 'pmlsa_ui.js'), encoding='utf-8').read().rstrip('\n'); T = '<script id="gc-patch-pmlsa">\n'; a = src.index(T); b = src.index('</script>', a) + 9; new = T + ui + '\n</script>'
if src[a:b] != new: src = src[:a] + new + src[b:]; did.append('ui')
def once(t, old, nw, what):
    if nw in t: return t
    assert t.count(old) == 1, ('LSANUM anchor', what, t.count(old)); did.append(what); return t.replace(old, nw)
def both(fn, old, nw, what):
    global src
    if fn:
        p = os.path.join(H, fn); t = open(p, encoding='utf-8').read(); t2 = once(t, old, nw, fn)
        if t2 != t: open(p, 'w', encoding='utf-8').write(t2)
    src = once(src, old, nw, what)
both('', "function assign(id, name){\n  var at = nowIso();\n  return patchLead(id, function(l){ var commercial",
 "function assign(id, name){\n  try { var PG = W._gcPmlsa, l0 = PG && PG.need && leads().filter(function(x){ return x && x.id === id; })[0];   /* patch LSANUM: a Google lead needs the caller's number first */\n    if (l0 && PG.need(l0, name)) return PG.ask(l0, name).then(function(ph){ if (!ph) return false; return PG.give(l0, ph).then(function(){ return patchLead(id, function(l){ PG.put(l, ph); }); }).then(function(ok){ return ok ? assign(id, name) : false; }); }); } catch (e) {}\n  var at = nowIso();\n  return patchLead(id, function(l){ var commercial", 'assign')
both('', "  var _asEst = !!(window._gcBidRole && window._gcBidRole.isBid(l));   /* patch BIDROLE: on a bid the pick is the estimator */\n",
 "  var PG = window._gcPmlsa; if (PG && PG.need && PG.need(l, pm)) return PG.ask(l, pm).then(function(ph){ if (!ph) throw new Error('Add the phone number first.'); return PG.give(l, ph).then(function(){ return patchLead(l.id, function(x){ PG.put(x, ph); }); }).then(function(){ return assign(id, pm); }); });   /* patch LSANUM */\n  var _asEst = !!(window._gcBidRole && window._gcBidRole.isBid(l));   /* patch BIDROLE: on a bid the pick is the estimator */\n", 'inbox assign')
# (patch_SENDPM_block.html is the first version of that block; APPRPM and APPRPM2 changed the page after it, so only the page is changed)
both('', "deep: !!(opt && opt.deep) }).then(function(j){\n    if (!j || !j.ok) return",
 "deep: !!(opt && opt.deep), phone: s(opt && opt.phone) }).then(function(j){\n    if (j && j.needPhone && W._gcPmlsa && W._gcPmlsa.ask) return W._gcPmlsa.ask(l, email).then(function(ph){ return ph ? send(id, email, note, Object.assign({}, opt, { phone: ph })) : note0({ id: id, error: s(j.error) }); });   /* patch LSANUM */\n    if (!j || !j.ok) return", 'send')
both('', "    return save(l.id, function(x){\n      x[field] = j.to; x[field + 'Email'] = j.toEmail;", "    return save(l.id, function(x){\n      if (opt && opt.phone && W._gcPmlsa) W._gcPmlsa.put(x, opt.phone);   /* patch LSANUM */\n      x[field] = j.to; x[field + 'Email'] = j.toEmail;", 'send saves')
both('', "function assign(id, email, btn){", "function assign(id, email, btn, phone){", 'calls fn')
both('', "{ leadId: id, pmEmail: email }).then(function(j){\n    if (btn) { btn.disabled = false; btn.textContent = '➡ Send to PM (GOOD)'; }\n",
 "{ leadId: id, pmEmail: email, phone: s(phone) }).then(function(j){\n    if (btn) { btn.disabled = false; btn.textContent = '➡ Send to PM (GOOD)'; }\n    if (j && j.needPhone && W._gcPmlsa && W._gcPmlsa.ask) return W._gcPmlsa.ask(byInbox(id) || {}, email).then(function(ph){ if (ph) return assign(id, email, btn, ph); rowMsg(id, s(j.error)); return j; });   /* patch LSANUM */\n", 'calls')
L = "function lsaLinkOf(l){ var ex = (l && l.leadExtra) || {}; var u = s(l && l.lsaLink) || s(ex.lsaLink); return "
src = once(src, L, L[:-7] + "var t = Date.parse(s(ex.lsaCallAt) || s(l && (l.receivedAt || l.createdAt))); if (/c\\.gle\\//.test(u) && isFinite(t) && Date.now() - t > 3 * 864e5) u = '';   /* patch LSANUM: Google's e-mail links stop opening */ return ", 'old link')
src = once(src, "'Google opens your list of leads: find this one by the time.'", "'Google opens your list of leads: find this one by the time. If it opens Google Ads instead, the list is under Goals → Conversions → Leads.'", 'where')
if did: open(path, 'w', encoding='utf-8').write(src); print('LSANUM: patched', ', '.join(did))
else: print('LSANUM: already patched')
