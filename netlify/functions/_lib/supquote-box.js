/* ============================================================================
   GrayCo — SUPPLIER QUOTES ON bids@: READ, FILE, CONFIRM, MOVE.   netlify/functions/_lib/supquote-box.js   (patch SUPQUOTE)

   bid-inbox.js hands every bids@ e-mail here FIRST (look) — a vendor's quote / order / invoice for materials is the 4th kind:
     look(mail, deps)          → { kind: 'sure' | 'maybe' | 'no', text, cls, vendor } — the words of the e-mail + its PDFs (_lib/pdftext.js);
                                 a photo / scanned PDF only through the AI reader (_lib/ai.js, ANTHROPIC_API_KEY) and only to COPY its
                                 words — the rules below decide what it is and which job it is for.
     file(mail, look, deps)    → one row in the bid inbox's private table "gc_supplier_quotes":
                                   · one CERTAIN job → filed on it ("PO/Job: Bell Tower Cabins = job name 'Bell Tower Cabins' · open job")
                                   · a close call → state 'confirm' with the top 3 (one click)
                                   · no job → state 'unsorted' with suggestions
                                   · 'maybe' (not sure it is a vendor's paper) → state 'maybe'; the e-mail ALSO waits in "Unsorted bids@
                                     mail" with the suggested kind — never a silent guess
                                 + in-CRM To-Dos only (the job's PM, the office): no text, no e-mail, never the vendor or a customer.
     api(who, method, qs, body, deps) → GET the rows (staff by role) · POST confirm / move / status / archive (logged; archive, never purge).
   deps = { kvGet, kvCas, storeFile, crmData, portalJobs, kvListUpdate (gc_office_tasks), supAccounts, ai, now, markBidsRow, bidsRowId }
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const Q = require('./supquote.js');
const KEY = Q.KEY;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function clip(v, n){ v = s(v); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function nowIso(deps){ return new Date(deps && deps.now ? deps.now() : Date.now()).toISOString(); }
function SB(){ return require('./subbids.js'); }
function idOf(mail){ return 'SQ-' + crypto.createHash('sha256').update(s(mail.messageId) || s(mail.id) || (s(mail.from && mail.from.email) + '|' + s(mail.subject) + '|' + s(mail.date))).digest('hex').slice(0, 16); }

/* ── the words ── */
const AI_PROMPT = 'Copy every word and number printed on this document as plain text, one printed line per line, in reading order, the cells of a table row on one line separated by two spaces. Copy only what is printed: do not add, total, correct or explain anything.';
async function aiText(f, deps){
  const ai = (deps && deps.ai) || require('./ai.js');
  if (!ai.ready() || !f.buf || f.buf.length > 8 * 1024 * 1024) return '';
  const isPdf = /pdf/i.test(s(f.type)), isImg = /^image\/(jpeg|png|gif|webp)$/i.test(s(f.type));
  if (!isPdf && !isImg) return '';
  try {
    const r = await ai.ask({ content: [{ type: isPdf ? 'document' : 'image', source: { type: 'base64', media_type: isPdf ? 'application/pdf' : s(f.type).toLowerCase(), data: f.buf.toString('base64') } }, { type: 'text', text: AI_PROMPT }], maxTokens: 4000, timeoutMs: 40000 });
    return r && r.ok ? s(r.text || (r.out && r.out.text)).slice(0, 30000) : '';
  } catch (e) { return ''; }
}
/* the AI copies words only off a photo / scan that plausibly IS a vendor's paper (the subject, body or file name says quote / PO / order /
   invoice / pricing, or a lone photo) — never a plan set, never more than 2 files, never a file over 4 MB */
