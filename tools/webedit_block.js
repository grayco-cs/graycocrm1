/* ==========================================================================
   GrayCo CRM — patch WEBEDIT __GC_PATCH_WEBEDIT__ : 📣 Marketing → 🌐 Website (edit the website's pages, push live)
   Owner (2026-12-15): "I need a spot in my CRM where I can edit my website pages and push live".
   WHO (by role, never by name): admins and the Marketing Manager see it (the same people as the Marketing tab tools).
   Admins push live and undo; the Marketing Manager saves drafts and taps "Ask an admin to push" (a ✅ Approvals card).
   WHAT: every service and town page of grayco-cs.com (title for Google, description, headline, intro, the lists, the
   questions and answers) and the home page's top words and numbers. Save draft → 👁 Preview (the real page, not live)
   → 🚀 Push live (home: at once; service / town pages rebuild in about 2 minutes) → ↩ Undo last push.
   The server: netlify/functions/site-edit.js → the website's own store (signed). No timers: "Is it live yet?" is a tap.
   Also: 📸 job photos, 🏗 recent projects (Beginning / Middle / End per photo) and every home-page section — live at once.
   Console: _gcWebEdit.state()
   ========================================================================== */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_WEBEDIT__) return; W.__GC_PATCH_WEBEDIT__ = true;
var nST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC WEBEDIT]', e && e.message || e); } catch (x) {} }
var X = null, tries = 0;
var ST = { open: false, data: null, page: '', form: null, msg: '', bad: false, busy: false, undoArm: false };

/* ── who (the same rule as the one-tap marketing tools; the server checks again) ── */
function isMM(){ try { return typeof W._gcIsMM === 'function' && !!W._gcIsMM(); } catch (e) { return false; } }
function can(){ if (!X) return false; if (isMM()) return true; var r = ''; try { r = X.role(); } catch (e) {} return r === 'admin' || r === 'marketing'; }

function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
function api(body){
  return W.fetch('/.netlify/functions/site-edit', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'The CRM answered ' + r.status + '.' }; }); })
    .catch(function(){ return { ok: false, error: 'No connection — try again.' }; });
}

/* ── fields ── */
var F = {
  title: { l: 'Title on Google', max: 70, good: 60, kind: 'line' }, desc: { l: 'Description on Google', max: 170, good: 160, kind: 'text' },
  kicker: { l: 'Small line above the headline', max: 90, kind: 'line', svc: true }, h1: { l: 'Headline', max: 110, kind: 'line' }, intro: { l: 'Intro paragraph', max: 900, kind: 'text' },
  bullets: { l: 'What we handle', a: 'Item', b: 'Details', max: 10, kind: 'pairs', svc: true }, steps: { l: 'How it works (steps)', a: 'Step', b: 'Details', max: 6, kind: 'pairs', svc: true },
  faqs: { l: 'Questions and answers', a: 'Question', b: 'Answer', max: 12, kind: 'pairs' }
};
var HOMEF = { kicker: ['Small line above the headline', 120], line1: ['Headline, line 1', 40], line2: ['Headline, line 2 (orange)', 40], desc: ['Text under the headline', 400], cta: ['Button text', 60] };
function pageOf(slug){ return arr(ST.data && ST.data.pages).filter(function(p){ return p.slug === slug; })[0] || null; }
function fieldsFor(p){ return Object.keys(F).filter(function(k){ return p.kind === 'service' || !F[k].svc || p.defaults[k] != null; }); }
function startForm(slug){
  if (slug === 'home') { var h = ST.data.home, d = h.draft || {}, cur = h.current || {};
    ST.form = { hero: Object.assign({}, cur.top || {}, d.top || {}), stats: JSON.parse(JSON.stringify(d.stats || cur.stats || [])) }; return; }
  if (slug === '_projects') { var pj = ST.data.projects || {}; ST.form = { items: JSON.parse(JSON.stringify(arr(pj.draft || pj.current))), edit: null, busy: null }; return; }
  if (isSec(slug)) { var sn = secName(slug), S = secDef(sn), dv = secDraft(sn), cv = ST.data.sections && ST.data.sections.current ? ST.data.sections.current[sn] : null; ST.form = { name: sn, val: JSON.parse(JSON.stringify(dv !== undefined ? dv : (cv || (S && S.list ? [] : {})))), busy: null }; return; }
  if (slug === '_work') { var wk = ST.data.work || {}, cats = arr(wk.cats); ST.form = { items: JSON.parse(JSON.stringify(arr(wk.draft || wk.current))), cat: (ST.form && ST.form.cat) || (cats[0] && cats[0].slug) || '', adding: null }; return; }
  var p = pageOf(slug); if (!p) return;
  var base = Object.assign({}, p.defaults, p.live || {}, p.draft || {}), f = {};
  fieldsFor(p).forEach(function(k){ f[k] = F[k].kind === 'pairs' ? JSON.parse(JSON.stringify(arr(base[k]))) : s(base[k]); });
  ST.form = f;
}
function readForm(){
  var el = D.getElementById('gc-web-sheet'); if (!el || !ST.form) return;
  if (ST.page === '_projects') return readProj(el);
  if (isSec(ST.page)) return readSec(el);
  el.querySelectorAll('[data-wf]').forEach(function(i){
    var k = i.getAttribute('data-wf'), r = i.getAttribute('data-r'), c = i.getAttribute('data-c');
    if (ST.page === '_work') { if (k === 'wt' || k === 'wn') { var it = ST.form.items.filter(function(x){ return x.id === r; })[0]; if (it) it[k === 'wt' ? 'title' : 'note'] = i.value; } else if (ST.form.adding && (k === 'at' || k === 'an')) ST.form.adding[k === 'at' ? 'title' : 'note'] = i.value; return; }
    if (ST.page === 'home') { if (k === 'stat') ST.form.stats[+r][c] = i.value; else ST.form.hero[k] = i.value; return; }
    if (r != null) ST.form[k][+r][+c] = i.value; else ST.form[k] = i.value;
  });
}
function payload(){ readForm(); if (ST.page === 'home') return { top: ST.form.hero, stats: ST.form.stats }; if (ST.page === '_work') return { items: ST.form.items }; if (ST.page === '_projects') return { items: ST.form.items }; if (isSec(ST.page)) return { name: ST.form.name, value: ST.form.val }; return ST.form; }

