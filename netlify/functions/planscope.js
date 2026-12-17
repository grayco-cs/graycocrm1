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
     POST {op:'autoest', input, jobName, book}  the Estimate builder's 🤖 auto-estimate: material prices only from the Rate Book / Products /
                                                Price Log / supplier price lists / the web price search (source + date); labor → 🔎 Sub needed
                                                (patch ESTFIX6 — never a labor price, never another job's price)
     POST {op:'accuracy', jobIds, proposal, label}  🧪 Accuracy check (Owners / admins): the live Plans → Scopes reader on past bid jobs
                                                (a DRY build — nothing saved on the job, nothing posted or sent) vs. the proposal's scope
                                                lines (words only, amounts dropped) → scope % / quantity hits / false extras, kept for the trend
     GET  ?accuracy=1                           the saved 🧪 runs (Owners / admins)
     GET  ?specmats=<bid job id>                patch SPECMATS: the specified materials read from the plans (every line, hidden ones marked)
     POST {op:'specmats', jobId, id, hidden|item|spec|ref|subs|trade|reset}   hide / edit one line → the subs' copy on the job follows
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
    return e ? { desc, cost: +e.cost || 0, qty: qty || 1, unit: s(e.unit) || s(l.unit), cat: s(e.cat) || s(l.cat) || 'General', type: s(e.type) || s(l.type) || 'material', book: s(e.desc), from: s(e.from) || 'rate book', date: s(e.date), store: s(e.store), aiType: s(l.type), priceNeeded: !(+e.cost > 0), qtyStated: qty != null }
      : { desc: desc + ' — price needed', cost: 0, qty: qty || 1, unit: s(l.unit), cat: s(l.cat) || 'General', type: ['material', 'labor', 'sub', 'equipment', 'other'].indexOf(s(l.type)) > -1 ? s(l.type) : 'other', book: '', from: '', priceNeeded: true, qtyStated: qty != null }; }).filter(Boolean).slice(0, 200);
  const exclusions = arr(o.exclusions).filter(x => x && s(x.quote) && P.squash(x.quote).length >= 4 && src.indexOf(P.squash(x.quote)) > -1).map(x => clip(P.scrub(x.text || x.quote), 200)).filter(Boolean);
  return { jobName: clip(o.jobName, 120), scopeText: P.scrub(o.scopeText).slice(0, 6000), inclusions: arr(o.inclusions).map(x => clip(P.scrub(x), 200)).filter(Boolean).slice(0, 40), exclusions, lines };
}
async function autoEst(w, b){
  if (!canBuild(w) && !w.ok) return { code: 403, error: 'GrayCo staff only.' };
  const input = s(b.input).slice(0, 50000); if (!input) return { code: 400, error: 'Paste a scope, takeoff, or project description first.' };
  /* patch ESTFIX6: only GrayCo's own MATERIAL prices (Rate Book / Products / Price Log / supplier price list / web price search) — a labor
     rate is never matched (labor → 🔎 Sub needed), a past job's / proposal's price is never accepted */
  const book = require('../../estfix6-core.js').cleanBook(arr(b.book).slice(0, 400));
  const list = book.map((x, i) => (i + 1) + '. ' + x.desc + ' | ' + x.cat + ' | ' + x.unit + ' | ' + x.type).join('\n');
  const r = await require('./_lib/ai.js').ask({ tool: AE_TOOL, maxTokens: 4000, effort: 'low', timeoutMs: 24000, content: [{ type: 'text', text: AE_PROMPT + '\n\nPRICE BOOK (numbered):\n' + (list || '(empty)') + '\n\nPROJECT: ' + clip(b.jobName, 120) + '\n\nINPUT:\n' + input }] });
  if (!r.ok || !r.out) return { code: 502, error: s(r.why) || 'The reader gave no answer.' };
  const out = aeClean(r.out, book, input);
  out.lines = aeScope(out.lines);
  return Object.assign({ ok: true }, out);
}
/* patch ESTFIX6 (owner 12/14, replaces ESTFIX5's sent-proposal suggestions): labor / install / sub-trade lines are "🔎 Sub needed" (no
   price — a sub's quote fills it); a mixed "furnish and install" line splits into material + labor; a material line keeps ONLY a price
   from our own books (Rate Book / Products / Price Log / supplier price list / web price search) with its source + date; ✅ / ⚠ per line */
