/* ============================================================================
   GrayCo — TEXT-IN ESTIMATES FROM STAFF (patch ESTFLOW).   netlify/functions/_lib/esttext.js

   Owner 12/4: "all estimates have to go through the CRM … The PMs can do things by text or themselves, but it has to be in
   here first so we can update portals." + "all PMs should have the same stuff."

   A PM / estimator / office / admin texts the GrayCo number from the cell on their CRM record, e.g.
       "Sample St re-roof 23 squares at 420 a square, drip edge 350, haul away 450"
       "est PO-2001: gutters 180 lf at 9, downspouts ?"
   → the job is found by its PO, street address (number + street, or the street name alone), customer or job name — exactly one
     job, never a guess; the lines are read as written (quantity, unit, price) — a line with no price stays UNPRICED (❓), no
     labor, cost or price is ever made up; a DRAFT estimate is written on that job (gc_kv "estimates", a union the CRM merges like
     any other record), credited to the person who texted it, held from the proposal maker (estinHold) until a person opens it in
     the 📐 Estimate Builder and saves it; the job's customer-portal link is made if it has none (the link only — nothing is
     sent); the texter gets ONE reply with the link to review it in the CRM.
   Nothing reaches the customer from here: no portal paper, no e-mail, no text. Send / finish in the CRM does that.

   Who: staff cells only (missed-call.js asks smsalert.staffInbound first; a number that is not a staff cell never gets here),
   and of those only the roles PM, estimator, office, admin / owner (by role — never by name).
   Pure helpers (tests): looks(text), parse(text, data) → { job, lines, total, unpriced } | { why }, build(...), replyText(...).
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function r2(n){ return Math.round((Number(n) || 0) * 100) / 100; }
function money(n){ return '$' + r2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }

const ROLES = ['owner', 'admin', 'office', 'pm', 'estimator'];
const PREFIX = /^\s*(?:est(?:imate)?|bid|quote)\b\s*[:.\-–—]?\s*/i;
const UNIT = '(squares?|sqs?|sq\\.?\\s*ft|sq|sf|square\\s+feet|lf|ln\\.?\\s*ft|linear\\s+(?:feet|ft)|feet|ft|each|ea|pcs?|pieces?|rooms?|hours?|hrs?|days?|gallons?|gal|bundles?|rolls?|sheets?|windows?|doors?|units?)';
const NUM = '(\\d[\\d,]*(?:\\.\\d+)?)';
const SUFFIX = { street: 'st', st: 'st', avenue: 'ave', ave: 'ave', av: 'ave', road: 'rd', rd: 'rd', drive: 'dr', dr: 'dr', lane: 'ln', ln: 'ln', court: 'ct', ct: 'ct', cove: 'cv', cv: 'cv',
  boulevard: 'blvd', blvd: 'blvd', place: 'pl', pl: 'pl', way: 'way', circle: 'cir', cir: 'cir', parkway: 'pkwy', pkwy: 'pkwy', highway: 'hwy', hwy: 'hwy', trail: 'trl', trl: 'trl', terrace: 'ter', ter: 'ter' };
