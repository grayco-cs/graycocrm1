#!/usr/bin/env python3
"""patch DAVISBACON — Davis-Bacon / certified payroll (owner 12/23) in the CRM page.

  python3 tools/patch_DAVISBACON.py [index.html]

  1. ✏️ Edit Project: the Davis-Bacon setup (window._gcDavisField, davisbacon-ui.js) after the GC portal field.
  2. The file reader asks window._gcDavisBlob first (certified payroll PDFs: office / admins only, davisbacon-ui.js).
  3. No paperwork, no pay: the Friday list (_gcChecksDue), the sub check run, its Pay now / Paid buttons and "check written" ask _gcDavis
     (payHold / stop). The check-run part (RUN) also goes into its word-for-word copy tools/adppay_block.js.
  + <script src="davisbacon-core.js"> (the rules, shared with the portal and the server) and <script src="davisbacon-ui.js" defer>.
Each hook must match exactly once. Idempotent per step: a second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8', newline='').read()
TAG = '<script src="subreview.js" defer></script>   <!-- patch SUBREVIEW: sub & bid portal decisions (owner 12/14) -->\n'
STEPS = [
 ('window._gcDavisBlob', "  if (!p) return Promise.reject(err('bad', 'not a file reference'));\n  if (sessionBlob.has(ref)) return Promise.resolve(sessionBlob.get(ref));\n",
  "  if (!p) return Promise.reject(err('bad', 'not a file reference'));\n  if (window._gcDavisBlob) { var dvb = window._gcDavisBlob(ref); if (dvb) return dvb; }   /* patch DAVIS: a payroll paper (workers' pay) comes from the server, office / admins only */\n  if (sessionBlob.has(ref)) return Promise.resolve(sessionBlob.get(ref));\n"),
 # (mark that says it is done, find, replace)
 ('window._gcDavisField?', 'window._gcJp2GcField?window._gcJp2GcField(e,re,z,De,R):null/* patch JOBPAGE2 */,',
  'window._gcJp2GcField?window._gcJp2GcField(e,re,z,De,R):null/* patch JOBPAGE2 */,window._gcDavisField?window._gcDavisField(e,re,z,De,R):null/* patch DAVIS */,'),
 ('<script src="davisbacon-ui.js"', TAG, TAG + '<script src="davisbacon-core.js"></script><script src="davisbacon-ui.js" defer></script>   <!-- patch DAVIS: Davis-Bacon / certified payroll (owner 12/23) -->\n'),
]
# the pay lists (index.html only)
STEPS += [
 ('/* patch DAVIS: Friday list', "  var out = { date:day, subs:[], payroll:[], blocked:[], total:0 };\n",
  "  var out = { date:day, subs:[], payroll:[], blocked:[], total:0 };\n  try { if (window._gcDavis && window._gcDavis.loadHolds) await window._gcDavis.loadHolds(); } catch (e) {}   /* patch DAVIS: Friday list — which weeks still need a certified payroll */\n"),
 ('if((s.requireCompliance || c.davis) && !c.ok)', "    if(s.requireCompliance && !c.ok){ row.why=c.note; out.blocked.push(row); return; }\n",
  "    if((s.requireCompliance || c.davis) && !c.ok){ row.why=c.note; row.davis=!!c.davis; out.blocked.push(row); return; }   /* patch DAVIS: + certified payroll, always */\n"),
 ("(r.davis?' <button data-db-stop", "+'<td style=\"'+td+'color:#b45309;font-weight:600;\">'+esc(r.why||'')+'</td>'",
  "+'<td style=\"'+td+'color:#b45309;font-weight:600;\">'+esc(r.why||'')+(r.davis?' <button data-db-stop=\"'+esc(r.id)+'\" style=\"background:#fff;border:1px solid #b45309;color:#92400e;border-radius:6px;padding:3px 8px;font-size:11px;font-weight:700;cursor:pointer;font-family:inherit;\">What is missing</button>':'')+'</td>'"),
 ('window._gcDavis.stop(chk.subInvId)', "      var r = check(chk.subInvId);\n      if (!r.ok) { flag(chk.subInvId, r); var self",
  "      if (window._gcDavis && window._gcDavis.stop && window._gcDavis.stop(chk.subInvId)) return;   /* patch DAVIS: no certified payroll, no check */\n      var r = check(chk.subInvId);\n      if (!r.ok) { flag(chk.subInvId, r); var self"),
]
# the sub check run: index.html and tools/adppay_block.js
RUN = [
 ('_gcDavis.payHold(iv)', "row.why = 'not approved yet'; out.held.push(row); return; }\n",
  "row.why = 'not approved yet'; out.held.push(row); return; }\n    var dvh = typeof window !== 'undefined' && window._gcDavis && window._gcDavis.payHold ? window._gcDavis.payHold(iv) : ''; if (dvh) { row.why = dvh; row.davis = true; out.held.push(row); return; }   /* patch DAVIS: no certified payroll, no pay */\n"),
 ('/* patch DAVIS: check run */', "  var cfg = await loadCfg(), crs = crsOf(crsRaw()), t = today(), dates = subRunDates(crs, cfg, t, 3);\n",
  "  try { if (W._gcDavis && W._gcDavis.loadHolds) await W._gcDavis.loadHolds(); } catch (e) {}   /* patch DAVIS: check run */\n  var cfg = await loadCfg(), crs = crsOf(crsRaw()), t = today(), dates = subRunDates(crs, cfg, t, 3);\n"),
 ("(l.davis ? ' <button data-db-stop", "color:#b45309;\">' + esc(l.why) + '</td></tr>'",
  "color:#b45309;\">' + esc(l.why) + (l.davis ? ' <button data-db-stop=\"' + esc(l.id) + '\" style=\"' + C.btn2 + '\">What is missing</button>' : '') + '</td></tr>'"),
 ('W._gcDavis.stop(id)) return;', "    setInv(id, { status: 'paid', paid: true, paidDate: today(), checkNo: via",
  "    if (W._gcDavis && W._gcDavis.stop && W._gcDavis.stop(id)) return;   /* patch DAVIS */\n    setInv(id, { status: 'paid', paid: true, paidDate: today(), checkNo: via"),
 ('W._gcDavis.stop(iid)) return;', "    if (why.length < 3) { SR.msg = 'Pay now needs a reason.'; SR.bad = true; return renderSubs(body); }\n",
  "    if (W._gcDavis && W._gcDavis.stop && W._gcDavis.stop(iid)) return;   /* patch DAVIS */\n    if (why.length < 3) { SR.msg = 'Pay now needs a reason.'; SR.bad = true; return renderSubs(body); }\n"),
]
STEPS += RUN
# the send screen of an invoice / pay app (index.html only)
STEPS += [
 ('class="_gcDavisSend"', "    (pdf ? '<div style=\"margin-top:6px\"><a class=\"_ap2PvDl\"", "    '<div class=\"_gcDavisSend\"></div>' +   /* patch DAVIS: the certified payroll that goes with it */\n    (pdf ? '<div style=\"margin-top:6px\"><a class=\"_ap2PvDl\""),
 ('window._gcDavis.sendBox(', "  document.body.appendChild(ov);\n  var fr = ov.querySelector('._ap2PvMail');", "  document.body.appendChild(ov);\n  if (window._gcDavis && window._gcDavis.sendBox) window._gcDavis.sendBox(ov.querySelector('._gcDavisSend'), x);   /* patch DAVIS */\n  var fr = ov.querySelector('._ap2PvMail');"),
]
# what a sub typed about the company when signing a payroll fills the blanks of their record in Subs (nothing typed in the CRM is replaced)
STEPS += [
 ("ev.kind === 'contact' && !payrollFill(", "function onSub(sb, ev){ return !!(sb && (Array.isArray(sb.files)", "function payrollFill(sb, d, put){ var n = 0; ['address', 'contact', 'contactTitle'].forEach(function(k){ var v = s(d[k]); if (!v || s(sb[k]) || (k === 'contact' && s(sb.contactName || sb.ownerName)) || (sb._fe && sb._fe[k])) return; n++; if (put) sb[k] = v; }); return n; }   /* patch DAVIS */\nfunction onSub(sb, ev){ return !!(sb && (ev.kind === 'contact' && !payrollFill(sb, ev.data || {}) || Array.isArray(sb.files)"),
 ("payrollFill(x, d, true)", "        } else if (ev.kind === 'scope') {\n          onProj(pid, function(q){\n            var k = rowIndex", "        } else if (ev.kind === 'contact') { if (!alreadyOnSub(ev)) onSub(ev.sub_id, function(x){ payrollFill(x, d, true); });   /* patch DAVIS (owner 12/23): their address / name / title from the certified payroll */\n        } else if (ev.kind === 'scope') {\n          onProj(pid, function(q){\n            var k = rowIndex"),
]
cp = os.path.join(HERE, 'adppay_block.js')
if os.path.exists(cp):
    c0 = c = open(cp, encoding='utf-8', newline='').read()
    for mark, a, b in RUN:
        if mark in c: continue
        assert c.count(a) == 1, ('adppay_block.js', c.count(a), a[:90]); c = c.replace(a, b)
    if c != c0: open(cp, 'w', encoding='utf-8', newline='').write(c); print('adppay_block.js: patched')
done = 0
for mark, a, b in STEPS:
    if mark in src: continue
    n = src.count(a); assert n == 1, ('expected 1, found %d' % n, a[:90])
    src = src.replace(a, b); done += 1
if not done: print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8', newline='').write(src)
print('patched:', done, 'step(s)')
