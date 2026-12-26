// test_DOCDEL.mjs <build-dir> — a document a PM deletes stays off the job, also when another part of the page (a paper being filed, a sync, a picture being
// saved) read the document list just before the delete and writes it back just after. Made-up data only; the real CRM page.
import { pathToFileURL } from 'url'; import path from 'path';
const B = path.resolve(process.argv[2] || '.'); const H = await import(pathToFileURL(path.join(B, 'tools/tests/lib/wN/harness_demo.mjs')).href);
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 700))); };
const at = new Date(Date.now() - 5 * 864e5).toISOString(), EM = Object.keys(H.ACCOUNTS), PM = EM.find(e => H.ACCOUNTS[e].role === 'staff'), AD = EM.find(e => H.ACCOUNTS[e].role === 'admin'); H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Ada Admin', email: AD, role: 'Admin', active: true }, { id: 'u2', name: 'Pat Pm', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Job', client: 'Demo Cust', address: '1 Demo St, Memphis TN', status: 'active', pm: 'Pat Pm', autoPO: 'D101', createdAt: at, updatedAt: at }]);
const N = 14; H.cset('projectDocs', Array.from({ length: N }, (_, i) => ({ id: 'D' + i, pid: 'P1', name: 'Demo paper ' + i + '.pdf', cat: 'Permits', ref: 'sb:demo' + i, at, updatedAt: at })));
['customers', 'vendors', 'subs', 'leads', 'timesheets', 'expenses', 'invoices', 'schedule', 'estimates'].forEach(k => H.cset(k, []));
const c = await H.computer('pm', { build: B }); c.page().on('dialog', x => x.dismiss()); if (process.env.TRACE) c.page().on('console', m => { if (/caught up|kept on screen|No-jump|held/i.test(m.text())) console.log('     > ' + m.text().slice(0, 220)); }); await H.signIn(c, PM, 5000);
await H.waitFor(c, n => (window._gcProjectDocs || []).length === n && !!(window._gcxDel || {}).__gcKeep && !document.querySelector('#gc-boot-cover'), N, 90000); await H.sleep(+process.env.SETTLE || 0);
/* the other writer: reads now, writes when told; the way the page's own writers do it */
const WR = {
  none: '', 'a paper being filed (read before, saved after)': 'await W(w); const n = l.concat([{ id: nid, pid: "P1", name: nid + ".pdf", cat: "Other", ref: "sb:" + nid, at: new Date().toISOString(), updatedAt: new Date().toISOString(), savedAt: new Date().toISOString() }]); await idbSet("projectDocs", n); if (window._gcApplySync) window._gcApplySync("projectDocs", n); window._supaUpsert("projectDocs", n);',
  'the screen list set whole': 'await W(w); window._setProjectDocs(l.slice());', 'only the disk': 'await W(w); await idbSet("projectDocs", l.map(d => Object.assign({}, d)));', 'only the upload': 'await W(w); window._supaUpsert("projectDocs", l);',
};
const gone = [], papers = []; let i = 0; const cases = [['none', 0], ['a paper being filed (read before, saved after)', 60], ['a paper being filed (read before, saved after)', 450], ['a paper being filed (read before, saved after)', 1600], ['the screen list set whole', 30], ['the screen list set whole', 700], ['only the disk', 200], ['only the disk', 500], ['only the upload', 900]].filter((_, k) => !process.env.ONLY || process.env.ONLY.split(',').includes(String(k)));
for (const [n, w] of cases) { const id = 'D' + i, nid = 'NEW' + i; i++;
  await c.ev(([id, body, w, nid]) => { window.__see = []; const t0 = Date.now(); const b = document.createElement('button'); b.id = 'kd-press'; b.textContent = '🗑'; b.title = '🗑 Delete'; b.style.cssText = 'position:fixed;left:40%;top:40%;width:60px;height:60px;z-index:2147483647';
    b.onclick = async () => { b.remove(); if (body) { const l = await window.idbGet('projectDocs'); new Function('l', 'w', 'nid', 'const W = ms => new Promise(r => setTimeout(r, ms)); return (async () => {' + body + '})()')(l, w, nid); }
      window._gcxDel('projectDocs', id); window._setProjectDocs(l => l.filter(d => d.id !== id)); const s0 = Date.now(); clearInterval(window.__iv); let was = null; window.__iv = setInterval(() => { const x = window._gcProjectDocs.some(d => d.id === id); if (x !== was) { was = x; window.__see.push([Date.now() - s0, x]); } const y = window._gcProjectDocs.some(d => d.id === nid); if (y !== window.__was2) { window.__was2 = y; (window.__pap = window.__pap || []).push([nid, Date.now() - s0, y]); } }, 50); };
    document.body.appendChild(b); }, [id, WR[n], w, nid]);
  await c.page().click('#kd-press'); await H.sleep(9000);
  const r = await c.ev(async id => ({ see: window.__see, disk: (await window.idbGet('projectDocs')).some(d => d.id === id), n: window._gcProjectDocs.length, dead: !!JSON.parse(localStorage.getItem('gc_tombstones') || '{}')['projectDocs:' + id] }), id);
  const last = r.see[r.see.length - 1]; ok(n + (w ? ' ' + w + ' ms' : '') + ': gone from the job and this computer, and it never comes back', last && last[1] === false && r.see.filter(x => x[1]).length <= 1 && !(r.see.length > 2) && !r.disk, r); gone.push(id);
  if (/filed/.test(n)) papers.push(nid);
}
/* the way it happened: he presses the bin, the question is open, a coworker files a paper (the CRM pulls it now), he answers Delete */
for (const [n, wait, slow] of [['a coworker files a paper while the question "Delete?" is open', 2500, 0], ['… and the question stays open longer than the CRM waits', 9500, 0], ['the pull is still writing to this computer when he deletes', 0, 900]].filter((_, k) => !process.env.ONLY || process.env.ONLY.split(',').includes(String(k + 9)))) { const id = 'D' + i, nid = 'CO' + i; i++;
  const t = new Date().toISOString();
  await c.ev(([id, slow]) => { const b = document.createElement('button'); b.id = 'kd-press'; b.textContent = '🗑'; b.style.cssText = 'position:fixed;left:40%;top:40%;width:60px;height:60px;z-index:2147483000';
    const del = () => { window._gcxDel('projectDocs', id); window._setProjectDocs(l => l.filter(d => d.id !== id)); };
    b.onclick = () => { b.remove(); if (slow) { const o = window.idbSet; window.idbSet = async (k, v) => { if (k === 'projectDocs') await new Promise(r => setTimeout(r, slow)); return o(k, v); }; setTimeout(() => { window.idbSet = o; }, 3000); setTimeout(del, 500); window._gcCrossBrowserPull(); } else window._gcFoAsk('Delete it?', '🗑 Delete').then(y => { if (y) del(); }); };
    document.body.appendChild(b); }, [id, slow]);
  const file = () => H.cset('projectDocs', (H.cget('projectDocs') || []).concat([{ id: nid, pid: 'P1', name: nid + '.pdf', cat: 'Permits', ref: 'sb:' + nid, at: t, updatedAt: t, savedAt: t }]));
  if (slow) file(); await c.page().click('#kd-press');
  if (!slow) { file(); await c.ev(() => { window._gcCrossBrowserPull(); }); await H.sleep(wait); await c.page().click('#gc-fa-ask button'); }
  await H.sleep(9000);
  const r = await c.ev(async ([id, nid]) => ({ screen: window._gcProjectDocs.some(d => d.id === id), disk: (await window.idbGet('projectDocs')).some(d => d.id === id), paper: window._gcProjectDocs.some(d => d.id === nid) }), [id, nid]); gone.push(id); papers.push(nid);
  ok(n + ': the document stays away, the coworker\'s paper is there', !r.screen && !r.disk && r.paper, r);
}
/* the office (cloud) a little later, and the job on a second computer */
let cl; for (let k = 0; k < 12; k++) { await H.sleep(5000); cl = (H.cget('projectDocs') || []).map(d => d.id); if (papers.every(x => cl.includes(x)) && !gone.some(x => cl.includes(x))) break; }
const marks = H.cget('gc_tombstones') || {}; ok('the office has every paper filed, and no deleted document counts there', papers.every(x => cl.includes(x)) && gone.every(x => !cl.includes(x) || marks['projectDocs:' + x]), { missing: papers.filter(x => !cl.includes(x)), back: gone.filter(x => cl.includes(x) && !marks['projectDocs:' + x]) });
{ const t0 = Date.now(); let on; do { on = await c.ev(p => p.filter(x => !window._gcProjectDocs.some(d => d.id === x)), papers); if (on.length) await H.sleep(1000); } while (on.length && Date.now() - t0 < 90000); ok('every paper filed is on this screen too', !on.length, on); console.log('   (the last one after ' + Math.round((Date.now() - t0) / 1000) + ' s more)'); const e = await c.ev(g => [window._gcProjectDocs, window._crm.projectDocs || []].map(l => l.filter(d => g.includes(d.id)).map(d => d.id)), gone); ok('at the end the job still shows none of them', !e[0].length && !e[1].length, e); }
{ const o = await H.computer('office', { build: B }); await H.signIn(o, AD, 5000); await H.waitFor(o, () => (window._gcProjectDocs || []).length > 0 && !document.querySelector('#gc-boot-cover'), null, 90000); await H.sleep(8000); const e = await o.ev(() => window._gcProjectDocs.map(d => d.id)); ok('a second computer that opens the CRM: the papers, and none of the deleted ones', papers.every(x => e.includes(x)) && !gone.some(x => e.includes(x)), e);
  /* the office deletes the wrong one and puts it back within seconds: Recently deleted → Put back, plain and while a coworker's paper waits to be drawn */
  o.page().on('dialog', x => x.dismiss()); const live = e.filter(x => /^D\d/.test(x) && !gone.includes(x)), press = async f => { await o.ev(f => { const b = document.createElement('button'); b.id = 'kd-press'; b.textContent = '🗑'; b.title = '🗑 Delete'; b.style.cssText = 'position:fixed;left:40%;top:40%;width:60px;height:60px;z-index:2147483000'; b.onclick = () => { b.remove(); new Function(f)(); }; document.body.appendChild(b); }, f); await o.page().click('#kd-press'); };
  for (const [k, held] of [[0, false], [1, true]]) { const id = live[k], del = `window._gcxDel('projectDocs', '${id}'); window._setProjectDocs(l => l.filter(d => d.id !== '${id}'));`;
    await press(del); await H.sleep(2600); const off = !(await o.ev(id => window._gcProjectDocs.some(d => d.id === id), id));
    if (held) { await press("window._gcFoAsk('Something else?', 'Yes')"); const t = new Date().toISOString(); H.cset('projectDocs', (H.cget('projectDocs') || []).filter(d => d.id !== id).concat([{ id: 'LATE', pid: 'P1', name: 'late.pdf', cat: 'Permits', ref: 'sb:late', at: t, updatedAt: t, savedAt: t }])); await o.ev(() => { window._gcCrossBrowserPull(); }); await H.sleep(1500); }
    const b = await o.ev(async id => { await window._gcKeepDel.load(); return window._gcKeepDel.back('projectDocs:' + id); }, id); await H.sleep(held ? 1200 : 0); if (held) await o.page().click('#gc-fa-ask button'); await H.sleep(12000);
    const z = await o.ev(async id => ({ screen: window._gcProjectDocs.filter(d => d.id === id).length, disk: (await window.idbGet('projectDocs')).filter(d => d.id === id).length, late: window._gcProjectDocs.some(d => d.id === 'LATE') }), id); ok('deleted and put back within seconds' + (held ? ', while a list the CRM read in between waits to be drawn' : '') + ': it is on the job, once', off && b === true && z.screen === 1 && z.disk === 1 && (!held || z.late), { off, b, ...z }); } }
console.log('DOCDEL: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
