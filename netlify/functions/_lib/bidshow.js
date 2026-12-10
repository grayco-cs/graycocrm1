'use strict';
/* patch BIDSHOW (owner 12/9: "i know we have bids that was sent here some to the bids@ email some manual, where are they" — a bid job's page
   on the bid site said "Bids received (0)" / "Material quotes (suppliers) (0)").
   Every store is keyed by the bid job's id: portal bids and manual entries (sp_rows bids / mquotes, job_id), e-mailed bids (gc_sub_bids_email
   item.jobId). Two gaps hid bids from the page:
   1. an e-mail to bids@ is matched to a job ONCE, when it arrives (a scored guess). One that came before its bid job was posted, or that named
      the job only by its PO / exact project name / street address / bid id, stayed "No matching bid job" for good — never on the page.
      exactJob(): read again at load time (nothing written) — EXACT evidence only: the bid job's / its lead's id, the PO, the job's full
      name, the street address. Every hit must point at ONE bid (twins below count as one); anything less stays in Leads → 📨 Sub bids
      for a person ("Attach to bid…").
   2. the same bid posted twice (a lead put on the portal from the Lead Inbox and again from the CRM lead, a re-post after a delete): the
      subs were invited / viewed the new job, the bids sat on the twin. twins(): jobs that share the lead (Lead Inbox id, CRM lead id) or the
      exact PO are ONE bid — the page lists the bids of all of them, each saying which job it is on.
   source(b): what each row says — Portal · E-mail · Entered by <name>. */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
