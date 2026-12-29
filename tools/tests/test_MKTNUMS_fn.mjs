// test_MKTNUMS_fn.mjs [worktree] — owner 12/28, a picture of Approvals > "Marketing, the week of 2026-12-28": a burst-pipe post said "Call us at (901)
// 585-0944 if you need a hand.", its link went to the roofing page. "all marketing should be sending our 585 number for during business hours and our
// 582 number for texting and emergencies". Made-up data; every outside call is caught here.
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import vm from 'vm'; const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..')), SRC = path.join(ROOT, 'netlify', 'functions'), L = f => require(path.join(SRC, '_lib', f));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test-key', AYRSHARE_API_KEY: 'ay-test', RESEND_API_KEY: 're-test' });
['META_PAGE_ID', 'META_PAGE_TOKEN', 'META_IG_USER_ID', 'ANTHROPIC_API_KEY', 'GBP_ACCOUNT_ID', 'AUTOMATION_PAUSE_OFF', 'APPROVED_POST_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const tryit = async (m, f) => { try { await f(); } catch (e) { ok(false, m + ' (stopped)', String(e && e.message).slice(0, 200)); } };
const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const NORMAL = 'Call our office at (901) 585-0944 during business hours, or text (901) 582-8255 any time.', EMERG = 'Emergency? Call or text (901) 582-8255, day or night. Office: (901) 585-0944, business hours.';
/* what is wrong with a text: '' = nothing. need = 'pair' (both numbers), 'emerg' (both, 582 first) or nothing (no number is fine too) */
const wrong = (t, need) => {
  t = String(t || '').replace(/<[^>]+>/g, '\n').replace(/(tel:)?\+1901\d{7}/g, ''); const nums = t.match(/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/g) || [], d = nums.map(x => x.replace(/\D/g, '').slice(-10));
  if (d.some(x => x !== '9015850944' && x !== '9015828255')) return 'another number';
  if (/585.?0944/.test(t) && t.split(/[.!?,·\n]+\s*/).some(c => /585.?0944/.test(c) && /24\s?\/\s?7|day or night|any ?time|around the clock|\bemergenc|\btext\b/i.test(c))) return '585 as the 24/7 line';
  const a = d.indexOf('9015850944'), b = d.indexOf('9015828255');
  if ((need || d.length) && (a < 0 || b < 0)) return 'not both numbers';
  if (need === 'emerg' && b > a) return 'the office first in an emergency post';
  return '';
};
let KV, OUT, PUTS = 0;
const users = [{ id: 'u1', name: 'Ann Owner', email: 'owner1@grayco-cs.com', role: 'Admin' }], staff = [{ email: 'owner1@grayco-cs.com', name: 'Ann Owner', role: 'admin', active: true }];
const fresh = m => { KV = { gc_mkt_v1: m || {}, projects: [], customers: [], users: clone(users), gc_automation_pause: { on: false }, gc_approval_queue: [] }; OUT = []; PUTS = 0; };
global.fetch = async (u, o = {}) => {
  u = String(u && u.url || u); const m = String(o.method || 'GET').toUpperCase(), J = (b, st) => new Response(JSON.stringify(b), { status: st || 200, headers: { 'Content-Type': 'application/json' } });
  if (/sb\.test\/rest\/v1\/gc_kv/.test(u)) {
    const kp = new URL(u).searchParams.get('key') || '';
    if (m === 'GET') { const ks = /^in\./.test(kp) ? kp.slice(4, -1).split(',').map(x => x.replace(/"/g, '')) : [kp.replace(/^eq\./, '')]; return J(ks.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: JSON.stringify(KV[k]), updated_at: KV['@' + k] || '2026-12-01T00:00:00Z' }))); }
    if (m === 'DELETE') return J([]);
    const rows = [].concat(JSON.parse(o.body || '{}')); rows.forEach(b => { const k = b.key || kp.replace(/^eq\./, ''); let v = b.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } KV[k] = v; KV['@' + k] = new Date(Date.parse('2026-12-02') + ++PUTS).toISOString(); });
    return J(rows.map(b => ({ key: b.key, updated_at: KV['@' + b.key] })), m === 'PATCH' ? 200 : 201);
  }
  if (/sb\.test\/rest\/v1\/gc_staff/.test(u)) return J(staff);
  if (/sb\.test/.test(u)) return J([]);
  OUT.push({ u, m, b: String(o.body || '') });
  if (/ayrshare/.test(u)) return J({ status: 'success', id: 'ay' + OUT.length, postIds: [{ platform: 'facebook', status: 'success', id: 'f1' }, { platform: 'instagram', status: 'success', id: 'i1' }] });
  return J({ id: 'x' });
};
fresh();
const P = require(path.join(SRC, 'portal.js')), M = L('mkt.js'), S = L('soc.js'), SC = L('soc-content.js'), C = L('mkt-content.js'); let PN = null; try { PN = L('mktphone.js'); } catch (e) {}
let NOW = Date.parse('2026-12-27T15:00:00Z'); Date.now = () => NOW; M._setNow(() => NOW); if (S._setNow) S._setNow(() => NOW);
const approve = (id, x) => P._core.approvalAction(Object.assign({ op: 'approve', id }, x || {}), { ok: true, email: staff[0].email, name: 'Ann Owner', role: 'admin' });
const posted = () => OUT.filter(x => /ayrshare/.test(x.u) && x.m === 'POST').map(x => JSON.parse(x.b).post || x.b).join('\n'), noUrl = t => t.replace(/https?:\S+/g, '');

/* his post */
const LINK = 'https://grayco-cs.com/roofing-collierville-tn/?utm_source=facebook&utm_medium=social&utm_campaign=soc-roofing';
const FB = 'A hard freeze is coming. Burst pipes and water damage happen fast in the Mid-South: open your cabinet doors, let the faucets drip and know where your main shut-off is. Call us at (901) 585-0944 if you need a hand.\n\n' + LINK;
const IG = 'Freeze warning for the Mid-South! Burst pipes can soak a house in minutes. ❄️\nQuestions? Call (901) 585-0944.';
const his = x => Object.assign({ id: 'p1', title: 'Seasonal — Roofing', status: 'waiting', socType: 'seasonal', socService: 'roofing', socWeek: '2026-12-28', source: 'plan', networks: ['facebook', 'instagram'], scheduleAt: '2026-12-28T17:00:00Z', caption: FB, link: LINK, createdAt: '2026-12-27T14:00:00Z',
  versions: { facebook: { caption: FB }, instagram: { slides: ['Freeze warning', 'Shut the water off', 'Call (901) 585-0944'], caption: IG, hashtags: ['#memphis', '#bartlett'] } } }, x || {});
const DIV = '<div style="border:1px solid #dce3ee;border-radius:10px;padding:10px;margin:8px 0">';
const card = () => ({ id: 'apr_p1', kind: 'soc_week', status: 'waiting', title: 'Marketing, the week of 2026-12-28: 3 posts', createdAt: '2026-12-27T14:00:00Z', meta: { coll: 'socweeks', recId: '2026-12-28' }, html: DIV + '<b>Mon Dec 28</b> · Seasonal · Roofing</div>' });

console.log('1. his two texts and what an AI writer sends back');
await tryit('his texts', async () => {
  const f = PN.fixPost(his()), fb = f.versions.facebook.caption, ig = f.versions.instagram.caption;
  ok(fb.includes(EMERG) && !wrong(fb, 'emerg') && fb.startsWith('A hard freeze is coming.'), 'Facebook: the emergency line, the rest of his words the same', fb);
  ok(!wrong(ig, 'emerg') && !/Questions\?\s*Call/.test(ig) && f.versions.instagram.hashtags.join() === '#memphis,#bartlett', 'Instagram: the same, hashtags left alone', ig);
  ok(!wrong(f.versions.instagram.slides[2]) && f.versions.instagram.slides[2].length <= 80, 'the last slide has the line too', f.versions.instagram.slides);
  ok(/water/.test(f.link) && /collierville/.test(f.link) && !/roofing/.test(f.link + fb), 'the link goes to the water page of the same city, the campaign tag too', f.link);
  ok(JSON.stringify(PN.fixPost(f)) === JSON.stringify(f), 'a second time changes nothing');
});
const AI = ['Water in the house? Call us any time at (901) 585-0944.', 'Burst pipe? Call 901-585-0944 day or night!', 'We answer 24/7 at 901.585.0944 for water damage.', 'Flooded basement? Text us at (901) 585-0944.', 'Storm damage? Emergency line: (901) 585-0944', 'Call GrayCo 24/7: (901) 585-0944 📞 #burstpipe'];
await tryit('AI', async () => {
  AI.forEach(t => { const r = PN.fix(t, { emerg: true }); ok(!wrong(r, 'emerg'), 'emergency: ' + t.slice(0, 48), r); });
  ['Planning a kitchen? Call us any time at (901) 585-0944.', 'Free estimates 24/7: 901-585-0944', 'Text (901) 585-0944 for a free roof check', 'Call (901) 585-0944 for a free estimate.\n\n#memphis #kitchen'].forEach(t => { const r = PN.fix(t, {}); ok(!wrong(r, 'pair') && (!/#/.test(t) || /#memphis #kitchen/.test(r)), 'normal: ' + t.slice(0, 48), r); });
  const mine = 'Our Bartlett office is at (901) 585-0944 on weekdays; for a burst pipe text (901) 582-8255.'; ok(PN.fix(mine, { emerg: true }) === mine, 'a person’s own right wording stays word for word');
  const n = SC.normalize({ versions: { facebook: { caption: 'Pipes burst fast. Call us any time at (901) 585-0944, day or night.' }, instagram: { slides: ['a', 'b', 'c'], caption: 'Call us any time: (901) 585-0944', hashtags: ['#memphis'] }, linkedin: { text: 'We answer 24/7 at (901) 585-0944.' } } }, { type: 'tip', service: 'restoration', sub: 'water', city: 'collierville', tip: 'Know your shut-off.' }, {});
  const v = n.versions || n; ok(!wrong(v.facebook.caption, 'emerg') && !wrong(v.instagram.caption, 'emerg') && !wrong(v.linkedin.text, 'emerg'), 'what comes back from the writer is put right in code', v);
});

console.log('2. every ready-made text');
const strs = o => o && typeof o === 'object' ? Object.values(o).flatMap(strs) : typeof o === 'string' ? [o] : [];
await tryit('templates', async () => {
  const bad = []; let n = 0; const chk = (w, t, need) => { n++; const x = wrong(t, need); if (x) bad.push([w, x, String(t).slice(-220)]); };
  for (const type of ['beforeafter', 'progress', 'testimonial', 'tip', 'seasonal', 'team']) for (const service of ['roofing', 'remodel', 'restoration']) for (const sub of service === 'restoration' ? ['water', 'fire', 'storm'] : [''])
    for (let mo = 1; mo <= 12; mo++) {
      const idea = { type, service, sub, city: 'germantown', week: '2026-12-28', quote: 'Great work.', quoteBy: 'Pat', team: 'The crew', jobText: { roofing: 'roof', remodel: 'kitchen', restoration: 'water' }[service] }, rt = SC.REST_TIPS.filter(x => x.sub === sub);
      if (type === 'tip') idea.tip = rt.length ? rt[mo % rt.length].t : C.tipFor(mo, []).t; if (type === 'seasonal') idea.season = SC.SEASON[mo];
      const v = SC.templates(idea), need = (SC.subjectIdea ? SC.subjectIdea(idea) : idea).service === 'restoration' ? 'emerg' : 'pair', w = [type, service, sub, mo].join('/');
      chk(w + ' fb', v.facebook.caption, need); chk(w + ' ig', v.instagram.caption, need); chk(w + ' li', v.linkedin.text, need); strs(v).forEach(t => chk(w, t));
      if (SC.captionFor('gbp', v.gbp || {}).length > 1500 || v.instagram.caption.length > 2200) bad.push([w, 'too long']);
      const nn = SC.normalize({ versions: clone(v) }, idea, {}), cnt = o => (JSON.stringify(o).match(/Emergency\? Call or text/g) || []).length; if (cnt(nn) > cnt(v)) bad.push([w, 'the line twice']);
    }
  C.TIPS.forEach(t => chk('tip ' + t.id, t.t)); SC.REST_TIPS.forEach(t => chk('rest tip ' + t.id, t.t)); Object.values(SC.SEASON).forEach(t => chk('season', t));
  C.TEMPLATES.forEach(t => chk('campaign ' + t.id, strs(t).join('\n'))); chk('e-mail shell', C.emailShell({ bodyHtml: '<p>Hello</p>' }), 'pair');
  for (const j of [{ type: 'Roofing' }, { type: 'Insurance', scope: 'water damage' }, { type: 'Remodel' }]) for (const s of ['', 'short', 'gbp']) chk('job caption ' + j.type, C.jobCaption(Object.assign({ id: 'x', name: 'Job', address: '1 Main St, Bartlett, TN 38134' }, j), s));
  L('holpost.js').due(Date.parse('2027-01-02T00:00:00Z'), 366).forEach(x => chk('holiday ' + x.key, x.caption)); chk('news footer', fs.readFileSync(path.join(SRC, '_lib/news.js'), 'utf8').includes("' + SIGN + '</div>'") ? NORMAL : '(901) 585-0944');
  chk('referral flyer', fs.readFileSync(path.join(SRC, '_lib/referral.js'), 'utf8').includes("901-585-0944' }") ? '901-585-0944' : NORMAL);
  for (const sub of ['water', 'fire', 'storm']) for (const c of SC.AD_CITIES) { const a = SC.adCopy(sub, c); a.descriptions.forEach(d => { chk('ad ' + sub, d); if (d.length > 90) bad.push(['ad', 'over 90', d]); }); a.headlines.forEach(h => { if (h.length > 30) bad.push(['ad', 'over 30', h]); }); }
  ok(!bad.length && n > 1500, n + ' texts looked at, every one with the right numbers', bad.length + ' ' + JSON.stringify(bad.slice(0, 4)));
});
await tryit('ad writer', async () => { const x = L('mkt2.js'); for (const pl of ['google', 'meta']) for (const s of ['roof replacement', 'water damage']) { const r = await x.draftCopy({ platform: pl, service: s, city: 'Bartlett' }), lim = pl === 'google' ? [30, 90] : [40, 300];
  ok(r.headlines.every(h => h.length <= lim[0] && !/585.*(24|any)/.test(h)) && r.descriptions.every(d => d.length <= lim[1] && !wrong(d)) && r.descriptions.length > 1, 'ad copy ' + pl + ', ' + s, r); } });
await tryit('words check', async () => ok(!C.guard('x ' + EMERG + ' ' + NORMAL, []).some(g => g.k === 'phone') && C.guard('Call (901) 555-0100', []).some(g => g.k === 'phone'), 'the marketing check takes both numbers and no other'));
['coupon.html', 'giveaway.html', 'roofcheck.html', 'partner.html'].forEach(f => { const t = fs.readFileSync(path.join(ROOT, f), 'utf8'), m = /<footer[\s\S]*?<\/footer>/.exec(t)[0].replace(/<[^>]+>/g, ''); ok(!wrong(m, 'pair') && !/585-0944<\/a> for a free inspection any time/.test(t), f + ': both numbers'); });

console.log('3. the link follows the topic');
await tryit('links', async () => {
  const I = (type, service, x) => Object.assign({ type, service, city: 'Collierville' }, x), pg = (...a) => SC.pageFor(I(...a)), frz = { season: SC.SEASON[12] }, ice = { tip: C.TIPS.find(t => /burst|frozen|freez/i.test(t.t)).t };
  ok(/water/.test(pg('seasonal', 'roofing', frz)) && /collierville/.test(pg('seasonal', 'roofing', frz)) && /water/.test(pg('tip', 'remodel', ice)), 'a burst-pipe text on a roofing day → water damage, Collierville', [pg('seasonal', 'roofing', frz), pg('tip', 'remodel', ice)]);
  const u = SC.withUtm(pg('seasonal', 'roofing', frz), 'facebook', I('seasonal', 'roofing', frz)); ok(/water|restoration/.test(u.split('utm_campaign=')[1]), 'and its campaign tag', u);
  ok(/fire/.test(pg('tip', 'restoration', { sub: 'fire', tip: 'Smoke damage spreads.' })) && /storm/.test(pg('tip', 'roofing', { tip: 'After a hailstorm, photograph the storm damage.' })), 'fire to fire, storm to storm');
  ok(/roof/.test(pg('beforeafter', 'roofing', {})) && !/water/.test(pg('tip', 'remodel', { tip: 'Pick your kitchen cabinets early.' })), 'a roof job stays with roofing');
  const slug = PN.fixLinks(LINK, 'water').split('?')[0].replace('https://grayco-cs.com/', '').replace(/\/$/, ''); ok(SC.sitePageOk('/' + slug + '/') || SC.sitePageOk('https://grayco-cs.com/' + slug + '/'), 'only a page the website has', slug);
});

console.log('4. what already waits');
const store = (p, c) => { fresh({ posts: { p1: p, out: his({ id: 'out', status: 'posted', results: { facebook: { ok: true } } }), gone: his({ id: 'gone', status: 'expired' }) }, socweeks: { '2026-12-28': { id: '2026-12-28', postIds: ['p1'], status: 'waiting' } } }); KV.gc_approval_queue = [c]; };
const post = id => KV.gc_mkt_v1.posts[id || 'p1'];
await tryit('waiting', async () => {
  const c = card(); c.html = DIV + '<b>Mon Dec 28</b> · 🍂 Seasonal · Roofing<div><b>Facebook</b><p>' + FB.replace(/&/g, '&amp;').replace(/\n/g, '<br>') + '</p></div><div><b>Instagram</b><p>' + IG.replace(/\n/g, '<br>') + '</p></div></div>'; c.meta.note = 'keep';
  store(his(), clone(c)); const shown = PN.fixCard(c); ok(!wrong(noUrl(shown.html), 'emerg') && !/roofing-/.test(shown.html) && shown.id === c.id, 'the card shows the right numbers and link at once', shown.html);
  await M.runDue({}); const q = KV.gc_approval_queue; ok(q.length === 1 && q[0].id === 'apr_p1' && q[0].status === 'waiting' && q[0].meta.note === 'keep' && !wrong(noUrl(q[0].html), 'emerg'), 'stored: the same card, no new one', q);
  ok(!wrong(post().versions.facebook.caption, 'emerg') && post().status === 'waiting' && !/roofing-/.test(post().link), 'the post itself too, still waiting for a yes', post());
  ok(post('out').caption === FB && post('gone').caption === FB, 'a post that is out, or put away, is left alone'); ok(!OUT.length, 'nothing was sent or posted', OUT.map(x => x.u));
  const a = JSON.stringify([KV.gc_approval_queue, KV.gc_mkt_v1.posts]); await M.runDue({}); ok(JSON.stringify([KV.gc_approval_queue, KV.gc_mkt_v1.posts]) === a, 'the next run changes nothing');
});
await tryit('edits', async () => {
  const mine = 'The owner here: wrap your pipes tonight, neighbors!\nBurst pipes are no fun. Call us at (901) 585-0944 if you need a hand.\nStay warm, y’all.'; const c = card(); c.kind = 'social_post'; c.meta = { coll: 'posts', recId: 'p1' }; c.text = mine; c.editedAt = '2026-12-27T14:30:00Z';
  store(his({ versions: { facebook: { caption: FB } }, networks: ['facebook'] }), c); NOW = Date.parse('2026-12-27T15:00:00Z'); const r = await approve('apr_p1'); NOW = Date.parse('2026-12-28T17:05:00Z'); await M.runDue({});
  const b = posted(); ok(b.includes('The owner here: wrap your pipes tonight, neighbors!') && b.includes('Stay warm, y’all.') && !wrong(noUrl(b), 'emerg'), 'a person’s own words go out as written; only the phone sentence changed', [b, r, post()]);
});
await tryit('approved', async () => { store(his({ status: 'approved', approvedBy: 'Ann Owner', approvedAt: '2026-12-27T14:00:00Z', networks: ['facebook'] }), Object.assign(card(), { status: 'approved' })); NOW = Date.parse('2026-12-28T17:05:00Z'); await M.runDue({});
  const b = posted(); ok(b && !wrong(noUrl(b), 'emerg') && !/roofing-/.test(b), 'approved before, not out yet: goes out right', b || post()); });
await tryit('new week', async () => { fresh({ cfg: { main: { id: 'main', autopilot: { on: true, onBy: 'Ann Owner', onAt: '2026-11-01T00:00:00Z' }, socPlan: { on: true, atSet: '2026-11-01T00:00:00Z' } } } }); NOW = Date.parse('2026-12-27T15:00:00Z'); await M.runDue({}); await S.scheduled({});
  const ps = Object.values(KV.gc_mkt_v1.posts || {}), bad = ps.filter(p => wrong(noUrl(p.versions.facebook.caption), 'pair') || (/burst|freez/i.test(p.caption) && !/water/.test(p.link))); ok(ps.length >= 2 && !bad.length && ps.every(p => /^(draft|waiting)$/.test(p.status)) && !OUT.length, 'a newly made week: ' + ps.length + ' posts, right numbers and links, none approved or sent by itself', bad.length ? bad : ps.map(p => [p.status, p.title, p.caption, p.link]));
  ok(KV.gc_approval_queue.length && KV.gc_approval_queue.every(x => !wrong(noUrl(x.html), 'pair')), 'and its card', KV.gc_approval_queue); });

console.log('5. the page');
await tryit('index.html', async () => {
  const h = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), lib = fs.readFileSync(path.join(SRC, '_lib/mktphone.js'), 'utf8').trimEnd(); ok(h.includes(lib) && fs.readFileSync(path.join(ROOT, 'GrayCo_AdGenerator.html'), 'utf8').includes(lib), 'index.html and the ad generator carry the wording file word for word');
  const w = { _gcCompanyAddress: () => '1 Test Rd', _gcCompanyStreet: () => '1 Test Rd', __gcMktPhone: PN }, i = h.indexOf('var MK2D = (function(){'), j = h.indexOf('\n})();', i), D = vm.runInNewContext('(function(window){' + h.slice(i, j + 6) + 'return MK2D;})', {})(w), hl = a => /headlines/i.test(a.f);
  const bad = D.ADS.filter(a => !hl(a)).map(a => [a.c + ' ' + a.f, wrong(a.t), a.t.slice(-160)]).concat(D.FAQ.map(f => [f[0], wrong(f[2]), f[2].slice(-200)])).filter(x => x[1]).concat(D.ADS.filter(hl).flatMap(a => a.t.split(/\n| \| /).filter(x => /585.*(24|any)/.test(x))));
  ok(!bad.length && D.ADS.length > 20, D.ADS.length + ' ready-made ads and ' + D.FAQ.length + ' video scripts', bad.slice(0, 5)); const s = strs(D.DECKS).filter(t => wrong(t)); ok(!s.length, 'the slides', s.slice(0, 3)); });

console.log('6. the ad generator ("needs our emergency and text line too")');
await tryit('generator', async () => {
  const h = fs.readFileSync(path.join(ROOT, 'GrayCo_AdGenerator.html'), 'utf8'), els = {}, inputs = {}; let copied = '';
  (h.match(/<input\b[^>]*id="[^>]*>/g) || []).forEach(t => { const id = /id="([^"]+)"/.exec(t)[1], v = (/value="([^"]*)"/.exec(t) || [])[1] || '', c = /checkbox/.test(t); inputs[id] = 1; els[id] = { type: c ? 'checkbox' : 'text', checked: /checked/.test(t), value: id === 'direct' ? 'OLD TEXT (901) 555-0100' : v, defaultValue: v, addEventListener() {} }; });
  const mk = () => ({ _h: '', get innerHTML() { return this._h; }, set innerHTML(x) { this._h = x; this.btn = null; }, querySelectorAll(sel) { const a = /\[(data-\w)\]/.exec(sel)[1]; if (a === 'data-i' && this.btn) return this.btn; const l = [...this._h.matchAll(new RegExp(a + '="([^"]*)"', 'g'))].map(m => ({ getAttribute: () => m[1], classList: { add() {}, remove() {} } })); if (a === 'data-i') this.btn = l; return l; } });
  const doc = { getElementById: id => els[id] || (els[id] = mk()), createElement: () => ({ style: {} }), body: {} }, w = { document: doc, setTimeout: () => 0, console, navigator: { clipboard: { writeText: t => { copied = t; return { then() {} }; } } } }; w.window = w; w.self = w; vm.createContext(w);
  [...h.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].forEach(m => vm.runInContext(m[1], w));
  ok(inputs.anyline && h.indexOf('id="phone"') < h.indexOf('id="anyline"') && h.indexOf('id="anyline"') < h.indexOf('id="direct"') && els.anyline.value === '(901) 582-8255', 'a box "Text and 24/7 emergency" right after the office phone'); ok(els.direct.value === '', 'direct lines: empty, also when the browser kept the old text');
  const nums = (h.match(/\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/g) || []).filter(x => !/585.0944|582.8255/.test(x)); ok(!nums.length, 'no other phone number is in the file', nums.length);
  const bad = []; let n = 0;
  for (let k = 0; k < 20; k++) { w.shuffleAds(); for (const c of ['All'].concat(w.cats())) for (const p of ['fb', 'google', 'local', 'flyer']) { w.svcSel = c; w.platSel = p; w.renderGrid(); const g = els.grid, bs = [...g.innerHTML.matchAll(/<div class="ad-body">([\s\S]*?)<\/div>/g)].map(m => m[1].replace(/&lt;/g, '<')), btn = g.querySelectorAll('[data-i]');
    const pool = (w._DYN_ADS || []).concat(w.ADS).filter(a => (c === 'All' || a.cat === c) && a.plat === p);
    bs.forEach((t, i) => { n++; const x = wrong(t, pool[i].cat === 'Damage Restoration' ? 'emerg' : 'pair'); if (x || /Direct:|\{[A-Z]+\}/.test(t)) bad.push([pool[i].cat, p, x, x === 'another number' ? '' : t.slice(0, 300)]); if (k < 2) { btn[i].onclick(); if (copied !== t) bad.push(['copy is not what is shown', p]); } }); } }
  ok(n > 1000 && !bad.length, n + ' ads over 20 shuffles, all services and platforms: the right pair, no other number, Copy = what is shown', [bad.length, bad.slice(0, 3)]);
  els.direct.value = 'Pat (901) 555-0100'; w.svcSel = 'All'; w.platSel = 'All'; w.renderGrid(); ok(/Direct: Pat \(901\) 555-0100/.test(els.grid.innerHTML), 'a direct line prints when somebody fills it in');
});
console.log('\nMKTNUMS: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
