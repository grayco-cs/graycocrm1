// test_NUDGEPM.mjs [build-dir] [shot-dir] — patch NUDGEPM (owner 12/14: "need to be able to nudge the PM a notification").
//   A. node (_lib/leadnudge.js with mocked sends): one push + one inbox card to the lead's PM with "<Sender> is asking about <lead> — not
//      contacted yet (<age>). Tap to open."; one nudge per lead every 4 hours (429 + "Nudged 2h ago"); unassigned → refused (Assign PM);
//      contacted → refused; staff quiet hours → the push is HELD and the answer says "at 7 AM" (weekend → Monday 7 AM); a text only
//      when the staff text system is set up AND the PM opted in; "Nudge all" → one push per PM listing their leads; the inbox card
//      carries Call / Mark contacted and leaves once the lead is contacted; the 5-minute approval ping skips it (no second push).
//   B. the CRM page (offline harness, made-up data): the 🚨 Leads at risk rows show "🔔 Nudge Sam" / "👤 Assign PM", the header "Nudge all";
//      the in-page sheet (one-line note) sends; the row then says "Nudged just now"; the nudge is saved on the lead (who, when); Nudge all;
//      the lead page shows the button + the log; quiet hours say "Sam will get it at 7 AM"; the inbox card's ✓ Mark contacted marks the
//      lead; no pop-up dialogs. Screenshots desktop 1440 + phone 390 (scale 2).
// Usage: NODE_PATH=/opt/node-tools/node_modules node tools/tests/test_NUDGEPM.mjs [build] [shots]
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const SHOTS = process.argv[3] || '';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const FN = path.join(ROOT, 'netlify/functions');
process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-test'; process.env.CRM_URL = 'https://crm.test';
delete process.env.TWILIO_FROM; delete process.env.TWILIO_FROM_ALERTS;
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

