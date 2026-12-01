#!/usr/bin/env python3
"""Writes the small test plans used by tests/import2.smoke.cjs (run: python3 planbuilder/tests/fixtures/make-fixtures.py).

All of them are drawn here from scratch (no third-party files), so they are free to use like the rest of the repo:
  house-2storey.ifc  IFC4 in millimetres: two storeys, walls (IfcWallStandardCase + IfcWall), doors, windows,
                     spaces with names and areas (Qto), a slab and a stair, with colours.
  shed.obj/.mtl      a 10' x 8' shed with a gable roof, in feet, two materials.
  shed.dae           the same shed as Collada (metres), like a SketchUp export.
  box.gltf           a 1 m cube as glTF 2.0 with the buffer inlined (data: URI).
  plan-angled.dxf    a 36' x 24' plan in inches with a 45 degree corner wall, door swing arcs (ARC and a
                     bulged LWPOLYLINE), a CIRCLE column, dimension entities and no $INSUNITS.
  plan-3pages.pdf    a 3-page PDF: cover sheet, floor plan (page 2), elevations.
"""
import base64, math, os, struct, zlib

HERE = os.path.dirname(os.path.abspath(__file__))


# ---------------------------------------------------------------- IFC
class Ifc:
    def __init__(self):
        self.lines = []
        self.n = 0

    def add(self, s):
        self.n += 1
        self.lines.append(f"#{self.n}={s};")
        return f"#{self.n}"


def guid(i):
    chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$"
    out = ""
    v = i * 7919 + 123456789
    for _ in range(22):
        out += chars[v % 64]
        v = v // 64 + i * 31 + 17
    return "'" + out + "'"


