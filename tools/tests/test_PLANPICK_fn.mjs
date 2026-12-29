// test_PLANPICK_fn.mjs <build-dir> — patch PLANPICK, node only (owner 12/8: "How can we get the plans on these websites to be in here —
// plans only, I don't want bid submissions etc.… without manually adding?"; later: bid forms too, staff only).
// Synthetic ReproConnect-like plan rooms (made up here: a sign-in form with a CSRF token and cookies, Plans / Specs / Addenda lists, file
// downloads that need the session), served by a fake fetch. Nothing reaches the network; no real account; the logins are made-up values.
//   A. sorting: plans / specs / addenda in; bid forms in, STAFF ONLY; plan holders / sign-in sheets / submission pages out; unsure → listed
//   B. the plan rooms and their Netlify variable names; status never carries a value
//   C. sign-in: the site's own form (CSRF token + cookie session), files downloaded only with the session; named by sheet / section, site, date
//   D. no duplicates (the same run again, the same file under another name); Addendum N flagged
//   E. stops: missing login (no request at all), wrong login, captcha, two-step code, plan holders only (an Owner's note), a failed download,
//      robots Crawl-delay obeyed, a file over 25 MB kept as a link
//   F. forwarded plan-room e-mails: the links picked up (a sign-in link → the signed-in path), the lead matched by project #, an unsure match
//      → a question (never a guess)
//   G. bid-inbox.js end to end on an in-memory database: ?planpick=1 GET / check / answer / admin; who sees the bid forms (an Owner, the
//      assigned PM — not an unassigned PM); the sub portal never shows them; the nightly run (open bids, bid date not passed); secrets never
//      stored, logged or returned
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const PP = require(path.join(BUILD, 'netlify/functions/_lib/planpick.js'));
const USER = 'pp-test-user@example.test', PASS = 'pp-T3st-pass-xyz', BAD = 'wrong-pass-000';

