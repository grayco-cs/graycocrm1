/* __GC_PATCH_OWNERDEC__ — patch OWNERDEC (the owner's decisions, 12/4). The page side of:
   B. ✉️ "E-mail from the CRM" on the lead window: an inline box (never a popup) → lead-mail.js op send. The e-mail goes from
      the person's own address with Reply-To = this lead's CRM address + office@, so the lead's reply comes back onto the lead
      (Notes & activity) without a Gmail sync, and the office inbox keeps a copy.
   C. "🔕 E-mail off / 🔕 Texts off" for one person — W._gcContactPref.slot({ kind, id, name, email, phone }) draws the badges
      (everyone on the staff) and the two switches (admin / office only — the server says who may: contact-pref.js). The
      list is asked once when a customer / lead window first draws a slot (no timer). A manual send the server answers with
      409 { ask, contactOff } (send-email / texts / lead-mail) shows an inline bar "… has e-mail off — send anyway?"
      Yes / No; Yes sends the same request again with contactOffOk: true. Never a popup.
   No timers against the cloud: the server is asked only when someone taps or a window draws. */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_OWNERDEC__) return; W.__GC_OWNERDEC__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function d10(v){ var d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d.length === 10 ? d : ''; }
function when(iso){ var t = Date.parse(iso || ''); if (!t) return ''; try { return new Date(t).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(iso); } }
function token(){
  var A = W.__GC_AUTH__;
  if (!A || typeof A.fresh !== 'function') return Promise.reject(new Error('Sign in to the CRM first.'));
  return Promise.resolve(A.fresh()).then(function(x){ if (!x || !x.access_token) throw new Error('Sign in to the CRM first.'); return x.access_token; });
}
function api(path, method, body){
  return token().then(function(t){ return W.fetch('/.netlify/functions/' + path, { method: method || 'GET', cache: 'no-store', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); })
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { error: 'The server answered ' + r.status + '.' }; } j.__status = r.status; if (!r.ok || j.ok === false) { var er = new Error(j.error || ('The server answered ' + r.status + '.')); er.j = j; throw er; } return j; }); });
}
var CSS = '.gccp{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0;font:12px Inter,Arial,sans-serif}'
  + '.gccp-b{display:inline-block;padding:2px 8px;border-radius:999px;background:#fee2e2;color:#991b1b;font-weight:800;font-size:11.5px}'
  + '.gccp label{display:inline-flex;gap:4px;align-items:center;padding:3px 8px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#334155;cursor:pointer;min-height:28px}'
  + '.gccp .w{color:#64748b;font-size:11px;flex-basis:100%}'
  + '.gcod-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483550;background:#fff;color:#7f1d1d;border:2px solid #fca5a5;border-radius:12px;padding:10px 12px;font:600 13px Inter,Arial,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.25);max-width:calc(100vw - 32px);box-sizing:border-box;display:flex;flex-wrap:wrap;gap:8px;align-items:center}'
  + '.gcod-bar button,.gcod-lm button{min-height:34px;border:none;border-radius:8px;padding:6px 12px;font:700 12.5px Inter,Arial,sans-serif;cursor:pointer;background:#b91c1c;color:#fff}.gcod-bar button.g,.gcod-lm button.g{background:#e2e8f0;color:#1f2937}'
  + '.gcod-lm{margin:8px 0;padding:10px;border:2px solid #86efac;background:#f0fdf4;border-radius:10px;box-sizing:border-box;max-width:100%;font:13px Inter,Arial,sans-serif;color:#14532d}'
  + '.gcod-lm input,.gcod-lm textarea{box-sizing:border-box;width:100%;margin:4px 0;padding:7px 9px;border:1px solid #86efac;border-radius:8px;font:14px Inter,Arial,sans-serif}.gcod-lm button{background:#166534}'
  + '.gcod-lm .m{font-size:11.5px;color:#3f6212;margin-top:4px}';
