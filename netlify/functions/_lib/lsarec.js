/* ============================================================================
   GrayCo — LSAREC: every Google LSA call becomes a lead with the caller's number, time, length, job type, the call
   recording and its transcript.   netlify/functions/_lib/lsarec.js

   Owner (11/19): "can you transcribe these Google LSA leads to get the info from them, phone numbers etc so we know what
   the leads are, can you also have the recording for us, the voicemail or phone recording from Brittany".

   What Google's "New call from a potential customer" e-mail has: the date and time, GrayCo's Google customer ID and a
   "View Details" link (c.gle). No caller number, no length, no job type, no recording. So the details come from:

   1. GOOGLE ADS API (Local Services) — connected once in Marketing → Connect → "Google LSA phone numbers" (_lib/mkt2.js; the CRM's own Google
      client, the sign-in sealed in the service-only gc_ads_tokens; no developer token, Google ended those on 9 Sept 2026).
      local_services_lead gives the caller's number (and its extension when it is a Google tracking number), name (when Google has it),
      category / service, lead type, status, charged or not and the time; local_services_lead_conversation gives each call's length and
      Google's call recording link. Each lead is matched to the lead inbox (by Google lead id, then by number, then by the call time ±3 min —
      when two could be the one, none is guessed and the lead gets a note); a call that is not there yet becomes a Google LSA lead.
      Read-only: the CRM never changes anything in Google. patch LSAGOOGLE (12/28): the first run after connecting reads 30 days and fills the
      number on every lead that has none, without a text to anybody (firstRun).
   2. THE OFFICE LINE'S CALL LOG (Twilio, gc_lead_inbox_kv "gc_call_log", missed-call.js) — an LSA lead with no number gets
      the call that came in from 2 minutes before to 4 minutes after Google's time (as website-intake.js lsaCaller does),
      re-checked every run, so a lead filed before the call log row was written still gets it.
   3. WESLEY'S MAILBOX (read-only Gmail, _lib/gmail.js, only when GOOGLE_SA_EMAIL / GOOGLE_SA_KEY are set): Google's call
      e-mails are read straight from the mailbox (LSA_MAILBOX, default Owner 1's mailbox by role — _lib/owners.js) and filed like a forward
      to leads@ — no Gmail filter needed.
   4. RECORDINGS (Twilio) — when ⚡ Automations "Record office-line calls" / "Voicemail on missed calls" are ON
      (both OFF by default), missed-call.js asks Twilio to record; Twilio's recording callback lands in onRecording():
      the recording id goes on the call log row and on the lead(s) of that call (the missed-call lead, the LSA lead
      matched to that call). The audio stays in Twilio; staff play it through call-recording.js (signed in, staff only).
   5. TRANSCRIPTS — voice-intake.js's transcriber (OPENAI_API_KEY or DEEPGRAM_API_KEY). Automatic for new recordings when a
      key is set (⚡ "Transcribe call recordings", ON by default), and a 📝 Transcribe button on the lead. A short
      summary (Claude, when ANTHROPIC_API_KEY is set; else the first words) shows on the lead card.

   Staff only: nothing here is ever shown to a customer, a sub or the public; the recordings are fetched only by a signed-in
   staff member (call-recording.js) and only for a recording that belongs to that lead.
   State: gc_lead_inbox_kv "gc_lsa_sync" (last run, what Google answered, the Gmail ids already read).
   ========================================================================== */
'use strict';
const crypto = require('crypto');

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function digits(v){ return s(v).replace(/\D/g, ''); }
function phone10(v){ const d = digits(v); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function tidy(v){ const d = phone10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function L(){ return require('../bid-inbox.js')._lib; }
function WI(){ return require('../website-intake.js'); }
function VI(){ return require('../voice-intake.js'); }

const STATE_KEY = 'gc_lsa_sync', LOG_KEY = 'gc_call_log', INBOX = 'gc_lead_inbox';
const RSID = /^RE[0-9a-f]{32}$/;
const CT = 'America/Chicago';
const WIN_BEFORE = 120e3, WIN_AFTER = 240e3;   /* the office call log: 2 min before to 4 min after Google's time */
const MATCH_MS = 180e3;                       /* Google API lead ↔ an inbox lead by time: ±3 min */

/* everything outside this file goes through _D (the tests swap it) */
const LN = () => require('./leadname.js');   /* patch LEADNAME */
const _D = {
  now: () => Date.now(),
  env: k => s(process.env[k]),
  fetch: (u, o) => globalThis.fetch(u, o),
  kvGet: k => L().kvGet(k),
  kvCas: (k, f) => L().kvCas(k, f),
  isOn: k => require('./automations.js').isOn(k),
  gads: () => require('./mkt2.js')._g,
  transcriber: () => VI()._transcriber(),
  transcribe: (b64, mime) => VI()._transcribe(b64, mime),
  ai: () => require('./ai.js'),
  fileLead: (f, extra) => WI()._lib.fileLead(f, extra),
  alertLead: rec => WI()._lib.alertLead(rec),
  gmail: () => require('./gmail.js'),
  fromEmail: mail => WI().fromEmail(mail),
  /* LSADIRECT (owner 11/19): the number / a recording / the transcript reached an LSA lead after its text → one short follow-up text */
  /* LSATEXT2: the admin-role people (by role) and the in-CRM 🔔 (stafftext.js) for a failing sync */
  admins: async () => { const P = await require('./smsalert.js')._D.people(); return require('./owners.js').admins(arr(P && P.users), arr(P && P.staff)).map(x => low(x.email)).filter(Boolean); },
  bell: (emails, o) => require('./stafftext.js').bell(emails, o),
  /* patch LSAGOOGLE: our own numbers; the lead on the CRM's Leads list; the "no phone number" to-dos */
  own: async () => { try { return await WI()._lib.ownNumbers(); } catch (e) { return {}; } },
  leadsRead: () => require('./pmlsa.js')._D.leadsRead(),
  leadsUpdate: fn => require('./pmlsa.js')._D.leadsUpdate(fn),
  todosDone: (ids, why) => require('./pmlsa.js')._D.done(ids, why),
  /* patch VMCRM: who called (their job), the file kept in the CRM, and the note in Messages */
  customer: async ph => WI()._lib.findCustomer({ phone: ph, email: '' }),
  putAudio: async (buf, mime) => { const sha = require('crypto').createHash('sha256').update(buf).digest('hex'), url = s(process.env.SUPABASE_URL).replace(/\/$/, ''), key = s(process.env.SUPABASE_SERVICE_KEY);
    const r = await globalThis.fetch(url + '/storage/v1/object/crm-files/' + sha + '.mp3', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': mime, 'x-upsert': 'false' }, body: buf });
    if (!r.ok && r.status !== 409) { let x = ''; try { x = await r.text(); } catch (e) {} if (!/exist|duplicate|409/i.test(x)) throw new Error('storage ' + r.status); }
    return { ref: 'sb:crm-files/' + sha + '.mp3', sha }; },
  postMsg: async msg => { const has = l => l.some(m => m && s(m.id) === msg.id); return require('../portal.js')._core.kvListUpdate('gc_job_messages', l => has(l) ? null : { list: l.concat([msg]), check: has }); },
  pm: async name => require('../portal.js')._core.pmByName(name),
  followUp: async ids => { const out = []; for (const id of [].concat(ids || []).filter(Boolean).slice(0, 10)) { try { out.push(await require('./smsalert.js').lsaFollowUp(id)); } catch (e) { out.push({ error: s(e && e.message) }); } } return out; }
};
async function fu(ids){ try { const l = [].concat(ids || []).filter(Boolean); return l.length ? await _D.followUp(l) : []; } catch (e) { return []; } }

/* ── time ── */
/* a wall-clock time in Central (America/Chicago), or in another time zone → ms */
function centralMs(y, mo, d, h, mi, sec, tz){
  const guess = Date.UTC(+y, +mo - 1, +d, +h, +mi, +(sec || 0)), at = ms => { const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: tz || CT, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(ms)).forEach(x => { p[x.type] = +x.value; }); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms; };
  try { const o = at(guess), t = guess - o, o2 = at(t); return o2 === o ? t : guess - o2; } catch (e) { return guess + 6 * 3600e3; }
}
/* "11/18/2026" + "8:21 AM" → ms (Central) */
function mdyMs(dmy, hm){
  const d = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s(dmy)), h = /^(\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(s(hm).replace(/\s+/g, ' '));
  if (!d || !h) return NaN;
  let hr = parseInt(h[1], 10) % 12; if (/p/i.test(h[3])) hr += 12;
  return centralMs(d[3], d[1], d[2], hr, h[2]);
}
/* Google Ads "2026-11-18 08:21:36" (the ads account's own time zone, which Google tells us; Central when unknown; GOOGLE_ADS_TZ_UTC=1 if it is UTC) → ms */
function gadsMs(v, tz){
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s(v)); if (!m) return NaN;
  if (_D.env('GOOGLE_ADS_TZ_UTC') === '1') return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  return centralMs(m[1], m[2], m[3], m[4], m[5], m[6], tz);
}
function gadsStamp(ms, tz){   /* ms → "YYYY-MM-DD HH:MM:SS" in the account's time zone, for a GAQL WHERE */
  const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: tz || CT, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
    .formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; });
  return p.year + '-' + p.month + '-' + p.day + ' ' + (p.hour === '24' ? '00' : p.hour) + ':' + p.minute + ':' + p.second;
}
function ctLabel(ms){ try { return new Date(ms).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return new Date(ms).toISOString(); } }
function durLabel(sec){ sec = Math.round(+sec || 0); if (!sec) return ''; return sec < 60 ? sec + 's' : Math.floor(sec / 60) + 'm ' + String(sec % 60).padStart(2, '0') + 's'; }

