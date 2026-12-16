// test_DLFIX_fn.mjs [worktree] — patch DLFIX, the parts without a browser (made-up names and files only; offline).
//   A. who the "we couldn't download" message names: estimator + PM · only the PM · only the estimator · nobody → "GrayCo"; one person doing
//      both is named once; the office line is never a person — the bid site (subportal-app/src/dlfail.js) and the GrayCo portal (portal-app.js)
//   B. a failed download is logged with kind 'download' (subportal.js client-error + the GrayCo portal's p-dl-error → the same log + digest)
//   C. the GrayCo portal: "papers to sign" opens its window inside the tap (iOS Safari blocked window.open after the server answered);
//      a job document whose 1-hour link ran out is fetched fresh before it opens; Android gets Open / Download buttons instead of a blank PDF frame
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import vm from 'vm'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const WT = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 400) : '')); } };

/* A — the bid site */
const D = await import(pathToFileURL(path.join(WT, 'subportal-app/src/dlfail.js')).href);
const U = [{ id: 'st_gus', name: 'Gus Estimator' }, { id: 'st_pat', name: 'Pat Planner' }];
const both = D.dlContacts({ status: 'won', estimatorId: 'st_gus', pmId: 'st_pat', planContact: { role: 'estimator', name: 'Gus Estimator' } }, U);
ok(D.dlMessage(both) === "We couldn't download this file. Please message Gus Estimator (estimator) and Pat Planner (project manager) for the plans or any questions.", 'bid site: estimator + PM both named', D.dlMessage(both));
const pmOnly = D.dlContacts({ status: 'won', pmId: 'st_pat', planContact: { role: 'office', name: 'GrayCo office' }, contactOffice: true }, U);
ok(D.dlMessage(pmOnly) === "We couldn't download this file. Please message Pat Planner (project manager) for the plans or any questions.", 'bid site: only the PM set → only the PM (the office line is not a person)', D.dlMessage(pmOnly));
const estOnly = D.dlContacts({ status: 'open', estimatorId: 'st_gus', planContact: { role: 'estimator', name: 'Gus Estimator' } }, U);
ok(D.dlMessage(estOnly) === "We couldn't download this file. Please message Gus Estimator (estimator) for the plans or any questions.", 'bid site: only the estimator');
ok(D.dlMessage(D.dlContacts({ planContact: { role: 'office', name: 'GrayCo office' } }, U)) === "We couldn't download this file. Please message GrayCo for the plans or any questions.", 'bid site: nobody → "message GrayCo"');
ok(D.dlWho(D.dlContacts({ estimatorId: 'st_gus', pmName: 'Gus Estimator', planContact: { role: 'estimator', name: 'Gus Estimator' } }, U)) === 'Gus Estimator (estimator)', 'one person doing both is named once');
ok(D.dlDraft('A-101 Floor Plan.pdf') === "I couldn't download A-101 Floor Plan.pdf — can you send the plans?", 'the message box text');
let n = 0; const r = await D.retryOnce(async () => { if (n++ === 0) throw Object.assign(new Error('x'), { status: 502 }); return 'ok'; }, 1);
ok(r === 'ok' && n === 2, 'retryOnce: a 502 is tried once more');
n = 0; await D.retryOnce(async () => { n++; throw Object.assign(new Error('gone'), { status: 410 }); }, 1).catch(() => {});
ok(n === 1, 'retryOnce: a 410 / 403 / 404 (a real "no") is not retried');