const HINT = /\b(quote|quotation|qte|p\.?o\.?|purchase\s+order|order|invoice|pricing|price|materials?)\b/i;
async function wordsOf(mail, deps){
  const PT = require('./pdftext.js');
  const out = { text: '', files: [], unreadable: false };
  const files0 = arr(mail.files), hint = HINT.test(s(mail.subject) + ' ' + s(mail.text).slice(0, 600) + ' ' + files0.map(function(f){ return s(f.name); }).join(' '));
  const lonePhoto = files0.length === 1 && /^image\//i.test(s(files0[0].type));
  let aiLeft = hint || lonePhoto ? 2 : 0;
  for (const f of arr(mail.files).slice(0, 8)) {
    let t = '', via = '';
    if (/pdf/i.test(s(f.type)) || /\.pdf$/i.test(s(f.name))) { try { t = PT.text(f.buf, { maxChars: 30000 }); } catch (e) { t = ''; } via = t ? 'pdf' : ''; }
    if (!t && (/pdf|^image\//i.test(s(f.type))) && aiLeft > 0 && f.buf && f.buf.length <= 4 * 1024 * 1024) { aiLeft--; t = await aiText(f, deps); via = t ? 'ai' : ''; }
    if (!t && (/pdf|^image\//i.test(s(f.type)))) out.unreadable = true;
    if (!t && /^image\//i.test(s(f.type))) out.unreadablePhoto = true;
    out.files.push({ name: s(f.name), via: via, chars: t.length });
    if (t) out.text += '\n' + t;
  }
  return out;
}
/* is this bids@ e-mail a vendor's materials paper? */
async function look(mail, deps){
  if (/\bbids\+unsubscribe@/i.test(s(mail.text))) return { kind: 'no' };   /* GrayCo's own mailing to subs */
  const m2 = SB().unforward(mail), staff = SB().isStaffEmail(m2.from && m2.from.email);
  const w = await wordsOf(mail, deps);
  const body = s(m2.text).replace(/\n>.*$/s, '');
  const text = s(m2.subject) + '\n' + body.slice(0, 8000) + '\n' + w.text;
  let vendor = '', account = false;
  try { const SUP = require('./suppliers.js'); let ac = {}; try { ac = deps && deps.supAccounts ? (await deps.supAccounts()) || {} : {}; } catch (e) { ac = {}; }
    const a = SUP.accountFor({ email: staff ? '' : m2.from.email, name: staff ? '' : m2.from.name, text: text.slice(0, 4000) }, SUP.accounts(ac)); if (a) { vendor = a.name; account = true; } } catch (e) {}
  if (!vendor && w.text) vendor = Q.letterhead(w.text);   /* the paper's own letterhead (never GrayCo's bill-to block) */
  if (!vendor && !staff) { const sn = SB().subName(m2); vendor = s(sn.company) || s(m2.from.name); }
  if (!vendor) vendor = Q.letterhead(body);
  /* a photo nobody could read is only "maybe a supplier quote" when GrayCo staff sent it themselves (the owner's phone picture) or it is
     from a supplier account — never a sub's bid (a staff forward of a sub's quote keeps the sub-bid path) */
  const unreadable = !!w.unreadablePhoto && !w.text && ((staff && !m2.fwdBy) || account);
  const cls = Q.classify(text, { vendor: vendor, unreadable: unreadable, subject: m2.subject, files: mail.files });
  return { kind: cls.kind, cls: cls, text: text, docText: w.text || body, vendor: vendor, m2: m2, words: w, staff: staff };
}

/* ── the people to tell (in the CRM only) ── */
function pmOf(data, pid){
  const p = arr(data && data.projects).find(function(x){ return s(x.id) === s(pid); }); if (!p) return null;
  const n = low(p.pm || p.projectManager); if (!n) return null;
  const u = arr(data.users).find(function(x){ return x && x.active !== false && low(x.name) === n && s(x.email); });
  return u ? { name: s(u.name), email: low(u.email) } : { name: s(p.pm || p.projectManager), email: '' };
}
async function todo(deps, item){
  if (!deps || !deps.kvListUpdate) return false;
  const has = function(l){ return l.some(function(t){ return t && s(t.id) === item.id; }); };
  try { return !!(await deps.kvListUpdate('gc_office_tasks', function(l){ return has(l) ? null : { list: l.concat([item]), check: has }; })).ok; } catch (e) { return false; }
}
async function closeTodo(deps, id, why, at){
  if (!deps || !deps.kvListUpdate) return;
  try { await deps.kvListUpdate('gc_office_tasks', function(l){ const t = l.find(function(x){ return x && s(x.id) === id && !x.done; }); if (!t) return null; t.done = true; t.doneAt = t.updatedAt = at; t.resolution = clip(why, 120); return { list: l, check: function(l2){ return l2.some(function(x){ return x && s(x.id) === id && x.done; }); } }; }); } catch (e) {}
}
function what(x){ return ({ quote: 'quote', order: 'order', invoice: 'invoice' })[x.docKind] || 'quote'; }
/* filed on a job → the job's PM (personal To-Do) + the office (To-Do). Never an amount in a To-Do. */
async function tellFiled(x, data, deps, at, by){
  const pm = pmOf(data, x.pid);
  const label = '🧾 Supplier ' + what(x) + ' filed on ' + clip(x.jobName, 70) + ' — ' + clip(x.vendor || 'a vendor', 50) + (x.quoteNo ? ' #' + clip(x.quoteNo, 24) : '');
  const note = (by ? 'Filed by ' + by + '. ' : 'Matched by the CRM: ' + clip(x.match && x.match.why, 220) + '. ') + 'Open the job → 🧾 Supplier quotes & orders (staff only — prices are never shown to subs or customers). Wrong job? Move it there.';
  const out = { pm: false, office: false };
  if (pm && pm.email) out.pm = await todo(deps, { id: 'supq_pm_' + x.id + (x.moves && x.moves.length ? '_' + x.moves.length : ''), kind: 'supquote', sqId: x.id, pid: x.pid, label: label, note: note, assignees: [pm.email], assignee: pm.name, personal: true, prio: 'med', due: at.slice(0, 10), addedBy: 'bids@ (supplier quotes)', addedAt: at, updatedAt: at, done: false });
  out.office = await todo(deps, { id: 'supq_' + x.id + (x.moves && x.moves.length ? '_' + x.moves.length : ''), kind: 'supquote', sqId: x.id, pid: x.pid, label: label, note: note, prio: 'low', addedBy: 'bids@ (supplier quotes)', addedAt: at, updatedAt: at, done: false });
  return out;
}
async function tellPick(x, deps, at){
  const label = (x.state === 'maybe' ? '🧾 Is this a supplier quote? ' : '🧾 Which job is this supplier ' + what(x) + ' for? ') + clip(x.vendor || x.from && (x.from.name || x.from.email) || 'a vendor', 50) + (x.po ? ' — "' + clip(x.po, 60) + '"' : '');
  const note = (x.state === 'confirm' ? 'Close call: ' + x.top.map(function(t){ return t.name; }).join(' · ') + '. ' : x.state === 'maybe' ? 'It may be a vendor\'s paper (' + clip(x.cls && x.cls.why, 160) + '). ' : 'No job matched. ') + 'CRM → Leads → 📨 Sub bids → 🧾 Supplier quotes: one click on the right job.';
  return todo(deps, { id: 'supq_pick_' + x.id, kind: 'supquote_pick', sqId: x.id, label: label, note: note, prio: 'med', addedBy: 'bids@ (supplier quotes)', addedAt: at, updatedAt: at, done: false });
}

/* ── file one e-mail ── */
async function file(mail, lk, deps){
  const id = idOf(mail), at = nowIso(deps);
  if (arr(await deps.kvGet(KEY)).some(function(x){ return x.id === id; })) return { ok: true, already: true, id: id };
  const doc = Q.read(lk.docText, { vendor: lk.vendor });
  const m2 = lk.m2 || mail;
  doc.subject = s(m2.subject); doc.fileName = s((arr(mail.files)[0] || {}).name);
  doc.vendorKey = Q.vendorKey(doc.vendor, lk.staff ? '' : m2.from && m2.from.email);
  let data = {}; try { data = (await deps.crmData()) || {}; } catch (e) { data = {}; }
  const history = arr(await deps.kvGet(KEY));
  const m = Q.match(doc, data, { history: history });
  let bid = null; try { bid = Q.matchBidJob(doc, deps.portalJobs ? await deps.portalJobs() : []); } catch (e) { bid = null; }
  /* a job still being BID on the bid site (no won CRM job it is certainly for): the vendor's price is a material quote for our bid —
     it keeps the bid site's path (📨 Sub bids → the bid job), exactly as before */
  if (bid && lk.kind === 'sure' && !deps.bidsRowId && (m.state !== 'filed' || /bid|estimat|pipeline|proposal|quoted|lead/i.test(s(m.best && m.best.status)))) return { ok: true, skip: 'bidjob', bidJobId: bid.id, bidJobTitle: bid.title };
  const files = [];
  for (const f of arr(mail.files)) { let st = { ref: '', stored: false }; try { st = await deps.storeFile(f.buf, f.type, f.name); } catch (e) {} files.push({ name: s(f.name), type: s(f.type), size: f.size || (f.buf ? f.buf.length : 0), ref: st.ref || '', stored: !!st.stored, sha: st.hash || '' }); }
  const state = lk.kind === 'maybe' ? 'maybe' : m.state;
  const x = Object.assign({ id: id, at: at, via: 'bids@', mid: s(mail.messageId).slice(0, 300), from: { email: low(m2.from && m2.from.email), name: s(m2.from && m2.from.name) }, fwdBy: m2.fwdBy || undefined,
    subject: clip(m2.subject, 240), files: files, read: lk.words ? lk.words.files : [] }, doc, {
    state: state, pid: state === 'filed' ? m.best.pid : '', jobName: state === 'filed' ? m.best.name : '',
    bidJobId: bid ? bid.id : '', bidJobTitle: bid ? bid.title : '', bidsRowId: s(deps.bidsRowId),
    match: { how: state === 'filed' ? 'auto' : '', why: m.why, score: m.best ? m.best.score : 0 },
    top: m.top.map(function(t){ return { pid: t.pid, name: t.name, score: t.score, why: t.why }; }),
    cls: { kind: lk.cls.kind, why: lk.cls.why, signals: lk.cls.signals, labor: lk.cls.labor },
    moves: [], log: [{ at: at, op: 'in', by: 'bids@', what: state === 'filed' ? 'filed on ' + m.best.name + ' — ' + m.why : state + ' — ' + m.why }], archived: false });
  if (x.status == null) x.status = Q.STATUS_OF[x.docKind] || 'Quote';
  await deps.kvCas(KEY, function(v){ const l = arr(v); if (l.some(function(y){ return y.id === id; })) return undefined; return l.concat([x]); });
  const told = state === 'filed' ? await tellFiled(x, data, deps, at, '') : { pick: await tellPick(x, deps, at) };
  return { ok: true, id: id, state: state, pid: x.pid, job: x.jobName, why: m.why, top: x.top.map(function(t){ return t.name; }), told: told };
}

/* ── the CRM side: ?supquotes ── */
function J(code, body){ return { code: code, body: body }; }
async function api(who, method, qs, body, deps){
  if (!Q.canSee(who)) return J(403, { error: 'Supplier quotes (with prices) are for GrayCo staff only.' });
  if (method === 'GET') {
    const all = arr(await deps.kvGet(KEY));
    let list = all.filter(function(x){ return qs.archived === '1' || !x.archived; });
    if (s(qs.pid)) list = list.filter(function(x){ return s(x.pid) === s(qs.pid); });
    let data = {}; try { data = (await deps.crmData()) || {}; } catch (e) {}
    const jobs = arr(data.projects).filter(function(p){ return s(p.id) && p.deleted !== true && !/complete|closed|lost|cancel|archiv/i.test(s(p.status)); }).map(function(p){ return { pid: s(p.id), name: s(p.name || p.title || p.client) }; }).sort(function(a, b){ return a.name < b.name ? -1 : 1; }).slice(0, 600);
    return J(200, { ok: true, items: list.slice(-400).reverse(), jobs: jobs, open: list.filter(function(x){ return /^(confirm|unsorted|maybe)$/.test(x.state); }).length });
  }
  const op = s(body && body.op), id = s(body && body.id), at = nowIso(deps), by = s(who.name) || s(who.email);
  let data = {}; try { data = (await deps.crmData()) || {}; } catch (e) {}
  const proj = function(pid){ return arr(data.projects).find(function(p){ return s(p.id) === s(pid) && p.deleted !== true; }) || null; };
  let err = '', out = null, before = null;
  if ((op === 'confirm' || op === 'move') && !proj(body.pid)) return J(400, { error: 'Pick the job (it was not found).' });
  if (op === 'status' && Q.STATUSES.indexOf(s(body.status)) < 0) return J(400, { error: 'Status is Quote, Ordered or Invoiced.' });
  if (['confirm', 'move', 'status', 'archive'].indexOf(op) < 0) return J(400, { error: 'Unknown action.' });
  await deps.kvCas(KEY, function(v){
    const l = arr(v), x = l.find(function(y){ return y.id === id; });
    if (!x) { err = 'No such supplier quote.'; return undefined; }
    before = JSON.parse(JSON.stringify(x));
    x.log = arr(x.log);
    if (op === 'confirm') {
      if (x.state === 'filed') { err = 'It is already on ' + x.jobName + ' — use Move.'; return undefined; }
      const p = proj(body.pid);
      x.state = 'filed'; x.pid = s(p.id); x.jobName = s(p.name || p.title || p.client); x.archived = false;
      x.match = { how: 'confirmed', why: 'picked by ' + by + (x.top.some(function(t){ return t.pid === x.pid; }) ? ' (CRM suggestion: ' + (x.top.find(function(t){ return t.pid === x.pid; }).why || '') + ')' : ''), score: (x.match && x.match.score) || 0, by: by, at: at };
      x.log.push({ at: at, op: 'confirm', by: by, what: 'filed on ' + x.jobName });
    } else if (op === 'move') {
      if (x.state !== 'filed') { err = 'Pick its job first (it is not on a job yet).'; return undefined; }
      const p = proj(body.pid); if (s(p.id) === s(x.pid)) { err = 'It is already on that job.'; return undefined; }
      const mv = { at: at, by: by, from: { pid: x.pid, name: x.jobName }, to: { pid: s(p.id), name: s(p.name || p.title || p.client) }, why: clip(body.why, 200) };
      x.moves = arr(x.moves).concat([mv]); x.pid = mv.to.pid; x.jobName = mv.to.name;
      x.match = { how: 'moved', why: 'moved by ' + by + ' from ' + mv.from.name + (mv.why ? ' — ' + mv.why : ''), score: 0, by: by, at: at };
      x.log.push({ at: at, op: 'move', by: by, what: 'moved from ' + mv.from.name + ' to ' + mv.to.name + (mv.why ? ' — ' + mv.why : '') });
    } else if (op === 'status') {
      if (x.status === s(body.status)) return undefined;
      x.log.push({ at: at, op: 'status', by: by, what: s(x.status) + ' → ' + s(body.status) }); x.status = s(body.status);
    } else if (op === 'archive') {
      if (x.archived) return undefined;
      x.archived = true; x.archivedAt = at; x.archivedBy = by; x.archivedWhy = clip(body.why, 200);
      x.log.push({ at: at, op: 'archive', by: by, what: 'archived' + (x.archivedWhy ? ' — ' + x.archivedWhy : '') });
    }
    x.updatedAt = at; out = x; return l;
  });
  if (err) return J(400, { error: err });
  if (!out) return J(200, { ok: true, same: true });
  if (op === 'confirm' || op === 'move') {
    await closeTodo(deps, 'supq_pick_' + out.id, 'filed on ' + out.jobName + ' by ' + by, at);
    if (before && before.state === 'maybe' && deps.markBidsRow) { try { await deps.markBidsRow(before.bidsRowId, by, out.id); } catch (e) {} }
    await tellFiled(out, data, deps, at, by);
  }
  if (op === 'archive') await closeTodo(deps, 'supq_pick_' + out.id, 'archived by ' + by, at);
  return J(200, { ok: true, item: out });
}

module.exports = { KEY, look, file, api, wordsOf, idOf, pmOf, AI_PROMPT };
