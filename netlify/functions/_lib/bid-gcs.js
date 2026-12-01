/* ============================================================================
   bid-gcs.js: WHO WE BID TO, AND WHICH LINK IS WHOSE (patch BIDGCS)

   Owner (12/1, a PlanHub bid lead): "SAYS 4 GCS BUT 3 ARE website or architects, Linkous is a GC, so I need the links to where
   these bids come from so our estimator can click whoever it is we have to bid for."

   ONE rule, used by the server (bid-inbox.js: each new invitation's links are cleaned and labelled, and its GC row is stamped
   with what kind of party it is) and by the CRM page (the lead drawer's "Bid to" and "Plans & links", the Leads list's Bid-to
   column and the 🔗 N GCs chip; the page carries this file word for word as window._gcBidGcsCore). Read-time only on the page:
   nothing stored on a lead is changed.

   1. WHO IS WHO (kindOf): every name a bid lead carries (its GC rows, due-to company, GC, owner) is ONE of
        gc        a contractor that is asking for bids — the only kind counted in "Bid to"
        platform  a plan room / bid board / website / e-mail service (PlanHub, BuildingConnected, iSqFt / ConstructConnect, Dodge,
                  BidClerk, SmartBid, Procore, PlanGrid, Bluebeam, MR plan room / Memphis Reprographics, BidNet, DemandStar …)
        architect an architect / engineer / design firm (Design, Architect(s|ure), AIA, Engineering, Studio, "4FDesign" …)
        owner     the owner / a public agency (a city, county, school, authority …, or the lead's own owner)
      sure: the name says so (Construction, Contracting, Contractors …) or the e-mail does ("X invites you to bid", the
      e-mail came from X, X's signature with an estimator / precon title, X is the RFP's owner on BuildingConnected,
      "Architect: X", "Owner: X"). NOT sure ("Standard Builders, Inc." with no such evidence): kind 'gc', sure false — the
      page asks with a "?" chip (✓ GC / ✕ Not a GC); the answer is remembered for that company name (memory, below) and wins
      over every rule, for this bid and every later one. Never a silent guess.
   2. WHICH LINK IS WHOSE (linkInfo / links): every link is labelled by what it is (🔗 View this RFP, 📤 Send Bid, ✋ Bidding,
      📄 a plan / addendum PDF, 📐 a plan room's documents, 🌐 the project's page on a platform) and whose it is: the GC whose
      e-mail it came in (stamped by the server: link.gc), the GC whose BuildingConnected RFP id it carries (the GC row's own
      link), or the only GC on that board. Junk is dropped: unsubscribe / preferences, e-mail click trackers (SendGrid
      url1234.<domain>, sendgrid / mailgun / mandrill / mailchimp / HubSpot) unless the target is written in the link itself,
      bare homepages (www.buildingconnected.com), exact duplicates (the same target, or the same RFP action for the same GC).
      Groups: each GC (with a "Bid for: <GC> → Send Bid" button), then "Plans & documents" (plan rooms, solicitations,
      addenda sorted by number and date), then "Platforms" (the project's page on PlanHub …), then anything else.
   3. memory: { <key>: { kind: 'gc' | 'not', name, at, by } } — the CRM's gc_kv row gc_bid_gc_kinds (keyOf(name) = the name
      without Inc / LLC / Co …). A person's answer; the machine never writes it.
   Pure: no I/O. ES5 (runs in the page).
   ========================================================================== */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function rxEsc(t){ return String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function uniq(list){ var o = {}, out = []; list.forEach(function(x){ var k = low(x); if (x && !o[k]) { o[k] = 1; out.push(x); } }); return out; }

/* ── 1. parties ── */
var PLATFORMS = [
  [/plan\s*hub/i, /(^|\.)planhub(projects)?\.com$/, 'PlanHub'],
  [/building\s*connected/i, /(^|\.)buildingconnected\.com$/, 'BuildingConnected'],
  [/construct\s*connect|\bisqft\b/i, /(^|\.)(constructconnect|isqft)\.com$/, 'ConstructConnect'],
  [/\bdodge\b/i, /(^|\.)(construction|dodgedata|dodge)\.com$/, 'Dodge'],
  [/bid\s*clerk/i, /(^|\.)bidclerk\.com$/, 'BidClerk'],
  [/smart\s*bid/i, /(^|\.)smartbid(net)?\.com$/, 'SmartBid'],
  [/\bprocore\b/i, /(^|\.)procore\.com$/, 'Procore'],
  [/plan\s*grid/i, /(^|\.)plangrid\.com$/, 'PlanGrid'],
  [/blue\s*beam/i, /(^|\.)bluebeam\.com$/, 'Bluebeam'],
  [/\bmr\s*plan\s*room|memphis\s*reprographics|mrplanroom/i, /(^|\.)(mrplanroom|memphisreprographics)\.com$/, 'MR plan room'],
  [/a2h\s*plan\s*room|a2hplanroom/i, /(^|\.)a2hplanroom\.com$/, 'A2H plan room'],
  [/a\s*&\s*b\s*plan\s*room|aandbplanroom/i, /(^|\.)aandbplanroom\.com$/, 'A&B Planroom'],
  [/\brka\b.*plan|rkaplanroom/i, /(^|\.)rkaplanroom\.com$/, 'RKA Planroom'],
  [/west\s*tennessee\s*plan\s*room|wtplanroom/i, /(^|\.)wtplanroom\.com$/, 'West Tennessee Plan Room'],
  [/bid\s*net/i, /(^|\.)bidnet(direct)?\.com$/, 'BidNet'],
  [/demand\s*star/i, /(^|\.)demandstar\.com$/, 'DemandStar'],
  [/bonfire/i, /(^|\.)bonfirehub\.com$/, 'Bonfire'],
  [/quest\s*cdn/i, /(^|\.)questcdn\.com$/, 'QuestCDN'],
  [/ion\s*wave/i, /(^|\.)ionwave\.net$/, 'IonWave'],
  [/central\s*bidding/i, /(^|\.)centralbidding\.com$/, 'Central Bidding'],
  [/pipeline\s*suite/i, /(^|\.)pipelinesuite\.com$/, 'PipelineSuite'],
  [/bid\s*mail/i, /(^|\.)bidmail\.com$/, 'BidMail'],
  [/sam\.gov/i, /(^|\.)sam\.gov$/, 'SAM.gov'],
  [/autodesk/i, /(^|\.)autodesk\.com$/, 'Autodesk'],
  [/send\s*grid|mail\s*gun|mail\s*chimp|mandrill|constant\s*contact|hub\s*spot/i, /(^|\.)(sendgrid\.net|mailgun\.(org|net)|list-manage\.com|mandrillapp\.com|hubspotlinks\.com)$/, 'an e-mail service'],
  [/plan\s*-?rooms?\b|\bbid\s*board\b/i, /planroom/, 'a plan room']
];
var SITE = /^(https?:\/\/)?(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|net|org|io|us|gov|co|biz|info)(\/.*)?$/i;
var ARCH = /architect|\ba\.?\s?i\.?\s?a\b|engineer|design(?![\s-]*build)|\bstudio\b|\bplanners?\b|\bconsult(ants?|ing)\b|\blandscape\b|\bsurvey(ors?|ing)\b|\bp\.?\s?e\.?$/i;
var GC_SURE = /\bconstruct(ion|ors?|ing)\b|\bcontract(ing|ors?)\b|\bgeneral\s+contractors?\b|\bgc\b|design[\s-]*build(ers?)?\b/i;
var OWNER = /\b(city|town|village|county|parish|state|commonwealth)\s+of\b|\bcounty\b|\bschools?\b|\bschool\s+(district|system|board)\b|board\s+of\s+education|universit(y|ies)\b|\bcollege\b|\bauthority\b|\bdepartment\b|\bmunicipal\b|public\s+works|\bmlgw\b|\bmscaa\b|\bmscs\b|\bfederal\b|\bchurch\b|\bministries\b|\bhospital\b|health\s*care\s+system|\bhoa\b|homeowners?\s+association|property\s+management|\bproperties\b|\bholdings\b|\breal\s*ty\b|\breal\s+estate\b/i;
var INVITE = /invit\w*\s+(you\s+)?to\s+(bid|quote|propose|submit)|invitation\s+to\s+(bid|quote)|\bitb\b|\brfp\b|\brfq\b|request\s+for\s+(bids?|quotes?|proposals?|pricing)|\bbid\s+invit\w*|\bplease\s+bid\b/i;
var DROP = { inc: 1, llc: 1, co: 1, corp: 1, corporation: 1, company: 1, ltd: 1, lp: 1, llp: 1, pllc: 1, pc: 1, the: 1, and: 1 };

/* the remembered key of a company name ("Standard Builders, Inc." → "standard builders") */
function keyOf(name){
  var t = low(name).replace(/&/g, ' and ').replace(/[.,']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  var w = t.split(' ').filter(function(x){ return x && !DROP[x]; });
  return w.length ? w.join(' ') : t;
}
function platformOf(name){
  var n = s(name); if (!n) return '';
  for (var i = 0; i < PLATFORMS.length; i++) if (PLATFORMS[i][0].test(n)) return PLATFORMS[i][2];
  if (SITE.test(n) && !/\s/.test(n)) return 'a website';
  return '';
}
function hostPlatform(host){ host = low(host); for (var i = 0; i < PLATFORMS.length; i++) if (PLATFORMS[i][1].test(host)) return PLATFORMS[i][2]; return ''; }
/* the words of a name to look for in the e-mail ("Linkous Construction Company, Inc." → /linkous\W+construction/) */
function nameRx(name){
  var w = keyOf(name).split(' ').filter(function(x){ return x.length > 1 || /\d/.test(x); }).slice(0, 2);
  if (!w.length) return null;
  try { return new RegExp('(^|[^a-z0-9])' + w.map(rxEsc).join('[^a-z0-9]{0,4}'), 'i'); } catch (e) { return null; }
}
/* the words just before (pre) / after (post) / around (both) each place the name is written */
function near(text, rx, re, mode, n){
  var t = String(text || ''), m, g = new RegExp(rx.source, 'gi'), k = 0;
  while ((m = g.exec(t)) && k++ < 50) {
    var st = m.index + (m[1] || '').length, en = m.index + m[0].length;
    var w = mode === 'pre' ? t.slice(Math.max(0, st - n), st) : mode === 'post' ? t.slice(en, en + n) : t.slice(Math.max(0, st - n), en + n);
    if (re.test(w)) return true; if (!m[0].length) g.lastIndex++;
  }
  return false;
}
/* ev: { text (the e-mails' words), mails: [{ fromName, from, subject }], rows: [this name's GC rows], owner, memory } */
function kindOf(name, ev){
  ev = obj(ev); name = s(name);
  var out = function(kind, sure, why, label){ return { kind: kind, sure: !!sure, why: why, label: label || '' }; };
  if (!name) return out('', false, 'no name');
  var mem = obj(ev.memory)[keyOf(name)];
  if (mem && (mem.kind === 'gc' || mem.kind === 'not')) return out(mem.kind === 'gc' ? 'gc' : 'not', true, (mem.kind === 'gc' ? 'a GC' : 'not a GC') + ' — set by ' + (s(mem.by) || 'a person'), '');
  var p = platformOf(name); if (p) return out('platform', true, p === 'a website' ? 'a website' : 'a plan room / bid platform (' + p + ')', p);
  var gcName = GC_SURE.test(name), archName = ARCH.test(name) || /\dF?design/i.test(name);
  if (archName && !gcName) return out('architect', true, 'an architect / engineer / design firm (the name)');
  if (s(ev.owner) && keyOf(ev.owner) === keyOf(name) && !gcName) return out('owner', true, 'the owner');
  if (OWNER.test(name) && !gcName) return out('owner', true, 'an owner / public agency (the name)');
  var rx = nameRx(name), text = String(ev.text || '');
  /* the e-mail says what they are */
  if (rx && text) {
    if (near(text, rx, /\b(architect|architects|engineer|engineers|designer|design\s+team|a\/e)\s*(of\s+record)?\s*[:\-–]\s*$/i, 'pre', 40) || near(text, rx, /^[^\n]{0,40}?[,\s]\s*(aia|architects?|architecture|engineers?|engineering)\b/i, 'post', 50) || near(text, rx, /\b(designed|prepared)\s+by\s*:?\s*$/i, 'pre', 25)) return gcName ? out('gc', false, 'the e-mail calls it the architect, the name says contractor') : out('architect', true, 'the e-mail names it the architect / engineer');
    if (near(text, rx, /\bowner\s*[:\-–]\s*$/i, 'pre', 20) && !gcName) return out('owner', true, 'the e-mail names it the owner');
  }
  if (gcName) return out('gc', true, 'a contractor (the name)');
  if (rx && text) {
    if (near(text, rx, /^[^\n]{0,60}?\b(invites?|invited|is\s+inviting|has\s+invited|would\s+like\s+to\s+invite)\s+you\b/i, 'post', 80) || near(text, rx, /(invitation\s+to\s+bid|bid\s+invit\w*|request\s+for\s+(bid|proposal|quote)s?|invited\s+to\s+bid)\s+(from|by)\s*:?\s*$/i, 'pre', 40)) return out('gc', true, 'the e-mail: it invites you to bid');
    if (near(text, rx, /\b(chief\s+)?(estimator|estimating|pre-?construction|precon|project\s+manager|general\s+contractor)\b/i, 'both', 100) && /\b(regards|thanks|thank\s+you|sincerely|best)\b/i.test(text)) return out('gc', true, 'the e-mail: its estimator\'s signature');
  }
  if (rx) {
    var mails = arr(ev.mails);
    for (var i = 0; i < mails.length; i++) { var m = obj(mails[i]); if (rx.test(s(m.fromName)) && (INVITE.test(s(m.subject)) || /\bvia\s+(buildingconnected|planhub|procore|smartbid)/i.test(s(m.fromName)))) return out('gc', true, 'the invitation came from it'); }
  }
  var rows = arr(ev.rows);
  for (var j = 0; j < rows.length; j++) { var r = obj(rows[j]); if (rfpId(r.link) && /buildingconnected/i.test(s(r.link))) return out('gc', true, 'the RFP\'s owner on BuildingConnected'); }
  for (var k = 0; k < rows.length; k++) { var q = obj(rows[k]); if (q.kind && q.kindSure) return out(q.kind === 'gc' ? 'gc' : q.kind, true, s(q.kindWhy) || 'read when the invitation came in'); }
  if (arr(ev.listed).length && arr(ev.listed).some(function(n){ return keyOf(n) === keyOf(name); })) return out('gc', true, 'on the 🏢 Bidding to list');
  return out('gc', false, /\bbuild(ers?|ing)\b/i.test(name) ? '"Builders" is usually a GC — not sure' : 'not sure it is a contractor');
}

/* ── 2. links ── */
function parse(u){
  var m = /^(https?):\/\/([^/?#:]+)(:\d+)?([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(s(u));
  return m ? { host: low(m[2]), path: m[4] || '', query: m[5] || '', hash: m[6] || '' } : null;
}
function decodeSafe(v){ try { return decodeURIComponent(String(v).replace(/\+/g, ' ')); } catch (e) { return String(v); } }
function rfpId(u){ var m = /buildingconnected\.com\/(?:[^?#]*?\/)?(?:rfps?|opportunities|projects|bid-?board\/opportunities)\/([a-z0-9]{8,})/i.exec(s(u)); return m ? low(m[1]) : ''; }
var TRACK_HOST = /^url\d+\.|(^|\.)(sendgrid\.net|mailgun\.(org|net)|mandrillapp\.com|list-manage\.com|hubspotlinks\.com|hs-sites\.com|mcusercontent\.com|cmail\d*\.com|createsend\d*\.com|exacttarget\.com|safelinks\.protection\.outlook\.com|urldefense\.(com|proofpoint\.com)|mimecast\.com|(clicks?|links?|email|e|em\d*|trk|track(ing)?)\.([a-z0-9-]+\.)+[a-z]+)$/i;
var UNSUB = /unsubscribe|un-subscribe|opt-?out|email[-_ ]?preferences|manage[-_ ]?(your[-_ ]?)?(subscriptions?|notifications?|preferences|emails?)|notification[-_ ]?settings|stop\s+receiving|update\s+(your\s+)?preferences/i;
var FILE_RX = /\.(pdf|zip|dwg|dxf|docx?|xlsx?|tiff?|rar)$/i;
var DOC_HOST = /(^|\.)(dropbox\.com|box\.com|drive\.google\.com|docs\.google\.com|sharefile\.com|egnyte\.com|onedrive\.live\.com|1drv\.ms|sharepoint\.com|wetransfer\.com|we\.tl|hightail\.com)$/;
/* what one link is: { url (the target, a tracker resolved), what, board, rfp, n (addendum #), date, name (file name), junk ('' or why) } */
function linkInfo(x){
  x = obj(x); var url = s(x.url), label = s(x.label).replace(/\s+/g, ' '), p = parse(url);
  var o = { url: url, label: label, what: 'other', board: '', rfp: '', n: 0, date: '', name: '', junk: '', host: p ? p.host : '', gc: s(x.gc), from: s(x.from), stored: !!x.stored, why: s(x.why) };
  if (!p) { o.junk = 'not a web link'; return o; }
  if (UNSUB.test(url) || UNSUB.test(label)) { o.junk = 'unsubscribe'; return o; }
  if (TRACK_HOST.test(p.host)) {
    var t = '', qs = (p.query || '').replace(/^\?/, '').split('&');
    qs.forEach(function(kv){ var i = kv.indexOf('='); var v = i >= 0 ? decodeSafe(kv.slice(i + 1)) : ''; if (!t && /^https?:\/\//i.test(v) && !TRACK_HOST.test((parse(v) || {}).host || '')) t = v; });
    if (!t) { o.junk = 'tracker'; return o; }
    var r = linkInfo({ url: t, label: label, gc: x.gc, from: x.from }); r.via = p.host; return r;
  }
  var path = decodeSafe(p.path), q = low(p.query);
  if ((path === '' || path === '/') && !/[?&](id|project|rfp|bid|opp|token|p)=/i.test(q)) { o.junk = 'homepage'; return o; }
  o.board = hostPlatform(p.host) || s(x.board);
  if (/^(file share|government)$/i.test(o.board)) o.board = '';
  var lab = low(label), pl = low(path), base = path.split('/').pop() || '';
  if (FILE_RX.test(base) || FILE_RX.test(label)) { o.name = FILE_RX.test(label) ? label : base; }
  var am = /addend(?:um|a)\s*(?:no\.?|#|number)?\s*[-_ ]?\s*(\d{1,2})\b/i.exec(label + ' ' + base) || /\badd(?:\.|endum)?\s*#?\s*(\d{1,2})\b/i.exec(o.name);
  var dm = /(20\d\d)[.\-_\/ ](\d{1,2})[.\-_\/ ](\d{1,2})/.exec(label + ' ' + base) || /(\d{1,2})[.\-_\/](\d{1,2})[.\-_\/](20\d\d)/.exec(label + ' ' + base);
  if (dm) o.date = dm[1].length === 4 ? dm[1] + '-' + ('0' + dm[2]).slice(-2) + '-' + ('0' + dm[3]).slice(-2) : dm[3] + '-' + ('0' + dm[1]).slice(-2) + '-' + ('0' + dm[2]).slice(-2);
  if (/buildingconnected\.com$/.test(p.host)) {
    o.rfp = rfpId(url);
    if (/send\s*(a\s*)?bid|submit\s*(a\s*)?(bid|proposal)|place\s*bid/.test(lab) || /\/(submit|send-?bid|bid-?form|proposal)(\/|$)/.test(pl)) o.what = 'send';
    else if (/^(bidding|will\s*bid|not\s*bidding|undecided|bid\s*intent|i('|’)?m\s*bidding|accept|decline)$/.test(lab) || /bid-?intent|\/(bidding|intent|decline|accept)(\/|$)/.test(pl + ' ' + q)) o.what = 'bidding';
    else if (/files|documents|plans|drawings|download/.test(lab) || /\/(files|documents)(\/|$)/.test(pl)) o.what = 'files';
    else if (o.rfp) o.what = 'rfp';
    else o.what = 'platform';
    return o;
  }
  if (/procore\.com$|smartbid(net)?\.com$|pipelinesuite\.com$/.test(p.host) && /bid|rfp|proposal|submit/.test(lab + ' ' + pl)) { o.what = /submit|send|place/.test(lab + ' ' + pl) ? 'send' : 'rfp'; return o; }
  if (am || /addend/.test(lab + ' ' + low(base))) { o.what = 'addendum'; o.n = am ? parseInt(am[1], 10) : 0; return o; }
  if (o.name) { o.what = 'doc'; return o; }
  if (/plan\s*room|planroom|solicitation|bid\s*documents|plans\s*(&|and)\s*specs|specifications|documents|drawings|plans/.test(lab) || /planroom|reprographic/.test(p.host) || DOC_HOST.test(p.host)) { o.what = 'plans'; return o; }
  if (o.board && /planhub|constructconnect|dodge|bidclerk|bidnet|demandstar|bonfire|questcdn|ionwave|centralbidding|sam\.gov/i.test(p.host)) { o.what = 'platform'; return o; }
  if (/view\s*(this\s*)?(rfp|opportunity|invitation)/.test(lab)) { o.what = 'rfp'; return o; }
  return o;
}
var ICON = { rfp: '🔗', send: '📤', bidding: '✋', files: '📁', addendum: '📄', doc: '📄', plans: '📐', platform: '🌐', other: '🔗' };
var WORD = { rfp: 'View this RFP', send: 'Send Bid', bidding: 'Bidding', files: 'Files', platform: 'Project page' };
function monDay(d){ var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s(d)); return m ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1] : ''; }
function labelOf(o){
  if (o.what === 'addendum') return 'Addendum' + (o.n ? ' ' + o.n : '') + (o.date ? ' — ' + monDay(o.date) : '');
  if (o.what === 'doc') return o.name || o.label || 'Document';
  if (o.what === 'plans') { var l = o.label && !/^(https?:|www\.)/i.test(o.label) && low(o.label) !== low(o.board) ? o.label : 'Plans & documents'; return l + (o.board && low(l).indexOf(low(o.board).replace(/^a /, '')) < 0 ? ' (' + o.board + ')' : ''); }
  if (o.what === 'platform') return o.board ? 'Project on ' + o.board : (o.label || o.host);
  if (WORD[o.what]) return WORD[o.what];
  return o.label && !/^(https?:|www\.)/i.test(o.label) ? o.label : o.host;
}
function normUrl(u){ return low(u).replace(/#.*$/, '').replace(/([?&])(utm_[a-z]+|mc_[a-z]+|_hs[a-z]+|ref|src|source)=[^&]*/g, '$1').replace(/[?&]+$/, '').replace(/\/+$/, ''); }

/* the GC rows, names, owners and the evidence of one bid lead (the lead, its Lead Inbox item, the page's remembered answers) */
function evidence(l, it){
  l = obj(l); it = obj(it);
  var mails = arr(it.emails).concat(arr(l.emails)), text = [];
  mails.forEach(function(m){ m = obj(m); text.push([s(m.fromName), s(m.subject), s(m.snippet)].join('\n')); });
  [l.notes, it.notes, l.scope, it.scope, l.dueSnippet, it.dueSnippet, l.matchNotes].forEach(function(v){ if (Array.isArray(v)) text.push(v.join('\n')); else if (s(v)) text.push(s(v)); });
  return { mails: mails, text: text.join('\n\n'), owner: s(l.owner) || s(it.owner) };
}
function parties(l, opt){
  opt = obj(opt); l = obj(l); var it = obj(opt.item), ev = evidence(l, it); ev.memory = opt.memory; ev.listed = opt.listed;
  var rows = arr(l.gcs).length ? arr(l.gcs) : arr(it.gcs), names = [], byKey = {};
  var add = function(n, row, from){ n = s(n); if (!n) return; var k = keyOf(n); if (!k) return; if (!byKey[k]) { byKey[k] = { name: n, key: k, rows: [], from: from }; names.push(byKey[k]); } if (row) byKey[k].rows.push(row); };
  rows.forEach(function(g){ if (g) add(g.name, g, 'gcs'); });
  [l.dueToCompany, it.dueToCompany, l.gc, it.gc].forEach(function(n){ add(n, null, 'lead'); });
  arr(opt.extra).forEach(function(n){ add(n, null, 'extra'); });
  var out = { gcs: [], unsure: [], platforms: [], architects: [], owners: [], not: [], all: [] };
  names.forEach(function(p){
    var v = kindOf(p.name, Object.assign({}, ev, { rows: p.rows }));
    var e = { name: p.name, key: p.key, kind: v.kind, sure: v.sure, why: v.why, rows: p.rows, email: '', contact: '', phone: '', source: '' };
    p.rows.forEach(function(r){ ['email', 'contact', 'phone', 'source'].forEach(function(f){ if (!e[f] && s(r[f])) e[f] = s(r[f]); }); });
    if (!e.email && keyOf(p.name) === keyOf(l.dueToCompany)) { e.email = s(l.dueToEmail); e.contact = e.contact || s(l.dueToContact); e.phone = e.phone || s(l.dueToPhone); }
    out.all.push(e);
    if (v.kind === 'gc') (v.sure ? out.gcs : out.unsure).push(e);
    else if (v.kind === 'platform') out.platforms.push(v.label && v.label !== 'a website' ? v.label : p.name);
    else if (v.kind === 'architect') out.architects.push(p.name);
    else if (v.kind === 'owner') out.owners.push(p.name);
    else out.not.push(p.name);
  });
  var ow = s(l.owner) || s(it.owner); if (ow && !byKey[keyOf(ow)] && !platformOf(ow)) out.owners.push(ow);
  /* "Architect: 4FDesign" written in the e-mail */
  var am, arx = /\b(architect|engineer|designer)\s*(?:of\s+record)?\s*[:\-–]\s*([A-Z0-9][A-Za-z0-9&.,' \-]{1,50}?)(?=\s*(\n|$|\||;|·|\(|\bowner\b|\bgc\b|\bgeneral\b|\bbid\b|\bdue\b))/gi, n = 0;
  while ((am = arx.exec(ev.text)) && n++ < 10) { var an = s(am[2]).replace(/[.,\s]+$/, ''); if (an && !byKey[keyOf(an)]) out.architects.push(an); }
  [l.source, it.source].concat(arr(l.sources), arr(it.sources).map(function(x){ return x && x.name; })).forEach(function(n){ var pf = platformOf(n); if (pf && pf !== 'a website') out.platforms.push(pf); });
  out.platforms = uniq(out.platforms); out.architects = uniq(out.architects); out.owners = uniq(out.owners);
  return out;
}

/* every link of a bid lead, grouped by whose it is */
function links(l, opt){
  opt = obj(opt); l = obj(l); var it = obj(opt.item), P = opt.parties || parties(l, opt);
  var gcs = P.gcs.concat(P.unsure), byRfp = {}, byKey = {}, gOut = [], hidden = { unsubscribe: 0, tracker: 0, homepage: 0, duplicate: 0 };
  gcs.forEach(function(g){ var e = { name: g.name, key: g.key, unsure: !g.sure, email: g.email, contact: g.contact, links: [], boards: [] }; byKey[g.key] = e; gOut.push(e);
    g.rows.forEach(function(r){ var id = rfpId(r.link); if (id) byRfp[id] = e; }); });
  var raw = arr(it.plansLinks).concat(arr(l.plansLinks)).concat(s(l.plansLink) ? [{ url: l.plansLink, label: 'Plans' }] : []);
  gcs.forEach(function(g){ g.rows.forEach(function(r){ if (/^https?:\/\//i.test(s(r.link))) raw.push({ url: r.link, label: '', gc: g.name, own: 1 }); }); });
  var seenUrl = {}, seenAct = {}, docs = [], plats = [], other = [], noGc = [];
  /* the only GC that came by that board: its GC row's source / link, or an e-mail from the board in its name ("Linkous … via BuildingConnected") */
  var mails = arr(it.emails).concat(arr(l.emails));
  var onBoard = function(b){ b = low(b).replace(/\s+/g, '');
    var c = gcs.filter(function(x){ var rx = nameRx(x.name);
      return x.rows.some(function(r){ return (low(r.source) + ' ' + low(r.link)).replace(/\s+/g, '').indexOf(b) >= 0; })
        || (!!rx && mails.some(function(m){ m = obj(m); return rx.test(s(m.fromName) + ' ' + s(m.subject)) && (low(m.from) + ' ' + low(m.fromName)).replace(/\s+/g, '').indexOf(b) >= 0; })); });
    return c.length === 1 ? byKey[c[0].key] : null; };
  raw.forEach(function(x){
    if (!x || !/^https?:\/\//i.test(s(x.url))) return;
    var o = linkInfo(x);
    if (o.junk) { if (hidden[o.junk] != null) hidden[o.junk]++; return; }
    var nu = normUrl(o.url);
    if (seenUrl[nu]) { var y = seenUrl[nu]; if (!y.stored && o.stored) y.stored = true; if (!y.why && o.why) y.why = o.why; if (!y.gc && o.gc) y.gc = o.gc; if ((!y.label || /^(https?:|www\.)/i.test(y.label) || low(y.label) === low(y.board)) && o.label) y.label = o.label; if (!x.own) hidden.duplicate++; return; }
    seenUrl[nu] = o;
    /* whose */
    var g = null;
    var gcAct = /^(rfp|send|bidding|files)$/.test(o.what);
    if (gcAct && o.rfp && byRfp[o.rfp]) g = byRfp[o.rfp];
    if (!g && gcAct && o.gc && byKey[keyOf(o.gc)]) g = byKey[keyOf(o.gc)];
    if (!g && gcAct && o.board) g = onBoard(o.board === 'BuildingConnected' ? 'buildingconnected' : o.board);
    if (!g && gcAct && gOut.length === 1) g = gOut[0];
    o.text = labelOf(o); o.icon = ICON[o.what] || '🔗';
    if (g) { o.whose = g.name; if (o.board && g.boards.indexOf(o.board) < 0) g.boards.push(o.board); g.links.push(o); }
    else if (gcAct) noGc.push(o);
    else if (/^(addendum|doc|plans)$/.test(o.what)) docs.push(o);
    else if (o.what === 'platform') plats.push(o);
    else other.push(o);
  });
  var ORD = { send: 0, rfp: 1, bidding: 2, files: 3 };
  var dedupe = function(list, gk){ var out = []; list.forEach(function(o){ var k = gk + '|' + o.what + '|' + (o.rfp || (o.what === 'files' ? '' : normUrl(o.url))); if (/^(send|bidding|rfp)$/.test(o.what)) k = gk + '|' + o.what + '|' + o.rfp; if (seenAct[k]) { hidden.duplicate++; return; } seenAct[k] = 1; out.push(o); }); return out; };
  gOut.forEach(function(g){ g.links = dedupe(g.links, g.key).sort(function(a, b){ return (ORD[a.what] != null ? ORD[a.what] : 9) - (ORD[b.what] != null ? ORD[b.what] : 9); });
    var by = function(w){ return g.links.filter(function(o){ return o.what === w; })[0]; };
    var pr = by('send') || by('bidding') || by('rfp') || by('files');
    g.primary = pr ? { url: pr.url, text: pr.what === 'send' ? 'Send Bid' : pr.what === 'bidding' ? 'Bidding' : pr.what === 'rfp' ? 'Open the RFP' : 'Open the files', board: pr.board } : null;
    if (!g.primary && g.email) g.primary = { url: 'mailto:' + g.email, text: 'E-mail ' + (g.contact || g.email), board: '' };
    var own = (gcs.filter(function(x){ return x.key === g.key; })[0] || { rows: [] }).rows, pf = plats.filter(function(o){ return o.board && own.some(function(r){ return (low(r.source) + ' ' + low(r.link)).replace(/\s+/g, '').indexOf(low(o.board).replace(/\s+/g, '')) >= 0; }); })[0];
    if (!g.primary && pf) g.primary = { url: pf.url, text: 'Bid on ' + pf.board, board: pf.board };   /* only the board that GC invited us on */
  });
  noGc = dedupe(noGc, '?');
  var addOrd = function(a, b){ var x = a.what === 'addendum' ? 1 : 0, y = b.what === 'addendum' ? 1 : 0; if (x !== y) return x - y; if (x) { if ((a.n || 99) !== (b.n || 99)) return (a.n || 99) - (b.n || 99); if (a.date !== b.date) return a.date < b.date ? -1 : 1; } var r = { plans: 0, doc: 1 }; return (r[a.what] || 0) - (r[b.what] || 0); };
  docs = docs.sort(addOrd);
  plats = dedupe(plats, 'plat');
  return { gcs: gOut, noGc: noGc, docs: docs, platforms: plats, other: other, hidden: hidden, hiddenN: hidden.unsubscribe + hidden.tracker + hidden.homepage + hidden.duplicate, parties: P };
}

/* the server: one e-mail's links cleaned (junk out, trackers resolved, a GC action stamped with whose it is) */
function cleanLinks(list, opt){
  opt = obj(opt); var out = [], seen = {};
  arr(list).forEach(function(x){
    if (!x || !/^https?:\/\//i.test(s(x.url))) return;
    var o = linkInfo(x); if (o.junk) return;
    var k = normUrl(o.url); if (seen[k]) return; seen[k] = 1;
    var y = { url: o.url, label: s(x.label) || labelOf(o), board: s(x.board) || o.board }; if (x.host) y.host = parse(o.url).host;
    y.what = o.what;
    if (opt.gc && /^(rfp|send|bidding|files)$/.test(o.what)) y.gc = s(opt.gc);
    if (opt.from) y.from = low(opt.from);
    out.push(y);
  });
  return out;
}

var API = { keyOf: keyOf, kindOf: kindOf, platformOf: platformOf, linkInfo: linkInfo, labelOf: labelOf, rfpId: rfpId, parties: parties, links: links, cleanLinks: cleanLinks, evidence: evidence, ICON: ICON, V: 1 };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else root._gcBidGcsCore = API;
})(this);
