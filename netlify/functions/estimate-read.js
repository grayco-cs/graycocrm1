// netlify/functions/estimate-read.js — patch ESTANY (owner 12/14, GrayCo Field 📐 New estimate: "That make estimate button should also
// accept any form of estimate and be able to create our own template from that. Whether that's a text a screenshot a basic phone notes.
// As long as it has info in it it should read and make estimate in our template simply from attaching document").
// The phone's 📐 New estimate sends what was pasted / typed (phone notes, a text message, another company's estimate as words — a PDF /
// Word file is turned into words on the phone first by patch ESTIN's file reader) or a picture (a screenshot, a photo of a handwritten
// or printed estimate, a scanned PDF) here ONCE; the existing AI helper (_lib/ai.js — the same key and the same caller contract-read.js
// and sub-doc-read.js use) writes out what the paper SAYS: the customer, the job address, the scope lines grouped by trade / room, a
// quantity and unit only when written, a price only when written. The phone then lays it into GrayCo's own estimate (patch QUICKEST).
// NO GUESSING (the owner's standing rules): a quantity or a price the reader gives is kept only when that exact number is in the words
// that were sent (or, for a picture, in the reader's own word-for-word copy of the paper); everything else comes back empty. Nothing
// is priced here, nothing is saved here, nobody is contacted.
//
//   POST { text?, image?: { media, data (base64) }, pdf?: { data (base64) }, name? } → { ok, read: { state: 'ok'|'none'|'nokey'|'err',
//        customer: { name, phone, email }, address, project, sections: [{ trade, room, lines: [{ desc, qty, unit, kind, price, per }] }],
//        exclusions, theirTotal, sourceText, why } }
//   GET  ?ping=1 → { ok, ready }
// Staff only: signed in to the CRM and an admin, the office, a PM or an estimator by role (never crew / field / the Marketing Manager).
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function clip(v, n){ const t = s(v).replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function num(v){ const x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : NaN; }
function r2(v){ return Math.round(v * 100) / 100; }
const JH = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
function J(code, body){ return { statusCode: code, headers: JH, body: JSON.stringify(body) }; }
function AI(){ return require('./_lib/ai.js'); }   /* looked up at call time (tests replace ask) */
function CR(){ return require('./contract-read.js'); }
const NOKEY = 'server reader not set up (ANTHROPIC_API_KEY is not set on Netlify)';
const EST_RX = /estimat/i;

/* ── who may ask: contract-read's rule (admin, office, PM) + an estimator (by role / profile — never by name) ── */
async function allowed(who){
  if (!who || who.ok === false) return false;
  if (who.marketing === true || low(who.role) === 'marketing') return false;
  try { if (await CR()._t.allowed(who)) return true; } catch (e) {}
  const OA = require('./_lib/office-access.js');
  let row = null; try { row = await OA.staffRow(who.email); } catch (e) { row = null; }
  if (row && (row.active === false || low(row.profile) === 'marketing' || row.mkt_active === true)) return false;
  if (EST_RX.test(s(who.role)) || (row && (EST_RX.test(s(row.role)) || EST_RX.test(s(row.profile))))) return true;
  if (row && s(row.profile)) return false;
  let users = []; try { users = arr(await OA.people()); } catch (e) { users = []; }
  return users.some(function(u){ return u && u.active !== false && low(u.email) === low(who.email) && EST_RX.test(s(u.role)); });
}

/* ── the numbers written in a piece of text ("28", "1,250.00", "$4,500", "3.5") ── */
function numbersIn(t){
  const out = {}, rx = /\d[\d,]*(?:\.\d+)?/g; let m;
  while ((m = rx.exec(String(t || '')))) { const v = num(m[0]); if (isFinite(v)) out[String(r2(v))] = 1; }
  return out;
}
function written(v, set){ const x = num(v); return isFinite(x) && x > 0 && !!set[String(r2(x))]; }

const KINDS = { material: 1, labor: 1, other: 1 };
/* the reader's answer → the CRM's: every quantity / price checked against the words; nothing made up */
function judge(out, sentText){
  out = out || {};
  const src = s(sentText) || s(out.source_text), set = numbersIn(src);
  const drop = { qty: 0, price: 0 };
  const sections = arr(out.sections).slice(0, 30).map(function(sec){
    const lines = arr(sec && sec.lines).slice(0, 80).map(function(l){
      const desc = clip(l && l.description, 240); if (!desc) return null;
      let qty = l && l.quantity != null ? num(l.quantity) : NaN, price = l && l.price != null ? num(l.price) : NaN;
      if (isFinite(qty) && !written(qty, set)) { qty = NaN; drop.qty++; }
      if (isFinite(price) && !written(price, set)) { price = NaN; drop.price++; }
      const unit = isFinite(qty) ? clip(l && l.unit, 16) : '';
      return { desc: desc, qty: isFinite(qty) && qty > 0 ? r2(qty) : null, unit: unit, kind: KINDS[low(l && l.kind)] ? low(l.kind) : 'other',
        price: isFinite(price) && price > 0 ? r2(price) : null, per: isFinite(price) && low(l && l.price_basis) === 'unit' && isFinite(qty) ? 'unit' : (isFinite(price) ? 'line' : '') };
    }).filter(Boolean);
    let sp = sec && sec.price != null ? num(sec.price) : NaN; if (isFinite(sp) && !written(sp, set)) { sp = NaN; drop.price++; }   /* patch ONEPRICE: the price the paper writes for the whole trade */
    return { trade: clip(sec && sec.trade, 60) || 'Scope of work', room: clip(sec && sec.room, 60), lines: lines, price: isFinite(sp) && sp > 0 ? r2(sp) : null };
  }).filter(function(x){ return x.lines.length; });
  let tot = out.their_total != null ? num(out.their_total) : NaN; if (isFinite(tot) && !written(tot, set)) { tot = NaN; drop.price++; }
  const read = { state: sections.length ? 'ok' : 'none',
    customer: { name: clip(out.customer_name, 80), phone: clip(out.customer_phone, 30), email: clip(out.customer_email, 80) },
    address: clip(out.job_address, 160), project: clip(out.project, 120), sections: sections,
    exclusions: arr(out.exclusions).map(function(x){ return clip(x, 200); }).filter(Boolean).slice(0, 20),
    theirTotal: isFinite(tot) && tot > 0 ? r2(tot) : null, sourceText: clip(src, 6000), dropped: drop,
    why: sections.length ? '' : (clip(out.notes, 160) || 'no scope of work could be read') };
  return read;
}

const LINE = { type: 'object', properties: {
  description: { type: 'string', description: 'the work or the material, in the paper\'s own words (shortened, no prices in it)' },
  quantity: { type: ['number', 'null'], description: 'only when the paper writes a quantity for this line (28 squares → 28); null when none is written. Never work one out.' },
  unit: { type: 'string', description: 'the unit written with that quantity (SQ, SF, LF, EA, sheets, gal, hrs …); "" when none' },
  kind: { type: 'string', enum: ['material', 'labor', 'other'], description: 'material = a thing bought (shingles, drywall sheets, paint); labor = work done (install, tear off, paint, hang, demo); other = a fee, a permit, a dumpster, unclear' },
  price: { type: ['number', 'null'], description: 'only a price the paper writes FOR THIS LINE, as a plain number; null when none' },
  price_basis: { type: 'string', enum: ['unit', 'line', ''], description: 'unit = the price is per unit ($/SQ); line = the price is the whole line' } },
  required: ['description', 'quantity', 'kind', 'price'] };
const TOOL = { name: 'estimate_read', description: 'What this estimate, quote, scope, note or text message says about a construction job.',
  input_schema: { type: 'object', properties: {
    customer_name: { type: 'string', description: 'the customer / homeowner / client named ("" when none)' },
    customer_phone: { type: 'string', description: '"" when none' }, customer_email: { type: 'string', description: '"" when none' },
    job_address: { type: 'string', description: 'the job / property address as written ("" when none)' },
    project: { type: 'string', description: 'a short job title only when the paper gives one ("Kitchen remodel"); "" when not' },
    sections: { type: 'array', description: 'the scope of work grouped by trade or room, in the paper\'s order', items: { type: 'object', properties: {
      trade: { type: 'string', description: 'the trade (Roofing, Drywall, Painting, Flooring, Plumbing …) or the heading the paper uses' },
      room: { type: 'string', description: 'the room or area when the paper groups by room ("Kitchen", "Master bath"); "" when not' },
      price: { type: ['number', 'null'], description: 'only when the paper writes one price for this whole trade or heading; null when none (never the grand total, never a sum you worked out)' },
      lines: { type: 'array', items: LINE } }, required: ['trade', 'lines'] } },
    exclusions: { type: 'array', items: { type: 'string' }, description: 'what the paper says is NOT included' },
    their_total: { type: ['number', 'null'], description: 'the paper\'s own grand total when one is written; null when not' },
    source_text: { type: 'string', description: 'for a picture or scan: the paper\'s words copied out exactly, line by line, every number as written; "" for typed text' },
    notes: { type: 'string', description: 'one short line when nothing could be read: why' } },
    required: ['sections', 'customer_name', 'job_address'] } };
const PROMPT = 'A construction company (GrayCo Construction Services) was given this to turn into its own estimate: it may be another company\'s estimate or ' +
  'quote, a handwritten note, phone notes, a text message or a screenshot. Call the estimate_read tool once. Copy only what is written — never guess, never ' +
  'add work that is not written, never work out a quantity or a price. A quantity or a price is filled ONLY when that number is written for that line; ' +
  'otherwise null. Keep the paper\'s order; group the lines under their trade or room. Leave out greetings, sign-offs and the paper\'s own company details.';

async function read(o){
  const ai = AI();
  if (!ai.ready()) return { state: 'nokey', why: NOKEY };
  const text = s(o.text).slice(0, 60000), content = [];
  if (o.image && o.image.data) content.push({ type: 'image', source: { type: 'base64', media_type: o.image.media, data: o.image.data } });
  if (o.pdf && o.pdf.data) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: o.pdf.data } });
  if (!content.length && !text) return { state: 'none', why: 'nothing was sent' };
  content.push({ type: 'text', text: PROMPT + (o.name ? ' (File name: ' + clip(o.name, 120) + ')' : '') + (text ? '\n\nTHE WORDS:\n' + text : '') });
  const r = await ai.ask({ tool: TOOL, maxTokens: 6000, effort: 'medium', timeoutMs: 25000, content: content });
  if (!r || !r.ok) { const w = s(r && r.why); return /ANTHROPIC_API_KEY/.test(w) ? { state: 'nokey', why: NOKEY } : { state: 'err', why: clip(w || 'the server reader did not answer', 120) }; }
  /* the words to check against: what was typed, plus (for a picture / scan) the reader's own copy of the paper */
  return judge(r.out, [text, (o.image || o.pdf) && r.out ? s(r.out.source_text) : ''].filter(Boolean).join('\n'));
}