function norm(v){ return low(v).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').map(w => SUFFIX[w] || w).join(' '); }
function num(v){ const n = parseFloat(s(v).replace(/,/g, '')); return isFinite(n) ? n : NaN; }
function unitOf(u){
  u = low(u).replace(/\./g, '').replace(/\s+/g, ' ');
  if (/^(squares?|sqs?|sq)$/.test(u)) return 'sq';
  if (/^(sq ft|sf|square feet)$/.test(u)) return 'sf';
  if (/^(lf|ln ft|linear feet|linear ft|feet|ft)$/.test(u)) return 'lf';
  if (/^(each|ea|pcs?|pieces?|units?)$/.test(u)) return 'ea';
  if (/^(hours?|hrs?)$/.test(u)) return 'hr';
  return u.replace(/s$/, '');
}

/* a text that looks like an estimate: the "est" word first, or a priced line ("23 squares at 420", "drip edge 350") */
function looks(text){
  const t = s(text); if (!t || t.length > 1200) return false;
  if (PREFIX.test(t)) return true;
  const segs = t.split(/[,;\n]+/).map(s).filter(Boolean);
  const unitPriced = new RegExp('\\b' + NUM + '\\s*' + UNIT + '\\s*(?:at|@|x|for)\\s*\\$?\\s*' + NUM, 'i');
  if (segs.some(x => unitPriced.test(x))) return true;
  return segs.filter(x => /[a-z]{3,}.*?\s\$?\d[\d,]*(?:\.\d+)?\s*$/i.test(x)).length >= 2;
}

/* ── the job: exactly one, never a guess ── */
function liveJobs(data){
  const del = arr(data.gc_deleted_projects).map(x => s(x.id)).concat(Array.isArray(data.gc_deleted_projects) ? data.gc_deleted_projects.filter(x => typeof x === 'string') : []);
  return arr(data.projects).filter(j => j.id && j.deleted !== true && j.archived !== true && del.indexOf(s(j.id)) < 0 && !/^(closed|cancel|lost|void)/i.test(s(j.status)));
}
function streetOf(addr){
  const first = s(addr).split(',')[0];
  const w = norm(first).split(' ').filter(Boolean); if (!w.length) return null;
  const numb = /^\d+[a-z]?$/.test(w[0]) ? w.shift() : '';
  if (!w.length) return null;
  const suf = SUFFIX[w[w.length - 1]] ? w[w.length - 1] : '';
  const name = (suf ? w.slice(0, -1) : w).join(' ');
  return name ? { num: numb, name, suf } : null;
}
function rxWords(words){ return words.split(' ').map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s.,]+'); }
function sufRx(suf){ const alts = Object.keys(SUFFIX).filter(k => SUFFIX[k] === suf); return '(?:' + alts.join('|') + ')\\.?'; }
function findJob(text, data){
  const tx = ' ' + norm(text) + ' ', jobs = liveJobs(data), hits = [];
  jobs.forEach(j => {
    let best = null; const add = (score, rx, by) => { if (!best || score > best.score) best = { job: j, score, rx, by }; };
    [j.autoPO, j.po, j.poNumber].map(s).filter(x => x.length >= 3).forEach(po => { if (tx.indexOf(' ' + norm(po) + ' ') >= 0) add(100, new RegExp('#?\\b' + po.split(/[\s-]+/).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s-]*') + '\\b', 'i'), 'PO'); });
    const st = streetOf(j.address || j.jobAddress);
    if (st && st.name.length >= 3) {
      if (st.num && tx.indexOf(' ' + st.num + ' ' + st.name + ' ') >= 0) add(90, new RegExp('\\b' + st.num + '\\s+' + rxWords(st.name) + (st.suf ? '(?:\\s+' + sufRx(st.suf) + ')?' : ''), 'i'), 'address');
      else if (st.suf && tx.indexOf(' ' + st.name + ' ' + st.suf + ' ') >= 0) add(70, new RegExp('(?:\\b\\d+\\s+)?\\b' + rxWords(st.name) + '\\s+' + sufRx(st.suf) + '(?=\\W|$)', 'i'), 'street');
    }
    const cl = norm(j.client || j.customer || j.clientName);
    if (cl.length >= 4 && tx.indexOf(' ' + cl + ' ') >= 0) add(50, new RegExp('\\b' + rxWords(cl) + '\\b', 'i'), 'customer');
    const nm = norm(j.name);
    if (nm.length >= 5 && tx.indexOf(' ' + nm + ' ') >= 0) add(40, new RegExp('\\b' + rxWords(nm) + '\\b', 'i'), 'job name');
    if (best) hits.push(best);
  });
  if (!hits.length) return null;
  const top = Math.max.apply(null, hits.map(h => h.score)), at = hits.filter(h => h.score === top);
  if (at.length > 1) return { many: at.length };
  return at[0];
}

/* ── the lines, as written ── */
function line(seg){
  const t = s(seg).replace(/\s+/g, ' ').replace(/^(and|plus|\+)\s+/i, '');
  if (!t) return null;
  const qm = /\?\s*$/.test(t), base = t.replace(/\s*\?+\s*$/, '');
  /* "re-roof 23 squares at 420 a square" · "2 windows for 900" */
  let m = new RegExp('^(.*?)\\s*' + NUM + '\\s*' + UNIT + '?\\s*(at|@|x|for)\\s*\\$?\\s*' + NUM + '(?:\\s*(?:a|an|per|/|each|ea)\\s*[a-z.]*)?\\s*$', 'i').exec(base);
  if (m && (m[1] || m[3])) {
    const qty = num(m[2]), p = num(m[5]), total = /for/i.test(m[4]);
    if (qty > 0 && p >= 0) {
      const unit = m[3] ? unitOf(m[3]) : 'ea', desc = s(m[1]).replace(/[\s:\-–—]+$/, '') || s(m[3]);
      const charge = total ? r2(p) : r2(qty * p);
      return { desc, qty, unit, unitPrice: total ? r2(p / qty) : r2(p), charge, priced: true, raw: t };
    }
  }
  /* "drip edge 350" · "haul away $450" · "permit: 125" */
  m = /^(.*?[a-z].*?)\s*(?:[:=\-–—@]|\bat\b|\bfor\b)?\s*\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(?:dollars)?$/i.exec(base);
  if (m && !qm && !new RegExp(UNIT + '\\s*$', 'i').test(s(m[1]))) {
    const p = num(m[2]); if (p >= 0) return { desc: s(m[1]).replace(/[\s:\-–—]+$/, ''), qty: 1, unit: 'ea', unitPrice: r2(p), charge: r2(p), priced: true, raw: t };
  }
  /* "23 squares" · "gutters 180 lf" — a quantity, no price */
  m = new RegExp('^(.*?)\\s*' + NUM + '\\s*' + UNIT + '\\s*(.*)$', 'i').exec(base);
  if (m) return { desc: [s(m[1]), s(m[4])].filter(Boolean).join(' ') || s(m[3]), qty: num(m[2]) || 1, unit: unitOf(m[3]), unitPrice: null, charge: null, priced: false, raw: t };
  return { desc: base, qty: 1, unit: 'ea', unitPrice: null, charge: null, priced: false, raw: t };
}
function parse(text, data){
  const t0 = s(text), explicit = PREFIX.test(t0), t = t0.replace(PREFIX, '');
  const f = findJob(t, data);
  if (!f) return { why: 'no job', explicit };
  if (f.many) return { why: 'many', many: f.many, explicit };
  const rest = t.replace(f.rx, ' ').replace(/^[\s:.,;\-–—]+/, '').trim();
  const lines = rest.split(/[,;\n]+/).map(line).filter(x => x && s(x.desc));
  if (!lines.length) return { why: 'no lines', job: f.job, explicit };
  const total = r2(lines.filter(x => x.priced).reduce((a, x) => a + x.charge, 0));
  return { job: f.job, by: f.by, lines, total, unpriced: lines.filter(x => !x.priced).length, explicit };
}

/* ── the draft estimate (the CRM's estimate shape; nothing made up) ── */
function build(o){
  const j = o.job, at = o.at, who = o.who;
  const lines = o.lines.map((x, i) => ({ id: 'L' + (i + 1), cat: '', desc: (x.priced ? '' : '❓ ') + x.desc, qty: x.qty, unit: x.unit, unitPrice: x.unitPrice, charge: x.priced ? x.charge : 0, cost: x.priced ? x.unitPrice : 0, mult: '1', type: 'sub', priceIsSell: true,   /* the PM's price as-is: the builder's markup is 1.0 unless they change it */
    unpriced: !x.priced || undefined, textIn: true }));
  const first = clip(o.lines[0].desc, 40);
  return { id: o.id, pid: s(j.id), projectId: s(j.id), autoPO: s(j.autoPO || j.po || j.poNumber), name: clip((first ? first.charAt(0).toUpperCase() + first.slice(1) : 'Estimate') + ' — ' + s(j.name || j.address), 90),
    client: s(j.client), address: s(j.address), lines, totalCharge: o.total, status: 'draft', estinHold: true, needsPrices: o.unpriced > 0 || undefined,
    source: 'text-in', textIn: { at, by: s(who.name), byEmail: low(who.email), text: clip(o.text, 600), lines: o.lines.length, unpriced: o.unpriced },
    estimator: s(who.name), estimatorEmail: low(who.email), by: s(who.name), createdBy: s(who.name),
    date: at.slice(0, 10), created: at.slice(0, 10), createdAt: at, savedAt: at, updatedAt: at };
}
function replyText(est, job, link){
  const po = s(job.autoPO || job.po || job.poNumber), n = est.lines.length, q = est.lines.filter(x => x.unpriced).length;
  return clip('GrayCo: draft estimate saved on ' + (po ? po + ' ' : '') + clip(job.name || job.address, 30) + ' — ' + n + ' line' + (n === 1 ? '' : 's') + ', ' + money(est.totalCharge) +
    (q ? ' (' + q + ' ❓ no price yet)' : '') + '. Review and send it in the CRM: ' + link + ' — nothing goes to the customer until you send it.', 320);
}
function askText(r){
  if (r.why === 'many') return 'GrayCo: that matches ' + r.many + ' jobs — start with the PO or the street number and name (e.g. "est 12 Sample St …"). Nothing saved.';
  if (r.why === 'no lines') return 'GrayCo: found the job, but no lines to add — e.g. "' + clip(r.job && r.job.address || 'Sample St', 30) + ' re-roof 23 squares at 420, drip edge 350". Nothing saved.';
  return 'GrayCo: no job found for that estimate — start with the PO or the street address (e.g. "est 12 Sample St re-roof 23 squares at 420"). Nothing saved.';
}

/* the whole step. deps = { jobs(), save(est) → bool, portalLink(pid), send(text), site, now } ; who = { email, name, role } */
async function handle(o, deps){
  const body = s(o.body), who = o.who || {};
  if (!looks(body)) return null;
  const explicit = PREFIX.test(body);
  if (o.replyOpen && !explicit) return null;   /* a reply to a customer within 30 min of an alert goes to that customer as before */
  if (ROLES.indexOf(s(who.role)) < 0) {
    if (!explicit) return null;
    try { await deps.send('GrayCo: estimates by text are for PMs, estimators and the office. Nothing saved.'); } catch (e) {}
    return { handled: true, staff: low(who.email), estText: 'not allowed (role)' };
  }
  let data = {}; try { data = await deps.jobs(); } catch (e) { return null; }
  const r = parse(body, data);
  if (!r.job || r.why) {
    if (!explicit && r.why !== 'no lines') return null;   /* not clearly an estimate for a job: the normal staff path goes on */
    try { await deps.send(askText(r)); } catch (e) {}
    return { handled: true, staff: low(who.email), estText: r.why };
  }
  const at = new Date(deps.now ? deps.now() : Date.now()).toISOString();
  const id = 'EST-T' + require('crypto').createHash('sha256').update(s(o.sid) || (s(o.phone) + '|' + body + '|' + at.slice(0, 16))).digest('hex').slice(0, 12).toUpperCase();
  const est = build({ id, job: r.job, lines: r.lines, total: r.total, unpriced: r.unpriced, text: body, at, who });
  let ok = false; try { ok = await deps.save(est); } catch (e) { ok = false; }
  if (!ok) { try { await deps.send('GrayCo: could not save the estimate just now — try again in a minute or add it in the CRM. Nothing sent.'); } catch (e) {} return { handled: true, staff: low(who.email), estText: 'failed' }; }
  let portal = ''; try { portal = s(await deps.portalLink(s(r.job.id))); } catch (e) { portal = ''; }   /* the job is in the customer's portal (link only — nothing sent) */
  const link = s(deps.site).replace(/^https?:\/\//, '').replace(/\/$/, '') + '/?estreview=' + encodeURIComponent(id);
  try { await deps.send(replyText(est, r.job, link)); } catch (e) {}
  return { handled: true, staff: low(who.email), estText: 'draft', estId: id, pid: s(r.job.id), po: est.autoPO, lines: est.lines.length, unpriced: r.unpriced, total: est.totalCharge, portal: !!portal };
}
module.exports = { looks, parse, line, findJob, build, replyText, askText, handle, ROLES, PREFIX };
