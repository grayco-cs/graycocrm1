// test_CLAIMSTRAIGHT_fn.mjs — patch CLAIMSTRAIGHT (owner 12/24): a new claim from claims@ goes straight to the insurance PM, and the Senior Insurance PM
//   and the Admins get an app notice. By position, never by name; no text, no e-mail. Every other lead keeps the old rule. The real claim-inbox.js on a
//   made-up database (same set-up as test_CLAIMSMAIL_fn.mjs). Made-up people only.
//   Usage: node tools/tests/test_CLAIMSTRAIGHT_fn.mjs [root of the code to test]
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const ROOT = path.resolve(process.argv[2] || '.'), req = createRequire(path.join(ROOT, 'x.js')), FN = ROOT + '/netlify/functions/';
let pass = 0, fail = 0; const ok = (m, c, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 600))); };
Object.assign(process.env, { SUPABASE_SERVICE_KEY: 't', SUPABASE_SERVICE_ROLE_KEY: 't', SUPABASE_URL: 'https://sb.test', RESEND_API_KEY: 're_test', CLAIM_INBOX_INLINE: '1', CLAIM_INBOX_TOKEN: 'tok-test' }); delete process.env.ANTHROPIC_API_KEY; delete process.env.URL;
const T = { gc_kv: {}, gc_guard_kv: {}, gc_lead_inbox_kv: {} }, hits = {}, stored = {}, out = [], box = {}; let tick = 0, DOWN = 0, slow = {}, noSave = '';
const stamp = () => new Date(Date.now() + (++tick)).toISOString(), J = (v, st = 200, h) => new Response(JSON.stringify(v), { status: st, headers: Object.assign({ 'content-type': 'application/json' }, h) });
const STAFF = [{ email: 'admin.one@grayco-cs.com', name: 'Admin One', role: 'admin', active: true }, { email: 'desk@grayco-cs.com', name: 'Office Desk', role: 'office', active: true }, { email: 'ipm@grayco-cs.com', name: 'Insurance Project Manager', role: 'pm', active: true }];
globalThis.fetch = async (u, o = {}) => {
  u = String(u); const m = o.method || 'GET'; await new Promise(r => setTimeout(r, 1 + Math.random() * 4)); const U = new URL(u), q = U.searchParams;
  if (U.host === 'api.resend.com') { const p = U.pathname.split('/'), id = decodeURIComponent(p[3] || ''); if (m !== 'GET') { out.push(['mail', u]); return J({ id: 'x' }); }
    if (slow[id] > 0) { slow[id]--; return J({ message: 'slow down' }, 429, { 'retry-after': '0.01' }); } const x = box[id]; if (!x) return J({}, 404); return p[4] ? J({ data: x.attachments || [] }) : J(x); }
  if (U.host === 'files.test') { const k = U.pathname; if (slow[k] > 0) { slow[k]--; return J({}, 503); } return new Response(Buffer.from('%PDF-1.4 ' + k)); }
  if (U.host !== 'sb.test') { out.push([m, u.slice(0, 80)]); return J({}); }
  if (DOWN) return J({ message: 'down' }, 503);
  if (u.includes('/rpc/gc_guard_hit')) { const b = JSON.parse(o.body); hits[b.p_k] = (hits[b.p_k] || 0) + b.p_n; return J(hits[b.p_k]); }
  if (u.includes('/storage/')) { const k = U.pathname.split('/').pop(); stored[k] = (stored[k] || 0) + 1; return J({}); }
  const tb = U.pathname.split('/').pop(); if (tb === 'gc_staff') return J(q.get('email') ? STAFF.filter(x => 'eq.' + x.email === q.get('email')) : STAFF); if (!T[tb]) return J({ message: 'relation does not exist' }, 404);
  const R = T[tb], k = q.get('key') || '', one = k.startsWith('eq.') ? k.slice(3) : null;
  if (m === 'GET') { let ks = one !== null ? [one] : k.startsWith('in.') ? k.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')) : k.startsWith('like.') ? Object.keys(R).filter(x => x.startsWith(k.slice(5).replace(/\*$/, ''))) : Object.keys(R); ks = ks.filter(x => R[x]);
    if (q.get('value->>open')) ks = ks.filter(x => String(R[x].value.open) === q.get('value->>open').slice(3)); for (const w of ['merged', 'filed']) if (q.get('value->>' + w) === 'is.null') ks = ks.filter(x => R[x].value[w] == null); if (q.get('value->>at')) ks = ks.filter(x => String(R[x].value.at) >= q.get('value->>at').slice(4));
    if (q.get('order') === 'updated_at.asc') ks.sort((a, b) => R[a].updated_at < R[b].updated_at ? -1 : 1); const off = +q.get('offset') || 0; return J(ks.slice(off, off + (+q.get('limit') || 1000)).map(x => ({ key: x, value: R[x].value, updated_at: R[x].updated_at }))); }
  const b = JSON.parse(o.body || '{}'); if (noSave && (b.key || one) === noSave) return J({ message: 'timeout' }, 504);
  if (m === 'POST') { if (R[b.key] && !q.get('on_conflict')) return J({ code: '23505' }, 409); R[b.key] = { value: b.value, updated_at: b.updated_at || stamp() }; return J([b], 201); }
  if (m === 'PATCH') { const r = R[one], at = q.get('updated_at'); if (!r || (at && at !== 'eq.' + r.updated_at)) return J([]); R[one] = { value: b.value, updated_at: b.updated_at }; return J([R[one]]); }
  return J([]);
};
const put = (k, v) => { T.gc_kv[k] = { value: v, updated_at: stamp() }; }, kv = k => (T.gc_kv[k] || {}).value;
const claim = (id, no, who, adj) => ({ id, claimNumber: no, insured: who, address: '', phase: 'Submitted to carrier', adjuster: { name: 'Adjuster', email: adj }, notes: [], docs: [], suggestions: [] });
put('gc_claims', [claim('C1', 'TEST12345', 'Test Person', 'ada@carrier-example.com'), claim('C2', 'TEST99999', 'Other Person', 'bob@other-example.com')]); put('projects', []); put('users', [{ name: 'Admin One', email: 'admin.one@grayco-cs.com', role: 'Admin' }]); put('customers', [{ id: 1, email: 'curious@cust-example.com' }]);
const CI = req(FN + 'claim-inbox.js'), MG = req(FN + '_lib/mailguard.js'); let CM = null; try { CM = req(FN + '_lib/claimmail.js'); } catch (e) {} if (CM) CM.D.wait = ms => new Promise(r => setTimeout(r, Math.min(ms, 12)));
const pushes = []; let pushFails = false; try { const P = req(FN + '_lib/staffpush.js'); P.send = async (to, p, o) => { if (pushFails) throw new Error('push is down'); pushes.push({ to, p, o: o || {} }); return { sent: to.length }; }; } catch (e) {}
const SQ = req(FN + '_lib/staffquiet.js'); let clock = '2026-12-23T18:00:00Z'; SQ.D.now = () => Date.parse(clock);   /* a Wednesday noon in Memphis */
const PASS = d => ({ 'authentication-results': 'mx.test; spf=pass; dkim=pass header.d=' + d + '; dmarc=pass header.from=' + d }); let n = 0;
/* an e-mail lands in the mail service; the webhook only carries the envelope */
const mail = (from, subject, text, x = {}) => { const id = x.id || 'em' + (++n), e = (/<([^>]+)>/.exec(from) || [0, from])[1]; box[id] = { id, from, to: x.to || ['claims@grayco-cs.com'], cc: [], subject, text, created_at: x.at || new Date(Date.now() + n).toISOString(), message_id: x.mid || '<' + id + '@mail.test>', headers: x.h || PASS(e.split('@')[1]), attachments: x.a || [], reply_to: x.rt };
  const { text: _t, headers: _h, ...env } = box[id]; return { type: 'email.received', data: { ...env, email_id: id, attachments: (x.a || []).map(a => ({ id: a.id, filename: a.filename, content_type: a.content_type })) } }; };
