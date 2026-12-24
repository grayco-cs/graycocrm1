/* planjobcount.js — patch PLANJOBCOUNT: how many PlanBuilder plans are on another job than their estimate. Three numbers, once a night, in the answer of
   data-check.js. It changes nothing, tells nobody, and no name or job number is in the answer.
     mixed    the plan's own estimate (est_pb_<plan>) is on another job: what "Change the job…" did before patch PLANJOB
     linked   a person linked the plan to an estimate of another job by hand (patch PBMANUAL): that can be meant
     loose    plans on no job and not marked as practice (patch PLANHASJOB)
     all null = it could not be counted (no answer, a list stored as text, too slow)
   The plans list is big (whole drawings), so it is never read: the database is asked for four short fields of each plan (its id, its job, archived, practice), a
   few plans per question. The estimates and jobs are what the night run has read anyway (data). */
'use strict';
const VP = require('./visitportal.js');
const KEY = 'gc_pb_plans', STEP = 10, MOST = 5000, LIMIT = { ms: 8000 }, s = v => v == null ? '' : String(v).trim(), arr = v => Array.isArray(v) ? v : [];
const base = () => s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '') + '/rest/v1/gc_kv?';
async function ask(q, end){
  const k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY), left = end - Date.now(); if (!k || left <= 0) throw new Error('no answer');
  const r = await fetch(base() + q, { headers: { apikey: k, Authorization: 'Bearer ' + k }, signal: AbortSignal.timeout(left) }); if (!r.ok) throw new Error('read ' + r.status); return arr(await r.json());
}
/* the rows that hold the list: the one row, or its pieces when they are the newer ones (the same rule as portal.js kvRead) */
async function rowsOf(end){
  const at = {}; (await ask('select=key,updated_at&key=in.("' + KEY + '","' + KEY + '__manifest")', end)).forEach(x => { at[s(x.key)] = s(x.updated_at); });
  const m = at[KEY + '__manifest'];
  if (m !== undefined && (at[KEY] === undefined || m >= at[KEY])) {
    const x = (await ask('select=chunked:value->>chunked,count:value->>count&key=eq.' + KEY + '__manifest', end))[0] || {}, n = Math.floor(+x.count);
    if (x.chunked === 'true' && n > 0) return Array.from({ length: n }, (_, i) => KEY + '__chunk' + i);
  }
  return at[KEY] === undefined ? [] : [KEY];
}
async function eachPlan(end, f){
  for (const key of await rowsOf(end)) for (let from = 0; ; from += STEP) {
    if (from >= MOST) throw new Error('too many');
    const cols = []; for (let i = 0; i < STEP; i++) { const p = 'value->' + (from + i) + '->>'; cols.push('i' + i + ':' + p + 'id', 'j' + i + ':' + p + 'pid', 'a' + i + ':' + p + 'archived', 'p' + i + ':' + p + 'practice'); }
    const x = (await ask('select=' + cols.join(',') + '&key=eq.' + key, end))[0]; if (!x) throw new Error('a piece is gone');
    if (!from && !s(x.i0) && (await ask('select=key&key=eq.' + key + '&' + encodeURIComponent('value->0') + '=not.is.null', end)).length) throw new Error('stored as text');
    let i = 0; for (; i < STEP && s(x['i' + i]); i++) f(s(x['i' + i]), s(x['j' + i]), x['a' + i] === 'true', x['p' + i] === 'true');
    if (i < STEP) break;
  }
}
async function count(data){
  const own = {}, hand = {}, out = { mixed: 0, linked: 0, loose: 0 }, end = Date.now() + LIMIT.ms, jobs = arr(data && data.projects);
  arr(data && data.estimates).forEach(e => { const p = s(e && e.fromPlan); if (!p || e.deleted) return; if (e.pbLinked) { if (!hand[p] || s(e.pbLinkedAt) > s(hand[p].pbLinkedAt)) hand[p] = e; } else if (s(e.id) === 'est_pb_' + p) own[p] = e; });
  /* a job and the lead it was are one */
  const one = {}; const same = (a, b) => { if (a === b) return true; const of = id => { if (one[id]) return one[id]; const p = jobs.find(j => s(j && j.id) === id); let l = []; if (p) try { l = VP.leadIdsOf(data, p).map(s); } catch (e) { /* none */ } return (one[id] = [id].concat(l)); }; return of(a).includes(b) || of(b).includes(a); };
  try {
    await eachPlan(end, (id, job, gone, practice) => {
      if (!job && !gone && !practice) out.loose++;
      const e = hand[id] || own[id]; if (!e || !job || gone) return;
      const at = [e.pid, e.jobId, e.projectId, e.leadId].map(s).filter(Boolean); if (!at.length || at.some(j => same(j, job))) return; out[hand[id] ? 'linked' : 'mixed']++;
    });
  } catch (e) { return { mixed: null, linked: null, loose: null }; }
  return out;
}
module.exports = { count, LIMIT };