/* A — the GrayCo portal (its functions, run with stand-ins for the page) */
const APP = fs.readFileSync(path.join(WT, 'portal-app.js'), 'utf8');
const grab = name => { const i = APP.indexOf('function ' + name + '('); if (i < 0) return ''; let d = 0, j = APP.indexOf('{', i); for (let k = j; k < APP.length; k++) { if (APP[k] === '{') d++; else if (APP[k] === '}') { d--; if (!d) return APP.slice(i, k + 1); } } return ''; };
const L = { en: {} }; const mL = /Object\.assign\(L\.en, \{ dlFail:[\s\S]*?\}\);/.exec(APP);
const box = { L, JOB: null, BIDS: null, t: k => L.en[k] || k };
vm.createContext(box); vm.runInContext((mL ? mL[0] : '') + '\n' + grab('dlNames') + '\n' + grab('dlWho'), box);
const P = (j, job) => { box.JOB = job || null; return box.t('dlFail').replace('{who}', box.dlWho(box.dlNames(j))); };
ok(P({ plan: { role: 'estimator', name: 'Gus Estimator' }, details: { contacts: { pmName: 'Pat Planner' } } }) === "We couldn't download this file. Please message Gus Estimator (estimator) and Pat Planner (project manager) for the plans or any questions.", 'portal bid job: estimator + PM');
ok(P({ plan: { role: 'office', name: 'GrayCo office' }, details: { contacts: { pmName: 'Pat Planner' } } }) === "We couldn't download this file. Please message Pat Planner (project manager) for the plans or any questions.", 'portal bid job: only the PM');
ok(P({ plan: { role: 'office', name: 'GrayCo office' }, details: {} }) === "We couldn't download this file. Please message GrayCo for the plans or any questions.", 'portal bid job: nobody → "message GrayCo"');
ok(P(null, { pm: { name: 'Pat Planner' }, plan: { role: 'office' } }) === "We couldn't download this file. Please message Pat Planner (project manager) for the plans or any questions.", 'portal awarded job: only the PM');
ok(P(null, { pm: { name: 'GrayCo office', office: true }, plan: { role: 'estimator', name: 'Gus Estimator' } }) === "We couldn't download this file. Please message Gus Estimator (estimator) for the plans or any questions.", 'portal awarded job: an Owner / Admin PM (shown as the office) is not named');