/* ── what an inbox lead is ── */
function isLsa(x){ const ex = obj(x && x.leadExtra); return /google\s*lsa|local\s*services/i.test([x && x.source, ex.leadSource, ex.mkSource === 'Google LSA' ? 'google lsa' : ''].map(s).join(' ')) || !!ex.lsaCheck || !!ex.lsaLeadId; }
function leadPhone(x){ return phone10(obj(x && x.contact).phone || (x && x.phone)); }
function leadAt(x){ const t = Date.parse(obj(x && x.leadExtra).receivedAt || (x && (x.receivedAt || x.created || x.createdAt)) || ''); return isFinite(t) ? t : NaN; }
/* Google's call time on an LSA lead: leadExtra.lsaCallAt, else "on 11/18/2026 at 8:21 AM" in its text */
function callAtOf(x){
  const ex = obj(x && x.leadExtra); const t0 = Date.parse(s(ex.lsaCallAt)); if (isFinite(t0)) return t0;
  const txt = [x && x.scope, x && x.message, x && x.title].concat(arr(x && x.notes)).map(s).join('\n');
  const m = /\bon\s+(\d{1,2}\/\d{1,2}\/\d{4})\s+at\s+(\d{1,2}:\d{2}\s*[AP]M)/i.exec(txt);
  return m ? mdyMs(m[1], m[2]) : NaN;
}