const log0 = console.log, quiet = async f => { console.log = () => {}; try { return await f(); } finally { console.log = log0; } }, go = e => quiet(() => CI._test.processEvent(e));
const hook = e => quiet(() => CI.handler({ httpMethod: 'POST', queryStringParameters: { token: 'tok-test' }, headers: {}, body: JSON.stringify(e) })), inbox = () => kv('gc_claim_inbox') || [], C = id => kv('gc_claims').find(c => c.id === id), item = e => inbox().find(x => x.id === 'IN-' + e.data.email_id), S = o => JSON.stringify(o);
const logo = () => [{ id: 'L' + n, filename: 'image001.png', content_type: 'image/png', content: Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('logo'.repeat(200))]).toString('base64') }];
let e, r; const hour = () => { Object.keys(hits).forEach(k => { delete hits[k]; }); ['mg_blocks', 'mg_state'].forEach(k => { delete T.gc_guard_kv[k]; }); MG._reset(); };   /* another hour */

/* ── set-up ── */
const BI = req(FN + 'bid-inbox.js'), WI = req(FN + 'website-intake.js'), PL = req(FN + '_lib/pmlsa.js'), RA = req(FN + '_lib/roleassign.js');
const leads = () => (T.gc_lead_inbox_kv.gc_lead_inbox || {}).value || [], setLeads = v => { T.gc_lead_inbox_kv.gc_lead_inbox = { value: v, updated_at: stamp() }; }, adminT = 'admin.two@grayco-cs.com', admin1 = 'admin.one@grayco-cs.com';
const P1 = { email: 'ins.one@grayco-cs.com', name: 'Holder One', role: 'staff', profile: 'insurance', active: true }, P2 = { email: 'ins.two@grayco-cs.com', name: 'Holder Two', role: 'staff', profile: 'insurance', active: true }, SR = { email: 'ins.senior@grayco-cs.com', name: 'Holder Senior', role: 'staff', profile: 'insurance', position_id: 'senior_insurance_pm', active: true };
const PM = { email: 'plain.pm@grayco-cs.com', name: 'Plain Manager', role: 'staff', profile: 'project manager', position_id: 'pm', active: true };
const crew = async (...l) => { STAFF.length = 0; STAFF.push({ email: admin1, name: 'Admin One', role: 'admin', active: true }, { email: adminT, name: 'Admin Two', role: 'admin', active: true }, PM, ...l);
  put('users', STAFF.map(x => ({ name: x.name, email: x.email, role: x.role === 'admin' ? 'Admin' : x.position_id === 'pm' ? 'Project Manager' : 'Insurance', active: x.active !== false }))); hour(); try { req(FN + '_lib/positions-store.js').forget(); } catch (e) {} };
