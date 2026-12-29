// test_LEADDUP_fn.mjs <build-dir> — patch LEADDUP (owner 12/29: the office's Approvals says "Leads 181", rows of "Possible duplicate lead —
// same e-mail, differs in name": "something isn't right and something can be done better automatically"; 12/21: "it's either a duplicate or it's not").
// Offline, made-up people only; the cloud is an in-memory gc_kv.
//   A  the owner's case: one contractor, 20 bids → no card, no join        B  two different bids are never joined by themselves
//   C  the same bid = one lead; two contractors on one project stay        D  homeowners
//   E  the server when a lead is filed (guardLead, fileLead)               F  181 waiting cards: looked at again, once; safe twice
//   G  the nightly sweep, the 15-minute tidy, an old page that still asks  H  what the kept lead said before is remembered
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } };
const NOW = Date.now(), ISO = t => new Date(NOW - t).toISOString(), DAY = 864e5, clone = v => JSON.parse(JSON.stringify(v));
const cloud = new Map(); let tick = 0, writes = {};
const res = (status, body) => ({ ok: status < 400, status, json: async () => clone(body), text: async () => JSON.stringify(body), headers: { get: () => 'application/json' } });
const dv = v => decodeURIComponent(String(v || ''));
globalThis.fetch = async (url, o) => {
  url = String(url); o = o || {}; const m = (o.method || 'GET').toUpperCase(); let u; try { u = new URL(url); } catch (e) { return res(500, {}); }
  if (u.hostname !== 'example-test.supabase.co') return res(500, { error: 'offline in tests' });
  if (u.pathname === '/rest/v1/gc_kv') {
    const k = u.searchParams.get('key') || '', put = (key, value) => { writes[key] = (writes[key] || 0) + 1; const r = { key, value, updated_at: new Date(NOW + (++tick)).toISOString() }; cloud.set(key, r); return r; };
    if (m === 'POST') { const b = JSON.parse(o.body); return res(201, (Array.isArray(b) ? b : [b]).map(x => put(x.key, x.value))); }
    if (m === 'PATCH') { const key = dv(k).replace(/^eq\./, ''), r = cloud.get(key), at = dv(u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return res(200, []); return res(200, [put(key, JSON.parse(o.body || '{}').value)]); }
    const keys = k.startsWith('in.') ? dv(k.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => cloud.has(x)).map(x => cloud.get(x)));
  }
  if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return res(404, { code: 'PGRST205', message: 'schema cache' });
  return res(m === 'POST' ? 201 : 200, []);
};
Object.assign(process.env, { SUPABASE_URL: 'https://example-test.supabase.co', SUPABASE_SERVICE_KEY: 'sb_secret_test_only', CUST_QUIET_OFF: '1', SPAM_AI_OFF: '1', SPAM2_FILE_OFF: '1', LEAD_INTAKE_ALERTS: '0', PORTAL_MAIL_OFF: '1' });
const kvSet = (k, v) => cloud.set(k, { key: k, value: JSON.stringify(v), updated_at: new Date(NOW + (++tick)).toISOString() });
const kvGet = k => { const r = cloud.get(k); if (!r) return []; return typeof r.value === 'string' ? JSON.parse(r.value) : clone(r.value); };
const G = require(path.join(BUILD, 'dupes-core.js')), DUP = require(FN + '/_lib/dupes.js');
const need = (o, k) => typeof o[k] === 'function' ? o[k] : () => ({ missing: true });

