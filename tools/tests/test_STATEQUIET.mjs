// test_STATEQUIET.mjs <repo> — patch STATEQUIET (owner 12/22, a picture from his iPhone): "trying to upload a receipt says I have to pick state
// we're bidding in … and it's stuck on that page … if it doesn't have it who cares, don't specify state". Exactly that: an admin on an iPhone,
// 📄 Upload documents open while the CRM makes a paper for a job with no state on its address → no yellow box, the bottom menu can be
// tapped, the receipt goes through, also when the reader never answers. The builder: no state → nothing asked; an address → its state;
// the saved estimate's (plan's) address is used. Made-up data.
import { pathToFileURL } from 'url'; import fs from 'fs'; import path from 'path';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href), build = path.resolve(process.argv[2] || '.');
const SHOTS = process.env.GC_SHOTS || '/tmp/shots'; fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const OWN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), t1 = new Date(Date.now() - 864e5).toISOString();
try {
  H.resetCloud(); H.cset('users', [{ id: 'u1', name: H.ACCOUNTS[OWN].name, email: OWN, role: 'Admin', payType: 'owner', active: true }]);
  H.cset('projects', [{ id: 'P1', name: 'Sample Roof', client: 'Test Client', address: '101 Demo St, Memphis, TN 38103', autoPO: 'O046', status: 'Active', updatedAt: t1 }, { id: 'P2', name: 'Sample Unknown', client: 'Test Client', address: '12 Main', autoPO: 'O047', status: 'Estimate', updatedAt: t1 }]);
  H.cset('estimates', [{ id: 'E2', pid: 'P2', name: 'Sample no state', status: 'Draft', date: '2026-12-20', address: '12 Main', lines: [{ id: 'L1', desc: 'Work', qty: 1, cost: 100, mult: 1.4, type: 'labor', cat: 'Roofing' }], savedAt: t1, updatedAt: t1 },
    { id: 'E3', name: 'Sample from plan', status: 'Draft', date: '2026-12-20', address: '5 Demo Rd, Southaven, MS 38671', lines: [{ id: 'L2', desc: 'Work', qty: 1, cost: 100, mult: 1.4, type: 'labor', cat: 'Roofing' }], savedAt: t1, updatedAt: t1 }]);
  for (const k of ['projectDocs', 'leads', 'subs', 'expenses', 'schedule']) H.cset(k, []);
  H.onFn('doc-post', async ({ body }) => { if (body && body.action === 'read') await new Promise(r => setTimeout(r, 90000)); return { ok: true, items: [] }; });
  const A = await H.computer('OWN', { build, mobile: true, init: () => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }); } catch (e) {} } });
  await H.signIn(A, OWN, 9000); await H.waitFor(A, () => !!(window._gcStateLic && window._gcUpDocs && window._crm && (window._crm.projects || []).length), null, 60000); const pg = A.page();
  await A.ev(() => { window._gcStoreFile = async f => ({ ref: 'sb:crm-files/' + 'a'.repeat(64) + '.jpg', type: 'image/jpeg', size: f.size }); window._gcFilesUploadNow = () => new Promise(() => {}); window._gcUpDocs.open(); });
  await A.ev(() => { window._gcStateLic.pdfLine({ id: 'P2', address: '12 Main' }); window._gcStateLic.rewrite('<p>x</p>', { id: 'P2', address: '12 Main' }); window._gcStateLic.pdfLine({ id: 'P9', address: '1 Demo, Mobile, AL 36602' }); });
  await H.sleep(500);
  const warn = () => A.ev(() => { const b = document.getElementById('gc-statelic-warn'); return b && b.style.display !== 'none' ? b.innerText : ''; });
  const w1 = await warn(); ok(!w1, 'Upload documents: no yellow "state" box', w1); await pg.screenshot({ path: path.join(SHOTS, 'statequiet_upload.png') });
  await pg.setInputFiles('#gc-ud-sheet [data-ud-file]', { name: 'receipt.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('made up receipt') });
  const r = await H.waitFor(A, () => { const b = document.querySelector('#gc-ud-sheet [data-ud-send]'); return b && !b.disabled ? b.textContent : ''; }, null, 50000);
  ok(/Send 1 file/.test(r || ''), 'the receipt can be sent although the reader never answered', r);
  if (r) await A.ev(() => document.querySelector('#gc-ud-sheet [data-ud-send]').click());
  const d = await H.waitFor(A, () => { const x = document.querySelector('#gc-ud-sheet [data-ud-done]'); return x ? x.textContent : ''; }, null, 9000); ok(!!d, 'it is sent', d);
  await A.ev(() => { const s = document.getElementById('gc-ud-sheet'); if (s) s.remove(); });
  const B = await H.computer('DESK', { build, viewport: { width: 1366, height: 900 } }); await H.signIn(B, OWN, 9000); await H.waitFor(B, () => !!(window._gcEST3 && window._gcEST3.list().length > 1), null, 60000);
  const op = async id => { await B.ev(i => { window._setView('estbuilder'); window._gcEST3.open(i); }, id); await H.waitFor(B, n => document.getElementById('ej-name') && document.getElementById('ej-name').value === n, id === 'E2' ? 'Sample no state' : 'Sample from plan', 20000); await H.sleep(1500); return B.ev(() => ({ st: settings.jobState, disp: document.getElementById('ej-state-display').innerText.trim(), box: (b => b && b.style.display !== 'none' ? b.innerText : '')(document.getElementById('gc-statelic-warn')) })); };
  const u = await op('E2'); ok(!u.st && !u.disp && !u.box, 'the builder: no state on the address → nothing is said or asked', u);
  const m = await op('E3'); ok(m.st === 'MS' && /contractor tax/.test(m.disp), 'the state comes from the address by itself', m);
} catch (e) { fail++; console.log('  FAIL crash ' + (e && e.stack || e).toString().slice(0, 500)); }
console.log('STATEQUIET: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
