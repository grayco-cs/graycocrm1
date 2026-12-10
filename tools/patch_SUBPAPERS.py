#!/usr/bin/env python3
"""Idempotent patch SUBPAPERS (owner 12/10): the papers a job needs reach the sub's GrayCo Portal by themselves.
index.html only (the server side is in netlify/functions: _lib/lien.js, _lib/subsign.js, portal-access.js, doc-post.js, portal-app.js):
- The field 📄 Sub Agreement: after the PDF is made it goes to the sub's portal to e-sign (window._gcSubPapers.postAgreement →
  doc-post sign-post, kind sub_agreement, portal only). The "Text it to …?" confirm (and its sms: jump) is removed.
- A sub added to a job (gc:sub-added) → a sub agreement draft waiting on the PM's ✅ Approvals (runtime: tools/subpapers_tail.js).
- The sub-portal filing (s-sync): a signed yearly safety acknowledgment (gc_sub_event 'safety_ack') goes on the sub record
  (sub.safetyAck + safetyAckLog + the signed copy) — 🦺 Safety docs then shows it done.
- 📝 Sub lien waivers (window._gcLien): commercial jobs are ON by default from comSince (closeout line + the job's checkbox; a commercial
  job turned off stays off); the new 'posted' status (an unconditional waiver in their portal).
Console: window._gcSubPapers.state()"""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_SUBPAPERS__'
if MARK in t:
    print('SUBPAPERS: already patched'); sys.exit(0)
assert '__GC_PATCH_SUBJOB__' in t and '__GC_PATCH_SUBJOBS__' in t, 'SUBPAPERS needs patches SUBJOB / SUBJOBS first'
assert "ev.push(['gc:sub-added', { pid: pid, sub: k }])" in t, 'SUBPAPERS: the event bus gc:sub-added is missing'

def once(old, new):
    global t
    n = t.count(old); assert n == 1, ('SUBPAPERS anchor', n, old[:110]); t = t.replace(old, new)

# 1. the field Sub Agreement: no "Text it to …?" confirm — the PDF goes to the sub's portal to e-sign
once("""        // offer to text it
        setTimeout(function(){
          if(subContact && /[0-9]/.test(subContact) && confirm('Agreement PDF downloaded. Text it to '+subName+'? (attach the downloaded PDF in your message)')){
            var msg='Hi '+subName+', attached is the GrayCo subcontractor agreement for '+(job.name||'the job')+' \\u2014 '+money(price)+'. Please review, sign, and send back. Thank you!';
            window.location.href='sms:'+subContact.replace(/[^0-9+]/g,'')+(/(iPhone|iPad|Macintosh)/.test(navigator.userAgent)?'&':'?')+'body='+encodeURIComponent(msg);
          }
        }, 400);
""", """        /* patch SUBPAPERS (owner 12/10): the agreement goes to the sub's GrayCo Portal to e-sign (doc-post sign-post, kind sub_agreement,
           portal only) — the old "Text it to …?" confirm is gone */
        try { if(window._gcSubPapers) window._gcSubPapers.postAgreement(job, subName, doc, price); } catch(e){ try { console.warn('[GC SUBPAPERS]', e); } catch(_){} }
""")

# 2. the sub-portal filing: the yearly safety acknowledgment signed in the portal → the sub record
once("""        } else if (ev.kind === 'lang') {
          if (!alreadyOnSub(ev)) onSub(ev.sub_id, function(x){ x.lang = d.lang === 'es' ? 'es' : 'en'; });
""", """        } else if (ev.kind === 'safety_ack') {   /* patch SUBPAPERS: the yearly 🦺 safety acknowledgment, e-signed in the portal → sub.safetyAck */
          if (!alreadyOnSub(ev)) onSub(ev.sub_id, function(x){
            var rec = { at: s(d.at) || ev.created_at, signer: s(d.signer), by: nm + ' (sub portal)', year: Number(d.year) || Number(s(d.at).slice(0, 4)) || undefined, via: 'portal', ref: s(d.ref), subSignId: s(d.subSignId) };
            if (!x.safetyAck || !x.safetyAck.at || s(x.safetyAck.at) < rec.at) x.safetyAck = rec;
            x.safetyAckLog = (Array.isArray(x.safetyAckLog) ? x.safetyAckLog : []).concat([rec]);
            x.files = (Array.isArray(x.files) ? x.files : []).concat([{ id: 'SPF_' + ev.id, ref: s(d.ref), name: 'Signed safety acknowledgment ' + (rec.year || '') + '.pdf', type: 'application/pdf', kind: 'safety_ack', date: s(rec.at).slice(0, 10), source: 'sub-portal' }])
              .filter(function(f, i, a){ return a.findIndex(function(o){ return o && f && o.id === f.id; }) === i; });
          });
        } else if (ev.kind === 'lang') {
          if (!alreadyOnSub(ev)) onSub(ev.sub_id, function(x){ x.lang = d.lang === 'es' ? 'es' : 'en'; });
""")

# 3. 📝 Sub lien waivers: commercial jobs on by default (from comSince), a commercial job turned off stays off; the 'posted' status
once("""function onFor(subId, name, pid){ var st = S.settings || {}; return !!((st.jobs || {})[s(pid)] || (st.subs || {})[subKey(subId, name)] || (name && (st.subs || {})[subKey('', name)])); }
""", """function onFor(subId, name, pid){ var st = S.settings || {}; return !!((st.jobs || {})[s(pid)] || (st.subs || {})[subKey(subId, name)] || (name && (st.subs || {})[subKey('', name)])); }
/* patch SUBPAPERS: a commercial job is ON by default from settings.comSince (the server's start stamp) — never for one closed before it */
function comOn(pid){
  var st = S.settings || {}, p = arr(crm().projects).filter(function(x){ return x && s(x.id) === s(pid); })[0];
  if (!st.comSince || !p || !(p.isCommercial === true || p.commercial === true) || (st.jobsOff || {})[s(pid)]) return false;
  var c = s(p.completedAt || p.completionDate || p.closeoutAt || p.substantialAt);
  return !c || (c.length > 10 && isFinite(Date.parse(c)) ? Date.parse(c) > Date.parse(st.comSince) : c.slice(0, 10) > s(st.comSince).slice(0, 10));
}
""")
once("""var LABEL = { 'new': 'not sent yet',""", """var LABEL = { posted: 'in their portal to sign (no e-mail)', 'new': 'not sent yet',""")
once("""if (!onFor(b.subId, b.sub, pid)) return; on = true;""", """if (!onFor(b.subId, b.sub, pid) && !comOn(pid)) return; on = true;""")
once("""  var jobOn = !!((S.settings.jobs || {})[s(p.id)]);""", """  var jobOn = !!((S.settings.jobs || {})[s(p.id)]) || comOn(p.id);   /* patch SUBPAPERS */""")
once("""'<b>📝 Sub lien waivers</b> <span style="color:#475569">— optional; off unless you turn it on</span>'""",
     """'<b>📝 Sub lien waivers</b> <span style="color:#475569">' + (comOn(p.id) ? '— on by default for commercial jobs (untick to turn off)' : '— optional; off unless you turn it on') + '</span>'""")

# 4. the runtime (gc:sub-added → the agreement draft; the field agreement → the portal)
tail = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'subpapers_tail.js'), encoding='utf-8').read()
assert '</script>' not in tail and MARK in tail
t = t.rstrip('\n') + '\n<script>\n' + tail + '</script>\n'
assert t.count(MARK) == 1
open(p, 'w', encoding='utf-8').write(t)
print('SUBPAPERS: patched')
