/* patch SIGNFIRST (owner 12/28): the server's part of "signed first" (the rule: /signfirst-core.js, the same file the page has).
   run()   every 15 minutes (srvjobs-scheduled):
           1. a job that turned Active or Completed without a signature (small job: the PO and its paper) and without an Admin's yes goes back to where
              it was, whatever set it. It waits one round first: the page saves the job, the estimate and the papers one after another. Everything else on
              the job stays as typed. Jobs that were Active when this started, or were Active before (on hold, reopened), are never moved back;
           2. a bid marked Won: its job goes from Bidding / Estimating to Approved, once.
   Nothing here sends a message to anybody. What was seen last time is kept in gc_signfirst (job numbers and their status only). */
'use strict';
const SF = require('../../../signfirst-core.js'), s = v => v == null ? '' : String(v).trim(), arr = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const KEYS = ['projects', 'leads', 'estimates', 'projectDocs', 'gc_sign_requests', 'users'], STATE = 'gc_signfirst', WAIT = 10 * 60e3;
const real = () => ({ read: ks => require('../portal.js')._core.kvRead(ks), save: (k, fn) => require('./listsave.js').save(k, fn), bids: async () => (await require('../bid-inbox.js')._lib.portalJobs()).map(b => Object.assign({}, b.raw, { id: b.id, status: b.status })) });

async function run(o){
  o = o || {}; const D = o.D || real(), now = s(o.now) || new Date().toISOString(), t = Date.parse(now), out = { back: [], won: [] };
  const raw = await D.read(KEYS.concat([STATE])), P = arr(raw.projects); if (!P.length || !Array.isArray(raw.estimates)) return { skipped: 'lists not whole' };   /* a list on its way is never read as "nothing there" */
  let bids = []; try { bids = arr(await D.bids()); } catch (e) { bids = []; }
  const st = arr(raw[STATE])[0], first = !st, last = (st && st.last) || {}, worked = Object.assign({}, st && st.worked), wait0 = (st && st.wait) || {}, wait = {}, X = SF.index({ projects: P, leads: raw.leads, estimates: raw.estimates, docs: raw.projectDocs, reqs: raw.gc_sign_requests }), admins = SF.adminsOf(raw.users);
  const opt = { now, worked, admins, by: 'GrayCo CRM', isNew: () => true }, back = {};
  const mark = p => { if (SF.seenAs(p) !== 'account' && (SF.isWork(p.status) || SF.isDone(p.status))) worked[s(p.id)] = 1; };   /* an account that becomes a job of its own later is a new start */
  if (first) P.forEach(p => { mark(p); if (SF.isPause(p.status) && SF.workedBefore(p)) worked[s(p.id)] = 1; });
  else P.forEach(p => {
    const id = s(p.id), h = SF.holdOf(last[id], p, X, opt); if (!h) { mark(p); return; }
    const seen = Date.parse(wait0[id]) || 0; if (seen && t - seen >= WAIT) back[id] = h; else wait[id] = seen ? wait0[id] : now; });
  const won = {}; SF.wonMoves({ projects: P, leads: raw.leads, bidJobs: bids }).forEach(m => { won[m.id] = m; });
  if (Object.keys(back).length || Object.keys(won).length) {
    const did = { b: {}, w: {} };
    const r = await D.save('projects', list => { did.b = {}; did.w = {}; if (!arr(list).some(p => back[s(p.id)] || won[s(p.id)])) return null;
      return { map: p => { const id = s(p && p.id), h = back[id], m = won[id];
        if (h && s(p.status) === h.wanted) { did.b[id] = 1; return SF.putBack(p, h, opt); }
        if (m && s(p.status) === m.from && !(p.wonMove && p.wonMove.at)) { did.w[id] = 1; return Object.assign({}, p, SF.wonPatch(p, m, now)); }
        return p; } }; });
    if (r && r.ok) { out.back = Object.keys(did.b); out.won = Object.keys(did.w); } else out.error = s(r && r.error) || 'not saved';
  }
  const nx = {}; P.forEach(p => { const id = s(p.id); if (!id || SF.gone(p)) return; nx[id] = out.back.indexOf(id) >= 0 ? back[id].to : out.won.indexOf(id) >= 0 ? 'approved' : wait[id] || back[id] ? s(last[id]) : SF.seenAs(p); if ((wait[id] || (back[id] && out.back.indexOf(id) < 0)) && last[id] === undefined) { delete nx[id]; } });
  Object.keys(back).forEach(id => { if (out.back.indexOf(id) < 0) wait[id] = wait0[id]; });
  const rec = { id: 'state', last: nx, worked, wait, at: now }, same = st && JSON.stringify([st.last, st.worked, st.wait]) === JSON.stringify([nx, worked, wait]);
  if (!same) await D.save(STATE, list => { const have = arr(list).some(x => x.id === 'state'); return have ? { map: x => x && x.id === 'state' ? rec : x } : { add: [rec] }; });
  out.waiting = Object.keys(wait).length; out.first = first || undefined; return out;
}
module.exports = { run, KEYS, STATE };
