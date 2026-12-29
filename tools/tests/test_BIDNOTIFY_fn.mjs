// test_BIDNOTIFY_fn.mjs [worktree] — patch BIDNOTIFY (owner 12/9: 3 copies of one "[GrayCo CRM · Bids] Sub bid received (no matching bid
// job)" e-mail — his inbox, the office mailbox and the other Owner's mailbox). Who gets the "Sub bid received" e-mail now:
//   ONLY the bid job's PM + estimator(s), by assignment; never the office or an Owner as such (an Owner who is the PM / estimator gets it);
//   no PM → the estimator alone; a matched job nobody is on → the Owners (one e-mail each, never the office); no job → no e-mail (the CRM shows it); once per person per bid; 🌙 staff quiet hours.
// Offline: the REAL bid-inbox.js (Resend webhook → processEvent) and subportal.js on an in-memory Supabase; mail captured. Made-up people.
// Usage: node tools/tests/test_BIDNOTIFY_fn.mjs [worktree]
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const FN = path.join(WT, 'netlify/functions');
let pass = 0, fail = 0;
const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };

/* ── an in-memory Supabase + a caught mailer ── */
const DB = { sp_rows: [], gc_staff: [] }, KV = new Map(), LKV = new Map(), MAIL = [], OUT = [];
const now = () => new Date().toISOString();
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => (typeof body === 'string' ? JSON.parse(body || 'null') : body), text: async () => typeof body === 'string' ? body : JSON.stringify(body) });
const dec = v => decodeURIComponent(String(v || ''));
function query(rows, q){
  for (const [k, v] of q.entries()) {
    if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
    if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k] == null ? '' : r[k]) === dec(v.slice(3)));
    else if (v.startsWith('in.')) { const l = dec(v.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')); rows = rows.filter(r => l.includes(String(r[k]))); }
  }
  return rows;
}
function kvTable(map, u, q, m, init){
  if (m === 'POST' || m === 'PATCH') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => { const k = r && r.key ? r.key : dec((q.get('key') || '').slice(3)); map.set(k, { key: k, value: r.value, updated_at: now() + Math.random() }); }); return res(m === 'PATCH' ? 200 : 201, m === 'PATCH' ? [{ key: 'x' }] : []); }
  return res(200, JSON.parse(JSON.stringify(query([...map.values()], q))));
}
globalThis.fetch = async (url, init) => {
  init = init || {}; const u = new URL(String(url)), q = u.searchParams, m = (init.method || 'GET').toUpperCase();
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return res(200, { id: 'm' + MAIL.length }); }
  if (u.host !== 'sb.test') { OUT.push(u.host); return res(404, {}); }
  if (u.pathname === '/rest/v1/sp_rows') {
    if (m === 'POST') { JSON.parse(init.body).forEach(r => { const i = DB.sp_rows.findIndex(x => x.key === r.key); if (i >= 0) DB.sp_rows[i] = Object.assign({}, DB.sp_rows[i], r); else DB.sp_rows.push(r); }); return res(201, []); }
    return res(200, JSON.parse(JSON.stringify(query(DB.sp_rows.slice(), q))));
  }
  if (u.pathname === '/rest/v1/gc_staff') return res(200, query(DB.gc_staff.slice(), q));
  if (u.pathname === '/rest/v1/gc_kv') return kvTable(KV, u, q, m, init);
  if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return kvTable(LKV, u, q, m, init);
  if (u.pathname.startsWith('/rest/v1/')) return res(200, []);
  if (u.pathname.startsWith('/storage/')) return res(200, { Key: 'x' });
  return res(404, {});
};
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', CRM_URL: 'https://crm.test', BIDS_URL: 'https://bids.test' });
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'LEADS_FWD_TO', 'BID_ALERT_TO', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS', 'TWILIO_ACCOUNT_SID', 'ANTHROPIC_API_KEY', 'PORTAL_MAIL_OFF'].forEach(k => { delete process.env[k]; });

