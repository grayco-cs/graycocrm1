/* LEADORIGIN-CORE-BEGIN */
/* ============================================================================
   lead-origin.js: WHOSE LEAD IS IT, HOW DID IT COME IN, AND WHAT HAPPENED SINCE (patch LEADORIGIN, owner 12/16)

   Owner (12/16), after three leads assigned to a PM all showed as his own lead although GrayCo gave him two of them:
   "we need to … make sure we can qualify the default as GrayCo … we need to go through the steps to get these leads in our
   system correctly whether this was google, website, phone call at office etc. It needs to go through channels from office
   to admin to assigned correctly, and we need to trace every lead and its activity … I don't want a lot of big checks and
   balances but we need to check it all silently and put things in correct places, all within the CRM."
   + "when the PM enters the lead in he checks his lead and if it's a GrayCo lead for sure it's already marked GrayCo lead."
   + "office should put a lead into the system from phone calls and then send to admin for approval or send to PM …"

   WHY IT HAPPENED: the CRM's "made by hand" rule (patch PMTRACK / LEADHOLD, index.html stamp() and LEADSRC2 atCreate) said a
   lead a PM-role person typed in, with no earlier record at that address / phone / e-mail, is that PM's lead ("own lead —
   confirm", source "Self-generated (<PM>)", the PM assigned to it). A lead the office gave him by phone has no earlier record
   in the CRM, so it became "his" — the creator decided, not the facts.

   THE RULE NOW (the server and the CRM page run this same file — window.GCLeadOrigin):
     1. Every lead is GrayCo's (leadOrigin 'grayco'). It is a PM's own ONLY when a PM ticks "This is my own lead (I brought it
        in)" with a reason AND an Admin (by ROLE) approves it on the quiet ✅ Approvals card. Until then it shows as GrayCo.
        Making a lead never sets PM-own by itself, whoever types it in.
     2. The box is LOCKED (GrayCo for sure) when the CRM knows it came through GrayCo: a company channel on the record
        (website form, call / text to a GrayCo number, Google, claims@, CompanyCam, bid platform), the office / an admin
        entered or assigned it, or it matches an earlier GrayCo lead / customer (phone, e-mail or street address).
        A locked lead's own-claim is refused here — the page, the server (lead-source.js 'origin-own') and the nightly check.
     3. Every lead has an intake channel (CHANNELS). Known ones are filled by themselves; a manual add is one dropdown
        (office / admin default "Phone call to office").
     4. Office → admin → assigned: the trail records who took it in, who assigned it and when. Office intake goes to an admin
        card ("📋 New lead from the office: … — assign", default) or straight to anyone (the office's permission); a PM's own
        new lead goes on the admin's quiet "🧭 New leads to confirm" list (no card, no texts).
     5. trailOf(): created / assigned / contacted / notes / appointment / estimate / stage, from records the CRM already has.
     6. check() + nightly(): the quiet daily check (piggybacks on the nightly data check, data-check.js). It never sends a text
        or an e-mail and never rewrites the leads list itself: what it can fill safely (a channel from source data, trail lines
        from existing appointments / estimates) and what needs a person go to gc_kv "gc_lead_origin"; an Admin / Office page
        puts the safe fills on the leads through the CRM's own save and shows the rest under "🧭 Lead check" in the Leads tab.
        Its first run is the migration (once, logged, archive-only: the old own-lead fields are kept under "was").
   Gated by ROLE, never by a person's name. Pure apart from nightly() (callers pass the time). No timers.
   ========================================================================== */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function ms(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return v < 1e12 ? v * 1000 : v; var d = Date.parse(s(v)); return isNaN(d) ? 0 : d; }
function iso(t){ var d = new Date(typeof t === 'number' ? t : ms(t) || Date.now()); return isNaN(d) ? new Date().toISOString() : d.toISOString(); }
function clone(o){ return JSON.parse(JSON.stringify(o || {})); }

var VERSION = 1, SIDE_KEY = 'gc_lead_origin';
/* [key, icon, words, short chip] — GrayCo channels first; "PM's own" only with an admin's OK */
var CHANNELS = [
  ['admin_handoff', '📱', 'Owner / admin sent it to me (text or call)', 'Admin handoff'],   /* patch LEADQUEUE (owner 12/16): "we've been texting our personal numbers to pms for leads … they are grayco leads" */
  ['office_call', '☎️', 'Phone call to office', 'Office call'],
  ['website', '🌐', 'Website form', 'Website'],
  ['google', '🏷', 'Google (Ads / Business Profile)', 'Google'],
  ['office_text', '💬', 'Text to GrayCo number', 'GrayCo text'],
  ['walkin', '🚶', 'Walk-in / in person', 'Walk-in'],
  ['ref_customer', '🤝', 'Referral — customer', 'Customer referral'],
  ['ref_sub', '🤝', 'Referral — sub', 'Sub referral'],
  ['ref_other', '🤝', 'Referral — other', 'Referral'],
  ['companycam', '📷', 'CompanyCam', 'CompanyCam'],
  ['bid', '🏗', 'Bid platform (BuildingConnected etc.)', 'Bid platform'],
  ['claims', '🛡', 'Insurance claim (claims@)', 'Insurance claim'],
  ['repeat', '🔁', 'Repeat customer', 'Repeat customer'],
  ['pm_own', '👤', 'PM’s own (needs approval)', 'PM’s own?'],
  ['other', '•', 'Other', 'Other']];
