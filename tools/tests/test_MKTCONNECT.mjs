// test_MKTCONNECT.mjs <build-dir> [A|B|all] — patch MKTCONNECT: every button of the "Auto marketing" card, 📺 YouTube, Ready to post and Connect,
// on a computer (1366) and a phone (390), as an admin, the Marketing Manager and a PM. The CRM's own Marketing blocks run in a small page
// (mktconn_world.mjs) with a made-up server; made-up people and data, no network.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_MKTCONNECT.mjs <dir with index.html>
import fs from 'fs'; import path from 'path'; import * as H from './mktconn_world.mjs';
const build = path.resolve(process.argv[2] || '.'), PART = process.argv[3] || (fs.readFileSync(path.join(build, 'index.html'), 'utf8').includes('id="gc-patch-mktlink"') ? 'all' : 'A'), sleep = H.sleep;
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/n26/mktconn'; fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const until = async (fn, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch (e) {} await sleep(150); } return false; };

/* ── the made-up server ── */
const KV = {}, FN = {}, S = { calls: [], queued: [] };
const reset = () => { KV.gc_mkt_v1 = { cfg: { main: { id: 'main', at: '2026-01-01T00:00:00Z' } } }; Object.assign(S, { auto: { on: true, gate: true, offBy: '', offAt: '', plan: true, gbp: true, thanks: true, email: false, doors: false, waiting: 2 }, places: { facebook: true, instagram: true, gbp: false, tiktok: false, linkedin: false }, calls: [], queued: [] }); };
const VID = [{ id: 'abcDEF12345', title: 'Roof day', at: '2026-10-01T00:00:00Z', views: 1200 }, { id: 'zyx-_987654', title: 'A kitchen from start to finish', at: '2026-09-01T00:00:00Z', views: 0 }], CH = { id: 'UCx', name: 'Sample Builders', url: 'https://www.youtube.com/channel/UCx' };
const HOL = [{ id: 'hol_new_year', group: 'Holidays', title: 'New Year', jpg: '/img/holiday/newyear.jpg', mp4: '/img/holiday/newyear.mp4', words: ['Happy New Year from GrayCo.'], day: '', computerPicture: true }];
FN.mkt = b => { S.calls.push(['mkt', b.op]); return b.op === 'status' ? { ok: true, autopilot: S.auto.on, auto: S.auto, places: S.places, social: {} } : { ok: true }; };
FN.automations = b => { S.calls.push(['automations', JSON.stringify(b.set || {})]); return { ok: true, row: {} }; };
FN.portal = b => { if (b.action === 'approval' && b.op === 'queue') { S.queued.push(b); return { ok: true, id: 'appr_1' }; } return { ok: true, items: [], list: [] }; };
FN['mkt-connect'] = b => { S.calls.push(['mkt-connect', b.op, b.link || '']); if (S.conn) { const r = S.conn(b); if (r) return r; }
  if (b.op === 'yt_get') return { ok: true, canSet: S.who === 'admin', channel: S.channel, videos: S.channel ? VID : [] };
  if (b.op === 'yt_set') { if (/@sample/.test(b.link)) { S.channel = CH; return { ok: true, canSet: true, channel: CH, videos: VID }; } return { ok: false, error: 'YouTube does not know that channel. Check the link.' }; }
  if (b.op === 'ready') return { ok: true, items: HOL };
  return { ok: false, error: 'Unknown op' }; };
FN.soc = b => { S.calls.push(['soc', b.op]);
  if (b.op === 'mm_boot') return { ok: true, role: 'marketing', name: 'Max Marketer', stage: 1, mm: { soldValues: true } };
  if (b.op === 'mm_kv_read') return { ok: true, value: KV[b.key] || null };
  if (b.op === 'mm_kv_write') { KV[b.key] = b.value; return { ok: true }; }
  if (b.op === 'mm_queue') { S.queued.push(b); return { ok: true, id: 'appr_m' }; }
  if (b.op === 'mm_jobs') return { ok: true, jobs: [], photos: [] };
  return { ok: true, configured: false, items: [], rows: [], list: [], tasks: [], plan: {} }; };