const GC = { name: 'Pat Planner', email: 'plans@example-gc.com', phone: '901-555-0100' };
const NAMES = ['Oak School', 'Pine School', 'Elm Library', 'Cedar Clinic', 'Maple Fire Station', 'Birch Town Hall', 'Willow Gym', 'Aspen Office', 'Holly Church', 'Laurel Market', 'Magnolia Hotel', 'Dogwood Depot', 'Hickory Bank', 'Poplar Jail', 'Walnut Pool', 'Juniper Arena', 'Spruce Garage', 'Sycamore Museum', 'Cypress Lab', 'Redbud Theater'];
let n = 0; const L = (id, o) => Object.assign({ id, status: 'new', createdAt: ISO(40 * DAY - (n++) * 60000) }, o);
const bid = (id, name, o) => L(id, Object.assign({ name: name + ' Renovation', source: 'Bid invite', type: 'Commercial', contact: GC }, o));
const cmp = (a, b, o) => G.compare('lead', a, b, o || {});

console.log('A one contractor, 20 bids');
const bids = NAMES.map((x, i) => bid('B' + i, x)), sw = G.sweep({ leads: bids }, { cap: 500 });
ok(sw.cards.length === 0 && sw.merges.length === 0, 'A1 20 bids from one contractor: no card and nothing joined', { cards: sw.cards.length, merges: sw.merges.length });
const cg = G.guard('lead', bids.slice(0, 19), bids, { listKey: 'leads' });
ok(cg.list.length === 20 && !cg.likely.length && !cg.merged.length, 'A2 the 20th bid typed / imported on the page: added, nothing asked', { n: cg.list.length, likely: cg.likely.length });

console.log('B two different bids');
const two = (m, a, b) => { const r = cmp(a, b); ok(r.outcome === 'none' && !r.maybe, m, r); };
two('B1 "Oak School Renovation" / "Pine School Renovation", no address', bid('a', 'Oak School'), bid('b', 'Pine School'));
two('B2 … with the same company on both', bid('a', 'Oak School', { client: 'Example GC' }), bid('b', 'Pine School', { client: 'Example GC' }));
two('B3 … with two addresses', bid('a', 'Oak School', { address: '12 Oak St' }), bid('b', 'Pine School', { address: '99 Pine Rd' }));
two('B4 the same name with another number', bid('a', 'Oak School Phase 1'), bid('b', 'Oak School Phase 2'));
two('B5 the same name with another bid number', bid('a', 'Roof', { bidNumber: 'ITB 2026-014' }), bid('b', 'Roof', { bidNumber: 'ITB 2026-019' }));
two('B6 a Lead Inbox item (title) from the same sender', { id: 'LI-1', status: 'new', title: 'Oak School Renovation', gc: 'Example GC', contact: GC }, { id: 'LI-2', status: 'new', title: 'Pine School Renovation', gc: 'Example GC', contact: GC });
ok(cmp(bid('a', 'Oak School', { address: '12 Oak St', bidDue: '2026-01-10' }), bid('b', 'Oak School', { address: '12 Oak St', bidDue: '2026-12-10' })).outcome === 'none', 'B7 last year\'s bid and this year\'s at one school');

console.log('C the same project');
const one = (m, a, b) => ok(cmp(a, b).outcome === 'exact', m, cmp(a, b));
one('C1 the same bid twice (name, address)', bid('a', 'Oak School', { address: '12 Oak St' }), bid('b', 'Oak School', { address: '12 Oak Street' }));
one('C2 "Invitation to bid: …" is the same project', bid('a', 'Oak School'), bid('b', 'Invitation to bid: Oak School'));
one('C3 the same bid number, the name written differently', bid('a', 'Oak School', { bidNumber: 'ITB 2026-014' }), bid('b', 'Oak School Roof and', { bidNumber: 'ITB-2026-014' }));
one('C4 the same address, nearly the same name', bid('a', 'Oak School', { address: '12 Oak St' }), bid('b', 'Oak School Roof', { address: '12 Oak St' }));
one('C5 a permit scanned twice', L('a', { name: 'Harbor Lofts', source: 'Permit', address: '500 Front St' }), L('b', { name: 'Harbor Lofts', source: 'Permit', address: '500 Front Street' }));
const gc2 = cmp(bid('a', 'Oak School', { gc: 'Example GC', address: '12 Oak St' }), bid('b', 'Oak School', { gc: 'Second Builders', address: '12 Oak St', contact: { name: 'Lee Second', email: 'bids@second-gc.com' } }));
ok(gc2.outcome === 'none' && gc2.maybe === true && /another contractor/.test(gc2.why), 'C6 two contractors on one project: not joined here (the Lead Inbox lists both on one lead), a quiet line', gc2);
const BM = require(FN + '/_lib/bid-merge.js');
ok(BM.groups([bid('a', 'Oak School', { gc: 'Example GC', address: '12 Oak St', inboxId: 'x' }), bid('b', 'Oak School', { gc: 'Second Builders', address: '12 Oak St', inboxId: 'y' })]).length === 1, 'C7 … and "one lead per project" still finds them');
const gen = cmp(L('a', { name: 'Roof Replacement', source: 'Bid invite', contact: GC }), L('b', { name: 'Roof Replacement', source: 'Bid invite', contact: GC }));
ok(gen.outcome === 'none' && gen.maybe, 'C8 "Roof Replacement" twice with nothing else: not sure, both stay, no card', gen);

