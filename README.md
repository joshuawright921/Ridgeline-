# Ridgeline

**RF coverage and electronic warfare planning over real terrain, in one offline web page.**

Ridgeline loads DTED elevation data, models your radios, jammers and direction-finding teams over the terrain, and turns the results into heatmaps, 3D views, KMZ files and briefing slides. It's a single HTML file that runs in Edge or Chrome without an install, a server or a network connection.

![Communications coverage briefing slide](docs/images/signal_slide.png)

[![CI](https://github.com/joshuawright921/Ridgeline-/actions/workflows/ci.yml/badge.svg)](https://github.com/joshuawright921/Ridgeline-/actions/workflows/ci.yml)

---

## What it does

| | |
|---|---|
| **Terrain** | Reads DTED 0/1/2 and SRTM `.hgt`. Mixes levels: DTED2 wins where it exists, and its voids are filled from DTED1. A synthetic demo terrain is built in. |
| **Emitters** | Power, frequency, antenna gain and pattern (omni or sector), line loss, receiver sensitivity and coverage radius from 1 to 150 km. Starter templates for common radio classes, jammers, DF teams, enemy emitters and UAS. |
| **UAS and aircraft** | Antenna heights above ground (AGL) or at a fixed altitude above sea level (MSL), so a UAS relay, jammer or enemy drone holds its altitude as the terrain changes under it. Map coverage to receivers flying at an altitude, too. |
| **Propagation** | Free-space loss plus terrain diffraction (ITU-R P.526 knife-edge), using Deygout (conservative) or Bullington (optimistic), with earth curvature and optional clutter loss. Runs in parallel in the browser. |
| **Views** | Received signal (red = weak, green = strong), link status against each receiver's threshold, line of sight, jamming effect (J/S), signature/EMCON (where the enemy can hear you) and DF coverage. |
| **Lines of bearing** | Predicts which DF teams can hold an enemy emitter, then draws the LOB, cut or fix with a 95% error ellipse and MGRS grid. Bearings your teams report can be entered by hand. |
| **Mesh networks** | Checks every pair of nodes in a mesh over the terrain and against jammers. It reports whether the net stays connected, the groups it splits into, hop count, single points of failure and critical links. |
| **Path profile** | A docked terrain profile between any two emitters, with Fresnel zone, obstruction and a link budget. |
| **3D** | WebGL terrain with tilt, orbit and preset views. |
| **Outputs** | KMZ for Google Earth and other KMZ viewers, and 1920×1080 PNG briefing slides with classification banners and a DTG. |
| **Live feed (optional)** | A small Python relay streams entities from Anduril Lattice, or from anything that can post JSON, onto the map. |

<p>
<img src="docs/images/view_3d.png" width="49%" alt="3D view with path profile">
<img src="docs/images/mesh.png" width="49%" alt="Mesh network analysis">
<img src="docs/images/lob_fix_slide.png" width="49%" alt="Lines of bearing fix slide">
<img src="docs/images/jamming.png" width="49%" alt="Jamming effect view">
</p>

---

## Get started

1. Download `Ridgeline.html` from [Releases](../../releases/latest).
2. Open it in Edge or Chrome.
3. Load DTED, or click **Try demo terrain**.
4. Add emitters from a template, click the map to place them, and click **Compute coverage**.

The [user guide](docs/USER_GUIDE.md) covers every view and setting. It's also available as a Word document in each release.

### Terrain data

Ridgeline doesn't include any elevation data. Load your own:

- **NGA DTED** comes from NGA (GRiD), Map of the World, the DLA Map Catalog or your geospatial engineers. It's distributed to DoD, DoD contractors and U.S. government agencies, so **don't commit it to this repository**.
- **SRTM 1″** in DTED format comes from USGS EarthExplorer and is public.

---

## Before you use it operationally

- **Approval:** new software on a government network, even a single HTML file, needs approval from your S6 or cyber authority.
- **Data handling:** real frequencies, net assignments, emitter locations and threat parameters are likely CUI or classified. Enter them only on a system approved for that data, and never in an issue, pull request or commit to this repository. See [SECURITY.md](SECURITY.md).
- **Accuracy:** outputs are planning estimates. Buildings, detailed vegetation, frequency hopping, HF skywave and vertical antenna patterns aren't modeled. See [Model and limits](docs/USER_GUIDE.md#model-and-limits).
- **Marking:** you are responsible for the classification marking on exported products.

---

## Build from source

The app is plain JavaScript with no dependencies and no build tools beyond Python.

```
python build.py               # writes dist/Ridgeline.html
python test/make_fixtures.py  # writes synthetic DTED test tiles (about 32 MB, not committed)
node test/run_tests.js        # engine tests
```

You need Python 3.8+ and Node 18+ (Node is only for the tests). To rebuild the Word user guide: `npm install`, then `npm run guide`.

### Repository layout

```
src/
  index.html        layout and styles
  engine.js         DTED/HGT parsing, geodesy, MGRS, propagation, LOB fix,
                    mesh graph analysis, rendering helpers, KML/KMZ writer
  app.js            interface, views, exports
  view3d.js         WebGL 3D view
build.py            inlines src/ into one offline file, dist/Ridgeline.html
relay/
  ridgeline_relay.py   optional live relay (Python standard library only)
test/
  run_tests.js      engine tests
  make_fixtures.py  synthetic DTED generator
  mg.json           MGRS reference points
tools/
  build_doc.js      Markdown to Word converter for the user guide
docs/
  USER_GUIDE.md     full user guide
  images/           screenshots (synthetic terrain and notional emitters)
```

---

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first. The most important rule is the same as above: **no real unit data, frequencies, locations, threat parameters or DTED** anywhere in this repository.

---

## Disclaimer

Ridgeline is not an official product of the U.S. Army or the Department of Defense, and its availability here doesn't imply endorsement. Anduril and Lattice are trademarks of Anduril Industries. Google Earth is a trademark of Google LLC. This project isn't affiliated with either company. Basemap imagery is subject to each provider's terms.

## License

See [LICENSE.md](LICENSE.md).