const go = async (c, sec) => { await c.p.evaluate(x => window._gcMkt.go(x), sec); await sleep(350); };
const txt = (c, sel) => c.p.evaluate(q => { const e = document.querySelector(q); return e ? e.innerText : ''; }, sel);
const has = (c, sel) => c.p.evaluate(q => !!document.querySelector(q), sel);
const press = async (c, sel, t) => { const l = t ? c.p.locator(sel).filter({ hasText: t }).first() : c.p.locator(sel).first(); await l.click({ timeout: 6000 }); await sleep(250); };
const fits = async c => { const w = await c.p.evaluate(() => { const o = document.querySelector('#_gcMktOv') || document.documentElement; return o.scrollWidth - o.clientWidth; }), b = await c.p.evaluate(() => [...document.querySelectorAll('.mkc button, .mkc a.gmt-btn')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 40).map(b => b.textContent.slice(0, 30))); ok(w <= 0 && !b.length, 'fits the screen, buttons are big enough', { w, b }); };
const shot = (c, n) => c.p.screenshot({ path: path.join(SHOTS, n + '.png') });
const calm = (c, n) => ok(!c.dialogs.length && !c.errs.length && !c.outside.length, n + ': no pop-up boxes, no page errors, nothing asked elsewhere', { d: c.dialogs, e: c.errs.slice(0, 3), o: c.outside.slice(0, 3) });
const cfg = c => c.p.evaluate(() => window._gcMktExt.cfg()), sec = c => c.p.evaluate(() => window._gcMktExt.UI.sec);
const open = async (w, who, phone) => { S.who = who; const c = await w.open(who, phone); await sleep(600); return c; };