/* ── a fake plan room ── */
function pdf(tag, n){ const b = Buffer.alloc(n || 2000, 0x20); b.write('%PDF-1.4\n% ' + tag + '\n'); return b; }
function resp(status, body, type, extra){
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body || ''));
  const hs = Object.assign({ 'content-type': type || 'text/html; charset=utf-8' }, (extra && extra.headers) || {}), cookies = (extra && extra.cookies) || [];
  return { ok: status >= 200 && status < 300, status, url: '', headers: { get: k => { k = String(k).toLowerCase(); if (k === 'set-cookie') return cookies.join(', '); if (k === 'content-length') return String(hs['content-length'] || buf.length); return hs[k] || ''; }, getSetCookie: () => cookies.slice() },
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), text: async () => buf.toString('utf8'), json: async () => JSON.parse(buf.toString('utf8') || 'null') };
}
const ROBOTS = 'User-agent: *\nContent-Signal: ai-input=no, search=yes, ai-train=no\nAllow: /\n\nUser-agent: ClaudeBot\nDisallow: /\n\nUser-agent: *\nCrawl-delay: 5\nDisallow: /viewer/\n';
const LOGIN_FORM = (err, extra) => '<html><body><h1>Planroom Login</h1>' + (err ? '<div class="alert">These credentials do not match our records.</div>' : '') + '<form method="POST" action="/auth/login"><input type="hidden" name="_token" value="csrf-abc&amp;1"><input type="email" name="email"><input type="password" name="password"><input type="checkbox" name="remember">' + (extra || '') + '<button>Login</button></form></body></html>';
function row(id, name, size, dl){ return '<tr class="file file-' + id + '"><td><input type="checkbox"></td><td>' + name + '</td><td>' + size + '</td><td>' + (dl ? '<a class="download" href="/projects/11447/files/' + id + '/download">Download</a>' : '') + '</td></tr>'; }
function tab(title, rows){ return '<html><body><div class="project-name">Student Center Updates</div><h2>' + title + '</h2><table>' + rows + '</table><a href="/auth/logout">Log out</a></body></html>'; }
const PAGES = {
  plans: tab('Plans', '<tr><td class="sectionHeader">Architectural</td></tr>' + row(3001, 'A1.01 Floor Plan.pdf', '2.1 MB', 1) + row(3002, 'Plan Holders List', '12 KB', 1) + row(3003, 'C-101 Site Plan', '1.2 MB', 0) + row(3004, 'A9.99 Huge Sheet.pdf', '30 MB', 1)),
  specs: tab('Specs', row(3101, 'Project Manual Vol 1.pdf', '8 MB', 1) + row(3102, '00 41 00 Bid Form.pdf', '120 KB', 1) + row(3103, 'Bid Submission Page', '1 KB', 1)),
  addenda: tab('Addenda', '<tr><td class="sectionHeader">Addendum 1</td></tr>' + row(3201, 'Addendum 1 - Revised Sheet A1.02.pdf', '900 KB', 1) + '<tr><td class="sectionHeader">Addendum 2</td></tr>' + row(3202, 'Pre-Bid Sign-In Sheet.pdf', '50 KB', 1) + row(3203, 'Addendum No. 2 - Narrative.pdf', '40 KB', 1)),
  details: '<html><body><div class="project-name">Student Center Updates</div><div class="item documents"><a href="/projects/11447/files/3901/download">Invitation to Bid.pdf</a></div><div class="notes">x</div></body></html>'
};
function site(opt){
  opt = opt || {}; const calls = [], log = [];
  const f = async (u, o) => {
    o = o || {}; u = String(u); const url = new URL(u), m = (o.method || 'GET').toUpperCase(), ck = String((o.headers || {}).Cookie || '');
    calls.push({ u, m, ua: (o.headers || {})['User-Agent'], cookie: ck, body: o.body });
    if (!/(^|\.)(mrplanroom\.com|a2hplanroom\.com|rkaplanroom\.build|bargedesign\.com|files\.example-arch\.test)$/.test(url.hostname)) throw new Error('NETWORK ' + u);
    const authed = /session=auth-ok/.test(ck), p = url.pathname;
    if (p === '/robots.txt') return resp(200, ROBOTS, 'text/plain');
    if (p === '/auth/login' && m === 'GET') return resp(200, opt.captcha ? LOGIN_FORM(false, '<div class="g-recaptcha" data-sitekey="x"></div>') : LOGIN_FORM(false), null, { cookies: ['XSRF-TOKEN=xs1; path=/', 'session=anon; path=/; HttpOnly'] });
    if (p === '/auth/login' && m === 'POST') {
      const b = new URLSearchParams(o.body || ''); log.push({ token: b.get('_token'), hasUser: b.get('email') === USER, remember: b.has('remember') });
      if (!/session=anon/.test(ck) || b.get('_token') !== 'csrf-abc&1') return resp(419, 'Page expired');
      if (b.get('email') === USER && b.get('password') === PASS) { if (opt.twofa) return resp(200, '<form method="post" action="/auth/2fa"><p>Enter the verification code we sent to your phone.</p><input name="code"></form>'); return resp(302, '', null, { headers: { location: '/dashboard' }, cookies: ['session=auth-ok; path=/; HttpOnly'] }); }
      return resp(200, LOGIN_FORM(true));
    }
    if (url.hostname === 'files.example-arch.test') return resp(200, pdf('arch-' + p), 'application/pdf');
    if (!authed) return resp(302, '', null, { headers: { location: '/auth/login' } });
    if (p === '/dashboard') return resp(200, '<html><body>My projects <a href="/auth/logout">Log out</a></body></html>');
    const t = /^\/projects\/11447\/(plans|specs|addenda|details)\//.exec(p);
    if (t) { if (opt.planholder && t[1] !== 'details') return resp(200, tab(t[1], row(3001, 'A1.01 Floor Plan.pdf', '2.1 MB', 0)).replace('<table>', '<p>You must be a plan holder to download documents for this project. Register as a plan holder.</p><table>')); return resp(200, PAGES[t[1]]); }
    const d = /^\/projects\/11447\/files\/(\d+)\/download$/.exec(p);
    if (d) { const id = +d[1]; if (opt.fail === id) return resp(500, 'boom'); if (id === 3004) return resp(200, pdf('huge', 100), 'application/pdf', { headers: { 'content-length': String(30 * 1024 * 1024) } }); return resp(200, pdf('f' + id), 'application/pdf'); }
    if (url.hostname === 'files.example-arch.test') return resp(200, pdf('arch-' + p), 'application/pdf');
    return resp(404, 'not found');
  };
  return { f, calls, log };
}
function store(){ const S = {}; const fn = async (buf, type, name) => { const h = crypto.createHash('sha256').update(buf).digest('hex'); S[h] = { name, type, size: buf.length }; return { ref: 'sb:crm-files/' + h + '.pdf', hash: h, stored: true }; }; fn.S = S; return fn; }
const ENV = { PLANROOM_MR_USER: USER, PLANROOM_MR_PASS: PASS, PLANROOM_A2H_USER: USER, PLANROOM_A2H_PASS: PASS, PLANROOM_RKA_USER: USER, PLANROOM_RKA_PASS: PASS, PLANROOM_BARGE_USER: USER, PLANROOM_BARGE_PASS: PASS };
const envF = o => k => (o || ENV)[k] || '';
const JSU = 'https://www.mrplanroom.com/projects/11447/details/student-center-updates';
const ITEM = { id: 'LI-jsu', title: 'Jackson State Community College - Student Center Updates', status: 'new', plansLinks: [{ url: JSU }] };
const NOW = () => Date.parse('2026-12-08T15:00:00Z');
const deps = (F, extra) => Object.assign({ fetch: F.f, env: envF(), storeFile: store(), sleep: async () => {}, now: NOW, by: 'test' }, extra || {});

