#!/usr/bin/env python3
"""patch FBLINK (owner 12/23: "let's link Facebook, IG and all this now so it can auto post for us")
Marketing -> Platform connections: Facebook + Instagram are linked with ONE key pasted in one box (admins). The server finds the Page and
the Instagram account (netlify/functions/_lib/fblink.js), keeps the key sealed and says what is connected. A second run changes nothing."""
import io, os, sys
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = io.open(P, encoding='utf-8', newline='').read()
if 'patch FBLINK' in t: print('already patched'); sys.exit(0)
def rep(a, b):
    global t
    if t.count(a) != 1: sys.exit('anchor not found once: ' + a[:80] + ' (' + str(t.count(a)) + ')')
    t = t.replace(a, b)
rep("""  h += row('📘', 'Facebook Page', P.facebook, P.facebook ? '' : steps('meta'));
  h += row('📸', 'Instagram (Business)', P.instagram, P.instagram ? '' : '<div class="gmt-muted">Same Meta setup as Facebook (META_IG_USER_ID).</div>');
""", """  h += row('📘', 'Facebook Page', P.facebook, P.facebook ? fbDone() : fbLink());   /* patch FBLINK */
  h += row('📸', 'Instagram (Business)', P.instagram, P.instagram ? '' : (P.facebook ? fbLink() : '<div class="gmt-muted">Comes with the Facebook key above.</div>'));
""")
rep("""VIEWS.connect = function(){
  loadStatus();""", """/* patch FBLINK: one key links Facebook and Instagram */
var FBL = { busy: false, msg: '', bad: false, pick: null, tok: '' };
function fbDone(){ return FBL.msg ? '<div class="' + (FBL.bad ? 'gmt-warn' : 'gmt-ok') + '" data-fbl-msg>' + esc(FBL.msg) + '</div>' : ''; }
function fbLink(){
  if (!admin()) return '<div class="gmt-muted">An admin links it.</div>';
  var a = function(u, l){ return '<a class="gmt-link" href="' + u + '" target="_blank" rel="noopener">' + l + '</a>'; };
  var h = '<div data-fbl><ol class="gmt-muted" style="line-height:1.7">' +
    '<li>' + a('https://developers.facebook.com/apps/creation/', 'Make the app ↗') + ': name it GrayCo Posts, tick <b>Manage everything on your Page</b> and <b>Manage messaging &amp; content on Instagram</b>, and choose GrayCo as the business.</li>' +
    '<li>In that app, switch it to <b>Live</b> (or press Publish). Privacy link to use: <code>https://crm.grayco-cs.com/privacy.html</code>. If it is not Live, only you see the posts.</li>' +
    '<li>' + a('https://business.facebook.com/settings/system-users', 'Open System users ↗') + ' → <b>Add</b> → role Admin. Then <b>Add assets</b>: the GrayCo Page, the Instagram account and the new app, all with full control.</li>' +
    '<li>Press <b>Generate token</b>, pick the app, choose <b>Never</b>, and tick: <code>pages_show_list</code> <code>pages_read_engagement</code> <code>pages_manage_posts</code> <code>instagram_basic</code> <code>instagram_content_publish</code> <code>business_management</code>.</li>' +
    '<li>Copy the key and paste it here. Never send it in a text, an e-mail or a chat.</li></ol>';
  if (FBL.pick) h += '<div style="margin:8px 0"><b>Which Page is ours?</b><div class="gmt-row" style="margin-top:6px">' + FBL.pick.map(function(p){ return '<button class="gmt-btn" data-a="fbl-pick" data-id="' + esc(p.id) + '">' + esc(p.name) + '</button>'; }).join('') + '</div></div>';
  else h += '<div class="gmt-row" style="margin-top:6px"><input type="password" autocomplete="off" id="fbl-key" aria-label="Key from Facebook" placeholder="Paste the key from Facebook" style="flex:1 1 220px;min-width:0"><button class="gmt-btn" data-a="fbl-save"' + (FBL.busy ? ' disabled' : '') + '>' + (FBL.busy ? 'Checking…' : 'Link Facebook + Instagram') + '</button></div>';
  return h + (FBL.msg ? '<div class="' + (FBL.bad ? 'gmt-warn' : 'gmt-ok') + '" data-fbl-msg style="margin-top:8px">' + esc(FBL.msg) + '</div>' : '') + '</div>';
}
function fblSend(pageId){
  FBL.busy = true; FBL.msg = '';
  api('soc', { op: 'meta_link', token: FBL.tok, pageId: pageId || '' }).then(function(j){
    FBL.busy = false; j = j || {}; FBL.pick = j.pick && j.pick.length ? j.pick : null; if (!FBL.pick) FBL.tok = '';
    FBL.bad = !j.ok || !!(j.warn && j.warn.length);
    FBL.msg = j.ok ? 'Linked: Facebook Page ' + j.page + (j.instagram ? ' and Instagram ' + (j.instagram === 'connected' ? '' : '@') + j.instagram : '') + '. ' + (j.warn && j.warn.length ? j.warn.join(' ') : 'Posts you approve now go out by themselves.') : FBL.pick ? '' : (j.error || 'The server did not answer. Try again.');
    if (j.ok) loadStatus(true);
    draw();
  }, function(){ FBL.busy = false; FBL.bad = true; FBL.msg = 'The server did not answer. Try again.'; draw(); });
}
ACT['fbl-save'] = function(b){ var el = document.getElementById('fbl-key'), v = s(el && el.value).replace(/\\s+/g, ''); if (!v) { if (el) el.focus(); return; } FBL.tok = v; b.disabled = true; b.textContent = 'Checking…'; fblSend(''); };
ACT['fbl-pick'] = function(b){ b.disabled = true; fblSend(b.getAttribute('data-id')); };
VIEWS.connect = function(){
  loadStatus();""")
io.open(P, 'w', encoding='utf-8', newline='').write(t); print('patched')
