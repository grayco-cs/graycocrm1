// test_MKTBUTTONS.mjs <build-dir> — patch MKTBUTTONS: 📣 Marketing → 🚀 One-tap marketing tools, in the offline harness
// (made-up data only, a fake cloud; nothing is read from or written to the live CRM; the AI call is stubbed — no key, no network).
//   A. an admin (desk): the card with the 7 tools on the Marketing home; 🧭 strategy with "Add details" that carries a
//      customer's name, phone and an amount → the prompt sent to the AI has GrayCo's companies, trades, service area,
//      reviews and recent job TYPES + CITIES, and NO price / amount / customer name / address / phone / e-mail / sub / note;
//      the answer (the stub slips in an amount and a phone) is shown scrubbed; 📋 Copy; 📝 Save to Marketing notes →
//      📝 Marketing notes → 🗄 Archive (kept, archived, never deleted).
//   B. ⚡ Scroll-stopping post: a topic is required; the result → 📝 Save as draft for approval = a DRAFT post (status draft),
//      nothing posted, nothing queued for approval, no posting call.
//   C. 🗓 30-day calendar → 🗓 Use this in the week plan: 30 draft posts (one a day, in the future), nothing posted.
//   D. the Marketing Manager profile (gc_staff profile marketing + mkt_active, at 390 px): sees the 7 tools, runs one; the prompt
//      has no customer data; no sideways scroll.
//   E. a PM (desk), a superintendent and the office (390 px): no card, _gcMktTools.can() false, open() does nothing.
//   No page errors; no alert / confirm / prompt dialogs.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_MKTBUTTONS.mjs <dir with index.html>
//        (GC_HARNESS = the offline harness_N.mjs; SHOTS = the screenshot folder)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.');
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/mktbuttons';
fs.mkdirSync(SHOTS, { recursive: true });
const H = await import(pathToFileURL(HARNESS).href), sleep = H.sleep;
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const until = async (fn, ms = 30000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch (e) {} await sleep(300); } return false; };