function css(){ if (D.getElementById('gcod-css')) return; var st = D.createElement('style'); st.id = 'gcod-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }

/* ── C. the switches ── */
var CP = { people: {}, loaded: false, busy: null, canEdit: false };
function pkey(kind, id){ return (/^(customer|lead|contact|job)$/.test(s(kind)) ? s(kind) : 'customer') + ':' + s(id).replace(/[^A-Za-z0-9_:.@-]+/g, '_').slice(0, 120); }
function load(force){
  if (CP.busy) return CP.busy;
  if (CP.loaded && !force) return Promise.resolve(CP);
  CP.busy = api('contact-pref').then(function(j){ CP.people = j.people || {}; CP.canEdit = !!j.canEdit; CP.loaded = true; CP.busy = null; paintAll(); return CP; }, function(){ CP.loaded = true; CP.busy = null; return CP; });
  return CP.busy;
}
/* what is off for this person: their own entry, or any entry with the same e-mail / phone */
function stateOf(o){
  var k = pkey(o.kind, o.id), own = CP.people[k] || null, em = low(o.email), ph = d10(o.phone), out = { key: k, own: own, email: null, text: null };
  if (own && own.email && own.email.off) out.email = own.email;
  if (own && own.text && own.text.off) out.text = own.text;
  Object.keys(CP.people).forEach(function(x){ var p = CP.people[x] || {};
    if (!out.email && em && p.email && p.email.off && (p.emails || []).map(low).indexOf(em) >= 0) out.email = Object.assign({ via: p.name }, p.email);
    if (!out.text && ph && p.text && p.text.off && (p.phones || []).map(d10).indexOf(ph) >= 0) out.text = Object.assign({ via: p.name }, p.text); });
  return out;
}
function inner(o){
  var st = stateOf(o), h = '';
  if (st.email) h += '<span class="gccp-b" data-gccp-badge="email" title="' + esc('Turned off by ' + s(st.email.byName || st.email.by) + ' · ' + when(st.email.at)) + '">🔕 E-mail off</span>';
  if (st.text) h += '<span class="gccp-b" data-gccp-badge="text" title="' + esc('Turned off by ' + s(st.text.byName || st.text.by) + ' · ' + when(st.text.at)) + '">🔕 Texts off</span>';
  if (CP.canEdit && (o.email || o.phone)) {
    var own = st.own || {};
    h += (o.email ? '<label><input type="checkbox" data-gccp-sw="email"' + (own.email && own.email.off ? ' checked' : '') + '> 🔕 No e-mail</label>' : '')
      + (o.phone ? '<label><input type="checkbox" data-gccp-sw="text"' + (own.text && own.text.off ? ' checked' : '') + '> 🔕 No texts</label>' : '');
    var last = (own.history || []).filter(function(x){ return x && (x.what === 'email' || x.what === 'text'); }).slice(-1)[0];
    if (last) h += '<span class="w" data-gccp-last>' + esc((last.what === 'email' ? 'E-mail' : 'Texts') + ' turned ' + (last.off ? 'off' : 'back on') + ' by ' + s(last.byName || last.by) + ' · ' + when(last.at)) + '</span>';
  }
  return h;
}
function attrs(o){ return ['kind', 'id', 'name', 'email', 'phone'].map(function(k){ return ' data-gccp-' + k + '="' + esc(o[k] || '') + '"'; }).join(''); }
function ctx(el){ var o = {}; ['kind', 'id', 'name', 'email', 'phone'].forEach(function(k){ o[k] = el.getAttribute('data-gccp-' + k) || ''; }); return o; }
function slot(o){
  css(); o = o || {}; if (!s(o.id)) return '';
  if (!CP.loaded) load();
  return '<div class="gccp" data-gccp' + attrs(o) + '>' + (CP.loaded ? inner(o) : '') + '</div>';
}
function paintAll(){ Array.prototype.forEach.call(D.querySelectorAll('[data-gccp]'), function(el){ var h = inner(ctx(el)); if (el.__h !== h) { el.innerHTML = h; el.__h = h; } }); }
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.getAttribute || !t.hasAttribute('data-gccp-sw')) return;
  var box = t.closest('[data-gccp]'); if (!box) return;
  var o = ctx(box), what = t.getAttribute('data-gccp-sw'), off = !!t.checked;
  t.disabled = true;
  api('contact-pref', 'POST', { kind: o.kind, id: o.id, name: o.name, emails: o.email ? [o.email] : [], phones: o.phone ? [o.phone] : [], what: what, off: off }).then(function(j){
    CP.people[j.key] = j.person; paintAll();
  }, function(e){ t.checked = !off; t.disabled = false; var w = D.createElement('span'); w.className = 'w'; w.textContent = e.message; box.appendChild(w); });
}, true);

