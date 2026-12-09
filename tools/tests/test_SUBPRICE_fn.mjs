// test_SUBPRICE_fn.mjs <build-dir> — patch SUBPRICE (owner 12/9: "On the sub portal I want a description for these companies to describe what
// they do when they sign up, if they can add prices for what they do, and they also can update their profiles with pricing."). Offline: the
// REAL subportal.js on qaa_world's in-memory Supabase, the real /subprice-core.js, _lib/portalsubs.js and /sub-match.js. Made-up companies
// and people only ("Demo Drywall LLC" …); nothing leaves this computer, nobody is contacted.
//   A. the rules: description 40–1000 plain text (tags out), dollars ≥ 0 (NaN for junk), rows: blank skipped, item / price needed, "call for
//      price", > $1,000,000 warned, > $100,000,000 refused, an unchanged row keeps its dates, a changed / removed one is archived; stats
//      (lowest / median per unit for a trade); roles (Owners / exec / office / estimators / PMs yes; superintendent / field no)
//   B. sign-up (register): the form (spForm) needs the description; prices optional; bad price → 400 and nothing made; HTML taken out;
//      a supplier's delivery fee / minimum order
//   C. My Profile save (the sub): price changed → new "updated" date + the old one archived (subprice-hist); removed → archived; unchanged
//      → same dates; history read back (own only); a bad description / price → 400, nothing saved; never another sub's profile
//   D. who sees: owner / estimator / PM get prices; a superintendent / plain staff get the description but no prices (and 403 on history);
//      a sub never gets another sub's description / prices; a staff save never rewrites a sub's prices (stale page)
//   E. SUBSYNC: the CRM feed carries description + prices (no history) → sub-match portalApply puts them on rec.portal; a 2nd run = no change
//   F. never to customers: the customer portal's server / pages never read them; no estimate is filled from them
//   G. no XSS: the text is stored without tags; the CRM block and the bid site escape it
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow, rowsOf, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
W.install();
const F = W.fns(BUILD);
const SPC = require(path.join(BUILD, 'subprice-core.js'));
const PS = require(path.join(BUILD, 'netlify/functions/_lib/portalsubs.js'));
const SM = require(path.join(BUILD, 'sub-match.js'));
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
let ipN = 0;
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://bids.test', 'x-nf-client-connection-ip': '10.9.' + (++ipN % 200) + '.' + (ipN % 250) }, tok ? { authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const DESC = 'We hang and finish drywall on commercial and multifamily jobs around Memphis. Crew of 8 with our own lifts.';

/* ── A. the rules ── */
ok('A1 description: needed, 40+ characters, at most 1000, tags taken out', SPC.descCheck('').err === 'need' && SPC.descCheck('Short one.').err === 'short' && SPC.descCheck('x'.repeat(1001)).err === 'long' && SPC.descCheck(DESC).err === ''
  && SPC.descCheck('<script>alert(1)</script><b>We frame houses</b> and do trim carpentry all over Shelby County.').text.indexOf('<') < 0);
