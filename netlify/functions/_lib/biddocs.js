'use strict';
/* patch BIDPDF (owner 12/9: "Make sure bids@ — when we email it to that email or someone does it — matches the PDF to the correct job in our
   portal so we can pull it up and bid with it. Nothing worked when I did it earlier.")
   Why nothing worked: an e-mail to bids@ FROM a GrayCo address (not a "Fwd:") was read as "GrayCo's own e-mail — not a sub bid" and thrown
   away, files and all (bid-inbox.js bidsKind → 'own'); a staff forward whose original sender could not be read sat in Unsorted with no job.
   Now an e-mail to bids@ with documents (PDF / plans / specs / a bid form / an addendum) that is not a sub's bid:
     · the bid job it names EXACTLY — the bid / lead id, the PO, the full project name, the street address, the plan-room link — in the
       subject, the body (the forwarded original's too) and the PDFs' own first pages (_lib/pdftext.js; _lib/bidshow.js exact rules), every hit
       on ONE bid → the files are on that job (bid site: the job → Plans & Documents, 🔒 GrayCo only until staff share them) with
       "📎 from bids@ <date> by <sender>"; the job's PM / estimator get the usual in-CRM notice (else the office)
     · anything less → "📎 Unfiled bid documents" (CRM → Leads → 📨 Sub bids) with the files to open and "Attach to bid…"
     · a file over 25 MB never arrives whole → said plainly: "too big — add a link (plan room / Drive) on the bid job"
   Nothing is ever sent to the sender. */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
const KEY = 'gc_bid_docs_email', KEEP = 300;
const DOC_EXT = /\.(pdf|docx?|xlsx?|csv|txt|dwg|dxf|zip|tiff?|png|jpe?g)$/i;
/* a document worth keeping on a bid job (a signature logo / a tiny inline picture is not) */
function isDoc(f){
  if (!f) return false;
  const name = s(f.name), type = low(f.type), size = Number(f.size || (f.buf && f.buf.length) || 0);
  if (/^image\//.test(type) || /\.(png|jpe?g|gif)$/i.test(name)) return size >= 150 * 1024;   /* a photographed plan page, not a logo */
  return type === 'application/pdf' || DOC_EXT.test(name) || /officedocument|msword|ms-excel/.test(type);
}
function isPdf(f){ return /pdf/i.test(s(f && f.type)) || /\.pdf$/i.test(s(f && f.name)); }
/* the PDFs' own words (first pages): a cover sheet / title block names the project */
function pdfWords(files){
  const PT = require('./pdftext.js'); const out = [];
  arr(files).forEach(f => { if (!isPdf(f) || !f.buf) return; let t = ''; try { t = PT.text(f.buf, { maxChars: 6000 }); } catch (e) { t = ''; } if (t) out.push(t.slice(0, 6000)); });
  return out;
}
/* the ONE bid job this e-mail names exactly, or null */
function matchFor(mail, m2, words, jobs){
  const BS = require('./bidshow.js');
  const x = { id: 'mail', subject: [s(m2 && m2.subject), s(mail && mail.subject)].join(' \n '), text: [s(m2 && m2.text), s(mail && mail.text)].join('\n').slice(0, 20000) + '\n' + arr(words).join('\n'),
    staffNotes: arr(m2 && m2.staffNotes), files: arr(mail && mail.files).map(f => ({ name: f.name })) };
  const m = BS.exactJob(x, jobs);
  return m ? Object.assign({}, m, { match: 'exact ' + m.why.join(' + ') }) : null;
}
function category(name){
  const n = low(name);
  if (/bid\s*form|proposal\s*form|bid\s*sheet/.test(n)) return 'bidform';
  if (/spec/.test(n)) return 'Specs';
  if (/addend/.test(n)) return 'Addenda';
  if (/plan|drawing|sheet|dwg|arch|struct|mep|civil|\bset\b/.test(n)) return 'Plans';
  if (/scope/.test(n)) return 'Scope';
  return 'Documents';
}
function tooBigNote(skipped){
  const big = arr(skipped).filter(k => /25 MB|too big|over \d+ MB/i.test(s(k && k.why)));
  return big.length ? big.map(k => s(k.name)).join(', ') + ' — too big to e-mail in (over 25 MB). Add a link on the bid job instead (the plan room or a shared Drive folder): bid site → the job → Plans → 🔗 Add link.' : '';
}
/* a staff forward that carries a job's documents (plans / specs / drawings / an addendum / a bid form / an invitation to bid) and no price —
   not a sub's bid (a sub's bid names its price) */
const DOCWORDS = /\b(plans?|plan set|drawings?|specs?|specifications?|addend(?:um|a)|bid (?:form|documents?|package|set)|invitation to bid|itb|scope (?:of work|sheet)|construction documents|cd set|project manual)\b/i;
function looksLikeDocs(mail, m2){
  const docs = arr(mail && mail.files).filter(isDoc); if (!docs.length) return false;
  const words = [s(m2 && m2.subject), s(mail && mail.subject), s(m2 && m2.text).slice(0, 3000)].join('\n');
  if (/\$\s?\d[\d,]*(?:\.\d\d)?/.test(words)) return false;
  return DOCWORDS.test(words) || docs.some(f => DOCWORDS.test(s(f.name).replace(/[_\-.]+/g, ' ')));
}
module.exports = { KEY, KEEP, isDoc, isPdf, pdfWords, matchFor, category, tooBigNote, looksLikeDocs };
