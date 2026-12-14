/* ============================================================================
   leadcheck.js: IS IT A GRAYCO LEAD OR SOMEONE'S OWN? — the owner's lead-source check (patch LEADSRC, 12/10)

   Owner (12/10): "Make sure any lead in our CRM that we give to a PM or anyone counts as a GrayCo lead. The rule 'if a PM
   enters a job into the system it's his lead' isn't right anymore. It can be in our system, we tell him, he enters it, and
   it's still ours. Only jobs that are not anywhere in our system are automatically that PM's lead. I do want to qualify
   leads for a couple of months until we know this is working correctly. When it comes to money, P&L and commissions, it
   needs to be exactly right to use." + "It can also look through our emails to see if we emailed them before etc."

   THE RULE (one file: the server, lead-source.js, and the CRM page, window.GCLeadCheck, run the same code):
     1. A new job / lead is matched against EVERYTHING the CRM had before it was made — customers (and their contacts),
        leads (open, lost, archived, deleted), Lead Inbox / bid inbox items, calls / voicemails / texts (CallRail, Twilio,
        LSA), web forms, LSA leads, plan room / bid-watch / plan-scan items, bids, earlier jobs, appointments, 📥 Unsorted,
        and the company e-mail (the mail index of every synced mailbox, the CRM's sent-mail log, sent approvals).
        Match on: phone (10 digits; +1 / dashes / dots / spaces ignored), e-mail (any case), street address (house number +
        street + ZIP; unit, case, punctuation, suffix spelling ignored; a ZIP missing on one side still matches), and for
        commercial work the customer / company name.
     2. Any match → GrayCo lead: "GrayCo lead — first seen <date> via <channel>", the matched records listed.
        No match anywhere → "<creator>'s own lead (proposed)". The creator's own earlier records of the same person (his own
        lead, or customer / lead / job records he typed in for this same job in the two hours before) are not company records.
        E-mail only in the creator's own mailbox (or sent by him alone) is shown as evidence ("PM's own earlier e-mail"), never
        counted. Owner / Admin / Office entering it with nothing earlier → GrayCo lead (they are the company).
        Gated by ROLE and by RECORD, never by a person's name.
     3. "Lead-source check" switch (gc_kv gc_leadsrc_check, default ON; only the Owner / Admin role turns it off; no end date):
        while ON every new job's answer is only PROPOSED (leadSrcCheck.state 'pending') and a ✅ Approvals card (kind
        lead_source, Owner / Admin only, never automatic) asks: ✅ GrayCo lead / 👤 <PM>'s own lead / 🔎 Show matches.
        Pending → every pay figure that depends on the lead source (commission, P&L commission line, PM pay) shows
        "⏳ Lead source pending owner OK" and is LEFT OUT of payable totals and payroll — never guessed.
     4. Every decision is logged (who, when, what matched, old → new); archived, never purged. Jobs made before the check
        keep their values; "🔎 Re-check" only makes a card. A confirmed change: an unpaid commission is worked out again, a
        paid one is never touched — an adjustment line waits for the owner's OK.
   Pure: no I/O, no timers, no clock of its own (callers pass the time).
   ========================================================================== */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function r2(v){ var n = Number(v); return isFinite(n) ? Math.round(n * 100) / 100 : 0; }
