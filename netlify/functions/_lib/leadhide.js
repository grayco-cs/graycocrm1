/* ============================================================================
   GrayCo — LEAD SOURCES ARE FOR THE OWNERS (patch LEADHIDE).   netlify/functions/_lib/leadhide.js

   Owner 12/10: "I don't really want employees knowing where we are getting these leads from, but sometimes that's the only
   way we can send the jobs. I want to make sure who we are sending to, whose e-mail it's to, is automatically the e-mail for
   the bid. How can we not show the plan rooms etc. to employees other than admin?"

   ONE rule, by role (never a name): an Owner / Admin (gc_staff role admin / owner — _lib/staff-role.js isAdmin) sees where a
   lead came from. Everybody else — the office, PMs, estimators, supers, marketing, field — sees "GrayCo lead".
   Hidden for them, in every function answer that carries a lead / an inbox item / a bid job / a plan card:
     · the source, the channel, "via …", "found on …", "first seen via …", the source / plan-room / bid-board names and links,
       the plan-room logins, the bid-board and agenda settings, the planning / permit scan origin, the raw bid e-mail and its
       sender (the board's notification address);
     · a plan-room link: the team opens the CRM's own copy of the plans (📐 Plans); with no copy it says
       "Ask an admin for the plans" (askAdmin) — never the plan room's page.
   Kept for everyone: the project, the GC / owner company, the bid due date, the "Send bid to" address, the plans the CRM
   stored, the GrayCo-or-own-lead tag (pay), what the customer said.

   Pure (no I/O). Tests: tools/tests/test_LEADHIDE.mjs.
   ========================================================================== */
'use strict';
const NEUTRAL = 'GrayCo lead';
const ASK = 'Ask an admin for the plans';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : null; }
function clone(v){ return v == null ? v : JSON.parse(JSON.stringify(v)); }

/* ── who may see sources ── */
/* owner 12/10 (2): "if they require no email and only entering on the plan room then flag that to admin or office" — the office
   (gc_staff role office / Office Admin, or the office rule's who.office) sees the plan rooms and sources too; PMs, estimators,
   supers and the Marketing Manager do not */
function isSrcAdmin(who){
  if (!who || typeof who !== 'object' || who.ok === false) return false;
  try { const SR = require('./staff-role.js'); return SR.isAdmin(who, String(process.env.LEAD_ADMINS || '')) || SR.isOfficeOrAdmin(who); } catch (e) { return who.admin === true || who.office === true; }
}

/* ── the fields that say where a lead came from (a lead row, a Lead Inbox item, a bid job) ── */
const SRC_FIELDS = ['source', 'sources', 'sourceKind', 'sourceUrl', 'sourceUrls', 'sourceLink', 'sourceLinks', 'sourceChannel', 'sourceChannelBy',
  'sourceWas', 'sourceSetBy', 'sourceSetAt', 'leadSource', 'leadSourceAt', 'leadSourceV', 'leadSrcMade', 'leadSrcEvidence', 'srcEvidence', 'evidence',
  'subSource', 'origin', 'createdVia', 'howHeard', 'howHeardVia', 'via', 'channel', 'lsaVia', 'mkChannel', 'mkSource', 'utmSource', 'utmMedium', 'utmCampaign',
  'planRoom', 'planroom', 'planRoomSet', 'planRoomUrl', 'planRoomName', 'planPick', 'portal', 'portalName', 'board', 'boards', 'boardUrl', 'bidSite',
  'alsoOn', 'firstSeen', 'firstSeenVia', 'seenOn', 'foundOn', 'foundVia', 'watchKeys', 'rawRef', 'rawEmailRef', 'rawEmail', 'raw', 'html', 'text',
  'from', 'fromEmail', 'fromName', 'sender', 'senderEmail', 'listingUrl', 'url', 'scanSource', 'scanUrl', 'permitSource', 'planningSource', 'agenda', 'agendaUrl',
  'fetchedFrom', 'host', 'emails', 'emailIds', 'fromBidBoard', 'bidBoardStatus', 'leadInbox', 'dueSnippet'];
const SRC_SET = new Set(SRC_FIELDS);
/* inside leadExtra (the intake's extra facts) */
const EXTRA_FIELDS = ['leadSource', 'mkSource', 'source', 'channel', 'via', 'planRoom', 'board', 'from', 'fromEmail', 'rawRef', 'sourceUrl', 'lsaVia', 'utmSource'];