var CH = {}; CHANNELS.forEach(function(c){ CH[c[0]] = c; });
/* the channels that make a lead GrayCo's for sure when the CRM itself knows them */
var LOCK_CH = { admin_handoff: 1, website: 1, office_call: 1, office_text: 1, google: 1, claims: 1, companycam: 1, bid: 1 };
var OWN_FIELDS = ['commissionSource', 'pmSourced', 'selfGenerated', 'leadIsMine', 'ownLead', 'graycoOrigin', 'broughtInBy', 'leadOwner', 'leadSource', 'leadSourceTag', 'leadSourceWhy', 'ownLeadClaim', 'createdByPm', 'source'];
var STAGE_AHEAD = /site ?visit|estimat|proposal|quote|bid sent|estimate sent|negotiat/i;
var CLOSED = /^(won|lost|dead|deleted|converted|declined|not\s*bidding|no\s*bid|pass(ed)?|archived|cancell?ed|closed|dismissed|merged)$/i;

/* ── people: by ROLE ─────────────────────────────────────────────────────── */
function isAdminU(u){ if (!u) return false; if (u.kind) return u.kind === 'admin'; var r = obj(u.roles); return low(u.payType) === 'owner' || !!(r.admin || r.owner) || /^(admin|owner)$/.test(low(u.role)) || u.isAdmin === true || u.admin === true; }
function isOfficeU(u){ if (!u) return false; if (u.kind) return u.kind === 'office'; return !isAdminU(u) && (!!obj(u.roles).office || u.office === true || /^office/i.test(s(u.role)) || low(u.profile) === 'office'); }
/* patch PMJAN ROLEKIND: an estimator is an estimator (was read as "pm"); both are staff who take leads in themselves (staffK) */
function isEstU(u){ if (!u) return false; if (u.kind) return u.kind === 'estimator'; var t = [u.role, u.title].map(s).join(' '); return /estimat/i.test(t) && !/project manager|\bpm\b/i.test(t); }
function kindOf(u){ return !u ? 'system' : isAdminU(u) ? 'admin' : isOfficeU(u) ? 'office' : isEstU(u) ? 'estimator' : 'pm'; }
function staffK(k){ return k === 'pm' || k === 'estimator'; }
function kindWord(k){ return k === 'admin' ? 'admin' : k === 'office' ? 'office' : k === 'pm' ? 'PM' : k === 'estimator' ? 'estimator' : 'the CRM'; }

/* ── channels ────────────────────────────────────────────────────────────── */
function srcText(l){ var x = obj(l), ex = obj(x.leadExtra);
  return low([x.source, x.leadSource, x.mkSource, x.sourceKind, x.origin, x.mailbox, x.inboxMailbox, x.toMailbox, x.createdVia, ex.leadSource, ex.mkSource, ex.mailbox, ex.websiteForm].map(function(v){ return typeof v === 'object' ? '' : s(v); }).join(' | ')); }
/* the channel the record itself shows ('' = the CRM does not know) — never a person's pick */
function knownChannel(l){
  if (!l) return '';
  var x = srcText(l), id = s(l.id), ex = obj(l.leadExtra);
  if (/claims@/.test(x) || low(l.origin) === 'claims' || l.claimsInbox === true) return 'claims';
  if (l.ccamId || l.ccProjectId || l._ccAuto || l._ccServer || /^(LCC_|LCCR_|PRJcc_|LGN_)/.test(id) || /companycam|grayco photos/.test(x)) return 'companycam';
  if (l.textMessage || l.smsFrom || /text message|\bsms\b|text to (the )?grayco/.test(x)) return 'office_text';
  if (l.lsaCall || ex.lsaCheck || /google|\blsa\b|local services|business profile|\bgbp\b/.test(x)) return 'google';
  if (l.callSid || l.missedCall || l.callrailId || /missed call|callrail|phone call|call tracking|office line/.test(x)) return 'office_call';
  if (/^LBB_/.test(id) || l.fromBidBoard || low(l.origin) === 'watch' || /bids@|buildingconnected|building connected|planhub|isqft|constructconnect|plan ?room|bid ?board|dodge/.test(x)) return 'bid';
  if (l.websiteLead === true || ex.websiteLead === true || low(l.origin) === 'website' || /website|web ?form|grayco-cs\.com|mkt-public/.test(x)) return 'website';
  if (/repeat customer|past customer/.test(x)) return 'repeat';
  return '';
}
function validCh(c){ return CH[s(c)] ? s(c) : ''; }
function channelOf(l){ return validCh(l && l.intakeChannel) || knownChannel(l); }
function chanWords(c){ var x = CH[c]; return x ? x[1] + ' ' + x[2] : '❔ not set'; }
function chip(c){ var x = CH[c]; return x ? x[1] + ' ' + x[3] : ''; }

