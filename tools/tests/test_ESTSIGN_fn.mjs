/* A PM sends his estimate from the CRM (e-mail with the PDF, "also in the portal"). The customer opens her portal, sees the estimate with "Accept & sign"
   — and can she sign it? The two calls are the ones the Send window makes (portal-sign request mailed:true, then the gate scan). Made-up people, no browser,
   nothing is sent. node tools/tests/test_ESTSIGN_fn.mjs [build] */
const X = await import('./wholepath_world.mjs'); const { H, P, call, row, step } = X; let bad = 0; const ok = (m, c, i) => { if (!c) bad++; return X.ok(m, c, i); };
const at = X.iso(-1), REF = 'sb:crm-files/' + 'ab'.repeat(32) + '.pdf', TK = 'T'.repeat(43);
const world = est => { X.fresh(); H.cset('gc_portal_gate', [{ id: '_meta', since: '2026-11-01T15:00:00.000Z', gf: {}, v: 1 }]);
  H.cset('customers', [{ id: 'C1', name: 'Nora Newcomb', email: 'nora@example.test', phone: '9015550201', createdAt: at }]);
  H.cset('projects', [{ id: 'J1', name: 'Hall bath', client: 'Nora Newcomb', customerId: 'C1', clientEmail: 'nora@example.test', clientPhone: '9015550201', address: '22 Sample Ave, Memphis, TN 38104', pm: P.pm[1], status: 'estimating', createdAt: at }]);
  H.cset('estimates', [Object.assign({ id: 'E1', pid: 'J1', name: 'Hall bath', source: 'quick', status: 'Sent', totalCharge: 6000, lines: [{ id: 'l1', desc: 'Tile the hall bath', price: 6000, charge: 6000 }], createdAt: at, updatedAt: at, sentDate: X.day(-1), portalShare: true, sentPdfs: [{ id: 'v1', ref: REF, sha256: 'ab'.repeat(32), version: 1, status: 'sent', sentAt: at, via: 'crm-email', name: 'Estimate.pdf' }] }, est || {})]);
  X.DBT('gc_portal').set(TK, { token: TK, project_id: 'J1', revoked: false, created_at: at }); };
const send = async () => { const r = await call('portal-sign', { action: 'request', projectId: 'J1', kind: 'estimate', refId: 'E1', title: 'Estimate — Hall bath', amount: 6000, lines: [], docRef: REF, docName: 'Estimate.pdf', mailed: true, again: true, sentAt: at, sentVia: 'crm-email' }, 'pm'); const g = await call('portal', { action: 'gate', op: 'scan', projectId: 'J1' }, 'pm'); return [r, g]; };
const papers = async () => { const v = await call('portal-sign', { action: 'view' }, '', { 'x-portal-token': TK }); return (v.data.items || []).filter(x => x.kind === 'estimate'); };
const page = async () => { const v = await call('portal', { action: 'view' }, '', { 'x-portal-token': TK }); const d = v.data.view || v.data; return d.estimates || []; };
step('1 a draft stays inside'); world({ status: 'Draft', portalShare: false, sentPdfs: [] }); { const e = await page(), t = await papers(); ok('nothing on her page, nothing to sign', !e.length && !t.length, [e, t]); }
await X.sleep(+process.env.GC_CACHE_MS || 0); X.laterBy(120000);   /* the server keeps its lists for a moment */
step('2 the PM sends it'); world(); const [r, g] = await send(); ok('the CRM takes it', r.status === 200 && r.data.ok && g.status === 200, [r.data, g.data]);
const es = await page(), it = await papers(); X.note('waiting on Approvals: ' + g.data.queued + ' · on her page: ' + es.length + ' · to sign: ' + it.length);
ok('she sees the estimate at $6,000.00', es.length === 1 && Math.abs(+es[0].total - 6000) < 0.01, es);
ok('what she sees with "Accept & sign" can be signed', !es.length || (it.length === 1 && it[0].status === 'pending' && Math.abs(+it[0].amount - 6000) < 0.01), it);
ok('if it waits for a person instead, there is a card to approve', es.length > 0 || +g.data.queued > 0, g.data);

/* ── every kind of paper: the page, "Papers to sign", the number on Home, the CRM's mark and the signature itself give the same answer ── */
const REQ = o => Object.assign({ id: 'sr_J1_estimate_E1', pid: 'J1', kind: 'estimate', refId: 'E1', title: 'Estimate — Hall bath', amount: 6000, lines: [], docRef: REF, docName: 'Estimate.pdf', auto: true, mailed: true, sentAt: at, sentVia: 'crm-email', gateKey: 'e:E1', status: 'pending', createdAt: at, updatedAt: at }, o || {});
const POSTED = { mailed: undefined, gateKey: undefined, auto: false, portalOnly: true }, HAND = { mailed: undefined, gateKey: undefined, auto: false };
const GATE = (st, o) => [{ id: '_meta', since: '2026-11-01T15:00:00.000Z', gf: {}, v: 1 }].concat(st ? [Object.assign({ id: 'e:E1', pid: 'J1', type: 'e', refId: 'E1', title: 'Hall bath', st, at: X.iso(-3), decidedAt: X.iso(-2) }, o || {})] : []);
const all = async (o) => { await X.sleep(+process.env.GC_CACHE_MS || 0); X.laterBy(120000); world(o.est); if (o.job) H.cset('projects', [Object.assign(row('projects', 'J1'), o.job)]);
  H.cset('gc_portal_gate', GATE(o.gate, o.gateRow)); H.cset('gc_sign_requests', [REQ(o.req)]); H.cset(X.lib('../portal')._core.AQ_KEY, o.sent ? [{ id: 'appr_sign_sr_J1_estimate_E1', kind: 'sign_contract', status: 'sent', sentAt: o.sent }] : []);
  const e = await page(), t = await papers(), l = await call('portal-sign', { action: 'list', projectId: 'J1' }, 'pm'), n = (await X.lib('../portal-sign')._ps.toSignCounts(['J1'])).J1;
  const no = async () => (await call('portal-sign', { action: 'sign', id: 'sr_J1_estimate_E1', name: 'Nora Newcomb', agree: true, esignConsent: { agree: true, version: 't', at }, strokes: [[[0, 0], [30, 20], [60, 5], [90, 30]]] }, '', { 'x-portal-token': TK })).status;
  const s = t.some(x => x.status === 'pending'); return { page: e.length > 0, sign: s, mark: (l.data.items || [{}])[0].inPortal === true, n, st: s ? 0 : await no(), row: rowOf() }; };
