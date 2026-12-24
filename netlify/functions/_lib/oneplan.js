/* netlify/functions/_lib/oneplan.js — patch ONEPLAN (owner 12/23: "if i enter the entire zip it should automatically have the pdfs too in the
   crm everywhere it's supposed to be, bid portal and on that project's documents / plans, i enter info one time and it's everywhere").
   ONE set of plans per job, whichever of the three places the file was added in:
     · the bid job's files (sp_rows plans + its scopes / addenda) → SHOWN on the linked project's Documents and the linked lead's plans.
       Nothing is copied and nothing is written on the project / lead: the page asks for the list (planset) and opens the one stored file.
     · the project's / lead's own plan files → put on the linked bid job (its own bucket — the only one a sub's link can reach), once.
     · a ZIP on a project / lead is unpacked once (crm-files, by fingerprint; folders kept) and its files count as that project's / lead's.
   A file is known by its fingerprint (sha-256), so adding it again anywhere never doubles it.
   Only plans, drawings, specs, addenda go to the bid job (kindOf → 'plan'). Anything that also reads like a contract, estimate, price,
   invoice, insurance or customer paper, or that says nothing, stays with the staff ('unsure' → one tap "Put on the bid portal"), and a paper
   that is only that is never offered ('no'). The customer's name is taken out of a file's name before a sub sees it.
   What a person took off stays off: rows sp_rows "oneplan/…" (staff-only collection, read by this file alone) —
     j_<bid job>  { off: { <key>: { name, item, at, by } }, src: { 'p:<pid>' | 'l:<lead>': at } }   src = made from / posted with it: all its plans go
     p_<project>, l_<lead>  { had: { <sha>: 1 }, off: { … }, ok: { <sha>: … } }      had = its own files seen here (deleted since → stays away)
     z_<sha of a ZIP>  { name, items: [{ name, folder, size, type, ref, sha }], skipped, done }
   No e-mail of its own: a file put on a bid job answers an open "send me the plans" request exactly as an upload there does (planItemsAdd). */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function SP(){ return require('../subportal.js')._hub; }
function TG(){ return require('./tradeguess.js'); }
function BF(){ return require('./bidform.js'); }
function PH(){ return require('./planheal.js'); }
const HEX = /^[0-9a-f]{64}$/, CRMREF = /^sb:crm-files\/([0-9a-f]{64})(?:\.([a-z0-9]{1,6}))?$/i, GONE = /^(deleted|archived)$/i, MB = 1048576, BUDGET = 17000;
function now(){ return new Date().toISOString(); }
function shaOf(d){ const m = CRMREF.exec(s(d && (d.ref || d.data))); return m ? low(m[1]) : HEX.test(s(d && (d.sha || d.hash))) ? s(d.sha || d.hash) : ''; }
function nameKey(f){ return 'n:' + low(f && f.name) + '|' + (Number(f && f.size) || 0); }
function rowId(k, id){ return k + '_' + s(id).replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 110); }
function isZip(f){ return /\.zip$/i.test(s(f && f.name)) || /\.zip$/i.test(s(f && (f.ref || f.data)).slice(0, 200)) || /^application\/(x-)?zip/i.test(s(f && f.type)); }

