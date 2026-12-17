// test_MKTPLAN.mjs [worktree] [shot-dir] — patch MKTPLAN (owner 12/17): the page side — 📣 Marketing → 📅 Monthly plan and 📸 Jobs & LSA leads.
// An offline harness loads the real mkt-plan.js page code; its calls to /.netlify/functions/mkt-plan are answered by the real _lib/mktplan.js
// running here on made-up jobs, photos, people and leads (Supabase, Facebook and Google Ads are mocked — nothing real is called).
//   · both sections appear for the Marketing Manager and admins (by role), not for other staff;
//   · the plan review: every day of next month with 2–3 options; Pick / ✏️ Edit / 🔁 Swap photo / ✕ / 🗑 Delete day / ➕ Add post reach the server;
//     the Marketing Manager sees 📤 Send to admins but no ✅ Approve month and no ad card; an admin sees both; Approve asks for a second tap (no dialog);
//   · the ad card: "Raise … lower …" with the weekday table; ✅ Apply asks for a second tap;
//   · the marketing view: active, finished, closed and lost jobs, before photos shown, LSA leads — no "$", no customer name / phone / house number;
//   · no page errors, no dialogs, no navy, no horizontal page scroll; desktop 1440 + phone 390 screenshots (deviceScaleFactor 2);
//   · tools/patch_MKTPLAN.py is idempotent (run twice on a copy of index.html).
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import os from 'os'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname), ROOT = path.resolve(process.argv[2] || path.join(HERE, '..', '..')), SRC = path.join(ROOT, 'netlify', 'functions');
const SHOTS = process.argv[3] || '';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test-key' });
['META_PAGE_ID', 'META_PAGE_TOKEN', 'AYRSHARE_API_KEY', 'META_IG_USER_ID', 'ANTHROPIC_API_KEY', 'GOOGLE_ADS_DEVELOPER_TOKEN', 'GBP_ACCOUNT_ID'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } }

/* ── made-up data ── */
const projects = [
  { id: 'J1', name: 'Pat Example roof', client: 'Pat Example', address: '123 Oak St, Bartlett, TN 38135', type: 'Roof replacement', status: 'Completed', completedAt: '2026-11-02', contract: 18500, pct: 100 },
  { id: 'J2', name: 'Acme warehouse', client: 'Acme Holdings LLC', address: '900 Dock Rd, Memphis, TN 38118', type: 'Commercial roof', gcJob: true, status: 'Completed', contract: 240000 },
  { id: 'J3', name: 'Lee kitchen', client: 'Jordan Lee', address: '45 Elm Cv, Cordova, TN 38016', type: 'Kitchen remodel', status: 'Closed', contract: 42000 },
  { id: 'J4', name: 'Kim roof', client: 'Sam Kim', address: '77 Pine Ln, Germantown, TN 38138', type: 'Roof replacement', status: 'Active', contract: 15000, pct: 60 },
  { id: 'J6', name: 'Diaz bath', client: 'Ana Diaz', address: '8 Maple Dr, Arlington, TN 38002', type: 'Bath remodel', status: 'Lost', contract: 0 }
];
const ph = (id, jobId, tag, at) => ({ id, jobId, tag, ref: 'sb:crm-files/' + id + '.jpg', thumbRef: 'sb:crm-files/' + id + '_t.jpg', at: at || '2026-11-01T15:00:00Z' });
const gc_photos = [ph('a1', 'J1', 'After'), ph('a2', 'J1', 'After'), ph('a3', 'J1', 'After'), ph('b1', 'J1', 'Before', '2026-10-01T15:00:00Z'), ph('d1', 'J1', 'Damage'),
  ph('c1', 'J2', 'After'), ph('o1', 'J3', 'After'), ph('g1', 'J4', 'After'), ph('g2', 'J4', ''), ph('g3', 'J4', 'During'), ph('b6', 'J6', 'Before')];
