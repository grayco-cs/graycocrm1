"""patch FRAMINGPRICE (owner 12/9: "something is wrong with how we are bidding framing, it looks way low").

Root causes found in the estimate builder's framing calculator:
 · Framing LABOR silently dropped. The labor menu defaulted to "New construction — $ per floor SF"; when the
   Floor SF box was left empty the calculator showed a small amber note and added NO labor line. Saved framing
   zones did the same ("no labor") — so a partition job went out as studs + track only (e.g. 1,424 LF studs /
   190 LF track / 240 LF studs / 100 LF track and no labor at all).
 · Stud LF was easy to read as wall LF. "Metal studs — 1,424 LF" is stud STOCK (stud count × wall height), not
   wall length; the lines carried no size, no height and no wall LF.
 · Wood framing material was counted TWICE (studs + plates from the 2x4 rate, then again from the size pull-downs).
 · Quick Build priced framing labor at a $/floor-SF rate times WALL SF (LF × height) and put studs in at $0.

What changes:
 · Owner-set default framing labor: settings.frWallLaborLF — $ per LF of WALL (default $5.00, editable by the
   Owner / an executive in Settings). The calculator now defaults to "$ per LF of wall" at that rate.
 · A floor-SF choice with no Floor SF never drops labor: it falls back to wall LF × the owner rate, with a note.
 · Material lines carry size, wall height, stud count and wall LF; track = top + bottom = 2 × wall LF.
 · Wood: one set of stud/plate lines, priced from the size pull-downs.
 · Quick Build: labor = Floor SF × tier when Floor SF is given, else wall LF × owner rate; studs/track priced.
"""
import re, base64, sys
P = 'index.html'; src = open(P).read()
MARK = '/*FRAMINGPRICE*/'
if MARK in src: print('already patched'); sys.exit(0)
def rep(a, b, n=1):
    global src
    c = src.count(a); assert c == n, (a[:90], c); src = src.replace(a, b)

# ── 1. the builder's form (stored base64 in _estHTML) ──
m = re.search(r"var _estHTML=decodeURIComponent\(escape\(atob\('([A-Za-z0-9+/=]+)'\)\)\);", src)
assert m
h = base64.b64decode(m.group(1)).decode('utf-8')
def hrep(a, b):
    global h
    c = h.count(a); assert c == 1, (a[:90], c); h = h.replace(a, b)
hrep('''            <option value="sf" selected>New construction — $ per floor SF</option>
            <option value="wall">Partition — $ per LF of wall</option>''',
     '''            <option value="wall" selected>Walls / partitions — $ per LF of wall (owner default)</option>
            <option value="sf">New construction — $ per floor SF</option>''')
hrep('''<input id="fr-labor-rate" type="number" min="0" step="0.25" value="5.50" oninput="calcFr()"><div id="fr-rate-hint" style="font-size:10px;color:var(--text2)">we pay $4.50–6.50 · default $5.50</div>''',
     '''<input id="fr-labor-rate" type="number" min="0" step="0.25" value="" placeholder="owner default" oninput="calcFr()"><div id="fr-rate-hint" style="font-size:10px;color:var(--text2)">$ per LF of wall — owner default from Settings</div>''')
hrep('''      <div class="f"><label>Default equipment margin (multiplier)</label><input id="set-eq-mult" type="number" min="1" step="0.01" value="1.30" oninput="saveSettings()"></div>
    </div>''', '''      <div class="f"><label>Default equipment margin (multiplier)</label><input id="set-eq-mult" type="number" min="1" step="0.01" value="1.30" oninput="saveSettings()"></div>
    </div>
    <div class="g2"><!--FRAMINGPRICE-->
      <div class="f"><label>Framing labor — $ per LF of WALL (what we pay; default for walls / partitions)</label><input id="set-fr-wall-lf" type="number" min="0" step="0.25" value="5.00" oninput="saveSettings()"><div id="set-fr-wall-lf-note" style="font-size:10px;color:var(--text2)">Per linear foot of wall run — not per LF of stud. Owner / executive sets this.</div></div>
    </div>''')
enc = base64.b64encode(h.encode('utf-8')).decode()
src = src[:m.start(1)] + enc + src[m.end(1):]