console.log('D homeowners');
const H = (id, nm, ph, o) => L(id, Object.assign({ name: nm, source: 'Website', contact: { name: nm, phone: ph } }, o));
one('D1 the same person calls twice', H('a', 'Pat Sample', '901-555-0101'), H('b', 'Pat Sample', '9015550101'));
one('D2 the address comes later', H('a', 'Pat Sample', '901-555-0101'), H('b', 'Patricia Sample', '9015550101', { address: '4 Birch Ln' }));
one('D3 a missed call and then the form ("New caller")', H('a', 'New caller · 12/5 9:30 AM', '901-555-0101'), H('b', 'Pat Sample', '9015550101'));
one('D4 "Google LSA" and then the name', H('a', 'Google LSA', '901-555-0101'), H('b', 'Pat Sample', '9015550101'));
two('D5 the same person, a second house: two leads', H('a', 'Pat Sample', '901-555-0101', { address: '4 Birch Ln' }), H('b', 'Pat Sample', '901-555-0101', { address: '77 Lake Dr' }));
const cpl = cmp(H('a', 'Pat Sample', '901-555-0101'), H('b', 'Lee Sample', '901-555-0101'));
ok(cpl.outcome === 'none' && cpl.maybe, 'D6 only the last name is the same: not joined, a quiet line', cpl);
one('D7 husband and wife about one house', H('a', 'Pat Sample', '901-555-0101', { address: '4 Birch Ln' }), H('b', 'Lee Sample', '901-555-0101', { address: '4 Birch Lane' }));
const rent = [1, 2, 3].map(i => H('R' + i, 'Rory Landlord', '901-555-0103', { address: i + '0 Rental Rd' })), noAddr = H('R9', 'Kim Tenant', '901-555-0103'), rs = G.sweep({ leads: rent.concat([noAddr]) }, {});
ok(!rs.cards.length && !rs.merges.length, 'D8 a phone on 3 addresses is not an identity', rs.merges);
const amb = G.sweep({ leads: [H('a', 'Pat Sample', '901-555-0101', { address: '4 Birch Ln' }), H('b', 'Pat Sample', '901-555-0101', { address: '77 Lake Dr' }), H('c', 'Pat Sample', '901-555-0101')] }, {});
ok(!amb.merges.length, 'D9 a call that fits both of her houses joins neither by itself', amb.merges);
two('D10 our own address / a no-reply sender is not an identity', L('a', { name: 'Ana One', contact: { name: 'Ana One', email: 'office@grayco-cs.com' } }), L('b', { name: 'Ana Two', contact: { name: 'Ana Two', email: 'office@grayco-cs.com' } }));
ok(cmp(H('a', 'Pat Sample', '901-555-0101', { status: 'won' }), H('b', 'Pat Sample', '901-555-0101')).outcome === 'none', 'D11 a won lead and a new call: a repeat customer');