const GONE = /^(deleted|archived)$/i;
function norm(t){ return ' ' + low(t).replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
function info(j0){
  const j = (j0 && j0.raw) || j0 || {};
  return { id: s(j.id || (j0 && j0.id)), title: s(j.title || (j0 && j0.title)), po: s(j.poNumber || j.po || (j0 && j0.po)), address: s(j.address || (j0 && j0.address)),
    leads: [s(j.leadInbox && j.leadInbox.id), s(j.crmLeadId), s(j.leadId), s(j0 && j0.leadId)].filter(Boolean),
    gone: GONE.test(s(j.status || (j0 && j0.status))) || !!j.deleted || !!j.deletedAt, at: s(j.updatedAt || j.postedAt || j.createdAt),
    links: arr(j.plansLinks).map(l => linkKey(l && l.url)).filter(k => k.length >= 12) };   /* patch BIDPDF: the plan-room project link */
}
/* jobs that are the same bid: the same Lead Inbox / CRM lead, or the same exact PO (union of all three) */
function twins(jobs){
  const list = arr(jobs).map(info).filter(j => j.id), par = {};
  const find = x => { while (par[x] && par[x] !== x) x = par[x]; return x; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) par[b] = a; };
  list.forEach(j => { par[j.id] = par[j.id] || j.id; });
  const by = {};
  list.forEach(j => { j.leads.map(k => 'l:' + low(k)).concat(j.po ? ['p:' + low(j.po)] : []).forEach(k => { if (by[k]) join(by[k], j.id); else by[k] = j.id; }); });
  const groups = {}; list.forEach(j => { const r = find(j.id); (groups[r] = groups[r] || []).push(j.id); });
  const out = {}; Object.keys(groups).forEach(r => { if (groups[r].length > 1) groups[r].forEach(id => { out[id] = groups[r].filter(x => x !== id); }); });
  return out;   /* { jobId: [its twins' ids] } — only jobs that have a twin */
}
function linkKey(u){ return low(u).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, ''); }
function esc(t){ return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function poHit(po, raw){
  const p = low(po); if (p.length < 3) return false;
  const re = new RegExp('(^|[^a-z0-9])' + esc(p) + '($|[^a-z0-9])', 'i');
  if (/[a-z]/.test(p) && /\d/.test(p)) return re.test(raw);
  /* digits only (or letters only): only when it is written as the PO */
  return new RegExp('\\bp\\.?\\s?o\\.?\\s*(?:#|no\\.?|number)?\\s*:?\\s*' + esc(p) + '($|[^a-z0-9])', 'i').test(raw);
}
function streetKey(a){ const m = /^\s*(\d+)\s+([A-Za-z0-9]+)(?:\s+([A-Za-z]+))?/.exec(s(a)); return m ? norm(m[1] + ' ' + m[2] + (m[3] && !/^(st|street|rd|road|dr|drive|ave|avenue|ln|lane|ct|court|blvd|way|pl|place|pkwy|hwy|cir|trl)$/i.test(m[3]) ? ' ' + m[3] : '')) : ''; }
/* the e-mail's own words: subject, body, GrayCo's forward note; file NAMES too (a sub's PDF is often named after the project) */
function bodyWords(t){ try { return require('./mailnoise.js').jobText(t); } catch (e) { return s(t); } }   /* patch MAILQUOTE2: never the signature / links / addresses */
function hayOf(x){ return [s(x && x.subject), bodyWords(s(x && x.text).slice(0, 8000)).slice(0, 6000), arr(x && x.staffNotes).map(n => s(n && n.text)).join('\n'), arr(x && x.files).map(f => s(f && f.name)).join('\n')].join('\n'); }
function hitsFor(x, list){
  const raw = low(hayOf(x)), nh = norm(hayOf(x)), out = [];
  list.forEach(j => {
    const why = [];
    if ([j.id].concat(j.leads).some(k => k.length >= 6 && new RegExp('(^|[^a-z0-9_])' + esc(low(k)) + '($|[^a-z0-9_])', 'i').test(raw))) why.push('bid id');
    if (j.po && poHit(j.po, raw)) why.push('PO');
    const t = norm(j.title); if (t.trim().split(' ').length >= 2 && t.trim().length >= 8 && nh.indexOf(t) >= 0) why.push('project name');
    if (j.links.some(k => raw.indexOf(k) >= 0)) why.push('plan room link');   /* patch BIDPDF */
    const sk = streetKey(j.address); if (sk && sk.trim().split(' ').length >= 2 && nh.indexOf(sk) >= 0) why.push('address');
    if (why.length) out.push({ j, why });
  });
  return out;
}
/* the ONE bid job an e-mailed bid with no job names exactly — or null (unsure: a person picks) */
function exactJob(x, jobs){
  if (!x || s(x.jobId) || x.kind === 'unsorted' || x.kind === 'reply') return null;
  const list = arr(jobs).map(info).filter(j => j.id && !j.gone);
  const hits = hitsFor(x, list); if (!hits.length) return null;
  const tw = twins(jobs), root = id => [id].concat(tw[id] || []).sort()[0];
  const groups = {}; hits.forEach(h => { const r = root(h.j.id); (groups[r] = groups[r] || []).push(h); });
  if (Object.keys(groups).length !== 1) return null;   /* names two different bids: a person decides */
  const g = groups[Object.keys(groups)[0]].sort((a, b) => b.why.length - a.why.length || b.j.at.localeCompare(a.j.at));
  const why = Array.from(new Set(g.reduce((a, h) => a.concat(h.why), [])));
  return { jobId: g[0].j.id, jobTitle: g[0].j.title, why: why, match: 'exact ' + why.join(' + ') + ' (read at load time)' };
}
/* a copy of the e-mailed record put on its exact bid job (the stored record is never changed) */
function place(x, jobs){
  const m = exactJob(x, jobs); if (!m) return x;
  return Object.assign({}, x, { jobId: m.jobId, jobTitle: m.jobTitle, match: m.match, status: x.status === 'handled' ? 'handled' : 'matched', autoMatched: true });
}
function placeAll(items, jobs){ return arr(items).map(x => (x && typeof x === 'object' ? settle(x, jobs) : x)); }
/* -- patch MAILQUOTE2 (owner 12/10: "this is for belltower not this job") --
   An e-mail put on a job by the arrival-time SCORED guess (its match only "title" / "address" / "invited") is checked again at load
   time (nothing written): when the job is not clearly named in the e-mail's own words (_lib/subbids.js named: its PO, street address or
   most of its name; never the sub's signature, town or map links) and not by an exact load-time hit, the bid is off that job and
   waits in "Needs a job" (CRM: Leads, Sub bids): needsJob, with the job it had (wasJob). A job picked / moved by a person, named in
   GrayCo's note or by an exact PO / name / address / PDF match stays. */
const GUESS = /^(?:title|address|invited)(?:,\s*(?:title|address|invited))*$/i;
function recheck(x, jobs){
  if (!x || !s(x.jobId) || x.kind === 'unsorted' || x.kind === 'reply' || !GUESS.test(s(x.match))) return x;
  const j = arr(jobs).map(info).find(y => y.id === s(x.jobId));
  if (!j) return x;   /* the job is not in the list (old / other posting): leave it */
  const mail = { subject: s(x.subject), text: s(x.text), files: arr(x.files), staffNotes: arr(x.staffNotes) };
  let ok = [];
  try { ok = require('./subbids.js').named(mail, { id: j.id, title: j.title, po: j.po, address: j.address }); } catch (e) { return x; }
  if (ok.some(w => w !== 'invited')) return x;
  if (hitsFor(x, [j]).length) return x;
  return Object.assign({}, x, { jobId: '', jobTitle: '', leadId: '', status: x.status === 'handled' ? 'handled' : 'unmatched', match: '', needsJob: true,
    wasJob: { jobId: s(x.jobId), jobTitle: s(x.jobTitle), match: s(x.match), why: 'the job is not named in the e-mail (subject, body, attachment or thread)' } });
}
/* recheck, then the exact load-time placement for one with no job */
function settle(x, jobs){
  const y = recheck(x, jobs); if (!y || s(y.jobId)) return y;
  const z = place(y, jobs); if (z !== y && s(z.jobId)) { const o = Object.assign({}, z); delete o.needsJob; return o; }
  return y;
}
function source(b){
  if (!b) return '';
  if (b.source === 'email' || b.viaEmail || /^em_/.test(s(b.id))) return 'E-mail';
  if (b.manual || b.source === 'manual') { const e = b.enteredBy || {}; const n = s(e.name) || s(e.email) || s(b.enteredByName); return 'Entered by ' + (n || 'GrayCo'); }
  return 'Portal';
}
module.exports = { twins, exactJob, place, placeAll, settle, recheck, source, _t: { poHit, streetKey, info, norm, linkKey } };
