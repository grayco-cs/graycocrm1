/* ============================================================================
   GrayCo — 🏛 PLANNING PIPELINE: one reader per agenda platform (patch PLANSCAN).   netlify/functions/_lib/planscan-adapters.js

   list(src, place, ctx) → the recent meetings of the bodies that matter (planning commission, board of zoning appeals, design review,
   council / commission / aldermen …) as documents:
     { id, body, date (YYYY-MM-DD), kind: 'agenda' | 'minutes', title, url (what a person opens), fetch (what is read; '' = items only),
       items: [{ text, url, caseNo, status }] (when the platform gives the agenda items as data — Legistar) }
   Platforms: legistar (webapi.legistar.com/v1/<client>/events + eventitems: the items as data, no PDF), civicclerk
   (<client>.api.civicclerk.com/v1/Events: the agenda / minutes PDFs), primegov (<client>.primegov.com/api/v2/PublicPortal),
   agendacenter (CivicPlus <site>/AgendaCenter: one table per body, ViewFile/Agenda|Minutes/_MMDDYYYY-N), granicus
   (<client>.granicus.com/ViewPublisherRSS.php?view_id=N), municode (<client>.municodemeetings.com) and page (any page that links
   its agenda PDFs). BoardDocs needs a browser: not read (the coverage report says so).
   Every request goes through ctx.get(url, { json, bin }) — robots.txt, one request at a time per site, a size cap (plan-scan.js).
   Pure parsers are exported for the tests (recorded / made-up pages, no network).
   ========================================================================== */
'use strict';
const PS = require('./planscan.js');
const { s, low, arr, obj, clip } = PS;

function ymd(d){ const t = Date.parse(d); return isFinite(t) ? new Date(t).toISOString().slice(0, 10) : ''; }
function htmlText(h){ return s(h).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;|&thinsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;|&#8217;/g, "'").replace(/&mdash;|&ndash;/g, '-').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&[a-z]+;/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim(); }
function abs(href, base){ try { return new URL(s(href).replace(/&amp;/g, '&'), base).href; } catch (e) { return ''; } }
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
function dateIn(t){
  const x = s(t); let m = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(x); if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2}|\d{2})\b/.exec(x); if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2); }
  m = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/i.exec(x); if (m) return m[3] + '-' + ('0' + MON[low(m[1]).slice(0, 3)]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
  m = /\b(\d{2})(\d{2})(20\d{2})\b/.exec(x); if (m && +m[1] <= 12 && +m[2] <= 31) return m[3] + '-' + m[1] + '-' + m[2];
  return '';
}
const GENERIC_CAT = /^(agendas?|meetings?|minutes|agendas? (and|&) minutes|public meetings?|calendar)$/i;
function bodyOk(name){ const n = s(name); return GENERIC_CAT.test(n) || PS.bodyRelevant(n); }
function inWindow(date, ctx){ const d = s(date); return !!d && d >= s(ctx.from) && d <= s(ctx.to); }

/* ── Legistar: the items as data ── */
async function legistar(src, place, ctx){
  const c = encodeURIComponent(s(src.client)), base = 'https://webapi.legistar.com/v1/' + c;
  const q = "?$filter=EventDate+ge+datetime'" + ctx.from + "'+and+EventDate+le+datetime'" + ctx.to + "'&$orderby=EventDate+desc&$top=60";
  const r = await ctx.get(base + '/events' + q, { json: true });
  if (!Array.isArray(r.json)) throw new Error('Legistar answered ' + (r.status || 'nothing'));
  const evs = r.json.filter(e => bodyOk(e.EventBodyName) && (!arr(src.bodies).length || arr(src.bodies).some(b => low(b) === low(e.EventBodyName)) || /planning|zoning|council|commission|aldermen|design|adjust/i.test(e.EventBodyName)));
  const docs = [];
  for (const e of evs.slice(0, ctx.maxEvents || 12)) {
    const it = await ctx.get(base + '/events/' + e.EventId + '/eventitems?AgendaNote=1&MinutesNote=1&Attachments=0', { json: true });
    docs.push(legistarDoc(e, Array.isArray(it.json) ? it.json : [], src));
  }
  return docs;
}
function legistarDoc(e, items, src){
  const minutes = !!e.EventMinutesFile && /final|approved/i.test(s(e.EventMinutesStatusName) || 'final');
  let section = '';
  const out = [];
  arr(items).forEach(i => {
    const title = s(i.EventItemTitle), file = s(i.EventItemMatterFile);
    if (!file && title.length < 120 && !/\d{3,}/.test(title)) { section = title; return; }   /* a heading ("Bills on Second Reading") */
    const status = [s(i.EventItemActionName), s(i.EventItemPassedFlagName), s(i.EventItemAgendaNote), s(i.EventItemMinutesNote), section].filter(Boolean).join(' · ');
    out.push({ text: title + (status ? ' [' + status + ']' : ''), url: s(i.EventItemMatterId) && src.client ? 'https://' + s(src.client) + '.legistar.com/LegislationDetail.aspx?ID=' + i.EventItemMatterId + '&GUID=' + s(i.EventItemMatterGuid) : '', caseNo: file });
  });
  return { id: 'leg:' + e.EventId + ':' + (minutes ? 'm' : 'a'), body: s(e.EventBodyName), date: ymd(e.EventDate), kind: minutes ? 'minutes' : 'agenda', title: s(e.EventBodyName) + ' ' + ymd(e.EventDate),
    url: s(e.EventInSiteURL) || s(e.EventAgendaFile), fetch: '', items: out, hashBasis: JSON.stringify(out.map(x => x.text)) };
}

