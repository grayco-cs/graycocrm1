/* ============================================================================
   GrayCo CRM — CLAIMS MAIL.   /claimbox-ui.js   (patch CLAIMBOX)
   1. "Claims mail": every e-mail to claims@ and every answer of ours in one list (All, Needs a look, New claims, Replies, Estimates, Documents, Our answers, Junk),
      search, unread, the mail beside the list, its files open in place.
   2. On a claim: one conversation, oldest first, with the box to answer under it. A person writes and presses Send; an estimate or invoice attached keeps the
      second approval. Answers go to the adjuster on the claim; when the mail came from another address the person picks.
   3. For admins: "In claims@ but not in the CRM" (claim-inbox?missing=1).
   Staff with claim access; the lists are the ones the claims app already holds. No timers.
   ========================================================================== */
(function(W, D){
'use strict';
if (W._gcClaimBox) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function G(){ return W._gcClaims; }
function crm(){ return W._crm || {}; }
function me(){ var e = ''; try { e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email()); } catch (x) {} return arr(crm().users).filter(function(u){ return e && u && low(u.email) === e; })[0] || { email: e, name: e.split('@')[0] }; }
function admin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function when(v){ var d = new Date(v), n = new Date(); if (isNaN(d)) return ''; var t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === n.toDateString() ? t : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + t; }
function titleOf(c){ try { return G().ext.claimTitle(c); } catch (e) { return s(c && c.insured) || 'Claim'; } }
var EST = /^(xactimate|esx)$/, SKE = /^(xactimate|esx|sketch)$/;

/* ══ THE LISTS ═══════════════════════════════════════════════════════════════════════════════════ */
function visibleIds(){ var o = {}; arr(G().visible()).forEach(function(c){ o[c.id] = c; }); return o; }
function inRow(x, C){ var c = x.match && C[x.match.claimId]; return { id: x.id, dir: 'in', at: s(x.at), who: s(x.from && (x.from.name || x.from.email)), addr: low(x.from && x.from.email), subject: s(x.subject) || '(no subject)', text: s(x.text), files: arr(x.files), skipped: arr(x.skipped), st: x.status, claim: c || null, x: x }; }
function outRow(o, C){ return { id: o.id, dir: 'out', at: s(o.sentAt || o.createdAt), who: 'To ' + (s(o.to) || 'the program'), addr: '', subject: s(o.subject || o.what) || 'Update', text: s(o.text), files: arr(o.files), skipped: [], st: o.status, claim: C[o.claimId] || null, o: o }; }
function rows(){
  var C = visibleIds(), l = arr(G().inbox.list()).filter(function(x){ return x && !x.deleted && !(x.match && x.match.claimId && /^(matched|applying|applied)$/.test(x.status) && !C[x.match.claimId]); }).map(function(x){ return inRow(x, C); });
  return l.concat(arr(G().outbox()).filter(function(o){ return o && o.program === 'email' && C[o.claimId]; }).map(function(o){ return outRow(o, C); })).sort(function(a, b){ return a.at < b.at ? 1 : -1; });
}
function junk(r){ return /^(auto|held|ignored)$/.test(r.st); }
var F = [
  ['need', 'Needs a look', function(r){ return r.dir === 'in' && /^(to-match|loading)$/.test(r.st); }],
  ['all', 'All', function(r){ return !junk(r); }],
  ['new', 'New claims', function(r){ return r.dir === 'in' && r.st === 'lead'; }],
  ['reply', 'Replies', function(r){ return r.dir === 'in' && /^(matched|applying|applied)$/.test(r.st); }],
  ['est', 'Estimates', function(r){ return !junk(r) && r.files.some(function(f){ return EST.test(f.kind); }); }],
  ['docs', 'Documents', function(r){ return !junk(r) && r.files.some(function(f){ return !EST.test(f.kind); }); }],
  ['out', 'Our answers', function(r){ return r.dir === 'out'; }],
  ['junk', 'Junk', junk]
];
var RD = null; function readMap(){ if (RD) return RD; try { RD = JSON.parse(localStorage.getItem('gc_claimbox_read') || 'null'); } catch (e) {} if (!RD) { RD = { since: new Date().toISOString(), ids: {} }; save(); } return RD; }
function save(){ try { var k = Object.keys(RD.ids); if (k.length > 600) k.slice(0, k.length - 600).forEach(function(i){ delete RD.ids[i]; }); localStorage.setItem('gc_claimbox_read', JSON.stringify(RD)); } catch (e) {} }
function unread(r){ var m = readMap(); return r.dir === 'in' && !junk(r) && r.at > m.since && !m.ids[r.id]; }
function seen(id){ var m = readMap(); if (!m.ids[id]) { m.ids[id] = 1; save(); } }
function tag(r){
  if (r.dir === 'out') return { sent: ['ok', 'Sent'], approval: ['warn', 'Waits for approval'], failed: ['bad', 'Not sent'], denied: ['bad', 'Stopped'], 'needs-access': ['warn', 'Not switched on'] }[r.st] || ['', 'Sending'];
  if (r.st === 'loading') return ['warn', 'Still loading']; if (s(r.x.sender && r.x.sender.label)) return [/not confirmed|not the adjuster/i.test(r.x.sender.label) ? 'bad' : 'warn', s(r.x.sender.label)];
  return r.st === 'to-match' ? ['warn', 'Needs a claim'] : r.st === 'lead' ? ['info', 'New claim'] : r.st === 'auto' ? ['mut', 'Automatic reply'] : r.st === 'held' ? ['bad', 'Held'] : r.st === 'ignored' ? ['mut', 'Put away'] : null;
}

/* ══ THE PAGE ════════════════════════════════════════════════════════════════════════════════════ */
function css(){
  if (D.getElementById('gc-cbx-css')) return; var st = D.createElement('style'); st.id = 'gc-cbx-css';
  st.textContent = '.cbx-top{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}.cbx-top .gcbb-chips{flex:1 1 420px;flex-wrap:wrap}.cbx-top .gcbb-chip{min-height:40px}.cbx-top input{flex:0 1 280px;min-height:44px;font-size:16px}' +
    '.cbx-two{display:grid;grid-template-columns:minmax(300px,400px) minmax(0,1fr);gap:14px;align-items:start}.cbx-l{border:1px solid var(--line);border-radius:12px;background:#fff;overflow:hidden}.cbx-r{border:1px solid var(--line);border-radius:12px;background:#fff;padding:18px;min-height:200px;min-width:0}' +
    '.cbx-row{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid var(--line);background:none;padding:12px 14px;font:14px/1.4 Inter,Arial,sans-serif;color:#1f1d1a;cursor:pointer;box-sizing:border-box}.cbx-row:last-child{border-bottom:0}.cbx-row:hover{background:#faf8f4}.cbx-row.on{background:#fdf6e7}.cbx-row:focus-visible{outline:3px solid #1f1d1a;outline-offset:-3px}.cbx-row .h{display:flex;gap:8px;align-items:baseline}.cbx-row .h b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}.cbx-row .h time{color:#57534e;font-size:13px;white-space:nowrap}.cbx-row .sub{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cbx-row .sn{display:block;color:#57534e;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cbx-row.un .h b,.cbx-row.un .sub{font-weight:800}.cbx-row.un .h b:before{content:"";display:inline-block;width:9px;height:9px;border-radius:50%;background:#c98a0c;margin-right:7px}.cbx-row .ft{display:flex;gap:6px;flex-wrap:wrap;margin-top:5px}' +
    '.cbx-m h2{margin:0 0 6px;font-size:19px;line-height:1.3;overflow-wrap:anywhere}.cbx-m .meta{color:#57534e;font-size:14px;overflow-wrap:anywhere}.cbx-body{white-space:pre-wrap;overflow-wrap:anywhere;font-size:15px;line-height:1.55;margin:14px 0;max-width:72ch}.cbx-files{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.cbx-files .gcbb-btn{min-height:44px;max-width:100%;white-space:normal;text-align:left}' +
    '.cbx-msg{padding:14px 0;border-top:1px solid var(--line)}.cbx-msg:first-of-type{border-top:0}.cbx-msg .h{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}.cbx-msg .h b{font-size:15px}.cbx-msg .h span{color:#57534e;font-size:13px}.cbx-msg .cbx-body{margin:6px 0 0}.cbx-msg.out{padding-left:14px;margin-left:0;background:#faf8f4;padding-right:14px}.cbx-msg details summary{cursor:pointer;color:#57534e;font-size:14px;padding:6px 0}' +
    '.cbx-w{border-top:2px solid #1f1d1a;margin-top:8px;padding-top:14px}.cbx-w textarea{width:100%;box-sizing:border-box;min-height:130px;font-size:16px;line-height:1.5}.cbx-q{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.cbx-q .gcbb-btn{min-height:40px}.cbx-to{font-size:14px;margin:0 0 8px}.cbx-to label{display:flex;gap:8px;align-items:center;min-height:40px}.cbx-to input{width:18px;height:18px}.cbx-att{max-height:230px;overflow:auto;border:1px solid var(--line);border-radius:9px;padding:4px 12px;margin:8px 0}.cbx-att label{display:flex;gap:10px;align-items:center;min-height:40px;font-size:14px}.cbx-att input{width:18px;height:18px;flex:none}.cbx-sig{color:#57534e;font-size:13px;white-space:pre-line;margin:8px 0}' +
    '.cbx-none{padding:28px 16px;color:#57534e;text-align:center;font-size:15px}@media(max-width:820px){.cbx-two{grid-template-columns:1fr}.cbx-two.open .cbx-l{display:none}.cbx-two:not(.open) .cbx-r{display:none}.cbx-top input{flex:1 1 100%}.cbx-w .gcbb-btn.pri{width:100%;min-height:48px}}@media(min-width:821px){.cbx-back{display:none}}';
  (D.head || D.documentElement).appendChild(st);
}
function pick(A){ var l = rows(); if (!A.S.boxF) A.S.boxF = l.some(F[0][2]) ? 'need' : 'all'; return l; }
/* the row of choices on top (also over the "Needs a look" cards) */
function bar(A){
  css(); var l = pick(A), f = A.S.boxF;
  return '<div class="cbx-top"><span class="gcbb-chips" role="tablist">' + F.map(function(x){ var n = l.filter(x[2]), u = n.filter(unread).length; if (!n.length && x[0] !== 'all' && x[0] !== f) return ''; return '<button class="gcbb-chip' + (f === x[0] ? ' on' : '') + '" role="tab" aria-selected="' + (f === x[0]) + '" data-a="cbxf" data-v="' + x[0] + '">' + x[1] + ' ' + n.length + (u && x[0] !== 'need' ? ' (' + u + ' new)' : '') + '</button>'; }).join('') + '</span>' +
    (f === 'need' ? '' : '<input class="gcbb-in" type="search" data-cbxq="1" placeholder="Search sender, subject, words" aria-label="Search the claims mail" value="' + esc(A.S.boxQ) + '">') + '</div>';
}
function shown(A){ var q = low(A.S.boxQ), f = F.filter(function(x){ return x[0] === A.S.boxF; })[0] || F[1]; return pick(A).filter(f[2]).filter(function(r){ return !q || low([r.who, r.addr, r.subject, r.text, r.files.map(function(y){ return y.name; }).join(' '), r.claim ? titleOf(r.claim) + ' ' + s(r.claim.claimNumber) : ''].join(' ')).indexOf(q) >= 0; }); }
function listHtml(A){
  var l = shown(A), n = A.S.boxN || 60; if (!l.length) return '<div class="cbx-none">' + (s(A.S.boxQ) ? 'Nothing found for "' + esc(A.S.boxQ) + '".' : 'No e-mails here.') + '</div>';
  return l.slice(0, n).map(function(r){ var t = tag(r); return '<button class="cbx-row' + (unread(r) ? ' un' : '') + (A.S.boxId === r.id ? ' on' : '') + '" data-a="cbxopen" data-v="' + esc(r.id) + '"><span class="h"><b>' + esc(r.who) + '</b><time>' + esc(when(r.at)) + '</time></span><span class="sub">' + esc(r.subject) + '</span><span class="sn">' + esc(r.text.replace(/\s+/g, ' ').slice(0, 140)) + '</span>' +
      (t || r.claim || r.files.length ? '<span class="ft">' + (t ? '<span class="gcbb-tag ' + t[0] + '">' + esc(t[1]) + '</span>' : '') + (r.claim ? '<span class="gcbb-tag mut">' + esc(titleOf(r.claim)) + '</span>' : '') + (r.files.some(function(f){ return EST.test(f.kind); }) ? '<span class="gcbb-tag info">Estimate</span>' : r.files.length ? '<span class="gcbb-tag mut">' + r.files.length + ' file' + (r.files.length === 1 ? '' : 's') + '</span>' : '') + '</span>' : '') + '</button>'; }).join('') +
    (l.length > n ? '<button class="cbx-row" data-a="cbxmore" style="text-align:center;font-weight:700">Show ' + Math.min(60, l.length - n) + ' more</button>' : '');
}
function files(r){ return r.files.length || r.skipped.length ? '<div class="cbx-files">' + r.files.map(function(f){ return f.ref ? '<button class="gcbb-btn" data-a="opendoc" data-v="' + esc(f.ref) + '">' + esc(f.name || 'File') + (EST.test(f.kind) ? ' (estimate)' : '') + '</button>' : '<span class="gcbb-tag">' + esc(f.name || 'File') + (f.held ? ', not opened' : '') + '</span>'; }).join('') + r.skipped.map(function(f){ return '<span class="gcbb-tag warn">' + esc(f.name) + ' was not kept: ' + esc(f.why) + '</span>'; }).join('') + '</div>' : ''; }
/* the words of this mail; the older mails quoted under it fold away */
function split(t){ var m = /\n[ \t>]*(?:On .{6,200} wrote:|-{2,} ?Original Message ?-{2,}|_{10,}|From: .+\n(?:Sent|Date): )/.exec('\n' + t); return m && m.index > 1 ? [('\n' + t).slice(1, m.index).trim(), ('\n' + t).slice(m.index).trim()] : [t, '']; }
function words(t){ var p = split(t); return '<div class="cbx-body">' + esc(p[0] || '(no text)') + '</div>' + (p[1] ? '<details><summary>Earlier messages</summary><div class="cbx-body">' + esc(p[1]) + '</div></details>' : ''); }
function hasEst(r){ return r.dir === 'in' && !(r.x.sender && r.x.sender.hold) && r.files.some(function(f){ return f.ref && EST.test(f.kind); }); }
function reading(A){
  var r = rows().filter(function(x){ return x.id === A.S.boxId; })[0]; if (!r) return '<div class="cbx-none">Pick an e-mail to read it here.</div>'; var t = tag(r), S = (r.x || {}).sender || {};
  return '<article class="cbx-m" data-mail="' + esc(r.id) + '"><button class="gcbb-btn cbx-back" data-a="cbxopen" data-v="">Back to the list</button><h2>' + esc(r.subject) + '</h2><div class="meta">' + (r.dir === 'in' ? 'From ' + esc(r.who) + (r.addr && r.addr !== low(r.who) ? ', ' + esc(r.addr) : '') : esc(r.who)) + '<br>' + esc(when(r.at)) + '</div><div class="ft" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' + (t ? '<span class="gcbb-tag ' + t[0] + '">' + esc(t[1]) + '</span>' : '') + '</div>' + words(r.text) + files(r) +
    '<div class="gcbb-bar">' + (r.claim ? '<button class="gcbb-btn pri" data-a="cbxclaim" data-v="' + esc(r.claim.id) + '">' + (r.dir === 'in' ? 'Open the claim and answer' : 'Open the claim') + '</button><span class="meta">' + esc(titleOf(r.claim)) + (r.claim.claimNumber ? ', claim ' + esc(r.claim.claimNumber) : '') + '</span>' : '') +
      (r.st === 'lead' ? (hasEst(r) ? '<button class="gcbb-btn pri" data-a="cbxmake" data-v="' + esc(r.id) + '">Make the claim from this estimate</button>' : '') + (r.x.lead && r.x.lead.id && typeof W._gcOpenLead === 'function' ? '<button class="gcbb-btn" data-a="cbxlead" data-v="' + esc(r.x.lead.id) + '">Open the new lead</button>' : '') + (mineLead(r.x) ? r.x.lead.back ? '<span class="meta">Given back. An admin gives it to somebody else.</span>' : '<button class="gcbb-btn" data-a="cbxback" data-v="' + esc(r.id) + '">Not mine, give it back</button>' : '') : '') +
      (r.dir === 'out' && r.st === 'failed' ? '<button class="gcbb-btn pri" data-a="retry" data-v="' + esc(r.id) + '">Send it again</button><span class="meta">' + esc(r.o.lastError) + '</span>' : '') +
      (r.st === 'held' && S.qid && admin() ? '<button class="gcbb-btn" data-a="mailin" data-v="' + esc(r.id) + '">Let it in</button>' : r.st === 'ignored' && !S.hold ? '<button class="gcbb-btn" data-a="mailback" data-v="' + esc(r.id) + '">Put back</button>' : '') +
      (/^(to-match|loading)$/.test(r.st) ? '<button class="gcbb-btn pri" data-a="cbxf" data-v="need">Say where it goes</button>' : '') + '</div></article>';
}
/* cards = the "Needs a look" cards of the claims app */
function page(A, cards){ var b = bar(A); return b + (A.S.boxF === 'need' ? cards() : '<div class="cbx-two' + (A.S.boxId ? ' open' : '') + '"><div class="cbx-l" data-cbxl="1">' + listHtml(A) + '</div><div class="cbx-r">' + reading(A) + '</div></div>') + lost(A); }

/* ══ IN CLAIMS@ BUT NOT IN THE CRM (admins) ══════════════════════════════════════════════════════ */
var LOST = { st: '', rows: [], done: {} };
function lost(A){
  if (!admin()) return ''; var L = LOST;
  return '<details class="gcbb-panel" data-cbxlost="1" style="margin-top:14px"' + (L.st ? ' open' : '') + '><summary style="cursor:pointer;font-weight:700">In claims@ but not in the CRM</summary><p class="gcbb-csub">Old e-mails that came to claims@ and are not on a claim, not a lead and not in this list. Bringing one in treats it like a new e-mail.</p>' +
    (L.st === 'busy' ? '<p>Looking…</p>' : L.st === 'err' ? '<p class="gcbb-err">' + esc(L.err) + '</p>' : '') + (L.st === 'ok' ? (L.rows.length ? L.rows.map(function(x){ var d = L.done[x.id]; return '<div class="gcbb-bar" style="border-top:1px solid var(--line);padding:10px 0"><span style="flex:1;min-width:200px;overflow-wrap:anywhere"><b>' + esc(x.subject || '(no subject)') + '</b><br>' + esc(x.from) + ', ' + esc(when(x.at)) + (d && d.t ? '<br><b>' + esc(d.t) + '</b>' : '') + '</span>' + (d && (d.busy || d.ok) ? '' : '<button class="gcbb-btn" data-a="cbxbring" data-v="' + esc(x.id) + '">Bring it in</button>') + '</div>'; }).join('') : '<p><b>Nothing is missing.</b> ' + L.checked + ' e-mails checked' + (L.since ? ', back to ' + esc(new Date(L.since).toLocaleDateString('en-US')) : '') + '.</p>') : '') +
    (L.st === 'busy' ? '' : '<button class="gcbb-btn" data-a="cbxlost">' + (L.st === 'ok' ? 'Look again' : 'Look for them') + '</button>') + '</details>';
}
function call(o){ return W.fetch('/.netlify/functions/claim-inbox?missing=1', o).then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok || j.ok === false) throw new Error(s(j.error) || 'That did not work. Try again in a minute.'); return j; }); }, function(){ throw new Error('No connection. Try again.'); }); }

