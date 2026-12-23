#!/usr/bin/env python3
"""patch HOMEPHOTOS (owner 12/23): "I need the Grayco photos button to be a button on app home page and once I take photos from there then I have
to create the project and enter information in so then I can save. If no welcome text has already been made then that's when we will do it."
+ "All people 4 max widgets up there … let them select their own main button widgets … Default what I said."
1. 📸 GrayCo Photos on the phone Home (every role): the camera / library first → the photos are kept on the phone at once (the photo store's own
   database, window._gcPhotos.hold) → tap a job (search: name, address, PO) or "＋ New job": the same ＋ Add job form (short: name, address,
   phone, e-mail, type of job, notes; what is already in comes up as he types) → Save makes the job through W._gcCreateJobFromSource('field') and files the photos on it (the usual upload queue).
   Left without saving: "📸 N photos waiting for a job" on Home, after a restart too.
2. The welcome: nothing new sends. The first photo on a customer's job and the first appointment already bring the ONE welcome with the portal
   link (netlify/functions/_lib/welcome.js: once per customer, portal live, send hours); this makes the records it looks for.
3. The four main buttons at the top of the phone Home, ✏️ Edit buttons (block gc-patch-homebtns = tools/homebtns.js).
Test: tools/tests/test_HOMEPHOTOS.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
T = os.path.join(root, 'tools')
def rd(f): return open(f, encoding='utf-8', errors='surrogateescape', newline='').read()
PH_A, PH_B = "/* ═════ 📸 Photo to a job — the camera first ═════ */\n", "/* ═════ 🧾 Snap a receipt — the Field's own expense screen, as a page, camera first ═════ */"
PHOTO = r'''/* ═════ 📸 GrayCo Photos — the camera first, then which job (patch HOMEPHOTOS, owner 12/23) ═════
   Every photo is kept on the phone the moment it is taken (W._gcPhotos.hold); it leaves only once it is on a job. */
var PH = { items: [], cust: true };
function holdBox(){ try { return (W._gcPhotos && W._gcPhotos.hold) || null; } catch (e) { return null; } }
function whoAmI(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function heldAll(){ var H0 = holdBox(); if (!H0) return Promise.resolve([]); return H0.all().then(function(L){ var m = whoAmI(); return arr(L).filter(function(x){ return x && x.blob && (!x.who || !m || x.who === m); }).sort(function(a, b){ return a.at - b.at; }); }, function(){ return []; }); }
function heldItem(x, on){ var f = x.blob; try { f = new File([x.blob], x.name || 'photo.jpg', { type: x.type || 'image/jpeg', lastModified: x.lm || x.at }); } catch (e) {} return { k: x.k, f: f, on: on !== false, kept: true, rec: x }; }
function keep(it){
  var H0 = holdBox(); if (!H0) return Promise.resolve(false);
  var put = function(f){ return f.arrayBuffer().then(function(b){ return H0.put({ k: it.k, who: whoAmI(), at: Date.now(), name: s(it.f.name) || 'photo.jpg', type: s(f.type) || 'image/jpeg', lm: +it.f.lastModified || Date.now(), blob: new Blob([b], { type: s(f.type) || 'image/jpeg' }) }); }); };
  return put(it.f).catch(function(){ return W._gcPhoneFile ? W._gcPhoneFile.shrink(it.f).then(put) : Promise.reject(new Error('no room')); })   /* a full phone: a smaller copy */
    .then(function(){ it.kept = true; return true; }, function(e){ warn(e); it.kept = false; return false; });
}
function phReset(){ PH.items.forEach(function(x){ if (x.u) try { URL.revokeObjectURL(x.u); } catch (e) {} }); PH.items = []; PH.cust = true; }
function phPage(){ var o = D.getElementById('gc-ps-page'); return o && o.getAttribute('data-ps') === 'photo' ? o : null; }
function photoFlow(opt){
  var wait = !!(opt && opt.wait); phReset();
  var o = page('photo', '📸 GrayCo Photos',
    '<label class="big pri">📷 Take a photo<input type="file" accept="image/*" capture="environment" data-ps-cam></label>' +
    '<label class="big">🖼 Pick from my photos<input type="file" accept="image/*" multiple data-ps-lib></label>' +
    '<div class="m">Take the photos first, then pick the job or type in a new one.</div><div data-ps-held></div>' +
    '<button type="button" class="big" data-ps-gallery style="min-height:52px;font-size:16px;margin-top:14px">All job photos ›</button>', paintWait);
  o.__pick = photoSave;
  if (!wait) try { o.querySelector('[data-ps-cam]').click(); } catch (e) {}   /* in the tap itself: the camera opens at once */
  heldAll().then(function(L){
    if (phPage() !== o) return;
    var w = L.filter(function(x){ return !x.away; }), aw = L.length - w.length, h = o.querySelector('[data-ps-held]');
    if (wait && w.length && !PH.items.length) { PH.items = w.map(function(x){ return heldItem(x); }); photoStep(o); return; }
    if (h) h.innerHTML = (w.length ? '<button type="button" class="big" data-ps-wait>📸 ' + w.length + ' photo' + (w.length === 1 ? '' : 's') + ' waiting for a job ›</button>' : '') + (aw ? '<button type="button" class="big" data-ps-unaway style="min-height:48px;font-size:15px">Show ' + aw + ' put away</button>' : '');
  });
  return o;
}
function photoPick(files){
  var L = Array.prototype.slice.call(files || []).filter(function(f){ return f && (!f.type || /^image\//.test(f.type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name || '')); });
  if (!L.length) return;
  var o = phPage(); if (!o) return;
  var N = L.map(function(f, i){ return { k: 'hold:' + Date.now().toString(36) + '_' + i + '_' + Math.random().toString(36).slice(2, 7), f: f, on: true, kept: null }; });
  PH.items = PH.items.concat(N); photoStep(o);
  PH.busy = N.reduce(function(pr, it){ return pr.then(function(){ return keep(it); }); }, PH.busy || Promise.resolve()).then(function(){
    var bad = PH.items.filter(function(x){ return x.kept === false; }).length, e = phPage() && phPage().querySelector('[data-ps-nokeep]');
    if (e) { e.hidden = !bad; if (bad) e.textContent = '⚠ This phone is full: ' + (bad === 1 ? 'one photo is' : bad + ' photos are') + ' only on this page. Pick the job now, before you leave it.'; }
  });
}
function phOn(){ return PH.items.filter(function(x){ return x.on; }); }
function photoStep(o){
  var J = myJobs(), t = o.querySelector('.hd b'), bd = o.querySelector('.bd'); if (t) t.textContent = '📸 Which job?';
  var th = PH.items.map(function(x, i){ if (!x.u) try { x.u = URL.createObjectURL(x.f); } catch (e) {} return '<button type="button" class="phb" data-ps-ph="' + i + '" aria-pressed="' + x.on + '" aria-label="Photo ' + (i + 1) + '">' + (x.u ? '<img alt="" src="' + esc(x.u) + '">' : '📷') + '<i>✓</i></button>'; }).join('');
  bd.innerHTML = '<div class="thumbs">' + th + '</div><div class="m" data-ps-n></div><div class="m" data-ps-nokeep role="status" hidden style="color:#92400e;font-weight:700"></div>' +
    '<label class="big" style="min-height:52px;font-size:16px">＋ Add another photo<input type="file" accept="image/*" multiple data-ps-lib></label>' +
    '<div class="k">Can the customer see them in their portal?</div><div class="seg" data-ps-cust><button type="button" data-v="1" aria-pressed="' + PH.cust + '">👁 Yes</button><button type="button" data-v="0" aria-pressed="' + !PH.cust + '">🔒 No, staff only</button></div>' +
    '<button type="button" class="big pri" data-ps-newjob>＋ New job</button>' + apptRows() + '<div class="k">Or one that is already in</div>' + (J.length ? jobRows(J).replace('Search my jobs (', 'Search jobs and leads (') : noJobs()) + leadRows() +
    '<button type="button" class="big" data-ps-away style="min-height:48px;font-size:15px;margin-top:14px;color:#6b7280">Not needed: put the ticked photos away</button>';
  o.setAttribute('data-ps-step', 'job'); phCount(o);
}
function phCount(o){ var n = phOn().length, e = o.querySelector('[data-ps-n]'); if (e) e.innerHTML = '<b>' + n + ' photo' + (n === 1 ? '' : 's') + '</b>' + (PH.items.length > 1 ? ' ticked. Tap a photo to leave it for another job.' : ''); }
function phDrop(items){ var H0 = holdBox(); PH.items = PH.items.filter(function(x){ return items.indexOf(x) < 0; }); return Promise.resolve(PH.busy).then(function(){ return Promise.all(items.map(function(x){ return H0 ? H0.drop(x.k).catch(function(){}) : null; })); }).then(paintWait); }
/* the ticked photos → GrayCo Photos on this job (its own queue: no signal is fine); off the waiting list only once they are in it */
function photoTo(pid, tag){
  var L = phOn(); if (!L.length) return Promise.resolve({ added: [], dup: 0 });
  return Promise.resolve(W._gcPhotos.capture(String(pid), L.map(function(x){ return x.f; }), tag, { customer: PH.cust })).then(function(r){
    if (((r && r.added && r.added.length) || 0) + ((r && r.dup) || 0) < 1) throw new Error('the photos did not open');
    return phDrop(L).then(function(){ return r; });
  });
}
function photoSave(pid){
  var o = phPage(), L = phOn(); if (!o || !L.length) { if (o) toast('Tick a photo first.'); return; }
  var p = proj(pid), J = myJobs();
  if (!seesAll() && !J.some(function(q){ return s(q.id) === s(pid); })) { toast('That job is not one of yours.'); return; }
  if (!W._gcPhotos || typeof W._gcPhotos.capture !== 'function') { toast('GrayCo Photos is not on this phone yet — reload.'); return; }
  touchRecent(pid);
  var bd = o.querySelector('.bd');
  bd.innerHTML = '<div class="empty">Saving ' + L.length + ' photo' + (L.length === 1 ? '' : 's') + '…</div>';
  photoTo(pid, 'During').then(function(r){
    var n = (r && r.added && r.added.length) || 0, dup = (r && r.dup) || 0, left = PH.items.length;
    if (!D.getElementById('gc-ps-page') || D.getElementById('gc-ps-page') !== o) return;
    var nm = p ? s(p.name) : 'the job';
    bd.innerHTML = '<div id="gc-ps-saved" role="status"><span style="font-size:22px">✓</span><span>Saved — ' + esc(n + ' photo' + (n === 1 ? '' : 's') + ' on ' + nm) + '<small>' + esc(dup ? dup + ' was already there — not added twice. ' : '') + 'They upload on their own.</small></span></div>' +
      (left ? '<button type="button" class="big pri" data-ps-wait>📸 ' + left + ' more waiting for a job ›</button>' : '') +
      '<label class="big' + (left ? '' : ' pri') + '">📷 Take another<input type="file" accept="image/*" capture="environment" data-ps-cam></label><button type="button" class="big" data-ps-home>‹ Home</button>';
    var t = o.querySelector('.hd b'); if (t) t.textContent = '📸 Saved'; S.saved++;
  }, function(e){ warn(e); photoStep(o); toast('Not saved — ' + (e && e.message || 'try again') + '. The photos are still here.'); });
}
/* what is already in: the jobs, the leads without a job, the appointments on neither. own = this person may read it (a PM never reads another PM's) */
function inCrm(){
  var J = myJobs(), all = seesAll(), mineJ = {}, me = {}, out = [], jobOf = {}, L = {}, A = []; J.forEach(function(p){ mineJ[s(p.id)] = 1; });
  try { me = W._gcPmTrack ? W._gcPmTrack.me() : {}; } catch (e) {}
  var priv = all && me.priv !== false, n = low(me.name), em = whoAmI(), named = function(v){ v = low(v && typeof v === 'object' ? v.email || v.name : v); return !!v && (v === n || v === em); };
  arr(C().projects).forEach(function(p){
    if (!p || p.deleted || p.archived || /^(lost|cancell?ed|dead|declined)$/i.test(s(p.status))) return;
    [p.leadId, p.fromLeadId, p.convertedFrom].forEach(function(k){ if (s(k)) jobOf[s(k)] = s(p.id); });
    out.push({ k: 'job', id: s(p.id), name: s(p.name) || s(p.client), who: s(p.client), phone: digits(p.clientPhone || p.phone), email: low(p.clientEmail || p.email), addr: s(p.address || p.jobAddress), own: all || !!mineJ[s(p.id)] });
  });
  var byJob = {}; out.forEach(function(x){ byJob[x.id] = x; });
  allLeads().forEach(function(l){
    if (!l || !s(l.id) || l.deleted || l.archived || s(l.mergedInto) || /lost|dead/i.test(s(l.stage)) || !leadOk(l)) return;
    var pid = jobOf[s(l.id)] || [l.projectId, l.pid, l.jobId, l.convertedTo, l.convertedPid].map(s).filter(function(x){ return byJob[x]; })[0], ph = digits(l.phone || l.clientPhone), e = low(l.email || l.clientEmail);
    if (pid) { var j = byJob[pid]; if (j) { jobOf[s(l.id)] = pid; j.phone = j.phone || ph; j.email = j.email || e; j.addr = j.addr || s(l.address || l.jobAddress); } return; }
    var nm = s(l.client || l.contactName || l.customer || l.name);
    out.push(L[s(l.id)] = { k: 'lead', id: s(l.id), leadId: s(l.id), name: nm || s(l.name), who: nm, phone: ph, email: e, addr: s(l.address || l.jobAddress), type: s(l.type), own: priv || [l.pm, l.pmEmail, l.createdBy, l.addedBy, l.assignedTo, l.apptFor].some(named) });
  });
  arr(C().schedule).forEach(function(r){
    if (!r || !s(r.id) || r.deleted || /cancel/i.test(s(r.status)) || !(s(r.apptKind) || r.type === 'appointment' || r.source === 'sendpm' || (!s(r.vendor) && /^(estimate|site visit|consult)/i.test(s(r.type) + ' ' + s(r.title))))) return;
    var pid = s(r.pid) && byJob[s(r.pid)] ? s(r.pid) : jobOf[s(r.leadId)] || '', l = L[s(r.leadId)], mine = [r.assignee, r.who, r.by, r.createdBy].some(named), day = s(r.date).slice(0, 10), when = day + (s(r.time) ? ' ' + s(r.time) : '');
    var x = pid ? byJob[pid] : l; if (x) { if (l && mine) l.own = true; if (!x.day || Math.abs(Date.parse(day) - Date.now()) < Math.abs(Date.parse(x.day) - Date.now())) { x.day = day; x.when = when; } }
    else out.push(x = { k: 'appt', id: s(r.id), rec: r, name: s(r.customer) || s(r.title), who: s(r.customer), phone: digits(r.phone), email: low(r.email), addr: s(r.address), day: day, when: when, own: priv || mine });
    if (mine) A.push({ x: x, day: day, when: when });
  });
  out.appts = A; return out;
}
function addrOf(a){ var m = low(a).replace(/[.,#]/g, ' ').replace(/\s+/g, ' ').match(/^\s*(\d+)\s+(?:(?:n|s|e|w|north|south|east|west)\s+)?([a-z0-9]{3,})(?:\s+([a-z0-9]+))?/), sf = /^(st|street|rd|road|ave|avenue|dr|drive|ln|lane|cv|cove|ct|court|blvd|cir|circle|pl|place|way|hwy|pkwy)$/; return m ? { n: m[1], a: m[2], b: m[3] && !sf.test(m[3]) ? m[3] : '' } : null; }
/* v = { name, phone, email, address } → { list: his to pick (at most 4), strong: the same phone / e-mail / address, hid: one he may not read } */
function matchOf(IN, v){
  var ph = digits(v.phone), em = low(v.email), a = addrOf(v.address), nm = low(v.name), out = [], hid = false; if (ph.length !== 10) ph = ''; if (!/^\S+@\S+\.\S+$/.test(em)) em = '';
  IN.forEach(function(x){
    var b = a && addrOf(x.addr), why = ph && x.phone === ph ? 'the same phone' : em && x.email === em ? 'the same e-mail' : b && a.n === b.n && a.a === b.a && (!a.b || !b.b || a.b === b.b) ? 'the same address' : '';
    if (why && !x.own) { hid = true; return; }
    if (x.own && (why || (nm.length >= 3 && low(x.name + ' ' + x.who).indexOf(nm) >= 0))) out.push({ x: x, why: why });
  });
  out.sort(function(p, q){ return (q.why ? 2 : 0) + (q.x.k === 'job' ? 1 : 0) - (p.why ? 2 : 0) - (p.x.k === 'job' ? 1 : 0); });
  return { list: out.slice(0, 4), strong: out.some(function(m){ return m.why; }), hid: hid };
}
/* the CRM's typed-text guard refills an empty box for 15 minutes: never one customer's phone or e-mail into another's form */
function noDrafts(){ PH.draft = null; try { if (W._gcClearDrafts) W._gcClearDrafts(); } catch (e) { warn(e); } }
function kindTx(x){ return x.k === 'job' ? 'job' : x.k === 'appt' || x.when ? 'appointment ' + s(x.when) : 'lead'; }
function srcRow(x, sub){ return '<button type="button" class="row" ' + (x.k === 'job' ? 'data-ps-job="' + esc(x.id) + '"' : 'data-ps-from="' + esc(x.k + ':' + x.id) + '"') + ' data-q="' + esc(low([x.name, x.who, x.addr, x.phone].join(' '))) + '"><span class="tx">' + esc(x.name || x.addr || 'Customer') + '<small>' + esc([sub, x.addr].filter(Boolean).join(' · ')) + '</small></span><span class="go">›</span></button>'; }
/* his appointments from yesterday to tomorrow, nearest first: he is standing there */
function apptRows(){
  PH.src = inCrm(); var near = PH.src.appts.map(function(r){ return { r: r, d: Math.abs(Date.parse(r.day + 'T12:00:00') - Date.now()) }; }).filter(function(q){ return q.d < 36 * 36e5 && (q.r.x.k !== 'job' || q.r.x.own); }).sort(function(a, b){ return a.d - b.d; }), seen = {};
  near = near.filter(function(q){ var k = q.r.x.k + q.r.x.id; if (seen[k]) return false; return seen[k] = true; }).slice(0, 5);
  return near.length ? '<div class="k">My appointments</div>' + near.map(function(q){ return srcRow(q.r.x, '📅 ' + q.r.when); }).join('') : '';
}
function leadRows(){ var L = PH.src.filter(function(x){ return x.k === 'lead' && x.own; }).slice(0, 200); return L.length ? '<div class="k">Leads</div><div data-ps-all>' + L.map(function(x){ return srcRow(x, kindTx(x)); }).join('') + '</div>' : ''; }
/* ＋ New job: the Field's ＋ Add job (the same maker), the short form: name, address, phone, e-mail, type of job, notes. from = a lead / appointment that fills it */
function photoNew(from){
  var o = phPage(), F = W._gcField, IN = PH.src || inCrm(), pick = null, none = false; if (!o || !phOn().length) { toast('Tick a photo first.'); return; }
  if (!F || !F.addJob) { toast('＋ Add job is not on this phone yet — reload.'); return; }
  var ID = { client: 'name', address: 'addr', phone: 'phone', email: 'email', type: 'type', scope: 'scope' }, f, g = function(k){ return f.querySelector('#gc-aj-' + ID[k]); }, val = function(k){ return s(g(k).value); };
  function vals(){ return { name: val('client'), phone: val('phone'), email: val('email'), address: val('address') }; }
  function say(m){ var e = f.querySelector('#gc-aj-err'); e.hidden = !m; e.textContent = m || ''; }
  function paint(){
    var bx = f.querySelector('#gc-aj-has'), M = pick ? null : matchOf(IN, vals()), h = '';
    if (pick) h = '<b>✓ ' + esc((pick.k === 'appt' || pick.when ? 'The appointment' : 'The lead') + ' already in: ' + (pick.who || pick.name)) + '</b><button type="button" data-aj-none>Not this one</button>';
    else if (M.list.length && !none) h = '<b>Already in the CRM? Tap it, the photos go there.</b>' + M.list.map(function(m){ return '<button type="button" data-aj-is="' + esc(m.x.k + ':' + m.x.id) + '">' + esc(m.x.name) + '<small>' + esc([kindTx(m.x), m.x.addr, m.why].filter(Boolean).join(' · ')) + '</small></button>'; }).join('') + (M.strong ? '<button type="button" data-aj-none>None of these: a new job</button>' : '');
    if (M && M.hid) h += '<div data-aj-hid>This may already be in the CRM. Ask the office.</div>';
    if (bx.__h !== h) { bx.__h = h; bx.innerHTML = h; } bx.hidden = !h; f.__open = !!(M && M.strong && !none);
  }
  function use(x){
    noDrafts(); if (x.k === 'job') { f.remove(); photoSave(x.id); return; }
    pick = x; if (x.who) g('client').value = x.who; if (x.phone) g('phone').value = x.phone; if (x.email) g('email').value = x.email; if (x.addr) g('address').value = x.addr;
    if (x.type) Array.prototype.some.call(g('type').options, function(q){ if (q.value && low(q.value).indexOf(low(x.type).split(/[\s–-]/)[0]) === 0) { g('type').value = q.value; return true; } return false; });
    say(''); paint();
  }
  F.addJob({ photos: phOn().map(function(x){ return x.u; }),
    wire: function(sheet){
      f = sheet; if (!from && PH.draft) Object.keys(ID).forEach(function(k){ g(k).value = s(PH.draft[k]); });
      f.addEventListener('input', function(e){ var i = e.target; if (/gc-aj-(name|phone|email|addr)/.test(i.id)) { var at = i.closest('.row') || i; at.insertAdjacentElement('afterend', f.querySelector('#gc-aj-has')); none = false; paint(); } say(''); PH.draft = {}; Object.keys(ID).forEach(function(k){ PH.draft[k] = val(k); }); });
      f.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-aj-is],[data-aj-none]'); if (!b) return; e.stopPropagation(); if (b.hasAttribute('data-aj-none')) { pick = null; none = true; say(''); paint(); return; } var k = b.getAttribute('data-aj-is'), x = IN.filter(function(q){ return q.k + ':' + q.id === k; })[0]; if (x) use(x); });
      if (from) { var x = IN.filter(function(q){ return q.k + ':' + q.id === from; })[0]; if (x) use(x); }
    },
    ready: function(d){
      var no = [!d.client && 'the name', !d.address && 'the address', !(digits(d.phone).length >= 10 || /^\S+@\S+\.\S+$/.test(d.email)) && 'a phone or e-mail'].filter(Boolean);
      if (no.length) { say('Still needed: ' + no.join(', ') + '.'); return false; }
      paint(); if (f.__open) { say('Tap the one that is already in, or “None of these”.'); return false; }
      d.type = d.type || 'Other'; if (pick && pick.leadId) d.leadId = pick.leadId; return true;
    },
    save: function(p){
      var mine = seesAll() || !p.__existing || myJobs().some(function(q){ return s(q.id) === s(p.id); }); if (mine) touchRecent(p.id);
      return photoTo(p.id, 'Before').then(function(){
        noDrafts(); var P = PM(); if (pick && pick.k === 'appt' && P && P.saveSched) P.saveSched([Object.assign({}, pick.rec, { pid: s(p.id), updatedAt: new Date().toISOString() })]);   /* the appointment is the job's now */
        closePage(); if (mine) try { W._gcPhotos.open(p.id); } catch (e) { warn(e); }
        return mine;
      });
    } });
}
function photoAway(on){
  var H0 = holdBox(), L = on ? phOn() : []; if (!H0) return;
  if (on) { Promise.resolve(PH.busy).then(function(){ return heldAll(); }).then(function(A){ var ks = L.map(function(x){ return x.k; }); return Promise.all(A.filter(function(x){ return ks.indexOf(x.k) >= 0; }).map(function(x){ return H0.put(Object.assign({}, x, { away: true })); })); }).then(function(){ PH.items = PH.items.filter(function(x){ return L.indexOf(x) < 0; }); paintWait(); var o = phPage(); if (o) { if (PH.items.length) photoStep(o); else closePage(); } }); return; }
  heldAll().then(function(A){ return Promise.all(A.filter(function(x){ return x.away; }).map(function(x){ return H0.put(Object.assign({}, x, { away: false })); })); }).then(function(){ paintWait(); photoFlow({ wait: true }); });
}
/* 📸 N photos waiting for a job: a line at the top of Home until they are on one */
function paintWait(){
  return heldAll().then(function(L){
    var el = D.querySelector('#_gcJobPick.gc-fh'), b = D.getElementById('gc-ps-wait'), n = L.filter(function(x){ return !x.away; }).length;
    if (!n || !el) { if (b) b.remove(); return n; }
    css();
    if (!b) { b = D.createElement('button'); b.type = 'button'; b.id = 'gc-ps-wait'; b.setAttribute('data-gc-keep', '1'); b.setAttribute('data-ps-wait', ''); }
    var tx = '📸 ' + n + ' photo' + (n === 1 ? '' : 's') + ' waiting for a job ›'; if (b.textContent !== tx) b.textContent = tx;
    var tp = el.querySelector(':scope > .fh-top'); if (b.parentNode !== el) { if (tp) tp.insertAdjacentElement('afterend', b); else el.insertBefore(b, el.firstChild); }
    return n;
  });
}
[1500, 5000, 12000].forEach(function(ms){ later(paintWait, ms); });
W.addEventListener('pointerup', function(){ later(paintWait, 700); }, { capture: true, passive: true });

'''
CSS_OLD = "    P + ' .row[hidden]{display:none!important}',"
CSS_NEW = CSS_OLD + "\n    P + ' .phb{position:relative;padding:0;border:0;background:transparent;cursor:pointer;min-height:44px}' + P + ' .phb i{position:absolute;right:5px;top:5px;width:24px;height:24px;border-radius:12px;background:#15803d;color:#fff;font:800 14px/24px Inter,Arial,sans-serif;text-align:center}' + P + ' .phb[aria-pressed=\"false\"] img{opacity:.35}' + P + ' .phb[aria-pressed=\"false\"] i{visibility:hidden}',   /* patch HOMEPHOTOS */\n    '#gc-ps-wait{display:block;width:calc(100% - 24px);min-height:52px;margin:10px 12px 0;padding:8px 14px;border:1px solid #f59e0b;border-radius:14px;background:#fffbeb;color:#92400e;font:800 16px Inter,-apple-system,Arial,sans-serif;text-align:left;cursor:pointer}',"
S1 = [   # patch PHONESIMPLE's block (= tools/phonesimple.js word for word)
 (CSS_OLD, CSS_NEW),
 ("    if (t.closest('[data-ps-home]')) { stop(ev); closePage(); return; }", """    if (t.closest('[data-ps-home]')) { stop(ev); closePage(); return; }
    if (t.closest('[data-ps-newjob]')) { stop(ev); photoNew(); return; }   /* patch HOMEPHOTOS */
    var fr = t.closest('[data-ps-from]'); if (fr) { stop(ev); photoNew(fr.getAttribute('data-ps-from')); return; }
    if (t.closest('[data-ps-wait]')) { stop(ev); photoFlow({ wait: true }); return; }
    if (t.closest('[data-ps-away]')) { stop(ev); photoAway(true); return; }
    if (t.closest('[data-ps-unaway]')) { stop(ev); photoAway(false); return; }
    if (t.closest('[data-ps-gallery]')) { stop(ev); closePage(); try { W._gcPhotos.open(); } catch (e) { warn(e); } return; }
    var pb = t.closest('[data-ps-ph]'); if (pb) { stop(ev); var pi = PH.items[+pb.getAttribute('data-ps-ph')]; if (pi) { pi.on = !pi.on; pb.setAttribute('aria-pressed', String(pi.on)); phCount(pg); } return; }"""),
 ("Array.prototype.forEach.call(cs.parentNode.children, function(x){ x.setAttribute('aria-pressed', String(x === cs)); }); return; }", "Array.prototype.forEach.call(cs.parentNode.children, function(x){ x.setAttribute('aria-pressed', String(x === cs)); }); PH.cust = cs.getAttribute('data-v') === '1'; return; }"),
 ("  /* 🏠 the Home tiles */\n", "  if (t.closest('#gc-ps-wait')) { stop(ev); photoFlow({ wait: true }); return; }   /* patch HOMEPHOTOS */\n  /* 🏠 the Home tiles */\n"),
 ("    var f = t.files; if (pg.querySelector('#gc-ps-saved')) PH.files = [];\n    photoPick(f);", "    photoPick(t.files);   /* patch HOMEPHOTOS: kept on the phone at once */"),
 ("  open: function(a){ return go(a); },", "  open: function(a){ return go(a); }, page: page, waiting: paintWait,   /* patch HOMEPHOTOS */"),
]
# ＋ Add job (patch GrayCo Field): the same form, with photos already taken
A1 = [
 ("function addJobSheet(){\n",
  """/* patch HOMEPHOTOS: the photos were taken first → the short form (owner 12/23: name, address, phone, e-mail, type of job, notes).
   pre = { photos: [preview addresses], wire(sheet), ready(values) → false = not yet, save(job) } */
