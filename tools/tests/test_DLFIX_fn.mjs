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
console.log('DLFIX_fn ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
