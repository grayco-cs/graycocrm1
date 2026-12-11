// test_DUPGROUP_cust.mjs <build-dir> — patch DUPGROUP, customers (owner 12/10, the 🧹 data check's "Possible duplicate customers (4)",
// each "same phone · same name and address": "clearly all these are same merge auto if its clear"). Made-up people only; nothing
// leaves this computer; accounts by ROLE. The data check item is made by the server's own rules (_lib/datacheck.js).
//   1. the office (not an Owner / Admin) opens the CRM → nothing is merged by itself
//   2. an Owner / Admin opens it → the 4 exact pairs (name + phone + address, after case / spaces / punctuation / phone digits) are merged:
//      the later record ARCHIVED (never deleted, mergedInto), the earlier one keeps every field it had, gets what it lacked, the
//      other's notes, the jobs that pointed at the other record, and a timeline line "Auto-merged duplicate: <name>"
//   3. NOT merged by itself: another address · a sub (same phone as a sub on the Subs list) · a staff member · different POs
//   4. the list: only the pairs that are left, each with Merge…; 🗑 Archive lists the 4 with ↩ Undo
//   5. ↩ Undo → both records back, the job points at its own record again, never merged by itself again
//   6. nobody contacted: no function call carries a customer's phone / e-mail; no pop-ups, no page errors
// SHOTS=<dir> → cust_after.png (the list after the auto-merge); BEFORE=<old build dir> also → cust_before.png (the same data, old build).
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const BUILD = path.resolve(process.argv[2] || '.');
const SHOTS = process.env.SHOTS || '', BEFORE = process.env.BEFORE ? path.resolve(process.env.BEFORE) : '';
const H = await import(pathToFileURL(process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs').href);
const DC = require(path.join(BUILD, 'netlify/functions/_lib/datacheck.js'));
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), OFFICE = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'office');
const at = d => d + 'T15:00:00.000Z';
const C = (id, name, phone, address, d, x) => Object.assign({ id, name, phone, address, type: 'homeowner', createdAt: at(d), updatedAt: at(d) }, x || {});
const CUST = [
  C('E1a', 'John Demoroth', '(901) 555-0101', '12 Oak St.', '2025-03-01', { email: 'jdemo@example.test', notes: 'side gate', company: '' }),
  C('E1b', 'john  demoroth', '901.555.0101', '12 oak st', '2026-06-01', { notes: 'dog in yard', tags: ['repeat'], city: 'Demo City' }),
  C('E2a', 'Karen Sampleford', '901-555-0102', '40 Birch Ln', '2025-04-01'),
  C('E2b', 'Karen Sampleford', '+1 901 555 0102', '40 Birch Ln', '2026-07-01'),
  C('E3a', 'Adri Testler', '9015550103', '7 Pine Ct', '2025-05-01'),
  C('E3b', 'ADRI TESTLER', '901-555-0103', '7 Pine Ct.', '2026-08-01'),
  C('E4a', 'Matt Demo Repair', '901-555-0104', '300 Cedar Ave', '2025-06-01'),
  C('E4b', 'Matt Demo Repair', '901-555-0104', '300 Cedar Ave', '2026-09-01'),
  C('N1a', 'Nora Nearby', '901-555-0105', '5 Elm St', '2025-01-01'), C('N1b', 'Nora Nearby', '901-555-0105', '7 Elm St', '2026-01-01'),
  C('N2a', 'Crew Demo', '901-555-0300', '1 Shop Rd', '2025-01-01'), C('N2b', 'Crew Demo', '901-555-0300', '1 Shop Rd', '2026-01-01'),
  C('N3a', 'Office Demo', '901-555-0400', '2 Desk St', '2025-01-01'), C('N3b', 'Office Demo', '901-555-0400', '2 Desk St', '2026-01-01'),
  C('N4a', 'Pia Twojobs', '901-555-0106', '9 Fork Rd', '2025-01-01', { po: 'A100' }), C('N4b', 'Pia Twojobs', '901-555-0106', '9 Fork Rd', '2026-01-01', { po: 'B200' })];
