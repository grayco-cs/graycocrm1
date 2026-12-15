/* ── GrayCo 📸 Before / after picks (patch BAPICKS) ──
   Owner (15 Dec 2026): "I need suggested before and after photos from GrayCo photos or CompanyCam for jobs that have them as what we
   post in marketing."
   Finished Construction jobs (last 365 days) that have a usable BEFORE and AFTER photo, best first. Photos come from GrayCo Photos
   (gc_photos) and the CompanyCam index (gc_kv "ccidx:<CompanyCam project>", our own copy in crm-files when there is one).
   Which photo is before / after, strongest first: a person's tag (GrayCo Photos tag, CompanyCam tag) → the photo reader's stage
   (gc_photo_ai: "before" / "final") → the order they were taken (marked "guess — check", only on jobs with enough photos over 3+ days).
   Never a "Damage" photo (insurance), never a deleted / removed one. A job already used in a post is listed last.
   "Make post" needs the customer's marketing OK (the same rule as the Marketing Manager's photos: perms job_<id> or marketingOk).
   Nothing is posted from here: it only fills the existing Before / after post form, which goes through approvals. */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }

const MAX_JOBS = 60, PER_SIDE = 4;
const RANK = { tag: 3, ai: 2, order: 1 };

function doneDate(p){ const v = s(p.completedAt || p.completionDate || p.endDate || p.closedAt || p.finishedAt); return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : ''; }
function isDone(p){ return /^(completed?|closed|paid|finished)/i.test(s(p.status)) || (!!doneDate(p) && /complete/i.test(s(p.status))); }
function permOk(doc, p){ const r = doc && doc.perms && doc.perms['job_' + s(p && p.id)]; return !!((r && !r.del && r.marketing === true) || (p && (p.marketingOk === true || p.mktPhotoOk === true))); }
function ccIds(p){ return [p.ccProjectId, p.ccamId, p.companycamId, p.companyCamId].map(s).filter(Boolean).filter(function(v, i, a){ return a.indexOf(v) === i; }); }
function cityOf(p){ const a = s(p.address || p.jobAddress).split(','); return s(p.city) || s(a[1]).replace(/\b(TN|MS|AR)\b.*$/i, '').trim(); }
function toMs(v){ if (typeof v === 'number') return v > 1e12 ? v : v * 1000; const t = Date.parse(s(v)); return isFinite(t) ? t : 0; }

