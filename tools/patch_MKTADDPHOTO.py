#!/usr/bin/env python3
"""patch MKTADDPHOTO (owner 12/28: "Marketing can upload their photos into our Grayco photos too").
Server: netlify/functions/_lib/mktadd.js (new file, by hand) takes over mm.js addPhoto and gives soc.js mm_editphoto / mm_delphoto; the album
"GrayCo in general" (jobId gc_general) in his list; the readers that show photos by themselves (website, welcome text) leave a marketing upload out.
index.html: his page (tools/mktactive_block.js, word for word), the album in the GrayCo Photos app, deleted photos in Recently deleted
(tools/keepdel.js, word for word). Idempotent."""
import os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(f): return open(os.path.join(R, f), encoding='utf-8', newline='').read()
def wr(f, t): p = os.path.join(R, f); open(p + '.new', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.new', p)
def ed(t, a, b, what):
    if b in t: return t
    if t.count(a) != 1: sys.exit('MKTADDPHOTO: anchor %s found %d times' % (what, t.count(a)))
    return t.replace(a, b)
n = 0
def save(f, t0, t):
    global n
    if t != t0: wr(f, t); n += 1
FN = 'netlify/functions/'
# ── his calls ──
f = FN + '_lib/mm.js'; t = t0 = rd(f)
i = t.find("async function addPhoto(dep, body, who){\n")
if i >= 0: t = t[:i] + "function addPhoto(dep, body, who){ return require('./mktadd.js').add(dep, body, who); }   /* patch MKTADDPHOTO: one photo once, who and when, never outside by itself */\n" + t[t.index("\n}\n", i) + 3:]
t = ed(t, "&& ok[s(r.jobId)] && s(r.ref) && s(r.tag) !== 'Damage'; })", "&& (ok[s(r.jobId)] || MA.isGeneral(r)) && s(r.ref) && s(r.tag) !== 'Damage'; })   /* patch MKTADDPHOTO: + his own pictures of these jobs, and the ones without a job */", 'post picker')
t = ed(t, "function photos(data, doc){\n", "function photos(data, doc){\n  const MA = require('./mktadd.js');\n", 'post picker module')
save(f, t0, t)
f = FN + 'soc.js'; t = t0 = rd(f)
t = ed(t, "const PHOTO_OPS = { mm_photos: 1, mm_files: 1, mm_jobsfull: 1, mm_addphoto: 1 };", "const PHOTO_OPS = { mm_photos: 1, mm_files: 1, mm_jobsfull: 1, mm_addphoto: 1, mm_editphoto: 1, mm_delphoto: 1 };", 'ops')
A = "his photo goes on that job's GrayCo Photos */\n"
t = ed(t, A, A + "  if (op === 'mm_editphoto' || op === 'mm_delphoto') { const a = await require('./_lib/mktadd.js')[op === 'mm_delphoto' ? 'remove' : 'edit']({ M: M, core: require('./portal.js')._core }, body, who); return reply(a.status, headers, a.out); }   /* patch MKTADDPHOTO: his own ones only */\n", 'edit')
t = ed(t, "op === 'mm_photos' ? PH.list(M, body) :", "op === 'mm_photos' ? PH.list(M, body, who) :", 'list who')
save(f, t0, t)
f = FN + '_lib/mmphotos.js'; t = t0 = rd(f)
t = ed(t, "const SEC = { all: 1, active: 1, done: 1 };", "const SEC = { all: 1, active: 1, done: 1 }, MA = require('./mktadd.js');   /* patch MKTADDPHOTO: + the album without a job, and which ones are his */", 'module')
t = ed(t, "find: low([name, mask(j.client), address, j.type, j.po, j.pm].join(' ')) }); });\n  return out;", "find: low([name, mask(j.client), address, j.type, j.po, j.pm].join(' ')) }); });\n  out.push({ id: MA.GENERAL, name: MA.GENERAL_NAME, address: '', sec: '', leads: [], cc: [], find: 'grayco in general marketing team office trucks events' });   /* patch MKTADDPHOTO */\n  return out;", 'album')
t = ed(t, "why: !big.length && !s(r.thumbRef) ? 'phone' : r.qArchive ? 'away' : '' }); });", "why: !big.length && !s(r.thumbRef) ? 'phone' : r.qArchive ? 'away' : '', own: r.source === 'marketing' ? { source: r.source, byKey: s(r.byKey), by: s(r.by) } : null, shown: r.shared === true }); });", 'whose')
t = ed(t, "async function list(M, b){", "async function list(M, b, who){", 'list')
t = ed(t, "if (p.why) o.why = p.why; return o;", "if (p.why) o.why = p.why; if (p.own && MA.mine(p.own, who)) { o.mine = true; if (p.shown) o.shown = true; } return o;", 'mine')
t = ed(t, "return { ok: true, total: L.length, counts: c,", "const gi = ix.at[MA.GENERAL], gen = one ? 0 : ix.photos.filter(function(p){ return p.jobs.indexOf(gi) >= 0; }).length;\n  return { ok: true, gen: gen, total: L.length, counts: c,", 'album count')
save(f, t0, t)
# ── who shows photos by themselves ──
f = FN + '_lib/soc.js'; t = t0 = rd(f)
t = ed(t, "s(r.jobId) === s(pid) && s(r.ref) && r.shared !== false && s(r.tag) !== 'Damage'; })", "s(r.jobId) === s(pid) && s(r.ref) && require('./mktadd.js').forPosts(r) /* patch MKTADDPHOTO */ && s(r.tag) !== 'Damage'; })", 'week plan')
save(f, t0, t)
f = FN + '_lib/mkt2.js'; t = t0 = rd(f)
t = ed(t, "if (!p || r.deleted === true || !s(r.ref) || /damage/i.test(s(r.tag))) continue;", "if (!p || r.deleted === true || !s(r.ref) || /damage/i.test(s(r.tag)) || (r.source === 'marketing' && r.shared !== true)) continue;   /* patch MKTADDPHOTO: a marketing upload is not on the website by itself */", 'website')
save(f, t0, t)
f = FN + '_lib/welcome.js'; t = t0 = rd(f)
t = ed(t, "|| s(ph.source) === 'ccflag' || (ph.shared === false", "|| s(ph.source) === 'ccflag' || s(ph.source) === 'marketing' /* patch MKTADDPHOTO: no text because of a marketing picture */ || (ph.shared === false", 'welcome')
t = ed(t, "module.exports = { dropBefore,", "module.exports = { eventOf, dropBefore,", 'welcome export')
save(f, t0, t)
f = FN + '_lib/postcal.js'; t = t0 = rd(f)
t = ed(t, "  if (/^https:/.test(ref) || arr(P.data.gc_photos).some(", "  const gen = arr(P.data.gc_photos).filter(function(q){ return q && q.deleted !== true && s(q.ref) === ref; }); if (gen.length && gen.every(function(q){ return require('./mktadd.js').isGeneral(q) && require('./mktadd.js').forPosts(q); })) return { ok: true, f: { photoRef: ref, thumbRef: s(gen[0].thumbRef) || ref, photoId: s(gen[0].id), picJob: '', picWhat: 'GrayCo in general', photoRefs: [] } };   /* patch MKTADDPHOTO: his picture without a job */\n  if (/^https:/.test(ref) || arr(P.data.gc_photos).some(", 'post calendar')
t = ed(t, "module.exports = { op: op,", "module.exports = { pictureFor: pictureFor, op: op,", 'post calendar export')
save(f, t0, t)
# the writers of the photo list save over the version they read: patch PHOTOSAFE (_lib/photolist.js)
f = FN + 'sub-photos.js'; t = t0 = rd(f)
t = ed(t, "uploadForSub: uploadForSub, jobPhotos: jobPhotos,\n", "uploadForSub: uploadForSub, jobPhotos: jobPhotos, addRecord: addRecord,\n", 'addRecord for the test')
save(f, t0, t)
# ── index.html ──
f = 'index.html'; t = t0 = rd(f)
for tag, src in (('gc-patch-mktactive', 'tools/mktactive_block.js'), ('gc-patch-keepdel', 'tools/keepdel.js')):
    m = re.search(r'<script id="' + tag + r'">.*?</script>', t, re.S)
    if not m: sys.exit('MKTADDPHOTO: block ' + tag + ' is not in index.html')
    b = rd(src).strip('\n'); t = t[:m.start()] + (b if b.startswith('<script') else '<script id="' + tag + '">\n' + b + '\n</script>') + t[m.end():]
# the album in the GrayCo Photos app (who sees every job there sees it; no job count, no section, no camera, no portal)
t = ed(t, "var itemsMap = null, itemsMapOf = null;\nfunction itemById(id){ id = String(id);", """var itemsMap = null, itemsMapOf = null;
/* patch MKTADDPHOTO: the marketing pictures without a job. Not in items(): every list and count of jobs stays as it is */
var GEN_ID = 'gc_general', GEN_ITEM = { id: GEN_ID, kind: 'album', name: 'GrayCo in general', address: 'Team, office, trucks, events. Added by marketing', client: '', pm: '', po: '', section: 'General', status: 'Not tied to a job', ccId: '', ccIds: [], leadIds: [], created: '', raw: {} };
function genPhotos(){ return pmSeesAll() ? visiblePhotos(GEN_ID) : []; }
function genCard(d, q){ if (q && 'grayco in general marketing team office trucks events'.indexOf(q) < 0) return ''; var L = d.sc && d.sc.f ? [] : genPhotos(); return L.length ? '<div class="pv-sec" data-gc-general="1"><div class="pv-h"><h2>GrayCo in general</h2></div><div class="pv-rail">' + pvCard(GEN_ITEM, { idx: { gc_general: L }, last: { gc_general: { at: L[0].at } } }, true).replace(/<span class="pv-sub">[^<]*<\\/span>/, '<span class="pv-sub">' + L.length + ' photo' + (L.length === 1 ? '' : 's') + '</span>') + '</div></div>' : ''; }
function itemById(id){ id = String(id); if (id === GEN_ID) return pmSeesAll() ? GEN_ITEM : null;""", 'album')
t = ed(t, "var SEC_COLOR = { Leads: '#8C90A6',", "var SEC_COLOR = { General: '#5B5F75', Leads: '#8C90A6',", 'album colour')
t = ed(t, "return h + (q ? pmBar(d) : '') + pvAll(d, q) + '</div>';", "return h + (q ? pmBar(d) : '') + genCard(d, q) + pvAll(d, q) + '</div>';", 'album card')
t = ed(t, "  ccFeed.list.forEach(function(r){ if (ids[r.jobId] && !seen[r.id]) { seen[r.id] = 1; feed.push(r); } });\n", "  ccFeed.list.forEach(function(r){ if (ids[r.jobId] && !seen[r.id]) { seen[r.id] = 1; feed.push(r); } });\n  if (!sc.f && sc.admin) arr(by[GEN_ID]).slice(0, 60).forEach(function(r){ if (!seen[r.id]) { seen[r.id] = 1; feed.push(r); } });   /* patch MKTADDPHOTO */\n", 'album feed')
t = ed(t, "'<div class=\"gcu-act\"><button class=\"pri\" data-a=\"camera\">Camera</button>", "(it.kind === 'album' ? '<div style=\"display:none\">' : '<div class=\"gcu-act\">') /* patch MKTADDPHOTO: the album has no camera, chat or directions */ + '<button class=\"pri\" data-a=\"camera\">Camera</button>", 'album buttons')
t = ed(t, "'<div class=\"gcu-jt\" role=\"tablist\">' + [['photos', 'Photos'], ['chat',", "(it.kind === 'album' ? '<div style=\"display:none\">' : '<div class=\"gcu-jt\" role=\"tablist\">') + [['photos', 'Photos'], ['chat',", 'album tabs')
t = ed(t, "  if (S.jobTab === 'chat') return h + chatHtml(", "  if (it.kind === 'album') S.jobTab = 'photos';   /* patch MKTADDPHOTO */\n  if (S.jobTab === 'chat') return h + chatHtml(", 'album tab')
t = ed(t, "  h += '<div class=\"gcu-pchips\">' + (cc ?", "  if (r.source === 'marketing') h += '<div class=\"gcu-subline\" data-gc-mktphoto=\"1\" style=\"margin:8px 12px 0;padding:6px 10px;border-radius:8px;background:#DCFCE7;font-size:12px;font-weight:700;color:#14532D\">Added by ' + esc(s(r.by) || 'marketing') + ' (marketing) · ' + esc(dayLabel(r.addedAt || r.at).split(' · ')[0] + ' ' + hm(r.addedAt || r.at)) + (r.jobId === GEN_ID ? ' · GrayCo in general' : '') + (sharedOf(r) ? '' : ' · hidden from the customer') + '</div>';   /* patch MKTADDPHOTO */\n  h += '<div class=\"gcu-pchips\">' + (cc ?", 'who added it')
t = ed(t, "window._gcPhotos = {\n", "window._gcPhotos = {\n  removed: function(days){ var cut = new Date(Date.now() - days * 864e5).toISOString(); return PH.all().filter(function(r){ return r && r.deleted === true && r.source !== 'ccflag' && !r.archived && s(r.deletedAt) > cut && s(r.ref); }).map(function(r){ var it = itemById(r.jobId); return { id: r.id, at: s(r.deletedAt), by: s(r.deletedBy), name: (r.tag ? r.tag + ' photo' : 'Photo') + (it ? ' of ' + it.name : ''), address: s(r.note) || (it ? it.address : '') }; }); },   /* patch MKTADDPHOTO: ⚙ Admin → Data → Recently deleted */\n  restore: function(id){ return update(id, function(n){ n.deleted = false; n.updatedAt = nowIso(); delete n.deletedAt; delete n.deletedBy; }); },\n", 'deleted photos')
t = ed(t, "  var h = '<div style=\"display:flex;flex-direction:column\"><div class=\"gcu-cover\" style=\"height:170px;", "  var h = '<div' + (it.kind === 'album' ? ' class=\"gc-alb\"' : '') /* patch MKTADDPHOTO */ + ' style=\"display:flex;flex-direction:column\"><div class=\"gcu-cover\" style=\"height:170px;", 'album page')
t = ed(t, "  var h = '<div class=\"gcu-ph\"><div class=\"gcu-big\" id=\"gcu-big\">'", "  var h = '<div class=\"gcu-ph' + (r.jobId === GEN_ID ? ' gc-alb' : '') /* patch MKTADDPHOTO */ + '\"><div class=\"gcu-big\" id=\"gcu-big\">'", 'album photo')
t = ed(t, "'.gcu-fab{position:absolute;right:16px;", "/* patch MKTADDPHOTO: nothing of a customer, a sub or a report on a picture without a job */ '.gc-alb [data-a=\"visjob\"],.gc-alb [data-a=\"vissel\"],.gc-alb [data-ps],.gc-alb [data-a=\"share\"],.gc-alb [data-a=\"subs\"],.gc-alb [data-a=\"addrep\"],.gc-alb [data-a=\"pair\"]{display:none!important}',\n'.gcu-fab{position:absolute;right:16px;", 'album style')
t = ed(t, "(S.screen === 'job' && S.jobTab === 'photos' && !dlOn()); }", "(S.screen === 'job' && S.jobTab === 'photos' && !dlOn() && S.jobId !== GEN_ID /* patch MKTADDPHOTO */); }", 'album camera')
# a picture without a job in the media library: his to use (a post is approved first, as always)
t = ed(t, "x.web = x.permAlways || (x.jobId ? webOk(x.jobId) :", "x.web = x.permAlways || (x.jobId === 'gc_general' ? (meta[x.id] || {}).perm !== false /* patch MKTADDPHOTO */ : x.jobId ? webOk(x.jobId) :", 'media library')
t = ed(t, "x.jobName = p ? s(p.name) : ''; });\n  return out.sort(", "x.jobName = p ? s(p.name) : x.jobId === 'gc_general' ? 'GrayCo in general' : ''; });\n  return out.sort(", 'media library name')
save(f, t0, t)
print('MKTADDPHOTO:', 'patched %d files' % n if n else 'already patched')
