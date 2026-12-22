/* crawl_lib.mjs — patch CRAWL (owner 12/17: "everything we've been installing … especially any portal or customer or anything public
   that other people use, they have to work for sure, all buttons"). The shared "click every button" crawler behind
   test_CRAWL_CUSTPORTAL.mjs, test_CRAWL_SUBPORTAL.mjs and test_CRAWL_BIDSITE.mjs. Built on test_PORTALTAPS.mjs's engine (FIELDTAPS's
   instrumented page), made reusable and stricter:
     · every visible control of a screen is found (button, a[href], [role=button|tab|link|menuitem…], [onclick], inputs, the
       pointer-cursor tiles of a More list), the screens are found by tapping (tabs, bottom bar, sheets, pages: two levels down)
     · each is tapped (a finger on the phone, a mouse on the desktop) after the form around it is filled with valid made-up values
     · FAIL: an uncaught JS error or console.error · a tap that does nothing (no navigation, no DOM change, no call, no toast / sheet /
       file picker / link) · a blank / white screen · a broken image · a 4xx / 5xx from the page's own calls or assets (except the
       expected ones a site lists) · "undefined" / "null" / "NaN" / "[object Object]" on the page · sideways scroll on a phone · a
       control covered by another element · alert() / confirm() / prompt()
     · tel: / sms: / mailto: links are not tapped: their href is checked; controls that end the session are tapped last (sign out),
       controls that archive / delete are listed, not tapped; a site's own skip list needs a reason per entry
     · a screenshot of every broken control (deviceScaleFactor 1) goes to CRAWL_SHOTS
   Made-up data only; every request outside the local test host is blocked or answered by the test's mocks. */