/* ── whose lead ──────────────────────────────────────────────────────────── */
function ownState(l){
  var p = obj(l && l.pmOwn); if (/^(pending|approved|rejected)$/.test(s(p.state))) return s(p.state);
  var c = obj(l && l.ownLeadClaim), lc = obj(l && l.leadSrcCheck);
  if (c.state === 'confirmed' || (lc.state === 'confirmed' && obj(lc.decided).source === 'self')) return 'approved';   /* an admin's earlier confirm stands */
  return '';
}
function ownPm(l){ var p = obj(l && l.pmOwn), c = obj(l && l.ownLeadClaim), d = obj(obj(l && l.leadSrcCheck).decided); return s(p.pm || c.pm || d.owner || (l && (l.leadOwner || l.broughtInBy))); }
function originOf(l){ return ownState(l) === 'approved' ? 'pm' : 'grayco'; }
/* shows as a PM's own lead today without an admin's OK (the 12/16 screenshot) */
function legacyOwn(l){
  if (!l || ownState(l) === 'approved') return false;
  var c = obj(l.ownLeadClaim);
  return l.ownLead === true || l.leadIsMine === true || l.selfGenerated === true || l.pmSourced === true || low(l.commissionSource) === 'self' || c.state === 'pending'
    || /self-generated|own lead|pm.s own/i.test(s(l.source) + ' ' + s(l.leadSourceTag) + ' ' + s(l.leadSource));
}
function snapshot(l){ var o = {}; OWN_FIELDS.forEach(function(k){ if (l && l[k] !== undefined) o[k] = clone({ v: l[k] }).v; }); return o; }
function companyFields(why){ return { commissionSource: 'company', pmSourced: false, selfGenerated: false, leadIsMine: false, ownLead: false, graycoOrigin: true, broughtInBy: '', leadOwner: '', leadSourceTag: 'GrayCo lead', leadSourceWhy: s(why) || 'GrayCo lead (default)', ownLeadClaim: null, leadOrigin: 'grayco' }; }
function toGrayCo(o, why, by, at){
  var was = snapshot(o);
  Object.assign(o, companyFields(why));
  if (/^self-generated/i.test(s(o.source))) o.source = '';
  if (/^self-generated/i.test(s(o.leadSource))) o.leadSource = 'GrayCo';
  if (Object.keys(was).length) o.originWas = arr(o.originWas).concat([{ at: at, by: s(by), why: s(why), fields: was }]).slice(-20);   /* archive, never lost */
  return o;
}

/* ── keys for matching ───────────────────────────────────────────────────── */
function phone10(v){ var d = s(v).replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d.length === 10 ? d : ''; }
function mail(v){ var e = low(v); return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e) ? e : ''; }
function addrKey(a){ var line = low(a).split(',')[0].replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); var m = /^(\d+)\s+(?:[nsew]\s+)?([a-z0-9]+)/.exec(line); return m ? m[1] + ' ' + m[2] : ''; }
function keysOf(r){ var x = obj(r), out = [];
  [x.phone, x.clientPhone, x.customerPhone, x.mobile, x.cell, x.smsFrom, x.from].forEach(function(p){ var k = phone10(p); if (k) out.push('p:' + k); });
  [x.email, x.clientEmail, x.customerEmail].forEach(function(e){ var k = mail(e); if (k) out.push('e:' + k); });
  [x.address, x.jobAddress, x.street].forEach(function(a){ var k = addrKey(a); if (k) out.push('a:' + k); });
  return out.filter(function(k, i){ return out.indexOf(k) === i; }); }
function born(r){ return ms(r && (r.createdAt || r.receivedAt || r.created || r.dateAdded)); }

/* ── locked = GrayCo for sure → '' | the reason ─────────────────────────── */
function lockReason(l, ctx){
  ctx = ctx || {}; if (!l) return '';
  if (obj(l.leadAuto).state === 'grayco' && s(l.leadAuto.why)) return s(l.leadAuto.why);   /* patch LEADAUTO: what the server found */
  if (validCh(l.intakeChannel) === 'admin_handoff') return 'an owner / admin sent it' + (s(obj(l.handoffBy).name) ? ' (' + s(obj(l.handoffBy).name) + ')' : '') + ' — a GrayCo lead';   /* patch LEADQUEUE */
  var k = knownChannel(l); if (LOCK_CH[k]) return 'it came in through ' + CH[k][2];
  var ib = obj(l.intakeBy); if (ib.kind === 'office' || ib.kind === 'admin') return 'the ' + kindWord(ib.kind) + ' took it in';
  if (l.officeIntake) return 'the office took it in';
  var to = low(l.pm || l.estimator || l.assignedTo), by = low(l.assignedBy);
  if (l.assignedByAdmin === true) return 'the office / an admin assigned it';
  if (to && by && by !== to && !/grayco photos|self|auto|routing|system/.test(by)) return 'it was assigned to ' + s(l.pm || l.estimator || l.assignedTo) + ' by ' + s(l.assignedBy);
  var t = arr(l.trail).filter(function(e){ return e.k === 'assigned' && s(e.by) && s(e.to) && low(e.by) !== low(e.to) && !/auto|routing|system/i.test(s(e.by)); })[0];
  if (t) return 'it was assigned by ' + s(t.by);
  var mine = keysOf(l); if (!mine.length) return '';
  var at = born(l), id = s(l.id), hit = null;
  arr(ctx.leads).some(function(o){ if (!o || s(o.id) === id || o.deleted || ownState(o) === 'approved' || legacyOwn(o)) return false;
    var t0 = born(o); if (at && t0 && t0 > at) return false;
    var ks = keysOf(o); var m = mine.filter(function(x){ return ks.indexOf(x) >= 0; })[0]; if (m) { hit = { what: 'GrayCo lead “' + s(o.name || o.title || o.id) + '”', via: m }; return true; } return false; });
  if (!hit) arr(ctx.customers).some(function(o){ if (!o || o.deleted) return false; var ks = keysOf(o); var m = mine.filter(function(x){ return ks.indexOf(x) >= 0; })[0]; if (m) { hit = { what: 'customer “' + s(o.name || o.company || o.id) + '”', via: m }; return true; } return false; });
  if (hit) return 'it matches the ' + hit.what + ' (same ' + ({ p: 'phone', e: 'e-mail', a: 'address' })[hit.via[0]] + ')';
  return '';
}

