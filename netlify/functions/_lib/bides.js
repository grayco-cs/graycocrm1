/* ============================================================================
   netlify/functions/_lib/bides.js — patch BIDES (owner 12/8: "When I do español shouldn't all wording be in español?")
   The bid site in Spanish: the words GrayCo staff type (scope, notes to subs, trade scopes, addenda, Q&A, messages, free-typed trades)
   are translated on the server, once per text and language, and kept in sp_rows (collection "xlate", id <lang>_<hash>) — never again
   on the next view. The fixed lists (trades, roles, project types) are in /bid-es.js; the screens' own words in the bid site's dictionary.

   translate(body, deps) → { ok, ai, out: { <english text>: <spanish> }, more }
     body: { lang: 'es', items: [{ jobId, text }] } — what one page shows, in one call.
     Only text the person asking can already see as a SUB sees it is translated: each item must be part of the sub's view of that job
     (subJobView / supplierJobView: no internal notes, no bid forms, no GrayCo prices, no plan-room read, no RSVP list), the job's
     shared Q&A, or GrayCo's messages in the person's own thread. Anything else is refused quietly (it stays English).
     Never sent to the AI:
       · bids, prices, bid forms, staff-only fields (they are never in the sub's view, and the item must be found in that view);
       · e-mail addresses, phone numbers, web links and dollar amounts inside a text — they go as ⟦n⟧ and are put back after;
       · a job whose plan room is a ReproConnect site (MR plan room, RKA, Barge, A2H — robots.txt "ai-input=no", see _lib/planroom.js):
         its scope / notes / instructions / site walk / requirements / trades stay English, and any text that matches the plan
         room's own words stays English too.
     AI unavailable (no key, error, time out) → what is cached, the rest English, no error.
   deps: { who, jobsFor(ids) → [{ id, full, view }], questions() → [...], messages() → [...], listRows, eq, inList, upsertRows, ai }
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const DICT = require('../../../bid-es.js');

const LANGS = { es: 'US Spanish (español de Estados Unidos)' };
const LIM = { items: 120, text: 6000, batch: 30, batchChars: 14000 };
const REPRO_HOST = /(^|\.)(mrplanroom\.com|memphisreprographics\.com|rkaplanroom\.build|bargedesign\.com|a2hplanroom\.com|reproconnect\.com)$/i;

function s(v){ return v == null ? '' : String(v); }
function arr(v){ return Array.isArray(v) ? v : []; }
function norm(t){ return s(t).replace(/\s+/g, ' ').trim(); }
function hostOf(u){ try { return new URL(s(u).trim()).hostname.toLowerCase(); } catch (e) { return ''; } }
function keyOf(lang, text){ return lang + '_' + crypto.createHash('sha256').update(lang + '\n' + norm(text)).digest('hex').slice(0, 40); }

/* a job whose plan room is a ReproConnect site (robots ai-input=no) */
function reproJob(job){
  if (!job) return false;
  const pr = job.planRoom || {};
  if (s(pr.kind) === 'repro' || REPRO_HOST.test(hostOf(pr.url)) || REPRO_HOST.test(s(pr.host)) || /ai-input\s*=\s*no/i.test(s(pr.aiNote))) return true;
  const urls = [job.sourceLink, job.planRoomUrl, job.leadInbox && job.leadInbox.url].concat(arr(job.plansLinks).map(l => l && l.url), arr(job.links).map(l => l && l.url));
  return urls.some(u => REPRO_HOST.test(hostOf(u)));
}
/* the plan room's own words (fields, snippets) — a text that matches them is never sent */
function prWords(job){
  const out = [], seen = new Set();
  (function walk(v, d){
    if (d > 6 || out.length > 400) return;
    if (typeof v === 'string') { const n = norm(v).toLowerCase(); if (n.length >= 12 && !seen.has(n)) { seen.add(n); out.push(n); } return; }
    if (Array.isArray(v)) { v.forEach(x => walk(x, d + 1)); return; }
    if (v && typeof v === 'object') Object.keys(v).forEach(k => { if (k !== 'url' && k !== 'fetchedAt') walk(v[k], d + 1); });
  })(job && job.planRoom ? [job.planRoom.fields, job.planRoom.sourceSnippets, job.planRoom.edited, job.planRoom.docs] : [], 0);
  return out;
}
function fromPr(text, words){
  const n = norm(text).toLowerCase(); if (!n || !words.length) return false;
  return words.some(w => n.indexOf(w) > -1 || (n.length >= 12 && w.indexOf(n) > -1));
}
function tradeList(v){ return (Array.isArray(v) ? v : s(v).split(/\s*[,;\/]\s*/)).map(x => norm(x)).filter(Boolean); }