/* ── the people (made up; by role) ── */
const D = 'grayco-cs.com', E = { own1: 'owner1@' + D, own2: 'owner2@' + D, office: 'office@' + D, desk: 'frontdesk@' + D, est: 'est1@' + D, pm: 'pm1@' + D };
const USERS = [
  { id: 'u-own1', name: 'Person Own1', email: E.own1, role: 'Admin', payType: 'owner', title: 'Owner 1', active: true },
  { id: 'u-own2', name: 'Person Own2', email: E.own2, role: 'Admin', payType: 'owner', title: 'Owner 2', active: true },
  { id: 'u-desk', name: 'Person Desk', email: E.desk, role: 'Office Manager', active: true },
  { id: 'u-est', name: 'Person Est', email: E.est, role: 'Estimator', active: true },
  { id: 'u-pm', name: 'Person Pm', email: E.pm, role: 'Project Manager', active: true }];
USERS.forEach(u => DB.gc_staff.push({ email: u.email, name: u.name, role: /Admin/.test(u.role) ? 'admin' : /Office/.test(u.role) ? 'office' : 'staff', active: true }));
KV.set('users', { key: 'users', value: USERS, updated_at: now() }); KV.set('projects', { key: 'projects', value: [], updated_at: now() }); KV.set('leads', { key: 'leads', value: [], updated_at: now() });
/* STALE (patch MAILGUARD): bids@ takes mail only from known senders (an unknown one is quarantined, guard 'unknown') — the bidding
   subs are on the Subs list, as in real life (made-up companies; the domain makes their people known) */
KV.set('subs', { key: 'subs', value: ['drywall', 'electric', 'fence', 'paint', 'roof', 'tile', 'concrete', 'steel', 'glass'].map((t, i) => ({ id: 'SUBdemo' + i, name: 'Demo ' + t + ' LLC', email: 'estimating@demo' + t + '.test' })), updated_at: now() });
const sid = e => 'st_' + e.split('@')[0].replace(/[^a-z0-9]+/g, '_');   /* the bid site's staff id (by the e-mail, as subportal.js staffId) */
const job = (id, title, po, extra) => DB.sp_rows.push({ key: 'jobs/' + id, collection: 'jobs', id, job_id: id, data: Object.assign({ id, title, poNumber: po, status: 'open', visibility: 'private', draft: false, postedBy: E.own2 }, extra || {}), updated_at: now() });
job('j_a', 'Alpha Clinic Remodel', 'A101', { pmId: sid(E.pm), estimatorId: sid(E.est) });                      /* PM + estimator */
job('j_b', 'Bravo Bank Branch', 'B202', { pmId: sid(E.own1) });                                                  /* the Owner is the PM, no estimator */
job('j_c', 'Charlie Church Hall', 'C303', { pmId: sid(E.pm), estimatorId: sid(E.own1) });                       /* the Owner is the estimator */
job('j_d', 'Delta Depot Shell', 'D404', { estimatorId: sid(E.est) });                                           /* no PM yet */
job('j_e', 'Echo Elevator Lobby', 'E505', { pmEmail: E.office, estimatorId: sid(E.est), leadInbox: { id: 'LI-e5' } });   /* a group address as "PM" + an alias of the estimator */
job('j_f', 'Foxtrot Farm Barn', 'F606', {});                                                                    /* nobody assigned (posted by the other Owner) */
LKV.set('gc_lead_inbox', { key: 'gc_lead_inbox', value: [{ id: 'LI-e5', title: 'Echo Elevator Lobby', status: 'imported', estimator: 'Person Est', estimatorEmail: 'Est1+bids@in.' + D }], updated_at: now() });

const BI = require(path.join(FN, 'bid-inbox.js'));
const SQ = require(path.join(FN, '_lib/staffquiet.js'));
const BN = require(path.join(FN, '_lib/bidnotify.js'));
SQ.D.owners = async () => ({ [E.own1]: true, [E.own2]: true }); SQ._reset();
const AT = (h) => Date.parse('2026-12-08T06:00:00Z') + h * 3600e3;   /* Tuesday, h o'clock Central */
let NOW = AT(10); BI._now = () => NOW; SQ.D.now = () => NOW;
let n = 0;
const mailIn = async (from, subject, text, mid) => { BI._test.resetKvTable && BI._test.resetKvTable();
  const r = await BI._test.processEvent({ type: 'email.received', data: { from, to: ['bids@' + D], subject, text, message_id: mid || '<bn' + (++n) + '@demo.test>', headers: [], created_at: new Date(NOW).toISOString(), attachments: [] } }, { inline: true });
  return r && r.body; };
