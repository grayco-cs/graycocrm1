/* __GC_PATCH_ESTANY__ — 📐 NEW ESTIMATE FROM ANYTHING (owner 12/14, GrayCo Field 🏠 Home on an iPhone).   (tools/patch_ESTANY.py)
   "This send estimate button I don't need we already have make estimate button. That make estimate button should also accept any form
   of estimate and be able to create our own template from that. Whether that's a text a screenshot a basic phone notes. As long as it
   has info in it it should read and make estimate in our template simply from attaching document"
   • WHERE: the top of the phone's 📐 New estimate form (patch QUICKEST — GrayCo's own estimate and proposal paper). One box: paste or
     type (phone notes, a text message, their estimate's words) and / or 📎 attach (a screenshot, a photo of a handwritten or another
     company's estimate, a PDF, a Word / Excel file) → 🔎 Read it → the form is filled as a DRAFT in GrayCo's template.
   • THE READERS (reused, no new provider): a Word / Excel / PDF file becomes words on the phone with patch ESTIN's file reader
     (_gcEstin._t.fileText); a picture / a scan goes to the CRM's server reader (netlify/functions/estimate-read.js — the existing AI
     helper _lib/ai.js, as contract-read.js uses); the customer's name / phone / e-mail / address are read with patch FIELDPASTE's
     reader; when the server reader cannot answer, the words are laid out on the phone (one line per line, grouped by the headings or
     the trade words they carry) — a picture then says "type what it says".
   • WHAT IT MAKES: the customer, the job address, the scope lines grouped by trade / room (a section per trade), a quantity and unit
     only when the paper states it. The job / lead / customer it matches (same phone, e-mail, address or name — patch FIELDPASTE's
     matcher) is SUGGESTED: one tap "Use it". Nothing is saved until 💾 Save; nothing is sent to anyone (no new customer contact).
   • PRICES (the owner's standing rules — strict): never invented. Under each line, staff-only (the form, never the paper): ✓ a price
     from the CRM's own price list (the builder's Rate Book × the stated quantity, GrayCo's margin / tax — patch ESTIN's math) or a
     material price the paper itself gives; 🔧 "Sub needed" for a labor line with no known price; ❓ "Needs a price" / 📏 "Quantity not
     given" for the rest — blank and flagged. Their own price on a labor / other line or their total shows as "their number" (staff
     reference only). The trade's price box is NEVER filled by itself: when every line of a trade has a known price, "Use $X" fills it
     on one tap.
   • ⭐ SAVE AS A TEMPLATE: the draft's trades and lines (quantities become "__" blanks, never a price) become one of the 📐 templates
     (patch QUICKEST's own list, gc_kv "gc_quickest_tpls") — the people who may edit templates there (owners / admins, by role).
   No pop-up dialogs, no timers, one server call per 🔎 Read it. API: window._gcEstAny = { read(o), local(text), apply(read), price(line),
   matches(read), tag(), secTag(), top(), saveTpl(name), state() } */
