/* ============================================================================
   GrayCo — RÉSUMÉS E-MAILED TO GRAYCO → THE HIRING BOARD (patch RESUMES).   netlify/functions/_lib/resumemail.js

   Owner: "when i get resumes in my email i need those to go in my crm too automatically in hiring".
   The "🌐 All GrayCo e-mail" sync (mail-all-sync, every 15 minutes, Google domain-wide delegation, gmail.readonly) already
   looks at the new mail of every GrayCo mailbox (metadata only). Here:
     queue(box, rows)  an incoming e-mail that MAY be a job application (a job board's "new application" notice — Indeed,
                       ZipRecruiter, LinkedIn, Facebook…; "résumé" / "application for" in the subject; a file with résumé words)
                       is queued once (gc_kv "gc_mail_resume_q" — gc_mail_* keys are admin-only, docs/email-all.sql).
     drain()           the background half (bid-inbox-background, 15 minutes allowed) fetches the whole message with its files
                       and judges it (judge()):
                         sure   → an application on the SAME service-only list the website's careers form uses
                                  ("gc_website_apps", status 'new'); an admin's CRM files it on the Hiring board at its first
                                  stage (Applied) exactly like a website application (website-intake ?list=1 / ?act=imported)
                         maybe  → status 'maybe': Admin → Hiring → "Maybe résumés — review" (Add / Not a resume)
                         no     → nothing kept
                       The résumé file goes in the CRM's file store (crm-files, its SHA-256 is its name — the same file is never
                       kept twice) and the candidate holds its reference, like every other CRM file.
   Never twice: one queue item per mailbox + message; one application per Message-ID (the same e-mail in two mailboxes);
   an applicant already on the Hiring board or already waiting (same e-mail or phone) is kept as 'duplicate' (archived, not
   shown) — never a second candidate.
   The notice: one 🔔 For you post in the CRM to whoever ⚙ Settings → 🔔 Who gets alerts sends hiring to (kind hiring_resume,
   default the office) — never an e-mail, a push or a text, and NEVER anything to the applicant.
   Read only — nothing here sends, changes or deletes mail.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const QKEY = 'gc_mail_resume_q', QKEEP = 1500, APPS_KEEP = 500, MAX_FILE = 4 * 1024 * 1024;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function env(k){ return s(process.env[k]); }
function nowIso(){ return new Date().toISOString(); }
function core(){ return require('../portal.js')._core; }
function on(){ return env('RESUME_MAIL_OFF') !== '1'; }
function staff(e){ return /@([a-z0-9-]+\.)*grayco-cs\.com$/i.test(s(e)); }
function domainOf(e){ const m = /@([^@\s>]+)$/.exec(low(e)); return m ? m[1] : ''; }

/* ── the words ── */
const BOARDS = [
  [/(^|\.)indeed(email)?\.com$/, 'Indeed'], [/(^|\.)ziprecruiter\.com$/, 'ZipRecruiter'], [/(^|\.)linkedin\.com$/, 'LinkedIn'],
  [/(^|\.)(facebookmail|facebook)\.com$/, 'Facebook'], [/(^|\.)glassdoor\.com$/, 'Glassdoor'], [/(^|\.)monster\.com$/, 'Monster'],
  [/(^|\.)careerbuilder\.com$/, 'CareerBuilder'], [/(^|\.)snagajob\.com$/, 'Snagajob'], [/(^|\.)craigslist\.org$/, 'Craigslist'],
  [/(^|\.)jobcase\.com$/, 'Jobcase'], [/(^|\.)workstream\.(us|is)$/, 'Workstream']
];
function boardOf(email){ const d = domainOf(email); if (!d) return ''; const b = BOARDS.find(x => x[0].test(d)); return b ? b[1] : ''; }
/* the employer side of a job board: someone applied to OUR job */
const APPLY_SUBJ = /\b(new (job )?(application|applicant|candidate)s?|(has )?applied (to|for)|applicant for|candidate for|application for|application from|wants to work|is interested in your)\b/i;
/* a person writing in */
const RESUME_SUBJ = /(r[eé]sum[eé]s?\b|\bcv\b|curriculum vitae|\bjob application\b|\bemployment application\b|\bapplication for\b|\bapplying for\b|\bapply for\b|\bseeking (employment|a position|work)\b|\blooking for (work|a job|employment)\b|\binterested in (the|a|your) .{0,40}\b(position|job|opening)\b)/i;
/* never an application to us: our own job search, the boards' marketing and billing, other business mail */
const NOT_OURS = /(\byour application\b|\bapplication (was |has been )?(sent|submitted|received|viewed|status|update)\b|\bthank(s| you) for (applying|your application)\b|\byou applied\b|^\s*indeed application:|\bjob alert|\bjobs? for you\b|\brecommended jobs?\b|\bnew jobs\b|\bjob matches\b|\bsponsor|\bbudget\b|\binvoice\b|\breceipt\b|\bpayment\b|\bbilling\b|\bperformance\b|\bweekly (summary|report|update)\b|\bviews?\b|\bwebinar\b|\bnewsletter\b|\bpassword\b|\bverify\b|\bsecurity (code|alert)\b|\bbid\b|\bproposal\b|\bestimate\b|\bquote\b|\bpurchase order\b|\bunsubscribe\b)/i;
const SOFT_WORDS = /(r[eé]sum[eé]|\bcv\b|\bappl(y|ying|ied|icant|ication)\b|\bposition\b|\bhiring\b|\bjob opening\b|\bemployment\b)/i;
const DOC_EXT = /\.(pdf|docx?|rtf|txt|odt)$/i;
const NOT_RESUME_FILE = /(invoice|estimate|proposal|\bbid\b|plan|drawing|w-?9|\bcoi\b|insurance|certificate|contract|quote|statement|receipt|scope|spec|permit|purchase|order|lien|waiver|agreement)/i;
const RESUME_FILE = /(r[eé]sum[eé]|\bcv\b|curriculum)/i;
const SECTIONS = [/\b(work |professional |employment )?(experience|history)\b/i, /\beducation\b|\bhigh school\b|\bdiploma\b|\bged\b/i, /\bskills\b/i,
  /\b(objective|summary|profile)\b/i, /\breferences\b/i, /\bcertifications?\b|\blicen[sc]es?\b|\bosha\b/i];
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const PHONE_RE = /(?:\+?1[\s.-]?)?\(?\b(\d{3})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})\b/;
const NAME_STOP = /\b(indeed|linkedin|ziprecruiter|facebook|glassdoor|monster|careerbuilder|snagajob|craigslist|team|jobs?|hiring|notifications?|no-?reply|support|admin|office|info|mail|recruit(ing|er)?|talent|careers?|grayco|resume|r[eé]sum[eé]|application|applicant|candidate|new|position)\b/i;

