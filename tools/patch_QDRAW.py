#!/usr/bin/env python3
"""patch QDRAW — the quarterly customer drawing (owner 12/31: "Customers are in quarterly drawings promotions etc"). Run from the repo root;
a second run says "already patched". Puts a card on top of Marketing > giveaway (inside patch MKT2) and a line in the top search
(tools/featsearch_block.js is changed with it). Server: netlify/functions/_lib/qdraw.js + mkt2.js (edited there)."""
import io, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
def rd(p): return io.open(p, encoding='utf-8', newline='').read()
def wr(p, t):
    with io.open(p, 'w', encoding='utf-8', newline='') as f: f.write(t)
CARD = r'''/* patch QDRAW — 🎉 the quarterly customer drawing: everybody in the customer list and everybody who signed up is in by themselves (worked out on the server,
   never typed here). An Admin types the prize; nothing is filled in for them. The winner e-mail waits on ✅ Approvals. */
var QD = { j: null, busy: false, at: 0, t: {}, sure: '', sureAt: 0 };   /* t: what is typed and not saved yet; a redraw of the page never empties a box */
D.addEventListener('input', function(e){ var k = e.target && e.target.getAttribute && e.target.getAttribute('data-qdk'); if (k) QD.t[k] = e.target.value; }, true);
function qdVal(k, v){ return esc(QD.t[k] != null ? QD.t[k] : v); }
function qdLoad(force){ if (QD.busy || (!force && QD.at && Date.now() - QD.at < 6e4)) return; QD.busy = true; QD.at = Date.now(); api('mkt2', { op: 'qdraw' }).then(function(j){ return j; }, function(){ return null; }).then(function(j){ QD.busy = false; QD.j = j || { ok: false }; if (UI.sec === 'giveaway' && !(D.activeElement && /^qd-/.test(D.activeElement.id || ''))) draw(); }); }
function qdDay(v){ var d = new Date(s(v) + 'T12:00:00'); return isNaN(d) ? s(v) : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); }
function qdCard(q, i){
  var ppl = q.count === 1 ? '1 person is in' : q.count.toLocaleString('en-US') + ' people are in', h = '<div class="gmt-card" data-qd="' + esc(q.id) + '"><h2>🎉 Customer drawing, ' + esc(q.name) + '</h2><p style="margin:4px 0"><b>' + ppl + '</b></p>' +
    '<div class="gmt-muted">Every customer is entered automatically, and so is everyone who signs up (free, no purchase needed). One entry per person. Employees, subs and companies are left out.' + (q.noContact ? ' ' + q.noContact + ' without a phone or e-mail are not in.' : '') + '</div>';
  if (q.drawn) return h + '<div class="gmt-ok" style="margin-top:8px">Winner: <b>' + esc(q.winner) + '</b>, prize: ' + esc(q.prize) + '. Drawn ' + esc(new Date(q.drawnAt).toLocaleDateString('en-US')) + ' from ' + q.drawnFrom.toLocaleString('en-US') + '.</div><div class="gmt-row" style="margin-top:8px">' +
    (q.notify === 'sent' ? '<span class="gmt-chip sent">Winner e-mailed</span>' : q.notify === 'waiting' ? '<span class="gmt-chip waiting">E-mail waits in Approvals</span>' : !q.hasEmail ? '<span class="gmt-muted">No e-mail on file. Please call the winner.</span>' : admin() ? '<button class="gmt-btn g" data-a="qd-notify" data-id="' + esc(q.id) + '">✉️ Send winner e-mail to Approvals</button>' : '') + '</div></div>';
  if (!admin()) return h + '<p style="margin:8px 0 0">' + (q.prize ? 'Prize: <b>' + esc(q.prize) + '</b>. ' : 'An Admin still has to set the prize. ') + 'The drawing is on ' + esc(qdDay(q.endDate)) + '.</p></div>';
  return h + '<label for="qd-prize' + i + '">Prize</label><input id="qd-prize' + i + '" maxlength="120" placeholder="Type the prize" data-qdk="' + esc(q.id) + ':p" value="' + qdVal(q.id + ':p', q.prize) + '"><label for="qd-value' + i + '">Worth about ($, optional)</label><input id="qd-value' + i + '" inputmode="decimal" maxlength="20" data-qdk="' + esc(q.id) + ':v" value="' + qdVal(q.id + ':v', q.prizeValue) + '">' +
    '<div class="gmt-row" style="margin-top:8px"><button class="gmt-btn" data-a="qd-save" data-id="' + esc(q.id) + '" data-i="' + i + '">Save prize</button>' + (q.canDraw ? '<button class="gmt-btn g" data-a="qd-draw" data-id="' + esc(q.id) + '">' + (QD.sure === q.id && Date.now() - QD.sureAt < 3e4 ? 'Tap again to draw. It can\'t be undone.' : '🎲 Draw the winner') + '</button>' : '') + '</div>' +
    (q.canDraw ? '' : '<div class="gmt-muted" style="margin-top:6px">' + (q.prize ? 'You can draw the winner on ' + esc(qdDay(q.endDate)) + '.' : 'Save a prize first. The winner can be drawn on ' + esc(qdDay(q.endDate)) + '.') + '</div>') + '</div>';
}
var gwView2 = VIEWS.giveaway;
VIEWS.giveaway = function(){
  qdLoad(); var j = QD.j;
  return (!j ? '<div class="gmt-card"><h2>🎉 Customer drawing</h2><div class="gmt-muted">Loading…</div></div>' : j.ok ? arr(j.list).map(qdCard).join('') : '<div class="gmt-card"><h2>🎉 Customer drawing</h2><div class="gmt-muted">' + esc(j.error || 'It could not be read just now.') + '</div><button class="gmt-btn o" data-a="qd-again">Try again</button></div>') + gwView2();
};
function qdDone(p, say){ return p.then(function(j){ toast(j && j.ok ? say(j) : (j && j.error) || 'It did not save just now. Try again in a minute.', !(j && j.ok)); MK.pull(true); qdLoad(true); }, function(){ toast('No connection right now. Try again in a minute.', true); draw(); }); }
ACT['qd-again'] = function(){ qdLoad(true); };
ACT['qd-save'] = function(b){ var i = b.getAttribute('data-i'), p = s(D.getElementById('qd-prize' + i).value); if (!p) { toast('Type the prize first.', true); return; } b.disabled = true; qdDone(api('mkt2', { op: 'qdraw_set', id: b.getAttribute('data-id'), prize: p, prizeValue: s(D.getElementById('qd-value' + i).value) }), function(){ QD.t = {}; return 'Prize saved.'; }); };
ACT['qd-draw'] = function(b){ var id = b.getAttribute('data-id'); if (QD.sure !== id || Date.now() - QD.sureAt > 3e4) { QD.sure = id; QD.sureAt = Date.now(); b.textContent = 'Tap again to draw. It can\'t be undone.'; return; } QD.sure = ''; b.disabled = true; qdDone(api('mkt2', { op: 'qdraw_draw', id: id }), function(j){ return 'The winner is ' + j.winner.name + '.'; }); };
ACT['qd-notify'] = function(b){ var id = b.getAttribute('data-id'); b.disabled = true; api('mkt2', { op: 'qdraw_mail', id: id }).then(function(j){ if (!j || !j.ok) { toast((j && j.error) || 'Try again in a minute.', true); draw(); return; } MK.put('giveaways', j.rec); return X.sendForApproval('mkt_giveaway', 'giveaways', id).then(function(k){ if (!k || !k.ok) { draw(); return; } MK.put('giveaways', { id: id, notifyStatus: 'waiting' }); return Promise.resolve(MK.push()).then(function(){ qdLoad(true); }); }); }, function(){ toast('No connection right now. Try again in a minute.', true); draw(); }); };
W._gcQDraw = { can: function(){ try { return admin() || office() || !!(W._gcIsMM && W._gcIsMM()); } catch (e) { return false; } }, open: function(){ if (W._gcMktPhone && W._gcMktPhone.state && D.getElementById('gc-mp')) return W._gcMktPhone.go('giveaway'); if (W._gcMkt && W._gcMkt.open) W._gcMkt.open('giveaway'); } };
'''
A = "ACT['gw-fbpost'] = function(){"
F1 = "  return out;\n}\n/* patch FINDALL: 6."
L1 = "  if (W._gcQDraw && W._gcQDraw.can()) out.push({ kind: 'act', act: 'qdraw', ic: '🎉', t: 'Customer drawing', d: 'Every quarter: the prize, who is in, draw the winner (giveaway, contest, promotion)', where: '📣 Marketing' });   /* patch QDRAW */\n"
# r408 left its search line out of the page (it was only in tools/featsearch_block.js): "Marketing meetings" could not be found
M1 = "  if (W._gcMktMeet && W._gcMktMeet.next()) out.push({ kind: 'act', act: 'mktmeet', ic: '📣', t: 'Marketing meetings', d: 'The 1st and 15th: the next one, its notes, every day of the year', where: '📅 Schedule' });   /* patch MKTMEET */\n"
M2 = "mktmeet: function(){ W._gcMktMeet.open(W._gcMktMeet.next().id); }, "
def once(t, a, b):
    assert t.count(a) == 1, (a[:60], t.count(a)); return t.replace(a, b)
def find(t):
    if "act: 'mktmeet'" not in t: t = once(once(t, F1, M1 + F1), "var ACT = { ", "var ACT = { " + M2)
    return once(once(t, F1, L1 + F1), "var ACT = { ", "var ACT = { qdraw: function(){ W._gcQDraw.open(); }, ")
fs = rd('tools/featsearch_block.js'); h = rd('index.html')
if 'patch QDRAW' in h: print('already patched'); raise SystemExit
i = h.index("act: 'besttime'"); a = h.rindex('<script', 0, i); b = h.index('</script>', i)
h = h[:a] + find(h[a:b]) + h[b:]; h = once(h, A, CARD + A)
wr('tools/featsearch_block.js', find(fs)); wr('index.html', h); print('patched')
