// test_LICAWARD.mjs <build-dir> — patch LICAWARD (owner 12/15): a missing license never blocks sign-up; awarding a licensed-trade bid without one is refused. Made-up data, offline.










import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] && !/^--/.test(process.argv[2]) ? process.argv[2] : '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = new URL(String(url)); if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ id: 'm' }), text: async () => '{}' }; } return f0(url, init); };
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const PA = require(path.join(BUILD, 'netlify/functions/portal-access.js'));
const SC = require(path.join(BUILD, 'netlify/functions/_lib/subcontact.js'));

/* ── the world ── */
const OWN = 'wjohnson@grayco-cs.com';
const CUST = { client: 'Pat Customer', clientEmail: 'pat@cust.test', clientPhone: '901-555-0199', address: '12 Sample Ln, Memphis, TN' };
const job = (id, name, po, x) => Object.assign({ id, name, autoPO: po, pm: 'Demo PM', status: 'bidding', contract: '50000', startDate: new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10), subs: [], created: '2026-11-01', updatedAt: ago(48) }, CUST, x || {});
const PJA = job('PJA', 'Brinkley Demo', 'T701', { subs: [{ id: 'rE', subId: 'SUBecho', name: 'Echo Electric', trade: 'Electrical', status: 'Bidding', addedBy: 'Demo PM', addedDate: '2026-11-20' }] });
const PJB = job('PJB', 'Won Later Job', 'T702', { status: 'approved', statusLog: [{ from: 'estimating', to: 'approved', at: ago(24), why: 'the contract was signed' }] });
const PJC = job('PJC', 'Estimate Job', 'T703', { status: 'estimating' });
const PJD = job('PJD', 'Direct Award Job', 'T704');
const SUBA = { id: 'SUBalpha', name: 'Alpha Drywall LLC', company: 'Alpha Drywall LLC', email: 'office@alpha-crm.test', isSub: true, trade: 'Drywall', w9: true, coi: true, portalAliases: ['SBPalalphatest'] };
const SBPA = { id: 'SBPalalphatest', name: 'Alpha Drywall LLC', company: 'Alpha Drywall LLC', email: 'al@alpha.test', isSub: true, trade: 'Drywall', bidPortalUserId: 'u_a' };
const SUBE = { id: 'SUBecho', name: 'Echo Electric', company: 'Echo Electric', email: 'e@echo.test', isSub: true, trade: 'Electrical', w9: true, coi: true };
const SUBF = { id: 'SUBflr', name: 'Americas Best Flooring', company: 'Americas Best Flooring', email: 'f@abf.test', isSub: true, trade: 'Flooring', w9: true, coi: true };
const SUBF2 = { id: 'SUBflr2', name: 'Fine Floors', company: 'Fine Floors', isSub: true, trade: 'Flooring' };
const SUBP = { id: 'SUBpnt', name: 'Paint Pros', company: 'Paint Pros', isSub: true, trade: 'Paint' };
const EST = { id: 'EST_c1', pid: 'PJC', name: 'Estimate Job — v1', client: 'Pat Customer', status: 'Draft', savedAt: ago(5), createdAt: ago(30), lines: [
  { id: 'l1', desc: 'Flooring — LVP install by sub', cat: 'Flooring', type: 'sub', qty: 1, cost: 8000 },
  { id: 'l2', desc: 'Electrical — rough + trim by sub', cat: 'Electrical', type: 'sub', qty: 1, cost: 4000 },
  { id: 'l3', desc: 'Interior paint', cat: 'Paint', type: 'labor', qty: 10, cost: 50 }] };
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('gc_automation_pause', { on: false });
W.H.cset('users', [{ id: 'u-wesley', name: 'Wesley Johnson', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
W.H.cset('projects', [PJA, PJB, PJC, PJD]); W.H.cset('vendors', [SUBA, SBPA, SUBE, SUBF, SUBF2, SUBP]); W.H.cset('subs', []); W.H.cset('estimates', [EST]);
DB.gc_staff.push({ email: OWN, name: 'Wesley Johnson', role: 'admin', active: true });
const subU = (id, email, name, company, trade) => putRow('users', id, { id, role: 'sub', approved: true, email, name, company, trades: [trade], authUserId: 'auth-' + id }, { user_id: id, email });
subU('u_a', 'al@alpha.test', 'Al Alpha', 'Alpha Drywall LLC', 'Drywall'); subU('u_e', 'e@echo.test', 'Ed Echo', 'Echo Electric', 'Electrical'); subU('u_n', 'nora@nova.test', 'Nora Nova', 'Nova Paint Co', 'Paint');
ACC[OWN] = { pw: 'Admin-Pass-1', id: 'auth-owner' }; TOK['tok-' + OWN] = OWN;
const bjob = (id, title, x) => putRow('jobs', id, Object.assign({ id, title, status: 'open', visibility: 'private', draft: false, tradesPicked: true, postedAt: ago(100), postedBy: OWN, createdAt: ago(100), bidDueDate: '2026-12-20' }, x), { job_id: id });
bjob('JA', 'Brinkley Demo', { crmProjectId: 'PJA', tradesSought: 'Drywall, Flooring, Electrical', poNumber: 'T701' });
bjob('JB', 'Won Later Job', { crmProjectId: 'PJB', tradesSought: 'Drywall', poNumber: 'T702' });
bjob('JD', 'Direct Award Job', { crmProjectId: 'PJD', tradesSought: 'Paint', poNumber: 'T704' });
bjob('JU', 'Unlinked Roof Job', { tradesSought: 'Roofing' });
/* AWARDWON: the job is ours (status won), so Award is a real award */
bjob('JS', 'Server Rules Job', { status: 'won', tradesSought: 'Drywall' });
const bidRow = (id, jobId, uid, email, name, company, trade, amount, x) => putRow('bids', id, Object.assign({ id, jobId, userId: uid, userEmail: email, userName: name, userCompany: company, trade, amount, submittedAt: ago(30) }, x || {}), { job_id: jobId, user_id: uid, email });
bidRow('bA', 'JA', 'u_a', 'al@alpha.test', 'Al Alpha', 'Alpha Drywall LLC', 'Drywall', 12000, { accepted: true, acceptedAt: ago(20), acceptedBy: OWN });
bidRow('bE', 'JA', 'u_e', 'e@echo.test', 'Ed Echo', 'Echo Electric', 'Electrical', 5000, { accepted: true, acceptedAt: ago(20), acceptedBy: OWN });
bidRow('bB', 'JB', 'u_a', 'al@alpha.test', 'Al Alpha', 'Alpha Drywall LLC', 'Drywall', 3300);
const NEWB = { name: 'Sam Sample', company: 'Sample Paint Co', email: 'bids@sample-paint.test', phone: '901-555-0177' };   /* an e-mailed bid: not in the Subs list */
DB.lkv.set('gc_sub_bids_email', { key: 'gc_sub_bids_email', value: [{ id: 'em1', jobId: 'JD', sub: NEWB, trade: 'Paint', amount: 7000, at: ago(30), subject: 'Paint bid', text: 'Paint, two coats.' }], updated_at: ago(30) });
bidRow('bU', 'JU', 'u_e', 'e@echo.test', 'Ed Echo', 'Echo Electric', 'Roofing', 9000, { accepted: true, acceptedAt: ago(5) });
bidRow('bS', 'JS', 'u_e', 'e@echo.test', 'Ed Echo', 'Echo Electric', 'Drywall', 1000, { accepted: true, acceptedAt: ago(5) });
const hub = async body => { const r = await F.hub.handler({ httpMethod: 'POST', headers: { origin: 'https://app.local', authorization: 'Bearer tok-' + OWN }, queryStringParameters: {}, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };

/* ═════ patch LICAWARD (owner 12/15): no license → never blocked from signing up, but the AWARD of a licensed trade is refused ═════ */
console.log('\nLICAWARD');
const sz = DB.sp_rows ? null : null;
bidRow('bL1', 'JS', 'u_e', 'e@echo.test', 'Ed Echo', 'Echo Electric', 'Electrical', 4000, { accepted: true, acceptedAt: ago(5) });
let r1 = await hub({ op: 'award', jobId: 'JS', source: 'subportal', id: 'bL1', on: true, mail: false, notifyOthers: false });
const b1 = rowData('bids/bL1');
ok('L1 Electrical bid, no license on file → award refused (409, names the license), the bid is not awarded', r1.code === 409 && /license/i.test(String(r1.j.error)) && !b1.crmAwardedAt, { r1, b1 });
let r2 = await hub({ op: 'award', jobId: 'JS', source: 'subportal', id: 'bS', on: true, mail: false, notifyOthers: false });
ok('L2 a Drywall bid (no license needed) by the same sub → awarded', r2.code === 200 && !!rowData('bids/bS').crmAwardedAt, r2);
putRow('subdocs', 'u_e', { items: [{ id: 'dlic', type: 'license', licTrades: ['electrical'], licNumber: 'TN-00012345', fileRef: 'u/u_e/x-lic.pdf', fileName: 'lic.pdf', expirationDate: new Date(Date.now() + 200 * 864e5).toISOString().slice(0, 10), uploadedAt: ago(1) }] }, { user_id: 'u_e' });
let r3 = await hub({ op: 'award', jobId: 'JS', source: 'subportal', id: 'bL1', on: true, mail: false, notifyOthers: false });
ok('L3 the license on file (number + file, not expired) → the Electrical bid is awarded', r3.code === 200 && !!rowData('bids/bL1').crmAwardedAt, r3);
const TL = require(path.join(BUILD, 'netlify/functions/_lib/tradelic.js'));
let threw = null; try { await TL.signup({ trades: ['Electrical'], licenses: [] }, {}, {}); } catch (e) { threw = e; }
ok('L4 sign-up with Electrical and no license → not refused', !threw, threw && threw.message);
const pass = R.filter(Boolean).length; console.log('\nLICAWARD: ' + pass + ' passed, ' + (R.length - pass) + ' failed'); process.exit(R.every(Boolean) ? 0 : 1);
