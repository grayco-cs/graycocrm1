/* netlify/functions/_lib/mailfile.js — patch MYEMAIL: the ONE rule that puts a file from an e-mail on a job.
   Used by "My email" (my-email.js, a person presses Save to the job) and by the mail reader (PDFs in e-mails), so there are never two rules.
     fileToJob({ mailbox, msgId, mid, file: { name, type, size, bytes }, pid, by, from, to, subject, at, dir, text }) → { ok, added, already, docId, pid, where, why }
     · the same file = the same SHA-256 on the same job; the record's id is made of the two, so two runs at once make one record. A second
       copy only adds "also came to <mailbox>, <message id>".
     · the bytes go to the CRM's file store (bid-inbox.js storeFile: the hash is the name); the record waits in gc_kv "gc_mail_files" and the
       CRM page puts it in the job's Files & Docs, exactly like the PDFs we send (gc_sent_pdfs, patch SENTPDF).
     · staff only: never the customer portal, never subs. Estimates and contracts are marked priced: nomoney.js hides them from supers and APMs
       (the page and the server functions do; the job file list itself is one shared list).
     · an invoice / receipt / payment is never filed here: { ok: false, money: true, kind } → the caller hands the mail to toMoney().
     · private papers (pay stub, W-2, W-9, medical, bank, tax, hiring) are refused, whoever asks.
     · a job that is deleted, archived, merged or unknown is refused; when the job list cannot be read nothing is filed.
   It never decides WHICH job and never checks WHO may do it: the caller does both. It sends nothing. */
'use strict';
const crypto = require('crypto');
const KEY = 'gc_mail_files', KEEP = 3000, MAX = 25 * 1024 * 1024;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function clip(v, n){ return s(v).slice(0, n); }
function core(){ return require('../portal.js')._core; }
function sha(buf){ return crypto.createHash('sha256').update(buf).digest('hex'); }
const EXT = /\.(pdf|jpe?g|png|gif|webp|heic|tiff?|docx?|xlsx?|zip|csv|rtf|txt|dwg|dxf|esx|skp)$/i;
const KINDS = ['plan', 'estimate', 'contract', 'permit', 'insurance', 'coi', 'photo', 'invoice', 'receipt', 'payment', 'other'];
const LABEL = { plan: 'Plan', estimate: 'Estimate', contract: 'Contract', permit: 'Permit', insurance: 'Insurance', coi: 'Certificate of insurance', photo: 'Photo', invoice: 'Invoice', receipt: 'Receipt', payment: 'Payment', other: 'File' };
const MONEY = { invoice: 1, receipt: 1, payment: 1 };