/* "resume" the verb ("Resume work on order 4411", "resuming the schedule") is not a résumé */
const RESUME_VERB = /\bresum(e|es|ed|ing)\s+(work|on|the|our|your|my|normal|operations?|service|shipping|production|schedule|construction|meeting|delivery|deliveries|billing|payments?|activity|after|tomorrow|today|monday|tuesday|wednesday|thursday|friday)\b/ig;
function cleanSubject(v){ let t = s(v); for (let i = 0; i < 4; i++) t = t.replace(/^\s*(re|fwd?|fw)\s*:\s*/i, ''); return t.replace(RESUME_VERB, ' ').replace(/\s+/g, ' ').trim(); }
function isPersonName(v){
  const t = s(v).replace(/\s+/g, ' ');
  if (t.length < 4 || t.length > 50 || NAME_STOP.test(t) || /\d|@/.test(t)) return false;
  return /^[A-Z][A-Za-z'’.-]+(?: [A-Z][A-Za-z'’.-]*){1,3}$/.test(t);
}
function titleName(v){ const t = s(v).replace(/\s+/g, ' '); return t === t.toUpperCase() && /[A-Z]/.test(t) ? t.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()) : t; }
function digits10(p){ const d = s(p).replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; }
function tidyPhone(p){ const d = digits10(p); return d ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : ''; }
function phoneIn(text){ const m = PHONE_RE.exec(s(text)); return m ? tidyPhone(m[1] + m[2] + m[3]) : ''; }
function emailsIn(text){ return Array.from(new Set((s(text).match(EMAIL_RE) || []).map(low))); }
function stripPos(v){ return s(v).replace(/^(the|a|an|your)\s+/i, '').replace(/\s+(job|position|role|opening)$/i, '').replace(/\s+at\s+.+$/i, '').replace(/[.!:]+$/, '').trim(); }

