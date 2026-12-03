// test_MAILQUOTE.mjs <build-dir> [shot-dir] — patch MAILQUOTE (owner 12/3: "also be able to read basic emails quote when they just type things
// in like this"; "the owner's own words on a forward or reply to bids@ should count when matching the bid to a job, and should go into the job").
// Offline: the REAL bid-inbox.js (Resend webhook → processEvent), subportal.js and bid-hub.js on qaa_world's in-memory Supabase; the BUILT bid
// site in Chromium (desktop + phone) as GrayCo staff; the CRM's 📨 Sub bids. Made-up people, companies, phones and amounts; mail captured.
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, STORE, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.install();
const MAIL = [], SMS = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.indexOf('api.resend.com') > -1) { if (init && init.body) MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; }
  if (u.indexOf('api.twilio.com') > -1) { SMS.push(String(init && init.body)); return { ok: true, status: 201, headers: { get: () => null }, json: async () => ({ sid: 'SM' }), text: async () => '{}' }; }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', BIDS_URL: 'https://bids.test' });
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS', 'TWILIO_ACCOUNT_SID'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.9.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com', WES = 'wes@grayco-cs.com';
W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('leads', []); W.H.cset('projects', []); W.H.cset('estimates', []); W.H.cset('vendors', []);
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
W.H.cset('subs', []);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Owner-Pass-1', id: 'auth-st_own' };
const OT = tokOf(OWN);
const SUB = { id: 'u_ann', email: 'ann@demodrywall.test', name: 'Ann Board', company: 'Demo Drywall LLC', trades: ['Drywall'] };
putRow('users', SUB.id, Object.assign({ role: 'sub', approved: true, authUserId: 'auth-' + SUB.id, emailVerifiedAt: ago(500) }, SUB), { user_id: SUB.id, email: SUB.email }); ACC[SUB.email] = { pw: 'Pass-ann', id: 'auth-u_ann' };
const COR = 'j_cordova_demo', RIV = 'j_river_demo';
putRow('jobs', COR, { id: COR, title: 'Cordova Club Apartments', address: '7 Club Way, Demo TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(-3), bidDueTime: '14:00', grayCoRole: 'sub',
  tradesSought: 'Cabinets, Countertops, Drywall', pmId: 'st_own', estimatorId: 'st_own', poNumber: 'C210', postedAt: ago(400), postedBy: OWN, createdAt: ago(400), plans: [] }, { job_id: COR });
putRow('jobs', RIV, { id: RIV, title: 'Riverside Warehouse Demo', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(10), tradesSought: 'Concrete', poNumber: 'R100', createdAt: ago(300) }, { job_id: RIV });
putRow('invites', 'inv_ann', { id: 'inv_ann', jobId: COR, email: SUB.email, usedAt: ago(300), usedBy: SUB.id }, { job_id: COR, email: SUB.email });
putRow('bids', 'b_ann', { id: 'b_ann', jobId: COR, userId: SUB.id, userName: SUB.name, userCompany: SUB.company, userEmail: SUB.email, amount: 47900, trade: 'Drywall', scope: 'Drywall', docs: [], submittedAt: ago(100) }, { job_id: COR, user_id: SUB.id });

const PW = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));
const errs = []; let dialogs = 0;
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
async function openJob(P, title){ await P.waitForSelector('h3:has-text("' + title + '")', { timeout: 30000 }); await P.click('h3:has-text("' + title + '")'); await P.waitForSelector('text=Plans & Documents', { timeout: 20000 }); }
const mailIn = async (from, subject, text, files, mid, headers) => { if (BI._test.resetKvTable) BI._test.resetKvTable();
  const r = await BI._test.processEvent({ type: 'email.received', data: { from, to: ['bids@grayco-cs.com'], subject, text, message_id: mid, headers: headers || [], created_at: new Date().toISOString(),
    attachments: (files || []).map(f => ({ filename: f.name, content_type: 'application/pdf', content: f.buf.toString('base64'), size: f.buf.length })) } }, { inline: true });
  return r && r.body; };
