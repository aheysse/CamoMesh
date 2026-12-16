# Changelog

All notable changes to CamoMesh are recorded here. Versions follow [Semantic Versioning](https://semver.org/).

## 1.19.0 (2026-12-15)

- **Buy links**: every colour that is a real filament (from a palette card or the filament picker)
  has a *Buy* link under it, which opens that filament in its maker's shop in a new tab. Bambu Lab's
  and Polymaker's US stores open with the colour chosen; 9 Bambu Lab PETG Matte colours and 2
  PolyLite PLA colours the stores didn't list open the line's page, as do SUNLU's colours, whose shop
  has no per-colour links. Bambu Lab PLA Lite isn't sold in the US store, so it has no link. The links
  are plain, with no affiliate or tracking tags, and nothing is sent until one is clicked.

## 1.18.0 (2026-12-15)

- **Scenes**: *Scene*, under the 3D view, puts a backdrop behind the model: Studio, Woodland,
  Rainforest, Grassland, Desert, Rocky slope, Snowfield, City or Golden hour. Each is a photographed
  panorama from Poly Haven (CC0), drawn into a cube map, so it turns with the view. The model's
  shading is unchanged, so its colours look the same in every scene. A scene's picture (0.1 to
  0.9 MB) loads from the site's own folder the first time it's picked, and the choice is kept for the
  next visit, like the theme.
- **Plate side up**: a checkbox next to *Wireframe* turns the model over in the view, so the side on
  the bed, where plate-side paint goes, faces up. Only the view changes: the export, *Place on face*
  and *Rotate* work as before, and clicking a face still picks the one under the pointer. With it
  ticked, the first plate-side preview no longer switches to the view from below. It is kept for the
  next visit too.

## 1.17.0 (2026-12-15)

- **SUNLU palette cards**: *Palettes from* has a new entry, *SUNLU PLA Matte + PLA+*, with 4 to 7
  cards for each pattern: earth tones (Desert, Bone base, Foliage, Arid stone and so on), stone and
  grey cards, and two cold ones, Glacier (white base) and Frost (grey base). SUNLU PLA Matte has no
  dark brown, so cards that need one take Coffee Brown or Roasted Chestnut from SUNLU PLA+, which is
  glossy; its Klein Blue is too bright for camouflage and is not used. *Add a colour* offers SUNLU's
  earth tones and greys first.

## 1.16.1 (2026-12-15)

- **Straight edges on the plate side too**: for Digital, Urban blocks, Splinter, Pebble and Pebble
  bold, the plate side's borders were the colour grid's steps straightened to within ¾ of a grid
  step, so in the preview (where the grid is coarser) blocks came out as slanted shapes and
  Splinter's dashes as kinked shards. Each border point now moves onto the pattern's own edge, found
  by halving between the two grid cells, and corners the grid cut off are put back, so straight
  edges stay straight and corners sharp. The other patterns are cut exactly as before.

## 1.16.0 (2026-12-15)

- **Smooth borders for the straight-edged patterns on whole models**: Digital woodland and desert,
  Urban blocks, Splinter, Pebble and Pebble bold were painted without cutting on a whole model, so
  their borders were saw-toothed steps of paint triangles. They are now cut too, with straight edges
  and sharp corners. Their fields jump at the edges, so each crossing is found by halving the edge;
  the faces go down to the paint detail where the colour changes (the file gets bigger than with the
  other patterns); and specks of one colour far thinner than the smallest feature, where a stone or
  block is squeezed to a sliver, take the colour round them. The other patterns are cut exactly as
  before.

## 1.15.0 (2026-12-15)

- **SUNLU colours**: SUNLU PLA Matte (16 colours), PLA+ (20), PLA+ 2.0 (28) and PETG (20), with the
  HEX values SUNLU publishes on its product pages. They are in the colour picker's line list and get
  their own cards under *Closest colours from any filament line*. These are the SUNLU lines Bambu
  Studio has presets for, so a project's SUNLU filaments are recognised when painting into it.
