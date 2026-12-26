#!/usr/bin/env python3
"""patch GCLOAD (owner 12/25: "If there's any loading screen it should load with GrayCo logo (without construction services)", "It should be animated"):
every first screen that waits shows the GrayCo logo drawing itself: the CRM (computer and phone app), the customer / sub portal, the bid site,
PlanBuilder and the 3D editor. The logo is made by tools/logo_loading.mjs (dark for light screens, white for dark ones).
python3 tools/patch_GCLOAD.py            a second run says "already patched" for every file"""
import json, os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(p): return open(os.path.join(R, p), encoding='utf-8', newline='').read()
def wr(p, s): open(os.path.join(R, p), 'w', encoding='utf-8', newline='').write(s)
DARK, WHITE = rd('tools/logo_loading_dark.html').strip(), rd('tools/logo_loading_white.html').strip()
js = lambda s: json.dumps(s, ensure_ascii=False).replace('</', '<\\/')
def edit(path, pairs, mark='GCLOAD'):
    s = rd(path)
    if mark in s: print('GCLOAD: already patched', path); return
    for a, b in pairs:
        if s.count(a) != 1: raise SystemExit('GCLOAD: %s: expected once, found %d: %s' % (path, s.count(a), a[:90]))
        s = s.replace(a, b)
    wr(path, s); print('GCLOAD: patched', path)

# ---- the CRM: the phone app's splash and the "Loading the CRM…" cover
SPLASH = [
    ("""    '#gc-fb-splash img{width:96px;height:96px;border-radius:22px;object-fit:contain;background:#fff;box-shadow:0 6px 24px rgba(15,36,64,.14)}' +
    '#gc-fb-splash i{display:block;width:22px;height:22px;border:3px solid #dbe3ee;border-top-color:#2563eb;border-radius:50%;animation:gcFbSpin .8s linear infinite;margin-top:6px}' +
    '@keyframes gcFbSpin{to{transform:rotate(360deg)}}';""",
     """    '#gc-fb-splash .gclogo{width:min(280px,68vw)}';   /* patch GCLOAD: the logo that draws itself */"""),
    ("""  sp.innerHTML = '<img src="grayco-logo.jpg" alt="GrayCo" onerror="this.style.display=\\'none\\'"><div>GrayCo</div><i></i>';""",
     """  sp.innerHTML = W.__GCLOAD || '<div>GrayCo</div>';"""),
]
edit('tools/fieldboot_early.js', SPLASH)
page = rd('index.html'); at = page.find("var css = D.createElement('style'); css.id = 'gc-fb-css';"); tag = page[page.rfind('<script', 0, at):]; tag = tag[:tag.index('>') + 1]
edit('index.html', SPLASH + [
    (tag, '<script id="gc-patch-gcload">/* patch GCLOAD: the GrayCo loading logo (tools/logo_loading.mjs) */window.__GCLOAD=' + js(DARK) + ';</script>\n' + tag),
    ("""'background:rgba(10,22,40,.55);display:flex;align-items:flex-start;justify-content:center;cursor:progress;font-family:Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;';""",
     """'background:#fff;display:flex;align-items:center;justify-content:center;cursor:progress;font-family:Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;';   /* patch GCLOAD */"""),
    ("""c.innerHTML = '<style>@keyframes gcBootSpin{to{transform:rotate(360deg)}}</style>' +
  '<div style="margin-top:24px;max-width:420px;background:#fff;color:#0f2440;border-radius:12px;padding:14px 18px;box-shadow:0 12px 40px rgba(0,0,0,.35);display:flex;gap:12px;align-items:center">' +
  '<div style="flex:none;width:26px;height:26px;border:4px solid #cbd5e1;border-top-color:#2563eb;border-radius:50%;animation:gcBootSpin .8s linear infinite;will-change:transform"></div>' +
  '<div><div style="font-weight:800;font-size:16px">Loading the CRM…</div><div style="font-size:13px;color:#475569;margin-top:2px">The first open after an update takes longer. Please wait — it will be ready in a moment.</div></div></div>';""",
     """c.innerHTML = '<div style="width:min(340px,70vw);text-align:center;color:#23272e">' + (W.__GCLOAD || '') +
  '<div style="font-weight:700;font-size:16px;margin-top:26px">Loading the CRM…</div><div style="font-size:13px;color:#5b6169;margin-top:6px">The first open after an update takes a little longer.</div></div>';"""),
])

