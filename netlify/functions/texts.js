// netlify/functions/texts.js — patch TXT: 💬 "Text us" — staff replies by text and the automatic-answer settings.
// Owner 10/23: "can customers text the number for advice — texts go to our e-mails, or replies etc. … basic answers
// for different questions". Texts IN arrive at missed-call.js?event=sms (the Twilio webhook; _lib/sms.js).
//   GET  ?public=1   → { number } — the "Text us" number for the website / marketing (no sign-in; nothing else)
//   GET  ?status=1   → staff: Twilio ready, the number, automatic answers on/off, data-entry mode
//   POST ?send=1     → staff: { to, pid?, text } — one text from the GrayCo number; it goes on the job's Job Messages and
//                      💬 timeline. Refused while data-entry mode is on, to an opted-out number, or when Twilio is not set up.
//   GET  ?settings=1 → admins: the automatic-answer settings (rules, hours, relay list)
//   POST ?settings=1 → admins: save them
//   GET/POST ?alerts=1 → admins: 📱 Text alerts to cell phones (patch SMSALERT; _lib/smsalert.js)
//   POST ?try=1      → admins: { text, pid? } — which answer would go back (nothing is sent)
//   GET/POST ?fieldcall=1 → staff: 📞 call a job's customer from the GrayCo number (patch FIELDCALL, _lib/fieldcall.js)
//   GET  ?fromfor=1&to= → staff: the number a text to this person would go out on ("Sending from (662) …", patch LOCALNUMS)
//   GET/POST ?localnums=1 → admins: 📱 Local text numbers (state, area codes, Twilio number, label — numbers only)
//   GET  ?phonetext=1&to= → staff: patch PHONETEXT — the 💬 Text box's check (set up?, STOP / declined, From number); POST ?send=1 with
//                      { manual: true, rec, anyway?, schedule: '8am'? } = a person's own text from a phone link (passes data-entry mode)
//   GET  ?callchain=1 → admins: 📞 Call order (patch CALLCHAIN, _lib/callorder.js): the saved order (or the defaults), the
//                      people with a phone, who would ring now, the last 50 calls (patch CALLSCREEN: menu answer, outcome);
//                      POST ?callchain=1 { settings } → save it (order, ring seconds, screening, blocked numbers)
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const S = require('./_lib/sms.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function env(k){ return s(process.env[k]); }
function L(){ return require('./bid-inbox.js')._lib; }
function T(){ return require('./bid-inbox.js')._test; }
function MC(){ return require('./missed-call.js')._test; }
function core(){ return require('./portal.js')._core; }
function nowIso(){ return new Date().toISOString(); }
function J(code, body, extra){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extra || {}), body: JSON.stringify(body) }; }
function cors(event){
  const allowed = (env('SITE_ORIGIN') || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const h = (event && event.headers) || {}, k = Object.keys(h).find(x => x.toLowerCase() === 'origin'), origin = s(k ? h[k] : '').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
function number(){ const d = S.phone10(env('TWILIO_FROM')); return d.length === 10 ? S.tidy(d) : ''; }
/* patch SMSROUTE: our numbers for the rest of the CRM (OWNERTODO ticks the Twilio step from it) — gc_kv "gc_sms_numbers" */
async function publishNumbers(set){
  try { const list = require('./_lib/smsroute.js').publicList(set, env), same = l => JSON.stringify(l) === JSON.stringify(list);
    return await core().kvListUpdate('gc_sms_numbers', l => same(l) ? null : { list: list, check: same }); } catch (e) { return { ok: false }; }
}
async function getSettings(){ try { return S.settings(await L().kvGet(S.SETTINGS_KEY)); } catch (e) { return S.settings(null); } }

async function send(who, b){
  const to = S.phone10(b.to), pid = s(b.pid).slice(0, 80);
  /* patch SMSROUTE: signed with the sender's first name ("— Mike, GrayCo"); sent from the number for the purpose */
  const RT = require('./_lib/smsroute.js');
  const text = (b.noSign ? s(b.text) : RT.sign(s(b.text), who.name || '')).slice(0, Array.isArray(b.media) && b.media.length ? 900 : 600);   /* patch ESTSEND: a text with the estimate PDF may run longer (its links) */
  let purpose = s(b.purpose) ? RT.normPurpose(b.purpose) : '';
  let CD = null; try { CD = await core().kvRead(['subs', 'vendors', 'projects', 'customers', 'leads', 'users']); } catch (e) {}   /* patch SMSCONSENT: read once — the line and the consent check both use it */
  if (!purpose) { try { purpose = CD ? RT.purposeFor(CD, to) : 'customers'; } catch (e) { purpose = 'customers'; } }   /* a sub → the subs number, a customer → the customers number */
  if (to.length !== 10) return { code: 400, body: { ok: false, error: 'A 10-digit phone number is needed.' } };
  if (!text) return { code: 400, body: { ok: false, error: 'Type the text first.' } };
  if (pid && !/^[A-Za-z0-9_.:-]{1,80}$/.test(pid)) return { code: 400, body: { ok: false, error: 'Bad job id.' } };
  if (!MC().ready()) return { code: 409, body: { ok: false, error: 'Texting is not set up yet (Netlify TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM).' } };
  /* patch PHONETEXT: a person tapped 💬 Text from GrayCo number on a phone link and Send — a manual text, not an automation, so
     data-entry mode does not stop it (owner 12/14); STOP / consent / quiet hours below still apply. */
  const manual = b.manual === true && !b.marketing && b.auto !== true;
  let paused = true; try { paused = await require('./_lib/pause').isPaused(); } catch (e) {}
  if (paused && !manual) return { code: 409, body: { ok: false, paused: true, error: '⏸ Data-entry mode is on — no texts go out until an admin turns it off.' } };
  const st = await MC().stateGet();
  /* patch SMSCONSENT: STOP (below) wins over everything; then a customer who declined on the contract is refused; marketing needs Yes; subs are not customers */
  if (!st.optout[to]) {
    const SC = require('./_lib/smsconsent.js'), marketing = b.marketing === true || (!!s(b.purpose) && RT.normPurpose(b.purpose) === 'leads');
    let isSub = false; try { isSub = !!CD && RT.purposeFor(CD, to) === 'subs'; } catch (e) {}
    /* patch SMSC2: a marketing / promotional send needs the SEPARATE smsMarketing = yes (job-text yes is not enough) */
    if (!isSub) { const cst = SC.statusFor(CD || {}, to, st.consent), mst = SC.marketingStatusFor(CD || {}, to, st.marketing), why = SC.refusal(cst, marketing, mst);
      if (why) return { code: 409, body: { ok: false, consent: cst || 'unknown', marketingConsent: mst || 'unknown', error: why } }; }
  }
  if (st.optout[to]) return { code: 409, body: { ok: false, error: 'This number texted STOP — GrayCo cannot text it until they text START.' } };
  /* patch CUSTQUIET: no 409 any more — 7 PM–7 AM Central a text to a customer or a sub is QUEUED for 7:00 AM (_lib/custquiet.js,
     held at the send itself) and the answer says so. A text to a staff cell goes now; an admin's sendNow (emergency) goes now. */
  const CQ = require('./_lib/custquiet.js');
  const staffTo = staffPhone(CD, to), override = b.sendNow === true && !!who.admin;
  /* patch PHONETEXT: 8 PM – 8 AM in THEIR time → ask first ("send anyway" / "schedule for 8 AM"); the page asks before it sends */
  let ptHold = 0, ptTz = '';
  if (manual && !staffTo) {
    const PT = require('../../phonetext-core.js'), rec = b.rec && typeof b.rec === 'object' ? b.rec : {};
    ptTz = PT.tzFor({ phone: to, address: s(rec.address), state: s(rec.state) });
    const tnow = typeof exports._now === 'function' ? exports._now() : Date.now();
    if (b.schedule === '8am') ptHold = PT.next8am(ptTz, tnow);
    else if (!b.anyway && !override && PT.isLate(ptTz, tnow)) return { code: 409, body: { ok: false, late: true, tz: ptTz, theirTime: PT.timeLabel(ptTz, tnow), at8: new Date(PT.next8am(ptTz, tnow)).toISOString(), error: 'It\'s late for them (' + PT.timeLabel(ptTz, tnow) + ' ' + PT.zoneLabel(ptTz) + ') — send anyway or schedule for 8 AM.' } };
  }
  const rec0 = manual && b.rec && typeof b.rec === 'object' ? { kind: ['job', 'customer', 'lead', 'sub', 'vendor'].indexOf(s(b.rec.kind)) > -1 ? s(b.rec.kind) : '', id: s(b.rec.id).slice(0, 80), name: s(b.rec.name).slice(0, 80) } : null;
  /* patch MSGONE: a photo / PDF from our file store goes with the text (a signed link the phone company picks up) */
  let media = Array.isArray(b.media) ? b.media : null;
  if (Array.isArray(b.files) && b.files.length) { media = await signFiles(b.files); if (!media) return { code: 409, body: { ok: false, error: 'The photo is not saved yet. Try again in a moment.' } }; }
  const cid = /^[A-Za-z0-9]{10,40}$/.test(s(b.cid)) ? s(b.cid) : '';
  const set = await getSettings(), pk = await pickFrom(to, purpose, set, !!staffTo), from = pk.from;   /* patch LOCALNUMS: the customer's local number (area code first, then sticky), else as before */
  const at = nowIso(), id = 'SMSO_' + (cid || Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  if (cid) { const d = await claimOnce(cid, id, low(who.email)); if (d) return d; }   /* patch MSGONE: the same tap never sends twice */
  const cqMeta = { jobMsgId: id, by: low(who.email) }; if (manual) cqMeta.manual = true; if (ptHold) cqMeta.holdUntil = new Date(ptHold).toISOString();   /* patch PHONETEXT: "schedule for 8 AM" */
  /* patch OWNERANS (owner 12/15: "Manual texts can go after 7, yes, but we do most auto"): every send here is a person's own typed text
     (📱 Text them on a job thread, 💬 Text on a lead, the phone-link 💬 Text box) — tagged 'manual', so the 7 PM–7 AM customer hold lets it go
     now (custquiet ALLOW); it is logged as always. Data-entry mode still stops all but the phone-link text (b.manual), as before. */
  /* patch ESTSEND: b.auto — the estimate's "Send" that follows the customer's delivery choice is an automatic customer text (7 AM–6 PM
     Central, custquiet TEXTWINDOW); every other send here is a person's own click (manual). b.media — the PDF link Twilio attaches (MMS). */
  const r = await CQ.run(override ? 'override' : staffTo ? 'staff' : (b.auto === true ? 'customer' : 'manual'), () => MC().sendSms(to, text, from, media), cqMeta);
  if (!r.ok && cid) { try { await MC().stateCas(x => { if (!x.sentOnce || !x.sentOnce[cid]) return undefined; delete x.sentOnce[cid]; return true; }); } catch (e) {} }   /* patch MSGONE: it did not go — "Try again" may send it */
  if (!r.ok) return { code: 502, body: { ok: false, error: 'Twilio did not send it' + (r.status ? ' (' + r.status + ')' : r.why ? ' (' + r.why + ')' : '') + '.' } };
  if (b.estin === true && r.kept) return { code: 409, body: { ok: false, kept: true, error: r.kept } };   /* patch ESTSENTSHARE: an estimate that no text carried is not "sent" */
  try { await LNS().afterSend(to, pk); } catch (e) {}   /* patch LOCALNUMS: this customer stays on this number */
  const held = r.held || null;
  let heldSay = b.auto === true ? ' · ⏰ Scheduled 9 AM–5 PM' : ' · ⏰ Scheduled 7:00 AM';
  if (held && ptHold) { try { const PT = require('../../phonetext-core.js'); heldSay = ' · ⏰ Scheduled ' + PT.timeLabel(ptTz, Date.parse(held.releaseAt)) + ' ' + PT.zoneLabel(ptTz); } catch (e) {} }
  const msg = { id, pid, authorId: low(who.email), authorName: s(who.name || who.email) + ' 📱 (text to ' + S.tidy(to) + ')' + (held ? heldSay : ''), text, tags: [], at, source: 'sms', channel: 'sms', dir: 'out', smsTo: to, smsFromNum: RT.phone10(from), purpose };
  if (manual) { msg.manual = true; msg.via = 'phonetext'; if (rec0 && rec0.kind) { msg.recKind = rec0.kind; msg.recId = rec0.id; msg.recName = rec0.name; } if (purpose === 'subs' || (rec0 && /^(sub|vendor)$/.test(rec0.kind))) msg.staffOnly = true; }   /* patch PHONETEXT: which record; a sub's text is staff-only */
  if (pk.local) msg.viaLocal = require('./_lib/localnums.js').via(pk.number);   /* patch LOCALNUMS */
  if (held) { msg.heldUntil = held.releaseAt; msg.cqId = held.id; }
  if (media && Array.isArray(b.files)) msg.files = b.files.slice(0, 3).map(f => ({ ref: s(f && f.ref), name: s(f && f.name).slice(0, 120), type: s(f && f.type).slice(0, 60) }));   /* patch MSGONE */
  try { await MC().stateCas(x => { if (cid) { x.sentOnce = x.sentOnce && typeof x.sentOnce === 'object' ? x.sentOnce : {}; x.sentOnce[cid] = { at, id, ok: 1 }; } x.lastOut = x.lastOut && typeof x.lastOut === 'object' ? x.lastOut : {}; x.lastOut[to] = { email: low(who.email), name: s(who.name), pid, at }; return true; }); } catch (e) {}   /* patch SMSROUTE: their reply comes back to this employee */
  const has = l => l.some(m => m && s(m.id) === id);
  try { await core().kvListUpdate('gc_job_messages', l => has(l) ? null : { list: l.concat([msg]), check: has }); } catch (e) {}
  try { await require('./_lib/textlead.js').onOutbound({ ph: to, text, who: s(who.name || who.email), id }); } catch (e) {}   /* patch TEXTLEAD: on the lead's conversation too */
  if (pid && !held && purpose !== 'subs' && !staffTo) await require('./_lib/portaltext.js').recheck(pid);   /* patch PORTALREPLY: their portal message is answered: no reminder */
  if (pid) { try { await require('./_lib/comms.js').addMessage(pid, { id: 'sms_' + id, kind: 'text', dir: 'out', at, from: s(who.email), fromName: s(who.name), to: [S.tidy(to)], text }); } catch (e) {} }
  return { code: 200, body: held ? { ok: true, id, message: msg, held: true, scheduled: true, releaseAt: held.releaseAt, cqId: held.id, say: ptHold ? 'Scheduled for ' + heldSay.replace(/^ · ⏰ Scheduled /, '') + ' (their time)' : CQ.SAY } : { ok: true, id, message: msg } };
}
/* patch MSGONE: one tap = one text. The page gives each message its own id (cid); it is written down before the text goes out. The same
   cid again (a double tap, a lost answer, a phone that got its signal back) answers "already sent". null = go ahead. */
async function claimOnce(cid, id, by){
  let prior = null, t = Date.now();
  try {
    await MC().stateCas(x => {
      x.sentOnce = x.sentOnce && typeof x.sentOnce === 'object' ? x.sentOnce : {}; prior = x.sentOnce[cid] || null;
      if (prior) return undefined;
      Object.keys(x.sentOnce).forEach(k => { if (!(t - Date.parse(s(x.sentOnce[k] && x.sentOnce[k].at)) < 3 * 86400000)) delete x.sentOnce[k]; });
      x.sentOnce[cid] = { at: new Date(t).toISOString(), id, by }; return true;
    });
  } catch (e) { return { code: 503, body: { ok: false, error: 'Could not reach the database. Nothing was sent. Try again.' } }; }
  if (!prior) return null;
  let m = null; try { const d = await core().kvRead(['gc_job_messages']); let l = d && d.gc_job_messages; if (typeof l === 'string') l = JSON.parse(l); m = (Array.isArray(l) ? l : []).find(x => x && s(x.id) === id) || null; } catch (e) {}
  if (prior.ok || m) return { code: 200, body: { ok: true, dup: true, id, message: m } };
  if (t - Date.parse(s(prior.at)) < 60000) return { code: 409, body: { ok: false, busy: true, error: 'Still sending.' } };
  return { code: 409, body: { ok: false, unsure: true, error: 'We cannot tell if this text went out. Ask them before you send it again.' } };
}
async function signFiles(files){
  const paths = files.slice(0, 3).map(f => (/^sb:crm-files\/([0-9a-f]{64}\.(?:jpe?g|png|gif|webp|pdf))$/i.exec(s(f && f.ref)) || [])[1]).filter(Boolean);
  if (!paths.length || paths.length !== Math.min(files.length, 3)) return null;
  const k = env('SUPABASE_SERVICE_KEY') || env('SUPABASE_SERVICE_ROLE_KEY'), base = (env('SUPABASE_URL') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '');
  const jwt = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k);
  try {
    const r = await fetch(base + '/storage/v1/object/sign/crm-files', { method: 'POST', headers: Object.assign({ apikey: k, 'Content-Type': 'application/json' }, jwt ? { Authorization: 'Bearer ' + k } : {}), body: JSON.stringify({ expiresIn: 7 * 86400, paths }) });
    if (!r.ok) return null;
    const out = (await r.json() || []).map(x => { const u = s(x && !x.error && (x.signedURL || x.signedUrl)); return !u ? '' : /^https:/.test(u) ? u : base + '/storage/v1' + (u[0] === '/' ? '' : '/') + u; }).filter(Boolean);
    return out.length === paths.length ? out : null;
  } catch (e) { return null; }
}
/* patch PHONETEXT: what the 💬 Text box needs before it opens — texting set up?, STOP / declined, the From number. Numbers only, never a key. */
async function phoneTextInfo(who, to){
  to = S.phone10(to);
  const ready = MC().ready();
  let paused = true; try { paused = await require('./_lib/pause').isPaused(); } catch (e) {}
  const out = { ok: true, ready, paused, manualPassesPause: true, to: to.length === 10 ? S.tidy(to) : '', optedOut: false, blocked: '', from: '', fromLabel: '' };
  if (!ready) { out.setup = 'Texting not set up yet — Admin → Connections'; return out; }
  if (to.length !== 10) return out;
  try { const st = await MC().stateGet(); out.optedOut = !!(st && st.optout && st.optout[to]);
    if (!out.optedOut) {
      let CD = null; try { CD = await core().kvRead(['subs', 'vendors', 'projects', 'customers', 'leads', 'users']); } catch (e) {}
      const RT = require('./_lib/smsroute.js'); let purpose = 'customers'; try { purpose = CD ? RT.purposeFor(CD, to) : 'customers'; } catch (e) {}
      out.purpose = purpose;
      if (purpose !== 'subs') { const SC = require('./_lib/smsconsent.js'), cst = SC.statusFor(CD || {}, to, st.consent); const why = SC.refusal(cst, false, ''); if (why) out.blocked = why; }
      try { const pk = await pickFrom(to, purpose, await getSettings(), staffPhone(CD, to)); const LN = require('./_lib/localnums.js'); out.from = LN.tidy(pk.number); out.fromLabel = LN.label(pk); } catch (e) {}
    }
  } catch (e) {}
  return out;
}
/* patch LOCALNUMS: the store (gc_kv "gc_sms_local" + the sticky map) and the From for a person's text to a customer:
   subs, billing / insurance / other lines and staff cells keep their own number; customers and leads get the local number */
function LNS(){ return require('./_lib/localnums.js').make({ env, kvGet: k => L().kvGet(k), kvCas: (k, f) => L().kvCas(k, f) }); }
async function pickFrom(to, purpose, set, staffTo){
  const RT = require('./_lib/smsroute.js'), base = RT.fromFor(purpose, set, env);
  const main = { from: base, number: RT.phone10(base), local: null, why: 'main' };
  if (staffTo || ['customers', 'leads', 'main'].indexOf(purpose || 'customers') < 0) return main;
  try { const r = await LNS().fromFor(to, { fallback: base, ours: RT.numbers(set, env).map(x => x.number) }); return r && r.from ? r : main; } catch (e) { return main; }
}
/* patch CUSTQUIET: is this number a GrayCo employee's cell (the CRM's people list)? A text to staff is not a customer text. */
function staffPhone(CD, to){
  const d = require('./_lib/smsroute.js').phone10(to); if (d.length !== 10) return false;
  const users = CD && Array.isArray(CD.users) ? CD.users : [];
  return users.some(u => u && u.active !== false && [u.phone, u.cell, u.mobile, u.cellPhone, u.mobilePhone].some(v => require('./_lib/smsroute.js').phone10(v) === d));
}

/* patch FIELDSIMPLE — 💬 Text papers / photos of a job from GrayCo's own texting number (send() above: the number for the purpose,
   STOP / consent, 7 PM–7 AM held, Job Messages). A person tapped Send. _lib/jobshare.js: the job's own files only; no sub-cost paper
   or kept-back photo to a customer; no customer price to a sub unless sub-facing. A customer gets their portal link
   (portal.grayco-cs.com — so only what is already in their portal); a sub gets file links that run out (72 h). No public links. */
async function shareText(who, b, deps){
  const JS = require('./_lib/jobshare.js'), cr = (deps && deps.core) || core();
  const to = S.phone10(b.to), pid = s(b.pid).slice(0, 80);
  if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(pid)) return { code: 400, body: { ok: false, error: 'Which job?' } };
  if (to.length !== 10) return { code: 400, body: { ok: false, error: 'A 10-digit phone number is needed.' } };
  let data; try { data = await cr.kvRead(JS.KEYS); } catch (e) { return { code: 503, body: { ok: false, error: 'The CRM could not be read — try again in a moment.' } }; }
  const p = (Array.isArray(data.projects) ? data.projects : []).find(x => x && s(x.id) === pid);
  if (!p) return { code: 404, body: { ok: false, error: 'That job is not in the CRM.' } };
  const aud = JS.audienceOf(data, p, to, s(b.audience));
  const chk = JS.check(data, pid, b.items, aud);
  if (!chk.ok) return { code: 403, body: { ok: false, audience: aud, blocked: chk.blocked, error: chk.blocked.length ? 'Not sent — ' + chk.blocked.map(x => x.name + ': ' + x.why).join('; ') + '.' : 'Pick the files first.' } };
  let tail = ''; const media = [];
  if (aud === 'sub') {
    const refs = chk.docs.map(f => f.ref).filter(Boolean), miss = chk.docs.filter(f => !f.ref);
    if (miss.length) return { code: 409, body: { ok: false, error: 'No stored file to link for: ' + miss.map(JS.fileName).join(', ') + ' — ✉️ E-mail it instead.' } };
    const lk = await ((deps && deps.signLinks) || JS.signLinks)(refs, 72 * 3600);
    const L = chk.docs.map(f => lk[f.ref] ? JS.fileName(f) + ': ' + lk[f.ref] : '').filter(Boolean);
    if (L.length !== chk.docs.length) return { code: 502, body: { ok: false, error: 'The file links could not be made — try again.' } };
    tail = '\n' + L.join('\n') + '\n(links work for 3 days)';
  } else {
    const link = JS.portalLink(p);
    if (!link) return { code: 409, body: { ok: false, error: 'This job has no customer portal link yet — open 🌐 Customer portal and make it first, or ✉️ E-mail the files.' } };
    const notIn = chk.docs.filter(f => !f.shown);
    if (notIn.length) return { code: 409, body: { ok: false, notInPortal: notIn.map(JS.fileName), error: 'Not in the customer\'s portal yet: ' + notIn.map(JS.fileName).join(', ') + ' — tap 👁 Show to customer on it first, or ✉️ E-mail it (attached).' } };
    /* patch ESTSEND (owner 12/18: "it should be sent as a pdf in the text and a portal link"): each stored PDF (the estimate the PM
       picked, at most 3) also goes as its own signed link that runs out in 30 days (_lib/estlink.js — the file stays private), and the
       first one as the MMS attachment */
    const EL = require('./_lib/estlink.js'), pdfs = chk.docs.filter(f => /^sb:crm-files\/[0-9a-f]{64}\.pdf$/i.test(s(f.ref))).slice(0, 3), pl = [];
    for (const f of pdfs) { const l = await EL.create(cr, { ref: f.ref, estId: f.k === 'est' ? f.id : s(f.meta && f.meta.estimateId), pid: pid, name: JS.fileName(f), by: low(who.email), via: 'share' }); if (l.ok) pl.push(JS.fileName(f) + ': ' + l.url); if (l.ok && !media.length) media.push(l.url); }
    tail = '\n' + chk.docs.map(JS.fileName).slice(0, 6).join(', ') + (chk.docs.length > 6 ? ' …' : '') + (pl.length ? '\n' + pl.join('\n') + '\n(PDF links work for 30 days)' : '') + '\nIn your portal: ' + link;
  }
  const text = (s(b.text).slice(0, 400) + tail).trim();
  const r = await ((deps && deps.send) || send)(who, Object.assign({ to: to, pid: pid, text: text, purpose: aud === 'sub' ? 'subs' : 'customers' }, media.length ? { media: media } : {}));
  if (r.code === 200 && r.body && r.body.ok) {
    const entry = { id: 'sh_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), at: nowIso(), via: 'text', pid: pid, by: s(who.name || who.email), byEmail: low(who.email),
      to: S.tidy(to), audience: aud, docs: chk.docs.map(f => ({ k: f.k, id: f.id, name: JS.fileName(f) })), smsId: s(r.body.id) };
    await JS.log(cr, entry);
    r.body.share = entry; r.body.audience = aud;
  }
  return r;
}

/* patch ESTSEND (owner 12/18) — 📲 Text customer on an estimate: the EXACT PDF the CRM stored for this send (fingerprint checked) as a
   signed 30-day link + the MMS attachment, and the customer's portal link to it. To the job's customer only (never a sub). A person's
   click (manual: 7 PM–7 AM exempt, as every typed text); b.auto = the estimate's "Send" following the customer's delivery choice
   (an automatic customer text: 7 AM–6 PM Central, held after). No price in the words — the numbers stay in the PDF the PM chose. */
async function estSend(who, b, deps){
  deps = deps || {};
  const JS = require('./_lib/jobshare.js'), EL = require('./_lib/estlink.js'), EP = require('./_lib/estpdf.js'), cr = deps.core || core();
  const to = S.phone10(b.to), pid = s(b.pid).slice(0, 80), estId = s(b.estId).slice(0, 90), pdf = b.pdf && typeof b.pdf === 'object' ? b.pdf : {};
  if (!/@grayco-cs\.com$/i.test(s(who.email))) return { code: 403, body: { ok: false, error: 'Sign in with your @grayco-cs.com account to send from the CRM.' } };
  if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(pid)) return { code: 400, body: { ok: false, error: 'Which job?' } };
  if (!/^[A-Za-z0-9_.:-]{1,90}$/.test(estId)) return { code: 400, body: { ok: false, error: 'Pick the estimate first.' } };
  if (to.length !== 10) return { code: 400, body: { ok: false, error: 'A 10-digit mobile number is needed.' } };
  let data; try { data = await cr.kvRead(JS.KEYS); } catch (e) { return { code: 503, body: { ok: false, error: 'The CRM could not be read — try again in a moment.' } }; }
  const p = (Array.isArray(data.projects) ? data.projects : []).find(x => x && s(x.id) === pid);
  if (!p) return { code: 404, body: { ok: false, error: 'That job is not in the CRM yet — try again in a minute.' } };
  const e = (Array.isArray(data.estimates) ? data.estimates : []).find(x => x && (s(x.id) === estId || s(x.estBuilderId) === estId)) || null;
  if (e && s(e.pid) && s(e.pid) !== pid) return { code: 403, body: { ok: false, error: 'That estimate is on another job.' } };
  if (JS.audienceOf(data, p, to, 'customer') === 'sub') return { code: 403, body: { ok: false, error: 'That number is a sub\'s — an estimate goes to the customer only.' } };
  const got = EP.isPdfRef(pdf.ref) ? await EP.readPdf(pdf.ref) : { ok: false };
  if (!got.ok || (s(pdf.sha256) && got.sha256 !== s(pdf.sha256).toLowerCase())) return { code: 409, body: { ok: false, blocked: true, error: EP.BLOCK } };
  const name = (s(pdf.name) || 'Estimate.pdf').replace(/[\\/\r\n\0"]/g, ' ').slice(0, 140);
  const lk = await EL.create(cr, { ref: pdf.ref, sha256: got.sha256, estId: estId, pid: pid, name: name, by: low(who.email), via: 'text' });
  if (!lk.ok) return { code: 502, body: { ok: false, error: lk.error || 'The PDF link could not be made — not sent.' } };
  let portal = '';
  try { portal = await (deps.portalLink || (async function(id){ return require('./_lib/custreach.js').linkFor(id, 'estimate text'); }))(pid); } catch (x) { portal = ''; }
  if (portal && /#t=/.test(portal) && !/go=papers/.test(portal)) portal += '&go=papers';
  const text = EL.smsText({ text: b.text, job: s(p.name), pdfUrl: lk.url, portal: portal });
  const auto = b.auto === true, sendFn = deps.send || send;
  const base0 = { to: to, pid: pid, text: text, purpose: 'customers', manual: !auto, auto: auto, anyway: true, estin: true, rec: { kind: 'job', id: pid, name: s(p.name) } };
  let r = await sendFn(who, Object.assign({ media: b.mms === false ? [] : [lk.url] }, base0)), mms = b.mms !== false;
  if (!(r && r.code === 200 && r.body && r.body.ok) && mms && r && r.code === 502) { r = await sendFn(who, Object.assign({ media: [] }, base0)); mms = false; }   /* the number cannot send MMS: the link alone */
  if (!(r && r.code === 200 && r.body && r.body.ok)) return r;
  const held = !!r.body.held, at = nowIso();
  let rec = null;
  try { rec = await EP.record(cr, { estId: estId, pid: pid, leadId: s(b.leadId).slice(0, 80), name: name, ref: s(pdf.ref), sha256: got.sha256, size: got.size, status: held ? 'held' : 'sent', sentAt: held ? '' : at, heldAt: held ? at : '', releaseAt: held ? s(r.body.releaseAt) : '',
    sentTo: S.tidy(to), sentBy: s(who.name || who.email), sentByEmail: low(who.email), via: 'crm-text', paper: EP.paperOf(b), cust: await EP.toCust(cr, { estId: estId, pid: pid, sentTo: to }) });
    if (!held) await EP.toPortal(cr, rec, { name: s(who.name || who.email), email: low(who.email) });   /* patch ESTSENTSHARE */ } catch (x) { rec = null; }
  try { await JS.log(cr, { id: 'sh_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), at: at, via: 'text', kind: 'estimate', pid: pid, by: s(who.name || who.email), byEmail: low(who.email), to: S.tidy(to), audience: 'customer', docs: [{ k: 'est', id: estId, name: name }], smsId: s(r.body.id), auto: auto, mms: mms, linkId: lk.id }); } catch (x) {}
  return { code: 200, body: Object.assign({}, r.body, { ok: true, estSend: true, mms: mms, portal: !!portal, pdfLinkExpiresAt: lk.expiresAt, sent: rec, version: rec ? rec.version : null }) };
}

exports.handler = async function(event){
  event = event || {};
  const C = cors(event), qs = event.queryStringParameters || {}, m = s(event.httpMethod).toUpperCase();
  if (m === 'OPTIONS') return J(200, {}, C);
  if (m === 'GET' && qs.public === '1') return J(200, { ok: true, number: number() }, Object.assign({ 'Access-Control-Allow-Origin': '*' }, {}));
  let who = await T().staffAuth(event);
  /* LSAMM: the Marketing Manager (gc_staff profile 'marketing' + mkt_active — never active staff) reaches ONLY the Google calls list (redacted), assign an
     unassigned lead, and ⭐ rated / qualified in Google */
  if (!who.ok && (qs.lsaleads || qs.lsaassign || qs.lsamark || qs.lsaphone || qs.lsanoph)) { try { const mw = await require('./_lib/mm.js').orStaff(Object.assign({ statusCode: who.code }, who), event); if (mw && mw.ok && mw.marketing) who = mw; } catch (e) {} }
  if (!who.ok) return J(who.code || 401, { ok: false, error: who.error }, C);
  /* patch MKTPHONE (owner 12/28: "He needs a button so he can qualify lsa"): an active employee whose position is Marketing Manager is marketing here too —
     for the Google leads list and marking a lead only (by position, never a name; never an admin or the office) */
  if (((qs.lsaleads && m === 'GET') || (qs.lsamark && m === 'POST')) && !who.marketing && !who.admin && !who.office) { try { const PP = await require('./_lib/smsalert.js')._D.people(); if (await require('./_lib/mm.js').isPosition(who, PP && PP.users)) who = Object.assign({}, who, { marketing: true }); } catch (e) {} }
  { const xg = await require('./_lib/exec.js').textsGate(who, qs, m); if (xg) return J(xg.status, { ok: false, error: xg.error }, C); }   /* patch EXEC: owner alert routing is the Owners' */
  try {
    if (m === 'GET' && qs.status) {
      const set = await getSettings(); let paused = true; try { paused = await require('./_lib/pause').isPaused(); } catch (e) {}
      if (who.admin) await publishNumbers(set);   /* patch SMSROUTE: Netlify numbers show up without a save */
      let live; if (qs.live && who.admin) { try { live = await require('./_lib/twstatus.js').check({ env, numbers: require('./_lib/smsroute.js').numbers(set, env).map(x => ({ number: x.number, label: s(x.label || x.purpose) })) }); } catch (e) { live = { ready: MC().ready(), error: 'check failed' }; } }   /* patch TWLIVE: read-only */
      return J(200, { ok: true, ready: MC().ready(), number: number(), numbers: require('./_lib/smsroute.js').numbers(set, env), autoOn: set.autoOn, paused, live, webhook: (env('CRM_URL') || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/.netlify/functions/missed-call?event=sms' }, C);
    }
    /* patch LOCALNUMS: "Sending from (662) …" in the text bar — the same pick the send makes (nothing is sent) */
    if (m === 'GET' && qs.fromfor) {
      const RT = require('./_lib/smsroute.js'), LN = require('./_lib/localnums.js'), to = RT.phone10(qs.to);
      if (to.length !== 10) return J(200, { ok: true, number: '', label: '' }, C);
      let CD = null; try { CD = await core().kvRead(['subs', 'vendors', 'projects', 'customers', 'leads', 'users']); } catch (e) {}
      let purpose = 'customers'; try { purpose = CD ? RT.purposeFor(CD, to) : 'customers'; } catch (e) {}
      const r = await pickFrom(to, purpose, await getSettings(), staffPhone(CD, to));
      return J(200, { ok: true, number: LN.tidy(r.number), via: LN.via(r.number), local: !!r.local, state: r.local ? r.local.state : '', why: r.why, label: LN.label(r) }, C);
    }
    /* patch LOCALNUMS: Admin → 📱 Local text numbers (admins; phone numbers only — never a key or token) */
    if (qs.localnums) {
      if (!who.admin) return J(403, { ok: false, error: 'Only an admin can change the local text numbers.' }, C);
      const LN = require('./_lib/localnums.js');
      const out = async saved => { const set = await getSettings(); return J(200, { ok: true, list: LN.clean(saved), netlify: LN.fromEnv(env), example: LN.EXAMPLE, states: LN.STATES, a2p: LN.A2P_NOTE,
        main: number(), ready: MC().ready(), webhook: (env('CRM_URL') || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/.netlify/functions/missed-call?event=sms',
        clash: LN.clean(saved).filter(x => require('./_lib/smsroute.js').isOurs(x.number, set, env)).map(x => LN.tidy(x.number)) }, C); };
      if (m === 'GET') { let v = null; try { v = await L().kvGet(LN.KEY); } catch (e) {} return out(v); }
      if (m === 'POST') {
        let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
        const list = LN.clean(b.list), bad = list.filter(x => !x.codes.length);
        if (bad.length) return J(400, { ok: false, error: 'Add at least one area code for ' + LN.tidy(bad[0].number) + '.' }, C);
        const v = { list, by: low(who.email), at: nowIso() };
        await L().kvCas(LN.KEY, () => v);
        return out(v);
      }
      return J(405, { ok: false, error: 'Method not allowed.' }, C);
    }
    if (m === 'POST' && qs.estsend) {   /* patch ESTSEND: 📲 Text customer — the estimate PDF + the portal link */
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      const r = await estSend(who, b); return J(r.code, r.body, C);
    }
    if (m === 'POST' && qs.share) {   /* patch FIELDSIMPLE: 📄 Documents / 📸 Photos → 💬 Text (the job's rules, _lib/jobshare.js) */
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      const r = await shareText(who, b); return J(r.code, r.body, C);
    }
    if (m === 'GET' && qs.phonetext) return J(200, await phoneTextInfo(who, qs.to), C);   /* patch PHONETEXT */
    if (m === 'POST' && qs.send) {
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      const r = await send(who, b); return J(r.code, r.body, C);
    }
    if (qs.fieldcall) {   /* patch FIELDCALL: 📞 call the job's customer from the GrayCo number (Twilio calls my own phone first) */
      const FC = require('./_lib/fieldcall.js');
      let paused = true; try { paused = await require('./_lib/pause').isPaused(); } catch (e) {}
      let data = {}; try { data = await core().kvRead(m === 'POST' ? ['projects', 'users'] : ['users']); } catch (e) {}
      if (m === 'GET') return J(200, FC.status({ who, users: data.users, env, paused }), C);
      if (m === 'POST') {
        let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
        const r = await FC.start({ who, pid: b.pid, data, env, paused, fetch: typeof exports._fetch === 'function' ? exports._fetch : fetch, hookUrl: MC().hookUrl });
        return J(r.code, r.body, C);
      }
    }
    if (qs.callchain) {   /* patch CALLCHAIN */
      if (!(who.admin || who.office)) return J(403, { ok: false, error: 'Only an admin or the office can change the call order.' }, C);   /* patch OFFICEFULL */
      const CC = require('./_lib/callorder.js');
      let data = {}; try { data = await core().kvRead(['users', 'gc_senior_pm']); } catch (e) {}
      const ours = [env('TWILIO_FROM')].concat(require('./_lib/smsroute.js').numbers(await getSettings(), env).map(x => x.number));
      let log = []; try { const lv = await L().kvGet(CC.LOG_KEY); log = (lv && Array.isArray(lv.calls) ? lv.calls : []).slice(-50).reverse().map(x => ({ at: s(x.at), from: CC.tidy(x.from), choice: s(x.choice), what: s(x.what), outcome: s(x.outcome), by: s(x.by) })); } catch (e) {}
      const out = (cfg, saved) => J(200, { ok: true, saved, settings: cfg, openNow: CC.isOpen(typeof exports._now === 'function' ? exports._now() : Date.now(), cfg),   /* patch AFTERHOURS */ people: CC.peopleWithPhones(data.users), preview: CC.preview(cfg, data, ours),
        senior: (function(){ try { const u = require('./_lib/people.js').seniorPm(data.users, data.gc_senior_pm); return u ? { name: s(u.name), phone: CC.tidy(CC.userPhone(u)) } : null; } catch (e) { return null; } })(),
        log,   /* patch CALLSCREEN: the last 50 calls */
        office: CC.tidy(CC.companyPhone()), ringToEnv: CC.tidy(env('TWILIO_RING_TO')), ready: MC().ready(),
        voiceWebhook: (env('CRM_URL') || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/.netlify/functions/missed-call?event=voice' }, C);
      if (m === 'GET') {
        const raw = await L().kvGet(CC.KEY);
        return raw && typeof raw === 'object' ? out(CC.clean(raw), true) : out(CC.pinPeople(CC.defaults(), data.users), false);
      }
      if (m === 'POST') {
        let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
        const v = CC.clean(b.settings || b);
        if (!v.slots.length) return J(400, { ok: false, error: 'Keep at least one line in the call order (or turn it off).' }, C);
        v.by = low(who.email); v.at = nowIso();
        await L().kvCas(CC.KEY, () => v);
        return out(v, true);
      }
    }
    /* LSAVET (owner 11/10): the office checked a Google LSA call — ✅ real → Owner 1's and Owner 2's cells with the number */
    if (qs.lsavet && m === 'POST') {
      if (!who.ok) return J(403, { ok: false, error: 'Sign in first.' }, C);   /* office first; an admin or a PM can too (owner 11/10) — any signed-in staff member */
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      if (b.real !== true) return J(200, { ok: true, texted: 0, junk: true }, C);
      const ph = S.phone10 ? S.phone10(b.phone) : s(b.phone).replace(/\D/g, '').slice(-10);
      if (ph.length !== 10) return J(400, { ok: false, error: 'Type their 10-digit number.' }, C);
      const r = await require('./_lib/smsalert.js').lsaVetted({ leadId: s(b.leadId), phone: ph, name: s(b.name), note: s(b.note).slice(0, 300), by: s(who.name) || s(who.email) });
      return J(200, { ok: true, texted: r.sent || 0, to: r.to || [], skipped: r.skipped || null }, C);
    }
    /* LSAINTAKE (owner 11/19): the Google LSA calls on the Leads page (admins + the office) — the list with codes / GOOD-BAD / call details,
       the office's quick intake, assigning a PM from the CRM (= an admin's "GOOD <code> <PM>"), the ⚙ "Default PM for Google LSA leads" */
    /* LSAFLOW2 (owner 11/19): the lead's PM (or an admin / the office) marks a Google LSA lead 👍 Good / 👎 Bad / ✓ Disputed in Google from the
       app (_lib/smsalert.js lsaMark checks who may); ?lsamine = my own Google LSA leads (the PM's buttons) */
    if (qs.lsamark && m === 'POST') {
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      const mk0 = !!(who.ok && (who.marketing === true || /marketing/i.test(String(who.role || '') + ' ' + String(who.profile || ''))));
      const r = await require('./_lib/smsalert.js').lsaMark(b, { name: s(who.name), email: low(who.email), admin: !!who.admin, office: !!who.office, marketing: mk0 && !who.admin && !who.office });   /* patch LSAMKTMARK → LSAMM → MKTPHONE (owner 12/28): the Marketing Manager marks good / not good / rated */
      return J(r.ok ? 200 : (r.code || 400), r, C);
    }
    /* LEADWATCH (owner 11/19): the CRM (an admin's / the office's page) made the job from a GOOD lead → the PM gets the job link + the customer's
       portal link by GrayCo text (once per lead; nothing goes to the customer) */
    if (qs.lwjob && m === 'POST') {
      if (!(who.admin || who.office)) return J(403, { ok: false, error: 'Only an admin or the office.' }, C);
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      if (!s(b.leadId) || !s(b.pid)) return J(400, { ok: false, error: 'Which lead and job?' }, C);
      const r = await require('./_lib/smsalert.js').jobReady(s(b.leadId), s(b.pid)); return J(200, Object.assign({ ok: true }, r || {}), C);
    }
    /* patch LSACALLRATE (owner 12/18): the PM's "⚠ LSA rating required" banner + Admin's "LSA ratings owed" (_lib/lsacall.js)
       GET  ?lsacall=1[&owed=1]                         → my LSA leads not rated yet (+ admins: who owes what)
       POST ?lsacall=1 { op: 'rate' | 'tomorrow' | 'tap', leadId, v } → rated / call back tomorrow (once) / the 📞 Call tap */
    if (qs.lsacall) {
      let b = {}; if (m === 'POST') { try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); } }
      const r = await require('./_lib/lsacall.js').api(m, qs, b, { name: s(who.name), email: low(who.email), admin: !!who.admin, office: !!who.office });
      return J(r.code || 200, r.body, C);
    }
    if (qs.lsamine && m === 'GET') { const items = await require('./_lib/smsalert.js').lsaMine(who.email, who.name); return J(200, { ok: true, items }, C); }
    /* SENDPM (owner 12/1): 📤 Send to PM / estimator + 🧭 the Lead trail (_lib/sendpm.js).
       POST ?sendpm=1 { leadId, to, note, lead }   → the office / admins: assign + the PM's GrayCo text + the e-mail per their settings
       GET  ?sendpm=1&people=1                     → the office / admins: the PMs / estimators (has a cell for texts or not)
       POST ?sendpm=1&open=1 { sid }               → any staff: the link was opened (recorded when it is the person it was sent to)
       POST ?sendpm=1&log=1 { leadId, sid, kind, … } → any staff: a call / appointment / note / 👍 / 👎 / made-a-lead on the trail
       GET  ?sendpm=1&trail=<leadId>               → any staff: the lead's trail
       GET  ?sendpm=1&report=1&days=30             → the office / admins: the 🧭 Lead trail report */
    /* patch WELCOME (owner 12/4): 👋 the customer welcome / 📅 appointment notices (_lib/welcome.js)
       GET  ?wel=1&cust=<id>&phone=&email=   → any staff: "Welcome sent ✓ <date>", the hint, the log, the appointments
       GET  ?wel=1&flags=1                   → any staff: ✓ Confirmed / ⚠ Customer replied per schedule item
       POST ?wel=1 { op: 'send', custId, pid, leadId, kind: 'welcome' | 'newproj' } → admin, office, PM: send / resend by hand (any type)
       POST ?wel=1 { op: 'setting', newProjText }   → admins: the "new project" text for repeat homeowner / insurance customers
       POST ?wel=1 { op: 'scan' }                   → any staff: look for new appointments / estimating jobs now */
    if (qs.wel) {
      const W = require('./_lib/welcome.js'), me = { name: s(who.name), email: low(who.email), admin: !!who.admin, office: !!who.office, role: s(who.role) };
      if (m === 'GET' && qs.flags) return J(200, await W.apptFlags(), C);
      if (m === 'GET') return J(200, Object.assign(await W.status({ custId: qs.cust, phone: qs.phone, email: qs.email }), { canSend: W.canSend(me), canSet: !!who.admin }), C);
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      if (b.op === 'setting') { const r = await W.setting(b, me); return J(r.ok ? 200 : (r.code || 400), r, C); }
      if (b.op === 'scan') return J(200, await W.tick({ nudge: 'staff' }), C);
      const r = await W.manual(b, me); return J(r.ok ? 200 : (r.code || 200), r, C);
    }
    if (qs.sendpm) {
      const SP = require('./_lib/sendpm.js'), boss = !!(who.admin || who.office);
      const me = { name: s(who.name), email: low(who.email), admin: !!who.admin, office: !!who.office };
      let b = {}; if (m === 'POST') { try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); } }
      if (m === 'POST' && qs.undo) { const r = await SP.undo(b, me); return J(r.ok ? 200 : (r.code || 400), r, C); }   /* LSASENDNOPH */
      if (m === 'GET' && qs.people) { if (!boss) return J(403, { ok: false, error: 'Only the office or an admin.' }, C); return J(200, { ok: true, people: await SP.people() }, C); }
      if (m === 'GET' && qs.trail) return J(200, { ok: true, events: await SP.trail(s(qs.trail)) }, C);
      if (m === 'GET' && qs.report) { if (!boss) return J(403, { ok: false, error: 'Only the office or an admin.' }, C); return J(200, Object.assign({ ok: true }, await SP.report(+qs.days || 30)), C); }
      if (m === 'POST' && qs.open) { const r = await SP.opened(b, me); return J(r.ok ? 200 : (r.code || 400), r, C); }
      if (m === 'POST' && qs.log) { const r = await SP.log(b, me); if (r.ok && s(b.kind) === 'appt') { try { r.welcome = await require('./_lib/welcome.js').tick({ nudge: 'appt' }); } catch (e) {} }   /* patch WELCOME: an appointment set from the lead window → the welcome / notice goes now (not at the next sweep) */
        return J(r.ok ? 200 : (r.code || 400), r, C); }
      if (m === 'POST') { const r = await SP.send(b, me); return J(r.ok ? 200 : (r.code || 400), r, C); }
      return J(405, { ok: false, error: 'Method not allowed.' }, C);
    }
    /* patch NOTIFYROUTE (owner 12/9): ⚙ Settings → 🔔 Who gets alerts — each staff alert kind → ONE target by role (_lib/route.js).
       GET → the table (kinds, the target now, the options, the big-money amount, who reads which mailbox — by role, never an address);
       POST { targets: { kind: target }, bigMoney, readers } → saved (service-only kv "gc_notify_routing"). Owners / admins only. */
    if (qs.notifyroute) {
      if (!who.admin) return J(403, { ok: false, error: 'Only an Owner or an admin can change who gets alerts.' }, C);
      const R = require('./_lib/route.js'); let own = []; try { own = await require('./_lib/smsalert.js').loadOwners(); } catch (e) { own = []; }
      if (m === 'POST') {
        let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
        const set = await R.save(b, who.email);
        return J(200, Object.assign({ ok: true, saved: true }, R.view(set, own)), C);
      }
      return J(200, Object.assign({ ok: true }, R.view(await R.settings(true), own)), C);
    }
    /* OWNERROLE: Admin → Team roles → Owner 1 / Owner 2 (admins; the server kv "gc_owner_roles", by user id) */
    if (qs.owners) {
      if (!who.admin) return J(403, { ok: false, error: 'Only an admin can set Owner 1 / Owner 2.' }, C);
      const O = require('./_lib/owners.js'); let pp = {}; try { pp = await require('./_lib/smsalert.js')._D.people(); } catch (e) {}
      const admins = O.admins(pp.users, pp.staff);
      if (m === 'POST') {
        let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
        const v = Object.assign(O.clean(b, admins), { by: low(who.email), at: nowIso() });
        await L().kvCas(O.KEY, () => v);
      }
      const saved = await L().kvGet(O.KEY);
      return J(200, { ok: true, owners: O.resolve(pp.users, pp.staff, saved), admins, saved: saved || null }, C);
    }
    if (qs.safetyrole) {   /* patch SAFETYTRAIN: the 🦺 Safety Coordinator seat (Team roles) — a setting that points at a person; any staff reads it, an admin sets it */
      const SAF = require('./_lib/safetyalert.js'); let pp = {}; try { pp = await require('./_lib/smsalert.js')._D.people(); } catch (e) {}
      const staffL = [].concat(Array.isArray(pp.users) ? pp.users : [], Array.isArray(pp.staff) ? pp.staff : []).filter(u => u && low(u.email) && u.active !== false);
      if (m === 'POST') {
        if (!who.admin) return J(403, { ok: false, error: 'Only an admin can set the Safety Coordinator.' }, C);
        let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
        const e0 = low(b.email), u = staffL.find(x => low(x.email) === e0);
        if (e0 && !u) return J(400, { ok: false, error: 'That person is not active GrayCo staff.' }, C);
        await L().kvCas(SAF.ROLE_KEY, () => ({ email: e0, name: u ? String(u.name || '') : '', by: low(who.email), at: nowIso() }));
      }
      const v = await SAF.seat();
      return J(200, { ok: true, holder: v ? { email: v.email, name: v.name || (staffL.find(x => low(x.email) === v.email) || {}).name || '' } : null }, C);
    }
    /* patch LSASENDNOPH: Marketing's "✓ Marked bad: no phone number" on a Google lead with no number, and its undo ({ op: 'undo' }) — the
       Marketing Manager, the office, an admin (by role). Nothing is sent to Google. */
    if (qs.lsanoph && m === 'POST') {
      const mk = who.ok && (who.marketing === true || /marketing/i.test(String(who.role || '') + ' ' + String(who.profile || '')));
      if (!(who.admin || who.office || mk)) return J(403, { ok: false, error: 'Only Marketing, the office or an admin can do this.' }, C);
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      const OP = require('./_lib/lsaopen.js'), me = { name: s(who.name) || (mk ? 'Marketing Manager' : low(who.email)), email: low(who.email) };
      const r = s(b.op) === 'undo' ? await OP.unBad(s(b.leadId), me) : s(b.op) === 'bad' ? await OP.markBad(s(b.leadId), me) : { ok: false, error: 'bad or undo?' }; return J(r.ok ? 200 : 400, r, C);
    }
    /* patch LEADVET (owner 12/28): "Bring back" on a lead that went to Bad by itself (no reply): an admin, the office, Marketing, or the person who has it */
    if (qs.leadback && m === 'POST') {
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      const VT = require('./_lib/leadvet.js'), id = s(b.leadId).replace(/^LEADIN-/, 'LI-'), me = low(who.email), mk = who.ok && (who.marketing === true || /marketing/i.test(String(who.role || '') + ' ' + String(who.profile || '')));
      let ok = !!(who.admin || who.office || mk); if (!ok && who.ok && me) { const x = (await VT._D.inbox()).find(y => y && s(y.id) === id); ok = !!x && [x.pmEmail, x.estimatorEmail].map(low).indexOf(me) >= 0; }
      if (!ok) return J(403, { ok: false, error: 'Only the office, an admin or the person who has this lead can do this.' }, C);
      const r = await VT.bringBack(id, { name: s(who.name) || me, email: me }); return J(r.ok ? 200 : 400, r, C);
    }
    /* patch PMLSA (owner 12/18): 📞 add the caller's number to an LSA lead marked "📵 No phone number" (the office, an admin, the Marketing
       Manager, and — LSASENDNOPH — the PM who has the lead) → the mark clears, its To-Do closes, it is a normal lead */
    if (qs.lsaphone && m === 'POST') {
      const mk = who.ok && (who.marketing === true || /marketing/i.test(String(who.role || '') + ' ' + String(who.profile || '')));
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      b.leadId = s(b.leadId).replace(/^LEADIN-/, 'LI-'); let his = false; if (!(who.admin || who.office || mk)) { const x0 = await require('./_lib/smsalert.js')._D.inboxLead(b.leadId); his = !!x0 && await require('./_lib/lsaopen.js').mayHear(who, x0); }
      if (!(who.admin || who.office || mk || his)) return J(403, { ok: false, error: 'Only an admin, the office, the Marketing Manager or the PM who has the lead can do this.' }, C);
      const r = await require('./_lib/pmlsa.js').addPhone(s(b.leadId), s(b.phone), { name: s(who.name), email: low(who.email) }); return J(r.ok ? 200 : 400, r, C);
    }
    /* patch PMLSA: ⚙ Settings → 🧹 Remove automatic PM assignments — admins only (by role). GET = preview; POST { op: 'apply', keys } / { op: 'undo' } */
    if (qs.pmclean) {
      if (!who.admin) return J(403, { ok: false, error: 'Admins only.' }, C);
      const PL = require('./_lib/pmlsa.js');
      if (m === 'GET') return J(200, await PL.preview(), C);
      if (m !== 'POST') return J(405, { ok: false, error: 'Method not allowed.' }, C);
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      const me = { name: s(who.name), email: low(who.email) };
      if (s(b.op) === 'apply') { const r = await PL.apply(Array.isArray(b.keys) ? b.keys.slice(0, 2000) : [], me); return J(r.ok ? 200 : 400, r, C); }
      if (s(b.op) === 'undo') { const r = await PL.undo(me); return J(r.ok ? 200 : 400, r, C); }
      return J(400, { ok: false, error: 'op: apply or undo' }, C);
    }
    if (qs.lsaleads || qs.lsaintake || qs.lsaassign || qs.lsapm) {
      const mktLsa = (who.ok && (who.marketing === true || /marketing/i.test(String(who.role || '') + ' ' + String(who.profile || ''))));   /* patch LSAMKTMARK: marketing marks Good / Bad like the office */
      if (!(who.admin || who.office || mktLsa)) return J(403, { ok: false, error: 'Only an admin, the office or marketing can do this.' }, C);
      const SA = require('./_lib/smsalert.js');
      let b = {}; if (m === 'POST') { try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); } }
      const me = { name: s(who.name), email: low(who.email), admin: !!who.admin, office: !!who.office || mktLsa, marketing: mktLsa };
      const mktOnly = mktLsa && !who.admin && !who.office;   /* LSAMM (owner 12/7): the Marketing Manager may assign an UNASSIGNED lead — never BAD / junk */
      if (mktOnly && (qs.lsaintake || qs.lsapm)) return J(403, { ok: false, error: 'The Marketing Manager can assign an unassigned lead or mark it ⭐ rated in Google.' }, C);
      if (mktOnly && qs.lsaassign && m === 'POST') { if (s(b.verdict) === 'bad') return J(403, { ok: false, error: 'The Marketing Manager cannot mark a lead bad — the PM, the office and the owners do.' }, C);
        const x0 = await SA._D.inboxLead(s(b.leadId)); if (x0 && (s(x0.pm) || s(x0.estimator))) return J(409, { ok: false, error: 'This lead already has a PM.' }, C);
        if (s(b.pmEmail)) return J(403, { ok: false, error: 'Only the office or an admin gives a lead to a PM (owner 12/18). Rate it in Google LSA — ⭐ Rated in Google ✓.' }, C);   /* patch PMLSA */
        const r = await SA.lsaAssign(b, { name: 'Marketing Manager', email: low(who.email), marketing: true }); return J(r.ok ? 200 : 400, r, C); }
      if (qs.lsaleads && m === 'GET') {
        const [items0, pms, dpm, own] = await Promise.all([SA.lsaList(+qs.days || 30), SA.lsaPms(), SA.lsaDefaultPm(), SA.loadOwners()]);
        let items = items0; if (mktOnly) { const LR = require('./_lib/lsarate.js'), c = await LR.cfg(); items = items0.map(x => LR.redactRow(x, c)); }   /* LSAMM: the Marketing Manager's copy is redacted (no customer name, full phone, address, recording) */
        return J(200, { ok: true, items, pms, defaultPm: dpm ? dpm.id : '', defaultPmName: dpm ? dpm.name : '', defaultPmAuto: !!(dpm && dpm.auto), admin: !!who.admin, office: !!who.office || mktLsa, marketing: mktLsa, assign: !!(who.admin || who.office || mktLsa), owners: own.map(x => ({ slot: x.slot, name: x.name })) }, C);
      }
      if (qs.lsaintake && m === 'POST') { const r = await SA.lsaIntake(b, me); return J(r.ok ? 200 : 400, r, C); }
      if (qs.lsaassign && m === 'POST') {
        if (s(b.verdict) === 'bad' && !who.admin) { const r = await SA.lsaIntake(Object.assign({}, b, { rating: 'bad', desc: s(b.reason) }), me); return J(r.ok ? 200 : 400, r, C); }   /* the office's BAD (LSAFLOW2: BAD now + the dispute To-Do) */
        /* LEADWATCH (owner 11/19: "if the owners haven't assigned a lead within 24 h it goes to the office to assign … the office may assign
           leads"): the office role assigns too (the PM gets his text as usual) — replaces LSAFLOW2's owners-only rule */
        const r = await SA.lsaAssign(b, me); return J(r.ok ? 200 : 400, r, C);
      }
      if (qs.lsapm && m === 'POST') { if (!who.admin) return J(403, { ok: false, error: 'Only an admin changes the default PM.' }, C); const r = await SA.lsaSetDefaultPm(b.id, who.email); return J(r.ok ? 200 : 400, r, C); }
      return J(405, { ok: false, error: 'Method not allowed.' }, C);
    }
    /* NOTIFYPROF: 🔔 Notifications & approvals on an employee's profile — GET ?nprefs=1&email= (yourself, or anyone for an admin / the
       office); POST ?nprefs=1 { email, patch } changes ONE person's row (approval duties: admins only); POST ?nprefs=1&welcome=1 { email }
       (admins): "📨 Send welcome text"; GET ?nprefs=1&cell=<email>: does this person have a cell for texts (any signed-in staff) */
    if (qs.nprefs) {
      if (!who.ok) return J(403, { ok: false, error: 'Sign in first.' }, C);
      const SA = require('./_lib/smsalert.js');
      if (m === 'GET' && qs.cell) { const ph = await SA.cellOf(s(qs.cell)); return J(200, { ok: true, email: low(qs.cell), hasCell: !!ph }, C); }
      let b = {}; if (m === 'POST') { try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); } }
      const target = low((m === 'POST' ? b.email : qs.email) || who.email);
      const self = target === low(who.email), boss = !!(who.admin || who.office);
      if (!self && !boss) return J(403, { ok: false, error: 'You can see only your own notifications.' }, C);
      if (m === 'POST' && qs.welcome) {   /* WELCOMEPROFILE: admins and the office (by role); { preview: true } = the exact text, nothing sent; { id } = a person with no company e-mail */
        if (!boss) return J(403, { ok: false, error: 'Only an admin or the office sends the welcome text.' }, C);
        const r = await SA.welcome(s(b.id) && !s(b.email) ? s(b.id) : target, who.email, { preview: !!b.preview, byId: !!s(b.id) && !s(b.email), byAdmin: !!who.admin }); return J(200, r, C);
      }
      if (m === 'POST') { const r = await SA.savePerson(target, b.patch || {}, { email: low(who.email), admin: !!who.admin, office: !!who.office }); if (!r.ok) return J(r.code || 400, r, C); }
      let v = await SA.personView(target); if (!v) return J(404, { ok: false, error: 'Not an active staff member.' }, C);
      /* PHONESAVE: a cell that is only in the alerts settings goes onto the CRM record (the person, an owner or the office — by role) */
      if (v.cell && v.cell.alerts && !v.cell.crm && (self || boss)) { try { await SA.usersPhone(target, v.cell.alerts, who.email); v = (await SA.personView(target)) || v; } catch (e) {} }
      return J(200, Object.assign({ ok: true, canAppr: !!who.admin, canEdit: self || boss, canWelcome: !!(who.admin || who.office), self }, v), C);
    }
    /* patch SMSALERT: Admin → 📱 Text alerts to cell phones (admins) — gc_lead_inbox_kv "gc_sms_alerts" */
    if (qs.alerts) {
      if (!(who.admin || who.office)) return J(403, { ok: false, error: 'Only an admin or the office can change the text alerts.' }, C);   /* patch OFFICEFULL */
      const SA = require('./_lib/smsalert.js');
      if (m === 'GET') {
        let pp = await SA._D.people(), staff = SA.staffList(pp); const set = await SA.load();
        /* PHONESAVE: cells saved here before (alerts settings only) are copied onto the CRM records once (owners / the office) */
        { let healed = 0; for (const x of staff) { const ph = String((set.people[x.email] || {}).phone || '').replace(/\D/g, '').slice(-10); if (!x.phone && ph.length === 10) { try { const r = await SA.usersPhone(x.email, ph, who.email); if (r && r.changed) healed++; } catch (e) {} } }
          if (healed) { pp = await SA._D.people(); staff = SA.staffList(pp); } }
        const roles = [{ key: SA.ROLE_MIT, name: 'Mitigation manager', holders: SA.mitigationHolders(pp).map(x => ({ name: x.name, email: x.email, phone: x.phone })) }];
        let paused = true; try { paused = await require('./_lib/pause').isPaused(); } catch (e) {}
        let mmv = { count: 0, cell: 0 }; try { const mg = await require('./_lib/lsarate.js').managers(pp); mmv = { count: mg.length, cell: mg.filter(x => x.cell).length }; } catch (e) {}   /* LSAMM: the Marketing Manager row (by profile; title only) */
        return J(200, { ok: true, mm: mmv, settings: SA.viewSettings(set, pp), staff, roles, types: SA.TYPES, ready: MC().ready(), from: S.tidy(env('TWILIO_FROM_ALERTS') || env('TWILIO_FROM')), paused, costCents: 1 }, C);
      }
      if (m === 'POST') {
        let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
        const v = await SA.save(b.settings || b, who.email);
        let view = v; try { view = SA.viewSettings(v, await SA._D.people()); } catch (e) {}   /* NOTIFYPROF */
        return J(200, { ok: true, settings: view }, C);
      }
    }
    if (qs.settings || qs.try) {
      if (!(who.admin || who.office)) return J(403, { ok: false, error: 'Only an admin or the office can change the automatic answers.' }, C);   /* patch OFFICEFULL */
      if (m === 'GET' && qs.settings) return J(200, { ok: true, settings: await getSettings(), defaults: S.DEFAULT_RULES, number: number() }, C);
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      if (m === 'POST' && qs.settings) {
        const v = S.settings(b.settings || b);   /* cleaned: staff-only relay list, known fields only */
        v.by = low(who.email); v.at = nowIso();
        await L().kvCas(S.SETTINGS_KEY, () => v);
        await publishNumbers(v);   /* patch SMSROUTE */
        return J(200, { ok: true, settings: v }, C);
      }
      if (m === 'POST' && qs.try) {
        const set = S.settings(b.settings || await getSettings()), text = s(b.text).slice(0, 600), pid = s(b.pid);
        let rule = S.pickRule(text, set, { pid });
        if (!rule && b.ai === true) rule = await S.aiPick(text, set, { pid }, require('./_lib/ai.js'));
        const B = require('./_lib/brand.js');
        const ctx = { address: B.companyAddress(), billing: B.billingEmail ? B.billingEmail() : 'billing@grayco-cs.com', first: 'Pat', job: pid ? 'the job' : '', pm: '', visit: null };
        ctx.nextVisit = S.nextVisitText(ctx);
        const reply = rule ? S.safe(rule.id === 'status' ? ctx.nextVisit : S.fill(rule.answer, ctx)) : (set.fallbackOn ? S.FALLBACK : '');
        return J(200, { ok: true, rule: rule ? rule.id : '', label: rule ? rule.label : '', reply, alert: !!(rule && rule.alert), lead: !!(rule && rule.lead) }, C);
      }
    }
    return J(400, { ok: false, error: 'Bad request.' }, C);
  } catch (e) { return J(503, { ok: false, error: 'Texting is busy — try again (' + s(e && e.message) + ').' }, C); }
};
exports._t = { send, number, staffPhone, pickFrom, shareText, phoneTextInfo, estSend };   /* patch ESTSEND: + estSend */   /* patch PHONETEXT: + phoneTextInfo */   /* patch FIELDSIMPLE: + shareText */
/* patch OWNERDEC C: a text to a person whose texts are switched off → 409 "send anyway?" (inline on the page); "Yes" sends again with
   contactOffOk: true and goes through (logged) */
{ const _handler = exports.handler, CP = require('./_lib/contactpref.js');
  exports.handler = function(event){
    const qs = (event && event.queryStringParameters) || {};
    if (!qs.send && !qs.share && !qs.estsend) return _handler(event);   /* patch ESTSEND: 📲 Text customer on an estimate too */   /* patch FIELDSIMPLE: a 💬 Text of papers is a text too */
    return CP.gate(event, _handler, { auth: function(ev){ return T().staffAuth(ev); }, headers: function(ev){ return cors(ev); },
      collect: function(b){ return { phones: [b.to] }; } });
  }; }
/* patch NOMASS: what a signed-in staff member sends from here is their own click (12 people an hour with the same message; the rest wait on one card) */
exports.handler = require('./_lib/custquiet.js').personWrap(exports.handler);
