/* ============================================================================
   GrayCo — 📜 LIEN NOTICE DRAFTS AT 31+ DAYS PAST DUE (patch LIENNOTICE, owner 12/17).   netlify/functions/_lib/liennotice.js

   Owner: "Ranking of dates — anyone over 30 days [past due] does draft a lien notice for the PM to possibly use, because that's law. If
   MS or Arkansas have different lien notices, we have to follow the law. We want it to be approved though and not automatic, because
   some people we can just tell them — it'll already be in the portal and in texts — but they will pay. If not, we have to do the
   notice at the least in the portal and texted."

   THE SWEEP (sweep: auto-wins.js, every morning, the first run after 7 AM Central — no browser timer):
     · a customer invoice MORE than 30 days past due (day 31, never day 30), still unpaid, on a real job (not a history / lost job) →
       ONE draft per invoice in gc_kv "gc_lien_notices": the STATE template (TN / MS / AR from the job — liennotice-core.js) filled
       from the job and the company settings. The job's PM gets a To-Do and a 🔔 "📜 Lien notice draft ready — <customer> · $X · N days";
       the ✅ Approvals card is drawn by the CRM page from the same list (no PM on the job → the admins).
     · "✋ Not now" drafts come back on their recheck date (a new To-Do and 🔔).
     · a paid invoice drops off: its draft is closed as "paid" (archived, never deleted) and its To-Do ticked.
     · the deadline watch: only when an admin entered the state's deadline in ⚙ Admin → 📜 Lien templates — a 🔔 to the PM and the admins
       7 days before it passes (once per draft).
     Internal only (To-Do, bell) — nothing reaches a customer from the sweep, ever. ⚡ "lien_notice" turns it off.
   THE PM'S CHOICE (the CRM page → netlify/functions/lien-notice.js; the job's PM or an admin, by role):
     · ✏️ edit the text (saveText);
     · ✋ Not now (customer says they'll pay) — a note and a recheck date (default +7 days) (notNow);
     · ✅ Approve and send (approve) — refused while the text still has a [[ ]] blank; then, once (a compare-and-set claims it):
         a. the print-ready PDF (_lib/liennotice-pdf.js) is stored and returned as the customer's portal document "Notice" (the page files
            it on the job with portalShare — a paper the CRM made shows in the portal by itself, _lib/portalpapers.js);
         b. ONE text: "GrayCo: a notice about your past-due balance of $X is in your portal: <link>" — never to a commercial / GC job or a
            commercial-bid number, never after STOP / declined / 🔕, held for the customer quiet hours (the send path), data-entry mode
            applies (pause.js);
         c. the office gets a To-Do to mail it by certified mail and / or record it when the template says so.
       Everything is logged on the job. Nothing is filed or recorded by the CRM.
     · 📜 BY HAND (make — owner 12/17: "a person sending a document never needs a second approval"): the PM or an admin opens a notice
       for any past-due invoice from the ranking; its ✅ Approve and send sends at once. After ANY person's send nothing waits on anyone:
       no ✅ Approvals card, no To-Do, no 🔔 — only the office's paper-copy To-Do (mail / record) when the template says so.
   NOT LEGAL ADVICE: the wording comes from the templates (docs/LIENNOTICE.md lists what to confirm with the attorney).
   ========================================================================== */
'use strict';
const LC = require('../../../liennotice-core.js');
const KEY = 'gc_lien_notices', TPL_KEY = 'gc_lien_templates', AUTO_KEY = 'lien_notice';
const OPEN = { draft: 1, notnow: 1 };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function clip(v, n){ v = s(v); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function ph10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d.length === 10 ? d : ''; }
function central(now){ return require('./auto-common.js').central(now).ymd; }
function iso(t){ return new Date(t).toISOString(); }
function idOf(invId){ return 'ln_' + s(invId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80); }
function hist(rec, at, by, what){ rec.history = arr(rec.history).concat([{ at, by: s(by), what: clip(what, 300) }]).slice(-40); }
function title(rec){ return '📜 Lien notice draft ready — ' + (s(rec.customer) || 'customer') + ' · ' + LC.usd(rec.amount) + ' · ' + rec.days + ' days'; }
function lost(p){ return /lost|dead|cancel|void/.test(low(p && p.status)); }

