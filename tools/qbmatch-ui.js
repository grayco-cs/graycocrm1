/* ============================================================================
   GrayCo — 🔗 IMPORT & MATCH (patch QBMATCH, owner 12/16).   /qbmatch-ui.js
   The rules: /qbmatch-core.js (window._gcQbmCore). Loaded by index.html (tools/patch_QBMATCH.py), after the accounting import
   (patch QBCSV: window._gcQbMatch reads the reports, window._gcQbCsvImport.apply saves the records with ↩ Undo).

   For next week's one-time transfer from the accounting system, and safe re-runs after it:
     1. 💎 → 🔗 Import & match (admins + the office, by role): choose the exports (CSV / Excel, several at once). Before anything is
        saved: "✅ 98% matched automatically · 37 need office · totals match / ✗ off by $X on <job>".
     2. ✅ Import: the 100% rows go in (each record says how it matched: "matched by address + customer name"); the rest become
        "Check this match" cards for the office — in the ✅ Approvals tab, one row per customer, and on the 🔗 Check matches tab here:
        the row, the top 3 candidates with each key ✓ / ✗, ✅ This one · 🆕 Create new · ✖ Skip, and ✅ Approve the suggested ones for
        a whole customer at once.
     3. 📊 Reconcile: per customer and per job, to the cent, against the files' own totals. Not done until totals match or every
        difference has a card.
     4. History only: nothing is sent to customers, no reminders / thank-yous, no job stage moves, no customer-message approvals.
        Records made here are marked imported (importedHistory · noSend · noAutomations · historyOnly).
   Saved in gc_kv: gc_qbm_cards (the office cards), gc_qbm_ledger (accounting key → row hash: the same row never goes in twice),
   gc_qbm_runs (each import's report). No timers that call the cloud; it reads when the screen or the Approvals tab is opened.
   Console: _gcQbm.open() · _gcQbm.state()
   ========================================================================== */
