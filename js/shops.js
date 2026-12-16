// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Where to buy each filament colour: its maker's own store (Bambu Lab's and Polymaker's US stores, and
// SUNLU's site), read from their product pages on 15 December 2026. Bambu Lab and Polymaker links open
// the product with that colour chosen. A colour the store didn't list, and every SUNLU colour, links to
// the line's page; Bambu Lab's US store doesn't sell PLA Lite, so it has none. The links are plain, with
// no affiliate, referral or tracking parameters (see buyLink).
export const SHOPS = {
  'bambu-pla-matte': {
    url: 'https://us.store.bambulab.com/products/pla-matte', param: 'id', colors: {
      'Mandarin Orange': '42984890040456', 'Sky Blue': '43292384002184', 'Marine Blue': '41078280093832', 'Ice Blue': '40489682075784', 'Dark Blue': '41884207972488', 'Nardo Gray': '43292384166024', 'Ash Gray': '41078280192136', 'Apple Green': '43292384034952', 'Grass Green': '40489681977480', 'Dark Green': '41884210233480', 'Charcoal': '41078280126600', 'Dark Chocolate': '43292384067720', 'Latte Brown': '40489682010248', 'Dark Brown': '41884208529544', 'Caramel': '43292384100488', 'Sakura Pink': '40489681879176', 'Lilac Purple': '40489682108552', 'Scarlet Red': '41078280061064', 'Terracotta': '43292384133256', 'Plum': '43292383969416', 'Dark Red': '41884207415432', 'Ivory White': '41078280159368', 'Bone White': '43292383936648', 'Lemon Yellow': '40489681911944', 'Desert Tan': '807090169793552385',
    },
  },
  'bambu-pla-basic': {
    url: 'https://us.store.bambulab.com/products/pla-basic-filament', param: 'id', colors: {
      'Orange': '807090194875465728', 'Pumpkin Orange': '565815336288092167', 'Blue Gray': '40475106869384', 'Cobalt Blue': '43045599215752', 'Turquoise': '43045596921992', 'Cyan': '43257238749320', 'Blue': '41142110093448', 'Gray': '41211562819720', 'Silver': '40475106803848', 'Light Gray': '42844628975752', 'Dark Gray': '42844629008520', 'Mistletoe Green': '43257238290568', 'Bright Green': '43045598167176', 'Bambu Green': '41135419228296', 'Black': '41078274654344', 'Brown': '40475106967688', 'Cocoa Brown': '565815336288092185', 'Beige': '40475106771080', 'Pink': '40475106902152', 'Indigo Purple': '565815336288092179', 'Purple': '41884191752328', 'Magenta': '41884192211080', 'Red': '41078274621576', 'Maroon Red': '43045591679112', 'Hot Pink': '565815336288092173', 'Jade White': '41078274687112', 'Yellow': '40475106836616', 'Sunflower Yellow': '565815336288092161', 'Bronze': '41884190703752', 'Gold': '41884191195272',
    },
  },
  'bambu-pla-tough-plus': {
    url: 'https://us.store.bambulab.com/products/pla-tough-upgrade', param: 'id', colors: {
      'Black': '624483921975980080', 'Gray': '624483921975980062', 'Silver': '624483921975980068', 'White': '624483921975980044', 'Orange': '624483921975980056', 'Yellow': '624483921975980050', 'Cyan': '624483921975980074',
    },
  },
  'bambu-pla-wood': {
    url: 'https://us.store.bambulab.com/products/pla-wood', param: 'id', colors: {
      'Classic Birch': '43075832053896', 'Black Walnut': '43075831955592', 'Clay Brown': '43075832021128', 'Rosewood': '43075831988360', 'White Oak': '43075832086664', 'Ochre Yellow': '43075832119432',
    },
  },
  'bambu-petg-hf': {
    url: 'https://us.store.bambulab.com/products/petg-hf', param: 'id', colors: {
      'Orange': '654207405072093197', 'Blue': '42735939420296', 'Lake Blue': '654943233990885395', 'Gray': '42735939747976', 'Dark Gray': '654207405072093185', 'Green': '654207405072093203', 'Lime Green': '654943233990885383', 'Forest Green': '654943233990885389', 'Black': '42735939682440', 'Peanut Brown': '659540022699311104', 'Red': '42735939551368', 'White': '42735939813512', 'Yellow': '654943233990885377', 'Cream': '654207405072093191',
    },
  },
  'bambu-petg-matte': {
    url: 'https://us.store.bambulab.com/products/petg-matte', param: 'id', colors: {
      'White': '773790146574200852', 'Black': '773790146574200864', 'Lime': '773790146574200876', 'Gray': '773790146574200888', 'Pink': '773790146574200900', 'Baby Blue': '773790146574200912', 'Violet': '773790146574200924', 'Avocado Green': '773790146574200936',
    },
  },
  'bambu-petg-basic': {
    url: 'https://us.store.bambulab.com/products/petg-basic', param: 'id', colors: {
      'Black': '703099511296864275', 'White': '703099511296864287', 'Gray': '703099511296864299', 'Yellow': '703099511296864323', 'Red': '703099511296864311', 'Reflex Blue': '703099511296864335', 'Dark Brown': '703099511296864347', 'Green': '738167451007287314', 'Orange': '738167451007287302', 'Pine Green': '738167451007287362', 'Navy Blue': '738167451007287326', 'Misty Blue': '738167451007287350', 'Dark Beige': '738167451007287338', 'Purple': '804126468832546822', 'Sunflower Yellow': '804126468832546834', 'Bright Green': '804126468832546846', 'Hot Pink': '804126468832546858',
    },
  },
  'bambu-asa': {
    url: 'https://us.store.bambulab.com/products/asa-filament', param: 'id', colors: {
      'Blue': '41227780784264', 'Gray': '41227780882568', 'Green': '41227780751496', 'Black': '41227780817032', 'Red': '41227780718728', 'White': '41227780849800',
    },
  },
  'polymaker-panchroma-matte': {
    url: 'https://shop.polymaker.com/products/matte-pla', param: 'variant', colors: {
      'Sky Blue': '43631459336249', 'Lotus Pink': '43631459303481', 'Arctic Teal': '43631458713657', 'Army Beige': '43631458156601', 'Army Blue': '43631458811961', 'Army Brown': '43631458189369', 'Army Dark Green': '43631458549817', 'Army Light Green': '43631458451513', 'Army Purple': '43631459172409', 'Army Red': '43631459106873', 'Ash Grey': '43631459205177', 'Charcoal Black': '43631458091065', 'Cotton White': '43631458123833', 'Earth Brown': '43631458222137', 'Electric Indigo': '43631459237945', 'Forest Green': '43631458680889', 'Fossil Grey': '43631458877497', 'Lava Red': '43631459074105', 'Lavender Purple': '43631458910265', 'Lime Green': '43631458517049', 'Muted Blue': '43631458844729', 'Muted Green': '43631458648121', 'Muted Purple': '43631458943033', 'Muted Red': '43631459139641', 'Muted White': '43631458254905', 'Pastel Banana': '43631458418745', 'Pastel Candy': '43631458975801', 'Pastel Ice': '43631458746425', 'Pastel Mint': '43631458582585', 'Pastel Peach': '43631458353209', 'Pastel Peanut': '43631458287673', 'Pastel Watermelon': '43631459041337', 'Pastel Periwinkle': '43631459270713', 'Sakura Pink': '43631459008569', 'Sapphire Blue': '43631458779193', 'Savannah Yellow': '43631458484281', 'Sunrise Orange': '43631458385977', 'Wood Brown': '43631458320441',
    },
  },
  'polymaker-panchroma-pla': {
    url: 'https://shop.polymaker.com/products/panchroma-pla', param: 'variant', colors: {
      'White': '44863271895097', 'Grey': '44863271862329', 'Steel Grey': '44863271829561', 'Red': '44863271796793', 'Blue': '44863271764025', 'Black': '44863271731257', 'Green': '44863271698489', 'Orange': '44863271665721', 'Pink': '44863271632953', 'Purple': '44863271600185', 'Yellow': '44863271567417', 'Wine Red': '44863271534649', 'Jungle Green': '44863271501881', 'Olive Green': '44863271469113', 'Beige': '44863271436345', 'Aqua Blue': '44863271403577', 'Stone Blue': '44863271370809', 'Brown': '44863271338041', 'Lemon Yellow': '44863271305273', 'Polymaker Teal': '44863271272505', 'Cream': '44863271239737', 'Lime Green': '44863271206969', 'Magenta': '44863271174201', 'Azure Blue': '44863271141433', 'Tan': '44863271108665', 'Dark Olive Drab': '44863271075897', 'Cold White': '44863271043129', 'Dark Grey': '44863271010361',
    },
  },
  'polymaker-panchroma-satin': {
    url: 'https://shop.polymaker.com/products/satin-pla', param: 'variant', colors: {
      'Blue': '43689639673913', 'Green': '43689639608377', 'Grey': '43689639510073', 'Orange': '43689639542841', 'Polymaker Teal': '43689639641145', 'Purple': '43689639706681', 'Red': '43689639739449', 'White': '43689639477305', 'Yellow': '43689639575609', 'Black': '43689639444537',
    },
  },
  'polymaker-polylite-pla': {
    url: 'https://shop.polymaker.com/products/polylite-pla', param: 'variant', colors: {
      'Black': '43818025812025', 'White': '43818025877561', 'Grey': '43818025975865', 'Red': '43818026139705', 'Blue': '43818026663993', 'Green': '43818026500153', 'Yellow': '43818026303545', 'Orange': '43818026205241', 'Purple': '43818026008633', 'Polymaker Teal': '43818026532921', 'Natural': '43818026369081', 'Brown': '43818026172473', 'Pink': '43818026074169', 'Magenta': '43818026041401', 'Beige': '43818026270777', 'Cream': '43818026238009', 'Wine Red': '43818026106937', 'Olive Green': '43818026401849', 'Jungle Green': '43818026467385', 'Lime Green': '43818026434617', 'Lemon Yellow': '43818026336313', 'Stone Blue': '43818026598457', 'Aqua Blue': '43818026565689', 'Azure Blue': '43818026631225', 'Steel Grey': '43818025943097', 'Olive Brown': '43818026729529', 'Dark Gray Green': '43818026762297', 'Cold White': '43818025910329', 'Dark Grey': '44327067451449',
    },
  },
  'sunlu-pla-matte': { url: 'https://www.sunlu.com/products/pla-matte-filament' },
  'sunlu-pla-plus': { url: 'https://www.sunlu.com/products/pla-plus-filament' },
  'sunlu-pla-plus-2-0': { url: 'https://www.sunlu.com/products/pla-plus-2.0-3d-printing-filament' },
  'sunlu-petg': { url: 'https://www.sunlu.com/products/petg-3d-printing-filament' },
};

/** The page to buy this filament colour on, or null: the line's page, with the colour chosen if known. */
export function buyLink(lineId, name) {
  const s = SHOPS[lineId];
  if (!s) return null;
  const v = s.colors && s.colors[name];
  return v ? `${s.url}?${s.param}=${v}` : s.url;
}
