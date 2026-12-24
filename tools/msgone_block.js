/* __GC_PATCH_MSGONE__ — 💬 Messages: ONE box to text, use the portal, e-mail and write the team (owner 12/23: "One should be able to text
   from GrayCo, use portal messages and email all from CRM directly in messages"). tools/patch_MSGONE.py puts this file in index.html word for word.
     • One row of four same-size choices over the box: 👥 Team · 📱 Text · 🌐 Portal · ✉️ E-mail. It starts on the way the person last wrote to us.
     • The thread has the texts, portal messages, e-mails and team notes in one time order.
     • ＋ New message: one job, customer, lead, sub or employee at a time. There is no list of people and no "send to all" here.
     • Nothing new sends anything: a text goes through _gcTexts.send (texts.js), a portal message through portal-access.js s-send, an e-mail through
       send-email.js (personal), a team note through _gcJobMsgAdd. The rules those have today stay (data-entry mode, STOP, consent, quiet hours).
     • One tap = one message: each has its own id (cid) and waits on this device until the server has it; the server sends one id once.
     • By role: a PM only on his own jobs / leads; an APM and a super never see money; crew write the team and text, as before.
   No timer of its own calls the cloud: it goes with the messages' own check (45 s), a new signal, or a tap.
     • patch CLAIMMSGS (owner 12/24): an insurance job's box has everybody: the adjuster, the program (TPA), the customer, our team. Newest first, four
       filters, how many wait for an answer. The server puts the list together and decides who gets it (_lib/claimmsgs.js). An e-mail to the adjuster or
       the program goes the claim's own way: a note to the carrier, the same approval, from claims@ (_gcClaims ext.enqueue). Nothing new sends.
   API: window._gcMsgOne = { on, render(ov, pid), open(ctx), pick(), tick(), queue(), saved() } · off: localStorage gc_msgone_off = '1' */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_MSGONE__) return; W.__GC_PATCH_MSGONE__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function d10(v){ var d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function tidy(v){ var d = d10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function warn(e){ try { console.warn('[GC MSGONE]', e && e.message || e); } catch (x) {} }
function off(){ try { return localStorage.getItem('gc_msgone_off') === '1'; } catch (e) { return false; } }
function crm(){ return W._crm || {}; }
function list(k){ try { return arr(crm()[k]); } catch (e) { return []; } }
function byId(k, id){ var l = list(k); for (var i = 0; i < l.length; i++) if (l[i] && s(l[i].id) === s(id)) return l[i]; return null; }
function leads(){ var L = []; try { if (typeof W._gcLaLeads === 'function') L = arr(W._gcLaLeads()); } catch (e) {} if (!L.length) L = list('leads'); return L.filter(function(l){ return l && l.id && !l.deleted && !l.archived && !l.mergedInto; }); }
function leadById(id){ return leads().filter(function(l){ return s(l.id) === s(id); })[0] || null; }
var MC = { r: null, l: [] };
function msgs(){ try { var r = localStorage.getItem('gc_job_messages') || '[]'; if (r !== MC.r) MC = { r: r, l: arr(JSON.parse(r)) }; return MC.l; } catch (e) { return []; } }
function me(){ var u = {}; try { u = (typeof W._gcMeUser === 'function' && W._gcMeUser()) || {}; } catch (e) {} return u; }
function myEmail(){ var e = ''; try { e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (x) {} return e || low(me().email); }
function role(){ var r = ''; try { if (W._gcRP && W._gcRP.role) r = s(W._gcRP.role()); } catch (e) {} return r || s(me().role); }
function seesAll(){ try { if (typeof W._gcProjSeesAll === 'function') return !!W._gcProjSeesAll(); } catch (e) {} return /admin|owner|office/i.test(role()); }
function noMoney(){ try { return !!(W._gcNoCustMoney && W._gcNoCustMoney()); } catch (e) { return false; } }
function noDollars(t){ return noMoney() ? s(t).replace(/-?\$\s?-?[\d,]+(?:\.\d+)?[kKmM]?/g, '—') : s(t); }
var PRICED = /estimate|proposal|invoice|contract|change order|receipt|payment|pay app|draw request|profit|pric(e|ing)|statement|deposit/i, SUBOK = /\bsub\b|subcontract|lien waiver/i;
/* the portal and the e-mails are for the people who run the job; crew write the team and text as before */
function runsJobs(){ var r = role(); return seesAll() || !r || !/crew|labor|technician|\btech\b|helper|carpenter|foreman|driver|hourly|marketing|account|book/i.test(r); }
function scopeJobs(l){ if (seesAll()) return l; try { if (typeof W._gcProjScope === 'function') return arr(W._gcProjScope(l)); } catch (e) {} return l; }
function mine(p){ if (!p) return false; if (scopeJobs([p]).length) return true; if (pmOnly()) return false; try { return typeof W._gcFPJobs === 'function' && arr(W._gcFPJobs()).some(function(z){ return z && z.id === p.id; }); } catch (e) { return false; } }   /* a field person: the jobs on their own list */
function pmOnly(){ return /project\s*manager/i.test(role()) && !/assistant|apm/i.test(role()) && !seesAll(); }
function myLead(l){ if (!l) return false; if (seesAll()) return true; try { if (W._gcMsgOwn && W._gcMsgOwn.leadKeep) return !!W._gcMsgOwn.leadKeep(l, leadMsgs(l)); } catch (e) {} return false; }
function jobTag(p){ try { if (W._gcJobTag) return s(W._gcJobTag(p)); } catch (e) {} return s(p && (p.name || p.address)) || 'Job'; }
function when(v){ var d = new Date(v); if (isNaN(d)) return ''; try { return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }
function first(n){ return s(n).split(/\s+/)[0]; }
var T0 = new Date().toISOString();
var ICON = { team: '👥', text: '📱', portal: '🌐', email: '✉️' }, NAME = { team: 'Team', text: 'Text', portal: 'Portal', email: 'E-mail' };
var GO = { team: 'Send to the team', text: 'Send text', portal: 'Send in portal', email: 'Send e\u2011mail' };
var MAILOK = /^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/i;

/* ── who the thread is with ── */
function custOf(p){
  var c = null, id = s(p && (p.customerId || p.custId || p.clientId)), n = low(p && (p.client || p.clientName || p.customer));
  if (id) c = byId('customers', id);
  if (!c && n) { var h = list('customers').filter(function(x){ return x && (low(x.name) === n || low(x.company) === n); }); if (h.length === 1) c = h[0]; }
  return c;
}
/* patch CLAIMMSGS: the claim of a job, for the people who work on claims. The server has the last word (load) */
function claimOk(c){ return !!c && !!c.id && !c.auto && c.deleted !== true && runsJobs() && !noMoney(); }
function claimOn(pid){ if (off() || noMoney() || !runsJobs() || !W._gcClaims || !W._gcClaims.list) return null; try { return arr(W._gcClaims.list()).filter(function(c){ return claimOk(c) && s(c.projectId) === s(pid); }).sort(function(a, b){ return s(a.createdAt) < s(b.createdAt) ? 1 : -1; })[0] || null; } catch (e) { return null; } }
function withClaim(x, c){ if (x && c) { x.claim = c; x.own = x.mine; x.mine = true; } return x; }
function claimWhere(x){ return x.claim ? x.claim.id : ''; }
function ctxOf(kind, id){
  var r, c;
  if (kind === 'claim') { try { c = W._gcClaims.get(id); } catch (e) {} if (!c) return null;
    if (s(c.projectId) && byId('projects', c.projectId)) return ctxOf('job', c.projectId);
    if (s(c.leadId) && leadById(c.leadId)) { r = ctxOf('lead', c.leadId); return claimOk(c) ? withClaim(r, c) : r; }
    return withClaim({ kind: 'claim', id: s(id), pid: '', key: 'claim:' + id, rec: c, name: s(c.insured) || 'Customer', title: (s(c.insured) || 'Claim') + (s(c.claimNumber) ? ' · Claim #' + s(c.claimNumber) : ''), mail: s(c.insuredEmail), phone: d10(c.insuredPhone), mine: true }, claimOk(c) ? c : null); }
  if (kind === 'job') { r = byId('projects', id); if (r) { c = custOf(r); return withClaim({ kind: 'job', id: s(id), pid: s(id), key: s(id), rec: r, name: s(r.client || r.clientName) || s(c && c.name) || 'Customer', title: jobTag(r), mail: s(r.clientEmail || r.customerEmail || r.email) || s(c && c.email), mine: mine(r) }, claimOn(id)); }
    r = leadById(id); if (r) return ctxOf('lead', id);
    return { kind: 'job', id: s(id), pid: s(id), key: s(id), rec: { id: id }, name: 'Customer', title: s(id), mail: '', mine: false, gone: true }; }
  if (kind === 'lead') { r = leadById(id); if (!r) return null; c = r.contact && typeof r.contact === 'object' ? r.contact : {}; return { kind: 'lead', id: s(id), pid: s(id), key: s(id), rec: r, name: s(r.contactName || c.name || r.client || r.name) || 'Lead', title: s(r.name || r.contactName) || 'Lead', mail: s(r.email || c.email), phone: d10(r.phone || c.phone || r.smsFrom), mine: myLead(r) }; }
  if (kind === 'cust') { r = byId('customers', id); return r && { kind: 'cust', id: s(id), pid: '', key: 'cust:' + id, rec: r, name: s(r.name || r.company) || 'Customer', title: s(r.name || r.company), mail: s(r.email), phone: d10(r.phone || r.mobile || r.cell), mine: true }; }
  if (kind === 'sub') { r = byId('subs', id); return r && { kind: 'sub', id: s(id), pid: '', key: 'sub:' + id, rec: r, name: s(r.company || r.name) || 'Sub', title: s(r.company || r.name), mail: s(r.email), phone: d10(r.phone || r.cell || r.mobile), mine: true, jobs: scopeJobs(list('projects')).filter(function(p){ return p && !p.deleted && arr(p.subs).some(function(x){ var f = null; try { f = W._gcSubHub && W._gcSubHub.subFor ? W._gcSubHub.subFor(x) : null; } catch (e) {} return x && (s((f && f.id) || x.subId || x.id) === s(id) || x === id); }); }) }; }
  if (kind === 'user') { r = byId('users', id); return r && { kind: 'user', id: s(id), pid: '', key: 'user:' + id, rec: r, name: s(r.name || r.email), title: s(r.name || r.email), mail: s(r.email), phone: d10(r.cell || r.phone || r.mobile), mine: true }; }
  return null;
}
function phonesOf(x){ var l = []; if (x.kind === 'job') { try { l = W._gcJobPhones ? arr(W._gcJobPhones(x.pid)) : []; } catch (e) {} } else if (x.phone && x.phone.length === 10) l = [{ d: x.phone, label: x.name }]; return l; }

/* ── this device's list of messages on their way (kept through a reload) ── */
var QK = 'gc_msgone_q', Q = null;
function q(){ if (!Q) { try { Q = arr(JSON.parse(localStorage.getItem(QK) || '[]')); } catch (e) { Q = []; } Q.forEach(function(i){ if (i.st === 'sending') i.st = 'wait'; }); } return Q; }
/* another tab of this browser works on the same list: take what is new there; "sent" and "taken away" win. A new e-mail another tab may still undo waits. */
function mix(raw){ var o = {}; try { arr(JSON.parse(raw || '[]')).forEach(function(i){ o[i.cid] = i; }); } catch (e) { return; } Q.forEach(function(i){ var z = o[i.cid]; if (z && (z.st === 'ok' || z.st === 'gone') && i.st !== z.st) { i.st = z.st; i.held = z.held; } delete o[i.cid]; }); Object.keys(o).forEach(function(k){ Q.push(o[k]); }); }
function qSave(){
  var cut = Date.now() - 2 * 864e5; q(); try { mix(localStorage.getItem(QK)); } catch (e) {} Q = Q.filter(function(i){ return (i.st !== 'ok' && i.st !== 'gone') || Date.parse(i.at) > cut; });
  try { localStorage.setItem(QK, JSON.stringify(Q)); return true; } catch (e) { warn(e); return false; }
}
W.addEventListener('storage', function(e){ if (e.key !== QK || !Q) return; mix(e.newValue); repaint(); });
function newCid(){ var a = '', b = 'abcdefghijklmnopqrstuvwxyz0123456789'; try { var r = new Uint8Array(12); W.crypto.getRandomValues(r); for (var i = 0; i < 12; i++) a += b[r[i] % 36]; } catch (e) { a = Math.random().toString(36).slice(2, 14); } return Date.now().toString(36) + a; }
function online(){ return W.navigator.onLine !== false; }
function set(i, o){ Object.keys(o).forEach(function(k){ i[k] = o[k]; }); qSave(); repaint(); }
function filesUp(i){ return arr(i.files).length && typeof W._gcFilesUploadNow === 'function' ? Promise.resolve(W._gcFilesUploadNow()).catch(function(){}) : Promise.resolve(); }
function b64(blob){ return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(String(r.result).replace(/^data:[^,]*,/, '')); }; r.onerror = rej; r.readAsDataURL(blob); }); }
var BUSY = {};
function go(i, how){
  if (BUSY[i.cid]) return Promise.resolve();
  if (!online()) { set(i, { st: 'wait' }); return Promise.resolve(); }
  BUSY[i.cid] = 1; how = how || {}; set(i, { st: 'sending', err: '' });
  /* no answer from our own server (no signal, or the page's own empty 503 for it): it waits and is asked again with the same id */
  var lost = function(st, er){ return !st || (st >= 500 && (!s(er) || /^\s*</.test(s(er)))); };
  var p;
  if (i.way === 'text') p = filesUp(i).then(function(){ var x = { cid: i.cid }; if (arr(i.files).length) x.files = i.files; if (i.rec) { x.manual = true; x.rec = i.rec.kind ? i.rec : null; x.purpose = i.rec.kind === 'sub' ? 'subs' : ''; } if (how.schedule) x.schedule = how.schedule; return W._gcTexts.send(i.to, i.text, i.pid, !!how.anyway, x); })
    .then(function(o){ o = o || {};
      if (o.ok) return { st: 'ok', held: o.held ? s(o.say) || 'Goes out at 8 AM' : '' };
      if (o.late) return { st: 'late', err: 'It is ' + s(o.theirTime) + ' for them.' };
      if (o.busy || (typeof o.__status === 'number' && lost(o.__status, o.error))) return { st: 'wait', busy: !!o.busy }; return { st: 'fail', err: s(o.error) || 'Not sent.', unsure: !!o.unsure }; });
  else if (i.way === 'portal') p = filesUp(i).then(function(){ return W._gcSubHub.api({ action: 's-send', projectId: i.pid, party: i.party, text: i.text, files: arr(i.files), cid: i.cid }); })
    .then(function(r){ return r.ok ? { st: 'ok' } : lost(r.status, r.data && r.data.error) ? { st: 'wait' } : { st: 'fail', err: s(r.data && r.data.error) || 'Not sent.' }; });
  else p = Promise.all(arr(i.files).map(function(f){ return Promise.resolve(W._gcFileBlob(f.ref)).then(b64).then(function(c){ return { filename: f.name, content: c }; }); }))
    .then(function(a){ return W._gcMailSend({ to: i.to, subject: i.subject, body: i.text, attachments: a, pid: i.pid, customer: i.name, about: 'message', cid: i.cid, keep: how.keep }); })
    .then(function(j){ if (j && j.ok && j.paused) return { st: 'fail', err: 'Not sent: data-entry mode is on, so no e-mail goes out to customers.', cid2: 1 }; if (j && j.ok) return { st: 'ok' }; if (j && (j.busy || (typeof j.__s === 'number' && lost(j.__s, j.error)))) return { st: 'wait', busy: !!(j && j.busy) }; return { st: 'fail', err: s(j && j.error) || 'Not sent.' }; });
  return p.then(function(o){ delete BUSY[i.cid]; set(i, o); if (o.st === 'ok') after(i); if (o.busy) later(function(){ if (i.st === 'wait') go(i); }, 5000); },
    function(e){ delete BUSY[i.cid]; warn(e); set(i, { st: 'fail', err: 'Not sent. ' + (s(e && e.message) || 'Try again.') }); });
}
function after(i){
  if (W._gcClaimFacts) try { W._gcClaimFacts.sent(i); } catch (e) { warn(e); }   /* patch CLAIMSWITCH: a message to the customer is the first contact */
  if (i.way === 'text' && i.rec && i.rec.kind) { try { W.dispatchEvent(new CustomEvent('gc-phonetext-sent', { detail: { id: 'SMSO_' + i.cid, pid: i.pid, rec: i.rec, held: !!i.held, text: i.text } })); } catch (e) {} }
  if (OV && OV.isConnected && OV.__mo && OV.__mo.x.key === i.key && i.way === 'portal') loadPortal(OV.__mo);
}
/* what waits goes when the signal is back; words older than 12 hours wait for a tap */
function flush(){
  if (!online() || off() || !myEmail()) return;
  q().forEach(function(i){ if (i.by !== myEmail()) return; if (i.st === 'undo' && Date.now() - Date.parse(i.at) > 60000) i.st = 'wait'; if (i.st !== 'wait') return; if (Date.now() - Date.parse(i.at) > 12 * 36e5) { set(i, { st: 'fail', err: 'Not sent: it waited for a signal more than 12 hours.' }); return; } go(i); });
}
function mailWait(i){   /* ✉️ 10 seconds to undo, as ✉️ New e-mail does; leaving the page sends it */
  var left = false, fire = function(keep){ if (left || i.st !== 'undo') return; left = true; D.removeEventListener('visibilitychange', hid); W.removeEventListener('pagehide', bye); go(i, { keep: keep }); };
  var hid = function(){ if (D.visibilityState === 'hidden') fire(true); }, bye = function(){ fire(true); };
  D.addEventListener('visibilitychange', hid); W.addEventListener('pagehide', bye);
  set(i, { st: 'undo' }); later(function(){ fire(false); }, +W.__GC_MAIL_UNDO_MS__ || 10000);
}
W.addEventListener('online', function(){ later(flush, 300); }); W.addEventListener('offline', function(){ repaint(); });
W.addEventListener('pageshow', function(){ later(flush, 1500); }); D.addEventListener('visibilitychange', function(){ if (!D.hidden) later(flush, 300); });
later(function(){ if (q().length) flush(); }, 8000);

/* ── the thread: one time order ── */
var EXT = {};   /* what the server said for a job: { portal: [], comms: [], at } */
function ext(k){ return EXT[k] || (EXT[k] = { portal: null, comms: null, at: 0, cat: 0 }); }
function leadMsgs(l){ var id = s(l.id), ph = d10(l.phone || (l.contact || {}).phone || l.smsFrom); return msgs().filter(function(m){ if (!m || !m.id || m.deleted) return false; try { if (W._gcMsgLeadOf && s(W._gcMsgLeadOf(m)) === id) return true; } catch (e) {} return s(m.pid) === id || (s(m.recKind) === 'lead' && s(m.recId) === id) || (!s(m.pid) && ph.length === 10 && (d10(m.smsFrom) === ph || d10(m.smsTo) === ph)); }); }
function localMsgs(x){
  if (x.kind === 'job') return msgs().filter(function(m){ return m && m.pid === x.pid && !m.deleted; });
  if (x.kind === 'lead') return leadMsgs(x.rec);
  var ph = x.phone && x.phone.length === 10 ? x.phone : '-';
  return msgs().filter(function(m){ return m && m.id && !m.deleted && ((x.kind === 'sub' && s(m.subId) === x.id) || (s(m.recId) === x.id && s(m.recKind) === (x.kind === 'cust' ? 'customer' : x.kind)) || d10(m.smsFrom) === ph || d10(m.smsTo) === ph) && (!s(m.pid) || mine(byId('projects', m.pid))); });
}
function isText(m){ return !!(m.smsFrom || m.smsTo || m.channel === 'sms' || m.source === 'sms'); }
function mineMsg(m){ var u = me(), a = low(m.authorId); return !!a && (a === low(u.id) || a === low(u.email) || a === myEmail()); }
function clean(n){ return s(n).replace(/\s*📱\s*\(text to.*$/, '').replace(/\s*📱\s*$/, ''); }
/* patch CLAIMMSGS: the sides of a claim */
var SIDE = { adj: 'Adjuster', tpa: 'TPA', cust: 'Customer', team: 'Our team', sub: 'Sub', other: 'Other' };
function key1(id){ return s(id).replace(/^sms_/i, ''); }
function carriers(x){   /* who an e-mail from claims@ can go to: only addresses that are on the claim */
  var c = x.claim || {}, a = c.adjuster || {}, k = c.deskAdjuster || {}, l = c.links || {}, L = [], add = function(p, n, e, w){ s(e).split(/[,;\s]+/).forEach(function(m){ if (MAILOK.test(m) && !L.some(function(z){ return low(z.mail) === low(m); })) L.push({ p: p, name: s(n) || w, mail: m, what: w }); }); };
  add('adj', a.name, a.email, 'Adjuster'); add('adj', k.name, k.email, 'Desk adjuster'); add('tpa', s(c.program), (l.email || {}).to, 'TPA'); add('tpa', s(c.program), (l.dash || {}).email, 'TPA'); return L;
}
function outNow(x){ var h = {}; try { arr(W._gcClaims.outbox()).forEach(function(b){ if (b && s(b.claimId) === claimWhere(x) && s(b.program) === 'email') h['OB-' + s(b.id)] = b; }); } catch (e) {} return h; }
var OBST = { approval: 'approval', sent: 'sent', failed: 'failed', 'needs-access': 'failed', denied: 'gone', off: 'gone' };
function claimItems(o, have){
  var x = o.x, E = ext(x.key), OB = outNow(x), L = [];
  arr(E.list).forEach(function(c){ var id = s(c.id), b = OB[id]; if (!id || have[id]) return; have[id] = 1; have[key1(id)] = 1; delete OB[id]; var st = b && c.st !== 'sent' && c.st !== 'held' ? OBST[s(b.status)] || 'sending' : c.st; if (st === 'gone') return;
    L.push({ id: id, at: s(c.at), way: s(c.way), dir: s(c.dir), p: s(c.p), ps: arr(c.ps), who: s(c.who), to: arr(c.to), subj: s(c.subject), text: s(c.text), files: arr(c.files), cst: st, err: s(b && b.lastError) || s(c.err), label: s(c.label), ask: c.ask, maybe: arr(c.maybe), others: c.others === true, shared: c.shared, notSent: c.held === true && c.way === 'email', held: c.held === true && c.way === 'text' ? 'Goes out in the morning' : '', done: c.done, c1: true }); });
  Object.keys(OB).forEach(function(id){ var b = OB[id], n, m = low(b.to), st = OBST[s(b.status)] || 'sending', c = x.claim || {}; if (s(b.kind) !== 'note' || st === 'gone' || have[id] || (st === 'sent' && E.list && E.lat > (Date.parse(b.sentAt) || 0))) return; have[id] = 1; n = arr(c.notes).filter(function(z){ return z && z.id === b.refId; })[0]; var w = carriers(x).filter(function(z){ return low(z.mail) === m; })[0];
    L.push({ id: id, at: s(b.createdAt), way: 'email', dir: 'out', p: w ? w.p : 'adj', ps: [w ? w.p : 'adj'], who: s(b.by), to: m ? [m] : [], subj: '', text: s(n && n.text) || s(b.text), files: [], cst: st, err: s(b.lastError), c1: true }); });
  return L;
}
function sideOfText(x, m){ var c = x.claim || {}, ph = d10(s(m.dir) === 'out' ? m.smsTo : m.smsFrom), l = [d10((c.adjuster || {}).phone), d10((c.deskAdjuster || {}).phone)]; return s(m.purpose) === 'subs' || s(m.subId) ? 'sub' : ph.length === 10 && l.indexOf(ph) >= 0 ? 'adj' : 'cust'; }
function items(o){
  var x = o.x, E = ext(x.key), L = [], have = {};
  if (x.claim) L = claimItems(o, have);
  localMsgs(x).forEach(function(m){
    if (x.claim && (have[s(m.id)] || have[key1(m.id)])) return;
    have[key1(m.id)] = 1;
    var t = isText(m), sub = !t && s(m.channel) === 'subportal', out = t ? s(m.dir) === 'out' : sub ? s(m.dir) === 'out' : mineMsg(m); have[s(m.id)] = 1;
    L.push({ p: sub ? 'sub' : t ? (x.claim ? sideOfText(x, m) : 'cust') : 'team', id: s(m.id), at: s(m.at), way: t ? 'text' : sub ? 'portal' : 'team', dir: out ? 'out' : 'in', who: t && out ? clean(m.authorName) : !t && mineMsg(m) ? 'You' : clean(W._gcMsgWho ? W._gcMsgWho(m) : s(m.authorName) || 'Message'), text: t ? noDollars(m.text) : s(m.text), files: arr(m.files), held: s(m.heldUntil) && Date.parse(m.heldUntil) > Date.now() ? 'Goes out ' + when(m.heldUntil) : '', m: m });
  });
  if (x.mine && runsJobs()) {
    arr(E.portal).forEach(function(m){ have[s(m.id)] = 1; L.push({ p: 'cust', id: s(m.id), at: s(m.at), way: 'portal', dir: m.mine ? 'out' : 'in', who: s(m.by) || (m.mine ? 'GrayCo' : x.name), text: noDollars(m.text), files: arr(m.files).filter(function(f){ return !noMoney() || !PRICED.test(s(f.name)) || SUBOK.test(s(f.name)); }), read: m.mine ? !!m.read : null }); });
    if (!x.claim) arr(E.comms).forEach(function(c){ var id = s(c.id), k = s(c.kind); if (have[key1(id)] || (k === 'portal' && have[id])) return; have[id] = 1;
      L.push({ id: id, at: s(c.at), way: k === 'text' ? 'text' : k === 'portal' ? 'portal' : 'email', dir: s(c.dir) === 'in' ? 'in' : 'out', who: s(c.from && (c.from.name || c.from.email)) || s(c.fromName) || (s(c.dir) === 'in' ? x.name : 'GrayCo'), subj: noDollars(c.subject), text: noDollars(c.text), files: arr(c.files).filter(function(f){ return !noMoney() || !PRICED.test(s(f && f.name)) || SUBOK.test(s(f && f.name)); }), notSent: c.held === true }); });
  }
  q().forEach(function(i){ if (i.key !== x.key || i.st === 'gone' || i.by !== myEmail()) return; if (have['SMSO_' + i.cid] || have['Mc' + i.cid] || have['SPM_Mc' + i.cid] || have['log_em_' + i.cid]) return;
    L.push({ p: i.way === 'team' ? 'team' : x.kind === 'sub' ? 'sub' : 'cust', id: i.cid, at: i.at, way: i.way, dir: 'out', who: 'You', subj: i.subject, text: i.text, files: arr(i.files), q: i, held: i.held }); });
  L = L.filter(function(i){ return i.at || i.text; }).sort(function(a, b){ return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
  return x.claim && o.flt ? L.filter(function(i){ return i.p === o.flt || arr(i.ps).indexOf(o.flt) >= 0; }) : L;
}
function status(i){
  if (i.cst) return { approval: '⏳ Waits for an OK in Approvals', sending: 'Sending…', sent: '✓ Sent', held: '⏰ Goes out in the morning or after an OK', failed: '<b class="mo-bad">⚠ Not sent yet.</b> ' + esc(i.err || 'It is tried again.') }[i.cst] || '';
  if (i.q) { var k = i.q, b = function(a, t){ return ' <button type="button" class="mo-lk" data-mo="' + a + '" data-cid="' + esc(k.cid) + '">' + t + '</button>'; };
    if (k.st === 'ok') return i.held ? '⏰ ' + esc(i.held) : '✓ Sent';
    if (k.st === 'undo') return 'Sending in a few seconds' + b('undo', 'Undo');
    if (k.st === 'sending') return 'Sending…';
    if (k.st === 'wait') return online() ? '⏳ Sending…' : '⏳ Waiting for signal. It sends by itself.';
    if (k.st === 'late') return '🌙 Not sent yet. ' + esc(k.err) + b('anyway', 'Send now') + b('at8', 'Send at 8 AM') + b('drop', 'Cancel');
    return '<b class="mo-bad">⚠ Not sent.</b> ' + esc(s(k.err).replace(/^Not sent[.:]?\s*/i, '')) + b('again', 'Try again') + b('drop', 'Remove'); }
  if (i.notSent) return '<b class="mo-bad">⚠ Not sent.</b> Data-entry mode was on.';
  if (i.held) return '⏰ ' + esc(i.held);
  if (i.dir !== 'out') return '';
  if (i.way === 'portal' && i.read !== null && i.read !== undefined) return i.read ? '✓✓ Read' : '✓ Sent';
  if (i.way === 'team' && i.c1) return '';   /* a note on the claim: it went to nobody */
  if (i.way === 'team') return (W.__gcJmFailAt || !online()) && i.at > (s(W.__gcJmOkAt) || T0) ? '⏳ Waiting for signal. It sends by itself.' : '✓ Sent';
  return '✓ Sent';
}
function fileHtml(f, n){ if (f.ref && (/\.(mp3|m4a|wav)$/i.test(s(f.name)) || /^audio\//.test(s(f.type)))) return '<button type="button" class="mo-file" data-mo="play" data-ref="' + esc(f.ref) + '">▶ ' + esc(s(f.name).replace(/\.\w+$/, '') || 'Play') + '</button>'; var im = /\.(jpe?g|png|gif|webp|heic)$/i.test(s(f.name)) || /^image\//.test(s(f.type)); if (f.ref || f.url) return '<button type="button" class="mo-file" data-mo="file" data-ref="' + esc(f.ref) + '" data-url="' + esc(f.url) + '" data-name="' + esc(f.name) + '">' + (im ? '🖼 ' : '📎 ') + esc(f.name || 'File') + '</button>'; return '<span class="mo-file">📎 ' + esc(f.name) + '</span>'; }
var CUT = 600;
/* patch CLAIMMSGS: "Which claim is this?" for a person */
function askHtml(i, x){
  if (i.shared) return '<div class="mo-which">This number is on ' + esc(i.shared) + ' open claims. The text has no claim number.</div>'; if (!i.ask || !i.maybe.length) return ''; if (i.maybe.length < 2 && !i.others) return '';
  return '<div class="mo-which"><b>Which claim is this?</b><div class="mo-r"><select data-mo-which="' + esc(i.id) + '" aria-label="Which claim is this?">' + i.maybe.map(function(m){ return '<option value="to:' + esc(m.pid) + '"' + (s(m.pid) === x.pid ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('') + '</select><button type="button" data-mo="which" data-id="' + esc(i.id) + '">This one</button></div>' + (i.others ? '<div>It can also belong to another PM\'s claim. Not yours? Ask the office to move it.</div>' : '') + '</div>';
}
function bubble(i, x, o){
  if (x.claim) { var full = o && o.open && o.open[i.id], tx = i.text.length > CUT + 80 && !full ? i.text.slice(0, CUT) + '…' : i.text, to = i.dir === 'out' && i.to && i.to.length ? ' → ' + i.to.join(', ') : i.dir === 'in' && i.to && i.to.length && i.way === 'email' ? ' → ' + i.to[0] : '';
    if (i.done) return '<div class="mo-sys" data-id="' + esc(i.id) + '">✓ ' + esc(i.who) + ': no reply needed to ' + esc({ adj: 'the adjuster', tpa: 'the TPA', cust: 'the customer' }[i.done] || '') + ' · ' + esc(when(i.at)) + '</div>';
    return '<div class="mo-b ' + i.dir + ' ' + i.way + '" data-mo-b="' + i.way + '" data-mo-p="' + esc(i.p) + '" data-id="' + esc(i.id) + '"' + (i.q ? ' data-mo-st="' + esc(i.q.st) + '"' : '') + '><div class="mo-in1"><div class="mo-who"><span class="mo-side ' + esc(i.p) + '">' + (SIDE[i.p] || 'Other') + '</span> ' + (ICON[i.way] || '📞') + ' ' + (NAME[i.way] || 'Call') + ' · ' + esc(i.who + to) + '</div>' + (i.label ? '<div class="mo-bad">' + esc(i.label) + '</div>' : '') + (i.subj ? '<div class="mo-subj">' + esc(i.subj) + '</div>' : '')
      + (tx ? '<div class="mo-tx">' + (i.way === 'team' && W._gcJM && W._gcJM.chipText ? W._gcJM.chipText(esc(tx)) : esc(tx)) + '</div>' : '') + (tx !== i.text ? '<button type="button" class="mo-lk" data-mo="full" data-id="' + esc(i.id) + '">Show all</button>' : '') + arr(i.files).map(fileHtml).join('') + askHtml(i, x) + '</div><div class="mo-mark">' + esc(when(i.at)) + (status(i) ? ' · ' + status(i) : '') + '</div></div>'; }
  var body = esc(i.text); if (i.way === 'team' && W._gcJM && W._gcJM.chipText) body = W._gcJM.chipText(body);
  var bars = i.m && i.dir === 'in' ? (W._gcSubflow ? W._gcSubflow.btn(i.m, x.pid) : '') : '';
  if (i.m && W._gcMsgRoute && x.pid) bars += W._gcMsgRoute.bar(i.m, x.pid, 'thread');
  return '<div class="mo-b ' + i.dir + ' ' + i.way + '" data-mo-b="' + i.way + '" data-id="' + esc(i.id) + '"' + (i.q ? ' data-mo-st="' + esc(i.q.st) + '"' : '') + '><div class="mo-in1">'
    + '<div class="mo-who">' + ICON[i.way] + ' ' + NAME[i.way] + ' · ' + esc(i.who) + '</div>' + (i.subj ? '<div class="mo-subj">' + esc(i.subj) + '</div>' : '')
    + (body ? '<div class="mo-tx">' + body + '</div>' : '') + arr(i.files).map(fileHtml).join('') + '</div>'
    + '<div class="mo-mark">' + esc(when(i.at)) + (status(i) ? ' · ' + status(i) : '') + '</div>' + bars + '</div>';
}
function paintThread(o){
  var t = o.ov.querySelector('#_jmThread'); if (!t) return;
  if (o.x.claim) return paintClaim(o, t);
  var L = items(o), n = o.max || 120, cut = L.length - n, note = '';
  if (o.x.mine && runsJobs() && ext(o.x.key).err) note = '<div class="mo-sys">' + esc(ext(o.x.key).err) + '</div>';
  var h = (cut > 0 ? '<button type="button" class="mo-more" data-mo="more">Show earlier messages (' + cut + ')</button>' : '') + (L.length ? L.slice(-n).map(function(i){ return bubble(i, o.x); }).join('') : '<div class="mo-sys">No messages yet. Write the first one below.</div>') + note;
  /* patch PORTALREPLY: the customer wrote in the portal and nobody has answered: since when, and the way to say it is taken care of */
  var wt = o.x.mine && runsJobs() && o.x.kind === 'job' ? ext(o.x.key).wait : null;
  if (wt) h += '<div class="mo-sys mo-wait"><b>' + (+wt.n > 1 ? (+wt.n) + ' portal messages wait' : 'The portal message waits') + ' for an answer</b> since ' + esc(when(wt.since)) + '.<br><button type="button" class="mo-more" data-mo="answered" style="margin:8px auto 0">\u2713 No reply needed</button></div>';
  if (o.html === h) return;
  if (t.querySelector('textarea,input') && t.contains(D.activeElement)) return;   /* someone is answering inside the thread: never redraw under them */
  var end = !o.html || t.scrollHeight - t.scrollTop - t.clientHeight < 90; o.html = h; t.innerHTML = h; if (end || o.jump) t.scrollTop = t.scrollHeight; o.jump = false;
}
/* patch CLAIMMSGS: a claim's list: newest first, what waits for an answer on top */
function paintClaim(o, t){
  var x = o.x, E = ext(x.key), L = items(o).slice().reverse(), n = o.max || 80, w = E.waiting || null, h = '';
  var F = el(o, '.mo-flt'), fh = [['', 'All'], ['adj', 'Adjuster'], ['tpa', 'TPA'], ['cust', 'Customer'], ['team', 'Our team']].map(function(f){ var z = f[0] ? arr(w && w.by).filter(function(b){ return b.p === f[0]; })[0] : w; return '<button type="button" data-mo-flt="' + f[0] + '" aria-pressed="' + (s(o.flt) === f[0]) + '">' + f[1] + (z && z.n ? ' <span class="mo-n" title="waiting for an answer">' + z.n + '</span>' : '') + '</button>'; }).join('');
  if (F && F.__h !== fh) { F.innerHTML = fh; F.__h = fh; }
  if (E.err) h += '<div class="mo-sys">' + esc(E.err) + '</div>'; else if (!E.list) h += '<div class="mo-sys">Loading the e-mails…</div>';
  arr(w && w.by).forEach(function(b){ if (o.flt && o.flt !== b.p) return; h += '<div class="mo-sys mo-wait" data-mo-waits="' + b.p + '"><span><b>' + esc(SIDE[b.p]) + (b.name && b.p !== 'cust' ? ' · ' + esc(b.name) : '') + '</b> ' + (+b.n > 1 ? b.n + ' not answered, first ' : 'not answered since ') + esc(when(b.since)) + '</span><button type="button" class="mo-lk" data-mo="noreply" data-g="' + b.p + '">✓ No reply needed</button></div>'; });
  h += L.length ? L.slice(0, n).map(function(i){ return bubble(i, x, o); }).join('') : E.list ? '<div class="mo-sys">' + (o.flt ? 'Nothing with ' + ({ adj: 'the adjuster', tpa: 'the TPA', cust: 'the customer', team: 'our team' }[o.flt]) + ' yet.' : 'No messages yet.') + '</div>' : '';
  if (L.length > n) h += '<button type="button" class="mo-more" data-mo="more">Show earlier messages (' + (L.length - n) + ')</button>';
  if (o.html === h) return; if (t.contains(D.activeElement) && /^(SELECT|TEXTAREA|INPUT)$/.test(D.activeElement.tagName)) return;
  var top = t.scrollTop; o.html = h; t.innerHTML = h; t.scrollTop = o.jump ? 0 : top; o.jump = false;
}
function repaint(){ if (OV && OV.isConnected && OV.__mo) { try { paintThread(OV.__mo); } catch (e) { warn(e); } } }
function lastIn(o){ if (o.x.claim) { var f = o.flt; o.flt = ''; var a = items(o).filter(function(i){ return i.dir === 'in' && /^(adj|tpa|cust)$/.test(i.p) && ICON[i.way]; }); o.flt = f; if (f && f !== 'team') a = a.filter(function(i){ return i.p === f; }); var z = a[a.length - 1]; if (z) { setSide(o, z.p); return z.p === 'cust' ? z.way : 'email'; } return ''; }
  var l = items(o).filter(function(i){ return i.dir === 'in' && i.way !== 'team' && !(i.m && s(i.m.channel) === 'subportal' && o.x.kind === 'job'); }); return l.length ? l[l.length - 1].way : ''; }

/* ── what the server has for this thread (portal messages, e-mails) ── */
function loadPortal(o){
  var x = o.x, party = partyOf(o); if (!party || !W._gcSubHub || !W._gcSubHub.api) return Promise.resolve();
  var E = ext(x.key); if (x.kind !== 'job') return Promise.resolve();   /* a sub's portal messages are in the job messages already */
  return W._gcSubHub.api({ action: 's-thread', projectId: x.pid, party: party }).then(function(r){
    E.at = Date.now(); if (!r.ok) { if (!E.portal && !r.status) E.err = 'No signal: the portal messages and e-mails show when it is back.'; else if (r.status) E.err = ''; repaint(); return; }
    E.err = ''; E.portal = arr(r.data.messages); E.wait = r.data.waiting || null;
    try { var u = W._gcSubHub.state().unread[x.pid]; if (u && u.c) { u.total -= u.c; u.c = 0; if (W._gcRpMsgDraw) W._gcRpMsgDraw(); } } catch (e) {}
    refresh(o);
  });
}
function loadComms(o){
  var x = o.x, E = ext(x.key); if (x.claim) return loadClaim(o); if (!x.pid) return Promise.resolve(); E.cat = Date.now();
  return W.fetch('/.netlify/functions/comms?job=' + encodeURIComponent(x.pid), { cache: 'no-store' }).then(function(r){ return r.json(); }).then(function(j){ if (j && j.ok) { E.comms = arr(j.items); refresh(o); } }).catch(warn);
}
/* patch CLAIMMSGS */
function loadClaim(o){
  var x = o.x, E = ext(x.key), c = x.claim, job = s(c.projectId), asked = Date.now(); E.cat = asked;
  return W.fetch('/.netlify/functions/comms?' + (job ? 'job=' + encodeURIComponent(job) + '&all=1' : 'claim=' + encodeURIComponent(c.id)), { cache: 'no-store' }).then(function(r){ return r.json(); }).then(function(j){
    if (j && j.ok && s(j.claimId)) { E.err = ''; E.list = arr(j.items); E.lat = asked; E.waiting = j.waiting || null; setN(c.id, j.waiting); refresh(o); return; }
    if (j && (j.ok || j.notYou)) { x.claim = null; x.mine = !!x.own; o.flt = ''; if (j.ok) E.comms = arr(j.items); var F = el(o, '.mo-flt'); if (F) F.hidden = true; o.html = ''; refresh(o); return; }   /* the server: not this person's claim */
    E.err = s(j && j.error) || 'The messages did not load. They are tried again.'; repaint();
  }).catch(function(e){ warn(e); if (!E.list) { E.err = 'No signal: the e-mails show when it is back.'; repaint(); } });
}
/* how many wait on every claim: asked when the Insurance tab is drawn, at most every 5 minutes, and after an answer */
var CN = { at: 0, busy: false, by: {} };
function setN(id, w){ if (w && w.n) CN.by[id] = w; else delete CN.by[id]; drawN(); }
function nHtml(id){ var w = CN.by[id]; return w ? '<span class="mo-cn" title="Waiting for an answer since ' + esc(when(w.since)) + '">' + (+w.n || 0) + '</span>' : ''; }
function drawN(){ Array.prototype.forEach.call(D.querySelectorAll('[data-claim-msgs]'), function(b){ var h = nHtml(b.getAttribute('data-claim-msgs')), z = b.querySelector('.mo-cs'); if (z && z.innerHTML !== h) z.innerHTML = h; }); }
function loadN(force){
  if (CN.busy || off() || noMoney() || !runsJobs() || !online() || !myEmail() || D.hidden || (!force && Date.now() - CN.at < 5 * 60e3)) return Promise.resolve(CN.by); CN.busy = true; CN.at = Date.now();
  return W.fetch('/.netlify/functions/comms?claims=1', { cache: 'no-store' }).then(function(r){ return r.json(); }).then(function(j){ CN.busy = false; if (j && j.ok) { CN.by = {}; arr(j.claims).forEach(function(c){ CN.by[s(c.claimId)] = c; }); drawN(); } else CN.at = Date.now() - 270e3; return CN.by; }, function(e){ CN.busy = false; CN.at = Date.now() - 270e3; warn(e); return CN.by; });   /* no answer: asked again with the next look, half a minute later at the earliest */
}
/* the button on a claim (card, claim page, phone and computer) */
function claimBtn(c, cls){ if (off() || !c || noMoney() || !runsJobs()) return ''; css(); later(function(){ loadN(); }, 0); return '<button type="button" class="' + (cls || 'gcbb-btn sm') + ' mo-cb" data-a="msgs" data-v="' + esc(c.id) + '" data-claim-msgs="' + esc(c.id) + '">💬 Messages<span class="mo-cs">' + nHtml(c.id) + '</span></button>'; }
function openClaim(c){ if (!c) return null; if (c.auto) return s(c.projectId) ? W._gcOpenJobMessages(c.projectId) : s(c.leadId) ? open('lead', c.leadId) : null; return s(c.projectId) && byId('projects', c.projectId) ? W._gcOpenJobMessages(c.projectId) : open('claim', c.id); }
function noReply(o, g, b){
  var x = o.x, E = ext(x.key), w = arr(E.waiting && E.waiting.by).filter(function(z){ return z.p === g; })[0], f = o.flt, up; if (!w || !x.claim) return; o.flt = ''; up = items(o).filter(function(i){ return i.dir === 'in' && i.p === g; }).map(function(i){ return i.at; }).concat(g === 'cust' && E.wait ? [s(E.wait.since)] : [], [s(w.since)]).sort().pop(); o.flt = f; b.disabled = true;
  var now = new Date().toISOString(), p = g === 'cust' && w.way === 'portal' || (g === 'cust' && E.wait) ? W._gcSubHub.api({ action: 's-answered', projectId: x.pid }) : Promise.resolve({ ok: true });
  Promise.resolve(p).then(function(r){ if (!r || !r.ok) throw new Error('portal'); return W._gcClaims.update(x.claim.id, function(c){ c.notes = arr(c.notes).concat([{ id: 'N-OK-' + newCid(), at: now, by: s(me().name) || myEmail(), text: 'No reply needed (' + SIDE[g] + ')', internal: true, noReply: g, upTo: up }]); }); })
    .then(function(){ if (g === 'cust') E.wait = null; var W1 = E.waiting; W1.by = arr(W1.by).filter(function(z){ return z.p !== g; }); W1.n = W1.by.reduce(function(t, z){ return t + (+z.n || 0); }, 0); if (!W1.n) E.waiting = null; setN(x.claim.id, E.waiting); repaint(); note(o, ''); }, function(e){ warn(e); b.disabled = false; note(o, 'That did not save. Try again.'); });
}
function which(o, id, b){
  var sel = arr(Array.prototype.slice.call(o.ov.querySelectorAll('[data-mo-which]'))).filter(function(z){ return z.getAttribute('data-mo-which') === id; })[0], to = sel && s(sel.value).replace(/^to:/, ''); if (!to) return; b.disabled = true; sel.blur();
  W.fetch('/.netlify/functions/comms?move=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id, from: o.x.pid, to: to }) }).then(function(r){ return r.json(); }).then(function(j){ if (!j || !j.ok) throw new Error(s(j && j.error)); note(o, ''); loadClaim(o); loadN(true); }).catch(function(e){ warn(e); b.disabled = false; note(o, s(e && e.message) || 'That did not save. Try again.'); });
}
/* an e-mail to the adjuster or the program: the claim's own way (a note to the carrier, its approval, from claims@) */
function sendCarrier(o, t){
  var x = o.x, c = x.claim, to = carriers(x).filter(function(z){ return z.mail === o.side; })[0], C = W._gcClaims; if (!to) return;
  if (o.wait) return; o.wait = true;   /* one answer at a time: Send is off until this one has its answer, and its number was made when the box opened, not by the tap */
  o.sentAt = Date.now(); done(o); note(o, '');   /* the box is empty at once: a second tap has nothing to send */
  C.note(c.id, t, { sendTo: null, id: 'N' + o.no }).then(function(n){
    o.no = newCid();   /* saved: the next answer is a new one */
    var c2 = C.get(c.id), id = 'OB-' + n.id + '-email'; x.claim = c2;
    try { C.ext.enqueue(c2, 'note', n.id, t, null, { manual: true, selfApprove: true, only: ['email'], item: { to: to.mail } }); } catch (e) { warn(e); }
    if (!arr(C.outbox()).some(function(b){ return b && b.id === id; })) { free(o); note(o, 'Your words are saved on the claim, but the e-mail did not go out.'); return; } watch(o, id, 0);
  }, function(e){ warn(e); free(o); var ta = el(o, '#_jmText'); if (ta && !s(ta.value)) { ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); } note(o, 'Not saved. Try again.'); });   /* only words that are not saved come back: never twice to an adjuster */
}
/* the line follows its e-mail (this page's own list, no cloud call): Sending, then Sent; the list is loaded once when it is out */
function free(o){ if (!o.wait) return; o.wait = false; paintBox(o); }
function watch(o, id, n){
  if (!o.ov.isConnected || n > 60) { free(o); return; } var b = arr(W._gcClaims.outbox()).filter(function(z){ return z && z.id === id; })[0], st = s(b && b.status); if (st !== 'queued' && st !== 'sending') free(o); repaint();
  if (st === 'sent') { loadClaim(o); loadN(true); return; } if (!b || st === 'approval' || st === 'denied') return; later(function(){ watch(o, id, n + 1); }, 1000);
}
function okIsMine(x){ try { return !!W._gcClaims.approvals.roles(x.claim.id).pm; } catch (e) { return false; } }   /* the PM of the claim: his Send is the OK. Everybody else's waits for the PM (the claims' own rule, approveGroup) */
function carOff(x){ try { var st = W._gcClaims.settings(), sy = (x.claim || {}).sync || {}; return !((st.programs || {}).email || {}).on || sy.email === false; } catch (e) { return false; } }
function sideList(o){ return o.x.claim ? carriers(o.x) : []; }
function setSide(o, p){ var l = sideList(o).filter(function(z){ return z.p === p; }); if (p === 'cust') o.side = ''; else if (l.length) o.side = l[0].mail; else { l = sideList(o); o.side = l.length ? l[0].mail : ''; } }
function load(o){ if (!o.x.mine || !runsJobs() || o.x.gone) return; loadPortal(o); loadComms(o); }
function refresh(o){ if (!o.ov.isConnected) return; if (o.x.gone && byId('projects', o.x.id)) { o.ov.__mo = null; o.ov.innerHTML = ''; render(o.ov, o.x.id); return; } if (!o.touched) { var ta = o.ov.querySelector('#_jmText'); if (ta && !s(ta.value) && !o.files.length) pickWay(o); } paintThread(o); paintBox(o); }

/* ── which ways are possible, and why not ── */
function partyOf(o){ return o.x.kind === 'job' ? 'c' : o.x.kind === 'sub' ? 's:' + o.x.id : ''; }
function portalOn(o){ var p = o.x.rec, E = ext(o.x.key); if (arr(E.portal).length) return true; if (p.portalOff) return false; try { if (W._gcUnread && W._gcUnread(o.x.pid).customer) return true; } catch (e) {} return /#t=[A-Za-z0-9_-]{20,}/.test(s(p.portalUrl)) || !!p.portalOn; }
function staffMail(e){ return /@([a-z0-9-]+\.)*grayco-cs\.com$/i.test(s(e)); }
/* '' = possible; else [short words under the choice, the whole sentence, 'phone' | 'mail' = it can be added here] */
function why(o, way){
  var x = o.x, st = o.tx;
  if (way === 'team' && x.kind === 'claim') return ['No job yet', 'Make the job for this claim first. Then the team can write here.'];
  if (way === 'team') return x.kind === 'job' || x.kind === 'lead' ? '' : x.kind === 'user' ? ['Not here', 'Text or e-mail ' + first(x.name) + '. To write the team, open a job.'] : ['Pick a job', 'Open the job to write the team about it.'];
  if (!x.mine) return ['Not your job', 'This job is not one of yours. You can write the team.'];
  if (way === 'text') {
    if (st && st.ready === false) return ['Not set up', 'Texting is not set up yet.'];
    if (st && st.paused && x.kind === 'job') return ['Paused', 'Data-entry mode is on: no texts go out from a job until an admin turns it off.'];
    if (!phonesOf(x).length && d10(o.to.text).length !== 10) return ['Add a phone', 'No phone on file for ' + x.name + '.', 'phone'];
    return '';
  }
  if (way === 'portal') {
    if (!runsJobs()) return ['PM answers', 'The PM answers the customer in the portal.'];
    if (x.kind === 'job') return portalOn(o) ? '' : ['No portal yet', x.rec.portalOff ? 'The portal is turned off for this customer.' : 'This customer has no portal yet.'];
    if (x.kind === 'sub') return arr(x.jobs).length ? '' : ['No job yet', x.name + ' is not on one of your jobs yet.'];
    return ['No portal yet', x.kind === 'user' ? 'Employees have no portal.' : 'The portal starts when there is a job.'];
  }
  if (x.claim && o.side) return carOff(x) ? ['Switched off', 'E-mail from claims@ to carriers is switched off for this claim. An admin turns it on in the Insurance tab: More, Integrations.'] : '';   /* patch CLAIMMSGS: to the adjuster or the program, the claim's own way */
  if (!staffMail(myEmail())) return ['Not set up', 'Sign in with your GrayCo e-mail address to send e-mail.'];
  var to = s(o.to.email) || x.mail;
  if (st && st.paused && !staffMail(to)) return ['Paused', 'Data-entry mode is on: no e-mail goes out to customers until an admin turns it off.'];
  if (!MAILOK.test(to)) return ['Add an e-mail', 'No e-mail address on file for ' + x.name + '.', 'mail'];
  return '';
}
function pickWay(o){ var w = lastIn(o); o.way = w && !why(o, w) ? w : why(o, 'team') ? ['text', 'email', 'portal'].filter(function(k){ return !why(o, k); })[0] || 'text' : 'team'; }

/* ── the box ── */
var OV = null, DR = {};
function css(){
  if (D.getElementById('gc-mo-css')) return; var c = D.createElement('style'); c.id = 'gc-mo-css';
  c.textContent = ['#_gcJobMsgOv.mo{background:rgba(17,17,17,.55)!important;font-family:Inter,Arial,sans-serif;color:#1f2937}',
    '.mo .mo-card{background:#fff;border-radius:14px;width:100%;max-width:640px;height:90vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,.3)}',
    '.mo .mo-hd{display:flex;gap:10px;align-items:center;padding:10px 14px;border-bottom:1px solid #e5e7eb}.mo .mo-hd>div{flex:1;min-width:0}.mo .mo-hd b{font-size:17px;color:#111827}.mo .mo-hd small{display:block;font-size:13px;color:#4b5563;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.mo button{font-family:inherit;cursor:pointer;touch-action:manipulation}.mo #_jmX{min-height:44px;min-width:72px;border:1px solid #d1d5db;border-radius:10px;background:#fff;color:#111827;font-weight:700;font-size:15px}',
    '.mo .mo-sw{position:relative;padding:8px 14px 0}.mo input,.mo textarea,.mo select{box-sizing:border-box;border:1px solid #c7cbd1;border-radius:10px;background:#fff;color:#111827;font:16px Inter,Arial,sans-serif;padding:9px 11px;min-height:44px;min-width:0}.mo .mo-sw input{width:100%}',
    '.mo #_jmJobResults{position:absolute;left:14px;right:14px;top:54px;background:#fff;border:1px solid #d1d5db;border-radius:10px;max-height:40vh;overflow:auto;z-index:5;box-shadow:0 8px 20px rgba(0,0,0,.18)}.mo ._jmJobOpt{padding:12px;min-height:44px;box-sizing:border-box;border-bottom:1px solid #eef0f2;font-size:15px;display:flex;justify-content:space-between;gap:8px;cursor:pointer;color:#111827}',
    '.mo .mo-n{background:#be123c;color:#fff;border-radius:10px;padding:1px 8px;font-size:12px;font-weight:700;align-self:center}',
    '.mo #_jmThread{flex:1 1 0;min-height:90px;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:12px 14px;background:#f3f4f6;margin-top:8px}',
    '.mo-b{display:flex;flex-direction:column;align-items:flex-start;margin:0 0 12px}.mo-b.out{align-items:flex-end}.mo-in1{max-width:86%;background:#fff;border:1px solid #e0e3e7;border-radius:14px;padding:8px 12px;font-size:15px;line-height:1.4;overflow-wrap:anywhere}',
    '.mo-b.out .mo-in1{background:#e7f6ec;border-color:#bfe3cb}.mo-b.team .mo-in1{background:#fff7df;border:1px dashed #d9a520}.mo-tx{white-space:pre-wrap}.mo-who{font-size:12px;font-weight:700;color:#4b5563}.mo-subj{font-weight:700}',
    '.mo-mark{font-size:12px;color:#4b5563;margin-top:3px;max-width:92%}.mo-b.out .mo-mark{text-align:right}.mo-bad{color:#b42318}.mo-lk{background:none;border:0;color:#166534;font-weight:700;font-size:14px;text-decoration:underline;min-height:44px;padding:0 8px}',
    '.mo-file{display:block;margin-top:6px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#111827;font-size:14px;padding:9px 10px;text-align:left;max-width:100%;overflow-wrap:anywhere;box-sizing:border-box}button.mo-file{min-height:44px}',
    '.mo-sys{color:#4b5563;text-align:center;font-size:14px;padding:14px}.mo-more{display:block;margin:0 auto 12px;min-height:44px;border:1px solid #d1d5db;border-radius:10px;background:#fff;padding:0 14px;font-size:14px;color:#111827}',
    '.mo .mo-box{padding:8px 14px calc(10px + env(safe-area-inset-bottom,0px));border-top:1px solid #e5e7eb;background:#fff;flex:0 1 auto;max-height:62%;overflow:auto}.mo .mo-box[data-way=team]{background:#fffaf0;border-top:3px dashed #d9a520}',
    '.mo .mo-ways{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.mo .mo-ways button{height:52px;border:1px solid #c7cbd1;border-radius:10px;background:#fff;color:#111827;font-size:14px;font-weight:700;padding:2px;line-height:1.2;overflow:hidden}.mo .mo-ways button small{display:block;font-size:11px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.mo .mo-ways button[aria-checked=true]{background:#166534;border-color:#166534;color:#fff}.mo .mo-ways button[data-mo-way=team][aria-checked=true]{background:#b7791f;border-color:#b7791f}.mo .mo-ways button.no{background:#f3f4f6;color:#4b5563;border-style:dashed}.mo .mo-ways button.no[aria-checked=true]{background:#e5e7eb;color:#374151;border-color:#6b7280}',
    '.mo .mo-to{font-size:14px;color:#374151;margin:8px 0 6px;line-height:1.35}.mo .gctx-bar{font-size:14px;color:#374151;margin:8px 0 6px}.mo .mo-r{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.mo .mo-r input{flex:1 1 150px}.mo .mo-r button,.mo .gctt-pick{min-height:44px;border:1px solid #166534!important;border-radius:10px!important;background:#fff;color:#166534!important;font-weight:700;padding:0 12px!important;font-size:14px}',
    '.mo .gctx-from{font-size:13px;color:#374151;margin-top:4px}.mo .gctx-bar .gcjp-n{min-height:44px!important;font-size:13px!important;color:#111827!important}.mo .gcjp-pick{font-size:13px!important}.mo .mo-whynot{color:#92400e;font-weight:600;font-size:14px;margin:4px 0}',
    '.mo #_jmTags{display:flex;gap:6px;overflow-x:auto;margin:0 0 6px;scrollbar-width:thin}.mo #_jmTags ._jmChip{flex:0 0 auto;min-height:44px!important;font-size:14px!important;color:#111827!important}.mo .mo-hint{font-size:12px;color:#4b5563;margin:0 0 6px}',
    '.mo .mo-ask{border:2px solid #b7791f;border-radius:10px;padding:10px;background:#fff7df;font-size:15px;margin:0 0 8px}.mo .mo-ask div{display:grid;gap:6px;margin-top:8px}.mo .mo-ask button{min-height:44px;border-radius:10px;border:1px solid #166534;background:#fff;color:#166534;font-weight:700;font-size:15px}',
    '.mo .mo-write{display:flex;gap:8px;align-items:flex-end}.mo .mo-write textarea{flex:1;min-height:52px;max-height:26vh;resize:vertical}.mo .mo-clip{flex:0 0 48px;height:52px;border:1px solid #c7cbd1;border-radius:10px;background:#fff;font-size:20px}.mo #_jmSend{flex:0 0 auto;min-width:104px;max-width:128px;min-height:52px;border:0;border-radius:10px;background:#166534;color:#fff;font-weight:800;font-size:15px;padding:4px 10px;line-height:1.2}',
    '.mo .mo-box[data-way=team] #_jmSend{background:#b7791f}.mo #_jmSend[disabled]{background:#9ca3af;cursor:default}.mo .mo-note{font-size:14px;color:#b42318;font-weight:600}.mo .mo-note:not(:empty){margin-top:6px}.mo .mo-fl{display:flex;gap:6px;flex-wrap:wrap}.mo .mo-fl:not(:empty){margin-bottom:6px}.mo .mo-fl button{min-height:44px;border:1px solid #c7cbd1;border-radius:10px;background:#fff;font-size:14px;color:#111827;padding:0 10px;max-width:100%;overflow:hidden;text-overflow:ellipsis}',
    '.mo .mo-flt{display:flex;gap:6px;overflow-x:auto;padding:8px 14px 0;scrollbar-width:none;flex:0 0 auto}.mo .mo-flt button{flex:0 0 auto;min-height:44px;border:1px solid #c7cbd1;border-radius:22px;background:#fff;color:#111827;font-weight:700;font-size:14px;padding:0 13px}.mo .mo-flt button[aria-pressed=true]{background:#166534;border-color:#166534;color:#fff}',
    '.mo-side{display:inline-block;border-radius:6px;padding:1px 7px;margin-right:4px;background:#e5e7eb;color:#1f2937}.mo-side.adj{background:#fde8d8;color:#7c2d12}.mo-side.tpa{background:#ece3fb;color:#4c1d95}.mo-side.cust{background:#d9f0e1;color:#14532d}.mo-side.team{background:#fbeec4;color:#713f12}',
    '.mo-which{border:1px solid #d9a520;border-radius:10px;background:#fff7df;padding:8px 10px;margin-top:8px;font-size:14px}.mo-which .mo-r{margin-top:6px}.mo-which select,.mo [data-mo-side]{min-width:0;flex:1 1 180px;max-width:100%}.mo [data-mo-who]{margin:8px 0 6px;font-size:14px}.mo [data-mo-who] label{display:flex;gap:8px;align-items:center;flex:1 1 100%;min-width:0;font-weight:700}.mo [data-mo-who] small{color:#4b5563}.mo .mo-wait[data-mo-waits]{display:flex;align-items:center;gap:8px;justify-content:space-between;padding:0 4px 0 12px}.mo .mo-wait .mo-lk{flex:none;white-space:nowrap}.mo .mo-wait{text-align:left;background:#fff;border:1px solid #f0b8b0;border-left:4px solid #be123c;border-radius:10px;padding:6px 12px;margin:0 0 10px}',
    '.mo-cb{min-height:44px!important}.mo-cb.mo-lb{min-height:32px!important;margin-top:4px;padding:3px 9px;font-size:12.5px}.mo-cn{display:inline-block;background:#be123c;color:#fff;border-radius:10px;padding:1px 8px;margin-left:6px;font-size:12px;font-weight:800}',
    '.mo .gcjp-none{display:none}.mo [hidden]{display:none!important}.mo .mo-box:not([data-way=team]) #_jmMn{display:none!important}',
    '@media (max-width:760px){#_gcJobMsgOv.mo{padding:0!important;align-items:flex-start!important}.mo .mo-card{box-sizing:border-box;max-width:none;height:100%;border-radius:0;padding-top:env(safe-area-inset-top,0px)}.mo .mo-hd,.mo .mo-box{padding-left:10px;padding-right:10px}.mo .mo-sw{padding:6px 10px 0}.mo .mo-write .mo-clip{flex-basis:44px}.mo #_jmSend{min-width:84px;max-width:96px}}',
    'html:has(#_gcJobMsgOv.mo) #gc-fs-tback,html:has(#_gcJobMsgOv.mo) #_gcHelpWelcome[data-gc-welcome-folded]{display:none!important}',   /* its own Close; the floating ‹ Back and the folded "👋 Start here" sat on the box / on Send */
    '.mo-newbtn{min-height:44px!important;border:0!important;border-radius:10px!important;background:#166534!important;color:#fff!important;font:700 15px Inter,Arial,sans-serif;padding:0 16px;cursor:pointer}',
    '#gcmo-new{position:fixed;inset:0;z-index:100232;background:rgba(17,17,17,.55);display:flex;justify-content:center;align-items:flex-start;padding:8vh 14px 14px;font:15px Inter,Arial,sans-serif;color:#111827}#gcmo-new .in{background:#fff;border-radius:14px;width:100%;max-width:520px;padding:14px;box-sizing:border-box}#gcmo-new h3{margin:0;font-size:18px;flex:1}#gcmo-new input{width:100%;box-sizing:border-box;min-height:48px;border:1px solid #c7cbd1;border-radius:10px;font:16px Inter,Arial,sans-serif;padding:8px 12px;margin-top:8px}#gcmo-new .l{max-height:56vh;overflow:auto;margin-top:8px}#gcmo-new .l button{display:block;width:100%;text-align:left;min-height:52px;border:1px solid #e0e3e7;border-radius:10px;background:#fff;color:#111827;font:15px Inter,Arial,sans-serif;padding:8px 12px;margin:0 0 6px;cursor:pointer}#gcmo-new .l small{display:block;color:#4b5563;font-size:13px}#gcmo-new .x{min-height:44px;min-width:72px;border:1px solid #d1d5db;border-radius:10px;background:#fff;color:#111827;font-weight:700}',
    '@media (max-width:760px){#gcmo-new{padding:10px}}'].join('\n');
  (D.head || D.documentElement).appendChild(c);
}
function draft(k){ return DR[k] || (DR[k] = { way: '', to: {}, subj: '', files: [], typed: false }); }
function shell(ov, x){
  css(); var d = draft(x.key), o = { ov: ov, x: x, d: d, way: d.way, to: d.to, files: d.files, touched: !!d.way, tx: null, html: '', sentAt: 0, no: newCid(), wait: false }; ov.__mo = o; OV = ov;
  ov.classList.add('mo'); ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gc-pu-own', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Messages');
  var job = x.kind === 'job', head = { job: 'Job Messages', lead: 'Lead messages', cust: 'Messages', sub: 'Sub messages', user: 'Messages', claim: 'Claim messages' }[x.kind]; if (x.claim) head = 'All messages';
  ov.innerHTML = '<div class="mo-card"><div class="mo-hd"><div><b>💬 ' + head + '</b><small>' + esc(x.title) + (x.name && x.title.indexOf(x.name) < 0 && (x.kind !== 'job' || x.name !== 'Customer') ? ' — ' + esc(x.name) : '') + '</small></div><button type="button" id="_jmX">Close</button></div>'
    + (job ? '<div class="mo-sw"><input id="_jmJobSearch" type="search" placeholder="🔍 Switch job..." aria-label="Switch job" autocomplete="off"><div id="_jmJobResults" style="display:none"></div></div>' : '')
    + (x.claim ? '<div class="mo-flt" role="group" aria-label="Show messages with"></div>' : '')   /* patch CLAIMMSGS */
    + '<div id="_jmThread" aria-live="polite"></div>'
    + '<div class="mo-box"><div class="mo-ways" role="radiogroup" aria-label="How to send">' + ['team', 'text', 'portal', 'email'].map(function(k){ return '<button type="button" role="radio" data-mo-way="' + k + '"></button>'; }).join('') + '</div>'
    + '<div class="mo-to" data-mo-to></div>'
    + '<div class="gctx-bar" data-gc-keep="1" hidden><div class="mo-r"><span>To: <b>' + esc(x.name) + '</b></span><input class="gctx-to" type="tel" inputmode="tel" autocomplete="off" aria-label="Phone number" placeholder="Phone number"><button type="button" data-mo="savephone" hidden>Save phone</button><textarea class="gctx-msg" hidden></textarea><span class="gctx-send" hidden></span></div><div class="gctx-from"></div></div>'
    + (x.claim ? '<div class="mo-r" data-mo-who hidden><label>To <select data-mo-side aria-label="Who gets this e-mail"></select></label><small></small></div>' : '')
    + '<div data-mo-mail hidden><div class="mo-r"><span>To: <b>' + esc(x.name) + '</b></span><input data-mo-mailto type="email" autocomplete="off" style="flex-basis:210px" aria-label="E-mail address" placeholder="E-mail address"><button type="button" data-mo="savemail" hidden>Save e-mail</button></div><input data-mo-subj aria-label="Subject" placeholder="Subject" maxlength="200" style="width:100%;margin:6px 0"></div>'
    + '<div data-mo-team hidden><div id="_jmTags">' + (W._gcJM && W._gcJM.chipsHtml ? W._gcJM.chipsHtml() : '') + '</div><div class="mo-hint">Tap a name or type @: they get a text / phone notification. No @: the job\'s PM is told.</div></div>'
    + '<div class="mo-whynot" role="status" hidden></div><div class="mo-ask" hidden></div><div id="_jmMn" role="listbox" aria-label="Mention someone on the team" data-gc-keep="1" style="display:none"></div><div class="mo-fl"></div>'
    + '<div class="mo-write"><button type="button" class="mo-clip" data-mo="clip" aria-label="Attach a photo or file">📎</button><textarea id="_jmText" rows="2" aria-label="Message"></textarea><button type="button" id="_jmSend">Send</button></div><input type="file" data-mo-file accept="image/*,application/pdf" multiple hidden><div class="mo-note" role="alert"></div></div></div>';
  wire(o); return o;
}
function el(o, sel){ return o.ov.querySelector(sel); }
function note(o, t){ var n = el(o, '.mo-note'); if (n) n.textContent = t || ''; }
function subjFor(o){
  var L = items(o).filter(function(i){ return i.way === 'email' && s(i.subj); }), last = L[L.length - 1]; if (last) return /^re:/i.test(last.subj) ? last.subj : 'Re: ' + last.subj;
  var p = o.x.rec; if (o.x.kind === 'job') return [(p.autoPO || p.po) ? 'PO ' + (p.autoPO || p.po) : '', s(p.name), s(p.address)].filter(Boolean).join(' · ');
  return o.x.kind === 'lead' ? 'Your project with GrayCo' : 'Message from GrayCo';
}
function paintBox(o){
  var x = o.x, box = el(o, '.mo-box'); if (!box) return; var w = o.way, no = why(o, w); box.setAttribute('data-way', w);
  Array.prototype.forEach.call(box.querySelectorAll('[data-mo-way]'), function(b){ var k = b.getAttribute('data-mo-way'), y = why(o, k), h = ICON[k] + ' ' + NAME[k] + (y ? '<small>' + esc(y[0]) + '</small>' : ''); if (b.__h !== h) { b.innerHTML = h; b.__h = h; } b.className = y ? 'no' : ''; b.setAttribute('aria-checked', String(k === w)); b.title = y ? y[1] : ''; });
  var to = el(o, '[data-mo-to]'), bar = el(o, '.gctx-bar'), ml = el(o, '[data-mo-mail]'), tm = el(o, '[data-mo-team]');
  bar.hidden = w !== 'text' || (!!no && !no[2]); ml.hidden = w !== 'email' || (!!no && !no[2]); tm.hidden = w !== 'team' || !!no; to.hidden = !(w === 'team' || w === 'portal') || !!no;
  var ws = el(o, '[data-mo-who]'), car = x.claim ? carriers(x) : [], cr = !!x.claim && w === 'email' && !!o.side; if (ws) { ws.hidden = !(x.claim && w === 'email' && car.length); if (cr) ml.hidden = true;
    var oh = '<option value="">Customer: ' + esc(x.name) + '</option>' + car.map(function(z){ return '<option value="' + esc(z.mail) + '">' + esc(z.what + ': ' + (z.name !== z.what ? z.name + ', ' : '') + z.mail) + '</option>'; }).join(''), sl = ws.querySelector('select'); if (sl.__h !== oh) { sl.innerHTML = oh; sl.__h = oh; } if (sl.value !== s(o.side)) sl.value = s(o.side); ws.querySelector('small').textContent = o.side ? 'From claims@. ' + (okIsMine(x) ? 'It goes out when you press Send.' : 'It goes out after the PM\'s OK in Approvals.') : ''; }
  el(o, '.mo-clip').hidden = cr;
  var h = w === 'team' ? '👥 <b>To: the GrayCo team.</b> The customer never sees this.' : x.kind === 'sub' ? 'To: <b>' + esc(x.name) + '</b>, in their portal, on ' + (arr(x.jobs).length > 1 ? '<select data-mo-job aria-label="Job">' + x.jobs.map(function(p){ return '<option value="' + esc(p.id) + '"' + (o.job === p.id ? ' selected' : '') + '>' + esc(jobTag(p)) + '</option>'; }).join('') + '</select>' : esc(jobTag(arr(x.jobs)[0] || {}))) : 'To: <b>' + esc(x.name) + '</b>, in the customer portal';
  if (to.__h !== h) { to.innerHTML = h; to.__h = h; }
  var wn = el(o, '.mo-whynot'); wn.hidden = !no; wn.textContent = no ? no[1] : '';
  if (w === 'email') { var mt = el(o, '[data-mo-mailto]'), sj = el(o, '[data-mo-subj]'); if (D.activeElement !== mt && !o.to.email && x.mail && mt.value !== x.mail) mt.value = x.mail; if (D.activeElement !== sj && !o.d.subj) sj.value = subjFor(o); }
  el(o, '[data-mo="savephone"]').hidden = !(w === 'text' && canSave(x) && !phonesOf(x).length && d10(el(o, '.gctx-to').value).length === 10);
  el(o, '[data-mo="savemail"]').hidden = !(w === 'email' && canSave(x) && !MAILOK.test(x.mail) && MAILOK.test(s(el(o, '[data-mo-mailto]').value)));
  var ta = el(o, '#_jmText'), ph = w === 'team' ? 'Message the team…' : w === 'text' ? 'Text from the GrayCo number…' : w === 'portal' ? 'Message in the portal…' : 'E-mail from your address…'; if (ta.placeholder !== ph) ta.placeholder = ph; ta.maxLength = w === 'text' ? 560 : 4000;
  if (cr) ta.placeholder = 'E-mail to ' + (car.filter(function(z){ return z.mail === o.side; })[0] || { what: 'the carrier' }).what.toLowerCase().replace('tpa', 'the TPA') + '…';
  var sd = el(o, '#_jmSend'), lab = GO[w]; if (sd.textContent !== lab) sd.textContent = lab; sd.disabled = !!no || !!o.ask || (o.wait && w === 'email' && !!o.side) || o.files.some(function(f){ return !f.ref; });
  var fl = o.files.map(function(f, i){ return '<button type="button" data-mo="unfile" data-i="' + i + '" aria-label="Remove ' + esc(f.name) + '">' + (f.ref ? '📎 ' : '⏳ ') + esc(f.name) + ' ✕</button>'; }).join(''), fb = el(o, '.mo-fl'); if (fb.__h !== fl) { fb.innerHTML = fl; fb.__h = fl; }
  var ak = el(o, '.mo-ask'); ak.hidden = !o.ask; if (o.ask && ak.__h !== o.ask) { ak.__h = o.ask; ak.innerHTML = '<b>These words were for the team.</b> Send them to ' + esc(x.name) + ' instead?<div><button type="button" data-mo="ask-keep">Yes, use these words</button><button type="button" data-mo="ask-clear">No, start empty</button><button type="button" data-mo="ask-stay">Stay on Team</button></div>'; } if (!o.ask) ak.__h = '';
}
function setWay(o, k){
  var ta = el(o, '#_jmText'), words = !!s(ta.value) || o.files.length > 0;
  if (o.way === 'team' && k !== 'team' && words) { o.ask = k; paintBox(o); return; }
  o.ask = ''; o.way = k; o.touched = true; o.d.way = k; note(o, ''); paintBox(o); fromSay(o);
}
function fromSay(o){
  var e = el(o, '.gctx-from'), to = d10(el(o, '.gctx-to').value); if (o.way !== 'text') return;
  if (to.length !== 10) { e.textContent = ''; o.fr = ''; return; } if (o.fr === to) return; o.fr = to;
  if (W._gcTexts && W._gcTexts.fromFor) W._gcTexts.fromFor(to).then(function(r){ if (o.fr !== to || !o.ov.isConnected) return; e.textContent = r && r.label ? '📱 ' + r.label : 'From the GrayCo number'; if (r) { e.setAttribute('data-from', s(r.number)); e.setAttribute('data-local', r.local ? '1' : ''); } }, warn);
}
function wire(o){
  var ov = o.ov, x = o.x, ta = el(o, '#_jmText'), to = el(o, '.gctx-to'), bar = el(o, '.gctx-bar');
  var close = function(){ seen(x); if (x.claim) later(function(){ loadN(true); }, 1500); if (OV === ov) OV = null; ov.remove(); try { if (W._gcRefreshAlerts) W._gcRefreshAlerts(); if (W._gcRpMsgDraw) W._gcRpMsgDraw(); } catch (e) {} };
  el(o, '#_jmX').onclick = close; ov.addEventListener('mousedown', function(e){ o.dn = e.target === ov; }); ov.addEventListener('click', function(e){ if (e.target === ov && o.dn !== false) close(); });
  /* the phone keyboard: the box stays above it */
  if (W.visualViewport) { var vv = function(){ if (!ov.isConnected) { W.visualViewport.removeEventListener('resize', vv); return; } var h = Math.round(W.visualViewport.height), bar = D.getElementById('gc-fh-tabs'), br = bar && W.innerWidth <= 760 && getComputedStyle(bar).display !== 'none' ? bar.getBoundingClientRect() : null, up = W.innerHeight - h > 120, low = br && br.height && !up ? Math.round(W.innerHeight - br.top) : Math.max(0, W.innerHeight - h);   /* patch MSGBAR: ends above the bottom bar, or above the keyboard */ ov.style.bottom = low + 'px'; }; W.visualViewport.addEventListener('resize', vv); vv(); }
  /* the number: picked / typed, kept while the thread is closed and opened again */
  var p1 = phonesOf(x)[0]; to.value = o.to.text || (p1 ? tidy(p1.d) : '');
  if (x.kind === 'job') { try { if (W._gcJobPhonePick) W._gcJobPhonePick(bar, x.pid, o.pd = { pid: x.pid, to: to.value, typed: o.d.typed }); } catch (e) { warn(e); } }
  bar.addEventListener('click', function(e){ if (e.target.closest && e.target.closest('.gcjp-n')) later(function(){ o.to.text = to.value; o.d.typed = true; paintBox(o); fromSay(o); }, 0); });
  to.addEventListener('input', function(){ o.to.text = to.value; o.d.typed = true; paintBox(o); fromSay(o); });
  el(o, '.gctx-msg').addEventListener('input', function(){ ta.value = this.value; ta.dispatchEvent(new Event('input', { bubbles: true })); try { ta.focus(); } catch (e) {} });   /* Templates ▾ writes here */
  el(o, '[data-mo-mailto]').value = o.to.email || x.mail; el(o, '[data-mo-mailto]').addEventListener('input', function(){ o.to.email = s(this.value); paintBox(o); });
  el(o, '[data-mo-subj]').value = o.d.subj; el(o, '[data-mo-subj]').addEventListener('input', function(){ o.d.subj = this.value; });
  try { if (W._gcJM && W._gcJM.wire) W._gcJM.wire(ov, x.key); } catch (e) { warn(e); }
  ov.addEventListener('keydown', function(e){ if (o.way !== 'team' && e.target === ta) e.stopImmediatePropagation(); }, true);   /* the @ list is the team's only */
  ta.addEventListener('input', function(){ if (s(ta.value)) { o.touched = true; o.d.way = o.way; } else if (o.ask) { o.ask = ''; paintBox(o); } note(o, ''); });
  el(o, '#_jmSend').onclick = function(){ send(o); };
  el(o, '[data-mo-file]').addEventListener('change', function(){ addFiles(o, this.files); this.value = ''; });
  ov.addEventListener('change', function(e){ if (e.target.hasAttribute && e.target.hasAttribute('data-mo-side')) { o.side = e.target.value; o.touched = true; if (o.side && o.files.length) { o.files.length = 0; note(o, 'Papers for the carrier go from the claim: Documents, Send to carrier.'); } paintBox(o); }   /* patch CLAIMMSGS */ if (e.target.hasAttribute && e.target.hasAttribute('data-mo-job')) o.job = e.target.value; });
  ov.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-mo-way],[data-mo],[data-mo-flt]'); if (!b || !ov.contains(b)) return; var a = b.getAttribute('data-mo');
    if (b.hasAttribute('data-mo-flt')) { o.flt = b.getAttribute('data-mo-flt'); o.jump = true; o.html = ''; if (!s(ta.value) && !o.files.length) { if (o.flt === 'team') { if (!why(o, 'team')) o.way = 'team'; } else if (o.flt) { setSide(o, o.flt); var lw = lastIn(o) || 'email'; if (o.flt !== 'cust' && !o.side) lw = ''; if (lw && !why(o, lw)) o.way = lw; } o.d.way = ''; } paintThread(o); paintBox(o); fromSay(o); return; }
    if (b.hasAttribute('data-mo-way')) { setWay(o, b.getAttribute('data-mo-way')); return; }
    if (a === 'full') { (o.open = o.open || {})[b.getAttribute('data-id')] = 1; repaint(); return; }   /* patch CLAIMMSGS */
    if (a === 'noreply') { noReply(o, b.getAttribute('data-g'), b); return; }
    if (a === 'which') { which(o, b.getAttribute('data-id'), b); return; }
    if (a === 'clip') { el(o, '[data-mo-file]').click(); return; }
    if (a === 'unfile') { o.files.splice(+b.getAttribute('data-i'), 1); paintBox(o); return; }
    if (a === 'answered') { b.disabled = true; W._gcSubHub.api({ action: 's-answered', projectId: o.x.pid }).then(function(r){ if (r && r.ok) { ext(o.x.key).wait = null; repaint(); note(o, 'Marked as answered. No more reminders for it.'); } else { b.disabled = false; note(o, 'That did not save. Try again.'); } }).catch(function(){ b.disabled = false; note(o, 'No signal. Try again.'); }); return; }   /* patch PORTALREPLY */
    if (a === 'more') { o.max = (o.max || 120) + 200; paintThread(o); return; }
    if (a === 'ask-keep' || a === 'ask-clear') { var k = o.ask; if (a === 'ask-clear') { ta.value = ''; o.files.length = 0; ta.dispatchEvent(new Event('input', { bubbles: true })); } o.ask = ''; o.way = k; o.touched = true; o.d.way = k; paintBox(o); fromSay(o); try { ta.focus(); } catch (x1) {} return; }
    if (a === 'ask-stay') { o.ask = ''; paintBox(o); return; }
    if (a === 'savephone' || a === 'savemail') { saveOn(o, a === 'savephone', b); return; }
    if (a === 'play') { b.disabled = true; Promise.resolve(W._gcFileBlob(b.getAttribute('data-ref'))).then(function(bl){ var au = document.createElement('audio'); au.controls = true; au.autoplay = true; au.style.cssText = 'display:block;width:100%;max-width:320px;margin-top:6px'; au.src = URL.createObjectURL(new Blob([bl], { type: 'audio/mpeg' })); b.replaceWith(au); }).catch(function(x3){ b.disabled = false; warn(x3); }); return; }   /* patch CALLTEXTS */
    if (a === 'file') { var r = b.getAttribute('data-ref'), u = b.getAttribute('data-url'); try { if (r && W._gcOpenRef) W._gcOpenRef(r, b.getAttribute('data-name')); else if (u) W.open(u, '_blank', 'noopener'); } catch (x2) { warn(x2); } return; }
    var i = q().filter(function(z){ return z.cid === b.getAttribute('data-cid'); })[0]; if (!i || BUSY[i.cid]) return;
    if (a === 'again') { if (i.unsure || i.cid2) { var n = Object.assign({}, i, { cid: newCid(), unsure: false, cid2: 0 }); i.st = 'gone'; q().push(n); i = n; } i.at = new Date().toISOString(); go(i); }
    else if (a === 'anyway') go(i, { anyway: true }); else if (a === 'at8') go(i, { schedule: '8am' });
    else if (a === 'drop' || a === 'undo') { if (a === 'undo' && i.st !== 'undo') return; i.st = 'gone'; qSave(); if (a === 'undo' && !s(ta.value)) { o.way = o.d.way = i.way; ta.value = i.text; o.d.subj = el(o, '[data-mo-subj]').value = s(i.subject); arr(i.files).forEach(function(f){ o.files.push(f); }); ta.dispatchEvent(new Event('input', { bubbles: true })); } paintBox(o); repaint(); }
  });
  switcher(o);
}
function switcher(o){
  var si = el(o, '#_jmJobSearch'), res = el(o, '#_jmJobResults'); if (!si) return;
  var show = function(){
    var v = low(si.value), l = scopeJobs(list('projects').filter(function(p){ return p && p.id && !p.deleted && p.status !== 'lost'; })).filter(function(p){ return !v || low([p.name, p.address, p.client, p.autoPO || p.poNumber || p.po].join(' ')).indexOf(v) >= 0; }).slice(0, 30);
    res.style.display = l.length ? 'block' : 'none';
    res.innerHTML = l.map(function(p){ var n = unread(p.id); return '<div class="_jmJobOpt" data-pid="' + esc(p.id) + '"><span>' + esc(jobTag(p)) + '</span>' + (n ? '<span class="mo-n">' + n + '</span>' : '') + '</div>'; }).join('');
  };
  si.oninput = show; si.onfocus = show; si.onblur = function(){ later(function(){ res.style.display = 'none'; }, 200); };
  res.addEventListener('mousedown', function(e){ e.preventDefault(); });
  res.addEventListener('click', function(e){ var b = e.target.closest('[data-pid]'), id = b && b.getAttribute('data-pid'); if (!id || id === o.x.pid) return; seen(o.x); o.ov.remove(); W._gcOpenJobMessages(id); });
}
function addFiles(o, fs){
  fs = Array.prototype.slice.call(fs || []); var max = o.way === 'text' ? 3 : 5; if (!fs.length) return; o.touched = true; o.d.way = o.way;
  fs.slice(0, Math.max(0, max - o.files.length)).forEach(function(f){
    if (!/^image\/|pdf$/i.test(f.type) && !/\.(jpe?g|png|heic|webp|pdf)$/i.test(f.name)) { note(o, 'Only photos and PDFs can be attached.'); return; }
    var it = { name: f.name || 'photo.jpg' }; o.files.push(it);
    Promise.resolve(W._gcStoreFile(f, { kind: /^image\//.test(f.type) ? 'photo' : 'doc', pid: o.x.pid, name: it.name })).then(function(m){ if (!m || !m.ref) throw new Error('no file'); it.ref = m.ref; it.type = m.type || f.type; var x = (/\.([a-z0-9]+)$/i.exec(m.ref) || [])[1]; if (x && !new RegExp('\\.' + (/^jpe?g$/i.test(x) ? 'jpe?g' : x) + '$', 'i').test(it.name)) it.name = it.name.replace(/\.[^.]+$/, '') + '.' + x; paintBox(o); },
      function(e){ warn(e); throw e; }).catch(function(){ var k = o.files.indexOf(it); if (k >= 0) o.files.splice(k, 1); note(o, 'That file could not be added. Try it again.'); paintBox(o); });
  });
  if (fs.length > max) note(o, 'Up to ' + max + ' files in one message.'); paintBox(o);
}
/* ── 📤 one tap = one message ── */
function send(o){
  var x = o.x, w = o.way, ta = el(o, '#_jmText'), t = s(ta.value), files = o.files.slice(); if (!t && !files.length && Date.now() - o.sentAt < 900) return; note(o, '');   /* the second tap of a double tap finds the box empty */
  if (o.ask || why(o, w)) { paintBox(o); return; }
  if (files.some(function(f){ return !f.ref; })) { note(o, 'The photo is still loading.'); return; }
  if (!t && !files.length) { note(o, 'Type a message first.'); try { ta.focus(); } catch (e) {} return; }
  if (w === 'email' && x.claim && o.side) { if (!t) { note(o, 'Type a message first.'); return; } sendCarrier(o, t); return; }   /* patch CLAIMMSGS */
  if (w === 'team') {
    var tags = []; try { if (W._gcJM) tags = W._gcJM.tagsFor(t); } catch (e) {}
    var more = {}; if (files.length) more.files = files; if (x.kind === 'lead') more.onLead = x.id;
    o.sentAt = Date.now(); var nm = W._gcJobMsgAdd(x.pid, t || '📎 ' + files.map(function(f){ return f.name; }).join(', '), tags, more); if (files.length) filesUp({ files: files });
    done(o); try { if (W._gcJM) W._gcJM.sent(nm, o.ov); } catch (e) { warn(e); } seen(x); repaint(); return;
  }
  var i = { cid: newCid(), by: myEmail(), key: x.key, way: w, text: t, files: files, pid: x.pid, name: x.name, at: new Date().toISOString(), st: 'wait' };
  if (w === 'text') {
    i.to = d10(el(o, '.gctx-to').value); if (i.to.length !== 10) { note(o, 'Type a 10-digit phone number.'); el(o, '.gctx-to').focus(); return; }
    if (!t) { note(o, 'Type a few words with the photo.'); ta.focus(); return; }
    if (x.kind !== 'job') { i.rec = { kind: { lead: 'lead', cust: 'customer', sub: 'sub', user: '' }[x.kind], id: x.id, name: x.name, address: s(x.rec.address), state: s(x.rec.state) }; i.pid = ''; }   /* as the 💬 Text box on a phone number sends it */
  } else if (w === 'portal') { i.party = partyOf(o); if (x.kind === 'sub') i.pid = s(o.job || (arr(x.jobs)[0] || {}).id); }
  else { i.to = s(el(o, '[data-mo-mailto]').value); i.subject = s(el(o, '[data-mo-subj]').value); if (!MAILOK.test(i.to)) { note(o, 'Check the e-mail address.'); return; } if (!i.subject) { note(o, 'Add a subject.'); el(o, '[data-mo-subj]').focus(); return; } if (!t) { note(o, 'Type a few words with the photo.'); ta.focus(); return; } }
  o.sentAt = Date.now(); q().push(i); if (!qSave() && !online()) note(o, 'This device is full: keep this page open until the message is sent.');
  done(o); if (w === 'email' && !files.length && online()) mailWait(i); else go(i);
}
function done(o){ var ta = el(o, '#_jmText'); ta.value = ''; o.files.length = 0; o.d.subj = ''; o.d.way = o.way; o.touched = true; o.jump = true; ta.dispatchEvent(new Event('input', { bubbles: true })); paintBox(o); repaint(); }
function seen(x){ if (!x.pid) return; try { var a = JSON.parse(localStorage.getItem('gc_job_msg_seen') || '{}'); a[x.pid] = new Date().toISOString(); localStorage.setItem('gc_job_msg_seen', JSON.stringify(a)); if (W._gcApprShared) W._gcApprShared.seen(a); } catch (e) { warn(e); } }
function unread(pid){ var n = 0; try { n = W._gcJobMsgUnread ? W._gcJobMsgUnread(pid) || 0 : 0; } catch (e) {} return n + askN(pid); }
function askN(pid){ if (!runsJobs()) return 0; try { return W._gcUnread ? W._gcUnread(pid).customer || 0 : 0; } catch (e) { return 0; } }

/* ── "Add a phone" / "Add an e-mail": saved on the record, the way the CRM saves it ── */
var SAVED = [];
function canSave(x){ return x.mine && /^(job|lead|cust|sub)$/.test(x.kind) && !(x.kind === 'sub' && !seesAll()); }
function saveOn(o, phone, b){
  var x = o.x, v = phone ? tidy(el(o, '.gctx-to').value) : s(el(o, '[data-mo-mailto]').value), f = x.kind === 'job' ? (phone ? 'clientPhone' : 'clientEmail') : (phone ? 'phone' : 'email'), key = { lead: 'leads', cust: 'customers', sub: 'subs' }[x.kind], now = new Date().toISOString();
  b.disabled = true; var p;
  if (x.kind === 'job') { var c = {}; c[x.pid] = function(z){ z[f] = v; }; p = W._gcSubHub.saveProjects(c, { person: true }); }
  else p = Promise.resolve(W.idbGet ? W.idbGet(key) : null).catch(function(){ return null; }).then(function(dl){
    var scr = key === 'leads' ? leads() : list(key), all = arr(dl).length ? arr(dl) : scr.slice(), hit = false, fix = function(l){ return arr(l).map(function(r){ if (!r || s(r.id) !== x.id) return r; hit = true; var n = Object.assign({}, r); n[f] = v; n.updatedAt = now; n.savedAt = now; return n; }); };
    var next = fix(all); if (!hit) next = next.concat(fix([x.rec])); W.__GC_MANUAL_SAVE__ = true;
    try { if (W.idbSet) W.idbSet(key, next); } catch (e) { warn(e); } try { var st = W['_set' + key[0].toUpperCase() + key.slice(1)]; if (st) st(function(prev){ return Array.isArray(prev) ? fix(prev) : prev; }); } catch (e) { warn(e); }
    try { if (W._supaUpsert) W._supaUpsert(key, next); } catch (e) { warn(e); } later(function(){ W.__GC_MANUAL_SAVE__ = false; }, 1500);
  });
  Promise.resolve(p).then(function(){ SAVED.push({ kind: x.kind, id: x.id, f: f, v: v }); x.rec = Object.assign({}, x.rec); x.rec[f] = v; if (phone) { if (x.kind !== 'job') x.phone = d10(v); } else x.mail = v; b.disabled = false; b.hidden = true; note(o, ''); paintBox(o); var n = el(o, '.mo-note'); n.style.color = '#166534'; n.textContent = '✓ Saved for ' + x.name + '.'; later(function(){ if (/^✓/.test(n.textContent)) n.textContent = ''; n.style.color = ''; }, 3000); },
    function(e){ warn(e); b.disabled = false; note(o, 'Not saved. Try again.'); });
}

/* ── open it ── */
function render(ov, pid){
  if (off()) return false;
  if (ov.__mo && ov.querySelector('.mo-box')) { refresh(ov.__mo); seen(ov.__mo.x); return true; }
  var x = ov.__ctx || ctxOf('job', pid); if (!x) return false;
  /* a PM: his own jobs; another PM's job only when a message there names him */
  if (x.kind === 'job' && !x.mine && !x.claim && pmOnly() && !x.gone && !localMsgs(x).some(function(m){ try { return mineMsg(m) || arr(m.notify).some(function(n){ return (n.e && low(n.e) === myEmail()) || (n.id && n.id === me().id); }) || arr(m.tags).indexOf(me().id) >= 0; } catch (e) { return false; } })) {
    css(); ov.classList.add('mo'); ov.setAttribute('data-gc-pu-own', '1'); ov.innerHTML = '<div class="mo-card" style="height:auto"><div class="mo-hd"><div><b>💬 Job Messages</b><small>This job is not one of yours.</small></div><button type="button" id="_jmX">Close</button></div></div>';
    ov.querySelector('#_jmX').onclick = function(){ ov.remove(); }; ov.addEventListener('click', function(e){ if (e.target === ov) ov.remove(); }); return true;
  }
  var o = shell(ov, x); if (!s(el(o, '#_jmText').value) && !o.files.length) { o.d.way = ''; o.touched = false; pickWay(o); }   /* words kept from before keep the way they were written for */ paintBox(o); paintThread(o); fromSay(o); var t = el(o, '#_jmThread'); t.scrollTop = x.claim ? 0 : t.scrollHeight;
  if (W._gcTexts && W._gcTexts.status) W._gcTexts.status().then(function(st){ o.tx = st; refresh(o); fromSay(o); }, warn);
  load(o); seen(x); return true;
}
function open(kind, id){
  if (kind === 'job') return W._gcOpenJobMessages(id);
  var x = ctxOf(kind, id); if (!x || !x.mine) return null;
  Array.prototype.forEach.call(D.querySelectorAll('#_gcJobMsgOv'), function(z){ z.remove(); });
  var ov = D.createElement('div'); ov.id = '_gcJobMsgOv'; ov.style.cssText = 'position:fixed;inset:0;z-index:100230;display:flex;align-items:center;justify-content:center;padding:14px'; ov.__ctx = x; if (x.pid) ov.setAttribute('data-gctx-pid', x.pid);
  D.body.appendChild(ov); render(ov, x.key); try { if (W._gcJobMsgPull) W._gcJobMsgPull(repaint); } catch (e) {} return ov;
}
/* the messages' own check brought something in (45 s): show it, look at the portal again, send what waits */
function tick(){ flush(); if (!OV || !OV.isConnected || !OV.__mo) return; var o = OV.__mo; refresh(o); if (D.hidden || !o.x.mine || !runsJobs()) return; var E = ext(o.x.key); if (Date.now() - E.at > 40000) { E.at = Date.now(); loadPortal(o); } if (Date.now() - E.cat > (o.x.claim ? 60000 : 240000)) loadComms(o); }

/* ── ＋ New message: ONE person or job ── */
function find(v){
  v = low(v); var dg = v.replace(/\D/g, ''), out = [], jobs = scopeJobs(list('projects').filter(function(p){ return p && p.id && !p.deleted && !p.tombstoned; })), all = seesAll();
  var hit = function(a, ph){ var h = low(a.join(' ')); return v.split(/\s+/).every(function(z){ return h.indexOf(z) >= 0; }) || (dg.length >= 3 && arr(ph).some(function(z){ return d10(z).indexOf(dg) >= 0; })); };
  var add = function(k, id, ic, t, sub, n){ out.push({ k: k, id: s(id), ic: ic, t: s(t), sub: s(sub) }); };
  var jh = jobs.filter(function(p){ var c = custOf(p) || {}; return hit([p.name, p.address, p.client, p.autoPO || p.po, c.name], [p.clientPhone, p.phone, c.phone]); }); jh.slice(0, 8).forEach(function(p){ add('job', p.id, '🏠 Job', jobTag(p), p.client); });
  leads().filter(function(l){ return !l.converted && hit([l.name, l.contactName, (l.contact || {}).name, l.address, l.city], [l.phone, (l.contact || {}).phone, l.smsFrom]) && myLead(l); }).slice(0, 6).forEach(function(l){ add('lead', l.id, '📋 Lead', l.contactName || l.name, l.contactName && l.name !== l.contactName ? l.name : l.address); });
  list('customers').filter(function(c){ return c && c.id && !c.deleted && (all || jobs.some(function(p){ return s(p.customerId) === s(c.id) || (s(c.name) && low(p.client) === low(c.name)); })) && hit([c.name, c.company, c.address], [c.phone, c.mobile, c.cell]); }).slice(0, 6).forEach(function(c){ add('cust', c.id, '👤 Customer', c.name || c.company, c.address); });
  if (runsJobs()) list('subs').filter(function(c){ return c && c.id && !c.deleted && !c.archived && hit([c.company, c.name, c.contact, c.trade, c.address], [c.phone, c.cell]); }).slice(0, 6).forEach(function(c){ add('sub', c.id, '🔨 Sub', c.company || c.name, c.trade); });
  list('users').filter(function(u){ return u && u.id && u.active !== false && low(u.email) !== myEmail() && !/customer|client|\bsub\b|vendor/i.test(s(u.role)) && hit([u.name, u.role], [u.phone, u.cell]); }).slice(0, 6).forEach(function(u){ add('user', u.id, '👷 Employee', u.name, u.role); });
  return out.slice(0, 24);
}
/* a customer: their newest job's thread (every way works there), else their lead's, else the customer alone */
function openPicked(k, id){
  if (k === 'cust') { var c = byId('customers', id) || {}, j = scopeJobs(list('projects').filter(function(p){ return p && p.id && !p.deleted && (s(p.customerId) === s(id) || (s(c.name) && low(p.client) === low(c.name))); })).sort(function(a, b){ return s(b.createdAt || b.updatedAt).localeCompare(s(a.createdAt || a.updatedAt)); })[0]; if (j) return open('job', j.id);
    var ph = d10(c.phone), l = leads().filter(function(z){ return !z.converted && myLead(z) && ((ph.length === 10 && d10(z.phone) === ph) || (s(c.email) && low(z.email) === low(c.email))); })[0]; if (l) return open('lead', l.id); }
  return open(k, id);
}
function pick(){
  css(); var a = D.getElementById('gcmo-new'); if (a) a.remove(); a = D.createElement('div'); a.id = 'gcmo-new'; a.setAttribute('data-gc-keep', '1'); a.setAttribute('data-gc-pu-own', '1'); a.setAttribute('role', 'dialog'); a.setAttribute('aria-label', 'New message');
  a.innerHTML = '<div class="in"><div style="display:flex;align-items:center;gap:8px"><h3>＋ New message</h3><button type="button" class="x">Close</button></div><input type="search" placeholder="Name, phone or address" aria-label="Who is it for? Name, phone or address" autocomplete="off"><div class="l"></div></div>';
  D.body.appendChild(a); var i = a.querySelector('input'), l = a.querySelector('.l'), paint = function(){ var v = s(i.value), r = v.length < 2 ? [] : find(v); l.innerHTML = v.length < 2 ? '<div style="color:#4b5563;padding:8px 2px">Type a customer, job, lead, sub or employee.</div>' : r.length ? r.map(function(x){ return '<button type="button" data-k="' + x.k + '" data-id="' + esc(x.id) + '"><small>' + x.ic + '</small><b>' + esc(x.t) + '</b>' + (x.sub ? '<small>' + esc(x.sub) + '</small>' : '') + '</button>'; }).join('') : '<div style="color:#4b5563;padding:8px 2px">Nobody found.</div>'; };
  i.addEventListener('input', paint); paint(); a.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-k]'); if (b) { a.remove(); openPicked(b.getAttribute('data-k'), b.getAttribute('data-id')); return; } if (e.target === a || (e.target.closest && e.target.closest('.x'))) a.remove(); });
  try { i.focus(); } catch (e) {}
}
var NEWBTN = '<button type="button" class="mo-newbtn" data-mo-new="1" style="background:#166534!important;color:#fff!important">＋ New message</button>';
D.addEventListener('click', function(e){ var t = e.target && e.target.closest && e.target.closest('[data-mo-new],[data-mo-lead]'); if (!t) return; e.preventDefault(); e.stopPropagation(); if (t.hasAttribute('data-mo-lead')) open('lead', t.getAttribute('data-mo-lead')); else { var o = t.closest('[data-mo-pick]'); if (o) o.remove(); pick(); } }, true);
W._gcMsgOne = { on: function(){ return !off(); }, render: render, open: open, pick: pick, tick: tick, find: find, claimBtn: claimBtn, claimOpen: openClaim, claimCount: function(id){ var w = CN.by[s(id)]; return w ? +w.n || 0 : 0; }, claimLoad: loadN, claimWaits: function(){ return Object.keys(CN.by).map(function(k){ return CN.by[k]; }); } /* patch CLAIMSWITCH */, unread: unread, asked: askN, newBtn: function(){ if (off()) return ''; css(); return NEWBTN; }, queue: function(){ return JSON.parse(JSON.stringify(q())); }, saved: function(){ return SAVED.slice(); } };
try { console.log('[GC] 💬 One message box: team, text, portal, e-mail (patch MSGONE) — _gcMsgOne'); } catch (e) {}
})();
