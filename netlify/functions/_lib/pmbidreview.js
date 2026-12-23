/* ============================================================================
   GrayCo — THE PM REVIEWS A BID BEFORE IT IS DUE (patch AUTOP8).   netlify/functions/_lib/pmbidreview.js

   Owner 12/22: "PMs get reviews of these jobs that make auto scopes and takeoff we are bidding, within 7 days of bid and 3 days."

   · Which bids: an open lead at Priority 8–10 (the lead's own stamp or the pages' person-set record, _lib/prio10.js) whose automatic
     takeoff / scope is ready (gc_autotakeoff_<lead id>) and whose bid date is 0–7 days away (Central).
   · Who: the lead's PM; no PM on it → its estimator; nobody → nothing (the lead is still waiting to be assigned).
   · What: ONE ✅ To-Do at 7 days and ONE at 3 days ("📋 Review before we bid"); the 3-day one replaces an open 7-day one. No text, no e-mail.
     A takeoff that becomes ready later (5 days out, 2 days out) gets only the step it is in. The bid is over, lost, archived → an open one closes.
     A new bid date starts over. Its button opens the scope, the takeoff and the 3D model (autotakeoff-ui.js).
   Runs from bid-alerts.js (every 10 minutes, off with the staff alerts). Tests: tools/tests/test_AUTOP8_fn.mjs
   ========================================================================== */
'use strict';
const C = require('../../../autotakeoff-core.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
const CLOSED = /^(won|lost|dead|closed|archived|deleted|dismissed|merged|converted|not ?bidding|no ?bid|declined|cancell?ed|submitted|bid ?sent)$/i;
function closed(l){ return !l || l.deleted === true || !!l._deleted || !!l.converted || !!l.notBidding || !!l.noBid || l.archived === true || !!s(l.mergedInto) || [l.stage, l.status, l.bidStatus, l.inboxState].some(v => CLOSED.test(s(v))); }
function central(ms){ return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); }
function daysTo(day, ms){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(day)), t = /^(\d{4})-(\d{2})-(\d{2})/.exec(central(ms)); return m ? Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(+t[1], +t[2] - 1, +t[3])) / 864e5) : null; }
function fmt(day){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(day)); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }) : ''; }
function stepOf(d){ return d == null || d < 0 || d > 7 ? 0 : d <= 3 ? 3 : 7; }
function idOf(leadId, day, step){ return 'pmbidreview_' + s(leadId).replace(/[^A-Za-z0-9_-]+/g, '_') + '_' + s(day).slice(0, 10) + '_' + step; }
function readyOf(rec){ const t = obj(rec && rec.trades), k = Object.keys(t); return k.length ? { trades: k.length, lines: k.reduce((a, x) => a + arr(t[x] && t[x].items).length, 0), questions: arr(rec.questions).length, model: !!(rec.model3d && rec.model3d.ref) } : null; }
function SP(){ return require('../subportal.js')._hub; }
const _D = {
  now: () => Date.now(),
  index: () => require('./jobassign.js').index(),
  who: (ix, v) => require('./jobassign.js').who(ix, v),
  keep: async () => { try { return obj((await SP().kvRead(['gc_lead_keep'])).gc_lead_keep); } catch (e) { return {}; } },
  prio: (l, keep) => { try { return require('./prio10.js').prioOf(l, keep || {}).v || 0; } catch (e) { return C.priorityOf(l); } },
  rec: async id => { const r = await require('./autotakeoff.js').realDeps().kvGet(C.key(id)); return r && r.value; },
  tasks: async () => arr((await SP().kvRead(['gc_office_tasks'])).gc_office_tasks),
  upd: mutate => SP().kvListUpd('gc_office_tasks', mutate)
};
async function sweep(src, opts){
  src = src || {}; opts = opts || {}; const t = _D.now(), at = new Date(t).toISOString(), out = { due: 0, added: 0, closed: 0 };
  const leads = arr(src.leads), near = leads.filter(l => l && s(l.id) && !closed(l) && stepOf(daysTo(l.bidDue, t)));
  const tasks = await _D.tasks(), open = tasks.filter(x => x && x.kind === 'pmbidreview' && !x.done), have = {}; tasks.forEach(x => { if (x && x.kind === 'pmbidreview') have[s(x.id)] = 1; });
  if (!near.length && !open.length) return out;
  const keep = src.keep || await _D.keep(), ix = near.length ? (opts.ix || await _D.index()) : null, add = [], live = {};
  for (const l of near) {
    if (_D.prio(l, keep) < 8) continue; out.due++;
    const step = stepOf(daysTo(l.bidDue, t)), id = idOf(l.id, l.bidDue, step); live[id] = 1; if (have[id]) continue;
    const to = s(_D.who(ix, l.pmEmail) || _D.who(ix, l.pm) || _D.who(ix, l.estimatorEmail) || _D.who(ix, l.estimator)).toLowerCase(); if (!to) continue;
    let r = null; try { r = readyOf(await _D.rec(s(l.id))); } catch (e) { r = null; } if (!r) continue;   /* nothing to review yet: looked at again next time */
    add.push({ id, kind: 'pmbidreview', label: '📋 Review before we bid — ' + clip(l.name || l.title || 'bid', 70) + ' — due ' + fmt(l.bidDue),
      note: 'Scope and takeoff are ready' + (r.model ? ', with the 3D model' : '') + ': ' + r.trades + ' trade' + (r.trades === 1 ? '' : 's') + ', ' + r.lines + ' lines' + (r.questions ? ', ' + r.questions + ' question' + (r.questions === 1 ? '' : 's') + ' to answer' : '') + '.',
      leadId: s(l.id), assignees: [to], assignee: s(ix && ix.byEmail && ix.byEmail[to] && ix.byEmail[to].name) || to, shared: false, prio: step === 3 ? 'high' : 'normal', due: s(l.bidDue).slice(0, 10), addedBy: 'Bid review', addedAt: at, updatedAt: at, done: false });
  }
  const mine = {}; add.forEach(x => { mine[x.leadId] = 1; });
  const ended = x => { const l = leads.find(y => y && s(y.id) === s(x.leadId)); if (!leads.length) return ''; if (!l || closed(l)) return 'the bid is closed'; const d = daysTo(l.bidDue, t); if (d != null && d < 0) return 'the bid date passed'; if (s(l.bidDue) && s(x.due) !== s(l.bidDue).slice(0, 10)) return 'the bid date changed'; return mine[s(x.leadId)] ? 'the 3-day review replaced it' : ''; };
  const shut = {}; open.forEach(x => { const why = ended(x); if (why) shut[s(x.id)] = why; });
  if (!add.length && !Object.keys(shut).length) return out;
  const r = await _D.upd(l => { let ch = 0; const L = arr(l).map(x => { const w = x && !x.done && shut[s(x.id)]; if (!w) return x; ch++; return Object.assign({}, x, { done: true, doneAt: at, doneBy: 'system', doneWhy: w, updatedAt: at }); });
    add.forEach(x => { if (!L.some(y => y && s(y.id) === x.id)) { L.push(x); ch++; } }); return ch ? { list: L, check: ll => add.every(x => ll.some(y => y && s(y.id) === x.id)) } : null; });
  if (r && r.ok) { out.added = add.length; out.closed = Object.keys(shut).length; } else out.error = 'not saved';
  return out;
}
module.exports = { sweep, stepOf, daysTo, idOf, readyOf, closed, _D };