const good = { view: 'exterior', sharp: true, lit: true, faces: false, plates: false, showcase: 0.9 };
const tags = { a1: { stage: 'final', materials: ['architectural shingles'], mk: good }, a2: { stage: 'final' }, a3: {}, b1: { stage: 'before' }, d1: { stage: 'before', damage: ['hail'] },
  c1: { stage: 'final', mk: good }, o1: { stage: 'final', mk: good }, g1: { stage: 'final', mk: good }, g2: { stage: 'final', mk: Object.assign({}, good, { showcase: 0.8 }) }, g3: { stage: 'install' }, b6: { stage: 'before' } };
const KV = {
  gc_mkt_v1: { media: { ph_a3: { id: 'ph_a3', best: true, jobId: 'J1' }, ph_c1: { id: 'ph_c1', best: true, jobId: 'J2' } }, perms: { job_J3: { id: 'job_J3', marketing: false } }, posts: {} },
  projects, gc_photos, gc_photo_ai: { map: tags }, gc_automation_pause: { on: false }, gc_approval_queue: [], users: [], gc_deleted_projects: []
};
const inbox = [{ id: 'I1', source: 'Google LSA', receivedAt: '2026-11-28T15:00:00Z', contact: { name: 'Chris Caller', phone: '9015550111', address: '9 Birch St, Memphis, TN' }, leadExtra: { leadSource: 'Google LSA', lsaCheck: 'good', lsaJob: 'Roof repair', lsaCall: true, lsaCharged: true, lsaCost: 42 }, assignedTo: 'Ann Owner' },
  { id: 'I2', source: 'Google LSA', receivedAt: '2026-11-29T18:00:00Z', city: 'Bartlett', contact: { name: 'Dana Dialer', phone: '9015550122' }, leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaJob: 'Leak repair', lsaLeadType: 'Message' } },
  { id: 'I3', source: 'Website', receivedAt: '2026-11-29T15:00:00Z', contact: { name: 'Web Person' } }];