/* ── C. a manual send the server stopped: "… — send anyway?" inline (Yes / No) ── */
function askBar(j){
  css();
  return new Promise(function(res){
    var old = D.querySelector('[data-gcod-ask]'); if (old) old.remove();
    var b = D.createElement('div'); b.className = 'gcod-bar'; b.setAttribute('data-gcod-ask', ''); b.setAttribute('data-gc-keep', '1'); b.setAttribute('role', 'group');
    b.innerHTML = '<span>' + esc(s(j.error) || 'This customer has e-mail off — send anyway?') + '</span><button type="button" data-gcod-yes>Yes, send anyway</button><button type="button" class="g" data-gcod-no>No</button>';
    (D.body || D.documentElement).appendChild(b);
    b.querySelector('[data-gcod-yes]').onclick = function(){ b.remove(); res(true); };
    b.querySelector('[data-gcod-no]').onclick = function(){ b.remove(); res(false); };
  });
}
var SENDS = /\/\.netlify\/functions\/(send-email|lead-mail)(\?|$)|\/\.netlify\/functions\/texts\?(.*&)?send=1/;
(function wrap(){
  var orig = W.fetch; if (typeof orig !== 'function' || orig.__gcod) return;
  var g = function(url, opts){
    var u = typeof url === 'string' ? url : (url && url.url) || '', m = s(opts && opts.method).toUpperCase();
    var p = orig.apply(this, arguments);
    if (m !== 'POST' || !SENDS.test(u) || !opts || typeof opts.body !== 'string') return p;
    return p.then(function(r){
      if (!r || r.status !== 409) return r;
      return r.clone().json().then(function(j){
        if (!j || !j.ask || !j.contactOff) return r;
        return askBar(j).then(function(yes){
          if (!yes) return r;
          var b = {}; try { b = JSON.parse(opts.body); } catch (e) { return r; }
          b.contactOffOk = true;
          return orig.call(W, url, Object.assign({}, opts, { body: JSON.stringify(b) }));
        });
      }, function(){ return r; });
    });
  };
  g.__gcod = true; W.fetch = g;
})();

/* ── B. ✉️ E-mail from the CRM (the lead window) ── */
function leadMailButton(l, c){ css(); return '<button type="button" class="b" data-gcod-lm="' + esc(s(l && l.id)) + '" data-gcod-to="' + esc(s(c && c.email)) + '" data-gcod-subj="' + esc(s(l && (l.name || l.title))) + '">✉️ E-mail from the CRM</button>'; }
function composer(btn){
  css();
  var host = btn.parentNode, old = (host.parentNode || D).querySelector('[data-gcod-lmbox]');
  if (old) { old.remove(); return; }
  var id = btn.getAttribute('data-gcod-lm'), to = btn.getAttribute('data-gcod-to');
  var box = D.createElement('div'); box.className = 'gcod-lm'; box.setAttribute('data-gcod-lmbox', ''); box.setAttribute('data-gc-keep', '1');
  box.innerHTML = '<b>✉️ E-mail ' + esc(to) + ' from the CRM</b>'
    + '<input type="text" data-gcod-s maxlength="200" aria-label="Subject" value="' + esc(btn.getAttribute('data-gcod-subj') || '') + '">'
    + '<textarea data-gcod-t rows="4" maxlength="8000" aria-label="Message" placeholder="Your message (your name and signature are added)"></textarea>'
    + '<div><button type="button" data-gcod-send>📤 Send</button> <button type="button" class="g" data-gcod-x>Cancel</button></div>'
    + '<div class="m" data-gcod-m>It goes from your address. Their reply comes back to this lead (Notes &amp; activity) and to the office inbox.</div>';
  if (host.parentNode) host.parentNode.insertBefore(box, host.nextSibling); else D.body.appendChild(box);
  var m = box.querySelector('[data-gcod-m]'), go = box.querySelector('[data-gcod-send]');
  box.querySelector('[data-gcod-x]').onclick = function(){ box.remove(); };
  go.onclick = function(){
    var text = s(box.querySelector('[data-gcod-t]').value); if (!text) { m.textContent = 'Type the message first.'; return; }
    go.disabled = true; go.textContent = 'Sending…';
    api('lead-mail', 'POST', { op: 'send', lead: id, to: to, subject: s(box.querySelector('[data-gcod-s]').value), text: text }).then(function(){
      m.textContent = '✅ Sent — saved on this lead. Their reply will show here.'; go.textContent = 'Sent';
      try { if (W._gcLLFetch) W._gcLLFetch(id); } catch (e) {}
    }, function(e){ go.disabled = false; go.textContent = '📤 Send'; m.textContent = (e.j && e.j.ask) ? 'Not sent.' : e.message; });
  };
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-gcod-lm]') : null; if (!b) return;
  ev.preventDefault(); ev.stopPropagation(); composer(b);
}, true);

W._gcContactPref = { slot: slot, load: load, paint: paintAll, stateOf: stateOf, pkey: pkey, _cp: CP };
W._gcOwnerDec = { leadMailButton: leadMailButton, composer: composer, askBar: askBar };
try { console.log('[GC] owner decisions 12/4 (patch OWNERDEC): lead e-mail from the CRM, 🔕 e-mail / texts off'); } catch (e) {}
})();
