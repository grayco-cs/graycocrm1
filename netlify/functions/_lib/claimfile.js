/* netlify/functions/_lib/claimfile.js — patch INSREVIEW (insurance review, "also fix"): a claims@ e-mail that matched a claim is filed ON
   THE CLAIM by the server, the moment it arrives — not only while someone has the CRM open.

   Pure (no network): fileMail(claimsList, inboxItem) → { list, changed, claimId, why }.
   It adds exactly what the CRM's own filer (index.html, patch BB applyInbound) adds, with THE SAME record ids, so the CRM doing it again
   later changes nothing (its merge keeps one copy of each id):
     • the journal entry            id 'N-' + item.id         (internal; from, subject, text, files)
     • each file that is not an estimate → the claim's documents   id 'D-' + item.id + '-' + i   (photos → photos, invoices, letters)
     • the facts read from the mail → one-tap suggestions   ids 'S-' + item.id + '-pay' | '-appr' | '-dep' | '-visit' | '-req'
       (no money field changes without a person's tap — same rule as the CRM)
   It never touches the claim's own fields or its updatedAt, so a person's newer edit on a computer always wins the merge; it only adds
   list entries (notes, docs, suggestions) that the CRM merges by id.
   NOT done here (needs the CRM's estimate reader + compare engine, which live only in the page): importing a Xactimate PDF / ESX as a
   carrier version and running ⚖ Compare. The inbox item stays 'matched' so the CRM still does that part (and patch X12's "Review &
   apply" card) the next time it is open; everything above is already on the claim by then. */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ if (v == null || v === '') return 0; const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function money(v){ const n = num(v); return (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function whenL(v){ const t = Date.parse(s(v)); if (!isFinite(t)) return s(v); try { return new Date(t).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(v); } }

function suggestions(x){
  const f = x.facts || {}, out = [], base = 'S-' + x.id + '-';
  if (num(f.payment_amount)) out.push({ id: base + 'pay', kind: 'payment', amount: num(f.payment_amount), checkNo: s(f.check_number), text: 'Payment issued: ' + money(f.payment_amount) + (s(f.check_number) ? ' (check #' + s(f.check_number) + ')' : ''), btn: '+ Add the check' });
  if (num(f.approved_amount)) out.push({ id: base + 'appr', kind: 'approved', amount: num(f.approved_amount), text: 'Carrier approved ' + money(f.approved_amount), btn: '✓ Mark approved' });
  if (num(f.depreciation)) out.push({ id: base + 'dep', kind: 'dep', amount: num(f.depreciation), text: 'Depreciation: ' + money(f.depreciation), btn: '✓ Note it' });
  if (s(f.site_visit)) out.push({ id: base + 'visit', kind: 'visit', when: s(f.site_visit), text: 'Site visit / re-inspection: ' + whenL(f.site_visit), btn: '📅 Add to the schedule' });
  if (arr(f.requested_items).length) out.push({ id: base + 'req', kind: 'requested', items: arr(f.requested_items).map(s), text: 'The adjuster asks for: ' + arr(f.requested_items).map(s).join(', '), btn: '✓ Add to the checklist' });
  return out.map(function(o){ return Object.assign(o, { at: x.at, from: s(x.from && x.from.email), mailId: x.id, status: 'new', by: 'server' }); });
}

/* patch TPAJOBS: the first notice of a program job stays 'lead' in the list (it is a new claim), and its claim is there already */
function goes(x){ return !!(x && s(x.id) && (x.status === 'matched' || (x.status === 'lead' && x.prog && x.prog.saved === true)) && x.match && s(x.match.claimId)); }
function fileMail(claims, x){
  const list = arr(claims).slice();
  if (!goes(x)) return { list: list, changed: false, why: 'not a matched e-mail' };
  let i = list.findIndex(function(c){ return c && s(c.id) === s(x.match.claimId); });
  /* patch CLAIMJOB: the claim of an insurance job that nobody has touched yet (_lib/jobclaim.js): this e-mail is the first thing on it, so it is saved now, under the id the CRM uses */
  const op = x.opens; if (i < 0 && op && s(op.id) === s(x.match.claimId) && !list.some(function(c){ return c && c.deleted !== true && s(c.projectId) && s(c.projectId) === s(op.projectId); })) i = list.push(JSON.parse(JSON.stringify(op))) - 1;
  if (i < 0) return { list: list, changed: false, why: 'claim not found' };
  const c0 = list[i]; if (c0.deleted === true) return { list: list, changed: false, why: 'claim deleted' };
  const c = JSON.parse(JSON.stringify(c0)), files = arr(x.files), noteId = 'N-' + x.id, fromL = s(x.from && (x.from.name || x.from.email));
  let changed = false;
  if (!arr(c.notes).some(function(n){ return n && n.id === noteId; })) {
    c.notes = arr(c.notes).concat([{ id: noteId, at: s(x.at) || new Date().toISOString(), by: '✉ ' + fromL, text: 'Subject: ' + s(x.subject) + '\n\n' + s(x.text).slice(0, 3500), internal: true,
      inbound: { itemId: x.id, from: s(x.from && x.from.email), subject: s(x.subject), files: files.map(function(f){ return { name: f.name, ref: f.ref, kind: f.kind }; }), summary: s((x.facts || {}).summary), prog: x.prog ? s(x.prog.name) : undefined }, filedBy: 'server' }]);
    changed = true;
  }
  files.forEach(function(f, k){
    if (!f || !f.ref || f.kind === 'xactimate' || f.kind === 'esx') return;
    const id = 'D-' + x.id + '-' + k; if (arr(c.docs).some(function(d){ return d && d.id === id; })) return;
    c.docs = arr(c.docs).concat([{ id: id, kind: f.kind === 'photo' ? 'photos' : f.kind === 'invoice' ? 'invoice' : 'letter', name: s(f.name), ref: s(f.ref), type: s(f.type), size: num(f.size), at: s(x.at) || new Date().toISOString(), by: '✉ ' + fromL, inbound: true, internal: true }]);
    if (f.kind === 'photo') c.photoCount = num(c.photoCount) + 1;
    changed = true;
  });
  const have = {}; arr(c.suggestions).forEach(function(g){ if (g && g.id) have[g.id] = 1; });
  const add = suggestions(x).filter(function(g){ return !have[g.id]; });
  if (add.length) { c.suggestions = arr(c.suggestions).concat(add); changed = true; }
  if (changed) list[i] = c;   /* updatedAt untouched on purpose (see the header) */
  return { list: list, changed: changed, claimId: s(c.id), noteId: noteId };
}
function hasNote(claims, claimId, noteId){ const c = arr(claims).find(function(y){ return y && s(y.id) === s(claimId); }); return !!(c && arr(c.notes).some(function(n){ return n && n.id === noteId; })); }

module.exports = { goes, fileMail, hasNote, suggestions };
