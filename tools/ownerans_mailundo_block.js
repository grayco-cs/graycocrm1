  /* patch OWNERANS (owner 12/15: "Sure we can do the undo on emails 10 seconds"): ✉️ Send waits 10 seconds on THIS computer with a
     "Sending… Undo" toast (one local timeout per send — nothing polls the cloud). Undo = nothing is sent and the e-mail opens again to
     change it. Leaving the page / switching away sends it at once (keepalive), so nothing is lost; a message carrying files from this
     device is too big for that, so it goes right away (no Undo). Closing the box does not cancel it. */
  var UNDO_MS = +window.__GC_MAIL_UNDO_MS__ || 10000;
  var mailPost = function(payload, keep){ return window.fetch('/.netlify/functions/send-email', { method:'POST', headers:{ 'Content-Type':'application/json' }, body: payload, keepalive: !!keep })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j.__s = r.status; return j; }); }); };
  var undoToast = function(html){ var t = document.getElementById('gc-mail-undo'); if (!t) { t = document.createElement('div'); t.id = 'gc-mail-undo'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); t.setAttribute('data-gc-keep', '1');
      t.style.cssText = 'position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:100260;background:#262626;color:#fff;border-radius:12px;padding:10px 12px 10px 16px;display:flex;gap:14px;align-items:center;font:700 15px Inter,-apple-system,Arial,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:calc(100vw - 32px);box-sizing:border-box';
      document.body.appendChild(t); } t.innerHTML = html; return t; };
  var reopen = function(){ if (!ov.isConnected) document.body.appendChild(ov); };
  var done = function(j){
    var btn = q('._cmSend');
    if(j && j.ok){ note('✅ Sent from ' + me.email + '. A copy is in your mailbox.'); emailLogCache = null; if(j.entry) logAdd(j.entry); ST.call(window, close, 1500); try{ refreshLogs(); }catch(e){}
      var t = undoToast('<span>✅ E-mail sent</span>'); ST.call(window, function(){ if (t.isConnected && /sent/.test(t.textContent)) t.remove(); }, 3000); }
    else { reopen(); if (btn) btn.disabled = false; note('⚠ Not sent: ' + ((j && j.error) || 'try again'), true); var u = document.getElementById('gc-mail-undo'); if (u) u.remove(); }
  };
  var queueSend = function(payload){
    if (payload.length > 60000) { note('Sending… (files from this device go right away — no Undo)'); return mailPost(payload, false).then(done, function(e){ done({ ok: false, error: e.message }); }); }   /* too big to send on the way out */
    var gone = false, tm = 0;
    var go = function(keep){ if (gone) return; gone = true; try { window.clearTimeout(tm); } catch (e) {} window.removeEventListener('pagehide', onLeave); document.removeEventListener('visibilitychange', onHide);
      undoToast('<span>✉️ Sending…</span>'); mailPost(payload, keep).then(done, function(e){ done({ ok: false, error: e.message }); }); };
    var onLeave = function(){ go(true); }, onHide = function(){ if (document.visibilityState === 'hidden') go(true); };
    var undo = function(){ if (gone) return; gone = true; try { window.clearTimeout(tm); } catch (e) {} window.removeEventListener('pagehide', onLeave); document.removeEventListener('visibilitychange', onHide);
      var u = document.getElementById('gc-mail-undo'); if (u) u.remove(); reopen(); var btn = q('._cmSend'); if (btn) btn.disabled = false; note('↩ Not sent — undone. Change it and send again.'); };
    window.addEventListener('pagehide', onLeave); document.addEventListener('visibilitychange', onHide);
    var t = undoToast('<span>✉️ Sending… <span style="font-weight:500;opacity:.8">(10 s)</span></span><button type="button" data-mail-undo style="background:#fff;color:#111;border:none;border-radius:8px;padding:8px 14px;font:800 15px Inter,-apple-system,Arial,sans-serif;cursor:pointer;min-height:40px">Undo</button>');
    t.querySelector('[data-mail-undo]').onclick = undo;
    note('Sending in 10 seconds — Undo on the message at the bottom.');
    tm = ST.call(window, function(){ go(false); }, UNDO_MS);
    window._gcMailUndo = { undo: undo, now: function(){ go(false); }, pending: function(){ return !gone; } };
  };
  q('._cmSend').onclick = function(){
    var to = s(q('._cmTo').value), subj = s(q('._cmSubj').value), body = String(q('._cmBody').value || '');
    if(!/^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/i.test(to.split(/[,;\s]+/)[0] || '')){ note('Check the "To" address.', true); return; }
    if(!subj || !body.trim()){ note('Add a subject and a message.', true); return; }
    var btn = q('._cmSend'); btn.disabled = true; note('Getting it ready…');
    var picked = Array.prototype.slice.call(ov.querySelectorAll('._cmFile:checked')).map(function(c){ var f = files[+c.getAttribute('data-i')]; return { filename: f.filename, ref: f.ref }; });
    var cc = s(q('._cmCc').value);
    readUp().then(function(up){
      var html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#14202E;white-space:pre-wrap">' + esc(body) + '</div>' +
        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#55626F;margin-top:14px">' + esc(me.name) + '<br>GrayCo Construction Services · (901) 585-0944</div>';
      queueSend(JSON.stringify({ mode:'personal', to: to, cc: cc, subject: subj, html: html, fromName: me.name, attachments: picked.concat(up),
        pid: job ? job.id : (o.pid || ''), customer: o.customer || (job ? job.client : ''), about: o.about || '' }));
    }, function(e){ btn.disabled = false; note('⚠ Not sent: ' + e.message, true); });
  };
