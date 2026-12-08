/* ── patch CAMT2 (owner 12/8, the Projects list: "—" and "❓ check contract amount — open the file" on several jobs: "why aren't these
   reading and working"). The papers were plain words: the reader is stricter about what is an amount in words (only words that make
   one clean number, right next to their figure, count — anything else is ignored, never a "words and figures differ"), knows more
   contract wording ("Agreement Price", "Total Due", "the price for the Work", "Owner shall pay Contractor $X", a label wrapped onto
   the next line, a heading over a "Total Contract Price:" cell), and RV 3 reads every older "not sure" again once.
   What it still cannot decide goes ONCE to the server (contract-read: the existing AI helper, the file fetched there) — a few papers
   per run, at most SRV_MAX per session, when the list is drawn (no timer). Its answer fills the contract only when it passes every
   check there (confident, the quoted words contain that exact amount, the amount is in the paper's words, words = figures) and the
   quote here contains it too; otherwise the list shows the candidate: "❓ $X? (from <file>, page N: '…') — Use it / Enter amount".
   The reason is on screen in plain words (not only a hover), with ✅ Use it and an inline Enter amount (admin / office / PM by role):
   logged in contractLog, ↩ Undo. ── */
var FN_READ = '/.netlify/functions/contract-read', SRV_RUN = 3, SRV_MAX = 12, SRV_RETRY = 6 * 3600e3;
var SV = { left: SRV_MAX, pend: {}, calls: 0, done: {} };
/* a strict amount in words: the tokens must make one clean number ("one hundred eighty-one thousand two hundred forty-one") */
var W_UNIT = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
var W_TEEN = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
var W_TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, ninty: 90 };
var W_SCALE = { thousand: 1e3, million: 1e6 };
function hasK(o, k){ return Object.prototype.hasOwnProperty.call(o, k); }
function isWTok(x){ return hasK(W_UNIT, x) || hasK(W_TEEN, x) || hasK(W_TENS, x) || x === 'hundred' || hasK(W_SCALE, x); }
function wordsVal(toks){
  var total = 0, seg = 0, last = '', scale = Infinity, any = false;
  for (var i = 0; i < toks.length; i++) {
    var x = toks[i];
    if (x === 'and') { if (!any || i === toks.length - 1) return null; continue; }
    if (hasK(W_UNIT, x)) { if (last === 'unit' || last === 'teen') return null; seg += W_UNIT[x]; last = 'unit'; }
    else if (hasK(W_TEEN, x)) { if (last === 'unit' || last === 'teen' || last === 'tens') return null; seg += W_TEEN[x]; last = 'teen'; }
    else if (hasK(W_TENS, x)) { if (last === 'unit' || last === 'teen' || last === 'tens') return null; seg += W_TENS[x]; last = 'tens'; }
    else if (x === 'hundred') { if (!(seg > 0 && seg < 100) || last === 'tens') return null; seg *= 100; last = 'hundred'; }
    else if (hasK(W_SCALE, x)) { if (!(seg > 0) || W_SCALE[x] >= scale) return null; total += seg * W_SCALE[x]; scale = W_SCALE[x]; seg = 0; last = 'scale'; }
    else return null;
    any = true;
  }
  return any ? total + seg : null;
}
function wtoks(t){ return low(t).replace(/[^a-z\s-]/g, ' ').split(/[\s-]+/).filter(Boolean); }
/* the cents written after "Dollars": "and 21/100", "and No/100", "and Twenty-One Cents" → { c, len } */
function centsAfter(t){
  var m = /^\s*(?:and\s+)?(\d{1,2}|no|zero)\s*\/\s*100(?:ths)?\b/i.exec(t); if (m) return { c: /^\d/.test(m[1]) ? +m[1] : 0, len: m[0].length };
  m = /^\s*and\s+([a-z][a-z\s-]{0,30}?)\s+cents?\b/i.exec(t);
  if (m) { var cv = /^(no|zero)$/i.test(m[1].trim()) ? 0 : wordsVal(wtoks(m[1])); if (cv != null && cv < 100) return { c: cv, len: m[0].length }; }
  return null;
}
/* the words that end at "Dollars" (seg = the text up to and including its "Dollars"): { v, cents } or null (not one clean number,
   or a word stuck to them — "eigh ty-one" from a PDF that split a word) */