def make_ifc():
    f = Ifc()
    gi = [0]

    def g():
        gi[0] += 1
        return guid(gi[0])

    A = f.add
    own = "$"
    P = lambda x, y, z=0.0: A(f"IFCCARTESIANPOINT(({x:.1f},{y:.1f},{z:.1f}))")
    P2 = lambda x, y: A(f"IFCCARTESIANPOINT(({x:.1f},{y:.1f}))")
    D = lambda x, y, z: A(f"IFCDIRECTION(({x:.6f},{y:.6f},{z:.6f}))")
    origin = P(0, 0, 0)
    zdir = D(0, 0, 1)
    xdir = D(1, 0, 0)
    world = A(f"IFCAXIS2PLACEMENT3D({origin},{zdir},{xdir})")
    ctx = A(f"IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,{world},$)")
    body = A(f"IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,{ctx},$,.MODEL_VIEW.,$)")
    u1 = A("IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)")
    u2 = A("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)")
    u3 = A("IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)")
    u4 = A("IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)")
    units = A(f"IFCUNITASSIGNMENT(({u1},{u2},{u3},{u4}))")
    proj = A(f"IFCPROJECT({g()},{own},'Test house',$,$,$,$,({ctx}),{units})")
    site_pl = A(f"IFCLOCALPLACEMENT($,{world})")
    site = A(f"IFCSITE({g()},{own},'Site',$,$,{site_pl},$,$,.ELEMENT.,$,$,$,$,$)")
    bld_pl = A(f"IFCLOCALPLACEMENT({site_pl},{world})")
    bld = A(f"IFCBUILDING({g()},{own},'House',$,$,{bld_pl},$,$,.ELEMENT.,$,$,$)")
    A(f"IFCRELAGGREGATES({g()},{own},$,$,{proj},({site}))")
    A(f"IFCRELAGGREGATES({g()},{own},$,$,{site},({bld}))")

    def color(name, r, gg, b, transp=0.0):
        rgb = A(f"IFCCOLOURRGB($,{r},{gg},{b})")
        rend = A(f"IFCSURFACESTYLERENDERING({rgb},{transp},$,$,$,$,$,$,.NOTDEFINED.)")
        return A(f"IFCSURFACESTYLE('{name}',.BOTH.,({rend}))")

    s_wall = color('Plaster', 0.93, 0.91, 0.86)
    s_ext = color('Brick', 0.62, 0.32, 0.24)
    s_door = color('Oak', 0.55, 0.38, 0.22)
    s_win = color('Glass', 0.55, 0.75, 0.9, 0.6)
    s_slab = color('Concrete', 0.6, 0.6, 0.6)
    s_stair = color('Pine', 0.8, 0.65, 0.42)

    def box_solid(dx, dy, dz, cx=0.0, cy=0.0, style=None, z0=0.0):
        """Rectangle profile dx x dy centred at (cx, cy), extruded dz up from z0. Returns a shape representation."""
        p = P2(cx, cy)
        a2 = A(f"IFCAXIS2PLACEMENT2D({p},$)")
        prof = A(f"IFCRECTANGLEPROFILEDEF(.AREA.,$,{a2},{dx:.1f},{dy:.1f})")
        pos = A(f"IFCAXIS2PLACEMENT3D({P(0, 0, z0)},$,$)")
        solid = A(f"IFCEXTRUDEDAREASOLID({prof},{pos},{zdir},{dz:.1f})")
        if style:
            A(f"IFCSTYLEDITEM({solid},({style}),$)")
        rep = A(f"IFCSHAPEREPRESENTATION({body},'Body','SweptSolid',({solid}))")
        return A(f"IFCPRODUCTDEFINITIONSHAPE($,$,({rep}))")

    def poly_solid(pts, dz, style=None, z0=0.0):
        ps = [P2(x, y) for x, y in pts] + []
        ps.append(ps[0])
        pl = A(f"IFCPOLYLINE(({','.join(ps)}))")
        prof = A(f"IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,{pl})")
        pos = A(f"IFCAXIS2PLACEMENT3D({P(0, 0, z0)},$,$)")
        solid = A(f"IFCEXTRUDEDAREASOLID({prof},{pos},{zdir},{dz:.1f})")
        if style:
            A(f"IFCSTYLEDITEM({solid},({style}),$)")
        rep = A(f"IFCSHAPEREPRESENTATION({body},'Body','SweptSolid',({solid}))")
        return A(f"IFCPRODUCTDEFINITIONSHAPE($,$,({rep}))")

    def placement(rel, x, y, z=0.0, ang=0.0):
        d = D(math.cos(ang), math.sin(ang), 0)
        ax = A(f"IFCAXIS2PLACEMENT3D({P(x, y, z)},{zdir},{d})")
        return A(f"IFCLOCALPLACEMENT({rel},{ax})")

    def qto(target, name, items):
        qs = []
        for kind, qn, v in items:
            if kind == 'L':
                qs.append(A(f"IFCQUANTITYLENGTH('{qn}',$,$,{v:.1f},$)"))
            else:
                qs.append(A(f"IFCQUANTITYAREA('{qn}',$,$,{v:.3f},$)"))
        eq = A(f"IFCELEMENTQUANTITY({g()},{own},'{name}',$,$,({','.join(qs)}))")
        A(f"IFCRELDEFINESBYPROPERTIES({g()},{own},$,$,({target}),{eq})")

    FT = 304.8
    storeys = []

    def storey(name, elev, height, walls, doors, windows, spaces, slab=None, stair=None, cls='IFCWALLSTANDARDCASE'):
        spl = placement(bld_pl, 0, 0, elev)
        st = A(f"IFCBUILDINGSTOREY({g()},{own},'{name}',$,$,{spl},$,$,.ELEMENT.,{elev:.1f})")
        storeys.append(st)
        contained = []
        wall_ids = []
        for (x0, y0, x1, y1, t, ext) in walls:
            L = math.hypot(x1 - x0, y1 - y0)
            ang = math.atan2(y1 - y0, x1 - x0)
            pl = placement(spl, x0, y0, 0, ang)
            shape = box_solid(L, t, height, L / 2, 0, s_ext if ext else s_wall)
            w = A(f"{cls}({g()},{own},'{'Exterior' if ext else 'Interior'} wall',$,$,{pl},{shape},$,$)")
            qto(w, 'Qto_WallBaseQuantities', [('L', 'Length', L), ('L', 'Width', t), ('L', 'Height', height)])
            contained.append(w)
            wall_ids.append((w, x0, y0, ang, t, pl))
        def fill(kind, wi, at, width, h, sill, name):
            w, x0, y0, ang, t, wpl = wall_ids[wi]
            opl = placement(wpl, at - width / 2, 0, sill)
            oshape = box_solid(width, t + 20, h, width / 2, 0)
            op = A(f"IFCOPENINGELEMENT({g()},{own},'Opening',$,$,{opl},{oshape},$,.OPENING.)")
            A(f"IFCRELVOIDSELEMENT({g()},{own},$,$,{w},{op})")
            fpl = placement(opl, 0, 0, 0)
            if kind == 'door':
                fshape = box_solid(width, 45, h, width / 2, 0, s_door)
                e = A(f"IFCDOOR({g()},{own},'{name}',$,$,{fpl},{fshape},$,{h:.1f},{width:.1f},.DOOR.,.SINGLE_SWING_LEFT.,$)")
            else:
                fshape = box_solid(width, 30, h, width / 2, 0, s_win)
                e = A(f"IFCWINDOW({g()},{own},'{name}',$,$,{fpl},{fshape},$,{h:.1f},{width:.1f},.WINDOW.,.SINGLE_PANEL.,$)")
            A(f"IFCRELFILLSELEMENT({g()},{own},$,$,{op},{e})")
            if name == 'Bedroom door':   # what the door is made of, the way Revit writes it
                mat = A("IFCMATERIAL('Solid core wood',$,$)")
                A(f"IFCRELASSOCIATESMATERIAL({g()},{own},$,$,({e}),{mat})")
            contained.append(e)
        for d in doors:
            fill('door', *d)
        for wn in windows:
            fill('window', *wn)
        sp_ids = []
        for (num, long, pts) in spaces:
            pl = placement(spl, 0, 0, 0)
            shape = poly_solid(pts, height)
            sp = A(f"IFCSPACE({g()},{own},'{num}',$,$,{pl},{shape},'{long}',.ELEMENT.,.INTERNAL.,$)")
            area = 0.0
            for i in range(len(pts)):
                xa, ya = pts[i]
                xb, yb = pts[(i + 1) % len(pts)]
                area += xa * yb - xb * ya
            qto(sp, 'Qto_SpaceBaseQuantities', [('A', 'NetFloorArea', abs(area) / 2 / 1e6)])
            cover = {'Kitchen': 'Porcelain tile', 'Bedroom': 'Carpet'}.get(long)
            if cover:   # the room's finish as a property (Pset_SpaceCoveringRequirements)
                pr = A(f"IFCPROPERTYSINGLEVALUE('FloorCovering',$,IFCLABEL('{cover}'),$)")
                ps = A(f"IFCPROPERTYSET({g()},{own},'Pset_SpaceCoveringRequirements',$,({pr}))")
                A(f"IFCRELDEFINESBYPROPERTIES({g()},{own},$,$,({sp}),{ps})")
            sp_ids.append(sp)
        if sp_ids:
            A(f"IFCRELAGGREGATES({g()},{own},$,$,{st},({','.join(sp_ids)}))")
        if slab:
            pl = placement(spl, 0, 0, 0)
            shape = poly_solid(slab, 150, s_slab, -150)
            sl = A(f"IFCSLAB({g()},{own},'Floor slab',$,$,{pl},{shape},$,.FLOOR.)")
            contained.append(sl)
        if stair:
            x, y, w, d = stair
            pl = placement(spl, x, y, 0)
            shape = box_solid(w, d, height, w / 2, d / 2, s_stair)
            s = A(f"IFCSTAIR({g()},{own},'Stair',$,$,{pl},{shape},$,.STRAIGHT_RUN_STAIR.)")
            contained.append(s)
        A(f"IFCRELCONTAINEDINSPATIALSTRUCTURE({g()},{own},$,$,({','.join(contained)}),{st})")

    W, H, T = 40 * FT, 30 * FT, 200.0
    # IFC y runs north; the plan's front (south) wall is y = 0
    ext = [(0, 0, W, 0, T, True), (W, 0, W, H, T, True), (W, H, 0, H, T, True), (0, H, 0, 0, T, True)]
    ints = [(20 * FT, 0, 20 * FT, H, 120.0, False), (20 * FT, 15 * FT, W, 15 * FT, 120.0, False)]
    t2, ti = T / 2, 60.0
    storey('Level 1', 0.0, 9 * FT, ext + ints,
           doors=[(0, 10 * FT, 914.4, 2032, 0, 'Front door'), (4, 7 * FT, 812.8, 2032, 0, 'Bedroom door'), (5, 10 * FT, 812.8, 2032, 0, 'Kitchen door')],
           windows=[(2, 30 * FT, 1219.2, 1219.2, 914.4, 'Living window'), (1, 22 * FT, 914.4, 1219.2, 914.4, 'Kitchen window')],
           spaces=[('101', 'Living Room', [(t2, t2), (20 * FT - ti, t2), (20 * FT - ti, H - t2), (t2, H - t2)]),
                   ('102', 'Bedroom', [(20 * FT + ti, t2), (W - t2, t2), (W - t2, 15 * FT - ti), (20 * FT + ti, 15 * FT - ti)]),
                   ('103', 'Kitchen', [(20 * FT + ti, 15 * FT + ti), (W - t2, 15 * FT + ti), (W - t2, H - t2), (20 * FT + ti, H - t2)])],
           slab=[(0, 0), (W, 0), (W, H), (0, H)], stair=(2 * FT, 2 * FT, 3 * FT, 12 * FT))
    W2, H2 = 20 * FT, 30 * FT
    storey('Level 2', 10 * FT, 8 * FT, [(0, 0, W2, 0, T, True), (W2, 0, W2, H2, T, True), (W2, H2, 0, H2, T, True), (0, H2, 0, 0, T, True)],
           doors=[], windows=[(0, 10 * FT, 914.4, 1219.2, 914.4, 'Bonus window')],
           spaces=[('201', 'Bonus Room', [(t2, t2), (W2 - t2, t2), (W2 - t2, H2 - t2), (t2, H2 - t2)])],
           slab=[(0, 0), (W2, 0), (W2, H2), (0, H2)], cls='IFCWALL')
    A(f"IFCRELAGGREGATES({g()},{own},$,$,{bld},({','.join(storeys)}))")
    head = ("ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [DesignTransferView]'),'2;1');\n"
            "FILE_NAME('house-2storey.ifc','2026-11-29T00:00:00',('PlanBuilder tests'),('GrayCo'),'make-fixtures.py','make-fixtures.py','');\n"
            "FILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n")
    return head + "\n".join(f.lines) + "\nENDSEC;\nEND-ISO-10303-21;\n"