/* the job's PM { name, email } (or null) and the admins [{ name, email }] */
function pmOf(deps, data, p){ try { const x = deps.pmOf ? deps.pmOf(data, p) : null; if (x && (s(x.email) || s(x.name))) return { name: s(x.name), email: low(x.email) }; } catch (e) {} const n = LC.pmName(p); if (!n) return null; const u = arr(data.users).find(y => low(y.name) === low(n)); return { name: n, email: low(u && u.email) }; }
function adminsOf(data){ return arr(data && data.users).filter(u => u.active !== false && /@/.test(s(u.email)) && (/^(admin|owner|administrator)$/i.test(s(u.role)) || low(u.payType) === 'owner' || u.admin === true || u.isAdmin === true)).map(u => ({ name: s(u.name), email: low(u.email) })); }

/* ── the sweep ── */
async function sweep(deps){
  if (deps.isOn && !(await deps.isOn(AUTO_KEY))) return { off: true };
  const now = deps.now(), today = central(now), at = iso(now);
  const data = await deps.data(), saved = arr(await deps.tplRead()), company = await deps.company();
  const want = {};   /* id → the draft as it should be (new / refreshed) */
  const live = {};   /* invoice id → still open and past due */
  LC.listOf(data, ['invs', 'invoices']).forEach(r => {
    if (!LC.countable(r)) return;
    const bal = LC.balanceOf(r); if (!(bal > 0)) return;
    const days = LC.daysPast(r, today); if (days == null) return;
    const p = LC.jobOf(data, r); if (!p || LC.historyJob(p) || lost(p)) return;
    live[s(r.id)] = 1;
    if (!LC.draftDue(days)) return;
    want[idOf(r.id)] = draftOf(deps, data, p, r, saved, company, today);
  });
  const made = [], back = [], paid = [], bells = [];
  await deps.listCas(list => {
    made.length = back.length = paid.length = bells.length = 0;
    const by = {}; list.forEach(x => { by[s(x.id)] = x; });
    let ch = false;
    Object.keys(want).forEach(id => {
      const w = want[id], x = by[id];
      if (!x) {
        const rec = Object.assign({}, w, { status: 'draft', round: 1, todoId: 'liennotice_' + w.invId, createdAt: at, updatedAt: at, history: [] });
        delete rec.dl; hist(rec, at, 'CRM', 'Draft made: ' + w.days + ' days past due (' + (LC.STATES[w.state] || w.state || 'state unknown') + ' template: ' + w.tplSource + ')');
        list.push(rec); made.push(rec); ch = true; return;
      }
      if (x.manual && x.status === 'draft') {   /* a person opened one by hand and did not send it: on day 31 it becomes the system's ONE card */
        x.manual = false; x.todoId = 'liennotice_' + w.invId + (x.round > 1 ? '_' + today : ''); x.updatedAt = at;
        hist(x, at, 'CRM', 'Draft (opened by hand, not sent) is now ' + w.days + ' days past due — card for the PM');
        made.push(x); ch = true; return;
      }
      if (x.status === 'notnow' && s(x.recheck) && s(x.recheck) <= today) {
        x.status = 'draft'; x.round = (x.round || 1) + 1; x.todoId = 'liennotice_' + w.invId + '_' + today;
        Object.assign(x, { amount: w.amount, days: w.days, pm: w.pm, pmEmail: w.pmEmail, updatedAt: at });
        if (!x.edited) Object.assign(x, { text: w.text, tplSource: w.tplSource, state: w.state });
        hist(x, at, 'CRM', 'Back after "Not now" (recheck ' + x.recheck + '): ' + w.days + ' days past due');
        back.push(x); ch = true; return;
      }
      if (OPEN[x.status] && (x.amount !== w.amount || x.days !== w.days || (!x.edited && x.text !== w.text))) {
        Object.assign(x, { amount: w.amount, days: w.days, pm: w.pm, pmEmail: w.pmEmail, updatedAt: at }); if (!x.edited) Object.assign(x, { text: w.text, tplSource: w.tplSource, state: w.state }); ch = true;
      }
    });
    list.forEach(x => {
      if (OPEN[x.status] && !live[s(x.invId)]) { x.status = 'paid'; x.archived = true; x.closedAt = at; x.updatedAt = at; hist(x, at, 'CRM', 'Paid (or no longer open) — the draft dropped off'); paid.push(x); ch = true; return; }
      const w = want[s(x.id)];
      if (OPEN[x.status] && w && w.dl && w.dl.bell && !x.dlBellAt) { x.dlBellAt = at; x.dlAt = w.dl.at; bells.push({ rec: x, dl: w.dl }); ch = true; }
    });
    return ch ? list : undefined;
  });
  const admins = adminsOf(data);
  for (const rec of made.concat(back)) {
    const to = rec.pmEmail ? [rec.pmEmail] : admins.map(a => a.email);
    try {
      await deps.todo({ id: rec.todoId, label: title(rec), note: (rec.job ? rec.job + ' · ' : '') + 'Invoice #' + rec.number + ' · ' + (LC.STATES[rec.state] || rec.state || 'state not found') + ' template. Review it on ✅ Approvals: ✅ Approve and send, or ✋ Not now (customer says they\'ll pay). Nothing is sent until you approve.',
        assignees: to, personal: !!to.length, shared: !to.length, go: { pid: rec.pid }, link: '#liennotice=' + encodeURIComponent(rec.id), kind: 'lien_notice', liennotice: rec.id, prio: 'high', by: 'CRM (past-due invoices)' });
    } catch (e) {}
    try { await deps.bell(to, { kind: 'lien_notice', key: 'ln:' + rec.id + ':' + (rec.round || 1), title: title(rec), body: (rec.job || '') + ' · Invoice #' + rec.number + ' — review on ✅ Approvals', link: '#liennotice=' + encodeURIComponent(rec.id) }); } catch (e) {}
  }
  for (const b of bells) {
    const to = [b.rec.pmEmail].concat(admins.map(a => a.email)).filter((e, i, l) => e && l.indexOf(e) === i);
    try { await deps.bell(to, { kind: 'lien_notice', key: 'ln:dl:' + b.rec.id, title: '⏳ Lien notice deadline in ' + Math.max(0, b.dl.left) + ' days — ' + (b.rec.customer || 'customer') + ' · ' + LC.usd(b.rec.amount), body: b.dl.say, link: '#liennotice=' + encodeURIComponent(b.rec.id) }); } catch (e) {}
  }
  if (paid.length && deps.tasksDone) { try { await deps.tasksDone(paid.map(x => s(x.todoId)).filter(Boolean), 'invoice paid'); } catch (e) {} }
  return { made: made.length, back: back.length, paid: paid.length, deadlineBells: bells.length, open: Object.keys(want).length };
}

