/* ============================================================================
   GrayCo — 📐 PLANS → SCOPES, 📊 BID COVERAGE, 📋 BID REVIEW (patch PLANSCOPE).   netlify/functions/planscope.js
   The rules: _lib/planscope.js (pure) + _lib/planscope-io.js. GrayCo staff only — the CRM and the bid site's staff pages (the same
   sign-in check as bid-hub.js whoIs). A sub / customer gets 401 / 403 here; nothing here answers them.

     GET  ?job=<bid job id>        → the drafts, the run's counters, coverage, flags, the auto draft (+ General conditions), the alert
                                     previews. Sub prices only for estimating roles (Owner / admin, Executive, office, estimator).
     POST {op:'build', jobId}      → reads the plans (background function; inline when there is none). An admin, an estimator, the office.
     POST {op:'save', jobId, drafts}            staff edits of the draft scopes (prices / guessed numbers dropped)
     POST {op:'publish', jobId, ids?}           drafts → the job's tradeScopes (mode 'claude') — the only path a draft reaches a sub
     POST {op:'pick', jobId, trade, choice|ours|view}   Use ours / Use <sub> · our price · by trade / by line item
     POST {op:'gc', jobId, gc}                  General conditions inputs (super rate, duration, item prices, on / off)
     POST {op:'adopt', jobId, estId, estName}   the CRM made a real estimate from the review — the auto draft stops pointing at nothing
     POST {op:'settings', …}                    ⚙ trades our crews do, flag %s, scope rules, GC template (Owners / admins)
     POST {op:'autoest', input, jobName, book}  the Estimate builder's 🤖 auto-estimate: only Rate Book / Products / Labor Rates prices
   ========================================================================== */
'use strict';
require('./_lib/pause').install();
const IO = require('./_lib/planscope-io.js');
const P = require('./_lib/planscope.js');
const { s, arr, obj, clip } = P;

function hdr(e, k){ const h = (e && e.headers) || {}; return String(h[k] || h[k.toLowerCase()] || ''); }
function cors(event){
  const allowed = (process.env.SITE_ORIGIN || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean).concat([(process.env.BIDS_URL || 'https://bids.grayco-cs.com').replace(/\/$/, '')]);
  const origin = hdr(event, 'origin').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
function J(code, body, C){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, C || {}), body: JSON.stringify(body) }; }
const D = { whoIs: event => require('./bid-hub.js')._test.whoIs(event), handOff: obj => require('./bid-inbox.js')._lib.handOffJson(obj) };

/* who may do what — by role, never a name */
function canBuild(w){ return !!(w.admin || w.estimator || w.office || w.exec); }
function canSee(w){ return !!(w.ok); }

/* ── the Estimate builder's 🤖 auto-estimate (owner: "never invent labor or prices") ──
   The page sends the text + its Rate Book / Products / Labor Rates entries; the AI only MATCHES lines to an entry by its number.
   A matched line takes the entry's own cost; an unmatched line comes back with NO price ("price needed"). Quantities only when the
   text states them. Exclusions only when the documents' own words say so (each must quote the input — a quote not found is dropped). */
const AE_TOOL = { name: 'estimate_lines', description: 'Line items read from a scope / takeoff, matched to the company price book.', input_schema: { type: 'object', properties: {
  jobName: { type: 'string' }, scopeText: { type: 'string' }, inclusions: { type: 'array', items: { type: 'string' } },
  exclusions: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, quote: { type: 'string', description: 'the exact words of the input that exclude it' } }, required: ['text', 'quote'] } },
  lines: { type: 'array', items: { type: 'object', properties: { desc: { type: 'string' }, book: { type: ['integer', 'null'], description: 'the number of the price-book entry this line IS (null when none fits)' }, qty: { type: ['number', 'null'], description: 'only a quantity the input states' }, unit: { type: 'string' }, cat: { type: 'string' }, type: { type: 'string', enum: ['material', 'labor', 'sub', 'equipment', 'other'] }, quote: { type: 'string', description: 'the words of the input this line comes from' } }, required: ['desc'] } } }, required: ['lines'] } };