/* every usable photo of one job, one shape: { key, src, ref, thumb, at, tag, ai, area } */
function photosFor(p, gcPhotos, ccRows, aiMap){
  const out = [], pid = s(p.id);
  arr(gcPhotos).forEach(function(r){
    if (!r || r.deleted === true || r.source === 'ccflag' || s(r.jobId) !== pid || !s(r.ref) || r.shared === false) return;
    if (low(r.tag) === 'damage') return;
    const t = obj(aiMap[s(r.id)]);
    out.push({ key: s(r.id), src: 'gc', ref: s(r.ref), thumb: s(r.thumbRef) || s(r.ref), at: toMs(r.at || r.takenAt), tag: s(r.tag), ai: low(t.stage), area: low(t.area), damage: arr(t.damage).length > 0 });
  });
  ccIds(p).forEach(function(cid){
    const row = obj(ccRows[cid]), people = arr(row.u), g = obj(row.g);
    arr(row.ph).forEach(function(x){
      if (!Array.isArray(x) || !s(x[0])) return;
      const id = s(x[0]), c = g[id], tag = s(x[5]);
      if (low(tag) === 'damage') return;
      if (Array.isArray(c) && +c[3]) return;   /* our copy was removed */
      const copy = Array.isArray(c) && s(c[0]) ? 'sb:crm-files/' + s(c[0]) : '';
      const thumbCopy = Array.isArray(c) && s(c[1] || c[0]) ? 'sb:crm-files/' + s(c[1] || c[0]) : '';
      const web = /^https:\/\//.test(s(x[2])) ? s(x[2]) : '';
      const ref = copy || web; if (!ref) return;
      const t = obj(aiMap['cc:' + id]);
      out.push({ key: 'cc:' + id, src: 'cc', ref: ref, thumb: thumbCopy || ref, at: toMs(+x[1] || 0), tag: tag, ai: low(t.stage), area: low(t.area), damage: arr(t.damage).length > 0, copy: !!copy });
      void people;
    });
  });
  return out;
}
function sideOf(ph){
  const t = low(ph.tag);
  if (t === 'before') return { side: 'before', how: 'tag' };
  if (t === 'after') return { side: 'after', how: 'tag' };
  if (ph.ai === 'before') return { side: 'before', how: 'ai' };
  if (ph.ai === 'final' && !ph.damage) return { side: 'after', how: 'ai' };
  return null;
}
/* the two lists for one job, strongest first; then the best pair (same area wins) */
function pairFor(list){
  const B = [], A = [];
  list.forEach(function(ph){ const k = sideOf(ph); if (!k) return; (k.side === 'before' ? B : A).push(Object.assign({}, ph, { how: k.how })); });
  const byTime = list.slice().sort(function(a, b){ return a.at - b.at; });
  const span = byTime.length ? byTime[byTime.length - 1].at - byTime[0].at : 0;
  if ((!B.length || !A.length) && byTime.length >= 6 && span >= 3 * 864e5) {
    const n = Math.max(1, Math.floor(byTime.length / 5));
    if (!B.length) byTime.slice(0, n).forEach(function(ph){ if (ph.ai !== 'final') B.push(Object.assign({}, ph, { how: 'order' })); });
    if (!A.length) byTime.slice(-n).reverse().forEach(function(ph){ if (ph.ai !== 'before' && !ph.damage) A.push(Object.assign({}, ph, { how: 'order' })); });
  }
  if (!B.length || !A.length) return null;
  const order = function(x, y){ return (RANK[y.how] - RANK[x.how]) || (x.src === y.src ? 0 : x.src === 'gc' ? -1 : 1) || 0; };
  B.sort(function(x, y){ return order(x, y) || x.at - y.at; });      /* earliest before */
  A.sort(function(x, y){ return order(x, y) || y.at - x.at; });      /* latest after */
  let best = null;
  B.slice(0, PER_SIDE).forEach(function(b){ A.slice(0, PER_SIDE).forEach(function(a){
    if (a.key === b.key || (a.at && b.at && a.at < b.at)) return;
    const sc = RANK[b.how] + RANK[a.how] + (b.area && b.area === a.area ? 1.5 : 0);
    if (!best || sc > best.sc) best = { sc: sc, b: b, a: a };
  }); });
  if (!best) return null;
  return { score: best.sc, before: best.b, after: best.a, befores: B.slice(0, PER_SIDE), afters: A.slice(0, PER_SIDE),
    guess: best.b.how === 'order' || best.a.how === 'order' };
}
function kindOf(p){
  const t = low([p.type, p.jobType, p.projectType, p.name, p.scope].map(s).join(' '));
  if (/roof/.test(t)) return 'Roofing'; if (/water|fire|mold|restor|mitig|storm/.test(t)) return 'Restoration';
  if (/kitchen|bath|remodel|renovat/.test(t)) return 'Remodel'; return 'Job';
}
/* data: { projects, gc_photos, ccRows: {ccProjectId: row}, ai: {map}, doc (marketing doc), otherCo(p) } → { jobs: [...] } */
function picks(data, o){
  o = o || {}; const now = o.now || Date.now(), cut = new Date(now - 365 * 864e5).toISOString().slice(0, 10);
  const otherCo = typeof data.otherCo === 'function' ? data.otherCo : function(){ return false; };
  const used = {}; Object.keys(obj(obj(data.doc).posts)).forEach(function(id){ const r = data.doc.posts[id]; if (r && s(r.jobId) && !/^(rejected|deleted)$/.test(s(r.status))) used[s(r.jobId)] = 1; });
  const aiMap = obj(obj(data.ai).map);
  const jobs = finishedJobs(data.projects, cut, otherCo).slice(0, MAX_JOBS);
  const out = [];
  jobs.forEach(function(p){
    const pr = pairFor(photosFor(p, data.gc_photos, obj(data.ccRows), aiMap)); if (!pr) return;
    const pid = s(p.id);
    out.push({ jobId: pid, label: kindOf(p) + ' — ' + (cityOf(p) || 'Memphis area') + ' · ' + pid.slice(-5), kind: kindOf(p), done: doneDate(p),
      ok: permOk(data.doc, p), used: !!used[pid], guess: pr.guess, score: pr.score,
      before: slim(pr.before), after: slim(pr.after), befores: pr.befores.map(slim), afters: pr.afters.map(slim) });
  });
  out.sort(function(a, b){ return (a.used - b.used) || (b.ok - a.ok) || (b.score - a.score) || (a.done < b.done ? 1 : -1); });
  return { jobs: out, looked: jobs.length };
}
function slim(ph){ return { key: ph.key, src: ph.src, ref: ph.ref, thumb: ph.thumb, how: ph.how, tag: ph.tag || ph.ai || '', at: ph.at ? new Date(ph.at).toISOString().slice(0, 10) : '' }; }
function finishedJobs(projects, cut, otherCo){
  return arr(projects).filter(function(p){ return p && p.id && p.deleted !== true && !p.archived && isDone(p) && (doneDate(p) || s(p.updatedAt).slice(0, 10) || '0000') >= cut && !otherCo(p); })
    .sort(function(a, b){ return (doneDate(a) || '') < (doneDate(b) || '') ? 1 : -1; });
}
/* the server side: read what picks() needs (CompanyCam rows only for the jobs looked at) */
async function load(deps){
  const M = deps.M, cc = deps.cc || { kvRead: function(keys){ return M.crmData(keys); } };
  const data = await M.crmData(['projects', 'gc_photos', 'gc_photo_ai']), doc = await M.readDoc();
  let otherCo = function(){ return false; }; try { otherCo = require('./job-auto.js').otherCo; } catch (e) {}
  const cut = new Date((deps.now || Date.now()) - 365 * 864e5).toISOString().slice(0, 10);
  const ids = []; finishedJobs(data.projects, cut, otherCo).slice(0, MAX_JOBS).forEach(function(p){ ccIds(p).forEach(function(c){ if (ids.indexOf(c) < 0) ids.push(c); }); });
  let ccRows = {};
  if (ids.length && cc) { try { const rows = await cc.kvRead(ids.map(function(c){ return 'ccidx:' + c; })); ids.forEach(function(c){ if (rows['ccidx:' + c]) ccRows[c] = rows['ccidx:' + c]; }); } catch (e) { ccRows = {}; } }
  const r = picks({ projects: data.projects, gc_photos: data.gc_photos, ai: data.gc_photo_ai, ccRows: ccRows, doc: doc, otherCo: otherCo }, { now: deps.now });
  /* picture links (1 hour) so the phone / desk shows and composes them without a second call */
  const sign = deps.sign || function(ref){ return M.signRef(ref, 3600); }, cache = {};
  async function url(ref){ if (!ref) return ''; if (/^https:\/\//.test(ref)) return ref; if (!(ref in cache)) cache[ref] = await sign(ref).catch(function(){ return ''; }); return cache[ref]; }
  for (const j of r.jobs.slice(0, 24)) {
    for (const ph of [j.before, j.after].concat(j.befores, j.afters)) { ph.url = await url(ph.ref); ph.turl = ph.thumb === ph.ref ? ph.url : await url(ph.thumb); }
  }
  r.jobs = r.jobs.slice(0, 24);
  return r;
}
module.exports = { picks, load, pairFor, photosFor, sideOf };