# ── 2. settings: owner-set $/LF of wall ──
rep("mhCharge:75,mhCost:44.44,crmUrl:'',crmKey:'',jobState:'TN',msContractorTax:3.5};\n",
    "mhCharge:75,mhCost:44.44,crmUrl:'',crmKey:'',jobState:'TN',msContractorTax:3.5,frWallLaborLF:5};\n"
    + MARK + """
/* Framing labor default — $ per LF of WALL run (owner 12/9: "we pay $5/LF of wall"). Stored in the shared
   estimate-builder settings so the Owner can change it; never a stud-LF rate (stud LF = studs × wall height). */
function _frWallRate(){ var v=parseFloat(settings&&settings.frWallLaborLF); return (isFinite(v)&&v>0)?v:5; }
function _frCanSetWallRate(){ try{ return !!(window.__gcExec&&window.__gcExec.me().admin); }catch(e){ return false; } }
/* a pull-down's chosen size, without its price: '3-5/8" 20ga', '2×4 SPF stud' */
function _frSizeOf(id){ try{ var s=qs(id); if(!s||s.selectedIndex<0) return ''; var t=String(s.options[s.selectedIndex].text||'');
  return t.replace(/\\s*\\(\\$[^)]*\\)\\s*/g,' ').replace(/\\s*—\\s*\\$.*$/,'').replace(/^\\s*metal\\s+(studs?|track)\\s*/i,'').replace(/\\s*(metal\\s+)?(stud|track|plate)\\s*$/i,'').replace(/No material cost/i,'').trim(); }catch(e){ return ''; } }
function _frSizeFromCost(list,cost){ var o=(list||[]).find(function(x){ return x.v!=='0'&&Math.abs(parseFloat(x.v)-cost)<0.0005; });
  return o?String(o.l).replace(/\\s*\\(\\$[^)]*\\)\\s*/g,' ').replace(/^\\s*metal\\s+(studs?|track)\\s*/i,'').replace(/\\s*(metal\\s+)?(stud|track|plate)\\s*$/i,'').trim():''; }
""")
rep("""  if(qs('set-mh-cost'))qs('set-mh-cost').value=settings.mhCost||44.44;
  qs('set-eq-mult').value=settings.eqMult;""", """  if(qs('set-mh-cost'))qs('set-mh-cost').value=settings.mhCost||44.44;
  if(qs('set-fr-wall-lf')){ var _fw=qs('set-fr-wall-lf'); _fw.value=_frWallRate().toFixed(2); _fw.disabled=!_frCanSetWallRate();
    var _fn=qs('set-fr-wall-lf-note'); if(_fn) _fn.textContent='Per linear foot of wall run — not per LF of stud. '+(_fw.disabled?'Only the Owner or an executive can change this.':'Owner / executive setting.'); }
  qs('set-eq-mult').value=settings.eqMult;""")
rep("""  settings.mhCost=qv('set-mh-cost')||44.44;
  settings.eqMult=""", """  settings.mhCost=qv('set-mh-cost')||44.44;
  if(qs('set-fr-wall-lf')&&_frCanSetWallRate()){ var _fwv=parseFloat(qs('set-fr-wall-lf').value); if(isFinite(_fwv)&&_fwv>0) settings.frWallLaborLF=_fwv; }
  settings.eqMult=""")

# ── 3. labor menu: wall rate comes from the owner setting ──
rep("""  if(rh) rh.textContent=o==='wall'?'we charge $4.00–6.00 · default $5.00':'we pay $4.50–6.50 · default $5.50';
  if(ri && (reset || !ri.value)) ri.value=o==='wall'?'5.00':'5.50';""",
    """  if(rh) rh.textContent=o==='wall'?('$ per LF of wall run (not stud LF) · owner default $'+_frWallRate().toFixed(2)):'we pay $4.50–6.50 · default $5.50';
  if(ri && (reset || !ri.value)) ri.value=o==='wall'?_frWallRate().toFixed(2):'5.50';""")

