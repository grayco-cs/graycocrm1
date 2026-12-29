// netlify/functions/adp.js — patch ADPPAY: payroll is handed off to ADP (owner 12/4: "adp runs our payroll … we need direct
// deposit info on the employees so that info can be shared to ADP too").
//
// Two jobs, both server-side only:
//   1. DIRECT DEPOSIT (bank name, routing #, account #, checking / savings, optional split) per employee.
//      · Kept ONLY in the table gc_payroll_bank (docs/adp-direct-deposit.sql: Row Level Security on, NO rules → no browser,
//        not even an admin's, can read it; only this function, with the service key). Never in gc_kv, never in a browser's
//        storage.
//      · The routing and account numbers are encrypted at rest (AES-256-GCM) with the key in the Netlify variable
//        PAYROLL_ENC_KEY. Without that variable, the service key or the table, nothing is saved: the answer is
//        "the server isn't set up for bank info yet" — there is no fallback store.
//      · Who: the payroll permission — an admin / owner, or a staff member with gc_staff.payroll (the office, who enters the
//        info: there is no employee self-service screen for bank details). Everyone sees them MASKED (••••1234). Showing the
//        full numbers ("reveal") and putting them in an ADP export file are admin / owner only, and every one is logged.
//      · Every save / reveal / export is logged: who, when, which employee, last 4 digits only. Old versions are archived
//        (still encrypted), never deleted.
//   2. THE ADP API (later). ADP's API is not "an API key": it needs an ADP Marketplace / partner connection — a client ID,
//      a client secret and a mutual-TLS certificate + private key, issued through ADP. They are read ONLY from the Netlify
//      variables ADP_CLIENT_ID, ADP_CLIENT_SECRET, ADP_CERT, ADP_KEY. Missing → "ADP not connected yet — use the export file".
//
//   POST { op:'status' }                                  any staff: what is set up (never a value)
//   POST { op:'bankList' }                                payroll: every employee's deposit info, masked
//   POST { op:'bankSave', empKey, name, bankName, routing, account, type, splitMode, splitValue }   payroll
//   POST { op:'bankReveal', empKey }                      admin / owner: the full numbers for one employee (logged)
//   POST { op:'bankExport', empKeys:[…] }                 admin / owner: full numbers for the ADP file (logged)
//   POST { op:'audit' }                                   payroll: the change / reveal log (last 4 only)
//   POST { op:'apiTest' } / { op:'apiSubmit', batch }     admin / owner: the ADP API (only once connected)
'use strict';
require('./_lib/pause').install();   /* data-entry mode: every outbound send is checked here first */
const crypto = require('crypto');
const https = require('https');
const SR = require('./_lib/staff-role.js');