/* ── the trail ──────────────────────────────────────────────────────────── */
function tline(k, at, by, text, ref, to){ var e = { k: k, at: iso(at), by: s(by), text: s(text).slice(0, 300), ref: s(ref) }; if (s(to)) e.to = s(to); return e; }
function addTrail(o, e){ var t = arr(o.trail); var key = e.k + '|' + (e.ref || e.at); if (t.some(function(x){ return x.k + '|' + (x.ref || x.at) === key; })) return false; t.push(e); o.trail = t.slice(-200); return true; }
function apptsFor(l, recs){ var id = s(l.id); return arr(recs && recs.schedule).filter(function(x){ return !x.deleted && (s(x.leadId) === id || (s(l.pid) && s(x.projectId || x.pid) === s(l.pid) && /appoint|estimate|visit|inspect|walk/i.test(s(x.type) + ' ' + s(x.apptKind)))); }); }
function estsFor(l, recs){ var id = s(l.id), ids = [l.estimateId, l.estId].map(s).filter(Boolean); return arr(recs && recs.estimates).filter(function(x){ return !x.deleted && (s(x.leadId) === id || ids.indexOf(s(x.id)) >= 0); }); }
/* the trail entries the records prove (with a stable ref so a line is never added twice) */
function derived(l, recs){
  var out = [], ch = channelOf(l), ib = obj(l.intakeBy);
  if (born(l)) out.push(tline('created', born(l), ib.name || l.createdBy || l.addedBy, 'Lead created' + (s(ib.name || l.createdBy || l.addedBy) ? ' by ' + s(ib.name || l.createdBy || l.addedBy) + (ib.kind ? ' (' + kindWord(ib.kind) + ')' : '') : '') + ' — ' + (ch ? 'came in: ' + CH[ch][2] : 'channel not set'), 'created'));
  var to = s(l.pm || l.estimator);
  if (to && s(l.assignedAt)) out.push(tline('assigned', l.assignedAt, l.assignedBy, 'Assigned to ' + to + (s(l.assignedBy) ? ' by ' + s(l.assignedBy) : ''), 'asg:' + low(to), to));
  if (s(l.contactedAt)) out.push(tline('contacted', l.contactedAt, l.contactedBy, 'Contacted' + (s(l.contactedBy) ? ' by ' + s(l.contactedBy) : ''), 'contacted'));
  arr(l.activity).forEach(function(a, i){ var ty = low(a.type), tx = s(a.text);
    var k = /call|text|sms|email|e-mail|contact/.test(ty) ? 'contacted' : ty === 'note' ? 'note' : /stage|status/.test(ty) ? 'stage' : ty === 'assign' ? 'assigned' : '';
    if (k) out.push(tline(k, a.at, a.by, tx || ty, 'act:' + ty + ':' + s(a.at || i))); });
  apptsFor(l, recs).forEach(function(x){ out.push(tline('appointment', x.createdAt || x.date || x.start, x.createdBy || x.by, 'Appointment made — ' + s(x.title || x.type || 'appointment') + (s(x.date || x.start) ? ' on ' + s(x.date || x.start).slice(0, 16).replace('T', ' ') : ''), 'appt:' + s(x.id))); });
  estsFor(l, recs).forEach(function(x){ out.push(tline('estimate', x.createdAt || x.date, x.createdBy || x.by, 'Estimate / quote ' + s(x.number || x.name || x.id) + (x.total ? ' (' + s(x.total) + ')' : ''), 'est:' + s(x.id))); });
  if (s(l.stageChangedAt) && s(l.stage)) out.push(tline('stage', l.stageChangedAt, '', 'Stage → ' + s(l.stage), 'stage:' + s(l.stage)));
  return out;
}
function trailOf(l, recs){
  var seen = {}, out = [];
  arr(l && l.trail).concat(derived(l || {}, recs)).forEach(function(e){ var key = e.k + '|' + (e.ref || e.at); if (seen[key]) return; seen[key] = 1; out.push(e); });
  return out.sort(function(a, b){ return ms(a.at) - ms(b.at); });
}
function contactLogged(l, recs){ return !!(s(l.contactedAt) || s(l.lastContact) || arr(l.activity).some(function(a){ return /call|text|sms|email|e-mail|contact|visit/.test(low(a.type)); }) || arr(l.trail).some(function(e){ return e.k === 'contacted'; }) || apptsFor(l, recs).length); }

