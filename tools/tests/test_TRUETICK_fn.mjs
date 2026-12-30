/* test_TRUETICK_fn — (1) an admin presses "PM's own" on a lead that has no PM: no ✓, the reason, and nothing sent to the server;
   (2) a warranty made right after the CRM was opened (the estimates are still loading) lists the job's work.
   Usage: node tools/tests/test_TRUETICK_fn.mjs <repo folder>.  Made-up data only. */
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module';
const R = path.resolve(process.argv[2] || '.'), req = createRequire(import.meta.url);
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x))); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const el = () => new Proxy(function(){}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : k === 'then' ? undefined : k === 'forEach' ? () => {} : el(), apply: () => null, set: () => true });
function world(extra){
  const w = { console: { log(){}, warn(){}, error(){} }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval(){}, Promise, Date, JSON, Math, localStorage: { getItem: () => null, setItem(){}, removeItem(){} },
    addEventListener(){}, dispatchEvent(){}, CustomEvent: function(){}, MutationObserver: function(){ return { observe(){}, disconnect(){} }; }, location: { hash: '', href: '' }, navigator: {} };
  w.document = { addEventListener(){}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => el(), body: el(), head: el(), documentElement: el(), readyState: 'complete' };
  w.window = w; Object.assign(w, extra); vm.createContext(w); return w;
}
const src = f => fs.readFileSync(path.join(R, 'tools', f), 'utf8').replace(/^\s*<script[^>]*>/, '').replace(/<\/script>\s*$/, '');

/* 1 · the tick */
{
  const GO = req(path.join(R, 'netlify/functions/_lib/lead-origin.js'));
  const run = async (lead, choice) => {
    const said = [], sent = []; let L = JSON.parse(JSON.stringify(lead));
    const me = { name: 'Demo Admin', email: 'a@example.test', role: 'Admin' };
    const w = world({ GCLeadOrigin: GO, showToast: m => said.push(String(m)), _gcToast: m => said.push(String(m)), _user: me, _currentUser: me, _gcUser: me,
      fetch: (u, o) => { sent.push(String(o && o.body || u)); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }) }); },
      _crm: { users: [Object.assign({ id: 'u1', active: true }, me)], leads: [L], user: me, currentUser: me }, __GC_AUTH__: { isAdmin: () => true }, _gcMe: () => me,
      _gcLeadsHub: { patchLead: (id, fn) => { fn(L); return Promise.resolve(true); } } });
    vm.runInContext(src('leadorigin_ui.js'), w);
    const r = await w.GCLeadOriginUI.decide(L.id, choice); await sleep(20);
    return { r, said, sent: sent.filter(x => /origin-decide/.test(x)).length, L };
  };
  const no = await run({ id: 'L1', name: 'Rosa Sample' }, 'approve');
  ok('no PM on the lead: "PM\'s own" does not say ✓', !no.said.some(t => /✓/.test(t)), no.said);
  ok('it says why, in plain words', no.said.some(t => /PM/.test(t) && !/✓/.test(t)) && no.r === false, no);
  ok('nothing is sent to the server for it', no.sent === 0, no.sent);
  const yes = await run({ id: 'L2', name: 'Rosa Sample', intakeBy: { name: 'Demo PM', kind: 'pm' } }, 'approve');
  ok('with a PM it is saved, says ✓ and goes to the server', yes.r === true && yes.said.some(t => /✓/.test(t)) && yes.sent === 1 && (yes.L.pmOwn || {}).state === 'approved', yes);
  const gc = await run({ id: 'L3', name: 'Rosa Sample' }, 'grayco');
  ok('"GrayCo lead" works without a PM, as before', gc.r === true && gc.said.some(t => /GrayCo lead/.test(t)) && gc.sent === 1, gc);
}

/* 2 · the warranty */
{
  const EST = [{ id: 'E1', projectId: 'P1', lines: [{ cat: 'Drywall', desc: 'Hang and finish drywall' }] }];
  const job = { id: 'P1', name: 'Sample kitchen', client: 'Rosa Sample', type: 'Residential' };
  const mk = extra => { const w = world(Object.assign({ _crm: { projects: [job] } }, extra)); vm.runInContext(src('warranty.js'), w); return w; };
  let loaded = false; const slow = mk({ _gcHeavy: { loaded: () => loaded, load: () => new Promise(r => setTimeout(() => { loaded = true; slow._gcEstimatesState = EST; r(); }, 300)) } });
  await slow._gcWarranty.prefetch('P1');
  ok('estimates still loading: the warranty waits and lists the work', /Hang and finish drywall/.test(slow._gcWarranty.scope(job).join()), slow._gcWarranty.scope(job));
  const idb = mk({ _gcHeavy: { loaded: () => true, load: () => Promise.resolve() }, _gcEstimatesState: [], idbGet: k => Promise.resolve(k === 'estimates' ? EST : null) });
  await idb._gcWarranty.prefetch('P1');
  ok('loaded, but not on this screen: they are read from this device', /Hang and finish drywall/.test(idb._gcWarranty.scope(job).join()), idb._gcWarranty.scope(job));
  const bad = mk({ _gcHeavy: { loaded: () => false, load: () => Promise.reject(new Error('x')) }, idbGet: () => Promise.reject(new Error('x')) });
  let threw = false; try { await bad._gcWarranty.prefetch('P1'); } catch (e) { threw = true; }
  ok('no signal at all: the warranty still opens', !threw && Array.isArray(bad._gcWarranty.scope(job)));
}
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
