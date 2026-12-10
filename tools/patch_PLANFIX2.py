#!/usr/bin/env python3
"""patch PLANFIX2 (owner 12/10: "can't find plans on leads"; "PlanHub and BuildingConnected are plan rooms like those too").
On the lead's 📐 Plans (patch PLANPICK) and the 📐 Plan rooms list (patch PPLOGIN):
  - a clear status when the plan pickup is blocked or has not run, instead of nothing:
      "Needs <plan room> login — add it in 📐 Plan rooms", "Plan room asks for a person — captcha / two-step code / plan holders",
      "Not run yet — next run about 5:15 AM Central", "Open in PlanHub / BuildingConnected to download" (link only, with why);
  - 🔄 Re-read the bid e-mail (Owners, the office, PMs, estimators): the lead's stored e-mail copies → the project links again
    (server: bid-inbox ?planpick=1 op 'reread'); says so when the stored text holds no link;
  - PlanHub and BuildingConnected listed as LINK ONLY plan rooms (no login form: the CRM never signs in to them — why is shown).
Idempotent: asserts each anchor once; prints "already patched" on a rerun."""
import sys
P = 'index.html'
MARK = '/* patch PLANFIX2 */'
src = open(P, encoding='utf-8').read()
if MARK in src:
    print(P, 'already patched'); sys.exit(0)
R = []

# 1. PLANPICK statusOf
R.append(("""  if (site && !site.set && (!st || st.state === 'needs-login' || !st.state)) return { c: 'bad', t: 'Needs login — add ' + site.userVar + ' / ' + site.passVar + ' on Netlify' };
  if (st && st.state === 'ok') return { c: 'ok', t: s(st.msg) || ('Signed in to ' + s(st.site) + ' ✓') };
  if (st && st.state === 'partial') return { c: 'warn', t: s(st.msg) };
  if (st && st.state === 'captcha') return { c: 'bad', t: 'Captcha — needs a person' };
  if (st && st.state === 'twofa') return { c: 'bad', t: 'Two-step code — needs a person' };
  if (st && st.state === 'planholder') return { c: 'warn', t: 'Plan holders only — an Owner decides' };
  if (st && st.state) return { c: 'bad', t: s(st.msg) || st.state };
  if (site && site.set) return { c: '', t: site.name + ': login set — not checked yet' };
  return { c: '', t: 'No plan room login for this lead’s link' };""",
"""  """ + MARK + """ /* link only (PlanHub, BuildingConnected), no login, a plan room that wants a person, not run yet */
  if ((site && site.kind === 'linkonly') || (st && st.state === 'linkonly')) return { c: 'warn', t: 'Open in ' + s((site && site.name) || (st && st.site) || 'the plan room') + ' to download', why: s((site && site.blocked) || (st && st.msg)) };
  if (site && !site.set && (!st || st.state === 'needs-login' || !st.state)) return { c: 'bad', t: 'Needs ' + shortName(site.name) + ' login — add it in 📐 Plan rooms' };
  if (st && st.state === 'ok') return { c: 'ok', t: s(st.msg) || ('Signed in to ' + s(st.site) + ' ✓') };
  if (st && st.state === 'partial') return { c: 'warn', t: s(st.msg) };
  if (st && st.state === 'captcha') return { c: 'bad', t: 'Plan room asks for a person — a captcha ("are you human?") at ' + shortName(st.site) + '; open it yourself', why: s(st.msg) };
  if (st && st.state === 'twofa') return { c: 'bad', t: 'Plan room asks for a person — a two-step code at ' + shortName(st.site), why: s(st.msg) };
  if (st && st.state === 'planholder') return { c: 'warn', t: 'Plan room asks for a person — plan holders only; an Owner decides' };
  if (st && st.state === 'badlogin') return { c: 'bad', t: shortName(st.site) + ' did not accept the login — check it in 📐 Plan rooms', why: s(st.msg) };
  if (st && st.state === 'needs-login') return { c: 'bad', t: 'Needs ' + shortName(st.site) + ' login — add it in 📐 Plan rooms' };
  if (st && st.state) return { c: 'bad', t: s(st.msg) || st.state };
  if (site && site.set) return { c: 'warn', t: 'Not run yet — next run ' + s((j && j.nextRun) || 'about 5:15 AM Central') + (j && j.canCheck ? ' (or 🔄 Check for new plans now)' : '') };
  return { c: '', t: 'No plan-room link on this lead yet' + (j && j.mails ? ' — 🔄 Re-read the bid e-mail to look for it' : '') };"""))
