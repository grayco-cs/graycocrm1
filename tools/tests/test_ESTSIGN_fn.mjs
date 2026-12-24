/* A PM sends his estimate from the CRM (e-mail with the PDF, "also in the portal"). The customer opens her portal, sees the estimate with "Accept & sign"
   — and can she sign it? The two calls are the ones the Send window makes (portal-sign request mailed:true, then the gate scan). Made-up people, no browser,
   nothing is sent. node tools/tests/test_ESTSIGN_fn.mjs [build] */
const X = await import('./wholepath_world.mjs'); const { H, P, call, row, step } = X; let bad = 0; const ok = (m, c, i) => { if (!c) bad++; return X.ok(m, c, i); };
const at = X.iso(-1), REF = 'sb:crm-files/' + 'ab'.repeat(32) + '.pdf', TK = 'T'.repeat(43);
let ipN = 0; const HD = () => ({ 'x-portal-token': TK, 'user-agent': 'phone ' + (++ipN) });
const world = est => { X.fresh(); H.cset('gc_portal_gate', [{ id: '_meta', since: '2026-11-01T15:00:00.000Z', gf: {}, v: 1 }]);
  H.cset('customers', [{ id: 'C1', name: 'Nora Newcomb', email: 'nora@example.test', phone: '9015550201', createdAt: at }]);
  H.cset('projects', [{ id: 'J1', name: 'Hall bath', client: 'Nora Newcomb', customerId: 'C1', clientEmail: 'nora@example.test', clientPhone: '9015550201', address: '22 Sample Ave, Memphis, TN 38104', pm: P.pm[1], status: 'estimating', createdAt: at }]);
  H.cset('estimates', [Object.assign({ id: 'E1', pid: 'J1', name: 'Hall bath', source: 'quick', status: 'Sent', totalCharge: 6000, lines: [{ id: 'l1', desc: 'Tile the hall bath', price: 6000, charge: 6000 }], createdAt: at, updatedAt: at, sentDate: X.day(-1), portalShare: true, sentPdfs: [{ id: 'v1', ref: REF, sha256: 'ab'.repeat(32), version: 1, status: 'sent', sentAt: at, via: 'crm-email', name: 'Estimate.pdf' }] }, est || {})]);
  X.DBT('gc_portal').set(TK, { token: TK, project_id: 'J1', revoked: false, created_at: at }); };
