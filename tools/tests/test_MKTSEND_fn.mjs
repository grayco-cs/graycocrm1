// test_MKTSEND_fn.mjs [worktree] — 📣 newsletter / social sends (coverage audit: mkt-scheduled.js, mkt2-scheduled.js and
// news-unsubscribe.js had no test). The REAL handlers and libraries in node; Supabase REST (gc_kv + gc_news_suppress) is in
// memory; Resend, Facebook (graph.facebook.com) and Twilio are recorded, never reached. A fake clock. Made-up customers.
//   A  the 15-minute run (mkt-scheduled.js): ONLY approved campaigns / posts whose time came go out — never a draft, one waiting
//      on ✅ Approvals, a rejected one, a future one, one inside its 24-hour veto; the approvals list's own decision counts
//      (approved there → sent; rejected there → never); an unsubscribed address never gets a campaign; everyone else once,
//      each with their OWN unsubscribe link; a second run sends nothing again
//   B  the unsubscribe list cannot be read → nothing at all is sent (the campaign waits, with the reason)
//   C  news-unsubscribe.js: a person's own link unsubscribes them; an edited / forged / someone-else's token unsubscribes NOBODY;
//      a token for A can only ever change A (resubscribe too); one-click (RFC 8058); afterwards the next campaign skips them
//   D  mkt2-scheduled.js: the monthly newsletter is only a DRAFT (the next run does not send it); roof-check reminders only for
//      an event an admin approved, each person once; everything OFF by default sends nothing
// Usage: node tools/tests/test_MKTSEND_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', META_PAGE_ID: 'page-test', META_PAGE_TOKEN: 'page-token-test',
  NEWS_UNSUB_SECRET: 'news-unsub-secret-test-only-123456', MKT_SEND_GAP_MS: '0', PORTAL_BASE_URL: 'https://portal.grayco-cs.com', CUST_QUIET_OFF: '1' });
['AYRSHARE_API_KEY', 'META_IG_USER_ID', 'GBP_ACCOUNT_ID', 'ANTHROPIC_API_KEY', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM', 'OWNER_EMAILS', 'URL', 'DEPLOY_PRIME_URL',
  'TIKTOK_CLIENT_KEY', 'LINKEDIN_CLIENT_ID'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1000) : '')); } }

const RD = Date; let NOW = RD.parse('2027-02-10T16:00:00Z');   /* Wed Feb 10 2027, 10 AM Central */
function FD(...a){ if (!new.target) return new RD(NOW).toString(); return a.length ? new RD(...a) : new RD(NOW); }
FD.prototype = RD.prototype; FD.now = () => NOW; FD.parse = RD.parse; FD.UTC = RD.UTC; globalThis.Date = FD;

const KV = new Map(), SUPP = [], MAIL = [], FB = [], SMS = [];
let SUPP_DOWN = false, tick = 0;
const stamp = () => new RD(RD.now() + (++tick)).toISOString();
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: k => /content-type/i.test(k) ? 'application/json' : null }, json: async () => body, text: async () => JSON.stringify(body), clone(){ return this; } });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: stamp() });
const getKv = k => { let v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(typeof url === 'object' && url.url ? url.url : url), m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  await new Promise(r => setImmediate(r));
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_news_suppress') {
      if (SUPP_DOWN) return J(503, { message: 'down' });
      if (m === 'GET') { const want = decodeURIComponent(u.searchParams.get('email') || '').replace(/^in\.\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, SUPP.filter(r => want.includes(r.email))); }
      if (m === 'POST') { const b = JSON.parse(init.body); const ex = SUPP.find(r => r.email === b.email); if (ex) Object.assign(ex, b); else SUPP.push(Object.assign({}, b)); return J(201, null); }
    }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = decodeURIComponent(kq).slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = decodeURIComponent(kq.replace(/^eq\./, '')); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = decodeURIComponent(kq.replace(/^eq\./, ''));
      if (m === 'PATCH') { const r = KV.get(key), uat = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (uat && r.updated_at !== uat)) return J(200, []); KV.set(key, { value: body.value, updated_at: stamp() }); return J(200, [{ key }]); }
      if (m === 'POST') { const rows = Array.isArray(body) ? body : [body]; if (/ignore-duplicates/.test(String(hd.Prefer || '')) && rows.every(b => KV.has(b.key))) return J(201, []); rows.forEach(b => KV.set(b.key, { value: b.value, updated_at: stamp() })); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return J(200, { id: 'm' + MAIL.length }); }
  if (u.host === 'graph.facebook.com') { if (String(init.method || 'GET').toUpperCase() === 'GET') return J(200, { data: [] }); /* reading the numbers posts nothing (patch BESTTIME) */ FB.push({ path: u.pathname, body: String(init.body || '') + u.search }); return J(200, { id: 'fb_' + FB.length, post_id: 'fb_' + FB.length }); }
  if (u.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(init.body))); return J(201, { sid: 'SM' + SMS.length }); }
  return J(404, {});
};
const P = require(path.join(SRC, '_lib/pause.js')); P.install();
require(path.join(SRC, '_lib/newcust.js'))._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */
require(path.join(SRC, '_lib/golive.js'))._D.cutoffRead = async () => ({});
const AUTO = require(path.join(SRC, '_lib/automations.js'));
let SW = {}; AUTO._t.setStore({ get: async k => k === AUTO.KEY ? SW : null, put: async () => true });
const MK = require(path.join(SRC, '_lib/mkt.js'));
const NEWS = require(path.join(SRC, '_lib/news.js'));
const MS1 = require(path.join(SRC, 'mkt-scheduled.js'));
const MS2 = require(path.join(SRC, 'mkt2-scheduled.js'));
const UNS = require(path.join(SRC, 'news-unsubscribe.js'));