/* B — the log + digest */
const W = await import(pathToFileURL(path.join(WT, 'tools/tests/qaa_world.mjs')).href); W.install(); W.H.resetCloud();
let MAILC = 0; { const f1 = globalThis.fetch; globalThis.fetch = async (u, o) => { if (/api\.resend\.com|api\.twilio\.com/.test(String(u))) { MAILC++; return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}), text: async () => '{}' }; } return f1(u, o); }; }
const MAILN = () => MAILC;
const SP = require(path.join(WT, 'netlify/functions/subportal.js'));
const call = async body => { const x = await SP.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', 'user-agent': 'Mozilla/5.0 (iPhone)', 'x-nf-client-connection-ip': '10.1.1.1' }, body: JSON.stringify(body) }); return JSON.parse(x.body || '{}'); };
await call({ action: 'client-error', kind: 'download', message: 'download failed: Bad gateway (sub sam@demo.test)', call: 'file-url', status: 502, where: 'download' });
await SP._hub.clientError({ kind: 'download', message: 'portal download failed: no link', where: 'portal-download', call: 'p-bid-file', status: 0, build: 'portal' }, { headers: {} }, 'u_demo');
const val = k => { const r = W.H.cloud.get(k); let v = r && r.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v; };
const dg = val('gc_bidsite_errdigest'), lg = val('gc_bidsite_errlog');
ok(dg && dg.groups.filter(g => g.kind === 'download').length === 2, 'bid-site + portal download failures are in gc_bidsite_errdigest with kind "download"', dg && dg.groups);
ok(lg && lg.rows.some(x => x.kind === 'download') && !/@/.test(JSON.stringify(lg)), 'the log keeps kind "download" and never an e-mail');
const PA = fs.readFileSync(path.join(WT, 'netlify/functions/portal-access.js'), 'utf8');
ok(/action === 'p-dl-error'/.test(PA) && /HUB\(\)\.clientError\(\{ kind: 'download'/.test(PA), 'portal: p-dl-error writes the same log (kind download), rate-limited');

/* C — the GrayCo portal's download paths */
const spf = grab('spFile');
ok(spf.indexOf("window.open('', '_blank')") > -1 && spf.indexOf("window.open('', '_blank')") < spf.indexOf("api('p-paper-file'"), 'papers to sign: the window opens inside the tap, before the server is asked (iOS Safari)');
ok(/dlFail\(/.test(spf), 'papers to sign: a failure shows the named box with Try again (was a red toast)');
const doc = grab('docOpen');
ok(/pSignedOut\(f\.url\)/.test(doc) && /api\('p-job'/.test(doc) && /'data-subdoc': f\.name[^\n]*docOpen\(f\)/.test(APP), 'job documents: a 1-hour link that ran out is fetched fresh before it opens (was: the store\'s "expired" error in the viewer)');
ok(/Android\|SamsungBrowser/.test(grab('viewer')) && /pdfViewerEnabled === false/.test(grab('viewer')), 'job documents on Android: Open / Download buttons instead of a blank PDF frame');
ok(/dlTwice\(function\(\)\{ return api\('p-bid-file'/.test(APP) && /dlTwice\(function\(\)\{ return api\('p-bid-zip'/.test(APP), 'bid plan files + the ZIP: one quiet retry');
/* D — Google Drive links (owner 12/16: "should be sent to admin to make public … a notification admin or office gets"); a fake Google: no real call */
{
  const PRIV = 'https://drive.google.com/file/d/1DemoPrivatePlanSetAAAA/view', OPEN = { on: false };
  const g0 = globalThis.fetch, GCALLS = [];
  globalThis.fetch = async (u, o) => { const x = String(u); if (/drive\.google\.com|docs\.google\.com/.test(x)) { GCALLS.push(x);
      if (OPEN.on) return { status: 200, ok: true, headers: { get: () => null }, text: async () => '<html>A-101 plan set viewer</html>' };
      return { status: 302, ok: false, headers: { get: k => (k.toLowerCase() === 'location' ? 'https://accounts.google.com/ServiceLogin?continue=x' : null) }, text: async () => '' }; }
    return g0(u, o); };
  W.H.cset('users', [{ id: 'U_a', name: 'Demo Admin', email: 'admin@grayco-cs.com', role: 'Admin', active: true }, { id: 'U_o', name: 'Demo Office', email: 'office.person@grayco-cs.com', role: 'Office', active: true },
    { id: 'U_p', name: 'Demo PM', email: 'pm.only@grayco-cs.com', role: 'Project Manager', active: true }]);
  W.H.cset('gc_appr_cards', []); W.H.cset('gc_drive_public', []);
  const DP = require(path.join(WT, 'netlify/functions/_lib/drivepublic.js')), IB = require(path.join(WT, 'netlify/functions/_lib/apprinbox.js'));
  const cards = () => { const v = val('gc_appr_cards'); return (Array.isArray(v) ? v : (v && v.list) || []).filter(c => c && c.kind === 'drive_public'); };
  await DP.queue([{ url: PRIV, label: 'Full plan set (Drive)' }], { where: 'Sample Clinic Remodel', jobId: 'J1' });
  await DP.queue([{ url: PRIV, label: 'Full plan set (Drive)' }, { url: PRIV + '?usp=sharing', label: 'same file' }], { where: 'Sample Clinic Remodel', jobId: 'J1' });
  const cs = cards();
  ok(cs.length === 1, 'D a private Drive link makes exactly ONE card (added twice, two spellings of the same file)', cs.length);
  const c = cs[0] || {};
  ok(c.title === '🔗 Make this Google Drive link viewable by anyone — Sample Clinic Remodel' && c.sub === 'Full plan set (Drive)' && /Share → General access → Anyone with the link → Viewer → Copy link\. Then press ✅ Done\./.test(c.onApprove) && c.meta && c.meta.url === PRIV, 'D the card: title, the file name, the steps, the Drive link (for 📂 Open in Drive)', c);
  const by = IB.peopleByRole({ users: W.H.cloud.get('users') ? JSON.parse(typeof W.H.cloud.get('users').value === 'string' ? W.H.cloud.get('users').value : JSON.stringify(W.H.cloud.get('users').value)) : [] });
  const to = IB.routeCard(c, by, Date.now());
  ok(to.includes('admin@grayco-cs.com') && to.includes('office.person@grayco-cs.com') && !to.includes('pm.only@grayco-cs.com'), 'D it goes to the admin and office roles (🔔 / Approvals) — not to a PM-only person', to);
  ok(MAILN() === 0, 'D no e-mail, no text');
  const H0 = require(path.join(WT, 'netlify/functions/_lib/drivepublic.js'));
  let h = await H0.onInboxDecision(c, 'approved', { email: 'office.person@grayco-cs.com', name: 'Demo Office' });
  const c2 = cards()[0] || {};
  ok(h && h.stillPrivate && c2.status === 'waiting' && /still private — anyone-with-link not set yet/.test(c2.sub), 'D ✅ Done while it is still private (redirect to Google sign-in) → the card stays open: "still private — anyone-with-link not set yet"', { h, st: c2.status, sub: c2.sub });
  /* the sub, before it is public: the friendly message, never Google's sign-in */
  const SP2 = require(path.join(WT, 'netlify/functions/subportal.js'));
  W.putRow('users', 'u_sam', { id: 'u_sam', role: 'sub', approved: true, email: 'sam@demo.test', name: 'Sam', company: 'Sample Drywall', trades: ['Drywall'], profileDone: true, authUserId: 'auth-sam' }, { user_id: 'u_sam', email: 'sam@demo.test' });
  W.putRow('jobs', 'J1', { id: 'J1', title: 'Sample Clinic Remodel', status: 'open', visibility: 'public', draft: false, bidDueDate: '2099-01-10', tradesSought: 'Drywall', projectType: 'residential', plansLinks: [{ id: 'pl1', url: PRIV, label: 'Full plan set (Drive)', vis: 'subs' }] }, { job_id: 'J1' });
  W.putRow('plans', 'J1', { items: [] }, { job_id: 'J1' });
  W.TOK['tk-sam'] = 'sam@demo.test'; W.ACC['sam@demo.test'] = { pw: 'x', id: 'auth-sam' };
  const ls = async () => { const x = await SP2.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer tk-sam', 'x-nf-client-connection-ip': '10.2.2.2' }, body: JSON.stringify({ action: 'link-state', jobId: 'J1', url: PRIV }) }); return { code: x.statusCode, b: JSON.parse(x.body || '{}') }; };
  let st = await ls();
  ok(st.code === 200 && st.b.open === false, 'D the sub taps the private link → { open: false } (the bid site shows "isn\'t shared yet — message …", not Google\'s sign-in)', st);
  /* made public in Drive → ✅ Done clears it */
  OPEN.on = true;
  h = await H0.onInboxDecision(cards()[0], 'approved', { email: 'admin@grayco-cs.com', name: 'Demo Admin' });
  const led = (val('gc_drive_public') || []); const lrow = (Array.isArray(led) ? led : led.list || []).find(x => x.url === PRIV);
  ok(h && h.public && lrow && lrow.state === 'public', 'D ✅ Done once it opens for anyone (200, no sign-in redirect) → marked public ✓', { h, lrow });
  ok(GCALLS.every(u => !/accounts\.google\.com/.test(u)), 'D the check never signs in to Google (an unauthenticated fetch of the link only)');
  st = await ls(); ok(st.code === 200 && st.b.open === true, 'D the sub taps it now → it opens', st);
  /* the bid site + portal show the not-shared message for a private link */
  const STO = fs.readFileSync(path.join(WT, 'subportal-app/src/storage.js'), 'utf8'), APPX = fs.readFileSync(path.join(WT, 'subportal-app/src/App.jsx'), 'utf8');
  ok(/export function openDriveLink/.test(STO) && /drive: true/.test(STO) && /openDriveLink\(e, l\.url/.test(APPX) && /openDriveLink\(e, g\.url/.test(APPX) && /isn't shared yet — message/.test(APPX), 'D bid site: a Drive link tap asks first; not shared → "This file is a Google Drive link that isn\'t shared yet — message …" + 💬 Message them');
  ok(/function driveGo\(j, l\)/.test(APP) && /api\('p-link-state'/.test(APP) && /dlDrive: "This file is a Google Drive link that isn't shared yet — message \{who\} for the plans\."/.test(APP), 'D GrayCo portal: the same for a bid job\'s Drive link');
  /* hooks: staff post / plan link added, the bid inbox's import, the background run */
  const BHS = fs.readFileSync(path.join(WT, 'netlify/functions/bid-hub.js'), 'utf8'), BIS = fs.readFileSync(path.join(WT, 'netlify/functions/bid-inbox.js'), 'utf8'), BGS = fs.readFileSync(path.join(WT, 'netlify/functions/drivepdf-background.js'), 'utf8');
  ok((BHS.match(/await drivePublicAsk\(job, who\)/g) || []).length === 2 && /drivepublic\.js'\)/.test(BIS) && /DPUB\.queue\(/.test(BIS) && /drivepublic\.js'\)\.queue/.test(BGS), 'D every place a Drive link comes in asks: post / 🔗 plan link added (bid-hub), the bid inbox (e-mail), the background copy run');
  const IDX = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');
  ok(/<script src="drivepub-crm\.js" id="gc-patch-drivepub" defer><\/script>/.test(IDX) && /📂 Open in Drive/.test(fs.readFileSync(path.join(WT, 'drivepub-crm.js'), 'utf8')), 'D the CRM\'s ✅ Approvals: 🔗 block with 📂 Open in Drive + ✅ Done (index.html script tag)');
  /* the CRM block's server side: admin / office only; ✅ Done there runs the same check */
  OPEN.on = false; W.H.cset('gc_appr_cards', []); W.H.cset('gc_drive_public', []);
  const PRIV2 = 'https://drive.google.com/file/d/1DemoSecondPlanSetBBBB/view';
  await DP.queue([{ url: PRIV2, label: 'Specs (Drive)' }], { where: 'Sample Warehouse', jobId: 'J2' });
  const BH = require(path.join(WT, 'netlify/functions/bid-hub.js'))._test;
  const pmR = await BH.drivePub({ email: 'pm.only@grayco-cs.com', role: 'pm' }, {});
  ok(pmR.code === 403, 'D the CRM block: a PM-only person is refused (403)', pmR);
  const ls1 = await BH.drivePub({ email: 'office.person@grayco-cs.com', role: 'office', office: true }, {});
  ok(ls1.ok && ls1.waiting.length === 1 && ls1.waiting[0].url === PRIV2, 'D the CRM block lists the waiting link for the office', ls1);
  const dn1 = await BH.drivePub({ email: 'admin@grayco-cs.com', role: 'admin', admin: true, name: 'Demo Admin' }, { done: ls1.waiting[0].key });
  ok(dn1.ok && dn1.still && dn1.waiting.length === 1, 'D ✅ Done on the CRM block while still private → stays, "still private"', dn1);
  OPEN.on = true;
  const dn2 = await BH.drivePub({ email: 'admin@grayco-cs.com', role: 'admin', admin: true, name: 'Demo Admin' }, { done: ls1.waiting[0].key });
  ok(dn2.ok && dn2.public && dn2.waiting.length === 0, 'D ✅ Done once public → public ✓, gone from the list', dn2);
  globalThis.fetch = g0;
}
console.log('DLFIX_fn ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
