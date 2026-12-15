#!/usr/bin/env python3
"""GIVESUB (owner 12/14): 🤝 Give this job to a sub — next to 📢 Put on bid portal. The block is tools/givesub.js, placed right after
patch BIDPOST; BIDPOST's paintHead paints the button beside its own. portal-access s-link-send: an optional projectId names the job in
the e-mail ("You've been added to <job>") when the sub is on it. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
pa = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, '..', 'netlify', 'functions', 'portal-access.js')
s = open(p, encoding='utf-8').read()
blk = open(os.path.join(here, 'givesub.js'), encoding='utf-8').read().strip()
done = 0
if '<script id="gc-patch-givesub">' not in s:
    i = s.find('<script id="gc-patch-bidpost">'); e = s.find('</script>', i)
    if i < 0 or e < 0: print('GIVESUB: patch BIDPOST not found'); sys.exit(1)
    e += len('</script>')
    s = s[:e] + '\n' + blk + s[e:]
    A = "  if (!ed || !canPost(c)) { if (hb) hb.remove(); return; }"
    B = "  if (!ed || !canPost(c)) { if (hb) hb.remove(); try { if (W._gcGiveSub) W._gcGiveSub.paint(null, p, ed); } catch (e) {} return; }   /* GIVESUB */"
    C = "  hb.__pid = p.id; if (hb.nextSibling !== ed) ed.parentNode.insertBefore(hb, ed);\n}"
    E = "  hb.__pid = p.id; if (hb.nextSibling !== ed) ed.parentNode.insertBefore(hb, ed);\n  try { if (W._gcGiveSub) W._gcGiveSub.paint(hb, p, ed); } catch (e) {}   /* GIVESUB: 🤝 Give to a sub, next to it */\n}"
    for x in (A, C):
        if s.count(x) != 1: print('GIVESUB: anchor not found once: ' + x[:70]); sys.exit(1)
    s = s.replace(A, B).replace(C, E)
    open(p, 'w', encoding='utf-8').write(s); done += 1
t = open(pa, encoding='utf-8').read()
if 'GIVESUB' not in t:
    O = "    const res = await sendMail(to, L.linkSubj, mailHtml(L.linkHead, L.linkBody, '', { href: linkFor(l.token), label: L.linkBtn }, L.appTip), { kind: 'portal', subId: sid });   /* patch SUBREPLY */"
    N = ("    /* GIVESUB: 🤝 Give to a sub — the e-mail names the job they were given (only when they are on it) */\n"
         "    let subj = L.linkSubj, head = L.linkHead;\n"
         "    const gpid = s(body.projectId); if (okId(gpid)) { const gp = liveProjects(data).find(function(x){ return s(x.id) === gpid; });\n"
         "      if (gp && arr(gp.subs).some(function(r){ return rowIsSub(r, sub) && rowLive(r); })) { const tag = jobTagOf(data, gpid) || s(SS().job(gp).name); const es = lang(body.lang || sub.lang) === 'es';\n"
         "        subj = (es ? 'GrayCo le dio un trabajo: ' : 'GrayCo gave you a job: ') + clip(tag || 'a GrayCo job', 90); head = es ? 'Tiene un nuevo trabajo con GrayCo' : 'You have a new job with GrayCo'; } }\n"
         "    const res = await sendMail(to, subj, mailHtml(head, L.linkBody, '', { href: linkFor(l.token), label: L.linkBtn }, L.appTip), { kind: 'portal', subId: sid });   /* patch SUBREPLY */")
    if t.count(O) != 1: print('GIVESUB: s-link-send anchor not found'); sys.exit(1)
    t = t.replace(O, N); open(pa, 'w', encoding='utf-8').write(t); done += 1
print('GIVESUB patched' if done else 'GIVESUB already patched')
