/* netlify/functions/_lib/leadvet.js — LEADVET (owner 12/28: missed calls, Google leads and website requests get ONE text with ONE question; whoever
   texts back is a real person, whoever does not goes to Bad by itself; what they write is on the lead and later in the job's notes; after their
   first answer they get one basic "got your message, will contact you shortly", whatever they wrote).

   FINAL RULE (owner 12/28, 5:27 PM): three doors only (a website request, a Google lead, a missed call), and homes only: "just no commercial or multi
   family lead texts". _lib/homelead.js says who is a home; decide() below is asked before any text, and again before a waiting text goes, before the
   thank-you and before anybody is set to Bad. In doubt nothing goes and people call. An emergency, a claim, a customer, a sub, a supplier and staff
   keep the text they get today (go: 'own') and are never judged by an answer.

   One row per phone in the service-only list gc_lead_vet (gc_lead_inbox_kv): { p: { "<10 digits>": row } }
     row = { leadId, also: [more lead ids], door: 'call' | 'google' | 'website', name, em, at, body, st, sid, heldId, sentAt, okAt, due, repliedAt, how, no, thanksAt, badAt, … }
     st  = sending → card (waits for an OK in Approvals) | held (waits for 9 AM) | waiting (it went) → replied | silent (Bad by itself) | back (a person
           brought it back) | undelivered (call them) | closed | own (today's text went, nothing is judged; one day)
   The row is taken with compare-and-set before anything goes: one first text per phone in 30 days, whatever the doors. When nothing really went
   (data-entry mode, before the start day, a guard) the row is dropped: no mark on the lead and nothing later.
   The same state is on the lead for people: inbox item leadExtra.vet and CRM lead vet. No browser timer: sweep() runs in the 10-minute lead run. */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(x => x != null) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function ms(v){ const t = Date.parse(s(v)); return isFinite(t) ? t : NaN; }

/* ── every text to them, in one place ── */
const T = {
  first: name => 'Hi' + (name ? ' ' + name : '') + ', welcome to GrayCo Construction Services! We got your request. What do you need done, and what is the address? Text us back here so a project manager can call you. Reply STOP to opt out.',
  missed: () => 'Sorry we missed your call! This is GrayCo Construction Services. What do you need done, and what is the address? Text us back here so a project manager can call you. Reply STOP to opt out.',
  thanks: () => 'Thank you! GrayCo got your message and will contact you shortly.'
};
const KEY = 'gc_lead_vet', H = 36e5, DAY = 864e5, ONCE = 30 * DAY, WAIT = 24 * H, QUIET = 72 * H, KEEP = 90 * DAY, POLL = 20;
const SELF = 'by itself', WHY = 'No reply';
const NOTME = /\bwrong (number|person)\b|\bnot me\b|\bthat (was|is)(n'?t| not) me\b|\bi (did ?n'?o?t|never) (call|request|contact|fill|ask)|n[uú]mero equivocado|\bno (fui|soy|era) yo\b/i;
const NOTEXT = /\b(stop|quit) (texting|messaging|contacting|bothering)\b|\b(do ?n'?o?t|never) (text|message|contact) (me|us|this)\b|\btake me off\b|\bremove (me|my number)\b|\bno me (escriba|escriban|mande|manden)\b|\bleave me alone\b/i;

const _D = {
  now: () => Date.now(),
  kvGet: k => require('../bid-inbox.js')._lib.kvGet(k),
  kvCas: (k, f) => require('../bid-inbox.js')._lib.kvCas(k, f),
  inboxCas: f => { const L = require('../bid-inbox.js')._lib; return L.kvCas(L.KV, f); },
  inbox: async () => { const L = require('../bid-inbox.js')._lib; return arr((await L.kvRead(L.KV)).v); },   /* cannot be read = an error, never "no leads" */
  leadsUpdate: f => require('./pmlsa.js')._D.leadsUpdate(f),
  read: keys => require('../portal.js')._core.kvRead(keys, true),
  texts: async () => { const v = (await require('../bid-inbox.js')._lib.kvRead('gc_sms_state')).v; return v && typeof v === 'object' ? v : {}; },   /* STOP and "no texts", the same way */
  sms: () => require('../missed-call.js')._test,
  held: async () => require('./custquiet.js').list(),
  /* the phone company: did our text arrive? */
  status: async sid => {
    const a = s(process.env.TWILIO_ACCOUNT_SID), t = s(process.env.TWILIO_AUTH_TOKEN); if (!a || !t) return null;
    try { const r = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(a) + '/Messages/' + encodeURIComponent(sid) + '.json', { headers: { Authorization: 'Basic ' + Buffer.from(a + ':' + t).toString('base64') } }); return r && r.ok ? await r.json() : null; } catch (e) { return null; } },
  media: url => require('./textin.js')._D.media(url),
  store: (buf, type, name) => require('./textin.js')._D.store(buf, type, name),
  bell: (to, o) => require('./stafftext.js').bell(to, o)
};
function SA(){ return require('./smsalert.js'); }
function TL(){ return require('./textlead.js'); }
function HL(){ return require('./homelead.js'); }
function LO(){ return require('./lsaopen.js'); }
function now(){ return _D.now(); }
function iso(t){ return new Date(t == null ? now() : t).toISOString(); }
function inbId(id){ return s(id).replace(/^LEADIN-/, 'LI-'); }
function crmId(id){ return 'LEADIN-' + s(id).replace(/^(LI-|LEADIN-)/, ''); }
function firstOf(n){ const f = s(n).split(/\s+/)[0]; return !f || /\d|@/.test(f) || /^(unknown|customer|lead|google|caller|texter|new|website|missed|wireless|anonymous|potential|the|mr|mrs|ms|dr)\b/i.test(f) || f.length > 20 ? '' : f; }