ok('A2 dollars: "$1,250.50" → 1250.5, blank → null, -5 / "abc" / "1.234" → NaN', SPC.money('$1,250.50') === 1250.5 && SPC.money('') === null && Number.isNaN(SPC.money('-5')) && Number.isNaN(SPC.money('abc')) && Number.isNaN(SPC.money('1.234')) && SPC.money(0) === 0);
const T0 = '2026-12-01T10:00:00.000Z', T1 = '2026-12-09T10:00:00.000Z';
const c0 = SPC.cleanRows([{ trade: 'Drywall', item: 'Hang & finish drywall', unit: 'sq ft', price: '1.85', notes: 'Labor only' }, {}, { item: 'Patch', call: true }, { item: 'Big', price: '2000000' }], [], T0);
ok('A3 rows: blank skipped, call for price kept (no number), > $1,000,000 warned, dates stamped', c0.errors.length === 0 && c0.rows.length === 3 && c0.rows[1].call === true && c0.rows[1].price === null && c0.warn.length === 1 && c0.rows.every(r => r.updatedAt === T0 && r.createdAt === T0 && /^[A-Za-z0-9_-]+$/.test(r.id)), c0);
ok('A4 rows: no item / no price / negative / over $100,000,000 → errors', SPC.cleanRows([{ price: '5' }], [], T0).errors[0].err === 'item' && SPC.cleanRows([{ item: 'x' }], [], T0).errors[0].err === 'price' && SPC.cleanRows([{ item: 'x', price: '-1' }], [], T0).errors[0].err === 'price' && SPC.cleanRows([{ item: 'x', price: '200000000' }], [], T0).errors[0].err === 'big');
const c1 = SPC.cleanRows([{ id: c0.rows[0].id, trade: 'Drywall', item: 'Hang & finish drywall', unit: 'sq ft', price: 1.85, notes: 'Labor only' }, { id: c0.rows[1].id, item: 'Patch', price: '150', unit: 'each' }], c0.rows, T1, 'x@demo.test');
ok('A5 unchanged row keeps its dates; changed row → updated now + its old version archived; removed → archived (why removed)', c1.rows[0].updatedAt === T0 && c1.rows[1].updatedAt === T1 && c1.rows[1].createdAt === T0
  && c1.archived.length === 2 && c1.archived.some(a => a.why === 'changed' && a.item === 'Patch' && a.call === true && a.archivedAt === T1) && c1.archived.some(a => a.why === 'removed' && a.item === 'Big'), c1);
const st = SPC.stats([{ id: 'a', company: 'Demo Drywall LLC', prices: [{ trade: 'Drywall', unit: 'sq ft', price: 1.85 }, { trade: 'Drywall', unit: 'sq ft', price: 9, call: true }] }, { id: 'b', company: 'Demo Walls Co', prices: [{ trade: 'drywall', unit: 'sq ft', price: 2.1 }, { trade: 'Paint', unit: 'sq ft', price: 1 }] }, { id: 'c', company: 'Demo Interiors', prices: [{ trade: 'Drywall', unit: 'sq ft', price: 2.4 }, { trade: 'Drywall', unit: 'hour', price: 55 }] }], 'Drywall');
ok('A6 stats for a trade: lowest (who) and median per unit across subs; call-for-price and other trades left out', st[0].unit === 'sq ft' && st[0].n === 3 && st[0].low === 1.85 && st[0].lowCompany === 'Demo Drywall LLC' && st[0].median === 2.1 && st[0].subs === 3 && st.some(g => g.unit === 'hour' && g.n === 1), st);
ok('A7 roles: Owners / exec / office / estimator / PM yes; nothing / field no; CRM text: superintendent no, "Project Manager" yes', SPC.mayFromRoles({ admin: true }) && SPC.mayFromRoles({ office: true }) && SPC.mayFromRoles({ estimator: true }) && SPC.mayFromRoles({ preset: 'apm' }) && !SPC.mayFromRoles({}) && !SPC.mayFromRoles({ preset: 'superintendent' })
  && !SPC.mayFromText('Superintendent') && SPC.mayFromText('Project Manager') && SPC.mayFromText('Estimator') && SPC.mayFromText('owner') && !SPC.mayFromText('Field Technician'));

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com', EST = 'est@grayco-cs.com', PM = 'pm@grayco-cs.com', SUP = 'super@grayco-cs.com';
W.H.resetCloud(); ['schedule', 'subs', 'vendors', 'leads', 'projects'].forEach(k => W.H.cset(k, []));
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
  { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'u4', name: 'Demo Super', email: SUP, role: 'Superintendent', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: EST, name: 'Demo Estimator', role: 'staff', active: true }, { email: PM, name: 'Demo PM', role: 'staff', active: true }, { email: SUP, name: 'Demo Super', role: 'staff', active: true });
const SUBA = 'office@demodrywall.test', SUBB = 'office@demoroof.test';
putRow('users', 'u_a', { id: 'u_a', role: 'sub', approved: true, email: SUBA, name: 'Dana Demo', company: 'Demo Drywall LLC', trades: ['Drywall'], emailVerifiedAt: ago(500), createdAt: ago(900),
  description: DESC, prices: c0.rows.slice(0, 2), pricesUpdatedAt: T0 }, { user_id: 'u_a', email: SUBA });
