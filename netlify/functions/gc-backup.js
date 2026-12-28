// netlify/functions/gc-backup.js
// GrayCo — nightly protected backup. Scheduled in netlify.toml ([functions."gc-backup"]).
// Copies every row of the CRM's cloud tables into the private table gc_backups
// (one row per table per night: a jsonb snapshot + time). Keeps the newest 30
// per table. Never deletes a kept snapshot (keep = true: the fresh-start copy). gc_backups has Row Level Security on and NO policies, so the public
// key and every signed-in browser get nothing — only this function (service key)
// can read or write it. A bad sync or a stolen password cannot erase history.
//
// Env vars: SUPABASE_URL, SUPABASE_SERVICE_KEY (already set).
// Restore: Supabase → SQL editor → see docs/SECURITY-SETUP.md ("Getting a backup back").
//
// Netlify does not let anyone call a scheduled function by its URL in production.
// As a second lock, any call that is not the scheduler must come from a signed-in admin.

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


const KEEP = 30;
// patch K: gc_admin_kv (the owners-only cash / bank records, docs/admin-data.sql) is backed up too —
// into gc_backups, which has no web access at all.
const TABLES = ['gc_kv', 'gc_admin_kv', 'app_data', 'projects', 'project_estimates', 'project_scope',
                'project_materials', 'estimate_line_items', 'products',
                // RoofScout (docs/roofscout-setup.sql); skipped until those tables exist
                'rs_leads', 'rs_activity', 'rs_settings', 'rs_profiles', 'rs_usage',
                // Sub portal + portal sign-in (docs/subportal-setup.sql); skipped until those tables exist.
                // Codes and signed-in devices are not kept: they run out by themselves.
                'sp_rows', 'gc_sub_link', 'gc_sub_scope', 'gc_portal_msg', 'gc_sub_event'];