# ---------------------------------------------------------------- shed (OBJ / DAE / glTF)
def shed_mesh():
    """10 x 8 ft box 8 ft tall + gable roof to 11 ft. Returns (verts in feet, y up, faces by material)."""
    w, d, h, r = 10.0, 8.0, 8.0, 11.0
    v = [(0, 0, 0), (w, 0, 0), (w, 0, d), (0, 0, d), (0, h, 0), (w, h, 0), (w, h, d), (0, h, d), (0, r, d / 2), (w, r, d / 2)]
    walls = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (0, 3, 2, 1), (5, 6, 9), (7, 4, 8)]
    roof = [(4, 5, 9, 8), (6, 7, 8, 9)]
    return v, {'Siding': walls, 'Roofing': roof}


def make_obj():
    v, faces = shed_mesh()
    o = ["# shed, feet", "mtllib shed.mtl", "o Shed"] + [f"v {x} {y} {z}" for x, y, z in v]
    for m, fs in faces.items():
        o.append(f"usemtl {m}")
        o += ["f " + " ".join(str(i + 1) for i in f) for f in fs]
    mtl = "newmtl Siding\nKd 0.80 0.74 0.60\n\nnewmtl Roofing\nKd 0.25 0.27 0.30\n"
    return "\n".join(o) + "\n", mtl