const AE_PROMPT = 'Read the scope / takeoff below and call estimate_lines. RULES: (1) For each line, give book = the number of the price-book entry it IS, or null when none fits — NEVER write a price or cost yourself. ' +
  '(2) qty only when the input states the quantity; otherwise null. (3) exclusions ONLY when the input itself says something is excluded / by others / not included — quote those exact words; never add "typical" exclusions. (4) No labor hours, no crew sizes, no prices anywhere.';
function aeClean(out, book, input){
  const B = arr(book), src = P.squash(input), o = obj(out);
  const lines = arr(o.lines).map(l => { l = obj(l); const desc = clip(P.scrub(l.desc), 200); if (!desc) return null;
    const i = Number.isInteger(l.book) ? l.book : null, e = i != null && i >= 1 && i <= B.length ? B[i - 1] : null;
    const qty = typeof l.qty === 'number' && l.qty > 0 && l.qty < 1e6 ? l.qty : null;
    return e ? { desc, cost: +e.cost || 0, qty: qty || 1, unit: s(e.unit) || s(l.unit), cat: s(e.cat) || s(l.cat) || 'General', type: s(e.type) || s(l.type) || 'material', book: s(e.desc), from: s(e.from) || 'rate book', priceNeeded: !(+e.cost > 0), qtyStated: qty != null }
      : { desc: desc + ' — price needed', cost: 0, qty: qty || 1, unit: s(l.unit), cat: s(l.cat) || 'General', type: ['material', 'labor', 'sub', 'equipment', 'other'].indexOf(s(l.type)) > -1 ? s(l.type) : 'other', book: '', from: '', priceNeeded: true, qtyStated: qty != null }; }).filter(Boolean).slice(0, 200);
  const exclusions = arr(o.exclusions).filter(x => x && s(x.quote) && P.squash(x.quote).length >= 4 && src.indexOf(P.squash(x.quote)) > -1).map(x => clip(P.scrub(x.text || x.quote), 200)).filter(Boolean);
  return { jobName: clip(o.jobName, 120), scopeText: P.scrub(o.scopeText).slice(0, 6000), inclusions: arr(o.inclusions).map(x => clip(P.scrub(x), 200)).filter(Boolean).slice(0, 40), exclusions, lines };
}
async function autoEst(w, b){
  if (!canBuild(w) && !w.ok) return { code: 403, error: 'GrayCo staff only.' };
  const input = s(b.input).slice(0, 50000); if (!input) return { code: 400, error: 'Paste a scope, takeoff, or project description first.' };
  const book = arr(b.book).slice(0, 400).map(x => ({ desc: clip(x && x.desc, 120), cost: +(x && x.cost) || 0, unit: clip(x && x.unit, 20), cat: clip(x && x.cat, 40), type: clip(x && x.type, 20), from: clip(x && x.from, 30) })).filter(x => x.desc);
  const list = book.map((x, i) => (i + 1) + '. ' + x.desc + ' | ' + x.cat + ' | ' + x.unit + ' | ' + x.type).join('\n');
  const r = await require('./_lib/ai.js').ask({ tool: AE_TOOL, maxTokens: 4000, effort: 'low', timeoutMs: 24000, content: [{ type: 'text', text: AE_PROMPT + '\n\nPRICE BOOK (numbered):\n' + (list || '(empty)') + '\n\nPROJECT: ' + clip(b.jobName, 120) + '\n\nINPUT:\n' + input }] });
  if (!r.ok || !r.out) return { code: 502, error: s(r.why) || 'The reader gave no answer.' };
  const out = aeClean(r.out, book, input);
  let sb = []; try { sb = await (exports._t.scopeBook || (() => require('./_lib/scopebook.js').list(require('./_lib/autotakeoff.js').realDeps())))(); } catch (e) { sb = []; }
  out.lines = aeScope(out.lines, sb, s(b.jobName));
  return Object.assign({ ok: true }, out);
}
/* patch ESTFIX5: a line with no Rate Book price gets the owner's own sent-proposal price for that scope as a SUGGESTION (source + confidence;
   used only when staff click "Use it" — it stays "price needed" until then); every line says ✅ (priced from the books + a stated
   quantity) or ⚠ (guessed / missing) so the owner reviews only the ⚠ lines */
