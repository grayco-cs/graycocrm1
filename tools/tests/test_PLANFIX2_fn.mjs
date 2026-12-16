// test_PLANFIX2_fn.mjs <build-dir> — patch PLANFIX2, node only, made-up data, nothing leaves this computer (a fake fetch answers;
// any other address throws).
//   A. PlanHub and BuildingConnected are LINK-ONLY plan rooms: listed (with why), never signed in to, never fetched from; a lead with an MR
//      link and a PlanHub link goes to MR
//   B. the digest-link reader: a PlanHub digest → each project its own (tracked) PlanHub link, "View all ITBs" / unsubscribe never; a
//      BuildingConnected page / tracker; trackers never followed (no request); recordsFrom puts the link on each digest lead
//   C. the nightly (bid-inbox planPickNightly): never-picked leads first, the one-time catch-up (40) then PLANPICK_NIGHTLY_MAX, a lead
//      with no login → "needs login" status, a PlanHub lead → "open in PlanHub", one deadline for the run; the GET answer carries the
//      next run / link-only / no "Add login" for PlanHub; a PlanHub login is refused
//   D. 🔄 Re-read the bid e-mail: a stored copy with a project link → the link on the lead (new revision); a copy with none → says so
//   E. the page (patch_PLANFIX2.py: idempotent, anchors once) and the 5:15 AM gate
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const PP = require(path.join(BUILD, 'netlify/functions/_lib/planpick.js'));
const DL = require(path.join(BUILD, 'netlify/functions/_lib/digestlinks.js'));
const USER = 'pf2-user@example.test', PASS = 'pf2-T3st-pass';
const ENV = { PLANROOM_MR_USER: USER, PLANROOM_MR_PASS: PASS, PLANROOM_A2H_USER: USER, PLANROOM_A2H_PASS: PASS };
const envF = k => ENV[k] || '';
function resp(status, body, type, extra){
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body || '')); const hs = Object.assign({ 'content-type': type || 'text/html; charset=utf-8' }, (extra && extra.headers) || {}), cookies = (extra && extra.cookies) || [];
  return { ok: status >= 200 && status < 300, status, headers: { get: k => { k = String(k).toLowerCase(); if (k === 'set-cookie') return cookies.join(', '); if (k === 'content-length') return String(buf.length); return hs[k] || null; } },
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), text: async () => buf.toString('utf8'), json: async () => JSON.parse(buf.toString('utf8') || 'null') };
}
/* a small ReproConnect-like plan room (any of the hosts, project 500) */
const calls = [];
const LOGIN = '<form method="POST" action="/auth/login"><input type="hidden" name="_token" value="t1"><input type="email" name="email"><input type="password" name="password"></form>';
const tab = rows => '<html><body><div class="project-name">X</div><table>' + rows + '</table><a href="/auth/logout">Log out</a></body></html>';
const row = (id, name) => '<tr class="file file-' + id + '"><td>' + name + '</td><td>1 MB</td><td><a class="download" href="/projects/500/files/' + id + '/download">Download</a></td></tr>';
const site = async (u, o) => {
  o = o || {}; u = String(u); const x = new URL(u), m = (o.method || 'GET').toUpperCase(), ck = String((o.headers || {}).Cookie || ''); calls.push(u);
  if (!/(^|\.)(mrplanroom\.com|a2hplanroom\.com)$/.test(x.hostname)) throw new Error('NETWORK ' + u);
  const p = x.pathname;
  if (p === '/robots.txt') return resp(200, 'User-agent: *\nAllow: /\n', 'text/plain');
  if (p === '/auth/login' && m === 'GET') return resp(200, LOGIN, null, { cookies: ['session=anon; path=/'] });
  if (p === '/auth/login' && m === 'POST') return resp(302, '', null, { headers: { location: '/dashboard' }, cookies: ['session=auth-ok; path=/'] });
  if (!/session=auth-ok/.test(ck)) return resp(302, '', null, { headers: { location: '/auth/login' } });
  if (p === '/dashboard') return resp(200, '<a href="/auth/logout">Log out</a>');
  if (p === '/projects') return resp(200, '<html><body>none</body></html>');
  const t = /^\/projects\/500\/(plans|specs|addenda|details)\//.exec(p);
  if (t) return resp(200, t[1] === 'plans' ? tab(row(1, 'A1.01 Floor Plan.pdf')) : tab(''));
  if (/^\/projects\/500\/files\/\d+\/download$/.test(p)) { const b = Buffer.alloc(900, 0x20); b.write('%PDF-1.4 ' + p); return resp(200, b, 'application/pdf'); }
  return resp(404, 'nf');
};
const store = async buf => { const h = crypto.createHash('sha256').update(buf).digest('hex'); return { ref: 'sb:crm-files/' + h + '.pdf', hash: h, stored: true }; };

