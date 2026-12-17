/* ============================================================================
   GrayCo — A SUB'S BID PRICE: read from the PDF, set by staff, sorted when there are several quotes (patch BIDPATH BIDPRICE).
   netlify/functions/_lib/bidprice.js

   Owner 12/16: "if someone posts PDFs with no price let me be able to edit their price maybe they had options didn't put it in etc. If it's one
   estimate and 1 price read it in there and put price for me they just missed it but we had one today they sent 4 quotes those need to be
   categorized by us before accepted so a 0 is good and I need to look at all 4 PDFs for alternates etc".

   Kept ON the bid record (sp_rows bids/<id>) — every field here is GrayCo's (staff only; subView strips them, the sub never sees an edit):
     priceRead  { sig, at, state: 'single' | 'none' | 'multi', files: [{ i, name, ref, totals: [n…] }] } — what each bid PDF's words say.
                Read with the existing PDF reader (_lib/pdftext.js, no outside service) + the e-mailed-quote total rules (_lib/mailquote.js).
                A scanned PDF has no words → no totals (never a guess).
     · ONE PDF with ONE clear total and the sub left the price blank / 0 → amount = that total, amountStaff { fromPdf: true, checked: false }
       → "📄 Read from PDF: $X — check" until staff tap ✅ OK (op bidprice ok) or edit it.
     · several PDFs, or several totals → no price is picked: quoteSort { state: 'needed', n } → "🗂 4 quotes — sort before accepting". Award /
       Accept are refused with a message until staff sort each quote: base | alt (with a name) | separate (another scope / trade) | ignore —
       that builds the base bid (sum of the 'base' quotes) and GrayCo's alternates (altsStaff).
     subOriginal { amount, alternates, at }   the sub's own submitted values, saved the first time staff change anything — never lost.
     altsStaff   [{ name, sign, amount, note }] GrayCo's alternates (replace the sub's in the CRM view only; the sub's stay on `alternates`).
     staffRevisions [{ at, by, name, what, amount, alternates }]   who changed it, when, the old value ("Price set by GrayCo staff from the PDF").
   Who may edit / sort / OK: an admin, an estimator, or this job's PM (bid-hub canAward — by role, never a name).
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function r2(n){ return Math.round(n * 100) / 100; }
function money(v){ if (v == null || v === '') return null; const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) && n >= 0 && n < 1e10 ? r2(n) : null; }
function usd(n){ return n == null ? '—' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
function isPdf(d){ return !!d && typeof d === 'object' && (/pdf/i.test(s(d.type)) || /\.pdf$/i.test(s(d.name || d.fileName))); }
function pdfsOf(b){ return arr(b && b.docs).filter(function(d){ return isPdf(d) && /^u\/[^.][^]*$/.test(s(d.fileRef)) && !/\.\./.test(s(d.fileRef)); }); }
function sigOf(b){ return pdfsOf(b).map(function(d){ return s(d.fileRef) + ':' + (Number(d.size) || 0); }).join('|'); }
function priced(b){ const n = money(b && b.amount); return n != null && n > 0; }
const READ_MAX = 15 * 1024 * 1024;   /* a bid PDF bigger than this is not read for a price (it is a plan set, not a quote) */

/* the stated totals in one PDF's words: "Total", "Grand total", "Lump sum", "Base bid", "Our price is …" — distinct amounts, in order.
   A sub-total is never a total. Nothing stated → [] (the items are never added up into a price here). */
