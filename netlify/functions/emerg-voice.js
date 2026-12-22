// netlify/functions/emerg-voice.js — patch PMTEXTONLY (owner 12/18): the emergency chain's automated VOICE calls (TwiML + status callbacks).
// Twilio calls this (the Url / StatusCallback smsalert.emergCall gives it): ?op=call | key | status &t=<signed lead|person token>&s=<step>&n=<1|2>.
// Every request must carry a valid X-Twilio-Signature (HMAC-SHA1 with TWILIO_AUTH_TOKEN over the URL + the sorted POST fields) — else 403.
// The token is HMAC-signed too, and the person must be on that step of that lead's chain (_lib/emergladder.js voice()); no customer number is
// ever spoken (only <Dial><Number> carries it). Never prints a secret, a phone or a name.
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function env(k){ return s(process.env[k]); }
function site(){ return (env('CRM_URL') || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function params(event){
  let raw = event.body || ''; if (event.isBase64Encoded) raw = Buffer.from(raw, 'base64').toString('utf8');
  const out = {}; new URLSearchParams(raw).forEach((v, k) => { out[k] = v; }); return out;
}
function header(event, name){ const h = event.headers || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? s(h[k]) : ''; }
function sigFor(url, p, token){ return crypto.createHmac('sha1', token).update(Buffer.from(url + Object.keys(p).sort().map(k => k + p[k]).join(''), 'utf8')).digest('base64'); }
function signed(event, p){
  const got = header(event, 'x-twilio-signature'), token = env('TWILIO_AUTH_TOKEN'); if (!got || !token) return false;
  const qs = event.queryStringParameters || {};
  const q = Object.keys(qs).length ? '?' + Object.keys(qs).map(k => k + '=' + encodeURIComponent(qs[k])).join('&') : '';
  const urls = [s(event.rawUrl), site() + '/.netlify/functions/emerg-voice' + q].filter(Boolean);
  return urls.some(u => { const want = sigFor(u, p, token); return want.length === got.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(got)); });
}
function twiml(inner){ return { statusCode: 200, headers: { 'Content-Type': 'text/xml', 'Cache-Control': 'no-store' }, body: '<?xml version="1.0" encoding="UTF-8"?><Response>' + (inner || '') + '</Response>' }; }
exports.handler = async function(event){
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers: { 'Content-Type': 'text/plain' }, body: 'POST only' };
  const p = params(event);
  if (!signed(event, p)) return { statusCode: 403, headers: { 'Content-Type': 'text/plain' }, body: 'Bad signature' };
  const q = event.queryStringParameters || {};
  const EL = require('./_lib/emergladder.js'), BI = require('./bid-inbox.js')._lib, SA = require('./_lib/smsalert.js');
  let items = []; try { items = await BI.kvGet('gc_lead_inbox'); } catch (e) { items = []; }
  const d = BI.elDeps([], Array.isArray(items) ? items : []);
  let P = {}; try { P = await SA._D.people(); } catch (e) { P = {}; }
  d.who = e => { const u = (Array.isArray(P.users) ? P.users : []).find(x => s(x.email).toLowerCase() === s(e).toLowerCase()); return u ? s(u.name).split(/\s+/)[0] : ''; };
  d.whoFull = e => { const u = (Array.isArray(P.users) ? P.users : []).find(x => s(x.email).toLowerCase() === s(e).toLowerCase()); return u ? s(u.name) : ''; };   /* the timeline: full names */
  let out = ''; try { out = await EL.voice(d, q, p); } catch (e) { out = s(q.op) === 'status' ? '' : '<Say voice="Polly.Joanna">Sorry, something went wrong. Please open the GrayCo text.</Say><Hangup/>'; }
  if (s(q.op) === 'status') return { statusCode: 204, headers: { 'Cache-Control': 'no-store' }, body: '' };
  return twiml(out);
};
