// test_BIDSUBS.mjs <build-dir> — owner 11/11: approved bid-site subs not in the CRM land in the CRM's Subs list (once, never a duplicate,
// never one deleted on purpose); + BIGFILES: a job's Files has 🔗 Add a link (a link record that opens in a new tab). Made-up data only.
import { computer, signIn, sleep, waitFor, cset, resetCloud } from './lib/wN/harness_N.mjs';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 300) : '')); };
resetCloud(); const at = new Date().toISOString();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }]);
cset('vendors', [{ id: 'V_oldsub', name: 'Old Sub LLC', email: 'old@example.com', isSub: true, updatedAt: at }]);
cset('projects', [{ id: 'P1', name: 'Sample Apartment Rebuild', status: 'active', createdAt: at, updatedAt: at, files: [] }]);
const SUBS = [{ email: 'new1@example.com', name: 'Nina New', company: 'New Drywall LLC', trade: 'Drywall', trades: ['Drywall'], onBidSite: true, notInCrm: true, phone: '901-555-0111', portalUserId: 'u_n1', city: 'Memphis', state: 'TN' },
  { email: 'old@example.com', name: 'Ollie', company: 'Old Sub LLC', onBidSite: true, notInCrm: false },
  { email: 'pending@example.com', name: 'Pat Pending', company: 'Pending Co', onBidSite: false, notInCrm: true }];
const A = await computer('wjohnson@grayco-cs.com', { build: process.argv[2] });
let hubCalls = 0;
await A.ctx.route('**/.netlify/functions/bid-hub*', r => { hubCalls++; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, subs: SUBS }) }); });
const errs = []; A.page().on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
await signIn(A, 'wjohnson@grayco-cs.com', 15000); await waitFor(A, () => !!(window._gcBidSubs && window._gcAddFileLink && window._gcBigFile && window._gcDrive && window._crm && (window._crm.vendors || []).length), null, 90000); await sleep(3000);
const own = await A.ev(() => (window._crm.vendors || []).some(x => x.email === 'new1@example.com'));   /* the page's own check (right after it opens) may have added it already */
let r = await A.ev(() => window._gcBidSubs.run());
const v = await A.ev(() => window._crm.vendors.map(x => x.id + ':' + x.email + ':' + (x.source || '') + ':' + (x.isSub ? 'sub' : '')));
ok('an approved bid-site sub not in the CRM is added to Subs (Bid portal); a sub already there and an unapproved one are not', (own ? r.added === 0 : r.added === 1) && v.filter(x => /^SBPnew1examplecom:new1@example\.com:Bid portal:sub$/.test(x)).length === 1 && !v.some(x => /pending@example/.test(x)) && v.filter(x => /old@example/.test(x)).length === 1, { r, v: v.filter(x => /example\.com/.test(x)) });
const nina = await A.ev(() => window._crm.vendors.find(x => x.email === 'new1@example.com'));
ok('…with company, contact, phone, trade and city', nina.name === 'New Drywall LLC' && nina.contact === 'Nina New' && nina.phone === '901-555-0111' && nina.trade === 'Drywall' && /Memphis/.test(nina.address), nina);
r = await A.ev(() => window._gcBidSubs.run());
ok('running again adds nothing (no duplicates)', r.added === 0 && (await A.ev(() => window._crm.vendors.filter(x => x.email === 'new1@example.com').length)) === 1, r);
/* BIGFILES: 🔗 Add a link */
/* STALE (patch PMJANNOPOP): the link, its name and "show it to subs too?" are asked on the page's own sheet (were window.prompt / confirm) */
const sheet = re => waitFor(A, r => { const o = document.getElementById('gc-sheet'); return o && new RegExp(r).test(o.textContent); }, re, 15000);
const press = async (txt, btn) => { if (txt != null) await A.page().fill('#gc-sheet [data-gc-sheet-input]', txt); await A.page().click('#gc-sheet [data-gc-sheet="' + btn + '"]'); };
await A.ev(() => { window.__rec = undefined; window._gcAddFileLink(window._crm.projects.find(p => p.id === 'P1')).then(r => { window.__rec = r; }); });
const sh1 = await sheet('Add a link'); await press('https://drive.google.com/drive/folders/SAMPLE', 'Next');
const sh2 = await sheet('What is this'); await press('Plans (Google Drive)', 'Add the link');
const sh3 = await sheet('Show it to subs too'); await press(null, 'cancel');
ok('🔗 Add a link asks on the page: the link, what it is, and whether subs see it (No = just the job) — no browser pop-up', !!sh1 && !!sh2 && !!sh3 && !A.dialogs.length, { sh1: !!sh1, sh2: !!sh2, sh3: !!sh3, d: A.dialogs });
await sleep(1200);
const files = await A.ev(() => (window._crm.projects.find(p => p.id === 'P1').files || []).map(f => ({ n: f.name, l: f.link, d: f.data })));
ok('🔗 Add a link puts a link record on the job (opens the Drive folder)', files.length === 1 && files[0].l === 'https://drive.google.com/drive/folders/SAMPLE' && files[0].d === files[0].l && /Plans \(Google Drive\)/.test(files[0].n), files);
/* STALE (patch BIGUPLOAD): a file over 50 MB goes into the CRM's own file store in pieces; when that fails the page says so and nothing is saved */
const big = await A.ev(async () => { const st = window._gcStoreFile, T = [], tt = window._gcToast; window._gcToast = m => { T.push(String(m)); };
  const f = new File([new Uint8Array(10)], 'Big plans.pdf', { type: 'application/pdf' }); Object.defineProperty(f, 'size', { value: 60 * 1048576 }); const out = {};
  try { let asked = null; window._gcStoreFile = (x, o) => { asked = { n: x.name, size: x.size, pid: o && o.pid }; return Promise.resolve({ ref: 'sb:crm-files/big.pdf', name: x.name, type: x.type, size: x.size }); };
    const a = await window._gcBigFile(f, { id: 'P1', name: 'x' }); out.a = { asked, ref: a && a.ref, name: a && a.name };
    window._gcStoreFile = () => Promise.reject(new Error('the connection dropped')); out.b = await window._gcBigFile(f, { id: 'P1', name: 'x' }); } finally { window._gcStoreFile = st; window._gcToast = tt; }
  out.T = T; return out; });
ok('a file over 50 MB goes into the CRM file store with its job; a failed upload is said and nothing is saved', big.a.ref === 'sb:crm-files/big.pdf' && big.a.asked.pid === 'P1' && big.a.asked.size > 50 * 1048576 && big.b === null && big.T.some(m => /Not uploaded: Big plans\.pdf — the connection dropped/.test(m)), big);
ok('no page errors', !errs.length, errs);
const n = R.filter(Boolean).length; console.log('BIDSUBS ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
