/* ============================================================================
   GrayCo — THE PO PAPER ON THE SERVER (patch POPAPER).   netlify/functions/_lib/po-send.js

   Used by portal.js (✅ Approve of a "🚚 Purchase order" item, kind supplier_po) and by popaper.js (the CRM's PO screen):
     ctxFor(core, po)        → { job, vendor, company, all } for _lib/popaper.js model()
     before(core, item)      → the supplier PDF for the approval's e-mail. REFUSES (nothing is sent) when the PO is gone, already
                               sent, voided, or has a blank quantity / no lines. Locks the PO number (paperNo) first.
     after(core, item, now, c) → the PO becomes "sent" (sentAt, sentBy = the approver), and the exact PDF that went out is kept in the
                               CRM's file storage (crm-files/<sha256>.pdf) on the PO (paper{ref,…}); the CRM page files it in the
                               job's documents ("Purchase orders", internal — never in the customer portal).
   Prices: the supplier copy carries NO price unless the owner ticked "include agreed unit prices" on that PO (popaper.js).
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const P = require('./popaper.js');
const KEY = 'gc_supplier_pos';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function sbUrl(){ return String(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svc(){ return String(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''); }

const D = {   /* tests swap these */
  pdf: function(m){ return require('./po-pdf.js').build(m); },
  company: function(){ try { const B = require('./brand.js'); return { name: B.BRAND.name, address: B.BRAND.address, phone: B.BRAND.phone, email: 'orders@grayco-cs.com', licenses: B.BRAND.licenses }; } catch (e) { return { name: 'GrayCo Construction Services' }; } },
  store: async function(buf){
    const hash = crypto.createHash('sha256').update(buf).digest('hex'), name = hash + '.pdf';
    const k = svc(); if (!k) throw new Error('no service key');
    const r = await fetch(sbUrl() + '/storage/v1/object/crm-files/' + name, { method: 'POST', headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/pdf', 'x-upsert': 'true' }, body: buf });
    if (!r.ok && r.status !== 409) throw new Error('storage ' + r.status);
    return { ref: 'sb:crm-files/' + name, sha256: hash, size: buf.length };
  }
};

async function ctxFor(core, po, all){
  let data = {}; try { data = await core.crmData(true); } catch (e) {}
  let vend = []; try { vend = arr((await core.kvRead(['vendors'])).vendors); } catch (e) {}
  const job = core.findProject ? core.findProject(data, po.pid) : arr(data.projects).find(function(p){ return s(p.id) === s(po.pid); });
  const v = vend.find(function(x){ return (s(po.vendorId) && s(x.id) === s(po.vendorId)) || low(x.name || x.company) === low(po.supplier); }) || null;
  return { job: job || {}, vendor: v || {}, company: D.company(), all: all || [po], data: data };
}
function poIdOf(item){ return s(item && item.meta && item.meta.poId); }
function bodyEdited(item){ return (item.edits || []).some(function(e){ return (e.fields || []).indexOf('body') >= 0; }); }

async function before(core, item){
  const poId = poIdOf(item);
  if (!poId) return { ok: true, skip: true };   /* an old card with no PO id: the e-mail goes as it was */
  let all = []; try { all = arr((await core.kvRead([KEY]))[KEY]); } catch (e) { return { ok: false, error: 'Could not read the PO list — not sent. Try again.' }; }
  const po = all.find(function(x){ return s(x.id) === poId; });
  if (!po) return { ok: false, error: 'This PO is no longer in the CRM — not sent.' };
  const st = P.status(po);
  if (st === 'void') return { ok: false, error: 'PO ' + s(po.poNo) + ' was voided — not sent.' };
  if (st !== 'draft') return { ok: false, error: 'PO ' + s(po.paperNo || po.poNo) + ' was already sent — not sent again.' };
  const blank = P.blankQty(po);
  if (!arr(po.items).length) return { ok: false, error: 'PO ' + s(po.poNo) + ' has no lines — not sent.' };
  if (blank) return { ok: false, blocked: true, error: 'PO ' + s(po.poNo) + ': ' + blank + ' line' + (blank === 1 ? ' has' : 's have') + ' no quantity — enter qty on the PO (🚚 PO paper) before it can be sent. Nothing was sent.' };
  /* lock the number (never reused: one more than the highest ever used on the job) */
  let no = s(po.paperNo);
  if (!no) {
    const c0 = await ctxFor(core, po, all); no = P.numberFor(po, all, c0.job);
    const w = await core.kvListUpdate(KEY, function(l){ const x = l.find(function(y){ return s(y.id) === poId; }); if (!x) return null; if (s(x.paperNo)) { no = s(x.paperNo); return null; }
      no = P.numberFor(x, l, c0.job); x.paperNo = no; x.updatedAt = new Date().toISOString(); return { list: l, check: function(a){ const z = a.find(function(y){ return s(y.id) === poId; }); return !!(z && s(z.paperNo)); } }; });
    if (!w || !w.ok) return { ok: false, error: 'The PO list is busy — not sent. Try again.' };
    po.paperNo = no;
  }
  const ctx = await ctxFor(core, po, all);
  const approver = (item.approvals || []).slice(-1)[0] || {};
  const m = P.model(po, Object.assign({}, ctx, { approvedBy: s(approver.by || approver.name), approvedAt: new Date().toISOString() }), { copy: 'supplier', today: new Date().toISOString().slice(0, 10) });
  let buf; try { buf = D.pdf(m); } catch (e) { return { ok: false, error: 'Could not make the PO PDF — not sent (' + s(e && e.message).slice(0, 80) + ').' }; }
  return { ok: true, poId: poId, no: no, buf: buf, model: m, att: { filename: P.filename(m), content: buf.toString('base64') },
    html: bodyEdited(item) ? null : P.emailHtml(m), subject: 'Purchase order ' + no + ' — ' + m.company.name };
}
async function after(core, item, now, c){
  if (!c || !c.poId) return { ok: true, skip: true };
  let paper = null; try { paper = Object.assign(await D.store(c.buf), { name: c.att.filename, at: now }); } catch (e) { paper = { error: s(e && e.message).slice(0, 80), name: c.att.filename, at: now }; }
  const approver = (item.approvals || []).slice(-1)[0] || {};
  const w = await core.kvListUpdate(KEY, function(l){ const x = l.find(function(y){ return s(y.id) === c.poId; }); if (!x) return null;
    x.status = 'sent'; x.sentAt = now; x.sentBy = s(approver.by || approver.name) || 'Approvals'; x.sentTo = s(item.to); x.paperNo = c.no; x.paper = paper; x.updatedAt = now;
    x.history = arr(x.history).concat([{ at: now, to: 'sent', by: x.sentBy }]).slice(-40);
    return { list: l, check: function(a){ const z = a.find(function(y){ return s(y.id) === c.poId; }); return !!(z && z.status === 'sent'); } }; });
  return { ok: !!(w && w.ok), paper: paper };
}
module.exports = { before: before, after: after, ctxFor: ctxFor, KEY: KEY, _D: D };