def make_dae():
    v, faces = shed_mesh()
    k = 0.3048
    pos = " ".join(f"{x * k:.4f} {y * k:.4f} {z * k:.4f}" for x, y, z in v)
    mats = {'Siding': (0.8, 0.74, 0.6), 'Roofing': (0.25, 0.27, 0.3)}
    effects = "".join(f'<effect id="{m}-fx"><profile_COMMON><technique sid="c"><lambert><diffuse><color>{c[0]} {c[1]} {c[2]} 1</color></diffuse></lambert></technique></profile_COMMON></effect>' for m, c in mats.items())
    materials = "".join(f'<material id="{m}-mat" name="{m}"><instance_effect url="#{m}-fx"/></material>' for m in mats)
    polys = ""
    for m, fs in faces.items():
        vc = " ".join(str(len(f)) for f in fs)
        p = " ".join(str(i) for f in fs for i in f)
        polys += f'<polylist material="{m}" count="{len(fs)}"><input semantic="VERTEX" source="#shed-v" offset="0"/><vcount>{vc}</vcount><p>{p}</p></polylist>'
    binds = "".join(f'<instance_material symbol="{m}" target="#{m}-mat"/>' for m in mats)
    return f'''<?xml version="1.0" encoding="utf-8"?>
<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">
<asset><contributor><authoring_tool>make-fixtures.py</authoring_tool></contributor><unit meter="1" name="meter"/><up_axis>Y_UP</up_axis></asset>
<library_effects>{effects}</library_effects>
<library_materials>{materials}</library_materials>
<library_geometries><geometry id="shed" name="Shed"><mesh>
<source id="shed-p"><float_array id="shed-pa" count="{len(v) * 3}">{pos}</float_array><technique_common><accessor source="#shed-pa" count="{len(v)}" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>
<vertices id="shed-v"><input semantic="POSITION" source="#shed-p"/></vertices>
{polys}
</mesh></geometry></library_geometries>
<library_visual_scenes><visual_scene id="Scene"><node id="ShedNode" name="Shed"><instance_geometry url="#shed"><bind_material><technique_common>{binds}</technique_common></bind_material></instance_geometry></node></visual_scene></library_visual_scenes>
<scene><instance_visual_scene url="#Scene"/></scene>
</COLLADA>
'''


