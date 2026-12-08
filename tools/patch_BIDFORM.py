#!/usr/bin/env python3
"""patch BIDFORM — bid forms are staff only (owner 12/8: "We need the bid forms where subs can't see — only admin and estimators can see,
and PMs can see when assigned. Subs never see bid forms, only scopes, addendums and plans. Will this update what I have on portal right now?")

  python3 tools/patch_BIDFORM.py [index.html]

  The lock itself is on the server (netlify/functions/_lib/subvis.js + _lib/bidform.js → /bidform-vis.js): every sub-facing read drops a
  staff-only file, so the jobs already on the portal are covered the moment it ships. This patch is the CRM page's part:
  1. tools/bidform_block.js (window._gcBidFormUI, and <script src="bidform-vis.js"> — window._gcBidFormVis, the same rule) goes in just
     before patch BIDPOST.
  2. 📢 Put on bid portal (BIDPOST + PORTFORM): each file in the files list says 👁 Subs see / 🔒 Bid form — staff only / 🔒 Unsure — show
     to subs?; Owners / estimators get a per-file toggle (sent with the post, or saved at once for a file already shared — logged).
  3. 🏗 Bid portal → 📂 Manage → plans: the same badge and toggle on each file.
  4. 🏗 Bid portal: "🔎 Portal check" (Owners / estimators, read only) — the posted jobs with a file subs no longer see.
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_BIDFORM__'
if MARK in src:
    print('already patched'); sys.exit(0)

def once(old, new, label):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', label, n)
    src = src.replace(old, new)

block = open(os.path.join(HERE, 'bidform_block.js'), encoding='utf-8').read()
assert MARK in block
once('<script id="gc-patch-bidpost">', block.rstrip('\n') + '\n<script id="gc-patch-bidpost">', 'block before BIDPOST')

# ── 📢 Put on bid portal: the badge / toggle on each file, and the file's 🔒 / 👁 goes with the post ──
once("""(f.ref && refs[f.ref] ? ' <span class="mut">(shared)</span>' : '') + '</span></label>'; }).join('') + '</div>';""",
     """(f.ref && refs[f.ref] ? ' <span class="mut">(shared)</span>' : '') + '</span>' + (W._gcBidFormUI ? W._gcBidFormUI.fileTag(f, i, J) : '') + '</label>'; }).join('') + '</div>';   /* BIDFORM: 👁 / 🔒 */""",
     'bidpost files badge')
once("""if (f.ref) files.push({ ref: f.ref, name: f.name, type: f.type, size: f.size, category: f.category });""",
     """if (f.ref) files.push({ ref: f.ref, name: f.name, type: f.type, size: f.size, category: f.category, vis: f.vis || undefined });   /* BIDFORM: an Owner's / estimator's 🔒 / 👁 */""",
     'bidpost files vis')

# the lead's / job's files keep their bid-form marks (the plan-room download stores category 'bidform', vis 'staff')
once("""out.push({ ref: ref, link: '', name: s(f.name) || 'File', type: s(f.type), size: Number(f.size) || 0, category: 'Plans', pick: true }); });""",
     """out.push({ ref: ref, link: '', name: s(f.name) || 'File', type: s(f.type), size: Number(f.size) || 0, category: s(f.category) === 'bidform' || s(f.cat) === 'bidform' ? 'bidform' : 'Plans', vis: /^(staff|subs)$/.test(s(f.vis)) ? s(f.vis) : undefined, pick: true }); });   /* BIDFORM */""",
     'bidpost lead files marks')
once("""out.push({ ref: ref, link: link, name: s(d.name || d.label) || (link ? 'Link' : 'File'), type: s(d.type), size: Number(d.size) || 0, category: s(d.cat), pick:""",
     """out.push({ ref: ref, link: link, name: s(d.name || d.label) || (link ? 'Link' : 'File'), type: s(d.type), size: Number(d.size) || 0, category: s(d.cat) || s(d.category), vis: /^(staff|subs)$/.test(s(d.vis)) ? s(d.vis) : undefined /* BIDFORM */, pick:""",
     'bidpost job docs marks')

# ── 📂 Manage → plans ──
once("""(p.current ? ' <span class="pill ok">⭐ current</span>' : '')""",
     """(p.current ? ' <span class="pill ok">⭐ current</span>' : '') + (W._gcBidFormUI ? W._gcBidFormUI.manageTag(p, M.jobId) : '')   /* BIDFORM */""",
     'manage plans badge')

# ── 🏗 Bid portal: 🔎 Portal check ──
once("""box.innerHTML = (realAdmin() && autoN && !del ? """,
     """box.innerHTML = (W._gcBidFormUI && !del ? W._gcBidFormUI.checkBar() : '') + (realAdmin() && autoN && !del ? """,
     'bid portal check bar')

open(path, 'w', encoding='utf-8').write(src)
print('patched')
