// subpay_node.mjs — the page's window._gcSubPay without a page (patch PAYFULL): the same rule file, a made-up calendar (paydays Dec 11, Dec 24, Jan 8, Jan 22 …)
import path from 'path'; import { createRequire } from 'module'; const require = createRequire(import.meta.url);
export function nodeSubPay(R, set) {
  const SP = require(path.join(path.resolve(R), 'netlify/functions/_lib/subpay.js')), C = SP.cal(set || { payAnchorStart: '2026-12-10' }, {}), W = globalThis.window = globalThis.window || {}, t = iv => iv.payTerms || 'friday';
  const byRule = iv => !iv.payDateOverride && /^(friday|nextpayroll)$/.test(t(iv)), info = (iv, day) => SP.where(C, { recv: iv.recvDate || iv.date, isApproved: iv.status === 'approved' || iv.approved === true, approved: iv.approvedAt, today: day });
  return W._gcSubPay = { ready: () => true, byRule, info, dateFor: d => SP.where(C, { recv: d }), dateOf: iv => iv.payDateOverride || (byRule(iv) ? info(iv).payDate : t(iv) === 'manual' ? '' : iv.payDate), paydays: (d, b, n) => SP.paydays(C, d, b, n), pmOf: () => 'Pat Sample', waitText: () => 'needs the PM\'s approval', waits: iv => iv.status !== 'approved', core: SP };
}