function ms(v){
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v < 1e12 ? v * 1000 : v;
  var n = Number(v); if (isFinite(n) && s(v) !== '') return n < 1e12 ? n * 1000 : n;
  var d = Date.parse(v); return isNaN(d) ? 0 : d;
}
function ymd(t){ var d = new Date(ms(t)); return isNaN(d) ? '' : (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + '/' + d.getUTCFullYear(); }
function iso(t){ var d = new Date(ms(t)); return isNaN(d) ? '' : d.toISOString(); }

var KEY = 'gc_leadsrc_check', LOG_KEY = 'gc_leadsrc_decisions', ADJ_KEY = 'gc_commission_adjustments', KIND = 'lead_source', ADJ_KIND = 'lead_source_adj';
var PENDING_TEXT = '⏳ Lead source pending owner OK';
var SLACK = 60 * 1000, SAME_INTAKE = 2 * 3600 * 1000;

/* ── keys ─────────────────────────────────────────────────────────────────── */
function phoneKey(v){ var d = s(v).replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d.length === 10 && !/^(\d)\1{9}$/.test(d) && !/^[01]/.test(d) ? d : ''; }
function emailKey(v){ var e = low(v).replace(/^mailto:/, ''); var m = /<([^>]+)>/.exec(e); if (m) e = m[1]; return /^[^@\s<>,;]+@[^@\s<>,;]+\.[a-z]{2,}$/.test(e) ? e : ''; }
var PHONE_IN = /(?:\+?1[\s.\-]?)?\(?\b[2-9]\d{2}\)?[\s.\-]?\d{3}[\s.\-]?\d{4}\b/g;
function phonesIn(text){ var out = []; (s(text).match(PHONE_IN) || []).forEach(function(x){ var k = phoneKey(x); if (k && out.indexOf(k) < 0) out.push(k); }); return out; }
var EMAIL_IN = /[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/gi;
function emailsIn(v){ var out = []; (Array.isArray(v) ? v : [v]).forEach(function(x){ if (x && typeof x === 'object') x = x.email || x.address || ''; (s(x).match(EMAIL_IN) || []).forEach(function(e){ e = low(e); if (out.indexOf(e) < 0) out.push(e); }); }); return out; }

var SUF = { street: 'st', st: 'st', str: 'st', road: 'rd', rd: 'rd', avenue: 'ave', ave: 'ave', av: 'ave', drive: 'dr', dr: 'dr', drv: 'dr', lane: 'ln', ln: 'ln',
  court: 'ct', ct: 'ct', crt: 'ct', boulevard: 'blvd', blvd: 'blvd', highway: 'hwy', hwy: 'hwy', place: 'pl', pl: 'pl', circle: 'cir', cir: 'cir', parkway: 'pkwy',
  pkwy: 'pkwy', cove: 'cv', cv: 'cv', terrace: 'ter', ter: 'ter', trail: 'trl', trl: 'trl', way: 'way', wy: 'way', pass: 'ps', ps: 'ps', point: 'pt', pt: 'pt',
  loop: 'lp', lp: 'lp', square: 'sq', sq: 'sq', crossing: 'xing', xing: 'xing', pike: 'pike', bend: 'bnd', bnd: 'bnd', ridge: 'rdg', rdg: 'rdg', hollow: 'holw', holw: 'holw',
  glen: 'gln', gln: 'gln', creek: 'crk', crk: 'crk', plaza: 'plz', plz: 'plz', alley: 'aly', aly: 'aly', expressway: 'expy', expy: 'expy', freeway: 'fwy', fwy: 'fwy', run: 'run', row: 'row', walk: 'walk', path: 'path' };
var DIR = { north: 'n', n: 'n', south: 's', s: 's', east: 'e', e: 'e', west: 'w', w: 'w', northeast: 'ne', ne: 'ne', northwest: 'nw', nw: 'nw', southeast: 'se', se: 'se', southwest: 'sw', sw: 'sw' };
var UNIT = /^(apt|apartment|unit|ste|suite|bldg|building|lot|rm|room|fl|floor|spc|space|trlr|no)$/;
var STATE = /^(tn|ms|ar|al|ga|ky|mo|tx|la|tennessee|mississippi|arkansas|alabama|georgia|kentucky|missouri|texas|louisiana|usa|us)$/;
/* "123 N. Main Street, Apt 4, Bartlett, TN 38135" → { num:'123', street:'mainst', loose:'main', suf:'st', zip:'38135' } (null without a house number) */
function addrKey(a){
  var raw = low(a); if (!raw) return null;
  var z = raw.match(/\b(\d{5})(?:-\d{4})?\b/g), t = raw.replace(/#\s*[\w\-]+/g, ' ').replace(/[.,;:()'"\/\\]/g, ' ').replace(/[^a-z0-9\- ]/g, ' ').replace(/\s+/g, ' ').trim();
  var w = t.split(' '), i = 0;
  while (i < w.length && !/^\d+[a-z]?(-\d+)?$/.test(w[i])) i++;
  if (i >= w.length) return null;
  var num = w[i].replace(/[a-z]$/, '').replace(/-.*$/, ''), rest = [];
  for (var k = i + 1; k < w.length; k++) {
    var x = w[k].replace(/^-+|-+$/g, ''); if (!x) continue;
    if (UNIT.test(x)) { k++; continue; }
    if (/^\d{5}$/.test(x) || STATE.test(x)) break;
    if (DIR[x] && !rest.length) continue;   /* a direction before the street name is left out */
    rest.push(x);
  }
  var si = -1; for (var q = rest.length - 1; q >= 1; q--) if (SUF[rest[q]]) { si = q; break; }
  var name = si > 0 ? rest.slice(0, si) : rest.slice(0, 2), suf = si > 0 ? SUF[rest[si]] : '';
  if (!name.length || !num) return null;
  var zip = '';
  if (z) { for (var y = z.length - 1; y >= 0; y--) { var zz = z[y].slice(0, 5); if (zz !== num) { zip = zz; break; } } }
  return { num: num, street: name.join('') + suf, loose: name.join(''), suf: suf, zip: zip, words: rest.map(function(x){ return SUF[x] || x; }).join(' ') };
}
function sameAddr(a, b){
  var x = a && typeof a === 'object' ? a : addrKey(a), y = b && typeof b === 'object' ? b : addrKey(b);
  if (!x || !y || x.num !== y.num) return false;
  if (x.zip && y.zip && x.zip !== y.zip) return false;
  if (x.street === y.street) return true;
  if ((!x.suf || !y.suf) && x.loose === y.loose && x.loose.length >= 4) return true;   /* "123 Oak Main" vs "123 Oak Main St" */
  var xw = s(x.words), yw = s(y.words), sh = xw.length <= yw.length ? xw : yw, lg = sh === xw ? yw : xw;
  return sh.replace(/ /g, '').length >= 4 && lg.indexOf(sh + ' ') === 0;   /* "123 Oak Hollow" (hollow read as a suffix) vs "123 Oak Hollow Pass": whole words only */
}
/* an address written inside free text (an e-mail subject / preview): "re: roof at 123 main st" */
function addrInText(text, k){
  if (!k) return false;
  var t = ' ' + low(text).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ') + ' ';
  var m = t.indexOf(' ' + k.num + ' '); if (m < 0) return false;
  var after = t.slice(m + k.num.length + 2).split(' ').filter(function(w){ return w && !DIR[w]; }).slice(0, 4).join('');
  return after.indexOf(k.loose) === 0 && k.loose.length >= 4;
}
var NOISE = /^(mr|mrs|ms|dr|jr|sr|ii|iii|the|and|llc|inc|co|corp|corporation|company|ltd|lp|llp|pllc|of|residence|home|house|property|job|lead|new|project|roof|roofing|reroof|repair|renovation|reno)$/;
function nameKey(v){ var w = low(v).replace(/&/g, ' ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function(x){ return x && !NOISE.test(x); }); return w.sort().join(' '); }
function sameName(a, b){ var x = nameKey(a), y = nameKey(b); return x.length >= 5 && x === y; }
var COMM = /commerc|tenant|\bti\b|church|school|office|retail|warehouse|\bhoa\b|apartment|multi-?family|government|municipal|county|city of|hospital|clinic|restaurant|hotel|plant|industrial|bid/i;
function isCommercial(r){
  if (!r) return false;
  if (r.isCommercial === true || r.commercial === true || s(r.bidRole) || s(r.gc) || (typeof r.company === 'string' && s(r.company))) return true;
  return COMM.test([r.type, r.jobType, r.leadKind, r.category, r.segment, r.kind].map(s).join(' '));
}

/* ── a record reduced to what identifies the customer ─────────────────────── */
var ADDR_F = ['address', 'jobAddress', 'siteAddress', 'street', 'propertyAddress', 'serviceAddress', 'location', 'customerAddress', 'billingAddress', 'addr', 'fullAddress'];
var PHONE_F = ['phone', 'clientPhone', 'customerPhone', 'contactPhone', 'mobile', 'cell', 'phone2', 'altPhone', 'ownerPhone', 'callerNumber', 'caller', 'customerNumber', 'customer_phone_number', 'from', 'fromNumber', 'smsFrom', 'number', 'tel'];
var EMAIL_F = ['email', 'clientEmail', 'customerEmail', 'contactEmail', 'email2', 'ownerEmail', 'fromEmail', 'replyTo'];
var NAME_F = ['company', 'companyName', 'client', 'clientName', 'customer', 'customerName', 'contactName', 'callerName', 'homeowner', 'owner_name', 'insured', 'gc', 'name', 'title', 'project', 'projectName'];
function idnOf(r){
  var o = { addrs: [], phones: [], emails: [], names: [] };
  function take(x){
    if (!x || typeof x !== 'object') return;
    ADDR_F.forEach(function(f){ var v = x[f]; if (v && typeof v !== 'object') { var k = addrKey(v); if (k) o.addrs.push(k); } });
    PHONE_F.forEach(function(f){ var v = x[f]; if (v && typeof v !== 'object') { var k = phoneKey(v); if (k && o.phones.indexOf(k) < 0) o.phones.push(k); } });
    EMAIL_F.forEach(function(f){ var v = x[f]; if (v && typeof v !== 'object') { var k = emailKey(v); if (k && o.emails.indexOf(k) < 0) o.emails.push(k); } });
    NAME_F.forEach(function(f){ var v = x[f]; if (v && typeof v !== 'object') { var k = nameKey(v); if (k.length >= 5 && o.names.indexOf(k) < 0) o.names.push(k); } });
    arr(x.phones).forEach(function(v){ var k = phoneKey(v && typeof v === 'object' ? v.number || v.phone : v); if (k && o.phones.indexOf(k) < 0) o.phones.push(k); });
    arr(x.emails).forEach(function(v){ var k = emailKey(v && typeof v === 'object' ? v.email || v.address : v); if (k && o.emails.indexOf(k) < 0) o.emails.push(k); });
  }
  take(r);
  [r && r.contact, r && r.leadExtra, r && r.data, r && r.customer, r && r.billing, r && r.site].forEach(take);
  arr(r && r.contacts).forEach(take);   /* a customer's contacts */
  return o;
}
function bornAt(r){
  if (!r) return 0;
  var c = [r.createdAt, r.created_at, r.receivedAt, r.received_at, r.created, r.dateAdded, r.ccCreatedAt, r.start_time, r.startTime, r.at, r.date, r.sentAt, r.leadExtra && r.leadExtra.receivedAt]
    .map(ms).filter(function(x){ return x > 0; });
  return c.length ? Math.min.apply(null, c) : 0;
}

/* ── the stores ───────────────────────────────────────────────────────────── */
var STORES = {
  customers: 'customer record', leads: 'lead', archivedLeads: 'lead (archived / deleted)', inbox: 'Lead Inbox', calls: 'phone call', voicemails: 'voicemail',
  texts: 'text message', webforms: 'web form', lsa: 'Google LSA lead', planroom: 'plan room / bid watch', bids: 'bid', jobs: 'earlier job', schedule: 'appointment',
  unsorted: '📥 Unsorted', mail: 'e-mail'
};
var OWNABLE = { customers: 1, leads: 1, archivedLeads: 1, jobs: 1, schedule: 1 };   /* records a person types in (the rest came in through a company channel) */
function listOf(v){
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } }
  if (Array.isArray(v)) return v;
  if (v && typeof v === 'object') {
    var k = ['items', 'list', 'entries', 'rows', 'leads', 'calls', 'threads', 'messages', 'log', 'bids', 'projects'];
    for (var i = 0; i < k.length; i++) if (Array.isArray(v[k[i]])) return v[k[i]];
    var vals = Object.keys(v).map(function(x){ return v[x]; });
    if (vals.length && vals.every(function(x){ return x && typeof x === 'object'; })) return vals.reduce(function(a, x){ return a.concat(Array.isArray(x) ? x : [x.rec && typeof x.rec === 'object' ? Object.assign({ deleted: true }, x.rec) : x]); }, []);
  }
  return [];
}
/* the channel a record came in through, in words */
function channelOf(store, r){
  var src = low([r.leadSource, r.source, r.origin, r.channel, r.kind, r.sourceChannel].map(s).join(' '));
  if (store === 'leads' || store === 'inbox' || store === 'archivedLeads' || store === 'calls') {
    if (/\blsa\b|local services/.test(src)) return 'Google LSA lead';
    if (/website|web ?form|web\b|grayco-cs\.com/.test(src) || r.websiteLead) return 'web form';
    if (/voicemail/.test(src) || r.voicemail || r.recordingUrl && /voicemail/.test(src)) return 'voicemail';
    if (/text|sms/.test(src) || r.textMessage) return 'text message';
    if (/call ?rail|missed call|phone|call\b/.test(src)) return 'phone call';
    if (/plan ?room|bid ?watch|plan ?scan|dodge|buildingconnected|planhub|bid ?board|watch/.test(src)) return 'plan room / bid watch';
    if (/roof ?scout/.test(src)) return 'RoofScout';
    if (/referr/.test(src)) return 'referral';
  }
  return STORES[store] || store;
}
function ownerOf(r){   /* whose OWN lead a record is ('' = not anyone's own) */
  var lc = r.leadSrcCheck;
  if (lc && lc.state === 'confirmed' && lc.decided && lc.decided.source === 'self') return s(lc.decided.owner);
  var c = r.ownLeadClaim; if (c && c.state === 'rejected') return '';
  if (c && /^(pending|confirmed)$/.test(s(c.state)) && s(c.pm)) return s(c.pm);
  var cs = low(r.commissionSource);
  if (cs === 'self' || r.leadIsMine === true || r.ownLead === true || r.pmSourced === true) return s(r.leadOwner || r.broughtInBy || r.pm);
  return '';
}
/* stores: { customers, leads, archivedLeads, inbox, calls, voicemails, texts, webforms, lsa, planroom, bids, jobs, schedule, unsorted } → records */
function collect(stores){
  stores = stores || {}; var out = [];
  Object.keys(STORES).forEach(function(store){
    if (store === 'mail') return;
    listOf(stores[store]).forEach(function(r){
      if (!r || typeof r !== 'object' || r.stub || r.demo === true) return;
      if (store === 'unsorted' && s(r.pid || r.jobId)) return;
      var idn = idnOf(r);
      if (!idn.addrs.length && !idn.phones.length && !idn.emails.length && !idn.names.length) return;
      var st = store;
      if (store === 'calls' && (r.voicemail === true || /voicemail/i.test(s(r.type) + ' ' + s(r.kind)))) st = 'voicemails';
      out.push({ store: st, channel: channelOf(st, r), id: s(r.id || r.key || r.sid || r.callSid || r.callId), at: bornAt(r), by: s(r.createdBy || r.addedBy || r.enteredBy),
        own: OWNABLE[st] ? ownerOf(r) : '', intake: !OWNABLE[st] || !!(r.inboxId || r.websiteLead || r.grayCoLead === true || r.rsLeadId || r.partnerId),
        src: srcText(r), mailbox: low(r.mailbox || r.inboxMailbox || r.toMailbox || (r.leadExtra && r.leadExtra.mailbox)),   /* patch LEADSRC-AUTO */
        idn: idn, name: s(r.name || r.title || r.client || r.company || r.contactName).slice(0, 60), gone: r.deleted === true || r.archived === true || /^(lost|archived|dead|junk)$/i.test(s(r.status) || s(r.stage)) });
    });
  });
  return out;
}
/* the company e-mail (metadata only — never a body):
   index rows { id, mailbox(es), at, from, to[], cc[], subject, snippet, dir, src } (mail-all's gc_mail_index__*),
   gc_email_log { at, by, from, to, cc, subject }, sent approvals { sentAt, to, subject } → mail records */
function collectMail(rows, opt){
  opt = opt || {}; var dom = low(opt.domain || 'grayco-cs.com'), out = [], seen = {};
  arr(rows).forEach(function(r){
    if (!r || typeof r !== 'object') return;
    var key = s(r.mid) ? 'm:' + low(r.mid) : s(r.id) ? 'i:' + s(r.id) : '';
    var boxes = arr(r.mailboxes).length ? arr(r.mailboxes).map(low) : [low(r.mailbox || (r.src === 'crm' || r.resendId || r.kind === 'personal' ? 'crm' : ''))];
    if (key && seen[key]) { var x = seen[key]; boxes.forEach(function(b){ if (b && x.mailboxes.indexOf(b) < 0) x.mailboxes.push(b); }); return; }
    var parties = emailsIn([r.from]).concat(emailsIn(r.to), emailsIn(r.cc));
    var ours = parties.filter(function(e){ return e.slice(-dom.length - 1) === '@' + dom; }), theirs = parties.filter(function(e){ return ours.indexOf(e) < 0; });
    var text = s(r.subject) + ' ' + s(r.snippet || r.text || '');
    var rec = { store: 'mail', channel: 'e-mail', id: s(r.id || r.mid), at: ms(r.at || r.sentAt || r.date || r.createdAt), mailboxes: boxes.filter(Boolean), from: emailsIn([r.from])[0] || '',
      ours: ours, theirs: theirs, dir: r.dir === 'in' ? 'in' : (r.dir === 'out' || r.src === 'crm' || r.kind === 'personal' || r.sentAt ? 'out' : 'in'), src: s(r.src || (r.kind === 'personal' ? 'crm' : '')),
      subject: s(r.subject).slice(0, 160), text: text, idn: { addrs: [], phones: phonesIn(text), emails: theirs, names: [] } };
    if (key) seen[key] = rec;
    out.push(rec);
  });
  return out;
}

/* ── matching ─────────────────────────────────────────────────────────────── */
function samePerson(a, b){ var x = low(a), y = low(b); return !!x && !!y && x === y; }
/* what a record and the job share → ['phone', 'e-mail', 'address', 'name'] */
function viaOf(me, r, commercial, jobAddrs){
  var v = [];
  if (me.phones.some(function(p){ return r.idn.phones.indexOf(p) >= 0; })) v.push('phone');
  if (me.emails.some(function(e){ return r.idn.emails.indexOf(e) >= 0; })) v.push('e-mail');
  if (r.store === 'mail') { if (jobAddrs.some(function(k){ return addrInText(r.text, k); })) v.push('address'); }
  else if (me.addrs.some(function(a){ return r.idn.addrs.some(function(b){ return sameAddr(a, b); }); })) v.push('address');
  if (commercial) {
    if (r.store === 'mail') { if (me.names.some(function(n){ return n.length >= 6 && nameKey(r.subject).indexOf(n) >= 0; })) v.push('name'); }
    else if (me.names.some(function(n){ return r.idn.names.indexOf(n) >= 0; })) v.push('name');
  }
  return v;
}
/* ctx: { records (collect), mail (collectMail), at (the job's create time), creator, creatorEmail } → { matches, evidence } */
function matchJob(job, ctx){
  ctx = ctx || {};
  var j = job || {}, at = ms(ctx.at) || bornAt(j) || 0, me = idnOf(j), commercial = isCommercial(j), creator = s(ctx.creator), cEmail = low(ctx.creatorEmail);
  var selfIds = [s(j.id)].filter(Boolean), matches = [], evidence = [];
  arr(ctx.records).forEach(function(r){
    if (!r || selfIds.indexOf(r.id) >= 0) return;
    if (!r.at || !at || r.at >= at - SLACK) return;   /* only what was in the CRM BEFORE it was made */
    var via = viaOf(me, r, commercial, me.addrs); if (!via.length) return;
    var m = { store: r.store, channel: r.channel, id: r.id, at: iso(r.at), via: via, name: r.name, gone: !!r.gone };
    if (r.own) m.own = r.own; if (r.by) m.by = r.by; if (r.intake) m.intake = true; if (r.src) m.src = r.src;   /* patch LEADSRC-AUTO */
    if (creator && r.own && samePerson(r.own, creator)) { m.why = 'the creator’s own earlier lead'; evidence.push(m); return; }
    if (creator && !r.intake && samePerson(r.by, creator) && at - r.at < SAME_INTAKE && !r.own) { m.why = 'typed in by the creator for this same job'; evidence.push(m); return; }
    matches.push(m);
  });
  arr(ctx.mail).forEach(function(r){
    if (!r || !r.at || !at || r.at >= at - SLACK) return;   /* mail AFTER the job was made is ignored */
    var via = viaOf(me, r, commercial, me.addrs); if (!via.length) return;
    var m = { store: 'mail', channel: r.dir === 'out' ? 'e-mail sent' : 'e-mail received', id: r.id, at: iso(r.at), via: via, mailbox: r.mailboxes.join(', '), subject: r.subject, src: r.src };
    var boxesMine = cEmail && r.mailboxes.length && r.mailboxes.every(function(b){ return b === cEmail || (b === 'crm' && r.from === cEmail); });
    var oursMine = cEmail && r.ours.every(function(e){ return e === cEmail; });
    if (boxesMine && oursMine) { m.why = 'PM’s own earlier e-mail'; m.pmOwnMail = true; evidence.push(m); return; }
    matches.push(m);
  });
  var byAt = function(a, b){ return ms(a.at) - ms(b.at); };
  return { matches: matches.sort(byAt), evidence: evidence.sort(byAt) };
}

/* ── people: by ROLE, never by a name ─────────────────────────────────────── */
function roleText(u){ return low([u && u.role, u && u.title, u && u.profile, u && u.role2].map(s).join(' ')); }
function isAdminOwner(u){ if (!u) return false; return low(u.payType) === 'owner' || !!(u.roles && (u.roles.admin || u.roles.owner)) || /^(admin|owner)$/.test(low(u.role)) || u.isOwner === true || u.isAdmin === true; }
function isOffice(u){ if (!u) return false; return !!(u.roles && u.roles.office) || /\b(office|bookkeep|accounting|reception)\b/.test(roleText(u)) || /^office@/.test(low(u.email)); }
function isPm(u){ return !!u && !isAdminOwner(u) && !isOffice(u) && /project manager|\bpm\b|\bapm\b|assistant pm|superintendent/.test(roleText(u)); }
function kindOf(u){ return !u ? 'system' : isAdminOwner(u) || isOffice(u) ? 'office' : isPm(u) ? 'pm' : 'staff'; }
function userFor(users, name){ var k = low(name); if (!k) return null; return arr(users).filter(function(u){ return u && (low(u.name) === k || low(u.email) === k); })[0] || null; }
/* patch LEADSRC (owner 12/10: "any lead from nick or grayco means grayco leads" · "nick or wesley / admins … we dont get commission so make it
   grayco lead"): a lead person with the Admin role or an Owner 1 / Owner 2 seat (seats = owners.js resolve(): ids / e-mails) — or GrayCo
   itself — is a GrayCo lead, automatically. By ROLE / SEAT, never a name. An own-lead credit never goes to an owner / admin. */
function isOwnerPerson(name, users, seats){
  var k = low(name); if (!k) return false;
  if (/^(grayco|gray co|grayco construction|company|the company|office)$/.test(k.replace(/[^a-z ]/g, '').trim())) return true;
  var u = userFor(users, name);
  if (u && isAdminOwner(u) && !isOffice(u)) return true;
  return arr(seats).some(function(x){ return x && ((u && s(x.id) && s(x.id) === s(u.id)) || (low(x.email) && (low(x.email) === k || (u && low(x.email) === low(u.email)))) || (low(x.name) && low(x.name) === k)); });
}
/* the person a job's stored own-lead credit is for */
function leadPersonOf(j){ if (!j) return ''; var c = j.ownLeadClaim; return s(j.leadOwner || j.broughtInBy || (c && c.state !== 'rejected' && c.pm) || j.pm); }
/* an existing job credited as the own lead of an owner / admin / GrayCo → { person, why } (map it to GrayCo, no card, no commission effect) */
function ownerRule(j, users, seats){
  if (!j || storedOf(j) !== 'self') return null;
  var lc = j.leadSrcCheck; if (lc && lc.state === 'confirmed' && lc.decided && lc.decided.source === 'company') return null;
  var who = leadPersonOf(j); if (!isOwnerPerson(who, users, seats)) return null;
  return { person: who, why: 'GrayCo lead — ' + who + ' is an Owner / Admin (owners and admins get no own-lead commission)' };
}
function ownerFields(j, rule, now){
  var t = iso(now) || new Date(0).toISOString(), lc0 = j && j.leadSrcCheck && typeof j.leadSrcCheck === 'object' ? j.leadSrcCheck : { v: 1, log: [] };
  var entry = { at: t, by: 'auto (owner / admin rule)', action: 'owner', from: storedOf(j), to: 'company', owner: '', matched: s(rule && rule.why) };
  var f = { commissionSource: 'company', pmSourced: false, selfGenerated: false, leadIsMine: false, ownLead: false, graycoOrigin: true, broughtInBy: '', leadOwner: '',
    leadSource: 'GrayCo', leadSourceTag: 'GrayCo lead', leadSourceWhy: s(rule && rule.why), leadSourceAt: t, leadSourceV: 3,
    leadSrcCheck: Object.assign({}, lc0, { state: 'confirmed', ownerRule: true, decided: { source: 'company', owner: '', by: 'auto (owner / admin rule)', at: t, note: s(rule && rule.why) }, log: arr(lc0.log).concat([entry]) }) };
  if (j && j.ownLeadClaim && s(j.ownLeadClaim.state) !== 'rejected') f.ownLeadClaim = Object.assign({}, j.ownLeadClaim, { state: 'rejected', decidedBy: 'auto (owner / admin rule)', decidedAt: t, rule: 'owner / admin lead' });
  return { fields: f, entry: Object.assign({ job: s(j && j.id), name: s(j && j.name).slice(0, 120) }, entry) };
}
/* a company intake ON the job itself (it came in through a channel, not typed in) */
function intakeOf(j){
  if (!j) return '';
  if (j.rsLeadId || /^LEAD_RS_/.test(s(j.id))) return 'RoofScout';
  if (j.inboxId || j.leadInboxId) return 'Lead Inbox';
  if (j.websiteLead) return 'web form';
  if (j.partnerId || j.partnerCode) return 'partner';
  if (/^(website|api|watch|email|partner|partner-bid|referral|phone|missed-call|sms|voice|marketing|lsa|bid)$/i.test(s(j.origin))) return s(j.origin);
  return '';
}

/* ── patch LEADSRC-AUTO (owner 12/14 on a website "Commercial bid inquiry" card: "why is this a question, it's from our website") ──
   A GrayCo lead is decided AUTOMATICALLY — no card, logged "auto: company channel <name>", in money totals at once — only when ALL hold:
     · it came in through a COMPANY channel: website form (website-intake / mkt-public), company phone / missed call / text to the company
       number, a company inbox (leads@ / bids@ / info@ / office@ …), plan room / bid board, ads / Google LSA, RoofScout, the Lead Inbox;
     · no team member made it (no creator, or a system / intake name — not a person on the team list);
     · nothing ties it to a person: no PM claim / own-lead credit on it, no earlier lead / contact a team member brought in or typed in by
       hand, not a team member's personal mailbox or phone, no e-mail found only in a team member's own mailbox.
   Anything else stays a question for the Owner / Admin (the card says why). Gated by ROLE / RECORD, never a person's name. */
var CHAN_RX = [
  [/roof ?scout/, 'RoofScout'],
  [/\blsa\b|local services|google ads?\b|adwords|\bppc\b|facebook ads?|meta ads?|\bads?\b|paid search|marketing campaign/, 'ads / Google LSA'],
  [/website|web ?form|website-intake|mkt-public|grayco-cs\.com|\bweb\b|online form|free estimate request|commercial bid inquiry|storm \/ insurance damage|maintenance plan sign-up|report a problem/, 'website form'],
  [/plan ?room|bid ?board|bid ?watch|bid-?site|plan ?scan|dodge|building ?connected|planhub|isqft|construct ?connect|bid invitation|\binvitation\b|\bwatch\b|\bbid\b/, 'plan room / bid board'],
  [/missed[ -]?call|call ?rail|voicemail|company phone|phone call|\bphone\b|\bcall\b|\bvoice\b|\bsms\b|text message|\btext\b/, 'company phone'],
  [/\b(leads|bids|bid|info|office|estimating|estimates|sales|contact|hello)@|company e-?mail|lead inbox|\bemail\b|\be-mail\b/, 'company e-mail'] ];
var BOT_NAME = /^(system|auto|automatic|website|web|web form|intake|zapier|import|importer|server|crm|roofscout|callrail|lsa|google|bid ?watch|bid inbox|lead inbox|grayco photos|companycam)\b/i;
function srcText(r){ var x = r || {}, ex = x.leadExtra && typeof x.leadExtra === 'object' ? x.leadExtra : {};
  return low([x.origin, x.sourceKind, x.source, x.leadSource, x.channel, x.sourceChannel, x.websiteForm, ex.leadSource, ex.mkSource, ex.websiteForm].map(function(v){ return typeof v === 'object' ? '' : s(v); }).join(' | ')); }
var NOT_CHAN = /referr|self-generated|self generated|own lead|word of mouth|yard sign|walk-?in|friend|family|door ?knock|canvass|repeat customer|personal/;
function chanOfText(t){ t = low(t); if (NOT_CHAN.test(t)) return ''; for (var i = 0; i < CHAN_RX.length; i++) if (CHAN_RX[i][0].test(t)) return CHAN_RX[i][1]; return ''; }
var FORM_TITLE = /^(free estimate request|storm \/ insurance damage|commercial bid inquiry|maintenance plan sign-up|report a problem)\b/i;
/* the company channel the job itself came in through ('' = none on the record) */
function companyChannel(j, records){
  if (!j) return '';
  var ex = j.leadExtra && typeof j.leadExtra === 'object' ? j.leadExtra : {};
  if (j.rsLeadId || /^LEAD_RS_/.test(s(j.id))) return 'RoofScout';
  if (ex.lsaCheck || /\blsa\b|local services/.test(srcText(j))) return 'ads / Google LSA';
  if (j.websiteLead === true || ex.websiteLead === true || FORM_TITLE.test(s(j.name)) || FORM_TITLE.test(s(j.title))) return 'website form';
  var c = chanOfText(srcText(j)); if (c) return c;
  if (j.inboxId || j.leadInboxId) return 'company e-mail';
  /* the lead it was made from (same moment, so the matcher's "before" window skips it): its channel, if nobody on the team typed it in */
  var lids = [j.fromLeadId, j.leadId, j.sourceLeadId, j.convertedFrom, j.leadInboxId].map(s).filter(Boolean);
  for (var i = 0; lids.length && i < arr(records).length; i++) { var r = records[i];
    if (!r || lids.indexOf(s(r.id)) < 0 || !/^(leads|archivedLeads|inbox|calls|voicemails|texts|webforms|lsa|planroom|bids)$/.test(r.store)) continue;
    if (r.own) continue;
    var rc = chanOfText(r.src) || (r.intake ? (/^(calls|voicemails|texts)$/.test(r.store) ? 'company phone' : r.store === 'inbox' ? 'company e-mail' : /^(planroom|bids)$/.test(r.store) ? 'plan room / bid board' : r.store === 'lsa' ? 'ads / Google LSA' : 'website form') : '');
    if (rc) return rc; }
  return '';
}
function userByEmail(users, e){ e = low(e); return e ? arr(users).filter(function(u){ return u && low(u.email) === e; })[0] || null : null; }
function userByPhone(users, p){ var k = phoneKey(p); return k ? arr(users).filter(function(u){ return u && [u.phone, u.cell, u.mobile, u.workPhone].some(function(x){ return phoneKey(x) === k; }); })[0] || null : null; }
/* a team member (not an Owner / Admin, not the office — they are the company) */
function teamPerson(users, name, seats){ var u = userFor(users, name); if (!u) return null; return kindOf(u) === 'office' || isOwnerPerson(u.name, users, seats) ? null : u; }
/* → '' (nothing ties it to a person) | why it does */
function tieOf(j, M, ctx){
  var users = ctx.users, seats = ctx.seats, ex = j.leadExtra && typeof j.leadExtra === 'object' ? j.leadExtra : {};
  var c = j.ownLeadClaim; if (c && /^(pending|confirmed)$/.test(s(c.state)) && s(c.pm)) return s(c.pm) + ' claims it as his own lead';
  if (storedOf(j) === 'self') { var w = leadPersonOf(j); if (!isOwnerPerson(w, users, seats)) return 'it is credited as ' + (w || 'a PM') + '’s own lead'; }
  var lp = s(j.leadOwner || j.broughtInBy); if (lp && !isOwnerPerson(lp, users, seats)) return 'it is credited to ' + lp;
  var box = low(j.mailbox || j.inboxMailbox || j.toMailbox || ex.mailbox), bu = userByEmail(users, box);
  if (bu && kindOf(bu) !== 'office' && !isOwnerPerson(bu.name, users, seats)) return 'it came to ' + s(bu.name) + '’s own e-mail';
  var pu = userByPhone(users, j.toNumber || j.calledNumber || j.trackingNumber || j.inboundNumber || ex.toNumber || ex.calledNumber);
  if (pu && kindOf(pu) !== 'office' && !isOwnerPerson(pu.name, users, seats)) return 'it came to ' + s(pu.name) + '’s own phone';
  var why = '';
  arr(M.matches).some(function(m){
    if (m.own && !isOwnerPerson(m.own, users, seats)) { why = 'it matches an earlier ' + s(m.channel) + ' that ' + s(m.own) + ' brought in'; m.tie = why; return true; }
    var bp = m.by && !m.intake ? teamPerson(users, m.by, seats) : null;
    if (bp) { why = 'it matches an earlier ' + s(m.channel) + ' ' + s(bp.name) + ' entered by hand'; m.tie = why; return true; }
    if (m.store === 'mail') { var bx = s(m.mailbox).split(/,\s*/).filter(Boolean);
      if (bx.length && bx.every(function(b){ var u = userByEmail(users, b); return u && kindOf(u) !== 'office' && !isOwnerPerson(u.name, users, seats); })) { why = 'an earlier e-mail is only in ' + s(userByEmail(users, bx[0]).name) + '’s own mailbox'; m.tie = why; return true; } }
    return false; });
  if (why) return why;
  var ev = arr(M.evidence).filter(function(m){ return m.pmOwnMail || m.own; })[0];
  return ev ? 'an earlier record belongs to ' + (s(ev.own) || 'a team member') : '';
}
/* → { auto:true, channel, why } | { auto:false, ask } */
function autoOf(j, M, ctx, creator, u){
  if (creator && (u || !BOT_NAME.test(creator))) return { auto: false, ask: (u ? creator + ' (a team member)' : creator) + ' made or entered it by hand' };
  var ch = companyChannel(j, ctx.records);
  if (!ch) { var f = arr(M.matches)[0]; if (f && f.intake && !f.own) ch = chanOfText(f.src) || chanOfText(f.channel); }
  if (!ch) return { auto: false, ask: 'it did not come in through a company channel the CRM knows' };
  var tie = tieOf(j, M, ctx); if (tie) return { auto: false, ask: tie, channel: ch };
  return { auto: true, channel: ch, why: 'auto: company channel ' + ch + ' · no team member made it · nothing ties it to a person' };
}

/* → { proposed:'company'|'self', owner, creator, creatorKind, label, why, first, matches, evidence, at } */
function propose(job, ctx){
  var p0 = propose0(job, ctx);   /* patch LEADSRC-AUTO */
  if (p0.ownerRule) return p0;
  try {
    ctx = ctx || {};
    var j = job || {}, u = ctx.creatorUser || userFor(ctx.users, ctx.creator), creator = s(u ? u.name : ctx.creator);
    var M = { matches: p0.matches, evidence: p0.evidence };
    var a = autoOf(j, M, ctx, creator, u);
    if (a.auto && p0.proposed === 'company') return Object.assign(p0, { auto: { channel: a.channel, why: a.why }, first: p0.first || { at: p0.at, channel: a.channel },
      label: 'GrayCo lead — came in via ' + a.channel + ' (automatic)', why: a.why });
    if (a.auto) a = { auto: false, ask: 'the rule found no company record' };
    return Object.assign(p0, { ask: a.ask });
  } catch (e) { return p0; }
}
function propose0(job, ctx){
  ctx = ctx || {};
  var j = job || {}, at = ms(ctx.at) || bornAt(j), u = ctx.creatorUser || userFor(ctx.users, ctx.creator), creator = s(u ? u.name : ctx.creator), kind = ctx.creatorKind || kindOf(u);
  var M = matchJob(j, { records: ctx.records, mail: ctx.mail, at: at, creator: creator, creatorEmail: low(ctx.creatorEmail || (u && u.email)) });
  var base = { creator: creator, creatorKind: kind, matches: M.matches.slice(0, 25), evidence: M.evidence.slice(0, 15), matchCount: M.matches.length, at: iso(at), mailChecked: !!ctx.mailChecked };
  var intake = intakeOf(j);
  if (creator && isOwnerPerson(creator, ctx.users || (u ? [u] : []), ctx.seats)) return Object.assign(base, { proposed: 'company', owner: '', ownerRule: true, first: M.matches[0] ? { at: M.matches[0].at, channel: M.matches[0].channel } : null,
    label: 'GrayCo lead — an Owner / Admin’s lead', why: creator + ' is an Owner / Admin (owners and admins get no own-lead commission)' });   /* owner 12/10: no card */
  if (intake) return Object.assign(base, { proposed: 'company', owner: '', first: { at: iso(at), channel: intake }, label: 'GrayCo lead — came in via ' + intake, why: 'it came in through a company channel (' + intake + ')' });
  if (M.matches.length) { var f = M.matches[0];
    return Object.assign(base, { proposed: 'company', owner: '', first: { at: f.at, channel: f.channel }, label: 'GrayCo lead — first seen ' + ymd(f.at) + ' via ' + f.channel,
      why: 'matched ' + M.matches.length + ' earlier record' + (M.matches.length === 1 ? '' : 's') + ' (' + f.via.join(', ') + ')' }); }
  if (kind === 'office') return Object.assign(base, { proposed: 'company', owner: '', first: null, label: 'GrayCo lead — entered by Owner / Admin / Office', why: 'no earlier record; the office / an admin made it' });
  if (kind === 'system' || !creator) return Object.assign(base, { proposed: 'company', owner: '', first: null, label: 'GrayCo lead — not made by a person on the team', why: 'no earlier record; no team member made it' });
  return Object.assign(base, { proposed: 'self', owner: creator, first: null, label: creator + '’s own lead (proposed)', why: 'no match anywhere in the CRM' + (ctx.mailChecked ? ' or the company e-mail' : '') });
}

/* ── the switch ───────────────────────────────────────────────────────────── */
function cfgOf(v){
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
  v = v && typeof v === 'object' ? v : {};
  return { on: v.on !== false, since: s(v.since), by: s(v.by), at: s(v.at), history: arr(v.history).slice(-200) };
}
/* only the Owner / Admin role may change it → { ok, cfg } | { ok:false, error } */
function setSwitch(cur, on, user, now){
  if (!isAdminOwner(user)) return { ok: false, error: 'Only the Owner / Admin role can change the lead-source check.' };
  var c = cfgOf(cur), t = iso(now) || new Date(0).toISOString(), was = c.on;
  c.history = c.history.concat([{ at: t, by: s(user.name || user.email), from: was ? 'on' : 'off', to: on ? 'on' : 'off' }]);
  c.on = !!on; c.by = s(user.name || user.email); c.at = t;
  if (on && (!was || !c.since)) c.since = t;   /* jobs made from now on are checked */
  return { ok: true, cfg: c };
}
/* the first time the page sees no setting: ON from this moment (jobs made before it keep their values) */
function initCfg(cur, now){ var c = cfgOf(cur); if (!c.since && c.on) { c.since = iso(now); c.history = c.history.concat([{ at: c.since, by: 'default', from: '', to: 'on' }]); } return c; }

/* ── pending / decided ───────────────────────────────────────────────────── */
/* pending = a lead-source answer waits for the owner. A job made while the check is ON and not yet stamped is pending too. */
function isPending(job, cfg){
  if (!job) return false;
  var lc = job.leadSrcCheck;
  if (lc && typeof lc === 'object') return lc.state === 'pending';
  var c = cfg ? cfgOf(cfg) : null;
  if (!c || !c.on || !c.since) return false;
  var t = bornAt(job); return !!t && t >= ms(c.since) && !(job.leadSourceOverride && job.leadSourceOverride.source);
}
function storedOf(j){
  if (!j) return '';
  var cs = low(j.commissionSource);
  if (cs === 'self') return 'self';
  if (cs === 'company' || cs === 'grayco') return 'company';
  if (j.graycoOrigin === true || j.assignedByAdmin === true) return 'company';
  if (j.pmSourced === true || j.leadIsMine === true || j.ownLead === true) return 'self';
  return '';
}
function slimMatch(m){ var o = { store: s(m.store), channel: s(m.channel), id: s(m.id).slice(0, 120), at: s(m.at), via: arr(m.via).slice(0, 4) };
  if (m.name) o.name = s(m.name).slice(0, 60); if (m.mailbox) o.mailbox = s(m.mailbox).slice(0, 160); if (m.subject) o.subject = s(m.subject).slice(0, 160); if (m.why) o.why = s(m.why); if (m.pmOwnMail) o.pmOwnMail = true; if (m.gone) o.gone = true; if (m.own) o.own = s(m.own).slice(0, 60); if (m.tie) o.tie = s(m.tie).slice(0, 160); return o; }
function summary(p){ return p ? (p.proposed === 'company' ? 'GrayCo lead' : (p.owner + '’s own lead')) + ' — ' + s(p.why) : ''; }
/* the fields a new job gets: pending while the check is ON; otherwise decided at once by the rule (logged as automatic) */
function stampFields(job, p, o){
  o = o || {}; var t = iso(o.now) || new Date(0).toISOString();
  var lc = { v: 1, state: o.on === false ? 'confirmed' : 'pending', at: t, creator: s(p.creator), creatorKind: s(p.creatorKind), proposed: p.proposed, owner: s(p.owner), label: s(p.label), why: s(p.why),
    first: p.first || null, matches: arr(p.matches).map(slimMatch), evidence: arr(p.evidence).map(slimMatch), mailChecked: !!p.mailChecked, cardId: '', ask: s(p.ask),
    log: [{ at: t, by: 'auto', action: 'proposed', from: storedOf(job) || '', to: p.proposed, owner: s(p.owner), matched: summary(p) }] };
  if (p.auto && p.proposed === 'company' && !o.noAuto) { var da = decisionFields(Object.assign({}, job, { leadSrcCheck: lc }), 'company', { name: 'auto: company channel ' + s(p.auto.channel) }, t, s(p.auto.why)); da.fields.leadSrcCheck.auto = { channel: s(p.auto.channel), at: t }; return da.fields; }   /* patch LEADSRC-AUTO: never a card */
  if (p.ownerRule) { var d0 = decisionFields(Object.assign({}, job, { leadSrcCheck: lc }), 'company', { name: 'auto (owner / admin rule)' }, t, s(p.why)); d0.fields.leadSrcCheck.ownerRule = true; return d0.fields; }   /* owner 12/10: never a card */
  if (o.on === false) {
    var d = decisionFields(Object.assign({}, job, { leadSrcCheck: lc }), p.proposed === 'self' ? 'self' : 'company', { name: 'auto (check off)' }, t, 'the check was off: the rule decided');
    return d.fields;
  }
  return { leadSrcCheck: lc };
}
/* an Owner / Admin's decision → { fields, entry } (the fields every pay engine reads, the job's leadSrcCheck closed with the log line) */
function decisionFields(job, choice, user, now, note){
  var j = job || {}, t = iso(now) || new Date(0).toISOString(), by = s(user && (user.name || user.email)) || 'an admin';
  var lc0 = j.leadSrcCheck && typeof j.leadSrcCheck === 'object' ? j.leadSrcCheck : { v: 1, log: [] };
  var owner = choice === 'self' ? s(lc0.owner || (j.ownLeadClaim && j.ownLeadClaim.pm) || lc0.creator || j.createdBy || j.pm) : '';
  var from = lc0.state === 'confirmed' && lc0.decided ? lc0.decided.source : (storedOf(j) || '');
  var entry = { at: t, by: by, action: 'decided', from: from, to: choice, owner: owner, matched: summary(lc0.proposed ? lc0 : null) || s(lc0.why), note: s(note).slice(0, 300),
    proposed: s(lc0.proposed), matches: arr(lc0.matches).length };
  var lc = Object.assign({}, lc0, { state: 'confirmed', decided: { source: choice, owner: owner, by: by, at: t, note: s(note).slice(0, 300) }, log: arr(lc0.log).concat([entry]) });
  var f;
  if (choice === 'self') f = { commissionSource: 'self', pmSourced: true, selfGenerated: true, leadIsMine: true, ownLead: true, graycoOrigin: false, assignedByAdmin: false, broughtInBy: owner, leadOwner: owner,
    leadSource: 'Self-generated (' + owner + ')', leadSourceTag: 'PM’s own lead', leadSourceWhy: owner + '’s own lead — confirmed by ' + by, leadSourceAt: t, leadSourceV: 3,
    ownLeadClaim: Object.assign({}, j.ownLeadClaim || {}, { pm: owner, state: 'confirmed', decidedBy: by, decidedAt: t, rule: 'lead-source check' }) };
  else f = { commissionSource: 'company', pmSourced: false, selfGenerated: false, leadIsMine: false, ownLead: false, graycoOrigin: true, broughtInBy: '', leadOwner: '',
    leadSource: 'GrayCo', leadSourceTag: 'GrayCo lead', leadSourceWhy: (lc0.label && lc0.proposed === 'company' ? lc0.label : 'GrayCo lead') + ' — confirmed by ' + by, leadSourceAt: t, leadSourceV: 3 };
  if (choice !== 'self' && j.ownLeadClaim && s(j.ownLeadClaim.state) !== 'rejected') f.ownLeadClaim = Object.assign({}, j.ownLeadClaim, { state: 'rejected', decidedBy: by, decidedAt: t, rule: 'lead-source check' });
  f.leadSrcCheck = lc;
  return { fields: f, entry: Object.assign({ job: s(j.id), name: s(j.name).slice(0, 120) }, entry) };
}
function canDecide(user){ return isAdminOwner(user); }

/* ── the ✅ Approvals card ─────────────────────────────────────────────────── */
function cardFor(job, p, o){
  o = o || {}; var j = job || {}, who = p.proposed === 'self' ? s(p.owner) : s(p.creator);
  var re = !!o.recheck, id = 'appr_leadsrc_' + s(j.id) + (re ? '_re' + s(o.stamp || '').replace(/[^0-9a-z]/gi, '').slice(0, 14) : '');
  var what = p.proposed === 'company' ? 'GrayCo lead (matched ' + (p.first ? p.first.channel : 'a company channel') + ')' : s(p.owner) + '’s own lead (no match found)';
  return { id: id, kind: KIND, title: 'Confirm lead source: ' + (s(j.name) || s(j.id)) + ' — Proposed: ' + what, pid: s(j.id), jobName: s(j.name),
    subject: 'Confirm lead source', html: '', channel: 'decision',
    meta: { leadSource: true, adminOnly: true, recheck: re, proposed: p.proposed, owner: s(p.owner), creator: s(p.creator), creatorKind: s(p.creatorKind), label: s(p.label), why: s(p.why),
      first: p.first || null, matches: arr(p.matches).map(slimMatch), evidence: arr(p.evidence).map(slimMatch), mailChecked: !!p.mailChecked, pmName: who, stored: storedOf(j), ask: s(p.ask) } };
}
/* what a person may see of a match: subjects / mailboxes only for the Owner / Admin role; never a message body */
function matchesFor(card, admin){
  var m = (card && card.meta) || card || {};
  function cut(x){ var o = Object.assign({}, x); if (!admin) { delete o.subject; delete o.mailbox; } delete o.text; delete o.snippet; delete o.body; return o; }
  return { matches: arr(m.matches).map(cut), evidence: arr(m.evidence).map(cut) };
}

/* ── money: a decision never changes a paid commission ───────────────────── */
/* entry = gc_commission_paid[pid] (or none); checkStatus = its check's status ('entered' = not written yet); newAmount = the engine's
   answer with the new source → { action: 'none' | 'recalc' | 'adjust', from, to, delta } */
function commissionEffect(o){
  o = o || {};
  var e = o.entry, to = s(o.newSource) === 'self' ? 'self' : 'gray';
  if (!e || typeof e !== 'object') return { action: 'none' };   /* nothing worked out yet: the normal run uses the new source */
  if (s(e.source) === to) return { action: 'none' };              /* it was already worked out on this source */
  var paid = s(o.checkStatus) !== 'entered';                     /* a written / signed / missing check counts as paid: never changed silently */
  if (!paid) return { action: 'recalc', from: r2(e.amount), to: r2(o.newAmount) };
  return { action: 'adjust', from: r2(e.amount), to: r2(o.newAmount), delta: r2(r2(o.newAmount) - r2(e.amount)) };
}
function adjustmentLine(job, eff, user, now, why){
  var t = iso(now) || new Date(0).toISOString();
  return { id: 'cadj_' + s(job && job.id) + '_' + t.replace(/[^0-9]/g, '').slice(0, 14), jobId: s(job && job.id), jobName: s(job && job.name).slice(0, 120), pm: s(job && (job.pm || job.soldBy)),
    paid: r2(eff.from), correct: r2(eff.to), delta: r2(eff.delta), status: 'awaiting owner OK', at: t, by: s(user && (user.name || user.email)), why: s(why).slice(0, 300) };
}
/* payable totals: a pending job's amount is never in them */
function payableTotal(rows, pendingOf){
  var tot = 0, pend = [];
  arr(rows).forEach(function(r){ if (!r) return; if (pendingOf(r)) { pend.push(r); return; } tot = r2(tot + r2(r.amount)); });
  return { total: tot, pending: pend, pendingText: pend.length ? PENDING_TEXT : '' };
}

/* ── 📊 Leads given to PMs (owner 12/10: "i need to make sure we can keep track of all our leads to our pms") ─────────────
   One row per lead handed to a PM (a person on the people list whose role is a PM / APM / estimator / sales — by ROLE): the day it was
   given (assignedAt, else when it arrived), the PM, GrayCo or the PM's own (this file's rule: the owner's decision, else the PM's own only
   when confirmed or still proposed with no match; an Owner / Admin is never an own lead), the stage (lead / appointment / estimate sent /
   signed / lost), days since the last touch (call / text / e-mail / visit / appointment / estimate logged on the lead or its job), and the
   value once signed (the job's contract + approved change orders when the caller gives contractOf, else the job's contract amount).
   Per PM: given, contacted (a touch after it was given), appointment (or further), signed, close % (signed ÷ decided = signed + lost, the
   📊 scoreboard's rule). ⚠ = an open lead with no touch for 3 days or more. The lead's source channel is filled only for admin: true.
   D = { leads, projects, users, now, from, to (YYYY-MM-DD), pm, admin, contractOf, sourceOf } */
var STALE_DAYS = 3;
var PMISH = /project manager|\bpm\b|\bapm\b|assistant pm|estimat|sales|superintendent/i;
function dayOf(t){ var d = new Date(t - 6 * 3600e3); return isNaN(d) ? '' : d.toISOString().slice(0, 10); }   /* Memphis day (CST; close enough for a date filter) */
function lastTouchOf(l, p){
  var best = 0;
  function see(v){ var t = ms(v); if (t > best) best = t; }
  [l, p].forEach(function(x){ if (!x) return;
    arr(x.activity).forEach(function(a){ if (!/^(system|auto|status|edit)$/i.test(s(a.type || a.kind))) see(a.at || a.date); });
    arr(x.calls).forEach(function(a){ see(a.at || a.date); }); arr(x.followUps).forEach(function(a){ see(a.at || a.date); }); arr(x.contactLog).forEach(function(a){ see(a.at || a.date); });
    arr(x.texts).forEach(function(a){ see(a.at || a.date); }); arr(x.emails).forEach(function(a){ see(a.at || a.sentAt || a.date); });
    see(x.contactedAt); see(x.firstContactAt); see(x.lastContactAt); see(x.lastTouchAt); see(x.apptSetAt); see(x.estimateSentAt); see(x.proposalSentAt); see(x.signedAt); });
  return best;
}
function stageOfLead(l, p){
  var st = low(l.stage || l.status), ps = low(p && (p.status || p.stage));
  if (/lost|dead|declin|no ?bid|junk/.test(st) || (p && /lost|cancel|declin/.test(ps))) return 'lost';
  if (/won|sold|signed/.test(st) || (p && (/^(approved|active|in progress|scheduled|complete|completed|closed|sold|signed|won)$/.test(ps) || s(p.signedAt) || s(p.contractSignedAt)))) return 'signed';
  if (/estimate|quote|proposal|negotiat|sent/.test(st) || s(l.estimateSentAt) || s(l.proposalSentAt) || (p && (s(p.estimateSentAt) || s(p.proposalSentAt)))) return 'estimate sent';
  if (/visit|appoint|inspect|measure/.test(st) || s(l.apptDate) || s(l.apptSetAt) || (p && s(p.apptDate))) return 'appointment';
  return 'lead';
}
var STAGE_RANK = { lead: 0, appointment: 1, 'estimate sent': 2, signed: 3, lost: -1 };
function sourceKind(l, p, users){
  var x = p && (p.leadSrcCheck || storedOf(p)) ? p : l;
  var lc = x.leadSrcCheck;
  if (lc && lc.state === 'confirmed' && lc.decided) return lc.decided.source === 'self' && !isOwnerPerson(lc.decided.owner, users) ? { k: 'own', t: s(lc.decided.owner) + '’s own lead', ok: true } : { k: 'grayco', t: 'GrayCo lead', ok: true };
  if (lc && lc.state === 'pending') return { k: 'pending', t: PENDING_TEXT + ' (proposed ' + (lc.proposed === 'self' ? 'own lead' : 'GrayCo') + ')', ok: false };
  var who = leadPersonOf(x);
  if (storedOf(x) === 'self' && !isOwnerPerson(who, users)) { var cl = x.ownLeadClaim, conf = !cl || cl.state === 'confirmed'; return { k: 'own', t: who + '’s own lead' + (conf ? '' : ' (to confirm)'), ok: conf }; }
  var ll = l && l.leadSrcLead; if (ll && ll.proposed === 'self' && !isOwnerPerson(ll.owner, users) && !storedOf(x)) return { k: 'own', t: s(ll.owner) + '’s own lead (proposed)', ok: false };
  return { k: 'grayco', t: 'GrayCo lead', ok: true };
}
function contractOfJob(p){ if (!p) return 0; var keys = ['contractAmount', 'contract', 'contractTotal', 'contractValue', 'soldPrice', 'price', 'value', 'amount', 'total']; for (var i = 0; i < keys.length; i++) { var v = Number(String(p[keys[i]] == null ? '' : p[keys[i]]).replace(/[$,\s]/g, '')); if (isFinite(v) && v > 0) return v; } return 0; }
function handedRows(D){
  D = D || {};
  var nowMs = ms(D.now) || Date.now(), users = arr(D.users), from = s(D.from), to = s(D.to), only = low(D.pm);
  var pmUser = function(n){ var u = userFor(users, n); return u && u.active !== false && !isAdminOwner(u) && !isOffice(u) && PMISH.test(roleText(u)) ? u : null; };
  var jobBy = {}, jobByLead = {};
  arr(D.projects).forEach(function(p){ if (!p || p.deleted) return; jobBy[s(p.id)] = p; [p.leadId, p.fromLeadId, p.sourceLeadId].forEach(function(k){ if (s(k)) jobByLead[s(k)] = p; }); });
  var rows = [];
  arr(D.leads).forEach(function(l){
    if (!l || l.deleted || l._deleted || l.demo === true || l.test === true || s(l.mergedInto)) return;
    var pmName = s(l.pm || l.assignedTo || l.estimator || l.apm); if (!pmName) return;
    var u = pmUser(pmName); if (!u) return;                     /* handed to a PM-role person (never an Owner / Admin / the office) */
    var given = ms(l.assignedAt || l.pmAssignedAt || l.handedAt) || bornAt(l); if (!given) return;
    var gd = dayOf(given); if ((from && gd < from) || (to && gd > to)) return;
    if (only && low(u.name) !== only) return;
    var p = jobByLead[s(l.id)] || jobBy[s(l.jobId || l.projectId || l.convertedTo || l.convertedJobId)] || null;
    var stage = stageOfLead(l, p), last = lastTouchOf(l, p), touchedAfter = last >= given - SLACK, ref = Math.max(last, given);
    var days = Math.max(0, Math.floor((nowMs - ref) / DAY_MS)), open = stage !== 'signed' && stage !== 'lost';
    var src = sourceKind(l, p, users);
    var val = 0; if (stage === 'signed' && p) { try { val = typeof D.contractOf === 'function' ? Number(D.contractOf(p)) || 0 : 0; } catch (e) { val = 0; } if (!val) val = contractOfJob(p); }
    var r = { id: s(l.id), jobId: p ? s(p.id) : '', name: s(l.name || l.client || l.title).slice(0, 80), pm: s(u.name), given: gd, givenAt: iso(given), kind: src.k, kindText: src.t, kindOk: src.ok,
      stage: stage, contacted: touchedAfter && last > 0, lastTouch: last ? iso(last) : '', days: days, stale: open && days >= STALE_DAYS, value: stage === 'signed' ? r2(val) : null };
    if (D.admin === true) { try { r.source = s(typeof D.sourceOf === 'function' ? D.sourceOf(l, p) : (l.leadSource || l.source || l.origin)); } catch (e) { r.source = ''; } }
    rows.push(r);
  });
  rows.sort(function(a, b){ return a.given < b.given ? 1 : a.given > b.given ? -1 : (a.name < b.name ? -1 : 1); });
  var by = {};
  rows.forEach(function(r){ var x = by[r.pm] || (by[r.pm] = { pm: r.pm, given: 0, contacted: 0, appt: 0, signed: 0, lost: 0, stale: 0, value: 0, grayco: 0, own: 0, pending: 0 });
    x.given++; if (r.contacted || STAGE_RANK[r.stage] >= 1) x.contacted++; if (STAGE_RANK[r.stage] >= 1) x.appt++; if (r.stage === 'signed') { x.signed++; x.value = r2(x.value + (r.value || 0)); } if (r.stage === 'lost') x.lost++;
    if (r.stale) x.stale++; x[r.kind === 'own' ? 'own' : r.kind === 'pending' ? 'pending' : 'grayco']++; });
  var totals = Object.keys(by).sort().map(function(k){ var x = by[k]; x.closePct = x.signed + x.lost ? Math.round(x.signed / (x.signed + x.lost) * 1000) / 10 : null; return x; });
  var all = { pm: 'All PMs', given: 0, contacted: 0, appt: 0, signed: 0, lost: 0, stale: 0, value: 0, grayco: 0, own: 0, pending: 0 };
  totals.forEach(function(x){ Object.keys(all).forEach(function(k){ if (k !== 'pm') all[k] = k === 'value' ? r2(all[k] + x[k]) : all[k] + x[k]; }); });
  all.closePct = all.signed + all.lost ? Math.round(all.signed / (all.signed + all.lost) * 1000) / 10 : null;
  return { rows: rows, totals: totals, all: all, from: from, to: to, pm: s(D.pm), staleDays: STALE_DAYS };
}
var DAY_MS = 864e5;

var API = { KEY: KEY, LOG_KEY: LOG_KEY, ADJ_KEY: ADJ_KEY, KIND: KIND, ADJ_KIND: ADJ_KIND, PENDING_TEXT: PENDING_TEXT, STORES: STORES,
  phoneKey: phoneKey, emailKey: emailKey, phonesIn: phonesIn, addrKey: addrKey, sameAddr: sameAddr, addrInText: addrInText, nameKey: nameKey, sameName: sameName, isCommercial: isCommercial,
  idnOf: idnOf, bornAt: bornAt, collect: collect, collectMail: collectMail, listOf: listOf, matchJob: matchJob, propose: propose, intakeOf: intakeOf, companyChannel: companyChannel, autoOf: autoOf, tieOf: tieOf, chanOfText: chanOfText,
  isAdminOwner: isAdminOwner, isOffice: isOffice, isOwnerPerson: isOwnerPerson, leadPersonOf: leadPersonOf, ownerRule: ownerRule, ownerFields: ownerFields, isPm: isPm, kindOf: kindOf, userFor: userFor,
  cfgOf: cfgOf, setSwitch: setSwitch, initCfg: initCfg, isPending: isPending, storedOf: storedOf, stampFields: stampFields, decisionFields: decisionFields, canDecide: canDecide,
  cardFor: cardFor, matchesFor: matchesFor, commissionEffect: commissionEffect, adjustmentLine: adjustmentLine, payableTotal: payableTotal, handedRows: handedRows, lastTouchOf: lastTouchOf, stageOfLead: stageOfLead, STALE_DAYS: STALE_DAYS, ymd: ymd, ms: ms, r2: r2 };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (root) root.GCLeadCheck = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