const rowOf = () => JSON.stringify(row('gc_sign_requests', 'sr_J1_estimate_E1'));
const same = (m, r, want) => ok(m + (want ? ': can be signed' : ': cannot be signed'), r.sign === want && r.mark === want && r.n === (want ? 1 : 0) && (want || r.st === 404), r);
step('3 what is on her page can be signed'); const old = X.iso(-20) > '2026-12-14T12' ? X.iso(-20) : '2026-12-16T15:00:00.000Z';
same('sent by the PM', await all({}), true); same('posted to the portal by the CRM, then sent', await all({ req: POSTED }), true);
{ const r = await all({ req: { createdAt: old, updatedAt: old, sentAt: old }, est: { updatedAt: old, createdAt: old } }); same('stuck since December', r, true); const was = JSON.stringify(REQ({ createdAt: old, updatedAt: old, sentAt: old }));
  ok('its row is not touched by opening the page', r.row === was, [r.row, was]); }
same('an uploaded one the PM approved', await all({ est: { source: 'pdf' }, gate: 'approved' }), true);
same('the "please sign" e-mail was approved and sent', await all({ est: { source: 'pdf' }, req: Object.assign({}, POSTED), sent: at }), true);
same('a person asked for the signature after the ✕', await all({ req: HAND, gate: 'rejected' }), true);
step('4 what is not on her page cannot'); 
for (const st of ['Draft', 'Not signed', 'Waiting approval', 'Needs approval']) same('"' + st + '"', await all({ est: { status: st } }), false);
same('a draft the CRM posted by itself', await all({ est: { status: 'Draft', _isDraft: true }, req: POSTED }), false);
same('✕ on Approvals', await all({ gate: 'rejected' }), false); same('✕ on Approvals, posted by the CRM', await all({ req: POSTED, gate: 'rejected' }), false);
same('✕ on Approvals after the "please sign" e-mail', await all({ req: POSTED, sent: X.iso(-4), gate: 'rejected' }), false); same('kept as a record only', await all({ gate: 'recorded' }), false);
same('✕ on one posted before the rule', await all({ req: Object.assign({}, POSTED, { createdAt: '2026-12-01T10:00:00.000Z' }), gate: 'rejected' }), false);
same('an uploaded estimate, its card still waits', await all({ est: { source: 'pdf' }, gate: 'pending' }), false); same('an uploaded estimate with no card yet', await all({ est: { source: 'pdf' } }), false); same('a Google Doc', await all({ est: { gdocUrl: 'https://docs.google.com/document/d/' + 'a'.repeat(30) + '/edit' } }), false);
same('hidden by a person', await all({ est: { portalHide: true } }), false); same('its signed version took its place', await all({ est: { signedReplacedBy: 'E2' } }), false); same('deleted', await all({ est: { deleted: true } }), false);
same('signed on paper: the card says Accepted', await all({ est: { status: 'Signed' } }), false); same('an old job (history)', await all({ job: { importedHistory: true } }), false); same('another job\'s estimate', await all({ est: { pid: 'J9' } }), false); same('no such estimate', await all({ req: { refId: 'E77', gateKey: 'e:E77' } }), false);
same('switched off on 📄 Paperwork', await all({ job: { paperPortal: { sel: { proposal: false }, estId: 'E1' } } }), false);
{ const r = await all({ req: { status: 'void' } }); ok('taken back: cannot be signed', !r.sign && !r.mark && r.n === 0 && r.st === 404, r); }
step('5 nobody is written to'); { await all({ req: { createdAt: old, updatedAt: old, sentAt: old }, est: { updatedAt: old, createdAt: old } }); X.SENT.length = 0; const aq = JSON.stringify(X.rows(X.lib('../portal')._core.AQ_KEY));
  await page(); await papers(); await call('portal-sign', { action: 'list', projectId: 'J1' }, 'pm'); const n1 = X.SENT.length;
  ok('opening the page and the job: 0 messages, no card, the request as it was', n1 === 0 && JSON.stringify(X.rows(X.lib('../portal')._core.AQ_KEY)) === aq, X.SENT);
  const f = await X.lib('../portal-sign')._ps.runFollowups({}); await X.clockRun('portal-reminders'); ok('the hourly reminders: 0 messages', X.SENT.length === 0, [f, X.SENT]); X.note('cards from the hourly run (a person sends them): ' + X.rows(X.lib('../portal')._core.AQ_KEY).map(x => x.kind).join(', ')); }
console.log('ESTSIGN ' + (bad ? bad + ' broken' : 'all work')); process.exit(bad ? 1 : 0);
