'use strict';
/* patch VISITPORTAL (owner 12/04: "make sure all photos, info etc. from the initial visit auto into customer portals — everything in
   there as soon as they open it up").

   The customer portal is made per JOB (gc_portal.project_id). The first visit usually happens while the record is still a LEAD:
   its GrayCo Photos are filed under the lead's id, its CompanyCam project sits on the lead, its 📝 Visit notes are on the lead and
   its 📅 appointment row carries leadId. Before this patch none of that reached the job's portal, and a job's second CompanyCam
   project (PHOTOLINK's ccMoreIds) was never on the portal either. This file says what of the first visit the customer sees —
   read only, on the server, every time the portal is opened (no staff action, nothing stored, nothing e-mailed or texted):

     • the job's linked leads (leadIdsOf): the job's own leadId / fromLeadId / fromLead / convertedFrom + a lead whose projectId /
       pid / fromProjectId / convertedTo / jobId names this job — their photos count as the job's;
     • every CompanyCam project of the job (all its id fields + ccMoreIds) + its linked leads' projects (ccIdsFor);
     • 🔒 staff only (staffOnly): a photo, a visit note, a schedule row or a paper marked internal / staff only / private, or a
       photo whose tag / label says so (CompanyCam: its tag or description) — never shown, whatever else says "show";
     • the visit card (visitView): the date of each visit that has happened (📅 Estimate / Site visit / Inspection / Walkthrough
       rows of the job or its lead, and the days a 📝 Visit note was saved), who came — a GrayCo person only, by FIRST name and
       role, never a sub, never an e-mail or phone — and what we found: the visit note's "Damage" field and its scope lines
       (work, qty, unit). Never the raw note, the AI summary, access notes (gate codes, pets), materials, measurements, prices;
     • the visit's reports (visitReport): an inspection / moisture / damage / photo / drying report of the job (or its lead) is a
       customer paper — shown without waiting on ✅ Approvals, and never announced by the "new in your portal" e-mail.
   Exclusions always win: another job's or customer's records never match (only explicit links count), a sub's photo follows
   SUBPHOTOS (portal.js), costs / sub names / phone numbers / e-mails / portal links are taken out of any text. */

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function ymd(v){ const t = s(v); if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10); const d = Date.parse(t); return isNaN(d) ? '' : new Date(d).toISOString().slice(0, 10); }
function centralToday(){ return new Date(Date.now()).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); }
function pidOf(r){ return s(r && (r.pid || r.projectId || r.jobId || r.project_id)); }

/* ── the job's leads ── */
const JOB_LEAD_KEYS = ['leadId', 'fromLeadId', 'fromLead', 'convertedFrom'];
const LEAD_JOB_KEYS = ['projectId', 'pid', 'fromProjectId', 'convertedTo', 'jobId'];
function leadsOf(data, p){
  const pid = s(p && p.id); if (!pid) return [];
  const want = {}; JOB_LEAD_KEYS.forEach(function(k){ const v = p[k]; if (typeof v === 'string' || typeof v === 'number') { const t = s(v); if (t && t !== pid) want[t] = 1; } });
  return arr(data && data.leads).filter(function(l){
    if (l.deleted === true) return false;
    if (want[s(l.id)]) return true;
    return LEAD_JOB_KEYS.some(function(k){ return s(l[k]) === pid; });
  });
}
function leadIdsOf(data, p){
  const pid = s(p && p.id), out = [];
  JOB_LEAD_KEYS.forEach(function(k){ const v = p && p[k]; if (typeof v === 'string' || typeof v === 'number') { const t = s(v); if (t && t !== pid && out.indexOf(t) < 0) out.push(t); } });
  leadsOf(data, p).forEach(function(l){ const t = s(l.id); if (t && t !== pid && out.indexOf(t) < 0) out.push(t); });
  return out.slice(0, 10);
}