def make_fbx():
    """The shed as an ASCII FBX 7.3 in centimetres (one mesh, one material), the way many tools export."""
    v, faces = shed_mesh()
    k = 30.48
    verts = ",".join(f"{x * k:.2f},{y * k:.2f},{z * k:.2f}" for x, y, z in v)
    idx = []
    for fs in faces.values():
        for f in fs:
            idx += list(f[:-1]) + [-(f[-1] + 1)]
    return f'''; FBX 7.3.0 project file
; ----------------------------------------------------
FBXHeaderExtension:  {{
	FBXHeaderVersion: 1003
	FBXVersion: 7300
	Creator: "make-fixtures.py"
}}
GlobalSettings:  {{
	Version: 1000
	Properties70:  {{
		P: "UpAxis", "int", "Integer", "",1
		P: "UnitScaleFactor", "double", "Number", "",1
	}}
}}
Objects:  {{
	Geometry: 1001, "Geometry::Shed", "Mesh" {{
		Vertices: *{len(v) * 3} {{
			a: {verts}
		}}
		PolygonVertexIndex: *{len(idx)} {{
			a: {",".join(str(i) for i in idx)}
		}}
		GeometryVersion: 124
	}}
	Model: 1002, "Model::Shed", "Mesh" {{
		Version: 232
		Properties70:  {{
		}}
	}}
	Material: 1003, "Material::Siding", "" {{
		Version: 102
		ShadingModel: "lambert"
		Properties70:  {{
			P: "DiffuseColor", "Color", "", "A",0.8,0.74,0.6
		}}
	}}
}}
Connections:  {{
	C: "OO",1002,0
	C: "OO",1001,1002
	C: "OO",1003,1002
}}
'''


def make_gltf():
    p = [(-.5, -.5, -.5), (.5, -.5, -.5), (.5, .5, -.5), (-.5, .5, -.5), (-.5, -.5, .5), (.5, -.5, .5), (.5, .5, .5), (-.5, .5, .5)]
    p = [(x + .5, y + .5, z + .5) for x, y, z in p]
    idx = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 1, 2, 6, 1, 6, 5, 0, 4, 7, 0, 7, 3]
    vb = b"".join(struct.pack("<3f", *q) for q in p)
    ib = b"".join(struct.pack("<H", i) for i in idx)
    buf = vb + ib
    import json
    g = {"asset": {"version": "2.0", "generator": "make-fixtures.py"}, "scene": 0, "scenes": [{"nodes": [0]}],
         "nodes": [{"mesh": 0, "name": "Cube"}],
         "meshes": [{"primitives": [{"attributes": {"POSITION": 0}, "indices": 1, "material": 0}]}],
         "materials": [{"name": "Red", "pbrMetallicRoughness": {"baseColorFactor": [0.8, 0.2, 0.15, 1], "metallicFactor": 0, "roughnessFactor": 0.8}}],
         "buffers": [{"byteLength": len(buf), "uri": "data:application/octet-stream;base64," + base64.b64encode(buf).decode()}],
         "bufferViews": [{"buffer": 0, "byteOffset": 0, "byteLength": len(vb), "target": 34962}, {"buffer": 0, "byteOffset": len(vb), "byteLength": len(ib), "target": 34963}],
         "accessors": [{"bufferView": 0, "componentType": 5126, "count": 8, "type": "VEC3", "min": [0, 0, 0], "max": [1, 1, 1]},
                       {"bufferView": 1, "componentType": 5123, "count": len(idx), "type": "SCALAR"}]}
    return json.dumps(g)


