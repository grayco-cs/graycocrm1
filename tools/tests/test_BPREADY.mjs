// test_BPREADY.mjs [build-dir] [folder for pictures] [part: list | tab | lead | est | apm | phone; none = all] — patch BPREADY in the CRM page (owner 12/28: filled-in cards for every commercial bid,
// "9 needs approval for portal to admin", priority 10 set by an admin goes by itself, no plans = private only, admins see what has no plans).
// Offline harness (tools/tests/lib/wN), made-up people, leads and jobs; the bid site's answers are made here, nothing real is called.
import path from 'path';
const BUILD = path.resolve(process.argv[2] || '.'), SHOW = process.argv[3] || '', PART = process.argv[4] || '', on = p => !PART || PART === p;
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS } = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const ADM = 'admin@example.test', EST = 'estimator@example.test', APM = 'assistant@example.test';
ACCOUNTS[ADM] = { id: 'u-bpadm', name: 'Demo Admin', role: 'admin' }; ACCOUNTS[EST] = { id: 'u-bpest', name: 'Demo Estimator', role: 'staff' }; ACCOUNTS[APM] = { id: 'u-bpapm', name: 'Demo Assistant', role: 'staff' };
const at = new Date(Date.now() - 864e5).toISOString(), day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const lead = (id, name, p, n) => ({ id, name, type: 'Commercial', stage: 'New Lead', address: n + ' Demo Pkwy', city: 'Memphis', state: 'TN', estimator: 'Demo Estimator', estimatorEmail: EST, bidDue: day(n) + 'T14:00', priority: p, prioritySetAt: at, prioritySetBy: 'Demo Admin', createdAt: at, updatedAt: at });
resetCloud();
cset('users', [{ id: 'u1', name: 'Demo Admin', email: ADM, role: 'Admin', active: true }, { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true }, { id: 'u3', name: 'Demo Assistant', email: APM, role: 'Assistant PM', active: true }]);
cset('leads', [lead('L1', 'Demo Cedar Clinic', 9, 6), lead('L2', 'Demo Oak School', 9, 4), lead('L3', 'Demo Birch Depot', 10, 9), lead('L4', 'Demo Elm Library', 7, 12), lead('L5', 'Demo Pine Bank', 8, 10), Object.assign(lead('L6', 'Demo Fir Annex', 9, 11), { estimator: 'Demo Assistant', estimatorEmail: APM })]);
const NEED = [{ k: 'walk', l: 'Pre-bid or site visit', todo: 'Look in the invitation: date, or none.', must: false }, { k: 'plans', l: 'Plans', todo: 'Add the plans.', must: true }];
const base = (id, name, prio, n, x, adm) => Object.assign({ kind: 'p10', group: 'bid', id: 'p10:' + id, state: 'open', mode: 'post', title: name, leadTitle: name, leadId: id, prio, bidDue: day(n), counts: {}, canPost: adm, waiting: !adm, updatedAt: at, createdAt: at, urgent: false, needs: [], complete: true, plans: { state: 'ok', why: '' },
  files: [{ ref: 'sb:crm-files/' + id + '-a.pdf', name: 'A-1 Floor plan.pdf', type: 'application/pdf', kind: 'plans' }, { ref: 'sb:crm-files/' + id + '-b.pdf', name: 'Addendum 1.pdf', type: 'application/pdf', kind: 'addenda' }], links: [], room: null, invite: [{ name: 'Demo Roofing Co', email: 'roof@example.test', selected: true }, { name: 'Demo Drywall Co', email: 'wall@example.test', selected: true }],
  body: { title: name, address: n + ' Demo Pkwy', city: 'Memphis, TN', ourDue: day(n), ourDueTime: '14:00', due: day(n - 1), dueTime: '14:00', scope: 'New roof and drywall repair in the waiting room.', trades: ['Roofing', 'Drywall'], walk: { date: day(2), time: '10:00', location: 'Front door', mandatory: true }, contact: 'Questions by e-mail only', questionsDue: day(3) } }, x || {});