/* ── CompanyCam projects: the job's (every id field + ccMoreIds) and its leads' ── */
const CC_FIELDS = ['ccProjectId', 'companyCamId', 'companycamId', 'ccamId', 'ccId', 'companyCamUrl', 'ccamUrl', 'ccUrl', 'ccProjectUrl', 'sourceUrl'];
function ccIdFromAny(v){
  if (v == null || v === '') return '';
  const t = String(v); const m = t.match(/companycam\.com\/projects\/(\d+)/) || t.match(/^PRJcc_(\d+)$/) || t.match(/^cc:(\d+)$/);
  if (m) return m[1];
  return /^\d{3,}$/.test(t.trim()) ? t.trim() : '';
}
function ccIdsOfRec(r, withId){
  const out = []; if (!r) return out;
  CC_FIELDS.concat(withId ? ['id'] : []).forEach(function(f){ const x = ccIdFromAny(r[f]); if (x && out.indexOf(x) < 0) out.push(x); });
  (Array.isArray(r.ccMoreIds) ? r.ccMoreIds : []).forEach(function(v){ const x = ccIdFromAny(v); if (x && out.indexOf(x) < 0) out.push(x); });
  return out;
}
/* [{ ccId, from: 'job' | 'lead' }] — the job's first, at most 6 */
function ccIdsFor(data, p){
  const out = [], seen = {};
  ccIdsOfRec(p, true).forEach(function(x){ if (!seen[x]) { seen[x] = 1; out.push({ ccId: x, from: 'job' }); } });
  leadsOf(data, p).forEach(function(l){ ccIdsOfRec(l, false).forEach(function(x){ if (!seen[x]) { seen[x] = 1; out.push({ ccId: x, from: 'lead' }); } }); });
  return out.slice(0, 6);
}

/* ── 🔒 staff only ── */
const STAFF_FLAGS = ['internal', 'staffOnly', 'private', 'portalNever', 'hideCustomer'];
const STAFF_WORD = /\b(internal|staff[\s_-]*only|private|office[\s_-]*only|do[\s_-]*not[\s_-]*share|not[\s_-]*for[\s_-]*(?:the[\s_-]*)?customers?)\b|🔒/i;
const STAFF_NOTE = /\b(internal(?:[\s_-]*only)?|staff[\s_-]*only|office[\s_-]*only|do[\s_-]*not[\s_-]*share|not[\s_-]*for[\s_-]*(?:the[\s_-]*)?customers?)\b|🔒/i;
function flagged(r){ return !!r && STAFF_FLAGS.some(function(k){ return r[k] === true; }); }
/* a GrayCo Photos record (or a CompanyCam photo: { tag, note, tags }) the customer must never see */
function staffOnly(r){
  if (!r) return false;
  if (flagged(r)) return true;
  const words = [r.tag, r.album].concat(Array.isArray(r.labels) ? r.labels : [], Array.isArray(r.tags) ? r.tags.map(function(t){ return t && typeof t === 'object' ? (t.display_value || t.value || t.name) : t; }) : []).map(s).join(' | ');
  if (STAFF_WORD.test(words)) return true;
  return STAFF_NOTE.test(s(r.note) + ' ' + s(r.caption) + ' ' + s(r.description));
}

