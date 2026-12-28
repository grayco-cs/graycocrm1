// netlify/functions/localsafe.js — patch LOCALSAFE (owner 12/17): changes a device could not save to the cloud, and the team's devices as
// a backup. The rules are in /localsafe-core.js (the page and the tests use the same file). Everything here is kept in gc_admin_kv (the
// service key only — never readable from a browser).
//   POST { op: 'status', dev, build, status }   (the CRM page; no sign-in needed — a device whose sign-in expired must still be heard)
//        status = { n, oldest, reasons: { held|auth|refused|server|timeout|offline: { n, since } }, lists: { key: count }, role, kind }
//        — counts, reasons, ages, role and device type only: no record, no name, no address. Kept in "gc_ls_dev_<dev>".
//        A refusal (held / auth / refused) is told at once; the rest once its oldest change is 30 minutes old; at most ONE notice per
//        device per reason per 6 hours (claimed in "gc_ls_state" first). n = 0 after a notice → "✅ caught up", once.
//        The notice: 🔔 For you (gc_job_messages) to whom ⚙ 🔔 Who gets alerts → "Changes not saved to the cloud" names (Owners by
//        default, by role slot) + a phone push by the quiet-hour rules.
//   POST { op: 'digest', dev, lists: { key: { n, live, h } } }   (signed-in staff) → "gc_ls_dig_<dev>" — the nightly cross-check reads them.
//   POST { op: 'ask', key, rid?, q? }        (Owner / admin) → a restore request devices see on their next open / return (never a timer)
//   GET  ?op=ask                             (signed-in staff) → the open requests
//   POST { op: 'offer', ask, dev, key, rid?, rec? | ids? }  (signed-in staff) → "gc_ls_offer_<ask>_<dev>" (one record, or a list's ids + hashes)
//   GET  ?op=inbox                           (Owner / admin) → requests, offers, devices with unsent changes, cross-check flags
//   POST { op: 'restored', ask, key, rid }   (Owner / admin) → the request is marked done (kept — archive, never purge)
// Sub and customer portals never call this (only the CRM page loads localsafe.js; staff sign-in is checked for every record).
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode (staff pushes only; tagged staff by staffpush) */
const crypto = require('crypto');
const C = require('../../localsafe-core.js');
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
const T = 'gc_admin_kv', STATE = 'gc_ls_state', PRE_DEV = 'gc_ls_dev_', PRE_DIG = 'gc_ls_dig_', PRE_OFF = 'gc_ls_offer_';
const MAX_BYTES = 4096, MAX_OFFER = 300000, DAY = 864e5, DEV_DAY = 60, ASK_DAYS = 7, MAX_IDS = 20000;