console.log('E filing on the server');
ok(DUP.guardLead([bid('a', 'Oak School')], bid('b', 'Pine School')) === null, 'E1 a second bid is never folded into the first');
ok((DUP.guardLead([H('a', 'Pat Sample', '901-555-0101')], H('b', 'Pat Sample', '9015550101')) || {}).id === 'a', 'E2 the same homeowner is');
const WI = require(FN + '/website-intake.js')._lib; ['projects', 'customers', 'gc_deleted_projects', 'gc_lead_inbox'].forEach(k => kvSet(k, []));
const form = o => WI.fileLead(Object.assign({ type: 'commercial', name: 'Pat Planner', company: 'Example GC', email: 'plans@example-gc.com', phone: '', address: '', message: 'Please bid.' }, o), { customer: null, screened: true });
const f1 = await form({ project: 'Oak School', bidDue: '2027-02-01' }), f2 = await form({ project: 'Pine School', bidDue: '2027-02-09', phone: '901-555-0100' });
ok(f1.action === 'added' && f2.action === 'added' && kvGet('gc_lead_inbox').length === 2, 'E3 the website: two projects of one company are two leads', [f1.action, f2.action]);
const f3 = await form({ project: 'Oak School', bidDue: '2027-02-01', message: 'Did you get our bid request?', phone: '901-555-0199' });
ok(f3.action === 'merged' && f3.id === f1.id, 'E4 … and the same project again joins its lead, the touch kept', [f3.action, f3.id]);

console.log('F 181 waiting cards');
kvSet('gc_approval_queue', []); kvSet('gc_srv_apply', []); kvSet('gc_dup_notdup', []); kvSet('gc_dup_log', []);
const homes = [H('H1', 'Pat Sample', '901-555-0101'), H('H2', 'Pat Sample', '901-555-0101', { address: '4 Birch Ln' }), H('H3', 'Ari Couple', '901-555-0102'), H('H4', 'Bo Couple', '901-555-0102')];
const leads = bids.concat(homes), mk = (a, b, i) => { const c = DUP.cardFor({ kind: 'lead', a, b, same: ['e-mail'], differs: ['name'], pairKey: G.pairKey('lead', a, b), listKey: 'leads' }); return Object.assign(c, { status: 'waiting', step: 'admin', steps: ['admin'], createdAt: ISO(2 * DAY) }); };
const cards = []; for (let i = 0; i < 20 && cards.length < 178; i++) for (let j = i + 1; j < 20 && cards.length < 178; j++) cards.push(mk(bids[i], bids[j]));
cards.push(mk(homes[0], homes[1]), mk(homes[2], homes[3]), mk(bids[0], { id: 'GONE1', name: 'Gone' }));
const other = [Object.assign(mk({ id: 'J1' }, { id: 'J2' }), { id: 'job_card' }), { id: 'x1', kind: 'invoice', status: 'waiting', title: 'Invoice' }]; other[0].meta.dup.kind = 'job';
kvSet('gc_approval_queue', cards.concat(other)); kvSet('leads', leads);
kvSet('gc_srv_apply', [{ id: 'w1', op: 'dup_merge', status: 'approved', approvedBy: 'Duplicate guard — exact copy (same e-mail)', data: { kind: 'lead', listKey: 'leads', keepId: 'B0', dupId: 'B1', auto: true } }, { id: 'w2', op: 'dup_merge', status: 'approved', approvedBy: 'Office Sample', data: { kind: 'lead', listKey: 'leads', keepId: 'B2', dupId: 'B3' } },
  { id: 'w3', op: 'dup_merge', status: 'approved', approvedBy: 'Office Sample', data: { kind: 'lead', listKey: 'leads', keepId: 'H3', dupId: 'H4' } }, { id: 'w4', op: 'dup_merge', status: 'approved', data: { kind: 'invoice', keepId: 'I1', dupId: 'I2' } }]);
