// test_RESBIDS.mjs <build-dir> [shot-png] — patch RESBIDS in the CRM page (owner 12/16: residential leads go on the bid portal 🔒 private,
// trade by trade; a lead set to priority 10 gets a pre-filled ✅ Approvals card, never a post).
// Offline harness (tools/tests/lib/wN), made-up people and leads; bid-hub / bid-inbox answered here (recorded, never a real portal).
//   1. 📢 Put on bid portal on a residential lead: 🔒 Private picked, the note, 🔧 Trade by trade picked; 📢 with no trade → the sheet's own
//      line, nothing sent; with a trade → op postjob, private, wholeJob false
//   2. 🏠 Whole job is still there: picked → posts with no trade, wholeJob true
//   3. a commercial lead's sheet: no residential panel (as before)
//   4. 📢 Put selected: the residential lead is skipped and counted; the commercial one goes
//   5. setting a residential lead to 10 in its drawer → nothing posted; one ready.p10 call (the card); the card row on ✅ Approvals says
//      ✅ Post it / ✏️ Edit / ✖ Don't post with the pre-filled fields
//   6. 🏗 Bid portal tab, an admin: the 🔔 notice lists the residential lead on the public bid site with 🔒 Make private / 🗄 Take down
//      (asked inline; archive = op unpost); the commercial public job is not listed
//   Z. no alert / prompt; no page errors
import path from 'path'; const BUILD = path.resolve(process.argv[2] || '.'), SHOT = process.argv[3] || '';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const { computer, signIn, sleep, cset, resetCloud } = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const at = new Date(Date.now() - 864e5).toISOString(), due = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10);
const ADM = 'wjohnson@grayco-cs.com';
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: ADM, role: 'Admin', payType: 'owner', active: true }]);
const P = { priority: 10, prioritySetAt: at, prioritySetBy: 'Wesley Johnson' };
cset('leads', [
  Object.assign({ id: 'LR1', name: 'Demo Rose Kitchen', type: 'Residential Reno', stage: 'New Lead', address: '5 Demo Rd', city: 'Memphis', state: 'TN', bidDue: due + 'T14:00', createdAt: at, updatedAt: at }, P),
  Object.assign({ id: 'LR2', name: 'Demo Reed Bath', type: 'Bath', source: 'CompanyCam', stage: 'New Lead', address: '7 Demo Ct', bidDue: due + 'T14:00', createdAt: at, updatedAt: at }, P),
  { id: 'LR3', name: 'Demo Rye Porch', type: 'Residential Reno', stage: 'New Lead', address: '9 Demo Ln', priority: 6, prioritySetAt: at, prioritySetBy: 'Wesley Johnson', createdAt: at, updatedAt: at },
  Object.assign({ id: 'LC1', name: 'Demo Cedar Clinic', type: 'Commercial Reno', stage: 'New Lead', address: '3 Demo Pkwy', bidDue: due + 'T10:00', createdAt: at, updatedAt: at }, P)]);
const POSTS = [], INBOX = [];
const JOBS = [
  { id: 'J_RPUB', title: 'Demo Reed Bath', crmLeadId: 'LR2', visibility: 'public', status: 'open', due, trades: '', postedAt: at },
  { id: 'J_CPUB', title: 'Demo Cedar Clinic', crmLeadId: 'LC1', visibility: 'public', status: 'open', due, trades: 'Drywall', postedAt: at, projectType: 'commercial' }];
const wait = async (c, f, arg, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await c.ev(f, arg).catch(() => null); if (v) return v; await sleep(300); } return v; };
const C = await computer(ADM, { build: BUILD });
await C.ctx.route('**/.netlify/functions/bid-hub*', async rt => {
  const u = new URL(rt.request().url()), J = (b, code) => rt.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(b) });
  if (rt.request().method() === 'POST') { const b = JSON.parse(rt.request().postData() || '{}'); POSTS.push(b); return J({ ok: true, jobId: 'J_' + POSTS.length, created: true, visibility: b.visibility, files: 0, notCopied: [] }); }
  if (u.searchParams.get('jobs')) return J({ ok: true, jobs: JOBS, me: { email: ADM, admin: true, estimator: false, canInvite: true, canPublic: true } });
  if (u.searchParams.get('posted')) return J({ error: 'no' }, 404);
  return J({ ok: true, subs: [], bids: [] });
});
const CARD = { kind: 'p10', id: 'p10:LR3', state: 'open', mode: 'post', title: '⭐ Priority 10 — post it?: Demo Rye Porch — 0 plans, 0 specs', leadTitle: 'Demo Rye Porch', leadId: 'LR3', counts: {}, canPost: true, updatedAt: at, urgent: false,
  files: [], invite: [{ name: 'Demo Tile Co' }], forWhy: 'set it to 10', body: { title: 'Demo Rye Porch', scope: 'New porch tile', trades: ['Tile'], due, ourDue: due, address: '9 Demo Ln', city: 'Memphis, TN', visibility: 'private', residential: true, resMode: 'trades' } };