# ── 4. calcFr: labor never silently $0; wall rate default from settings ──
rep("""    else if(o==='wall'){ const rr=ur>0?ur:5; cost=lf*rr; desc=`Partition framing labor  --  ${fmtN(lf)} LF of wall`; note=`$${rr.toFixed(2)}/LF of wall`; }
    else { const rr=o==='sf'?(ur>0?ur:5.5):(parseFloat(o)||0);
      if(!fsf){ html+=`<div class="cr" style="border-top:.5px solid var(--bdr);margin-top:5px;padding-top:5px"><span style="color:var(--amber)">Enter the Floor SF to price framing labor ($${rr.toFixed(2)}/floor SF)</span><span></span></div>`; return; }
      cost=fsf*rr; desc=`Framing labor  --  ${fmtN(fsf)} floor SF`; note=`$${rr.toFixed(2)}/floor SF`; }""",
    """    else if(o==='wall'){ const rr=ur>0?ur:_frWallRate(); cost=lf*rr; desc=`Framing labor  --  ${fmtN(lf)} LF of wall @ ${ht}ft`; note=`$${rr.toFixed(2)}/LF of wall`; }
    else { const rr=o==='sf'?(ur>0?ur:5.5):(parseFloat(o)||0);
      if(!fsf){ /* FRAMINGPRICE: no Floor SF — never drop labor; price the wall run at the owner rate */
        const wr=_frWallRate(); cost=lf*wr; desc=`Framing labor  --  ${fmtN(lf)} LF of wall @ ${ht}ft`; note=`$${wr.toFixed(2)}/LF of wall (no Floor SF entered for $${rr.toFixed(2)}/floor SF)`;
        html+=`<div class="cr" style="border-top:.5px solid var(--bdr);margin-top:5px;padding-top:5px"><span style="color:var(--amber)">No Floor SF — labor priced by LF of wall at $${wr.toFixed(2)}. Enter Floor SF to use $${rr.toFixed(2)}/floor SF.</span><span></span></div>`; }
      else { cost=fsf*rr; desc=`Framing labor  --  ${fmtN(fsf)} floor SF`; note=`$${rr.toFixed(2)}/floor SF`; } }""")

# ── 5. calcFr wood: one set of material lines, sized from the pull-downs (was counted twice) ──
rep("""    const wood2x4LF=(wood2x4Rate&&wood2x4Rate.cost)||0.505;
    const woodPTRate=rates.find(r=>/2x4.*treat.*per LF/i.test(r.desc));
    const woodPTLF=(woodPTRate&&woodPTRate.cost)||0.706;""",
    """    const wood2x4LF=studSizeCost>0?studSizeCost:((wood2x4Rate&&wood2x4Rate.cost)||0.505);   /* FRAMINGPRICE: the size you picked */
    const woodPTRate=rates.find(r=>/2x4.*treat.*per LF/i.test(r.desc));
    const _wTrack=parseFloat(qvs('fr-track-size'))||0;
    const woodPTLF=_wTrack>0?_wTrack:((woodPTRate&&woodPTRate.cost)||0.706);
    const _wStudSz=_frSizeOf('fr-stud-size')||'2×4', _wPlateSz=_frSizeOf('fr-track-size')||'2×4 treated';""")
rep("""      {desc:`2x4 studs + double top plate`,cost:wood2x4LF,qty:Math.round(studPlateLF),unit:'LF',cat:'Framing',type:'material',calcNote:`${fmtN(total)} studs @ ${ht}ft + ${fmtN(top)} LF top plate = ${fmtN(studPlateLF)} LF @ $${wood2x4LF}/LF`},
      {desc:`Treated bottom plate`,cost:woodPTLF,""",
    """      {desc:`${_wStudSz} studs + double top plate  --  ${fmtN(total)} studs × ${ht}ft + 2 × ${fmtN(lf)} LF of wall = ${fmtN(studPlateLF)} LF`,cost:wood2x4LF,qty:Math.round(studPlateLF),unit:'LF',cat:'Framing',type:'material',calcNote:`${fmtN(total)} studs @ ${ht}ft + ${fmtN(top)} LF top plate = ${fmtN(studPlateLF)} LF @ $${wood2x4LF}/LF`},
      {desc:`${_wPlateSz} bottom plate  --  ${fmtN(lf)} LF of wall`,cost:woodPTLF,""")
rep("""  if(type==='wood'&&(studSizeCost>0||trackSizeCost>0)){
    const sLabel=""", """  if(false&&type==='wood'&&(studSizeCost>0||trackSizeCost>0)){   /* FRAMINGPRICE: was a second copy of the wood studs + plates */
    const sLabel=""")

# ── 6. calcFr metal: sizes, height and wall LF on the lines ──
rep("""c2lines.push({desc:`Metal studs ($${studSizeCost}/LF)`,cost:studSizeCost,""",
    """c2lines.push({desc:`Metal studs ${_frSizeOf('fr-stud-size')||('$'+studSizeCost+'/LF')}, ${ht}ft walls  --  ${fmtN(total)} pcs × ${ht}ft = ${fmtN(total*ht)} LF of stud (${fmtN(lf)} LF of wall @ ${oc}" OC)`,cost:studSizeCost,""")