function addJobShort(pre){
  var one = pre.photos.length === 1;
  return '<h3>＋ New job for ' + (one ? 'this photo' : 'these ' + pre.photos.length + ' photos') + '</h3><div style="display:flex;gap:6px;overflow-x:auto;margin:0 0 8px">' + pre.photos.slice(0, 12).map(function(u){ return '<img alt="" src="' + esc(u) + '" style="width:64px;height:64px;object-fit:cover;border-radius:10px;border:1px solid #e5e7eb;flex:0 0 auto">'; }).join('') + '</div>' +
    '<style>#gc-aj-has{border:1px solid #f59e0b;background:#fffbeb;color:#78350f;border-radius:12px;padding:10px;margin:8px 0;font-size:15px}#gc-aj-has b{display:block;margin:0 0 6px}#gc-aj-has button{display:block;width:100%;min-height:48px;margin:6px 0 0;padding:8px 12px;border:1px solid #d1d5db;border-radius:10px;background:#fff;color:#111827;font:700 15px Inter,-apple-system,Arial,sans-serif;text-align:left}#gc-aj-has small{display:block;font-weight:500;font-size:13px;color:#4b5563}#gc-aj-has[hidden],#gc-aj-err[hidden]{display:none!important}</style>' +
    '<label for="gc-aj-name">Name</label><input id="gc-aj-name" autocomplete="off"><div id="gc-aj-has" hidden></div>' +
    '<label for="gc-aj-addr">Address</label><div class="row"><input id="gc-aj-addr" autocomplete="off"><button type="button" id="gc-aj-gps">📍 Use my location</button></div>' +
    '<label for="gc-aj-phone">Phone</label><input id="gc-aj-phone" type="tel" inputmode="tel" autocomplete="off">' +
    '<label for="gc-aj-email">E-mail</label><input id="gc-aj-email" type="email" inputmode="email" autocomplete="off">' +
    '<label for="gc-aj-type">Type of job</label><select id="gc-aj-type"><option value="">Pick one</option>' + TYPES.map(function(t){ return '<option>' + esc(t) + '</option>'; }).join('') + '</select>' +
    '<label for="gc-aj-scope">Notes <span class="opt">(optional)</span></label><textarea id="gc-aj-scope" rows="3"></textarea>' +
    '<div id="gc-aj-err" role="alert" style="color:#b91c1c;font-weight:700;margin:10px 0 0" hidden></div>' +
    '<div class="acts"><button type="button" data-x>‹ Back</button><button type="button" class="go" data-go>Save</button></div>';
}
function addJobSheet(pre){
  pre = pre && Array.isArray(pre.photos) ? pre : null;
"""),
 ("  var o = sheet('<h3>＋ Add job</h3><div class=\"note\">Type it once.", "  var o = sheet(pre ? addJobShort(pre) : '<h3>＋ Add job</h3><div class=\"note\">Type it once."),
 ("  var nm = o.querySelector('#gc-aj-name'), mt = o.querySelector('#gc-aj-match'), md = o.querySelector('#gc-aj-matched');\n",
  "  var nm = o.querySelector('#gc-aj-name'), mt = o.querySelector('#gc-aj-match'), md = o.querySelector('#gc-aj-matched');\n  if (pre) { o.style.setProperty('z-index', '2147483230', 'important'); pre.wire(o); }   /* over the photos page */\n"),
 ("  nm.addEventListener('input', function(){\n    picked = null; md.hidden = true;", "  if (!pre) nm.addEventListener('input', function(){\n    picked = null; md.hidden = true;"),
 ("    if (!d.client && !d.address) { toast('Add the customer or the address.'); return; }\n", "    if (pre) { if (!pre.ready(d)) return; d.madeFrom = 'GrayCo Photos (phone Home)'; if (rk() === 'super') d.superintendent = myName(); }   /* patch HOMEPHOTOS */\n    if (!d.client && !d.address) { toast('Add the customer or the address.'); return; }\n"),
 ("    var files = Array.prototype.slice.call(o.querySelector('#gc-aj-photos').files || []);\n    var b = this; b.disabled = true; b.textContent = 'Adding…';",
  """    var files = Array.prototype.slice.call((o.querySelector('#gc-aj-photos') || {}).files || []);
    var b = this; b.disabled = true; b.textContent = pre ? 'Saving…' : 'Adding…';"""),
 ("    Promise.resolve(createJob('field', d)).then(function(p){\n", "    Promise.resolve(pre && o.__made || createJob('field', d)).then(function(p){\n      if (pre && p) o.__made = p;   /* a second Save tap: the same job */\n"),
 ("      if (!p) { b.disabled = false; b.textContent = 'Add job'; toast('The job was not made — try again.'); return; }",
  "      if (!p) { b.disabled = false; b.textContent = pre ? 'Save' : 'Add job'; toast('The job was not made — try again.'); return; }\n      if (pre) return Promise.resolve(pre.save(p)).then(function(mine){ ccCreate(p); o.remove(); lastSig = ''; render(true); if (p.__existing) toast(mine ? s(p.name) + ' was already in the CRM: the photos are on it.' : 'This was already in the CRM: the photos are on it. Ask the office.', 5000); }, function(e){ b.disabled = false; b.textContent = 'Save'; toast('The photos did not go on the job: ' + (e && e.message || 'try again') + '. They are still on this phone.', 6000); });"),
 ("createdFrom: source === 'field' ? 'GrayCo Field ＋ Add job' : source, created: today(),", "createdFrom: s(d.madeFrom) || (source === 'field' ? 'GrayCo Field ＋ Add job' : source), superintendent: s(d.superintendent) || undefined /* patch HOMEPHOTOS */, created: today(),"),
 ("  if (k === 'photos') return openPhotos();\n  if (k === 'addjob')", "  if (k === 'photos') { if (W._gcPhoneSimple && W._gcPhoneSimple.open('photo')) return; return openPhotos(); }   /* patch HOMEPHOTOS */\n  if (k === 'addjob')"),
]
M1 = [
 # the photo store: photos waiting for a job stay in its own database on the phone
 ("  open: open, close: close, report: openReport,", "  hold: { put: function(v){ return iput('meta', v); }, all: function(){ return iall('meta').then(function(L){ return L.filter(function(x){ return x && /^hold:/.test(x.k); }); }); }, drop: function(k){ return idel('meta', k); } },   /* patch HOMEPHOTOS */\n  open: open, close: close, report: openReport,"),
 ("  ['photo', '📸', 'Photo to a job', 'The camera — pick the job'],\n  ['receipt'", "  ['photo', '📸', 'GrayCo Photos', 'Take photos, then pick or add the job'],\n  ['receipt'"),
 ("""  ['data-pmf-a="photo"', '📸', 'Add photos', 'The camera — pick the job'],""", """  ['data-pmf-a="photo"', '📸', 'GrayCo Photos', 'Take photos, then pick or add the job'],"""),
 ("st: ['Tap 📸 Photo to a job on Home (or 📸 Photos).', 'Pick the job.', 'Take the photo or pick it from your phone.', 'Answer \"Customer can see?\" — it is saved on the job.'],", "st: ['Tap 📸 GrayCo Photos on Home.', 'Take the photo or pick it from your phone.', 'Say if the customer can see it.', 'Tap the job, or ＋ New job and type it in.'],"),
 # the four main buttons
 ("  return h;\n}\nvar _fpFB = {", "  try { if (W._gcHomeBtns) h = W._gcHomeBtns.top(a, h, RAKIT); } catch (e) { warn(e); }   /* patch HOMEPHOTOS: the four main buttons */\n  return h;\n}\nvar _fpFB = {"),
 ("k = [a, flId(el), FLN, Math.floor(Date.now() / 60000)];", "k = [a, flId(el), FLN, W._gcHomeBtns ? W._gcHomeBtns.ver : 0, Math.floor(Date.now() / 60000)];"),
 ("W._gcMyDay = { open: open,", "W._gcMyDay = { eligible: eligible, open: open,"),
]
def sub(t, R, must, f):
    n = 0
    for a, b in R:
        if b in t: continue
        c = t.count(a)
        if c == 0 and not must: continue
        if c != 1: sys.exit('HOMEPHOTOS: %s: %d of: %s' % (f, c, a[:110]))
        t = t.replace(a, b); n += 1
    return t, n
def photo(t, f):
    if 'function heldAll()' in t: return t, 0
    if t.count(PH_A) != 1 or t.count(PH_B) != 1: sys.exit('HOMEPHOTOS: the photo page is not where it was in ' + f)
    i, j = t.index(PH_A), t.index(PH_B); return t[:i] + PHOTO + t[j:], 1
def write(f, t): open(f, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
t = rd(p); n = 0
for R in (S1, A1, M1): t, k = sub(t, R, True, 'index.html'); n += k
t, k = photo(t, 'index.html'); n += k
blk = '<script id="gc-patch-homebtns">\n' + rd(os.path.join(T, 'homebtns.js')) + '</script>\n'
if '__GC_PATCH_HOMEBTNS__' not in t: t = t.rstrip('\n') + '\n' + blk; n += 1
elif blk not in t: i = t.index('<script id="gc-patch-homebtns">'); j = t.index('</script>\n', i) + 10; t = t[:i] + blk + t[j:]; n += 1
if n: write(p, t)
if len(sys.argv) < 2:
    for f, R in (('phonesimple.js', S1), ('phonefield_tail.js', M1), ('roleapps.js', M1), ('pmfield2_tail.js', M1), ('fieldhelp.js', M1), ('myday_block.js', M1), ('fieldsimple.js', M1)):
        q = os.path.join(T, f); u = rd(q); v, k = sub(u, R, False, f)
        if f == 'phonesimple.js': v, k2 = photo(v, f); k += k2
        if k: write(q, v); n += k
print('HOMEPHOTOS: %d edits' % n if n else 'HOMEPHOTOS: already patched')