let cardOn = false;
await C.ctx.route('**/.netlify/functions/bid-inbox*', async rt => {
  const u = new URL(rt.request().url()), J = b => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
  if (rt.request().method() === 'POST') { const b = JSON.parse(rt.request().postData() || '{}'); INBOX.push(b); if (b.op === 'ready.p10') { cardOn = true; return J({ ok: true, state: 'open', id: 'p10:' + b.leadId }); } return J({ ok: true }); }
  if (u.searchParams.get('ready')) return J({ ok: true, drafts: cardOn ? [CARD] : [] });
  return J({ ok: true });
});
await signIn(C, ADM, 20000); await sleep(6000);
await C.ev(() => { try { window._setView('leads'); } catch (e) {} }); await sleep(1500);
const dialogs0 = C.dialogs.length;
await wait(C, () => !!(window._gcBidPost && window._gcBidPost.open && window._gcLeadsHub), null, 60000);
const close = () => C.ev(() => { const m = document.getElementById('gcbp-modal'); if (m) m.remove(); });

/* 1. the sheet on a residential lead */
await C.ev(() => window._gcBidPost.open({ leadId: 'LR1' }));
await wait(C, () => document.querySelector('#gcbp-modal #gcbp-title'), null, 15000);
const s1 = await wait(C, () => { const m = document.getElementById('gcbp-modal'); if (!m || !m.querySelector('[data-rb-panel]')) return null;
  const v = m.querySelector('input[name="gcbp-vis"]:checked'), md = m.querySelector('input[name="gcbp-resmode"]:checked');
  return { vis: v && v.value, mode: md && md.value, note: (m.querySelector('[data-rb-note]') || {}).textContent || '', whole: !!m.querySelector('input[name="gcbp-resmode"][value="whole"]') }; }, null, 8000);
ok('1a residential lead: 🔒 Private picked, 🔧 Trade by trade picked, the note says it', !!s1 && s1.vis === 'private' && s1.mode === 'trades' && s1.note.indexOf('Residential: most trades go to our regular guys — post only the trades you need prices on.') > -1, s1);
let n = POSTS.length;
await C.ev(() => document.querySelector('#gcbp-modal [data-bp="post"]').click()); await sleep(800);
const e1 = await C.ev(() => (document.querySelector('#gcbp-modal [data-bp-err]') || {}).textContent || '');
ok('1b 📢 with no trade picked → the sheet\'s own line (pick trades or 🏠 Whole job); nothing sent', /pick the trade/.test(e1) && /Whole job/.test(e1) && !POSTS.slice(n).some(p => p.op === 'postjob'), { e1, posts: POSTS.slice(n) });
await C.ev(() => { const b = document.querySelector('#gcbp-modal [data-bp="trade"]'); if (b) b.click(); });
await C.ev(() => document.querySelector('#gcbp-modal [data-bp="post"]').click());
await wait(C, () => !document.getElementById('gcbp-modal'), null, 10000);
const p1 = POSTS.slice(n).find(p => p.op === 'postjob') || {};
ok('1c with one trade → op postjob, 🔒 private, trade by trade (wholeJob false)', p1.leadId === 'LR1' && p1.visibility === 'private' && p1.trades.length === 1 && p1.wholeJob === false, p1);
if (SHOT) { await C.ev(() => window._gcBidPost.open({ leadId: 'LR1' })); await wait(C, () => document.querySelector('#gcbp-modal [data-rb-panel]'), null, 8000); await C.page().screenshot({ path: SHOT }); await close(); }

/* 2. 🏠 Whole job */
await C.ev(() => window._gcBidPost.open({ leadId: 'LR1' }));
await wait(C, () => document.querySelector('#gcbp-modal [data-rb-panel]'), null, 15000);
await C.ev(() => { const r = document.querySelector('#gcbp-modal input[name="gcbp-resmode"][value="whole"]'); if (!r) return; r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); });
n = POSTS.length;
await C.ev(() => document.querySelector('#gcbp-modal [data-bp="post"]').click());
await wait(C, () => !document.getElementById('gcbp-modal'), null, 10000);
const p2 = POSTS.slice(n).find(p => p.op === 'postjob') || {};
ok('2 🏠 Whole job picked → posts with no trade, wholeJob true, still 🔒 private', p2.wholeJob === true && p2.trades.length === 0 && p2.visibility === 'private', p2);
await close();

/* 3. a commercial lead: as before */
await C.ev(() => window._gcBidPost.open({ leadId: 'LC1' }));
await wait(C, () => document.querySelector('#gcbp-modal #gcbp-title'), null, 15000); await sleep(400);
ok('3 a commercial lead\'s sheet: no residential panel', await C.ev(() => !document.querySelector('#gcbp-modal [data-rb-panel]')));
await close();