/* ── the names of plan rooms / bid boards / scans (the built-in list + what the leads themselves carry) ── */
const BOARDS = ['BuildingConnected', 'Building Connected', 'PlanHub', 'Plan Hub', 'iSqFt', 'ConstructConnect', 'Construct Connect', 'Dodge', 'BidClerk',
  'Blue Book', 'BlueBook', 'SmartBid', 'Procore', 'Pipeline Suite', 'PlanetBids', 'Planet Bids', 'BidNet', 'DemandStar', 'Periscope', 'BidSync',
  'Bid Express', 'QuestCDN', 'Quest CDN', 'OpenGov', 'Ion Wave', 'IonWave', 'Central Bidding', 'Central Auction House', 'SAM.gov', 'iSupplier',
  'SAP Ariba', 'Ariba', 'ARBuy', 'MAGIC procurement', 'BuySpeed', 'Vendor Registry', 'Plan House', 'MR Plan Room', 'MR plan room',
  'Memphis Reprographics', 'A2H Plan Room', 'A2H plan room', 'RKA Plan Room', 'RKA plan room', 'A&B Planroom', 'RKA Planroom', 'Barge Design plan room',
  'West Tennessee Plan Room', 'WT Plan Room', 'Shovels', 'Legistar', 'CivicClerk', 'PrimeGov', 'Municode', 'Granicus', 'Google LSA', 'Local Services',
  'Lead Inbox', 'bid board', 'plan room', 'planroom', 'bid watcher', 'permit scan', 'planning scan', 'planning pipeline', 'Develop 901'];
