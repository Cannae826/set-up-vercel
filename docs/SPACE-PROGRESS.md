# Space — progress (branch feature/space-terminal; preview only, not merged)

A members-only section of the Terminal, using the same sign-in check as Delta One, Climate and Global Macro. It has its own "Space" sidebar group and its own top bar (Earth Orbit | Solar System). No other module was changed; the only shared edits are two sidebar links in `public/terminal/index.html` and two rewrites in `next.config.mjs`.

## Routes
`/terminal/space` and `/terminal/space/satellites` lead to Earth Orbit; `/terminal/space/solar-system` leads to the Solar System. All are served from `public/space/index.html`.

## Engine
Simba Fund's own renderer is built on **Three.js r160** (MIT), and orbits are propagated with **satellite.js 5.0.0** (MIT, SGP4/SDP4). Both are **self-hosted** in `public/space/vendor/`, taken from their official GitHub sources: Three.js files are copied unmodified, and satellite.js is bundled from its `src/` with esbuild. There is no CDN dependency.

CesiumJS was evaluated: it is heavy (≈70 MB release) and its terrain and buildings need Cesium ion, so it is kept only for 3D Live Earth.

KeepTrack.space (AGPL-3.0) and NASA Eyes were used as references only; no code or assets were copied. Spacekit was not needed.

## Earth Orbit
- **Frames:**
  - SGP4 outputs positions in TEME.
  - These are rotated into Earth-fixed coordinates using GMST (`frames.js`; polar motion is neglected, as is standard for SGP4). Each position is rotated exactly once.
  - The scene uses Earth-fixed axes with 1 unit = 1,000 km and Y up.
  - The Sun and stars are inertial, so they are rotated into the scene with the current GMST.
- **Orbit lines** are built from samples propagated at their own timestamps, from half a revolution back to one revolution ahead:
  - *Inertial*: every sample is rotated by the current GMST, giving a closed orbit that the Earth turns beneath.
  - *Earth-fixed*: each sample is rotated by its own GMST, giving the path over the ground.
  - The ground track is the line of sub-satellite points on the surface, drawn as a separate dashed line.
- **Markers:**
  - All markers are drawn as one point cloud. Physics is chunked (about 2,000 propagations per frame) and kept separate from rendering.
  - Hidden markers are parked inside the Earth, where they are occluded.
  - Picking is in screen space, with a horizon check.
- **Camera:**
  - Five modes: Earth overview, full orbit, follow, close-up and free.
  - Dragging while following keeps follow mode and changes the viewing offset.
  - The camera never goes within 60 km of the surface.
  - A logarithmic depth buffer lets close-ups work without clipping.
- **Data:**
  - CelesTrak GP data (OMM JSON) via `/api/space/[group]`, from these groups: stations, starlink, gps-ops, weather and resource.
  - Each group is cached in memory for up to 2 h and at the CDN, as CelesTrak asks. If a refresh fails, the last good copy is served, marked stale.
  - OMM records are converted to TLE lines (`ommToTle`, with exact round-trip tests) so that satellite.js 5 can initialise SGP4.
  - Element age is shown, with a warning beyond 3 days ("aging") and 14 days ("stale"). There is also a warning when simulation time is more than 7 days from now.
- **Earth imagery:** NASA Blue Marble from GIBS (a static composite, not live). If it fails to load, a plain globe is shown and labelled.

## Solar System
- **Ephemeris:** JPL approximate Keplerian elements (Standish, Table 1, valid 1800–2050), including eccentricity, inclination and element rates. This is *not* a JPL DE ephemeris.
- **Moon:** a low-precision series.
- **Coordinates:** a separate scene and coordinate system (ecliptic J2000 in AU, mapped to scene units).
- **Scale modes:**
  - *Educational*: distances are square-root compressed and sizes exaggerated.
  - *Distance*: 10 units = 1 AU, with sizes still enlarged.
- **Appearance:** Earth uses the Blue Marble texture; other bodies use representative colours.

## Not done
- **3D spacecraft models:** none are loaded. Close-up shows a labelled generic marker.
- **Cloud layer:** not built.
- **Additional moons and spacecraft:** not added.
- **Web Worker propagation:** not needed so far; Starlink is handled by chunked updates.

## Tests
`npm run test:space` covers GMST against the J2000 reference and satellite.js, TEME→ECF, WGS-84 geodetic conversions, the OMM↔TLE round trip, the clock, staleness, ISS altitude and speed via the bundled SGP4, Sun declination, planetary periods and distances, the CelesTrak cache with last-good fallback, routes and the sign-in gate.
