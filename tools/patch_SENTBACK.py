#!/usr/bin/env python3
"""patch SENTBACK — ✅ Approvals → "↩ Sent back" made plain (owner 12/11: "need to be able to be used easier im confused and im not
trying to send old stuff again").

  python3 tools/patch_SENTBACK.py [index.html]

index.html (<script id="gc-patch-apx">): the APPRFAST2 sentBackHtml / sbTick are replaced by tools/sentback_part.js:
  · title "↩ Sent back — not sent yet" + one plain line; every card says ⛔ Not sent and how long ago it was stopped
  · ✏️ Fix & resend as before + 🗄 Don't send — archive (kept, who + when, never sent; ↩ Undo in the toast for a few seconds)
  · older than 14 days fold into "Older (N)" with 🗄 Archive all older (an in-page confirm row — no pop-ups)
  · 🗄 Archived (N) lists them with ↩ Restore
  · the page's automatic resubmit (denyResubmit) never touches an archived one
  · the "🏷 Lead source to confirm · Open / Later" bar (LEADSRC2, bottom left) is not drawn over ✅ Approvals (it covered the cards);
    every other page shows it as before (its 15 s check brings it back), and the panel is still in the admin warnings
netlify/functions/portal.js (approvalAction): op archive / unarchive (id or ids, up to 200) flags a sent-back (rejected) item —
  archived = { by, email, role, at }, restore keeps the history; resubmit refuses an archived item. Nothing is sent, ever.
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
PORTAL = os.path.join(os.path.dirname(os.path.abspath(path)), 'netlify', 'functions', 'portal.js')
MARK = '/* patch SENTBACK'

def once(text, old, new, what):
    assert text.count(old) == 1, (what, text.count(old))
    return text.replace(old, new)

# ── the server: op archive / unarchive ──
ps = open(PORTAL, encoding='utf-8').read()
if MARK in ps:
    print('portal.js: already patched')
else:
    ANCH = "  if (op === 'queue') {\n"
    NEW_OP = r"""  /* patch SENTBACK: "🗄 Don't send — archive" on a sent-back (rejected) item, one or many (ids, up to 200): kept on the list (never deleted),
     archived = who + when; it never goes out (resubmit refuses it). "↩ Restore" (unarchive) puts it back in ↩ Sent back, the archive kept in
     archivedHistory. The job's PM, the person who sent it back, the office or an admin. Nothing is sent either way. */
  if (op === 'archive' || op === 'unarchive') {
    const idsA = (Array.isArray(body.ids) ? body.ids : [id]).map(s).filter(Boolean).filter(function(v, i, a){ return a.indexOf(v) === i; }).slice(0, 200);
    if (!idsA.length) return { status: 400, out: { ok: false, error: 'Nothing to archive.' } };
    if (!myName) { try { const dA = await crmData(false); const uA = arr(dA.users).find(function(x){ return low(x.email) === low(who.email); }); myName = s(uA && uA.name); } catch (e) {} }
    const offA = admin ? false : await isOffice(who), roleA = admin ? 'admin' : offA ? 'office' : 'staff';
    const mayA = function(x){ return admin || offA || (x.pmEmail && low(x.pmEmail) === low(who.email)) || (x.pm && myName && low(x.pm) === low(myName)) || (x.rejectedEmail && low(x.rejectedEmail) === low(who.email)); };
    const bad = [];
    idsA.forEach(function(i){ const x = cur.list.find(function(y){ return s(y.id) === i; });
      if (!x) bad.push({ id: i, error: 'not on the list' }); else if (x.status !== 'rejected') bad.push({ id: i, error: 'not sent back (' + s(x.status) + ')' }); else if (!mayA(x)) bad.push({ id: i, error: 'not yours', forbidden: true }); });
    if (bad.length === idsA.length) return { status: bad.every(function(b){ return b.forbidden; }) ? 403 : 409, out: { ok: false, error: bad.every(function(b){ return b.forbidden; }) ? 'Only the job\'s PM, the person who sent it back, the office or an admin can do that.' : 'Only a sent-back item can be archived or restored.', skipped: bad } };
    const atA = new Date().toISOString(), byA = s(myName) || low(who.email), go = idsA.filter(function(i){ return !bad.some(function(b){ return b.id === i; }); });
    const ra = await kvListUpdate(AQ_KEY, function(l){ let n = 0; const res = [];
      go.forEach(function(i){ const x = l.find(function(y){ return s(y.id) === i; }); if (!x || x.status !== 'rejected') return;
        if (op === 'archive') { if (x.archived) { res.push(x); return; } x.archived = { by: byA, email: low(who.email), role: roleA, at: atA }; x.log = arr(x.log).concat([{ at: atA, by: byA, what: '🗄 Archived from ↩ Sent back — not sent' }]).slice(-30); }
        else { if (!x.archived) { res.push(x); return; } x.archivedHistory = arr(x.archivedHistory).concat([Object.assign({}, x.archived, { restoredBy: byA, restoredAt: atA })]).slice(-10); delete x.archived; x.log = arr(x.log).concat([{ at: atA, by: byA, what: '↩ Restored to Sent back — still not sent' }]).slice(-30); }
        x.updatedAt = atA; n++; res.push(x); });
      if (!n) return { list: null, result: res };
      return { list: l, check: function(l2){ return go.every(function(i){ const z = l2.find(function(y){ return s(y.id) === i; }); return !z || z.status !== 'rejected' || (op === 'archive' ? !!z.archived : !z.archived); }); }, result: res }; });
    if (!ra || !ra.ok) return { status: 409, out: { ok: false, error: 'Could not save it — look again.' } };
    const itemsA = arr(ra.result);
    return { status: 200, out: { ok: true, sent: false, archived: op === 'archive', items: itemsA, item: itemsA.length === 1 ? itemsA[0] : undefined, skipped: bad } };
  }