ok(cards.length === 181, 'F0 181 cards wait, as on the picture', cards.length);
const IB = require(FN + '/_lib/apprinbox.js'); writes = {}; const t0 = Date.now(), t1 = await IB.slimSweep({ data: { projects: [] } }), took = Date.now() - t0;
let aq = kvGet('gc_approval_queue'); const lw = l => l.filter(x => x.status === 'waiting' && x.kind === 'dup_review' && x.meta.dup.kind === 'lead');
ok(lw(aq).length === 0 && aq.length === 183, 'F1 the 15-minute tidy: 0 lead cards wait, none deleted', { wait: lw(aq).length, all: aq.length, t1 });
ok(took < 8000 && writes.gc_approval_queue <= 2, 'F2 all in one go: one save of the list, ' + took + ' ms', { took, writes });
ok(aq.filter(x => x.status === 'waiting').map(x => x.id).join() === 'job_card,x1', 'F3 the job card and the invoice still wait');
const st = aq.find(x => x.id === cards[0].id); ok(/^Not a duplicate, closed by itself/.test(st.why || '') && st.archivedAt && st.html, 'F4 each says why, and is kept', st && st.why);
const ap = kvGet('gc_srv_apply'), jn = ap.filter(x => /^apply_dupx_/.test(x.id));
ok(jn.length === 1 && jn[0].data.keepId === 'H1' && jn[0].data.dupId === 'H2' && jn[0].status === 'approved', 'F5 the one real duplicate is joined by itself', jn.map(x => x.data));
ok(['w1', 'w2'].every(i => ap.find(x => x.id === i).status === 'done') && ['w3', 'w4'].every(i => ap.find(x => x.id === i).status === 'approved'), 'F6 joins of two different bids that still waited are stopped; a person\'s join and the invoice stay', ap.map(x => x.id + x.status));
const nd = kvGet('gc_dup_notdup'); ok(nd.length === 178 && !nd.some(x => /H3/.test(x.pairKey)), 'F7 the 178 pairs of different bids are remembered (the unsure one is not)', nd.length);
const snap = ['gc_approval_queue', 'gc_srv_apply', 'gc_dup_notdup', 'gc_dup_log'].map(k => JSON.stringify(kvGet(k))).join(); const t2 = await need(DUP, 'tidyLeads')({});
ok(snap === ['gc_approval_queue', 'gc_srv_apply', 'gc_dup_notdup', 'gc_dup_log'].map(k => JSON.stringify(kvGet(k))).join() && t2.cards === 0, 'F8 run again: nothing changes', t2);
kvSet('gc_approval_queue', [mk(bids[0], bids[1])]); kvSet('leads', []); await need(DUP, 'tidyLeads')({});
ok(lw(kvGet('gc_approval_queue')).length === 1, 'F9 the leads cannot be read: the cards wait for the next run');

console.log('G night + old pages');
kvSet('leads', leads); kvSet('gc_approval_queue', []); kvSet('gc_srv_apply', []); kvSet('gc_dup_notdup', []); const rn = await DUP.run();
ok(rn.cards === 0 && kvGet('gc_approval_queue').length === 0 && kvGet('gc_srv_apply').length === 1, 'G1 the nightly check: no lead card, the one real duplicate joined', rn);
const pq = await DUP.queue({ pairs: [{ kind: 'lead', listKey: 'leads', a: { id: 'B0' }, b: { id: 'B1' }, same: ['e-mail'], differs: ['name'] }] }, { name: 'Office Sample' }, { queueApproval: async () => true });
ok(pq.out.queued === 0 && pq.out.skipped === 1, 'G2 an old open page that still asks about leads makes no card', pq.out);

