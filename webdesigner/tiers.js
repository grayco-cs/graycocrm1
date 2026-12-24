/* DRAFT — FOR THE OWNER'S APPROVAL. Not prices.
   Each choice gets a mark: 1 = $, 2 = $$, 3 = $$$. These drafts only reflect how such choices usually compare with each
   other in cost; GrayCo sets the real marks. The page labels them "Sample" until approved.
   "rules" match the start of a choice id; "ids" override single choices. */
var GC_TIERS = {
  draft: true,
  rules: [['p_', 1], ['c_', 1], ['w_', 2], ['s_', 2], ['t_', 1], ['f_', 2], ['m_', 2], ['a_', 2], ['tb_', 2], ['o_', 2], ['st_', 2], ['tg_', 2], ['fb_', 1], ['sd_', 1], ['pl_', 2]],
  ids: {
    w_walnut: 3, w_teak: 3, w_cherry: 3, s_quartz: 1, s_butcher: 1, s_concrete: 2, s_granite: 2, s_brown: 2, s_gold: 2, s_black: 2, s_veined: 2, s_terrazzo: 2,
    s_carrara: 3, s_calacatta: 3, s_soap: 3, s_nero: 3, s_blue: 3, s_crema: 3, s_lime: 3, s_walnutblock: 2, slab: 3,
    t_marble: 3, t_travertine: 3, t_slate: 2, t_terra: 2, t_seaglass: 2, t_pearl: 2, t_concrete: 2, f_walnut: 3, f_hickory: 2, f_gray: 1, f_oak: 2,
    m_black: 1, m_chrome: 1, m_nickel: 1, m_brass: 2, m_bronze: 2, m_copper: 3, a_white: 1, a_black: 1, a_steel: 2, a_blacksteel: 3, tb_white: 1, tb_black: 2, tb_stone: 3, tb_copper: 3,
    slab_door: 1, shaker: 1, slim: 2, raised: 2, bead: 2, glass: 3, none: 1, bar: 1, knob: 1, cup: 2, edge: 2,
    classic: 1, cooktop: 2, pro: 3, chimney: 1, insert: 1, shroud: 2, box: 2, plaster: 3, french: 1, builtin: 3, column: 3, under: 1, double: 1, apron: 2, apronsteel: 2,
    goose: 1, square: 2, spring: 2, bridge: 3, globe: 1, dome: 1, cone: 2, linear: 2, lantern: 3, floating: 2, furniture: 3, console: 1, vessel: 2, trough: 3,
    round: 1, rect: 1, arch: 2, pill: 2, wide: 2, oval: 2, slipper: 3, alcove: 1, clear: 1, frosted: 2, reeded: 3, frameless: 3, framed: 1, grid: 2, rain: 2, wall: 1, slide: 1,
    single: 1, tall: 2, onepiece: 2, wallhung: 3, tube: 2, pendant: 2, eased: 1, thick: 2, waterfall: 3, std: 1, full: 2
  }
};
