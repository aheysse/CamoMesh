# Contributing

Thanks for helping. CamoMesh is a static site with no build step and no packages.

## Run and test

```sh
node tools/serve.mjs      # http://127.0.0.1:8765/
npm test                  # the self-test (Node 18+)
```

Please run the self-test before sending a change, and try the change in a browser. If you change the
paint encoding, also slice an exported file and compare it with `tools/gcodecheck.mjs`.

## Rules of the project

- **No network access.** The page must never send the user's model or settings anywhere. Keep the
  Content Security Policy in `index.html` as strict as it is (`connect-src 'none'`), and do not add
  analytics, CDNs, web fonts or remote resources.
- **No dependencies.** Plain ES modules only; no npm packages and no build step.
- **Original patterns only.** Do not add or imitate official, proprietary or trademarked
  camouflage patterns, their artwork or their names.
- **Real colour data only.** Filament colours must come from the maker's published values; record
  the source in [NOTICE.md](NOTICE.md).
- **The model's shape is never changed.** Painting adds paint attributes to the triangles. Smooth
  borders only cut the plate faces into more triangles in the same plane (and split the faces next to
  them so the mesh stays closed); the self-test checks that the result is closed, that the plate's area
  is unchanged and that every new corner lies in the triangle it was cut from.
- **Shared jobs paint exactly like one core.** Work given to helper workers goes through
  `js/core/tasks.js`, the same code a single worker runs; the self-test compares the two for every
  pattern. A speed-up must not change the paint (compare against the previous release).
- Styles go in `css/app.css` (the CSP blocks inline style attributes); set styles from script through
  `element.style`.
- Each source file starts with the SPDX licence header used in the others.

## Versions

CamoMesh uses [Semantic Versioning](https://semver.org/). Every change a user can see gets a new
version in the same commit:

- **Patch** (1.1.0 to 1.1.1): a fix that changes no setting or saved result on purpose.
- **Minor** (1.1.x to 1.2.0): a new feature, or a change to how a pattern looks.
- **Major** (1.x to 2.0.0): a change that breaks saved settings files or exported projects.

Set the new version in `js/app.js` (`VERSION`), `index.html` (the header), `package.json` and a new
section of [CHANGELOG.md](CHANGELOG.md) with the date, then tag the commit `vX.Y.Z`.

## Licence

By contributing you agree that your contribution is licensed under this project's licence (see
[LICENSE](LICENSE)), and you give Aaron Heysse permission to use, change and license it under other
terms too, including commercial ones.