/* ── made-up people and jobs (the "customer" fields are bait: none may reach the AI) ── */
const acct = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADMIN = acct('u-wesley'), PM = acct('u-pm'), SUPER = acct('u-crew'), OFFICE = acct('u-office');
const MM = 'mm.tester@example.test';
H.ACCOUNTS[MM] = { id: 'u-mmtest', name: 'Test Marketing', role: 'staff' };
const daysAgo = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const BAIT = ['Zelda', 'Quartermaine', 'Bartholomew', 'Fennimore', '4821', 'Maple Ridge', '555-0123', '5550123', '555-0177', 'example.com', 'zq@', '48500', '48,500', '31000', '31,000', '9,000', 'margin', 'Acme Roofing Subs', 'gate code'];
const projects = [
  { id: 'P1', name: 'Quartermaine reroof', client: 'Zelda Quartermaine', address: '4821 Maple Ridge Dr, Germantown, TN 38138', phone: '901-555-0123', email: 'zq@example.com', contract: 48500, status: 'Completed', completedAt: daysAgo(12), type: 'Roof replacement', notes: 'internal: margin 32%, gate code 4411', sub: 'Acme Roofing Subs', pm: 'Demo PM' },
  { id: 'P2', name: 'Fennimore water loss', client: 'Bartholomew Fennimore', address: '77 Oak Hollow Cv, Bartlett, TN 38135', phone: '(901) 555-0177', contract: 31000, status: 'Completed', completedAt: daysAgo(30), type: 'Water damage', isInsurance: true, pm: 'Demo PM' },
  { id: 'P3', name: 'Open job', client: 'Someone Else', address: '9 Elm St, Memphis, TN', status: 'Active', contract: 12000, type: 'Kitchen remodel' }
];
const users = [
  { id: 'u1', name: H.ACCOUNTS[ADMIN].name, email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
  { id: 'u3', name: 'Demo Super', email: SUPER, role: 'Superintendent', active: true },
  { id: 'u4', name: 'Office Demo', email: OFFICE, role: 'Office', active: true }
];
const MKT_DOC = () => ({ cfg: { main: { id: 'main', at: new Date().toISOString(), gs: { gs_fb: true, gs_gbp: true, gs_review: true, gs_ads: true, gs_news: true, gs_social: true, gs_autopilot: true } } },
  reviews: { r1: { id: 'r1', author: 'A.', rating: 5, text: 'Great', at: new Date().toISOString() }, r2: { id: 'r2', author: 'B.', rating: 4, text: 'Good', at: new Date().toISOString() } } });
H.resetCloud();
H.cset('projects', projects); H.cset('users', users);
['leads', 'customers', 'schedule', 'estimates', 'expenses', 'punch', 'projectDocs', 'vendors', 'subs', 'invs'].forEach(k => H.cset(k, []));
H.cset('gc_mkt_v1', MKT_DOC());

/* ── the server, offline: the AI is a stub that records every request; the MM's soc calls answer from the fake cloud ── */
const AI = [];
const CAL = { days: Array.from({ length: 30 }, (_, i) => ({ day: i + 1, idea: 'Idea ' + (i + 1) + ': gutter check before storms', format: i % 2 ? 'Reel' : 'Photo', angle: 'Prevention', goal: i % 3 ? 'Trust' : 'Leads', caption: 'Day ' + (i + 1) + ' tip from GrayCo 🏠' })) };
H.onFn('claude-proxy', ({ body }) => {
  const p = String(((body && body.messages) || [])[0] && body.messages[0].content || '');
  AI.push({ body, prompt: p });
  let text = 'Positioning: the local team for roofs, storms and restoration.\nA roof like this costs $4,500 — call (901) 555-4433 or e-mail bob@example.com.\n- Post 3 times a week.';
  if (/30-day content calendar/.test(p)) text = JSON.stringify(CAL);
  else if (/scroll-stopping/.test(p)) text = JSON.stringify({ hook: 'That small roof stain is not small.', value: 'Water travels. Mold starts in 48 hours.', cta: 'Book a free roof inspection today.', caption: 'That small roof stain is not small. 💧\n\nWater travels. Mold starts in 48 hours.\n\nBook a free roof inspection today.', hashtags: '#BartlettTN #MemphisRoofing #GrayCo #RoofLeak' });
  return { content: [{ type: 'text', text }] };
});
const MMSTAFF = { email: MM, name: 'Test Marketing', role: 'staff', active: false, profile: 'marketing', mkt_active: true };
const OPS = [];
H.onFn('soc', ({ body }) => {
  const b = body && typeof body === 'object' ? body : {}; OPS.push(b.op);
  if (b.op === 'mm_boot') return { ok: true, role: 'marketing', name: 'Test Marketing', stage: 1, mm: { soldValues: true } };
  if (b.op === 'mm_kv_read') return { ok: true, value: H.cget(String(b.key)) || null };
  if (b.op === 'mm_kv_write') { H.cset(String(b.key), b.value); return { ok: true }; }
  if (b.op === 'mm_jobs') return { ok: true, jobs: projects.map(p => ({ id: p.id, name: 'Job · ' + p.id, city: p.address.split(',')[1].trim(), type: p.type, status: p.status, completedAt: p.completedAt || '', isInsurance: !!p.isInsurance })), photos: [] };
  return { ok: true, configured: false, items: [], rows: [], list: [] };
});

const OPEN = [];
async function launch(name, email, o = {}){
  let c, t = 0; for (;;) { try { c = await H.computer(name, Object.assign({ build }, o)); break; } catch (e) { if (++t > 3) throw e; await sleep(3000); } }
  OPEN.push(c);
  if (email === MM) await c.ctx.route(u => /\/rest\/v1\/gc_staff/.test(u), async r => {
    const u = new URL(r.request().url()), e = decodeURIComponent((u.searchParams.get('email') || '').replace(/^eq\./, ''));
    const row = e === MM ? [MMSTAFF] : (H.ACCOUNTS[e] ? [{ email: e, name: H.ACCOUNTS[e].name, role: H.ACCOUNTS[e].role, active: true, profile: '' }] : []);
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(row) });
  });
  ok(await H.signIn(c, email, 60000), name + ' signs in');
  await until(() => c.page().evaluate(() => !!(window._gcMktExt && window._gcMktTools && window._gcMktExt.VIEWS.socweek)), 90000);
  return c;
}
async function mktHome(c){
  const p = c.page();
  await until(() => p.evaluate(() => { if (document.querySelector('.gmt') && window._gcMktExt.UI.root && window._gcMktExt.UI.root.isConnected) return true; try { window._setView('marketing'); } catch (e) {} return false; }), 60000);
  await p.evaluate(() => { try { if (window._gcMktExt.UI.sec !== 'home') window._gcMkt.go('home'); } catch (e) {} });
  await until(() => p.evaluate(() => window._gcMktExt.UI.sec === 'home' && !!document.querySelector('.gmt-body')), 20000);
  await sleep(1200);
}
const cardInfo = c => c.page().evaluate(() => { const k = document.querySelector('.gmt [data-gmb-card]'); return { card: !!k, n: k ? k.querySelectorAll('[data-gmb="open"]').length : 0, ids: k ? [...k.querySelectorAll('[data-gmb="open"]')].map(b => b.getAttribute('data-gmb-tool')) : [], can: window._gcMktTools.can() }; });
const click = (c, sel) => c.page().evaluate(sel => { const e = document.querySelector(sel); if (!e) return false; e.click(); return true; }, sel);
const sheetText = c => c.page().evaluate(() => { const o = document.querySelector('#gc-gmb-sheet [data-gmb-out]'); return o ? o.textContent : ''; });
const msg = c => c.page().evaluate(() => { const m = document.querySelector('#gc-gmb-sheet [data-gmb-msg]'); return m ? m.textContent : ''; });
const doc = c => c.page().evaluate(() => JSON.parse(JSON.stringify(window._gcMktExt.MK.doc)));
const noBait = t => BAIT.filter(b => t.toLowerCase().indexOf(b.toLowerCase()) >= 0);
const MONEY_RX = /\$\s?\d|\b\d{1,3}(,\d{3})+\b/;
async function runTool(c, id, details){
  const n0 = AI.length;
  await c.page().evaluate(id => document.querySelector('.gmt [data-gmb-tool="' + id + '"]').click(), id);
  await until(() => c.page().evaluate(() => !!document.querySelector('#gc-gmb-sheet [data-gmb-details]')), 5000);
  if (details != null) await c.page().fill('#gc-gmb-details', details);
  await click(c, '#gc-gmb-sheet [data-gmb="run"]');
  await until(async () => AI.length > n0 && !!(await sheetText(c)), 20000);
  return AI[AI.length - 1];
}
const noDialogs = c => !c.dialogs.length;