/* ── actions ── */
function load(msg){ ST.busy = true; paint(); return api({ op: 'list' }).then(function(j){ ST.busy = false; if (!j.ok) { say(j.error || 'Could not load the website pages.', true); return; } ST.data = j; ST.msg = msg || ''; ST.bad = false; paint(); }); }
function save(){
  var body = { op: 'draft', slug: isSec(ST.page) ? '_sections' : ST.page, fields: payload() }; ST.busy = true; paint();
  return api(body).then(function(j){ ST.busy = false; if (!j.ok) return say(j.error || 'Not saved.', true); return load('💾 Saved as a draft — not live yet. ' + (canPush() ? 'Tap 🚀 Push live when you are ready.' : 'Tap “Ask an admin to push” when you are ready.')); });
}
function discard(){ ST.busy = true; paint(); return api({ op: 'draft', slug: isSec(ST.page) ? '_sections' : ST.page, fields: isSec(ST.page) ? { name: secName(ST.page), reset: true } : (ST.page === '_work' || ST.page === '_projects') ? { reset: true } : {} }).then(function(j){ ST.busy = false; if (!j.ok) return say(j.error || 'Could not discard.', true); return load(ST.page === '_work' || ST.page === '_projects' || isSec(ST.page) ? 'Draft discarded — the website keeps what is live.' : 'Draft discarded — the page keeps its live words.').then(function(){ startForm(ST.page); paint(); }); }); }
function preview(){
  var win = null; try { win = W.open('', '_blank'); } catch (e) {}
  readForm(); ST.busy = true; paint();
  return api({ op: 'preview', slug: ST.page, fields: payload() }).then(function(j){
    ST.busy = false; paint();
    if (!j.ok || !j.html) { if (win) try { win.close(); } catch (e) {} return say(j.ok ? 'The home page preview is the live site after you push (the words show at once).' : (j.error || 'No preview.'), !j.ok); }
    if (win) { win.document.open(); win.document.write(j.html); win.document.close(); } else say('Allow pop-ups for the CRM to see the preview.', true);
  });
}
function canPush(){ return !!(ST.data && ST.data.can && ST.data.can.push); }
function draftNames(){ var d = ST.data || {}, out = []; if (d.home && d.home.draft) out.push('Home page'); if (d.work && d.work.draft) out.push('Job photos'); if (d.projects && d.projects.draft) out.push('Recent projects'); Object.keys((d.sections && d.sections.draft) || {}).forEach(function(n){ var S = secDef(n); out.push(S ? S.l : n); }); arr(d.pages).forEach(function(p){ if (p.draft) out.push(p.label); }); return out; }
function push(){
  var n = draftNames(); if (!n.length) return say('Nothing to push — save a change first.', true);
  ST.busy = true; paint();
  if (!canPush()) return api({ op: 'ask', pages: n }).then(function(j){ ST.busy = false; say(j.ok ? '✅ Sent to the admins on ✅ Approvals — it goes live when one of them approves.' : (j.error || 'Could not ask.'), !j.ok); });
  return api({ op: 'publish' }).then(function(j){ ST.busy = false; if (!j.ok) return say(j.error || 'Not pushed.', true);
    ST.page = ''; return load(j.deploying ? (j.deployStarted ? '🚀 Pushed. The pages are rebuilding — live in about 2 minutes. Tap “Is it live yet?” to check.' : '⚠ Saved as live, but the website did not start its rebuild — tell Claude.') : '🚀 Pushed — the website shows it now.'); });
}
function undo(){
  if (!ST.undoArm) { ST.undoArm = true; return say('Tap ↩ Undo again to put back what the last push replaced.'); }
  ST.undoArm = false; ST.busy = true; paint();
  return api({ op: 'undo' }).then(function(j){ ST.busy = false; if (!j.ok) return say(j.error || 'Could not undo.', true); return load(j.deploying ? '↩ Undone — the pages are rebuilding, back in about 2 minutes.' : '↩ Undone.'); });
}


