/* patch PAYAPPINV (owner 12/28): pay applications are only for commercial jobs. The rule is /payapp-core.js (the CRM page uses the same file);
   here it gets what the server knows about the job: its lead, its customer and, when the job type leaves it open, the bids it came from. */
'use strict';
const C = require('../../../payapp-core.js');
function offerNow(p, data){ return C.offer(p, C.ctxOf(p, data)); }
async function offerFor(p, data){
  const a = offerNow(p, data); if (a.show || !p || !C.typeOf(p) || C.insurance(p, C.ctxOf(p, data))) return a;
  try { const w = await require('./davisbacon.js').world(data); return C.offer(p, C.ctxOf(p, data, w.bids, w.jobs)); } catch (e) { return a; }
}
module.exports = { offerNow: offerNow, offerFor: offerFor, C: C, REFUSE: C.REFUSE };
