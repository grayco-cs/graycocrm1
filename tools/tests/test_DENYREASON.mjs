// test_DENYREASON.mjs <build-dir> [--node-only] [shot-dir] — patch DENYREASON (owner 12/10, a sub sign-up on ✅ Approvals, "✕ Deny
// sign-up": "if i deny i need to tell them a reason and email that deny with why, sometimes ill just deny sometimes they have wrong info
// etc, i also need to see the pdf documents they are giving me here too").
// Made-up subs, staff and papers only. The REAL portal-access.js (s-sync / s-bids-approve) and subportal.js (me / load / signup-resubmit)
// run in node on an in-memory Supabase; e-mails are captured, nothing leaves this computer. The browser part (offline harness) is the CRM.
//  node:
//   1. s-sync (staff): each sign-up's papers — COI, WC exemption (photo), W-9, license, other PDF — signed links, what the COI reader
//      found (insurer, policy, dates, limits; the exemption's state / number); a paper GrayCo denied is left out
//   2. 👁 preview: the e-mail's words come back, nothing is written or sent
//   3. Just deny → a short polite "not able to approve" e-mail (no fix link); logged: who, when, mode, e-mailed
//   4. Deny — wrong / missing info (office, a Spanish-speaking sub) → the e-mail in Spanish lists each reason + what to do, GrayCo's note,
//      the fix-and-resubmit link (?go=fix); logged reasons / note / e-mailed; no reasons → 400; "Other" without a note → 400
//   5. "Don't e-mail them" (not a fit) → no e-mail; logged emailed false + why
//   6. a PM cannot deny (403)
//   7. resubmit: the sub's own account shows the denial without staff names; "Send it back" → waiting again, everything they entered
//      kept, the approval card says "Resubmitted after: …", the office is told once; a plain / not-a-fit denial cannot resubmit (409)
//   8. a sub can't see anyone's papers: s-sync refused, another sub's subdocs 403, users = only their own profile
//  browser (the CRM, the same server):
//   9. ✅ Approvals sign-up row: the papers (📄 COI … exp · 🔎 Read from the paper …) with Open (admin = inline viewer)
//  10. ↩ Resubmitted after: … on the row title
//  11. ✕ Deny sign-up → the in-page panel (no alert / confirm): 3 ways, reasons, note, Don't e-mail them, 👁 Preview e-mail → Deny
//  12. Just deny + Don't e-mail them → nothing sent, logged
//  13. the office: ⬇ Download (no inline Open); 📋 Review shows the papers and its ✕ Deny opens the panel
//  14. no page errors, no dialogs
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const ARGS = process.argv.slice(2), BUILD = path.resolve(ARGS[0] || '.'), NODE_ONLY = ARGS.includes('--node-only');
const SHOTS = ARGS.filter(a => a !== '--node-only')[1] || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const now = () => new Date().toISOString();

/* ═════ the in-memory Supabase (sb.test) ═════ */
const MAILS = [];
const TOK = { 'tok-owner': 'owner@graycotest.test', 'tok-office': 'desk@graycotest.test', 'tok-pm': 'pm@graycotest.test',
  'tok-sub-a': 'a@sample-paint.test', 'tok-sub-b': 'b@sample-roof.test', 'tok-sub-c': 'c@sample-tile.test' };
const KV = { projects: [{ id: 'PJ1', name: 'Sample Clinic', address: '1 Sample St', pm: 'Sample PM', status: 'Active' }], vendors: [], invs: [],
  users: [{ id: 'u1', name: 'Sample Owner', email: 'owner@graycotest.test', role: 'Admin', active: true }, { id: 'u2', name: 'Sample Desk', email: 'desk@graycotest.test', role: 'Office Admin', active: true },
    { id: 'u3', name: 'Sample PM', email: 'pm@graycotest.test', role: 'Project Manager', active: true }], gc_automation_pause: { on: false } };