/* one invoice's draft as it should be: the state template filled from the job and the company settings */
function draftOf(deps, data, p, r, saved, company, today){
  const st = LC.stateOf(p), tpl = LC.templateFor(st, saved), f = LC.fieldsFor(data, p, r, company, today), pm = pmOf(deps, data, p);
  return { id: idOf(r.id), invId: s(r.id), pid: s(p.id), number: LC.numberOf(r), customer: LC.custName(p, r), job: s(p.name), address: s(p.address || p.jobAddress),
    pm: pm ? pm.name : '', pmEmail: pm ? pm.email : '', state: st, amount: Math.round(LC.balanceOf(r) * 100) / 100, days: LC.daysPast(r, today), due: LC.dueOf(r), tplSource: tpl.source, tplState: st,
    text: LC.fill(tpl.body, f), dl: LC.deadline(tpl, p, today) };
}

/* ── who may act: the job's PM or an admin (by role) ── */
function mayAct(who, rec, pm){ if (!who) return false; if (who.admin) return true; const e = low(who.email); return !!e && (e === low(rec.pmEmail) || (pm && e === low(pm.email)) || (pm && LC.samePerson(pm.name, who.name))); }
async function load(deps, id){ const l = arr(await deps.listRead()); return l.find(x => s(x.id) === s(id)) || null; }
async function context(deps, rec){
  const data = await deps.data(), r = LC.listOf(data, ['invs', 'invoices']).find(x => s(x.id) === s(rec.invId)) || null;
  const p = r ? LC.jobOf(data, r) : arr(data.projects).find(x => s(x.id) === s(rec.pid)) || null;
  return { data, r, p, pm: p ? pmOf(deps, data, p) : null };
}
async function patch(deps, id, fn){ let out = null; const w = await deps.listCas(list => { const x = list.find(y => s(y.id) === s(id)); if (!x) return undefined; const r = fn(x); if (r === false) return undefined; out = JSON.parse(JSON.stringify(x)); return list; }); return w && w.ok === false ? null : out; }