const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
const TABLE = 'gc_payroll_bank';
const NOT_READY = "The server isn't set up for bank info yet. Nothing was saved.";
const NOT_CONNECTED = 'ADP not connected yet — use the export file.';

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function digits(v){ return s(v).replace(/[^0-9]/g, ''); }
function last4(v){ const d = digits(v); return d.length >= 4 ? d.slice(-4) : ''; }
function mask(l4){ return l4 ? '••••' + l4 : ''; }
function sbUrl(){ return (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function svcHeaders(extra){ const k = svcKey(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }

function gcHeader(event, name){
  const h = (event && event.headers) || {};
  const k = Object.keys(h).find(function(x){ return x.toLowerCase() === name; });
  return k ? String(h[k] == null ? '' : h[k]) : '';
}
function gcCors(event){
  const allowed = (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',').map(function(x){ return x.trim().replace(/\/$/, ''); }).filter(Boolean);
  const origin = gcHeader(event, 'origin').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], 'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
}
/* The GrayCo staff check: the Supabase sign-in token must belong to active staff (gc_staff). */
async function staffAuth(event){
  const m = /^Bearer\s+(\S+)$/i.exec(gcHeader(event, 'authorization').trim());
  if (!m) return { ok: false, statusCode: 401, error: 'Sign in to the GrayCo CRM first (no sign-in token was sent).' };
  const apikey = process.env.SUPABASE_ANON_KEY || svcKey();
  if (!apikey) return { ok: false, statusCode: 500, error: 'The server is missing its database settings.' };
  let user = null;
  try {
    const r = await fetch(sbUrl() + '/auth/v1/user', { headers: { apikey: apikey, Authorization: 'Bearer ' + m[1] } });
    if (r.ok) user = await r.json();
  } catch (e) { return { ok: false, statusCode: 503, error: 'Could not reach the sign-in service. Try again.' }; }
  const email = low(user && user.email);
  if (!email) return { ok: false, statusCode: 401, error: 'Your sign-in has expired. Sign in again.' };
  if (!svcKey()) return { ok: false, statusCode: 500, error: 'SUPABASE_SERVICE_KEY is not set on Netlify.' };
  let row = null;
  try {
    const r = await fetch(sbUrl() + '/rest/v1/gc_staff?select=email,name,role,active,payroll&email=eq.' + encodeURIComponent(email), { headers: svcHeaders() });
    if (!r.ok) return { ok: false, statusCode: 503, error: 'Could not read the staff list. Try again.' };
    const rows = await r.json(); row = Array.isArray(rows) && rows[0];
  } catch (e) { return { ok: false, statusCode: 503, error: 'Could not read the staff list. Try again.' }; }
  if (!row || row.active === false) return { ok: false, statusCode: 403, error: 'This account is not on the GrayCo staff list.' };
  return { ok: true, email: email, role: low(row.role || 'staff'), name: s(row.name), payrollFlag: row.payroll === true, active: row.active };
}

/* ── who may do what (by role, never by name) ── */
function isAdmin(who){ return SR.isAdmin(who); }
function canPayroll(who){ return isAdmin(who) || (!!who && who.ok !== false && who.active !== false && who.payrollFlag === true); }

/* ── the encryption key (PAYROLL_ENC_KEY): 32 bytes as base64 or hex, or a pass-phrase of 32+ characters ── */
function encKey(){
  const raw = s(process.env.PAYROLL_ENC_KEY);
  if (!raw) return null;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex');
  if (/^[A-Za-z0-9+/]{43}=?$/.test(raw)) { const b = Buffer.from(raw, 'base64'); if (b.length === 32) return b; }
  if (raw.length >= 32) return crypto.scryptSync(raw, 'grayco-payroll-bank-v1', 32);
  return null;   /* too short to be safe: treated as not set */
}
function keyId(k){ return crypto.createHash('sha256').update(k).digest('hex').slice(0, 8); }
function encrypt(obj, k){
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return { v: 1, alg: 'AES-256-GCM', kid: keyId(k), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), ct: ct.toString('base64') };
}
function decrypt(enc, k){
  if (!enc || enc.v !== 1) throw new Error('unknown format');
  if (enc.kid && enc.kid !== keyId(k)) throw new Error('This was saved with a different PAYROLL_ENC_KEY. Put the old key back, or enter the account again.');
  const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(enc.iv, 'base64'));
  d.setAuthTag(Buffer.from(enc.tag, 'base64'));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(enc.ct, 'base64')), d.final()]).toString('utf8'));
}

/* ── checks on what is typed ── */
function abaOk(r){
  if (!/^\d{9}$/.test(r)) return false;
  const d = r.split('').map(Number);
  return (3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8])) % 10 === 0;
}
function cleanSplit(mode, value){
  mode = low(mode);
  if (mode !== 'amount' && mode !== 'percent') return { mode: 'full', value: 0 };
  const v = Math.round(parseFloat(value) * 100) / 100;
  if (!(v > 0) || (mode === 'percent' && v > 100)) return null;
  return { mode: mode, value: v };
}

/* ── the service-only table ── */
const D = {   /* swapped by the tests */
  async tableGet(key){
    const r = await fetch(sbUrl() + '/rest/v1/' + TABLE + '?select=key,value,updated_at&key=eq.' + encodeURIComponent(key), { headers: svcHeaders() });
    if (!r.ok) throw Object.assign(new Error('read ' + r.status), { status: r.status });
    const rows = await r.json(); return rows && rows[0] ? rows[0].value : null;
  },
  async tableList(prefix){
    const r = await fetch(sbUrl() + '/rest/v1/' + TABLE + '?select=key,value&key=like.' + encodeURIComponent(prefix + '*'), { headers: svcHeaders() });
    if (!r.ok) throw Object.assign(new Error('read ' + r.status), { status: r.status });
    const rows = await r.json(); return Array.isArray(rows) ? rows : [];
  },
  async tablePut(key, value){
    const r = await fetch(sbUrl() + '/rest/v1/' + TABLE + '?on_conflict=key', { method: 'POST',
      headers: svcHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ key: key, value: value, updated_at: new Date().toISOString() }) });
    if (!r.ok) throw Object.assign(new Error('write ' + r.status), { status: r.status });
  },
  async tableExists(){
    try {
      const r = await fetch(sbUrl() + '/rest/v1/' + TABLE + '?select=key&limit=1', { headers: svcHeaders() });
      return r.ok;
    } catch (e) { return false; }
  },
  now(){ return new Date().toISOString(); },
  https: https
};

