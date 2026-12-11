/* netlify/functions/_lib/statetax.js — patch STATELIC: the server side of the work state, the license line and the Mississippi
   contractor tax, from the same rules the CRM page uses (/statelic-core.js — one file, no second copy).

     forJob(job, { amount, pct, mode, table }) → { state, msPct, applies, mode, threshold, reason }
         state:   the job's work state ('' when it cannot be told — never a silent TN)
         msPct:   3.5 (or settings.msContractorTax) when the Mississippi contractor tax applies, else 0
         applies: true on a Mississippi job (setting 'all', the default) / only over $75,000 ('over75k') /
                  only non-residential contracts over $10,000 ('nonres10k'; residential = _lib/bidkinds.js isResidential)
     stateOf(job)                → { state, name, source, zip, known }
     licenseLine(job, { company, table, html }) → the job's state license first, then every other one on file
                                   ("Mississippi License #27769 · TN #85034 BCB · AR #0486990627"), plus .warning for staff
     table(kvValue)              → the gc_kv "gc_state_licenses" value merged over the defaults (KV_KEY)

   For the plans-to-bid auto estimate draft and the 3D estimate: price every non-man-hour line's cost × (1 + msPct / 100) when
   applies, exactly as the Estimate Builder's lineBaseCost does, and save settings { jobState: state, msContractorTax, msTaxWaived }. */
'use strict';
const core = require('../../../statelic-core.js');

function table(v){ return core.normTable(v); }
function forJob(job, opts){
  opts = opts || {};
  const r = core.msTax(job, { mode: opts.mode, table: opts.table ? core.normTable(opts.table) : null, pct: opts.pct, amount: opts.amount, residential: opts.residential });
  return { state: r.state, msPct: r.msPct, applies: r.applies, mode: r.mode, threshold: r.threshold, residential: r.residential, reason: r.reason, known: r.known };
}
function stateOf(job){ return core.stateOfJob(job); }
function licenseLine(job, opts){
  opts = opts || {};
  const L = core.lineFor(job, { company: opts.company, table: opts.table ? core.normTable(opts.table) : null, today: opts.today });
  return { state: L.state, text: L.text, html: L.html, primary: L.primary, hasLicense: L.hasLicense, warning: L.warning, level: L.level };
}
function settingsFor(settings, job, opts){ opts = opts || {}; return core.settingsFor(settings, job, { mode: opts.mode, table: opts.table ? core.normTable(opts.table) : null, amount: opts.amount, override: opts.override }); }
module.exports = { KV_KEY: core.KV_KEY, THRESHOLD: core.THRESHOLD, MODES: core.MODES, isResidential: core.isResidential, contractNote: core.contractNote, forJob, stateOf, licenseLine, settingsFor, table, rewrite: core.rewrite, includedIn: core.includedIn };
