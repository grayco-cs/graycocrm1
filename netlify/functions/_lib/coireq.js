/* ============================================================================
   GrayCo — 🛡 COI REQUESTS TO OUR INSURANCE AGENT.   netlify/functions/_lib/coireq.js   (patch COIREQ)

   Owner 12/11: "have an auto request for COI to our insurance email … the COI request needs the company we are sending it for,
   to send to our insurance lady" · "the request creates an auto e-mail for the project … all info in there" · "be able to edit the
   e-mail and approve it before it sends" · "when they send it back in our e-mail make sure it gets put into that job's documents".

   SETTINGS (⚙ Admin settings → 🛡 Insurance; admins change them): gc_insurance_cfg { agentEmail, agentName, by, at }. The agent's
     address is a SETTING — DEFAULT_AGENT is only what it reads before anyone saved one.
   THE REQUESTS (service store, kvCas — never deleted; "archived" hides one): gc_coi_requests [{ id 'COI-XXXXXX', status open |
     received, archived?, at, by, byName, rec { kind lead|customer|job|bidjob|gc, id, pid, name }, holder { name, address, email,
     copyHolder }, project { name, address, jobNo }, wording { ai, waiver, pnc, text }, neededBy, sendTo, to, cc, subject, text,
     sentId, files [{ ref, name, at, via, mid }], filed { <ref>: at } (the CRM page put it in the job's Files & Docs), log [] }]
   SEND (send(): a person clicked "✅ Approve & send" on the draft they could edit): From the person's own @grayco-cs.com address
     (else office@), To the agent setting (never what the page says), Cc office@, Reply-To the person + office@ (the lead-mail
     pattern), the subject always carries "[COI-XXXXXX]" (put back when edited away). Data-entry mode (pause.js) holds it.
   THE AGENT'S REPLY (onInbound(mail) — bid-inbox.js processEvent, every inbound route: the office@ / mailbox / e-mail-history
     copies included): from the agent's address (or the agent's own company domain — never a public mail domain) with a PDF →
     matched to a request by (1) the [COI-…] tag in the subject, (2) the thread (Re: our subject / In-Reply-To / References carrying
     the tag), (3) the holder's name AND the project name in the e-mail, exactly one open request. Matched → the PDFs are kept
     (crm-files), the request is "received"; the CRM page files them in the job's Files & Docs ("COI — <holder> — <date>",
     Insurance / COI) and logs it on the record. Not sure → gc_coi_unmatched + an Office To-Do "🛡 COI from our agent — pick the
     job" (⚙ Admin → 🛡 Insurance). Never a guess. The same e-mail twice is kept once.
   ========================================================================== */
'use strict';
const crypto = require('crypto');