const PEOPLE = ['ann.sample@example.test', 'ben.sample@example.test', 'cara.sample@example.test', 'dee.sample@example.test', 'eli.sample@example.test'];
const past = new RD(NOW - 3600e3).toISOString(), future = new RD(NOW + 3 * 864e5).toISOString();
const camp = (id, status, extra) => Object.assign({ id, title: 'Campaign ' + id, subject: 'GrayCo news ' + id, body: 'Hello {first} — sample newsletter ' + id, aud: { type: 'all' }, status, scheduleAt: past, at: '2027-02-01T00:00:00.000Z' }, extra || {});
const post = (id, status, extra) => Object.assign({ id, title: 'Post ' + id, caption: 'Sample post caption ' + id + ' — spring roof tips from GrayCo.', networks: ['facebook'], status, scheduleAt: past, at: '2027-02-01T00:00:00.000Z' }, status === 'approved' ? { approvedBy: 'Ann Admin', approvedEmail: 'ann@example.com' } : {} /* a yes always has a name */, extra || {});
function world(){
  NOW = RD.parse('2027-02-10T16:00:00Z'); KV.clear(); SUPP.length = 0; MAIL.length = 0; FB.length = 0; SMS.length = 0; SUPP_DOWN = false; P.reset();
  setKv('gc_automation_pause', { on: false });
  setKv('customers', PEOPLE.map((e, i) => ({ id: 'C' + i, name: ['Ann', 'Ben', 'Cara', 'Dee', 'Eli'][i] + ' Sample', email: e, zip: '38103' })));
  setKv('projects', []); setKv('users', []); setKv('gc_photos', []); setKv('jobAutoDefaults', null); setKv('gc_news_signups', []);
  /* Ben unsubscribed; Dee unsubscribed and came back (resubscribed) */
  SUPP.push({ email: PEOPLE[1], unsubscribed: true, unsubscribed_at: '2027-01-20T00:00:00Z', source: 'link' }, { email: PEOPLE[3], unsubscribed: false, resubscribed_at: '2027-01-25T00:00:00Z', resubscribed_by: 'customer (link)' });
}
const doc = () => getKv(MK.KEY) || {};
const mailsFor = subj => MAIL.filter(m => m.subject === subj);
const run15 = async () => JSON.parse((await MS1.handler({})).body);
const unsub = (method, qs, form, hd) => UNS.handler({ httpMethod: method, queryStringParameters: qs || {}, headers: Object.assign({ 'x-nf-client-connection-ip': '10.0.0.' + Math.floor(Math.random() * 250) }, hd || {}), body: form ? new URLSearchParams(form).toString() : '' });