/* ── patch QEQUOTE (owner 12/23: "when making a basic estimate I should be able to send in PDFs for the line items for quotes from the sub or
   supplier … should read pdf and match the total price on this line"): ONE quote → its total. The total comes back only when that exact
   number is written on the paper (in the words sent, or in the reader's own copy of the line it is on for a scan / picture). ── */
const QTOOL = { name: 'quote_total', description: 'The total price a subcontractor or supplier wrote on a quote.', input_schema: { type: 'object', properties: {
  total: { type: ['number', 'null'], description: 'the quote\'s final total for the base work (after tax and freight when the paper adds them); null when no total is written, or when there are only options / alternates to choose from' },
  total_line: { type: 'string', description: 'the line of the paper the total is on, copied exactly' },
  options: { type: 'array', description: 'when the paper gives two or more prices to choose from: each one', items: { type: 'object', properties: { label: { type: 'string' }, amount: { type: 'number' }, line: { type: 'string', description: 'the line it is on, copied exactly' } }, required: ['label', 'amount', 'line'] } },
  from: { type: 'string', description: 'the company the quote is from; "" when not written' },
  trade: { type: 'string', description: 'the trade, one or two words (Roofing, Plumbing, Lumber)' },
  work: { type: 'string', description: 'the work or material in one short plain line, no company name, no price' },
  good_for: { type: 'string', description: 'how long the price is good for, as written; "" when not written' } }, required: ['total', 'total_line', 'from', 'work'] } };
