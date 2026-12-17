/* ============================================================================
   GrayCo — crm@ → ✅ Approvals cards (patch CRMATAPPR).   netlify/functions/_lib/crmappr.js

   Owner (12/14, about the "📥 Sent to CRM (crm@)" panel): "don't want this; it'll just go in Approvals, and if it isn't read correctly
   we can manually put it in the correct place."

   Every crm@ e-mail (only GrayCo staff get through — patch MAILGUARD) is still read by the existing readers (crminbox.classify: the
   invoice / receipt / lead / claim / order / estimate / résumé detectors + the job / customer / sub match). This file turns that read
   into ONE Approvals card:
     title   "From <staff> via crm@: <subject>"
     guess   "Looks like: sub invoice for <job> → Sub bills" · "receipt for <job> → Expenses" · "customer contract → <job> Contracts" ·
             "COI for <sub> → <sub>'s documents" · "lead → Leads" … (docclass-core.js reads contracts / sub scopes / sub company papers
             when that file is on this build; without it the CRM's own detectors alone)
     buttons [Approve — file it there] [Move to… (job / folder / sub / record type)] [Note] [Deny / archive]
   The card is made through the normal card path (apprinbox.addCard, gc_kv gc_appr_cards) — kind crm_mail, Admin + Office (by role),
   risk Medium (High when it is money: invoice / receipt). Never batch-approved (not Low) and the auto-approve rules never take it
   (they only run on the ✅ Approvals send queue). Approve / Reject in the server inbox come back here (onInboxDecision).
   Old crm@ e-mails still waiting get their card when the list is read (ensure) — a card only, nothing else is written.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x != null) : []; }
function DC(){ try { return require('../../../docclass-core.js'); } catch (e) { return null; } }   /* patch DOCCLASS (when on this build) */
function IB(){ return require('./apprinbox.js'); }

const KIND = 'crm_mail';
const FOLDERS = ['Contracts', 'Change Orders', 'Sub Docs', 'Invoices', 'Receipts', 'Insurance Certs', 'Lien Waivers', 'Plans/Drawings', 'Permits', 'Warranty Docs', 'Specs', 'Photos', 'Other'];
/* the record types "Move to…" offers (the SAME intakes as invoices@ / receipts@ / leads@ …) */
const TYPES = [
  ['invoice', 'Sub bill / invoice', 'Sub bills'], ['receipt', 'Receipt', 'Expenses'], ['lead', 'Lead / opportunity', 'Leads'], ['claim', 'Insurance / claim', 'Claims'],
  ['order', 'Supplier order', 'the job\'s deliveries'], ['estimate', 'Estimate / takeoff', 'Estimates'], ['resume', 'Résumé / applicant', 'Hiring']
];
function typeOf(k){ return TYPES.find(t => t[0] === k) || null; }
function keyOf(id){ return 'crm:' + s(id); }
function cardKey(id){ return 'card:' + keyOf(id); }
function who(p){ p = p || {}; return s(p.name) || s(p.email).split('@')[0] || 'someone'; }

/* the staff member who sent / forwarded it */
function sender(rec){ return rec.by && (rec.by.email || rec.by.name) ? rec.by : rec.raw && rec.raw.from ? rec.raw.from : rec.from || {}; }