const SRV = { drafts: adm => D.filter(d => d.state === 'open').map(d => Object.assign({}, d, { canPost: adm, waiting: !adm })), auto: [], noPlans: [{ id: 'J1', title: 'Demo Maple Shop', pub: true, due: day(5), why: 'only the bid invitation letter is there' }, { id: 'J2', title: 'Demo Ash Gym', pub: false, due: day(8), why: 'no plans added yet' }], inv: { J4: { s: 'no', n: 12, fit: 12 } } };   /* patch SUBSORT: a 10's matching subs wait for an admin */
const D = [base('L2', 'Demo Oak School', 9, 4, { needs: NEED, complete: false, plans: { state: 'none', why: 'no plans added yet' }, files: [], room: { name: 'Demo Builders plan room', url: 'https://plans.example.test/oak' }, invite: [{ name: 'Demo Roofing Co', email: 'roof@example.test', selected: false }] }),
  base('L3', 'Demo Birch Depot', 10, 9), base('L1', 'Demo Cedar Clinic', 9, 6, { held: [{ ref: 'sb:crm-files/L1-e.pdf', name: 'Estimate 1042.pdf', type: 'application/pdf', size: 900 }] })];
D[0].body.walk = null;
const JOBS = [{ id: 'J1', title: 'Demo Maple Shop', visibility: 'public', status: 'open', due: day(5), trades: 'Roofing', postedAt: at, noPlans: { why: 'only the letter' } }, { id: 'J2', title: 'Demo Ash Gym', visibility: 'private', status: 'open', due: day(8), trades: 'Drywall', postedAt: at, noPlans: { why: 'no plans' } },
  { id: 'J3', title: 'Demo Holly Store', visibility: 'private', status: 'open', due: day(9), trades: 'Paint', postedAt: at, plansHere: true }, { id: 'J4', title: 'Demo Ivy Hall', visibility: 'public', status: 'open', due: day(9), trades: 'Paint', postedAt: at, auto10: { missing: [] } }];