console.log('H the join');
const mg = G.merge('lead', Object.assign(H('a', 'Pat Sample', '901-555-0101'), { notes: 'Gate code 12.', stage: 'Estimating' }), H('b', 'New caller · 12/5 9:30 AM', '901-555-0101', { address: '4 Birch Ln', notes: 'Called again.', stage: 'New Lead', updatedAt: ISO(0) }), {});
const e = mg.kept.mergedFrom[0]; ok(mg.kept.name === 'Pat Sample' && mg.kept.stage === 'Estimating' && mg.kept.address === '4 Birch Ln' && /Gate code/.test(mg.kept.notes) && /Called again/.test(mg.kept.notes), 'H1 "New caller" never renames Pat Sample or sets the lead back to New; the touch is kept', [mg.kept.name, mg.kept.stage]);
ok(e.was && e.was.notes === 'Gate code 12.' && e.was.address === null, 'H2 what the kept lead said before is remembered (so a join can be taken back exactly)', e);
console.log('I the page');
{
  const vm = require('vm'), fs = require('fs'), W = { console, setTimeout, Date, Promise, fetch: () => Promise.resolve({ json: () => ({}) }) }; W.window = W; W.document = { createElement: () => ({ style: {}, setAttribute(){}, remove(){} }), body: { appendChild(){} } };
  W._crm = { leads: clone(leads) }; vm.createContext(W); ['dupes-core.js', 'nodupes.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(BUILD, f), 'utf8'), W));
  W._setLeads = f => { W._crm.leads = typeof f === 'function' ? f(W._crm.leads) : f; };
  const go = (k, d, x) => W._gcNoDupes.applyMerge(Object.assign({ op: 'dup_merge', approvedBy: 'Office Sample', data: { kind: 'lead', listKey: 'leads', keepId: k, dupId: d } }, x)), arch = () => W._crm.leads.filter(l => l.archived).map(l => l.id).join();
  const r1 = go('B0', 'B1', { approvedBy: 'Duplicate guard — exact copy (same e-mail)' }), r2 = go('B2', 'B3'), r3 = go('H3', 'H4', { approvedBy: 'Duplicate guard — exact copy' });
  ok(arch() === '' && r1.ok && r2.ok && r3.ok && /both stay/.test(r1.note + r2.note), 'I1 a waiting join of two different bids is not applied: both stay (automatic, or pressed on an old card)', [r1, r2, r3, arch()]);
  const r4 = go('H1', 'H2', { approvedBy: 'Duplicate guard — exact copy' }), r5 = go('H3', 'H4');
  ok(r4.ok && r5.ok && arch() === 'H2,H4', 'I2 the real duplicate is joined; so is the unsure pair a person pressed', [r4, r5, arch()]);
}
console.log('J put back');
{
  let LJ = null; try { LJ = require(path.join(BUILD, 'leadjoin.js')); } catch (e) {} LJ = LJ || { find: () => [], putBack: () => ({ lists: {}, undo: {}, n: 0 }), takeBack: () => ({}), maybe: () => [] };
  const A = bid('LEADIN-1', 'Oak School', { address: '12 Oak St', notes: 'Oak: walk Friday.', inboxId: 'LI-1', stage: 'Estimating', docs: [{ ref: 'oak.pdf' }], projectName: '', updatedAt: ISO(30 * DAY) }), B = bid('LEADIN-2', 'Pine School', { address: '99 Pine Rd', bidDue: '2027-02-02', notes: 'Pine: bond.', inboxId: 'LI-2', stage: 'New Lead', docs: [{ ref: 'pine.pdf' }], updatedAt: ISO(20 * DAY) });
  const by = 'Duplicate guard — exact copy (same e-mail)', m = G.merge('lead', A, B, { by }), good = G.merge('lead', homes[0], homes[1], { by });
  const old = m2 => { const k = clone(m2.kept); k.mergedFrom.forEach(x => delete x.was); return k; }, inbox = [{ id: 'LI-1', title: 'Oak School Renovation', address: '12 Oak St', bidDue: '', contact: GC, source: 'Bid invite' }];
  const P0 = [{ id: 'P1', leadId: 'LEADIN-1', repointedFrom: 'LEADIN-2' }, { id: 'P2', leadId: 'LEADIN-1' }], same = (x, y) => ['name', 'address', 'bidDue', 'notes', 'docs', 'stage', 'inboxId', 'contact'].filter(f => JSON.stringify(x[f] || '') !== JSON.stringify(y[f] || ''));
  let st = { leads: [clone(m.kept), clone(m.archived), good.kept, good.archived], projects: clone(P0) };
  let rows = LJ.find(st.leads, [], G); ok(rows.length === 1 && rows[0].dupId === 'LEADIN-2' && rows[0].dup === 'Pine School Renovation' && rows[0].keep === 'Oak School Renovation' && !rows[0].person, 'J1 the one wrong join is found, both names; the right one is not', rows);
  let r = LJ.putBack(st, rows, [], { by: 'Owner Sample' }), a1 = (r.lists.leads || [])[0] || {}, b1 = (r.lists.leads || [])[1] || {};
  ok(r.n === 1 && !b1.archived && !b1.mergedInto && G.live(b1) && !same(a1, A).length && !same(b1, B).length, 'J2 put back: both exactly as they were (name, address, due, notes, files, stage)', [same(a1, A), same(b1, B)]);
  ok((r.lists.projects || []).map(p => p.leadId).join() === 'LEADIN-2,LEADIN-1', 'J3 the job that was moved goes back to its lead, the other stays', r.lists.projects);
  ok(LJ.find(r.lists.leads || [], [], G).length === 0 && G.sweep({ leads: r.lists.leads || [] }, {}).merges.length === 0, 'J4 never joined again, and the line is gone');
  const st2 = Object.assign({}, st, r.lists), tb = LJ.takeBack(st2, r.undo || { before: {} }); ok((tb.leads || [])[1] && tb.leads[1].archived === true && tb.leads[0].name === m.kept.name && tb.projects[0].leadId === 'LEADIN-1', 'J5 Undo: joined as before');
  st = { leads: [old(m), clone(m.archived)], projects: clone(P0) }; rows = LJ.find(st.leads, inbox, G); r = LJ.putBack(st, rows, inbox, {}); const a2 = (r.lists.leads || [])[0] || {};
  ok(rows.length === 1 && a2.name === A.name && a2.address === A.address && a2.notes === A.notes && a2.docs.length === 2 && !rows[0].lost.length, 'J6 an old join (nothing remembered): its own name and address come from the Lead Inbox; its files stay', [rows, same(a2, A)]);
  const L3 = [old(m), clone(m.archived)], C3 = bid('LEADIN-3', 'Elm Library', { address: '5 Elm St', updatedAt: ISO(DAY) }), m3 = G.merge('lead', L3[0], C3, { by }); m3.kept.mergedFrom.forEach(x => delete x.was); rows = LJ.find([m3.kept, L3[1], m3.archived], [], G);
  ok(rows.length === 2 && rows.some(x => x.lost.includes('name')) && rows.every(x => x.keep === ''), 'J7 three bids in one, its own name gone everywhere: both are found, and the list says what cannot be restored', rows);
  r = LJ.putBack({ leads: [m3.kept, L3[1], m3.archived] }, rows, [], {}); ok(r.n === 2 && r.lists.leads.filter(G.live).length === 3 && r.lost > 0, 'J8 all three are open again', r.n);
  const pm = G.merge('lead', A, B, { by: 'Office Sample', why: 'approved: Possible duplicate lead' }); rows = LJ.find([pm.kept, pm.archived], [], G); ok(rows.length === 1 && rows[0].person === true, 'J9 a join a person pressed is marked (not in "all")', rows);
  ok(LJ.maybe(homes[2], leads, G).map(x => x.id).join() === 'H4' && !LJ.maybe(bids[0], leads, G).length, 'J10 the quiet line: only the unsure pair', LJ.maybe(homes[2], leads, G));
}
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