/* ── CivicClerk: the agenda / minutes PDFs of each event ── */
async function civicclerk(src, place, ctx){
  const c = s(src.client), api = 'https://' + c + '.api.civicclerk.com/v1';
  const r = await ctx.get(api + "/Events?$filter=startDateTime+ge+" + ctx.from + "T00:00:00Z+and+startDateTime+le+" + ctx.to + "T23:59:59Z&$orderby=startDateTime+desc&$top=50", { json: true });
  if (!r.json || !Array.isArray(r.json.value)) throw new Error('CivicClerk answered ' + (r.status || 'nothing'));
  /* NEARPLAN: it answers 15 meetings a page (newest first), so a full calendar hid every meeting that already has papers: the next pages too */
  let all = r.json.value, next = s(r.json['@odata.nextLink']);
  for (let n = 0; next && n < 6; n++) { if (next.indexOf('https://' + c + '.api.civicclerk.com/') !== 0) break; const g = await ctx.get(next, { json: true }); if (!g.json || !Array.isArray(g.json.value)) break; all = all.concat(g.json.value); next = s(g.json['@odata.nextLink']); }
  return civicclerkDocs(all, c);
}
function civicclerkDocs(events, c){
  const docs = [];
  arr(events).forEach(e => {
    const body = s(e.eventName) || s(e.categoryName); if (!bodyOk(body) && !bodyOk(e.categoryName)) return;
    const files = arr(e.publishedFiles), pick = t => files.find(f => low(f.type) === t);
    const f = pick('minutes') || pick('agenda') || pick('agenda packet'); if (!f) return;
    const kind = low(f.type) === 'minutes' ? 'minutes' : 'agenda';
    docs.push({ id: 'cc:' + c + ':' + f.fileId, body: clip(body.replace(/\s+meeting$/i, ''), 80), date: ymd(e.startDateTime), kind, title: clip(s(f.name) || body, 120),
      url: 'https://' + c + '.portal.civicclerk.com/event/' + e.id + '/files', fetch: 'https://' + c + '.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=' + f.fileId + ',plainText=false)' });
  });
  return docs;
}

