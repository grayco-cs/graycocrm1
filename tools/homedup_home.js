/*HOMEDUP-HOME{*/
/* patch HOMEDUP v2 (owner 12/11): the admin's Home schedule card opens on 👤 My schedule (meetings, appointments, pre-bids, bids due,
   estimates, inspections, the key dates of my PM jobs, the working days of my APM / super jobs); 🏢 Company = the jobs' work only
   (start / finish, crew and sub days, deliveries, job inspections, punch — no meetings, pre-bids, appointments, bid dates); "👤 Me ▾"
   shows anyone's schedule (Owner 2, each PM, estimator, super, office … or 👥 Everyone). Read only by default: each row keeps its
   normal ✏️ button (canEdit decides). In-memory only (a reload opens on My schedule again); no timer, no cloud call. */
var HDV = { v: 'me' };
function hdTm(x){ return tmin(x && x.time); }
function hdSort(L){ return L.sort(function(x, y){ var dx = dayOf(x), dy = dayOf(y); return dx < dy ? -1 : dx > dy ? 1 : hdTm(x) - hdTm(y); }); }
function hdPeople(){
  var me = low(myName()), seen = {}, out = [];
  arr(C().users).forEach(function(u){ var n = s(u && u.name); if (!n || u.active === false || low(n) === me || seen[low(n)]) return; seen[low(n)] = 1; out.push({ n: n, r: s(u.role) }); });
  var rank = function(r){ r = low(r); return /admin|owner/.test(r) ? 0 : /project manager|\bpm\b/.test(r) ? 1 : /apm|assistant/.test(r) ? 2 : /estimat/.test(r) ? 3 : /super|foreman/.test(r) ? 4 : 5; };
  return out.sort(function(a, b){ return (rank(a.r) - rank(b.r)) || (a.n < b.n ? -1 : 1); });
}
function hdList(t, b, all){
  var H = W._gcHomeDup, v = HDV.v;
  if (!H) return itemsOn(t, b, false);
  var L;
  if (v === 'co') L = H.fold(itemsOn(t, b, all)).filter(H.companyRow);
  else if (v === 'all') L = H.fold(itemsOn(t, b, all));
  else {
    var nm = v === 'me' ? myName() : v.slice(2), u = v === 'me' ? meUser() : null, em = v === 'me' ? low(u && u.email) : H.emailOf(nm);
    L = H.personal(sched(), nm, em, t, b);
  }
  try { if (typeof W._gcAppSchedOk === 'function') L = L.filter(W._gcAppSchedOk); } catch (e) {}
  return hdSort(L.slice());
}
function hdTwo(t, all){ TW.mine = hdList(t, addDays(t, TW_DAYS - 1), all); TW.co = []; }
function hdCard(){
  var v = HDV.v, L = TW.mine, nm = /^p:/.test(v) ? v.slice(2) : '';
  var title = v === 'me' ? '👤 My schedule' : v === 'co' ? '🏢 Company schedule' : v === 'all' ? '👥 Everyone\u2019s schedule' : '👤 ' + nm + '\u2019s schedule';
  var opts = '<option value="me"' + (v === 'me' || v === 'co' ? ' selected' : '') + '>👤 Me</option>' + hdPeople().map(function(p){ return '<option value="p:' + esc(p.n) + '"' + (v === 'p:' + p.n ? ' selected' : '') + '>' + esc(p.n) + (p.r ? ' · ' + esc(p.r) : '') + '</option>'; }).join('') + '<option value="all"' + (v === 'all' ? ' selected' : '') + '>👥 Everyone</option>';
  var bar = '<div class="gc-hd-bar"><button type="button" class="gc-hd-tg' + (v === 'me' ? ' on' : '') + '" data-hd-v="me" aria-pressed="' + (v === 'me') + '">👤 Mine</button>' +
    '<button type="button" class="gc-hd-tg' + (v === 'co' ? ' on' : '') + '" data-hd-v="co" aria-pressed="' + (v === 'co') + '">🏢 Company</button>' +
    '<select class="gc-hd-pick' + (nm || v === 'all' ? ' on' : '') + '" data-hd-pick aria-label="Whose schedule">' + opts + '</select></div>';
  var add = v === 'me' ? hdAddBtns() : '';
  var empty = v === 'co' ? 'No job work on the company schedule today or tomorrow.' : v === 'all' ? 'Nothing on the schedule today or tomorrow.' : (nm ? esc(nm) + ' has nothing' : 'Nothing on your schedule') + ' today or tomorrow.';
  var body = L.length ? secBody('mine') : '<div class="fh-empty gc-pmf-none">' + empty + ' <button type="button" class="gc-pmf-lnk" data-pmf-a="schedw" data-v="' + (v === 'me' ? 'mine' : 'all') + '">Open the schedule ›</button></div>';
  return '<div class="gc-pmf-tw" data-tw="mine" data-hd-view="' + esc(v) + '"><div class="fh-sec"><span>' + title + ' (' + L.length + ')</span><button type="button" data-pmf-a="schedw" data-v="' + (v === 'me' ? 'mine' : 'all') + '">Full schedule ›</button></div>' +
    bar + (nm ? '<div class="gc-hd-ro">Viewing ' + esc(nm) + '\u2019s schedule — ✏️ where you may change a row.</div>' : '') + add + body + '</div>';
}
function hdSet(v){
  HDV.v = v || 'me'; TW.ex.mine = false;
  var box = D.querySelector('#_gcJobPick .gc-pmf-tw[data-tw="mine"]'); if (!box) return;
  var t = today(); hdTwo(t, seesAll());
  var tmp = D.createElement('div'); tmp.innerHTML = hdCard(); box.replaceWith(tmp.firstChild);
}
function hdAddBtns(){
  try { var H = W._gcHomeDup, m = H ? H.me() : null, J = m ? H.crewJobs(m.name, m.email).slice(0, 4) : []; return J.length ? '<div class="gc-hd-add">' + J.map(function(p){ return '<button type="button" data-hd-add="' + esc(p.id) + '">＋ Add to schedule · ' + esc(p.name) + '</button>'; }).join('') + '</div>' : ''; } catch (e) { return ''; }
}
if (!W.__gcHdWired) { W.__gcHdWired = 1;
  D.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('[data-hd-v],[data-hd-add]') : null; if (!b || !b.closest('#_gcJobPick')) return;
    e.preventDefault(); e.stopPropagation();
    if (b.hasAttribute('data-hd-add')) { try { if (W._gcJobInfo && W._gcJobInfo.sched) W._gcJobInfo.sched(b.getAttribute('data-hd-add')); } catch (x) { warn(x); } return; }
    hdSet(b.getAttribute('data-hd-v'));
  }, true);
  D.addEventListener('change', function(e){ var t = e.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-hd-pick') || !t.closest('#_gcJobPick')) return; hdSet(t.value); }, true);
}
/*}HOMEDUP-HOME*/
