// netlify/functions/localsafe-scheduled.js — patch LOCALSAFE: the nightly cross-check (a server schedule — no browser timer).
// Each device reports, when it opens the CRM, how many records it holds per shared list (+ a hash of the ids) — localsafe.js op 'digest'.
// Here, once a night: the cloud's own count of each list against the devices that reported in the last 3 days. When MOST devices (and at
// least two) hold noticeably more records than the cloud (a mass deletion, a list overwritten by an old copy) the admins get
//   "🧩 Jobs list: cloud has 360, 4 devices have 375 — check"   (🔔 For you + push, like localsafe.js; once per list per day).
// Nothing is restored here — an admin compares and taps Restore in ⚙ Admin settings → 🧩 Restore from team devices.
'use strict';
require('./_lib/pause').install();
const C = require('../../localsafe-core.js');
const L = require('./localsafe.js');
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
function s(v){ return v == null ? '' : String(v); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function sbUrl(){ return s(process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function H(){ const k = svcKey(); return { apikey: k, Authorization: 'Bearer ' + k }; }
const D = L._test.D;

/* how many records the cloud's copy of one shared list has; null = cannot be told, undefined = the cloud has no such list */
async function cloudCount(key, gone){
  /* patch QUIETCRM: photos and documents are kept one record each (gc_kv "doc:<id>"), not in the list — "cloud has 61, 4 devices have 2745"
     (12/18) was this count reading only the old list, nothing was missing */
  if (key === 'projectDocs') {
    const h = await D.fetch(sbUrl() + '/rest/v1/gc_kv?select=key&key=like.' + encodeURIComponent('doc:') + '*&limit=1', { headers: Object.assign({ Prefer: 'count=exact' }, H()) });
    const n = h && h.ok && h.headers && h.headers.get ? /\/(\d+)$/.exec(s(h.headers.get('content-range'))) : null;
    return n ? +n[1] : null;
  }
  /* patch LISTCOUNT (12/24: "subs: cloud has less" counted from old pieces while a newer one row was the list): of the one row and its pieces only the NEWER copy counts,
     as for every server reader, and its records are counted, never the size written on the pieces: each id once, and none that has a delete mark but still lies in it (nobody
     sees it, and the mark is taken off the devices' number; else as many lost ones would stay unnoticed). (The page itself joins both copies: a record only in the older one
     shows on screens, the servers do not have it, and it counts as missing here.) Not whole, not readable, or saved just while we looked: null */
  const get = async q => { const r = await D.fetch(sbUrl() + '/rest/v1/gc_kv?' + q, { headers: H() }); if (!r || !r.ok) throw new Error('read ' + (r && r.status)); return arr(await r.json())[0] || null; };
  const at = async k => { const x = await get('select=updated_at&key=eq.' + encodeURIComponent(k)); return x ? s(x.updated_at) : ''; }, us = require('./_lib/kvlist.js').micros;
  for (let t = 0; t < 2; t++) try {
    const one = await at(key), man = await at(key + '__manifest'); if (!one && !man) return undefined;   /* no such list in the cloud */
    let l = null;
    if (man && !(one && us(one) > us(man)) && obj((await get('select=value&key=eq.' + encodeURIComponent(key + '__manifest')) || {}).value).chunked) l = await require('./_lib/kvpieces.js').list(key, D.fetch);
    else if (one) { l = (await get('select=value&key=eq.' + encodeURIComponent(key)) || {}).value; if (typeof l === 'string') { try { l = JSON.parse(l); } catch (e) { l = null; } } }
    if (await at(key) !== one || await at(key + '__manifest') !== man) continue;   /* saved meanwhile: once more */
    return Array.isArray(l) ? new Set(l.map(x => s(C.idOf(x))).filter(id => id && !(gone && gone.has(id)))).size : null;
  } catch (e) { return null; }
  return null;
}

/* patch LSDEAD (12/24: "subs: 6–50 less in the cloud" after a day of merges): a sub that was merged, archived or deleted leaves the cloud's list at once
   and gets a delete mark; a device that reported before that still counted it. What was marked AFTER a device's report is taken off that report's count.
   A report is only a number, so this is not exact: a record made AND deleted after the report was never in it. When its id says so (many carry the time they
   were made) it is not taken off; else as many truly missing ones go unflagged until that device's next report. A mark later than now comes from a wrong clock:
   it would be taken off every report until that day, so it does not count (one flag too many instead).
   → { list: [{ at, born }, …] } */
const AHEAD = 10 * 60e3;
function markAt(v){ if (v && typeof v === 'object') v = v.at || v.deletedAt || ''; if (typeof v === 'string' && /^\d{12,14}$/.test(v)) v = +v; return typeof v === 'number' ? v : Date.parse(s(v)); }
function bornAt(id){ const x = /(?:^|\D)(1[5-9]\d{11})(?:\D|$)/.exec(id); return x ? +x[1] : 0; }
async function deadTimes(now){
  const m = obj((await L._test.kvRead('gc_tombstones', 'gc_kv')).value), by = {}, gone = {};
  Object.keys(m).forEach(k => {
    const i = k.indexOf(':'), t = markAt(m[k]); if (i > 0 && m[k]) { const l = k.slice(0, i) === 'invoices' ? 'invs' : k.slice(0, i); (gone[l] = gone[l] || new Set()).add(k.slice(i + 1)); }
    if (i < 1 || !isFinite(t) || t > now + AHEAD) return;
    const list = k.slice(0, i) === 'invoices' ? 'invs' : k.slice(0, i); (by[list] = by[list] || {})[k.slice(i + 1)] = { at: t, born: bornAt(k.slice(i + 1)) };
  });
  Object.keys(by).forEach(k => { by[k] = Object.keys(by[k]).map(id => by[k][id]); });
  Object.defineProperty(by, 'gone', { value: gone });   /* every marked id, whatever its time */
  return by;
}
function lessDead(r, dead){
  const at = Date.parse(s(r.at)), lists = {};
  Object.keys(obj(r.lists)).forEach(k => { const x = r.lists[k], n = arr(dead[k === 'invoices' ? 'invs' : k]).filter(d => d.at > at && !(d.born > at)).length; lists[k] = n && x ? Object.assign({}, x, { n: Math.max(0, +x.n - n) }) : x; });
  return Object.assign({}, r, { lists });
}

const CORE = /^(projects|estimates|invs|schedule|cos|expenses|subs|vendors|customers|leads)$/;   /* lists the CRM always keeps in the cloud under this name */
/* what the devices have and the cloud does not, now. only: just these lists. Only reads → { flags, reps, cloud, marked: were the delete marks readable } */
async function find(now, only, first){
  const reps = (await L._test.kvList('gc_ls_dig_', new Date(now - 3 * 864e5).toISOString())).map(x => Object.assign({ dev: x.value.dk }, x.value));
  const keys = {}; reps.forEach(r => Object.keys(obj(r.lists)).forEach(k => { if (/^[A-Za-z0-9_]{1,40}$/.test(k) && (!only || only.indexOf(k) > -1)) keys[k] = 1; }));
  let dead = null; try { dead = await deadTimes(now); } catch (e) { dead = null; }   /* not readable: compared as it is (a flag too many) */
  const cloud = {}, gone = (dead && dead.gone) || {};
  /* the lists are read whole, some in pieces: four at a time, and what is not known by the end is not known (a scheduled job is cut off at 30 s, and then it says nothing at all) */
  const todo = Object.keys(keys).sort((a, b) => (arr(first).indexOf(b) > -1) - (arr(first).indexOf(a) > -1)), unsure = [], end = Date.now() + exports._test.LIMITS.MS;
  await Promise.all([0, 1, 2, 3].map(async () => { for (let k; (k = todo.shift());) { let tm = 0, n = null; const left = end - Date.now();
    if (left > 0) { try { n = await Promise.race([cloudCount(k, gone[k === 'invoices' ? 'invs' : k]), new Promise(r => { tm = setTimeout(r, left, null); })]); } catch (e) { n = null; } clearTimeout(tm); }
    if (n === undefined && CORE.test(k)) n = 0;   /* the whole list is gone from the cloud: the biggest loss there is */
    if (n != null) cloud[k] = { n }; else if (n === null) unsure.push(k); } }));
  return { flags: C.crossCheck(cloud, dead ? reps.map(r => lessDead(r, dead)) : reps, { now }), reps, cloud, unsure, marked: !!dead };
}
async function run(){
  const now = D.now(), today = new Date(now).toISOString().slice(0, 10); let first = []; try { first = Object.keys(obj(obj((await L._test.kvRead('gc_ls_state', 'gc_admin_kv')).value).unsure)); } catch (e) { first = []; }   /* not counted last night: these first */
  const { flags, reps, cloud, unsure } = await find(now, null, first);
  const send = [];
  await L._test.kvCas('gc_ls_state', cur => {
    const v = obj(cur); v.flagged = obj(v.flagged); send.length = 0;
    flags.forEach(f => { if (v.flagged[f.key] !== today) { v.flagged[f.key] = today; send.push(f); } });
    v.flags = arr(v.flags).concat(flags.map(f => Object.assign({ at: new Date(now).toISOString() }, f))).slice(-60);
    /* a list that could not be counted (its pieces are not one set, a broken text): how many nights in a row. No message; it shows in the open answer (GET ?digest=1 uncounted) */
    const was = obj(v.unsure), nx = {}; unsure.forEach(k => { const o = obj(was[k]); nx[k] = { n: o.day === today ? +o.n || 1 : (+o.n || 0) + 1, day: today }; });
    v.unsure = nx;
    v.checkedAt = new Date(now).toISOString();
    return v;
  });
  const told = [];
  for (const f of send) { try { const r = await L._test.notify(f.msg, { id: 'xc|' + f.key + '|' + today, title: '🧩 List check' }); told.push({ key: f.key, to: arr(r.to).length }); } catch (e) {} }
  return { devices: reps.length, lists: Object.keys(cloud).length, unsure, flags, told };
}

exports.handler = async function(){
  try {
    if (!svcKey()) return { statusCode: 500, body: JSON.stringify({ error: 'SUPABASE_SERVICE_KEY is not set on Netlify.' }) };
    const out = await run();
    return { statusCode: 200, body: JSON.stringify(Object.assign({ ok: true }, out)) };
  } catch (e) { return { statusCode: 500, body: JSON.stringify({ ok: false, error: s(e && e.message).slice(0, 120) }) }; }
};
exports._test = { run, find, cloudCount, D, LIMITS: { MS: 20000 } };
