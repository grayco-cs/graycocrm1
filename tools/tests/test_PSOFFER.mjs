// test_PSOFFER.mjs [worktree] — patch PSOFFER (GrayCo's 💲 offer to ONE sub for ONE trade) + the Mississippi contractor's tax on the review.
// Offline: the REAL _lib/psoffer.js / planscope.js / planscope.js endpoint with every outside call replaced in _D (rows in memory). Made-up subs.
//   O. offers: who may make them, who they may go to, the sub's allow-listed view (only their own trade), edit / withdraw (archived),
//      Accept / Counter = their bid, Decline, notify (no amount in the notice)
//   M. MS tax by the job site's state (MS → 3.5 % built in, TN → none); an offer is never taxed
// Usage: node tools/tests/test_PSOFFER.mjs [worktree]
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ok   ' : '  FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); };
process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-test'; process.env.CRM_URL = 'https://crm.example.test';
globalThis.fetch = async (u) => { throw new Error('no network in this test: ' + u); };
const O = require(path.join(FN, '_lib/psoffer.js')), P = require(path.join(FN, '_lib/planscope.js')), F = require(path.join(FN, 'planscope.js'));

/* ── the world ── */
let T = Date.parse('2027-01-18T10:00:00-06:00');
const OFF = {}, BIDROWS = {}, NOTES = [];
const JOBS = {
  job_o1: { id: 'job_o1', title: 'Sample Clinic Fit-out', poNumber: 'H901', status: 'open', address: '1 Union Ave, Memphis, TN 38103', tradeScopes: [{ id: 'ts1', trade: 'Drywall', scope: 'INCLUDES:\n• Board' }, { id: 'ts2', trade: 'Paint', scope: 'INCLUDES:\n• Walls' }] },
  job_ms: { id: 'job_ms', title: 'Sample Southaven Retail', poNumber: 'H902', status: 'open', address: '55 Goodman Rd, Southaven, MS 38671', tradeScopes: [{ id: 'ts3', trade: 'Drywall', scope: 'x' }] } };
const AUD = [{ email: 'a@sub.test', how: 'invited', userId: 'u_a', company: 'Sample Walls A', trades: ['Drywall'] }, { email: 'b@sub.test', how: 'invited', userId: 'u_b', company: 'Sample Board B', trades: ['Drywall'] },
  { email: 'p@sub.test', how: 'public', userId: 'u_pub', company: 'Sample Public', trades: ['Drywall'] }];
const PREF = [{ userId: 'u_c', email: 'c@sub.test', company: 'Sample Paint C', trade: 'Paint' }];
let n = 0;
Object.assign(O._D, {
  now: () => T, uid: () => 'pso_t' + (++n),
  get: async id => OFF[id] ? JSON.parse(JSON.stringify(OFF[id])) : null,
  put: async o => { OFF[o.id] = JSON.parse(JSON.stringify(o)); },
  ofJob: async j => Object.values(OFF).filter(o => o.jobId === j).map(o => JSON.parse(JSON.stringify(o))),
  ofSub: async u => Object.values(OFF).filter(o => o.userId === u).map(o => JSON.parse(JSON.stringify(o))),
  jobRow: async id => JOBS[id] ? JSON.parse(JSON.stringify(JOBS[id])) : null,
  audience: async () => AUD, bids: async () => [], preferred: async () => PREF,
  takeoff: async () => ({ trades: { Drywall: { total: 48200, approved: { by: 'Demo Estimator' } }, Paint: { total: 9000, approved: null } } }),
  ours: async () => ({ paint: 12600 }),
  putBid: async b => { BIDROWS[b.id] = JSON.parse(JSON.stringify(b)); }, getBid: async id => BIDROWS[id] || null,
  notify: async (who, job, o) => { const body = 'GrayCo sent you an offer for the ' + o.trade + ' scope on ' + job.title + '. Open the job on the bid site to see it.'; NOTES.push({ to: o.userId, body }); return { at: new Date(T).toISOString(), mail: { status: 'waiting' } }; }
});
const EST = { ok: true, email: 'est@example.test', name: 'Demo Estimator', estimator: true }, ADM = { ok: true, email: 'own@example.test', name: 'Demo Owner', admin: true };
const OFFICE = { ok: true, email: 'office@example.test', name: 'Demo Office', office: true }, PM = { ok: true, email: 'pm@example.test', name: 'Demo PM' };
const SUBA = { id: 'u_a', role: 'sub', name: 'Al A', company: 'Sample Walls A', email: 'a@sub.test' }, SUBB = { id: 'u_b', role: 'sub', name: 'Bo B', company: 'Sample Board B', email: 'b@sub.test' };

