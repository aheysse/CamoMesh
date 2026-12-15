// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Build js/filaments.js: colour presets for real filament lines.
//   node tools/make-filaments.mjs "C:/Program Files/Bambu Studio/resources/profiles/BBL/filament/filaments_color_codes.json"
// Bambu Lab colours come from the colour list Bambu Studio ships (single-colour entries only).
// Polymaker colours are the HEX and TD (transmission distance) values Polymaker publishes at
// https://wiki.polymaker.com/polymaker-products/more-about-our-products/hex-codes-and-transmission-distances
// SUNLU colours are the HEX values in the "Color Code" table of each SUNLU product page (SUNLU
// publishes no TD values), for the lines Bambu Studio has presets for, so painted projects can use them.
import { readFile, writeFile } from 'node:fs/promises';

const [bambuFile] = process.argv.slice(2);
const BAMBU_LINES = [
  ['PLA Matte', 'bambu-pla-matte'], ['PLA Basic', 'bambu-pla-basic'], ['PLA Lite', 'bambu-pla-lite'],
  ['PLA Tough+', 'bambu-pla-tough-plus'], ['PLA Wood', 'bambu-pla-wood'], ['PETG HF', 'bambu-petg-hf'], ['PETG Matte', 'bambu-petg-matte'],
  ['PETG Basic', 'bambu-petg-basic'], ['ASA', 'bambu-asa'],
];

// [name, hex, TD] as published by Polymaker (TD in mm; lower hides the colour behind better)
const POLYMAKER = {
  'Panchroma Matte': [
    ['Sky Blue', '#1AC5FC', 1.3], ['Lotus Pink', '#DD76C0', 2], ['Arctic Teal', '#61BCC3', 0.6], ['Army Beige', '#DBBAA5', 0.7],
    ['Army Blue', '#2E4462', 0.1], ['Army Brown', '#795A4D', 0.1], ['Army Dark Green', '#5F6244', 0.1], ['Army Light Green', '#AB8C02', 0.8],
    ['Army Purple', '#36364A', 0.2], ['Army Red', '#BF312E', 0.3], ['Ash Grey', '#485155', 0.1], ['Charcoal Black', '#2F2E30', 0.1],
    ['Cotton White', '#F4EFEB', 4.1], ['Earth Brown', '#7C594A', 0.2], ['Electric Indigo', '#6858A9', 0.3], ['Forest Green', '#60AD70', 0.3],
    ['Fossil Grey', '#8A8C94', 0.4], ['Lava Red', '#ED2F2E', 1.9], ['Lavender Purple', '#9572BF', 0.6], ['Lime Green', '#D7D602', 2.4],
    ['Muted Blue', '#5F778E', 0.5], ['Muted Green', '#777E71', 0.5], ['Muted Purple', '#7C5C78', 0.6], ['Muted Red', '#D84B2E', 1.4],
    ['Muted White', '#BBADA4', 0.7], ['Pastel Banana', '#F7D475', 3.6], ['Pastel Candy', '#F0D6D9', 2.9], ['Pastel Ice', '#A4D0DF', 1.8],
    ['Pastel Mint', '#D2DEBB', 2.9], ['Pastel Peach', '#F6BF8B', 3.3], ['Pastel Peanut', '#BF9573', 0.7], ['Pastel Watermelon', '#EE474B', 2.4],
    ['Pastel Periwinkle', '#ADB4E6', 1.5], ['Sakura Pink', '#EAADBD', 2.3], ['Sapphire Blue', '#0163A6', 0.5], ['Savannah Yellow', '#F3C432', 3.5],
    ['Sunrise Orange', '#F88B17', 2.9], ['Wood Brown', '#AB7449', 0.2],
  ],
  'Panchroma PLA': [
    ['White', '#EBF7FF', 3.2], ['Grey', '#8C9099', 0.4], ['Steel Grey', '#616469', 0.4], ['Red', '#E72F1D', 1.9], ['Blue', '#003776', 0.3],
    ['Black', '#080A0D', 0.1], ['Green', '#06924D', 0.4], ['Orange', '#F67405', 3.3], ['Pink', '#F1A1AF', 1.8], ['Purple', '#6C47B2', 0.1],
    ['Yellow', '#FFE800', 4.3], ['Wine Red', '#D60212', 1], ['Jungle Green', '#4E742D', 0.1], ['Olive Green', '#948902', 0.1],
    ['Beige', '#C2AB72', 0.5], ['Aqua Blue', '#5EBDDB', 1.5], ['Stone Blue', '#487BA2', 0.3], ['Brown', '#55331A', 0.1],
    ['Lemon Yellow', '#EED230', 3.3], ['Polymaker Teal', '#4CC0C7', 0.6], ['Cream', '#EED1A8', 1.5], ['Lime Green', '#D5D701', 2.3],
    ['Magenta', '#F24574', 1.4], ['Azure Blue', '#0066D9', 1.5], ['Tan', '#A79E82', 0.7], ['Dark Olive Drab', '#575B54', 0.1],
    ['Cold White', '#D9DFE5', 0.3], ['Dark Grey', '#485259', 0.2],
  ],
  'Panchroma Satin': [
    ['Blue', '#0162A6', 0.3], ['Green', '#5EAB71', 0.5], ['Grey', '#797E89', 0.1], ['Orange', '#FE9217', 3.3], ['Polymaker Teal', '#61BBC1', 0.2],
    ['Purple', '#9272C1', 0.9], ['Red', '#DA1521', 2.2], ['White', '#F5F0EC', 3.8], ['Yellow', '#F4C131', 3.9], ['Black', '#302E30', 0.1],
  ],
  'PolyLite PLA': [
    ['Black', '#030305'], ['White', '#DDD7D3'], ['Grey', '#8B8E96'], ['Red', '#D90102'], ['Blue', '#013178'], ['Green', '#30A45F'],
    ['Yellow', '#F3AA01'], ['Orange', '#F36201'], ['Purple', '#6447A5'], ['Polymaker Teal', '#48B9C2'], ['Natural', '#DFD3C3'],
    ['Brown', '#4B2A17'], ['Pink', '#F1A1AF'], ['Magenta', '#F24574'], ['Beige', '#C2AB72'], ['Cream', '#EED1A8'], ['Wine Red', '#D60212'],
    ['Olive Green', '#948902'], ['Jungle Green', '#4E742D'], ['Lime Green', '#D5D701'], ['Lemon Yellow', '#EED230'], ['Stone Blue', '#487BA2'],
    ['Aqua Blue', '#5EBDDB'], ['Azure Blue', '#0061D5'], ['Steel Grey', '#5D5E63'], ['Olive Brown', '#A79565'], ['Dark Gray Green', '#4C5F46'],
    ['Cold White', '#EAECF5'], ['Dark Grey', '#6E8393'], ['Galaxy Dark Grey', '#5B6068'], ['Dark Blue', '#041B3D'],
  ],
};

