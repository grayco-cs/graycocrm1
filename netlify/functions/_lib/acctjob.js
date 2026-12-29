/* acctjob.js — patch ACCTJOB: ACCOUNT JOBS, a running list of small jobs (work orders) for one property / client account.
   Owner (12/4): "<an apartment complex> has small items to be fixed, it's an account … i dont want to make a hundred projects for 200$ jobs,
   property manager things like that — can we just have a running list of projects for them, once its a good size project we can separate
   them … all invoices will be separate but all the info is under 1 project, each one of the tasks can be invoiced separate and can be
   progressed separate for the portal".
   The page carries this file word for word (window._gcAcctJob.AJ); the server (portal.js, _lib/subinv.js, _lib/money-mail.js) requires it.
   DATA (on the job itself — nothing new in the cloud):
     job.acctJob = true, job.acctSince, job.acctBy                         the job is an account (a running list)
     job.workOrders = [{ id: 'WO-3', title, unit, what, requestedAt, requestedBy, pm, crew, status ('new'|'scheduled'|'in_progress'|'done'),
       price (blank until a person types it), schedDate, doneAt, notes, files: [{ ref, name, type, at, by }], from: { kind, id },
       movedTo: { pid, name, at, by } (split into its own job — kept, archived), archived, log: [{ at, by, what }], createdAt, createdBy }]
     invoice.woId / woTitle   — a normal client invoice on the account job, for one work order (A/R, payments, the portal, QuickBooks as any)
     expense.woId / woTitle   — a job cost tagged to a work order (optional); a sub or supplier bill the same way
     patch ACCTNOW: workOrder.address (its own place; blank = the account's) and doneAt typed; project.acctPid = a big project a person put on an
     account (it stays an ordinary project with its own money; the account only lists it)
   'invoiced' / 'paid' are never typed: a work order is invoiced when an invoice names it, paid when every one of them is paid. */
var PT = (typeof window !== 'undefined' && window.GCPmTrackCore) || (typeof require === 'function' ? require('./pmtrack.js') : null);
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = typeof v === 'number' ? v : parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(n){ return Math.round((Number(n) || 0) * 100) / 100; }
function ymd(v){ var m = /^(\d{4}-\d{2}-\d{2})/.exec(s(v)); return m ? m[1] : ''; }
function clip(v, n){ v = s(v); return v.length > n ? v.slice(0, n - 1) + '…' : v; }

var STEPS = ['new', 'scheduled', 'in_progress', 'done'];
var STATUSES = STEPS.concat(['invoiced', 'paid']);
var LABEL = { 'new': 'New', scheduled: 'Scheduled', in_progress: 'In progress', done: 'Done', invoiced: 'Invoiced', paid: 'Paid', moved: 'Moved to its own job' };
var CUST = { 'new': 'Received', scheduled: 'Scheduled', in_progress: 'In progress', done: 'Done', invoiced: 'Invoiced', paid: 'Paid', moved: 'Moved to its own project' };

