// test_LEADSEARCH.mjs [build-dir] — patch LEADSEARCH (owner 12/11: the top search box said "No results for: herb" while the lead
// "Region 1 Herb Parsons Lake Concession Building" is on the Leads table). Offline harness, made-up leads, 1440×900:
//   • admin: "herb" → a 🎯 Leads group with that lead first (status, P10 badge, due date), no "No results for"; "sbc 220" (bid number)
//     and "stream concession" (source + title words) find it too; the archived match is listed last, marked Archived;
//     picking the lead opens its drawer in Leads (as a click on its row does);
//   • "demo" (11 leads) → 8 rows + "See all 11 in Leads", which opens Leads with its search box set to "demo";
//   • a PM (role Project Manager) finds only the lead assigned to him ("herb" → nothing from leads; his own lead → found);
//   • no alert / confirm, no page errors, patch idempotent ("already patched").
// Env: SHOTS=<dir> → leadsearch_herb.png (deviceScaleFactor 2). GC_HARNESS (default: the scratchpad harness).
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process'; import { pathToFileURL, fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || ROOT);
const SHOTS = process.env.SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = H.sleep;

{ const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'ls_')) + '/idx.html';
  fs.copyFileSync(path.join(build, 'index.html'), tmp);
  const r = execFileSync('python3', [path.join(ROOT, 'tools/patch_LEADSEARCH.py'), tmp]).toString();
  const same = fs.readFileSync(tmp).equals(fs.readFileSync(path.join(build, 'index.html'))); fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
  ok(/already patched/.test(r) && same, 'patch_LEADSEARCH.py on this build: "already patched", nothing changed', r); }

const now = new Date().toISOString(), soon = new Date(Date.now() + 6 * 864e5).toISOString().slice(0, 10);
const L = (id, name, x) => Object.assign({ id, name, stage: 'New Lead', type: 'Commercial Reno', leadKind: 'Commercial', createdAt: now, updatedAt: now, inboxState: 'seen', contactedAt: now }, x || {});
const leads = [
  L('LH1', 'Region 1 Herb Parsons Lake Concession Building', { source: 'State of TN (STREAM)', bidNumber: 'SBC 220/017-01-2024', priority: 10, bidDue: soon + 'T14:00', estimator: 'Wesley Johnson', owner: 'Sample State Agency', city: 'Sampleville', state: 'TN' }),
  L('LH2', 'Sample Warehouse Reroof', { source: 'Referral', notes: 'Near the herb garden', priority: 3, pm: 'Wesley Johnson' }),
  L('LH3', 'Old Herb Shed', { source: 'Website', archived: true, status: 'archived', pm: 'Wesley Johnson' }),
  L('LPM', 'Sample Kitchen Remodel', { source: 'Referral', pm: 'Demo PM', priority: 6, address: '9 Sample Ln' })
];
for (let i = 1; i <= 11; i++) leads.push(L('LD' + i, 'Demo bid ' + i, { source: 'Bid sites / plan rooms', pm: 'Wesley Johnson', priority: (i % 10) + 1 }));

H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Sample Roof Job', client: 'Sample Client', address: '12 Sample St', pm: 'Demo PM', status: 'In Progress', contract: 12000 }]);
H.cset('leads', leads);

