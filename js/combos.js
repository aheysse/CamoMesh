// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

import { LINE_BY_ID } from './filaments.js';

// Ready-made colour combinations, per filament line and pattern.
// Each combo lists filament colour names in the pattern's colour order (base first), plus a fifth
// name used when the pattern's extra colour is switched on. A name is a colour of the line itself,
// or 'line-id:Name' for a colour of another line (matte() writes one for Bambu Lab PLA Matte).
// Names must match js/filaments.js; tools/render-combos.mjs checks them.
const matte = (name) => `bambu-pla-matte:${name}`;

export const COMBOS = {
  // In both matte lines the last three of each pattern are cold and winter palettes of only blues,
  // greys and whites: Glacier (white base with ice and sky blue), Polar night (dark grey and navy)
  // and Sea ice (ice blue base, all blues). Frost (a grey base with ice and sky blue) takes Polar
  // night's place on Alpine snow and where a dark grey-and-navy card exists. Transitional also has
  // an arid colourway (Arid sand, no green) and a tropical one (Tropical, dark and bright greens).
  // Pebble has colourways for many places: arid and urban stone, foliage, forest floor, bold earth,
  // grey stone and pale; Pebble bold has the same, with Bold earth first.
  // Polymaker's Cotton White is see-through (TD 4.1), so it is only ever a base there.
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
      ['Arid sand', ['Desert Tan', 'Latte Brown', 'Caramel', 'Dark Brown', 'Bone White']],
      ['Tropical', ['Dark Green', 'Dark Chocolate', 'Grass Green', 'Charcoal', 'Apple Green']],
      ['Glacier', ['Ivory White', 'Ice Blue', 'Sky Blue', 'Dark Blue', 'Ash Gray']],
      ['Frost', ['Ash Gray', 'Ivory White', 'Sky Blue', 'Charcoal', 'Ice Blue']],
      ['Sea ice', ['Ice Blue', 'Sky Blue', 'Marine Blue', 'Dark Blue', 'Ivory White']],
    ],
    alpine: [
      ['Snow', ['Ivory White', 'Ash Gray', 'Nardo Gray', 'Charcoal', 'Bone White']],
      ['Rock', ['Bone White', 'Ash Gray', 'Nardo Gray', 'Charcoal', 'Ivory White']],
      ['Birch', ['Ivory White', 'Bone White', 'Dark Brown', 'Charcoal', 'Ash Gray']],
      ['Tan & bone', ['Bone White', 'Desert Tan', 'Dark Green', 'Dark Brown', 'Ivory White']],
      ['Glacier', ['Ivory White', 'Ice Blue', 'Sky Blue', 'Dark Blue', 'Ash Gray']],
      ['Frost', ['Ash Gray', 'Ivory White', 'Sky Blue', 'Charcoal', 'Ice Blue']],
      ['Sea ice', ['Ice Blue', 'Sky Blue', 'Marine Blue', 'Dark Blue', 'Ivory White']],
    ],
    woodland: [
      ['Classic', ['Desert Tan', 'Dark Green', 'Dark Brown', 'Charcoal', 'Caramel']],
      ['Nardo', ['Desert Tan', 'Dark Green', 'Nardo Gray', 'Charcoal', 'Dark Brown']],
      ['Nardo base', ['Nardo Gray', 'Dark Green', 'Dark Brown', 'Charcoal', 'Desert Tan']],
      ['Grey forest', ['Ash Gray', 'Dark Green', 'Nardo Gray', 'Charcoal', 'Desert Tan']],
      ['Autumn', ['Caramel', 'Dark Green', 'Terracotta', 'Dark Chocolate', 'Desert Tan']],
      ['Jungle', ['Dark Green', 'Dark Chocolate', 'Dark Brown', 'Charcoal', 'Grass Green']],
      ['Tan & bone', ['Bone White', 'Dark Green', 'Desert Tan', 'Dark Brown', 'Caramel']],
      ['Glacier', ['Ivory White', 'Ice Blue', 'Sky Blue', 'Dark Blue', 'Ash Gray']],
      ['Polar night', ['Nardo Gray', 'Dark Blue', 'Ash Gray', 'Charcoal', 'Ice Blue']],
      ['Sea ice', ['Ice Blue', 'Sky Blue', 'Marine Blue', 'Dark Blue', 'Ivory White']],
    ],
    arid: [
      ['Desert', ['Desert Tan', 'Caramel', 'Bone White', 'Latte Brown']],
      ['Dune', ['Bone White', 'Latte Brown', 'Desert Tan', 'Caramel']],
      ['Red rock', ['Desert Tan', 'Terracotta', 'Latte Brown', 'Caramel']],
      ['Tan & bone', ['Desert Tan', 'Bone White', 'Dark Brown', 'Dark Green']],
      ['Glacier', ['Ivory White', 'Ice Blue', 'Sky Blue', 'Ash Gray']],
      ['Polar night', ['Nardo Gray', 'Dark Blue', 'Ash Gray', 'Charcoal']],
      ['Sea ice', ['Ice Blue', 'Sky Blue', 'Marine Blue', 'Dark Blue']],
    ],
    rockchip: [
      ['Desert', ['Desert Tan', 'Caramel', 'Charcoal', 'Ivory White', 'Latte Brown']],
      ['Clay', ['Latte Brown', 'Terracotta', 'Dark Chocolate', 'Bone White', 'Caramel']],
      ['Tan & bone', ['Desert Tan', 'Dark Green', 'Dark Brown', 'Bone White', 'Caramel']],
      ['Glacier', ['Ivory White', 'Ice Blue', 'Dark Blue', 'Sky Blue', 'Ash Gray']],
      ['Polar night', ['Nardo Gray', 'Dark Blue', 'Charcoal', 'Ivory White', 'Ash Gray']],
      ['Sea ice', ['Ice Blue', 'Marine Blue', 'Dark Blue', 'Sky Blue', 'Ivory White']],
    ],
    digital: [
      ['Woodland', ['Bone White', 'Dark Green', 'Dark Brown', 'Charcoal', 'Desert Tan']],
      ['Tan & bone', ['Desert Tan', 'Dark Green', 'Bone White', 'Dark Brown', 'Caramel']],
      ['Desert', ['Desert Tan', 'Caramel', 'Dark Brown', 'Latte Brown', 'Bone White']],
      ['Urban', ['Ash Gray', 'Nardo Gray', 'Charcoal', 'Bone White', 'Ivory White']],
      ['Arctic', ['Ivory White', 'Bone White', 'Ash Gray', 'Nardo Gray', 'Charcoal']],
      ['Glacier', ['Ivory White', 'Ice Blue', 'Sky Blue', 'Dark Blue', 'Ash Gray']],
      ['Polar night', ['Nardo Gray', 'Dark Blue', 'Ash Gray', 'Charcoal', 'Ice Blue']],
      ['Sea ice', ['Ice Blue', 'Sky Blue', 'Marine Blue', 'Dark Blue', 'Ivory White']],
    ],
    'digital-desert': [
      ['Desert', ['Desert Tan', 'Latte Brown', 'Caramel', 'Dark Green', 'Bone White']],
      ['Dark sand', ['Latte Brown', 'Caramel', 'Dark Brown', 'Dark Green', 'Desert Tan']],
      ['Tan & bone', ['Bone White', 'Desert Tan', 'Dark Brown', 'Dark Green', 'Caramel']],
      ['Glacier', ['Ivory White', 'Ice Blue', 'Sky Blue', 'Dark Blue', 'Ash Gray']],
      ['Polar night', ['Nardo Gray', 'Dark Blue', 'Ash Gray', 'Charcoal', 'Ice Blue']],
      ['Sea ice', ['Ice Blue', 'Sky Blue', 'Marine Blue', 'Dark Blue', 'Ivory White']],
    ],
    urban: [
      ['Concrete', ['Bone White', 'Ash Gray', 'Nardo Gray', 'Charcoal', 'Ivory White']],
      ['Navy', ['Ash Gray', 'Nardo Gray', 'Dark Blue', 'Charcoal', 'Ice Blue']],
      ['Brick', ['Latte Brown', 'Terracotta', 'Dark Red', 'Charcoal', 'Bone White']],
      ['Tan & bone', ['Bone White', 'Desert Tan', 'Dark Green', 'Dark Brown', 'Ash Gray']],
      ['Glacier', ['Ivory White', 'Ice Blue', 'Sky Blue', 'Dark Blue', 'Ash Gray']],
      ['Frost', ['Ash Gray', 'Ivory White', 'Sky Blue', 'Charcoal', 'Ice Blue']],
      ['Sea ice', ['Ice Blue', 'Sky Blue', 'Marine Blue', 'Dark Blue', 'Ivory White']],
    ],
    tiger: [
      ['Jungle', ['Desert Tan', 'Dark Green', 'Dark Brown', 'Charcoal', 'Caramel']],
      ['Desert', ['Desert Tan', 'Caramel', 'Dark Brown', 'Dark Chocolate', 'Latte Brown']],
      ['Night', ['Nardo Gray', 'Ash Gray', 'Dark Blue', 'Charcoal', 'Bone White']],
      ['Tan & bone', ['Desert Tan', 'Dark Green', 'Bone White', 'Dark Brown', 'Caramel']],
      ['Glacier', ['Ivory White', 'Ice Blue', 'Sky Blue', 'Dark Blue', 'Ash Gray']],
      ['Frost', ['Ash Gray', 'Ivory White', 'Sky Blue', 'Charcoal', 'Ice Blue']],
      ['Sea ice', ['Ice Blue', 'Sky Blue', 'Marine Blue', 'Dark Blue', 'Ivory White']],
    ],
    splinter: [
      ['Field', ['Desert Tan', 'Dark Green', 'Caramel', 'Dark Chocolate', 'Bone White']],
      ['Grey', ['Bone White', 'Nardo Gray', 'Dark Brown', 'Charcoal', 'Ash Gray']],
      ['Tan & bone', ['Desert Tan', 'Dark Green', 'Bone White', 'Dark Brown', 'Caramel']],
      ['Glacier', ['Ivory White', 'Ice Blue', 'Sky Blue', 'Dark Blue', 'Ash Gray']],
      ['Polar night', ['Nardo Gray', 'Dark Blue', 'Ash Gray', 'Charcoal', 'Ice Blue']],
      ['Sea ice', ['Ice Blue', 'Sky Blue', 'Marine Blue', 'Dark Blue', 'Ivory White']],
    ],
    spots: [
      ['Summer', ['Desert Tan', 'Dark Green', 'Dark Brown', 'Charcoal', 'Terracotta']],
      ['Desert', ['Desert Tan', 'Caramel', 'Dark Brown', 'Dark Chocolate', 'Latte Brown']],
      ['Tan & bone', ['Desert Tan', 'Dark Green', 'Bone White', 'Dark Brown', 'Terracotta']],
      ['Glacier', ['Ivory White', 'Ice Blue', 'Sky Blue', 'Dark Blue', 'Ash Gray']],
      ['Polar night', ['Nardo Gray', 'Dark Blue', 'Ash Gray', 'Charcoal', 'Ice Blue']],
      ['Sea ice', ['Ice Blue', 'Sky Blue', 'Marine Blue', 'Dark Blue', 'Ivory White']],
    ],
    brushstroke: [
      ['Field', ['Desert Tan', 'Dark Green', 'Dark Brown', 'Charcoal', 'Caramel']],
      ['Mud', ['Latte Brown', 'Caramel', 'Dark Chocolate', 'Charcoal', 'Desert Tan']],
      ['Tan & bone', ['Desert Tan', 'Dark Green', 'Bone White', 'Dark Brown', 'Caramel']],
      ['Glacier', ['Ivory White', 'Ice Blue', 'Sky Blue', 'Dark Blue', 'Ash Gray']],
      ['Polar night', ['Nardo Gray', 'Dark Blue', 'Ash Gray', 'Charcoal', 'Ice Blue']],
      ['Sea ice', ['Ice Blue', 'Sky Blue', 'Marine Blue', 'Dark Blue', 'Ivory White']],
    ],
    pebble: [
      ['Arid stone', ['Desert Tan', 'Caramel', 'Dark Brown', 'Dark Chocolate', 'Bone White']],
      ['Urban stone', ['Bone White', 'Ash Gray', 'Dark Brown', 'Charcoal', 'Desert Tan']],
      ['Foliage', ['Desert Tan', 'Dark Green', 'Dark Brown', 'Dark Chocolate', 'Caramel']],
      ['Forest floor', ['Dark Green', 'Dark Brown', 'Desert Tan', 'Charcoal', 'Caramel']],
      ['Bold earth', ['Desert Tan', 'Dark Brown', 'Dark Green', 'Charcoal', 'Bone White']],
      ['Grey stone', ['Ash Gray', 'Nardo Gray', 'Dark Blue', 'Charcoal', 'Bone White']],
      ['Pale', ['Ivory White', 'Bone White', 'Ash Gray', 'Nardo Gray', 'Desert Tan']],
      ['Tan & bone', ['Bone White', 'Desert Tan', 'Dark Green', 'Dark Brown', 'Caramel']],
      ['Glacier', ['Ivory White', 'Ice Blue', 'Sky Blue', 'Dark Blue', 'Ash Gray']],
      ['Frost', ['Ash Gray', 'Ivory White', 'Sky Blue', 'Charcoal', 'Ice Blue']],
      ['Sea ice', ['Ice Blue', 'Sky Blue', 'Marine Blue', 'Dark Blue', 'Ivory White']],
    ],
    'pebble-bold': [
      ['Bold earth', ['Desert Tan', 'Dark Brown', 'Dark Green', 'Charcoal', 'Bone White']],
      ['Arid stone', ['Desert Tan', 'Caramel', 'Dark Brown', 'Dark Chocolate', 'Bone White']],
      ['Urban stone', ['Bone White', 'Ash Gray', 'Dark Brown', 'Charcoal', 'Desert Tan']],
      ['Foliage', ['Desert Tan', 'Dark Green', 'Dark Brown', 'Dark Chocolate', 'Caramel']],
      ['Forest floor', ['Dark Green', 'Dark Brown', 'Desert Tan', 'Charcoal', 'Caramel']],
      ['Grey stone', ['Ash Gray', 'Nardo Gray', 'Dark Blue', 'Charcoal', 'Bone White']],
      ['Pale', ['Ivory White', 'Bone White', 'Ash Gray', 'Nardo Gray', 'Desert Tan']],
      ['Tan & bone', ['Bone White', 'Desert Tan', 'Dark Green', 'Dark Brown', 'Caramel']],
      ['Glacier', ['Ivory White', 'Ice Blue', 'Sky Blue', 'Dark Blue', 'Ash Gray']],
      ['Frost', ['Ash Gray', 'Ivory White', 'Sky Blue', 'Charcoal', 'Ice Blue']],
      ['Sea ice', ['Ice Blue', 'Sky Blue', 'Marine Blue', 'Dark Blue', 'Ivory White']],
    ],
  },
  // PLA Wood has six wood tones and no greens or greys. The first combo of each pattern is all wood,
  // matched to its layers from light to dark (Classic Birch stands in for olive, Black Walnut for
  // dark green). The others keep wood wherever a wood colour is close and take PLA Matte where none
  // matches well, mostly for green, black, grey and white layers.
  'bambu-pla-wood': {
    transitional: [
      ['Oak & birch', ['White Oak', 'Classic Birch', 'Clay Brown', 'Black Walnut', 'Ochre Yellow']],
      ['Oak & olive', ['White Oak', matte('Dark Green'), 'Ochre Yellow', 'Black Walnut', 'Classic Birch']],
    ],
    alpine: [
      ['Birch bark', ['White Oak', 'Classic Birch', 'Black Walnut', 'Rosewood', 'Clay Brown']],
      ['Snowy birch', [matte('Ivory White'), 'White Oak', 'Classic Birch', 'Black Walnut', matte('Ash Gray')]],
    ],
    woodland: [
      ['Forest floor', ['Classic Birch', 'Black Walnut', 'Clay Brown', 'Rosewood', 'White Oak']],
      ['Walnut forest', ['Classic Birch', matte('Dark Green'), 'Black Walnut', matte('Charcoal'), 'White Oak']],
      ['Oak forest', ['White Oak', matte('Dark Green'), 'Black Walnut', matte('Charcoal'), 'Classic Birch']],
    ],
    arid: [
      ['Dune', ['White Oak', 'Ochre Yellow', 'Classic Birch', 'Clay Brown']],
      ['Sandstone', ['White Oak', matte('Caramel'), 'Classic Birch', 'Ochre Yellow']],
    ],
    rockchip: [
      ['Canyon', ['Classic Birch', 'Clay Brown', 'Rosewood', 'White Oak', 'Ochre Yellow']],
      ['Flint', ['White Oak', 'Clay Brown', matte('Charcoal'), matte('Ivory White'), 'Classic Birch']],
    ],
    digital: [
      ['Timber', ['Classic Birch', 'Black Walnut', 'Clay Brown', 'Rosewood', 'White Oak']],
      ['Forest pixels', ['Classic Birch', matte('Dark Green'), 'Black Walnut', matte('Charcoal'), 'White Oak']],
    ],
    'digital-desert': [
      ['Sawdust', ['White Oak', 'Ochre Yellow', 'Clay Brown', 'Classic Birch', 'Black Walnut']],
      ['Sage & oak', ['White Oak', 'Classic Birch', 'Clay Brown', matte('Dark Green'), 'Ochre Yellow']],
    ],
    urban: [
      ['Driftwood', ['White Oak', 'Classic Birch', 'Black Walnut', 'Rosewood', 'Clay Brown']],
      ['Weathered', ['White Oak', matte('Nardo Gray'), 'Black Walnut', matte('Charcoal'), matte('Ash Gray')]],
    ],
    tiger: [
      ['Tigerwood', ['Ochre Yellow', 'Black Walnut', 'Clay Brown', 'Rosewood', 'White Oak']],
      ['Jungle wood', ['Classic Birch', matte('Dark Green'), 'Black Walnut', matte('Charcoal'), 'Clay Brown']],
    ],
    splinter: [
      ['Splintered oak', ['White Oak', 'Classic Birch', 'Clay Brown', 'Black Walnut', 'Rosewood']],
      ['Field oak', ['White Oak', matte('Dark Green'), 'Clay Brown', 'Black Walnut', 'Classic Birch']],
    ],
    spots: [
      ['Burl', ['Classic Birch', 'Black Walnut', 'Clay Brown', 'Rosewood', 'Ochre Yellow']],
      ['Moss & walnut', ['Classic Birch', matte('Dark Green'), 'Black Walnut', matte('Charcoal'), 'Clay Brown']],
    ],
    brushstroke: [
      ['Grain', ['Classic Birch', 'Black Walnut', 'Clay Brown', 'Rosewood', 'White Oak']],
      ['Green grain', ['White Oak', matte('Dark Green'), 'Black Walnut', matte('Charcoal'), 'Classic Birch']],
    ],
    pebble: [
      ['Riverbed', ['White Oak', 'Classic Birch', 'Clay Brown', 'Black Walnut', 'Ochre Yellow']],
      ['Mossy stones', ['White Oak', 'Classic Birch', matte('Dark Green'), 'Black Walnut', 'Clay Brown']],
    ],
    'pebble-bold': [
      ['Riverbed', ['White Oak', 'Classic Birch', 'Clay Brown', 'Black Walnut', 'Ochre Yellow']],
      ['Mossy stones', ['White Oak', 'Classic Birch', matte('Dark Green'), 'Black Walnut', 'Clay Brown']],
    ],
  },
  'polymaker-panchroma-matte': {
    transitional: [
      ['Army', ['Army Beige', 'Army Dark Green', 'Wood Brown', 'Army Brown', 'Muted Green']],
      ['Desert', ['Muted White', 'Army Dark Green', 'Pastel Peanut', 'Earth Brown', 'Army Beige']],
      ['Night', ['Fossil Grey', 'Charcoal Black', 'Ash Grey', 'Army Blue', 'Muted Blue']],
      ['Arid sand', ['Army Beige', 'Pastel Peanut', 'Wood Brown', 'Army Brown', 'Muted White']],
      ['Tropical', ['Army Dark Green', 'Charcoal Black', 'Forest Green', 'Earth Brown', 'Army Light Green']],
      ['Glacier', ['Cotton White', 'Pastel Ice', 'Sky Blue', 'Army Blue', 'Fossil Grey']],
      ['Frost', ['Fossil Grey', 'Pastel Ice', 'Sky Blue', 'Charcoal Black', 'Cotton White']],
      ['Sea ice', ['Pastel Ice', 'Sky Blue', 'Sapphire Blue', 'Army Blue', 'Cotton White']],
    ],
    alpine: [
      ['Snow', ['Cotton White', 'Fossil Grey', 'Ash Grey', 'Charcoal Black', 'Muted White']],
      ['Rock', ['Muted White', 'Fossil Grey', 'Ash Grey', 'Charcoal Black', 'Cotton White']],
      ['Glacier', ['Cotton White', 'Pastel Ice', 'Sky Blue', 'Army Blue', 'Fossil Grey']],
      ['Frost', ['Fossil Grey', 'Pastel Ice', 'Sky Blue', 'Charcoal Black', 'Cotton White']],
      ['Sea ice', ['Pastel Ice', 'Sky Blue', 'Sapphire Blue', 'Army Blue', 'Cotton White']],
    ],
    woodland: [
      ['Classic', ['Muted Green', 'Army Dark Green', 'Army Brown', 'Charcoal Black', 'Army Beige']],
      ['Jungle', ['Army Dark Green', 'Forest Green', 'Earth Brown', 'Charcoal Black', 'Muted Green']],
      ['Glacier', ['Cotton White', 'Pastel Ice', 'Sky Blue', 'Army Blue', 'Fossil Grey']],
      ['Polar night', ['Muted Blue', 'Army Blue', 'Fossil Grey', 'Charcoal Black', 'Pastel Ice']],
      ['Sea ice', ['Pastel Ice', 'Sky Blue', 'Sapphire Blue', 'Army Blue', 'Cotton White']],
    ],
    arid: [
      ['Desert', ['Army Beige', 'Pastel Peanut', 'Muted White', 'Wood Brown']],
      ['Savannah', ['Pastel Peanut', 'Wood Brown', 'Army Beige', 'Muted White']],
      ['Glacier', ['Cotton White', 'Pastel Ice', 'Sky Blue', 'Fossil Grey']],
      ['Polar night', ['Muted Blue', 'Army Blue', 'Fossil Grey', 'Charcoal Black']],
      ['Sea ice', ['Pastel Ice', 'Sky Blue', 'Sapphire Blue', 'Army Blue']],
    ],
    rockchip: [
      ['Desert', ['Army Beige', 'Wood Brown', 'Charcoal Black', 'Cotton White', 'Pastel Peanut']],
      ['Glacier', ['Cotton White', 'Pastel Ice', 'Army Blue', 'Sky Blue', 'Fossil Grey']],
      ['Polar night', ['Muted Blue', 'Army Blue', 'Charcoal Black', 'Pastel Ice', 'Fossil Grey']],
      ['Sea ice', ['Pastel Ice', 'Sapphire Blue', 'Army Blue', 'Sky Blue', 'Cotton White']],
    ],
    digital: [
      ['Woodland', ['Muted Green', 'Army Dark Green', 'Army Brown', 'Charcoal Black', 'Army Beige']],
      ['Urban', ['Fossil Grey', 'Ash Grey', 'Charcoal Black', 'Muted White', 'Cotton White']],
      ['Glacier', ['Cotton White', 'Pastel Ice', 'Sky Blue', 'Army Blue', 'Fossil Grey']],
      ['Polar night', ['Muted Blue', 'Army Blue', 'Fossil Grey', 'Charcoal Black', 'Pastel Ice']],
      ['Sea ice', ['Pastel Ice', 'Sky Blue', 'Sapphire Blue', 'Army Blue', 'Cotton White']],
    ],
    'digital-desert': [
      ['Desert', ['Army Beige', 'Pastel Peanut', 'Wood Brown', 'Muted Green', 'Muted White']],
      ['Glacier', ['Cotton White', 'Pastel Ice', 'Sky Blue', 'Army Blue', 'Fossil Grey']],
      ['Polar night', ['Muted Blue', 'Army Blue', 'Fossil Grey', 'Charcoal Black', 'Pastel Ice']],
      ['Sea ice', ['Pastel Ice', 'Sky Blue', 'Sapphire Blue', 'Army Blue', 'Cotton White']],
    ],
    urban: [
      ['Concrete', ['Muted White', 'Fossil Grey', 'Ash Grey', 'Charcoal Black', 'Cotton White']],
      ['Navy', ['Fossil Grey', 'Muted Blue', 'Army Blue', 'Charcoal Black', 'Muted White']],
      ['Glacier', ['Cotton White', 'Pastel Ice', 'Sky Blue', 'Army Blue', 'Fossil Grey']],
      ['Frost', ['Fossil Grey', 'Pastel Ice', 'Sky Blue', 'Charcoal Black', 'Cotton White']],
      ['Sea ice', ['Pastel Ice', 'Sky Blue', 'Sapphire Blue', 'Army Blue', 'Cotton White']],
    ],
    tiger: [
      ['Jungle', ['Muted Green', 'Army Dark Green', 'Earth Brown', 'Charcoal Black', 'Pastel Peanut']],
      ['Glacier', ['Cotton White', 'Pastel Ice', 'Sky Blue', 'Army Blue', 'Fossil Grey']],
      ['Frost', ['Fossil Grey', 'Pastel Ice', 'Sky Blue', 'Charcoal Black', 'Cotton White']],
      ['Sea ice', ['Pastel Ice', 'Sky Blue', 'Sapphire Blue', 'Army Blue', 'Cotton White']],
    ],
    splinter: [
      ['Field', ['Army Beige', 'Muted Green', 'Earth Brown', 'Army Dark Green', 'Pastel Peanut']],
      ['Glacier', ['Cotton White', 'Pastel Ice', 'Sky Blue', 'Army Blue', 'Fossil Grey']],
      ['Polar night', ['Muted Blue', 'Army Blue', 'Fossil Grey', 'Charcoal Black', 'Pastel Ice']],
      ['Sea ice', ['Pastel Ice', 'Sky Blue', 'Sapphire Blue', 'Army Blue', 'Cotton White']],
    ],
    spots: [
      ['Summer', ['Muted Green', 'Army Dark Green', 'Army Brown', 'Charcoal Black', 'Wood Brown']],
      ['Glacier', ['Cotton White', 'Pastel Ice', 'Sky Blue', 'Army Blue', 'Fossil Grey']],
      ['Polar night', ['Muted Blue', 'Army Blue', 'Fossil Grey', 'Charcoal Black', 'Pastel Ice']],
      ['Sea ice', ['Pastel Ice', 'Sky Blue', 'Sapphire Blue', 'Army Blue', 'Cotton White']],
    ],
    brushstroke: [
      ['Field', ['Army Beige', 'Army Dark Green', 'Army Brown', 'Charcoal Black', 'Muted Green']],
      ['Glacier', ['Cotton White', 'Pastel Ice', 'Sky Blue', 'Army Blue', 'Fossil Grey']],
      ['Polar night', ['Muted Blue', 'Army Blue', 'Fossil Grey', 'Charcoal Black', 'Pastel Ice']],
      ['Sea ice', ['Pastel Ice', 'Sky Blue', 'Sapphire Blue', 'Army Blue', 'Cotton White']],
    ],
    pebble: [
      ['Arid stone', ['Army Beige', 'Pastel Peanut', 'Army Brown', 'Charcoal Black', 'Muted White']],
      ['Foliage', ['Muted Green', 'Army Dark Green', 'Earth Brown', 'Charcoal Black', 'Pastel Peanut']],
      ['Grey stone', ['Fossil Grey', 'Ash Grey', 'Army Blue', 'Charcoal Black', 'Muted White']],
      ['Pale', ['Cotton White', 'Muted White', 'Fossil Grey', 'Ash Grey', 'Army Beige']],
      ['Glacier', ['Cotton White', 'Pastel Ice', 'Sky Blue', 'Army Blue', 'Fossil Grey']],
      ['Frost', ['Fossil Grey', 'Pastel Ice', 'Sky Blue', 'Charcoal Black', 'Cotton White']],
      ['Sea ice', ['Pastel Ice', 'Sky Blue', 'Sapphire Blue', 'Army Blue', 'Cotton White']],
    ],
    'pebble-bold': [
      ['Bold earth', ['Army Beige', 'Army Brown', 'Army Dark Green', 'Charcoal Black', 'Muted White']],
      ['Arid stone', ['Army Beige', 'Pastel Peanut', 'Army Brown', 'Charcoal Black', 'Muted White']],
      ['Foliage', ['Muted Green', 'Army Dark Green', 'Earth Brown', 'Charcoal Black', 'Pastel Peanut']],
      ['Grey stone', ['Fossil Grey', 'Ash Grey', 'Army Blue', 'Charcoal Black', 'Muted White']],
      ['Pale', ['Cotton White', 'Muted White', 'Fossil Grey', 'Ash Grey', 'Army Beige']],
      ['Glacier', ['Cotton White', 'Pastel Ice', 'Sky Blue', 'Army Blue', 'Fossil Grey']],
      ['Frost', ['Fossil Grey', 'Pastel Ice', 'Sky Blue', 'Charcoal Black', 'Cotton White']],
      ['Sea ice', ['Pastel Ice', 'Sky Blue', 'Sapphire Blue', 'Army Blue', 'Cotton White']],
    ],
  },
};