/* ── 📸 Job photos: a running list per kind of work (owner, 15 Dec 2026). Newest first; archive, never delete. ── */
function wUrl(u){ u = s(u); return /^https:\/\//.test(u) ? u : s(ST.data && ST.data.site) + u; }
function catLabel(slug){ var c = arr(ST.data && ST.data.work && ST.data.work.cats).filter(function(x){ return x.slug === slug; })[0]; return c ? c.label : slug; }
function workHtml(){
  var fm = ST.form, cats = arr(ST.data.work && ST.data.work.cats), h = '';
  h += '<div class="wm">Pick the kind of work, then add a photo or a before / after pair. The newest shows first on that service page (4 there) and on the Job Photos page (all of them). No addresses, house numbers, plates or faces in a photo.</div>';
  h += '<div class="row">' + cats.map(function(c){ var n = fm.items.filter(function(x){ return x.cat === c.slug && !x.archived; }).length;
    return '<button class="wb' + (c.slug === fm.cat ? '' : ' o') + '" data-web="wcat" data-cat="' + esc(c.slug) + '">' + esc(c.label) + ' (' + n + ')</button>'; }).join('') + '</div>';
  var a = fm.adding;
  if (a) {
    var need = a.kind === 'pair' ? ['Before photo', 'After photo'] : ['Photo'];
    h += '<div style="border:1px solid #99d5cf;border-radius:12px;padding:12px;margin:8px 0;background:#f0fdfa"><b>' + (a.kind === 'pair' ? '＋ Before / after' : '＋ Photo') + ' — ' + esc(catLabel(fm.cat)) + '</b>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0">' + need.map(function(l, i){ var ph = a.photos[i];
        return '<label style="flex:1;min-width:140px;display:block;margin:0">' + esc(l) + (ph ? '<img src="' + esc(wUrl(ph[0])) + '" alt="" style="display:block;width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;margin-top:4px">' : '') +
          '<input type="file" accept="image/*" data-wfile="' + i + '" style="margin-top:4px">' + (a.busy === i ? '<span class="wm">Uploading…</span>' : '') + '</label>'; }).join('') + '</div>' +
      '<label>Title<span class="cnt">70</span></label><input data-wf="at" maxlength="70" value="' + esc(a.title || '') + '" placeholder="e.g. Kitchen ceiling after a leak">' +
      '<label>What we did (one line)<span class="cnt">220</span></label><textarea data-wf="an" maxlength="220" placeholder="Only what is true about this kind of job">' + esc(a.note || '') + '</textarea>' +
      '<div class="row"><button class="wb" data-web="wok"' + (a.photos.filter(Boolean).length === need.length && a.busy == null ? '' : ' disabled') + '>Add to the list</button><button class="wb o" data-web="wcancel">Cancel</button></div></div>';
  } else h += '<div class="row"><button class="wb o" data-web="wadd" data-kind="photo">＋ Photo</button><button class="wb o" data-web="wadd" data-kind="pair">＋ Before / after</button></div>';
  var mine = fm.items.filter(function(x){ return x.cat === fm.cat; }).sort(function(x, y){ return (x.archived ? 1 : 0) - (y.archived ? 1 : 0) || (s(x.at) < s(y.at) ? 1 : s(x.at) > s(y.at) ? -1 : 0); });
  if (!mine.length) h += '<div class="wm">No photos in ' + esc(catLabel(fm.cat)) + ' yet.</div>';
  h += mine.map(function(x){
    var pics = arr(x.photos).map(function(ph, i){ return '<div style="position:relative;flex:1;min-width:0"><img src="' + esc(wUrl(ph[0])) + '" alt="" loading="lazy" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;display:block">' + (x.kind === 'pair' ? '<span class="tag" style="position:absolute;left:6px;top:6px">' + (i ? 'AFTER' : 'BEFORE') + '</span>' : '') + '</div>'; }).join('');
    return '<div style="border:1px solid #e5e7eb;border-radius:12px;padding:10px;margin:0 0 8px;' + (x.archived ? 'opacity:.55' : '') + '" data-wid="' + esc(x.id) + '"><div style="display:flex;gap:4px;max-width:360px">' + pics + '</div>' +
      '<input data-wf="wt" data-r="' + esc(x.id) + '" value="' + esc(x.title) + '" maxlength="70" aria-label="Title" style="margin-top:8px">' +
      '<textarea data-wf="wn" data-r="' + esc(x.id) + '" maxlength="220" aria-label="What we did" style="min-height:52px;margin-top:6px">' + esc(x.note) + '</textarea>' +
      '<div class="row" style="margin:6px 0 0"><span class="wm" style="flex:1">' + (x.archived ? 'Archived — not shown' : 'Shown · ' + esc(s(x.at).slice(0, 10))) + '</span><button class="wb ' + (x.archived ? 'o' : 'r') + '" data-web="warch" data-id="' + esc(x.id) + '">' + (x.archived ? 'Bring back' : 'Archive') + '</button></div></div>';
  }).join('');
  return h;
}
function shrink(file){
  return new Promise(function(res, rej){
    if (!file || !/^image\//.test(file.type || '')) return rej(new Error('Pick a photo.'));
    var u = URL.createObjectURL(file), im = new Image();
    im.onload = function(){ try { var k = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight)), c = D.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.82).split(',')[1]); } catch (e) { rej(e); } };
    im.onerror = function(){ URL.revokeObjectURL(u); rej(new Error('That photo could not be opened — try a JPEG or PNG.')); };
    im.src = u;
  });
}
function workFile(input){
  var a = ST.form && ST.form.adding, i = +input.getAttribute('data-wfile'), f = input.files && input.files[0]; if (!a || !f) return;
  readForm(); a.busy = i; paint();
  shrink(f).then(function(b64){ return api({ op: 'upload', type: 'image/jpeg', data: b64, name: s(f.name).slice(0, 60) || 'job-photo.jpg' }); })
    .then(function(j){ a.busy = null; if (!j || !j.ok) return say((j && j.error) || 'The photo did not upload.', true); a.photos[i] = [j.url, '']; paint(); },
      function(e){ a.busy = null; say(e && e.message || 'The photo did not upload.', true); });
}
function workAdd(){
  readForm(); var a = ST.form.adding; if (!a) return;
  var title = s(a.title).slice(0, 70), lab = title || catLabel(ST.form.cat);
  ST.form.items.push({ id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), cat: ST.form.cat, kind: a.kind,
    photos: a.photos.map(function(ph, i){ return [ph[0], (lab + (a.kind === 'pair' ? (i ? ' — after' : ' — before') : '') + ' — a GrayCo job').slice(0, 160)]; }),
    title: title, note: s(a.note).slice(0, 220), at: new Date().toISOString().slice(0, 19) });
  ST.form.adding = null; say('Added — tap 💾 Save draft, then push.');
}
D.addEventListener('change', function(ev){ var t = ev.target; if (t && t.getAttribute && t.getAttribute('data-wfile') != null && ST.open) workFile(t); });

/* ── 🏗 Recent projects (start to finish) and every home section (owner, 15 Dec 2026: "Be able to update all these sections
   directly from my CRM too and it pushes to my website directly"). Both go into the website's content store: live at once. ── */
