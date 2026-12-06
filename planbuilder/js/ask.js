// No blocking pop-ups (alert / confirm / prompt freeze the page, the CRM around it and every timer): a question is
// asked in a small box inside the page, over everything (also over the modal window), and answered by a tap.
//   ask(text, { ok, cancel, danger, input, placeholder, value }) → Promise: true / false, or the typed text (null = cancelled)
//   tell(text) → Promise (one OK button), for a message that must be read
// Enter = OK, Esc = Cancel. Only one question at a time: a new one answers the one before with "cancel".

const CSS = `
#pb-ask{position:fixed;inset:0;z-index:2147482000;display:grid;place-items:center;padding:16px;background:rgba(3,6,14,.55)}
#pb-ask .pa-card{background:var(--panel-solid,#111a2e);color:var(--text,#e9eefb);border:1px solid var(--line2,rgba(140,170,255,.28));border-radius:14px;max-width:min(460px,100%);width:100%;padding:16px 18px;box-shadow:0 20px 60px rgba(0,0,0,.45);box-sizing:border-box}
#pb-ask .pa-msg{white-space:pre-line;line-height:1.45;margin:0 0 12px;overflow-wrap:anywhere}
#pb-ask input{width:100%;box-sizing:border-box;margin:0 0 12px;font-size:16px}
#pb-ask .pa-row{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
#pb-ask .pa-row button{min-height:40px;padding:6px 14px}
`;
let open = null;
function style() {
  if (document.getElementById('pb-ask-css')) return;
  const s = document.createElement('style'); s.id = 'pb-ask-css'; s.textContent = CSS; document.head.append(s);
}
export function ask(text, o = {}) {
  style();
  if (open) open(o.input ? null : false);
  return new Promise(res => {
    const box = document.createElement('div'); box.id = 'pb-ask'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    const card = document.createElement('div'); card.className = 'pa-card';
    const msg = document.createElement('p'); msg.className = 'pa-msg'; msg.textContent = text;
    card.append(msg);
    let inp = null;
    if (o.input) { inp = document.createElement('input'); inp.id = 'pb-ask-input'; inp.placeholder = o.placeholder || ''; inp.value = o.value || ''; inp.autocomplete = 'off'; card.append(inp); }
    const row = document.createElement('div'); row.className = 'pa-row';
    const mk = (label, cls, id) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ' + cls; b.id = id; b.textContent = label; return b; };
    const no = o.cancel === false ? null : mk(o.cancel || 'Cancel', '', 'pb-ask-no');
    const yes = mk(o.ok || 'OK', o.danger ? 'danger' : 'primary', 'pb-ask-ok');
    if (no) row.append(no); row.append(yes); card.append(row); box.append(card);
    const done = v => { if (open !== finish) return; open = null; box.remove(); document.removeEventListener('keydown', key, true); res(v); };
    const finish = done;
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(inp ? null : false); }
      else if (e.key === 'Enter' && (!e.target || e.target.tagName !== 'BUTTON')) { e.preventDefault(); e.stopPropagation(); done(inp ? inp.value : true); }
    };
    yes.onclick = () => done(inp ? inp.value : true);
    if (no) no.onclick = () => done(inp ? null : false);
    box.addEventListener('click', e => { if (e.target === box && no) done(inp ? null : false); });
    document.addEventListener('keydown', key, true);
    open = finish;
    document.body.append(box);
    (inp || yes).focus();
  });
}
export const tell = (text, ok = 'OK') => ask(text, { ok, cancel: false });