const HUB = [], INB = [];
const NOP = 'No plans yet, so this job can only be 🔒 private (the subs you invite). Add the plans to make it public.';
async function person(who, size) {
  const adm = who === ADM, C = await computer(who, Object.assign({ build: BUILD, dsf: 2, deviceScaleFactor: 2 }, size && size.width < 600 ? { mobile: true, viewport: size } : {}));
  await C.ctx.route('**/.netlify/functions/bid-hub*', async rt => {
    const u = new URL(rt.request().url()), J = (b, c) => rt.fulfill({ status: c || 200, contentType: 'application/json', body: JSON.stringify(b) });
    if (rt.request().method() === 'POST') { const b = JSON.parse(rt.request().postData() || '{}'); HUB.push(Object.assign({ who: adm ? 'adm' : 'est' }, b));
      if (b.op === 'postjob' && !adm) return J({ error: 'Sent to an admin to approve', toAdmin: { id: 'p10:' + b.leadId, lead: b.leadId } }, 409);
      if ((b.op === 'postjob' || b.op === 'visibility') && (b.visibility || b.mode) === 'public' && b.jobId !== 'J3') return J({ error: NOP, noPlans: { why: 'no plans added yet', room: { name: 'Demo plan room', url: 'https://plans.example.test/x' } } }, 409);
      return J({ ok: true, jobId: b.jobId || 'JN', created: !b.jobId, visibility: b.visibility || b.mode, files: 0, notCopied: [] }); }
    if (u.searchParams.get('jobs')) return J({ ok: true, jobs: JOBS, me: { email: who, admin: adm, estimator: !adm, canInvite: true, canPublic: true } });
    if (u.searchParams.get('posted')) return J({ error: 'no' }, 404);
    return J({ ok: true, subs: [{ email: 'roof@example.test', company: 'Demo Star Roofing', trades: ['Shingle roofing'], flag: 'preferred' }], bids: [] });
  });
  await C.ctx.route('**/.netlify/functions/bid-inbox*', async rt => {
    const u = new URL(rt.request().url()), J = (b, c) => rt.fulfill({ status: c || 200, contentType: 'application/json', body: JSON.stringify(b) });
    if (rt.request().method() === 'POST') { const b = JSON.parse(rt.request().postData() || '{}'), d = D.find(x => x.id === b.id); INB.push(Object.assign({ who: adm ? 'adm' : 'est' }, b));
      if (b.op === 'ready.p10') { if (adm) { SRV.auto = [{ leadId: b.leadId, at: new Date().toISOString() }]; return J({ ok: true, state: 'waiting', at }); } return J({ ok: true, state: 'open', id: 'p10:' + b.leadId }); }
      if (b.op === 'ready.undo10') { SRV.auto = []; return J({ ok: true, state: 'undone' }); }
      if (b.op === 'ready.save' && d) { Object.keys(b).forEach(k => { if (['title', 'city', 'scope', 'trades', 'contact', 'address', 'due', 'ourDue'].includes(k)) d.body[k] = b[k]; }); if (b.walk) { d.body.walk = b.walk.none ? null : b.walk; d.body.noWalk = !!b.walk.none; d.needs = d.needs.filter(x => x.k !== 'walk'); } if (b.links) { d.links = d.links.concat(b.links); d.plans = { state: 'ok', why: '' }; d.needs = d.needs.filter(x => x.k !== 'plans'); d.complete = true; } return J({ ok: true, draft: Object.assign({}, d, { canPost: adm, waiting: !adm }) }); }
      if (b.op === 'ready.post' && d) { if (!adm) return J({ error: 'Waiting for an admin: only an Owner or Admin puts it on the bid portal.' }, 403); d.state = 'posted'; return J({ ok: true, jobId: 'JP', visibility: b.vis, invited: 2 }); }
      if (b.op === 'ready.postall') { let n = 0; D.forEach(x => { if (x.state === 'open' && x.complete && x.prio >= 10) { x.state = 'posted'; n++; } }); return J({ ok: true, posted: n, left: 0, failed: [] }); }
      if (b.op === 'ready.inv') return J({ ok: true, jobId: b.jobId, title: 'Demo Ivy Hall', trades: [{ id: 'paint', label: 'Paint', rows: [{ email: 'p@example.test', company: 'Demo Paint', tick: true, notes: [] }], unsorted: 0 }], left: {}, unknown: [], n: 1, fit: 1 });
      return J({ ok: true, invited: 12 }); }
    if (u.searchParams.get('ready')) return J({ ok: true, drafts: SRV.drafts(adm), bp: { admin: adm, auto: SRV.auto, noPlans: adm ? SRV.noPlans : [], invites: [], inv: adm ? SRV.inv : null } });
    return J({ ok: true });
  });
  await signIn(C, who, 20000); if (size) await C.page().setViewportSize(size); await sleep(5000);
  C.wait = async (f, a, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await C.ev(f, a).catch(() => null); if (v) return v; await sleep(300); } return v; };
  await C.wait(() => !!(window._gcBidReady && window._gcPPLogin && window._gcBidPost && window._gcLeadsHub), null, 60000);
  await C.ev(() => window._gcPPLogin.readyLoad()); await C.wait(() => window._gcBidReady.cards().length > 0, null, 15000);
  return C;
}
const clickIn = (C, sel) => C.ev(q => { const b = document.querySelector(q); if (!b) return false; b.click(); return true; }, sel);
const shot = async (C, name, sel) => { if (!SHOW) return; const p = C.page(); if (sel) { const e = await p.$(sel); if (e) return void await e.screenshot({ path: path.join(SHOW, name) }); } await p.screenshot({ path: path.join(SHOW, name) }); };