global.fetch = async (u, o = {}) => {
  u = String(u); const J = (b, st) => ({ ok: (st || 200) < 300, status: st || 200, json: async () => b, text: async () => JSON.stringify(b), headers: { get: () => 'application/json' } });
  if (/sb\.test\/rest\/v1\/gc_kv/.test(u)) {
    const q = new URL(u), kp = q.searchParams.get('key') || '';
    if ((o.method || 'GET') === 'GET') {
      if (/^in\./.test(kp)) { const ks = kp.slice(4, -1).split(',').map(x => x.replace(/"/g, '')); return J(ks.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: KV[k], updated_at: '2026-12-01T00:00:00Z' }))); }
      const k = kp.replace(/^eq\./, ''); return J(KV[k] !== undefined ? [{ key: k, value: KV[k], updated_at: '2026-12-01T00:00:00Z' }] : []);
    }
    const b = JSON.parse(o.body); KV[b.key] = b.value; return J(null, 201);
  }
  if (/graph\.facebook\.com|googleads/.test(u)) throw new Error('no real API call in this test: ' + u);
  return J([], 200);
};
const P = require(path.join(SRC, '_lib', 'mktplan.js')), PD = P._D;
let NOW = Date.parse('2026-12-01T16:00:00Z');
PD.now = () => NOW;
PD.kvGet = async k => KV[k] === undefined ? null : JSON.parse(JSON.stringify(KV[k]));
PD.kvCas = async (k, f) => { const cur = KV[k] === undefined ? null : JSON.parse(JSON.stringify(KV[k])); const r = f(cur); if (r !== undefined) KV[k] = r; return { ok: true }; };
PD.bell = async to => ({ added: [].concat(to) });
const people = { users: [{ name: 'Ann Owner', email: 'owner1@grayco-cs.com', role: 'Admin' }, { name: 'Max Marketer', email: 'mm@grayco-cs.com', role: 'Staff' }],
  staff: [{ email: 'owner1@grayco-cs.com', role: 'admin', active: true }, { email: 'mm@grayco-cs.com', role: 'staff', active: false, profile: 'marketing', mkt_active: true }] };
PD.people = async () => people;
let TODOS = []; PD.todos = async f => { const r = f(TODOS.slice()); if (r) TODOS = r.list; return { ok: true }; }; PD.todoList = async () => TODOS;
PD.isOn = async () => true; PD.isPaused = async () => false; PD.social = () => ({ facebook: false });
PD.signMany = async refs => { const o = {}; refs.forEach(r => { o[r] = 'https://files.test/' + r.split('/').pop().replace(/\.jpg$/, '.svg'); }); return o; };
PD.ai = () => ({ ready: () => false });
PD.inbox = async () => inbox;
/* the ad card: one Monday run with made-up LSA lead rows (Tue / Wed strong, Sun weak), not connected to Google */
const rows = []; let seed = 3; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
for (let d = 0; d < 170; d++) { const date = new Date(Date.UTC(2026, 5, 20) + d * 864e5).toISOString().slice(0, 10), dow = new Date(date + 'T12:00:00Z').getUTCDay();
  const n = dow === 2 || dow === 3 ? 2 : 1; for (let i = 0; i < n; i++) rows.push({ ch: 'Google LSA', date, dow, won: dow === 2 || dow === 3 ? rnd() < 0.55 : dow === 0 ? false : rnd() < 0.45, type: 'roof' }); }
PD.T = () => ({ loadInput: async () => ({ I: {} }), build: () => ({ rows, sources: [{ source: 'Google LSA', spend: 9125 }, { source: 'Google Ads', spend: null }] }), store: async () => ({}),
  settingsOf: () => ({ weeklyCap: 300, maxPct: 20, stepPct: 15 }), gads: async () => ({ ok: false, why: 'not signed in' }), readLsa: async () => null });
NOW = Date.parse('2026-11-30T16:00:00Z'); await P.adWeekly({});
NOW = Date.parse('2026-12-01T16:00:00Z');
const dr = await P.draftNext({});
const M1 = '2027-01';
ok(dr && (await P.store()).months[M1] && Object.keys((await P.store()).months[M1].days).length === 31, 'setup: January drafted (31 days)', dr);

/* the endpoint, as netlify/functions/mkt-plan.js routes it (role decided by the harness) */
const CALLS = [];
async function endpoint(body, role){
  const me = role === 'admin' ? { by: 'Ann Owner', email: 'owner1@grayco-cs.com', role: 'admin' } : role === 'marketing' ? { by: 'Max Marketer', email: 'mm@grayco-cs.com', role: 'marketing' } : { by: 'Pat PM', email: 'pm@grayco-cs.com', role: 'staff' };
  const op = String(body.op || ''); CALLS.push(role + ':' + op);
  if (op === 'job_ok') return P.jobOk(String(body.pid), body.on === true, me);
  if (role !== 'admin' && role !== 'marketing') return { ok: false, status: 403, error: 'Marketing plans are for the Marketing Manager and admins.' };
  if (op === 'view') return P.view(String(body.month || ''), me);
  if (op === 'pool') return P.poolView();
  if (op === 'star') return P.star(String(body.id), body.on === true, me);
  if (op === 'mm_view') { const pool = (await P.loadPool()).pool, v = P.mmView({ projects, photos: gc_photos, doc: KV.gc_mkt_v1, users: people.users, inbox, pool }); const refs = {};
    v.jobs.forEach(j => j.photos.forEach(p => { refs[p.thumbRef] = 1; })); const bad = P.hasMoney(v); return bad ? { ok: false, error: 'money ' + bad } : { ok: true, role, jobs: v.jobs, leads: v.leads, urls: await PD.signMany(Object.keys(refs)) }; }
  if (op === 'export') { const pl = (await P.store()).months[String(body.month)]; return pl ? { ok: true, csv: P.exportCsv(pl), name: 'grayco-posts-' + body.month + '.csv' } : { ok: false, error: 'No plan' }; }
  if (/^ad_(apply|dismiss|stop)$/.test(op)) return P.adDecide(op.slice(3), String(body.id), me);
  if (op === 'draft') return role === 'admin' ? Object.assign({ ok: true }, await P.draftNext({ month: String(body.month || '') })) : { ok: false, error: 'Admins only.' };
  return P.act(op, body, me);
}

/* ── the harness page ── */
const harness = role => '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#f5f6f8;font-family:system-ui,Arial}#root{max-width:1100px;margin:0 auto;padding:16px}</style></head><body><div id="root"></div><script>' +
  '(function(){var R=document.getElementById("root"),SECS=[{id:"home",l:"Home"},{id:"posts",l:"Posts"}],VIEWS={},ACT={},UI={sec:"home",root:R};' +
  'function draw(){R.innerHTML="<nav id=\\"secs\\">"+SECS.map(function(x){return "<span data-sec=\\""+x.id+"\\">"+(x.ic||"")+" "+(x.l||x.id)+"</span>"}).join(" · ")+"</nav>"+(VIEWS[UI.sec]?VIEWS[UI.sec]():"")}' +
  'R.addEventListener("click",function(e){var b=e.target.closest("[data-a]");if(b&&ACT[b.getAttribute("data-a")])ACT[b.getAttribute("data-a")](b,e)});' +
  'R.addEventListener("change",function(e){var t=e.target,a=t.getAttribute("data-ch");if(a&&ACT[a])ACT[a](t,e)});' +
  'window._gcMktExt={SECS:SECS,VIEWS:VIEWS,ACT:ACT,UI:UI,draw:draw,redrawSoon:draw,role:function(){return "' + role + '"},' +
  'api:function(n,b){return fetch("/.netlify/functions/"+n,{method:"POST",body:JSON.stringify(b)}).then(function(r){return r.json()})}};window.__go=function(s){UI.sec=s;draw()};})();' +
  '</script><script src="/mkt-plan.js"></script></body></html>';
const svg = id => { const h = [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 360;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="hsl(' + h + ',35%,62%)"/><polygon points="40,170 160,70 280,170" fill="hsl(' + h + ',30%,38%)"/><rect x="70" y="170" width="180" height="50" fill="#f3f4f6"/><text x="12" y="28" font-family="Arial" font-size="20" fill="#fff">' + id + '</text></svg>'; };
const { chromium } = require('playwright');
const browser = await chromium.launch();
const pageSrc = fs.readFileSync(path.join(ROOT, 'mkt-plan.js'), 'utf8');
async function open(role, vp){
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2, isMobile: vp.m, hasTouch: vp.m });
  const page = await ctx.newPage(), errs = [], dialogs = [];
  page.on('pageerror', e => errs.push(String(e))); page.on('dialog', d => { dialogs.push(d.type()); d.dismiss(); });
  await page.route('**/*', async route => { const u = route.request().url();
    if (u.endsWith('/harness')) return route.fulfill({ contentType: 'text/html', body: harness(role) });
    if (u.endsWith('/mkt-plan.js')) return route.fulfill({ contentType: 'application/javascript', body: pageSrc });
    if (/files\.test\//.test(u)) return route.fulfill({ contentType: 'image/svg+xml', body: svg(u.split('/').pop().replace(/(_t)?\.svg.*$/, '')) });
    if (/\/\.netlify\/functions\/mkt-plan$/.test(u)) { const r = await endpoint(JSON.parse(route.request().postData() || '{}'), role); return route.fulfill({ contentType: 'application/json', body: JSON.stringify(r) }); }
    return route.fulfill({ status: 404, body: '' }); });
  await page.goto('http://crm.test/harness');
  await page.waitForFunction(() => window._gcMktPlan, null, { timeout: 8000 }).catch(() => {});
  return { ctx, page, errs, dialogs };
}
const go = async (page, sec, sel) => { await page.evaluate(s => window.__go(s), sec); await page.waitForSelector(sel, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(250); };
const metrics = page => page.evaluate(() => ({ txt: document.body.innerText, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
  navy: [].some.call(document.querySelectorAll('.mpl, .mpl *'), el => { const m = /rgb\((\d+), (\d+), (\d+)\)/.exec(getComputedStyle(el).backgroundColor); return m && +m[3] > 70 && +m[1] < 60 && +m[2] < 70 && +m[3] - +m[1] > 40; }) }));
const shot = async (page, name, sel) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true });
  if (sel) { const el = await page.$(sel); if (el) { await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(SHOTS, name + '.png') }); return; } }
  await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: !sel }); };

