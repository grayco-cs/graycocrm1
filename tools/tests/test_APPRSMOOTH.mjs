// test_APPRSMOOTH.mjs <build-dir> — patch APPRSMOOTH (owner 12/8, iPhone Home-Screen app, the ✅ Approvals tab: "Feels glitchy and
// like a pop up, not smooth"). Offline harness, made-up data only (an admin, a dozen demo jobs, five customer e-mails waiting — one a
// website lead's first e-mail, escalated —, three sub invoices). An emulated iPhone (390×844 and 430×932, the status bar simulated
// at 47 px) opens ✅ Approvals from the Field bar. Run on the build BEFORE the patch (git: the commit before tools/patch_APPRSMOOTH.py
// was added, else HEAD) and on this one; the checks are on this one, the numbers of both are printed.
//   A. node: the block is tools/apprsmooth_block.js word for word; re-running the patch says "already patched"; the CRM page's
//      sales rules are salesguard.js's word for word; no new alert / confirm / prompt; no repeating timer, no navy, no model names.
//      A website "lead" that is a marketing / revenue company's sales pitch is screened (rules alone, no AI); real customers pass.
//   B. the page: no blank band (the header's text starts right under the status bar), no slide-in animation, the page fills the
//      screen above the bottom bar; the first card's buttons are fully on screen above the bottom bar; opening it nothing moves
//      after the first frame (the first card and its ✅ Approve stay put; layout-shift total ~0); compact card: one line of
//      badges with "escalated" and "Admin", a one-line title "First e-mail to new lead — <name>", the address once, 2 lines of
//      the e-mail + More, three different buttons (✅ Approve · 🔕 Approve, don't send · ✕ Don't approve).
//   C. refresh: a refresh with nothing new redraws nothing; a real change (another item) keeps the scroll position.
//   D. answer in place: ✅ Approve folds the card into "✓ Approved · ↩ Undo" at once (no pop-up, no sheet, the list does not jump);
//      ↩ Undo brings it back and nothing was sent; approved again it goes through after 5 s (sent); ✕ Don't approve → not sent;
//      🔕 Approve, don't send → recorded with nothing sent; no dialog at all.
// Usage: node test_APPRSMOOTH.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs; SHOTS = a folder for screenshots)
import fs from 'fs'; import path from 'path'; import os from 'os'; import { pathToFileURL } from 'url'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const SHOTS = process.env.SHOTS || '';
const build = path.resolve(process.argv[2] || '.');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
function baseRef(){ if (process.env.GC_BASE_REF) return process.env.GC_BASE_REF; /* a named version to compare with (a repository without the old history) */ try { const c = execFileSync('git', ['-C', ROOT, 'log', '-n1', '--diff-filter=A', '--format=%H', '--', 'tools/patch_APPRSMOOTH.py'], { encoding: 'utf8' }).trim(); if (c) return c + '^'; } catch (e) {} return 'HEAD'; }

