// netlify/functions/code-ask.js — patch ELECCALC: 📘 Ask a code / construction question + the jurisdiction code profiles.
//   GET  ?profiles=1                 → { ok, store }  the saved profiles (gc_kv "gc_code_profiles"), staff
//   GET  ?history=1&pid=<job>        → { ok, items }  the job's Q&A history (gc_kv "gc_code_qa"), staff
//   POST { action: 'ask', question, trade, pid, job: { address, city, county, state, type, permitDate, name }, layerId }
//        → { ok, answer: { answer, citations, confirmLocal, whoToCall, lines, place, trade, tradeLabel, confirmWith } }
//   POST { action: 'profile-set', layerId, kind: 'editions'|'rules'|'law', key, value: { …, source, verifiedOn } } → { ok, store }  (admins)
// The CRM's existing AI helper (_lib/ai.js: the key stays on the server; no model named here) and its staff check (portal _core.gcStaffAuth +
// estimate-read's rule: admins, the office, PMs, estimators — never crew / field / Marketing Manager; subs / customers are not staff at all).
// The prompt carries the job's code profile (codeprofiles-core.js: city → county → state → model codes; IBC for commercial, IRC for 1–2
// family; adopted editions, confirmed amendments and their sources) and the fixed lines ("model code — confirm with <place> inspector",
// "not legal advice", "safety program", "manufacturer's instructions") are added by the server, whatever the AI says.
// Rate limit: CODE_ASK_DAILY_MAX questions per person per day (default 40), like the photo-tag daily cap. History is archived, never deleted.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const CP = require('../../codeprofiles-core.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
const JH = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
function J(code, body){ return { statusCode: code, headers: JH, body: JSON.stringify(body) }; }
const KV_PROF = 'gc_code_profiles', KV_QA = 'gc_code_qa', KV_USE = 'gc_code_ask_usage';
const KEEP_LIVE = 200;   /* per job: older entries are marked archived (kept) */

/* dependencies (tests replace them) */
const D = {
  auth: function(event){ return require('./portal.js')._core.gcStaffAuth(event); },
  allowed: function(who){ return require('./estimate-read.js')._t.allowed(who); },
  isAdmin: function(who){ return require('./_lib/staff-role.js').isAdmin(who); },
  kvGet: function(k){ return require('./bid-inbox.js')._lib.kvGet(k); },
  kvCas: function(k, f){ return require('./bid-inbox.js')._lib.kvCas(k, f); },
  ai: function(){ return require('./_lib/ai.js'); },
  now: function(){ return Date.now(); },
  env: function(k){ return s(process.env[k]); }
};
function dayOf(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } }
function dailyMax(){ const n = parseInt(D.env('CODE_ASK_DAILY_MAX') || '40', 10); return isFinite(n) && n >= 0 ? n : 40; }

const TOOL = { name: 'code_answer', description: 'The answer for a GrayCo contractor.', input_schema: { type: 'object', properties: {
  answer: { type: 'string', description: 'Plain answer for a contractor. Short excerpts only, always with section + link.' },
  citations: { type: 'array', items: { type: 'object', properties: { code: { type: 'string' }, section: { type: 'string' }, layer: { type: 'string', description: 'model code, state, county or city' }, link: { type: 'string' }, confirmed: { type: 'boolean', description: 'true ONLY when the profile lists it as confirmed for this place' } } } },
  confirmLocal: { type: 'string' }, whoToCall: { type: 'string' } }, required: ['answer'] } };