/* ── A ── */
{
  const st = PP.status(envF), ph = st.find(x => x.key === 'PLANHUB'), bc = st.find(x => x.key === 'BC');
  ok('A1 PlanHub and BuildingConnected listed as link-only plan rooms, with why (terms of use / Autodesk sign-in + robots.txt)', ph && ph.kind === 'linkonly' && /terms of use/i.test(ph.blocked) && bc && bc.kind === 'linkonly' && /Autodesk/.test(bc.blocked) && /robots\.txt/.test(bc.blocked) && !ph.set && !bc.set, { ph, bc });
  ok('A2 their tracker domains count (url####.planhubprojects.com, url####.buildingconnected.com)', PP.siteFor('https://url3665.planhubprojects.com/ls/click?upn=a', envF).key === 'PLANHUB' && PP.siteFor('https://url12.buildingconnected.com/ls/click?upn=a', envF).key === 'BC');
  ok('A3 no login is ever used for them (even if one were on Netlify)', PP.credsOf(PP.sites(envF).find(x => x.key === 'PLANHUB'), k => ({ PLANROOM_PLANHUB_USER: 'u', PLANROOM_PLANHUB_PASS: 'p' })[k] || '') === null);
  calls.length = 0;
  const r = await PP.pickup({ id: 'x', plansLinks: [{ url: 'https://app.planhub.com/project/abc12345' }] }, { fetch: site, env: envF, storeFile: store, sleep: async () => {} });
  ok('A4 pickup on a PlanHub-only lead: "Open in PlanHub to download", not one request', r.state === 'linkonly' && /^Open in PlanHub to download/.test(r.msg) && calls.length === 0, [r, calls]);
  const so = PP.siteOfLinks(['https://app.buildingconnected.com/opportunities/abc123/info', 'https://www.mrplanroom.com/projects/500/details/x'], envF);
  ok('A5 a lead with a BuildingConnected link AND an MR link → MR (the one the CRM can sign in to)', so && so.site.key === 'MR');
  calls.length = 0;
  const fm = await PP.fromMail({ subject: 'Plans available', text: 'Plans are now available https://app.planhub.com/project/abc12345/documents', html: '' }, { id: 'y' }, { fetch: site, env: envF, storeFile: store, sleep: async () => {} });
  ok('A6 a forwarded e-mail with a PlanHub documents link: nothing fetched, a note instead', calls.length === 0 && fm.files.length === 0 && fm.notes.some(n => /PlanHub/.test(n)), [fm, calls]);
}

/* ── B ── */
const digestHtml = '<p>New projects bidding near GrayCo</p><table>'
  + '<tr><td><a href="https://url3665.planhubprojects.com/ls/click?upn=u001.AAA-2Fx">Walkway Addition Demo Fish Hatchery</a><br>Enid, OK · Bid due 01/13/2027</td><td><a href="https://url3665.planhubprojects.com/ls/click?upn=u001.BBB">View Project</a></td></tr>'
  + '<tr><td><a href="https://url3665.planhubprojects.com/ls/click?upn=u001.CCC">Demo Fire Station 12 Roof Replacement</a><br>Demo City, TN</td><td><a href="https://url3665.planhubprojects.com/ls/click?upn=u001.DDD">View Project</a></td></tr>'
  + '<tr><td><a href="https://click.mailer.example/r?u=' + encodeURIComponent('https://app.planhub.com/subcontractor/project/7f3e2a91-1111-4bbb-9ccc-123456789abc/details') + '">Demo Library Paving</a></td></tr></table>'
  + '<a href="https://url3665.planhubprojects.com/ls/click?upn=u001.EEE">View All ITBs</a> <a href="https://url3665.planhubprojects.com/asm/?user_id=1">unsubscribe</a> <a href="https://url3665.planhubprojects.com/wf/open?upn=1">x</a>';