import fs from 'fs'; import path from 'path'; import zlib from 'zlib';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
export const SHOTS = process.env.CRAWL_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/crawl';
fs.mkdirSync(SHOTS, { recursive: true });
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export function playwright(){
  try { return require('playwright'); } catch (e) {}
  return require('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules/playwright');
}
export const today = () => new Date(Date.now()).toISOString().slice(0, 10);
export const addDays = (n, d) => { const x = new Date((d || today()) + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
/* the two devices (screenshots at deviceScaleFactor 1) */
export const DEVICE = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: IPHONE_UA, serviceWorkers: 'block', acceptDownloads: true },
  desktop: { viewport: { width: 1366, height: 860 }, deviceScaleFactor: 1, serviceWorkers: 'block', acceptDownloads: true }
};
/* ═══ small real files ═══ */
export function pngOf(r, g, b, W){
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = buf => { let x = 0xFFFFFFFF; for (const v of buf) x = crcT[(x ^ v) & 0xFF] ^ (x >>> 8); return (x ^ 0xFFFFFFFF) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(W, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((W * 3 + 1) * W); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const o = y * (W * 3 + 1) + 1 + x * 3; raw[o] = (r + x * 3) & 255; raw[o + 1] = (g + y * 3) & 255; raw[o + 2] = b; }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
export function pdfOf(title){
  const txt = 'BT /F1 18 Tf 72 720 Td (' + title.replace(/[()\\]/g, '') + ') Tj ET';
  const objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>',
    '<</Length ' + txt.length + '>>stream\n' + txt + '\nendstream', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let out = '%PDF-1.4\n'; const off = [];
  objs.forEach((o, i) => { off.push(out.length); out += (i + 1) + ' 0 obj' + o + 'endobj\n'; });
  const x = out.length; out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer<</Size ' + (objs.length + 1) + '/Root 1 0 R>>\nstartxref\n' + x + '\n%%EOF';
  return Buffer.from(out, 'latin1');
}
const FDIR = path.join(SHOTS, 'files'); fs.mkdirSync(FDIR, { recursive: true });
let JPG = null;
try { JPG = require('child_process').execFileSync('convert', ['-size', '640x480', 'gradient:#7a9cc6-#d8c49a', '-quality', '80', 'jpg:-']); } catch (e) { JPG = pngOf(120, 160, 200, 64); }
export const TESTFILES = {
  invoice: { name: 'Invoice-PT-1001.pdf', type: 'application/pdf', buf: pdfOf('Invoice PT-1001 - Sample Drywall LLC - $1,250.00') },
  bid: { name: 'Bid-PT-drywall.pdf', type: 'application/pdf', buf: pdfOf('Bid - drywall - $9,800.00') },
  paper: { name: 'COI-PT.pdf', type: 'application/pdf', buf: pdfOf('Certificate of insurance - sample') },
  photo: { name: 'site-photo-pt.jpg', type: 'image/jpeg', buf: JPG }
};
for (const k of Object.keys(TESTFILES)) { TESTFILES[k].path = path.join(FDIR, TESTFILES[k].name); fs.writeFileSync(TESTFILES[k].path, TESTFILES[k].buf); }
function fileFor(accept, ctxText){
  const a = String(accept || '').toLowerCase(), c = String(ctxText || '').toLowerCase().slice(0, 160);   /* the control's own words first */
  if (/image/.test(a) && !/pdf/.test(a)) return TESTFILES.photo;
  if (/invoice|factura|receipt|recibo/.test(c)) return TESTFILES.invoice;
  if (/photo|picture|foto|camera|📷/.test(c) && !/invoice|factura|bid|paper|w-?9|coi|insur|seguro|licen/.test(c)) return TESTFILES.photo;
  if (/bid|oferta|propuesta/.test(c)) return TESTFILES.bid;
  if (/w-?9|coi|insur|seguro|licen|paper|papel|cert|comp/.test(c)) return TESTFILES.paper;
  return TESTFILES.invoice;
}

/* ═══ the phone / desktop, instrumented (FIELDTAPS's INIT + the black-screen rule for blob: / about:blank) ═══ */
const INIT = standalone => `(() => {
  const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} };
  if (${standalone}) {
    d(Navigator.prototype, 'standalone', true); d(Navigator.prototype, 'maxTouchPoints', 5);
    const mm = window.matchMedia;
    window.matchMedia = function(q){ if (/display-mode:\\s*standalone/.test(q)) return { matches: true, media: q, onchange: null, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return false; } }; return mm.call(window, q); };
  }
  const R = window.__ft = { rec: [], iosRule: ${standalone}, drops: [], lastFile: null };
  const rec = (k, v) => R.rec.push({ k, v: String(v == null ? '' : v).slice(0, 160), at: Date.now() });
  const wo = window.open; window.open = function(u){ const s = String(u == null ? '' : u);
    rec(!s || /^about:blank/i.test(s) ? 'open-blank' : /^blob:/i.test(s) ? 'open-blob' : 'open', s); try { return wo.apply(this, arguments); } catch (e) { return null; } };
  const ic = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function(){ if (this.type === 'file') { R.lastFile = this; this.setAttribute('data-pt-file', String(Date.now())); rec('file', this.accept || 'file'); return; } return ic.apply(this, arguments); };
  if (HTMLInputElement.prototype.showPicker) { const sp = HTMLInputElement.prototype.showPicker; HTMLInputElement.prototype.showPicker = function(){ if (this.type === 'file') { R.lastFile = this; this.setAttribute('data-pt-file', String(Date.now())); rec('file', this.accept || 'file'); return; } rec('picker', this.type); try { return sp.apply(this, arguments); } catch (e) {} }; }
  try { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = c => { rec('media', JSON.stringify(c)); return Promise.reject(new DOMException('test', 'NotAllowedError')); }; } catch (e) {}
  try { navigator.share = x => { rec('share', JSON.stringify(x || {}).slice(0, 80)); return Promise.resolve(); }; navigator.canShare = () => true; } catch (e) {}
  try { const g = navigator.geolocation; if (g) { g.getCurrentPosition = (ok, bad) => { rec('geo', ''); bad && bad({ code: 1, message: 'test' }); }; g.watchPosition = () => { rec('geo', ''); return 1; }; } } catch (e) {}
  try { if (navigator.clipboard) navigator.clipboard.writeText = t => { rec('clip', t); return Promise.resolve(); }; } catch (e) {}
  try { window.print = () => rec('print', ''); } catch (e) {}
  try { if (window.Notification) { Notification.requestPermission = () => { rec('notify', ''); return Promise.resolve('denied'); }; } } catch (e) {}
  const ac = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function(){ const h = this.href || '';
    if (this.download || /^blob:|^data:/.test(h)) { rec(/^blob:/.test(h) && !this.download ? 'open-blob' : 'download', (this.download || '') + ' ' + h.slice(0, 60)); if (/^blob:/.test(h)) { try { fetch(h).then(r => r.arrayBuffer()).then(b => { const u = new Uint8Array(b.slice(0, 5)); rec('dlbytes', String.fromCharCode.apply(null, u) + ' ' + b.byteLength); }); } catch (e) {} } return; }
    if (this.target === '_blank' || (/^https?:/i.test(h) && new URL(h).host !== location.host) || /^(tel|sms|mailto|maps|geo):/i.test(h)) { rec('link', h); return; }
    return ac.apply(this, arguments); };
  document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href]'); if (!a) return; const h = a.getAttribute('href') || ''; if (/^#/.test(h) || /^javascript:/i.test(h)) return;
    if (/^(tel|sms|mailto|maps|geo):/i.test(h) || a.target === '_blank' || a.download || /^blob:/i.test(a.href) || (/^https?:/i.test(a.href) && new URL(a.href).host !== location.host)) { rec(/^blob:/i.test(a.href) && !a.download ? 'open-blob' : 'link', a.href); e.preventDefault(); } }, true);
  const la = Location.prototype.assign; try { Location.prototype.assign = function(u){ if (/^(tel|sms|mailto):/i.test(u)) { rec('link', u); return; } if (/^blob:/i.test(u)) rec('open-blob', u); return la.call(this, u); }; } catch (e) {}
  window.addEventListener('error', e => rec('error', e.message));
  if (${standalone}) {
    const ael = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function(t, f, o){ try { if (this && this.nodeType === 1 && this !== document.body && this !== document.documentElement && /^(click|mousedown|mouseup|touchstart|touchend|pointerdown|pointerup)$/.test(t)) this.__ftTap = 1; } catch (e) {} return ael.call(this, t, f, o); };
    window.addEventListener('click', e => { if (!R.iosRule || !e.isTrusted) return; let q = e.target;
      while (q && q.nodeType === 1 && q !== document.body && q !== document.documentElement) { if (/^(A|BUTTON|INPUT|SELECT|TEXTAREA|LABEL|OPTION|SUMMARY|VIDEO|AUDIO|IFRAME|CANVAS)$/.test(q.tagName) || q.isContentEditable || q.__ftTap || typeof q.onclick === 'function' || q.hasAttribute('onclick') || getComputedStyle(q).cursor === 'pointer') return; q = q.parentElement; }
      R.drops.push({ at: Date.now(), t: (e.target && e.target.tagName) + '.' + (e.target && e.target.className) }); e.stopImmediatePropagation(); e.preventDefault(); }, true);
  }
})()`;

/* in-page helpers (FIELDTAPS's, made generic: any body child is a layer; the screen = what is under the middle) */
const PAGE = `(() => {
  const F = window.__ftp = {};
  const vis = e => { if (!e || !e.getBoundingClientRect) return false; const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false; const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity <= 0.05) return false; let q = e.parentElement; while (q && q !== document.body) { const c = getComputedStyle(q); if (+c.opacity <= 0.05 || c.visibility === 'hidden') return false; q = q.parentElement; } return true; };
  F.vis = vis;
  const NOISE = /toast|Toast|snack|gc-pt-noise/;
  F.layerOf = el => { let e = el; while (e && e.parentElement && e.parentElement !== document.body) e = e.parentElement; return e && e.parentElement === document.body ? e : null; };
  F.lname = e => !e ? '' : (e.id ? '#' + e.id : (e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')));
  F.layers = () => [...document.body.children].filter(e => vis(e) && /fixed|absolute|sticky/.test(getComputedStyle(e).position) && !NOISE.test(e.id + ' ' + e.className) && (e.innerText || '').trim().length > 0).map(F.lname);
  F.top = () => { const W = innerWidth, H = innerHeight; for (const [x, y] of [[W / 2, H * 0.45], [W / 2, H * 0.3], [W / 2, H * 0.65], [W * 0.3, H * 0.5]]) { const h = document.elementFromPoint(x, y); const L = F.layerOf(h); if (L && !NOISE.test(L.id + ' ' + L.className)) return L; } return document.body.firstElementChild; };
  const norm = t => String(t || '').replace(/\\s+/g, ' ').trim();
  const hash = t => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return h; };
  F.text = L => { if (!L) return ''; let t = L.innerText || ''; document.querySelectorAll('[id*=toast],[class*=toast],.gc-pt-noise').forEach(n => { const x = n.innerText; if (x && L.contains(n)) t = t.split(x).join(''); }); return norm(t).replace(/\\d+/g, '#'); };
  F.toast = () => [...document.querySelectorAll('[id*=toast],[class*=toast],[class*=Toast],[role=status],[role=alert],[aria-live]')].filter(vis).map(e => norm(e.innerText).slice(0, 80)).filter(Boolean).join(' / ');
  F.fp = key => { const L = F.top(); const c = key ? F.find(key) : null; const ae = document.activeElement; const bt = norm(document.body.innerText);
    return { href: location.href, hl: history.length, layers: F.layers().join(','), top: F.lname(L), th: hash(F.text(L)), all: hash(bt.replace(/\\d+/g, '#')), blen: bt.length,
      imgs: [...document.querySelectorAll('img,canvas,iframe,embed,object,video')].filter(vis).length,
      cv: [...document.querySelectorAll('canvas')].filter(vis).map(c => { try { return hash(c.toDataURL()); } catch (e) { return 0; } }).join(','),
      geo: [...document.querySelectorAll('img,canvas,svg')].filter(vis).slice(0, 40).map(e => { const r = e.getBoundingClientRect(); return [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round).join(':'); }).join(','),   /* a plan zoomed / turned / fitted by a CSS transform */
      ae: ae && ae !== document.body ? F.lname(ae) + ':' + ae.tagName : '', rec: window.__ft ? window.__ft.rec.length : 0, toast: F.toast(),
      cst: c ? [...c.attributes].filter(a => !/^style$/.test(a.name)).map(a => a.name + '=' + a.value).join('&') + '|' + (c.checked ? 1 : 0) + '|' + hash(norm(c.innerText || c.value)) + '|' + hash(c.innerHTML) + '|' + ((c.parentElement && [...c.parentElement.querySelectorAll('input')].map(i => i.type).join()) || '') : '',
      sy: scrollY }; };
  const SEL = 'button,a[href],[role=button],[role=tab],[role=link],[role=switch],[role=checkbox],[role=menuitem],[onclick],input:not([type=hidden]),select,textarea,summary,label[for]';
  const isCtl = e => e.matches(SEL) || (getComputedStyle(e).cursor === 'pointer' && !(e.parentElement && getComputedStyle(e.parentElement).cursor === 'pointer') && e.children.length < 40 && !e.closest('button,a,label'));
  const label = e => norm(e.getAttribute('aria-label') || (e.tagName === 'SELECT' ? (e.name || e.id || 'select') : e.innerText) || e.value || e.placeholder || e.title || e.getAttribute('alt') || e.name || e.id || (e.type ? '[' + e.type + ']' : '')).slice(0, 48);
  const dattr = e => [...e.attributes].filter(a => /^data-(?!pt-|pid$|id$|k$|key$|i$|idx$|reactroot)/.test(a.name) || a.name === 'id' || a.name === 'role' || (a.name === 'name' && e.tagName !== 'A') || (a.name === 'type' && e.tagName === 'INPUT')).map(a => a.name + '=' + a.value.replace(/[0-9a-f]{8,}|\\d{3,}/gi, '#').slice(0, 40)).join(',');
  F.key = e => (e.tagName + '|' + dattr(e) + '|' + label(e).replace(/\\d+/g, '').trim());
  F.roots = () => { const L = F.top(); const out = [L]; for (const c of document.body.children) if (c !== L && vis(c) && /fixed|sticky/.test(getComputedStyle(c).position) && !NOISE.test(c.id + ' ' + c.className) && c.contains(document.elementFromPoint(c.getBoundingClientRect().left + 5, Math.min(innerHeight - 2, c.getBoundingClientRect().top + 5)))) out.push(c); return out.filter(Boolean); };
  F.list = () => {
    const out = [], seen = {};
    F.roots().forEach(R => R.querySelectorAll('*').forEach(e => {
      if (!isCtl(e) || !vis(e) || e.closest('[aria-hidden=true],[inert]')) return;
      if (e.matches('label') && e.querySelector('input,select,textarea')) return;
      if (e.matches('input[type=file]')) return;   /* a file input is reached through its button / label */
      if (!/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !e.getAttribute('aria-label') && !norm(e.innerText) && norm(e.textContent)) return;   /* its words are not drawn (a card being redrawn / faded in): not a control a person can see yet */
      const k = F.key(e); seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) return;
      out.push({ key: k, label: label(e), tag: e.tagName.toLowerCase(), type: e.type || '', href: e.tagName === 'A' ? (e.getAttribute('href') || '') : '', dis: !!(e.disabled || e.getAttribute('aria-disabled') === 'true'), title: norm(e.title || '').slice(0, 80), hint: label(e) ? '' : norm(e.outerHTML).replace(/data:[^"']{20,}/g, 'data:…').slice(0, 160) });
    }));
    return out;
  };
  F.find = key => { for (const R of F.roots()) for (const e of R.querySelectorAll('*')) if (vis(e) && isCtl(e) && F.key(e) === key) return e; return null; };
  F.aim = key => { const e = F.find(key); if (!e) return null; try { e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); } catch (x) {}
    document.querySelectorAll('.toast,[class*=toast],[class*=Toast]').forEach(t => { t.style.pointerEvents = 'none'; });   /* a toast going away is not a cover */
    const rs = e.getClientRects(); const r = rs.length > 1 ? [...rs].sort((a, b) => b.width * b.height - a.width * a.height)[0] : e.getBoundingClientRect();   /* a link over two lines: its biggest piece */
    const x = Math.max(1, Math.min(innerWidth - 2, r.left + Math.min(r.width / 2, 40) + (r.width > 80 ? r.width / 2 - 40 : 0))), y = Math.max(1, Math.min(innerHeight - 2, r.top + r.height / 2)); const h = document.elementFromPoint(x, y);
    const lab = e.id && document.querySelector('label[for="' + CSS.escape(e.id) + '"]');
    const ok = !!h && (h === e || e.contains(h) || (h.tagName === 'LABEL' && (h.contains(e) || h === lab)) || (e.matches('input,select,textarea') && h.closest && h.closest('label') && h.closest('label').contains(e)));
    let prompt = false; if (!ok && h) { let q = h; while (q && q !== document.body) { const cs = getComputedStyle(q); if (/fixed|absolute/.test(cs.position) && norm(q.innerText).length > 12 && !q.contains(e)) { prompt = !/toast|snack|pill|note/i.test(q.id + ' ' + q.className); break; } q = q.parentElement; } }
    const sel = e.getAttribute('aria-selected') === 'true' || e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-current') === 'page' || e === document.activeElement || (e.htmlFor && document.getElementById(e.htmlFor) === document.activeElement) || /(^|\\s)(on|active|sel|selected|cur|current|is-on)(\\s|$)/.test(typeof e.className === 'string' ? e.className : '')
      || (() => { const dn = x => [...x.attributes].map(a => a.name).filter(n => /^data-/.test(n)), mine = dn(e), sib = e.parentElement && mine.length ? [...e.parentElement.children].filter(x => x !== e && x.tagName === e.tagName && dn(x).some(n => mine.includes(n))) : [], bg = x => getComputedStyle(x).backgroundColor; return sib.length >= 1 && sib.every(x => bg(x) === bg(sib[0])) && bg(e) !== bg(sib[0]); })();   /* a switch with no aria (siblings sharing a data- attribute): the one drawn differently is the chosen one */
    return { x, y, ok, hit: h ? F.lname(F.layerOf(h)) + ' > ' + h.tagName.toLowerCase() + (h.id ? '#' + h.id : '') + (typeof h.className === 'string' && h.className ? '.' + h.className.trim().split(/\\s+/)[0] : '') + ' "' + norm(h.innerText).slice(0, 30) + '"' : 'nothing', onscreen: r.bottom > 0 && r.top < innerHeight, prompt, sel, w: r.width, h: r.height }; };
  /* a prompt left open over a control (a modal inside the same page): its ✕ / Close / Cancel */
  F.closeCover = key => { const e = F.find(key); if (!e) return null; const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!h || e.contains(h)) return null;
    let q = h; while (q && q !== document.body && !(/fixed|absolute/.test(getComputedStyle(q).position) && !q.contains(e))) q = q.parentElement; if (!q || q === document.body) return null;
    const B = [...q.querySelectorAll('button,a,[role=button]')].filter(vis), lab = b => (b.getAttribute('aria-label') || b.innerText || '').trim();
    const b = B.find(b => /^(✕|×|✖|x)$/i.test(lab(b)) || /^(close|cerrar)$/i.test(b.getAttribute('aria-label') || '')) || B.find(b => /^(cancel|cancelar|close|cerrar|not now|later|más tarde|ahora no|skip|done|listo|got it|entendido)$/i.test(lab(b)));
    if (!b) return null; const br = b.getBoundingClientRect(); return { x: br.left + br.width / 2, y: br.top + br.height / 2, what: lab(b) }; };
  /* the form around a control: its <form>, else the nearest card / sheet / dialog with inputs */
  F.box = key => { const e = F.find(key); if (!e) return null; let b = e.closest('form'); if (!b) { let q = e.parentElement; while (q && q !== document.body) { if (q.querySelectorAll('input:not([type=hidden]):not([type=file]),textarea,select').length && (q.matches('[role=dialog],.sheet,.card,section,.modal,.lb,.ov,.ss-sheet,details,fieldset') || q.parentElement === document.body || /fixed|absolute/.test(getComputedStyle(q).position))) { b = q; break; } q = q.parentElement; } } return b; };
  F.fill = key => {
    const b = F.box(key); if (!b) return 0; let n = 0;
    const setv = (el, v) => { const p = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(p, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); n++; };
    const pw = 'Test-Pass-' + 'q7Z!';
    b.querySelectorAll('input,textarea,select').forEach(el => {
      if (!vis(el) || el.disabled || el.readOnly) return;
      const t = (el.type || '').toLowerCase(), hint = ((el.name || '') + ' ' + (el.id || '') + ' ' + (el.placeholder || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + ((el.labels && el.labels[0] && el.labels[0].innerText) || '') + ' ' + (el.closest('label') ? el.closest('label').innerText : '')).toLowerCase();
      if (t === 'file' || t === 'button' || t === 'submit' || t === 'radio' || t === 'range' || t === 'color') return;
      if (t === 'checkbox') { if (!el.checked && /agree|acuerdo|accept|acepto|consent|i have read|he leído|confirm|certify|later|después/.test(hint)) { el.click(); n++; } return; }
      if (el.tagName === 'SELECT') { if (!el.value && el.options.length > 1) { const o = [...el.options].find(o => o.value); if (o) setv(el, o.value); } return; }
      if (String(el.value || '').trim()) return;
      let v = 'Tap test note';
      if (t === 'email' || /e-?mail|correo/.test(hint)) v = 'pt.tester@example.com';
      else if (t === 'password' || /password|contraseña/.test(hint)) v = pw;
      else if (t === 'tel' || /phone|mobile|tel[eé]fono|cell/.test(hint)) v = '901-555-0177';
      else if (t === 'date') v = new Date(Date.now() + (/start|from|begin|desde|inicio|day|día|when|cuándo|due|vence|schedul|walk/.test(hint) ? 2 : 0) * 864e5).toLocaleDateString('en-CA');
      else if (t === 'time') v = '09:00';
      else if (t === 'month') v = new Date(Date.now()).toISOString().slice(0, 7);
      else if (t === 'number' || /amount|monto|price|precio|total|\\$|qty|cantidad|percent|%/.test(hint)) v = /%|percent|pct/.test(hint) ? '50' : /qty|cantidad|hours|horas/.test(hint) ? '2' : '125';
      else if (/crew|people|workers|personas|cuadrilla|how many|cuántos/.test(hint)) v = '3';
      else if (/\\bstate\\b|estado/.test(hint)) v = 'TN';
      else if (/\\bzip\\b|postal/.test(hint)) v = '38117';
      else if (/\\bcity\\b|ciudad/.test(hint)) v = 'Memphis';
      else if (/code|código|codigo/.test(hint)) v = (el.maxLength > 0 && el.maxLength <= 8) ? '123456'.slice(0, el.maxLength) : '123456';
      else if (/invoice ?#|invoice num|factura|inv(oice)?#/.test(hint)) v = 'PT-1001';
      else if (/full name|your name|nombre|signature|firma|\\bname\\b/.test(hint)) v = 'Sam Sample';
      else if (/company|compañ|empresa|business/.test(hint)) v = 'Sample Drywall LLC';
      else if (/address|direcci/.test(hint)) v = '123 Sample St, Memphis, TN 38117';
      else if (/url|link|website/.test(hint) || t === 'url') v = 'https://example.com/plans';
      if (el.maxLength > 0 && v.length > el.maxLength) v = v.slice(0, el.maxLength);
      if (el.min && t === 'number' && +v < +el.min) v = el.min;
      if (el.max && t === 'number' && +v > +el.max) v = String(Math.min(+el.max, 3));   /* e.g. crew size 1–99 */
      setv(el, v);
    });
    /* a trade / choice chip group with nothing picked: pick the first */
    const chips = b.querySelectorAll('[data-su-trade],[data-trade],[aria-pressed=false]');
    if (chips.length && !b.querySelector('[data-su-trade].on,[data-trade].on,[aria-pressed=true]')) { try { chips[0].click(); n++; } catch (e) {} }
    return n;
  };
  F.fileInputs = key => { const b = F.box(key), n = Date.now(); return b ? [...b.querySelectorAll('input[type=file]')].filter(i => !(i.files && i.files.length) && !i.disabled).map((i, j) => { j = n + '_' + j; i.setAttribute('data-pt-fi', j); return { j, accept: i.accept || '', ctx: norm((i.closest('label,section,.card,div') || i.parentElement).innerText).slice(0, 120) }; }) : []; };
})()`;

const LANGRX = /English|Español|EN ?\/ ?ES|^ES$|^EN$/;
const DESTRUCT = /sign ?out|log ?out|cerrar sesi|salir\b|delete|borrar|eliminar|remove|quitar|🗑|wipe|erase|turn (the )?link off|deactivat|forget this device|olvidar/i;
const SUBMIT = /log ?in|sign ?in|iniciar|entrar|^\[submit\]$|send|enviar|save|guardar|submit|upload|subir|sign\b|firmar|accept|aceptar|post|publicar|request|solicitar|pedir|ask|preguntar|continue|continuar|next|siguiente|create|crear|reset|e-?mail me|verify|verificar|confirm|confirmar|update|actualizar|add|agregar|añadir|check in|i'm here|done|listo|join|unirme|apply|aplicar|pay|pagar|report|reportar|book|schedule|programar|make|hacer|finish|terminar|^ok$|→/i;
/* ═══ the crawl of one user on one device ═══ */
export async function crawl(o){
  /* o: { kind: 'phone'|'desktop', user, site, label, startName, newContext(kind) → ctx, start(pg) → bool (ready), isLocal(URL) → bool (this
     site's own hosts), isPortalPage(URL), fnHost(url), signedOut(pg) → bool, okError(netCall, control) → bool (an expected 4xx / 5xx),
     okAsset(url, status) → bool, skip: [{ match: RegExp (label or key), why: 'reason' }], budget (s), depth, sheetMax } */
  const T00 = Date.now(), kind = o.kind, phone = kind === 'phone';
  const BUDGET = +(process.env.CRAWL_BUDGET || o.budget || 1500), DEPTH = +(o.depth || process.env.CRAWL_DEPTH || 2), SHEETMAX = +(o.sheetMax || process.env.CRAWL_SHEETMAX || 30);
  const ONLY = process.env.CRAWL_ONLY ? new RegExp(process.env.CRAWL_ONLY) : null, VIA = process.env.CRAWL_VIA ? new RegExp(process.env.CRAWL_VIA) : null;
  const HANG_MS = 2500, SLOW_MS = 9000;   /* the machine is shared: a slow answer is noted, only a dead tap fails */
  const SKIP = o.skip || [];
  let shotN = 0;
  const shot = async (screen, control) => { try { const f = path.join(SHOTS, [o.site || 'site', kind, String(++shotN).padStart(2, '0'), (screen + '_' + control).replace(/[^A-Za-z0-9]+/g, '_').slice(0, 60)].join('_') + '.png'); await pg.screenshot({ path: f }); return f; } catch (e) { return ''; } };
  const rows = [], pending = []; let pg = null;
  const log = (screen, control, result, why, extra) => { const row = Object.assign({ user: o.user, kind, screen, control, result, why, at: Date.now() }, extra || {}); rows.push(row);
    if (result === 'FAIL' && pg) pending.push(shot(screen, control).then(f => { row.shot = f; }));
    console.log(`  ${((Date.now() - T00) / 1000).toFixed(0)}s ${result === 'OK' ? '✓' : result === 'SKIP' ? '·' : result === 'NOTE' ? '!' : '✗'} [${o.user}/${kind}] ${screen} · ${control} · ${result} · ${String(why).slice(0, result === 'FAIL' ? 1500 : 220)}`); };
  const ctx = await o.newContext(kind);
  await ctx.addInitScript(INIT(phone));
  await ctx.addInitScript(PAGE);
  pg = await ctx.newPage();
  const errs = [], net = [], popups = [], downloads = [], dialogs = [];
  pg.on('pageerror', e => errs.push(String(e.message || e).slice(0, 200)));
  pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon|net::ERR_|status of 4\d\d/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
  pg.on('dialog', d => { dialogs.push(d.type() + ': ' + d.message().slice(0, 100)); (d.type() === 'prompt' ? d.accept('Tap test') : d.type() === 'confirm' ? d.dismiss() : d.accept()).catch(() => {}); });
  pg.on('download', d => downloads.push(d));
  const choosers = []; pg.on('filechooser', fc => choosers.push(fc));
  let checking = 0;
  ctx.on('page', p => { if (p !== pg && !checking) { popups.push(p); p.on('download', d => { p.__dl = d; }); p.on('dialog', d => d.dismiss().catch(() => {})); } });
  pg.on('request', rq => { const u = rq.url(); if (!/\/\.netlify\/functions\//.test(u) && !(o.fnHost && o.fnHost(u))) return; try { if (o.isLocal && !o.isLocal(new URL(u))) return; } catch (e) {}   /* an outside host (offline here) is not this portal's function */ let a = ''; try { const b = JSON.parse(rq.postData() || '{}'); a = b.action || b.op || ''; } catch (e) {} const n = { fn: u.split('/').pop().split('?')[0], action: a, at: Date.now(), st: 0, rq }; net.push(n); });
  pg.on('response', async rs => { const n = net.find(x => x.rq === rs.request()); if (!n) return; const st = rs.status(); if (st >= 400) { try { n.body = (await rs.text()).slice(0, 300); } catch (e) {} } n.st = st; n.end = Date.now(); });   /* the answer's words first, then "answered" */
  pg.on('request', rq => { try { if (!rq.isNavigationRequest() || rq.frame() !== pg.mainFrame()) return; } catch (e) { return; } const t = Date.now(); for (const n of net) if (n.rq !== rq && (!n.st || (n.st === -1 && /ABORTED/i.test(n.body || '') && t - n.end < 2000))) { n.st = -2; n.end = t; n.body = 'cut off: the page loaded a new address'; } });   /* a call the page itself left behind (Sign out → the sign-in page) never answers, and is not a hang */
  pg.on('requestfailed', rq => { const n = net.find(x => x.rq === rq); if (n && n.st !== -2) { n.st = -1; n.end = Date.now(); n.body = rq.failure() && rq.failure().errorText; }
    else { try { const u = new URL(rq.url()); if (o.isLocal && o.isLocal(u) && !/favicon/.test(u.pathname) && !/ERR_ABORTED/.test((rq.failure() || {}).errorText || '') && !(o.okAsset && o.okAsset(u, -1))) assetErrs.push('failed ' + u.pathname.slice(0, 80) + ' ' + ((rq.failure() || {}).errorText || '')); } catch (e) {} } });
  /* the page's own assets / calls that are not a function (pictures, scripts, files on this host): a 4xx / 5xx is a broken asset */
  const assetErrs = [];
  pg.on('response', rs => { try { const u = new URL(rs.url()), st = rs.status(); if (st < 400 || net.find(x => x.rq === rs.request())) return; if (!(o.isLocal && o.isLocal(u)) || /favicon/.test(u.pathname)) return; if (o.okAsset && o.okAsset(u, st)) return; assetErrs.push(st + ' ' + u.pathname.slice(0, 80)); } catch (e) {} });
  const cdp = phone ? await ctx.newCDPSession(pg) : null;
  const throttle = async () => { if (cdp && process.env.CRAWL_THROTTLE) try { await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); } catch (e) {} };
  const finger = async (x, y) => {
    if (!cdp) return pg.mouse.click(x, y);
    try { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, radiusX: 6, radiusY: 6, force: 1, id: 1 }] }); await sleep(110); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } catch (e) { await pg.touchscreen.tap(x, y); }
  };
  const ev = (f, a) => pg.evaluate(f, a);
  const helpers = () => pg.evaluate(PAGE).catch(() => {});
  /* wait until the page stops changing */
  const settle = async (max) => { let last = '', same = 0; const t0 = Date.now(); while (Date.now() - t0 < (max || 6000)) { const n = await ev(() => { try { return document.querySelectorAll('button,a,input,select').length + ':' + document.body.innerText.length + ':' + window.__ftp.lname(window.__ftp.top()); } catch (e) { return 'x'; } }).catch(() => 'x');
    const busy = net.some(x => !x.st && Date.now() - x.at < 15000); if (n === last && !busy) { if (++same >= 2) return; } else { same = 0; last = n; } await sleep(300); } };
  const restart = async () => {
    for (const p of popups.splice(0)) await p.close().catch(() => {});
    await pg.goto('about:blank').catch(() => {});   /* a real reload (a link with only a new #hash would not reload the page) */
    const ok = await o.start(pg);
    await throttle(); await helpers(); await settle(); return ok;
  };
  const sig = async () => ev(() => { const L = window.__ftp.list(); return { top: window.__ftp.lname(window.__ftp.top()), keys: L.map(c => c.key) }; }).catch(() => ({ top: '', keys: [] }));
  const jac = (a, b) => { const A = new Set(a), B = new Set(b); let i = 0; for (const x of A) if (B.has(x)) i++; const u = A.size + B.size - i; return u ? i / u : 1; };
  const onScreen = async (S) => { const s = await sig(); if (s.top !== S.top) return false; if (jac(s.keys, S.keys) >= 0.7) return true;
    /* most of the screen still there and little new (a message, a picked chip) — not a page of its own */
    return S.keys.filter(k => s.keys.includes(k)).length >= Math.max(1, S.keys.length * 0.8) && s.keys.filter(k => !S.keys.includes(k)).length <= 3; };
  const closeTop = async (S) => {
    /* the way a person goes back: Escape, the sheet's ✕ / Close / ‹ Back / Cancel */
    for (let i = 0; i < 3; i++) {
      if (await onScreen(S)) return true;
      await pg.keyboard.press('Escape').catch(() => {}); await sleep(250);
      if (await onScreen(S)) return true;
      const c = await ev((st) => { const F = window.__ftp; const L = F.top(); if (!L || F.lname(L) === st) return null;
        const B = [...L.querySelectorAll('button,a,[role=button]')].filter(F.vis), lab = b => (b.getAttribute('aria-label') || b.innerText || '').trim();
        const b = B.find(b => /^(✕|×|✖|x)$/i.test(lab(b)) || /^(close|cerrar)$/i.test(b.getAttribute('aria-label') || '')) || B.find(b => /^(‹|←|<)/.test(lab(b)) || /^(back|close|done|cancel|cerrar|volver|atrás|cancelar|listo)$/i.test(lab(b)));
        if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, S.top).catch(() => null);
      if (!c) break; await finger(c.x, c.y); await sleep(500);
    }
    return onScreen(S);
  };
  const tapKey = async (key) => {
    const aim = await ev(k => window.__ftp.aim(k), key).catch(() => null); if (!aim) return null;
    await sleep(120);
    const aim2 = await ev(k => window.__ftp.aim(k), key).catch(() => null) || aim;
    await finger(aim2.x, aim2.y); return aim2;
  };
  const openPath = async (pth) => {
    if (!(await restart())) return { ok: false, why: 'the start page did not open' };
    for (const step of pth) {
      let found = false; for (let i = 0; i < 20 && !found; i++) { found = await ev(k => !!window.__ftp.find(k), step.key).catch(() => false); if (!found) await sleep(300); }
      if (!found) return { ok: false, why: 'could not find "' + step.label + '" to get here — the page: ' + (await ev(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 160)).catch(() => '?')) };
      if (step.fill) await ev(k => window.__ftp.fill(k), step.key).catch(() => 0);
      await tapKey(step.key); await sleep(700); await settle();
    }
    return { ok: true };
  };
  /* the page as a person sees it: blank, broken pictures, words a program left (undefined / null / NaN / [object Object]), sideways
     scroll on a phone. Each issue is a short string; a tap is blamed only for the issues it brought. */
  const health = async () => ev((isPhone) => {
    const out = [], vis = e => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden'; };
    const txt = (document.body && document.body.innerText) || '';
    const media = [...document.querySelectorAll('img,canvas,iframe,embed,object,video,svg')].filter(vis).length;
    if (txt.replace(/\s+/g, '').length < 20 && !media) out.push('BLANK: the page shows nothing');
    const bg = getComputedStyle(document.body).backgroundColor;
    [...document.images].filter(i => vis(i) && i.complete && i.getAttribute('src') && i.naturalWidth === 0).forEach(i => out.push('BROKEN IMAGE ' + String(i.getAttribute('src')).replace(/token=[^&]+/, 'token=…').slice(0, 90)));
    const bad = txt.match(/(^|[\s:($])(undefined|null|NaN)(?=$|[\s.,;:)!?])|\[object Object\]/g);
    if (bad) { const lines = txt.split('\n').filter(l => /(^|[\s:($])(undefined|null|NaN)(?=$|[\s.,;:)!?])|\[object Object\]/.test(l)).slice(0, 2).map(l => l.trim().slice(0, 80)); out.push('BAD TEXT "' + lines.join('" / "') + '"'); }
    if (isPhone) { const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth); if (sw > innerWidth + 1) out.push('SIDEWAYS SCROLL ' + sw + ' px wide on a ' + innerWidth + ' px phone'); }
    return out;
  }, phone).catch(() => []);
  let H0 = [];
  const newIssues = (now, base) => now.filter(x => !base.includes(x));
  /* is a file a real file? (a PDF starts %PDF, a picture is a picture) */
  const checkUrl = async (url) => {
    if (!/^https?:/i.test(url)) return { ok: true, what: url.slice(0, 40) };
    const u = new URL(url);
    if (o.isPortalPage && o.isPortalPage(u)) return { ok: true, what: 'page ' + u.pathname };
    if (o.isLocal && !o.isLocal(u)) return { ok: true, what: 'goes out to ' + u.host + u.pathname.slice(0, 30) + ' (not fetched: offline)' };
    checking++; const p = await ctx.newPage(); checking--; let r = null, st = 0, ct = '', head = '';
    const dl = p.waitForEvent('download', { timeout: 15000 }).catch(() => null);
    try { r = await p.goto(url, { timeout: 15000, waitUntil: 'commit' }); if (r) { st = r.status(); ct = r.headers()['content-type'] || ''; try { const b = await r.body(); head = b.slice(0, 5).toString('latin1') + ' ' + b.length + ' B'; } catch (e) {} } }
    catch (e) { const d = await dl; if (d) { const f = await d.path().catch(() => null); const b = f ? fs.readFileSync(f) : Buffer.alloc(0); st = b.length ? 200 : 0; ct = /\.pdf$/i.test(d.suggestedFilename()) || /^%PDF-/.test(b.slice(0, 5).toString('latin1')) ? 'application/pdf (download)' : 'application/octet-stream (download)'; head = b.slice(0, 5).toString('latin1') + ' ' + b.length + ' B'; } else head = String(e.message).split('\n')[0].slice(0, 80); }
    await p.close().catch(() => {});
    const file = /pdf|image|octet/.test(ct) || /\.(pdf|jpe?g|png|heic|docx?)(\?|$)/i.test(u.pathname);
    if (!file) return { ok: st > 0 && st < 400, what: 'page ' + st + ' ' + ct.split(';')[0] + ' ' + u.host + u.pathname.slice(0, 40) };
    const pdfOk = !/pdf/.test(ct) && !/\.pdf/i.test(u.pathname) || /^%PDF-/.test(head);
    return { ok: st === 200 && pdfOk && !/^ 0 B/.test(head), what: 'file ' + st + ' ' + ct.split(';')[0] + ' ' + head };
  };
  /* tap one control and see what happens */
  let S_NAME = '';
  const tryControl = async (c) => {
    const errs0 = errs.length, dlg0 = dialogs.length, pop0 = popups.length, dl0 = downloads.length, net0 = net.length, as0 = assetErrs.length;
    H0 = await health();
    let filled = 0, files = [];
    if (SUBMIT.test(c.label) && !/^(INPUT|SELECT|TEXTAREA)$/.test(c.tag.toUpperCase())) {
      filled = await ev(k => window.__ftp.fill(k), c.key).catch(() => 0);
      files = await ev(k => window.__ftp.fileInputs(k), c.key).catch(() => []);
      for (const f of files) { const tf = fileFor(f.accept, f.ctx + ' ' + c.label); const h = await pg.$('[data-pt-fi="' + f.j + '"]'); if (h) { await h.setInputFiles(tf.path).catch(() => {}); } }
      if (filled || files.length) await sleep(400);
    }
    if (/clear sig|borrar firma|limpiar/i.test(c.label)) {   /* something to clear first: a stroke on the signature pad */
      const cv = await ev(k => { const b = window.__ftp.box(k) || document; const v = [...b.querySelectorAll('canvas')].find(window.__ftp.vis); if (!v) return null; v.scrollIntoView({ block: 'center' }); const r = v.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, c.key).catch(() => null);
      if (cv) { await pg.mouse.move(cv.x + cv.w * 0.2, cv.y + cv.h * 0.5); await pg.mouse.down(); await pg.mouse.move(cv.x + cv.w * 0.5, cv.y + cv.h * 0.3, { steps: 5 }); await pg.mouse.move(cv.x + cv.w * 0.8, cv.y + cv.h * 0.6, { steps: 5 }); await pg.mouse.up(); await sleep(200); }
    }
    await ev(k => window.__ftp.aim(k), c.key).catch(() => null); await sleep(80);
    const before = await ev(k => window.__ftp.fp(k), c.key); const fc0 = choosers.length;
    const aim = await tapKey(c.key);
    if (!aim) return { result: 'SKIP', why: 'gone before the tap' };
    const t0 = Date.now(); let what = null, after = null, recs = [];
    const look = async () => {
      after = await ev(k => window.__ftp ? window.__ftp.fp(k) : null, c.key).catch(() => null);
      recs = await ev(n => window.__ft ? window.__ft.rec.slice(n) : [], before.rec).catch(() => []);
      const out = [];
      if (recs.some(r => r.k === 'open-blank') && phone) return 'BAD window.open(' + (recs.find(r => r.k === 'open-blank').v || '') + ') with no address — a black screen in the installed iPhone app';
      if (recs.some(r => r.k === 'open-blob') && phone) return 'BAD opens a blob: address (' + recs.find(r => r.k === 'open-blob').v.slice(0, 40) + ') — a black screen in the installed iPhone app';
      const r1 = recs.filter(r => r.k !== 'error'); if (r1.length) out.push(r1.map(r => r.k + (r.v ? ' ' + r.v.slice(0, 60) : '')).join('; '));
      if (dialogs.length > dlg0) out.push('dialog ' + dialogs[dialogs.length - 1]);
      if (popups.length > pop0) out.push('new window ' + (popups[popups.length - 1].url() || '').slice(0, 60));
      if (downloads.length > dl0) out.push('download ' + downloads[downloads.length - 1].suggestedFilename());
      if (out.length) return out.join(' · ');
      if (!after) return 'page reloaded / navigated';
      if (after.href !== before.href || after.hl !== before.hl) return 'navigated ' + after.href.replace(/^https?:\/\/[^/]+/, '').slice(0, 60);
      if (after.top !== before.top) return 'opened ' + after.top;
      if (after.layers !== before.layers) return 'layers ' + (after.layers.split(',').filter(x => !before.layers.split(',').includes(x)).join(',') || '(one closed)');
      if (after.th !== before.th || after.all !== before.all) return 'content changed';
      if (after.toast && after.toast !== before.toast) return 'toast: ' + after.toast.slice(0, 70);
      if (after.ae !== before.ae && /INPUT|TEXTAREA|SELECT/.test(after.ae)) return 'focused ' + after.ae;
      if (after.cst !== before.cst) return 'state changed';
      if (after.cv !== before.cv) return 'the drawing changed';
      if (after.geo !== before.geo) return 'the picture moved / zoomed';
      if (Math.abs(after.sy - before.sy) > 80) return 'scrolled to it (' + Math.round(after.sy - before.sy) + ' px)';
      if (choosers.length > fc0) return 'file picker';
      if (net.length > net0) return 'called ' + net.slice(net0).map(n => n.fn + (n.action ? ':' + n.action : '')).join(', ');
      return null;
    };
    while (Date.now() - t0 < HANG_MS && !(what = await look())) await sleep(100);
    let result = 'OK', why = what || '';
    if (!what) {
      const t1 = Date.now(); while (Date.now() - t1 < SLOW_MS - HANG_MS && !(what = await look())) await sleep(250);
      result = what ? 'OK' : 'FAIL'; why = what ? 'slow (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s on a busy test machine) → ' + what : 'DEAD: nothing happened in ' + (SLOW_MS / 1000) + ' s (no navigation, no change on the page, no call, no toast / sheet)';
      if (!what && aim.sel) { result = 'OK'; why = 'already the chosen one (nothing to change)'; }
      else if (!what && /^(INPUT|TEXTAREA|SELECT)$/i.test(c.tag)) { result = 'OK'; why = 'a field (typed in by the fill)'; }
      else if (!what) { const dr = await ev(t => window.__ft.drops.filter(d => d.at >= t).length, t0 - 300).catch(() => 0); if (dr) why += ' — iPhone sends no click here (no cursor:pointer, no handler of its own)'; }
    } else if (/^BAD/.test(what)) result = 'FAIL';
    /* its function: wait for the calls this tap made; an error on valid input is a FAIL */
    const t2 = Date.now(); while (net.slice(net0).some(n => !n.st) && Date.now() - t2 < 12000) await sleep(200);
    const calls = net.slice(net0);
    const pend = calls.filter(n => !n.st), bad = calls.filter(n => n.st >= 400 || n.st === -1);   /* -2: cut off by the page's own navigation (not counted) */
    if (calls.length) why += ' [' + calls.map(n => n.fn.replace(/^portal-access$/, 'pa') + (n.action ? ':' + n.action : '') + '→' + (n.st || '…')).join(' ') + ']';
    if (pend.length) { result = 'FAIL'; why += ' · HANG: ' + pend.map(n => n.fn + ':' + n.action).join(', ') + ' did not answer in 12 s'; }
    if (bad.length && bad.every(n => n.st === 429) && result === 'OK') { result = 'NOTE'; why += ' · 429 "too many": the server\'s limit after the crawl tapped this many times (a person sees the message)'; }
    else if (bad.length && result === 'OK' && bad.every(n => n.st >= 400 && n.st < 500 && n.st !== 404) && await ev(ms => { const t = document.body.innerText; return ms.every(m => m && t.includes(m.slice(0, 40))); }, bad.map(n => { try { return JSON.parse(n.body).error || ''; } catch (e) { return ''; } })).catch(() => false)) {
      result = 'NOTE'; why += ' · EXPLAINED refusal, shown on the page: ' + bad.map(n => n.st + ' ' + String(n.body || '').replace(/\s+/g, ' ').slice(0, 140)).join(' | ');   /* a rule of the business, said plainly (not a broken button) */ }
    else if (bad.length && !(o.okError && bad.every(n => o.okError(n, c)))) { result = 'FAIL'; why += ' · FN ERROR ' + bad.map(n => n.fn + ':' + n.action + ' ' + n.st + ' ' + String(n.body || '').replace(/\s+/g, ' ').slice(0, 120)).join(' | '); }
    if (SUBMIT.test(c.label) && (filled || files.length) && /^(button|input)$/.test(c.tag) && !calls.length && result === 'OK' && /^(content changed|toast)/.test(why)) { const m = await ev(() => [...document.querySelectorAll('[role=alert],.err,.error,[class*=error]')].filter(e => window.__ftp.vis(e)).map(e => e.innerText.trim()).filter(Boolean).join(' / ').slice(0, 160)).catch(() => ''); why += ' (no function called — ' + (m ? 'the page says: "' + m + '"' : 'the form answered on the page itself (no error box to quote)') + ')'; }
    /* a file picker: answer it with a small real file and check the upload */
    const fcNew = choosers.slice(fc0);
    if ((recs.some(r => r.k === 'file') || fcNew.length) && result !== 'FAIL') {
      if (fcNew.length) await fcNew[0].element().evaluate(i => { window.__ft.lastFile = i; }).catch(() => {});
      const acc = recs.some(r => r.k === 'file') ? recs.find(r => r.k === 'file').v : await fcNew[0].element().getAttribute('accept').catch(() => '');
      const ctxText = await ev(() => { const i = window.__ft.lastFile; return i ? String((i.closest('section,.card,form,[role=dialog]') || i.parentElement || document.body).innerText).slice(0, 200) : ''; }).catch(() => '');
      const tf = fileFor(acc, c.label + ' ' + S_NAME + ' ' + ctxText);
      const h = await pg.evaluateHandle(() => window.__ft.lastFile).catch(() => null);
      const el = h && h.asElement();
      if (el) {
        const n1 = net.length, e1 = errs.length, fp1 = await ev(() => window.__ftp.fp()).catch(() => null);
        await el.setInputFiles(tf.path).catch(e => why += ' · setInputFiles: ' + e.message.slice(0, 60));
        const t3 = Date.now(); while (Date.now() - t3 < 15000) { await sleep(300); const cl = net.slice(n1); if (cl.length && cl.every(n => n.st) && Date.now() - Math.max(...cl.map(n => n.end || 0)) > 1200) break; }
        const fp2 = await ev(() => window.__ftp.fp()).catch(() => null), cl = net.slice(n1);
        const changed = fp1 && fp2 && (fp1.all !== fp2.all || fp1.top !== fp2.top || fp1.layers !== fp2.layers);
        let ur = 'OK', uw = tf.name + ' → ' + (cl.length ? cl.map(n => n.fn.replace(/^portal-access$/, 'pa') + (n.action ? ':' + n.action : '') + '→' + (n.st || '…')).join(' ') : 'no call') + (changed ? ' · the page shows it' : '');
        if (cl.some(n => !n.st)) { ur = 'FAIL'; uw += ' · HANG'; }
        if (cl.some(n => n.st >= 400 || n.st === -1)) { ur = 'FAIL'; uw += ' · ' + cl.filter(n => n.st >= 400 || n.st === -1).map(n => n.fn + ':' + n.action + ' ' + n.st + ' ' + String(n.body || '').slice(0, 100)).join(' | '); }
        if (!cl.length && !changed) { ur = 'FAIL'; uw += ' · nothing happened after the file was picked'; }
        if (errs.length > e1) { ur = 'FAIL'; uw += ' · page error: ' + errs[e1]; }
        c.upload = { result: ur, why: uw };
      }
    }
    /* links / new windows / downloads: is it a real page / file? */
    const links = recs.filter(r => r.k === 'link' && /^https?:/i.test(r.v));
    for (const l of links.slice(0, 2)) { const ck = await checkUrl(l.v); why += ' · ' + ck.what; if (!ck.ok) { result = 'FAIL'; why += ' (NOT A FILE / PAGE)'; } }
    for (const p of popups.slice(pop0)) {
      await sleep(1500); const u = p.url();
      if (p.__dl) { const f = await p.__dl.path().catch(() => null); const b = f ? fs.readFileSync(f) : Buffer.alloc(0); why += ' · the window downloads ' + p.__dl.suggestedFilename() + ' ' + b.slice(0, 5).toString('latin1') + ' ' + b.length + ' B'; if (!b.length || (/\.pdf$/i.test(p.__dl.suggestedFilename()) && !/^%PDF-/.test(b.slice(0, 5).toString('latin1')))) { result = 'FAIL'; why += ' (NOT A REAL FILE)'; } continue; }
      if (/^https?:/i.test(u) && o.isLocal && !o.isLocal(new URL(u))) why += ' · window to ' + new URL(u).host;
      else if (/^chrome-error:/.test(u)) { const tgt = await p.evaluate(() => document.title).catch(() => ''); why += ' · window to an outside address (offline here)'; }
      else if (/^https?:/i.test(u) && !(o.isPortalPage && o.isPortalPage(new URL(u)))) { const ck = await checkUrl(u); why += ' · ' + ck.what; if (!ck.ok) { result = 'FAIL'; why += ' (NOT A FILE / PAGE)'; } }
      else { const t = await p.evaluate(() => (document.body && document.body.innerText || '').length + ' chars').catch(() => '?'); why += ' · window ' + (u || 'about:blank').slice(0, 30) + ' ' + t; if (/^0 chars/.test(t) && !phone) { result = 'FAIL'; why += ' (an empty window)'; } }
    }
    for (const d of downloads.slice(dl0)) { const f = await d.path().catch(() => null); const b = f ? fs.readFileSync(f) : Buffer.alloc(0); const pdfName = /\.pdf$/i.test(d.suggestedFilename()); why += ' · ' + d.suggestedFilename() + ' ' + b.slice(0, 5).toString('latin1') + ' ' + b.length + ' B'; if (!b.length || (pdfName && !/^%PDF-/.test(b.slice(0, 5).toString('latin1')))) { result = 'FAIL'; why += ' (NOT A REAL FILE)'; } }
    const dlb = recs.filter(r => r.k === 'download'); if (dlb.length) { await sleep(800); const by = await ev(n => window.__ft.rec.slice(n).filter(r => r.k === 'dlbytes').map(r => r.v), before.rec).catch(() => []); if (by.length) { why += ' · bytes ' + by[0]; if (/\.pdf/i.test(dlb[0].v) && !/^%PDF-/.test(by[0])) { result = 'FAIL'; why += ' (NOT A PDF)'; } } }
    /* a blank page */
    if (!aim.ok && aim.prompt) { result = result === 'FAIL' ? 'FAIL' : 'NOTE'; why = 'behind an open prompt: ' + aim.hit + ' (the tap did: ' + why + ')'; }
    else if (!aim.ok) { result = 'FAIL'; why = 'COVERED: a tap at its centre lands on ' + aim.hit + ' (the tap did: ' + why + ')'; }
    const e2 = errs.slice(errs0); if (e2.length) { result = 'FAIL'; why += ' · JS ERROR: ' + e2[0]; }
    if (dialogs.length > dlg0) { result = 'FAIL'; why += ' · BLOCKING DIALOG (alert / confirm / prompt): ' + dialogs[dialogs.length - 1]; }
    const a2 = assetErrs.slice(as0); if (a2.length) { result = 'FAIL'; why += ' · BROKEN ASSET ' + a2.slice(0, 2).join(' | '); }
    const leftNow = () => { const u = pg.url(); try { return /^chrome-error:/.test(u) || !!(o.isAway && o.isAway(u)); } catch (e) { return false; } };
    let left = leftNow(), h2 = [];
    if (!left) { await sleep(150); h2 = await health();
      if (h2.some(x => /^BLANK/.test(x))) { await sleep(1500); await pg.waitForLoadState('domcontentloaded', { timeout: 5000 }).catch(() => {}); left = leftNow(); if (!left) h2 = await health(); } }   /* a page on its way to another site is blank for a moment */
    if (left) why += ' · left for another site (' + pg.url().replace(/[#?].*$/, '').slice(0, 60) + ') — that site is not this test\'s; not followed';
    else { const hn = newIssues(h2, H0); H0 = h2; if (hn.length) { result = 'FAIL'; why += ' · ' + hn.slice(0, 3).join(' · '); } }
    return { result, why, after, before };
  };

  /* ── go ── */
  try {
    await throttle();
    const t0 = Date.now(); const ok0 = await restart();
    const s0 = (Date.now() - t0) / 1000;
    if (!ok0) { log('(start)', o.label + ' opens', 'FAIL', 'the start page did not open: ' + (await ev(() => document.body.innerText.slice(0, 200)).catch(() => '?')) + ' ' + errs.join(' | ')); throw new Error('nostart'); }
    log('(start)', o.label + ' opens', s0 < 60 ? 'OK' : 'FAIL', 'ready in ' + s0.toFixed(1) + ' s' + (errs.length ? ' · JS ERROR: ' + errs[0] : ''));
    if (errs.length) rows[rows.length - 1].result = 'FAIL';
    const screens = [{ name: o.startName || 'Start', path: [], depth: 0 }]; const seen = new Set(), spawnedTabs = new Set();
    let signOut = null;
    for (let si = 0; si < screens.length; si++) {
      const S = screens[si];
      const passBy = ONLY && !ONLY.test(S.name);   /* PT_ONLY: other screens are only passed through (PT_VIA: the controls that lead on) */
      if (passBy && !VIA) continue;
      if ((Date.now() - T00) / 1000 > BUDGET) { log(S.name, '(screen)', 'SKIP', 'time budget used up (PT_BUDGET ' + BUDGET + ' s)'); continue; }
      const e00 = errs.length, a00 = assetErrs.length;
      const op = await openPath(S.path);
      if (!op.ok) { log(S.name, '(open)', /^could not find/.test(op.why) ? 'SKIP' : 'FAIL', op.why + (/^could not find/.test(op.why) ? ' (the control that opened it is gone: an earlier tap changed the page; it was tapped and logged above)' : '')); continue; }
      const s1 = await sig(); S.top = s1.top; S.keys = s1.keys;
      const sk = S.top + '|' + s1.keys.slice().sort().slice(0, 60).join('~');
      if (S.path.length && seen.has(sk)) { log(S.name, '(open)', 'SKIP', 'the same screen as one already crawled'); continue; }
      seen.add(sk);
      { const h = await health(); H0 = h; const iss = h.concat(errs.slice(e00).map(x => 'JS ERROR: ' + x), assetErrs.slice(a00).map(x => 'BROKEN ASSET ' + x));
        log(S.name, '(the screen itself)', iss.length ? 'FAIL' : 'OK', iss.length ? iss.slice(0, 4).join(' · ') : 'opens: not blank, no broken picture, no undefined / null / NaN, ' + (phone ? 'no sideways scroll, ' : '') + 'no JS error'); }
      let list = await ev(() => window.__ftp.list());
      if (S.depth >= 1) list = list.slice(0, SHEETMAX);
      if (passBy) list = list.filter(c => VIA.test(c.label));
      console.log(`— ${o.user}/${kind} · ${S.name} (${S.top}) · ${list.length} controls`);
      for (const c of list) {
        if (!c.label) c.label = '(no label: ' + (c.hint || c.key.replace(/\|+/g, ' ').trim()).slice(0, 160) + ')';   /* a control with no words: named by its tag / attributes */
        if ((Date.now() - T00) / 1000 > BUDGET) { log(S.name, c.label, 'SKIP', 'time budget used up'); continue; }
        const skip = SKIP.find(x => x.match.test(c.label) || x.match.test(c.key));
        if (skip) { log(S.name, c.label, 'SKIP', skip.why); continue; }
        if (/^(tel|sms|mailto):/i.test(c.href || '')) {   /* a phone / text / e-mail link: the href is checked, not tapped (it would leave the page) */
          const h = c.href, digits = h.replace(/^[a-z]+:/i, '').split(/[?&]/)[0].replace(/[^0-9]/g, '');
          const good = /^mailto:/i.test(h) ? /^mailto:[^@\s]+@[^@\s]+\.[a-z]{2,}/i.test(h) : (digits.length >= 10 && digits.length <= 11);
          log(S.name, c.label, good ? 'OK' : 'FAIL', (good ? 'link checked, not tapped: ' : 'BAD LINK (not a usable number / address): ') + h.slice(0, 60));
          continue;
        }
        if (DESTRUCT.test(c.label)) { if (/sign ?out|log ?out|cerrar sesi|salir/i.test(c.label) && !signOut) signOut = { S, c }; log(S.name, c.label, 'SKIP', 'destructive / ends the session — not tapped here'); continue; }
        if (c.dis) { log(S.name, c.label, 'OK', 'disabled' + (c.title ? ' — ' + c.title : '')); continue; }
        let here = await ev(k => !!window.__ftp.find(k), c.key).catch(() => false);
        if (here && !(await onScreen(S))) here = false;
        if (!here) { await closeTop(S); here = (await onScreen(S)) && await ev(k => !!window.__ftp.find(k), c.key).catch(() => false); }
        if (!here) { const o2 = await openPath(S.path); here = o2.ok && await ev(k => !!window.__ftp.find(k), c.key).catch(() => false); }
        if (!here) { log(S.name, c.label, 'SKIP', 'not on the screen when it was reopened (changed by an earlier tap)'); continue; }
        for (let i = 0; i < 2; i++) {   /* a prompt an earlier tap left open over it: close it the way a person would */
          await ev(k => window.__ftp.aim(k), c.key).catch(() => null); const a0 = await ev(k => window.__ftp.aim(k), c.key).catch(() => null);
          if (!a0 || a0.ok || !a0.prompt) break;
          await pg.keyboard.press('Escape').catch(() => {}); await sleep(250);
          const cc = await ev(k => window.__ftp.closeCover(k), c.key).catch(() => null); if (cc) { await finger(cc.x, cc.y); await sleep(500); }
          else if (i === 0) { await openPath(S.path); }
        }
        S_NAME = S.name; const r = await tryControl(c);
        log(S.name, c.label, r.result, r.why, { key: c.key });
        if (LANGRX.test(c.label) && !/^English$|^EN$/.test(c.label) && r.result === 'OK') {   /* back to English: the same toggle again, or the English button */
          await sleep(300); const both = /Engl|EN/.test(c.label) && /Espa|ES/.test(c.label);
          const k2 = both ? c.key : await ev(() => { const b = window.__ftp.list().find(x => /^English$|^EN$/.test(x.label)); return b ? b.key : null; }).catch(() => null);
          if (k2 && await ev(k => !!window.__ftp.find(k), k2).catch(() => false)) { await tapKey(k2); await sleep(800); } }
        if (c.upload) log(S.name, c.label + ' → upload a file', c.upload.result, c.upload.why);
        /* a new sheet / tab / page → its own screen (one or two levels down) */
        if (r.after && r.before && S.depth + 1 <= DEPTH && r.result !== 'FAIL') {
          await settle(4000); const s2 = await sig(); const same = await onScreen(S); const newTop = s2.top !== S.top; const fresh = s2.keys.filter(k => !S.keys.includes(k)).length;
          const tabby = /role=tab|data-tab=|data-jtab=|data-nav|data-go=/i.test(c.key) || (r.after.href !== r.before.href && !/^(tel|mailto|sms):/.test(r.after.href));
          if (tabby && spawnedTabs.has(c.key)) { /* the same tab reached from another screen: crawled once */ }
          else if ((!same || (tabby && /^(content changed|opened|navigated|layers)/.test(r.why))) && (newTop || tabby || (jac(s2.keys, S.keys) < 0.45 && fresh >= 2)) && !LANGRX.test(c.label) && s2.keys.length && !/^(INPUT|SELECT|TEXTAREA)$/i.test(c.tag) && !(r.after.href !== r.before.href && o.isAway && o.isAway(r.after.href)))
            { if (tabby) spawnedTabs.add(c.key); screens.push({ name: S.name + ' › ' + c.label.slice(0, 36), path: S.path.concat([{ key: c.key, label: c.label, fill: SUBMIT.test(c.label) }]), depth: S.depth + 1 }); }
        }
        while (popups.length) { const p = popups.pop(); await p.close().catch(() => {}); }
      }
    }
    /* sign out, last (the way out of the portal works) */
    if (signOut) {
      const op = await openPath(signOut.S.path);
      if (op.ok && await ev(k => !!window.__ftp.find(k), signOut.c.key).catch(() => false)) {
        const r = await tryControl(signOut.c); const back = o.signedOut ? await o.signedOut(pg) : true;
        log(signOut.S.name, signOut.c.label, r.result === 'OK' && back ? 'OK' : 'FAIL', r.why + (back ? ' · back at the sign-in page' : ' · NOT back at the sign-in page'));
      } else log(signOut.S.name, signOut.c.label, 'FAIL', 'could not reach the sign-out button again to tap it last');
    }
  } catch (e) { if (!/nostart/.test(String(e))) log('(run)', '(test)', 'FAIL', 'threw: ' + String(e && e.stack || e).slice(0, 400)); }
  await Promise.all(pending).catch(() => {});
  await ctx.close().catch(() => {});
  return rows;
}

/* ═══ explicit flows: the buttons that send, pay or sign, run with good input so their real handler reaches the server mock ═══ */
export function flowRunner(o){
  /* o: { site, user, kind, pg, rows } — step(flow, name, fn): fn returns a string (what happened) or throws; a page error, a blocking
     dialog or a broken asset during the step fails it; a failed step leaves a screenshot */
  const errs = [], dialogs = [], assets = [];
  o.pg.on('pageerror', e => errs.push(String(e.message || e).slice(0, 200)));
  o.pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon|net::ERR_|status of 4\d\d/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
  o.pg.on('dialog', d => { dialogs.push(d.type() + ': ' + d.message().slice(0, 100)); d.dismiss().catch(() => {}); });
  o.pg.on('response', rs => { try { const u = new URL(rs.url()); if (rs.status() >= 400 && o.isLocal && o.isLocal(u) && !/favicon/.test(u.pathname) && !(o.okStatus && o.okStatus(u, rs.status(), rs.request()))) assets.push(rs.status() + ' ' + u.pathname.slice(0, 80)); } catch (e) {} });
  let n = 0;
  return async function step(flow, name, fn){
    const t0 = Date.now(), e0 = errs.length, d0 = dialogs.length, a0 = assets.length; let ok = false, why = '';
    try { const r = await fn(); ok = r !== false; why = typeof r === 'string' ? r : ''; } catch (e) { why = String(e && e.message || e).split('\n')[0].slice(0, 260); }
    const extra = errs.slice(e0).map(x => 'JS ERROR: ' + x).concat(dialogs.slice(d0).map(x => 'BLOCKING DIALOG: ' + x), assets.slice(a0).map(x => 'HTTP ' + x));
    const res = ok && !extra.length ? 'OK' : 'FAIL';
    const row = { user: o.user, kind: o.kind, screen: 'Flow: ' + flow, control: name, result: res, why: (why || (ok ? 'done' : 'did not happen')) + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)' + (extra.length ? ' · ' + extra.slice(0, 3).join(' · ') : ''), at: Date.now() };
    if (res === 'FAIL') { const f = path.join(SHOTS, [o.site, o.kind, 'flow', String(++n).padStart(2, '0'), (flow + '_' + name).replace(/[^A-Za-z0-9]+/g, '_').slice(0, 60)].join('_') + '.png'); await o.pg.screenshot({ path: f }).catch(() => {}); row.shot = f; }
    o.rows.push(row);
    console.log('  ' + (res === 'OK' ? '✓' : '✗') + ' [' + o.user + '/' + o.kind + '] Flow: ' + flow + ' · ' + name + ' · ' + row.why.slice(0, 300));
    return res === 'OK';
  };
}
export async function until(f, ms){ const t0 = Date.now(); while (Date.now() - t0 < (ms || 15000)) { let v = null; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; }

/* ═══ the report: one table per site — screen → button label → result ═══ */
export function report(site, runs){
  const all = runs.flatMap(r => r.rows);
  fs.writeFileSync(path.join(SHOTS, 'crawl_' + site + '.json'), JSON.stringify(all, null, 1));
  const esc = x => String(x == null ? '' : x).replace(/\|/g, '/').replace(/\s+/g, ' ');
  console.log('\n## ' + site + ' — every control, screen → button → result\n');
  console.log('| device | screen | button | result | what happened |\n|---|---|---|---|---|');
  for (const r of all) console.log(`| ${r.kind} | ${esc(r.screen).slice(0, 70)} | ${esc(r.control).slice(0, 50)} | ${r.result} | ${esc(r.why).slice(0, 160)}${r.shot ? ' (screenshot: ' + r.shot + ')' : ''} |`);
  console.log('\n| ' + site + ' | device | controls found | tapped / checked | passed | failed | skipped (reason given) | notes |\n|---|---|---|---|---|---|---|---|');
  let fails = 0;
  for (const r of runs) {
    const rows = r.rows.filter(x => !/^Flow: /.test(x.screen) && x.control !== '(the screen itself)');
    const t = rows.filter(x => x.result === 'OK' || x.result === 'FAIL'), f = r.rows.filter(x => x.result === 'FAIL');
    fails += f.length;
    const flows = r.rows.filter(x => /^Flow: /.test(x.screen));
    console.log(`| ${r.label || r.user} | ${r.kind} | ${rows.length} | ${t.length} | ${t.filter(x => x.result === 'OK').length} | ${t.filter(x => x.result === 'FAIL').length} | ${rows.filter(x => x.result === 'SKIP').length} | ${rows.filter(x => x.result === 'NOTE').length} |`);
    console.log(`| ${r.label || r.user} | ${r.kind} flows (send / pay / sign) | ${flows.length} steps | ${flows.length} | ${flows.filter(x => x.result === 'OK').length} | ${flows.filter(x => x.result === 'FAIL').length} | 0 | 0 |`);
    const scr = r.rows.filter(x => x.control === '(the screen itself)');
    console.log(`| ${r.label || r.user} | ${r.kind} screens | ${scr.length} screens | ${scr.length} | ${scr.filter(x => x.result === 'OK').length} | ${scr.filter(x => x.result === 'FAIL').length} | 0 | 0 |`);
  }
  const bad = all.filter(x => x.result === 'FAIL');
  if (bad.length) { console.log('\n### FAILURES (' + site + ')\n'); for (const x of bad) console.log(`- [${x.kind}] ${x.screen} → ${x.control}: ${x.why}${x.shot ? ' — ' + x.shot : ''}`); }
  console.log('\nCRAWL ' + site + ': ' + all.filter(x => x.result === 'OK').length + ' OK · ' + bad.length + ' FAIL · ' + all.filter(x => x.result === 'SKIP').length + ' skipped · ' + all.filter(x => x.result === 'NOTE').length + ' notes');
  return fails;
}