async function type(A, q){
  const p = A.page();
  await p.evaluate(() => { const r = document.getElementById('_masterSearchResults'); if (r) r.style.display = 'none'; });
  await p.focus('#_masterSearch input'); await p.fill('#_masterSearch input', ''); await p.type('#_masterSearch input', q, { delay: 15 });
  await H.waitFor(A, () => { const r = document.getElementById('_masterSearchResults'); return r && r.style.display === 'block' && r.innerText.length > 3; }, null, 5000);
  await sleep(300);
  return A.ev(() => { const r = document.getElementById('_masterSearchResults'), hits = r.querySelector('[data-idx]') ? r._gcHits || [] : [];
    return { text: r.innerText, groups: [...r.querySelectorAll('[data-gc-grp]')].map(g => g.textContent),
      leads: hits.filter(h => h.type === 'lead').map(h => ({ label: h.label, id: h.leadHit.id, arch: h.leadHit.archived })), all: hits.filter(h => h.type === 'leadsall').map(h => h.label),
      badges: (r.querySelector('[data-gc-leadbadges]') || {}).textContent || '' }; });
}
const W = [];
try {
  console.log('LEADSEARCH — admin');
  const A = await H.computer('admin', { build, viewport: { width: 1440, height: 900 } }); W.push(A);
  ok(await H.signIn(A, 'wjohnson@grayco-cs.com', 15000), 'admin signed in');
  await H.waitFor(A, () => window._gcLeadsHubKit && window._gcLeadsHubKit.all().length >= 15 ? 1 : 0, null, 30000);
  await A.ev(() => window._setView('dashboard')); await sleep(1500);
  let r = await type(A, 'herb');
  ok(!/No results for/.test(r.text) && r.groups.includes('🎯 Leads') && r.leads[0] && r.leads[0].id === 'LH1', '"herb": 🎯 Leads group, the Herb Parsons lead first', r);
  ok(/New Lead/.test(r.badges) && /P10/.test(r.badges) && /Due/.test(r.badges), '… its row shows status, P10 and the due date', r.badges);
  ok(r.leads.length === 3 && r.leads[1].id === 'LH2' && r.leads[2].id === 'LH3' && r.leads[2].arch, 'a notes match next, the archived one last (marked archived)', r.leads);
  if (SHOTS) { const cdp = await A.ctx.newCDPSession(A.page()); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }); await sleep(400);
    await A.page().screenshot({ path: path.join(SHOTS, 'leadsearch_herb.png') }); console.log('    screenshot → ' + path.join(SHOTS, 'leadsearch_herb.png')); await cdp.send('Emulation.clearDeviceMetricsOverride'); }
  r = await type(A, 'sbc 220'); ok(r.leads[0] && r.leads[0].id === 'LH1', '"sbc 220" (bid number) finds it', r.leads);
  r = await type(A, 'stream concession'); ok(r.leads.length === 1 && r.leads[0].id === 'LH1', '"stream concession" (source + title word, both must match) finds only it', r.leads);
  r = await type(A, 'herb');
  await A.page().click('#_masterSearchResults [data-idx="' + (await A.ev(() => (document.getElementById('_masterSearchResults')._gcHits || []).findIndex(h => h.type === 'lead'))) + '"]');
  const op = await H.waitFor(A, () => { try { return window._gcLeadsHub.ui().open === 'LH1' && document.getElementById('gcl-drawer') ? 1 : 0; } catch (e) { return 0; } }, null, 12000);
  ok(!!op, 'picking it opens that lead\'s drawer in Leads');
  await A.ev(() => { try { window._gcLeadsHub.close(); } catch (e) {} window._setView('dashboard'); }); await sleep(800);
  r = await type(A, 'demo');
  ok(r.leads.length === 8 && r.all[0] === 'See all 11 in Leads', '"demo": 8 lead rows + "See all 11 in Leads"', { n: r.leads.length, all: r.all });
  await A.page().click('#_masterSearchResults [data-idx="' + (await A.ev(() => (document.getElementById('_masterSearchResults')._gcHits || []).findIndex(h => h.type === 'leadsall'))) + '"]');
  const q = await H.waitFor(A, () => { try { return window._gcLeadsHub.ui().q === 'demo' && document.getElementById('gc-leads-hub') ? 1 : 0; } catch (e) { return 0; } }, null, 10000);
  ok(!!q, '… which opens Leads with its search set to "demo"');
  ok(A.errs.length === 0 && A.dialogs.length === 0, 'admin: no page errors, no dialogs', { e: A.errs, d: A.dialogs });

  console.log('LEADSEARCH — PM');
  const P = await H.computer('pm', { build }); W.push(P);
  ok(await H.signIn(P, 'pm@grayco-cs.com', 15000), 'PM signed in');
  await H.waitFor(P, () => window._gcLeadsHubKit && window._gcLeadsHubKit.all().length >= 15 ? 1 : 0, null, 30000); await sleep(1500);
  r = await type(P, 'herb'); ok(r.leads.length === 0, 'PM: "herb" finds none of the leads not assigned to him', r.leads);
  r = await type(P, 'kitchen'); ok(r.leads.length === 1 && r.leads[0].id === 'LPM', 'PM: his own lead is found', r.leads);
  ok(P.errs.length === 0 && P.dialogs.length === 0, 'PM: no page errors, no dialogs', { e: P.errs, d: P.dialogs });
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
for (const c of W) await c.close().catch(() => {});
try { const b = W[0] && W[0].b; if (b) await b.close(); } catch (e) {}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