R.append(("""function statusOf(j){
  var st = (j && j.status) || null, site = j && j.site;""",
"""function shortName(n){ return s(n).replace(/\\s*\\(.*\\)\\s*$/, '') || 'plan room'; }
function statusOf(j){
  var st = (j && j.status) || null, site = j && j.site;"""))
# 2. cardHtml: why line, reread button, no-files text
R.append(("""    + (canCheck ? '<button type="button" class="pri" data-pp="check"' + (BUSY[id] ? ' disabled' : '') + '>' + (BUSY[id] ? '⏳ Checking…' : '🔄 Check for new plans') + '</button>' : '') + '</div>';
  if (j && j.error) h += '<div class="mut">' + esc(j.error) + '</div>';
  if (!files.length) h += '<div class="mut" data-ppnone>No plan files yet.' + (j && j.site && j.site.set ? '' : ' Plans arrive by themselves once the plan room’s login is on Netlify, or when a plan-room e-mail is forwarded to bids@grayco-cs.com.') + '</div>';""",
"""    + (canCheck ? '<button type="button" class="pri" data-pp="check"' + (BUSY[id] ? ' disabled' : '') + '>' + (BUSY[id] ? '⏳ Checking…' : '🔄 Check for new plans') + '</button>' : '')
    + (j && j.canReread && j.mails ? '<button type="button" data-pp="reread"' + (BUSY['rr:' + id] ? ' disabled' : '') + '>' + (BUSY['rr:' + id] ? '⏳ Reading…' : '🔄 Re-read the bid e-mail') + '</button>' : '') + '</div>';   /* patch PLANFIX2 */
  if (st.why) h += '<div class="mut" data-ppwhy>' + esc(st.why) + '</div>';   /* patch PLANFIX2: why the CRM cannot get them itself */
  if (j && j.error) h += '<div class="mut">' + esc(j.error) + '</div>';
  if (!files.length) h += '<div class="mut" data-ppnone>No plan files yet.' + (j && j.site && j.site.kind === 'linkonly' ? '' : j && j.site && j.site.set ? '' : ' Plans arrive by themselves once the plan room’s login is saved in 📐 Plan rooms, or when a plan-room e-mail is forwarded to bids@grayco-cs.com.') + '</div>';"""))
# 3. onClick: reread
R.append(("""  var k = t.getAttribute('data-pp');
  if (k === 'check') return check(ctx.id, ctx);""",
"""  var k = t.getAttribute('data-pp');
  if (k === 'check') return check(ctx.id, ctx);
  if (k === 'reread') return reread(ctx.id);   /* patch PLANFIX2 */"""))
R.append(("""function poll(id, n){""",
"""/* patch PLANFIX2: 🔄 Re-read the bid e-mail — the stored e-mail copies → the project links again */
function reread(id){
  if (/^crm:/.test(id) || BUSY['rr:' + id]) return; BUSY['rr:' + id] = true; paint();
  api('', { op: 'reread', id: id }).then(function(j){
    BUSY['rr:' + id] = false;
    if (j.error) { toast('📐 ' + j.error, true); paint(); return; }
    var a = arr(j.added); toast(a.length ? '📐 Link added: ' + a.map(function(x){ return x.label; }).join(', ') + ' — the lead shows it in a minute' : '📐 ' + s(j.why || 'No new link in the stored e-mail.'), !a.length);
    load(id, true);
  });
}
function poll(id, n){"""))
# 4. PPLOGIN list: link-only rows
R.append(("""  arr(j.sites).forEach(function(x){
    var id = where + ':' + x.key, bt = '';""",
"""  arr(j.sites).forEach(function(x){
    if (x.kind === 'linkonly') { h += '<div class="rm" data-gcppl-site="' + esc(x.key) + '" data-gcppl-linkonly="1"><div class="nm">' + esc(x.name) + ' <span class="pill">link only</span><div class="mut" style="font-weight:400;overflow-wrap:anywhere">' + esc(s(x.login).replace(/^https:\\/\\//, '')) + '</div></div><div class="lg"><span class="warn">🔗 Each lead gets its own ' + esc(x.name) + ' project link; open it there to download.</span> <span class="mut">' + esc(x.blocked) + '</span></div></div>'; return; }   """ + MARK + """
    var id = where + ':' + x.key, bt = '';"""))
for a, b in R:
    assert src.count(a) == 1, (src.count(a), a[:90])
    src = src.replace(a, b)
open(P, 'w', encoding='utf-8').write(src)
print(P, 'patched')