/* ── 📜 a lien notice made BY HAND (owner 12/17: "a person sending a document never needs a second approval"): from the ranking / the
   invoice, the job's PM or an admin, any unpaid past-due customer invoice (not only 31+). It opens the same sheet; its ✅ Approve and
   send IS the send — no ✅ Approvals card, no To-Do, no 🔔 for anyone (manual: true). ── */
async function make(deps, invId, who){
  const data = await deps.data(), today = central(deps.now()), at = iso(deps.now());
  const r = LC.listOf(data, ['invs', 'invoices']).find(x => s(x.id) === s(invId));
  if (!r || !LC.countable(r) || !(LC.balanceOf(r) > 0)) return { ok: false, code: 404, error: 'That invoice is not open (paid, or not a customer invoice).' };
  const days = LC.daysPast(r, today); if (!(days >= 1)) return { ok: false, code: 400, error: 'That invoice is not past due yet.' };
  const p = LC.jobOf(data, r); if (!p) return { ok: false, code: 404, error: 'That invoice has no job.' };
  const pm = pmOf(deps, data, p), id = idOf(r.id);
  if (!mayAct(who, { pmEmail: pm ? pm.email : '', pm: pm ? pm.name : '' }, pm)) return { ok: false, code: 403, error: 'Only the job\'s PM or an admin makes a lien notice.' };
  const w = draftOf(deps, data, p, r, arr(await deps.tplRead()), await deps.company(), today); delete w.dl;
  const by = s(who.name) || low(who.email);
  let out = null;
  await deps.listCas(list => {
    const x = list.find(y => s(y.id) === id);
    if (x && (OPEN[x.status] || x.status === 'sending')) { out = x; return undefined; }   /* already open (the system's draft or one made by hand) */
    if (x) {   /* sent before / closed: a new round, by hand */
      Object.assign(x, w, { status: 'draft', manual: true, round: (x.round || 1) + 1, todoId: '', edited: false, madeBy: by, updatedAt: at });
      ['sentAt', 'sentBy', 'pdfRef', 'doc', 'docPostedAt', 'docId', 'textSay', 'textBody', 'mailTodo', 'archived', 'closedAt', 'recheck', 'note'].forEach(k => { delete x[k]; });
      hist(x, at, by, 'Made by hand again (' + w.days + ' days past due)'); out = x; return list;
    }
    const rec = Object.assign({}, w, { status: 'draft', manual: true, round: 1, todoId: '', madeBy: by, createdAt: at, updatedAt: at, history: [] });
    hist(rec, at, by, 'Made by hand: ' + w.days + ' days past due (' + (LC.STATES[w.state] || w.state || 'state unknown') + ' template: ' + w.tplSource + ')');
    list.push(rec); out = rec; return list;
  });
  return out ? { ok: true, item: out } : { ok: false, code: 409, error: 'Could not make it — try again.' };
}

async function saveText(deps, id, who, text){
  const rec = await load(deps, id); if (!rec) return { ok: false, code: 404, error: 'That notice is not on the list any more.' };
  const c = await context(deps, rec); if (!mayAct(who, rec, c.pm)) return { ok: false, code: 403, error: 'Only the job\'s PM or an admin edits this notice.' };
  if (!OPEN[rec.status]) return { ok: false, code: 409, error: 'This notice was already ' + (rec.status === 'sent' ? 'sent' : rec.status) + '.' };
  const t = String(text == null ? '' : text).replace(/\r\n?/g, '\n').slice(0, 20000); if (!s(t)) return { ok: false, code: 400, error: 'The notice is empty.' };
  const at = iso(deps.now());
  const x = await patch(deps, id, y => { if (!OPEN[y.status]) return false; y.text = t; y.edited = true; y.editedBy = s(who.name) || low(who.email); y.updatedAt = at; hist(y, at, y.editedBy, 'Edited the notice'); });
  return x ? { ok: true, item: x, blanks: LC.blanks(x.text) } : { ok: false, code: 409, error: 'Could not save — try again.' };
}