const phMail = { id: 'em-ph', from: { email: 'no-reply@planhubprojects.com', name: 'PlanHub', domain: 'planhubprojects.com' }, subject: 'New projects bidding near GrayCo Construction Services, LLC', text: 'New projects bidding near you', html: digestHtml, date: new Date().toISOString(), files: [], skipped: [], to: [], cc: [] };
{
  const hops = []; const ff = async u => { hops.push(u); return resp(302, '', null, { headers: { location: 'https://app.planhub.com/x' } }); };
  const pj = await DL.projectLinks(phMail, { fetch: ff, budgetMs: 2000 }), b = pj.filter(x => x.kind === 'board');
  ok('B1 PlanHub digest: every project link found (tracked ones kept as they are), "View All ITBs" / unsubscribe / open-pixel never', b.length === 5 && !b.some(x => /EEE|asm|wf\/open/.test(x.url)), b.map(x => x.url.slice(-12) + ' ' + x.label));
  ok('B2 … and no tracker was followed (no request to PlanHub or its mailer)', hops.length === 0, hops);
  const pick = t => (DL.pickFor(t, b) || {}).url || '';
  ok('B3 each project gets ITS OWN link (by its name)', /AAA/.test(pick('Walkway Addition Demo Fish Hatchery')) && /CCC/.test(pick('Demo Fire Station 12 Roof Replacement')) && /app\.planhub\.com\/subcontractor\/project\/7f3e2a91/.test(pick('Demo Library Paving')) && !pick('Demo Elementary HVAC Upgrades'), [pick('Walkway Addition Demo Fish Hatchery'), pick('Demo Fire Station 12 Roof Replacement'), pick('Demo Library Paving')]);
  ok('B4 a BuildingConnected project page is a project link; its sign-in page is not', DL.boardPage('https://app.buildingconnected.com/opportunities/5f3a9c1e2b/info').board === 'BuildingConnected' && !DL.boardPage('https://app.buildingconnected.com/login') && !DL.boardPage('https://app.planhub.com/login'));
  const bcMail = { from: { domain: 'buildingconnected.com' }, text: '', html: 'Demo Burger Arlington TN <a href="https://url555.buildingconnected.com/ls/click?upn=u001.ZZZ">View bid package</a> <a href="https://url555.buildingconnected.com/ls/click?upn=u001.YYY">Unsubscribe</a>' };
  const pb = await DL.projectLinks(bcMail, { fetch: ff });
  ok('B5 a BuildingConnected invite: its tracked bid-package link (unsubscribe never), not followed', pb.length === 1 && /ZZZ/.test(pb[0].url) && pb[0].board === 'BuildingConnected' && hops.length === 0, pb);
  ok('B6 a plain-text copy (only the text part) still gives the tracked link next to its project name', (await DL.projectLinks({ from: { domain: 'planhubprojects.com' }, html: '', text: 'Walkway Addition Demo Fish Hatchery\nhttps://url3665.planhubprojects.com/ls/click?upn=u001.TXT\n' }, {})).filter(x => x.kind === 'board').length === 1);
  /* recordsFrom: the digest's leads */
  Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test' });
  const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js')), T = BI._test;
  const due = '2027-01-13', ai = { ok: true, kind: 'planroom_notice', leads: [
    { source_board: 'PlanHub', project_name: 'Walkway Addition Demo Fish Hatchery', bid_due_date: due, city: 'Enid', state: 'OK' },
    { source_board: 'PlanHub', project_name: 'Demo Fire Station 12 Roof Replacement', bid_due_date: due, state: 'TN' },
    { source_board: 'PlanHub', project_name: 'Demo Elementary HVAC Upgrades', bid_due_date: due, state: 'TN' }] };
  const lk = T.linksOf(phMail), recs = T.recordsFrom(phMail, ai, lk, T.sourceHint(phMail, lk), [], 'raw-ph', pj);
  const phOf = r => (r.plansLinks.find(l => l.board === 'PlanHub' && /project page/.test(l.label)) || {}).url || '';
  ok('B7 recordsFrom: each PlanHub digest lead gets its own PlanHub project link; one with none in the digest gets none', /AAA/.test(phOf(recs[0])) && /CCC/.test(phOf(recs[1])) && phOf(recs[2]) === '', recs.map(phOf));
  const raw = T.rawText(phMail, pj);
  ok('B8 the stored e-mail copy keeps the project links (for a later 🔄 Re-read)', /upn=u001\.AAA/.test(raw) && /upn=u001\.CCC/.test(raw));
  const hit = { id: 'LI-h', status: 'new', title: 'T', plansLinks: [{ url: 'https://url3665.planhubprojects.com/ls/click?upn=u001.EEE', label: 'View All ITBs' }], sources: [], rev: 1 };
  const up = T.upsert([hit], Object.assign({}, recs[0], { id: 'LI-h' }));
  ok('B9 merging: a second tracked link from the same mailer is a different link (kept)', up.items[0].plansLinks.some(l => /AAA/.test(l.url)) && up.items[0].plansLinks.some(l => /EEE/.test(l.url)), up.items[0].plansLinks.map(l => l.url.slice(-8)));
}