function isAcct(p){ return !!(p && p.acctJob === true && p.deleted !== true); }
function gone(p){ return !p || p.deleted === true || p.archived === true || !!s(p.mergedInto) || /^(archived|deleted|lost|cancell?ed|declined|merged)$/i.test(s(p.status)); }
/* the job's work orders: open ones (all = also moved / archived) */
function list(p, all){ return arr(p && p.workOrders).filter(function(w){ return s(w.id) && (all || (!w.archived && !w.movedTo)); }); }
function get(p, id){ return arr(p && p.workOrders).filter(function(w){ return s(w.id) === s(id); })[0] || null; }
/* patch ACCTNOW: where it is: the unit and its own address */
function placeOf(w){ return [s(w && w.unit), s(w && w.address)].filter(Boolean).join(', '); }
/* two people added a small job at the same moment and both got the same number: the later one gets the next free number, the same on every computer */
function apart(mine, theirs){
  var key = function(w){ return s(w.createdAt) + '|' + s(w.createdBy); }, a = arr(mine).slice(), b = arr(theirs).slice(), all = [], seen = {};
  a.concat(b).forEach(function(w){ if (!s(w.createdAt) || !/^WO-\d+$/.test(s(w.id))) return; var k = key(w); if (!seen[k]) { seen[k] = { k: k, id: s(w.id), at: s(w.createdAt) }; all.push(seen[k]); } else if (nr(w.id) > nr(seen[k].id)) seen[k].id = s(w.id); });
  function nr(id){ return +(/(\d+)$/.exec(s(id)) || [0, 0])[1]; }
  var top = Math.max.apply(null, [0].concat(a.concat(b).map(function(w){ return nr(w.id); }))), used = {}, moved = false;
  all.sort(function(x, y){ return x.at < y.at ? -1 : x.at > y.at ? 1 : x.k < y.k ? -1 : 1; }).forEach(function(x){ if (used[x.id]) { x.id = 'WO-' + (++top); moved = true; } used[x.id] = 1; });
  var fix = function(l){ return l.map(function(w){ var x = seen[key(w)]; return x && s(w.createdAt) && x.id !== s(w.id) ? Object.assign({}, w, { id: x.id }) : w; }); };
  return { mine: fix(a), theirs: fix(b), moved: moved };
}
function nextId(p){ var n = 0; arr(p && p.workOrders).forEach(function(w){ var m = /^WO-(\d+)$/.exec(s(w.id)); if (m) n = Math.max(n, +m[1]); }); return 'WO-' + (n + 1); }

