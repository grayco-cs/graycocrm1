/* ============================================================================
   GrayCo — A PROGRAM'S JOB NOTICE IN SOMEBODY'S OWN GRAYCO MAILBOX → THE CLAIMS INTAKE.   netlify/functions/_lib/tpamail.js   (patch TPAJOBS)

   claims@ is the address the programs should write to. Until every one of them does, a notice may land in a GrayCo person's own mailbox.
   No new mailbox reader: mail-all.js already looks at the new mail of the GrayCo mailboxes every 15 minutes, ONLY when the company's Google
   permission is set (GOOGLE service account, docs/email-all.sql); without it nothing here runs. There:
     queue(box, rows)  mail from exactly these companies' own domains (tpajobs.js) that was not sent to claims@ too: one entry per message
     drain()           the background half reads it whole. Only a job notice (new, changed, cancelled) goes on, through the very same door as an
                       e-mail to claims@ (claim-inbox.js: the mail check, held when it fails, one claim and one lead, never two). His sign-in
                       codes, bills and training mail stay in his mailbox: not copied, not kept.
   Read only: nothing here sends, changes or deletes mail.
   ========================================================================== */
'use strict';
const TJ = require('./tpajobs.js');
const QKEY = 'gc_mail_tpa_q', QKEEP = 500;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function core(){ return require('../portal.js')._core; }
const CLAIMS = /^claims@(?:in\.)?grayco-cs\.com$/;
async function queue(box, rows, deps){
  if (s(process.env.TPA_MAIL_OFF) === '1') return 0; box = low(box); const since = Date.now() - 3 * 864e5;   /* the first look reads 30 days: an old notice is not a new job */
  const add = arr(rows).filter(r => r && r.dir === 'in' && r.id && TJ.programOf(r.from) && !arr(r.labels).some(l => l === 'SPAM' || l === 'TRASH' || l === 'DRAFT') && !arr(r.to).concat(arr(r.cc)).some(e => CLAIMS.test(low(e))) && !(Date.parse(r.at) < since)).map(r => ({ key: low(r.mid) || box + ':' + r.id, box, id: s(r.id), at: s(r.at), queuedAt: new Date().toISOString() }));
  if (!add.length) return 0; const C = (deps && deps.core) || core(); let n = 0;
  const w = await C.kvListUpdate(QKEY, l => { const have = {}; l.forEach(x => { if (x && x.key) have[x.key] = 1; }); const fresh = add.filter(x => !have[x.key] && (have[x.key] = 1)); n = fresh.length; return n ? { list: l.concat(fresh).slice(-QKEEP), check: l2 => fresh.every(f => l2.some(y => y && y.key === f.key)) } : null; });
  return w && w.ok ? n : 0;
}
async function drain(opts){
  opts = opts || {}; const G = opts.gmail || require('./gmail.js'), out = { ok: true, read: 0, sent: 0, left: 0 }; if (!G.configured()) return { ok: true, skipped: 'Gmail reading is not set up' };
  const C = opts.core || core(), CI = require('../claim-inbox.js'), MB = require('./money-box.js'), end = Date.now() + (opts.budgetMs || 600000), cur = await C.kvListRead(QKEY);
  for (const q of (cur ? cur.list : []).filter(x => x && !x.done).slice(0, opts.max || 60)) {
    if (Date.now() > end) break; let res = null;
    try {
      const raw = await G.api(q.box, '/messages/' + encodeURIComponent(q.id), { format: 'full' }), H = arr((raw.payload || {}).headers).map(h => ({ name: h.name, value: h.value }));
      const m = await MB.mailOf(Object.assign({}, G, { api: (b, p, x) => /\/attachments\//.test(p) ? G.api(b, p, x) : Promise.resolve(raw) }), q.box, q.id); out.read++;
      const look = { from: m.from, subject: m.subject, text: m.text, vis: m.html }, name = TJ.programOf(m.from.email); let kind = 'other'; if (name) { TJ.prepare(look, h => h.replace(/<br\s*\/?>|<\/(?:p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')); const x = TJ.facts(look, {}, { name }, []); kind = TJ.kindOf(look, x.facts, x.prog); }
      if (!/^(?:job|blank|ask|cancel)$/.test(kind)) { out.left++; res = { done: true, what: 'not a job notice' }; }
      else {
        const data = { from: (m.from.name ? '"' + m.from.name.replace(/"/g, '') + '" ' : '') + '<' + m.from.email + '>', to: ['claims@grayco-cs.com'], subject: m.subject, text: m.text, html: m.html, created_at: m.date, message_id: m.messageId, headers: H, attachments: m.files.map(f => ({ filename: f.name, content_type: f.type, content: f.buf.toString('base64') })) };
        const r = await CI._test.processEvent({ type: 'email.received', data }); if (r.status >= 500) throw new Error('busy'); out.sent++; res = { done: true, what: 'claims' };
      }
    } catch (e) { res = { tries: (q.tries || 0) + 1, err: s(e && e.message).slice(0, 120) }; if (res.tries >= 20) res.done = true; }
    await C.kvListUpdate(QKEY, l => { const x = l.find(y => y && y.key === q.key); if (!x) return null; Object.assign(x, res, { at2: new Date().toISOString() }); return { list: l }; });
  }
  return out;
}
module.exports = { QKEY, queue, drain };
