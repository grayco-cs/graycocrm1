// test_BIDINVITE.mjs <build-dir> — patch BIDINVITE2 (owner 12/4) in the browser: the CRM (offline harness) and the bid site (subportal/,
// built) on the REAL bid-hub.js / subportal.js (qaa_world's in-memory Supabase). Made-up companies, people and e-mails only; e-mail is
// captured where it would reach Resend — nothing leaves the machine.
//   the owner: "when i click private here i want to be able to invite who i want, also on public jobs when i create i want to invite who
//   i want too — my starred group and others"; a permit office and dumpster vendors were invited to an HVAC / plumbing job.
//   CRM 📢 Put on bid portal (from a public-bid lead): the Site address / scope are not doubled; ✉️ Invite subs inline for 🔒 private and
//   🌐 public; ⭐ adds the Preferred group (each ticked, untick any); 🔎 search adds any other sub; ⛔ / permit office / dumpster never
//   offered; trade suggestions not ticked unless ⭐; posting invites ONCE and only the ticked subs; a private job is seen only by them;
//   editing adds more with no duplicates; no blocking popups.
//   Bid site: ✕ on an invite asks inline and archives it (the link stops); 🧹 removes the invites that don't fit the job's trades;
//   👥 Pick several never lists the permit office / dumpster vendors.
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await sleep(250); } return false; };
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.indexOf('api.resend.com') > -1) { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
const F = W.fns(BUILD);
const now = new Date().toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const ADMIN = Object.keys(W.H.ACCOUNTS).find(e => W.H.ACCOUNTS[e].role === 'admin');   /* the harness's admin sign-in */
W.H.resetCloud(); W.H.cset('schedule', []);
W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: ADMIN, role: 'Admin', active: true }]);
W.H.cset('leads', [
  /* a public bid lead, as the bid watcher files it: the address is "City, ST" and the listing's text ends in " — City, ST" */
  { id: 'L_ENG', name: 'Demo Housing Authority — HVAC & plumbing upgrades', stage: 'Bidding', type: 'Commercial', address: 'England, AR', city: 'England', state: 'AR', bidDue: DAY(14) + 'T14:00', scope: 'Replace 12 split systems and re-pipe 6 units — England, AR', createdAt: now },
  { id: 'L_PUB', name: 'Demo Library Repaint', stage: 'Bidding', type: 'Commercial', address: '5 Demo Ave', city: 'Memphis', state: 'TN', bidDue: DAY(16) + 'T10:00', scope: 'Repaint the reading room', createdAt: now }]);
W.H.cset('vendors', [
  { id: 'v1', name: 'Cool Air HVAC', email: 'hvac@cool.test', trade: 'HVAC', isSub: true, subFlag: 'preferred' },
  { id: 'v2', name: 'Pipe Pros', email: 'plumb@pipe.test', trade: 'Plumbing', isSub: true },
  { id: 'v3', name: 'Wall Drywall', email: 'dw@wall.test', trade: 'Drywall', isSub: true, subFlag: 'preferred' },
  { id: 'v4', name: 'Town Building Codes', email: 'buildingcodes@townofdemo.tn.gov', trade: '', isSub: true },
  { id: 'v5', name: 'Demo Roll-Off LLC', email: 'office@demodumpsterco.test', type: 'Rental', isSub: true },
  { id: 'v6', name: 'Dumps 4 U', email: 'info@d4u.test', isSub: true },
  { id: 'v7', name: 'Bad Plumbing', email: 'bad@plumb.test', trade: 'Plumbing', isSub: true, subFlag: 'dnu' }]);