const T = { sp_rows: [], gc_staff: [{ email: 'owner@graycotest.test', name: 'Sample Owner', role: 'admin', active: true }, { email: 'desk@graycotest.test', name: 'Sample Desk', role: 'office', active: true }, { email: 'pm@graycotest.test', name: 'Sample PM', role: 'staff', active: true }] };
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => (typeof body === 'string' ? JSON.parse(body) : body), text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0), headers: { get: () => null } });
const dv = v => decodeURIComponent(String(v || ''));
const inl = v => dv(v).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
const FILES = 'https://files.test/';
globalThis.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  if (u.host === 'api.resend.com') { MAILS.push(JSON.parse(init.body)); return res(200, { id: 'm' + MAILS.length }); }
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/auth/v1/user') { const a = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, ''); return TOK[a] ? res(200, { id: 'auth-' + a, email: TOK[a] }) : res(401, { msg: 'invalid JWT' }); }
  if (u.pathname.startsWith('/auth/v1/')) return res(200, {});
  if (u.pathname === '/rest/v1/gc_kv') {
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? inl(k) : [dv(k).replace(/^eq\./, '')];
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = x.value; }); return res(201, null); }
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: KV[x], updated_at: 'T0' })));
  }
  if (u.pathname === '/storage/v1/object/sign/subportal-files' && m === 'POST') { const b = JSON.parse(init.body); return res(200, (b.paths || []).map(p => ({ path: p, signedURL: FILES + p + '?token=t-' + p.length }))); }
  if (u.pathname.startsWith('/storage/v1/')) return res(404, {});
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm) {
    const tb = T[tm[1]] || (T[tm[1]] = []);
    if (m === 'POST') { const b = JSON.parse(init.body), oc = q.get('on_conflict'); (Array.isArray(b) ? b : [b]).forEach(r => { const i = oc ? tb.findIndex(x => x[oc] === r[oc]) : (r.key ? tb.findIndex(x => x.key === r.key) : -1); if (i >= 0) tb[i] = Object.assign({}, tb[i], r); else tb.push(Object.assign({ created_at: now() }, r)); }); return res(201, []); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) {
      if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dv(v.slice(3)));
      else if (v.startsWith('in.')) rows = rows.filter(r => inl(v).includes(String(r[k])));
      else if (v.startsWith('gt.')) rows = rows.filter(r => String(r[k]) > dv(v.slice(3)));
      else if (v.startsWith('neq.')) rows = rows.filter(r => String(r[k]) !== dv(v.slice(4)));
      else if (v === 'is.null') rows = rows.filter(r => r[k] == null);
    }
    const ord = q.get('order'); if (ord) { const [f, d] = ord.split('.'); rows.sort((a, b) => (String(a[f]) < String(b[f]) ? -1 : String(a[f]) > String(b[f]) ? 1 : 0) * (d === 'desc' ? -1 : 1)); }
    if (q.get('limit')) rows = rows.slice(0, +q.get('limit'));
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); }
    if (m === 'DELETE') { rows.forEach(r => tb.splice(tb.indexOf(r), 1)); return res(204, ''); }
    return res(200, rows);
  }
  return res(404, {});
};
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', RESEND_API_KEY: 're_test_only', OWNER_EMAILS: 'owner@graycotest.test', SUBPORTAL_NOTIFY: 'desk@graycotest.test', CUST_QUIET_OFF: '1', LOGO_BASE_URL: 'http://app.local', BIDS_URL: 'https://bids.sample.test' });
delete process.env.PORTAL_MAIL_OFF;
const FN = path.join(BUILD, 'netlify/functions');
const SPF = require(path.join(FN, 'subportal.js')), PA = require(path.join(FN, 'portal-access.js'));
const reset = () => { try { PA._core._reset(); } catch (e) {} };
let IPN = 0; const ip = () => '10.7.' + (IPN >> 8) + '.' + (IPN++ % 250);
const spf = async (action, body, tok) => { const r = await SPF.handler({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://portal.test', 'x-nf-client-connection-ip': ip() }, tok ? { authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(Object.assign({ action }, body || {})) }); return { status: r.statusCode, data: JSON.parse(r.body || '{}') }; };
const pa = async (action, body, tok) => { reset(); const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://portal.test', 'x-nf-client-connection-ip': ip(), authorization: 'Bearer ' + tok }, body: JSON.stringify(Object.assign({ action }, body || {})) }); return { status: r.statusCode, data: JSON.parse(r.body || '{}') }; };
const prof = id => (T.sp_rows.find(r => r.collection === 'users' && r.id === id) || {}).data;
const bids = async tok => ((await pa('s-sync', {}, tok)).data.bids || []);
const mk = (id, email, co, extra) => T.sp_rows.push({ key: 'users/' + id, collection: 'users', id, user_id: id, email, data: Object.assign({ id, email, username: email, role: 'sub', company: co, name: 'Sam ' + co.split(' ')[1], phone: '901-555-0' + (100 + T.sp_rows.length), trades: ['Paint'], businessCity: 'Memphis', businessState: 'TN', description: 'Commercial work around Memphis.', serviceArea: 'Shelby County', approved: false, createdAt: now(), bidsRequestedAt: now() }, extra) });
const docs = (id, items) => T.sp_rows.push({ key: 'subdocs/' + id, collection: 'subdocs', id, user_id: id, data: { items } });
const PAPERS = id => [
  { id: 'd1' + id, type: 'insurance_general', fileName: 'Sample Paint COI 2026.pdf', fileType: 'application/pdf', fileRef: 'u/' + id + '/aa11-coi.pdf', expirationDate: '2027-05-01', uploadedAt: '2026-12-08T15:00:00.000Z', atSignup: true, expFrom: 'read',
    docRead: { v: 1, kind: 'coi', via: 'text', at: '2026-12-08T15:00:00.000Z', auto: true, insuredName: 'Sample Paint Co', policies: [{ kind: 'gl', insurer: 'Sample Mutual Insurance Co', policyNumber: 'GL-204455', effective: '2026-05-01', expires: '2027-05-01', eachOcc: 1000000, aggregate: 2000000 }, { kind: 'auto', insurer: 'Sample Auto Casualty', policyNumber: 'AU-77', expires: '2027-02-01', csl: 1000000 }], exempt: null } },
  { id: 'd2' + id, type: 'insurance_workers_comp', wcExempt: true, label: 'Workers\' comp exemption (sole proprietor)', fileName: 'wc-exemption-photo.png', fileType: 'image/png', fileRef: 'u/' + id + '/bb22-wc.png', uploadedAt: '2026-12-08T15:01:00.000Z', atSignup: true,
    docRead: { v: 1, kind: 'wc_exempt', via: 'ai', auto: true, policies: [], exempt: { kind: 'tn_csp', state: 'TN', number: 'CSP-55501', holder: 'Sam Paint', effective: '2026-01-15', expires: '2028-01-15' } } },
  { id: 'd3' + id, type: 'w9', fileName: 'W9-signed.pdf', fileType: 'application/pdf', fileRef: 'u/' + id + '/cc33-w9.pdf', uploadedAt: '2026-12-08T15:02:00.000Z', atSignup: true },
  { id: 'd4' + id, type: 'license', fileName: 'TN-license.pdf', fileType: 'application/pdf', fileRef: 'u/' + id + '/dd44-lic.pdf', licState: 'TN', licType: 'BC-b', licNumber: '77881', uploadedAt: '2026-12-08T15:03:00.000Z', atSignup: true },
  { id: 'd5' + id, type: 'other', label: 'Company brochure', fileName: 'brochure.pdf', fileType: 'application/pdf', fileRef: 'u/' + id + '/ee55-other.pdf', uploadedAt: '2026-12-08T15:04:00.000Z' },
  { id: 'd6' + id, type: 'insurance_general', fileName: 'blurry-old-coi.jpg', fileType: 'image/jpeg', fileRef: 'u/' + id + '/ff66-old.jpg', expirationDate: '2026-01-01', uploadedAt: '2026-11-01T15:00:00.000Z', rejected: { at: '2026-12-01T10:00:00.000Z', reason: 'Could not read it' } }
];
mk('u_a', 'a@sample-paint.test', 'Sample Paint Co'); docs('u_a', PAPERS('u_a'));
mk('u_b', 'b@sample-roof.test', 'Sample Roofing LLC', { lang: 'es', trades: ['Roofing'] });
docs('u_b', [{ id: 'db1', type: 'insurance_general', fileName: 'coi-vencido.pdf', fileType: 'application/pdf', fileRef: 'u/u_b/x1-coi.pdf', expirationDate: '2026-06-01', uploadedAt: '2026-12-05T10:00:00.000Z' }]);
mk('u_c', 'c@sample-tile.test', 'Sample Tile Co', { trades: ['Tile'] });
const mailsTo = (e, from) => MAILS.slice(from || 0).filter(x => (x.to || []).includes(e));

/* 1. the papers on the card */
let B = await bids('tok-owner');
const ca = B.find(b => b.id === 'u_a') || {}, D = ca.docs || [];
ok('1a. s-sync (staff): Sample Paint Co\'s papers — COI, WC exemption (photo), W-9, license, other PDF; the denied one is left out', D.length === 5 && ['insurance_general', 'insurance_workers_comp', 'w9', 'license', 'other'].every(t => D.some(d => d.type === t)) && !D.some(d => /blurry/.test(d.name)), D.map(d => [d.type, d.name]));
const coi = D.find(d => d.type === 'insurance_general') || {}, wcx = D.find(d => d.type === 'insurance_workers_comp') || {};
ok('1b. each paper has a signed link (staff), its kind (pdf / img), expiry', D.every(d => d.url.startsWith(FILES + 'u/u_a/')) && coi.kind === 'pdf' && wcx.kind === 'img' && coi.exp === '2027-05-01' && wcx.exempt === true && wcx.label === 'Workers\' comp exemption', D);
ok('1c. what the COI reader found: insurer, policy, dates, limits (+ the auto line); the exemption\'s state / number / dates', coi.read && coi.read.insurer === 'Sample Mutual Insurance Co' && coi.read.policy === 'GL-204455' && coi.read.eff === '2026-05-01' && coi.read.readExp === '2027-05-01' && coi.read.eachOcc === 1000000 && coi.read.aggregate === 2000000 && (coi.read.also || []).some(p => p.kind === 'auto')
  && wcx.read && wcx.read.state === 'TN' && wcx.read.policy === 'CSP-55501' && wcx.read.exemptKind === 'tn_csp', { coi: coi.read, wcx: wcx.read });
ok('1d. the license paper: state, type, number', (D.find(d => d.type === 'license') || {}).lic && D.find(d => d.type === 'license').lic.number === '77881', D.find(d => d.type === 'license'));
ok('1e. every waiting sign-up carries its language (Sample Roofing LLC: es) for the panel', (B.find(b => b.id === 'u_b') || {}).lang === 'es' && ca.lang === 'en', B.map(b => [b.id, b.lang]));

/* 2. preview */
let m0 = MAILS.length, before = JSON.stringify(prof('u_c'));
let r = await pa('s-bids-approve', { id: 'u_c', approve: false, deny: { mode: 'plain' }, preview: true }, 'tok-owner');
ok('2. 👁 Preview: the e-mail\'s subject / HTML come back — nothing written, nothing sent', r.status === 200 && r.data.preview && /Your GrayCo sign-up/.test(r.data.preview.subject) && /not able to approve/.test(r.data.preview.html) && r.data.preview.to === 'c@sample-tile.test' && MAILS.length === m0 && JSON.stringify(prof('u_c')) === before, r.data);

/* 3. Just deny */
m0 = MAILS.length;
r = await pa('s-bids-approve', { id: 'u_c', approve: false, deny: { mode: 'plain' } }, 'tok-owner');
let mc = mailsTo('c@sample-tile.test', m0)[0], pc = prof('u_c');
ok('3a. Just deny → ONE short polite e-mail: "Your GrayCo sign-up" — "We\'re not able to approve your sign-up at this time", no fix link', r.status === 200 && r.data.emailed === true && mailsTo('c@sample-tile.test', m0).length === 1 && mc && /Your GrayCo sign-up/.test(mc.subject) && /not able to approve your sign-up at this time/.test(mc.html) && !/go=fix/.test(mc.html) && /Hi Sam/.test(mc.html), { r: r.data, mc });
ok('3b. it comes from the portal sender (the same as the approval e-mail)', mc && /portal@grayco-cs\.com/.test(mc.from), mc && mc.from);
ok('3c. logged on the sign-up: denied (approved false, bid site off), who, when, "plain", e-mailed', pc.approved === false && pc.bidsRevoked === true && pc.signupDenial && pc.signupDenial.mode === 'plain' && pc.signupDenial.by === 'Sample Owner' && pc.signupDenial.byEmail === 'owner@graycotest.test' && pc.signupDenial.emailed === true && !!pc.signupDenial.at && (pc.signupDenials || []).length === 1, pc);
ok('3d. its card is gone; nothing they entered was removed (company, trades, phone)', !(await bids('tok-owner')).some(b => b.id === 'u_c') && pc.company === 'Sample Tile Co' && pc.trades[0] === 'Tile' && !!pc.phone);

/* 4. wrong / missing info, in Spanish, by the office */
r = await pa('s-bids-approve', { id: 'u_b', approve: false, deny: { mode: 'fix', reasons: [] } }, 'tok-office');
ok('4a. "wrong / missing info" with no reason picked → 400 (nothing saved)', r.status === 400 && prof('u_b').bidsRevoked !== true, r);
r = await pa('s-bids-approve', { id: 'u_b', approve: false, deny: { mode: 'fix', reasons: ['other'] } }, 'tok-office');
ok('4b. "Other" without a note → 400', r.status === 400 && /Other/.test(r.data.error), r);
m0 = MAILS.length;
const NOTE = 'El COI que mandó venció el 1 de junio — mande la renovación. Your W-9 page 2 is missing.';
r = await pa('s-bids-approve', { id: 'u_b', approve: false, deny: { mode: 'fix', reasons: ['coi', 'w9', 'other', 'bogus'], note: NOTE } }, 'tok-office');
const mb = mailsTo('b@sample-roof.test', m0)[0] || {}, pb = prof('u_b');
ok('4c. the e-mail in the sub\'s language (Spanish): subject + every reason with what to do', r.status === 200 && r.data.emailed === true && /corrija algunas cosas/.test(mb.subject) && /Certificado de seguro \(COI\) falta o está vencido/.test(mb.html) && /Suba un W-9 firmado/.test(mb.html) && /data-deny-reason="other"/.test(mb.html) && !/bogus/.test(mb.html), { s: mb.subject });
ok('4d. GrayCo\'s note is in it, and the fix-and-resubmit link to the bid site (?go=fix)', mb.html && mb.html.includes('El COI que mandó venció el 1 de junio') && /href="https:\/\/bids\.sample\.test\/\?go=fix"/.test(mb.html) && /Corregir y volver a enviar mi registro/.test(mb.html), mb.html && mb.html.slice(0, 400));
ok('4e. logged: the office person, "fix", reasons (unknown ones dropped), note, e-mailed, es; it can be resubmitted', pb.signupDenial.by === 'Sample Desk' && pb.signupDenial.mode === 'fix' && JSON.stringify(pb.signupDenial.reasons) === '["coi","w9","other"]' && pb.signupDenial.note === NOTE && pb.signupDenial.emailed === true && pb.signupDenial.lang === 'es' && pb.signupDenial.canResubmit === true, pb.signupDenial);

/* 5. Don't e-mail them */
m0 = MAILS.length;
r = await pa('s-bids-approve', { id: 'u_a', approve: false, deny: { mode: 'fit', note: 'We have enough painters right now.', email: false } }, 'tok-owner');
const pa1 = prof('u_a');
ok('5a. "Don\'t e-mail them" → no e-mail at all', r.status === 200 && r.data.emailed === false && mailsTo('a@sample-paint.test', m0).length === 0, { r: r.data, m: MAILS.slice(m0).map(x => x.to) });
ok('5b. logged: "fit", the note, emailed false, why (staff chose not to e-mail)', pa1.signupDenial.mode === 'fit' && pa1.signupDenial.emailed === false && pa1.signupDenial.emailOff === true && /chose not to e-mail/.test(pa1.signupDenial.emailWhy) && /enough painters/.test(pa1.signupDenial.note), pa1.signupDenial);

/* 6. a PM */
mk('u_p', 'p@sample-pm.test', 'Sample Pmtry Co');
r = await pa('s-bids-approve', { id: 'u_p', approve: false, deny: { mode: 'plain' } }, 'tok-pm');
ok('6. a PM (not office / admin) cannot deny (403), nothing logged', r.status === 403 && !prof('u_p').signupDenial && prof('u_p').bidsRevoked !== true, r);

/* 7. resubmit */
let me = await spf('me', {}, 'tok-sub-b');
ok('7a. the sub\'s own account shows the denial (reasons, note) — without the staff person\'s name / e-mail', me.status === 200 && me.data.user.signupDenial && me.data.user.signupDenial.mode === 'fix' && me.data.user.signupDenial.note === NOTE && !me.data.user.signupDenial.by && !me.data.user.signupDenial.byEmail && !me.data.user.bidsRevokedBy, me.data.user && me.data.user.signupDenial);
const ld = await spf('load', { keys: ['users'] }, 'tok-sub-b');
const own = (ld.data.data && ld.data.data.users || []).find(u => u.id === 'u_b');
ok('7b. their users load (the bid site\'s profile) carries the same, no staff names', ld.status === 200 && own && own.signupDenial && !own.signupDenial.by && !JSON.stringify(own).includes('Sample Desk'), ld.data);
m0 = MAILS.length;
r = await spf('signup-resubmit', {}, 'tok-sub-b');
const pb2 = prof('u_b');
ok('7c. "Send it back to GrayCo" → waiting for approval again (not approved, bid site not off), resubmittedAt, the reasons kept', r.status === 200 && r.data.ok && pb2.approved === false && pb2.bidsRevoked === false && !!pb2.resubmittedAt && JSON.stringify(pb2.resubmitAfter.reasons) === '["coi","w9","other"]' && pb2.signupDenial.resubmittedAt === pb2.resubmittedAt, { r: r.data, pb2 });
ok('7d. everything they entered is kept (company, trades, language, their papers)', pb2.company === 'Sample Roofing LLC' && pb2.trades[0] === 'Roofing' && pb2.lang === 'es' && (T.sp_rows.find(x => x.key === 'subdocs/u_b').data.items || []).length === 1);
B = await bids('tok-owner');
const cb = B.find(b => b.id === 'u_b') || {};
ok('7e. back on the approval list, marked "Resubmitted after: COI missing / expired, W-9 missing, Other" (with the note)', !!cb.id && cb.resubmitted && JSON.stringify(cb.resubmitted.reasons) === JSON.stringify(['Certificate of insurance (COI) missing or expired', 'W-9 missing', 'Other']) && /venció/.test(cb.resubmitted.note) && cb.denials === 1, cb);
ok('7f. the office is told once ("🔨 Resubmitted — approve new sub — Sample Roofing LLC")', MAILS.slice(m0).filter(x => /Resubmitted — approve new sub — Sample Roofing LLC/.test(x.subject) && x.to.includes('desk@graycotest.test')).length === 1 && /Resubmitted after: Certificate of insurance/.test((MAILS.slice(m0).find(x => /Resubmitted/.test(x.subject)) || {}).html || ''), MAILS.slice(m0).map(x => [x.subject, x.to]));
r = await spf('signup-resubmit', {}, 'tok-sub-b');
ok('7g. a second resubmit while waiting → 409 (once)', r.status === 409, r);
r = await spf('signup-resubmit', {}, 'tok-sub-c'); const r2 = await spf('signup-resubmit', {}, 'tok-sub-a');
ok('7h. after "Just deny" / "not a fit" there is nothing to resubmit (409); those profiles are untouched', r.status === 409 && r2.status === 409 && prof('u_c').bidsRevoked === true && prof('u_a').bidsRevoked === true, [r, r2]);
r = await pa('s-bids-approve', { id: 'u_b', approve: false, deny: { mode: 'fix', reasons: ['coi'], note: 'Still the old certificate.' } }, 'tok-owner');
ok('7i. denied again → the history keeps both (signupDenials 2), the resubmit mark is cleared', r.status === 200 && (prof('u_b').signupDenials || []).length === 2 && !prof('u_b').resubmittedAt && prof('u_b').signupDenials[0].resubmittedAt, prof('u_b').signupDenials);

/* 8. a sub can't see anyone's papers */
r = await pa('s-sync', {}, 'tok-sub-b');
ok('8a. a sub calling the staff s-sync (sign-ups + papers) is refused, no docs', (r.status === 401 || r.status === 403) && !JSON.stringify(r.data).includes('files.test'), r);
r = await spf('load', { keys: ['subdocs:u_a'] }, 'tok-sub-b');
ok('8b. another sub\'s papers (subdocs:u_a) → 403', r.status === 403 && !JSON.stringify(r.data).includes('aa11-coi'), r);
r = await spf('load', { keys: ['users'] }, 'tok-sub-b');
ok('8c. users = their own profile only (no other sign-up, no other denial)', r.status === 200 && (r.data.data.users || []).filter(u => u.role === 'sub').map(u => u.id).join() === 'u_b' && !JSON.stringify(r.data).includes('Sample Paint'), r.data.data && r.data.data.users.map(u => u.id));
me = await spf('me', {}, 'tok-sub-b');
ok('8d. their own "me" has no docs list and no other sub', !('docs' in me.data.user) && !JSON.stringify(me.data).includes('u_a'));

if (NODE_ONLY) { const n = R.filter(Boolean).length; console.log('DENYREASON ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1); }

/* ═════ the browser: the CRM with the same server ═════ */
const H = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const { sleep } = H;
fs.mkdirSync(SHOTS, { recursive: true });
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office Admin', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Sample Clinic Remodel', client: 'Sample Health', address: '100 Sample St', status: 'active', autoPO: 'T101', pm: 'Demo PM', createdAt: now(), updatedAt: now() }]);
H.cset('gc_approval_queue', '[]');
const HT = { 'wjohnson@grayco-cs.com': 'tok-h-admin', 'office@grayco-cs.com': 'tok-h-office' };
Object.keys(HT).forEach(e => { TOK[HT[e]] = e; });
T.gc_staff.push({ email: 'wjohnson@grayco-cs.com', name: 'Wesley Johnson', role: 'admin', active: true }, { email: 'office@grayco-cs.com', name: 'Office Demo', role: 'office', active: true });
KV.users = KV.users.concat([{ id: 'u5', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office Admin', active: true }]);
T.sp_rows = T.sp_rows.filter(r => r.id !== 'u_p');
/* fresh sign-ups for the screen: one with papers, one resubmitted after a fix, two plain */
mk('u_d', 'd@sample-gutter.test', 'Sample Gutter Pros', { trades: ['Gutters'], name: 'Gus Sample' }); docs('u_d', PAPERS('u_d').map(x => Object.assign({}, x, { fileName: x.fileName.replace('Sample Paint', 'Sample Gutter') })));
mk('u_e', 'e@sample-floor.test', 'Sample Flooring LLC', { trades: ['Flooring'], name: 'Flo Sample' });
mk('u_f', 'f@sample-hvac.test', 'Sample HVAC Co', { trades: ['HVAC'], name: 'Hal Sample' });
await pa('s-bids-approve', { id: 'u_b', approve: false, deny: { mode: 'fix', reasons: ['coi', 'w9'], note: 'Send the renewed COI and a signed W-9.' } }, 'tok-owner');
await spf('signup-resubmit', {}, 'tok-sub-b');
const CALLS = [];
H.onFn('portal-access', async ({ body, A }) => {
  if (body && /^s-/.test(body.action || '')) { if (body.action === 's-bids-approve') CALLS.push(Object.assign({ who: A.name }, body)); const o = await pa(body.action, body, HT[A.name] || 'none'); return { status: o.status, body: o.data }; }
  return { ok: true };
});
H.onFn('bid-hub', async () => ({ ok: true, jobs: [], subs: [] }));
const PNG = fs.readFileSync(path.join(BUILD, 'portal-icon-192.png'));
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
const errsOf = A => A.errs.filter(e => !/ResizeObserver|Script error/.test(e));
async function open(email){
  const A = await H.computer(email, { build: BUILD, viewport: { width: 1280, height: 900 } });
  await A.ctx.route('https://files.test/**', rt => rt.fulfill({ status: 200, contentType: /\.png/.test(rt.request().url()) ? 'image/png' : 'application/pdf', body: /\.png/.test(rt.request().url()) ? PNG : PDF }));
  const cdp = await A.ctx.newCDPSession(A.page()); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 2, mobile: false });   /* sharp screenshots */
  await H.signIn(A, email, 20000); await sleep(6000);
  await A.ev(() => { try { window._gcSubsBids.sync(); } catch (e) {} try { window._gcBpAppr.refresh(); } catch (e) {} });
  await A.ev(() => window._setView('approvals'));
  return A;
}
const rowsOf = A => H.waitFor(A, () => { const l = [...document.querySelectorAll('.apx-row[data-k^="bp:su:"]')].map(r => ({ k: r.getAttribute('data-k'), t: r.textContent, b: [...r.querySelectorAll('button')].map(b => b.textContent.trim()) })); return l.length >= 3 ? l : null; }, null, 40000);
const A = await open('wjohnson@grayco-cs.com');
let rows = await rowsOf(A) || [];
const rd = rows.find(x => x.k === 'bp:su:u_d') || {}, rb = rows.find(x => x.k === 'bp:su:u_b') || {};
const dinfo = await A.ev(() => { const r = document.querySelector('.apx-row[data-k="bp:su:u_d"] [data-gcdr-docs]'); return r ? { n: r.getAttribute('data-n'), docs: [...r.querySelectorAll('[data-gcdr-doc]')].map(d => d.getAttribute('data-gcdr-doc')), open: r.querySelectorAll('[data-gcdr-open]').length, dl: r.querySelectorAll('[data-gcdr-dl]').length, text: r.innerText } : null; });
ok('9a. the sign-up row shows the papers they uploaded: COI, workers\' comp exemption, W-9, license, other (5)', dinfo && dinfo.n === '5' && ['insurance_general', 'insurance_workers_comp', 'w9', 'license', 'other'].every(t => dinfo.docs.includes(t)), dinfo);
ok('9b. with what the COI reader found: insurer · policy · dates · limits; the exemption (TN)', dinfo && /Read from the paper: Sample Mutual Insurance Co · policy GL-204455 · 2026-05-01 → 2027-05-01 · \$1,000,000 each occurrence · \$2,000,000 aggregate/.test(dinfo.text) && /exemption \(TN\)/.test(dinfo.text) && /exp 2027-05-01/.test(dinfo.text), dinfo && dinfo.text);
ok('9c. an admin gets "Open" (inline) on each paper', dinfo && dinfo.open === 5 && dinfo.dl === 0, dinfo);
await A.ev(() => { const r = document.querySelector('.apx-row[data-k="bp:su:u_d"]'); if (r) r.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); }); await sleep(500);
await A.page().screenshot({ path: SHOTS + '/denyreason_2.png' });
await A.ev(() => document.querySelector('.apx-row[data-k="bp:su:u_d"] [data-gcdr-doc="insurance_general"] [data-gcdr-open]').click());
const v1 = await H.waitFor(A, () => { const v = document.getElementById('gcdr-view'); const f = v && v.querySelector('iframe'); return f ? { src: f.getAttribute('src'), shown: v.querySelector('[data-gcdr-shown]').getAttribute('data-gcdr-shown') } : null; }, null, 8000);
ok('9d. Open (COI PDF) → the in-page viewer with the file', v1 && /^https:\/\/files\.test\/u\/u_d\/aa11-coi\.pdf/.test(v1.src) && /COI 2026\.pdf/.test(v1.shown), v1);
await A.ev(() => document.querySelector('#gcdr-view [data-gcdr-vx]').click());
await A.ev(() => document.querySelector('.apx-row[data-k="bp:su:u_d"] [data-gcdr-doc="insurance_workers_comp"] [data-gcdr-open]').click());
const v2 = await H.waitFor(A, () => { const i = document.querySelector('#gcdr-view img'); return i && i.complete && i.naturalWidth > 0 ? i.getAttribute('src') : null; }, null, 8000);
ok('9e. Open (the exemption photo) → shown as an image', !!v2 && /bb22-wc\.png/.test(v2), v2);
await A.ev(() => document.querySelector('#gcdr-view [data-gcdr-vx]').click());
ok('10. the resubmitted sign-up says "↩ Resubmitted after: Certificate of insurance (COI) missing or expired, W-9 missing"', /↩ Resubmitted after: Certificate of insurance \(COI\) missing or expired, W-9 missing — New sub signed up: Sample Roofing LLC/.test(rb.t || ''), rb.t && rb.t.slice(0, 300));
/* 11. the Deny panel */
ok('11a. each row keeps "✕ Deny sign-up" (room for more buttons next to it)', (rd.b || []).some(b => /Deny sign-up/.test(b)), rd.b);
await A.ev(() => [...document.querySelectorAll('.apx-row[data-k="bp:su:u_d"] button')].find(b => /Deny sign-up/.test(b.textContent)).click());
const p0 = await H.waitFor(A, () => { const m = document.getElementById('gcdr-panel'); return m ? { modes: [...m.querySelectorAll('[data-gcdr-mode]')].map(x => x.getAttribute('data-gcdr-mode')), on: (m.querySelector('[data-gcdr-mode]:checked') || {}).getAttribute && m.querySelector('[data-gcdr-mode]:checked').getAttribute('data-gcdr-mode'), text: m.innerText } : null; }, null, 8000);
ok('11b. ✕ Deny sign-up → the in-page panel (no alert / confirm): Just deny (picked) · wrong / missing info · not a fit; Don\'t e-mail them', p0 && p0.modes.join() === 'plain,fix,fit' && p0.on === 'plain' && /Don't e-mail them/.test(p0.text) && /The e-mail goes to d@sample-gutter\.test/.test(p0.text) && !A.dialogs.length, { p0, d: A.dialogs });
await A.page().click('#gcdr-panel [data-gcdr-mode="fix"]');
await A.page().click('#gcdr-panel [data-gcdr-r="coi"]'); await A.page().click('#gcdr-panel [data-gcdr-r="license"]');
const reasonsShown = await A.ev(() => [...document.querySelectorAll('#gcdr-panel [data-gcdr-r]')].map(x => x.parentElement.textContent.trim()));
ok('11c. "wrong / missing info" lists the reasons to tick: COI, workers\' comp, W-9, company info, trade, license, other', reasonsShown.join('|') === 'COI missing / expired|Workers\' comp missing|W-9 missing|Wrong company info|Wrong trade|License|Other', reasonsShown);
await A.page().fill('#gcdr-panel [data-gcdr-note]', 'Your COI expired 12/1 — send the renewal. Add your TN license number.');
await A.ev(() => { const b = document.querySelector('#gcdr-panel .gcdr-box'); if (b) b.scrollTop = 0; });
await sleep(300);
await A.page().screenshot({ path: SHOTS + '/denyreason_1.png' });
await A.page().click('#gcdr-panel [data-gcdr="pv"]');
const pv = await H.waitFor(A, () => { const f = document.querySelector('#gcdr-panel [data-gcdr-pvf]'); const sj = document.querySelector('#gcdr-panel [data-gcdr-subj]'); return f && f.srcdoc ? { subj: sj && sj.textContent, html: f.srcdoc } : null; }, null, 10000);
ok('11d. 👁 Preview e-mail: the server\'s words — what to fix (COI, license), the note, the fix-and-resubmit link; nothing sent yet', pv && /please fix a few things/.test(pv.subj) && /Certificate of insurance \(COI\) missing or expired/.test(pv.html) && /Contractor license/.test(pv.html) && /send the renewal/.test(pv.html) && /\?go=fix/.test(pv.html) && !mailsTo('d@sample-gutter.test').length, pv && pv.subj);
await A.ev(() => { const f = document.querySelector('#gcdr-panel [data-gcdr-pv]'); if (f) f.scrollIntoView({ block: 'start' }); }); await sleep(900);
await A.ev(() => { try { document.querySelector('#gcdr-panel [data-gcdr-pvf]').contentWindow.scrollTo(0, 250); } catch (e) {} }); await sleep(300);
await A.page().screenshot({ path: SHOTS + '/denyreason_3.png' });
m0 = MAILS.length;
await A.page().click('#gcdr-panel [data-gcdr="go"]');
await H.waitFor(A, () => !document.getElementById('gcdr-panel') && !document.querySelector('.apx-row[data-k="bp:su:u_d"]'), null, 15000);
const pd = prof('u_d'), md = mailsTo('d@sample-gutter.test', m0);
ok('11e. ✕ Deny → s-bids-approve with the reason (fix: coi, license + note); the sub gets that e-mail; logged; the row is gone', CALLS.some(c => c.id === 'u_d' && c.approve === false && c.deny && c.deny.mode === 'fix' && c.deny.reasons.join() === 'coi,license' && /renewal/.test(c.deny.note) && c.deny.email === true && !c.preview) && md.length === 1 && /\?go=fix/.test(md[0].html) && pd.signupDenial.by === 'Wesley Johnson' && pd.signupDenial.emailed === true, { calls: CALLS.filter(c => c.id === 'u_d'), sd: pd.signupDenial });
/* 12. Just deny + Don't e-mail them */
m0 = MAILS.length;
await A.ev(() => [...document.querySelectorAll('.apx-row[data-k="bp:su:u_e"] button')].find(b => /Deny sign-up/.test(b.textContent)).click());
await H.waitFor(A, () => !!document.getElementById('gcdr-panel'), null, 8000);
await A.page().click('#gcdr-panel [data-gcdr-nomail]');
const p2 = await A.ev(() => ({ info: document.querySelector('#gcdr-panel [data-gcdr-info]').textContent, go: document.querySelector('#gcdr-panel [data-gcdr="go"]').textContent, pv: !!document.querySelector('#gcdr-panel [data-gcdr="pv"]') }));
ok('12a. "Don\'t e-mail them" → "Nothing is e-mailed", the button says ✕ Deny sign-up (no preview)', /Nothing is e-mailed/.test(p2.info) && p2.go === '✕ Deny sign-up' && !p2.pv, p2);
await A.page().click('#gcdr-panel [data-gcdr="go"]');
await H.waitFor(A, () => !document.querySelector('.apx-row[data-k="bp:su:u_e"]'), null, 15000);
ok('12b. Just deny without an e-mail → denied, logged (emailed false, staff chose not to), nothing sent', prof('u_e').bidsRevoked === true && prof('u_e').signupDenial.mode === 'plain' && prof('u_e').signupDenial.emailed === false && prof('u_e').signupDenial.emailOff === true && !mailsTo('e@sample-floor.test', m0).length, prof('u_e').signupDenial);
/* 13. the office */
const O = await open('office@grayco-cs.com');
const orow = await H.waitFor(O, () => { const r = document.querySelector('.apx-row[data-k="bp:su:u_b"] [data-gcdr-docs]'); return r ? { open: r.querySelectorAll('[data-gcdr-open]').length, dl: [...r.querySelectorAll('[data-gcdr-dl]')].map(a => ({ href: a.getAttribute('href'), dn: a.getAttribute('download') })) } : null; }, null, 40000);
ok('13a. the office (not an owner) gets ⬇ Download on each paper (no inline Open)', orow && orow.open === 0 && orow.dl.length === 1 && /^https:\/\/files\.test\/u\/u_b\/x1-coi\.pdf\?token=[^&]+&download=coi-vencido\.pdf$/.test(orow.dl[0].href) && orow.dl[0].dn === 'coi-vencido.pdf', orow);
await O.ev(() => [...document.querySelectorAll('.apx-row[data-k="bp:su:u_f"] button')].find(b => /Open \/ Review/.test(b.textContent)).click());
const sh = await H.waitFor(O, () => { const m = document.getElementById('gcbpa-sheet'); return m ? m.innerText : null; }, null, 8000);
ok('13b. 📋 Review shows "Documents they uploaded" (none yet for this one)', !!sh && /Documents they uploaded/.test(sh) && /No documents uploaded yet/.test(sh), sh);
m0 = MAILS.length;
await O.ev(() => document.querySelector('#gcbpa-sheet [data-bpa="no"]').click());
await H.waitFor(O, () => !!document.getElementById('gcdr-panel'), null, 8000);
await O.page().click('#gcdr-panel [data-gcdr="go"]');
await H.waitFor(O, () => !document.getElementById('gcdr-panel') && !document.getElementById('gcbpa-sheet'), null, 15000);
ok('13c. the sheet\'s ✕ Deny → the panel → Just deny: the short e-mail, logged as the office person', mailsTo('f@sample-hvac.test', m0).length === 1 && /not able to approve/.test(mailsTo('f@sample-hvac.test', m0)[0].html) && prof('u_f').signupDenial.by === 'Office Demo' && prof('u_f').signupDenial.mode === 'plain', prof('u_f').signupDenial);
ok('14. no page errors, no alert / confirm dialogs', ![A, O].some(x => errsOf(x).length || x.dialogs.length), [A, O].map(x => [errsOf(x), x.dialogs]));

/* 15. the bid site (the built subportal/ app, the same subportal.js): the sub fixes and sends it back */
const SBH = 'ieeonhpfahmwwecizdut.supabase.co', PW = { 'g@sample-glass.test': 'tok-sub-g', 'c@sample-tile.test': 'tok-sub-c' };
TOK['tok-sub-g'] = 'g@sample-glass.test';
mk('u_g', 'g@sample-glass.test', 'Sample Glass Co', { trades: ['Glass'], name: 'Gail Sample' });
await pa('s-bids-approve', { id: 'u_g', approve: false, deny: { mode: 'fix', reasons: ['coi', 'trade'], note: 'Your COI expired — and you picked Paint, but you do glass.' } }, 'tok-owner');
const bberr = [];
async function bidSite(email, q){
  const ctx = await A.b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 860 } });
  await ctx.route('**/*', async rt => {
    const rq = rt.request(), u = new URL(rq.url());
    if (u.host === SBH && u.pathname === '/auth/v1/token') { const b0 = JSON.parse(rq.postData() || '{}'); const tok = u.searchParams.get('grant_type') === 'password' ? (b0.password === 'Sample-pass-1' ? PW[String(b0.email).toLowerCase()] : '') : String(b0.refresh_token || '').replace(/^r-/, '');
      if (!tok || !TOK[tok]) return rt.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant"}' });
      return rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ access_token: tok, refresh_token: 'r-' + tok, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: { id: 'auth-' + tok, email: TOK[tok] } }) }); }
    if (u.host === SBH) return rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' });
    if (u.host !== 'bids.test') return rt.abort('blockedbyclient');
    if (u.pathname === '/.netlify/functions/subportal') { const r0 = await SPF.handler({ httpMethod: rq.method(), headers: Object.assign({ origin: 'https://bids.test', 'x-nf-client-connection-ip': ip() }, rq.headers()), body: rq.postData() || '' }); return rt.fulfill({ status: r0.statusCode, contentType: 'application/json', body: r0.body }); }
    if (/^\/\.netlify\/functions\//.test(u.pathname)) return rt.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    for (const base of [path.join(BUILD, 'subportal'), BUILD]) { const f = path.join(base, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (f.startsWith(base) && fs.existsSync(f) && fs.statSync(f).isFile()) return rt.fulfill({ path: f }); }
    return rt.fulfill({ path: path.join(BUILD, 'subportal/index.html'), contentType: 'text/html' });
  });
  const p = await ctx.newPage(); p.on('pageerror', e => bberr.push(String(e.message).slice(0, 200))); p.on('dialog', d => { bberr.push('dialog: ' + d.message()); d.dismiss().catch(() => {}); });
  await p.goto('https://bids.test/' + (q || ''));
  await p.waitForSelector('input[type=email]', { timeout: 30000 });
  await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'Sample-pass-1'); await p.press('input[type=password]', 'Enter');
  return p;
}
const G = await bidSite('g@sample-glass.test', '?go=fix');
const gb = await H.waitFor({ ev: (f, a) => G.evaluate(f, a) }, () => { const b = document.querySelector('[data-signup-fix="fix"]'); return b ? { text: b.innerText, reasons: [...b.querySelectorAll('[data-sf-reason]')].map(x => x.getAttribute('data-sf-reason')), up: [...b.querySelectorAll('[data-sf-up]')].map(x => x.getAttribute('data-sf-up')), edit: [...b.querySelectorAll('[data-sf-edit]')].map(x => x.getAttribute('data-sf-edit')), send: !!b.querySelector('[data-sf-send]'), waiting: !!document.getElementById('bids-waiting') } : null; }, null, 40000);
ok('15a. bid site (the e-mail\'s ?go=fix link, signed in): a banner on top — what to fix (COI, trade), GrayCo\'s note, 📷 Upload it / ✎ Edit my profile, ✅ Send it back to GrayCo', gb && gb.reasons.join() === 'coi,trade' && /you do glass/.test(gb.text) && gb.up.join() === 'insurance_general' && gb.edit.join() === 'trade' && gb.send && !gb.waiting && /Everything you entered is kept/.test(gb.text), gb);
await G.click('[data-sf-send]');
const gs = await H.waitFor({ ev: (f, a) => G.evaluate(f, a) }, () => !document.querySelector('[data-signup-fix]') && document.getElementById('bids-waiting') ? document.getElementById('bids-waiting').innerText : null, null, 15000);
ok('15b. ✅ Send it back → waiting for GrayCo again (the "Waiting for GrayCo approval" banner); the server has it resubmitted', !!gs && /Waiting for GrayCo approval/.test(gs) && prof('u_g').bidsRevoked === false && !!prof('u_g').resubmittedAt && (await bids('tok-owner')).some(b => b.id === 'u_g' && b.resubmitted && b.resubmitted.reasons.join() === 'Certificate of insurance (COI) missing or expired,Wrong trade'), { gs, p: prof('u_g').resubmittedAt });
await G.context().close();
const Cb = await bidSite('c@sample-tile.test');
const cbx = await H.waitFor({ ev: (f, a) => Cb.evaluate(f, a) }, () => { const b = document.querySelector('[data-signup-fix]'); return b ? { mode: b.getAttribute('data-signup-fix'), text: b.innerText, send: !!b.querySelector('[data-sf-send]') } : null; }, null, 40000);
ok('15c. after "Just deny": one short line ("GrayCo did not approve your sign-up"), nothing to resubmit', cbx && cbx.mode === 'plain' && /did not approve your sign-up/.test(cbx.text) && !cbx.send, cbx);
ok('15d. bid site: no page errors, no dialogs', !bberr.length, bberr);
await Cb.context().close();
await Promise.all([A, O].map(x => x.close()));
const n = R.filter(Boolean).length; console.log('DENYREASON ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
