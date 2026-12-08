// test_BIDFORM.mjs <build-dir> [shot-dir] — patch BIDFORM, the CRM page (offline harness, a fake bid-hub; made-up data, nobody contacted).
// Owner 12/8: "We need the bid forms where subs can't see — only admin and estimators can see, and PMs can see when assigned."
//   1. 📢 Put on bid portal → the files list: 👁 Subs see / 🔒 Bid form — staff only / 🔒 Unsure — staff only, a plan-room bid form
//      (category bidform, vis staff) locked; the Owner's per-file toggle (Show to subs / 🔒 Staff only) — no checkbox flip, no popup;
//      the post sends each file's choice (vis) to bid-hub
//   2. a file already shared: the toggle saves at once (bid-hub op filevis) and the badge follows the server
//   3. 📂 Manage's badge and 🔎 Portal check (read only: GET only) render and work
//   4. an estimator gets the toggle; a PM gets the badges but no toggle
//   5. phone width: the sheet with the badges has no side scroll
import path from 'path'; import fs from 'fs';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS } = await import('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs');
const byRole = r => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === r), byId = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const ADM = byRole('admin'), EST = byId('u-sbiffle'), PMX = byId('u-pm');
const at = new Date(Date.now() - 2 * 864e5).toISOString(), due = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
const H64 = c => 'sb:crm-files/' + c.repeat(64) + '.pdf';
resetCloud();
cset('users', [{ id: 'u1', name: 'Owner Demo', email: ADM, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Est Demo', email: EST, role: 'Estimator', active: true },
  { id: 'u3', name: 'PM Demo', email: PMX, role: 'Project Manager', active: true }]);
const FILES = [{ ref: H64('a'), name: 'A-101 Floor Plan.pdf', type: 'application/pdf', size: 10 }, { ref: H64('b'), name: 'Bid Form.pdf', type: 'application/pdf', size: 10 },
  { ref: H64('c'), name: 'Proposal.pdf', type: 'application/pdf', size: 10 }, { ref: H64('d'), name: 'Doc 7.pdf', type: 'application/pdf', size: 10, category: 'bidform', vis: 'staff' }];
cset('leads', [{ id: 'L1', name: 'Sample Clinic Bid', title: 'Sample Clinic Bid', type: 'Commercial', stage: 'New Lead', address: '100 Sample St', city: 'Memphis', state: 'TN', bidDue: due + 'T14:00', estimator: 'Est Demo', pm: 'PM Demo', files: FILES, createdAt: at, updatedAt: at },
  { id: 'L2', name: 'Sample Depot Bid', title: 'Sample Depot Bid', type: 'Commercial', stage: 'New Lead', address: '7 Sample Rd', city: 'Memphis', state: 'TN', estimator: 'Est Demo', pm: 'PM Demo', files: FILES, createdAt: at, updatedAt: at }]);
cset('projects', []);
const JOBS = [{ id: 'J2', title: 'Sample Depot Bid', status: 'open', visibility: 'private', invited: 0, bids: 0, plans: 2, crmLeadId: 'L2', postedBy: ADM, trades: 'Drywall' }];
const HUB = { posts: [], vis: [], gets: [] };
const route = async (c, who) => c.ctx.route('**/.netlify/functions/bid-hub*', async rt => {
  const u = new URL(rt.request().url()), q = u.searchParams, J = (b, code) => rt.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(b) });
  if (rt.request().method() === 'POST') { const b = JSON.parse(rt.request().postData() || '{}');
    if (b.op === 'postjob') { HUB.posts.push(Object.assign({ who }, b)); return J({ ok: true, jobId: b.jobId || 'J_new', created: !b.jobId, visibility: b.visibility, files: (b.files || []).length, notCopied: [] }); }
    if (b.op === 'filevis') { HUB.vis.push(Object.assign({ who }, b)); return J({ ok: true, file: { name: b.name, staffOnly: b.vis === 'staff', unsure: false, cat: b.vis === 'subs' ? 'plans' : 'bidform', visSet: b.vis } }); }
    return J({ ok: true }); }
  HUB.gets.push(u.search);
  if (q.get('portalcheck')) return J({ ok: true, files: 2, jobs: [{ id: 'J2', title: 'Sample Depot Bid', visibility: 'private', files: [{ name: 'Bid Form.pdf', where: 'plans', unsure: false }, { name: 'Proposal.pdf', where: 'plans', unsure: true }] }] });
  if (q.get('jobs')) return J({ ok: true, jobs: JOBS, me: { email: who, admin: true, canInvite: true, canPublic: true } });
  if (q.get('posted')) { const jj = JOBS.find(x => x.id === q.get('posted')); return jj ? J({ ok: true, job: Object.assign({ trades: ['Drywall'], links: [], crmFileRefs: [H64('a'), H64('b')], canVis: true,
    files: [{ name: 'A-101 Floor Plan.pdf', fileRef: 'staff/x/a.pdf', cat: 'plans', staffOnly: false }, { name: 'Bid Form.pdf', fileRef: 'staff/x/b.pdf', cat: 'bidform', staffOnly: true, unsure: false }] }, jj, { trades: ['Drywall'] }) }) : J({ ok: false, error: 'no' }, 404); }
  if (q.get('lead')) return J({ ok: true, bids: [], jobId: '' });
  return J({ ok: true, subs: [], bids: [] });
});
const inbox = c => c.ctx.route('**/.netlify/functions/bid-inbox*', rt => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, items: [], sent: false }) }));
const wait = async (c, f, arg, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await c.ev(f, arg).catch(() => null); if (v) return v; await sleep(300); } return v; };
const shot = async (A, name) => { if (SHOTS) await A.page().screenshot({ path: SHOTS + '/' + name + '.png', fullPage: false }); };
const tags = A => A.ev(() => [...document.querySelectorAll('#gcbp-modal label')].filter(l => l.querySelector('[data-bp-file]')).map(l => ({ name: l.querySelector('span').textContent.replace(/^📄\s*/, '').replace(/\s*\(.*$/, '').trim(),
  pill: (l.querySelector('.gcbf-pill') || {}).textContent || '', btns: [...l.querySelectorAll('[data-bf-tog]')].map(b => b.textContent), checked: l.querySelector('[data-bp-file]').checked })));

/* ── the Owner ── */
const A = await computer(ADM, { build: BUILD, viewport: { width: 1280, height: 900 } });
await route(A, ADM); await inbox(A);
await signIn(A, ADM, 15000); await wait(A, () => !!window._gcBidPost && !!window._gcBidFormUI && !!window._gcBidFormVis, null, 90000); await sleep(1500);
ok('1.0 the rule and the UI are loaded (window._gcBidFormVis from /bidform-vis.js, window._gcBidFormUI)', await A.ev(() => !!window._gcBidFormVis && !!window._gcBidFormUI && window._gcBidFormVis.classify({ name: 'Bid Form.pdf' }).cat === 'bidform'));
await A.ev(() => window._gcBidPost.open({ leadId: 'L1' }));
await wait(A, () => document.querySelectorAll('#gcbp-modal [data-bf-tag]').length >= 4);
let t = await tags(A);
const T = n => t.find(x => x.name === n) || {};
ok('1.1 the files list says who sees each file: plan 👁, bid form 🔒 Bid form — staff only, "Proposal" 🔒 Unsure, the plan-room bid form 🔒', /Subs see/.test(T('A-101 Floor Plan.pdf').pill) && /Bid form — staff only/.test(T('Bid Form.pdf').pill) && /Unsure/.test(T('Proposal.pdf').pill) && /staff only/i.test(T('Doc 7.pdf').pill), t);
ok('1.1 the Owner gets the toggle on each file', T('Proposal.pdf').btns.some(b => /Show to subs/.test(b)) && T('A-101 Floor Plan.pdf').btns.some(b => /Staff only/.test(b)) && T('Bid Form.pdf').btns.some(b => /Not a bid form/.test(b)), t);
await shot(A, '01_files_badges');
const chk0 = T('Proposal.pdf').checked;
await A.ev(() => { const l = [...document.querySelectorAll('#gcbp-modal label')].find(x => /Proposal\.pdf/.test(x.textContent)); l.querySelector('[data-bf-tog][data-v="subs"]').click(); });
await sleep(300); t = await tags(A);
ok('1.2 "Show to subs" on the unsure file → 👁 Subs see (its tick unchanged, no popup)', /Subs see/.test(T('Proposal.pdf').pill) && T('Proposal.pdf').checked === chk0 && !A.dialogs.length, { t, d: A.dialogs });
await A.ev(() => { const l = [...document.querySelectorAll('#gcbp-modal label')].find(x => /A-101/.test(x.textContent)); l.querySelector('[data-bf-tog][data-v="staff"]').click(); });
await sleep(300); t = await tags(A);
ok('1.3 "🔒 Staff only" on a plan → 🔒 (and ↺ Auto to undo)', /staff only/i.test(T('A-101 Floor Plan.pdf').pill) && T('A-101 Floor Plan.pdf').btns.some(b => /Auto/.test(b)), t);
await A.ev(() => { document.querySelectorAll('#gcbp-modal [data-bp-file]').forEach(x => { x.checked = true; }); [...document.querySelectorAll('#gcbp-modal [data-bp="trade"]')].filter(b => /^Drywall$/.test(b.textContent)).forEach(b => b.click()); });
await A.ev(() => document.querySelector('#gcbp-modal [data-bp="post"]').click());
await wait(A, () => !document.getElementById('gcbp-modal'), null, 15000);
const p1 = HUB.posts[0] || {}, pf = n => (p1.files || []).find(f => f.name === n) || {};
ok('1.4 the post sends each file\'s choice: Proposal vis subs, A-101 vis staff, the plan-room bid form vis staff + category bidform, Bid Form left to the rule', pf('Proposal.pdf').vis === 'subs' && pf('A-101 Floor Plan.pdf').vis === 'staff' && pf('Doc 7.pdf').vis === 'staff' && pf('Doc 7.pdf').category === 'bidform' && !pf('Bid Form.pdf').vis, p1.files);

/* 2. a job already posted: the shared file's toggle saves at once */
await A.ev(() => window._gcBidPost.open({ leadId: 'L2' }));
await wait(A, () => document.querySelectorAll('#gcbp-modal [data-bf-tag]').length >= 4);
t = await tags(A);
ok('2.1 a shared file shows the server\'s answer (Bid Form 🔒 from the posted view)', /Bid form — staff only/.test(T('Bid Form.pdf').pill), t);
await A.ev(() => { const l = [...document.querySelectorAll('#gcbp-modal label')].find(x => /Bid Form\.pdf/.test(x.textContent)); l.querySelector('[data-bf-tog][data-v="subs"]').click(); });
await wait(A, () => [...document.querySelectorAll('#gcbp-modal label')].some(x => /Bid Form\.pdf/.test(x.textContent) && /Subs see/.test(x.textContent)), null, 8000);
const v1 = HUB.vis[0] || {};
ok('2.2 …the toggle on it calls bid-hub filevis (job, file, vis subs) and the badge follows', v1.op === 'filevis' && v1.jobId === 'J2' && v1.name === 'Bid Form.pdf' && v1.fileRef === 'staff/x/b.pdf' && v1.vis === 'subs', v1);
await A.ev(() => document.querySelector('#gcbp-modal [data-bp="close"]') && document.querySelector('#gcbp-modal [data-bp="close"]').click());

/* 3. 📂 Manage's badge and the 🔎 Portal check */
const mg = await A.ev(() => { const d = document.createElement('div'); d.id = 'bf-test'; document.body.appendChild(d);
  d.innerHTML = window._gcBidFormUI.manageTag({ name: 'Bid Form.pdf', fileRef: 'staff/x/b.pdf', cat: 'bidform', staffOnly: true, unsure: false }, 'J2') + window._gcBidFormUI.checkBar();
  return { pill: d.querySelector('.gcbf-pill').textContent, btn: !!d.querySelector('[data-bf-tog]'), check: !!d.querySelector('[data-bf-check-go]') }; });
ok('3.1 📂 Manage: the 🔒 badge with its toggle; the 🔎 Portal check button for an Owner', /Bid form — staff only/.test(mg.pill) && mg.btn && mg.check, mg);
const posts0 = HUB.posts.length + HUB.vis.length;
await A.ev(() => document.querySelector('#bf-test [data-bf-check-go]').click());
await wait(A, () => /Sample Depot Bid/.test((document.querySelector('#bf-test [data-bf-check-out]') || {}).textContent || ''), null, 8000);
const co = await A.ev(() => document.querySelector('#bf-test [data-bf-check-out]').textContent);
ok('3.2 🔎 Portal check lists the job and its hidden files (unsure marked) — a GET, nothing written', /2 files on 1 job/.test(co) && /Bid Form\.pdf/.test(co) && /unsure/.test(co) && HUB.gets.some(g => /portalcheck=1/.test(g)) && HUB.posts.length + HUB.vis.length === posts0, co);
const src = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
ok('3.3 the page wires the badge into 📂 Manage and the check into 🏗 Bid portal; no alert / confirm in the block', /W\._gcBidFormUI\.manageTag\(p, M\.jobId\)/.test(src) && /W\._gcBidFormUI\.checkBar\(\)/.test(src) && !/\b(alert|confirm)\(/.test(src.slice(src.indexOf('__GC_PATCH_BIDFORM__'), src.indexOf('__GC_PATCH_BIDFORM__') + 14000).replace(/\/\*[\s\S]*?\*\//g, '')));
ok('3.4 no page errors, no popups (Owner)', !A.dialogs.length && !A.errs.filter(e => /BIDFORM|gcbf|_gcBidForm/.test(e)).length, { d: A.dialogs, e: A.errs.slice(0, 5) });
await A.close();

/* 4. the estimator and the PM */
const E = await computer(EST, { build: BUILD, viewport: { width: 1280, height: 900 } }); await route(E, EST); await inbox(E);
await signIn(E, EST, 15000); await wait(E, () => !!window._gcBidFormUI && !!window._gcBidRole, null, 90000); await sleep(1500);
const ev = await E.ev(() => { const d = document.createElement('div'); d.innerHTML = window._gcBidFormUI.fileTag({ ref: 'x', name: 'Bid Form.pdf' }, 0, null); return { can: window._gcBidFormUI.canToggle(), btn: !!d.querySelector('[data-bf-tog]') }; });
ok('4.1 an estimator gets the toggle', ev.can && ev.btn, ev);
await E.close();
const P = await computer(PMX, { build: BUILD, viewport: { width: 1280, height: 900 } }); await route(P, PMX); await inbox(P);
await signIn(P, PMX, 15000); await wait(P, () => !!window._gcBidFormUI && !!window._gcBidRole, null, 90000); await sleep(1500);
const pvw = await P.ev(() => { const d = document.createElement('div'); d.innerHTML = window._gcBidFormUI.fileTag({ ref: 'x', name: 'Bid Form.pdf' }, 0, null); return { can: window._gcBidFormUI.canToggle(), btn: !!d.querySelector('[data-bf-tog]'), pill: (d.querySelector('.gcbf-pill') || {}).textContent }; });
ok('4.2 a PM sees the 🔒 badge but no toggle (by role)', !pvw.can && !pvw.btn && /staff only/.test(pvw.pill || ''), pvw);
await P.close();

/* 5. phone width */
const M = await computer(ADM, { build: BUILD, mobile: true }); await route(M, ADM); await inbox(M);
await signIn(M, ADM, 15000); await wait(M, () => !!window._gcBidPost && !!window._gcBidFormUI, null, 90000); await sleep(1500);
await M.ev(() => window._gcBidPost.open({ leadId: 'L1' }));
await wait(M, () => document.querySelectorAll('#gcbp-modal [data-bf-tag]').length >= 4);
const ov = await M.ev(() => { const b = document.querySelector('#gcbp-modal .box'), br = b.getBoundingClientRect(); return { page: document.documentElement.scrollWidth - window.innerWidth,
  out: [...b.querySelectorAll('.gcbf-tag, .gcbf-tag *')].filter(e => e.getBoundingClientRect().right > br.right + 0.5).map(e => e.className + ' ' + e.textContent.slice(0, 30)) }; });
await shot(M, '02_phone');
ok('5.1 phone width: no side scroll, every badge / toggle fits the sheet', ov.page <= 1 && !ov.out.length, ov);
await M.close();

const pass = R.filter(Boolean).length; console.log('\n' + pass + '/' + R.length + ' passed'); process.exit(pass === R.length ? 0 : 1);