DB.gc_staff.push({ email: ADMIN, name: 'Demo Owner', role: 'admin', active: true }, { email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_owner', { id: 'st_owner', email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_owner', email: 'owner@grayco-cs.com' });
ACC['owner@grayco-cs.com'] = { pw: 'Admin-Pass-1', id: 'auth-owner' }; TOK['tk-owner'] = 'owner@grayco-cs.com';
const acct = (id, email, company, trades) => { putRow('users', id, { id, role: 'sub', approved: true, email, name: company + ' Person', company, trades, authUserId: 'auth-' + id }, { user_id: id, email }); TOK['tk-' + id] = email; ACC[email] = { pw: 'x', id: 'auth-' + id }; };
acct('u_hvac', 'hvac@cool.test', 'Cool Air HVAC', ['HVAC']); acct('u_plumb', 'plumb@pipe.test', 'Pipe Pros', ['Plumbing']); acct('u_dw', 'dw@wall.test', 'Wall Drywall', ['Drywall']); acct('u_paint', 'paint@brush.test', 'Brush Painters', ['Paint']);
const sp = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.8.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body) }; };
const sees = async (id, jobId) => { const r = await sp('tk-' + id, { action: 'load', keys: ['jobs'] }); return (r.b.data && r.b.data.jobs || []).some(j => j.id === jobId); };
const live = jobId => rowsOf('invites').filter(r => r.job_id === jobId).map(r => r.email).sort();
const jobOfLead = id => (rowsOf('jobs').find(r => r.data && r.data.crmLeadId === id) || {}).data || null;
const { chromium } = require('playwright');   /* found through NODE_PATH */
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const OPEN = [];
try {
  const C = await W.H.computer(ADMIN, { build: BUILD }); OPEN.push(C);
  await W.wireCrm(C, BUILD, F);
  ok('0 the admin signs in to the CRM', await W.H.signIn(C, ADMIN, 60000));
  await W.H.waitFor(C, () => !!(window._gcBidPost && window._gcBidInvite && window._gcInviteFit && window._crm && (window._crm.leads || []).some(l => l && l.id === 'L_ENG')), null, 90000);
  const iv = () => C.ev(() => { const m = document.querySelector('#gcbp-modal [data-iv-root]'); return m ? { txt: m.innerText } : null; });
  const ivState = () => C.ev(() => { const m = document.querySelector('#gcbp-modal [data-iv-root]'); if (!m) return null;
    return { on: Array.from(m.querySelectorAll('[data-iv-tick]')).filter(x => x.checked && !x.disabled).map(x => x.getAttribute('data-iv-tick')).sort(), groups: Array.from(m.querySelectorAll('[data-iv-group]')).map(g => g.getAttribute('data-iv-group')),
      sugg: Array.from(m.querySelectorAll('[data-iv-sugg] [data-e]')).map(x => x.getAttribute('data-e')).sort(), done: Array.from(m.querySelectorAll('[data-iv-tick]:disabled')).map(x => x.getAttribute('data-iv-tick')).sort(),
      count: +(m.querySelector('[data-iv-count]') || { getAttribute: () => -1 }).getAttribute('data-iv-count') }; });

  /* ═══ 1. a NEW private post from the public-bid lead ═══ */
  await C.ev(() => window._gcBidPost.open({ leadId: 'L_ENG' }));
  const ready = await W.H.waitFor(C, () => { const m = document.getElementById('gcbp-modal'); return m && m.querySelector('[data-iv="star"]') ? 1 : 0; }, null, 30000);
  ok('1 📢 Put on bid portal shows the inline ✉️ Invite subs section (🔒 private, the default)', !!ready && /Only the subs you invite see a 🔒 private job/.test((await iv() || {}).txt || ''), await iv());
  const pre = await C.ev(() => ({ addr: document.getElementById('gcbp-addr').value, scope: document.getElementById('gcbp-scope').value, priv: document.querySelector('#gcbp-modal input[name="gcbp-vis"][value="private"]').checked }));
  ok('2 the lead fills the Site address once ("England, AR", not "England, AR, England, AR") and the scope without " — England, AR"', pre.addr === 'England, AR' && pre.scope === 'Replace 12 split systems and re-pipe 6 units' && pre.priv, pre);
  await C.page().click('#gcbp-modal input[name="gcbp-vis"][value="public"]');
  const pubHint = await iv();
  ok('3 🌐 Public: the same section, saying everyone approved sees it and the ticked subs also get the invite', /Everyone approved on bids\.grayco-cs\.com can see a 🌐 public job/.test(pubHint.txt) && /⭐ Add my Preferred group/.test(pubHint.txt), pubHint.txt.slice(0, 200));
  await C.page().click('#gcbp-modal input[name="gcbp-vis"][value="private"]');
  await C.ev(() => ['HVAC', 'Plumbing — general (service & repair)'].forEach(t => document.querySelector('#gcbp-modal [data-bp="trade"][data-t="' + t + '"]').click()));
  let st = await ivState();
  ok('4 trades picked → 💡 suggestions in those trades (Pipe Pros, not ticked); the ⭐ HVAC sub comes ticked on a new post; no drywall, no permit office, no dumpster, no ⛔',
    st.sugg.join() === 'plumb@pipe.test' && st.on.join() === 'hvac@cool.test' && st.count === 1, st);
  await C.page().click('#gcbp-modal [data-iv="star"]');
  st = await ivState();
  ok('5 ⭐ Add my Preferred group → the ⭐ group, each ticked (Cool Air HVAC, Wall Drywall)', st.groups.includes('preferred') && st.on.join() === 'dw@wall.test,hvac@cool.test' && st.count === 2, st);
  await C.page().click('#gcbp-modal [data-iv-tick="dw@wall.test"]');
  st = await ivState();
  ok('6 untick one → it stays on the list, unticked; the count follows', st.on.join() === 'hvac@cool.test' && st.count === 1 && await C.ev(() => !!document.querySelector('#gcbp-modal [data-iv-chip="dw@wall.test"]')), st);
  await C.page().fill('#gcbp-modal [data-iv-q]', 'pipe');
  const hit = await W.H.waitFor(C, () => Array.from(document.querySelectorAll('#gcbp-modal [data-iv-hits] [data-e]')).map(x => x.getAttribute('data-e')).join(), null, 5000);
  ok('7 🔎 search "pipe" → Pipe Pros', hit === 'plumb@pipe.test', hit);
  await C.page().click('#gcbp-modal [data-iv-hits] [data-e="plumb@pipe.test"]');
  st = await ivState();
  ok('8 tap → Pipe Pros added, ticked ("Others"); count 2', st.groups.includes('others') && st.on.join() === 'hvac@cool.test,plumb@pipe.test' && st.count === 2, st);
  const hidden = {};
  for (const q of ['bad', 'codes', 'dump', 'roll', 'd4u']) { await C.page().fill('#gcbp-modal [data-iv-q]', q); hidden[q] = await C.ev(() => Array.from(document.querySelectorAll('#gcbp-modal [data-iv-hits] [data-e]')).map(x => x.getAttribute('data-e'))); }
  ok('9 ⛔ Do-not-use, the permit office and the dumpster vendors are never offered', Object.values(hidden).every(l => l.length === 0), hidden);
  await C.page().fill('#gcbp-modal [data-iv-q]', '');
  const m0 = MAIL.length;
  await C.page().click('#gcbp-modal [data-bp="post"]');
  const J1 = await until(() => { const j = jobOfLead('L_ENG'); return j && live(j.id).length === 2 ? j.id : null; }, 30000) && jobOfLead('L_ENG').id;
  await until(() => MAIL.length - m0 >= 2, 10000); await sleep(1200);
  const sent = MAIL.slice(m0).map(m => (m.to || []).join()).sort();
  ok('10 📢 Put on bid portal → the job (🔒 private) and ONE invite e-mail to each ticked sub only (Cool Air HVAC, Pipe Pros — not the unticked Wall Drywall)',
    !!J1 && jobOfLead('L_ENG').visibility === 'private' && sent.join() === 'hvac@cool.test,plumb@pipe.test' && live(J1).join() === 'hvac@cool.test,plumb@pipe.test', { J1, sent, live: J1 && live(J1) });
  const toast = await W.H.waitFor(C, () => Array.from(document.querySelectorAll('.gcsys-toast, [class*="toast"]')).map(x => x.textContent).join(' | '), null, 4000);
  ok('11 the toast says how many were invited ("✉️ 2 invited")', /✉️ 2 invited/.test(toast || ''), toast);
  ok('12 🔒 private: only the invited subs see it on the bid site', await sees('u_hvac', J1) && await sees('u_plumb', J1) && !(await sees('u_dw', J1)) && !(await sees('u_paint', J1)));

  /* ═══ 2. editing the posted job adds invites, never twice ═══ */
  await C.ev(() => window._gcBidPost.open({ leadId: 'L_ENG' }));
  await W.H.waitFor(C, () => { const m = document.getElementById('gcbp-modal'); return m && m.querySelector('[data-iv-group="invited"]') ? 1 : 0; }, null, 30000);
  st = await ivState();
  ok('13 the posted job: the invited subs shown ✓ (never sent twice), nothing new ticked — not even the ⭐ in these trades', st.done.join() === 'hvac@cool.test,plumb@pipe.test' && st.on.length === 0 && st.count === 0, st);
  await C.page().fill('#gcbp-modal [data-iv-q]', 'wall');
  await W.H.waitFor(C, () => !!document.querySelector('#gcbp-modal [data-iv-hits] [data-e="dw@wall.test"]'), null, 5000);
  await C.page().click('#gcbp-modal [data-iv-hits] [data-e="dw@wall.test"]');
  const m1 = MAIL.length;
  await C.page().click('#gcbp-modal [data-bp="post"]');
  await until(() => live(J1).length === 3, 20000); await sleep(1500);
  ok('14 💾 Save changes → only the new sub is invited (one e-mail); the job keeps its other invites, none doubled', MAIL.slice(m1).map(m => (m.to || []).join()).join() === 'dw@wall.test' && live(J1).join() === 'dw@wall.test,hvac@cool.test,plumb@pipe.test', { mails: MAIL.slice(m1).map(m => m.to), live: live(J1) });

  /* ═══ 3. a NEW public post ═══ */
  await C.ev(() => window._gcBidPost.open({ leadId: 'L_PUB' }));
  await W.H.waitFor(C, () => { const m = document.getElementById('gcbp-modal'); return m && m.querySelector('[data-iv="star"]') ? 1 : 0; }, null, 30000);
  await C.page().click('#gcbp-modal input[name="gcbp-vis"][value="public"]');
  await C.ev(() => document.querySelector('#gcbp-modal [data-bp="trade"][data-t="Paint"]').click());
  st = await ivState();
  ok('15 🌐 public create: the picker suggests the painting sub (not ticked — not ⭐)', st.sugg.join() === 'paint@brush.test' && st.on.length === 0, st);
  await C.page().click('#gcbp-modal [data-iv-sugg] [data-e="paint@brush.test"]');
  const m2 = MAIL.length;
  await C.page().click('#gcbp-modal [data-bp="post"]');
  const JP = await until(() => { const j = jobOfLead('L_PUB'); return j && live(j.id).length === 1; }, 30000) && jobOfLead('L_PUB').id;
  await sleep(1200);
  ok('16 public job posted; the picked sub invited (one e-mail); the job stays 🌐 public', !!JP && jobOfLead('L_PUB').visibility === 'public' && MAIL.slice(m2).map(m => (m.to || []).join()).join() === 'paint@brush.test', { JP, mails: MAIL.slice(m2).map(m => m.to) });
  ok('17 no blocking popups (alert / confirm / prompt) and no page errors in the CRM', !C.dialogs.length && !C.errs.length, { d: C.dialogs, e: C.errs.slice(0, 5) });

  /* ═══ 4. the bid site: ✕ inline + archive; 🧹 clean-up; 👥 Pick several ═══ */
  putRow('invites', 'i_old1', { id: 'i_old1', jobId: J1, email: 'buildingcodes@townofdemo.tn.gov', token: 'a'.repeat(32), createdAt: now, createdBy: ADMIN, via: 'crm' }, { job_id: J1, email: 'buildingcodes@townofdemo.tn.gov' });
  putRow('invites', 'i_old2', { id: 'i_old2', jobId: J1, email: 'info@d4u.test', token: 'b'.repeat(32), createdAt: now, createdBy: ADMIN, via: 'crm' }, { job_id: J1, email: 'info@d4u.test' });
  const ctx = await W.bidsCtx(browser, BUILD, F, 'desktop'); const A = await ctx.newPage(); const errs = [], dialogs = [];
  A.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); A.on('dialog', d => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
  await A.goto('https://bids.test/'); await W.bidsLogin(A, 'owner@grayco-cs.com', 'Admin-Pass-1');
  const t1 = jobOfLead('L_ENG').title;
  await A.waitForSelector('h3:has-text("' + t1.slice(0, 30) + '")', { timeout: 40000 }); await A.click('h3:has-text("' + t1.slice(0, 30) + '")');
  await A.waitForSelector('[data-invite-row="dw@wall.test"]', { timeout: 20000 });
  await A.click('[data-invite-rm="dw@wall.test"]');
  const ask = await A.waitForSelector('[data-invite-rm-ask="dw@wall.test"]', { timeout: 5000 }).then(x => x.innerText(), () => '');
  ok('18 bid site ✕ on an invite asks inline ("Remove? Yes / No") — no confirm() popup', /Remove\?/.test(ask) && !dialogs.length, { ask, dialogs });
  await A.click('[data-invite-rm-no="dw@wall.test"]');
  ok('19 No → nothing changes', !(await A.$('[data-invite-rm-ask="dw@wall.test"]')) && !!(await A.$('[data-invite-row="dw@wall.test"]')) && live(J1).includes('dw@wall.test'));
  await A.click('[data-invite-rm="dw@wall.test"]'); await A.click('[data-invite-rm-yes="dw@wall.test"]');
  const gone = await until(async () => !(await A.$('[data-invite-row="dw@wall.test"]')) && !live(J1).includes('dw@wall.test'), 10000);
  const dwRow = rowsOf('invites').find(x => x.data && x.data.jobId === J1 && x.data.email === 'dw@wall.test');
  ok('20 Yes → the invite is ARCHIVED on the server (record kept, archivedAt), off the list; the sub no longer sees the private job', gone && dwRow && !!dwRow.data.archivedAt && !(await sees('u_dw', J1)), dwRow && dwRow.data);
  await A.click('[data-inv-clean-ask]');
  const cl = await A.waitForSelector('[data-inv-clean-list]', { timeout: 10000 }).then(x => x.innerText(), () => '');
  ok('21 🧹 Remove invites that don\'t match this job\'s trades → the list first: the permit office and the dumpster vendor, with why', /Remove 2 invites\?/.test(cl) && /permit \/ government office/.test(cl) && /rental \/ service vendor/.test(cl) && !/Cool Air|Pipe Pros/.test(cl), cl.slice(0, 400));
  await A.click('[data-inv-clean-yes]');
  const cleaned = await until(async () => !!(await A.$('[data-inv-clean-done="2"]')), 10000);
  ok('22 Yes → both archived (records kept) and the job\'s log says so; the HVAC and plumbing subs stay', cleaned && live(J1).join() === 'hvac@cool.test,plumb@pipe.test' && ['i_old1', 'i_old2'].every(id => (DB.sp_rows.find(x => x.key === 'invites/' + id) || { data: {} }).data.archivedAt)
    && /🧹 Removed 2 invites/.test(((DB.sp_rows.find(x => x.key === 'jobs/' + J1) || { data: {} }).data.log || []).slice(-1).map(x => x.what).join()), live(J1));
  await A.click('[data-ig-open]'); await A.click('[data-ig-quick="all"]');
  await A.waitForSelector('[data-ig-row]', { timeout: 15000 }).catch(() => {});
  await sleep(1500);
  const rows = await A.$$eval('[data-ig-row]', l => l.map(x => x.getAttribute('data-ig-row')));
  ok('23 👥 Pick several → All subs: never the permit office, the dumpster vendors or ⛔ (subs only)', rows.length > 0 && !rows.some(e => /townofdemo|dumpster|d4u|bad@plumb/.test(e)) && rows.includes('paint@brush.test'), rows);
  ok('24 no blocking popups and no page errors on the bid site', !dialogs.length && !errs.length, { dialogs, errs });
} finally { for (const c of OPEN) await c.close().catch(() => {}); await browser.close(); }
const n = R.filter(Boolean).length; console.log('BIDINVITE ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