async function partA(c, tag){
  const who = c.who, adm = who === 'admin', phone = c.phone;
  await go(c, 'home'); await until(() => has(c, '[data-mkc-auto] .mkc-on')); let t = await txt(c, '[data-mkc-auto]');
  ok(/Auto marketing: ON/.test(t) && /three posts a week/.test(t) && /Off: the monthly customer e-mail and door-hanger lists/.test(t) && /Posts to: Facebook and Instagram/.test(t) && /Not connected: Google Business/.test(t), 'the card says what is on, off, where it posts and what is missing', t);
  await c.p.evaluate(() => document.querySelector('[data-mkc-auto]').scrollIntoView()); await shot(c, 'A1_auto_card_' + tag); await fits(c);
  await press(c, '[data-a="mkc-wait"]'); ok(/appr/.test(await sec(c)), '"2 waiting for approval" opens the approvals', await sec(c));
  await go(c, 'home'); await press(c, '[data-a="mkc-connect"]'); ok(await sec(c) === 'connect', 'Connect opens the Connect page', await sec(c));
  await go(c, 'home'); await press(c, '[data-mkc-auto] [data-a="go"]'); t = await txt(c, '.gmt-body'); ok(/Auto marketing: /.test(t) && /Monthly e-mail to customers/i.test(t) && !/Posts per week/i.test(t), 'Settings opens Auto marketing', t.slice(0, 300));
  if (adm) {
    const st = await c.p.evaluate(() => ['monthlyEmail', 'neighbor', 'reviewThanks', 'gbpWeekly'].map(k => document.querySelector('[data-ch="ap-opt"][data-k="' + k + '"]').checked));
    ok(JSON.stringify(st) === '[false,false,true,true]', 'the customer e-mail and the door hangers are not ticked, the rest is', st);
    await press(c, '[data-ch="ap-opt"][data-k="monthlyEmail"]'); let a = (await cfg(c)).autopilot; ok(a && a.ticked && a.ticked.monthlyEmail.on && a.ticked.monthlyEmail.by === 'Avery Admin' && a.on === undefined, 'a tick is saved with who did it, nothing else changes', a);
    await press(c, '[data-ch="ap-opt"][data-k="monthlyEmail"]'); await shot(c, 'A2_auto_settings_' + tag);
    await press(c, '[data-a="ap-toggle"]'); a = (await cfg(c)).autopilot; ok(a.on === false && a.onBy && a.onAt && !a.ticked.monthlyEmail.on, 'turned off by a person, with his name', a);
    S.auto = Object.assign({}, S.auto, { on: false, gate: false, offBy: 'Avery Admin', offAt: '2026-12-01T12:00:00Z' }); await c.load(); await until(async () => /OFF/.test(await txt(c, '[data-mkc-auto]')));
    t = await txt(c, '[data-mkc-auto]'); ok(/OFF/.test(t) && /Avery Admin turned it off on Dec 1, 2026/.test(t), 'the card says OFF and who did it', t); await shot(c, 'A1b_auto_off_' + tag);
    S.auto = Object.assign({}, S.auto, { on: true }); await press(c, '[data-a="mkc-on"]'); await until(async () => /: ON/.test(await txt(c, '[data-mkc-auto]'))); a = (await cfg(c)).autopilot;
    ok(a.on === true && KV.gc_mkt_v1.cfg.main.autopilot.on === true && S.calls.some(x => x[0] === 'automations' && /mkt_autopilot/.test(x[1])), 'Turn it on: on and saved, the Admin switch too', a); S.auto.gate = true;
    await go(c, 'socweek'); t = await txt(c, '.gmt-body'); ok(!/undefined|hit a problem/.test(t), 'the week plan page works');
    ok(await c.p.evaluate(() => { const b = document.querySelector('[data-a="soc-plan-on"]'); return b.checked && !b.disabled; }), 'the week plan is on');
    const set = (on, plan) => { const m = KV.gc_mkt_v1.cfg.main; m.autopilot.on = on; m.socPlan = plan; m.at = new Date(Date.now() + (tk += 1000)).toISOString(); }; let tk = 5000;
    set(false, { on: true, atSet: '2026-11-01T12:00:00Z' }); await c.load(); await go(c, "socweek"); await sleep(900);
    ok(await c.p.evaluate(() => { const b = document.querySelector('[data-a="soc-plan-on"]'); return !b.checked && b.disabled; }) && /Auto marketing is off/.test(await txt(c, '.gmt-body')), 'auto marketing off: the week plan says off too, whatever was ticked before'); await shot(c, 'A7_week_off_' + tag);
    set(true, { on: false, atSet: '2026-11-01T12:00:00Z' }); await c.load(); await go(c, "autopilot"); await sleep(900); t = await txt(c, '.gmt-body'); ok(/switched off/.test(t) && !/Posts per week/i.test(t), 'only the week plan off: Auto marketing says so', t.slice(0, 400)); set(true, {}); await c.load();
  } else ok(await c.p.evaluate(() => !document.querySelector('[data-a="ap-toggle"]') && [...document.querySelectorAll('[data-ch="ap-opt"]')].every(x => x.disabled)), 'only an admin has the switch');
  /* YouTube */
  S.channel = adm ? null : CH; await go(c, 'youtube'); await until(async () => !/Loading/.test(await txt(c, '[data-mkc-ours]')));
  if (adm) {
    await shot(c, 'A3_youtube_empty_' + tag); await c.p.fill('[data-mkc-form="chan"] input', 'youtube.com/@wrong'); await press(c, '[data-mkc-form="chan"] button'); await until(async () => /does not know/.test(await txt(c, '[data-mkc-cerr]')));
    ok(await c.p.inputValue('[data-mkc-form="chan"] input') === 'youtube.com/@wrong', 'a wrong link: says so, the link stays in the box'); await c.p.fill('[data-mkc-form="chan"] input', 'youtube.com/@sample'); await c.p.press('[data-mkc-form="chan"] input', 'Enter');
  }
  await until(() => c.p.evaluate(() => { const i = [...document.querySelectorAll('[data-mkc-vids] img')]; return i.length === 2 && i.every(x => x.complete && x.naturalWidth > 0); })); t = await txt(c, '[data-mkc-ours]');
  ok(/Sample Builders/.test(t) && /Roof day/.test(t) && /Sep 30, 2026|Oct 1, 2026/.test(t) && /1,200 views/.test(t), 'our videos with pictures, title and date', t);
  ok((await has(c, '[data-a="yt-edit"]')) === adm, adm ? 'an admin can change the channel' : 'only an admin changes the channel');
  if (adm) { await press(c, '[data-a="yt-edit"]'); ok(await has(c, '[data-mkc-form="chan"]'), 'Change opens the box'); await press(c, '[data-a="yt-edit"]', 'Cancel'); ok(!(await has(c, '[data-mkc-form="chan"]')), 'Cancel closes it'); }
  { const pop = c.ctx.waitForEvent('page', { timeout: 5000 }).catch(() => null); await press(c, '[data-mkc-ours] [data-a="open"]'); const q = await pop; ok(!!q, 'Open on YouTube opens a new tab'); if (q) await q.close(); }
  await press(c, '[data-mkc-vids] .mkc-v'); const src = () => c.p.evaluate(() => (document.querySelector('[data-mkc-player] iframe') || {}).src || '');
  ok(/^https:\/\/www\.youtube-nocookie\.com\/embed\/abcDEF12345\?/.test(await src()), 'a tap plays it inside the CRM', await src()); await shot(c, 'A4_youtube_' + tag);
  await press(c, '[data-a="yt-stop"]'); ok(!(await has(c, '[data-mkc-player]')), 'Close stops it');
  for (const [l, id] of [['https://youtu.be/zyx-_987654?t=3', 'zyx-_987654'], ['https://www.youtube.com/watch?app=x&v=abcDEF12345', 'abcDEF12345'], ['https://www.youtube.com/shorts/zyx-_987654', 'zyx-_987654']]) { await c.p.fill('[data-mkc-form="find"] input', l); await press(c, '[data-mkc-form="find"] button'); ok((await src()).includes('/embed/' + id), 'a pasted link plays: ' + l); }
  await press(c, '[data-a="yt-stop"]'); await c.p.fill('[data-mkc-form="find"] input', 'https://evil.example/x'); await press(c, '[data-mkc-form="find"] button'); ok(/not a link to a YouTube/.test(await txt(c, '[data-mkc-msg]')) && !(await has(c, '[data-mkc-player]')), 'another site’s link is refused');
  { const pop = c.ctx.waitForEvent('page', { timeout: 5000 }).catch(() => null); await c.p.fill('[data-mkc-form="find"] input', 'metal roof & gutters'); await press(c, '[data-mkc-form="find"] button'); const q = await pop; await sleep(300); ok(q && c.opened.some(u => u.includes('/results?search_query=metal%20roof%20%26%20gutters')), 'words open YouTube’s results in a new tab', c.opened.slice(-2)); if (q) await q.close(); }
  await fits(c);
  /* ready to post */
  await go(c, 'media'); await until(() => has(c, '[data-mkc-ready] .mkc-v')); t = await txt(c, '[data-mkc-ready]'); ok(/Construction/.test(t) && /Awareness/.test(t) && /Holidays/.test(t), 'Ready to post shows the groups', t); await sleep(400); await shot(c, 'A5_ready_' + tag); await fits(c);
  await press(c, '[data-a="rp-g"]', 'Holidays'); ok(/New Year/.test(await txt(c, '[data-mkc-ready]')), 'the holiday ones are there'); await press(c, '[data-a="rp-g"]', 'Construction'); await press(c, '[data-mkc-ready] .mkc-v');
  ok(await c.p.evaluate(() => !!document.querySelector('[data-mkc-ready] video[controls]') && /Made on a computer/.test(document.querySelector('[data-mkc-ready]').innerText)), 'big view: the video, and it says it is a computer picture'); await sleep(400); await shot(c, 'A6_ready_big_' + tag); await fits(c);
  const w1 = await c.p.inputValue('[data-mkc-words]'); await press(c, '[data-a="rp-words"]'); ok(w1 && (await c.p.inputValue('[data-mkc-words]')) !== w1, 'Other words');
  { if (phone) await c.p.evaluate(() => { try { Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true }); } catch (e) {} }); const dl = c.p.waitForEvent('download', { timeout: 8000 }).catch(() => null); await press(c, '[data-a="rp-save"]'); const d = await dl; ok(d && /\.mp4$/.test(d.suggestedFilename()), 'Save to my phone downloads the video', d && d.suggestedFilename()); }
  await c.p.fill('[data-mkc-words]', ''); await press(c, '[data-a="rp-use"]'); ok(/Write some words/.test(await txt(c, '.gmt-toast')), 'no words: says so');
  await c.p.fill('[data-mkc-words]', 'A good winter tip from GrayCo.'); S.queued.length = 0; await press(c, '[data-a="rp-use"]'); await until(() => S.queued.length > 0);
  const post = await c.p.evaluate(() => Object.values(window._gcMktExt.MK.doc.posts || {}).filter(p => p.kind === 'ready').sort((a, b) => a.createdAt < b.createdAt ? 1 : -1)[0]);
  ok(S.queued.length === 1 && S.queued[0].kind === 'social_post' && post && /^https:\/\/crm\.grayco-cs\.com\/img\/.*\.mp4$/.test(post.videoRef) && post.caption === 'A good winter tip from GrayCo.' && !/approved|posted/.test(post.status), 'Use this: one draft with picture, video and words goes to Approvals, nothing is posted', { q: S.queued, post });
  await until(async () => !(await has(c, '[data-a="rp-use"]'))); await press(c, '[data-mkc-ready] .mkc-v'); await press(c, '[data-a="rp-open"][data-id=""]'); ok(await has(c, '[data-mkc-ready] .mkc-v'), 'Back');
}
/* ── the Connect page ── */
const G0 = () => ({ ok: true, connected: false, as: '', can: true, lost: false, mail: false, youtube: false, drive: false, away: false, want: [] });
const resetB = () => { reset(); S.g = { admin: G0(), mm: G0(), pm: G0(), office: G0() }; S.g.admin.want = ['mail', 'youtube']; S.g.office.want = S.g.pm.want = ['mail']; S.g.mm.want = ['youtube']; S.starts = [];
  S.rows = { facebook: { on: false, can: true, name: '', ig: false, igName: '', pick: null }, business: { on: false, can: true, name: '', pick: null, wait: false }, tiktok: { on: false, can: false, name: '' }, linkedin: { on: false, can: false, name: '' } };
  S.conn = b => { const adm = S.who === 'admin';
    if (b.op === 'status') return { ok: true, admin: adm, rows: S.rows, back: adm ? { facebook: 'https://crm.example.test/fb', google: 'https://crm.example.test/g', tiktok: 'https://crm.example.test/s', linkedin: 'https://crm.example.test/s' } : null };
    if (b.op === 'fb_start') return { ok: true, url: 'https://www.facebook.com/v24.0/dialog/oauth?state=x' };
    if (b.op === 'fb_pick') { S.rows.facebook = { on: true, can: true, name: b.id === '2' ? 'Second Page' : 'Sample Builders', ig: b.id !== '2', igName: b.id === '2' ? '' : 'samplebuilders', pick: null }; return { ok: true, page: S.rows.facebook.name, instagram: S.rows.facebook.igName }; }
    if (b.op === 'biz_check') { S.rows.business.wait = false; S.rows.business.pick = [{ id: '5/7', name: 'Sample Builders Memphis' }, { id: '5/8', name: 'Second place' }]; return { ok: true, note: 'biz-pick' }; }
    if (b.op === 'biz_pick') { S.rows.business = { on: true, can: true, name: 'Second place', pick: null }; return { ok: true, name: 'Second place' }; }
    if (b.op === 'setup') { S.setup = b; if (b.secret.length < 8) return { ok: false, error: 'Copy the whole secret. Press Show next to it first.' }; S.rows[b.app === 'google' ? 'business' : b.app].can = true; if (b.app === 'google') Object.values(S.g).forEach(g => { g.can = true; }); return { ok: true }; }
    if (b.op === 'off') { S.rows[b.which].on = false; return { ok: true }; }
    if (b.op === 'yt_get' && S.g[S.who].youtube) return { ok: true, canSet: adm, channel: CH, videos: VID, google: true, subscribers: 321, views: { abcDEF12345: 4444 } };
    if (b.op === 'yt_search') { S.search = b.q; return { ok: true, videos: [{ id: 'srchVID0001', title: 'A roof in one day', at: '2026-02-01T12:00:00Z', by: 'Some channel' }] }; } }; };