function aeScope(lines, book, jobName){
  const EF = require('../../estfix-core.js');
  return arr(lines).map(l => {
    const o = Object.assign({}, l);
    if (o.priceNeeded && arr(book).length) { const sg = EF.priceScope({ item: s(o.desc).replace(/ — price needed$/, ''), qty: o.qtyStated ? o.qty : null, unit: o.unit }, book, { excludeJob: jobName });
      if (sg) o.suggested = { mode: sg.mode, unitPrice: sg.unitPrice == null ? null : sg.unitPrice, amount: sg.amount, source: sg.source, confidence: sg.confidence, note: sg.note || '' }; }
    const why = o.priceNeeded ? (o.suggested ? 'price suggested — approve it' : EF.PRICE_NEEDED) : !o.qtyStated ? 'quantity not stated — check' : '';
    o.mark = why ? '⚠' : '✅'; o.markWhy = why || 'priced from ' + (s(o.from) || 'the rate book') + ', quantity stated';
    return o;
  });
}

exports.handler = async function(event){
  const C = cors(event);
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: C, body: '' };
  let w; try { w = await D.whoIs(event); } catch (e) { w = { ok: false, code: 401, error: 'Please sign in.' }; }
  if (!w || !w.ok) return J((w && w.code) || 401, { error: (w && w.error) || 'GrayCo staff only.' }, C);
  try {
    if (event.httpMethod === 'GET') {
      const q = event.queryStringParameters || {};
      if (q.offers) { const r = await require('./_lib/psoffer.js').staffView(w, s(q.offers), s(q.trades).split('|').filter(Boolean)); return J(r.code || 200, r.code ? { error: r.error } : r, C); }   /* patch PSOFFER */
      if (q.targets) return J(200, await IO.targets(s(q.targets).split(','), w), C);
      if (q.settings) return J(200, { ok: true, settings: await IO.settings(), master: P.masterList() }, C);
      if (!s(q.job)) return J(400, { error: 'Which bid job?' }, C);
      const r = await IO.view(s(q.job), w); return J(r.code || 200, r.code ? { error: r.error } : r, C);
    }
    let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    let r;
    if (b.op === 'autoest') r = await autoEst(w, b);
    else if (b.op === 'settings') r = await IO.saveSettings(w, b);
    else if (!s(b.jobId)) r = { code: 400, error: 'Which bid job?' };
    else if (/^offer(-withdraw|-notify)?$/.test(s(b.op))) { const O = require('./_lib/psoffer.js');   /* patch PSOFFER: an Owner / admin or an estimator only (checked there) */
      r = b.op === 'offer' ? await O.save(w, b) : b.op === 'offer-withdraw' ? await O.withdraw(w, b) : await O.notify(w, b); }
    else if (!canBuild(w)) r = { code: 403, error: 'Only an Owner / admin, an Executive, the office or an estimator works the plan scopes and the bid review.' };
    else if (b.op === 'build') {
      const ps = await IO.rowOf(b.jobId);
      if (ps.status === 'running' && Date.now() - Date.parse(ps.startedAt || 0) < 15 * 60e3) r = { ok: true, running: true, startedAt: ps.startedAt };
      else { let bg = false; try { bg = await D.handOff({ type: 'planscope.build', jobId: s(b.jobId), by: s(w.name || w.email) }); } catch (e) { bg = false; }
        r = bg ? { ok: true, started: true, background: true } : Object.assign({ started: true, background: false }, await IO.build(s(b.jobId), { by: s(w.name || w.email) })); }
    }
    else if (b.op === 'save') r = await IO.saveDrafts(w, b);
    else if (b.op === 'publish') r = await IO.publishNow(w, b);
    else if (b.op === 'pick') r = await IO.pick(w, b);
    else if (b.op === 'gc') r = await IO.gcSave(w, b);
    else if (b.op === 'adopt') r = await IO.adopt(w, b);
    else r = { code: 400, error: 'Unknown action.' };
    return r.code ? J(r.code, { error: r.error, estId: r.estId }, C) : J(200, r, C);
  } catch (e) { console.error('[planscope]', e && e.message); return J(500, { error: s(e && e.message) || 'failed' }, C); }
};
exports._t = { D, aeClean, aeScope, autoEst, AE_TOOL, AE_PROMPT, canBuild, scopeBook: null };