rep("""c2lines.push({desc:`Metal track`,cost:trackSizeCost,""",
    """c2lines.push({desc:`Metal track ${_frSizeOf('fr-track-size')||('$'+trackSizeCost+'/LF')}  --  top + bottom 2 × ${fmtN(lf)} LF of wall = ${fmtN(lf*2)} LF`,cost:trackSizeCost,""")

# ── 7. zones: keep sizes; wall-rate default; floor mode with no Floor SF falls back to wall LF ──
rep("""    studSize:parseFloat(qvs('fr-stud-size'))||0,
    trackSize:parseFloat(qvs('fr-track-size'))||0,""", """    studSize:parseFloat(qvs('fr-stud-size'))||0,
    trackSize:parseFloat(qvs('fr-track-size'))||0,
    studLabel:_frSizeOf('fr-stud-size'), trackLabel:_frSizeOf('fr-track-size'),   /* FRAMINGPRICE */""")
rep("""laborRate: (function(o,ur){ return o==='sf'?(ur>0?ur:5.50):o==='wall'?(ur>0?ur:5.00):""",
    """laborRate: (function(o,ur){ return o==='sf'?(ur>0?ur:5.50):o==='wall'?(ur>0?ur:_frWallRate()):""")
rep("""      else if(z.laborOpt&&z.laborOpt!=='auto'&&z.laborOpt!=='none') rate=parseFloat(z.laborOpt)||5.00;
      else rate=5.00;
    }
    let labor=0;
    if(mode==='material') labor = matLF*rate;
    else if(mode==='sf') labor = wallSF*rate;
    else if(mode==='floor') labor = (z.floorSF||0)*rate;   /* ESTCALC2: new construction $/floor SF */""",
    """      else if(z.laborOpt&&z.laborOpt!=='auto'&&z.laborOpt!=='none') rate=parseFloat(z.laborOpt)||_frWallRate();
      else rate=_frWallRate();
    }
    let labor=0, fellBack=false;
    /* FRAMINGPRICE: a floor-SF zone with no Floor SF used to come out "no labor" — price its wall run instead */
    if(mode==='floor' && !(z.floorSF>0)){ mode='wall'; rate=_frWallRate(); fellBack=true; }
    if(mode==='material') labor = matLF*rate;
    else if(mode==='sf') labor = wallSF*rate;
    else if(mode==='floor') labor = (z.floorSF||0)*rate;   /* ESTCALC2: new construction $/floor SF */""")
rep("""    const mode = z.laborMode ||""", """    let mode = z.laborMode ||""")
rep("""    return {studs:studs, matLF:matLF, plateLF:plateLF, blockLF:blockLF, blockMatCost:blockMatCost, wallSF:wallSF, laborMode:mode, laborRate:rate, labor:labor};""",
    """    // Material plates: metal = top + bottom track (2 × wall LF); wood = double top + bottom plate (3 × wall LF).
    const plateMatLF=(z.lf||0)*(z.type==='metal'?2:3);
    return {studs:studs, matLF:matLF, plateLF:plateLF, plateMatLF:plateMatLF, blockLF:blockLF, blockMatCost:blockMatCost, wallSF:wallSF, laborMode:mode, laborRate:rate, labor:labor, fellBack:fellBack};""")
rep("""    if(z.trackSize>0)totalMatPre+=(z.lf||0)*2*z.trackSize;""", """    if(z.trackSize>0)totalMatPre+=zc.plateMatLF*z.trackSize;""")
rep("""            +'zz.laborRate=(this.value===\\'material\\')?1.00:(this.value===\\'sf\\'?0.75:(this.value===\\'floor\\'?5.50:(this.value===\\'none\\'?0:5.00)));}renderFrZones()">'""",
    """            +'zz.laborRate=(this.value===\\'material\\')?1.00:(this.value===\\'sf\\'?0.75:(this.value===\\'floor\\'?5.50:(this.value===\\'none\\'?0:_frWallRate())));}renderFrZones()">'""")