function aeScope(lines){ return require('../../estfix6-core.js').classify(lines); }

/* ── 🧪 Accuracy check (patch ESTFIX6): Owners / admins only. No prices compared, nothing posted, nothing sent. ── */
const ACC_KIND = 'estbench', ACC_ID = 'runs';
function qtysOf(text){ const out = []; s(text).replace(/(?:US)?\$\s?[\d,]+(?:\.\d+)?/g, ' ').replace(/(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(SF|S\.F\.|SQ\.?\s?FT|LF|SY|CY|AC(?:RES?)?|EA)\b/gi, (m, n, u) => { out.push({ qty: +n.replace(/,/g, ''), unit: u.toUpperCase().replace(/[^A-Z]/g, '').replace(/^SQFT$/, 'SF').replace(/^ACRES?$/, 'AC') }); return m; }); return out.slice(0, 60); }
async function accuracy(w, b){
  if (!w.admin) return { code: 403, error: 'The 🧪 Accuracy check is for Owners / admins.' };
  const E6 = require('../../estfix6-core.js'), ids = arr(b.jobIds).map(x => s(x)).filter(Boolean).slice(0, 3), ptxt = s(b.proposal).slice(0, 20000);
  if (!ids.length) return { code: 400, error: 'Pick a past bid folder.' };
  if (!ptxt) return { code: 400, error: 'Pick the proposal to compare with.' };
  const expected = { scopes: E6.proposalScopes(ptxt), quantities: qtysOf(ptxt) };
  const jobs = [];
  for (const id of ids) {
    const r = await IO.build(id, { by: s(w.name || w.email), dry: true });
    if (r.code) { jobs.push({ jobId: id, error: r.error }); continue; }
    const kept = arr(r.drafts).filter(d => d && !d.question);
    const got = { scopes: kept.map(d => d.trade), quantities: kept.flatMap(d => arr(d.counts).filter(c => c.qty != null).map(c => ({ item: c.item, qty: c.qty, unit: c.unit }))).concat(arr(r.stated).map(q => ({ item: q.item, qty: q.qty, unit: q.unit }))) };
    const sc = E6.scoreBench(expected, got);
    jobs.push({ jobId: id, status: s(r.status), why: clip(r.why, 200), scopePct: sc.scopePct, scopeHits: sc.scopeHits, scopeTotal: sc.scopeTotal, qtyHits: sc.qtyHits, qtyTotal: sc.qtyTotal, falseExtras: sc.falseExtras.slice(0, 20), missing: sc.missing.slice(0, 20), questions: arr(r.questions).length, aiCalls: r.run && r.run.aiCalls || 0 });
  }
  const run = { id: 'acc_' + Date.now().toString(36), at: new Date().toISOString(), by: s(w.name || w.email).slice(0, 80), label: clip(b.label, 120), jobs };
  try { const cur = await IO._D.getRow(ACC_KIND, ACC_ID); const list = arr(cur && cur.data && cur.data.list).concat([run]).slice(-200); await IO._D.putRow(ACC_KIND, ACC_ID, { list }, null, s(w.email)); } catch (e) { run.saveError = 'not saved for the trend'; }
  return { ok: true, run };
}
async function accuracyList(w){
  if (!w.admin) return { code: 403, error: 'The 🧪 Accuracy check is for Owners / admins.' };
  try { const cur = await IO._D.getRow(ACC_KIND, ACC_ID); return { ok: true, list: arr(cur && cur.data && cur.data.list).slice(-50) }; } catch (e) { return { ok: true, list: [] }; }
}

/* ── patch SCOPEACC: the review's corrections (labels only) and the jump-to-page link ──
   POST {op:'scopelabels', labels:[{ k, tier, pct, decision, to, q }]}  any estimating seat that works the scopes: kept as LABELS ONLY (the
        trade key, the evidence tier, the % shown, the decision) — no job, no customer, no words from the plans, no reviewer — so a nightly
        benchmark can measure the real hit rate per tier (scopeacc-core.js reliability / tierCounts).
   GET  ?scopelabels=1                    Owners / admins: the real-accuracy table from those labels.
   GET  ?planpage=<job>&file=<name>&page=N  staff: a short-lived signed link to that plan file of that bid job, opened at that page. */
const SA_KIND = 'scopeacc', SA_ID = 'labels';
async function scopeLabels(w, b){
  const A = require('../../scopeacc-core.js'), L = arr(b.labels).slice(0, 80).map(A.cleanLabel).filter(Boolean);
  if (!L.length) return { code: 400, error: 'No review decisions to keep.' };
  const day = new Date(IO._D.now ? IO._D.now() : Date.now()).toISOString().slice(0, 10);
  const cur = await IO._D.getRow(SA_KIND, SA_ID).catch(() => null), list = arr(cur && cur.data && cur.data.list).concat(L.map(x => Object.assign({ d: day }, x))).slice(-5000);
  await IO._D.putRow(SA_KIND, SA_ID, { list }, null, 'scopeacc');
  return { ok: true, saved: L.length };
}
async function scopeLabelsView(w){
  if (!w.admin) return { code: 403, error: 'The scope-finder accuracy is for Owners / admins.' };
  const A = require('../../scopeacc-core.js'), cur = await IO._D.getRow(SA_KIND, SA_ID).catch(() => null), list = arr(cur && cur.data && cur.data.list);
  const preds = list.map(x => ({ pct: x.pct, right: !!x.right, tier: x.tier }));
  return { ok: true, n: list.length, reliability: A.reliability(preds), tiers: A.tierCounts(preds), stated: A.TIERS.map(t => ({ id: t.id, label: t.label, pct: A.pctOf(t.n, t.right), bench: t.right + '/' + t.n })) };
}
async function planPage(w, q){
  const job = s(q.planpage), name = s(q.file), page = Math.max(1, Math.min(5000, parseInt(q.page, 10) || 1));
  if (!job || !name) return { code: 400, error: 'Which plan file?' };
  const items = arr(await IO._D.plansOf(job).catch(() => [])), f = items.find(x => x && s(x.name) === name && s(x.fileRef));
  if (!f) return { code: 404, error: 'That plan file is not on this bid job any more.' };
  const url = await IO._D.sign(f.fileRef); if (!url) return { code: 502, error: 'Could not open the plan file just now.' };
  return { ok: true, url: url + '#page=' + page, name, page };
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
      if (q.accuracy) { const r = await accuracyList(w); return J(r.code || 200, r.code ? { error: r.error } : r, C); }   /* patch ESTFIX6 */
      if (q.scopelabels) { const r = await scopeLabelsView(w); return J(r.code || 200, r.code ? { error: r.error } : r, C); }   /* patch SCOPEACC */
      if (q.planpage) { const r = await planPage(w, q); return J(r.code || 200, r.code ? { error: r.error } : r, C); }   /* patch SCOPEACC */
      if (q.specmats) return J(200, await IO.specView(s(q.specmats)), C);   /* patch SPECMATS: the specified materials, staff list */
      if (!s(q.job)) return J(400, { error: 'Which bid job?' }, C);
      const r = await IO.view(s(q.job), w); return J(r.code || 200, r.code ? { error: r.error } : r, C);
    }
    let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    let r;
    if (b.op === 'autoest') r = await autoEst(w, b);
    else if (b.op === 'accuracy') r = await accuracy(w, b);   /* patch ESTFIX6: Owners / admins (checked there) */
    else if (b.op === 'scopelabels') r = canBuild(w) ? await scopeLabels(w, b) : { code: 403, error: 'Only the seats that work the plan scopes keep review decisions.' };   /* patch SCOPEACC: labels only, no job */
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
    else if (b.op === 'specmats') r = await IO.specSave(w, b);   /* patch SPECMATS: ✕ Hide / ✎ Edit one line (the edit wins over a re-read) */
    else if (b.op === 'save') r = await IO.saveDrafts(w, b);
    else if (b.op === 'publish') r = await IO.publishNow(w, b);
    else if (b.op === 'pick') r = await IO.pick(w, b);
    else if (b.op === 'gc') r = await IO.gcSave(w, b);
    else if (b.op === 'adopt') r = await IO.adopt(w, b);
    else r = { code: 400, error: 'Unknown action.' };
    return r.code ? J(r.code, { error: r.error, estId: r.estId }, C) : J(200, r, C);
  } catch (e) { console.error('[planscope]', e && e.message); return J(500, { error: s(e && e.message) || 'failed' }, C); }
};
exports._t = { D, scopeLabels, scopeLabelsView, planPage, aeClean, aeScope, autoEst, accuracy, accuracyList, qtysOf, AE_TOOL, AE_PROMPT, canBuild };
