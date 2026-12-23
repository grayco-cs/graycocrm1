/* ═══ patch CRMWATCH — 🩺 App problems: what breaks for signed-in CRM staff, by ROLE (owner 12/18: "Make sure [the testing PM's] app is
   being tested and shows us the issues and fixes them automatically … he is the most active on the app"). Built for the PM role (and
   APMs) and every other staff role — gated by ROLE, never by a person's name or e-mail.
   The pure rules (no I/O) shared by netlify/functions/crm-errlog.js (the page's reports) and crm-errwatch-scheduled.js (the twice-a-day
   e-mail the team's chat watches). Two gc_kv keys, both class 'staff' (not in any admin / server list, like gc_bidsite_errdigest):
     'gc_crm_errlog'    { v, updatedAt, rl, entries: [ { at, role, u, kind, view, call, status, msg, btn, b, dt } newest first, ≤ 300 ] }
                         u = a salted hash of the sign-in's user id (16 hex) — never the name or the e-mail
     'gc_crm_errdigest' { v, updatedAt, groups: [ { sig, kind, view, call, status, msg, btn, count, firstAt, lastAt, roles: { pm: n … } } ],
                          usage: { role: { view: n } }, buttons: { role: { 'view · label': n } } (the last 7 days),
                          usageDays / btnDays (per Central day, 7 kept), told: { sig: 'YYYY-MM-DD' } (the Owner 1 notice ledger) }
   · kind   'error' (a page error / unhandled rejection) · 'call' (our own function or Supabase answered ≥ 400 or never answered)
            · 'stuck' (a tap that threw, or a tap that did nothing — PERFREP3's verdict, which waits up to 10 s for a save's answer)
   · view   the route / screen name only ('desk leads', 'field job') — no ids
   · msg    scrubbed with errdigest.js's scrub (e-mails, phones, numbers of 4+ digits, amounts, names, quoted text, tokens removed)
   · sig    sha256(kind|call|status|normalized msg), 16 hex — the same problem from many people is ONE group
   Usage: counts only (views opened, buttons tapped), no ids. */
'use strict';
const crypto = require('crypto');
const ED = require('./errdigest.js');

const LOG = 'gc_crm_errlog', DIG = 'gc_crm_errdigest', STATE = 'gc_crm_errwatch_state';
const LOG_MAX = 300, DAYS = 7, MAX_GROUPS = 60, MAX_VIEWS = 40, MAX_BTNS = 30, MSG_MAX = 140;
const ROLES = ['pm', 'apm', 'office', 'admin', 'estimator', 'super', 'marketing', 'staff'];
const ROLE_LABEL = { pm: 'PM', apm: 'APM', office: 'Office', admin: 'Admin', estimator: 'Estimator', super: 'Field', marketing: 'Marketing', staff: 'Staff' };