async function bankReady(){
  const missing = [];
  if (!svcKey()) missing.push('SUPABASE_SERVICE_KEY');
  if (!encKey()) missing.push('PAYROLL_ENC_KEY');
  if (missing.length) return { ready: false, missing: missing, reason: NOT_READY };
  if (!(await D.tableExists())) return { ready: false, missing: [], table: false, reason: NOT_READY + ' (Run docs/adp-direct-deposit.sql in Supabase.)' };
  return { ready: true, missing: [] };
}
function apiState(){
  const missing = ['ADP_CLIENT_ID', 'ADP_CLIENT_SECRET', 'ADP_CERT', 'ADP_KEY'].filter(function(n){ return !s(process.env[n]); });
  return { connected: missing.length === 0, missing: missing, message: missing.length ? NOT_CONNECTED : 'ADP connected.' };
}

function acctKey(empKey){ return 'acct:' + s(empKey).slice(0, 120); }
function publicView(rec){
  return { empKey: rec.empKey, name: rec.name, bankName: rec.bankName, type: rec.type,
    routingMasked: mask(rec.routingLast4), acctMasked: mask(rec.acctLast4), routingLast4: rec.routingLast4, acctLast4: rec.acctLast4,
    split: rec.split || { mode: 'full', value: 0 }, updatedAt: rec.updatedAt, updatedBy: rec.updatedBy, versions: (rec.history || []).length + 1 };
}
async function audit(who, action, rec, extra){
  const at = D.now(), k = 'audit:' + at.slice(0, 7);
  let list = []; try { const v = await D.tableGet(k); if (Array.isArray(v)) list = v; } catch (e) {}
  list.push(Object.assign({ at: at, by: who.email, action: action, empKey: rec ? rec.empKey : '', name: rec ? rec.name : '',
    acctLast4: rec ? rec.acctLast4 : '', routingLast4: rec ? rec.routingLast4 : '' }, extra || {}));
  await D.tablePut(k, list);
}