/* ── the admin, on a computer ── */
let C, v, d0 = 0; const BIG = { width: 1280, height: 1000 };
if (on('list')) {
C = await person(ADM, BIG); d0 = C.dialogs.length;
v = await C.ev(() => { let r = []; (window._gcApxExtra || []).forEach(g => { try { r = r.concat(g() || []); } catch (e) {} }); return r.filter(x => x && x.src === 'bp').map(x => ({ t: x.title, c: x.chain, mine: x.mine, u: x.escalated, a: x.approve && x.approve.l })); });
ok('1 Approvals: one row "Ready for the bid portal (3)", not three; one row for the 2 jobs without plans, urgent (one is public)', v.length === 2 && v[0].t === 'Ready for the bid portal (3)' && /2 complete · 1 need info/.test(v[0].c) && v[1].t === 'On the bid portal without plans (2)' && v[1].u && v.every(x => x.mine), v);
v = await C.wait(() => { const st = window._gcApprovalCurrent && window._gcApprovalCurrent(); if (!st) return null; const l = Object.values(st.groups).flat().filter(x => /bpr:/.test(x.id)); return l.length ? l.map(x => x.title) : null; });
ok('2 both count in the one Approvals number', v && v.length === 2, v);
await C.ev(() => window._setView('approvals')); v = await C.wait(() => { const m = document.getElementById('gc-apx-mount'); return m && /Ready for the bid portal/.test(m.textContent) && /without plans/.test(m.textContent); }); ok('3 the Approvals tab shows both', !!v);
await C.ev(() => window._gcBidReady.open('bids')); await sleep(900);
v = await C.ev(() => [...document.querySelectorAll('#gcbr-modal [data-br-card]')].map(x => x.getAttribute('data-br-card')).join());
ok('4 the list: complete ones first, soonest bid first', v === 'p10:L1,p10:L3,p10:L2', v);
await clickIn(C, '[data-br-card="p10:L1"] [data-br="tog"]'); await sleep(300);
v = await C.ev(() => { const c = document.querySelector('[data-br-card="p10:L1"]'); return { t: c.querySelector('[data-br-k="title"]').value, tr: c.querySelector('[data-br-k="trades"]').value, w: c.querySelector('[data-br-k="walkd"]').value, pub: !!c.querySelector('[data-vis="public"]'), subs: [...c.querySelectorAll('[data-br-pick]')].map(x => x.checked).join() }; });
ok('5 the card is filled in: title, trades, site visit, both subs ticked, Post public there', v.t === 'Demo Cedar Clinic' && v.tr === 'Roofing, Drywall' && !!v.w && v.pub && v.subs === 'true,true', v);
await shot(C, 'ready-cards.png');
v = await C.ev(() => { const c = document.querySelector('[data-br-card="p10:L1"]'); return { held: (c.querySelector('[data-br-held]') || {}).textContent, row: /Estimate 1042\.pdf/.test(c.textContent), put: c.querySelectorAll('[data-br="putin"]').length, con: /staff only/.test(c.textContent) }; });
await clickIn(C, '[data-br-card="p10:L1"] [data-br="putin"]'); await sleep(700); { const b = INB.filter(x => x.op === 'ready.save').pop();
ok('5b our own estimate is kept back and said so; "Put in" is a person\'s tap and sends just that file; contact rules are marked staff only', /Kept back/.test(v.held || '') && v.row && v.put === 1 && v.con && b && b.files && b.files.length === 1 && b.files[0].name === 'Estimate 1042.pdf', { v, b }); }
await clickIn(C, '[data-br-card="p10:L2"] [data-br="tog"]'); await sleep(300);
v = await C.ev(() => { const c = document.querySelector('[data-br-card="p10:L2"]'); return { x: c.textContent, pub: !!c.querySelector('[data-vis="public"]'), prv: !!c.querySelector('[data-vis="private"]'), tick: [...c.querySelectorAll('[data-br-pick]')].some(x => x.checked), up: !!c.querySelector('[data-br="up"]'), room: (c.querySelector('.box a') || {}).textContent }; });
ok('6 no plans: only Post private, Add plans, where the plans are, nobody ticked, "Needs info"', !v.pub && v.prv && v.up && !v.tick && /Demo Builders plan room/.test(v.room) && /No plans yet/.test(v.x) && /Needs info: Pre-bid or site visit/.test(v.x), v);
await C.ev(() => document.querySelector('[data-br-card="p10:L2"]').scrollIntoView({ block: 'start' })); await sleep(200); await shot(C, 'no-plans-private-only.png');
await C.ev(() => { const c = document.querySelector('[data-br-card="p10:L2"]'), t = c.querySelector('[data-br-k="contact"]'); t.value = 'Call the office'; t.dispatchEvent(new Event('input', { bubbles: true })); window._gcPPLogin.readyLoad(); }); await sleep(3500);
v = await C.ev(() => document.querySelector('[data-br-card="p10:L2"] [data-br-k="contact"]').value); ok('7 a refresh does not wipe what is being typed', v === 'Call the office', v);
await clickIn(C, '[data-br-card="p10:L2"] [data-br="save"]'); await sleep(900); v = INB.filter(b => b.op === 'ready.save').pop();
ok('8 Save sends only what was changed', v && v.contact === 'Call the office' && v.title === undefined && v.scope === undefined, v);
await clickIn(C, '[data-br-card="p10:L1"] [data-br="tog"]'); await sleep(400); await clickIn(C, '[data-br-card="p10:L1"] [data-vis="public"]'); await sleep(1500);
ok('9 Post public → one post, public; the card leaves the list', INB.filter(b => b.op === 'ready.post').length === 1 && INB.find(b => b.op === 'ready.post').vis === 'public' && await C.ev(() => !document.querySelector('[data-br-card="p10:L1"]')), INB.slice(-3));
await clickIn(C, '#gcbr-modal [data-br="all"]'); await sleep(300); const n1 = INB.filter(b => b.op === 'ready.postall').length; await clickIn(C, '#gcbr-modal [data-br="all"]'); await sleep(1500);
ok('10 Post all ready (1): asks once on the page, then posts', n1 === 0 && INB.filter(b => b.op === 'ready.postall').length === 1 && await C.ev(() => !document.querySelector('[data-br-card="p10:L3"]')));
await C.ev(() => window._gcBidReady.open('noplans')); await sleep(900); await shot(C, 'admin-alert.png');
v = await C.ev(() => { const a = document.querySelector('[data-br-npj="J1"]'), b = document.querySelector('[data-br-npj="J2"]'); return { a: a.textContent, b: b.textContent }; });
ok('11 without plans: the public one is urgent with Make private; the private one has Add plans / Take down only', /Urgent: public/.test(v.a) && /Make private/.test(v.a) && !/Make private/.test(v.b) && /Add plans/.test(v.b) && /Take down/.test(v.b), v);
await clickIn(C, '[data-br-npj="J1"] [data-br="np-priv"]'); await sleep(600); await clickIn(C, '[data-br-npj="J2"] [data-br="np-down"]'); await sleep(200); const n2 = HUB.filter(b => b.op === 'unpost').length; await clickIn(C, '[data-br-npj="J2"] [data-br="np-down"]'); await sleep(600);
ok('12 Make private / Take down (asks once) reach the server', HUB.some(b => b.op === 'visibility' && b.mode === 'private' && b.jobId === 'J1') && n2 === 0 && HUB.some(b => b.op === 'unpost' && b.jobId === 'J2'));
ok('12b the admin\'s page: no pop-ups, no page errors', C.dialogs.length === d0 && !C.errs.length, { d: C.dialogs.slice(d0), e: C.errs }); await C.close();
}
if (on('tab')) {
C = await person(ADM, BIG); d0 = C.dialogs.length;
await C.ev(() => { window._gcBidReady.close(); window._setView('bidportal'); try { window._gcSys.bp.setMode('crm'); } catch (e) {} });
v = await C.wait(() => { const t = document.getElementById('gcbr-tab'), f = document.querySelector('[data-f="noplans"]'); return t && f && document.querySelector('[data-br-mark="J1"]') ? { t: t.textContent, f: f.textContent } : null; });
ok('13 Bid portal tab: red "No plans" mark and filter (2), "Plans are here: make it public?", 12 matching subs with their list, no switch', v && /\(2\)/.test(v.f) && /Plans are here/.test(v.t) && /12 matching subs/.test(v.t) && /nobody invited yet/.test(v.t) && !/posts itself/.test(v.t), v);
await clickIn(C, '[data-f="noplans"]'); await sleep(400); v = await C.ev(() => [...document.querySelectorAll('[data-sys-job]')].map(x => x.getAttribute('data-sys-job')).join()); ok('14 the filter shows only those', v === 'J1,J2' || v === 'J2,J1', v); await clickIn(C, '[data-f="noplans"]');
await clickIn(C, '[data-br-t="inv"][data-job="J4"]'); await sleep(900); const il = await C.ev(() => (document.getElementById('gcss-modal') || {}).textContent || ''); await clickIn(C, '#gcss-modal [data-ss="x"]'); await clickIn(C, '[data-br-t="pub"][data-job="J3"]'); await sleep(600);
ok('15 the matching subs open their list, nothing is sent by that; "make it public" is a person\'s tap', /Send 1 invite/.test(il) && INB.some(b => b.op === 'ready.inv' && b.jobId === 'J4') && !INB.some(b => b.op === 'ready.invsend') && HUB.some(b => b.op === 'visibility' && b.mode === 'public' && b.jobId === 'J3'));
await C.ev(() => { window._gcOk = () => true; window._gcSys.bp.vis('J2', 'public'); }); v = await C.wait(() => (document.querySelector('[data-br-offer]') || {}).textContent, null, 5000); ok('16 private → public without plans: refused, with Add the plans / Keep it private', /No plans yet/.test(v || ''), v); await clickIn(C, '[data-o="x"]');
/* the sheet */
await C.ev(() => { window._setView('leads'); window._gcBidPost.open({ leadId: 'L5' }); }); await C.wait(() => document.querySelector('#gcbp-modal [data-iv-count]')); await clickIn(C, '#gcbp-modal [data-bp="trade"][data-t="Shingle roofing"]'); await sleep(500);
v = await C.ev(() => ({ n: document.querySelector('#gcbp-modal [data-iv-count]').getAttribute('data-iv-count'), on: document.querySelectorAll('#gcbp-modal [data-bp="trade"].on').length, sub: /Demo Star Roofing/.test(document.getElementById('gcbp-modal').textContent) })); ok('17 the sheet: a starred sub is there but not ticked while there are no plans', v.n === '0' && v.on === 1 && v.sub, v);
await C.ev(() => { const r = document.querySelector('#gcbp-modal input[name="gcbp-vis"][value="public"]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); const s = document.getElementById('gcbp-scope'); s.value = 'New roof'; }); await clickIn(C, '#gcbp-modal [data-bp="post"]');
v = await C.wait(() => (document.querySelector('[data-br-np-sheet]') || {}).textContent, null, 6000); ok('18 public without plans: says why, where the plans are, Add the plans / Post private', /No plans yet/.test(v || '') && /Demo plan room/.test(v || '') && /Post private/.test(v || ''), { v, e: await C.ev(() => (document.querySelector('[data-bp-err]') || {}).textContent) });
await clickIn(C, '[data-br-np-sheet] [data-o="priv"]'); await C.wait(() => !document.getElementById('gcbp-modal'), null, 6000); v = HUB.filter(b => b.op === 'postjob').pop(); ok('19 Post private posts it private', v && v.visibility === 'private' && v.leadId === 'L5', v);
ok('19b the admin\'s page: no pop-ups, no page errors', C.dialogs.length === d0 && !C.errs.length, { d: C.dialogs.slice(d0), e: C.errs }); await C.close();
}
/* priority 10 by an admin, and Undo */
if (on('lead')) {
C = await person(ADM, BIG); d0 = C.dialogs.length;
await C.ev(() => window._gcLeadsHub.open('L4')); await C.wait(() => document.querySelector('#gcl-drawer [data-gcl-prio="10"]')); await clickIn(C, '#gcl-drawer [data-gcl-prio="10"]');
v = await C.wait(() => (document.getElementById('gcbr-lead') || {}).textContent, null, 12000); ok('20 an admin sets 10 → "Goes on the bid portal in a few minutes · Undo"', /Goes on the bid portal in a few minutes/.test(v || '') && /Undo/.test(v || ''), v);
await clickIn(C, '#gcbr-lead [data-br-l="undo"]'); await sleep(2500); v = await C.ev(() => { const l = window._gcLeadsHubKit.all().find(x => x.id === 'L4'); return { p: l && l.priority, b: (document.getElementById('gcbr-lead') || {}).textContent || '' }; });
ok('21 Undo stops it and the priority is 7 again', INB.some(b => b.op === 'ready.undo10' && b.leadId === 'L4') && +v.p === 7 && !/few minutes/.test(v.b), v);
ok('22 the admin\'s page: no pop-ups, no page errors', C.dialogs.length === d0 && !C.errs.length, { d: C.dialogs.slice(d0), e: C.errs }); await C.close();
}
/* ── the bid's estimator ── */
if (!D.some(x => x.id === 'p10:L1' && x.state === 'open')) D.push(base('L1', 'Demo Cedar Clinic', 9, 6));
if (on('est')) {
C = await person(EST, BIG);
await C.ev(() => window._gcBidReady.open('bids')); await sleep(900); await clickIn(C, '[data-br-card="p10:L2"] [data-br="tog"]'); await sleep(300);
v = await C.ev(() => ({ x: document.getElementById('gcbr-modal').textContent, post: !!document.querySelector('#gcbr-modal [data-br="post"]'), no: !!document.querySelector('#gcbr-modal [data-br="no"]'), up: !!document.querySelector('#gcbr-modal [data-br="up"]'), all: !!document.querySelector('#gcbr-modal [data-br="all"]') }));
ok('23 the estimator: same card, can fill it in and add plans, no Post button, "Waiting for an admin"', !v.post && !v.no && !v.all && v.up && /Waiting for an admin/.test(v.x) && !/without plans \(/.test(v.x), v);
await C.ev(() => { const c = document.querySelector('[data-br-card="p10:L2"]'); c.querySelector('[data-br-k="link"]').value = 'https://drive.example.test/plans'; c.querySelector('[data-br-k="nowalk"]').checked = true; }); await clickIn(C, '[data-br-card="p10:L2"] [data-br="save"]'); await sleep(900);
v = INB.filter(b => b.op === 'ready.save' && b.who === 'est').pop(); ok('24 he adds a plans link and "No site visit": saved, the card is complete', v && v.links && v.links.length === 1 && v.walk && v.walk.none === true && await C.ev(() => document.querySelector('[data-br-card="p10:L2"]').classList.contains('ok')), v);
await C.ev(() => { window._gcBidReady.close(); window._setView('leads'); window._gcBidPost.open({ leadId: 'L1' }); }); await C.wait(() => document.querySelector('#gcbp-modal [data-br-sheet]'), null, 9000); await sleep(400); await clickIn(C, '#gcbp-modal [data-bp="trade"][data-t="Shingle roofing"]');
v = await C.ev(() => document.querySelector('#gcbp-modal [data-bp="post"]').textContent); await clickIn(C, '#gcbp-modal [data-bp="post"]'); const shut = await C.wait(() => !document.getElementById('gcbp-modal'), null, 6000);
ok('25 his Put on bid portal sheet sends it to an admin, and closes', v === 'Send to an admin to approve' && shut && HUB.some(b => b.op === 'postjob' && b.who === 'est' && b.leadId === 'L1'), { v, shut });
ok('26 the estimator\'s page: no page errors', !C.errs.length, C.errs); await C.close();
}
/* ── an Assistant PM who is the assigned estimator of a bid ── */
if (on('apm')) {
const keep = D.splice(0); D.push(base('L6', 'Demo Fir Annex', 9, 11)); C = await person(APM, BIG);
await C.ev(() => window._gcBidReady.open('bids')); await sleep(900); await clickIn(C, '[data-br-card="p10:L6"] [data-br="tog"]'); await sleep(300);
v = await C.ev(() => { const m = document.getElementById('gcbr-modal'); return { x: m ? m.textContent : '', card: !!document.querySelector('[data-br-card="p10:L6"]'), post: !!document.querySelector('#gcbr-modal [data-br="post"]'), up: !!document.querySelector('#gcbr-modal [data-br="up"]') }; });
ok('26b an Assistant PM assigned as estimator gets his card too: fills it in, adds plans, no Post button', v.card && v.up && !v.post && /Waiting for an admin/.test(v.x), v);
ok('26c his page: no page errors', !C.errs.length, C.errs); await C.close(); D.splice(0, D.length, ...keep);
}

/* ── the admin on a phone ── */
if (on('phone')) {
C = await person(ADM, { width: 390, height: 844 }); await C.ev(() => window._gcBidReady.open('bids')); await sleep(900); await clickIn(C, '[data-br-card="p10:L1"] [data-br="tog"]'); await sleep(400);
v = await C.ev(() => { const m = document.getElementById('gcbr-modal'); return { sw: m.scrollWidth, cw: m.clientWidth, h: Math.min(...[...m.querySelectorAll('.bar button')].map(b => b.getBoundingClientRect().height)) }; });
ok('27 on a phone: fits the width, buttons big enough to tap', v.sw <= v.cw + 1 && v.h >= 40, v); await C.ev(() => { document.getElementById('gcbr-modal').scrollTop = 0; }); await shot(C, 'phone.png');
await sleep(3000); await C.ev(() => { const b = document.querySelector('#gcbr-modal .gcbr [data-br="tog"]'); b.click(); }); await sleep(1500); v = await C.ev(() => { const m = document.getElementById('gcbr-modal'), c = m.querySelectorAll('[data-br-list]'); return { sw: m.scrollWidth, cw: m.clientWidth, lists: c.length, inBar: !!m.querySelector('.gc-pu-bar [data-br-list]') }; }); ok('27b drawn again (after the phone app put its bar on top): one list, still fits', v.sw <= v.cw + 1 && v.lists === 1 && !v.inBar, v); await shot(C, 'phone2.png');
ok('28 the phone: no page errors', !C.errs.length, C.errs); await C.close();
}
const pass = R.filter(Boolean).length; console.log(`\nBPREADY ${PART} ${pass}/${R.length} passed`); process.exit(pass === R.length ? 0 : 1);
