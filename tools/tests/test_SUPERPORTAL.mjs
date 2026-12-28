// test_SUPERPORTAL.mjs <build-dir> — patch SUPERPORTAL (owner 11/25): "Make sure the superintendent can post updates to the customer or
// patch PMPOSTALL (owner 12/21): a Superintendent no longer gets customer portals ("APMs and supers don't see or edit any customer portal info") — those checks are inverted below; the 🔧 Sub portal, posts and paperwork checks stand.
// sub portal, have on his left tabs the portals." + "superintendent is responsible for all of the paperwork".
//   · a Superintendent (superintendent on job A, PM on job B, nothing on job C): his left menu has 🔨 Sub Portal and 👤 Customer portals;
//     Customer portals lists A and B, not C; 📣 Post to customer on A lands where a PM's post lands (job.portalPosts); 🏠 Make portal;
//     the 📒 Site Book job page has the portal buttons on A, none on C; on the phone A / B cards have 👤 / 🔧, C's job page has none;
//     🔧 Sub portal → 💬 Post to the sub reaches the sub thread (portal-access s-send); phone width: no sideways scroll; no page errors.
//   · paperwork: ＋ Add a required paper on A (not C); the paperwork To-Do goes to the superintendent (PM named as pmCc), the PM when
//     no superintendent is set; the "no daily log" reminder of job A goes to the superintendent, not the PM.
//   · a Crew Lead gets no portal buttons and no Customer portals tab; a PM still works as before (his jobs, the same post).
// Usage: node test_SUPERPORTAL.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs) — made-up data, nothing leaves the machine.
import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2];
if (!build) { console.error('usage: node test_SUPERPORTAL.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const sleep = H.sleep;
H.ACCOUNTS['super@grayco-cs.com'] = { id: 'u-super', name: 'Demo Super', role: 'staff' };
H.ACCOUNTS['crew@grayco-cs.com'] = { id: 'u-crew', name: 'Demo Crew', role: 'staff' };
const TOKA = 'A'.repeat(43), PURL = 'https://app.local/portal.html#t=' + TOKA, NEWURL = 'https://app.local/portal.html#t=' + 'B'.repeat(43);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const D0 = new Date(); const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Demo Owner', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Sample PM', email: 'sbiffle@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u9', name: 'Demo Super', email: 'super@grayco-cs.com', role: 'Superintendent', active: true },
  { id: 'u8', name: 'Demo Crew', email: 'crew@grayco-cs.com', role: 'Crew Lead', active: true }]);
H.cset('projects', [
  { id: 'PA', po: 'PO-7001', name: 'Job A Kitchen', client: 'Sample Homeowner A', address: '1 Demo St', pm: 'Sample PM', superintendent: 'Demo Super', status: 'Active', startDate: ymd(new Date(Date.now() - 20 * 864e5)), portalUrl: PURL, updatedAt: ago(1),
    subs: [{ id: 'r1', subId: 'S1', name: 'Ace Drywall', trade: 'Drywall', status: 'Awarded' }] },
  { id: 'PB', po: 'PO-7002', name: 'Job B Roof', client: 'Sample Homeowner B', address: '2 Demo St', pm: 'Demo Super', status: 'Active', updatedAt: ago(2) },
  { id: 'PC', po: 'PO-7003', name: 'Job C Deck', client: 'Sample Homeowner C', address: '3 Demo St', pm: 'Sample PM', status: 'Active', startDate: ymd(new Date(Date.now() - 20 * 864e5)), portalUrl: 'https://app.local/portal.html#t=' + 'C'.repeat(43), updatedAt: ago(3) }]);
