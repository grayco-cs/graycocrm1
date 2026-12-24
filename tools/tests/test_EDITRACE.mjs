// test_EDITRACE.mjs <repo> — "he put it in and it's gone" (12/24): a change made in the split second while the CRM is bringing the lists in from
// the cloud (it does that on opening, on every tab change and every few seconds) was replaced by the older copy. A person edits 8 leads, 6
// schedule items and 6 estimates, one every 40 ms, WHILE a refresh runs; every change must still be there on the screen, on this computer and in
// the cloud. Then: a deleted lead stays deleted, and a newer change from another computer still comes in. Made-up data.
import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const BUILD = path.resolve(process.argv[2] || '.'), HERE = path.dirname(fileURLToPath(import.meta.url));
let bad = 0; const ok = (m, c, i) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href);
const E = { office: 'ooffice@example.com' }; H.ACCOUNTS[E.office] = { id: 'u-f', name: 'Fay Office', role: 'office' };
const at = new Date(Date.now() - 864e5).toISOString(); H.resetCloud();
H.cset('users', [{ id: 'u2', name: 'Fay Office', email: E.office, role: 'Office', active: true }]);
const mk = (p, n, f) => Array.from({ length: n }, (_, i) => Object.assign({ id: p + i, createdAt: at, updatedAt: at }, f(i)));
H.cset('leads', mk('ER', 10, i => ({ client: 'Client ' + i, name: 'Lead ' + i, leadKind: 'Residential', type: 'Roofing', stage: 'New Lead', phone: '90155501' + String(i).padStart(2, '0'), address: i + ' Made Up St' })));
H.cset('schedule', mk('ES', 6, i => ({ title: 'Visit ' + i, date: '2027-02-0' + (i + 1), start: '2027-02-0' + (i + 1) })));
H.cset('estimates', mk('EE', 6, i => ({ name: 'Estimate ' + i, client: 'Client ' + i, total: 100 + i })));
['projects', 'vendors', 'subs', 'timesheets', 'punch', 'expenses', 'projectDocs', 'invoices', 'changeOrders'].forEach(k => H.cset(k, []));
H.onFn('texts', () => ({ ok: true })); H.onFn('bid-inbox', () => ({ ok: true, items: [] }));
const o = await H.computer('office', { build: BUILD, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] });
const SETS = { leads: '_setLeads', schedule: '_setSchedule', estimates: '_gcSetEstimates' };
const screen = k => o.ev(n => new Promise(r => { let L = null; window[n](p => { L = p; return p; }); setTimeout(() => r((L || []).map(x => [x.id, x.zzNote || '', x.stage || ''])), 300); }), SETS[k]);
try {
  await H.signIn(o, E.office, 9000);
  await H.waitFor(o, () => !!(window._setLeads && window._gcSetEstimates && window._setSchedule && window._gcCrossBrowserPull && window._crm && (window._crm.leads || []).length), 60000, 'ready'); await H.sleep(9000);
  for (let round = 1; round <= 3; round++) {
    await o.ev(async ([SETS, round]) => { try { localStorage.removeItem('gc_lastPullTs'); } catch (e) {}
      /* round 3: the worst moment — right after the refresh worked out its list and before it is put on the screen (a slow phone with long lists stays there for a second or more) */
      const U = window._gcUnionMerge, hit = {}; if (round === 3) { const w = function(k, a){ const r = U.apply(this, arguments); if (SETS[k] && !hit[k] && arguments[2] && arguments[2].length > 3) { hit[k] = 1; const id = { leads: 'ER', schedule: 'ES', estimates: 'EE' }[k], n = k === 'leads' ? 8 : 6; for (let i = 0; i < n; i++) edit(k, id + i); } return r; }; Object.assign(w, U); window._gcUnionMerge = w; }
      const pull = Promise.resolve(window._gcCrossBrowserPull()), Z = ms => new Promise(r => setTimeout(r, ms));
      function edit(k, id){ return window[SETS[k]](p => { const n = p.map(x => x.id === id ? Object.assign({}, x, { zzNote: 'typed ' + round, updatedAt: new Date().toISOString() }) : x);
        setTimeout(() => { window.idbSet && window.idbSet(k, n); window._supaUpsert && window._supaUpsert(k, n); }, 0); return n; }); }
      for (let i = 0; round < 3 && i < 8; i++) { edit('leads', 'ER' + i); if (i < 6) { edit('schedule', 'ES' + i); edit('estimates', 'EE' + i); } await Z(40); }
      await pull; if (round === 3) { window._gcUnionMerge = U;
        /* a list the refresh had no need to bring in again (same version in the cloud): there was no such moment; the change is made now */
        for (const [k, id, n] of [['leads', 'ER', 8], ['schedule', 'ES', 6], ['estimates', 'EE', 6]]) if (!hit[k]) for (let i = 0; i < n; i++) edit(k, id + i); }
      return Object.keys(hit); }, [SETS, round]).then(h => { if (round === 3) { console.log('  the refresh brought in: ' + h.join(', ')); ok('3 the worst moment was really tried', h.length > 0, h); } });
    await H.sleep(5000);
    for (const [k, n] of [['leads', 8], ['schedule', 6], ['estimates', 6]]) { const L = await screen(k), lost = L.filter((x, i) => i < n && x[1] !== 'typed ' + round).map(x => x[0]); ok(round + ' ' + k + ': every change typed during a refresh is still on the screen', L.length >= n && !lost.length, { lost, L }); }
  }
  let lost = null; for (let t = 0; t < 40; t++) { lost = [['leads', 8], ['schedule', 6], ['estimates', 6]].flatMap(([k, n]) => (H.cget(k) || []).slice(0, n).filter(x => x.zzNote !== 'typed 3').map(x => x.id)); if (!lost.length) break; await H.sleep(500); }
  ok('4 every change reached the cloud', !lost.length, lost);
  /* another computer's newer change still comes in; a deleted lead stays deleted */
  const L = H.cget('leads'); L.find(x => x.id === 'ER9').zzNote = 'from the other computer'; L.find(x => x.id === 'ER9').updatedAt = new Date().toISOString(); H.cset('leads', L);
  await o.ev(() => { try { localStorage.removeItem('gc_lastPullTs'); } catch (e) {} return Promise.resolve(window._gcCrossBrowserPull()).then(() => 1); }); await H.sleep(2500);
  ok('5 a newer change from another computer comes in', (await screen('leads')).some(x => x[0] === 'ER9' && x[1] === 'from the other computer'));
  await o.ev(() => { try { window._gcTombstone && window._gcTombstone('leads', 'ER8'); } catch (e) {} window._setLeads(p => p.filter(x => x.id !== 'ER8')); }); await H.sleep(500);
  await o.ev(() => { try { localStorage.removeItem('gc_lastPullTs'); } catch (e) {} return Promise.resolve(window._gcCrossBrowserPull()).then(() => 1); }); await H.sleep(2500);
  ok('6 a deleted lead stays deleted', !(await screen('leads')).some(x => x[0] === 'ER8'));
} catch (e) { ok('the test ran to the end', false, String(e && e.stack || e)); }
try { await o.close(); } catch (e) {}
console.log(bad ? 'FAILED ' + bad : 'ALL PASS'); process.exit(bad ? 1 : 0);
