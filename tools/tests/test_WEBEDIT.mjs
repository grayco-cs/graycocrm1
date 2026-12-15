// test_WEBEDIT.mjs <build-dir> — patch WEBEDIT: 📣 Marketing → 🌐 Website (edit the website's pages, push live).
// Made-up data, a fake cloud and a fake website; nothing live is read or written.
//   S. the server (site-edit.js): every call to the website is signed (HMAC of "<ts>.<body>" with SITE_EDIT_KEY); admins
//      push and undo; the Marketing Manager saves drafts but "push" is refused and "ask" makes ONE ✅ Approvals card for the
//      admins (handler webedit.js); approving the card pushes; a PM / the office are refused; no key → a clear message.
//   A. an admin (desk): the "🌐 Website pages" card on the Marketing home → the page list → Bartlett: change the headline,
//      add a question → 💾 Save draft (the draft that reaches the website has the new words) → 👁 Preview opens the page →
//      🚀 Push live → "↩ Undo last push" needs a second tap.
//   B. the Marketing Manager (390 px): edits the home page numbers, saves, "📨 Ask an admin to push"; no sideways scroll.
//   C. a PM (desk): no card. No page errors, no alert / confirm / prompt dialogs anywhere.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_WEBEDIT.mjs <dir with index.html>
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };

/* ══ S. the server ══ */
console.log('S. site-edit.js: who may do what; signed calls');
const KEY = 'test-key-'.repeat(5);
process.env.SITE_EDIT_KEY = KEY;
const SE = require(path.join(build, 'netlify/functions/site-edit.js'));
const WE = require(path.join(build, 'netlify/functions/_lib/webedit.js'));
const SENT = [], CARDS = [];
const site = async (url, o) => {
  const ts = o.headers['x-gc-ts'], sig = o.headers['x-gc-sig'];
  const good = crypto.createHmac('sha256', KEY).update(ts + '.' + o.body).digest('hex') === sig;
  const b = JSON.parse(o.body); SENT.push({ url, op: b.op, good, b });
  if (!good) return new Response(JSON.stringify({ ok: false, error: 'Not signed' }), { status: 401 });
  if (b.op === 'list') return new Response(JSON.stringify({ ok: true, pages: [], home: {}, live: {}, history: [] }));
  if (b.op === 'publish') return new Response(JSON.stringify({ ok: true, deploying: true, deployStarted: true, version: 'v1' }));
  return new Response(JSON.stringify({ ok: true }));
};
const ev = body => ({ httpMethod: 'POST', headers: { authorization: 'Bearer x' }, body: JSON.stringify(body) });
const as = w => ({ staff: async () => Object.assign({ ok: true, email: 'p@example.test', name: 'P' }, w), fetch: site, addCard: async c => { CARDS.push(c); return { ok: true, key: c.key }; } });
const ADMIN_W = { role: 'admin', admin: true }, MM_W = { role: 'marketing', marketing: true }, PM_W = { role: 'staff' }, OFF_W = { role: 'staff', office: true };
let r = await SE.handle(ev({ op: 'list' }), as(ADMIN_W)); let j = JSON.parse(r.body);
ok(r.statusCode === 200 && j.can.push === true && SENT[0].good && SENT[0].url === 'https://grayco-cs.com/.netlify/functions/site-pages', 'admin: list goes to the website, signed; can push', { s: r.statusCode, j, sent: SENT[0] });
r = await SE.handle(ev({ op: 'draft', slug: 'bartlett', fields: { h1: 'New' } }), as(MM_W));
ok(r.statusCode === 200 && SENT.at(-1).op === 'draft' && SENT.at(-1).b.by === 'P', 'Marketing Manager: saves a draft (signed, with who saved it)');
const n0 = SENT.length; r = await SE.handle(ev({ op: 'publish' }), as(MM_W));
ok(r.statusCode === 403 && SENT.length === n0, 'Marketing Manager: push live refused, nothing sent to the website', r.body);
r = await SE.handle(ev({ op: 'ask', pages: ['Bartlett, TN'] }), as(MM_W));
ok(r.statusCode === 200 && CARDS.length === 1 && CARDS[0].handler === 'webedit.js' && CARDS[0].roles[0] === 'admin' && /Bartlett/.test(CARDS[0].sub), 'Marketing Manager: "ask" = one ✅ Approvals card for the admins', CARDS[0]);
for (const [nm, w] of [['PM', PM_W], ['office', OFF_W]]) { const k = SENT.length; r = await SE.handle(ev({ op: 'list' }), as(w)); ok(r.statusCode === 403 && SENT.length === k, nm + ': refused, nothing sent'); }
r = await SE.handle(ev({ op: 'publish' }), as(ADMIN_W)); j = JSON.parse(r.body);
ok(r.statusCode === 200 && j.deploying && SENT.at(-1).op === 'publish', 'admin: push live');
const h = await WE.onInboxDecision(CARDS[0], 'approved', { name: 'Admin A', email: 'a@example.test' }, { fetch: site });
ok(h.ok && SENT.at(-1).op === 'publish' && /approved/.test(SENT.at(-1).b.by), 'approving the card pushes (by "… (approved)")', h);
r = await SE.handle(ev({ op: 'upload', type: 'image/jpeg', data: 'AAAA', name: 'kitchen.jpg' }), as(MM_W));
ok(r.statusCode === 200 && SENT.at(-1).op === 'upload' && SENT.at(-1).good && SENT.at(-1).b.type === 'image/jpeg', 'Marketing Manager: a job photo upload goes to the website, signed');
const k3 = SENT.length; r = await SE.handle(ev({ op: 'upload', type: 'text/html', data: 'PGh0bWw+' }), as(MM_W));
ok(r.statusCode === 400 && SENT.length === k3, 'a file that is not a photo is refused here');
const AI = require(path.join(build, 'netlify/functions/_lib/apprinbox.js'));
const byR = { admin: ['a@example.test'], office: ['o@example.test'] }, c24 = CARDS[0];
ok(AI.routeCard(c24, byR, Date.now()).join() === 'a@example.test' && AI.routeCard(c24, byR, Date.now() + 25 * 3600e3).join() === 'a@example.test,o@example.test', 'the ask card: admins first, the office too after 24 hours');
const k2 = SENT.length; const h2 = await WE.onInboxDecision(CARDS[0], 'rejected', {}, { fetch: site });
ok(h2.ok && SENT.length === k2, 'rejecting the card pushes nothing');
delete process.env.SITE_EDIT_KEY; r = await SE.handle(ev({ op: 'list' }), as(ADMIN_W));
ok(r.statusCode === 503 && /SITE_EDIT_KEY/.test(r.body), 'no key → a clear "not switched on yet" message', r.body);