/* what a sub sees of one job, as pieces of text: { text, ai } */
function poolOf(j){
  const v = j.view || {}, full = j.full || {}, repro = reproJob(full), words = repro ? prWords(full) : [], out = [];
  const add = (t, ai) => { t = s(t); if (norm(t)) out.push({ text: t, ai: !!ai && !fromPr(t, words) }); };
  const rq = v.requirements || {};
  [v.scope, v.notes, v.bidInstructions, v.specifications, v.description, v.siteWalk && v.siteWalk.location, rq.licensesText, rq.mbeWbeText, v.materialList]
    .concat(arr(v.alternates), arr(v.unitPrices)).forEach(t => add(t, !repro));
  tradeList(v.tradesSought).concat(arr(v.trades).filter(x => typeof x === 'string')).forEach(t => add(t, !repro));
  arr(v.tradeScopes).forEach(ts => { if (ts) { add(ts.scope, true); add(ts.trade, !repro); } });
  arr(v.addenda).forEach(a => { if (a) { add(a.title, true); add(a.text, true); } });
  return { out, words };
}

/* e-mail, phone, links and dollar amounts never leave: ⟦n⟧ */
const MASK = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\$\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|million|thousand))?|\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b)/gi;
function mask(t){ const keep = []; const m = s(t).replace(MASK, x => { keep.push(x); return '⟦' + keep.length + '⟧'; }); return { m, keep }; }
function unmask(t, keep){
  const got = (s(t).match(/⟦\d+⟧/g) || []).sort().join(','), want = keep.map((x, i) => '⟦' + (i + 1) + '⟧').sort().join(',');
  if (got !== want) return null;
  return s(t).replace(/⟦(\d+)⟧/g, (x, n) => keep[+n - 1]);
}

const TOOL = { name: 'translations', description: 'Return the translation of every item, by its index.',
  input_schema: { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { i: { type: 'integer' }, t: { type: 'string' } }, required: ['i', 't'] } } }, required: ['items'] } };
function system(lang){
  return 'You translate short texts from a construction company\'s bid website (scopes of work, notes to subcontractors, addenda, questions and answers) from English to '
    + LANGS[lang] + ' for subcontractors who read Spanish. Use the plain words a Spanish-speaking construction crew in the United States uses. '
    + 'Keep exactly as written: people\'s and company names, project names, street addresses, numbers, dimensions, units, dates, sheet and spec section numbers, codes '
    + '(TPO, EPDM, HVAC, ADA, GC, PO, MBE / WBE), product and brand names, and every placeholder like ⟦1⟧ (each one exactly once). Keep the line breaks. '
    + 'Text that is already Spanish or is only a name or a code comes back unchanged. Answer only with the translations tool, one entry per item.';
}

const INFLIGHT = new Map();   /* key → Promise<string|null>: the same text is never sent twice at once from this instance */