/* ── 1. the metadata row (every synced mailbox, every 15 minutes) → worth reading? ── */
function rowLooks(r){
  if (!r || r.dir !== 'in' || !r.id) return false;
  if (arr(r.labels).some(l => l === 'SPAM' || l === 'TRASH' || l === 'DRAFT')) return false;
  const subj = cleanSubject(r.subject), fwd = /^\s*(fwd?|fw)\s*:/i.test(s(r.subject));
  if (staff(r.from) && !fwd) return false;
  if (NOT_OURS.test(subj)) return false;
  if (boardOf(r.from)) return APPLY_SUBJ.test(subj) || RESUME_SUBJ.test(subj);
  if (RESUME_SUBJ.test(subj)) return true;
  return !!r.att && SOFT_WORDS.test(subj + ' ' + s(r.snippet));
}
async function queue(box, rows, deps){
  if (!on()) return 0;
  box = low(box);
  const since = Date.now() - Math.max(1, parseInt(env('RESUME_MAIL_DAYS') || '14', 10)) * 864e5;   /* the first look reads 30 days: only the last 2 weeks become applicants */
  const add = arr(rows).filter(r => rowLooks(r) && !(Date.parse(r.at) < since)).map(r => ({ key: box + ':' + r.id, box, id: s(r.id), thread: s(r.thread), mid: s(r.mid), at: s(r.at), queuedAt: nowIso() }));
  if (!add.length) return 0;
  const C = (deps && deps.core) || core();
  let n = 0;
  const w = await C.kvListUpdate(QKEY, l => {
    const have = {}; l.forEach(x => { if (x && x.key) have[x.key] = 1; });
    const fresh = add.filter(x => !have[x.key]); n = fresh.length;
    return fresh.length ? { list: l.concat(fresh).slice(-QKEEP), check: l2 => fresh.every(f => l2.some(y => y && y.key === f.key)) } : null;
  });
  return w && w.ok ? n : 0;
}

/* ── 2. the whole message → sure / maybe / no ── */
function fileText(f){
  const ext = low(s(f && f.name).split('.').pop());
  try { return require('./tradeguess.js').text(f.buf, ext === 'doc' ? 'txt' : ext) || ''; } catch (e) { return ''; }
}
function resumeScore(text){
  const t = s(text); if (!t) return { n: 0, contact: false, like: false };
  const n = SECTIONS.filter(rx => rx.test(t)).length, contact = EMAIL_RE.test(t) || PHONE_RE.test(t); EMAIL_RE.lastIndex = 0;
  return { n, contact, like: n >= 3 || (n >= 2 && contact) };
}
function firstNameLine(text){
  const lines = s(text).split(/\n+/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 6);
  for (const l of lines) { const t = titleName(l); if (isPersonName(t)) return t; }
  return '';
}
/* a staff forward: the original sender from the forwarded header block */
function forwardedFrom(text){
  const m = /(?:^|\n)\s*From:\s*(?:"?([^"<\n]*?)"?\s*)?<?([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})>?/i.exec(s(text));
  return m ? { name: s(m[1]), email: low(m[2]) } : null;
}
/* "Jane Doe applied to Laborer", "New application: Laborer - Jane Doe", "New candidate for Laborer: Jane Doe" … */
function fromBoardSubject(subj){
  const t = cleanSubject(subj); let m;
  if ((m = /^(.+?)\s+(?:has\s+)?applied\s+(?:to|for)\s+(?:your\s+|the\s+)?(.+)$/i.exec(t))) return { name: s(m[1]), position: stripPos(m[2]) };
  if ((m = /^(.+?)\s+is interested in\s+(?:your\s+)?(.+)$/i.exec(t))) return { name: s(m[1]), position: stripPos(m[2]) };
  if ((m = /\b(?:application|applicant|candidate)s?\s+for\s+(.+?)\s*(?:\bfrom\b|:|[-–—|])\s*(.+)$/i.exec(t))) return { position: stripPos(m[1]), name: s(m[2]) };
  if ((m = /\bnew\s+(?:job\s+)?(?:application|applicant|candidate)s?\s*(?:for)?\s*[:\-–—]\s*(.+?)\s+[-–—|]\s+(.+)$/i.exec(t))) {
    const a = s(m[1]), b = s(m[2]); return isPersonName(b) || !isPersonName(a) ? { position: stripPos(a), name: b } : { position: stripPos(b), name: a };
  }
  if ((m = /\bnew\s+(?:job\s+)?(?:application|applicant|candidate)s?\s*(?:for)?\s*[:\-–—]\s*(.+)$/i.exec(t))) return isPersonName(m[1]) ? { name: s(m[1]), position: '' } : { name: '', position: stripPos(m[1]) };
  if ((m = /\bapplication\s+(?:for|to)\s+(?:the\s+)?(.+?)(?:\s+(?:position|job|role))?(?:\s*[-–—|]\s*(.+))?$/i.exec(t))) return { position: stripPos(m[1]), name: s(m[2]) };
  return { name: '', position: '' };
}
function matchPosition(p, positions){
  const want = low(stripPos(p)); if (!want) return '';
  const hit = arr(positions).map(s).filter(Boolean).find(x => low(x) === want);
  return hit || '';
}
/* judge(mail, ctx) → { verdict: 'sure'|'maybe'|'no', why, source, name, email, phone, position, file } (pure: no I/O)
   mail: money-box.js mailOf() — { from{email,name}, subject, text, html, files[{name,type,size,buf}], headers, messageId, date }
   ctx:  { positions: [] } */