/* private papers: by the file's name, or by the heading words of the paper itself */
const PRIV_NAME = /\bw ?[249]\b|\b1099s?\b|\b1040\b|\b1095\b|\bi ?9\b|\bpay ?(?:stub|slip|check|checks)s?\b|\bpayroll\b|\bearnings statement\b|\bdirect deposit\b|\bvoid(?:ed)? che(?:ck|que)\b|\bbank statements?\b|\brouting number\b|\btax returns?\b|\bmedical\b|\bdoctor\w*\b|\bfmla\b|\bdrug (?:test|screen)\w*\b|\bbackground check\b|\bsocial security\b|\bdriver\w* licen[cs]e\b|\bpassport\b|\bgarnish\w*|\bgarnishment\b|\bchild support\b|\bhealth (?:insurance|plan)\b|\btermination letter\b|\bwrite ?up\b|\bdisciplin\w+/;
const PRIV_TEXT = /\bwage and tax statement\b|\bemployee s withholding certificate\b|\brequest for taxpayer identification\b|\bemployment eligibility verification\b|\bearnings statement\b|\bdirect deposit authori[sz]ation\b|\bu s individual income tax return\b|\bnonemployee compensation\b|\bpatient name\b/;
function words(v){ return ' ' + s(v).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\.[a-z0-9]{1,5}$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
function isPrivate(name, text){
  if (PRIV_NAME.test(words(name)) || PRIV_TEXT.test(words(s(text).slice(0, 6000)))) return true;
  let g = null; try { g = require('./cofiles.js').guess(s(name), s(text)); } catch (e) { g = null; }
  return !!g && (g.cat === 'resume' || g.cat === 'tax');
}
/* what the paper is: its file name first, then its own first words, then the subject of the mail */
const RULES = [
  ['coi', /\bcoi\b|\bcertificate of (?:liability )?insurance\b|\bacord ?(?:25|28)?\b/],
  ['receipt', /\breceipts?\b|\border confirmation\b/],
  ['invoice', /\binvoices?\b|\binv ?\d+\b|\bpay ?app(?:lication)?s?\b|\bbill\b|\bamount due\b|\bbalance due\b|\bstatement of account\b/],
  ['payment', /\bpayments?\b|\bremittance\b|\bpaid\b|\bche(?:ck|que) (?:copy|stub|\d+)\b/],
  ['permit', /\bpermits?\b|\bcertificate of occupancy\b/],
  ['contract', /\bcontracts?\b|\bsubcontract\b|\bagreements?\b|\bchange orders?\b|\bco ?\d+\b|\bwork authori[sz]ation\b/],
  ['insurance', /\bclaims?\b|\badjusters?\b|\bxactimate\b|\bsupplements?\b|\bproof of loss\b|\bdeclarations? page\b/],
  ['estimate', /\bestimates?\b|\bproposals?\b|\bquotes?\b|\bquotation\b|\bbids?\b|\bpricing\b/],
  ['plan', /\bplans?\b|\bdrawings?\b|\bblueprints?\b|\belevations?\b|\bspecs?\b|\bspecifications?\b|\bsurvey\b|\bsheets? a ?\d/]];
function by(t){ for (let i = 0; i < RULES.length; i++) if (RULES[i][1].test(t)) return RULES[i][0]; return ''; }
function kindOf(f, text, subject){
  const n = by(words(f && f.name)); if (n) return n;
  const img = /^image\//i.test(s(f && f.type)) || /\.(jpe?g|png|gif|webp|heic|tiff?)$/i.test(s(f && f.name));
  const t = by(words(s(text).slice(0, 1200))); if (t) return t;
  if (img) return 'photo';
  const j = by(words(subject)); return j === 'plan' || MONEY[j] ? j : 'other';   /* a subject such as "contract question" says little about the file */
}
function pdfWords(f){ try { return /pdf/i.test(s(f.type)) || /\.pdf$/i.test(s(f.name)) ? (f.bytes.length <= 12 * 1024 * 1024 ? s(require('./pdftext.js').text(f.bytes, { maxChars: 20000 })) : '') : ''; } catch (e) { return ''; } }

/* the job as it is now: { ok, job } or { ok: false, why } */
async function jobNow(pid){
  pid = s(pid); if (!pid) return { ok: false, why: 'Pick the job first.' };
  let d; try { d = await core().kvRead(['projects', 'gc_deleted_projects']); } catch (e) { d = null; }
  if (!d || !arr(d.projects).length) return { ok: false, why: 'The job list could not be read just now. Try again.' };
  const p = d.projects.find(function(x){ return x && s(x.id) === pid; });
  if (!p || arr(d.gc_deleted_projects).some(function(x){ return s(x && typeof x === 'object' ? x.id : x) === pid; })) return { ok: false, why: 'That job is not in the CRM any more.' };
  if (s(p.archivedAt) || require('./acctjob.js').gone(p)) return { ok: false, why: 'That job is archived or closed out of the list. Pick another job.' };
  return { ok: true, job: p };
}
function docIdOf(pid, hash){ return 'mf_' + sha(Buffer.from(s(pid) + '|' + hash)).slice(0, 24); }

async function fileToJob(o){
  o = o || {}; const f = o.file || {}, pid = s(o.pid);
  const no = function(why, more){ return Object.assign({ ok: false, added: false, already: false, docId: '', pid: pid, where: '', why: why }, more || {}); };
  const buf = Buffer.isBuffer(f.bytes) ? f.bytes : f.bytes ? Buffer.from(f.bytes) : null;
  if (!buf || !buf.length) return no('The file is empty or could not be read.');
  if (buf.length > MAX) return no('The file is over 25 MB. Open it in Gmail and add it to the job by hand.');
  const name = clip(s(f.name).replace(/[\r\n\0\\\/]+/g, ' '), 140) || 'File from e-mail';
  if (!EXT.test(name) && !/^(image\/(jpeg|png|gif|webp|heic|tiff)|application\/pdf)$/i.test(s(f.type))) return no('This kind of file is not kept on a job.');
  const file = { name: name, type: s(f.type), bytes: buf }, text = s(o.text) || pdfWords(file);
  if (isPrivate(name, text)) return no('This looks like a private paper (pay, tax, bank, medical or hiring). It is not put on a job.', { private: true });
  const kind = kindOf(file, text, o.subject);
  if (MONEY[kind]) return no('This is ' + (kind === 'invoice' ? 'an invoice' : 'a ' + kind) + ': it goes to Accounting, not to the job files.', { money: true, kind: kind });
  const j = await jobNow(pid); if (!j.ok) return no(j.why);
  const hash = sha(buf), id = docIdOf(pid, hash), C = core();
  const from = { mailbox: low(o.mailbox).slice(0, 120), mid: clip(o.mid, 300), msgId: clip(o.msgId, 120), at: s(o.at) && !isNaN(Date.parse(o.at)) ? new Date(o.at).toISOString() : new Date().toISOString() };
  const done = { ok: true, added: false, already: true, docId: id, pid: pid, kind: kind, where: 'Files & Docs', why: 'It is already on this job.' };
  try { const sp = await C.kvListRead('gc_sent_pdfs'); const was = sp && sp.list.find(function(x){ return s(x.pid) === pid && s(x.sha256) === hash; }); if (was) return Object.assign({}, done, { docId: 'SENTPDF_' + s(was.id) }); } catch (e) {}
  let st; try { st = await require('../bid-inbox.js')._lib.storeFile(buf, file.type, name); } catch (e) { st = null; }
  if (!st || !st.stored || !st.ref) return no('The file could not be stored just now. Try again.');
  let had = false;
  const same = function(x){ return x && s(x.mailbox) === from.mailbox && (from.mid ? low(x.mid) === low(from.mid) : s(x.msgId) === from.msgId); };
  let w; try {
    w = await C.kvListUpdate(KEY, function(l){
      const x = l.find(function(y){ return y && s(y.id) === id; });
      if (x) { had = true; if (same(x) || arr(x.also).some(same) || arr(x.also).length >= 40) return null; x.also = arr(x.also).concat([from]); return { list: l, check: function(l2){ return l2.some(function(y){ return y && y.id === id && arr(y.also).some(same); }); } }; }
      had = false;
      const row = Object.assign({ id: id, pid: pid, name: name, ref: st.ref, sha256: hash, type: file.type || '', size: buf.length, kind: kind, cat: 'From e-mail', from: low(o.from).slice(0, 120), to: arr(o.to).map(low).slice(0, 10), subject: clip(o.subject, 160),
        dir: o.dir === 'out' ? 'out' : 'in', by: low(o.by).slice(0, 120), savedAt: new Date().toISOString(), portalShare: false, staffOnly: true, hideSubs: true, also: [] }, from);
      if (kind === 'estimate' || kind === 'contract') row.priced = true;
      return { list: l.concat([row]).slice(-KEEP), check: function(l2){ return l2.some(function(y){ return y && y.id === id; }); } };
    });
  } catch (e) { w = null; }
  if (!w || !w.ok) return no('It could not be saved just now. Try again.');
  return had ? done : { ok: true, added: true, already: false, docId: id, pid: pid, kind: kind, where: 'Files & Docs', why: '' };
}

/* an invoice / receipt / payment goes to the money reader's own list (money-box.js). Nothing is booked here.
     · read through the company permission: the mail's id is enough, once per message.
     · read through the person's OWN Google sign-in (o.file, o.mail given): the reader cannot open his mailbox, so the pressed file and the mail's
       words are kept now in the CRM's private file store and only their address goes on the list; once per file. Not kept → he is told so. */
const NOT_SENT = 'It could not be handed to Accounting just now. Try again.';
async function handOver(o){
  const L = require('../bid-inbox.js')._lib, f = o.file, m = o.mail || {}, st = await L.storeFile(f.bytes, s(f.type), s(f.name)); if (!st || !st.stored || !st.ref) return null;
  const h = sha(f.bytes), note = { from: m.from || {}, to: arr(m.to), cc: arr(m.cc), subject: s(m.subject), text: s(m.text).slice(0, 40000), date: s(m.date), messageId: o.only ? s(o.mid) : '', file: { name: s(f.name), type: s(f.type), size: f.bytes.length, ref: st.ref } };
  const k = await L.storeFile(Buffer.from(JSON.stringify(note)), 'text/plain', 'e-mail for Accounting.txt'); return k && k.stored && k.ref ? { sha: h, ref: k.ref } : null;
}
async function toMoney(o){
  o = o || {}; const box = low(o.mailbox), id = s(o.msgId); if (!box || !id) return { ok: false, why: 'Which e-mail?' };
  let key = box + ':' + id, got = null; if (o.file) { try { got = await handOver(o); } catch (e) { got = null; } if (!got) return { ok: false, why: NOT_SENT }; key += ':' + got.sha.slice(0, 16); }
  const want = o.kind === 'receipt' ? 'receipt' : o.kind === 'invoice' ? 'sub_invoice' : '';
  let w; try {
    w = await core().kvListUpdate(require('./money-box.js').QKEY, function(l){
      const x = l.find(function(y){ return y && y.key === key; });
      if (x) { if (x.asked !== undefined || (x.done && x.result && x.result.kind && !x.result.ignored)) return null; x.asked = want; x.askedBy = low(o.by); if (x.done) { x.done = false; x.tries = 0; } }
      else l.push(Object.assign({ key: key, box: box, id: id, mid: clip(o.mid, 300), subject: clip(o.subject, 160), at: new Date().toISOString(), asked: want, askedBy: low(o.by) }, got ? { got: got.ref, file: clip(o.file.name, 140) } : {}));
      return { list: l.slice(-1500), check: function(l2){ return l2.some(function(y){ return y && y.key === key && y.asked !== undefined; }); } };
    });
  } catch (e) { w = null; }
  return w && w.ok ? { ok: true } : { ok: false, why: NOT_SENT };
}
module.exports = { KEY, KINDS, LABEL, MAX, fileToJob, toMoney, jobNow, kindOf, isPrivate, pdfWords, docIdOf, sha };
