#!/usr/bin/env python3
"""patch BOOKTHREE (owner 12/28): a name, a phone and an address are enough to book a new customer and an appointment, on the phone and
the computer; the rest is asked at the visit, not before. Doubles are still caught: the same phone, the same address, the same name.

  python3 tools/patch_BOOKTHREE.py [repo-dir]        (a second run says "already patched")

index.html and tools/apptinfo_block.js (the same text in both):
  • "Before you book" for an appointment needs the name (one is enough), a phone or an e-mail, and the street. Customer type, city, ZIP
    and type of work are there to fill in, never in the way. ＋ Make it a project still asks for everything, as before.
  • a name that says it is a company (LLC, Inc, Builders, Church, County …) counts as Commercial / GC when no type was picked, so the
    welcome rules read it as before (a company is never texted).
  • opening that appointment later shows "Ask at the visit" with only what is still missing; "Save changes" keeps it on the lead and its job.
index.html (GrayCo Field, New appointment → a new customer): the same name as a lead, a job or a customer is asked about once
  ("Use this one" / "Different person"); the same phone, e-mail or address stops a second lead, as before.
Nothing is sent to anybody by this."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.dirname(HERE)
MARK = 'patch BOOKTHREE'
BLOCK = [
("""    if (Object.keys(ch).length) saveProj(pid, ch);
""", """    if (made && !s(obj(v).trade)) ch.type = kindType(obj(v).kind);   /* patch BOOKTHREE: not known yet stays empty (the inbox says Commercial, and a homeowner would then never get the welcome text) */
    if (Object.keys(ch).length) saveProj(pid, ch);
