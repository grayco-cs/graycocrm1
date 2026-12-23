// test_ASKTEXT.mjs <build-dir> — a typed answer (a note, a reason, a credit limit) is asked on the page, not in a browser pop-up; Cancel changes nothing (Cancel on
// "Add a note" used to APPROVE the sub's bill). PM Commissions says "not set", never "undefined%". Found by the press-every-button run 12/23. Made-up data.
import path from 'path'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const R = []; const ok = (c, n, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), ago = h => new Date(Date.now() - h * 3600e3).toISOString(), D = ago(24).slice(0, 10), S1 = ['S1', 'S2'];
H.resetCloud(); H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: 'demopm@example.com', role: 'Project Manager', active: true }]);
['customers', 'leads', 'expenses'].forEach(k => H.cset(k, []));
H.cset('vendors', [{ id: 'V1', name: 'Demo Lumber Supply', type: 'supplier', category: 'Lumber', updatedAt: ago(30) }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', autoPO: 'T2001', status: 'active', type: 'Residential', pm: 'Demo PM', createdAt: ago(300), updatedAt: ago(5) }]);
H.cset('invs', S1.map((id, i) => ({ id, pid: 'P1', type: 'sub', sub: 'Demo Tile Co', desc: 'Tile ' + id, amt: 100 + i, date: D, status: 'pending', updatedAt: ago(20) })));
H.cset('gc_sub_approvals', S1.map((id, i) => ({ id: 'invId:' + id, invId: id, amt: 100 + i, pid: 'P1', projName: 'Demo Kitchen', sub: 'Demo Tile Co', desc: 'Tile ' + id, pmName: 'Demo PM', status: 'pending_pm', matched: true, createdAt: Date.now() - 3600e3, updatedAt: ago(2) })));
const c = await H.computer('Adm', { build: BUILD, viewport: { width: 1440, height: 900 }, init: [() => { window.__dlg = []; window.prompt = m => { window.__dlg.push('prompt: ' + m); return null; }; window.confirm = m => { window.__dlg.push('confirm: ' + m); return false; }; window.alert = () => {}; }] });
const st = id => c.ev(id => { const a = JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').find(a => a.invId === id) || {}; return a.status + '|' + (a.denyNote || a.approveNote || ''); }, id);
const sheet = () => c.ev(() => { const e = document.getElementById('gc-sheet'); if (!e) return null; const b = e.querySelector('input,textarea'), r = b && b.getBoundingClientRect(), o = b && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { t: e.innerText.replace(/\s+/g, ' '), top: !!(o && e.contains(o)) }; });
const answer = (v, w) => c.ev(([v, w]) => { const i = document.querySelector('#gc-sheet [data-gc-sheet-input]'); if (i && v != null) i.value = v; const b = [...document.querySelectorAll('#gc-sheet button')].find(b => b.textContent.trim() === w); if (b) b.click(); return !!b; }, [v, w]);
const hit = (id, cls) => c.ev(([id, cls]) => { const r = document.querySelector('[data-sub="' + id + '"]'), b = r && r.querySelector(cls); if (b) b.click(); return !!b; }, [id, cls]);
const tab = async n => { await c.ev(n => { const b = [...document.querySelectorAll('div,button,a,span')].filter(e => e.offsetParent && e.children.length < 4 && e.getBoundingClientRect().left < 200 && new RegExp('^\\W*' + n + '\\W*\\d*$').test(e.textContent.trim())).pop(); if (b) b.click(); }, n); await H.sleep(2500); };
try {
  await H.signIn(c, ADMIN, 60000); await H.waitFor(c, () => !!(window._gcSheet && window._gcOpenPmApprovals && window._crm && (window._crm.projects || []).length && JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').length === 2), null, 60000); await H.sleep(5000);
  await c.ev(() => window._gcOpenPmApprovals()); await H.sleep(1500);
  ok(await hit('S1', '._pcSubY'), 'the sub’s bill waits for a yes'); await H.sleep(700); let q = await sheet(); ok(q && q.top && /Add a note/.test(q.t), 'the note is asked on the page, on top', q);
  await answer(null, 'Cancel'); await H.sleep(1500); ok(/^pending_pm/.test(await st('S1')), 'Cancel does NOT approve it', await st('S1'));
  await hit('S1', '._pcSubY'); await H.sleep(700); await answer('', 'Approve'); await H.sleep(2500); ok(!/^pending_pm/.test(await st('S1')) || await c.ev(() => /Sub pay check/.test(document.body.innerText)), 'Approve with no note goes on (this sub has no COI / W-9: the pay check stops it, as it should)', await st('S1')); await c.ev(() => { const b = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === 'Close').pop(); if (b) b.click(); }); ok(!(await sheet()), 'asked once');
  await hit('S2', '._pcSubN'); await H.sleep(700); q = await sheet(); ok(q && /denying/.test(q.t), 'Deny asks why, on the page', q); await answer('Wrong amount', 'Deny'); await H.sleep(2500); ok(/Wrong amount/.test(await st('S2')), 'the reason is kept', await st('S2'));
  await c.page().screenshot({ path: (process.env.GC_SHOTS || '.') + '/asktext.png' }).catch(() => {});
  await c.page().reload({ waitUntil: 'domcontentloaded' }); await H.waitFor(c, () => !!(window._gcSheet && window._crm && (window._crm.projects || []).length), null, 60000); await H.sleep(5000);
  await tab('Vendors'); await c.ev(() => { const b = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '+ Add').pop(); if (b) b.click(); }); await H.sleep(700);
  q = await sheet(); ok(q && /Credit limit for Demo Lumber Supply/.test(q.t), 'a vendor’s credit limit is asked on the page', q); await answer('5000', 'Save'); for (let i = 0; i < 40 && !(H.cget('vendors') || []).some(v => String(v.creditLimit) === '5000'); i++) await H.sleep(500);
  ok((H.cget('vendors') || []).some(v => v.id === 'V1' && String(v.creditLimit) === '5000'), '… and saved for everyone', H.cget('vendors'));
  await c.ev(() => { const b = [...document.querySelectorAll('aside *')].filter(e => e.offsetParent && e.children.length < 4 && /^⚙\s*Admin$/.test(e.textContent.replace(/\s+/g, ' ').trim()))[0]; if (b) b.click(); }); await H.sleep(5000); await c.ev(() => { const b = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /PM Commissions/.test(b.textContent)).pop(); if (b) b.click(); }); await H.sleep(2000);
  const tx = await c.ev(() => document.body.innerText); ok(/Comm %/i.test(tx) && /not set/.test(tx) && !/undefined%/.test(tx), 'PM Commissions: no rate yet = "not set"', (tx.match(/.{0,20}undefined.{0,20}/) || [])[0] || tx.slice(800, 2200));
  const dl = await c.ev(() => window.__dlg); ok(!dl.length, 'no browser pop-up at all', dl); ok(!c.errs.length, 'no page errors', c.errs);
} catch (e) { ok(false, 'threw ' + (e && e.stack || e)); }
await c.close().catch(() => {}); const f = R.filter(x => !x).length; console.log(`ASKTEXT ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