/* a sub's job view, the way subportal.js builds it (subJobView + PSO().attach) */
let SJV = null; try { SJV = require(path.join(FN, 'subportal.js'))._hub.subJobView; } catch (e) { SJV = null; }
const subJob = (jobId, userId) => { const j = JOBS[jobId]; const base = SJV ? SJV(j, ['drywall', 'paint']) : JSON.parse(JSON.stringify(j)); return O.attach(base, O.forSub(Object.values(OFF), userId)[jobId]); };
const MONEY = /amount|price|cost|total|budget|value|markup|margin|rate|contract|^(our|gc)?bid$/i;
function moneyKeys(x, at, out){ out = out || []; if (Array.isArray(x)) x.forEach((v, i) => moneyKeys(v, at + '[' + i + ']', out)); else if (x && typeof x === 'object') Object.keys(x).forEach(k => { const v = x[k]; if (MONEY.test(k) && v != null && v !== '' && typeof v !== 'object') out.push(at + '.' + k); moneyKeys(v, at + '.' + k, out); }); return out; }
const ALLOWED = /^\.psOffers\[\d+\]\.(amount|response\.amount)$/;

console.log('O. 💲 offers');
ok('O0 the sub job view comes from the real subportal.js subJobView', typeof SJV === 'function');
let v = subJob('job_o1', 'u_a');
ok('O1 no offer → no psOffers and no money field at all in the sub\'s job view', !('psOffers' in v) && moneyKeys(v, '').length === 0, moneyKeys(v, ''));
let r = await O.save(OFFICE, { jobId: 'job_o1', trade: 'Drywall', userId: 'u_a', amount: 30000 });
const r2 = await O.save(PM, { jobId: 'job_o1', trade: 'Drywall', userId: 'u_a', amount: 30000 });
ok('O2 the office / a PM (non-admin staff) cannot make an offer', r.code === 403 && r2.code === 403 && !Object.keys(OFF).length);
let sv = await O.staffView(EST, 'job_o1', ['Drywall', 'Paint']);
ok('O3 who it may go to: Drywall = the invited A and B (not a public-only viewer); Paint = the ⭐ preferred C', sv.trades.Drywall.candidates.map(c => c.userId).sort().join() === 'u_a,u_b' && sv.trades.Paint.candidates.map(c => c.userId).join() === 'u_c', sv.trades);
ok('O4 the default amount = OUR approved number for THAT trade only (Drywall takeoff 48,200; Paint: the price typed for our crews 12,600, the unapproved takeoff ignored)', sv.trades.Drywall.dflt.amount === 48200 && sv.trades.Paint.dflt.amount === 12600, sv.trades);
r = await O.save(EST, { jobId: 'job_o1', trade: 'Drywall', userId: 'u_c', amount: 30000 });
ok('O5 a sub who is not invited / bidding / preferred for that trade → refused', r.code === 400);
r = await O.save(EST, { jobId: 'job_o1', trade: 'Drywall', userId: 'u_a', amount: 31500, note: 'Includes Level 5 at the lobby wall.' });
const offA = r.offer;
await O.save(ADM, { jobId: 'job_o1', trade: 'Paint', userId: 'u_c', amount: 11000 });
ok('O6 an estimator offers A $31,500 for Drywall: logged (who, amount, when), doc name by the standard (Sub Scope, the sub\'s company)', r.ok && offA.status === 'open' && offA.log[0].what === 'offered' && offA.log[0].amount === 31500 && offA.by === 'Demo Estimator' && /^H901 Sample Clinic Fit-out - Sub Scope - Sample Walls A - 2027-01-18\.pdf$/.test(offA.docName), offA);
const vA = subJob('job_o1', 'u_a'), vB = subJob('job_o1', 'u_b'), vC = subJob('job_o1', 'u_c');
ok('O7 A sees ONE offer — Drywall, $31,500, the note — and nothing of Paint', vA.psOffers.length === 1 && vA.psOffers[0].trade === 'Drywall' && vA.psOffers[0].amount === 31500 && /Level 5/.test(vA.psOffers[0].note) && !JSON.stringify(vA).includes('11000'), vA.psOffers);
ok('O8 the only money fields A gets are their own offer\'s amount (allow-listed shape)', moneyKeys(vA, '').every(k => ALLOWED.test(k)) && Object.keys(vA.psOffers[0]).sort().join() === 'amount,at,docName,id,jobId,license,note,status,trade', [moneyKeys(vA, ''), Object.keys(vA.psOffers[0])]);
ok('O9 B (bidding Drywall too) sees nothing; C sees only their Paint offer', !('psOffers' in vB) && moneyKeys(vB, '').length === 0 && vC.psOffers.length === 1 && vC.psOffers[0].trade === 'Paint');
ok('O10 the staff fields never reach the sub (email, company, log, by, userId)', !/Demo Estimator|a@sub\.test|"log"|userId|byEmail/.test(JSON.stringify(vA.psOffers)));
r = await O.save(EST, { jobId: 'job_o1', trade: 'Drywall', userId: 'u_a', amount: 30000 });
ok('O11 a second live offer to the same sub + trade → "edit or withdraw that one"', r.code === 409 && r.id === offA.id);
r = await O.save(EST, { jobId: 'job_o1', id: offA.id, amount: 32000, note: 'Revised.' });
ok('O12 edit → the new amount, logged with the old one', r.ok && OFF[offA.id].amount === 32000 && OFF[offA.id].log.some(l => l.what === 'edited' && l.was === 31500) && subJob('job_o1', 'u_a').psOffers[0].amount === 32000);
r = await O.notify(EST, { jobId: 'job_o1', id: offA.id }); const rn = await O.notify(OFFICE, { jobId: 'job_o1', id: offA.id });
ok('O13 "Notify them" (a click) → the bid-site notice to that ONE sub, never the amount; logged; the office cannot', r.ok && NOTES.length === 1 && NOTES[0].to === 'u_a' && !/\$|32,?000/.test(NOTES[0].body) && OFF[offA.id].notified.length === 1 && rn.code === 403);
r = await O.withdraw(EST, { jobId: 'job_o1', id: offA.id });
ok('O14 withdraw → archived (kept, never purged) and gone from A\'s view', r.ok && OFF[offA.id] && OFF[offA.id].status === 'withdrawn' && !!OFF[offA.id].archivedAt && !('psOffers' in subJob('job_o1', 'u_a')));
r = await O.respond(SUBA, { id: offA.id, kind: 'accept' });
ok('O15 a withdrawn offer cannot be answered', r.code === 404);
r = await O.save(EST, { jobId: 'job_o1', trade: 'Drywall', userId: 'u_a', amount: 31000 }); const offA2 = r.offer;
const rb = await O.respond(SUBB, { id: offA2.id, kind: 'accept' });
ok('O16 B cannot answer A\'s offer', rb.code === 404 && !Object.keys(BIDROWS).length);
r = await O.respond(SUBA, { id: offA2.id, kind: 'accept', note: 'Thanks' });
const bA = BIDROWS['bid_' + offA2.id];
ok('O17 A accepts → recorded as A\'s bid for Drywall at $31,000 (the bid row the bid site keeps); the offer says accepted', r.ok && r.offer.status === 'accepted' && bA && bA.amount === 31000 && bA.trade === 'Drywall' && bA.userId === 'u_a' && bA.jobId === 'job_o1' && bA.via === 'offer', bA);
r = await O.respond(SUBA, { id: offA2.id, kind: 'counter', amount: 1 });
ok('O18 answered once — a second answer is refused; an accepted offer cannot be edited', r.code === 409 && (await O.save(EST, { jobId: 'job_o1', id: offA2.id, amount: 1 })).code === 409);
r = await O.save(EST, { jobId: 'job_o1', trade: 'Drywall', userId: 'u_b', amount: 29000 });
const rc = await O.respond(SUBB, { id: r.offer.id, kind: 'counter', amount: 33500, note: 'Rated walls add cost' });
ok('O19 B counters $33,500 → B\'s bid at $33,500; their own answer shows to them (and only them)', rc.ok && rc.offer.status === 'countered' && BIDROWS['bid_' + r.offer.id].amount === 33500 && subJob('job_o1', 'u_b').psOffers[0].response.amount === 33500 && !JSON.stringify(subJob('job_o1', 'u_a')).includes('33500'));
const pc = Object.values(OFF).find(o => o.trade === 'Paint');
r = await O.respond({ id: 'u_c', role: 'sub', company: 'Sample Paint C' }, { id: pc.id, kind: 'decline' });
ok('O20 C declines → recorded, no bid', r.ok && r.offer.status === 'declined' && !BIDROWS['bid_' + pc.id]);
/* the endpoint: non-admin staff refused there too */
F._t.D.whoIs = async ev => { const a = (ev.headers || {}).authorization; return a === 'Bearer est' ? EST : a === 'Bearer office' ? OFFICE : { ok: false, code: 401 }; };
const call = async (who, method, body, qs) => { const x = await F.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + who, origin: 'https://crm.example.test' }, queryStringParameters: qs || {}, body: body ? JSON.stringify(body) : '' }); return { code: x.statusCode, j: JSON.parse(x.body) }; };
let e1 = await call('office', 'POST', { op: 'offer', jobId: 'job_o1', trade: 'Drywall', userId: 'u_b', amount: 1 }), e2 = await call('office', 'GET', null, { offers: 'job_o1' });
ok('O21 planscope endpoint: the office gets 403 for making / listing offers', e1.code === 403 && e2.code === 403);
const src = fs.readFileSync(path.join(FN, 'subportal.js'), 'utf8');
ok('O22 subportal.js: the sub job list attaches ONLY this sub\'s offers (PSO().attach), subJobView drops any offer riding on a job, the answer is subs-only', /PSO\(\)\.attach\(subJobView\(j, (?:tr|myTr\.length \? tr\.concat\(myTr\) : tr), pi\[j\.id\]\), psoBy\[j\.id\]\)/.test(src) /* r233: + the trades the sub was invited for on this job */ && /delete v\.psOffers;/.test(src) && /action === 'ps-offer'[\s\S]{0,200}who\.isAdmin \|\| who\.isSupplier/.test(src));