putRow('users', 'u_b', { id: 'u_b', role: 'sub', approved: true, email: SUBB, name: 'Rey Demo', company: 'Demo Roofing Co', trades: ['Roofing'], emailVerifiedAt: ago(500), createdAt: ago(900),
  description: 'We tear off and reshingle homes and small commercial roofs across West Tennessee.', prices: [{ id: 'rb1', trade: 'Roofing', item: 'Tear-off & reshingle', unit: 'sq', price: 385, call: false, notes: '', createdAt: T0, updatedAt: T0 }], pricesUpdatedAt: T0 }, { user_id: 'u_b', email: SUBB });
const TA = tokOf(SUBA), TB = tokOf(SUBB), TOWN = tokOf(OWN), TEST = tokOf(EST), TPM = tokOf(PM), TSUP = tokOf(SUP);

/* ── B. sign-up ── */
const base = (email, extra) => ({ action: 'register', email, password: 'Demo-Pass-123', profile: Object.assign({ name: 'Sam Demo', company: 'Demo ' + email.split('@')[0] + ' LLC', phone: '9015550100', businessCity: 'Memphis', businessState: 'TN', trades: ['Drywall'], acctType: 'sub', spForm: true, description: DESC, serviceArea: 'Shelby County' }, extra || {}), force: true });
const n0 = rowsOf('users').length;
const b1 = await call(null, base('nodesc@demo.test', { description: '' }));
const b2 = await call(null, base('short@demo.test', { description: 'We do drywall.' }));
ok('B1 the sign-up form needs "What your company does" (40+ characters): 400, no account made', b1.code === 400 && /what your company does/i.test(b1.j.error) && b2.code === 400 && /too short/i.test(b2.j.error) && rowsOf('users').length === n0 && !ACC['nodesc@demo.test'] && !ACC['short@demo.test'], [b1, b2]);
const b3 = await call(null, base('noprice@demo.test'));
const p3 = rowsOf('users').find(r => r.email === 'noprice@demo.test');
ok('B2 prices optional: signed up with the description only', b3.code === 200 && !!p3 && p3.data.description === DESC && !p3.data.prices, b3);
const b4 = await call(null, base('badprice@demo.test', { prices: [{ trade: 'Drywall', item: 'Hang', unit: 'sq ft', price: '-3' }] }));
const b5 = await call(null, base('noitem@demo.test', { prices: [{ trade: 'Drywall', item: '', unit: 'sq ft', price: '3' }] }));
ok('B3 a bad price (negative) / a price with no item → 400, nothing made', b4.code === 400 && /dollar amount/i.test(b4.j.error) && b5.code === 400 && /item/i.test(b5.j.error) && !rowsOf('users').some(r => /badprice|noitem/.test(r.email)), [b4, b5]);
const b6 = await call(null, base('prices@demo.test', { description: '<img src=x onerror=alert(1)>We hang and finish <b>drywall</b> on commercial jobs. Crew of 6, own lifts.', prices: [{ trade: 'Drywall', item: 'Hang & finish drywall <script>x</script>', unit: 'sq ft', price: '$1.95', notes: 'Labor only' }, { trade: 'Drywall', item: 'Patch & repair', unit: 'each', call: true }, { item: '', price: '' }] }));
const p6 = rowsOf('users').find(r => r.email === 'prices@demo.test');
ok('B4 with prices: stored as numbers, "call for price", dates; tags taken out of the description and the item', b6.code === 200 && !!p6 && p6.data.prices.length === 2 && p6.data.prices[0].price === 1.95 && p6.data.prices[1].call === true && p6.data.prices[1].price === null
  && !/[<>]/.test(p6.data.description) && /We hang and finish drywall/.test(p6.data.description) && !/[<>]/.test(p6.data.prices[0].item) && !!p6.data.pricesUpdatedAt && p6.data.prices.every(r => r.updatedAt && r.createdAt), p6 && p6.data);