// [name, hex] as SUNLU publishes them (names with SUNLU's capitals and spaces made consistent):
//   PLA Matte https://sunlu.com/products/pla-matte-filament
//   PLA+      https://sunlu.com/products/pla-plus-filament
//   PLA+ 2.0  https://sunlu.com/products/pla-plus-2.0-3d-printing-filament
//   PETG      https://sunlu.com/products/petg-3d-printing-filament
const SUNLU = [
  ['PLA Matte', 'sunlu-pla-matte', [
    ['Grey', '#75787B'], ['White', '#FFFFFF'], ['Black', '#000000'], ['Red', '#BC2726'], ['Yellow', '#FFF13F'], ['Green', '#1DAA27'],
    ['Pink', '#E684B4'], ['Bone White', '#EEE7D4'], ['Oak', '#C2B29A'], ['Clay', '#978F81'], ['Sunny Orange', '#ED7334'],
    ['Sprout Green', '#DDF650'], ['Olive Green', '#5A6D3D'], ['Ocean Blue', '#A6D4E8'], ['Klein Blue', '#1729AB'],
    ['Lavender Purple', '#685BC7'],
  ]],
  ['PLA+', 'sunlu-pla-plus', [
    ['Grey', '#75787B'], ['White', '#FFFFFF'], ['Black', '#000000'], ['Red', '#BC2726'], ['Yellow', '#FFF13F'], ['Green', '#1DAA27'],
    ['Cyan', '#00A3E0'], ['Beige', '#F0E0D6'], ['Ceramic', '#F4F9FF'], ['Bone White', '#EEE7D4'], ['Oak', '#C2B29A'],
    ['Vivid Yellow', '#EAC642'], ['Coffee Brown', '#623412'], ['Magenta', '#C52E79'], ['Roasted Chestnut', '#1D0E07'],
    ['Olive Green', '#5A6D3D'], ['Sunny Orange', '#ED7334'], ['Midnight', '#28334A'], ['Klein Blue', '#1729AB'],
    ['Lavender Purple', '#685BC7'],
  ]],
  ['PLA+ 2.0', 'sunlu-pla-plus-2-0', [
    ['Grey', '#75787B'], ['White', '#FFFFFF'], ['Black', '#000000'], ['Red', '#BC2726'], ['Yellow', '#FFF13F'], ['Green', '#1DAA27'],
    ['Cyan', '#00A3E0'], ['Beige', '#F0E0D6'], ['Ceramic', '#F4F9FF'], ['Bone White', '#EEE7D4'], ['Oak', '#C2B29A'],
    ['Vivid Yellow', '#EAC642'], ['Coffee Brown', '#623412'], ['Magenta', '#C52E79'], ['Roasted Chestnut', '#1D0E07'],
    ['Olive Green', '#5A6D3D'], ['Sunny Orange', '#ED7334'], ['Midnight', '#28334A'], ['Klein Blue', '#1729AB'],
    ['Lavender Purple', '#685BC7'],
    ['Teal', '#009CA6'], ['Ice Blue', '#9FECF7'], ['Mint Ice', '#9DE7D7'], ['Matcha Green', '#BED390'], ['Lemon Yellow', '#FBF9AF'],
    ['Grapefruit Orange', '#FFBBA4'], ['Sakura Pink', '#FABBCE'], ['Mashed Taro Purple', '#D0B7DA'],
  ]],
  ['PETG', 'sunlu-petg', [
    ['Grey', '#75787B'], ['White', '#FFFFFF'], ['Black', '#000000'], ['Red', '#BC2726'], ['Yellow', '#FFF13F'], ['Green', '#1DAA27'],
    ['Cyan', '#00A3E0'], ['Beige', '#F0E0D6'], ['Ceramic', '#F4F9FF'], ['Bone White', '#EEE7D4'], ['Oak', '#C2B29A'],
    ['Vivid Yellow', '#EAC642'], ['Coffee Brown', '#623412'], ['Magenta', '#C52E79'], ['Roasted Chestnut', '#1D0E07'],
    ['Olive Green', '#5A6D3D'], ['Sunny Orange', '#ED7334'], ['Midnight', '#28334A'], ['Klein Blue', '#1729AB'],
    ['Lavender Purple', '#685BC7'],
  ]],
];

