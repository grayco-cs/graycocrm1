#!/usr/bin/env python3
"""patch MKTPHOTOS (owner 12/28: "Marketing should be able to see all our photos for all jobs active and completed").
His GrayCo Photos shows the photos an admin has there: GrayCo photos, the first visit's (filed under the lead), CompanyCam (our copy, else
their link), marked-up pictures; All / Active / Completed. Server: netlify/functions/_lib/mmphotos.js (new file), soc.js, mm.js, referral.js.
Page: tools/mktactive_block.js (word for word in index.html), the Jobs & photos block, the referral page's background question.
Run it again: "already patched"."""
import os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(f): return open(os.path.join(R, f), encoding='utf-8', newline='').read()
def wr(f, t): p = os.path.join(R, f); open(p + '.new', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.new', p)
def ed(t, a, b, what):
    if b in t: return t
    if t.count(a) != 1: sys.exit('MKTPHOTOS: anchor %s found %d times' % (what, t.count(a)))
    return t.replace(a, b)
n = 0
def save(f, t0, t):
    global n
    if t != t0: wr(f, t); n += 1

# ── soc.js ──
f = 'netlify/functions/soc.js'; t = t0 = rd(f)
t = ed(t, "  if (op === 'mm_jobsfull') { const data = await M.crmData(['projects', 'gc_photos', 'gc_deleted_projects']); return reply(200, headers, { ok: true, jobs: MM.jobsFull(data), photos: MM.photosAll(data) }); }   /* MMJOBS */\n",
  "  if (PHOTO_OPS[op]) return await mmPhotoOps(op, body, who, headers);   /* patch MKTPHOTOS: every photo of every job, as an admin has them in GrayCo Photos (+ MMJOBS, MKTACTIVE) */\n", 'jobsfull')
a = t.find("  if (op === 'mm_files') {   /* patch MKTACTIVE"); z = t.find("  if (op === 'mm_file') {\n")
if a >= 0 and z > a: t = t[:a] + t[z:]
t = ed(t, "const data = await M.crmData(['projects', 'gc_photos', 'gc_deleted_projects']), doc = await M.readDoc();\n    let testi = [];", "const data = await M.crmData(['projects', 'gc_photos', 'gc_deleted_projects']), doc = await M.readDoc(), ix = await require('./_lib/mmphotos.js').index().catch(function(){ return { refs: {} }; });\n    let testi = [];", 'mm_file read')
t = ed(t, "    if (!MM.allowedRefs(data, doc, Array.isArray(testi) ? testi : (testi.list || []))[ref])", "    if (!ix.refs[ref] /* patch MKTPHOTOS */ && !MM.allowedRefs(data, doc, Array.isArray(testi) ? testi : (testi.list || []))[ref])", 'mm_file check')
if 'mm_editphoto' not in t:   # patch MKTADDPHOTO took over these lines
  t = ed(t, "async function mmOps(op, body, who, headers){\n", """/* patch MKTPHOTOS: the job photos (looking, and adding his own). The only calls an employee whose position is Marketing Manager gets too. */
const PHOTO_OPS = { mm_photos: 1, mm_files: 1, mm_jobsfull: 1, mm_addphoto: 1 };
async function mmPhotoOps(op, body, who, headers){
  const PH = require('./_lib/mmphotos.js');
  if (op === 'mm_addphoto') { const a = await MM.addPhoto({ M: M, core: require('./portal.js')._core }, body, who); return reply(a.status, headers, a.out); }   /* patch MKTACTIVE: his photo goes on that job's GrayCo Photos */
  return reply(200, headers, await (op === 'mm_photos' ? PH.list(M, body) : op === 'mm_files' ? PH.files(M, body) : PH.jobsFull(M, body)));
}
async function mmOps(op, body, who, headers){
""", 'ops')
t = ed(t, "  if (who.marketing) { try { return await mmOps(op, body, who, headers); }", "  if (PHOTO_OPS[op] && !who.marketing && !office && await MM.isPosition(who, data.users)) { try { return await mmPhotoOps(op, body, who, headers); } catch (e) { return reply(500, headers, { ok: false, error: 'Marketing hit a problem: ' + String(e && e.message || e).slice(0, 160) }); } }   /* patch MKTPHOTOS: an employee whose position is Marketing Manager */\n  if (who.marketing) { try { return await mmOps(op, body, who, headers); }", 'position')
save(f, t0, t)

# ── mm.js ──
f = 'netlify/functions/_lib/mm.js'; t = t0 = rd(f)
t = ed(t, "/* patch MKTCONNECT: is this e-mail an active admin right now?", """/* patch MKTPHOTOS: the other way he can be set up — an active employee whose position on the people list is Marketing Manager (every row of
   his that is still here says so). Never an admin, the office or a sign-in with another profile. By position, never by a name. */
async function isPosition(who, users){
  if (!who || !who.ok || who.marketing || low(who.role || 'staff') !== 'staff') return false;
  const mine = arr(users).filter(function(u){ return u && low(u.email) === low(who.email) && !(u.departed || u.deleted || u.tombstoned || u.active === false || /^(inactive|disabled|terminated|offboarded)$/i.test(s(u.status))); });
  if (!mine.length || !mine.every(function(u){ return /^marketing manager$/i.test(s(u.role)); })) return false;
  const O = require('./office-access.js'), row = await O.staffRow(low(who.email));
  return !!row && row.active !== false && low(row.role || 'staff') === 'staff' && !s(row.profile) && !require('./staff-role.js').isAdmin({ ok: true, email: who.email, role: row.role });
}
/* patch MKTCONNECT: is this e-mail an active admin right now?""", 'position')
t = ed(t, 'module.exports = { isAdminNow: isAdminNow,', 'module.exports = { isPosition: isPosition, isAdminNow: isAdminNow,', 'exports')
save(f, t0, t)

# ── referral.js ──
f = 'netlify/functions/referral.js'; t = t0 = rd(f)
t = ed(t, "  if (who.marketing) {\n    if (m === 'GET' && qs.list === '1') return", "  if (who.marketing) {\n    if (m === 'GET' && qs.pending === '1') return J(event, 200, { ok: true, cards: [] });   /* patch MKTPHOTOS: a page left open from before asks this in the background; putting a credit on an invoice is never his */\n    if (m === 'GET' && qs.list === '1') return", 'pending')
t = ed(t, "    if (m === 'GET' && qs.list === '1') { if (!office) return J(event, 403,", "    if (m === 'GET' && qs.list === '1') { if (!office && await require('./_lib/mm.js').isPosition(who, await require('./_lib/office-access.js').people())) return J(event, 200, require('./_lib/mm.js').redact(mmView(Object.assign({ ok: true, admin: false, readOnly: true }, await R.overview()))));   /* patch MKTPHOTOS: an employee whose position is Marketing Manager: the same read-only list */\n      if (!office) return J(event, 403,", 'list')
save(f, t0, t)

# ── index.html ──
f = 'index.html'; t = t0 = rd(f)
t = ed(t, "  if (applying || !W.__GC_AUTH__) return Promise.resolve(0);\n", "  if (applying || !W.__GC_AUTH__) return Promise.resolve(0);\n  try { if (typeof W._gcIsMM === 'function' && W._gcIsMM()) return Promise.resolve(0); } catch (e) {}   /* patch MKTPHOTOS: a credit on an invoice is never his: do not ask */\n", 'referral page')
blk = rd('tools/mktactive_block.js').strip('\n')
m = re.search(r'<script id="gc-patch-mktactive">.*?</script>', t, re.S)
if not m: sys.exit('MKTPHOTOS: run patch_MKTACTIVE.py first')
t = t[:m.start()] + blk + t[m.end():]
# the phone: about a second after it opens, Home was put back over the page he had just tapped (Photos, Active jobs), which stayed hidden behind it
t = ed(t, "function closeHome(){ var el = D.getElementById('_gcJobPick'); if (el && el.classList.contains('gc-fh')) el.remove(); }", "function closeHome(){ var el = D.getElementById('_gcJobPick'); if (el && el.classList.contains('gc-fh')) { el.remove(); W.__gcFhLeft = Date.now(); } }   /* patch MKTPHOTOS: a page was picked */", 'phone home closed')
t = ed(t, "  setInterval(function(){ var f=isField(); if(f&&!_was){ injectCSS(); buildTabs(); setTimeout(function(){ if(", "  setInterval(function(){ var f=isField(); if(f&&!_was){ injectCSS(); buildTabs(); setTimeout(function(){ if(Date.now()-(window.__gcFhLeft||0)<15000) return; /* patch MKTPHOTOS: not over a page just picked on Home */ if(", 'phone home again')
t = ed(t, "/*FVH2*/ if(document.getElementById('_gcJobPick')||", "/*FVH2*/ if(Date.now()-(window.__gcFhLeft||0)<15000) return; /* patch MKTPHOTOS: a page was just picked on the phone's Home: stay in the app */ if(document.getElementById('_gcJobPick')||", 'phone stays in the app')
# the Jobs & photos page: how many photos + the cover come with the jobs, a job's pictures from the same list
i = t.index('<script id="gc-patch-mmjobs">'); e = t.index('</script>', i); b = t[i:e]
b = ed(b, "function ensure(){ if (!isMM()) return; [['mmjobs',", "function mine(){ try { return isMM() || !!(W._gcMktActive && W._gcMktActive.mine()); } catch (e) { return false; } }   /* patch MKTPHOTOS: or an employee whose position is Marketing Manager (the jobs, not the team schedule) */\nfunction ensure(){ if (!mine()) return; [['mmjobs',", 'mmjobs who')
b = ed(b, "'Where the team is: the job schedule this week and next']].forEach(function(x){ if (!SECS", "'Where the team is: the job schedule this week and next']].slice(0, isMM() ? 2 : 1).forEach(function(x){ if (!SECS", 'mmjobs tabs')
b = ed(b, "load('jobs', 'mm_jobsfull'); nST(fill, 50);", "load('jobs', 'mm_jobsfull', { slim: 2 });", 'mmjobs load')
b = ed(b, "var jobs = arr(c.j.jobs), photos = arr(c.j.photos), q = s(ST.q).toLowerCase();\n  var byJob = {}; photos.forEach(function(p){ (byJob[p.jobId] = byJob[p.jobId] || []).push(p); });\n", "var jobs = arr(c.j.jobs), PH = c.j.ph || {}, q = s(ST.q).toLowerCase();   /* patch MKTPHOTOS: { job: [how many, newest day, newest, newest after] } */\n", 'mmjobs photos')
b = ed(b, "if (j) { var ph = arr(byJob[j.id]).sort(function(a, b){ return s(a.at) < s(b.at) ? 1 : -1; });\n", "if (j) { var ph = PH[j.id] || [0];\n", 'mmjobs one')
a = b.find("📸 Photos (' + ph.length + ')</h3>' + ("); z = b.find("'<div class=\"gmt-muted\">No photos yet.</div>') + '</div>'; }", a)
if a >= 0 and z > a: b = b[:a] + "📸 Photos (' + ph[0] + ')</h3>' + (ph[0] ? W._gcMktActive.jobPhotos(j.id) : " + b[z:]
b = ed(b, "var ph = arr(byJob[j.id]), cov = ph.filter(function(p){ return /after/i.test(p.tag); })[0] || ph[0];", "var ph = PH[j.id] || [0], cov = ph[3] || ph[2];", 'mmjobs cover')
b = ed(b, "(cov ? img(cov.thumbRef || cov.ref, j.name) :", "(cov ? W._gcMktActive.cover(cov, j.name) :", 'mmjobs cover img')
b = ed(b, "ph.length ? '📸 ' + ph.length : ''", "ph[0] ? '📸 ' + ph[0] : ''", 'mmjobs count')
for old in ["function img(ref, alt){", "function fill(){ try { Array.prototype"]:   # not used any more
    k = b.find(old)
    if k >= 0: b = b[:k] + b[b.index('\n', k) + 1:]
b = ed(b, "every photo (picture links signed one at a time)", "every photo (patch MKTPHOTOS: from the MKTACTIVE block's list)", 'mmjobs note')
t = t[:i] + b + t[e:]
save(f, t0, t)
print('MKTPHOTOS:', 'patched %d files' % n if n else 'already patched')