async function op(who, body){
  const o = s(body.op);
  const R = function(code, out){ return { code: code, out: out }; };

  /* patch PAYREVIEW: the server's payroll drafts (service-only store) — payroll staff only; gross pay and hours, never bank data */
  if (o === 'payDrafts') {
    if (!canPayroll(who)) return R(403, { ok: false, error: 'Payroll is for admins and the payroll office.' });
    let list = []; try { list = await require('./_lib/payreview-srv.js').drafts(); } catch (e) { return R(200, { ok: false, error: 'Could not read the server drafts — try again.' }); }
    let week = null; try { week = await require('./_lib/payweek.js').view(); } catch (e) {}   /* patch PAYWEEKLY */
    return R(200, { ok: true, drafts: list, week: week });
  }
  if (o === 'payDraftApplied') {
    if (!canPayroll(who)) return R(403, { ok: false, error: 'Payroll is for admins and the payroll office.' });
    let hit = false; try { hit = await require('./_lib/payreview-srv.js').markApplied(s(body.draftId).slice(0, 80), { by: who.email, runId: s(body.runId).slice(0, 80) }); } catch (e) {}
    return R(200, { ok: true, marked: hit });
  }
  if (o === 'status') {
    const b = await bankReady();
    return R(200, { ok: true, bank: { ready: b.ready, missing: b.missing, reason: b.reason || '' }, api: apiState(),
      canPayroll: canPayroll(who), canReveal: isAdmin(who), selfService: false });
  }

  if (o === 'apiTest' || o === 'apiSubmit') {
    if (!isAdmin(who)) return R(403, { ok: false, error: 'Only an admin or owner can use the ADP connection.' });
    const a = apiState();
    if (!a.connected) return R(409, { ok: false, connected: false, error: NOT_CONNECTED, missing: a.missing });
    try {
      const tok = await adpToken();
      if (o === 'apiTest') return R(200, { ok: true, connected: true, message: 'ADP accepted the connection.' });
      const res = await adpPayData(tok, body.batch);
      await audit(who, 'api-submit', null, { rows: Array.isArray(body.batch && body.batch.rows) ? body.batch.rows.length : 0, status: res.status });
      return R(res.ok ? 200 : 502, { ok: res.ok, status: res.status, error: res.ok ? '' : 'ADP answered ' + res.status + '. Use the export file this time.' });
    } catch (e) { return R(502, { ok: false, error: 'Could not reach ADP (' + s(e && e.message).slice(0, 120) + '). Use the export file this time.' }); }
  }

  if (!canPayroll(who)) return R(403, { ok: false, error: 'Direct deposit info is for payroll (an admin, owner or the office) only.' });
  const ready = await bankReady();
  if (!ready.ready) return R(503, { ok: false, notReady: true, error: ready.reason, missing: ready.missing });
  const k = encKey();

  if (o === 'bankList') {
    const rows = await D.tableList('acct:');
    return R(200, { ok: true, accounts: rows.map(function(r){ return publicView(r.value || {}); }).filter(function(x){ return x.empKey; }) });
  }

  if (o === 'audit') {
    const rows = await D.tableList('audit:');
    let all = []; rows.forEach(function(r){ if (Array.isArray(r.value)) all = all.concat(r.value); });
    all.sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); });
    return R(200, { ok: true, log: all.slice(0, 300) });
  }

  if (o === 'bankSave') {
    const empKey = s(body.empKey).slice(0, 120);
    if (!empKey) return R(400, { ok: false, error: 'Pick the employee.' });
    const prev = await D.tableGet(acctKey(empKey));
    const routing = digits(body.routing), account = digits(body.account);
    const type = low(body.type) === 'savings' ? 'savings' : 'checking';
    const split = cleanSplit(body.splitMode, body.splitValue);
    if (!split) return R(400, { ok: false, error: 'The split must be an amount over $0, or a percent from 1 to 100.' });
    const newNumbers = !!(routing || account);
    if (newNumbers || !prev) {
      if (!abaOk(routing)) return R(400, { ok: false, error: 'The routing number must be 9 digits and a real bank routing number.' });
      if (!/^\d{4,17}$/.test(account)) return R(400, { ok: false, error: 'The account number must be 4 to 17 digits.' });
    }
    const rec = {
      empKey: empKey, name: s(body.name).slice(0, 120) || (prev && prev.name) || '', bankName: s(body.bankName).slice(0, 80),
      type: type, split: split,
      enc: newNumbers ? encrypt({ routing: routing, account: account }, k) : prev.enc,
      routingLast4: newNumbers ? last4(routing) : prev.routingLast4, acctLast4: newNumbers ? last4(account) : prev.acctLast4,
      updatedAt: D.now(), updatedBy: who.email,
      history: (prev && Array.isArray(prev.history)) ? prev.history.slice() : []
    };
    if (prev) rec.history.push({ at: prev.updatedAt, by: prev.updatedBy, bankName: prev.bankName, type: prev.type, split: prev.split,
      enc: prev.enc, routingLast4: prev.routingLast4, acctLast4: prev.acctLast4, archivedAt: rec.updatedAt });   /* archived, never deleted */
    await D.tablePut(acctKey(empKey), rec);
    await audit(who, prev ? 'change' : 'add', rec, { numbersChanged: newNumbers, prevAcctLast4: prev ? prev.acctLast4 : '' });
    return R(200, { ok: true, account: publicView(rec) });
  }

  if (o === 'bankReveal' || o === 'bankExport') {
    if (!isAdmin(who)) return R(403, { ok: false, error: 'Only an admin or owner can see full bank numbers.' });
    const keys = o === 'bankReveal' ? [s(body.empKey)] : (Array.isArray(body.empKeys) ? body.empKeys.map(s) : []);
    if (!keys.length || keys.length > 200 || keys.some(function(x){ return !x; })) return R(400, { ok: false, error: 'Pick the employee(s).' });
    const out = [];
    for (const ek of keys) {
      const rec = await D.tableGet(acctKey(ek));
      if (!rec || !rec.enc) { if (o === 'bankReveal') return R(404, { ok: false, error: 'No direct deposit info on file.' }); continue; }
      let n; try { n = decrypt(rec.enc, k); } catch (e) { return R(500, { ok: false, error: s(e && e.message) || 'Could not unlock the bank info.' }); }
      await audit(who, o === 'bankReveal' ? 'reveal' : 'export', rec);
      out.push({ empKey: rec.empKey, name: rec.name, bankName: rec.bankName, type: rec.type, split: rec.split, routing: n.routing, account: n.account });
    }
    return R(200, o === 'bankReveal' ? Object.assign({ ok: true }, out[0]) : { ok: true, accounts: out });
  }

  return R(400, { ok: false, error: 'Unknown request.' });
}