const to = () => [...new Set([].concat(...pushes.map(x => x.to)))].sort(), sentOut = () => out.filter(x => !/supabase|sb\.test/.test(S(x))).length;
const loss = (k, w) => 'New claim assignment. ' + (w || 'Roof leak') + '. Insured: Demo Person' + k + '\nPhone: 901-555-01' + (20 + k) + '\nLoss address: ' + (300 + k) + ' Demo Rd, Memphis, TN 38104\nClaim number: STRCL80' + k;
const claimMail = async (k, w, x) => { pushes.length = 0; out.length = 0; const m = mail('ada@carrier-example.com', 'New assignment ' + k, loss(k, w), x || {}); await go(m); return leads().find(y => (y.leadExtra || {}).claimNumber === 'STRCL80' + k) || {}; };
const noAsg = l => !l.pm && !l.pmEmail; let L;

console.log('1. one person is the insurance PM');
await crew(P1); L = await claimMail(1, 'Hail marks seen last month');
ok('the lead is theirs at once', L.pm === P1.name && L.pmEmail === P1.email, [L.pm, L.pmEmail, L.hold]);
ok('nothing is on hold, and it does not count as unassigned', !(L.hold && L.hold.state) && (L.leadExtra || {}).unassigned === false, [L.hold, (L.leadExtra || {}).unassigned]);
ok('the note says "Given to the insurance PM", no "Suggested"', /Given to the insurance PM/.test(S(L.notes)) && !/Suggested|assigns it/.test(S(L.notes)), L.notes);
ok('the app notice: the insurance PM and both Admins, nobody else', S(to()) === S([admin1, adminT, P1.email].sort()), to());
ok('the notice says who has it, by position', pushes.length > 0 && pushes.every(x => /insurance PM/i.test(x.p.body)) && !pushes.some(x => /waits in Leads/.test(x.p.body)), pushes.map(x => x.p));
ok('nothing by text or e-mail', sentOut() === 0, out);
{ const list = kv('gc_claims') ? leads() : []; const again = await claimMail(1); ok('the same claim by e-mail again: one lead, same person', leads().length === list.length && again.pm === P1.name, [leads().length, again.pm]); }

console.log('2. the ten-minute jobs later');
{ const crm = Object.assign({}, L, { id: 'LEADIN-' + String(L.id).replace(/^LI-/, ''), inboxId: L.id, name: L.title, leadKind: 'Insurance', stage: 'New Lead', createdAt: L.receivedAt });
  ok('its person counts (no rule gives it to somebody else, a water loss too)', !!L.pm && RA.personHas(L) && S(RA.due([Object.assign({}, L, { type: 'insurance', service: 'water mitigation', leadKind: 'mitigation' })], [], Date.now())) === '[]');
  T.gc_kv.gc_bid_alerts = undefined; delete T.gc_kv.gc_bid_alerts; out.length = 0; const A = BI._lib.alertsApi(); await quiet(() => A.sweepAssigned({ leads: [] }, Date.now())); const r1 = await quiet(() => A.sweepAssigned({ leads: [crm] }, Date.now()));
  ok('no "assigned to you" text or e-mail from the sweep', !!L.pm && r1.sent === 0 && sentOut() === 0, [r1, out]);
  const c = await PL.ctx({ staff: STAFF, users: kv('users') }).catch(() => null) || {}; ok('"Remove automatic PM assignments" does not list it', !!L.pm && !!PL.target && !PL.target(crm, Object.assign({ admin: {}, office: {}, mm: [], byName: {}, nameOf: {} }, c)), PL.target && PL.target(crm, Object.assign({ admin: {}, office: {}, mm: [], byName: {}, nameOf: {} }, c))); }