try {
  /* ══ A. admin, desk ══ */
  console.log('A. admin (desk): 7 tools, the context, no customer data, notes');
  const ad = await launch('Admin', ADMIN);
  await until(() => ad.page().evaluate(() => (window._crm && (window._crm.projects || []).length >= 3)), 60000);
  await mktHome(ad);
  const A1 = await until(async () => { const i = await cardInfo(ad); return i.card ? i : null; }, 30000) || await cardInfo(ad);
  ok(A1.card && A1.n === 7 && A1.can, 'admin: the "🚀 One-tap marketing tools" card with 7 buttons', A1);
  ok(JSON.stringify(A1.ids) === JSON.stringify(['strategy', 'audience', 'authority', 'pillars', 'calendar', 'post', 'convert']), 'the 7 tools in the owner\'s order', A1.ids);
  await ad.page().screenshot({ path: path.join(SHOTS, 'mktbuttons_admin_desk_home.png'), fullPage: false });
  const r1 = await runTool(ad, 'strategy', 'call Zelda Quartermaine at 901-555-0123 about the $9,000 job, zq@example.com');
  const P1 = r1.prompt;
  ok(noBait(P1).length === 0, 'the prompt has no customer name / address / phone / e-mail / amount / sub / note', noBait(P1));
  ok(!MONEY_RX.test(P1), 'the prompt has no dollar amount', P1.match(MONEY_RX));
  ok(/GrayCo Construction Services/.test(P1) && /GrayCo Mitigation/.test(P1) && /GrayCo Environmental/.test(P1), 'the prompt names the 3 companies');
  ok(/roofing/i.test(P1) && /Germantown/.test(P1) && /water damage in Bartlett/i.test(P1), 'the prompt has recent job TYPES + CITIES (roofing in Germantown, water damage in Bartlett)', (P1.match(/Recently finished[^\n]*/) || [''])[0]);
  ok(/Reviews on file: 2, average 4\.5 stars/.test(P1) && /service area/i.test(P1), 'the prompt has the review count / rating on file and the service area', (P1.match(/Reviews[^\n]*/) || [''])[0]);
  ok(/social media strategy/i.test(P1) && /no prices/i.test(P1), 'the tool\'s ask and the rules are in the prompt');
  ok(!r1.body.model || typeof r1.body.model === 'string', 'the call goes through claude-proxy (the Marketing writer)');
  const out1 = await sheetText(ad);
  ok(out1 && !MONEY_RX.test(out1) && !/555-4433|bob@example/.test(out1), 'the answer is shown scrubbed: no amount, no phone, no e-mail', out1.slice(0, 200));
  await click(ad, '#gc-gmb-sheet [data-gmb="copy"]'); await sleep(400);
  ok(/Copied|copy/i.test(await msg(ad)), '📋 Copy answers', await msg(ad));
  await click(ad, '#gc-gmb-sheet [data-gmb="note"]'); await sleep(400);
  let d = await doc(ad), notes = Object.values(d.mknotes || {});
  ok(notes.length === 1 && notes[0].tool === 'strategy' && notes[0].archived === false && noBait(JSON.stringify(notes[0])).length === 0, '📝 Save to Marketing notes: one note, no customer data', notes.map(n => ({ tool: n.tool, archived: n.archived })));
  await ad.page().screenshot({ path: path.join(SHOTS, 'mktbuttons_admin_desk_result.png'), fullPage: false });
  await click(ad, '#gc-gmb-sheet [data-gmb="close"]'); await sleep(300);
  await click(ad, '.gmt [data-gmb="notes"]'); await sleep(400);
  ok(await ad.page().evaluate(() => document.querySelectorAll('#gc-gmb-sheet [data-gmb-note]').length === 1), '📝 Marketing notes lists the note');
  await click(ad, '#gc-gmb-sheet [data-gmb="note-arch"]'); await sleep(400);
  d = await doc(ad); notes = Object.values(d.mknotes || {});
  ok(notes.length === 1 && notes[0].archived === true && !notes[0].del, '🗄 Archive keeps the note (archived, not deleted)', notes);
  ok(await ad.page().evaluate(() => !document.querySelector('#gc-gmb-sheet [data-gmb="note-del"]') && ![...document.querySelectorAll('#gc-gmb-sheet button')].some(b => /delete|remove/i.test(b.textContent))), 'there is no Delete for a note');
  await click(ad, '#gc-gmb-sheet [data-gmb="close"]');

  /* ══ B. a post → a draft ══ */
  console.log('B. ⚡ Scroll-stopping post → a draft for approval (not posted)');
  await ad.page().evaluate(() => document.querySelector('.gmt [data-gmb-tool="post"]').click()); await sleep(300);
  const nB = AI.length; await click(ad, '#gc-gmb-sheet [data-gmb="run"]'); await sleep(500);
  ok(AI.length === nB && /Type what the post is about/.test(await msg(ad)), 'a topic is required (no call without one)', await msg(ad));
  await click(ad, '#gc-gmb-sheet [data-gmb="close"]');
  const fn0 = ad.fn.length;
  const rB = await runTool(ad, 'post', 'why a small roof leak turns into mold');
  ok(/Topic: why a small roof leak turns into mold/.test(rB.prompt) && noBait(rB.prompt).length === 0, 'the topic is in the prompt; no customer data');
  const outB = await sheetText(ad);
  ok(/That small roof stain/.test(outB) && /free roof inspection/i.test(outB) && /#BartlettTN/.test(outB), 'the post: hook, value, call to action, hashtags', outB);
  const postsBefore = Object.keys((await doc(ad)).posts || {}).length;
  await click(ad, '#gc-gmb-sheet [data-gmb="draft"]'); await sleep(600);
  d = await doc(ad);
  const drafts = Object.values(d.posts || {}).filter(p => p.mktTool === 'post');
  ok(drafts.length === 1 && drafts[0].status === 'draft' && !drafts[0].apprId && !drafts[0].postedAt && Object.keys(d.posts).length === postsBefore + 1, '📝 Save as draft for approval: one DRAFT post (not sent, not approved, not posted)', drafts.map(p => ({ st: p.status, appr: p.apprId })));
  await ad.page().screenshot({ path: path.join(SHOTS, 'mktbuttons_admin_desk_post_draft.png'), fullPage: false });
  await sleep(1500);
  const after = ad.fn.slice(fn0).filter(f => f.name !== 'claude-proxy');
  ok(!after.filter(f => f.name !== 'autotakeoff' /* the plan reader's own background list (queue-claim), nothing of Marketing */).some(f => /approv|publish|post_now|queue|send/i.test(String((f.body && (f.body.op || f.body.action)) || '')) || /^(mkt|soc|appr|approval)/.test(f.name) && f.body && /queue|approve/.test(String(f.body.op))), 'no posting / approval / send call was made', after.map(f => f.name + ':' + ((f.body && (f.body.op || f.body.action)) || '')));
  const q = H.cget('gc_approval_queue');
  ok(!q || !JSON.stringify(q).includes(drafts[0] && drafts[0].id), 'nothing on the approvals queue');

  /* ══ C. the 30-day calendar → the week plan as drafts ══ */
  console.log('C. 🗓 30-day calendar → Use this in the week plan (drafts)');
  await click(ad, '#gc-gmb-sheet [data-gmb="close"]');
  const rC = await runTool(ad, 'calendar', '');
  ok(/30-day content calendar/.test(rC.prompt) && noBait(rC.prompt).length === 0, 'the calendar prompt; no customer data');
  ok(/Day 1 — Idea 1/.test(await sheetText(ad)) && /Format: Photo/.test(await sheetText(ad)), 'the calendar shows day, idea, format, angle, goal');
  await click(ad, '#gc-gmb-sheet [data-gmb="plan"]'); await sleep(800);
  d = await doc(ad);
  const cal = Object.values(d.posts || {}).filter(p => p.mktTool === 'calendar');
  const now = Date.now();
  ok(cal.length === 30 && cal.every(p => p.status === 'draft' && Date.parse(p.scheduleAt) > now) && new Set(cal.map(p => p.scheduleAt.slice(0, 10))).size === 30, '30 draft posts, one a day, all in the future, none sent', { n: cal.length, st: [...new Set(cal.map(p => p.status))] });
  await click(ad, '#gc-gmb-sheet [data-gmb="plan"]'); await sleep(300);
  ok(Object.values((await doc(ad)).posts || {}).filter(p => p.mktTool === 'calendar').length === 30, 'a second tap does not add them twice');
  await ad.page().screenshot({ path: path.join(SHOTS, 'mktbuttons_admin_desk_calendar.png'), fullPage: false });
  ok(noDialogs(ad) && !ad.errs.length, 'admin: no dialogs, no page errors', { d: ad.dialogs, e: ad.errs.slice(0, 3) });

  /* ══ D. the Marketing Manager, 390 px ══ */
  console.log('D. the Marketing Manager profile (390 px)');
  const mm = await launch('Marketing Manager', MM, { mobile: true });
  ok(await mm.page().evaluate(() => !!(window._gcIsMM && window._gcIsMM())), 'signed in as the Marketing Manager profile (by role: profile marketing + mkt_active)');
  await mktHome(mm);
  const D1 = await until(async () => { const i = await cardInfo(mm); return i.card ? i : null; }, 30000) || await cardInfo(mm);
  ok(D1.card && D1.n === 7 && D1.can, 'the Marketing Manager sees the 7 tools', D1);
  await mm.page().screenshot({ path: path.join(SHOTS, 'mktbuttons_mm_390_home.png'), fullPage: false });
  await until(() => mm.page().evaluate(() => (window._gcMktExt.projects() || []).length >= 3), 15000);
  const rD = await runTool(mm, 'audience', 'focus on Zelda Quartermaine and $48,500 roofs');
  ok(noBait(rD.prompt).length === 0 && !MONEY_RX.test(rD.prompt), 'his prompt has no customer data or amount', noBait(rD.prompt));
  ok(/homeowners, property managers, insurance customers/.test(rD.prompt) && /GrayCo Environmental/.test(rD.prompt), 'the audience tool with GrayCo\'s context');
  const wide = await mm.page().evaluate(() => { const p = document.querySelector('#gc-gmb-sheet .gmb-p'); return { doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, sheet: p ? p.scrollWidth - p.clientWidth : 0 }; });
  ok(wide.doc <= 0 && wide.sheet <= 0, '390 px: no sideways scroll', wide);
  await mm.page().screenshot({ path: path.join(SHOTS, 'mktbuttons_mm_390_result.png'), fullPage: false });
  ok(noDialogs(mm) && !mm.errs.length, 'Marketing Manager: no dialogs, no page errors', { d: mm.dialogs, e: mm.errs.slice(0, 3) });

  /* ══ E. PM, super, office — none ══ */
  console.log('E. a PM (desk), a superintendent and the office (390 px): no tools');
  for (const [nm, em, o] of [['PM', PM, {}], ['Superintendent', SUPER, { mobile: true }], ['Office', OFFICE, { mobile: true }]]) {
    const c = await launch(nm, em, o);
    await mktHome(c); await sleep(1500);
    const i = await cardInfo(c);
    await c.page().evaluate(() => window._gcMktTools.open('strategy')); await sleep(300);
    const sh = await c.page().evaluate(() => !!document.getElementById('gc-gmb-sheet'));
    ok(!i.card && !i.can && !sh, nm + ': no tools card, can() false, open() does nothing', Object.assign({ sheet: sh }, i));
    if (nm !== 'Office') await c.page().screenshot({ path: path.join(SHOTS, 'mktbuttons_' + nm.toLowerCase() + (o.mobile ? '_390' : '_desk') + '_none.png'), fullPage: false });
    ok(!c.errs.length, nm + ': no page errors', c.errs.slice(0, 3));
  }
} catch (e) { fail++; console.log('  ✗ FAIL the test stopped: ' + (e && e.stack || e)); }
for (const c of OPEN) { try { await c.ctx.close(); } catch (e) {} }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