rep("""            : '<select onchange="var zz=frZones.find(x=>x.id===\\''+z.id+'\\');if(zz)zz.laborRate=parseFloat(this.value);renderFrZones()">'
              +[4.00,4.50,5.00,5.50,6.00].map(function(v){return '<option value="'+v.toFixed(2)+'"'+(Math.abs((z.laborRate||5)-v)<0.001?' selected':'')+'>$'+v.toFixed(2)+'/LF wall</option>';}).join('')
              +'</select>')""",
    """            : '<input type="number" value="'+(z.laborRate!=null?z.laborRate:_frWallRate())+'" min="0" step="0.25" title="$ per LF of wall run (not stud LF)" oninput="var zz=frZones.find(x=>x.id===\\''+z.id+'\\');if(zz)zz.laborRate=parseFloat(this.value)||0;renderFrZones()" placeholder="$/LF of wall">')""")
rep("""      } else {
        allZoneLines.push({desc:(z.name||'Zone')+' framing labor  --  '+fmtN(z.lf||0)+' LF of wall',cost:zc.labor,qty:1,cat:'Framing',type:'labor',calcNote:'$'+zc.laborRate.toFixed(2)+'/LF wall'});
      }
    }
    if(z.studSize>0){
      const studLF=zc.studs*(z.ht||10);
      allZoneLines.push({desc:(z.type==='metal'?'Metal studs':'Wood studs')+'  --  '+fmtN(studLF)+' LF',cost:studLF*z.studSize,qty:1,cat:'Framing',type:'material',calcNote:'$'+z.studSize+'/LF'});
    }
    if(z.trackSize>0){
      const trackLF=(z.lf||0)*2;
      allZoneLines.push({desc:(z.type==='metal'?'Metal track':'Treated plate')+'  --  '+fmtN(trackLF)+' LF',cost:trackLF*z.trackSize,qty:1,cat:'Framing',type:'material',calcNote:'$'+z.trackSize+'/LF'});
    }""",
    """      } else {
        allZoneLines.push({desc:(z.name||'Zone')+' framing labor  --  '+fmtN(z.lf||0)+' LF of wall @ '+(z.ht||10)+'ft',cost:zc.labor,qty:1,cat:'Framing',type:'labor',calcNote:'$'+zc.laborRate.toFixed(2)+'/LF of wall × '+fmtN(z.lf||0)+' LF'+(zc.fellBack?' (no Floor SF entered — owner wall rate)':'')});
      }
    }
    /* FRAMINGPRICE: stud LF is studs × wall height — NOT wall LF. Lines say size, height, count and wall LF. */
    const _isM=z.type==='metal', _ht=(z.ht||10);
    const _sSz=z.studLabel||_frSizeFromCost(_isM?FR_METAL_STUDS:FR_WOOD_STUDS,z.studSize)||('$'+z.studSize+'/LF');
    const _tSz=z.trackLabel||_frSizeFromCost(_isM?FR_METAL_TRACKS:(typeof FR_WOOD_PLATES!=='undefined'?FR_WOOD_PLATES:[]),z.trackSize)||('$'+z.trackSize+'/LF');
    if(z.studSize>0){
      const studLF=zc.studs*_ht;
      allZoneLines.push({desc:(z.name||'Zone')+' '+(_isM?'metal studs ':'wood studs ')+_sSz+', '+_ht+'ft walls  --  '+fmtN(zc.studs)+' pcs × '+_ht+'ft = '+fmtN(studLF)+' LF of stud ('+fmtN(z.lf||0)+' LF of wall @ '+(z.oc||16)+'" OC)',cost:z.studSize,qty:Math.round(studLF),unit:'LF',cat:'Framing',type:'material',calcNote:'$'+z.studSize+'/LF of stud'});
    }
    if(z.trackSize>0){
      const trackLF=zc.plateMatLF;
      allZoneLines.push({desc:(z.name||'Zone')+' '+(_isM?'metal track '+_tSz+'  --  top + bottom 2 × ':'plates '+_tSz+'  --  2 top + 1 bottom 3 × ')+fmtN(z.lf||0)+' LF of wall = '+fmtN(trackLF)+' LF',cost:z.trackSize,qty:Math.round(trackLF),unit:'LF',cat:'Framing',type:'material',calcNote:'$'+z.trackSize+'/LF'});
    }""")

