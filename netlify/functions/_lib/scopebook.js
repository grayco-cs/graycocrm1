/* netlify/functions/_lib/scopebook.js — patch ESTFIX5: the owner's SCOPE SELL-PRICE BOOK, learned only from what GrayCo SENT.
   gc_kv "gc_autotakeoff_scopebook" = { list: [entry], at } (the gc_autotakeoff prefix: staff-only — autotakeoff-core isInternalKey;
   the bid site, the sub portal and the customer portal never read it; prices are stripped for anyone without the price role).
   An entry (estfix-core bookEntries): { scope, desc, kind: 'lump' | 'unit', qty, unit, sell, unitSell, job, jobName, date, estId, src }.

     learnSent(core, sent)     estpdf.record calls it when an estimate version goes out (status 'sent'): that estimate's lines as the
                               staff left them (their edited prices / scope lines) → the book. Best effort, never blocks a send.
     buildFromSent(deps, opt)  ⚙ "Build the price book from sent proposals" (Admin / estimator): every sent estimate (gc_est_sent) →
                               its estimate's lines, else the sent PDF's own priced lines (pdftext → proposalLines).
   Nothing here sends anything, invents a price, or logs an amount. */
'use strict';
const EF = require('../../../estfix-core.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
const KEY = EF.BOOK_KEY;

async function save(deps, entries){
  if (!arr(entries).length) return { ok: true, added: 0 };
  for (let i = 0; i < 4; i++) {
    const row = await deps.kvGet(KEY).catch(() => null), prev = row && row.value && Array.isArray(row.value.list) ? row.value.list : [];
    const next = { list: EF.bookAdd(prev, entries), at: deps.now ? deps.now() : new Date().toISOString() };
    if (await deps.kvPut(KEY, next, row ? row.at : '')) return { ok: true, added: entries.length, size: next.list.length };
  }
  return { ok: false, error: 'busy' };
}
function estName(est, data){ const p = arr(data && data.projects).find(x => x && s(x.id) === s(est && est.pid)); return s(est && est.name) || s(p && (p.name || p.title)) || 'job'; }
/* one sent estimate → book entries (its own stated line amounts only) */
function entriesOf(est, sent, data){
  const lines = EF.linesFromEstimate(est);
  return EF.bookEntries(lines, { job: s(est.pid || est.id), jobName: estName(est, data), date: s(sent && sent.sentAt || est.sentAt || est.date).slice(0, 10), estId: s(est.id), src: 'estimate' });
}
async function learnSent(core, sent, depsIn){
  try {
    if (!sent || sent.status !== 'sent' || !s(sent.estId)) return { ok: false };
    const data = await core.crmData(true).catch(() => null), est = arr(data && data.estimates).find(e => e && s(e.id) === s(sent.estId));
    if (!est) return { ok: false, why: 'estimate not found' };
    const deps = depsIn || require('./autotakeoff.js').realDeps();
    return await save(deps, entriesOf(est, sent, data));
  } catch (e) { return { ok: false }; }
}
async function buildFromSent(deps, opt){
  opt = opt || {};
  const sent = arr(await deps.kvList('gc_est_sent').catch(() => [])).filter(x => x && x.status === 'sent' && s(x.estId));
  const ests = arr(await deps.kvList('estimates').catch(() => [])), projects = arr(await deps.kvList('projects').catch(() => []));
  const data = { estimates: ests, projects: projects }, done = {}, all = []; let fromPdf = 0, fromEst = 0;
  for (const x of sent.slice(-600).reverse()) {
    if (done[x.estId]) continue; done[x.estId] = 1;
    const est = ests.find(e => e && s(e.id) === s(x.estId));
    let got = est ? entriesOf(est, x, data) : [];
    if (got.length) fromEst++;
    else if (opt.readPdf && /^sb:crm-files\//.test(s(x.ref)) && fromPdf < (opt.maxPdfs || 40)) {
      const pdf = await opt.readPdf(x.ref).catch(() => null);
      if (pdf && pdf.ok) { const lines = EF.proposalLines(require('./pdftext.js').text(pdf.buf, { maxChars: 60000 }));
        got = EF.bookEntries(lines, { job: s(x.pid || x.estId), jobName: s(x.name) || estName({ pid: x.pid }, data), date: s(x.sentAt).slice(0, 10), estId: s(x.estId), src: 'proposal' }); if (got.length) fromPdf++; }
    }
    all.push(...got);
  }
  const r = await save(deps, all);
  return Object.assign({ fromEstimates: fromEst, fromPdfs: fromPdf, entries: all.length }, r);
}
async function list(deps){ const row = await deps.kvGet(KEY).catch(() => null); return arr(row && row.value && row.value.list); }
module.exports = { KEY, save, learnSent, buildFromSent, list, entriesOf };
