/* patch JOBTRAIL (owner 12/28): the server's part of the job's paper trail (the rule: _lib/jobtrail.js, the same file the page has).
   run()      every 15 minutes (srvjobs-scheduled): 1. an estimate that surely belongs to a job without one is put on it, once, and written in the
              job's history; 2. a job set Completed by an old open page, a new-job form or anything else without its papers or its expenses check goes
              back to active (10 minutes later at the earliest: the page saves the job, the estimate and the papers one after another);
              3. one To-Do per job for its PM that names the missing papers, closed by itself once they are there.
   finalNo()  why a FINAL invoice can't be sent or approved yet (_lib/invsend.js, the approval card in portal.js) → null = it may go.
   Jobs from before the start day are never put back and get no To-Do. A payment is never held. Nothing here sends a message. */
'use strict';
const J = require('./jobtrail.js'), s = v => v == null ? '' : String(v).trim(), arr = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const KEYS = ['projects', 'leads', 'estimates', 'projectDocs', 'gc_sign_requests', 'invs', 'invoices', 'cos', 'changeOrders', 'expenses', 'users'], TODOS = 'gc_office_tasks', AGE = 10 * 60e3;
const real = () => ({ read: ks => require('../portal.js')._core.kvRead(ks), save: (k, fn) => require('./listsave.js').save(k, fn) });
const both = (a, b) => { const m = {}, o = []; arr(a).concat(arr(b)).forEach(x => { const k = s(x.id); if (k && m[k] !== undefined) { if (s(x.updatedAt) > s(o[m[k]].updatedAt)) o[m[k]] = x; return; } if (k) m[k] = o.length; o.push(x); }); return o; };
const lists = d => ({ projects: arr(d.projects), leads: arr(d.leads), estimates: arr(d.estimates), docs: arr(d.projectDocs), reqs: arr(d.gc_sign_requests), invoices: both(d.invs, d.invoices), cos: both(d.cos, d.changeOrders), expenses: arr(d.expenses), users: arr(d.users) });
const CLOSED = ['completedAt', 'completionDate', 'completedBy', 'completedByRole', 'completedById', '_completedAt', '_manualComplete', 'pmCloseout'];

async function run(o){
  o = o || {}; const D = o.D || real(), now = s(o.now) || new Date().toISOString(), out = { linked: [], back: [], todos: 0 };
  const raw = await D.read(KEYS); if (!Array.isArray(raw.projects) || !raw.projects.length || !Array.isArray(raw.estimates)) return { skipped: 'lists not whole' };   /* a list on its way is never read as "nothing there" */
  const L = lists(raw), S = J.settle(L, { now }), job = {}; L.projects.forEach(p => { job[s(p.id)] = p; });
  const did = {};
  if (S.links.length) {
    const want = {}; S.links.slice(0, 200).forEach(x => { want[x.est] = x; });
    const r = await D.save('estimates', function(list){ Object.keys(did).forEach(k => delete did[k]); const on = {}; arr(list).forEach(e => { if (want[s(e.id)] && !s(e.pid || e.projectId || e.jobId)) on[s(e.id)] = 1; }); if (!Object.keys(on).length) return null;
      return { map: e => { const w = e && want[s(e.id)]; if (!w || !on[s(e.id)]) { return e; } did[w.pid] = w; return Object.assign({}, e, J.linkPatch(e, job[w.pid], w.how, now)); } }; });
    if (!r || !r.ok) Object.keys(did).forEach(k => delete did[k]);
  }
  const back = {}; S.back.forEach(b => { const t = Date.parse(s((job[b.pid] || {}).completedAt)); if (!t || Date.parse(now) - t >= AGE) back[b.pid] = b; });
  if (Object.keys(did).length || Object.keys(back).length) await D.save('projects', function(list){
    const hit = arr(list).some(p => did[s(p.id)] || back[s(p.id)]); if (!hit) return null;
    return { map: function(p){ const id = s(p && p.id), l = did[id], b = back[id]; let q = p; if (!l && !(b && J.isDone(p.status))) return p;
      if (l) q = Object.assign({}, q, { trailLog: J.logOn(q, 'Estimate ' + (l.num ? '#' + l.num + ' ' : '') + (l.name || '') + ' put on this job (' + l.how + ')', '', now), trailLinked: { est: l.est, name: l.name, num: l.num, how: l.how, at: now }, updatedAt: now });
      if (b && J.isDone(q.status)) { q = Object.assign({}, q, { status: b.to, completeBlocked: { at: now, by: 'GrayCo CRM', via: 'server', wanted: b.was, msg: b.say, trail: true }, trailLog: J.logOn(q, 'Back to active: ' + b.say, '', now), updatedAt: now }); CLOSED.forEach(k => { delete q[k]; }); }
      return q; } }; });
  out.linked = Object.keys(did); out.back = Object.keys(back);
  const t = await D.save(TODOS, list => { const c = J.todoSync(list, S.want, S.closed, now); if (c) out.todos = c.add.length; return c; }); if (t && t.ok === false) out.todoError = s(t.error).slice(0, 80);
  out.missing = S.miss.length; return out;
}
/* data: portal.js crmData + (when the caller read them) gc_sign_requests; → null | { trail, error, missing } in plain words */
function finalNo(data, p, r){
  if (!p || !r || !J.isFinal(r)) return null; const h = J.hold(p, J.index(lists(data || {})), { finalInvoice: true }); if (h.ok) return null;
  return { trail: true, missing: h.missing, older: h.older, error: 'This final invoice waits. ' + h.say.replace(/^Not final yet\. /, '') + ' Open the job and tap Close out job.' };
}
/* the same, with the signatures of this minute (they are not in crmData) */
async function finalStop(data, p, r, read){
  if (!p || !r || !J.isFinal(r)) return null; let q = []; try { const v = await read(['gc_sign_requests']); q = arr(v && v.gc_sign_requests); } catch (e) { q = []; }
  return finalNo(Object.assign({}, data, { gc_sign_requests: q }), p, r);
}
module.exports = { run, finalNo, finalStop, lists, KEYS };