const HOSTS = /\b(?:[a-z0-9-]+\.)*(?:buildingconnected|planhub|planhubprojects|isqft|constructconnect|dodge(?:data)?|bidclerk|thebluebook|smartbidnet|procore|planetbids|bidnetdirect|demandstar|bonfirehub|periscopeholdings|bidsync|bidexpress|questcdn|opengov|ionwave|centralbidding|centralauctionhouse|sam|mrplanroom|memphisreprographics|a2hplanroom|rkaplanroom|bargedesign|wtplanroom|planhouse|shovels|legistar|civicclerk|primegov|municodemeetings|granicus)\.(?:com|net|org|gov|build|io|us)\b/i;
function esc(t){ return String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function namesOf(rec){
  rec = obj(rec) || {};
  const ex = obj(rec.leadExtra) || {}, out = [];
  [rec.source, rec.leadSource, rec.subSource, rec.portal, rec.portalName, rec.board, rec.planRoomName, rec.mkSource, rec.mkChannel, ex.leadSource, ex.mkSource, ex.board]
    .concat(arr(rec.alsoOn), arr(rec.sources).map(x => obj(x) ? x.name : x), arr(rec.plansLinks).map(l => obj(l) ? l.board : ''))
    .forEach(v => { v = s(v); if (v.length >= 3 && !/^(other|grayco|grayco lead|self|own|company|manual|crm|desk|field|email|e-mail|phone|website|watch|text|api)$/i.test(v)) out.push(v); });
  return out;
}
let RX = null;
function boardRx(extra){
  const list = BOARDS.concat(arr(extra)).map(s).filter(x => x.length >= 3).sort((a, b) => b.length - a.length);
  return new RegExp('(?:^|\\b)(?:' + list.map(esc).join('|') + ')(?![a-z0-9])', 'gi');
}
/* a text with the source taken out: links → "(link)" on a plan-room / board host (any link when strict), "via X" / "found on X" /
   "first seen … via X" / "from <board>" → gone, a board name → "GrayCo lead" */
function redactText(t, extra, strict){
  if (t == null) return t;
  let x = String(t);
  if (!x) return x;
  const rx = extra && arr(extra).length ? boardRx(extra) : (RX || (RX = boardRx([])));
  x = x.replace(/https?:\/\/[^\s<>"')\]]+/gi, u => (strict === true || HOSTS.test(u)) ? '(link)' : u);
  if (strict === 'html') { rx.lastIndex = 0; return x.replace(rx, NEUTRAL); }   /* an e-mail's HTML: names and links only (tags stay whole) */
  x = x.replace(/\b(?:first\s+seen|seen|found|posted|listed|received|came\s+in|imported)\b[^.\n;]{0,60}?\b(?:via|on|from|through)\s+[^.\n;,()]{2,60}/gi, m => rx.test(m) || /plan\s*room|bid\s*board|portal|scan|inbox|\.com|\.gov/i.test(m) ? '' : m);
  rx.lastIndex = 0;
  x = x.replace(/\b(?:via|on|from|through)\s+(?:the\s+)?([^.\n;,()]{2,60})/gi, (m, n) => { rx.lastIndex = 0; return rx.test(n) ? '' : m; });
  rx.lastIndex = 0;
  x = x.replace(rx, NEUTRAL);
  x = x.replace(new RegExp('(?:' + esc(NEUTRAL) + '\\s*[,/·–—-]?\\s*){2,}', 'g'), NEUTRAL + ' ');
  return x.replace(/[ \t]{2,}/g, ' ').replace(/\(\s*\)/g, '').replace(/\s+([.,;:])/g, '$1').trim();
}

/* ── a plan link: the CRM's own copy stays, a plan room's page becomes "Ask an admin for the plans" ── */
function crmLink(u){ u = s(u); return !!u && (/^(crm-files|sp|staff|bid|plans?)\//i.test(u) || /^\/(?!\/)/.test(u) || /\/storage\/v1\/object\//.test(u) || /(^|\.)grayco-cs\.com\//i.test(u.replace(/^https?:\/\//, '')) || /netlify\.app\//i.test(u)); }
function redactLink(l){
  if (!obj(l)) return l;
  const o = Object.assign({}, l);
  delete o.board; delete o.host; delete o.via; delete o.page;
  if (s(o.url) && !crmLink(o.url)) { o.url = ''; o.askAdmin = true; o.label = ASK; }
  else if (s(o.label)) o.label = redactText(o.label);
  return o;
}

/* ── one record (a lead / an inbox item / a bid job) as a non-admin gets it ── */
const TEXT_FIELDS = ['notes', 'note', 'description', 'desc', 'scope', 'detail', 'summary', 'title', 'name', 'subject', 'flag', 'why', 'msg', 'message', 'internalNotes', 'reason', 'dismissReason', 'what', 'submitWhere', 'bidInstructions', 'howToBid', 'instructions', 'submitNotes'];
function redactRec(rec, o){
  if (!obj(rec)) return rec;
  o = o || {};
  const names = namesOf(rec).concat(arr(o.names));
  const r = clone(rec);
  const had = SRC_FIELDS.some(k => r[k] != null && r[k] !== '');
  SRC_FIELDS.forEach(k => { delete r[k]; });
  if (obj(r.leadExtra)) { EXTRA_FIELDS.forEach(k => { delete r.leadExtra[k]; }); }
  if (had || o.mark) r.source = NEUTRAL;
  r.srcHidden = true;
  ['plansLinks', 'links', 'planLinks'].forEach(k => { if (Array.isArray(r[k])) r[k] = r[k].map(redactLink); });
  if (s(r.plansLink) && !crmLink(r.plansLink)) { r.plansLink = ''; r.plansAskAdmin = true; }
  TEXT_FIELDS.forEach(k => {
    if (typeof r[k] === 'string') r[k] = (k === 'title' || k === 'name') ? redactText(r[k], names) : redactText(r[k], names);
    else if (Array.isArray(r[k])) r[k] = r[k].map(x => typeof x === 'string' ? redactText(x, names) : obj(x) ? redactEntry(x, names) : x);
  });
  ['history', 'activity', 'log', 'timeline', 'notesLog', 'comments'].forEach(k => { if (Array.isArray(r[k])) r[k] = r[k].map(x => typeof x === 'string' ? redactText(x, names) : obj(x) ? redactEntry(x, names) : x); });
  if (Array.isArray(r.files)) r.files = r.files.map(f => { if (!obj(f)) return f; const g = Object.assign({}, f); delete g.site; delete g.page; delete g.via; delete g.from; if (s(g.label)) g.label = redactText(g.label, names); return g; });
  if (Array.isArray(r.gcs)) r.gcs = r.gcs.map(g => { if (!obj(g)) return g; const h = Object.assign({}, g); ['source', 'board', 'via', 'url', 'from', 'sourceUrl'].forEach(k => { delete h[k]; }); return h; });
  return r;
}
function redactEntry(e, names){
  const x = Object.assign({}, e);
  ['via', 'source', 'board', 'url', 'from', 'fromEmail', 'sourceUrl', 'host', 'channel'].forEach(k => { delete x[k]; });
  ['text', 'what', 'note', 'msg', 'message', 'label', 'title', 'line', 'body', 'subject'].forEach(k => { if (typeof x[k] === 'string') x[k] = redactText(x[k], names); });
  return x;
}
function redactList(list, who){ return isSrcAdmin(who) ? list : arr(list).map(x => redactRec(x)); }

/* ── 📐 Plans (bid-inbox ?planpick=1&id=…) as a non-admin gets it: the CRM's files, never the plan room ── */
function redactPlanCard(j){
  if (!obj(j)) return j;
  const o = clone(j);
  o.srcHidden = true;
  if (obj(o.site)) o.site = { set: !!o.site.set, kind: o.site.kind === 'linkonly' ? 'linkonly' : '' };
  if (obj(o.status)) { const st = s(o.status.state); o.status = { state: st === 'running' ? 'running' : st === 'ok' || st === 'partial' ? st : st ? 'askadmin' : '', msg: st === 'running' ? '' : st === 'ok' ? 'Plans stored in the CRM' : st ? ASK : '' }; }
  o.files = arr(o.files).map(f => {
    if (!obj(f)) return f;
    const g = Object.assign({}, f); delete g.site; delete g.via; delete g.from;
    if (g.linkOnly || (!s(g.ref) && s(g.page))) { delete g.page; g.linkOnly = false; g.askAdmin = true; g.why = ASK; }
    else delete g.page;
    return g;
  });
  o.listed = arr(o.listed).map(x => obj(x) ? { name: s(x.name), section: s(x.section), askAdmin: true, why: ASK } : x);
  o.notes = [];
  delete o.mails; delete o.canReread; delete o.url; delete o.links; delete o.addRoom; delete o.can;
  return o;
}

/* ── a bid-portal job (bid-hub.js) as a non-admin staff member gets it ── */
function redactBidJob(j){
  if (!obj(j)) return j;
  const o = redactRec(j);
  delete o.planRoom; delete o.sourceLink; delete o.leadInbox;
  if (o.source === NEUTRAL && !s(j.source) && !(j.leadInbox && s(j.leadInbox.source))) delete o.source;
  return o;
}

/* ── "Send bid to": the GC's bid e-mail from the invite / bid form / ITB, else the contact's e-mail ── */
const EMAIL_RE = /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i;
function firstEmail(v){ const m = /[^@\s,;<>"'()]+@[^@\s,;<>"'()]+\.[a-z]{2,}/i.exec(s(v)); return m ? low(m[0]) : ''; }
/* the invite: submitWhere ("Submit bids to bids@gc.com" / a bid form) when submitMethod is e-mail or the words name an e-mail, a
   bidEmail the reader found, then the GC contact (dueToEmail) */
function inviteBidEmail(rec){
  rec = obj(rec) || {};
  const ex = obj(rec.leadExtra) || {};
  const sw = firstEmail(rec.submitWhere) || firstEmail(ex.submitWhere);
  const be = firstEmail(rec.bidEmail) || firstEmail(ex.bidEmail) || firstEmail(rec.bidSubmitEmail);
  if (be) return { to: be, from: 'invite' };
  if (sw && (!s(rec.submitMethod) || /^e-?mail$/i.test(s(rec.submitMethod)) || EMAIL_RE.test(s(rec.submitWhere)))) return { to: sw, from: 'invite' };
  return { to: '', from: '' };
}
/* pick: the admin's choice (gc_bid_recipients) → the invite → the contact's e-mail. row = a 🏢 Bidding to row (or null). */
function pickBidTo(o){
  o = o || {};
  const lead = obj(o.lead) || {}, item = obj(o.item) || null, row = obj(o.row) || null, set = obj(o.set) || {};
  const leadId = s(lead.id || o.leadId), gcId = s(row && row.id) || s(o.gcId);
  const first = !row || row.fromLead || gcId === 'b1' || !gcId;
  const adm = obj(set[leadId + '|' + gcId]) || (first ? obj(set[leadId + '|*']) || obj(set[leadId]) : null);
  if (adm && EMAIL_RE.test(s(adm.to))) return { to: low(adm.to), from: 'admin', by: s(adm.by), at: s(adm.at) };
  const tr = o.trustRow !== false;   /* a 🏢 Bidding to row is typed in the CRM: the server's check (bidto.js) does not take its address for a second GC */
  if (row && tr && EMAIL_RE.test(s(row.bidTo))) return { to: low(row.bidTo), from: s(row.bidToFrom) || 'invite' };
  if (first) {
    const inv = inviteBidEmail(item || {}); if (inv.to) return inv;
    const inv2 = inviteBidEmail(lead); if (inv2.to) return inv2;
    const c = firstEmail(item && item.dueToEmail) || firstEmail(lead.dueToEmail);
    if (c) return { to: c, from: 'contact' };
  }
  if (row && tr && EMAIL_RE.test(s(row.email))) return { to: low(row.email), from: 'contact' };
  return { to: '', from: '' };
}

/* ── a staff text / push / notice for a non-admin: no board / plan-room name or link, no channel words ("website lead", "Google LSA",
   "text lead", "missed-call lead", "(Website form)") — the CRM link, the name, the phone, what they said and the reply codes stay ── */
const CHANNEL = [
  [/\bGoogle LSA call to the office\b/gi, 'call to the office'], [/\bGoogle LSA (?:call )?transcript\b/gi, 'Call transcript'], [/\bGoogle LSA (lead|message|call)\b/gi, NEUTRAL],
  [/\bGoogle (?:LSA|Local Services)(?: Ads)?\b/gi, NEUTRAL], [/\b(?:GrayCo )?website lead\b/gi, NEUTRAL], [/\bmissed-call lead\b/gi, NEUTRAL], [/\btext lead\b/gi, NEUTRAL],
  [/\b(?:Website form|Web form|Instant roof price)\b/gi, NEUTRAL], [/\((?:E-mail|Text message|Website form)\)/g, '(' + NEUTRAL + ')'], [/\b(?:Lead Inbox|bids@grayco-cs\.com|leads@grayco-cs\.com)\b/gi, NEUTRAL]];
function staffText(t, names, o){
  if (t == null) return t;
  let x = String(t);
  if (!o || o.channel !== false) CHANNEL.forEach(p => { x = x.replace(p[0], p[1]); });
  x = redactText(x, names, o && o.html ? 'html' : false);
  return x.replace(new RegExp('(?:' + esc(NEUTRAL) + ')(?:\\s+' + esc(NEUTRAL) + ')+', 'g'), NEUTRAL).replace(new RegExp(esc(NEUTRAL) + '\\s+lead\\b', 'g'), NEUTRAL);
}
/* ── a bid that is submitted ONLY on the plan room / bid site (no e-mailed bids) ──
   The invite / bid form words the Lead Inbox, the bid watchers and the plan-room reader already keep; an admin's / the office's
   "Submit on plan room only" switch on the lead (roomOnly true / false) wins. */
const ROOM_RX = [
  /\b(?:bids?|proposals?|quotes?)\s+(?:must|shall|will|are\s+to|need\s+to|should)\s+be\s+(?:submitted|uploaded|entered|received|placed)\s+(?:only\s+)?(?:through|via|on|in|using|thru)\s+(?:the\s+)?(?:\S+\s+){0,3}?(?:portal|plan\s*room|planroom|bid\s*(?:site|portal|board)|website|online|electronic(?:ally)?|BuildingConnected|Building\s+Connected|PlanHub|Procore|PlanetBids|Bonfire|BidNet|QuestCDN|Ion\s*Wave|OpenGov|DemandStar|BidSync|Bid\s*Express)\b/i,
  /\bsubmit(?:\s+(?:your|all|the))?\s+(?:bids?|proposals?|quotes?|pricing)\s+(?:only\s+)?(?:through|via|on|in|using|thru)\s+(?:the\s+)?(?:BuildingConnected|Building\s+Connected|PlanHub|Procore|PlanetBids|Bonfire|BidNet|QuestCDN|Ion\s*Wave|OpenGov|DemandStar|BidSync|Bid\s*Express|(?:online|bid|vendor|e-?bid(?:ding)?)\s+portal|plan\s*room)\b/i,
  /\b(?:no|not\s+accepting)\s+(?:e-?mail(?:ed)?|fax(?:ed)?|hard[\s-]?copy)\s+(?:bids?|proposals?|quotes?)\b/i,
  /\b(?:e-?mail(?:ed)?|fax(?:ed)?)\s+(?:bids?|proposals?|quotes?)\s+(?:will\s+not|won'?t|are\s+not|shall\s+not)\s+be\s+(?:accepted|considered)\b/i,
  /\b(?:bids?|proposals?)\s+(?:will\s+not|won'?t|are\s+not|shall\s+not)\s+be\s+accepted\s+(?:by|via|through)\s+e-?mail\b/i,
  /\b(?:electronic|online)\s+(?:bid\s+)?submi(?:t|ssion|ttal)s?\s+only\b/i,
  /\bsubmi(?:t|ssion)\s+(?:is\s+)?(?:only\s+)?(?:accepted\s+)?(?:through|via|on)\s+(?:the\s+)?(?:portal|plan\s*room|bid\s*site)\s+only\b/i];
function roomText(r){ r = obj(r) || {}; const ex = obj(r.leadExtra) || {};
  return [r.submitWhere, r.submitMethod, r.bidInstructions, r.instructions, r.howToBid, r.scope, r.notes, r.note, r.summary, r.text, r.raw, r.subject, ex.submitWhere, ex.bidInstructions, ex.howToBid, obj(r.planRoom) && r.planRoom.delivery, obj(r.planroom) && r.planroom.delivery].map(s).filter(Boolean).join('\n').slice(0, 60000); }
function roomOnly(lead, item){
  lead = obj(lead) || {}; item = obj(item) || null;
  const manual = lead.roomOnly === true || lead.roomOnly === false ? lead.roomOnly : (item && (item.roomOnly === true || item.roomOnly === false) ? item.roomOnly : null);
  const room = roomOf(lead, item);
  if (manual !== null) return { on: manual, why: manual ? 'set on the lead (Submit on plan room only)' : 'turned off on the lead', manual: true, room: room.name, link: room.link };
  const m = /^(?:portal|online|electronic|plan\s*room|bid\s*(?:site|portal))$/i.test(s(lead.submitMethod) || s(item && item.submitMethod));
  for (const r of [item, lead]) { if (!r) continue; const t = roomText(r); for (const rx of ROOM_RX) { const x = rx.exec(t); if (x) return { on: true, why: x[0].slice(0, 140), manual: false, room: room.name, link: room.link }; } }
  if (m) return { on: true, why: 'submit by: ' + (s(lead.submitMethod) || s(item && item.submitMethod)), manual: false, room: room.name, link: room.link };
  return { on: false, why: '', manual: false, room: room.name, link: room.link };
}
/* the plan room / bid site a bid is submitted on (admins / the office only) */
function roomOf(lead, item){
  lead = obj(lead) || {}; item = obj(item) || {};
  const pl = arr(lead.plansLinks).concat(arr(item.plansLinks)).map(x => obj(x) || { url: s(x) }).filter(x => /^https?:\/\//i.test(s(x.url)));
  const srcs = arr(item.sources).concat(arr(lead.sources)).map(x => obj(x) || { name: s(x) });
  const link = s(pl[0] && pl[0].url) || s(lead.sourceUrl) || s(item.sourceUrl) || s((srcs.find(x => /^https?:\/\//i.test(s(x.url))) || {}).url) || s(item.listingUrl);
  let name = s(pl[0] && pl[0].board) || s(item.source) || s(lead.source) || s(lead.leadSource) || s((srcs[0] || {}).name);
  if (!name || /^(e-?mail|lead inbox|website|other|watch)$/i.test(name)) { const h = /^https?:\/\/(?:www\.|app\.)?([^/]+)/i.exec(link); name = h ? h[1] : 'the plan room'; }
  return { name, link };
}

module.exports = { roomOnly, roomOf, NEUTRAL, ASK, SRC_FIELDS, BOARDS, isSrcAdmin, redactText, redactRec, redactEntry: (e, n) => (e && typeof e === 'object' ? redactEntry(e, n) : typeof e === 'string' ? redactText(e, n) : e), redactList, redactLink, redactPlanCard, redactBidJob, namesOf, crmLink,
  inviteBidEmail, pickBidTo, firstEmail, EMAIL_RE, staffText };
