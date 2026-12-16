# CamoMesh

Paint camouflage patterns onto 3D-print models for multi-colour printing, entirely in the browser.

Load an STL, OBJ or 3MF, pick a pattern, choose colours and filament numbers, and export a 3MF whose
triangles carry colour paint in the format the colour-painting tools of Bambu Studio, OrcaSlicer and
PrusaSlicer save (tested with Bambu Studio). Paint only the plate side (the face on the build plate,
such as the top of a lid printed upside down) or the whole model.

**Nothing is uploaded.** The page is static files: the model is read, painted and saved by JavaScript
running on your own computer, and the page's Content Security Policy forbids it from connecting to
any server (`connect-src 'none'`). There are no dependencies, CDNs, web fonts, cookies or analytics.
The *Buy* links under filament colours are plain links to the makers' shops: nothing is sent until
one is clicked, and they carry no affiliate or tracking tags.

## Contents

- [Samples](#samples)
- [Features](#features)
- [Getting started](#getting-started)
- [Using the result in a slicer](#using-the-result-in-a-slicer)
- [How the paint is stored](#how-the-paint-is-stored)
- [Development](#development)
- [Hosting](#hosting)
- [Patterns, names and trademarks](#patterns-names-and-trademarks)
- [Contributing, security and licence](#contributing-security-and-licence)

## Samples

Each picture is the plate side of a 160 × 100 mm lid, painted with the default settings in one of
the ready-made palettes. The filaments are named under it in layer order, base first, the same order
as the colour strip. The colours are the makers' published values, so a print looks a little
different.

<!-- samples:start -->
<!-- Made by tools/render-samples.mjs: change the tool and run it again rather than editing this. -->
<table>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/samples/transitional.png" width="220" alt="Transitional pattern in Desert Tan, Dark Green, Caramel, Dark Chocolate"><br><b>Transitional</b>, Desert palette<br><sub>Bambu Lab PLA Matte: Desert Tan, Dark Green, Caramel, Dark Chocolate</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/alpine.png" width="220" alt="Alpine snow pattern in Ivory White, Ash Gray, Nardo Gray, Charcoal"><br><b>Alpine snow</b>, Snow palette<br><sub>Bambu Lab PLA Matte: Ivory White, Ash Gray, Nardo Gray, Charcoal</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/woodland.png" width="220" alt="Woodland pattern in Desert Tan, Dark Green, Dark Brown, Charcoal"><br><b>Woodland</b>, Classic palette<br><sub>Bambu Lab PLA Matte: Desert Tan, Dark Green, Dark Brown, Charcoal</sub></td>
</tr>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/samples/arid.png" width="220" alt="Arid three-colour pattern in Desert Tan, Caramel, Bone White"><br><b>Arid three-colour</b>, Desert palette<br><sub>Bambu Lab PLA Matte: Desert Tan, Caramel, Bone White</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/rockchip.png" width="220" alt="Rock chip pattern in Desert Tan, Caramel, Charcoal, Ivory White"><br><b>Rock chip</b>, Desert palette<br><sub>Bambu Lab PLA Matte: Desert Tan, Caramel, Charcoal, Ivory White</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/digital.png" width="220" alt="Digital woodland pattern in Bone White, Dark Green, Dark Brown, Charcoal"><br><b>Digital woodland</b>, Woodland palette<br><sub>Bambu Lab PLA Matte: Bone White, Dark Green, Dark Brown, Charcoal</sub></td>
</tr>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/samples/digital-desert.png" width="220" alt="Digital desert pattern in Desert Tan, Latte Brown, Caramel, Dark Green"><br><b>Digital desert</b>, Desert palette<br><sub>Bambu Lab PLA Matte: Desert Tan, Latte Brown, Caramel, Dark Green</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/urban.png" width="220" alt="Urban blocks pattern in Bone White, Ash Gray, Nardo Gray, Charcoal"><br><b>Urban blocks</b>, Concrete palette<br><sub>Bambu Lab PLA Matte: Bone White, Ash Gray, Nardo Gray, Charcoal</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/tiger.png" width="220" alt="Tiger stripe pattern in Desert Tan, Dark Green, Dark Brown, Charcoal"><br><b>Tiger stripe</b>, Jungle palette<br><sub>Bambu Lab PLA Matte: Desert Tan, Dark Green, Dark Brown, Charcoal</sub></td>
</tr>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/samples/splinter.png" width="220" alt="Splinter pattern in Desert Tan, Dark Green, Caramel, Dark Chocolate"><br><b>Splinter</b>, Field palette<br><sub>Bambu Lab PLA Matte: Desert Tan, Dark Green, Caramel, Dark Chocolate</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/spots.png" width="220" alt="Dappled spots pattern in Desert Tan, Dark Green, Dark Brown, Charcoal"><br><b>Dappled spots</b>, Summer palette<br><sub>Bambu Lab PLA Matte: Desert Tan, Dark Green, Dark Brown, Charcoal</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/brushstroke.png" width="220" alt="Brushstroke pattern in Desert Tan, Dark Green, Dark Brown, Charcoal"><br><b>Brushstroke</b>, Field palette<br><sub>Bambu Lab PLA Matte: Desert Tan, Dark Green, Dark Brown, Charcoal</sub></td>
</tr>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/samples/pebble.png" width="220" alt="Pebble pattern in Desert Tan, Caramel, Dark Brown, Dark Chocolate"><br><b>Pebble</b>, Arid stone palette<br><sub>Bambu Lab PLA Matte: Desert Tan, Caramel, Dark Brown, Dark Chocolate</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/pebble-bold.png" width="220" alt="Pebble bold pattern in Desert Tan, Dark Brown, Dark Green, Charcoal"><br><b>Pebble bold</b>, Bold earth palette<br><sub>Bambu Lab PLA Matte: Desert Tan, Dark Brown, Dark Green, Charcoal</sub></td>
</tr>
</table>

Transitional in other palettes:

<table>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/samples/transitional-arid-sand.png" width="220" alt="Transitional pattern in Desert Tan, Latte Brown, Caramel, Dark Brown"><br><b>Transitional</b>, Arid sand palette<br><sub>Bambu Lab PLA Matte: Desert Tan, Latte Brown, Caramel, Dark Brown</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/transitional-tropical.png" width="220" alt="Transitional pattern in Dark Green, Dark Chocolate, Grass Green, Charcoal"><br><b>Transitional</b>, Tropical palette<br><sub>Bambu Lab PLA Matte: Dark Green, Dark Chocolate, Grass Green, Charcoal</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/transitional-night.png" width="220" alt="Transitional pattern in Ash Gray, Nardo Gray, Charcoal, Dark Blue"><br><b>Transitional</b>, Night palette<br><sub>Bambu Lab PLA Matte: Ash Gray, Nardo Gray, Charcoal, Dark Blue</sub></td>
</tr>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/samples/transitional-glacier.png" width="220" alt="Transitional pattern in Ivory White, Ice Blue, Sky Blue, Dark Blue"><br><b>Transitional</b>, Glacier palette<br><sub>Bambu Lab PLA Matte: Ivory White, Ice Blue, Sky Blue, Dark Blue</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/transitional-oak-olive.png" width="220" alt="Transitional pattern in White Oak, Dark Green, Ochre Yellow, Black Walnut"><br><b>Transitional</b>, Oak &amp; olive palette<br><sub>Bambu Lab: White Oak (PLA Wood), Dark Green (PLA Matte), Ochre Yellow (PLA Wood), Black Walnut (PLA Wood)</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/transitional-army.png" width="220" alt="Transitional pattern in Army Beige, Army Dark Green, Wood Brown, Army Brown"><br><b>Transitional</b>, Army palette<br><sub>Polymaker Panchroma Matte: Army Beige, Army Dark Green, Wood Brown, Army Brown</sub></td>
</tr>
</table>

Pebble in other palettes:

<table>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/samples/pebble-urban-stone.png" width="220" alt="Pebble pattern in Bone White, Ash Gray, Dark Brown, Charcoal"><br><b>Pebble</b>, Urban stone palette<br><sub>Bambu Lab PLA Matte: Bone White, Ash Gray, Dark Brown, Charcoal</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/pebble-foliage.png" width="220" alt="Pebble pattern in Desert Tan, Dark Green, Dark Brown, Dark Chocolate"><br><b>Pebble</b>, Foliage palette<br><sub>Bambu Lab PLA Matte: Desert Tan, Dark Green, Dark Brown, Dark Chocolate</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/pebble-forest-floor.png" width="220" alt="Pebble pattern in Dark Green, Dark Brown, Desert Tan, Charcoal"><br><b>Pebble</b>, Forest floor palette<br><sub>Bambu Lab PLA Matte: Dark Green, Dark Brown, Desert Tan, Charcoal</sub></td>
</tr>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/samples/pebble-bold-earth.png" width="220" alt="Pebble pattern in Desert Tan, Dark Brown, Dark Green, Charcoal"><br><b>Pebble</b>, Bold earth palette<br><sub>Bambu Lab PLA Matte: Desert Tan, Dark Brown, Dark Green, Charcoal</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/pebble-grey-stone.png" width="220" alt="Pebble pattern in Ash Gray, Nardo Gray, Dark Blue, Charcoal"><br><b>Pebble</b>, Grey stone palette<br><sub>Bambu Lab PLA Matte: Ash Gray, Nardo Gray, Dark Blue, Charcoal</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/pebble-pale.png" width="220" alt="Pebble pattern in Ivory White, Bone White, Ash Gray, Nardo Gray"><br><b>Pebble</b>, Pale palette<br><sub>Bambu Lab PLA Matte: Ivory White, Bone White, Ash Gray, Nardo Gray</sub></td>
</tr>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/samples/pebble-glacier.png" width="220" alt="Pebble pattern in Ivory White, Ice Blue, Sky Blue, Dark Blue"><br><b>Pebble</b>, Glacier palette<br><sub>Bambu Lab PLA Matte: Ivory White, Ice Blue, Sky Blue, Dark Blue</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/pebble-riverbed.png" width="220" alt="Pebble pattern in White Oak, Classic Birch, Clay Brown, Black Walnut"><br><b>Pebble</b>, Riverbed palette<br><sub>Bambu Lab PLA Wood: White Oak, Classic Birch, Clay Brown, Black Walnut</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/samples/pebble-arid-stone.png" width="220" alt="Pebble pattern in Army Beige, Pastel Peanut, Army Brown, Charcoal Black"><br><b>Pebble</b>, Arid stone palette<br><sub>Polymaker Panchroma Matte: Army Beige, Pastel Peanut, Army Brown, Charcoal Black</sub></td>
</tr>
</table>
<!-- samples:end -->

## Features

- **14 original patterns:** Transitional, Alpine snow, Woodland, Arid three-colour, Rock chip,
  Digital woodland, Digital desert, Urban blocks, Tiger stripe, Splinter, Dappled spots,
  Brushstroke, Pebble and Pebble bold, each with several palettes and editable colours. Pebble builds
  every colour from whole, irregular stone shapes that group into clumps, and comes in many
  colourways (arid and urban stone, foliage, forest floor, bold earth, grey stone, pale and the cold
  cards); Pebble bold has bigger, higher-contrast clumps with fewer stray stones. *Pattern size*
  makes either finer or coarser; the stones never get smaller than *Smallest feature* allows.
- **Plate side or whole model.** Patterns are defined as 3D fields, so a whole model is painted
  without seams. The plate side is painted from the same field in the bed plane, with a clean-up pass
  that removes specks and slivers too thin to print.
- **Smooth borders:** the painted faces are cut into new triangles along the colour borders, each
  painted one colour, so the borders are curves in the slicer instead of fine steps. The model's
  shape is unchanged. On the plate side the borders come from the cleaned colour grid; on a whole
  model the faces are split finer where the colours change and cut where each colour layer begins,
  the straight-edged patterns with sharp corners. It also slices better: Bambu
  Studio's estimate for a test lid fell from 3 h 43 min to 3 h 03 min, with half the G-code, because
  the slicer no longer follows thousands of tiny steps. A setting turns it off; another shows it in
  the preview, where *Wireframe* shows the triangles.
- **Filaments set up in projects:** paint written into a Bambu Studio or OrcaSlicer project comes
  with its filaments. A filament that already has a camo colour is used as it is; one that only the
  painted object uses is recoloured; one that other objects use is left alone, and that colour gets
  a new filament, copied from a filament of the same material (PLA Matte, for example) where the
  project has one. A colour that is not a filament (the pattern's own colours) gets the material of
  the painted object's filament.
- **Controls** for size, rotation, edge detail, smallest feature and layout (seed), each with a
  button that puts it back to its default, a live preview, and per-colour amount and filament number.
  An *i* button next to each setting describes it.
- **Colour depth** (plate side): how many layers up the colour goes, with a suggested value (about
  0.4 mm, or about 0.6 mm when a light colour sits over a darker filament or a filament is
  see-through) and each choice's depth in mm: from a loaded project's own layer heights, or for one
  of Bambu Studio's layer heights (0.08 to 0.28 mm with a 0.4 mm nozzle, 0.18 to 0.30 mm with a
  0.6 mm nozzle). Painting into a Bambu Studio project sets it there ("Bottom paint penetration
  layers"); for a new 3MF the summary says what to set.
- **2 to 10 colours:** remove any colour but the base (down to 2), or add extra layers in the
  pattern's own style, each on its own filament (up to 10). Each extra layer has its own noise, so
  adding or removing one leaves the others as they were.
- **Ready-made filament palettes:** every pattern has named combinations of Bambu Lab PLA Matte,
  Bambu Lab PLA Wood, Polymaker Panchroma Matte or SUNLU PLA Matte colours, shown as palette cards
  (for example Transitional: Desert, Darker brown, Bone base, Tan & bone, Sage, Stone, Khaki, Arid,
  Earth and Night in PLA Matte). Transitional also has an arid and a tropical colourway (Arid sand
  and Tropical) in the Bambu Lab and Polymaker matte lines, and Pebble has a colourway for most
  places (Arid stone, Urban stone, Foliage, Forest floor, Bold earth, Grey stone, Pale). Every
  pattern has cold and winter cards in those two lines, made only of blues, greys and whites:
  Glacier, Sea ice, and Polar night or Frost. PLA Wood has one all-wood combination per pattern and
  one that adds PLA Matte where wood has no close match, mostly greens, black and greys (Oak & birch
  and Oak & olive for Transitional). SUNLU PLA Matte has 4 to 7 cards per pattern, Glacier and Frost
  among them; it has no dark brown, so cards that need one take Coffee Brown or Roasted Chestnut from
  SUNLU PLA+ (glossy), and the menu calls it *SUNLU PLA Matte + PLA+*. The pattern's own colours
  and the *closest colours from any filament line* are offered too; the closest match uses
  CIEDE2000 and prefers opaque filaments where the maker publishes TD.
- **Rearrange:** the colours in use sit in one row in layer order (base, large shapes, small shapes,
  fine details, then any extra layers). Drag a colour along the row, or move it with the arrow keys,
  to paint another layer with it; the colours in between slide over. Each colour keeps its filament
  number. Every colour row says what it paints (base, large blotches, branches and so on).
- **Real filament colours:** 17 filament lines (Bambu Lab PLA Matte, PLA Basic, PLA Lite,
  PLA Tough+, PLA Wood, PETG HF, PETG Matte, PETG Basic and ASA; Polymaker Panchroma Matte, Panchroma PLA,
  Panchroma Satin and PolyLite PLA; SUNLU PLA Matte, PLA+, PLA+ 2.0 and PETG). Click a colour swatch to
  pick any of them by hand.
- **Buy links:** every colour that is a real filament links to it in its maker's shop, opened in a
  new tab: Bambu Lab's and Polymaker's US stores with that colour chosen (where the store lists it),
  and SUNLU's product pages. Bambu Lab PLA Lite isn't sold in the US store, so it has none.
- **Sample models, made in code:** box lid and hex coaster (painted on the plate side), and a
  rounded cube, sphere, dome, can, torus, ribbed grip and a lumpy rock (painted all over). Pick one
  on the start screen or from the *Sample models* menu; it switches to the right painting mode.
- **Inputs:** binary and ASCII STL, OBJ, and 3MF, including Bambu Studio, OrcaSlicer and
  PrusaSlicer projects with several objects and plates (pick the object to paint).
- **Outputs:** a new 3MF with the object, oriented as shown, to import into a slicer project; or,
  for a 3MF project, the same project with paint added to the chosen object, keeping plates,
  settings and every other file as they were.
- **Place on face** and **Rotate** to put the model on the bed the way it will print.
- **Plate side up:** turns the model over in the 3D view, so the face on the bed, where plate-side
  paint goes, faces up. Only the view changes, not the export.
- **Scenes:** a backdrop behind the model, which turns with the view: a studio, woodland, rainforest,
  grassland, desert, rocky slope, snowfield, city or golden hour. They are photographed panoramas from
  Poly Haven (CC0), drawn into a cube map. The model's shading doesn't change, so its colours look the
  same in each. A scene's picture (0.1 to 0.9 MB) loads from the site's own folder the first time it's
  picked.
- Light and dark themes; settings can be saved to and loaded from a small JSON file.

## Getting started

The site must be served over HTTP, because browsers do not run module workers from `file://`. Any
static file server works:

```sh
node tools/serve.mjs          # http://127.0.0.1:8765/  (Node 18+, no packages needed)
# or
python -m http.server 8765
```

Then open the address, drop a model on the page (or try a sample), pick a pattern and colours, and
click **Export**.

It needs a current browser with WebGL2, module workers and `CompressionStream` with `deflate-raw`:
Chrome or Edge 103+, Firefox 114+, Safari 16.4+.

Big jobs are shared between helper workers, one per CPU core (one core is left for the page, and at
most 12 are used); the paint is exactly what one core would make. Add `?threads=N` to the address to
use at most N cores, or `?threads=1` to paint without helpers.

## Using the result in a slicer

- **Painting into a project** (Bambu Studio or OrcaSlicer) sets up the filaments for you: the export
  summary lists which ones were recoloured or added. If the project has no filament of a colour's
  material to copy, the summary says which filament to switch in the slicer.
- **Set up the filaments before importing a new 3MF.** The slicer needs at least as many filaments
  as the highest filament number used, in that order. Bambu Studio drops imported paint for
  filaments that do not exist yet.
- Faces that are not painted print with filament 1 in a new 3MF, or with the object's own filament
  when the paint is written into a project.
- **Bambu Studio / OrcaSlicer:** import the 3MF into a project with the filaments set up. The camo
  appears in the colour painting tool, where it can be touched up.
- **Plate side:** the colour goes a few layers deep; Bambu Studio's *Bottom paint penetration
  layers* (process settings) sets how many. CamoMesh's *Colour depth* sets it in a project it paints.
- **Whole model:** every layer needs filament changes, so prints take much longer and purge more.
- Painted colour changes need a prime tower. A plate that printed in one colour before has none, and
  the slicer's default spot may be on top of the model or off the bed: drag the tower to a free spot
  if the slicer reports a conflict.

## How the paint is stored

Each painted triangle gets a `paint_color` attribute (Bambu Studio and OrcaSlicer) and a
`slic3rpe:mmu_segmentation` attribute (PrusaSlicer) holding a split tree: a triangle is either a leaf
with a filament number or is split at edge midpoints into 2, 3 or 4 children, written as hex
nibbles. When paint is written into an existing project, the project's own flavour of the attribute
is used.

- **Smooth borders** (plate side, on by default): the borders between the colours of the cleaned
  grid are traced, smoothed and cut into the plate faces with a constrained Delaunay triangulation of
  each face. For the straight-edged patterns each border point is moved instead onto the pattern's
  own edge (found by halving between the two grid cells), and corners the grid cut off are put back,
  so straight edges stay straight. Every new triangle is a single leaf.
  Faces that share an edge with the plate are split where a border meets that edge, so the mesh stays
  closed, and points closer than 0.0001 mm to a corner or edge snap onto it, so no hair-thin slivers
  are made. The shape is unchanged; only the triangulation of those faces is.
- **Smooth borders on a whole model:** each colour is a layer covering the surface where a smooth
  field is above a threshold. Faces are split finer (Rivara's longest-edge bisection, so the mesh
  stays closed and no slivers form) down to about 2 mm everywhere and to twice the *paint detail*
  where the colour changes. Then each face is cut where a layer's field crosses zero, with the
  crossing found on the field itself, one layer after another, and each piece gets one colour.
  The straight-edged patterns (Digital, Urban blocks, Splinter, Pebble) have fields that jump at
  their edges instead: each crossing is found by halving the edge, the faces go down to the *paint
  detail* where the colour changes so that corners stay sharp, and a patch of one colour smaller than
  a quarter of the *smallest feature* squared, far too thin to print, takes the colour round it.
- **Paint only** (with smooth borders off): the geometry is not changed. CamoMesh
  builds the trees adaptively: triangles are split until they are no bigger than the *smallest
  feature*, then further only where the colour changes, down to the *paint detail* size, and uniform
  branches are merged again. A split tree can only cut at edge midpoints, so borders are fine steps.

## Development

There is no build step and there are no packages; Node 18 or later runs the tools.

| Path | What it is |
| --- | --- |
| `index.html`, `css/`, `assets/` | The page |
| `js/app.js` | The page controller (UI only) |
| `js/worker.js` | The web worker that loads, paints and saves models |
| `js/paintpool.js`, `js/painthelper.js` | Helper workers that share big painting jobs between CPU cores |
| `js/viewer.js` | The WebGL2 viewer |
| `js/scenes.js`, `assets/scenes/` | The scenes behind the 3D view: the list, the shader that draws a panorama into a cube map, and the panoramas (Poly Haven, CC0; see [NOTICE.md](NOTICE.md)) |
| `js/core/` | Patterns, noise, paint encoding, mesh, STL/OBJ, 3MF and ZIP code, shared with the tools |
| `js/core/recut.js` | Smooth borders: traces and smooths the colour borders and cuts the plate faces along them |
| `js/core/surfacecut.js` | Smooth borders on a whole model: splits faces finer where colours change and cuts them where each layer begins |
| `js/core/projectfil.js` | Sets up a project's filaments for the camo colours (recolour, reuse or add) |
| `js/combos.js`, `js/filaments.js` | Ready-made palettes and filament colours (`filaments.js` is generated) |
| `js/shops.js` | Where to buy each filament colour: the product pages, and each colour's variant where the store lists it |
| `js/samples.js` | The sample models |
| `tools/` | Development server, self-test and checking tools; not needed to host the site |
| `docs/samples/` | The sample pictures in this README, made by `tools/render-samples.mjs` |

```sh
npm test                                   # or: node tools/selftest.mjs [outdir]
node tools/render-patterns.mjs             # every pattern on one PNG contact sheet
node tools/render-combos.mjs bambu-pla-matte combos.png   # every palette card; checks colour names
node tools/render-samples.mjs              # this README's sample pictures and their filament names
node tools/make-filaments.mjs <Bambu Studio's filaments_color_codes.json>   # regenerate js/filaments.js
node tools/gcodecheck.mjs ...              # compare sliced G-code with the paint in a 3MF
```

The self-test decodes every code it writes and checks that the leaves tile each triangle exactly,
re-reads the 3MF, checks that the sample models are closed solids, checks that every pattern paints
exactly the same when a job is shared out in pieces, and writes test files.
`--project file.3mf objectid slots` also paints into an existing project.

Results with the Bambu Studio 02.09 command-line slicer, as the share of G-code paths matching the
paint:

| Case | Match |
| --- | --- |
| Plate side, box (plain 3MF imported into a 4-filament project) | 97.8 % |
| Plate side, cylinder with sliver triangles (1-, 2- and 3-way splits) | 98.9 % |
| Whole model, box | 100 % |
| Whole model, cylinder | 95.9 % |
| Paint written into a Bambu Studio project (plate side of a lid) | 97.9 % |
| Five colours written into a 7-filament Bambu Studio project | 98.2 % |
| Smooth borders written into a Bambu Studio 02.01 A1 project, 3 filaments added | 97.5 % |
| Smooth borders written into a Bambu Studio 02.09 X2D project, 2 filaments reused, 2 added | 98.2 % |
| Whole model with smooth borders, a part of a Bambu Studio 02.09 X2D project (83 layers) | 99.4 % |

The rest is the outer wall next to unpainted side faces, which prints in the body colour, as
expected. Up to 10 colours are written and decoded by the self-test; filaments 6 to 10 use the same
code form as 3 to 5, which the slices above cover. OrcaSlicer reads the same `paint_color` attribute
as Bambu Studio but has not been tested, and neither has PrusaSlicer's handling of the
`slic3rpe:mmu_segmentation` data.

## Hosting

Upload the folder to any static host (GitHub Pages, Netlify, Cloudflare Pages or a plain web
server). `index.html`, `css/`, `js/`, `assets/` and `LICENSE` are the site; `tools/` and `docs/` are
only for development and can be left out. All paths are relative, so it also works from a sub-folder.

A copy hosted by anyone else, or a service that runs CamoMesh for others, must be noncommercial (no
ads, affiliate links, fees or sales) and must show the credit "CamoMesh by Aaron Heysse" where its
users can see it. A hosted copy must also include `LICENSE`.

## Patterns, names and trademarks

Every pattern is an original procedural design generated from seeded noise. The pattern names
describe general styles; they are not the names of official, proprietary or trademarked camouflage,
and no existing pattern artwork is used.

Bambu Lab, Bambu Studio, Polymaker, Panchroma, PolyLite, SUNLU, OrcaSlicer and PrusaSlicer are
trademarks of their respective owners and are named only to describe compatibility and colours. CamoMesh is not
affiliated with or endorsed by any of them. Filament colours are the values the makers publish;
colours on a screen are approximate. See [NOTICE.md](NOTICE.md) for the sources.

## Contributing, security and licence

- [CONTRIBUTING.md](CONTRIBUTING.md): how to run and test changes, and the project's rules.
- [SECURITY.md](SECURITY.md): how to report a vulnerability.
- [CHANGELOG.md](CHANGELOG.md): what changed in each version.
- Licence: the PolyForm Noncommercial License 1.0.0 with two additional terms, see [LICENSE](LICENSE).
  Anyone may use CamoMesh to paint models and sell the prints and the painted files, though not to
  run a commercial website, app or service where others paint models with it. Nobody else may sell
  CamoMesh or a changed version of it, or host it with ads or affiliate links, and any copy that
  others can use, directly or through a service, must show the credit "CamoMesh by Aaron Heysse".
  Third-party notices are in [NOTICE.md](NOTICE.md).