// How "Palettes from" names a line whose combos also take another line's colours (kept short to
// fit the list).
export const SOURCE_LABELS = { 'bambu-pla-wood': 'Bambu Lab PLA Wood + Matte' };

// The order in which "Add a colour" offers more colours for a line's palettes: earth tones and
// greys that suit camouflage, most useful first, written like combo names. Colours too close to one
// already in use are skipped.
export const EXTRA_ORDER = {
  'bambu-pla-matte': ['Bone White', 'Dark Brown', 'Latte Brown', 'Caramel', 'Desert Tan', 'Dark Green', 'Dark Chocolate',
    'Ash Gray', 'Nardo Gray', 'Charcoal', 'Terracotta', 'Ivory White', 'Grass Green'],
  'bambu-pla-wood': ['White Oak', 'Classic Birch', 'Clay Brown', 'Black Walnut', 'Ochre Yellow', 'Rosewood',
    matte('Dark Green'), matte('Charcoal'), matte('Bone White'), matte('Nardo Gray'), matte('Ash Gray')],
  'polymaker-panchroma-matte': ['Muted Green', 'Army Beige', 'Earth Brown', 'Pastel Peanut', 'Wood Brown', 'Army Brown',
    'Army Dark Green', 'Muted White', 'Fossil Grey', 'Ash Grey', 'Charcoal Black', 'Army Light Green', 'Forest Green'],
};

/**
 * The filament a combo or EXTRA_ORDER name stands for in the palettes of line `sourceId`:
 * { line, f } with f = [name, hex] or [name, hex, TD] from js/filaments.js, or null if there is none.
 */
export function comboColor(sourceId, name) {
  const k = name.indexOf(':');
  const line = LINE_BY_ID[k < 0 ? sourceId : name.slice(0, k)];
  const want = k < 0 ? name : name.slice(k + 1);
  const f = line && line.colors.find((c) => c[0] === want);
  return f ? { line, f } : null;
}