/* ── making a lead ──────────────────────────────────────────────────────────
   lead: the record about to be saved · actor: { name, email, kind: 'admin'|'office'|'pm' } · opts (the form's pick):
   { channel, own, reason, route: 'admin'|'direct', to } · ctx: { leads, customers, now } → { lead, refused } */
function atCreate(lead, actor, opts, ctx){
  ctx = ctx || {}; opts = opts || {};
  var o = clone(lead), at = iso(ctx.now || Date.now()), kind = actor ? (actor.kind || kindOf(actor)) : 'system', name = s(actor && actor.name), refused = '';
  if (legacyOwn(o) || ownState(o) === 'pending') toGrayCo(o, 'GrayCo lead — made by ' + (name || 'the CRM') + ' (a lead is GrayCo’s unless a PM marks it as his own and an admin approves)', 'at create', at);
  else Object.assign(o, { leadOrigin: o.leadOrigin || 'grayco' });
  if (o.leadOrigin !== 'pm') o.leadOrigin = 'grayco';
  var known = knownChannel(o), pick = validCh(opts.channel) === 'pm_own' ? '' : validCh(opts.channel);
  var direct = (kind === 'office' || kind === 'admin') && opts.route === 'direct' && !!s(opts.to);   /* patch LEADQUEUE: an admin may send it straight too */
  if (kind === 'admin' && direct && !known) pick = 'admin_handoff';   /* patch LEADQUEUE: an admin's "Send straight to …" = 📱 admin handoff (GrayCo) */
  if (!validCh(o.intakeChannel)) { o.intakeChannel = known || pick || (kind === 'office' || kind === 'admin' ? 'office_call' : ''); o.intakeChannelBy = known ? 'auto' : pick ? name : o.intakeChannel ? 'default (' + kindWord(kind) + ')' : ''; }
  o.intakeBy = obj(o.intakeBy).name ? o.intakeBy : { name: name, kind: kind, at: at };
  addTrail(o, tline('created', at, name, 'Lead created by ' + (name || 'the CRM') + ' (' + kindWord(kind) + ') — ' + (o.intakeChannel ? 'came in: ' + CH[o.intakeChannel][2] : 'channel to confirm'), 'created'));
  var to = s(o.pm || o.estimator);
  if (o.intakeChannel === 'admin_handoff' && staffK(kind) && s(opts.handoffBy)) { o.handoffBy = { name: s(opts.handoffBy).slice(0, 80), at: at }; addTrail(o, tline('handoff', at, s(opts.handoffBy), '📱 ' + s(opts.handoffBy) + ' sent it to ' + (name || 'the PM') + ' (text or call) — a GrayCo lead', 'handoff')); }   /* patch LEADQUEUE */
  if (direct) {
    to = s(opts.to); if (opts.asEstimator) o.estimator = to; else o.pm = to;
    o.assignedBy = name; o.assignedAt = at; o.assignedByAdmin = true; o.officeIntake = { route: 'direct', by: name, at: at, to: to, state: 'done' };
    if (kind === 'admin') { o.handoffBy = { name: name, at: at, to: to }; o.adminHandoff = { by: name, to: to, at: at }; }   /* patch LEADQUEUE */
    addTrail(o, tline('assigned', at, name, 'Assigned to ' + to + ' by ' + name + (kind === 'admin' ? ' — 📱 admin handoff (GrayCo lead)' : ' — office intake'), 'asg:' + low(to), to));
    o.intakeConfirm = { state: 'info', at: at };
  } else if (kind === 'office' || (kind === 'admin' && opts.route === 'admin')) {
    o.officeIntake = { route: 'admin', by: name, at: at, state: 'pending' };
    addTrail(o, tline('sent', at, name, 'Sent to admin for approval by ' + name + ' — office intake', 'office:admin'));
  } else if (to) {
    addTrail(o, tline('assigned', at, s(o.assignedBy) || name, 'Assigned to ' + to + ' by ' + (s(o.assignedBy) || name) + (low(to) === low(name) ? ' (himself)' : ''), 'asg:' + low(to), to));
    if (!s(o.assignedAt)) o.assignedAt = at; if (!s(o.assignedBy)) o.assignedBy = name;
  }
  if (staffK(kind)) o.intakeConfirm = { state: 'pending', at: at };
  if (opts.own || validCh(opts.channel) === 'pm_own') {
    var c = claimOwn(o, actor, opts.reason, ctx);
    if (c.ok) o = c.lead; else refused = c.error;
  }
  return { lead: o, refused: refused };
}
/* a PM marks it as his own → pending (an admin approves) | refused */
function claimOwn(lead, actor, reason, ctx){
  var kind = actor ? (actor.kind || kindOf(actor)) : 'system', name = s(actor && actor.name);
  if (!staffK(kind)) return { ok: false, error: kind === 'office' ? 'The office takes in GrayCo leads — the office cannot mark a lead as someone’s own.' : 'Only the PM who brought the lead in marks it as his own.' };
  var l = lead || {}, who = low(l.pm || l.estimator || obj(l.intakeBy).name || l.createdBy);
  if (who && who !== low(name)) return { ok: false, error: 'Only the PM on this lead can mark it as his own.' };
  var lk = lockReason(l, ctx); if (lk) return { ok: false, locked: true, error: '🏢 GrayCo lead — ' + lk + '.' };
  if (!s(reason)) return { ok: false, error: 'Say how you got it (for example “my neighbor / personal referral”).' };
  var o = clone(l), at = iso((ctx && ctx.now) || Date.now());
  o.pmOwn = { state: 'pending', pm: name, reason: s(reason).slice(0, 200), at: at };
  o.leadSourceTag = 'PM’s own — waiting for admin OK';
  addTrail(o, tline('own', at, name, name + ' marked it as his own lead — “' + s(reason).slice(0, 120) + '” (waiting for an admin’s OK)', 'own:claim'));
  return { ok: true, lead: o };
}
/* an Admin approves the PM's own lead, or sets it to GrayCo → { ok, lead } */
function decideOwn(lead, admin, choice, now){
  if (!isAdminU(admin)) return { ok: false, error: 'Only an admin approves a PM’s own lead.' };
  var o = clone(lead), at = iso(now || Date.now()), by = s(admin.name), pm = ownPm(o) || (staffK(s(obj(o.intakeBy).kind)) ? s(obj(o.intakeBy).name) : '');
  if (o.leadAuto) o.leadAuto = Object.assign({}, o.leadAuto, { state: 'admin', was: s(o.leadAuto.state), by: by });   /* patch LEADAUTO: an admin's choice stands */
  if (choice === 'approve') {
    if (!pm) return { ok: false, error: 'No PM on this claim.' };
    o.originWas = arr(o.originWas).concat([{ at: at, by: by, why: 'approved PM’s own', fields: snapshot(o) }]).slice(-20);
    o.pmOwn = Object.assign({ reason: '' }, obj(o.pmOwn), { state: 'approved', pm: pm, approvedBy: by, approvedAt: at });
    Object.assign(o, { commissionSource: 'self', pmSourced: true, selfGenerated: true, leadIsMine: true, ownLead: true, graycoOrigin: false, broughtInBy: pm, leadOwner: pm, leadSourceTag: 'PM’s own lead', leadOrigin: 'pm',
      ownLeadClaim: Object.assign({}, obj(o.ownLeadClaim), { pm: pm, state: 'confirmed', decidedBy: by, decidedAt: at }) });
    addTrail(o, tline('own', at, by, 'PM’s own lead ✓ — approved by ' + by + ' (' + pm + ')', 'own:approved'));
  } else {
    toGrayCo(o, 'GrayCo lead — set by ' + by, by, at);
    if (o.pmOwn || pm) o.pmOwn = Object.assign({}, obj(o.pmOwn), { state: 'rejected', pm: pm, decidedBy: by, decidedAt: at });
    addTrail(o, tline('own', at, by, '🏢 GrayCo lead — set by ' + by, 'own:grayco:' + at));
  }
  return { ok: true, lead: o };
}
/* patch LEADAUTO (owner 12/23): a lead a PM / estimator typed in is decided by itself. autoNeed: still open to decide (nobody decided it, made since
   AUTO_FROM; older ones keep what they have). autoLook: a GrayCo channel on it or picked by the PM ('' = look in the records). autoDecide: writes the
   server's answer { own, why, pm } on the lead — an admin's own choice always stands. */