(async () => {
  console.log('A. the 15-minute run sends only what was approved, never to the unsubscribed');
  world();
  {
    setKv(MK.KEY, {
      campaigns: { c_ok: camp('c_ok', 'approved', { apprId: 'appr_mkt_c_ok_1' }), c_draft: camp('c_draft', 'draft'), c_wait: camp('c_wait', 'waiting', { apprId: 'appr_mkt_c_wait_1' }),
        c_rej: camp('c_rej', 'rejected'), c_future: camp('c_future', 'approved', { scheduleAt: future }), c_aq: camp('c_aq', 'waiting', { apprId: 'appr_mkt_c_aq_1' }),
        c_aqrej: camp('c_aqrej', 'waiting', { apprId: 'appr_mkt_c_aqrej_1' }), c_del: camp('c_del', 'approved', { del: true }) },
      posts: { p_ok: post('p_ok', 'approved'), p_draft: post('p_draft', 'draft'), p_wait: post('p_wait', 'waiting', { apprId: 'appr_mkt_p_wait_1' }), p_rej: post('p_rej', 'rejected'),
        p_future: post('p_future', 'approved', { scheduleAt: future }), p_veto: post('p_veto', 'approved', { vetoUntil: new RD(NOW + 5 * 3600e3).toISOString() }),
        p_aqrej: post('p_aqrej', 'waiting', { apprId: 'appr_mkt_p_aqrej_1' }) } });
    setKv('gc_approval_queue', [{ id: 'appr_mkt_c_wait_1', kind: 'mkt_campaign', status: 'waiting', meta: { recId: 'c_wait', coll: 'campaigns' } },
      { id: 'appr_mkt_c_aq_1', kind: 'mkt_campaign', status: 'sent', approvals: [{ by: 'Ann Admin', email: 'ann.admin@grayco-cs.com', role: 'admin' }], meta: { recId: 'c_aq', coll: 'campaigns' } },
      { id: 'appr_mkt_c_aqrej_1', kind: 'mkt_campaign', status: 'rejected', rejectedBy: 'Ann Admin', meta: { recId: 'c_aqrej', coll: 'campaigns' } },
      { id: 'appr_mkt_p_wait_1', kind: 'social_post', status: 'waiting', meta: { recId: 'p_wait', coll: 'posts' } },
      { id: 'appr_mkt_p_aqrej_1', kind: 'social_post', status: 'rejected', rejectedBy: 'Ann Admin', meta: { recId: 'p_aqrej', coll: 'posts' } }]);
    const out = await run15();
    const subjects = [...new Set(MAIL.map(m => m.subject))].sort();
    ok(JSON.stringify(subjects) === JSON.stringify(['GrayCo news c_aq', 'GrayCo news c_ok']), 'only the approved campaign and the one approved on ✅ Approvals went out', { subjects, out: out.due });
    const to = s => mailsFor(s).map(m => m.to[0]).sort();
    const want = [PEOPLE[0], PEOPLE[2], PEOPLE[3], PEOPLE[4]];
    ok(JSON.stringify(to('GrayCo news c_ok')) === JSON.stringify(want) && JSON.stringify(to('GrayCo news c_aq')) === JSON.stringify(want), 'each went once to every subscriber (Dee resubscribed is back) — never to Ben (unsubscribed)', { c_ok: to('GrayCo news c_ok') });
    ok(!MAIL.some(m => m.to.indexOf(PEOPLE[1]) >= 0), 'Ben (unsubscribed) got nothing at all');
    const own = MAIL.every(m => { const t = NEWS.token(m.to[0]); return m.headers && m.headers['List-Unsubscribe'] && m.headers['List-Unsubscribe'].indexOf('t=' + t) >= 0 && m.headers['List-Unsubscribe-Post'] === 'List-Unsubscribe=One-Click' && m.html.indexOf('t=' + t) >= 0 && m.to.length === 1; });
    ok(own, 'every e-mail: one recipient, the one-click header and a footer link with THAT person\'s own token');
    const posted = FB.map(x => x.body);
    ok(FB.length === 1 && /p_ok/.test(posted[0]), 'only the approved post (time come, veto over) was posted to Facebook', posted);
    const d = doc();
    ok(d.campaigns.c_ok.status === 'sent' && d.campaigns.c_aq.status === 'sent' && d.campaigns.c_draft.status === 'draft' && d.campaigns.c_wait.status === 'waiting' && d.campaigns.c_rej.status === 'rejected'
      && d.campaigns.c_future.status === 'approved' && d.campaigns.c_aqrej.status === 'rejected' && d.campaigns.c_del.status === 'approved',
      'records: sent / sent; draft, waiting, rejected, rejected-on-Approvals, future, deleted untouched', Object.fromEntries(Object.entries(d.campaigns).map(([k, v]) => [k, v.status])));
    ok(d.posts.p_ok.status === 'posted' && d.posts.p_draft.status === 'draft' && d.posts.p_wait.status === 'waiting' && d.posts.p_rej.status === 'rejected' && d.posts.p_future.status === 'approved'
      && d.posts.p_veto.status === 'approved' && d.posts.p_aqrej.status === 'rejected', 'posts: posted; the rest untouched (the rejected-on-Approvals one marked rejected)', Object.fromEntries(Object.entries(d.posts).map(([k, v]) => [k, v.status])));
    ok(d.campaigns.c_ok.stats && d.campaigns.c_ok.stats.sent === 4 && d.campaigns.c_ok.stats.skipped === 1, 'the campaign\'s numbers: 4 sent, 1 unsubscribed skipped', d.campaigns.c_ok.stats);
    const m0 = MAIL.length, f0 = FB.length;
    await run15(); NOW += 15 * 60e3; await run15();
    ok(MAIL.length === m0 && FB.length === f0, 'the next two runs send / post nothing again');
    NOW += 3 * 864e5 + 60e3; await run15();
    ok(mailsFor('GrayCo news c_future').length === 4 && FB.filter(x => /p_future|p_veto/.test(x.body)).length === 2 && MAIL.length === m0 + 4, 'their time came: the future campaign (4, not Ben) and the future / veto posts go — once', { n: MAIL.length - m0, fb: FB.length });
    ok(!mailsFor('GrayCo news c_draft').length && !mailsFor('GrayCo news c_wait').length && !mailsFor('GrayCo news c_rej').length && !FB.some(x => /p_draft|p_wait|p_rej|p_aqrej/.test(x.body)), 'drafts / waiting / rejected never went, days later either');
  }

  console.log('B. the unsubscribe list cannot be read → nothing is sent');
  world();
  {
    setKv(MK.KEY, { campaigns: { c_blind: camp('c_blind', 'approved') } });
    SUPP_DOWN = true;
    await run15();
    const c = doc().campaigns.c_blind;
    ok(MAIL.length === 0 && c.status === 'approved' && /unsubscribe list could not be read/.test(c.lastError || ''), 'list unreadable → no e-mail at all; the campaign waits with the reason', { n: MAIL.length, c: { st: c.status, e: c.lastError } });
    const r = await NEWS.sendNews({ to: PEOPLE[0], subject: 'x', html: '<p>x</p>' });
    ok(!r.ok && MAIL.length === 0, 'a single news e-mail is refused too while the list is unreadable', r);
    SUPP_DOWN = false;
    await run15();
    ok(mailsFor('GrayCo news c_blind').length === 4 && doc().campaigns.c_blind.status === 'sent', 'the list readable again → it goes (still never to Ben)');
  }

  console.log('C. news-unsubscribe.js: a token can only ever change its own address');
  world();
  {
    const [A, , C] = PEOPLE, tA = NEWS.token(A), tC = NEWS.token(C);
    const supp = e => SUPP.find(r => r.email === e);
    let r = await unsub('GET', { t: tA });
    ok(r.statusCode === 200 && supp(A) && supp(A).unsubscribed === true && !supp(C), 'Ann\'s own link → Ann unsubscribed (nobody else)', SUPP);
    ok(r.body.indexOf(A) < 0 && /a•+@example\.test/.test(r.body), 'the page masks the address (never prints it whole)');
    const [b64A, sigA] = tA.split('.'), [b64C, sigC] = tC.split('.');
    const forged = [b64C + '.' + sigA, b64A + '.' + sigC, Buffer.from(C).toString('base64url') + '.' + 'A'.repeat(32), b64C, b64C + '.', tC.slice(0, -1) + (tC.slice(-1) === 'A' ? 'B' : 'A'), tC + 'x', '', 'garbage'];
    for (const t of forged) { r = await unsub('GET', { t }); if (r.statusCode !== 400) break; }
    ok(r.statusCode === 400 && !supp(C), 'a forged / edited token (Cara\'s address with Ann\'s signature, a changed letter, a bare address …) → 400, Cara NOT unsubscribed', { code: r.statusCode });
    for (const t of forged.slice(0, 3)) { r = await unsub('POST', {}, { t, 'List-Unsubscribe': 'One-Click' }); if (r.statusCode !== 400) break; }
    ok(r.statusCode === 400 && !supp(C), 'the same forged tokens by one-click POST → 400, nobody changed');
    r = await unsub('POST', {}, { t: tA, do: 'resubscribe', email: C });
    ok(r.statusCode === 200 && supp(A).unsubscribed === false && !supp(C), 'Ann\'s token + do=resubscribe (+ a smuggled email= field for Cara) → only Ann is back on the list', SUPP);
    r = await unsub('POST', { t: tA }, { 'List-Unsubscribe': 'One-Click' });
    ok(r.statusCode === 200 && r.body === 'Unsubscribed.' && supp(A).unsubscribed === true && supp(A).source === 'one-click', 'RFC 8058 one-click (the mail program) → Ann unsubscribed again, plain answer');
    r = await unsub('HEAD', { t: tC });
    ok(r.statusCode === 200 && !supp(C), 'a link checker (HEAD) changes nothing');
    process.env.NEWS_UNSUB_SECRET = 'another-secret-entirely-9876543210';
    r = await unsub('GET', { t: tC });
    process.env.NEWS_UNSUB_SECRET = 'news-unsub-secret-test-only-123456';
    ok(r.statusCode === 400 && !supp(C), 'a token signed with another secret → 400');
    setKv(MK.KEY, { campaigns: { c_after: camp('c_after', 'approved') } });
    await run15();
    const got = mailsFor('GrayCo news c_after').map(m => m.to[0]).sort();
    ok(JSON.stringify(got) === JSON.stringify([PEOPLE[2], PEOPLE[3], PEOPLE[4]]), 'the next campaign skips Ann (just unsubscribed) and Ben; Cara still gets it', got);
    SUPP_DOWN = true;
    r = await unsub('GET', { t: tC });
    SUPP_DOWN = false;
    ok(r.statusCode === 503 && !supp(C), 'the list cannot be saved → 503 "try again" (never a false "you are unsubscribed")');
  }

  console.log('D. mkt2-scheduled.js: drafts and approved event reminders only');
  world();
  {
    setKv(MK.KEY, { campaigns: {}, roofevents: {
      ev_ok: { id: 'ev_ok', status: 'open', date: '2027-02-11', title: 'Free Roof Check (sample)', remindApprovedAt: '2027-02-09T15:00:00Z', slots: [{ t: '09:00', cap: 3 }] },
      ev_noappr: { id: 'ev_noappr', status: 'open', date: '2027-02-11', title: 'Free Roof Check (not approved)', slots: [{ t: '10:00', cap: 3 }] } } });
    setKv('gc_event_signups', { ev_ok: [{ id: 's1', name: 'Ann Sample', email: PEOPLE[0], slot: '09:00' }, { id: 's2', name: 'Cara Sample', email: PEOPLE[2], slot: '09:00' }],
      ev_noappr: [{ id: 's3', name: 'Eli Sample', email: PEOPLE[4], slot: '10:00' }] });
    let out = JSON.parse((await MS2.handler({})).body);
    ok(MAIL.length === 0 && SMS.length === 0 && FB.length === 0 && !Object.keys(doc().campaigns || {}).length, 'everything at its default (OFF): the hourly run sends nothing and drafts nothing', out);
    SW = { newsletter_drafts: true, event_reminders: true }; AUTO._t.reset();
    out = JSON.parse((await MS2.handler({})).body);
    const nl = Object.values(doc().campaigns || {});
    ok(nl.length === 1 && nl[0].status === 'draft', 'newsletter drafts ON → this month\'s newsletter is a DRAFT', { out: out.newsletter, st: nl.map(x => x.status) });
    const rem = MAIL.map(m => m.to[0]).sort();
    ok(JSON.stringify(rem) === JSON.stringify([PEOPLE[0], PEOPLE[2]]), 'event reminders ON → only the people signed up for the event an admin approved, the day before', rem);
    await MS2.handler({});
    ok(MAIL.length === 2, 'the next hour: nobody is reminded twice');
    const m0 = MAIL.length;
    await run15();
    ok(MAIL.length === m0 && FB.length === 0, 'the 15-minute run does NOT send the newsletter draft (it waits for ✅ Approvals)');
    SW = {}; AUTO._t.reset();
  }

  console.log('\nMKTSEND: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
