# Changelog

All notable changes are listed here. Versions follow [Semantic Versioning](https://semver.org/).

## [1.1.0] - 2026-12-10

### Added
- **Height reference for every antenna: above ground (AGL) or above mean sea level (MSL).** An MSL emitter holds its altitude as it moves, like a UAS, and its height above the ground follows the terrain.
  - The editor shows ground elevation, AGL and MSL (in metres and feet), and switching the reference keeps the same physical height.
  - Altitudes below the ground are flagged in the editor and the emitter list.
- **Airborne receivers:** set the target receiver to an MSL altitude to map coverage to aircraft. Where the ground is higher than the aircraft, no coverage is shown.
- **UAS templates:** UAS relay, UAS jammer and ENY UAS datalink, placed at a height above the ground and then held at that MSL altitude.
- **Heights everywhere:** honored in coverage, link status, jamming, signature, DF coverage, lines of bearing, mesh links, the path profile (heights above ground at both ends), 3D pins, KMZ and slides.
- **Live altitude:** the relay passes altitude from Lattice (`altitudeAglMeters`, or `altitudeHaeMeters` used as MSL) and from `POST /update` (`altAglM` or `altMslM`).
- Engine tests for MSL paths, below-terrain handling and airborne-receiver coverage.

## [1.0.0] - 2026-12-10

First public release.

### Terrain
- DTED 0/1/2 and SRTM `.hgt` loading by file or folder, placed from the file headers.
- Mixed levels: DTED2 is used wherever it exists, whatever the load order, and its voids are filled from DTED1.
- Warnings that name missing tiles, and a built-in synthetic demo terrain.

### Emitters and propagation
- Emitter editor with roles (Comms, Jammer, Sensor, ENY), templates, MGRS or lat/lon entry, omni or sector antennas, and coverage radius from 1 to 150 km with a drag handle.
- Free-space loss plus ITU-R P.526 knife-edge diffraction (Deygout or Bullington), k-factor and clutter loss, computed in parallel Web Workers.

### Views
- Received signal (red = weak, green = strong), link status, line of sight and jamming effect (J/S with jammer bandwidth and per-link band checks).
- Signature/EMCON view of where an enemy receiver can hear friendly emitters.
- DF coverage showing how many teams can hold an emitter at each point, and the expected LOB, cut or fix quality.
- Lines of bearing from DF teams to ENY emitters: LOB, cut (2) or fix (3+), with a 95% error ellipse, MGRS grid and parallel-LOB warning. Reported bearings can be entered by hand.
- Mesh networks: pairwise link margins over terrain and against friendly and ENY jammers. Shows whether the net is connected or split, hop count, single points of failure and critical links.
- Docked path profile between the last two emitters placed, or any pair, with Fresnel zone and link budget.
- WebGL 3D view with preset views, orbit and relief control.
- Basemaps: offline shaded relief, Esri imagery and topo, Google Map Tiles (with your API key) or a custom tile server.

### Outputs
- KMZ with coverage overlays, legend, emitters, rings, LOBs, fixes and mesh links.
- 1920×1080 briefing slides with classification banners, caveats and DTG.
- Plan save and load (JSON).

### Live feed (optional)
- `ridgeline_relay.py`: streams Anduril Lattice entities, or JSON posted to `/update`, to the map. Uses the Python standard library only, binds to localhost by default and reads the token from the environment.