/* ── PrimeGov ── */
async function primegov(src, place, ctx){
  const c = s(src.client), base = 'https://' + c + '.primegov.com';
  const up = await ctx.get(base + '/api/v2/PublicPortal/ListUpcomingMeetings', { json: true });
  const past = await ctx.get(base + '/api/v2/PublicPortal/ListArchivedMeetings?year=' + s(ctx.to).slice(0, 4), { json: true });
  if (!Array.isArray(up.json) && !Array.isArray(past.json)) throw new Error('PrimeGov answered ' + (up.status || 'nothing'));
  return primegovDocs(arr(up.json).concat(arr(past.json)), base).filter(d => inWindow(d.date, { from: ctx.from, to: ctx.to }));
}
function primegovDocs(meetings, base){
  const docs = [];
  arr(meetings).forEach(m => {
    const body = s(m.title); if (!bodyOk(body)) return;
    const dl = arr(m.documentList), d = dl.find(x => /minutes/i.test(x.templateName)) || dl.find(x => /agenda/i.test(x.templateName) && !/packet/i.test(x.templateName)) || dl[0]; if (!d) return;
    const kind = /minutes/i.test(d.templateName) ? 'minutes' : 'agenda';
    const html = d.compileOutputType === 3 || /html/i.test(s(d.compileOutputType));
    docs.push({ id: 'pg:' + d.templateId, body: clip(body, 80), date: ymd(m.dateTime || m.date), kind, title: clip(body + ' — ' + s(d.templateName), 120),
      url: base + '/Portal/Meeting?meetingTemplateId=' + d.templateId, fetch: html ? base + '/Portal/Meeting?meetingTemplateId=' + d.templateId : base + '/Public/CompiledDocument?meetingTemplateId=' + d.templateId + '&compileOutputType=1' });
  });
  return docs;
}

/* ── CivicPlus Agenda Center ── */
async function agendacenter(src, place, ctx){
  const r = await ctx.get(src.url);
  if (r.status !== 200) throw new Error('Agenda Center answered ' + (r.status || 'nothing'));
  return agendaCenterDocs(r.text, src.url).filter(d => inWindow(d.date, ctx));
}
function agendaCenterDocs(html, base){
  const H = s(html), docs = [];
  const parts = H.split(/<div[^>]+class="[^"]*\blisting\b[^"]*"[^>]*id="cat(\d+)"/i);
  for (let i = 1; i < parts.length; i += 2) {
    const blk = parts[i + 1] || '', cat = htmlText((/<h2[^>]*>([\s\S]*?)<\/h2>/i.exec(blk) || [])[1]);
    if (!bodyOk(cat)) continue;
    const rows = blk.split(/<tr\b[^>]*class="[^"]*catAgendaRow/i).slice(1);
    rows.forEach(row => {
      const a = /href="([^"]*\/AgendaCenter\/ViewFile\/Agenda\/_(\d{8})-(\d+))"/i.exec(row); if (!a) return;
      const mi = /href="([^"]*\/AgendaCenter\/ViewFile\/Minutes\/_\d{8}-\d+)"/i.exec(row);
      const date = dateIn(a[2]), title = clip(htmlText((/<p>\s*<a[^>]*>([\s\S]*?)<\/a>/i.exec(row) || [])[1]) || cat, 120);
      const body = GENERIC_CAT.test(cat) ? (bodyFromTitle(title) || cat) : cat;
      if (GENERIC_CAT.test(cat) && !bodyOk(body)) return;
      if (mi) docs.push({ id: 'ac:' + abs(mi[1], base), body, date, kind: 'minutes', title: title + ' (minutes)', url: abs(mi[1], base), fetch: abs(mi[1], base) });
      docs.push({ id: 'ac:' + abs(a[1], base), body, date, kind: 'agenda', title, url: abs(a[1], base), fetch: abs(a[1], base) });
    });
  }
  return docs;
}
function bodyFromTitle(t){ const m = /(planning commission|planning (and|&) zoning|industrial development board|board of (zoning )?(adjustment|appeals)|design review[\w ]*|city council|board of (mayor and )?aldermen|county commission|quorum court|historic zoning commission)/i.exec(s(t)); return m ? m[1].replace(/\b\w/g, c => c.toUpperCase()) : ''; }

