// Supplier-account To-Dos (patch STOREPRICES, owner 12/15: "Every supplier account I need to make, put it on the office to-do and
// admin to-do"). Since then every office / admin sign-in gets one SUPACCT_<key> To-Do per supplier account not yet connected, and
// the newest one pops up as the 👉 / 📋 card (#gcn-card) in the bottom corner, over whatever the test wants to click.
// Tests that are not about supplier accounts call supplierAccountsConnected(onFn) before the browsers open: the made-up company has
// already connected every account, so no account To-Dos are made (the real "Mark connected" state, not a hidden card).
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
export function connectedAccounts(build){
  const CH = require(path.join(path.resolve(build || process.cwd()), 'choices-catalog.js'));
  const acc = {};
  for (const a of (CH.SUPPLIER_ACCOUNTS || [])) acc[a.key] = { connected: true, by: 'Demo Office', at: '2026-12-01T12:00:00Z' };
  return acc;
}
export function supplierAccountsConnected(onFn, build, extra){
  const accounts = connectedAccounts(build);
  onFn('store-prices', (q) => {
    const b = (q && q.body && typeof q.body === 'object') ? q.body : {};
    if (extra) { const r = extra(q); if (r !== undefined) return r; }
    if (!b.op || b.op === 'state') return { ok: true, doc: { accounts, items: {} }, catalog: {}, env: {} };
    return { ok: true };
  });
  return accounts;
}