/* ── A. node ── */
console.log('A. node');
const NG = require(path.join(FN, '_lib/leadnudge.js'));
const SQ = require(path.join(FN, '_lib/staffquiet.js'));
const IB = require(path.join(FN, '_lib/apprinbox.js'));
const AP = require(path.join(FN, '_lib/apprping.js'));
const NOW = Date.parse('2026-12-14T17:00:00Z');   /* Mon 11:00 AM Central */
const iso = (h, base) => new Date((base || NOW) - h * 3600e3).toISOString();
const PM = 'pm@grayco-cs.com', PM2 = 'sbiffle@grayco-cs.com', ADMIN = 'wjohnson@grayco-cs.com';
const USERS = [{ id: 'u1', name: 'Alex Morgan', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Sam Rivera', email: PM, role: 'Project Manager', active: true }, { id: 'u3', name: 'Dana Lee', email: PM2, role: 'Project Manager', active: true }];
function leadsAt(base){ return [
  { id: 'NG_A', name: 'Kitchen remodel', contactName: 'Sample Home A', phone: '(901) 555-0101', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, leadKind: 'Residential', stage: 'New Lead', createdAt: iso(80, base), pm: 'Sam Rivera', pmEmail: PM, assignedAt: iso(72, base), companyId: 'construction' },
  { id: 'NG_B', name: 'Roof leak', contactName: 'Sample Home B', phone: '(901) 555-0102', source: 'Phone call', leadKind: 'Residential', stage: 'New Lead', createdAt: iso(34, base), pm: 'Sam Rivera', pmEmail: PM, assignedAt: iso(30, base), companyId: 'construction' },
  { id: 'NG_C', name: 'Bathroom', contactName: 'Sample Home C', phone: '(901) 555-0103', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, leadKind: 'Residential', stage: 'New Lead', createdAt: iso(55, base), pm: 'Dana Lee', assignedAt: iso(50, base), companyId: 'construction' },
  { id: 'NG_D', name: 'Siding', contactName: 'Sample Home D', phone: '(901) 555-0104', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, leadKind: 'Residential', stage: 'New Lead', createdAt: iso(6, base), companyId: 'construction' },
  { id: 'NG_E', name: 'Deck', contactName: 'Sample Home E', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, stage: 'New Lead', createdAt: iso(50, base), pm: 'Sam Rivera', pmEmail: PM, assignedAt: iso(49, base), contactedAt: iso(40, base), companyId: 'construction' }]; }
/* the mocked world */
const W0 = { now: NOW, leads: leadsAt(NOW), log: [], pushes: [], cards: [], texts: [], textOk: false, settings: Object.assign({}, SQ.DEF), owners: {} };
function quietFor(t, e){ return SQ.quietFor(t, W0.settings, e, W0.owners); }
Object.assign(NG.D, {
  now: () => W0.now,
  leads: async () => JSON.parse(JSON.stringify(W0.leads)),
  log: async () => W0.log.slice(),
  logAdd: async recs => { W0.log.push(...recs); return true; },
  people: async () => USERS.map(u => ({ email: u.email, name: u.name, admin: /admin/i.test(u.role) })),
  push: async (emails, payload) => { const out = { sent: 0, to: [], none: [], held: [] }; emails.forEach(e => { if (quietFor(W0.now, e)) out.held.push(e); else { out.to.push(e); out.sent++; } W0.pushes.push({ to: e, payload, held: out.held.indexOf(e) >= 0 }); }); return out; },
  addCard: async c => { const k = /^card:/.test(c.key) ? c.key : 'card:' + c.key; W0.cards.push(Object.assign({}, c, { key: k, status: 'waiting', createdAt: new Date(W0.now).toISOString() })); return { ok: true, key: k }; },
  resolveCard: async (k, st) => { const c = W0.cards.find(x => x.key === k); if (c) c.status = st; return { ok: true }; },
  cards: async () => W0.cards.slice(),
  textOk: async () => W0.textOk,
  text: async (email, text) => { W0.texts.push({ email, text }); return { sent: 1, to: [email], skipped: {} }; },
  quietSet: async () => ({ set: W0.settings, owners: W0.owners })
});
const WHO = { ok: true, email: ADMIN, name: 'Alex Morgan', admin: true };

let r = await NG.send({ leadId: 'NG_A', note: 'Customer called the office\nagain' }, WHO);
ok(r.ok && r.rec.toEmail === PM && r.rec.to === 'Sam Rivera', 'the nudge goes to the lead\'s PM (by the lead, not a name in code)', r);
const p0 = W0.pushes[0] || {};
ok(p0.to === PM && /Alex is asking about Sample Home A/.test(p0.payload.title) && p0.payload.body.indexOf('Alex Morgan is asking about Sample Home A — not contacted yet (3 days). Tap to open.') === 0 && /Customer called the office again/.test(p0.payload.body), 'one push: "<Sender> is asking about <lead> — not contacted yet (<age>). Tap to open." + the one-line note', p0);
ok(/^https:\/\/crm\.test\/#leads&lead=NG_A$/.test(p0.payload.url) && !/🚨|call[- ]?out|emergenc/i.test(p0.payload.title + p0.payload.body) && !SQ.emergency(p0.payload), 'the push opens the lead, and is never mistaken for an emergency (quiet hours apply)', p0.payload);
const c0 = W0.cards[0] || {};
ok(c0.kind === 'lead_nudge' && c0.pmEmail === PM && c0.roles.join() === 'pm' && c0.link === '#leads&lead=NG_A' && c0.meta.phone === '9015550101' && c0.meta.leadId === 'NG_A' && c0.risk === 'medium', 'one inbox card for that PM only, with the lead link and the number for 📞 Call', c0);
ok(r.say === 'Sam got a phone notification' && W0.texts.length === 0 && r.rec.text === '', 'the answer says what happened; no text (the staff text system is not set up here)', r.say);
ok(W0.log.length === 1 && W0.log[0].by === 'Alex Morgan' && W0.log[0].byEmail === ADMIN && W0.log[0].note === 'Customer called the office again' && W0.log[0].at === new Date(NOW).toISOString(), 'logged: who nudged, when, the note', W0.log[0]);

W0.now = NOW + 2 * 3600e3;
r = await NG.send({ leadId: 'NG_A' }, WHO);
ok(!r.ok && r.code === 429 && /Followed up 2h ago by Alex/.test(r.error) && W0.pushes.length === 1, 'at most one nudge per lead every 4 hours ("Nudged 2h ago")', r);
const stt = await NG.status({ leadIds: ['NG_A', 'NG_B'] });
ok(stt.last.NG_A && stt.last.NG_A.recent && !stt.last.NG_B, 'status: the last nudge per lead', stt);
r = await NG.send({ leadId: 'NG_D' }, WHO);
ok(!r.ok && r.unassigned, 'an unassigned lead cannot be nudged (the page shows Assign PM)', r);
r = await NG.send({ leadId: 'NG_E' }, WHO);
ok(!r.ok && r.contacted, 'a contacted lead needs no nudge', r);
r = await NG.send({ leadId: 'NG_B' }, { ok: true, email: PM, name: 'Sam Rivera' });
ok(!r.ok && /yours/.test(r.error), 'a PM does not nudge himself', r);

/* quiet hours: Mon 6:30 PM (an employee's window) → held, "7 AM"; Friday 8 PM → "Monday 7 AM"; an Owner-tier PM at 6:30 PM → goes */
W0.now = Date.parse('2026-12-15T00:30:00Z');
r = await NG.send({ leadId: 'NG_B' }, WHO);
ok(r.ok && r.rec.push === 'held' && r.rec.heldUntil === '7 AM' && r.say === 'Quiet hours — Sam will get it at 7 AM' && W0.pushes.slice(-1)[0].held, 'employee quiet hours (6 PM – 7 AM): the push waits — "Sam will get it at 7 AM"', r);
ok(NG.whenOpen(Date.parse('2026-12-19T02:00:00Z'), t => SQ.quietFor(t, SQ.DEF, PM, {})) === 'Monday 7 AM', 'Friday 8 PM → "Monday 7 AM" (weekends are quiet)');
W0.owners = { [PM2]: true };
r = await NG.send({ leadId: 'NG_C' }, WHO);
ok(r.ok && r.rec.push === 'sent' && r.rec.toEmail === PM2, 'an Owner-tier PM (quiet from 9 PM) gets it at 6:30 PM; the PM found by name on the staff list', r && r.rec);
W0.owners = {};

/* texts: only with the system set up AND the PM opted in */
W0.now = Date.parse('2026-12-15T16:00:00Z'); W0.textOk = true;
r = await NG.send({ leadId: 'NG_A', note: 'please call today' }, WHO);
ok(r.ok && W0.texts.length === 1 && W0.texts[0].email === PM && /^GrayCo: Alex Morgan is asking about Sample Home A — not contacted yet/.test(W0.texts[0].text) && /please call today/.test(W0.texts[0].text) && r.rec.text === 'sent', 'a text only when the staff texts are set up and the PM opted in', W0.texts);
const oldCard = W0.cards.find(c => c.meta.leadId === 'NG_A' && c.key !== W0.cards.slice(-1)[0].key);
ok(oldCard && oldCard.status === 'done', 'a newer nudge replaces the older inbox card for that lead', oldCard && oldCard.status);
W0.textOk = false;
const OE = process.env.TWILIO_FROM; process.env.TWILIO_FROM = '';
delete require.cache[require.resolve(path.join(FN, '_lib/leadnudge.js'))];
const NG2 = require(path.join(FN, '_lib/leadnudge.js'));
ok(await NG2.D.textOk(PM) === false, 'no Twilio number set up → never a text');
if (OE !== undefined) process.env.TWILIO_FROM = OE;

/* Nudge all: one push per PM listing their leads; nudged in the last 4 hours → left out */
W0.now = Date.parse('2026-12-15T21:00:00Z');   /* Tue 3 PM Central */
W0.pushes.length = 0; const nCards = W0.cards.length;
r = await NG.sendAll({ items: ['NG_A', 'NG_B', 'NG_C', 'NG_D', 'NG_E'].map(id => ({ leadId: id })), note: 'weekly check' }, WHO);
const sam = r.people.find(p => p.toEmail === PM);
ok(r.ok && W0.pushes.length === r.people.length && r.people.length === 2 && sam && sam.n === 2, 'Nudge all: one push per PM (2 PMs)', r.people);
const sp = W0.pushes.find(p => p.to === PM);
ok(sp && /Alex is asking about 2 of your leads/.test(sp.payload.title) && /Sample Home A \(\d+ days\), Sample Home B \(\d+ (days|h)\)/.test(sp.payload.body) && /weekly check/.test(sp.payload.body), 'the PM\'s push lists their leads', sp && sp.payload);
ok(W0.cards.length - nCards === 3 && r.skipped.some(x => x.leadId === 'NG_D' && x.why === 'no PM') && r.skipped.some(x => x.leadId === 'NG_E' && x.why === 'already contacted'), 'one inbox card per lead; the unassigned and the contacted leads are left out', r.skipped);
r = await NG.sendAll({ items: [{ leadId: 'NG_A' }] }, WHO);
ok(r.ok && !r.people.length && /followed up/.test(r.skipped[0].why), 'Nudge all again right away: left out (4 hours)', r.skipped);

/* the inbox card on the server: Call / Mark contacted data; gone once contacted; the 5-minute ping skips it */
const it = { key: W0.cards[0].key, title: W0.cards[0].title, sub: W0.cards[0].sub, raw: { kind: 'lead_nudge', createdAt: W0.cards[0].createdAt, risk: 'medium', meta: W0.cards[0].meta } };
const cc = IB.toCard(it, NOW, 'pm');
ok(cc.nudge && cc.nudge.leadId === 'NG_A' && cc.nudge.phone === '9015550101' && cc.risk === 'medium' && !cc.batchable, 'the inbox card carries the lead and the number; never in "Approve all low-risk"', cc);
ok(!IB.toCard(it, NOW, 'crew').nudge, 'crew never get the customer\'s number on a card');
const oldKv = IB.D.kvRead, oldMoney = IB.D.money;
IB.D.kvRead = async () => ({ [IB.CARDS]: [Object.assign({}, W0.cards[0], { status: 'waiting' }), Object.assign({}, W0.cards.find(c => c.meta.leadId === 'NG_C'), { status: 'waiting' })], leads: [Object.assign({}, leadsAt(NOW)[0], { contactedAt: iso(1) }), leadsAt(NOW)[2]] });
IB.D.money = async () => [];
const ex = await IB.extraItems({ users: USERS }, NOW);
ok(ex.filter(x => x.it.raw.kind === 'lead_nudge').length === 1 && ex.some(x => x.it.raw.meta && x.it.raw.meta.leadId === 'NG_C'), 'a nudge card leaves the inbox once its lead is contacted', ex.map(x => x.it.key));
IB.D.kvRead = oldKv; IB.D.money = oldMoney;
ok(AP.noteList([{ key: 'card:nudge:NG_A:x', raw: { kind: 'lead_nudge' } }, { key: 'card:po:1', raw: { kind: 'supplier_po' } }]).length === 1, 'the 5-minute approval ping skips nudge cards (the nudge already pushed — no second notification)');

/* the endpoint is staff only */
const EP = require(path.join(FN, 'lead-nudge.js'));
const P = require(path.join(FN, 'portal.js'))._core, oldAuth = P.gcStaffAuth;
P.gcStaffAuth = async () => ({ ok: false, statusCode: 403, error: 'This account is not on the GrayCo staff list.' });
const h403 = await EP.handler({ httpMethod: 'POST', headers: {}, body: '{"op":"send","leadId":"NG_A"}' });
ok(h403.statusCode === 403 && W0.log.every(x => x.leadId !== 'x'), 'the endpoint refuses anyone not signed in as staff', h403.statusCode);
P.gcStaffAuth = oldAuth;

/* page code: no alert / confirm / prompt, no timer that polls */
const pageJs = fs.readFileSync(path.join(ROOT, 'leadnudge.js'), 'utf8');
ok(!/\b(alert|confirm|prompt)\s*\(/.test(pageJs.replace(/\/\*[\s\S]*?\*\//g, '')) && !/setInterval/.test(pageJs), 'the page file has no pop-ups and no interval timers');
const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
ok(idx.includes('src="leadnudge.js"') && idx.includes('NUDGEPM_ROW') && idx.includes('NUDGEPM_ALL'), 'index.html loads leadnudge.js and the at-risk card asks for the buttons');

/* ── B. the CRM page ── */
console.log('B. the CRM page');
let H = null; try { H = await import(pathToFileURL(HARNESS).href); } catch (e) { console.log('  (harness not available: ' + String(e.message).slice(0, 120) + ')'); }
if (H) {
  const sleep = H.sleep, OPEN = [];
  const SNOW = { t: NOW };
  const LOG = [], PUSH = [], CARDS = [], ACTS = [];
  const NGB = require(path.join(FN, '_lib/leadnudge.js'));   /* the module lead-nudge.js uses now (part A reloaded it once) */
  Object.assign(NGB.D, {
    now: () => SNOW.t, leads: async () => H.cget('leads') || [], people: async () => USERS.map(u => ({ email: u.email, name: u.name })), text: async () => ({ sent: 0 }), log: async () => LOG.slice(), logAdd: async recs => { LOG.push(...recs); return true; },
    push: async (emails, payload) => { const out = { sent: 0, to: [], held: [] }; emails.forEach(e => { if (SQ.quietFor(SNOW.t, SQ.DEF, e, {})) out.held.push(e); else out.to.push(e); PUSH.push({ to: e, payload }); }); return out; },
    addCard: async c => { const k = 'card:' + c.key; CARDS.push(Object.assign({}, c, { key: k, status: 'waiting', createdAt: new Date(SNOW.t).toISOString() })); return { ok: true, key: k }; },
    cards: async () => CARDS.slice(), resolveCard: async (k, st) => { const c = CARDS.find(x => x.key === k); if (c) c.status = st; return { ok: true }; },
    textOk: async () => false, quietSet: async () => ({ set: SQ.DEF, owners: {} })
  });
  H.onFn('automation-pause', () => ({ paused: false, flag: { on: false } }));
  H.onFn('lead-nudge', async q => { const a = await EP._act(q.body || {}, WHO); return { status: a.status, body: a.out }; });
  H.onFn('appr-inbox', async q => {
    const b = q.body || {};
    if (b.op === 'act') { ACTS.push(b); return { ok: true, key: b.key, status: 'approved' }; }
    if (b.op === 'list') { const cards = CARDS.filter(c => c.status === 'waiting').map(c => IB.toCard({ key: c.key, title: c.title, sub: c.sub, raw: { kind: c.kind, createdAt: c.createdAt, risk: c.risk, meta: c.meta } }, SNOW.t, 'admin'));
      return { ok: true, role: 'admin', roleLabel: 'Owner / Admin', cards, all: null, counts: { total: cards.length, high: 0, medium: cards.length, low: 0, batch: 0 } }; }
    return { ok: true };
  });
  function seed(){
    H.resetCloud(); H.cset('users', USERS); H.cset('leads', leadsAt(NOW));
    for (const k of ['customers', 'schedule', 'estimates', 'expenses', 'vendors', 'subs', 'punch', 'projectDocs', 'projects', 'invs', 'gc_office_tasks']) H.cset(k, []);
    H.cset('gc_epahud_seed_v1', { at: '2026-12-01T00:00:00.000Z' });
  }
  const INIT = `window.__GC_LW_NOW__ = ${NOW}; window.__GC_PAPERS_TODAY__ = '2026-12-14';`;
  const sev = async (A, f, x) => { for (let i = 0; i < 30; i++) { try { return await A.ev(f, x); } catch (e) { if (!/context was destroyed|navigation|Target closed/i.test(String(e))) throw e; await sleep(1000); } } return A.ev(f, x); };
  async function shot(A, name, sel){
    if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true });
    const pg = A.page(), cdp = await A.ctx.newCDPSession(pg);
    for (const [tag, w, h, mob] of [['desktop', 1440, 900, false], ['phone', 390, 844, true]]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: mob }); await sleep(700);
      if (sel) await sev(A, s => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'start' }); }, sel);
      await pg.screenshot({ path: path.join(SHOTS, name + '_' + tag + '.png') });
    }
    await cdp.send('Emulation.clearDeviceMetricsOverride'); await sleep(300);
  }
  try {
    seed();
    const A = await H.computer('ADMIN', { build: ROOT, init: [INIT] }); OPEN.push(A);
    await H.signIn(A, ADMIN, 30000);
    await H.waitFor(A, () => window._gcLeadWatch && window._gcNudgePM && (window._crm.leads || []).length >= 5, null, 60000);
    await sev(A, () => { try { localStorage.setItem('gc_co_leads_all', '1'); } catch (e) {} window._setView('leads'); });
    await H.waitFor(A, () => !!document.querySelector('#gc-lb-strip [data-k=risk]'), null, 20000); await sev(A, () => document.querySelector('#gc-lb-strip [data-k=risk]').click());   /* LEADBTN */
    await H.waitFor(A, () => !!document.querySelector('#gc-lw-card [data-ng-open]'), null, 20000);
    const card = await sev(A, () => { const c = document.getElementById('gc-lw-card'); const b = id => { const x = c.querySelector('[data-lw-row="' + id + '"]'); return x ? (x.querySelector('[data-ng-open],[data-ng-done]') || x.querySelector('[data-lb=send]') || {}).textContent || '' : null; }; return { A: b('NG_A'), B: b('NG_B'), C: b('NG_C'), D: b('NG_D'), E: b('NG_E'), all: (c.querySelector('[data-ng-all]') || {}).textContent || '' }; });
    ok(card.A === '📌 Follow up – Sam' && card.C === '📌 Follow up – Dana' && /^Send to PM/.test(card.D) && card.E === null, 'rows (NUDGETEXT wording): "📌 Follow up – Sam" / "📌 Follow up – Dana"; the unassigned lead: "Send to PM" (LEADBTN); the contacted lead is not on the card', card);
    ok(card.all === '📌 Follow up all (3)', 'the header: "📌 Follow up all (3)"', card.all);
    await shot(A, '1_leads_at_risk', '#gc-lw-card');
    await sev(A, () => document.querySelector('#gc-lw-card [data-ng-open="NG_A"]').click());
    await H.waitFor(A, () => !!document.getElementById('gc-ng-note'), null, 5000);
    const sh = await sev(A, () => document.querySelector('#gc-ng .ng-msg').textContent);
    ok(sh === 'Alex Morgan is asking about Sample Home A — not contacted yet (3 days). Tap to open.', 'the sheet shows what Sam will read', sh);
    await A.page().fill('#gc-ng-note', 'Customer called the office again');
    await shot(A, '2_nudge_sheet');
    await sev(A, () => document.querySelector('#gc-ng [data-ng-send]').click());
    const toast = await H.waitFor(A, () => { const t = document.getElementById('gc-ng-toast'); return t && !document.getElementById('gc-ng') ? t.textContent : ''; }, null, 10000);
    ok(/Follow-up sent\. Sam got a phone notification/.test(toast) && PUSH.length === 1 && PUSH[0].to === PM && /Customer called the office again/.test(PUSH[0].payload.body) && CARDS.length === 1, 'Send: Sam gets the push + the inbox card; the toast says so', { toast, PUSH });
    const done = await H.waitFor(A, () => { const x = document.querySelector('#gc-lw-card [data-lw-row="NG_A"] [data-ng-done]'); return x ? x.textContent : ''; }, null, 8000);
    ok(done === '📌 Followed up just now', 'the row now says "Nudged just now" (no second nudge for 4 hours)', done);
    const saved = await (async () => { for (let i = 0; i < 40; i++) { const l = (H.cget('leads') || []).find(x => x.id === 'NG_A'); if (l && l.lwNudge) return l; await sleep(300); } return null; })();
    ok(saved && saved.lwNudge.by === 'Alex Morgan' && saved.lwNudge.to === 'Sam Rivera' && saved.lwNudge.note === 'Customer called the office again' && saved.lwNudgeLog.length === 1 && !saved.contactedAt && !(saved.activity || []).length, 'logged on the lead (who, when, to whom, the note) — and the lead is still "not contacted"', saved && saved.lwNudge);
    const again = await sev(A, () => fetch('/.netlify/functions/lead-nudge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'send', leadId: 'NG_A' }) }).then(r => r.status));
    ok(again === 429 && PUSH.length === 1, 'the server refuses a second nudge within 4 hours', again);

    await sev(A, () => document.querySelector('#gc-lw-card [data-ng-all]').click());
    await H.waitFor(A, () => !!document.querySelector('#gc-ng .ng-pm'), null, 5000);
    const allTxt = await sev(A, () => [...document.querySelectorAll('#gc-ng .ng-pm')].map(x => x.innerText.replace(/\s+/g, ' ')));
    ok(allTxt.length === 2 && allTxt.some(t => /Sam Rivera — 1 lead/.test(t) && /Sample Home B/.test(t)) && allTxt.some(t => /Dana Lee — 1 lead/.test(t)), 'Nudge all: one line per PM with their leads (Sample Home A left out — nudged just now)', allTxt);
    await shot(A, '3_nudge_all_sheet');
    await sev(A, () => document.querySelector('#gc-ng [data-ng-send]').click());
    await H.waitFor(A, () => !document.getElementById('gc-ng'), null, 10000);
    ok(PUSH.length === 3 && CARDS.length === 3, 'one push per PM (2) + one card per lead', PUSH.map(p => p.to));
    const noAll = await H.waitFor(A, () => !document.querySelector('#gc-lw-card [data-ng-all]') && document.querySelectorAll('#gc-lw-card [data-ng-done]').length === 3, null, 8000);
    ok(!!noAll, 'after Nudge all every row says "Nudged …" and the header button is gone');

    /* quiet hours on the lead page: Monday 6:30 PM */
    SNOW.t = Date.parse('2026-12-15T00:30:00Z');
    await sev(A, t => { window.__GC_LW_NOW__ = t; window._gcLeadsHub.open('NG_A'); }, SNOW.t);
    await H.waitFor(A, () => !!document.querySelector('#gcl-drawer [data-ng-box] [data-ng-open="NG_A"]'), null, 10000);
    const box = await sev(A, () => document.querySelector('#gcl-drawer [data-ng-box]').innerText);
    ok(/🚨 Not contacted/.test(box) && /Follow up – Sam/.test(box) && /Alex followed up with Sam · 7h ago — “Customer called the office again”/.test(box), 'the lead page: the button under "Assigned to" and the nudge log', box);
    await sev(A, () => document.querySelector('#gcl-drawer [data-ng-open="NG_A"]').click());
    await H.waitFor(A, () => !!document.getElementById('gc-ng-note'), null, 5000);
    const q = await sev(A, () => (document.querySelector('#gc-ng .ng-q') || {}).textContent || '');
    ok(/Quiet hours/.test(q) && /will get it at 7 AM/.test(q), 'the sheet warns: quiet hours, the PM will get it at 7 AM', q);
    await shot(A, '4_lead_page_quiet_sheet');
    await sev(A, () => document.querySelector('#gc-ng [data-ng-send]').click());
    const qt = await H.waitFor(A, () => { const t = document.getElementById('gc-ng-toast'); return t && !document.getElementById('gc-ng') ? t.textContent : ''; }, null, 10000);
    ok(/Quiet hours — Sam will get it at 7 AM/.test(qt), 'after sending: "Quiet hours — Sam will get it at 7 AM"', qt);
    await H.waitFor(A, () => /Followed up just now/.test((document.querySelector('#gcl-drawer [data-ng-box]') || {}).innerText || ''), null, 8000);
    await shot(A, '5_lead_page_nudged', '#gcl-drawer [data-ng-box]');
    await sev(A, () => { try { window._gcLeadsHub.close(); } catch (e) {} });

    /* the inbox card: 📞 Call / ✓ Mark contacted */
    await sev(A, () => window._gcInbox.open());
    await H.waitFor(A, () => document.querySelectorAll('#gc-inbox [data-ib-nudgedone]').length >= 3, null, 10000);
    const ib = await sev(A, () => { const c = document.querySelector('#gc-inbox .ib-c'); return { text: c.innerText, call: (c.querySelector('a[href^="tel:"]') || {}).textContent || '', approve: !!c.querySelector('[data-ib-ok]') }; });
    ok(/is asking about/.test(ib.text) && /^📞 Call /.test(ib.call) && !ib.approve && /✓ Mark contacted/.test(ib.text), 'the inbox card: "… is asking about …" with 📞 Call and ✓ Mark contacted (no Approve wording)', ib);
    await shot(A, '6_inbox_card');
    const cKey = await sev(A, () => { const b = [...document.querySelectorAll('#gc-inbox [data-ib-nudgedone]')].find(x => /NG_C/.test(x.getAttribute('data-ib-nudgedone'))); b.click(); return b.getAttribute('data-ib-nudgedone'); });
    const cont = await (async () => { for (let i = 0; i < 40; i++) { const l = (H.cget('leads') || []).find(x => x.id === 'NG_C'); if (l && l.contactedAt) return l; await sleep(300); } return null; })();
    ok(cont && cont.contactedAt && ACTS.some(a => a.key === cKey && a.decision === 'approve'), '✓ Mark contacted marks the lead contacted and closes the card', { act: ACTS, c: cont && cont.contactedAt });
    ok(A.dialogs.length === 0, 'no pop-up dialogs', A.dialogs);
    const errs = A.errs.filter(e => /nudge|_gcNudgePM|leadnudge|ng-/i.test(e));
    ok(!errs.length, 'no page errors from the nudge code', errs);
  } catch (e) { fail++; console.log('  ✗ FAIL page run threw: ' + String(e && e.stack || e).slice(0, 600)); }
  finally { for (const A of OPEN) await A.close().catch(() => {}); }
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