async function notNow(deps, id, who, o){
  o = o || {};
  const rec = await load(deps, id); if (!rec) return { ok: false, code: 404, error: 'That notice is not on the list any more.' };
  const c = await context(deps, rec); if (!mayAct(who, rec, c.pm)) return { ok: false, code: 403, error: 'Only the job\'s PM or an admin decides this notice.' };
  if (!OPEN[rec.status]) return { ok: false, code: 409, error: 'This notice was already ' + (rec.status === 'sent' ? 'sent' : rec.status) + '.' };
  const today = central(deps.now()), at = iso(deps.now()), by = s(who.name) || low(who.email);
  let re = LC.ymd(o.recheck); if (!re || re <= today) re = LC.addDays(today, 7); if (LC.daysBetween(today, re) > 120) re = LC.addDays(today, 120);
  const note = clip(o.note, 500);
  const x = await patch(deps, id, y => { if (!OPEN[y.status]) return false; y.status = 'notnow'; y.recheck = re; y.note = note; y.notNowBy = by; y.notNowAt = at; y.updatedAt = at; hist(y, at, by, '✋ Not now (customer says they\'ll pay)' + (note ? ': ' + note : '') + ' — back on ' + re); });
  if (!x) return { ok: false, code: 409, error: 'Could not save — try again.' };
  try { await deps.tasksDone([s(rec.todoId)], 'not now — back on ' + re); } catch (e) {}
  try { await deps.jobLog(rec.pid, { id: 'LIEN_NN_' + rec.id + '_' + Date.parse(at), text: '📜 Lien notice — ✋ Not now by ' + by + ' (customer says they\'ll pay)' + (note ? ': ' + note : '') + '. Comes back ' + re + '. Invoice #' + rec.number + ' · ' + LC.usd(rec.amount) + ' · ' + rec.days + ' days past due.', by }); } catch (e) {}
  return { ok: true, item: x, recheck: re };
}

/* the text rules: never a commercial / GC job, never a commercial-bid number, never after STOP / declined / 🔕 */
async function textCheck(deps, c){
  if (LC.commercialJob(c.p)) return { no: 'commercial / GC job — never texted' };
  let ct = {}; try { ct = deps.contactOf(c.data, c.p) || {}; } catch (e) { ct = {}; }
  const ph = ph10(ct.phone); if (!ph) return { no: 'no mobile number on file' };
  let bid = {}; try { bid = (await deps.bidPhones()) || {}; } catch (e) { bid = {}; }
  if (bid[ph]) return { no: 'a commercial-bid number — never texted', ph };
  let opt = {}; try { opt = (await deps.optouts()) || {}; } catch (e) { opt = {}; }
  if (opt[ph]) return { no: 'the customer texted STOP', ph };
  let no = false; try { no = await deps.consentNo(ph); } catch (e) { no = false; }
  if (no) return { no: 'the customer declined texts', ph };
  let off = false; try { off = await deps.contactOff(ph); } catch (e) { off = false; }
  if (off) return { no: '🔕 texts are off for this customer', ph };
  return { ph };
}

