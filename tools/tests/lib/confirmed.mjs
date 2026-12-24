/* patch WALLSTOP2: a material list is made only from proven amounts. withLists(AT, C, record, rules, prices) = the same record as if a
   person had confirmed every amount first: its material lists, totals and flags are there, the items stay as they were read. Tests only. */
export const confirmedItems = (C, items) => items.map(i => (C.unproven(i) ? Object.assign({}, i, { auto: { qty: i.qty, method: i.method, confidence: i.confidence }, method: 'manual', confidence: 'manual', manual: { by: 'est@grayco.test', at: '2026-12-24T12:00:00Z', confirmed: true } }) : i));
export function withLists(AT, C, rec, rules, prices) {
  Object.keys(rec.trades || {}).forEach(k => { const t = rec.trades[k], x = AT.repriceTrade(k, Object.assign({}, t, { items: confirmedItems(C, t.items) }), rules || rec.rulesUsed, prices || {}); Object.assign(t, { materials: x.materials, total: x.total, flags: x.flags, laborHours: x.laborHours, gate: 2, madeFrom: C.listSig(t.items) }); });
  return rec;
}