var AUTO_FROM = Date.parse('2026-12-22T06:00:00Z'), AUTO_BY = 'the CRM';
function autoNeed(l){
  if (!l || !s(l.id) || l.deleted || obj(l.leadAuto).state || /^(approved|rejected)$/.test(ownState(l)) || l.officeIntake || l.assignedByAdmin === true) return false;
  if (!staffK(s(obj(l.intakeBy).kind)) || !(born(l) >= AUTO_FROM)) return false;
  return s(obj(l.intakeConfirm).state) !== 'confirmed';
}
function autoLook(l){
  var k = LOCK_CH[knownChannel(l)] ? knownChannel(l) : LOCK_CH[validCh(l && l.intakeChannel)] ? validCh(l.intakeChannel) : '';
  return k === 'admin_handoff' ? 'an owner / admin sent it' : k ? 'it came in through ' + CH[k][2] : '';
}
function autoDecide(lead, res, now){
  if (!autoNeed(lead) || !res || typeof res.own !== 'boolean') return { ok: false, error: 'Already decided.' };
  var o = clone(lead), at = iso(now || Date.now()), pm = s(res.pm || obj(o.intakeBy).name), why = s(res.why).slice(0, 200);
  if (res.own && pm) {
    if (!validCh(o.intakeChannel)) { o.intakeChannel = 'pm_own'; o.intakeChannelBy = AUTO_BY; }
    o = decideOwn(Object.assign(o, { pmOwn: Object.assign({ reason: 'first entry in our system' }, obj(o.pmOwn), { state: 'pending', pm: pm }) }), { name: AUTO_BY, kind: 'admin' }, 'approve', at).lead;
    o.leadSourceWhy = pm + '’s own lead — first entry in our system'; o.leadSource = 'Self-generated (' + pm + ')';
    o.trail = arr(o.trail).filter(function(e){ return e.ref !== 'own:approved'; }); addTrail(o, tline('own', at, AUTO_BY, pm + '’s own lead — nothing earlier in our system on this person or address', 'own:approved'));
  } else {
    toGrayCo(o, 'GrayCo lead — ' + why, AUTO_BY, at); delete o.pmOwn;
    addTrail(o, tline('own', at, AUTO_BY, '🏢 GrayCo lead — ' + why, 'own:auto'));
  }
  o.leadAuto = { state: res.own && pm ? 'own' : 'grayco', why: res.own && pm ? 'first entry in our system' : why, at: at };
  o.intakeConfirm = { state: 'confirmed', by: AUTO_BY, at: at };
  return { ok: true, lead: o };
}
/* an Admin confirms the channel / assignment of a new lead (one click), or changes them */
function confirmIntake(lead, admin, o2, now){
  if (!isAdminU(admin)) return { ok: false, error: 'Only an admin confirms new leads.' };
  var o = clone(lead), at = iso(now || Date.now()), by = s(admin.name), c = validCh(o2 && o2.channel);
  if (c && c !== 'pm_own' && c !== o.intakeChannel) { addTrail(o, tline('channel', at, by, 'Channel set to ' + CH[c][2] + ' by ' + by + (o.intakeChannel ? ' (was ' + CH[o.intakeChannel][2] + ')' : ''), 'ch:' + c + ':' + at)); o.intakeChannel = c; o.intakeChannelBy = by; }
  o.intakeConfirm = { state: 'confirmed', by: by, at: at };
  addTrail(o, tline('confirmed', at, by, 'Channel and assignment confirmed by ' + by, 'confirmed'));
  return { ok: true, lead: o };
}
/* the office / an admin assigns (the office's permission: anyone) — the trail line; the CRM's assign() does the saving */
function assignLine(lead, actor, to, now){
  var kind = actor ? (actor.kind || kindOf(actor)) : '';
  if (kind !== 'admin' && kind !== 'office') return { ok: false, error: 'Only the office or an admin assigns leads to anyone.' };
  var o = clone(lead), at = iso(now || Date.now()), by = s(actor.name);
  addTrail(o, tline('assigned', at, by, 'Assigned to ' + s(to) + ' by ' + by + (kind === 'office' ? ' — office intake' : ' (admin)'), 'asg:' + low(to) + ':' + at, to));
  if (obj(o.officeIntake).state === 'pending') o.officeIntake = Object.assign({}, o.officeIntake, { state: 'done', to: s(to), doneBy: by, doneAt: at });
  return { ok: true, lead: o };
}

