#!/usr/bin/env python3
"""patch PLANSPLIT (owner 12/14, binding): plan files that big are SPLIT in the browser before upload (/plansplit.js):
a PDF over 40 MB → parts under 40 MB (whole sheets, in order, "<name> (part 1 of N, sheets 1–18).pdf"), a ZIP over 45 MB → its files;
each part goes through the EXISTING normal upload. Hooks: 📢 Put on bid portal, the bid portal dialog, the bid queue's ⬆ plans,
📂 Manage (plans-import gets the plan-set tag so the bid site keeps the parts together, in order).
Run from the repo root: python3 tools/patch_PLANSPLIT.py [index.html]. A second run prints "already patched"."""
import sys
PATH = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
MARK = 'patch PLANSPLIT'
SPLIT = "if (W.GCPlanSplit && !list.__split) return W.GCPlanSplit.expand(files, upMsg).then(function(fs){ fs.__split = true; return upload(fs); }, function(){ list.__split = true; return upload(list); });   /* patch PLANSPLIT: big plans → loadable parts first */\n"
REPS = [
    ('<script src="bigupload.js"></script>', '<script src="bigupload.js"></script>\n<script src="plansplit.js"></script>   <!-- patch PLANSPLIT: a PDF over 40 MB → parts under 40 MB (whole sheets), a ZIP over 45 MB → its files -->'),
    ("  var c = UI.c, files = Array.prototype.slice.call(list || []); if (!files.length) return Promise.resolve(0);\n",
     "  var c = UI.c, files = Array.prototype.slice.call(list || []); if (!files.length) return Promise.resolve(0);\n  " + SPLIT),
    ("  var files = Array.prototype.slice.call(list || []); if (!files.length) return Promise.resolve(0);\n",
     "  var files = Array.prototype.slice.call(list || []); if (!files.length) return Promise.resolve(0);\n  " + SPLIT),
    ("  toast('Uploading plans…');\n",
     "  if (window.GCPlanSplit && !files.__split) { try { files = await window.GCPlanSplit.expand(files, function(t){ toast(t); }); } catch (e) {} files.__split = true; }   /* patch PLANSPLIT */\n  toast('Uploading plans…');\n"),
    ("fileRef: up.data.path, name: f.name, size: f.size }",
     "fileRef: up.data.path, name: f.name, size: f.size, planSet: window.GCPlanSplit ? window.GCPlanSplit.tagOf(f) : null }"),
    ("  toast('Uploading ' + files.length + ' file' + (files.length === 1 ? '' : 's') + '…');\n",
     "  if (W.GCPlanSplit && !files.__split) { try { files = await W.GCPlanSplit.expand(files, function(t){ toast(t); }); } catch (e) {} files.__split = true; }   /* patch PLANSPLIT */\n  toast('Uploading ' + files.length + ' file' + (files.length === 1 ? '' : 's') + '…');\n"),
    ("RV.items.push({ ref: ref, name: f.name, size: f.size, zip: !!g.zip, files: fl });",
     "RV.items.push({ ref: ref, name: f.name, size: f.size, zip: !!g.zip, files: fl, planSet: W.GCPlanSplit ? W.GCPlanSplit.tagOf(f) : null });"),
    ("body = { action: 'plans-import', jobId: M.jobId, fileRef: it.ref, name: it.name, size: it.size, category: cat };",
     "body = { action: 'plans-import', jobId: M.jobId, fileRef: it.ref, name: it.name, size: it.size, category: cat, planSet: it.planSet || null };"),
]
def main():
    src = open(PATH, encoding='utf-8').read()
    if MARK in src:
        print('already patched'); return
    for old, new in REPS:
        n = src.count(old)
        if n != 1: sys.exit('PLANSPLIT: expected 1 match, found %d for: %r' % (n, old[:90]))
        src = src.replace(old, new)
    open(PATH, 'w', encoding='utf-8').write(src)
    print('patched %d places' % len(REPS))
if __name__ == '__main__':
    main()