console.log('3. an admin gives it to somebody else');
{ const v = JSON.parse(S(leads())); const x = v.find(y => y.id === L.id); Object.assign(x, { pm: PM.name, pmEmail: PM.email, assignedBy: 'Admin One', assignManual: true }); setLeads(v); const y = await claimMail(1); ok('more mail on the claim: the admin\'s choice stays', y.pm === PM.name && y.assignedBy === 'Admin One', [y.pm, y.assignedBy]); }

console.log('4. several, nobody, not active');
await crew(P1, P2, SR); L = await claimMail(2);
ok('several and a Senior: the Senior Insurance PM has it and picks', L.pm === SR.name && L.pmEmail === SR.email && /Senior Insurance PM picks/.test(S(L.notes)), [L.pm, L.notes]);
ok('   the notice goes to the Senior and both Admins, app only', S(to()) === S([admin1, adminT, SR.email].sort()) && sentOut() === 0, [to(), out]);
await crew(P1, SR); L = await claimMail(3); ok('one insurance PM and a Senior: the insurance PM has it; he, the Senior and both Admins hear', L.pm === P1.name && S(to()) === S([admin1, adminT, P1.email, SR.email].sort()) && sentOut() === 0, [L.pm, to(), out]);
await crew(P1, P2); L = await claimMail(4); ok('several and no Senior: nobody has it yet, the Admins assign', noAsg(L) && to().includes(admin1) && to().includes(adminT), [L.pm, to()]);
await crew(); L = await claimMail(5); ok('nobody has the position: never a normal PM, the Admins assign', L.id && noAsg(L) && !(L.hold && L.hold.email === PM.email) && !to().includes(PM.email), [L.pm, L.hold, to()]);
await crew(Object.assign({}, P1, { active: false })); L = await claimMail(6); ok('the only one has left: the Admins assign', L.id && noAsg(L) && !to().includes(P1.email), [L.pm, to()]);
await crew(Object.assign({}, P1, { active: false }), P2); L = await claimMail(7); ok('one has left, one is here: the one who is here', L.pm === P2.name, L.pm);

await crew(SR); L = await claimMail(10); ok('the only insurance person has the Senior position: it is his at once', L.pm === SR.name && L.pmEmail === SR.email && /Given to the insurance PM/.test(S(L.notes)) && S(to()) === S([admin1, adminT, SR.email].sort()) && sentOut() === 0, [L.pm, L.notes, to()]);
{ const team = { leadRoles: { insurance: { name: P1.name, email: P1.email } } }; put('gc_team_settings', team); await crew(P1); L = await claimMail(11); ok('the one insurance PM also sits in the Senior seat (Leads settings): his at once', L.pm === P1.name && sentOut() === 0, [L.pm, L.hold]); delete T.gc_kv.gc_team_settings; }
await crew(SR, Object.assign({}, SR, { email: 'ins.senior2@grayco-cs.com', name: 'Holder Senior Two' })); L = await claimMail(12); ok('two Seniors and no insurance PM: the Admins assign', L.id && noAsg(L), L.pm);

console.log('5. at night');
await crew(P1); clock = '2026-12-24T05:00:00Z'; L = await claimMail(8, 'Hail marks seen last month'); ok('a quiet claim: kept for the morning notice (no "now")', L.pm === P1.name && pushes.length === 1 && !pushes[0].o.emergency && sentOut() === 0, [L.pm, pushes, out]);
L = await claimMail(9, 'EMERGENCY: burst pipe, water is coming in now'); ok('an emergency: at once, in the app only', L.pm === P1.name && pushes.length === 1 && pushes[0].o.emergency === true && S(to()) === S([admin1, adminT, P1.email].sort()) && sentOut() === 0, [L.pm, pushes, out]); clock = '2026-12-23T18:00:00Z';

console.log('6. every other lead: the old rule');
{ const r = await quiet(() => WI._lib.fileLead({ type: 'storm', name: 'Web Visitor', phone: '9015550177', email: 'web.visitor@cust-example.com', address: '9 Web Ln', city: 'Memphis', state: 'TN', zip: '38104', message: 'Hail damage, my insurance claim is open', carrier: 'Demo Mutual', claimNumber: 'WEBCL55501' }, {})); const x = leads().find(y => y.id === r.id) || {};
  ok('an insurance lead from the website: nobody has it, an admin or the office gives it', x.id && noAsg(x), [r.action, x.pm, x.hold]); }

console.log('\n' + (fail ? 'FAILED' : 'PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