function isSec(pg){ return /^sec:/.test(pg || ''); }
function secName(pg){ return String(pg || '').slice(4); }
function secDef(n){ return ((ST.data && ST.data.sections && ST.data.sections.schema) || {})[n] || null; }
function secDraft(n){ var d = ST.data && ST.data.sections && ST.data.sections.draft; return d && d[n] !== undefined ? d[n] : undefined; }
function blankOf(S){ var o = {}; Object.keys(S.f).forEach(function(k){ var ty = S.f[k][1]; o[k] = ty === 'b' ? false : ty === 's' ? [] : ''; }); return o; }
function fieldHtml(k, d, v, r){
  var ty = d[1], max = d[2], at = ' data-sf="' + esc(k) + '"' + (r != null ? ' data-r="' + r + '"' : '');
  if (ty === 'b') return '<label style="justify-content:flex-start;gap:8px"><input type="checkbox"' + at + (v ? ' checked' : '') + ' style="width:auto"> ' + esc(d[0]) + '</label>';
  if (ty === 'd') return '<label>' + esc(d[0]) + '</label><input type="date"' + at + ' value="' + esc(v) + '">';
  if (ty === 'i') return '<label>' + esc(d[0]) + '</label><div style="display:flex;gap:8px;align-items:center">' + (v ? '<img src="' + esc(wUrl(v)) + '" alt="" style="width:96px;height:64px;object-fit:cover;border-radius:8px">' : '<span class="wm">No photo</span>') +
    '<input type="file" accept="image/*" data-sfile="' + esc(k) + '"' + (r != null ? ' data-r="' + r + '"' : '') + ' style="flex:1">' + (ST.form.busy === k + '|' + r ? '<span class="wm">Uploading…</span>' : '') + '</div>';
  if (ty === 's') return '<label>' + esc(d[0]) + '<span class="cnt">one per line</span></label><textarea' + at + '>' + esc(arr(v).join('\n')) + '</textarea>';
  return '<label>' + esc(d[0]) + '<span class="cnt">' + max + '</span></label>' + (ty === 'x' ? '<textarea' + at + ' maxlength="' + max + '">' + esc(v) + '</textarea>' : '<input' + at + ' maxlength="' + max + '" value="' + esc(v) + '">');
}
/* seasonal suggestions (no AI, no cloud): true lines only — never a price or a discount amount (the offer stays blank until the owner OKs one) */
function ymd(d){ return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function sugList(name){
  var now = new Date(), m = now.getMonth() + 1, y = now.getFullYear(), start = ymd(now);
  var endOf = function(mm){ var yy = mm < m ? y + 1 : y; return ymd(new Date(yy, mm, 0)); };
  if (name === 'alerts') {
    var A = [];
    if (m === 12 || m <= 2) A.push({ text: 'Frozen or burst pipe? Our water team answers emergencies 24/7.', link: '/water-damage-restoration', linkLabel: 'Water damage help', start: start, end: endOf(2) });
    if (m >= 3 && m <= 6) A.push({ text: 'Storm damage? We work with your insurance adjuster from first inspection to final walk-through.', link: '/insurance-restoration', linkLabel: 'Storm and insurance help', start: start, end: endOf(6) });
    if (m >= 7 && m <= 9) A.push({ text: 'Leak or AC overflow? Our water team answers emergencies 24/7.', link: '/water-damage-restoration', linkLabel: 'Water damage help', start: start, end: endOf(9) });
    if (m >= 10 && m <= 11) A.push({ text: 'Planning a remodel for next year? Now is the time to get on our schedule.', link: '/contact', linkLabel: 'Contact us', start: start, end: endOf(11) });
    A.push({ text: 'We are closed for the holiday — water emergencies still answered 24/7.', link: '/contact', linkLabel: 'Contact us', start: start, end: start });
    return A;
  }
  if (name === 'offers') return [
    { title: (m === 12 || m <= 2 ? 'Winter' : m <= 5 ? 'Spring' : m <= 8 ? 'Summer' : 'Fall') + ' special', offer: '', text: '', code: '', terms: 'One per household. Cannot be combined with other offers.', start: start, end: endOf(m <= 2 || m === 12 ? 2 : m <= 5 ? 5 : m <= 8 ? 8 : 11), image: '' }];
  if (name === 'articles') return [{ title: 'Project update: ', date: start, until: '', tag: 'On the job', image: '', summary: '', body: '' }];
  return [];
}
function secHtml(){
  var S = secDef(ST.form.name), v = ST.form.val, h = '';
  if (!S) return '<div class="wm">Unknown section.</div>';
  h += '<div class="wm">Change it, 💾 Save draft, then push — it shows on grayco-cs.com right away. Keep every word true; no customer names or addresses.</div>';
  if (ST.form.name === 'holidays') {   /* 🎄 one block per holiday, with a "see it" link (?holiday=…) */
    h += '<div class="wm">Each holiday turns the whole website to its own colors, a banner at the top and a few decorations — by itself, on its dates. Big holidays run a few days around the day; Memorial, Labor and Veterans Day only on the day. To move one, set BOTH dates.</div>';
    var site = s(ST.data && ST.data.site) || 'https://grayco-cs.com';
    Object.keys(S.f).forEach(function(k){ var m = /^(\w+?)Off$/.exec(k);
      if (m) h += '<h4 style="display:flex;gap:8px;align-items:center"><span style="flex:1">' + esc(S.f[k][0].replace(/ — turn OFF this year$/, '')) + '</span><a class="wm" href="' + esc(site + '/?holiday=' + m[1]) + '" target="_blank" rel="noopener" data-web="ext">👁 see it ↗</a></h4>';
      h += fieldHtml(k, S.f[k], v[k] == null ? '' : v[k], null); });
    return h;
  }
  if (!S.list) { Object.keys(S.f).forEach(function(k){ h += fieldHtml(k, S.f[k], v[k] == null ? '' : v[k], null); }); return h; }
  h += arr(v).map(function(it, r){
    return '<div style="border:1px solid #e5e7eb;border-radius:12px;padding:10px;margin:0 0 8px"><div class="row" style="margin:0"><b style="flex:1">' + esc(it.title || it.name || s(it.text).slice(0, 60) || ('Item ' + (r + 1))) + '</b>' +
      (r ? '<button class="wb o" data-web="sup" data-r="' + r + '" aria-label="Move up">↑</button>' : '') + '<button class="wb r" data-web="srm" data-r="' + r + '">Remove</button></div>' +
      Object.keys(S.f).map(function(k){ return fieldHtml(k, S.f[k], it[k] == null ? '' : it[k], r); }).join('') + '</div>';
  }).join('');
  if (arr(v).length < S.list) h += '<button class="wb o" data-web="sadd">＋ Add one</button>';
  var sg = sugList(ST.form.name);
  if (sg.length && arr(v).length < S.list) h += '<h4>Suggested for now</h4><div class="wm">Tap “Use this” to add it to the top, change anything, then 💾 Save draft. An admin approves before it shows. Coupon amounts are never filled in for you — only an offer the owner OK’d.</div>' +
    sg.map(function(x, i){ return '<div style="display:flex;gap:8px;align-items:center;border:1px dashed #99d5cf;border-radius:10px;padding:8px;margin:6px 0"><span style="flex:1;font-size:13px">' + esc(x.text || x.title) + (x.start ? ' <span class="wm">(' + esc(x.start) + (x.end && x.end !== x.start ? ' → ' + esc(x.end) : '') + ')</span>' : '') + '</span><button class="wb o" data-web="ssug" data-i="' + i + '">Use this</button></div>'; }).join('');
  return h;
}
function readSec(el){
  var S = secDef(ST.form.name); if (!S) return;
  el.querySelectorAll('[data-sf]').forEach(function(i){
    var k = i.getAttribute('data-sf'), r = i.getAttribute('data-r'), d = S.f[k]; if (!d) return;
    var tgt = r != null ? ST.form.val[+r] : ST.form.val; if (!tgt) return;
    tgt[k] = d[1] === 'b' ? !!i.checked : d[1] === 's' ? i.value.split('\n').map(s).filter(Boolean) : i.value;
  });
}
function uploadTo(file, done){
  return shrink(file).then(function(b64){ return api({ op: 'upload', type: 'image/jpeg', data: b64, name: s(file.name).slice(0, 60) || 'photo.jpg' }); })
    .then(function(j){ if (!j || !j.ok) { say((j && j.error) || 'The photo did not upload.', true); return; } done(j.url); }, function(e){ say(e && e.message || 'The photo did not upload.', true); });
}
function secFile(input){
  var k = input.getAttribute('data-sfile'), r = input.getAttribute('data-r'), f = input.files && input.files[0]; if (!f) return;
  readForm(); ST.form.busy = k + '|' + r; paint();
  uploadTo(f, function(u){ var tgt = r != null ? ST.form.val[+r] : ST.form.val; if (tgt) tgt[k] = u; }).then(function(){ ST.form.busy = null; paint(); });
}

var STG = ['Beginning', 'Middle', 'End'];
function projHtml(){
  var fm = ST.form, h = '', cats = arr(ST.data.projects && ST.data.projects.cats);
  if (fm.edit != null) {
    var p = fm.items[fm.edit]; if (!p) { fm.edit = null; return projHtml(); }
    h += '<div style="border:1px solid #99d5cf;border-radius:12px;padding:12px;background:#f0fdfa"><b>' + (p.title ? esc(p.title) : 'New project') + '</b>' +
      '<label>Title<span class="cnt">90</span></label><input data-pf="title" maxlength="90" value="' + esc(p.title) + '" placeholder="e.g. Kitchen fire — gutted and rebuilt">' +
      '<label>Kind</label><select data-pf="cat" style="width:100%;padding:9px;border:1px solid #d1d5db;border-radius:10px;font:inherit">' + cats.map(function(c){ return '<option' + (c === p.cat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<div style="display:flex;gap:8px"><div style="flex:1"><label>Type</label><input data-pf="type" maxlength="60" value="' + esc(p.type) + '" placeholder="Fire rebuild"></div><div style="flex:1"><label>Size</label><input data-pf="sqft" maxlength="30" value="' + esc(p.sqft) + '" placeholder="2,100 sq ft"></div><div style="flex:1"><label>How long</label><input data-pf="dur" maxlength="30" value="' + esc(p.dur) + '" placeholder="10 weeks"></div></div>' +
      '<label>What we did<span class="cnt">700</span></label><textarea data-pf="desc" maxlength="700" placeholder="Only what is true. No customer names or addresses.">' + esc(p.desc) + '</textarea>' +
      '<label>Photos — tag each one Beginning, Middle or End<span class="cnt">' + arr(p.photos).length + ' / 30</span></label>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px">' + arr(p.photos).map(function(u, i){ var st = arr(p.stages)[i] || '';
        return '<div><img src="' + esc(wUrl(u)) + '" alt="" loading="lazy" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;display:block"><div style="display:flex;gap:4px;margin-top:4px"><select data-pst="' + i + '" aria-label="Stage of photo ' + (i + 1) + '" style="flex:1;padding:6px;border:1px solid #d1d5db;border-radius:8px;font:inherit;font-size:13px"><option value="">—</option>' +
          STG.map(function(x){ return '<option' + (x === st ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select><button class="wx" data-web="prm" data-i="' + i + '" aria-label="Take out photo ' + (i + 1) + '" style="width:32px;height:32px">✕</button></div></div>'; }).join('') + '</div>' +
      '<label>＋ Add photos' + (fm.busy ? ' <span class="wm">Uploading ' + fm.busy + '…</span>' : '') + '</label><input type="file" accept="image/*" multiple data-pfile="1">' +
      '<div class="row"><button class="wb" data-web="pdone"' + (s(p.title) && arr(p.photos).length && !fm.busy ? '' : ' disabled') + '>Done with this project</button></div></div>';
    return h;
  }
  h += '<div class="wm">Recent projects show on the Our Projects page, newest at the top. Tag photos Beginning / Middle / End and the page shows the job start to finish. No addresses, house numbers, plates or faces.</div>';
  h += '<div class="row"><button class="wb o" data-web="pnew">＋ New project</button></div>';
  h += fm.items.map(function(p, i){
    return '<div style="display:flex;gap:10px;align-items:center;border:1px solid #e5e7eb;border-radius:12px;padding:8px;margin:0 0 6px;' + (p.hidden ? 'opacity:.55' : '') + '">' +
      (arr(p.photos)[0] ? '<img src="' + esc(wUrl(p.photos[0])) + '" alt="" loading="lazy" style="width:72px;height:54px;object-fit:cover;border-radius:8px">' : '') +
      '<div style="flex:1;min-width:0"><b style="font-size:14px">' + esc(p.title) + '</b><div class="wm">' + esc(p.cat) + ' · ' + arr(p.photos).length + ' photos' + (arr(p.stages).some(Boolean) ? ' · start to finish' : '') + (p.hidden ? ' · archived' : '') + '</div></div>' +
      (i ? '<button class="wb o" data-web="pup" data-i="' + i + '" aria-label="Move up">↑</button>' : '') + '<button class="wb o" data-web="pedit" data-i="' + i + '">Edit</button><button class="wb ' + (p.hidden ? 'o' : 'r') + '" data-web="parch" data-i="' + i + '">' + (p.hidden ? 'Bring back' : 'Archive') + '</button></div>';
  }).join('');
  return h;
}
function readProj(el){
  var p = ST.form.edit != null && ST.form.items[ST.form.edit]; if (!p) return;
  el.querySelectorAll('[data-pf]').forEach(function(i){ p[i.getAttribute('data-pf')] = i.value; });
  el.querySelectorAll('[data-pst]').forEach(function(i){ p.stages = arr(p.stages); while (p.stages.length < arr(p.photos).length) p.stages.push(''); p.stages[+i.getAttribute('data-pst')] = i.value; });
}
function projFiles(input){
  var p = ST.form && ST.form.edit != null && ST.form.items[ST.form.edit], fs = [].slice.call(input.files || []).slice(0, 12); if (!p || !fs.length) return;
  readForm(); var left = fs.length; ST.form.busy = left; paint();
  fs.reduce(function(chain, f){ return chain.then(function(){ return uploadTo(f, function(u){ p.photos = arr(p.photos); p.stages = arr(p.stages); while (p.stages.length < p.photos.length) p.stages.push(''); p.photos.push(u); p.stages.push(''); }).then(function(){ left--; ST.form.busy = left || null; paint(); }); }); }, Promise.resolve());
}
function webAct(a, b){
  var i = +b.getAttribute('data-i'), r = +b.getAttribute('data-r'), fm = ST.form;
  if (a === 'ssug') { readForm(); var sx = sugList(fm.name)[i]; if (sx) fm.val.unshift(JSON.parse(JSON.stringify(sx))); return say('Added at the top — change it, then 💾 Save draft.'); }
  if (a === 'sadd') { readForm(); fm.val.push(blankOf(secDef(fm.name))); return paint(); }
  if (a === 'srm') { readForm(); fm.val.splice(r, 1); return paint(); }
  if (a === 'sup') { readForm(); var t = fm.val[r]; fm.val[r] = fm.val[r - 1]; fm.val[r - 1] = t; return paint(); }
  if (a === 'pnew') { readForm(); fm.items.unshift({ title: '', cat: 'Restoration', type: '', sqft: '', dur: '', desc: '', photos: [], stages: [], video: '' }); fm.edit = 0; return paint(); }
  if (a === 'pedit') { readForm(); fm.edit = i; return paint(); }
  if (a === 'pdone') { readForm(); fm.edit = null; return say('Done — tap 💾 Save draft, then push.'); }
  if (a === 'parch') { readForm(); var p = fm.items[i]; if (p) { if (p.hidden) delete p.hidden; else p.hidden = true; } return paint(); }
  if (a === 'pup') { readForm(); var q = fm.items[i]; fm.items[i] = fm.items[i - 1]; fm.items[i - 1] = q; return paint(); }
  if (a === 'prm') { readForm(); var pp = fm.items[fm.edit]; if (pp) { pp.photos.splice(i, 1); arr(pp.stages).splice(i, 1); } return paint(); }
}
D.addEventListener('change', function(ev){ var t = ev.target; if (!t || !t.getAttribute || !ST.open) return; if (t.getAttribute('data-sfile') != null) secFile(t); else if (t.getAttribute('data-pfile') != null) projFiles(t); });

/* ── paint ── */
var CSS = '#gc-web-sheet{position:fixed;inset:0;z-index:100060;background:rgba(17,24,39,.45);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,-apple-system,Segoe UI,Arial,sans-serif}' +
  '#gc-web-sheet .wp{background:#fff;color:#1f2937;width:100%;max-width:820px;max-height:92vh;overflow-y:auto;border-radius:16px 16px 0 0;padding:16px;box-sizing:border-box;-webkit-overflow-scrolling:touch}' +
  '@media(min-width:840px){#gc-web-sheet{align-items:center}#gc-web-sheet .wp{border-radius:16px;max-height:88vh}}' +
  '#gc-web-sheet h3{margin:0;font-size:17px}#gc-web-sheet h4{margin:14px 0 6px;font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:#6b7280}' +
  '#gc-web-sheet .wt{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin:0 0 8px}' +
  '#gc-web-sheet .wx{background:#f3f4f6;border:none;border-radius:18px;width:36px;height:36px;font-size:16px;cursor:pointer;flex:none}' +
  '#gc-web-sheet .wm{font-size:12px;color:#6b7280}' +
  '#gc-web-sheet input,#gc-web-sheet textarea{width:100%;box-sizing:border-box;font:inherit;font-size:15px;padding:9px 11px;border:1px solid #d1d5db;border-radius:10px;background:#fff;color:#1f2937}' +
  '#gc-web-sheet textarea{min-height:72px;resize:vertical}#gc-web-sheet label{display:flex;justify-content:space-between;font-size:12px;font-weight:700;color:#4b5563;margin:10px 0 4px}' +
  '#gc-web-sheet .cnt{font-weight:600;color:#6b7280}#gc-web-sheet .cnt.over{color:#b91c1c}' +
  '#gc-web-sheet .pr{display:grid;grid-template-columns:1fr 1.6fr auto;gap:6px;margin:0 0 6px;align-items:start}@media(max-width:560px){#gc-web-sheet .pr{grid-template-columns:1fr auto}#gc-web-sheet .pr textarea{grid-column:1/2}}' +
  '#gc-web-sheet .row{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}' +
  '#gc-web-sheet .wl{display:flex;align-items:center;gap:8px;border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin:0 0 6px;cursor:pointer;background:#fff;width:100%;text-align:left;font:inherit;color:#1f2937}' +
  '#gc-web-sheet .wl:hover{border-color:#0f766e}#gc-web-sheet .wl b{flex:1;font-size:14px}#gc-web-sheet .tag{font-size:11px;font-weight:700;border-radius:999px;padding:2px 8px;background:#fef3c7;color:#92400e}#gc-web-sheet .tag.l{background:#ecfdf5;color:#065f46}' +
  '#gc-web-sheet .wg{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:0 8px}' +
  '#gc-web-sheet .msg{font-size:13px;border-radius:8px;padding:8px 10px;margin:8px 0;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0}#gc-web-sheet .msg.bad{background:#fef2f2;color:#991b1b;border-color:#fecaca}' +
  '.wb{background:#0f766e;color:#fff;border:none;border-radius:10px;padding:10px 14px;font:700 14px Inter,-apple-system,Segoe UI,Arial,sans-serif;cursor:pointer;min-height:40px}.wb.o{background:#fff;color:#0f766e;border:1px solid #99d5cf}.wb.r{background:#fff;color:#b91c1c;border:1px solid #fecaca}.wb:disabled{opacity:.5;cursor:default}' +
  '.web-card{background:#fff;border:1px solid #cfe8e4;border-left:4px solid #0f766e;border-radius:12px;padding:14px 16px;margin:0 0 14px;color:#1f2937}.web-card h2{font-size:16px;margin:0 0 4px;color:#134e4a}.web-card .wm{font-size:12px;color:#6b7280;margin:0 0 10px}';
function css(){ if (D.getElementById('gc-web-css')) return; var c = D.createElement('style'); c.id = 'gc-web-css'; c.textContent = CSS; (D.head || D.documentElement).appendChild(c); }
function sheet(){ var el = D.getElementById('gc-web-sheet'); if (!el) { el = D.createElement('div'); el.id = 'gc-web-sheet'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Website pages'); D.body.appendChild(el); } return el; }
function say(m, bad){ ST.msg = m; ST.bad = !!bad; paint(); }
function when(iso){ try { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }
function counter(v, f){ var n = s(v).length; return f.max ? '<span class="cnt' + (n > (f.good || f.max) ? ' over' : '') + '">' + n + ' / ' + (f.good || f.max) + '</span>' : ''; }
function listHtml(){
  var d = ST.data, h = '';
  if (!d) return '<div class="wm">' + (ST.busy ? 'Loading the website pages…' : '') + '</div>';
  var lv = d.live || {}, names = draftNames();
  h += '<div class="wm">' + (lv.version ? 'Last push: ' + esc(when(lv.at)) + (lv.by ? ' by ' + esc(lv.by) : '') + (lv.isLive ? ' · ✅ live' : ' · ⏳ rebuilding') : 'No pushes from the CRM yet — the pages show their original words.') + '</div>';
  h += '<div class="row">' + (names.length ? '<button class="wb" data-web="push"' + (ST.busy ? ' disabled' : '') + '>' + (canPush() ? '🚀 Push live (' + names.length + ')' : '📨 Ask an admin to push (' + names.length + ')') + '</button>' : '') +
    (lv.version && !lv.isLive ? '<button class="wb o" data-web="check">Is it live yet?</button>' : '') +
    (canPush() && arr(d.history).some(function(x){ return !x.undone && !x.isUndo; }) ? '<button class="wb r" data-web="undo">↩ Undo last push</button>' : '') + '</div>';
  if (names.length) h += '<div class="wm">Saved, not live yet: ' + esc(names.join(', ')) + '</div>';
  if (d.setup && !d.setup.buildHook) h += '<div class="msg bad">Service and town pages can be saved, but pushing them needs the website’s build hook — it is on your setup list.</div>';
  var row = function(slug, label, tag, url){ return '<button class="wl" data-web="page" data-slug="' + esc(slug) + '"><b>' + esc(label) + '</b>' + tag + (url ? '<a class="wm" href="' + esc(url) + '" target="_blank" rel="noopener" data-web="ext">open ↗</a>' : '') + '</button>'; };
  var tagOf = function(p){ return p.draft ? '<span class="tag">Draft saved</span>' : p.live ? '<span class="tag l">Edited</span>' : ''; };
  h += '<h4>Home page</h4>' + row('home', 'Home page — top of the page', d.home && d.home.draft ? '<span class="tag">Draft saved</span>' : '', d.site + '/');
  h += '<h4>Job photos</h4>' + row('_work', '📸 Job photos — by kind of work (photos and before / afters)', d.work && d.work.draft ? '<span class="tag">Draft saved</span>' : '', d.site + '/our-work');
  h += '<h4>Recent projects</h4>' + row('_projects', '🏗 Recent projects — start to finish (Our Projects page)', d.projects && d.projects.draft ? '<span class="tag">Draft saved</span>' : '', d.site + '/projects');
  var sch = (d.sections && d.sections.schema) || {}, sdr = (d.sections && d.sections.draft) || {};
  var NAO = ['articles', 'alerts', 'offers', 'holidays'].filter(function(n){ return sch[n]; });
  if (NAO.length) h += '<h4>News, alerts, offers and holidays</h4>' + NAO.map(function(n){ return row('sec:' + n, sch[n].l, sdr[n] !== undefined ? '<span class="tag">Draft saved</span>' : '', ''); }).join('');
  h += '<h4>Home page sections</h4><div class="wg">' + Object.keys(sch).filter(function(n){ return NAO.indexOf(n) < 0; }).map(function(n){ return row('sec:' + n, sch[n].l, sdr[n] !== undefined ? '<span class="tag">Draft saved</span>' : '', ''); }).join('') + '</div>';
  h += '<h4>Services</h4><div class="wg">' + arr(d.pages).filter(function(p){ return p.kind === 'service'; }).map(function(p){ return row(p.slug, p.label, tagOf(p), p.url); }).join('') + '</div>';
  h += '<h4>Towns and areas</h4><div class="wg">' + arr(d.pages).filter(function(p){ return p.kind === 'town'; }).map(function(p){ return row(p.slug, p.label, tagOf(p), p.url); }).join('') + '</div>';
  h += '<div class="wm" style="margin-top:10px">The Facts &amp; FAQ page and the AI summary rebuild from these pages by themselves.</div>';
  return h;
}
function pairsHtml(k, f, rows){
  return '<label>' + esc(f.l) + '<span class="cnt">' + rows.length + ' / ' + f.max + '</span></label>' + rows.map(function(r, i){
    return '<div class="pr"><input data-wf="' + k + '" data-r="' + i + '" data-c="0" value="' + esc(r[0]) + '" aria-label="' + esc(f.a) + ' ' + (i + 1) + '" placeholder="' + esc(f.a) + '">' +
      '<textarea data-wf="' + k + '" data-r="' + i + '" data-c="1" aria-label="' + esc(f.b) + ' ' + (i + 1) + '" placeholder="' + esc(f.b) + '">' + esc(r[1]) + '</textarea>' +
      '<button class="wx" data-web="rm" data-k="' + k + '" data-r="' + i + '" aria-label="Remove">✕</button></div>';
  }).join('') + (rows.length < f.max ? '<button class="wb o" data-web="add" data-k="' + k + '">＋ Add</button>' : '');
}
function formHtml(){
  var h = '', fm = ST.form || {};
  if (ST.page === 'home') {
    Object.keys(HOMEF).forEach(function(k){ var f = { l: HOMEF[k][0], max: HOMEF[k][1] }, v = s(fm.hero[k]);
      h += '<label>' + esc(f.l) + counter(v, f) + '</label>' + (k === 'desc' ? '<textarea data-wf="' + k + '">' + esc(v) + '</textarea>' : '<input data-wf="' + k + '" value="' + esc(v) + '">'); });
    h += '<label>Numbers row</label>' + arr(fm.stats).map(function(x, i){ return '<div class="pr"><input data-wf="stat" data-r="' + i + '" data-c="num" value="' + esc(x.num) + '" aria-label="Number ' + (i + 1) + '"><input data-wf="stat" data-r="' + i + '" data-c="label" value="' + esc(x.label) + '" aria-label="Label ' + (i + 1) + '"><button class="wx" data-web="rm" data-k="stats" data-r="' + i + '" aria-label="Remove">✕</button></div>'; }).join('') +
      (arr(fm.stats).length < 6 ? '<button class="wb o" data-web="add" data-k="stats">＋ Add</button>' : '');
    h += '<div class="wm" style="margin-top:8px">Home page words show on the site as soon as they are pushed. Only real numbers — never a made-up count or rating.</div>';
    return h;
  }
  if (ST.page === '_work') return workHtml();
  if (ST.page === '_projects') return projHtml();
  if (isSec(ST.page)) return secHtml();
  var p = pageOf(ST.page);
  Object.keys(fm).forEach(function(k){ var f = F[k];
    if (f.kind === 'pairs') { h += pairsHtml(k, f, fm[k]); return; }
    h += '<label>' + esc(f.l) + counter(fm[k], f) + '</label>' + (f.kind === 'text' ? '<textarea data-wf="' + k + '">' + esc(fm[k]) + '</textarea>' : '<input data-wf="' + k + '" value="' + esc(fm[k]) + '">');
  });
  h += '<div class="wm" style="margin-top:8px">Keep every sentence true: no prices, no customer names, no review counts unless they are real. Google shows about 60 characters of the title and 160 of the description.</div>';
  return h;
}
function paint(){
  if (!ST.open) return;
  var el = sheet(), p = ST.page === 'home' ? { label: 'Home page' } : ST.page === '_work' ? { label: 'Job photos', draft: !!(ST.data && ST.data.work && ST.data.work.draft) } : ST.page === '_projects' ? { label: 'Recent projects', draft: !!(ST.data && ST.data.projects && ST.data.projects.draft) } : isSec(ST.page) ? { label: (secDef(secName(ST.page)) || {}).l || 'Section', draft: secDraft(secName(ST.page)) !== undefined } : pageOf(ST.page);
  var h = '<div class="wp"><div class="wt"><div><h3>🌐 Website' + (ST.page && p ? ' — ' + esc(p.label) : ' pages') + '</h3><div class="wm">' +
    (ST.page ? (ST.page === '_work' || ST.page === '_projects' || isSec(ST.page) ? 'Change it, Save draft, then push live.' : 'Change the words, Save draft, 👁 Preview, then push live.') : 'grayco-cs.com — pick a page to change its words.') + '</div></div><button class="wx" data-web="close" aria-label="Close">✕</button></div>';
  if (ST.msg) h += '<div class="msg' + (ST.bad ? ' bad' : '') + '" role="status">' + esc(ST.msg) + '</div>';
  if (ST.page && ST.form) {
    var hasDraft = ST.page === 'home' ? !!(ST.data.home && ST.data.home.draft) : !!(p && p.draft);
    h += formHtml() + '<div class="row"><button class="wb" data-web="save"' + (ST.busy ? ' disabled' : '') + '>💾 Save draft</button>' + (ST.page === '_work' || ST.page === '_projects' || isSec(ST.page) ? '' : '<button class="wb o" data-web="preview"' + (ST.busy ? ' disabled' : '') + '>👁 Preview</button>') +
      (hasDraft ? '<button class="wb r" data-web="discard"' + (ST.busy ? ' disabled' : '') + '>Discard draft</button>' : '') + '<button class="wb o" data-web="back">← All pages</button>' + (draftNames().length ? '<button class="wb" data-web="push"' + (ST.busy ? ' disabled' : '') + '>' + (canPush() ? '🚀 Push live (' + draftNames().length + ')' : '📨 Ask an admin to push (' + draftNames().length + ')') + '</button>' : '') + '</div>';
  } else h += listHtml();
  el.innerHTML = h + '</div>';
}
function openSheet(){ if (!can()) return; css(); ST.open = true; ST.page = ''; ST.msg = ''; paint(); load(); }
function close(){ var el = D.getElementById('gc-web-sheet'); if (el) el.remove(); ST.open = false; ST.page = ''; ST.form = null; ST.msg = ''; ST.undoArm = false; }

/* ── the card on 📣 Marketing home ── */
function cardHtml(){
  if (!can()) return '';
  return '<!--gweb--><div class="web-card" data-web-card><h2>🌐 Website pages</h2><div class="wm">Change the words on grayco-cs.com — service pages, town pages and the top of the home page. Save, preview, then push live.</div>' +
    '<button type="button" class="wb" data-web="open">Edit website pages</button></div><!--/gweb-->';
}
function wrapHome(){
  var V = X && X.VIEWS; if (!V || typeof V.home !== 'function' || V.home.__gweb) return false;
  var f = V.home;
  var w = function(){
    var h = String(f.apply(this, arguments) || '').replace(/<!--gweb-->[\s\S]*?<!--\/gweb-->/g, '');
    var c = ''; try { c = cardHtml(); } catch (e) { warn(e); }
    if (!c) return h;
    css();
    var at = -1, k = ['<!--/gmb-->', '<!--/mko-->', '<!--/gql-->'];
    for (var i = 0; i < k.length && at < 0; i++) { var j = h.lastIndexOf(k[i]); if (j >= 0) at = j + k[i].length; }
    return at >= 0 ? h.slice(0, at) + c + h.slice(at) : c + h;
  };
  Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} });
  w.__gweb = true; V.home = w;
  try { if (X.UI && X.UI.root && X.UI.root.isConnected && X.UI.sec === 'home' && X.redrawSoon) X.redrawSoon(); } catch (e) {}
  return true;
}

D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-web]') : null; if (!b) return;
  var a = b.getAttribute('data-web');
  if (a === 'ext') return;   /* "open ↗" link: let it open */
  ev.preventDefault(); ev.stopPropagation();
  try {
    if (a === 'open') return openSheet();
    if (!ST.open) return;
    if (a === 'close') return close();
    if (a !== 'undo') ST.undoArm = false;
    if (a === 'page') { ST.page = b.getAttribute('data-slug'); ST.msg = ''; startForm(ST.page); paint(); var sh = D.querySelector('#gc-web-sheet .wp'); if (sh) sh.scrollTop = 0; return; }
    if (a === 'back') { ST.page = ''; ST.form = null; ST.msg = ''; return paint(); }
    if (a === 'wcat') { readForm(); ST.form.cat = b.getAttribute('data-cat'); ST.form.adding = null; return paint(); }
    if (a === 'wadd') { readForm(); ST.form.adding = { kind: b.getAttribute('data-kind'), photos: [], title: '', note: '' }; return paint(); }
    if (a === 'wcancel') { ST.form.adding = null; return paint(); }
    if (a === 'wok') return workAdd();
    if (/^(ssug|sadd|srm|sup|pnew|pedit|pdone|parch|pup|prm)$/.test(a)) return webAct(a, b);
    if (a === 'warch') { readForm(); var wi = ST.form.items.filter(function(x){ return x.id === b.getAttribute('data-id'); })[0]; if (wi) { if (wi.archived) delete wi.archived; else wi.archived = true; } return paint(); }
    if (a === 'add') { readForm(); var k = b.getAttribute('data-k'); if (k === 'stats') ST.form.stats.push({ num: '', label: '' }); else ST.form[k].push(['', '']); return paint(); }
    if (a === 'rm') { readForm(); var k2 = b.getAttribute('data-k'), r = +b.getAttribute('data-r'); (k2 === 'stats' ? ST.form.stats : ST.form[k2]).splice(r, 1); return paint(); }
    if (ST.busy) return;
    if (a === 'save') return save();
    if (a === 'preview') return preview();
    if (a === 'discard') return discard();
    if (a === 'push') return push();
    if (a === 'undo') return undo();
    if (a === 'check') return load();
  } catch (e) { warn(e); }
}, true);
D.addEventListener('input', function(ev){
  var t = ev.target; if (!t || !t.getAttribute || !ST.open) return;
  var k = t.getAttribute('data-wf'); if (!k || t.getAttribute('data-r') != null) return;
  var f = F[k] || (HOMEF[k] ? { max: HOMEF[k][1] } : null); if (!f || !f.max) return;
  var lab = t.previousElementSibling, c = lab && lab.querySelector('.cnt'); if (!c) return;
  var n = t.value.length, lim = f.good || f.max; c.textContent = n + ' / ' + lim; c.className = 'cnt' + (n > lim ? ' over' : '');
});
D.addEventListener('keydown', function(ev){ if (ev.key === 'Escape' && ST.open) close(); });

function boot(){ X = W._gcMktExt; if (!X || !X.VIEWS || !X.VIEWS.home) { if (tries++ < 240) nST(boot, 500); return; } wrapHome(); }
W._gcWebEdit = { state: function(){ return { open: ST.open, page: ST.page, can: can(), push: canPush(), drafts: draftNames() }; }, open: openSheet };
boot();
})();