const JOBS = [{ id: 'PRJ_E1', name: 'Demoroth roof', client: 'John Demoroth', customerId: 'E1b', autoPO: 'R1', address: '12 Oak St', status: 'bidding', createdAt: at('2026-06-02'), updatedAt: at('2026-06-02') }];
const item = DC.todoFor(DC.analyze({ customers: CUST, projects: [], leads: [] }, Date.now()), null);
const seed = () => {
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office Admin', active: true, phone: '901-555-0400' }]);
  H.cset('customers', CUST); H.cset('projects', JOBS); H.cset('leads', []);
  H.cset('vendors', [{ id: 'S1', name: 'Crew Demo LLC', phone: '901-555-0300', isSub: true, trade: 'Roofing' }]);
  H.cset('gc_office_tasks', [item]);
};
const PH = ['5550101', '5550102', '5550103', '5550104', 'jdemo@'];
const dupRows = A => A.ev(() => [...document.querySelectorAll('.gc-a6-ov .gc-a6-row')].map(r => r.innerText.replace(/\s+/g, ' ')));
const openList = async A => { await A.ev(() => { document.querySelectorAll('.gc-a6-ov').forEach(x => x.remove()); window._gcOpenDataCheck(); }); await H.sleep(1200); };
const ready = A => H.waitFor(A, () => !!(window._gcOpenDataCheck && window._crm && (window._crm.projects || []).length >= 1 && ((window._graycoCustomers || []).length >= 16 || (window._crm.customers || []).length >= 16)), null, 40000);
ok('0 the data check (the server\'s rules) flags the 4 exact pairs and the 4 others', item.refs.filter(r => r.kind === 'dup-customer').length === 8, item.refs.map(r => r.label));

/* before: the old build, the same data */
if (BEFORE && SHOTS) {
  seed(); fs.mkdirSync(SHOTS, { recursive: true });
  const O = await H.computer('owner-before', { build: BEFORE });
  await H.signIn(O, ADMIN, 25000); await ready(O); await H.sleep(5000);
  await openList(O); await O.page().screenshot({ path: path.join(SHOTS, 'cust_before.png'), fullPage: true });
  console.log('  before (old build): ' + (await dupRows(O)).length + ' rows'); await O.close();
}

/* 1. the office */
seed();
const F = await H.computer('office', { build: BUILD });
ok('1a signed in as the office', await H.signIn(F, OFFICE, 25000)); await ready(F); await H.sleep(8000);
const fs1 = await F.ev(() => ({ st: window._gcCustDup.state(), arch: (window._graycoCustomers || window._crm.customers || []).filter(c => c.archived).length }));
ok('1 the office (not an Owner / Admin) → nothing merged by itself', !fs1.st.ran && fs1.arch === 0, fs1);
await F.close();

/* 2. the Owner */
const A = await H.computer('owner', { build: BUILD });
ok('2a signed in as the Owner (an admin)', await H.signIn(A, ADMIN, 25000)); await ready(A);
const st = await H.waitFor(A, () => { const s = window._gcCustDup.state(); return s.ran && !s.busy && s.last ? s : null; }, null, 40000);
await H.sleep(1500);
const cust = () => A.ev(() => JSON.parse(JSON.stringify(window._graycoCustomers && window._graycoCustomers.length ? window._graycoCustomers : window._crm.customers)));
let L = await cust(); const by = id => L.find(c => c.id === id);
ok('2 on opening the CRM (no timer): the 4 exact pairs merged — the later ones archived "merged into" the earlier, never deleted', st && st.last.merged.length === 4 && ['1', '2', '3', '4'].every(n => by('E' + n + 'b') && by('E' + n + 'b').archived === true && by('E' + n + 'b').mergedInto === 'E' + n + 'a' && !by('E' + n + 'b').deleted) && L.length === CUST.length, { st, arch: L.filter(c => c.archived).map(c => c.id) });
const e1 = by('E1a'), o1 = CUST[0];
ok('2b the kept record keeps every field it had', Object.keys(o1).filter(k => !/^(updatedAt|notes)$/.test(k)).every(k => JSON.stringify(e1[k]) === JSON.stringify(o1[k])) && e1.notes.startsWith('side gate'), e1);
ok('2c …gets what it lacked (city, tags) and the other\'s notes under its own', e1.city === 'Demo City' && JSON.stringify(e1.tags) === '["repeat"]' && /side gate[\s\S]*dog in yard/.test(e1.notes), { city: e1.city, tags: e1.tags, notes: e1.notes });
ok('2d an Activity line on each kept customer: "Auto-merged duplicate: <name>"', ['E1a', 'E2a', 'E3a', 'E4a'].every(id => (by(id).log || []).some(l => /^Auto-merged duplicate: /.test(l.text))) && (e1.log || []).some(l => l.text === 'Auto-merged duplicate: john  demoroth'), e1.log);
const j1 = await H.waitFor(A, () => { const j = window._crm.projects.find(p => p.id === 'PRJ_E1'); return j && j.customerId === 'E1a' ? JSON.parse(JSON.stringify(j)) : null; }, null, 45000) || await A.ev(() => JSON.parse(JSON.stringify(window._crm.projects.find(p => p.id === 'PRJ_E1'))));
ok('2e the job that pointed at the archived record now points at the kept one', j1.customerId === 'E1a', j1.customerId);
ok('3 NOT merged by itself: another address · a sub\'s phone · a staff member · different POs', ['N1a', 'N1b', 'N2a', 'N2b', 'N3a', 'N3b', 'N4a', 'N4b'].every(id => !by(id).archived && !by(id).mergedInto), L.filter(c => /^N/.test(c.id)).map(c => [c.id, c.mergedInto]));