function judge(mail, ctx){
  ctx = ctx || {};
  const out = { verdict: 'no', why: '', source: '', name: '', email: '', phone: '', position: '', file: null, score: 0 };
  const subj = cleanSubject(mail && mail.subject), text = s(mail && mail.text), H = (mail && mail.headers) || {};
  let from = { email: low(mail && mail.from && mail.from.email), name: s(mail && mail.from && mail.from.name) };
  if (staff(from.email)) {   /* a GrayCo person forwarded it: judge the original sender */
    if (!/^\s*(fwd?|fw)\s*:/i.test(s(mail.subject))) { out.why = 'GrayCo\'s own e-mail'; return out; }
    const f = forwardedFrom(text); if (!f || staff(f.email)) { out.why = 'forwarded, original sender unknown'; return out; }
    from = f;
  }
  if (NOT_OURS.test(subj)) { out.why = 'not an application to GrayCo'; return out; }
  const board = boardOf(from.email);
  /* the best file: a document (not an invoice / plan / …), a résumé by its name or by what it says */
  let best = null;
  arr(mail && mail.files).forEach(f => {
    if (!f || !f.buf || !DOC_EXT.test(s(f.name)) || NOT_RESUME_FILE.test(s(f.name))) return;
    const txt = fileText(f), sc = resumeScore(txt), named = RESUME_FILE.test(s(f.name));
    const rank = (named ? 10 : 0) + sc.n + (sc.contact ? 1 : 0);
    if (!best || rank > best.rank) best = { f, txt, sc, named, rank };
  });
  const fileOk = !!(best && (best.named || best.sc.like));
  const rtxt = best ? best.txt : '';
  if (fileOk) out.file = best.f;
  out.score = best ? best.rank : 0;
  const replyTo = emailsIn(H['reply-to']).find(e => !staff(e) && !/no-?reply|do-?not-?reply|notification/i.test(e)) || '';
  const pickEmail = cands => cands.find(e => e && !staff(e) && !/no-?reply|do-?not-?reply|notification|support@|jobs?@|alerts?@/i.test(e) && !(boardOf(e) && !/indeedemail\.com$/.test(e))) || '';
  if (board) {
    out.source = board;
    if (!(APPLY_SUBJ.test(subj) || RESUME_SUBJ.test(subj))) { out.why = board + ' e-mail that is not an application'; return out; }
    const b = fromBoardSubject(subj);
    out.name = isPersonName(titleName(b.name)) ? titleName(b.name) : (firstNameLine(rtxt) || '');
    out.position = matchPosition(b.position, ctx.positions);
    out.email = replyTo || pickEmail(emailsIn(rtxt)) || pickEmail(emailsIn(text));
    out.phone = phoneIn(rtxt) || (/\bphone\b/i.test(text) ? phoneIn((/phone[^\n]{0,40}/i.exec(text) || [''])[0]) : '');
    if (out.name) { out.verdict = 'sure'; out.why = board + ' application notice'; }
    else { out.verdict = 'maybe'; out.why = board + ' notice — the applicant\'s name was not found'; }
    return out;
  }
  /* a person writing in (or a forward of one) */
  if (!fileOk && arr(mail && mail.files).some(f => f && NOT_RESUME_FILE.test(s(f.name)))) { out.why = 'business papers (invoice / plans / …), not a résumé'; return out; }
  out.source = 'E-mail';
  const subjOk = RESUME_SUBJ.test(subj);
  const pos = (/\b(?:for|as)\s+(?:the\s+|a\s+|an\s+)?([A-Za-z /&-]{3,40}?)\s+(?:position|job|role|opening)\b/i.exec(subj) || /\bapplication\s+for\s+(?:the\s+)?(.+)$/i.exec(subj) || [])[1];
  out.position = matchPosition(pos, ctx.positions);
  out.name = (isPersonName(titleName(from.name)) ? titleName(from.name) : '') || firstNameLine(rtxt);
  out.email = staff(from.email) || boardOf(from.email) ? pickEmail(emailsIn(rtxt)) : from.email;
  out.phone = phoneIn(rtxt) || phoneIn(text.slice(0, 3000));
  if (fileOk && ((subjOk && (best.named || best.sc.like)) || (best.named && best.sc.like)) && out.name) { out.verdict = 'sure'; out.why = 'a résumé was attached' + (subjOk ? ' and the subject says so' : ''); return out; }
  if (fileOk || subjOk || (best && best.sc.n >= 2)) {
    if (!out.file && best && best.sc.n >= 2) out.file = best.f;
    out.verdict = 'maybe'; out.why = fileOk ? 'a file that reads like a résumé' : subjOk ? 'the subject talks about a job / résumé' : 'a file that might be a résumé'; return out;
  }
  out.why = 'no résumé found';
  return out;
}