async function approve(deps, id, who, o){
  o = o || {};
  const rec = await load(deps, id); if (!rec) return { ok: false, code: 404, error: 'That notice is not on the list any more.' };
  const c = await context(deps, rec); if (!mayAct(who, rec, c.pm)) return { ok: false, code: 403, error: 'Only the job\'s PM or an admin approves this notice.' };
  if (rec.status === 'sent' || rec.status === 'sending') return { ok: false, code: 409, already: true, error: 'This notice was already approved and sent.' };
  if (!OPEN[rec.status]) return { ok: false, code: 409, error: 'This notice is closed (' + rec.status + ').' };
  if (!c.r || !LC.countable(c.r) || !(LC.balanceOf(c.r) > 0)) return { ok: false, code: 409, paid: true, error: 'The invoice is paid (or no longer open) — nothing to send.' };
  const text = s(o.text) ? String(o.text).replace(/\r\n?/g, '\n').slice(0, 20000) : String(rec.text || '');
  const bl = LC.blanks(text); if (bl.length) return { ok: false, code: 400, blanks: bl, error: 'Fill the [[ ]] blanks first: ' + bl.slice(0, 4).join(' · ') + (bl.length > 4 ? ' …' : '') };
  const now = deps.now(), at = iso(now), today = central(now), by = s(who.name) || low(who.email);
  /* claim it: only one approve ever sends */
  const prev = rec.status;
  const claimed = await patch(deps, id, y => { if (!OPEN[y.status]) return false; y.status = 'sending'; y.sendingAt = at; y.sendingBy = by; });
  if (!claimed) return { ok: false, code: 409, already: true, error: 'This notice was already approved and sent.' };
  const tpl = LC.templateFor(rec.state, arr(await deps.tplRead())), company = await deps.company();
  let pdfRef = '';
  try { const buf = require('./liennotice-pdf.js').build({ company: { legalName: company.legalName, address: company.address, phone: company.phone, licenses: company.licenses, email: company.billingEmail }, text, title: 'Notice — ' + rec.customer });
    pdfRef = s(await deps.storePdf(buf, 'Notice — ' + rec.customer + ' — invoice ' + rec.number + '.pdf')); } catch (e) { pdfRef = ''; }
  if (!pdfRef) { await patch(deps, id, y => { y.status = prev; delete y.sendingAt; delete y.sendingBy; }); return { ok: false, code: 502, error: 'The PDF could not be saved — nothing was sent. Try again.' }; }
  const docName = 'Notice — past-due balance (invoice #' + rec.number + ').pdf';
  const doc = { id: 'pdoc_lien_' + s(rec.invId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) + '_' + (rec.round || 1), pid: s(rec.pid), name: docName, cat: 'Notice', kind: 'notice', genKind: 'lien_notice', source: 'generated',
    portalShare: true, noNotice: true /* the ONE text is the message — no "new in your portal" e-mail */, ref: pdfRef, type: 'application/pdf', uploaded: today, uploadedAt: at, savedAt: at, updatedAt: at, by: by + (rec.manual ? ' (sent lien notice)' : ' (approved lien notice)'), lienNoticeId: s(rec.id) };
  /* the one text */
  let say = '', body = '', held = '';
  const tc = await textCheck(deps, c);
  if (tc.no) say = 'not texted: ' + tc.no;
  else {
    let link = ''; try { link = s(await deps.portalLink(rec.pid, by)); } catch (e) { link = ''; }
    if (!link) say = 'not texted: the portal link could not be made';
    else {
      body = LC.textBody(LC.balanceOf(c.r), link);
      let r = null; try { r = await deps.sendText(tc.ph, body, 'customer', { kind: 'customer', pid: s(rec.pid), lienNotice: s(rec.id) }); } catch (e) { r = { ok: false, why: s(e && e.message) }; }
      if (r && r.ok) { held = s(r.held && r.held.releaseAt); say = held ? 'texted — held for the customer quiet hours, goes ' + held : 'texted'; }
      else say = 'text not sent: ' + s((r && (r.why || r.error || r.status)) || 'the send path refused it') + (r && r.paused ? ' (data-entry mode)' : '');
    }
  }
  /* the office: mail by certified mail / record it, when the template says so */
  let mailTodo = '';
  if (tpl.mail || tpl.record) {
    const what = [tpl.mail ? 'mail it by certified mail (return receipt)' : '', tpl.record ? 'record it' : ''].filter(Boolean).join(' and ');
    mailTodo = 'lienmail_' + s(rec.id) + '_' + (rec.round || 1);
    try { await deps.officeTodo(mailTodo, '📬 Lien notice sent — ' + what + ': ' + (rec.customer || 'customer') + ' · ' + LC.usd(rec.amount), (rec.job ? rec.job + ' · ' : '') + 'Sent by ' + by + ' (already approved — this is only the paper copy). The print-ready PDF is on the job (Documents → ' + docName + '). The CRM never files or records anything — this is for the office to do.',
      { kind: 'lien_mail', go: { pid: s(rec.pid) }, pdfRef, prio: 'high', office: true }); } catch (e) { mailTodo = ''; }
  }
  const fin = await patch(deps, id, y => { y.status = 'sent'; y.text = text; y.sentAt = at; y.sentBy = by; y.pdfRef = pdfRef; y.doc = doc; y.textSay = say; y.textBody = body; y.mailTodo = mailTodo; y.updatedAt = at; delete y.sendingAt; delete y.sendingBy;
    hist(y, at, by, (rec.manual ? '📜 Sent by hand' : '✅ Approved and sent') + ': portal document · ' + say + ' · PDF' + (mailTodo ? ' · office To-Do to ' + (tpl.mail ? 'mail' : '') + (tpl.mail && tpl.record ? ' / ' : '') + (tpl.record ? 'record' : '') : '')); });
  if (s(rec.todoId)) { try { await deps.tasksDone([s(rec.todoId)], 'approved and sent'); } catch (e) {} }
  try { await deps.jobLog(rec.pid, { id: 'LIEN_SENT_' + rec.id + '_' + (rec.round || 1), text: '📜 Lien notice ' + (rec.manual ? 'sent by hand by ' : 'approved and sent by ') + by + ': in the customer\'s portal (Documents → Notice), ' + say + ', print-ready PDF made' + (mailTodo ? ' (office To-Do to mail / record it)' : '') + '. Invoice #' + rec.number + ' · ' + LC.usd(rec.amount) + ' · ' + rec.days + ' days past due.', by, body }); } catch (e) {}
  return { ok: true, item: fin, doc, pdfRef, text: { say, body, sent: /^texted/.test(say) }, mailTodo };
}
async function docPosted(deps, id, docId){ const at = iso(deps.now()); const x = await patch(deps, id, y => { if (y.status !== 'sent' || y.docPostedAt) return false; y.docPostedAt = at; y.docId = s(docId); }); return { ok: true, item: x }; }

