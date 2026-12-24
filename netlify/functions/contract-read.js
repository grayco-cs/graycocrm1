// netlify/functions/contract-read.js — patch CAMT2 (owner 12/8, the Projects list's Contract column: "why aren't these reading and
// working"). The Projects list's contract reader (gc-patch-contractamt in the CRM) reads a signed paper's words in the browser; a paper
// it is not sure of (a scan, words it could not place, two different totals) is sent here ONCE (the answer is kept on the job:
// contractDocReads) and read by the existing AI helper (_lib/ai.js — ANTHROPIC_API_KEY on Netlify, the same key sub-doc-read.js uses):
// the signed base contract total, whether the paper is signed / executed, its date, the parties, any alternates / allowances, and the
// exact words where the total stands (with the page).
// NO GUESSING: the answer is "ok" (the CRM may fill it by itself) only when the reader says it is confident, the quoted words contain
// that exact amount, the amount is in the paper's own words (when the PDF has words), and an amount written in words agrees with the
// figures. Anything else is a "cand" (the CRM shows "❓ $X? … Use it / Enter amount") or "none". Nothing is written here.
//
//   POST { ref: "sb:crm-files/<sha256>.<pdf|jpg|jpeg|png|webp>", name } → { ok, read: { state: 'ok'|'cand'|'none'|'nokey', amount,
//        quote, page, signed, date, parties, alternates, allowances, why } }
//   GET  ?ping=1 → { ok, ready }   (is the server reader set up — the key itself is never shown)
// Staff only: signed in to the CRM (gcStaffAuth) and an admin, the office or a PM by role (never crew / field / the Marketing Manager).
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
const SR = require('./_lib/staff-role.js');
function env(k){ return String(process.env[k] == null ? '' : process.env[k]).trim(); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function clip(v, n){ const t = s(v).replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function num(v){ const x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
const JH = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
function J(code, body){ return { statusCode: code, headers: JH, body: JSON.stringify(body) }; }
function AI(){ return require('./_lib/ai.js'); }   /* looked up at call time (tests replace ask) */
const NOKEY = 'server reader not set up (ANTHROPIC_API_KEY is not set on Netlify)';

/* ── who may ask: an admin, the office, a PM (by role — the gc_staff row / profile, or the people list) ── */
const PM_RX = /project\s*manager|\bapm\b|assistant\s*p(m|roject)|(^|[^a-z])pm([^a-z]|$)/i;
/* patch INSDOORS: the Insurance PM reads a contract of his own jobs, or one that is on no job yet (just added); never one of another PM's job */
async function insMay(who, row, users, ref){
  const JP = require('./_lib/jobpm.js'); if (!JP.insRole(who, users, s(row && row.profile))) return null;
  const C = require('./portal.js')._core, data = await C.crmData(true), on = arr(data.projectDocs).filter(function(d){ return d && ref && [d.ref, d.url, d.fileUrl].some(function(x){ return s(x) === ref; }); });
  return on.every(function(d){ const pid = s(d.pid || d.projectId || d.jobId); return !pid || JP.insOwnJob(who, data, arr(data.projects).find(function(p){ return p && s(p.id) === pid; }), s(row && row.profile)); });
}
async function allowed(who, ref){
  if (!who || who.ok === false) return false;
  if (who.marketing === true || low(who.role) === 'marketing') return false;
  const OA = require('./_lib/office-access.js');
  let row = null; try { row = await OA.staffRow(who.email); } catch (e) { row = null; }
  if (row && (row.active === false || low(row.profile) === 'marketing' || row.mkt_active === true)) return false;
  if (SR.isAdmin(who)) return true;
  try { if (await OA.officeOrAdmin(who, { row: row })) return true; } catch (e) {}
  let ppl = null; try { ppl = arr(await OA.people()); const im = await insMay(who, row, ppl, s(ref)); if (im !== null) return im; } catch (e) { if (ppl && require('./_lib/jobpm.js').insRole(who, ppl, s(row && row.profile))) return false; }
  if (PM_RX.test(s(who.role)) || (row && (PM_RX.test(s(row.role)) || PM_RX.test(s(row.profile))))) return true;
  if (row && s(row.profile)) return false;   /* a profile an admin set (estimator, crew …) decides */
  let users = []; try { users = arr(await OA.people()); } catch (e) { users = []; }
  return users.some(function(u){ return u && u.active !== false && low(u.email) === low(who.email) && PM_RX.test(s(u.role)); });
}

/* ── the file (the CRM's own file store, with the service key — as doc-post / sub-doc-read fetch it) ── */
const MEDIA = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
async function fileBuf(ref){
  const m = /^sb:crm-files\/([0-9a-f]{64})\.([a-z0-9]{1,5})$/.exec(s(ref)); if (!m) return null;
  const k = env('SUPABASE_SERVICE_KEY') || env('SUPABASE_SERVICE_ROLE_KEY'), url = (env('SUPABASE_URL') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '');
  const h = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k };
  try { const r = await fetch(url + '/storage/v1/object/crm-files/' + m[1] + '.' + m[2], { headers: h }); if (!r.ok) return null; return { buf: Buffer.from(await r.arrayBuffer()), ext: m[2] }; } catch (e) { return null; }
}

/* ── amounts ── */
/* every money figure in a piece of text: "$181,241.21", "$ 181,241.21", "181,241.21 USD", "181241.21", "$181,241" */
function figures(t){
  const out = [], rx = /\$\s{0,2}\d[\d,]*(?:\.\d{1,2})?|\b\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?\b|\b\d+\.\d{2}\b|\b\d{3,9}\b(?=\s*(?:usd|dollars)\b)/gi;
  let m; while ((m = rx.exec(String(t || '')))) { const v = r2(m[0]); if (v > 0) out.push(v); }
  return out;
}
function hasAmount(t, amount){ const a = r2(amount); return a > 0 && figures(t).some(function(v){ return Math.abs(v - a) < 0.005; }); }
/* an amount in words, read strictly ("One Hundred Eighty-One Thousand Two Hundred Forty-One Dollars and 21/100"): null when the
   words do not make one clean number */
const UNITS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const TEENS = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, ninty: 90 };
const SCALE = { thousand: 1e3, million: 1e6 };
function wordsValue(toks){
  let total = 0, seg = 0, last = '', scale = Infinity, any = false;
  for (let i = 0; i < toks.length; i++) {
    const x = toks[i];
    if (x === 'and') { if (!any || i === toks.length - 1) return null; continue; }
    if (UNITS[x]) { if (last === 'unit' || last === 'teen') return null; seg += UNITS[x]; last = 'unit'; }
    else if (TEENS[x]) { if (last === 'unit' || last === 'teen' || last === 'tens') return null; seg += TEENS[x]; last = 'teen'; }
    else if (TENS[x]) { if (last === 'unit' || last === 'teen' || last === 'tens') return null; seg += TENS[x]; last = 'tens'; }
    else if (x === 'hundred') { if (!(seg > 0 && seg < 100) || last === 'tens') return null; seg *= 100; last = 'hundred'; }
    else if (SCALE[x]) { if (!(seg > 0) || SCALE[x] >= scale) return null; total += seg * SCALE[x]; scale = SCALE[x]; seg = 0; last = 'scale'; }
    else return null;
    any = true;
  }
  return any ? total + seg : null;
}
/* the words amount in a quote: { v, cents } or null */
function wordsIn(t){
  const q = String(t || ''), i = q.search(/\bdollars?\b/i); if (i < 0) return null;
  let pre = q.slice(0, i), cents = null;
  const cm = /\s+and\s+(\d{1,2}|no|zero)\s*\/\s*100\s*$/i.exec(pre); if (cm) { cents = /^\d/.test(cm[1]) ? +cm[1] : 0; pre = pre.slice(0, cm.index); }
  const toks = pre.toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/[\s-]+/).filter(Boolean);
  let k = toks.length; while (k > 0 && (UNITS[toks[k - 1]] || TEENS[toks[k - 1]] || TENS[toks[k - 1]] || toks[k - 1] === 'hundred' || SCALE[toks[k - 1]] || toks[k - 1] === 'and')) k--;
  const w = toks.slice(k); while (w.length && w[0] === 'and') w.shift();
  if (!w.length) return null;
  const v = wordsValue(w); if (v == null) return null;
  if (cents == null) { const after = q.slice(i).replace(/^dollars?/i, ''); const c2 = /^\s*(?:and\s+)?(\d{1,2}|no|zero)\s*\/\s*100\b/i.exec(after); if (c2) cents = /^\d/.test(c2[1]) ? +c2[1] : 0; else { const c3 = /^\s*and\s+([a-z\s-]+?)\s+cents?\b/i.exec(after); if (c3) { const cv = /^(no|zero)$/i.test(c3[1].trim()) ? 0 : wordsValue(c3[1].toLowerCase().split(/[\s-]+/).filter(Boolean)); if (cv != null && cv < 100) cents = cv; } } }
  return { v: v + (cents || 0) / 100, cents: cents != null };
}
function wordsAgree(w, amount){ return w.cents ? Math.abs(w.v - amount) < 0.005 : Math.abs(w.v - Math.floor(amount + 1e-9)) < 0.005 || Math.abs(w.v - amount) < 0.005; }