const b7 = await call(null, base('supply@demo.test', { acctType: 'supplier', trades: ['Drywall'], description: 'We sell drywall, metal studs and ceiling grid with jobsite delivery in Memphis.', prices: [{ item: 'Drywall 1/2" 4x8 sheet', unit: 'sheet', price: '14.25' }], deliveryFee: '75', minOrder: '500' }));
const p7 = rowsOf('users').find(r => r.email === 'supply@demo.test');
ok('B5 a supplier: material prices + delivery fee / minimum order', b7.code === 200 && !!p7 && p7.data.role === 'supplier' && p7.data.prices[0].unit === 'sheet' && p7.data.deliveryFee === 75 && p7.data.minOrder === 500, p7 && p7.data);
const b8 = await call(null, base('oldpage@demo.test', { spForm: undefined, description: undefined }));
ok('B6 an old open page (no form flag, no description) is refused with a clear message (SUBTRADES 12/9: required on every path) — nothing made', b8.code === 400 && /What your company does/.test(b8.j.error) && b8.j.code === 'profile_required' && !rowsOf('users').some(r => r.email === 'oldpage@demo.test'), b8);

/* ── C. My Profile (the sub) ── */
const load = async (tok, keys) => (await call(tok, { action: 'load', keys: keys || ['users'] })).j;
const meA = (await load(TA)).data.users.find(u => u.id === 'u_a');
ok('C0 the sub gets their own description + prices', meA.description === DESC && meA.prices.length === 2);
const edited = Object.assign({}, meA, { prices: [Object.assign({}, meA.prices[0]), Object.assign({}, meA.prices[1], { call: false, price: 175 }), { trade: 'Drywall', item: 'Level 5 finish', unit: 'sq ft', price: '0.95' }] });
const s1 = await call(TA, { action: 'save', key: 'users', upsert: [edited], delete: [] });
const a1 = rowData('users/u_a');
const h1 = rowData('subprice-hist/u_a');
ok('C1 a price changed: new "updated" date, the old version archived (subprice-hist); unchanged row keeps its date; new row added', s1.code === 200 && a1.prices.length === 3 && a1.prices[0].updatedAt === T0 && a1.prices[1].updatedAt > T0 && a1.prices[1].price === 175 && a1.prices[2].price === 0.95
  && !!h1 && h1.items.length === 1 && h1.items[0].why === 'changed' && h1.items[0].call === true && a1.pricesUpdatedAt > T0, { s1, a1, h1 });
const s2 = await call(TA, { action: 'save', key: 'users', upsert: [Object.assign({}, a1, { prices: a1.prices.slice(1) })], delete: [] });
const h2 = rowData('subprice-hist/u_a');
ok('C2 a price removed → archived (never purged): history now 2, the earlier entry still there', s2.code === 200 && rowData('users/u_a').prices.length === 2 && h2.items.length === 2 && h2.items[0].why === 'changed' && h2.items[1].why === 'removed' && h2.items[1].item === 'Hang & finish drywall', h2);
const hr = await call(TA, { action: 'subprice-hist', id: 'u_b' });
ok('C3 the sub reads their OWN history (asking for another sub\'s id still gives their own)', hr.code === 200 && hr.j.items.length === 2 && hr.j.items.every(x => x.item !== 'Tear-off & reshingle'), hr);
const s3 = await call(TA, { action: 'save', key: 'users', upsert: [Object.assign({}, rowData('users/u_a'), { description: 'tiny' })], delete: [] });
const s4 = await call(TA, { action: 'save', key: 'users', upsert: [Object.assign({}, rowData('users/u_a'), { prices: [{ item: 'X', price: 'abc' }] })], delete: [] });
ok('C4 a too-short description / a junk price → 400, nothing saved', s3.code === 400 && s4.code === 400 && rowData('users/u_a').description === DESC && rowData('users/u_a').prices.length === 2, [s3, s4]);
const s5 = await call(TA, { action: 'save', key: 'users', upsert: [Object.assign({}, rowData('users/u_b'), { description: 'Hijacked description of another company here, long enough.', prices: [] })], delete: [] });
ok('C5 a sub can never write another sub\'s description / prices', rowData('users/u_b').description !== 'Hijacked description of another company here, long enough.' && rowData('users/u_b').prices.length === 1, s5);
const s6 = await call(TA, { action: 'save', key: 'users', upsert: [Object.assign({}, rowData('users/u_a'), { spBannerOffAt: T1 })], delete: [] });
ok('C6 "Not now" on the banner is kept on the profile', s6.code === 200 && rowData('users/u_a').spBannerOffAt === T1 && !SPC.needsNudge(rowData('users/u_a')));

