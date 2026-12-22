/* GrayCo CRM — patch PROPMGR: the staff side of the 🏢 property manager portal.
   1. 👤 Customer 360 of a customer whose Type is "Property Manager" → a 🏢 Property manager card: their properties (buildings,
      units), 📅 yearly budget items (amounts only for roles that see money — the server leaves them out otherwise), open work
      requests and unit turns (unit, checklist, ready-by, photos), every job by property, and the 💬 board per property.
      ✏️ Properties & budget: the office can add / fix properties and budget lines for them.
   2. 💬 Messages → 🏢 Property boards: every property manager's board thread, unread first; tap → read and reply.
   Requests themselves are the ✅ Approvals / To-Do card (Reply / Decline / Make a change order) and the 📥 Lead Inbox lead,
   as every portal request (patch PORTALREQ). Server: /.netlify/functions/portal-pm (staff-* actions, CRM sign-in).
   Nothing here runs on a timer: it loads when a person opens the card / the Messages tab, or taps ↻. */
(function(){
'use strict';
var W = window, D = document; if (W.__gcPropMgrUi) return; W.__gcPropMgrUi = 1;
var FN = '/.netlify/functions/portal-pm';
var LIST = null, LIST_AT = 0, LIST_LOADING = false;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function usd(n){ return n == null || n === '' ? '' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
function dt(v){ var d = new Date(String(v).length === 10 ? v + 'T12:00:00' : v); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
function dtt(v){ var d = new Date(v); return isNaN(d) ? '' : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function warn(e){ try { console.warn('[PROPMGR]', e && e.message || e); } catch (x) {} }
function token(){
  var A = W.__GC_AUTH__;
  if (!A || typeof A.fresh !== 'function') return Promise.reject(new Error('Sign in to the CRM first.'));
  return Promise.resolve(A.fresh()).then(function(x){ if (!x || !x.access_token) throw new Error('Sign in to the CRM first.'); return x.access_token; });
}
function api(body){
  return token().then(function(t){ return W.fetch(FN, { method: 'POST', cache: 'no-store', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); })
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { error: 'The server answered ' + r.status + '.' }; } if (!j.ok && !j.error) j.error = 'The server answered ' + r.status + '.'; return j; }); }, function(e){ return { ok: false, error: (e && e.message) || 'No signal — try again.' }; });
}
function toast(msg, bad){ try { if (typeof W._gcToast === 'function') return W._gcToast(msg, bad); } catch (e) {} }
function css(){
  if (D.getElementById('gcpm-crm-css')) return;
  var st = D.createElement('style'); st.id = 'gcpm-crm-css';
  st.textContent = '.gcpm{margin-top:10px;font:14px/1.45 Inter,-apple-system,Arial,sans-serif;color:#1f2937}.gcpm h4{margin:12px 0 6px;font-size:13px;text-transform:uppercase;letter-spacing:.03em;color:#64748b}' +
    '.gcpm .pr{border:1px solid #e5e7eb;border-left:4px solid #0f766e;border-radius:10px;padding:8px 10px;margin:6px 0;background:#fff}.gcpm .pr b{font-size:15px}.gcpm .m{color:#64748b;font-size:12px}' +
    '.gcpm .rq{border-top:1px solid #f1f5f9;padding:7px 0}.gcpm .pill{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700;background:#ecfdf5;color:#065f46;margin-right:4px}.gcpm .pill.y{background:#fef3c7;color:#92400e}.gcpm .pill.r{background:#fee2e2;color:#991b1b}.gcpm .pill.g{background:#f1f5f9;color:#475569}' +
    '.gcpm table{width:100%;border-collapse:collapse;font-size:13px}.gcpm td,.gcpm th{text-align:left;padding:4px 6px;border-bottom:1px solid #f1f5f9}.gcpm th{color:#64748b;font-size:11px;text-transform:uppercase}' +
    '.gcpm .b{min-height:40px;border-radius:9px;border:1px solid #cbd5e1;background:#fff;color:#1f2937;font:700 13px Inter,Arial;cursor:pointer;padding:0 12px;margin:4px 6px 0 0}.gcpm-sp{display:grid;grid-template-columns:1fr 1fr auto;gap:6px;align-items:center;margin:6px 0}.gcpm-sp label,.gcpm-l{font-weight:700;font-size:13px}.gcpm-l{display:block;margin:10px 0 3px}.gcpm-sp img{width:40px;height:40px;object-fit:cover;border-radius:8px;display:block}@media(max-width:520px){.gcpm-sp{grid-template-columns:1fr auto}.gcpm-sp label,.gcpm-sp input[data-k=label]{grid-column:1/-1}}.gcpm .b.t{background:#0f766e;color:#fff;border-color:#0f766e}.gcpm .bad{background:#dc2626;color:#fff;border-radius:999px;padding:0 6px;font-size:11px;margin-left:4px}' +
    '.gcpm-ov{position:fixed;inset:0;z-index:100050;background:rgba(17,24,39,.5);overflow:auto;padding:12px}.gcpm-sh{background:#fff;max-width:680px;margin:0 auto;border-radius:14px;padding:14px 16px 20px;font:14px/1.45 Inter,Arial,sans-serif;color:#1f2937}' +
    '.gcpm-sh h3{margin:0 0 8px;font-size:18px}.gcpm-x{float:right;min-height:40px;border:none;background:#f1f5f9;border-radius:9px;padding:0 12px;font-weight:700;cursor:pointer}.gcpm-msgs{display:flex;flex-direction:column;gap:6px;max-height:55vh;overflow:auto;margin:8px 0}' +
    '.gcpm-msg{max-width:85%;border-radius:10px;padding:7px 9px;background:#f1f5f9;align-self:flex-start}.gcpm-msg.us{background:#ecfdf5;align-self:flex-end}.gcpm-msg .w{font-size:11px;color:#64748b}.gcpm-msg img{max-width:220px;border-radius:8px;display:block;margin-top:4px}' +
    '.gcpm-sh textarea,.gcpm-sh input,.gcpm-sh select{width:100%;box-sizing:border-box;min-height:40px;border:1px solid #cbd5e1;border-radius:8px;padding:8px;font:14px Inter,Arial}.gcpm-sh textarea{min-height:70px}.gcpm-row{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:4px 0}' +
    '.gcpm-box{border:1px solid #e5e7eb;border-radius:10px;padding:8px;margin:6px 0}.gcpm-go{width:100%;min-height:46px;border:none;border-radius:10px;background:#d4a017;color:#1f2937;font:800 15px Inter,Arial;cursor:pointer;margin-top:8px}.gcpm-err{color:#b91c1c;font-weight:700;min-height:1em}' +
    '#gc-rp-msg .gcpm-bh{font-weight:800;margin:10px 0 4px;color:#0f766e}';
  D.head.appendChild(st);
}
function sheet(title, html){
  css();
  var ov = D.createElement('div'); ov.className = 'gcpm-ov'; ov.setAttribute('data-gcpm-sheet', '1');
  ov.innerHTML = '<div class="gcpm-sh"><button type="button" class="gcpm-x">Close</button><h3>' + esc(title) + '</h3><div class="gcpm-bd">' + (html || '') + '</div></div>';
  function close(){ try { ov.remove(); } catch (e) {} }
  ov.querySelector('.gcpm-x').onclick = close; ov.addEventListener('click', function(e){ if (e.target === ov) close(); });
  D.body.appendChild(ov);
  return { el: ov.querySelector('.gcpm-bd'), close: close };
}

/* ── 💬 one board thread ── */
function boardSheet(cid, propId, after){
  var sh = sheet('💬 Board', '<div class="gcpm-msgs" data-gcpm-msgs>Loading…</div><textarea data-gcpm-reply maxlength="2000" placeholder="Reply — they see it in their portal (nothing is texted)"></textarea><div class="gcpm-err" data-gcpm-err></div><button type="button" class="gcpm-go" data-gcpm-send>Send reply</button>');
  var box = sh.el.querySelector('[data-gcpm-msgs]'), err = sh.el.querySelector('[data-gcpm-err]'), ta = sh.el.querySelector('[data-gcpm-reply]'), go = sh.el.querySelector('[data-gcpm-send]');
  function draw(j){
    if (!j.ok) { box.textContent = ''; err.textContent = j.error; return; }
    sh.el.parentNode.querySelector('h3').textContent = '💬 ' + (j.company ? j.company + ' — ' : '') + j.label + ' board';
    box.innerHTML = arr(j.messages).length ? arr(j.messages).map(function(m){ return '<div class="gcpm-msg' + (m.us ? ' us' : '') + '"><div class="w">' + esc(m.by) + ' · ' + esc(dtt(m.at)) + '</div>' + (m.text ? '<div>' + esc(m.text).replace(/\n/g, '<br>') + '</div>' : '')
      + arr(m.files).map(function(f){ return /^image\//.test(f.type) ? '<a href="' + esc(f.url) + '" target="_blank" rel="noopener"><img src="' + esc(f.url) + '" alt="' + esc(f.name) + '"></a>' : '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">📎 ' + esc(f.name) + '</a>'; }).join('') + '</div>'; }).join('') : '<div class="m">No posts yet.</div>';
    box.scrollTop = box.scrollHeight;
  }
  api({ action: 'staff-board', cid: cid, propId: propId }).then(draw);
  go.onclick = function(){
    err.textContent = ''; if (!s(ta.value)) { ta.focus(); return; }
    go.disabled = true; go.textContent = 'Sending…';
    api({ action: 'staff-board-reply', cid: cid, propId: propId, text: ta.value }).then(function(j){ go.disabled = false; go.textContent = 'Send reply'; if (j.ok) { ta.value = ''; toast('✓ In their portal'); } draw(j); LIST_AT = 0; if (after) after(); });
  };
}

/* ── ✏️ properties & budget (the office fills them in for the customer) ── */
function editSheet(cid, d, after){
  var P = JSON.parse(JSON.stringify(d.profile || {})); P.properties = arr(P.properties); P.budget = arr(P.budget); P.billing = P.billing || {};
  var sh = sheet('✏️ Properties & yearly budget', '<div data-gcpm-props></div><button type="button" class="b" data-gcpm-addp>＋ Property</button><h4>📅 Yearly budget items</h4><div data-gcpm-bud></div><button type="button" class="b" data-gcpm-addb>＋ Budget item</button><div class="gcpm-err" data-gcpm-err></div><button type="button" class="gcpm-go" data-gcpm-save>Save</button>');
  sh.el.classList.add('gcpm');
  var pb = sh.el.querySelector('[data-gcpm-props]'), bb = sh.el.querySelector('[data-gcpm-bud]');
  function drawP(){
    pb.innerHTML = P.properties.map(function(p, i){ return '<div class="gcpm-box" data-i="' + i + '"><input data-k="name" placeholder="Property name" value="' + esc(p.name) + '"><textarea data-k="addresses" rows="4" placeholder="Addresses / buildings, one per line — Bldg 1: 100 Oak Court Dr, or 110-140 Oak Court Dr">' + esc(arr(p.addresses).join('\n')) + '</textarea><textarea data-k="unitList" rows="2" placeholder="Unit numbers (optional): 101-124, 201-224, A1-A12">' + esc(p.unitList || '') + '</textarea><div class="gcpm-row"><input data-k="units" inputmode="numeric" placeholder="How many units" value="' + esc(p.units || '') + '"><button type="button" class="b" data-rm>Remove</button></div></div>'; }).join('');
    [].forEach.call(pb.querySelectorAll('.gcpm-box'), function(bx){ var i = +bx.getAttribute('data-i');
      bx.addEventListener('input', function(e){ var k = e.target.getAttribute('data-k'); if (!k) return; P.properties[i][k] = k === 'addresses' ? e.target.value.split('\n') : e.target.value; });
      bx.querySelector('[data-rm]').onclick = function(){ P.properties.splice(i, 1); drawP(); drawB(); }; });
  }
  function drawB(){
    var opts = '<option value="">All properties</option>' + P.properties.map(function(p){ return '<option value="' + esc(p.id) + '">' + esc(p.name || '—') + '</option>'; }).join('');
    bb.innerHTML = P.budget.map(function(b, i){ return '<div class="gcpm-box" data-i="' + i + '"><input data-k="item" placeholder="Item" value="' + esc(b.item) + '"><div class="gcpm-row"><select data-k="propId">' + opts + '</select><input data-k="when" placeholder="When (month / quarter)" value="' + esc(b.when) + '"></div><div class="gcpm-row">'
      + (d.money ? '<input data-k="amount" inputmode="decimal" placeholder="Their budget $" value="' + esc(b.amount == null ? '' : b.amount) + '">' : '<span class="m">Budget amounts: admins / office / PMs</span>')
      + '<select data-k="status">' + arr(d.budgetStatus).map(function(x){ return '<option value="' + esc(x.id) + '">' + esc(x.label) + '</option>'; }).join('') + '</select></div><button type="button" class="b" data-rm>Remove</button></div>'; }).join('');
    [].forEach.call(bb.querySelectorAll('.gcpm-box'), function(bx){ var i = +bx.getAttribute('data-i'), b = P.budget[i];
      bx.querySelector('[data-k="propId"]').value = b.propId || ''; bx.querySelector('[data-k="status"]').value = b.status || 'planned';
      bx.addEventListener('input', function(e){ var k = e.target.getAttribute('data-k'); if (k) b[k] = e.target.value; }); bx.addEventListener('change', function(e){ var k = e.target.getAttribute('data-k'); if (k) b[k] = e.target.value; });
      bx.querySelector('[data-rm]').onclick = function(){ P.budget.splice(i, 1); drawB(); }; });
  }
  sh.el.querySelector('[data-gcpm-addp]').onclick = function(){ P.properties.push({ id: 'p' + Math.random().toString(36).slice(2, 8), name: '', addresses: [], units: '' }); drawP(); drawB(); };
  sh.el.querySelector('[data-gcpm-addb]').onclick = function(){ P.budget.push({ id: 'b' + Math.random().toString(36).slice(2, 8), propId: '', item: '', when: '', amount: null, status: 'planned' }); drawB(); };
  drawP(); drawB();
  var go = sh.el.querySelector('[data-gcpm-save]'), err = sh.el.querySelector('[data-gcpm-err]');
  go.onclick = function(){ go.disabled = true; go.textContent = 'Saving…'; api({ action: 'staff-profile-save', cid: cid, profile: P }).then(function(j){ go.disabled = false; go.textContent = 'Save'; if (!j.ok) { err.textContent = j.error; return; } toast('✓ Saved'); sh.close(); if (after) after(); }); };
}

/* ── patch PMCARE: 🎨 colors & options of one property (the manager sees the same list in their portal) ── */
function colorSheet(cid, d, propId, after){
  var p = arr((d.profile || {}).properties).filter(function(x){ return x.id === propId; })[0]; if (!p) return;
  var def = d.specRows || {}, have = {}, rows = arr(p.specs).slice(); rows.forEach(function(x){ have[x.id] = 1; });
  var all = Object.keys(def).map(function(k){ return rows.filter(function(x){ return x.id === k; })[0] || { id: k, label: def[k], value: '' }; }).concat(rows.filter(function(x){ return !def[x.id]; }));
  var sh = sheet('🎨 Colors & options — ' + p.name, '<div class="m">The manager sees and fills in this same list. It is added to every request from this property.</div><div data-gcpm-specs></div><button type="button" class="b" data-gcpm-adds>＋ Add something else</button><div class="gcpm-err" data-gcpm-err></div><button type="button" class="gcpm-go" data-gcpm-save>Save</button>');
  sh.el.classList.add('gcpm'); var box = sh.el.querySelector('[data-gcpm-specs]');
  function draw(){ box.innerHTML = all.map(function(x, i){ return '<div class="gcpm-sp" data-i="' + i + '">' + (def[x.id] ? '<label>' + esc(x.label) + '</label>' : '<input data-k="label" placeholder="What is it?" maxlength="60" value="' + esc(x.label) + '">') + '<input data-k="value" data-gcpm-spec="' + esc(x.id) + '" maxlength="200" placeholder="Brand, color, number…" value="' + esc(x.value) + '">' + (/^https:/.test(x.photo || '') ? '<a href="' + esc(x.photo) + '" target="_blank" rel="noopener"><img alt="Photo" src="' + esc(x.photo) + '"></a>' : '') + '</div>'; }).join(''); }
  box.addEventListener('input', function(e){ var k = e.target.getAttribute('data-k'), r = e.target.closest('[data-i]'); if (k && r) all[+r.getAttribute('data-i')][k] = e.target.value; });
  sh.el.querySelector('[data-gcpm-adds]').onclick = function(){ all.push({ id: 'c' + Math.random().toString(36).slice(2, 10), label: '', value: '' }); draw(); };
  draw();
  var go = sh.el.querySelector('[data-gcpm-save]'), err = sh.el.querySelector('[data-gcpm-err]');
  go.onclick = function(){ go.disabled = true; go.textContent = 'Saving…'; api({ action: 'staff-specs-save', cid: cid, propId: propId, specs: all.map(function(x){ return { id: x.id, label: x.label, value: x.value }; }) }).then(function(j){ go.disabled = false; go.textContent = 'Save'; if (!j.ok) { err.textContent = j.error; return; } toast('✓ Saved'); sh.close(); if (after) after(); }); };
}
/* ── patch PMCARE: 🧰 who gets the emergency for each trade — staff only, the manager never sees it ── */
function maintSheet(cid, d, after){
  var sh = sheet('🧰 Who handles emergencies & service calls', '<div class="m">Water, tarp, tree and fire: this person is texted and e-mailed right away, day or night, and GrayCo’s emergency texts go out too until someone says “On my way”. Service calls: they are texted from 7 AM, and GrayCo gets the lead with no emergency text. “Something else” is used for every kind you leave empty. The manager never sees who it is.</div><div data-gcpm-mt>Loading…</div><div class="gcpm-err" data-gcpm-err></div><button type="button" class="gcpm-go" data-gcpm-save disabled>Save</button>');
  sh.el.classList.add('gcpm'); var box = sh.el.querySelector('[data-gcpm-mt]'), go = sh.el.querySelector('[data-gcpm-save]'), err = sh.el.querySelector('[data-gcpm-err]'), scope = '*', O = null, M = JSON.parse(JSON.stringify(d.maint || {}));
  var USE = { tarp: 'roof', tree: 'roof', fire: 'water', water: 'plumbing', gutter: 'roof', paint: 'other', doors: 'other', floor: 'other', carpentry: 'other', appliance: 'other', fence: 'other', concrete: 'other', cleanup: 'other' }, WORD = { paint: /paint|drywall/i, doors: /door|window|lock|glass/i, floor: /floor|carpet|tile/i, carpentry: /carpent|fram|deck/i, gutter: /gutter|siding/i, appliance: /applianc/i, fence: /fence|gate/i, concrete: /concrete|asphalt|pav|mason/i, cleanup: /clean|haul|dump|demo/i, tarp: /roof|tarp/i, tree: /tree|roof/i, fire: /mitig|restor|fire/i, hvac: /hvac|heat|air|mechanical/i, plumbing: /plumb/i, roof: /roof/i, electrical: /electric/i, water: /mitig|restor|water/i, other: /handy|general|mainten/i };
  function val(k){ var v = (M[scope] || {})[k]; return v ? v.kind + ':' + v.id : ''; }
  function opts(k){
    var cur = val(k), all0 = scope !== '*' && (M['*'] || {})[k], nm = all0 ? (d.maintNames || {})[all0.kind + ':' + all0.id] || 'set' : '';
    function o(kind, x){ var v = kind + ':' + x.id; return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(x.name) + (kind === 'staff' && x.role ? ' (' + esc(x.role) + ')' : '') + '</option>'; }
    var fit = O.subs.filter(function(x){ return WORD[k] && WORD[k].test(arr(x.trades).join(' ')); }), rest = O.subs.filter(function(x){ return fit.indexOf(x) < 0; });
    return '<option value="">' + (scope === '*' ? (USE[k] ? 'Same as ' + esc((arr(d.trades).filter(function(x){ return x.id === USE[k]; })[0] || {}).label) : 'Nobody — GrayCo only') : all0 ? 'Same as all properties: ' + esc(nm) : 'Same as all properties') + '</option><optgroup label="Our own people">' + O.staff.map(function(x){ return o('staff', x); }).join('') + '</optgroup>'
      + (fit.length ? '<optgroup label="Subs in this trade">' + fit.map(function(x){ return o('sub', x); }).join('') + '</optgroup>' : '') + '<optgroup label="All other subs">' + rest.map(function(x){ return o('sub', x); }).join('') + '</optgroup>';
  }
  function draw(){
    box.innerHTML = '<label class="gcpm-l">Property</label><select data-gcpm-scope><option value="*">All properties</option>' + arr((d.profile || {}).properties).map(function(p){ return '<option value="' + esc(p.id) + '"' + (p.id === scope ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select>'
      + arr(d.trades).map(function(t){ return '<label class="gcpm-l">' + esc(t.icon + ' ' + t.label) + '</label><select data-gcpm-tr="' + esc(t.id) + '">' + opts(t.id) + '</select>'; }).join('');
    box.querySelector('[data-gcpm-scope]').onchange = function(e){ scope = e.target.value; err.textContent = ''; draw(); };
  }
  api({ action: 'staff-maint-options', cid: cid }).then(function(j){ if (!j.ok) { box.textContent = ''; err.textContent = j.error; return; } O = { subs: arr(j.subs), staff: arr(j.staff) }; go.disabled = false; draw(); });
  go.onclick = function(){ var picks = {}; [].forEach.call(box.querySelectorAll('[data-gcpm-tr]'), function(x){ picks[x.getAttribute('data-gcpm-tr')] = x.value; });
    err.textContent = ''; go.disabled = true; go.textContent = 'Saving…'; api({ action: 'staff-maint-save', cid: cid, propId: scope, picks: picks }).then(function(j){ go.disabled = false; go.textContent = 'Save'; if (!j.ok) { err.textContent = j.error; return; } toast('✓ Saved'); sh.close(); if (after) after(); }); };
}
/* the trades and who gets them, for one property: its own pick, else all-properties */
function maintLine(d, propId){
  var M = d.maint || {}, N = d.maintNames || {}; return arr(d.trades).map(function(t){ var v = (M[propId] || {})[t.id] || (M['*'] || {})[t.id]; return v ? t.icon + ' ' + t.label + ': ' + (N[v.kind + ':' + v.id] || '') : ''; }).filter(Boolean).join(' · ');
}
/* ── 👤 Customer 360 → 🏢 Property manager ── */
function custs(){ var g = W._graycoCustomers; if (Array.isArray(g) && g.length) return g; try { return arr(W._crm && W._crm.customers); } catch (e) { return []; } }
function findCust(idOrName){ var k = s(idOrName), list = custs(); return list.filter(function(c){ return c && s(c.id) === k; })[0] || list.filter(function(c){ return c && k && (low(c.name) === low(k) || low(c.company) === low(k)); })[0] || null; }
function isPm(c){ return !!c && /^(property[_ ]?manager|pm)$/i.test(s(c.type)); }
/* patch PMCARE: the 🚨 row says who was reached and what they answered */
function emWord(d, r){ var t = arr(d.trades).filter(function(x){ return x.id === r.trade; })[0]; return (r.asap ? '🚨 EMERGENCY: ' : '🔧 Service call, ' + esc(String(r.when || 'within 24 to 48 hours').toLowerCase()) + ': ') + esc(t ? t.label : 'Other'); }
function emLine(d, r){
  var c = arr(d.care).filter(function(x){ return x.id === r.id; })[0]; if (!c) return '';
  var how = [c.text ? 'text' : c.held ? 'text at 7 AM' : '', c.mail ? 'e-mail' : ''].filter(Boolean).join(' + ');
  return '<div data-gcpm-em="' + esc(r.id) + '">' + (c.answer === 'going' ? '<span class="pill">✅ ' + esc(c.to) + (c.asap ? ' is on the way' : ' has it') + '</span>' : c.answer === 'cant' ? '<span class="pill r">❌ ' + esc(c.to) + ' can’t go — send someone else</span>' : c.to ? (how ? '<span class="pill y">' + esc(c.to) + ': ' + how + ' sent, no answer yet</span>' : '<span class="pill r">Could not reach ' + esc(c.to) + '</span>') : '<span class="pill r">Nobody set for this trade — call someone</span>') + '</div>';
}
function careHtml(d, p){
  var sp = arr(p.specs).filter(function(x){ return s(x.value); }).map(function(x){ return esc(x.label) + ': <b style="color:#1f2937;font-size:inherit">' + esc(x.value) + '</b>'; }).join(' · '), mt = maintLine(d, p.id);
  return (sp ? '<div class="m" data-gcpm-specline="' + esc(p.id) + '">🎨 ' + sp + '</div>' : '') + (mt ? '<div class="m" data-gcpm-maintline="' + esc(p.id) + '">🧰 ' + esc(mt) + '</div>' : '<div class="m">🧰 Emergencies: GrayCo only (nobody set yet)</div>');
}
function cardHtml(d){
  var P = d.profile || {}, props = arr(P.properties), h = '';
  h += '<div class="m">' + esc([P.name, P.title, P.phone, P.email].filter(Boolean).join(' · ')) + (P.billing && P.billing.poRequired ? ' · <span class="pill y">PO required</span>' : '') + (P.billing && P.billing.name ? ' · Billing: ' + esc(P.billing.name) : '') + '</div>';
  var open = arr(d.requests).filter(function(r){ return r.status !== 'declined'; });
  h += '<h4>Open requests & unit turns (' + open.length + ')</h4>' + (open.length ? open.slice(0, 12).map(function(r){
    return '<div class="rq" data-gcpm-req="' + esc(r.id) + '"><b>' + (r.em ? emWord(d, r) : r.turn ? '🔑 Unit turn' : '🛠 ' + esc(r.need || 'Work request')) + '</b> — ' + esc(r.property) + (r.unit ? ', Unit ' + esc(r.unit) : '') + (r.building ? ', Bldg ' + esc(r.building) : '')
      + ' ' + (r.urgency === 'emergency' && !r.em ? '<span class="pill r">EMERGENCY</span>' : r.urgency === 'soon' ? '<span class="pill y">Soon</span>' : '') + (r.files ? '<span class="pill g">📷 ' + r.files + '</span>' : '')
      + '<div class="m">' + esc(dt(r.at)) + (r.readyBy ? ' · ready by ' + esc(dt(r.readyBy)) : '') + (r.moveOut ? ' · move-out ' + esc(dt(r.moveOut)) : '') + (r.checklist.length ? ' · ' + esc(r.checklist.join(', ')) : '') + (r.po ? ' · PO ' + esc(r.po) : '') + (r.access ? ' · access: ' + esc(r.access) : '') + '</div>' + (r.em ? emLine(d, r) : '')
      + '<div class="m">On ✅ Approvals / To-Do (photos, Reply, Make a change order) and 📥 Lead Inbox (make it an estimate / job).</div></div>'; }).join('') : '<div class="m">None open.</div>');
  var groups = props.map(function(p){ return { id: p.id, p: p, jobs: [] }; }), other = { id: '', p: { name: 'Other addresses', addresses: [] }, jobs: [] };
  arr(d.jobs).forEach(function(j){ var g = groups.filter(function(x){ return x.id === j.propId; })[0] || other; g.jobs.push(j); });
  if (other.jobs.length) groups.push(other);
  h += '<h4>Properties & jobs</h4>' + (groups.length ? groups.map(function(g){ var un = g.id ? Number((d.unread || {})[g.id]) || 0 : 0;
    return '<div class="pr"><b>🏢 ' + esc(g.p.name) + '</b>' + (g.p.units ? ' <span class="m">· ' + esc(g.p.units) + ' units</span>' : '') + '<div class="m">' + esc(arr(g.p.addresses).join(' · ')) + '</div>'
      + (g.id ? careHtml(d, g.p) : '')
      + g.jobs.map(function(j){ return '<div class="m">🏗 <b style="color:#1f2937">' + esc(j.name) + '</b> — ' + esc(j.status) + (j.next ? ' · next ' + esc(dt(j.next)) : '') + '</div>'; }).join('')
      + (g.id ? '<button type="button" class="b" data-gcpm-colors="' + esc(g.id) + '">🎨 Colors</button><button type="button" class="b" data-gcpm-board="' + esc(g.id) + '">💬 Board' + (un ? '<span class="bad">' + un + '</span>' : '') + '</button>' : '') + '</div>'; }).join('') : '<div class="m">No properties yet — add them with ✏️ (or the manager adds them in the portal).</div>');
  /* patch PMPLANS (owner 12/22): what is on their 📋 Maintenance plan; a file added here is on their portal at once */
  var pls = arr(d.plans);
  h += '<h4>📋 Maintenance plan & documents on their portal (' + pls.filter(function(x){ return x.shown; }).length + ')</h4>' + (pls.length ? pls.map(function(x){ var pr = props.filter(function(y){ return y.id === x.propId; })[0], job = /^job:/.test(x.id);
    return '<div class="rq" data-gcpm-doc="' + esc(x.id) + '"><a href="' + esc(x.url) + '" target="_blank" rel="noopener" style="font-weight:700;color:#0f766e">' + (x.plan ? '📋 ' : '📄 ') + esc(x.name) + '</a>' + (x.shown ? '' : ' <span class="pill g">Hidden from them</span>') + '<div class="m">' + esc([pr ? pr.name : 'All properties', x.jobName ? 'from job ' + x.jobName : '', x.by, dt(x.at)].filter(Boolean).join(' · ')) + '</div>'
      + (d.mayMaint ? '<button type="button" class="b" data-gcpm-dochide="' + esc(x.id) + '" data-on="' + (x.shown ? '' : '1') + '">' + (x.shown ? 'Hide from them' : 'Show them') + '</button>' + (job ? '' : '<button type="button" class="b" data-gcpm-docarch="' + esc(x.id) + '">Archive</button>') : '') + '</div>'; }).join('') : '<div class="m">Nothing yet. Add their plan here, or on one of their jobs.</div>')
    + (d.mayMaint ? '<div><button type="button" class="b t" data-gcpm-docadd>＋ Add plan or document</button></div>' : '');
  var bud = arr(P.budget);
  h += '<h4>📅 Yearly budget items (' + bud.length + ')</h4>' + (bud.length ? '<table><tr><th>Item</th><th>Property</th><th>When</th>' + (d.money ? '<th>Their budget</th>' : '') + '<th>Status</th></tr>' + bud.map(function(b){ var p = props.filter(function(x){ return x.id === b.propId; })[0];
    return '<tr data-gcpm-bud="' + esc(b.id) + '"><td>' + esc(b.item) + '</td><td>' + esc(p ? p.name : 'All') + '</td><td>' + esc(b.when) + '</td>' + (d.money ? '<td>' + esc(usd(b.amount)) + '</td>' : '') + '<td>' + esc(b.status) + '</td></tr>'; }).join('') + '</table>' : '<div class="m">None yet.</div>');
  var gun = Number((d.unread || {}).gen) || 0;
  h += '<div>' + (d.mayMaint ? '<button type="button" class="b t" data-gcpm-see>👁 See their portal</button>' : '') + '<button type="button" class="b t" data-gcpm-edit>✏️ Properties & budget</button>' + (d.mayMaint ? '<button type="button" class="b t" data-gcpm-maint>🧰 Who handles emergencies & service calls</button>' : '') + '<button type="button" class="b" data-gcpm-board="gen">💬 General board' + (gun ? '<span class="bad">' + gun + '</span>' : '') + '</button><button type="button" class="b" data-gcpm-reload>↻</button></div>';
  return h;
}
/* patch PMPLANS: ＋ Add plan or document → which property → files → stored → on their portal */
function docSheet(cid, d, after){
  var props = arr((d.profile || {}).properties);
  var sh = sheet('📋 Add plan or document', '<div class="m">The property manager sees these on their portal right away. Never put sub bids, costs or our own papers here.</div><label class="gcpm-l">Property</label><select data-gcpm-docprop>' + (props.length ? (props.length > 1 ? '<option value="?">Pick the property…</option>' : '') : '') + props.map(function(p){ return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>'; }).join('') + '<option value="">All properties</option></select><label class="gcpm-l">Files</label><input type="file" multiple data-gcpm-docfiles accept=".pdf,.doc,.docx,.xls,.xlsx,image/*"><label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" checked data-gcpm-docplan style="width:20px;min-height:20px"> This is their maintenance plan</label><div class="gcpm-err" data-gcpm-err></div><button type="button" class="gcpm-go" data-gcpm-docsave>Add to their portal</button>');
  var q = function(x){ return sh.el.querySelector(x); }, err = q('[data-gcpm-err]'), go = q('[data-gcpm-docsave]');
  go.onclick = function(){
    var fs = Array.prototype.slice.call(q('[data-gcpm-docfiles]').files || []), out = [], bad = []; err.textContent = '';
    if (!fs.length) { err.textContent = 'Pick at least one file.'; return; }
    if (q('[data-gcpm-docprop]').value === '?') { err.textContent = 'Pick the property it belongs to.'; return; }
    if (typeof W._gcStoreFile !== 'function') { err.textContent = 'The CRM is still loading. Try again in a moment.'; return; }
    go.disabled = true; var i = 0;
    (function next(){
      if (i >= fs.length) {
        if (!out.length) { go.disabled = false; go.textContent = 'Add to their portal'; err.textContent = 'Not saved: ' + bad.join(', ') + '. Try again.'; return; }
        go.textContent = 'Saving…';
        api({ action: 'staff-docs-add', cid: cid, files: out }).then(function(j){ go.disabled = false; go.textContent = 'Add to their portal'; if (!j.ok) { err.textContent = j.error; return; } if (bad.length) { err.textContent = 'These did not upload: ' + bad.join(', '); after(); return; } sh.close(); toast('✓ On their portal'); after(); }); return; }
      var f = fs[i++]; go.textContent = 'Uploading ' + i + ' of ' + fs.length + '…';
      Promise.resolve().then(function(){ return W._gcStoreFile(f, { kind: 'doc', name: f.name }); }).then(function(m){ if (m && m.ref) out.push({ name: f.name, ref: m.ref, hash: m.hash || '', type: m.type || f.type, size: m.size || f.size, propId: q('[data-gcpm-docprop]').value, plan: q('[data-gcpm-docplan]').checked }); else bad.push(f.name); }, function(){ bad.push(f.name); }).then(next);
    })();
  };
}
/* a job's own document: hide / show it for the property manager (the file stays on the job) */
function jobDocOff(id, off){
  var t = new Date().toISOString(), map = function(l){ return l.map(function(x){ return x && s(x.id) === id ? Object.assign({}, x, { pmPlanOff: off, updatedAt: t, savedAt: t }) : x; }); };
  return Promise.resolve().then(function(){ return W.idbGet ? W.idbGet('projectDocs') : null; }).catch(function(){ return null; }).then(function(l){
    if (typeof l === 'string') { try { l = JSON.parse(l); } catch (e) { l = null; } }
    if (!Array.isArray(l)) l = arr((W._crm || {}).projectDocs); if (!l.some(function(x){ return x && s(x.id) === id; })) return false;
    var n = map(l); try { if (W._setProjectDocs) W._setProjectDocs(function(p){ return Array.isArray(p) ? map(p) : n; }); } catch (e) {} try { if (W._crm) W._crm.projectDocs = n; } catch (e) {}
    return Promise.resolve(W.idbSet ? W.idbSet('projectDocs', n) : null).catch(function(){}).then(function(){ return W._supaUpsert ? W._supaUpsert('projectDocs', n) : null; }).then(function(){ return true; }); });
}
/* patch PMPREVIEW (owner 12/22): the customer's own portal, read only, 15 minutes. The tab opens inside the tap so a phone does not block it */
function seePortal(cid, b){
  var w = null, was = b.textContent; try { w = W.open('', '_blank'); if (w) w.opener = null; } catch (e) { w = null; }
  b.disabled = true; b.textContent = 'Opening…';
  return token().then(function(t){ return W.fetch('/.netlify/functions/portal-access', { method: 'POST', cache: 'no-store', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 's-cust-preview', customerId: cid }) }); }).then(function(r){ return r.json(); }).then(function(j){
    if (!j || !j.ok || !j.url) throw new Error((j && j.error) || 'Could not open their portal. Try again.');
    if (w) w.location.replace(j.url); else W.location.href = j.url;
  }).catch(function(e){ try { if (w) w.close(); } catch (x) {} toast(e && e.message || 'Could not open their portal. Try again.', true); }).then(function(){ b.disabled = false; b.textContent = was; });
}
function mayPortal(){ var u = {}; try { u = (W._gcMeUser && W._gcMeUser()) || {}; } catch (e) {} var r = [u.role, u.profile].join(' ').toLowerCase(); return /admin|owner|office|project manager|\bpm\b/.test(r) && !/assistant project manager|\bapm\b|super/.test(r); }
function seeCard(c){   /* any other customer: one small button on their page */
  var cards = D.querySelectorAll('.gcd1-card[data-sec="top"]'), top = cards[cards.length - 1]; if (!top || !mayPortal() || !top.parentNode || top.parentNode.querySelector('[data-gcpm-seecard]')) return;
  css(); var el = D.createElement('div'); el.className = 'gcd1-card gcpm'; el.setAttribute('data-sec', 'portal'); el.setAttribute('data-gcpm-seecard', s(c.id));
  el.innerHTML = '<h3>🏠 Customer portal</h3><button type="button" class="b t" data-gcpm-see>👁 See their portal</button>'; top.parentNode.insertBefore(el, top.nextSibling);
  el.querySelector('[data-gcpm-see]').onclick = function(){ seePortal(s(c.id), this); };
}
function decorate(idOrName){
  var c = findCust(idOrName); if (!c || c._pseudo) return; if (!isPm(c)) return seeCard(c);
  var cards = D.querySelectorAll('.gcd1-card[data-sec="top"]'), top = cards[cards.length - 1]; if (!top) return;
  var host = top.parentNode; if (!host || host.querySelector('[data-gcpm-card]')) return;
  css();
  var el = D.createElement('div'); el.className = 'gcd1-card gcpm'; el.setAttribute('data-sec', 'pm'); el.setAttribute('data-gcpm-card', s(c.id));
  el.innerHTML = '<h3>🏢 Property manager portal</h3><div class="m">Loading…</div>';
  host.insertBefore(el, top.nextSibling);
  function load(){ api({ action: 'staff-pm', cid: s(c.id) }).then(function(d){ if (!d.ok) { el.innerHTML = '<h3>🏢 Property manager portal</h3><div class="gcpm-err">⚠ ' + esc(d.error) + '</div>'; return; } el.innerHTML = '<h3>🏢 Property manager portal</h3>' + cardHtml(d); el._d = d; }); }
  el.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-gcpm-board')) boardSheet(s(c.id), b.getAttribute('data-gcpm-board'), load);
    else if (b.hasAttribute('data-gcpm-colors') && el._d) colorSheet(s(c.id), el._d, b.getAttribute('data-gcpm-colors'), load);
    else if (b.hasAttribute('data-gcpm-maint') && el._d) maintSheet(s(c.id), el._d, load);
    else if (b.hasAttribute('data-gcpm-edit') && el._d) editSheet(s(c.id), el._d, load);
    else if (b.hasAttribute('data-gcpm-docadd') && el._d) docSheet(s(c.id), el._d, load);
    else if (b.hasAttribute('data-gcpm-dochide') || b.hasAttribute('data-gcpm-docarch')) {
      var id = b.getAttribute('data-gcpm-dochide') || b.getAttribute('data-gcpm-docarch'), arch = b.hasAttribute('data-gcpm-docarch'), on = b.getAttribute('data-on') === '1'; b.disabled = true; b.textContent = 'Saving…';
      var done = function(ok, m){ if (!ok) toast(m || 'Not saved. Try again.', true); load(); };
      if (/^job:/.test(id)) jobDocOff(id.slice(4), !on).then(function(ok){ done(ok); }, function(){ done(false); }); else api(arch ? { action: 'staff-doc-set', cid: s(c.id), id: id, archived: true } : { action: 'staff-doc-set', cid: s(c.id), id: id, portal: on }).then(function(j){ done(j.ok, j.error); });
    }
    else if (b.hasAttribute('data-gcpm-see')) seePortal(s(c.id), b);
    else if (b.hasAttribute('data-gcpm-reload')) load();
  });
  load();
}
function hook(){
  var o = W._gcCustomer360; if (typeof o !== 'function') return false; if (o.__gcpm) return true;
  var f = function(idOrName){ var r = o.apply(this, arguments); Promise.resolve(r).then(function(){ try { decorate(idOrName); } catch (e) { warn(e); } }); return r; };
  f.__gcpm = true; try { Object.keys(o).forEach(function(k){ f[k] = o[k]; }); } catch (e) {} W._gcCustomer360 = f; return true;
}
if (!hook()) D.addEventListener('DOMContentLoaded', hook);
W.addEventListener('load', hook);

/* ── 💬 Messages → 🏢 Property boards (drawMessages asks W._gcPmBoardHtml; loads once, ↻ to look again) ── */
function loadList(){
  if (LIST_LOADING) return; LIST_LOADING = true;
  api({ action: 'staff-list' }).then(function(j){ LIST_LOADING = false; LIST = j.ok ? arr(j.threads) : []; LIST_AT = Date.now(); try { if (W._gcRpMsgDraw) W._gcRpMsgDraw(); } catch (e) {} });
}
W._gcPmBoardHtml = function(){
  css();
  if (!LIST_AT) { loadList(); return ''; }
  if (!LIST || !LIST.length) return '';
  return '<div class="gcpm-bh">🏢 Property boards <button type="button" class="row" data-pmboard-reload style="display:inline;min-height:0;padding:0 6px;border:none;background:none;cursor:pointer">↻</button></div>' + LIST.slice(0, 20).map(function(t){
    return '<button type="button" class="row" data-pmboard="' + esc(t.cid) + '|' + esc(t.propId) + '"><span><b>🏢 ' + esc(t.company) + ' — ' + esc(t.label) + '</b><div class="m">' + esc(t.lastText) + ' · ' + esc(dtt(t.last)) + '</div></span>' + (t.unread ? '<span class="bad" style="background:#dc2626;color:#fff;border-radius:999px;padding:0 7px">' + t.unread + '</span>' : '') + '</button>'; }).join('');
};
D.addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('[data-pmboard],[data-pmboard-reload]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  if (b.hasAttribute('data-pmboard-reload')) { LIST_AT = 0; loadList(); return; }
  var k = b.getAttribute('data-pmboard').split('|'); boardSheet(k[0], k[1], function(){ loadList(); });
}, true);
W._gcPropMgr = { decorate: decorate, board: boardSheet, list: function(){ return LIST; } };
})();