/* ── other staff: no sections ── */
console.log('roles');
{ const T = await open('staff', { w: 1440, h: 900, m: false }); await T.page.evaluate(() => window.__go('home')); await T.page.waitForTimeout(200);
  const secs = await T.page.evaluate(() => window._gcMktExt.SECS.map(x => x.id).join(','));
  ok(!/monthplan|mmview/.test(secs), 'other staff: no 📅 / 📸 sections', secs); await T.ctx.close(); }

/* ── the Marketing Manager (desktop): picks, edits, swaps, adds, sends; cannot approve; no ad card; no money ── */
console.log('marketing manager');
{ const T = await open('marketing', { w: 1440, h: 900, m: false }), page = T.page;
  await go(page, 'home', '#secs');
  const secs = await page.evaluate(() => window._gcMktExt.SECS.map(x => x.id).join(','));
  ok(/mmview/.test(secs) && /monthplan/.test(secs), 'Marketing Manager: 📸 Jobs & LSA leads + 📅 Monthly plan sections', secs);
  await go(page, 'monthplan', '.mpl-card');
  let m = await metrics(page);
  const nd = await page.evaluate(() => { const v = window._gcMktPlan.state().v; return { days: Object.keys(v.plan.days).length, opts: Object.values(v.plan.days).every(d => d.options.length >= 2 && d.options.length <= 3) }; });
  ok(nd.days === 31 && nd.opts, 'plan review: 31 days × 2–3 options', nd);
  ok(/📤 Send to admins|Pick option A/.test(m.txt) && !/✅ Approve month/.test(m.txt) && !/Ad budget by weekday/.test(m.txt), 'Marketing Manager: no ✅ Approve month, no ad card');
  ok(/Facebook not connected/.test(m.txt) && /Ready to post/.test(m.txt), 'Facebook not connected → says posts become a Ready-to-post To-Do / export');
  ok(!/\$\s?\d/.test(m.txt), 'Marketing Manager plan screen: no dollar amounts');
  /* pick option B on the first day */
  const d0 = '2027-01-01';
  const btnB = await page.$$('[data-a="mpl-pick"][data-d="' + d0 + '"]');
  if (btnB.length) await btnB[btnB.length - 1].click(); await page.waitForTimeout(300);
  let st = (await P.store()).months[M1].days[d0];
  ok(st.pick && st.pick === st.options[st.options.length - 1].id, 'Pick → the day\'s pick saved on the server', st.pick);
  /* edit the caption (a price is refused, a clean one saved) */
  await page.click('[data-a="mpl-edit"][data-k^="' + d0 + '"]').catch(async () => { await page.click('[data-a="mpl-edit"]'); }); await page.waitForSelector('#mpl-cap');
  await page.fill('#mpl-cap', 'Roof done for only $99 down!'); await page.click('[data-a="mpl-save"]'); await page.waitForTimeout(300);
  const t1 = await page.evaluate(() => (document.getElementById('mpl-toast') || {}).textContent || '');
  ok(/price|\$|offer/i.test(t1) && !/\$99/.test(JSON.stringify((await P.store()).months[M1].days[d0])), 'edit with a price → refused, shown in the page (no dialog)', t1);
  await page.fill('#mpl-cap', 'A finished roof in Bartlett. Clean lines and tidy edges.'); await page.click('[data-a="mpl-save"]'); await page.waitForTimeout(350);
  st = (await P.store()).months[M1].days[d0];
  ok(st.options.some(o => /Clean lines and tidy edges/.test(o.caption) && o.edited !== false), 'edit → the caption saved', st.options.map(o => o.caption));
  /* swap photo on day 2 option A to a different eligible photo */
  const d2 = '2027-01-02';
  await page.click('[data-a="mpl-swap"][data-d="' + d2 + '"]'); await page.waitForSelector('[data-a="mpl-sel"]', { timeout: 5000 }).catch(() => {});
  const before2 = JSON.stringify((await P.store()).months[M1].days[d2].options[0].photos.map(p => p.photoId));
  const cells = await page.$$eval('[data-a="mpl-sel"]', els => els.map(e => ({ id: e.getAttribute('data-id'), on: e.classList.contains('on') })));
  for (const c of cells.filter(c => c.on)) await page.click('[data-a="mpl-sel"][data-id="' + c.id + '"]');
  const pickId = (cells.find(c => !c.on && /ph_g1|ph_g2|ph_a1|ph_a3/.test(c.id)) || cells[0] || {}).id;
  if (pickId) await page.click('[data-a="mpl-sel"][data-id="' + pickId + '"]');
  await page.click('[data-a="mpl-swapsave"]').catch(() => {}); await page.waitForTimeout(350);
  const after2 = (await P.store()).months[M1].days[d2].options[0].photos.map(p => p.photoId);
  ok(pickId && after2.length === 1 && 'ph_' + after2[0] === pickId && JSON.stringify(after2) !== before2 || (pickId && after2.length === 1 && pickId.replace(/^ph_/, '') === after2[0]), '🔁 Swap photo → the new photo saved', { pickId, before2, after2 });
  /* delete a day (two taps), add own post for a future job */
  const d3 = '2027-01-03';
  await page.click('[data-a="mpl-del"][data-d="' + d3 + '"]'); const t3 = await page.textContent('[data-a="mpl-del"][data-d="' + d3 + '"]');
  ok(/Tap again/.test(t3) && !(await P.store()).months[M1].days[d3].deleted, '🗑 Delete day asks for a second tap first (no dialog)');
  await page.click('[data-a="mpl-del"][data-d="' + d3 + '"]'); await page.waitForTimeout(300);
  ok((await P.store()).months[M1].days[d3].deleted === true, 'second tap → the day is deleted (nothing posts that day)');
  const d4 = '2027-01-04';
  await page.click('[data-a="mpl-addopen"][data-d="' + d4 + '"]'); await page.waitForSelector('#mpl-acap');
  await page.fill('#mpl-acap', 'New roof going on in Germantown this month.'); await page.check('#mpl-afut'); await page.fill('#mpl-ajob', 'Kim roof (Germantown)'); await page.click('[data-a="mpl-addsave"]'); await page.waitForTimeout(350);
  st = (await P.store()).months[M1].days[d4];
  ok(st.options.some(o => o.kind === 'future' && /Germantown/.test(o.caption)), '➕ Add post for a future job → saved as a placeholder option', st.options.map(o => o.kind));
  ok(TODOS.some(t => /📷/.test(t.label || t.text || '') && JSON.stringify(t).includes('mm@grayco-cs.com')), 'the future-job post gives the Marketing Manager a 📷 To-Do', TODOS.map(t => t.label));
  /* pick A for the rest and send to the admins */
  await page.click('[data-a="mpl-pickall"]').catch(() => {}); await page.waitForTimeout(350);
  await page.click('[data-a="mpl-send"]'); await page.waitForTimeout(350);
  const pl = (await P.store()).months[M1];
  ok(pl.sentAt && !Object.values(pl.days).some(d => d.approved) && Object.keys(KV.gc_mkt_v1.posts).length === 0, '📤 Send to admins → sent, nothing approved, no post made', { sent: pl.sentAt, posts: Object.keys(KV.gc_mkt_v1.posts) });
  ok(TODOS.some(t => /mktplan_appr_/.test(t.id || '') && JSON.stringify(t).includes('owner1@grayco-cs.com')), 'the admins get a ✅ To-Do to approve', TODOS.map(t => t.id));
  m = await metrics(page);
  ok(m.sw <= m.cw + 1 && !m.navy, 'Marketing Manager desktop: no horizontal scroll, no navy', { sw: m.sw, cw: m.cw, navy: m.navy });
  /* the marketing view */
  await go(page, 'mmview', '.mpl-jobs');
  m = await metrics(page);
  ok(/Lost \(1\)/.test(m.txt) && /Active \(1\)/.test(m.txt) && /Finished \/ closed \(3\)/.test(m.txt), '📸 every job: active, finished, closed and lost', m.txt.match(/(All|Active|Finished \/ closed|Lost) \(\d+\)/g));
  const mv = await page.evaluate(() => ({ imgs: document.querySelectorAll('.mpl-jobs img').length, before: /Before/.test(document.querySelector('.mpl-jobs').innerText) }));
  ok(mv.imgs >= 8 && mv.before, 'photos shown for each job, before photos included', mv);
  ok(/Roof repair/.test(m.txt) && /Leak repair/.test(m.txt) && !/Web Person/.test(m.txt), 'Google LSA leads listed (website lead not)');
  ok(!/\$\s?\d/.test(m.txt) && !/18,?500|240,?000|42,?000|contract|invoice|payroll/i.test(m.txt.replace(/No contract amounts, invoices or pay are shown\./, '')), 'no money anywhere on the marketing view', m.txt.match(/\$\s?\d[\d,.]*/g));
  ok(!/Pat Example|Acme|Jordan Lee|Chris Caller|Dana Dialer|9015550111|123 Oak|900 Dock/.test(m.txt), 'no customer / caller names, phone numbers or house numbers');
  ok(!/Turn on|Turn off/.test(m.txt), 'the Marketing Manager cannot flip a job\'s marketing OK');
  const sa = await page.$('[data-a="mpl-star"][data-id="ph_a2"]'); if (sa) { await sa.click(); await page.waitForTimeout(350); }
  ok(KV.gc_mkt_v1.media.ph_a2 && KV.gc_mkt_v1.media.ph_a2.best === true, '☆ on a finished photo → ⭐ used for marketing (the Media library\'s ⭐ Best of)');
  ok(!(await page.$('[data-a="mpl-star"][data-id="ph_b1"]')), 'no ☆ button on a before photo');
  m = await metrics(page);
  ok(m.sw <= m.cw + 1 && !m.navy, 'marketing view desktop: no horizontal scroll, no navy');
  ok(T.errs.length === 0 && T.dialogs.length === 0, 'Marketing Manager: no page errors, no dialogs', { errs: T.errs, dialogs: T.dialogs });
  await T.ctx.close(); }