/* ── 3. the applications list (the website careers form's service-only list) ── */
function L(){ return require('../bid-inbox.js')._lib; }
async function appsKey(){ let T = 'gc_kv'; try { T = await require('../bid-inbox.js')._test.kvTable(); } catch (e) {} return T === 'gc_kv' ? 'users__website_apps' : 'gc_website_apps'; }
const APPS = {
  get: async () => arr(await L().kvGet(await appsKey())),
  cas: async fn => L().kvCas(await appsKey(), v => fn(arr(v)))
};
function appIdOf(box, q, mid){ return 'MAPP' + crypto.createHash('sha256').update(low(mid) || (low(box) + ':' + s(q.id))).digest('hex').slice(0, 14).toUpperCase(); }
/* the same person already there? (the Hiring board, or an application still waiting) — e-mail or phone */
function sameAs(app, candidates, apps){
  const e = low(app.email), p = digits10(app.phone);
  if (!e && !p) return null;
  const hit = x => x && ((e && low(x.email) === e) || (p && digits10(x.phone) === p));
  const c = arr(candidates).find(x => x && !x.deleted && hit(x)); if (c) return { kind: 'candidate', id: s(c.id) };
  const a = arr(apps).find(x => x && x.id !== app.id && x.status !== 'notresume' && x.status !== 'duplicate' && hit(x)); if (a) return { kind: 'application', id: s(a.id) };
  return null;
}
function gmailLink(box, thread, id){ return 'https://mail.google.com/mail/?authuser=' + encodeURIComponent(box) + '#all/' + encodeURIComponent(thread || id); }
function typeOfFile(f){
  const ext = low(s(f.name).split('.').pop()), t = low(f.type);
  const BY = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', rtf: 'application/rtf', txt: 'text/plain', odt: 'application/vnd.oasis.opendocument.text' };
  return t && t !== 'application/octet-stream' ? t : (BY[ext] || 'application/octet-stream');
}

