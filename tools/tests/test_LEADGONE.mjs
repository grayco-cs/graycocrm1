/* App watch 12/30 (an admin's iPhone): tapped a lead's notice, the lead was not in the CRM any more (lead-mail?peek → 404), "Opening the
   lead…" stayed up for 12 s and "Go to the app" said nothing. Does the same: signed in on a phone, opens the notice of (A) a lead that is
   gone and (B) a lead that was joined with another one.   GC_HARNESS=<harness_demo.mjs> node tools/tests/test_LEADGONE.mjs <build> */
const H = await import(process.env.GC_HARNESS), AD = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'); H.resetCloud();
const at = new Date().toISOString();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: AD, role: 'Admin', payType: 'owner', active: true }]);
H.cset('leads', Array.from({ length: 60 }, (_, i) => ({ id: 'LX' + i, name: 'Demo Lead ' + i, address: i + ' Lead Rd', stage: 'New Lead', status: 'new', createdAt: '2026-12-01T10:00:00Z' })).concat([
  { id: 'L7', name: 'Demo Caller', phone: '9015550177', address: '77 Lead Rd, Bartlett, TN', source: 'Phone call', stage: 'New Lead', status: 'new', createdAt: at },
  { id: 'L8', name: 'Demo Caller', phone: '9015550177', source: 'Website', stage: 'New Lead', status: 'new', createdAt: at, archived: true, archivedAt: at, mergedInto: 'L7', mergedAt: at, dupMerged: true }]));
let bad = 0; const ok = (n, c, x) => { console.log((c ? '✓ ' : '✗ ') + n + (x === undefined ? '' : ' — ' + x)); if (!c) bad++; };
H.onFn('lead-mail', r => { const id = r.query && (r.query.peek || (r.query.get && r.query.get('peek'))) || (/peek=([^&]+)/.exec(String(r.url || '')) || [])[1];
  if (!id) return { ok: true, entries: [] }; return id === "L7" || id === "L8" ? { ok: true, lead: { id, name: "Demo Caller", phone: "9015550177" } } : { status: 404, body: { ok: false, error: "That lead is not here." } }; });
const c = await H.computer('gone', { build: process.argv[2] || '.', phone: true, mobile: true });
await H.signIn(c, AD, 12000); await H.waitFor(c, () => (window._crm && window._crm.leads || []).length > 50 ? 1 : 0, null, 40000); await H.sleep(2500);
const url = c.page().url().split('#')[0], go = async id => { await c.page().goto('about:blank'); await c.page().goto(url + '#leads&lead=' + id, { waitUntil: 'commit' }); };
await go('LGONE'); const t0 = Date.now();
await H.waitFor(c, () => /not in the CRM/i.test((document.getElementById('gc-ll') || {}).textContent || '') ? 1 : 0, null, 9000).catch(() => {});
const say = await c.ev(() => (document.getElementById('gc-ll') || {}).textContent || '');
ok('A: a lead that is gone: says so, does not keep "Opening the lead…"', /not in the CRM/i.test(say) && !/Opening the lead/.test(say), say.slice(0, 160) + ' · ' + (Date.now() - t0) + ' ms');
if (process.env.GC_SHOTS) await c.page().screenshot({ path: process.env.GC_SHOTS + '/leadgone_phone.png' }).catch(() => {});
await H.waitFor(c, () => document.querySelector('#gc-ll .x') ? 1 : 0, null, 20000).catch(() => {});
await H.waitFor(c, () => (window._crm && window._crm.leads || []).length > 50 ? 1 : 0, null, 40000).catch(() => {});
await c.ev(() => { const b = document.querySelector('#gc-ll .x'); if (b) b.click(); });
await H.waitFor(c, () => { const h = document.getElementById('gc-leads-hub'); return h && h.getClientRects().length ? 1 : 0; }, null, 15000).catch(() => {});
ok('A: its button goes to the Leads list', await c.ev(() => { const h = document.getElementById('gc-leads-hub'), l = document.getElementById('gc-ll'); return !l && !!(h && h.getClientRects().length); }));
await H.sleep(4000); ok('A: nothing keeps waiting for it', await c.ev(() => !sessionStorage.getItem('gc_hot1_want')));
await go('L8');
await H.waitFor(c, () => { const d = document.getElementById('gcl-drawer'); return d && d.getClientRects().length ? 1 : 0; }, null, 45000).catch(() => {}); await H.sleep(1500);
const w = await c.ev(() => ({ open: window._gcLeadsHub && window._gcLeadsHub.ui().open, vis: !!(document.getElementById('gcl-drawer') || {}).offsetHeight, ll: !!document.getElementById('gc-ll') }));
ok('B: a joined lead: the lead it was joined with opens', w.open === 'L7' && w.vis && !w.ll, JSON.stringify(w));
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
