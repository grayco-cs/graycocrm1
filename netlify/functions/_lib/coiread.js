/* ============================================================================
   GrayCo — A SUB'S INSURANCE PAPER, READ THE MOMENT IT IS PICKED.   netlify/functions/_lib/coiread.js   (patch COIREAD)

   Owner 12/9 (a new sub on the bid site picked "📎 Upload" for his general liability certificate, chose "TRIPLE G.pdf", and "Request
   Access" said "Add the expiration date for: GL"): "What's that mean, shouldn't it read his pdf. Workman's comp takes workman's comp
   exemption papers too if that's what it is."

   read({ buf, mime, name, want }) — want: 'gl' | 'wc' | 'wcx' | 'lic' (the row the file was picked on; patch TRADELIC: 'lic' = a
     state contractor license — its number, classification, state and expiration date) → {
     kind: 'coi' | 'wc_exempt' | 'other' | 'unreadable', via: 'text' | 'ai' | '',
     insuredName, policies: [{ kind: 'gl'|'wc'|'auto'|'umbrella'|'other', insurer, policyNumber, effective, expires,
                               eachOcc, aggregate, wcEach, csl }],
     exempt: { kind: 'tn_csp'|'sole_prop'|'non_coverage'|'exempt', state, number, holder, effective, expires } | null,
     dropped: [what the reader said that is NOT printed on the paper — never used], why }
   1. a PDF with words: its own text (pdftext.js — no outside service) — an ACORD 25 certificate (every coverage line: GL, auto,
      umbrella, workers' comp — one certificate often holds several) or a state workers' comp exemption (Tennessee Construction
      Services Provider, Arkansas / Mississippi, a sole-proprietor exemption);
   2. a scan / a phone photo, or words the text reader could not place: the existing AI reader (_lib/ai.js — ANTHROPIC_API_KEY, the
      same call sub-doc-read.js makes for the CRM's "📄 Drop COI / W-9");
   NEVER A MADE-UP DATE: a date is only kept when it is printed on the paper — the text reader takes labelled dates and an ACORD
   row's two dates (effective, then expiration; the second must be later); a date the AI gives for a PDF with words must be in those
   words (else it is dropped and the sub is asked to type it).
   Nothing is stored here and nothing about anyone else is looked up: the answer is about the file that was sent, only.
   sign(read, meta) / verify(read) — the answer carries a seal (HMAC with the server's key), so when the sub's papers are saved the
   server can tell "read automatically" (the seal holds) from "typed by the sub".
   stamp(item) — a paper being saved (subdocs / signup-papers): the read kept on it, cleaned, with docRead.auto (seal ok) and
   expFrom 'read' | 'typed' | '' for its expiration date.
   forCrm(item) — the short form the CRM's sub record keeps on the file ("read automatically" / "typed by sub").
   ========================================================================== */
'use strict';
const crypto = require('crypto');

function s(v){ return v == null ? '' : String(v).trim(); }
function clip(v, n){ const t = s(v).replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) && v > 0 ? Math.round(v) : null; const x = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(x) && x > 0 ? Math.round(x) : null; }
function AI(){ return require('./ai.js'); }   /* looked up at call time (tests replace it) */
function PT(){ return require('./pdftext.js'); }

/* ── dates: only what is printed ── */
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
function ymd(y, m, d){
  y = +y; m = +m; d = +d; if (y < 100) y += 2000;
  if (!(y >= 2000 && y <= 2099 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return '';
  const t = new Date(Date.UTC(y, m - 1, d)); if (t.getUTCMonth() !== m - 1) return '';
  return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}
const DATE_RX = /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})\b|\b(\d{4})-(\d{2})-(\d{2})\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b|\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?,?\s+(\d{4})\b/gi;
function datesIn(t){
  const out = []; let m; const rx = new RegExp(DATE_RX.source, 'gi');
  while ((m = rx.exec(s(t)))) {
    let v = '';
    if (m[1]) v = ymd(m[3], m[1], m[2]);
    else if (m[4]) v = ymd(m[4], m[5], m[6]);
    else if (m[7]) v = ymd(m[9], MON[m[7].toLowerCase()], m[8]);
    else if (m[10]) v = ymd(m[12], MON[m[11].toLowerCase()], m[10]);
    if (v) out.push({ v: v, at: m.index, end: m.index + m[0].length });
  }
  return out;
}
function oneDate(t){ const d = datesIn(t); return d.length ? d[0].v : ''; }
function okYmd(v){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s(v)); return m ? ymd(m[1], m[2], m[3]) : ''; }
/* a date written after its label ("Expiration Date: 03/14/2027") — within a short reach, never across another label */
function labelled(t, labelRx, reach){
  const rx = new RegExp(labelRx.source, 'gi'); let m;
  while ((m = rx.exec(s(t)))) {
    const after = s(t).slice(m.index + m[0].length, m.index + m[0].length + (reach || 48));
    const cut = after.search(/\b(effective|issued?|expir\w*|expires|valid|date of)\b/i);
    const d = datesIn(cut > 0 ? after.slice(0, cut) : after); if (d.length) return d[0].v;
  }
  return '';
}