/* ── A. node ── */
console.log('A. node');
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const BLOCK = fs.readFileSync(path.join(ROOT, 'tools/apprsmooth_block.js'), 'utf8');
{
  const m = T.match(/<script id="gc-patch-apprsmooth">\n([\s\S]*?)<\/script>/);
  ok(m && m[1] === BLOCK, 'the APPRSMOOTH block is tools/apprsmooth_block.js word for word');
  ok((T.match(/\/\* APPRSMOOTH \*\//g) || []).length === 3, 'the AP2 redraw and APPRNOSEND changes are marked (3)', (T.match(/\/\* APPRSMOOTH \*\//g) || []).length);
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'apprsmooth-'));
  fs.copyFileSync(path.join(build, 'index.html'), path.join(tmp, 'index.html'));
  let out = ''; try { out = execFileSync('python3', [path.join(ROOT, 'tools/patch_APPRSMOOTH.py'), path.join(tmp, 'index.html')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
  ok(/already patched/.test(out) && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8') === T, 're-running the patch: "already patched", nothing changed', out);
  fs.rmSync(tmp, { recursive: true, force: true });
  const sg = fs.readFileSync(path.join(ROOT, 'netlify/functions/_lib/salesguard.js'), 'utf8');
  const rules = t => t.slice(t.indexOf('/* RULES-BEGIN'), t.indexOf('/* RULES-END */'));
  ok(rules(T) === rules(sg) && /patch APPRSMOOTH/.test(rules(T)), 'the CRM page\'s sales rules = salesguard.js\'s, word for word (with the APPRSMOOTH rules)');
  const calls = t => (t.match(/(^|[^.\w$])(alert|confirm|prompt)\s*\(/g) || []).length;
  let baseHtml = ''; try { baseHtml = execFileSync('git', ['-C', ROOT, 'show', baseRef() + ':index.html'], { encoding: 'utf8', maxBuffer: 256 << 20 }); } catch (e) {}
  /* the build without this patch's own text (the block; the AP2 / APPRNOSEND lines carry no dialog either) — on a merged build the
     commit before the patch is another branch, so its count is shown but not compared */
  const noBlk = T.replace(/<script id="gc-patch-apprsmooth">[\s\S]*?<\/script>/, '').split('\n').filter(l => !/\/\* APPRSMOOTH \*\//.test(l)).join('\n');
  const markLines = T.split('\n').filter(l => /\/\* APPRSMOOTH \*\//.test(l)).join('\n');
  ok(baseHtml && !/__GC_PATCH_APPRSMOOTH__/.test(baseHtml) && calls(BLOCK) === 0 && calls(markLines) === 0 && calls(T) === calls(noBlk), 'no new pop-ups: no alert / confirm / prompt in the block or the changed lines (' + calls(T) + ' in the page, ' + calls(baseHtml) + ' before the patch)', [calls(T), calls(noBlk), calls(baseHtml)]);
  const src = BLOCK + fs.readFileSync(path.join(ROOT, 'tools/patch_APPRSMOOTH.py'), 'utf8');
  ok(!/setInterval\s*\(/.test(src) && !/fetch\s*\(/.test(src), 'no repeating timer and no cloud call in the block');
  ok(!/claude-|sonnet|opus|haiku|gpt-?\d/i.test(src) && !/navy|#1e3a8a|#172554|#1e1b4b|#0f2440|#0b1f3a|#14213d|#1e40af/i.test(src), 'no model names, no navy');
}
{
  for (const k of Object.keys(require.cache)) if (/salesguard/.test(k)) delete require.cache[k];
  const g = require(path.join(ROOT, 'netlify/functions/_lib/salesguard.js'));
  const PITCH = [
    'Hi there, I run a revenue growth company that partners with roofing and restoration contractors. We typically add $50k-$150k in monthly revenue within 90 days by installing a done-for-you sales system. Would you be open to a short call this week to see if it\'s a fit?',
    'Hello, my team specializes in revenue acceleration for home improvement contractors. We install a predictable client acquisition system so you can scale past $2M a year. Are you taking on more projects right now? Let me know a good time to talk.',
    'Quick question - are you looking to grow your roofing business this year? We\'ve helped 120+ contractors add 6 figures in revenue with our marketing system. Happy to show you how.',
    'Hi, I wanted to reach out about scaling your construction company. Our revenue team builds outbound marketing campaigns for contractors that generate qualified estimate requests. Do you have 10 minutes Thursday?',
    'We are a performance marketing company. We fill your pipeline with homeowners who need roof replacements. No retainers, pay per booked job. Can I send over some case studies?'
  ];
  const REAL = [
    'I have a leak in my kitchen ceiling after the storm, need someone to look at the roof asap',
    'Looking for an estimate to remodel our bathroom, budget is about $15k. Can you call me?',
    'Need a quote for a new roof on my rental property, 2000 sq ft, insurance claim with State Farm',
    'We are a property management company with 40 units and need a contractor to repair water damage in two apartments. Please call.',
    'We\'re closing on a house for $250k next month and need an inspection of the roof',
    'Our business is growing and we need to expand our office building, looking for a general contractor bid',
    'My restaurant does about $2M in sales a year and the kitchen hood area has water damage from the roof',
    'Hi, I\'m looking to grow my family and need to add a bedroom to my house. Can you give me an estimate?'
  ];
  const site = t => ({ email: 'someone@example.com', address: '' });
  const res = [];
  for (const t of PITCH) res.push([t.slice(0, 40), (await g.judge(t, site(t), { ai: false })).kind]);
  ok(res.every(r => r[1] === 'sales'), 'a website "lead" selling revenue / marketing services is screened by the rules alone (' + res.length + ' pitches)', res);
  const rr = []; for (const t of REAL) rr.push([t.slice(0, 40), (await g.judge(t, site(t), { ai: false })).kind]);
  ok(rr.every(r => r[1] === ''), 'real customers (leak, remodel, claim, a property manager, "$2M in sales", "grow my family" …) still pass', rr);
}

/* ── B–D. the browser ── */
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin');
const ANAME = H.ACCOUNTS[ADMIN].name;
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const LEAD = 'Sample Person', LEADMAIL = 'sample.person@example.com';
function seed(){
  H.resetCloud();
  const projects = []; for (let i = 0; i < 12; i++) projects.push({ id: 'P' + i, name: 'Demo Job ' + i, client: 'Sample Customer ' + i, address: (100 + i) + ' Demo St', pm: i % 2 ? 'Demo PM' : ANAME, status: 'Active', commissionSource: 'company' });
  H.cset('projects', projects);
  H.cset('users', [{ id: 'u1', name: ANAME, email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
  const q = (id, kind, extra) => Object.assign({ id, kind, jobId: 'P1', jobName: 'Demo Job 1', pm: '', pmEmail: '', channel: 'email', to: 'customer@example.com', subject: 'Made-up subject', html: '<p>Made-up e-mail text.</p>', text: 'Made-up e-mail text.', attachments: [], steps: ['admin'], step: 'admin', approvals: [], status: 'waiting', createdAt: ago(80), updatedAt: ago(80), meta: {} }, extra);
  const body = 'Hi, thanks for reaching out to GrayCo Construction. We received your request and a GrayCo estimator will call you shortly to set up a free inspection and give you an exact price. If water is coming in right now, please call our office.';
  H.cset('gc_approval_queue', [
    q('appr_web_A1', 'lead_first_contact', { jobId: 'LEADIN-A1', jobName: 'Website lead — ' + LEAD, to: LEADMAIL, subject: 'GrayCo Construction — we received your request', text: body, html: '<p>' + body + '</p>', escalated: true, escalatedAt: ago(30), meta: { name: LEAD, email: LEADMAIL, address: '123 Sample Ln, Demo City', message: 'Need a roof estimate' } }),
    q('appr_t2', 'portal_docs', { title: 'New in your GrayCo portal: Sample_Doc.pdf', createdAt: ago(5), updatedAt: ago(5) }),
    q('appr_t3', 'invoice', { title: 'Invoice #1001 $2,400 to Sample Customer 3', jobId: 'P3', jobName: 'Demo Job 3', createdAt: ago(10), updatedAt: ago(10) }),
    q('appr_t4', 'thank_you', { jobId: 'P4', jobName: 'Demo Job 4', createdAt: ago(2), updatedAt: ago(2) }),
    q('appr_t5', 'final_reminder', { jobId: 'P5', jobName: 'Demo Job 5', createdAt: ago(20), updatedAt: ago(20) })
  ]);
  H.cset('gc_sub_approvals', [0, 1, 2].map(i => ({ id: 'invId:SI' + i, invId: 'SI' + i, amt: 500 + i, pid: 'P' + i * 2, sub: 'Made-up Sub ' + i + ' LLC', desc: 'Bill #' + i, pmName: ANAME, status: 'pending_pm', matched: true, createdAt: Date.now() - 3600e3 })));
  H.cset('invoices', [0, 1, 2].map(i => ({ id: 'SI' + i, type: 'sub', pid: 'P' + i * 2, sub: 'Made-up Sub ' + i + ' LLC', amt: 500 + i, status: 'received' })));
  ['subs', 'expenses', 'customers', 'schedule', 'estimates', 'vendors', 'leads', 'gc_expense_approvals'].forEach(k => H.cset(k, []));
}
/* the portal function's approval answers, on the same in-memory cloud; every decision is logged */
const DECIDED = [];
H.onFn('portal', ({ body }) => {
  const b = body || {};
  if (b.action !== 'approval') return { ok: true };
  const l = H.cget('gc_approval_queue') || [], x = l.find(y => y.id === b.id), t = new Date().toISOString();
  if (b.op === 'list') return { ok: true, items: l };
  if (!x) return { ok: false, error: 'That approval is not on the list any more.' };
  DECIDED.push({ id: b.id, op: b.op, noSend: !!(b.noSend || (b.extra && b.extra.noSend)) });
  if (b.op === 'approve' && (b.noSend || (b.extra && b.extra.noSend))) { x.status = 'recorded'; x.updatedAt = t; H.cset('gc_approval_queue', l); return { ok: true, noSend: true, item: x }; }
  if (b.op === 'approve') { x.status = 'sent'; x.sentAt = t; x.updatedAt = t; H.cset('gc_approval_queue', l); return { ok: true, sent: true, item: x }; }
  if (b.op === 'reject') { x.status = 'rejected'; x.updatedAt = t; H.cset('gc_approval_queue', l); return { ok: true, item: x }; }
  return { ok: true };
});

const IPH = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6.1 Mobile/15E148 Safari/604.1';
const SAT = 47;
const INIT = `(() => { const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} };
  d(Navigator.prototype, 'userAgent', ${JSON.stringify(IPH)}); d(Navigator.prototype, 'platform', 'iPhone'); d(Navigator.prototype, 'maxTouchPoints', 5); d(Navigator.prototype, 'standalone', true);
  const om = window.matchMedia; window.matchMedia = function(q){ if (/display-mode:\\s*standalone/.test(q)) return { matches: true, media: q, onchange: null, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return false; } }; return om.call(window, q); };
  const add = () => { if (document.getElementById('__satsim')) return; const s = document.createElement('style'); s.id = '__satsim'; s.textContent = ':root{--gc-sat:${SAT}px!important}'; (document.head || document.documentElement).appendChild(s); };
  document.addEventListener('DOMContentLoaded', add);
  const L = window.__ls = { e: [] };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) L.e.push([e.startTime, e.value, (e.sources || []).map(s => (s.node ? String(s.node.id || s.node.className || s.node.nodeName) : '?').slice(0, 30) + ' ' + Math.round(s.previousRect.y) + '>' + Math.round(s.currentRect.y)).join(', ')]); }).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
})()`;
const PAGE = `[...document.body.children].filter(k => k.getAttribute && k.getAttribute('data-gc-ap2') === 'green').pop()`;

function baseBuild(){
  const ref = baseRef();
  const html = execFileSync('git', ['-C', ROOT, 'show', ref + ':index.html'], { encoding: 'utf8', maxBuffer: 256 << 20 });
  if (!process.env.GC_BASE_REF && /__GC_PATCH_APPRSMOOTH__/.test(html)) return null;
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'apprsmooth-base-'));
  for (const n of fs.readdirSync(build)) { if (n === 'index.html' || n === '.git') continue; fs.symlinkSync(path.join(build, n), path.join(dir, n)); }
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  return { dir, ref };
}
async function tap(c, sel){
  const L = c.page().locator(sel).first(); if (!(await L.count())) return false;
  await L.scrollIntoViewIfNeeded().catch(() => {}); await sleep(150);
  const bb = await L.boundingBox(); if (!bb) return false;
  await c.page().touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); return true;
}
async function phone(dir, label, vp){
  seed(); DECIDED.length = 0;
  const c = await H.computer(label, { build: dir, mobile: true, init: INIT, viewport: vp, dsf: SHOTS ? 3 : 2 });
  await H.signIn(c, ADMIN, 30000);
  await H.waitFor(c, () => !!document.querySelector('#gc-fh-tabs button[data-t="appr"]'), null, 90000);
  await H.waitFor(c, () => { const c0 = window._gcCustApprovals && window._gcCustApprovals(); return c0 && (c0.mine || []).length >= 5; }, null, 60000);
  await sleep(12000);   /* the start-up work is done */
  return c;
}
/* tap ✅ Approvals; sample every frame for 2.5 s: where the first card and its ✅ Approve are */
async function openAppr(c){
  await c.ev(() => { window.__ls.e = []; window.__p1 = 0; window.__fr = []; const t0 = performance.now();
    const tick = () => { const p = [...document.body.children].filter(k => k.getAttribute && k.getAttribute('data-gc-ap2') === 'green').pop(); const cd = p && p.querySelector('._ap2Card'); const y = cd && cd.querySelector('._ap2Yes');
      const r = e => { if (!e) return null; const b = e.getBoundingClientRect(); return b.width ? [Math.round(b.top), Math.round(b.bottom)] : null; };
      if (p && !window.__p1) window.__p1 = performance.now();   /* the first frame drawn with the page (shifts before it were never on screen: forced in-task layouts) */
      window.__fr.push([Math.round(performance.now() - t0), r(cd), r(y)]); if (performance.now() - t0 < 2600) requestAnimationFrame(tick); };
    requestAnimationFrame(tick); });
  await tap(c, '#gc-fh-tabs button[data-t="appr"]');
  await sleep(3000);


  return c.ev(() => window.__fr.filter(f => f[1]));
}
/* the groups by type (tools/patch_APPRPHONESEC.py): which ones are open — the person's own taps, kept by the page */
const groups = (c, types, on) => c.ev(([types, on]) => { const A = window._gcApprPhoneSec; if (A) for (const t of types || window._gcApprSlimCore.TYPES.map(x => x[0])) for (const s of ['only:', 'shared:']) A.open(s + t, on); }, [types, on]);
async function geo(c){
  return c.ev(() => {
    const p = [...document.body.children].filter(k => k.getAttribute && k.getAttribute('data-gc-ap2') === 'green').pop(); if (!p) return null;
    const r = e => { if (!e) return null; const b = e.getBoundingClientRect(); return { t: Math.round(b.top), b: Math.round(b.bottom), h: Math.round(b.height), l: Math.round(b.left), r: Math.round(b.right) }; };
    const bar = p.querySelector(':scope > .gc-pu-bar'), tabs = document.getElementById('gc-fh-tabs'), cd = p.querySelector('._ap2Card');
    const tt = bar && [...bar.querySelectorAll('*')].filter(e => e.children.length === 0 && (e.textContent || '').trim() && e.getClientRects().length).map(r);
    const cs = getComputedStyle(p);
    const btns = cd ? [...cd.querySelectorAll('button')].filter(b => b.getClientRects().length && b.getBoundingClientRect().width > 0) : [];
    const acts = btns.filter(b => b.closest('.gc-as-acts') || /_ap2Yes|_ap2No|gc-nosend/.test(b.className));
    const title = cd && (cd.querySelector('.gc-as-title') || [...cd.children].find(k => /font-size:15px/.test(k.getAttribute('style') || '')));
    const vis = cd ? [...cd.children].filter(k => k.getClientRects().length && k.getBoundingClientRect().height > 0).map(k => (k.className || k.tagName) + ':' + Math.round(k.getBoundingClientRect().height) + ':' + (k.innerText || '').replace(/\s+/g, ' ').slice(0, 70)) : [];
    return { page: r(p), anim: cs.animationName, trans: cs.transform, bar: r(bar), barText: tt && tt.length ? Math.min(...tt.map(x => x.t)) : null, tabs: r(tabs), card: r(cd),
      acts: acts.map(b => ({ c: b.className, ...r(b), txt: (b.innerText || '').replace(/\s+/g, ' ').trim() })), title: title && { ...r(title), text: (title.innerText || '').trim(), lh: parseFloat(getComputedStyle(title).lineHeight) || 20 },
      vis, tabOn: !!document.querySelector('#gc-fh-tabs [data-t="appr"].on, #gc-fh-tabs [data-t="appr"][aria-current], #gc-fh-tabs [data-t="appr"].gc-pt-on') || /appr/.test(p.getAttribute('data-pt-tab') || ''), ls: window.__ls.e.filter(x => x[0] >= window.__p1).reduce((a, x) => a + x[1], 0), lsn: window.__ls.e.filter(x => x[0] >= window.__p1).length, lsrc: window.__ls.e.filter(x => x[0] >= window.__p1).slice(0, 6).map(x => x[2]) };
  });
}
const OPEN = [];
const SUM = {};
async function measure(dir, label, vp, mine){
  const c = await phone(dir, label, vp); OPEN.push(c);
  const tag = (mine ? 'after' : 'before') + '_' + vp.width;
  await groups(c, null, false); await groups(c, ['leads'], true);
  const fr = await openAppr(c);


  const g = await geo(c);
  if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, 'apprsmooth_' + tag + '.png') });
  const first = fr[0] || [], ys = fr.map(f => f[2] ? f[2][0] : null).filter(v => v != null), cards = fr.map(f => f[1][0]);
  const move = ys.length ? Math.max(...ys) - Math.min(...ys) : 999, cmove = cards.length ? Math.max(...cards) - Math.min(...cards) : 999;
  SUM[tag] = { frames: fr.length, cardMove: cmove, approveMove: move, cls: +g.ls.toFixed(4), shifts: g.lsn, barTextTop: g.barText, firstBtnBottom: g.acts.length ? Math.max(...g.acts.map(a => a.b)) : null, tabsTop: g.tabs && g.tabs.t, card: g.card && g.card.h };
  if (process.env.DEBUG) console.log('    shifts on screen: ' + JSON.stringify(g.lsrc));
  console.log('    ' + label + ' ' + vp.width + '×' + vp.height + ': ' + JSON.stringify(SUM[tag]));
  return { c, g, fr, move, cmove };
}

try {
  const QUICK = !!process.env.QUICK;   /* this build at 390 × 844 only */
  const base = QUICK ? null : baseBuild();
  for (const vp of QUICK ? [{ width: 390, height: 844 }] : [{ width: 390, height: 844 }, { width: 430, height: 932 }]) {
    if (base) { console.log('B0. before the patch (' + base.ref.slice(0, 12) + '), ' + vp.width + '×' + vp.height); const m0 = await measure(base.dir, 'BEFORE', vp, false); await m0.c.close(); OPEN.pop(); }
    console.log('B. the page, ' + vp.width + '×' + vp.height);
    const { c, g, move, cmove } = await measure(build, 'AFTER', vp, true);
    ok(g && g.page.t === 0 && g.bar && g.barText != null && g.barText - SAT >= 0 && g.barText - SAT <= 20, 'no blank band: the header\'s text starts right under the status bar (' + (g && g.barText) + ' px, status bar ' + SAT + ')', g && { page: g.page, bar: g.bar, barText: g.barText });
    ok(g.anim === 'none' && (g.trans === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(g.trans)), 'no slide-in: the page has no animation or offset', [g.anim, g.trans]);
    ok(g.tabs && Math.abs(g.page.b - g.tabs.t) <= 2 && g.tabOn, 'the page is the Approvals tab\'s own screen: it ends at the bottom bar, the bar stays, Approvals is the tab that is on', { page: g.page, tabs: g.tabs, on: g.tabOn });
    ok(g.acts.length === 3 && g.acts.every(a => a.t >= g.bar.b && a.b <= g.tabs.t - 2 && a.h >= 44), 'the first card\'s three buttons are fully on screen, above the bottom bar, at least 44 px tall', { acts: g.acts, bar: g.bar, tabs: g.tabs });
    ok(g.acts.length === 3 && new Set(g.acts.map(a => a.txt)).size === 3 && /^✅ Approve$/.test(g.acts[0].txt) && /Approve, don.t send/.test(g.acts[1].txt) && !/✅/.test(g.acts[1].txt) && /Don.t approve/.test(g.acts[2].txt), 'three different buttons: ✅ Approve · 🔕 Approve, don\'t send · ✕ Don\'t approve (one ✅ only)', g.acts.map(a => a.txt));
    ok(move <= 2 && cmove <= 2, 'opening it, nothing moves after the first frame: the first card ' + cmove + ' px, its ✅ Approve ' + move + ' px', SUM);
    ok(g.ls < 0.02, 'layout-shift total while it opens ~0 (' + g.ls.toFixed(4) + ')', g.ls);
    const vt = g.vis.join(' | ');
    ok(g.title && /^\S+ First e-mail to new lead — Sample Person$/.test(g.title.text) && g.title.h <= g.title.lh * 1.3 + 2, 'a one-line title "First e-mail to new lead — <name>"', g.title);
    ok((vt.match(new RegExp(LEADMAIL.replace(/\./g, '\\.'), 'g')) || []).length === 1 && /123 Sample Ln/.test(vt), 'the e-mail address and the address once (small), no repeated subtitle', g.vis);
    ok(/escalated/.test(vt) && /👤 Admin/.test(vt) && !/Needs an admin/.test(vt) && !/admins didn't answer in 24h/.test(vt), 'the badges on one line, with ⏫ escalated and 👤 Admin (no "Needs an admin" line, no second red badge)', g.vis);
    const chips = g.vis.find(v => /gc-as-chips/.test(v)); ok(chips && +chips.split(':')[1] <= 26, 'the badge line is one line (' + (chips && chips.split(':')[1]) + ' px)', chips);
    const prev = g.vis.find(v => /gc-as-prev/.test(v)); ok(prev && +prev.split(':')[1] <= 48 && /More/.test(vt), 'the e-mail is 2 lines with "More"', { prev, vt });
    if (vp.width === 390) {
      /* More opens the rest; Less closes it */
      await tap(c, '._ap2Card[data-id="appr_web_A1"] .gc-as-morebtn'); await sleep(300);
      const ex = await c.ev(() => { const cd = document.querySelector('._ap2Card[data-id="appr_web_A1"]'); return { open: cd.classList.contains('gc-as-open'), why: !!(cd.querySelector('.gc-as-why') || {}).offsetHeight, h: cd.getBoundingClientRect().height }; });
      await tap(c, '._ap2Card[data-id="appr_web_A1"] .gc-as-morebtn'); await sleep(300);
      const ex2 = await c.ev(() => document.querySelector('._ap2Card[data-id="appr_web_A1"]').classList.contains('gc-as-open'));
      ok(ex.open && ex.why && !ex2, '"More" shows what Approve does (and the rest); "Less" folds it back', { ex, ex2 });

      /* C. refresh */
      await groups(c, null, true); await sleep(1500);
      console.log('C. refresh');
      const r0 = await c.ev(async (sel) => { const p = eval(sel); p.scrollTop = 240; await new Promise(r => setTimeout(r, 300));
        const sec = p.querySelector('._gcAp2Sec') || p.querySelector('.aps-secs'); let rem = 0; const MOc = Object.getPrototypeOf(new window.MutationObserver(() => {})._n || {}).constructor; const mo = new (MOc && /native/.test(Function.prototype.toString.call(MOc)) ? MOc : window.MutationObserver)(l => { for (const m of l) rem += m.removedNodes.length; }); mo.observe(sec, { childList: true, subtree: true });
        await window._gcAp2Refresh(); window.dispatchEvent(new Event('gc-approvals-changed')); await new Promise(r => setTimeout(r, 2500)); mo.disconnect(); return { st: p.scrollTop, rem }; }, PAGE);
      ok(r0.st === 240 && r0.rem === 0, 'a refresh with nothing new redraws nothing (removed nodes: ' + r0.rem + ') and the scroll stays', r0);
      const l = H.cget('gc_approval_queue'); l.find(x => x.id === 'appr_t5').updatedAt = new Date().toISOString(); l.find(x => x.id === 'appr_t5').subject = 'Made-up subject, edited'; H.cset('gc_approval_queue', l);
      const r1 = await c.ev(async (sel) => { const p = eval(sel); const a = p.querySelector('._ap2Card').getBoundingClientRect().top; await window._gcAp2Refresh(); await new Promise(r => setTimeout(r, 1500)); return { st: p.scrollTop, moved: Math.round(p.querySelector('._ap2Card').getBoundingClientRect().top - a), sub: [...p.querySelectorAll('._ap2Card[data-id="appr_t5"] .gc-as-prev')].map(e => e.textContent).join() }; }, PAGE);
      ok(r1.st === 240 && r1.moved === 0 && /edited/.test(r1.sub), 'a real change (another item edited) is shown in place; the scroll position stays', r1);
      await c.ev(sel => { eval(sel).scrollTop = 0; }, PAGE); await sleep(400);

      /* D. answer in place */
      console.log('D. answer in place');
      const d0 = c.dialogs.length;
      await c.ev(() => { window.__asEmpty = []; const f = () => { const pg = document.querySelector('body > [data-gc-ap2="green"]'); if (pg && !pg.querySelector('._ap2Card')) window.__asEmpty.push(Math.round(performance.now())); if (!window.__asStop) requestAnimationFrame(f); }; requestAnimationFrame(f); });
      await c.page().locator('._ap2Card[data-id="appr_web_A1"] ._ap2Yes').first().scrollIntoViewIfNeeded().catch(() => {}); await sleep(300);   /* where the person is when they tap (the card can be further down in its group) */
      const y0 = await c.ev(sel => { const p = eval(sel); return { st: p.scrollTop, next: Math.round(p.querySelector('._ap2Card[data-id="appr_t4"], ._ap2Card:nth-of-type(2)').getBoundingClientRect().top) }; }, PAGE);
      await tap(c, '._ap2Card[data-id="appr_web_A1"] ._ap2Yes');
      await sleep(250);
      const a1 = await c.ev(sel => { const p = eval(sel); const cd = p.querySelector('._ap2Card[data-id="appr_web_A1"]'); return { done: cd && cd.classList.contains('gc-as-done'), text: cd && (cd.innerText || '').replace(/\s+/g, ' ').trim(), h: cd && Math.round(cd.getBoundingClientRect().height), st: p.scrollTop, sheet: !!document.getElementById('gc-fa-ask') || !!document.getElementById('_gcAp2Prev') }; }, PAGE);
      ok(a1.done && /✓ Approved/.test(a1.text) && /↩ Undo/.test(a1.text) && a1.h <= 56, 'tapping ✅ Approve folds the card at once into "✓ Approved · ↩ Undo"', a1);
      ok(a1.st === y0.st && !a1.sheet && c.dialogs.length === d0, 'no pop-up, no sheet, no dialog; the list stays where it was (scroll ' + a1.st + ')', { a1, dialogs: c.dialogs.slice(d0) });
      await tap(c, '._ap2Card[data-id="appr_web_A1"] .gc-as-undo'); await sleep(300);
      const u1 = await c.ev(sel => { const cd = eval(sel).querySelector('._ap2Card[data-id="appr_web_A1"]'); return { done: cd.classList.contains('gc-as-done'), btn: !!(cd.querySelector('._ap2Yes') || {}).offsetHeight }; }, PAGE);
      await sleep(6000);
      ok(!u1.done && u1.btn && !DECIDED.some(x => x.id === 'appr_web_A1') && (H.cget('gc_approval_queue').find(x => x.id === 'appr_web_A1') || {}).status === 'waiting', '↩ Undo brings the card back; nothing was sent (6 s later still waiting)', { u1, DECIDED });
      await tap(c, '._ap2Card[data-id="appr_web_A1"] ._ap2Yes'); await sleep(7000);
      const st1 = (H.cget('gc_approval_queue').find(x => x.id === 'appr_web_A1') || {}).status;
      ok(DECIDED.some(x => x.id === 'appr_web_A1' && x.op === 'approve' && !x.noSend) && st1 === 'sent', 'approved again: after the 5-s undo window it goes through the usual way (sent)', { DECIDED, st1 });
      await tap(c, '._ap2Card[data-id="appr_t4"] ._ap2No'); await sleep(300);
      const n1 = await c.ev(sel => { const cd = eval(sel).querySelector('._ap2Card[data-id="appr_t4"]'); return cd && (cd.innerText || '').replace(/\s+/g, ' ').trim(); }, PAGE);
      if (process.env.DEBUG) console.log(JSON.stringify(await c.ev(() => [...document.querySelectorAll('body > [data-gc-ap2]')].map(p => p.getAttribute('data-gc-ap2') + ':' + p.className + ':' + [...p.querySelectorAll('._ap2Card')].map(x => x.getAttribute('data-id') + '/' + x.className).join(',')).concat([...document.querySelectorAll('._ap2Card')].map(x => 'any:' + x.getAttribute('data-id')))))); 
      if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, 'apprsmooth_after_undo_390.png') });
      await sleep(6500);
      ok(/Not approved/.test(n1 || '') && /Undo/.test(n1 || '') && DECIDED.some(x => x.id === 'appr_t4' && x.op === 'reject') && (H.cget('gc_approval_queue').find(x => x.id === 'appr_t4') || {}).status === 'rejected', '✕ Don\'t approve: "✕ Not approved · ↩ Undo", then not sent', { n1, DECIDED });
      const hasNs = await c.ev(() => !!document.querySelector('._ap2Card[data-id="appr_t2"] .gc-as-nosend'));
      await tap(c, '._ap2Card[data-id="appr_t2"] .gc-as-nosend'); await sleep(300);
      const ns1 = await c.ev(sel => { const cd = eval(sel).querySelector('._ap2Card[data-id="appr_t2"]'); return { t: cd && (cd.innerText || '').replace(/\s+/g, ' ').trim(), sheet: !!document.getElementById('gc-fa-ask'), pages: [...document.body.children].filter(k => k.getAttribute && k.getAttribute('data-gc-ap2')).map(k => k.getAttribute('data-gc-ap2') + ':' + k.className + ':' + k.querySelectorAll('._ap2Card').length), any: [...document.querySelectorAll('._ap2Card[data-id="appr_t2"]')].map(x => x.className + ' in ' + (x.closest('body > *') || {}).className) }; }, PAGE);
      await sleep(7000);
      ok(hasNs && /nothing will be sent/.test(ns1.t || '') && !ns1.sheet && DECIDED.some(x => x.id === 'appr_t2' && x.op === 'approve' && x.noSend) && !DECIDED.some(x => x.id === 'appr_t2' && !x.noSend), '🔕 Approve, don\'t send: folds with Undo (no yes / no sheet), then recorded with nothing sent', { hasNs, ns1, DECIDED });
      const emp = await c.ev(() => { window.__asStop = 1; return window.__asEmpty; });
      ok(!emp.length, 'the customer e-mails never vanish from the page while decisions go through (the approval centre redraws its card when the count changes)', { frames: emp.length, at: emp.slice(0, 5) });
      ok(c.dialogs.length === d0, 'no alert / confirm / prompt the whole time', c.dialogs.slice(d0));
      ok(!c.errs.length, 'no page errors', c.errs.slice(0, 3));
      const st = await c.ev(() => window.__gcApprSmooth && window.__gcApprSmooth.state());
      console.log('    state: ' + JSON.stringify(st));

      /* E. "↩ Back to approvals" (patch AP4's #apx-back): a slim light bar at the top of the screen it opened, never over anything */
      console.log('E. back to approvals');
      const bk = await c.ev(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const ov = document.createElement('div'); ov.id = 'as-test-screen';
        ov.style.cssText = 'position:fixed;inset:0;z-index:100100;background:#fff;overflow:auto;display:flex;flex-direction:column';
        ov.innerHTML = '<div style="padding:12px 16px;font:800 18px sans-serif">Demo Job 1</div><div style="display:flex;gap:6px;padding:0 16px"><button class="chip">Tag A</button><button class="chip">Tag B</button></div><div style="flex:1;min-height:1200px"></div><textarea placeholder="Message" style="margin:0 16px 90px;height:60px"></textarea>';
        document.body.appendChild(ov); await wait(50);
        const b = document.createElement('button'); b.id = 'apx-back'; b.type = 'button'; b.setAttribute('data-gc-keep', '1'); b.textContent = '↩ Back to approvals'; document.body.appendChild(b);
        for (let i = 0; i < 30 && !b.classList.contains('gc-as-bk'); i++) await wait(100); await wait(100);
        const r = b.getBoundingClientRect(), cs = getComputedStyle(b);
        const first = [...b.parentElement.children].filter(e => e !== b && !e.classList.contains('gc-pu-bar') && e.getBoundingClientRect().height).every(e => e.getBoundingClientRect().top >= r.bottom - 1);
        const hits = [...ov.querySelectorAll('button, textarea, input')].filter(e => e !== b).map(e => e.getBoundingClientRect()).filter(q => !(q.bottom <= r.top || q.top >= r.bottom || q.right <= r.left || q.left >= r.right)).length;
        ov.scrollTop = 400; await wait(50); const rs = b.getBoundingClientRect(); const hdb = [...b.parentElement.querySelectorAll(':scope > .gc-pu-bar')].map(h => h.getBoundingClientRect().bottom)[0] || 0; const stickOk = rs.top >= hdb - 1 && rs.top < 200;
        const ta = ov.querySelector('textarea'); ta.scrollIntoView({ block: 'end' }); await wait(50); const tr = ta.getBoundingClientRect(); const br = b.getBoundingClientRect();
        const nx = b.nextElementSibling ? b.nextElementSibling.getBoundingClientRect() : { top: 1e9 }; const out = { inScreen: ov.contains(b), first, underHead: [...b.parentElement.querySelectorAll(':scope > .gc-pu-bar')].every(h => h.getBoundingClientRect().bottom <= r.top + 1), above: r.bottom <= nx.top + 1, top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), pos: cs.position, bg: cs.backgroundColor, hits, stickTop: Math.round(rs.top), stickOk, taOverlap: !(tr.bottom <= br.top || tr.top >= br.bottom) };
        const ov2 = document.createElement('div'); ov2.style.cssText = 'position:fixed;inset:0;z-index:100200;background:#fff'; document.body.appendChild(ov2); await wait(500);
        out.goneAfterNext = !document.getElementById('apx-back'); ov2.remove(); ov.remove();
        const b2 = document.createElement('button'); b2.id = 'apx-back'; b2.type = 'button'; b2.textContent = '↩ Back to approvals'; document.body.appendChild(b2); await wait(100);
        const ov3 = document.createElement('div'); ov3.style.cssText = 'position:fixed;inset:0;z-index:100100;background:#fff'; ov3.innerHTML = '<div style="height:2000px"></div>';
        out.second = { placed: b2.classList.contains('gc-as-bk'), pos: getComputedStyle(b2).position };
        document.querySelector('[data-pt-tab]') && document.querySelector('[data-pt-tab]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        await wait(200); out.goneAfterTab = !document.getElementById('apx-back'); const left = document.getElementById('apx-back'); if (left) left.remove();
        return out;
      });
      ok(bk.inScreen && bk.first && bk.underHead && bk.pos === 'sticky' && bk.w >= 380 && bk.h >= 44 && bk.h <= 60 && bk.top < 200, '"↩ Back to approvals" is a slim full-width bar at the top of the screen it opened (not a floating pill)', bk);
      ok(bk.hits === 0 && !bk.taOverlap && bk.stickOk, 'it covers no button or text box (the tag chips, the message box), and stays at the top while the screen scrolls', bk);
      ok(/rgb\(240, 253, 244\)/.test(bk.bg), 'light green, not navy', bk.bg);
      ok(bk.goneAfterNext && bk.second.placed && bk.goneAfterTab, 'it goes away by itself when the person moves on (another screen opened on top; a tab tapped)', bk);
    }
    await c.close(); OPEN.pop();
  }
  if (base) fs.rmSync(base.dir, { recursive: true, force: true });
  console.log('    summary: ' + JSON.stringify(SUM));
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const c of OPEN) await c.close().catch(() => {});
console.log(`APPRSMOOTH ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