/* ── D. who sees ── */
const usersOf = async tok => ((await load(tok)).data || {}).users || [];
const own = (await usersOf(TOWN)).find(u => u.id === 'u_b'), est = (await usersOf(TEST)).find(u => u.id === 'u_b'), pm = (await usersOf(TPM)).find(u => u.id === 'u_b'), sup = (await usersOf(TSUP)).find(u => u.id === 'u_b');
ok('D1 Owner, estimator and PM get the description + prices', [own, est, pm].every(u => u && u.description && u.prices && u.prices.length === 1 && u.prices[0].price === 385), [own, est, pm].map(u => u && { d: !!u.description, p: u.prices }));
ok('D2 a superintendent (staff, not by role) gets the description but no prices', !!sup && !!sup.description && sup.prices === undefined && sup.pricesUpdatedAt === undefined, sup);
const hs = await call(TSUP, { action: 'subprice-hist', id: 'u_a' }), ho = await call(TOWN, { action: 'subprice-hist', id: 'u_a' });
ok('D3 history: 403 for the superintendent, the Owner reads it', hs.code === 403 && ho.code === 200 && ho.j.items.length === 2, [hs.code, ho.code]);
const bSees = await usersOf(TB);
ok('D4 a sub never gets another sub\'s profile, description or prices', !bSees.some(u => u.id === 'u_a') && !JSON.stringify(bSees).includes('Hang & finish') && !JSON.stringify(bSees).includes(DESC), bSees.map(u => u.id));
const staleB = Object.assign({}, own, { company: 'Demo Roofing Co.', prices: [], description: '' });
const s7 = await call(TOWN, { action: 'save', key: 'users', upsert: [staleB], delete: [] });
const supStale = Object.assign({}, sup, { name: 'Rey D. Demo' });
const s8 = await call(TSUP, { action: 'save', key: 'users', upsert: [supStale], delete: [] });
ok('D5 a staff save (stale page / no prices given to them) never rewrites the sub\'s description or prices', s7.code === 200 && s8.code === 200 && rowData('users/u_b').name === 'Rey D. Demo' && rowData('users/u_b').prices.length === 1 && rowData('users/u_b').prices[0].price === 385 && rowData('users/u_b').description.startsWith('We tear off'), rowData('users/u_b'));

/* ── E. SUBSYNC ── */
const feed = PS.feedOf({ profiles: rowsOf('users').map(r => r.data), auths: [], docs: {}, team: [], staff: [OWN, EST, PM, SUP] });
const fa = feed.find(a => a.portalUserId === 'u_a'), fn = feed.find(a => a.email === 'noprice@demo.test');
ok('E1 the CRM feed carries the description + current prices (no history, no archive) and nothing when there are none', fa.description === DESC && fa.prices.length === 2 && fa.prices.every(r => !('archivedAt' in r) && 'updatedAt' in r) && !!fa.pricesUpdatedAt && !!fn && !('prices' in fn) && fn.description === DESC, fa);
const ap = SM.portalApply(feed, [], { at: T1 });
const rec = ap.add.find(r => r.email === SUBA || r.bidPortalUserId === 'u_a') || ap.add.find(r => /Demo Drywall/.test(r.name));
ok('E2 sub-match puts them on the CRM record (rec.portal.description / prices / pricesUpdatedAt)', !!rec && rec.portal && rec.portal.description === DESC && rec.portal.prices.length === 2 && rec.portal.prices[0].price === 175, rec && rec.portal);
const ap2 = SM.portalApply(feed, ap.add, { at: T1 });
ok('E3 a second run with the same feed changes nothing', ap2.add.length === 0 && Object.keys(ap2.upd).length === 0, ap2.changes);
const feed2 = PS.feedOf({ profiles: rowsOf('users').map(r => r.id === 'u_a' ? Object.assign({}, r.data, { prices: [Object.assign({}, r.data.prices[0], { price: 180, updatedAt: T1 })] }) : r.data), auths: [], docs: {}, team: [], staff: [] });
const ap3 = SM.portalApply(feed2, ap.add, { at: T1 });
const up = Object.values(ap3.upd).find(r => r.portal && r.portal.userId === 'u_a');
ok('E4 a price changed on the portal → the CRM record follows on the next sync', !!up && up.portal.prices.length === 1 && up.portal.prices[0].price === 180, ap3.changes);

