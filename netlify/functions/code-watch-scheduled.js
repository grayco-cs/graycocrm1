// netlify/functions/code-watch-scheduled.js — patch ELECCALC: the MONTHLY code-page watch (netlify.toml: the 2nd of the month).
// Owner 12/15: "Always update new codes when created and adopted." A scheduled function cannot be called by its URL in production.
//   1. Fetches each profile's SOURCE page once (states, counties, cities, contractor boards, TOSHA) + the publisher pages (ICC, NFPA, eCFR /
//      OSHA, ADA.gov, EPA RRP) — codeprofiles-core.js watchTargets(). One try each, a time limit each, no retry loop.
//   2. Compares a hash of each page's text with the last saved one (gc_kv "gc_code_profiles".hashes; the first look is the baseline).
//   3. (a) a publisher page names a newer edition → recorded in the edition watch (no action needed).
//      (b) a place's official page states the adopted edition AND an effective date clearly → that layer is updated AUTOMATICALLY to take
//          effect on that date (jobs with an earlier permit date keep the old edition); logged with the source; ONE informational card.
//          A contractor-law page stating a clear new license threshold + effective date → the same.
//      (c) anything else that changed (ambiguous, amendments text) → ONE ✅ Approvals card for the month ("Code pages changed: … — review")
//          with links and the old → new snippet; nothing changes in the calculators until an admin confirms values in ⚙ Code profiles.
//      Blocked / unreachable pages are listed as "couldn't check" (on the card and in lastRun).
// ⏸ Data-entry mode: nothing is fetched or written; the next month's run does it.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const CP = require('../../codeprofiles-core.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
const KV = 'gc_code_profiles';

const D = {
  now: function(){ return Date.now(); },
  fetch: function(u, o){ return globalThis.fetch(u, o); },
  kvGet: function(k){ return require('./bid-inbox.js')._lib.kvGet(k); },
  kvCas: function(k, f){ return require('./bid-inbox.js')._lib.kvCas(k, f); },
  queue: function(o){ return require('./portal.js')._core.queueApproval(o); },
  isPaused: async function(){ try { return await require('./_lib/pause.js').isPaused({ fresh: true }); } catch (e) { return true; } }
};

async function grab(t){
  const ctl = new AbortController(), timer = setTimeout(function(){ ctl.abort(); }, 15000);
  try {
    const r = await D.fetch(t.url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; code-page-check)', Accept: 'text/html,*/*' } });
    if (!r || !r.ok) return { id: t.id, url: t.url, ok: false, status: 'answered ' + (r ? r.status : '?') };
    const text = await r.text();
    return { id: t.id, url: t.url, ok: true, text: String(text || '').slice(0, 800000) };
  } catch (e) { return { id: t.id, url: t.url, ok: false, status: e && e.name === 'AbortError' ? 'timed out' : 'not reachable' }; }
  finally { clearTimeout(timer); }
}
function cardHtml(c){ return '<p><b>' + esc(c.title) + '</b></p><ul>' + c.lines.map(function(l){ return '<li>' + esc(l).replace(/\n/g, '<br>') + '</li>'; }).join('') + '</ul>' + (c.couldntCheck && c.couldntCheck.length ? '<p><b>Couldn\'t check:</b></p><ul>' + c.couldntCheck.map(function(l){ return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' : '') + (c.info ? '<p>Updated automatically (official page states the edition and the effective date). Jobs permitted earlier keep the old edition.</p>' : '<p>Nothing changes in the calculators until an admin confirms new values in 📘 ⚙ Code profiles (source link + verified date).</p>'); }
async function queueCard(c){
  return D.queue({ id: c.id, kind: c.kind, title: c.title.slice(0, 200), pid: '', jobName: 'Code profiles', pm: null, channel: 'crm', to: '', subject: c.title.slice(0, 200), html: cardHtml(c), attachments: [], priority: 'normal',
    meta: { adminOnly: true, neverAuto: true, codeWatch: true, info: !!c.info, by: 'automation@grayco-cs.com' }, madeBy: { kind: 'automation', name: 'Monthly code-page watch', auto: 'code_watch' } });
}
async function run(){
  if (await D.isPaused()) return { held: 'data-entry mode' };
  try { const AUTO = D.auto || require('./_lib/automations.js'); if (!(await AUTO.isOn('code_watch_monthly'))) { const h = await AUTO.held('code_watch_monthly', 1, ['the monthly code-page check']); return { held: h.held || 'switched off' }; } } catch (e) {}   /* patch ELECCALC: the 🤖 Automations switch */
  const nowIso = new Date(D.now()).toISOString();
  const store = obj(await D.kvGet(KV));
  const targets = CP.watchTargets(store), results = [];
  for (const t of targets) results.push(await grab(t));   /* one at a time, one try each */
  const plan = CP.planWatch(store, results, nowIso);
  const cards = [];
  if (plan.infoCard) cards.push(plan.infoCard);
  if (plan.approvalCard) cards.push(plan.approvalCard);
  const made = [];
  for (const c of cards) { let ok = false; try { ok = await queueCard(c); } catch (e) { ok = false; } made.push({ id: c.id, ok: !!ok }); }
  await D.kvCas(KV, function(cur){ const st = CP.applyWatch(obj(cur), plan, nowIso); st.lastRun = { at: nowIso, checked: results.length, changed: plan.changed.length, couldntCheck: plan.blocked.map(function(b){ return b.label + ' — ' + b.url + ' (' + b.why + ')'; }), auto: plan.auto.length + plan.autoLaw.length, cards: made }; return st; });
  return { checked: results.length, changed: plan.changed.length, blocked: plan.blocked.length, auto: plan.auto.length + plan.autoLaw.length, published: plan.published.length, cards: made };
}
exports.handler = async function(){
  let out = {};
  try { out = await run(); } catch (e) { out = { error: String(e && e.message || e).slice(0, 300) }; }
  return { statusCode: 200, body: JSON.stringify(out) };
};
exports._t = { D: D, run: run, grab: grab, cardHtml: cardHtml };