"""),
("""function saveProj(id, ch){ return mine(""", """function kindType(k){ return k === 'homeowner' ? 'Residential Reno' : k === 'insurance' ? 'Insurance Claim' : biz(k) ? 'Commercial Reno' : ''; }
function saveProj(id, ch){ return mine("""),
("""   REQUIRED (only these): customer type""", """   patch BOOKTHREE (owner 12/28): FOR AN APPOINTMENT only a name (one is enough), a phone or an e-mail and the street are needed; the rest
   is asked at the visit: opening the appointment again shows "Ask at the visit" with what is still missing. The list below is
   what ＋ Make it a project asks for.
   REQUIRED (only these): customer type"""),
("""function check(v){
  v = obj(v); var miss = [];
  if (!KINDS""", """var CO_WORD = /\\b(inc|llc|l\\.l\\.c|corp|corporation|company|ltd|lp|llp|pllc|holdings|enterprises|construction|contractors|contracting|builders|properties|realty|apartments|hoa|associates|association|ministries|university|city of)\\b/i, CO_WORD3 = /\\S+ \\S+ .*\\b(church|schools?|academy|college|hospital|clinic|hotel|county|authority|department)\\b/i;   /* the second list are also last names: only in a longer name */
/* a company's name with no type picked: Commercial / GC, so nothing treats it as a homeowner */
function settle(v){ v = Object.assign({}, obj(v)); if (!v.kind && (s(v.company) || CO_WORD.test(fullOf(v)) || CO_WORD3.test(fullOf(v)))) { v.kind = 'gc'; v.company = s(v.company) || fullOf(v); v.first = ''; v.last = ''; } return v; }
function two(v){ return !!s(v.first) && !!s(v.last); }
function fullOf(v){ return [s(v.first), s(v.last)].filter(Boolean).join(' '); }
/* an appointment (patch BOOKTHREE): a name, a phone or an e-mail, the street. What is typed is still checked. */
function checkBook(v){
  v = obj(v); var miss = [], pOk = !!ph10(v.phone), eOk = okEmail(v.email);
  if (!fullOf(v) && !s(v.company)) miss.push({ k: 'name', t: 'name' });
  if (s(v.phone) && !pOk) miss.push({ k: 'phone', t: 'a 10-digit phone number' });
  if (s(v.email) && !eOk) miss.push({ k: 'email', t: 'a valid e-mail' });
  if (!s(v.phone) && !s(v.email)) miss.push({ k: 'contact', t: 'phone' });
  if (!okStreet(v.street)) miss.push({ k: 'street', t: 'address' });
  if (s(v.zip) && !okZip(v.zip)) miss.push({ k: 'zip', t: 'a 5-digit ZIP' });
  return { ok: !miss.length, missing: miss, book: true };
}
function check(v, path){
  if (path === 'sendpm' || path === 'field') return checkBook(v);
  v = obj(v); var miss = [];
  if (!KINDS"""),
("""function reason(c){ return c.ok ? '✓ Everything the portal and papers need is here.' : 'Booking is off until you add: '""",
 """function reason(c){ return c.ok ? (c.book ? '✓ Ready to book.' : '✓ Everything the portal and papers need is here.') : (c.book ? 'Still needed: ' : 'Booking is off until you add: ')"""),
("""  var full = s(v.first) && s(v.last) ? s(v.first) + ' ' + s(v.last) : '';
  if (biz(k)) { put('company', v.company); put('client', v.company);""", """  var full = fullOf(v);
  if (biz(k)) { v = Object.assign({}, v, { company: s(v.company) || full }); put('company', v.company); put('client', v.company);"""),
("""  if (biz(k)) { fill('company', v.company); fill('name', v.company); }
  else { fill('firstName', v.first); fill('lastName', v.last); if (s(v.first) && s(v.last)) fill('name', s(v.first) + ' ' + s(v.last)); }""",
 """  if (biz(k)) { fill('company', s(v.company) || fullOf(v)); fill('name', s(v.company) || fullOf(v)); }
  else { fill('firstName', v.first); fill('lastName', v.last); fill('name', fullOf(v)); }"""),
("""  else if (full) { put('firstName', v.first); put('lastName', v.last); put('client', full); put('contactName', full); }""",
 """  else if (full) { put('firstName', v.first); put('lastName', v.last); if (two(v) || !s(l.client)) put('client', full); if (two(v) || !s(l.contactName)) put('contactName', full); }   /* one name never takes the place of a full one */"""),
("""  if (who) put('client', who); if (biz(k) && full) put('contactName', full); else if (full) { put('firstName', v.first); put('lastName', v.last); put('contactName', full); }""",
 """  if (who && (biz(k) || two(v) || !s(p.client))) put('client', who); if (biz(k) && full && full !== who) put('contactName', full); else if (full && !biz(k)) { put('firstName', v.first); put('lastName', v.last); if (two(v) || !s(p.contactName)) put('contactName', full); }"""),
("""  '.gcai-hid{display:none!important}'""", """  '.gcai-sub{margin-top:10px;font-weight:700;font-size:13px;color:#4b5563}',
  '.gcai-hid{display:none!important}'"""),
("""function html(P){
  var v = P.v, c = check(v), has""", """function rowKind(P, c, note){
  return '<div class="gcai-r' + rowCls(c, 'kind') + '" data-gcai-row="kind"><div class="gcai-l">Customer type</div><div class="gcai-k" role="group" aria-label="Customer type">'
    + KINDS.map(function(k){ return '<button type="button" data-gcai-kind="' + k[0] + '" aria-pressed="' + (P.v.kind === k[0]) + '">' + k[1] + ' ' + k[2] + '</button>'; }).join('')
    + '</div>' + (note ? '<div class="gcai-n">' + note + '</div>' : '') + '</div>';
}
function rowTrade(P, c, bad){
  var v = P.v, T = trades(); if (s(v.trade) && T.indexOf(v.trade) < 0) T = [v.trade].concat(T);
  return '<div class="gcai-r' + rowCls(c, 'trade') + '" data-gcai-row="trade"><label for="gcai-t-' + esc(P.key) + '">Type of work</label><select id="gcai-t-' + esc(P.key) + '" data-gcai-f="trade"' + (bad ? ' class="e"' : '') + '><option value="">— pick the work —</option>'
    + T.map(function(t){ return '<option' + (t === v.trade ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></div>';
}
/* patch BOOKTHREE: the appointment's own panel: three things, then what can wait */
function htmlBook(P){
  var v = P.v, c = check(v, P.path), has = function(k){ return c.missing.some(function(m){ return m.k === k; }); };
  var h = '<div class="gcai-h">✅ Before you book <small>name, phone and address are enough</small></div>';
  if (biz(v.kind)) h += '<div class="gcai-r' + rowCls(c, 'name') + '" data-gcai-row="name"><label>Company</label>' + inp(P, 'company', 'Company name', ' autocomplete="organization"', has('name')) + '</div>';
  else h += '<div class="gcai-r' + rowCls(c, 'name') + '" data-gcai-row="name"><div class="gcai-l">Name</div><div class="gcai-g">' + inp(P, 'first', 'First name', ' autocomplete="given-name"', has('name')) + inp(P, 'last', 'Last name', ' autocomplete="family-name"', has('name')) + '</div></div>';
  h += '<div class="gcai-r' + rowCls(c, 'contact') + '" data-gcai-row="contact"><div class="gcai-l">Phone (or e-mail)</div><div class="gcai-g">'
    + inp(P, 'phone', 'Mobile phone', ' type="tel" inputmode="tel" autocomplete="tel"', has('phone') || has('contact')) + inp(P, 'email', 'E-mail', ' type="email" inputmode="email" autocomplete="email"', has('email')) + '</div></div>';
  h += '<div class="gcai-r' + (has('street') || has('zip') ? ' miss' : '') + '" data-gcai-row="addr"><div class="gcai-l">Address</div>' + inp(P, 'street', 'Street (123 Main St)', ' autocomplete="address-line1"', has('street'))
    + '<div class="gcai-g" style="margin-top:6px">' + inp(P, 'city', 'City', ' autocomplete="address-level2"') + '<span class="gcai-st">' + inp(P, 'state', 'ST', ' maxlength="2" autocomplete="address-level1"') + '</span><span class="gcai-zip">' + inp(P, 'zip', 'ZIP', ' inputmode="numeric" maxlength="10" autocomplete="postal-code"', has('zip')) + '</span></div></div>';
  h += '<div class="gcai-why' + (c.ok ? ' ok' : '') + '" data-gcai-why role="status" aria-live="polite">' + esc(P.skip ? '⚠ Booking anyway (' + P.skip.reason + ') — logged on the lead.' : reason(c)) + '</div>';
  h += '<div class="gcai-sub" data-gcai-wait>If you know it now. If not, it is asked at the visit:</div>' + rowKind(P, c) + rowTrade(P, c);
  return h;
}
/* patch BOOKTHREE: the appointment is opened again: what is still missing, nothing else (✓ Save changes keeps it) */
function askOf(v){ var a = []; if (!s(v.kind)) a.push('kind'); if (!biz(v.kind) && !(s(v.first) && s(v.last))) a.push('name'); if (!ph10(v.phone) || !okEmail(v.email)) a.push('contact'); if (!okStreet(v.street) || !s(v.city) || !okZip(v.zip)) a.push('addr'); if (!s(v.trade)) a.push('trade'); return a; }
function htmlVisit(P){
  var v = P.v, c = { missing: [] }, has = function(k){ return P.ask.indexOf(k) >= 0; }, h = '<div class="gcai-h">🏠 Ask at the visit <small>still missing for this customer</small></div>';
  if (has('kind')) h += rowKind(P, c);
  if (has('name')) h += '<div class="gcai-r" data-gcai-row="name"><div class="gcai-l">Name</div><div class="gcai-g">' + inp(P, 'first', 'First name', ' autocomplete="given-name"') + inp(P, 'last', 'Last name', ' autocomplete="family-name"') + '</div></div>';
  if (has('contact')) h += '<div class="gcai-r" data-gcai-row="contact"><div class="gcai-l">Phone and e-mail</div><div class="gcai-g">' + inp(P, 'phone', 'Mobile phone', ' type="tel" inputmode="tel" autocomplete="tel"') + inp(P, 'email', 'E-mail', ' type="email" inputmode="email" autocomplete="email"') + '</div></div>';
  if (has('addr')) h += '<div class="gcai-r" data-gcai-row="addr"><div class="gcai-l">Address</div>' + inp(P, 'street', 'Street (123 Main St)', ' autocomplete="address-line1"') + '<div class="gcai-g" style="margin-top:6px">' + inp(P, 'city', 'City', ' autocomplete="address-level2"') + '<span class="gcai-st">' + inp(P, 'state', 'ST', ' maxlength="2" autocomplete="address-level1"') + '</span><span class="gcai-zip">' + inp(P, 'zip', 'ZIP', ' inputmode="numeric" maxlength="10" autocomplete="postal-code"') + '</span></div></div>';
  if (has('trade')) h += rowTrade(P, c);
  return h + '<div class="gcai-n">Fill in what you find out, then tap ✓ Save changes.</div>';
}
function html(P){
  if (P.path === 'visit') return htmlVisit(P); if (P.path !== 'convert') return htmlBook(P);
  var v = P.v, c = check(v, P.path), has"""),
("""  set('cname', biz(v.kind) ? s(v.company) : [s(v.first), s(v.last)].filter(Boolean).join(' '));""", """  set('cname', biz(v.kind) ? s(v.company) || fullOf(v) : fullOf(v));"""),
("""  if (!btn) return; var c = check(P.v), off""", """  if (!btn || P.path === 'visit') return; var c = check(P.v, P.path), off"""),
("""function paint(el, P){ var c = check(P.v); el""", """function paint(el, P){ var c = P.path === 'visit' ? { ok: true } : check(P.v, P.path); el"""),
("""  var P = el.__P; if (!P) return; var c = check(P.v), has = function""", """  var P = el.__P; if (!P || P.path === 'visit') return; var c = check(P.v, P.path), has = function"""),
("""  var bad = { first: has('name') && !s(P.v.first), last: has('name') && !s(P.v.last), company: has('name'), phone: has('phone') || has('contact'), email: has('email') || has('contact'),""",
 """  var bad = { first: has('name') && !s(P.v.first), last: has('name') && !s(P.v.last), company: has('name'), phone: has('phone') || has('contact'), email: has('email') || (has('contact') && !c.book),"""),
("""  if ((!!any) !== (!c.ok && !P.skip && isOwnerAdmin()))""", """  if (!c.book && (!!any) !== (!c.ok && !P.skip && isOwnerAdmin()))"""),
("""    P.v[f] = t.value; P.focus =""", """    P.v[f] = t.value; P.touched = true; P.focus ="""),
("""if (!P || !f) return; P.v[f] = t.value;
""", """if (!P || !f) return; if (P.v[f] !== t.value) P.touched = true; P.v[f] = t.value;
"""),
("""var k = b.getAttribute('data-gcai-kind'); P.v.kind = k;""", """var k = b.getAttribute('data-gcai-kind'); if (P.path !== 'convert' && P.v.kind === k) k = ''; P.touched = true; P.v.kind = k;
      if (P.path !== 'convert') { if (biz(k) && !s(P.v.company)) P.v.company = fullOf(P.v); else if (!biz(k) && !fullOf(P.v) && s(P.v.company)) { var n1 = splitName(P.v.company); P.v.first = n1.first; P.v.last = n1.last; } }   /* patch BOOKTHREE: the typed name moves along; a second tap takes the type off */"""),
("""missing: check(P.v).missing.map""", """missing: check(P.v, P.path).missing.map"""),
("""    if (!fc.isNew || !(fc.leadId || fc.fresh)) {""", """    var vl = fc.isNew ? null : leadById(o.__pmf.x.leadId);   /* patch BOOKTHREE: the visit */
    if (vl) { var vP = stateFor('visit:' + s(vl.id) + ':' + sheetKey(o), 'visit', s(vl.id), fromLead(vl)); if (!vP.ask) vP.ask = askOf(vP.v);
      if (vP.ask.length) { var va = o.querySelector('[data-f="err"]') || btn; if (va) mount(vP, o, function(el){ va.parentNode.insertBefore(el, va); }, btn); return; } }
    if (!fc.isNew || !(fc.leadId || fc.fresh)) {"""),
("""  if (!fc || !fc.isNew || !(fc.leadId || fc.fresh)) return null;
""", """  if (fc && !fc.isNew) { var vl = leadById(o.__pmf.x.leadId), vP = vl && PANELS['visit:' + s(vl.id) + ':' + sheetKey(o)]; return vP && vP.touched ? { path: 'visit', o: o, P: vP, leadId: s(vl.id) } : null; }   /* patch BOOKTHREE */
  if (!fc || !fc.isNew || !(fc.leadId || fc.fresh)) return null;
"""),
("""  var P = g.P, c = check(P.v);
""", """  if (g.path === 'visit') return saveVisit(e, b, g);   /* patch BOOKTHREE */
  var P = g.P, c = check(P.v, P.path);
"""),
("""  STATS.booked++;
""", """  STATS.booked++; if (g.path !== 'convert') { P = Object.assign({}, P, { v: settle(P.v) }); }   /* patch BOOKTHREE: a company's name is a company */
"""),
("""function stop(e){ e.preventDefault();""", """/* patch BOOKTHREE: what was found out at the visit goes on the lead (and the empty fields of its job), then the form's own save goes on */
function saveVisit(e, b, g){
  var v = {}, P = g.P, bad = (s(P.v.phone) && !ph10(P.v.phone) && 'the phone needs 10 digits') || (s(P.v.email) && !okEmail(P.v.email) && 'the e-mail is not complete') || (s(P.v.zip) && !okZip(P.v.zip) && 'the ZIP needs 5 digits');
  if (bad) { stop(e); var er = g.o.querySelector('[data-f="err"]'); if (er) er.textContent = 'Ask at the visit: ' + bad + '.'; return; }
  v = settle(P.v); P.touched = false;
  var wb = writeBack(g.leadId, v, null, 'asked at the visit'), l = leadById(g.leadId), pj = l && ((s(l.pid) && liveProj(l.pid)) || jobOfLead(l));
  if (pj) { var ch = jobFields(pj, l, v, nowIso(), myName()); if (!ch.type && !s(pj.type) && kindType(v.kind)) ch.type = kindType(v.kind); Object.keys(ch).forEach(function(f){ if (/^(leadId|fromLeadId|status|statusLog|graycoOrigin|createdVia)$/.test(f) || OWNF.indexOf(f) >= 0 || (pj[f] != null && s(pj[f]) !== '' && !visitMay(f, pj, v))) delete ch[f]; }); if (Object.keys(ch).length) saveProj(pj.id, ch); }
  if (!wb.changed) return;
  stop(e);
  wb.promise.then(function(){ later(function(){ var nb = g.o.isConnected ? g.o.querySelector(PATHS.field.btn) : null; if (!nb) return; BYPASS = { el: nb, until: Date.now() + 3000 }; nb.disabled = false; try { nb.click(); } catch (x) {} }, 200); });
}
/* a value of the job that the visit may complete: the first name only → the full name, the street only → the whole address */
function visitMay(f, p, v){ var a = low(p[f]); if (/^(client|contactName)$/.test(f)) { var n = low(biz(v.kind) ? s(v.company) : fullOf(v)); return n !== a && (n.indexOf(a + ' ') === 0 || a === low(fullOf(v))); } if (f === 'address') return low(joinAddr(v)).indexOf(a) === 0; if (f === 'type') return !s(p.trade) && s(p.type) === kindType(s(p.custKind)); return false; }
function stop(e){ e.preventDefault();"""),
("""  var full = s(v.first) && s(v.last) ? s(v.first) + ' ' + s(v.last) : '', who = biz(k) ? s(v.company) : full;""", """  var full = fullOf(v), who = biz(k) ? s(v.company) || full : full;"""),
("""cm = check(cP.v).missing;""", """cm = check(cP.v, 'convert').missing;"""),
]
PAGE = [
('''{k:"source",l:"How did you hear about us? *",type:"select",reqNew:1,opts:''', '''{k:"source",l:"How did you hear about us?",type:"select"/* patch BOOKTHREE: not needed to save a new lead */,opts:'''),
("""  if (kind === 'appt') pflWire(o);   /* patch PROPFIX: a new customer already in the CRM is offered */
""", """  if (kind === 'appt') pflWire(o);   /* patch PROPFIX: a new customer already in the CRM is offered */
  if (kind === 'appt') later(function(){ try { if (W._gcApptInfo) W._gcApptInfo.scan(); } catch (e) {} }, 0);   /* patch BOOKTHREE: “Ask at the visit” shows however the appointment was opened */
"""),
("""<div class="gc-pmf-hint" data-f="cmatch" role="status" hidden></div>""", """<div class="gc-pmf-hint" data-f="cmatch" role="status" hidden></div>"""),
("""      var mm = pflMatch(af.cphone, val(o, 'cemail'), af.caddr);
      if (mm) { pflShow(o, mm); return err(o, pflSay(mm) + ' Tap “Use this one” — no second lead is made.'); }
""", """      var mm = pflMatch(af.cphone, val(o, 'cemail'), af.caddr, af.cname, o.__pflNot);   /* patch BOOKTHREE: + the same name */
      if (mm && !(mm.kind === 'cust' && s(o.__pflCust) === s(mm.rec.id))) { pflShow(o, mm); var mh = o.querySelector('[data-f="cmatch"]'); if (mh && mh.scrollIntoView) mh.scrollIntoView({ block: 'center' });
        return err(o, pflSay(mm) + (mm.ask ? ' Tap “Use this one” or “Different person”.' : ' Tap “Use this one” — no second lead is made.')); }
"""),
("""notes: notes, sched: rec.id }, me, at);
      rec.leadId""", """notes: notes, sched: rec.id, cust: s(o.__pflCust) }, me, at);
      rec.leadId"""),
("""function pflMatch(phone, email, addr){
""", """/* patch BOOKTHREE (owner 12/28: "doubles are still caught: same phone, same address, same name"): the same first and last name (or company) is a question,
   not a stop — two people can share a name; not: the ones the person already said are somebody else */
function pflNm(v){ var n = low(v).replace(/[^a-z0-9]+/g, ' ').trim(); return /\\S \\S/.test(n) && n.length > 4 ? n : ''; }
function pflMatch(phone, email, addr, name, not){
  var r = pflStrong(phone, email, addr); if (r) return r;
  var n = pflNm(name), st = pflStreet(addr), no = arr(not).map(s); if (!n && !st) return null;
  var F = ['client', 'contactName', 'contact', 'customer', 'company', 'name'], has = function(x){ return !!n && (F.some(function(k){ return pflNm(x[k]) === n; }) || pflNm(s(x.firstName) + ' ' + s(x.lastName)) === n); }, free = function(k, x){ return no.indexOf(k + s(x.id)) < 0; };
  var l = pflLeads().filter(function(x){ return x && x.deleted !== true && !x.converted && !/^(lost|dead|junk|declined|archived)$/i.test(s(x.stage || x.status)) && free('l:', x) && has(x); })[0];
  if (l) return { kind: 'lead', rec: l, name: s(l.client || l.contactName || l.name), why: 'name', ask: true };
  var J = arr(C().projects).filter(function(x){ return x && x.deleted !== true && !/^(lost|cancell?ed|dead|declined)$/i.test(s(x.status)) && free('j:', x) && has(x); }), done = function(x){ return /complet|closed|paid|done|archiv/i.test(s(x.status)); };
  var p = J.filter(function(x){ return !done(x); })[0];
  if (p) return { kind: 'job', rec: p, name: s(p.name || p.client), why: 'name', ask: true };
  var c = arr(C().customers).filter(function(x){ return x && x.deleted !== true && !s(x.mergedInto) && free('c:', x) && (has(x) || (st && pflStreet(x.address) === st)); })[0];
  if (c) return { kind: 'cust', rec: c, name: s(c.name || c.company) || 'a customer', why: has(c) ? 'name' : 'address', ask: true };
  p = J[0]; return p ? { kind: 'job', rec: p, name: s(p.name || p.client), why: 'name', ask: true } : null;
}
function pflStrong(phone, email, addr){
"""),
("""function pflSay(m){ return 'Already in the CRM: the ' + (m.kind === 'job' ? 'job' : 'lead')""", """function pflSay(m){ return 'Already in the CRM: the ' + (m.kind === 'job' ? 'job' : m.kind === 'cust' ? 'customer' : 'lead')"""),
("""data-pfl-use="' + (m.kind === 'job' ? 'j:' : 'l:') + esc(s(m.rec.id)) + '" style="margin-top:6px">Use this one</button>' : '';""", """data-pfl-use="' + (m.kind === 'job' ? 'j:' : m.kind === 'cust' ? 'c:' : 'l:') + esc(s(m.rec.id)) + '" style="margin-top:6px">Use this one</button>' + (m.ask ? ' <button type="button" class="gc-pmf-back" data-pfl-not="' + (m.kind === 'job' ? 'j:' : m.kind === 'cust' ? 'c:' : 'l:') + esc(s(m.rec.id)) + '" style="margin-top:6px">Different person</button>' : '') : '';"""),
("""  var hint = function(){ if (val(o, 'with') !== 'new') return; pflShow(o, pflMatch(val(o, 'cphone'), val(o, 'cemail'), val(o, 'caddr'))); };
  o.addEventListener('input', function(e){ var f = e.target && e.target.getAttribute && e.target.getAttribute('data-f'); if (f === 'cphone' || f === 'cemail' || f === 'caddr') hint(); });
""", """  o.__pflNot = []; o.__pflCust = '';   /* patch BOOKTHREE */
  var hint = function(){ if (val(o, 'with') !== 'new') return; var m = pflMatch(val(o, 'cphone'), val(o, 'cemail'), val(o, 'caddr'), val(o, 'cname'), o.__pflNot); if (m && m.kind === 'cust' && s(m.rec.id) === o.__pflCust) return; if (o.__pflCust) o.__pflCust = ''; pflShow(o, m); };
  o.addEventListener('input', function(e){ var f = e.target && e.target.getAttribute && e.target.getAttribute('data-f'); if (f === 'cphone' || f === 'cemail' || f === 'caddr' || f === 'cname') hint(); });
  o.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-pfl-not],[data-pfl-use^="c:"]'); if (!b) return; e.preventDefault(); e.stopImmediatePropagation(); var er = o.querySelector('[data-f="err"]'); if (er) er.textContent = '';
    if (b.hasAttribute('data-pfl-not')) { o.__pflNot.push(b.getAttribute('data-pfl-not')); hint(); return; }
    o.__pflCust = b.getAttribute('data-pfl-use').slice(2); var el = o.querySelector('[data-f="cmatch"]'), c = arr(C().customers).filter(function(x){ return s(x.id) === o.__pflCust; })[0]; if (el) el.textContent = '✓ On the customer “' + s(c && (c.name || c.company)) + '”. No second customer is made.';
  });
"""),
("""  try { var CL = arr(C().customers); cust = CL.filter(""", """  try { var CL = arr(C().customers); cust = (s(f.cust) && CL.filter(function(c){ return c && s(c.id) === s(f.cust); })[0]) || CL.filter("""),
]

def put(text, edits, where):
    for old, new in edits:
        if old == new: assert text.count(old) == 1, (where, old[:80]); continue
        assert text.count(old) == 1, (where, text.count(old), old[:100])
        text = text.replace(old, new)
    return text

said = []
bp = os.path.join(ROOT, 'tools', 'apptinfo_block.js')
if os.path.exists(bp):
    b = open(bp, encoding='utf-8').read()
    if MARK not in b: open(bp, 'w', encoding='utf-8').write(put(b, BLOCK, 'block copy')); said.append('tools/apptinfo_block.js')
ip = os.path.join(ROOT, 'index.html')
t = open(ip, encoding='utf-8').read()
i = t.index('<script id="gc-patch-apptinfo">'); j = t.index('</script>', i)
if MARK not in t[i:j]:
    t = t[:i] + put(t[i:j], BLOCK, 'index.html block') + t[j:]
    t = put(t, PAGE, 'index.html GrayCo Field')
    open(ip, 'w', encoding='utf-8').write(t); said.append('index.html')
print('patched BOOKTHREE: ' + ', '.join(said) if said else 'already patched')