/* ── A. sorting ── */
{
  const c = x => PP.classify(x);
  ok('A1 plans / specs / addenda sections are taken', c({ name: 'A1.01 Floor Plan.pdf', section: 'Plans' }).take === 'in' && c({ name: 'Project Manual Vol 1.pdf', section: 'Specs' }).kind === 'specs' && c({ name: 'Addendum 1 - Revised Sheet A1.02.pdf', section: 'Addenda — Addendum 1' }).kind === 'addenda');
  const bf = ['00 41 00 Bid Form.pdf', 'Bid Proposal Form.docx', 'Schedule of Values.xlsx', 'Bid Bond Form.pdf', 'Contractor Prequalification Questionnaire.pdf'].map(n => c({ name: n, section: 'Specs' }));
  ok('A2 bid forms (bid / proposal form, schedule of values, bid bond form, prequal) → in, category bidform, vis staff', bf.every(x => x.take === 'in' && x.category === 'bidform' && x.vis === 'staff'), bf);
  const out = ['Plan Holders List', 'Planholders.pdf', 'Bidders List.xlsx', 'Pre-Bid Sign-In Sheet.pdf', 'Bid Submission Page', 'Upload your bid', 'Bid Tabulation.pdf'].map(n => c({ name: n, section: 'Plans' }));
  ok('A3 plan holder / bidder lists, sign-in sheets, submission / upload pages, bid tabs → out', out.every(x => x.take === 'out'), out.map(x => x.take));
  const un = [c({ name: 'Invitation to Bid.pdf', section: 'Reference' }), c({ name: 'Document 7', section: 'Reference' }), c({ name: 'scan001.pdf', section: '' })];
  ok('A4 unsure (a Reference invitation, an unnamed file) → listed, never downloaded', un.every(x => x.take === 'unsure'), un);
  ok('A5 addendum number and sheet / spec section read from names', c({ name: 'Addendum No. 2 - Narrative.pdf', section: 'Addenda' }).addendum === 2 && c({ name: 'x.pdf', section: 'Addenda — Addendum 3' }).addendum === 3 && c({ name: 'A1.01 Floor Plan.pdf', section: 'Plans' }).sheet === 'A1.01' && c({ name: '08 71 00 Door Hardware.pdf', section: 'Specs' }).sheet === 'Section 08 71 00');
  ok('A6 an addendum that is a revised bid form is still staff only', c({ name: 'Addendum 2 - Revised Bid Form.pdf', section: 'Addenda' }).vis === 'staff');
}
/* ── B. plan rooms + variable names ── */
{
  const st = PP.status(k => ({ PLANROOM_MR_USER: USER, PLANROOM_MR_PASS: PASS, PLANROOM_ACME_URL: 'https://plans.acme-repro.test/login', PLANROOM_ACME_USER: 'x' })[k] || '');
  const mr = st.find(x => x.key === 'MR'), a2h = st.find(x => x.key === 'A2H');
  ok('B1 MR and A2H built in, with their Netlify variable names; MR set, A2H not', mr && mr.set && mr.userVar === 'PLANROOM_MR_USER' && mr.passVar === 'PLANROOM_MR_PASS' && a2h && !a2h.set && a2h.userVar === 'PLANROOM_A2H_USER', st);
  const prev = process.env.PLANROOM_ACME_URL; process.env.PLANROOM_ACME_URL = 'https://plans.acme-repro.test/login';
  const st2 = PP.status(k => ({ PLANROOM_ACME_URL: 'https://plans.acme-repro.test/login', PLANROOM_ACME_USER: 'x' })[k] || '');
  const ac = st2.find(x => x.key === 'ACME'); if (prev === undefined) delete process.env.PLANROOM_ACME_URL;
  ok('B2 any other plan room: PLANROOM_<KEY>_URL / _USER / _PASS (half set = not set)', ac && !ac.set && ac.userSet && !ac.passSet && ac.urlVar === 'PLANROOM_ACME_URL', ac);
  ok('B3 status never carries a value', !JSON.stringify(st).includes(PASS) && !JSON.stringify(st).includes(USER));
  ok('B4 siteFor: mrplanroom.com → MR; a2hplanroom.com → A2H; buildingconnected → link only (patch PLANFIX2)', PP.siteFor(JSU, envF()).key === 'MR' && PP.siteFor('https://www.a2hplanroom.com/projects/1/details/x', envF()).key === 'A2H' && PP.siteFor('https://app.buildingconnected.com/x', envF()).kind === 'linkonly');
}
/* ── C. sign in + pick up ── */
let FIRST = null;
{
  const F = site(), D = deps(F);
  const r = await PP.pickup(ITEM, D); FIRST = r;
  const names = r.files.map(f => f.name);
  ok('C1 signed in with the site’s own form: CSRF token sent back, session cookie kept, "Signed in to MR Plan Room ✓"', r.state === 'ok' && /Signed in to MR Plan Room/.test(r.msg) && F.log.length === 1 && F.log[0].token === 'csrf-abc&1' && F.log[0].hasUser && !F.log[0].remember, [r.state, r.msg, F.log]);
  ok('C2 downloaded: the floor plan, the project manual, addendum 1 sheet, addendum 2 narrative, the bid form (staff only)', ['A1.01 Floor Plan.pdf', 'Project Manual Vol 1.pdf', 'Addendum 1 - Revised Sheet A1.02.pdf', 'Addendum No. 2 - Narrative.pdf', '00 41 00 Bid Form.pdf'].every(n => names.includes(n)), names);
  const bf = r.files.find(f => f.name === '00 41 00 Bid Form.pdf');
  ok('C3 the bid form is downloaded and flagged vis staff, category bidform', bf && bf.vis === 'staff' && bf.category === 'bidform' && /^sb:crm-files\//.test(bf.ref), bf);
  ok('C4 never downloaded: plan holder list, sign-in sheet, the submission page (no request for them)', !F.calls.some(c => /files\/(3002|3202|3103)\//.test(c.u)) && !names.some(n => /holder|sign-in|submission/i.test(n)), F.calls.map(c => c.u));
  ok('C5 listed "not downloaded — open in plan room": the sheet with no download link, the Reference invitation (unsure)', r.listed.some(x => x.name === 'C-101 Site Plan' && /open in plan room/.test(x.why)) && r.listed.some(x => x.name === 'Invitation to Bid.pdf') && !F.calls.some(c => /files\/3901\//.test(c.u)), r.listed);
  const a1 = r.files.find(f => /Addendum 1/.test(f.name)), a2 = r.files.find(f => /Narrative/.test(f.name)), fp = r.files.find(f => f.name === 'A1.01 Floor Plan.pdf');
  ok('C6 named by sheet / section with site and date; addenda flagged Addendum N', fp.sheet === 'A1.01' && fp.site === 'MR Plan Room (Memphis Reprographics)' && /^2026-12-08/.test(fp.at) && a1.addendum === 1 && /^Addendum 1/.test(a1.label) && a2.addendum === 2 && fp.kind === 'plans', [fp, a1.label, a2.addendum]);
  ok('C7 every request carries our user agent; downloads only with the signed-in session cookie', F.calls.every(c => /PublicBidReader/.test(c.ua)) && F.calls.filter(c => /\/download$/.test(c.u)).every(c => /session=auth-ok/.test(c.cookie)));
  const big = r.files.find(f => /Huge/.test(f.name));
  ok('C8 a file over 25 MB: kept as a link only ("open in plan room"), not stored', big && big.linkOnly && !big.ref && /25 MB/.test(big.why), big);
  ok('C9 robots.txt Crawl-delay 5 is obeyed (the pause between requests became 5 s)', D.sessions.MR.pauseMs === 5000, D.sessions.MR.pauseMs);
  ok('C10 nothing was submitted: the only POST is the sign-in', F.calls.filter(c => c.m === 'POST').length === 1 && F.calls.filter(c => c.m === 'POST')[0].u.endsWith('/auth/login'));
}
/* ── D. no duplicates ── */
{
  const F = site(), D = deps(F, { have: FIRST.files });
  const r = await PP.pickup(ITEM, D);
  ok('D1 the same project again: nothing new, nothing downloaded twice', r.files.length === 0 && r.dups >= 5 && !F.calls.some(c => /\/download$/.test(c.u)), [r.files.map(f => f.name), r.dups]);
  const F2 = site({ sameAs3001: true }), D2 = deps(F2, { have: FIRST.files.filter(f => f.name !== 'A1.01 Floor Plan.pdf' && !/Narrative/.test(f.name)).concat([Object.assign({}, FIRST.files.find(f => f.name === 'A1.01 Floor Plan.pdf'), { remote: 'other', name: 'Floor plan copy.pdf' })]) });
  const r2 = await PP.pickup(ITEM, D2);
  ok('D2 the same file under another name (same SHA-256) is not stored twice; a new addendum file is', !r2.files.some(f => f.name === 'A1.01 Floor Plan.pdf') && r2.files.some(f => /Narrative/.test(f.name)), r2.files.map(f => f.name));
}
/* ── E. stops ── */
{
  const F = site(), r = await PP.pickup(ITEM, deps(F, { env: envF({}) }));
  ok('E1 no login on Netlify → "Needs login — add PLANROOM_MR_USER and PLANROOM_MR_PASS", and not one request', r.state === 'needs-login' && /PLANROOM_MR_USER/.test(r.msg) && /PLANROOM_MR_PASS/.test(r.msg) && F.calls.length === 0, [r, F.calls.length]);
  const F2 = site(), r2 = await PP.pickup(ITEM, deps(F2, { env: envF(Object.assign({}, ENV, { PLANROOM_MR_PASS: BAD })) }));
  ok('E2 a wrong login → "did not accept the sign-in — check PLANROOM_MR_USER / PLANROOM_MR_PASS"; no project page opened; the password is in no message', r2.state === 'badlogin' && /PLANROOM_MR_USER/.test(r2.msg) && !F2.calls.some(c => /\/projects\//.test(c.u)) && !JSON.stringify(r2).includes(BAD) && !JSON.stringify(r2).includes(USER), r2);
  const F3 = site({ captcha: true }), r3 = await PP.pickup({ id: 'x', plansLinks: [{ url: 'https://www.a2hplanroom.com/projects/11447/details/x' }] }, deps(F3));
  ok('E3 a captcha at sign-in → "Captcha — needs a person", nothing posted', r3.state === 'captcha' && /needs a person/.test(r3.msg) && !F3.calls.some(c => c.m === 'POST'), r3);
  const F4 = site({ twofa: true }), r4 = await PP.pickup({ id: 'x', plansLinks: [{ url: 'https://bidding.bargedesign.com/projects/11447/details/x' }] }, deps(F4));
  ok('E4 a two-step code → "needs a person", stopped', r4.state === 'twofa' && /needs a person/.test(r4.msg) && !F4.calls.some(c => /\/projects\//.test(c.u)), r4);
  const F5 = site({ planholder: true }), r5 = await PP.pickup({ id: 'x', plansLinks: [{ url: 'https://www.rkaplanroom.build/projects/11447/details/x' }] }, deps(F5));
  ok('E5 plan holders only → stopped, an Owner’s note "Register GrayCo as plan holder on RKA Plan Room?", nothing registered', r5.state === 'planholder' && r5.ownerNote && /Register GrayCo as plan holder on RKA Plan Room\?/.test(r5.ownerNote.text) && F5.calls.filter(c => c.m === 'POST').length === 1 && !F5.calls.some(c => /register|plan-holders/.test(c.u) && c.m === 'POST'), r5);
  const F6 = site({ fail: 3101 }), r6 = await PP.pickup(ITEM, deps(F6));
  const after = F6.calls.findIndex(c => /files\/3101\//.test(c.u));
  ok('E6 a failed download → stopped right there (no more requests), "the next run tries again"', r6.state === 'error' && /next run/.test(r6.msg) && after === F6.calls.length - 1, [r6.state, r6.msg, F6.calls.slice(after).map(c => c.u)]);
}
/* ── F. forwarded e-mails ── */
{
  const items = [ITEM, { id: 'LI-fs3', title: 'Bartlett Fire Station 3', status: 'new' }, { id: 'LI-fs4', title: 'Bartlett Fire Station 4', status: 'new' }];
  const mail = { subject: 'Fwd: Addendum 3 issued - Student Center Updates', text: 'Addendum No. 3 has been issued and is now available.', from: { email: 'office@grayco-cs.com' },
    html: '<p>Addendum No. 3 has been issued.</p><a href="https://www.mrplanroom.com/projects/11447/files/3301/download">Download Addendum 3 Drawings</a> <a href="https://www.mrplanroom.com/projects/11447/files/3302/download">Plan Holders List</a> <a href="https://files.example-arch.test/x/Addendum-3-Specs.pdf">Addendum 3 Specs</a> <a href="https://www.mrplanroom.com/projects/11447/details/student-center-updates">View project</a> <a href="https://www.mrplanroom.com/unsubscribe">Unsubscribe</a>' };
  ok('F1 a plan-room e-mail is recognized; its plan links found (no unsubscribe)', PP.isPlanMail(mail) && PP.mailLinks(mail).length === 4 && !PP.mailLinks(mail).some(l => /unsubscribe/.test(l.url)), PP.mailLinks(mail));
  const ref = PP.refOf(mail), m = PP.matchLead(items, ref);
  ok('F2 matched by the plan room project # (11447) → the Jackson State lead', m.item && m.item.id === 'LI-jsu' && /11447/.test(m.how), m);
  const F = site(), D = deps(F, { have: [] });
  const r = await PP.fromMail({ subject: mail.subject, text: mail.text, html: mail.html.replace(/<a href="https:\/\/www\.mrplanroom\.com\/projects\/11447\/details[^<]*<\/a>/, '') }, ITEM, D);
  ok('F3 the addendum link needed a sign-in → signed in with GrayCo’s login, downloaded; the public addendum specs too; the plan holder list not', r.files.some(f => /Addendum 3 Drawings/.test(f.name) && f.addendum === 3 && f.via === 'e-mail') && r.files.some(f => /Addendum-3-Specs/.test(f.name)) && !F.calls.some(c => /3302/.test(c.u)) && F.log.length === 1, [r.files.map(f => f.name), r.state, r.msg]);
  const q = PP.matchLead(items, PP.refOf({ subject: 'Plans available: Bartlett Fire Station', text: '', html: '' }));
  ok('F4 unsure (two Bartlett fire stations) → no match, the candidates for a question', !q.item && q.candidates.length === 2, q);
  const n = PP.matchLead(items, PP.refOf({ subject: 'Plans available: Some Other Library', text: '', html: '' }));
  ok('F5 nothing close → no guess', !n.item && n.candidates.length === 0, n);
  const F2 = site(), r2 = await PP.fromMail({ subject: 'Addendum 3 issued', html: '<a href="https://www.mrplanroom.com/projects/11447/files/3301/download">Download Addendum 3 Drawings</a>' }, ITEM, deps(F2, { env: envF({}) }));
  ok('F6 a sign-in link with no login on Netlify → listed "needs a sign-in" + the variable names, nothing stored', r2.files.length === 0 && r2.state === 'needs-login' && /PLANROOM_MR_USER/.test(r2.msg), r2);
}
/* ── G. bid-inbox.js end to end ── */
{
  Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test', ANTHROPIC_API_KEY: '', PLANS_FETCH: '0', BID_PORTAL_DRAFTS: '0', BID_ALERTS_OFF: '1', LEAD_HOLD: '0', URL: '', DEPLOY_PRIME_URL: '' }, ENV);
  const logs = []; const cl = console.log, ce = console.error, cw = console.warn;
  console.log = (...a) => { logs.push(a.join(' ')); cl(...a); }; console.error = (...a) => { logs.push(a.join(' ')); ce(...a); }; console.warn = (...a) => { logs.push(a.join(' ')); cw(...a); };
  const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
  const T = { gc_lead_inbox_kv: {}, gc_kv: {} }, sent = [];
  const put = (tb, k, v) => { T[tb][k] = { key: k, value: v, updated_at: new Date(Date.now() + Math.random() * 1000).toISOString() }; };
  const F = site();
  const jsr = (st, v) => resp(st, JSON.stringify(v), 'application/json');
  globalThis.fetch = async (u, o) => {
    o = o || {}; const m = (o.method || 'GET').toUpperCase(); u = String(u);
    if (/api\.resend\.com|api\.twilio\.com|api\.anthropic\.com/.test(u)) { sent.push(u); return jsr(500, {}); }
    const mm = /^https:\/\/sb\.test\/rest\/v1\/([a-z_]+)(?:\?(.*))?$/.exec(u);
    if (mm) {
      const tb = mm[1], q = new URLSearchParams(mm[2] || '');
      if (!T[tb]) return jsr(200, []);
      if (m === 'GET') { const k = q.get('key') || ''; if (/^eq\./.test(k)) { const r = T[tb][k.slice(3)]; return jsr(200, r ? [r] : []); } return jsr(200, []); }
      if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => put(tb, x.key, x.value)); return jsr(201, ''); }
      if (m === 'PATCH') { const k = (q.get('key') || '').slice(3), at = (q.get('updated_at') || '').slice(3); const r = T[tb][k]; if (!r || r.updated_at !== at) return jsr(200, []); const b = JSON.parse(o.body); put(tb, k, b.value); return jsr(200, [T[tb][k]]); }
    }
    if (/sb\.test/.test(u)) return jsr(200, []);
    return F.f(u, o);
  };
  BI._fetch = F.f; BI._sleep = async () => {}; BI._storeFile = store(); BI._now = NOW;
  BI._test.resetKvTable();
  const kv = k => { const r = T.gc_lead_inbox_kv[k]; return r ? r.value : null; };
  put('gc_lead_inbox_kv', 'gc_lead_inbox', [Object.assign({}, ITEM, { rev: 1, bidDue: '2026-12-16', pmEmail: 'pm-assigned@grayco-cs.com', receivedAt: '2026-12-01T10:00:00Z' }),
    { id: 'LI-past', title: 'Old Gym Roof', status: 'new', bidDue: '2026-12-01', plansLinks: [{ url: 'https://www.mrplanroom.com/projects/11001/details/old' }] },
    { id: 'LI-bc', title: 'Some BuildingConnected job', status: 'new', bidDue: '2026-12-20', plansLinks: [{ url: 'https://app.buildingconnected.com/projects/1' }] }]);
  let WHO = { ok: true, email: 'owner1@grayco-cs.com', name: 'Owner One', admin: true, role: 'admin' };
  BI._test.staffAuth = async () => WHO;
  const call = async (method, q, body) => { const r = await BI.handler({ httpMethod: method, queryStringParameters: Object.assign({ planpick: '1' }, q || {}), headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer x' }, body: body ? JSON.stringify(body) : '' }); return { code: r.statusCode, j: JSON.parse(r.body || '{}'), raw: r.body }; };
  const g0 = await call('GET', { id: 'LI-jsu' });
  ok('G1 GET before any check: the plan room, its variable names, login set, no files; an Owner may check', g0.code === 200 && g0.j.site && g0.j.site.key === 'MR' && g0.j.site.set === true && g0.j.site.userVar === 'PLANROOM_MR_USER' && g0.j.files.length === 0 && g0.j.canCheck, g0.j);
  const c1 = await call('POST', {}, { op: 'check', id: 'LI-jsu' });
  const st = kv('gc_planpick'), fl = kv(BI._test.ppKey('LI-jsu')), it = (kv('gc_lead_inbox') || [])[0];
  ok('G2 🔄 Check for new plans (inline here): files stored on the lead, status "Signed in to MR Plan Room ✓", a summary on the item', c1.code === 200 && fl && fl.files.length >= 5 && st.leads['LI-jsu'].state === 'ok' && /Signed in to MR Plan Room/.test(st.leads['LI-jsu'].msg) && it.planPick && it.planPick.n >= 5 && it.planPick.forms === 1, [c1, st && st.leads]);
  const own = await call('GET', { id: 'LI-jsu' });
  ok('G3 an Owner sees the plans AND the 🔒 bid form', own.j.files.some(f => f.category === 'bidform' && f.vis === 'staff') && own.j.files.some(f => f.kind === 'plans') && own.j.hidden === 0, own.j.files.map(f => f.name));
  WHO = { ok: true, email: 'pm-assigned@grayco-cs.com', name: 'PM A', admin: false, office: false, role: 'staff' };
  const pa = await call('GET', { id: 'LI-jsu' });
  ok('G4 the PM assigned to this lead sees the bid form', pa.j.files.some(f => f.category === 'bidform'), pa.j.files.map(f => f.name));
  WHO = { ok: true, email: 'pm-other@grayco-cs.com', name: 'PM B', admin: false, office: false, role: 'staff' };
  const pb = await call('GET', { id: 'LI-jsu' });
  ok('G5 a PM NOT assigned to it does not (only the plans), and may not check', !pb.j.files.some(f => f.category === 'bidform' || f.vis === 'staff') && pb.j.files.length > 0 && pb.j.hidden === 1 && !pb.j.canCheck, [pb.j.files.map(f => f.name), pb.j.hidden]);
  const pc = await call('POST', {}, { op: 'check', id: 'LI-jsu' });
  ok('G6 … and his 🔄 is refused (403)', pc.code === 403, pc);
  /* the sub side: the sub portal's plan list and the bid portal copy never carry a staff-only file */
  const SV = require(path.join(BUILD, 'netlify/functions/_lib/subvis.js'));
  const SPh = require(path.join(BUILD, 'netlify/functions/subportal.js'))._hub;
  const subItems = SPh.subPlans([{ name: 'A1.01 Floor Plan.pdf', fileRef: 'staff/plans/x/a.pdf' }, { name: '00 41 00 Bid Form.pdf', fileRef: 'staff/plans/x/b.pdf', vis: 'staff', category: 'bidform' }, { name: 'Bid Form 2.pdf', fileRef: 'staff/plans/x/c.pdf', subsVisible: true, category: 'bidform' }], { plans: [] });
  ok('G7 the sub view never returns a bid form (vis staff / category bidform — even if someone ticked "subs see it")', subItems.length === 1 && subItems[0].name === 'A1.01 Floor Plan.pdf' && SV.visible({ name: 'x', vis: 'staff', subsVisible: true }, 'plan') === false, subItems);
  const bpSrc = require('fs').readFileSync(path.join(BUILD, 'netlify/functions/_lib/bid-portal.js'), 'utf8');
  ok('G8 the bid portal copy from the Lead Inbox skips staff-only files', /f\.vis === 'staff' \|\| String\(f\.category \|\| ''\)\.toLowerCase\(\) === 'bidform'\) continue;/.test(bpSrc));
  /* the admin page: names only */
  WHO = { ok: true, email: 'owner1@grayco-cs.com', name: 'Owner One', admin: true, role: 'admin' };
  const ad = await call('GET', { admin: '1' });
  ok('G9 ⚙ Plan rooms: every plan room with its variable NAMES and set / not set — no value anywhere in the answer', ad.code === 200 && ad.j.sites.some(x => x.key === 'MR' && x.set && x.passVar === 'PLANROOM_MR_PASS') && !ad.raw.includes(PASS) && !ad.raw.includes(USER), ad.j.sites);
  /* a forwarded e-mail with an unsure lead → a question; answering it fetches the plans */
  put('gc_lead_inbox_kv', 'gc_lead_inbox', (kv('gc_lead_inbox') || []).concat([{ id: 'LI-fs3', title: 'Bartlett Fire Station 3', status: 'new' }, { id: 'LI-fs4', title: 'Bartlett Fire Station 4', status: 'new' }]));
  const mq = await BI._test.planPickMail({ subject: 'Plans available: Bartlett Fire Station', text: 'Plans are now available. Download documents below.', html: '<a href="https://files.example-arch.test/fs/Fire-Station-Drawings.pdf">Download Drawings</a>', from: { email: 'x@example.test' } }, []);
  const qs1 = arr0(kv('gc_planpick').questions);
  ok('G10 an unsure plan e-mail → a question with both fire stations, nothing fetched yet', mq && mq.question && qs1.length === 1 && qs1[0].candidates.length === 2 && !kv(BI._test.ppKey('LI-fs3')), [mq, qs1]);
  WHO = { ok: true, email: 'office@grayco-cs.com', name: 'Office', admin: false, office: true, role: 'staff' };
  const an = await call('POST', {}, { op: 'answer', qid: qs1[0].id, itemId: 'LI-fs4' });
  ok('G11 the office picks Fire Station 4 → its drawings are fetched onto that lead; the question is closed', an.code === 200 && an.j.added === 1 && kv(BI._test.ppKey('LI-fs4')).files[0].name === 'Fire-Station-Drawings.pdf' && kv('gc_planpick').questions[0].state === 'answered', an.j);
  const mm2 = await BI._test.planPickMail({ subject: 'Addendum 3 issued - Student Center Updates', text: 'Addendum 3 has been issued.', html: '<a href="https://www.mrplanroom.com/projects/11447/files/3301/download">Download Addendum 3 Drawings</a> <a href="https://www.mrplanroom.com/projects/11447/plans/student-center-updates">Plans</a>' }, []);
  ok('G12 a plan e-mail for a known project # → straight onto that lead (Addendum 3 added)', mm2 && mm2.itemId === 'LI-jsu' && kv(BI._test.ppKey('LI-jsu')).files.some(f => f.addendum === 3), mm2);
  /* the nightly run: only open bids whose bid date has not passed and whose plan room has a login */
  const before = F.calls.length;
  const ni = await BI._test.planPickNightly({ budgetMs: 60000 });
  const urls = F.calls.slice(before).map(c => c.u);
  ok('G13 nightly: the open Jackson State bid is checked; the bid that closed 12/1 and the BuildingConnected one are not', ni.open === 1 && ni.checked === 1 && !urls.some(u => /11001|buildingconnected/.test(u)), [ni, urls.slice(0, 5)]);
  const PS = require(path.join(BUILD, 'netlify/functions/planpick-scheduled.js'));
  PS._now = () => Date.parse('2026-12-08T20:41:00Z'); const s1 = JSON.parse((await PS.handler()).body);
  PS._now = () => Date.parse('2026-12-08T10:15:00Z'); const s0 = JSON.parse((await PS.handler()).body);   /* 4:15 AM CST */
  PS._now = () => Date.parse('2026-12-08T11:15:00Z'); const s2 = JSON.parse((await PS.handler()).body);   /* 5:15 AM CST */
  PS._now = () => Date.parse('2026-07-08T11:15:00Z'); const s3 = JSON.parse((await PS.handler()).body);   /* 6:15 AM CDT */
  ok('G14 the schedule acts only at about 5:15 AM Central (11:15 UTC in December, 10:15 UTC in summer)', /not 5 AM/.test(s1.skipped) && /not 5 AM/.test(s0.skipped) && /not 5 AM/.test(s3.skipped) && s2.ok && s2.report && s2.report.open === 1, [s1, s0, s2, s3]);
  process.env.PLANPICK_OFF = '1'; const off = await BI._test.planPickNightly({}); delete process.env.PLANPICK_OFF;
  ok('G15 PLANPICK_OFF=1 turns it off', off.off === true);
  /* secrets */
  const allKv = JSON.stringify(T);
  ok('G16 the login is never stored, logged or sent anywhere but the plan room’s sign-in form', !allKv.includes(PASS) && !allKv.includes(USER) && !logs.join('\n').includes(PASS) && !logs.join('\n').includes(USER) && F.calls.filter(c => (c.body || '').includes(encodeURIComponent(PASS))).every(c => /\/auth\/login$/.test(c.u) && c.m === 'POST'), 'leak');
  ok('G17 nothing went to anyone (no e-mail / text / AI)', sent.length === 0, sent);
  console.log = cl; console.error = ce; console.warn = cw;
}
function arr0(v){ return Array.isArray(v) ? v : []; }

const pass = R.filter(Boolean).length; console.log('\n' + pass + ' / ' + R.length + ' passed');
process.exit(pass === R.length ? 0 : 1);