/* ── the list the page shows ── */
async function view(deps, who){
  const data = await deps.data(), saved = arr(await deps.tplRead()), today = central(deps.now());
  const list = arr(await deps.listRead());
  const items = list.filter(x => OPEN[x.status] || x.status === 'sending' || (x.status === 'sent' && LC.daysBetween(LC.ymd(x.sentAt) || today, today) <= 30)).map(x => {
    const p = arr(data.projects).find(y => s(y.id) === s(x.pid)) || null, pm = p ? pmOf(deps, data, p) : null;
    if (!(who.admin || who.office || mayAct(who, x, pm))) return null;
    const tpl = LC.templateFor(x.state, saved);
    return Object.assign({}, x, { canAct: mayAct(who, x, pm), blanks: LC.blanks(x.text), deadline: LC.deadline(tpl, p, today), tplApproved: tpl.attorneyApproved === true, tplMail: !!tpl.mail, tplRecord: !!tpl.record, recheckDefault: LC.addDays(today, 7) });
  }).filter(Boolean);
  return { ok: true, items, today, admin: !!who.admin, templates: LC.allTemplates(saved), fields: LC.FIELDS };
}
async function templates(deps){ const saved = arr(await deps.tplRead()); return { ok: true, templates: LC.allTemplates(saved), fields: LC.FIELDS, builtin: Object.keys(LC.BUILTIN) }; }
async function saveTemplate(deps, who, t){
  if (!who || !who.admin) return { ok: false, code: 403, error: 'Only an admin changes the lien templates.' };
  const st = s(t && t.state).toUpperCase(); if (!LC.STATES[st]) return { ok: false, code: 400, error: 'Pick TN, MS or AR.' };
  const c = LC.cleanTpl(Object.assign({}, t, { updatedBy: s(who.name) || low(who.email), updatedAt: iso(deps.now()) }), st);
  const w = await deps.tplCas(list => list.filter(x => s(x.state).toUpperCase() !== st).concat([c]));
  return w && w.ok !== false ? Object.assign({ ok: true, saved: LC.templateFor(st, [c]) }, await templates(deps)) : { ok: false, code: 503, error: 'Could not save — try again.' };
}