/* ── the rows ── */
function load(v){ v = obj(v); v.p = obj(v.p); return v; }
async function rows(){ return load(await _D.kvGet(KEY)).p; }
function alive(r){ return !!r && r.st !== 'closed' && now() - ms(r.at) < (r.st === 'own' ? DAY : ONCE); }
async function rowOf(ph){ const r = (await rows())[phone10(ph)]; return alive(r) && r.st !== 'own' ? r : null; }

/* ── who gets it ── */
/* our own numbers: the office line, the text number, the local numbers */
async function isOurs(ph){
  ph = phone10(ph); if (ph.length !== 10) return false; const env = k => s(process.env[k]);
  try { if (ph === require('./callorder.js').companyPhone()) return true; } catch (e) {}
  if (ph === phone10(env('TWILIO_FROM'))) return true;
  try { const S = require('./sms.js'), set = S.settings(await _D.kvGet(S.SETTINGS_KEY)); if (require('./smsroute.js').numbers(set, env).some(x => phone10(x.number) === ph)) return true; } catch (e) {}
  try { const l = await require('./localnums.js').make({ env, kvGet: _D.kvGet, kvCas: _D.kvCas }).load(); if (require('./localnums.js').byNumber(l, ph)) return true; } catch (e) {}
  return false;
}
/* everything on file about this phone and this lead, read now (never a copy of a minute ago: an Admin's "Commercial" counts at once) */
async function onFile(ph, ids, leads){
  const D = await _D.read(['projects', 'customers', 'leads', 'subs', 'vendors', 'users', 'gc_deleted_projects', require('./automations.js').KEY]), NC = require('./nocommtext.js'); if (Array.isArray(leads)) D.leads = leads; D.inbox = await _D.inbox(); ids = arr(ids).map(inbId).filter(Boolean);
  const mine = x => !!x && (ids.indexOf(inbId(x.id)) >= 0 || (s(x.inboxId) && ids.indexOf(inbId(x.inboxId)) >= 0) || (ph && NC.phonesOf(x).indexOf(ph) >= 0));
  return { D, recs: arr(D.inbox).concat(arr(D.leads)).filter(mine) };
}
/* '' = a home as far as anybody knows · else 'commercial' | 'multi-family' */
async function notHomeNow(ph, ids, words, leads){
  const f = await onFile(ph, ids, leads), H = HL(); for (const w of [].concat(words || [])) { const k = H.inWords(w); if (k) return k; }
  for (const x of f.recs) { const k = H.notHome(x); if (k) return k; }
  return require('./nocommtext.js').isCommercialBidNumberIn(ph, f.D) ? H.COMM : '';
}
/* '' = they may be texted: no STOP, no "no texts" on file, the switch is on. Read now; a list that cannot be read is an error (then nothing goes) */
async function barred(ph, D, card){
  const A = require('./automations.js'), st = await _D.texts(); D = D || await _D.read(['projects', 'customers', 'leads', A.KEY]);
  if (obj(st.optout)[ph]) return 'texted STOP'; if (require('./smsconsent.js').statusFor(D, ph, obj(st.consent)) === 'no') return 'declined texts';
  return card || A.valueOf(D[A.KEY], 'lead_qualify_text') ? '' : 'the first text is switched off in ⚡ Automations';
}
/* o = { ph, door, leadId, rec, name, said, em, current } → { go: 'vet' (the first text) | 'own' (today's text, nothing is judged) | 'no', why, kind } */
async function decide(o){
  o = o || {}; const ph = phone10(o.ph), H = HL(), no = (why, kind) => ({ go: 'no', why, kind: kind || '' }); if (ph.length !== 10) return no('no cell');
  if (await isOurs(ph)) return no('our own number', 'ours');
  let f = null; try { f = await onFile(ph, [o.leadId]); } catch (e) { return o.em && !H.nameIs(o.name) && !H.inWords(o.said) && !H.notHome(o.rec) ? { go: 'own', why: 'an emergency' } : no('could not check who they are'); }
  const id = inbId(o.leadId), rec = o.rec || arr(f.D.inbox).find(x => s(x.id) === id) || null;
  let k = H.nameIs(o.name) || H.inWords(o.said) || (rec ? H.notHome(rec) : ''); if (!k) try { k = await notHomeNow(ph, [o.leadId], [], arr(f.D.leads)); } catch (e) { return no('could not check who they are'); }
  if (k) return no(k === H.COMM ? 'commercial / bid contact' : 'multi-family', k);
  if (o.door !== 'call' && H.doorOf(rec) !== o.door) return no('not a website, Google or missed-call lead', 'door');
  const own = why => ({ go: 'own', why });
  if (o.em || (rec && (rec.emergency || obj(rec.leadExtra).emergency))) return own('an emergency'); if (H.claimWords(o.said) || (rec && H.claim(rec))) return own('an insurance claim');
  if (o.current || (rec && obj(rec.leadExtra).existingCustomer)) return own('a customer already');
  let who = null; try { who = require('./sms.js').match(f.D, ph); } catch (e) {} if (who && who.kind !== 'lead') return own(who.kind === 'sub' ? 'a sub or supplier' : 'a customer already');
  if (arr(f.D.users).some(u => [u.phone, u.cell, u.mobile].map(phone10).indexOf(ph) >= 0)) return own('one of us');
  try { const w = await barred(ph, f.D); if (w) return no(w); } catch (e) { return no('could not check if they want texts'); }
  return { go: 'vet', why: '' };
}
/* today's text went (an emergency, a claim): no second first text by another door the same day */
async function markOwn(ph, leadId, door){ await cas(ph, r => alive(r) ? undefined : { leadId: leadId ? inbId(leadId) : '', door: s(door), at: iso(), st: 'own' }); }
async function hadOwn(ph){ const r = (await rows())[phone10(ph)]; return !!(r && r.st === 'own' && alive(r)); }
/* fn(row | null) → the new row · null = drop it · undefined = nothing to write. Answers the row as written (null when nothing was). */
async function cas(ph, fn){
  ph = phone10(ph); let out = null;
  await _D.kvCas(KEY, v => { const st = load(v), r = st.p[ph] ? JSON.parse(JSON.stringify(st.p[ph])) : null, n = fn(r); out = null; if (n === undefined) return undefined; if (n) { st.p[ph] = n; out = n; } else delete st.p[ph]; return st; });
  return out;
}

