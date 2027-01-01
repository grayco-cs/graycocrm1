/* ── GrayCo staff check (security build) ──────────────────────────────────────
   A call from the CRM must carry the signed-in person's Supabase token:
       Authorization: Bearer <access token>
   The token is checked with Supabase (/auth/v1/user) and the email must be on
   the staff list: table gc_staff (read with the service key) once it exists —
   it is then the ONLY list, so removing someone there blocks them here at
   once — and the STAFF_EMAILS variable only before that table exists.
   No token / bad token → 401.  Signed in but not staff → 403.
   (Kept inline in every function on purpose: each function is bundled alone.) */
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
/* the PUBLIC anon key (it is already in index.html — not a secret) */
const GC_SB_DEFAULT_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
function gcHeader(event, name){
  const h = (event && event.headers) || {};
  const k = Object.keys(h).find(function(x){ return x.toLowerCase() === name; });
  return k ? String(h[k] == null ? '' : h[k]) : '';
}
/* CORS: only the CRM's own site may call from a browser (SITE_ORIGIN, comma list). */
function gcCors(event, methods, extraHeaders){
  const allowed = (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',')
    .map(function(s){ return s.trim().replace(/\/$/, ''); }).filter(Boolean);
  const origin = gcHeader(event, 'origin').replace(/\/$/, '');
  return {
    'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0],
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization' + (extraHeaders ? ', ' + extraHeaders : ''),
    'Access-Control-Allow-Methods': methods || 'POST, OPTIONS'
  };
}
async function gcStaffAuth(event){
  const m = /^Bearer\s+(\S+)$/i.exec(gcHeader(event, 'authorization').trim());
  if (!m) return { ok: false, statusCode: 401, error: 'Sign in to the GrayCo CRM first (no sign-in token was sent).' };
  const token = m[1];
  const url = (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, '');
  const anon = process.env.SUPABASE_ANON_KEY || GC_SB_DEFAULT_ANON;
  let user = null;
  try {
    const r = await fetch(url + '/auth/v1/user', { headers: { apikey: anon, Authorization: 'Bearer ' + token } });
    if (r.ok) user = await r.json();
  } catch (e) {
    return { ok: false, statusCode: 503, error: 'Could not reach the sign-in service. Try again.' };
  }
  const email = String((user && user.email) || '').trim().toLowerCase();
  if (!email) return { ok: false, statusCode: 401, error: 'Your sign-in has expired. Sign in again.' };
  const svc = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  let role = null, listed = false, name = '';
  if (svc) {
    try {
      const r = await fetch(url + '/rest/v1/gc_staff?select=email,name,role,active&email=eq.' + encodeURIComponent(email),
        { headers: { apikey: svc, Authorization: 'Bearer ' + svc } });
      if (r.ok) {
        listed = true;
        const rows = await r.json();
        const row = Array.isArray(rows) && rows[0];
        if (row && row.active !== false) { role = String(row.role || 'staff').toLowerCase(); name = row.name || ''; }
      }
    } catch (e) {}
  }
  if (!listed) {
    if (svc) return { ok: false, statusCode: 503, error: 'The staff list could not be read just now. Try again in a minute.' };   /* patch DOORGUARD: not readable = try again, never a yes */
    const env = (process.env.STAFF_EMAILS || '').split(',').map(function(s){ return s.trim().toLowerCase(); }).filter(Boolean);
    if (env.indexOf(email) > -1) role = 'staff';
  }
  if (!role) return { ok: false, statusCode: 403, error: 'This account (' + email + ') is not on the GrayCo staff list.' };
  return { ok: true, email: email, role: role, name: name, userId: user.id || '' };
}
/* ── end GrayCo staff check ────────────────────────────────────────────────── */

