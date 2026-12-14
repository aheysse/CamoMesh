// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Ready-made colour combinations from a single filament line, per pattern.
// Each combo lists filament colour names in the pattern's colour order (base first), plus a fifth
// name used when the pattern's extra colour is switched on. Names must match js/filaments.js.
export const COMBOS = {
  'bambu-pla-matte': {
    transitional: [
      ['Desert', ['Desert Tan', 'Dark Green', 'Caramel', 'Dark Chocolate', 'Bone White']],
      ['Darker brown', ['Desert Tan', 'Dark Green', 'Dark Brown', 'Dark Chocolate', 'Bone White']],
      ['Bone base', ['Bone White', 'Dark Green', 'Caramel', 'Dark Chocolate', 'Desert Tan']],
      ['Tan & bone', ['Desert Tan', 'Dark Green', 'Bone White', 'Dark Brown', 'Caramel']],
      ['Sage', ['Desert Tan', 'Dark Green', 'Latte Brown', 'Dark Chocolate', 'Bone White']],
      ['Stone', ['Bone White', 'Dark Green', 'Ash Gray', 'Dark Brown', 'Desert Tan']],
      ['Khaki', ['Desert Tan', 'Caramel', 'Dark Green', 'Dark Chocolate', 'Bone White']],
      ['Arid', ['Bone White', 'Dark Green', 'Latte Brown', 'Dark Brown', 'Desert Tan']],
      ['Earth', ['Caramel', 'Dark Green', 'Dark Brown', 'Dark Chocolate', 'Desert Tan']],
      ['Night', ['Ash Gray', 'Nardo Gray', 'Charcoal', 'Dark Blue', 'Bone White']],
    ],
    alpine: [
      ['Snow', ['Ivory White', 'Ash Gray', 'Nardo Gray', 'Charcoal', 'Bone White']],
      ['Rock', ['Bone White', 'Ash Gray', 'Nardo Gray', 'Charcoal', 'Ivory White']],
      ['Birch', ['Ivory White', 'Bone White', 'Dark Brown', 'Charcoal', 'Ash Gray']],
      ['Tan & bone', ['Bone White', 'Desert Tan', 'Dark Green', 'Dark Brown', 'Ivory White']],
    ],
    woodland: [
      ['Classic', ['Desert Tan', 'Dark Green', 'Dark Brown', 'Charcoal', 'Caramel']],
      ['Nardo', ['Desert Tan', 'Dark Green', 'Nardo Gray', 'Charcoal', 'Dark Brown']],
      ['Nardo base', ['Nardo Gray', 'Dark Green', 'Dark Brown', 'Charcoal', 'Desert Tan']],
      ['Grey forest', ['Ash Gray', 'Dark Green', 'Nardo Gray', 'Charcoal', 'Desert Tan']],
      ['Autumn', ['Caramel', 'Dark Green', 'Terracotta', 'Dark Chocolate', 'Desert Tan']],
      ['Jungle', ['Dark Green', 'Dark Chocolate', 'Dark Brown', 'Charcoal', 'Grass Green']],
      ['Tan & bone', ['Bone White', 'Dark Green', 'Desert Tan', 'Dark Brown', 'Caramel']],
    ],
    arid: [
      ['Desert', ['Desert Tan', 'Caramel', 'Bone White', 'Latte Brown']],
      ['Dune', ['Bone White', 'Latte Brown', 'Desert Tan', 'Caramel']],
      ['Red rock', ['Desert Tan', 'Terracotta', 'Latte Brown', 'Caramel']],
      ['Tan & bone', ['Desert Tan', 'Bone White', 'Dark Brown', 'Dark Green']],
    ],
    rockchip: [
      ['Desert', ['Desert Tan', 'Caramel', 'Charcoal', 'Ivory White', 'Latte Brown']],
      ['Clay', ['Latte Brown', 'Terracotta', 'Dark Chocolate', 'Bone White', 'Caramel']],
      ['Tan & bone', ['Desert Tan', 'Dark Green', 'Dark Brown', 'Bone White', 'Caramel']],
    ],
    digital: [
      ['Woodland', ['Bone White', 'Dark Green', 'Dark Brown', 'Charcoal', 'Desert Tan']],
      ['Tan & bone', ['Desert Tan', 'Dark Green', 'Bone White', 'Dark Brown', 'Caramel']],
      ['Desert', ['Desert Tan', 'Caramel', 'Dark Brown', 'Latte Brown', 'Bone White']],
      ['Urban', ['Ash Gray', 'Nardo Gray', 'Charcoal', 'Bone White', 'Ivory White']],
      ['Arctic', ['Ivory White', 'Bone White', 'Ash Gray', 'Nardo Gray', 'Charcoal']],
    ],
    'digital-desert': [
      ['Desert', ['Desert Tan', 'Latte Brown', 'Caramel', 'Dark Green', 'Bone White']],
      ['Dark sand', ['Latte Brown', 'Caramel', 'Dark Brown', 'Dark Green', 'Desert Tan']],
      ['Tan & bone', ['Bone White', 'Desert Tan', 'Dark Brown', 'Dark Green', 'Caramel']],
    ],
    urban: [
      ['Concrete', ['Bone White', 'Ash Gray', 'Nardo Gray', 'Charcoal', 'Ivory White']],
      ['Navy', ['Ash Gray', 'Nardo Gray', 'Dark Blue', 'Charcoal', 'Ice Blue']],
      ['Brick', ['Latte Brown', 'Terracotta', 'Dark Red', 'Charcoal', 'Bone White']],
      ['Tan & bone', ['Bone White', 'Desert Tan', 'Dark Green', 'Dark Brown', 'Ash Gray']],
    ],
    tiger: [
      ['Jungle', ['Desert Tan', 'Dark Green', 'Dark Brown', 'Charcoal', 'Caramel']],
      ['Desert', ['Desert Tan', 'Caramel', 'Dark Brown', 'Dark Chocolate', 'Latte Brown']],
      ['Night', ['Nardo Gray', 'Ash Gray', 'Dark Blue', 'Charcoal', 'Bone White']],
      ['Tan & bone', ['Desert Tan', 'Dark Green', 'Bone White', 'Dark Brown', 'Caramel']],
    ],
    splinter: [
      ['Field', ['Desert Tan', 'Dark Green', 'Caramel', 'Dark Chocolate', 'Bone White']],
      ['Grey', ['Bone White', 'Nardo Gray', 'Dark Brown', 'Charcoal', 'Ash Gray']],
      ['Tan & bone', ['Desert Tan', 'Dark Green', 'Bone White', 'Dark Brown', 'Caramel']],
    ],
    spots: [
      ['Summer', ['Desert Tan', 'Dark Green', 'Dark Brown', 'Charcoal', 'Terracotta']],
      ['Desert', ['Desert Tan', 'Caramel', 'Dark Brown', 'Dark Chocolate', 'Latte Brown']],
      ['Tan & bone', ['Desert Tan', 'Dark Green', 'Bone White', 'Dark Brown', 'Terracotta']],
    ],
    brushstroke: [
      ['Field', ['Desert Tan', 'Dark Green', 'Dark Brown', 'Charcoal', 'Caramel']],
      ['Mud', ['Latte Brown', 'Caramel', 'Dark Chocolate', 'Charcoal', 'Desert Tan']],
      ['Tan & bone', ['Desert Tan', 'Dark Green', 'Bone White', 'Dark Brown', 'Caramel']],
    ],
  },
  // PLA Wood has six wood tones and no greens or greys: earthy versions of each pattern, matched to
  // its layers from light to dark (Classic Birch stands in for olive, Black Walnut for dark green)
  'bambu-pla-wood': {
    transitional: [['Oak & birch', ['White Oak', 'Classic Birch', 'Clay Brown', 'Black Walnut', 'Ochre Yellow']]],
    alpine: [['Birch bark', ['White Oak', 'Classic Birch', 'Black Walnut', 'Rosewood', 'Clay Brown']]],
    woodland: [['Forest floor', ['Classic Birch', 'Black Walnut', 'Clay Brown', 'Rosewood', 'White Oak']]],
    arid: [['Dune', ['White Oak', 'Ochre Yellow', 'Classic Birch', 'Clay Brown']]],
    rockchip: [['Canyon', ['Classic Birch', 'Clay Brown', 'Rosewood', 'White Oak', 'Ochre Yellow']]],
    digital: [['Timber', ['Classic Birch', 'Black Walnut', 'Clay Brown', 'Rosewood', 'White Oak']]],
    'digital-desert': [['Sawdust', ['White Oak', 'Ochre Yellow', 'Clay Brown', 'Classic Birch', 'Black Walnut']]],
    urban: [['Driftwood', ['White Oak', 'Classic Birch', 'Black Walnut', 'Rosewood', 'Clay Brown']]],
    tiger: [['Tigerwood', ['Ochre Yellow', 'Black Walnut', 'Clay Brown', 'Rosewood', 'White Oak']]],
    splinter: [['Splintered oak', ['White Oak', 'Classic Birch', 'Clay Brown', 'Black Walnut', 'Rosewood']]],
    spots: [['Burl', ['Classic Birch', 'Black Walnut', 'Clay Brown', 'Rosewood', 'Ochre Yellow']]],
    brushstroke: [['Grain', ['Classic Birch', 'Black Walnut', 'Clay Brown', 'Rosewood', 'White Oak']]],
  },
  'polymaker-panchroma-matte': {
    transitional: [
      ['Army', ['Army Beige', 'Army Dark Green', 'Wood Brown', 'Army Brown', 'Muted Green']],
      ['Desert', ['Muted White', 'Army Dark Green', 'Pastel Peanut', 'Earth Brown', 'Army Beige']],
      ['Night', ['Fossil Grey', 'Charcoal Black', 'Ash Grey', 'Army Blue', 'Muted Blue']],
    ],
    alpine: [
      ['Snow', ['Cotton White', 'Fossil Grey', 'Ash Grey', 'Charcoal Black', 'Muted White']],
      ['Rock', ['Muted White', 'Fossil Grey', 'Ash Grey', 'Charcoal Black', 'Cotton White']],
    ],
    woodland: [
      ['Classic', ['Muted Green', 'Army Dark Green', 'Army Brown', 'Charcoal Black', 'Army Beige']],
      ['Jungle', ['Muted Green', 'Army Dark Green', 'Earth Brown', 'Charcoal Black', 'Forest Green']],
    ],
    arid: [
      ['Desert', ['Army Beige', 'Pastel Peanut', 'Muted White', 'Wood Brown']],
      ['Savannah', ['Pastel Peanut', 'Wood Brown', 'Army Beige', 'Muted White']],
    ],
    rockchip: [
      ['Desert', ['Army Beige', 'Wood Brown', 'Charcoal Black', 'Cotton White', 'Pastel Peanut']],
    ],
    digital: [
      ['Woodland', ['Muted Green', 'Army Dark Green', 'Army Brown', 'Charcoal Black', 'Army Beige']],
      ['Urban', ['Fossil Grey', 'Ash Grey', 'Charcoal Black', 'Muted White', 'Cotton White']],
    ],
    'digital-desert': [
      ['Desert', ['Army Beige', 'Pastel Peanut', 'Wood Brown', 'Muted Green', 'Muted White']],
    ],
    urban: [
      ['Concrete', ['Muted White', 'Fossil Grey', 'Ash Grey', 'Charcoal Black', 'Cotton White']],
      ['Navy', ['Fossil Grey', 'Muted Blue', 'Army Blue', 'Charcoal Black', 'Muted White']],
    ],
    tiger: [
      ['Jungle', ['Muted Green', 'Army Dark Green', 'Earth Brown', 'Charcoal Black', 'Pastel Peanut']],
    ],
    splinter: [
      ['Field', ['Army Beige', 'Muted Green', 'Earth Brown', 'Army Dark Green', 'Pastel Peanut']],
    ],
    spots: [
      ['Summer', ['Muted Green', 'Army Dark Green', 'Army Brown', 'Charcoal Black', 'Wood Brown']],
    ],
    brushstroke: [
      ['Field', ['Army Beige', 'Army Dark Green', 'Army Brown', 'Charcoal Black', 'Muted Green']],
    ],
  },
};

// The order in which "Add a colour" offers more colours from a line: earth tones and greys that
// suit camouflage, most useful first. Colours too close to one already in use are skipped.
export const EXTRA_ORDER = {
  'bambu-pla-matte': ['Bone White', 'Dark Brown', 'Latte Brown', 'Caramel', 'Desert Tan', 'Dark Green', 'Dark Chocolate',
    'Ash Gray', 'Nardo Gray', 'Charcoal', 'Terracotta', 'Ivory White', 'Grass Green'],
  'bambu-pla-wood': ['White Oak', 'Classic Birch', 'Clay Brown', 'Black Walnut', 'Ochre Yellow', 'Rosewood'],
  'polymaker-panchroma-matte': ['Muted Green', 'Army Beige', 'Earth Brown', 'Pastel Peanut', 'Wood Brown', 'Army Brown',
    'Army Dark Green', 'Muted White', 'Fossil Grey', 'Ash Grey', 'Charcoal Black', 'Army Light Green', 'Forest Green'],
};
