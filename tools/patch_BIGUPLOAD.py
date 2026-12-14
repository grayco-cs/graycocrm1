#!/usr/bin/env python3
"""patch BIGUPLOAD (owner 12/14: "make big plan upload, no limit") — index.html hooks for /bigupload.js.

Plans, specs and addenda of any size go from the browser straight into Supabase Storage (TUS, 6 MB pieces, resumable, two at a
time, a progress bar with Pause / Resume) with a short-lived signed upload token from the staff-only function
netlify/functions/bigupload.js. The 50 MB block is gone from every CRM plan upload; "paste a link" stays as an option:
  · window._gcStoreFile (patch G file store): a file over 45 MB (45 MB and under: today's path, unchanged) → GCBigUpload.crm → the same { ref "sb:crm-files/<64 hex>.<ext>", name,
    type, size, hash, uploadedAt, by } an ordinary upload gives (so 📢 Put on bid portal, the bid portal dialog, downloads, ZIP, measure
    work unchanged)
  · 📢 Put on bid portal (new bid) and the bid portal dialog: no 50 MB line; the big files start at once, two at a time
  · a job's 📎 Files (patch BIGFILES): over 50 MB → the CRM's own file store (was: Google Drive or "use a link")
  · the bid queue's ⬆ plans and the bid-site 📂 Manage (Lead Inbox drafts): big files → the bid site's bucket (GCBigUpload.bid)
Run from the repo root: python3 tools/patch_BIGUPLOAD.py [index.html]. A second run prints "already patched".
"""
import sys

PATH = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
MARK = 'patch BIGUPLOAD'

