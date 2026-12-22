#!/usr/bin/env python3
"""patch STATEQUIET (owner 12/22, a phone picture: "trying to upload a receipt says I have to pick state we're bidding in, we shouldn't have to
ever pick that … we should see the state by address on plans or address for jobs, and if it doesn't have it who cares, don't specify state").
The state comes from the job, the address typed, the saved estimate, the lead or the plan. Not known → nothing is said and nothing is asked. The
one notice left (a job in a state we hold no license for) shows only while an estimate is on screen, above the phone's bottom menu.
Upload documents: a slow line never leaves a file on "Reading…". index.html and each block's own file; run twice = already patched."""
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
def rd(f): return open(os.path.join(R, f), encoding='utf-8', newline='').read()
SL, UD = 'tools/statelic_block.js', 'tools/updocs_tail.js'
ID = {SL: 'gc-patch-statelic', UD: 'gc-patch-updocs'}
E = [
 (SL, "  if (!L || !L.warning) return;\n", "  if (!L || !L.warning || L.level === 'unknown') return;   /* patch STATEQUIET: no state on the address = nothing to say */\n  var sd = D.getElementById('ej-state-display'); if (!sd || !sd.offsetParent) return;   /* only while an estimate is on screen — never over another page */\n"),
 (SL, "position:fixed;right:16px;bottom:16px;z-index:2147483000;max-width:360px;background:#FEF3C7;color:#78350F;border:1px solid #D97706", "position:fixed;right:16px;bottom:calc(' + (W.innerWidth < 700 ? 96 : 16) + 'px + env(safe-area-inset-bottom,0px));z-index:2147483000;max-width:360px;background:#FEF3C7;color:#78350F;border:1px solid #D97706"),
 (SL, """  if (!fin) { h = '<span style="color:var(--red,#b91c1c);font-weight:700">⚠ Job state unknown — pick the state the work is in:</span> ' + chips(''); bg = 'rgba(185,28,28,0.06)'; bd = 'var(--red,#b91c1c)'; }\n  else {""",
      """  if (fin) {   /* patch STATEQUIET: not known → the line is not there, nobody is asked to pick */"""),
 (SL, "disp.style.background = bg; disp.style.borderColor = bd;\n  if (!fin) { if (b.job && (b.job.id || s(b.job.address))) staffWarn({ warning: 'Job state unknown on this estimate — pick the state before bidding' }); }\n  else if (L && !L.hasLicense)",
      "disp.style.background = bg; disp.style.borderColor = bd; disp.style.visibility = fin ? '' : 'hidden';\n  if (L && !L.hasLicense)"),
 (SL, "  var det = fromJob.state ? fromJob : fromField, ov", "  var more = fromJob.state || fromField.state ? null : [savedEst(sl), job && job.leadId ? find(crm().leads, job.leadId) : null].map(function(x){ return x ? C.fromAddress(C.addrOf(x)) : null; }).filter(function(r){ return r && r.state; })[0];   /* patch STATEQUIET: the saved estimate's (its plan's) address, the lead's */\n  var det = fromJob.state ? fromJob : more ? { state: more.state, source: more.source || 'address' } : fromField, ov"),
 (SL, 'Unknown → "Job state unknown — pick".', 'Unknown → nothing is said or asked (patch STATEQUIET).'),
 (UD, "/* ── the reader (doc-post", "/* a slow line never holds the page (patch STATEQUIET): after ms go on with what there is */\nfunction within(p, ms, v){ return new Promise(function(ok, no){ later(function(){ ok(v); }, ms); p.then(ok, no); }); }\n/* ── the reader (doc-post"),
 (UD, "    return up.then(function(){ return { ref: m.ref,", "    return within(up, 20000).then(function(){ return { ref: m.ref,"),
 (UD, "    return post('doc-post', { action: 'read', items: [{ ref: it.ref, name: it.name, mime: it.type }] });", "    return within(post('doc-post', { action: 'read', items: [{ ref: it.ref, name: it.name, mime: it.type }] }), 20000, null);"),
]
def sub(t, a, b, where):
    if b in t: return t
    assert t.count(a) == 1, (where, t.count(a), a[:90]); return t.replace(a, b)
t = t0 = rd('index.html'); F = {}
for f, a, b in E:
    i = t.index('<script id="' + ID[f] + '">'); k = t.index('</script>\n', i)   # only inside its own block
    t = t[:i] + sub(t[i:k], a, b, 'index.html ' + f) + t[k:]; F.setdefault(f, rd(f)); F[f] = sub(F[f], a, b, f)
if t != t0: open(os.path.join(R, 'index.html'), 'w', encoding='utf-8', newline='').write(t)
print('STATEQUIET patched' if t != t0 else 'STATEQUIET already patched')
for f, x in F.items():
    if x != rd(f): open(os.path.join(R, f), 'w', encoding='utf-8', newline='').write(x); print(f + ' updated')
