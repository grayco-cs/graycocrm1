// test_ESTLOOP.mjs [repo dir] — patch ESTLOOP on a mock Projects page (local fixtures only, nothing live).
//   · the live loop is replayed: a cloud sync that overwrites the job list every 1.5 s (deleted jobs dropped) and an estimate
//     save that kicks ESTPIPE each time; one estimate's job was deleted earlier (the undone job), one estimate is new.
//   · for 20 s: the Pipeline / All counts never change, no "added to Pipeline" toast, no job made, ONE "Waiting — add to
//     Pipeline?" card for the new estimate, none for the undone one (remembered as declined);
//   · Bidding until an estimate is posted: an auto-Estimating job with a draft estimate → Bidding; a hand-set Estimating and
//     one with a sent estimate stay;
//   · the card approved → ONE job (Bidding), the toast once; 8 s more of the loop: no duplicate, no second toast, counts stable;
//   · Projects table: columns hidden for room — a tab switch (new rows) is drawn with no shifted cells on the first frame.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = process.argv[2] || path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const block = id => { const a = html.indexOf('<script id="' + id + '">'); const b = html.indexOf('</script>', a); if (a < 0) throw new Error('no ' + id); return html.slice(a, b + 9); };
const estloop = fs.readFileSync(path.join(ROOT, 'estloop.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const now = Date.now(), iso = d => new Date(now - d * 60000).toISOString();

const mock = `<script>
(function(){
var clone = function(v){ return JSON.parse(JSON.stringify(v)); };
window.__GC_ESTPIPE_DELAY__ = 0;
var SRV = window.__SRV = {
  projects: [
    { id: 'J1', name: 'Auto Estimating Job', client: 'Sample Client A', address: '10 Test St', status: 'estimating', autoPO: 'T101', statusLog: [{ from: 'bidding', to: 'estimating', at: '${iso(600)}', why: 'an estimate was started (x)', by: 'auto' }] },
    { id: 'J2', name: 'Hand Estimating Job', client: 'Sample Client B', address: '20 Test St', status: 'estimating', autoPO: 'T102', statusLog: [{ from: 'bidding', to: 'estimating', at: '${iso(500)}', why: 'status changed', by: 'Owner One' }] },
    { id: 'J3', name: 'Sent Estimate Job', client: 'Sample Client C', address: '30 Test St', status: 'estimating', autoPO: 'T103', statusLog: [{ from: 'bidding', to: 'estimating', at: '${iso(400)}', why: 'a priced estimate (y)', by: 'auto' }] },
    { id: 'J4', name: 'Active Job', client: 'Sample Client D', address: '40 Test St', status: 'active', autoPO: 'T104' },
    { id: 'PRJ_old', name: 'Sample Center', client: '', address: 'Sample County, multiple', status: 'bidding', deleted: true, estimateIds: ['E1'], estPipe: { made: { estId: 'E1' }, undone: { by: 'Owner One' } } }
  ],
  estimates: [
    { id: 'E1', name: 'Sample Center', client: 'Sample Agency', address: 'Sample County, multiple', totalCharge: 1000, status: 'Draft', savedAt: '${iso(30)}', estimator: 'Owner One' },
    { id: 'E2', name: 'Maple Kitchen', client: 'Sample Client E', address: '50 Test St', totalCharge: 2000, status: 'Draft', savedAt: '${iso(20)}', estimator: 'Owner One' },
    { id: 'E3', name: 'Auto Estimating Job', pid: 'J1', totalCharge: 300, status: 'Draft', savedAt: '${iso(60)}' },
    { id: 'E4', name: 'Sent Estimate Job', pid: 'J3', totalCharge: 400, status: 'Sent', savedAt: '${iso(60)}' }
  ]
};
var live = function(){ return clone(SRV.projects).filter(function(p){ return !p.deleted; }); };
window._crm = { projects: live(), estimates: clone(SRV.estimates), users: [{ id: 'u1', name: 'Owner One', email: 'owner@test.local', role: 'Admin' }], leads: [] };
window.__GC_AUTH__ = { email: function(){ return 'owner@test.local'; }, isAdmin: function(){ return true; } };
window._gcMeUser = function(){ return window._crm.users[0]; };
window.LOG = { made: [], toasts: [], patches: [], cards: {}, statusReads: 0, adds: 0 };
window._gcxPatchJob = function(pid, patch){
  LOG.patches.push({ pid: pid, patch: patch });
  SRV.projects = SRV.projects.map(function(p){ return p.id === pid ? Object.assign({}, p, clone(patch)) : p; });
  window._crm.projects = window._crm.projects.map(function(p){ return p.id === pid ? Object.assign({}, p, clone(patch)) : p; });
  return Promise.resolve(true);
};
window._gcSelfAddJob = function(o){
  var j = Object.assign({ id: 'PRJ' + Math.random().toString(36).slice(2, 8), name: o.name, client: o.client, address: o.address, type: o.type }, clone(o.extra || {}));
  if (window._crm.projects.some(function(x){ return x.id === j.id; })) return j;
  window._crm.projects = window._crm.projects.concat([j]); SRV.projects.push(clone(j)); LOG.made.push(j.id); return j;
};
window._gcCloudGet = function(k){ return Promise.resolve(clone(SRV[k] || [])); };
window._gcApplySync = function(k, v){ return v; };
window._supaUpsert = function(k, v){ return v; };
window.idbSet = function(k, v){ return Promise.resolve(); };
window.idbGet = function(k){ return Promise.resolve(null); };
window._gcSetEstimates = function(f){ SRV.estimates = f(SRV.estimates); setTimeout(function(){ window._supaUpsert('estimates', SRV.estimates); }, 300); };
window.GC = { toast: function(m){ LOG.toasts.push(String(m)); } };
window.__STATUS = {};
window.fetch = function(url, o){
  var b = {}; try { b = JSON.parse(o && o.body || '{}'); } catch (e) {}
  var out = { ok: true };
  if (/appr-inbox/.test(url) && b.op === 'add') { LOG.adds++; var k = 'card:' + String(b.card.key).replace(/^card:/, ''); if (!LOG.cards[k]) LOG.cards[k] = b.card; out.key = k; }
  else if (/appr-inbox/.test(url) && b.op === 'card_status') { LOG.statusReads++; out.statuses = {}; (b.keys || []).forEach(function(k){ out.statuses[k] = window.__STATUS[k] || (LOG.cards[k] ? 'waiting' : ''); }); }
  return Promise.resolve({ ok: true, status: 200, json: function(){ return Promise.resolve(out); }, text: function(){ return Promise.resolve(JSON.stringify(out)); } });
};
/* the live churn (test fixture): the cloud sync overwrites the job list, an estimate save on this page */
setInterval(function(){ window._crm.projects = live(); window._crm.estimates = clone(SRV.estimates); window._gcApplySync('estimates', window._crm.estimates); }, 1500);
window.counts = function(){ var P = window._crm.projects.filter(function(p){ return !p.deleted && !p.archived; }); return { pipe: P.filter(function(p){ return /^(bidding|estimating)$/.test(p.status); }).length, all: P.length }; };
})();
</script>`;

const cols = ['PO#', 'Project', 'Client', 'Address', 'PM', 'Type', 'Status', 'Started', 'Finish Date', 'Contract', 'Spent', 'Profit', 'Alert'];
const row = i => '<tr data-pid="R' + i + '">' + ['T' + i, 'Job ' + i, 'Client ' + i, '<a>📍 Town ' + i + ', multiple</a>', 'PM ' + i, 'Commercial Reno', 'active', 'Jan ' + (i + 1), '—', '$1', '$0', '$1', ''].map(c => '<td>' + c + '</td>').join('') + '</tr>';
const table = `<div id="root"><div id="box" style="width:900px;overflow-x:auto"><table class="gc-fit" data-gcx-projects="1" style="width:100%;border-collapse:collapse"><thead><tr>${cols.map(c => '<th>' + c + '</th>').join('')}</tr></thead><tbody>${[0, 1, 2].map(row).join('')}</tbody></table></div></div>`;

const page = '<!doctype html><html><head><meta charset="utf-8"></head><body>' + table + mock + '<script>' + estloop + '</script>' + block('gc-patch-estpipe') + block('gc-patch-projtbl') + '</body></html>';
const file = '/tmp/claude-0/s/056645135592/scratchpad/estloop_mock.html';
fs.writeFileSync(file, page);

const browser = await chromium.launch();
const pg = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
await pg.goto('file://' + file);
await pg.waitForTimeout(3500);   // ESTPIPE boot (1.5 s) + its first pass
const c0 = await pg.evaluate(() => window.counts());
const seen = new Set();
for (let i = 0; i < 40; i++) { const c = await pg.evaluate(() => window.counts()); seen.add(c.pipe + '/' + c.all); await pg.waitForTimeout(500); }
let L = await pg.evaluate(() => ({ made: LOG.made.slice(), toasts: LOG.toasts.slice(), cards: Object.keys(LOG.cards), adds: LOG.adds, reads: LOG.statusReads, st: window._gcEstLoop.state(), ep: window._gcEstPipe.stats(),
  jobs: window._crm.projects.map(p => ({ id: p.id, status: p.status })) }));
ok(seen.size === 1, 'counts stable for 20 s with the sync + estimate saves running (' + [...seen].join(', ') + ')', [...seen]);
ok(L.made.length === 0, 'no job made by itself', L.made);
ok(!L.toasts.some(t => /added to Pipeline/.test(t)), 'no "added to Pipeline" toast', L.toasts);
ok(L.cards.length === 1 && L.cards[0] === 'card:estpipe:E2', 'one "Waiting — add to Pipeline?" card, for the new estimate only', L.cards);
ok(L.adds === 1, 'the card was sent once (not every pass)', L.adds);
ok(L.st.declined >= 1, 'the undone (deleted) estimate is remembered as declined', L.st);
const st = id => (L.jobs.find(j => j.id === id) || {}).status;
ok(st('J1') === 'bidding', 'auto-Estimating job with only a draft estimate → Bidding', st('J1'));
ok(st('J2') === 'estimating', 'hand-set Estimating stays', st('J2'));
ok(st('J3') === 'estimating', 'job with a sent estimate stays Estimating', st('J3'));
const card = await pg.evaluate(() => LOG.cards['card:estpipe:E2']);
ok(/^Waiting — add to Pipeline\?/.test(card.title) && card.risk === 'medium', 'card title + medium risk', card);

// approve the card in the inbox
await pg.evaluate(() => { window.__STATUS['card:estpipe:E2'] = 'approved'; window.dispatchEvent(new CustomEvent('gc-inbox-decided', { detail: { key: 'card:estpipe:E2', op: 'approve', status: 'approved' } })); });
await pg.waitForTimeout(1500);
await pg.evaluate(() => { window.dispatchEvent(new CustomEvent('gc-inbox-decided', { detail: { key: 'card:estpipe:E2', op: 'approve', status: 'approved' } })); window._gcEstPipe.run(); });
const seen2 = new Set();
for (let i = 0; i < 16; i++) { const c = await pg.evaluate(() => window.counts()); seen2.add(c.pipe + '/' + c.all); await pg.waitForTimeout(500); }
L = await pg.evaluate(() => ({ made: LOG.made.slice(), toasts: LOG.toasts.filter(t => /added to Pipeline/.test(t)), jobs: window._crm.projects.filter(p => p.estimateIds && p.estimateIds.indexOf('E2') >= 0).map(p => ({ id: p.id, status: p.status })) }));
ok(L.made.length === 1 && L.jobs.length === 1, 'approved → exactly one job (no duplicate after a second approve + another pass)', L);
ok(L.jobs[0] && L.jobs[0].status === 'bidding', 'the new job is Bidding (no posted estimate)', L.jobs);
ok(L.toasts.length === 1, 'the toast showed once', L.toasts);
ok(seen2.size === 1 && [...seen2][0] === (c0.pipe + 1) + '/' + (c0.all + 1), 'counts stable after the approve (+1 once)', [...seen2]);

// B: a tab switch draws new rows — no shifted cells on the first frame
await pg.waitForTimeout(1200);   // the column sizer's pass over the first rows
const B = await pg.evaluate(() => new Promise(res => {
  const t = document.querySelector('table'), tb = t.tBodies[0];
  tb.innerHTML = [5, 6, 7, 8].map(i => '<tr data-pid="R' + i + '">' + ['T' + i, 'Job ' + i, 'Client ' + i, '<a>📍 Town ' + i + ', multiple</a>', 'PM ' + i, 'Commercial Reno', 'active', 'Jan ' + i, '—', '$1', '$0', '$1', ''].map(c => '<td>' + c + '</td>').join('') + '</tr>').join('');
  requestAnimationFrame(() => {
    const vis = el => getComputedStyle(el).display !== 'none';
    const hs = [...t.tHead.rows[0].cells].filter(vis).map(h => h.textContent.replace(/[▲▼]/g, '').trim());
    const rows = [...tb.rows].map(r => [...r.cells].filter(vis).map(c => c.textContent.trim()));
    res({ hs, rows, off: t.getAttribute('data-gcoff') });
  });
}));
const pmAt = B.hs.indexOf('PM'), stAt = B.hs.indexOf('Status');
ok(!!B.off && B.hs.indexOf('Address') < 0 && B.hs.indexOf('Type') < 0, 'narrow box: Address / Type hidden in the header', B);
ok(B.rows.every(r => r.length === B.hs.length), 'every new row has as many visible cells as the header', B);
ok(B.rows.every(r => /^PM \d$/.test(r[pmAt]) && r[stAt] === 'active' && !/multiple/.test(r.join('|'))), 'PM column shows the PM, Status the status (no location / type shifted in)', B.rows[0]);
ok(errs.length === 0, 'no page errors, no dialogs', errs);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
