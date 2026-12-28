// test_CLAIMGONE_fn.mjs <build-dir> — a claim somebody archived stays away (its job made a new, empty one by itself), and the Senior Insurance PM, picked in
// Team & positions, sees every claim. Runs the page's own code without a browser. Made-up data only.
import fs from 'fs'; import path from 'path';
const ROOT = path.resolve(process.argv[2] || '.'), H = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); let good = 0, bad = 0;
const T = (m, c, i) => { c ? good++ : bad++; console.log((c ? 'ok   ' : 'FAIL ') + m + (c ? '' : ' ' + JSON.stringify(i))); };
const i0 = H.indexOf('<script id="gc-patch-claimauto">'), block = H.slice(H.indexOf('>', i0) + 1, H.indexOf('</' + 'script>', i0));
const at = '2027-01-05T10:00:00.000Z', lead = { id: 'L1', client: 'Dana Sample', name: 'Dana Sample', address: '41 Example Oak Dr', isInsurance: true, claimNumber: 'SMP-26-004417', status: 'open', createdAt: at, updatedAt: at }, job = { id: 'P1', name: 'Dana Sample water', client: 'Dana Sample', address: '41 Example Oak Dr', leadId: 'L1', isInsurance: true, claimNumber: 'SMP-26-004417', status: 'Active', createdAt: at, updatedAt: at };
const run = (projects, leads, claims) => { const W = { _crm: { projects, leads }, _gcLeadsState: leads, setTimeout() {}, addEventListener() {} }; W.window = W; new Function('window', 'document', 'localStorage', 'setTimeout', block)(W, { addEventListener() {}, readyState: 'complete', querySelector: () => null }, { getItem: () => null }, () => {}); const map = Object.fromEntries(claims.map(c => [c.id, c])); return W._gcInsAuto.list(claims.filter(c => c.deleted !== true), map).map(c => c.id); };
const L = { id: 'CLM-L-L1', leadId: 'L1', projectId: 'P1', claimNumber: 'SMP-26-004417', address: lead.address, phase: 'Inspection', updatedAt: at };
T('an insurance job with no claim: one by itself (as before)', run([job], [lead], []).join() === 'CLM-J-P1', run([job], [lead], []));
T('the lead alone: one by itself (as before)', run([], [lead], []).join() === 'CLM-L-L1', run([], [lead], []));
T('its claim is there: no second one', run([job], [lead], [L]).length === 0, run([job], [lead], [L]));
let r = run([job], [lead], [Object.assign({}, L, { deleted: true })]); T('the claim was archived: the job does not make a new empty one', r.length === 0, r);
r = run([job], [lead], [Object.assign({}, L, { deleted: true, projectId: '' })]); T('… also when the claim only knew its lead', r.length === 0, r);
r = run([], [lead], [{ id: 'CLMxyz', leadId: 'L1', deleted: true, updatedAt: at }]); T('a claim made by hand from the lead, archived: the lead does not make a new one', r.length === 0, r);
r = run([job, Object.assign({}, job, { id: 'P2', leadId: '', address: '9 Other St', claimNumber: 'SMP-26-009999', name: 'Other', client: 'Other' })], [lead], [Object.assign({}, L, { deleted: true })]); T('another job still makes its own', r.join() === 'CLM-J-P2', r);
T('tools/claimauto_block.js is the page\'s code word for word', H.includes(fs.readFileSync(path.join(ROOT, 'tools/claimauto_block.js'), 'utf8').trim()));
/* the Senior Insurance PM: the position as Team & positions writes it on the people list */
const a = H.indexOf('function insSenior(){'), code = H.slice(a, H.indexOf('\n}', a) + 2), senior = (me, role) => new Function('vasPerson', 'me', 'viewAs', 'W', 's', 'low', 'effRole', code + '\nreturn insSenior();')(() => null, () => me, () => '', { _gcPos: { state: () => ({ preset: 'insurance_pm' }) } }, v => v == null ? '' : String(v).trim(), v => String(v || '').trim().toLowerCase(), () => role);
T('position Senior Insurance PM: sees every claim', senior({ name: 'Ida', role: 'Insurance', positionId: 'senior_insurance_pm' }, 'Insurance') === true);
T('an Insurance PM: his own (as before)', senior({ name: 'Ivan', role: 'Insurance', positionId: 'insurance_pm' }, 'Insurance') === false);
T('the position without the insurance sign-in gives nothing', senior({ name: 'Pat', role: 'Project Manager', positionId: 'senior_insurance_pm' }, 'Project Manager') === false);
console.log((bad ? 'RED ' : '') + 'CLAIMGONE_fn: ' + good + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