const TOTAL_RE = /\b(?:grand\s+total|total(?:\s+(?:price|cost|bid|amount|contract|proposal|project|job|due))?|lump\s*sum|base\s+bid|bid\s+(?:price|amount|total)|contract\s+(?:price|sum|amount)|our\s+(?:price|bid|total|quote)|precio\s+total|monto\s+total)\b/i;
function totalsIn(text){
  const out = [];
  s(text).split(/\n/).forEach(function(L){
    if (!TOTAL_RE.test(L) || /\bsub-?\s?total\b/i.test(L) || /\b(?:alt(?:ernate)?|option|add|deduct)\b/i.test(L)) return;
    const m = L.match(/\$\s?\d[\d,]*(?:\.\d{1,2})?|\b\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?\b/g); if (!m) return;
    const n = money(m[m.length - 1]); if (n == null || n <= 0) return;
    if (out.indexOf(n) < 0) out.push(n);
  });
  if (!out.length) {   /* the e-mailed-quote reader's stated total (a one-line "We can do it for $12,500") */
    try { const q = require('./mailquote.js').read(text); if (q && q.totalSource === 'stated' && !q.check && money(q.total) > 0) out.push(money(q.total)); } catch (e) {}
  }
  return out;
}
/* every bid PDF → its totals; deps.get(ref) → Buffer */
async function readFiles(b, deps){
  const PT = require('./pdftext.js'), files = [];
  const list = pdfsOf(b);
  for (let i = 0; i < list.length && i < 12; i++) {
    const d = list[i]; let totals = [];
    if (!(Number(d.size) > READ_MAX)) { try { const buf = await deps.get(s(d.fileRef)); if (buf && buf.length <= READ_MAX) totals = totalsIn(PT.text(buf, { maxChars: 60000 })); } catch (e) { totals = []; } }
    files.push({ i: i, name: s(d.name || d.fileName).slice(0, 160) || 'quote ' + (i + 1) + '.pdf', ref: s(d.fileRef), totals: totals.slice(0, 6) });
  }
  return files;
}
function stateOf(files){
  const withT = files.filter(function(f){ return f.totals.length; });
  if (files.length > 1) return 'multi';
  if (files.length === 1 && files[0].totals.length === 1) return 'single';
  if (files.length === 1 && files[0].totals.length > 1) return 'multi';
  return withT.length ? 'multi' : 'none';
}
/* does this bid need a (new) read? only unpriced bids, or ones GrayCo's read already touched, whose PDFs changed */
function needsRead(b){
  if (!b || !pdfsOf(b).length) return false;
  const pr = b.priceRead;
  if (pr && s(pr.sig) === sigOf(b)) return false;
  return !priced(b) || !!(b.amountStaff && b.amountStaff.fromPdf) || !!(b.quoteSort);
}
/* read + apply (changes b in place). → { changed, state } */
async function analyze(b, deps, nowIso){
  const at = s(nowIso) || new Date().toISOString();
  const files = await readFiles(b, deps), state = stateOf(files);
  b.priceRead = { sig: sigOf(b), at: at, state: state, files: files };
  if (state === 'single' && (!priced(b) || (b.amountStaff && b.amountStaff.fromPdf))) {
    const t = files[0].totals[0];
    if (!(b.amountStaff && !b.amountStaff.fromPdf)) {   /* a staff member's own number is never replaced by a read */
      b.amount = t; b.amountStaff = { by: '', name: '📄 Read from PDF', at: at, fromPdf: true, checked: false, file: files[0].name };
      b.amountLog = arr(b.amountLog).concat([{ at: at, by: 'pdf', from: null, to: t, what: 'read from the PDF (one total) — check' }]).slice(-20);
    }
    delete b.quoteSort;
  } else if (state === 'multi') {
    if (!(b.quoteSort && b.quoteSort.state === 'sorted' && s(b.quoteSort.sig) === b.priceRead.sig)) {
      b.quoteSort = { state: 'needed', n: files.length > 1 ? files.length : files[0].totals.length, sig: b.priceRead.sig, at: at };
      if (b.amountStaff && b.amountStaff.fromPdf) { b.amount = null; delete b.amountStaff; }
      if (!b.amountStaff && !priced(b)) b.amount = null;
    }
  } else {
    if (b.amountStaff && b.amountStaff.fromPdf) { b.amount = null; delete b.amountStaff; }
    delete b.quoteSort;
  }
  return { changed: true, state: state };
}
/* is the price settled for award / accept? '' = yes, else the message (never a dialog) */
function awardBlock(b){
  if (b && b.quoteSort && b.quoteSort.state === 'needed') return '🗂 ' + (b.quoteSort.n || 'Several') + ' quotes on this bid — sort them first (✏️ Edit price → each quote: Base bid, Alternate, Separate scope or Ignore). Award / accept waits until they are sorted.';
  return '';
}
function keepOriginal(b, at){
  if (!b.subOriginal) b.subOriginal = { amount: b.amountStaff ? (b.subOriginal ? b.subOriginal.amount : null) : (priced(b) ? Number(b.amount) : null), alternates: require('./bidalts.js').clean(b.alternates), at: s(b.submittedAt) || at };
}
function rev(b, who, what, at){
  b.staffRevisions = arr(b.staffRevisions).concat([{ at: at, by: s(who && who.email), name: s(who && (who.name || who.email)), what: what, amount: priced(b) ? Number(b.amount) : null, alternates: require('./bidalts.js').clean(b.altsStaff || b.alternates) }]).slice(-40);
}
/* ✏️ Edit price: { amount, alternates? } */
function edit(b, body, who, nowIso){
  const at = s(nowIso) || new Date().toISOString(), A = require('./bidalts.js');
  const a = money(body && body.amount);
  if (a == null || a <= 0) return { code: 400, error: 'Type the base bid — numbers only, like 48,250.' };
  keepOriginal(b, at);
  rev(b, who, b.amountStaff && b.amountStaff.fromPdf ? 'Price set by GrayCo staff from the PDF (was read from the PDF)' : 'Price set by GrayCo staff from the PDF', at);
  const from = priced(b) ? Number(b.amount) : null;
  b.amount = a; b.amountStaff = { by: s(who && who.email), name: s(who && (who.name || who.email)), at: at, fromPdf: false, checked: true, edited: true };
  b.amountLog = arr(b.amountLog).concat([{ at: at, by: s(who && who.email), from: from, to: a, what: 'set by GrayCo staff from the PDF' }]).slice(-20);
  if (Array.isArray(body && body.alternates)) { const l = A.clean(body.alternates); if (l.length) b.altsStaff = l; else delete b.altsStaff; }
  if (b.quoteSort && b.quoteSort.state === 'needed' && body && body.sorted !== false) b.quoteSort = Object.assign({}, b.quoteSort, { state: 'sorted', by: s(who && who.email), at: at, how: 'edited' });
  return { ok: true, amount: a };
}
/* ✅ OK on a price read from the PDF */
function confirm(b, who, nowIso){
  if (!(b.amountStaff && b.amountStaff.fromPdf)) return { code: 409, error: 'There is no price read from the PDF on this bid.' };
  const at = s(nowIso) || new Date().toISOString();
  keepOriginal(b, at);
  b.amountStaff = Object.assign({}, b.amountStaff, { checked: true, checkedBy: s(who && who.email), checkedName: s(who && (who.name || who.email)), checkedAt: at });
  rev(b, who, 'Price read from the PDF — ✅ OK by GrayCo staff', at);
  return { ok: true, amount: Number(b.amount) };
}
/* 🗂 Sort the quotes: picks = [{ i, as: 'base' | 'alt' | 'separate' | 'ignore', name?, amount?, sign? }] — one per PDF (or per total of one PDF) */
function sort(b, picks, who, nowIso){
  const at = s(nowIso) || new Date().toISOString(), pr = b.priceRead;
  if (!pr || !(b.quoteSort)) return { code: 409, error: 'This bid has no quotes to sort.' };
  const n = Number(b.quoteSort.n) || 0, P = arr(picks);
  if (P.length < n) return { code: 400, error: 'Sort every quote (' + n + ') — Base bid, Alternate, Separate scope or Ignore.' };
  let base = 0, nBase = 0; const alts = [], separate = [];
  for (const p of P) {
    const as = s(p && p.as), amt = money(p && p.amount);
    if (!/^(base|alt|separate|ignore)$/.test(as)) return { code: 400, error: 'Pick Base bid, Alternate, Separate scope or Ignore for each quote.' };
    if (as === 'ignore') continue;
    if (amt == null || amt <= 0) return { code: 400, error: 'Type the amount for quote ' + ((Number(p.i) || 0) + 1) + ' (from its PDF).' };
    if (as === 'base') { base += amt; nBase++; }
    if (as === 'alt') { if (!s(p.name)) return { code: 400, error: 'Give the alternate a name (quote ' + ((Number(p.i) || 0) + 1) + ').' }; alts.push({ name: s(p.name).slice(0, 200), sign: p.sign === 'deduct' ? 'deduct' : 'add', amount: amt, note: 'from ' + s((arr(pr.files)[Number(p.i)] || {}).name || 'quote ' + ((Number(p.i) || 0) + 1)) }); }
    if (as === 'separate') separate.push({ i: Number(p.i) || 0, name: s(p.name).slice(0, 200), amount: amt });
  }
  if (!nBase) return { code: 400, error: 'Pick at least one quote as the Base bid.' };
  keepOriginal(b, at);
  rev(b, who, '🗂 ' + n + ' quotes sorted by GrayCo staff (base ' + usd(r2(base)) + (alts.length ? ', ' + alts.length + ' alternate' + (alts.length === 1 ? '' : 's') : '') + (separate.length ? ', ' + separate.length + ' separate' : '') + ')', at);
  const from = priced(b) ? Number(b.amount) : null;
  b.amount = r2(base); b.amountStaff = { by: s(who && who.email), name: s(who && (who.name || who.email)), at: at, fromPdf: false, checked: true, sorted: true };
  b.amountLog = arr(b.amountLog).concat([{ at: at, by: s(who && who.email), from: from, to: b.amount, what: 'quotes sorted by GrayCo staff' }]).slice(-20);
  if (alts.length) b.altsStaff = require('./bidalts.js').clean(alts); else delete b.altsStaff;
  b.quoteSort = { state: 'sorted', n: n, sig: s(pr.sig), at: at, by: s(who && who.email), picks: P.map(function(p){ return { i: Number(p.i) || 0, as: s(p.as), name: s(p.name).slice(0, 200), amount: money(p.amount), sign: p.sign === 'deduct' ? 'deduct' : 'add' }; }), separate: separate };
  return { ok: true, amount: b.amount, alternates: b.altsStaff || [] };
}
/* the staff row's extra fields (bid-hub ?subbids) */
function staffOut(b){
  const st = b && b.amountStaff, pr = b && b.priceRead, qs = b && b.quoteSort;
  return {
    priceFrom: st ? (st.fromPdf ? (st.checked ? 'pdf-ok' : 'pdf-check') : st.sorted ? 'sorted' : 'staff') : '',
    priceFile: st && st.fromPdf ? s(st.file) : '',
    priceBy: st && !st.fromPdf ? s(st.name) : st && st.checked ? s(st.checkedName) : '',
    quotesToSort: qs && qs.state === 'needed' ? Number(qs.n) || 0 : 0,
    quoteSort: qs ? { state: s(qs.state), n: Number(qs.n) || 0, picks: arr(qs.picks) } : null,
    reads: pr ? arr(pr.files).map(function(f){ return { i: f.i, name: f.name, ref: f.ref, totals: arr(f.totals) }; }) : [],
    subOriginal: b && b.subOriginal ? { amount: b.subOriginal.amount == null ? null : Number(b.subOriginal.amount), alternates: arr(b.subOriginal.alternates).length, at: s(b.subOriginal.at) } : null,
    staffRevisions: arr(b && b.staffRevisions).slice(-30)
  };
}
/* what the sub gets back: never GrayCo's edits — their own submitted values */
function subView(b){
  if (!b || typeof b !== 'object') return b;
  if (b.subOriginal) { b.amount = b.subOriginal.amount == null ? null : b.subOriginal.amount; if (Array.isArray(b.subOriginal.alternates) && b.subOriginal.alternates.length && !arr(b.alternates).length) b.alternates = b.subOriginal.alternates; }
  ['priceRead', 'quoteSort', 'altsStaff', 'staffRevisions', 'subOriginal'].forEach(function(k){ delete b[k]; });
  return b;
}
module.exports = { totalsIn, readFiles, stateOf, needsRead, analyze, awardBlock, edit, confirm, sort, staffOut, subView, sigOf, pdfsOf, READ_MAX };