// netlify/functions/soc.js — GrayCo 📣 Marketing, part 3 (patch SOC): TikTok + LinkedIn, the 3-a-week plan, the media
// library's server data, listings, the approval stage. Server: _lib/soc.js + _lib/soc-content.js.
//   GET  ?callback=1&code&state                 → the TikTok / LinkedIn sign-in comes back here (signed state, 15 minutes)
//   GET  ?media=<signed token>                  → one marketing picture for TikTok to pull (signed, one day)
//   POST { op:'status' }                        → connected yes / no per platform (never a token), the stage, the hint
//   POST { op:'connect'|'disconnect', platform } admin → TikTok / LinkedIn sign-in link / forget the tokens
//   POST { op:'plan_week', week, replace }      office / admin → plan the Mon / Wed / Fri posts now (goes to Approvals)
//   POST { op:'swap', id, type, service }       office / admin → another post for that day
//   POST { op:'rewrite', id }                   office / admin → the per-platform versions written again
//   POST { op:'set_stage', stage, note }        admin → the approval stage (logged)
//   POST { op:'library' }                       staff → the AI photo tags + the approved testimonials (with the customer's OK)
//   POST { op:'listings_sync' }                 office / admin → BrightLocal (dormant without its keys)
//   POST { op:'mm_settings', set? }             admin sets / staff read: "Marketing Manager sees sold values", "… approves at stage 2"
//   patch MM — the Marketing Manager profile (_lib/mm.js; he is never on the staff rules): status, library, plan_week, swap, rewrite,
//   listings_sync, mm_boot, mm_kv_read / mm_kv_write (the marketing document, redacted), mm_jobs, mm_file, my_leads, mm_tasks, mm_task,
//   mm_approvals, mm_approve, mm_queue, mm_review_reply, mm_website. Every answer to him is redacted (no customer e-mail / phone / address).
//   patch MKTFEAT (_lib/mktfeat.js): mf_reviews / mf_review_mark (review tracker), mf_rank / mf_rank_terms / mf_rank_run (Google rankings) — him,
//   the office, admins; mf_ba_run (office / admin); mf_report_cfg / mf_report_preview / mf_report_send (the owner's monthly report, admins).
//   patch MKTOFFICE: mmmsg_list / mmmsg_send / mmmsg_read (_lib/mmmsg.js — admins ⇄ the Marketing Manager, his own thread only),
//   mm_call_lead (_lib/calllead.js — the Marketing Manager's 📞 phone call lead → the Lead Inbox).
// Signed-in GrayCo staff only (the two GETs are signed links). Nothing goes public from here: posts wait on ✅ Approvals.
'use strict';
const S = require('./_lib/soc.js');
const SC = require('./_lib/soc-content.js');
const M = require('./_lib/mkt.js');
const MM = require('./_lib/mm.js');   /* patch MM */
function reply(code, headers, o){ return { statusCode: code, headers: headers, body: JSON.stringify(o) }; }
function page(title, msg, ok){
  return { statusCode: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    body: '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title></head>' +
      '<body style="font-family:Arial,sans-serif;background:#F5F7FB;margin:0;padding:40px 16px"><div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid #dce3ee;border-radius:12px;padding:22px">' +
      '<div style="text-align:center;margin:0 0 16px"><img src="/portal-logo.png" alt="GrayCo Construction Services" width="170" style="width:170px;max-width:60%;height:auto;display:inline-block"></div>' +   /* patch PORTALLOGO */
      '<h2 style="color:' + (ok ? '#166534' : '#9a3412') + ';margin-top:0">' + (ok ? '✓ ' : '') + title + '</h2><p>' + String(msg).replace(/[<>&]/g, '') + '</p>' +
      '<p><a href="/" style="color:#1E2060;font-weight:bold">Back to the GrayCo CRM → Marketing → 🔌 Connections</a></p></div></body></html>' };
}
async function mediaReply(tok){
  const o = S.readMediaToken(tok); if (!o) return { statusCode: 403, headers: { 'Content-Type': 'text/plain' }, body: 'expired' };
  const url = await M.signRef(o.r, 600); if (!url) return { statusCode: 404, headers: { 'Content-Type': 'text/plain' }, body: 'not found' };
  const r = await fetch(url); if (!r.ok) return { statusCode: 404, headers: { 'Content-Type': 'text/plain' }, body: 'not found' };
  const ct = String(r.headers.get('content-type') || 'image/jpeg').split(';')[0];
  const fh = require('./_lib/doorguard').fileHeaders(ct, { 'Cache-Control': 'private, max-age=600' });
  if (!fh || !/^(image|video)\//.test(ct)) return { statusCode: 415, headers: { 'Content-Type': 'text/plain' }, body: 'not media' };
  const b = Buffer.from(await r.arrayBuffer());
  return { statusCode: 200, headers: fh, body: b.toString('base64'), isBase64Encoded: true };
}
/* ── patch MM: the Marketing Manager's calls (who.marketing). Every answer is redacted except the two that already are. ── */
const MKT_APPR = { mkt_experiment: 1, mkt_feature: 1, social_post: 1, soc_week: 1, mkt_campaign: 1, mkt_neighbor: 1, mkt_addraft: 1, mkt_event: 1, mkt_page: 1, mkt_outreach: 1, mkt_ad: 1, mkt_giveaway: 1, mkt_payout: 1, winback: 1, design_style: 1 /* ROOMDESIGN: our kitchen / bath styles */ };   /* patch MKTFEAT: + the lost-lead win-back (no name in it: {{FIRST_NAME}}) */
const HTML_OK = { social_post: 1, soc_week: 1, mkt_addraft: 1, mkt_page: 1, winback: 1, design_style: 1 };
function core(){ return require('./portal.js')._core; }
/* patch MKTFIX2: his approvals list never names a person — a giveaway winner's name, or the first customer's name filled into an e-mail's subject */
function mmTitle(x){ const t = String(x.title || ''); return x.kind === 'mkt_giveaway' ? t.replace(/(winner e-mail):[^(]*\(/, '$1 (') : t; }
/* patch MM: 💡 Ideas & experiments — each card's results (from the same rows as My leads) and the monthly scorecard */
async function ideasView(who, admin, month){
  const data = await M.crmData(['leads', 'projects', 'users']), doc = await M.readDoc(), st = admin ? { soldValues: true } : await MM.settings();
  const rows = MM.myLeads(data, doc, { soldValues: st.soldValues }), ad = M._recs(doc, 'adcamps'), results = {};
  M._recs(doc, 'experiments').forEach(function(x){ if (x && /^(running|results|keep|kill)$/.test(String(x.stage || ''))) { const r = MM.expResults(x, rows, ad, { soldValues: st.soldValues }); if (r) results[x.id] = r; } });
  const sc = MM.scorecard(rows, { month: month, focus: M._cfg(doc).socFocus, soldValues: st.soldValues, reviews: M._recs(doc, 'reviews'), posts: M._recs(doc, 'posts'), listings: M._recs(doc, 'listings') });
  return { ok: true, results: results, scorecard: sc, soldValues: st.soldValues };
}
/* patch MKTPHOTOS: the job photos (looking, and adding his own). The only calls an employee whose position is Marketing Manager gets too. */
/* patch MKTEITHER: the posts that wait, for an employee whose position is Marketing Manager (posts only: never a campaign, an ad or a payout),
   and the pictures + settings of a post card for the office and admins too */
const POST_OPS = { mm_approvals: 1, mm_approve: 1, post_pics: 1, post_cards: 1 };
const PO = require('./_lib/mktpost.js');
async function approvalsFor(onlyPosts){
  let q = ((await core().kvListRead('gc_approval_queue')) || {}).list || [];
  if (q.some(PO.old)) { try { await PO.freshen(); q = ((await core().kvListRead('gc_approval_queue')) || {}).list || q; } catch (e) {} }   /* patch POSTCARDS: an older card is made new before it is shown */
  return q.filter(function(x){ return x && (MKT_APPR[x.kind] || PO.isPost(x)) && (!onlyPosts || PO.isPost(x)) && (x.status === 'waiting' || Date.parse(x.updatedAt || 0) > Date.now() - 14 * 864e5); }).slice(-80)
    .map(function(x){ const post = PO.isPost(x), v = post && x.meta && x.meta.view, a = (x.approvals || []).slice(-1)[0] || {};
      return { id: x.id, kind: x.kind, title: mmTitle(x), to: x.kind === 'mkt_giveaway' ? 'the winner' : x.to, subject: x.kind === 'mkt_campaign' || x.kind === 'mkt_giveaway' ? '' : x.subject, html: HTML_OK[x.kind] || PO.isPost(x) ? x.html : '', status: x.status, mine: post || x.mmOk === true, flags: x.flags || [], createdAt: x.createdAt, decidedBy: a.role || (x.status === 'rejected' && x.rejectedBy ? 'person' : ''),
        post: post, view: v || null, warn: (v && v.warn) || [], done: post ? x.post || null : undefined, why: post && x.kind === 'mkt_postretry' ? String((x.meta || {}).why || '') : '', unsure: !!(post && x.meta && x.meta.unsure), who: post ? (x.status === 'rejected' ? x.rejectedBy : a.by) || '' : '', at: post ? (x.status === 'rejected' ? x.rejectedAt : a.at) || '' : '', reason: post && x.status === 'rejected' ? x.reason || '' : '' }; });
}
/* the post's own words are public words: the redaction (phone / house numbers) must not change what he reads and edits */
function redactPosts(items){ return MM.redact(items).map(function(x, i){ if (items[i].post) { x.view = items[i].view; x.done = items[i].done; } return x; }); }
async function postOps(op, body, who, headers, onlyPosts){
  if (op === 'post_pics') return reply(200, headers, (await require('./_lib/postcal.js').pics({ q: body.q, skip: body.skip, all: true })).out);
  if (op === 'post_cards') { let n = 0; try { n = await PO.freshen(); } catch (e) { return reply(503, headers, { ok: false, error: 'The posts did not load. Try again.' }); } return reply(200, headers, { ok: true, n: n }); }   /* patch POSTCARDS: the page saw an older card */
  if (op === 'mm_approvals') return reply(200, headers, { ok: true, items: redactPosts(await approvalsFor(onlyPosts)) });
  const d = String(body.decision || ''); if (['approve', 'reject', 'editpost', 'retrypost', 'approveone', 'leaveout', 'putback'].indexOf(d) < 0) return reply(400, headers, { ok: false, error: 'approve or reject' });
  if (onlyPosts) { const q = ((await core().kvListRead('gc_approval_queue')) || {}).list || [], x = q.find(function(y){ return y && String(y.id) === String(body.id || ''); }); if (!x || !PO.isPost(x)) return reply(403, headers, { ok: false, error: 'This one needs an admin.' }); }
  const SEE = require('./_lib/apprsee.js'), V = await SEE.viewer(who, await core().crmData(false).catch(function(){ return {}; }));   /* patch APPRSAFE */
  const a = await core().approvalAction({ op: d, id: String(body.id || ''), reason: String(body.reason || '').slice(0, 400), device: body.device, postId: body.postId, net: body.net, text: body.text, photoRef: body.photoRef, seen: body.seen }, who, V), o = MM.redact(SEE.answer(a.out, V));
  if (a.out && a.out.item && PO.isPost(a.out.item) && o.item) { o.item.meta = Object.assign({}, o.item.meta || {}, { view: (a.out.item.meta || {}).view }); }
  return reply(a.status, headers, o);
}
const PHOTO_OPS = { mm_photos: 1, mm_files: 1, mm_jobsfull: 1, mm_addphoto: 1, mm_editphoto: 1, mm_delphoto: 1 };
async function mmPhotoOps(op, body, who, headers){
  const PH = require('./_lib/mmphotos.js');
  if (op === 'mm_addphoto') { const a = await MM.addPhoto({ M: M, core: require('./portal.js')._core }, body, who); return reply(a.status, headers, a.out); }   /* patch MKTACTIVE: his photo goes on that job's GrayCo Photos */
  if (op === 'mm_editphoto' || op === 'mm_delphoto') { const a = await require('./_lib/mktadd.js')[op === 'mm_delphoto' ? 'remove' : 'edit']({ M: M, core: require('./portal.js')._core }, body, who); return reply(a.status, headers, a.out); }   /* patch MKTADDPHOTO: his own ones only */
  return reply(200, headers, await (op === 'mm_photos' ? PH.list(M, body, who) : op === 'mm_files' ? PH.files(M, body) : PH.jobsFull(M, body)));
}
async function mmOps(op, body, who, headers){
  const R = function(code, o){ return reply(code, headers, MM.redact(o)); };
  if (op === 'status') { const st = await S.status(), doc = await M.readDoc(), sc = SC.stageCfg(M._cfg(doc)); return R(200, { ok: true, role: 'marketing', platforms: st, stage: sc.stage, flags: sc.flags, mm: await MM.settings() }); }
  if (op === 'mm_boot') { const doc = await M.readDoc(); return R(200, { ok: true, role: 'marketing', name: who.name, stage: SC.stageCfg(M._cfg(doc)).stage, mm: await MM.settings() }); }
  if (op === 'library') {
    const d = await M.crmData(['gc_photo_ai']); const map = (d.gc_photo_ai && d.gc_photo_ai.map) || {}, tags = {};
    Object.keys(map).slice(-4000).forEach(function(k){ const t = map[k] || {}; tags[k] = { stage: t.stage || '', materials: (t.materials || []).slice(0, 4), area: t.area || '' }; });
    let testi = []; try { testi = (await require('./bid-inbox.js')._lib.kvGet('gc_x10_testimonials')) || []; } catch (e) {}
    testi = (Array.isArray(testi) ? testi : (testi.list || [])).filter(function(t){ return t && !t.deleted && t.permission === true && t.status === 'approved'; })
      .map(function(t){ return { id: t.id, pid: t.pid, first: String(t.name || '').split(/\s+/)[0], city: t.city, text: t.text, video: t.video && t.video.ref ? t.video.ref : '', at: t.at }; });
    return R(200, { ok: true, tags: tags, testimonials: testi });
  }
  if (op === 'plan_week') return R(200, await S.planWeek({ week: body.week || 'next', replace: body.replace === true, by: who.name || who.email }));
  if (op === 'swap') return R(200, await S.swapPost(String(body.id || ''), String(body.type || ''), String(body.service || ''), who.email));
  if (op === 'rewrite') return R(200, await S.readapt(String(body.id || '')));
  if (op === 'listings_sync') return R(200, await S.listingsSync(who.email));
  /* the marketing document, redacted both ways */
  if (op === 'mm_kv_read') { if (String(body.key) !== M.KEY) return R(403, { ok: false, error: 'Not a marketing record.' }); return reply(200, headers, { ok: true, value: MM.redactDoc(await M.readDoc()) }); }
  if (op === 'mm_kv_write') {
    if (String(body.key) !== M.KEY || !body.value || typeof body.value !== 'object') return R(403, { ok: false, error: 'Not a marketing record.' });
    let data = {}; try { data = await M.crmData(['projects']); } catch (e) {}
    const jobAddr = {}, jobNames = {}; (Array.isArray(data.projects) ? data.projects : []).forEach(function(p){ if (!p) return; jobAddr[String(p.id)] = [p.address, p.jobAddress].filter(Boolean).map(String); jobNames[String(p.id)] = [p.client, p.clientName, p.customer].filter(Boolean).map(String); });
    const w = await M.update(function(d){ return MM.mergeWrite(d, body.value, { name: who.name || who.email, jobAddr: jobAddr, jobNames: jobNames }); });
    return R(w.ok ? 200 : 503, { ok: w.ok, changed: (w.changed || []).length });
  }
  /* the jobs as a marketing projection, the photos he may use, and one picture link at a time */
  if (op === 'mm_jobs') { const data = await M.crmData(['projects', 'gc_photos', 'gc_deleted_projects']), doc = await M.readDoc(); return reply(200, headers, { ok: true, jobs: MM.jobs(data, doc), photos: MM.photos(data, doc) }); }   /* built safe: no customer, no money, no house number */
  if (PHOTO_OPS[op]) return await mmPhotoOps(op, body, who, headers);   /* patch MKTPHOTOS: every photo of every job, as an admin has them in GrayCo Photos (+ MMJOBS, MKTACTIVE) */
  if (op === 'mm_team') { const data = await M.crmData(['projects', 'schedule', 'gc_deleted_projects']); const f = String(body.from || '').slice(0, 10), t2 = String(body.to || '').slice(0, 10); return reply(200, headers, { ok: true, items: MM.teamSchedule(data, f, t2) }); }   /* MMJOBS */
  if (op === 'ba_picks') return reply(200, headers, Object.assign({ ok: true }, await require('./_lib/bapicks.js').load({ M: M })));   /* patch BAPICKS: built safe — city + job tail, no customer, address or money */
  if (op === 'mm_file') {
    const ref = String(body.ref || ''); const data = await M.crmData(['projects', 'gc_photos', 'gc_deleted_projects']), doc = await M.readDoc(), ix = await require('./_lib/mmphotos.js').index().catch(function(){ return { refs: {} }; });
    let testi = []; try { testi = (await require('./bid-inbox.js')._lib.kvGet('gc_x10_testimonials')) || []; } catch (e) {}
    if (!ix.refs[ref] /* patch MKTPHOTOS */ && !MM.allowedRefs(data, doc, Array.isArray(testi) ? testi : (testi.list || []))[ref]) return reply(403, headers, { ok: false, error: 'That file is not part of marketing.' });
    const url = await M.signRef(ref, 3600); return reply(url ? 200 : 404, headers, { ok: !!url, url: url });
  }
  /* My leads */
  if (op === 'my_leads') {
    const data = await M.crmData(['leads', 'projects', 'users']), doc = await M.readDoc(), st = await MM.settings();
    const rows = MM.myLeads(data, doc, { soldValues: st.soldValues });
    return R(200, { ok: true, rows: rows, funnel: MM.funnel(rows, M._recs(doc, 'adcamps'), M._cfg(doc).socFocus, { soldValues: st.soldValues }), soldValues: st.soldValues });
  }
  /* patch LEADSCORE: 📊 Lead scoreboard — the sources part only (no PM rows), no names / phones / addresses, sold values only when allowed */
  if (op === 'mm_leadscore') {
    const d = await M.crmData(['leads', 'projects', 'invs', 'invoices', 'expenses', 'estimates', 'users']), doc = await M.readDoc(), st = await MM.settings();
    const fix = {}; Object.keys(doc.srcfix || {}).forEach(function(k){ const r = doc.srcfix[k]; if (r && !r.del && r.key && r.channel) fix[r.key] = r.channel; });
    const seen = {}, invs = [].concat(Array.isArray(d.invs) ? d.invs : [], Array.isArray(d.invoices) ? d.invoices : []).filter(function(x){ if (!x || !x.id || seen[x.id]) return false; seen[x.id] = 1; return true; });
    const res = require('./_lib/leadscore.js').compute({ leads: d.leads, projects: d.projects, invs: invs, expenses: d.expenses, estimates: d.estimates, users: d.users, srcfix: fix,
      spend: M._recs(doc, 'spend'), days: body.days, from: body.from, to: body.to, segment: body.segment, sourcesOnly: true, redact: true, soldValues: st.soldValues });
    return R(200, Object.assign({ ok: true }, res));
  }
  /* his To-Dos and Today's plan */
  if (op === 'mm_tasks') {
    const cur = await core().kvListRead('gc_office_tasks'), doc = await M.readDoc(), nowMs = Date.now();
    const posts = M._recs(doc, 'posts').filter(function(p){ return p.scheduleAt && Date.parse(p.scheduleAt) >= nowMs - 864e5 && Date.parse(p.scheduleAt) <= nowMs + 7 * 864e5; }).sort(function(a, b){ return a.scheduleAt < b.scheduleAt ? -1 : 1; });
    const drafts = M._recs(doc, 'posts').filter(function(p){ return (p.status === 'draft' && !p.daily) || p.status === 'rejected'; }).length;   /* patch POSTCAL: the ready daily posts are not a to-do */
    const q = ((await core().kvListRead('gc_approval_queue')) || {}).list || [];
    return R(200, { ok: true, tasks: MM.myTasks(cur && cur.list, who.email, who.marketing === true), plan: { posts: posts.map(function(p){ return { id: p.id, title: p.title, when: p.scheduleAt, status: p.status }; }), drafts: drafts,
      approvals: q.filter(function(x){ return x && x.status === 'waiting' && (x.mmOk === true || PO.isPost(x)); }).length, week: M._recs(doc, 'socweeks').filter(function(w){ return w.status === 'draft' || w.status === 'rejected'; }).map(function(w){ return w.id; }) } });
  }
  if (op === 'mm_task') {
    const id = String(body.id || ''), email = who.email, at = new Date().toISOString();
    const r = await core().kvListUpdate('gc_office_tasks', function(l){
      if (body.add) { const label = String(body.add.label || '').trim().slice(0, 200); if (!label) return null; const t = { id: 'TM' + Date.now() + Math.floor(Math.random() * 1000), label: label, due: /^\d{4}-\d{2}-\d{2}$/.test(String(body.add.due || '')) ? body.add.due : '', done: false, addedAt: at, updatedAt: at, assignees: [email], assignee: who.name || email, personal: true, self: true, kind: 'assigned', assignedBy: email, addedBy: who.name || email };
        return { list: l.concat([t]), check: function(x){ return x.some(function(y){ return y.id === t.id; }); }, result: t.id }; }
      const t = l.find(function(x){ return String(x.id) === id; }); if (!t || !MM.mine(t, email, who.marketing === true)) return null;
      if (body.itemId) { const it = (t.items || []).find(function(i){ return String(i.id) === String(body.itemId); }); if (!it) return null; it.done = body.done === true; }
      else { t.done = body.done === true; t.doneAt = t.done ? at : ''; t.doneBy = t.done ? (who.name || email) : ''; }
      t.updatedAt = at; return { list: l, check: function(){ return true; }, result: t.id };
    });
    return R(r.ok && r.result ? 200 : 403, { ok: !!(r.ok && r.result), id: r.result });
  }
  /* the marketing approvals: the list (what he may decide is marked), approve / reject what carries mmOk, queue his drafts */
  if (POST_OPS[op]) return await postOps(op, body, who, headers, false);   /* patch MKTEITHER */
  if (op === 'ideas') return R(200, await ideasView(who, false));   /* 💡 Ideas & experiments: results + the monthly scorecard */
  if (op === 'mm_upload') {   /* a picture / short video from a content session or a post: stored like the CRM stores files (fingerprint name), marked in the marketing document */
    const m = /^data:((?:image|video)\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(String(body.dataUrl || ''));
    if (!m) return R(400, { ok: false, error: 'A picture or a video, please.' });
    const buf = Buffer.from(m[2], 'base64'); if (buf.length > 4.5 * 1024 * 1024) return R(413, { ok: false, error: 'Too big (4.5 MB at most here).' });
    const ext = (m[1].split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace('quicktime', 'mov').replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
    const name = require('crypto').createHash('sha256').update(buf).digest('hex') + '.' + ext, sb = (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const r = await fetch(sb + '/storage/v1/object/crm-files/' + name, { method: 'POST', headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': m[1], 'x-upsert': 'true' }, body: buf });
    if (!r.ok) return R(502, { ok: false, error: 'Could not store it (' + r.status + ').' });
    const ref = 'sb:crm-files/' + name;
    await M.update(function(d){ const id = 'up_' + name.slice(0, 16); (d.media = d.media || {})[id] = Object.assign({}, d.media[id] || {}, { id: id, ref: ref, kind: /^video/.test(m[1]) ? 'video' : 'photo', name: String(body.name || '').slice(0, 80), by: who.name || who.email, createdAt: new Date().toISOString() }); return [['media', id]]; });
    return R(200, { ok: true, ref: ref });
  }
  if (op === 'mm_queue') { const a = await M.queueForApproval({ kind: String(body.kind || ''), recId: String(body.recId || ''), again: body.again === true }, who, { queueApproval: core().queueApproval, officeTodo: core().officeTodo }); return R(a.status, a.out); }
  if (op === 'mm_review_reply') { const a = await M.approveReply(String(body.id || ''), body.text, who); return R(a.status, a.out); }
  if (op === 'mm_website') { let v = null; try { v = (await M.crmData(['roofPriceRanges'])).roofPriceRanges || null; } catch (e) {} return R(200, { ok: true, roofPriceRanges: v || null, forms: ['general', 'roofing', 'storm', 'water', 'remodel', 'commercial', 'roofprice'] }); }
  if (op === 'mm_lobby_offers') {   /* patch MKTFIX */ /* 📺 Lobby TV → 🏷 Offers: read; save his changes as waiting for an admin */
    const K = 'gc_lobby_offers', row = await M.kvRow(K), cur = row.v && typeof row.v === 'object' && !Array.isArray(row.v) ? row.v : {}, offers = Object.assign({}, cur.offers || {});
    const inc = body.value && body.value.offers && typeof body.value.offers === 'object' ? body.value.offers : null;
    let n = 0;
    if (inc) {
      const norm = function(o){ const x = Object.assign({}, o || {}); ['at', 'by', 'pending', 'approvedBy', 'approvedAt'].forEach(function(k){ delete x[k]; }); return JSON.stringify(MM.redact(x)); };
      Object.keys(inc).slice(0, 80).forEach(function(id){ const o = inc[id]; if (!/^[\w-]{1,60}$/.test(id) || !o || typeof o !== 'object' || Array.isArray(o)) return; if (offers[id] && norm(offers[id]) === norm(o)) return;
        const nx = Object.assign({}, MM.redact(o), { id: id, pending: true, by: who.name || who.email, at: new Date().toISOString() }); delete nx.approvedBy; delete nx.approvedAt; offers[id] = nx; n++; });
      if (n) { const sb = (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
        const w = await fetch(sb + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: K, value: Object.assign({}, cur, { offers: offers, at: new Date().toISOString() }), updated_at: new Date().toISOString() }) });
        if (!w.ok) return R(502, { ok: false, error: 'Could not save the offers (' + w.status + ').' }); }
    }
    return R(200, { ok: true, changed: n, value: Object.assign({}, cur, { offers: offers }) });
  }
  if (/^mf_/.test(op)) { const a = await require('./_lib/mktfeat.js').op(op, body, who, { marketing: true }); return R(a.status, a.out); }   /* patch MKTFEAT: review tracker, rankings (redacted again by R) */
  if (/^mmmsg_/.test(op)) { const a = await require('./_lib/mmmsg.js').op(op, body, who, { marketing: true }); return R(a.status, a.out); }   /* patch MKTOFFICE: his messages with the admins (redacted by R) */
  if (op === 'mm_call_lead') { const a = await require('./_lib/calllead.js').add(body, who); return R(a.ok ? 200 : 400, a); }   /* patch MKTOFFICE: 📞 a phone call lead → the Lead Inbox */
  return R(403, { ok: false, error: 'Not part of the Marketing Manager profile.' });
}
exports._mmOps = function(op, body, who){ return mmOps(op, body, who, {}); };   /* patch LEADSCORE: tests call the Marketing Manager's ops offline */
exports.handler = async function(event){
  const q = event.queryStringParameters || {};
  try { await require('./_lib/mktkeys.js').loadEnv(); } catch (e) {}   /* patch MKTTRENDS: platform keys entered in the CRM (sealed) */
  if (event.httpMethod === 'GET' && q.callback === '1') {
    try { const r = await S.callback(q); return r.ok ? page(r.platform + ' is connected', 'Approved posts go out on it at their time. You can close this tab.', true) : page('Not connected', r.error, false); }
    catch (e) { return page('Not connected', String(e && e.message || e).slice(0, 200), false); }
  }
  if (event.httpMethod === 'GET' && q.media) { try { return await mediaReply(String(q.media)); } catch (e) { return { statusCode: 500, headers: { 'Content-Type': 'text/plain' }, body: 'error' }; } }
  const headers = Object.assign(gcCors(event, 'POST, OPTIONS'), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  if (event.httpMethod !== 'POST') return reply(405, headers, { ok: false, error: 'Method not allowed' });
  const who = await MM.orStaff(await gcStaffAuth(event), event);   /* patch MM: or the Marketing Manager */
  if (!who.ok) return reply(who.statusCode, headers, { ok: false, error: who.error });
  if (!(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)) return reply(500, headers, { ok: false, error: 'Server setting missing: SUPABASE_SERVICE_KEY.' });
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return reply(400, headers, { ok: false, error: 'Bad request' }); }
  const op = String(body.op || '');
  let data = {}; try { data = await M.crmData(['users']); } catch (e) {}
  const role = M.roleOf(who, data), admin = role === 'admin', office = admin || role === 'office';
  if (op === 'mm_links') {   /* patch MKTPHONE: 🔗 Quick links, for the Marketing Manager (either sign-in) and admins */
    if (!(who.marketing || admin || await MM.isPosition(who, data.users))) return reply(403, headers, { ok: false, error: 'Quick links are changed by marketing and admins.' });
    try { const a = await require('./_lib/mktlinks.js').op(M, body, who); return reply(a.status, headers, a.out); } catch (e) { return reply(500, headers, { ok: false, error: 'Not saved. Try again.' }); } }
  if (op === 'mktmeet') { try { const a = await require('./_lib/mktmeet.js').op(body, who, { users: data.users }); return reply(a.status, headers, a.out); } catch (e) { return reply(500, headers, { ok: false, error: 'The marketing meetings hit a problem. Try again in a minute.' }); } }   /* patch MKTMEET: the 1st and 15th; it checks who by role itself */
  if (PHOTO_OPS[op] && !who.marketing && !office && await MM.isPosition(who, data.users)) { try { return await mmPhotoOps(op, body, who, headers); } catch (e) { return reply(500, headers, { ok: false, error: 'Marketing hit a problem: ' + String(e && e.message || e).slice(0, 160) }); } }   /* patch MKTPHOTOS: an employee whose position is Marketing Manager */
  if (POST_OPS[op] && !who.marketing && ((op === 'post_pics' || op === 'post_cards') && office || await MM.isPosition(who, data.users))) { try { return await postOps(op, body, who, headers, true); } catch (e) { return reply(500, headers, { ok: false, error: 'Marketing hit a problem: ' + String(e && e.message || e).slice(0, 160) }); } }   /* patch MKTEITHER */
  if (who.marketing) { try { return await mmOps(op, body, who, headers); } catch (e) { return reply(500, headers, { ok: false, error: 'Marketing hit a problem: ' + String(e && e.message || e).slice(0, 160) }); } }   /* patch MM */
  try {
    if (op === 'mm_settings') {   /* patch MM: the admin settings of the Marketing Manager profile (gc_kv gc_mkt_admin) */
      if (body.set) { if (!admin) return reply(403, headers, { ok: false, error: 'Only an admin changes that.' }); return reply(200, headers, { ok: true, mm: await MM.setSettings(body.set, who) }); }
      return reply(200, headers, { ok: true, mm: await MM.settings() });
    }
    if (op === 'status') {
      const st = await S.status(), doc = await M.readDoc(), sc = SC.stageCfg(M._cfg(doc));
      return reply(200, headers, { ok: true, role: role, platforms: st, stage: sc.stage, since: sc.since, flags: sc.flags, known: sc.known.length, hint: admin ? await S.stageHint(doc, data) : null, redirect: S.redirectUri() });
    }
    if (op === 'library') {
      const d = await M.crmData(['gc_photo_ai']); const map = (d.gc_photo_ai && d.gc_photo_ai.map) || {}, tags = {};
      Object.keys(map).slice(-4000).forEach(function(k){ const t = map[k] || {}; tags[k] = { stage: t.stage || '', materials: (t.materials || []).slice(0, 4), area: t.area || '' }; });
      let testi = []; try { testi = (await require('./bid-inbox.js')._lib.kvGet('gc_x10_testimonials')) || []; } catch (e) {}
      testi = (Array.isArray(testi) ? testi : (testi.list || [])).filter(function(t){ return t && !t.deleted && t.permission === true && t.status === 'approved'; })
        .map(function(t){ return { id: t.id, pid: t.pid, first: String(t.name || '').split(/\s+/)[0], city: t.city, text: t.text, video: t.video && t.video.ref ? t.video.ref : '', at: t.at }; });
      return reply(200, headers, { ok: true, tags: tags, testimonials: testi });
    }
    if (op === 'ba_picks') { if (!office) return reply(403, headers, { ok: false, error: 'Before / after picks: the Marketing Manager, the office and admins.' }); return reply(200, headers, Object.assign({ ok: true }, await require('./_lib/bapicks.js').load({ M: M }))); }   /* patch BAPICKS */
    if (op === 'ideas') { if (!admin) return reply(403, headers, { ok: false, error: 'Ideas & experiments: the Marketing Manager and admins.' }); return reply(200, headers, await ideasView(who, true, body.month)); }   /* patch MM */
    if (op === 'feature_requests') { if (!admin) return reply(403, headers, { ok: false, error: 'Admins only.' }); let v = []; try { v = (await M.kvRow(M.FEATURE_KEY)).v || []; } catch (e) {} return reply(200, headers, { ok: true, list: Array.isArray(v) ? v : [] }); }
    if (op === 'my_leads_admin' || op === 'mm_website') {   /* patch MM: the same views for the office / admins (they may see everything anyway) */
      if (!office) return reply(403, headers, { ok: false, error: 'The office or an admin does that.' });
      if (op === 'mm_website') { let v = null; try { v = (await M.crmData(['roofPriceRanges'])).roofPriceRanges || null; } catch (e) {} return reply(200, headers, { ok: true, roofPriceRanges: v || null }); }
      const data = await M.crmData(['leads', 'projects', 'users']), doc = await M.readDoc(), rows = MM.myLeads(data, doc, { soldValues: true });
      return reply(200, headers, { ok: true, rows: rows, funnel: MM.funnel(rows, M._recs(doc, 'adcamps'), M._cfg(doc).socFocus, { soldValues: true }), soldValues: true });
    }
    if (/^mf_/.test(op)) { const a = await require('./_lib/mktfeat.js').op(op, body, who, { admin: admin, office: office }); return reply(a.status, headers, a.out); }   /* patch MKTFEAT */
    if (/^mmmsg_/.test(op)) { if (!admin) return reply(403, headers, { ok: false, error: 'Messages to marketing: admins.' }); const a = await require('./_lib/mmmsg.js').op(op, body, who, { admin: true }); return reply(a.status, headers, a.out); }   /* patch MKTOFFICE: 💬 admin ⇄ Marketing Manager */
    if (!office) return reply(403, headers, { ok: false, error: 'The office or an admin does that.' });
    if (op === 'plan_week') return reply(200, headers, await S.planWeek({ week: body.week || 'next', replace: body.replace === true, by: who.name || who.email }));
    if (op === 'swap') return reply(200, headers, await S.swapPost(String(body.id || ''), String(body.type || ''), String(body.service || ''), who.email));
    if (op === 'rewrite') return reply(200, headers, await S.readapt(String(body.id || '')));
    if (op === 'listings_sync') return reply(200, headers, await S.listingsSync(who.email));
    if (!admin) return reply(403, headers, { ok: false, error: 'Only an admin does that.' });
    if (op === 'meta_link') return reply(200, headers, await require('./_lib/fblink.js').link({ token: body.token, pageId: body.pageId }, who.name || who.email));   /* patch FBLINK: one key links Facebook + Instagram */
    if (op === 'connect') { const u = S.authUrl(String(body.platform || ''), who.email); return reply(u ? 200 : 400, headers, u ? { ok: true, url: u } : { ok: false, error: 'Not set up on Netlify yet — see the steps in 🔌 Connections.' }); }
    if (op === 'disconnect') { await S.forget(String(body.platform || '')); return reply(200, headers, { ok: true }); }
    if (op === 'set_stage') return reply(200, headers, await S.setStage(body.stage, { email: who.email, name: who.name }, body.note));
    return reply(400, headers, { ok: false, error: 'Unknown op' });
  } catch (e) { return reply(500, headers, { ok: false, error: 'Marketing hit a problem: ' + String(e && e.message || e).slice(0, 160) }); }
};