/* ══ THE CONVERSATION ON A CLAIM ═════════════════════════════════════════════════════════════════ */
function thread(c){
  var o = {}, all = arr(G().inbox.list()).filter(function(x){ return x && !x.deleted && x.match && x.match.claimId === c.id && /^(matched|applying|applied)$/.test(x.status); }).map(function(x){ o['N-' + x.id] = 1; var C = {}; C[c.id] = c; return inRow(x, C); });
  arr(c.notes).forEach(function(n){ if (!n || n.deleted || !n.inbound || o[n.id]) return; all.push({ id: s(n.inbound.itemId) || n.id, dir: 'in', at: s(n.at), who: s(n.by).replace(/^✉\s*/, ''), addr: low(n.inbound.from), subject: s(n.inbound.subject), text: s(n.text).replace(/^Subject: .*\n\n?/, ''), files: arr(n.inbound.files), skipped: [], st: 'applied', claim: c, x: n.inbound.prog ? { prog: 1 } : {} }); });
  var C2 = {}; C2[c.id] = c; return all.concat(arr(G().outbox()).filter(function(q){ return q && q.claimId === c.id && q.program === 'email'; }).map(function(q){ return outRow(q, C2); })).sort(function(a, b){ return a.at < b.at ? -1 : 1; });
}
function onFile(c){ return [['adjuster', c.adjuster], ['desk adjuster', c.deskAdjuster]].map(function(a){ return { k: a[0], name: s(a[1] && a[1].name), email: low(a[1] && a[1].email) }; }).filter(function(a){ return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.email); }); }
/* the adjuster on the claim; a mail from another address offers both and nothing is picked */
function toList(c, last){ var l = onFile(c); if (last && last.addr && !/@([a-z0-9-]+\.)*grayco-cs\.com$/.test(last.addr) && !l.some(function(a){ return a.email === last.addr; }) && !(last.x.sender && last.x.sender.label) && !last.x.prog && !(W._gcTpaJobs && W._gcTpaJobs.isProgram(last.addr)) /* patch TPAJOBS: a program's machine reads no answers */) l.push({ k: 'wrote the last e-mail', name: last.who, email: last.addr }); return l; }
var QUICK = [['Received', 'Thank you, we received it.'], ['We will look at it', 'Thank you. We are going through it and answer by tomorrow.'], ['Estimate attached', 'Our estimate is attached. Please let us know if anything is missing.', 'estimate'], ['Photos attached', 'The photos you asked for are attached.', 'photo'], ['When can you meet', 'When could you meet us at the property? Please send two days that work for you.'], ['Any news', 'Is there any news on this claim? Do you still need something from us?']];
function title(u){ return s(u.jobTitle || u.title) || (/^insurance$/i.test(s(u.role)) ? 'Insurance Project Manager' : /^admin/i.test(s(u.role)) ? '' : s(u.role)); }
function signature(){ var u = me(); return [s(u.name), title(u), 'GrayCo Construction Services', s(u.phone) || '(901) 585-0944'].filter(Boolean).join('\n'); }
function choices(c){ var seenR = {}, l = []; arr(c.estimates).forEach(function(e){ if (e && !e.deleted && e.side === 'grayco' && e.fileRef && !seenR[e.fileRef]) { seenR[e.fileRef] = 1; l.push({ ref: e.fileRef, name: e.fileName || e.label, kind: 'estimate' }); } }); arr(c.docs).slice().reverse().forEach(function(d){ if (d && !d.deleted && d.ref && !seenR[d.ref] && !(d.inbound && d.kind !== 'photos')) { seenR[d.ref] = 1; l.push({ ref: d.ref, name: d.name, kind: s(d.kind) }); } }); return l.slice(0, 80); }
function st(A, c){ var m = A.S.cbx = A.S.cbx || {}; return m[c.id] = m[c.id] || { att: {} }; }
function convo(A, c){
  css(); var l = thread(c), Z = st(A, c), n = Z.all ? l.length : 15, key = 'cbx-' + c.id, last = l.filter(function(r){ return r.dir === 'in'; }).pop(), tos = toList(c, last), one = tos.length === 1 ? tos[0].email : '', to = Z.to || one, ch = choices(c), at = Object.keys(Z.att).filter(function(k){ return Z.att[k]; }); l.forEach(function(r){ if (r.dir === 'in') seen(r.id); });
  return '<div class="gcbb-panel" data-cbx="thread"><h3>E-mails with the adjuster</h3>' + (l.length > n ? '<button class="gcbb-btn" data-a="cbxall">Show ' + (l.length - n) + ' older</button>' : '') +
    (l.length ? l.slice(-n).map(function(r){ var t = tag(r); return '<div class="cbx-msg ' + r.dir + '" data-mail="' + esc(r.id) + '"><div class="h"><b>' + esc(r.dir === 'in' ? r.who : (s(r.o.by) || 'GrayCo') + ' to ' + (s(r.o.to) || 'the program')) + '</b><span>' + esc(when(r.at)) + '</span>' + (t && !(r.dir === 'out' && r.st === 'sent') ? '<span class="gcbb-tag ' + t[0] + '" style="color:inherit">' + esc(t[1]) + '</span>' : r.st === 'sent' ? '<span>Sent</span>' : '') + '</div><div class="meta" style="color:#57534e;font-size:14px">' + esc(r.subject) + '</div>' + words(r.text) + files(r) +
      (r.st === 'failed' || r.st === 'needs-access' ? '<div class="gcbb-bar"><button class="gcbb-btn pri" data-a="retry" data-v="' + esc(r.id) + '">Send it again</button><span style="font-size:14px">' + esc(r.o.lastError) + '</span></div>' : '') + '</div>'; }).join('') : '<p class="cbx-none">No e-mails on this claim yet.</p>') +
    '<div class="cbx-w"><div class="cbx-to">' + (!tos.length ? '<b>Put the adjuster’s e-mail on the claim first</b>, then you can write from here.' : tos.length === 1 ? 'To <b>' + esc(tos[0].name || tos[0].email) + '</b>' + (tos[0].name ? ', ' + esc(tos[0].email) : '') : 'Who gets it?' + tos.map(function(a){ return '<label><input type="radio" name="cbxto-' + esc(c.id) + '" data-cbxto="' + esc(c.id) + '" value="' + esc(a.email) + '"' + (to === a.email ? ' checked' : '') + '> ' + esc(a.name ? a.name + ', ' + a.email : a.email) + ' (' + a.k + ')</label>'; }).join('')) + '</div>' +
      (tos.length ? '<div class="cbx-q">' + QUICK.map(function(q, i){ return (q[2] && !ch.some(function(f){ return q[2] === 'photo' ? /photo/.test(f.kind) : f.kind === q[2]; })) ? '' : '<button class="gcbb-btn sm" data-a="cbxquick" data-v="' + i + '">' + esc(q[0]) + '</button>'; }).join('') + '</div><textarea class="gcbb-in" data-draft="' + esc(key) + '" aria-label="Your answer" placeholder="Write your answer">' + esc((A.S.drafts || {})[key]) + '</textarea><div class="cbx-sig">' + esc(signature()) + '</div>' +
      '<details' + (at.length || Z.open ? ' open' : '') + '><summary style="cursor:pointer;min-height:32px">Attach files' + (at.length ? ' (' + at.length + ')' : '') + '</summary>' + (ch.length ? '<div class="cbx-att">' + ch.map(function(f){ return '<label><input type="checkbox" data-a="cbxatt" value="' + esc(f.ref) + '"' + (Z.att[f.ref] ? ' checked' : '') + '> ' + esc(f.name || 'File') + '</label>'; }).join('') + '</div>' : '') + '<label class="gcbb-btn">Add from this device<input type="file" multiple data-a="cbxup" hidden></label></details>' +
      '<div class="gcbb-bar" style="margin-top:12px"><button class="gcbb-btn pri" data-a="cbxsend" style="min-height:48px;padding:0 26px">Send</button>' + (ch.some(function(f){ return Z.att[f.ref] && /^(estimate|invoice|package|final)$/.test(f.kind); }) ? '<span style="font-size:14px">An estimate or invoice also waits for an admin’s OK.</span>' : '') + '</div>' : '') + '</div></div>';
}
function send(A, c){
  var Z = st(A, c), key = 'cbx-' + c.id, box = A.root.querySelector('[data-draft="' + key + '"]'), text = s(box ? box.value : (A.S.drafts || {})[key]), l = thread(c), last = l.filter(function(r){ return r.dir === 'in'; }).pop(), tos = toList(c, last), to = Z.to || (tos.length === 1 ? tos[0].email : '');
  if (!to) return A.fail(new Error('Pick who gets it.')); if (!text) return A.fail(new Error('Write your answer first.'));
  var fs = choices(c).filter(function(f){ return Z.att[f.ref]; }), big = fs.filter(function(f){ return /^(estimate|invoice|package|final)$/.test(f.kind); })[0], id = 'RP' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  if (!G().settings().programs.email.on) return A.fail(new Error('Sending e-mail from claims is switched off. An admin switches on "Email to program" in Integrations.'));
  var made = G().ext.enqueue(c, 'reply', id, text + '\n\n' + signature(), null, { manual: true, only: ['email'], selfApprove: true, what: 'answer to the adjuster', docKind: big ? big.kind : '', item: { to: to, what: 'Answer', subject: s(last && last.subject), mid: s(last && last.x && last.x.mid), files: fs.map(function(f){ return { name: f.name, ref: f.ref, kind: f.kind }; }) } });
  if (!made.length) return A.fail(new Error('E-mail is switched off for this claim. Switch it on under Sync.'));
  if (A.S.drafts) delete A.S.drafts[key]; A.S.cbx[c.id] = { att: {} }; A.S.err = ''; A.render(true);
}

