/* test_ONEPLAN.mjs <build-dir> — patch ONEPLAN in the browser: the owner adds the whole ZIP ONCE on the job's Documents, then looks everywhere.
   The real CRM page, the real bid-hub.js / subportal.js behind it, made-up people and files. A desktop, then a phone.
   1. Documents → Plans/Drawings → 📎 Upload, one ZIP → the files are listed with their folders kept, and they are on the bid job
   2. the lead's 📐 Plans & files shows them; so does Plans & Bidding; a PDF dropped on the lead is on the job and the bid job
   3. a file added on the bid job shows on the project, opens, can be hidden there and put back; the same ZIP again adds nothing
   4. the unsure file has one tap "Put on the bid portal"; no page errors; nothing asks the server by itself */
import { pathToFileURL } from 'url'; import path from 'path'; import crypto from 'crypto';
const BUILD = path.resolve(process.argv[2] || '.'), H = await import(pathToFileURL(process.env.GC_HARNESS || BUILD + '/tools/tests/lib/wN/harness_demo.mjs').href), W = await import('./qaa_world.mjs');
const { DB, ACC, STORE, putRow, rowData } = W; let n = 0, bad = 0; const PH = process.env.PHONE === '1';
const ok = (c, m, i) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
/* one cloud for the page and the functions */
W.install(); const F = W.fns(BUILD); W.H.cloud.values = () => H.cloud.values(); W.H.cloud.get = k => H.cloud.get(k);
{ const g = STORE.get.bind(STORE), s0 = STORE.set.bind(STORE); STORE.get = k => g(k) || (H.storage.get(k) || {}).body; STORE.set = (k, v) => { if (/^crm-files\//.test(k)) H.storage.set(k, { body: v, type: /pdf$/.test(k) ? 'application/pdf' : '', at: Date.now() }); return s0(k, v); }; }
const ADM = 'owner@grayco-cs.com'; H.ACCOUNTS[ADM] = W.H.ACCOUNTS[ADM] = { id: 'u-owner', name: 'Owner Demo', role: 'admin' }; ACC[ADM] = { pw: 'x', id: 'u-owner' };
const DAY = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10), pdf = x => W.PDF(x, 900), shaOf = b => crypto.createHash('sha256').update(b).digest('hex');
H.resetCloud(); H.cset('users', [{ id: 'U1', name: 'Owner Demo', email: ADM, role: 'Admin', active: true, payType: 'owner' }]);
H.cset('projects', [{ id: 'P1', name: 'Pinecrest Clinic', client: 'Marvin Quillfeather', address: '10 Demo St', status: 'Active', leadId: 'L1', type: 'Commercial' }]); H.cset('projectDocs', []);
H.cset('leads', [{ id: 'L1', name: 'Pinecrest Clinic', gc: 'Demo GC', pid: 'P1', stage: 'New Lead', type: PH ? 'Residential' : 'Commercial', leadType: PH ? 'Residential' : 'Commercial' /* the phone app keeps low-priority commercial bids off its Leads */, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }]);
DB.gc_staff.push({ email: ADM, name: 'Owner Demo', role: 'admin', active: true }); putRow('users', 'st_o', { id: 'st_o', email: ADM, role: 'admin', approved: true, authUserId: 'u-owner' }, { email: ADM });
const J = 'j_pine'; putRow('jobs', J, { id: J, title: 'Pinecrest Clinic', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(9), postedAt: new Date(Date.now() - 864e5).toISOString(), crmProjectId: 'P1', crmLeadId: 'L1', plans: [] }, { job_id: J });
const items = () => (rowData('plans/' + J) || { items: [] }).items, names = () => items().map(x => x.name).sort();
const zip = W.zipOf([{ name: 'Set/Drawings/A-101 Floor Plan.pdf', data: pdf('A-101') }, { name: 'Set/Drawings/E-101 Power Plan.pdf', data: pdf('E-101') }, { name: 'Set/Specs/Project Manual.pdf', data: pdf('pm') }, { name: 'Set/Contract with owner.pdf', data: pdf('ct') }]);
if (PH) { const h = shaOf(zip); STORE.set('crm-files/' + h + '.zip', zip); H.cset('projectDocs', [{ id: 'DZ', pid: 'P1', cat: 'Plans/Drawings', name: 'Pinecrest set.zip', size: zip.length, type: 'application/zip', data: 'sb:crm-files/' + h + '.zip', ref: 'sb:crm-files/' + h + '.zip', uploaded: DAY(0), by: 'Owner Demo' }]); }
const c = await H.computer('oneplan', { build: BUILD, phone: PH, mobile: PH }); await W.wireCrm(c, BUILD, F);
const until = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await H.sleep(250); } return null; };
const shot = async x => { if (process.env.GC_SHOTS) await c.page().screenshot({ path: process.env.GC_SHOTS + '/A_' + (PH ? 'phone_' : 'desk_') + x + '.png' }).catch(() => {}); };
const box = (sel, h) => c.ev(([s, hid]) => { const b = document.querySelector(s); return b ? { t: b.textContent, rows: [...b.querySelectorAll('[data-op-row]')].map(x => x.getAttribute('data-op-row')) } : null; }, [sel, h]);
const pd = () => c.ev(() => (window._gcProjectDocs || []).map(d => ({ name: d.name, folder: d.folder, fromZip: d.fromZip })));   /* the page's own documents list */
const FOLD = '[data-os-folder="Plans/Drawings"] [data-op-box]';
try {
  if (PH) await c.page().setViewportSize({ width: 390, height: 844 });
  await H.signIn(c, ADM, 9000); await H.waitFor(c, () => window._gcOnePlan && (window._crm && window._crm.projects || []).length ? 1 : 0, null, 60000); await H.sleep(1500);
  const go = async (tab, more) => { await c.ev(() => window._navToJob('P1')); await until(() => c.ev(() => { const o = window._gcOpenProject; return !!(o && o.id === 'P1' && document.querySelector('main [data-jmk=more]')); })); await H.sleep(2200); await click(tab, more); };
  const click = async (rx, last) => { await c.ev(([x, last]) => { const R = new RegExp(x), v = e => e.getClientRects().length && !e.closest('nav,aside') && !e.hasAttribute('data-jmk'), b = [...document.querySelectorAll((document.querySelector('#_gcJobDash') ? '#_gcJobDash button,#_gcJobDash button *' : 'main button,main [role=tab],[role=menu] *,main div,main span'))].filter(e => v(e) && !e.querySelector('button,div') && R.test(e.textContent.trim())); const el = last ? b[b.length - 1] : b[0]; if (el) el.click(); }, [rx, last]); await H.sleep(900); };
  const FBOX = 'main [data-op-box][data-op-p="P1"]';
  const tap = (s, a, nm) => c.ev(([s, a, nm]) => { const r = [...document.querySelectorAll(s + ' .ro')].find(x => x.innerText.includes(nm)), b = r && r.querySelector('[data-op="' + a + '"]'); if (b) b.click(); return !!b; }, [s, a, nm]);
  let v;
  if (PH) {   /* the ZIP was added on the project from a computer; the phone opens the job → Documents */
    await go('^Documents$'); v = await until(async () => { const x = await box('[data-op-box][data-op-p="P1"]'); return x && x.rows.length === 4 && x; }); ok(v && /Set \/ Drawings/.test(v.t) && names().length === 3, 'the phone: the job\'s Documents lists the PDFs out of the ZIP, and they are on the bid job', [v, names()]); await c.ev(() => { const e = document.querySelector('[data-op-box]'); if (e) e.scrollIntoView(); }); await H.sleep(400); await shot('documents');
  } else {
  await go('^Files & Docs'); await until(() => c.ev(s => !!document.querySelector(s), FBOX));
  const up = async () => { await c.page().locator('main label:has-text("Upload Files") input[type=file]').setInputFiles({ name: 'Pinecrest set.zip', mimeType: 'application/zip', buffer: zip }); await until(() => c.ev(() => { const b = [...document.querySelectorAll('#gc-sheet button')].find(x => /^Upload$/.test(x.textContent.trim())); if (b) b.click(); return !!b; }), 10000); };
  await up(); await until(() => items().length >= 3, 30000);
  ok(JSON.stringify(names()) === JSON.stringify(['A-101 Floor Plan.pdf', 'E-101 Power Plan.pdf', 'Project Manual.pdf']), 'one ZIP uploaded on the project: its plans and specs are on the bid job, the contract is not', names());
  ok(items().some(x => x.name === 'E-101 Power Plan.pdf' && /Drawings/.test(x.category)), '… in their folders', items().map(x => x.category));
  v = await until(async () => { const x = await box(FBOX); return x && x.rows.length === 4 && x; }); ok(v && /Set \/ Drawings/.test(v.t) && /On the bid portal/.test(v.t), 'Files & Docs shows the PDFs that were in it, by folder', v || await box(FBOX));
  ok(!(await c.ev(s => { const r = [...document.querySelectorAll(s + ' .ro')].find(x => /Contract/.test(x.innerText)); return !!(r && r.querySelector('[data-op=put]')); }, FBOX)), 'the contract stays staff only and is not offered for the bid portal'); await shot('files');
  const n1 = (await pd()).length; await up(); await H.sleep(5000); ok((await pd()).length === n1 && items().length === 3, 'the same ZIP again: nothing doubles', [(await pd()).length, n1, items().length]);
  /* the folders (··· More → Docs) */
  const docs = async () => { await go('More$'); await shot('more'); await click('^(📄 ?)?Docs'); await until(() => c.ev(() => !!document.querySelector('[data-gcdc-folder="Plans/Drawings"]'))); await c.ev(() => { if (!document.querySelector('[data-os-folder="Plans/Drawings"]')) document.querySelector('[data-gcdc-folder="Plans/Drawings"]').click(); }); return until(() => c.ev(s => !!document.querySelector(s), FOLD)); };
  ok(await docs(), 'More → Docs → Plans/Drawings opens'); v = await until(async () => { const x = await box(FOLD); return x && x.rows.includes('A-101 Floor Plan.pdf') && x; }); ok(v, '… with the same files', v);
  const zip2 = W.zipOf([{ name: 'New/Civil/C-101 Site Plan.pdf', data: pdf('C-101') }, { name: 'New/A-101 Floor Plan.pdf', data: pdf('A-101') }]);
  const up2 = async () => { const [fc] = await Promise.all([c.page().waitForEvent('filechooser', { timeout: 15000 }), c.ev(() => document.querySelector('[data-gcdc-up="Plans/Drawings"]').click())]); await fc.setFiles({ name: 'New sheets.zip', mimeType: 'application/zip', buffer: zip2 }); };
  await up2(); await until(() => items().length >= 4, 30000); ok(items().length === 4 && items().some(x => x.name === 'C-101 Site Plan.pdf' && /Civil/.test(x.category)), 'a second ZIP in that folder: only the sheet that is new goes on the bid job', names());
  let d = (await pd()).filter(x => x.fromZip === 'New sheets.zip'); ok(d.length === 2 && d.some(x => x.folder === 'New / Civil'), 'its folders are kept on the project', d.map(x => x.folder));
  const n2 = (await pd()).length; await up2(); await H.sleep(5000); ok((await pd()).length === n2 && items().length === 4, 'and again: nothing doubles', (await pd()).map(x => x.name));
  /* the bid job gets a file of its own */
  const ref = 'staff/plans/' + J + '/x-S201.pdf', b0 = pdf('S-201'); STORE.set('subportal-files/' + ref, b0); putRow('plans', J, { items: items().concat([{ name: 'S-201 Framing.pdf', size: b0.length, type: 'application/pdf', fileRef: ref, category: 'Set / Structural', sha: shaOf(b0) }]) }, { job_id: J });
  await c.ev(() => window._gcOnePlan.fresh({ project: 'P1' })); v = await until(async () => { const x = await box(FOLD); return x && x.rows.includes('S-201 Framing.pdf') && x; });
  ok(v && /Structural/.test(v.t) && /On the bid portal/.test(v.t), 'a plan added on the bid job shows on the project, in its folder', v); await shot('documents2');
  const asked = await c.ev(() => window._gcOnePlan.state().asked); await H.sleep(7000); ok(await c.ev(() => window._gcOnePlan.state().asked) === asked, 'left open, it does not keep asking the server');
  await tap(FOLD, 'hide', 'S-201'); v = await until(async () => { const x = await box(FOLD); return x && !x.rows.includes('S-201 Framing.pdf') && x; }); ok(v && items().length === 5, '"Hide here": gone from this project only', v);
  await c.ev(s => { const b = document.querySelector(s + ' [data-op="hidden"]'); if (b) b.click(); }, FOLD); await H.sleep(500); await tap(FOLD, 'show', 'S-201'); v = await until(async () => { const x = await box(FOLD); return x && x.rows.includes('S-201 Framing.pdf') && x; }); ok(v, '"Put back" brings it back');
  /* patch PLANMARK: ✏️ Mark up (GrayCo's own marks) from the project's plans */
  ok(await until(() => c.ev(s => { const b = document.querySelector(s + ' [data-gc-planmark][data-name^="E-101"]'); if (b) b.click(); return !!b; }, FOLD)), 'a plan on the bid portal has Mark up', await c.ev(s => [typeof window._gcPlanMark, document.querySelectorAll(s).length, [...document.querySelectorAll(s + ' [data-gc-planmark]')].map(b => b.dataset.name), [...document.querySelectorAll(s + ' .ro')].map(b => b.innerText)], FOLD));
  const dv = await until(() => c.ev(() => { const q = document.querySelector('.gcpm [data-pm-viewport] canvas'); if (!q || q.width < 100) return null; const r = q.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return document.querySelector('.gcpm').contains(e) && [r.x, r.y, r.width, r.height]; }), 40000);
  ok(dv && await c.ev(() => document.querySelector('[data-pm-tool="pen"]').className.includes('on')), 'Mark up on a plan opens it over the CRM with the pen in the hand', await c.ev(() => (document.querySelector('.gcpm') || document.body).innerText.slice(0, 200)));
  if (dv) { const m = c.page().mouse; await m.move(dv[0] + dv[2] * .3, dv[1] + dv[3] * .4); await m.down(); await m.move(dv[0] + dv[2] * .5, dv[1] + dv[3] * .5, { steps: 6 }); await m.up(); await H.sleep(300); await shot('markup'); }
  const gcTk = () => W.rowsOf('takeoffs').filter(x => x.user_id === 'gc'); ok(await until(() => gcTk().length === 1 && gcTk()[0].data.items.length === 1, 15000), 'the line is saved as GrayCo\'s own, on the bid job\'s plan', W.rowsOf('takeoffs'));
  ok(!(await c.ev(() => [...document.querySelectorAll('.gcpm .on')].some(b => /rgb\(15, 23, 42\)/.test(getComputedStyle(b).backgroundColor)))), 'no navy in the staff viewer'); await c.ev(() => document.querySelector('.gcpm [data-pm-close]').click()); await H.sleep(400);
  /* Plans & Bidding */
  await go('More$'); await click('Plans & Bidding'); v = await until(async () => { const x = await box('#gc-ldi-pb [data-op-box]'); return x && x.rows.includes('S-201 Framing.pdf') && x; }); ok(v, 'Plans & Bidding shows the same set', v); await shot('bidding');
  }
  /* the lead */
  if (PH) { await c.page().reload(); await H.waitFor(c, () => window._gcOnePlan && (window._crm && window._crm.leads || []).length ? 1 : 0, null, 60000); await H.sleep(4000); }
  await c.ev(() => window._setView('leads')); await H.sleep(1200);
  await until(() => c.ev(() => { if (!document.querySelector('#gcl-drawer')) window._gcLeadsHub.open('L1'); const d = document.querySelector('#gcl-drawer'); return !!(d && /Pinecrest/.test(d.innerText)); }), 30000);
  v = await until(async () => { const x = await box('#gcl-drawer [data-op-box]'); return x && x.rows.length >= 4 && x; }); ok(v && /A-101 Floor Plan/.test(v.t), 'the lead\'s Plans & files shows them all', v || [await c.ev(() => [(document.querySelector('#gcl-drawer') || {}).innerText, (window._crm.leads || []).map(l => [l.id, l.pid, l.stage])])]);
  const seen = () => c.ev(() => { const v = e => !!e.getClientRects().length && e.checkVisibility({ contentVisibilityAuto: true }) && !e.closest('details:not([open])'), l = [...document.querySelectorAll('#gcl-drawer [data-op-box]')]; const d = l.map(e => e.closest('details:not([open])')).filter(x => x && x.checkVisibility())[0]; if (d && !l.some(v)) d.querySelector('summary').click(); return l.some(v); });
  const unfold = async () => {
  for (const k of await c.ev(() => [...document.querySelectorAll('#gcl-drawer [data-lpn][aria-expanded="false"]')].filter(b => b.getClientRects().length).map(b => b.dataset.lpn))) { if (await seen()) break; const tap = () => c.ev(k => { const b = document.querySelector('#gcl-drawer [data-lpn="' + k + '"]'); if (b) b.click(); }, k); await tap(); await H.sleep(500); if (!(await seen())) { await tap(); await H.sleep(300); } } };
  await unfold();
  ok(await seen(), 'the lead\'s own sections open onto them'); await c.ev(() => { const e = [...document.querySelectorAll('#gcl-drawer [data-op-box]')].filter(x => x.checkVisibility() && !x.closest('details:not([open])'))[0]; if (e) e.scrollIntoView({ block: 'center' }); }); await H.sleep(400); await shot('lead');
  await c.ev(b64 => { const u = Uint8Array.from(atob(b64), x => x.charCodeAt(0)); return window._gcLeadInbox.dropOnLead('L1', [new File([u[0] ? u : u], 'P-101 Plumbing Plan.pdf', { type: 'application/pdf' }), new File([u.slice(0, u.length - 1)], 'scan0001.pdf', { type: 'application/pdf' })]); }, pdf('P-101').toString('base64'));
  ok(await until(() => names().includes('P-101 Plumbing Plan.pdf'), 25000), 'a PDF dropped on the lead is on the bid job', names());
  ok(await until(async () => (await pd()).some(x => x.name === 'P-101 Plumbing Plan.pdf')) && !names().includes('scan0001.pdf'), '… and on the project; "scan0001.pdf" waits for a person');
  v = await until(async () => { const x = await box('#gcl-drawer [data-op-box]'); return x && /scan0001/.test(x.t) && x; }); await unfold(); await tap('#gcl-drawer [data-op-box]', 'put', 'scan0001'); ok(await until(() => names().includes('scan0001.pdf')), 'one tap "Put on the bid portal" puts it there', v);
  /* phone-size targets */
  if (PH) { const small = await c.ev(() => [...document.querySelectorAll('#gcl-drawer [data-op-box] button')].filter(b => b.getClientRects().length && b.getBoundingClientRect().height < 32).length); ok(!small, 'the buttons are big enough on a phone', small); }
  ok(!(c.errs || []).filter(e => !/ResizeObserver/.test(e)).length, 'no page errors', c.errs);
} catch (e) { ok(false, 'ran to the end', String(e && e.stack).slice(0, 500)); await shot('error'); }
if (bad) { console.log(await c.ev(async () => JSON.stringify([((window._crm.projects[0] || {}).files || []).map(f => [f.name, String(f.data || '').slice(0, 60), f.ref]), await window._gcOnePlan.sha(new Blob(['x']))])).catch(e => String(e))); console.log(await c.ev(() => JSON.stringify(Object.values(window._gcOnePlan.state().mem).map(m => [m.err, m.live, m.files.length]))).catch(() => ''), W.CALLS.slice(-12)); }
console.log((n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
