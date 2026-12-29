#!/usr/bin/env python3
"""patch MKTACTIVE (owner 12/23: "marketing needs to see where our active jobs are so he can go by and get photos etc, make the active jobs be a
TAB IN HIS MARKETING, marketing should be able to see all grayco photos"): two tabs for the Marketing Manager, 📍 Active jobs and 📸 GrayCo Photos
(tools/mktactive_block.js → index.html), and two server calls in soc.js: mm_files (up to 60 picture links at once) and mm_addphoto (his photo on a
job). No money, same whitelist as MMJOBS. Idempotent; a changed block replaces the old one."""
import os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(f): return open(os.path.join(R, f), encoding='utf-8', newline='').read()
def wr(f, t): p = os.path.join(R, f); open(p + '.new', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.new', p)
def ed(t, a, b, what):
    if b in t: return t
    if t.count(a) != 1: sys.exit('MKTACTIVE: anchor %s found %d times' % (what, t.count(a)))
    return t.replace(a, b)
n = 0
t = t0 = rd('index.html')
A = "  { id: 'mmt_todo', ic: '✅', l: 'My To-Do', sec: 'mytodo', also: [] },\n"
t = ed(t, A, A + "  { id: 'mmt_active', ic: '📍', l: 'Active jobs', sec: 'mmactive', also: [] },   /* patch MKTACTIVE (owner 12/23) */\n  { id: 'mmt_photos', ic: '📸', l: 'GrayCo Photos', sec: 'mmphotos', also: [] },\n", 'tabs')
t = ed(t, "'Marketing Manager': ['marketing', 'mmt_todo', 'mmt_leads',", "'Marketing Manager': ['marketing', 'mmt_todo', 'mmt_active', 'mmt_photos', 'mmt_leads',", 'menu')
t = ed(t, 'case"mmt_team":case"mmt_ideas":', 'case"mmt_team":case"mmt_active":case"mmt_photos":case"mmt_ideas":', 'router')
t = ed(t, "  mkt:    { tiles: ['marketing', 'photos', 'msgs', 'todo'], sections: ['approvals', 'todos'] },", "  mkt:    { tiles: ['mkactive', 'photos', 'marketing', 'msgs'], sections: ['approvals', 'todos'] },   /* patch MKTACTIVE: his active jobs first; his To-Do is in Marketing */", 'home tiles')
t = ed(t, "marketing: ['📣', 'Marketing', ''], viewas:", "marketing: ['📣', 'Marketing', ''], mkactive: ['📍', 'Active jobs', ''], viewas:", 'tile')
t = ed(t, "  if (k === 'marketing') { closeHome(); if (W._setView) W._setView('marketing'); return; }\n", "  if (k === 'marketing') { closeHome(); if (W._setView) W._setView('marketing'); return; }\n  if (k === 'mkactive') { closeHome(); if (W._setView) W._setView('mmt_active'); return; }   /* patch MKTACTIVE */\n", 'tile tap')
t = ed(t, "    if (k === 'jobs') { W.__gcFhAll = true;", "    if (k === 'jobs' && rk() === 'mkt') { closeHome(); if (W._setView) W._setView('mmt_active'); return; }   /* patch MKTACTIVE */\n    if (k === 'jobs') { W.__gcFhAll = true;", 'bar')
t = ed(t, "'.gmt-btn{background:' + B.navy + ';color:#fff;border:none;border-radius:8px;padding:9px 14px;", "'.gmt-btn{background:#15803d;color:#fff;border:1px solid transparent;border-radius:8px;min-height:40px;padding:9px 14px;", 'buttons: green, same height')
t = ed(t, "    if (k === 'photos') { openPhotos(); return; }   /* patch FIELDPORTAL", "    if (k === 'photos' && rk() === 'mkt') { closeHome(); if (W._setView) W._setView('mmt_photos'); return; }   /* patch MKTACTIVE: every GrayCo photo */\n    if (k === 'photos') { openPhotos(); return; }   /* patch FIELDPORTAL", 'bar photos')
blk = rd('tools/mktactive_block.js').strip('\n')
m = re.search(r'<script id="gc-patch-mktactive">.*?</script>', t, re.S)
if m: t = t[:m.start()] + blk + t[m.end():]
else: t = ed(t, '<script id="gc-patch-enviro">', blk + '\n<script id="gc-patch-enviro">', 'block')
if t != t0: wr('index.html', t); n += 1
if 'patch MKTPHOTOS' in rd('netlify/functions/soc.js'):   # patch MKTPHOTOS took over the server part
    print('MKTACTIVE:', 'patched %d files' % n if n else 'already patched'); sys.exit(0)
t = t0 = rd('netlify/functions/soc.js')
A = "  if (op === 'mm_file') {\n"
t = ed(t, A, """  if (op === 'mm_files') {   /* patch MKTACTIVE: up to 60 picture links in one call */
    const want = (Array.isArray(body.refs) ? body.refs : []).map(String).slice(0, 60); const data = await M.crmData(['projects', 'gc_photos', 'gc_deleted_projects']), okRefs = MM.photoRefs(data), urls = {};
    await Promise.all(want.filter(function(r){ return okRefs[r]; }).map(async function(r){ const u = await M.signRef(r, 3600); if (u) urls[r] = u; }));
    return reply(200, headers, { ok: true, urls: urls });
  }
  if (op === 'mm_addphoto') { const a = await MM.addPhoto({ M: M, core: require('./portal.js')._core }, body, who); return reply(a.status, headers, a.out); }   /* patch MKTACTIVE: his photo goes on that job's GrayCo Photos */
""" + A, 'soc')
if t != t0: wr('netlify/functions/soc.js', t); n += 1
t = t0 = rd('netlify/functions/_lib/mm.js')
A = "function teamSchedule(data, fromYmd, toYmd){\n"
t = ed(t, A, """/* patch MKTACTIVE: the files behind the job photos he may see */
function photoRefs(data){ const set = {}; photosAll(data).forEach(function(p){ set[p.ref] = 1; if (p.thumbRef) set[p.thumbRef] = 1; }); return set; }
/* patch MKTACTIVE: a photo he took on a job → the job's GrayCo Photos (not shared with the customer until someone shares it) */
async function addPhoto(dep, body, who){
  const bad = function(st, e){ return { status: st, out: { ok: false, error: e } }; };
  const jid = s(body.jobId), data = await dep.M.crmData(['projects', 'gc_deleted_projects']);
  if (!jobsFull(data).some(function(j){ return j.id === jid; })) return bad(404, 'That job is not here any more.');
  const m = /^data:(image\\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(body.dataUrl || '')); if (!m) return bad(400, 'A picture, please.');
  const buf = Buffer.from(m[2], 'base64'); if (!buf.length || buf.length > 4.5 * 1024 * 1024) return bad(413, 'That picture is too big.');
  const hash = require('crypto').createHash('sha256').update(buf).digest('hex'), name = hash + '.' + m[1].split('/')[1].replace('jpeg', 'jpg');
  const sb = s(process.env.SUPABASE_URL).replace(/\\/$/, ''), k = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const r = await fetch(sb + '/storage/v1/object/crm-files/' + name, { method: 'POST', headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': m[1], 'x-upsert': 'true' }, body: buf });
  if (!r.ok) return bad(502, 'Not saved, try again.');
  const rec = { id: 'mkp_' + jid.replace(/[^A-Za-z0-9]/g, '').slice(-20) + '_' + hash.slice(0, 16), jobId: jid, ref: 'sb:crm-files/' + name, tag: '', shared: false, at: new Date().toISOString(), by: s(who.name || who.email), source: 'marketing' };
  const has = function(l){ return arr(l).some(function(x){ return x && x.id === rec.id; }); };
  const w = await dep.core.kvListUpdate('gc_photos', function(l){ return has(l) ? null : { list: arr(l).concat([rec]), check: has }; });
  if (w && w.ok === false) return bad(502, 'Not saved, try again.');
  return { status: 200, out: { ok: true, photo: photosAll({ projects: data.projects, gc_deleted_projects: data.gc_deleted_projects, gc_photos: [rec] })[0] } };
}
""" + A, 'mm')
t = ed(t, 'module.exports = { jobsFull, photosAll,', 'module.exports = { photoRefs, addPhoto, jobsFull, photosAll,', 'exports')
if t != t0: wr('netlify/functions/_lib/mm.js', t); n += 1
print('MKTACTIVE:', 'patched %d files' % n if n else 'already patched')
