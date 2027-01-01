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

// GrayCo Calendar Feed — serves an .ics feed of schedule items for Google Calendar / phone
// Subscribe URL: https://graycocrm1.netlify.app/.netlify/functions/calendar-feed?who=NAME
// Pulls live schedule from Supabase, filters by person, returns iCalendar format.

async function getKv(){
  /* patch PREBIDCAL: the schedule + the lead list + the staff list in one read (the pre-bids of open leads are worked out from the leads) */
  try {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_KEY;
    if(!url || !key) return { down: true };   /* patch FEEDOWN: could not be read: "try again", never an empty calendar */
    const q = url.replace(/\/$/,'') + '/rest/v1/gc_kv?key=in.(schedule,leads,users,gc_roles)&select=key,value';
    const resp = await fetch(q, { headers: { apikey: key, Authorization: 'Bearer '+key } });
    if(!resp.ok) return { down: true };
    const rows = await resp.json(), o = {};
    (Array.isArray(rows) ? rows : []).forEach(function(r){ if (r && r.key) o[r.key] = r.value; });
    const list = function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v : []; };
    return { schedule: require('./_lib/schedvis.js').visible(list(o.schedule)),   /* patch SCHEDPICK: no template suggestions / hidden duplicate bookends in the phone calendar */
      leads: list(o.leads), users: list(o.users), gc_roles: o.gc_roles };   /* + the roles an admin created */
  } catch(e){ return { down: true }; }
}

function pad(n){ return String(n).padStart(2,'0'); }

function toIcsDate(dateStr, timeStr){
  // dateStr = YYYY-MM-DD, timeStr = HH:MM (local). Output floating local time.
  if(!dateStr) return null;
  const d = dateStr.replace(/-/g,'');
  const t = (timeStr||'08:00').replace(/:/g,'') ;
  return d + 'T' + (t.length===4 ? t+'00' : '080000');
}

