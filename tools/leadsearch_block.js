/* __GC_PATCH_LEADSEARCH__ — the top search box finds leads (tools/patch_LEADSEARCH.py).
   Owner 12/11: typing "herb" in the dark search bar said "No results for: herb" while the lead "Region 1 Herb Parsons Lake Concession
   Building" sits in the Leads / bid leads table.
   1. A "🎯 Leads" group (after Features & settings, before jobs / people / records): every typed word must be found somewhere on the lead —
      its name / title, address / city, owner / GC / company / contact names, bid number / solicitation no., source, notes / scope / trades,
      PM / estimator (case-insensitive). Title hits first, then open leads before closed / won / lost; archived leads last, marked Archived.
      Each row: title, bid due, priority badge, status. At most 8, then "See all n in Leads" (opens Leads with its search box set to the query).
   2. Picking a lead opens it the way a click on its row in Leads does (window._gcOpenLead → the hub's drawer); an archived one opens
      Leads → 🗄 Archived with the query; a Lead Inbox item that is not a lead yet opens Leads → 📥 Lead Inbox.
   3. Who sees what: gated by role, never by name — the Leads tab must be on this person's tab list (the role's list; subs / customers / portal
      accounts never), and only the leads the Leads tab already shows this person (window._gcLeadScope: admin / office all, an estimator /
      PM the ones assigned to them, the picked company, the app's lead rule). Lead Inbox items only for the all-leads profiles.
   Reads only what the page already holds (the Leads list, the Lead Inbox cache); writes nothing; no timer reaches the cloud.
   Console: _gcLeadSearch.find('herb') → [{ id, title, status, due, prio, archived, inbox }] */