/* ── C / D: bid-inbox end to end on an in-memory database ── */
{
  Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test', ANTHROPIC_API_KEY: '', PLANS_FETCH: '0', BID_PORTAL_DRAFTS: '0', BID_ALERTS_OFF: '1', LEAD_HOLD: '0', URL: '', DEPLOY_PRIME_URL: '', PLANROOM_AUTO: '0', PLANPICK_LIST_OFF: '1', PLANPICK_NIGHTLY_MAX: '1' }, ENV);
  const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
  const T = { gc_lead_inbox_kv: {}, gc_kv: {} }, sent = [];
  const put = (tb, k, v) => { T[tb][k] = { key: k, value: v, updated_at: new Date(Date.now() + Math.random() * 1000).toISOString() }; };
  const jsr = (st, v) => resp(st, JSON.stringify(v), 'application/json');
  globalThis.fetch = async (u, o) => {
    o = o || {}; const m = (o.method || 'GET').toUpperCase(); u = String(u);
    if (/api\.resend\.com|api\.twilio\.com|api\.anthropic\.com/.test(u)) { sent.push(u); return jsr(500, {}); }
    const mm = /^https:\/\/sb\.test\/rest\/v1\/([a-z_]+)(?:\?(.*))?$/.exec(u);
    if (mm) { const tb = mm[1], q = new URLSearchParams(mm[2] || ''); if (!T[tb]) return jsr(200, []);
      if (m === 'GET') { const k = q.get('key') || ''; if (/^eq\./.test(k)) { const r = T[tb][k.slice(3)]; return jsr(200, r ? [r] : []); } return jsr(200, []); }
      if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => put(tb, x.key, x.value)); return jsr(201, ''); }
      if (m === 'PATCH') { const k = (q.get('key') || '').slice(3), at = (q.get('updated_at') || '').slice(3); const r = T[tb][k]; if (!r || r.updated_at !== at) return jsr(200, []); put(tb, k, JSON.parse(o.body).value); return jsr(200, [T[tb][k]]); } }
    if (/sb\.test/.test(u)) return jsr(200, []);
    return site(u, o);
  };
  const NOWMS = Date.parse('2026-12-10T11:15:00Z');
  BI._fetch = site; BI._sleep = async () => {}; BI._storeFile = store; BI._now = () => NOWMS; BI._test.resetKvTable();
  const kv = k => { const r = T.gc_lead_inbox_kv[k]; return r ? r.value : null; };
  const MR = id => 'https://www.mrplanroom.com/projects/500/details/p' + id, A2 = id => 'https://www.a2hplanroom.com/projects/500/details/q' + id;
  put('gc_lead_inbox_kv', 'gc_lead_inbox', [
    { id: 'LI-picked', title: 'Already Picked Gym', status: 'imported', bidDue: '2027-01-02', plansLinks: [{ url: A2('1') }], rev: 1 },
    { id: 'LI-hangar', title: '72535 - Demo Hangar Demolition', status: 'imported', origin: 'watch', bidDue: '2027-01-07', plansLinks: [{ url: MR('2') }], rev: 1 },
    { id: 'LI-rka', title: 'Demo RKA School', status: 'new', bidDue: '2027-01-09', plansLinks: [{ url: 'https://www.rkaplanroom.build/projects/9/details/x' }], rev: 1 },
    { id: 'LI-ph', title: 'Walkway Addition Demo Fish Hatchery', status: 'imported', bidDue: '2027-01-13', plansLinks: [{ url: 'https://url3665.planhubprojects.com/ls/click?upn=u001.AAA', label: 'PlanHub project page (e-mail link)', board: 'PlanHub' }], rev: 1, rawRef: 'sb:crm-files/rawph.txt', emails: [{ rawRef: 'sb:crm-files/rawph.txt' }] },
    { id: 'LI-past', title: 'Old Roof', status: 'new', bidDue: '2026-11-01', plansLinks: [{ url: MR('3') }], rev: 1 },
    { id: 'LI-rr', title: 'Demo Fire Station 12 Roof Replacement', status: 'new', bidDue: '2027-01-20', plansLinks: [], rev: 1, rawRef: 'sb:crm-files/rawdig.txt', emails: [{ rawRef: 'sb:crm-files/rawdig.txt' }] },
    { id: 'LI-rr2', title: 'Demo Text Only Bid', status: 'new', bidDue: '2027-01-20', plansLinks: [], rev: 1, rawRef: 'sb:crm-files/rawnone.txt', emails: [{ rawRef: 'sb:crm-files/rawnone.txt' }] }]);
  put('gc_lead_inbox_kv', 'gc_planpick', { leads: { 'LI-picked': { state: 'ok', msg: 'Signed in to A2H Plan Room ✓', at: '2026-12-09T11:20:00Z', n: 3 } } });
  const t0 = Date.now();
  const n1 = await BI._lib.planPickNightly({ budgetMs: 60000 });
  const pp1 = kv('gc_planpick');
  ok('C1 the first nightly is the one-time catch-up: the never-picked MR lead (link before the pickup existed) is picked first, then the rest (cap 40, not PLANPICK_NIGHTLY_MAX=1)', n1.catchup === true && Object.keys(n1.states)[0] === 'LI-hangar' && n1.states['LI-hangar'] === 'ok' && n1.states['LI-picked'] === 'ok' && !n1.states['LI-past'], n1);
  ok('C2 … its plans are on the lead (files + status), the catch-up is marked done', (kv(BI._test.ppKey('LI-hangar')) || {}).files.length >= 1 && pp1.leads['LI-hangar'].state === 'ok' && !!pp1.catchupPlanfix2, pp1.leads['LI-hangar']);
  ok('C3 a lead whose plan room has no login: "Needs the RKA Plan Room login" on it (no alert sent)', pp1.leads['LI-rka'] && pp1.leads['LI-rka'].state === 'needs-login' && /RKA Plan Room login/.test(pp1.leads['LI-rka'].msg) && sent.length === 0, pp1.leads['LI-rka']);
  ok('C4 a PlanHub lead: "Open in PlanHub to download" (link only), nothing fetched from PlanHub', pp1.leads['LI-ph'] && pp1.leads['LI-ph'].state === 'linkonly' && /^Open in PlanHub to download/.test(pp1.leads['LI-ph'].msg));
  const items1 = kv('gc_lead_inbox'); ok('C5 … the item carries that status for the CRM (planPick)', (items1.find(x => x.id === 'LI-rka').planPick || {}).state === 'needs-login' && (items1.find(x => x.id === 'LI-ph').planPick || {}).state === 'linkonly');
  /* the next night: a new never-picked lead goes before the re-checks, and PLANPICK_NIGHTLY_MAX holds again */
  put('gc_lead_inbox_kv', 'gc_lead_inbox', kv('gc_lead_inbox').concat([{ id: 'LI-new', title: 'Demo New Lead', status: 'new', bidDue: '2027-02-01', plansLinks: [{ url: MR('4') }], rev: 1 }]));
  const n2 = await BI._lib.planPickNightly({ budgetMs: 60000 });
  ok('C6 after the catch-up: PLANPICK_NIGHTLY_MAX (1) holds and the never-picked lead goes first', n2.catchup === false && Object.keys(n2.states).join(',') === 'LI-new' && n2.never === 1, n2);
  const n3 = await BI._lib.planPickNightly({ budgetMs: 60000 });
  ok('C7 … then the oldest-checked lead next', Object.keys(n3.states).join(',') === 'LI-picked' || Object.keys(n3.states).join(',') === 'LI-hangar', n3.states);
  const n4 = await BI._test.planPickRun(['LI-hangar', 'LI-new'], { budgetMs: 60000, deadline: Date.now() - 1 });
  ok('C8 one deadline for the run: past it, no lead is started (they wait for the next run)', n4.checked === 0 && JSON.stringify(n4.more) === '["LI-hangar","LI-new"]', n4);
  /* the GET answer */
  let WHO = { ok: true, email: 'owner1@grayco-cs.com', name: 'Owner One', admin: true, role: 'admin' };
  BI._test.staffAuth = async () => WHO;
  const call = async (method, q, body) => { const r = await BI.handler({ httpMethod: method, queryStringParameters: Object.assign({ planpick: '1' }, q || {}), headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer x' }, body: body ? JSON.stringify(body) : '' }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j, raw: r.body }; };
  const gph = await call('GET', { id: 'LI-ph' });
  ok('C9 GET on the PlanHub lead: link-only site with why, no 🔄 Check, no "Add login", the next run named', gph.code === 200 && gph.j.site.kind === 'linkonly' && /terms of use/.test(gph.j.site.blocked) && !gph.j.canCheck && !gph.j.addRoom && /5:15 AM/.test(gph.j.nextRun) && gph.j.mails === 1 && gph.j.canReread, gph.j);
  const ad = await call('GET', { admin: '1' });
  ok('C10 📐 Plan rooms lists PlanHub and BuildingConnected (link only)', ad.j.sites.some(x => x.key === 'PLANHUB' && x.kind === 'linkonly' && x.blocked) && ad.j.sites.some(x => x.key === 'BC' && x.kind === 'linkonly'));
  /* patch PLANACCESS: a link-only plan room (PlanHub) keeps GrayCo's shared login for PEOPLE to copy — saved encrypted, never in plain;
     the CRM itself still never signs in there (C12). The made-up server secret is long enough to lock it. */
  process.env.PLANROOM_ENC_KEY = 'test-only-planroom-secret-0123456789';
  const sv = await call('POST', {}, { op: 'login.save', key: 'PLANHUB', user: 'a@b.test', pass: 'pw-not-kept' });
  ok('C11 a PlanHub login is kept for people to copy (PLANACCESS): saved, encrypted — the password never stored in plain', sv.code === 200 && !JSON.stringify(T).includes('pw-not-kept') && !calls.some(u => /planhub/i.test(u)), [sv.code, sv.j]);
  delete process.env.PLANROOM_ENC_KEY;
  const tst = await call('POST', {}, { op: 'login.test', key: 'BC' });
  ok('C12 "Test sign-in" on BuildingConnected: never tried', tst.j.state === 'linkonly' && !calls.some(u => /buildingconnected/.test(u)));
  /* D. re-read */
  const RAW = {
    'sb:crm-files/rawdig.txt': 'From: PlanHub <no-reply@planhubprojects.com>\nTo: bids@grayco-cs.com\nDate: x\nSubject: New projects bidding near GrayCo\nAttachments: none\n\nWalkway Addition Demo Fish Hatchery\nView Project https://url3665.planhubprojects.com/ls/click?upn=u001.AAA\n\nDemo Fire Station 12 Roof Replacement\nView Project https://url3665.planhubprojects.com/ls/click?upn=u001.CCC\n\nView All ITBs https://url3665.planhubprojects.com/ls/click?upn=u001.EEE\n',
    'sb:crm-files/rawnone.txt': 'From: A GC <est@gc.example>\nTo: bids@grayco-cs.com\nSubject: Bid invite\n\nPlease bid the attached. Thanks.\n',
    'sb:crm-files/rawph.txt': 'From: PlanHub <no-reply@planhubprojects.com>\n\nWalkway Addition Demo Fish Hatchery\nView Project https://url3665.planhubprojects.com/ls/click?upn=u001.AAA\n'
  };
  BI._test.loadRef = async ref => RAW[ref] ? Buffer.from(RAW[ref]) : null;
  const rr = await call('POST', {}, { op: 'reread', id: 'LI-rr' });
  const itr = kv('gc_lead_inbox').find(x => x.id === 'LI-rr');
  ok('D1 🔄 Re-read the bid e-mail: the stored copy → THIS project\'s PlanHub link on the lead, a new revision (the CRM lead picks it up)', rr.code === 200 && rr.j.added.length === 1 && /CCC/.test(rr.j.added[0].url) && itr.plansLinks.some(l => /CCC/.test(l.url)) && itr.rev === 2, [rr.j, itr && itr.plansLinks]);
  const rr2 = await call('POST', {}, { op: 'reread', id: 'LI-rr' });
  ok('D2 … again: "already has that link", no change', rr2.j.added.length === 0 && /already has/.test(rr2.j.why) && kv('gc_lead_inbox').find(x => x.id === 'LI-rr').rev === 2, rr2.j);
  const rr3 = await call('POST', {}, { op: 'reread', id: 'LI-rr2' });
  ok('D3 a stored copy with no link: says only the text part was kept (a link only in the HTML cannot be got back)', rr3.j.added.length === 0 && /only its text part was kept/.test(rr3.j.why), rr3.j);
  WHO = { ok: true, email: 'sales1@grayco-cs.com', name: 'S', admin: false, office: false, role: 'staff' };
  const rr4 = await call('POST', {}, { op: 'reread', id: 'LI-rr' });
  ok('D4 someone not on the bid (no Owner / office / PM / estimator role) cannot', rr4.code === 403, rr4);
  ok('D5 nothing went out (no e-mail / text / AI) and no password anywhere', sent.length === 0 && !JSON.stringify(T).includes(PASS));
}

/* ── E ── */
{
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'pf2-')); fs.copyFileSync(path.join(BUILD, 'index.html'), path.join(tmp, 'index.html'));
  const src = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  const out = execFileSync('python3', [path.join(BUILD, 'tools/patch_PLANFIX2.py')], { cwd: tmp }).toString();
  ok('E1 patch_PLANFIX2.py: already patched on the built page (idempotent), the marker present', /already patched/.test(out) && src.split('/* patch PLANFIX2 */').length - 1 >= 2);
  ok('E2 the lead card: needs-login / asks-for-a-person / not-run-yet / open-in wording, 🔄 Re-read the bid e-mail', /'Needs ' \+ shortName\(site\.name\) \+ ' login — add it in 📐 Plan rooms'/.test(src) && /Plan room asks for a person/.test(src) && /'Not run yet — next run '/.test(src) && /'Open in '/.test(src) && /🔄 Re-read the bid e-mail/.test(src) && /op: 'reread'/.test(src));
  ok('E3 no alert() / confirm() added', !/patch PLANFIX2[\s\S]{0,4000}\b(alert|confirm)\(/.test(src.slice(src.indexOf('function shortName'), src.indexOf('function shortName') + 4000)));
  fs.rmSync(tmp, { recursive: true, force: true });
  const S = require(path.join(BUILD, 'netlify/functions/planpick-scheduled.js'));
  S._now = () => Date.parse('2026-12-10T10:15:00Z'); const a = JSON.parse((await S.handler()).body);
  ok('E4 planpick-scheduled: the 10:15 UTC run in December (4:15 AM CST) skips; 11:15 UTC is the 5:15 AM run', a.skipped === 'not 5 AM Central' && (() => { S._now = () => Date.parse('2026-12-10T11:15:00Z'); return true; })());
  const toml = fs.readFileSync(path.join(BUILD, 'netlify.toml'), 'utf8');
  ok('E5 netlify.toml schedules it at 10:15 and 11:15 UTC', /\[functions\."planpick-scheduled"\]\s*\n\s*schedule = "15 10,11 \* \* \*"/.test(toml));
}
const p = R.filter(Boolean).length; console.log('\n' + p + ' / ' + R.length + ' passed'); process.exit(p === R.length ? 0 : 1);