/* the reader's answer → the CRM's: "ok" only when every check passes */
function judge(out, text){
  out = out || {};
  const amount = r2(out.base_contract_total), quote = clip(out.quote, 400), why = [];
  const base = { amount: amount > 0 ? amount : null, quote: quote, page: +out.page > 0 ? Math.round(+out.page) : null, signed: out.signed === true, date: clip(out.contract_date, 40),
    parties: arr(out.parties).map(function(x){ return clip(x, 80); }).filter(Boolean).slice(0, 4),
    alternates: arr(out.alternates).slice(0, 8).map(function(x){ return { d: clip(x && x.description, 80), a: r2(x && x.amount) || null, accepted: x && typeof x.accepted === 'boolean' ? x.accepted : null }; }),
    allowances: arr(out.allowances).slice(0, 8).map(function(x){ return { d: clip(x && x.description, 80), a: r2(x && x.amount) || null }; }) };
  if (!(amount > 0)) return Object.assign(base, { state: 'none', why: clip(out.notes, 160) || 'no signed base contract total in the paper' });
  if (out.confident !== true) why.push('the reader is not sure');
  if (!quote) why.push('no words quoted'); else if (!hasAmount(quote, amount)) why.push('the quoted words do not contain ' + amount.toFixed(2));
  const t = s(text);
  if (t.length >= 40 && !hasAmount(t, amount)) why.push('the amount is not in the paper\'s words');
  const w = wordsIn(s(out.amount_in_words) ? s(out.amount_in_words) + (/dollars?/i.test(out.amount_in_words) ? '' : ' Dollars') : quote);
  if (w && !wordsAgree(w, amount)) why.push('the amount in words and in figures differ');
  return Object.assign(base, why.length ? { state: 'cand', why: why.join('; ') } : { state: 'ok', why: '' });
}