/* ── an ACORD 25 certificate, from its words ── */
const KINDS = [
  { k: 'gl', rx: /commercial general liability|general liability/i },
  { k: 'auto', rx: /automobile liability|auto(?:mobile)? liab/i },
  { k: 'umbrella', rx: /umbrella liab|excess liab/i },
  { k: 'wc', rx: /workers'?\s*compensation|worker'?s'?\s*comp\b|workers'?\s*comp\b/i }
];
const STOP = /description of operations|certificate holder|cancellation|authorized representative/i;
function isAcord(t){ return /certificate of (liability )?insurance/i.test(t) || /\bACORD\s*25\b/i.test(t); }
function insurers(t){
  const map = {}; const rx = /INSURER\s+([A-F])\s*:\s*([^\n]*)/gi; let m;
  while ((m = rx.exec(t))) { const nm = clip(m[2].replace(/\b\d{5}\b\s*$/, '').replace(/NAIC\s*#?\s*\d*/i, ''), 100); if (nm && !/^insurer/i.test(nm)) map[m[1].toUpperCase()] = nm; }
  return map;
}
function insuredOf(t){
  const lines = t.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*INSURED\b\s*:?\s*(.*)$/i.exec(lines[i]); if (!m) continue;
    const v = s(m[1]); if (v && !/^insurer/i.test(v)) return clip(v, 120);
    const nx = s(lines[i + 1]); if (nx && !/^insurer/i.test(nx)) return clip(nx, 120);
  }
  return '';
}
function moneyAfter(seg, rx){ const m = new RegExp(rx.source + '[^$\\d\\n]{0,24}\\$?\\s*([\\d,]{4,})', 'i').exec(seg); return m ? num(m[1]) : null; }
function acordPolicies(t){
  const ins = insurers(t), letters = Object.keys(ins);
  let base = t; const cov = /\bCOVERAGES\b/.exec(t); if (cov) base = t.slice(cov.index);
  const stop = base.search(STOP); if (stop > 0) base = base.slice(0, stop);
  const hits = KINDS.map(function(K){ const m = K.rx.exec(base); return m ? { k: K.k, at: m.index } : null; }).filter(Boolean).sort(function(a, b){ return a.at - b.at; });
  return hits.map(function(h, i){
    const seg = base.slice(h.at, i + 1 < hits.length ? hits[i + 1].at : base.length);
    const ds = datesIn(seg);
    const p = { kind: h.k, insurer: '', policyNumber: '', effective: '', expires: '' };
    if (ds.length >= 2 && ds[1].v > ds[0].v) { p.effective = ds[0].v; p.expires = ds[1].v; }
    const before = ds.length ? seg.slice(0, ds[0].at) : seg;
    const toks = before.match(/\b(?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{5,24}\b/g) || [];
    const pn = toks.filter(function(x){ return !/^ACORD/i.test(x); }).pop(); if (pn) p.policyNumber = pn;
    /* the INSR LTR: the letter before the coverage name on its row (or alone on the line above) */
    const ls = base.lastIndexOf('\n', h.at - 1) + 1, pre = base.slice(ls, h.at), prevLine = base.slice(base.lastIndexOf('\n', Math.max(0, ls - 2)) + 1, Math.max(0, ls - 1));
    const lm = /(?:^|\s)([A-F])\s*$/.exec(pre) || /^\s*([A-F])\s/.exec(pre) || /^\s*([A-F])\s*$/.exec(prevLine);
    const L = lm && ins[lm[1]] ? lm[1] : (letters.length === 1 ? letters[0] : '');
    if (L && ins[L]) p.insurer = ins[L];
    if (h.k === 'gl') { p.eachOcc = moneyAfter(seg, /each occurrence/); p.aggregate = moneyAfter(seg, /general aggregate/); }
    if (h.k === 'auto') p.csl = moneyAfter(seg, /combined single limit/);
    if (h.k === 'umbrella') { p.eachOcc = moneyAfter(seg, /each occurrence/); p.aggregate = moneyAfter(seg, /aggregate/); }
    if (h.k === 'wc') p.wcEach = moneyAfter(seg, /e\.?\s*l\.?\s*each accident/);
    return p;
  }).filter(function(p){ return p.policyNumber || p.expires || p.insurer; });
}

/* ── a workers' comp exemption, from its words ── */
function isExemption(t){
  return !isAcord(t) && /(exemption|non-?coverage|exempt from)/i.test(t) && /(workers'?\s*comp|construction services provider|compensation commission|bureau of workers)/i.test(t);
}
function exemptOf(t){
  const state = /tennessee|\bTN\b/i.test(t) ? 'TN' : /arkansas|\bAR\b/.test(t) ? 'AR' : /mississippi|\bMS\b/.test(t) ? 'MS' : (/state of ([A-Z][a-z]+)/.exec(t) || [])[1] || '';
  const kind = /construction services provider/i.test(t) ? 'tn_csp' : /sole\s*proprietor/i.test(t) ? 'sole_prop' : /non-?coverage/i.test(t) ? 'non_coverage' : 'exempt';
  const nm = /(?:exemption|registration|certificate|cert\.?)\s*(?:no\.?|number|#)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{3,24})/i.exec(t);
  const hm = /(?:issued to|name of (?:exempt )?(?:person|individual|applicant|owner)|exempt (?:person|individual)|business name|name)\s*:\s*([^\n]+)/i.exec(t);
  return { kind: kind, state: clip(state, 2).toUpperCase(), number: nm ? clip(nm[1], 40) : '', holder: hm ? clip(hm[1], 120) : '',
    effective: labelled(t, /\b(?:effective|issued?|issue)\s*(?:date|on)?\s*:?/), expires: labelled(t, /\b(?:expiration|expiry|expires|exp\.|valid (?:through|until|thru))\s*(?:date|on)?\s*:?/) };
}

/* ── patch TRADELIC: a state contractor license (electrical / mechanical / plumbing / contractor board card or certificate), from its words ── */
function isLicense(t){
  return !isAcord(t) && !isExemption(t) && /\blicen[cs]e/i.test(t) && /(contractor|licensing board|board for licensing|electric|plumb|mechanical|hvac|heating|state board|commerce and insurance|department of|commission)/i.test(t);
}
function licenseOf(t){
  const st = [['TN', /tennessee/i, /\bTN\b/], ['AR', /arkansas/i, /\bAR\b/], ['MS', /mississippi/i, /\bMS\b/], ['AL', /alabama/i, /\bAL\b/], ['KY', /kentucky/i, /\bKY\b/], ['MO', /missouri/i, /\bMO\b/]].find(function(x){ return x[1].test(t) || x[2].test(t); });
  const state = st ? st[0] : '';
  const nm = /(?:license|licence|lic\.?|certificate|registration)\s*(?:no\.?|number|num\.?|#)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{2,24})/i.exec(t);
  const cls = []; if (/electric/i.test(t)) cls.push('electrical'); if (/mechanical|hvac|heating|air condition|refrigeration/i.test(t)) cls.push('hvac'); if (/plumb/i.test(t)) cls.push('plumbing');
  const hm = /(?:licensee|issued to|name of licensee|business name|company name)\s*:\s*([^\n]+)/i.exec(t);
  return { state: state, number: nm ? clip(nm[1], 40) : '', classes: cls, holder: hm ? clip(hm[1], 120) : '',
    effective: labelled(t, /\b(?:effective|issued?|issue)\s*(?:date|on)?\s*:?/), expires: labelled(t, /\b(?:expiration|expiry|expires|exp\.|valid (?:through|until|thru)|good through)\s*(?:date|on)?\s*:?/) };
}

/* ── the AI reader (scans, photos, words the text reader could not place) ── */
const TOOL = { name: 'read_insurance_paper', description: 'The fields of a subcontractor\'s certificate of insurance (ACORD 25) or a state workers\' compensation exemption certificate.',
  input_schema: { type: 'object', properties: {
    doc_type: { type: 'string', enum: ['coi', 'wc_exemption', 'license', 'other'] },
    insured_name: { type: 'string' },
    policies: { type: 'array', items: { type: 'object', properties: {
      kind: { type: 'string', enum: ['general_liability', 'workers_comp', 'auto', 'umbrella', 'other'] },
      insurer: { type: 'string' }, policy_number: { type: 'string' }, effective: { type: 'string', description: 'YYYY-MM-DD as printed, else empty' }, expires: { type: 'string', description: 'YYYY-MM-DD as printed, else empty' },
      each_occurrence: { type: ['number', 'null'] }, aggregate: { type: ['number', 'null'] }, wc_each_accident: { type: ['number', 'null'] }, combined_single_limit: { type: ['number', 'null'] } },
      required: ['kind'] } },
    exemption: { type: 'object', properties: {
      kind: { type: 'string', enum: ['tn_csp', 'sole_prop', 'non_coverage', 'exempt'] }, state: { type: 'string', description: 'two-letter state' },
      number: { type: 'string' }, holder: { type: 'string' }, effective: { type: 'string', description: 'YYYY-MM-DD as printed, else empty' }, expires: { type: 'string', description: 'YYYY-MM-DD as printed, else empty' } } },
    license: { type: 'object', properties: {   /* patch TRADELIC */
      state: { type: 'string', description: 'two-letter state' }, number: { type: 'string' }, holder: { type: 'string' },
      classes: { type: 'array', items: { type: 'string', enum: ['electrical', 'hvac', 'plumbing', 'general', 'other'] } },
      effective: { type: 'string', description: 'YYYY-MM-DD as printed, else empty' }, expires: { type: 'string', description: 'YYYY-MM-DD as printed, else empty' } } } },
    required: ['doc_type'] } };
const PROMPT = 'This file is a paper a subcontractor uploaded when signing up with a construction company: a certificate of liability insurance (usually ACORD 25), or a state workers\' compensation exemption (for example a Tennessee Construction Services Provider exemption, an Arkansas certificate of non-coverage, a Mississippi or sole-proprietor exemption). ' +
  'Call the read_insurance_paper tool once with exactly what is printed. NEVER guess: leave a field empty (or null) when it is not printed or you cannot read it — above all the dates. Dates as YYYY-MM-DD. Limits as plain numbers. ' +
  'For a certificate list every coverage line (general liability, automobile, umbrella / excess, workers compensation) with its insurer (from the INSURER A/B/C letters), policy number, effective and expiration dates and limits. ' +
  'For an exemption give its kind, state, exemption / registration number, the person or company it is issued to, and its effective and expiration dates. ' +
  'For a state contractor license (doc_type license) give its state, license number, the classifications printed (electrical, HVAC / mechanical, plumbing …), the licensee and its effective and expiration dates.';
const AIK = { general_liability: 'gl', workers_comp: 'wc', auto: 'auto', umbrella: 'umbrella', other: 'other' };
function fromAi(out){
  out = out && typeof out === 'object' ? out : {};
  const t = s(out.doc_type);
  const pol = arr(out.policies).filter(function(p){ return p && typeof p === 'object'; }).slice(0, 8).map(function(p){
    return { kind: AIK[s(p.kind)] || 'other', insurer: clip(p.insurer, 100), policyNumber: clip(p.policy_number, 60), effective: okYmd(p.effective), expires: okYmd(p.expires),
      eachOcc: num(p.each_occurrence), aggregate: num(p.aggregate), wcEach: num(p.wc_each_accident), csl: num(p.combined_single_limit) };
  });
  const x = out.exemption && typeof out.exemption === 'object' ? out.exemption : null;
  const ex = t === 'wc_exemption' && x ? { kind: ['tn_csp', 'sole_prop', 'non_coverage', 'exempt'].indexOf(s(x.kind)) > -1 ? s(x.kind) : 'exempt', state: clip(x.state, 2).toUpperCase(), number: clip(x.number, 40), holder: clip(x.holder, 120), effective: okYmd(x.effective), expires: okYmd(x.expires) } : null;
  const l = out.license && typeof out.license === 'object' ? out.license : null;   /* patch TRADELIC */
  const lic = t === 'license' && l ? cleanLicense({ state: l.state, number: l.number, holder: l.holder, classes: l.classes, effective: l.effective, expires: l.expires }) : null;
  return { kind: t === 'coi' ? 'coi' : t === 'wc_exemption' ? 'wc_exempt' : t === 'license' ? 'license' : 'other', insuredName: clip(out.insured_name, 120), policies: t === 'coi' ? pol : [], exempt: ex, license: lic };
}
/* a PDF with words: every date the AI gives must be printed in them */
function guard(r, text){
  const printed = datesIn(text).map(function(d){ return d.v; }); r.dropped = r.dropped || [];
  if (!s(text) || !printed.length) return r;
  const chk = function(o, k, what){ if (o[k] && printed.indexOf(o[k]) < 0) { r.dropped.push(what + ' ' + o[k]); o[k] = ''; } };
  r.policies.forEach(function(p){ chk(p, 'effective', p.kind + ' effective'); chk(p, 'expires', p.kind + ' expires'); });
  if (r.exempt) { chk(r.exempt, 'effective', 'exemption effective'); chk(r.exempt, 'expires', 'exemption expires'); }
  if (r.license) { chk(r.license, 'effective', 'license effective'); chk(r.license, 'expires', 'license expires'); }   /* patch TRADELIC */
  return r;
}
function hasWanted(r, want){
  if (want === 'lic') return !!(r.license && r.license.number && r.license.expires);   /* patch TRADELIC */
  if (want === 'wcx') return !!(r.exempt && (r.exempt.expires || r.exempt.number));
  const p = r.policies.find(function(x){ return x.kind === (want === 'wc' ? 'wc' : 'gl'); });
  if (p && p.expires) return true;
  return want === 'wc' && !!(r.exempt && r.exempt.expires);
}
const MEDIA = { 'application/pdf': 'document', 'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image', 'image/gif': 'image' };

async function read(o){
  o = o || {}; const buf = o.buf, want = ['gl', 'wc', 'wcx', 'lic'].indexOf(s(o.want)) > -1 ? s(o.want) : 'gl';
  const isPdf = !!buf && buf.length > 8 && buf.slice(0, 1024).toString('latin1').indexOf('%PDF') > -1;
  const mime = isPdf ? 'application/pdf' : (MEDIA[s(o.mime)] ? s(o.mime) : '');
  let r = { kind: 'unreadable', via: '', insuredName: '', policies: [], exempt: null, dropped: [], why: '' };
  if (!buf || !buf.length) { r.why = 'empty'; return r; }
  const text = isPdf ? PT().text(buf, { maxChars: 60000 }) : '';
  if (text) {
    if (isAcord(text)) r = { kind: 'coi', via: 'text', insuredName: insuredOf(text), policies: acordPolicies(text), exempt: null, dropped: [], why: '' };
    else if (isExemption(text)) r = { kind: 'wc_exempt', via: 'text', insuredName: '', policies: [], exempt: exemptOf(text), dropped: [], why: '' };
    else if (isLicense(text)) { const L = licenseOf(text); r = { kind: 'license', via: 'text', insuredName: L.holder, policies: [], exempt: null, license: cleanLicense(L), dropped: [], why: '' }; }   /* patch TRADELIC */
    if (r.via && hasWanted(r, want)) return r;
  }
  if (!mime) { r.why = r.via ? 'some details not found' : 'this kind of file cannot be read'; return r; }
  if (!AI().ready()) { r.why = r.via ? 'some details not found' : (text ? 'not a certificate we know' : 'the scan reader is not set up'); return r; }
  const a = await AI().ask({ tool: TOOL, maxTokens: 2000, effort: 'medium', timeoutMs: 22000, content: [{ type: MEDIA[mime], source: { type: 'base64', media_type: mime, data: buf.toString('base64') } },
    { type: 'text', text: PROMPT + ' (The sub picked it as their ' + (want === 'gl' ? 'general liability certificate' : want === 'wc' ? 'workers\' comp certificate' : want === 'lic' ? 'state contractor license' : 'workers\' comp exemption') + '.)' }] });
  if (!a || !a.ok) { r.why = r.via ? 'some details not found' : 'could not read it (' + s(a && a.why) + ')'; return r; }
  const ar = guard(Object.assign({ via: 'ai', dropped: [], why: '' }, fromAi(a.out)), text);
  if (r.via) {   /* the text reader's own values win; the AI fills what it left empty (dates only when printed — guard) */
    ar.policies.forEach(function(p){ const q = r.policies.find(function(x){ return x.kind === p.kind; });
      if (!q) { r.policies.push(p); return; } Object.keys(p).forEach(function(k){ if ((q[k] == null || q[k] === '') && p[k] != null && p[k] !== '') q[k] = p[k]; }); });
    if (!r.insuredName) r.insuredName = ar.insuredName;
    if (ar.exempt && !r.exempt) r.exempt = ar.exempt;
    if (ar.license) { if (!r.license) r.license = ar.license; else Object.keys(ar.license).forEach(function(k){ const v = ar.license[k]; if ((r.license[k] == null || r.license[k] === '' || (Array.isArray(r.license[k]) && !r.license[k].length)) && v != null && v !== '') r.license[k] = v; }); }   /* patch TRADELIC */
    r.dropped = ar.dropped; r.via = 'text+ai';
    return r;
  }
  return ar;
}

/* ── the seal: "read automatically" vs "typed by the sub" ── */
function secret(){ return 'coiread|' + (s(process.env.SUPABASE_SERVICE_KEY) || s(process.env.SUPABASE_SERVICE_ROLE_KEY) || 'dev'); }
function canon(r){
  const o = { kind: s(r.kind), via: s(r.via), insuredName: s(r.insuredName), at: s(r.at), name: s(r.file && r.file.name), size: Number(r.file && r.file.size) || 0,
    policies: arr(r.policies).map(function(p){ return [s(p.kind), s(p.insurer), s(p.policyNumber), s(p.effective), s(p.expires), p.eachOcc || null, p.aggregate || null, p.wcEach || null, p.csl || null]; }),
    exempt: r.exempt ? [s(r.exempt.kind), s(r.exempt.state), s(r.exempt.number), s(r.exempt.holder), s(r.exempt.effective), s(r.exempt.expires)] : null };
  /* patch TRADELIC: a license read is sealed too (the key only when there is one — every older seal stays valid) */
  if (r.license) o.license = [s(r.license.state), s(r.license.number), s(r.license.holder), arr(r.license.classes).join(','), s(r.license.effective), s(r.license.expires)];
  return JSON.stringify(o);
}
function sign(r){ return crypto.createHmac('sha256', secret()).update(canon(r)).digest('hex').slice(0, 40); }
function verify(r){ if (!r || !s(r.sig)) return false; const a = Buffer.from(sign(r)), b = Buffer.from(s(r.sig)); return a.length === b.length && crypto.timingSafeEqual(a, b); }

/* the public answer for the bid-site sign-up: { ok, read } — the file is not kept */
const MAX_READ = 4.4 * 1024 * 1024;
async function readUpload(body){
  body = body || {};
  const b64 = s(body.file).replace(/^data:[^,]*,/, '');
  if (!b64) return { ok: false, error: 'No file was sent.' };
  if (b64.length > MAX_READ * 1.37) return { ok: false, error: 'too big to read here', big: true };
  const buf = Buffer.from(b64, 'base64');
  const r = await read({ buf: buf, mime: s(body.mime), name: s(body.name), want: s(body.want) });
  const out = { v: 1, kind: r.kind, via: r.via, at: new Date().toISOString(), file: { name: clip(body.name, 160), size: Number(body.size) || buf.length },
    insuredName: r.insuredName, policies: r.policies.map(cleanPolicy), exempt: r.exempt ? cleanExempt(r.exempt) : null };
  if (r.license) out.license = cleanLicense(r.license);   /* patch TRADELIC */
  out.sig = sign(out);
  return { ok: true, read: out, why: r.why || '', dropped: r.dropped && r.dropped.length ? r.dropped.length : 0 };
}
function cleanPolicy(p){ p = p || {}; return { kind: ['gl', 'wc', 'auto', 'umbrella', 'other'].indexOf(s(p.kind)) > -1 ? s(p.kind) : 'other', insurer: clip(p.insurer, 100), policyNumber: clip(p.policyNumber, 60),
  effective: okYmd(p.effective), expires: okYmd(p.expires), eachOcc: num(p.eachOcc), aggregate: num(p.aggregate), wcEach: num(p.wcEach), csl: num(p.csl) }; }
function cleanLicense(x){ x = x || {}; const cl = arr(x.classes).map(s).filter(function(c){ return ['electrical', 'hvac', 'plumbing', 'general', 'other'].indexOf(c) > -1; });   /* patch TRADELIC */
  return { state: clip(x.state, 2).toUpperCase(), number: clip(x.number, 40), holder: clip(x.holder, 120), classes: cl.filter(function(c, i){ return cl.indexOf(c) === i; }), effective: okYmd(x.effective), expires: okYmd(x.expires) }; }
function cleanExempt(x){ x = x || {}; return { kind: ['tn_csp', 'sole_prop', 'non_coverage', 'exempt'].indexOf(s(x.kind)) > -1 ? s(x.kind) : 'exempt', state: clip(x.state, 2).toUpperCase(), number: clip(x.number, 40), holder: clip(x.holder, 120), effective: okYmd(x.effective), expires: okYmd(x.expires) }; }

/* what the read says for this paper (by its type) */
function mainOf(docRead, type, wcExempt){
  if (!docRead) return null;
  if (type === 'insurance_workers_comp' && wcExempt) { const x = docRead.exempt; return x ? { insurer: '', policyNumber: x.number, effective: x.effective, expires: x.expires, state: x.state, exemptKind: x.kind } : null; }
  const k = type === 'insurance_workers_comp' ? 'wc' : type === 'insurance_general' ? 'gl' : '';
  return k ? arr(docRead.policies).find(function(p){ return p && p.kind === k; }) || null : null;
}
/* a paper being saved: keep its read (cleaned), sealed or not; where its expiration date came from */
function stamp(item){
  if (!item || typeof item !== 'object') return item;
  const r = item.docRead && typeof item.docRead === 'object' ? item.docRead : null;
  const exp = okYmd(s(item.expirationDate).slice(0, 10));
  if (!r) { if (exp && /^insurance_/.test(s(item.type)) && item.atSignup) item.expFrom = 'typed'; return item; }
  const keep = { v: 1, kind: ['coi', 'wc_exempt', 'license', 'other', 'unreadable'].indexOf(s(r.kind)) > -1 ? s(r.kind) : 'other', via: clip(r.via, 12), at: clip(r.at, 30),
    file: { name: clip(r.file && r.file.name, 160), size: Number(r.file && r.file.size) || 0 }, insuredName: clip(r.insuredName, 120),
    policies: arr(r.policies).slice(0, 8).map(cleanPolicy), exempt: r.exempt ? cleanExempt(r.exempt) : null, sig: clip(r.sig, 40) };
  if (r.license) keep.license = cleanLicense(r.license);   /* patch TRADELIC */
  keep.auto = !!keep.sig && verify(keep);
  const m = mainOf(keep, s(item.type), item.wcExempt === true);
  const typed = arr(r.typed).map(function(x){ return clip(x, 20); }).filter(Boolean).slice(0, 10);
  item.docRead = keep;
  item.expFrom = !exp ? '' : (keep.auto && m && m.expires === exp && typed.indexOf('exp') < 0 ? 'read' : 'typed');
  if (typed.length) item.docRead.typed = typed;
  return item;
}
/* the CRM's short copy on the sub's file */
function forCrm(item){
  if (!item || !item.docRead) return item && item.expFrom ? { expFrom: s(item.expFrom) } : null;
  const r = item.docRead, m = mainOf(r, s(item.type), item.wcExempt === true) || {};
  const typed = arr(r.typed);   /* what the sub changed on the sign-up wins (and says "typed by sub") */
  return { auto: r.auto === true, via: s(r.via), at: s(r.at), insured: s(r.insuredName), insurer: clip(s(item.insurer) || s(m.insurer), 100), policy: clip(s(item.policyNumber) || s(item.exNumber) || s(m.policyNumber), 60),
    eff: s(m.effective), exp: okYmd(s(item.expirationDate).slice(0, 10)) || '', readExp: s(m.expires), typed: typed.slice(0, 10),
    eachOcc: m.eachOcc || null, aggregate: m.aggregate || null, wcEach: m.wcEach || null, state: clip(s(item.exState) || s(m.state), 2).toUpperCase(), exemptKind: s(m.exemptKind), expFrom: s(item.expFrom),
    also: arr(r.policies).filter(function(p){ return p !== m && p.kind !== (item.type === 'insurance_general' ? 'gl' : 'wc'); }).map(function(p){ return { kind: p.kind, insurer: p.insurer, policy: p.policyNumber, exp: p.expires }; }).slice(0, 4) };
}

module.exports = { isLicense, licenseOf, cleanLicense, read, readUpload, sign, verify, stamp, forCrm, mainOf, datesIn, acordPolicies, exemptOf, isAcord, isExemption, insuredOf, fromAi, guard, TOOL, _MAX_READ: MAX_READ };