/* ── the lead: what people see ── */
function vetOf(r){
  if (!r || r.st === 'sending' || r.st === 'own') return null; const o = { st: r.st === 'closed' ? (r.repliedAt ? 'replied' : '') : r.st, door: s(r.door) }; if (!o.st) return null;
  ['sentAt', 'okAt', 'due', 'repliedAt', 'how', 'no', 'why', 'badAt', 'backBy', 'backAt', 'talkedAt'].forEach(k => { if (s(r[k])) o[k] = r[k]; }); if (r.em) o.em = true; if (r.vm) o.vm = true; if (s(r.kept)) o.kept = s(r.kept); return o;
}
function idsOf(r){ return Array.from(new Set([s(r.leadId)].concat(arr(r.also).map(s)).filter(Boolean).map(inbId))); }
const isCrmOf = (l, ids) => ids.indexOf(s(l.inboxId)) >= 0 || ids.indexOf(inbId(l.id)) >= 0;
function same(a, b){ return JSON.stringify(a || null) === JSON.stringify(b || null); }
function act(l, id, text, at){ l.activity = arr(l.activity).concat([{ id: 'VET_' + id, at, by: 'GrayCo (automatic)', type: 'note', text }]).slice(-200); }
/* what they wrote fills only empty boxes on the CRM lead (the inbox item is filled by textlead.js) */
function crmFill(l, x){
  let ch = false; const c = obj(x.contact), put = (k, v) => { if (s(v) && !s(l[k])) { l[k] = s(v); ch = true; } };
  ['address', 'city', 'state', 'zip'].forEach(k => put(k, x[k])); put('email', c.email);
  if (s(c.name) && !TL().placeholderName(c.name, phone10(c.phone)) && (TL().placeholderName(l.name, phone10(l.phone)) || /^new caller\b/i.test(s(l.name)))) { l.name = s(c.name); ch = true; }
  return ch;
}
async function show(r, o){
  o = o || {}; const ids = idsOf(r), v = vetOf(r); if (!ids.length) return false; let items = [];
  await _D.inboxCas(l => { l = arr(l); let ch = false; items = l.filter(x => ids.indexOf(s(x.id)) >= 0); items.forEach(x => { if (same(obj(x.leadExtra).vet, v)) return; x.leadExtra = Object.assign({}, obj(x.leadExtra), { vet: v }); x.rev = (+x.rev || 1) + 1; x.updatedAt = iso(); ch = true; }); return ch ? l : undefined; });
  try { await _D.leadsUpdate(l => { if (!isCrmOf(l, ids)) return null; const x = items.find(y => isCrmOf(l, [s(y.id)])), y = Object.assign({}, l), f = o.fill && x ? crmFill(y, x) : false, d = o.docs ? addDocs(y, o.docs) : false; if (same(l.vet, v) && !f && !d) return null;
    y.vet = v; if (o.note) act(y, o.note[0], o.note[1], iso()); y.updatedAt = iso(); return { rec: y, info: 1 }; }); } catch (e) {}
  return true;
}
function addDocs(l, files){ const had = arr(l.docs), add = arr(files).filter(f => s(f.ref) && !had.some(d => s(d.ref) === s(f.ref))); if (!add.length) return false; l.docs = had.concat(add.map(f => ({ ref: f.ref, name: s(f.name), type: s(f.type), size: f.size || 0, hash: s(f.hash), kind: 'other', addedBy: 'Customer (text)', addedAt: iso(), via: 'text' }))); return true; }

/* ── the first text ──
   o = { ph, door, leadId, name, said, body, d: decide()'s answer when it was asked already, send: body => the send's answer } → { sent } | { held } | { january } | { skipped } | { undelivered } */
