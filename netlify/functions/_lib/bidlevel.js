/* ============================================================================
   GrayCo — SUB BID LEVELING (patch BIDLEVEL).   netlify/functions/_lib/bidlevel.js

   The server side of ⚖ Level bids (the CRM's 📊 All bids → a trade → ⚖ Level bids). Called ONLY from bid-hub.js, which answers GrayCo
   staff only (staffAuth: a CRM sign-in on the gc_staff list) — a sub or a customer never reaches it, so no sub sees another sub's bid
   or name and no customer sees any of it.
     GET  bid-hub?level=<bid job id>&trade=<trade>   → the trade's bids (the same ONE list as ?subbids: bids@ / bid portal / sub portal /
          entered by GrayCo — a held bid with no PDF is never in it), the scope candidates (bid package · plans reading · takeoff names),
          the saved leveling, the alert settings (lowPct / highPct), and what this person may do (canEdit / canAward)
     POST bid-hub {op:'level', jobId, trade, ops:[…]}   → the person's changes (bidlevel-core.js applyOps: scope items, cell picks,
          plugs, notes) saved; every change logged with who / when. Removing an item archives it (never purged).
   Storage: sp_rows collection 'bidlevels', id lvl_<hash of job + trade> (the server-only table: RLS on, no browser rules; job_id left
   empty so no read of a job's rows by job ever lists it). No new table, no SQL to run.
   Roles (never names): any staff may look; edit = an admin, an Executive, the office, an estimator, a PM or an APM (canInviteSubs);
   🏆 Award stays the existing award flow (admin / estimator: canPublic).
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const C = require('../../../bidlevel-core.js');
const KIND = 'bidlevels';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function SP(){ return require('../subportal.js')._hub; }
function optReq(p){ try { return require(p); } catch (e) { return null; } }

const _D = {
  getRow: (c, id) => SP().getRow(c, id),
  putRow: (c, id, data, by) => SP().upsertRows([{ collection: c, id, job_id: null, data }], by || 'bidlevel'),
  jobRow: async id => { const r = await SP().getRow('jobs', s(id)); return r && r.data ? Object.assign({}, r.data) : null; },
  plans: async id => { try { const r = await SP().getRow('planscope', s(id)); return r && r.data ? r.data : null; } catch (e) { return null; } },
  takeoff: async id => { try { const io = optReq('./planscope-io.js'); return io && io._D && io._D.takeoff ? await io._D.takeoff(id) : null; } catch (e) { return null; } },
  settings: async () => { try { const r = await SP().getRow('settings', 'planscope'); const d = obj(r && r.data); return { lowPct: +d.lowPct || C.DEF.lowPct, highPct: +d.highPct || C.DEF.highPct }; } catch (e) { return Object.assign({}, C.DEF); } },
  now: () => new Date().toISOString()
};

function rowId(jobId, trade){ return 'lvl_' + crypto.createHash('sha1').update(s(jobId) + '|' + C.tradeKey(trade)).digest('hex').slice(0, 20); }
function canEdit(who){ return !!(who && (who.admin || who.canInvite || who.canInviteSubs)); }
function canAward(who){ return !!(who && who.canPublic); }
function sameTrade(b, trade){ const t = s(trade); return t ? low(s(b && b.trade)) === low(t) : !s(b && b.trade); }

/* only what the leveling grid needs from each bid (staff only; files / phones / e-mail text stay on the 📊 All bids list) */
function bidOut(b){
  const rd = obj(b.read);
  return { source: s(b.source), id: s(b.id), company: s(b.company), sub: s(b.sub), trade: s(b.trade), amount: b.amount == null || !isFinite(+b.amount) ? null : +b.amount,
    bidAmount: b.bidAmount == null ? undefined : b.bidAmount, partial: !!b.partial, partLabel: s(b.partLabel), awarded: !!b.awarded, selected: !!b.selected, notSelected: !!b.notSelected,
    at: s(b.at), late: !!b.late, manual: !!b.manual, alts: arr(b.alternates).length || undefined /* patch BIDALTS: "+N alts" (base stays the price) */, scope: s(b.scope).slice(0, 3000), notes: s(b.notes).slice(0, 3000), exclusions: s(b.exclusions).slice(0, 2000),
    rowItems: arr(b.rowItems).slice(0, 60).map(x => typeof x === 'string' ? x.slice(0, 300) : { text: s(x && (x.text || x.desc || x.item || x.name)).slice(0, 300) }),
    read: rd.status === 'read' ? { status: 'read', total: rd.total == null ? null : rd.total, inclusions: arr(rd.inclusions).slice(0, 40), exclusions: arr(rd.exclusions).slice(0, 40), scopeItems: arr(rd.scopeItems).slice(0, 40),
      alternates: arr(rd.alternates).slice(0, 20), clarifications: arr(rd.clarifications).slice(0, 20), validity: s(rd.validity).slice(0, 200), schedule: s(rd.schedule).slice(0, 200) } : null };
}

async function stateOf(jobId, trade){
  let d = null; try { const r = await _D.getRow(KIND, rowId(jobId, trade)); d = r && r.data ? r.data : null; } catch (e) { d = null; }
  return Object.assign(C.emptyState(jobId, trade), obj(d));
}

/* GET: subBids is bid-hub's own ONE list (passed in so this file never re-reads the three doors its own way) */
async function view(who, jobId, trade, subBids){
  jobId = s(jobId); trade = s(trade);
  if (!jobId) return { code: 400, error: 'Which bid job?' };
  const job = await _D.jobRow(jobId).catch(() => null);
  if (!job) return { code: 404, error: 'No such bid job.' };
  const [all, plans, takeoff, set, state] = await Promise.all([subBids(jobId).catch(() => []), _D.plans(jobId), _D.takeoff(jobId), _D.settings(), stateOf(jobId, trade)]);
  const bids = arr(all).filter(b => sameTrade(b, trade)).map(bidOut);
  const cand = C.candidates(trade, job, plans, takeoff);
  return { ok: true, jobId, trade, job: { id: s(job.id), title: s(job.title || job.name), po: s(job.poNumber || job.po), due: s(job.bidDue || job.dueDate) },
    bids, candidates: cand, state, settings: set, me: { canEdit: canEdit(who), canAward: canAward(who) } };
}

/* POST op 'level' */
async function save(who, b){
  if (!canEdit(who)) return { code: 403, error: 'Only an admin, an Executive, the office, an estimator, a PM or an APM changes a bid leveling.' };
  const jobId = s(b && b.jobId), trade = s(b && b.trade);
  if (!jobId) return { code: 400, error: 'Which bid job?' };
  const job = await _D.jobRow(jobId).catch(() => null); if (!job) return { code: 404, error: 'No such bid job.' };
  const ops = arr(b && b.ops); if (!ops.length) return { code: 400, error: 'Nothing to save.' };
  const cur = await stateOf(jobId, trade);
  const r = C.applyOps(cur, ops, s(who.name) || s(who.email), _D.now());
  if (!r.ok) return { code: 400, error: r.error };
  r.state.id = rowId(jobId, trade); r.state.jobId = jobId; r.state.trade = trade; r.state.tradeKey = C.tradeKey(trade);
  await _D.putRow(KIND, r.state.id, r.state, s(who.email));
  return { ok: true, state: r.state, changed: r.changed };
}

module.exports = { KIND, _D, rowId, canEdit, canAward, sameTrade, bidOut, stateOf, view, save };