(function(){
'use strict';
var W = window, D = document;
if (W._gcQbm) return;
var Q = W._gcQbmCore; if (!Q) { try { console.warn('[GC] QBMATCH: qbmatch-core.js did not load'); } catch (e) {} return; }
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ return Q.money(v); }
function nowIso(){ return new Date().toISOString(); }
function today(){ try { var o = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).forEach(function(p){ o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day; } catch (e) { return new Date().toISOString().slice(0, 10); } }
function lsGet(k){ try { return W.localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v){ try { W.localStorage.setItem(k, v); } catch (e) {} }
function warn(e){ try { console.warn('[GC QBMATCH]', e && e.message || e); } catch (x) {} }
function P(){ return W._gcQbMatch || null; }
function IMP(){ return W._gcQbCsvImport || null; }
function crm(){ return W._crm || {}; }
function me(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u) return u; } } catch (e) {} try { return JSON.parse(lsGet('grayco_user') || '{}') || {}; } catch (e) { return {}; } }
function myName(){ var u = me(); return s(u.name) || s(u.email).split('@')[0] || 'office'; }
function viewingAs(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
/* admins + the office, by role (never by name; never while "viewing as") */
function allowed(){
  if (viewingAs()) return false;
  try { if (typeof W.__gcAuthIsAdmin === 'function' && W.__gcAuthIsAdmin()) return true; } catch (e) {}
  try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {}
  var u = me(); return /^(admin|office)/i.test(s(u.role)) || /office/i.test(s(u.profile));
}

/* ── gc_kv (the tests swap in window._gcOT_kv) ── */
function sbBase(){ return s(lsGet('grayco_sb_url') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function kvGet(key){
  if (W._gcOT_kv) return Promise.resolve(W._gcOT_kv.get(key));
  var k = s(lsGet('grayco_sb_key')); if (!k || !W.fetch) return Promise.resolve(undefined);
  return W.fetch(sbBase() + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&select=value', { headers: { apikey: k }, cache: 'no-store' })
    .then(function(r){ return r && r.ok ? r.json() : undefined; }).then(function(rows){ if (!Array.isArray(rows)) return undefined; var v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }, function(){ return undefined; });
}
function kvPut(key, value){
  if (W._gcOT_kv) { W._gcOT_kv.put(key, value); return Promise.resolve(true); }
  var k = s(lsGet('grayco_sb_key')); if (!k || !W.fetch) return Promise.resolve(false);
  return W.fetch(sbBase() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: k, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key: key, value: value, updated_at: nowIso() }) }).then(function(r){ return !!(r && r.ok); }, function(){ return false; });
}

/* ── the CRM's lists (saved the way the accounting import saves them) ── */
var SETTER = { invs: '_setInvoices', expenses: '_setExpenses', projects: '_setProjects', customers: '_setCustomers', subs: '_setSubs' };
function memList(k){ return k === 'invs' ? (arr(crm().invs).length ? crm().invs : arr(crm().invoices)) : arr(crm()[k]); }
function getList(k){ var mem = memList(k); return Promise.resolve(W.idbGet ? W.idbGet(k) : null).then(function(v){ v = Array.isArray(v) ? v : []; return (v.length >= mem.length ? v : mem).slice(); }, function(){ return mem.slice(); }); }
function saveList(k, list, why){
  try { if (W._gcManualNow) W._gcManualNow(why || 'accounting import'); } catch (e) {}
  try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {}
  try { var f = W[SETTER[k]]; if (typeof f === 'function') f(list.slice()); } catch (e) { warn(e); }
  try { if (W._crm) { if (k === 'invs') { W._crm.invs = list; W._crm.invoices = list; } else W._crm[k] = list; } } catch (e) {}
  try { var up = W._supaUpsertNow || W._supaUpsert; if (up) up(k, list); } catch (e) {}
  later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
  return Promise.resolve(W.idbSet ? W.idbSet(k, list) : null).then(null, function(){});
}
function snapshot(){
  return Promise.all([getList('invs'), getList('expenses')]).then(function(L){
    return { projects: arr(crm().projects).filter(function(p){ return !p.deleted; }), customers: arr(crm().customers), subs: arr(crm().subs), vendors: arr(crm().vendors), changeOrders: arr(crm().changeOrders), invs: L[0], expenses: L[1] };
  });
}

/* ── state: the cards, the ledger, the runs ── */
var S = { cards: {}, ledger: {}, runs: [], loaded: 0, read: null, plan: null, rc: null, files: [], view: 'report', group: '', busy: false, msg: '', pick: {}, open: false };
function local(k){ try { return JSON.parse(lsGet(k) || 'null'); } catch (e) { return null; } }
function load(force){
  if (S.loaded && !force && Date.now() - S.loaded < 60000) return Promise.resolve(S);
  S.cards = Object.assign({}, obj(local('gc_qbm_cards')), S.cards); S.ledger = Object.assign({}, obj(local('gc_qbm_ledger')), S.ledger);
  return Promise.all([kvGet('gc_qbm_cards'), kvGet('gc_qbm_ledger'), kvGet('gc_qbm_runs'), S.read ? null : kvGet('gc_qbm_lastread')]).then(function(r){
    S.cards = mergeCards(S.cards, obj(r[0])); S.ledger = Object.assign({}, S.ledger, obj(r[1])); S.runs = Array.isArray(r[2]) ? r[2] : S.runs;
    if (!S.read && r[3] && Array.isArray(r[3].rows)) { S.read = { files: arr(r[3].files), rows: r[3].rows, totals: arr(r[3].totals), contacts: [], dupInFiles: 0, saved: true }; S.imported = true; S.view = S.view || 'report'; }
    S.loaded = Date.now(); keepLocal(); return S;
  }, function(){ S.loaded = Date.now(); return S; });
}
/* two copies of the cards → one: a decided card stays decided (the later decision wins) */
function mergeCards(a, b){
  var out = Object.assign({}, a);
  Object.keys(b).forEach(function(id){ var x = out[id], y = b[id]; if (!x) { out[id] = y; return; } if (!y) return;
    if (x.status === 'open' && y.status !== 'open') out[id] = y; else if (x.status !== 'open' && y.status === 'open') return; else if (s(y.at) > s(x.at)) out[id] = y; });
  return out;
}
function keepLocal(){ try { lsSet('gc_qbm_cards', JSON.stringify(S.cards)); lsSet('gc_qbm_ledger', JSON.stringify(S.ledger)); } catch (e) {} }
function saveState(changedCards, ledgerAdd, run){
  keepLocal();
  return Promise.all([
    kvGet('gc_qbm_cards').then(function(cur){ var m = mergeCards(obj(cur), changedCards || {}); Object.keys(changedCards || {}).forEach(function(id){ m[id] = changedCards[id]; }); S.cards = mergeCards(S.cards, m); return kvPut('gc_qbm_cards', m); }),
    ledgerAdd && Object.keys(ledgerAdd).length ? kvGet('gc_qbm_ledger').then(function(cur){ var m = Object.assign({}, obj(cur), ledgerAdd); S.ledger = Object.assign({}, S.ledger, ledgerAdd); return kvPut('gc_qbm_ledger', m); }) : null,
    run ? kvGet('gc_qbm_runs').then(function(cur){ var l = (Array.isArray(cur) ? cur : []).filter(function(x){ return x && x.id !== run.id; }); l.unshift(run); S.runs = l.slice(0, 30); return kvPut('gc_qbm_runs', S.runs); }) : null
  ]).then(function(){ keepLocal(); refreshApx(); });
}
function openCards(){ return Object.keys(S.cards).map(function(k){ return S.cards[k]; }).filter(function(c){ return c && c.status === 'open'; }); }

/* ── reading the files ── */
function readFile(f){
  if (f && typeof f.text === 'string' && !f.arrayBuffer) return Promise.resolve({ name: s(f.name) || 'file.csv', text: f.text });
  var imp = IMP(); if (imp && imp.read) return imp.read(f).then(function(t){ return { name: s(f.name), text: t }; });
  return (typeof f.text === 'function' ? f.text() : Promise.resolve('')).then(function(t){ return { name: s(f.name), text: t }; });
}
/* files ([File] or [{ name, text }]) → the preview (nothing saved) */
function preview(files){
  if (!P()) return Promise.reject(new Error('The accounting import reader is not loaded on this page yet — reload and try again.'));
  var list = Array.prototype.slice.call(files || []).filter(Boolean);
  return Promise.all([load(), Promise.all(list.map(readFile))]).then(function(r){
    S.files = r[1]; S.read = Q.readFiles(S.files, P()); S.imported = false;
    return snapshot();
  }).then(function(snap){
    S.plan = Q.plan(S.read, { crm: snap, ledger: S.ledger, cards: S.cards, today: today() }, P());
    var cards = Object.assign({}, S.cards); planCards(S.plan).forEach(function(c){ cards[c.id] = c; });
    S.plan.counts.openCards = Object.keys(cards).filter(function(k){ return cards[k].status === 'open'; }).length;
    S.rc = Q.reconcile(S.read, snap, cards, S.plan.counts, Q.projection(S.plan)); S.view = 'report'; draw();
    return S.plan;
  });
}
function planCards(pl){
  var at = nowIso(), out = [];
  arr(pl.rows).concat(arr(pl.contacts)).forEach(function(st){ if (st.state === 'office' && st.card && st.card.status === 'open') { var c = Object.assign({}, st.card, { at: at, by: myName() }); out.push(c); } });
  return out;
}

/* ── IMPORT: the 100% rows go in; the rest become office cards ── */
function stampAfter(out, rowsSt, importId, how){
  var at = nowIso(), by = myName(), map = {}, C = P();
  rowsSt.forEach(function(st){
    var row = st.row, h = C.hash(row.rec.key + '|' + importId), made = Q.stamp(st, how || ('matched by ' + st.by), by, at, true), seen = Q.stamp(st, how || ('matched by ' + st.by), by, at, false);
    ['INVQ' + h, 'QBX-' + h, 'EXPQ-INVQ' + h].forEach(function(id){ map[id] = { set: made, made: true }; });
    [row.target].concat(row.targets || []).forEach(function(t){ if (t && t.id && !map[t.id]) map[t.id] = { set: seen, made: false }; });
  });
  var created = {}; ['invs', 'expenses'].forEach(function(k){ var l = out && out.batch && out.batch.created && out.batch.created[k]; (Array.isArray(l) ? l : []).forEach(function(id){ created[id] = 1; }); });
  return Promise.all([getList('invs'), getList('expenses')]).then(function(L){
    var ch = {};
    [['invs', L[0]], ['expenses', L[1]]].forEach(function(p){
      p[1].forEach(function(x, i){
        if (!x || !map[x.id]) return; var m = map[x.id]; if (m.made && !created[x.id]) return;
        var nx = Object.assign({}, x, m.set);
        if (m.made) ['desc', 'by', 'sentNote', 'linkedBy', 'matchWhy'].forEach(function(f){ if (typeof nx[f] === 'string') nx[f] = Q.plainWords(nx[f]); });
        if (!m.made) { var ks = Array.isArray(x.acctKeys) ? x.acctKeys.slice() : []; if (ks.indexOf(m.set.acctKey) < 0) ks.push(m.set.acctKey); nx.acctKeys = ks; delete nx.acctKey; }
        p[1][i] = nx; ch[p[0]] = true;
      });
    });
    return Promise.all(Object.keys(ch).map(function(k){ return saveList(k, k === 'invs' ? L[0] : L[1], 'accounting import'); }));
  });
}
function applyRows(rowsSt, o){
  var imp = IMP(); if (!imp || !imp.apply) return Promise.reject(new Error('The accounting import is not loaded on this page — reload and try again.'));
  if (!rowsSt.length) return Promise.resolve({ added: 0, updated: 0, batch: { created: { invs: [], expenses: [] }, updated: [] } });
  var importId = o.importId || ('QBM' + Date.now().toString(36));
  return imp.apply(rowsSt.map(function(st){ return st.row; }), { importId: importId, file: o.file || '', what: o.what || 'Accounting import & match' }).then(function(out){
    return stampAfter(out, rowsSt, importId, o.how).then(function(){ out.importId = importId; return out; });
  });
}
function decideCtx(snap){ return { projects: [], jobs: [], invs: snap.invs, expenses: snap.expenses, memoMap: {}, today: today() }; }
function prepAuto(st, snap){
  var row = st.row, C = P();
  if (st.state === 'auto' && !st.update && row.action !== 'billpay' && !row.payRow) { C.decide(row, st.pid, Object.assign(decideCtx(snap), { projects: snap.projects, jobs: C.jobIndex(snap.projects) })); }
  if (st.state === 'auto') { row.pid = st.pid || row.pid; if (row.action === 'new' && row.pid) { row.include = true; row.noJob = false; } }
  row.match = { pid: row.pid, conf: 100, how: 'acct', why: st.state === 'already' ? st.why : 'matched by ' + st.by, cands: [] };
  return st;
}
function linkContacts(pl){
  var cu = arr(crm().customers).slice(), sb = arr(crm().subs).slice(), ch = {}, at = nowIso(), by = myName();
  arr(pl.contacts).forEach(function(st){
    if (st.state !== 'auto' || !st.id) return;
    var list = st.contact.kind === 'vendor' ? sb : cu, i = list.findIndex(function(x){ return x && s(x.id) === s(st.id); }); if (i < 0) return;
    var x = list[i], names = Array.isArray(x.acctNames) ? x.acctNames.slice() : [];
    if (names.indexOf(st.contact.name) >= 0 && x.acctMatchedBy) return;
    if (names.indexOf(st.contact.name) < 0) names.push(st.contact.name);
    list[i] = Object.assign({}, x, { acctName: x.acctName || st.contact.name, acctNames: names, acctMatchedBy: 'matched by ' + st.by, acctMatchedAt: at, acctMatchedByWho: by });
    ch[st.contact.kind === 'vendor' ? 'subs' : 'customers'] = true;
  });
  return Promise.all(Object.keys(ch).map(function(k){ return saveList(k, k === 'subs' ? sb : cu, 'accounting import — names linked'); }));
}
function doImport(){
  if (!allowed()) return Promise.resolve({ ok: false, why: 'Import & match is for admins and the office.' });
  if (!S.plan) return Promise.resolve({ ok: false, why: 'Choose the files first.' });
  var pl = S.plan, at = nowIso();
  S.busy = true; draw();
  return snapshot().then(function(snap){
    var go = pl.rows.filter(function(st){ return st.state === 'auto' || st.state === 'already'; }).map(function(st){ return prepAuto(st, snap); });
    var files = S.files.map(function(f){ return f.name; }).join(', ');
    return applyRows(go, { file: files }).then(function(out){
      return linkContacts(pl).then(function(){
        var cards = {}; planCards(pl).forEach(function(c){ cards[c.id] = c; });
        var ledger = Q.ledgerFor(pl, at);
        return snapshot().then(function(snap2){
          var all = mergeCards(S.cards, cards); Object.keys(cards).forEach(function(id){ all[id] = cards[id]; });
          var counts = Object.assign({}, pl.counts, { openCards: Object.keys(all).filter(function(k){ return all[k].status === 'open'; }).length });
          var rc = Q.reconcile(S.read, snap2, all, counts);
          rc.totalCards.forEach(function(c){ if (!all[c.id] || all[c.id].status === 'open') { cards[c.id] = Object.assign({}, all[c.id] || {}, c, { at: at, by: myName() }); } });
          counts.openCards = Object.keys(mergeCards(all, cards)).filter(function(k){ var c = cards[k] || all[k]; return c && c.status === 'open'; }).length;
          rc = Q.reconcile(S.read, snap2, Object.assign({}, all, cards), counts);
          var run = { id: out.importId || ('QBM' + Date.now().toString(36)), at: at, by: myName(), files: S.files.map(function(f){ return f.name; }), counts: counts, text: rc.text, added: out.added || 0, updated: out.updated || 0, done: rc.done };
          S.rc = rc; S.lastRun = run;
          var slimRead = { at: at, files: S.read.files, totals: S.read.totals, rows: S.read.rows.map(function(r){ return { kind: r.kind, num: r.num, date: r.date, name: r.name, cust: r.cust, amount: r.amount, key: r.key, acctKey: r.acctKey }; }) };
          return Promise.all([saveState(cards, ledger, run), kvPut('gc_qbm_lastread', slimRead)]).then(function(){ S.busy = false; S.view = 'report'; S.imported = true; S.msg = '✅ Imported: ' + (out.added || 0) + ' new records, ' + (out.updated || 0) + ' updated · ' + Object.keys(cards).length + ' cards for the office'; draw(); return { ok: true, out: out, run: run, rc: rc }; });
        });
      });
    });
  }).then(null, function(e){ S.busy = false; S.msg = '⚠ ' + (e && e.message || e); draw(); warn(e); return { ok: false, why: S.msg }; });
}

/* ── the office decides a card ── */
function rowFor(card, snap){
  var C = P(), base = C.plan({ recs: [Object.assign({}, card.rec)] }, decideCtx(snap)), row = base.rows[0];
  return { row: row, rec: row.rec, key: card.key, state: 'auto' };
}
/* items: [{ id, pid }] (pid = the job picked; '' with create) → one import, one save */
function decide(items, how){
  if (!allowed()) return Promise.resolve({ ok: false, why: 'Checking matches is for admins and the office.' });
  var at = nowIso(), by = myName(), changed = {}, ledger = {}, rows = [], C = P();
  S.busy = true; draw();
  return load().then(snapshot).then(function(snap){
    var mk = [];
    items.forEach(function(it){
      var c = S.cards[it.id]; if (!c || c.status !== 'open') return;
      if (it.skip) { changed[c.id] = Object.assign({}, c, { status: 'skipped', at: at, doneBy: by, doneAt: at }); ledger[c.key] = { h: c.hash, s: 'skipped', at: at }; return; }
      if (c.type === 'total') { changed[c.id] = Object.assign({}, c, { status: 'done', at: at, doneBy: by, doneAt: at, note: 'checked — explained by ' + by }); return; }
      if (c.type === 'customer' || c.type === 'vendor') { mk.push({ c: c, id: it.id && it.pick ? it.pick : '', create: !!it.create }); return; }
      if (it.create) { mk.push({ c: c, create: true }); return; }
      var pid = s(it.pid || c.suggest); if (!pid) return;
      var st = rowFor(c, snap); st.pid = pid; st.by = 'office: picked by ' + by;
      C.decide(st.row, pid, Object.assign(decideCtx(snap), { projects: snap.projects, jobs: C.jobIndex(snap.projects) }));
      st.row.pid = pid; if (st.row.action === 'new') { st.row.include = true; st.row.noJob = false; } st.row.picked = true;
      st.row.match = { pid: pid, conf: 100, how: 'office', why: 'picked by ' + by + ' (office)', cands: [] };
      rows.push(st); changed[c.id] = Object.assign({}, c, { status: 'done', at: at, doneBy: by, doneAt: at, pid: pid }); ledger[c.key] = { h: c.hash, s: 'imported', at: at };
    });
    return createNew(mk, snap, at, by, changed, ledger, rows).then(function(){
      return applyRows(rows, { what: 'Accounting import — office matches', how: how || ('office: picked by ' + by) });
    });
  }).then(function(out){
    return saveState(changed, ledger, null).then(function(){ return reRec(); }).then(function(){ S.busy = false; S.msg = '✅ ' + Object.keys(changed).length + ' card' + (Object.keys(changed).length === 1 ? '' : 's') + ' done'; draw(); return { ok: true, done: Object.keys(changed).length, out: out }; });
  }).then(null, function(e){ S.busy = false; S.msg = '⚠ ' + (e && e.message || e); draw(); warn(e); return { ok: false, why: S.msg }; });
}
/* 🆕 Create new — only when a person taps it: a customer / sub, or a job (history only — no automations, nothing sent) */
function createNew(mk, snap, at, by, changed, ledger, rows){
  if (!mk.length) return Promise.resolve();
  var cu = arr(crm().customers).slice(), sb = arr(crm().subs).slice(), pj = arr(crm().projects).slice(), ch = {}, C = P();
  var HIST = { imported: true, importedFrom: 'accounting import', importedHistory: true, noSend: true, noAutomations: true, historyOnly: true, source: 'accounting import', createdBy: by, createdAt: at };
  mk.forEach(function(m){
    var c = m.c;
    if (c.type === 'customer' || c.type === 'vendor') {
      var list = c.type === 'vendor' ? sb : cu, k = c.type === 'vendor' ? 'subs' : 'customers', x;
      if (m.create) {
        x = c.type === 'vendor' ? Object.assign({ id: 'sub_acct_' + Q.hash(c.key), name: c.contact.name, company: c.contact.name, phone: c.contact.phone || '', email: c.contact.email || '', trade: '', acctName: c.contact.name, acctNames: [c.contact.name] }, HIST)
          : Object.assign({ id: 'CUQ' + Q.hash(c.key), name: c.contact.full || c.contact.name, address: c.contact.address || '', phone: c.contact.phone || '', email: c.contact.email || '', acctName: c.contact.name, acctNames: [c.contact.name] }, HIST);
        if (!list.some(function(y){ return y && y.id === x.id; })) { list.push(x); ch[k] = true; }
      } else if (m.id) {
        var i = list.findIndex(function(y){ return y && s(y.id) === s(m.id); });
        if (i >= 0) { var y = list[i], nm = Array.isArray(y.acctNames) ? y.acctNames.slice() : []; if (nm.indexOf(c.contact.name) < 0) nm.push(c.contact.name); list[i] = Object.assign({}, y, { acctName: y.acctName || c.contact.name, acctNames: nm, acctMatchedBy: 'office: picked by ' + by, acctMatchedAt: at }); ch[k] = true; }
      } else return;
      changed[c.id] = Object.assign({}, c, { status: 'done', at: at, doneBy: by, doneAt: at, created: !!m.create, id2: m.id || (x && x.id) });
      ledger[c.key] = { h: c.hash, s: 'linked', at: at };
      return;
    }
    /* a row: a new job for it (and its customer when the CRM has none by that name) */
    var r = c.rec || {}, cust = Q.custPart(r.cust) || r.name, jp = Q.jobPart(r.cust), pid = 'PJQ' + Q.hash(c.key);
    if (!pj.some(function(p){ return p && p.id === pid; })) {
      pj.push(Object.assign({ id: pid, name: jp || (cust + ' — imported job'), client: cust, address: r.address || '', status: 'Active', type: '', pm: '', subs: [], created: at.slice(0, 10) }, HIST)); ch.projects = true;
      var cn = Q.normName(cust);
      if (cust && !cu.some(function(y){ return y && (Q.normName(y.name) === cn || Q.normName(y.acctName) === cn); })) { cu.push(Object.assign({ id: 'CUQ' + Q.hash('c|' + cn), name: cust, address: r.address || '', acctName: cust, acctNames: [cust] }, HIST)); ch.customers = true; }
    }
    snap.projects = pj;
    var st = rowFor(c, snap); st.pid = pid; st.by = 'office: new job made by ' + by;
    C.decide(st.row, pid, Object.assign(decideCtx(snap), { projects: pj, jobs: C.jobIndex(pj) }));
    st.row.pid = pid; if (st.row.action === 'new') { st.row.include = true; st.row.noJob = false; } st.row.picked = true;
    st.row.match = { pid: pid, conf: 100, how: 'office', why: 'new job made by ' + by + ' (office)', cands: [] };
    rows.push(st); changed[c.id] = Object.assign({}, c, { status: 'done', at: at, doneBy: by, doneAt: at, pid: pid, created: true }); ledger[c.key] = { h: c.hash, s: 'imported', at: at };
  });
  return Promise.all(Object.keys(ch).map(function(k){ return saveList(k, k === 'subs' ? sb : k === 'customers' ? cu : pj, 'accounting import — made by the office'); }));
}
/* the report again after the office decides — a new difference no card explains gets its own "Totals to explain" card */
function reRec(){
  if (!S.read || !S.imported) return Promise.resolve();
  return snapshot().then(function(snap){
    var counts = Object.assign({}, (S.plan || {}).counts || {}, { openCards: openCards().length });
    S.rc = Q.reconcile(S.read, snap, S.cards, counts);
    var add = {}, at = nowIso(); S.rc.totalCards.forEach(function(c){ if (!S.cards[c.id]) add[c.id] = Object.assign({}, c, { at: at, by: myName() }); });
    if (!Object.keys(add).length) return;
    S.cards = Object.assign({}, S.cards, add); counts.openCards = openCards().length; S.rc = Q.reconcile(S.read, snap, S.cards, counts);
    return saveState(add, null, null);
  });
}
function approveGroup(key){
  var g = Q.groups(S.cards).filter(function(x){ return x.key === key; })[0]; if (!g) return Promise.resolve({ ok: false, why: 'nothing open for that customer' });
  return decide(g.cards.filter(function(c){ return c.suggest && c.type !== 'total'; }).map(function(c){ return c.type === 'row' ? { id: c.id, pid: c.suggest } : { id: c.id, pick: c.suggest }; }), null);
}

/* ═════════ THE SCREEN ═════════ */
var CSS = '.qbm-ov{position:fixed;inset:0;z-index:100095;background:rgba(15,23,42,.5);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;font-family:Inter,-apple-system,Segoe UI,sans-serif}' +
  '.qbm-card{background:#fff;color:#0f172a;border-radius:14px;max-width:1180px;width:100%;padding:18px 20px;box-shadow:0 20px 50px rgba(0,0,0,.25)}' +
  '.qbm-card h2{margin:0 0 4px;font-size:20px}.qbm-sub{color:#475569;font-size:13px;line-height:1.5;margin-bottom:10px}' +
  '.qbm-b{white-space:nowrap;border:1px solid #cbd5e1;border-radius:9px;padding:8px 13px;font-weight:700;font-size:13px;cursor:pointer;background:#f8fafc;color:#0f172a}.qbm-b[disabled]{opacity:.5;cursor:default}' +
  '.qbm-go{background:#15803d;border-color:#15803d;color:#fff}.qbm-new{background:#eff6ff;border-color:#93c5fd;color:#1e40af}.qbm-skip{background:#fff;color:#9f1239;border-color:#fecdd3}' +
  '.qbm-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}.qbm-tab{border:1px solid #cbd5e1;background:#f8fafc;border-radius:999px;padding:6px 12px;font-size:13px;font-weight:700;cursor:pointer}.qbm-tab.on{background:#0f766e;border-color:#0f766e;color:#fff}' +
  '.qbm-banner{border-radius:12px;padding:12px 14px;font-size:16px;font-weight:800;margin:8px 0}.qbm-ok{background:#dcfce7;color:#14532d}.qbm-warn{background:#fef3c7;color:#78350f}.qbm-bad{background:#fee2e2;color:#7f1d1d}' +
  '.qbm-tbl{width:100%;border-collapse:collapse;font-size:12.5px}.qbm-tbl th{background:#f1f5f9;text-align:left;padding:6px;font-size:11.5px;color:#334155}.qbm-tbl td{padding:5px 6px;border-top:1px solid #e2e8f0;vertical-align:top}' +
  '.qbm-wrap{max-height:60vh;overflow:auto;border:1px solid #e2e8f0;border-radius:10px}.qbm-grp{border:1px solid #e2e8f0;border-radius:12px;margin:10px 0;overflow:hidden}' +
  '.qbm-gh{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:#f8fafc;padding:9px 12px;font-weight:800}' +
  '.qbm-c{padding:10px 12px;border-top:1px solid #e2e8f0}.qbm-row{font-size:13px;margin-bottom:4px}.qbm-why{font-size:12.5px;color:#92400e;margin-bottom:6px}' +
  '.qbm-k{display:inline-block;min-width:16px;text-align:center;font-weight:800}.qbm-y{color:#15803d}.qbm-n{color:#b91c1c}.qbm-u{color:#94a3b8}' +
  '.qbm-acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.qbm-msg{font-size:13px;margin:6px 0;color:#0f766e;font-weight:700}.qbm-dim{color:#64748b;font-size:12px}' +
  '.qbm-only-s{display:none}@media (max-width:760px){.qbm-card{padding:12px}.qbm-hide-s{display:none}.qbm-tbl{font-size:12px}.qbm-only-s{display:block;margin:4px 0}}';
function css(){ if (D.getElementById('qbm-css')) return; var st = D.createElement('style'); st.id = 'qbm-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }
function kmark(v){ return v === true ? '<span class="qbm-k qbm-y" title="agrees">✓</span>' : v === false ? '<span class="qbm-k qbm-n" title="does not agree">✗</span>' : '<span class="qbm-k qbm-u" title="not in the file / not in the CRM">—</span>'; }
function kindTxt(k){ return { invoice: 'Invoice', salesreceipt: 'Sales receipt', payment: 'Payment', deposit: 'Deposit', bill: 'Bill', expense: 'Expense', check: 'Check', vendorcredit: 'Vendor credit', creditmemo: 'Credit memo', customer: 'Customer', vendor: 'Vendor' }[k] || s(k); }
function bannerCls(rc){ var n = S.imported || !S.plan ? openCards().length : (S.plan.counts.openCards || 0); return !rc ? 'qbm-warn' : rc.offs.length ? 'qbm-bad' : n ? 'qbm-warn' : 'qbm-ok'; }
function draw(){
  var ov = D.getElementById('gc-qbm-ov'); if (!ov) return;
  var card = ov.querySelector('.qbm-card'), oc = openCards(), h = '';
  h += '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div><h2>🔗 Import &amp; match</h2><div class="qbm-sub">Accounting import: bring in the exports — every row is matched to its customer and job by PO, address, customer name and invoice #. Only 100% matches go in by themselves; everything else waits here for the office. History only: nothing is sent to anyone.</div></div><button class="qbm-b" data-qbm-x>Close</button></div>';
  h += '<div class="qbm-tabs">' + [['report', '📥 Import'], ['cards', '🔎 Check matches (' + oc.length + ')'], ['rec', '📊 Reconcile'], ['how', '📄 What to export']].map(function(t){ return '<button class="qbm-tab' + (S.view === t[0] ? ' on' : '') + '" data-qbm-view="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
  if (S.msg) h += '<div class="qbm-msg" data-qbm-msg>' + esc(S.msg) + '</div>';
  if (S.view === 'report') h += reportHtml();
  else if (S.view === 'cards') h += cardsHtml();
  else if (S.view === 'rec') h += recHtml();
  else h += howHtml();
  card.innerHTML = h;
}
function reportHtml(){
  var h = '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><label class="qbm-b qbm-new" style="display:inline-flex;gap:6px;align-items:center">📂 Choose the exports (CSV / Excel)<input type="file" data-qbm-file multiple accept=".csv,.tsv,.xlsx,.xls,text/csv" style="display:none"></label><span class="qbm-dim">Several at once is best: customers, vendors, invoices, payments, bills, expenses and the totals reports.</span></div>';
  if (!S.read) return h + (S.runs[0] ? '<div class="qbm-dim" style="margin-top:10px">Last import ' + esc(s(S.runs[0].at).slice(0, 16).replace('T', ' ')) + ' by ' + esc(S.runs[0].by) + ': ' + esc(S.runs[0].text) + '</div>' : '');
  if (!S.plan) return h + '<div class="qbm-banner ' + bannerCls(S.rc) + '" data-qbm-banner>' + esc(S.rc ? S.rc.text : (S.runs[0] ? S.runs[0].text : '')) + '</div><div class="qbm-dim">Last import ' + esc(S.runs[0] ? s(S.runs[0].at).slice(0, 16).replace('T', ' ') + ' by ' + S.runs[0].by + ' (' + S.runs[0].files.join(', ') + ')' : '') + '. Choose the files again to re-run it — nothing goes in twice.</div><div class="qbm-acts" style="margin-top:10px"><button class="qbm-b" data-qbm-view="cards">🔎 Check matches (' + openCards().length + ')</button><button class="qbm-b" data-qbm-view="rec">📊 Reconcile</button></div>';
  var pl = S.plan, c = pl.counts, rc = S.rc;
  h += '<div class="qbm-banner ' + bannerCls(rc) + '" data-qbm-banner>' + esc(rc ? rc.text : Q.summary(c)) + '</div>';
  h += '<div class="qbm-dim">' + S.read.files.map(function(f){ return '📄 ' + esc(f.name) + ' — ' + (f.error ? '<b style="color:#b91c1c">' + esc(f.error) + '</b>' : esc(f.label) + ' · ' + f.rows + ' rows'); }).join('<br>') + (S.read.dupInFiles ? '<br>' + S.read.dupInFiles + ' rows were in two reports — kept once.' : '') + '</div>';
  h += '<table class="qbm-tbl" style="margin-top:8px"><tr><th>What</th><th>Rows</th></tr>' +
    [['✅ 100% matched (go in now)', c.auto], ['✓ Already in the CRM (matched by accounting # / invoice # + amount)', c.already], ['🔎 Need the office (cards)', c.office], ['↺ Same as last import (skipped)', c.unchanged], ['— Not job money (transfers, journal entries …)', c.left],
      ['👤 Customers / vendors linked', c.contactsAuto], ['👤 Customers / vendors for the office', c.contactsOffice]].map(function(r){ return '<tr><td>' + r[0] + '</td><td><b>' + (r[1] || 0) + '</b></td></tr>'; }).join('') + '</table>';
  var miss = Q.missing(S.read); if (miss.length) h += '<div class="qbm-dim" style="margin-top:6px">Not in this import yet: ' + miss.map(function(m){ return esc(m.name); }).join(' · ') + ' (see 📄 What to export).</div>';
  if (!S.imported) h += '<div class="qbm-acts" style="margin-top:12px"><button class="qbm-b qbm-go" data-qbm-import' + (S.busy || !allowed() ? ' disabled' : '') + '>' + (S.busy ? 'Importing…' : '✅ Import ' + (c.auto + c.already) + ' matched rows · save ' + (c.office + c.contactsOffice) + ' for the office') + '</button></div>';
  else h += '<div class="qbm-acts" style="margin-top:12px"><button class="qbm-b" data-qbm-view="cards">🔎 Check matches (' + openCards().length + ')</button><button class="qbm-b" data-qbm-view="rec">📊 Reconcile</button></div>';
  h += '<details style="margin-top:10px"><summary class="qbm-dim">Every row and how it matched</summary><div class="qbm-wrap"><table class="qbm-tbl"><tr><th>Date</th><th>Type</th><th>#</th><th>Name</th><th>Amount</th><th>Result</th></tr>' +
    pl.rows.map(function(st){ var r = st.rec; return '<tr><td>' + esc(r.date) + '</td><td>' + esc(kindTxt(r.kind)) + '</td><td>' + esc(r.num) + '</td><td>' + esc(r.name) + '</td><td>' + money(r.amount) + '</td><td>' + esc(st.state === 'auto' ? '✅ ' + jobName(st.pid) + ' — matched by ' + st.by : st.state === 'already' ? '✓ ' + st.why : st.state === 'office' ? '🔎 office: ' + st.why : st.state === 'unchanged' ? '↺ same as last import' : '— ' + s(st.why)) + '</td></tr>'; }).join('') + '</table></div></details>';
  return h;
}
function jobName(pid){ var p = arr(crm().projects).filter(function(x){ return s(x.id) === s(pid); })[0]; return p ? s(p.name) : s(pid); }
function cardsHtml(){
  var gs = Q.groups(S.cards).filter(function(g){ return !S.group || g.key === S.group; });
  if (!gs.length) return '<div class="qbm-banner qbm-ok">Nothing waiting — every row is matched.</div>';
  var h = S.group ? '<div class="qbm-dim">Showing one customer · <a href="#" data-qbm-group="">show all</a></div>' : '<div class="qbm-dim">Grouped by customer. ✅ This one puts the row on that job · 🆕 Create new makes a new job (or customer) · ✖ Skip leaves it out. Prices stay staff-only.</div>';
  gs.forEach(function(g){
    h += '<div class="qbm-grp" data-qbm-grp="' + esc(g.key) + '"><div class="qbm-gh"><span>' + esc(g.name) + ' · ' + g.cards.length + ' to check' + (g.amount ? ' · ' + money(g.amount) : '') + '</span>' + (g.suggested ? '<button class="qbm-b qbm-go" data-qbm-batch="' + esc(g.key) + '"' + (S.busy ? ' disabled' : '') + '>✅ Approve the ' + g.suggested + ' suggested</button>' : '') + '</div>';
    g.cards.forEach(function(c){ h += cardHtml(c); });
    h += '</div>';
  });
  return h;
}
function cardHtml(c){
  var h = '<div class="qbm-c" data-qbm-card="' + esc(c.id) + '">';
  if (c.type === 'total') return h + '<div class="qbm-row"><b>Totals</b></div><div class="qbm-why">' + esc(c.why) + '</div><div class="qbm-acts"><button class="qbm-b qbm-go" data-qbm-ok="' + esc(c.id) + '">✅ Checked — explained</button></div></div>';
  if (c.type === 'row') { var r = c.rec || {}; h += '<div class="qbm-row"><b>' + esc(kindTxt(r.kind)) + (r.num ? ' #' + esc(r.num) : '') + '</b> · ' + esc(r.date) + ' · ' + esc(r.name) + (r.cust && r.cust !== r.name ? ' · ' + esc(r.cust) : '') + ' · <b>' + money(r.amount) + '</b>' + (r.memo ? ' · <span class="qbm-dim">' + esc(r.memo) + '</span>' : '') + (r.po ? ' · PO ' + esc(r.po) : '') + (r.address ? ' · ' + esc(r.address) : '') + '</div>'; }
  else { var k = c.contact || {}; h += '<div class="qbm-row"><b>' + esc(kindTxt(c.type)) + '</b> · ' + esc(k.name) + (k.full && k.full !== k.name ? ' (' + esc(k.full) + ')' : '') + (k.address ? ' · ' + esc(k.address) : '') + (k.phone ? ' · ' + esc(k.phone) : '') + '</div>'; }
  h += '<div class="qbm-why">Check this match: ' + esc(c.why) + '</div>';
  var cands = arr(c.cands);
  if (cands.length) {
    if (c.type === 'row') h += '<div class="qbm-wrap" style="max-height:none"><table class="qbm-tbl"><tr><th>Candidate job</th>' + Q.KEYS.map(function(k){ return '<th class="' + (/job|amt|date/.test(k[0]) ? 'qbm-hide-s' : '') + '">' + esc(k[1]) + '</th>'; }).join('') + '<th>Fit</th><th></th></tr>' +
      cands.map(function(x){ return '<tr data-qbm-cand="' + esc(x.pid) + '"><td><b>' + esc(x.name) + '</b><button class="qbm-b qbm-go qbm-only-s" data-qbm-pick="' + esc(c.id) + '" data-pid="' + esc(x.pid) + '"' + (S.busy ? ' disabled' : '') + '>✅ This one</button><div class="qbm-dim">' + esc([x.po, x.client, s(x.address).split(',')[0]].filter(Boolean).join(' · ')) + '</div>' + (arr(x.bad).length || (x.bad && x.bad.length) ? '<div class="qbm-dim" style="color:#b91c1c">' + esc((x.bad || []).join('; ')) + '</div>' : '') + '</td>' + Q.KEYS.map(function(k){ return '<td class="' + (/job|amt|date/.test(k[0]) ? 'qbm-hide-s' : '') + '">' + kmark(x.keys ? x.keys[k[0]] : null) + '</td>'; }).join('') + '<td>' + (x.score || 0) + '%' + (c.suggest === x.pid ? ' ⭐' : '') + '</td><td class="qbm-hide-s"><button class="qbm-b qbm-go" data-qbm-pick="' + esc(c.id) + '" data-pid="' + esc(x.pid) + '"' + (S.busy ? ' disabled' : '') + '>✅ This one</button></td></tr>'; }).join('') + '</table></div>';
    else h += '<div class="qbm-wrap" style="max-height:none"><table class="qbm-tbl"><tr><th>Candidate</th><th>Name</th><th>Address</th><th>Phone</th><th>E-mail</th><th></th></tr>' + cands.map(function(x){ var kk = x.keys || {}; return '<tr data-qbm-cand="' + esc(x.id) + '"><td><b>' + esc(x.name) + '</b><div class="qbm-dim">' + esc(s(x.address).split(',')[0]) + '</div></td><td>' + kmark(kk.cust != null ? kk.cust : kk.vendor) + '</td><td>' + kmark(kk.addr) + '</td><td>' + kmark(kk.phone) + '</td><td>' + kmark(kk.email) + '</td><td><button class="qbm-b qbm-go" data-qbm-pickc="' + esc(c.id) + '" data-id="' + esc(x.id) + '">✅ This one</button></td></tr>'; }).join('') + '</table></div>';
  } else h += '<div class="qbm-dim">No close candidate in the CRM.</div>';
  h += '<div class="qbm-acts"><button class="qbm-b qbm-new" data-qbm-create="' + esc(c.id) + '"' + (S.busy ? ' disabled' : '') + '>🆕 Create new ' + (c.type === 'row' ? 'job' : c.type) + '</button><button class="qbm-b qbm-skip" data-qbm-skip="' + esc(c.id) + '"' + (S.busy ? ' disabled' : '') + '>✖ Skip</button></div>';
  return h + '</div>';
}
function recHtml(){
  var rc = S.rc;
  if (!rc) return '<div class="qbm-dim">Choose the files (📥 Import) to reconcile them with the CRM.</div>';
  var h = '<div class="qbm-banner ' + bannerCls(rc) + '" data-qbm-recbanner>' + esc(rc.text) + (rc.done ? ' · ✅ done' : ' · not done yet') + '</div>';
  if (rc.offs.length) h += '<div style="color:#991b1b;font-size:13px;margin:6px 0">' + rc.offs.map(function(o){ return '✗ off by ' + money(Math.abs(o.diff)) + ' on ' + esc(o.where) + ' — ' + esc(o.what); }).join('<br>') + '</div>';
  h += '<h3 style="font-size:15px;margin:12px 0 4px">Per customer (accounting total vs the CRM)</h3><div class="qbm-wrap"><table class="qbm-tbl" data-qbm-rec-cust><tr><th>Customer</th><th>Accounting</th><th>In the CRM</th><th>Waiting on office</th><th>Skipped</th><th>Result</th></tr>' +
    rc.customers.map(function(x){ return '<tr><td>' + esc(x.name) + '</td><td>' + money(x.acct) + (x.fromTotal ? '' : ' <span class="qbm-dim">(rows)</span>') + '</td><td>' + money(x.crm) + '</td><td>' + (x.pending ? money(x.pending) : '—') + '</td><td>' + (x.skipped ? money(x.skipped) : '—') + '</td><td>' + (x.state === 'ok' ? '✅ match' : x.state === 'explained' ? '🔎 explained by ' + x.cards + ' card' + (x.cards === 1 ? '' : 's') : '<b style="color:#b91c1c">✗ off by ' + money(Math.abs(x.diff - x.pending - x.skipped)) + '</b>') + '</td></tr>'; }).join('') + '</table></div>';
  h += '<h3 style="font-size:15px;margin:12px 0 4px">Per job</h3><div class="qbm-wrap"><table class="qbm-tbl" data-qbm-rec-jobs><tr><th>Job</th><th>Contract</th><th>COs</th><th>Invoiced</th><th>Paid</th><th>Open</th><th>Bills</th><th>Budget</th><th>Check</th></tr>' +
    rc.jobs.map(function(j){ return '<tr><td>' + esc(j.name) + (j.po ? ' <span class="qbm-dim">' + esc(j.po) + '</span>' : '') + '</td><td>' + (j.contract ? money(j.contract) : '—') + '</td><td>' + money(j.cos) + '</td><td>' + money(j.invoiced) + '</td><td>' + money(j.paid) + '</td><td>' + money(j.open) + '</td><td>' + money(j.bills + j.other) + '</td><td>' + (j.budget ? money(j.budget) : '—') + '</td><td>' + (j.flags.length ? '⚠ ' + esc(j.flags.join('; ')) : '✅') + '</td></tr>'; }).join('') + '</table></div>';
  if (rc.files.length) h += '<h3 style="font-size:15px;margin:12px 0 4px">Inside the files ("Total for …" = the rows read)</h3><table class="qbm-tbl"><tr><th>File</th><th>Total for</th><th>File says</th><th>Rows read</th><th></th></tr>' + rc.files.map(function(f){ return '<tr><td>' + esc(f.file) + '</td><td>' + esc(f.head) + '</td><td>' + money(f.amount) + '</td><td>' + money(f.rows) + '</td><td>' + (f.state === 'ok' ? '✅' : '✗ ' + money(Math.abs(f.diff))) + '</td></tr>'; }).join('') + '</table>';
  return h;
}
function howHtml(){
  return '<div class="qbm-sub">From the accounting system, export each report with <b>Report period: All Dates</b>, then <b>Export → Export to Excel</b> (or CSV). Choose them all here at once — re-importing the same file never makes duplicates.</div><table class="qbm-tbl"><tr><th>#</th><th>Report</th><th>How</th><th>Used for</th></tr>' +
    Q.EXPORTS.map(function(e, i){ return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(e.name) + '</b></td><td>' + esc(e.how) + '</td><td>' + esc(e.why) + '</td></tr>'; }).join('') + '</table>';
}
function onClick(e){
  var t = e.target; if (!t || !t.closest) return; var ov = D.getElementById('gc-qbm-ov'); if (!ov || !ov.contains(t)) return;
  var b;
  if (t.closest('[data-qbm-x]')) { ov.remove(); S.open = false; return; }
  if ((b = t.closest('[data-qbm-view]'))) { S.view = b.getAttribute('data-qbm-view'); S.msg = ''; draw(); return; }
  if ((b = t.closest('[data-qbm-group]'))) { e.preventDefault(); S.group = b.getAttribute('data-qbm-group'); draw(); return; }
  if (t.closest('[data-qbm-import]')) { doImport(); return; }
  if ((b = t.closest('[data-qbm-batch]'))) { approveGroup(b.getAttribute('data-qbm-batch')); return; }
  if ((b = t.closest('[data-qbm-pick]'))) { decide([{ id: b.getAttribute('data-qbm-pick'), pid: b.getAttribute('data-pid') }]); return; }
  if ((b = t.closest('[data-qbm-pickc]'))) { decide([{ id: b.getAttribute('data-qbm-pickc'), pick: b.getAttribute('data-id') }]); return; }
  if ((b = t.closest('[data-qbm-create]'))) { decide([{ id: b.getAttribute('data-qbm-create'), create: true }]); return; }
  if ((b = t.closest('[data-qbm-skip]'))) { decide([{ id: b.getAttribute('data-qbm-skip'), skip: true }]); return; }
  if ((b = t.closest('[data-qbm-ok]'))) { decide([{ id: b.getAttribute('data-qbm-ok') }]); return; }
}
function onChange(e){
  var t = e.target; if (!t || !t.matches || !t.matches('[data-qbm-file]')) return;
  var fl = Array.prototype.slice.call(t.files || []); if (!fl.length) return;
  S.msg = 'Reading ' + fl.length + ' file' + (fl.length === 1 ? '' : 's') + '…'; S.imported = false; draw();
  preview(fl).then(function(){ S.msg = ''; draw(); }, function(err){ S.msg = '⚠ ' + (err && err.message || err); draw(); });
}
var wired = false;
function open(view, group){
  if (!allowed()) { toast('Import & match is for admins and the office.'); return Promise.resolve(false); }
  css(); var ov = D.getElementById('gc-qbm-ov');
  if (!ov) { ov = D.createElement('div'); ov.id = 'gc-qbm-ov'; ov.className = 'qbm-ov'; ov.innerHTML = '<div class="qbm-card" role="dialog" aria-label="Import and match"></div>'; D.body.appendChild(ov); }
  if (!wired) { D.addEventListener('click', onClick, true); D.addEventListener('change', onChange, true); wired = true; }
  S.open = true; if (view) S.view = view; S.group = group != null ? s(group) : S.group; draw();
  return load(true).then(function(){ return reRec(); }).then(function(){ draw(); return true; });
}
function toast(m){ try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} try { var t = D.createElement('div'); t.textContent = m; t.setAttribute('role', 'status'); t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#0f766e;color:#fff;padding:10px 16px;border-radius:10px;z-index:100100;font:13px Inter,Arial,sans-serif'; D.body.appendChild(t); later(function(){ t.remove(); }, 3500); } catch (e) {} }

/* ── ✅ Approvals tab: one row per customer (patch APX: window._gcApxExtra) — office + admins ── */
var apxLoaded = false;
function apxRows(sc){
  if (sc && sc.kind && !/^(admin|office)$/.test(s(sc.kind))) return [];
  if (!allowed()) return [];
  if (!apxLoaded) { apxLoaded = true; load().then(refreshApx, function(){}); }   /* one read when the tab is first drawn — no poll */
  return Q.groups(S.cards).map(function(g){
    return { key: 'qbm:' + g.key, id: 'qbm_' + g.key, src: 'qbm', group: 'qbm', kind: 'acct_match', kindL: 'Check this match', icon: '🔗',
      title: 'Check this match — ' + g.name + ' (' + g.cards.length + ')', pid: '', job: g.cards.length + ' accounting row' + (g.cards.length === 1 ? '' : 's') + ' not 100% matched', pm: '', step: 'office', waits: 'The office (admins can act)',
      since: Date.parse(g.cards[0].at) || 0, clock: '', amount: 0, mine: true, escalated: false, chain: g.cards.map(function(c){ return c.why; }).slice(0, 2).join(' · '),
      approve: { l: '🔎 Check ' + g.cards.length, f: function(){ open('cards', g.key); } }, open: null, doc: null, edit: null };
  });
}
function refreshApx(){ try { if (typeof W._gcApprovalSetFresh === 'function') W._gcApprovalSetFresh(); } catch (e) {} try { if (W._gcAPX && W._gcAPX.draw) W._gcAPX.draw(); } catch (e) {} }
W._gcApxExtra = Array.isArray(W._gcApxExtra) ? W._gcApxExtra : []; W._gcApxExtra.push(apxRows);

/* ── 💎 menu item (admins + the office) ── */
function hubItem(panel){
  try {
    if (!panel) { var all = D.querySelectorAll('.gc-hub-panel'); for (var i = 0; i < all.length; i++) if (all[i].getClientRects().length) { panel = all[i]; break; } }
    if (!panel || !allowed() || panel.querySelector('#gc-qbm-hub')) return;
    var it = D.createElement('div'); it.id = 'gc-qbm-hub'; it.className = 'gc-hub-item'; it.setAttribute('data-label', 'Import & match (accounting)');
    it.style.cssText = 'display:flex;align-items:center;gap:10px;padding:10px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #f1f5f9;';
    it.innerHTML = '<span class="gc-hub-icon" style="font-size:18px">🔗</span><span>Import &amp; match (accounting)</span>';
    it.onclick = function(){ later(function(){ open('report'); }, 0); };
    var first = panel.querySelector('.gc-hub-item'); if (first && first.parentNode === panel) panel.insertBefore(it, first.nextSibling); else panel.appendChild(it);
  } catch (e) { warn(e); }
}
D.addEventListener('gc-hub-open', function(e){ var p = e && e.detail && e.detail.panel; hubItem(p); later(function(){ hubItem(p); }, 250); });

W._gcQbm = { open: open, preview: preview, import: doImport, decide: decide, approveGroup: approveGroup, apxRows: apxRows, load: load, allowed: allowed,
  state: function(){ return { cards: S.cards, ledger: S.ledger, runs: S.runs, plan: S.plan, rc: S.rc, open: openCards().length, view: S.view }; } };
try { console.log('[GC] patch QBMATCH: 🔗 Import & match — accounting rows matched by PO / address / customer / invoice #; the rest are office cards · _gcQbm.open()'); } catch (e) {}
})();