/* ── the guess: where it should go ── */
function guess(rec, data){
  rec = rec || {}; data = data || {};
  const sug = rec.sug || {}, m = rec.match || {}, D = DC();
  const job = m.job && m.job.pid ? m.job : null, jobN = job ? s(job.name) || 'the job' : '';
  const names = arr(rec.files).map(f => s(f.name));
  const text = s(rec.raw && rec.raw.text).slice(0, 6000) || s(rec.preview);
  const subs = arr(data.subs).filter(x => x && !x.deleted);
  let sub = m.sub && m.sub.id ? { id: s(m.sub.id), name: s(m.sub.name) } : null;
  if (!sub && subs.length) {   /* a sub named in the file name / subject / text */
    const hay = low(names.join(' ') + ' ' + s(rec.subject) + ' ' + text.slice(0, 3000));
    const hit = subs.filter(x => { const n = low(x.company || x.companyName || x.name); return n.length > 3 && hay.indexOf(n) >= 0; });
    if (hit.length === 1) sub = { id: s(hit[0].id), name: s(hit[0].company || hit[0].companyName || hit[0].name) };
  }
  const subN = sub ? sub.name || 'the sub' : '';
  const out = { cat: s(sug.cat) || 'other', why: s(sug.why), alt: arr(sug.alt), to: null, look: '', label: '', conflict: false, ask: null, docclass: !!D };
  /* 1. a sub's COMPANY paper (COI, W-9, workers' comp, license, master agreement) → the sub's documents */
  let co = null;
  if (D) { for (const n of names.concat([s(rec.subject)])) { co = D.subCompany(n, text); if (co) break; } }
  else { const nn = (names.join(' ') + ' ' + s(rec.subject)).replace(/[_]+/g, ' '); if (/\b(coi|certificate of (liability )?insurance|acord ?25|w-?9|workers'? ?comp)\b/i.test(nn)) co = /\bw-?9\b/i.test(nn) ? { kind: 'w9', label: 'W-9' } : { kind: 'coi', label: 'Certificate of insurance' }; }
  if (co && sug.cat !== 'invoice' && sug.cat !== 'receipt') {
    const short = co.kind === 'coi' ? 'COI' : co.kind === 'w9' ? 'W-9' : co.label;
    out.cat = 'subdoc'; out.label = co.label; out.why = out.why || 'reads like a sub\'s ' + co.label.toLowerCase();
    out.to = { kind: 'subdoc', subId: sub ? sub.id : '', sub: subN, subKind: co.kind };
    out.look = short + (sub ? ' for ' + subN + ' → ' + subN + '\'s documents' : ' → a sub\'s documents (pick the sub)');
    return out;
  }
  /* 2. money: the invoice / receipt readers */
  if (sug.cat === 'invoice') { out.label = 'Sub invoice'; out.to = { kind: 'cat', cat: 'invoice' }; out.look = 'sub invoice' + (sub ? ' from ' + subN : '') + (job ? ' for ' + jobN : '') + ' → Sub bills'; return out; }
  if (sug.cat === 'receipt') { out.label = 'Receipt'; out.to = { kind: 'cat', cat: 'receipt' }; out.look = 'receipt' + (job ? ' for ' + jobN : '') + ' → Expenses'; return out; }
  /* 3. a contract / proposal / scope (docclass): GrayCo's own customer paper vs a sub's scope */
  if (D && names.length) {
    for (const n of names) {
      const r = D.side(n, text);
      if (r.conflict) {
        out.conflict = true; out.cat = 'doc'; out.label = 'Contract or sub scope?'; out.why = r.why.join(' · ');
        out.ask = [{ id: 'contract', label: 'Customer contract' }, { id: 'sub_scope', label: 'Sub scope' }, { id: 'other', label: 'Other' }];
        out.to = null; out.pid = job ? s(job.pid) : ''; out.job = jobN; out.look = 'not sure — a customer contract or a sub scope' + (job ? ' for ' + jobN : '');
        return out;
      }
      if (r.side === 'gc') {
        const folder = r.kind === 'change_order' ? 'Change Orders' : 'Contracts', what = r.kind === 'change_order' ? 'customer change order' : r.kind === 'contract' ? 'customer contract' : 'customer proposal / contract';
        out.cat = 'doc'; out.label = what; out.why = r.why.join(' · ');
        out.to = job ? { kind: 'jobdoc', pid: s(job.pid), job: jobN, folder } : { kind: 'jobdoc', pid: '', folder };
        out.look = what + ' → ' + (job ? jobN + ' ' + folder : folder + ' (pick the job)');
        return out;
      }
      if (r.side === 'sub') {
        out.cat = 'doc'; out.label = 'sub ' + (r.kind || 'scope'); out.why = r.why.join(' · ');
        out.to = job ? { kind: 'jobdoc', pid: s(job.pid), job: jobN, folder: 'Sub Docs' } : { kind: 'jobdoc', pid: '', folder: 'Sub Docs' };
        out.look = 'sub ' + (r.kind || 'scope') + (sub ? ' from ' + subN : '') + ' → ' + (job ? jobN + ' Sub Docs' : 'Sub Docs (pick the job)');
        return out;
      }
    }
  }
  /* 4. the other readers */
  const t = typeOf(sug.cat);
  if (t) {
    out.label = t[1]; out.to = { kind: 'cat', cat: t[0] };
    out.look = (t[0] === 'lead' ? (sug.bid ? 'bid invitation' : 'lead') : t[0] === 'claim' ? 'insurance claim' : t[0] === 'order' ? 'supplier order' + (job ? ' for ' + jobN : '') : t[0] === 'estimate' ? 'takeoff / estimate' : t[0] === 'resume' ? 'résumé' : t[1].toLowerCase()) + ' → ' + t[2];
    return out;
  }
  if (sug.cat === 'message' && job) { out.label = 'Message about a job'; out.to = { kind: 'jobdoc', pid: s(job.pid), job: jobN, folder: names.length ? 'Other' : '' }; out.look = 'message about ' + jobN + ' → ' + jobN + ' e-mails' + (names.length ? ' + documents' : ''); return out; }
  out.cat = 'other'; out.label = 'Not sure'; out.why = out.why || 'none of the CRM\'s readers recognised it';
  out.look = 'not sure — pick where it goes (Move to…)';
  return out;
}
/* the "Not sure — is this a…" answer → where it goes */
function answer(g, id, pid, job){
  const j = pid ? { pid: s(pid), job: s(job) } : g.to && g.to.pid ? { pid: g.to.pid, job: g.to.job } : g.pid ? { pid: g.pid, job: s(g.job) } : { pid: '', job: '' };
  if (id === 'contract') return { kind: 'jobdoc', pid: j.pid, job: j.job, folder: 'Contracts' };
  if (id === 'sub_scope') return { kind: 'jobdoc', pid: j.pid, job: j.job, folder: 'Sub Docs' };
  return j.pid ? { kind: 'jobdoc', pid: j.pid, job: j.job, folder: 'Other' } : null;
}
function ready(to){ if (!to) return false; if (to.kind === 'cat') return !!typeOf(to.cat); if (to.kind === 'jobdoc') return !!to.pid; if (to.kind === 'subdoc') return !!to.subId; return false; }

/* patch DOCBATCH (owner 12/16: "We only approve when we are unsure" — never one card per file): ONE card per e-mail, one row per file with
   its own "Looks like" (each file read alone; the e-mail's own read when a file alone says nothing) */
function rowsOf(rec, g){
  const fs = arr(rec.files); if (!fs.length) return [];
  return fs.slice(0, 60).map(f => {
    let look = ''; try { const one = Object.assign({}, rec, { files: [f] }); look = fs.length > 1 ? s(guess(one, {}).look) : s(g.look); } catch (e) { look = ''; }
    return { name: s(f.name).slice(0, 160), ref: s(f.ref), look: (look && !/^not sure/.test(look) ? look : s(g.look) || 'not sure — pick where it goes').slice(0, 160) };
  });
}
/* ── the card (the normal path: apprinbox.addCard) ── */
function cardFor(rec, g){
  const st = sender(rec), money = g.to && g.to.kind === 'cat' && (g.to.cat === 'invoice' || g.to.cat === 'receipt');
  return {
    key: keyOf(rec.id), kind: KIND,
    title: ('From ' + who(st) + ' via crm@: ' + (s(rec.subject) || '(no subject)')).slice(0, 160),
    sub: ('Looks like: ' + g.look).slice(0, 120),
    jobId: g.to && g.to.pid ? g.to.pid : '', roles: ['admin', 'office'],
    skip: st.email ? [low(st.email)] : [],   /* patch OWNERANS (owner 12/15: "If they forwarded to CRM it's in CRM"): the card stays in ✅ Approvals; the person who forwarded it is never pinged / digested about it */
    onApprove: ready(g.to) ? ('Files it: ' + g.look).slice(0, 200) : 'Pick where it goes first (Move to… on the card)',
    where: '✅ Approvals', link: '#apx=' + encodeURIComponent(keyOf(rec.id)).replace(/%3A/g, ':'),
    risk: money ? 'high' : 'medium',
    meta: { crmId: s(rec.id), to: g.to || null, look: g.look, files: arr(rec.files).length, rows: rowsOf(rec, g), audience: 'internal',   /* patch DOCBATCH: one row per file */
      by: s(st.name || st.email), madeBy: { kind: 'person', name: s(st.name || st.email), via: 'crm@' } },   /* patch CARDSRC "Made by" reads meta.by */
    handler: 'crmappr.js'
  };
}
async function card(rec, data){ const g = guess(rec, data); return IB().addCard(cardFor(rec, g)); }
/* old crm@ e-mails still waiting → their card (only those that have none; a card only) */
async function ensure(open, data, o){
  o = o || {};
  const want = arr(open).filter(x => x && x.status === 'open');
  if (!want.length) return { ok: true, made: 0 };
  let have = {};
  try { const cur = await (o.cardsRead ? o.cardsRead() : IB().D.kvListRead(IB().CARDS)); arr(cur && cur.list).forEach(c => { if (c && c.key) have[c.key] = 1; }); } catch (e) { return { ok: false, made: 0 }; }
  let made = 0;
  for (const x of want) { if (have[cardKey(x.id)]) continue; try { const r = await card(x, data); if (r && r.ok) made++; } catch (e) {} }
  return { ok: true, made };
}
/* the crm@ item was filed / archived on the page → its card leaves the inbox (archived, never purged) */
async function done(id, status, why, by){ try { return await IB().resolveCard(keyOf(id), status, why, by); } catch (e) { return { ok: false }; } }

/* Approve / Reject in the server Approvals inbox (apprinbox.act → handler) */
async function onInboxDecision(c, dec, whoP, o){
  const CI = require('./crminbox.js'), id = s(c && c.meta && c.meta.crmId); if (!id) return { ok: false, error: 'no crm@ id' };
  if (dec === 'rejected') return CI.act({ op: 'archive', id, why: 'denied in Approvals' }, whoP, o || {});
  const to = c.meta && c.meta.to;
  if (!ready(to)) return { ok: false, error: 'Pick where it goes first — open the card (Move to…).' };
  return CI.act({ op: 'move', id, to }, whoP, o || {});
}

module.exports = { KIND, FOLDERS, TYPES, keyOf, cardKey, sender, guess, answer, ready, cardFor, rowsOf, card, ensure, done, onInboxDecision };