const bids = () => ((LKV.get('gc_sub_bids_email') || {}).value || []);
const bidOf = e => bids().filter(x => x.sub && x.sub.email === e).slice(-1)[0] || null;
const sentSince = k => MAIL.slice(k).filter(x => x.headers && x.headers['X-GrayCo-CRM'] === 'sub-bid');
const toOf = l => l.map(x => x.to.join(',')).sort();
const NEVER = [E.office, E.desk];
const held = () => { let v = (KV.get(SQ.HELD) || {}).value; if (typeof v === 'string') v = JSON.parse(v); return Array.isArray(v) ? v : []; };

(async () => {
  const rows = [];
  const step = async (name, from, subj, text, want, extra) => {
    const k = MAIL.length; const r = await mailIn(from, subj, text, extra && extra.mid); const got = sentSince(k);
    const em = /<([^>]+)>/.exec(from)[1], b = bidOf(em);
    const pass1 = JSON.stringify(toOf(got)) === JSON.stringify(want.slice().sort()) && got.every(x => x.to.length === 1);
    ok(pass1, name + ' → ' + (want.length ? want.join(' + ') : 'no e-mail'), { got: toOf(got), told: b && b.told, r: String(JSON.stringify(r)).slice(0, 300) });
    rows.push([name, toOf(got).join(' + ') || '(none)']);
    return { got, b };
  };

  console.log('A. who gets it (10 AM Central, a Tuesday)');
  const a = await step('PM + estimator', 'Ann Demo <ann@demodrywall.test>', 'Alpha Clinic Remodel PO A101 drywall', 'Our price for Alpha Clinic Remodel PO A101 is $18,900.\n\nAnn Demo\nDemo Drywall LLC', [E.pm, E.est]);
  ok(a.got.every(x => /^\[GrayCo CRM · Bids\] Sub bid received: /.test(x.subject) && x.reply_to === 'ann@demodrywall.test'), 'the wording kept: "[GrayCo CRM · Bids] Sub bid received: …", Reply-To the sub', a.got.map(x => x.subject));
  ok(a.got.every(x => /\/\?bidjob=j_a&amp;bidtab=bids"/.test(x.html) && !/mail-open/.test(x.html)), 'MAILOPEN: the button opens that job\'s bids in the CRM (Reply goes to the sub: no personal button in it)', a.got.map(x => (/href="([^"]*)"/.exec(x.html) || [])[1]));
  await step('the Owner is the PM (no estimator)', 'Bo Demo <bo@demoelectric.test>', 'Bravo Bank Branch PO B202', 'Our price for Bravo Bank Branch PO B202 is $9,100.', [E.own1]);
  await step('the Owner is the estimator', 'Cy Demo <cy@demopaint.test>', 'Charlie Church Hall PO C303', 'Our price for Charlie Church Hall PO C303 is $7,400.', [E.pm, E.own1]);
  const d = await step('no PM yet → the estimator only', 'Di Demo <di@demoroof.test>', 'Delta Depot Shell PO D404', 'Our price for Delta Depot Shell PO D404 is $31,000.', [E.est]);
  ok(d.b && d.b.estimator === E.est, 'the estimator found on the bid job is on the record (his To-Do lists it)', d.b && d.b.estimator);
  await step('office@ as "PM" + the estimator\'s alias (+tag, in.) → the estimator once', 'Ed Demo <ed@demoglass.test>', 'Echo Elevator Lobby PO E505', 'Our price for Echo Elevator Lobby PO E505 is $5,500.', [E.est]);
  const f = await step('a matched job with no PM and no estimator → the office once (NOTIFYROUTE, owner 12/9: never the Owners)', 'Fay Demo <fay@demofence.test>', 'Foxtrot Farm Barn PO F606', 'Our price for Foxtrot Farm Barn PO F606 is $2,200.', [E.office]);
  ok(f.b && f.b.jobId === 'j_f' && f.b.status === 'matched' && !f.b.estimator, 'it is still on file (📨 Sub bids), on no estimator\'s list → the To-Do "to sort"', f.b);
  let k0 = MAIL.length; await mailIn('Fay Demo <fay@demofence.test>', 'Foxtrot Farm Barn PO F606', 'Our price for Foxtrot Farm Barn PO F606 is $2,200.');
  ok(sentSince(k0).length === 0, 'the same office-only bid posted again → no second e-mail', toOf(sentSince(k0)));

  console.log('B. no match → no e-mail, the CRM shows it');
  const g = await step('no match', 'Gus Demo <gus@demotile.test>', 'tile pricing', 'Our price for the tile is $4,300.\n\nGus Demo\nDemo Tile Co', []);
  ok(g.b && !g.b.jobId && g.b.status === 'unmatched' && g.b.told && g.b.told.to.length === 0, 'the bid is kept as UNMATCHED in 📨 Sub bids, nobody e-mailed', g.b);
  const PL = require(path.join(FN, '_lib/plan.js'));
  const built = PL.build({ users: USERS, leads: [], gc_sub_bids_email: bids() }, { now: NOW, day: '2026-12-08', owners: [E.own1, E.own2] });
  const sbl = e => ((built.plans[e] || {}).items || []).filter(x => /^subbids:/.test(x.key)).map(x => x.label).join(' | ');
  ok(/no estimator's bid to sort/.test(sbl(E.own1)) && /no estimator's bid to sort/.test(sbl(E.desk)), 'the To-Do shows it in the CRM (owners / office: "sub bids on no estimator\'s bid to sort")', [sbl(E.own1), sbl(E.desk)]);
  ok(/to review/.test(sbl(E.est)), 'the estimator\'s own To-Do lists the sub bids on his jobs', sbl(E.est));
  rows.push(['no match: CRM To-Do / 📨 Sub bids', 'shown in-app']);

  console.log('C. the office only where nobody is on the job (NOTIFYROUTE); an Owner only as the job\'s PM / estimator; never twice');
  const all = MAIL.filter(x => x.headers && x.headers['X-GrayCo-CRM'] === 'sub-bid');
  ok(all.filter(x => !/Foxtrot Farm Barn/.test(x.subject)).every(x => x.to.every(t => NEVER.indexOf(t) < 0)), 'no sub-bid e-mail went to office@ or the office manager on a job someone is on', toOf(all));
  ok(!all.some(x => x.to.indexOf(E.own2) >= 0), 'the other Owner (on no job) is never e-mailed (NOTIFYROUTE)', all.filter(x => x.to.indexOf(E.own2) >= 0).map(x => x.subject));
  ok(!all.some(x => /no matching bid job/.test(x.subject)), 'no "(no matching bid job)" e-mail at all');
  let k = MAIL.length;
  await mailIn('Ann Demo <ann@demodrywall.test>', 'Alpha Clinic Remodel PO A101 drywall', 'Our price for Alpha Clinic Remodel PO A101 is $18,900.\n\nAnn Demo\nDemo Drywall LLC');
  ok(sentSince(k).length === 0, 'the same bid posted again (a new e-mail, same bid) → no second e-mail', toOf(sentSince(k)));
  const bA = bidOf('ann@demodrywall.test'); ok(bids().filter(x => x.sub && x.sub.email === 'ann@demodrywall.test').length === 1 && bA.told && bA.told.to.slice().sort().join() === [E.est, E.pm].sort().join(), 'the very same e-mail (sender, subject, words) is kept once (_lib/mailsame.js), with who was told', bA && bA.told);
  k = MAIL.length; await mailIn('Ann Demo <ann@demodrywall.test>', 'Alpha Clinic Remodel PO A101 drywall', 'Our price for Alpha Clinic Remodel PO A101 is $18,900.', '<bn1@demo.test>');
  ok(sentSince(k).length === 0, 'the same e-mail delivered twice → no second e-mail');
  k = MAIL.length; await mailIn('Ann Demo <ann@demodrywall.test>', 'RE: Alpha Clinic Remodel PO A101 drywall', 'Revised: our price for Alpha Clinic Remodel PO A101 is now $17,500.\n\nAnn Demo\nDemo Drywall LLC');
  ok(toOf(sentSince(k)).join() === [E.est, E.pm].sort().join(), 'a REVISED bid (new number) is a new bid → told once more', toOf(sentSince(k)));
  rows.push(['same bid posted twice', '(none) the 2nd time']);

  console.log('D. 🌙 quiet hours (8 PM Central: employees held, Owners until 9 PM)');
  NOW = AT(20); k = MAIL.length; const h0 = held().length;
  await mailIn('Hal Demo <hal@democoncrete.test>', 'Delta Depot Shell PO D404 concrete', 'Our price for Delta Depot Shell PO D404 concrete is $12,000.');
  ok(sentSince(k).length === 0 && held().slice(h0).some(x => x.email === E.est && x.kind === 'mail' && /Sub bid received/.test(x.subject)), 'the estimator (employee) at 8 PM → held for his 7 AM bundle, not sent', { sent: toOf(sentSince(k)), held: held().slice(h0) });
  k = MAIL.length;
  await mailIn('Ivy Demo <ivy@demosteel.test>', 'Bravo Bank Branch PO B202 steel', 'Our price for Bravo Bank Branch PO B202 steel is $3,300.');
  ok(toOf(sentSince(k)).join() === E.own1, 'the Owner who is the PM at 8 PM (Owners\' window starts 9 PM) → sent', toOf(sentSince(k)));
  NOW = AT(10);
  rows.push(['estimator at 8 PM', 'held until 7 AM']);

  console.log('E. the pure rules');
  const bk = BN.book({ aliases: [{ address: 'bids@' + D, kind: 'group' }, { address: 'billing@' + D, kind: 'alias', mailbox: E.office }] }, [E.office]);
  const p = BN.pick([{ email: E.pm, roles: ['PM'] }, { email: 'PM1+x@in.' + D, roles: ['Estimator'] }, { email: 'billing@' + D, roles: ['PM'] }, { email: 'bids@' + D, roles: ['Estimator'] }, { email: E.own2, roles: ['Posted it'] }, { email: E.office, roles: ['Office'] }], bk);
  ok(p.length === 1 && p[0].email === E.pm && p[0].roles.join() === 'PM,Estimator', 'pick: alias / +tag / in. → one person; groups, office aliases, "Posted it" / "Office" dropped', p);
  ok((await BN.notify({ jobId: '' }, [{ email: E.est, roles: ['Estimator'] }], { owners: async () => [{ email: E.own1 }] })).to.length === 0, 'notify: no job → nobody (not even the Owners)');
  const sent = []; const fk = async (key, f) => { f(null); return { ok: true }; };
  const o2 = await BN.notify({ jobId: 'jx', sub: { email: 'x@demo.test' }, subject: 'x' }, [], { kvCas: fk, shared: [E.office], owners: async () => [{ email: E.own1 }], fallback: async () => [E.office, 'office+x@in.' + D], send: async e => { sent.push(e); return { ok: true }; } });
  ok(sent.join() === E.office && o2.to.join() === E.office, 'notify: nobody on the job → the routed fallback (the office) once, aliases folded — never the Owners (NOTIFYROUTE)', sent);
  ok(OUT.length === 0, 'nothing left the in-memory Supabase / caught mailer', OUT);

  console.log('\n| case | e-mailed |\n|---|---|\n' + rows.map(r => '| ' + r[0] + ' | ' + r[1] + ' |').join('\n'));
  console.log('\nBIDNOTIFY_fn ' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL crashed ' + (e && e.stack || e)); process.exit(1); });