/* the AI's citations are checked against the profile: "confirmed" only when the profile confirms that family / layer */
function cleanCitations(list, prof){
  const confirmedFams = {}; CP.editionsFor(prof).forEach(function(e){ if (e.confirmed && e.layer !== 'federal') confirmedFams[e.family] = e.layer; });
  return arr(list).slice(0, 12).map(function(c){
    const code = s(c && c.code).slice(0, 60), fam = Object.keys(CP.FAMILIES).filter(function(f){ return new RegExp('\\b' + f + '\\b', 'i').test(code.replace(/NFPA ?70/i, 'NEC')); })[0];
    const ok = !!(c && c.confirmed && fam && confirmedFams[fam]);
    return { code: code, section: s(c && c.section).slice(0, 60), layer: ok ? confirmedFams[fam] : (s(c && c.layer).slice(0, 40) || 'model code'), link: /^https:\/\//.test(s(c && c.link)) ? s(c.link).slice(0, 300) : '', confirmed: ok };
  });
}

async function ask(who, b){
  const q = s(b.question).slice(0, 2000); if (q.length < 4) return J(400, { ok: false, error: 'Type the question first.' });
  const AI = D.ai(); if (!AI.ready()) return J(503, { ok: false, error: 'The AI is not set up on the server (ANTHROPIC_API_KEY on Netlify).' });
  /* rate limit */
  const today = dayOf(D.now()), me = low(who.email);
  let over = false;
  await D.kvCas(KV_USE, function(v){ v = obj(v); if (v.day !== today) v = { day: today, n: {} }; v.n = obj(v.n); if ((v.n[me] || 0) >= dailyMax()) { over = true; return undefined; } v.n[me] = (v.n[me] || 0) + 1; return v; });
  if (over) return J(429, { ok: false, error: 'Daily limit reached (' + dailyMax() + ' questions per person). Try again tomorrow.' });
  const store = obj(await D.kvGet(KV_PROF));
  const job = obj(b.job);
  const prof = CP.resolve(job, store, s(b.layerId) ? { layerId: s(b.layerId) } : {});
  const trades = CP.tradeList().map(function(t){ return t.key; });
  const trade = trades.indexOf(s(b.trade)) >= 0 ? s(b.trade) : CP.guessTrade(q);
  const P = CP.promptFor({ question: q, trade: trade, profile: prof, jobName: s(job.name) });
  const r = await AI.ask({ system: P.system, content: [{ type: 'text', text: P.text }], tool: TOOL, maxTokens: 1800 });
  if (!r || !r.ok) return J(502, { ok: false, error: 'No answer right now (' + s(r && r.why) + ') — try again in a minute.' });
  const out = obj(r.out);
  const answer = { answer: s(out.answer || r.text).slice(0, 8000), citations: cleanCitations(out.citations, prof), confirmLocal: s(out.confirmLocal).slice(0, 1000), whoToCall: s(out.whoToCall).slice(0, 400),
    lines: P.lines, place: prof.label, layers: prof.chain.map(function(l){ return l.name + ' (' + l.kind + ')'; }), trade: P.trade, tradeLabel: P.tradeLabel, confirmWith: prof.confirmWith };
  if (!answer.answer) return J(502, { ok: false, error: 'The answer came back empty — try again.' });
  /* history (per job, or "_general"); archived, never deleted */
  const key = s(b.pid) || '_general';
  try {
    await D.kvCas(KV_QA, function(v){ v = obj(v); const L = arr(v[key]); L.push({ q: q, answer: answer.answer, citations: answer.citations, lines: answer.lines, place: answer.place, trade: answer.trade, by: s(who.name) || me, email: me, at: new Date(D.now()).toISOString() });
      let live = 0; for (let i = L.length - 1; i >= 0; i--) { if (L[i].archived) continue; live++; if (live > KEEP_LIVE) L[i].archived = true; } v[key] = L; return v; });
  } catch (e) { answer.historyError = 'not saved to the job history'; }
  return J(200, { ok: true, answer: answer });
}

exports.handler = async function(event){
  event = event || {};
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: JH, body: '' };
  const who = await D.auth(event);
  if (!who || !who.ok) return J((who && who.statusCode) || 401, { ok: false, error: (who && who.error) || 'Sign in first.' });
  if (!(await D.allowed(who))) return J(403, { ok: false, error: 'Code questions are for the admins, the office, the PMs and the estimators.' });
  const qs = event.queryStringParameters || {};
  if (event.httpMethod === 'GET' && qs.profiles) return J(200, { ok: true, store: obj(await D.kvGet(KV_PROF)) });
  if (event.httpMethod === 'GET' && qs.history) { const v = obj(await D.kvGet(KV_QA)); return J(200, { ok: true, items: arr(v[s(qs.pid) || '_general']).filter(function(x){ return !x.archived; }) }); }
  if (event.httpMethod !== 'POST') return J(405, { ok: false, error: 'POST only.' });
  let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Bad request' }); }
  if (b.action === 'ask') return ask(who, b);
  if (b.action === 'profile-set') {
    if (!D.isAdmin(who)) return J(403, { ok: false, error: 'Only an admin can change the code profiles.' });
    const v = obj(b.value);
    if (!/^https?:\/\//.test(s(v.source)) || !/^\d{4}-\d\d-\d\d$/.test(s(v.verifiedOn))) return J(400, { ok: false, error: 'A source link and the verified date are required.' });
    if (!CP.BASE_LAYERS.some(function(l){ return l.id === s(b.layerId); }) || ['editions', 'rules', 'law'].indexOf(s(b.kind)) < 0 || !s(b.key)) return J(400, { ok: false, error: 'Unknown place or value.' });
    let saved = null;
    await D.kvCas(KV_PROF, function(cur){ saved = CP.setValue(obj(cur), s(b.layerId), s(b.kind), s(b.key), v, s(who.name) || s(who.email)); return saved; });
    return J(200, { ok: true, store: saved });
  }
  return J(400, { ok: false, error: 'Unknown action.' });
};
exports._t = { D: D, TOOL: TOOL, cleanCitations: cleanCitations, KV_PROF: KV_PROF, KV_QA: KV_QA, KV_USE: KV_USE };
