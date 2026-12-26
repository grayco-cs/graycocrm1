/* When are two e-mails THE SAME one? Until 12/24 one file in common was enough, and a signature logo is in every e-mail of a company: a new invoice or
   a second bid was "already in the CRM" and gone. Now only:
     · the same Message-ID, or
     · the same sender, subject and words, and every paper the same. A small or inline picture (a logo, a signature) is no paper: it never makes two
       e-mails the same; only when an e-mail has no paper at all must its pictures be the same too (a photographed receipt with no words).
   Not sure → not the same: both are kept, and a paper that came before is marked "Possible double of …" for a person.

     same(mail, row)   an e-mail ({ messageId, from, subject, text, files: [{ name, type, size, buf | sha | ref }] }) and a kept row, or a second e-mail ({ mids, mid, sg, from, subject, text, files })
     sig(mail)         the short mark kept on a new row (sg), so an e-mail is known again although only part of its words is kept
     paperIn(mail, list)  the first kept row with one of this e-mail's papers → { row, name } or null */
'use strict';
const crypto = require('crypto');
const PIC = 150 * 1024;   /* the bid papers' own line between a photographed page and a logo (_lib/biddocs.js) */
function s(v){ return v == null ? '' : String(v); }
function arr(v){ return Array.isArray(v) ? v : []; }
function hash(x){ return crypto.createHash('sha256').update(x).digest('hex'); }
function mailOf(x){ x = s(x && typeof x === 'object' ? (x.email || x.address) : x).toLowerCase(); const m = /<([^>]+)>/.exec(x); return (m ? m[1] : x).trim(); }
function mid(x){ return s(x).trim().replace(/^<+|>+$/g, '').toLowerCase(); }
function words(x){ return s(x).replace(/\s+/g, ' ').trim().toLowerCase(); }
function subj(x){ return words(x).replace(/^(?:(?:re|fwd?|fw|aw|rv)\s*:\s*)+/, ''); }
function shaOf(f){ if (s(f && f.sha)) return s(f.sha); if (f && f.buf) return hash(f.buf); const m = /[0-9a-f]{64}/.exec(s(f && f.ref)); return m ? m[0] : ''; }
function isPic(f){ return /^image\//i.test(s(f && f.type)) || /\.(png|jpe?g|gif|bmp|webp|heic|svg)$/i.test(s(f && f.name)); }
function isPaper(f){ if (!f || f.body) return false; if (!isPic(f)) return true; if (f.inline) return false; const n = Number(f.size) || (f.buf && f.buf.length) || 0; return n >= PIC; }
function shas(l){ return Array.from(new Set(l.map(shaOf).filter(Boolean))).sort().join(' '); }
function look(x){
  const f = arr(x && x.files).filter(function(y){ return y && !y.body; }), papers = f.filter(isPaper), pics = f.filter(function(y){ return !isPaper(y); });
  return { mids: arr(x && x.mids).concat([x && x.mid, x && x.messageId]).map(mid).filter(Boolean), from: mailOf(x && (x.sender || x.from || (x.sub && x.sub.email))), subject: subj(x && x.subject), text: words(x && x.text), papers: shas(papers), pics: shas(pics), n: papers.length, sg: s(x && x.sg) };
}
function sig(mail){ const a = look(mail); return hash([a.from, a.subject, a.text, a.papers, a.n ? '' : a.pics].join('\n')).slice(0, 32); }
function same(a, b){
  const x = look(a), y = look(b);
  if (x.mids.some(function(m){ return y.mids.indexOf(m) >= 0; })) return true;
  if (y.sg) return (x.sg || sig(a)) === y.sg;
  /* a row from before (no mark): only part of the words is kept */
  if (!x.from || x.from !== y.from || x.subject !== y.subject || x.papers !== y.papers || (!x.n && x.pics !== y.pics)) return false;
  const n = Math.min(x.text.length, y.text.length); if (x.text === y.text) return !!(x.text || x.n || x.pics);
  return n >= 1000 && x.text.slice(0, n) === y.text.slice(0, n);
}
function paperIn(mail, list){
  const mine = {}; arr(mail && mail.files).filter(isPaper).forEach(function(f){ const h = shaOf(f); if (h) mine[h] = s(f.name); });
  if (!Object.keys(mine).length) return null;
  for (const row of arr(list)) for (const f of arr(row && row.files)) { const h = isPaper(f) ? shaOf(f) : ''; if (h && mine[h]) return { row: row, name: mine[h] || s(f.name) }; }
  return null;
}
/* the words for a person */
function doubleOf(row){ const who = s(row && (row.fromName || (row.sub && row.sub.name))) || mailOf(row && (row.from || (row.sub && row.sub.email))); return 'Possible double of “' + (s(row && row.subject) || 'an e-mail').slice(0, 80) + '”' + (who ? ' from ' + who.slice(0, 60) : '') + (s(row && row.at) ? ', ' + s(row.at).slice(0, 10) : ''); }
module.exports = { same: same, sig: sig, paperIn: paperIn, doubleOf: doubleOf, isPaper: isPaper, shaOf: shaOf, PIC: PIC };