/* ── the quiet check ────────────────────────────────────────────────────────
   data: { leads, customers, schedule, estimates } → { fixes: { id: { channel?, trail: [] } }, items: [{ id, name, kind, text }] } */
function openLead(l){ return l && l.id && !l.deleted && l.archived !== true && !CLOSED.test(s(l.stage || l.status)); }
function check(data, now){
  data = data || {}; var leads = arr(data.leads), recs = { schedule: data.schedule, estimates: data.estimates }, ctx = { leads: leads, customers: data.customers };
  var fixes = {}, items = [];
  function fix(id){ return fixes[id] || (fixes[id] = { trail: [] }); }
  function item(l, kind, text){ items.push({ id: s(l.id), name: s(l.name || l.title || l.company || l.id).slice(0, 100), pm: s(l.pm || l.estimator), kind: kind, text: text }); }
  leads.filter(openLead).forEach(function(l){
    if (!validCh(l.intakeChannel)) { var k = knownChannel(l); if (k) fix(l.id).channel = k; else if (!l.leadAuto && !autoNeed(l)) item(l, 'channel', 'How it came in is not set'); }
    var st = ownState(l), lk = '';
    if (st === 'pending') { lk = lockReason(l, ctx); item(l, lk ? 'own_locked' : 'own_pending', lk ? 'Marked as ' + ownPm(l) + '’s own, but ' + lk + ' → GrayCo' : ownPm(l) + '’s own lead — waiting for an admin (' + s(obj(l.pmOwn).reason || obj(l.ownLeadClaim).why).slice(0, 80) + ')'); }
    else if (legacyOwn(l)) item(l, 'own_legacy', 'Shows as ' + (ownPm(l) || s(l.pm) || 'a PM') + '’s own lead without an admin’s OK → confirm PM-own or make GrayCo');
    var to = s(l.pm || l.estimator), have = trailOf(l, null).some(function(e){ return e.k === 'assigned'; });
    if (to && !s(l.assignedAt) && !s(l.assignedBy) && !have) item(l, 'assign_record', 'Assigned to ' + to + ' with no record of who assigned it or when');
    var t = arr(l.trail), refs = {}; t.forEach(function(e){ refs[e.ref] = 1; });
    apptsFor(l, recs).concat(estsFor(l, recs)).forEach(function(x){ var isA = apptsFor(l, recs).indexOf(x) >= 0, ref = (isA ? 'appt:' : 'est:') + s(x.id); if (refs[ref]) return;
      fix(l.id).trail.push(isA ? tline('appointment', x.createdAt || x.date || x.start, x.createdBy || x.by, 'Appointment made — ' + s(x.title || x.type || 'appointment') + (s(x.date || x.start) ? ' on ' + s(x.date || x.start).slice(0, 16).replace('T', ' ') : ''), ref)
        : tline('estimate', x.createdAt || x.date, x.createdBy || x.by, 'Estimate / quote ' + s(x.number || x.name || x.id), ref)); });
    if (STAGE_AHEAD.test(s(l.stage || l.status)) && !contactLogged(l, recs)) item(l, 'stage_ahead', 'Stage “' + s(l.stage || l.status) + '” but no contact, call, text or appointment is logged');
  });
  Object.keys(fixes).forEach(function(id){ var f = fixes[id]; if (!f.channel && !f.trail.length) delete fixes[id]; });
  return { at: iso(now || Date.now()), checked: leads.filter(openLead).length, fixes: fixes, items: items };
}
/* the side list gc_kv "gc_lead_origin": [{ id:'_meta', migrated, runs }, { id:'_check', at, items }, { id:<lead id>, channel, trail, mig }]
   → { list, changed, summary } — the first run is the migration (once; archive-only: "was" keeps the old own-lead fields) */