# ── 8. Quick Build: labor by the right unit, studs/track priced ──
rep("""    if(frtype==='metal'){newLines.push({id:uid(),desc:`Metal studs ${oc}" OC  --  ${fmtN(total)} pcs`,cost:0,qty:total,cat:'Framing',type:'material',mult:'type',calcNote:`${fmtN(lf)} LF`});newLines.push({id:uid(),desc:`Metal track  --  ${fmtN(lf*2)} LF`,cost:0,qty:lf*2,cat:'Framing',type:'material',mult:'type',calcNote:'LF x 2'});}
    else{newLines.push({id:uid(),desc:`Wood studs ${oc}" OC  --  ${fmtN(total)} pcs`,cost:0,qty:total,cat:'Framing',type:'material',mult:'type',calcNote:''});}
    const qbFloorSF=qv('qb-floorsf')||0; const qbTier=qbFloorSF||wallSF; const laborR=qbTier>=10000?4.50:qbTier>=5000?5.00:5.50;
    newLines.push({id:uid(),desc:`Framing labor ${fmtN(wallSF)} SF`,cost:laborR*wallSF,qty:1,cat:'Framing',type:'labor',mult:'type',calcNote:`$${laborR}/SF`});""",
    """    /* FRAMINGPRICE: studs/track were $0 and labor was a $/floor-SF rate × WALL SF */
    const studLF=total*ht;
    if(frtype==='metal'){
      const sO=FR_METAL_STUDS.find(o=>o.sel)||FR_METAL_STUDS[2], tO=FR_METAL_TRACKS.find(o=>o.sel)||FR_METAL_TRACKS[1];
      const sR=parseFloat(sO.v)||0, tR=parseFloat(tO.v)||0, sL=_frSizeFromCost(FR_METAL_STUDS,sR), tL=_frSizeFromCost(FR_METAL_TRACKS,tR);
      newLines.push({id:uid(),desc:`Metal studs ${sL}, ${ht}ft walls  --  ${fmtN(total)} pcs × ${ht}ft = ${fmtN(studLF)} LF of stud (${fmtN(lf)} LF of wall @ ${oc}" OC)`,cost:sR,qty:Math.round(studLF),unit:'LF',cat:'Framing',type:'material',mult:'type',calcNote:`$${sR}/LF of stud`});
      newLines.push({id:uid(),desc:`Metal track ${tL}  --  top + bottom 2 × ${fmtN(lf)} LF of wall = ${fmtN(lf*2)} LF`,cost:tR,qty:Math.round(lf*2),unit:'LF',cat:'Framing',type:'material',mult:'type',calcNote:`$${tR}/LF`});}
    else{
      const w4=rates.find(r=>/2x4.*per LF/i.test(r.desc)&&!/treat/i.test(r.desc)), wPT=rates.find(r=>/2x4.*treat.*per LF/i.test(r.desc));
      const w4R=(w4&&w4.cost)||0.505, wPTR=(wPT&&wPT.cost)||0.706;
      newLines.push({id:uid(),desc:`2×4 studs + double top plate, ${ht}ft walls  --  ${fmtN(total)} studs × ${ht}ft + 2 × ${fmtN(lf)} LF of wall = ${fmtN(studLF+lf*2)} LF`,cost:w4R,qty:Math.round(studLF+lf*2),unit:'LF',cat:'Framing',type:'material',mult:'type',calcNote:`$${w4R}/LF`});
      newLines.push({id:uid(),desc:`2×4 treated bottom plate  --  ${fmtN(lf)} LF of wall`,cost:wPTR,qty:Math.round(lf),unit:'LF',cat:'Framing',type:'material',mult:'type',calcNote:`$${wPTR}/LF`});}
    const qbFloorSF=qv('qb-floorsf')||0;
    if(qbFloorSF>0){ const laborR=qbFloorSF>=10000?4.50:qbFloorSF>=5000?5.00:5.50;
      newLines.push({id:uid(),desc:`Framing labor  --  ${fmtN(qbFloorSF)} floor SF`,cost:laborR*qbFloorSF,qty:1,cat:'Framing',type:'labor',mult:'type',calcNote:`$${laborR}/floor SF`}); }
    else { const wr=_frWallRate();
      newLines.push({id:uid(),desc:`Framing labor  --  ${fmtN(lf)} LF of wall @ ${ht}ft`,cost:wr*lf,qty:1,cat:'Framing',type:'labor',mult:'type',calcNote:`$${wr.toFixed(2)}/LF of wall`}); }""")

open(P, 'w').write(src)
print('patched FRAMINGPRICE')
