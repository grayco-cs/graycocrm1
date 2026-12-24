/* ============================================================================
   GrayCo: WHATEVER A CUSTOMER WRITES REACHES THE PM'S PHONE (patch PORTALREPLY).   netlify/functions/_lib/portalsaid.js

   Owner 12/23: "all messages from customer portal from a customer automatically go to the PM's phone from the CRM, they can reply right
   there, if no answer for 3 hours send a notification to the PM to reply to the portal message, after 24 hours send another notice".
   💬 Messages on a job already told the PM (portal-access.js c-send → custMsgNotify). The other places a customer can type (a change or work
   request, a warranty note, a paper not signed, a photo note, a date change, a choice note, a home-record question, a check-in, a
   maintenance request, a property board) only made a To-Do, an e-mail or a push. They all call this now:

     said(p, words, o)   p = the job
       · the words go in the job's portal thread as the customer's own message (so the CRM's one thread and the customer see the question
         and its answer together), then the PM's text with its reply (portal-access custMsgNotify → jobmsgnotify → portaltext);
       · o.board { cid, propId }: a property manager's board. It is its own thread: nothing is added to the job's, the answer goes on the board;
       · o.noReply: a contractor's own project page has no message thread, so the text points to the CRM and has no reply code;
       · o.files: photos already in our file store · o.by: who wrote (else the customer on the job) · o.customer: how the text names them;
       · o.calm: never an emergency (a 24 to 48 hour service call): it keeps the quiet hours;
       · the same words on the same job inside 10 minutes are one message (ten photos with one note).
   Best effort: it never throws, and what the customer did is already saved. Nothing here goes to a customer.
   Tests: test_PORTALREPLY_fn.mjs.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
const SAME_MS = 10 * 60e3;
const _D = {
  now: () => Date.now(),
  insert: function(){ return require('../portal-access.js')._core.msgInsert.apply(null, arguments); },
  notify: function(){ return require('../portal-access.js')._portalpol.custMsgNotify.apply(null, arguments); },
  who: p => require('./greetname.js').who(p) || 'Customer'
};
const last = {};   /* the same words twice from one server run; the server itself may be a new one: harmless */
async function said(p, words, o){
  o = o || {}; words = s(words).slice(0, 4000);
  const pid = s(p && p.id); if (!pid || !words) return { ok: false };
  const t = _D.now(), k = pid + '|' + words; Object.keys(last).forEach(x => { if (t - last[x] > SAME_MS) delete last[x]; });
  if (last[k]) return { ok: true, same: true }; last[k] = t;
  try {
    const own = o.board ? 'pmb:' + s(o.board.cid) + ':' + s(o.board.propId) : o.noReply ? 'gcp:' + pid : '';
    const id = own ? s(o.id) || 'PS' + t.toString(36) + require('crypto').randomBytes(4).toString('hex') : await _D.insert(pid, 'c', 'them', s(o.by) || _D.who(p), words, o.files || []);
    const n = await _D.notify(p, id, words, { customer: s(o.customer), thread: own, noReply: !!o.noReply, calm: !!o.calm });
    return { ok: true, id, pmTold: !!(n && n.ok && Array.isArray(n.to) && n.to.length) };
  } catch (e) { delete last[k]; try { console.log('[portalsaid] ' + (e && e.message || e)); } catch (x) {} return { ok: false }; }
}
/* staff answered in one of those places (a warranty reply, a home-record reply): the reminder clock stops */
async function answered(pids, why){ for (const pid of [].concat(pids || [])) { try { await require('./portaltext.js').answered(s(pid), why); } catch (e) {} } }
module.exports = { said, answered, _D, _reset: () => { Object.keys(last).forEach(k => delete last[k]); } };