console.log('M. Mississippi contractor\'s tax');
const ms = P.stateTax(JOBS.job_ms), tn = P.stateTax(JOBS.job_o1);
ok('M1 MS job (address in Southaven, MS) → 3.5 % "Mississippi Contractor\'s Tax (3.5%), included"; TN job → none', ms.applies && ms.pct === 3.5 && ms.state === 'MS' && /Mississippi Contractor's Tax \(3\.5%\), included/.test(ms.label) && !tn.applies && tn.state === 'TN', [ms, tn]);
const tot = P.reviewTotals(100000, 10000, 1.25, ms), tot2 = P.reviewTotals(100000, 10000, 1.25, tn), tsub = P.reviewTotals(100000, 0, 1, ms);
ok('M2 review totals: MS → tax line 3,850 on subtotal + GC, built in before markup; TN → no tax line; a sub-role MS bid → tax, no markup', tot.tax === 3850 && tot.total === 142312.5 && tot2.tax === 0 && tot2.total === 137500 && tsub.tax === 3500 && tsub.markup === 0 && tsub.total === 103500, [tot, tot2, tsub]);
r = await O.save(EST, { jobId: 'job_ms', trade: 'Drywall', userId: 'u_a', amount: 20000 });
ok('M3 an offer on an MS job is what we pay the sub — never taxed; the sub\'s scope document carries the job state (license line)', r.ok && r.offer.amount === 20000 && subJob('job_ms', 'u_a').psOffers[0].amount === 20000 && subJob('job_ms', 'u_a').psOffers[0].license.state === 'MS');
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8'), i0 = html.indexOf('<script id="gc-patch-planscope">'), block = i0 > -1 ? html.slice(i0, html.indexOf('</script>', i0)) : '';
ok('M4 the CRM review shows the MS tax line + builds it in on Adopt (job-site state into the estimate); 💲 Offer dialog with Preview / Confirm, no tax on the offer', /data-psc-mstax/.test(block) && /st\.jobState = tx\.applies \? 'MS'/.test(block) && /💲 Offer a price to a sub…/.test(block) && /Preview →/.test(block) && /Confirm offer/.test(block) && /No Mississippi tax is added/.test(block) && !/\b(alert|confirm|prompt)\s*\(/.test(block));
const jsx = fs.readFileSync(path.join(BUILD, 'subportal-app/src/PsOffer.jsx'), 'utf8') + fs.readFileSync(path.join(BUILD, 'subportal-app/src/App.jsx'), 'utf8');
ok('M5 the bid site: the offer card (Accept / Counter / Decline, 🖨 My scope named by the standard, the license line) in the sub\'s trade card only', /GrayCo offer for this scope:/.test(jsx) && /api\('ps-offer'/.test(jsx) && /offersFor\(job, ts\.trade\)/.test(jsx) && /o\.license && o\.license\.number/.test(jsx) && !/navy/i.test(fs.readFileSync(path.join(BUILD, 'subportal-app/src/PsOffer.jsx'), 'utf8')));

const bad = R.filter(x => !x).length;
console.log('\n' + (R.length - bad) + '/' + R.length + ' passed');
process.exit(bad ? 1 : 0);
