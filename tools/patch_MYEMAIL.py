#!/usr/bin/env python3
"""patch MYEMAIL (idempotent): "My email" on the Gmail tab, in the menu and on the phone (tools/myemail_tail.js, word for word; the row in the 💎 Menu: tools/phonefield_tail.js), and the page half of
the one filing rule: files saved from an e-mail (gc_kv "gc_mail_files", netlify/functions/_lib/mailfile.js) are put in the job's Files & Docs by the
same block as the PDFs we send (patch SENTPDF, copy tools/sentpdf_tail.js), read in the same request. Usage: python3 tools/patch_MYEMAIL.py [index.html]"""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
MAIL = r"""function docId(r){ return isMail(r) ? s(r.id) : 'SENTPDF_' + s(r.id); }
/* patch MYEMAIL: a file saved from an e-mail (gc_mail_files, _lib/mailfile.js): the same road, its own words */
function isMail(r){ return /^mf_[0-9a-f]+$/.test(s(r && r.id)); }
function mailOld(r){ var id = docId(r); return docs().filter(function(d){ return d && s(d.id) === id; })[0] || null; }
/* a contract paper from an e-mail never sets a contract amount by itself: it waits (mailWait) until a person says it is the signed one (signOk) */
function mailSign(r){ return r.signOk === true ? { mailWait: false, signed: true, signedAt: s(r.signOkAt) } : { mailWait: s(r.kind) === 'contract' || !!s(r.sign) }; }
function mailNeeds(r){ var o = mailOld(r), g; if (r.gone === true) return !!o && o.archived !== true; if (!o) return !haveDoc(r); g = mailSign(r); return Object.keys(g).some(function(k){ return o[k] !== g[k] && !(g[k] === false && o[k] == null); }); }
function mailDoc(r, p){
  var id = docId(r);
  if (r.gone === true) { if (mailOld(r)) upsertDoc({ id: id, archived: true, archivedWhy: 'Moved to another job' }); return true; }   /* the new job has its own row; nothing is deleted */
  if (mailOld(r)) { upsertDoc(Object.assign({ id: id }, mailSign(r))); return true; }   /* a name or note somebody changed stays */
  var d = { id: id, pid: p.id, projectId: p.id, cat: 'From e-mail', kind: s(r.kind), name: s(r.name) || 'File from e-mail', ref: s(r.ref), sha256: s(r.sha256), type: s(r.type), size: +r.size || 0, uploadedAt: s(r.savedAt) || s(r.at), uploaded: (s(r.savedAt) || s(r.at)).slice(0, 10),
    by: s(r.by), source: 'email', from: s(r.from), mailbox: s(r.mailbox), subject: s(r.subject), sentAt: s(r.at), notes: 'From an e-mail by ' + s(r.from) + ' on ' + day(r.at) + (r.subject ? ': "' + s(r.subject) + '"' : ''), portalShare: false, staffOnly: true, hideSubs: true };
  if (r.priced) d.priced = true; if (s(r.sign)) d.sign = s(r.sign); if (s(r.signFor)) d.signFor = s(r.signFor);
  upsertDoc(Object.assign(d, mailSign(r))); return true;
}"""
S = [
 ("function docId(r){ return 'SENTPDF_' + s(r.id); }", MAIL),
 ("  var p = jobOf(pid); if (!p) return false;\n", "  var p = jobOf(pid); if (!p) return false;\n  if (isMail(r)) return mailDoc(r, p);\n"),
 ("'/rest/v1/gc_kv?select=value&key=eq.gc_sent_pdfs'", "'/rest/v1/gc_kv?select=key,value&key=in.(\"gc_sent_pdfs\",\"gc_mail_files\")' + (force ? '&limit=' + (10 + (S.n = (S.n || 0) + 1) % 900) : '') /* right after a save: a new question, not the answer the page keeps for 2 seconds */"),
 ("      var v = rows[0] ? rows[0].value : []; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } }\n      S.rows = arr(v).filter(", "      var v = []; rows.forEach(function(x){ var y = x && x.value; if (typeof y === 'string') { try { y = JSON.parse(y); } catch (e) { y = []; } } v = v.concat(arr(y)); });\n      S.rows = v.filter("),
 ("  if (S.busy || (!force && Date.now() - S.at < 170000)) return Promise.resolve(S.rows);", "  if (S.busy && force) S.again = true;   /* two files saved right after each other: look once more when this look is done */\n  if (S.busy || (!force && Date.now() - S.at < 170000)) return Promise.resolve(S.rows);"),
 ("      S.busy = false; S.at = Date.now();\n", "      S.busy = false; S.at = Date.now(); if (S.again) { S.again = false; ST(function(){ pull(true); }, 60); }\n"),
 ("if (r.pid && jobOf(r.pid) && !haveDoc(r))", "if (r.pid && jobOf(r.pid) && (isMail(r) ? mailNeeds(r) : !haveDoc(r)))"),
 ("' PDF(s) e-mailed out put in their jobs (patch SENTPDF)'", "' file(s) from e-mail put in their jobs (patch SENTPDF)'"),
 ("function unmatched(){ return S.rows.filter(function(r){ return !(r.pid", "function unmatched(){ return S.rows.filter(function(r){ return !isMail(r) && !(r.pid"),
 ("ST(function(){ pull(true); }, 20000);", "W._gcMailFiles = { pull: pull, list: function(){ return S.rows.filter(isMail); } };\nST(function(){ pull(true); }, 20000);"),
]
def swap(t, where):
    for a, b in S:
        if t.count(a) != 1: sys.exit('MYEMAIL: %s: expected once, found %d: %s' % (where, t.count(a), a[:70]))
        t = t.replace(a, b)
    return t