async function first(o){
  const ph = phone10(o.ph); if (ph.length !== 10) return { skipped: 'no cell' }; const d = o.d || await decide(o); if (d.go !== 'vet') return { skipped: d.why };
  const body = s(o.body) || (o.door === 'call' ? T.missed() : T.first(firstOf(o.name))), at = iso(), id = s(o.leadId) ? inbId(o.leadId) : ''; let mine = false, had = null;
  await cas(ph, r => {
    mine = false; had = r;
    if (alive(r) && !(r.st === 'card' && o.door === 'call')) {   /* they had their one text (or it is on its way): the new lead shows the same state */
      if (!id || idsOf(r).indexOf(id) >= 0) return undefined; if (s(r.leadId)) r.also = arr(r.also).concat([id]).slice(-6); else r.leadId = id; had = r; return r; }
    mine = true; const n = { leadId: id || (alive(r) ? s(r.leadId) : ''), door: s(o.door), name: clip(o.name, 60), at, body, st: 'sending' }; if (alive(r) && arr(r.also).length) n.also = r.also; return n;
  });
  if (!mine) { if (id && had) { if (had.st === 'silent') await again(ph, 'form'); else if (had.st !== 'own') await show(had); } return { skipped: 'already texted', st: had && had.st }; }
  let r = null; try { r = await require('./custquiet.js').run('customer', () => o.send(body), { answer: true, vet: 1 }); } catch (e) { r = { ok: false, why: s(e && e.message) }; }
  return Object.assign({}, r || {}, await settle(ph, at, r));
}
function kindOf(r){
  if (!r) return 'none'; if (r.january) return 'card'; if (r.held) return 'held'; if (r.ok && s(r.sid)) return 'waiting'; if (!r.ok && +r.code === 21610) return 'stop'; if (!r.ok && r.code) return 'undelivered'; if (/unreachable/i.test(s(r.why))) return 'lost'; return 'none';
}
async function settle(ph, at, r){
  const k = kindOf(r);
  const row = await cas(ph, x => { if (!x || (at && x.at !== at)) return undefined; const was = x.st;
    if (k === 'none') return was === 'sending' || was === 'card' ? null : undefined;
    if (k === 'held') x.heldId = s(r.held.id); if (k === 'waiting') { x.sid = s(r.sid); x.sentAt = iso(); }
    if (was !== 'sending' && was !== 'card') return x;   /* they were quicker than we are */
    x.st = k === 'lost' ? 'closed' : k === 'stop' ? 'undelivered' : k; if (k === 'stop') x.no = 'stop'; if (k === 'undelivered') x.why = 'code ' + s(r.code); return x; });
  if (row && s(row.leadId)) { await show(row); if (k === 'waiting') await logOut(row, ph); }
  if (row && row.st === 'undelivered') await tell(row, 'undelivered');
  return k === 'waiting' ? { sent: true } : k === 'held' ? { heldTill: s(r.held.releaseAt) } : k === 'card' ? { card: true } : k === 'none' || k === 'lost' ? { nothing: true } : { undelivered: true };
}
async function logOut(row, ph, thanks){ try { await TL().onOutbound({ ph, leadId: inbId(row.leadId), text: thanks ? T.thanks() : s(row.body), who: 'automatic text', id: (thanks ? 'vet2_' : 'vet1_') + phone10(ph) + '_' + s(row.at), at: iso() }); } catch (e) {} }
/* a missed call: the text goes first, the lead is made after it */
async function attach(ph, leadId){
  const id = inbId(leadId); if (!id) return; let fresh = false;
  const row = await cas(ph, r => { fresh = false; if (!alive(r) || r.st === 'own' || idsOf(r).indexOf(id) >= 0) return undefined; if (s(r.leadId)) r.also = arr(r.also).concat([id]).slice(-6); else { r.leadId = id; fresh = true; } return r; });
  if (row) { await show(row); if (fresh && row.sid) await logOut(row, ph); if (fresh && row.st === 'undelivered') await tell(row, 'undelivered'); }
}

/* ── a text that waited for 9 AM went out (cust-release.js) / an approved January card went out (portal.js) ── */
async function onReleased(item, sid){
  const m = obj(item && item.meta), ph = phone10(item && item.to); if (!m.vet || ph.length !== 10) return;
  if (+m.vet === 2) { const r = await rowOf(ph); if (r) await logOut(r, ph, true); return; }
  const row = await cas(ph, r => { if (!r || !(r.st === 'held' || onlyCalled(r)) || s(r.heldId) !== s(item.id)) return undefined; if (r.st === 'held') r.st = 'waiting'; r.sid = s(sid); r.sentAt = iso(); return r; });
  if (row) { await show(row); await logOut(row, ph); }
}
/* they called while our text waited, and nobody has their words yet: a real person, and the one text still goes at 9 AM */
function onlyCalled(r){ return r.st === 'replied' && r.how === 'call' && !r.wrote && !s(r.sid) && !s(r.talkedAt); }
/* the last question before a waiting text goes: '' = still true */
async function stale(item){
  const m = obj(item && item.meta), r = (await rows())[phone10(item && item.to)]; if (!r) return 'the lead is gone';
  if (+m.vet !== 2 && r.st !== 'held' && !onlyCalled(r)) return 'they wrote or called already'; if (+m.vet === 2 && await staffSince(phone10(item.to), r.repliedAt)) return 'somebody wrote to them already';
  return whyNot(phone10(item.to), r);
}
/* a waiting text: is it still a home's, and nobody's emergency or claim by now? */
async function whyNot(ph, r, card){ try { const k = await notHomeNow(ph, idsOf(r)); return k ? 'the lead is ' + k : await barred(ph, null, card); } catch (e) { return 'could not check who they are'; } }
async function cardAsk(ph){ ph = phone10(ph); const r = (await rows())[ph]; if (r && alive(r) && r.st === 'card') { const w = await whyNot(ph, r, true); if (w) return 'Not sent: ' + w + '. No automatic text goes to them.'; } return r && alive(r) && r.st !== 'card' ? 'Not needed any more: ' + (/^(replied|back|silent)$/.test(r.st) ? 'they wrote or called already' : 'they have their first text') + '.' : ''; }
async function cardSent(ph, r){ const x = await rowOf(ph); if (x && x.st === 'card') await settle(ph, x.at, r); }