H.cset('subs', [{ id: 'S1', name: 'Ace Drywall', company: 'Ace Drywall', trade: 'Drywall', isSub: true, phone: '9015552000' }]);
H.cset('schedule', []); H.cset('punch', []); H.cset('leads', []);
const CAP = { sub: [], create: [] };
H.onFn('portal', ({ body }) => { if (body && body.action === 'create') { CAP.create.push(body); return { ok: true, url: NEWURL }; } return { ok: true }; });
async function mocks(c){
  await c.ctx.route(u => /\/\.netlify\/functions\/portal-access/.test(u.href || u), async r => {
    let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    if (b.action === 's-send') { CAP.sub.push(b); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, id: 'm' + CAP.sub.length }) }); }
    if (b.action === 's-thread') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, messages: [] }) });
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
}
const OPEN = [];
async function desk(email, who, vp){
  const c = await H.computer(who, { build, viewport: vp }); OPEN.push(c); await mocks(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 3 && !!window._gcSuperPortal && !!window._gcFP && document.readyState !== 'loading' /* the last page scripts have run */, null, 40000);
  await sleep(2500);
  return c;
}
const MENU = c => c.ev(() => [...document.querySelectorAll('aside nav button, nav button')].filter(b => !!b.offsetParent).map(b => b.innerText.replace(/\s+/g, ' ').trim()));   /* PMPOSTALL: what is on screen */
const cpJobs = c => c.ev(() => [...document.querySelectorAll('#gc-cpx-mount [data-spx-pid]')].map(e => e.getAttribute('data-spx-pid')));
const posts = pid => { const p = (H.cget('projects') || []).find(x => x && x.id === pid); return (p && p.portalPosts) || []; };
async function waitCloud(fn, ms){ const t0 = Date.now(); while (Date.now() - t0 < (ms || 30000)) { if (fn()) return true; await sleep(500); } return false; }
const noSideways = c => c.ev(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) <= window.innerWidth + 1);
async function postVia(c, pid, text){
  await c.ev(p => { const b = document.querySelector('#gc-cpx-mount [data-spx-a="post"][data-pid="' + p + '"]'); if (b) b.click(); }, pid); await sleep(700);
  const opened = await c.ev(() => !!document.getElementById('gcq-post-text'));
  if (opened) { await c.page().locator('#gcq-post-text').fill(text); await c.ev(() => document.getElementById('gcq-post-go').click()); }
  return opened;
}
try {
  // ══════════ SUPERINTENDENT (desk) ══════════
  const S = await desk('super@grayco-cs.com', 'super');
  const m = await MENU(S); console.log('    super menu: ' + JSON.stringify(m));
  /* patch PMPOSTALL (owner 12/21): "APMs and supers don't see or edit any customer portal info" — the 👤 Customer portals tab and the
     customer portal buttons are gone for a super; 🔧 Sub portal, posts, paperwork stay. */
  ok(m.some(t => /Sub Portal/.test(t)) && !m.some(t => /Customer portals/.test(t)), 'Superintendent: the left menu has 🔨 Sub Portal, no 👤 Customer portals (PMPOSTALL)', m);
  ok(await S.ev(() => window._gcUx && window._gcUx.Superintendent.indexOf('subportal') >= 0 && window._gcUx.Superintendent.indexOf('custportals') >= 0), 'the role table (saved or built-in) has the new tabs merged in');
  const e0 = S.errs.length;
  await S.ev(() => window._setView('custportals')); await sleep(1500);
  const cpx = await S.ev(() => ({ view: localStorage.getItem('grayco_view'), rows: [...document.querySelectorAll('#gc-cpx-mount [data-spx-pid]')].filter(e => e.offsetParent).length, canTab: window._gcSuperPortal.state().canTab, custA: window._gcFP.perms('PA').cust, subA: window._gcFP.perms('PA').sub }));
  ok(cpx.view !== 'custportals' && !cpx.rows && cpx.canTab === false, '👤 Customer portals does not open for the super (PMPOSTALL)', cpx);
  ok(!cpx.custA && cpx.subA, 'job A: no customer portal power, the 🔧 Sub portal stays (PMPOSTALL)', cpx);
  const refused = await S.ev(() => ({ c: window._gcFP.perms('PC'), run: window._gcFP.run('fp-cust', window._crm.projects.find(p => p.id === 'PC')), sb: window._gcSuperPortal.sbBtns(window._crm.projects.find(p => p.id === 'PC')) }));
  ok(!refused.c.cust && !refused.c.sub && !refused.run && !refused.sb, 'job C: no customer / sub portal powers at all', refused);
  // 📒 Site Book job page
  await S.ev(() => window._setView('sitebook')); await sleep(1500);
  await S.ev(() => { try { window._gcRP.site().open('PA'); } catch (e) {} }); await sleep(1500);
  const sbA = await S.ev(() => [...document.querySelectorAll('[data-spx-sb]')].map(b => b.getAttribute('data-spx-sb') + ':' + b.getAttribute('data-pid')));
  ok(!sbA.includes('cust:PA') && sbA.includes('sub:PA'), '📒 Site Book job A: 🔧 Sub portal in the header, no 👤 Customer portal (PMPOSTALL)', sbA);
  await S.ev(() => document.querySelector('[data-spx-sb="sub"]').click()); await sleep(900);
  ok(await S.ev(() => !!document.querySelector('.gcfp-sheet, .gcsub-sheet, #gcsub-msg')), 'the Site Book 🔧 Sub portal opens the sub portal sheet');
  await S.ev(() => document.querySelectorAll('.gcfp-sheet,.gcsub-sheet,#gcpe,#gcq-post').forEach(o => o.remove()));
  // paperwork
  const pw = await S.ev(() => ({ canA: window._gcJobReq.canAdd(window._crm.projects.find(p => p.id === 'PA')), canC: window._gcJobReq.canAdd(window._crm.projects.find(p => p.id === 'PC')),
    toA: window._gcPaperTo(window._crm.projects.find(p => p.id === 'PA')), ccA: window._gcPaperCc(window._crm.projects.find(p => p.id === 'PA')),
    toC: window._gcPaperTo(window._crm.projects.find(p => p.id === 'PC')), ccC: window._gcPaperCc(window._crm.projects.find(p => p.id === 'PC')),
    ghost: window._gcPaperTo({ id: 'X', pm: 'Sample PM', superintendent: 'Nobody On Team' }) }));
  ok(pw.canA && !pw.canC, 'paperwork: ＋ Add a required paper on his job A, not on job C', pw);
  ok(pw.toA === 'Demo Super' && pw.ccA === 'Sample PM' && pw.toC === 'Sample PM' && pw.ccC === '' && pw.ghost === 'Sample PM', 'paperwork To-Dos: the job\'s superintendent (PM named as pmCc); the PM when no superintendent is set or he is not on the team', pw);
  ok(S.errs.length === e0 && !S.errs.length, 'Superintendent desk: no page errors', S.errs.slice(0, 3));
  // phone width: the Customer portals tab
  await S.page().setViewportSize({ width: 390, height: 844 }); await S.ev(() => window._setView('sitebook')); await sleep(1500);
  ok(await noSideways(S), 'phone width (390 px): no sideways scroll');
  await S.close(); OPEN.length = 0;

  // ══════════ SUPERINTENDENT (phone, GrayCo Field) ══════════
  const SP = await H.computer('superphone', { build, mobile: true }); OPEN.push(SP); await mocks(SP);
  await H.signIn(SP, 'super@grayco-cs.com', 9000);
  await H.waitFor(SP, () => (window._crm && window._crm.projects || []).length >= 3 && !!window._gcFP, null, 40000); await sleep(2500);
  const cards = await SP.ev(() => { try { window._gcField && window._gcField.open && window._gcField.open(); } catch (e) {} return [...document.querySelectorAll('#_gcJobPick .fh-job')].map(j => ({ pid: j.getAttribute('data-job'), b: [...j.querySelectorAll('.fp-row [data-fa]')].map(b => b.getAttribute('data-fa')) })); });
  const cA = cards.find(x => x.pid === 'PA'), cB = cards.find(x => x.pid === 'PB'), cC = cards.find(x => x.pid === 'PC');
  ok(!!cA && !cA.b.includes('fp-cust') && cA.b.includes('fp-sub') && !!cB && !cB.b.includes('fp-cust') && cB.b.includes('fp-sub') && (!cC || (!cC.b.includes('fp-cust') && !cC.b.includes('fp-sub'))), 'Field job cards: 🔧 Sub portal on A and B (no 👤 Customer portal — PMPOSTALL), none on C', cards);
  await SP.ev(() => { document.querySelectorAll('#_gcJobPick').forEach(o => o.remove()); window._gcJobDashboard('PA'); }); await sleep(1200);
  const tA = await SP.ev(() => [...document.querySelectorAll('#_gcJobDash .gcfp-t')].map(b => b.getAttribute('data-fp')));
  ok(!tA.includes('cust') && tA.includes('sub'), 'job A field page: 🔧 Sub portal tile, no 👤 Customer portal (PMPOSTALL)', tA);
  await SP.ev(() => document.querySelector('#_gcJobDash .gcfp-t[data-fp="sub"]').click()); await sleep(1000);
  await SP.ev(() => { const b = document.querySelector('.gcfp-sheet [data-k="S1"]'); if (b) b.click(); }); await sleep(800);
  await SP.ev(() => { const b = document.querySelector('.gcfp-sheet [data-s="post"]'); if (b) b.click(); }); await sleep(1000);
  const hasMsg = await SP.ev(() => !!document.getElementById('gcsub-msg'));
  if (hasMsg) { await SP.page().locator('#gcsub-msg').fill('SP test: super to Ace'); await SP.ev(() => document.getElementById('gcsub-send').click()); await sleep(1500); }
  ok(hasMsg && CAP.sub.some(x => x.action === 's-send' && x.projectId === 'PA' && x.party === 's:S1' && x.text === 'SP test: super to Ace'), '🔧 Sub portal → 💬 Post to Ace Drywall reaches the sub thread (s-send, party s:S1)', CAP.sub);
  await SP.ev(() => { document.querySelectorAll('.gcfp-sheet,.gcsub-sheet,._gcSheetOv').forEach(o => o.remove()); document.querySelectorAll('#_gcJobDash').forEach(o => o.remove()); window._gcJobDashboard('PC'); }); await sleep(1200);
  const tC = await SP.ev(() => [...document.querySelectorAll('#_gcJobDash .gcfp-t')].map(b => b.getAttribute('data-fp')));
  ok(!tC.includes('cust') && !tC.includes('sub'), 'job C field page: no portal tiles', tC);
  ok(await noSideways(SP), 'phone: no sideways scroll');
  ok(!SP.errs.length, 'Superintendent phone: no page errors', SP.errs.slice(0, 3));
  await SP.close(); OPEN.length = 0;

  // ══════════ the office board: the "no daily log" reminder ══════════
  const O = await desk('wjohnson@grayco-cs.com', 'owner');
  const bd = await O.ev(() => window._gcOfficeTab.pmBoard().map(r => ({ n: r.name, nolog: r.g.nolog.map(x => x.id) })));
  const sup = bd.find(r => r.n === 'Demo Super') || { nolog: [] }, pm = bd.find(r => r.n === 'Sample PM') || { nolog: [] };
  ok(sup.nolog.includes('PA') && !pm.nolog.includes('PA') && pm.nolog.includes('PC'), '📝 No daily log for 3+ days: job A\'s reminder is the superintendent\'s (not the PM\'s); job C\'s stays the PM\'s', bd);
  const oj = await O.ev(() => window._gcSuperPortal.jobs().map(p => p.id));
  ok(['PA', 'PB', 'PC'].every(x => oj.includes(x)), 'owner: 👤 Customer portals lists every open job', oj);
  ok(!O.errs.length, 'owner: no page errors', O.errs.slice(0, 3));
  await O.close(); OPEN.length = 0;

  // ══════════ CREW LEAD ══════════
  const C = await desk('crew@grayco-cs.com', 'crew');
  const cm = await MENU(C), cp = await C.ev(() => ({ tab: window._gcSuperPortal.canTab(), a: window._gcFP.perms('PA'), c: window._gcFP.perms('PC'), jobs: window._gcSuperPortal.jobs().length }));
  ok(!cm.some(t => /Customer portals/.test(t)) && !cp.tab && !cp.a.cust && !cp.a.sub && !cp.c.cust && !cp.c.sub && cp.jobs === 0, 'a Crew Lead: no 👤 Customer portals tab and no portal buttons', { cm, cp });
  ok(!C.errs.length, 'crew: no page errors', C.errs.slice(0, 3));
  await C.close(); OPEN.length = 0;

  // ══════════ PM (as before) ══════════
  const P = await desk('sbiffle@grayco-cs.com', 'pm');
  const pmm = await MENU(P);
  const pp = await P.ev(() => ({ a: window._gcFP.perms('PA'), b: window._gcFP.perms('PB'), c: window._gcFP.perms('PC') }));
  ok(pp.a.cust && pp.a.sub && pp.c.cust && pp.c.sub && !pp.b.cust && !pp.b.sub, 'PM: portal buttons on their own jobs A and C, not on B (PMONLYMINE: a PM sees only their own; posting elsewhere = 💎 Post on another job)', pp);
  ok(pmm.some(t => /Customer portals/.test(t)), 'PM: 👤 Customer portals in his menu', pmm);
  await P.ev(() => window._setView('custportals')); await H.waitFor(P, () => document.querySelectorAll('#gc-cpx-mount [data-spx-pid]').length > 0, null, 15000);
  const pj = await cpJobs(P);
  ok(pj.includes('PA') && pj.includes('PC') && !pj.includes('PB'), 'PM: Customer portals lists their own open jobs only (PMONLYMINE)', pj);
  ok(await postVia(P, 'PC', 'SP test: PM update on C'), 'PM: 📣 Post opens the same post sheet');
  ok(await waitCloud(() => posts('PC').some(x => x.text === 'SP test: PM update on C')), 'PM: the post lands in job C\'s portal posts — the same place as the super\'s', posts('PC'));
  ok(!posts('PA').some(x => /super update/.test(x.text || '')), 'no customer portal post from the super (PMPOSTALL)', posts('PA'));
  ok(!P.errs.length, 'PM: no page errors', P.errs.slice(0, 3));
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const x of OPEN) await x.close().catch(() => {});
console.log(`SUPERPORTAL ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
