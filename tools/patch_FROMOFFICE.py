#!/usr/bin/env python3
"""patch FROMOFFICE (12/29, tools/tests/test_SIGNALBACK_fn.mjs): a tick made with no signal goes up as soon as the signal is back.
The page keeps apart what a person changed here and what came in from the office (tools/typedkeep_block.html). Several roads to the screen did not say that what they bring comes from the office, so
the office's copy counted as the person's own newer change. Now they say so:
A. the look-again after a refresh (tools/syncall.js),
B. the company refresh and the list refresh, also when the list is held while somebody works, and the step that writes the screen's own list down again half a moment after a change;
   and a list a person saved just after the page's first look at the lists had passed it goes up at once, not with the next round.
A list that waited (held while somebody works, or read from this device before it is sent again: localsafe.js) is drawn without what a coworker took off meanwhile.
In the block (python3 tools/patch_TYPEDKEEP.py brings it up to date): office(), and an item nobody touched here that is only what the office had earlier does not go over a coworker's newer one.
index.html and tools/syncall.js (word for word in the page). Run twice: "already patched".
usage: python3 tools/patch_FROMOFFICE.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__))); MARK = 'patch FROMOFFICE'
A = [("      set(function(prev){\n        if (!isIdList(prev)) return prev;\n", "      var TK = W._gcTypedKeep, heal = function(prev){\n        if (!isIdList(prev)) return prev;\n"),
     ("        return m;\n      });\n    } catch (e) {}\n", "        return m;\n      };\n      set(TK && TK.from ? TK.from(heal) : heal);   /* patch FROMOFFICE: this comes from the office, no person did it */\n    } catch (e) {}\n")]
B = [('        if(!_skip) _applyOrQueue(row.key, _val);\n',
  '        var _tko = window._gcTypedKeep; if(!_skip) _applyOrQueue(row.key, _tko && _tko.from ? _tko.from(_val) : _val);   /* patch FROMOFFICE */\n'),
 ('try{ if(window._applyOrQueue) window._applyOrQueue(key, m); }catch(e){}\n            /* patch LEADPERF',
  'try{ if(window._applyOrQueue) window._applyOrQueue(key, _tk && _tk.from ? _tk.from(m) : m); }catch(e){}\n            /* patch LEADPERF'),
 ("      else { try{ if(window._gcApplySync) window._gcApplySync(k, k === 'leads' ? _ffKeepLocalLeads(_pendingApply[k]) : _pendingApply[k]); }catch(e){} }",
  "      else { try{ var _tkf = window._gcTypedKeep, _dr = function(){ if(window._gcApplySync) window._gcApplySync(k, k === 'leads' ? _ffKeepLocalLeads(_pendingApply[k]) : _pendingApply[k]); }; if(_tkf && _tkf.office) _tkf.office(_pendingApply[k], _dr); else _dr(); }catch(e){} }   /* patch FROMOFFICE */"),
 ("          if(window._gcApplySync && Array.isArray(list)) window._gcApplySync('projects', list);\n        }catch(e){}\n      }, 400);",
  "          var tk = window._gcTypedKeep, go = function(){ if(window._gcApplySync && Array.isArray(list) && list.length) window._gcApplySync('projects', list); };\n          if(tk && tk.office) tk.office(tk.from(list), go); else go();\n        }catch(e){}\n      }, 400);"),
 ('    var val = await idbGet(SYNC_KEYS[i]);\n    if(val !== null && val !== undefined){\n      var _now = JSON.stringify(val);\n      var _fgd',
  '    var _osv = _openSaves && _openSaves[SYNC_KEYS[i]]; if(_osv) delete _openSaves[SYNC_KEYS[i]];   /* patch FROMOFFICE: what is saved from here on is looked at below */\n    var val = await idbGet(SYNC_KEYS[i]);\n    if(val !== null && val !== undefined){\n      var _now = JSON.stringify(val);\n      var _fgd'),
 ('if((_openSaves && _openSaves[SYNC_KEYS[i]] && _idbSnapshot',
  'if((_osv && _idbSnapshot'),
 ('  }\n  _openSaves = null;\n}',
  '  }\n  /* patch FROMOFFICE: a list a person saved after this look had already passed it goes up too */\n  for(var _or = 0; _or < 5 && _openSaves; _or++){\n    var _ol = Object.keys(_openSaves); if(!_ol.length) break; _openSaves = {};\n    for(var _oi = 0; _oi < _ol.length; _oi++){ var _ov = await idbGet(_ol[_oi]); if(_ov !== null && _ov !== undefined && _idbSnapshot[_ol[_oi]] !== JSON.stringify(_ov)) window._gcSyncDirty(_ol[_oi]); }\n  }\n  _openSaves = null;\n}'),
 ('      try{ job.fn.apply(window, freshArgs(names[i], job.args)); n++; }catch(e){}\n',
  '      try{ var tk = window._gcTypedKeep, ja = freshArgs(names[i], job.args); if(job.office && tk && tk.office) tk.office(tk.from(ja), function(){ job.fn.apply(window, ja); }); else { var jk = KEY_OF[names[i]] || String(names[i]).split(\':\')[1] || \'\', jl = ja && ja.length - 1; if(tk && tk.drop && jk && Array.isArray(ja[jl])){ ja = [].slice.call(ja); ja[jl] = tk.drop(jk, ja[jl]); } job.fn.apply(window, ja); } n++; }catch(e){}   /* patch FROMOFFICE: held or not, it still comes from the office */\n'),
 ('  waiting[name] = {fn:fn, args:args, at:Date.now()};\n',
  "  waiting[name] = {fn:fn, args:args, at:Date.now()};\n  try{ var tk = window._gcTypedKeep; if(tk && args && tk.how(args[args.length - 1]) === 'sync') waiting[name].office = 1; }catch(_o){}   /* patch FROMOFFICE */\n")]
def go(name, pairs):
    p = os.path.join(R, name); t = open(p, encoding='utf-8', newline='').read(); n = 0
    for a, b in pairs:
        if b in t: continue
        if t.count(a) != 1: print('FROMOFFICE: %s: a place was found %d times: %s' % (name, t.count(a), a.strip()[:90])); sys.exit(1)
        t = t.replace(a, b); n += 1
    if n: open(p + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.tmp', p)
    print(name + ': ' + ('patched ' + MARK if n else 'already patched'))
if os.path.exists(os.path.join(R, 'tools/syncall.js')): go('tools/syncall.js', A)
go('index.html', A + B)
