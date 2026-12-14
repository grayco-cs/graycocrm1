// patch ESTFIX6 — the standing accuracy bench's SYNTHETIC plan sets (made-up projects, made-up words; no customer documents).
// Each fixture: { id, kind, pdf: (G) => Uint8Array, role?, expected: { scopes: [trade names], quantities: [{ qty, unit }], unreadable? } }.
// The PDFs are generated in the test with planbuilder/tests/plangen.mjs (a text PDF, like a CAD export) — or a picture-only page (a scan).
function sheet(G, d, project, number, title, lines, opt = {}) {
  const pg = d.page(); G.titleBlock(pg, { project, number, title });
  G.drawingTitle(pg, 120, 1500, title, '1/8" = 1\'-0"');
  lines.forEach((t, i) => pg.text(opt.x || 140, 1400 - i * 22, t, 11));
  return pg;
}
function rfp(G, d, lines) { const pg = d.page(1224, 1584); lines.forEach((t, i) => pg.text(80, 1480 - i * 24, t, 12)); return pg; }

export const FIXTURES = [
  { id: 'wood-frame-residential', kind: 'Wood-frame residential', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE RESIDENCE';
      sheet(G, d, P, 'A-1', 'FLOOR PLAN', ['TOTAL HEATED AREA: 1,850 SF', 'ALL INTERIOR WALLS 2X4 WOOD STUDS @ 16" O.C.', 'SEE DOOR AND WINDOW SCHEDULES']);
      sheet(G, d, P, 'A-2', 'EXTERIOR ELEVATIONS', ['ARCHITECTURAL SHINGLES OVER SYNTHETIC UNDERLAYMENT', 'FIBER CEMENT LAP SIDING', 'ALUMINUM GUTTERS AND DOWNSPOUTS']);
      sheet(G, d, P, 'A-3', 'WALL SECTION', ['2X6 WOOD STUDS @ 16" O.C. AT EXTERIOR WALLS', 'R-19 BATT INSULATION IN EXTERIOR WALLS', '1/2" GYPSUM BOARD AT ALL WALLS AND CEILINGS', '4" CONCRETE SLAB ON GRADE OVER VAPOR BARRIER']);
      sheet(G, d, P, 'A-4', 'SCHEDULES', ['DOOR SCHEDULE', 'MARK SIZE TYPE', '101 3070 SOLID CORE', '102 2868 HOLLOW CORE', '103 2868 HOLLOW CORE', '', 'WINDOW SCHEDULE', 'MARK SIZE TYPE', 'A 3050 SINGLE HUNG', 'B 2030 FIXED']);
      return d.save(); },
    expected: { scopes: ['Framing', 'Insulation', 'Drywall', 'Roofing', 'Siding', 'Gutters', 'Concrete', 'Doors', 'Windows'], quantities: [{ qty: 1850, unit: 'SF' }] } },

  { id: 'commercial-ti', kind: 'Commercial TI / renovation', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE OFFICE SUITE 200';
      sheet(G, d, P, 'D-1', 'DEMOLITION PLAN', ['DEMOLISH PARTITIONS AS SHOWN DASHED', 'EXISTING CEILING GRID TO REMAIN WHERE NOTED']);
      sheet(G, d, P, 'A-1', 'FLOOR PLAN', ['NEW 3-5/8" METAL STUDS WITH 5/8" GYPSUM BOARD EACH SIDE', 'SEE FINISH SCHEDULE']);
      sheet(G, d, P, 'A-6', 'SCHEDULES', ['DOOR SCHEDULE', 'MARK SIZE TYPE', '201 3070 WOOD', '202 3070 WOOD', '', 'ROOM FINISH SCHEDULE', 'ROOM NAME FLOOR BASE WALL CEILING', '201 OFFICE CPT RB PT ACT', '202 OFFICE CPT RB PT ACT', '203 BREAK LVT RB PT ACT']);
      sheet(G, d, P, 'S-1', 'GENERAL NOTES', ['EXISTING CONCRETE SLAB TO REMAIN', 'NO STRUCTURAL WORK IN THIS SCOPE']);
      sheet(G, d, P, 'E-1', 'ELECTRICAL PLAN', ['LIGHTING FIXTURE SCHEDULE', 'TYPE DESCRIPTION QTY', 'A 2X4 LED TROFFER 18', 'B LED DOWNLIGHT 6']);
      sheet(G, d, P, 'G-1', 'SPECIFICATIONS', ['SECTION 09 29 00 - GYPSUM BOARD', 'SECTION 09 51 13 - ACOUSTICAL PANEL CEILINGS', 'SECTION 09 91 23 - INTERIOR PAINTING', 'SECTION 09 68 13 - TILE CARPETING']);
      return d.save(); },
    expected: { scopes: ['Demolition', 'Metal framing', 'Drywall', 'Acoustic ceilings', 'Paint', 'Flooring', 'Doors & hardware', 'Electrical'], quantities: [{ qty: 24, unit: 'each' }] } },

  { id: 'metal-building-cmu', kind: 'Metal building + CMU (the wash-building blind-test shape)', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE WASH BUILDING';
      sheet(G, d, P, 'C-1', 'SITE PLAN', ['PARKING AREA: 1.0 ACRE', 'NEW ASPHALT PAVING AND CURB', 'PROPERTY LINE']);
      sheet(G, d, P, 'C-2', 'GRADING AND DRAINAGE PLAN', ['FINISH GRADES AS SHOWN', 'STORM PIPE TO DETENTION']);
      sheet(G, d, P, 'S-1', 'FOUNDATION PLAN', ['CONCRETE SLAB AND FOUNDATIONS BY OTHERS', 'ANCHOR BOLTS BY METAL BUILDING SUPPLIER']);
      sheet(G, d, P, 'A-1', 'FLOOR PLAN', ['NEW 3,300 S.F. PRE-ENGINEERED METAL BUILDING', 'METAL WALL PANELS ON GIRTS', '8" CMU WAINSCOT WALLS TO 4\'-0" A.F.F.', 'GENERAL NOTES', 'CONTRACTOR SHALL VERIFY ALL DIMENSIONS IN THE FIELD.']);
      sheet(G, d, P, 'P-1', 'PLUMBING PLAN', ['TRENCH DRAIN IN WASH BAY', 'GAS LINE TO UNIT HEATERS']);
      sheet(G, d, P, 'G-1', 'SPECIFICATIONS', ['SECTION 13 34 19 - METAL BUILDING SYSTEMS', 'SECTION 04 22 00 - CONCRETE UNIT MASONRY']);
      return d.save(); },
    expected: { scopes: ['Metal building', 'Masonry', 'Sitework', 'Paving', 'Plumbing'], quantities: [{ qty: 3300, unit: 'SF' }, { qty: 1, unit: 'AC' }] } },

  { id: 'site-civil-paving', kind: 'Site / civil paving', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE PARKING EXPANSION';
      sheet(G, d, P, 'C-1', 'SITE PLAN', ['PARKING AREA: 1.5 ACRES', '850 LF OF CONCRETE CURB AND GUTTER', 'NEW ASPHALT PAVEMENT']);
      sheet(G, d, P, 'C-2', 'GRADING AND DRAINAGE PLAN', ['STRIP TOPSOIL AND STOCKPILE', 'STORM SEWER PER PROFILE']);
      sheet(G, d, P, 'C-3', 'EROSION CONTROL PLAN', ['SILT FENCE AT PERIMETER', 'CONSTRUCTION ENTRANCE']);
      return d.save(); },
    expected: { scopes: ['Sitework', 'Paving'], quantities: [{ qty: 1.5, unit: 'AC' }, { qty: 850, unit: 'LF' }] } },

  { id: 'eifs-rfp-scanned', kind: 'EIFS / exterior repair RFP (scanned)', pdf: G => { const d = new G.Pdf(), id = d.image(40, 30, new Uint8Array(40 * 30).fill(200), { gray: true }), pg = d.page(1224, 1584); pg.image(id, 0, 0, pg.w, pg.h); return d.save(); },
    expected: { scopes: [], quantities: [], unreadable: true } },

  { id: 'roofing-reroof', kind: 'Roofing reroof', pdf: G => { const d = new G.Pdf();
      rfp(G, d, ['REQUEST FOR PROPOSAL - SAMPLE SCHOOL GYM REROOF', 'SCOPE OF WORK', 'REMOVE EXISTING ROOFING DOWN TO THE DECK', '12,500 SF OF 60 MIL TPO MEMBRANE ROOFING', 'NEW SHEET METAL EDGE AND GUTTERS', 'PROPOSALS ARE DUE AT THE DISTRICT OFFICE', 'SECTION 07 54 23 - THERMOPLASTIC POLYOLEFIN ROOFING']);
      return d.save(); },
    expected: { scopes: ['Roofing', 'Gutters'], quantities: [{ qty: 12500, unit: 'SF' }] } },

  { id: 'mep-heavy', kind: 'MEP-heavy', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE CLINIC FIT-OUT';
      sheet(G, d, P, 'M-1', 'MECHANICAL PLAN', ['ROOFTOP UNIT RTU-1 AND DUCTWORK AS SHOWN']);
      sheet(G, d, P, 'P-1', 'PLUMBING PLAN', ['PLUMBING FIXTURE SCHEDULE', 'MARK DESCRIPTION QTY', 'WC-1 WATER CLOSET 4', 'LAV-1 LAVATORY 4', 'MS-1 MOP SINK 1']);
      sheet(G, d, P, 'E-1', 'ELECTRICAL PLAN', ['LIGHTING FIXTURE SCHEDULE', 'TYPE DESCRIPTION QTY', 'A 2X4 LED TROFFER 22', 'EM EMERGENCY LIGHT 5']);
      sheet(G, d, P, 'FP-1', 'FIRE PROTECTION PLAN', ['WET PIPE SPRINKLER SYSTEM PER NFPA 13']);
      return d.save(); },
    expected: { scopes: ['HVAC', 'Plumbing', 'Electrical', 'Fire protection'], quantities: [{ qty: 9, unit: 'each' }, { qty: 27, unit: 'each' }] } },

  { id: 'demo-only', kind: 'Demo-only', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE STORE INTERIOR DEMO';
      sheet(G, d, P, 'D-1', 'DEMOLITION PLAN', ['REMOVE EXISTING CARPET AND BASE', 'REMOVE EXISTING CEILING TILES AND GRID', 'EXISTING WALLS TO REMAIN', 'CAP EXISTING PLUMBING BY OTHERS']);
      return d.save(); },
    expected: { scopes: ['Demolition'], quantities: [] } }
];