/* ── ADP API (stub until ADP issues the connection) ──
   Token: OAuth2 client-credentials at accounts.adp.com over mutual TLS (the certificate ADP signs for GrayCo).
   Pay data: ADP Workforce Now "Payroll Data Input" (pay-data-input.modify). ADP confirms the exact product endpoint and
   the payload when they set up the connection; this sends the same rows as the export file. */
function pem(v){ v = s(v); if (!v) return ''; if (!/-----BEGIN/.test(v)) { try { v = Buffer.from(v, 'base64').toString('utf8'); } catch (e) {} } return v.replace(/\\n/g, '\n'); }
function adpRequest(url, method, headers, body){
  return new Promise(function(resolve, reject){
    const u = new URL(url);
    const req = D.https.request({ hostname: u.hostname, path: u.pathname + u.search, method: method, headers: headers,
      cert: pem(process.env.ADP_CERT), key: pem(process.env.ADP_KEY), timeout: 20000 }, function(res){
      let t = ''; res.on('data', function(c){ t += c; }); res.on('end', function(){ resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, text: t }); });
    });
    req.on('error', reject); req.on('timeout', function(){ req.destroy(new Error('timed out')); });
    if (body) req.write(body);
    req.end();
  });
}
async function adpToken(){
  const basic = Buffer.from(s(process.env.ADP_CLIENT_ID) + ':' + s(process.env.ADP_CLIENT_SECRET)).toString('base64');
  const r = await adpRequest((process.env.ADP_TOKEN_URL || 'https://accounts.adp.com/auth/oauth/v2/token') + '?grant_type=client_credentials', 'POST',
    { Authorization: 'Basic ' + basic, 'Content-Type': 'application/x-www-form-urlencoded' }, 'grant_type=client_credentials');
  if (!r.ok) throw new Error('ADP refused the sign-in (' + r.status + ')');
  let j = {}; try { j = JSON.parse(r.text); } catch (e) {}
  if (!j.access_token) throw new Error('ADP sent no access token');
  return j.access_token;
}
async function adpPayData(token, batch){
  batch = batch || {};
  const rows = Array.isArray(batch.rows) ? batch.rows.slice(0, 500) : [];
  const payload = { events: [{ data: { transform: { payDataInput: {
    payrollGroupCode: { codeValue: s(batch.coCode) }, payrollProcessingJobID: s(batch.batchId),
    payeePayInputs: rows.map(function(x){ return { associateOID: s(x.associateOID), payrollFileNumber: s(x.fileNo),
      payInputs: (Array.isArray(x.lines) ? x.lines : []).map(function(L){ return { earningInputs: [{ earningCode: { codeValue: s(L.code) },
        rateValue: L.hours != null ? undefined : undefined, numberOfHours: L.hours != null ? Number(L.hours) : undefined,
        earningAmount: L.amount != null ? { amountValue: Number(L.amount) } : undefined }] }; }) }; })
  } } } }] };
  return adpRequest((process.env.ADP_API_URL || 'https://api.adp.com') + '/events/payroll/v1/pay-data-input.modify', 'POST',
    { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, JSON.stringify(payload));
}

exports.handler = async function(event){
  event = event || {};
  const headers = Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, gcCors(event));
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'POST only.' }) };
  const who = await exports._auth(event);
  if (!who.ok) return { statusCode: who.statusCode, headers, body: JSON.stringify({ ok: false, error: who.error }) };
  let body = {}; try { body = JSON.parse(event.body || '{}'); } catch (e) { return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'Bad request.' }) }; }
  try {
    const r = await op(who, body || {});
    return { statusCode: r.code, headers, body: JSON.stringify(r.out) };
  } catch (e) {
    /* never echo the request (it may hold bank numbers) */
    return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'The server could not finish that. Nothing secret was logged.' }) };
  }
};
exports._auth = staffAuth;
exports._D = D;
exports._core = { op, encrypt, decrypt, encKey, keyId, abaOk, cleanSplit, canPayroll, isAdmin, bankReady, apiState, publicView, NOT_READY, NOT_CONNECTED };