/* ══ A–C. the page ══ */
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/webedit';
fs.mkdirSync(SHOTS, { recursive: true });
const H = await import(pathToFileURL(HARNESS).href), sleep = H.sleep;
const until = async (fn, ms = 30000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch (e) {} await sleep(300); } return false; };
const acct = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADMIN = acct('u-wesley'), PM = acct('u-pm'), MM = 'mm.tester@example.test';
H.ACCOUNTS[MM] = { id: 'u-mmtest', name: 'Test Marketing', role: 'staff' };
H.resetCloud();
H.cset('projects', []); H.cset('users', [{ id: 'u1', name: H.ACCOUNTS[ADMIN].name, email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
['leads', 'customers', 'schedule', 'estimates', 'expenses', 'punch', 'projectDocs', 'vendors', 'subs', 'invs'].forEach(k => H.cset(k, []));
H.cset('gc_mkt_v1', { cfg: {} });
H.onFn('soc', ({ body }) => { const b = body || {}; if (b.op === 'mm_boot') return { ok: true, role: 'marketing', name: 'Test Marketing', stage: 1, mm: {} }; if (b.op === 'mm_kv_read') return { ok: true, value: H.cget(String(b.key)) || null }; if (b.op === 'mm_kv_write') { H.cset(String(b.key), b.value); return { ok: true }; } if (b.op === 'mm_jobs') return { ok: true, jobs: [], photos: [] }; return { ok: true, items: [], rows: [], list: [] }; });
/* the fake website behind site-edit */
const FAKE = { drafts: {}, home: null, live: { version: '', at: '', by: '' }, hist: [], calls: [] };
const PAGES = [{ slug: 'water-damage-restoration', kind: 'service', label: 'Water damage restoration', defaults: { title: 'Water T', desc: 'D', kicker: 'K', h1: 'Water H1', intro: 'I', bullets: [['a', 'b']], steps: [['s', 't']], faqs: [['q', 'a']] } },
  { slug: 'bartlett', kind: 'town', label: 'Bartlett, TN', defaults: { title: 'Bartlett T', desc: 'D', h1: 'Your Bartlett contractor', intro: 'I' } }];
let WHO = 'admin';
H.onFn('site-edit', ({ body }) => {
  const b = body || {}; FAKE.calls.push(b);
  if (b.op === 'list') return { ok: true, site: 'https://grayco-cs.com', can: { push: WHO === 'admin', mm: WHO !== 'admin' },
    pages: PAGES.map(p => Object.assign({ url: 'https://grayco-cs.com/' + p.slug, live: null, draft: FAKE.drafts[p.slug] || null }, p)),
    home: { current: { top: { kicker: 'K', line1: 'We build it.', line2: 'We restore it.', desc: 'D', cta: 'Get an estimate' }, tiles: [], stats: [{ num: '100+', label: 'Projects Completed' }] }, draft: FAKE.home },
    work: { current: [{ id: 'w1', cat: 'water-damage-restoration', kind: 'photo', photos: [['/img/water-kitchen.jpg', 'a']], title: 'Old photo', note: '', at: '2026-12-15' }], draft: FAKE.work || null, by: '',
      cats: [{ slug: 'water-damage-restoration', label: 'Water damage restoration' }, { slug: 'fire-damage-restoration', label: 'Fire damage restoration' }] },
    projects: { current: [{ title: 'Old job', cat: 'Commercial', type: '', sqft: '', dur: '', desc: 'x', photos: ['https://res.cloudinary.com/x/a.jpg'], video: '' }], draft: FAKE.projects || null, cats: ['Commercial', 'Residential', 'Restoration', 'Specialty'], stages: ['Beginning', 'Middle', 'End'] },
    sections: { schema: { news: { l: 'News & on the job', list: 12, f: { tag: ['Tag', 't', 60], title: ['Title', 't', 120], text: ['Text', 'x', 600], image: ['Photo', 'i'], link: ['Link', 't', 300] } }, alerts: { l: '📣 Website alerts', list: 10, f: { text: ['Alert text', 't', 160], start: ['Start (date)', 'd'], end: ['End (date)', 'd'], link: ['Link', 't', 300], linkLabel: ['Link words', 't', 30] } }, cta: { l: 'Call to action band', f: { heading: ['Heading', 't', 100], text: ['Text', 'x', 300], button: ['Button', 't', 40] } } },
      current: { alerts: [], news: [{ tag: 'On the job', title: 'Old news', text: 't', image: '', link: '' }], cta: { heading: 'Ready?', text: 'x', button: 'Go' } }, draft: FAKE.sections || null },
    live: Object.assign({ built: FAKE.live.version, isLive: true }, FAKE.live), history: FAKE.hist, setup: { buildHook: true } };
  if (b.op === 'upload') return { ok: true, url: '/.netlify/functions/media?id=crm-t' + FAKE.calls.length };
  if (b.op === 'draft') { if (b.slug === '_projects') { FAKE.projects = (b.fields || {}).reset ? null : b.fields.items; return { ok: true }; } if (b.slug === '_sections') { FAKE.sections = Object.assign({}, FAKE.sections || {}, { [b.fields.name]: b.fields.value }); return { ok: true }; } if (b.slug === '_work') { FAKE.work = (b.fields || {}).reset ? null : b.fields.items; return { ok: true }; } if (b.slug === 'home') FAKE.home = b.fields; else FAKE.drafts[b.slug] = b.fields; return { ok: true }; }
  if (b.op === 'preview') return { ok: true, html: '<!doctype html><title>Preview</title><h1>' + String((b.fields || {}).h1 || '').replace(/</g, '') + '</h1>' };
  if (b.op === 'publish') { FAKE.live = { version: 'v' + (FAKE.hist.length + 1), at: new Date().toISOString(), by: 'Admin' }; FAKE.hist.push({ version: FAKE.live.version }); FAKE.drafts = {}; FAKE.home = null; return { ok: true, deploying: true, deployStarted: true }; }
  if (b.op === 'undo') return { ok: true, deploying: true };
  if (b.op === 'ask') return { ok: true, asked: true };
  return { ok: false, error: 'unknown' };
});
const OPEN = [];
const MMSTAFF = { email: MM, name: 'Test Marketing', role: 'staff', active: false, profile: 'marketing', mkt_active: true };
async function launch(name, email, o = {}){
  let c, t = 0; for (;;) { try { c = await H.computer(name, Object.assign({ build }, o)); break; } catch (e) { if (++t > 3) throw e; await sleep(3000); } }
  OPEN.push(c);
  if (email === MM) await c.ctx.route(u => /\/rest\/v1\/gc_staff/.test(u), async r => {
    const u = new URL(r.request().url()), e = decodeURIComponent((u.searchParams.get('email') || '').replace(/^eq\./, ''));
    const row = e === MM ? [MMSTAFF] : (H.ACCOUNTS[e] ? [{ email: e, name: H.ACCOUNTS[e].name, role: H.ACCOUNTS[e].role, active: true, profile: '' }] : []);
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(row) });
  });
  ok(await H.signIn(c, email, 60000), name + ' signs in');
  await until(() => c.page().evaluate(() => !!(window._gcMktExt && window._gcWebEdit && window._gcMktExt.VIEWS.home)), 90000);
  return c;
}
async function mktHome(c){
  const p = c.page();
  await until(() => p.evaluate(() => { if (document.querySelector('.gmt') && window._gcMktExt.UI.root && window._gcMktExt.UI.root.isConnected) return true; try { window._setView('marketing'); } catch (e) {} return false; }), 60000);
  await p.evaluate(() => { try { if (window._gcMktExt.UI.sec !== 'home') window._gcMkt.go('home'); } catch (e) {} });
  await until(() => p.evaluate(() => window._gcMktExt.UI.sec === 'home' && !!document.querySelector('.gmt-body')), 20000);
  await sleep(1000);
}
const click = (c, sel) => c.page().evaluate(sel => { const e = document.querySelector(sel); if (!e) return false; e.click(); return true; }, sel);
const msg = c => c.page().evaluate(() => { const m = document.querySelector('#gc-web-sheet .msg'); return m ? m.textContent : ''; });
const last = op => [...FAKE.calls].reverse().find(x => x.op === op);
try {
  console.log('A. admin (desk)');
  const ad = await launch('Admin', ADMIN);
  await mktHome(ad);
  ok(await until(() => ad.page().evaluate(() => !!document.querySelector('.gmt [data-web-card]')), 20000), 'admin: the "🌐 Website pages" card on the Marketing home');
  await ad.page().screenshot({ path: path.join(SHOTS, 'webedit_admin_card.png') });
  await click(ad, '.gmt [data-web="open"]');
  ok(await until(() => ad.page().evaluate(() => document.querySelectorAll('#gc-web-sheet [data-web="page"]').length === 8), 10000), 'the list: home + job photos + recent projects + 3 sections + 1 service + 1 town');
  await ad.page().screenshot({ path: path.join(SHOTS, 'webedit_admin_list.png') });
  await click(ad, '#gc-web-sheet [data-slug="bartlett"]');
  await until(() => ad.page().evaluate(() => !!document.querySelector('#gc-web-sheet [data-wf="h1"]')), 5000);
  const tf = await ad.page().evaluate(() => [...document.querySelectorAll('#gc-web-sheet [data-wf]')].map(e => e.getAttribute('data-wf')));
  ok(tf.includes('h1') && tf.includes('title') && !tf.includes('bullets') && !tf.includes('kicker'), 'a town page shows its own fields (no service-only lists)', tf);
  await ad.page().fill('#gc-web-sheet [data-wf="h1"]', 'Bartlett contractor on Broadway Road');
  await click(ad, '#gc-web-sheet [data-web="add"][data-k="faqs"]'); await sleep(200);
  await ad.page().fill('#gc-web-sheet [data-wf="faqs"][data-r="0"][data-c="0"]', 'Are you local?');
  await ad.page().fill('#gc-web-sheet [data-wf="faqs"][data-r="0"][data-c="1"]', 'Yes, our office is in Bartlett.');
  await ad.page().screenshot({ path: path.join(SHOTS, 'webedit_admin_edit.png') });
  await click(ad, '#gc-web-sheet [data-web="save"]');
  await until(() => !!last('draft'), 5000);
  const dr = last('draft');
  ok(dr && dr.slug === 'bartlett' && dr.fields.h1 === 'Bartlett contractor on Broadway Road' && dr.fields.faqs[0][0] === 'Are you local?', '💾 Save draft sends the new words', dr);
  ok(/Saved as a draft/.test(await until(() => msg(ad), 5000) || ''), 'says "Saved as a draft — not live yet"');
  await click(ad, '#gc-web-sheet [data-slug="bartlett"]'); await sleep(300);
  const popup = ad.ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null);
  await click(ad, '#gc-web-sheet [data-web="preview"]');
  const pg = await popup; let ptxt = ''; if (pg) { await sleep(800); ptxt = await pg.evaluate(() => document.body.innerText).catch(() => ''); await pg.close(); }
  ok(/Broadway Road/.test(ptxt), '👁 Preview opens the page with the new headline', ptxt);
  await click(ad, '#gc-web-sheet [data-web="back"]'); await sleep(300);
  ok(await ad.page().evaluate(() => /Push live \(1\)/.test(document.querySelector('#gc-web-sheet [data-web="push"]').textContent)), '🚀 Push live (1) on the list');
  await click(ad, '#gc-web-sheet [data-web="push"]');
  ok(await until(() => last('publish'), 5000) && /Pushed/.test(await until(async () => { const m = await msg(ad); return /Pushed/.test(m) ? m : ''; }, 5000) || ''), '🚀 Push live: pushed, "live in about 2 minutes"');
  await ad.page().screenshot({ path: path.join(SHOTS, 'webedit_admin_pushed.png') });
  await click(ad, '#gc-web-sheet [data-web="undo"]'); await sleep(300);
  ok(!last('undo') && /again/.test(await msg(ad)), '↩ Undo needs a second tap (first tap only asks)');
  await click(ad, '#gc-web-sheet [data-web="undo"]');
  ok(await until(() => last('undo'), 5000), '↩ second tap undoes');
  ok(!ad.dialogs.length && !ad.errs.length, 'admin: no dialogs, no page errors', { d: ad.dialogs, e: ad.errs.slice(0, 3) });

  console.log('B. Marketing Manager (390 px)');
  WHO = 'mm';
  const mm = await launch('Marketing Manager', MM, { mobile: true });
  await mktHome(mm);
  ok(await until(() => mm.page().evaluate(() => !!document.querySelector('.gmt [data-web-card]')), 20000), 'the Marketing Manager sees the card');
  await click(mm, '.gmt [data-web="open"]');
  await until(() => mm.page().evaluate(() => !!document.querySelector('#gc-web-sheet [data-slug="home"]')), 10000);
  await click(mm, '#gc-web-sheet [data-slug="home"]');
  if (!await until(() => mm.page().evaluate(() => !!document.querySelector('#gc-web-sheet [data-wf="stat"]')), 8000)) console.log('  (diag) sheet:', await mm.page().evaluate(() => { const e = document.getElementById('gc-web-sheet'); return e ? e.innerText.slice(0, 400) : 'no sheet'; }), mm.errs.slice(0, 3));
  await mm.page().fill('#gc-web-sheet [data-wf="stat"][data-r="0"][data-c="num"]', '120+');
  await mm.page().screenshot({ path: path.join(SHOTS, 'webedit_mm_390_home.png') });
  await click(mm, '#gc-web-sheet [data-web="save"]');
  await until(() => last('draft') && last('draft').slug === 'home', 5000);
  ok(last('draft').fields.stats[0].num === '120+' && last('draft').fields.top.line1 === 'We build it.', 'home draft: numbers changed, headline kept');
  await until(() => mm.page().evaluate(() => !!document.querySelector('#gc-web-sheet [data-web="push"]')), 5000);
  ok(await mm.page().evaluate(() => /Ask an admin/.test(document.querySelector('#gc-web-sheet [data-web="push"]').textContent)) &&
    await mm.page().evaluate(() => !document.querySelector('#gc-web-sheet [data-web="undo"]')), 'Marketing Manager: "📨 Ask an admin to push", no Undo');
  await click(mm, '#gc-web-sheet [data-web="push"]');
  ok(await until(() => last('ask'), 5000), 'asking sends one request');
  // 📸 Job photos: Fire → ＋ Before / after → two photos from the phone → title → Add → archive an old water photo → Save draft
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVQI12P8z8DAwMDAxMDAwMDAAAANHQEDK+mmyAAAAABJRU5ErkJggg==', 'base64');
  await click(mm, '#gc-web-sheet [data-web="back"]');
  await until(() => mm.page().evaluate(() => !!document.querySelector('#gc-web-sheet [data-slug="_work"]')), 8000);
  await click(mm, '#gc-web-sheet [data-slug="_work"]');
  await until(() => mm.page().evaluate(() => !!document.querySelector('#gc-web-sheet [data-web="wcat"]')), 5000);
  await click(mm, '#gc-web-sheet [data-web="wcat"][data-cat="fire-damage-restoration"]');
  await click(mm, '#gc-web-sheet [data-web="wadd"][data-kind="pair"]');
  await until(() => mm.page().evaluate(() => document.querySelectorAll('#gc-web-sheet [data-wfile]').length === 2), 5000);
  await mm.page().setInputFiles('#gc-web-sheet [data-wfile="0"]', { name: 'before.png', mimeType: 'image/png', buffer: png });
  await until(() => mm.page().evaluate(() => document.querySelectorAll('#gc-web-sheet [data-wfile]').length === 2 && !/Uploading/.test(document.getElementById('gc-web-sheet').innerText)), 8000); await sleep(300);
  await mm.page().setInputFiles('#gc-web-sheet [data-wfile="1"]', { name: 'after.png', mimeType: 'image/png', buffer: png });
  const upOk = await until(() => mm.page().evaluate(() => { const b = document.querySelector('#gc-web-sheet [data-web="wok"]'); return b && !b.disabled; }), 8000);
  ok(upOk && FAKE.calls.filter(x => x.op === 'upload').length === 2 && FAKE.calls.filter(x => x.op === 'upload').every(x => x.type === 'image/jpeg' && x.data.length > 20), 'two photos shrunk to JPEG and uploaded');
  await mm.page().fill('#gc-web-sheet [data-wf="at"]', 'Garage caved in by fire');
  await mm.page().fill('#gc-web-sheet [data-wf="an"]', 'Made safe, cleared and rebuilt.');
  await mm.page().screenshot({ path: path.join(SHOTS, 'webedit_mm_390_jobphoto_add.png') });
  await click(mm, '#gc-web-sheet [data-web="wok"]');
  await click(mm, '#gc-web-sheet [data-web="wcat"][data-cat="water-damage-restoration"]');
  await click(mm, '#gc-web-sheet [data-web="warch"][data-id="w1"]');
  await click(mm, '#gc-web-sheet [data-web="save"]');
  await until(() => last('draft') && last('draft').slug === '_work', 5000);
  const its = (last('draft') || {}).fields ? last('draft').fields.items : [];
  const pr = its.find(x => x.kind === 'pair');
  ok(its.length === 2 && pr && pr.cat === 'fire-damage-restoration' && pr.photos.length === 2 && pr.photos.every(x => /media\?id=crm-t/.test(x[0])) && pr.title === 'Garage caved in by fire' && its.find(x => x.id === 'w1').archived === true,
    'job photos draft: a fire before / after added, the old water photo archived (kept)', its);
  await until(() => mm.page().evaluate(() => /Job photos/.test(document.getElementById('gc-web-sheet').innerText)), 5000);
  await mm.page().screenshot({ path: path.join(SHOTS, 'webedit_mm_390_jobphoto_saved.png') });
  // 🏗 Recent projects: New project → title → 3 photos → Beginning / Middle / End → Done → Save draft
  await click(mm, '#gc-web-sheet [data-web="back"]');
  await until(() => mm.page().evaluate(() => !!document.querySelector('#gc-web-sheet [data-slug="_projects"]')), 8000);
  await click(mm, '#gc-web-sheet [data-slug="_projects"]');
  await click(mm, '#gc-web-sheet [data-web="pnew"]');
  await until(() => mm.page().evaluate(() => !!document.querySelector('#gc-web-sheet [data-pfile]')), 5000);
  await mm.page().fill('#gc-web-sheet [data-pf="title"]', 'Kitchen fire, start to finish');
  await mm.page().selectOption('#gc-web-sheet [data-pf="cat"]', 'Restoration');
  await mm.page().setInputFiles('#gc-web-sheet [data-pfile]', [1, 2, 3].map(n => ({ name: 'p' + n + '.png', mimeType: 'image/png', buffer: png })));
  const three = await until(() => mm.page().evaluate(() => document.querySelectorAll('#gc-web-sheet [data-pst]').length === 3 && !/Uploading/.test(document.getElementById('gc-web-sheet').innerText)), 10000);
  ok(three, 'three project photos uploaded');
  for (const [i, v] of [[0, 'Beginning'], [1, 'Middle'], [2, 'End']]) await mm.page().selectOption('#gc-web-sheet [data-pst="' + i + '"]', v);
  await mm.page().screenshot({ path: path.join(SHOTS, 'webedit_mm_390_project.png') });
  await click(mm, '#gc-web-sheet [data-web="pdone"]');
  await click(mm, '#gc-web-sheet [data-web="parch"][data-i="1"]');
  await click(mm, '#gc-web-sheet [data-web="save"]');
  await until(() => last('draft') && last('draft').slug === '_projects', 5000);
  const pjs = ((last('draft') || {}).fields || {}).items || [];
  ok(pjs.length === 2 && pjs[0].title === 'Kitchen fire, start to finish' && pjs[0].photos.length === 3 && pjs[0].stages.join() === 'Beginning,Middle,End' && pjs[1].hidden === true, 'projects draft: new start-to-finish job on top, old one archived (kept)', pjs);
  // 📰 a home section: News → ＋ Add one → title → Save draft
  await click(mm, '#gc-web-sheet [data-web="back"]');
  await until(() => mm.page().evaluate(() => !!document.querySelector('#gc-web-sheet [data-slug="sec:news"]')), 8000);
  await click(mm, '#gc-web-sheet [data-slug="sec:news"]');
  await click(mm, '#gc-web-sheet [data-web="sadd"]');
  await mm.page().fill('#gc-web-sheet [data-sf="title"][data-r="1"]', 'New roof in Bartlett');
  await click(mm, '#gc-web-sheet [data-web="sup"][data-r="1"]');
  await click(mm, '#gc-web-sheet [data-web="save"]');
  await until(() => last('draft') && last('draft').slug === '_sections', 5000);
  const sd = (last('draft') || {}).fields || {};
  ok(sd.name === 'news' && sd.value.length === 2 && sd.value[0].title === 'New roof in Bartlett' && sd.value[1].title === 'Old news', 'news section draft: added and moved to the top', sd);
  // 📣 an alert from the season's suggestions, with dates
  await click(mm, '#gc-web-sheet [data-web="back"]');
  await until(() => mm.page().evaluate(() => !!document.querySelector('#gc-web-sheet [data-slug="sec:alerts"]')), 8000);
  await click(mm, '#gc-web-sheet [data-slug="sec:alerts"]');
  await click(mm, '#gc-web-sheet [data-web="ssug"][data-i="0"]');
  await mm.page().fill('#gc-web-sheet [data-sf="end"][data-r="0"]', '2027-03-01');
  await mm.page().screenshot({ path: path.join(SHOTS, 'webedit_mm_390_alert.png') });
  await click(mm, '#gc-web-sheet [data-web="save"]');
  await until(() => last('draft') && last('draft').fields && last('draft').fields.name === 'alerts', 5000);
  const al = ((last('draft') || {}).fields || {}).value || [];
  ok(al.length === 1 && al[0].text.length > 10 && /^\d{4}-\d\d-\d\d$/.test(al[0].start) && al[0].end === '2027-03-01', 'alert from a suggestion, dates set', al);
  await until(() => mm.page().evaluate(() => /Recent projects/.test(document.getElementById('gc-web-sheet').innerText) && /News/.test(document.getElementById('gc-web-sheet').innerText)), 5000);
  await mm.page().screenshot({ path: path.join(SHOTS, 'webedit_mm_390_sections.png') });
  const wide = await mm.page().evaluate(() => { const p = document.querySelector('#gc-web-sheet .wp'); return { doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, sheet: p ? p.scrollWidth - p.clientWidth : 0 }; });
  ok(wide.doc <= 0 && wide.sheet <= 0, '390 px: no sideways scroll', wide);
  await mm.page().screenshot({ path: path.join(SHOTS, 'webedit_mm_390_asked.png') });
  ok(!mm.dialogs.length && !mm.errs.length, 'Marketing Manager: no dialogs, no page errors', { d: mm.dialogs, e: mm.errs.slice(0, 3) });

  console.log('C. PM (desk)');
  const pm = await launch('PM', PM);
  await mktHome(pm); await sleep(1200);
  await pm.page().evaluate(() => window._gcWebEdit.open()); await sleep(300);
  ok(await pm.page().evaluate(() => !document.querySelector('.gmt [data-web-card]') && !document.getElementById('gc-web-sheet')), 'PM: no card, open() does nothing');
  ok(!pm.errs.length, 'PM: no page errors', pm.errs.slice(0, 3));
} catch (e) { fail++; console.log('  ✗ FAIL the test stopped: ' + (e && e.stack || e)); }
for (const c of OPEN) { try { await c.ctx.close(); } catch (e) {} }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