/* ── the real I/O ── */
function realDeps(){
  const A = require('./auto-common.js'), C = () => A.core(), SA = () => require('./smsalert.js');
  const casOf = key => async mut => { const r = await C().kvListUpdate(key, l => { const n = mut(JSON.parse(JSON.stringify(l))); return n ? { list: n, check: () => true } : null; }); return { ok: !!(r && r.ok) }; };
  const readOf = key => async () => { const r = await C().kvListRead(key); return r ? r.list : []; };
  return {
    now: () => Date.now(),
    data: async () => require('./invhold.js').forCustomer(await C().crmData(true)),   /* patch ACCTANS: no notice on an invoice nobody approved */
    listRead: readOf(KEY), listCas: casOf(KEY), tplRead: readOf(TPL_KEY), tplCas: casOf(TPL_KEY),
    company: async () => { const B = require('./brand.js'); try { await B.refreshAddress(); } catch (e) {} return { legalName: B.BRAND.legalName, address: B.BRAND.address, phone: B.BRAND.phone, licenses: B.BRAND.licenses, billingEmail: B.billingEmail() }; },
    pmOf: (d, p) => C().pmOf(d, p),
    isOn: k => require('./automations.js').isOn(k),
    todo: async it => { const now = new Date().toISOString(); const item = { id: s(it.id), label: s(it.label), note: s(it.note), addedBy: s(it.by) || 'CRM (automatic)', addedAt: now, updatedAt: now, done: false, prio: it.prio || 'high', go: it.go, link: it.link, kind: it.kind, liennotice: it.liennotice };
      if (arr(it.assignees).length || (it.assignees || []).length) { item.assignees = (it.assignees || []).map(low).filter(Boolean); item.personal = true; item.shared = false; }
      const has = l => l.some(t => t && s(t.id) === item.id); const r = await C().kvListUpdate('gc_office_tasks', l => has(l) ? null : { list: l.concat([item]), check: has }); return !!(r && r.ok && !r.unchanged); },
    officeTodo: (id, label, note, extra) => C().officeTodo(id, label, note, extra),
    tasksDone: (ids, why) => SA()._D.tasksDone(ids, why),
    bell: (to, o) => require('./stafftext.js').bell(to, o),
    storePdf: async (buf, name) => { const st = await require('../bid-inbox.js')._lib.storeFile(buf, 'application/pdf', name); return st && st.ref || ''; },
    portalLink: async (pid, by) => { const t = await C().createFor(pid, 'lien notice: ' + s(by)); return t ? 'https://portal.grayco-cs.com/#t=' + t : ''; },
    contactOf: (d, p) => require('./custreach.js').contactOf(d, p),
    bidPhones: async () => { const out = {}; try { const L = require('../bid-inbox.js')._lib, LW = require('./lead-watch.js'); arr(await L.kvGet('gc_lead_inbox')).forEach(it => { const l = Object.assign({}, it.leadExtra || {}, it); if (!LW.isBid(l)) return; [it.contact && it.contact.phone, it.dueToPhone, l.dueToPhone, l.phone].forEach(v => { const p = ph10(v); if (p) out[p] = 1; }); }); } catch (e) {} return out; },
    optouts: async () => { try { return await SA()._D.optouts(); } catch (e) { return {}; } },
    consentNo: async ph => { try { return await SA()._D.consentNo(ph); } catch (e) { return false; } },
    contactOff: async ph => { try { const idx = await require('./contactpref.js').load(); return !!(idx && idx.phone && idx.phone[ph10(ph)]); } catch (e) { return false; } },
    sendText: (ph, body, tag, ctx) => SA().sendC(ph, body, tag, ctx),
    jobLog: async (pid, e) => { const has = l => l.some(m => m && s(m.id) === e.id); await C().kvListUpdate('gc_job_messages', l => has(l) ? null : { list: l.concat([{ id: e.id, pid: s(pid), authorId: 'gc:liennotice', authorName: '📜 Lien notice', text: e.text, at: new Date().toISOString(), source: 'liennotice', tags: [] }]), check: has }); }
  };
}
/* auto-wins.js part */
async function run(){ return sweep(realDeps()); }
module.exports = { KEY, TPL_KEY, AUTO_KEY, idOf, title, sweep, make, saveText, notNow, approve, docPosted, view, templates, saveTemplate, textCheck, mayAct, realDeps, run };
