# Ridgeline user guide

RF coverage and EW planning over real terrain, built for briefing.

Ridgeline is a single web page, `Ridgeline.html` (download it from the repository's Releases page), that runs completely offline in Edge or Chrome. You don't need to install anything, and nothing leaves the computer unless you choose an online map background or start the optional live relay. It loads DTED, models your emitters over the terrain, and produces heatmaps, 3D views, KMZ files and 1920×1080 briefing slides.

---

## Quick start

1. Open `Ridgeline.html` in Edge or Chrome.
2. **Load terrain.** Drop DTED files or a whole DTED folder onto the window, or use **Choose files** or **Choose folder**. No DTED on hand? Use **Try demo terrain**, which is synthetic, not real ground.
3. **Add emitters.** Pick a template, click **Add**, then click the map.
4. **Compute.** Click **Compute coverage**.
5. **Choose a view.** Under **Display**, use **Show** to pick what the map shows (see [Views](#views)).
6. **Export.** Use **Export KMZ** or **Briefing slide (PNG)**.

---

## Terrain

| Source | Where | Notes |
|---|---|---|
| NGA DTED 0/1/2 | GRiD (grid.nga.mil) on NIPR with CAC, Map of the World, the DLA Map Catalog (FedMall), or your brigade geospatial engineers | Authoritative. Choose DTED as the export format. |
| SRTM 1″ (DTED format) | USGS EarthExplorer, free account | 30 m, collected in 2000. Choose the DTED format, not BIL or GeoTIFF. |
| SRTM `.hgt` | Various | The file name must look like `N38W105.hgt`. |

- **Loading:** load as many tiles as you like. Tiles are placed from their DTED headers, so file and folder names don't matter.
- **Mixed levels:** where DTED2 and DTED1 cover the same 1° square, the finer DTED2 is used whatever order you load them in. Voids in the DTED2 are filled from the DTED1, which stays on standby. Click **×** next to a tile to remove it.
- **Missing tiles:** if an emitter's radius runs past the loaded terrain, the editor and the Compute button warn you and name the missing tiles. Areas with no tile are treated as flat ground at sea level.

---

## Emitters and roles

Each emitter has a **Role**, set in the emitter editor:

| Role | Symbol | What it is | Used by |
|---|---|---|---|
| **Comms** | Colored circle with radiating arcs | A friendly transmitter, optionally a mesh node | Signal, Link status, Signature, Jamming (as the friendly link), Mesh |
| **Jammer** | Same marker; the list labels it as a jammer | A friendly jammer with a center frequency and jamming bandwidth | Signal, Jamming effect, Signature |
| **Sensor** | Colored square | A DF or intercept team. It doesn't transmit. | DF coverage, Lines of bearing |
| **ENY** | Red diamond | An enemy emitter. Give it a jamming band to make it an ENY jammer. | Lines of bearing, Mesh (as a jammer) |

**Templates** give you a starting point. All values are notional, so replace them with your equipment's real figures:
- VHF manpack (50 MHz, 5 W) and VHF vehicle (50 MHz, 50 W)
- UHF line-of-sight radio (300 MHz, 10 W)
- L-band MANET (1350 MHz, 5 W), already in mesh network "MANET 1"
- Elevated relay (2.4 GHz, 1 W, 120 m mast)
- Directional sector (400 MHz, 100 W, 12 dBi)
- Jammer, directional (400 MHz, 100 W, 12 dBi, 20 MHz bandwidth)
- DF / intercept team (30–88 MHz search band, ±3°, −115 dBm, 6 m mast, 40 km range)
- ENY emitter (46.5 MHz, 5 W, 2 m)
- ENY jammer (VHF barrage, 50 MHz center, 40 MHz band, 50 W)
- UAS relay at fixed altitude (2.4 GHz, 1 W, placed 150 m above the ground)
- UAS jammer at fixed altitude (VHF, 10 W, 20 MHz band, placed 300 m above the ground)
- ENY UAS datalink (2.4 GHz, 1 W, placed 120 m above the ground)
- Blank

**Editor fields**
- **Location:** an MGRS grid (`13S EC 12345 67890`) or `lat, lon`. Or click **Pick on map**, or drag the emitter on the map.
- **Transmitter:** frequency, power (W), antenna gain (dBi), antenna height or altitude (see [Antenna heights and UAS](#antenna-heights-and-uas)), line loss, other losses, and an omni or directional pattern (azimuth, beamwidth, front-to-back). The editor shows the transmit power and EIRP in dBm.
- **Mesh network** (Comms only): a name such as `MANET 1`. Nodes with the same name try to link with each other. Leave it blank if the emitter isn't in a mesh.
- **Jammer:** jamming bandwidth. The editor shows which friendly radios fall inside the band and which are off frequency.
- **ENY:** "Jams a band of" (MHz). Set it above 0 to make the ENY emitter a jammer for the mesh analysis.
- **Sensor:** search band (from/to MHz), bearing accuracy (° RMS), sensitivity, antenna gain, antenna height or altitude and line loss. A sensor at an MSL altitude is an airborne DF or intercept payload.
- **Target receiver** (Comms and Jammer only): the receiver at the other end, with its height (AGL or MSL), gain, line loss and sensitivity. For a jammer, this is the receiver being attacked.
- **Coverage radius** (or **Intercept range** for sensors):
  - Use the slider (up to 300 km), type any value up to 1000 km, or drag the amber handle on the ring around the selected emitter.
  - **Use this radius for all emitters** copies it to every emitter.
  - The editor shows the flat-ground radio horizon for your antenna heights.
- **Duplicate** and **Delete** buttons are at the bottom of the editor. Each emitter's checkbox in the list includes or excludes it.

**Save plan** and **Open plan** store emitters, settings and reported bearings as JSON; terrain isn't included. Ridgeline also saves the current plan in the browser automatically.

---

## Antenna heights and UAS

Every antenna height has a **Height reference**:

| Reference | Means | Use it for |
|---|---|---|
| **Above ground (AGL)** | Height above the ground directly under the antenna | Masts, vehicles, manpacks, tethered aerostats |
| **Above sea level (MSL)** | A fixed altitude | UAS and aircraft holding an altitude |

**How MSL works**
- **The altitude stays fixed as you move the emitter**, so its height above the ground changes with the terrain under it, as it would for a UAS.
- **The editor shows both numbers:** the ground elevation at the emitter, and the antenna height in m AGL and m MSL, with feet for airspace coordination.
- **Switching the reference keeps the same physical height.** For example, 150 m AGL over 2,281 m ground becomes 2,431 m MSL.
- **Below-ground warning:** an MSL altitude below the ground at the emitter is shown in red in the editor and marked "(below ground)" in the list. The model puts it on the ground until you raise it.

**UAS templates** (UAS relay, UAS jammer, ENY UAS datalink) are placed a set height above the ground where you drop them, then hold that MSL altitude. If no terrain is loaded yet, they convert when you load it.

**Airborne receivers**
- Set the **Target receiver** height reference to **MSL** to map coverage to aircraft flying at one altitude everywhere. For example: where can the ground station reach a UAS at 2,600 m MSL?
- Where the ground is higher than that altitude, the aircraft would be inside the terrain, so no coverage is shown there.

**Everywhere heights are used:** coverage, link status, jamming, signature, DF coverage, lines of bearing, mesh links, the path profile (which shows both ends' heights above the ground), 3D pins, KMZ descriptions and slides.

**Limits**
- **Vertical antenna patterns aren't modeled.** A UAS antenna's gain toward the ground, and nulls under the aircraft, aren't included.
- **No flight paths:** the altitude is fixed for each emitter.
- **Live feed:** Lattice reports height above the WGS84 ellipsoid (HAE), not MSL, and uses it as MSL. The two differ by the local geoid height, which is tens of metres (about −17 m in Colorado). Where Lattice also reports height above ground, Ridgeline uses that instead.

---

## Computing

- **Compute coverage** calculates every Comms and Jammer emitter on all CPU cores.
- **Signature** and **DF coverage** have their own Compute buttons (see below), because they model a different receiver.
- **Grid resolution: Auto** scales with radius, about 1000 × 1000 points per emitter: 40 m at a 20 km radius, 200 m at 100 km. Choose a fixed resolution for more detail.
- **Propagation model:** Deygout (conservative, the default), Bullington (optimistic) or free space only.
- **Settings:** the k-factor (default 4/3) and a foliage or clutter loss in dB/km.
- **Out-of-date warnings:** after you change inputs, each view tells you when its results are out of date.

---

## Views

Choose these in **Display**, under **Show**. Every view works in 2D, in 3D, on slides and in the KMZ.

| View | Answers | Categories (defaults, all adjustable) |
|---|---|---|
| **Signal strength** | How strong is the signal here? | Red (weak) to green (strong) in dBm, with contours and a bold line at the receiver threshold |
| **Link status** | Where will our link work? | Reliable (margin of 10 dB or more), Degraded (3–10 dB), Disrupted (0–3 dB), Denied (below sensitivity) |
| **Jamming effect** | Where does our jammer break the target link? | Denied (J/S of +10 dB or more), Disrupted (0 to +10 dB), Unaffected, No friendly link |
| **Signature** | Where could the enemy hear us? | Likely detected (+10 dB or more over enemy sensitivity), Possibly detected (0 to +10 dB), Hidden |
| **DF coverage** | Where could our teams find an ENY emitter? | Fix (3+ LOBs), Cut (2 LOBs), LOBs too parallel (crossing under 30°), LOB only, Not heard |
| **Line of sight** | Is there clear line of sight to the emitter? | Line of sight or masked by terrain |
| **Strongest emitter** | Which of our emitters is strongest here? | One color per emitter |

**Signal strength and Link status:** choose one emitter or all of them combined. Jammers appear in Signal strength but are left out of Link status.

**Jamming effect**
- Set an emitter's Role to **Jammer**, compute coverage, then choose the jammer (or all jammers combined) and the friendly link being attacked.
- **Measure against our friendly signal:** J/S at the target receiver, shown only where a friendly link exists. This answers "which links break?"
- **Measure against receiver sensitivity (jammer footprint):** the jammer's power over the target receiver's sensitivity. This is the worst case, a friendly receiver at the edge of its range, and answers "how far out does the jammer reach?"
- **Frequency:** a jammer only affects friendly links inside its jamming bandwidth. Off-frequency jammers are reported as having no effect.

**Signature (EMCON)**
- **Setup:** set the assumed enemy receiver (sensitivity −115 dBm, antenna height 10 m, gain 0 dBi) and how far out to look (40 km). Then click **Compute signature**. It doesn't need a coverage run first.
- **Instant vs. rerun:** changing the sensitivity, gain or threshold updates instantly. Changing the height or distance needs a new run.
- **Readout:** the cursor shows what the enemy would receive at that spot and which of your emitters is loudest there.
- **Use it to** pick CP and retrans sites that terrain masks, and to show the effect of lowering power or mast height.

**DF coverage**
- **Setup:** add teams with Role **Sensor**. Set the assumed ENY emitter's frequency, power, antenna height and gain, then click **Compute DF coverage**.
- **Which teams count:** only teams whose search band includes the ENY frequency.
- **LOB rule:** a team gets a LOB when the signal is at least 3 dB over its sensitivity.
- **Readout:** the cursor shows which teams get a LOB and the best crossing angle.
- **Use it to** site teams for cut and fix coverage over your named areas of interest (NAIs).

**Display controls**
- Scale minimum and maximum, contours, color bands, smoothing, overlay opacity, terrain relief, MGRS grid and labels.
- **Fit to data** sets the signal scale automatically.

---

## Lines of bearing

These update live as you move things; there's no Compute button.

**Setup:** place one or more **ENY** emitters and two or more **Sensor** teams. For each ENY emitter, Ridgeline checks every team:
1. Is the ENY frequency inside the team's search band?
2. Is the ENY within the team's intercept range?
3. After terrain, is the signal at least the LOB margin over the team's sensitivity?

**On the map**
- **Teams that pass** get a line of bearing with a shaded wedge showing their bearing accuracy.
- **Teams that fail** get a faint dashed line labeled *off band*, *out of range*, *masked* or *weak*, with the margin in dB.
- **2 LOBs = CUT, 3 or more = FIX.** Each is drawn as a red **95% error ellipse** with its MGRS grid and size. The fix is a weighted least-squares solution using each team's accuracy and distance.
- **LOBs too parallel:** flagged in yellow when the best crossing angle is under the minimum (30° by default).
- **Results card:** the **Lines of bearing** card on the map lists each ENY result and each team's bearing and margin. Its **Show** and **Misses** toggles control the map drawing.

**Reported bearings:** open **Reported bearings** in the card and type the bearings your teams call in (degrees true).
- Ridgeline draws them in amber and computes the reported cut or fix, its grid and its 95% ellipse.
- It warns you if the bearings don't cross in front of the teams, which usually means a bad bearing.

**Why parallel LOBs are bad:** a bearing error moves the crossing point along the lines by roughly 1 ÷ sin(crossing angle). With ±3° at 10 km:

| Crossing angle | Length of the uncertainty area |
|---|---|
| 90° | about 1 km |
| 30° | about 2 km |
| 15° | about 4 km |
| 5° | about 12 km |

Spread your teams so they view the NAIs from different directions: about 90° apart for two teams, about 120° apart for three.

---

## Mesh networks

These update live as you move things; there's no Compute button.

**Setup:** give two or more Comms emitters the same **Mesh network** name (for example `MANET 1`). Every pair of nodes in the net is checked over the terrain in **both directions**, using each radio's power, antenna gain and height, line loss and sensitivity. A link needs both directions to work, so its margin is the weaker of the two.

**Link status**

| Status | Meaning | On the map |
|---|---|---|
| **Reliable** | Margin of 10 dB or more | Thick green line |
| **Up** | Margin from the "counts as up" value (default 3 dB) to 10 dB | Yellow line with its margin |
| **Marginal** | Margin from 0 to 3 dB. Not counted as up; expect drops. | Orange dashed line |
| **Down** | Below sensitivity, masked by terrain, or a different frequency | Red dashed line |
| **Jammed** | A jammer on the link frequency reaches J/S of 0 dB or more at either node | Purple dashed line |

**Mesh networks card**
- **CONNECTED** or **SPLIT INTO n**, with each group's nodes listed when the net splits.
- Links up out of the total, and the **maximum hop count** across the net.
- The **weakest link that is still up**.
- **Single points of failure:** nodes whose loss would split the mesh. They get an orange ring on the map.
- **Critical links:** links whose loss would split the mesh. They get a white halo.
- The number of jammed links, and a warning if nodes in one net are on different frequencies.

**Jamming the mesh**
- Friendly jammers and **ENY emitters with a jamming band** (try the ENY jammer template) are both checked.
- A link is jammed when the jammer is on its frequency, the node is within the jammer's radius, and J/S at either node meets the Jamming effect "Disrupted" threshold (0 dB by default).
- Drag the jammer to see where it would split your net.

**Using it**
- **Click any link** on the map to open its path profile.
- **Card toggles:** Show, Broken, and the "counts as up" margin.
- **Exports:** links appear in 2D, in 3D (strung between mast tops), on slides (with a mesh summary for each net) and in the KMZ (as colored lines with margins and reasons).
- **Limits:** the check is RF only. It doesn't model routing protocols, capacity, latency or how many hops a waveform can relay. Pairs farther apart than both nodes' coverage radius aren't checked.

---

## Path profile

The path profile is docked below the map.
- **Automatic pairs:** when you place an emitter, the panel shows the path from the emitter placed before it to the new one.
- **Any pair:** use **From**, **To** and **Swap** to look at any two emitters, in either direction.
- **Any point:** use the **Path profile** tool (`R`) and click anywhere on the map.
- **What it shows:**
  - Terrain with earth curvature, the line-of-sight ray and the first Fresnel zone.
  - The worst obstruction.
  - The losses: free space, terrain and clutter.
  - The received level and margin.
- **Far end:** the far end uses that emitter's own antenna height, gain and sensitivity. The panel warns you when the two emitters are on different frequencies.
- **Sensors:** a profile between a sensor and a transmitter shows the level at the sensor and whether a LOB is possible.
- **Collapsing:** click **Path profile** to collapse the panel.

---

## Map, background and 3D

**Background** (under Display):
- **Shaded relief from DTED:** the default, and it works offline.
- **Esri satellite or topographic:** online, no key needed.
- **Google satellite:** online, and needs your own Google Maps Platform key with the Map Tiles API enabled. Google imagery shows on screen and in 3D but is left out of exported slides, per Google's terms.
- **Your own tile server:** any XYZ or WMTS address containing `{z}`, `{x}` and `{y}`. The server must allow cross-origin use.

Terrain shading is blended over all imagery. KMZ files never include the background, because Google Earth supplies its own.

**3D** (the **3D** button or the `3` key):
- **Controls:** drag to rotate and tilt, right-drag or Shift-drag to pan, scroll to zoom.
- **Presets:** Overhead, Oblique, Low angle and Behind emitter. **Orbit** rotates the view slowly; **Relief** sets vertical exaggeration.
- **Layers:** coverage, contours, the MGRS grid, LOBs and ellipses are draped on the terrain. Emitters are shown as masts.
- **Editing:** edit emitters in 2D.

**Layout:** hide the left panel with the arrow at its top-right, or press `[`. Ridgeline remembers the setting.

---

## Briefing products

**Briefing slide (PNG, 1920×1080)** captures the current 2D or 3D view. It includes:
- classification banners, title, unit and DTG
- the legend, a north arrow, a scale bar and the MGRS grid
- the emitter table (ENY results listed first)
- km² per status for the category views
- the method and assumption notes

Set the title, unit, classification and caveats under **Export**.

**KMZ** opens in Google Earth and other KMZ viewers. It includes:
- the current view as the visible layer
- a layer per emitter, plus best-emitter and line-of-sight layers
- emitter, sensor and ENY placemarks with full parameters
- radius rings (hidden by default)
- LOB lines and ellipse polygons you can click for details
- an on-screen legend

KMZ export works with LOBs alone, with no coverage run.

---

## Keyboard shortcuts

| Key | Action |
|---|---|
| `P` or `Esc` | Pan and select |
| `E` | Place the selected (or a new) emitter |
| `R` | Path profile to a clicked point |
| `F` | Zoom to fit |
| `3` | Toggle 2D and 3D |
| `[` | Hide or show the left panel |
| `Delete` | Delete the selected emitter |

---

## Model and limits

**Propagation:** free-space loss plus terrain diffraction along a terrain profile sampled for every grid point (ITU-R P.526 knife-edge).
- **Deygout** (default) uses up to three edges and gives smaller, conservative coverage.
- **Bullington** uses one equivalent edge and gives larger, optimistic coverage.
- Earth curvature is handled through the k-factor, plus an optional clutter loss in dB/km.

**Not modeled:** buildings, detailed vegetation, interference other than modeled jammers, HF skywave (NVIS), ducting, and vertical antenna patterns. Airborne emitters and receivers can use a fixed MSL altitude (see [Antenna heights and UAS](#antenna-heights-and-uas)).

**EW cautions**
- **Signature:** the conservative (Deygout) model makes your signature look *smaller*. For "where can the enemy hear us" products, consider Bullington.
- **Jamming:** the J/S thresholds depend on the waveform. Frequency hopping, spread spectrum and burst transmissions aren't modeled. Set the thresholds from your EW references.
- **DF:** each team is assumed to be listening on its band when the ENY transmits. Revisit rate and transmit duration aren't modeled.
- **Error ellipses:** they assume random bearing error. Site errors, multipath and systematic bias can put the true position outside the ellipse.
- **Threat and equipment values drive the results.** Use authoritative figures from your S2, EW and equipment references.

---

## Optional live feed (Anduril Lattice)

The live feed isn't needed for anything above. `ridgeline_relay.py` (in the release download, or `relay/` in the repository) uses only the Python 3.8+ standard library. Keep it in the same folder as `Ridgeline.html`, or pass `--app PATH`.

```
# Demo with simulated emitters
python ridgeline_relay.py --simulate

# Lattice. The token comes from the environment, never the command line.
set LATTICE_TOKEN=<token>                 (PowerShell: $env:LATTICE_TOKEN="<token>")
set LATTICE_SANDBOX_TOKEN=<token>         (sandbox environments only)
python ridgeline_relay.py --lattice-url https://<your-lattice-host> --templates TEMPLATE_SIGNAL_OF_INTEREST
```

In Ridgeline, open **Live feed**, enter `http://localhost:8765` and click **Connect**.

- **Data:** the relay streams entities from Lattice `POST /api/v1/entities/stream`, reading position, altitude, name, disposition, ontology and the `signal` component. Altitude comes from `altitudeAglMeters` if present, otherwise `altitudeHaeMeters`, used as MSL.
- **Filters:** `--templates`, `--dispositions`, `--require-signal`, `--name-contains`.
- **TLS:** `--ca-file` for DoD certificates.
- **Other viewers:** start the relay with `--host 0.0.0.0 --key <phrase>`. Viewers open `http://<host>:8765/?key=<phrase>`.
- **Other systems** can post positions:
  `POST /update {"uid":"r1","name":"Retrans 1","lat":38.7,"lon":-104.8,"freqMHz":52.5}`
  Add `"altAglM": 10` (above ground) or `"altMslM": 2600` (fixed altitude, such as a UAS) to set the antenna height.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| Coverage looks wrong near the edge of the area | DTED tiles are missing. Check the warning in the emitter editor and load the named tiles. |
| A computation is very slow | Your browser policy may block background processing. Ridgeline falls back to a single thread. Use a coarser grid or smaller radius. |
| Imagery doesn't load | The network blocks the tile server, or the server doesn't allow cross-origin use. Shaded relief still works. |
| A jammer has no effect | Check its center frequency and jamming bandwidth against the friendly radios (the editor lists any off-frequency radios), and its radius. |
| A mesh link shows Down but should work | Check that both nodes have the same mesh name and frequency, that their radius covers the distance, and the reason in the KMZ or link label. Raise masts or add a relay node. |
| A team gets no LOB | Check the card: off band, out of range, masked or weak. Adjust the search band, mast height or position. |
| "3D needs WebGL" | WebGL is turned off by browser policy. 2D still works. |

---

## Files

A release download contains:

```
Ridgeline.html            the app (everything in one offline file)
ridgeline_relay.py        optional live relay
Ridgeline_User_Guide.docx this guide as a Word document
```

The repository layout is described in the main [README](../README.md#repository-layout).