const QPROMPT = 'This is a quote GrayCo Construction Services received from a subcontractor or a supplier. Call quote_total once. Copy only what is written; never add up lines ' +
  'yourself and never guess: when no total is written, total is null.';
function judgeQuote(out, text){
  out = out || {}; const has = function(v, line){ return written(v, numbersIn(s(text) || s(line))); };
  let total = out.total != null ? num(out.total) : NaN; if (!isFinite(total) || !has(total, out.total_line)) total = NaN;
  const options = arr(out.options).filter(function(o){ return o && has(o.amount, o.line); }).slice(0, 8).map(function(o){ return { label: clip(o.label, 60), amount: r2(num(o.amount)) }; });
  const from = clip(out.from, 80); let work = clip(out.work, 160).replace(/\$\s?\d[\d,.]*/g, '').trim();
  if (from && work) work = work.split(from).join('').replace(/\s{2,}/g, ' ').replace(/\b(by|from)\s*$/i, '').trim();
  return { state: isFinite(total) ? 'ok' : options.length ? 'pick' : 'none', total: isFinite(total) ? r2(total) : null, options: options, from: from, trade: clip(out.trade, 40), work: work, goodFor: clip(out.good_for, 80) };
}
async function readQuote(o){
  const ai = AI(); if (!ai.ready()) return { state: 'nokey', why: NOKEY };
  const text = s(o.text).slice(0, 40000), content = [];
  if (o.image && o.image.data) content.push({ type: 'image', source: { type: 'base64', media_type: o.image.media, data: o.image.data } });
  if (o.pdf && o.pdf.data) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: o.pdf.data } });
  content.push({ type: 'text', text: QPROMPT + (text ? '\n\nTHE WORDS:\n' + text : '') });
  const r = await ai.ask({ tool: QTOOL, maxTokens: 1200, effort: 'low', timeoutMs: 20000, content: content });
  if (!r || !r.ok) { const w = s(r && r.why); return /ANTHROPIC_API_KEY/.test(w) ? { state: 'nokey', why: NOKEY } : { state: 'err', why: clip(w || 'the server reader did not answer', 120) }; }
  return judgeQuote(r.out, text);
}