/* ── 1. Google Ads API: Local Services leads ── */
function humanCat(v){
  v = s(v).replace(/^xcat:/i, '').replace(/^service_area_business_/i, '').replace(/^(home_services|hs)_/i, '').replace(/_/g, ' ').trim();
  return v ? v[0].toUpperCase() + v.slice(1) : '';
}
function lsaCustomers(tokens){
  const fixed = (_D.env('GOOGLE_ADS_LSA_CUSTOMER_ID') || _D.env('GOOGLE_ADS_CUSTOMER_ID')).split(',').map(digits).filter(x => x.length >= 8);
  if (fixed.length) return fixed;
  const l = arr(obj(obj(tokens).google).customers).filter(c => digits(c && c.id).length >= 8), lsa = l.filter(c => c.lsa);   /* the account(s) with Local Services, once we know which */
  return (lsa.length ? lsa : l).map(c => digits(c.id)).slice(0, 10);
}
async function apiStatus(){
  let G = null; try { G = _D.gads(); } catch (e) { G = null; }
  if (!G) return { configured: false, connected: false, customers: [] };
  const conf = !!G.configured(); let t = {}; try { t = await G.tokens(); } catch (e) { t = {}; }
  const g = obj(obj(t).google), tz = {}; arr(g.customers).forEach(c => { if (c && s(c.tz)) tz[digits(c.id)] = s(c.tz); });
  return { configured: conf, connected: conf && !!g.refresh, customers: lsaCustomers(t), tz, connectedAt: s(g.connectedAt), as: s(g.as), names: arr(g.customers).filter(c => c && c.lsa).map(c => s(c.name)).filter(Boolean), known: !!s(g.customersAt), lsa: arr(g.customers).some(c => c && c.lsa), customersAt: s(g.customersAt) };
}
const Q_LEADS = 'SELECT local_services_lead.id, local_services_lead.category_id, local_services_lead.service_id, local_services_lead.contact_details, local_services_lead.lead_type, local_services_lead.lead_status, local_services_lead.creation_date_time, local_services_lead.lead_charged FROM local_services_lead WHERE local_services_lead.creation_date_time >= \'%S\'';
const Q_CONV = 'SELECT local_services_lead_conversation.id, local_services_lead_conversation.conversation_channel, local_services_lead_conversation.participant_type, local_services_lead_conversation.lead, local_services_lead_conversation.event_date_time, local_services_lead_conversation.phone_call_details.call_duration_millis, local_services_lead_conversation.phone_call_details.call_recording_url, local_services_lead_conversation.message_details.text FROM local_services_lead_conversation WHERE local_services_lead_conversation.event_date_time >= \'%S\'';
/* rows from Google (v26) → [{ id, customer, type, category, service, job, phone, ext (a Google tracking number needs it), name, status, charged, at, calls: [{ at, durSec, recUrl }], texts: [] }] */
function shapeLeads(cid, leadRows, convRows, tz){
  const by = {};
  arr(leadRows).forEach(r => { const x = obj(r.localServicesLead), c = obj(x.contactDetails), id = s(x.id); if (!id || s(x.leadStatus) === 'WIPED_OUT') return;   /* Google wiped the caller's details (the customer asked for it): nothing to take */
    const cat = humanCat(x.categoryId), svc = humanCat(x.serviceId);
    by[id] = { id, customer: cid, type: s(x.leadType), category: cat, service: svc, job: [cat, svc && low(svc) !== low(cat) ? svc.toLowerCase() : ''].filter(Boolean).join(' — '),
      phone: phone10(c.phoneNumber), ext: digits(c.phoneNumberExtension).slice(0, 8), name: s(c.consumerName), email: low(c.email), status: s(x.leadStatus), charged: x.leadCharged === true, at: gadsMs(x.creationDateTime, tz), calls: [], texts: [] }; });
  arr(convRows).forEach(r => { const v = obj(r.localServicesLeadConversation), id = s(v.lead).split('/').pop(); const L0 = by[id]; if (!L0) return;
    const ch = s(v.conversationChannel), at = gadsMs(v.eventDateTime, tz);
    if (ch === 'PHONE_CALL') { const pc = obj(v.phoneCallDetails), u = s(pc.callRecordingUrl); L0.calls.push({ at, durSec: Math.round((+pc.callDurationMillis || 0) / 1000), recUrl: /^https:\/\//.test(u) ? u : '' }); }
    else if (s(obj(v.messageDetails).text) && s(v.participantType) === 'CONSUMER') L0.texts.push(clip(obj(v.messageDetails).text, 400)); });
  return Object.keys(by).map(k => by[k]).sort((a, b) => (a.at || 0) - (b.at || 0));
}
async function apiPull(days){
  let st = await apiStatus();
  if (!st.configured) return { ok: false, why: 'not_configured', step: 'setup', leads: [] };
  if (!st.connected) return { ok: false, why: 'not_connected', step: 'connect', leads: [] };
  const G = _D.gads();
  /* which ads account: found once after connecting; looked up again once a day while none of them has Local Services */
  if (typeof G.customers === 'function' && (!st.customers.length || (st.known && !st.lsa && _D.now() - Date.parse(st.customersAt) > 864e5))) {
    try { await G.customers(true); st = await apiStatus(); } catch (e) { return { ok: false, why: 'refused', step: s(e && e.step), error: clip(e && e.message, 200), leads: [] }; }
  }
  if (!st.customers.length) return { ok: false, why: 'no_customer', step: 'account', leads: [] };
  let at = ''; try { at = await G.access(); } catch (e) { return { ok: false, why: 'refused', step: s(e && e.step), error: clip(e && e.message, 200), leads: [] }; }
  const from = _D.now() - Math.max(1, Math.min(30, days || 7)) * 864e5, out = [], errors = []; let step = '';
  for (const cid of st.customers) {
    const tz = s(obj(st.tz)[cid]), since = gadsStamp(from, tz);
    try {
      const lr = await G.query(at, cid, Q_LEADS.replace('%S', since));
      let cr = []; try { cr = await G.query(at, cid, Q_CONV.replace('%S', since)); } catch (e) { errors.push(cid + ' calls: ' + clip(e && e.message, 160)); }
      shapeLeads(cid, lr, cr, tz).forEach(x => out.push(x));
    } catch (e) { errors.push(cid + ': ' + clip(e && e.message, 200)); step = step || s(e && e.step); }
  }
  if (!step && !errors.length && !out.length && st.known && !st.lsa) step = 'account';   /* a Google sign-in with no Local Services on it */
  return { ok: !errors.length || out.length > 0, why: errors.length && !out.length ? 'refused' : '', step: out.length ? '' : step, leads: out, errors };
}
/* the Google lead's best call (longest) */
function bestCall(g){ return arr(g.calls).slice().sort((a, b) => (b.durSec || 0) - (a.durSec || 0))[0] || null; }
/* one read-and-write of the lead inbox; what a rule needs besides it (our own numbers, the call log, numbers typed on the Leads list) is read only
   when a lead really asks for it: fn(list, need) */
const LOADS = { own: async () => { try { return obj(await _D.own()); } catch (e) { return {}; } }, calls: () => callLog(), typed: () => typedOnLeads() };
async function inboxCas(fn){
  const H = {}, need = k => { if (H[k] === undefined) { const e = new Error('ask'); e.ask = k; throw e; } return H[k]; };
  for (let i = 0; i < 5; i++) { let ask = ''; const r = await _D.kvCas(INBOX, v => { ask = ''; try { return fn(arr(v), need); } catch (e) { if (!e.ask) throw e; ask = e.ask; return undefined; } }); if (!ask) return r; H[ask] = await LOADS[ask](); }
  return null;
}
/* a Google tracking number only reaches the caller with its extension: it is kept as "(901) 555-0100 ext. 013" (Google's page: ContactDetails) */
function showPhone(ph, ext){ return ph ? tidy(ph) + (ext ? ' ext. ' + ext : '') : ''; }
function pkey(ph, ext){ return ph && ph.length === 10 ? ph + '#' + (ext || '') : ''; }
function leadKey(x){ const ex = obj(x && x.leadExtra), p = leadPhone(x); return p.length === 10 ? pkey(p, '') : s(ex.lsaPhoneExt) ? pkey(phone10(ex.lsaPhone), s(ex.lsaPhoneExt)) : ''; }
/* the number on a lead, however it is written ('' = none). byGoogle: ours from Google with an extension, so a real number may take its place */
function numberOf(x){ const ex = obj(x && x.leadExtra), v = [obj(x && x.contact).phone, x && x.phone, ex.phone, ex.callerPhone].map(s).filter(y => digits(y).length >= 7)[0] || ''; return { v, byGoogle: !!v && !!s(ex.lsaPhoneExt) && v === showPhone(phone10(ex.lsaPhone), s(ex.lsaPhoneExt)) }; }
function hasId(x, id){ const ex = obj(x && x.leadExtra); return s(ex.lsaLeadId) === id || arr(ex.lsaIds).indexOf(id) >= 0; }
/* Google's leads ↔ the inbox: the same Google id → the same number (2 days) → the call time ±3 min (an LSA call lead). By time only when
   exactly one lead and exactly one Google call fit: with two, nothing is guessed. → { hits: [[g, lead]], amb: [[lead, [g, g]]], left: [g] } */
function matchAll(list, gl){
  const live = arr(list).filter(x => x && !x.deleted && !x.mergedInto && isLsa(x)), hits = [], used = new Set(), rest = [], left = [], amb = [], unsure = new Set();
  gl.forEach(g => {
    let x = arr(list).find(y => y && !y.deleted && !y.mergedInto && hasId(y, g.id));
    if (!x && pkey(g.phone, g.ext)) { const far = y => Math.abs((leadAt(y) || g.at) - (g.at || 0)); x = live.filter(y => leadKey(y) === pkey(g.phone, g.ext) && far(y) < 2 * 864e5).sort((a, b) => far(a) - far(b))[0]; }
    if (x) { hits.push([g, x]); used.add(x); } else rest.push(g);
  });
  const pool = live.filter(x => !used.has(x) && !s(obj(x.leadExtra).lsaLeadId) && isFinite(callAtOf(x))), near = (x, g) => isFinite(g.at) && Math.abs(callAtOf(x) - g.at) <= MATCH_MS;
  rest.forEach(g => {
    const c = pool.filter(x => near(x, g)); if (!c.length) { left.push(g); return; }
    if (c.length === 1 && rest.filter(o => near(c[0], o)).length === 1) { hits.push([g, c[0]]); return; }
    unsure.add(g); c.forEach(x => { let a = amb.find(y => y[0] === x); if (!a) amb.push(a = [x, []]); a[1].push(g); });
  });
  return { hits, amb, left };
}
function matchInbox(list, g, all){ const h = matchAll(list, all || [g]).hits.find(y => y[0] === g); return h ? h[1] : null; }
/* two calls at about the same time: the lead says so and shows the numbers, a person picks (nothing is saved as the caller's number) */
function noteAmb(x, gs){
  const l = gs.filter(g => g.phone).map(g => showPhone(g.phone, g.ext) + ' at ' + (ctLabel(g.at).split(', ')[1] || '')); if (!l.length || numberOf(x).v) return false;
  const line = '📍 Google has more than one call at about this time: ' + l.join(' and ') + '. Listen in Google to see which one is this lead, then add the number.';
  if (arr(x.notes).some(n => s(n) === line)) return false; x.notes = arr(x.notes).concat([line]).slice(-60); x.updatedAt = new Date(_D.now()).toISOString(); return true;
}
/* put Google's details on an inbox lead (in place); → true when something changed. o.bad(): numbers the call log shows that are no caller's */
function enrich(x, g, o){
  const ex = Object.assign({}, obj(x.leadExtra)), before = JSON.stringify([x.contact, ex, x.title]);
  const c = bestCall(g), again = !!s(ex.lsaLeadId) && s(ex.lsaLeadId) !== g.id;   /* the same caller called twice: one lead, both Google ids (the first one's details stay) */
  if (again) { if (arr(ex.lsaIds).indexOf(g.id) < 0) ex.lsaIds = arr(ex.lsaIds).concat([g.id]).slice(-10); if (c && c.recUrl && !s(ex.lsaRecUrl)) ex.lsaRecUrl = c.recUrl; }
  else {
    Object.assign(ex, { lsaLeadId: g.id, lsaLeadType: g.type, lsaStatus: g.status, lsaCharged: g.charged, lsaCustomer: g.customer });
    if (g.category) ex.lsaCategory = g.category; if (g.service) ex.lsaService = g.service; if (g.job) ex.lsaJob = g.job;
    if (isFinite(g.at) && !s(ex.lsaCallAt)) ex.lsaCallAt = new Date(g.at).toISOString();
    if (c) { if (c.durSec) ex.lsaDurSec = c.durSec; if (c.recUrl) ex.lsaRecUrl = c.recUrl; }
    if (g.texts.length) ex.lsaTexts = g.texts.slice(-5);
    if (g.type === 'PHONE_CALL' && !ex.lsaCall) ex.lsaCall = true;
  }
  const contact = Object.assign({}, obj(x.contact));
  if (g.phone.length === 10) {   /* a number somebody typed is never replaced */
    const n = numberOf(x), logWas = s(ex.lsaPhoneFrom) === 'office call log' && !x.phoneAddedBy && phone10(n.v) !== g.phone && !!(o && o.bad && o.bad()[phone10(n.v)]);
    if (!n.v || logWas || (n.byGoogle && (!g.ext || g.ext !== s(ex.lsaPhoneExt)) && !again)) {
      contact.phone = showPhone(g.phone, g.ext); ex.lsaPhoneFrom = 'google';
      if (g.ext) { ex.lsaPhone = g.phone; ex.lsaPhoneExt = g.ext; } else { delete ex.lsaPhone; delete ex.lsaPhoneExt; }
    }
  }
  if (g.name && (!s(contact.name) || /^Google LSA caller/i.test(s(contact.name)))) { contact.name = g.name; ex.contactName = g.name; if (!s(x.titleAuto) && /Google LSA caller/i.test(s(x.title))) x.title = clip(s(x.title).replace(/Google LSA caller(?: \([^)]*\)| \(\d{3}\) \d{3}-\d{4})?/i, g.name), 200); }
  if (!s(contact.email) && g.email) contact.email = g.email;
  /* patch LEADNAME: the robot's "New caller · …" → the caller's name once Google has it — only while the lead still has the robot's
     name and no person renamed it (titleAuto / a person's _fe.title stamp); never a phone number */
  if (LN().realName(g.name) && LN().mayRename(x, 'title', 'titleAuto')) { const nm = LN().nameFor({ name: g.name, at: g.at }); if (nm !== s(x.title)) { x.title = nm; x.titleAuto = nm; } }
  x.contact = contact; x.leadExtra = ex;
  const changed = JSON.stringify([x.contact, ex, x.title]) !== before;
  if (changed) { const line = '📍 Google LSA details: ' + [g.job, c && c.durSec ? durLabel(c.durSec) + ' call' : '', showPhone(g.phone, g.ext), g.charged ? 'charged' : ''].filter(Boolean).join(' · ') + '.';
    if (!arr(x.notes).some(n => s(n) === line)) x.notes = arr(x.notes).concat([line]).slice(-60); x.updatedAt = new Date(_D.now()).toISOString(); }
  return changed;
}
function newLeadForm(g){
  const c = bestCall(g), when = isFinite(g.at) ? ctLabel(g.at) : '';
  const msg = (g.type === 'PHONE_CALL' ? 'A potential customer called the office through Google Local Services' : g.type === 'MESSAGE' ? 'A potential customer messaged GrayCo through Google Local Services' : 'A Google Local Services ' + low(g.type || 'lead'))
    + (when ? ' on ' + when + ' (Central)' : '') + '.' + (g.job ? ' Job: ' + g.job + '.' : '') + (c && c.durSec ? ' Call length: ' + durLabel(c.durSec) + '.' : '') + (g.texts.length ? ' They wrote: “' + clip(g.texts[0], 300) + '”.' : '');
  return { type: 'estimate', name: g.name || (g.phone ? 'Google LSA caller ' + (g.ext ? showPhone(g.phone, g.ext).replace(/^\((\d{3})\) /, '$1-') : showPhone(g.phone)) /* LSAEXT: short, so a text (40 letters for a name) keeps the whole extension */ : 'Google LSA caller (' + (when.split(', ')[1] || when) + ')'), email: g.email, phone: g.ext ? '' : g.phone /* with an extension it goes on right after (enrich): never taken for the caller's own number */, address: '', city: '', state: '', zip: '',
    message: msg, company: '', service: g.service || g.category, property: '', bestTime: '', damageDate: '', carrier: '', claimFiled: '', claimNumber: '', project: '', bidDue: '', plansLink: '', buildings: '', plan: '', urgency: '' };
}
/* Google's leads → the inbox: enrich the ones we have, file the ones we do not (a new one texts the admins / goes to the office check
   like an e-mailed LSA call — only when it is recent: an older one is filed quietly, its note says so) */
async function applyApi(gl, o){
  o = o || {};   /* o.first: the first run after connecting — nobody is texted, older calls the CRM never had are not brought in · o.since: when Google was linked */
  const out = { enriched: 0, filed: 0, alerted: 0, skipped: 0, unsure: 0, older: 0, numbers: 0, ids: [], filled: [] };
  const todo = [], clr = [];
  const recentMs = (+(_D.env('LSA_ALERT_HOURS')) || 6) * 3600e3;
  await inboxCas((list, need) => {
    let changed = false; todo.length = clr.length = 0; out.enriched = out.unsure = 0; out.ids = []; out.filled = [];
    const M = matchAll(list, gl);
    M.hits.forEach(h => { const g = h[0], x = h[1]; let ch = false;
      if (g.phone && !numberOf(x).v && need('typed')[s(x.id)]) { x.contact = Object.assign({}, obj(x.contact), { phone: need('typed')[s(x.id)] }); x.rev = (+x.rev || 1) + 1; ch = true; }   /* typed on the lead's own page: that one stays */
      const was = numberOf(x).v; if (enrich(x, g, { bad: () => badOf(need('own'), need('calls'), list) })) ch = true;
      if (!ch) return; changed = true; if (out.ids.indexOf(s(x.id)) < 0) { out.enriched++; out.ids.push(s(x.id)); }
      const now2 = numberOf(x).v; if (now2 && now2 !== was) { x.rev = (+x.rev || 1) + 1; out.filled.push({ id: s(x.id), phone: now2, ext: s(obj(x.leadExtra).lsaPhoneExt), tel: s(obj(x.leadExtra).lsaPhone), was, open: openLead(x), pm: low(x.pmEmail), name: s(obj(x.contact).name) }); }
      if (o.first && now2 && s(obj(x.noPhone).at)) { const at = new Date(_D.now()).toISOString(); x.noPhoneWas = arr(x.noPhoneWas).concat([Object.assign({}, x.noPhone, { clearedAt: at, clearedBy: 'Google gave the number' })]).slice(-10); delete x.noPhone; clr.push(s(x.id)); } });   /* pmlsa.js sweep would text each PM one by one */
    M.amb.forEach(a => { out.unsure++; if (noteAmb(a[0], a[1])) changed = true; });
    M.left.forEach(g => todo.push(g));
    return changed ? list : undefined;
  });
  out.numbers = out.filled.length;
  if (clr.length) { try { await _D.todosDone(clr.map(id => 'LSANOPH_' + id), 'Google gave the number'); } catch (e) {} }
  for (const g of todo) {
    if (!/^(PHONE_CALL|MESSAGE|BOOKING|COUPON)$/.test(g.type) && g.type) { out.skipped++; continue; }
    const recent = isFinite(g.at) && _D.now() - g.at < recentMs;
    if (o.first && recent) continue;   /* the next run, 10 minutes later, brings it in the usual way */
    if (!recent && (o.first || (isFinite(o.since) && !(g.at >= o.since - recentMs)))) { out.older++; continue; }   /* from before we were linked, and not in the CRM: counted, not filed */
    const r = await _D.fileLead(newLeadForm(g), { sid: 'lsaapi|' + g.id, source: 'Google LSA', how: 'from Google Local Services (Google Ads API)', title: LN().nameFor({ name: g.name, at: g.at }), titleAuto: true /* patch LEADNAME: the caller's name, else "New caller · M/D h:mm AM" (never the number; "Google LSA" stays in source) */,
      notes: recent ? [] : ['Brought in from Google Local Services after the call (no text went out for it — it is older than ' + Math.round(recentMs / 3600e3) + ' hours).'],
      leadExtra: Object.assign({ mkSource: 'Google Ads', leadSource: 'Google LSA', lsaCheck: 'pending', lsaFromApi: true }, g.phone && !g.ext ? { lsaPhoneFrom: 'google' } : { lsaLeadId: g.id } /* no number of its own: never folded into another call by the time alone */, g.type === 'PHONE_CALL' ? { lsaCall: true } : {}, isFinite(g.at) ? { lsaCallAt: new Date(g.at).toISOString() } : {}) });
    if (!r || !r.id) continue;
    let rec = null; await _D.kvCas(INBOX, v => { const list = arr(v), x = list.find(y => y && s(y.id) === s(r.id)); if (!x) return undefined; const ch = enrich(x, g); rec = x; return ch ? list : undefined; });
    if (r.action === 'added') { out.filed++; if (g.phone) out.numbers++; out.ids.push(s(r.id)); if (recent) { try { await _D.alertLead(Object.assign({}, r.rec, rec && g.ext ? { contact: rec.contact, leadExtra: rec.leadExtra } : {})); out.alerted++; } catch (e) {} } }
    else if (r.action === 'merged') { out.enriched++; out.ids.push(s(r.id)); }
  }
  if (out.filled.length) await fillLeads(out.filled);
  const ids = out.ids.filter((id, i, a) => a.indexOf(id) === i);
  if (o.first) { await quiet(ids); out.told = await tellFirst(out.filled, o.key); } else out.followUp = await fu(ids);   /* LSADIRECT */
  out.filled = out.filled.map(f => ({ id: f.id }));   /* no numbers in what is kept about the run */
  return out;
}
function openLead(x){ return !/dismiss|merged|deleted|archived|lost/i.test(s(x && x.status)) && !(x && x.archived); }
function inboxIdOf(l){ return s(l && l.inboxId) || (/^LEADIN-/.test(s(l && l.id)) ? 'LI-' + s(l.id).slice(7) : ''); }
async function typedOnLeads(){ const by = {}; try { arr(await _D.leadsRead()).forEach(l => { const k = inboxIdOf(l), n = numberOf(l); if (k && n.v && !n.byGoogle) by[k] = n.v; }); } catch (e) {} return by; }
/* a lead already given to a PM is on the CRM's Leads list too: the number goes there as well */
async function fillLeads(filled){
  const by = {}; filled.forEach(f => { by[f.id] = f; });
  try { await _D.leadsUpdate(l => { const f = by[inboxIdOf(l)] || by[s(l && l.id)]; if (!f) return null; const n = numberOf(l); if (n.v && !n.byGoogle && n.v !== f.was) return null; if (n.v === f.phone) return null;
    const ex = Object.assign({}, obj(l.leadExtra), { lsaPhoneFrom: 'google' }); if (f.ext) { ex.lsaPhone = f.tel; ex.lsaPhoneExt = f.ext; } else { delete ex.lsaPhone; delete ex.lsaPhoneExt; }
    const rec = Object.assign({}, l, { contact: Object.assign({}, obj(l.contact), { phone: f.phone }), leadExtra: ex, rev: (+l.rev || 1) + 1, updatedAt: new Date(_D.now()).toISOString() }); if (s(l.phone)) rec.phone = f.phone;
    if (!f.pm) f.pm = low(l.pmEmail); if (!openLead(l) || /lost|won|archived/i.test(s(l.stage))) f.open = false; return { rec, info: 1 }; }); } catch (e) {}
}
/* the first run brings many numbers at once: no lead gets its "the number is in" text for it (smsalert.js lsaFollowUp looks at this mark) */
async function quiet(ids){
  if (!ids.length) return; const at = new Date(_D.now()).toISOString();
  await _D.kvCas('gc_sms_alerts_state', v => { const st = Object.assign({}, obj(v)), m = Object.assign({}, obj(st.lsaFu)); ids.forEach(id => { m[id] = Object.assign({}, obj(m[id]), { phone: true, rec: true, sum: true, at, first: true }); }); st.lsaFu = m; return st; }).catch(() => {});
}
/* one line in the app for each person, once: every admin, and a PM whose own lead got its number */
async function tellFirst(filled, key){
  const l = filled.filter(f => f.open), done = {}; if (!l.length) return 0; let n = 0;
  const say = async (em, k) => { em = em.map(low).filter(e => e && !done[e]); if (!em.length) return; em.forEach(e => { done[e] = 1; n++; }); try { await _D.bell(em, { kind: 'a_lead', key: 'lsafirst|' + key, title: '📞 Google gave ' + (k === 1 ? 'a phone number' : k + ' phone numbers'), body: k === 1 ? 'A Google lead that had no number has it now.' : k + ' Google leads that had no number have it now.', link: (_D.env('CRM_URL') || 'https://crm.grayco-cs.com').replace(/\/+$/, '') + '/#leads' }); } catch (e) {} };
  try { await say(await _D.admins(), l.length); } catch (e) {}
  const by = {}; l.forEach(f => { if (f.pm) by[f.pm] = (by[f.pm] || 0) + 1; }); for (const e of Object.keys(by)) await say([e], by[e]);
  return n;
}

/* ── 2. the office line's call log → LSA leads with no number ── */
async function callLog(){ try { const v = await _D.kvGet(LOG_KEY); return v && Array.isArray(v.calls) ? v.calls : []; } catch (e) { return []; } }
/* numbers the call log shows that are no caller: our own lines, and a number that came in with several different Google leads (Google's own
   forwarding number: "On some calls, Caller ID shows a Google number", support.google.com/google-ads/answer/2454052). times: Google's call times */
function sharedNumbers(calls, times){
  const by = {}, out = {}; arr(calls).forEach(c => { const ph = phone10(c && c.from), at = Date.parse(c && c.at); if (ph.length !== 10 || !isFinite(at)) return; arr(times).forEach(t => { if (at - t >= -WIN_BEFORE && at - t <= WIN_AFTER) (by[ph] = by[ph] || []).push(t); }); });
  Object.keys(by).forEach(k => { if (Math.max.apply(null, by[k]) - Math.min.apply(null, by[k]) > 30 * 60e3) out[k] = 1; }); return out;
}
function badOf(own, calls, list, extra){
  const t = arr(list).filter(x => x && !x.deleted && isLsa(x)).map(callAtOf).concat(extra || []).filter(isFinite), log = arr(calls).slice();
  arr(list).forEach(x => { const ex = obj(x && x.leadExtra), at = x && isLsa(x) ? callAtOf(x) : NaN; if (isFinite(at) && s(ex.lsaPhoneFrom) === 'office call log' && !x.phoneAddedBy) log.push({ from: obj(x.contact).phone, at: new Date(at).toISOString() }); });   /* the log keeps 200 calls: the older ones are on the leads */
  return Object.assign({}, own, sharedNumbers(log, t));
}
async function badNumbers(calls, at){ return badOf(await LOADS.own(), calls, await _D.kvGet(INBOX), [at]); }   /* website-intake.js lsaCaller */
function callFor(calls, t, bad){
  let best = null, bd = Infinity;
  arr(calls).forEach(c => { const ph = phone10(c && c.from), at = Date.parse(c && c.at); if (ph.length !== 10 || !isFinite(at) || (bad && bad[ph])) return; const dd = at - t; if (dd < -WIN_BEFORE || dd > WIN_AFTER) return; if (Math.abs(dd) < bd) { bd = Math.abs(dd); best = c; } });
  return best;
}
function recsOf(row){ return arr(row && row.recs).filter(r => r && RSID.test(s(r.rsid))); }
/* put a call log row on a lead (number, call sid, recordings) — in place; → changed */
function applyCall(x, row, how, bad){   /* bad: a number that is Google's or ours — the call's recording is kept, the number is not */
  const ex = Object.assign({}, obj(x.leadExtra)), before = JSON.stringify([x.contact, ex]), ph = phone10(row.from);
  if (ph.length === 10 && !(bad && bad[ph]) && leadPhone(x).length !== 10 && (!numberOf(x).v || numberOf(x).byGoogle)) { delete ex.lsaPhone; delete ex.lsaPhoneExt; x.contact = Object.assign({}, obj(x.contact), { phone: tidy(ph) }); ex.lsaPhoneFrom = how || 'office call log';
    if (/^Google LSA caller/i.test(s(obj(x.contact).name))) x.contact.name = 'Google LSA caller ' + tidy(ph); }
  if (s(row.sid) && !s(ex.callSid) && !s(ex.lsaCallSid)) ex.lsaCallSid = s(row.sid);
  if (s(row.outcome) && !s(ex.lsaCallOutcome)) ex.lsaCallOutcome = clip(row.outcome, 80);
  const have = arr(ex.callRecs), add = recsOf(row).filter(r => !have.some(h => h && h.rsid === r.rsid));
  if (add.length) ex.callRecs = have.concat(add.map(r => ({ rsid: r.rsid, kind: s(r.kind) || 'call', dur: +r.dur || 0, at: s(r.at) }))).slice(-5);
  x.leadExtra = ex;
  return JSON.stringify([x.contact, ex]) !== before;
}
async function matchCalls(days){
  const calls = await callLog(); if (!calls.length) return { matched: 0 };
  const since = _D.now() - (days || 3) * 864e5; let n = 0; const ids = [];
  await inboxCas((list, need) => {
    let changed = false; n = 0; ids.length = 0;
    list.forEach(x => {
      if (!x || x.deleted || x.mergedInto || !isLsa(x) || !(leadAt(x) >= since)) return;
      const ex = obj(x.leadExtra), sid = s(ex.lsaCallSid || ex.callSid), none = leadPhone(x).length !== 10;
      let row = sid ? calls.find(c => c && c.sid === sid) : null;
      if (!row && none) { const t = callAtOf(x); if (isFinite(t) && callFor(calls, t)) row = callFor(calls, t, badOf(need('own'), calls, list)); }
      if (row && applyCall(x, row, '', none ? badOf(need('own'), calls, list) : null)) { changed = true; n++; ids.push(s(x.id)); }
    });
    return changed ? list : undefined;
  });
  const f = await fu(ids);   /* LSADIRECT */
  return { matched: n, followUp: f };
}

/* ── 3. the LSA mailbox (read-only Gmail): LSA_MAILBOX, else Owner 1 by role ── */
async function mailPoll(state){
  let G = null; try { G = _D.gmail(); } catch (e) { G = null; }
  if (!G || !G.configured()) return { ok: false, why: 'gmail_not_set_up' };
  let box = low(_D.env('LSA_MAILBOX'));
  if (!box) { try { const O = require('./owners.js'), o = await O.load(); box = low((O.holder(o, 1) || {}).email); } catch (e) { box = ''; } }   /* NONAMES: Owner 1 by role; not set → no mailbox read (set LSA_MAILBOX or Owner 1) */
  if (!box) return { ok: false, why: 'no_lsa_mailbox' };
  const seen = obj(state.seen), out = { ok: true, read: 0, filed: 0, box };
  const ids = (await G.listIds(box, { q: 'from:localservices-noreply@google.com subject:"potential customer" newer_than:3d', max: 25 })).ids;
  for (const id of ids) {
    if (seen[id]) continue;
    try {
      const m = await G.full(box, id), row = m.row || {}, body = m.body || {};
      const r = await _D.fromEmail({ subject: s(row.subject), text: s(body.text) || s(body.html).replace(/<[^>]+>/g, ' '), html: s(body.html), from: { email: s(row.from), name: s(row.fromName) }, headers: {}, messageId: s(row.mid) || 'gmail:' + id, id, date: s(row.at) });
      seen[id] = new Date(_D.now()).toISOString(); out.read++; if (r && r.lead) out.filed++;
    } catch (e) { out.error = clip(e && e.message, 200); }
  }
  const cut = _D.now() - 10 * 864e5; Object.keys(seen).forEach(k => { if (Date.parse(seen[k]) < cut) delete seen[k]; });
  state.seen = seen;
  return out;
}

/* ── 4. recordings (Twilio's recording callback, missed-call.js ?event=recording) ── */
async function onRecording(p, qs){
  p = p || {}; qs = qs || {};
  const rsid = s(p.RecordingSid), callSid = s(qs.p) || s(p.CallSid), kind = s(qs.k) === 'vm' ? 'voicemail' : 'call';
  if (!RSID.test(rsid) || !/^CA[0-9a-f]{32}$/.test(callSid)) return { ok: false, why: 'bad ids' };
  if (s(p.RecordingStatus) && !/^completed$/i.test(s(p.RecordingStatus))) return { ok: true, skipped: s(p.RecordingStatus) };
  const rec = { rsid, kind, dur: Math.max(0, parseInt(p.RecordingDuration, 10) || 0), at: new Date(_D.now()).toISOString() };
  if (kind === 'call' && rec.dur < 3) return { ok: true, skipped: 'too short' };
  let row = null;
  await _D.kvCas(LOG_KEY, v => {
    v = v && typeof v === 'object' ? v : {}; const l = Array.isArray(v.calls) ? v.calls : [];
    row = l.find(x => x && x.sid === callSid);
    if (!row) { row = { sid: callSid, at: rec.at, from: phone10(p.From), outcome: kind === 'voicemail' ? 'voicemail' : 'recorded' }; l.push(row); }
    if (recsOf(row).some(r => r.rsid === rsid)) return undefined;
    row.recs = recsOf(row).concat([rec]).slice(-4); row.upd = rec.at;
    v.calls = l.slice(-200); return v;
  });
  if (kind === 'voicemail' && rec.dur >= 3) { try { await require('./leadvet.js').voicemail(row && row.from || p.From); } catch (e) {} }   /* patch LEADVET: a voicemail = they told us what they need */
  const leads = await attachRow(row || { sid: callSid, from: phone10(p.From), at: rec.at, recs: [rec] });
  const followUp = await fu(leads);   /* LSADIRECT: "the call / voicemail is over" — the recording follows the text */
  const out = { ok: true, rsid, kind, leads, followUp };
  if (kind === 'voicemail' && !leads.length) out.note = await vmNote(row || { sid: callSid, from: phone10(p.From) }, rec);   /* patch VMCRM */
  return out;
}
/* patch VMCRM (owner 12/23: "the voicemail made should go to crm from 582"): a voicemail that belongs to no new lead (a current customer,
   a repeat caller) is never only in the phone company's box: on their job's Messages with the audio, else on their open lead, else 📥 Unsorted */
async function vmNote(row, rec){
  let ph = phone10(row.from); try { if (await require('./leadvet.js').isOurs(ph)) ph = ''; } catch (e) {}   /* patch LEADVET: the office's own number is not the caller's */
  const id = 'VM_' + rec.rsid;
  try {
    let c = null; try { c = ph.length === 10 ? await _D.customer(ph) : null; } catch (e) {}
    if (!(c && c.pid) && ph.length === 10) {   /* a repeat caller: their newest open lead */
      let lead = '';
      await _D.kvCas(INBOX, v => { const l = arr(v); lead = ''; for (let i = l.length - 1; i >= 0; i--) { const x = l[i]; if (!x || x.deleted || x.mergedInto || leadPhone(x) !== ph) continue; lead = s(x.id); return applyCall(x, Object.assign({}, row, { recs: [rec] }), 'office call log') ? l : undefined; } return undefined; });
      if (lead) return { ok: true, lead };
    }
    const files = []; let got = '';
    try { const a = await twilioAudio(rec.rsid); if (a.ok) { const f = await _D.putAudio(a.buf, a.mime); files.push({ name: 'Voicemail ' + durLabel(rec.dur) + '.mp3', ref: f.ref, sha: f.sha, type: a.mime, size: a.buf.length }); } else got = a.error; } catch (e) { got = clip(e && e.message, 120); }
    const who = s(c && c.client) || (ph.length === 10 ? tidy(ph) : 'No number'), what = s(row.what);
    const msg = { id, pid: s(c && c.pid), authorId: 'call:' + ph, authorName: '📞 ' + who + ' (voicemail)', text: 'Voicemail from ' + who + (ph.length === 10 && who !== tidy(ph) ? ' ' + tidy(ph) : '') + ', ' + durLabel(rec.dur) + '.' + (what ? ' They said they need: “' + clip(what, 200) + '”.' : ''), tags: [], at: rec.at, source: 'call', channel: 'call', dir: 'in', files, rsid: rec.rsid };
    const r = await _D.postMsg(msg);
    let pm = null; try { pm = c && c.pm ? await _D.pm(c.pm) : null; } catch (e) {}
    if (r && r.ok && pm && pm.email) { try { await _D.bell([pm.email], { kind: 'voicemail', key: id, title: '📞 Voicemail from ' + who, body: s(c && c.job), link: '' }); } catch (e) {} }
    return { ok: !!(r && r.ok), pid: msg.pid, file: files.length > 0, why: got };
  } catch (e) { return { ok: false, why: clip(e && e.message, 120) }; }
}
/* a call log row → its leads: the lead that names this call, else an LSA lead whose Google time matches this call */
async function attachRow(row){
  const ids = [], at = Date.parse(row.at), ph = phone10(row.from);
  await inboxCas((list, need) => {
    let changed = false; ids.length = 0;
    list.forEach(x => {
      if (!x || x.deleted || x.mergedInto) return; const ex = obj(x.leadExtra);
      let mine = s(ex.callSid) === row.sid || s(ex.lsaCallSid) === row.sid;
      if (!mine && isLsa(x) && isFinite(at)) { const t = callAtOf(x); mine = isFinite(t) && at - t >= -WIN_BEFORE && at - t <= WIN_AFTER && (leadPhone(x).length !== 10 || leadPhone(x) === ph); }
      if (mine && applyCall(x, row, 'office call log', leadPhone(x).length !== 10 && isLsa(x) ? badOf(need('own'), need('calls'), list) : null)) { changed = true; ids.push(s(x.id)); }
    });
    return changed ? list : undefined;
  });
  return ids;
}
/* the audio of a Twilio recording (mp3) → { ok, buf, mime } — the account's key, server side only */
async function twilioAudio(rsid){
  const sid = _D.env('TWILIO_ACCOUNT_SID'), tok = _D.env('TWILIO_AUTH_TOKEN');
  if (!sid || !tok) return { ok: false, error: 'Twilio is not set up (TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN).' };
  if (!RSID.test(s(rsid))) return { ok: false, error: 'Bad recording id.' };
  const r = await _D.fetch('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(sid) + '/Recordings/' + rsid + '.mp3', { headers: { Authorization: 'Basic ' + Buffer.from(sid + ':' + tok).toString('base64') } });
  if (!r.ok) return { ok: false, error: 'Twilio answered ' + r.status + (r.status === 404 ? ' (the recording was deleted in Twilio)' : '') };
  const buf = Buffer.from(await r.arrayBuffer());
  return { ok: true, buf, mime: 'audio/mpeg' };
}
/* Google's call recording link: fetched only when it answers with audio (signed in as the Ads account when needed). Google's page says only
   that a signed-in person with access to the ads account can open it, so Google's own answer decides: audio → it plays in the CRM (playState),
   anything else → the "Listen in Google" link stays. o.probe: only ask, do not load it · o.max: the most we can hand to the page */
function gHost(url){ let u = null; try { u = new URL(s(url)); } catch (e) { return ''; } const h = u.protocol === 'https:' && !u.port && !u.username ? low(u.hostname) : ''; return /(^|\.)google(apis)?\.com$/.test(h) ? 'signed' : /(^|\.)googleusercontent\.com$/.test(h) ? 'open' : ''; }
async function googleAudio(url, o){
  o = o || {}; const host = gHost(url); if (!host) return { ok: false, error: 'Not a Google link.' };
  let long = false;
  const tryOne = async h => { try { const r = await _D.fetch(url, { headers: h || {} }), get = k => low(r.headers && r.headers.get ? r.headers.get(k) : ''), ct = get('content-type'), drop = () => { try { if (r.body && r.body.cancel) r.body.cancel(); } catch (e) {} };
    if (!r.ok || !/^audio\/|octet-stream/.test(ct)) { drop(); return null; }
    if (o.probe) { drop(); return { ok: true }; }
    if (o.max && +get('content-length') > o.max) { long = true; drop(); return null; }
    const buf = Buffer.from(await r.arrayBuffer()); if (o.max && buf.length > o.max) { long = true; return null; }
    return { ok: true, buf, mime: /^audio\//.test(ct) ? ct.split(';')[0] : 'audio/mpeg' }; } catch (e) { return null; } };
  let a = await tryOne();
  if (!a && !long && host === 'signed') { try { const G = _D.gads(); a = await tryOne({ Authorization: 'Bearer ' + await G.access() }); } catch (e) { a = null; } }   /* our sign-in goes to Google's own addresses only */
  return a || (long ? { ok: false, long: true, error: 'This recording is too long to play here.' } : { ok: false, error: 'Google keeps this recording in Local Services — open it there (🔗 Listen).' });
}
async function playOff(){ const at = new Date(_D.now()).toISOString(); await _D.kvCas(STATE_KEY, v => { const o = obj(v), l = obj(o.link); if (l.play !== true) return undefined; return Object.assign(o, { link: Object.assign({}, l, { play: false, playAt: at }) }); }).catch(() => {}); }   /* Google said no: the link is shown again, asked anew tomorrow */
async function playState(){ try { return obj(obj(await _D.kvGet(STATE_KEY)).link).play === true; } catch (e) { return false; } }

/* ── 5. transcripts ── */
async function summarize(text){
  text = s(text); if (!text) return '';
  let AI = null; try { AI = _D.ai(); } catch (e) { AI = null; }
  if (AI && AI.ready()) {
    try { const r = await AI.ask({ maxTokens: 300, content: [{ type: 'text', text: 'A phone call to a construction / restoration company (GrayCo). In one or two short sentences for the office: who called, what work they need, where, and how urgent. No insurance company names. Transcript:\n\n' + clip(text, 8000) }] });
      if (r && r.ok && s(r.text)) return clip(s(r.text).replace(/\s+/g, ' '), 300); } catch (e) {}
  }
  return clip(text.replace(/\s+/g, ' '), 240);
}
async function transcribeAudio(a){
  if (!_D.transcriber()) return { ok: false, error: 'Transcription is not set up (Netlify OPENAI_API_KEY or DEEPGRAM_API_KEY).' };
  if (!a || !a.ok) return a || { ok: false, error: 'No recording.' };
  if (a.buf.length > 24 * 1024 * 1024) return { ok: false, error: 'The recording is too long to transcribe here.' };
  const t = await _D.transcribe(a.buf.toString('base64'), a.mime);
  if (!t || !t.ok) return { ok: false, error: s(t && t.error) || 'Transcription failed.' };
  return { ok: true, text: s(t.text) };
}
/* transcribe a lead's recording (the newest Twilio one, else Google's) and keep it on the lead → { ok, transcript } */
async function transcribeLead(leadId, o){
  o = o || {};
  const list = arr(await _D.kvGet(INBOX)), x = list.find(y => y && s(y.id) === s(leadId)); if (!x) return { ok: false, error: 'Lead not found.' };
  const ex = obj(x.leadExtra), recs = arr(ex.callRecs);
  const pick = o.rsid ? recs.find(r => r && r.rsid === o.rsid) : recs.slice().sort((a, b) => (b.dur || 0) - (a.dur || 0))[0];
  let a, src;
  if (pick) { a = await twilioAudio(pick.rsid); src = { src: 'twilio', rsid: pick.rsid, kind: s(pick.kind) }; }
  else if (s(ex.lsaRecUrl)) { a = await googleAudio(ex.lsaRecUrl); src = { src: 'google' }; }
  else return { ok: false, error: 'This lead has no recording yet.' };
  const t = await transcribeAudio(a); if (!t.ok) return t;
  const tr = Object.assign({ text: clip(t.text, 12000), summary: await summarize(t.text), at: new Date(_D.now()).toISOString(), by: s(o.by) || 'automatic' }, src);
  await _D.kvCas(INBOX, v => { const l = arr(v), y = l.find(z => z && s(z.id) === s(leadId)); if (!y) return undefined; y.leadExtra = Object.assign({}, obj(y.leadExtra), { callTranscript: tr }); return l; });
  await fu([s(leadId)]);   /* LSADIRECT: the summary follows (only when nothing was sent with the recording) */
  return { ok: true, transcript: tr };
}
/* new recordings with no transcript yet (scheduled; a few per run) */
async function transcribePending(max){
  if (!_D.transcriber()) return { skipped: 'no transcription key' };
  const list = arr(await _D.kvGet(INBOX)), since = _D.now() - 3 * 864e5, out = { done: 0, failed: 0 }, play = await playState();
  const want = list.filter(x => { if (!x || x.deleted || x.mergedInto || !(leadAt(x) >= since)) return false; const ex = obj(x.leadExtra); if (ex.callTranscript || +ex.callTxTries >= 2) return false; return arr(ex.callRecs).length > 0 || (play && !!s(ex.lsaRecUrl)); }).slice(0, max || 3);
  for (const x of want) {
    const r = await transcribeLead(x.id, { by: 'automatic' });
    if (r.ok) out.done++; else { out.failed++; await _D.kvCas(INBOX, v => { const l = arr(v), y = l.find(z => z && s(z.id) === s(x.id)); if (!y) return undefined; y.leadExtra = Object.assign({}, obj(y.leadExtra), { callTxTries: (+obj(y.leadExtra).callTxTries || 0) + 1, callTxError: clip(r.error, 160) }); return l; }); }
  }
  return out;
}

/* ── Google: one read, and what the Connect page shows about it ── */
async function apiRun(state){
  const st = await apiStatus(), key = st.connected ? st.connectedAt : '', was = obj(obj(state).link), same = !!key && was.key === key, first = !!key && !(same && was.first);
  const p = await apiPull(first ? 30 : +_D.env('LSA_SYNC_DAYS') || 7), out = { ok: p.ok, why: p.why || '', step: s(p.step), found: p.leads.length, errors: arr(p.errors).slice(0, 3) }; if (p.error) out.error = p.error;
  if (p.leads.length) Object.assign(out, await applyApi(p.leads, { first, key, since: Date.parse(key) }));
  if (first && p.ok && !p.step) out.first = true;
  if (!key) return out;
  const at = new Date(_D.now()).toISOString(), last = p.leads.map(g => g.at).filter(isFinite).sort((a, b) => b - a)[0], rec = p.leads.filter(g => arr(g.calls).some(c => c.recUrl)).slice(-1)[0];
  const link = Object.assign({ key, filled: 0 }, same ? was : {}, { step: s(p.step), busy: !p.ok && !p.step });
  if (p.ok && !p.step) { link.first = link.first || at; link.readAt = at; link.filled = (+link.filled || 0) + (+out.numbers || 0); if (last && !(Date.parse(link.lastCallAt) > last)) link.lastCallAt = new Date(last).toISOString(); }
  if (rec && link.play !== true && !(_D.now() - Date.parse(link.playAt) < 864e5)) { link.play = (await googleAudio(rec.calls.find(c => c.recUrl).recUrl, { probe: true })).ok === true; link.playAt = at; }   /* asked once, then once a day while Google says no */
  await _D.kvCas(STATE_KEY, v => { const o = obj(v), c = obj(o.link); if (c.key === key && c.first && !same) return undefined; return Object.assign(o, { link }); }).catch(() => {});
  return out;
}
/* what the Connect page shows (names and counts, never a key or a caller) */
async function linkInfo(){
  const st = await apiStatus(); let k = {}; try { k = obj(obj(await _D.kvGet(STATE_KEY)).link); } catch (e) {}
  const mine = st.connected && k.key === st.connectedAt ? k : {}, done = !!s(mine.first);
  return { can: st.configured, on: st.connected, as: st.connected ? st.as : '', account: arr(st.names)[0] || '', step: !st.configured ? 'setup' : !st.connected ? 'connect' : s(mine.step), busy: !!mine.busy, done, readAt: s(mine.readAt), lastCallAt: s(mine.lastCallAt), filled: +mine.filled || 0, play: mine.play === true ? true : mine.play === false ? false : null };
}
/* the Connect page, right after Connect or "Check again": Google only (no mailbox, no texts), then what it shows */
async function linkCheck(){
  let state = {}; try { state = obj(await _D.kvGet(STATE_KEY)); } catch (e) {}
  const st = await apiStatus(); if (st.connected) { try { const G = _D.gads(); if (st.known && !st.lsa && G.customers) await G.customers(true); } catch (e) {} await apiRun(state); }
  return linkInfo();
}

/* ── the whole run (lsa-sync-scheduled.js every 10 minutes; "Check Google now" on a lead) ── */
async function run(o){
  o = o || {};
  const out = { at: new Date(_D.now()).toISOString() };
  let state = {}; try { state = obj(await _D.kvGet(STATE_KEY)); } catch (e) { state = {}; }
  const syncOn = o.force || await _D.isOn('lsa_sync');
  if (syncOn) {
    try { out.mail = await mailPoll(state); } catch (e) { out.mail = { ok: false, error: clip(e && e.message, 200) }; }
    try { out.api = await apiRun(state); } catch (e) { out.api = { ok: false, error: clip(e && e.message, 200) }; }
    try { out.calls = await matchCalls(3); } catch (e) { out.calls = { error: clip(e && e.message, 200) }; }
  } else out.skipped = 'lsa_sync is off in ⚡ Automations';
  const txOn = o.force || await _D.isOn('call_transcribe');
  if (txOn) { try { out.transcribe = await transcribePending(3); } catch (e) { out.transcribe = { error: clip(e && e.message, 200) }; } }
  /* WKSTALE: both switches OFF → nothing ran: "held", and the last real run stays the one the CRM shows (no state written) */
  if (!syncOn && !txOn) { try { await require('./automations.js').held('lsa_sync', null); } catch (e) {} out.held = 'lsa_sync'; return out; }
  /* LSATEXT2 (owner 12/16): a silent failure is how an LSA call went unnoticed — a connection missing or failing → ONE admin 🔔 a day
     with the reason (never a text) */
  let failDay = s(state.failDay); try { const why = syncProblems(out); if (syncOn && why.length) { const day = ctDay(_D.now());
    if (failDay !== day) { const em = await _D.admins(); if (em.length) { await _D.bell(em, { kind: 'a_system', key: 'lsasync|' + day, title: '⚠ Google LSA calls → leads is not fully working', body: clip(why.join(' · '), 230), link: (_D.env('CRM_URL') || 'https://crm.grayco-cs.com').replace(/\/+$/, '') + '/#marketing' }); failDay = day; out.failBell = day; } } } } catch (e) {}
  await _D.kvCas(STATE_KEY, v => Object.assign(obj(v), { failDay: failDay || undefined, seen: state.seen || obj(obj(v).seen), last: { at: out.at, api: out.api ? Object.assign({}, out.api, { filled: undefined, ids: undefined, followUp: undefined }) : null, mail: out.mail ? { ok: out.mail.ok, why: out.mail.why || '', read: out.mail.read || 0, filed: out.mail.filed || 0 } : null, calls: out.calls || null, transcribe: out.transcribe || null } })).catch(() => {});
  return out;
}

/* LSATEXT2: why the sync is not fully working, in words ([] = fine) */
const WHY = { not_configured: 'not set up yet (Marketing, Connect, Google LSA phone numbers)', not_connected: 'not connected yet (Marketing, Connect, Google LSA phone numbers)',
  no_customer: 'that Google sign-in is not on our Google Ads account', gmail_not_set_up: 'the LSA mailbox cannot be read (GOOGLE_SA_EMAIL / GOOGLE_SA_KEY not set)', no_lsa_mailbox: 'no LSA mailbox (LSA_MAILBOX or Owner 1)' };
function syncProblems(out){
  const l = [], a = obj(out.api), m = obj(out.mail);
  if (out.api && !a.ok) l.push('Google Ads: ' + (WHY[a.why] || clip(a.error || a.why || 'failed', 120)));
  if (out.api && arr(a.errors).length) l.push('Google Ads error: ' + clip(arr(a.errors)[0], 120));
  if (out.mail && !m.ok) l.push('Mailbox: ' + (WHY[m.why] || clip(m.error || m.why || 'failed', 120)));
  else if (out.mail && m.error) l.push('Mailbox error: ' + clip(m.error, 120));
  if (out.calls && obj(out.calls).error) l.push('Call log: ' + clip(out.calls.error, 120));
  return l;
}
function ctDay(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { return new Date(ms - 6 * 3600e3).toISOString().slice(0, 10); } }

/* what the lead card shows (call-recording.js ?lead=) — staff only */
function cardInfo(x){
  const ex = obj(x.leadExtra), c = obj(x.contact), t = callAtOf(x);
  return {
    id: s(x.id), name: s(c.name), phone: phone10(c.phone).length === 10 ? phone10(c.phone) : s(ex.lsaPhoneExt) ? phone10(ex.lsaPhone) : phone10(c.phone), phoneExt: phone10(c.phone).length === 10 ? '' : s(ex.lsaPhoneExt), phoneFrom: s(ex.lsaPhoneFrom), lsa: isLsa(x),
    callAt: isFinite(t) ? new Date(t).toISOString() : '', callAtLabel: isFinite(t) ? ctLabel(t) : '', durSec: +ex.lsaDurSec || 0, dur: durLabel(ex.lsaDurSec), job: s(ex.lsaJob), leadType: s(ex.lsaLeadType),
    googleId: s(ex.lsaLeadId), status: s(ex.lsaStatus), charged: ex.lsaCharged === true, outcome: s(ex.lsaCallOutcome), texts: arr(ex.lsaTexts),
    recs: arr(ex.callRecs).filter(r => r && RSID.test(s(r.rsid))).map(r => ({ id: r.rsid, kind: s(r.kind) || 'call', dur: +r.dur || 0, durLabel: durLabel(r.dur), at: s(r.at) })),
    google: s(ex.lsaRecUrl) ? { url: s(ex.lsaRecUrl) } : null,
    transcript: ex.callTranscript ? { summary: s(ex.callTranscript.summary), text: s(ex.callTranscript.text), at: s(ex.callTranscript.at), by: s(ex.callTranscript.by), src: s(ex.callTranscript.src) } : null,
    txError: s(ex.callTxError),
    log: arr(ex.textLog).filter(e => e && (s(e.text) || arr(e.media).length)).slice(-80).map(e => Object.assign({ at: s(e.at), dir: s(e.dir), who: s(e.who), text: s(e.text).slice(0, 2000) }, arr(e.media).length ? { media: arr(e.media).map(f => ({ ref: s(f.ref), name: s(f.name), type: s(f.type) })) } : {})) /* LEADVET: whole, with the pictures */   /* patch CALLTEXTS: the texts with this caller */
  };
}

module.exports = { _D, run, linkInfo, linkCheck, playState, playOff, badNumbers, sharedNumbers, matchAll, numberOf, showPhone, apiStatus, apiPull, shapeLeads, matchInbox, enrich, applyApi, matchCalls, callFor, applyCall, onRecording, attachRow, twilioAudio, googleAudio, transcribeLead, transcribePending, summarize, mailPoll,
  cardInfo, syncProblems, callAtOf, isLsa, mdyMs, gadsMs, gadsStamp, humanCat, durLabel, ctLabel, newLeadForm, STATE_KEY, LOG_KEY, INBOX, RSID, Q_LEADS, Q_CONV };