/* 4. Put selected */
n = POSTS.length;
await C.ev(() => { window._gcSure = async () => true;   /* the page asks first (patch BIDSURE, own test): yes */ return window._gcBidPost.bulk(['LR1', 'LC1']); }); await sleep(2000);
const sent4 = POSTS.slice(n).filter(p => p.op === 'postjob').map(p => p.leadId);
const tst = await C.ev(() => [...document.querySelectorAll('body *')].filter(x => x.children.length === 0 && !/^(SCRIPT|STYLE)$/.test(x.tagName) && /residential not posted/.test(x.textContent || '')).map(x => x.textContent)[0] || '');
ok('4 📢 Put selected: the residential lead skipped and counted; the commercial one as before (already on the portal → counted there)', !sent4.includes('LR1') && /1 residential not posted/.test(tst) && /1 already there/.test(tst), { sent4, tst });

/* 5. set a residential lead to 10 */
await C.ev(() => window._gcLeadsHub.open('LR3'));
const pb = await wait(C, () => !!document.querySelector('#gcl-drawer [data-gcl-prio="10"]'), null, 15000);
n = POSTS.length; const i0 = INBOX.length;
if (pb) await C.ev(() => document.querySelector('#gcl-drawer [data-gcl-prio="10"]').click());
await sleep(3500);
ok('5a priority 10 on a residential lead → nothing posted; exactly one card request (ready.p10)', !!pb && POSTS.slice(n).filter(p => p.op === 'postjob').length === 0 && INBOX.slice(i0).filter(b => b.op === 'ready.p10' && b.leadId === 'LR3').length === 1, { posts: POSTS.slice(n), inbox: INBOX.slice(i0) });
await C.ev(() => { try { window._gcLeadsHub.close(); } catch (e) {} });
await C.ev(() => { try { window._gcPPLogin.readyLoad(); } catch (e) {} }); await sleep(2000);
const row = await C.ev(() => { let rows = []; (window._gcApxExtra || []).forEach(g => { try { rows = rows.concat(g() || []); } catch (e) {} }); const r = rows.find(x => x && x.kind === 'bid_p10'); return r ? { t: r.title, chain: r.chain, a: r.approve && r.approve.l, e: r.edit && r.edit.l, d: r.doc && r.doc.l } : null; });
ok('5b the card on ✅ Approvals: ✅ Post it / ✏️ Edit / ✖ Don\'t post, pre-filled (trade by trade: Tile, 🔒 private, address, subs to invite)', !!row && row.a === '✅ Post it' && row.e === '✏️ Edit' && row.d === '✖ Don\'t post' && /trade by trade: Tile/.test(row.chain) && /🔒 private/.test(row.chain) && /Demo Tile Co/.test(row.chain), row);

/* 6. 🏗 Bid portal tab: the 🔔 notice */
await C.ev(() => { try { localStorage.setItem('gc_bp_mode:' + 'wjohnson@grayco-cs.com', 'crm'); } catch (e) {} window._setView('bidportal'); });
const nt = await wait(C, () => { const x = document.querySelector('[data-rb-notice]'); return x ? { t: x.textContent, jobs: [...x.querySelectorAll('[data-rb-job]')].map(e => e.getAttribute('data-rb-job')) } : null; }, null, 20000);
ok('6a admin: 🔔 notice lists the residential lead on the public bid site (not the commercial one), with 🔒 Make private / 🗄 Take down', !!nt && /1 residential lead is on the public bid site/.test(nt.t) && nt.jobs.join() === 'J_RPUB' && /Make private/.test(nt.t) && /Take down/.test(nt.t), nt);
n = POSTS.length;
await C.ev(() => document.querySelector('[data-rb-notice] [data-rb-a="down"]').click()); await sleep(500);
const asked = await C.ev(() => (document.querySelector('[data-rb-notice] [data-rb-a="down"]') || {}).textContent || '');
ok('6b 🗄 Take down asks inline first (no confirm), nothing sent yet', /Tap again/.test(asked) && POSTS.length === n, asked);
await C.ev(() => document.querySelector('[data-rb-notice] [data-rb-a="down"]').click()); await sleep(1200);
ok('6c … tapped again → op unpost (archive, never delete) for that job', POSTS.slice(n).some(p => p.op === 'unpost' && p.jobId === 'J_RPUB'), POSTS.slice(n));
n = POSTS.length;
await C.ev(() => { const b = document.querySelector('[data-rb-notice] [data-rb-a="private"]'); if (b) b.click(); }); await sleep(1200);
ok('6d 🔒 Make private → op visibility private', POSTS.slice(n).some(p => p.op === 'visibility' && p.mode === 'private' && p.jobId === 'J_RPUB'), POSTS.slice(n));
ok('Z no alert / prompt from this patch (only the old bulk confirm), no page errors', C.dialogs.slice(dialogs0).every(d => d.type === 'confirm' && /Put \d lead/.test(d.message)) && !C.errs.length, { d: C.dialogs.slice(dialogs0), e: C.errs });
await C.close();
const pass = R.filter(Boolean).length; console.log(`\nRESBIDS ${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
