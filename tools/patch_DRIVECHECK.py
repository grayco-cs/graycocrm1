#!/usr/bin/env python3
"""patch DRIVECHECK (owner 12/15: subs got Google's "You need access / Request access" on a plans link — "if they can get on the portal
they have access, this is turning into a big issue"). A Google Drive / Docs link on the 📢 Put on bid portal sheet is checked when the
sheet draws: the server opens it without signing in (bid-hub op 'linkcheck', staff only, Google hosts only). Restricted → the row says
"⚠ Restricted in Google Drive — subs will get Request access. In Drive: Share → General access → Anyone with the link → Viewer."
Open → "✓ opens for anyone with the link". Nothing is changed in Drive; nothing is sent. Idempotent."""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def edit(rel, pairs):
    p = os.path.join(ROOT, rel); src = open(p, encoding='utf-8').read(); out = src
    for a, b, mark in pairs:
        if mark in out: continue
        assert out.count(a) == 1, 'DRIVECHECK anchor %r in %s: %d' % (a[:60], rel, out.count(a))
        out = out.replace(a, b, 1)
    if out != src: open(p, 'w', encoding='utf-8').write(out); return 1
    return 0
n = 0
n += edit('netlify/functions/bid-hub.js', [
  ("    if (b.op === 'invite') r = who.canInviteSubs ? await invite(who, b) : { code: 403, error: SAY_INV };\n",
   "    if (b.op === 'linkcheck') r = await linkCheck(b);   /* patch DRIVECHECK */\n    else if (b.op === 'invite') r = who.canInviteSubs ? await invite(who, b) : { code: 403, error: SAY_INV };\n", "b.op === 'linkcheck'"),
  ("function cleanLinks(v){",
   "/* patch DRIVECHECK: does this Google Drive / Docs link open for anyone (no sign-in)? → { ok, open: true | false | null, why } */\n"
   "async function linkCheck(b){\n"
   "  let u = null; try { u = new URL(s(b && b.url)); } catch (e) { return { ok: false, open: null, why: 'not a link' }; }\n"
   "  if (u.protocol !== 'https:' || !/^(drive|docs)\\.google\\.com$/i.test(u.hostname)) return { ok: true, open: null, why: 'not a Google Drive link' };\n"
   "  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 7000);\n"
   "  try { const r = await fetch(u.toString(), { redirect: 'manual', signal: ac.signal, headers: { 'User-Agent': 'Mozilla/5.0 (GrayCo link check)' } });\n"
   "    const loc = s(r.headers.get('location'));\n"
   "    if (r.status >= 300 && r.status < 400) return { ok: true, open: !/accounts\\.google\\.com|ServiceLogin/i.test(loc), why: /accounts\\.google\\.com|ServiceLogin/i.test(loc) ? 'sign-in required' : 'redirect' };\n"
   "    if (r.status === 401 || r.status === 403) return { ok: true, open: false, why: 'restricted' };\n"
   "    if (r.status === 404) return { ok: true, open: false, why: 'not found' };\n"
   "    let txt = ''; try { txt = (await r.text()).slice(0, 200000); } catch (e) {}\n"
   "    if (/ServiceLogin|You need access|Request access|accounts\\.google\\.com\\/v3\\/signin/i.test(txt)) return { ok: true, open: false, why: 'restricted' };\n"
   "    return { ok: true, open: r.status === 200, why: 'status ' + r.status };\n"
   "  } catch (e) { return { ok: true, open: null, why: 'could not check' }; } finally { clearTimeout(t); }\n"
   "}\n"
   "function cleanLinks(v){", 'async function linkCheck(b)'),
])
n += edit('index.html', [
  ("    return '<label><input type=\"checkbox\" data-bp-file=\"' + i + '\"' + (on ? ' checked' : '')",
   "    if (f.link && /^https:\\/\\/(drive|docs)\\.google\\.com\\//i.test(f.link)) { var dk = DCK[f.link]; if (!dk) { DCK[f.link] = { busy: 1 }; fn('bid-hub', { op: 'linkcheck', url: f.link }).then(function(r){ DCK[f.link] = r || {}; dckPaint(); }, function(){ DCK[f.link] = { open: null }; }); } Promise.resolve().then(dckPaint); }   /* patch DRIVECHECK */\n"
   "    return '<label><input type=\"checkbox\" data-bp-file=\"' + i + '\"' + (on ? ' checked' : '')", 'patch DRIVECHECK */\n    return'),
  ("function filesBox(){\n",
   "/* patch DRIVECHECK: a Google Drive link that is Restricted gets \"Request access\" for subs — say so on its row */\n"
   "var DCK = {};\n"
   "function dckPaint(){ var m = D.getElementById('gcbp-modal'); if (!m) return; m.querySelectorAll('[data-bp-file]').forEach(function(x){ var f = UI.files[+x.getAttribute('data-bp-file')]; if (!f || !f.link || !DCK[f.link]) return; var r = DCK[f.link], lab = x.closest('label'); if (!lab) return;\n"
   "  var el = lab.querySelector('[data-bp-dck]'); if (!el) { el = D.createElement('div'); el.setAttribute('data-bp-dck', '1'); el.style.cssText = 'font-size:12px;margin:2px 0 0 24px;'; lab.appendChild(el); }\n"
   "  if (r.busy) { el.textContent = 'Checking the Drive link…'; el.style.color = '#6b7280'; }\n"
   "  else if (r.open === false) { el.textContent = '⚠ Restricted in Google Drive — subs will get \"Request access\". In Drive: Share → General access → Anyone with the link → Viewer.'; el.style.color = '#b45309'; el.style.fontWeight = '700'; el.setAttribute('data-bp-dck', 'restricted'); }\n"
   "  else if (r.open === true) { el.textContent = '✓ Opens for anyone with the link'; el.style.color = '#15803d'; el.style.fontWeight = ''; el.setAttribute('data-bp-dck', 'open'); }\n"
   "  else el.textContent = ''; }); }\n"
   "function filesBox(){\n", 'function dckPaint()'),
])
p2 = os.path.join(ROOT, 'netlify/functions/bid-hub.js'); t2 = open(p2, encoding='utf-8').read()
if 'exports._test.linkCheck' not in t2: open(p2, 'a', encoding='utf-8').write('exports._test.linkCheck = linkCheck;   /* patch DRIVECHECK (tests) */\n'); n += 1
print('patched %d file(s)' % n if n else 'already patched')