/* ── an admin: approves the month, sees the ad card; desktop + phone screenshots ── */
console.log('admin');
for (const vp of [{ n: 'desktop', w: 1440, h: 900, m: false }, { n: 'phone', w: 390, h: 844, m: true }]) {
  const T = await open('admin', vp), page = T.page;
  await go(page, 'monthplan', '.mpl-card');
  let m = await metrics(page);
  ok(/✅ Approve month/.test(m.txt) && /Ad budget by weekday/.test(m.txt) && /Raise LSA Tue\/Wed to \$\d+\.\d\d, lower Sun to \$\d+\.\d\d/.test(m.txt), vp.n + ': admin sees ✅ Approve month and the ad card "Raise LSA Tue/Wed … lower Sun …"', m.txt.match(/Raise[^\n]*/));
  ok(/waiting for ✅/.test(m.txt) && /Nothing changes without ✅/.test(m.txt), vp.n + ': the ad card waits for ✅');
  ok(m.sw <= m.cw + 1 && !m.navy, vp.n + ': plan review — no horizontal page scroll, no navy', { sw: m.sw, cw: m.cw, navy: m.navy });
  await shot(page, 'plan_review_' + vp.n, null);
  await shot(page, 'ad_card_' + vp.n, '.mpl-ad');
  if (vp.n === 'desktop') {
    /* ✅ Apply: two taps, not connected → numbers by hand; nothing applied before */
    const card0 = Object.values(KV.gc_mkt_plan.ads.sugs).find(c => c.status === 'waiting');
    await page.click('[data-a="mpl-adapply"]'); const ta = await page.textContent('[data-a="mpl-adapply"]');
    ok(/Tap again/.test(ta) && KV.gc_mkt_plan.ads.sugs[card0.id].status === 'waiting', 'ad ✅ Apply: first tap only asks again — nothing applied');
    /* approve the month: two taps */
    const posts0 = Object.keys(KV.gc_mkt_v1.posts).length;
    await page.click('[data-a="mpl-approve"]'); const tp = await page.textContent('[data-a="mpl-approve"]');
    ok(/Tap again/.test(tp) && Object.keys(KV.gc_mkt_v1.posts).length === posts0, '✅ Approve month: first tap asks again — no posts yet');
    await page.click('[data-a="mpl-approve"]'); await page.waitForTimeout(500);
    const posts = Object.values(KV.gc_mkt_v1.posts), pl = (await P.store()).months[M1];
    ok(posts.length >= 20 && posts.every(p => p.status === 'approved' && /^mp_2027/.test(p.id) && p.networks.join() === 'facebook') && !posts.some(p => p.id === 'mp_20270103'), 'second tap → approved posts made for the picked days (deleted day skipped)', posts.length);
    ok(!posts.some(p => p.id === 'mp_20270104' && /Germantown this month/.test(p.caption)) || posts.find(p => p.id === 'mp_20270104').photoRef, 'a future-job placeholder without a photo is not posted');
    ok(pl.status === 'approved' || pl.status === 'changed', 'plan marked approved', pl.status);
    await page.waitForTimeout(300); await go(page, 'monthplan', '.mpl-card');
  }
  await go(page, 'mmview', '.mpl-jobs');
  m = await metrics(page);
  ok(/Turn on|Turn off/.test(m.txt), vp.n + ': an admin can flip a job\'s marketing OK');
  ok(m.sw <= m.cw + 1 && !m.navy, vp.n + ': marketing view — no horizontal page scroll, no navy');
  await shot(page, 'marketing_view_' + vp.n, null);
  ok(T.errs.length === 0 && T.dialogs.length === 0, vp.n + ': no page errors, no dialogs', { errs: T.errs, dialogs: T.dialogs });
  await T.ctx.close();
}
await browser.close();