/* invoices */
function isClientInv(i){ var ty = low(i && i.type); return !!i && i.deleted !== true && !/^(sub|supplier|vendor|bill|expense)$/.test(ty) && !/void|deleted|cancel/.test(low(i.status)); }
/* patch MONEYFLOW: the one paid / owed rule (/onesource-core.js) — the page's window.GCOneSrc, the server's file */
function MF(){ return typeof window !== 'undefined' && window.GCOneSrc ? window.GCOneSrc.inv : require('../../../onesource-core.js').inv; }
function invPaid(i){
  if (!i) return false;
  if (s(i.paidDate) && i.paid !== false && !arr(i.payments).length && !/unpaid|partial/.test(low(i.status))) return true;
  return invAmt(i) > 0 ? MF().balance(i) <= 0.005 : MF().paid(i);
}
function invAmt(i){ return r2(num(i && (i.amt != null ? i.amt : (i.amount != null ? i.amount : i.total)))); }
/* patch ACCTBOARD: money received on one invoice, and one invoice for several small jobs (invoice.woIds; each line names its small job) */
function gotOf(i){ return r2(MF().got(i)); }   /* patch MONEYFLOW: the one paid / owed rule (the total and its rows are the same money) */
function owedOf(i){ return invPaid(i) ? 0 : r2(Math.max(0, MF().balance(i))); }
function hasWo(i, id){ return s(i.woId) === s(id) || (Array.isArray(i.woIds) && i.woIds.map(s).indexOf(s(id)) >= 0); }
function shared(i){ return Array.isArray(i && i.woIds) && i.woIds.length > 1; }
function partOf(i, w){
  if (!shared(i)) return invAmt(i);
  var L = arr(i.lines), v = function(l){ return num(l.amt != null ? l.amt : num(l.qty || 1) * num(l.rate)); }, all = L.reduce(function(a, l){ return a + v(l); }, 0), mine = L.filter(function(l){ return s(l.woId) === s(w.id); }).reduce(function(a, l){ return a + v(l); }, 0);
  return all > 0 ? r2(mine * invAmt(i) / all) : 0;   /* the invoice total was changed by hand: each part follows it */
}
function claims(w, i){ return Array.isArray(w.invoiceIds) && w.invoiceIds.indexOf(s(i.id)) >= 0; }   /* the small job that lists the invoice has it, also when its number changed */
/* patch ACCTTYPE: two list one invoice (their numbers were changed): it is the one the invoice names */
function named(p, w, i){ var t = s(i.woTitle), is = function(x){ return clip(s(x.title), 120) === t; }; return shared(i) || !t || is(w) || !arr(p.workOrders).some(function(x){ return x !== w && is(x) && (claims(x, i) || hasWo(i, x.id)); }); }
function invsOf(p, w, invoices){ var pid = s(p && p.id); return arr(invoices).filter(function(i){ return isClientInv(i) && (claims(w, i) || hasWo(i, w.id) && !arr(p.workOrders).some(function(x){ return x !== w && s(x.id) !== s(w.id) && claims(x, i); })) && s(i.pid || i.projectId || i.jobId) === pid && named(p, w, i); }); }
/* patch ACCTNOW: one small job's money: invoiced (no drafts), received, still owed; its part of an invoice that covers several */
function moneyOf(p, w, invoices){
  var m = { invoiced: 0, paid: 0, owed: 0, draft: 0 };
  invsOf(p, w, invoices).forEach(function(i){
    var a = partOf(i, w), full = invAmt(i), k = shared(i) ? (full > 0 ? a / full : 0) : 1, pd = invPaid(i);
    if (low(i.status) === 'draft' && !pd && !(gotOf(i) > 0)) { m.draft += a; return; }
    m.invoiced += a; m.paid += pd ? a : gotOf(i) * k; m.owed += owedOf(i) * k;
  });
  Object.keys(m).forEach(function(k){ m[k] = r2(m[k]); }); return m;
}
/* the big projects of an account: the ones a person put on it, and the ones made out of a small job */
function linked(p, projects){ return arr(projects).filter(function(j){ return s(j.id) !== s(p && p.id) && !isAcct(j) && !gone(j) && (s(j.acctPid) ? s(j.acctPid) === s(p.id) : !!j.fromWorkOrder && s(j.fromWorkOrder.pid) === s(p.id)); }); }
/* the work order's state: moved › paid (every invoice paid) › invoiced (an invoice names it) › what a person set */
function statusOf(p, w, invoices){
  if (!w) return 'new';
  if (w.movedTo && s(w.movedTo.pid)) return 'moved';
  var iv = invsOf(p, w, invoices);
  if (iv.length) return iv.every(invPaid) ? 'paid' : 'invoiced';
  return STEPS.indexOf(s(w.status)) >= 0 ? s(w.status) : 'new';
}
/* money per work order and the account's totals = the sum of its work orders (job costs not tagged to one are shown apart) */
function totals(p, invoices, expenses){
  var out = { open: 0, done: 0, price: 0, invoiced: 0, paid: 0, owed: 0, cost: 0, untaggedCost: 0, byWo: {} };
  var pid = s(p && p.id);
  list(p, true).forEach(function(w){
    if (w.movedTo) return;
    var iv = invsOf(p, w, invoices), st = statusOf(p, w, invoices);
    var c = arr(expenses).filter(function(e){ return s(e.woId) === s(w.id) && s(e.pid || e.jobId || e.projectId) === pid && e.deleted !== true; }).reduce(function(t, e){ return t + num(e.amt != null ? e.amt : e.amount); }, 0);
    var t = { price: s(w.price) === '' ? null : r2(num(w.price)), invoiced: r2(iv.reduce(function(a, i){ return a + partOf(i, w); }, 0)), paid: moneyOf(p, w, invoices).paid, owed: moneyOf(p, w, invoices).owed, cost: r2(c), status: st, invoices: iv.map(function(i){ return s(i.id); }) };
    out.byWo[s(w.id)] = t;
    if (w.archived) return;
    if (/^(new|scheduled|in_progress)$/.test(st)) out.open++; else out.done++;
    out.price += t.price || 0; out.invoiced += t.invoiced; out.paid += t.paid; out.owed += t.owed; out.cost += t.cost;
  });
  out.untaggedCost = r2(arr(expenses).filter(function(e){ return s(e.pid || e.jobId || e.projectId) === pid && !s(e.woId) && e.deleted !== true; }).reduce(function(t, e){ return t + num(e.amt != null ? e.amt : e.amount); }, 0));
  ['price', 'invoiced', 'paid', 'owed', 'cost'].forEach(function(k){ out[k] = r2(out[k]); });
  return out;
}

/* ── which work order a piece of text names (an e-mailed invoice, a bill): "WO-3" / "work order 3" › the unit ("Unit 4B", "Apt 4B",
   "#4B") › every word of its title (2+ words of 4+ letters). Only one may fit; open ones first. ── */