/* ── 4. the notice: 🔔 For you in the CRM, to whoever 🔔 Who gets alerts names for hiring (default: Owner 2, the office while Owner 2 is not set) ── */
async function people(){
  let users = [], st = [];
  try { users = arr((await core().kvRead(['users'])).users); } catch (e) {}
  try { const r = await L().sb('gc_staff?select=email,name,role,active'); if (r && r.ok) st = arr(await r.json()); } catch (e) {}
  return { users, staff: st };
}
/* the people to name: the route's target, by role (never a name in the code) */
function whoFor(rt, pp){
  const users = arr(pp.users), st = arr(pp.staff), want = [];
  const add = e => { e = low(e); if (e && want.indexOf(e) < 0) want.push(e); };
  const office = () => {
    st.forEach(x => { if (x && x.active !== false && /office/i.test(s(x.role))) add(x.email); });
    users.forEach(u => { if (u && u.active !== false && /office/i.test(s(u.role)) && staff(u.email)) add(u.email); });
  };
  const via = s(rt && rt.via), OFF = 'office@grayco-cs.com';
  if (via === 'office' || via === 'crm' || !arr(rt && rt.to).length) office();
  else arr(rt.to).forEach(e => { if (low(e) === OFF) office(); else add(e); });
  if (!want.length) { try { require('./owners.js').emailsNow(users, st).forEach(e => { if (low(e) !== OFF) add(e); }); } catch (e) {} }
  return want.map(e => { const u = users.find(x => low(x && x.email) === e) || {}, x = st.find(y => low(y && y.email) === e) || {}; return { id: s(u.id), e, n: s(u.name) || s(x.name) || e.split('@')[0] }; });
}
function noticeText(app, ppl){
  const at = ppl.map(p => '@' + p.n).join(' ');
  if (app.status === 'maybe') return '📄 ' + at + ' — an e-mail may be a résumé (' + (app.source || 'E-mail') + '). Open Admin → Hiring → “Maybe résumés — review” and tap Add or Not a resume.';
  return '📄 ' + at + ' — a job application came in by e-mail (' + (app.source || 'E-mail') + (app.position ? ', ' + app.position : '') + '): ' + (app.name || 'name not found') + '. It goes on Admin → Hiring (stage Applied).';
}
async function notify(app, deps){
  deps = deps || {};
  let rt = null; try { rt = await (deps.route || (k => require('./route.js').routeNow(k, { office: ['office@grayco-cs.com'], noPrefs: true })))('hiring_resume'); } catch (e) { rt = { via: 'office', to: [] }; }
  const pp = deps.people ? await deps.people() : await people();
  const ppl = whoFor(rt, pp); if (!ppl.length) return false;
  const mid = 'M_RES_' + app.id;
  const msg = { id: mid, pid: 'office:hiring', authorId: 'resume-mail', authorName: 'Résumés from e-mail', text: noticeText(app, ppl), tags: ppl.map(p => p.id || p.e),
    mentions: ppl.map(p => ({ id: p.id, e: p.e, n: p.n })), notify: ppl.map(p => ({ id: p.id, e: p.e, n: p.n, why: 'mention' })), at: nowIso(), source: 'resume-mail' };
  const has = l => l.some(m => m && s(m.id) === mid);
  const C = deps.core || core();
  try { const w = await C.kvListUpdate('gc_job_messages', l => has(l) ? null : { list: l.concat([msg]), check: has }); return !!(w && w.ok); } catch (e) { return false; }
}