- A project filament's line is now the most specific one its preset name fits: "SUNLU PLA+ 2.0" is
  SUNLU PLA+ 2.0, not SUNLU PLA+.

## 1.14.0 (2026-12-15)

- **More layer heights for colour depth**: the *Layers* choice now has the layer heights of Bambu
  Studio's profiles: 0.08, 0.12, 0.16, 0.20, 0.24 and 0.28 mm with a 0.4 mm nozzle (after a 0.2 mm
  first layer), and 0.18, 0.24 and 0.30 mm with a 0.6 mm nozzle (after a 0.3 mm first layer).
- With fine layers the colour depth list goes further, to about 1 mm (up to 10 layers).
- Settings saved with the earlier 0.4 or 0.6 mm nozzle choice keep their layers.

## 1.13.0 (2026-12-14)

- **Credit on screen**: "CamoMesh by Aaron Heysse" now shows at the foot of the side panel, beside
  the About button, as the licence asks of any copy that others can use.

## 1.12.0 (2026-12-14)

- **Colour depth for 0.6 mm nozzles**: a *Layers* choice under Colour depth gives each choice's depth
  in mm for a 0.4 mm nozzle (0.2 mm layers) or a 0.6 mm nozzle (0.3 mm layers), as Bambu Studio's
  standard profiles print. With a project loaded, its own nozzle and layer heights are used and shown.
- The suggested depth now aims for a depth in mm rather than a number of layers: about 0.4 mm, or
  about 0.6 mm for a light colour over a darker filament or a see-through filament. With 0.2 mm layers
  that is 2 or 3 layers as before; with the thicker layers of a 0.6 mm nozzle it is fewer.

## 1.11.0 (2026-12-14)

- **Descriptions**: an *i* button next to each setting (palettes, colour rows, where to paint, colour
  depth, size and layout, paint detail, smooth borders and what to download) opens a short
  description; it works by tap as well as by mouse.
