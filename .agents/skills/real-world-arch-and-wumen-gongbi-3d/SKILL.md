---
name: real-world-arch-and-wumen-gongbi-3d
description: >-
  Use when reconstructing or refining real-world buildings, campus gates, roads, or waterways in 3D,
  or when upgrading WebGL2/Three.js Chinese ink-and-watercolor (吴门画派工笔兼写意) trees, foliage,
  roofs, or stone courtyards that look sketch-like, coarse, disproportioned, or muddied by outlines.
---

# Real-World Architectural Ground-Truthing & Wu School Gongbi 3D Craft

## Part 1: Real-World Architecture & Urban Proportion Ground-Truthing

Never model real-world buildings, gates, or streets from memory, single text summaries, raw OSM polylines alone, or **unbuilt architectural competition renderings (`设计方案效果图`)**.

### Mandatory 4-Step Verification Before Modeling
1. **Axis & Cardinal Sanity Check**:
   - Explicitly write down the world-axis mapping (`-X = West`, `+X = East`, `-Z = North`, `+Z = South`) and verify every directional user reference ("西侧", "东门", "南岸") against signed coordinates before editing geometry.
2. **Distinguish Built Reality from Unbuilt Renderings**:
   - Architectural firm articles (ArchDaily, Gooood, Sohu design posts) frequently mix **unbuilt competition schemes** (e.g., wood-slat cages, detached pavilions) with built reality.
   - Only accept structural layouts corroborated by **post-construction satellite orthophotos**, **recent Street View panoramas**, and **current 2D/3D map footprints**.
3. **Georeferenced Metric Ruler Overlay for Streets & Waterways**:
   - Raw OSM bank/road polylines often have 2–5m registration drift that inverts road-to-river proportions.
   - Project world coordinates onto a Zoom-19 satellite orthophoto (e.g., Esri World Imagery) and draw **perpendicular cross-section rulers with `2m` ticks** across the corridor. Measure exact sub-meter widths of sidewalks, bike lanes, medians, motorized lanes, embankments, and water before coding.
   - Share **one identical mathematical centerline/offset function** across offline `.glb` binary patchers, runtime 3D procedural meshes, water shaders, and 2D minimaps.
4. **Check Context Mesh Collisions & Gaps**:
   - Inspect surrounding context `.glb` primitives along the corridor boundary so legacy axis-aligned placeholder boxes neither poke into new sidewalks nor leave empty ground-plane gaps where streetfront buildings belong.

---

## Part 2: Wu School (`吴门工笔兼青绿浅绛`) WebGL2 Refinement

### 1. Eliminating "Pencil Sketch" & Muddy Grey Foliage Halos
- **Architectural Lines (`阳淡阴浓 · 枯笔飞白`)**: Modulate screen-space contour weight by luminance (deeper in shaded eaves, lighter/broken on sunlit walls, suppressed on flat upward-facing ground `worldUp > 0.85` to avoid CAD grid lines).
- **Never Outline Leaves with Screen-Space Depth Sobel**:
  - Screen-space depth/normal kernels (`1–2px`) fuse overlapping leaves into coarse blobs with muddy grey staircase halos, and neighbor-bleed AA drags dark background colors into bright leaf rims.
  - **Hard Gate**: Output `inkAffinity >= 0.70` on **woody twigs** (`焦墨鹿角细枝`), but set `inkAffinity <= 0.015` (strictly below the post-pass `smoothstep` lower edge) on **leaf blades**, and gate post-pass dark-neighbor silhouette bleed by `smoothstep(0.025, 0.14, alpha)`.
  - **Analytical UV-Space `fwidth()` Gongbi `夹叶` Outlining**: Draw `1px` sub-pixel antialiased leaf margins, central cleft folds, and dichotomous/midrib veins directly inside the botanical fragment shader using `fwidth(vLeafUv)` in warm mineral ink (`赭墨` for autumn gold leaves, `花青墨` for green leaves), with Nyquist frequency clamping (`fwidth(theta)`) and distance fade (`20m -> 46m`) so macro views are razor-sharp and far views never shimmer.

### 2. 4-Order Branch-Locked `鹿角枝` & 3D Rosette Foliage
- **No Blunt Truncated Cylinder Poles**: Build curved, tapering 4-order branch hierarchies (`buttressed S-curved trunk → primary boughs → forked secondary branches → 8mm tertiary twigs`) using parallel-transport frames (`CatmullRomCurve3`). Never run a straight vertical cylinder pole to the top of the crown.
- **100% Branch-Locked Foliage Anchors**: Record 3D `(pos, tangent, shellDepth)` anchors along Order-2 and Order-3 twigs during skeleton generation, and spawn leaf clusters directly on those anchors so **zero naked branch spikes poke above the crown** and **zero leaf clusters float in mid-air**.
- **3D Spherical Short-Shoot Rosettes (No Horizontal Banana Strips)**: Keep individual leaves near true botanical scale (`8–13 cm` for ginkgo fans with petioles and `30%+` central V-clefts), radiating from short-shoot hubs across full 3D pitch (`-40°..+45°`), `360°` yaw, and `±42°` roll so leaves show crisp open silhouettes from oblique handscroll angles.

### 3. Courtyard-Scale (`15m–48m`) Micro-Detail Continuity
- Do not cut off POM relief and micro-normals at `15m` (typical courtyard camera distance is `16–35m`, which otherwise turns roofs and paving into flat plastic).
- Extend POM/micro-normal fades to `34–48m`, and add UV-free world-space analytical **Suzhou clay roof-tile ribbing (`界画小青瓦瓦垄`, projected along `vec2(-worldN.z, worldN.x)`)** and **running-bond ashlar flagstone coursing (`金山石错缝条石`)**, guarded by `fwidth()` Nyquist attenuation.

### 4. Visual Pixel Verification Gate
- After `tsc`, builds, and invariant tests pass, capture live WebGL2 renders across **macro/tree close-up (`24×`)**, **courtyard (`7–16×`)**, **corridor bird's-eye (`1.9×`)**, and **2D map**, and inspect every PNG directly via `read_file` before claiming completion.