var W_BEFORE = /^(?:be|of|is|are|sum|price|amount|total|the|pay|paid|for|to|at|contract|agreement|equal|exceed|cost|value|investment|bid|compensation|fee|quote|proposal|due|maximum|only|usd|in|sub|subcontract|lump|stipulated|fixed|amounting|by|sum:|was|shall|will)$/i;
function wordsBeforeDollars(pre){
  var cents = null, cm = /\s+and\s+(\d{1,2}|no|zero)\s*\/\s*100\s*(?:ths)?\s*$/i.exec(pre);
  if (cm) { cents = /^\d/.test(cm[1]) ? +cm[1] : 0; pre = pre.slice(0, cm.index); }
  var re = /[A-Za-z]+/g, mm, words = [];
  while ((mm = re.exec(pre))) words.push({ w: mm[0].toLowerCase(), i: mm.index, e: mm.index + mm[0].length });
  var k = words.length; while (k > 0 && (isWTok(words[k - 1].w) || words[k - 1].w === 'and')) k--;
  var ws = words.slice(k); while (ws.length && ws[0].w === 'and') ws.shift();
  if (!ws.length) return null;
  /* nothing but spaces, hyphens and commas between the words, and the words end at "Dollars" */
  for (var j = 1; j < ws.length; j++) if (!/^[\s,-]*$/.test(pre.slice(ws[j - 1].e, ws[j].i))) return null;
  if (!/^[\s,]*$/.test(pre.slice(ws[ws.length - 1].e))) return null;
  var lead = pre.slice(0, ws[0].i);
  if (/[A-Za-z]$/.test(lead)) return null;   /* stuck to a letter */
  var lt = lead.replace(/\s+$/, '');
  if (lt && !/[:(\[$,]$/.test(lt)) { var lm = /([A-Za-z]+)["'“”]*$/.exec(lt); if (!lm || !W_BEFORE.test(lm[1])) return null; }   /* "eigh ty-one thousand": a split word, not the amount's start */
  var v = wordsVal(ws.map(function(x){ return x.w; })); if (v == null) return null;
  return { v: v, cents: cents };
}
/* the amount in words written right next to a figure: before it ("… Dollars ($X)") or after it ("$X (… Dollars)") → { v, cents } */
var W_GLUE = /^\s*(?:(?:lawful\s+money\s+of\s+the\s+united\s+states|u\.?\s?s\.?|only|exactly)[\s.,]*)*[,;:]?\s*\(?\s*(?:\$|usd)?\s*$/i;
function wordsNear(tail, fig){
  var before = tail.slice(Math.max(0, fig.i - 420), fig.i), out = null;
  var dm, last = null, rx = /\bdollars?\b/gi; while ((dm = rx.exec(before))) last = dm;
  if (last) {
    var after = before.slice(last.index + last[0].length), ca = centsAfter(after), rest = ca ? after.slice(ca.len) : after;
    if (W_GLUE.test(rest)) { var w = wordsBeforeDollars(before.slice(0, last.index)); if (w) out = { v: w.v, cents: w.cents != null ? w.cents : (ca ? ca.c : null) }; }
  }
  if (out) return out;
  var tl = tail.slice(fig.end, fig.end + 420), om = /^\s*\)?\s*[(\[,–—-]\s*/.exec(tl);
  if (!om) return null;
  var body = tl.slice(om[0].length), d2 = /\bdollars?\b/i.exec(body); if (!d2 || d2.index > 300) return null;
  var head = body.slice(0, d2.index);
  if (!/^\s*[A-Za-z]/.test(head)) return null;
  var w2 = wordsBeforeDollars(' ' + head); if (!w2) return null;
  var lead2 = head.replace(/^\s+/, '').split(/[\s-]+/)[0].toLowerCase(); if (!isWTok(lead2)) return null;   /* the words start the parenthesis */
  var ca2 = centsAfter(body.slice(d2.index + d2[0].length));
  return { v: w2.v, cents: w2.cents != null ? w2.cents : (ca2 ? ca2.c : null) };
}
/* an amount in words with no figure (the tail after a label) */
function wordsClean(tail){
  var dm = /\bdollars?\b/i.exec(tail); if (!dm) return null;
  var w = wordsBeforeDollars(tail.slice(0, dm.index)); if (!w) return null;
  var ca = w.cents == null ? centsAfter(tail.slice(dm.index + dm[0].length)) : null;
  return { v: r2(w.v + (w.cents != null ? w.cents : (ca ? ca.c : 0)) / 100), cents: true };
}
function wordsVOf(w){ return r2(w.v + (w.cents ? w.cents / 100 : 0)); }
/* the words agree with the figure (no cents in words: the whole dollars) */
function wordsAgree(w, v){ var wv = wordsVOf(w); if (w.cents != null) return Math.abs(wv - v) < 0.005; return Math.abs(wv - Math.floor(v + 1e-9)) < 0.005 || Math.abs(wv - v) < 0.005; }
function isHeadLine(l){ return !/[a-z]/.test(l) || /^(?:article|section|§|part)\b|^\d+(?:\.\d+)*\s*[—–.)-]\s*\S/i.test(l); }
function payTooEarly(m, tail, ms){ return /\bpay\b/i.test(m[0]) && BAD.test(ms.length ? tail.slice(0, ms[0].i) : tail.slice(0, 160)); }

/* ── the server ── */
function srvCan(d){ return !!d && /^sb:crm-files\/[0-9a-f]{64}\.(pdf|jpe?g|png|webp)$/i.test(s(d.ref)); }
function srvWant(r){
  if (!r || !r.u || r.via === 'post' || r.via === 'est' || W.__GC_CAMT2_OFF__ || SV.left <= 0) return false;
  if (!r.sv) return true;
  return /^(nokey|err)$/.test(s(r.sv.st)) && Date.now() - ts(r.sv.at) > SRV_RETRY;   /* the reader was not set up / did not answer: tried again later */
}
function quoteHas(q, a){ var t = s(q), m, rx = /\d[\d,]*(?:\.\d{1,2})?/g; a = r2(a); while ((m = rx.exec(t))) { if (Math.abs(num(m[0]) - a) < 0.005) return true; } return false; }
async function srvRead(d, rec){
  var id = s(d.id); SV.pend[id] = 1; SV.left--; SV.calls++;
  var out = Object.assign({}, rec), at = nowIso();
  try {
    var r = await W.fetch(FN_READ, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: s(d.ref), name: docName(d) }) });
    var j = null; try { j = await r.json(); } catch (e) { j = null; }
    var rd = j && j.ok && j.read && typeof j.read === 'object' ? j.read : null;
    if (!rd) { out.sv = { st: 'err', why: s(j && j.error).slice(0, 80) || ('no answer' + (r && r.status ? ' (' + r.status + ')' : '')), at: at }; return out; }
    var a = r2(rd.amount), x = { date: s(rd.date).slice(0, 40), parties: arr(rd.parties).slice(0, 3).map(function(v){ return s(v).slice(0, 60); }), alts: arr(rd.alternates).slice(0, 4).map(function(v){ return { d: s(v && v.d).slice(0, 50), a: r2(v && v.a) || null, acc: v && typeof v.accepted === 'boolean' ? v.accepted : null }; }) };
    var q = s(rd.quote).replace(/\s+/g, ' ').slice(0, 200), pg = +rd.page > 0 ? Math.round(+rd.page) : null;
    if (s(rd.state) === 'nokey') out.sv = { st: 'nokey', why: 'server reader not set up', at: at };
    else if (s(rd.state) === 'ok' && a > 0 && quoteHas(q, a)) return { a: a, l: 'read on the server', c: 2, sig: (rec.sig || rd.signed === true) ? 1 : 0, at: at, v: RV, via: 'ai', w0: s(rec.w).slice(0, 60), sv: { st: 'ok', a: a, q: q, pg: pg, at: at, x: x } };
    else if (a > 0) out.sv = { st: 'cand', a: a, q: q, pg: pg, why: s(rd.why).slice(0, 100), at: at, x: x };
    else out.sv = { st: 'none', why: s(rd.why).slice(0, 100) || 'no total found', at: at };
    if (rd.scan === true && !/no text/.test(s(out.w))) out.scan = 1;
  } catch (e) { warn(e); out.sv = { st: 'err', why: 'could not reach the server', at: at }; }
  finally { delete SV.pend[id]; }
  return out;
}
/* the server pass of one job: its signed papers the reader here was not sure of (a few per run) */
async function srvJob(p, docs, budget){
  var o = plan(p, docs); if (o.top || !o.unsure) return 0;   /* only a job whose signed papers give no amount */
  var reads = (p && p.contractDocReads) || {}, got = {}, n = 0, mine = jobDocs(docs, p.id);
  var L = arr(o.signed).filter(function(x){ return x.unsure && s(x.docId) && srvWant(reads[s(x.docId)]); })
    .map(function(x){ return mine.filter(function(d){ return s(d.id) === s(x.docId); })[0]; }).filter(Boolean);
  for (var i = 0; i < L.length && SV.left > 0 && (budget.srv == null || budget.srv > 0); i++) {
    var d = L[i], r0 = reads[s(d.id)];
    if (!srvCan(d)) { got[s(d.id)] = Object.assign({}, r0, { sv: { st: 'skip', why: 'not a PDF or a picture', at: nowIso() } }); n++; continue; }
    var prev = SV.done[s(d.ref)];
    if (prev) { got[s(d.id)] = await prev; n++; continue; }   /* this paper was already sent from this computer (or is on its way): never twice */
    if (budget.srv != null) budget.srv--;
    got[s(d.id)] = await (SV.done[s(d.ref)] = srvRead(d, r0)); n++;
  }
  if (!n) return 0;
  var q = projById(p.id) || p, now = (q && q.contractDocReads) || {};
  Object.keys(got).forEach(function(k){ var c = now[k]; if (c && (c.via === 'ok' || c.via === 'typed' || c.via === 'post' || s(c.at) !== s(reads[k] && reads[k].at))) delete got[k]; });   /* a newer answer (confirmed / typed / read again meanwhile) is kept */
  if (!Object.keys(got).length) return 0;
  await patchJob(s(p.id), { contractDocReads: Object.assign({}, now, got) }, 'papers read for the contract (server)');
  return n;
}

/* ── the answers: ✅ Use it (a candidate), Enter amount ── */
function unsureDoc(p, docId){ var o = plan(p, docsNow()); return arr(o.signed).filter(function(x){ return x.unsure && s(x.docId) === s(docId); })[0] || null; }
async function useCand(pid, docId, amount){
  var p = projById(pid); if (!p || !isStaffMoney() || !(num(amount) > 0) || !s(docId)) return false;
  var rd0 = (p.contractDocReads || {})[s(docId)] || {}, got = {}, by = myName();
  got[s(docId)] = { a: r2(amount), l: 'confirmed by ' + by, c: 3, sig: 1, at: nowIso(), v: RV, via: 'ok', by: by, w0: s(rd0.w).slice(0, 60), sv: rd0.sv || null };
  var ok = await patchJob(pid, { contractDocReads: Object.assign({}, p.contractDocReads || {}, got) }, 'contract amount confirmed (' + money(amount) + ')');
  if (!ok) return false;
  PLANS = {}; S.sig = '';
  if (S.busy) { S.again = true; return true; }
  await run({ reads: 0, by: by });
  return true;
}
async function enterAmt(pid, docId, val){
  var p = projById(pid), v = r2(val); if (!p || !isStaffMoney() || !(v > 0) || isDead(p)) return false;
  var u = docId ? unsureDoc(p, docId) : null, by = myName();
  var src = u ? { kind: 'doc', docId: s(u.docId), file: s(u.file), amount: v, at: s(u.at), by: s(u.by) } : { kind: 'typed', file: 'typed on the Projects list', amount: v };
  var e = entry(p, 'typed', src, { contract: v, status: s(p.status) }, by);
  e.wasTyped = s(p.contractTypedAt) || null; e.wasFrom = p.contractFrom || null;
  var patch = { contract: v, contractTypedAt: e.at, contractKeep: null, contractLog: logOf(p).concat([e]) };
  if (u) { var rd0 = (p.contractDocReads || {})[s(u.docId)] || {}, got = {}; e.wasRead = rd0; got[s(u.docId)] = { a: v, l: 'typed by ' + by, c: 3, sig: 1, at: e.at, v: RV, via: 'typed', by: by, w0: s(rd0.w).slice(0, 60), sv: rd0.sv || null }; patch.contractDocReads = Object.assign({}, p.contractDocReads || {}, got); }
  var ok = await patchJob(pid, patch, 'Contract ' + money(v) + ' typed' + (u ? ' (' + s(u.file) + ')' : ''));
  if (ok) { PLANS = {}; S.sig = ''; kick(); }
  return ok;
}
/* ↩ Undo of a typed amount: the contract, the typed mark and the paper's read as they were (the paper is not skipped) */
function undoTyped(p, x, at){
  var patch = { contract: x.was.contract, contractTypedAt: x.wasTyped || null, contractFrom: x.wasFrom || (p.contractFrom ? { cleared: at } : null) };
  if (x.src && x.src.docId && x.wasRead) { var got = {}; got[s(x.src.docId)] = x.wasRead; patch.contractDocReads = Object.assign({}, p.contractDocReads || {}, got); }
  return patch;
}

/* ── what the list shows for a paper the reader is not sure of: the reason in plain words, on screen ── */
function clipS(v, n){ var t = s(v).replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function unsureView(u){
  var rd = (u && u.rd) || {}, sv = rd.sv || {}, w = s(rd.w || (u && u.why)), file = s(u && u.file) || 'the signed paper';
  var scan = /no text|scan/i.test(w) || rd.scan === 1, kind = scan ? 'Scanned paper' : 'Hard-to-read paper', cs = arr(rd.cs).filter(function(v){ return num(v) > 0; });
  if (sv.st === 'cand' && num(sv.a) > 0) return { k: 'cand', cands: [r2(sv.a)], line: '❓ ' + money(sv.a) + '? (from ' + clipS(file, 60) + (sv.pg ? ', page ' + sv.pg : '') + (sv.q ? ": '" + clipS(sv.q, 90) + "'" : '') + ')' };
  if (cs.length >= 2) return { k: 'two', cands: cs.slice(0, 3).map(r2), line: '❓ Two different totals in the file: ' + cs.slice(0, 3).map(money).join(' or ') + ' — pick one' };
  if (SV.pend[s(u && u.docId)] || srvWant(rd)) return { k: 'reading', cands: [], line: '❓ ' + kind + ' — reading it…' };
  if (sv.st === 'nokey') return { k: 'nokey', cands: [], line: '❓ ' + kind + ' — server reader not set up — enter it' };
  if (scan) return { k: 'scan', cands: [], line: '❓ Scanned paper — no total could be read — enter it' };
  if (/could not be fetched/.test(w)) return { k: 'open', cands: [], line: '❓ The file could not be opened — enter it' };
  if (/words and in figures/.test(w)) return { k: 'words', cands: [], line: '❓ The amount in words and in figures differ — enter it' };
  if (/no labelled total/.test(w) || sv.st === 'none') return { k: 'none', cands: [], line: '❓ No total found — enter it' };
  return { k: 'other', cands: [], line: '❓ Amount not clear — enter it' };
}
function unsureBox(e, p, u){
  var v = unsureView(u), kids = [], pid = p.id, docId = s(u.docId), money2 = isStaffMoney();
  var stop = function(ev){ try { ev.stopPropagation(); } catch (x) {} };
  kids.push(e.jsx('div', { 'data-gc-ca-reason': v.k, style: { fontWeight: 600 }, children: v.line }));
  kids.push(e.jsx('div', { 'data-gc-ca-why': '1', style: { color: '#475569', fontSize: 10, lineHeight: '13px' }, children: '📄 ' + clipS(u.file, 70) }));
  if (money2) {
    v.cands.forEach(function(c){ kids.push(btn(e, v.cands.length === 1 ? '✅ Use it' : '✅ ' + money(c), 'Use ' + money(c) + ' from ' + s(u.file) + ' as the contract', function(){ useCand(pid, docId, c); }, { 'data-gc-ca-usec': String(c) })); });
    var go = function(ev){ stop(ev); try { var box = ev.target.closest('[data-gc-ca-enter]'), inp = box && box.querySelector('input'); if (inp && r2(inp.value) > 0) { var val = inp.value; inp.value = ''; enterAmt(pid, docId, val); } else if (inp) inp.focus(); } catch (x) { warn(x); } };
    kids.push(e.jsxs('span', { 'data-gc-ca-enter': '1', style: { display: 'inline-flex', gap: 3, alignItems: 'center', marginTop: 2, flexWrap: 'wrap' }, children: [
      e.jsx('input', { type: 'text', inputMode: 'decimal', placeholder: 'Enter amount', 'aria-label': 'Contract amount for ' + s(p.name), onClick: stop, onKeyDown: function(ev){ stop(ev); if (ev.key === 'Enter') go(ev); },
        style: { width: 92, maxWidth: '100%', fontSize: 12, padding: '1px 4px', border: '1px solid #cbd5e1', borderRadius: 4, color: '#1f2937', background: '#fff' } }),
      e.jsx('button', { type: 'button', 'data-gc-ca-set': '1', title: 'Set this as the contract (logged; ↩ Undo)', onClick: go, style: { background: '#fff', border: '1px solid #cbd5e1', borderRadius: 4, padding: '0 6px', fontSize: 11, cursor: 'pointer', color: '#334155', lineHeight: '18px' }, children: 'Set' }) ] }));
  }
  return e.jsxs('div', { 'data-gc-ca-unsure': '1', onClick: stop, title: s(u.file) + ': ' + s(u.why), style: { fontSize: 11, color: '#b45309', whiteSpace: 'normal', maxWidth: 260, lineHeight: '14px', marginTop: 2, overflowWrap: 'anywhere' }, children: kids });
}