/* ── is this a plan? ── */
const CAT_PLAN = /^(plans?|drawings?|blueprints?|spec(s|ifications?)?|addend(a|um|ums)?)\b/i;
const CAT_NO = /^(contracts?|receipts?|change orders?|invoices?|insurance( certs?)?|bid responses?|warranty( docs?)?|sub docs?|photos?|permits?|payments?|estimates?|proposals?|customer|bidform|email)\b/i;
const NEG = /\b(contracts?|agreements?|proposals?|estimates?|estimating|invoices?|bills?|quotes?|quotations?|pric(e|es|ing)|budgets?|costs?|change orders?|co ?#? ?\d+|pay ?apps?|payments?|receipts?|statements?|liens?|waivers?|w-?9|coi|certificates?|insurance|claims?|xactimate|supplements?|adjusters?|payroll|time ?sheets?|deposits?|warrant(y|ies)|homeowners?|letters?|licen[sc]es?|profit|margins?|schedule of values|sov|bid (form|sheet|bond|tab|proposal)s?|scope of loss|photos?)\b/i;
const POS = /\b(plans?|plan ?sets?|drawings?|dwgs?|blue ?prints?|sheets?|elevations?|floor ?plans?|site ?plans?|cd set|permit set|bid set|construction (set|documents)|specs?|specifications?|project manual|addend(a|um|ums)|architecturals?|structurals?|civils?|mep|details?|sections?|div(ision)? ?\d{1,2})\b/i;
const SHEET = /(^|[\s_\-])(?:[ACEGLMPS]|AD|FP|CS|ID|EL|PL|ME)[- ]?\d{1,3}(?:\.\d{1,2})?[A-Z]?(?=$|[\s_.\-])/;
function words(t){ return s(t).replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[_.\-–—]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim(); }
/* 'plan' (goes to the subs' side) · 'unsure' (staff only, one tap) · 'no' (never offered). where: 'p' project, 'l' lead */
function kindOf(d, where){
  d = d || {};
  if (where === 'p' && s(d.fromLead)) where = 'l';   /* the lead's files are filed under Plans when it becomes a job: still judged as the lead's */
  const cat = s(d.cat || d.category || d.kind), nm = words(d.name || d.fileName), base = s(d.name).replace(/\.[A-Za-z0-9]{1,5}$/, ''), ext = low((/\.([A-Za-z0-9]{2,5})$/.exec(s(d.name)) || [])[1]);
  if (d.internal === true || d.vis === 'staff' || s(d.subId) || s(d.subInvId) || s(d.invId) || s(d.estimateId) || s(d.editOf) || /supplement|email/i.test(s(d.kind)) || low(d.type) === 'invoice' || low(d.type) === 'link') return 'no';
  if (CAT_NO.test(cat)) return 'no';
  const all = nm + ' ' + words(d.folder) + ' ' + s(d.label), neg = NEG.test(all) || /\$\s?\d/.test(all);
  const said = POS.test(all) || POS.test(words(d.zip)) || SHEET.test(base) || /^(dwg|dxf|dwf)$/.test(ext), pos = said || (CAT_PLAN.test(cat) && where !== 'l');   /* a lead calls every dropped file "plans": there the name must say it */
  if (BF().staffOnly && BF().staffOnly({ name: s(d.name), category: '' }, 'plan')) return pos || neg ? 'unsure' : 'no';
  if (neg) return said || where === 'l' && CAT_PLAN.test(cat) ? 'unsure' : 'no';
  if (pos) return 'plan';
  return where === 'l' || d.unzipped || d.unsorted ? 'unsure' : 'no';
}
/* the first words of the file itself: a paper with money or a contract in it is never sure, whatever it is called or filed under */
const T_NEG = /\$\s?\d{1,3}(,\d{3})+|\$\s?\d+\.\d{2}|\b(grand total|total due|amount due|balance due|contract price|(estimate|invoice|proposal|claim|policy) ?(#|no\b|number)|insured|replacement cost value)\b/i;
function textNeg(t){ return T_NEG.test(s(t).slice(0, 6000)); }
/* a file name a sub may read: the customer's name out of it */
function cleanName(name, recs){
  const m = /(\.[A-Za-z0-9]{1,5})$/.exec(s(name)), ext = m ? m[1] : ''; let b = ext ? s(name).slice(0, -ext.length) : s(name); const b0 = b;
  const NC = require('./subnocust.js'), BN = require('./bidnocust.js');
  arr(recs).forEach(function(r){ let n = []; try { n = NC.names(r).concat(BN.names(r)); } catch (e) { n = []; }
    n.filter(function(x){ return s(x).length >= 3 && !/^gray ?co/i.test(x); }).sort(function(a, c){ return c.length - a.length; }).forEach(function(x){ b = b.replace(new RegExp('(^|[^A-Za-z0-9])' + x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[\\s_-]+') + '(?:[\'’]?s)?(?=$|[^A-Za-z0-9])', 'gi'), '$1'); }); });
  if (b === b0) return s(name);
  b = b.replace(/[\s_\-–—,]{2,}/g, ' ').replace(/^[\s_\-–—,.]+|[\s_\-–—,.]+$/g, '');
  return (b || 'Plans') + ext;
}

/* ── this file's own rows ── */
async function readRow(id){ const r = await SP().getRow('oneplan', id); return (r && r.data) || {}; }
async function writeRow(id, data, who, jobId){ await SP().upsertRows([Object.assign({ collection: 'oneplan', id: id, data: data }, jobId ? { job_id: jobId } : {})], who || 'plans'); }
async function editRow(id, f, who, jobId){ const d = await readRow(id), b = JSON.stringify(d); f(d); if (JSON.stringify(d) !== b) await writeRow(id, d, who, jobId); return d; }
function itemKeys(it){ const out = [], h = shaOf(it) || PH().part(it && it.fileRef); if (h) out.push(h); if (s(it && it.fileRef)) out.push(s(it.fileRef)); if (!h) out.push(nameKey(it)); return out; }
/* (sha, item?) → is it on the job already? by fingerprint (or the part of it in the stored name); an older upload with no fingerprint: name + size */
function onJobTest(job, items){
  const full = {}, parts = [], names = {};
  BF().filesOf(job || {}, items || []).forEach(function(x){ const f = x.f; if (!f || x.kind === 'link') return; const h = shaOf(f), p = h ? '' : PH().part(f.fileRef); if (h) full[h] = f; else if (p) parts.push([p, f]); else names[nameKey(f)] = f; });
  arr(job && job.addenda).forEach(function(a){ arr(a && a.files).forEach(function(f){ const h = shaOf(f); if (h) full[h] = full[h] || f; else names[nameKey(f)] = names[nameKey(f)] || f; }); });
  const t = function(sha, f){ const h = parts.find(function(x){ return sha && sha.indexOf(x[0]) === 0; }); return (sha && full[sha]) || (h && h[1]) || (f && names[nameKey(f)]) || null; };
  return t;
}
function offHit(off, sha, f){ off = off || {}; if (sha && off[sha]) return off[sha]; const k = Object.keys(off).find(function(x){ return sha && /^[0-9a-f]{16,63}$/.test(x) && sha.indexOf(x) === 0; }); if (k) return off[k]; return f ? off[nameKey(f)] || null : null; }
async function markOff(jobId, items, by){ if (!arr(items).length) return; await editRow(rowId('j', jobId), function(d){ d.off = d.off || {}; arr(items).forEach(function(it){ d.off[itemKeys(it)[0]] = { name: s(it.name).slice(0, 200), item: { name: s(it.name), size: Number(it.size) || 0, type: s(it.type), fileRef: s(it.fileRef), category: s(it.category), sha: shaOf(it) }, at: now(), by: s(by) }; }); }, by, jobId); }
async function clearOff(jobId, items){ if (!arr(items).length) return; await editRow(rowId('j', jobId), function(d){ if (!d.off) return; arr(items).forEach(function(it){ const h = shaOf(it), nk = nameKey(it); Object.keys(d.off).forEach(function(k){ if (k === nk || (h && (k === h || (/^[0-9a-f]{16,63}$/.test(k) && h.indexOf(k) === 0)))) delete d.off[k]; }); }); }, 'plans', jobId); }
/* the bid site saved a job's plan list: what is gone from it was taken off by a person; what came back is wanted again */
async function listChanged(jobId, before, after, by){
  const has = function(l, it){ return arr(l).some(function(x){ return (s(x.fileRef) && s(x.fileRef) === s(it.fileRef)) || (shaOf(x) && shaOf(x) === shaOf(it)); }); };
  const gone = arr(before).filter(function(x){ return !x.drive && !has(after, x); }), back = arr(after).filter(function(x){ return !has(before, x); });
  if (gone.length) await markOff(jobId, gone, by); if (back.length) await clearOff(jobId, back);
}
/* a bid job was posted / linked from a lead or project: every plan of it belongs there (left = the files the person unticked) */
async function fromSource(jobId, src, left, by){
  await editRow(rowId('j', jobId), function(d){ d.src = d.src || {}; if (src.pid) d.src['p:' + src.pid] = d.src['p:' + src.pid] || now(); if (src.leadId) d.src['l:' + src.leadId] = d.src['l:' + src.leadId] || now();
    d.off = d.off || {}; arr(left).slice(0, 200).forEach(function(f){ const h = shaOf(f); if (h) d.off[h] = { name: s(f.name).slice(0, 200), at: now(), by: s(by), left: true }; });
    arr(src.picked).forEach(function(f){ const h = shaOf(f); if (h) delete d.off[h]; }); }, by, jobId);
}

/* ── the CRM's own store ── */
function base(){ return s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function H(x){ const k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); return Object.assign(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, x || {}); }
async function crmGet(path){ const r = await fetch(base() + '/storage/v1/object/crm-files/' + path.split('/').map(encodeURIComponent).join('/'), { headers: H() }); return r.ok ? Buffer.from(await r.arrayBuffer()) : null; }
async function crmPut(path, buf, type){ const r = await fetch(base() + '/storage/v1/object/crm-files/' + path, { method: 'POST', headers: H({ 'Content-Type': type || 'application/octet-stream', 'x-upsert': 'false' }), body: buf });
  if (r.ok || r.status === 409) return; const t = await r.text().catch(function(){ return ''; }); if (/duplicate|already exists/i.test(t)) return; throw new Error('store ' + r.status); }
async function pool(list, n, f){ let i = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async function(){ while (i < list.length) { const x = list[i++]; await f(x); } })); }
/* a ZIP of the CRM's store → its files, in the CRM's store under their own fingerprints (once per ZIP, whoever holds it) */
async function unpack(d, T){
  const h = shaOf(d), id = 'z_' + h, row = await readRow(id); if (row.done) return row;
  if (Number(d.size) > 50 * MB) return { big: true, items: [], skipped: [] };
  const buf = await crmGet(s(d.ref || d.data).replace(/^sb:crm-files\//, '')); if (!buf) return { wait: true, items: [], skipped: [] };
  let z; try { z = SP().unzip(buf); } catch (e) { const bad = { name: s(d.name), items: [], skipped: [{ name: s(d.name), why: s(e && e.message) || 'could not be opened' }], done: true, at: now() }; await writeRow(id, bad); return bad; }
  const items = [], seen = {}; let left = 0;
  await pool(z.files, 6, async function(f){
    const fh = crypto.createHash('sha256').update(f.data).digest('hex'); if (seen[fh]) return; seen[fh] = 1;
    if (Date.now() > T) { left++; return; }
    const it = { name: f.name, folder: f.folder, size: f.data.length, type: TG().TYPES[f.ext] || 'application/octet-stream', ref: 'sb:crm-files/' + fh + '.' + f.ext, sha: fh };
    try { await crmPut(fh + '.' + f.ext, f.data, it.type); items.push(it); } catch (e) { left++; }
  });
  const order = {}; z.files.forEach(function(f, i){ order[f.folder + '/' + f.name] = i; }); items.sort(function(a, b){ return order[a.folder + '/' + a.name] - order[b.folder + '/' + b.name]; });
  const out = { name: s(d.name), items: items, skipped: z.skipped, done: !left, at: now() };
  if (out.done) await writeRow(id, out); else out.more = true;
  return out;
}

/* ── the one list ── */
function linked(jobs, ref){
  return arr(jobs).filter(function(j){ if (!j || !s(j.id)) return false;
    if (ref.pid && s(j.crmProjectId)) return s(j.crmProjectId) === ref.pid;
    if (ref.leadId && s(j.crmLeadId)) return s(j.crmLeadId) === ref.leadId;
    return !!(ref.inboxId && (s(j.leadId) === ref.inboxId || s(j.leadInbox && j.leadInbox.id) === ref.inboxId)); });
}
function dayOf(v){ v = s(v); if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v; const d = new Date(v); if (!v || isNaN(d)) return ''; return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); }   /* the Memphis day */
/* o: { pid, leadId, inboxId, docs: [own files of the project (at 'p') and the lead (at 'l')], loaded: { p, l }, recs: [CRM records, for the names], jobs, see(job), who, push, budget } */
async function planset(o){
  const T = Date.now() + (o.budget || BUDGET), by = s(o.who && o.who.email) || 'CRM documents', out = { ok: true, jobs: [], files: [], pushed: 0, told: 0, more: false, wait: 0, big: [] };
  const at = { p: s(o.pid), l: s(o.leadId) }, st = {};
  for (const w of ['p', 'l']) st[w] = at[w] ? await readRow(rowId(w, at[w])) : {};
  const by1 = {}, list = [], add = function(key, f){ let e = by1[key]; if (!e) { e = by1[key] = Object.assign({ key: key, own: {}, bid: [], staffOnly: false }, f); list.push(e); } return e; };
  /* the project's / lead's own files (a ZIP counts as what is in it) */
  const gone = { p: {}, l: {} }, mine = { p: {}, l: {} };
  for (const d of arr(o.docs).slice(0, 1500)) {
    const w = d.at === 'l' ? 'l' : 'p'; if (!at[w]) continue; const h = shaOf(d); if (!h) continue;
    if (d.deleted === true || d.archived === true) { gone[w][h] = 1; continue; }
    const k = kindOf(isZip(d) ? Object.assign({}, d, { unzipped: true }) : d, w);   /* a ZIP whose name says nothing is looked into; one called "contract …" or filed under Contracts is not */
    if (isZip(d)) {
      if (k === 'no') continue;
      const z = await unpack(d, T); if (z.more) out.more = true; if (z.wait) out.wait++; if (z.big) out.big.push({ id: s(d.id), name: s(d.name), ref: s(d.ref || d.data), size: Number(d.size) || 0, at: w });
      z.items.forEach(function(it){ mine[w][it.sha] = 1; const e = add(it.sha, { sha: it.sha, name: it.name, size: it.size, type: it.type, folder: it.folder, ref: it.ref, zip: s(d.name) }); if (!e.own[w]) e.own[w] = { id: s(d.id), zip: true, day: dayOf(d.day) };
        const c = kindOf({ name: it.name, folder: it.folder, zip: d.name, cat: w === 'p' ? d.cat : '', fromLead: d.fromLead, unzipped: true }, w); if (!e.cls || c === 'plan') e.cls = c; });
      continue;
    }
    mine[w][h] = 1; if (k === 'no') { if (by1[h]) by1[h].cls = by1[h].cls === 'plan' ? 'unsure' : by1[h].cls; continue; }
    const e = add(h, { sha: h, name: s(d.name) || 'File', size: Number(d.size) || 0, type: s(d.type), folder: s(d.folder), ref: s(d.ref || d.data), zip: s(d.fromZip) }); e.own[w] = { id: s(d.id), day: dayOf(d.day) }; if (!e.cls || k === 'plan') e.cls = k;
  }
  /* the linked bid jobs' files */
  const jobs = linked(o.jobs, { pid: at.p, leadId: at.l, inboxId: s(o.inboxId) }), live = [];
  for (const j of jobs) {
    const items = await SP().plansOf(j.id), see = o.see ? await o.see(j) : true, jr = await readRow(rowId('j', j.id)), J = { id: s(j.id), title: s(j.title), gone: GONE.test(s(j.status)), draft: j.draft === true, job: j, items: items, row: jr, test: onJobTest(j, items) };
    out.jobs.push({ id: J.id, title: J.title, archived: J.gone, draft: J.draft }); if (!J.gone && !J.draft) live.push(J);
    BF().filesOf(j, items).forEach(function(x){ const f = x.f; if (!f || x.kind === 'link' || !s(f.fileRef)) return; const so = BF().staffOnly(f, x.kind); if (so && !see) return;
      const h = shaOf(f), p = h ? '' : PH().part(f.fileRef), hit = h ? (by1[h] ? h : (list.find(function(e){ return !e.sha && /^[0-9a-f]{16,63}$/.test(e.key) && h.indexOf(e.key) === 0; }) || {}).key || h) : p ? (list.find(function(e){ return e.sha && e.sha.indexOf(p) === 0; }) || {}).key || p : (list.find(function(e){ return low(e.name) === low(f.name) && e.size === (Number(f.size) || 0); }) || {}).key || nameKey(f);
      const e = add(hit, { sha: h, name: s(f.name), size: Number(f.size) || 0, type: s(f.type), folder: x.kind === 'addendum' ? 'Addenda' : x.kind === 'scope' ? s(f.folder) || (/ · /.test(x.where) ? 'Scope / ' + x.where.split(' · ')[1] : 'Scope') : s(f.category), zip: s(f.from), addedAt: s(f.at) });
      if (so) e.staffOnly = true; if (!e.bid.some(function(b){ return b.jobId === J.id; })) e.bid.push({ jobId: J.id, fileRef: s(f.fileRef) }); });
  }
  /* what the project / lead has not got any more (seen here before, deleted since) stays away; a person's 🙈 too */
  for (const w of ['p', 'l']) { if (!at[w]) continue; const S = st[w], had0 = S.had || {}, had = Object.assign({}, had0); Object.keys(mine[w]).forEach(function(h){ had[h] = 1; }); Object.keys(gone[w]).forEach(function(h){ had[h] = 1; });
    list.forEach(function(e){ const off = !!offHit(S.off, e.sha, e) || (!!e.sha && !e.own[w] && !!had[e.sha] && !!(o.loaded && o.loaded[w]) && !(S.show && S.show[e.sha])); if (off) { e.off = e.off || {}; e.off[w] = true; } });
    if (o.push !== false && Object.keys(had).length !== Object.keys(had0).length) await editRow(rowId(w, at[w]), function(d){ d.had = Object.assign(d.had || {}, had); }, by); }
  /* the project's / lead's plans → the bid job */
  for (const J of live) {
    const todo = [], src = J.row.src || {}, posted = dayOf(J.job.lastPostedAt || J.job.postedAt || J.job.publishedAt || J.job.createdAt);
    list.forEach(function(e){
      const w = e.own.p ? 'p' : e.own.l ? 'l' : ''; if (!w || !e.ref || e.bid.some(function(b){ return b.jobId === J.id; }) || J.test(e.sha, e)) return;
      const okd = ['p', 'l'].map(function(x){ return st[x].ok && st[x].ok[e.sha]; }).filter(Boolean)[0], off = offHit(J.row.off, e.sha, e);
      if (e.cls !== 'plan' && !okd) return;
      const here = ['p', 'l'].filter(function(x){ return e.own[x]; }), known = here.some(function(x){ return src[x + ':' + at[x]] || (e.own[x].day && posted && e.own[x].day >= posted); });
      const before = arr(J.job.crmFileRefs).indexOf(e.ref) > -1;   /* shared once and not there now: a person took it off */
      if (off && !(okd && s(okd.at) > s(off.at))) { e.left = true; return; }
      if ((before || !known || (e.off && here.some(function(x){ return e.off[x]; }))) && !okd) { e.left = true; return; }
      todo.push({ e: e, okd: !!okd });
    });
    if (o.push === false || !todo.length) { if (todo.length) out.todo = (out.todo || 0) + todo.length; continue; }
    const added = [], toScope = [];
    await pool(todo, 4, async function(t){
      const e = t.e; if (Date.now() > T) { out.more = true; return; }
      try {
        const ext = (/\.([a-z0-9]{2,5})$/i.exec(e.name) || /\.([a-z0-9]{2,5})$/i.exec(e.ref) || [])[1] || '', sniff = e.size > 0 && e.size <= 50 * MB; let buf = null, text = '';
        if (sniff) { buf = await crmGet(e.ref.replace(/^sb:crm-files\//, '')); if (!buf) { out.wait++; return; } text = buf.length <= 20 * MB && /^(pdf|docx|xlsx|xlsm|pptx|txt|csv|rtf)$/i.test(ext) ? TG().text(buf, low(ext)) : ''; }
        if (!t.okd && textNeg(text)) { e.cls = 'unsure'; return; }   /* money / contract words inside: a person decides */
        const nm = cleanName(e.name, o.recs), g = TG().guess((e.folder ? e.folder + '/' : '') + nm, text), folder = cleanName(e.folder, o.recs).slice(0, 160);
        let f; if (buf) { const PDL = require('./plandl.js'), n2 = PDL.fixName(nm, e.ref, e.type), ty = PDL.fixType(e.type, n2, e.ref), dest = 'staff/lead-inbox/' + e.sha.slice(0, 24) + '-' + (n2.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^[._]+/, '').slice(-80) || 'file'); await SP().storagePut(dest, buf, ty); f = { name: n2, size: buf.length, type: ty, fileRef: dest }; }
        else { f = await require('../bid-inbox.js')._lib.portalApi()._copyFile({ ref: e.ref, name: nm, type: e.type, size: e.size, hash: e.sha, kind: 'plans' }); if (!f || !f.fileRef) { out.wait++; return; } }
        const it = { name: f.name, size: f.size, type: f.type, fileRef: f.fileRef, category: folder || (g.kind === 'specs' ? 'Specs' : 'Plans'), kind: g.kind, trades: g.trades, sha: e.sha, from: e.zip ? cleanName(e.zip, o.recs) : '', fromLead: true, src: e.own.p ? 'project' : 'lead', at: now(), by: by };
        if (g.kind === 'scope' && g.trades.length) toScope.push(it); else { if (g.kind === 'scope') it.category = 'Scope — all subs'; added.push(it); }
        t.it = it;
      } catch (x) { out.wait++; }
    });
    if (added.length || toScope.length) {
      const jn = await SP().getRow('jobs', J.id), test = onJobTest((jn && jn.data) || J.job, await SP().plansOf(J.id)), fresh = function(x){ return !test(x.sha, x); };   /* another computer put it there meanwhile */
      const a2 = added.filter(fresh), s2 = toScope.filter(fresh);
      if (a2.length || s2.length) { out.told += await SP().planItemsAdd({ email: by }, J.id, a2, s2); out.pushed += a2.length + s2.length; await clearOff(J.id, a2.concat(s2)); }
      todo.forEach(function(t){ if (t.it) t.e.bid.push({ jobId: J.id, fileRef: t.it.fileRef }); });
    }
  }
  out.live = live.length;
  out.files = list.map(function(e){ return { key: e.key, sha: e.sha || '', name: e.name, size: e.size, type: e.type, folder: e.folder || '', ref: e.ref || '', zip: e.zip || '', bid: e.bid, own: { p: e.own.p ? (e.own.p.zip ? 'zip' : 'file') : '', l: e.own.l ? (e.own.l.zip ? 'zip' : 'file') : '' }, cls: e.cls || 'plan', staffOnly: e.staffOnly || undefined, left: e.left || undefined, off: e.off }; });
  return out;
}
/* one tap: put → the bid job (over an earlier "taken off") · hide / show → on this project / lead only */
async function act(o, b){
  const key = s(b.key), w = b.at === 'l' ? 'l' : 'p', id = w === 'l' ? s(o.leadId) : s(o.pid); if (!key || !id) return;
  await editRow(rowId(w, id), function(d){
    if (b.do === 'put') { d.ok = d.ok || {}; d.ok[key] = { at: now(), by: s(o.who && o.who.email) }; if (d.off) delete d.off[key]; }
    if (b.do === 'hide') { d.off = d.off || {}; d.off[key] = { name: s(b.name).slice(0, 200), at: now(), by: s(o.who && o.who.email) }; if (d.show) delete d.show[key]; }
    if (b.do === 'show') { if (d.off) delete d.off[key]; d.show = d.show || {}; d.show[key] = 1; }
  }, s(o.who && o.who.email));
}

/* ── the server's own look (oneplan-scheduled.js): files added to a lead / project on a page that had no time to say so ── */
const DOCF = ['id', 'ref', 'data', 'hash', 'sha', 'name', 'fileName', 'type', 'size', 'cat', 'category', 'kind', 'label', 'folder', 'fromZip', 'deleted', 'archived', 'internal', 'vis', 'subId', 'subInvId', 'invId', 'estimateId', 'editOf', 'unsorted', 'fromLead'];
function slim(d, at){ const o = { at: at }; DOCF.forEach(function(k){ if (d[k] !== undefined && !(k === 'data' && !/^sb:/.test(s(d.data)))) o[k] = d[k]; }); o.day = s(d.createdAt || d.addedAt || d.at || d.uploaded || d.date || d.uploadedAt); return o; }
function docsFor(data, pid, lead){ return arr(data.projectDocs).filter(function(d){ return pid && s(d.pid) === pid; }).map(function(d){ return slim(d, 'p'); }).concat(arr(lead && lead.docs).concat(arr(lead && lead.files)).map(function(d){ return slim(d, 'l'); })); }
async function sweep(o){
  o = o || {}; const T = Date.now() + (o.budget || 22000), hub = SP(), data = await hub.kvRead(['projects', 'leads', 'projectDocs']), jobs = (await hub.listRows([hub.eq('collection', 'jobs')])).map(function(r){ return r.data || {}; }), res = { looked: 0, pushed: 0 }, seen = {};
  for (const j of jobs) {
    if (Date.now() > T) { res.more = true; break; }
    if (GONE.test(s(j.status)) || j.draft === true || !(s(j.crmProjectId) || s(j.crmLeadId))) continue;
    let p = arr(data.projects).find(function(x){ return s(j.crmProjectId) && s(x.id) === s(j.crmProjectId); }) || null; const lead = arr(data.leads).find(function(x){ return s(x.id) === (s(j.crmLeadId) || s(p && p.leadId)); }) || null;
    if (!p && lead && s(lead.pid)) p = arr(data.projects).find(function(x){ return s(x.id) === s(lead.pid); }) || null;
    const pid = s(p && p.id), leadId = s(lead && lead.id), k = pid + '|' + leadId; if (seen[k]) continue; seen[k] = 1;
    const docs = docsFor(data, pid, lead); if (!docs.length) continue;
    const sig = crypto.createHash('sha1').update(JSON.stringify(docs.map(function(d){ return [shaOf(d), d.name, d.cat, d.deleted]; })) + s(j.crmProjectId) + s(j.crmLeadId)).digest('hex'), id = rowId('j', j.id), row = await readRow(id); if (row.sig === sig) continue;
    res.looked++;
    const r = await planset({ pid: pid, leadId: leadId, inboxId: s(lead && lead.inboxId), docs: docs, loaded: { p: true, l: true }, recs: [p, lead].filter(Boolean), jobs: jobs, who: { email: 'CRM documents' }, budget: Math.max(3000, T - Date.now()) });
    res.pushed += r.pushed; if (!r.more && !r.wait) await editRow(id, function(d){ d.sig = sig; }, 'plans', s(j.id));
  }
  return res;
}
module.exports = { kindOf, textNeg, cleanName, shaOf, onJobTest, markOff, clearOff, listChanged, fromSource, planset, act, sweep, unpack, docsFor, slim, linked, readRow, rowId };