function sbUrl(){ return (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function H(extra){ const k = svcKey(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }

const ORDER = { gc_kv: 'key', gc_admin_kv: 'key', app_data: 'key', rs_leads: 'id', rs_activity: 'id', sp_rows: 'key', gc_sub_link: 'token', gc_sub_scope: 'id', gc_portal_msg: 'id', gc_sub_event: 'id' };   // others are small; no guessed column names
async function readAll(table){
  const out = [];
  const ord = ORDER[table] ? '&order=' + ORDER[table] + '.asc' : '';
  for (let from = 0; from < 200000; from += 1000) {
    /* patch CCPHOTOS: the CompanyCam photo index (ccidx*) is rebuilt from CompanyCam by companycam-photos — never backed up */
    const r = await fetch(sbUrl() + '/rest/v1/' + table + '?select=*' + ord + (table === 'gc_kv' ? '&key=not.like.ccidx*' : ''), { headers: H({ Range: from + '-' + (from + 999), 'Range-Unit': 'items' }) });
    if (r.status === 404) return null;                       // table does not exist here
    if (!r.ok && r.status !== 206) throw new Error(table + ' read ' + r.status);
    const rows = await r.json();
    if (!Array.isArray(rows)) throw new Error(table + ' read: not a list');
    out.push.apply(out, rows);
    if (rows.length < 1000) break;
  }
  return out;
}

// Only this table's own nightly rows are ever let go: source is exactly the table
// name, and a row marked keep (the fresh-start snapshot, docs/fresh-start.sql —
// its source is 'fresh-start/<table>' anyway) is never selected. The database
// also refuses to delete a keep row (trigger gc_backups_keep_guard).
async function prune(table){
  const q = sbUrl() + '/rest/v1/gc_backups?select=id,taken_at&source=eq.' + encodeURIComponent(table) +
    '&order=taken_at.desc&offset=' + KEEP + '&limit=500';
  let r = await fetch(q + '&keep=not.is.true', { headers: H() });
  if (r.status === 400) r = await fetch(q, { headers: H() });   // before fresh-start.sql there is no keep column (and no kept rows)
  if (!r.ok) return 0;
  const cut = Date.now() - KEEP * 864e5 * 0.9;   /* patch DOORGUARD: more than KEEP copies AND older than about KEEP days: many copies made in one day never push the history out */
  const old = (await r.json() || []).filter(function(x){ return x && Date.parse(x.taken_at) < cut; });
  if (!old.length) return 0;
  await fetch(sbUrl() + '/rest/v1/gc_backups?id=in.(' + old.map(function(x){ return Number(x.id); }).join(',') + ')',
    { method: 'DELETE', headers: H({ Prefer: 'return=minimal' }) });
  return old.length;
}

function isScheduled(event){
  try { const b = JSON.parse((event && event.body) || '{}'); return !!(b && b.next_run); } catch (e) { return false; }
}

exports.handler = async function (event) {
  event = event || {};
  const headers = Object.assign(gcCors(event, 'POST, OPTIONS'), { 'Content-Type': 'application/json' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (!isScheduled(event)) {
    const who = await gcStaffAuth(event);
    if (!who.ok) return { statusCode: who.statusCode, headers, body: JSON.stringify({ error: who.error }) };
    let rq0 = {}; try { rq0 = JSON.parse(event.body || '{}') || {}; } catch (e) {}
    const SR0 = require('./_lib/staff-role.js');
    /* patch OWN1209: the one-time ↩ Restore priorities (read-only leadkeep) also runs for the office.
       patch FN403: "the office" by the ONE office rule (_lib/office-access.js officeOrAdmin: the gc_staff row's role / profile, else the
       people list's Office / Office Admin / Office Manager — the same rule as the CRM page's _gcIsOfficeFull). The staff check above
       reads only email/name/role/active, so an office person whose office-ness is on the profile or the people list got 403 here while
       the page ran the clean-up for them. Everything else in this function stays admins only. */
    if (!SR0.isAdmin(who) && !(rq0.action === 'leadkeep' && await require('./_lib/office-access.js').officeOrAdmin(who))) return { statusCode: 403, headers, body: JSON.stringify({ error: 'Admins only.' }) };
  }
  if (!svcKey()) return { statusCode: 500, headers, body: JSON.stringify({ error: 'SUPABASE_SERVICE_KEY not set.' }) };
  /* patch DOORGUARD: the nightly run once a night: another one within 3 hours of the last finds the work done */
  if (isScheduled(event)) { try { const lr = await fetch(sbUrl() + '/rest/v1/gc_backups?select=taken_at&source=eq.gc_kv&order=taken_at.desc&limit=1', { headers: H() }), l = lr.ok ? await lr.json() : []; if (l[0] && Date.now() - Date.parse(l[0].taken_at) < 3 * 36e5) return { statusCode: 200, headers, body: JSON.stringify({ ok: true, skipped: 'backed up already' }) }; } catch (e) {} }
  /* SYNC-A history: POST {"action":"history","nights":10} from a signed-in ADMIN (checked above) returns the job
     list of each kept nightly snapshot — only the fields people edit — for "Find edits that were undone". Read-only. */
  if (!isScheduled(event)) {
    let req = {}; try { req = JSON.parse(event.body || '{}'); } catch (e) {}
    /* patch ADM: POST {"action":"last"} — when each table was last backed up (time and row count only). Read-only. */
    if (req && req.action === 'last') {
      try {
        const lr = await fetch(sbUrl() + '/rest/v1/gc_backups?select=source,taken_at,row_count&order=taken_at.desc&limit=200', { headers: H() });
        if (!lr.ok) return { statusCode: 200, headers, body: JSON.stringify({ ok: false, error: lr.status === 404 ? 'gc_backups is missing — run docs/security-prepare.sql' : 'gc_backups read ' + lr.status }) };
        const rows = await lr.json(), seen = {}, last = [];
        (Array.isArray(rows) ? rows : []).forEach(function(r){ if (r && !seen[r.source]) { seen[r.source] = 1; last.push({ source: r.source, at: r.taken_at, rows: r.row_count }); } });
        return { statusCode: 200, headers, body: JSON.stringify({ ok: true, last: last }) };
      } catch (e) { return { statusCode: 500, headers, body: JSON.stringify({ error: e.message }) }; }
    }
    /* patch LEADKEEP (owner 11/12: priorities lost when the Lead Inbox import re-wrote the LEADIN leads ~17:00 UTC): POST
       {"action":"leadkeep","before":"2026-11-12T17:00:00Z"} from a signed-in ADMIN (checked above) → the 'leads' list of the newest
       nightly gc_kv snapshot taken BEFORE that time, only the fields a person sets and the ones that identify the lead (no phone,
       e-mail, address or other contact data). Read-only; the CRM fills only fields that are empty now. */
    if (req && req.action === 'leadkeep') {
      const before = Date.parse(String(req.before || '2026-11-12T17:00:00Z'));
      if (!isFinite(before)) return { statusCode: 400, headers, body: JSON.stringify({ error: 'before: an ISO time' }) };
      const LF = ['id', 'inboxId', 'inboxLinked', 'mergedFrom', 'bidNumber', 'name', 'title', 'city', 'gc', 'dueToCompany', 'priority', 'prioritySetAt', 'prioritySetBy', 'stage', 'stageChangedAt', 'stageHistory',
        'pm', 'pmEmail', 'estimator', 'estimatorEmail', 'assignedAt', 'assignedBy', 'notSameAs', 'tags', 'companyId', 'companyIdBy', 'alsoCos', 'alsoCosAt', 'activity', 'updatedAt'];
      try {
        const lr = await fetch(sbUrl() + '/rest/v1/gc_backups?select=id,taken_at&source=eq.gc_kv&taken_at=lt.' + encodeURIComponent(new Date(before).toISOString()) + '&order=taken_at.desc&limit=1', { headers: H() });
        if (!lr.ok) return { statusCode: 200, headers, body: JSON.stringify({ ok: false, error: lr.status === 404 ? 'gc_backups is missing — run docs/security-prepare.sql' : 'gc_backups read ' + lr.status }) };
        const list = await lr.json(), b = Array.isArray(list) && list[0];
        if (!b) return { statusCode: 200, headers, body: JSON.stringify({ ok: false, error: 'No nightly backup before ' + new Date(before).toISOString() }) };
        const r = await fetch(sbUrl() + '/rest/v1/gc_backups?select=snapshot&id=eq.' + Number(b.id), { headers: H() });
        const rows = r.ok ? await r.json() : null, snap = rows && rows[0] && rows[0].snapshot;
        const row = Array.isArray(snap) ? snap.find(function(x){ return x && x.key === 'leads'; }) : null;
        let v = row && row.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
        if (!Array.isArray(v)) return { statusCode: 200, headers, body: JSON.stringify({ ok: false, error: 'That backup has no leads list', at: b.taken_at }) };
        const leads = v.filter(function(l){ return l && l.id; }).map(function(l){ const o = {}; LF.forEach(function(f){ if (l[f] === undefined) return; if (f === 'activity') { const a = (Array.isArray(l.activity) ? l.activity : []).filter(function(x){ return x && x.type === 'priority'; }).slice(-5).map(function(x){ return { type: 'priority', text: String(x.text || '').slice(0, 60), at: x.at, by: x.by }; }); if (a.length) o.activity = a; return; } if (f === 'stageHistory') { const h = (Array.isArray(l.stageHistory) ? l.stageHistory : []).slice(-3).map(function(x){ return x && { from: x.from, to: x.to, at: x.at, by: x.by }; }).filter(Boolean); if (h.length) o.stageHistory = h; return; } o[f] = l[f]; }); return o; });
        return { statusCode: 200, headers, body: JSON.stringify({ ok: true, at: b.taken_at, leads: leads }) };
      } catch (e) { return { statusCode: 500, headers, body: JSON.stringify({ error: e.message }) }; }
    }
    if (req && req.action === 'history') {
      const nights = Math.max(1, Math.min(30, parseInt(req.nights, 10) || 10));
      const F = ['id', 'name', 'autoPO', 'status', 'pct', 'pm', 'contract', 'client', 'address', 'type', 'startDate', 'endDate', 'completionDate', 'updatedAt', '_fe'];
      const out = [];
      try {
        const lr = await fetch(sbUrl() + '/rest/v1/gc_backups?select=id,taken_at&source=eq.gc_kv&order=taken_at.desc&limit=' + nights, { headers: H() });
        const list = lr.ok ? await lr.json() : [];
        for (const b of (Array.isArray(list) ? list : [])) {
          const r = await fetch(sbUrl() + '/rest/v1/gc_backups?select=snapshot&id=eq.' + Number(b.id), { headers: H() });
          if (!r.ok) continue;
          const rows = await r.json();
          const snap = rows && rows[0] && rows[0].snapshot;
          const row = Array.isArray(snap) ? snap.find(function(x){ return x && x.key === 'projects'; }) : null;
          let v = row && row.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
          if (!Array.isArray(v)) continue;
          out.push({ at: b.taken_at, source: 'nightly cloud backup', projects: v.filter(Boolean).map(function(p){ const o = {}; F.forEach(function(f){ if (p[f] !== undefined) o[f] = p[f]; }); return o; }) });
        }
      } catch (e) {
        return { statusCode: 500, headers, body: JSON.stringify({ error: e.message }) };
      }
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true, snapshots: out }) };
    }
  }

  if (isScheduled(event)) { const h = await require('./_lib/automations.js').gate('backups'); if (h) return { statusCode: 200, headers, body: JSON.stringify(Object.assign({ ok: true }, h)) }; }   /* patch AUTOPANEL (default ON) */
  const report = [];
  for (const t of TABLES) {
    try {
      const rows = await readAll(t);
      if (rows === null) { report.push({ table: t, skipped: 'no such table' }); continue; }
      const ins = await fetch(sbUrl() + '/rest/v1/gc_backups', {
        method: 'POST', headers: H({ Prefer: 'return=minimal' }),
        body: JSON.stringify({ source: t, row_count: rows.length, snapshot: rows })
      });
      if (!ins.ok) { report.push({ table: t, error: 'save ' + ins.status }); continue; }
      // only after a good save is anything old let go
      const removed = await prune(t);
      report.push({ table: t, rows: rows.length, pruned: removed });
    } catch (e) {
      report.push({ table: t, error: e.message });
    }
  }
  /* patch BIGPLANS: the nightly plan-set rules, after the backup — a Lost job's plan sets go 30 days after it was marked Lost (unless
     reopened / kept for records), stuck moves are reset, and (when an admin turned it on) plan sets move to Google Drive N days after
     their PlanBuilder model was built. Everything it does is logged in gc_kv gc_bigplans_log (kept forever). _lib/bigplans.js */
  try { report.push({ table: 'bigplans', sweep: await require('./_lib/bigplans.js').sweep() }); } catch (e) { report.push({ table: 'bigplans', note: String(e && e.message || e).slice(0, 160) }); }
  console.log('[gc-backup]', JSON.stringify(report));
  { const bad = report.filter(function(x){ return x && x.error; }); if (bad.length) { try { await require('./_lib/smsalert.js').system('backup', 'nightly backup had errors (' + bad.length + ' table' + (bad.length === 1 ? '' : 's') + ': ' + bad.slice(0, 3).map(function(x){ return x.table; }).join(', ') + ').'); } catch (e) {} } }   /* patch SMSALERT: admin cells */
  return { statusCode: 200, headers, body: JSON.stringify({ ok: true, at: new Date().toISOString(), report }) };
};
