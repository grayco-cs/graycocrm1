// test_ESTFLOW_fn.mjs <build-dir> — patch ESTFLOW (owner 12/4), the server side. Node only, the offline custportal world
// (in-memory Supabase / Resend; nothing leaves the machine; made-up people, jobs and numbers).
//   1. text-in estimates (_lib/esttext.js): a PM / estimator / office / admin text → a DRAFT estimate on the one job it names, the PM's
//      prices as-is (no markup), unpriced lines ❓, credited to the texter, one reply with the CRM review link; any other role → refused;
//      a reply to a customer alert stays a reply; nothing reaches the customer
//   2. the builder's save → portal-sign request portalOnly: in the portal at once, no e-mail, no Approvals send; a later Send
//      turns it into the usual request (its e-mail waits on Approvals)
//   3. sign-in by job address (portal-access addr-signin / addr-code-*): address + the last 4 of the phone on file → that customer's
//      jobs only; a wrong last 4 / unknown address → the same answer; 5 wrong tries for an address → wait; every try logged without
//      the digits typed; a code goes only to the contact on file
//   4. customer links: portal.js linkFor → https://portal.grayco-cs.com/#t=… (never crm); the SMS invoice wording
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const W = await import(path.join(build, 'tools/tests/custportal_world.mjs'));
const FN = path.join(build, 'netlify/functions');
const S = W.S;
W.seedSample({ photos: 4, crmDocs: false }); W.resetCaches();
const PM = { Authorization: 'Bearer good-pm' };