(function(){
'use strict';
if (window.__GC_PATCH_ESTANY__) return; window.__GC_PATCH_ESTANY__ = true;
var W = window, D = document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(n){ return Math.round(num(n) * 100) / 100; }
function money(n){ return '$' + r2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC ESTANY]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
function Q(){ return W._gcQuickEst || null; }
var FN = '/.netlify/functions/estimate-read';
var S = { st: null, text: '', file: null, busy: false, open: null, reads: 0, last: null, tplName: null, msg: '' };

/* ── the people / lists ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meName(){ var m = myEmail(), u = m ? arr(C().users).filter(function(x){ return low(x.email) === m; })[0] : null; return u ? s(u.name) : m; }
function proj(pid){ pid = s(pid); return pid ? arr(C().projects).filter(function(p){ return s(p.id) === pid; })[0] || null : null; }
function leadById(id){ id = s(id); return id ? arr(C().leads).filter(function(l){ return s(l.id) === id; })[0] || null : null; }
function canTpl(){ try { return !!(Q() && Q().canEditTpl && Q().canEditTpl()); } catch (e) { return false; } }

/* ═══ 1. the phone's own layout of the words (when the server reader cannot answer) ═══ */
var TRADES = [['Roofing', /\b(roof|roofing|shingles?|underlayment|drip edge|ridge|flashing|decking|re-?roof|tear ?off)\b/i], ['Gutters', /\bgutters?|downspouts?\b/i],
  ['Siding', /\bsiding|soffit|fascia\b/i], ['Windows / doors', /\bwindows?|doors?\b/i], ['Drywall', /\b(drywall|sheetrock|sheet rock|tape and (float|mud)|texture)\b/i],
  ['Painting', /\b(paint|painting|prime|primer|stain)\b/i], ['Flooring', /\b(floor|flooring|lvp|laminate|carpet|hardwood|tile floor)\b/i], ['Tile', /\b(tile|backsplash|grout)\b/i],
  ['Cabinets / counters', /\b(cabinets?|counter ?tops?|granite|quartz|vanity)\b/i], ['Plumbing', /\b(plumb|toilet|faucet|sink|shower valve|water heater|drain|pipe)\b/i],
  ['Electrical', /\b(electric|outlet|switch|light fixture|wiring|breaker|panel|fan)\b/i], ['HVAC', /\b(hvac|duct|furnace|a\/?c unit|air handler)\b/i],
  ['Framing / carpentry', /\b(fram|stud|joist|trim|baseboard|carpentr|deck)\b/i], ['Demolition', /\b(demo|demolition|haul|dumpster|debris)\b/i],
  ['Mitigation', /\b(dry ?out|dehu|air movers?|extraction|mitigation|antimicrobial)\b/i]];
var ROOM_RX = /^(kitchen|master bath(room)?|bath(room)?|half bath|guest bath|bedroom|master bedroom|living room|family room|dining room|den|laundry|garage|basement|attic|hall(way)?|office|exterior|interior|porch|patio|deck|roof|whole house)\b/i;
function tradeOf(t){ for (var i = 0; i < TRADES.length; i++) if (TRADES[i][1].test(t)) return TRADES[i][0]; return ''; }
var LABOR_RX = /\b(labor|install|installation|patch|tear ?off|remove|removal|demo|haul|hang|tape|float|finish|paint(ing)?|prime|frame|framing|clean ?up|repair|replace|set|lay|grout|caulk|build|trim out|dry ?out|extract)\b/i;
var MAT_RX = /\b(materials?|shingles?|underlayment|sheets?|bundles?|rolls?|gal(lons?)?|boxes|bags?|tubes?|lumber|plywood|osb|nails|screws|boots?|vents?|drip edge|flashing|cabinets?|fixtures?|tiles?|lvp|carpet|pad|paint \(|supplies)\b/i;
function kindOf(t){ if (/\blabor\b/i.test(t)) return 'labor'; if (/\bmaterials?\b/i.test(t)) return 'material'; if (LABOR_RX.test(t)) return 'labor'; if (MAT_RX.test(t)) return 'material'; return 'other'; }
var UNIT = [[/^(squares?|sq\.?|sqs)$/i, 'SQ'], [/^(sf|sq\.? ?ft\.?|square feet|sqft)$/i, 'SF'], [/^(lf|ln\.? ?ft\.?|linear feet|lin\.? ?ft\.?|ft|feet)$/i, 'LF'], [/^(ea|each|pcs?|pieces?|units?)$/i, 'EA'],
  [/^sheets?$/i, 'sheets'], [/^bundles?$/i, 'bundles'], [/^rolls?$/i, 'rolls'], [/^gal(lons?)?$/i, 'gal'], [/^(hrs?|hours?)$/i, 'hrs'], [/^days?$/i, 'days'], [/^rooms?$/i, 'rooms'], [/^doors?$/i, 'doors'], [/^windows?$/i, 'windows'], [/^(boxes|bags?|tubes?)$/i, 'ea'], [/^(cy|yards?|cu\.? ?yd)$/i, 'CY']];
function unitOf(u){ for (var i = 0; i < UNIT.length; i++) if (UNIT[i][0].test(s(u))) return UNIT[i][1]; return s(u); }
var QTY_RX = /(\d+(?:\.\d+)?)\s*(squares?|sqs|sq\.?(?: ?ft\.?)?|sf|sqft|square feet|lf|ln\.? ?ft\.?|lin\.? ?ft\.?|linear feet|ft|feet|ea|each|pcs?|pieces?|units?|sheets?|bundles?|rolls?|gal(?:lons?)?|hrs?|hours?|days?|rooms?|doors?|windows?|boxes|bags?|tubes?|cy|cu\.? ?yd|yards?)\b\.?/i;
var PRICE_RX = /\$\s?(\d[\d,]*(?:\.\d{1,2})?)(\s*(?:\/|per\b|a\b)\s*(squares?|sq|sf|lf|ft|ea|each|sheet|bundle|roll|gal|hr|hour|day|room|door|window|unit))?/i;
function parseLine(L){
  var t = s(L); if (!/[a-z]/i.test(t)) return null;
  var price = null, per = '', pm = PRICE_RX.exec(t);
  if (pm) { price = r2(pm[1]); per = pm[2] ? 'unit' : 'line'; t = s(t.replace(pm[0], ' ')); }
  var qty = null, unit = '', qm = QTY_RX.exec(t);
  if (qm) { qty = r2(qm[1]); unit = unitOf(qm[2]); }
  else { var lead = /^(\d{1,3})\s+(?=[a-z])/i.exec(t); if (lead && !/^\d{1,3}\s+(st|nd|rd|th|coats?|layers?|story|stories|floor)\b/i.test(t)) { qty = r2(lead[1]); unit = 'EA'; } }
  if (per === 'unit' && qty == null) per = 'line';
  t = t.replace(/\s{2,}/g, ' ').replace(/[\s,;:@–—-]+$/, '').replace(/^[\s,;:@–—-]+/, '');
  if (!/[a-z]/i.test(t)) return null;
  return { desc: t.slice(0, 240), qty: qty && qty > 0 ? qty : null, unit: qty ? unit : '', kind: kindOf(t), price: price && price > 0 ? price : null, per: price ? per : '' };
}
function local(text){
  var T = String(text == null ? '' : text).replace(/\r/g, ''), FP = W._gcFieldPaste, c = {};
  try { c = FP && FP.read ? FP.read(T) || {} : {}; } catch (e) { c = {}; }
  if (c.name && (tradeOf(c.name) || ROOM_RX.test(c.name) || /:$/.test(c.name))) c.name = '';
  var dig = s(c.phone).replace(/\D/g, ''), secs = [], cur = null, heads = false, exc = [], inExc = false, stop = false, total = null;
  var bySec = function(name, auto){ var x = secs.filter(function(q){ return q.trade === name && !!q.auto === !!auto; })[0]; if (!x) { x = { trade: name, room: '', lines: [], auto: !!auto }; secs.push(x); } return x; };
  T.split('\n').forEach(function(raw){
    var L = s(raw).replace(/^(?:[-*•·▪◦‣–]|\d{1,2}[.)](?=\s))\s*/, '').trim(); if (!L) return;
    if (dig.length >= 10 && L.replace(/\D/g, '').indexOf(dig) >= 0 && L.replace(/[\d\s().+-]/g, '').length < 14) return;
    if (c.email && low(L).indexOf(low(c.email)) >= 0 && L.length < c.email.length + 14) return;
    if (c.address && low(L).replace(/[,.\s]+/g, ' ').indexOf(low(c.address).replace(/[,.\s]+/g, ' ').slice(0, 18)) >= 0 && L.length < c.address.length + 20) return;
    if (/^(name|customer|client|homeowner|owner|contact|phone|cell|mobile|tel|e-?mail|address|job address|property|location|date)\s*[:\-–]/i.test(L)) return;
    if (c.name && low(L).replace(/[^a-z ]/g, '') === low(c.name).replace(/[^a-z ]/g, '')) return;
    if (/^(hi|hey|hello|good (morning|afternoon|evening)|thanks|thank you|regards|sincerely|sent from|call me|text me|let me know)\b/i.test(L)) return;
    if (/^(notes|terms( (and|&) conditions)?|payment (terms|schedule)|acceptance|signatures?)\s*:?$/i.test(L)) { inExc = false; stop = true; return; }
    var ex = /^(?:project\s+)?(exclusions?|not included|excludes?|excluded)\b\s*[:\-–]?\s*(.*)$/i.exec(L);
    if (ex) { stop = false; inExc = true; if (s(ex[2])) exc.push(s(ex[2])); return; }
    if (/\b(grand\s+)?total\b/i.test(L) && PRICE_RX.test(L)) { total = r2(PRICE_RX.exec(L)[1]); return; }
    if (stop) return;
    var hd = /^([A-Za-z][A-Za-z &\/'-]{1,38}):\s*$/.exec(L) || (!/\d/.test(L) && L.split(/\s+/).length <= 3 && (ROOM_RX.test(L) || (tradeOf(L) && !LABOR_RX.test(L) && !MAT_RX.test(L))) ? [L, L.replace(/:$/, '')] : null);
    if (hd) { inExc = false; heads = true; cur = bySec(s(hd[1]).replace(/\b[a-z]/g, function(x){ return x.toUpperCase(); }), false); if (ROOM_RX.test(cur.trade)) cur.room = cur.trade; return; }
    if (inExc) { exc.push(L); return; }
    var it = parseLine(L); if (!it) return;
    if (!heads) cur = bySec(tradeOf(it.desc) || 'Scope of work', true); else if (!cur) cur = bySec('Scope of work', false);
    cur.lines.push(it);
  });
  secs = secs.filter(function(x){ return x.lines.length; }).map(function(x){ return { trade: x.trade, room: x.room, lines: x.lines }; });
  return { state: secs.length ? 'ok' : 'none', reader: 'phone', customer: { name: s(c.name), phone: s(c.phone), email: s(c.email) }, address: s(c.address), project: '', sections: secs,
    exclusions: exc, theirTotal: total, sourceText: T.slice(0, 6000), type: s(c.type), why: secs.length ? '' : 'No scope lines were found in the words.' };
}

/* ═══ 2. reading: words / a file / a picture ═══ */
function b64(buf){ var b = new Uint8Array(buf), bin = ''; for (var i = 0; i < b.length; i += 8192) bin += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(bin); }
function isPic(f){ return /^image\//i.test(s(f && f.type)) || /\.(jpe?g|png|heic|heif|webp|gif)$/i.test(s(f && f.name)); }
/* a picture → a JPEG no wider / taller than 1600 px (an iPhone photo is 3–5 MB; the reader needs far less) */
function shrink(file){
  return new Promise(function(res){
    var url = ''; try { url = URL.createObjectURL(file); } catch (e) { res(null); return; }
    var im = new Image();
    im.onload = function(){ try { var k = Math.min(1, 1600 / Math.max(im.naturalWidth || 1, im.naturalHeight || 1)), cv = D.createElement('canvas'); cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
      var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height); var d = cv.toDataURL('image/jpeg', 0.85); res({ media: 'image/jpeg', data: d.slice(d.indexOf(',') + 1) }); } catch (e) { res(null); } try { URL.revokeObjectURL(url); } catch (e) {} };
    im.onerror = function(){ try { URL.revokeObjectURL(url); } catch (e) {} file.arrayBuffer().then(function(buf){ res(buf.byteLength < 4 * 1048576 ? { media: /png/i.test(file.type) ? 'image/png' : 'image/jpeg', data: b64(buf) } : null); }, function(){ res(null); }); };
    im.src = url;
  });
}
function fileWords(file){
  var E = W._gcEstin && W._gcEstin._t && W._gcEstin._t.fileText;
  var pdf = /\.pdf$/i.test(s(file.name)) || /pdf/i.test(s(file.type));
  var plain = function(){ return file.text ? file.text().then(function(t){ return { text: t }; }) : Promise.resolve({ text: '' }); };
  var p = typeof E === 'function' && !/\.(txt|csv)$/i.test(s(file.name)) ? Promise.resolve(E(file)).catch(function(){ return { text: '' }; }) : plain();
  return p.then(function(r){
    r = r || {}; var t = s(r.text);
    if (!t && pdf) return file.arrayBuffer().then(function(buf){ return buf.byteLength <= 4 * 1048576 ? { text: '', pdf: b64(buf) } : { text: '', error: 'This PDF is too big to read on a phone — take a screenshot of its pages instead.' }; });
    return { text: t, error: s(r.error) };
  });
}
function ask(body){
  return Promise.resolve().then(function(){ return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' }); })
    .then(function(r){ return r && r.json ? r.json().catch(function(){ return null; }) : null; }, function(){ return null; })
    .then(function(j){ return j && j.ok && j.read ? j.read : { state: 'err', why: s(j && j.error) || 'the CRM\'s reader did not answer' }; });
}
/* o: { text, file } → a read (the server's when it answers, else the phone's layout of the words) */
function read(o){
  o = o || {}; var typed = s(o.text), file = o.file || null;
  var words = file && !isPic(file) ? fileWords(file) : Promise.resolve({ text: '' });
  var pic = file && isPic(file) ? shrink(file) : Promise.resolve(null);
  return Promise.all([words, pic]).then(function(v){
    var fw = v[0] || {}, img = v[1], text = [typed, s(fw.text)].filter(Boolean).join('\n\n');
    if (file && isPic(file) && !img) return { state: 'none', why: 'That picture could not be opened on this phone — try a screenshot.' };
    if (fw.error && !text) return { state: 'none', why: fw.error };
    if (!text && !img && !fw.pdf) return { state: 'none', why: 'Paste or type the words, or attach a screenshot, a photo or a file first.' };
    var body = { text: text, name: s(file && file.name) }; if (img) body.image = img; if (fw.pdf) body.pdf = { data: fw.pdf };
    return ask(body).then(function(r){
      if (r) r.words = text;
      var lc = text ? local(text) : null;
      if (r && r.state === 'ok') {
        r.reader = 'server';
        if (lc) { ['name', 'phone', 'email'].forEach(function(k){ if (!s(r.customer && r.customer[k]) && s(lc.customer[k])) { r.customer = r.customer || {}; r.customer[k] = lc.customer[k]; } }); if (!s(r.address) && lc.address) r.address = lc.address; }
        return r;
      }
      if (lc && lc.state === 'ok') { lc.words = text; lc.serverWhy = s(r && r.why); return lc; }
      if (img || fw.pdf) return { state: 'none', why: (r && r.state === 'nokey' ? 'The CRM\'s picture reader is not set up yet' : 'The picture could not be read' + (r && r.why ? ' (' + r.why + ')' : '')) + ' — type what it says in the box and tap 🔎 Read it again.' };
      return lc || { state: 'none', why: 'No scope lines were found.' };
    });
  });
}

/* ═══ 3. prices: only the CRM's own price list or the paper's own material prices ═══ */
function rateBook(){ var r = []; ['__est__gc_rates_v3', 'gc_rates_v3'].some(function(k){ try { var v = JSON.parse(localStorage.getItem(k) || 'null'); if (Array.isArray(v) && v.length) { r = v; return true; } } catch (e) {} return false; }); return arr(r); }
function settings(){ var d = { tax: 9.75, marginPct: 30 }; try { var x = JSON.parse(localStorage.getItem('__est__gc_settings_v1') || localStorage.getItem('gc_settings_v1') || 'null'); if (x && typeof x === 'object') return Object.assign(d, x); } catch (e) {} return d; }
var STOP = { the: 1, and: 1, of: 1, for: 1, to: 1, a: 1, an: 1, on: 1, in: 1, at: 1, with: 1, new: 1, per: 1, all: 1, existing: 1 };
function words(t){ return low(t).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(function(w){ return w.length > 1 && !STOP[w]; }).map(function(w){ return w.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1'); }); }
function rateFor(line){
  var lw = words(line.desc); if (!lw.length) return null;
  var best = null;
  rateBook().forEach(function(r){
    var rw = words(r.desc || r.name); if (!rw.length || !(num(r.cost) > 0)) return;
    var all = rw.every(function(w){ return lw.indexOf(w) >= 0; }); if (!all || (rw.length < 2 && rw[0].length < 6)) return;
    if (line.unit && s(r.unit) && unitOf(r.unit) !== unitOf(line.unit)) return;
    var rt = low(r.type); if (line.kind === 'labor' && rt && !/labor|sub/.test(rt)) return; if (line.kind === 'material' && rt && rt !== 'material') return;   /* a material price never stands for a labor line (and back) */
    if (!best || rw.length > best.n) best = { r: r, n: rw.length };
  });
  return best ? best.r : null;
}
function jobType(st){ var p = st && proj(st.pid), l = st && leadById(st.leadId); return s(p && (p.type || p.jobType)) || s(l && l.type) || s(S.last && S.last.type) || 'Residential'; }
/* one line → what is known about its price (staff only) */
function price(line, st){
  var x = { k: line.kind || 'other', q: line.qty || null, u: line.unit || '', amt: null, src: '', need: '', their: null, rate: '' };
  if (x.k === 'material' && line.price) { x.amt = r2(line.per === 'unit' && line.qty ? line.price * line.qty : line.price); x.src = 'their material price'; return x; }
  var r = rateFor(line);
  if (r) {
    x.rate = s(r.desc || r.name) + ' ' + money(num(r.cost)) + (s(r.unit) ? '/' + s(r.unit) : '');
    if (!line.qty) { x.need = 'qty'; if (line.price) x.their = r2(line.price); return x; }
    var set = settings(), mp = 0; try { mp = W._gcMarginCfg ? num(W._gcMarginCfg.pct(jobType(st))) : num(set.marginPct); } catch (e) { mp = num(set.marginPct); }
    var mult = 1 / (1 - Math.min(90, Math.max(0, mp || 40)) / 100), tax = s(r.type) === 'material' || x.k === 'material' ? 1 + (num(set.tax) || 0) / 100 : 1;
    x.amt = r2(num(r.cost) * line.qty * tax * mult); x.src = 'price list';
    if (line.price) x.their = r2(line.price);
    return x;
  }
  if (line.price) x.their = r2(line.price);
  x.need = x.k === 'labor' ? 'sub' : 'price';
  return x;
}

/* ═══ 4. into GrayCo's estimate (patch QUICKEST's form) ═══ */
function lineWords(l){ var d = s(l.desc); if (l.qty && d.indexOf(String(l.qty)) < 0) d += ' — ' + l.qty + (l.unit ? ' ' + l.unit : ''); return d; }
function secName(sec){ var t = s(sec.trade) || 'Scope of work', r = s(sec.room); return r && low(t).indexOf(low(r)) < 0 ? r + ' — ' + t : t; }
function tradesLine(L){ return L.map(function(x){ return s(x.trade); }).filter(function(t){ return t && !/^scope of work$/i.test(t); }).join(' / '); }
function digits(v){ return s(v).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); }
function matches(rd){
  var out = [], FP = W._gcFieldPaste, c = rd.customer || {};
  try { if (FP && FP.matches) out = arr(FP.matches({ phone: c.phone, email: c.email, address: rd.address })).map(function(m){ return { kind: m.kind, id: s(m.id), name: s(m.name), sub: s(m.sub), why: (m.why || []).slice() }; }); } catch (e) { warn(e); }
  var nm = low(c.name);
  if (nm && nm.length >= 4) {
    arr(C().projects).forEach(function(p){ if (p.deleted === true || p.archived === true || /lost|cancel|dead|complete|closed/i.test(s(p.status))) return; if (low(p.client) === nm && !out.some(function(m){ return m.kind === 'job' && m.id === s(p.id); })) out.push({ kind: 'job', id: s(p.id), name: s(p.name) || s(p.client), sub: [s(p.client), s(p.address), s(p.status)].filter(Boolean).join(' · '), why: ['name'] }); });
    arr(C().leads).forEach(function(l){ if (l.deleted === true || l.archived === true || l.converted || s(l.projectId)) return; if ((low(l.client) === nm || low(l.name) === nm || low(l.contactName) === nm) && !out.some(function(m){ return m.kind === 'lead' && m.id === s(l.id); })) out.push({ kind: 'lead', id: s(l.id), name: s(l.client || l.name), sub: [s(l.address), s(l.stage || l.status)].filter(Boolean).join(' · '), why: ['name'] }); });
  }
  return out.filter(function(m){ return m.kind !== 'customer' || !out.some(function(x){ return x.kind !== 'customer'; }); }).slice(0, 3);
}
/* our own proposal (its letterhead or its own words) — a quote written TO GrayCo is not one */
function ownPaper(words, name){
  var w = s(words); if (/total amount of this proposal is/i.test(w) || /grayco[^\n]{0,40}\bwill furnish\b/i.test(w) || /^grayco\b.*\bproposal/i.test(s(name))) return true;
  var L = w.split('\n').map(s).filter(Boolean).slice(0, 5), i = -1; L.forEach(function(x, k){ if (i < 0 && /\bgrayco (construction|mitigation|environmental)/i.test(x)) i = k; });
  var to = /\b(to|attn|attention|for|customer|client|sold|ship|prepared for|submitted to)\b\s*:?/i; return i >= 0 && !to.test(L[i].split(/grayco/i)[0]) && !(i > 0 && to.test(L[i - 1]));
}
function totalIn(rd){ var w = s(rd.words) || s(rd.sourceText); if (rd.theirTotal > 0) return r2(rd.theirTotal); var T = Q() && Q().totals ? Q().totals(w) : []; return T.length === 1 ? r2(T[0].v) : 0; }
function useTotal(){ var QE = Q(), st = QE && QE.cur ? QE.cur() : null; if (!st || !st.review || !(st.review.theirTotal > 0)) return; st.total = String(st.review.theirTotal); st.review.own = true; st.dirty = true; QE.repaint(); QE.status('One price for the whole job: ' + money(st.review.theirTotal) + ' ✓', 'ok'); }
function apply(rd, src){
  var QE = Q(), st = QE && QE.cur ? QE.cur() : null; if (!st || !rd || rd.state !== 'ok') return false;
  S.last = rd;
  var own = ownPaper(s(rd.words) || s(rd.sourceText), S.file && S.file.name), tot = totalIn(rd), pr = rd.sections.map(function(x){ return own && x.price > 0 ? r2(x.price) : 0; }), prSum = r2(pr.reduce(function(a, b){ return a + b; }, 0));
  if (tot && prSum > tot + 0.01) { pr = pr.map(function(){ return 0; }); prSum = 0; }   /* the trade prices do not fit the total: the total is the price */
  rd.theirTotal = tot || null; st.total = own && tot && !(pr.length && pr.every(Boolean) && Math.abs(prSum - tot) < 0.02) ? String(tot) : ''; if (st.total && pr.length && pr.every(Boolean)) pr = pr.map(function(){ return 0; });
  st.sections = rd.sections.map(function(sec, si){ return { trade: secName(sec), price: pr[si] ? String(pr[si]) : '', own: !!pr[si], lines: sec.lines.map(function(l){ return { t: lineWords(l), v: [], x: price(l, st) }; }) }; });
  st.starter = ''; st.editing = {}; st.overview._scEdited = false; st.overview.scope = tradesLine(st.sections);
  var c = rd.customer || {};
  if (!st.pid && !st.leadId) {
    if (s(c.name)) st.nc = { on: true, name: s(c.name), address: s(rd.address) };
    st.overview.to = s(c.name) || st.overview.to; st.overview.location = s(rd.address) || st.overview.location;
    st.overview.project = s(rd.project) || (s(c.name) ? s(c.name) + (st.overview.scope ? ' — ' + st.overview.scope.split(' / ')[0] : '') : st.overview.project);
  }
  if (rd.exclusions && rd.exclusions.length) st.exc = s(st.exc).split('\n').concat(rd.exclusions).map(s).filter(function(x, i, L){ return x && L.map(low).indexOf(low(x)) === i; }).join('\n');
  var flagged = 0, sub = 0; st.sections.forEach(function(x){ x.lines.forEach(function(l){ if (l.x && l.x.need) { flagged++; if (l.x.need === 'sub') sub++; } }); });
  st.review = { v: 1, at: nowIso(), by: meName(), src: src || 'text', file: s(S.file && S.file.name), reader: rd.reader || 'server', theirTotal: rd.theirTotal || null, own: own,
    customer: { name: s(c.name), phone: s(c.phone), email: s(c.email) }, address: s(rd.address), match: st.pid || st.leadId ? [] : matches(rd), lines: st.sections.reduce(function(a, x){ return a + x.lines.length; }, 0), flagged: flagged, sub: sub };
  st.dirty = true; S.open = false;
  QE.repaint();
  if (own && QE.total && QE.total() > 0) QE.status('Read ✓ — our proposal, total ' + money(QE.total()) + '. Check the lines, then 📄 Make proposal.', 'ok');
  else QE.status('Read ✓ — a draft in our template. Check every line: prices only from our price list or their material prices; "Sub needed" lines need a sub\'s price. Nothing is sent until you send it.', 'ok');
  return true;
}
function useMatch(i){
  var QE = Q(), st = QE && QE.cur ? QE.cur() : null; if (!st || !st.review) return;
  var m = arr(st.review.match)[i]; if (!m) return;
  if (m.kind === 'job') { var p = proj(m.id); if (!p) return; st.pid = s(p.id); st.leadId = ''; st.nc = { on: false, name: '', address: '' }; st.overview.project = s(p.name) || st.overview.project; st.overview.location = s(p.address || p.jobAddress) || st.overview.location; st.overview.to = s(p.client) || st.overview.to; try { if (QE.paperFor) st.paper = QE.paperFor(st.pid, {}); } catch (e) {} }
  else if (m.kind === 'lead') { var l = leadById(m.id); if (!l) return; st.leadId = s(l.id); st.pid = ''; st.nc = { on: false, name: '', address: '' }; st.overview.location = s(l.address) || st.overview.location; st.overview.to = s(l.client || l.contact || l.name) || st.overview.to; }
  else { var cu = arr(C().customers).filter(function(x){ return s(x.id || x.name) === m.id; })[0]; if (!cu) return; st.nc = { on: true, name: s(cu.name), address: s(cu.address) || st.nc.address }; st.overview.to = s(cu.name); }
  st.review.used = { kind: m.kind, id: m.id, at: nowIso() }; st.review.match = [];
  st.dirty = true; QE.repaint(); QE.status('Using ' + (m.kind === 'job' ? 'the job' : m.kind === 'lead' ? 'the lead' : 'the customer') + ' “' + m.name + '” ✓', 'ok');
}
function usePrice(si){
  var QE = Q(), st = QE && QE.cur ? QE.cur() : null, sec = st && st.sections[si]; if (!sec) return;
  var k = known(sec); if (!k.all) return;
  sec.price = String(k.sum); st.dirty = true; QE.repaint(); QE.status(s(sec.trade) + ': ' + money(k.sum) + ' from ' + k.srcs.join(' + ') + ' ✓ — change it if needed.', 'ok');
}
function known(sec){
  var L = arr(sec && sec.lines).filter(function(l){ return s(l.t); }), sum = 0, srcs = [], all = L.length > 0, any = false;
  L.forEach(function(l){ var x = l.x; if (!x) { all = false; return; } any = true; if (x.amt != null && !x.need) { sum += num(x.amt); if (srcs.indexOf(x.src) < 0) srcs.push(x.src); } else all = false; });
  return { sum: r2(sum), all: all && any, any: any, srcs: srcs };
}

/* ═══ 5. ⭐ save the draft as one of our templates (patch QUICKEST's own list) ═══ */
function blankQty(t){ return s(t).replace(/(\d+(?:\.\d+)?)(?=\s*(?:SQ|SF|LF|EA|sheets|bundles|rolls|gal|hrs|days|rooms|doors|windows|CY|squares?|sq\.? ?ft|feet|ft)\b)/gi, '__').replace(/\$\s?\d[\d,]*(?:\.\d{1,2})?/g, '').replace(/\s{2,}/g, ' ').trim(); }
function saveTpl(name){
  var QE = Q(), st = QE && QE.cur ? QE.cur() : null;
  if (!st || !QE.saveStarter) return Promise.resolve({ ok: false, why: 'The template list is not on this phone yet.' });
  if (!(QE.canSaveTpl ? QE.canSaveTpl() : canTpl())) return Promise.resolve({ ok: false, why: 'Your sign-in cannot save a template.' });   /* patch QELINES: everyone who estimates */
  name = s(name); if (!name) return Promise.resolve({ ok: false, why: 'Give the template a name.' });
  var secs = st.sections.map(function(x){ return { trade: s(x.trade) || 'Scope of work', lines: arr(x.lines).map(function(l){ var b = blankQty(l.t); return b && l.i && s(l.i.k) ? { t: b, k: s(l.i.k), u: s(l.i.u), n: s(l.i.n) || b } : b; }).filter(Boolean) }; })   /* patch QELINES: the type and unit, never a price */.filter(function(x){ return x.lines.length; });
  if (!secs.length) return Promise.resolve({ ok: false, why: 'Add a scope line first.' });
  var rec = { id: 'qt-' + Date.now().toString(36), name: name.slice(0, 80), sections: secs, paper: s(st.paper) === 'std' ? '' : s(st.paper), from: 'estimate read', at: nowIso(), by: meName() };
  return Promise.resolve(QE.saveStarter(rec)).then(function(ok){ st.starter = rec.id; if (st.review) st.review.tpl = rec.id; S.tplName = null; return { ok: true, cloud: ok !== false, id: rec.id }; });
}

/* ═══ 6. the form's own pieces (patch QUICKEST asks for them while it paints) ═══ */
var NEED = { sub: ['🔧', 'Sub needed', 'sub'], price: ['❓', 'Needs a price', 'q'], qty: ['📏', 'Quantity not given', 'q'] };
function oneOn(){ var QE = Q(); return !!(QE && QE.lump && QE.lump() > 0); }
function tag(si, li, l){
  var x = l && l.x; if (!x || oneOn()) return '';
  var h = '';
  if (x.amt != null && !x.need) h += '<span class="ea-c ok" data-ea-tag="known">✓ ' + esc(money(x.amt)) + ' · ' + esc(x.src) + (x.rate ? ' (' + esc(x.rate) + ' × ' + esc(String(x.q)) + ')' : '') + '</span>';
  if (x.need && NEED[x.need]) h += '<span class="ea-c ' + NEED[x.need][2] + '" data-ea-tag="' + x.need + '">' + NEED[x.need][0] + ' ' + NEED[x.need][1] + '</span>';
  if (x.need === 'qty' && x.rate) h += '<span class="ea-c">Price list: ' + esc(x.rate) + '</span>';
  if (x.their != null) h += '<span class="ea-c th" data-ea-tag="their">Their number: ' + esc(money(x.their)) + ' — reference only</span>';
  return h ? '<div class="ea-tags" data-ea-line="' + si + ':' + li + '" title="Staff only — never on the paper">' + h + '</div>' : '';
}
function secTag(si, sec){
  var k = known(sec); if (!k.any || oneOn()) return '';
  var L = arr(sec.lines), n = { sub: 0, price: 0, qty: 0 }; L.forEach(function(l){ if (l.x && n[l.x.need] != null) n[l.x.need]++; });
  var bits = []; if (n.sub) bits.push(n.sub + ' Sub needed'); if (n.price) bits.push(n.price + ' need a price'); if (n.qty) bits.push(n.qty + ' need a quantity');
  return '<div class="ea-sum" data-ea-sec="' + si + '">' + (k.sum ? 'Known: ' + esc(money(k.sum)) + (k.srcs.length ? ' (' + esc(k.srcs.join(' + ')) + ')' : '') : 'No known prices yet') + (bits.length ? ' · ' + esc(bits.join(' · ')) : '') +
    (k.all && !s(sec.price) ? ' <button type="button" class="ea-use" data-ea="useprice" data-k="' + si + '">Use ' + esc(money(k.sum)) + '</button>' : '') + '</div>';
}
function css(){
  if (D.getElementById('gc-ea-css')) return;
  var st = D.createElement('style'); st.id = 'gc-ea-css'; var R = '#gc-qe';
  st.textContent = R + ' .ea-box{border:1px solid #fcd34d;background:#fffbeb;border-radius:14px;padding:12px;margin:12px 0 0}' + R + ' .ea-box .h small{display:block;font-weight:500;font-size:12.5px;color:#78350f}' +
    R + ' .ea-row{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}' + R + ' .ea-pick{display:flex;align-items:center;justify-content:center;text-align:center;position:relative;overflow:hidden}' +
    R + ' .ea-pick input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}' + R + ' .ea-file{font-size:13px;color:#374151;margin-top:6px;overflow-wrap:anywhere}' +
    R + ' .ea-tags{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 0 30px}' + R + ' .ea-c{font-size:12.5px;font-weight:600;border-radius:10px;padding:3px 8px;background:#f3f4f6;color:#374151;border:1px solid #e5e7eb;overflow-wrap:anywhere}' +
    R + ' .ea-c.ok{background:#ecfdf5;color:#065f46;border-color:#a7f3d0}' + R + ' .ea-c.sub{background:#fef2f2;color:#991b1b;border-color:#fecaca}' + R + ' .ea-c.q{background:#fffbeb;color:#92400e;border-color:#fde68a}' + R + ' .ea-c.th{background:#f5f3ff;color:#5b21b6;border-color:#ddd6fe}' +
    R + ' .ea-sum{font-size:13px;color:#374151;margin-top:8px;overflow-wrap:anywhere}' + R + ' .ea-use{min-height:44px;margin-left:6px;border:1px solid #15803d;border-radius:10px;background:#f0fdf4;color:#166534;font:700 14px Inter,Arial,sans-serif;padding:6px 12px;cursor:pointer}' +
    R + ' .ea-rv{border:1px solid #e5e7eb;background:#f9fafb;border-radius:14px;padding:12px;margin:12px 0 0;font-size:14px}' + R + ' .ea-rv .mt{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;padding:8px 10px;border:1px solid #d1d5db;border-radius:12px;background:#fff}' +
    R + ' .ea-rv .mt span{flex:1;min-width:160px;overflow-wrap:anywhere}' + R + ' .ea-rv .mt button{min-height:44px;border:1px solid #b45309;border-radius:10px;background:#b45309;color:#fff;font:700 14px Inter,Arial,sans-serif;padding:6px 14px;cursor:pointer}' +
    R + ' .ea-msg{font-size:14px;font-weight:600;margin-top:8px;overflow-wrap:anywhere}' + R + ' .ea-msg.warn{color:#92400e}' + R + ' .ea-msg.ok{color:#065f46}';
  (D.head || D.documentElement).appendChild(st);
}
function boxHtml(){
  return '<div class="ea-box" data-ea-box><div class="h">📎 From anything<small>Their estimate, phone notes, a text, a screenshot, a photo, a PDF or Word file — it fills our template below.</small></div>' +
    '<textarea data-ea-text rows="4" aria-label="Paste or type their estimate, notes or text" placeholder="Paste or type it here — phone notes, a text message, their estimate…">' + esc(S.text) + '</textarea>' +
    '<div class="ea-row"><label class="b ea-pick">📎 Attach<input type="file" data-ea-file aria-label="Attach a screenshot, photo or file" accept="image/*,.pdf,.docx,.xlsx,.csv,.txt,application/pdf"></label>' +
    '<button type="button" class="b save" data-ea="read"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? 'Reading…' : '🔎 Read it') + '</button></div>' +
    (S.file ? '<div class="ea-file" data-ea-filename>📄 ' + esc(S.file.name || 'picture') + ' <button type="button" class="lnk" data-ea="nofile">remove</button></div>' : '') +
    '<div class="ea-msg' + (S.msg ? ' warn' : '') + '" data-ea-msg role="status" aria-live="polite">' + esc(S.msg) + '</div></div>';
}
function reviewHtml(st){
  var r = st.review, c = r.customer || {};
  var src = r.src === 'picture' ? 'a picture' : r.src === 'file' ? 'a file' + (r.file ? ' (' + r.file + ')' : '') : 'the words pasted';
  var h = '<div class="ea-rv" data-ea-review><b>📎 Read from ' + esc(src) + '</b> — ' + esc(r.lines + ' line' + (r.lines === 1 ? '' : 's')) + (oneOn() ? '' : r.flagged ? ', ' + esc(r.flagged + ' flagged for review') : ', every line has a known price') + (r.sub && !oneOn() ? ' (' + esc(r.sub + ' Sub needed') + ')' : '') + '.' +
    (r.reader === 'phone' ? '<div class="m">Laid out on this phone (the CRM\'s reader did not answer) — check the trades.</div>' : '') +
    (r.theirTotal ? r.own ? '<div class="m" data-ea-own>Our price on it: <b>' + esc(money(r.theirTotal)) + '</b></div>' : '<div class="m" data-ea-their>Their total: ' + esc(money(r.theirTotal)) + ' — reference only, never on our paper. <button type="button" class="ea-use" data-ea="usetotal">Use it as our price</button></div>' : '') +
    arr(r.match).map(function(m, i){ return '<div class="mt" data-ea-match="' + i + '"><span>Looks like ' + (m.kind === 'job' ? 'the job' : m.kind === 'lead' ? 'the lead' : 'the customer') + ' <b>' + esc(m.name) + '</b>' + (m.sub ? ' · ' + esc(m.sub) : '') + ' <small>(same ' + esc((m.why || []).join(', ')) + ')</small></span><button type="button" data-ea="match" data-k="' + i + '">Use it</button></div>'; }).join('') +
    (!st.pid && !st.leadId && !arr(r.match).length && s(c.name) ? '<div class="m">New customer: ' + esc(c.name) + (r.address ? ' · ' + esc(r.address) : '') + ' (no job, lead or customer matched).</div>' : '');
  if (canTpl()) {
    if (S.tplName != null) h += '<label for="gc-ea-tn">Template name</label><input id="gc-ea-tn" data-ea-tn value="' + esc(S.tplName) + '"><div class="ea-row"><button type="button" class="b save" data-ea="tplsave">Save template</button><button type="button" class="b" data-ea="tplno">Cancel</button></div>';
    else h += '<button type="button" class="lnk" data-ea="tpl">⭐ Save as a template</button>' + (r.tpl ? ' <span class="m" data-ea-tplok>Saved as a template ✓</span>' : '');
  }
  h += ' <button type="button" class="lnk" data-ea="again">📎 Read something else</button></div>';
  return h;
}
function top(st){
  if (!st) return '';
  css();
  if (S.st !== st) { S.st = st; S.open = null; S.text = ''; S.file = null; S.msg = ''; S.tplName = null; }   /* a new form: a fresh box */
  if (S.open == null) S.open = !st.id && !st.review;
  if (st.review) return reviewHtml(st) + (S.open ? boxHtml() : '');
  return S.open ? boxHtml() : '<button type="button" class="lnk" data-ea="again">📎 Fill it from their estimate, notes, a text or a screenshot</button>';
}
function repaint(){ try { if (Q() && Q().repaint) Q().repaint(); } catch (e) { warn(e); } }
function msg(t){ S.msg = t; var b = D.querySelector('#gc-qe [data-ea-msg]'); if (b) { b.textContent = t; b.className = 'ea-msg' + (t ? ' warn' : ''); } }
function go(){
  if (S.busy) return;
  var file = S.file, text = S.text;
  if (!s(text) && !file) { msg('Paste or type the words, or 📎 attach a screenshot, a photo or a file first.'); return; }
  S.busy = true; S.msg = ''; repaint();
  read({ text: text, file: file }).then(function(rd){
    S.busy = false; S.reads++;
    if (!rd || rd.state !== 'ok') { S.msg = s(rd && rd.why) || 'Nothing could be read.'; repaint(); return; }
    var src = file ? (isPic(file) ? 'picture' : 'file') : 'text';
    S.msg = ''; apply(rd, src); S.text = ''; S.file = null;
  }, function(e){ S.busy = false; S.msg = 'Could not read it: ' + s(e && e.message || e); repaint(); });
}
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('#gc-qe [data-ea]') : null; if (!t) return;
  var a = t.getAttribute('data-ea'), k = parseInt(t.getAttribute('data-k'), 10); ev.preventDefault();
  var st = Q() && Q().cur ? Q().cur() : null;
  if (a === 'read') { go(); return; }
  if (a === 'nofile') { S.file = null; repaint(); return; }
  if (a === 'again') { S.open = !S.open; repaint(); var x = D.querySelector('#gc-qe [data-ea-text]'); if (x && S.open) { try { x.focus(); } catch (e) {} } return; }
  if (a === 'match') { useMatch(k); return; }
  if (a === 'useprice') { usePrice(k); return; }
  if (a === 'usetotal') { useTotal(); return; }
  if (a === 'tpl') { var c = st && st.review && st.review.customer || {}; S.tplName = (s(st && st.overview && st.overview.scope) || 'Estimate') + (s(c.name) ? ' (from ' + s(c.name) + ')' : ''); repaint(); var n = D.getElementById('gc-ea-tn'); try { n.focus(); n.select(); } catch (e) {} return; }
  if (a === 'tplno') { S.tplName = null; repaint(); return; }
  if (a === 'tplsave') { var nm = D.getElementById('gc-ea-tn'); saveTpl(nm ? nm.value : S.tplName).then(function(r){ repaint(); if (Q()) Q().status(r.ok ? 'Template saved ✓ — it is under Template now' + (r.cloud ? '' : ' (on this phone; the office copy did not answer — save it again later)') + '. Lines only, never prices.' : r.why, r.ok ? 'ok' : 'warn'); }); return; }
}, false);
D.addEventListener('input', function(ev){
  var t = ev.target; if (!t || !t.closest || !t.closest('#gc-qe')) return;
  if (t.hasAttribute('data-ea-text')) { S.text = t.value; if (S.msg) msg(''); }
  else if (t.hasAttribute('data-ea-tn')) S.tplName = t.value;
}, false);
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.closest || !t.closest('#gc-qe') || !t.hasAttribute('data-ea-file')) return;
  S.file = t.files && t.files[0] || null; S.msg = ''; repaint();
}, false);

W._gcEstAny = { ask: ask, shrink: shrink, fileWords: fileWords, isPic: isPic, b64: function(f){ return f.arrayBuffer().then(b64); }, /* patch QEQUOTE */ read: read, local: local, apply: apply, price: price, ownPaper: ownPaper, useTotal: useTotal, matches: matches, tag: tag, secTag: secTag, top: top, saveTpl: saveTpl, known: known, blankQty: blankQty,
  setFile: function(f){ S.file = f || null; repaint(); }, setText: function(t){ S.text = s(t); repaint(); }, go: go,
  state: function(){ return { reads: S.reads, busy: S.busy, open: S.open, msg: S.msg, file: S.file && S.file.name, last: S.last && { reader: S.last.reader, sections: S.last.sections.length } }; } };
try { console.log('[GC] 📐 New estimate from anything: paste / screenshot / file → our template, no invented prices (patch ESTANY) — _gcEstAny.state()'); } catch (e) {}
})();