/* ── patch ESTPASTE (owner 12/28: "I need to be able to use info from Claude in this CRM estimate builder"): two small helpers for the page's own
   reader (tools/estpaste_core.js). 'copy' = a picture or a scan comes back as its exact words, line by line. 'place' = the lines the page could
   not place: which part each belongs to; a number is kept only when it is written in that very line. The page shows everything for a person's OK. ── */
const CTOOL = { name: 'exact_words', description: 'The words of a picture or a scan, copied exactly.', input_schema: { type: 'object', properties: {
  lines: { type: 'array', items: { type: 'string' }, description: 'every line from top to bottom, exactly as written, every number as written; the cells of a table row with " | " between them' },
  unreadable: { type: 'array', items: { type: 'string' }, description: 'where something is written that cannot be read' } }, required: ['lines'] } };
const CPROMPT = 'Copy all the words of this construction estimate exactly, line by line, by calling exact_words once. Keep headings, exclusions, notes and every number as written. Never add, leave out, correct or work out anything.';
function judgeCopy(out){ out = out || {}; return { state: arr(out.lines).length ? 'ok' : 'none', text: arr(out.lines).map(function(l){ return s(l).replace(/\s+$/, ''); }).filter(Boolean).join('\n').slice(0, 60000), unreadable: arr(out.unreadable).map(function(x){ return clip(x, 120); }).filter(Boolean).slice(0, 10) }; }
const PARTS = { line: 1, exclusion: 1, inclusion: 1, note: 1, scope: 1, payment: 1, duration: 1, alternate: 1, allowance: 1, none: 1 };
const PTOOL = { name: 'place_lines', description: 'Which part of a construction estimate each numbered line belongs to.', input_schema: { type: 'object', properties: { places: { type: 'array', items: { type: 'object', properties: {
  n: { type: 'number', description: 'the number of the line' }, part: { type: 'string', enum: Object.keys(PARTS), description: 'line = priced or measured work or material; note = an assumption or clarification; none = a greeting, chat talk or unclear' },
  desc: { type: 'string', description: 'for line / alternate / allowance: the work, in the line\'s own words, without the numbers' }, qty: { type: ['number', 'null'] }, unit: { type: 'string' }, unitPrice: { type: ['number', 'null'] }, total: { type: ['number', 'null'] } }, required: ['n', 'part'] } } }, required: ['places'] } };
