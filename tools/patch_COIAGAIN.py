#!/usr/bin/env python3
"""patch COIAGAIN (owner 12/3, desk ✅ Approvals: "I ALREADY CLICKED THESE TO CONFIRM FOR TRUTH WHATS GOING ON").
Two "Sub COI / W-9 to confirm" cards (Truth Construction LLC: W9 12-1-26.pdf, 26-27 COI GrayCo.pdf — "not read yet · from the sub
portal") kept coming back after 📄 Read & confirm. Live data: the server read of both files was closed ('applied', 12/1) and the sub
record had w9ReadAt / coiReadAt stamped three times (12/1, 12/3, 12/3) — but the sub's FILE objects were gone from the cloud copies
(an older copy of the sub won a sync), and the sub-portal / bid-site paper was filed onto the sub again as a fresh file without the
read mark. The list of files to confirm only looked at the read mark on the file object (and this computer's memory), never at the
server's record of what was already confirmed, so every re-filed copy was a new card on every computer.
Now (patch AUTAI's queue, read by patch COIAPPR's ✅ Approvals rows / approval set):
  · the server's decided files (sub-doc-read ?list=1 → closed: confirmed / denied / closed, by the content-addressed file ref) keep
    a file off the list on every computer, whatever copy of the sub record it holds — and are remembered on this computer
    (gc_subdoc_done) for a scan without a connection; a confirm / deny / close here is remembered at once;
  · a file the sub record already says was read (w9ReadAt / coiReadAt after the file came in) is not listed either — the items
    confirmed before this fix (Truth's) self-heal with no tap;
  · a genuinely new file (a different file → a different ref) still lists; when the sub had one confirmed before, the card says
    "new upload <date>";
  · the 45-day "recent only" check also uses a paper's date (sub-portal papers carry only a date).
Server (netlify/functions/sub-doc-read.js, _lib/subdocdeny.js): ?list=1 adds `closed` (admins / the office only; no read values),
and ✕ Deny on a file nobody read yet leaves a 'rejected' stub so that decision is shared too.
Edits patch AUTAI and COIAPPR in place. Idempotent.
Usage: python3 tools/patch_COIAGAIN.py [index.html]"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(here), 'index.html')
src = open(P, encoding='utf-8').read()

def rep(o, n, tag):
    global src
    if n in src: return
    assert src.count(o) == 1, ('COIAGAIN anchor', tag, src.count(o))
    src = src.replace(o, n)

# AUTAI subDocQueue: a decided file / one the sub record says was read is not listed; the paper's date counts for "recent"
rep("    if (f.aiRead || f.rejected || !/^sb:crm-files\\/[0-9a-f]{64}\\.(pdf|jpe?g|png|webp)$/i.test(s(f.ref)) || SEENDOC[f.ref]) return;   /* patch SUBDOCDENY: f.rejected */\n",
    "    if (f.aiRead || f.rejected || !/^sb:crm-files\\/[0-9a-f]{64}\\.(pdf|jpe?g|png|webp)$/i.test(s(f.ref)) || SEENDOC[f.ref]) return;   /* patch SUBDOCDENY: f.rejected */\n"
    "    if (DONEREF[f.ref] || readBefore(sb, f)) return;   /* patch COIAGAIN: confirmed / denied on any computer, or the sub record says it was read */\n",
    'AUTAI queue done')
rep("    if (Date.parse(f.at || f.uploadedAt || f.savedAt || 0) && Date.now() - Date.parse(f.at || f.uploadedAt || f.savedAt) > 45 * 864e5) return;   /* recent ones only */",
    "    if (fileWhen(f) && Date.now() - fileWhen(f) > 45 * 864e5) return;   /* recent ones only */   /* patch COIAGAIN: + a paper's date */",
    'AUTAI queue age')

# AUTAI: the decided files (server + this computer), the sub record's read stamps
rep("var CLOSED = {};\nfunction closeRead(w){",
    "/* patch COIAGAIN: files already decided (confirmed / denied / closed) — by the file (content-addressed ref), from the server\n"
    "   (sub-doc-read ?list=1 → closed) and this computer; a re-filed copy of the same file never comes back */\n"
    "var DONEREF = {}, DONEKIND = {}, DONEK = 'gc_subdoc_done';\n"
    "try { var _dn = JSON.parse(lsGet(DONEK) || '{}') || {}; Object.keys(_dn.r || {}).forEach(function(k){ DONEREF[k] = _dn.r[k]; }); Object.keys(_dn.k || {}).forEach(function(k){ DONEKIND[k] = _dn.k[k]; }); } catch (e) {}\n"
    "function doneSave(){ try { var ks = Object.keys(DONEREF); if (ks.length > 600) ks.sort(function(x, y){ return DONEREF[x] - DONEREF[y]; }).slice(0, ks.length - 600).forEach(function(k){ delete DONEREF[k]; }); lsSet(DONEK, JSON.stringify({ r: DONEREF, k: DONEKIND })); } catch (e) {} }\n"
    "function isW9f(f){ return /\\bw-?9\\b/i.test(s(f && f.kind) + ' ' + s(f && f.cat) + ' ' + s(f && f.name)); }\n"
    "function markDone(ref, subId, kind){ ref = s(ref); if (!ref) return; DONEREF[ref] = DONEREF[ref] || Date.now(); if (s(subId)) DONEKIND[s(subId) + ':' + (kind === 'w9' ? 'w9' : 'coi')] = 1; doneSave(); }\n"
    "function noteDone(list){ var n = 0; arr(list).forEach(function(r){ if (!r || !/^sb:crm-files\\//.test(s(r.ref))) return; if (!DONEREF[r.ref]) { DONEREF[r.ref] = Date.parse(r.doneAt || r.at) || Date.now(); n++; } if (s(r.subId) && (r.status === 'applied' || r.status === 'dismissed') && (r.kind === 'w9' || r.kind === 'coi')) { var k = s(r.subId) + ':' + r.kind; if (!DONEKIND[k]) { DONEKIND[k] = 1; n++; } } }); if (n) doneSave(); }\n"
    "/* when the file came in: its time, else its date (a sub-portal paper has only the day) */\n"
    "function fileWhen(f){ var v = s(f && (f.at || f.uploadedAt || f.savedAt || f.date)); return Date.parse(/^\\d{4}-\\d{2}-\\d{2}$/.test(v) ? v + 'T12:00:00' : v) || 0; }\n"
    "/* the sub record says this paper was read: its W-9 / COI read stamp is after the file came in (a day-only paper: a later day) */\n"
    "function readBefore(sb, f){\n"
    "  var rt = Date.parse(s(isW9f(f) ? sb && sb.w9ReadAt : sb && sb.coiReadAt)); if (!rt) return false;\n"
    "  var v = s(f.at || f.uploadedAt || f.savedAt || f.date); if (!v) return true;\n"
    "  if (/^\\d{4}-\\d{2}-\\d{2}$/.test(v)) { var d = new Date(rt), day = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); return v < day; }\n"
    "  var t = Date.parse(v); return !!t && t <= rt;\n"
    "}\n"
    "/* the sub had a W-9 / COI confirmed before → this one is a new upload */\n"
    "function againOf(sb, f){ var w9 = isW9f(f), sid = s(sb && sb.id); return !!((w9 ? sb && sb.w9ReadAt : sb && sb.coiReadAt) || DONEKIND[sid + ':' + (w9 ? 'w9' : 'coi')]); }\n"
    "var CLOSED = {};\nfunction closeRead(w){",
    'AUTAI DONEREF')

# AUTAI scanSubDocs: the server's decided files first
rep("    var waiting = arr(j.items).filter(function(w){ if (w && (rdx[w.ref] || rjx[w.ref])) { closeRead(w); return false; }",
    "    noteDone(j && j.closed); c = c.filter(function(x){ return !DONEREF[x.f.ref]; });   /* patch COIAGAIN: decided on any computer */\n"
    "    var waiting = arr(j.items).filter(function(w){ if (w && (rdx[w.ref] || rjx[w.ref] || DONEREF[w.ref])) { closeRead(w); return false; }",
    'AUTAI scan closed')
rep("return { pending: true, ref: x.f.ref, name: x.f.name, subId: x.sub.id, cat: x.f.cat }; }));",
    "return { pending: true, ref: x.f.ref, name: x.f.name, subId: x.sub.id, cat: x.f.cat, at: s(x.f.at || x.f.uploadedAt || x.f.savedAt || x.f.date), again: againOf(x.sub, x.f) }; }));   /* patch COIAGAIN: + at, again */",
    'AUTAI SDQ again')

# AUTAI: a confirm / deny / close here is remembered at once (the server shares it with the other computers)
rep("  try { if (file.ref) { SEENDOC[file.ref] = 1; SDQ = ",
    "  try { if (file.ref) markDone(file.ref, sid, rd.kind); } catch (e) {}   /* patch COIAGAIN */\n"
    "  try { if (file.ref) { SEENDOC[file.ref] = 1; SDQ = ",
    'AUTAI applySubRead done')
rep("  ref = s(ref); if (!ref) return; SEENDOC[ref] = 1; SDQ = SDQ.filter(",
    "  ref = s(ref); if (!ref) return; if (keep) markDone(ref); SEENDOC[ref] = 1; SDQ = SDQ.filter(",   # patch COIAGAIN
    'AUTAI dropSubDoc')
rep("  subDocs: function(){ return SDQ.slice(); }, scanSubDocs: scanSubDocs,",
    "  subDocs: function(){ return SDQ.slice(); }, subDocsDone: function(){ return Object.keys(DONEREF); }, scanSubDocs: scanSubDocs,   /* patch COIAGAIN: + subDocsDone */",
    'AUTAI api')

# COIAPPR: "new upload <date>" on a new file for a sub that had one confirmed before
rep("file: s(x.name) || s(file.name) || 'document', kind: isW9(x) ? 'w9' : 'coi', pending: !!x.pending,",
    "file: s(x.name) || s(file.name) || 'document', kind: isW9(x) ? 'w9' : 'coi', pending: !!x.pending, again: !!x.again, day: dayOf(x.at || file.at || file.uploadedAt || file.date),   /* patch COIAGAIN */",
    'COIAPPR item again')
rep("function note(it){ return (it.pending ? 'not read yet — tap Read & confirm' : 'read, waiting for you to confirm') + (it.portal ? ' · from the sub portal' : ''); }",
    "function note(it){ return (it.again ? 'new upload' + (it.day ? ' ' + it.day : '') + ' · ' : '') + (it.pending ? 'not read yet — tap Read & confirm' : 'read, waiting for you to confirm') + (it.portal ? ' · from the sub portal' : ''); }   /* patch COIAGAIN: + new upload <date> */\n"
    "function dayOf(v){ v = s(v); var m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(v); if (m) return (+m[2]) + '/' + (+m[3]); var t = Date.parse(v); if (!t) return ''; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }   /* patch COIAGAIN */",
    'COIAPPR note')

open(P, 'w', encoding='utf-8').write(src)
print('patch COIAGAIN applied to', P)