function applyNightly(list, data, now){
  var L = arr(list).map(clone), at = iso(now || Date.now()), by = {}, changed = false;
  L.forEach(function(x){ by[s(x.id)] = x; });
  var meta = by._meta || (L.push(by._meta = { id: '_meta' }), by._meta), res = check(data, now), sum = { at: at, checked: res.checked, fixed: 0, listed: res.items.length, migrated: 0, sent: 0 };
  function row(id){ return by[id] || (L.push(by[id] = { id: id }), by[id]); }
  if (!meta.migrated) {
    arr(data.leads).forEach(function(l){ if (!l || !l.id || ownState(l) === 'approved') return; var r = row(s(l.id)); if (r.mig) return;
      r.mig = { v: VERSION, at: at, origin: 'grayco' }; if (legacyOwn(l)) r.mig.was = snapshot(l); sum.migrated++; });
    meta.migrated = { v: VERSION, at: at, n: sum.migrated }; changed = true;
  }
  Object.keys(res.fixes).forEach(function(id){ var f = res.fixes[id], r = row(id), n = 0;
    if (f.channel && !r.channel) { r.channel = f.channel; r.channelFrom = 'nightly check (source data)'; n++; }
    var t = arr(r.trail); f.trail.forEach(function(e){ if (!t.some(function(x){ return x.ref === e.ref; })) { t.push(e); n++; } }); r.trail = t.slice(-100);
    if (n) { r.at = at; sum.fixed += n; changed = true; } });
  var ck = row('_check'), sig = JSON.stringify(res.items);
  if (ck.sig !== sig) { ck.sig = sig; ck.items = res.items.slice(0, 400); changed = true; }
  ck.at = at;
  meta.runs = arr(meta.runs).concat([sum]).slice(-30); changed = true;
  return { list: L, changed: changed, summary: sum };
}
/* the nightly run (core = portal.js _core: kvRead, kvListUpdate). Never sends anything. */
async function nightly(core, now){
  var data = await core.kvRead(['leads', 'customers', 'schedule', 'estimates']);
  var sum = null;
  var r = await core.kvListUpdate(SIDE_KEY, function(list){ var a = applyNightly(list, data, now); sum = a.summary; return a.changed ? { list: a.list, check: function(l2){ return arr(l2).some(function(x){ return x.id === '_meta' && arr(x.runs).some(function(y){ return y.at === sum.at; }); }); } } : null; });
  try { console.log('[lead-origin] nightly', JSON.stringify(sum)); } catch (e) {}
  return Object.assign({ ok: !!(r && r.ok) }, sum || {});
}
/* the CRM page: a lead with the side list's safe fills (empty fields only) */
function withSide(l, side){
  var r = side && side[s(l && l.id)]; if (!r) return l;
  var o = Object.assign({}, l);
  if (!validCh(o.intakeChannel) && validCh(r.channel)) { o.intakeChannel = r.channel; o.intakeChannelBy = s(r.channelFrom) || 'nightly check'; }
  arr(r.trail).forEach(function(e){ addTrail(o, e); });
  return o;
}

var API = { VERSION: VERSION, SIDE_KEY: SIDE_KEY, CHANNELS: CHANNELS, LOCK_CH: LOCK_CH, knownChannel: knownChannel, channelOf: channelOf, chanWords: chanWords, chip: chip,
  kindOf: kindOf, staffK: staffK, kindWord: kindWord, isAdmin: isAdminU, isOffice: isOfficeU, ownState: ownState, ownPm: ownPm, originOf: originOf, legacyOwn: legacyOwn, lockReason: lockReason,
  autoNeed: autoNeed, autoLook: autoLook, autoDecide: autoDecide, atCreate: atCreate, claimOwn: claimOwn, decideOwn: decideOwn, confirmIntake: confirmIntake, assignLine: assignLine, toGrayCo: toGrayCo,
  trailOf: trailOf, check: check, applyNightly: applyNightly, nightly: nightly, withSide: withSide, keysOf: keysOf };
if (typeof module === 'object' && module.exports) module.exports = API;
if (root) root.GCLeadOrigin = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? null : null));
/* LEADORIGIN-CORE-END */
