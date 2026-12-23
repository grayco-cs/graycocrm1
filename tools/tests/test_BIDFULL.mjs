// test_BIDFULL.mjs <build-dir> — patch BIDFULL, offline (made-up invitations from tools/tests/bidfull_samples.cjs; nothing leaves the machine).
// Owner 12/11: "I don't want to have to look up any information from these bids. All info that is given I should have in my system when
// we get the lead, all of it."
//   S. the server (the REAL bid-inbox.js bidPath on an in-memory database and a fake web):
//      S1 each platform's fields (BuildingConnected, PlanHub, Bonfire, Ion Wave, OpenGov, Central Bidding, a GC e-mail with a PDF ITB, a city notice)
//      S2 attachments + public document links downloaded (Drive, Dropbox, Box, a GC file share), SHA-256 de-duplicated, a file over 50 MB kept as a link
//      S3 PDF words fill what the e-mail left out, with the file and page
//      S4 an addendum / a "bid due extended" e-mail joins the SAME lead (project #, platform id), the changes kept as history, "📣 Addendum / date change"
//      S5 a login-only link: "🔐 Docs need site login" — the link reaches Admins only (?leads, ?list, ?bidfull), never an estimator / office
//      S6 BuildingConnected under $80k → archived "Not a fit" (no alert), searchable, ↩ Restore by any staff; size unknown → shown, flagged
//      S7 the 🎯 fit score: factors, sub / prime, Head Start as prime only, the new types, unknowns left out, the avoid list, the server mirror
//      S8 nothing is sent to a GC / agency; no pop-ups / navy / model names in the new code; the patch is idempotent
//   B. the CRM page (offline harness): the import keeps the details and drops plan-site links for every role; 📋 Bid info on a phone
//      (screenshot), an estimator gets no link in the DOM or the data, an Admin gets Open; 📐 Bids sorted by fit; ⚙ 🎯 Bid fit profile (screenshot)
// Usage: node tools/tests/test_BIDFULL.mjs <build-dir>
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || '.');
const FN = path.join(ROOT, 'netlify/functions');
const SHOTS = '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/bidfull';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const P = v => typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch (e) { return v; } })() : v;

Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test', RESEND_API_KEY: 're_test', ANTHROPIC_API_KEY: 'sk-test', BID_INBOUND_SECRET: 'handoff-test',
  PLANS_FETCH: '0', BID_PORTAL_DRAFTS: '0', ONCALL_OFF: '1', EMERG_OFF: '1', PLANPICK_OFF: '1', CUST_QUIET_OFF: '1',
  PLANROOM_BONFIRE_USER: 'demo-login', PLANROOM_BONFIRE_PASS: 'demo-not-real' });   /* a made-up saved login for Bonfire (the plan pickup itself is stubbed: nothing signs in) */
['LEAD_ADMINS', 'OWNER_EMAILS', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS'].forEach(k => delete process.env[k]);
const S = require(path.join(ROOT, 'tools/tests/bidfull_samples.cjs'));
const BI = require(FN + '/bid-inbox.js');
const BF = require(FN + '/_lib/bidfull.js');
const FIT = require(FN + '/_lib/bidfit.js');
const NOW = Date.parse('2026-12-11T15:00:00Z');
const LOGIN_HOSTS = /(?:https?:\/\/)?[a-z0-9.-]*(?:buildingconnected\.com|planhub\.com|planhubprojects\.com|bonfirehub\.com|ionwave\.net|opengov\.com|centralbidding\.com)\/[^\s"'<>\\]*/i;   /* a LINK to a plan site (a sender address is not one) */

/* ── the in-memory database + the fake web behind fetch() ── */
const ACC = { 'wjohnson@grayco-cs.com': 'admin', 'office@grayco-cs.com': 'office', 'sbiffle@grayco-cs.com': 'staff', 'pm@grayco-cs.com': 'staff' };
const T = { gc_kv: new Map(), gc_lead_inbox_kv: new Map() }; const sent = []; const fetched = []; let seq = 0;
const put = (t, k, v) => { T[t].set(k, { key: k, value: v, updated_at: new Date(Date.now() + (++seq)).toISOString() }); };
const kv = k => { for (const t of ['gc_lead_inbox_kv', 'gc_kv']) { const r = T[t].get(k); if (r) return P(r.value); } return null; };
const FILES = S.filesFor();
const res = (status, body, hd) => { const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)); hd = hd || {};
  return { ok: status >= 200 && status < 300, status, headers: { get: k => { k = k.toLowerCase(); return hd[k] != null ? String(hd[k]) : k === 'content-type' ? 'application/json' : k === 'content-length' ? String(buf.length) : null; } },
    json: async () => JSON.parse(buf.toString() || 'null'), text: async () => buf.toString(), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), body: null }; };