const TOOL = { name: 'contract_total', description: 'The signed base contract total of this construction contract / signed proposal, and where it is written.',
  input_schema: { type: 'object', properties: {
    base_contract_total: { type: ['number', 'null'], description: 'the base contract total the parties signed (the Contract Sum / Contract Price / Total), as a plain number (181241.21). Not a deposit, allowance, alternate, unit price, per-day amount, insurance limit, tax line or subtotal. null when there is none or it is unclear.' },
    confident: { type: 'boolean', description: 'true only when exactly one base total is stated and it is clearly legible' },
    quote: { type: 'string', description: 'the exact words of the paper where that total is written, copied character for character, including the figure (at most 300 characters)' },
    page: { type: ['integer', 'null'], description: 'the page number (1 = first page) of the quote' },
    amount_in_words: { type: 'string', description: 'the total written in words, exactly as printed, when the paper writes it in words ("" when not)' },
    signed: { type: 'boolean', description: 'true when the paper shows it was signed / executed by the parties (a signature, /s/, an e-signature stamp)' },
    contract_date: { type: 'string', description: 'the date of the contract as printed ("" when none)' },
    parties: { type: 'array', items: { type: 'string' }, description: 'the parties named (owner / customer, contractor)' },
    alternates: { type: 'array', items: { type: 'object', properties: { description: { type: 'string' }, amount: { type: ['number', 'null'] }, accepted: { type: ['boolean', 'null'] } } } },
    allowances: { type: 'array', items: { type: 'object', properties: { description: { type: 'string' }, amount: { type: ['number', 'null'] } } } },
    notes: { type: 'string', description: 'one short line when the total is unclear: why' } },
    required: ['base_contract_total', 'confident', 'quote', 'signed'] } };