const em = () => ((DB.lkv.get('gc_sub_bids_email') || {}).value || []);
const byFrom = e => em().find(x => x.sub && x.sub.email === e) || null;
const C = await W.H.computer(OWN, { build: BUILD });
const m0 = MAIL.length, s0 = SMS.length;
const EX = 'Cordova Club Apartments — our pricing\n\nPer Building...\n\nUnit A 8 Units Per Building\nUnit B 4 Units Per Building\n\nCabinets and Installation: $41400\nWhite Shaker w/ Pressed Wood Box Construction\nSlab Drawer Front\n\nGranite Tops: $32,956\nBlack Pearl\n4" Splash\nUndermount Stainless Kitchen Sink 50/50\nRectangle Undermount Porcelain Bowl In Bathrooms\n\nTotal Per Building: $74,356\n\nJane Sample\nSample Kitchen & Bath\n(555)237-4759\n';
try {
  /* ── 1. the owner's example, typed into the e-mail (a generic mailbox) ── */
  const r1 = await mailIn('Office <office@samplekb.test>', 'Cordova Club Apts - cabinets and tops', EX, [], '<mq1@demo.test>');
  const e1 = byFrom('office@samplekb.test');
  ok('1 the typed quote lands on Cordova Club Apartments (its name in the subject / body)', !!e1 && e1.jobId === COR, { r1, j: e1 && e1.jobId });
  /* ── 2. Wesley forwards his own reply to Dan (HCS) with "this is for cordova club apartments"; the subject names no job ── */
  const r2 = await mailIn('Wesley Demo <' + WES + '>', 'Fwd: Re: pricing', 'this is for cordova club apartments\n\n---------- Forwarded message ---------\nFrom: Wesley Demo <' + WES + '>\nDate: Tue, Dec 1, 2026\nSubject: Re: pricing\nTo: Dan Demo <dan@demohcs.test>\n\ngood deal ill put this one down, its our best number\n\nWesley Demo\nGrayCo Construction Services\n\nOn Mon, Nov 30, 2026 at 3:10 PM Dan Demo <dan@demohcs.test> wrote:\n> Building 1 - 12 units\n> Building 2 - 8 units\n>\n> Dan Demo\n> Demo HCS Kitchen & Bath\n', [], '<mq2@demo.test>');
  const e2 = byFrom('dan@demohcs.test');
  ok('2 Wesley\'s note files Dan\'s bid on Cordova ("staff note" ranks first); Dan is the bidder, Wesley the forwarder; both of Wesley\'s lines kept as his notes', !!e2 && e2.jobId === COR && /staff note/.test(e2.match) && e2.fwdBy.email === WES && (e2.staffNotes || []).length === 2 && (e2.staffNotes || []).every(n => n.by.email === WES), { r2, e2: e2 && { j: e2.jobId, m: e2.match, n: e2.staffNotes } });
  const jl = (rowData('jobs/' + COR) || {}).log || [];
  ok('3 the notes are on the job\'s own log, credited to Wesley (staff only)', jl.filter(l => /Note from Wesley Demo/.test(l.what)).length === 2 && jl.some(l => /good deal ill put this one down/.test(l.what)), jl.map(l => l.what));
  /* ── 3. a sub's bid with no job details → unmatched; Wesley replies in the thread with the job → re-filed ── */
  const r3 = await mailIn('Tom Demo <tom@demotile.test>', 'tile pricing', 'Our price for the tile is $18,900.\n\nTom Demo\nDemo Tile Co\n', [], '<mq3@demo.test>');
  const e3 = byFrom('tom@demotile.test');
  ok('4 no job named → UNMATCHED (never a random job)', !!e3 && !e3.jobId && e3.status === 'unmatched', { r3, e3: e3 && e3.status });
  const r4 = await mailIn('Wesley Demo <' + WES + '>', 'RE: tile pricing', 'This one is for Cordova Club Apartments, PO C210. Looks high, ask about the backsplash.\n\nWesley Demo\n\nOn Wed, Dec 2, 2026 at 8:00 AM Tom Demo <tom@demotile.test> wrote:\n> Our price for the tile is $18,900.\n', [], '<mq4@demo.test>', [{ name: 'In-Reply-To', value: '<mq3@demo.test>' }]);
  const e3b = byFrom('tom@demotile.test');
  ok('5 Wesley\'s reply in the same thread re-files it onto Cordova, his words kept as a note; no second bid', !!e3b && e3b.jobId === COR && /staff reply/.test(e3b.match) && (e3b.staffNotes || []).some(n => /backsplash/.test(n.text)) && em().filter(x => x.sub && x.sub.email === 'tom@demotile.test').length === 1, { r4, e: e3b && { j: e3b.jobId, m: e3b.match } });
  /* filed by hand → a later reply never moves it */
  const r5 = await mailIn('Una Demo <una@demopaint.test>', 'paint number', 'Our price for the paint is $9,100.\n', [], '<mq5@demo.test>');
  await BI.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + OT, origin: 'https://app.local' }, queryStringParameters: { subbids: '1' }, body: JSON.stringify({ op: 'assign', id: byFrom('una@demopaint.test').id, jobId: RIV, jobTitle: 'Riverside Warehouse Demo' }) }).catch(() => null);
  const pk0 = (byFrom('una@demopaint.test') || {}).jobId;
  await mailIn('Wesley Demo <' + WES + '>', 'RE: paint number', 'for cordova club apartments\n\nOn Wed, Dec 2, 2026 at 9:00 AM Una Demo <una@demopaint.test> wrote:\n> Our price for the paint is $9,100.\n', [], '<mq6@demo.test>', [{ name: 'In-Reply-To', value: '<mq5@demo.test>' }]);
  ok('6 a bid a person filed by hand is never moved by a later reply (the note is still kept)', pk0 === RIV && byFrom('una@demopaint.test').jobId === RIV && (byFrom('una@demopaint.test').staffNotes || []).length === 1, { r5, pk0, now: byFrom('una@demopaint.test').jobId });

  /* ── the staff load ── */
  const sl = ((await call(OT, { action: 'load', keys: ['bids'] })).b.data || {}).bids || [];
  const v = id => sl.find(b => b.id === 'em_' + id) || {};
  ok('7 bid site load: $74,356 per building, Cabinets + Countertops, two priced lines, no check flag', v(e1.id).amount === 74356 && v(e1.id).basis === 'per building' && v(e1.id).tradeText === 'Cabinets + Countertops' && (v(e1.id).lines || []).length === 2 && !v(e1.id).check, v(e1.id));
  ok('8 the bidder from the signature (generic mailbox): Jane Sample, Sample Kitchen & Bath', v(e1.id).contactName === 'Jane Sample' && v(e1.id).userCompany === 'Sample Kitchen & Bath', [v(e1.id).contactName, v(e1.id).userCompany]);
  ok('9 Dan\'s bid: amount not stated (never $0 shown), Wesley\'s notes ride along (staff load only)', v(e2.id).amountUnread === true && (v(e2.id).staffNotes || []).length === 2, v(e2.id));
  const sb = await F.hub._test.subBids(COR);
  const r1a = sb.find(x => x.id === e1.id + '~cabinets'), r1b = sb.find(x => x.id === e1.id + '~countertops');
  ok('10 the CRM\'s 📊 Bids: the e-mail split by trade (Cabinets $41,400, Countertops $32,956) → compare by trade uses the right rows', !!r1a && !!r1b && r1a.trade === 'Cabinets' && r1a.amount === 41400 && r1b.trade === 'Countertops' && r1b.amount === 32956 && r1a.basis === 'per building', sb.map(x => [x.id, x.trade, x.amount]));
  const hub = async b => { const r = await F.hub.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + OT, origin: 'https://app.local' }, queryStringParameters: {}, body: JSON.stringify(b) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b: j }; };
  const aw = await hub({ op: 'award', id: e1.id + '~countertops', source: 'email', jobId: COR, mail: false });
  const sb2 = await F.hub._test.subBids(COR);
  ok('11 🏆 Award of the Countertops row awards only that trade (Cabinets still open)', aw.code === 200 && sb2.find(x => x.id === e1.id + '~countertops').awarded === true && sb2.find(x => x.id === e1.id + '~cabinets').awarded === false, aw);

  /* ── the bid site in a browser (desktop, then phone) ── */
  for (const kind of ['desktop', 'phone']) {
    const ctx = await W.bidsCtx(C.b, BUILD, F, kind);
    const A = await ctx.newPage(); A.on('pageerror', e => errs.push(kind + ': ' + String(e.message).slice(0, 200))); A.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
    await A.goto('https://bids.test/'); await W.bidsLogin(A, OWN, 'Owner-Pass-1');
    await A.waitForSelector('[data-jobtab="pastdue"]', { timeout: 30000 }); await A.click('[data-jobtab="pastdue"]');
    await openJob(A, 'Cordova Club');
    await A.waitForSelector('[data-mq="em_' + e1.id + '"]', { timeout: 20000 }).catch(() => {});
    const card = await text(A, '[data-mb-card="m:em_' + e1.id + '"]');
    ok('12 ' + kind + ' Activity: "✓ Bid $74,356 per building · Cabinets + Countertops · ✉ e-mailed"', /✓ Bid \$74,356 per building · Cabinets \+ Countertops · ✉ e-mailed/.test(card), card);
    const row = await text(A, '[data-bid-row="em_' + e1.id + '"]');
    ok('13 ' + kind + ' Bids received: the breakdown (lines + scope, total stated per building, basis, unit counts) and the ✉ Original e-mail toggle', /Cabinets and Installation/.test(row) && /\$41,400/.test(row) && /White Shaker/.test(row) && /Granite Tops/.test(row) && /Total per building/.test(row) && /not the whole-job number/.test(row) && /Unit A 8 Units Per Building/.test(row) && /Original e-mail/.test(row), row.slice(0, 900));
    const row2 = await text(A, '[data-bid-row="em_' + e2.id + '"]');
    ok('14 ' + kind + ' Dan\'s bid: "❓ amount not stated" (before staff fix it) and "📝 Note from Wesley Demo: …" on the card', (kind === 'phone' || /amount not stated/.test(row2)) && /Note from Wesley Demo/.test(row2) && /good deal ill put this one down/.test(row2) && !/\$0\b/.test(row2), row2.slice(0, 700));
    if (kind === 'desktop') {
      await A.click('[data-mq-edit="em_' + e2.id + '"]');
      await A.fill('[data-mq-form="em_' + e2.id + '"] [data-mq-amt]', '61,500');
      await A.fill('[data-mq-form="em_' + e2.id + '"] [data-mq-basis-in]', 'per building');
      await A.click('[data-mq-form="em_' + e2.id + '"] [data-mq-save]');
      const ed = await until(() => { const x = byFrom('dan@demohcs.test'); return x && x.quoteEdit && x.quoteEdit.amount === 61500 ? x.quoteEdit : null; });
      ok('15 staff fix the amount / basis inline on the bid site → saved on the e-mail with who / when', !!ed && ed.basis === 'per building' && ed.log[0].by === OWN && !!ed.log[0].at, ed);
      const row3 = await until(async () => { const t = await text(A, '[data-bid-row="em_' + e2.id + '"]'); return /\$61,500/.test(t) && /✎/.test(t) ? t : null; });
      ok('16 … the card shows $61,500 per building and the change log', !!row3, await text(A, '[data-bid-row="em_' + e2.id + '"]'));
    } else {
      const wide = await A.evaluate(() => document.documentElement.scrollWidth);
      ok('17 phone: no sideways scroll with the breakdown open', wide <= 392, wide);
    }
    if (SHOTS) await A.screenshot({ path: path.join(SHOTS, 'mailquote_' + kind + '.png'), fullPage: true });
    await ctx.close();
  }
  /* never to a sub */
  const la = ((await call(tokOf(SUB.email), { action: 'load', keys: ['bids'] })).b.data || {}).bids || [];
  ok('18 a sub never loads e-mailed bids, their breakdowns or GrayCo\'s notes', la.length === 1 && la[0].id === 'b_ann' && !JSON.stringify(la).includes('good deal'), la.map(b => b.id));
  const sv = await call(tokOf(SUB.email), { action: 'email-bid-quote', id: 'em_' + e1.id, amount: 1 });
  ok('19 a sub cannot change an e-mailed bid', sv.code === 403 && !(byFrom('office@samplekb.test').quoteEdit), sv.code);
  const sj = ((await call(tokOf(SUB.email), { action: 'load', keys: ['jobs'] })).b.data || {}).jobs || [];
  ok('20 the job\'s notes never reach a sub (the job log is staff only)', !JSON.stringify(sj).includes('good deal') && !JSON.stringify(sj).includes('Note from'), sj.length);

  /* ── the CRM: 📨 Sub bids ── */
  await W.wireCrm(C, BUILD, F);
  ok('21a the owner signs in to the CRM', await W.H.signIn(C, OWN, 60000));
  await C.ctx.route(u => { const x = new URL(u); return x.host === 'app.local' && x.pathname === '/.netlify/functions/bid-inbox'; }, async r => { if (BI._test.resetKvTable) BI._test.resetKvTable(); const resp = await W.callFn({ handler: BI.handler }, r.request(), 'https://app.local'); return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body }); });
  await until(() => C.ev(() => typeof window._gcSubBids === 'function' && typeof window._gcMqRow === 'function'), 30000);
  await C.ev(() => window._gcSubBids());
  const cr = await until(() => C.ev(id => { const e = document.querySelector('#gc-sb-pop [data-mq-row="' + id + '"]'); return e ? e.innerText : null; }, e1.id), 20000);
  ok('21 CRM 📨 Sub bids: "$74,356 per building", the lines, Jane Sample (signature), counts', !!cr && /\$74,356 per building/.test(cr) && /Cabinets and Installation/.test(cr) && /Granite Tops/.test(cr) && /Jane Sample/.test(cr) && /Unit A 8 Units/.test(cr), cr);
  const cn = await C.ev(id => { const e = document.querySelector('#gc-sb-pop [data-mq-row="' + id + '"]'); return e ? e.innerText : ''; }, e2.id);
  ok('22 CRM: Dan\'s bid shows "📝 Note from Wesley Demo" and the corrected amount', /Note from Wesley Demo/.test(cn) && /\$61,500/.test(cn), cn);
  await C.ev(id => document.querySelector('#gc-sb-pop [data-mqc-edit="' + id + '"]').click(), e3b.id);
  await C.ev(id => { const f = document.querySelector('#gc-sb-pop [data-mqc-save="' + id + '"]').closest('.gc-mq-f'); f.querySelector('[data-mqc-amt]').value = '18500'; f.querySelector('[data-mqc-trade]').value = 'Flooring'; f.querySelector('[data-mqc-save]').click(); }, e3b.id);
  const ce = await until(() => { const x = byFrom('tom@demotile.test'); return x && x.quoteEdit && x.quoteEdit.amount === 18500 ? x.quoteEdit : null; });
  ok('23 CRM inline fix (amount + trade) saved with who / when', !!ce && ce.trade === 'Flooring' && ce.log[0].by === OWN, ce);
  const desc = await C.ev(b => window._gcMqDesc(b) + ' | ' + JSON.stringify(window._gcMqRef(b)), r1a);
  ok('24 ➕ Add to estimate: the Cabinets row\'s line names its own e-mail line and the basis — no other trade, nothing made up', /Cabinets and Installation \$41,400/.test(desc) && /per building/.test(desc) && !/Granite/.test(desc.split('|')[0]), desc);
  ok('25 CRM: no page errors, no blocking dialogs', C.errs.length === 0 && C.dialogs.length === 0, { e: C.errs, d: C.dialogs });
} catch (e) { ok('run', false, String(e && e.stack || e).slice(0, 900)); }
const told = MAIL.slice(m0).filter(m => /samplekb|demohcs|demotile|demopaint|demodrywall/.test(JSON.stringify(m.to || '')));
ok('26 nothing was e-mailed or texted to any sub', told.length === 0 && SMS.length === s0, { told: told.map(m => m.subject) });
ok('27 bid site: no page errors, no blocking dialogs', errs.length === 0 && dialogs === 0, { errs, dialogs });
await C.close();
const n = R.filter(Boolean).length; console.log('\nMAILQUOTE ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