/* ── Granicus (the publisher's RSS) ── */
async function granicus(src, place, ctx){
  const r = await ctx.get('https://' + s(src.client) + '.granicus.com/ViewPublisherRSS.php?view_id=' + encodeURIComponent(s(src.viewId)) + '&mode=agendas');
  if (r.status !== 200) throw new Error('Granicus answered ' + (r.status || 'nothing'));
  return granicusDocs(r.text).filter(d => inWindow(d.date, ctx));
}
function granicusDocs(xml){
  const docs = [];
  s(xml).split(/<item>/i).slice(1).forEach(it => {
    const g = t => htmlText(((new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>', 'i')).exec(it) || [])[1] || '').replace(/^<!\[CDATA\[|\]\]>$/g, '');
    const title = g('title'), link = g('link'), date = dateIn(title) || ymd(g('pubDate'));
    const body = bodyFromTitle(title) || title.replace(/\s*[-–]\s*\w+ \d{1,2},? \d{4}.*$/, '');
    if (!link || !bodyOk(body)) return;
    docs.push({ id: 'gr:' + link, body: clip(body, 80), date, kind: /minutes/i.test(title) ? 'minutes' : 'agenda', title: clip(title, 120), url: link, fetch: link });
  });
  return docs;
}

/* ── a page that links its agenda PDFs (also Municode Meetings) ── */
async function page(src, place, ctx){
  const url = src.platform === 'municode' ? 'https://' + s(src.client) + '.municodemeetings.com/' : s(src.url);
  const r = await ctx.get(url);
  if (r.status !== 200) throw new Error('The page answered ' + (r.status || 'nothing'));
  return pageDocs(r.text, url, src.body).filter(d => inWindow(d.date, ctx));
}
/* NEARPLAN: CivicPlus Archive Center (Bartlett): one <select> per kind of paper; an item says only its month, so its meeting day is read
   from the paper itself */
async function archive(src, place, ctx){
  const r = await ctx.get(src.url); if (r.status !== 200) throw new Error('The Archive Center answered ' + (r.status || 'nothing'));
  return archiveDocs(r.text, src.url, ctx);
}
function archiveDocs(html, base, ctx){
  const docs = [], from = s(ctx.from).slice(0, 7), to = s(ctx.to).slice(0, 7);
  s(html).replace(/<select\b[\s\S]*?<\/select>/gi, (sel, at) => {
    const head = htmlText(s(html).slice(Math.max(0, at - 700), at)).split('\n').map(x => x.trim()).filter(Boolean).pop() || '', m = /(?:^|\s)([A-Z][A-Za-z &]+?) (Agendas|Minutes):?$/.exec(head); if (!m) return sel;
    const body = bodyFromTitle(m[1]) || (/((?:Industrial Development|Design Review|Historic Preservation) (?:Board|Commission))/.exec(m[1]) || [])[1] || ''; if (!body || /historic/i.test(body) || !bodyOk(body)) return sel;
    const kind = m[2] === 'Minutes' ? 'minutes' : 'agenda'; let n = 0;
    sel.replace(/<option[^>]*value="1_0_0_(\d+)"[^>]*>([^<]*)/gi, (o, id, t) => { const w = /(January|February|March|April|May|June|July|August|September|October|November|December)[^0-9]*(20\d\d)/i.exec(t); if (!w || n >= 3) return o; const mo = w[2] + '-' + ('0' + MON[low(w[1]).slice(0, 3)]).slice(-2);
      if (mo < from || mo > to) return o; n++; const u = abs('/ArchiveCenter/ViewFile/Item/' + id, base); docs.push({ id: 'ar:' + id, body, date: '', month: mo, kind, title: clip(htmlText(t), 120), url: u, fetch: u }); return o; });
    return sel;
  });
  return docs;
}
/* NEARPLAN: a list of meetings, each on its own page with its papers (Munford) */
async function meetings(src, place, ctx){
  const url = s(src.url).replace('{Y}', s(ctx.year) || s(ctx.to).slice(0, 4)), r = await ctx.get(url); if (r.status !== 200) throw new Error('The page answered ' + (r.status || 'nothing'));
  const list = [], seen = {}; s(r.text).replace(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi, (m, h, t) => { const x = htmlText(t), d = dateIn(x), u = abs(h, url), b = bodyFromTitle(x); if (d && b && bodyOk(b) && inWindow(d, ctx) && !seen[u] && new URL(u).host === new URL(url).host) { seen[u] = 1; list.push({ u, d, b, x }); } return m; });
  const docs = [];
  for (const it of list.slice(0, 4)) { const g = await ctx.get(it.u); if (g.status !== 200) continue; meetingDocs(g.text, it).forEach(d => docs.push(d)); }
  return docs;
}
function meetingDocs(html, it){
  const docs = []; s(html).replace(/<a\b[^>]*href\s*=\s*["']([^"']+\.pdf)["'][^>]*>/gi, (m, h) => { const u = abs(h, it.u), k = /minutes/i.test(h) ? 'minutes' : /agenda|packet/i.test(h) ? 'agenda' : ''; if (k && !docs.some(d => d.fetch === u)) docs.push({ id: 'mt:' + u, body: it.b, date: it.d, kind: k, title: clip(it.x + (k === 'minutes' ? ' (minutes)' : ''), 120), url: it.u, fetch: u }); return m; });
  return docs;
}
/* "Nov 11 – Planning Commission Agenda" with the year only in its address (…/uploads/2026/10/…) */
function yearlessDate(text, url){ const m = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})\b/i.exec(s(text)), y = /\/(20\d\d)\/(\d\d)\//.exec(s(url)); if (!m || !y) return ''; const mo = MON[low(m[1]).slice(0, 3)]; return (+y[1] + (mo < +y[2] - 6 ? 1 : 0)) + '-' + ('0' + mo).slice(-2) + '-' + ('0' + m[2]).slice(-2); }
function pageDocs(html, base, body0){
  const H = s(html), docs = [], seen = {};
  const bh = /<base\b[^>]*href\s*=\s*["']([^"']+)["']/i.exec(H); if (bh) base = abs(bh[1], base) || base;   /* NEARPLAN: Tipton County's page says its links start at the site's front door */
  const re = /<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi; let m;
  while ((m = re.exec(H)) && docs.length < 80) {
    const url = abs(m[1], base), text = htmlText(m[2]);
    if (!url || seen[url]) continue;
    const post = (() => { try { return new URL(url).host === new URL(base).host && /\b(agenda|minutes)\b/i.test(text) && !!dateIn(text + ' ' + url); } catch (e) { return false; } })();   /* PLANSCAN2: an agenda posted as its own page (Batesville) */
    if (!post && !/\.pdf(\?|$)|DocumentCenter\/View|ViewFile|\/Download|blob\.core|GetMeetingFile|AgendaViewer|MinutesViewer/i.test(url)) continue;
    const near = htmlText(H.slice(Math.max(0, m.index - 400), m.index + m[0].length + 100));
    const what = text + ' ' + decodeURIComponent(url.split('/').pop() || '');
    if (!/agenda|minutes|packet/i.test(what) && !(/^\s*(download|view|pdf|here|click here|open)?\s*$/i.test(text) && /agenda|minutes|packet/i.test(near.slice(-200)))) continue;   /* the link itself says agenda / minutes (or is a bare "Download" next to one) */
    const row = body0 ? (htmlText(H.slice(Math.max(0, m.index - 400), m.index)).match(/\d{1,2}\/\d{1,2}\/20\d\d/g) || []).pop() : '';   /* NEARPLAN: Covington: the meeting day stands before its AGENDA link */
    const date = dateIn(what) || (row ? dateIn(row) : '') || dateIn(decodeURIComponent(url)) || yearlessDate(text, url) || dateIn(near.slice(-300));
    const body = bodyFromTitle(what) || s(body0) || bodyFromTitle(near) || 'Agenda';
    if (!bodyOk(body)) continue;
    seen[url] = 1;
    docs.push({ id: 'pg:' + url, body, date, kind: /minutes/i.test(what) ? 'minutes' : 'agenda', title: clip(text || body, 120), url, fetch: url });
  }
  return docs;
}

const BY = { legistar, civicclerk, primegov, agendacenter, granicus, municode: page, page, archive, meetings };
async function list(src, place, ctx){
  const f = BY[s(src.platform)]; if (!f) throw new Error((PS.PLATFORMS[s(src.platform)] || s(src.platform) || 'This platform') + ' is not read yet');
  if (!arr(src.also).length) return f(src, place, ctx);
  /* NEARPLAN: several pages for one place (planning commission + zoning appeals …): one that fails does not stop the others */
  let docs = [], ok = 0, err = null;
  for (const x of [src].concat(arr(src.also))) { try { docs = docs.concat(await BY[s(x.platform)](x, place, ctx)); ok++; } catch (e) { err = err || e; } }
  if (!ok) throw err; const seen = {}; docs = docs.filter(d => !seen[d.fetch || d.id] && (seen[d.fetch || d.id] = 1)); if (err) docs.warn = 'one of its pages: ' + s(err.message); return docs;
}
module.exports = { list, legistarDoc, civicclerkDocs, primegovDocs, agendaCenterDocs, granicusDocs, pageDocs, archiveDocs, meetingDocs, yearlessDate, htmlText, dateIn, bodyOk, bodyFromTitle, BY };
