# Changelog

All notable changes to CamoMesh are recorded here. Versions follow [Semantic Versioning](https://semver.org/).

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
