// test_PRIO10.mjs <build-dir> [shot-png] — patch PRIO10 in the CRM page (owner 12/10: "only priority 10 jobs go on the portal").
// Offline harness, made-up people and leads; bid-hub answered here (op postjob / op prio10 recorded, never a real portal).
//   1. an estimator opens 📢 Put on bid portal on a priority-3 lead: a red line at the top says "Only priority 10 leads go on the bid portal —
//      set it to 10 first", 📢 answers it in the sheet (no alert, no confirm) and nothing is sent
//   2. 📢 Put selected on bid portal skips it (counted in the app's message), nothing sent
//   3. 📢 Ready to post (✅ Approvals) for it: the row says so; 📢 Post sends nothing
//   4. setting a lead to 10 in its drawer sends nothing to the bid portal (owner 12/10: "all 10s don't auto become in portals");
//      its sheet then has no red line
//   5. a priority-10 lead: the sheet has no red line and 📢 posts
// Usage: node tools/tests/test_PRIO10.mjs <build> [shot.png]   (the shot: deviceScaleFactor 2, the refusal)
import path from 'path'; import fs from 'fs'; const BUILD = path.resolve(process.argv[2] || '.'), SHOT = process.argv[3] || '';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const { computer, signIn, sleep, cset, resetCloud } = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const MSG = 'Only priority 10 leads go on the bid portal — set it to 10 first';
const at = new Date(Date.now() - 864e5).toISOString(), due = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10);
const EST = 'sbiffle@grayco-cs.com';
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', payType: 'revenue_pct', active: true, title: 'Commercial Estimator' }]);
cset('leads', [
  { id: 'L1', name: 'Demo Low Clinic Reroof', type: 'Commercial', stage: 'New Lead', address: '5 Demo Rd', city: 'Memphis', state: 'TN', /* patch BPREADY (12/28): nobody assigned — an assigned bid goes to an admin instead (test_BPREADY) */ priority: 3, prioritySetAt: at, prioritySetBy: 'Wesley Johnson', bidDue: due + 'T14:00', createdAt: at, updatedAt: at },
  { id: 'L2', name: 'Demo Top Warehouse Paint', type: 'Commercial', stage: 'New Lead', address: '9 Demo Pkwy', city: 'Memphis', state: 'TN', priority: 6, prioritySetAt: at, prioritySetBy: 'Wesley Johnson', bidDue: due + 'T10:00', createdAt: at, updatedAt: at },
  { id: 'L3', name: 'Demo Ten Church', type: 'Commercial', stage: 'New Lead', address: '3 Demo Ln', estimator: 'Demo Estimator', estimatorEmail: EST, priority: 10, prioritySetAt: at, prioritySetBy: 'Wesley Johnson', bidDue: due + 'T10:00', createdAt: at, updatedAt: at }]);
const POSTS = [];
const wait = async (c, f, arg, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await c.ev(f, arg).catch(() => null); if (v) return v; await sleep(300); } return v; };

const C = await computer(EST, { build: BUILD });
await C.ctx.route('**/.netlify/functions/bid-hub*', async rt => {
  const u = new URL(rt.request().url()), J = (b, code) => rt.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(b) });
  if (rt.request().method() === 'POST') { const b = JSON.parse(rt.request().postData() || '{}'); POSTS.push(b);
    return J({ ok: true, jobId: 'J_' + POSTS.length, created: true, visibility: b.visibility, files: 0, notCopied: [] }); }
  if (u.searchParams.get('jobs')) return J({ ok: true, jobs: [], me: { email: EST, admin: false, estimator: true, canInvite: true, canPublic: true } });
  if (u.searchParams.get('posted')) return J({ error: 'no' }, 404);
  return J({ ok: true, subs: [], bids: [] });
});
await C.ctx.route('**/.netlify/functions/bid-inbox*', async rt => {   /* 📢 Ready to post: one draft for the priority-3 lead */
  const u = new URL(rt.request().url()), J = b => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
  if (rt.request().method() === 'POST') { POSTS.push(JSON.parse(rt.request().postData() || '{}')); return J({ ok: true }); }
  if (u.searchParams.get('ready')) return J({ ok: true, drafts: [{ id: 'LI-d1', state: 'open', mode: 'post', title: '📢 Ready to post: Demo Low Clinic Reroof — 2 plans, 0 specs', leadTitle: 'Demo Low Clinic Reroof', leadId: 'L1', counts: { plans: 2 }, canPost: true, updatedAt: at }] });
  return J({ ok: true });
});
await signIn(C, EST, 20000); await sleep(6000);
const cdp = await C.ctx.newCDPSession(C.page());
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 2, mobile: false });
await C.ev(() => { try { window._setView('leads'); } catch (e) {} }); await sleep(1500);
const dialogs0 = C.dialogs.length;