/* ── the visit's reports (papers) ── */
const REPORT_RE = /\b(inspection|moisture|damage|photo|drying|dry[\s-]?out|roof|storm|hail|wind|leak|site[\s-]?visit|mold|assessment)\b[^|]{0,30}\b(report|map|log|readings?|assessment|summary)\b|\bmoisture[\s-]?(map|readings?|log)\b|\bdry(ing)?[\s-]?log\b|\bphoto[\s-]?reports?\b/i;
const REPORT_NEVER = /\b(sub(contract(or)?)?|vendor|supplier|receipt|invoice|purchase order|\bpo\b|budget|cost|margin|profit|commission|payroll|internal|adjuster'?s?|carrier|xactimate|insurance company|statement of loss|compar|takeoff|bid|w-?9|coi|certificate of insurance|final inspection|certificate|completion|closeout|warranty|lien|contract|change order|proposal|estimate|quote)\b/i;   /* those papers keep their own rules */
const REPORT_KINDS = { photos: 1, moisture: 1, dryreport: 1, inspection_report: 1, damage_report: 1, photo_report: 1, moisture_map: 1, visit_report: 1 };
function visitReport(d){
  if (!d || d.deleted === true || flagged(d) || d.portalShare === false) return false;
  if (s(d.estimateId) || d.estinWaiting === true) return false;
  if (d.needsReview === true || d.confirmed === false || d.importPreview === true) return false;
  if (!(/^sb:crm-files\//.test(s(d.ref)) || /^https:\/\//.test(s(d.url)))) return false;
  const t = [d.cat, d.name, d.title, d.kind, d.docKind].filter(function(v){ return typeof v === 'string'; }).join(' | ');
  if (REPORT_NEVER.test(t) || STAFF_WORD.test(s(d.cat) + ' | ' + s(d.name))) return false;
  if (/companycam/i.test(s(d.source))) return false;
  return !!REPORT_KINDS[low(d.kind)] || !!REPORT_KINDS[low(d.docKind)] || REPORT_RE.test(t);
}
/* a lead's report counts for its job (portal.js asks this for papers whose pid is one of the job's leads) */
function leadReport(d, leadIds){ return !!d && (leadIds || []).indexOf(pidOf(d)) >= 0 && visitReport(d); }

/* ── text the customer may read: no price, phone, e-mail, portal link or sub name ── */
const LINK = /\b(?:https?:\/\/|www\.)\S+/gi;
function cleaner(p){
  const subs = [];
  arr(p && p.subs).forEach(function(r){ [r.name, r.sub, r.vendor, r.company, r.subName].forEach(function(v){ v = s(v); if (v.length >= 4) subs.push(new RegExp(v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')); }); });
  return function(t, n){
    t = s(t).replace(LINK, ' ').replace(/\bportal\.grayco-cs\.com\S*/gi, ' ')
      .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, ' ')
      .replace(/\$\s?\d[\d,]*(?:\.\d+)?k?/gi, ' ').replace(/\b\d[\d,]*(?:\.\d+)?\s*(?:dollars|usd)\b/gi, ' ')
      .replace(/\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/g, ' ');
    subs.forEach(function(r){ t = t.replace(r, 'our trade partner'); });
    t = t.replace(/[ \t]+/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
    return clip(t, n);
  };
}

/* ── who came: a GrayCo person by first name + role (never a sub, an e-mail or a phone) ── */
function userOf(users, who, email){
  const e = low(email) || (/@/.test(s(who)) ? low(who) : ''), n = /@/.test(s(who)) ? '' : low(who);
  return arr(users).find(function(u){ return u.active !== false && u.deleted !== true && ((e && low(u.email) === e) || (n && low(u.name) === n)); }) || null;
}
function roleOf(u, p){
  if (low(u.name) && low(u.name) === low(p && (p.pm || p.projectManager))) return 'Project Manager';
  const r = low(u.role || u.title || u.position);
  if (/super/.test(r)) return 'Superintendent';
  if (/project manager|\bpm\b|\bapm\b/.test(r)) return 'Project Manager';
  if (/estimat/.test(r)) return 'Estimator';
  if (/inspect/.test(r)) return 'Inspector';
  if (/sales|rep\b|account/.test(r)) return 'Sales';
  if (/crew|tech|lead|foreman|field/.test(r)) return 'Field team';
  return 'GrayCo team';
}
function personOf(users, p, who, email){
  const u = userOf(users, who, email); if (!u) return null;
  const first = s(u.name).split(/\s+/)[0]; if (!first) return null;
  return { name: clip(first, 30), role: roleOf(u, p) };
}

/* ── the visits (schedule rows of the job or its lead that already happened) ── */
const KINDS = [['estimate', 'Estimate visit'], ['site visit', 'Site visit'], ['sitevisit', 'Site visit'], ['inspection', 'Inspection'], ['walkthrough', 'Walkthrough'], ['walk-through', 'Walkthrough'], ['walk through', 'Walkthrough']];
function kindOf(r){
  const ak = low(r.apptKind);
  if (ak) { const k = KINDS.find(function(x){ return ak === x[0]; }); return k ? k[1] : ''; }   /* Meeting (and anything else) is not a visit */
  const ty = low(r.type);
  if (ty === 'estimate' || ty === 'site visit' || ty === 'walkthrough') return KINDS.find(function(x){ return ty === x[0]; })[1];
  if (ty === 'appointment') { const t = low(r.title); const k = KINDS.find(function(x){ return t.indexOf(x[0]) === 0; }); return k ? k[1] : 'Site visit'; }
  return '';
}
function rowHidden(r){
  if (r.deleted === true || r.archived === true || r.cancelled === true || r.tentative === true || flagged(r)) return true;
  if (r.customerVisible === false || r.portal === false) return true;
  if (/^(personal|private|tentative)$/i.test(s(r.scope))) return true;
  if (/cancel|no[\s-]?show|resched|declin/i.test(s(r.status))) return true;
  if (r.insId || r.subEntryId || r.fromSubPortal) return true;   /* a city inspection (INSPECT2 shows those) / a sub's own entry */
  return false;
}
function visitView(data, p, sched, users, opts){
  opts = opts || {};
  const pid = s(p && p.id); if (!pid) return null;
  const today = opts.today || centralToday();
  const leadIds = leadIdsOf(data, p), lset = {}; leadIds.forEach(function(x){ lset[x] = 1; });
  const leads = leadsOf(data, p);
  const visits = [], seenV = {};
  arr(sched).forEach(function(r){
    const mine = pidOf(r) === pid || (!pidOf(r) && s(r.leadId) && lset[s(r.leadId)]) || (s(r.leadId) && lset[s(r.leadId)] && pidOf(r) === s(r.leadId));
    if (!mine || rowHidden(r)) return;
    const kind = kindOf(r); if (!kind) return;
    const d = ymd(r.date || r.start); if (!d || d > today) return;
    const who = personOf(users, p, r.assignee || r.assignedTo, r.assigneeEmail);
    const k = d + '|' + kind; if (seenV[k]) { if (who && !seenV[k].who.some(function(w){ return w.name === who.name; })) seenV[k].who.push(who); return; }
    const v = { date: d, kind: kind, who: who ? [who] : [] }; seenV[k] = v; visits.push(v);
  });
  /* the 📝 Visit notes: what we found + the scope lines; a note's day is a visit too */
  const clean = cleaner(p), notes = [];
  [p].concat(leads).forEach(function(rec){
    arr(rec.visitNotes).forEach(function(n){
      if (n.deleted === true || n.hidden === true || flagged(n) || n.shared === false) return;
      const d = ymd(n.at); if (!d || d > today) return;
      const cap = function(v){ return v ? v.charAt(0).toUpperCase() + v.slice(1) : v; };
      const found = cap(clean(n.damage, 600));
      const scope = arr(n.scope).slice(0, 30).map(function(x){ const q = x.qty; return { work: cap(clean(x.desc || x.work, 200)), qty: typeof q === 'number' && isFinite(q) ? q : '', unit: clean(x.unit, 16) }; }).filter(function(x){ return x.work; });
      const by = personOf(users, p, n.by, n.byEmail);
      if (!found && !scope.length) { if (!visits.some(function(v){ return v.date === d; })) visits.push({ date: d, kind: 'Site visit', who: by ? [by] : [] }); return; }
      notes.push({ id: clip(n.id, 40), date: d, by: by, found: found, scope: scope });
      if (!visits.some(function(v){ return v.date === d; })) visits.push({ date: d, kind: 'Site visit', who: by ? [by] : [] });
    });
  });
  if (!visits.length && !notes.length) return null;
  visits.sort(function(a, b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  notes.sort(function(a, b){ return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  return { first: visits[0] || null, visits: visits.slice(0, 8), notes: notes.slice(0, 10) };
}

module.exports = { leadsOf, leadIdsOf, ccIdsFor, ccIdsOfRec, ccIdFromAny, staffOnly, flagged, visitReport, leadReport, visitView, kindOf, rowHidden, personOf, cleaner, STAFF_WORD, REPORT_RE };