const lines = [];
const data = JSON.parse(await readFile(bambuFile, 'utf8')).data;
for (const [type, id] of BAMBU_LINES) {
  const seen = new Set();
  const colors = [];
  for (const e of data) {
    if (e.fila_type !== type || e.fila_color.length !== 1) continue;
    const name = e.fila_color_name.en;
    const hex = e.fila_color[0].slice(0, 7).toUpperCase();
    if (seen.has(name)) continue;
    seen.add(name);
    colors.push([name, hex]);
  }
  if (!colors.length) throw new Error('no colours for Bambu ' + type);
  lines.push({ id, brand: 'Bambu Lab', line: type, colors });
}
for (const [line, colors] of Object.entries(POLYMAKER)) {
  lines.push({ id: 'polymaker-' + line.toLowerCase().replace(/[^a-z0-9]+/g, '-'), brand: 'Polymaker', line, colors });
}
for (const [line, id, colors] of SUNLU) lines.push({ id, brand: 'SUNLU', line, colors });

const body = lines.map((l) => `  { id: ${JSON.stringify(l.id)}, brand: ${JSON.stringify(l.brand)}, line: ${JSON.stringify(l.line)}, colors: [\n` +
  l.colors.map((c) => '    ' + JSON.stringify(c)).join(',\n') + ',\n  ] }').join(',\n');
await writeFile(new URL('../js/filaments.js', import.meta.url), `// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Colour presets for real filament lines, generated by tools/make-filaments.mjs. Do not edit by hand.
// Bambu Lab: the colour list shipped with Bambu Studio. Polymaker: the HEX and TD values Polymaker
// publishes on its wiki. SUNLU: the HEX values on SUNLU's product pages. Colours on screen are
// approximate. CamoMesh is not affiliated with any of these companies; the names are theirs and are
// used only to identify their products.
// Each colour is [name, '#RRGGBB'] or, where published, [name, '#RRGGBB', TD in mm].
export const FILAMENT_LINES = [
${body},
];

export const LINE_BY_ID = Object.fromEntries(FILAMENT_LINES.map((l) => [l.id, l]));
`);
console.log(lines.map((l) => `${l.brand} ${l.line}: ${l.colors.length}`).join('\n'));