/* 1. the sheet on a priority-3 lead */
ok('the page knows the rule (window._gcPrio10) and that an estimator is not an Owner', await wait(C, () => !!window._gcPrio10 && window._gcPrio10.admin() === false && window._gcPrio10.MSG));
await C.ev(() => window._gcBidPost.open({ leadId: 'L1' }));
const ban = await wait(C, () => { const x = document.querySelector('#gcbp-modal [data-bp-prio10]'); return x ? x.textContent : null; }, null, 15000);
ok('1a the sheet says it at the top, in red, with the lead\'s priority', !!ban && ban.indexOf(MSG) > -1 && /priority 3/.test(ban), ban);
await C.ev(() => { const b = document.querySelector('#gcbp-modal [data-bp="trade"]'); if (b) b.click(); });
const n1 = POSTS.length;
await C.ev(() => document.querySelector('#gcbp-modal [data-bp="post"]').click()); await sleep(800);
const err = await C.ev(() => { const e = document.querySelector('#gcbp-modal [data-bp-err]'); return e ? e.textContent : null; });
ok('1b 📢 Put on bid portal → the same words in the sheet\'s own line; nothing sent; the sheet stays', err === MSG && POSTS.length === n1 && !!(await C.ev(() => document.getElementById('gcbp-modal'))), { err, posts: POSTS.slice(n1) });
if (SHOT) await C.page().screenshot({ path: SHOT });
await C.ev(() => { const m = document.getElementById('gcbp-modal'); if (m) m.remove(); });

/* 2. Put selected */
const n2 = POSTS.length;
await C.ev(() => { window._gcSure = async () => true;   /* the page asks first (patch BIDSURE, own test): yes */ return window._gcBidPost.bulk(['L1']); }); await sleep(1500);
const tst = await C.ev(() => [...document.querySelectorAll('body *')].filter(x => x.children.length === 0 && /not posted: Only priority 10/.test(x.textContent || '')).map(x => x.textContent)[0] || '');
ok('2 📢 Put selected on bid portal: the priority-3 lead is skipped and counted; nothing sent', POSTS.slice(n2).filter(p => p.op === 'postjob').length === 0 && tst.indexOf(MSG) > -1, { tst, posts: POSTS.slice(n2) });

/* 3. Ready to post */
const rd = await C.ev(() => window._gcPrio10.blocked({ leadId: 'L1' }));
const n3 = POSTS.length;
await sleep(2500);
const row = await C.ev(() => { let rows = []; (window._gcApxExtra || []).forEach(g => { try { rows = rows.concat(g() || []); } catch (e) {} }); const r = rows.find(x => x && x.kind === 'bid_ready'); if (!r) return null; const p = r.approve && r.approve.f && r.approve.f(); return { chain: r.chain }; });
await sleep(800);
ok('3 📢 Ready to post: the row says it; 📢 Post sends nothing', rd === true && (!row || (row.chain.indexOf(MSG) > -1)) && !POSTS.slice(n3).some(p => p.op === 'ready.post'), { rd, row, posts: POSTS.slice(n3) });

/* 4. setting a lead to 10 puts nothing on the portal by itself (owner 12/10: "all 10s don't auto become in portals") */
await C.ev(() => window._gcLeadsHub.open('L2'));
const pb = await wait(C, () => !!document.querySelector('#gcl-drawer [data-gcl-prio="10"]'), null, 15000);
const n4 = POSTS.length;
if (pb) await C.ev(() => document.querySelector('#gcl-drawer [data-gcl-prio="10"]').click());
await sleep(3000);
ok('4a the 10 in the lead drawer saves the priority and sends nothing to the bid portal (RESBIDS 12/16: only the ⭐ P10 card request)', !!pb && POSTS.slice(n4).filter(p => p.op !== 'planset' /* the plans list, patch ONEPLAN */).every(p => p.op === 'ready.p10' && p.leadId === 'L2') && !(await C.ev(() => 'auto' in (window._gcPrio10 || {}))), POSTS.slice(n4));
await C.ev(() => { try { window._gcLeadsHub.close(); } catch (e) {} });
await C.ev(() => window._gcBidPost.open({ leadId: 'L2' }));
await wait(C, () => document.querySelector('#gcbp-modal #gcbp-title'), null, 15000);
ok('4b … now a 10: its sheet has no red line (a person posts it)', await C.ev(() => !document.querySelector('#gcbp-modal [data-bp-prio10]')));
await C.ev(() => { const m = document.getElementById('gcbp-modal'); if (m) m.remove(); });

/* 5. a priority-10 lead posts */
await C.ev(() => window._gcBidPost.open({ leadId: 'L3' }));
await wait(C, () => document.querySelector('#gcbp-modal #gcbp-title'), null, 15000);
const noBan = await C.ev(() => !document.querySelector('#gcbp-modal [data-bp-prio10]'));
await C.ev(() => { const b = document.querySelector('#gcbp-modal [data-bp="trade"]'); if (b) b.click(); });
const n5 = POSTS.length;
await C.ev(() => document.querySelector('#gcbp-modal [data-bp="post"]').click());
await wait(C, () => !document.getElementById('gcbp-modal'), null, 10000);
ok('5 a priority-10 lead: no red line, 📢 posts (op postjob)', noBan && POSTS.slice(n5).some(p => p.op === 'postjob' && p.leadId === 'L3'), POSTS.slice(n5));
ok('Z no alert / confirm from this patch (the old bulk confirm only), no page errors', C.dialogs.slice(dialogs0).every(d => d.type === 'confirm' && /Put 1 lead/.test(d.message)) && !C.errs.length, { d: C.dialogs.slice(dialogs0), e: C.errs });
await C.close();
const pass = R.filter(Boolean).length; console.log(`\nPRIO10 ${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