(function(){
if (window._gcLeadSearch) return;
var W = window, D = document;
function s(v){ return v == null ? '' : String(v); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
var CAP = 8, GROUP = '🎯 Leads';

/* ── who may: the Leads tab on this person's role list; never a sub / customer / portal account ── */
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function officeFull(){ try { return typeof W._gcIsOfficeFull === 'function' && !!W._gcIsOfficeFull(); } catch (e) { return false; } }
function role(){ var r = ''; try { if (W._gcRP && typeof W._gcRP.role === 'function') r = s(W._gcRP.role()); } catch (e) {} if (!r) { var m = W._gcMeNow || {}; r = s(m.role); } return r.trim(); }
function allowed(){
  if (!W._gcLeadScope || !W._gcLeadsHubKit) return false;
  var me = W._gcMeNow; if (!me && !isAdmin()) return false;
  try { if (typeof W._gcViewAllowed === 'function' && !W._gcViewAllowed('leads')) return false; } catch (e) {}
  var vas = false; try { vas = !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) {}
  if (!vas && (isAdmin() || officeFull())) return true;
  var r = role();
  if (/\b(sub|subs|subcontractor|customer|client|homeowner|vendor|supplier|portal|guest)\b/i.test(r)) return false;
  var UX = W._gcUx || {}, list = UX[r];
  if (Array.isArray(list)) return list.indexOf('leads') >= 0;
  return true;   /* a role with no list of its own: the menu falls back to the PM list (it has Leads); the lead scope below still applies */
}

/* ── the words of one lead (remembered per lead version) ── */
var TXT = {}, TXN = 0;
function titleOf(l){ return s(l.name || l.title || l.projectName || l.project) || '(untitled lead)'; }
function words(l){
  var k = s(l.id) + '|' + s(l.updatedAt || l.savedAt) + '|' + s(l.name) + '|' + s(l.notes).length;
  if (TXT[k]) return TXT[k];
  var c = l.contact && typeof l.contact === 'object' ? [l.contact.name, l.contact.company, l.contact.email] : [l.contact];
  var t = [l.address, l.city, l.state, l.zip, l.county, l.gc, l.owner, l.client, l.customer, l.company, l.companyName, l.dueToCompany, l.dueToContact,
    l.contactName, l.email, l.phone, l.bidNumber, l.bidNo, l.solicitation, l.solicitationNo, l.solicitationNumber, l.projectNumber, l.rfpNumber,
    l.source, l.leadSource, l.subSource, l.notes, l.scope, l.subScope, l.description, l.desc, l.summary, l.type, l.leadKind, l.pm, l.estimator, l.apm,
    arr(l.trades).join(' ')].concat(c).map(s).join(' ');
  if (++TXN > 6000) { TXT = {}; TXN = 0; }
  return (TXT[k] = { title: low(titleOf(l)), all: low(titleOf(l) + ' ' + t) });
}
function toks(q){ return low(q).split(/\s+/).filter(Boolean); }
function hasAll(txt, tk){ for (var i = 0; i < tk.length; i++) if (txt.indexOf(tk[i]) < 0) return false; return true; }

/* ── what this person's Leads tab holds ── */
function kit(){ return W._gcLeadsHubKit || {}; }
function stageOf(l){ try { return kit().stageOf ? s(kit().stageOf(l)) : s(l.stage); } catch (e) { return s(l.stage); } }
function isShut(l){ try { return kit().shut ? !!kit().shut(l) : false; } catch (e) { return false; } }
function isArch(l){ try { return kit().archived ? !!kit().archived(l) : (l.archived === true || /^archived$/i.test(s(l.status))); } catch (e) { return false; } }
function statusOf(l, arch){ if (arch) return 'Archived'; var st = stageOf(l) || 'New Lead'; if (st !== 'Won' && st !== 'Lost' && isShut(l)) return 'Closed'; return st; }
function prioOf(l){ var p = Math.round(+(l && l.priority)); return p >= 1 && p <= 10 ? p : 0; }
function fmtDue(d){ d = s(d); if (!d) return ''; try { if (W._gcLA && W._gcLA.fmtDue) return s(W._gcLA.fmtDue(d)); } catch (e) {} return d.slice(0, 16).replace('T', ' '); }
function pool(){
  var K = kit(), all = [], vis = {}, sc = null;
  try { all = arr(K.all ? K.all() : []); } catch (e) { all = []; }
  try { W._gcLeadScope.visible().forEach(function(id){ vis[s(id)] = 1; }); } catch (e) { return { list: [], all: all, scope: null }; }
  try { sc = W._gcLeadScope.of(); } catch (e) {}
  var out = [];
  all.forEach(function(l){
    if (!l || !l.id) return;
    if (vis[s(l.id)]) { out.push({ l: l, arch: false }); return; }
    if (isArch(l)) { var ok = false; try { ok = !!W._gcLeadScope.has(l); } catch (e) {} if (ok) out.push({ l: l, arch: true }); }   /* archived: only one this person's scope covers */
  });
  return { list: out, all: all, scope: sc };
}
/* Lead Inbox items not made into a lead yet (the all-leads profiles only — the inbox is theirs) */
function inboxExtra(P){
  if (!P.scope || P.scope.kind !== 'all') return [];
  var k = null; try { k = JSON.parse(localStorage.getItem('gc_ldi_cache_v2') || 'null'); } catch (e) { return []; }
  var items = arr(k && k.items); if (!items.length) return [];
  var have = {}; P.all.forEach(function(l){ if (l) { have[s(l.id)] = 1; if (s(l.inboxId)) have['#' + s(l.inboxId)] = 1; } });
  return items.filter(function(it){
    if (!it || !it.id || have['#' + s(it.id)] || have['LEADIN-' + s(it.id).replace(/^LI-/, '')] || have[s(it.id)]) return false;
    return !(it.deleted || it.dismissed || it.notInterested || /dismiss|not.?interested|merged|deleted|spam/i.test(s(it.status || it.state)));
  }).map(function(it){ return { l: { id: s(it.id), name: s(it.title), address: s(it.address), city: s(it.city), state: s(it.state), gc: s(it.gc), owner: s(it.owner),
    bidNumber: s(it.bidNumber || it.solicitation), source: s(it.source), scope: s(it.scope), notes: s(it.summary || it.notes), bidDue: s(it.bidDue), priority: it.priority,
    trades: it.trades, updatedAt: s(it.rev || it.receivedAt) }, inbox: true }; });
}

/* ── the search ── */
function find(q){
  var tk = toks(q); if (!tk.length || s(q).trim().length < 2 || !allowed()) return [];
  var P = pool(), rows = P.list.concat(inboxExtra(P)), res = [];
  rows.forEach(function(r){
    var w = words(r.l); if (!hasAll(w.all, tk)) return;
    var arch = !!r.arch, st = r.inbox ? 'Lead Inbox' : statusOf(r.l, arch), open = !arch && !/^(Won|Lost|Closed)$/.test(st);
    res.push({ id: s(r.l.id), title: titleOf(r.l), status: st, due: s(r.l.bidDue), prio: prioOf(r.l), archived: arch, inbox: !!r.inbox, l: r.l,
      tHit: hasAll(w.title, tk), tStart: w.title.indexOf(tk[0]) === 0, open: open });
  });
  var dueT = function(x){ var t = Date.parse(x.due); return isFinite(t) ? t : 9e15; };
  res.sort(function(a, b){
    return (a.archived - b.archived) || (b.tHit - a.tHit) || (b.open - a.open) || (b.tStart - a.tStart) || (b.prio - a.prio) || (dueT(a) - dueT(b)) || (a.title < b.title ? -1 : a.title > b.title ? 1 : 0);
  });
  return res;
}
function badge(t, fg, bg){ return "<span style='display:inline-block;padding:1px 6px;border-radius:9px;font-size:9.5px;font-weight:700;line-height:1.5;color:" + fg + ';background:' + bg + "'>" + esc(t) + '</span>'; }
function prioBadge(p){ if (!p) return ''; var hi = p >= 8, md = p >= 5; return badge('P' + p, hi ? '#fecaca' : md ? '#fde68a' : '#cbd5e1', hi ? '#ef444433' : md ? '#f59e0b2e' : '#94a3b82e'); }
function statusBadge(st){
  var c = { Won: ['#bbf7d0', '#22c55e2e'], Lost: ['#cbd5e1', '#64748b33'], Closed: ['#cbd5e1', '#64748b33'], Archived: ['#cbd5e1', '#64748b33'], 'Lead Inbox': ['#e9d5ff', '#a855f72e'] }[st] || ['#bfdbfe', '#3b82f62e'];
  return badge(st, c[0], c[1]);
}
function hitOf(x){
  var l = x.l, who = [s(l.gc) && 'GC: ' + s(l.gc), s(l.owner) && 'Owner: ' + s(l.owner), !s(l.gc) && !s(l.owner) && s(l.client || l.dueToCompany)].filter(Boolean).join(' · ');
  var d1 = [s(l.source || l.leadSource), s(l.bidNumber || l.solicitationNo || l.solicitation) && '#' + s(l.bidNumber || l.solicitationNo || l.solicitation), [s(l.city), s(l.state)].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
  var due = fmtDue(x.due);
  return { type: 'lead', group: GROUP, icon: x.inbox ? '📥' : '🎯', label: x.title, detail: [who, d1].filter(Boolean),
    badges: "<div data-gc-leadbadges='1' style='display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin:3px 0 2px'>" + statusBadge(x.status) + prioBadge(x.prio)
      + (due ? "<span style='font-size:10px;color:#9fb6d3'>Due " + esc(due) + '</span>' : "<span style='font-size:10px;color:#6b8ab5'>No due date</span>")
      + (s(l.pm || l.estimator) ? "<span style='font-size:10px;color:#6b8ab5'>· " + esc(s(l.pm || l.estimator)) + '</span>' : '') + '</div>',
    leadHit: { id: x.id, archived: x.archived, inbox: x.inbox, title: x.title } };
}
/* the top search box: the 🎯 Leads group after Features & settings, before the rest */
function merge(hits, q){
  hits = arr(hits); var f = []; try { f = find(q); } catch (e) { f = []; }
  if (!f.length) return hits;
  var rows = f.slice(0, CAP).map(hitOf);
  if (f.length > CAP) rows.push({ type: 'leadsall', group: GROUP, icon: '→', label: 'See all ' + f.length + ' in Leads', detail: [], leadHit: { all: true, q: s(q).trim() } });
  var at = 0; while (at < hits.length && hits[at] && hits[at].group === 'Features & settings') at++;
  hits.forEach(function(h){ if (h && !h.group) h.group = 'Jobs, people & records'; });
  return hits.slice(0, at).concat(rows, hits.slice(at));
}

/* ── opening one: as a click on its row in Leads ── */
function later(f, ms){ return setTimeout(f, ms); }   /* local waits only — nothing here reaches the cloud */
function setView(v){ try { if (typeof W._setView === 'function') W._setView(v); } catch (e) {} }
function hub(){ return W._gcLeadsHub || null; }
function subTab(id){ try { var b = D.querySelector('#gc-leads-tabs button[data-gc-tab="' + id + '"]'); if (b) b.click(); return !!b; } catch (e) { return false; } }
function filterLeads(q, arch){
  setView('leads');
  var n = 0; (function go(){
    var H = hub(); n++;
    if (H && H.ui) { try { var U = H.ui(); U.q = s(q); U.arch = !!arch; } catch (e) {} }
    if (!D.getElementById('gc-leads-hub')) subTab('leads');
    try { if (H && H.redraw) H.redraw(); } catch (e) {}
    if (!D.getElementById('gc-leads-hub') && n < 12) later(go, 250);
  })();
}
function open(x){
  if (!x) return false;
  if (x.all) { filterLeads(x.q, false); return true; }
  if (x.inbox) { setView('leads'); var k = 0; (function go(){ if (!subTab('bidboard') && ++k < 12) later(go, 250); })(); return true; }
  if (x.archived) { filterLeads(x.title, true); return true; }
  if (typeof W._gcOpenLead !== 'function') { setView('leads'); return false; }
  var id = x.id, tries = 0, done = function(){ try { return hub() && hub().ui().open === id && !!D.getElementById('gcl-drawer'); } catch (e) { return false; } };
  (function go(){ try { if (W._gcOpenLead(id) || done()) return; } catch (e) { return; } if (++tries < 16) later(go, 250); })();
  return true;
}

W._gcLeadSearch = { find: function(q){ return find(q).map(function(x){ return { id: x.id, title: x.title, status: x.status, due: x.due, prio: x.prio, archived: x.archived, inbox: x.inbox }; }); },
  merge: merge, open: open, allowed: allowed };
})();