try {
  console.log('1. text-in estimates');
  {
    const ET = require(FN + '/_lib/esttext.js');
    const jobs = { projects: [{ id: 'PJ1', autoPO: 'S2001', name: 'Sample Homeowner — Re-roof', client: 'Sample Homeowner', address: '123 Sample St, Bartlett TN' }, { id: 'PJ2', autoPO: 'S2002', name: 'Other — Deck', client: 'Other Person', address: '9 Elsewhere Rd' }] };
    const run = async (role, body, replyOpen) => { const sent = [], saved = []; const r = await ET.handle({ body, who: { email: 'pm.one@grayco-cs.com', name: 'Pat One', role }, sid: 'SM' + role + body.length, phone: '9015550142', replyOpen },
      { jobs: async () => jobs, save: async e => { saved.push(e); return true; }, portalLink: async () => 'https://portal.grayco-cs.com/#t=x', send: async t => { sent.push(t); }, site: 'https://crm.grayco-cs.com', now: () => Date.parse('2026-12-04T15:00:00Z') });
      return { r, sent, saved }; };
    const T1 = 'est 123 Sample St re-roof 23 squares at 420, drip edge 350, haul away 450, gutters ?';
    const a = await run('pm', T1), e = a.saved[0];
    ok(a.r && a.r.estText === 'draft' && e && e.pid === 'PJ1' && e.status === 'draft' && e.estinHold === true && e.source === 'text-in', 'a PM\'s text → a DRAFT estimate on the job at that address (held from the proposal maker)', a.r);
    ok(e && e.lines.length === 4 && e.lines[0].qty === 23 && e.lines[0].unit === 'sq' && e.lines[0].unitPrice === 420 && e.lines[0].charge === 9660 && e.totalCharge === 10460, '23 SQ @ $420 = $9,660 + $350 + $450 = $10,460 (the PM\'s numbers)', e && e.lines);
    ok(e && e.lines.every(l => l.mult === '1' && l.priceIsSell === true), 'prices used as-is — no default markup (mult 1)', e && e.lines.map(l => l.mult));
    ok(e && /^❓ /.test(e.lines[3].desc) && e.lines[3].charge === 0 && e.needsPrices === true, 'a line with no price stays ❓ (no number made up)', e && e.lines[3]);
    ok(e && e.estimator === 'Pat One' && e.estimatorEmail === 'pm.one@grayco-cs.com', 'credited to the PM who texted it', e && e.estimator);
    ok(a.sent.length === 1 && /crm\.grayco-cs\.com\/\?estreview=EST-T/.test(a.sent[0]) && /nothing goes to the customer until you send it/.test(a.sent[0]), 'one reply to the PM with the CRM review link', a.sent);
    const b = await run('estimator', T1), c = await run('office', T1), d = await run('admin', T1);
    ok([b, c, d].every(x => x.r && x.r.estText === 'draft'), 'estimator, office and admin roles can text one in too (by role)');
    ok(JSON.stringify(b.saved[0].lines) === JSON.stringify(e.lines) && b.saved[0].totalCharge === e.totalCharge, 'two people, the same text → the same lines and total');
    const x = await run('other', T1);
    ok(x.r && x.r.estText === 'not allowed (role)' && !x.saved.length, 'any other role → nothing saved (told why)', x.r);
    const y = await run('pm', '123 Sample St re-roof 23 squares at 420', true);
    ok(y.r === null && !y.saved.length, 'a reply to a customer alert (within 30 min) is not taken as an estimate');
    const z = await run('pm', 'est Nowhere Blvd paint 500');
    ok(z.r && z.r.estText === 'no job' && !z.saved.length, 'no job matched → nothing saved, the PM is asked for the PO / address', z.sent);
    ok(!W.RESEND.length, 'no e-mail to anyone');
  }

  console.log('2. the builder\'s save → the customer\'s portal (portal only)');
  {
    W.RESEND.length = 0;
    const r = await W.handlerCall('portal-sign', { action: 'request', projectId: S.pid, kind: 'estimate', refId: 'EFLOW1', title: 'Proposal — Re-roof', amount: 10460, portalOnly: true, lines: [{ l: 'Re-roof', r: '$10,460.00' }] }, PM);
    ok(r.status === 200 && r.data.portalOnly === true && r.data.made === true, 'the request is made portal-only', r.data);
    const rq = (W.get('gc_sign_requests') || []).find(x => x.refId === 'EFLOW1');
    ok(rq && rq.portalOnly === true && rq.auto === false && rq.status === 'pending' && rq.kind === 'estimate', 'stored: kind estimate (the existing sign flow), pending, portalOnly', rq);
    ok(!W.RESEND.length, 'nothing e-mailed', W.RESEND.map(m => m.subject));
    W.resetCaches();
    const v = await W.handlerCall('portal-sign', { action: 'view' }, { 'x-portal-token': S.link });
    const items = JSON.stringify(v.data);
    /* patch ESTREVIEW (owner decision 12/13): a proposal posted by the CRM shows in the portal only after its Send is approved */
    ok(v.status === 200 && !/EFLOW1|Proposal — Re-roof/.test(items), 'the customer does not see it yet — a proposal waits for its Send to be approved (ESTREVIEW 12/13)', v.status);
    const r2 = await W.handlerCall('portal-sign', { action: 'request', projectId: S.pid, kind: 'estimate', refId: 'EFLOW1', title: 'Proposal — Re-roof', amount: 10460, lines: [{ l: 'Re-roof', r: '$10,460.00' }] }, PM);
    const rq2 = (W.get('gc_sign_requests') || []).find(x => x.refId === 'EFLOW1');
    ok(r2.status === 200 && rq2 && !rq2.portalOnly && rq2.portalNow === true && (W.get('gc_sign_requests') || []).filter(x => x.refId === 'EFLOW1').length === 1, 'a later Send: the same request (no duplicate), still in the portal, now the usual flow', rq2);
  }

  console.log('3. sign in with the job address');
  {
    W.resetCaches();
    const call = b => W.handlerCall('portal-access', b);
    /* patch FIRSTCODE 2: the address + digits send the 6-digit code; the code signs in */
    W.RESEND.length = 0; const ask = await call({ action: 'addr-signin', address: '123 sample street', last4: '0123' });
    const good = await call({ action: 'addr-code-verify', address: '123 sample street', last4: '0123', code: W.lastCode() });
    ok(ask.data.step === 'code' && !ask.data.session && good.status === 200 && good.data.ok && good.data.session, 'address (loose: "123 sample street") + the last 4 of the phone on file → the code → signed in', [ask.data, good.data]);
    const jobs = good.data.session ? (await W.handlerCall('portal-access', { action: 'c-jobs' }, { 'x-portal-session': good.data.session })).data : {};
    const ids = JSON.stringify(jobs);
    ok(ids.indexOf(S.pid) >= 0 && ids.indexOf(S.other) < 0, 'they see only their own job — not another customer\'s', (jobs.jobs || []).map(j => j.id || j.projectId));
    W.RESEND.length = 0; const wrong = await call({ action: 'addr-signin', address: '123 Sample St', last4: '9999' });
    const none = await call({ action: 'addr-signin', address: '777 Nowhere Ave', last4: '0123' });
    ok(JSON.stringify(wrong.data) === JSON.stringify(none.data) && JSON.stringify(wrong.data) === JSON.stringify(ask.data), 'a wrong last 4, an address not on file and the right ones get the same answer', [wrong.data, none.data]);
    await call({ action: 'addr-signin', address: '9 Elsewhere Rd', last4: '0123' });
    ok(W.RESEND.length === 0, 'one customer\'s phone does not open another customer\'s address; no code for a wrong one', W.RESEND.map(m => m.to));
    for (let i = 0; i < 4; i++) await call({ action: 'addr-signin', address: '123 Sample St', last4: '000' + i });
    await call({ action: 'addr-signin', address: '123 Sample St', last4: '0123' });
    ok(W.RESEND.length === 0, 'five tries for an address → no code even with the right digits', W.RESEND.map(m => m.to));
    const lr = (W.TABLES.gc_lead_inbox_kv || []).find(x => x.key === 'gc_portal_addr_log');   /* service-only table */
    let rows = lr ? lr.value : []; if (typeof rows === 'string') rows = JSON.parse(rows);
    ok(rows.length >= 7 && rows.some(x => x.ok) && rows.some(x => !x.ok) && !JSON.stringify(rows).includes('0123') && !JSON.stringify(rows).includes('9999'), 'every try logged (ok / why), never the digits typed', rows.slice(0, 3));
    W.RESEND.length = 0;
    const cs = await call({ action: 'addr-code-start', address: '123 Sample St' });
    const cn = await call({ action: 'addr-code-start', address: '777 Nowhere Ave' });
    ok(cs.status === 200 && cn.status === 200 && JSON.stringify(cs.data) === JSON.stringify(cn.data), 'ask for a code: the same answer for a known and an unknown address', [cs.data, cn.data]);
    ok(W.RESEND.length === 1 && JSON.stringify(W.RESEND[0].to).includes(S.customer.email), 'the code goes only to the contact on file for that job', W.RESEND.map(m => m.to));
    const bad = await call({ action: 'addr-code-verify', address: '123 Sample St', code: '000000' });
    ok(bad.status === 401, 'a wrong code → no', bad.data);
  }

  console.log('4. customer links print as portal.grayco-cs.com');
  {
    const C = require(FN + '/portal.js')._core;
    const lf = C.linkFor ? C.linkFor(null, 'A'.repeat(43)) : '';
    ok(/^https:\/\/portal\.grayco-cs\.com\/#t=A{43}$/.test(lf), 'the portal link maker → https://portal.grayco-cs.com/#t=…', lf);
    const fs = await import('fs');
    const sms = fs.readFileSync(FN + '/../../index.html', 'utf8');
    ok(sms.indexOf('View and pay in your customer portal: crm.grayco-cs.com/portal.html.') < 0, 'the invoice text names portal.grayco-cs.com, not the CRM');
  }
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
console.log(`ESTFLOW_fn ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