const PROMPT = 'This file is a construction contract, agreement or signed proposal that a construction company (GrayCo Construction Services) filed on a job. ' +
  'Call the contract_total tool once. Copy exactly what is printed — never guess or work a number out. base_contract_total is the one base total the parties agreed to; ' +
  'when the paper states two different base totals, or the total cannot be read, set confident to false (and give the most likely one, or null). ' +
  'quote must be the paper\'s own words around the total, with the figure, character for character.';

async function read(o){
  const ai = AI();
  if (!ai.ready()) return { state: 'nokey', why: NOKEY };
  const f = o.file; if (!f || !f.buf || !f.buf.length) return { state: 'none', why: 'the file could not be opened' };
  const media = MEDIA[f.ext]; if (!media) return { state: 'none', why: 'only a PDF or a picture can be read on the server' };
  if (f.buf.length > 20 * 1048576) return { state: 'none', why: 'the file is over 20 MB' };
  let text = ''; if (f.ext === 'pdf') { try { text = require('./_lib/pdftext.js').text(f.buf, { maxChars: 60000 }); } catch (e) { text = ''; } }
  const r = await ai.ask({ tool: TOOL, maxTokens: 2500, effort: 'medium', timeoutMs: 25000, content: [{ type: media === 'application/pdf' ? 'document' : 'image', source: { type: 'base64', media_type: media, data: f.buf.toString('base64') } }, { type: 'text', text: PROMPT + (o.name ? ' (File name: ' + clip(o.name, 120) + ')' : '') }] });
  if (!r || !r.ok) { const w = s(r && r.why); return /ANTHROPIC_API_KEY/.test(w) ? { state: 'nokey', why: NOKEY } : { state: 'err', why: clip(w || 'the server reader did not answer', 120) }; }
  return Object.assign(judge(r.out, text), { scan: f.ext !== 'pdf' || !text });
}

exports.handler = async function(event){
  event = event || {};
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: JH, body: '' };
  const who = await require('./portal.js')._core.gcStaffAuth(event);
  if (!who.ok) return J(who.statusCode || 401, { ok: false, error: who.error });
  let ref = ''; try { ref = s((JSON.parse(event.body || '{}') || {}).ref); } catch (e) {}
  if (!(await allowed(who, ref))) return J(403, { ok: false, error: 'Reading contract amounts is for the admins, the office and the PMs.' });
  const qs = event.queryStringParameters || {};
  if (event.httpMethod === 'GET' && qs.ping) return J(200, { ok: true, ready: AI().ready() });
  if (event.httpMethod !== 'POST') return J(405, { ok: false, error: 'POST only.' });
  let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Bad request' }); }
  if (!/^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,5}$/.test(s(b.ref))) return J(400, { ok: false, error: 'No file was sent.' });
  try {
    if (!AI().ready()) return J(200, { ok: true, read: { state: 'nokey', why: NOKEY } });   /* said, never a silent failure */
    const f = await (exports._t.fileBuf)(b.ref);
    return J(200, { ok: true, read: await read({ file: f, name: s(b.name) }) });
  } catch (e) { return J(500, { ok: false, error: 'Could not read it: ' + clip(e && e.message || e, 120) }); }
};
exports._t = { judge: judge, wordsIn: wordsIn, wordsValue: wordsValue, hasAmount: hasAmount, figures: figures, allowed: allowed, read: read, fileBuf: fileBuf, TOOL: TOOL, NOKEY: NOKEY };