"""
    ps = once(ps, ANCH, NEW_OP + ANCH, 'portal op queue anchor')
    ANCH2 = "    if (it0.noResubmit || it0.spam) return { status: 409, out: { ok: false, error: 'Archived as spam — it never goes out.' } };\n"
    ps = once(ps, ANCH2, ANCH2 + "    if (it0.archived) return { status: 409, out: { ok: false, archived: true, error: 'Archived — it never goes out. Restore it first.' } };   /* patch SENTBACK */\n", 'portal resubmit anchor')
    open(PORTAL, 'w', encoding='utf-8').write(ps)
    print('portal.js: patched')

# ── the page ──
src = open(path, encoding='utf-8').read()
if MARK in src:
    print('index.html: already patched')
    sys.exit(0)
part = open(os.path.join(HERE, 'sentback_part.js'), encoding='utf-8').read().rstrip('\n') + '\n'
assert '</script' not in part.lower()
a = src.index('var SB = { open: {}, msg: {}, busy: {} };\nfunction sentBackHtml(sc){')
b_anchor = "    if (ch) { localStorage.setItem('gc_office_tasks', JSON.stringify(ot)); try { if (typeof W._gcOfficeTasksPush === 'function') W._gcOfficeTasksPush(); } catch (e) {} DENYC.at = 0; } } catch (e) { warn(e); }\n}\n"
b = src.index(b_anchor, a) + len(b_anchor)
assert b - a < 6000, b - a
assert src.count('var SB = { open: {}, msg: {}, busy: {} };') == 1
src = src[:a] + part + src[b:]

src = once(src, "    if (!x || x.noResubmit || x.spam || !(s(x.editedAt) && s(x.rejectedAt) && s(x.editedAt) > s(x.rejectedAt))) return;",
           "    if (!x || x.noResubmit || x.spam || x.archived || !(s(x.editedAt) && s(x.rejectedAt) && s(x.editedAt) > s(x.rejectedAt))) return;   /* patch SENTBACK: never an archived one */",
           'denyResubmit')
src = once(src, "  h += sentBackHtml(sc);   /* APPRFAST2: ↩ Sent back — needs a fix */", "  h += sentBackHtml(sc);   /* APPRFAST2 + patch SENTBACK: ↩ Sent back — not sent yet */", 'sentBackHtml call')

CSS_ANCH = "  + '.apx-rr{background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:9px 12px;margin:0 0 6px;font-size:13px}'\n"
CSS = ("  + '.apx-sbhint{font-size:13px;color:#475569;margin:-4px 0 8px}.apx-sbm{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:4px 0 2px}'   /* patch SENTBACK */\n"
       "  + '.apx-sbns{background:#fee2e2;color:#991b1b;border-radius:999px;padding:2px 9px;font-weight:800;font-size:12px}.apx-sbag{color:#92400e;font-weight:700;font-size:12px}'\n"
       "  + '.apx-b.apx-sbar{color:#374151;background:#f3f4f6;border-color:#d1d5db}.apx-sbold{margin:8px 0 6px;border-top:1px dashed #d1d5db;padding-top:8px}'\n"
       "  + '.apx-sboh{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 6px}.apx-sbtg{border:0;background:none;font-weight:800;font-size:14px;color:#374151;cursor:pointer;padding:6px 2px;min-height:36px}'\n"
       "  + '.apx-sbal{margin:4px 0 0}.apx-sbal .apx-lnk{color:#4b5563;font-size:12px}.apx-sba{opacity:.85;background:#f9fafb}'\n")
src = once(src, CSS_ANCH, CSS_ANCH + CSS, 'css')

BAR = "    if (!m.priv || LATER || D.hidden) { if (el) el.remove(); return; }\n"
BAR2 = BAR + ("    var onAp = false; try { onAp = (localStorage.getItem('grayco_view') || '') === 'approvals'; } catch (e) {}\n"
              "    if (onAp) { if (el) el.remove(); return; }   /* patch SENTBACK: not over ✅ Approvals (it covered the Sent back cards); other pages as before */\n")
src = once(src, BAR, BAR2, 'ls2 bar')
TAIL = os.path.join(HERE, 'leadsrc2_tail.js')   # the page's LEADSRC2 copy, word for word (test_LEADSRC2 A3)
tl = open(TAIL, encoding='utf-8').read()
if MARK not in tl:
    open(TAIL, 'w', encoding='utf-8').write(once(tl, BAR, BAR2, 'leadsrc2_tail.js bar'))
open(path, 'w', encoding='utf-8').write(src)
print('index.html: patched')