# ---- the portal: every "wait" of a whole page
p = rd('portal.html')
if 'GCLOAD' in p: print('GCLOAD: already patched portal.html')
else:
    sk = '<div class="skel"></div>'; one = '<div class="skel gcload">' + DARK + '</div>'
    first = '    ' + sk * 3 + '\n'; assert p.count(first) == 1
    p = p.replace(first, '    ' + one + '   <!-- patch GCLOAD: the GrayCo loading logo -->\n<script>window.GCLOAD=' + js(one) + ';</script>\n')
    n = 0
    for k in (3, 2, 1):
        a = ".innerHTML = '" + sk * k + "'"; n += p.count(a); p = p.replace(a, '.innerHTML = window.GCLOAD')
    assert n == 7, n
    a = '.skel{height:84px;'; assert p.count(a) == 1
    p = p.replace(a, '.skel.gcload{height:auto;border-radius:0;background:none;animation:none;width:min(260px,62vw);margin:16vh auto}\n' + a)
    p = p.replace(a, '.skel:not(.gcload){height:84px;')
    # the page was white on a slow phone until these six files had come (about 320 KB): they now load after the logo, same order, still before the page's own code
    lines = p.split('\n'); head = next(i for i, l in enumerate(lines) if l == '</head>'); mv = []
    for f in ('gc-address', 'portal-i18n', 'trades-core', 'portal-signup', 'legal2', 'portal-claimhelp'):
        k = [i for i in range(head) if lines[i].startswith('<script src="/' + f + '.js"></script>')]; assert len(k) == 1, f; mv.append(k[0])
    mv.sort(); moved = [lines[i] for i in mv]; lines = [l for i, l in enumerate(lines) if i not in mv]; p = '\n'.join(lines)
    a = '</div>\n<script>\n(function(){\n\'use strict\';\nvar FN = \'/.netlify/functions/portal\';'; assert p.count(a) == 1
    p = p.replace(a, '</div>\n<!-- patch GCLOAD: after the logo, so a slow phone shows it at once -->\n' + '\n'.join(moved) + a[6:])
    wr('portal.html', p); print('GCLOAD: patched portal.html')
for f, k in (('portal-app.js', 2), ('portal-signup.js', 1)):
    s = rd(f); a = """.innerHTML = '<div class="skel"></div>'"""
    if 'GCLOAD' in s: print('GCLOAD: already patched', f); continue
    assert s.count(a) == k, (f, s.count(a))
    wr(f, s.replace(a, """.innerHTML = window.GCLOAD || '<div class="skel"></div>'""")); print('GCLOAD: patched', f)

# ---- the bid site: until the app itself draws
edit('subportal/index.html', [('    <div id="root"></div>\n', '    <div id="root"><div style="min-height:86vh;display:grid;place-items:center"><div style="width:min(300px,66vw)">' + DARK + '</div></div></div>   <!-- patch GCLOAD: the GrayCo loading logo, until the app draws -->\n')])

# ---- PlanBuilder: before the sign-in check is through, and the phone's "Opening the 3D…"
edit('planbuilder/index.html', [('<body class="locked">\n', '<body class="locked">\n  <div id="pb-boot" role="status" aria-label="Opening PlanBuilder"><div>' + WHITE + '</div></div>   <!-- patch GCLOAD: the GrayCo loading logo -->\n')])
edit('planbuilder/css/app.css', [('body.locked > *:not(#pb-gate) { visibility: hidden; }', """body.locked > *:not(#pb-gate):not(#pb-boot) { visibility: hidden; }
/* patch GCLOAD: the GrayCo loading logo while the page opens; the sign-in box covers it */
#pb-boot { position: fixed; inset: 0; z-index: 2147482000; display: none; place-items: center; background: #0b0d10; } #pb-boot > div { width: min(320px, 66vw); } body.locked > #pb-boot { display: grid; }""")])
edit('planbuilder/js/look.js', [("d.textContent = t; document.body.append(d);", "d.textContent = t; document.body.append(d);\n  if (/^Opening/.test(t)) { d.textContent = ''; const l = document.createElement('div'), w = document.createElement('p'); l.style.width = 'min(280px,66vw)'; l.innerHTML = LOGO; w.style.cssText = 'margin:24px 0 0'; w.textContent = t; l.append(w); d.append(l); }   // patch GCLOAD"),
    ("export function lookSay(t) {", "const LOGO = " + js(DARK) + ";   // patch GCLOAD: tools/logo_loading.mjs\nexport function lookSay(t) {")])

# ---- the 3D editor (its page allows only its own files, so the watcher is a file of its own)
edit('pascal3d/index.html', [('    <div id="root"></div>\n', '    <div id="root"></div>\n    <div id="gcload" role="status" aria-label="Opening the 3D editor" style="position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:#fff"><div style="width:min(320px,66vw)">' + DARK + '</div></div>   <!-- patch GCLOAD: the GrayCo loading logo -->\n    <script src="/pascal3d/gcload.js"></script>\n')])
wr('pascal3d/gcload.js', """/* patch GCLOAD: the GrayCo loading logo stays until the 3D editor (or its sign-in / message) is there */
(function () {
  var c = document.getElementById('gcload'), r = document.getElementById('root'); if (!c || !r) return;
  var wait = function () { var t = (r.textContent || '').trim(); return !t || /Loading the 3D editor|Opening the 3D model/.test(t); };
  var see = function () { c.style.display = wait() ? 'grid' : 'none'; };
  new MutationObserver(see).observe(r, { childList: true, subtree: true, characterData: true }); see();
  setTimeout(function () { c.remove(); }, 60000);
})();
""")
