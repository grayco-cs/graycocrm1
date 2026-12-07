#!/usr/bin/env python3
"""patch LSAMM (owner 12/7) — ⭐ "Rate it in Google LSA": the PM + the office for 24 hours, then the Marketing Manager
(server: netlify/functions/_lib/lsarate.js). Idempotent: each part has its own /* patch LSAMM-x */ marker; every anchor
must occur exactly once; a re-run prints "already patched".
  A. ⚙ Admin → 📱 Text alerts: a "Marketing Manager" box — "Marketing Manager gets LSA rating turns" (default on) and
     "Show the caller's full number to the Marketing Manager" (default off: last 4 digits). Saved with the alerts settings (mm).
  B. 📞 Google calls list: "⭐ Rated in Google ✓" on every open row (→ texts.js ?lsamark verdict rated), "⭐ Rated (by …)" once
     done; the Marketing Manager sees no 👎 Bad (he may assign an unassigned lead and mark it rated — never bad / junk).
  C. ⚙ "LSA lead default when not assigned": Admin (Owner 2, the default) · Office (the office role) · a PM — the same setting.
Usage: python3 tools/patch_LSAMM.py [index.html]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(HERE), 'index.html')
src = open(path, encoding='utf-8').read()

PARTS = []
# ── A. the Text alerts card: the Marketing Manager box ──
A1 = "      + '<div style=\"margin-top:10px\"><button type=\"button\" data-g=\"save\""
A1n = ("      + (function(){ var mm = (o.settings && o.settings.mm) || {}, mc = o.mm || {}; /* patch LSAMM-A */\n"
       "          return '<div class=\"gcsa-mm\" style=\"margin-top:10px;border:1px solid #e2e8f0;border-radius:10px;padding:10px;line-height:1.5\"><b>⭐ Marketing Manager — Google LSA rating</b>'\n"
       "            + '<div style=\"font-size:12px;color:#475569\">The PM and the office rate each Google LSA lead in the Google LSA app first. Not rated in 24 hours → the Marketing Manager gets one message (open hours only; a weekend waits for Monday): call time, service, city, the caller\\'s number, the code, the PM\\'s verdict and comment — never the customer\\'s name, e-mail or address. He answers RATED &lt;code&gt;, or assigns an unassigned lead; he cannot mark a lead bad. No Marketing Manager → the admins get that turn.'\n"
       "            + (mc.count ? ' Marketing Manager on file: ' + (mc.cell ? 'texted to the cell on his CRM record.' : 'no cell on his CRM record — sent by e-mail.') : ' No active Marketing Manager right now.') + '</div>'\n"
       "            + '<label style=\"display:block;margin-top:6px\"><input type=\"checkbox\" data-mm=\"turns\"' + (mm.turns !== false ? ' checked' : '') + '> Marketing Manager gets LSA rating turns</label>'\n"
       "            + '<label style=\"display:block\"><input type=\"checkbox\" data-mm=\"fullPhone\"' + (mm.fullPhone === true ? ' checked' : '') + '> Show him the caller\\'s full number (off: the last 4 digits only)</label>'\n"
       "            + '<button type=\"button\" data-g=\"mmsave\" style=\"margin-top:6px;border:1px solid #16a34a;border-radius:8px;padding:6px 12px;background:#fff;color:#166534;font-weight:800;cursor:pointer\">Save these two</button></div>'; })()\n"
       + A1)
A2 = "      if (!(ev.target && ev.target.getAttribute && ev.target.getAttribute('data-g') === 'save')) return;"
A2n = ("      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-g') === 'mmsave') {   /* patch LSAMM-A2: only the two Marketing Manager switches (no people rows) */\n"
       "        var mb = ev.target, mmv = { turns: !!(box.querySelector('[data-mm=\"turns\"]') || {}).checked, fullPhone: !!(box.querySelector('[data-mm=\"fullPhone\"]') || {}).checked };\n"
       "        mb.disabled = true; j(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings: { people: {}, mm: mmv } }) }).then(function(r){ mb.disabled = false;\n"
       "          if (r && r.ok) { if (DATA) DATA.settings = r.settings; toast('✅ Marketing Manager settings saved.'); } else toast('Not saved: ' + s(r && r.error), true); });\n"
       "        return;\n      }\n" + A2)
PARTS.append(('patch LSAMM-A', [(A1, A1n), (A2, A2n)]))

# ── B. the 📞 Google calls list ──
B1 = "function listHtml(){\n  if (!S.at) return '<div style=\"color:#64748b;padding:8px 0\">Loading the Google calls…</div>';"
B1n = ("/* patch LSAMM-B: ⭐ rated in Google LSA (the PM / the office first; after 24 h the Marketing Manager) */\n"
       "function mmOnly(){ return mktRole() && !S.admin && !officeOnly(); }\n"
       "function rateHtml(x){ if (x.dismissed || x.merged) return '';\n"
       "  if (s(x.rated)) return '<span style=\"display:inline-flex;align-items:center;font-size:12.5px;color:#166534;font-weight:700\">⭐ Rated in Google' + (x.ratedBy ? ' (' + esc(x.ratedBy) + ')' : '') + '</span>';\n"
       "  return '<button type=\"button\" data-lc-rated=\"' + esc(x.id) + '\" title=\"Rate it in the Google LSA app first, then tap this\" style=\"min-height:40px;border-radius:9px;padding:0 12px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;border:1px solid #a16207;background:#fefce8;color:#713f12\">⭐ Rated in Google ✓</button>'; }\n"
       + B1)
B2 = "    + (open ? '<button type=\"button\" data-lc-bad="
B2n = "    + (open && !mmOnly() ? '<button type=\"button\" data-lc-bad="   # patch LSAMM-B2: no 👎 Bad for the Marketing Manager
B3 = "    + where + '</div><div data-lc-msg"
B3n = "    + rateHtml(x) /* patch LSAMM-B3 */ + where + '</div><div data-lc-msg"
B4 = "'#gc-lc-btn,[data-lc-x],[data-lc-month],[data-lc-go],[data-lc-bad],[data-lc-disp],[data-lc-in],[data-lc-open],[data-lc-back]'"
B4n = "'#gc-lc-btn,[data-lc-x],[data-lc-month],[data-lc-go],[data-lc-bad],[data-lc-disp],[data-lc-in],[data-lc-open],[data-lc-back],[data-lc-rated]'"
B5 = "  if (t.hasAttribute('data-lc-bad')) { bad(t.getAttribute('data-lc-bad'), t); return; }"
B5n = (B5 + "\n  if (t.hasAttribute('data-lc-rated')) { var rid = t.getAttribute('data-lc-rated'); t.disabled = true; api('POST', 'lsamark=1', { leadId: rid, verdict: 'rated' }).then(function(j){ t.disabled = false;   /* patch LSAMM-B5 */\n"
       "    if (j && j.ok) { var xr = byInbox(rid); if (xr) { xr.rated = new Date().toISOString(); xr.ratedBy = s(j.by); } toast((j.code || '') + (j.already ? ': already rated in Google (' + s(j.by) + ').' : ': ⭐ rated in Google — nobody else is reminded.')); paintList(); load(true); }\n"
       "    else rowMsg(rid, s(j && j.error) || 'Could not save — try again.'); }); return; }")
PARTS.append(('patch LSAMM-B', [(B1, B1n), (B2, B2n), (B3, B3n), (B4, B4n), (B5, B5n)]))

# ── C. the default when nobody assigns ──
C1 = "⚙ Default PM for Google LSA leads <select data-lc-def"
C1n = "⚙ LSA lead default when not assigned <select data-lc-def"
C2 = "    + '<option value=\"@owner2\"' + (S.defaultPmAuto ? ' selected' : '') + '>Owner 2' + (o2 ? ' (' + esc(o2.name) + ')' : '') + ' — default</option>'"
C2n = ("    + '<option value=\"@owner2\"' + (S.defaultPmAuto ? ' selected' : '') + '>Admin — Owner 2' + (o2 ? ' (' + esc(o2.name) + ')' : '') + ' — default</option>'\n"
       "    + '<option value=\"@office\"' + (S.defaultPm === '@office' ? ' selected' : '') + '>Office (the office role)</option>'   /* patch LSAMM-C */")
PARTS.append(('patch LSAMM-C', [(C1, C1n), (C2, C2n)]))

done = 0
for marker, reps in PARTS:
    if marker in src:
        continue
    for a, b in reps:
        n = src.count(a)
        assert n == 1, '%s: anchor found %d times: %r' % (marker, n, a[:90])
    for a, b in reps:
        src = src.replace(a, b, 1)
    assert marker in src, marker
    done += 1
if not done:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched %d part(s)' % done)
