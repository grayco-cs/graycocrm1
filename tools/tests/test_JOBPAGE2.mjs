// test_JOBPAGE2.mjs <build-dir> [shot.png] — patch JOBPAGE2 (owner 12/9): the desk job page and its setup checklist.
// Offline harness (GC_HARNESS), made-up people / jobs only; nothing is sent anywhere.
//   S. static: the patch is in, idempotent markers, no navy / model names in the new code, no popup calls in it.
//   A. required / suggested (window._gcSetupReq): only the signed contract is required; a signed proposal or a signed estimate counts;
//      the "Finish job setup" To-Do label lists only the signed contract, and there is none once a proposal is signed.
//   B. the desk job page (a roofing job with an estimate):
//      · JOB TOOLS order: 🧭 Steps & papers → ⚙ Customer automations → 🔗 Portals (customer | sub) → 🧰 Job tools (groups) … 📏 Measure / Plans last;
//      · Steps & papers: "Contract signed" Required + ➡ Next; every other step Suggested under "Optional tools ▾", with ✕ Not needed;
//        the 📄 papers (Proposal, Change Order, Warranty, Notice of Cancellation…) each once on the page, Open / Download / Print,
//        → Assign inline (saved on the job), ⬇ Download all / 🖨 Print all once; no separate 📄 Paperwork card;
//      · the estimate signed → the contract step ticks itself ("signed estimate"), the ➡ Next line goes quiet ("Suggested: …");
//      · 🔗 Portals: 📎 Requested from customer (compact, its Open inline — no overlay) beside 👷 Subs & portal messages;
//      · 🧰 Job tools: 📄 Papers ▾ / 🎬 Media ▾ open inline; every original action is one tap inside a group;
//      · 🏠 Roof from address is not under the job title; it is in 📏 Measure / Plans (open on a roofing job), accent not orange;
//      · ⚙ Customer automations: Change opens inline (default: on/off on each switch, channel line), Close; no dialog;
//      · no 🏗 GC portal row (GC or not);
//      · no browser-default (unstyled) button on the job page; no navy background; no page errors, no dialogs.
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = process.argv[2], SHOT = process.argv[3] || '';
if (!build) { console.error('usage: node test_JOBPAGE2.mjs <dir with index.html> [shot.png]'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;

/* ── S. static ── */
console.log('S. static');
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const i0 = html.indexOf('<script id="gc-patch-jobpage2">'), mod = i0 >= 0 ? html.slice(i0, html.indexOf('</script>', i0)) : '';
ok(!!mod && html.split('<script id="gc-patch-jobpage2">').length === 2 && (html.match(/__GC_PATCH_JOBPAGE2__/g) || []).length >= 2, 'the JOBPAGE2 block is in, once');
ok(!/claude|gpt-|sonnet|opus|haiku/i.test(mod) && !/navy|#0f2440|#1e3a5f|#0a1628|#241968|#1b1640/i.test(mod), 'no model names, no navy in the new code');
ok(!/\b(alert|confirm|prompt)\s*\(|window\.open\(/.test(mod), 'no popups in the new code');
const py = fs.readFileSync(path.join(build, 'tools/patch_JOBPAGE2.py'), 'utf8');
ok(/already patched/.test(py) && /assert n == 1/.test(py), 'the patch script is idempotent and asserts each anchor once');
ok(!/gca11-bar button,\.gca11-btn\{background:#241968/.test(html) && !/\.gcrm button\.pri\{background:#b45309/.test(html), 'the navy 📎 Open and the orange roof button are gone');

const EMAIL = 'owner.jp2@grayco-cs.com', PMEM = 'pm.jp2@grayco-cs.com';
H.ACCOUNTS[EMAIL] = { id: 'u-jp2own', name: 'Demo Owner', role: 'admin' };
H.ACCOUNTS[PMEM] = { id: 'u-jp2pm', name: 'Demo PM', role: 'staff' };
const at = new Date(Date.now() - 20 * 864e5).toISOString();
const NEEDS = []; H.onFn('cust-care', ({ body }) => { NEEDS.push(body && body.action); if (body && body.action === 'needs-list') return { ok: true, items: [{ id: 'n1', kind: 'hoa', label: 'HOA approval letter', status: 'open', createdAt: at }, { id: 'n2', kind: 'colors', label: 'Paint / material colors', status: 'done', createdAt: at, answeredAt: at }] }; return { ok: true }; });
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: EMAIL, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: PMEM, role: 'Project Manager', active: true }]);
H.cset('projects', [
  { id: 'PJR', name: 'Demo Reroof', client: 'Demo Client', clientPhone: '9015550101', clientEmail: 'client@example.com', preferredContact: 'Text', address: '1 Demo St, Memphis, TN', status: 'active', type: 'Roofing', contract: 18250, pm: 'Demo PM', autoPO: 'T901', portalUrl: 'https://crm.grayco-cs.com/portal.html#t=demo', startDate: at.slice(0, 10), createdAt: at, updatedAt: at },
  { id: 'PJK', name: 'Demo Kitchen', client: 'Demo Two', clientPhone: '9015550102', address: '2 Demo St, Memphis, TN', status: 'active', type: 'Residential Reno', contract: 9000, pm: 'Demo PM', autoPO: 'T902', createdAt: at, updatedAt: at },
  { id: 'PJP', name: 'Demo Porch', client: 'Demo Three', clientPhone: '9015550103', address: '3 Demo St, Memphis, TN', status: 'active', type: 'Residential Reno', contract: 4000, pm: 'Demo PM', autoPO: 'T903', createdAt: at, updatedAt: at }]);
H.cset('estimates', [
  { id: 'EJR', pid: 'PJR', name: 'Demo reroof estimate', client: 'Demo Client', status: 'Sent', totalCharge: 18250, totalCost: 12000, lines: [{ id: 'l1', desc: 'Demo tear-off and install', qty: 1, cost: 12000, charge: 18250 }], savedAt: at, createdAt: at, updatedAt: at },
  { id: 'EJP', pid: 'PJP', name: 'Demo porch proposal', kind: 'proposal', client: 'Demo Three', status: 'Signed', signedAt: at, totalCharge: 4000, lines: [{ id: 'l2', desc: 'Demo porch', qty: 1, cost: 2000, charge: 4000 }], savedAt: at, createdAt: at, updatedAt: at }]);
['invs', 'expenses', 'schedule', 'leads', 'subs', 'vendors', 'punch', 'projectDocs', 'customers'].forEach(k => H.cset(k, []));

const OPEN = [];
try {
  const A = await H.computer('Desk', { build, viewport: { width: 1440, height: 1000 } }); OPEN.push(A);
  ok(await H.signIn(A, EMAIL, 60000), 'the owner signs in at a desk');
  await H.waitFor(A, () => (window._crm && window._crm.projects || []).length >= 3 && (window._crm.estimates || window._gcEstimatesState || []).length >= 2 && !!window._gcSetupReq && typeof window._navToJob === 'function' && !!window._gcEstFlow, null, 90000);
  await sleep(2500);

  /* ── A. the rule ── */
  console.log('A. required / suggested');
  const R = await A.ev(() => { const S = window._gcSetupReq, P = id => window._crm.projects.find(x => x.id === id);
    const st = window._gcJobSteps.PLAY.construction[1], rf = window._gcJobSteps.PLAY.roofing[1];
    return { req: st.filter(x => S.isRequired(x)).map(x => x[0]).concat(rf.filter(x => S.isRequired(x)).map(x => x[0])),
      permit: S.isRequired(st.find(x => x[0] === 'c2')), sel: S.isRequired(st.find(x => x[0] === 'c3')), paper: S.isRequired({ doc: 'gcb_contract' }), permitPaper: S.isRequired({ doc: 'gcb_permit_auth' }),
      kMiss: S.missing(P('PJK')), pSigned: S.contractSigned(P('PJP')), pMiss: S.missing(P('PJP')), rSigned: S.contractSigned(P('PJR')).signed,
      contractFlag: S.missing(Object.assign({}, P('PJK'), { contractSigned: true })), label: window._gcSetupTo && window._gcSetupTo.missing(P('PJK')) };
  });
  ok(JSON.stringify(R.req) === '["c1","r1"]' && R.paper && !R.permit && !R.sel && !R.permitPaper, 'only the signed contract is required (steps c1 / r1, paper gcb_contract); permit and selections are suggested', R);
  ok(R.pSigned.signed && R.pSigned.via === 'proposal' && R.pMiss.length === 0, 'a signed proposal counts as the signed contract', R.pSigned);
  ok(JSON.stringify(R.kMiss) === '["signed contract"]' && !R.rSigned && R.contractFlag.length === 0, 'missing: only "signed contract" (gone once it is signed)', R);
  ok(JSON.stringify(R.label) === '["signed contract"]', 'the "Finish job setup" To-Do counts only the required item', R.label);

  /* ── B. the job page ── */
  console.log('B. the desk job page');
  const go = async id => { for (let k = 0; k < 5; k++) { await A.ev(id => { window._gcOpenProject = { id }; window._setView('projects'); window._navToJob(id); }, id); if (await H.waitFor(A, id => window._gcOpenProject && window._gcOpenProject.id === id && /← All Projects/.test((document.querySelector('main') || {}).innerText || ''), id, 4000)) return true; } return false; };
  ok(await go('PJR'), 'the roofing job opens');
  ok(await H.waitFor(A, () => !!document.querySelector('#gc-js [data-jp2-papers]') && !!document.querySelector('#gc-jp2-portals .gca11-jobbar') && !!document.querySelector('#gc-jp2-portals .gcsub-row') && !!document.getElementById('gc-jp2-tools') && !!document.querySelector('#gc-jp2-measure section.gcrm'), null, 30000), 'the new blocks are drawn',
    await A.ev(() => ({ js: !!document.getElementById('gc-js'), pap: !!document.querySelector('[data-jp2-papers]'), por: !!document.getElementById('gc-jp2-portals'), t: !!document.getElementById('gc-jp2-tools'), m: !!document.getElementById('gc-jp2-measure'), err: window.__gcJp2Err })));
  await sleep(2500); await A.ev(() => document.querySelectorAll('.gcf-row[aria-expanded="false"]').forEach(b => b.click()));   /* 12/28: the boxes are closed rows; open them first, as a person does */ await sleep(400);
  const L = await A.ev(() => {
    const box = document.getElementById('gc-job-widgets'), top = e => e ? Math.round(e.getBoundingClientRect().top) : null;
    const back = [...document.querySelectorAll('main button')].find(b => /^\s*←\s*All Projects\s*$/.test(b.textContent || '')), root = back.parentElement;
    const ys = { js: top(document.getElementById('gc-js')), auto: top(box.querySelector(':scope > .gcja-bar')), portals: top(document.getElementById('gc-jp2-portals')), tools: top(document.getElementById('gc-jp2-tools')), measure: top(document.getElementById('gc-jp2-measure')) };
    const others = [...box.children].filter(x => getComputedStyle(x).display !== 'none' && !['gc-js', 'gc-jp2-portals', 'gc-jp2-tools', 'gc-jp2-measure'].includes(x.id) && !x.classList.contains('gcja-bar') && !x.classList.contains('gcf-row')).map(top);
    const roofUnderTitle = [...root.children].indexOf(document.querySelector('section.gcrm')) >= 0;
    const half = w => document.querySelector('#gc-jp2-portals [data-jp2-half="' + w + '"]');
    return { ys, maxOther: Math.max(...others), minOther: Math.min(...others), roofUnderTitle, cust: half('cust') && half('cust').innerText.replace(/\s+/g, ' ').slice(0, 3000), need: (document.querySelector('#gc-jp2-portals [data-jp2-need]') || {}).textContent, sub: half('sub') && half('sub').innerText.replace(/\s+/g, ' ').slice(0, 300),
      gcefDesk: !!document.querySelector('main section.gcef') || !!document.getElementById('gc-jd') || !!document.getElementById('gc-da'), roofOpen: document.getElementById('gc-jp2-measure').open, roofBg: getComputedStyle(document.querySelector('#gc-jp2-measure section.gcrm [data-rm="measure"]') || document.body).backgroundColor };
  });
  ok(L.ys.js < L.ys.auto && L.ys.auto < L.ys.portals && L.ys.portals < L.ys.tools && L.ys.tools <= L.minOther && L.ys.measure > L.maxOther, 'JOB TOOLS order: Steps & papers → Customer automations → Portals → Job tools … Measure / Plans last', L);
  ok(/Customer portal/i.test(L.cust) && /Requested from customer/.test(L.cust) && /1 waiting on the customer/.test(L.need || '') && /Sub portal/i.test(L.sub) && /Subs & portal messages/.test(L.sub), '🔗 Portals: customer half (📎 requested, 1 waiting) beside the sub half', L);
  ok(!L.roofUnderTitle && L.roofOpen && L.roofBg !== 'rgb(180, 83, 9)', '🏠 Roof from address: not under the job title; in 📏 Measure / Plans (open on a roofing job), not orange', L);
  ok(!L.gcefDesk, 'no separate 📄 Paperwork card, 📑 Paperwork list or ✍️ Customer papers card on the desk job page', L);

  /* Steps & papers */
  await H.waitFor(A, () => /portal/i.test((document.querySelector('#gc-js [data-gcef-st]') || {}).textContent || ''), null, 20000);
  const J = await A.ev(() => { const c = document.getElementById('gc-js'); const t = c.innerText;
    const c1 = c.querySelector('[data-step="r1"]'), r2 = c.querySelector('[data-step="r2"]');
    const names = [...document.querySelectorAll('main [data-gcef-doc], main [data-paper]')].map(x => x.getAttribute('data-paper') || x.getAttribute('data-gcef-doc'));
    return { next: (c.querySelector('[data-js-next]') || {}).textContent, req: c1 && /Required/.test(c1.innerText), sug: r2 && /Suggested/.test(r2.textContent) && !!r2.closest('details.jp2-opt') && !!r2.querySelector('[data-js-na]'),
      papers: names, dlall: c.querySelectorAll('[data-gcef-a="dlall"]').length, prall: c.querySelectorAll('[data-gcef-a="prall"]').length, propRow: c1 && !!c1.querySelector('[data-gcef-a="open"][data-gcef-id="proposal"]') && !!c1.querySelector('[data-gcef-a="dl"]') && !!c1.querySelector('[data-gcef-a="pr"]'),
      who: !!(c1 && c1.querySelector('select[data-js-who]')), other: !!c.querySelector('details.jp2-other [data-paper="cancel"]'), st: (c.querySelector('[data-gcef-st]') || {}).textContent };
  });
  ok(/➡ Next: Contract signed/.test(J.next) && J.req, '"Contract signed" is Required and the ➡ Next line points at it', J);
  ok(J.sug, 'the permit step is Suggested, under "Optional tools ▾", with ✕ Not needed', J);
  ok(J.propRow && J.who, 'the Proposal & Contract sits on the contract step: Open / Download / Print + → Assign', J);
  const dup = J.papers.filter((x, i) => J.papers.indexOf(x) !== i);
  ok(J.papers.length >= 4 && !dup.length && J.papers.includes('co') && J.papers.includes('warranty') && J.other, 'each paper once on the page (change order, warranty on their steps; Notice of Cancellation under 📎 Other papers)', J.papers);
  ok(J.dlall === 1 && J.prall === 1 && /portal/i.test(J.st || ''), '⬇ Download all / 🖨 Print all once, with the portal status', J);
  /* the portal-defaults branch's switch + "Put selected in portal" are used when present (a stand-in here; nothing is posted) */
  const PDX = await A.ev(async () => { const calls = [], realDef = window._gcPortalDef, realDoc = window._gcPortalDoc; window._gcPortalDef = undefined; window._gcPortalDoc = { isOn: () => false, set: () => {}, item: () => null, post: p => { calls.push(p.id); },
      renderSwitch: (p, k) => '<label class="pdsw-stub" data-k="' + k + '"><input type="checkbox"> In portal</label>' };
    window._gcJobSteps.repaint && window._gcJobSteps.repaint(); await new Promise(r => setTimeout(r, 2500));
    const c = document.getElementById('gc-js'), sw = [...c.querySelectorAll('.pdsw-stub')].map(x => x.getAttribute('data-k'));
    const hb = c.querySelectorAll('[data-jp2-postsel]'); if (hb[0]) hb[0].click();
    const r = { sw, head: hb.length, calls: calls.slice() }; window._gcPortalDoc = realDoc; window._gcPortalDef = realDef; if (!realDoc) delete window._gcPortalDoc; window._gcJobSteps.repaint && window._gcJobSteps.repaint(); return r; });
  ok(PDX.sw.includes('proposal') && PDX.sw.includes('co') && PDX.sw.length === new Set(PDX.sw).size && PDX.head === 1 && PDX.calls.length === 1, 'the portal-defaults "In portal" switch sits on each paper row once, and "📲 Put selected in portal" once in the header (feature-detected)', PDX);
  /* Open a paper from its row (ESTFLOW's own handler) */
  await A.ev(() => document.querySelector('#gc-js [data-step="r1"] [data-gcef-a="open"]').click());
  ok(await H.waitFor(A, () => { const v = window._gcEstFlow.state(); return /open proposal/.test(v.last); }, null, 15000), '👁 Open on the row opens the proposal (the existing viewer)', await A.ev(() => window._gcEstFlow.state()));
  await A.ev(() => { document.querySelectorAll('.gc-viewer,#gc-viewer,[data-gc-viewer]').forEach(e => e.remove()); try { window._gcViewer && window._gcViewer.close && window._gcViewer.close(); } catch (e) {} });
  /* Assign inline */
  await A.ev(() => { const s = document.querySelector('#gc-js [data-step="r2"] select[data-js-who]'); s.value = 'Office'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  ok(await H.waitFor(A, () => ((window._crm.projects.find(p => p.id === 'PJR') || {}).stepWho || {}).r2 === 'Office', null, 8000), '→ Assign: picking "Office" on the permit step is saved on the job (inline, no popup)');
  /* Not needed */
  await A.ev(() => document.querySelector('#gc-js [data-step="r3"] [data-js-na]').click());
  ok(await H.waitFor(A, () => { const s = ((window._crm.projects.find(p => p.id === 'PJR') || {}).steps || {}).r3; return s && s.na === true; }, null, 8000), '✕ Not needed on a suggested step is written on the job');
  /* the estimate is signed → the contract step ticks itself */
  await A.ev(() => { const L = window._crm.estimates || window._gcEstimatesState; const e = L.find(x => x.id === 'EJR'); e.status = 'Signed'; e.signedAt = new Date().toISOString(); });
  ok(await H.waitFor(A, () => { const c = document.querySelector('#gc-js [data-step="r1"]'), n = document.querySelector('#gc-js [data-js-next]'); return c && c.classList.contains('done') && /signed estimate/.test(c.innerText) && n && !/➡ Next/.test(n.textContent) && /^Suggested: /.test(n.textContent); }, null, 15000),
    'a signed estimate ticks "Contract signed" by itself; the Next line goes quiet ("Suggested: …")', await A.ev(() => ({ r1: (document.querySelector('#gc-js [data-step="r1"]') || {}).innerText, n: (document.querySelector('#gc-js [data-js-next]') || {}).textContent })));
  await H.waitFor(A, () => /Signed contract/.test((document.querySelector('#gc-js [data-jp2-jdh]') || {}).textContent || ''), null, 30000);
  const jd = await A.ev(() => { const c = document.querySelector('#gc-js [data-jp2-jdh]'); return c ? { h: c.textContent, err: window.__gcJdErr || '' } : null; });
  ok(jd && /Signed contract/.test(jd.h) && /optional tools?/.test(jd.h) && !/of \d+ done/.test(jd.h), '📑 the job-type papers line (in Steps & papers) counts only the signed contract (no "0 of 9 done")', jd);

  /* ONE list of papers: every paper of the job (📄 filled papers, 📑 job-type papers, ✍️ e-sign papers) on exactly one row; no title twice on the page */
  await H.waitFor(A, () => { const v = window._gcDocAuto && window._gcDocAuto.view(window._crm.projects.find(x => x.id === 'PJR')); return v && v.list.length + v.more.length > 0 && document.querySelector('#gc-js [data-pks~="gcb_roof_preinstall"]'); }, null, 30000);
  const U = await A.ev(() => {
    const p = window._crm.projects.find(x => x.id === 'PJR'), M = window._gcJobDocs.deskParts(p), V = window._gcDocAuto.view(p), K = window._gcEstFlow.packet(p.id);
    const keys = [...new Set([].concat(M.items.map(x => x.doc || x.k), V.list.concat(V.more).map(b => b.id), K ? K.docs.map(d => 'ef:' + d.id) : []))];
    const SAME = { 'ef:co': 'gcb_change_order', 'ef:warranty': 'gcb_warranty' };
    const rows = [...document.querySelectorAll('#gc-js [data-pks]')];
    const where = keys.map(k => [k, rows.filter(r => r.getAttribute('data-pks').split(' ').includes(k)).length]);
    const titles = [...document.querySelectorAll('#gc-js [data-ptitle]')].map(e => e.textContent.trim().toLowerCase());
    const dupT = titles.filter((x, i) => titles.indexOf(x) !== i);
    const names = [].concat(M.items.map(x => x.label), V.list.concat(V.more).map(b => b.name), K ? K.docs.map(d => d.name) : []).map(x => x.trim().toLowerCase());
    const main = (document.querySelector('main').textContent || '').toLowerCase(), js = (document.getElementById('gc-js').textContent || '').toLowerCase();
    const cnt = (h, n) => h.split(n).length - 1;
    const outside = [...new Set(names)].filter(n => cnt(main, n) - cnt(js, n) > 0);
    const twice = [...new Set(names)].filter(n => cnt(js, n) > 1);
    const dead = rows.filter(r => !r.querySelector('button')).map(r => r.getAttribute('data-pks'));
    return { n: keys.length, where: where.filter(w => w[1] !== 1), dupT, outside, twice, dead, same: Object.keys(SAME).map(k => rows.filter(r => r.getAttribute('data-pks').split(' ').includes(k) && r.getAttribute('data-pks').split(' ').includes(SAME[k])).length) };
  });
  ok(U.n >= 12 && !U.where.length, 'every paper of the job is on exactly one row (' + U.n + ' papers: filled, job-type, e-sign)', U);
  ok(!U.dupT.length && !U.twice.length && !U.outside.length, 'no paper title twice on the desk job page, and none outside 🧭 Steps & papers', U);
  ok(!U.dead.length && U.same.every(n => n === 1), 'each paper row has its buttons; the filled change order / warranty sit with their job-type paper (one row each)', U);
  /* the functions stay on the row: 📑 N/A (JOBDOCS), ✍️ Send to sign (DOCAUTO) */
  const F = await A.ev(() => { const r = document.querySelector('#gc-js [data-pks~="gcb_scope"]'), e = document.querySelector('#gc-js [data-pks~="gcb_roof_preinstall"]'), s2 = document.querySelector('#gc-js [data-pks~="gcb_site_policy"]');
    return { na: !!(r && r.querySelector('[data-jd="na"]')), send: !!(r && r.querySelector('[data-jd="send"], [data-jd="ep"]')), esign: !!(e && e.querySelector('.jp2-da')), one: !!(s2 && s2.querySelector('[data-da-one]')), go: document.querySelectorAll('#gc-js [data-da-go]').length, r3: !!(e && e.getAttribute('data-step') === 'r3') }; });
  ok(F.na && F.send && F.esign && F.one && F.go <= 1 && F.r3, '📑 📤 Send / N/A and ✍️ e-sign status / Send to sign are on the paper\'s own row (the pre-install paper on its step)', F);
  await A.ev(() => document.querySelector('#gc-js [data-pks~="gcb_scope"] [data-jd="na"]').click());
  ok(await H.waitFor(A, () => { const p = window._crm.projects.find(x => x.id === 'PJR'), J = window._gcJobDocs; return !!J.stateOfItem(p, J.findItem(p, 'gcb_scope')); }, null, 15000), '…📑 N/A on that row is saved on the job (JOBDOCS\' own action)');

  /* 📎 Requested from customer: inline */
  await A.ev(() => document.querySelector('#gc-jp2-portals .gca11-jobbar [data-a11="needs"]').click());
  ok(await H.waitFor(A, () => { const p = document.querySelector('#gc-jp2-portals .gcjp2-inl'); return p && /HOA approval letter/.test(p.innerText); }, null, 10000) && !(await A.ev(() => !!document.querySelector('.gca11-ov'))), '📎 Open: the list opens inline under the row (no overlay)');
  const nb = await A.ev(() => getComputedStyle(document.querySelector('#gc-jp2-portals .gca11-jobbar [data-a11="needs"]')).backgroundColor);
  ok(nb === 'rgb(124, 58, 237)', 'the Open button is the staff accent, not navy', nb);

  /* 🧰 groups */
  const G = await A.ev(() => { const bar = document.getElementById('gc-jp2-tools'), src = document.querySelector('#gc-job-widgets > .gc-a8-bar[data-jp2-src]');
    const labels = [...src.querySelectorAll('button')].map(b => b.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const reach = labels.filter(l => ![...document.querySelectorAll('#gc-jp2-tools [data-jp2-t], #gc-jp2-measure [data-jp2-t]')].some(x => x.getAttribute('data-jp2-t') === l));
    return { groups: [...bar.querySelectorAll('[data-jp2-g]')].map(b => b.textContent.trim()), top: [...bar.children].filter(x => x.tagName === 'BUTTON').length, n: labels.length, reach, srcHidden: getComputedStyle(src).display === 'none' }; });
  ok(G.groups.some(x => /Papers/.test(x)) && G.groups.some(x => /Media/.test(x)) && G.top < G.n && G.srcHidden, '🧰 fewer buttons: ' + G.groups.join(' · ') + ' (' + G.top + ' on the row for ' + G.n + ' actions)', G);
  ok(!G.reach.length, 'every original action is reachable inside a group (one tap)', G.reach);
  await A.ev(() => document.querySelector('#gc-jp2-tools [data-jp2-g="papers"]').click());
  const pg = await A.ev(() => { const p = document.querySelector('#gc-jp2-tools [data-jp2-panel="papers"]'); return { shown: p && !p.hidden, items: p ? [...p.querySelectorAll('button')].map(b => b.textContent.trim()) : [], ov: document.querySelectorAll('[role="dialog"]').length }; });
  ok(pg.shown && pg.items.some(x => /statement/i.test(x)) && pg.items.some(x => /Lien/i.test(x)) && pg.items.some(x => /Unsigned/i.test(x)), '📄 Papers ▾ opens inline: Customer statement · Liens & waivers · Unsigned COs …', pg);
  /* a group item does the original button's action */
  const hit = await A.ev(() => { const src = document.querySelector('#gc-job-widgets > .gc-a8-bar[data-jp2-src] [data-offjob="liens"]'); let n = 0; const orig = src.click; src.click = () => { n++; };  const b = [...document.querySelectorAll('#gc-jp2-tools [data-jp2-panel="papers"] button')].find(x => /Lien/.test(x.textContent)); b.click(); src.click = orig; return n; });
  ok(hit === 1, 'a tap on "Liens & waivers" in the group runs that original button', hit);

  /* ⚙ Customer automations inline */
  await A.ev(() => document.querySelector('#gc-job-widgets > .gcja-bar [data-ja-open]').click());
  const au = await H.waitFor(A, () => { const e = document.getElementById('gc-jp2-auto'); return e && e.querySelector('.gcja-opt') ? { t: e.innerText.slice(0, 400), defs: e.querySelectorAll('.gcjp2-def').length, ch: (e.querySelector('[data-jp2-channel]') || {}).textContent, save: !!e.querySelector('[data-jp2-asave]'), sheet: !!document.getElementById('gcja-job') } : null; }, null, 8000);
  ok(au && au.defs > 5 && /Text/.test(au.ch) && au.save && !au.sheet, '⚙ Customer automations: Change opens inline (default: on/off on each, channel = the customer preference, Save) — no sheet', au);
  await A.ev(() => document.querySelector('#gc-jp2-auto [data-jp2-ax]').click());
  ok(!(await A.ev(() => !!document.getElementById('gc-jp2-auto'))), '…Close takes it away');

  /* 🏗 GC portal row: never on the job page (GC or not) */
  ok(!(await A.ev(() => !!document.querySelector('main .gcgp-bar'))), 'no "🏗 GC portal" row on a non-GC job');
  await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'PJR'); p.gcJob = true; });
  await sleep(3500);
  ok(!(await A.ev(() => !!document.querySelector('main .gcgp-bar'))) && (await A.ev(() => !!(window._gcGCP && window._gcGCP.isGc(window._crm.projects.find(x => x.id === 'PJR'))))), '…nor on a GC job (the GC data and code stay)');
  await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'PJR'); delete p.gcJob; });

  /* no browser-default buttons, no navy */
  const look = await A.ev(() => { const bs = [...document.querySelectorAll('main button')].filter(b => b.offsetParent);
    const def = bs.filter(b => { const cs = getComputedStyle(b); return cs.borderStyle === 'outset' || (cs.backgroundColor === 'rgb(239, 239, 239)' || cs.backgroundColor === 'rgb(240, 240, 240)'); }).map(b => b.textContent.trim().slice(0, 30));
    const navy = [...document.querySelectorAll('#gc-job-widgets *')].filter(e => e.offsetParent && /rgb\((36, 25, 104|15, 36, 64|10, 22, 40|30, 58, 95|26, 58, 95|15, 29, 47|27, 22, 64)\)/.test(getComputedStyle(e).backgroundColor)).map(e => (e.className || e.tagName) + ':' + (e.textContent || '').trim().slice(0, 24) + ':' + getComputedStyle(e).backgroundColor).slice(0, 8);
    return { def, navy, ja: getComputedStyle(document.querySelector('#gc-job-widgets .gcja-bar button')).borderRadius }; });
  ok(look.def.length === 0, 'no unstyled (browser-default) button on the job page', look.def);
  ok(look.navy.length === 0, 'no navy background in the job tools', look.navy);

  if (SHOT) {
    await A.ev(() => { document.querySelectorAll('#gc-jp2-tools [data-jp2-g][aria-expanded="true"]').forEach(b => b.click()); document.querySelectorAll('[data-jp2-panel]').forEach(p => p.hidden = true); document.querySelectorAll('#gc-jp2-portals .gcjp2-inl').forEach(p => p.remove()); });
    const cdp = await A.page().context().newCDPSession(A.page());
    await A.page().setViewportSize({ width: 1440, height: 5200 }); await sleep(1200);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 5200, deviceScaleFactor: 2, mobile: false }); await sleep(2000);
    await A.ev(() => { document.querySelectorAll('main, main *').forEach(e => { if (e.scrollTop) e.scrollTop = 0; }); });
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(SHOT, Buffer.from(shot.data, 'base64')); console.log('  (screenshot ' + SHOT + ')');
  }
  /* ✏️ Edit Project: a small plain field for an outside GC portal (link / login), saved on the job */
  await A.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /✏️ Edit Project/.test(x.textContent)); if (b) b.click(); });
  const gin = await H.waitFor(A, () => !!document.querySelector('input[data-jp2-gcout]'), null, 10000);
  if (gin) {
    await A.ev(() => document.querySelectorAll('.gcf-row[aria-expanded="false"]').forEach(b => b.click())); await sleep(300);
    await A.page().fill('input[data-jp2-gcout]', 'https://gc-site.example.com · user demo.pm');
    await A.ev(() => { let n = document.querySelector('input[data-jp2-gcout]'), b = null; while (n && !b) { n = n.parentElement; b = n && [...n.querySelectorAll('button')].find(x => /^\s*(💾\s*)?Save( Changes)?\s*$/.test(x.textContent)); } if (b) b.click(); });
  }
  ok(gin && await H.waitFor(A, () => (window._crm.projects.find(x => x.id === 'PJR') || {}).gcPortalOutside === 'https://gc-site.example.com · user demo.pm', null, 10000), '✏️ Edit Project has a plain "Outside GC portal — link / login" field, saved on the job', gin);
  ok(A.dialogs.length === 0, 'no dialogs', A.dialogs);
  ok(A.errs.filter(e => !/ResizeObserver/.test(e)).length === 0, 'no page errors', A.errs);
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