/* ── 5. the background half ── */
const POSITIONS_BASE = ['Project Manager', 'Superintendent', 'Estimator', 'Carpenter', 'Roofer', 'Laborer', 'Office / Admin'];   /* the website careers form's list */
async function drain(opts){
  opts = opts || {};
  const G = opts.gmail || require('./gmail.js');
  if (!G.configured()) return { ok: true, skipped: 'Gmail reading is not set up' };
  const C = opts.core || core();
  const MB = opts.moneyBox || require('./money-box.js');
  const storeFile = opts.storeFile || L().storeFile;
  const apps = opts.apps || APPS;
  const deadline = Date.now() + (opts.budgetMs || 600000);
  const cur = await C.kvListRead(QKEY);
  const todo = (cur ? cur.list : []).filter(x => x && !x.done).slice(0, opts.max || 40);
  const out = { ok: true, read: 0, sure: 0, maybe: 0, duplicate: 0, no: 0, notified: 0 };
  if (!todo.length) return out;
  let candidates = []; try { candidates = arr(opts.candidates ? await opts.candidates() : (await C.kvRead(['candidates'])).candidates); } catch (e) {}
  const positions = POSITIONS_BASE.concat(candidates.map(c => s(c && c.position)).filter(Boolean));
  for (const q of todo) {
    if (Date.now() > deadline) break;
    let res = {}, fail = false;
    try {
      const mail = await MB.mailOf(G, q.box, q.id);
      out.read++;
      const j = judge(mail, { positions });
      res = { verdict: j.verdict, why: j.why };
      if (j.verdict === 'no') out.no++;
      else {
        const mid = s(mail.messageId) || q.mid, id = appIdOf(q.box, q, mid);
        let resume = null;
        if (j.file) {
          const type = typeOfFile(j.file), name = s(j.file.name).slice(0, 120) || 'resume';
          if (j.file.buf.length > MAX_FILE) resume = { name, why: 'larger than 4 MB — open the e-mail' };
          else { const st = await storeFile(j.file.buf, type, name); resume = st && st.stored && st.ref ? { ref: st.ref, hash: st.hash, name, type, size: j.file.buf.length } : { name, why: (st && st.why) || 'not stored' }; if (!(st && st.stored)) fail = true; }
        }
        const at = s(mail.date) ? new Date(mail.date).toISOString() : (q.at || nowIso());
        const app = { id, at, status: j.verdict === 'sure' ? 'new' : 'maybe', via: 'email', source: j.source, name: j.name, email: low(j.email), phone: j.phone, position: j.position,
          experience: '', availability: '', address: '', message: '', resume, mailbox: q.box, mid: mid.slice(0, 300), thread: q.thread, gmail: gmailLink(q.box, q.thread, q.id),
          subject: s(mail.subject).slice(0, 200), why: j.why, createdAt: nowIso() };
        let added = null;
        if (!fail) {
          await apps.cas(list => {
            added = null;
            if (list.some(x => x && (x.id === id || (mid && low(x.mid) === low(mid))))) { return undefined; }   /* this e-mail already (another mailbox) */
            const dup = sameAs(app, candidates, list);
            const a = dup ? Object.assign({}, app, { status: 'duplicate', dupOf: dup, archivedAt: nowIso() }) : app;
            added = a; list.push(a); return list.slice(-APPS_KEEP);
          });
        }
        if (added) {
          res.app = added.id; res.status = added.status;
          if (added.status === 'duplicate') out.duplicate++; else { out[added.status === 'new' ? 'sure' : 'maybe']++; if (await notify(added, opts.notifyDeps || {})) out.notified++; }
        }
      }
    } catch (e) { res.error = s(e && e.message).slice(0, 160); fail = !/404|not found/i.test(res.error); }
    await C.kvListUpdate(QKEY, l => {
      const x = l.find(y => y && y.key === q.key); if (!x) return null;
      x.tries = (x.tries || 0) + 1;
      if (!fail || x.tries >= 3) { x.done = true; x.result = res; x.doneAt = nowIso(); }
      return { list: l, check: l2 => { const z = l2.find(y => y && y.key === q.key); return !!z && (z.tries || 0) >= x.tries; } };
    });
  }
  return out;
}

/* ── patch CRMINBOX: a résumé the office filed from 📥 Sent to CRM (crm@) → the SAME applications list as a sure e-mailed one (status
   'new': an admin's CRM puts it on Admin → Hiring at Applied; the same person already there → 'duplicate', archived, never twice).
   mail = the e-mail as read (files with buf); o = { box, storeFile, apps?, candidates?, by }. Nothing is sent to the applicant. */
