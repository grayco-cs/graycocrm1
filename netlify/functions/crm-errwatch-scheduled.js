// netlify/functions/crm-errwatch-scheduled.js — patch CRMWATCH: the twice-a-day app watch e-mail (netlify.toml).
// Owner 12/18: the testing PM's problems "shown to us and fixed automatically". At 8:40 AM and 8:20 PM Central, when the 🩺 App problems
// digest (gc_kv 'gc_crm_errdigest', written by crm-errlog.js) has groups that are NEW or GREW since the last run, ONE e-mail goes to the
// admin addresses with the scrubbed digest (the groups + what PMs used most). The team's chat watcher searches for the subject, which is
// exactly "[GrayCo app watch] N problems", and starts the fix. Nothing new → no e-mail. CRM_ERRWATCH_OFF=1 stops it.
// The cron is in UTC and covers both CST and CDT (01:20/02:20 and 13:40/14:40 UTC); only the run at 8:40 AM or 8:20 PM Central acts.
// The e-mail is the CRM's own staff mail (Resend, noreply@ — as the 🩺 CRM health e-mail, _lib/health13.js); it holds only the
// scrubbed digest: no names, e-mails, phones, amounts or customer data. No new secrets: RESEND_API_KEY, SUPABASE_* as today.
// Nothing here answers the web (a scheduled function cannot be called by its URL in production).
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — staff-only mail goes through, as every staff alert */
const CW = require('./_lib/crmwatch.js');
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function sbUrl(){ return s(process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function svcHeaders(extra){ const k = svcKey(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }
const WATCH_TIMES = [8 * 60 + 40, 20 * 60 + 20], SLACK_MIN = 5;

/* ── the I/O (tests swap D) ── */
const D = {
  fetch: (u, o) => globalThis.fetch(u, o),
  now: () => Date.now(),
  /* the admin addresses, by ROLE: active gc_staff admins (staff-role.js) + the owners (owners.js: OWNER_EMAILS / Owner 1 / Owner 2) +
     ADMIN_EMAILS when it is set on Netlify — never a name typed in here */
  admins: async () => {
    const out = [];
    try {
      const r = await D.fetch(sbUrl() + '/rest/v1/gc_staff?select=email,role,active', { headers: svcHeaders() });
      const AR = require('./_lib/staff-role.js');
      if (r && r.ok) (await r.json() || []).forEach(x => { if (x && x.active !== false && AR.isAdminRole(x.role) && okEmail(x.email)) out.push(low(x.email)); });
    } catch (e) {}
    try { (await require('./_lib/owners.js').emails()).forEach(e => { if (okEmail(e)) out.push(low(e)); }); } catch (e) {}
    s(process.env.ADMIN_EMAILS).split(',').map(low).filter(okEmail).forEach(e => out.push(e));
    return Array.from(new Set(out));
  }
};
async function kvGet(key){
  const r = await D.fetch(sbUrl() + '/rest/v1/gc_kv?select=value&key=eq.' + encodeURIComponent(key), { headers: svcHeaders() });
  if (!r || !r.ok) throw new Error('gc_kv read answered ' + (r && r.status));
  const rows = await r.json(); return rows && rows[0] ? rows[0].value : null;
}
async function kvPut(key, value){
  const r = await D.fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: svcHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({ key, value, updated_at: new Date(D.now()).toISOString() }) });
  if (!r || !r.ok) throw new Error('gc_kv write answered ' + (r && r.status));
}
/* minutes after midnight, Central time (CST or CDT) */
function centralMinutes(ms){
  try { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)); const g = t => +((p.find(x => x.type === t) || {}).value || 0); return g('hour') * 60 + g('minute'); }
  catch (e) { const d = new Date(ms - 6 * 3600e3); return d.getUTCHours() * 60 + d.getUTCMinutes(); }
}
function watchTime(ms){ const m = centralMinutes(ms); return WATCH_TIMES.some(t => Math.abs(m - t) <= SLACK_MIN); }

async function run(opts){
  opts = opts || {};
  if (s(process.env.CRM_ERRWATCH_OFF) === '1') return { off: true };
  const now = D.now();
  if (!opts.force && !watchTime(now)) return { skipped: 'not a watch time (8:40 AM / 8:20 PM Central)' };
  const dig = obj(await kvGet(CW.DIG)), st = obj(await kvGet(CW.STATE));
  const list = CW.delta(dig, st.seen);
  const out = { groups: (dig.groups || []).length, changed: list.length };
  if (!list.length) { st.lastRun = new Date(now).toISOString(); st.last = out; await kvPut(CW.STATE, st); return Object.assign(out, { mailed: false, why: 'nothing new' }); }
  const key = s(process.env.RESEND_API_KEY); if (!key) return Object.assign(out, { mailed: false, error: 'RESEND_API_KEY is not set' });
  const to = (await D.admins()).filter(okEmail);
  if (!to.length) return Object.assign(out, { mailed: false, error: 'no admin e-mail' });
  const m = CW.mail(list, dig);
  const r = await D.fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'GrayCo CRM <noreply@grayco-cs.com>', to, subject: m.subject, html: m.html, text: m.text, headers: { 'X-GrayCo-CRM': 'crm-errwatch' } }) });
  if (!r || !r.ok) return Object.assign(out, { mailed: false, error: 'The e-mail service answered ' + (r ? r.status : 'nothing') });
  st.seen = CW.seenOf(dig); st.lastRun = new Date(now).toISOString(); st.lastMail = st.lastRun; st.last = Object.assign({ subject: m.subject }, out);
  await kvPut(CW.STATE, st);
  return Object.assign(out, { mailed: true, subject: m.subject, to: to.length });
}

exports.handler = async function(){
  let out;
  try { out = await run(); } catch (e) { out = { error: String(e && e.message || e).slice(0, 160) }; }
  try { console.log('[crm-errwatch]', JSON.stringify(out)); } catch (e) {}
  return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ ok: !out.error }, out)) };
};
exports._test = { D, run, watchTime, centralMinutes };