function esc(s){ return String(s||'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\n/g,'\\n'); }

/* patch FEEDOWN (code check 12/26): a feed belongs to one person: whole names ("Lee" is not "Ashleen"), nothing once that person is switched off in the
   people list, no amounts for the roles that see no money, and staff who are not admin or office only get the link of their own name. */
function low(v){ return String(v == null ? '' : v).trim().toLowerCase().replace(/\s+/g, ' '); }
function isName(field, who){ const f = low(field); return !!f && (f === who || f.replace(/\s*\([^)]*\)/g, '').split(/\s*(?:[,;\/&+|]|\band\b)\s*/).indexOf(who) > -1); }
function personOf(users, who){ const L = users.filter(function(u){ return u && low(u.name) === who; }); return L.find(function(u){ return !gone(u); }) || L[0] || null; }
function gone(u){ return u.active === false || low(u.active) === 'false' || !!(u.offboarded || u.deactivated || u.deleted || u.archived) || /^(inactive|deactivated|disabled|offboarded|terminated)$/.test(low(u.status)); }
async function mayAsk(me, name){
  const SR = require('./_lib/staff-role.js'); if (SR.isOfficeOrAdmin(me)) return true;
  try { if (await require('./_lib/office-access.js').isOffice(me.email)) return true; } catch (e) {}
  const kv = await getKv(); if (kv.down) return null;
  const own = kv.users.filter(function(u){ return u && low(u.email) === low(me.email); }).map(function(u){ return low(u.name); }).concat([low(me.name)]).filter(Boolean);
  return own.indexOf(low(name)) > -1;
}

const crypto = require('crypto');
/* A feed link is  ...calendar-feed?who=<name>&t=<signature>.  The signature is an
   HMAC of the name with CALENDAR_FEED_SECRET (or, if that is not set, a secret
   derived from the service key, which never leaves the server). Old links
   without t= stop working; a signed-in person gets their new link from the CRM
   (the 📅 Schedule to Phone button). Changing the secret cancels every link. */
function feedSecret(){
  const own = process.env.CALENDAR_FEED_SECRET;
  if (own) return own;
  const svc = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return svc ? crypto.createHmac('sha256', svc).update('gc-calendar-feed-v1').digest('hex') : '';
}
function feedSig(who){
  const sec = feedSecret();
  if (!sec) return '';
  return crypto.createHmac('sha256', sec).update('who:' + String(who || '').toLowerCase().trim()).digest('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 32);
}
function sameStr(a, b){
  a = Buffer.from(String(a || '')); b = Buffer.from(String(b || ''));
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}
exports._feedSig = feedSig;

exports.handler = async function(event){
  const qp = event.queryStringParameters || {};
  // The CRM asks for a signed link (signed-in staff only).
  if (qp.link === '1') {
    const cors = Object.assign(gcCors(event, 'GET, OPTIONS'), { 'Content-Type': 'application/json' });
    if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: cors, body: '' };
    const me = await gcStaffAuth(event);
    if (!me.ok) return { statusCode: me.statusCode, headers: cors, body: JSON.stringify({ error: me.error }) };
    const name = String(qp.who || '').trim();
    const may = await mayAsk(me, name);
    if (may !== true) return { statusCode: may === null ? 503 : 403, headers: cors, body: JSON.stringify({ error: may === null ? 'Could not read the people list. Try again.' : 'You can get the link of your own schedule. Ask the office for another one.' }) };
    const sig = feedSig(name);
    if (!sig) return { statusCode: 500, headers: cors, body: JSON.stringify({ error: 'SUPABASE_SERVICE_KEY / CALENDAR_FEED_SECRET not set on Netlify.' }) };
    const base = 'https://' + (gcHeader(event, 'host') || 'graycocrm1.netlify.app') + '/.netlify/functions/calendar-feed';
    return { statusCode: 200, headers: cors, body: JSON.stringify({ url: base + '?' + (name ? 'who=' + encodeURIComponent(name) + '&' : '') + 't=' + sig }) };
  }
  const who = (qp.who || '').toLowerCase().trim();
  if (!sameStr(qp.t, feedSig(who))) {
    return { statusCode: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      body: 'This calendar link is not valid any more. Open the GrayCo CRM, sign in, and copy your new link from the \uD83D\uDCC5 Schedule to Phone button.' };
  }
  const kv = await getKv(), sched = kv.schedule;
  const person = who && !kv.down ? personOf(kv.users, low(who)) : null;
  if (kv.down || (who && !kv.users.length)) return { statusCode: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '600' }, body: 'The schedule could not be read just now. The calendar tries again by itself.' };
  const off = !!person && gone(person), NM = require('./_lib/nomoney.js');
  const role = person ? require('./_lib/roles.js').gateText(person.role, { gc_roles: kv.gc_roles }) : '';   /* a created role counts as the one it is based on */
  const noMoney = !!person && (NM.noMoney({ email: person.email, role: role }, { users: [Object.assign({}, person, { role: role })] }) || !NM.moneyRole(role));

  let items = Array.isArray(sched) ? sched : [];
  items = items.filter(function(it){ return it && it.deleted !== true && it.archived !== true; });   /* P10SCHED: an archived row (e.g. an owner pre-bid below Priority 10) is not on the phone calendar */
  if (off) items = [];
  else if (who) items = items.filter(function(it){ return (person ? [it.assignee, it.by, it.schedFor, it.vendor] : [it.vendor]).some(function(n){ return isName(n, low(who)); }); });

  /* patch PREBIDCAL: the pre-bid / site walk of every open bid lead (derived, never saved; not twice next to a real entry) */
  if (!off) try { items = items.concat(require('./_lib/prebidcal.js').events({ leads: kv.leads, users: kv.users, have: items, who: who })); } catch(e){}

  /* patch MKTMEET: the marketing meeting (1st and 15th) of an Admin, the Marketing Manager and who an Admin ticked; worked out, never saved */
  if (!off && person) try { items = items.concat(await require('./_lib/mktmeet.js').feed(person, role)); }
    catch(e){ return { statusCode: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '600' }, body: 'The schedule could not be read just now. The calendar tries again by itself.' }; }

  let ics = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//GrayCo//CRM Schedule//EN\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\nX-WR-CALNAME:GrayCo Schedule'+(who?(' - '+who):'')+'\r\n';

  items.forEach(function(it, idx){
    if(!it || !it.date) return;
    const start = toIcsDate(it.date, it.time);
    const end = toIcsDate(it.endDateSch || it.date, it.endTime || '17:00');
    if(!start) return;
    const uid = (it.id || ('gc'+idx)) + '@grayco-cs.com';
    const title = noMoney ? NM.scrub(it.title || it.type || 'Work') : (it.title || it.type || 'Work');
    const loc = it.address || '';
    const desc = [noMoney ? NM.scrub(it.notes) : it.notes, it.vendor?('Sub: '+it.vendor):'', it.assignee?('Assigned: '+it.assignee):''].filter(Boolean).join(' \\n ');
    ics += 'BEGIN:VEVENT\r\n';
    ics += 'UID:'+uid+'\r\n';
    ics += 'DTSTART:'+start+'\r\n';
    ics += 'DTEND:'+end+'\r\n';
    ics += 'SUMMARY:'+esc(title)+'\r\n';
    if(loc) ics += 'LOCATION:'+esc(loc)+'\r\n';
    if(desc) ics += 'DESCRIPTION:'+esc(desc)+'\r\n';
    ics += 'END:VEVENT\r\n';
  });

  ics += 'END:VCALENDAR\r\n';

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="grayco-schedule.ics"',
      'Cache-Control': 'no-cache'
    },
    body: ics
  };
};