/* 4. the list */
await openList(A);
const rows = await dupRows(A), html = await A.ev(() => (document.querySelector('.gc-a6-ov') || {}).innerText || '');
ok("4 the list: only the 4 pairs left (Merge… on each); the merged ones are gone from it", /Possible duplicate customers \(4\)/i.test(html) && ['Nora Nearby', 'Crew Demo', 'Office Demo', 'Pia Twojobs'].every(n => rows.some(r => r.includes(n) && /Merge…/.test(r))) && !rows.some(r => /Possible duplicate customers: (John|Karen)/i.test(r)), { html: html.slice(0, 600), rows });
ok('4b 🗑 Archive — merged customers (4), each with ↩ Undo', /🗑 Archive — merged customers \(4\)/i.test(html) && rows.filter(r => /Merged by itself/.test(r) && /↩ Undo/.test(r)).length === 4, rows);
if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await A.page().screenshot({ path: path.join(SHOTS, 'cust_after.png'), fullPage: true }); console.log('  shots → ' + SHOTS); }
const W1 = await A.ev(() => [].concat(...(window._gcAdmExtraWarnings || []).map(f => { try { return f() || []; } catch (e) { return []; } })).filter(w => w.id === 'data-check').map(w => ({ t: w.title, n: (w.items || []).length })));
ok('4c the ⚙ Admin card counts what is left (4)', W1.length === 1 && W1[0].n === 4 && /4 possible duplicate customers/.test(W1[0].t), W1);

/* 5. Undo */
await A.ev(() => document.querySelector('.gc-a6-ov [data-a6-undo="E1b"]').click()); await H.sleep(1500);
L = await cust();
const j2 = await A.ev(() => JSON.parse(JSON.stringify(window._crm.projects.find(p => p.id === 'PRJ_E1'))));
ok('5 ↩ Undo → E1b back (not archived), the job points at it again, E1a no longer lists it, the filled-in fields taken off', !by('E1b').archived && !by('E1b').mergedInto && j2.customerId === 'E1b' && !(by('E1a').mergedFrom || []).some(x => x.id === 'E1b') && !by('E1a').city && !/dog in yard/.test(by('E1a').notes || ''), { b: by('E1b'), a: by('E1a'), j: j2.customerId });
const again = await A.ev(() => window._gcCustDup.exact(window._graycoCustomers && window._graycoCustomers.length ? window._graycoCustomers : window._crm.customers).map(g => g.keep.id));
ok('5b …and that pair is never merged by itself again', !again.includes('E1a'), again);

/* 6 */
const sent = [...A.fn].filter(f => PH.some(p => JSON.stringify(f.body || '').replace(/\D/g, '').includes(p.replace(/\D/g, '')) && /\d/.test(p) || JSON.stringify(f.body || '').includes('jdemo@'))).map(f => f.name);
ok('6 nobody contacted: no function call carries a customer\'s phone / e-mail', !sent.length, sent);
ok('6b no pop-ups, no page errors', !A.errs.length && !A.dialogs.length, { e: A.errs.slice(0, 3), d: A.dialogs });
await A.close();
const pass = R.filter(Boolean).length;
console.log((pass === R.length ? 'DUPGROUP_cust OK ' : 'DUPGROUP_cust FAILED ') + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
