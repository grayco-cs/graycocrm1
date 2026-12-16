// test_DELCASCADE_fn.mjs <build-dir> — patch DELCASCADE, node only (the browser part is test_DELCASCADE.mjs).
// Owner 12/16 (the Leads table, 🗑 on a lead that is "On Portal"): "if I delete a job from here that's also on my portal, or from projects
// and it's on my portal, make sure it deletes from the whole system including the bid site and portals."
//   F. bid-hub op delcascade on qaa_world's in-memory Supabase (the REAL bid-hub.js + subportal.js):
//      a deleted CRM lead → its bid-site job is 🗄 archived (not purged), gone from the sub's open bids / sub portal list, its open plan
//      requests closed (kept); a deleted CRM job → the same for the bid job posted for it + the sub-portal plan requests on that job;
//      restore (on:false) → the posting is back exactly as it was; someone who may not take the job off the bid portal is refused;
//      zero e-mails, no bid-site message, nothing queued for subs or customers.
//   P. the customer portal (portal.js) and the sub portal job list (portal-access.js) on custportal_world (a child process: the two
//      worlds each own globalThis.fetch): a deleted job (its delete mark) and an archived job (portalOff) are hidden, the link row is kept
//      (not revoked), and the job is back with the same link when the mark is cleared.
// Made-up people, jobs and addresses only; nothing leaves the machine.
import path from 'path'; import { createRequire } from 'module'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] && !/^--/.test(process.argv[2]) ? process.argv[2] : '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const done = () => { const bad = R.filter(x => !x).length; console.log('\n' + (R.length - bad) + '/' + R.length + ' passed'); process.exit(bad ? 1 : 0); };