async function translate(body, deps){
  const lang = s(body && body.lang);
  if (!LANGS[lang]) return { ok: true, ai: false, out: {} };
  const want = arr(body && body.items).slice(0, LIM.items).map(x => ({ jobId: s(x && x.jobId).slice(0, 80), text: s(x && x.text).slice(0, LIM.text) }))
    .filter(x => x.jobId && norm(x.text) && /[A-Za-z]{2,}/.test(x.text));
  if (!want.length) return { ok: true, ai: false, out: {} };

  /* 1. what this person may have translated: the sub's view of each job, its shared Q&A, GrayCo's messages to them */
  const ids = Array.from(new Set(want.map(x => x.jobId)));
  const jobs = await deps.jobsFor(ids);
  const pools = {};
  jobs.forEach(j => { pools[j.id] = poolOf(j); });
  const needQ = want.some(x => pools[x.jobId]), qWords = {};
  if (needQ) {
    let qs = []; try { qs = arr(await deps.questions()); } catch (e) { qs = []; }
    qs.forEach(q => { const p = q && pools[s(q.jobId)]; if (!p) return; if (deps.who && deps.who.isAdmin && !(q.visibility === 'public' && s(q.answer))) return;
      [q.body, q.answer].forEach(t => { if (norm(t)) p.out.push({ text: s(t), ai: !fromPr(t, p.words) }); }); });
    if (deps.messages && !(deps.who && deps.who.isAdmin)) {
      let ms = []; try { ms = arr(await deps.messages()); } catch (e) { ms = []; }
      ms.forEach(m => { const p = m && pools[s(m.jobId)]; if (p && m.senderRole !== 'sub' && norm(m.body)) p.out.push({ text: s(m.body), ai: !fromPr(m.body, p.words) }); });
    }
  }
  const ok = [];
  want.forEach(x => {
    const p = pools[x.jobId]; if (!p) return;
    const fits = t => { const n = norm(t).toLowerCase(); const hits = n ? p.out.filter(e => norm(e.text).toLowerCase().indexOf(n) > -1) : []; return hits.length > 0 && hits.every(e => e.ai); };
    /* the whole text is part of what the sub sees — or, for notes the page shows with some lines left out, every line is */
    const lines = s(x.text).split(/\n+/).filter(l => norm(l));
    if ((fits(x.text) || (lines.length > 1 && lines.every(fits))) && !fromPr(x.text, p.words)) ok.push(x.text);
  });
  const uniq = Array.from(new Set(ok));
  if (!uniq.length) return { ok: true, ai: false, out: {} };

  /* 2. the cache: one translation per text and language, kept */
  const out = {}, keyed = uniq.map(t => ({ t, k: keyOf(lang, t) }));
  const byKey = {};
  for (let i = 0; i < keyed.length; i += 50) {
    let rows = [];
    try { rows = await deps.listRows([deps.eq('collection', 'xlate'), deps.inList('id', keyed.slice(i, i + 50).map(x => x.k))]); } catch (e) { rows = []; }
    rows.forEach(r => { if (r && r.data && s(r.data.t)) byKey[s(r.id)] = s(r.data.t); });
  }
  const miss = [];
  keyed.forEach(x => { if (byKey[x.k]) out[x.t] = byKey[x.k]; else miss.push(x); });
  const AI = deps.ai || require('./ai.js');
  if (!miss.length || !AI.ready()) return { ok: true, ai: AI.ready(), out, more: false };

  /* 3. the rest: texts another request is translating right now are waited for; one AI call for a batch of new ones */
  const waits = [], fresh = [];
  miss.forEach(x => { if (INFLIGHT.has(x.k)) waits.push(x); else fresh.push(x); });
  const batch = []; let chars = 0;
  for (const x of fresh) { if (batch.length >= LIM.batch || (batch.length && chars + x.t.length > LIM.batchChars)) break; batch.push(x); chars += x.t.length; }
  const more = fresh.length > batch.length;
  if (batch.length) {
    const job = (async () => {
      const ms = batch.map(x => mask(x.t));
      const r = await AI.ask({ system: system(lang), tool: TOOL, maxTokens: 8000, timeoutMs: 22000,
        content: [{ type: 'text', text: 'Translate each item\'s "text". Items (JSON):\n' + JSON.stringify(ms.map((m, i) => ({ i, text: m.m }))) }] }).catch(() => ({ ok: false }));
      const got = {};
      if (r && r.ok && r.out && Array.isArray(r.out.items)) r.out.items.forEach(it => {
        const i = Number(it && it.i); if (!(i >= 0 && i < batch.length) || typeof (it && it.t) !== 'string' || !it.t.trim()) return;
        if (it.t.length > batch[i].t.length * 4 + 200) return;
        const back = unmask(it.t, ms[i].keep); if (back != null) got[batch[i].k] = back;
      });
      const rows = batch.filter(x => got[x.k]).map(x => ({ collection: 'xlate', id: x.k, data: { lang, t: got[x.k], n: norm(x.t).length, at: new Date().toISOString() } }));
      if (rows.length) { try { await deps.upsertRows(rows, 'bid site translation'); } catch (e) { /* shown now, translated again next time */ } }
      return got;
    })();
    batch.forEach(x => INFLIGHT.set(x.k, job.then(g => g[x.k] || null)));
    try { const got = await job; batch.forEach(x => { if (got[x.k]) out[x.t] = got[x.k]; }); }
    finally { batch.forEach(x => INFLIGHT.delete(x.k)); }
  }
  for (const x of waits) { try { const v = await INFLIGHT.get(x.k); if (v) out[x.t] = v; } catch (e) {} }
  return { ok: true, ai: true, out, more };
}

module.exports = { translate, reproJob, mask, unmask, keyOf, DICT, _t: { poolOf, prWords, fromPr } };