REPS = [
    # 1. the uploader itself
    ('<script src="bigplans-core.js"></script>',
     '<script src="bigplans-core.js"></script>\n<script src="bigupload.js"></script>   <!-- patch BIGUPLOAD: plans of any size, straight to Supabase in 6 MB pieces (resumable) -->'),
    # 2. the CRM file store: a file over 50 MB goes up in pieces, recorded the same way
    ("function storeFile(input, opts){\n  opts = opts || {};\n",
     "function storeFile(input, opts){\n  opts = opts || {};\n"
     "  /* patch BIGUPLOAD: over 45 MB (45 MB and under: the upload below, unchanged) → straight to the bucket in 6 MB pieces (resumable; the tray shows the progress) — the same record as below */\n"
     "  if (input && typeof input === 'object' && typeof input.size === 'number' && input.size > 45 * 1048576 && window.GCBigUpload && typeof window.GCBigUpload.crm === 'function') {\n"
     "    return window.GCBigUpload.crm(input, opts).then(function(m){ var p = parseRef(m.ref) || { hash: '', path: '' };\n"
     "      var meta = { ref: m.ref, name: opts.name || (input && input.name) || m.name, type: m.type, size: m.size, hash: p.hash, uploadedAt: opts.uploadedAt || new Date().toISOString(), by: opts.by || who() };\n"
     "      fput('done', { hash: p.hash, path: p.path, at: Date.now() }).catch(function(){});\n"
     "      return meta; });\n"
     "  }\n"),
    # 3. the bid queue's ⬆ plans (CRM → bid site bucket)
    ("  toast('Uploading plans…');\n",
     "  toast('Uploading plans…');\n  if (window.GCBigUpload) window.GCBigUpload.prefetch(files, 'bid');   /* patch BIGUPLOAD: big files start now, two at a time */\n"),
    ("    if (f.size > 50 * 1024 * 1024) { left.push(f.name + ' (over 50 MB)'); continue; }\n"
     "    var up = await bidApi({ action: 'upload', name: f.name, type: f.type || 'application/octet-stream', size: f.size });\n",
     "    /* patch BIGUPLOAD: a big file goes up in pieces (resumable), then on the job like any other */\n"
     "    var big = window.GCBigUpload && f.size > window.GCBigUpload.MIN.bid ? await window.GCBigUpload.bid(f).catch(function(e){ return { error: (e && e.message) || 'not uploaded' }; }) : null;\n"
     "    if (big && big.error) { left.push(f.name + ' (' + big.error + ')'); continue; }\n"
     "    if (!big && f.size > 50 * 1024 * 1024) { left.push(f.name + ' (over 50 MB)'); continue; }\n"
     "    var up = big ? { ok: true, data: { url: 'tus', path: big.fileRef } } : await bidApi({ action: 'upload', name: f.name, type: f.type || 'application/octet-stream', size: f.size });\n"),
    ("    var put = await window.fetch(up.data.url, ",
     "    var put = big ? { ok: true } : await window.fetch(up.data.url, "),
    # 4. the bid-site 📂 Manage (Lead Inbox drafts / bid jobs)
    ("async function putFile(f){   /* a signed upload straight into the bid site's bucket */\n",
     "async function putFile(f){   /* a signed upload straight into the bid site's bucket */\n"
     "  if (W.GCBigUpload && f.size > W.GCBigUpload.MIN.bid) return (await W.GCBigUpload.bid(f)).fileRef;   /* patch BIGUPLOAD: big → in pieces, resumable */\n"),
    ("  toast('Uploading ' + files.length + ' file' + (files.length === 1 ? '' : 's') + '…');\n",
     "  toast('Uploading ' + files.length + ' file' + (files.length === 1 ? '' : 's') + '…');\n  if (W.GCBigUpload) W.GCBigUpload.prefetch(files, 'bid');   /* patch BIGUPLOAD */\n"),
    ("    if (f.size > 50 * 1024 * 1024) { left.push(f.name + ' (over 50 MB — add a 🔗 link instead)'); continue; }",
     "    if (f.size > 50 * 1024 * 1024 && !W.GCBigUpload) { left.push(f.name + ' (over 50 MB — add a 🔗 link instead)'); continue; }   /* patch BIGUPLOAD: no size block */"),
    ("up to 50 MB a file (bigger: add a 🔗 link below)",
     "any size — big plan sets go up in pieces and pick up where they stopped (or add a 🔗 link below)"),
    # 5. the bid portal dialog (lead / job → bid portal)
    ("keepTicks(); var n = 0, left = [];",
     "keepTicks(); var n = 0, left = []; if (W.GCBigUpload) W.GCBigUpload.prefetch(files, 'crm');   /* patch BIGUPLOAD */"),
    ("    if (f.size > 50 * 1048576) { left.push(f.name + ' (over 50 MB — add a 🔗 link)'); return; }",
     "    if (f.size > 50 * 1048576 && !W.GCBigUpload) { left.push(f.name + ' (over 50 MB — add a 🔗 link)'); return; }   /* patch BIGUPLOAD */"),
    # 6. 📢 Put on bid portal (new bid)
    ("var n = 0, left = []; upMsg('⏳ Uploading ' + files.length",
     "var n = 0, left = []; if (W.GCBigUpload) W.GCBigUpload.prefetch(files, 'crm');   /* patch BIGUPLOAD */ upMsg('⏳ Uploading ' + files.length"),
    ("    if (f.size > 50 * 1048576) { left.push(f.name + ' (over 50 MB — add a link)'); return; }",
     "    if (f.size > 50 * 1048576 && !W.GCBigUpload) { left.push(f.name + ' (over 50 MB — add a link)'); return; }   /* patch BIGUPLOAD */"),
    # 7. a job's 📎 Files: over 50 MB → the CRM's own file store (was Google Drive / a link)
    ("  if (!file || !job) return Promise.resolve(null);\n",
     "  if (!file || !job) return Promise.resolve(null);\n"
     "  if (W.GCBigUpload && typeof W._gcStoreFile === 'function') {   /* patch BIGUPLOAD: any size into the CRM's own file store, in pieces (resumable) */\n"
     "    return W._gcStoreFile(file, { kind: 'doc', pid: job.id, name: file.name }).then(function(m){\n"
     "      return { id: uid('FL'), name: m.name || file.name, label: label(file.name), type: m.type, size: m.size, data: m.ref, ref: m.ref, date: today(), by: me() };\n"
     "    }, function(e){ toast('Not uploaded: ' + file.name + ' — ' + (e && e.message || e)); return null; });\n"
     "  }\n"),
    ("up to 50 MB each · bigger plan sets go to Google Drive, or 🔗 Add a link",
     "plan sets of any size (they upload in pieces and pick up where they stopped) · or 🔗 Add a link"),
]


def main():
    src = open(PATH, encoding='utf-8').read()
    if MARK in src:
        print('already patched')
        return
    for old, new in REPS:
        n = src.count(old)
        if n != 1:
            sys.exit('BIGUPLOAD: expected 1 match, found %d for: %r' % (n, old[:90]))
        src = src.replace(old, new)
    open(PATH, 'w', encoding='utf-8').write(src)
    print('patched %d places' % len(REPS))


if __name__ == '__main__':
    main()
