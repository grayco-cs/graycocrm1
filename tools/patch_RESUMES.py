"""patch RESUMES: job applications / résumés e-mailed to GrayCo mailboxes → the Hiring board.
Server: netlify/functions/_lib/resumemail.js (+ mail-all.js, bid-inbox.js background, website-intake.js ?resumes / ?act=resume,
_lib/route.js kind hiring_resume). Here (index.html, idempotent):
  1. patch WEB's application import hands each application to window._gcResumeCand (e-mailed ones: source, position, the
     résumé's file reference, "📄 from e-mail <date>" + the e-mail link; the same e-mail / phone already on the board → skipped)
  2. tools/resumes_tail.js appended once (the hook + Admin → Hiring "📄 Maybe résumés — review").
Usage: python3 tools/patch_RESUMES.py [index.html]"""
import sys, os
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
HERE = os.path.dirname(os.path.abspath(__file__))
MARK = '__GC_PATCH_RESUMES__'
src = open(P, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)

A1 = "          made.push({ id: 'CAND' + a.id.replace(/^WAPP/, '').toLowerCase(), websiteAppId: a.id,"
B1 = "          var _gcRc = ({ id: 'CAND' + a.id.replace(/^WAPP/, '').toLowerCase(), websiteAppId: a.id,"
A2 = ("rating: 0, appliedDate: s(a.at).slice(0, 10) || today(), interviewDate: '', offerAmt: '', experience: a.experience || '', skills: '', portfolio: '', referral: '', createdAt: a.at, updatedAt: nowIso() });\n"
      "          return made;")
B2 = ("rating: 0, appliedDate: s(a.at).slice(0, 10) || today(), interviewDate: '', offerAmt: '', experience: a.experience || '', skills: '', portfolio: '', referral: '', createdAt: a.at, updatedAt: nowIso() });\n"
      "          try { if (typeof W._gcResumeCand === 'function') _gcRc = W._gcResumeCand(a, _gcRc, candidates().concat(made)); } catch (e) {}   /* patch RESUMES: e-mailed applications */\n"
      "          if (_gcRc) made.push(_gcRc);\n"
      "          return made;")
A3 = "    var apps = arr(j && j.apps); appsWaiting = apps.length; paintStrip();\n"
B3 = ("    var apps = arr(j && j.apps); appsWaiting = apps.length; paintStrip();\n"
      "    try { if (typeof W._gcResumeHold === 'function') apps = apps.filter(function(a){ return !W._gcResumeHold(a); }); } catch (e) {}   /* patch RESUMES: e-mailed ones wait until the Hiring list has loaded (the same-person check needs it) */\n")
for a in (A1, A2, A3):
    n = src.count(a)
    assert n == 1, 'anchor found %d times: %r' % (n, a[:80])
src = src.replace(A1, B1).replace(A2, B2).replace(A3, B3)

tail = open(os.path.join(HERE, 'resumes_tail.js'), encoding='utf-8').read()
assert MARK in tail
src = src.rstrip('\n') + '\n' + tail.rstrip('\n') + '\n'
open(P, 'w', encoding='utf-8').write(src)
print('ok')