const PPROMPT = 'Below are numbered lines out of a construction estimate. Call place_lines once and say for each line which part it belongs to. Fill a number only when it is written in that same line; never work one out, never guess.';
function judgePlace(out, src){
  const seen = {}; return { state: 'ok', places: arr(out && out.places).map(function(p){
    const n = p ? Math.round(num(p.n)) : -1, line = src[n]; if (line == null || seen[n]) return null; seen[n] = 1;
    const set = numbersIn(line), keep = function(v){ const x = v == null ? NaN : num(v); return isFinite(x) && x !== 0 && written(x, set) ? x : null; };
    let part = PARTS[low(p.part)] ? low(p.part) : 'none'; const o = { n: n, part: part, desc: clip(p.desc, 300), qty: keep(p.qty), unit: clip(p.unit, 16), unitPrice: keep(p.unitPrice), total: keep(p.total) };
    if (part === 'line' && (o.qty == null && o.unitPrice == null && o.total == null)) o.part = 'none';
    return o; }).filter(Boolean) };
}
async function askPart(o, tool, prompt, max){
  const ai = AI(); if (!ai.ready()) return { why: NOKEY, state: 'nokey' };
  const content = []; if (o.image && o.image.data) content.push({ type: 'image', source: { type: 'base64', media_type: o.image.media, data: o.image.data } });
  if (o.pdf && o.pdf.data) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: o.pdf.data } });
  content.push({ type: 'text', text: prompt });
  const r = await ai.ask({ tool: tool, maxTokens: max, effort: 'low', timeoutMs: 25000, content: content });
  if (!r || !r.ok) { const w = s(r && r.why); return /ANTHROPIC_API_KEY/.test(w) ? { state: 'nokey', why: NOKEY } : { state: 'err', why: clip(w || 'the server reader did not answer', 120) }; }
  return { out: r.out || {} };
}
async function copyWords(o){ const r = await askPart(o, CTOOL, CPROMPT, 8000); return r.out ? judgeCopy(r.out) : r; }
async function place(o){ const src = s(o.text).split('\n').slice(0, 80).map(function(l){ return clip(l, 400); }), r = await askPart({}, PTOOL, PPROMPT + '\n\n' + src.map(function(l, i){ return i + ': ' + l; }).join('\n'), 5000); return r.out ? judgePlace(r.out, src) : r; }

const B64 = /^[A-Za-z0-9+/=\s]+$/, MEDIA = { 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1, 'image/gif': 1 };
exports.handler = async function(event){
  event = event || {};
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: JH, body: '' };
  const who = await require('./portal.js')._core.gcStaffAuth(event);
  if (!who.ok) return J(who.statusCode || 401, { ok: false, error: who.error });
  if (!(await allowed(who))) return J(403, { ok: false, error: 'Reading estimates is for the admins, the office, the PMs and the estimators.' });
  const qs = event.queryStringParameters || {};
  if (event.httpMethod === 'GET' && qs.ping) return J(200, { ok: true, ready: AI().ready() });
  if (event.httpMethod !== 'POST') return J(405, { ok: false, error: 'POST only.' });
  let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Bad request' }); }
  const img = b.image && typeof b.image === 'object' ? b.image : null, pdf = b.pdf && typeof b.pdf === 'object' ? b.pdf : null;
  if (img && (!MEDIA[s(img.media)] || !B64.test(String(img.data || '')))) return J(400, { ok: false, error: 'That picture could not be read (a photo or a screenshot works).' });
  if (pdf && !B64.test(String(pdf.data || ''))) return J(400, { ok: false, error: 'That file could not be read.' });
  if (String(img && img.data || '').length + String(pdf && pdf.data || '').length > 5.5 * 1048576) return J(413, { ok: false, error: 'The file is too big — a photo or a smaller PDF works.' });
  if (!s(b.text) && !img && !pdf) return J(400, { ok: false, error: 'Paste the words or attach a picture first.' });
  try {
    if (!AI().ready()) return J(200, { ok: true, read: { state: 'nokey', why: NOKEY } });   /* said, never a silent failure */
    return J(200, { ok: true, read: await ({ quote: readQuote, copy: copyWords, place: place }[s(b.what)] || read)({ text: b.text, image: img ? { media: s(img.media), data: String(img.data).replace(/\s+/g, '') } : null, pdf: pdf ? { data: String(pdf.data).replace(/\s+/g, '') } : null, name: s(b.name) }) });
  } catch (e) { return J(500, { ok: false, error: 'Could not read it: ' + clip(e && e.message || e, 120) }); }
};
exports._t = { judge: judge, numbersIn: numbersIn, allowed: allowed, read: read, readQuote: readQuote, judgeQuote: judgeQuote, judgeCopy: judgeCopy, judgePlace: judgePlace, TOOL: TOOL, NOKEY: NOKEY };