const CFG = 'gc_insurance_cfg', KEY = 'gc_coi_requests', UNM = 'gc_coi_unmatched';
const DEFAULT_AGENT = 'adavis@clayandland.com';
const OFFICE = 'office@grayco-cs.com';
const PUBLIC_MAIL = /^(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|msn|aol|icloud|me|mac|att|sbcglobal|bellsouth|comcast|verizon|protonmail|proton|gmx|mail|zoho|yandex|charter|cox|earthlink)\./i;
const TAG_RE = /\[\s*COI-([A-Z0-9]{6})\s*\]/i;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function strs(v){ return Array.isArray(v) ? v.filter(function(x){ return typeof x === 'string'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ const t = s(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function ours(e){ return /@([a-z0-9-]+\.)*grayco-cs\.com$/i.test(s(e)); }
function sha(v){ return crypto.createHash('sha256').update(String(v)).digest('hex'); }
function coKey(v){ return low(v).replace(/[.,]/g, ' ').replace(/\b(llc|inc|co|corp|corporation|company|ltd|the|and|&)\b/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function L(){ return require('../bid-inbox.js')._lib; }
function C(){ return require('../portal.js')._core; }

/* swappable for tests: the clock, the stores, the mail, the file storage */
const _D = {
  now: function(){ return Date.now(); },
  kvGet: function(k){ return L().kvGet(k); },
  kvPut: function(k, v){ return L().kvPut(k, v); },
  kvCas: function(k, f){ return L().kvCas(k, f); },
  storeFile: function(buf, type, name){ return L().storeFile(buf, type, name); },
  officeTodo: function(id, label, note, extra){ try { return C().officeTodo(id, label, note, extra); } catch (e) { return false; } },
  send: async function(payload){
    const key = s(process.env.RESEND_API_KEY); if (!key) return { ok: false, status: 503, error: 'E-mail is not set up on the server yet.' };
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await r.json().catch(function(){ return {}; });
    if (require('./pause.js').heldAnswer(r)) return { ok: false, held: true, error: '⏸ Not sent — the CRM is in data-entry mode.' };
    if (!r.ok) return { ok: false, status: r.status, error: s(data && data.message) || 'The e-mail did not go out — try again.' };
    return { ok: true, id: s(data.id) };
  },
  shell: async function(html, who){ try { return await require('./brand.js').shellFor(html, { email: who.email, name: who.name }); } catch (e) { return html; } }
};

function iso(){ return new Date(_D.now()).toISOString(); }
function today(){ const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(_D.now())).forEach(function(x){ p[x.type] = x.value; }); return p.year + '-' + p.month + '-' + p.day; }
function mdy(day){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(day)); return m ? m[2] + '/' + m[3] + '/' + m[1] : s(day); }

/* ── the setting ── */
async function cfg(){
  const c = obj(await _D.kvGet(CFG));
  return { agentEmail: okEmail(c.agentEmail) ? low(c.agentEmail) : DEFAULT_AGENT, agentName: clip(c.agentName, 80), saved: okEmail(c.agentEmail), by: s(c.by), at: s(c.at) };
}
async function cfgSet(b, who){
  const e = low(b && b.agentEmail);
  if (!okEmail(e)) return { ok: false, error: 'Type the agent’s e-mail address (name@company.com).' };
  if (ours(e)) return { ok: false, error: 'That is a GrayCo address — type our insurance agent’s address.' };
  const c = { agentEmail: e, agentName: clip(s(b && b.agentName).replace(/[<>"\r\n]/g, ' '), 80), by: s(who && who.email), at: iso() };
  await _D.kvPut(CFG, c);
  return Object.assign({ ok: true }, await cfg());
}

/* ── the list ── */
async function list(){ return arr(await _D.kvGet(KEY)); }
async function unmatched(){ return arr(await _D.kvGet(UNM)); }
function newId(){ return 'COI-' + crypto.randomBytes(6).toString('hex').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6).padEnd(6, '0'); }
function tagOf(t){ const m = TAG_RE.exec(s(t)); return m ? 'COI-' + m[1].toUpperCase() : ''; }
function withTag(subject, id){ const t = s(subject).replace(/\[\s*COI-[A-Z0-9]*\s*\]/ig, '').replace(/\s+/g, ' ').trim(); return clip((t || 'COI request') + ' [' + id + ']', 220); }
function pub(r){ if (!r) return null; const o = Object.assign({}, r); delete o.mids; return o; }

/* the e-mail the page drafts — the same words the server would write (the page may change every word but the tag) */
function draft(q){
  q = q || {}; const h = q.holder || {}, p = q.project || {}, w = q.wording || {};
  const lines = [];
  lines.push('Hi' + (s(q.agentName) ? ' ' + s(q.agentName).split(/\s+/)[0] : '') + ',');
  lines.push('');
  lines.push('Please issue a certificate of insurance for GrayCo Construction Services, LLC with this certificate holder:');
  lines.push('');
  lines.push('Certificate holder: ' + (s(h.name) || '—'));
  lines.push('Holder address: ' + (s(h.address) || '—'));
  if (s(p.name) || s(p.address) || s(p.jobNo)) {
    lines.push('');
    lines.push('Project: ' + [s(p.name), s(p.jobNo) ? 'Job #' + s(p.jobNo) : ''].filter(Boolean).join(' — '));
    if (s(p.address)) lines.push('Project address: ' + s(p.address));
  }
  const need = [];
  if (w.ai) need.push('Additional insured: ' + (s(h.name) || 'the certificate holder'));
  if (w.waiver) need.push('Waiver of subrogation in favor of the certificate holder');
  if (w.pnc) need.push('Primary and non-contributory');
  if (need.length || s(w.text)) {
    lines.push('');
    lines.push('Wording they asked for:');
    need.forEach(function(x){ lines.push('• ' + x); });
    if (s(w.text)) s(w.text).split(/\n/).forEach(function(x){ if (s(x)) lines.push('• ' + s(x)); });
  }
  lines.push('');
  if (s(q.neededBy)) lines.push('Needed by: ' + mdy(q.neededBy));
  const to = arr([]).concat(s(q.sendTo) ? [s(q.sendTo)] : []).concat(h.copyHolder && okEmail(h.email) ? [low(h.email)] : []);
  lines.push('Please send the COI to: ' + (to.length ? to.join(' and ') : OFFICE) + (h.copyHolder && okEmail(h.email) ? '' : ' (please reply to this e-mail with the PDF)'));
  lines.push('');
  lines.push('Thank you,');
  lines.push(s(q.byName) || 'GrayCo Construction Services');
  return lines.join('\n');
}
function draftSubject(q){ const h = (q && q.holder) || {}, p = (q && q.project) || {}; return 'COI request — ' + (s(h.name) || 'certificate holder') + (s(p.name) ? ' — ' + s(p.name) : ''); }

/* what must be there before it can go: the holder's name and address */
function missing(q){ const h = (q && q.holder) || {}, m = []; if (!s(h.name)) m.push('the certificate holder’s name'); if (!s(h.address)) m.push('the holder’s address'); return m; }

function textHtml(t){ return '<div style="font:15px/1.5 Arial,sans-serif">' + s(t).split(/\n{2,}/).map(function(p){ return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>'; }).join('') + '</div>'; }

/* ── send: a person approved the draft ── */
async function send(b, who){
  b = b || {};
  const m = missing(b); if (m.length) return { ok: false, code: 400, missing: m, error: 'Add ' + m.join(' and ') + ' first.' };
  const c = await cfg();
  const text = String(b.text || '').replace(/\r/g, '').trim().slice(0, 12000);
  if (!text) return { ok: false, code: 400, error: 'The e-mail is empty — type the message first.' };
  const have = await list();
  let id = /^COI-[A-Z0-9]{6}$/.test(s(b.id)) ? s(b.id) : newId();
  if (have.some(function(x){ return x.id === id; })) { if (s(b.sentKey) && have.some(function(x){ return x.id === id && x.sentKey === s(b.sentKey); })) return { ok: true, already: true, request: pub(have.find(function(x){ return x.id === id; })) }; id = newId(); }
  const subject = withTag(s(b.subject) || draftSubject(b), id);
  const me = low(who.email), mine = /@grayco-cs\.com$/.test(me), name = clip(s(who.name) || me.split('@')[0], 60).replace(/[<>"\\,;:@]/g, ' ');
  const atts = [];
  for (const a of arr(b.attachments).slice(0, 5)) {
    const nm = s(a.filename).replace(/[\\/\r\n\0]/g, '').slice(0, 150), b64 = s(a.content).replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
    if (!/\.pdf$/i.test(nm) || !/^[A-Za-z0-9+/]*={0,2}$/.test(b64) || b64.length > 14000000) return { ok: false, code: 400, error: 'Attachments: PDF files only, 10 MB in all.' };
    if (Buffer.from(b64.slice(0, 8), 'base64').toString('latin1').slice(0, 5) !== '%PDF-') return { ok: false, code: 400, error: nm + ' is not a real PDF.' };
    atts.push({ filename: nm, content: b64 });
  }
  const payload = { from: mine ? name + ' <' + me + '>' : 'GrayCo Construction Services <' + OFFICE + '>', to: [c.agentEmail], cc: me === OFFICE ? [] : [OFFICE],
    reply_to: (mine && me !== OFFICE ? [me] : []).concat([OFFICE]), subject: subject, html: await _D.shell(textHtml(text), { email: mine ? me : OFFICE, name: name }), text: text,
    headers: { 'X-GrayCo-CRM': 'coi', 'X-GrayCo-Item': 'coi:' + id } };
  if (atts.length) payload.attachments = atts;
  const r = await _D.send(payload);
  if (!r.ok) return { ok: false, code: r.held ? 200 : 502, held: !!r.held, error: r.error };
  const h = b.holder || {}, p = b.project || {}, w = b.wording || {}, rc = b.rec || {};
  const rec = { id: id, status: 'open', at: iso(), day: today(), by: me, byName: name, sentKey: clip(b.sentKey, 60), sentId: s(r.id),
    rec: { kind: /^(lead|customer|job|bidjob|gc)$/.test(s(rc.kind)) ? s(rc.kind) : 'job', id: clip(rc.id, 120), pid: clip(rc.pid, 120), name: clip(rc.name, 160) },
    holder: { name: clip(h.name, 160), address: clip(h.address, 300), email: okEmail(h.email) ? low(h.email) : '', copyHolder: !!h.copyHolder },
    project: { name: clip(p.name, 160), address: clip(p.address, 300), jobNo: clip(p.jobNo, 40) },
    wording: { ai: !!w.ai, waiver: !!w.waiver, pnc: !!w.pnc, text: clip(w.text, 1500) }, neededBy: /^\d{4}-\d{2}-\d{2}$/.test(s(b.neededBy)) ? s(b.neededBy) : '',
    sendTo: clip(b.sendTo, 200), to: c.agentEmail, agentName: c.agentName, cc: payload.cc, subject: subject, text: text.slice(0, 6000), attachments: atts.map(function(a){ return a.filename; }),
    files: [], filed: {}, mids: [], log: [{ at: iso(), by: name, what: 'sent to ' + c.agentEmail }] };
  try { await _D.kvCas(KEY, function(v){ return arr(v).filter(function(x){ return x.id !== id; }).concat([rec]); }); }
  catch (e) { return { ok: true, request: pub(rec), warn: 'Sent — but the COI list was busy and did not keep it; the e-mail itself went out.' }; }
  return { ok: true, request: pub(rec) };
}

/* ── a person's changes: received / reopen / archive / the page filed a PDF / a PDF uploaded on the record ── */
async function mark(b, who){
  const id = s(b && b.id), op = s(b && b.what), by = clip(s(who && (who.name || who.email)), 80);
  if (!/^(received|open|archive|unarchive|filed|file)$/.test(op)) return { ok: false, code: 400, error: 'Unknown change.' };
  let out = null;
  await _D.kvCas(KEY, function(v){
    const l = arr(v), i = l.findIndex(function(x){ return x.id === id; }); if (i < 0) return l;
    const x = Object.assign({}, l[i]); x.log = arr(x.log).slice(-60); x.filed = obj(x.filed); x.files = arr(x.files);
    if (op === 'received') { x.status = 'received'; x.receivedAt = x.receivedAt || iso(); x.log.push({ at: iso(), by: by, what: 'marked received' }); }
    if (op === 'open') { x.status = 'open'; x.log.push({ at: iso(), by: by, what: 'reopened' }); }
    if (op === 'archive') { x.archived = true; x.log.push({ at: iso(), by: by, what: 'archived' }); }
    if (op === 'unarchive') { x.archived = false; x.log.push({ at: iso(), by: by, what: 'back from the archive' }); }
    if (op === 'filed' && /^sb:crm-files\//.test(s(b.ref))) x.filed[s(b.ref)] = iso();
    if (op === 'file' && /^sb:crm-files\/[0-9a-f]{64}\.pdf$/.test(s(b.ref)) && !x.files.some(function(f){ return f.ref === s(b.ref); })) {
      x.files.push({ ref: s(b.ref), name: clip(b.name, 150) || 'COI.pdf', at: iso(), via: 'uploaded by ' + by }); x.status = 'received'; x.receivedAt = x.receivedAt || iso();
      if (b.filedToJob) x.filed[s(b.ref)] = iso(); x.log.push({ at: iso(), by: by, what: 'COI PDF added' });
    }
    l[i] = x; out = x; return l;
  });
  return out ? { ok: true, request: pub(out) } : { ok: false, code: 404, error: 'That COI request is not in the list.' };
}

/* ── an agent e-mail nobody could place → a person picks the request / the job ── */
async function pick(b, who){
  const mid = s(b && b.mid), rid = s(b && b.id), pid = clip(s(b && b.pid), 120), by = clip(s(who && (who.name || who.email)), 80);
  const u = (await unmatched()).find(function(x){ return x.mid === mid && !x.done; });
  if (!u) return { ok: false, code: 404, error: 'That e-mail is already placed.' };
  if (!rid && !pid) return { ok: false, code: 400, error: 'Pick the COI request or the job first.' };
  const id = rid || newId(); let out = null;
  await _D.kvCas(KEY, function(v){
    const l = arr(v); let i = l.findIndex(function(x){ return x.id === id; });
    if (i < 0) { if (rid) return l; l.push({ id: id, status: 'received', at: iso(), day: today(), by: '', byName: 'our agent (not requested in the CRM)', rec: { kind: 'job', id: pid, pid: pid, name: clip(b.jobName, 160) },
      holder: { name: clip(b.holder, 160) || '—', address: '', email: '', copyHolder: false }, project: { name: clip(b.jobName, 160), address: '', jobNo: '' }, wording: {}, neededBy: '', subject: u.subject, files: [], filed: {}, mids: [], log: [] }); i = l.length - 1; }
    const x = Object.assign({}, l[i]); x.files = arr(x.files); x.mids = strs(x.mids); x.log = arr(x.log);
    u.files.forEach(function(f){ if (!x.files.some(function(y){ return y.ref === f.ref; })) x.files.push(Object.assign({}, f, { via: 'agent e-mail (placed by ' + by + ')', mid: mid })); });
    if (x.mids.indexOf(mid) < 0) x.mids.push(mid);
    x.status = 'received'; x.receivedAt = x.receivedAt || iso(); x.filed = obj(x.filed); x.log.push({ at: iso(), by: by, what: 'agent’s COI e-mail placed here' });
    l[i] = x; out = x; return l;
  });
  if (!out) return { ok: false, code: 404, error: 'That COI request is not in the list.' };
  await _D.kvCas(UNM, function(v){ return arr(v).map(function(x){ return x.mid === mid ? Object.assign({}, x, { done: true, doneAt: iso(), doneBy: by, to: id }) : x; }); });
  return { ok: true, request: pub(out) };
}

/* ── the agent's reply ── */
function fromAgent(from, agent){
  const f = low(from), a = low(agent); if (!okEmail(f) || !okEmail(a) || ours(f)) return false;
  if (f === a) return true;
  const fd = f.split('@')[1], ad = a.split('@')[1];
  return !!fd && fd === ad && !PUBLIC_MAIL.test(ad + '.');
}
function normSubj(t){ return low(t).replace(/^\s*((re|fw|fwd|aw)\s*:\s*)+/i, '').replace(/\[\s*coi-[a-z0-9]*\s*\]/g, '').replace(/\s+/g, ' ').trim(); }
function match(mail, l){
  const open = l.filter(function(x){ return !x.archived; });
  const H = mail.headers || {};
  const t = tagOf(mail.subject) || tagOf(s(H['in-reply-to']) + ' ' + s(H.references)) || tagOf(s(mail.text).slice(0, 4000));
  if (t) { const x = open.find(function(r){ return r.id === t; }) || l.find(function(r){ return r.id === t; }); if (x) return { req: x, by: 'tag' }; }
  const ns = normSubj(mail.subject);
  if (ns) { const th = open.filter(function(r){ return r.status === 'open' && normSubj(r.subject) === ns; }); if (th.length === 1) return { req: th[0], by: 'thread' }; }
  const words = ' ' + coKey(s(mail.subject) + ' ' + s(mail.text).slice(0, 8000)) + ' ';
  const hp = open.filter(function(r){ if (r.status !== 'open') return false; const hk = coKey(r.holder && r.holder.name), pk = coKey(r.project && r.project.name); return hk.length >= 3 && pk.length >= 3 && words.indexOf(' ' + hk + ' ') > -1 && words.indexOf(' ' + pk + ' ') > -1; });
  if (hp.length === 1) return { req: hp[0], by: 'holder+project' };
  return null;
}
async function onInbound(mail){
  if (!mail || !mail.from) return { hit: false };
  const c = await cfg();
  if (!fromAgent(mail.from.email, c.agentEmail)) return { hit: false, why: 'not the agent' };
  const pdfs = arr(mail.files).filter(function(f){ return f.buf && (/pdf/i.test(s(f.type)) || /\.pdf$/i.test(s(f.name))) && f.buf.slice(0, 5).toString('latin1') === '%PDF-'; });
  if (!pdfs.length) return { hit: false, why: 'no PDF' };
  const mid = s(mail.messageId) || sha([mail.from.email, mail.subject, mail.date, pdfs.map(function(f){ return f.buf.length; }).join(',')].join('|')).slice(0, 40);
  const l = await list();
  if (l.some(function(x){ return strs(x.mids).indexOf(mid) > -1; })) return { hit: true, already: true };
  if ((await unmatched()).some(function(x){ return x.mid === mid; })) return { hit: true, already: true, unmatched: true };
  const files = [];
  for (const f of pdfs.slice(0, 5)) { const st = await _D.storeFile(f.buf, 'application/pdf', s(f.name) || 'COI.pdf'); if (st && st.ref) files.push({ ref: st.ref, name: clip(f.name, 150) || 'COI.pdf', at: iso(), via: 'agent e-mail', mid: mid }); }
  if (!files.length) throw new Error('the COI could not be kept');
  const m = match(mail, l);
  if (!m) {
    const u = { mid: mid, at: iso(), from: low(mail.from.email), subject: clip(mail.subject, 220), text: clip(mail.text, 1500), files: files, done: false };
    await _D.kvCas(UNM, function(v){ const x = arr(v); return x.some(function(y){ return y.mid === mid; }) ? x : x.concat([u]); });
    await _D.officeTodo('coi_pick_' + sha(mid).slice(0, 16), '🛡 COI from our agent — pick the job', 'Our insurance agent sent a certificate (' + clip(mail.subject, 120) + ') and the CRM could not tell which request it answers. ⚙ Admin settings → 🛡 Insurance → pick the job.', { kind: 'coi_pick' });
    return { hit: true, matched: false };
  }
  let out = null;
  await _D.kvCas(KEY, function(v){
    const x0 = arr(v), i = x0.findIndex(function(r){ return r.id === m.req.id; }); if (i < 0) return x0;
    const x = Object.assign({}, x0[i]); x.files = arr(x.files); x.mids = strs(x.mids); x.log = arr(x.log); x.filed = obj(x.filed);
    if (x.mids.indexOf(mid) > -1) { out = x; return x0; }
    files.forEach(function(f){ if (!x.files.some(function(y){ return y.ref === f.ref; })) x.files.push(f); });
    x.mids.push(mid); x.status = 'received'; x.receivedAt = x.receivedAt || iso(); x.matchedBy = m.by; x.log.push({ at: iso(), by: 'Agent e-mail', what: 'COI received (matched by ' + m.by + ')' });
    x0[i] = x; out = x; return x0;
  });
  if (out) { try { await require('./gcdocs.js').onCoiReceived(out); } catch (e) {} }   /* patch GCDOCS: a COI the GC paperwork asked for → that customer's portal */
  return { hit: true, matched: true, id: m.req.id, by: m.by, files: files.length, request: pub(out) };
}

module.exports = { CFG, KEY, UNM, DEFAULT_AGENT, OFFICE, cfg, cfgSet, list, unmatched, send, mark, pick, onInbound, match, fromAgent, draft, draftSubject, missing, withTag, tagOf, newId, today, mdy, pub, _D };