var STOP = /^(with|from|that|this|have|will|need|needs|work|order|unit|apartment|apartments|apt|repair|repairs|replace|fix|fixed|invoice|grayco|construction|services|please|thanks)$/;
function words(t){ return low(t).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function(w){ return w.length >= 4 && !STOP.test(w); }); }
function unitKey(u){ var m = /(?:^|\b)(?:unit|apt|apartment|suite|ste|bldg|building|#)\s*#?\s*([a-z]?\d+[a-z]?|[a-z]\d*)\b/i.exec(s(u)); if (m) return low(m[1]); var t = low(u).replace(/[^a-z0-9]/g, ''); return /^[a-z]?\d+[a-z]?$/.test(t) ? t : ''; }
function unitIn(text, key){
  if (!key) return false;
  var rx = new RegExp('(?:\\b(?:unit|apt|apartment|suite|ste|bldg|building)\\s*#?\\s*|#\\s*)' + key.replace(/[^a-z0-9]/g, '') + '(?![a-z0-9])', 'i');
  return rx.test(s(text));
}
function woFor(p, text){
  var t = s(text); if (!t || !p) return null;
  var ws = list(p, true).filter(function(w){ return !w.movedTo && !w.archived; });
  if (!ws.length) return null;
  var m = /\b(?:wo|w\/o|work\s*order)\s*[-#:]?\s*(\d{1,4})\b/i.exec(t);
  if (m) { var w0 = ws.filter(function(w){ return s(w.id) === 'WO-' + (+m[1]); })[0]; if (w0) return { id: s(w0.id), title: s(w0.title), why: 'the invoice names ' + s(w0.id) }; }
  var byUnit = ws.filter(function(w){ return unitIn(t, unitKey(w.unit)); });
  if (byUnit.length === 1) return { id: s(byUnit[0].id), title: s(byUnit[0].title), why: 'the invoice names ' + s(byUnit[0].unit) };
  var tw = words(t), pool = byUnit.length > 1 ? byUnit : ws;
  var hits = pool.filter(function(w){ var k = words(w.title); return k.length >= 2 && k.every(function(x){ return tw.indexOf(x) >= 0; }); });
  if (hits.length === 1) return { id: s(hits[0].id), title: s(hits[0].title), why: 'the invoice names "' + clip(hits[0].title, 60) + '"' + (byUnit.length > 1 ? ' at ' + s(hits[0].unit) : '') };
  return null;
}

/* ── is this new lead / appointment / job / intake at an account? the same street address (another unit is fine), the same customer
   (customer id, or the customer's name), or the account contact's phone / e-mail ── */
function contactsOf(r){
  var ph = [], em = [];
  ['phone', 'clientPhone', 'customerPhone', 'contactPhone', 'mobile', 'cell', 'acctPhone'].forEach(function(f){ var k = PT ? PT.phoneKey(r && r[f]) : ''; if (k) ph.push(k); });
  ['email', 'clientEmail', 'customerEmail', 'contactEmail', 'acctEmail'].forEach(function(f){ var k = PT ? PT.emailKey(r && r[f]) : ''; if (k) em.push(k); });
  return { ph: ph, em: em };
}
function addrsOf(r){ return ['address', 'jobAddress', 'siteAddress', 'propertyAddress', 'serviceAddress'].map(function(f){ return s(r && r[f]); }).filter(Boolean); }
function custName(r){ return s(r && (r.client || r.clientName || r.customerName || (typeof r.customer === 'string' ? r.customer : '') || r.company)); }
function matchAcct(rec, p){
  if (!rec || !p || !PT) return '';
  var a = addrsOf(rec), b = addrsOf(p);
  if (a.some(function(x){ return b.some(function(y){ return PT.sameAddr(x, y) || PT.nearAddr(x, y); }); })) return 'address';
  if (s(rec.customerId) && s(rec.customerId) === s(p.customerId)) return 'customer';
  var cn = custName(rec), pn = custName(p);
  if (cn && pn && (low(cn) === low(pn) || PT.sameName(cn, pn))) return 'customer';
  var x = contactsOf(rec), y = contactsOf(p);
  if (x.ph.some(function(k){ return y.ph.indexOf(k) >= 0; })) return 'phone';
  if (x.em.some(function(k){ return y.em.indexOf(k) >= 0; })) return 'e-mail';
  return '';
}
function acctFor(rec, projects){
  if (!rec || isAcct(rec) || rec.acctOfferNo === true || s(rec.acctPid) || (rec.fromWorkOrder && s(rec.fromWorkOrder.pid))) return null;   /* a job split from a work order is its own job on purpose */
  var out = [];
  arr(projects).forEach(function(p){ if (!isAcct(p) || gone(p) || s(p.id) === s(rec.id) || s(rec.mergedInto) === s(p.id)) return; var how = matchAcct(rec, p); if (how) out.push({ p: p, how: how }); });
  var rank = { address: 0, customer: 1, phone: 2, 'e-mail': 3 };
  out.sort(function(a, b){ return rank[a.how] - rank[b.how]; });
  return out[0] || null;
}
/* a work order made from a lead / appointment / job / pasted text that is at the account */
function unitFrom(addr){ var m = /\b(?:unit|apt|apartment|suite|ste|bldg|building)\s*#?\s*([a-z0-9-]{1,8})\b/i.exec(s(addr)) || /#\s*([a-z0-9-]{1,8})\b/i.exec(s(addr)); return m ? (/^#/.test(m[0]) ? 'Unit ' + m[1] : m[0].replace(/\s+/g, ' ')) : ''; }
function fromIntake(rec, kind, at, by){
  rec = rec || {};
  var what = s(rec.scope || rec.description || rec.message || rec.details || rec.desc);
  var title = s(rec.woTitle || rec.title || rec.subject) || clip(what.split(/[\n.!?]/)[0], 60) || clip(s(rec.name), 60) || 'Work order';
  var who = [s(rec.contactName || rec.client || rec.clientName || rec.name), s(rec.phone || rec.clientPhone), s(rec.email || rec.clientEmail)].filter(Boolean).join(' · ');
  return { title: clip(title, 80), unit: clip(s(rec.unit) || unitFrom(rec.address || rec.jobAddress), 160), what: clip(what, 2000), notes: clip(rec.notes, 4000), requestedAt: ymd(rec.createdAt || rec.receivedAt || rec.date || at) || ymd(at),
    requestedBy: clip(who, 160), from: { kind: s(kind), id: s(rec.id), at: s(at), by: s(by) } };
}
/* a clean work order out of what a person typed (nothing invented: price stays blank until a person types it) */
function clean(f, base){
  f = f || {}; var w = Object.assign({}, base || {});
  ['title', 'unit', 'address', 'what', 'requestedBy', 'pm', 'crew', 'notes', 'custPo'].forEach(function(k){ if (k in f) w[k] = clip(f[k], k === 'what' || k === 'notes' ? 4000 : k === 'title' ? 120 : 160); });
  ['requestedAt', 'schedDate', 'doneAt'].forEach(function(k){ if (k in f) w[k] = ymd(f[k]); });
  if ('price' in f) { var pr = s(f.price).replace(/[$,\s]/g, ''); w.price = pr === '' || !isFinite(+pr) ? '' : r2(+pr); }
  if ('status' in f && STEPS.indexOf(s(f.status)) >= 0) w.status = s(f.status);
  if (!s(w.title)) w.title = 'Work order';
  if (!w.status) w.status = 'new';
  if (!('price' in w)) w.price = '';
  return w;
}
function labelOf(w){ return s(w.id) + ' — ' + s(w.title) + (placeOf(w) ? ' (' + placeOf(w) + ')' : '') + (s(w.custPo) ? ' · your PO ' + s(w.custPo) : ''); }
/* patch YEARACCT: the day of an invoice for these small jobs: the last day the work was done when that was in an earlier year, else today */
function invDay(ws, at){
  var t = ymd(at) || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), L = arr(ws).map(function(w){ return ymd(w.doneAt); }), d = L.slice().sort().pop() || '';
  return L.length && L.every(Boolean) && d.slice(0, 4) < t.slice(0, 4) ? d : t;
}
/* one invoice for several small jobs: a line each, the same normal draft invoice (nothing is sent) */
function invoiceForMany(p, ws, o){
  o = o || {}; ws = arr(ws);
  if (!ws.length || ws.some(function(w){ return !(r2(num(w.price)) > 0); })) return null;
  if (ws.length === 1) return invoiceFor(p, ws[0], o);
  o = Object.assign({}, o, { date: ymd(o.date) || invDay(ws, o.at) });   /* patch YEARACCT */
  var x = invoiceFor(p, ws[0], o), ids = ws.map(function(w){ return s(w.id); }), pos = ws.map(function(w){ return s(w.custPo); }).filter(function(v, i, a){ return v && a.indexOf(v) === i; });
  x.woId = ''; x.woIds = ids; x.woUnit = ''; x.woTitle = clip(ws.map(function(w){ return s(w.title) + (placeOf(w) ? ' (' + placeOf(w) + ')' : ''); }).join(', '), 120);
  x.drawType = clip(ws.length + ' small jobs: ' + ids.join(', '), 120); x.desc = clip(ws.length + ' small jobs — ' + s(p.name) + ': ' + x.woTitle, 200);
  x.lines = ws.map(function(w){ var a = r2(num(w.price)); return { desc: clip(labelOf(w) + (s(w.what) ? ': ' + s(w.what) : ''), 400), qty: 1, rate: a, amt: a, woId: s(w.id) }; });
  x.amt = r2(x.lines.reduce(function(a, l){ return a + l.amt; }, 0)); if (pos.length === 1) x.custPo = pos[0]; else delete x.custPo;
  return x;
}
/* a client invoice for one work order (the CRM's normal invoice record; a draft — nothing is sent) */
function invoiceFor(p, w, o){
  o = o || {};
  var amt = r2(num(o.amt != null ? o.amt : w.price));
  if (!(amt > 0)) return null;
  var label = labelOf(w);
  var today = ymd(o.date) || ymd(o.at) || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  /* patch ACCTNOW: o.date / o.num / o.sent = an invoice they already have, typed in later with its own date (nothing is sent) */
  return Object.assign({ id: s(o.id) || 'INV' + Date.now() + 'W' + s(w.id).replace(/\D/g, ''), pid: s(p.id), type: 'client', drawType: clip('Work order ' + label, 120), desc: clip('Work order ' + label + ' — ' + s(p.name), 200),
    lines: [{ desc: clip(label + (s(w.what) ? ': ' + s(w.what) : ''), 400), qty: 1, rate: amt, amt: amt, woId: s(w.id) }],
    amt: amt, date: today, due: '', status: 'draft', po: s(p.autoPO || p.po), client: s(p.client || p.customer), created: today, woId: s(w.id), woTitle: clip(s(w.title), 120), woUnit: clip(placeOf(w), 160), custPo: s(w.custPo) || undefined,
    by: s(o.by), savedAt: s(o.at), updatedAt: s(o.at) }, s(o.num) ? { invNum: clip(o.num, 40) } : {}, o.sent ? { status: 'sent', sentDate: today, sentHow: 'already had it' } : {});
}
/* "Split into its own job": a normal job with the account's customer / address / PM, the work order's notes / files linked */
function splitJob(p, w, o){
  o = o || {};
  var at = s(o.at) || new Date().toISOString();
  var notes = ['From work order ' + s(w.id) + ' on ' + s(p.name) + (s(p.autoPO) ? ' (PO ' + s(p.autoPO) + ')' : ''), s(w.what), s(w.notes) ? 'Notes: ' + s(w.notes) : '', s(w.requestedBy) ? 'Asked by: ' + s(w.requestedBy) + (s(w.requestedAt) ? ' on ' + s(w.requestedAt) : '') : ''].filter(Boolean).join('\n');
  var j = { id: s(o.id) || 'PRJ' + Date.now().toString(36).toUpperCase() + 'WO', name: clip(s(p.client || p.name) + ' – ' + s(w.title) + (placeOf(w) ? ' (' + placeOf(w) + ')' : ''), 120),
    client: s(p.client), clientName: s(p.clientName), clientPhone: s(p.clientPhone), clientEmail: s(p.clientEmail), customerId: s(p.customerId), company: s(p.company),
    address: s(w.address) ? s(w.address) + (s(w.unit) ? ', ' + s(w.unit) : '') : s(p.address) + (s(w.unit) && low(p.address).indexOf(low(w.unit)) < 0 ? ', ' + s(w.unit) : ''), jobAddress: s(w.address) || s(p.jobAddress), type: s(p.type) || 'Commercial', pm: s(w.pm) || s(p.pm),
    status: 'bidding', stage: 'Bidding', contract: s(w.price) === '' ? 0 : r2(num(w.price)), pct: 0, scope: s(w.what), notes: notes, created: at.slice(0, 10), createdAt: at, updatedAt: at, createdBy: s(o.by),
    createdFrom: 'work order ' + s(w.id) + ' on ' + s(p.name), source: 'account work order',
    fromWorkOrder: { pid: s(p.id), po: s(p.autoPO || p.po), acct: s(p.name), woId: s(w.id), title: s(w.title), unit: s(w.unit), files: arr(w.files).slice(0, 60), at: at, by: s(o.by) } };
  ['companyId', 'coId', 'sharedWith', 'leadSource', 'commissionSource', 'graycoOrigin', 'leadIsMine', 'broughtInBy', 'leadOwner', 'ownLead', 'howHeard', 'portalCompany', 'gcCompany', 'isCommercial'].forEach(function(k){ if (p[k] !== undefined && j[k] === undefined) j[k] = p[k]; });
  return j;
}

/* ── the customer's portal: the account's work orders with their own status and invoice — never a price that was not invoiced, a note,
   the crew, a cost, a file or anything about a sub. invById: the portal's own invoice rows (only invoices the customer may see) ── */
function custView(p, invoices, invById){
  if (!isAcct(p)) return null;
  invById = invById || {};
  var out = list(p, true).filter(function(w){ return !w.archived || w.movedTo; }).map(function(w){
    var st = statusOf(p, w, invoices);
    var inv = invsOf(p, w, invoices).map(function(i){ var x = invById[s(i.id)]; if (!x || !shared(i)) return x; var a = partOf(i, w);
      return { id: x.id, number: x.number, amount: a, balance: x.balance > 0 && !(gotOf(i) > 0) ? a : 0, status: x.status }; }).filter(Boolean);   /* one invoice for several: this job's own part */
    return { id: clip(w.id, 20), title: clip(w.title, 120), unit: clip(placeOf(w), 160), what: clip(w.what, 400), status: CUST[st] || 'Received', state: st,
      requested: ymd(w.requestedAt || w.createdAt), scheduled: ymd(w.schedDate), done: ymd(w.doneAt),
      movedTo: w.movedTo ? clip(w.movedTo.name, 120) : '', invoices: inv.map(function(x){ return { id: x.id, number: x.number, amount: x.amount, balance: x.balance, status: x.status }; }) };
  });
  out.sort(function(a, b){ var o = { 'new': 0, scheduled: 1, in_progress: 2, done: 3, invoiced: 4, paid: 5, moved: 6 }; return (o[a.state] - o[b.state]) || (a.requested < b.requested ? 1 : -1); });
  return out.slice(0, 200);
}

var API = { STEPS: STEPS, STATUSES: STATUSES, LABEL: LABEL, CUST: CUST, isAcct: isAcct, gone: gone, list: list, get: get, nextId: nextId, placeOf: placeOf, apart: apart, moneyOf: moneyOf, linked: linked, isClientInv: isClientInv, invPaid: invPaid, invsOf: invsOf,
  statusOf: statusOf, totals: totals, woFor: woFor, unitKey: unitKey, matchAcct: matchAcct, acctFor: acctFor, fromIntake: fromIntake, unitFrom: unitFrom, clean: clean, invoiceFor: invoiceFor, invoiceForMany: invoiceForMany, invDay: invDay, gotOf: gotOf, owedOf: owedOf, partOf: partOf, shared: shared, invAmt: invAmt,
  splitJob: splitJob, custView: custView };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