/* ── F. never to customers / never into an estimate ── */
const read = f => { try { return fs.readFileSync(path.join(BUILD, f), 'utf8'); } catch (e) { return ''; } };
const custFiles = ['netlify/functions/portal-access.js', 'portal-app.js', 'portal-home.js', 'portal-plus.js', 'portal-needs.js', 'portal-req.js', 'portal-team.js', 'portal.html'];
ok('F1 the customer portal (server + pages) never reads a sub\'s portal prices / description', custFiles.every(f => !/portal\.prices|pricesUpdatedAt|subprice|_gcSubPrice|subprice-hist/.test(read(f))), custFiles.filter(f => /portal\.prices|pricesUpdatedAt|subprice/.test(read(f))));
const app = read('subportal-app/src/App.jsx'), spx = read('subportal-app/src/SubPrice.jsx');
ok('F2 the estimate only shows them as a reference (source + date) — nothing sets a line item / unit price from them', /SpEstimateRefs/.test(app) && !/unitPrice|lineItems|setEstimates|patch\(/.test(spx) && /source/i.test(spx) && /updated/.test(spx));
ok('F3 the job views a sub / supplier gets never carry profile prices (subJobView / supplierJobView do not read users)', !/function subJobView[\s\S]{0,4000}prices[\s\S]{0,10}updatedAt/.test(read('netlify/functions/subportal.js')));

/* ── G. no XSS ── */
const html = read('index.html');
const blk = html.slice(html.indexOf('<script id="gc-patch-subprice">'), html.indexOf('</script>', html.indexOf('<script id="gc-patch-subprice">')));
ok('G1 the CRM block escapes every sub-typed value (description, item, notes, trade, company)', blk.length > 1000 && /esc\(d\)/.test(blk) && /esc\(r\.item\)/.test(blk) && /esc\(r\.notes\)/.test(blk) && /esc\(r\.trade/.test(blk) && /esc\(r\.name \|\| r\.company\)/.test(blk) && /esc\(P\.description\)/.test(blk));
ok('G2 the bid site never puts their text in as HTML', !/dangerouslySetInnerHTML/.test(spx));
global.window = undefined;
const box = (() => { const fakeW = { document: { getElementById: () => null, createElement: () => ({}), head: { appendChild() {} }, addEventListener() {}, querySelectorAll: () => [] }, _gcSubPrice: SPC, __GC_AUTH__: { isAdmin: () => true }, console, setTimeout };
  new Function('window', blk.replace(/^<script[^>]*>/, ''))(fakeW); return fakeW._gcSubPriceCrm; })();
const evil = box.box({ id: 'v1', portal: { role: 'sub', description: '<img src=x onerror=alert(1)>', prices: [{ trade: '<b>x</b>', item: '"><script>alert(2)</script>', unit: 'sq ft', price: 3, notes: '<svg onload=alert(3)>', updatedAt: T1 }], pricesUpdatedAt: T1 } });
ok('G3 the CRM box with hostile text: escaped (no tag survives)', /&lt;img src=x onerror=alert\(1\)&gt;/.test(evil) && !/<img|<script|<svg|<b>x/.test(evil), evil.slice(0, 600));

const pass = R.filter(Boolean).length;
console.log(`\n${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
