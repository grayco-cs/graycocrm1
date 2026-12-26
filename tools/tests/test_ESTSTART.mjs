// test_ESTSTART.mjs <build-dir> — an estimate added right after the CRM opens stays: on the screen, on this computer and in the office. The real page, made-up data only.
// Three ways it is added: the builder's Save, a part of the page that draws the list + one (from a lead), and three quickly after each other; a coworker saves one meanwhile.
import path from 'path'; import { pathToFileURL } from 'url';
const B = path.resolve(process.argv[2] || '.'), H = await import(pathToFileURL(path.join(B, 'tools/tests/lib/wN/harness_demo.mjs')).href), sleep = H.sleep;
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 900))); };
const EM = Object.keys(H.ACCOUNTS), AD = EM.filter(e => H.ACCOUNTS[e].role === 'admin'), ago = d => new Date(Date.now() - d * 864e5).toISOString(); H.resetCloud();
const E = (id, name, d) => ({ id, name, num: 'PO-' + id, gc: 'Demo ' + id, estimator: 'Ada Admin', date: ago(d).slice(0, 10), status: 'Draft', savedAt: ago(d), updatedAt: ago(d), _isDraft: false, address: id + ' Demo St, Memphis TN', lines: [{ id: 'l' + id, desc: 'Demo labor', cost: 50, qty: 4, type: 'labor', cat: 'General', mult: 'type' }], scope: {}, jobMult: 'mat', totalCost: 200, totalCharge: 256, source: 'estimate_builder' });
const OLD = Array.from({ length: 12 }, (_, i) => E('OLD' + i, 'Demo old estimate ' + i, 5 + i));
H.cset('users', [{ id: 'u1', name: 'Ada Admin', email: AD[0], role: 'Admin', payType: 'owner', active: true }]);
H.cset('projects', [{ id: 'P1', autoPO: 'D101', name: 'Demo Kitchen', client: 'Demo Client', address: '1 Demo St, Memphis TN', pm: 'Ada Admin', status: 'active', createdAt: ago(20), updatedAt: ago(1) }]);
H.cset('estimates', OLD); H.cset('__est__gc_ests_v2', JSON.stringify(OLD.slice(0, 9))); ['customers', 'vendors', 'leads', 'expenses', 'invoices', 'schedule', 'projectDocs'].forEach(k => H.cset(k, []));
const c = await H.computer('desk', { build: B, viewport: { width: 1440, height: 900 } }); c.page().on('dialog', x => x.dismiss()); await H.signIn(c, AD[0], 0);
await H.waitFor(c, () => !!(window._crm && (window._crm.estimates || []).length >= 9 && window._gcApplySync), null, 90000); const t0 = Date.now();
await c.ev(() => { window.__gone = []; let was = {}; setInterval(() => { const now = {}; (window._gcEstimatesState || []).forEach(e => { now[e.id] = 1; }); Object.keys(was).forEach(id => { if (!now[id]) window.__gone.push(id + ' at ' + Math.round(performance.now())); }); was = now; }, 40); });
const mine = [], lead = async (id) => { mine.push(id); await c.ev(e => { e.savedAt = e.updatedAt = new Date().toISOString(); const next = [e].concat(window._crm.estimates || []); window._crm.estimates = next; window._gcApplySync('estimates', next); }, E(id, 'Demo new ' + id, 0)); };
const own = async (id) => { mine.push(id); await c.ev(e => { e.savedAt = e.updatedAt = new Date().toISOString(); window._gcSetEstimates(prev => [e].concat(Array.isArray(prev) ? prev : [])); }, E(id, 'Demo new ' + id, 0)); };
await lead('N1'); await sleep(1200); await own('N2'); await sleep(1500);
{ const e = E('CO1', 'Demo coworker', 0); H.cset('estimates', [e].concat(H.cget('estimates') || [])); c.ev(() => window._gcCrossBrowserPull && window._gcCrossBrowserPull()).catch(() => {}); }
await sleep(300); await own('N3'); await sleep(900); await lead('N4'); await sleep(2500); await lead('N5'); await lead('N6'); await lead('N7');
/* the builder's Save, the way a person does it, twice */
for (const n of ['Demo built one', 'Demo built two']) { await c.ev(() => { window.gcEstBuilder.open(); }); await H.waitFor(c, () => { try { return typeof addNewSlot === 'function' && !!document.getElementById('ej-name') && Array.isArray(estimates); } catch (e) { return false; } }, null, 30000); await sleep(500);
  await c.ev(n => { addNewSlot(); const s = (i, v) => { document.getElementById(i).value = v; }; s('ej-name', n); s('ej-num', 'PO-' + n.slice(-3)); s('nl-desc', 'Line ' + n); s('nl-cost', '40'); s('nl-qty', '3'); addLine(); doSave(false); }, n); await sleep(700); await own('W' + n.slice(-3)); await sleep(1200); }
await sleep(45000); const see = () => c.ev(async () => { const k = l => (l || []).map(e => e.id + '|' + e.name); return { screen: k(window._gcEstimatesState), disk: k(await window.idbGet('estimates')), gone: window.__gone }; });
const r = await see(), cl = (H.cget('estimates') || []).map(e => e.id + '|' + e.name), want = mine.map(i => i + '|Demo new ' + i).map(x => x); const miss = l => want.filter(w => !l.includes(w)).concat(['CO1|Demo coworker'].filter(w => !l.includes(w))).concat(['Demo built one', 'Demo built two'].filter(n => l.filter(x => x.endsWith('|' + n)).length !== 1)).concat(OLD.map(o => o.id).filter(i => !l.some(x => x.startsWith(i + '|'))));
console.log('   went off the screen meanwhile: ' + r.gone.join(', '));
ok('on the screen: every estimate added, the coworker\'s and every old one, once', !miss(r.screen).length, miss(r.screen)); ok('on this computer: the same', !miss(r.disk).length, miss(r.disk)); ok('in the office: the same', !miss(cl).length, miss(cl)); ok('none of them went off the screen in between', !r.gone.some(g => mine.concat('CO1').some(i => g.startsWith(i + ' '))), r.gone);
/* a real delete still takes it out */
await c.ev(() => { window._gcxDel('estimates', 'N2'); const l = (window._crm.estimates || []).filter(e => e.id !== 'N2'); window._gcSetEstimates(l); }); await sleep(12000); const z = await see(); ok('a deleted estimate stays deleted', !z.screen.some(x => x.startsWith('N2|')) && !z.disk.some(x => x.startsWith('N2|')), z.screen.slice(0, 5));
console.log('ESTSTART: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
