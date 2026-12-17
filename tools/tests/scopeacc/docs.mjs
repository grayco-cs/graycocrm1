// patch SCOPEACC — the LABELLED scope-finder benchmark: 15 made-up plan / spec documents (no customer plans, made-up words only).
// Each doc: { id, kind, pdf: (G) => Uint8Array (planbuilder/tests/plangen.mjs — a text PDF like a CAD export, or a picture page),
//             ocr?: the words an OCR pass would return for a picture-only set (with typical OCR slips), truth: [trade keys] }.
// truth = the trades a GrayCo estimator would actually put out to bid from that set (hand-labelled). Keys: scopeacc-core.js KEYS.
function sheet(G, d, project, number, title, lines) {
  const pg = d.page(); G.titleBlock(pg, { project, number, title });
  G.drawingTitle(pg, 120, 1500, title, '1/8" = 1\'-0"');
  lines.forEach((t, i) => pg.text(140, 1400 - i * 22, t, 11));
  return pg;
}
function doc(G, d, lines) { const pg = d.page(1224, 1584); lines.forEach((t, i) => pg.text(80, 1480 - i * 24, t, 12)); return pg; }
function picture(G, d) { const id = d.image(40, 30, new Uint8Array(40 * 30).fill(200), { gray: true }), pg = d.page(1224, 1584); pg.image(id, 0, 0, pg.w, pg.h); return pg; }