- **Colour depth** for the plate side: how many layers up the colour goes (Bambu Studio's "Bottom
  paint penetration layers"), from 1 to 5, or a suggested value: 2, or 3 when a light colour sits over
  a darker filament or a filament is see-through (TD of 2 mm or more). With a project loaded the menu
  shows each choice in mm from its layer heights. Painting into a Bambu Studio project writes the
  value into it (listed as changed from the process preset, as Bambu Studio does); for a new 3MF the
  summary says what to set.
- The info and reset buttons keep their size whatever the general button style.

## 1.10.0 (2026-12-14)

- **Smooth borders on a whole model** too. The faces are split finer where the colours change
  (longest-edge bisection, so the mesh stays closed and no slivers form), then cut where each colour
  layer's field crosses zero, and each piece gets one colour. The shape is unchanged. The
  straight-edged patterns (Digital woodland and desert, Urban blocks, Splinter, Pebble and Pebble
  bold) have no smooth field to follow and are still painted without cutting on a whole model; a
  note says so. A part of an X2D project painted all over sliced with 99.4 % of its paths matching.
- **Reset buttons** for each setting under *Size and layout* (pattern size, rotation, edge detail,
  smallest feature and layout), dimmed while the setting is at its default.

## 1.9.0 (2026-12-14)

- **Pebble bold**, a second pebble pattern: bigger stones in bigger, higher-contrast clumps, with
  fewer stray stones, for a bolder look at a distance. It has the same colourways as Pebble, with
  Bold earth first (Bambu Lab PLA Matte and Polymaker Panchroma Matte). Pebble itself is unchanged.

## 1.8.1 (2026-12-14)

- **Fixed:** painting a project with colours that are not filaments (the pattern's own colours)
  left their filaments in whatever material they were copied from, so some could stay PLA Basic.
  Such colours now take the material of the painted object's own filament (PLA Matte on a PLA Matte
  object), and the note under Export says so.
- The README calls the 3 h 03 min of the smooth-borders lid Bambu Studio's estimate.
- The self-test cuts Pebble's borders and plans a project with pattern colours.

## 1.8.0 (2026-12-14)

- **Pebble**, a new pattern: every colour is made of whole, irregular stone shapes with slightly
  wavy edges, which group into clumps (large clumps go by groups of stones) with dark stones
  scattered in and around them. As no colour is ever a thin piece of a stone, it needs no clean-up
  and keeps its angular shapes. The stones grow with *Smallest feature*, so they stay printable.
- **Many colourways for Pebble**: in Bambu Lab PLA Matte Arid stone, Urban stone, Foliage, Forest
  floor, Bold earth, Grey stone, Pale, Tan & bone and the cold cards (Glacier, Frost, Sea ice); in
  PLA Wood Riverbed (all wood) and Mossy stones (with PLA Matte Dark Green); in Polymaker Panchroma
  Matte Arid stone, Foliage, Grey stone, Pale and the cold cards. The pattern's own colours offer
  six of them too.
- The README shows Pebble in the samples, with nine of its colourways.

## 1.7.0 (2026-12-14)

- **Smooth borders** on the plate side, on by default: the plate face is cut into new triangles
  along smoothed colour borders and each new triangle gets one colour, so borders are smooth curves
  in the slicer instead of 0.3 mm steps (straight-edged patterns keep their corners). The model's
  shape is unchanged and the mesh stays closed. It also slices better: a Bambu Studio test lid went
  from 3 h 43 min to 3 h 03 min, with half the G-code. *Smooth borders* turns it off, and *Smooth
  borders in the preview* shows it in the 3D view.
- **Filaments set up when painting into a project** (Bambu Studio, OrcaSlicer). Before, the project
  kept its own filament colours, so the camo could show in the project's greys. Now a filament that
  already has a camo colour is used as it is, one that only the painted object uses is recoloured,
  and one that other objects use is left alone while that colour gets a new filament, copied from
  one of the same material where the project has one (so a PLA Basic filament can become PLA Matte).
  The painted object moves to the new filament when its own is shared. The export summary lists the
  filaments; checked by slicing a Bambu Studio 02.01 A1 project and an 02.09 X2D project.
- PrusaSlicer projects are still painted without cutting the plate face.

## 1.6.1 (2026-12-14)

- **Polymaker Panchroma Matte Woodland "Jungle"** looked the same as "Classic": the two differed
  only in Army Brown and Earth Brown, which are almost the same colour. Jungle now has an Army Dark
  Green base with Forest Green, Earth Brown and Charcoal Black, and Muted Green as its fifth colour.
- **Sample pictures in the README**: every pattern in its first Bambu Lab PLA Matte palette, and
  Transitional in six other palettes from all three palette lines, each with its filaments named.
  `tools/render-samples.mjs` draws them and writes the captions; the render tools share a small PNG
  writer, `tools/png.mjs`.

## 1.6.0 (2026-12-14)

- **Sky Blue in the icy palettes** (Bambu Lab PLA Matte): Glacier and Frost use Sky Blue for their
  small shapes, and Sea ice is now all blues (Ice Blue, Sky Blue, Marine Blue and Dark Blue) with
  white as its fifth colour.
- **Cold and winter palettes for Polymaker Panchroma Matte**: Glacier, Sea ice, and Polar night or
  Frost for every pattern, from Cotton White, Pastel Ice, Sky Blue, Sapphire Blue, Muted Blue,
  Army Blue, Fossil Grey and Charcoal Black. Cotton White is see-through (TD 4.1), so it is only
  ever the base.
- **Arid and tropical colourways of Transitional**: Arid sand (sand, pale brown and caramel with
  soft brown branches, no green) and Tropical (dark green with dark brown, bright green and black),
  in both matte lines and in the pattern's own colours.

## 1.5.0 (2026-12-13)

- **Cold and winter palettes** in Bambu Lab PLA Matte: three more combinations for every pattern,
  made only of blues, greys and whites (Ice Blue, Marine Blue, Dark Blue, Ash Gray, Nardo Gray,
  Charcoal and Ivory White). Glacier has a white base with ice blue, grey and navy; Polar night is
  dark grey and navy; Sea ice has an ice blue base with white and marine blue. Alpine snow,
  Transitional, Tiger stripe and Urban blocks get Frost (a grey base with white and ice blue)
  instead of Polar night: Alpine snow is a snow pattern, and the other three already have a dark
  grey-and-navy card.

## 1.4.0 (2026-12-13)

- **PLA Wood with some PLA Matte**: every pattern has a second Bambu Lab PLA Wood combination
  (a third for Woodland) that keeps wood where a wood colour is close and takes PLA Matte for the
  rest, mostly the greens, black, greys and whites PLA Wood lacks (Dark Green, Charcoal, Nardo Gray,
  Ash Gray, Ivory White, and Caramel in Arid). The new ones are Oak & olive, Snowy birch, Walnut
  forest, Oak forest, Sandstone, Flint, Forest pixels, Sage & oak, Weathered, Jungle wood, Field
  oak, Moss & walnut and Green grain. The source is now called "Bambu Lab PLA Wood + Matte", each
  card's tooltip names its PLA Matte colours, and every colour keeps its own filament line, so the
  filament list after an export names the right spool.
- "Add a colour" with PLA Wood palettes offers PLA Matte Dark Green, Charcoal, Bone White, Nardo
  Gray and Ash Gray once the six wood colours are in use.

## 1.3.0 (2026-12-13)

- **Rearrange** is now one row of the colours in layer order instead of a list of ready-made
  arrangements. Drag a colour along the row (or use the arrow keys) to paint another layer with it;
  the colours in between slide over, and each keeps its filament number.
- **Bambu Lab PLA Wood**: its six colours are a new filament line, with a combination for every
  pattern (Oak & birch, Birch bark, Forest floor, Dune, Canyon, Timber, Sawdust, Driftwood,
  Tigerwood, Splintered oak, Burl and Grain).

## 1.2.0 (2026-12-13)

- **Faster painting on multi-core computers.** Big jobs are shared between helper workers (one per
  core, one core left for the page, at most 12): rows of the plate-side grid, each colour's
  smoothing, and runs of triangles. Previews and exports of big models are 3 to 5 times faster,
  and the paint is exactly the same as painting on one core. `?threads=1` on the address turns
  the helpers off.
- The noise behind every pattern, and Transitional's branches, do less repeated work: about 6 %
  faster on one core (10 to 14 % for Transitional), with identical results.
- Fixed an error when the filament picker's line changed while the picker was closed.

## 1.1.0 (2026-12-13)

- **Reset settings** button in the header (shortened to "Reset" on phones). It puts the pattern,
  colours, sliders and painting mode back to their defaults, and clears saved colours for other
  patterns. The message it shows has an Undo button.
- The chosen pattern's gallery tile shows the colours in use from the moment the page loads.
- Transitional and Alpine snow, whole-model painting: each branch piece now has a rounded end, as on
  the plate side, instead of being cut off flat or at an angle. Plate-side paint is unchanged.

## 1.0.0 (2026-12-13)

First release.

- 12 original procedural camouflage patterns, painted onto the plate side or the whole model.
- STL, OBJ and 3MF input, including Bambu Studio, OrcaSlicer and PrusaSlicer projects with several
  objects and plates; output as a new 3MF or as paint added to the original project.
- Paint written as slicer split trees (`paint_color` and `slic3rpe:mmu_segmentation`), checked
  against sliced G-code from the Bambu Studio command-line slicer.
- 2 to 10 colours, each on its own filament number.
- Ready-made palettes from Bambu Lab PLA Matte and Polymaker Panchroma Matte, closest matches from
  12 filament lines, and arrangements that reassign colours between a pattern's layers.
- Nine sample models made in code.
- Runs entirely in the browser with no dependencies and no network access.
