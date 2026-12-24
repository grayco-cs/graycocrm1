// test_PORTAL3D_fn.mjs [dir] — patch PORTAL3D: what the SERVER gives of a job's 3D design (netlify/functions/portal.js action 'design',
// _lib/design3d.js, design3d-core.js). The real functions on the in-memory world (custportal_world.mjs). Made-up data, nothing leaves the machine.
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const build = path.resolve(process.argv[2] || '.'), require = createRequire(import.meta.url), imp = f => import(pathToFileURL(path.join(build, f)).href);
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const W = await imp('tools/tests/custportal_world.mjs'), S = W.S, C = require(path.join(build, 'design3d-core.js'));
const { fromTemplate } = await imp('planbuilder/js/model.js'), { DEFAULT_CATALOG } = await imp('planbuilder/js/catalog.js');
const at = '2026-10-30T12:00:00.000Z', SECRET = 'ZZSECRET';
/* a plan as PlanBuilder sends it, with everything a customer must not get written all over it */
function plan(id, pid, x){
  const P = Object.assign(fromTemplate('ranch', DEFAULT_CATALOG), { id, name: SECRET + ' plan', client: SECRET + ' client', address: SECRET + ' St', notes: SECRET, crmJob: { pid, name: SECRET } }), L = P.levels[0];
  P.extraLines = [{ id: 'x1', name: SECRET + ' line', qty: 40, price: 777.77 }]; P.planQuestions = [SECRET]; P.settings.overheadPct = 17; P.settings.dress = { signText: SECRET, lawnId: 'ls-sod-bermuda' };
  L.rooms[0].notes = SECRET; L.rooms[0].damage = SECRET; L.rooms[0].damaged = true; L.rooms[0].name = SECRET + ' deck'; L.items.forEach(i => { i.label = SECRET; i.price = 5; }); L.walls[0].sub = SECRET; L.name = SECRET;
  L.measure = [{ t: SECRET }]; P.water = { points: [{ id: SECRET }] }; P.planLayers = { a: SECRET };
  return Object.assign({ id, pid, name: SECRET, jobName: SECRET, updatedAt: at, savedAt: at, by: 'pm.sample@grayco-cs.com', data: P, est: { lines: [{ desc: SECRET, cost: 9 }], total: 123456 } }, x || {});
}
const EST = (id, x) => Object.assign({ id: 'est_pb_' + id, fromPlan: id, source: 'planbuilder', name: 'From PlanBuilder', status: 'Draft', portalShare: false, totalCharge: 1 }, x);
const HTML = Buffer.from('<!doctype html><title>x</title><canvas></canvas>');
function seed(o){
  o = o || {}; W.setDay(); W.seedSample({ photos: 4, crmDocs: false });
  if (o.job) { const j = W.get('projects'); Object.assign(j.find(x => x.id === S.pid), o.job); W.put('projects', j); }
  if (o.docs) W.put('projectDocs', W.get('projectDocs').concat(o.docs)); if (o.plans) W.put('gc_pb_plans', o.plans); if (o.ests) W.put('estimates', W.get('estimates').concat(o.ests)); if (o.leads) W.put('leads', o.leads);
  if (o.kv) Object.keys(o.kv).forEach(k => W.put(k, o.kv[k])); W.resetCaches();
}
const doc = (id, pid, x) => Object.assign({ id, pid, name: id + ' kitchen.html', type: 'text/html', cat: '3D design', ref: W.storeFile(Buffer.concat([HTML, Buffer.from(id)]), 'html', 'text/html'), uploadedAt: at, by: 'Dana', portalShare: false, design3d: { on: true, at, by: 'Dana' } }, x || {});
let n = 0; const ask = (tok, b) => W.handlerCall('portal', Object.assign({ action: 'design' }, b || {}), tok ? { 'x-portal-token': tok, 'x-forwarded-for': '10.9.' + (++n) + '.1' } : { 'x-forwarded-for': '10.9.' + (++n) + '.1' });
const items = async (tok, b) => ((await ask(tok, b)).data.items || []).map(x => x.kind + ':' + x.id).sort().join(' ');
const view = async tok => (await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': tok })).data;

console.log('A. nothing made, nothing shown');
seed(); ok((await view(S.link)).design3d === undefined && await items(S.link) === '', 'a job with no design: the view says nothing and the list is empty');

console.log('B. attached designs');
seed({ docs: [doc('D1', S.pid), doc('D2', S.pid, { name: 'Bath rendering.pdf', type: 'application/pdf', ref: W.storeFile(W.pdfOf('Bath', ['x']), 'pdf', 'application/pdf') }), doc('D3', S.pid, { design3d: { on: false, at } }), doc('D4', S.other),
  doc('D5', S.pid, { design3d: undefined }), doc('D6', S.pid, { deleted: true }), doc('D7', S.pid, { needsReview: true, name: 'Unsure which job.html' })] });
let v = await view(S.link), r = await ask(S.link);
ok(v.design3d === true, 'the view says there is one'); ok(await items(S.link) === 'html:d:D1 pdf:d:D2', 'only this job\'s designs that are on (not taken off, not marked, not deleted, not waiting for review, not another job\'s)', r.data);
ok(r.data.items.every(x => /^https:\/\/[^/]+\/storage\/v1\/object\/sign\/crm-files\//.test(x.url)) && JSON.stringify(Object.keys(r.data.items[0]).sort()) === '["id","kind","title","url"]', 'each has a short-lived private link and nothing else', r.data.items[0]);
ok(!JSON.stringify(v.docs || []).includes('kitchen') && !JSON.stringify(v.docs || []).includes('Bath'), 'a design is never listed as a paper too');
let o = await ask(S.link, { op: 'open', id: 'd:D1' }); ok(o.status === 200 && /^https:/.test(o.data.url), 'open gives a fresh link');
for (const id of ['d:D3', 'd:D4', 'd:D5', 'd:D6', 'd:D7', 'm:x', 'D1', '']) { o = await ask(S.link, { op: 'open', id }); ok(o.status === 404 && !o.data.url, 'open refuses ' + (id || 'an empty id')); }
ok(await items(S.otherLink) === 'html:d:D4', 'the other customer gets only their own'); o = await ask(S.otherLink, { op: 'open', id: 'd:D1' }); ok(o.status === 404, 'the other customer cannot open this one');
o = await ask(S.otherLink, { op: 'list', projectId: S.pid }); ok(JSON.stringify(o.data).indexOf('D1') < 0, 'asking with this job\'s id from another link changes nothing');
for (const tok of ['', 'x'.repeat(43)]) { o = await ask(tok); ok(o.status !== 200 && !o.data.items, 'no link / a made-up link (a sub, a stranger): refused', o); }
o = await W.handlerCall('portal', { action: 'design', projectId: S.pid }, { authorization: 'Bearer sub-token', 'x-forwarded-for': '10.9.200.1' }); ok(o.status !== 200 && !o.data.items, 'a bearer token of somebody who is not this customer: refused', o);
const SP = path.join(build, 'netlify/functions'); ok(!/design3d/.test(fs.readFileSync(SP + '/subportal.js', 'utf8')) && doc('q', 'q').portalShare === false, 'the sub site has no way to ask for a design');
seed({ docs: [doc('D1', S.pid)], kv: { gc_portal_defaults: { cells: { home: { doc_plans: 'hide' }, pm: { doc_plans: 'hide' }, gc: { doc_plans: 'hide' } } } } });
{ const jobs = W.get('projects'); jobs.find(x => x.id === S.pid).portalDefaults = { cells: { home: { doc_plans: 'hide' }, pm: { doc_plans: 'hide' }, gc: { doc_plans: 'hide' }, guest: { doc_plans: 'hide' } } }; W.put('projects', jobs); W.resetCaches(); }
ok((await view(S.link)).design3d === undefined && await items(S.link) === '', '"Plans" hidden for this customer in the portal settings: no design');

console.log('C. the plan builder model');
const E1 = EST('plan1', { pid: S.pid });
seed({ plans: [plan('plan1', S.pid), plan('planO', S.other)], ests: [E1, EST('planO', { pid: S.other })] });
await require(path.join(build, 'netlify/functions/_lib/portaldef.js')).load(true);   /* the portal settings are kept 20 seconds: a fast run would still see "hidden" from the lines above */
ok((await view(S.link)).design3d === true && await items(S.link) === 'model:m:plan1', 'a plan a person saved on this job shows by itself');
o = await ask(S.link, { op: 'open', id: 'm:plan1' }); const J = JSON.stringify(o.data);
ok(o.data.model.levels[0].walls.length > 3 && o.data.model.levels[0].items.length > 0 && o.data.model.roofs.length > 0 && o.data.model.levels[0].rooms[0].name === 'Deck', 'the model has its walls, fixtures and roof');
ok(!J.includes(SECRET) && !/price|cost|labor|margin|overhead|profit|tax|waste|qty|note|label|damage|est"|client":"[^"]|extraLines|water|crmJob|address/i.test(J), 'no price, quantity, note, name, label, damage, reading or takeoff in what is sent', J.match(/.{30}(ZZSECRET|price|cost|labor|margin|note|label|damage|qty).{30}/));
ok(!(await ask(S.link)).raw.includes(SECRET), 'the list does not carry the plan\'s name'); o = await ask(S.link, { op: 'open', id: 'm:planO' }); ok(o.status === 404, 'another job\'s plan: refused');
ok(await items(S.otherLink) === 'model:m:planO', 'the other customer gets only their own model');
seed({ plans: [plan('planL', 'LEAD1'), plan('planX', 'LEAD9')], ests: [EST('planL', { leadId: 'LEAD1' })], job: { leadId: 'LEAD1' }, leads: [{ id: 'LEAD1', name: 'a' }, { id: 'LEAD9', name: 'b' }] });
ok(await items(S.link) === 'model:m:planL', 'a plan drawn on the lead the job came from; never another lead\'s');
for (const [name, pl] of [['the automatic takeoff\'s draft', plan('auto_' + S.pid, S.pid)], ['a plan no signed-in person saved', plan('plan1', S.pid, { by: '' })], ['an archived plan', plan('plan1', S.pid, { archived: true })], ['a plan with nothing drawn', plan('plan1', S.pid, { data: { levels: [{ walls: [], rooms: [] }] } })],
  /* owner 12/24: "If there is no 3D rendering don't show it on the portal, show it if there is one" */
  ['a few walls and no room', plan('plan1', S.pid, { data: { levels: [{ walls: [1, 2, 3].map(i => ({ id: 'w' + i, a: { x: 0, y: i }, b: { x: 9, y: i } })), rooms: [] }] } })], ['a room without a size', plan('plan1', S.pid, { data: { levels: [{ walls: [], rooms: [{ id: 'r', points: [{ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 1 }] }] }] } })], ['a plan saved broken', plan('plan1', S.pid, { data: { levels: [{ walls: null, rooms: [{ id: 'r', points: [{ x: null, y: 1 }, null, { x: 'a' }] }, null] }, null] } })], ['a plan without its drawing', plan('plan1', S.pid, { data: null })],
  ['a plan still being read from a sheet', (x => { x.data = JSON.parse(JSON.stringify(x.data)); x.data.levels[0].planSrc = { sheet: 'A1.1' }; return x; })(plan('plan1', S.pid))]]) {
  seed({ plans: [pl], ests: [EST(pl.id, { pid: S.pid })] }); ok(await items(S.link) === '', name + ' is not shown'); }
seed({ plans: [plan('auto_' + S.pid, S.pid)], job: { design3dPlan: { mode: 'on', id: 'auto_' + S.pid } } }); ok(await items(S.link) === 'model:m:auto_' + S.pid, 'the draft shows once a person looked and put it on');
seed({ plans: [plan('plan1', S.pid)], ests: [E1], job: { design3dPlan: { mode: 'off', id: 'plan1' } } }); ok((await view(S.link)).design3d === undefined && await items(S.link) === '', 'taken off the portal: gone'); o = await ask(S.link, { op: 'open', id: 'm:plan1' }); ok(o.status === 404, 'taken off: an old page cannot open it either');
seed({ plans: [plan('plan1', S.pid)], ests: [E1], job: { portalStyle: 'gc' } }); ok(await items(S.link) === '', 'a job where we are the sub: our bid drawing is not shown by itself');
seed({ plans: [plan('plan1', S.pid)], ests: [E1], job: { portalStyle: 'gc', design3dPlan: { mode: 'on', id: 'plan1' } } }); ok(await items(S.link) === 'model:m:plan1', '…only when a person puts it on');

{ const x = plan('plan1', S.pid); x.data = JSON.parse(JSON.stringify(x.data)); x.data.levels[0].planSrc = { sheet: 'A1.1' }; x.data.levels[0].wallsRead = { ok: { by: 'Dana Rivers', at } }; seed({ plans: [x], ests: [E1] }); ok(await items(S.link) === 'model:m:plan1', 'read from a sheet and checked by a person: it shows by itself'); }

{ /* staff keep their own drawing in the CRM; only the customer's button goes */
  const wl = x => { x.data = { levels: [{ walls: [1, 2, 3].map(i => ({ id: 'w' + i, a: { x: 0, y: i }, b: { x: 9, y: i } })), rooms: [] }] }; return x; }, rd = x => { x.data = JSON.parse(JSON.stringify(x.data)); x.data.levels[0].planSrc = { sheet: 'A1.1' }; delete x.data.levels[0].wallsRead; return x; }, J = o => ({ id: S.pid, ...(o ? { design3dPlan: o } : {}) });
  for (const [n, f] of [['still being read', rd], ['without a room', wl]]) { const old = plan('old1', S.pid), x = f(plan('new1', S.pid)); old.updatedAt = '2026-12-01T00:00:00.000Z'; x.updatedAt = '2026-12-05T00:00:00.000Z'; const k = C.pick(J(), [old, x], [S.pid], { pages: ['new1'] }), k2 = C.pick(J(), [old, x], [S.pid], {}); ok(!k.plan && k.why === 'page' && k.last === x, 'the newest plan is ' + n + ' and has its customer page: the older 3D does not go out beside it', [k.why, k.last && k.last.id]); ok(k2.plan === old, '…without that page the older real 3D stays', k2.why); }
  for (const [n, f, why] of [['a few walls', wl, 'none'], ['still being read', rd, 'read']]) { const x = f(plan('plan1', S.pid)), k = C.pick(J(), [x], [S.pid], {}); ok(!k.plan && k.last === x && k.why === why, n + ': no customer button, and staff still see their drawing', [k.why, !!k.last]); }
  const bad = wl(plan('plan2', S.pid)); bad.updatedAt = '2026-10-31T12:00:00.000Z'; ok((C.pick(J(), [plan('plan1', S.pid), bad], [S.pid], {}).plan || {}).id === 'plan1', 'a newer half drawing beside a real one: the real one stays');
  ok(C.pick(J({ mode: 'on', id: 'plan1' }), [wl(plan('plan1', S.pid))], [S.pid], {}).plan === null, 'put on by a person but nothing real in it: no button'); ok((C.pick(J({ mode: 'on', id: 'plan1' }), [rd(plan('plan1', S.pid))], [S.pid], {}).plan || {}).id === 'plan1', 'a plan from a sheet that a person put on: it shows');
  const hand = plan('plan1', S.pid, { data: { levels: [{ walls: [], rooms: [{ id: 'r', points: [{ x: 0, y: 0 }, { x: 12, y: 0 }, { x: 12, y: 10 }, { x: 0, y: 10 }] }] }] } }); seed({ plans: [hand], ests: [E1] }); ok(await items(S.link) === 'model:m:plan1', 'one real room drawn by hand by staff: it is real'); }

console.log('D. staff, and nothing sent');
seed({ plans: [plan('plan1', S.pid)], ests: [E1], docs: [doc('D1', S.pid)] });
const st = h => W.handlerCall('portal', { action: 'design-state', projectId: S.pid }, h || {});
o = await st({ authorization: 'Bearer good-pm' }); ok(o.status === 200 && o.data.plan === 'plan1' && o.data.gc === false && o.data.hidden === false, 'the sheet learns which model the customer gets', o.data);
o = await st(); ok(o.status !== 200, 'not signed in: refused'); o = await W.handlerCall('portal', { action: 'design-state', projectId: S.pid }, { 'x-portal-token': S.link }); ok(o.status !== 200, 'a customer cannot ask that');
ok((W.RESEND || []).length === 0 && !(W.CALLS || []).some(c => /resend|twilio|push/i.test(JSON.stringify(c))), 'no e-mail, text or push went out', (W.RESEND || []).length);

console.log('E. the shared rules');
ok(C.kindOf({ name: 'a.HTM' }) === 'html' && C.kindOf({ name: 'a.pdf' }) === 'pdf' && C.kindOf({ type: 'image/png', name: 'x' }) === 'image' && C.kindOf({ name: 'a.docx' }) === '' && C.kindOf({ name: 'a.svg', type: 'image/svg+xml' }) === '', 'which files are designs');
ok(C.tooBig(12 * 1048576) === '' && /limit is 40 MB/.test(C.tooBig(41 * 1048576)), 'a 12 MB page is fine; over 40 MB gets a plain message');
ok(C.missingParts('<script src="https://x/a.js"></script><script src="data:,1"></script><img src="tex/wood.png"><script src="./three.js?v=1"></script><!-- <img src="old.png"> -->').join() === 'wood.png,three.js', 'a page saved without its files is noticed');
{ const { DEFAULT_CATALOG: L } = await imp('planbuilder/js/catalog-look.js'), T = fs.readFileSync(path.join(build, 'planbuilder/js/catalog-look.js'), 'utf8'), B = new Map(L.map(p => [p.id, p]));
  ok(!/"(price|labor|unit|sku|vendor|notes|brand)"/.test(T) && DEFAULT_CATALOG.filter(p => p.kind !== 'labor' && p.category !== 'labor').every(p => B.has(p.id) && B.get(p.id).color === p.color && B.get(p.id).name === p.name), 'the looks-only product list has every product and no price (run tools/build_catalog_look.mjs after a catalog change)'); }
{ const H = fs.readFileSync(path.join(build, '_headers'), 'utf8'), b = /\/design3d-frame\.html\n((?: {2}.*\n)+)/.exec(H), F = fs.readFileSync(path.join(build, 'design3d-view.js'), 'utf8');
  ok(!!b && /sandbox allow-scripts allow-pointer-lock;/.test(b[1]) && !/allow-same-origin/.test(b[1]), 'the closed box is sandboxed by the server too'); ok(/'sandbox', 'allow-scripts allow-pointer-lock'/.test(F) && !/sandbox[^\n]{0,60}allow-same-origin'/.test(F), '…and by the page, never with allow-same-origin');
  const R = W.tomlRedirects(), get = f => { const x = W.applyRedirects(R, W.HOST, f); return x && x.to; }; ok(get('/planbuilder/js/view3d.js') === '/planbuilder/js/view3d.js' && get('/planbuilder/js/catalog.js') === '/portal.html' && get('/planbuilder/js/layers.js') === '/portal.html' && get('/design3d-frame.html') === '/design3d-frame.html', 'the portal host serves the 3D view and never the price list', [get('/planbuilder/js/catalog.js')]); }
console.log(`\ntest_PORTAL3D_fn: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