FN['gcal-oauth'] = b => { const g = S.g ? S.g[S.who] : G0(); if (b.__q.op === 'status') return g; if (b.__q.op === 'off') { S.g[S.who] = Object.assign(G0(), { want: g.want }); return { ok: true }; }
  if (b.__q.op === 'start') { S.starts.push(b.want || null); return { ok: true, url: 'https://accounts.google.com/o/oauth2/v2/auth?state=x' }; } return { ok: false }; };
const soc0 = FN.soc; FN.soc = b => { if (b.op === 'connect') { S.calls.push(['soc', 'connect', b.platform]); return { ok: true, url: 'https://www.' + b.platform + '.com/x' }; } if (b.op === 'disconnect') { S.rows[b.platform].on = false; return { ok: true }; } return soc0(b); };
const rowT = (c, id) => txt(c, '[data-mkl-row="' + id + '"]');
const at = c => c.p.url();
const gone = async (c, sel, host, t) => { await press(c, sel, t); return !!(await until(() => at(c).includes(host), 8000)); };
async function partB(c, tag){
  const adm = c.who === 'admin';
  await go(c, 'connect'); await until(() => has(c, '[data-mkl-row="linkedin"]')); await until(async () => /Connect Google|Connected/.test(await rowT(c, 'google')));
  let n = await c.p.evaluate(() => [...document.querySelectorAll('[data-mkl-row]')].map(r => ({ id: r.getAttribute('data-mkl-row'), b: [...r.querySelectorAll('button')].map(b => b.textContent.trim()) })));
  ok(n.length === 5 && n.every(r => r.b.length <= 1), 'one row per service, one button at most', n); ok(!/undefined|null|NaN/.test(await txt(c, '.gmt-body')), 'no broken words');
  await shot(c, 'B1_connect_' + tag); await fits(c);
  if (adm) { /* an admin who starts from his own Settings card comes back to that card, not to Marketing */
    await c.p.evaluate(() => window._gcConnectGoogleCal()); await until(() => has(c, '#gc-mkl-sheet [data-mkl="g-go"]')); await gone(c, '#gc-mkl-sheet [data-mkl="g-go"]', 'accounts.google.com'); await c.p.goto(w.base + '/as/' + c.who + '#gc-connect=google-cancel'); await until(() => has(c, '#gc-mkl-sheet')); ok(/pressed Cancel/.test(await txt(c, '#gc-mkl-sheet')) && await has(c, '#gc-mkl-sheet [data-mkl="g-go"]'), 'started from his own card: back on that card, Cancel is explained'); S.starts = []; await c.load(); await go(c, 'connect'); await until(() => has(c, '[data-mkl-row="facebook"] button')); }
  if (!adm) {
    ok(/YouTube/.test(await rowT(c, 'google')) && !/mail/.test(await rowT(c, 'google')) && /An admin connects it/.test(await rowT(c, 'facebook')) && !(await has(c, '[data-mkl-first]')), 'the Marketing Manager connects his YouTube only; no setup, no keys', n);
    ok(await gone(c, '[data-mkl="g-go"]', 'accounts.google.com') && JSON.stringify(S.starts) === '[["youtube"]]', 'Connect Google goes to Google', S.starts);
    Object.assign(S.g.mm, { connected: true, as: 'max@example.test', youtube: true }); await c.load('#gc-connect=google-ok'); await until(async () => /Google is connected/.test(await txt(c, '.gmt-body'))); ok(/Connected as max@example.test/.test(await rowT(c, 'google')) && !/gc-connect/.test(at(c)), 'back in the CRM: connected', await rowT(c, 'google')); return;
  }
  ok(/An admin/.test(await rowT(c, 'tiktok')) === false && /First do the one-time setup/.test(await rowT(c, 'tiktok')), 'a service without its setup has no Connect button'); 
  await press(c, '[data-mkl-row="tiktok"] button'); await sleep(200); ok(await c.p.evaluate(() => { const d = document.querySelector('[data-mkl-fold="tiktok"]'); return d.open && d.closest('[data-mkl-fold="first"]').open; }), 'Set up opens the right part'); await shot(c, 'B2_first_time_' + tag); await fits(c);
  ok(await c.p.evaluate(() => [...document.querySelectorAll('[data-mkl-first] a')].every(a => /^https:\/\//.test(a.href) && a.target === '_blank' && /noopener/.test(a.rel))), 'direct links, each in a new tab');
  const f = '[data-mkl-form="tiktok"] '; await press(c, f + 'button'); ok(/Paste both/.test(await txt(c, f)), 'nothing typed: says so'); await c.p.fill(f + '[name="id"]', 'awkey12345'); await c.p.fill(f + '[name="secret"]', 'short'); await press(c, f + 'button'); await until(async () => /whole secret/.test(await txt(c, f)));
  ok(await c.p.inputValue(f + '[name="id"]') === 'awkey12345' && await c.p.inputValue(f + '[name="secret"]') === '' && await c.p.getAttribute(f + '[name="secret"]', 'type') === 'password', 'a wrong secret: says so, the ID stays, the secret does not come back');
  await c.p.fill(f + '[name="secret"]', 'madeup-secret-1'); await press(c, f + 'button'); await until(async () => /Saved/.test(await txt(c, f))); ok(S.setup.app === 'tiktok' && !(await c.p.content()).includes('madeup-secret-1'), 'saved; the page keeps nothing'); await until(async () => /^TikTok\s+Connect$/.test((await rowT(c, 'tiktok')).trim())); ok(/Connect$/.test((await rowT(c, 'tiktok')).trim()), 'now the row has its Connect button', await rowT(c, 'tiktok'));
  await c.p.evaluate(() => { const d = document.querySelector('[data-mkl-fold="facebook"]'); d.open = true; }); await sleep(150); await press(c, '[data-mkl-fold="facebook"] [data-mkl="copy"]'); ok(/Copied|Copy it by hand/.test(await txt(c, '[data-mkl-fold="facebook"] .mkl-cp')), 'Copy the address');
  await c.p.evaluate(() => { document.querySelector('[data-mkl-fold="onekey"]').open = true; }); ok(await has(c, '#fbl-key'), 'the one-key way for Facebook is still there'); await c.p.evaluate(() => { document.querySelector('[data-mkl-fold="first"]').open = false; });
  ok(await gone(c, '[data-mkl-row="tiktok"] button', 'www.tiktok.com'), 'TikTok: Connect goes to TikTok'); await c.load(); await go(c, 'connect'); await until(() => has(c, '[data-mkl-row="facebook"] button'));
  ok(await gone(c, '[data-mkl-row="facebook"] button', 'www.facebook.com'), 'Facebook: Connect goes to Facebook');
  S.rows.facebook.pick = [{ id: '1', name: 'Sample Builders' }, { id: '2', name: 'Second Page' }]; await c.load('#gc-connect=fb-pick'); await until(() => has(c, '[data-mkl="fb-pick"]')); ok(await sec(c) === 'connect' && /Pick our Page/.test(await txt(c, '.gmt-body')), 'back from Facebook: the Connect page opens by itself and asks which Page'); await shot(c, 'B3_pick_page_' + tag); await fits(c);
  await press(c, '[data-mkl="fb-pick"]', 'Sample Builders'); await until(async () => /Connected as/.test(await rowT(c, 'facebook'))); ok(/Connected as Sample Builders and @samplebuilders/.test(await rowT(c, 'facebook')) && /Facebook and Instagram are connected/.test(await txt(c, '.gmt-body')), 'picked: green, with the names', await rowT(c, 'facebook'));
  ok(await gone(c, '[data-mkl-row="google"] button', 'accounts.google.com') && JSON.stringify(S.starts) === '[["mail","youtube"]]', 'one Connect Google asks for mail and YouTube, not Drive', S.starts);
  await c.load('#gc-connect=google-other'); await until(async () => /different Google account/.test(await txt(c, '.gmt-body'))); ok(true, 'the wrong Google account: says so');
  Object.assign(S.g.admin, { connected: true, as: 'avery@example.test', drive: true }); await c.load(); await go(c, 'connect'); await until(async () => /One more OK/.test(await rowT(c, 'google'))); ok(/Connected as avery@example.test. One more OK is needed for your e-mail and YouTube/.test(await rowT(c, 'google')), 'connected before for Drive: asked once more, only here', await rowT(c, 'google'));
  Object.assign(S.g.admin, { mail: true, youtube: true });
  S.starts = []; ok(await gone(c, '[data-mkl-row="business"] button', 'accounts.google.com') && JSON.stringify(S.starts) === '[["business"]]', 'Business Profile has its own sign-in', S.starts); S.rows.business.wait = true;
  await c.load('#gc-connect=biz-wait'); await until(() => has(c, '[data-mkl="biz-check"]')); ok(/approve our request/.test(await rowT(c, 'business')), 'waiting for Google: says so'); await press(c, '[data-mkl="biz-check"]'); await until(() => has(c, '[data-mkl="biz-pick"]')); await press(c, '[data-mkl="biz-pick"]', 'Second place'); await until(async () => /Connected as Second place/.test(await rowT(c, 'business'))); ok(/Connected as Second place/.test(await rowT(c, 'business')), 'approved, picked, connected', await rowT(c, 'business')); await shot(c, 'B4_connected_' + tag); await fits(c);
  await c.p.evaluate(() => { document.querySelector('[data-mkl-fold="off"]').open = true; }); await sleep(100); await press(c, '[data-mkl="off"][data-id="facebook"]'); ok(S.rows.facebook.on && /Press again/.test(await txt(c, '[data-mkl="off"][data-id="facebook"]')), 'Disconnect asks for a second press, no pop-up'); await press(c, '[data-mkl="off"][data-id="facebook"]'); await until(async () => !/Connected/.test(await rowT(c, 'facebook'))); ok(!S.rows.facebook.on && /Connect/.test(await rowT(c, 'facebook')), 'disconnected');
  /* YouTube with Google */
  await go(c, 'youtube'); await until(async () => /321 subscribers/.test(await txt(c, '[data-mkc-ours]'))); ok(/4,444 views/.test(await txt(c, '[data-mkc-ours]')), 'YouTube: subscribers and views'); await c.p.fill('[data-mkc-form="find"] input', 'metal roof'); await press(c, '[data-mkc-form="find"] button'); await until(() => has(c, '[data-mkc-hits] .mkc-v')); ok(S.search === 'metal roof' && /A roof in one day/.test(await txt(c, '[data-mkc-hits]')), 'the search shows videos inside the CRM'); await press(c, '[data-mkc-hits] .mkc-v'); ok(await c.p.evaluate(() => /embed\/srchVID0001/.test((document.querySelector('[data-mkc-player] iframe') || {}).src || '')), 'and plays one'); await shot(c, 'B5_youtube_search_' + tag); await fits(c);
}
/* anybody's own Google card (Settings, Google Docs) */
async function card(c, tag){
  await c.p.evaluate(() => window._gcConnectGoogleCal()); await until(() => has(c, '#gc-mkl-sheet [data-mkl="g-go"]')); await shot(c, 'B6_my_google_' + tag); S.starts = []; ok(await gone(c, '#gc-mkl-sheet [data-mkl="g-go"]', 'accounts.google.com') && JSON.stringify(S.starts) === '[["drive"]]', 'a PM connects his own Google from Settings: Docs only, not his mail', S.starts);
  Object.assign(S.g.pm, { connected: true, as: 'pat@example.test', mail: true, drive: true }); await c.load('#gc-connect=google-ok');  await until(async () => /Connected as pat@example.test/.test(await txt(c, '#gc-mkl-sheet'))); ok(/Google is connected/.test(await txt(c, '#gc-mkl-sheet')), 'back: his card says connected');
  await press(c, '[data-mkl="g-off"]'); ok(S.g.pm.connected, 'Disconnect needs two presses'); await press(c, '[data-mkl="g-off"]'); await until(() => has(c, '#gc-mkl-sheet [data-mkl="g-go"]')); ok(!S.g.pm.connected, 'disconnected'); await c.p.keyboard.press('Escape'); ok(!(await has(c, '#gc-mkl-sheet')), 'Escape closes it');
  await c.p.evaluate(() => window._gcConnectGoogleCal('away')); await until(() => has(c, '#gc-mkl-sheet [data-mkl="g-go"]')); S.starts = []; ok(await gone(c, '#gc-mkl-sheet [data-mkl="g-go"]', 'accounts.google.com') && JSON.stringify(S.starts) === '[["away"]]', 'the away reply asks for the away reply only', S.starts); await c.load();
  S.g.pm.can = false; await c.p.evaluate(() => window._gcGoogle.open()); await until(async () => /An admin has to do/.test(await txt(c, '#gc-mkl-sheet'))); ok(!(await has(c, '#gc-mkl-sheet [data-mkl="g-go"]')), 'not set up yet: no button, one line who must do what'); await press(c, '#gc-mkl-sheet [data-mkl="close"]'); ok(!(await has(c, '#gc-mkl-sheet')), 'Close');
}
const w = await H.world(build, ['gc-patch-mkt', 'gc-patch-mkt2', 'gc-patch-soc', 'gc-patch-mm', 'gc-patch-mktconn'].concat(PART === 'A' ? [] : ['gc-patch-mktlink']), FN, KV);
try {
  if (/all|A/.test(PART)) {
    for (const [who, ph] of [['admin', false], ['admin', true], ['mm', false], ['mm', true]]) { const tag = who + (ph ? '_phone' : '_computer'); console.log('A. ' + tag); reset(); const c = await open(w, who, ph); await partA(c, tag); calm(c, tag); await c.ctx.close(); }
    console.log('A. pm'); reset(); const p = await open(w, 'pm', false); S.calls = []; await go(p, 'home'); await sleep(500); ok(!(await has(p, '[data-mkc-auto]')) && !S.calls.some(x => x[0] === 'mkt-connect'), 'a PM: no auto marketing card, nothing asked', S.calls);
    await go(p, 'youtube'); ok(!(await has(p, '[data-mkc-ours]')), 'a PM: no YouTube page'); await go(p, 'media'); ok(!(await has(p, '[data-mkc-ready]')), 'a PM: no Ready to post'); calm(p, 'pm'); await p.ctx.close();
  }
  if (/all|B/.test(PART)) {
    for (const [who, ph] of [['admin', false], ['admin', true], ['mm', false], ['mm', true]]) { const tag = who + (ph ? '_phone' : '_computer'); console.log('B. ' + tag); resetB(); const c = await open(w, who, ph); await partB(c, tag); calm(c, tag); await c.ctx.close(); }
    for (const ph of [false, true]) { const tag = 'pm' + (ph ? '_phone' : '_computer'); console.log('B. ' + tag); resetB(); const c = await open(w, 'pm', ph); await go(c, 'connect'); ok(!(await has(c, '[data-mkl-row]')), 'a PM: no Connect page'); await card(c, tag); calm(c, tag); await c.ctx.close(); }
  }
} catch (e) { fail++; console.log('  FAIL the test stopped: ' + (e && e.stack || e)); }
await w.close(); console.log((fail ? 'FAIL ' : 'PASS ') + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