/* ── they wrote ── */
async function staffSince(ph, at, st0){ let st = st0; if (!st) { try { st = await _D.sms().stateGet(); } catch (e) { st = {}; } } const l = obj(obj(st.lastOut)[ph]); return ms(l.at) > ms(at) && !/automatic|auto/i.test(s(l.name || l.email)); }
function urgentIn(t){ try { return !!require('./smsroute.js').topics(t).emergency; } catch (e) { return false; } }
/* o = { ph, body, at, id, media: [{ url, type }], st0, help, stop } → null (not one of these) | { handled, … }: handled = nothing else answers it */
async function inbound(o){
  const ph = phone10(o.ph), r0 = await rowOf(ph); if (!r0) return null;
  const at = s(o.at) || iso(), body = s(o.body), noText = !o.stop && NOTEXT.test(body), no = o.stop || noText ? 'stop' : NOTME.test(body) ? 'wrong' : '', em = !!r0.em || urgentIn(body);
  const id = s(r0.leadId), over = !!id && ((await SA().pmTextSent(id)) || await staffSince(ph, r0.at, o.st0) || !!(await jobOf(id))), quiet = !em && !over && !(ms(r0.repliedAt) && now() - ms(r0.repliedAt) > QUIET);
  let was = '', thank = false, firstTime = false; const media = arr(o.media).filter(m => s(m.url)).slice(0, 10);
  const row = await cas(ph, r => { if (!alive(r)) return undefined; was = r.st; firstTime = r.st !== 'replied'; thank = false;
    r.st = 'replied'; r.wrote = true; if (!r.repliedAt || firstTime) { r.repliedAt = at; r.how = 'text'; } if (no) r.no = no;
    r.todo = arr(r.todo).filter(t => s(t.id) !== s(o.id)).concat([Object.assign({ id: s(o.id), at, body }, media.length ? { media } : {})]).slice(-50);   /* kept here first; it leaves only when it is on the lead */
    if (quiet && !no && !o.help && !o.stop && !s(r.thanksAt)) { r.thanksAt = at; thank = true; } return r; });
  if (!row) return null;
  if (noText) { try { await _D.sms().stateCas(st => { st.optout = obj(st.optout); if (st.optout[ph]) return undefined; st.optout[ph] = at; return true; }); } catch (e) {} }
  const docs = await flush(ph);
  if (was === 'silent') await restore(row, null, at);
  await show(row, { fill: true, docs, note: firstTime ? ['R_' + at, (no ? 'They texted back, probably not a lead: "' : 'They texted back (real person): "') + clip(body || (media.length ? 'picture' : ''), 300) + '"'] : null });
  let sent = null; if (thank) sent = await thanks(ph, row, body);
  if (firstTime && !o.stop) await tell(row, no ? 'no' : 'replied', body);
  return { handled: quiet || !!o.stop || !!o.help, replied: true, lead: inbId(row.leadId), name: s(row.name), no, sent, em };
}
async function thanks(ph, row, body){
  try { const k = await notHomeNow(ph, idsOf(row), [body]); if (k) { await cas(ph, r => { if (!r) return undefined; r.kept = k; delete r.thanksAt; return r; }); return { skipped: k }; }
    if (await barred(ph)) return { skipped: 'no texts wanted' };
    const r = await require('./custquiet.js').run('customer', () => SA().sendC(ph, T.thanks(), 'customer', { kind: 'customer', leadId: inbId(row.leadId) }), { answer: true, vet: 2 });
    if (kindOf(r) === 'waiting') await logOut(row, ph, true); return { ok: !!(r && r.ok), held: r && r.held ? s(r.held.releaseAt) : undefined }; } catch (e) { return { ok: false }; }
}
/* the words and the pictures → the lead. What cannot be saved now stays in the row; the next run tries again. */
async function flush(ph){
  const r0 = (await rows())[ph], docs = [], todo = arr(r0 && r0.todo); if (!r0 || !todo.length || !s(r0.leadId)) return docs;
  for (const t of todo) {
    const got = [], open = []; for (const m of arr(t.media)) { if (m.f) { got.push(m.f); continue; } let f = null;
      try { const d = await _D.media(m.url); if (d && d.ok) { const type = s(d.type) || s(m.type) || 'image/jpeg', name = 'Text ' + s(t.at).slice(0, 10) + ' ' + s(t.id).slice(-4) + '-' + (arr(t.media).indexOf(m) + 1) + '.' + ((/\/(png|gif|pdf|webp|heic|mp4)/.exec(type) || [])[1] || 'jpg'), x = await _D.store(d.buf, type, name); if (x && s(x.ref)) f = { ref: s(x.ref), name, type, size: d.buf.length, hash: s(x.hash) }; } } catch (e) { f = null; }
      if (f) { got.push(f); m.f = f; } else open.push(m); }
    let ok = false; try { const w = await TL().onInbound({ leadId: inbId(r0.leadId), ph, body: t.body, at: t.at, id: t.id, qual: true, media: got }); ok = !!(w && w.ok); } catch (e) { ok = false; }
    if (ok) docs.push.apply(docs, got);
    const late = now() - ms(t.at) > 3 * DAY;
    await cas(ph, r => { if (!r || !arr(r.todo).length) return undefined; r.todo = arr(r.todo).map(z => s(z.id) !== s(t.id) ? z : ok && (!open.length || late) ? null : Object.assign({}, z, { media: arr(t.media) })).filter(Boolean); if (!r.todo.length) delete r.todo; return r; });
  }
  return docs;
}
/* they called (again), or filled a form again */
async function again(ph, how){
  ph = phone10(ph); let was = ''; const at = iso();
  const row = await cas(ph, r => { was = ''; if (!alive(r) || /^(replied|sending|own)$/.test(r.st)) return undefined; if (how === 'call' && r.door === 'call' && r.st !== 'silent' && now() - ms(r.at) < H / 2) return undefined;   /* dialing twice in a row is one call */
    was = r.st; r.st = 'replied'; r.repliedAt = at; r.how = how; return r; });
  if (!row) return null; if (was === 'silent') await restore(row, null, at);
  await show(row, { note: ['C_' + at, how === 'call' ? 'They called again (real person).' : 'They sent a request again (real person).'] }); await tell(row, 'replied', how === 'call' ? 'They called again' : 'They sent a request again'); return row;
}
/* somebody talked with them on the phone */
async function talked(ph){
  ph = phone10(ph); if (ph.length !== 10) return null; let was = ''; const row = await cas(ph, r => { if (!alive(r) || r.st === 'own' || s(r.talkedAt)) return undefined; was = r.st; r.talkedAt = iso(); if (r.st === 'silent') { r.st = 'replied'; r.how = 'call'; r.repliedAt = r.talkedAt; } return r; });
  if (row && was === 'silent') await restore(row, null, row.talkedAt); if (row) await show(row); return row;
}
/* they left a voicemail: they told us what they need. Our text still goes; no answer to it is never Bad */
async function voicemail(ph){ ph = phone10(ph); if (ph.length !== 10) return null; const row = await cas(ph, r => { if (!alive(r) || r.st === 'own' || r.vm) return undefined; r.vm = true; return r; }); if (row) await show(row); return row; }
/* a bare "yes" answers our question (it is not a "start texting me again") */
async function answersYes(ph, body){ if (!/^\W*yes\W*$/i.test(s(body))) return false; if (!(await rowOf(ph))) return false; try { return !obj((await _D.sms().stateGet()).optout)[phone10(ph)]; } catch (e) { return false; } }

