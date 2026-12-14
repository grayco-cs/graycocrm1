/* ============================================================================
   GrayCo — 📣 NOTICE TO BIDDERS (patch BIDNOTICE, owner 12/14).   netlify/functions/_lib/bidnotice.js

   Owner: "Make a notice to bidders e-mail for each job and for the entire portal, so I can e-mail who is bidding, who downloaded plans,
   etc. — news or addendums — and if I have anything for the entire community of bidders to see I can mass e-mail at once." + "I want to
   BCC all portal subs right now and couldn't get the list."

   ONE JOB (CRM 🏗 Bid portal → 📂 Manage, and the bid site's staff job page):
     audience = the people on the job, from what is already recorded in sp_rows (nothing new is tracked):
       Invited (invites) · Viewed (activity 'view') · Downloaded plans (activity 'download') · Said they're bidding (intents 'yes') ·
       Submitted a bid (bids — not a hand-entered / withdrawn one — and supplier quotes) · Not bidding (intents 'no': left out unless ticked)
       · by trade (the account's trades + the trades they were invited for).
     Optional: post it as an ADDENDUM (bid-hub's own addendum op — numbered, on the job's Addenda, subs acknowledge it) and the notice
     links it; files attached to a plain notice are shown to the people who got it (signed links on the bid site).
   THE WHOLE PORTAL (Admin only): every approved sub / supplier account, by trade / area / active in the last N days; posted as a
     news banner on the bid site home too (when ticked).
   📋 Copy BCC list / ⬇ Export e-mails (CSV) for any audience: Admin only.

   RULES
     · Staff only. A job notice: an Admin, or the PM / estimator on that job (by the job's PM / estimator fields, never a name).
       The whole portal and the address lists: an Admin (owners count as Admins — _lib/staff-role.js via bid-hub whoIs).
     · Never a customer (any e-mail on a CRM customer / job / lead) and never staff (_lib/staff-mail.js). Never a removed / blocked /
       not-approved account (an invited e-mail with no account yet is fine — GrayCo invited them).
     · Opt-outs: the notice's own "Unsubscribe from bid notices" link (sp_rows bnoptout), 🔕 E-mail off for that person
       (_lib/contactpref.js), the news unsubscribe list (_lib/news.js) — all left out and counted.
     · Every e-mail goes to ONE address (never To/CC/BCC lists — nobody sees another bidder). One per person per notice: a ledger row
       sp_rows bnsent/<notice>__<hash> is claimed (insert-if-absent) before the e-mail goes.
     · Rate limited: at most BATCH per call, HOUR_CAP an hour for all notices together (well under the 🛡 mail guard's hourly limit);
       the page's "Send" keeps calling until done, and the hourly run (bid-notice-scheduled.js) finishes anything left.
     · Quiet hours (the sub notices' 6 PM – 7 AM Central, _lib/subnotify.js): Send saves it and it goes at 7:00 AM.
     · Nothing is sent by itself: a person writes it, previews it and presses Send (with the count they saw — a changed list asks again).
     · Sends tagged 'trade' (like a bid invite) so the mail guard / contact switches / per-address caps still apply.
   SUBS see, on the bid site, only the notices sent to them, a job notice shown to everyone on that job ("show on the job page"), and
   the portal-wide news banners. Never who else got it, never an address.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)) && s(e).length <= 200; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function fail(code, msg){ const e = new Error(msg); e.status = code; return e; }
function hid(x){ return crypto.createHash('sha1').update(s(x)).digest('hex').slice(0, 16); }
function nowIso(){ return new Date(D.now()).toISOString(); }

const CATS = ['invited', 'viewed', 'downloaded', 'bidding', 'submitted', 'notBidding'];
const CAT_LABEL = { invited: 'Invited', viewed: 'Viewed', downloaded: 'Downloaded plans', bidding: "Said they're bidding", submitted: 'Submitted a bid', notBidding: 'Not bidding' };
const BATCH = 40, HOUR_CAP = 200, TIME_MS = 7000, GAP_MS = 120, LOCK_MS = 60e3;
const PORTAL = '__portal';

/* ── deps (the test replaces them) ── */
function SP(){ return require('../subportal.js')._hub; }
function sbUrl(){ return s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svc(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
const D = {
  now: function(){ return Date.now(); },
  sleep: function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); },
  hub: function(){ return SP(); },
  staffCheck: async function(){ const SM = require('./staff-mail.js'); await SM.load().catch(function(){}); return function(e){ return SM.isStaffEmail(e); }; },
  /* every e-mail on a CRM customer, job (its customer) or lead → never a bidder notice */
  customers: async function(){
    const set = new Set(); let data = {};
    try { data = await SP().crmData(); } catch (e) { data = {}; }
    const add = function(v){ s(v).split(/[,;\s]+/).forEach(function(x){ const a = low(x); if (okEmail(a)) set.add(a); }); };
    arr(data.customers).forEach(function(c){ if (c) { add(c.email); add(c.contactEmail); add(c.email2); } });
    arr(data.projects).forEach(function(p){ if (p) { add(p.clientEmail); add(p.customerEmail); add(p.email); add(p.ownerEmail); } });
    arr(data.leads).forEach(function(l){ if (l) { add(l.email); add(l.contactEmail); } });
    return set;
  },
  contactOff: async function(emails){ try { const CP = require('./contactpref.js'); return new Set((await CP.check({ emails: emails })).filter(function(h){ return h.what === 'email'; }).map(function(h){ return low(h.to); })); } catch (e) { return new Set(); } },
  newsOff: async function(emails){ try { return await require('./news.js').suppressed(emails); } catch (e) { return new Set(); } },
  blocked: async function(){ try { return await require('./subblock.js').matcher(); } catch (e) { return function(){ return false; }; } },
  /* quiet → the ms it opens (7:00 AM Central), else 0 */
  quietUntil: async function(ms){ try { const SN = require('./subnotify.js'), set = await SN.settings(); return SN.quiet(ms, set) ? SN.nextOpen(ms, set) : 0; } catch (e) { return 0; } },
  send: async function(to, subject, html){ const H = SP(); return require('./custquiet.js').run('trade', function(){ return H.sendMail(to, subject, html); }); },
  /* insert-if-absent: true only for the caller that made the row (the one-per-person ledger) */
  claim: async function(row){
    const rec = { key: row.collection + '/' + row.id, collection: row.collection, id: row.id, job_id: row.job_id || null, user_id: row.user_id || null, email: row.email || null, data: row.data, updated_at: new Date().toISOString(), updated_by: 'bid notice' };
    const r = await fetch(sbUrl() + '/rest/v1/sp_rows?on_conflict=key', { method: 'POST', headers: { apikey: svc(), Authorization: 'Bearer ' + svc(), 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify([rec]) });
    if (!r.ok) throw fail(502, 'Database write failed (' + r.status + ').');
    const j = await r.json().catch(function(){ return []; }); return Array.isArray(j) && j.length === 1;
  },
  addendum: async function(who, body){ return require('../bid-hub.js')._ops.addendum(who, body); },
  markAddendum: async function(jobId, num, patch){ try { await require('./bp-notice.js').mark(SP(), jobId, 'addendum', num, patch); } catch (e) {} }
};

/* ── rows ── */
function row(collection, id, data, extra){ return Object.assign({ collection: collection, id: id, job_id: null, user_id: null, email: null, data: data }, extra || {}); }
async function rowsOf(col, jobId){ const H = D.hub(); try { return await H.listRows(jobId ? [H.eq('collection', col), H.eq('job_id', jobId)] : [H.eq('collection', col)]); } catch (e) { if (col === 'bnotices' || col === 'bnoptout' || col === 'bnsent') return []; throw e; } }
async function users(){ return (await rowsOf('users')).map(function(r){ return r.data || {}; }).filter(function(u){ return u && s(u.id); }); }

/* ── who may send ── */
function staffIdOf(email){ return 'st_' + low(email).split('@')[0].replace(/[^a-z0-9]+/g, '_').slice(0, 40); }
function onJob(who, job){
  const e = low(who && who.email); if (!e || !job) return false;
  const c = obj(job.contacts), id = staffIdOf(e);
  return [job.pmEmail, job.estimatorEmail, c.pmEmail, c.estEmail].some(function(x){ return low(x) === e; }) || s(job.pmId) === id || s(job.estimatorId) === id;
}
function canJob(who, job){ return !!(who && who.ok !== false && (who.admin || onJob(who, job))); }
function canPortal(who){ return !!(who && who.ok !== false && who.admin); }

/* ── the people ── */
function tradesOf(list){ const seen = {}; return arr(list).map(s).filter(function(t){ return t && !seen[low(t)] && (seen[low(t)] = 1); }); }
function person(u, email){
  return { key: u ? s(u.id) : 'e:' + low(email), userId: u ? s(u.id) : '', email: low(u ? u.email : email), name: s(u && u.name), company: s(u && (u.company || u.dbaName)), role: s(u && u.role) || 'sub',
    trades: tradesOf(u && u.trades), lang: u && u.lang === 'es' ? 'es' : 'en', account: !!u, approved: !!(u && u.approved === true), gone: !!(u && (u.archivedAt || u.signinDisabled === true || u.removedAt)),
    area: u ? [u.serviceArea, u.businessCity, u.businessState, u.businessZip, arr(u.serviceAreas).join(' ')].map(s).join(' ') : '', flags: {}, lastAt: '' };
}
async function jobPeople(jobId){
  const H = D.hub();
  const jr = await H.getRow('jobs', s(jobId)), job = jr && jr.data;
  if (!job || H.isGone(job)) throw fail(404, 'No such bid job.');
  const [us, inv, acts, ints, bids, mqs] = await Promise.all([users(), rowsOf('invites', job.id), rowsOf('activity', job.id), rowsOf('intents', job.id), rowsOf('bids', job.id), rowsOf('mquotes', job.id)]);
  const byId = {}, byEmail = {}; us.forEach(function(u){ byId[s(u.id)] = u; if (okEmail(low(u.email))) byEmail[low(u.email)] = u; });
  const P = {};
  const get = function(uid, email){
    const u = (uid && byId[s(uid)]) || (email && byEmail[low(email)]) || null;
    if (!u && !okEmail(low(email))) return null;
    if (u && u.role !== 'sub' && u.role !== 'supplier') return null;   /* a GrayCo admin profile is never a bidder */
    const p = person(u, email); return P[p.key] || (P[p.key] = p);
  };
  inv.forEach(function(r){ const d = r.data || {}; if (d.archivedAt) return; const p = get('', d.email || r.email); if (!p) return; p.flags.invited = true;
    if (!p.account) { p.name = p.name || s(d.name); p.company = p.company || s(d.company); } p.trades = tradesOf(p.trades.concat(arr(d.trades))); });
  acts.forEach(function(r){ const d = r.data || {}; const p = get(s(r.user_id || d.userId), ''); if (!p) return; if (d.kind === 'download') p.flags.downloaded = true; else if (d.kind === 'view') p.flags.viewed = true; });
  ints.forEach(function(r){ const d = r.data || {}; const p = get(s(r.user_id || d.userId), d.userEmail); if (!p) return; if (d.intent === 'yes') p.flags.bidding = true; else if (d.intent === 'no') p.flags.notBidding = true; });
  bids.concat(mqs).forEach(function(r){ const d = r.data || {}; if (d.manual || d.withdrawn === true) return; const p = get(s(r.user_id || d.userId), d.userEmail); if (p) p.flags.submitted = true; });
  /* a sub who bid / said yes is not "not bidding" any more (their newest answer wins only on intents; a sent bid beats a "no") */
  Object.keys(P).forEach(function(k){ if (P[k].flags.submitted) P[k].flags.notBidding = false; });
  return { job: job, people: Object.keys(P).map(function(k){ return P[k]; }) };
}
async function portalPeople(){
  const [us, acts, ints, bids] = await Promise.all([users(), rowsOf('activity'), rowsOf('intents'), rowsOf('bids')]);
  const last = {};
  const seen = function(uid, at){ uid = s(uid); at = s(at); if (uid && at && (!last[uid] || at > last[uid])) last[uid] = at; };
  acts.concat(ints, bids).forEach(function(r){ const d = r.data || {}; if (d.manual) return; seen(r.user_id || d.userId, d.at || d.submittedAt || d.createdAt); });   /* a bid GrayCo typed in is not the sub's activity */
  return us.filter(function(u){ return (u.role === 'sub' || u.role === 'supplier') && u.approved === true; }).map(function(u){
    const p = person(u); p.lastAt = [last[s(u.id)], s(u.lastSeenAt), s(u.lastSignInAt)].filter(Boolean).sort().pop() || ''; return p; });
}

/* ── who is left out, and why (never sent; counted) ── */
async function screen(people){
  const emails = people.map(function(p){ return p.email; }).filter(okEmail);
  const [isStaff, cust, off1, off2, blocked, own] = await Promise.all([D.staffCheck(), D.customers(), D.contactOff(emails), D.newsOff(emails), D.blocked(), optouts()]);
  people.forEach(function(p){
    p.out = !okEmail(p.email) ? 'noEmail' : isStaff(p.email) ? 'staff' : cust.has(p.email) ? 'customer' : blocked(p.email) ? 'blocked'
      : (p.account && (!p.approved || p.gone)) ? 'notApproved' : (own.has(p.email) || off1.has(p.email) || off2.has(p.email)) ? 'optedOut' : '';
  });
  return people;
}
async function optouts(){ const set = new Set(); (await rowsOf('bnoptout')).forEach(function(r){ const d = r.data || {}; if (!d.undoneAt && okEmail(low(d.email))) set.add(low(d.email)); }); return set; }

/* ── the filter ── */
function cleanFilter(f, scope){
  f = obj(f); const out = { trades: tradesOf(f.trades).slice(0, 40) };
  if (scope === 'portal') {
    out.area = s(f.area).slice(0, 80); const n = parseInt(f.activeDays, 10); out.activeDays = n > 0 && n <= 3650 ? n : 0;
    out.roles = /^(sub|supplier)$/.test(s(f.roles)) ? s(f.roles) : 'all';
  } else {
    const c = arr(f.cats).map(s).filter(function(x){ return CATS.indexOf(x) > -1; });
    out.cats = c.length ? c : CATS.filter(function(x){ return x !== 'notBidding'; });   /* default: everyone on the job but "Not bidding" */
  }
  return out;
}
function tradeHit(p, trades){ if (!trades.length) return true; return trades.some(function(t){ t = low(t); return p.trades.some(function(m){ m = low(m); return m === t || m.indexOf(t) > -1 || t.indexOf(m) > -1; }); }); }
function matches(p, f, scope){
  if (!tradeHit(p, f.trades)) return false;
  if (scope === 'portal') {
    if (f.roles !== 'all' && p.role !== f.roles) return false;
    if (f.area && low(p.area).indexOf(low(f.area)) < 0) return false;
    if (f.activeDays) { const t = Date.parse(p.lastAt); if (!t || D.now() - t > f.activeDays * 864e5) return false; }
    return true;
  }
  if (p.flags.notBidding && f.cats.indexOf('notBidding') < 0) return false;
  return f.cats.some(function(c){ return !!p.flags[c]; });
}
/* → { counts, excluded, trades, people (the ones it goes to), all } */
async function audience(scope, jobId, filter){
  scope = scope === 'portal' ? 'portal' : 'job';
  const base = scope === 'portal' ? { job: null, people: await portalPeople() } : await jobPeople(jobId);
  const f = cleanFilter(filter, scope);
  const all = await screen(base.people);
  const counts = {}, excluded = {}, trades = {};
  if (scope === 'job') CATS.forEach(function(c){ counts[c] = all.filter(function(p){ return !p.out && p.flags[c]; }).length; });
  all.forEach(function(p){ if (p.out) excluded[p.out] = (excluded[p.out] || 0) + 1; else p.trades.forEach(function(t){ trades[t] = (trades[t] || 0) + 1; }); });
  const to = all.filter(function(p){ return !p.out && matches(p, f, scope); });
  /* the excluded ones the filter would have reached (what the page says "left out") */
  const left = all.filter(function(p){ return p.out && (scope === 'portal' ? matches(p, Object.assign({}, f, { activeDays: 0 }), scope) : CATS.some(function(c){ return p.flags[c]; })); });
  const leftOut = {}; left.forEach(function(p){ leftOut[p.out] = (leftOut[p.out] || 0) + 1; });
  return { scope: scope, job: base.job, filter: f, counts: counts, excluded: leftOut, total: to.length, people: to,
    trades: Object.keys(trades).sort(function(a, b){ return trades[b] - trades[a] || a.localeCompare(b); }).slice(0, 60).map(function(t){ return { trade: t, n: trades[t] }; }) };
}
/* what staff see of a person (an e-mail only for an Admin) */
function view(p, admin){
  const o = { key: p.key, name: p.name, company: p.company, role: p.role, trades: p.trades.slice(0, 6), flags: CATS.filter(function(c){ return p.flags[c]; }), account: p.account };
  if (admin) o.email = p.email; return o;
}
function csvCell(v){ v = s(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function csv(people){
  return ['Name,Company,E-mail,Trades,Status'].concat(people.map(function(p){ return [p.name, p.company, p.email, p.trades.join('; '), CATS.filter(function(c){ return p.flags[c]; }).map(function(c){ return CAT_LABEL[c]; }).join('; ')].map(csvCell).join(','); })).join('\n') + '\n';
}

/* ── the e-mail ── */
function secret(){ return s(process.env.BID_NOTICE_SECRET) || ('bn|' + svc()); }
function unsubToken(email){ const e = Buffer.from(low(email)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return e + '.' + crypto.createHmac('sha256', secret()).update('bnunsub|' + low(email)).digest('hex').slice(0, 32); }
function readUnsub(tok){
  const t = s(tok), k = t.indexOf('.'); if (k < 1) return '';
  let e = ''; try { e = low(Buffer.from(t.slice(0, k).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch (x) { return ''; }
  if (!okEmail(e)) return '';
  const want = crypto.createHmac('sha256', secret()).update('bnunsub|' + e).digest('hex').slice(0, 32), got = t.slice(k + 1);
  return got.length === want.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want)) ? e : '';
}
function bidsUrl(){ const v = s(process.env.BIDS_URL).replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : 'https://bids.grayco-cs.com'; }
function mailFor(n, p){
  const H = D.hub(), es = p.lang === 'es';
  const jobT = s(n.jobTitle), subject = (s(n.subject) + (n.scope === 'job' && jobT && low(n.subject).indexOf(low(jobT)) < 0 ? ' — ' + jobT : '')).slice(0, 240);
  const link = n.scope === 'job' ? bidsUrl() + '/?open=' + encodeURIComponent(n.jobId) : bidsUrl() + '/';
  const lines = [];
  lines.push(n.scope === 'job' ? (es ? 'Aviso de GrayCo para los licitadores de <b>' : 'A notice from GrayCo to bidders on <b>') + esc(jobT) + '</b>' + (n.jobPo ? ' (PO ' + esc(n.jobPo) + ')' : '') + '.' : (es ? 'Un aviso de GrayCo para todos nuestros subcontratistas y proveedores.' : 'A notice from GrayCo to all our subcontractors and suppliers.'));
  lines.push(esc(n.body).replace(/\n/g, '<br>'));
  if (n.addendum && n.addendum.num) lines.push((es ? '📎 <b>Adenda #' : '📎 <b>Addendum #') + esc(n.addendum.num) + '</b>' + (n.addendum.title ? ' — ' + esc(n.addendum.title) : '') + (es ? ' está publicada en el sitio. Abra el trabajo y marque <b>Acuso recibo</b>.' : ' is posted on the bid site. Open the job and tap <b>Acknowledge addendum #' + esc(n.addendum.num) + '</b>.'));
  if (arr(n.files).length) lines.push((es ? 'Archivos (en el sitio de licitaciones): ' : 'Files (on the bid site): ') + arr(n.files).map(function(f){ return esc(f.name); }).join(', '));
  lines.push('<span style="font-size:12px;color:#64748B">' + (es ? 'Recibe esto porque está en el sitio de licitaciones de GrayCo. ' : 'You get this because you are on the GrayCo bid site. ')
    + '<a href="' + esc(bidsUrl() + '/.netlify/functions/bid-notice?unsub=' + unsubToken(p.email)) + '" style="color:#475569">' + (es ? 'Dejar de recibir avisos a licitadores' : 'Unsubscribe from bid notices') + '</a></span>');
  return { subject: subject, html: H.mailHtml(s(n.subject).slice(0, 200), lines, { href: link, label: n.scope === 'job' ? (es ? 'Abrir el trabajo' : 'Open the job') : (es ? 'Abrir el sitio' : 'Open the bid site') }) };
}

/* ── create + send ── */
function noticeRow(n){ return row('bnotices', n.id, n, { job_id: n.scope === 'portal' ? PORTAL : n.jobId }); }
async function saveNotice(n){ await D.hub().upsertRows([noticeRow(n)], s(n.by) || 'bid notice'); }
async function getNotice(id){ const r = await D.hub().getRow('bnotices', s(id)); return r && r.data ? r.data : null; }
function cleanFiles(list){ return arr(list).filter(function(f){ return f && /^staff\/[A-Za-z0-9._\/-]{3,300}$/.test(s(f.fileRef || f.path)) && s(f.fileRef || f.path).indexOf('..') < 0; }).slice(0, 10)
  .map(function(f){ return { name: s(f.name).slice(0, 200) || 'file', size: Number(f.size) || 0, type: s(f.type).slice(0, 80), fileRef: s(f.fileRef || f.path) }; }); }

async function draftCheck(who, b){
  const scope = b.scope === 'portal' ? 'portal' : 'job';
  if (scope === 'portal' && !canPortal(who)) throw fail(403, 'Only an Admin sends a notice to every bidder.');
  const subject = s(b.subject).slice(0, 200), body = s(b.body).slice(0, 8000);
  if (!subject) throw fail(400, 'Write a subject.');
  if (!body) throw fail(400, 'Write the message.');
  const aud = await audience(scope, b.jobId, b.filter);
  if (scope === 'job' && !canJob(who, aud.job)) throw fail(403, "Only an Admin, or this job's PM / estimator, sends a notice to its bidders.");
  return { scope: scope, subject: subject, body: body, aud: aud };
}
async function preview(who, b){
  const d = await draftCheck(who, b), j = d.aud.job || {};
  const p = d.aud.people[0] || person(null, 'bidder@example.com');
  const add = b.addendum && (s(b.addendum.title) || s(b.addendum.text) || b.addendum.on) ? { num: (Math.max(0, ...arr(j.addenda).map(function(a){ return Number(a && a.num) || 0; })) + 1), title: s(b.addendum.title) } : null;
  const n = { scope: d.scope, jobId: s(j.id), jobTitle: s(j.title), jobPo: s(j.poNumber), subject: d.subject, body: d.body, addendum: add, files: cleanFiles(b.files) };
  const m = mailFor(n, Object.assign({}, p, { email: 'bidder@example.com' }));   /* the sample never shows a real address */
  return { ok: true, total: d.aud.total, subject: m.subject, html: m.html, excluded: d.aud.excluded, names: d.aud.people.slice(0, 200).map(function(x){ return s(x.company || x.name) || 'Invited (no account yet)'; }) };
}
async function send(who, b){
  const d = await draftCheck(who, b), j = d.aud.job || {};
  if (Number(b.expect) !== d.aud.total) throw fail(409, 'The list changed (' + d.aud.total + ' now, ' + (Number(b.expect) || 0) + ' when you looked) — preview again.');
  if (!d.aud.total) throw fail(400, 'Nobody to send it to with these choices.');
  const id = 'bn_' + D.now().toString(36) + crypto.randomBytes(3).toString('hex');
  let addendum = null;
  if (d.scope === 'job' && b.addendum && (s(b.addendum.title) || s(b.addendum.text) || cleanFiles(b.files).length)) {
    /* bid-hub's own addendum (numbered, on the job's Addenda); its own e-mail is not queued — this notice IS the e-mail */
    const r = await D.addendum(Object.assign({}, who, { canInvite: true }), { jobId: j.id, title: s(b.addendum.title) || d.subject, text: s(b.addendum.text) || d.body, files: cleanFiles(b.files), newDue: s(b.addendum.newDue), newDueTime: s(b.addendum.newDueTime), notify: false });
    if (!r || r.code || !r.num) throw fail((r && r.code) || 500, (r && r.error) || 'The addendum could not be posted.');
    addendum = { num: r.num, title: s(b.addendum.title) || d.subject };
  }
  const t = D.now(), until = await D.quietUntil(t);
  const n = { id: id, scope: d.scope, jobId: s(j.id), jobTitle: s(j.title), jobPo: s(j.poNumber), subject: d.subject, body: d.body, files: addendum ? [] : cleanFiles(b.files), addendum: addendum,
    showAll: d.scope === 'job' ? b.showAll === true : false, banner: d.scope === 'portal' ? b.banner !== false : false, filter: d.aud.filter,
    by: low(who.email), byName: s(who.name) || 'GrayCo', createdAt: new Date(t).toISOString(), total: d.aud.total, sent: 0, failed: 0, skipped: 0,
    status: until ? 'scheduled' : 'sending', sendsAt: until ? new Date(until).toISOString() : '',
    queue: d.aud.people.map(function(p){ return { key: p.key, userId: p.userId, email: p.email, name: p.name, company: p.company, lang: p.lang }; }) };
  await saveNotice(n);
  if (d.scope === 'job') {
    try { const H = D.hub(), jr = await H.getRow('jobs', j.id); if (jr && jr.data) { const job = Object.assign({}, jr.data);
      job.log = arr(job.log).concat([{ at: n.createdAt, by: n.byName, what: ('📣 Notice to bidders: ' + d.subject + ' — ' + n.total + ' ' + (n.total === 1 ? 'person' : 'people') + (addendum ? ' (addendum #' + addendum.num + ')' : '') + (until ? ' · goes 7 AM (quiet hours)' : '')).slice(0, 300) }]).slice(-300);
      await H.upsertRows([H.rowFor('jobs', job)], low(who.email)); } } catch (e) {}
  }
  if (until) return { ok: true, id: id, status: 'scheduled', sendsAt: n.sendsAt, total: n.total, left: n.total, sent: 0, addendum: addendum };
  const r = await runBatch(id);
  return Object.assign({ ok: true, id: id, addendum: addendum }, r);
}

/* the hourly cap shared by every notice (gc row bnrate/h) */
async function rateLeft(){ const r = await D.hub().getRow('bnrate', 'h').catch(function(){ return null; }); const d = (r && r.data) || {}; const hr = new Date(D.now()).toISOString().slice(0, 13); return d.hour === hr ? Math.max(0, HOUR_CAP - (Number(d.n) || 0)) : HOUR_CAP; }
async function rateAdd(k){ if (!k) return; const H = D.hub(), r = await H.getRow('bnrate', 'h').catch(function(){ return null; }); const d = (r && r.data) || {}, hr = new Date(D.now()).toISOString().slice(0, 13);
  await H.upsertRows([row('bnrate', 'h', { id: 'h', hour: hr, n: (d.hour === hr ? Number(d.n) || 0 : 0) + k })], 'bid notice'); }

async function runBatch(id, opts){
  opts = opts || {};
  let n = await getNotice(id); if (!n) throw fail(404, 'No such notice.');
  const left = function(){ return { status: n.status, sent: n.sent, failed: n.failed, skipped: n.skipped, total: n.total, left: arr(n.queue).length, sendsAt: n.sendsAt || undefined }; };
  if (n.status !== 'sending' && n.status !== 'scheduled') return left();
  const t0 = D.now();
  const until = n.sendNow ? 0 : await D.quietUntil(t0);   /* an Admin's "Send now" skips the 7 AM hold (e-mail only — nothing here texts) */
  if (until) { if (n.status !== 'scheduled' || !n.sendsAt) { n.status = 'scheduled'; n.sendsAt = new Date(until).toISOString(); await saveNotice(n); } return left(); }
  if (n.status === 'scheduled' && !n.sendNow && n.sendsAt && Date.parse(n.sendsAt) > t0) return left();
  if (n.lockAt && t0 - Date.parse(n.lockAt) < LOCK_MS && n.lockBy !== opts.tag) return Object.assign(left(), { busy: true });
  const tag = opts.tag || ('r' + t0.toString(36) + crypto.randomBytes(2).toString('hex'));
  n.status = 'sending'; n.lockAt = new Date(t0).toISOString(); n.lockBy = tag; await saveNotice(n);
  let room = Math.min(BATCH, await rateLeft()); const done = [];
  const own = await optouts(), emails = arr(n.queue).map(function(x){ return x.email; });
  const [off1, off2] = await Promise.all([D.contactOff(emails), D.newsOff(emails)]);
  let k = 0;
  for (const x of arr(n.queue)) {
    if (room <= 0 || D.now() - t0 > (opts.timeMs || TIME_MS)) break;
    done.push(x.key);
    const lid = id + '__' + hid(x.email);
    const base = { id: lid, noticeId: id, jobId: n.jobId, userId: x.userId, email: x.email, name: x.name, company: x.company, at: nowIso() };
    const ext = { job_id: n.scope === 'portal' ? PORTAL : n.jobId, user_id: x.userId || ('e:' + x.email), email: x.email };
    if (own.has(x.email) || off1.has(x.email) || off2.has(x.email)) { n.skipped++; continue; }   /* opted out since the list was made */
    let mine = false; try { mine = await D.claim(row('bnsent', lid, Object.assign({}, base, { status: 'sending' }), ext)); } catch (e) { mine = false; }
    if (!mine) { n.skipped++; continue; }   /* already sent for this notice — never twice */
    const m = mailFor(n, x); let ok = false;
    try { ok = !!(await D.send(x.email, m.subject, m.html)); } catch (e) { ok = false; }
    await D.hub().upsertRows([row('bnsent', lid, Object.assign({}, base, { status: ok ? 'sent' : 'failed', at: nowIso() }), ext)], 'bid notice');
    if (ok) { n.sent++; room--; k++; } else n.failed++;
    if (GAP_MS) await D.sleep(GAP_MS);
  }
  await rateAdd(k);
  const gone = {}; done.forEach(function(key){ gone[key] = 1; });
  const cur = await getNotice(id) || n;   /* keep anything changed meanwhile (nothing else writes the queue) */
  n = Object.assign({}, cur, { sent: n.sent, failed: n.failed, skipped: n.skipped, queue: arr(cur.queue).filter(function(x){ return !gone[x.key]; }), lockAt: '', lockBy: '' });
  if (!n.queue.length) { n.status = 'sent'; n.doneAt = nowIso(); }
  await saveNotice(n);
  if (!n.queue.length && n.addendum && n.addendum.num) await D.markAddendum(n.jobId, n.addendum.num, { status: 'sent', sentAt: n.doneAt, n: n.sent, via: '📣 notice to bidders' });
  return Object.assign(left(), room <= 0 && n.queue.length ? { capped: true } : {});
}
/* an Admin's "Send now" on a notice held for 7 AM (quiet hours): it goes now — e-mail only */
async function sendNow(who, id){
  if (!who || !who.admin) throw fail(403, 'Only an Admin sends a quiet-hours notice right away.');
  const n = await getNotice(id); if (!n) throw fail(404, 'No such notice.');
  if (n.status !== 'scheduled') return runBatch(id);
  n.sendNow = { by: low(who.email), at: nowIso() }; n.status = 'sending'; n.sendsAt = ''; await saveNotice(n);
  return runBatch(id);
}
/* the hourly run: every notice still sending / due */
async function sweep(){
  const out = []; const t0 = D.now();
  for (const r of await rowsOf('bnotices')) {
    const n = r.data || {}; if (n.status !== 'sending' && n.status !== 'scheduled') continue;
    if (D.now() - t0 > 20000) break;
    try { out.push(Object.assign({ id: n.id }, await runBatch(n.id, { timeMs: 6000 }))); } catch (e) { out.push({ id: n.id, error: s(e.message).slice(0, 120) }); }
  }
  return { ok: true, ran: out.length, list: out };
}

/* ── staff: the log (who got it, when) ── */
async function log(who, b){
  const scope = b.scope === 'portal' ? 'portal' : 'job';
  if (scope === 'portal' && !canPortal(who)) throw fail(403, 'Admin only.');
  let job = null; if (scope === 'job') { const jr = await D.hub().getRow('jobs', s(b.jobId)); job = jr && jr.data; if (!job) throw fail(404, 'No such bid job.'); if (!canJob(who, job)) throw fail(403, "Only an Admin, or this job's PM / estimator."); }
  const key = scope === 'portal' ? PORTAL : s(job.id);
  const [ns, sent] = await Promise.all([rowsOf('bnotices', key), rowsOf('bnsent', key)]);
  const by = {}; sent.forEach(function(r){ const d = r.data || {}; (by[s(d.noticeId)] = by[s(d.noticeId)] || []).push(d); });
  return { ok: true, notices: ns.map(function(r){ return r.data || {}; }).sort(function(a, b2){ return s(b2.createdAt).localeCompare(s(a.createdAt)); }).slice(0, 50).map(function(n){
    return { id: n.id, subject: n.subject, body: n.body, at: n.createdAt, byName: n.byName, status: n.status, sendsAt: n.sendsAt || '', total: n.total, sent: n.sent, failed: n.failed, skipped: n.skipped, left: arr(n.queue).length,
      addendum: n.addendum || null, showAll: !!n.showAll, banner: !!n.banner, files: arr(n.files).map(function(f){ return { name: f.name }; }),
      to: arr(by[n.id]).sort(function(a, b2){ return s(a.at).localeCompare(s(b2.at)); }).map(function(d){ const o = { name: s(d.company || d.name) || 'Invited (no account yet)', at: s(d.at), status: s(d.status) }; if (who.admin) o.email = s(d.email); return o; }) }; }) };
}

/* ── a sub: the notices for them (never anyone else's address, never who else got it) ── */
async function mine(subWho, b){
  const H = D.hub(), p = subWho.profile || {}, me = s(p.id), email = low(p.email || subWho.email);
  if (!me || (!subWho.approved && !subWho.mayBid)) return { ok: true, notices: [], news: [] };
  const sc = await H.subScope(subWho);
  const H2 = function(f){ return H.listRows(f).catch(function(){ return []; }); };
  const [byMe, byMail, all] = await Promise.all([H2([H.eq('collection', 'bnsent'), H.eq('user_id', me)]), okEmail(email) ? H2([H.eq('collection', 'bnsent'), H.eq('email', email)]) : [], rowsOf('bnotices')]);
  const got = {}; byMe.concat(byMail).forEach(function(r){ const d = r.data || {}; if (d.status === 'sent' || d.status === 'sending') got[s(d.noticeId)] = s(d.at); });
  const want = s(b && b.jobId);
  const list = [];
  for (const r of all) {
    const n = r.data || {}; if (!n.id || n.status === 'scheduled' || n.archivedAt) continue;
    const jobOk = n.scope === 'job' && sc.jobs && sc.jobs[s(n.jobId)];
    const show = got[n.id] != null || (n.scope === 'job' ? !!(n.showAll && jobOk) : !!n.banner);   /* sent to them, or shown to everyone on the job / the whole bid site */
    if (!show) continue;
    if (want && n.scope === 'job' && s(n.jobId) !== want) continue;
    list.push({ id: n.id, scope: n.scope, jobId: n.scope === 'job' ? s(n.jobId) : '', jobTitle: n.scope === 'job' ? s(n.jobTitle) : '', subject: s(n.subject), body: s(n.body), at: s(n.createdAt), from: s(n.byName) || 'GrayCo',
      addendum: n.addendum && n.addendum.num ? { num: n.addendum.num, title: s(n.addendum.title) } : null, banner: !!n.banner, files: arr(n.files).map(function(f){ return { name: s(f.name), fileRef: s(f.fileRef) }; }) });
  }
  list.sort(function(a, b2){ return s(b2.at).localeCompare(s(a.at)); });
  const out = list.slice(0, 60);
  try { await H.signAll(out); } catch (e) {}
  out.forEach(function(n){ n.files.forEach(function(f){ delete f.fileRef; }); });
  const since = new Date(D.now() - 30 * 864e5).toISOString();
  return { ok: true, notices: out.filter(function(n){ return n.scope === 'job'; }), news: out.filter(function(n){ return n.scope === 'portal' && n.at >= since; }) };
}

/* ── the unsubscribe link ── */
async function unsubscribe(tok){
  const e = readUnsub(tok); if (!e) throw fail(400, 'This link is not valid any more.');
  await D.hub().upsertRows([row('bnoptout', hid(e), { id: hid(e), email: e, at: nowIso(), via: 'link' }, { email: e })], 'unsubscribe link');
  return { ok: true };
}

module.exports = { CATS, CAT_LABEL, BATCH, HOUR_CAP, PORTAL, D, canJob, canPortal, onJob, cleanFilter, matches, audience, view, csv, mailFor, preview, send, sendNow, runBatch, sweep, log, mine,
  unsubToken, readUnsub, unsubscribe, jobPeople, portalPeople };