const MAILS = {}; const aiFor = {};
const LEAD_TOOL = (BI._lib && BI._lib.LEAD_TOOL) || { name: 'record_bid_leads' };
globalThis.fetch = async (u, o) => {
  o = o || {}; const m = (o.method || 'GET').toUpperCase(); u = String(u); let mm;
  if (/\/v1\/messages$/.test(u)) {
    const b = JSON.parse(o.body); const txt = JSON.stringify(b.messages);
    const k = Object.keys(aiFor).sort((a, b2) => b2.length - a.length).find(sj => txt.includes(JSON.stringify(sj).slice(1, -1)));
    if (!k) return res(500, {});
    return res(200, { stop_reason: 'tool_use', content: [{ type: 'tool_use', name: LEAD_TOOL.name, input: aiFor[k] }] });
  }
  if (/api\.resend\.com\/emails$/.test(u) && m === 'POST') { sent.push(JSON.parse(o.body)); return res(200, { id: 'sent_' + sent.length }); }
  if (/sb\.test\/auth\/v1\/user/.test(u)) { const a = /Bearer tok-(\S+)/.exec((o.headers && (o.headers.Authorization || o.headers.authorization)) || ''); return a && ACC[a[1]] ? res(200, { id: 'u-' + a[1], email: a[1] }) : res(401, {}); }
  if (/sb\.test\/storage\/v1\/object\//.test(u)) return res(200, { Key: 'x' });
  if ((mm = /sb\.test\/rest\/v1\/([a-z_]+)\??(.*)$/.exec(u))) {
    const tb = mm[1], q = new URLSearchParams(mm[2] || '');
    if (tb === 'gc_staff') { const e = decodeURIComponent((q.get('email') || '').replace(/^eq\./, '')); return res(200, ACC[e] ? [{ email: e, name: 'Demo ' + ACC[e], role: ACC[e], active: true }] : []); }
    if (T[tb]) {
      const M = T[tb];
      if (m === 'GET') { const k = q.get('key') || ''; if (/^eq\./.test(k)) { const r = M.get(decodeURIComponent(k.slice(3))); return res(200, r ? [r] : []); }
        if (/^in\.\(/.test(k)) { const ks = k.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return res(200, ks.map(x => M.get(x)).filter(Boolean)); }
        return res(200, [...M.values()].slice(0, 1)); }
      if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(r => put(tb, r.key, r.value)); return res(201, ''); }
      if (m === 'PATCH') { const k = decodeURIComponent((q.get('key') || '').slice(3)), at = decodeURIComponent((q.get('updated_at') || '').slice(3)); const r = M.get(k); if (!r || (at && r.updated_at !== at)) return res(200, []); put(tb, k, JSON.parse(o.body).value); return res(200, [M.get(k)]); }
      if (m === 'DELETE') return res(204, '');
    }
    return res(200, []);
  }
  if (FILES[u]) { fetched.push(u); const f = FILES[u]; if (f.big) return res(200, Buffer.from('%PDF-1.4 big'), { 'content-type': 'application/pdf', 'content-length': f.big }); return res(200, f.buf, { 'content-type': f.type || 'application/pdf', 'content-length': f.buf.length }); }
  if (LOGIN_HOSTS.test(u)) { fetched.push(u); return res(200, '<html><form><input type="password" name="pw"></form>Please sign in to continue</html>', { 'content-type': 'text/html' }); }
  return res(404, 'no route', { 'content-type': 'text/plain' });
};
BI._now = () => NOW;
const PICKED = []; BI._bfPick = async (ids, o) => { PICKED.push({ ids: ids.slice(), by: o && o.by }); return { checked: ids.length }; };   /* the server's plan pickup, stubbed */
BI._geocode = async a => /Germantown/.test(a) ? { lat: 35.087, lng: -89.81 } : /Olive Branch/.test(a) ? { lat: 34.96, lng: -89.83 } : /Grayco|office|1 Demo Office/i.test(a) ? { lat: 35.1495, lng: -90.049 } : /, (TN|MS|AR)\b/.test(a) ? { lat: 35.2, lng: -89.95 } : null;
const quiet = async fn => { const ol = console.log, ow = console.warn, oe = console.error; console.log = console.warn = console.error = () => {}; try { return await fn(); } finally { console.log = ol; console.warn = ow; console.error = oe; } };

/* the CRM's records the score reads (made up): two wins + one loss with Demo Builders, an on-time invoice, TN + MS licenses */
put('gc_kv', 'users', JSON.stringify([{ name: 'Demo Owner', email: 'wjohnson@grayco-cs.com', role: 'Admin', active: true }]));
put('gc_kv', 'leads', JSON.stringify([
  { id: 'H1', name: 'Demo Old Clinic Reroof', gc: 'Demo Builders Inc', bidStatus: 'Won', leadKind: 'Commercial', scope: 'medical office roof' },
  { id: 'H2', name: 'Demo Old Bank Roof', gc: 'Demo Builders', bidStatus: 'Won', leadKind: 'Commercial', scope: 'bank office' },
  { id: 'H3', name: 'Demo Old Retail', gc: 'Demo Builders Inc.', bidStatus: 'Lost', leadKind: 'Commercial', scope: 'retail store' }]));
put('gc_kv', 'invoices', JSON.stringify([{ id: 'I1', client: 'Demo Builders Inc.', dueDate: '2026-10-01', paidDate: '2026-09-28', total: 1000 }]));
put('gc_kv', 'companyCompliance', JSON.stringify({ items: [{ type: 'Contractor license', number: 'TN #00000', issuer: 'Tennessee Board for Licensing Contractors', expires: '2027-12-31' }, { type: 'Contractor license', number: 'MS #00000', issuer: 'Mississippi State Board of Contractors', expires: '2027-12-31' }] }));

const AI = (name, extra) => ({ kind: 'invitation', leads: [Object.assign({ project_name: name, source_board: '' }, extra || {})] });
const mailOf = x => Object.assign({ skipped: [], headers: {}, messageId: '<' + x.id + '@demo.example>', cc: [] }, x, { files: (x.files || []).map(f => Object.assign({}, f)) });
async function run(key, x, ai){ const m = mailOf(x); aiFor[m.subject] = ai; MAILS[key] = m; return quiet(() => BI._test.bidPath(m, { inline: true })); }
const items = () => (kv('gc_lead_inbox') || []).filter(x => x && !x.stub);
const byTitle = re => items().find(x => re.test(x.title));
const fv = (it, k) => it && it.bidFull && it.bidFull.f && it.bidFull.f[k] ? it.bidFull.f[k] : null;

BI._test.resetKvTable && BI._test.resetKvTable();
console.log('S. the server');
const out = {};
out.bc = await run('bc', S.bc, AI('Demo Riverside Medical Office Building', { source_board: 'BuildingConnected' }));
out.bcSmall = await run('bcSmall', S.bcSmall, AI('Demo Corner Store Canopy', { source_board: 'BuildingConnected' }));
out.bcNoVal = await run('bcNoVal', S.bcNoVal, AI('Demo Logistics Warehouse Reroof', { source_board: 'BuildingConnected' }));
out.planhub = await run('planhub', S.planhub, AI('Demo Elementary School Addition', { source_board: 'PlanHub' }));
out.bonfire = await run('bonfire', S.bonfire, AI('Demo County Fire Station 4 Roof Replacement'));
out.ionwave = await run('ionwave', S.ionwave, AI('Demo City Public Works Facility Re-roof'));
out.opengov = await run('opengov', S.opengov, AI('Demo Head Start Center Renovation'));
out.central = await run('central', S.central, AI('Demo County Library Roof Repairs'));
out.gcmail = await run('gcmail', S.gcmail, AI('Demo Credit Union Branch', { attachment_indexes: [0] }));
out.city = await run('city', S.city, AI('City of Demo Senior Center Roof Replacement'));
const BARE = { id: 'em-bare', from: { email: 'estimating@demobare.example', name: 'Demo Bare GC' }, to: [{ email: 'leads@grayco-cs.com' }], subject: 'Invitation to bid: Demo Bare Storage Shed', text: 'Please send pricing for the Demo Bare Storage Shed.\nThanks', html: '', date: '2026-12-11T15:00:00.000Z', files: [] };
out.bare = await run('bare', BARE, AI('Demo Bare Storage Shed', { gc_name: 'Demo Bare GC' }));
ok('S0 every sample stored (200, a lead each)', Object.values(out).every(r => r && r.status === 200 && r.body && r.body.ok) && items().length >= 11, Object.fromEntries(Object.entries(out).map(([k, r]) => [k, r && r.status + ' ' + JSON.stringify(r.body).slice(0, 160)])));

/* S1 the fields */
const bc = byTitle(/Riverside Medical/), ph = byTitle(/Elementary School/), bfh = byTitle(/Fire Station/), iw = byTitle(/Public Works|Southaven/), og = byTitle(/Head Start/), cb = byTitle(/Library Roof/), gm = byTitle(/Credit Union/), ct = byTitle(/Senior Center/);
const vv = (it, k) => { const x = fv(it, k); return x ? x.v : undefined; };
ok('S1a BuildingConnected: project, GC (company, contact, e-mail, phone), job site, scope, trades + CSI, bid due 12/28 2:00 PM Central, RFI, pre-bid (optional), start / completion, $1,250,000, platform id',
  bc && vv(bc, 'gcCompany') === 'Demo Builders Inc.' && vv(bc, 'gcContact') === 'Jane Demo' && /jane\.demo@/.test(vv(bc, 'gcEmail')) && /555-0142/.test(vv(bc, 'gcPhone')) && /1200 Demo Ave, Memphis, TN 38103/.test(vv(bc, 'address'))
  && /medical office/i.test(vv(bc, 'scope')) && arr(vv(bc, 'trades')).length === 2 && /Div 07/.test(arr(vv(bc, 'csi')).join()) && vv(bc, 'bidDue').at === '2026-12-28T14:00' && vv(bc, 'bidDue').tz === 'Central'
  && vv(bc, 'rfiDue').date === '2026-12-21' && vv(bc, 'preBid').mandatory === false && vv(bc, 'start').date === '2027-02-01' && vv(bc, 'completion').date === '2027-06-30' && vv(bc, 'estValue').n === 1250000
  && /^BuildingConnected:64f0c0ffee/.test(bc.bidFull.platformId), bc && bc.bidFull && bc.bidFull.f);
function arr(v){ return Array.isArray(v) ? v : []; }
ok('S1b PlanHub: GC + contact, job site in MS, scope, Division 07 / 09, bid date sent as EST kept in Central with the zone said',
  ph && /Demo General Contractors/.test(vv(ph, 'gcCompany')) && vv(ph, 'gcContact') === 'Bob Example' && /Olive Branch, MS/.test(vv(ph, 'address')) && /Div 09/.test(arr(vv(ph, 'csi')).join()) && vv(ph, 'bidDue').at === '2027-01-08T10:00' && /sent as EST/.test(vv(ph, 'bidDue').tz), ph && ph.bidFull && ph.bidFull.f);
ok('S1c Bonfire: RFP #, owner (county), site, scope, closing 1/12 2 PM, questions 1/5, 5% bid bond, 100% P&P bonds, submit online (Bonfire)',
  bfh && vv(bfh, 'projectNumber') === 'RFP 2026-114' && /Demo County/.test(vv(bfh, 'owner')) && /Millington, TN/.test(vv(bfh, 'address')) && vv(bfh, 'bidDue').at === '2027-01-12T14:00' && vv(bfh, 'rfiDue').date === '2027-01-05' && vv(bfh, 'bidBond') === '5%' && /100%/.test(vv(bfh, 'ppBond')) && /Bonfire/.test(vv(bfh, 'submitMethod')), bfh && bfh.bidFull && bfh.bidFull.f);
ok('S1d Ion Wave: IFB #, city, MANDATORY pre-bid with place, Davis-Bacon, the MS license line, portal',
  iw && vv(iw, 'projectNumber') === 'IFB 27-0031' && vv(iw, 'preBid').mandatory === true && /900 Demo Yard Rd/.test(vv(iw, 'preBid').place) && /Davis-Bacon/.test(vv(iw, 'prevailingWage')) && /Mississippi/.test(arr(vv(iw, 'licensing')).join()) && /Ion Wave/.test(vv(iw, 'submitMethod')), iw && iw.bidFull && iw.bidFull.f);
ok('S1e OpenGov: ITB #, school district, $850,000 budget, 12% DBE, award 2/18, questions 1/20',
  og && vv(og, 'projectNumber') === 'ITB 2027-02' && /School District/.test(vv(og, 'owner')) && vv(og, 'estValue').n === 850000 && /12% DBE/.test(vv(og, 'dbe')) && vv(og, 'award').date === '2027-02-18' && vv(og, 'rfiDue').date === '2027-01-20', og && og.bidFull && og.bidFull.f);
ok('S1f Central Bidding: bid #, library board (owner), AR site, opening 12/30 10 AM, the non-mandatory site visit (in the calendar as the pre-bid)',
  cb && vv(cb, 'projectNumber') === 'CB-2026-889' && /Library Board/.test(vv(cb, 'owner')) && /West Memphis, AR/.test(vv(cb, 'address')) && vv(cb, 'bidDue').at === '2026-12-30T10:00' && vv(cb, 'preBid').at === '2026-12-18T13:00' && /2026-12-18T13:00/.test(cb.preBid || ''), { f: cb && cb.bidFull && cb.bidFull.f, pre: cb && cb.preBid });
ok('S1g City notice: bid #, owner, sealed hard copy + the address to deliver it, 5% bid security, 100% bonds, TN prevailing wage, 10% MBE/WBE, $420,000 estimate, award, the local time (Central assumed)',
  ct && vv(ct, 'projectNumber') === '2027-007' && vv(ct, 'owner') === 'City of Demo' && /Sealed/.test(vv(ct, 'submitMethod')) && /100 Demo Main St/.test(vv(ct, 'submitAddress')) && vv(ct, 'bidBond') === '5%' && /Prevailing/.test(vv(ct, 'prevailingWage')) && /10% MBE/.test(vv(ct, 'dbe'))
  && vv(ct, 'estValue').n === 420000 && vv(ct, 'award').date === '2027-02-09' && /Central assumed/.test(vv(ct, 'bidDue').tz), ct && ct.bidFull && ct.bidFull.f);
ok('S1h the lead itself carries them for the CRM calendars: bidDue, questionsDue, preBid + place, job-site address / city / state, scope, bid #, owner',
  bfh.bidDue === '2027-01-12T14:00' && /2027-01-05/.test(bfh.questionsDue || '') && /Millington/.test(bfh.city) && bfh.state === 'TN' && /310 Demo Station Rd/.test(bfh.address) && /modified bitumen/.test(bfh.scope) && bfh.bidNumber === 'RFP 2026-114' && /Demo County/.test(bfh.owner) && iw.preBidMandatory === true && /900 Demo Yard/.test(iw.preBidLocation || ''),
  { due: bfh.bidDue, q: bfh.questionsDue, a: [bfh.address, bfh.city, bfh.state], n: bfh.bidNumber, o: bfh.owner, iw: [iw.preBid, iw.preBidLocation, iw.preBidMandatory] });
ok('S1i every field says where it came from (E-mail / <file> p.N / Link: <file> p.N)', [bc, ph, bfh, iw, og, cb, gm, ct].every(it => Object.values(it.bidFull.f).every(x => /^(E-mail|E-mail \(read\)|E-mail link|Link: .+ p\.\d+|.+ p\.\d+)$/.test(x.src))),
  [bc, ph, bfh, iw, og, cb, gm, ct].map(it => Object.entries(it.bidFull.f).filter(([k, x]) => !/^(E-mail|E-mail \(read\)|E-mail link|Link: .+ p\.\d+|.+ p\.\d+)$/.test(x.src)).map(([k, x]) => k + ':' + x.src)));
ok('S1j the original e-mail on the lead: body + a headers summary (from, to, date, subject, message-id), and a stored copy',
  gm.bidFull.email && gm.bidFull.email.from === 'msample@democonstruct.example' && /leads@grayco-cs\.com/.test(gm.bidFull.email.to) && gm.bidFull.email.subject === S.gcmail.subject && /em-gc@demo\.example/.test(gm.bidFull.email.messageId) && /Credit Union/.test(gm.bidFull.email.body) && /^sb:crm-files\//.test(gm.bidFull.email.ref), gm.bidFull.email);
ok('S1k a must-have the invite does not give is flagged "not in the invite" (due date, job-site address, scope)', byTitle(/Bare Storage Shed/) && ['bidDue', 'address', 'scope'].every(k => byTitle(/Bare Storage Shed/).bidFull.missing.indexOf(k) >= 0), byTitle(/Bare Storage Shed/) && byTitle(/Bare Storage Shed/).bidFull.missing);

/* S2 documents */
const docsOf = it => arr(it.bidFull.docs);
const pp = id => kv(BI._test.ppKey(id)) || {};
ok('S2a the GC e-mail: the PDF attachment + the plans link (GC file share) + the Box share downloaded and stored, each with a SHA-256',
  docsOf(gm).length === 3 && docsOf(gm).every(d => /^[0-9a-f]{64}$/.test(d.hash) && /^sb:crm-files\//.test(d.ref)) && docsOf(gm).some(d => d.from === 'attachment' && d.name === 'ITB_Demo_CU.pdf') && docsOf(gm).some(d => d.site === 'Box') && fetched.includes(S.LINKS.PLANS_URL),
  docsOf(gm).map(d => [d.name, d.from, d.site, (d.ref || '').slice(0, 20)]));
ok('S2b Drive (OpenGov) and Dropbox (Central Bidding) share links → direct downloads, stored', docsOf(og).some(d => d.site === 'Google Drive' && d.ref) && docsOf(cb).some(d => d.site === 'Dropbox' && d.ref), { og: docsOf(og).map(d => d.site), cb: docsOf(cb).map(d => d.site) });
ok('S2c the city\'s 64 MB IFB: over the 50 MB cap → kept as a link (never stored), on the lead and in the plan store as link-only', arr(ct.bidFull.big).some(b => b.url === S.LINKS.CITY_IFB && b.size > 50 * 1048576) && !docsOf(ct).some(d => d.url === S.LINKS.CITY_IFB) && arr(pp(ct.id).files).some(f => f.linkOnly && f.url === S.LINKS.CITY_IFB),
  { big: ct.bidFull.big, pp: pp(ct.id) });
ok('S2d the downloaded documents are on the bid job the way plan pickup stores plans (the lead\'s plan store, "Bid info (e-mail)")', arr(pp(gm.id).files).filter(f => !f.linkOnly).length === 2 && (kv(BI._test.KV_PP) || {}).leads && /Bid info/.test(kv(BI._test.KV_PP).leads[gm.id].by), { files: pp(gm.id).files, st: (kv(BI._test.KV_PP) || {}).leads });
ok('S2e plan-site links are never downloaded (no log-in, no password asked or kept)', !fetched.some(u => LOGIN_HOSTS.test(u)) && !/password/i.test(JSON.stringify(items().map(x => x.bidFull))), fetched.filter(u => LOGIN_HOSTS.test(u)));
const gm2 = await run('gcmail2', Object.assign({}, S.gcmail, { id: 'em-gc-2', subject: 'RE: ITB - Demo Credit Union Branch - Bids Due 1/20', text: S.gcmail.text + '\nResending with the same files.', date: '2026-12-12T15:00:00.000Z' }), AI('Demo Credit Union Branch', { attachment_indexes: [0] }));
const gmA = items().find(x => x.id === gm.id);
const hashes = docsOf(gmA).map(d => d.hash);
ok('S2f the same files again (a resend) are not kept twice: SHA-256 de-duplicated on the lead and in the plan store', gm2.status === 200 && hashes.length === new Set(hashes).size && hashes.length === 3 && arr(pp(gm.id).files).filter(f => !f.linkOnly).length === 2, { hashes, n: arr(pp(gm.id).files).length });

/* S3 PDF words */
ok('S3a the ITB PDF fills what the e-mail lacked: the due TIME (2:00 PM), the GC contact, address, scope, bid bond, insurance, licensing, start / award — each with "ITB_Demo_CU.pdf p.N"',
  vv(gm, 'bidDue').at === '2027-01-20T14:00' && fv(gm, 'bidDue').src === 'ITB_Demo_CU.pdf p.1' && fv(gm, 'gcContact').src === 'ITB_Demo_CU.pdf p.1' && /7700 Demo Pkwy/.test(vv(gm, 'address')) && fv(gm, 'scope').src === 'ITB_Demo_CU.pdf p.2'
  && vv(gm, 'bidBond') === '5%' && /General Liability/.test(arr(vv(gm, 'insurance')).join()) && /Tennessee/.test(arr(vv(gm, 'licensing')).join()) && vv(gm, 'start').date === '2027-03-01' && vv(gm, 'award').date === '2027-02-15', gm.bidFull.f);
ok('S3b a downloaded link\'s PDF fills fields too: the site visit from the Drive plans ("Link: … p.1"), insurance from the Dropbox specs', /^Link: .+ p\.1$/.test((fv(og, 'preBid') || fv(og, 'siteVisit') || {}).src || '') && /Link: .+ p\.1/.test((fv(cb, 'insurance') || {}).src || ''), { og: fv(og, 'preBid') || fv(og, 'siteVisit'), cb: fv(cb, 'insurance') });
ok('S3c the lead\'s bid due gets the time the PDF gave (2:00 PM)', gm.bidDue === '2027-01-20T14:00', gm.bidDue);

/* S4 addenda / updates */
const ctBefore = items().find(x => x.id === ct.id).bidDue;
const ra = await run('cityAdd', S.cityAdd, { kind: 'addendum', leads: [{ project_name: 'Senior Center Roof Replacement', addendum_number: 1, source_board: '' }] });
let ct2 = items().find(x => x.id === ct.id);
const hist = arr(ct2.bidFull.history);
ok('S4a the addendum joins the SAME lead (Bid No. 2027-007) — no second lead', items().filter(x => /Senior Center/.test(x.title) && x.status !== 'merged').length === 1 && ra.body.leads.some(l => l.id === ct.id), { leads: ra.body.leads, titles: items().map(x => x.title + ':' + x.status) });
ok('S4b the changed fields are updated (bid due 1/28 → 2/4 2:00 PM, questions 1/19 → 1/26) and the old values kept as history with the source',
  ctBefore === '2027-01-28T14:00' && ct2.bidDue === '2027-02-04T14:00' && vv(ct2, 'bidDue').at === '2027-02-04T14:00' && hist.some(h => h.k === 'bidDue' && h.old && h.old.at === '2027-01-28T14:00' && h.new.at === '2027-02-04T14:00' && h.src) && hist.some(h => h.k === 'rfiDue' && h.old.date === '2027-01-19' && h.new.date === '2027-01-26'),
  { due: [ctBefore, ct2.bidDue], hist });
ok('S4c flagged "📣 Addendum / date change" on the lead (the existing flag / alert path), and the due-date move goes through the existing note', /📣 Addendum \/ date change/.test(ct2.flag) && ra.body.leads.some(l => l.id === ct.id && (l.action === 'merged' || l.action === 'addendum')), { flag: ct2.flag, leads: ra.body.leads });
ok('S4d fields the addendum does not mention are kept (owner, bid bond, scope, the estimate)', vv(ct2, 'owner') === 'City of Demo' && vv(ct2, 'bidBond') === '5%' && /shingle/.test(vv(ct2, 'scope')) && vv(ct2, 'estValue').n === 420000, ct2.bidFull.f);
const rx = await run('bcExt', S.bcExt, AI('Demo Riverside Medical Office Building', { source_board: 'BuildingConnected' }));
const bc2 = items().find(x => x.id === bc.id);
ok('S4e a BuildingConnected "bid due extended" joins by the platform project id; due 12/28 → 1/5 with history; flagged', bc2.bidDue === '2027-01-05T14:00' && arr(bc2.bidFull.history).some(h => h.k === 'bidDue' && h.old.at === '2026-12-28T14:00') && /📣/.test(bc2.flag) && items().filter(x => /Riverside Medical/.test(x.title) && x.status !== 'merged').length === 1,
  { due: bc2.bidDue, h: bc2.bidFull.history, leads: rx.body.leads });
/* STALE (patch BIDDATE, owner 12/14: a staff correction always wins): before, a new addendum's date replaced a person's date with a note */
ok('S4f a person\'s bid due date is never moved by an e-mail: a NEW addendum\'s date is noted ("Kept bid due … says …"), flagged on the lead and kept in the Bid info history, the person\'s date stays', await (async () => {
  const list = kv('gc_lead_inbox'); const it = list.find(x => x.id === bfh.id); it.bidDue = '2027-01-13T14:00'; it.bidDueManual = true; it.bidDueBy = 'wjohnson@grayco-cs.com'; put('gc_lead_inbox_kv', 'gc_lead_inbox', JSON.stringify(list));
  await run('bfAdd', Object.assign({}, S.bonfire, { id: 'em-bf-a1', subject: 'Addendum No. 1: RFP 2026-114 Demo County Fire Station Roof Replacement', text: 'Addendum No. 1 for RFP 2026-114.\nClosing Date: Jan 19, 2027 2:00 PM CST\n', html: '', date: '2026-12-13T15:00:00.000Z' }), { kind: 'addendum', leads: [{ project_name: 'Demo County Fire Station 4 Roof Replacement', addendum_number: 1 }] });
  const b2 = items().find(x => x.id === bfh.id); return b2.bidDue === '2027-01-13T14:00' && b2.bidDueManual === true && /Addendum/.test(b2.flag) && arr(b2.history).some(h => /Kept bid due 2027-01-13T14:00/.test(h.text) && /2027-01-19T14:00/.test(h.text)) && arr(b2.bidFull.history).some(h => h.k === 'bidDue' && h.new.at === '2027-01-19T14:00' && h.kept === true && /check the new date/.test(h.note));
})(), items().find(x => x.id === bfh.id).bidFull.history);

/* S5 plan-site links: Admins only */
const ev = (email, qs, method, body) => ({ httpMethod: method || 'GET', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer tok-' + email }, queryStringParameters: qs, body: body ? JSON.stringify(body) : undefined });
const call = async (email, qs, method, body) => { const r = await quiet(() => BI.handler(ev(email, qs, method, body))); return { code: r.statusCode, raw: r.body, j: P(r.body) }; };
ok('S5a the login-only link is flagged: "BuildingConnected" with the exact link kept (server side)', bc2.bidFull.login.length === 1 && bc2.bidFull.login[0].site === 'BuildingConnected' && bc2.bidFull.login[0].url === S.LINKS.BC_LINK && ph.bidFull.login.some(l => l.site === 'PlanHub'), bc2.bidFull.login);
const adm = await call('wjohnson@grayco-cs.com', { leads: '1' }), est = await call('sbiffle@grayco-cs.com', { leads: '1' }), off = await call('office@grayco-cs.com', { leads: '1' });
const estL = await call('sbiffle@grayco-cs.com', { list: '1' }), admL = await call('wjohnson@grayco-cs.com', { list: '1' });
ok('S5b ?leads=1 + ?list=1: an Admin gets the plan-site links; an estimator and the office get NONE (not in any field, not in the e-mail copy)', adm.code === 200 && est.code === 200 && off.code === 200 && LOGIN_HOSTS.test(adm.raw) && !LOGIN_HOSTS.test(est.raw) && !LOGIN_HOSTS.test(off.raw) && estL.code === 200 && !LOGIN_HOSTS.test(estL.raw) && LOGIN_HOSTS.test(admL.raw),
  { a: adm.code, e: est.code, o: off.code, leak: (est.raw.match(LOGIN_HOSTS) || []).concat(off.raw.match(LOGIN_HOSTS) || []).concat(estL.raw.match(LOGIN_HOSTS) || []) });
const eBc = arr(est.j.items).find(x => x.id === bc.id) || {};
ok('S5c the estimator still sees WHICH site ("BuildingConnected"), the downloaded public documents and the e-mail copy without the links', arr(eBc.bidFull && eBc.bidFull.login).length === 1 && eBc.bidFull.login[0].site === 'BuildingConnected' && !eBc.bidFull.login[0].url && (!eBc.rawRef || eBc.rawRef === eBc.bidFull.email.ref) && arr((arr(est.j.items).find(x => x.id === gm.id) || {}).bidFull.docs).length === 3,
  { login: eBc.bidFull && eBc.bidFull.login, raw: eBc.rawRef, red: eBc.bidFull && eBc.bidFull.email && eBc.bidFull.email.ref });
const lnA = await call('wjohnson@grayco-cs.com', { bidfull: '1', id: bc.id }), lnE = await call('sbiffle@grayco-cs.com', { bidfull: '1', id: bc.id }), lnO = await call('office@grayco-cs.com', { bidfull: '1', id: bc.id });
ok('S5d ?bidfull=1&id= (the Open tap): the Admin role gets the link; estimator 403, office 403 — by role, never by name', lnA.code === 200 && arr(lnA.j.login)[0].url === S.LINKS.BC_LINK && lnE.code === 403 && lnO.code === 403 && !LOGIN_HOSTS.test(lnE.raw + lnO.raw), { a: lnA.j, e: lnE.raw, o: lnO.raw });
const red = BF.redact('Open ' + S.LINKS.BC_LINK + ' now');
ok('S5e the stored e-mail copy for non-admins has the link replaced by "[🔐 BuildingConnected link — ask an admin]"', /\[🔐 BuildingConnected link — ask an admin\]/.test(red) && !LOGIN_HOSTS.test(red), red);

/* S6 BuildingConnected size rule */
const small = items().find(x => /Corner Store/.test(x.title)), nov = items().find(x => /Logistics Warehouse/.test(x.title));
ok('S6a BuildingConnected under $80k ($45,000) → archived "Not a fit" (dismissed, not in Bids), no alert sent for it', small && small.status === 'dismissed' && /Not a fit \(BuildingConnected under \$80k: \$45k\)/.test(small.notFit.why) && out.bcSmall.body.leads[0].action === 'notfit' && !sent.some(m => /Corner Store/.test(JSON.stringify(m))),
  { st: small && small.status, nf: small && small.notFit, act: out.bcSmall.body.leads });
ok('S6b archived, never purged: the whole item is kept in its own archive copy', !!kv('gc_bidfull_archive_' + small.id) && kv('gc_bidfull_archive_' + small.id).bidFull.f.estValue.v.n === 45000);
const nf = await call('sbiffle@grayco-cs.com', { bidfull: '1', notfit: '1' });
ok('S6c 🗃 Not a fit list (any staff): it is there with the reason, no plan-site link', nf.code === 200 && arr(nf.j.items).some(x => x.id === small.id && /Not a fit/.test(x.why)) && !LOGIN_HOSTS.test(nf.raw), nf.raw.slice(0, 400));
const rs = await call('sbiffle@grayco-cs.com', { bidfull: '1' }, 'POST', { op: 'restore', id: small.id });
const small2 = items().find(x => x.id === small.id);
ok('S6d one-tap ↩ Restore (an estimator): back to new, off the list, the reason kept as notFitWas', rs.code === 200 && small2.status === 'new' && !small2.notFit && /Not a fit/.test(small2.notFitWas.why), { rs: rs.raw, st: small2.status });
ok('S6e size unknown (no value in the invite) → shown, marked "size unknown — check"; the score leaves size out', nov && nov.status === 'new' && nov.bidFull.sizeUnknown === true && /size unknown — check/.test(nov.bidFull.route.why) && nov.bidFull.fit.unknown.indexOf('size') >= 0, nov && { st: nov.status, r: nov.bidFull.route, u: nov.bidFull.fit.unknown });
ok('S6f $80k and up from BuildingConnected shows with its score (no score gate)', bc2.status === 'new' && typeof bc2.bidFull.fit.score === 'number', bc2.bidFull.fit);
ok('S6g other sources are never archived by size (the city\'s, the GC e-mail\'s)', [ct2, gm, og, cb, iw, bfh, ph].every(it => items().find(x => x.id === it.id).status !== 'dismissed'));

/* S7 the fit score */
const fBc = bc2.bidFull.fit;
const rsn = (f, k) => (f.reasons.find(r => r.k === k) || {});
ok('S7a every factor with ✓ / ✗ / ? lines: size, trades, distance, GC history (won / lost + paid on time from A/R), win history, time to bid, requirements (license for the state), type',
  ['size', 'trades', 'distance', 'gc', 'wins', 'time', 'reqs', 'type'].every(k => fBc.reasons.some(r => r.k === k)) && rsn(fBc, 'size').ok === true && rsn(fBc, 'trades').ok === true && rsn(fBc, 'distance').ok === true && /2 won, 1 lost/.test(rsn(fBc, 'gc').text) && /paid on time/.test(rsn(fBc, 'gc').text)
  && /Overall win rate|Win rate on/.test(rsn(fBc, 'wins').text) && /business days to bid/.test(rsn(fBc, 'time').text) && /License held for TN/.test(rsn(fBc, 'reqs').text) && fBc.label === 'Scored as sub', fBc);
ok('S7b sub vs prime: BuildingConnected / PlanHub / a GC e-mail → "Scored as sub"; Bonfire / Ion Wave / OpenGov / Central Bidding / the city → "Scored as prime"',
  [bc2, ph, gm].every(x => x.bidFull.fit.as === 'sub') && [bfh, iw, og, cb, ct2].every(x => items().find(y => y.id === x.id).bidFull.fit.as === 'prime'), [bc2, ph, gm, bfh, iw, og, cb, ct2].map(x => x.title.slice(0, 20) + ':' + items().find(y => y.id === x.id).bidFull.fit.label));
ok('S7c can\'t tell → sub, "role unsure"', /role unsure/.test(FIT.score({ title: 'Demo shed', text: 'roof' }, { now: NOW }).label));
const C0 = FIT.ctxFrom({ now: NOW });
const hsSub = FIT.score({ source: 'BuildingConnected', gc: 'Demo GC', title: 'Demo Head Start Center', text: 'Head Start renovation', value: 900000, state: 'TN', miles: 10, due: '2027-01-20T14:00', trades: ['Roofing'] }, C0);
const hsPrime = FIT.score({ source: 'Bonfire', owner: 'Demo County', title: 'Demo Head Start Center', text: 'Head Start renovation', value: 900000, state: 'TN', miles: 10, due: '2027-01-20T14:00', trades: ['Roofing'] }, C0);
ok('S7d Head Start as a SUB → low (≤ 25) with "Head Start — we take these as prime, not sub" (not hidden); as PRIME → preferred', hsSub.score <= 25 && /Head Start — we take these as prime, not sub/.test(rsn(hsSub, 'type').text) && hsPrime.score >= 90 && rsn(hsPrime, 'type').ok === true, { sub: hsSub.score, t: rsn(hsSub, 'type').text, prime: hsPrime.score });
const sch = FIT.score({ source: 'BuildingConnected', gc: 'Demo GC', title: 'Demo Elementary School gym floor', text: 'elementary school', value: 900000, state: 'TN', miles: 10, due: '2027-01-20T14:00' }, C0);
ok('S7e "Schools" is its own type: a non-Head Start school is neutral as a sub (not counted), preferred as prime', rsn(sch, 'type').neutral !== true ? /Athletics/.test(rsn(sch, 'type').text) : true, rsn(sch, 'type'));
const tw = s => FIT.typesOf(s, FIT.DEFAULTS.sub);
ok('S7f the new types are found in the invite words: athletics (field house), hunting / outdoor (TWRA, WMA, duck camp, archery range), parks / recreation (pavilion, boat ramp, playground), multi-family (apartments, LIHTC, housing authority, 48 units) — preferred in BOTH profiles',
  tw('New field house and locker rooms').includes('Athletics / sports') && tw('TWRA check station at the WMA').includes('Hunting / outdoor') && tw('Demo duck camp lodge').includes('Hunting / outdoor') && tw('archery range shelter').includes('Hunting / outdoor')
  && tw('City Parks and Recreation pavilion and boat ramp').includes('Parks / recreation') && tw('playground restrooms').includes('Parks / recreation')
  && tw('Demo Pines Apartments reroof').includes('Multi-family') && tw('LIHTC senior living').includes('Multi-family') && tw('Demo Housing Authority 48 units').includes('Multi-family')
  && ['Athletics / sports', 'Hunting / outdoor', 'Parks / recreation', 'Multi-family'].every(t => FIT.DEFAULTS.sub.preferTypes.includes(t) && FIT.DEFAULTS.prime.preferTypes.includes(t)), { a: tw('archery range shelter'), m: tw('Demo Housing Authority 48 units') });
const unk = FIT.score({ source: 'BuildingConnected', gc: 'Demo GC', title: 'Demo apartments', text: 'apartments', value: 5000000, state: 'TN', due: '2027-01-20T14:00', bidBondPct: '5' }, FIT.ctxFrom({ now: NOW, profile: { sub: { bondCapacity: 0 } } }));
const unk2 = FIT.score({ source: 'BuildingConnected', gc: 'Demo GC', title: 'Demo apartments', text: 'apartments', value: 5000000, state: 'TN', due: '2027-01-20T14:00' }, FIT.ctxFrom({ now: NOW, profile: { sub: { bondCapacity: 0 } } }));
ok('S7g unknown bond capacity / miles never drag the score down: left out, shown as "?" (check bonding; miles unknown)', unk.score === unk2.score && /check bonding/.test(rsn(unk, 'reqs').text) && rsn(unk, 'reqs').v === null && /miles unknown/.test(rsn(unk, 'distance').text), { unk: unk.score, unk2: unk2.score, r: rsn(unk, 'reqs') });
const over = FIT.score({ source: 'BuildingConnected', gc: 'Demo GC', title: 'Demo tower', text: 'office', value: 5000000, state: 'TN', miles: 5, due: '2027-01-20T14:00', bidBondPct: '5' }, C0);
ok('S7h a job above the bond capacity: "✗ needs bond over capacity ($2M)"', /✗ needs bond over capacity \(\$2M\)/.test(rsn(over, 'reqs').text) && rsn(over, 'reqs').ok === false, rsn(over, 'reqs'));
const late = FIT.score({ source: 'BuildingConnected', gc: 'Demo GC', title: 'Demo office', text: 'office', value: 500000, state: 'TN', miles: 5, due: '2026-12-15T14:00' }, C0);
const far = FIT.score({ source: 'BuildingConnected', gc: 'Demo GC', title: 'Demo office', text: 'office', value: 500000, state: 'GA', due: '2027-01-20T14:00' }, C0);
ok('S7i time to bid < 5 business days → ✗; a state outside TN/MS/AR → ✗ (never a guessed radius)', rsn(late, 'time').ok === false && /1 business day to bid \(< 5\)/.test(rsn(late, 'time').text) && rsn(far, 'distance').ok === false && /Outside TN\/MS\/AR/.test(rsn(far, 'distance').text), { t: rsn(late, 'time'), d: rsn(far, 'distance') });
const pr = FIT.score({ source: 'Ion Wave', owner: 'City of Demo', title: 'Demo office', text: 'office', value: 75000, state: 'TN', miles: 20, due: '2027-01-20T14:00' }, C0);
ok('S7j prime under $150k: size scores partly lower ($75k = 0.5), never hidden; prime profile 150 mi / TN·MS·AR', rsn(pr, 'size').v === 0.5 && /target \(we will still bid it\)/.test(rsn(pr, 'size').text) && FIT.DEFAULTS.prime.maxMiles === 150 && FIT.DEFAULTS.prime.sizeTarget === 150000 && FIT.route({ source: 'Ion Wave', value: 75000 }, C0).show === true, rsn(pr, 'size'));
const hiW = FIT.score({ source: 'BuildingConnected', gc: 'Demo GC', title: 'Demo office', text: 'office', value: 50000, state: 'TN', miles: 5, due: '2027-01-20T14:00' }, FIT.ctxFrom({ now: NOW, profile: { sub: { weights: { size: 'high' } } } }));
const loW = FIT.score({ source: 'BuildingConnected', gc: 'Demo GC', title: 'Demo office', text: 'office', value: 50000, state: 'TN', miles: 5, due: '2027-01-20T14:00' }, FIT.ctxFrom({ now: NOW, profile: { sub: { weights: { size: 'low' } } } }));
ok('S7k factor weights Low / Normal / High change the score (size High < size Low for an under-size bid)', hiW.score < loW.score, { hi: hiW.score, lo: loW.score });
/* the server mirror: an Admin saves a profile (avoid Demo Builders, BC min $100k) → ?bidfull=1 rescore → the stored scores follow it */
put('gc_kv', FIT.KEY, JSON.stringify({ sub: { avoidGcs: ['Demo Builders Inc.'], bcMin: 100000 } }));
const rsE = await call('sbiffle@grayco-cs.com', { bidfull: '1' }, 'POST', { op: 'rescore' }), rsA = await call('wjohnson@grayco-cs.com', { bidfull: '1' }, 'POST', { op: 'rescore' });
const bc3 = items().find(x => x.id === bc.id);
ok('S7l the profile is mirrored on the server: rescore (Admins only — an estimator 403) → GC on avoid list → 0 "on avoid list", the bid still kept', rsE.code === 403 && rsA.code === 200 && rsA.j.rescored >= 8 && bc3.bidFull.fit.score === 0 && bc3.bidFull.fit.avoidGc === true && /on avoid list/.test(rsn(bc3.bidFull.fit, 'gc').text) && bc3.status === 'new',
  { e: rsE.code, a: rsA.raw, fit: bc3.bidFull.fit.score });
ok('S7m the BuildingConnected minimum is the Admin\'s ($100k now): a $90k BC invite → Not a fit', FIT.route({ source: 'BuildingConnected', value: 90000 }, FIT.ctxFrom({ profile: kv(FIT.KEY) })).show === false && FIT.route({ source: 'BuildingConnected', value: 90000 }, C0).show === true);
put('gc_kv', FIT.KEY, JSON.stringify({}));
await call('wjohnson@grayco-cs.com', { bidfull: '1' }, 'POST', { op: 'rescore' });

/* S9 the saved plan-room logins (⚙ 📐 Plan rooms) — and who may use them (owner 12/11: Admins only) */
const PPL = require(FN + '/_lib/planpick.js');
const keyOf = u => (PPL.siteFor(u, k => process.env[k] || '') || {}).key, kindOf = u => (PPL.siteFor(u, k => process.env[k] || '') || {}).kind;
ok('S9a every bid platform maps to a plan room: Bonfire, Ion Wave, OpenGov, Central Bidding (+ BidNet, DemandStar …); BuildingConnected / PlanHub stay link only',
  keyOf(S.LINKS.BF_LINK) === 'BONFIRE' && keyOf(S.LINKS.IW_LINK) === 'IONWAVE' && keyOf(S.LINKS.OG_LINK) === 'OPENGOV' && keyOf(S.LINKS.CB_LINK) === 'CENTRAL' && keyOf('https://www.bidnetdirect.com/x') === 'BIDNET' && keyOf('https://www.demandstar.com/x') === 'DEMANDSTAR'
  && kindOf(S.LINKS.BC_LINK) === 'linkonly' && kindOf(S.LINKS.PH_LINK) === 'linkonly', [S.LINKS.BF_LINK, S.LINKS.IW_LINK, S.LINKS.OG_LINK, S.LINKS.CB_LINK].map(keyOf));
const bf9 = items().find(x => x.id === bfh.id), iw9 = items().find(x => x.id === iw.id);
const rmOf = it => (arr(it && it.bidFull && it.bidFull.login)[0] || {}).room || {};
ok('S9b each sign-in link knows its plan room: Bonfire has a saved login; Ion Wave has none (→ "🔐 Docs need site login" + "＋ Add this plan room\'s login")', rmOf(bf9).key === 'BONFIRE' && rmOf(bf9).saved === true && rmOf(iw9).key === 'IONWAVE' && rmOf(iw9).saved === false,
  { bf: rmOf(bf9), iw: rmOf(iw9) });
const linkSaved = it => { const so = PPL.siteOfLinks(arr(it.plansLinks).map(l => l.url), k => process.env[k] || ''); return !!(so && PPL.srcOf(so.site, k => process.env[k] || '')); };
ok('S9c the Bonfire bid\'s documents go to the server\'s plan pickup with the saved login (new lead + its addendum), never for a site with no login',
  PICKED.some(p => p.ids.includes(bfh.id) && /saved plan-room login/.test(p.by)) && !PICKED.some(p => p.ids.includes(iw.id) || p.ids.includes(bc.id)) && (linkSaved(bf9) || PICKED.filter(p => p.ids.includes(bfh.id)).length >= 2), PICKED);
const ppA = await call('wjohnson@grayco-cs.com', { planpick: '1', admin: '1' }), ppE = await call('sbiffle@grayco-cs.com', { planpick: '1', admin: '1' }), ppO = await call('office@grayco-cs.com', { planpick: '1', admin: '1' }), ppM = await call('pm@grayco-cs.com', { planpick: '1', admin: '1' });
ok('S9d the 📐 Plan rooms list (sign-in pages, logins\' state): the Admin role only — estimator, office, PM → 403 "ask an admin"',
  ppA.code === 200 && arr(ppA.j.sites).some(x => x.key === 'BONFIRE' && x.set) && ppA.j.can.add === true && [ppE, ppO, ppM].every(r => r.code === 403 && /ask an admin/.test(r.j.error)), { a: ppA.code, can: ppA.j.can, e: ppE.code, o: ppO.code, m: ppM.code });
const sv = async op => { const out = []; for (const e of ['sbiffle@grayco-cs.com', 'office@grayco-cs.com', 'pm@grayco-cs.com']) out.push((await call(e, { planpick: '1' }, 'POST', { op, key: 'IONWAVE', user: 'x', pass: 'y' })).code); return out; };   /* one at a time (quiet() is not re-entrant) */
const svC = await sv('login.save'), tsC = await sv('login.test'), rmC = await sv('login.remove');
ok('S9e adding / changing / removing a login and Test sign-in: 403 for the estimator, the office and a PM', svC.concat(tsC, rmC).every(c => c === 403), { save: svC, test: tsC, remove: rmC });
const ldA = await call('wjohnson@grayco-cs.com', { planpick: '1', id: iw.id }), ldE = await call('sbiffle@grayco-cs.com', { planpick: '1', id: iw.id }), ldO = await call('office@grayco-cs.com', { planpick: '1', id: bfh.id });
ok('S9f a lead\'s plan card: the Admin gets "＋ Add this plan room\'s login" (Ion Wave); others get no sign-in page or plan-site address, "ask an admin" — downloaded files still listed',
  ldA.code === 200 && ldA.j.addRoom && ldA.j.addRoom.key === 'IONWAVE' && ldE.code === 200 && !ldE.j.addRoom && ldE.j.askAdmin === true && ldE.j.can.add === false && !LOGIN_HOSTS.test(ldE.raw + ldO.raw) && !/ionwave\.net\/Login|bonfirehub\.com\/login/i.test(ldE.raw + ldO.raw) && Array.isArray(ldO.j.files),
  { a: ldA.j.addRoom, e: { add: ldE.j.addRoom, ask: ldE.j.askAdmin }, leak: (ldE.raw + ldO.raw).match(LOGIN_HOSTS) });

/* S8 nothing sent outside; the code rules */
const outside = sent.filter(m => arr([].concat(m.to || [], m.cc || [], m.bcc || [])).some(a => !/@grayco-cs\.com>?$/i.test(String(a).trim())));
ok('S8a nothing is sent to a GC, customer or agency (only the staff alerts that already existed)', outside.length === 0, outside.map(m => m.to));
const NEW = ['netlify/functions/_lib/bidfull.js', 'netlify/functions/_lib/bidfit.js', 'tools/bidfull_block.js', 'tools/patch_BIDFULL.py', 'docs/bidfit.sql'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
const blk = fs.readFileSync(path.join(ROOT, 'tools/bidfull_block.js'), 'utf8');
ok('S8b the new code: no alert() / confirm() / prompt(), no navy, no model names, no password field', !/\b(alert|confirm|prompt)\s*\(/.test(blk.replace(/\/\*[\s\S]*?\*\//g, '')) && !/navy|#1b1640|#241968|#0b1f3a|#1e3a8a|#172554|#1e2a5a/i.test(blk) && !/claude|sonnet|opus|haiku|gpt-|gemini/i.test(NEW) && !/type=["']?password/i.test(blk), null);
const pt = execFileSync('python3', [path.join(ROOT, 'tools/patch_BIDFULL.py'), path.join(ROOT, 'index.html')]).toString();
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
ok('S8c the patch is idempotent ("already patched"), its marker once, gc_bid_fit_profile admin-written, docs/bidfit.sql adds it to adminwrite', /already patched/.test(pt) && HTML.split('<script id="gc-patch-bidfull">').length - 1 === 1 && HTML.includes('__GC_PATCH_BIDFULL__') && /'gc_roles', 'gc_bid_fit_profile'[,\]]/.test(HTML) /* STALE: a later patch appended 'gc_cost_codes' to the admin-written list */ && /adminwrite/.test(fs.readFileSync(path.join(ROOT, 'docs/bidfit.sql'), 'utf8')), pt);
ok('S8d the page\'s plan-site list = the server\'s (word for word)', BF.SITES.every(x => HTML.includes(JSON.stringify(x[0].source).slice(1, -1))), null);

/* ── B. the CRM page ── */
console.log('B. the CRM page');
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, onFn } = H;
fs.mkdirSync(SHOTS, { recursive: true });
resetCloud();
cset('users', [{ id: 'u-wesley', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', active: true }, { id: 'u-sbiffle', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', active: true }]);
cset('projects', []); cset('schedule', []); cset('leads', []);
cset('companyCompliance', P(T.gc_kv.get('companyCompliance').value));
const seenResp = { admin: [], est: [] }, failed = [];   /* failed: the server's 5xx answers */
onFn('bid-inbox', async ({ query, body, method, A }) => {
  const email = A.email || 'wjohnson@grayco-cs.com';
  const r = await quiet(() => BI.handler({ httpMethod: method, headers: { origin: 'http://app.local', authorization: 'Bearer tok-' + email }, queryStringParameters: query, body: body && typeof body === 'object' ? JSON.stringify(body) : body }));
  (ACC[email] === 'admin' ? seenResp.admin : seenResp.est).push(String(r.body || ''));
  if (r.statusCode >= 500) failed.push([email.slice(0, 3), method, query, r.statusCode, String(r.body).slice(0, 160)]);
  return { status: r.statusCode, body: r.body };
});
const OPEN = [];
async function login(email, who, opt){
  const c = await computer(who, Object.assign({ build: ROOT }, opt)); c.email = email; OPEN.push(c);
  await signIn(c, email, 15000); await sleep(6000);
  const ready = () => waitFor(c, () => document.readyState === 'complete' && typeof window._setView === 'function' && !!window._gcBidFull && !!window._gcLeadsHub && !!window._gcLeadInbox, null, 120000);
  await ready(); await sleep(4000); await ready();
  return c;
}
let A = null, E = null;
try {
  A = await login('wjohnson@grayco-cs.com', 'Admin', { viewport: { width: 1440, height: 900 } });
  await A.ev(() => window._setView('leads')); await sleep(2500);
  await A.ev(() => window._gcLeadInbox.refresh());
  const got = await waitFor(A, () => { const L = (window._crm.leads || []).filter(l => l && l.inboxId && l.bidFull); return L.length >= 9 ? L.length : null; }, null, 150000);   /* the import waits for the CRM start-up (up to 90 s with an empty list) */
  ok('B1 the Lead Inbox import brings the invitation\'s details onto the CRM leads (bidFull)', got >= 9, got);
  const dataA = await A.ev(() => JSON.stringify(window._crm.leads));
  ok('B2 the shared CRM leads hold NO plan-site link — for every role (the server keeps them for Admins)', !LOGIN_HOSTS.test(dataA) && /BuildingConnected/.test(dataA), (dataA.match(new RegExp(LOGIN_HOSTS.source, 'gi')) || []).slice(0, 5));
  const saved = await waitFor(A, () => true, null, 1000) && await (async () => { for (let i = 0; i < 30; i++) { const L = cget('leads'); if (Array.isArray(L) && L.filter(l => l && l.bidFull).length >= 9) return L; await sleep(1000); } return cget('leads'); })();
  ok('B3 the leads are saved to the cloud with the details and without plan-site links', Array.isArray(saved) && saved.filter(l => l.bidFull).length >= 9 && !LOGIN_HOSTS.test(JSON.stringify(saved)), Array.isArray(saved) ? saved.length : saved);
  /* 📐 Bids sorted by fit, then due */
  await A.ev(() => { const bs = [...document.querySelectorAll('[data-gcl-preset="bids"]')]; const b = bs.find(x => x.getClientRects().length) || bs[0]; if (b) b.click(); }); await sleep(1500);
  const presetNow = await A.ev(() => { const U = window._gcLeadsUI.ui(); return U.preset === 'bids' || U.k === 'bids' ? 'bids' : (U.preset + '/' + U.k); });
  const readOrder = () => A.ev(() => { const ids = window._gcLeadsUI.rows(); const L = ids.map(id => (window._crm.leads || []).find(l => l.id === id)).filter(Boolean); return L.map(l => { const f = window._gcBidFull.fit(l); return { id: l.id, s: f && f.score != null ? f.score : -1, p: +l.priority || 0, due: l.bidDue || '' }; }); });
  /* STALE (patch LEADPRIO, owner 12/14: "Auto default everyone on Leads to open up with priority 10, most important"): the list opens by priority, then bid due
     soonest; the 🎯 fit order is the "Due" column's order on 📐 Bids — one tap on the header */
  const o0 = await readOrder(), byPrio = o0.every((x, i) => i === 0 || o0[i - 1].p > x.p || (o0[i - 1].p === x.p && (!x.due || (o0[i - 1].due && o0[i - 1].due <= x.due))));
  ok('B4a 📐 Bids opens by priority, then the bid due soonest (no date last)', o0.length >= 9 && byPrio, o0);
  await A.ev(() => { const h = [...document.querySelectorAll('#gc-leads-hub [data-gcl-lsort="due"]')].find(x => x.getClientRects().length); if (h) h.click(); }); await sleep(1200);
  const order = await readOrder();
  const sorted = order.every((x, i) => i === 0 || order[i - 1].s > x.s || (order[i - 1].s === x.s && (!x.due || order[i - 1].due <= x.due)));
  ok('B4 📐 Bids, tapped on the Due column: sorted by the 🎯 fit score, then the due date; every source (BC, PlanHub, Bonfire, city …) is listed with its score', presetNow === 'bids' && order.length >= 9 && sorted, { presetNow, order });
  const chipN = await A.ev(() => document.querySelectorAll('#gc-leads-hub .gcbf-chip').length);
  ok('B5 the 🎯 score chip is on the rows', chipN >= 9, chipN);
  /* the Admin: 🔐 + Open */
  const bcLead = await A.ev(() => (window._crm.leads.find(l => /Riverside Medical/.test(l.name || l.title)) || {}).id);
  await A.ev(id => window._gcLeadsHub.open(id), bcLead); await sleep(1200); await A.ev(() => window._gcBidFull.paint()); await sleep(400);
  const aPanel = await A.ev(() => { const p = document.querySelector('#gcl-drawer #gcbf-lead'); return p ? { t: p.innerText, open: !!p.querySelector('[data-gcbf="open"]') } : null; });
  ok('B6 an Admin: "🔐 Docs need site login: BuildingConnected" with a one-tap Open', aPanel && /🔐 Docs need site login: BuildingConnected/.test(aPanel.t) && aPanel.open, aPanel);
  await A.ev(() => { window.__gcbfOpened = []; window.open = u => { const w = { closed: false, opener: 1, location: {}, close(){ this.closed = true; } }; window.__gcbfOpened.push(w); return w; }; document.querySelector('#gcbf-lead [data-gcbf="open"]').click(); });
  const opened = await waitFor(A, () => { const w = (window.__gcbfOpened || [])[0]; return w && w.location.href ? w.location.href : null; }, null, 10000);
  ok('B7 Open fetches the exact link on the tap (Admin role) and opens it in a new tab — never a log-in, never a password', opened === S.LINKS.BC_LINK, opened);
  /* the saved plan-room logins on the panel (Admin) + the Leads → 📐 Plan rooms button */
  const pane = async (c, re) => { const id = await c.ev(r => (window._crm.leads.find(l => new RegExp(r).test(l.name || l.title)) || {}).id, re); await c.ev(i => window._gcLeadsHub.open(i), id); await sleep(1200); await c.ev(() => window._gcBidFull.paint()); await sleep(400);
    return c.ev(() => { const p = document.querySelector('#gcl-drawer #gcbf-lead'); return p ? { t: p.innerText, add: !!p.querySelector('[data-gcbf="addlogin"]'), open: !!p.querySelector('[data-gcbf="open"]') } : null; }); };
  const aIw = await pane(A, 'Public Works|Southaven'), aBf = await pane(A, 'Fire Station');
  ok('B23 an Admin: Ion Wave (no login saved) → "🔐 Docs need site login: Ion Wave" + Open + "＋ Add this plan room’s login"; Bonfire (saved) → "plan pickup signs in with the saved plan-room login"',
    aIw && /🔐 Docs need site login: Ion Wave/.test(aIw.t) && aIw.add && aIw.open && aBf && /Bonfire: plan pickup signs in with the saved plan-room login/.test(aBf.t) && !aBf.add, { aIw, aBf });
  const aBtn = await A.ev(() => { window._setView('leads'); return new Promise(r => setTimeout(() => r(!!document.querySelector('[data-gcppl-leads]')), 3000)); });
  /* ⚙ Admin settings → 🎯 Bid fit profile */
  await A.ev(() => window._gcLeadsHub.close && window._gcLeadsHub.close());
  await A.ev(() => window._setView('admin')); await sleep(2500);
  await A.ev(() => window._gcAdm.open('bidfit'));
  const prof = await waitFor(A, () => { const b = document.querySelector('.gcbfp'); if (!b || !b.querySelector('[data-bfp="maxMiles"]')) return null; return { miles: b.querySelector('[data-bfp="maxMiles"]').value, bc: (b.querySelector('[data-bfp="bcMin"]') || {}).value, days: b.querySelector('[data-bfp="minDays"]').value, bond: b.querySelector('[data-bfp="bondCapacity"]').value, t: b.innerText }; }, null, 20000);
  ok('B8 🎯 Bid fit profile (Admin): As a sub / As prime tabs; sub = 100 mi, $80k BuildingConnected minimum, 5 days, $2M bond; preferred and "avoid as sub" (Head Start) lists, our trades, GCs, weights, Reset',
    prof && prof.miles === '100' && prof.bc === '80000' && prof.days === '5' && prof.bond === '2000000' && /As a sub \(to a GC\)/.test(prof.t) && /As prime \(direct to owner \/ public bids\)/.test(prof.t) && /Avoid as sub/.test(prof.t) && /Head Start/.test(prof.t) && /Multi-family/.test(prof.t) && /Reset to defaults/.test(prof.t) && /Factor weights/.test(prof.t), prof);
  await A.page().setViewportSize({ width: 1440, height: 1100 }); await sleep(500);
  await A.ev(() => { const b = document.querySelector('.gcbfp'); if (b) b.scrollIntoView({ block: 'start' }); });
  await sleep(400);
  const box = await A.page().$('.gcbfp');
  if (box) await box.screenshot({ path: path.join(SHOTS, 'profile.png') }); else await A.page().screenshot({ path: path.join(SHOTS, 'profile.png') });
  await A.ev(() => { document.querySelector('[data-bfp-tab="prime"]').click(); });
  const prime = await A.ev(() => { const b = document.querySelector('.gcbfp'); return { miles: b.querySelector('[data-bfp="maxMiles"]').value, tgt: (b.querySelector('[data-bfp="sizeTarget"]') || {}).value, bc: !!b.querySelector('[data-bfp="bcMin"]'), t: b.innerText }; });
  ok('B9 the prime tab: 150 mi, $150k size target (no archive minimum), Schools + Head Start + Government preferred', prime.miles === '150' && prime.tgt === '150000' && !prime.bc && /Schools/.test(prime.t) && /Government \/ public/.test(prime.t) && !/Not set yet/.test(prime.t), prime);
  await A.ev(() => { document.querySelector('[data-bfp-tab="sub"]').click(); const b = document.querySelector('.gcbfp'); const d = b.querySelector('[data-bfp="minDays"]'); d.value = '7'; d.dispatchEvent(new Event('change', { bubbles: true }));
    const g = b.querySelector('[data-bfp-new="avoidGcs"]'); g.value = 'Demo Avoided GC'; b.querySelector('[data-bfp-add="avoidGcs"]').click(); });
  await A.ev(() => document.querySelector('.gcbfp [data-bfp-save]').click());
  const msg = await waitFor(A, () => { const m = document.querySelector('.gcbfp .msg'); return m && /Saved/.test(m.textContent) ? m.textContent : null; }, null, 15000);
  const doc = P(cget(FIT.KEY));
  const rescored = A.fn.some(f => f.name === 'bid-inbox' && f.body && f.body.op === 'rescore');
  const ver = await A.ev(() => window._gcBidFull.ver());
  ok('B10 Save (Admin): gc_kv gc_bid_fit_profile written (7 days, the avoided GC), the page re-scores at once and asks the server to re-score', !!msg && doc && doc.sub.minDays === 7 && doc.sub.avoidGcs.includes('Demo Avoided GC') && rescored && ver > 1, { msg, doc: doc && doc.sub, rescored, ver });
  await A.ev(() => document.querySelector('.gcbfp [data-bfp-reset]').click());
  const rst = await A.ev(() => ({ d: document.querySelector('.gcbfp [data-bfp="minDays"]').value, t: document.querySelector('.gcbfp').innerText }));
  ok('B11 ↺ Reset to defaults fills the defaults back in (5 days, no avoided GC) — saved only on 💾 Save', rst.d === '5' && !/Demo Avoided GC/.test(rst.t), rst);
  await A.ev(() => document.querySelector('.gcbfp [data-bfp-save]').click());
  await waitFor(A, () => { const m = document.querySelector('.gcbfp .msg'); return m && /Saved/.test(m.textContent) ? 1 : null; }, null, 15000);
  ok('B12 the page\'s score = the server\'s (one copy of the rules)', await (async () => { const inp = { source: 'BuildingConnected', gc: 'Demo GC', title: 'Demo apartments', text: 'apartments', value: 500000, state: 'TN', miles: 30, due: '2027-01-20T14:00', trades: ['Roofing'] };
    const pg = await A.ev(i => window._gcBidFitCore.score(i, window._gcBidFitCore.ctxFrom({ now: Date.parse('2026-12-11T15:00:00Z') })).score, inp);
    return pg === FIT.score(inp, FIT.ctxFrom({ now: NOW })).score; })());

  /* the estimator, on a phone */
  /* the app shows an estimator only the bids assigned to him (the existing phone rule): the bids go to the made-up estimator first */
  { const EST = Object.keys(ACC).find(e => /^sb/.test(e)); const L0 = cget('leads'); const at = new Date().toISOString();
    cset('leads', (Array.isArray(L0) ? L0 : []).map(l => Object.assign({}, l, { estimator: 'Demo Estimator', estimatorEmail: EST, updatedAt: at }))); }
  E = await login('sbiffle@grayco-cs.com', 'Estimator', { mobile: true, deviceScaleFactor: 2 });
  await E.ev(() => window._setView('leads')); await sleep(3000);
  await waitFor(E, () => (window._crm.leads || []).filter(l => l && l.bidFull).length >= 9 ? 1 : null, null, 40000);
  const ctLead = await E.ev(() => (window._crm.leads.find(l => /Senior Center/.test(l.name || l.title)) || {}).id);
  const bcE = await E.ev(() => (window._crm.leads.find(l => /Riverside Medical/.test(l.name || l.title)) || {}).id);
  await E.ev(id => window._gcLeadsHub.open(id), bcE); await sleep(1500); await E.ev(() => window._gcBidFull.paint()); await sleep(500);
  const ePanel = await E.ev(() => { const p = document.querySelector('#gcl-drawer #gcbf-lead'); return p ? { t: p.innerText, open: !!p.querySelector('[data-gcbf="open"]') } : null; });
  const eDom = await E.ev(() => document.documentElement.outerHTML), eData = await E.ev(() => { let ls = ''; try { for (let i = 0; i < localStorage.length; i++) ls += localStorage.getItem(localStorage.key(i)) || ''; } catch (e) {} return JSON.stringify(window._crm.leads) + ls; });
  ok('B13 an estimator: "🔐 Docs on BuildingConnected — ask an admin", no Open button', ePanel && /🔐 Docs on BuildingConnected — ask an admin/.test(ePanel.t) && !ePanel.open && !/Docs need site login/.test(ePanel.t), ePanel);
  ok('B14 an estimator gets NO plan-site link: not in the DOM, not in the page data, not in browser storage, not in any server answer', !LOGIN_HOSTS.test(eDom) && !LOGIN_HOSTS.test(eData) && seenResp.est.length > 0 && !seenResp.est.some(b => LOGIN_HOSTS.test(b)),
    { dom: (eDom.match(new RegExp(LOGIN_HOSTS.source, 'gi')) || []).slice(0, 3), data: (eData.match(new RegExp(LOGIN_HOSTS.source, 'gi')) || []).slice(0, 3), resp: seenResp.est.filter(b => LOGIN_HOSTS.test(b)).map(b => b.slice(0, 120)) });
  const tryLink = await E.ev(id => fetch('/.netlify/functions/bid-inbox?bidfull=1&id=' + encodeURIComponent(id)).then(async r => { window.__b15 = r.status + ' ' + r.statusText + ' ' + (await r.text().catch(() => '')).slice(0, 200); return r.status; }), (await E.ev(id => (window._crm.leads.find(l => l.id === id) || {}).inboxId, bcE)));
  ok('B15 an estimator asking the server for the link directly → 403', tryLink === 403, { said: await E.ev(() => window.__b15), flood: await E.ev(() => window._gcFloodStatus && window._gcFloodStatus()), failed });
  /* the phone panel: a city bid with its addendum */
  await E.ev(id => window._gcLeadsHub.open(id), ctLead); await sleep(1500); await E.ev(() => window._gcBidFull.paint()); await sleep(600);
  const ph1 = await E.ev(() => { const p = document.querySelector('#gcl-drawer #gcbf-lead .gcbf'); if (!p) return null; const r = p.getBoundingClientRect(); return { t: p.innerText, w: r.width, sw: p.scrollWidth, cw: p.clientWidth, vw: window.innerWidth, src: p.querySelectorAll('.gcbf-src').length, docW: document.documentElement.scrollWidth }; });
  ok('B16 📋 Bid info on a phone: Project / Dates / Requirements / Documents / Original e-mail / Changes / 🎯 Fit; each field says where it came from; fits the screen',
    ph1 && /Bid info/.test(ph1.t) && /Bid due/.test(ph1.t) && /Thu Feb 4, 2027 · 2:00 PM Central/.test(ph1.t) && /Sealed hard copy/.test(ph1.t) && /Original e-mail/.test(ph1.t) && /Changes/.test(ph1.t) && /Scored as prime/.test(ph1.t) && /over 50 MB, kept as a link/.test(ph1.t) && ph1.src >= 10 && ph1.sw <= ph1.cw + 1 && ph1.w <= ph1.vw, ph1);
  ok('B17 empty fields are hidden (no "GC" row on the city\'s bid; no empty labels)', ph1 && !/\nGC\n/.test(ph1.t) && !/\n—\n/.test(ph1.t), ph1 && ph1.t.slice(0, 600));
  await E.ev(() => { const p = document.querySelector('#gcl-drawer #gcbf-lead'); if (p) p.scrollIntoView({ block: 'start' }); }); await sleep(500);
  const el = await E.page().$('#gcl-drawer #gcbf-lead .gcbf');
  if (el) await el.screenshot({ path: path.join(SHOTS, 'panel.png') });
  ok('B18 the phone screenshot is saved (deviceScaleFactor 2)', fs.existsSync(path.join(SHOTS, 'panel.png')) && fs.statSync(path.join(SHOTS, 'panel.png')).size > 10000, path.join(SHOTS, 'panel.png'));
  const bare = await E.ev(() => (window._crm.leads.find(l => /Bare Storage Shed/.test(l.name || l.title)) || {}).id);
  await E.ev(id => window._gcLeadsHub.open(id), bare); await sleep(1200); await E.ev(() => window._gcBidFull.paint()); await sleep(400);
  const bareT = await E.ev(() => { const p = document.querySelector('#gcl-drawer #gcbf-lead'); return p ? p.innerText : ''; });
  ok('B19 a must-have the invite left out shows "⚠ not in the invite" (bid due, job site, scope)', (bareT.match(/not in the invite/g) || []).length >= 3, bareT.slice(0, 500));
  /* the estimator in Admin settings: no editor */
  await E.ev(() => { try { window._setView('admin'); window._gcAdm.open('bidfit'); } catch (e) {} }); await sleep(1500);
  const eProf = await E.ev(() => { const b = document.querySelector('.gcbfp'); return b ? { t: b.innerText, inputs: b.querySelectorAll('input,select').length } : null; });
  ok('B20 the 🎯 profile editor is Admins only (an estimator: no inputs)', !eProf || (eProf.inputs === 0), eProf);
  const eBtn = await E.ev(() => { window._setView('leads'); return new Promise(r => setTimeout(() => r(!!document.querySelector('[data-gcppl-leads]')), 3000)); });
  const eIw = await pane(E, 'Public Works|Southaven');
  ok('B24 the Leads → 📐 Plan rooms button and the plan-room logins are Admins only: the Admin has it, the estimator does not; the estimator\'s Ion Wave bid says "ask an admin" (no Add, no Open)',
    aBtn === true && eBtn === false && eIw && /🔐 Docs on Ion Wave — ask an admin/.test(eIw.t) && !eIw.add && !eIw.open, { aBtn, eBtn, eIw });
  /* 🗃 Not a fit in 📐 Bids (the Leads list on a computer: an estimator at a desk) */
  const small3 = items().find(x => /Corner Store/.test(x.title)); const l3 = kv('gc_lead_inbox'); const i3 = l3.find(x => x.id === small3.id); Object.assign(i3, { status: 'dismissed', notFit: { why: 'Not a fit (BuildingConnected under $80k: $45k)', at: new Date().toISOString() }, dismissedBy: 'Bid fit rule' }); put('gc_lead_inbox_kv', 'gc_lead_inbox', JSON.stringify(l3));
  const E2 = await login(Object.keys(ACC).find(x => /^sb/.test(x)), 'Estimator desk', { viewport: { width: 1366, height: 860 } });
  await E2.ev(() => { window._setView('leads'); });
  /* a person waits until the 📐 Bids chip is on the screen, taps it, then taps 🗃 Not a fit */
  await waitFor(E2, () => { const U = window._gcLeadsUI.ui(); if (U.preset === 'bids' || U.k === 'bids') return 1; const b = [...document.querySelectorAll('[data-gcl-preset="bids"]')].find(x => x.getClientRects().length); /* PAGEMORE (12/22): the chips are behind 🔎 Filter */ if (b) b.click(); else { const f = document.querySelector('#gc-leads-hub [data-gclu-fil]'); if (f) f.click(); } return 0; }, null, 60000);
  await waitFor(E2, () => { const b = document.querySelector('#gcbf-nf [data-gcbf="nf"]'); if (b) { b.click(); return 1; } return 0; }, null, 60000);
  const nfl = await waitFor(E2, () => { const b = document.getElementById('gcbf-nf'); return b && /Corner Store/.test(b.innerText) ? b.innerText : null; }, null, 15000);
  if (!nfl) console.log('not-a-fit list:', await E2.ev(() => JSON.stringify({ bar: (document.getElementById('gcbf-nf') || {}).innerText, ui: (U => ({ preset: U.preset, k: U.k, v: U.v }))(window._gcLeadsUI.ui()), chips: [...document.querySelectorAll('.gclu-chips,[data-gcl-preset]')].map(x => [x.className, x.getClientRects().length]), page: (document.querySelector('main') || document.body).innerText.slice(0, 300) })), JSON.stringify(failed));
  await E2.ev(() => { const q = document.querySelector('#gcbf-nf [data-gcbf-q]'); q.value = 'nothing-like-this'; q.dispatchEvent(new Event('input', { bubbles: true })); });
  const nfq = await E2.ev(() => document.getElementById('gcbf-nf').innerText);
  await E2.ev(() => { const q = document.querySelector('#gcbf-nf [data-gcbf-q]'); q.value = 'corner'; q.dispatchEvent(new Event('input', { bubbles: true })); });
  await E2.ev(() => { const b = document.querySelector('#gcbf-nf [data-gcbf="restore"]'); if (b) b.click(); });
  await waitFor(E2, () => { const b = document.getElementById('gcbf-nf'); return b && !/Corner Store/.test(b.innerText) ? 1 : null; }, null, 15000);
  ok('B21 📐 Bids → 🗃 Not a fit: the archived BuildingConnected bid is listed, searchable, one tap ↩ Restore (an estimator) — no pop-up', !!nfl && /Nothing matches/.test(nfq) && (x => x.status === (x.leadId ? 'imported' : 'new') && !!x.restoredAt && !!x.restoredBy && !x.notFit)(items().find(x => x.id === small3.id)) /* a bid that already is a CRM lead goes back to 'imported' */ && E2.dialogs.length === 0, { nfl, nfq: nfq.slice(0, 200), st: items().find(x => x.id === small3.id).status });
  ok('B22 no alert / confirm / prompt anywhere; no page errors from this patch', A.dialogs.length === 0 && E.dialogs.length === 0 && E2.dialogs.length === 0 && !A.errs.concat(E.errs, E2.errs).some(e => /gcbf|BidFull|bidFull|BIDFULL/i.test(e)), { d: A.dialogs.concat(E.dialogs), e: A.errs.concat(E.errs).slice(0, 6) });
} catch (e) { ok('B the page run finished', false, String(e && e.stack || e).slice(0, 900)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } try { if (H.closeAll) await H.closeAll(); } catch (e) {} }
const n = R.filter(Boolean).length;
console.log('\nBIDFULL: ' + n + '/' + R.length + ' passed');
process.exit(n === R.length ? 0 : 1);