if (process.argv.includes('--portal')) {
  /* ═══════════════════ P. the customer portal + the sub portal job list ═══════════════════ */
  const W = await import(path.join(BUILD, 'tools/tests/custportal_world.mjs'));
  const FN = path.join(BUILD, 'netlify/functions');
  const PA = require(FN + '/portal-access.js');
  const S = W.S, TOK = { 'x-portal-token': S.link };
  const reset = () => { W.resetCaches(); try { PA._core._reset(); } catch (e) {} };
  W.setDay(); W.seedSample({ photos: 4, crmDocs: false }); reset();
  const view = async () => (await W.handlerCall('portal', { action: 'view' }, TOK));
  const shown = v => v.status === 200 && JSON.stringify(v.data).includes('Roof & Kitchen');
  const subJobs = async () => { reset(); const data = await PA._acct.crmData(true); const sub = PA._acct.subById(data, 'SUB1'); return sub ? PA._subreply.subJobs(data, sub).map(p => p.id) : null; };
  const editJob = o => { const l = W.get('projects'); Object.assign(l.find(x => x.id === S.pid), o); W.put('projects', l); reset(); };
  const linkRow = () => (W.TABLES.gc_portal || []).find(r => r.token === S.link);
  const M0 = W.RESEND.length;
  let v = await view();
  ok('P0 before: the customer portal shows the job; the sub (Ridgeline Framing) has it on their sub portal job list', shown(v) && (await subJobs() || []).includes(S.pid), { st: v.status, jobs: await subJobs() });
  /* the CRM's job delete: a delete mark (gc_tombstones) — another computer's union push can still have the job in the cloud's projects list */
  W.put('gc_tombstones', { ['projects:' + S.pid]: new Date().toISOString() }); reset();
  v = await view();
  ok('P1 a DELETED job (its delete mark) is off the customer portal, even while a stale copy is still in the cloud\'s projects list', v.status !== 200 || !shown(v), { st: v.status, body: v.raw.slice(0, 160) });
  ok('P2 … and off the sub\'s sub portal job list', !(await subJobs() || []).includes(S.pid), await subJobs());
  ok('P3 archived, not purged: the portal link row is kept and NOT revoked (the same link works again on restore)', !!linkRow() && linkRow().revoked === false, linkRow());
  W.put('gc_tombstones', {}); reset();
  v = await view();
  ok('P4 restore (the job\'s delete mark cleared) → the same link shows the job again; the sub has it again', shown(v) && (await subJobs() || []).includes(S.pid), { st: v.status });
  /* the CRM's 📦 Archive job → portalOff on the job */
  editJob({ portalOff: { at: new Date().toISOString(), by: 'admin.sample@grayco-cs.com', why: 'archived' } });
  v = await view();
  ok('P5 an ARCHIVED job (portalOff) is off the customer portal', v.status !== 200 || !shown(v), { st: v.status, body: v.raw.slice(0, 160) });
  ok('P6 … and off the sub portal job list', !(await subJobs() || []).includes(S.pid), await subJobs());
  editJob({ portalOff: null });
  v = await view();
  ok('P7 ↩ Put back (portalOff cleared) → back on both portals, same link', shown(v) && (await subJobs() || []).includes(S.pid) && linkRow().revoked === false, { st: v.status });
  ok('P8 zero e-mails to the customer or the sub through all of it', W.RESEND.length === M0, W.RESEND.slice(M0).map(m => m && m.subject));
  done();
} else {
  /* ═══════════════════ F. the bid site (bid-hub op delcascade) ═══════════════════ */
  const W = await import('./qaa_world.mjs');
  const { DB, ACC, TOK, putRow, rowData, rowsOf } = W;
  W.install();
  const MAIL = []; const f0 = globalThis.fetch;
  globalThis.fetch = async (url, init) => { const u = new URL(String(url)); if (u.host === 'api.resend.com' || /twilio|telnyx|textbelt/.test(u.host)) { MAIL.push({ host: u.host, body: String(init && init.body || '').slice(0, 200) }); return { ok: true, status: 200, json: async () => ({ id: 'm' }), text: async () => '{}' }; } return f0(url, init); };
  Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
  ['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].forEach(k => delete process.env[k]);
  const F = W.fns(BUILD);
  const DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
  const OWN = 'wjohnson@grayco-cs.com', OTHER = 'ozzie.other@grayco-cs.com', SUBE = 'al@alpha.test';
  W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('gc_automation_pause', { on: false });
  W.H.cset('users', [{ id: 'u-wesley', name: 'Demo Owner', email: OWN, role: 'Admin', active: true }, { id: 'u-ozzie', name: 'Ozzie Other', email: OTHER, role: 'Crew', active: true }]);
  W.H.cset('projects', [{ id: 'P_DC1', name: 'Sample Clinic Remodel', client: 'Sample Clinic LLC', address: '100 Sample Pkwy, Memphis, TN', status: 'active', pm: 'Demo Owner', autoPO: 'S7001' }]);
  W.H.cset('leads', [{ id: 'L_DC1', name: 'Sample Warehouse Reroof', stage: 'On Portal' }, { id: 'L_KEEP', name: 'Sample Keep Lead', stage: 'On Portal' }]);
  DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: OTHER, name: 'Ozzie Other', role: 'staff', active: true });
  putRow('users', 'u_a', { id: 'u_a', role: 'sub', approved: true, email: SUBE, name: 'Al Alpha', company: 'Alpha Drywall LLC', trades: ['Drywall'], authUserId: 'auth-u_a' }, { user_id: 'u_a', email: SUBE });
  ACC[OWN] = { pw: 'Admin-Pass-1', id: 'auth-owner' }; ACC[SUBE] = { pw: 'Sub-Pass-1', id: 'auth-u_a' };
  [OWN, OTHER, SUBE].forEach(e => { TOK['tok-' + e] = e; });
  const job = (id, x) => putRow('jobs', id, Object.assign({ id, status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(7), bidDueTime: '14:00', tradesSought: 'Drywall', tradesPicked: true, createdAt: ago(72), postedAt: ago(48), postedBy: OWN, personOpenedAt: ago(48) }, x), { job_id: id });
  job('JL', { title: 'Sample Warehouse Reroof', address: '200 Sample Dock Rd', crmLeadId: 'L_DC1' });
  job('JP', { title: 'Sample Clinic Remodel', address: '100 Sample Pkwy', crmProjectId: 'P_DC1', crmProjectName: 'Sample Clinic Remodel' });
  job('JK', { title: 'Sample Keep Lead', address: '300 Sample Way', crmLeadId: 'L_KEEP' });
  putRow('invites', 'inv_jl', { id: 'inv_jl', jobId: 'JL', email: SUBE, trades: ['Drywall'], at: ago(40) }, { job_id: 'JL', email: SUBE });
  putRow('planreqs', 'JL__u_a', { id: 'JL__u_a', jobId: 'JL', userId: 'u_a', email: SUBE, company: 'Alpha Drywall LLC', needs: ['plans'], at: ago(20), status: 'open', notifiedAt: '' }, { job_id: 'JL', user_id: 'u_a', email: SUBE });
  putRow('planreqs', 'crm_P_DC1__SUB9', { id: 'crm_P_DC1__SUB9', jobId: 'crm:P_DC1', pid: 'P_DC1', userId: 'sub:SUB9', email: 'sam@sampleframing.test', company: 'Sample Framing', needs: ['plans'], at: ago(10), status: 'open', notifiedAt: '', via: 'portal-job' }, { job_id: 'crm:P_DC1', user_id: 'sub:SUB9', email: 'sam@sampleframing.test' });
  let ipN = 0; const ip = () => '10.8.' + Math.floor(++ipN / 250) + '.' + (ipN % 250);
  const bid = async (email, action, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.grayco-cs.com', authorization: 'Bearer tok-' + email, 'x-nf-client-connection-ip': ip() }, body: JSON.stringify(Object.assign({ action }, body || {})) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
  const hub = async (email, body) => { const r = await F.hub.handler({ httpMethod: 'POST', headers: { origin: 'https://app.local', authorization: 'Bearer tok-' + email }, queryStringParameters: {}, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j, raw: String(r.body).slice(0, 400) }; };
  const hubList = async () => { const r = await F.hub.handler({ httpMethod: 'GET', headers: { origin: 'https://app.local', authorization: 'Bearer tok-' + OWN }, queryStringParameters: { jobs: '1' } }); return JSON.parse(r.body).jobs || []; };
  const subIds = async () => { const s = await bid(SUBE, 'load', { keys: ['jobs'] }); return (s.j.data && s.j.data.jobs || []).map(x => x.id); };
  const queue = () => { let v = W.H.cget ? W.H.cget('gc_approval_queue') : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return Array.isArray(v) ? v : (v && Array.isArray(v.v) ? v.v : []); };
  const M0 = MAIL.length, Q0 = queue().length, MSG0 = rowsOf('messages').length;

  let ids = await subIds();
  ok('F0 before: the sub sees the lead\'s posting (JL), the job\'s posting (JP) and another lead\'s (JK) in open bids', ['JL', 'JP', 'JK'].every(x => ids.includes(x)), ids);
  /* someone who may not take a job off the bid portal (not admin / estimator / office / the job's PM or poster) */
  let r = await hub(OTHER, { op: 'delcascade', kind: 'lead', id: 'L_DC1' });
  ok('F1 a staff member who may not take it off the bid portal is refused; nothing changes', rowData('jobs/JL').status === 'open' && !(r.j && r.j.jobs && r.j.jobs.length), r.raw);
  /* the owner deletes the lead (🗑 on Leads) */
  r = await hub(OWN, { op: 'delcascade', kind: 'lead', id: 'L_DC1' });
  const jl = rowData('jobs/JL');
  ok('F2 lead deleted → its bid-site job is taken off (op delcascade answers with it)', r.code === 200 && r.j.ok === true && JSON.stringify(r.j.jobs) === '["JL"]', r.raw);
  ok('F3 archived, not purged: the job row is still there, 🗄 archived, its earlier state kept (archivedFrom) and why (cascade: the lead)', !!jl && jl.status === 'archived' && jl.archivedFrom && jl.archivedFrom.status === 'open' && jl.archivedFrom.visibility === 'public' && jl.cascade && jl.cascade.kind === 'lead' && jl.cascade.id === 'L_DC1', jl);
  ids = await subIds();
  ok('F4 the sub no longer sees it in open bids / their sub portal list; the other lead\'s job and the project\'s job are untouched', !ids.includes('JL') && ids.includes('JK') && ids.includes('JP') && rowData('jobs/JK').status === 'open', ids);
  const pr = rowData('planreqs/JL__u_a');
  ok('F5 its open plan request is closed (kept, not deleted)', !!pr && pr.status === 'closed' && !!pr.closedAt && /deleted/.test(pr.closedHow || ''), pr);
  let hl = (await hubList()).find(x => x.id === 'JL');
  ok('F6 the CRM\'s 🏗 Bid portal lists it under 🗄 Archived (restorable any time — not the 30-day 🗑 Deleted)', !!hl && hl.archived === true, hl && { archived: hl.archived, deleted: hl.deleted, why: hl.archivedReason });
  r = await hub(OWN, { op: 'delcascade', kind: 'lead', id: 'L_DC1' });
  ok('F7 a second call (two computers, a retry) changes nothing', r.code === 200 && (r.j.jobs || [1]).length === 0 && rowData('jobs/JL').status === 'archived', r.raw);
  /* the lead restored (Undo / Recently deleted) */
  r = await hub(OWN, { op: 'delcascade', kind: 'lead', id: 'L_DC1', on: false });
  const jl2 = rowData('jobs/JL');
  ok('F8 lead restored → the posting is back exactly as it was (open, public), the cascade marks gone', r.code === 200 && JSON.stringify(r.j.jobs) === '["JL"]' && jl2.status === 'open' && jl2.visibility === 'public' && !jl2.cascade && !jl2.archivedAt, { r: r.raw, jl2 });
  ok('F9 … and the sub sees it again (the invite was never touched)', (await subIds()).includes('JL') && rowsOf('invites').some(x => x.id === 'inv_jl'));
  /* the owner deletes the job (Projects 🗑) */
  r = await hub(OWN, { op: 'delcascade', kind: 'job', id: 'P_DC1', how: 'deleted' });
  const jp = rowData('jobs/JP');
  ok('F10 job deleted → the bid job posted for it is archived (kept, why: the job)', r.code === 200 && JSON.stringify(r.j.jobs) === '["JP"]' && jp.status === 'archived' && jp.cascade && jp.cascade.kind === 'job' && jp.cascade.id === 'P_DC1', r.raw);
  ok('F11 the sub-portal plan request on that job (crm:P_DC1) is closed, kept', rowData('planreqs/crm_P_DC1__SUB9') && rowData('planreqs/crm_P_DC1__SUB9').status === 'closed', rowData('planreqs/crm_P_DC1__SUB9'));
  ids = await subIds();
  ok('F12 the sub no longer sees the job; the restored lead\'s job is still there', !ids.includes('JP') && ids.includes('JL'), ids);
  r = await hub(OWN, { op: 'delcascade', kind: 'job', id: 'P_DC1', on: false });
  ok('F13 job restored → its posting is back (open, public) and the sub sees it', rowData('jobs/JP').status === 'open' && rowData('jobs/JP').visibility === 'public' && (await subIds()).includes('JP'), rowData('jobs/JP'));
  /* a job taken off by hand (📢 Take off) is not "restored" by a CRM restore */
  await hub(OWN, { op: 'unpost', jobId: 'JK' });
  r = await hub(OWN, { op: 'delcascade', kind: 'lead', id: 'L_KEEP', on: false });
  ok('F14 a CRM restore only brings back what the delete took off (a posting a person took off by hand stays off)', rowData('jobs/JK').status === 'archived' && r.code === 200 && (r.j.jobs || [1]).length === 0, r.raw);
  ok('F15 ZERO e-mails or texts to subs or customers, no bid-site message, nothing queued on ✅ Approvals', MAIL.length === M0 && rowsOf('messages').length === MSG0 && queue().length === Q0, { mail: MAIL.slice(M0), msgs: rowsOf('messages').length - MSG0, q: queue().length - Q0 });

  /* P. the portals (a child process: custportal_world has its own fetch) */
  console.log('\nP. the customer portal + the sub portal job list');
  const me = fileURLToPath(import.meta.url);
  const c = spawnSync(process.execPath, [me, BUILD, '--portal'], { encoding: 'utf8', env: process.env, timeout: 180000 });
  const out = String(c.stdout || '') + String(c.stderr || '');
  out.split('\n').filter(l => /^(PASS|FAIL) /.test(l)).forEach(l => { console.log(l); R.push(/^PASS /.test(l)); });
  ok('P the portal part ran to the end', c.status === 0 || /passed/.test(out), out.slice(-600));
  done();
}