async function fromMail(mail, o){
  o = o || {};
  const apps = o.apps || APPS, storeFile = o.storeFile || L().storeFile;
  let candidates = []; try { candidates = arr(o.candidates ? await o.candidates() : (await core().kvRead(['candidates'])).candidates); } catch (e) {}
  const j = judge(mail, { positions: POSITIONS_BASE.concat(candidates.map(c => s(c && c.position)).filter(Boolean)) });
  const box = s(o.box) || 'crm@grayco-cs.com', mid = s(mail.messageId), id = appIdOf(box, { id: s(mail.id) }, mid);
  let file = j.file;
  if (!file) file = arr(mail.files).find(f => f && f.buf && DOC_EXT.test(s(f.name))) || null;   /* the office said it is a résumé: its document */
  let resume = null;
  if (file) {
    const type = typeOfFile(file), name = s(file.name).slice(0, 120) || 'resume';
    if (file.buf.length > MAX_FILE) resume = { name, why: 'larger than 4 MB — open the e-mail' };
    else { const st = await storeFile(file.buf, type, name); if (!(st && st.stored && st.ref)) throw new Error('could not keep the résumé file'); resume = { ref: st.ref, hash: st.hash, name, type, size: file.buf.length }; }
  }
  const at = s(mail.date) && !isNaN(Date.parse(mail.date)) ? new Date(mail.date).toISOString() : nowIso();
  const app = { id, at, status: 'new', via: 'email', source: j.source || 'E-mail', name: j.name || s(mail.from && mail.from.name), email: low(j.email || (mail.from && !staff(mail.from.email) ? mail.from.email : '')),
    phone: j.phone, position: j.position, experience: '', availability: '', address: '', message: s(mail.text).slice(0, 1500), resume, mailbox: box, mid: mid.slice(0, 300),
    subject: s(mail.subject).slice(0, 200), why: 'filed from crm@ by ' + (s(o.by) || 'the office'), reviewedBy: low(o.by), reviewedAt: nowIso(), createdAt: nowIso() };
  let added = null, already = null;
  await apps.cas(list => {
    added = null; already = null;
    const ex = list.find(x => x && (x.id === id || (mid && low(x.mid) === low(mid)))); if (ex) { already = ex; return undefined; }
    const dup = sameAs(app, candidates, list);
    const a = dup ? Object.assign({}, app, { status: 'duplicate', dupOf: dup, archivedAt: nowIso() }) : app;
    added = a; list.push(a); return list.slice(-APPS_KEEP);
  });
  if (already) return { ok: true, already: true, id: s(already.id), status: s(already.status) };
  return { ok: true, id: added.id, status: added.status, name: added.name, position: added.position, dupOf: added.dupOf || null };
}

/* ── 6. the Hiring board's "Maybe résumés — review" (website-intake ?resumes=maybe, POST ?act=resume) ── */
function maybeRow(a){
  return { id: a.id, at: a.at, name: a.name || '', email: a.email || '', phone: a.phone || '', position: a.position || '', source: a.source || '', subject: a.subject || '', why: a.why || '',
    mailbox: a.mailbox || '', gmail: a.gmail || '', resume: a.resume ? { name: a.resume.name, stored: !!a.resume.ref, ref: a.resume.ref || '', why: a.resume.why || '' } : null };
}
async function maybeList(store){ return arr(await (store || APPS).get()).filter(a => a && a.via === 'email' && a.status === 'maybe').map(maybeRow).sort((x, y) => s(y.at).localeCompare(s(x.at))); }
/* do: 'add' → status 'new' (the admin's CRM files it on the Hiring board, same e-mail / phone check) · 'no' → archived (kept, never deleted) */
async function decide(id, act, who, store){
  id = s(id); if (!id || (act !== 'add' && act !== 'no')) return { ok: false, error: 'Which résumé, and Add or Not a resume?' };
  let r = { ok: false, error: 'Not found — it may have been handled already.' };
  await (store || APPS).cas(list => {
    const a = list.find(x => x && x.id === id && x.via === 'email'); if (!a) return undefined;
    if (a.status !== 'maybe') { r = { ok: true, already: a.status }; return undefined; }
    if (act === 'add') { a.status = 'new'; a.reviewedBy = low(who); a.reviewedAt = nowIso(); }
    else { a.status = 'notresume'; a.archivedAt = nowIso(); a.archivedBy = low(who); }
    r = { ok: true, status: a.status }; return list;
  });
  return r;
}

module.exports = { fromMail, QKEY, BOARDS, POSITIONS_BASE, rowLooks, queue, judge, drain, notify, whoFor, noticeText, sameAs, appIdOf, maybeList, decide, maybeRow, boardOf, fromBoardSubject, isPersonName, resumeScore, matchPosition, gmailLink, APPS };