/* ── the bell in the CRM (never a text to staff): the person who has the lead, else the admins ── */
async function tell(row, kind, words){
  try {
    const id = inbId(row.leadId); if (!id) return; const x = (await _D.inbox()).find(y => s(y.id) === id) || {}, PL = require('./pmlsa.js'), c = await PL.ctx(), pm = low(x.pmEmail || x.estimatorEmail), to = pm ? [pm] : Object.keys(c.admin), nm = clip(s(obj(x.contact).name) || s(x.title) || s(row.name) || 'New caller', 50);
    if (to.length) await _D.bell(to, { kind: 'a_lead', key: 'vet:' + kind + ':' + id, title: kind === 'undelivered' ? 'Call them, our text did not arrive: ' + nm : (kind === 'no' ? 'Texted back, probably not a lead: ' : 'Replied, real person: ') + nm, body: clip(words, 200), link: (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/#leads&lead=' + encodeURIComponent(crmId(id)) });
  } catch (e) {}
}

/* ── nobody answered: Bad, by itself, and back ── */
const FIELDS = ['lsaCheck', 'lsaReason', 'lsaReasonBy', 'lsaReasonAt', 'lsaDecidedBy', 'lsaDecidedAt', 'lsaVia', 'lostReason', 'lostAt', 'stage', 'stageChangedAt', 'status', 'lwAns'];
function isG(x){ try { return SA()._r.isLsaLead(x, {}); } catch (e) { return false; } }
function badRec(x, at, crm){
  const was = {}; FIELDS.forEach(k => { was[k] = x[k] === undefined ? null : x[k]; }); was.ex = s(obj(x.leadExtra).lsaCheck);
  const y = Object.assign({}, x, { vetBad: { at, by: SELF, why: WHY, was }, lostReason: WHY + ' (' + SELF + ')', rev: (+x.rev || 1) + 1, updatedAt: at });
  if (isG(x)) { Object.assign(y, { lsaCheck: 'bad', lsaReason: WHY, lsaReasonBy: SELF, lsaReasonAt: at, lsaDecidedBy: SELF, lsaDecidedAt: at }); y.leadExtra = Object.assign({}, obj(x.leadExtra), { lsaCheck: 'bad' }); }
  else y.lwAns = { v: 'bad', by: SELF, byEmail: '', at, why: WHY };
  if (crm) Object.assign(y, { stage: 'Lost', status: 'lost', lostAt: at, stageChangedAt: at }); return y;
}
/* brought back = that time is in vetBadWas: also when an open screen still carries the mark */
function isBad(x){ const at = s(obj(obj(x).vetBad).at); return !!at && !arr(x.vetBadWas).some(w => s(obj(w).at) === at); }
function backRec(x, at){
  const w = obj(obj(x.vetBad).was), y = Object.assign({}, x); FIELDS.forEach(k => { if (w[k] != null) y[k] = w[k]; else if (y[k] !== undefined) y[k] = null; });   /* null, not taken out: an open screen never puts the old value back */
  y.leadExtra = Object.assign({}, obj(x.leadExtra)); if (s(w.ex)) y.leadExtra.lsaCheck = w.ex; else if (y.leadExtra.lsaCheck !== undefined) y.leadExtra.lsaCheck = '';
  y.vetBadWas = arr(x.vetBadWas).concat([{ at: s(x.vetBad.at), undoneAt: at }]).slice(-10); y.vetBad = null; y.rev = (+x.rev || 1) + 1; y.updatedAt = at; return y;
}
async function setBad(row, at){
  const ids = idsOf(row), v = vetOf(row); let n = 0;
  await _D.inboxCas(l => { l = arr(l); n = 0; l.forEach((x, i) => { if (ids.indexOf(s(x.id)) < 0 || isBad(x) || person(x)) return; const y = badRec(x, at, false); y.leadExtra = Object.assign({}, obj(y.leadExtra), { vet: v }); y.notes = arr(x.notes).concat(['No reply to our text in 24 hours: set to Bad by itself. It comes back when they write or call.']).slice(-400); l[i] = y; n++; }); return n ? l : undefined; });
  try { await _D.leadsUpdate(l => { if (!isCrmOf(l, ids) || isBad(l) || person(l) || s(l.pid)) return null; const y = badRec(l, at, true); y.vet = v; act(y, 'B_' + at, 'No reply to our text in 24 hours: set to Bad by itself. It comes back when they write or call.', at); return { rec: y, info: 1 }; }); } catch (e) {}
  for (const id of ids) { try { await LO().closeFor(id, 'no reply to our text', SELF); } catch (e) {} }
}
async function restore(row, who, at){
  const ids = idsOf(row), by = s(obj(who).name); let n = 0;
  await _D.inboxCas(l => { l = arr(l); n = 0; l.forEach((x, i) => { if (ids.indexOf(s(x.id)) < 0 || !isBad(x)) return; const y = backRec(x, at); y.leadExtra.vet = vetOf(row); y.notes = arr(x.notes).concat(['Back on the list' + (by ? ' (' + by + ')' : ': they answered') + '.']).slice(-400); l[i] = y; n++; }); return n ? l : undefined; });
  try { await _D.leadsUpdate(l => { if (!isCrmOf(l, ids) || !isBad(l)) return null; const y = backRec(l, at); y.vet = vetOf(row); act(y, 'U_' + at, 'Back on the list' + (by ? ' (' + by + ')' : ': they answered') + '.', at); return { rec: y, info: 1 }; }); } catch (e) {}
  for (const id of ids) { try { await LO().reopen(id); } catch (e) {} }
  return n;
}
/* "Bring back" on the lead: a person says it is one; it never goes to Bad by itself again */
async function bringBack(leadId, who){
  const id = inbId(leadId), at = iso(), all = await rows(), ph = Object.keys(all).find(k => idsOf(all[k]).indexOf(id) >= 0); let row = null;
  if (ph) row = await cas(ph, r => { if (!r || !/^(silent|closed)$/.test(r.st)) return undefined; r.st = 'back'; r.backBy = s(obj(who).name) || low(obj(who).email); r.backAt = at; return r; });
  if (!row) { const x = (await _D.inbox()).find(y => s(y.id) === id); if (!x || !isBad(x)) return ph && all[ph].st !== 'silent' ? { ok: true, already: true, leadId: id } : { ok: false, error: 'This lead is not under Bad for "No reply".' }; row = { leadId: id, st: 'back', door: s(obj(obj(x.leadExtra).vet).door), backBy: s(obj(who).name) || low(obj(who).email), backAt: at }; }
  await restore(row, who, at); await show(row); return { ok: true, leadId: id, at };
}

/* ── is somebody on it already? then it is never Bad by itself ── */
const DONE = /won|convert|job|contact|appoint|propos|estimat|negotiat|qualif|schedul|inspect/i;
/* a person decided it, or it closed another way */
function person(x){ x = obj(x); const c = low(x.lsaCheck || obj(x.leadExtra).lsaCheck); return /^(good|pm_good|bad|pm_bad)$/.test(c) || !!s(obj(x.lwAns).at) || !!s(obj(x.lwMade).at) || !!s(obj(x.lwGood).at) || !!s(obj(x.lwNot).at); }
function busy(x){
  x = obj(x); const ex = obj(x.leadExtra), any = k => s(x[k]) || s(ex[k]); if (!Object.keys(x).length) return '';
  if (person(x)) return 'a person marked it'; if (LO().given(x) || s(obj(x.sentToPm).at)) return 'somebody has it';
  if (x.emergency || ex.emergency || /emergency/i.test(any('urgency'))) return 'an emergency';
  if (any('claimNumber') || x.isInsurance || ex.isInsurance || ex.insuranceClaim || any('carrier') || any('carrierInternal') || /insur|claim|adjust/i.test([x.type, x.leadKind, ex.leadType].map(s).join(' '))) return 'an insurance claim';
  { const k = HL().notHome(x); if (k) return k; } if (s(x.bidDue)) return 'commercial'; if (HL().claim(x)) return 'an insurance claim'; if (ex.existingCustomer || s(x.customerPid)) return 'a customer already';
  if (arr(ex.callRecs).some(z => z && z.kind === 'voicemail' && !(+z.dur < 3)) || /voice.?mail/i.test(s(ex.lsaCallOutcome))) return 'they left a voicemail';
  if (any('pid') || x.converted || any('apptDate') || any('contactedAt') || any('lastContact') || any('lastCallAt') || any('noAnswerAt') || ex.copiedTo || DONE.test(s(x.stage))) return 'somebody is on it';
  if (/answered|connected|completed/i.test(any('lastCallOutcome')) || /answer|connect|complete/i.test(s(ex.lsaCallOutcome)) && !/no.?answer/i.test(s(ex.lsaCallOutcome))) return 'somebody talked with them';
  if (x.archived || x.dismissed || x.deleted || s(x.mergedInto) || /^(dismissed|merged|converted|archived|closed|dead|spam|won|lost)$/i.test(s(x.status)) || /^(lost|dead|declined)$/i.test(s(x.stage))) return 'closed';
  return '';
}
async function jobOf(id){ try { const x = (await _D.inbox()).find(y => s(y.id) === inbId(id)); return x ? s(obj(x.leadExtra).copiedTo) : ''; } catch (e) { return ''; } }
/* 24 hours after it arrived; on a weekend not before Monday 9 AM (Memphis time) */
function dueOf(t){ const CQ = require('./custquiet.js'); let d = t + WAIT; for (let i = 0; i < 80; i++) { const p = CQ.parts(d), wd = new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay(); if (!(wd === 0 || wd === 6 || (wd === 1 && p.h < 9))) break; d = Math.floor(d / H) * H + H; } return d; }

/* ── the 10-minute run (bid-inbox.js releaseHolds) ── */
async function sweep(crm){
  const all = await rows(), keys = Object.keys(all), out = { rows: keys.length, bad: 0, arrived: 0, failed: 0 }; if (!keys.length) return out; const t = now();
  for (const ph of keys.filter(k => arr(all[k].todo).length).slice(0, 10)) { const d = await flush(ph), r = await rowOf(ph); if (r && d.length) await show(r, { fill: true, docs: d }); }
  /* a send that stopped half way: unknown = nobody is judged by it */
  for (const ph of keys.filter(k => all[k].st === 'sending' && t - ms(all[k].at) > 6e5)) await cas(ph, r => { if (!r || r.st !== 'sending') return undefined; r.st = 'closed'; r.why = 'not known'; return r; });
  const held = keys.filter(k => all[k].st === 'held' && t - ms(all[k].at) > 6e5);
  if (held.length) { let q = null; try { q = await _D.held(); } catch (e) { q = null; } if (q) for (const ph of held) { const i = q.find(x => s(x.id) === s(all[ph].heldId)); if (i && /^(held|sending|mass)$/.test(s(i.status))) continue; await gone(ph, 'held'); } }
  for (const ph of keys.filter(k => all[k].st === 'card' && t - ms(all[k].at) > 14 * DAY)) await gone(ph, 'card');
  /* did it arrive? */
  for (const ph of keys.filter(k => all[k].st === 'waiting' && !s(all[k].okAt)).sort((a, b) => s(all[a].seenAt).localeCompare(s(all[b].seenAt))).slice(0, POLL)) {
    const r0 = all[ph], m = s(r0.sid) ? await _D.status(r0.sid) : null, st = low(obj(m).status), old = t - ms(r0.sentAt) >= WAIT, ok = /^(delivered|read)$/.test(st), no = /^(undelivered|failed|canceled)$/.test(st);
    const row = await cas(ph, r => { if (!r || r.sid !== r0.sid || s(r.okAt)) return undefined; r.seenAt = iso(t); if (ok) { const d = ms(obj(m).date_updated), a = d > ms(r.sentAt) && d <= t ? d : t; r.okAt = iso(a); r.due = iso(dueOf(a)); } else if ((no || old) && r.st === 'waiting') { r.st = 'undelivered'; r.why = no ? 'code ' + s(obj(m).error_code) : 'not confirmed'; } return r; });
    if (!row) continue; all[ph] = row; if (ok) { out.arrived++; await show(row); } else if (row.st === 'undelivered') { out.failed++; await show(row); await tell(row, 'undelivered'); }
  }
  /* 24 hours without an answer */
  const due = keys.filter(k => all[k].st === 'waiting' && ms(all[k].due) <= t && !s(all[k].kept));
  if (due.length) {
    const items = await _D.inbox(), leads = Array.isArray(crm) ? crm : arr((await _D.read(['leads'])).leads); let D = null; try { D = await _D.read(['schedule', 'estimates', 'projects']); } catch (e) { D = null; } let st0 = null; try { st0 = await _D.sms().stateGet(); } catch (e) { st0 = null; }
    if (D && st0) for (const ph of due) {
      const r0 = all[ph], ids = idsOf(r0), its = items.filter(x => ids.indexOf(s(x.id)) >= 0), ls = leads.filter(l => l && isCrmOf(l, ids)), lids = ids.map(crmId).concat(ids, ls.map(l => s(l.id)));
      let why = !its.length ? 'the lead is gone' : r0.em ? 'an emergency' : s(r0.talkedAt) ? 'somebody talked with them' : r0.vm ? 'they left a voicemail' : ''; its.concat(ls).forEach(x => { why = why || busy(x); });
      if (!why && await staffSince(ph, r0.at, st0)) why = 'somebody texted with them';
      if (!why && ['schedule', 'estimates'].some(k => arr(D[k]).some(e => lids.indexOf(s(e.leadId)) >= 0 && !e.deleted && !e.cancelled))) why = 'an appointment or an estimate'; if (!why && its.some(x => TL().jobFor(D.projects, x))) why = 'it is a job';
      if (!why) try { why = await notHomeNow(ph, ids); } catch (e) { continue; }   /* cannot be checked now: the next run */
      const at = iso(t); let mine = false; const row = await cas(ph, r => { mine = false; if (!r || r.st !== 'waiting' || s(r.kept) || r.sid !== r0.sid) return undefined; if (why) { r.kept = why; return r; } mine = true; r.st = 'silent'; r.badAt = at; return r; });
      if (row && s(row.kept)) await show(row); if (!row || !mine) continue; all[ph] = row; await setBad(row, at); out.bad++;
      const now1 = await rowOf(ph); if (now1 && now1.st === 'replied') await restore(now1, null, iso());   /* they wrote in the same second */
    }
  }
  /* a lead that came onto the CRM list later than its mark */
  if (Array.isArray(crm)) for (const ph of keys) { const r = all[ph], v = vetOf(r); if (!v || !s(r.leadId) || t - ms(r.badAt || r.repliedAt || r.okAt || r.sentAt || r.at) > 7 * DAY) continue; const ids = idsOf(r), l = crm.filter(x => x && isCrmOf(x, ids)); if (r.st === 'silent' && l.some(x => !isBad(x) && !person(x) && !same(x.vet, v)) && await fresh(ph, r)) await setBad(r, s(r.badAt)); else if (l.some(x => s(obj(x.vet).st) !== v.st) && await fresh(ph, r)) await show(r, { fill: r.st === 'replied' }); }
  if (keys.some(k => t - ms(all[k].at) > KEEP)) await _D.kvCas(KEY, v => { const st = load(v); Object.keys(st.p).forEach(k => { if (t - ms(st.p[k].at) > KEEP && !arr(st.p[k].todo).length) delete st.p[k]; }); return st; });
  return out;
}
async function fresh(ph, r){ const x = (await rows())[ph]; return !!x && x.st === r.st; }
/* the text never went (dropped, refused): no mark, nobody is judged by it */
async function gone(ph, st){ let r0 = null; await cas(ph, r => { r0 = null; if (!r || r.st !== st) return undefined; r0 = r; return null; }); if (r0 && s(r0.leadId)) await show(Object.assign({}, r0, { st: 'closed', repliedAt: '' })); }

module.exports = { T, KEY, first, decide, isOurs, notHomeNow, markOwn, hadOwn, voicemail, attach, onReleased, stale, cardAsk, cardSent, inbound, again, talked, answersYes, rowOf, bringBack, sweep, dueOf, vetOf, busy, firstOf, NOTME, NOTEXT, _D };