/* ══ A NEW CLAIM GIVEN TO ME (patch CLAIMGIVE) ═══════════════════════════════════════════════════ */
function meMail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function leadOf(id){ return arr(G().inbox.list()).filter(function(x){ return x && x.lead && (x.id === id || s(x.lead.id) === s(id)); })[0] || null; }
function mineLead(x){ return !!(x && x.lead && x.lead.assignedTo && x.lead.assignedTo.now && low(x.lead.assignedTo.email) === meMail()); }
function mark(id, op){ return W.fetch('/.netlify/functions/claim-inbox?lead=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id, op: op }) }).then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok || j.ok === false) throw new Error(s(j.error) || 'That did not work. Try again in a minute.'); return j; }); }, function(){ throw new Error('No connection. Try again.'); }); }
/* he looked at it: the "nobody has opened it" notice is not needed. Once per claim */
function opened(id){ try { var x = leadOf(id); if (!mineLead(x) || x.lead.openedAt) return; x.lead.openedAt = new Date().toISOString(); mark(x.id, 'open').catch(function(){ x.lead.openedAt = ''; }); } catch (e) {} }
(function(){ var t = 0, go = function(){ var f = W._gcOpenLead; if (typeof f !== 'function') return ++t < 60 ? setTimeout(go, 1000) : 0; if (f.__cbx) return; var g = function(id){ opened(s(id).replace(/^LEADIN-/, 'LI-')); return f.apply(this, arguments); }; g.__cbx = true; Object.keys(f).forEach(function(k){ g[k] = f[k]; }); W._gcOpenLead = g; }; go(); })();

/* ══ ACTIONS ═════════════════════════════════════════════════════════════════════════════════════ */
function wire(){
  var X = G() && G().ext && G().ext.EXT_ACT; if (!X || X.cbxopen) return !!X;
  X.cbxf = function(A, v){ A.S.boxF = v; A.S.boxId = ''; A.S.boxN = 60; return A.render(true); };
  X.cbxmore = function(A){ A.S.boxN = (A.S.boxN || 60) + 60; return A.render(true); };
  X.cbxopen = function(A, v){ A.S.boxId = v || ''; if (v) { seen(v); opened(v); } A.render(true); if (v && W.innerWidth < 821) { try { A.root.scrollTop = 0; W.scrollTo(0, 0); } catch (e) {} } };
  X.cbxclaim = function(A, v){ A.S.screen = 'claim'; A.S.claimId = v; A.S.easy = false; A.S.tab = 'mail'; return A.render(true); };
  X.cbxlead = function(A, v){ if (A.opts && A.opts.onClose) A.opts.onClose(); W._gcOpenLead(v); };
  X.cbxback = function(A, v){ var x = leadOf(v); if (!x) return; A.busy('Telling the admins…'); return mark(v, 'back').then(function(){ A.busy(''); x.lead.back = { at: new Date().toISOString() }; if (A.toast) A.toast('The admins know. It stays in your list until one of them moves it.'); A.render(true); }, function(e){ A.busy(''); if (A.fail) A.fail(e); }); };
  X.cbxmake = function(A, v){
    var x = arr(G().inbox.list()).filter(function(y){ return y.id === v; })[0]; if (!x) return; var fs = arr(x.files).map(function(f, i){ return { f: f, i: i }; }).filter(function(y){ return y.f.ref && SKE.test(y.f.kind); }); if (!fs.length) return; A.busy('Opening ' + fs[0].f.name + '…');
    return Promise.all(fs.map(function(y){ return W._gcXactIn.bytes(y.f.ref).then(function(b){ return new File([b], y.f.name, { type: y.f.type || b.type }); }); })).then(function(l){ A.busy(''); return W._gcXactIn.take(l, { A: A, ask: !!(x.sender && x.sender.label), ids: fs.map(function(y){ return 'EST-' + v + '-' + y.i; }), after: function(claimId){ return G().inbox.match(v, claimId); } }); }, function(){ A.busy(''); A.fail(new Error('The file could not be opened just now. Try again in a minute.')); });
  };
  X.cbxlost = function(A){ LOST = { st: 'busy', rows: [], done: {} }; A.render(true); return call({}).then(function(j){ LOST = { st: 'ok', rows: arr(j.rows), checked: j.checked, since: j.since, done: {} }; }, function(e){ LOST.st = 'err'; LOST.err = s(e && e.message); }).then(function(){ A.render(true); }); };
  X.cbxbring = function(A, v){ LOST.done[v] = { busy: true, t: 'Bringing it in…' }; A.render(true); return call({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: v }) }).then(function(){ LOST.done[v] = { ok: true, t: 'It is on its way: on its claim or in this list in a minute.' }; }, function(e){ LOST.done[v] = { t: s(e && e.message) }; }).then(function(){ A.render(true); }); };
  X.cbxall = function(A, v, t, ev, c){ st(A, c).all = true; return A.render(true); };
  X.cbxquick = function(A, v, t, ev, c){ var q = QUICK[+v], key = 'cbx-' + c.id, box = A.root.querySelector('[data-draft="' + key + '"]'), who = toList(c, thread(c).filter(function(r){ return r.dir === 'in'; }).pop())[0], Z = st(A, c); A.S.drafts = A.S.drafts || {}; var old = s(box && box.value); A.S.drafts[key] = old ? old + '\n' + q[1] : 'Hello' + (who && who.name ? ' ' + who.name.split(/\s+/)[0] : '') + ',\n\n' + q[1]; if (q[2] === 'estimate') { var e = choices(c).filter(function(f){ return f.kind === 'estimate'; }).pop(); if (e) Z.att[e.ref] = 1; } if (q[2] === 'photo') Z.open = true; return A.render(true); };
  X.cbxatt = function(A, v, t, ev, c){ var Z = st(A, c); Z.open = true; if (t.checked) Z.att[v] = 1; else delete Z.att[v]; return A.render(true); };
  X.cbxup = function(A, v, t, ev, c){ var fs = Array.prototype.slice.call(t.files || []), Z = st(A, c); if (!fs.length) return; A.busy('Saving ' + fs.length + ' file(s)…'); return fs.reduce(function(p, f){ return p.then(function(){ return W._gcStoreFile(f, { kind: 'doc', pid: c.projectId, name: f.name }).then(function(m){ if (!m || !m.ref) throw new Error('no ref'); Z.att[m.ref] = 1; Z.open = true; return G().doc(c.id, { kind: /^image\//.test(f.type) ? 'photos' : 'letter', name: f.name, ref: m.ref, type: f.type, size: f.size }); }); }); }, Promise.resolve()).then(function(){ A.busy(''); A.render(true); }, function(){ A.busy(''); A.fail(new Error('A file could not be saved. Try again.')); }); };
  X.cbxsend = function(A, v, t, ev, c){ return send(A, c); };
  return true;
}
function appOf(t){ var root = t.closest && t.closest('[data-gcbb]'); return root ? G()._test.apps().filter(function(a){ return a && a.root === root && !a.dead; })[0] : null; }
D.addEventListener('input', function(e){ var t = e.target; if (!t || !t.getAttribute || !t.getAttribute('data-cbxq')) return; var A = appOf(t); if (!A) return; A.S.boxQ = t.value; A.S.boxN = 60; var l = A.root.querySelector('[data-cbxl]'); if (l) l.innerHTML = listHtml(A); });
D.addEventListener('change', function(e){ var t = e.target, id = t && t.getAttribute && t.getAttribute('data-cbxto'), A = id && appOf(t); if (A) st(A, { id: id }).to = t.value; });
if (!wire()) D.addEventListener('DOMContentLoaded', wire);
function count(){ try { return { unread: rows().filter(unread).length, need: rows().filter(F[0][2]).length }; } catch (e) { return { unread: 0, need: 0 }; } }
W._gcClaimBox = { page: page, convo: convo, rows: rows, thread: thread, count: count, split: split, toList: toList, wire: wire };
})(window, document);