/* ── the patch script: idempotent on a copy of index.html ── */
console.log('patch');
{ const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mktplan-')); fs.mkdirSync(path.join(tmp, 'tools')); fs.mkdirSync(path.join(tmp, 'netlify', 'functions', '_lib'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(tmp, 'index.html')); fs.copyFileSync(path.join(ROOT, 'tools', 'patch_MKTPLAN.py'), path.join(tmp, 'tools', 'patch_MKTPLAN.py'));
  fs.copyFileSync(path.join(SRC, '_lib', 'automations.js'), path.join(tmp, 'netlify', 'functions', '_lib', 'automations.js'));
  const run = () => execFileSync('python3', [path.join(tmp, 'tools', 'patch_MKTPLAN.py')], { cwd: tmp, encoding: 'utf8' });
  run(); const h1 = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8'); const out2 = run(); const h2 = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8');
  ok(h1 === h2 && /already patched/.test(out2), 'patch_MKTPLAN.py: a second run changes nothing', out2);
  ok((h1.match(/<script src="mkt-plan\.js" defer><\/script>/g) || []).length === 1, 'index.html loads mkt-plan.js once');
  const ab = h1.split('/* AUTOREG-BEGIN */')[1].split('/* AUTOREG-END */')[0], aj = fs.readFileSync(path.join(SRC, '_lib', 'automations.js'), 'utf8');
  ok(ab.includes("'mkt_monthplan'") && ab.trim() === aj.trim(), 'index.html carries _lib/automations.js word for word (AUTOREG)');
  fs.rmSync(tmp, { recursive: true, force: true }); }

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