function s(v){ return v == null ? '' : String(v); }
function low(v){ return s(v).trim().toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' ').trim(); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function hash(t){ return crypto.createHash('sha256').update(s(t)).digest('hex'); }
function hdr(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? s(h[k]) : ''; }
function sbUrl(){ return s(process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function H(extra){ const k = svcKey(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }
function site(){ return s(process.env.CRM_URL || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
const okDev = v => /^[A-Za-z0-9_-]{4,40}$/.test(s(v));
const okKey = v => /^[A-Za-z0-9_]{1,40}$/.test(s(v));
const okRid = v => /^[A-Za-z0-9_.:@+-]{1,120}$/.test(s(v));
const devKey = dev => hash('ls|' + dev).slice(0, 16);

/* ── where a call may come from: the CRM only (the portals never load this) ── */
const ORIGINS = ['https://graycocrm1.netlify.app', 'https://crm.grayco-cs.com'];
function originOk(event){
  const o = hdr(event, 'origin').replace(/\/$/, '');
  if (!o || o === 'null') return true;
  if (ORIGINS.indexOf(o) > -1) return true;
  if (/^https:\/\/[a-z0-9-]+--graycocrm1\.netlify\.app$/i.test(o)) return true;
  if (/^https:\/\/(portal|bids)\.grayco-cs\.com$/i.test(o)) return false;
  if (/^https:\/\/([a-z0-9-]+\.)*grayco-cs\.com$/i.test(o)) return true;
  for (const k of ['URL', 'DEPLOY_URL', 'DEPLOY_PRIME_URL']) { const u = s(process.env[k]).replace(/\/$/, ''); if (u && u === o) return true; }
  return false;
}
function cors(event){
  const o = hdr(event, 'origin').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': o && o !== 'null' && originOk(event) ? o : ORIGINS[1], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
}

/* ── dependencies (tests swap these) ── */
const D = {
  now: () => Date.now(),
  fetch: (u, o) => globalThis.fetch(u, o),
  staffAuth: event => require('./bid-inbox.js')._test.staffAuth(event),
  /* ⚙ Settings → 🔔 Who gets alerts → "Changes not saved to the cloud" (Owners by default — by role slot, never a name) → [{ e, id, n }] */
  recipients: async () => {
    const rt = await require('./_lib/route.js').routeNow('sync_problem', {});
    const want = arr(rt && rt.to).map(low).filter(Boolean);
    if (!want.length) return [];
    let ix = null; try { ix = await require('./_lib/jobassign.js').index(); } catch (e) { ix = null; }
    return want.map(e => ({ e, id: ix && ix.uid ? s(ix.uid[e]) : '', n: ix && ix.byEmail && ix.byEmail[e] ? s(ix.byEmail[e].name) : 'GrayCo' }));
  },
  post: async msg => { const core = require('./portal.js')._core; const has = l => l.some(m => m && s(m.id) === msg.id); const r = await core.kvListUpdate('gc_job_messages', l => has(l) ? null : { list: l.concat([msg]), check: has }); return !!(r && r.ok); },
  quiet: () => require('./_lib/staffquiet.js'),
  push: (to, payload) => require('./_lib/staffpush.js').send(to, payload, { noQuiet: true })
};

/* ── storage (service key, gc_admin_kv) ── */
async function kvRead(key, table){
  const r = await D.fetch(sbUrl() + '/rest/v1/' + (table || T) + '?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: H() });
  if (!r || !r.ok) throw new Error('read ' + (r && r.status));
  const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
  return { value: row ? (table && table !== T ? row.value : obj(row.value)) : null, at: row ? s(row.updated_at) : '', exists: !!row };
}
async function kvPut(key, value){
  const r = await D.fetch(sbUrl() + '/rest/v1/' + T + '?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key, value, updated_at: new Date(D.now()).toISOString() }) });
  if (!r || !r.ok) throw new Error('write ' + (r && r.status));
}
/* read → change → write only if nobody wrote in between; change returns undefined = nothing to write */
async function kvCas(key, change, table){
  const TB = table || T;
  for (let i = 0; i < 4; i++) {
    const cur = await kvRead(key, TB);
    const next = change(cur.value ? JSON.parse(JSON.stringify(cur.value)) : null);
    if (next === undefined) return { ok: true, value: cur.value, same: true };
    const at = new Date(D.now()).toISOString();
    const w = cur.exists
      ? await D.fetch(sbUrl() + '/rest/v1/' + TB + '?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(cur.at), { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ value: next, updated_at: at }) })
      : await D.fetch(sbUrl() + '/rest/v1/' + TB, { method: 'POST', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ key, value: next, updated_at: at }) });
    if (w && w.ok) { let back = []; try { back = await w.json(); } catch (e) { back = []; } if (!cur.exists || (Array.isArray(back) && back.length)) return { ok: true, value: next }; }
  }
  return { ok: false };
}
async function kvList(prefix, sinceIso){
  const r = await D.fetch(sbUrl() + '/rest/v1/' + T + '?select=key,value,updated_at&key=like.' + encodeURIComponent(prefix) + '*' + (sinceIso ? '&updated_at=gte.' + encodeURIComponent(sinceIso) : '') + '&order=updated_at.desc&limit=500', { headers: H() });
  if (!r || !r.ok) throw new Error('list ' + (r && r.status));
  const rows = await r.json(); return arr(rows).map(x => ({ key: s(x && x.key), value: obj(x && x.value), at: s(x && x.updated_at) }));
}

/* ── a restored record stays back: the cloud's delete list (gc_kv gc_tombstones) lets go of its older mark ── */
const RESTORE_DAYS = 90;
function restoresOf(st, now){ return arr(obj(st).restores).filter(r => r && r.key && r.rid && Date.parse(r.at) > now - RESTORE_DAYS * DAY); }
async function liftCloud(restores){
  if (!restores.length) return { ok: true, lifted: [] };
  let lifted = [];
  const w = await kvCas('gc_tombstones', cur => {
    const text = typeof cur === 'string', m = text ? (() => { try { return JSON.parse(cur); } catch (e) { return null; } })() : cur;
    const r = C.liftTombs(m, restores); lifted = r.lifted;
    if (!r.lifted.length) return undefined;
    return text ? JSON.stringify(r.map) : r.map;
  }, 'gc_kv');
  return { ok: !!w.ok, lifted };
}

/* patch LSDEAD: a record that is not in the cloud on purpose. asks: [{ key, rid }] → { 'key:rid': { kind: 'merged' | 'archived' | 'deleted', at, into } }.
   A merged or archived sub is kept whole in gc_sub_merges and has its own way back (Undo / Put back): "Restore" would make the duplicate again. */
async function goneMarks(asks){
  const want = arr(asks).filter(a => a && a.key && a.rid), out = {}; if (!want.length) return out;
  const read = async k => { let v = (await kvRead(k, 'gc_kv')).value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return obj(v); };
  const T0 = await read('gc_tombstones'), M = want.some(a => a.key === 'subs' || a.key === 'vendors') ? obj((await read('gc_sub_merges')).merges) : {};
  want.forEach(a => {
    const k = a.key + ':' + a.rid, m = a.key === 'subs' || a.key === 'vendors' ? M[a.rid] : null, t = T0[k];
    if (m && !m.undone && (m.archived || m.mainId)) out[k] = m.archived ? { kind: 'archived', at: s(m.at).slice(0, 25) } : { kind: 'merged', at: s(m.at).slice(0, 25), into: clip(m.mainName, 80) };
    else if (t != null) { const d = new Date(typeof t === 'number' ? t : Date.parse(s(t))); out[k] = { kind: 'deleted', at: isNaN(d) ? '' : d.toISOString() }; }
  });
  return out;
}
function goneWhy(m){
  if (m && m.kind === 'merged') return 'This one was merged into ' + (m.into || 'another sub') + '. Restoring it would make the duplicate again. To take the merge back, open that sub and tap Undo.';
  if (m && m.kind === 'archived') return 'This sub was archived. To bring it back, open Archived subs on the Subs page and tap Put back.';
  return '';
}

/* ── the notice: 🔔 For you + a phone push by the quiet-hour rules (shared with localsafe-scheduled.js) ── */
async function notify(text, opt){
  opt = opt || {}; const now = D.now(), out = { to: [] };
  /* patch QUIETCRM (owner 12/22: "i dont want error messages in my CRM … they just get fixed automatically"): no message and no push. The
     device's count stays in gc_ls_dev_* / gc_ls_state, read as GET ?digest=1. Netlify LOCALSAFE_NOTICE=1 brings the notices back. */
  if (s(process.env.LOCALSAFE_NOTICE).trim() !== '1') { out.silent = true; out.text = text; return out; }
  let ppl = []; try { ppl = await D.recipients(); } catch (e) { ppl = []; }
  ppl = ppl.filter(p => p && /^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/.test(low(p.e)));
  const link = site() + '/#gc-adm-localsafe';
  const msg = { id: 'M_LS_' + hash(s(opt.id) + '|' + text).slice(0, 14), pid: 'localsafe', authorId: 'localsafe', authorName: 'Cloud saves',
    text: text + (opt.tail ? ' ' + opt.tail : ' ⚙ Admin settings → 🧩 Restore from team devices.') + (ppl.length ? ' ' + ppl.map(p => '@' + p.n).join(' ') : ''),
    tags: ppl.map(p => p.id || p.e), mentions: ppl.map(p => ({ id: p.id, e: p.e, n: p.n })), notify: ppl.map(p => ({ id: p.id, e: p.e, n: p.n, why: 'mention' })),
    at: new Date(now).toISOString(), source: 'localsafe', link };
  try { out.notice = await D.post(msg); } catch (e) { out.notice = false; }
  out.to = ppl.map(p => p.e); out.text = text; out.id = msg.id;
  if (!out.to.length) return out;
  try {
    const SQ = D.quiet(); const set = await SQ.settings(); const ow = await SQ.owners();
    const go = [], held = [];
    out.to.forEach(e => { (SQ.quiet(now, set, SQ.tierOf(e, ow)) ? held : go).push(e); });
    const payload = { title: opt.title || '⚠ Changes not saved to the cloud', body: clip(text, 220), url: link, tag: 'gc-localsafe' };
    if (held.length) { await SQ.hold(held, { kind: 'push', title: payload.title + ' — ' + clip(text, 100), body: payload.body, url: link }); out.held = held; }
    if (go.length) { const r = await D.push(go, payload); out.pushed = go; out.push = r && { sent: r.sent }; }
  } catch (e) { out.pushError = clip(e && e.message, 80); }
  return out;
}

/* patch QUIETCRM: GET ?digest=1 — no sign-in, read-only, counts only (30 an hour per connection, cached 5 minutes): per device a short code,
   role, kind of device, page build, how many changes wait, for which reasons, since when; and last night's list check. No names, no records. */
/* patch LISTCHECK: this answer is open to anybody, so how many records a list has is never in it, only a step; and a list is named only when it is a plain CRM list
   (some keys carry a person's name). The exact counts stay in gc_ls_state and in the signed-in inbox (?op=inbox). */
function byStep(n){ n = Math.floor(+n); return !(n > 0) ? '0' : n <= 5 ? '1–5' : n <= 50 ? '6–50' : 'more than 50'; }
const plainList = k => C.LIST_LABEL && Object.prototype.hasOwnProperty.call(C.LIST_LABEL, k) ? k : 'another list';
/* patch LISTCHECK: "copies" in the same answer: a list above 3.5 MB lies in pieces (_lib/kvpieces.js); a one-row copy next to them that is newer and shorter hides
   records from every server reader. Per list from this fixed set (never another key: some keys carry a person's name): in pieces or not, is the one-row copy newer,
   is it shorter, by how much as a step, how old both are as a step. Only reads. No list is fetched: the database is asked for time stamps and whether row N is there;
   only a one-row copy stored as text and newer than the pieces is read whole (the database cannot count in it). null = could not be looked at.
   Only until the one-row copies are gone for good (the servers' own writers fixed and this answer healthy): then this part comes out again. */
const COPY_LISTS = ['projects', 'estimates', 'invs', 'invoices', 'schedule', 'cos', 'changeOrders', 'expenses', 'subs', 'vendors', 'customers', 'leads', 'scopes', 'projectPayments', 'invoicePayments', 'gc_photos', 'projectDocs', 'tasks', 'punch'];
const usOf = t => require('./_lib/kvlist.js').micros(t);
function ageStep(t, now){ const d = now - Date.parse(t); return isNaN(d) ? '' : d < DAY ? 'today' : d < 3 * DAY ? '1–3 days' : 'older'; }
const COPY_MS = 4000;   /* all of it together; what is not known by then is null, and the rest of the digest answers */
async function copies(now){
  const end = Date.now() + exports._test.LIMITS.COPY_MS;
  const get = async q => { const left = end - Date.now(); if (left <= 0) throw new Error('late'); const r = await D.fetch(sbUrl() + '/rest/v1/gc_kv?' + q, { headers: H(), signal: AbortSignal.timeout(left) }); if (!r || !r.ok) throw new Error('read ' + (r && r.status)); return arr(await r.json()); };
  const keyIn = ks => 'key=in.(' + encodeURIComponent(ks.map(k => '"' + k + '"').join(',')) + ')', at = {}, mans = {}, out = [];
  (await get('select=key,updated_at&' + keyIn(COPY_LISTS.concat(COPY_LISTS.map(k => k + '__manifest'))))).forEach(x => { at[s(x.key)] = s(x.updated_at); });
  const mk = COPY_LISTS.filter(k => at[k + '__manifest'] !== undefined).map(k => k + '__manifest');
  if (mk.length) (await get('select=key,value&' + keyIn(mk))).forEach(x => { mans[s(x.key)] = obj(x.value); });
  /* is there a row number i in the one-row copy? (answered with the key only) */
  /* a list stored as text answers to row 0, and to row 0 of that again, with itself (PostgreSQL); a record in a real list does not */
  const there = async (k, i) => (await get('select=key&key=eq.' + k + '&' + encodeURIComponent('value->' + i) + '=not.is.null')).length > 0;
  for (const k of COPY_LISTS) {
    const m = mans[k + '__manifest'] || {}, one = at[k], inPieces = !!(m.chunked && +m.count > 0), line = { list: k, inPieces: inPieces, oneRowNewer: false, oneRowShorter: false, by: '0' };
    if (one === undefined && !inPieces) continue;
    out.push(line); if (!inPieces) continue;
    line.pieces = ageStep(at[k + '__manifest'], now); if (one === undefined) { line.oneRow = 'none'; continue; }
    line.oneRow = ageStep(one, now); line.oneRowNewer = usOf(one) > usOf(at[k + '__manifest']);
    const total = Math.floor(+m.total); if (!(total > 0)) { line.oneRowShorter = null; line.by = null; continue; }
    let less = null;
    try {
      const isText = await there(k, '0->0');
      if (!isText && await there(k, 0)) less = await there(k, total - 1) ? 0 : total < 6 || await there(k, total - 6) ? 1 : total < 51 || await there(k, total - 51) ? 6 : 51;
      else if (line.oneRowNewer) { const row = (await get('select=value&key=eq.' + k))[0]; let v = row && row.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } if (Array.isArray(v)) less = Math.max(0, total - v.length); }
    } catch (e) { less = null; }
    line.oneRowShorter = less === null ? null : less > 0; line.by = less === null ? null : byStep(less);
  }
  return out;
}
/* "subs" in the same answer, for Subs and Vendors: was something found missing in the last 14 days (foundMissing), is it missing now by the nightly check's own rule, with what
   was merged or deleted on purpose left out (missingNow), did the CRM merge duplicates by itself in the days before that finding (it does on an office load: gc_sub_merges
   auto), did somebody merge or archive by hand. Yes / no only; null = could not be looked at. Only reads. Comes out together with "copies". */
const SUBS_KEEP = 30 * 60e3;   /* looked at again after half an hour (it may read both lists whole) */
async function subsWhy(st, now){
  const out = {}, two = ['subs', 'vendors'], fl = arr(obj(st).flags).filter(f => f && two.indexOf(s(f.key)) > -1 && Date.parse(f.at) > now - 14 * DAY);
  let F = null, M = null; const late = p => { let tm; return Promise.race([p, new Promise((a, b) => { tm = setTimeout(() => b(new Error('late')), exports._test.LIMITS.COPY_MS); })]).finally(() => clearTimeout(tm)); };
  try { F = await late(require('./localsafe-scheduled.js')._test.find(now, two)); } catch (e) { F = null; }
  if (fl.length) try { M = obj(obj((await late(kvRead('gc_sub_merges', 'gc_kv'))).value).merges); } catch (e) { M = null; }
  two.forEach(k => {
    const f = fl.filter(x => s(x.key) === k).slice(-1)[0], enough = F && F.marked && F.cloud[k] && F.reps.filter(r => obj(obj(r.lists)[k]).n != null).length > 1;
    const x = out[k] = { foundMissing: !!f, missingNow: enough ? F.flags.some(y => y.key === k) : null }; if (!f) return;
    const to = Date.parse(f.at), ms = M && Object.keys(M).map(i => obj(M[i])).filter(y => !y.undone && Date.parse(s(y.at)) > to - 3 * DAY && Date.parse(s(y.at)) <= to);   /* the check compares reports up to three days old */
    x.crmMergedByItself = ms && ms.some(y => y.auto === true); x.mergedOrArchivedByHand = ms && ms.some(y => y.auto !== true);
  });
  return out;
}
/* LEADSCAN: "leads" in the same answer: did the morning look at the public bid sites run, how long it took, how many sites have given nothing for
   three days, and roughly how many leads came in by the sites and by leads@ / bids@ (steps, never exact; no names, no sites, no bids). Only reads. */
const SCAN_KEEP = 10 * 60e3;
async function leadsWhy(now){
  const tb = 'gc_lead_inbox_kv', T4 = 4000, days = n => now - n * DAY, after = (t, n) => Date.parse(s(t)) > days(n);
  const val = async k => { let tm; try { let v = (await Promise.race([(async () => { const a = await kvRead(k, tb).catch(() => null); return a && a.exists ? a : kvRead(k, 'gc_kv'); })(), new Promise((a, b) => { tm = setTimeout(() => b(new Error('late')), T4); })])).value; if (typeof v === 'string') v = JSON.parse(v); return v; } catch (e) { return null; } finally { clearTimeout(tm); } };
  const [st, items, log] = await Promise.all([val('gc_bid_watch_status'), val('gc_lead_inbox'), val('gc_mail_log')]), S0 = Object.values(obj(obj(st).sources)).filter(x => x && !x.off), run = obj(obj(st).lastRun);
  const cnt = f => [7, 30].map(n => byStep(f(n))), it = n => arr(items).filter(x => x && after(x.receivedAt, n)), ml = (n, a) => arr(log).filter(x => x && after(x.at, n) && arr(x.to).some(t => s(t).toLowerCase().indexOf(a + '@') === 0));
  return { looked: !!st, ranHoursAgo: run.at ? Math.round((now - Date.parse(run.at)) / 36e5) : null, seconds: run.ms ? Math.round(run.ms / 1000) : null, runs14: arr(obj(st).runs).length, sites: S0.length, quietSites: S0.filter(x => x.badSince && Date.parse(x.badSince) < days(3)).length, noWord: S0.filter(x => !x.ok).length, needSignUp: S0.filter(x => x.need === 'signup').length,
    /* LEADSTEP: the last look, step by step: on the pages → over / not our work / too far / already a lead / set aside by a person / joined a lead we had → new leads (late = seen before but never saved) */
    lastLook: run.steps ? ['found', 'over', 'filtered', 'tooFar', 'known', 'aside', 'joined', 'added', 'late'].reduce((o, k) => { o[k] = byStep(+run.steps[k] || 0); return o; }, {}) : null,
    siteLeadsNow: items && ['new', 'imported', 'dismissed', 'merged'].reduce((o, k) => { o[k] = byStep(arr(items).filter(x => x && s(x.status) === k && arr(x.watchKeys).length).length); return o; }, {}),
    newFromSites: items && cnt(n => it(n).filter(x => s(x.origin) === 'watch').length), newOther: items && cnt(n => it(n).filter(x => s(x.origin) !== 'watch').length), mailLeads: log && cnt(n => ml(n, 'leads').length), mailBids: log && cnt(n => ml(n, 'bids').length) };
}
const DIG = new Map(); let DCACHE = null, COPYC = null, SUBC = null, SCANC = null;
async function digest(event, headers, now){
  const h = event.headers || {}, ip = s(h['x-nf-client-connection-ip'] || s(h['x-forwarded-for']).split(',')[0] || 'unknown').trim().slice(0, 64), k = hash('lsd|' + ip).slice(0, 16);
  const plain = Object.assign({}, headers, { 'X-Robots-Tag': 'noindex, nofollow, noarchive' });
  const l = arr(DIG.get(k)).filter(t => now - t < 3600e3); DIG.set(k, l); if (DIG.size > 5000) DIG.clear();
  if (l.length >= 30) return J(plain, 429, { error: '30 an hour at most' });
  l.push(now);
  if (!DCACHE || now - DCACHE.at >= 5 * 60e3) {
    const st = obj((await kvRead(STATE)).value);
    const devices = (await kvList(PRE_DEV, new Date(now - 14 * DAY).toISOString())).map(x => x.value).filter(x => x && x.status && x.status.n > 0).map(x => {
      const c = C.cleanStatus(x.status) || {}, r = {}; Object.keys(obj(c.reasons)).forEach(w => { r[w] = { n: +c.reasons[w].n || 0, since: s(c.reasons[w].since) }; });
      return { d: hash('lsd|' + s(x.dk)).slice(0, 8), role: s(c.role), kind: s(c.kind), build: s(x.build), n: +c.n || 0, reasons: r, since: s(x.since), at: s(x.at) }; });
    if (!COPYC || now - COPYC.at >= 60e3) COPYC = { at: now, p: copies(now).catch(() => null) };   /* also when it failed, also when two ask at once: once a minute at most */
    const cp = await COPYC.p, sc = SUBC && now - SUBC.at < SUBC.keep ? SUBC : (SUBC = { at: now, keep: SUBS_KEEP, p: subsWhy(st, now).catch(() => null) }), sw = await sc.p;
    if (!sw || Object.keys(sw).some(k => Object.keys(sw[k]).some(x => sw[k][x] === null))) sc.keep = 60e3;   /* could not be looked at: again after a minute */
    if (!SCANC || now - SCANC.at >= SCAN_KEEP) SCANC = { at: now, p: leadsWhy(now).catch(() => null) };
    DCACHE = { at: now, body: { ok: true, copies: cp, subs: sw, leads: await SCANC.p, at: new Date(now).toISOString(), devices, lists: arr(st.flags).slice(-20).map(f => ({ at: s(f.at), key: plainList(s(f.key)), less: byStep((+f.have || 0) - (+f.cloud || 0)), devices: byStep(f.devices) })), uncounted: Object.keys(obj(st.unsure)).map(k => ({ key: plainList(k), nights: +obj(st.unsure[k]).n > 1 ? '2 or more' : '1' })), checkedAt: s(st.checkedAt) } };
  }
  return J(Object.assign({}, plain, { 'Cache-Control': 'public, max-age=300' }), 200, DCACHE.body);
}
const MEM = new Map();
function J(headers, code, body){ return { statusCode: code, headers, body: JSON.stringify(body) }; }
async function admin(event){
  const who = await D.staffAuth(event);
  if (!who || !who.ok) return { code: (who && who.code) || 401, body: { ok: false, error: (who && who.error) || 'Sign in to the GrayCo CRM first.' } };
  if (!who.admin && !/^owner$/i.test(s(who.role))) return { code: 403, body: { ok: false, error: 'Only an Owner or admin can restore from team devices.' } };
  return { who };
}
async function staff(event){
  const who = await D.staffAuth(event);
  if (!who || !who.ok) return { code: (who && who.code) || 401, body: { ok: false, error: (who && who.error) || 'Sign in to the GrayCo CRM first.' } };
  return { who };
}

/* ── a device's status ── */
async function status(b, now){
  const dev = s(b.dev); if (!okDev(dev)) return { code: 400, body: { error: 'Bad device id' } };
  const st = C.cleanStatus(b.status); if (!st) return { code: 400, body: { error: 'Bad status' } };
  const dk = devKey(dev), at = new Date(now).toISOString();
  let refused = '';
  const row = await kvCas(PRE_DEV + dk, cur => {
    const v = obj(cur), day = at.slice(0, 10);
    if (v.day !== day) { v.day = day; v.calls = 0; }
    if ((+v.calls || 0) >= DEV_DAY) { refused = 'Daily limit for this device'; return undefined; }
    v.calls = (+v.calls || 0) + 1;
    v.dk = dk; v.status = st; v.at = at; v.build = s(b.build).replace(/[^\w.-]/g, '').slice(0, 40);
    if (st.n > 0 && !v.since) v.since = st.oldest || at;
    if (st.n === 0) delete v.since;
    return v;
  });
  if (refused) return { code: 429, body: { error: refused } };
  if (!row.ok) return { code: 502, body: { error: 'Could not save' } };
  return { code: 200, body: Object.assign({ ok: true }, await decide(dk, st, now)) };
}
/* claim the notices in gc_ls_state first (one per device per reason per 6 h; "caught up" once after them), then send */
async function decide(dk, st, now){
  const send = [], at = new Date(now).toISOString();
  let clear = false;
  await kvCas(STATE, cur => {
    const v = obj(cur); v.told = obj(v.told); v.open = obj(v.open);
    Object.keys(v.told).forEach(k => { if (now - (Date.parse(s(v.told[k])) || 0) > 7 * DAY) delete v.told[k]; });
    send.length = 0; clear = false;
    if (st.n > 0) {
      Object.keys(st.reasons).forEach(w => {
        const x = st.reasons[w], due = C.HARD[w] || now - (Date.parse(s(x.since)) || now) >= C.ALERT_AGE_MS;
        const k = dk + '|' + w, last = Date.parse(s(v.told[k])) || 0;
        if (!due || (last && now - last < C.ALERT_GAP_MS)) return;
        v.told[k] = at; send.push(w);
      });
      if (send.length) v.open[dk] = at;
    } else if (v.open[dk]) { delete v.open[dk]; clear = true; }
    return send.length || clear ? v : undefined;
  }).catch(() => null);
  const told = [];
  for (const w of send) { try { const r = await notify(C.alertText(st, w, now), { id: dk + '|' + w + '|' + at }); told.push({ reason: w, to: arr(r.to).length }); } catch (e) {} }
  if (clear) { try { await notify(C.caughtUpText(st), { id: dk + '|clear|' + at, title: '✅ Caught up', tail: ' ' }); told.push({ reason: 'caught-up' }); } catch (e) {} }
  return { told };
}

/* ── the restore inbox ── */
function cleanRec(r){ if (!r || typeof r !== 'object' || Array.isArray(r)) return null; const id = C.idOf(r); if (!okRid(id)) return null; return r; }
async function asksOpen(now){
  const v = obj((await kvRead(STATE)).value);
  return arr(v.asks).filter(a => a && !a.done && now - (Date.parse(s(a.at)) || 0) <= ASK_DAYS * DAY);
}

exports.handler = async function(event){
  event = event || {};
  const headers = cors(event);
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  const now = D.now();
  try {
    if (!originOk(event)) return J(headers, 403, { error: 'Not from the CRM' });
    if (!svcKey()) return J(headers, 500, { error: 'SUPABASE_SERVICE_KEY is not set on Netlify.' });
    const q = event.queryStringParameters || {};
    if (event.httpMethod === 'GET') {
      if (s(q.digest) === '1') return await digest(event, headers, now);
      if (q.op === 'ask') {
        const a = await staff(event); if (!a.who) return J(headers, a.code, a.body);
        const rs = restoresOf((await kvRead(STATE)).value, now);
        try { await liftCloud(rs); } catch (e) {}   /* a device that had not heard of a restore may have sent the old mark back up */
        return J(headers, 200, { ok: true, asks: (await asksOpen(now)).map(x => ({ id: x.id, key: x.key, rid: x.rid || '', at: x.at })), restores: rs.map(r => ({ key: r.key, rid: r.rid, at: r.at })) });
      }
      if (q.op === 'inbox') {
        const a = await admin(event); if (!a.who) return J(headers, a.code, a.body);
        const since = new Date(now - 14 * DAY).toISOString(), st = obj((await kvRead(STATE)).value);
        const offers = (await kvList(PRE_OFF, since)).map(x => x.value).filter(x => x && x.ask);
        const devices = (await kvList(PRE_DEV, since)).map(x => x.value).filter(x => x && x.status && x.status.n > 0)
          .map(x => ({ dk: x.dk, at: x.at, since: x.since || '', status: x.status, text: Object.keys(obj(x.status.reasons)).map(w => C.alertText(x.status, w, now)) }));
        const asks = arr(st.asks).slice(-30); let gone = {}; try { gone = await goneMarks(asks.filter(x => x && !x.done)); } catch (e) { gone = {}; }   /* patch LSDEAD */
        return J(headers, 200, { ok: true, asks: asks.map(x => { const m = x && gone[x.key + ':' + x.rid]; return m && !x.done ? Object.assign({}, x, { mark: Object.assign({ why: goneWhy(m) }, m) }) : x; }), offers, devices, flags: arr(st.flags).slice(-20), checkedAt: st.checkedAt || '' });
      }
      return J(headers, 400, { ok: false, error: 'Unknown request.' });
    }
    if (event.httpMethod !== 'POST') return J(headers, 405, { error: 'POST only' });
    let raw = s(event.body);
    if (event.isBase64Encoded) { try { raw = Buffer.from(raw, 'base64').toString('utf8'); } catch (e) { return J(headers, 400, { error: 'Bad body' }); } }
    const size = Buffer.byteLength(raw, 'utf8');
    if (size > MAX_OFFER) return J(headers, 413, { error: 'Too big' });
    let b; try { b = JSON.parse(raw); } catch (e) { return J(headers, 400, { error: 'Invalid JSON' }); }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return J(headers, 400, { error: 'Invalid body' });
    if (b.op !== 'offer' && size > MAX_BYTES) return J(headers, 413, { error: 'Too big (4 KB at most)' });
    const dev = s(b.dev);
    if (b.op === 'status' || b.op === 'digest' || b.op === 'offer') {
      if (!okDev(dev)) return J(headers, 400, { error: 'Bad device id' });
      const m = arr(MEM.get(dev)).filter(t => now - t < 30e3); if (m.length >= 8) return J(headers, 429, { error: 'Too soon' });
      m.push(now); MEM.set(dev, m); if (MEM.size > 5000) MEM.clear();
    }
    if (b.op === 'status') { const out = await status(b, now); return J(headers, out.code, out.body); }
    if (b.op === 'digest') {
      const a = await staff(event); if (!a.who) return J(headers, a.code, a.body);
      const lists = {};
      Object.keys(obj(b.lists)).slice(0, 60).forEach(k => { const x = obj(b.lists[k]); if (okKey(k) && isFinite(+x.n)) lists[k] = { n: Math.max(0, Math.floor(+x.n)), live: Math.max(0, Math.floor(+x.live || 0)), h: s(x.h).replace(/[^0-9a-z:]/gi, '').slice(0, 40) }; });
      const st = C.cleanStatus({ role: b.role, kind: b.kind });
      await kvPut(PRE_DIG + devKey(dev), { dk: devKey(dev), at: new Date(now).toISOString(), role: st.role, kind: st.kind, lists });
      return J(headers, 200, { ok: true });
    }
    if (b.op === 'ask') {
      const a = await admin(event); if (!a.who) return J(headers, a.code, a.body);
      if (!okKey(b.key) || (b.rid && !okRid(b.rid))) return J(headers, 400, { ok: false, error: 'Pick a list (and a record id, if any).' });
      const ask = { id: 'A' + hash(b.key + '|' + s(b.rid) + '|' + now).slice(0, 12), key: s(b.key), rid: s(b.rid || ''), at: new Date(now).toISOString(), by: low(a.who.email) };
      const w = await kvCas(STATE, cur => { const v = obj(cur); v.asks = arr(v.asks).concat([ask]).slice(-200); return v; });
      if (!w.ok) return J(headers, 502, { ok: false, error: 'Could not save' });
      return J(headers, 200, { ok: true, ask });
    }
    if (b.op === 'offer') {
      const a = await staff(event); if (!a.who) return J(headers, a.code, a.body);
      const ask = (await asksOpen(now)).find(x => x.id === s(b.ask));
      if (!ask) return J(headers, 404, { ok: false, error: 'That request is closed.' });
      const st = C.cleanStatus({ role: b.role, kind: b.kind });
      const off = { ask: ask.id, key: ask.key, rid: ask.rid, dk: devKey(dev), role: st.role, kind: st.kind, at: new Date(now).toISOString() };
      if (ask.rid) {
        const rec = cleanRec(b.rec);
        if (!rec || C.idOf(rec) !== ask.rid) return J(headers, 400, { ok: false, error: 'Not the record asked for.' });
        off.rec = rec;
      } else {
        off.ids = arr(b.ids).slice(0, MAX_IDS).filter(x => Array.isArray(x) && okRid(x[0])).map(x => [s(x[0]), s(x[1]).replace(/[^0-9a-z:]/gi, '').slice(0, 40), x[2] ? 1 : 0]);
      }
      await kvPut(PRE_OFF + ask.id + '_' + off.dk, off);
      return J(headers, 200, { ok: true });
    }
    if (b.op === 'restored') {
      const a = await admin(event); if (!a.who) return J(headers, a.code, a.body);
      /* patch LSDEAD: a merged / archived sub is not brought back here; check: true = only asks, before the page changes anything */
      { const v0 = obj((await kvRead(STATE)).value), a0 = arr(v0.asks).find(x => x && x.id === s(b.ask)), rid0 = s(b.rid || (a0 && a0.rid));
        const why = a0 && okRid(rid0) ? goneWhy((await goneMarks([{ key: a0.key, rid: rid0 }]))[a0.key + ':' + rid0]) : '';
        if (why) return J(headers, 409, { ok: false, error: why });
        if (b.check === true) return J(headers, a0 ? 200 : 404, a0 ? { ok: true, check: true } : { ok: false, error: 'That request is closed.' }); }
      let rest = null;
      const w = await kvCas(STATE, cur => { const v = obj(cur); let hit = false; v.asks = arr(v.asks).map(x => { if (x && x.id === s(b.ask)) { hit = true; return Object.assign({}, x, { done: new Date(now).toISOString(), doneBy: low(a.who.email), restored: okRid(b.rid) ? s(b.rid) : '' }); } return x; });
        const ask = arr(v.asks).find(x => x && x.id === s(b.ask));
        if (hit && ask && ask.key && okRid(b.rid) && (!ask.rid || ask.rid === s(b.rid))) { rest = { key: ask.key, rid: s(b.rid), at: new Date(now).toISOString(), by: low(a.who.email) }; v.restores = restoresOf(v, now).concat([rest]).slice(-500); }
        return hit ? v : undefined; });
      let lift = { ok: true, lifted: [] };
      if (w.ok && rest) { try { lift = await liftCloud([rest]); } catch (e) { lift = { ok: false, lifted: [] }; } }
      return J(headers, w.ok ? 200 : 502, { ok: !!w.ok, lifted: lift.lifted, restore: rest });
    }
    return J(headers, 400, { ok: false, error: 'Unknown request.' });
  } catch (e) { return J(headers, 500, { ok: false, error: 'Something went wrong: ' + clip(e && e.message, 100) }); }
};
exports._test = { D, MEM, copies, COPY_LISTS, notify, decide, devKey, originOk, kvRead, kvCas, kvList, kvPut, liftCloud, goneMarks, restoresOf, LIMITS: { COPY_MS, MAX_BYTES, MAX_OFFER, DEV_DAY } };