const send = async () => { const r = await call('portal-sign', { action: 'request', projectId: 'J1', kind: 'estimate', refId: 'E1', title: 'Estimate — Hall bath', amount: 6000, lines: [], docRef: REF, docName: 'Estimate.pdf', mailed: true, again: true, sentAt: at, sentVia: 'crm-email' }, 'pm'); const g = await call('portal', { action: 'gate', op: 'scan', projectId: 'J1' }, 'pm'); return [r, g]; };
const papers = async () => { const v = await call('portal-sign', { action: 'view' }, '', HD()); return (v.data.items || []).filter(x => x.kind === 'estimate'); };
const page = async () => { const v = await call('portal', { action: 'view' }, '', HD()); const d = v.data.view || v.data; return d.estimates || []; };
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
  const no = async () => (await call('portal-sign', { action: 'sign', id: 'sr_J1_estimate_E1', name: 'Nora Newcomb', agree: true, esignConsent: { agree: true, version: 't', at }, strokes: [[[0, 0], [30, 20], [60, 5], [90, 30]]] }, '', HD())).status;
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
step('6 she signs what was last sent, on the page she sees'); 
/* the fingerprint the CRM keeps with a sent PDF: the CRM's own function, taken out of index.html */
const { readFileSync } = await import('node:fs'); const IDX = readFileSync(X.BUILD + '/index.html', 'utf8'), at0 = IDX.indexOf('function contentSig(e){\n  try {'), SRC = IDX.slice(at0, IDX.indexOf('\n}\n', at0) + 3);
const HELP = IDX.slice(IDX.lastIndexOf("\nfunction s(v){", at0), at0).split('\n').filter(l => /^function (s|num)\(v\)\{/.test(l)); ok('the CRM\'s own s() and num() are used', HELP.length === 2, HELP);
const crmSig = new Function(HELP.join('\n') + '\n' + SRC + '\nreturn contentSig;')();
const REF2 = 'sb:crm-files/' + 'cd'.repeat(32) + '.pdf', NEWP = { totalCharge: 9000, lines: [{ id: 'l1', desc: 'Tile the hall bath', price: 9000, charge: 9000 }], updatedAt: X.iso(0) };
const sentRow = (ref, e, o) => Object.assign({ id: 'v' + ref.slice(13, 15), ref, sha256: ref.slice(13, 77), version: 1, status: 'sent', sentAt: at, via: 'crm-email', contentSig: crmSig(e) }, o || {});
const sentAs = e => ({ sentPdfs: [sentRow(REF, e)], sentPdf: { ref: REF, version: 1, sentAt: at } });
const go = async (o) => { X.laterBy(11 * 60e3); const v = await call('portal-sign', { action: 'view' }, '', HD()), x = (v.data.items || [])[0] || {}; const r = await call('portal-sign', Object.assign({ action: 'sign', id: 'sr_J1_estimate_E1', v: x.v, name: 'Nora Newcomb', agree: true, esignConsent: { agree: true, version: 't', at }, strokes: [[[0, 0], [30, 20], [60, 5]]] }, o || {}), '', HD()); return { x, st: r.status, d: r.data, row: row('gc_sign_requests', 'sr_J1_estimate_E1') }; };
const cannot = async (m, o, stop, card) => { const r = await all(o), msgs = X.SENT.length, c = (await page())[0] || {}, g = await go(); ok(m + ': cannot be signed', !r.sign && !r.mark && r.n === 0 && g.st >= 400 && g.row.status === 'pending' && !g.row.signed && X.SENT.length === msgs, [r, g.st, g.d]);
  if (stop) ok('… the paper can be read, and says why', g.x.status === 'stopped' && g.x.why === stop && !!g.x.doc === !!g.row.docRef, g.x); if (card) ok('… the card says we are updating it, at the price she was sent', c.hold === true && c.total === 6000 && !(c.scope || []).length, c); };
const can = async (m, o) => { const r = await all(o), c = (await page())[0] || {}, g = await go(); ok(m + ': can be signed', r.sign && r.mark && r.n === 1 && !c.hold && g.st === 200 && g.row.status === 'signed', [r, c, g.st, g.d]); };
const E0 = { name: 'Hall bath', totalCharge: 6000, lines: [{ id: 'l1', desc: 'Tile the hall bath', price: 6000, charge: 6000 }] };
for (const [w, q] of [['sent by e-mail', {}], ['asked for by hand', { req: HAND }], ['its e-mail was approved', { req: POSTED, sent: at }], ['approved for the portal', { gate: 'approved' }]]) {
  await can(w + ', nothing changed', Object.assign({ est: sentAs(E0) }, q));
  await cannot(w + ', price raised after', Object.assign({ est: Object.assign({}, sentAs(E0), NEWP) }, q), 'changed', true);
  await cannot(w + ', price lowered after, nothing kept with the PDF', Object.assign({ est: { totalCharge: 5000 } }, q), 'changed', true);
  await cannot(w + ', same price, other work', Object.assign({ est: Object.assign({}, sentAs(E0), { lines: [{ id: 'l1', desc: 'Paint only', price: 6000, charge: 6000 }] }) }, q), 'changed', true);
  await cannot(w + ', other terms', Object.assign({ est: Object.assign({}, sentAs(E0), { scopeText: 'Owner buys the tile' }) }, q), 'changed', true);
  for (const [n, j] of [['lost', { status: 'lost' }], ['cancelled', { status: 'cancelled' }], ['archived', { archived: true }], ['completed', { status: 'completed' }], ['signed on paper', { status: 'active', contractStatus: 'signed', contractSignedAt: X.iso(0), contract: 6000 }]]) await cannot(w + ', job ' + n, Object.assign({ job: j }, q), w === 'sent by e-mail' ? '' : 'closed');
  await cannot(w + ', job deleted', Object.assign({ job: { deleted: true } }, q)); }
await cannot('a newer PDF went out, the request still has the old one', { est: Object.assign({}, NEWP, { sentPdfs: [sentRow(REF, E0), sentRow(REF2, Object.assign({}, E0, NEWP), { version: 2 })], sentPdf: { ref: REF2, version: 2 } }) }, 'changed', true);
await can('the CRM noted "she sees the template" just after it took the fingerprint', { est: Object.assign({}, sentAs(E0), { customerSees: 'template' }) });
await can('extra work on a running job, a person approved it for the portal', { gate: 'approved', job: { status: 'active' } }); same('an old one on a running job, nobody approved it', await all({ job: { status: 'active' } }), false);
for (const q of ['1 LS', '12 SF', '1,200', '1,200.5 SF', '$1,200', '3.5 EA', '2 1/2 HR', '', ' ', null, 'allow', 'LS', '.5', '1e2', 0, 12]) { const E = { name: 'Hall bath', totalCharge: 6000, lines: [{ id: 'l1', desc: ' Tile the hall bath ', qty: q, unit: 'SF', price: '$6,000.00', charge: '6,000 LS' }] };
  await can('quantity ' + JSON.stringify(q) + ', nothing changed', { est: Object.assign({}, E, sentAs(E)) });
  if (q === '12 SF' || q === '1,200') { const E2 = Object.assign({}, E, { lines: [Object.assign({}, E.lines[0], { qty: '14 SF' })] }); await cannot('… 14 SF now', { est: Object.assign({}, E2, sentAs(E)) }, 'changed'); await can('… and sent again', { est: Object.assign({}, E2, sentAs(E2)) }); } }
for (const [w, q] of [['sent by e-mail', {}], ['asked for by hand', { req: HAND }], ['its e-mail was approved', { req: POSTED, sent: at }], ['approved for the portal', { gate: 'approved' }]]) for (const [n, gone] of [['deleted in the CRM', () => { H.cset('estimates', [{ id: 'E8', pid: 'J1', name: 'Other', status: 'Draft', createdAt: at }]); H.cset('gc_tombstones', { 'estimates:E1': { at: X.iso(0) } }); }], ['gone, the only one', () => H.cset('estimates', [])], ['archived', () => H.cset('estimates', [Object.assign(row('estimates', 'E1'), { archived: true })])]]) {
  await all(q); gone(); await X.sleep(+process.env.GC_CACHE_MS || 0); X.laterBy(120000); const n0 = X.SENT.length, g = await go(), l = await call('portal-sign', { action: 'list', projectId: 'J1' }, 'pm'), c = (await X.lib('../portal-sign')._ps.toSignCounts(['J1'])).J1; ok(w + ', estimate ' + n + ': cannot be signed', g.x.status !== 'pending' && g.st >= 400 && g.row.status === 'pending' && c === 0 && !l.data.items[0].inPortal && X.SENT.length === n0, [g.x, g.st, g.d, c]); }
await can('an uploaded estimate (its PDF has the numbers), its total read later', { est: { source: 'pdf', sourceRef: REF, totalCharge: 7100, sentPdfs: [{ id: 'v1', ref: REF, version: 1, status: 'sent', sentAt: at, via: 'upload' }], sentPdf: { ref: REF } }, gate: 'approved', req: { amount: null } });
await can('extra work asked for by hand after the contract was signed', { req: HAND, job: { status: 'active', contractStatus: 'signed', contractSignedAt: X.iso(-30) } });
{ await all({ est: Object.assign({}, sentAs(E0), NEWP) }); H.cset('estimates', [Object.assign(row('estimates', 'E1'), { sentPdfs: [sentRow(REF, E0), sentRow(REF2, Object.assign({}, E0, NEWP), { version: 2 })], sentPdf: { ref: REF2, version: 2 } })]);
  const seen = (await go({ name: '' })).x; ok('before: updating', seen.status === 'stopped', seen); H.cset('estimates', [Object.assign(row('estimates', 'E1'), E0, sentAs(E0))]); await X.sleep(+process.env.GC_CACHE_MS || 0); const old6 = (await go({ name: '' })).x;
  const again = () => call('portal-sign', { action: 'request', projectId: 'J1', kind: 'estimate', refId: 'E1', title: 'Estimate — Hall bath', amount: 9000, lines: [], docRef: REF2, docName: 'Estimate v2.pdf', mailed: true, again: true, sentAt: X.iso(0), sentVia: 'crm-email' }, 'pm');
  X.laterBy(5000); H.cset('estimates', [Object.assign(row('estimates', 'E1'), NEWP, { sentPdfs: [sentRow(REF, E0), sentRow(REF2, Object.assign({}, E0, NEWP), { version: 2 })], sentPdf: { ref: REF2, version: 2 } })]); await again(); await X.sleep(+process.env.GC_CACHE_MS || 0);
  let g = await go({ v: old6.v }); ok('her page was open at 6,000, 9,000 went out: her signature is refused, nothing is stored', old6.amount === 6000 && !!old6.v && g.st === 409 && g.d.newer === true && /newer version/.test(g.d.error) && g.row.status === 'pending' && !g.row.signed, [old6, g.st, g.d]);
  g = await go({ v: undefined }); ok('a page from before this change: refused too', g.st === 409 && g.row.status === 'pending', [g.st, g.d]);
  g = await go(); ok('she looks at the new one and signs: 9,000 and the new PDF', g.x.amount === 9000 && g.st === 200 && g.row.status === 'signed' && g.row.amount === 9000 && g.row.docRef === REF2, [g.st, g.d, g.row.amount]); }
{ await all({}); const g = await go({ v: undefined }); ok('a page from before this change, the paper never changed: signs', g.st === 200, [g.st, g.d]); }
{ await all({}); const C = X.lib('../portal')._core, was = C.kvListUpdate; let hit = 0; C.kvListUpdate = (k, fn, ...r) => was(k, l => { if (k === 'gc_sign_requests' && !hit++) l = l.map(x => Object.assign({}, x, { amount: 9000, docRef: REF2 })); return fn(l); }, ...r); const g = await go(); C.kvListUpdate = was;
  ok('it changes at the very moment she signs: refused inside the save', hit === 1 && g.st === 409 && g.d.newer === true && g.row.status === 'pending', [hit, g.st, g.d]); }
console.log('ESTSIGN ' + (bad ? bad + ' broken' : 'all work')); process.exit(bad ? 1 : 0);