function s(v){ return v == null ? '' : String(v); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function int(v, max){ const n = parseInt(v, 10); return isFinite(n) && n > 0 ? Math.min(n, max || 1e6) : 0; }
function centralDay(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { return new Date(ms - 6 * 3600e3).toISOString().slice(0, 10); } }

/* the person's role bucket, from role texts only (gc_staff role / profile, the CRM people list's role / title) — never a name */
const PM_RX = /project\s*manager|\bp\.?m\.?\b|senior\s*pm/i, FIELD_RX = /superintendent|\bsuper\b|foreman|field|crew|laborer|technician|\btech\b|helper/i;
function roleBucket(texts){
  const t = arr(texts).map(s).join(' | ').toLowerCase();
  const AR = require('./staff-role.js'), APM = require('./apmrole.js');
  if (arr(texts).some(x => AR.isAdminRole(x))) return 'admin';
  if (/\bmarketing\b/.test(t)) return 'marketing';
  if (APM.isApmRole(t)) return 'apm';
  if (/\boffice\b/.test(t)) return 'office';
  if (PM_RX.test(t) && !(FIELD_RX.test(t) && !/project\s*manager/.test(t))) return 'pm';
  if (/estimat/.test(t)) return 'estimator';
  if (FIELD_RX.test(t)) return 'super';
  return 'staff';
}
function roleOk(r){ return ROLES.indexOf(s(r)) > -1 ? s(r) : 'staff'; }

/* the salted hash of a user id (the salt is the end of the server key: the hash cannot be matched to a person from outside) */
function userHash(id, salt){ return crypto.createHash('sha256').update('crmw|' + s(salt).slice(-12) + '|' + s(id)).digest('hex').slice(0, 16); }

/* a screen / route name: lowercase words only (no ids, no digits) */
function cleanView(v){
  const t = s(v).toLowerCase().replace(/[^a-z :_-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  return /^[a-z]/.test(t) ? t : (t ? 'other' : '');
}
/* a button label: the field watch's scrub (names, numbers, e-mails out), then letters / spaces only (≤ 30) */
let FWCORE = null; function fwcore(){ if (!FWCORE) { try { FWCORE = require('../../../fieldwatch.js'); } catch (e) { FWCORE = { scrub: x => s(x) }; } } return FWCORE; }
function cleanBtn(v){
  let t = fwcore().scrub(s(v).replace(/\d/g, '#'), 60);
  t = t.replace(/\[(name|email|phone|amount|n|removed|link)\]/g, ' ').replace(/[^\p{L}\p{Emoji_Presentation} &+'’/#-]/gu, ' ').replace(/#+/g, '#').replace(/\s+/g, ' ').trim();
  return t.slice(0, 30);
}
/* the call's name only: method + our own path / Supabase table (no host, query, ids) */
function cleanCall(v){ return s(v).replace(/https?:\/\/[^\s/]+/gi, '').replace(/[?#]\S*/g, '').replace(/[^\w :/().-]/g, '').replace(/\d{4,}/g, '#').replace(/\s+/g, ' ').trim().slice(0, 60); }
function kindOk(v){ v = s(v); return v === 'call' || v === 'stuck' ? v : 'error'; }
function status(v){ return Math.max(0, Math.min(999, parseInt(v, 10) || 0)); }

/* one report item (what the page sent) → one clean entry; null when there is nothing to keep */
function itemOf(raw){
  raw = raw || {};
  const e = { kind: kindOk(raw.kind), view: cleanView(raw.view), call: cleanCall(raw.call), status: status(raw.status), msg: ED.scrub(raw.msg, MSG_MAX), btn: cleanBtn(raw.btn) };
  if (!e.msg && !e.call && !e.btn) return null;
  e.sig = sigOf(e);
  return e;
}
function sigOf(e){ return crypto.createHash('sha256').update([e.kind, e.call, e.status, ED.normalize(e.msg), e.kind === 'stuck' ? e.btn : ''].join('|')).digest('hex').slice(0, 16); }

/* the full log after more entries (newest first, ≤ 300) */
function foldLog(cur, entries){
  const d = obj(cur);
  const old = arr(d.entries).filter(x => x && typeof x === 'object');
  return Object.assign({}, d, { v: 1, entries: arr(entries).concat(old).slice(0, LOG_MAX) });
}

function cleanGroup(g){
  const roles = {}; Object.keys(obj(g.roles)).forEach(r => { if (ROLES.indexOf(r) > -1) roles[r] = int(g.roles[r]); });
  return { sig: s(g.sig).slice(0, 16), kind: kindOk(g.kind), view: cleanView(g.view), call: cleanCall(g.call), status: status(g.status), msg: ED.scrub(g.msg, MSG_MAX), btn: cleanBtn(g.btn),
    count: Math.max(1, int(g.count)), firstAt: s(g.firstAt) || s(g.lastAt), lastAt: s(g.lastAt), roles };
}
function hitByPm(g){ return !!(g && g.roles && ((g.roles.pm || 0) > 0 || (g.roles.apm || 0) > 0)); }

/* the digest after more clean entries from one person of role `role`.
   → { digest, fresh: [ groups that a PM / APM hit for the first time in this fold ] } */
function foldDigest(cur, entries, role, nowMs){
  nowMs = nowMs == null ? Date.now() : nowMs; role = roleOk(role);
  const now = new Date(nowMs).toISOString(), cut = new Date(nowMs - DAYS * 864e5).toISOString();
  const d = obj(cur);
  const groups = arr(d.groups).filter(g => g && typeof g === 'object' && s(g.sig) && s(g.lastAt) >= cut).map(cleanGroup);
  const fresh = [];
  arr(entries).forEach(e => {
    if (!e || !e.sig) return;
    let g = groups.find(x => x.sig === e.sig);
    const wasPm = hitByPm(g);
    if (g) { g.count += 1; g.lastAt = now; if (e.view && !g.view) g.view = e.view; }
    else { g = { sig: e.sig, kind: e.kind, view: e.view, call: e.call, status: e.status, msg: e.msg, btn: e.btn, count: 1, firstAt: now, lastAt: now, roles: {} }; groups.push(g); }
    g.roles[role] = (g.roles[role] || 0) + 1;
    if (!wasPm && hitByPm(g) && fresh.indexOf(g) < 0) fresh.push(g);
  });
  groups.sort((a, b) => a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0);
  return { digest: Object.assign({}, d, { v: 1, updatedAt: now, groups: groups.slice(0, MAX_GROUPS) }), fresh };
}

/* usage: { view: n } views opened and { 'view|label': n } buttons tapped, from one person of role `role` → per day, 7 days kept,
   and the 7-day sums usage[role][view] / buttons[role]['view · label'] */
function addCounts(into, src, keyFn, maxKeys){
  let n = 0;
  Object.keys(obj(src)).slice(0, 80).forEach(k => {
    const key = keyFn(k), c = int(src[k], 500); if (!key || !c) return;
    if (!(key in into) && Object.keys(into).length >= maxKeys) return;
    into[key] = (into[key] || 0) + c; n += c;
  });
  return n;
}
function btnKey(k){ const i = s(k).indexOf('|'); const v = cleanView(i > -1 ? s(k).slice(0, i) : ''), b = cleanBtn(i > -1 ? s(k).slice(i + 1) : k); return b ? (v ? v + ' · ' : '') + b : ''; }
function sumDays(days, max){
  const out = {};
  Object.keys(days).forEach(dk => Object.keys(obj(days[dk])).forEach(r => { const m = obj(days[dk][r]); out[r] = out[r] || {}; Object.keys(m).forEach(k => { out[r][k] = (out[r][k] || 0) + int(m[k]); }); }));
  Object.keys(out).forEach(r => { const top = Object.keys(out[r]).sort((a, b) => out[r][b] - out[r][a]).slice(0, max), o = {}; top.forEach(k => { o[k] = out[r][k]; }); out[r] = o; });
  return out;
}
function foldUsage(cur, use, btn, role, nowMs){
  nowMs = nowMs == null ? Date.now() : nowMs; role = roleOk(role);
  const d = obj(cur), today = centralDay(nowMs), keep = {};
  for (let i = 0; i < DAYS; i++) keep[centralDay(nowMs - i * 864e5)] = 1;
  const ud = {}, bd = {};
  Object.keys(obj(d.usageDays)).forEach(k => { if (keep[k]) ud[k] = obj(d.usageDays[k]); });
  Object.keys(obj(d.btnDays)).forEach(k => { if (keep[k]) bd[k] = obj(d.btnDays[k]); });
  ud[today] = ud[today] || {}; ud[today][role] = obj(ud[today][role]);
  bd[today] = bd[today] || {}; bd[today][role] = obj(bd[today][role]);
  addCounts(ud[today][role], use, cleanView, MAX_VIEWS);
  addCounts(bd[today][role], btn, btnKey, MAX_BTNS * 2);
  return Object.assign({}, d, { usageDays: ud, btnDays: bd, usage: sumDays(ud, MAX_VIEWS), buttons: sumDays(bd, MAX_BTNS) });
}

/* patch WATCHONE (owner 12/23, the mail about "appr-away state … 2×"): a call that got NO ANSWER at all (no status: weak signal, the app put
   away mid-call) a few times is the phone's signal, not a fault. It stays in 🩺 App problems; it is mailed only when it piles up. */
const SIGNAL_MIN = 12;
function signalOnly(g){ return !!g && g.kind === 'call' && !+g.status && (+g.count || 0) < SIGNAL_MIN; }

/* the Owner 1 notice: at most one per group per (Central) day */
function noticeDue(d, sig, nowMs){ const t = obj(obj(d).told); return t[sig] !== centralDay(nowMs == null ? Date.now() : nowMs); }
function markTold(d, sig, nowMs){
  const t = obj(d.told), keep = {}; for (let i = 0; i < DAYS; i++) keep[centralDay(nowMs - i * 864e5)] = 1;
  Object.keys(t).forEach(k => { if (!keep[t[k]]) delete t[k]; });
  t[sig] = centralDay(nowMs); d.told = t; return d;
}
function noticeText(g){
  const where = g.view ? ' on ' + g.view : '';
  const what = g.kind === 'call' ? 'a failed call' + (g.call ? ' (' + g.call + (g.status ? ' → ' + g.status : '') + ')' : '') : g.kind === 'stuck' ? 'a stuck button' + (g.btn ? ' (' + g.btn + ')' : '') : 'a page error';
  return { title: '🩺 New app problem for a ' + (g.roles && g.roles.pm ? 'PM' : 'APM'), body: ('New: ' + what + where + (g.msg ? ' — ' + g.msg : '')).slice(0, 220) };
}

/* the twice-a-day watch: groups that are new, or grew, since the last run (seen = { sig: count }) */
function delta(d, seen){
  seen = obj(seen);
  return arr(obj(d).groups).map(cleanGroup).filter(g => !(g.sig in seen) || g.count > int(seen[g.sig])).map(g => Object.assign({ isNew: !(g.sig in seen), was: int(seen[g.sig]) }, g));
}
function seenOf(d){ const o = {}; arr(obj(d).groups).forEach(g => { if (g && g.sig) o[s(g.sig)] = Math.max(1, int(g.count)); }); return o; }
function esc(v){ return s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function rolesTxt(r){ return ROLES.filter(k => (r || {})[k]).map(k => ROLE_LABEL[k] + ' ×' + r[k]).join(', '); }
function topViews(d, role, n){ const u = obj(obj(obj(d).usage)[role]); return Object.keys(u).sort((a, b) => u[b] - u[a]).slice(0, n || 8).map(k => ({ view: k, n: u[k] })); }
/* the e-mail: the subject is EXACTLY "[GrayCo app watch] N problems" (the chat watcher searches for it); only the scrubbed digest */
function mail(list, d){
  list = list.map(g => (g.kind === 'call' && g.call && s(g.msg).indexOf(g.call) === 0) ? Object.assign({}, g, { msg: '' }) : g);   /* a failed call's message is its call line: once */
  const n = list.length, subject = '[GrayCo app watch] ' + n + ' problems';
  const line = g => (g.isNew ? 'NEW ' : 'MORE ') + g.kind + (g.view ? ' · ' + g.view : '') + (g.call ? ' · ' + g.call + (g.status ? ' → ' + g.status : '') : '') + (g.btn ? ' · button: ' + g.btn : '') + (g.msg ? ' · ' + g.msg : '') + ' · ' + g.count + '× (' + (g.isNew ? 'new' : 'was ' + g.was) + ') · ' + rolesTxt(g.roles) + ' · first ' + g.firstAt.slice(0, 16) + 'Z, last ' + g.lastAt.slice(0, 16) + 'Z · sig ' + g.sig;
  const pmv = topViews(d, 'pm', 8), apmv = topViews(d, 'apm', 5);
  const text = [subject, '', 'Problems that are new or grew since the last watch (scrubbed: no names, e-mails, phones, amounts or customer data):', '']
    .concat(list.map((g, i) => (i + 1) + '. ' + line(g)), ['', 'What PMs used most (7 days): ' + (pmv.length ? pmv.map(x => x.view + ' ×' + x.n).join(', ') : 'nothing yet')], apmv.length ? ['What APMs used most (7 days): ' + apmv.map(x => x.view + ' ×' + x.n).join(', ')] : [],
      ['', 'Every problem is in the CRM: ⚙ Admin → 🩺 App problems. Reply-free automatic e-mail.']).join('\n');
  const row = g => '<tr><td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;vertical-align:top"><b>' + (g.isNew ? '🆕 New' : '📈 More') + '</b></td><td style="padding:6px 8px;border-bottom:1px solid #e5e7eb">'
    + '<div style="font-weight:700;color:#111827">' + esc(g.kind === 'call' ? 'Failed call' : g.kind === 'stuck' ? 'Stuck button' : 'Page error') + (g.view ? ' · ' + esc(g.view) : '') + '</div>'
    + (g.msg ? '<div style="color:#374151">' + esc(g.msg) + '</div>' : '') + (g.call ? '<div style="color:#4b5563;font-family:monospace;font-size:12px">' + esc(g.call) + (g.status ? ' → ' + g.status : '') + '</div>' : '') + (g.btn ? '<div style="color:#4b5563">Button: ' + esc(g.btn) + '</div>' : '')
    + '<div style="color:#6b7280;font-size:12px">' + g.count + '× (' + (g.isNew ? 'new' : 'was ' + g.was) + ') · ' + esc(rolesTxt(g.roles)) + ' · last ' + esc(g.lastAt.slice(0, 16).replace('T', ' ')) + ' UTC · sig ' + esc(g.sig) + '</div></td></tr>';
  const html = '<div style="font:14px Arial,Helvetica,sans-serif;color:#1f2937;max-width:680px"><h2 style="margin:0 0 6px;color:#0f766e">🩺 GrayCo app watch — ' + n + ' problems</h2>'
    + '<p style="margin:0 0 10px;color:#4b5563">New or growing since the last watch. Scrubbed: no names, e-mails, phones, amounts or customer data.</p>'
    + '<table style="border-collapse:collapse;width:100%">' + list.map(row).join('') + '</table>'
    + '<h3 style="margin:16px 0 6px;color:#0f766e">What PMs used most (7 days)</h3><p style="margin:0;color:#374151">' + (pmv.length ? pmv.map(x => esc(x.view) + ' ×' + x.n).join(' · ') : 'Nothing yet.') + '</p>'
    + (apmv.length ? '<p style="margin:6px 0 0;color:#374151">APMs: ' + apmv.map(x => esc(x.view) + ' ×' + x.n).join(' · ') + '</p>' : '')
    + '<p style="margin:14px 0 0;color:#6b7280;font-size:12px">Every problem is in the CRM: ⚙ Admin → 🩺 App problems.</p></div>';
  return { subject, text, html };
}

module.exports = { signalOnly, LOG, DIG, STATE, LOG_MAX, DAYS, MAX_GROUPS, ROLES, ROLE_LABEL, roleBucket, roleOk, userHash, cleanView, cleanBtn, cleanCall, itemOf, sigOf,
  foldLog, foldDigest, foldUsage, noticeDue, markTold, noticeText, hitByPm, delta, seenOf, topViews, mail, centralDay };