# ---------------------------------------------------------------- DXF
def make_dxf():
    out = []
    e = lambda *kv: out.extend(str(x) for x in kv)
    e(0, 'SECTION', 2, 'HEADER', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES')

    def line(x0, y0, x1, y1, layer='A-WALL'):
        e(0, 'LINE', 8, layer, 10, x0, 20, y0, 11, x1, 21, y1)

    def pair(x0, y0, x1, y1, t=6):
        # two faces of a wall t inches thick around the centreline
        L = math.hypot(x1 - x0, y1 - y0)
        nx, ny = -(y1 - y0) / L * t / 2, (x1 - x0) / L * t / 2
        line(x0 + nx, y0 + ny, x1 + nx, y1 + ny)
        line(x0 - nx, y0 - ny, x1 - nx, y1 - ny)

    # 36' x 24' (432 x 288 in), y up in the DXF; the north-east corner is cut at 45 degrees (6' legs)
    c = 72
    # south wall with a 36" front door gap from x=120 to x=156
    pair(0, 0, 120, 0); pair(156, 0, 432, 0)
    pair(432, 0, 432, 288 - c)
    pair(432, 288 - c, 432 - c, 288)            # the angled wall
    pair(432 - c, 288, 0, 288)
    pair(0, 288, 0, 0)
    # interior wall x = 216 with a 32" door gap from y=100 to y=132
    pair(216, 0, 216, 100, 4); pair(216, 132, 216, 288, 4)
    # front door swing: hinge at (120, 0), radius 36, opening into the house (y > 0), 0..90 degrees
    e(0, 'ARC', 8, 'A-DOOR', 10, 120, 20, 0, 40, 36, 50, 0, 51, 90)
    line(120, 0, 120, 36, 'A-DOOR')
    # interior door swing as a bulged polyline: from (216, 132) arc to (248, 100) - a quarter circle around (216, 100)
    b = math.tan(math.radians(90) / 4)
    e(0, 'LWPOLYLINE', 8, 'A-DOOR', 90, 2, 70, 0, 10, 216, 20, 132, 42, -b, 10, 248, 20, 100)
    # a round column (not a wall, not a door)
    e(0, 'CIRCLE', 8, 'S-COLS', 10, 300, 20, 150, 40, 6)
    # dimensions: overall width 36'-0" over 432 units, depth 24'-0" over 288 units -> inches
    e(0, 'DIMENSION', 8, 'A-DIMS', 1, "36'-0\"", 10, 432, 20, -30, 13, 0, 23, -6, 14, 432, 24, -6, 42, 432, 70, 0)
    e(0, 'DIMENSION', 8, 'A-DIMS', 1, "24'-0\"", 10, -30, 20, 288, 13, -6, 23, 0, 14, -6, 24, 288, 42, 288, 70, 1)
    # room names
    e(0, 'TEXT', 8, 'A-TEXT', 10, 90, 20, 150, 40, 10, 1, 'LIVING')
    e(0, 'MTEXT', 8, 'A-TEXT', 10, 300, 20, 120, 40, 10, 1, 'BEDROOM')
    e(0, 'ENDSEC', 0, 'EOF')
    return "\n".join(out) + "\n"


# ---------------------------------------------------------------- PDF (3 pages)
def make_pdf():
    def page_stream(kind):
        s = []
        if kind == 'cover':
            s.append("BT /F1 36 Tf 120 500 Td (SMITH RESIDENCE) Tj ET")
            s.append("BT /F1 18 Tf 120 460 Td (Sheet index: A1 Floor plan, A2 Elevations) Tj ET")
            # a room finish schedule, a door schedule and general notes (what the plans say beats the standards)
            T = lambda x, y, t, sz=10: s.append(f"BT /F1 {sz} Tf {x} {y} Td ({t}) Tj ET")
            T(120, 400, 'ROOM FINISH SCHEDULE', 12)
            for x, t in [(120, 'ROOM'), (230, 'FLOOR'), (330, 'BASE'), (420, 'WALLS'), (510, 'CEILING')]: T(x, 380, t)
            for y, row in [(364, ['KITCHEN', 'SHEET VINYL', 'WOOD', 'PAINT', 'GYP BD']), (348, ['BEDROOM', 'CARPET', 'WOOD', 'PAINT', 'GYP BD'])]:
                for x, t in zip([120, 230, 330, 420, 510], row): T(x, y, t)
            T(120, 300, 'GENERAL NOTES: 1. GARAGE CEILING 5/8" TYPE X GYP BD.', 10)
        elif kind == 'plan':
            k, ox, oy = 12, 156, 120   # 12 pt per foot; 40 x 30 ft
            s.append("0 0 0 rg")
            R = lambda x0, y0, x1, y1: s.append(f"{ox + x0 * k:.1f} {oy + y0 * k:.1f} {(x1 - x0) * k:.1f} {(y1 - y0) * k:.1f} re f")
            t = 0.5
            R(-t / 2, -t / 2, 12, t / 2); R(15, -t / 2, 40 + t / 2, t / 2)         # south wall, 3' door gap
            R(-t / 2, 30 - t / 2, 40 + t / 2, 30 + t / 2)
            R(-t / 2, -t / 2, t / 2, 30 + t / 2); R(40 - t / 2, -t / 2, 40 + t / 2, 30 + t / 2)
            R(20 - 0.2, 0, 20 + 0.2, 13); R(20 - 0.2, 16, 20 + 0.2, 30)
            s.append(f"BT /F1 10 Tf {ox + 6 * k} {oy + 15 * k} Td (KITCHEN) Tj ET")
            s.append(f"BT /F1 10 Tf {ox + 28 * k} {oy + 15 * k} Td (BEDROOM) Tj ET")
        else:
            s.append("0 0 0 RG 2 w 150 150 m 650 150 l S 150 150 m 150 350 l 400 480 l 650 350 l 650 150 l S")
            s.append("BT /F1 14 Tf 150 120 Td (FRONT ELEVATION) Tj ET")
        return "\n".join(s).encode()

    objs = []
    kinds = ['cover', 'plan', 'elev']
    # 1 catalog, 2 pages, 3 font, then page + content pairs
    page_ids = [4 + i * 2 for i in range(3)]
    objs.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    objs.append(("<< /Type /Pages /Kids [" + " ".join(f"{p} 0 R" for p in page_ids) + "] /Count 3 >>").encode())
    objs.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    for i, kd in enumerate(kinds):
        st = page_stream(kd)
        objs.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] /Resources << /Font << /F1 3 0 R >> >> /Contents {page_ids[i] + 1} 0 R >>".encode())
        objs.append(b"<< /Length " + str(len(st)).encode() + b" >>\nstream\n" + st + b"\nendstream")
    out = b"%PDF-1.4\n"
    offs = []
    for i, o in enumerate(objs):
        offs.append(len(out))
        out += f"{i + 1} 0 obj\n".encode() + o + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode() + b"".join(f"{o:010d} 00000 n \n".encode() for o in offs)
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return out


if __name__ == '__main__':
    w = lambda n, d, mode='w': open(os.path.join(HERE, n), mode).write(d)
    w('house-2storey.ifc', make_ifc())
    o, m = make_obj()
    w('shed.obj', o); w('shed.mtl', m)
    w('shed.dae', make_dae())
    w('box.gltf', make_gltf())
    w('shed.fbx', make_fbx())
    w('plan-angled.dxf', make_dxf())
    w('plan-3pages.pdf', make_pdf(), 'wb')
    print('fixtures written to', HERE)
