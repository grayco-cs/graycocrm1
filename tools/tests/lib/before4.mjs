/* Owner 12/24 (_lib/newcust.js): from January 8 on automatic messages go only to people first added on or after that day.
   off(): switches the rule off for tests of other things. check(): Tuesday January 12, noon Central: the CRM makes a reminder for a customer from before
   and one for a new customer, an admin approves both → { old, fresh } = how many messages each would have got. */
import path from 'path';
const NC = (req, FN) => req(path.join(FN, '_lib/newcust.js'));
export function off(req, FN){ NC(req, FN)._t.set({ off: true }); }
export async function check({ req, FN, C, admin, pid, oldTo, sent, addLead }){
  const RD = globalThis.Date, T0 = RD.parse('2027-01-12T18:00:00Z'), r0 = RD.now(); const now = () => T0 + 1;
  class D extends RD { constructor(...a){ if (a.length) super(...a); else super(now()); } static now(){ return now(); } }
  const P = req(path.join(FN, '_lib/pause.js')), clk = P._clock && P._clock.now, newTo = 'nina.new@sample-new.test'; void r0;
  try {
    globalThis.Date = D; if (P._clock) P._clock.now = now; NC(req, FN)._reset(); NC(req, FN)._t.set(null); P.reset();
    await addLead({ id: 'LNEW4', name: 'Nina New', email: newTo, createdAt: '2027-01-12T15:00:00.000Z' }); try { C._reset(); } catch (e) {} NC(req, FN)._reset();
    const n = a => sent().filter(m => JSON.stringify(m.to || m.To || '').includes(a)).length, out = {}, b0 = n(oldTo), b1 = n(newTo);
    for (const [id, to, p] of [['b4_old', oldTo, pid], ['b4_new', newTo, '']]) {
      await C.queueApproval({ id, kind: 'payment_reminder', pid: p, jobName: 'Sample', pm: null, to, subject: 'Reminder ' + id, html: '<p>Reminder</p>', attachments: [], meta: {} });
      const r = await C.approvalAction({ op: 'approve', id }, admin); out[id] = r && r.out && { sent: r.out.sent, error: r.out.error, note: r.out.item && r.out.item.note };
    }
    return { old: n(oldTo) - b0, fresh: n(newTo) - b1, out };
  } finally { globalThis.Date = RD; if (P._clock) P._clock.now = clk; NC(req, FN)._reset(); off(req, FN); P.reset(); }
}