export const DOCS = [
  { id: 'res-remodel', kind: 'Residential remodel', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE RESIDENCE REMODEL';
      sheet(G, d, P, 'D-1', 'DEMOLITION PLAN', ['DEMOLISH WALL BETWEEN KITCHEN AND DINING AS SHOWN DASHED', 'EXISTING ROOF TO REMAIN - NO ROOFING WORK']);
      sheet(G, d, P, 'A-1', 'FLOOR PLAN', ['NEW 2X4 WOOD STUDS @ 16" O.C.', '1/2" GYPSUM BOARD AT NEW WALLS, TAPE AND FINISH', 'LUXURY VINYL PLANK FLOORING THROUGHOUT MAIN LEVEL', 'PAINT ALL NEW AND PATCHED WALLS']);
      sheet(G, d, P, 'E-1', 'ELECTRICAL PLAN', ['NEW LED RECESSED LIGHTS AS SHOWN', 'NEW 20A RECEPTACLES PER NEC']);
      return d.save(); },
    truth: ['demolition', 'framing', 'drywall', 'flooring', 'paint', 'electrical'] },

  { id: 'kitchen-bath', kind: 'Kitchen / bath', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE KITCHEN AND BATH';
      sheet(G, d, P, 'A-1', 'KITCHEN PLAN', ['NEW SHAKER CABINETS AND QUARTZ COUNTERTOPS', 'CERAMIC TILE BACKSPLASH', 'APPLIANCES BY OWNER', 'EXISTING HVAC TO REMAIN']);
      sheet(G, d, P, 'A-2', 'BATH PLAN', ['PORCELAIN TILE FLOOR AND SHOWER WALLS', 'NEW VANITY CABINET']);
      sheet(G, d, P, 'P-1', 'PLUMBING PLAN', ['PLUMBING FIXTURE SCHEDULE', 'MARK DESCRIPTION QTY', 'K-1 KITCHEN SINK 1', 'L-1 LAVATORY 1', 'WC-1 WATER CLOSET 1', 'SH-1 SHOWER VALVE 1']);
      return d.save(); },
    truth: ['cabinets', 'tile', 'plumbing'] },

  { id: 'roof-only', kind: 'Roof replacement', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE HOUSE REROOF';
      sheet(G, d, P, 'R-1', 'ROOF PLAN', ['REMOVE EXISTING SHINGLES DOWN TO DECK', 'ARCHITECTURAL SHINGLES OVER SYNTHETIC UNDERLAYMENT', 'NEW DRIP EDGE AND RIDGE VENT', 'NEW 6" SEAMLESS GUTTERS AND DOWNSPOUTS']);
      return d.save(); },
    truth: ['roofing', 'gutters'] },

  { id: 'commercial-ti', kind: 'Commercial TI', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE OFFICE SUITE 300';
      sheet(G, d, P, 'D-1', 'DEMOLITION PLAN', ['DEMOLISH PARTITIONS AS SHOWN DASHED', 'EXISTING CEILING GRID TO REMAIN WHERE NOTED']);
      sheet(G, d, P, 'A-1', 'FLOOR PLAN', ['NEW 3-5/8" METAL STUDS WITH 5/8" GYPSUM BOARD EACH SIDE']);
      sheet(G, d, P, 'A-6', 'SCHEDULES', ['DOOR SCHEDULE', 'MARK SIZE TYPE', '301 3070 WOOD', '302 3070 WOOD', '', 'ROOM FINISH SCHEDULE', 'ROOM NAME FLOOR BASE WALL CEILING', '301 OFFICE CPT RB PT ACT', '302 OFFICE CPT RB PT ACT']);
      sheet(G, d, P, 'M-1', 'MECHANICAL PLAN', ['RELOCATE SUPPLY DIFFUSERS TO SUIT NEW CEILING LAYOUT', 'NEW FLEX DUCT TO EACH OFFICE']);
      sheet(G, d, P, 'E-1', 'ELECTRICAL PLAN', ['LIGHTING FIXTURE SCHEDULE', 'TYPE DESCRIPTION QTY', 'A 2X4 LED TROFFER 12']);
      return d.save(); },
    truth: ['demolition', 'framing', 'drywall', 'openings', 'flooring', 'paint', 'ceilings', 'hvac', 'electrical'] },

  { id: 'multi-trade', kind: 'Multi-trade commercial (new building)', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE RETAIL BUILDING';
      sheet(G, d, P, 'S-1', 'FOUNDATION PLAN', ['CONTINUOUS CONCRETE FOOTINGS PER DETAILS', '5" CONCRETE SLAB ON GRADE']);
      sheet(G, d, P, 'A-2', 'EXTERIOR ELEVATIONS', ['8" CMU WALLS WITH BRICK VENEER', 'ALUMINUM STOREFRONT SYSTEM AT ENTRY']);
      sheet(G, d, P, 'A-501', 'ROOF PLAN AND DETAILS', ['60 MIL TPO MEMBRANE OVER POLYISO INSULATION']);
      sheet(G, d, P, 'M-1', 'MECHANICAL PLAN', ['ROOFTOP UNITS RTU-1 AND RTU-2 WITH DUCTWORK']);
      sheet(G, d, P, 'P-1', 'PLUMBING PLAN', ['RESTROOM FIXTURES AND WATER HEATER AS SCHEDULED']);
      sheet(G, d, P, 'E-1', 'ELECTRICAL PLAN', ['NEW 400A SERVICE AND PANEL']);
      sheet(G, d, P, 'FP-1', 'FIRE PROTECTION PLAN', ['WET PIPE SPRINKLER SYSTEM PER NFPA 13']);
      return d.save(); },
    truth: ['concrete', 'masonry', 'openings', 'roofing', 'hvac', 'plumbing', 'electrical', 'fire'] },

  { id: 'mep-heavy', kind: 'MEP-heavy', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE LAB MEP UPGRADE';
      sheet(G, d, P, 'A-1', 'FLOOR PLAN', ['ARCHITECTURAL: NO WORK - FOR REFERENCE ONLY', 'EXISTING WALLS, DOORS AND CEILINGS TO REMAIN']);
      sheet(G, d, P, 'M-1', 'HVAC PLAN', ['NEW VAV BOXES AND DUCTWORK', 'TEST AND BALANCE ALL AIR SYSTEMS']);
      sheet(G, d, P, 'P-1', 'PLUMBING RISER DIAGRAM', ['NEW DOMESTIC WATER RISER', 'NEW LAB WASTE PIPING']);
      sheet(G, d, P, 'E-1', 'POWER PLAN', ['NEW PANEL LP-2 AND FEEDER', 'DEDICATED CIRCUITS TO LAB BENCHES']);
      sheet(G, d, P, 'FP-1', 'FIRE SPRINKLER PLAN', ['RELOCATE SPRINKLER HEADS TO SUIT NEW DUCTWORK']);
      return d.save(); },
    truth: ['hvac', 'plumbing', 'electrical', 'fire'] },

  { id: 'sitework-only', kind: 'Sitework only', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE LOT EXPANSION';
      sheet(G, d, P, 'C-1', 'GRADING PLAN', ['STRIP TOPSOIL AND STOCKPILE', 'CUT AND FILL TO SUBGRADE ELEVATIONS']);
      sheet(G, d, P, 'C-2', 'PAVING PLAN', ['NEW ASPHALT PARKING LOT', '600 LF OF CONCRETE CURB AND GUTTER', 'CONCRETE SIDEWALKS PER DETAIL']);
      sheet(G, d, P, 'C-3', 'EROSION CONTROL PLAN', ['SILT FENCE AT PERIMETER', 'SEED AND STRAW ALL DISTURBED AREAS']);
      return d.save(); },
    truth: ['sitework', 'paving', 'concrete'] },

  { id: 'spec-book', kind: 'Spec book with divisions', pdf: G => { const d = new G.Pdf();
      doc(G, d, ['PROJECT MANUAL - SAMPLE BRANCH OFFICE', 'TABLE OF CONTENTS', 'DIVISION 01 - GENERAL REQUIREMENTS', '01 10 00 SUMMARY', 'DIVISION 05 - METALS', '05 50 00 METAL FABRICATIONS',
        'DIVISION 07 - THERMAL AND MOISTURE PROTECTION', '07 54 23 THERMOPLASTIC POLYOLEFIN ROOFING', '07 92 00 JOINT SEALANTS', 'DIVISION 08 - OPENINGS', '08 11 13 HOLLOW METAL DOORS AND FRAMES',
        'DIVISION 09 - FINISHES', '09 29 00 GYPSUM BOARD', '09 65 13 RESILIENT BASE AND ACCESSORIES', '09 91 23 INTERIOR PAINTING']);
      doc(G, d, ['DIVISION 22 - PLUMBING', '22 40 00 PLUMBING FIXTURES', 'DIVISION 23 - HEATING VENTILATING AND AIR CONDITIONING', '23 05 93 TESTING ADJUSTING AND BALANCING', '23 31 13 METAL DUCTS',
        'DIVISION 26 - ELECTRICAL', '26 51 00 INTERIOR LIGHTING']);
      return d.save(); },
    truth: ['roofing', 'openings', 'drywall', 'flooring', 'paint', 'plumbing', 'hvac', 'electrical'] },

  { id: 'scanned-addition', kind: 'Scanned set (OCR)', pdf: G => { const d = new G.Pdf(); picture(G, d); picture(G, d); return d.save(); },
    ocr: 'SAMPLE GARAGE ADDITION\nSHEET A-1\nFLOOR PLAN\nNEW 2X6 W00D STUDS @ 16" O.C.\n1/2" GYPSUM B0ARD AT WALLS AND CEILlNG\n4" C0NCRETE SLAB 0N GRADE\n\f' +
         'SHEET A-2\nELEVATI0NS\nARCHITECTURAL SHlNGLES T0 MATCH EXISTING\nNEW 0VERHEAD D00R 16X7\n\f',
    truth: ['framing', 'drywall', 'concrete', 'roofing', 'openings'] },

  { id: 'misleading-notes', kind: 'Misleading words (NIC / by owner / no roofing work)', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE TENANT REFRESH';
      sheet(G, d, P, 'G-1', 'GENERAL NOTES', ['NO ROOFING WORK IN THIS CONTRACT', 'PAINT BY OWNER', 'CARPET: N.I.C.', 'EXISTING HVAC SYSTEM TO REMAIN', 'ELECTRICAL WORK BY TENANT\'S CONTRACTOR', 'FIRE SPRINKLER: NOT IN CONTRACT']);
      sheet(G, d, P, 'A-1', 'FLOOR PLAN', ['NEW 3-5/8" METAL STUDS WITH 5/8" GYPSUM BOARD EACH SIDE', 'SEE DOOR SCHEDULE']);
      sheet(G, d, P, 'A-2', 'SCHEDULES', ['DOOR SCHEDULE', 'MARK SIZE TYPE', '101 3070 WOOD', '102 3070 WOOD']);
      return d.save(); },
    truth: ['framing', 'drywall', 'openings'] },

  { id: 'sow-rfp', kind: 'Owner RFP scope of work', pdf: G => { const d = new G.Pdf();
      doc(G, d, ['REQUEST FOR PROPOSAL - SAMPLE CHURCH FELLOWSHIP HALL REFRESH', 'SCOPE OF WORK', 'REPLACE CARPET IN CLASSROOMS WITH CARPET TILE', 'PAINT ALL WALLS AND DOOR FRAMES IN THE HALL',
        'INSTALL NEW 2X2 ACOUSTICAL CEILING TILE IN THE HALL', 'WINDOW TREATMENTS BY OWNER', 'PROPOSALS ARE DUE AT THE CHURCH OFFICE', 'ALTERNATES', 'ALTERNATE 1: NEW ROOF OVER THE KITCHEN']);
      return d.save(); },
    truth: ['flooring', 'paint', 'ceilings'] },

  { id: 'metal-bldg-by-others', kind: 'Metal building, concrete by others', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE SHOP BUILDING';
      sheet(G, d, P, 'A-1', 'FLOOR PLAN', ['PRE-ENGINEERED METAL BUILDING 60X100', 'CONCRETE SLAB AND FOUNDATIONS BY OTHERS', 'TWO 12X14 OVERHEAD DOORS']);
      sheet(G, d, P, 'A-2', 'ELEVATIONS', ['26 GA METAL WALL AND ROOF PANELS BY THE PEMB SUPPLIER', 'R-19 FACED BATT INSULATION AT WALLS']);
      return d.save(); },
    truth: ['metal-building', 'openings', 'insulation'] },

  { id: 'low-text-titles', kind: 'Low-text sheets (titles only)', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE BREAKROOM';
      sheet(G, d, P, 'A-1', 'FLOOR PLAN', []);
      sheet(G, d, P, 'P-1', 'PLUMBING PLAN', []);
      sheet(G, d, P, 'E-1', 'POWER AND LIGHTING PLAN', []);
      return d.save(); },
    truth: ['plumbing', 'electrical'] },

  { id: 'existing-remain', kind: 'Existing to remain', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE CLINIC REFRESH';
      sheet(G, d, P, 'A-1', 'FINISH PLAN', ['EXISTING CEILING GRID AND TILE TO REMAIN', 'EXISTING VCT FLOORING TO REMAIN', '(E) DOORS AND FRAMES TO REMAIN', 'PATCH AND PAINT ALL WALLS - 2 COATS EGGSHELL']);
      sheet(G, d, P, 'E-1', 'LIGHTING PLAN', ['LIGHTING FIXTURE SCHEDULE', 'TYPE DESCRIPTION QTY', 'A 2X4 LED RETROFIT KIT 20']);
      return d.save(); },
    truth: ['paint', 'electrical'] },

  { id: 'spec-sections', kind: 'Spec sections (full section headers)', pdf: G => { const d = new G.Pdf();
      doc(G, d, ['SECTION 07 21 00 - THERMAL INSULATION', 'PART 1 GENERAL', 'PROVIDE BATT INSULATION AT EXTERIOR WALLS']);
      doc(G, d, ['SECTION 09 30 13 - CERAMIC TILING', 'PART 1 GENERAL', 'PORCELAIN TILE AT RESTROOM FLOORS']);
      doc(G, d, ['SECTION 09 51 13 - ACOUSTICAL PANEL CEILINGS', 'PART 1 GENERAL', '2X4 LAY-IN PANELS IN SUSPENDED GRID']);
      doc(G, d, ['SECTION 08 71 00 - DOOR HARDWARE', 'PART 1 GENERAL', 'HARDWARE SETS PER SCHEDULE']);
      doc(G, d, ['SECTION 21 13 13 - WET-PIPE SPRINKLER SYSTEMS', 'PART 1 GENERAL', 'DESIGN PER NFPA 13']);
      return d.save(); },
    truth: ['insulation', 'tile', 'ceilings', 'openings', 'fire'] },

  /* ── HELD OUT: written after the fixes, never tuned against — their score is the honest "new plans" number ── */
  { id: 'ho-dental', heldout: true, kind: 'Held out: dental office TI', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE DENTAL SUITE';
      sheet(G, d, P, 'A-1', 'PARTITION PLAN', ['NEW 3-5/8" 20 GA METAL STUD PARTITIONS TO DECK', '5/8" TYPE X GYPSUM BOARD BOTH SIDES', 'SOUND BATTS IN OPERATORY WALLS']);
      sheet(G, d, P, 'A-2', 'REFLECTED CEILING PLAN', ['2X2 ACOUSTICAL CEILING PANELS IN SUSPENDED GRID']);
      sheet(G, d, P, 'A-3', 'FINISH PLAN', ['SHEET VINYL IN OPERATORIES', 'PAINT WALLS EGGSHELL', 'PLASTIC LAMINATE CASEWORK AT STERILIZATION']);
      sheet(G, d, P, 'P-1', 'PLUMBING PLAN', ['NEW SINKS AT EACH OPERATORY', 'DENTAL VACUUM AND AIR BY EQUIPMENT VENDOR']);
      return d.save(); },
    truth: ['framing', 'drywall', 'insulation', 'ceilings', 'flooring', 'paint', 'cabinets', 'plumbing'] },

  { id: 'ho-church-roof', heldout: true, kind: 'Held out: metal reroof + gutters', pdf: G => { const d = new G.Pdf();
      doc(G, d, ['INVITATION TO BID - SAMPLE CHAPEL ROOF', 'WORK INCLUDED', 'TEAR OFF EXISTING ASPHALT SHINGLES', 'INSTALL 24 GA STANDING SEAM METAL ROOF', 'REPLACE ALL GUTTERS AND DOWNSPOUTS', 'INTERIOR WORK IS NOT PART OF THIS CONTRACT', 'BIDS ARE DUE FRIDAY']);
      return d.save(); },
    truth: ['roofing', 'gutters'] },

  { id: 'ho-warehouse', heldout: true, kind: 'Held out: warehouse addition (multi-trade)', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE WAREHOUSE ADDITION';
      sheet(G, d, P, 'C-1', 'SITE AND GRADING PLAN', ['FINE GRADING AND COMPACTED FILL UNDER THE ADDITION', 'NEW ASPHALT PAVEMENT AT TRUCK COURT']);
      sheet(G, d, P, 'S-1', 'FOUNDATION PLAN', ['6" CONCRETE SLAB ON GRADE', 'SPREAD FOOTINGS AT COLUMNS']);
      sheet(G, d, P, 'A-1', 'FLOOR PLAN', ['PRE-ENGINEERED METAL BUILDING ADDITION', 'FOUR 10X12 OVERHEAD COILING DOORS']);
      sheet(G, d, P, 'E-1', 'ELECTRICAL PLAN', ['LED HIGH BAY LIGHT FIXTURES', 'NEW PANEL HP-1']);
      sheet(G, d, P, 'FP-1', 'FIRE PROTECTION PLAN', ['EXTEND EXISTING ESFR SPRINKLER SYSTEM INTO ADDITION']);
      return d.save(); },
    truth: ['sitework', 'paving', 'concrete', 'metal-building', 'openings', 'electrical', 'fire'] },

  { id: 'ho-bath-remodel', heldout: true, kind: 'Held out: bath remodel with exclusions', pdf: G => { const d = new G.Pdf(), P = 'SAMPLE HALL BATH';
      sheet(G, d, P, 'A-1', 'BATH PLAN', ['DEMOLITION OF EXISTING TUB AND TILE SURROUND', 'NEW 60" ACRYLIC TUB AND VALVE', 'PORCELAIN TILE SURROUND TO CEILING', 'NEW VANITY AND MIRROR', 'EXHAUST FAN BY ELECTRICIAN - NOT IN CONTRACT', 'WALLPAPER BY OWNER']);
      return d.save(); },
    truth: ['demolition', 'plumbing', 'tile', 'cabinets'] },

  { id: 'ho-spec-school', heldout: true, kind: 'Held out: school spec book', pdf: G => { const d = new G.Pdf();
      doc(G, d, ['PROJECT MANUAL - SAMPLE ELEMENTARY CLASSROOM WING', 'TABLE OF CONTENTS', '03 30 00 CAST-IN-PLACE CONCRETE', '04 22 00 CONCRETE UNIT MASONRY', '07 21 00 THERMAL INSULATION', '07 62 00 SHEET METAL FLASHING AND TRIM',
        '08 51 13 ALUMINUM WINDOWS', '09 51 13 ACOUSTICAL PANEL CEILINGS', '09 65 19 RESILIENT TILE FLOORING', '09 91 13 EXTERIOR PAINTING', '10 14 00 SIGNAGE', '22 11 16 DOMESTIC WATER PIPING', '23 81 26 SPLIT-SYSTEM AIR-CONDITIONERS', '28 31 11 DIGITAL ADDRESSABLE FIRE-ALARM SYSTEM']);
      return d.save(); },
    truth: ['concrete', 'masonry', 'insulation', 'roofing', 'openings', 'ceilings', 'flooring', 'paint', 'plumbing', 'hvac', 'electrical'] }
];