# the phone's 💎 Menu (patch PHONEFIELD): one more row under Quick, for whoever has a GrayCo mailbox
PF = "run: function(){ raRun('todo'); } }\n];"
PF2 = "run: function(){ raRun('todo'); } },\n  { id: 'mymail', ic: '📧', l: 'My email', ok: function(){ return !!(W._gcMyEmail && W._gcMyEmail.can()); }, run: function(){ W._gcMyEmail.open(); } }   /* patch MYEMAIL */\n];"
def menu(t, where):
    if PF2 in t: return t
    if t.count(PF) != 1: sys.exit('MYEMAIL: %s: the 💎 Menu list: expected once, found %d' % (where, t.count(PF)))
    return t.replace(PF, PF2)
c = open('tools/phonefield_tail.js', encoding='utf-8').read()
if PF2 not in c: open('tools/phonefield_tail.js', 'w', encoding='utf-8').write(menu(c, 'tools/phonefield_tail.js'))
tail = open('tools/myemail_tail.js', encoding='utf-8').read().strip('\n')
c = open('tools/sentpdf_tail.js', encoding='utf-8').read()
if 'patch MYEMAIL' not in c: open('tools/sentpdf_tail.js', 'w', encoding='utf-8').write(swap(c, 'tools/sentpdf_tail.js'))
t = open(P, encoding='utf-8').read(); had = PF2 in t; t = menu(t, P); i = t.find('<script id="gc-patch-myemail">')
if i >= 0:
    e = t.index('</script>', i) + 9
    if had and t[i:e] == tail: print('already patched'); sys.exit(0)
    t = t[:i] + tail + t[e:]; open(P, 'w', encoding='utf-8').write(t); print('updated'); sys.exit(0)
a = t.index('<script>/*__GC_PATCH_SENTPDF__'); z = t.index('</script>', a)
t = t[:a] + swap(t[a:z], P) + t[z:]
open(P, 'w', encoding='utf-8').write(t.rstrip('\n') + '\n' + tail + '\n'); print('ok')
