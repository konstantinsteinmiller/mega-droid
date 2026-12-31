# Perf ledger

Every performance change is measured before it is kept. A change that cannot
show a win on the numbers below is reverted, however plausible it sounded.

## Procedure

1. Build the bundle you ship: `npx vite build --outDir <dir>` (or a platform
   mode). Never measure the dev server.
2. Run `node scripts/perf-mission.mjs --dist <dir> --throttle 4 --seconds 20`.
   It plays the first mission with an in-page driver (walk, turn, fire), under
   CDP CPU throttling, and reads the in-page probe (`?perfprobe=1`,
   `src/use/usePerfProbe.ts`). The game loop feeds it: `frameStart`/`frameEnd`,
   plus a `step` (simulation) and a `draw` phase (`src/game/engine/app.ts`).
3. For a candidate change, add a `?perf=<flag>` baseline arm
   (`src/use/perfVariants.ts`) that switches the change OFF, and run the arms
   INTERLEAVED: `--arms base,<flag> --reps 3`. Compare medians. Interleaving
   is not optional on a shared machine: background load drifts during a run,
   and alternating the arms spreads that drift over both.
4. Primary metric: p95 work-per-frame. Guard metric: the RAF interval. A win
   on work that loses on interval is not a win, because it moved cost to the
   GPU.
5. Record the result here, including the losses.

Load-independent numbers (draw calls, triangles) come from the renderer's
`info` in a dev session. They are exact, so they need no A/B.

## Baseline (2026-09-24, before any optimization)

Desktop, unthrottled, built web bundle, first mission:

| work p50 | work p95 | interval p50 / p95 | long tasks |
| --- | --- | --- | --- |
| 4.7 ms | 6.1 ms | 16.7 / 16.9 ms (60 fps locked) | 3 in 20 s |

The step/draw split under 4× throttle was ~2.5 ms simulation against ~22 ms
draw. **Rendering is the cost; the simulation is cheap.** At the tutorial's
start view the world pass was **130 draw calls and 447 K triangles**, and
302 K of those triangles were level geometry. Every room was drawn, because
distance culling (fog range) kept them all: the rooms are close together.

## Entries

### 1. Portal culling — KEPT

Rooms are only drawn when the player can see them. The walls are 4.2 m tall
and the eye is at 1.6 m, so a room is only visible through a door. Visible =
the player's room, then out through open doors that are on screen, two doors
deep, still capped by fog.
- Enemies in hidden rooms are hidden too.
- Static props (chests, crates, barrels, data cores) hang under their room's
  mesh group, so they vanish with it.
- Corridor ownership moved to the room a corridor leaves, and door frames
  moved to their own always-visible group, so a shut door hides exactly the
  room behind it.
- Portals only hold while the eye is below the wall tops. The beam-in (from
  7 m) and beam-out (to 9 m) see over every wall, so they show every room.
  The first cut missed this: crates and doors floated in the sky on beam-out,
  seen in the WebKit run of the cross-browser matrix.
- Terrain maps (stages, the Tower Run) are not the labyrinth: walls stand 5 m
  over each room's own highest floor, islands over open sky have no outer
  wall, and a door is a 4.2 m panel in a gap that runs up to the wall tops.
  Sky Docks' wind tunnel was missing from the room beside it (playtest
  2026-10-11). `world/roomSight.ts` now works out, once per map, what each
  room sees whatever its doors do (its route neighbours plus every room a
  sight line reaches over the real wall tops), and those rooms are always
  drawn with it. The labyrinth's lists are empty: its portal win is
  unchanged. Door frames on a terrain map are one group a door, drawn with
  the door; a rail's track and cart and the wind streaks follow their rooms.
  Not re-measured on a throttled device: a stage now draws more rooms.

Code: `Mission.updateRoomCulling`, `Mission.propParent`, `levelMesh.ts`.
Baseline arm: `?perf=noportal`.

- Exact: start view **130 → 66 draw calls, 447 K → 114 K triangles**.
- A/B at 4× throttle, 3 interleaved reps, 20 s each: medians of work p50
  **33.6 ms (portal) vs 61.0 ms (noportal)**, p95 70.9 vs 94.5. Portal won all
  3 pairs. The absolute numbers are inflated: the machine sat at 99 % CPU from
  other applications during the run. The ratio is the finding.

### 2. Obfuscation cost — measured, then FIXED (entry 4)

The production obfuscator (stringArray, no control-flow flattening) against an
unobfuscated twin, 4× throttle: work p50 16.6 vs 14.4 ms, about 13 %. Most of
that turned out to be three.js itself going through the obfuscator; see
entry 4.

### 3. Boot: loader first, one build, time-sliced — KEPT

Measured with `scripts/boot-timeline.mjs` (User Timing `boot:*` marks,
long-task observer, the loader fill sampled every frame).

What was wrong:
- `GameScene` mounted before priming finished, and its fallback built the
  whole first sector a SECOND time, synchronously, without the shader
  precompile. The primed copy was thrown away.
- The prime started before the loader had painted, and the build was one
  450 ms task on desktop, so the bar did not move for most of it.
- The first live frame uploaded every mesh to the GPU: a 460 ms hitch at 4×,
  exactly as the player gained control.

What changed:
- `adoptBootMode` makes the scene wait for the prepared mode. It never builds
  its own copy.
- `afterPaint` puts the loader on screen before any heavy work.
- `Mission.create`, `buildLevel` and `spawnEncounters` are time-sliced
  (`engine/slicer.ts`, 12 ms wall-clock budget, `scheduler.yield` or a
  MessageChannel, never timers) and report fine-grained progress.
- The shader programs are created one material at a time and their readiness
  is polled. A final `compileAsync` would re-derive every material in one
  500 ms task.
- The GPU warm-up happens off-screen from above, one room per render.
- The loader bar is ONE fill animated by `transform` under a segment mask, so
  it moves on the compositor through any long task. The static HTML splash
  creeps from the first byte, and the Vue loader continues from its position.
- The "taking too long" hint fires on a real stall (no progress for 6 s),
  not after a fixed 5 s.

Numbers (dev server, desktop, 1×): long tasks 1150 ms total (longest 450) →
402 ms (longest 176); the bar first moves at 374 ms instead of 629. At 4×,
production build: the loader shows at ~0.6 s, the mission is ready at ~6.9 s,
and the longest bar standstill is ~0.8 s, down from over 2 s.

### 4. The obfuscator was rewriting three.js — FIXED

`vite-plugin-javascript-obfuscator` does
`exclude ? handleMatcher(exclude) : defaultExcludeMatcher`. The project's own
exclude list therefore REPLACED the default `/node_modules/`, and every vendor
library went through the stringArray pass. Adding `/node_modules/` back:
- the engine chunk shrank from 1003 KB (320 KB gz) to 787 KB (228 KB gz);
- at 4×, the mission was ready at ~6.9 s instead of 10.0 s;
- the loader appeared at 0.6 s instead of 1.55 s.

### 5. Hub → mission: pause the lab while the sector builds — KEPT

A Deploy tap shows the beam overlay at once (`MissionLoading.vue`) and builds
the mission behind it, time-sliced. The lab loop is paused for the build,
because the overlay covers it anyway. Build time: 11.9 s → 5.8 s at 4×, and
1.47 → 1.28 s at 1×.

### 6. Boot after the second shift: stages on demand, no sync shader logs — KEPT

The five new Masters, the Fortress stage and their features grew the engine
chunk from 1129 KB (350 KB gz, before the cybercity work) to 1442 KB
(477 KB gz). Measured with `scripts/boot-timeline.mjs --throttle 4` on built
bundles, headless Chrome (software GL), three runs each; and a CPU profile
of the intro's first frames.

What changed:
- Each platform stage's generator is its own chunk, loaded when its
  mission is built (`world/stages/load.ts`). The quest board and the boot
  path import only `stages/meta.ts`. The ten chunks are 5–9 KB each.
- `renderer.debug.checkShaderErrors` is off in a production build: the
  info-log reads after each link are synchronous.
- The boot precompile shows hidden objects for the `compile` call (the
  intro's showcase props, cards, streamed sets), so they do not compile on
  their first draw mid-play.

Numbers (4×, built): engine chunk 1442 → 1382 KB (477 → 458 KB gz); long
tasks 6.05 s → 5.85 s total, the longest 1.38 → 1.24 s; playable after
~8.3 s (the old build, before the new content: ~7.9–8.8 s).

What is left: the longest task (~1.2 s at the intro's first frames) is
three.js building a new program's uniform table, which waits for the link.
It was there before this work too. Software GL in headless Chrome has no
`KHR_parallel_shader_compile`, so the boot's readiness poll cannot wait for
the links there; on GPUs with the extension the poll does. Confirm on a real
phone before acting on it.

### 7. iOS opens one step lighter — SHIPPED UNMEASURED (#112, 2026-10-01)

- Why: portal analytics show iOS sessions at a fraction of Android's (1–5 min
  vs 16–28 min). iOS reports no `deviceMemory` and "Apple GPU", so every
  iPhone opened at full scenery and 1.6x; iOS kills an oversized tab instead
  of slowing it down.
- Change: iPhone/iPad (iPadOS by its touch points) open at low scenery and a
  1.5x pixel-ratio cap. Baseline arm: `?perf=ios-legacy`.
- Status: NOT measured — there is no iOS on this machine and WebKit on Windows
  has no memory killer. To keep or revert it: a real iPhone, Safari Web
  Inspector, both arms, memory and frame time after 5 min in a mission.

### 8. Chunk 20's weight, and the finale on demand — KEPT (2026-10-01)

- Measured: the default build (obfuscated) against 947ce03, gzip. Boot
  372.5 → 453.5 KB, GameScene 69.9 → 111.0 KB, index 81.6 → 96.1 KB, each
  locale +2.5–3 KB (the new strings). The growth is the new code itself
  (obfuscation roughly triples it), not a lost code split: the stage
  generators still load on demand.
- Change: the Grand Master + Core Descent (6.7 + ~1 KB), the Scrapper's crane
  (2.3 KB) and the ending film are their own chunks now, fetched with the
  Fortress, the Scrapper's arena and the ending only (boot −11.6 KB gz from
  the first measure). The ending's layer reads a tiny state module so it
  never pulls the film in.
- The Playgama/YouTube build: the youtube-fit audit gives the same verdict
  before and after (its 9 MUST failures are the bridge library's SDK strings,
  handled by the release pipeline, unchanged by this chunk); initial load
  2.96 MiB, well under the 5 MiB ideal.
- Not measured: frame time in the Grand Master fight on a phone (≈12 extra
  draw calls: six parts with outlines, the marker, the beams).

### 9. Doors with their rooms, one mesh a door, a quiet sky on budget phones — KEPT (2026-10-07)

- Why: a Mali-G52 MC2 phone (Android 14 WebView, 8 cores, DPR 2) ran
  missions at 10–15 fps. It already lands on the weak tier (its GPU name:
  1x pixel ratio, low scenery), so the draw calls were the lever left.
- Found (exact counts, real GL draw calls per frame, weak tier, dev build):
  the doors stood at the scene root, so every door of every room behind the
  walls was drawn: 8 doors x 7 calls + the boss gate's 15 in the tutorial's
  first room, 71 of its 133 calls. The sky's traffic was 15 calls (a mesh per
  vehicle kind and another for its lights), even on the low tier.
- Change:
  - A door is drawn while either of its two rooms is (`updateRoomCulling`).
  - A plain door's halves are one body, outline and glow, parted by a morph
    target (`props.ts` `partMorph`): 7 → 4 calls a door.
  - The start and exit pads hang under their rooms like any prop.
  - Every vehicle kind is one instanced mesh, its lights merged in (`VEHICLE`
    in the city shader): 15 → 9 calls on full scenery.
  - Low scenery keeps four vehicle kinds (rockets, taxis, blimp, freighter;
    7 vehicles, was 21) and moves them at 30 Hz: 15 → 4 calls.
- Exact, tutorial first room: **133 → 50** draw calls. A regular mission's
  start (Blaze, Volt): **62–67 → 35**.
- Not measured: frame time on the phone itself. To confirm, the same phone,
  `?perfprobe=1`, a minute in a mission, `window.__perf`.

### 10. Startup: the scene's own chunks first, the rest on demand (#121) — KEPT (2026-10-07)

- Found, and the bigger news: the obfuscated builds (production, CrazyGames,
  itch, glitch, GameDistribution, Poki, GameMonetize) were missing nine of
  the ten platform stages and the Fortress's Core Descent. The obfuscator's
  stringArray rewrites 60 % of string literals at random, an `import()` whose
  path became a decoder call cannot be followed by the bundler, so the chunk
  was never built: deploying the Flame Master's stage failed with "Failed to
  fetch dynamically imported module …/assets/blaze" (reproduced on the built
  bundle). Every runtime `import()` now lives in `src/game/lazy.ts` or
  `world/stages/load.ts`, both excluded; `tests/meta/lazyImports.test.ts`
  fails on a dynamic import in any file the obfuscator transforms.
- Change:
  - The mission engine (502 KB, 197 KB gz) and the intro (32 KB) are their
    own chunks. The boot chunk: **1479 → 837 KB (508 → 244 KB gz)**. The
    mission chunk is fetched in the background once the first scene is up.
  - The intro opens on the valley but built the street (its LAST shot) in the
    loader, and the valley on its first live frame, uncompiled. Now the
    loader builds the valley and the cut-in; the street streams in last.
  - The pixel ratio is 1 or 2, nothing between: 2 from a 1.5× screen up,
    1 below and on weak devices (was 1.5 on iOS, 1.6 on touch phones).
- Measured: built bundle, 4× CPU, 8 Mbit/s, phone viewport, 3 interleaved
  runs, medians. First-timer (intro): the boot work starts **4.5 → 3.3 s**,
  the scene is ready **10.1 → 8.9 s**, and the longest freeze in the 8 s after
  the loader **4.1 → 1.5 s**. Returning player (lab): the boot work starts
  **4.5 → 3.5 s**; ready at ~9 s in both (the lab's shader compile dominates,
  12 programs on the headless software GL).
- Sharpness: a 3× phone draws at 2× and reads BLURRY on the live probe, as it
  did at the old 1.6× (0.111 old, 0.113 new). #121 allows 1× and 2× only.

### 11. Machines left far behind go back to sleep (#161) — KEPT (2026-10-13)

- Found: a playtest woke Magnet's rooms 2, 4, 6, 9 and 13 one after another
  and idle frame time crept from 17 to 21-36 ms, with hitches; a fresh load
  ran the same rooms at 60 fps. Nothing leaked: draw calls, geometries (296 →
  309 over the whole tour), textures (56) and shader programs (89) stayed
  flat, and particles, shards and shots are fixed or reused pools. What grew
  was the AWAKE cast: every machine woken stayed awake for good and chased
  Flux across the map (awake 2 → 10 after five rooms, at 48-67 m). Out of
  sight it runs A* every 0.7 s, and from a few rooms away the search runs out
  of its 700-node budget and fails, to start over 0.7 s later, on top of
  sight rays the length of the map. A CPU profile of the late room had
  `findPath` + `walkStep` as the top simulation entries.
- Change: `enemies.drowse`, called by the mission before `updateEnemy`. A
  plain machine 45 m or more from Flux (`DROWSE_R`, past the 32 m nothing
  fires beyond) and out of his sight for 4 s (`DROWSE_AFTER`) goes back to
  sleep where it stands, between moves only (never out of a telegraph, a
  strike or a stun). It wakes as ever when he comes back into its aggro or its
  room in sight. Bosses, mini-bosses, crate golems and Searchlight Drones are
  left alone.
- Measured: dev server, headless Chrome on the software GL, unthrottled, the
  same tour (rooms 2 → 4 → 6 → 9 → 13 → back to 2), 6 s idle per room. A
  load-independent row: awake machines at the end **10 → 4**. Simulation step
  per frame in the late rooms **4.3 / 5.6 ms → 2.3 / 2.7 ms** (rooms 9 / 13);
  back in room 2, work p95 **11.1 → 6.2 ms**. (A dev-server number on a busy
  machine, so read the direction, not the digits.) The playtest's 300 ms
  hitches did not reproduce here; its harness stacked several rAF probes, so
  part of them may have been the harness.
- Guard: `tests/game/enemyDrowse.test.ts` tours two 18-room missions waking
  every room: without `drowse` 35+ machines end awake, most of them far
  behind, and the A* searches grow with every room; with it, at most two are
  awake far behind over the whole tour, never 20 at once, and the second
  half's searches are under half the control's.

## Open hypotheses (not applied, not measured)

- The inverted-hull outline doubles every decor and character triangle.
  Dropping it on far rooms, or on flat level decor, is the next biggest lever
  on triangles.
- The rounded kit uses 14–16 radial segments on pilasters and pillars; 10
  may read the same at game distance.
- Repeated props could be instanced.

### Cold load: staged warm-up, UI in its own chunks, SFX after boot (#206) — KEPT (2026-11-19)

- Measured (built CrazyGames web build, headless Chrome on software GL, a
  first-timer; `localhost` only — the render gate refuses `127.0.0.1`).
  Where the tutorial's build behind the intro went (1x): level meshes 2.5 s,
  set dressing 1.1 s (the dressing plan computed twice), GPU warm-up 5.5 s of
  12.8 s in all. At 2x CPU + 400 KB/s the tutorial finished 25 s into the 15 s
  intro.
- Change: the warm-up uploads the player's room + two doors on first, the rest
  one room per six frames after the landing, nearest first (`stepBackfill`);
  `planDecor` is memoised per map; the mission engine is fetched at prime start
  for a first-timer; the 38 SFX files load after the first scene, 3 at a time,
  first-minute sounds first (the synth plays until a file lands); the HUD,
  overlays, modals and story layers are async chunks (GameScene CSS 196 → 63 KB,
  fetched after the boot, `preloadUiChunks`); the two UI fonts are preloaded;
  the obfuscator is gone (it was already off in every env file).
- Result (1x, same machine): tutorial built behind the intro 11.8 → 7.2 s.
- Level meshes are staged too (`buildClimbLevel`'s `hot`, `LevelMeshes.fill`): the tutorial builds the player's room + two doors on first (3 of 12 rooms), the rest after the landing, nearest first, each uploaded as it lands. Every pass walks the whole map in one order and takes the random rolls for every cell, so a room is the same whichever pass makes it; `tests/game/stagedLevel.test.ts` pins that for the tutorial, every stage and a tower run. Level build 2.7 -> 1.3 s (same machine, same session).

## Smaller playfield on weak touch devices (2026-12-04)

Hypothesis: on a phone, cutting the canvas strips the HUD covers solidly
(top status row; in portrait the bottom control cluster) saves enough pixels
to matter on weak, fill-bound GPUs. Flag `VITE_SMALLER_SCREEN_WEAK_DEVICES`
(weak device class + touch), `?playfield=small|full` to force.

Setup: built bundle, `perf-mission.mjs --view 412x915 --dpr 3 --touch
--gl swiftshader --throttle 4 --query device=weak`, charge-shot room,
15 s per run, arms alternated.

- Pixel ratio first (is it fill-bound at all?): 3x 2.8 fps, 2x 3.4 fps,
  1x 4.2 fps. 89 % fewer pixels = +50 % fps: mostly CPU-bound.
- Small playfield, portrait: canvas 1236x2745 -> 1236x1761 (-36 % pixels).
  fps 2.1 / 2.5 / 2.4 (full) vs 2.6 / 2.7 / 2.8 (small): median +12 %,
  frame p50 417 -> 350 ms. Landscape cuts only the top row (~7 %).
- Verdict: a real but modest win in portrait, near nothing in landscape. Kept
  behind the flag for a real-device trial; the larger lever is the CPU side
  (step + draw submission), not pixels.

## Weak devices: what the frame costs, 2x cap, kit detail (2026-12-04)

Same setup as above (412x915 @3x, touch, SwiftShader, 4x CPU, charge-shot room).

- CPU profile of the measured window: the main thread is ~33 % idle and
  ~33 % "(program)" (waiting on the GPU process); game JS (sim, enemies, HUD)
  is under 10 %. The frame is bound by drawing, not by script.
- Draw calls: ~65-80 per frame. The level is already merged to <= 4 draws per
  room; merging further has nothing to win. Triangles were the cost: ~400k
  per frame, 43 % of them inverted-hull outlines (same geometry drawn twice),
  ~115k level decor (+113k outline), one distant skinned model ~36k (+30k).
- Fixes: weak devices cap the pixel ratio at 2 (user decision); kit round
  primitives at 0.6x segments on weak devices (`?kitdetail=` pins it; Dr. Vex
  and the intro street stay full detail, their parts touch when coarser).
  Geometry suites pass at 0.6 (`VITE_KIT_DETAIL=0.6`).

| arm (3 runs, alternated) | fps | frame p50 | tris |
|---|---|---|---|
| before (3x, full detail) | 2.8 / 2.7 / 2.4 | ~370 ms | ~400k |
| 2x cap | 3.4 / 3.7 / 3.8 | ~260 ms | ~390k |
| 2x cap + kit 0.6 | 3.9 / 4.5 / 4.1 | ~230 ms | ~265k |
| + small playfield | 4.0 / 4.2 / 4.7 | ~215 ms | ~265k |

Verdict: +50 % fps from the cap and the detail; kept. The small playfield adds
little on top once the cap is in. Next: the distant skinned model (built off
the kit primitives, ~33k + outline) wants a distance LOD or outline cut.

## Bare levels + outline watchdog (2026-12-04)

Weak devices and mid-range touch devices (<= 4 cores or <= 4 GB) build levels
without purely decorative parts (window trims, wall caps, bands, baseboards,
wall pipes, light strips, pilasters, set-dressing props; `?decor=`). Weak
devices still under 15 fps after landing drop the outlines (`?outlines=`).
Headed weak-phone check (blaze/frost/volt/neon, decor on vs off): no holes or
floating parts; walls end in flat tops.

| arm (3 runs, alternated) | fps | frame p50 | tris | draws |
|---|---|---|---|---|
| before | 3.3 / 3.7 / 1.9 | ~280 ms | ~400k | ~70 |
| 2x cap | 5.0 / 4.6 / 4.7 | ~200 ms | ~455k | ~67 |
| + lighter shapes | 5.2 / 5.1 / 5.1 | ~185 ms | ~270k | ~63 |
| + small playfield | 5.9 / 5.9 / 5.7 | ~167 ms | ~273k | ~70 |
| + no decor | 7.0 / 6.9 / 6.5 | ~140 ms | ~163k | ~60 |
| + outlines off (watchdog) | 7.1 / 6.8 / 6.8 | ~145 ms | ~118k | ~47 |

Verdict: bare levels are the biggest single step after the cap (+18 %).
Outlines off removes another 28 % of triangles but barely moves fps here:
what remains is per-frame overhead, not geometry. Still under 15 fps in this
(harsh) emulation, so the watchdog drops outlines as designed.

## Per-frame overhead (2026-12-04)

Real GPU (d3d11), 412x915 @3x touch, 4x CPU, weak settings: the main thread
was saturated. Trace over 10 s: game JS in rAF ~4.6 s, style recalc ~1.9 s
(~13 tiny recalcs a frame, mostly inside the browser's own frame update:
the HUD's CSS/SVG animations), paint + layerize ~1.7 s, layout ~0.6 s.

Fixes:
- Viewmodel scene gets its own copies of the shared materials
  (`isolateSceneMaterials`): it has no fog and other lights, so the shared
  toon/glow/outline materials switched GL program twice a frame and three.js
  re-derived program parameters per object. `getParameters` 230 -> 53 ms per
  15 s profile, `getProgram` 184 -> 86 ms.
- Skinned outlines use their own outline material (no skinned/static switch).
- Static level meshes skip the per-frame matrix compose (`matrixAutoUpdate`
  off; room groups stay live for props). `updateMatrixWorld` 664 -> 430 ms.
- HUD: the zone layout measures before any ticker writes (`measuresFirst`);
  world-to-screen projection reads the renderer's stored size, not
  `clientWidth` (a forced style recalc per projected marker).
- Fix found on the way: projections now add the small playfield's top offset.

A/B (3 runs, alternated, minified): work per frame 12.6 / 10.8 / 9.8 ms ->
12.2 / 10.5 / 9.0 ms (-3..8 %). fps 35-47 both arms, vsync-quantised: at these
settings this profile is no longer CPU-limited; the remaining cost on a weak
GPU is fill/vertex work (see the SwiftShader tables above).

## Calm HUD on weak devices (2026-12-04)

Weak devices stop the HUD's always-running decorative loops (training-frame
glow, objective-locator bob and halo, checklist ring, Atlas's gold glow, loot
card glow, interact-button bob, exit-skip breathing; `?hudfx=on|off`).
Warnings and teaching cues keep moving. Running CSS animations in the
charge-shot room: 12 -> 5 (all five teaching cues).

Machine heavily loaded during the A/B, so normalised to each arm's own rAF
script time (unchanged by this): paint -25..30 %, style recalc -0..18 %.
The ~14 style updates a frame remain: they come from Blink's animation-timing
step, not from these loops (likely per-frame HUD writes onto elements with
CSS transitions). Next lever if needed.

## 2026-12-05 — 2x pixel cap only when measured slow

A Poki player on an Adreno 840 (2.625x, 60 fps) was classed weak and drawn at
2x: visibly soft. The cap no longer applies by device class. Weak devices start
at the native ratio; the mission watchdog (median fps over ~3 s after landing)
caps at 2 only under 15 fps AND only on a display above 2.5x (2.5x and below
are never capped), re-measures, and only then drops the outlines.

Beam-in at 1 fps on a Mali-G52 (2.0.1): shaders compiling after the loader.
Logged every program linked after the mission was set: three (the core toon,
basic and glow programs) compiled ~2-4 s in, mid beam-in. Cause: the GPU
warm-up renders into an off-screen target, which three.js always draws in
linear colour, so it compiled the linear variants and the screen's sRGB twins
waited for the first live frames. Also the beam-in Atlas, hidden at boot, had
its own material copies that the precompile skipped. Fix: warm-up ends with a
compile against the screen, and the precompile shows hidden viewmodel props.
After: zero programs linked after the loader (`--progs` in perf-mission).

## 2026-12-17 — Tutorial regression in 2.6.2: measured, not fixed

The Poki Fit-test fps median is 35 / 36 (2.1.3: 46 / 44). Full data:
`tutorial-level-perf-data.md`; report: `reports/event-analysis-2.6.2.html`.

- **Rooms drawn:** the tutorial draws 7–10 of its 17 rooms at once (12 in the
  arena). That is `roomSight`'s terrain lists, which entry 1 marked "not
  re-measured on a throttled device".
- **Weak tier:** 100–175 draws, against 47–70 in the 2026-12-04 entries.
  8–29 fps at 4× CPU with triangles already at ~20 % of desktop, so the frame
  is bound by draw submission.
- **New per-frame costs:**
  - Five lesson screens redraw and upload 1024×640 canvases at 24 Hz, with
    mipmaps.
  - The pup is 29 k triangles in 28 meshes (was 6.8 k in 8).
  - The Scrapper cameo hangs on the scene root, outside the portals.
  - Three programs compile mid-tutorial.
- **Open hypotheses**, ranked, each to be A/B'd behind a `?perf=` arm:
  1. Pure portals in the tutorial.
  2. Baked screen atlases, a ≤ 4-draw pup, the cameo under its room.
  3. A quality ladder for every device, targeting 55 fps.

## 2026-12-18 — Tutorial regression: fixes 1–3 and the beam-in, measured

Arms: `?perf=sight-legacy`, `backfill-legacy`, `screens-legacy`, `pup-legacy`,
`ladder-legacy` (each restores 2.6.2's behaviour). Built bundle, bot through
the whole tutorial, interleaved runs (scratchpad `perfrun/ab.mjs`).

- **Rooms seen over the walls draw only their shell** (one merged
  floor-and-wall draw, frustum-checked), and only when on screen. Sky maps
  (`terrain.clouds`: Sky Docks, Rotor, Neon) still draw what is in sight in
  full. The cameo is under its room.
  - Desktop, 2 runs each: draws median **161–164 → 103**, triangles
    **699–704 k → 366–375 k**, rooms drawn **7 (max 12) → 2 (max 5)**. The
    fps median was already at the 60 cap on this GPU.
  - Weak (4× CPU), quiet machine: fps mean **42.1 → 45.2**, first 10 s
    **27 → 36**, draws **140 → 88**, triangles **174 k → 133 k**.
  - Weak, machine under load (IDE + browsers), interleaved: legacy 6.0 / 13.1
    fps mean, new 18.3 / 14.5. Draws 111–163 → 93–95.
- **Beam-in.** Its 0.5–1.45 s freeze at landing was the GPU process compiling
  raster pipelines (Skia Graphite on Dawn) for HUD parts painted for the first
  time: the action buttons, coach glyphs and level track. The main thread was
  idle (Chrome trace). The HUD now paints at opacity 0.005 during the opening
  shot. The landing stall went **0.53–1.45 s → 0.15–0.18 s**. The compile
  moved into the first second of the opening film, where the player has no
  control.
  - Backfill is held for 8 s of play (except rooms ≤ 1 hop away), then runs
    one room at a time with a 0.6 s gap, uploaded in ~40 k-vertex parts, one
    per frame.
  - Left: the idle-player nudge (an animated gold drop-shadow) costs 2–3 slow
    frames the first time it shows.
- **Lesson and block screens.**
  - No 8× anisotropy.
  - They redraw only when in the frustum, and at 12 Hz on lite devices.
  - Resolution and mipmaps are kept: the sharpness rule forbids a softer
    panel.
  - Not done: the baked atlas.
- **Pup.**
  - 28 → **14 draws**: the eight wheels are one mesh, rewritten when they
    turn.
  - Lite devices: 29 k → **10.4 k triangles**.
  - Interleaved weak runs: no cost (final 18.4 / 13.3 vs previous 18.3 / 14.5
    fps mean).
- **Quality ladder (every device).**
  - The median frame over 4 s windows of play; a room entry restarts the
    window.
  - Under 50 fps: rung 1 is room outlines only in Flux's room plus lite decor
    for later builds; rung 2 is no outlines.
  - A rung that does not lift the next window by 8 % is undone, and the
    ladder stops (a 30 Hz-capped display is not a slow GPU).
  - A rung that helped is kept in localStorage. The pixel ratio is never
    touched.
  - Not field-tested yet: needs a Fit test.
- **Still open:**
  - the unknown "13,14" ShaderMaterial at r4/r5;
  - warming the next stage's city programs behind the results screen;
  - a Fit test to confirm the median.

### 2026-12-18 (later) — the mid-tutorial compiles, and programs kept across levels

- **The room 4 compile** (key "13,14"): Vex's hologram. It is a skinned
  ShaderMaterial (`uDeep`, `uRim`, `uAlpha`, `uTime`) plus its skinned depth
  pass, built the moment the ship arrived. It is now built hidden with the
  tutorial's opening, so the loader links it. Measured: no program links
  during tutorial play.
- **The "room 15" compiles** (a skinned outline and a skinned basic) come from
  the loader scene after the tutorial, not from gameplay.
- **Programs kept across levels.** three.js frees a program when its last
  material is disposed. Each level therefore re-linked everything the last
  one had, the sky city included. `engine/programKeeper.ts` keeps a
  texture-free twin of each material on a 3-vertex stand-in of the same object
  kind, instanced meshes included. The twins are compiled in the mission's own
  lights and fog, so each program keeps a user.
  - Tutorial → first stage: **21 → 2** programs linked in the next loader.
  - The seam reports 97 / 98 keys matched.
  - Baseline arm: `?perf=keep-legacy`.
- The perf seam's `__progNew` now names the meshes behind each new program.

## 2026-12-19 — #perf-Analysis after the 2.6.3 Fit test (39 fps median, 5:40)

- **Fit test 2.6.3:** fps median 39 (2.6.2: 35 / 36), engagement 5:40.
  Playtest recordings: Mali is the slow family (phones 23 fps median, tablets
  10). Mali-G71/G72/G68 ran 6–20 fps on the full tier because the weak-GPU
  list did not match them.
- **Kept, with their baseline arms:**
  - **Vex's hologram for 9 s at most** (was the whole hover, up to 60 s; 122 k
    triangles, 60–75 % of a weak frame in rooms 4–9).
  - **Lesson ghosts at 0.4 detail**; skinned rigs on materials of their own.
  - **Door halves on morph twins of the shared materials:** no program switch
    between a morph and a plain mesh on one material.
  - **Visible-only world matrices** — `?perf=matrix-legacy`.
  - **HUD layout at 20 Hz on touch and weak devices** — `?perf=hud-legacy`.
  - **Rooms:** the tutorial's start pad draws room 1 only; the room two doors
    on is a shell outside the sky maps; the beam-in draws its neighbours in
    full and the rest as shells — `?perf=sight-legacy`.
  - **No far city band and no landmarks on the low tier** — `?perf=city-legacy`.
  - **Mali-G71/G72/G6x classified weak** (not the G610/G710/G715).
  - **Idle, unmoved machines skip the spacing pass.**
  - **Cut, not optimised:** the two show arenas behind glass in rooms 1–2.
- **Measured (weak, 4×, bot through the whole tutorial, two interleaved
  pairs):**
  - fps mean 36.8 → **45.4** (quiet), 13.4 → **21.0** (loaded machine);
  - p95 frame 50.0 → **33.6 ms**; long tasks 43.4 → **17.5 s**;
  - first 10 s 26.8 → **37.1 fps**; triangles median 127 k → **51 k**.
  - CPU profile (88 s window): frame 62.9 → **48.3 s**; update 32.3 → **20.3 s**;
    enemies 7.3 → **2.9 s**; world matrices 5.9 → **2.1 s**; HUD layout
    3.1 → **1.8 s**.
- **Null result:** the door morph twins moved `setProgram` only 9.8 → 9.3 s.
  The program switches come from somewhere else. Kept anyway (cheap, correct),
  but the next round has to find the real pairs.
- **Not painting** (dropping textures) was looked at and rejected: the level
  is vertex-coloured toon, 7–14 textured draws a frame. The cost is overdraw
  and triangles. The walls are the occluders: without the shells a frame
  shades 12–18 fragments a pixel instead of 2–6.
- **Rejected:** the realOutline-order idea; its fragment count saturated and
  proved nothing.
- **Instrument note:** a GPU timer query in a headless weak profile measures
  the vsync wait (~16.6 ms in every variant). Use fragment counts and the CPU
  profile instead.

## 2026-12-20 — #perf-Analysis round two: the real program look-ups, the HUD, tiered show pieces

- **Program look-ups found.**
  - three.js draws a transparent DoubleSide material in two passes unless
    `forceSinglePass`, flagging `needsUpdate` before each pass. Every glow,
    beam, ring and ghost therefore re-resolved its program twice a frame.
  - Fix: the visible-object walk sets them to one pass, in missions and the
    hub — `?perf=twopass-legacy`.
  - Look-ups 6–22 a frame → ~0; `getProgram` + `getParameters` 2.7 → 0.05 s
    of an 88 s weak profile.
- **Opaque draws sorted by program first** — `?perf=progsort-legacy`.
  Program switches 42–51 → 25–33 a frame in the busy rooms.
- **HUD.**
  - The objective locator read `innerWidth/innerHeight` after other
    tickers' writes, forcing a layout every frame: 2.24 → 0.21 s. It now
    uses `hudView`, a viewport kept by a resize listener, as do the other
    tickers that read it.
  - The HUD layout is event-driven (ResizeObserver plus a child-list and
    class MutationObserver), with a 4 Hz poll on slow devices.
  - `tickHud` 6.7 → 3.8 s.
- **Tiered show pieces** (`deviceTier`: weak / medium / strong, `?tier=`).
  - The salvage-bay fight show is back on medium and strong devices, not on
    weak.
  - Vex's hologram on weak and medium: 0.35 detail, no depth pre-pass
    (82 k triangles in 3 draws → 17.6 k in 2).
  - The weak sky city: 30 % of the low tier's near buildings, a taxi and
    the blimp (7 → 2 vehicles), 15 Hz traffic (19.6 k → 8.1 k triangles).
  - Low-tier rockets only where their spaceport is built.
- **Bench limit.**
  - At 4× the weak bench sits at the 60 cap: round one 48.7 vs round two
    49.9 fps mean, ABBA, within noise.
  - At 6× this machine saturates (bot restarts, 12–28 fps swings).
  - Use CPU profiles for main-thread work and a Fit test for the verdict.
- **Null result, round one:** the door morph twins were not the program
  thrash (9.8 → 9.3 s). The double passes were.

## 2026-12-20 — #perf-Analysis round three: weak devices only

- **Machines nobody sees think at 12 Hz** (weak device, `?perf=ai-legacy`).
  - Rule: not drawn, alive, outside Flux's room, and not a boss, mini-boss,
    or a machine under the floor or offstage.
  - It thinks on the time it saved up, so it covers the same ground. Seen
    again, it is back on every step.
- **The pup's chains and wheels** (`?perf=pup-legacy`).
  - They were rewritten vertex by vertex every frame, standing still too:
    1.2 s of an 88 s weak profile.
  - Now only once they have run on, and on a weak device at most 30 times a
    second.
- **The cliff hall's spike pit** (weak device, `?perf=pit-legacy`).
  - 216 bevelled spikes with lit tips: ~48 k triangles, 77 k with the
    outline, at the bottom of a pit eight metres down.
  - Weak: four plain spikes a cell (24 + 12 triangles each).
  - Room 10's view: 122 k → 55 k triangles a frame, same 116 draws.
- **Correction to round two.** The "objective trail" line (`walk` + `set`,
  1.8 s) was misread: the build put several modules in one chunk named after
  the trail. `walk` is the visible-matrices walk; `set` is the pup's chains.
- **Rooms 1 and 10, draws.**
  - Room 1: 93 draws. Room 10: 116.
  - What is left is mostly things that move or break: the pup, machines,
    crates, door frames, the lesson ghosts. No static-prop merge was worth it.


## 2026-12-20 — Round four: lesson boards and the landing freeze (2.6.4 playtests)

- **Source:** the 2.6.4 playtest recordings. Mali-G57 phones ran at 4–5 fps in
  exactly the four rooms with a lesson board, and a Mali-G52 phone froze
  at 0–5 fps for ~4 s right after the beam-in.
- **Lesson boards** (`?perf=screens-legacy` brings back the old boards).
  - They animate only in Flux's own room and only while they're in view.
    Otherwise they stop, and the texture uploads stop with them.
  - Strong: 1024 × 640 at 12 Hz (was 24). Medium and weak: 512 × 320 at
    6 Hz (was 12), no mipmaps.
  - Weak: each loop is painted once into its own frame textures (about 30
    frames a board) and then only swapped, so no more canvas redraws or uploads.
  - The frames are freed when Flux leaves the room.
  - Measured on the weak profile, 4× CPU, standing at the charge board for
    18 s, two interleaved pairs: 30.7 / 28.5 → **44.1 / 34.8 fps**; median
    frame 33 → 17 / 33 ms; p95 66 → **34 / 51 ms**; board pixels uploaded
    9.2 / 17.0 M → **2.3 / 0.8 M**; 14 / 26 mipmap rebuilds → 0.
  - Texture memory at landing: 3.5 → 1.0 MB.
- **The landing freeze.** It was not a shader compile. All 130 programs
  link during the beam-in on both builds, with about 1.1 s of link waits.
  - The cause was the touch controls panel that opens right after landing.
    Its animated ∞ glyph (SVG SMIL), plus the touch HUD's own ∞ behind it,
    sat under a drop-shadowed modal with a backdrop blur, so Chrome repainted
    the whole screen every frame.
  - Software GL, modal open: 2.6.4 **5.75 fps**. Pausing SMIL alone: 60.
    With the SMIL gone, the modal's looping CSS animations still held it at
    9 fps.
  - Fix: still glyphs in the controls panel on non-strong devices. The
    coach's glyphs hold still while the game is paused or a modal is open.
    On weak devices modals have no blur and no looping animations
    (`html.tier-weak`).
  - Result: **59.75 fps** with the modal open (software GL, weak profile).
    Over the whole landing window, the first 10 s after the panel opens run
    at 60 fps vs 6 on 2.6.4.
- **Instrument note:** software GL at 4× makes the first seconds after the
  beam-in 0–8 fps on both builds, because the 3D frame itself is that slow
  there. It can't separate the freeze from ordinary rendering. Use the
  hardware-GL run for compiles and uploads, and software GL for paint cost.

## 2026-12-21 — 1.1.0 vs 2.6.6, same machine (after the 2.6.6 Fit Test: 47 fps, 5:46)

- **The 60 → 47 is the audience.**
  - The 1.1.0 Fit Test was desktop-only, and every desktop-only test reads
    the 60 cap.
  - 1.1.1 on "any device" the next day read 47, the same as 2.6.6.
- **Lab, 4× CPU, interleaved, three sessions each.** 2.6.6 ≥ 1.1.0 on
  real GPU, SwiftShader and a 2.625× phone screen.
  - Quiet run: HW 43.9 → 54.6 idle, 50.4 → 59.6 play; SW 7.4 → 12.0 and
    5.3 → 12.4; phone 41.8 → 47.5 and 39.8 → 55.0.
  - SwiftShader with 2.6.6 forced to full tier: 8.6 / 7.2 → 12.0 / 13.8.
  - Draws 110 → 41, vertices 1.46 M → 0.62 M; JS per frame 13.3 → 7.1 ms.
- **Lesson boards off camera: 0 canvas uploads.** 360° sweep in room 1;
  the boards in rooms 6, 11 and 15 never go live.
- **Slippage (CPU profiles diffed by original source file, still open):**
  - HudLayout forced layout every frame (2.6 ms SW, 1.3 ms HW at 4×);
  - level-progress A* every 0.4 s (~1.35 ms average SW);
  - backfill geometry in the first minute (1.1–1.6 ms SW idle);
  - AI and navigation (+1.3 ms SW).
  - Details and the fix order: `perf-optimizations.md`,
    `reports/perf-analysis-2.6.6.html`.

## 2026-12-21 (later) — slippage fixes P1–P3, measured — KEPT

- **HUD layout event-driven on every device.** A 4 Hz poll, plus an
  observer that reacts only to zone pieces (`touchesZone`).
  - Layout incl. reads 0.99 → 0.08 ms/frame (HW), 1.90 → 0.71 (SW).
  - `?perf=hud-legacy`.
- **Level progress:** a new search only on a room change, a stray of
  2.5 m, after 24 m walked or after 4 s; in between, a projection onto
  the last walk. 1.2 → 0.2–0.3 ms/frame (SW).
- **Backfill:** door hops cached per room; nothing built further on during
  a fight; 1 ms slices on weak devices.
  - `stepBackfill` 0.73 → 0.11 ms/frame (SW idle).
  - Long tasks (SW, 20 s): idle 60 / 3.7 s → 28 / 1.8 s, play
    54 / 3.1 s → 25 / 1.4 s.
- **AI:** 12 Hz thinking for unseen machines now on the medium tier too;
  an unmoved machine's `keepClear` runs at 15 Hz. −0.2 ms/frame on
  medium, under the −0.5 estimated.
- **Caches:** objective params get a new object only on a change; static
  HUD labels are translated once per language; coach tip keys are built
  once and read raw. 0.84 → 0.17 ms/frame (SW).
- **Whole JS frame:** HW 6.9 / 5.9 → 4.7 / 4.6 ms; medium 7.5 / 7.2 →
  6.6 / 6.4; SW 36.3 / 27.5 → 29.8 / 24.0 (idle / play).
  - Lab fps is capped (HW) or raster-bound (SW): +0.4–0.6 fps on SW.
  - The verdict comes from two "any device" Fit Tests.

## 2026-12-21 (later) — skyline merge + cull: KEPT (neutral); baked backdrop: REJECTED

- **Merge and cull:** skyline bodies and lights merged into one draw;
  faces no camera over the level ever faces are dropped (−19 to −36 % of
  skyline triangles); wall-hidden triangles are drawn only for a camera
  above the walls (walled maps); drawn after the level's solids.
  - `?perf=skyline-legacy`.
  - fps within noise on SW-weak, SW-medium and HW at 4×; kept as a free
    triangle and draw saving.
- **Upper bound:** the whole city off vs on in one session is within noise
  on every tier (weak city 2.8k tris, medium 9.8k, desktop 114k).
  Fewer buildings or less traffic would not help weak devices.
- **Correction:** the earlier census "124k city triangles on weak" was a
  desktop full city; `?tier=` does not change scene quality.
- **Baked cube backdrop** (`?perf=city-baked`): no fps gain; wrong
  parallax off-centre; about twice the soft regions in the blur probe;
  25 MB at 1024. REJECTED, left behind the flag.

## 2026-12-21 (later) — per-room merging: door frames, plain doors, cranes: KEPT (draws −3 to −10 %)

- Terrain door frames in one set of three draws (`?perf=frames-legacy`);
  all plain doors in one skinned set of four draws (`?perf=doors-legacy`);
  each room crane one skinned mesh plus outline (`?perf=cranes-legacy`).
- Bounds follow the shown items so the sets are still frustum-culled.
  Without that the merge added draws (48 vs 44 at spawn).
- Tutorial draws per frame: idle 43.9 → 39.4, play 44.7 → 43.3. Throttled
  fps A/B not yet run.
- Side fix: door halves shrank toward the floor while opening (morph lost
  its relative flag in a merge); fixed for every door.

## 2026-12-22 — "Win back the 2.8 frame rate" (2.8.3 analysis, proposal 5): partly

- **Method:** the bot plays the tutorial in headless Chrome on unminified
  builds (current tree vs `761535f`, the 2.7.0 stand-in), `quality=1`;
  per-second fps by room, a CPU profile, and a census of what is drawn
  (visible triangles per mission field) on each room entry.
- **fps A/B, HW at 3×:** 2.7.0 43.8 / 35.4 vs current 36.8 / 21.7
  (interleaved). Current is slower in both pairs, but the machine's own load
  moved runs by ±30 %, so the size is not settled.
- **CPU:** the 2.8 additions' own logic is small (Shade pass, scraplings,
  ship, lift, cameo steps: under 1 s of 330 s profiled). Per-frame CPU
  comparisons between builds were inside the noise.
- **Drawn census, new since 2.7.0:**
  - The Store room lift (frame and plate, with outlines): 28k triangles at
    the scene root, drawn from every tutorial room. Now culled with its room
    (`?perf=lift-legacy`): drawn in rooms 5–6 only. KEPT (pure waste).
    The SW-weak A/B is neutral (4.7/4.9 vs 4.5/4.7 fps); the saving is
    triangles on HW (room 0 drawn 150k → 134k).
  - Each Shade (machine and pad pass) is Flux's full rig: 22.7k triangles
    plus 18.7k outline (a heli is 6.5k). Room 4 and the pad pass carry it.
    It is spread over the whole rig (head ~12k, vertex-painted eyes), so a
    lighter Shade is a look change: the owner's call, not done.
  - Vex's ship, the Master cameos and Vex's drop hide or cull correctly.
- **Settled trail bolts** (the room-clear payoff) skip the toss step, which
  doubled `updatePickups` (0.55 → 1.06 ms a frame at 3×).
- **Lighter Shade on weak devices** (owner, 2026-12-22: at most 5k
  triangles): a low-poly body on Flux's skeleton (same bones and rest
  places, posed by the same code), 2,840 triangles plus a 1,664 outline =
  4,504, against 41,356 for the full one (−89 %). It is used for both the
  machine and the pad pass on `deviceTier() === 'weak'`; medium and strong
  keep the full Shade. `?perf=shade-legacy` gives weak the full one back.
  Checked in game: the room 4 Shade draws 4,504 on `?tier=weak` and 41,356
  on strong. A test holds the budget, the bones, the poses and no coplanar
  parts. The model lab shows both (`#/models?m=shade`).
- **Open:** a clean, idle-machine A/B of 2.7.0 vs current on HW and SW tiers.

## 2026-12-23 — The sculpted Blaze Master (#3d-3): no difference found, not settled

- **Method:** his fight in headless Chrome (HW GL, CPU 6x, 800x360 at 2x,
  `?tier=weak`), three models interleaved, 3 runs each: light sculpt (10,058
  triangles), as drawn (17,092, `?perf=boss-drawn`), full sculpt (24,933,
  `?perf=boss-full`). Started at under 18 % machine load, other work came and went.
- **fps, median (all runs):** light 11.4 (37.0 / 6.6 / 11.4), drawn 11.4
  (10.3 / 11.4 / 29.8), full 11.2 (5.2 / 11.3 / 11.2). The spread within one
  model is far larger than any gap between them: neither a win nor a loss shown.
- **Longest frame on entering the boss room:** light 417-584 ms, drawn
  550-900 ms, full 483-817 ms. The stall is there WITHOUT a sculpt too, so
  the sculpt is not its cause. The bench enters by the trailer seam
  (`enterBoss`), which may add to it. Cause not looked into.
- **Open:** the same on a real weak phone, or an idle machine.

## 2026-12-23 — The stall on entering the boss room: fixed (KEPT)

- **Cause:** `startBoss` starts the boss's song, and a song's first start made
  its reverb on the spot: 270k samples of decaying noise, then the browser's
  own set-up of the convolver. 107-440 ms in one frame at 4x CPU, by far the
  largest cost of the entrance. The rotation's hand-over to the next song in
  mid-level paid the same.
- **Fix:** the songs that may start next (the boss's, the next in the rotation)
  are prepared in 4 ms slices from the moment the mission's music starts, and
  the convolver is built once and kept. The samples are identical (test:
  songWarm). A song that starts too early finishes the rest on the spot.
- **Measured** (tutorial seam `enterBoss`, HW, 4x, `tier=weak`, a real tap
  first: without one the browser keeps the audio locked and nothing is
  prepared): longest frame before 150 / 232 / 234 / 518 ms, after 102 / 116 ms;
  `startBoss` before 107-282 ms, after too small to show in the profile.
- **Left:** one small effect shader (fog, double-sided) still compiles during
  the entrance, 10-15 ms.

## 2026-12-23 — A light Vex ship on weak devices: fewer triangles, no fps gain shown (KEPT)

- **Change:** `deviceTier() === 'weak'` builds Vex's ship from few-sided parts:
  3,988 triangles as drawn (outline included), before 12,608 on a weak device
  (17,822 on the others, unchanged). Same silhouette, colours, lights and belly
  lens. In the tutorial's opening, the encore over the Crossing hall and the
  Blaze yard's drop. `?perf=ship-legacy` gives weak the full one back.
- **Method:** the opening's frame held still, 800x360, `tier=weak&kitdetail=0.6`,
  drawn with the ship shown and hidden in turn, the pixels read back each time;
  median of 150 pairs (HW GL) and 31 pairs (software GL). One run per arm.
- **Triangles in that frame (HW):** the ship was 12,608 of 74,057, now 3,988 of
  74,573 (the two runs caught slightly different moments).
- **Time the ship adds to a frame:** HW 0.0 ms with either ship; software GL
  +1.2 ms with the light one, -0.4 ms with the full one: both inside the noise.
  So the ship was not what holds the first rooms' frame rate down.
- **Correction (same day):** `?tier=weak` does not make `deviceClass()` weak,
  so the frame above still had the room trim and the full city traffic. As a
  real weak device (2 GB, 2 cores reported), the opening's frame is 35,274
  triangles; the ship's 8,620 fewer are about 20 % of it.
- **Kept** for the triangles (a phone's tile-based GPU pays for them in a way
  this machine does not show). **Open:** a real weak phone.

## 2026-12-23 — Census: room 0 on a real weak device (deviceMemory 2, 2 cores)

Every draw call of a frame, by the object that owns it (outline included), 800x360.
`?tier=weak` alone is NOT a weak device: 74k-102k triangles in the same room.

| Opening (ship over the pad) | triangles |
|---|---|
| Scrap pup | 8,364 |
| Arm cannon | 4,576 |
| The two dropped drones | 4,528 |
| Vex's ship (light) | 3,988 |
| Doors and their frames | 2,794 |
| Landing pad | 2,676 |
| Spy cam (a Rotor Drone rig) | 2,264 |
| City (skyline 1,078, taxi 952) | 2,030 |
| Atlas | 1,996 |
| Room (walls, floor, dressing) | 794 |
| Sky dome | 720 |
| Heal capsule | 384 |
| Lesson boards, shadow, flares | 160 |
| **Sum** | **35,274** (14,048 of it outlines, 75 draws) |

Once the ship is gone and the pup and Atlas are out of view: 18,957, 31 draws.

## 2026-12-23 — The scrap pup sculpted: 7,090 / 3,139 triangles in 3 draws (kept)

Made in Blender (tools/blender/scrap_pup.py), one skinned body and one outline.
Triangles as drawn, outline included:

| Pup | triangles | draws |
|---|---|---|
| Drawn in code, strong and medium | 29,012 | 14 |
| Drawn in code, weak | 8,364 | 14 |
| **Sculpt, strong** | **7,090** | 3 |
| **Sculpt, medium and weak** | **3,139** | 3 |

- The wheels and the chains are bones (each run and each end of lugs one bone
  that moves on by under a step and starts over): no vertex is rewritten on the
  CPU. One pose, desktop: 17.4 us before, 2.2 us now (without the skeleton's own
  matrix update, which three.js does while drawing).
- The exporter drops what no pose shows from any side (`SEEN` in
  tools/blender/export_sculpt.py): undersides, behind the belts, between wheels.
- Room 0's opening on an imitated weak device: 35,274 -> 30,373 triangles, 75 -> 64
  draws (measured at 3,463, before its feet went). No frame rate was measured on a real weak phone.
- Baseline arm: `?perf=pup-drawn`; `?perf=pup-legacy` is still 2.6.2's.

## 2026-12-23 — Ink lines on a light build's bare walls (kept, owner's wish)

- A light build leaves out the walls' trim, and the trim carried their outline:
  no line on any wall. `world/wallInk.ts` draws the lines alone (top edge, foot,
  corners), runs joined: 56 triangles and one draw in the tutorial's room 0,
  where trim and outline are about 25,000.
- On a weak device they are drawn only above 20 fps (the outline watchdog's
  first 3 s of play). The quality ladder now takes a weak device's outlines at
  20 fps, not 35; every other device is unchanged.
- Baseline arm: `?perf=ink-legacy`. Frame time not measured on a real phone.

## 2026-12-23 — The Scrapyard Master sculpted, his clones too (kept)

Triangles as built, outline included:

| | strong | weak |
|---|---|---|
| Boss, drawn in code | 14,200 | 5,424 |
| **Boss, sculpt** | **19,966** | **9,087** |
| Each of his two clones, drawn | 14,200 | 5,424 |
| **Each clone, sculpt (`small/`)** | **4,341** | **4,341** |
| **The three together** | 42,600 -> **28,648** | 16,272 -> **17,769** |

- The tutorial's Shield hall, where he stands from the start, on an imitated weak
  device (median of 12 frames, facing him): 75,208 -> 78,271 triangles, 80 -> 81 draws.
- The clones' file (82 KB) comes only with a mission he fights in, not the tutorial.
- Baseline arm: `?perf=boss-drawn`. No frame rate was measured on a real weak phone.

## 2026-12-23 — The Volt Master sculpted, his lightning drawn in shaders (kept)

- Him: 23,938 triangles strong, 9,987 weak (his crackling hands included).
- A frame facing him in his arena on a weak device (800x360, `deviceMemory` 2):
  49,877 triangles in 59 draws; with a Volt Ring running 52,581 in 62 (at most
  55,533 in 63).
- The arcs jag in the vertex shader from a clock: nothing is uploaded per
  frame, all orbs share one geometry and material. Frame time on a real weak
  phone is not measured.

## 2026-12-23 — The Gale Master sculpted, his wind drawn in shaders (kept)

- Him: 24,926 triangles strong, 9,941 weak. (The drawn one on a weak device:
  7,142, so the new one costs 2,800 more there.)
- A frame facing him in his arena on a weak device (800x360, `deviceMemory` 2):
  97,866 triangles in 127 draws; with `?perf=boss-drawn` 95,067 in 127. With him
  hidden it is still 83,580 in 114: the open-air arena is the weight here, twice
  the Volt arena's whole frame (49,877). Not touched; a candidate.
- Wind ring, tornadoes and blades move in the vertex shader; a feather is kept
  under 1,500 triangles (tested), fifteen fly at once. Frame time on a real
  weak phone is not measured.

## 2026-12-23 — The Rotor Master sculpted; light bosses for slow medium devices (kept)

- Him: 24,106 triangles strong, 9,856 weak.
- Weak device in his arena, per frame: 87,261 triangles in 96 draws at rest. At
  the carpet bomb's peak (24 bombs) 165 draws, 127 without the bombs' halo
  and, on a weak device, without their outline.
- New rule (`engine/lightModels.ts`): a medium device under 35 fps in two 5 s
  windows running gets the light sculpts from the next level on.
- What that saves on a medium device with lite decor, facing the boss at
  1280x720: Rotor arena 226,798 -> 212,548 triangles (-6 %), Blaze arena
  173,291 -> 158,370 (-9 %), draws unchanged. The arena is the weight, not the
  boss: the gain in frame rate will be small. Not measured on a real device.
- The whole rule was run once in the game: a medium device held at 31 fps was
  found after 12 s and loaded the light one at the next start; a strong one
  held at the same rate kept the full one.

## 2026-12-23 — The open-sky levels lighter: city, clouds, far ink (kept, owner's wish)

- Asked: the Rotor arena's sky city is probably the weight. Measured in the
  arena, average of four directions, 1280x720, boss 7 m away, triangles a frame:

  | tier | before | after | of it the city, before | after |
  |---|---|---|---|---|
  | strong | 520,314 | 442,486 | 54,229 | 48,865 |
  | medium, lite decor | 234,982 | 202,011 | 53,277 | 19,876 |
  | weak | 93,703 | 76,219 | 5,277 | 2,200 |

- So the city was a tenth on a strong device, a quarter on a medium one, a
  twentieth on a weak one. The rest is the level itself, seen across the open
  sky: far rooms and their ink outline (314k on strong), machines, doors.
- City: 70 / 40 / 30 / 12 % of the buildings (strong / medium / low / weak),
  fewer vehicles, plain boxes for vehicles off strong, and there the sea of
  clouds is ONE plane of two triangles, its swell drawn in the shader.
  Baseline arm: `?perf=opensky-legacy`.
- Ink: neither rooms nor machines draw their outline past 40 m, where 2.5 cm of
  it are under half a pixel at 1080p. In every level. Baseline arm:
  `?perf=ink-far`.
- Counts move by a few percent between runs (machines walk, doors open). Frame
  time on a real device is not measured.
- Left: the doors (about 47k on strong and medium, outline included) and the
  far rooms' own decor (164k on strong).

## 2026-12-23 — The Drill Master sculpted, his broken ground (kept)

- Him: 21,514 triangles strong, 8,803 weak.
- His arena in a fight at 1280x720, a frame, the dearest moment of each attack:

  | | strong | weak |
  |---|---|---|
  | the dive into the floor (hole, stones) | 170,452 tris, 80 draws | 46,254, 67 |
  | the flight, drill first | 174,042, 80 | 46,472, 68 |
  | quake (first ring) | 184,918, 82 | 48,289, 83 |
  | roar | 201,402, 94 | 52,872, 88 |

- The ring's slabs and stones are one geometry, moved in the shader; weak devices
  get half of them and no ink. The cheapest of the Masters' arenas so far: it is
  closed, nothing is seen past its walls. Not measured on a real device.

## 2026-12-23 — The Lab hall's holograms from the light models (kept, owner's wish)

- All ten Masters' holograms on every device: 184,106 -> 74,105 triangles of
  models (-60 %), 4.3 -> 1.7 MB to fetch for the hall. Drawn twice each (depth,
  then light), so up to 220k triangles a frame less when all are in view.
  Weak devices had the light ones before. Counted from the files, no frame rate measured.
- Dr. Vex over the gate as well: 40,754 -> 8,491.

## 2026-12-23 — Dr. Vex's projection under his ship from the light sculpt (kept)

- The tutorial's Crossing hall, the 9 s he is up: strong 82,244 -> 17,718
  triangles a frame (depth pass and cone included), weak and medium 17,606 ->
  9,227 (no depth pass, as before). One more file for the tutorial, 231 KB,
  next to the Scrapper's; not here within 5 s: the pod drawn in code. Counted in
  the running game, no frame rate measured.
- In the Fortress he is 18,633 triangles with the outline (drawn: 69,262), 10,350 light.

## 2026-12-24 — The Crimson and the Steel Hound sculpted (kept)

- Behind VITE_APP_HD_BOSSES. Per model with its outline: the Crimson 67,056 ->
  14,798 (light 8,250), the hound 25,548 -> 14,574 (light 8,977).
- Per frame at 1280x720 on the desktop GPU, 5 s of the fight each, median:
  | room | drawn | full | light |
  |---|---|---|---|
  | Tutorial, the window show | 338,318 triangles, 88 draws | 275,086, 88 | 263,339, 88 |
  | Blaze challenge room | 194,006, 56 | 183,032, 55 | 176,283, 58 |
- Frame time the same within the noise (1.2-1.6 ms, uncapped): this GPU is not
  held up by triangles. Not measured on a weak or a real medium device.
- The hound's new fire (jet, smoke, burning floor, embers) is puffs moved in the
  vertex shader: one draw each, only while it burns, half the puffs on low quality.

## 2026-12-24 — Flux, his cannon and the Shade sculpted (kept)

- Behind VITE_APP_HD_BOSSES; `?perf=flux-drawn` is the drawn arm. Per model with
  its outline: Flux about 41k -> 19,967 (light 8,615), the Shade 41k -> 18,952
  (weak devices: 5k drawn -> 4.5k sculpted), the cannon in the first-person view 5,111.
- Triangles a frame at 1280x720 on the desktop GPU, median:
  | scene | drawn | full | weak device |
  |---|---|---|---|
  | Lab hall, behind Flux | 547,348 | 525,319 | 513,967 (drawn 547,348) |
  | Exit run | 126,907, 46 draws | 105,638, 45 | 93,526 (drawn 126,699) |
- Frame time in the exit run 1.2 -> 1.4 ms, uncapped, one run each: within the
  noise of this GPU. Not measured on a real weak or medium device. "Weak" is
  `?tier=weak`, which pins the models, not the level's own cuts.
- To fetch: 328 KB (light 144) for him, 81 KB for the cannon, a weak device 65 KB
  for the Shade. In the Lab he starts drawn and steps into the sculpt as it lands.

## 2026-12-24 — The Icebreaker Brute sculpted, its ice, Blaze's fire (kept)

- Behind VITE_APP_HD_BOSSES; `?perf=boss-drawn` is the drawn one. The brute with
  its outline: 26,724 -> 19,986 (weak device 17,004 -> 8,808).
- The Cryo challenge room on the desktop GPU, 5 s of the fight each, uncapped:
  | device | triangles a frame, drawn -> sculpted | draws | median frame |
  |---|---|---|---|
  | strong, 1280x720 | 168,498 -> 162,463 | 45 -> 45 | 2.2-3.5 ms -> 2.8-4.3 ms (3 runs each) |
  | weak setting, 844x390 | 44,293 -> 36,200 | 37 -> 35 | 3.5 -> 2.6 ms (1 run) |
  | medium setting, light models | - -> 140,339 | 48 | 3.1 ms (1 run) |
- The strong runs overlap and swing by half from run to run: no verdict on frame
  time there. Not measured on a real weak or medium device.
- Its ice: all standing spikes are one instanced draw (and one for the ink),
  where each was three draws before; half as many on low quality. Shards never
  change, the vertex shader throws them. All of it is drawn once out of sight at
  its entrance, so nothing compiles in the fight.
- The Blaze Master 24,734 (light 10,203). The fire in his cannon: one draw of 80
  puffs (40 on low quality), moved in the vertex shader.

## 2026-12-24 — The Arc Spider sculpted, its lightning and webs (kept)

- Behind VITE_APP_HD_BOSSES; `?perf=boss-drawn` is the drawn one. The spider with
  its outline: 20,304 -> 18,013 (weak device 9,772 -> 7,812).
- The Volt challenge room on the desktop GPU, 12 s of all three attacks in turn, 1 run each:
  | device | triangles a frame, before -> after | draws |
  |---|---|---|
  | strong, 1280x720 | 159,970 -> 166,497 | 63 -> 65 |
  | weak setting, 844x390 | 40,925 -> 39,035 | 53 -> 55 |
- No verdict on frame time before -> after: other jobs came on in between, and the
  room was as slow with the new effects hidden. So the effects alone, shown and
  hidden in turn every 0.6 s of one 24 s run, at their worst (three pylons, three live lines):
  | device | median frame, hidden -> shown | draws |
  |---|---|---|
  | strong | 2.5 -> 2.7 ms | 49 -> 64 |
  | weak setting | 1.7 -> 1.8 ms | 39 -> 54 |
- First version: a pylon's foot and its coil drawn apart, 21 draws, +0.8-0.9 ms.
  Merged (three draws a pylon): 15. The old fence took 30.
- Not measured on a real weak or medium device.

## 2026-12-24 — The Lodestone Golem sculpted, its field (kept)

- Behind VITE_APP_HD_BOSSES; `?perf=boss-drawn` is the drawn one (with the same new
  effects). The golem with its outline: 18,980 -> 16,730 (weak device 7,926).
- The Magnet challenge room on the desktop GPU, uncapped, 9 s of its attacks in turn, one run at a time:
  | device | model | median frame, each run | triangles a frame | draws |
  |---|---|---|---|---|
  | strong, 1280x720 | drawn | 2.2, 2.1, 2.0 ms | 127-129k | 37 |
  | strong | sculpted | 2.8, 2.4, 2.0 ms | 128k | 37 |
  | weak setting | drawn | 1.5, 2.2, 2.2 ms | 23-24k | 26-27 |
  | weak setting | sculpted, light | 2.0, 2.8, 2.3, 2.3 ms | 23k | 26-27 |
  The runs differ among themselves as much as the models do: no difference shown.
- The effects alone, shown and hidden in turn every 0.6 s of one 14 s run (pull and fling):
  strong 2.6 -> 2.6 ms, weak setting 2.0 -> 2.1 ms; at most 40 and 28 draws in a frame.
- Not measured on a real weak or medium device.

## 2026-12-24 — The Burrow Wyrm sculpted, its broken ground (kept)

- Behind VITE_APP_HD_BOSSES; `?perf=boss-drawn` is the drawn one (with the same new
  effects). The wyrm with its outline: 23,100 -> 18,763 (weak device 8,973).
- The Deep Mine challenge room on the desktop GPU, uncapped, 9 s of its attacks in turn, one run at a time:
  | device | model | median frame, each run | triangles a frame | draws |
  |---|---|---|---|---|
  | strong, 1280x720 | drawn | 2.0, 3.0, 4.2 ms | 155k | 51 |
  | strong | sculpted | 2.0, 3.3, 3.2 ms | 143-152k | 46-51 |
  | weak setting | drawn | 2.0, 2.3, 2.2 ms | 32k | 36 |
  | weak setting | sculpted, light | 1.9, 2.1, 3.6 ms | 30-31k | 36-37 |
  The runs differ among themselves more than the models do: no difference shown.
- The effects alone (holes, mound, furrow, eruption), shown and hidden in turn every 0.6 s of one 14 s run:
  strong 2.9 -> 3.3 ms, 47 -> 58 draws (70 at most in a frame); weak setting 3.4 -> 3.6 ms, 35 -> 42 draws (55 at most).
- Buried, a machine is not drawn, so its pose does not run: the ground is moved on by the fight there.
- Not measured on a real weak or medium device.

## 2026-12-24 — The Puffer Matriarch sculpted, her water (kept)

- Behind VITE_APP_HD_BOSSES; `?perf=boss-drawn` is the drawn one (with the same new
  water). The puffer with her outline: 23,100 -> 18,814 (weak device 8,722).
- The Tidewater Locks challenge room on the desktop GPU, uncapped, 9 s of her attacks in turn, one run at a time:
  | device | model | median frame, each run | triangles a frame | draws |
  |---|---|---|---|---|
  | strong, 1280x720 | drawn | 2.8, 2.5, 1.9 ms | 169-170k | 52-53 |
  | strong | sculpted | 1.8, 2.1, 1.3 ms | 143-166k | 53-55 |
  | weak setting | drawn | 2.4, 1.6, 1.4 ms | 40-42k | 42-44 |
  | weak setting | sculpted, light | 2.6, 2.1, 1.5 ms | 37-38k | 42-43 |
  The runs differ among themselves as much as the models do: no difference shown.
- Her water alone (jet, breakers, pool, wet floor), shown and hidden in turn every 0.6 s of one 14 s run:
  strong 2.1 -> 2.1 ms, 51 -> 54 draws (84 at most in a frame); weak setting 2.7 -> 2.5 ms, 42 -> 46 draws (73 at most).
- Not measured on a real weak or medium device.

## 2026-12-24 — The buster's plasma redrawn (kept)

- New look for the shots, their bursts and the charge at the muzzle (`fx/plasma.ts`): everything in the shaders, no
  buffer is written while a shot flies. Old and new measured with the same script, one after the other (the old code is gone, no flag).
- Four Overload shots (two perfect) held 3-5 m in front of the eye, shown and hidden in turn every 0.4 s, dev server:
  | | draws | triangles | cost |
  |---|---|---|---|
  | strong, 1280x720 | 28 -> 16 | 4,360 -> 5,144 | 0.58 -> 0.09 ms |
  | weak setting, 800x360 | 28 -> 12 | 5,496 -> 6,088 | 0.41 -> 0.15 ms |
- The Overload's charge held at the muzzle against an idle arm: +2 draws, +1,150 triangles, 0.10 ms (both settings).
- Shaders linked by the first charge and the first three charged shots: 0 (four shots, five bursts and the charge
  are in the scene from the start, hidden).
- A weak device goes without the lightning, the light on the floor and a quick shot's streak.
- Not measured on a real phone.

## 2026-12-24 — The boss ready before his door opens (kept)

- Seen by the owner: a hitch on entering a boss room since the sculpts. Two causes, `?perf=bosswarm-legacy` brings both back:
  1. The loading screen uploaded the boss, then the objective card's portrait (and a cameo) freed the geometry its rig
     shares with him: all of him went up again in the frame he appeared. Now a shared sculpt is never freed by a rig
     that is done with (`dropGeometry`), and at 30 m from the boss door he and his effects are drawn once off screen,
     one mesh a frame (`sim/bossWarm.ts`).
  2. See-through double-sided things are drawn in one pass, set as each is first SEEN, so the loading screen compiled
     the two-pass shaders of everything hidden, and the real ones linked mid-play. Set before the compile now, and a
     room built during play gets its screen shaders as well (`engine/compileAhead.ts`).
- Counted from the entrance on (exact, all runs alike):
  | boss room | uploaded in the entrance frame | shaders linked after it | shader programs in all |
  |---|---|---|---|
  | Gale | 1,033 -> 0 KB | 3 -> 0 | 104 -> 82 |
  | Blaze | 956 -> 5 KB | 0 -> 0 | - |
  | Scrapper | 0.9 MB of him -> 0 | 1 -> 0 | 154 -> 131 |
  Cryo, Volt, Magnet, Tide, Neon, Rotor, Drill, Fortress: nothing of the boss left to upload.
- The Scrapper's two called-in Scraplings are still built when he calls them, 2 s into the fight (1.2 MB): not touched.
- Frame times NOT shown to be better: at 4x CPU the entrance frame ran 78-315 ms before and 14-336 ms after, on a
  machine other sessions were loading (medians 19-573 ms). To repeat on a quiet one, and on a phone.

## 2026-12-24 — The Warden sculpted: the first ordinary machine (kept)

- Behind VITE_APP_HD_BOSSES; `?perf=boss-drawn` is the drawn one. A Warden with its outline:
  7,396 -> 4,459 (weak device: light version, 1,895). All of a colour share one geometry.
- Four Wardens in one fixed view of Vex Fortress on the desktop GPU, uncapped, shown and hidden in
  turn every 0.5 s of a 16 s run, two runs each, one at a time (trimmed means):
  | device | model | shown minus hidden, each run | triangles they add | draws |
  |---|---|---|---|---|
  | strong, 1280x720 | drawn | +0.23, +0.21 ms | 27.5k | 12 |
  | strong | sculpted | +0.08, +0.14 ms | 14.6-16.7k | 12 |
  | weak setting, 800x360 | drawn | +0.25, +0.23 ms | 10.9k | 12 |
  | weak setting | sculpted, light | +0.06, +0.13 ms | 7.6k | 12 |
  Cheaper than the drawn one on both.
- Not measured on a real weak or medium device.

## 2026-12-24 — The Sentinel Prototype sculpted, its fire, homing missiles (kept)

- Behind VITE_APP_HD_BOSSES; `?perf=boss-drawn` is the drawn one (with the same new fire and
  missiles). The Sentinel with its outline: 23,792 -> 19,822 (weak device: light version, 8,989).
- Vex Fortress's challenge room on the desktop GPU, uncapped, its three attacks in turn; one fixed
  view, the boss shown and hidden in turn every 0.5 s of a 20 s run (trimmed means):
  | device | model | shown minus hidden, each run | draws it adds |
  |---|---|---|---|
  | strong, 1280x720 | drawn | +0.22, +0.11 ms | 3 |
  | strong | sculpted, glass drawn twice | +0.64, +0.67 ms | 9 |
  | strong | sculpted, glass drawn once (kept) | +0.32 ms (one run) | 6 |
  | weak setting | drawn | +0.08 ms | 3 |
  | weak setting | sculpted, light | +0.24 ms | 3 |
  The panes in its drones' shields are see-through and two-sided: three.js drew each twice, back
  then front. A flat pane needs one pass (`forceSinglePass`). Other programs were running (about
  half the CPU busy), so read differences under 0.2 ms as none.
- Its fire alone (arc, beam, burnt line, craters, splinters), shown and hidden the same way:
  strong 4.68 -> 5.10 ms, 57 -> 59 draws; weak setting 3.43 -> 3.43 ms, 44 -> 46 draws.
- Not measured on a real weak or medium device.

## 2026-12-24 — The Saw Gyro sculpted, its light, a new attack (kept)

- Behind VITE_APP_HD_BOSSES; `?perf=boss-drawn` is the drawn one (with the same new light and
  moves). The Gyro with its outline: 15,824 -> 18,675 (weak device: light version, 8,723).
- Rotor Run's challenge room on the desktop GPU, uncapped, its three attacks in turn. Whole-frame
  medians said nothing: the same setting gave 2.4-3.0 ms and the view 48-452k triangles, and the
  room WITHOUT the boss swung from 2.9 to 7.3 ms from run to run. So: one fixed view, the boss shown
  and hidden in turn every 0.5 s of a 20 s run; what it costs is the difference (trimmed means):
  | device | model | shown minus hidden, each run | triangles a frame it adds |
  |---|---|---|---|
  | strong, 1280x720 | drawn | -0.12, +0.15 ms | 16k |
  | strong | sculpted | -0.11, -0.19 ms | 19k |
  | weak setting | drawn | +0.05, +0.13, -0.04 ms | 7-8k |
  | weak setting | sculpted, light | +0.26, +0.24, +0.03 ms | 9-10k |
  Nothing to see on a strong device; the light one costs about 0.1 ms more than the drawn one.
- Its light alone (lanes, groove, rings, wind), shown and hidden in turn in one 16 s run:
  strong 2.4 -> 2.6 ms, 77 -> 80 draws; weak setting 2.6 -> 2.7 ms, 127 -> 131 draws.
- Not measured on a real weak or medium device.

## 2026-12-24 — The Glitch Stalker sculpted, its light, two new moves (kept)

- Behind VITE_APP_HD_BOSSES; `?perf=boss-drawn` is the drawn one (with the same new
  light and moves). The stalker with its outline: 17,752 -> 15,618 (weak device 7,500 -> 8,860).
- The Blackout Boulevard challenge room on the desktop GPU, uncapped, 12 s of its five attacks in turn, one run at a time:
  | device | model | median frame, each run | triangles a frame | draws |
  |---|---|---|---|---|
  | strong, 1280x720 | drawn | 1.4, 1.8, 1.5 ms | 125-140k | 36 |
  | strong | sculpted | 1.7, 1.4, 2.0 ms | 161k | 36-38 |
  | weak setting | drawn | 1.1, 1.2, 1.2 ms | 27k | 25-26 |
  | weak setting | sculpted, light, holograms drawn twice | 1.3, 1.8, 1.3 ms | 23-44k | 26-44 |
  | weak setting | sculpted, light, holograms drawn once (kept) | 1.2, 1.2 ms | 31k | 25 |
  No difference shown on a strong device. On a weak one the holograms' depth pass (it keeps
  their insides dark) cost 12k triangles: there they are drawn once, a little dimmer.
- Its light alone (static, ring, laser curtains, track), shown and hidden in turn every 0.6 s of one 16 s run:
  strong 1.4 -> 1.4 ms, 44 -> 52 draws; weak setting 1.2 -> 1.3 ms, 42 -> 44 draws. The whole grid is one draw.
- Not measured on a real weak or medium device.

## 2026-12-24 — The machines' shots as plasma, the new tell ring (kept)

- Dev server, desktop GPU, uncapped; twelve red shots held in view as the old core and glow, as plasma,
  and hidden, in turn every 0.12 s of one 20 s run (means):
  | setting | old | plasma |
  |---|---|---|
  | strong, 1280x720 | 24 draws, 0.07 ms | 24 draws, 0.07 ms |
  | weak, 800x360 | 24 draws, 0.08 ms | 24 draws, 0.06 ms |
  They come head on, so they have no wake (it would be a third draw each).
- Six tells at once: 6 draws (one each, as before), 0.00 ms strong, 0.02 ms weak.
- Two earlier runs of this were thrown away: the shots stood out of view, and cost nothing.
- Not measured on a real weak or medium device.

## 2026-12-24 — One pen for every mark on the floor (kept)

- One quad and one shared shader for a disc, a cone, a lane or a sweep; before, a disc was a ring and a fill.
  Dev server, desktop GPU, uncapped; eight marks held in view as new, as old and hidden, in turn every
  0.12 s of one 18 s run (means):
  | setting | old | new |
  |---|---|---|
  | strong, 1280x720 | 16 draws, 0.07 ms | 8 draws, 0.04 ms |
  | weak, 800x360 | 16 draws, 0.06 ms | 8 draws, 0.05 ms |
  The old ones are eight discs built again for the test; the new ones are six discs and two lanes.
- The time is near what this can tell apart; the draws are exact.
- Not measured on a real weak or medium device.

## 2026-12-24 — The Bulwark sculpted (kept)

- Behind VITE_APP_HD_BOSSES; `?perf=boss-drawn` is the drawn one. A Bulwark with its outline:
  12,312 -> 4,995 (weak device: light version, 2,273). All of a colour share one geometry.
- Four Bulwarks in one fixed view of Rotor Run on the desktop GPU, uncapped, shown and hidden in
  turn every 0.5 s of a 14 s run, two runs each, one at a time (trimmed means):
  | device | model | shown minus hidden, each run | triangles they add | draws |
  |---|---|---|---|---|
  | strong, 1280x720 | drawn | +0.11, +0.14 ms | 48-49k | 11-12 |
  | strong | sculpted | +0.12, +0.10 ms | 15-20k | 11-13 |
  | weak setting, 800x360 | drawn | +0.10, +0.13 ms | 18.4k | 12 |
  | weak setting | sculpted, light | +0.06, +0.05 ms | 9.1k | 11-12 |
  No difference in time shown on a strong device, cheaper on the weak setting.
- A first set of runs was thrown away: the Bulwarks stood out of view, and cost nothing.
- Not measured on a real weak or medium device.

## The city model, rebuilt from flat faces (2026-12-25)

- Asked for by the owner as a better-looking city that costs no more than half as much again. Triangles, counted from the
  geometry (instances included):
  | where | before | after |
  |---|---|---|
  | intro, debrief, ending | 183,410 | 52,727 |
  | the same on a weak device | 117,782 | 29,655 |
  | the lab's hologram | 75,308 | 24,969 |
- Rounded boxes and spheres gave way to bevelled blocks, columns and domes with few sides; windows are drawn on the
  walls, not modelled. `tests/game/cityModel.test.ts` holds the numbers.
- Frame time not measured.

## 2026-12-25 — A light build's share of the wall decoration (kept, owner's wish)

- About 40 % of the wall decoration is back on a light build that runs above
  25 fps with it, outline included (`world/wallTrim.ts`): every wall top's cap,
  joined along the wall; posts on true corners only; two in five of the pipes,
  light strips and wall props. No baseboards, storey bands or floor props.
- Merged behind the room's other decoration, hidden by draw range: no draw call.
- Median frame of an imitated weak device (800x360, `deviceMemory` 2), triangles:

| | bare | with the share | full |
|---|---|---|---|
| Tutorial, room 0 | 97,128 | 107,042 | 142,824 |
| Tutorial, room 2 | 122,477 | 137,865 | 193,073 |
| Tutorial, room 6 | 64,275 | 75,167 | 119,063 |
| Volt, room 0 | 53,225 | 57,777 | 75,211 |
| Volt, room 6 | 98,481 | 103,057 | 123,717 |

- Frame time bare and with it in turn, on the desktop GPU: no difference to be
  told from noise (tutorial 5.2-9.6 ms). Not measured on a real weak phone.
- Who keeps it (`engine/trimWatch.ts`): the first 3 s of play on a weak device,
  then every 5 s window on any light build, two in a row at 25 fps or less.
  Dropped: hidden at once, not built for a week.
- Baseline arm: `?perf=trim-legacy`; `?perf=trim-keep` keeps it at any frame rate.

## 2026-12-25 — The Glow Stalker and the Grand Master Bot sculpted (kept)

- Behind VITE_APP_HD_BOSSES; `?perf=boss-drawn` is the drawn one. Desktop GPU, uncapped, each shown and
  hidden in turn every 0.5 s of a 12-14 s run, two runs each, one at a time (trimmed means), other work
  on the machine meanwhile. "Weak" is the weak setting on the same machine, 800x360.
- Four Stalkers in one fixed view of the Blackout Boulevard (triangles with the outline: drawn 6,112,
  sculpted 4,396, light 2,441):
  | device | model | shown minus hidden, each run | triangles they add | draws |
  |---|---|---|---|---|
  | strong, 1280x720 | drawn | +0.60, +0.55 ms | 22-23k | 12 |
  | strong | sculpted | +0.46, +0.66 ms | 18-19k | 12 |
  | weak | drawn | +0.54, +0.56 ms | 8.4k | 12 |
  | weak | sculpted, light | +0.78, +0.66 ms | 9.8k | 12 |
  Strong: no difference to be told from noise. Weak: 1.4k triangles more for four of them (the drawn one is
  built coarser there), perhaps 0.1-0.2 ms.
- The Grand Master Bot whole, on the Fortress's roof, 11 m in front of Flux:
  | device | model | shown minus hidden, each run | triangles it adds | draws |
  |---|---|---|---|---|
  | strong | drawn | +0.59, +0.53 ms | 63-65k | 25 |
  | strong | sculpted | +0.44, +0.60 ms | 38k | 7 |
  | weak | drawn | +0.56, +0.51 ms | 29k | 26 |
  | weak | sculpted, light | +0.47, +0.51 ms | 15k | 7 |
  Fewer triangles and draws on both; the time is the same within the noise.
- Download: a Fortress mission no longer fetches the eight Masters the old giant wore pieces of. Its bosses:
  4.9 MB -> 2.0 MB, on a weak device 2.1 MB -> 0.9 MB, the giant included (before compression).
- Not measured on a real weak or medium device.

## 2026-12-26 — No shader built during play (#242, kept)

- Question: do the many new sculpts load during play and cause hitches? Every level walked room by room
  (teleport, foes awake, the boss last), counting shader links, buffer and texture uploads, downloads, long tasks.
- Downloads during play: no model and no texture atlas, only voice lines (5-16 kB) and the mini-boss face (~10 kB).
- The hitches were shader links. three.js builds a second program for anything drawn into a render target
  (linear colour): the boss warm-up, the room uploads and the portrait all paid for programs the screen never uses.
  The rest: mini-boss effects made at their entrance, a pooled shot's sprite, a Guardroid's flung scrap.
- Change: off-screen targets that take the screen's programs (`screenTarget`), effects and shots made with the mission
  and hidden, small files read ahead. Baseline arm: `?perf=twinwarm-legacy`.
- Desktop 1280x720, headless on the GPU, one run per arm, other work on the machine:
  | level | programs at start -> end, before | after | links before | worst long tasks before | after |
  |---|---|---|---|---|---|
  | Neon | 105 -> 116 | 66 -> 66 | 11 | 658 ms (mini-boss), 228 ms (boss warm-up) | 128 ms |
  | Fortress | 139 -> 168 | 97 -> 97 | 29 | 637, 454, 421 ms | 79 ms |
  The other nine story levels after the change: 0 to 2 links each. Those came from the pooled shot sprite and the
  flung scrap; with both fixed, Blaze, Tide, Magnet, Scrapyard and
  Fortress were walked again and had none.
- The cost of a frame is the same: phone size at 3x, three Fortress rooms, two runs each arm in turn: 3.4-4.0 ms
  before and after in the heaviest, same draws and triangles within the foes' movement.
- Frames of 100 ms and more remain in these runs with no game code running in them. The machine was busy with other
  programs, so they are not explained for certain. A phone walk at 4x CPU was too noisy to compare.
- Not measured on a real weak or medium device.

## 2026-12-26 — The round hall's duel in place of the glass arena (#236, kept)

The red hero and the Steel Hound fight in the room itself now, no arena behind
glass. Shown and hidden in turn within one run, uncapped frame rate, dev
server, desktop card (so: the cost of the pair, not a phone's frame time):

| tier | frames | hidden | shown | the duel | triangles | draws |
| --- | --- | --- | --- | --- | --- | --- |
| strong, run 1 | 1,040 | 5.02 ms | 5.68 ms | 0.66 ms | 29,740 | 9 |
| strong, run 2 | 842 | 6.20 ms | 6.94 ms | 0.74 ms | 29,784 | 9 |
| weak, run 1 | 1,147 | 4.03 ms | 4.65 ms | 0.62 ms | 12,898 | 7 |

The weak tier wears both light models. It lasts about 8 s.
A second weak run gave no result. Not measured on a real phone.

## 2026-12-26 — The wait after the intro on slow devices (kept, small gain)

- Question: two Poki recordings of 3.1.1 left within seconds. An Adreno 506 phone (1-5 fps) and an Iris Xe
  laptop (15-18 fps).
- What the recordings show: the phone skipped the intro at 1.9 s and `mission_start` came at 20.2 s. In between it
  stood on one frozen picture. The tutorial was still being built behind the opaque loading screen, with 12 ms of
  each 200-300 ms frame, while the finished intro scene was still drawn at full resolution underneath. The laptop waited
  4-6 s the same way, then played with Vex's ship at 12-27 fps.
- Changes: nothing is drawn while the loading screen covers it; a level build takes half of a slow frame (up to
  80 ms) instead of 12 ms; the outline's thickness measure does the same sum on plain arrays; no Vex ship, no
  projection and no drop drones on the weak class or after an intro under 24 fps; such a device also starts the
  first level on the first quality rung. Baseline arms: `?perf=cover-legacy`, `ship-weak-legacy`.
- Measured: production build, headless on the desktop GPU, CPU throttled 4x from the intro's start, phone size
  640x294 at 2x, weak class, arms in turn, 14 runs each, another project's jobs on the machine. Medians (range):
  | | before | after |
  |---|---|---|
  | intro start to playable | 13.8 s (6.5-44.1) | 12.4 s (6.5-19.3) |
  | wait on the loading screen | 8.3 s | 6.8 s |
  | fps on the loading screen | 6.0 | 7.5 |
  | shaders / warm-up | 2.4 / 2.4 s | 1.9 / 1.6 s |
  | fps in the first seconds of play | 20.1 | 20.0 |
  The ranges overlap: a small gain, not proven beyond the noise.
- Outline thickness measure alone (CPU profile of one level build, dev server, unthrottled): 98 ms -> 61-64 ms. It and the
  first-rung start came after the table's build and are not in its numbers.
- Not measured: a slow GPU, where not drawing the covered scene and the ship should count most. The desktop card
  hides both. Check the next Poki recordings of phones.

## 2026-12-26 — The round hall on weak and medium devices (kept)

- Question: is the hall of the Crimson's duel too detailed for a weak device? Yes. The curve's trim was one rounded box
  for every 2 m, drawn twice with its outline, the light strips were at full detail on every tier, and
  the city behind the walls was drawn all the time.
- Changes: walls 12 m instead of 8, closed over the doorways; from the hall's floor the city and its traffic, the
  rooms over the walls and the walls' outside are not drawn; the trim is one skin along the curve; no rail on top on weak
  and medium; plain light strips; the cranes without their small parts on weak and medium.
- Triangles of one frame, exact, seen from the west door with room 1 behind it open:
  | | before | after |
  |---|---|---|
  | weak | 207,216 | 128,862 (-38 %) |
  | medium | 211,710 | 191,855 (-9 %) |
  | strong | 347,372 | 209,187 (-40 %) |
  (The "before" of medium was taken with the light level, which a medium device wears only when it is slow; its
  "after" is with the full trim. Like for like the gain is larger.) A few thousand either way come from the fight.
- The hidden city and outsides alone, in the middle of the hall with the doors shut, drawn and not drawn in turn within one run
  (120 frames each): weak 111,861 -> 77,473 triangles, 88 -> 78 draw calls; medium 145,906 -> 114,934, 96 -> 87.
  Frame time on the desktop card: 4.0 -> 3.8 ms and 3.0 -> 3.0 ms, no real difference there.
- Baseline arm: `?perf=arena-legacy` (city, neighbours and outsides drawn as before; the new trim and walls stay).
- Not measured: a real slow phone. The next Poki recordings must show it.

## 2026-12-26 — 250,000 triangles a frame on strong devices (kept)

- Reported by the owner with the readout on: 245,000 from room 0 to the open door, 237,000 from room 1 to the hall,
  270,000 to 300,000 in the cliff rooms. The zeppelin and its banner were suspected; they are 888 triangles together.
- What it was, by object (each solid is drawn twice, with its outline):
  - wall trim, a capsule with two round ends for every 3 m of cap, storey rail and skirting: 97,000 for two rooms;
  - the cliff hall's 216 round spikes with lit tips: 87,000 (the weak device's cheap bed was not used elsewhere);
  - every door of the level in that direction, 6,100 each with its frame: 60,000 from the first cliff room;
  - the sky city, drawn all round whichever way the lens looked: 28,000, and its traffic 9,000 to 20,000;
  - two gantry cranes 40,000; the frame of the chest lift, 2 m wide, 25,000.
- Changes, on every tier: one rail a wall (`wallRails`), open posts; six bare faces a spike; doors of 1,100; the round
  hall as 32 flat sides without trim; the crane without wheels, plates and handrail; the city's towers of 8 sides, its
  rings of light flat bands, its masts three faces, vehicles of plain boxes and a bevelled hull (a taxi 1,136 -> 236);
  the skyline sorted by bearing, only the part in view drawn, still one draw call (`sliceSkyline`); only the vehicles
  in view placed, a kind with none in view is no draw call.
- Triangles of one frame, exact, strong device:
  | | before | after |
  |---|---|---|
  | room 0 to the open door | 247,115 | 134,131 (-46 %) |
  | room 1 to the round hall | 283,853 | 165,911 (-42 %) |
  | cliff hall, worst of 8 directions | 278,217 | 195,518 (-30 %) |
  | first cliff room, worst of 8 | 275,918 | 193,199 (-30 %) |
  | the city alone, from room 0 | 37,700 | 3,206 (-91 %) |
  Vex's ship, 17,800 of each "after" and "before", hangs there only because the harness skips the opening. The cliff
  rooms' "before" already had the new wall trim, so the real gain there is larger.
- Not measured: frame time on a real device.
- Afterwards, the same day: a wave of the Scrapper's scrap 25,000 -> about half (451 pieces -> 292, no hub on a cog, one board
  less on a crate's corner, pipes of 5 sides; still nowhere to stand between them); a Master caught at work in his level
  wears his light sculpt on every device, 20,000 -> 9,087. His fight keeps the full one, so a strong device
  downloads 177 KB more for the first level.

## 2026-12-27 — The Scrapper's arena on the weak tier (kept)

- Why: one phone of the 3.0.1 playtest ran at 14 fps all session and at 4 fps while its player stood against the
  Scrapper for a minute. Suspected: the screen filled by him, his ink and the see-through marks.
- How: `?device=weak`, 800x360, tutorial seed 1. (a) frozen frames on the software GPU, where a frame costs what it
  paints, every branch of the scene hidden in turn, three rounds; (b) 34 s of the fight on the real GPU, five game
  steps to a picture as at 12 fps, the player held 2.6 m from him; the same on a checkout of 3.0.1.
- Not the closeness: boss 8 m off 62.1 ms a frame, 3 m off 61.9; he himself 2.9 -> 6.7 ms of it. The start pad costs 70.6.
  His stomp, charge, scrap, whirlwind and blast: 75-108 ms (machine loaded by other work), spread over the arena, him and
  the marks; no single effect over 7 ms.
- Not the game's own step: 1.6 ms in the arena, 1.8 on the start pad (median; five of them 5-6 ms in the fight, 3.0.1 the same).
  At 12 fps and less those five steps are the larger half of the script time: a slow phone pays them on every picture.
- Triangles, exact: median of the fight 50,582 in 3.0.1, 41,774 now (light props, -17 %); draw calls 39 and 40.
- Found: the magnet crane's rails, posts and feet were full rounded boxes, 7,840 triangles with their ink in every view.
  Posts and feet of 16 (as the first room's crane has), girders of 80: a frame in four directions 43,769 / 49,036 / 52,998 /
  43,854 -> 36,721 / 41,988 / 45,950 / 36,806 (-13 to -16 %), same picture. A strong device saves more than twice that.
- Left alone: the two Scraplings (10,848 with ink); the one-off hitch when a machine breaks into its parts
  (20-40 ms here, both versions).
- So nothing in the arena explains 4 fps against 14 in the rest of that session. NOT reproduced, and not measured on a real phone.

## 2026-12-27 (later) — Bevelled crates and cranes (kept)

- Owner: the cranes are too costly, bevel the crates, leave out upper faces nobody sees.
- `bbox`, `bcyl`, `bdisc` (kit): flat faces with one cut along every edge, shared corners (the ink hull stays closed), the
  same few triangles on every device. A box is 44 instead of 352 (weak 140).
- Every supply crate in the game, and the golem that sleeps as one: 2,992 (weak 960) -> 720 with ink.
- Room cranes: girders, trucks, trolley, magnet from those; stripes as faces of their own; no running rail or walkway on
  top of a girder; bracing bars of two faces, without ink. Upper faces of rails, bridge and trolley left out where no floor of
  the level reaches within 2.6 m of the rails (all of the first level; not the Polarity Works, whose high halls look down
  on them). The ink keeps its upper faces: they draw the line along the top edge.
- First level, all nine cranes with their hanging crates, exact:
  | | before | after |
  |---|---|---|
  | strong | 62,392 | 19,296 (-69 %) |
  | weak | 35,336 | 18,224 (-48 %) |
  One room crane with its crate: 7,300-8,250 -> 2,260-2,450; weak 4,140-4,240 -> 2,180-2,230.
- The `cranes-legacy` arm (separate meshes) is gone. Frame time not measured.

## 2026-12-27 (night) — The lab in one mesh (kept)

- Owner: 400-550 K triangles in the 3D lab is crazy; under 150 K on strong devices, under 100 K on weak ones; bevels instead
  of round shapes, everything static in one draw, holograms by portal rooms, a rough valley (3-5 K, one draw).
- Exact, five Masters beaten, triangles / draws:
  | view | strong before | strong after | weak before | weak after |
  |---|---|---|---|---|
  | teleporter, toward the door | 543,331 / 130 | 94,402 / 22 | 348,056 / 134 | 77,077 / 22 |
  | toward the table | 533,140 / 146 | 54,413 / 22 | 338,948 / 143 | 37,088 / 22 |
  | first step into the hall | 401,441 / 112 | 58,529 / 22 | 290,841 / 112 | 56,653 / 22 |
  | middle of the hall | 390,761 / 94 | 44,832 / 21 | 284,963 / 94 | 42,956 / 21 |
  | before the gate | 379,145 / 66 | 22,755 / 17 | 275,475 / 66 | 20,879 / 17 |
- `labSkin.ts`: lab, hall, stations, pads, consoles, capsules, teleporter, stars and spire are one mesh with one material. The
  ink hull is baked in (its corners pushed out along the normals, turned inside out), glow and sky are a byte per corner,
  what changes colour (pad discs, portal screens) a slot in a small uniform array. All of it: ~47 K with ink. The index
  is sorted by room, so the rooms out of view are left out and it is still one draw; the sky lies in it four times so a run
  need not reach across unseen rooms. Without ink (watchdog) it swaps to a second index.
- All lights through the air (pools, beams, fences, curtain, columns) are a second mesh; a light that is out draws nothing.
- Masters' holograms: figures of ~2,600 triangles of their own (`tools/holo-models.mjs`, off by at most 1.3 %), stood in their
  pose once, one pass. `hubSight.ts`: only those a straight line reaches through the door and the niche's mouth.
- The valley hologram: 24,383 in ~60 draws -> 3,303 in one. The debriefing and the intro keep the full one, now in one draw.
- What is left of the 94 K: the one mesh 47 K, Flux 20 K with ink, Gauss 7.6 K, the pup 7 K, the valley 3.3 K, Pip 3 K.
- Guards: `labBudget.test.ts` (the set under 50 K, the valley under 5 K, the sight rule against the walls), `hubHall.test.ts`
  (no coplanar faces, now the lab itself too). Frame time not measured on a phone.
- Afterwards (owner's picture): the roof arches' undersides and all stars were wound the wrong way round and never drawn.
  Turned round, no triangle more; `labBudget.test.ts` now compares every face with the way it should point. The forge's fire
  is a shader of its own (`fx/forgeFire.ts`, 12 triangles, one draw while the forge is in view; the static flames are gone).

## 2026-12-27 (night) — Why a Mali-G52 phone still runs at 16 fps in 3.3.0 (measured, nothing changed yet)

- Playtest 02b25499 (Mali-G52 MC2, 2.75x, landscape 2400x1050): median 16 fps in room 0, 8-14 facing a bare wall. The watchdog had
  already capped it at 2x and dropped the outlines (they vanish 0.5 s into the video). Report: `reports/weak-phone-fps-3.3.0.html`.
- Real phones, same chip, versions 2.x/3.x: G52 720p-class 20 fps (13), 1080p-class 14 (8); G57 36 (20) and 30 (19).
- Phone model: the shipped build, Intel UHD + a full-canvas ballast shader (~15 ms/Mpx), CPU 6x, own browsers pinned to the P-cores.
  Native 13.5-15.7 fps (real 14), at 2x 15.0. The 720p class comes out too slow (13, real 20).
- Thread CPU per frame at 60 fps, unthrottled: main 3.5 ms, of it the HUD ~1.5, drawing the scene ~0.6, one step ~0.6.
  **The coach's glyph (SMIL `animate` + `animateMotion`) restyles, lays out and repaints the HUD every frame, even under `display: none`**:
  paused, main 3.5 -> 2.7, GPU process 2.2 -> 1.5.
- Canvas side 100/90/80/70/60/50 % at native ratio, fps: as shipped 15.8/16.9/17.2/16.5/17.5/16.0 (no effect); with the glyph
  paused, a still HUD and 30 Hz logic 24.3/30.0/38.1/46.3/50.0/47.7.
- Steps at native, one run: 14.2 -> glyph paused 19.5 -> HUD still 22.3 (30 Hz logic adds nothing there; at 2x, another run, 32 -> 39).
- Per pixel (UHD, timer query): 4.1 ms the world, 2.8 with a flat material (-32 %, the most baked light can save); front-to-back
  sorting and no see-through meshes: no gain.
- Lower ratio + upscaler: REJECTED. Plain stretch is SOFT at 0.9 and below (2x: 0.15); EASU + RCAS reads SHARP but costs 8-9.6 ms
  against 4.4 ms for the whole native frame.
- Harness traps: throttled fps of parallel browsers is worthless (12 fps against 40 alone); without pinning Windows moves the renderer to
  E-cores; SwiftShader at 2400x1050 gives 1 fps; `display: none` does not stop SMIL, so hiding an element hides its cost badly.
- Not measured: a real phone, boss fights, later levels, the recorder's cost on a Mali.

## 2026-12-28 — Slow phones: hints, HUD, light, 30 Hz logic, a framed picture instead of a soft one (kept)

- **Hints played by hand** (no SMIL, no CSS animation inside an svg; a layer of its own, writes only what visibly changed, nothing while
  hidden). Main thread / all threads per frame, UHD: three hints at once 5.18/8.91 ms -> 1.22/2.29; no hint 3.00/5.94 -> 1.76/3.63.
- **HUD writes only on change** (target frame, charge ring, hit arrows, screen effects); alarms no longer animate `filter`/`box-shadow`.
- **Light per vertex, weak tier.** Three.js toon band kept per pixel, angles per vertex: UHD 4.55 -> 4.29 ms (-6 %), <= 0.2 % of the
  pixels differ by more than 3/255. For the merged world meshes the whole colour per vertex: SwiftShader (arithmetic-limited, as a Mali
  is) 162.6 -> 95 ms (-42 %), 0.2-0.6 % of the pixels differ. On Intel that one is SLOWER (5.57 against 4.53 ms: the textures are read
  back to back), so Intel keeps the first. `?perf=light-pixel|light-vertex`.
- **30 Hz logic** under 29 fps, drawing interpolated. The mission tests also pass with it (`vitest.step30.config.ts`); the only
  failures left are tests that press a button in the very step the config skips.
- **Picture at 90 %, then 80 %** in a frame, phones only, each step kept only if it brings 6 %, grown back above 38 fps. Replaces the
  2x pixel cap, which was soft. `?logic=30|60`, `?playfield=90|80|full`, `?perf=pace-legacy`.
- Old and new build side by side in one run (UHD + ballast, CPU 3x, on a machine busy with other jobs, so all numbers low; 8 rounds,
  forth and back, one page paused while the other runs), median fps: 3.3.0 at 2x **8.9**, 3.3.0 native 7.7, new native 9.2,
  + 30 Hz **11.0**, + 90 % 11.6, + 80 % **12.4**. Logic per frame 59 -> 25 ms.
- By itself, braked 4x: 30 Hz after 3 s, 90 % after 6, 80 % after 10, ratio 2.75 throughout; on a fast GPU nothing changes.
- Trap: a test job capped to one or two cores makes the game a weak device (no ship over the tutorial, demos drawn every 80 ms).
- Not measured: a real phone. The Mali's share of the light saving is an estimate from SwiftShader.

## 2026-12-28 — Piranhas, ferries, the round hall's crane (cost check, not an optimisation)

- Draw calls in one view, 1280x720, with and without the new things: jetty 73 / 68 (4 fish, 142 triangles each: one instanced mesh and
  its ink; the rest is the view's own movement), lock 41 / 40, channel 36 / 36, arena 61 / 64 (noise of +-4 between two frames).
- The round hall with its crane 52 / 48 calls, 77,021 / 74,263 triangles. The city stays off in there, as before.
- Not measured: frame time on a phone.

## 2026-12-28 — Belt hall twice as big, four drones over it

- Draw calls / triangles in one view, 1280x720: as first built door 109 / 195k, ring 77 / 172k, exit 81 / 159k, deck 114 / 203k. What costs:
  the four drones 12 calls and 14-20k triangles, the three on the deck 8-9 calls and 22-32k, parcel stacks 4-20k.
- **Kept:** the wall between deck and belts hides one side from the other (machines, belts, lamp, parcels), and no stacks stand between the way in
  and the lamp. Now door 98 / 152k, ring 66 / 123k, exit 71 / 130k, deck 95 / 158k. Phone view: start 95 / 151k, ring 68 / 128k, exit 72 / 131k,
  deck 85 / 157k.
- Riding parcels: 16 groups -> one instanced mesh and its ink.
- Not measured: frame time on a phone.

## 2026-12-28 — Wall belts, the ore trail, the cameos' loader; rooms that came too late

- **Rooms popping in (fixed).** The tutorial builds its later rooms while he plays, but not during a fight, and the Charge room's drones
  count as one now that its door opens at once: 14 rooms stayed unbuilt until he stood next door. Rooms in sight (over the walls too) from
  here or from the next room are now built first and in a fight as well, still in 1-2 ms slices. And from the start pad only one door deep was
  drawn: past the second, open door stood the sky. Walk through the level at CPU 4x: 9 kinds of missing room before, 0-1 single frame after.
  From the pad now 122 calls / 148k triangles (the second room's shell on top).
- Wall belts, hidden and shown in turn (phone view): 0-2 calls and under 0.7k triangles a room, except the Charge room, where moving
  things made the reading noisy (86-102 calls).
- Ore trail, phone view: r0 106 calls / 119k, r3 51 / 141k, r6 92 / 116k; the forge arena 54-70 / 90-99k (desktop). Its beams and posts are part of
  each room's own mesh; the wagons are one instanced set. Not measured on its own.
- The cameo's loader and crane: standing parts in the machine's mesh, the ram and the hook two draws each.
- Not measured: frame time on a phone.

## 2026-12-28 — New mini-boss moves (cost not measured)

- The hunt's ring of fire: one mesh, one draw (80 segments, 40 on weak devices). The ice floor: one mesh. Mortar scrap and the Matriarch's
  spines: one instanced mesh each. The turned-controls frame is painted once per screen size, then only its opacity changes.
- Not measured: frame time on a phone while they run.

## 2026-12-28 — Gun gallery, spider hall, second belt loop, the player's Shade (cost not measured)

- The gun's rounds come from the shot pool; its lamps are painted, no lights. The spider hall's ceiling and tall walls are in the room's own mesh.
- Belts: both loops and three lanes stay one mesh. The three blue switches are new meshes of their own (body, ink and lit ring each), hidden from the deck.
- The Shade reuses the Shade's body; its charge glow and shield are made with the mission, behind the loading screen.
- Not measured: frame time on a phone.

## 2026-12-29 — Loading mini-game in 3D (#262)

- Built page, own headless Chrome on an RTX 4090 laptop. Page 44-45 KB gzip (figures 30 KB). It plays on a worker; the numbers below are
  for the page's own thread, which only a browser without that gets, phone view 3x, a tap every 0.4 s, processor slowed:
  1x 0.3 ms a picture (p95 0.6), 4x 3.5 ms (p95 9.0), 6x 11.4 ms (p95 24.3, there it leaves by itself, as meant).
- **Kept:** all flat shapes of a picture (shot, sparks, bolts) in one upload and one draw instead of one each: 4x p95 15.4 -> 9.0 ms; before it, it
  left the slowed phone by itself, after it stays.
- Start over 15 Mbit/s, 2x slowed, with and without it in turn, five each: median 6.1 s with, 7.5 s without. Spread 5.7-14.3 s, so no more than "no slowdown seen".
- Weak devices, and those without a graphics chip: no canvas, and the splash's grid stands still.
- Not measured: a real phone.

## 2026-12-29 — Every room counted (#261), thinner spikes

- Weak setting, one seed a level, up to six spots a room all round, heaviest view; full tables and what fills them: `perf-triangles-report.md`.
- Over 100k triangles: Rotor 11 rooms of 18 (worst 167k, 204 draws), Volt 5, Blaze 4, Neon 4, tutorial 1 (the conveyor hall, 100k).
- Against 27 December: typical room Blaze +20 %, tutorial +12 %, Volt +10 %, the others 0 to +5 %. The heavy rooms were heavy before.
- Biggest causes: open-sky levels draw nearly all rooms in full; Volt's maglev track is 57k in one piece; doors and frames of the whole level 8-13k a view.
- **Kept, by request:** pit spikes with four faces instead of six (nine spikes and tips a cell: 108 -> 72 triangles), three on weak devices
  (four a cell: 48 -> 24). The street is cut open under pits: one more draw call in the closed levels.
- Trap: a count on a busy PC lost the outlines (the game's own watchdog); force `outlines=on`. Frame rates only on a quiet PC: with another job on
  it the same room gave 3 fps instead of about 14.

## 2026-12-29 — Fewer triangles everywhere (#261, second part)

- Same count as above, before -> now, weak setting: rooms over 100k triangles 25 -> 0. Heaviest room Rotor 167k -> 91k, Neon 116 -> 83, Blaze 140 -> 81,
  tutorial 100 -> 64, Cryo 80 -> 61, Drill 89 -> 61, Gale 97 -> 54, Volt 118 -> 53. Tables: `perf-triangles-report.md`.
- **Kept:** far rooms plain in open-sky levels too; Volt's track in pieces, no round shapes; doors and frames one by one, only those in view; a broken
  machine's parts in one skinned draw; no upper sides on hanging tracks and wagons; `block` / `bandBeam` / `plate` (cut corners) instead of rounded boxes.
- **Kept:** a room's fire vents are one bank (`buildVents`): body, ink, lamps, fire, four draws however many they are (were three each, five while
  burning). Each flame reads its own power and length from a uniform list, so the program is the same for every room.
- **Kept:** the boss gate's corridor side (screen, glow, floor light, arrows) is not drawn from behind it, its arrows are one mesh; the ore wagons
  have a sphere round those put in, so none in view means no draw. Blaze Master's room, its own props: 16 draws -> 5.
- Trap: a shared mesh is as wide as the room, so the far-room trim no longer took it for a small prop (`userData.small`), and the placement
  audit saw one object as big as the room (`userData.vents`: it looks at each vent by itself).
- **Kept (a bug):** a machine with no way to Flux ran `findPath` over the whole map every step (`!e.path ||` beside the 0.7 s timer). Blaze's hidden run
  leaves 19 behind him: step 164 ms, 5 fps in the room after it, alone 35. Now one search each 0.7 s. All rooms measured again on a quiet PC (Intel UHD with
  ballast, 6x CPU, 2.75x): median 28 -> 31 fps, rooms under 15 fps 13 -> 4 of 214. One run each, so single rooms may be a few fps off.
- Left alone by the owner's wish: Flux's arm and Atlas.
- **Kept:** all lava of a room is one draw, the falls down the walls with it (they were a mesh and a material of their own): a vertex attribute tells
  the shared lava material which corners run down. The Blaze Master's arena: 2 lava draws -> 1.
- Not measured: a real phone.

## 2026-12-29 — The weakest settings, all at once (`engine/bareTier.ts`)

- Why: 108 Poki recordings of the last five days, 23 stayed under 20 fps from 8 s on. An Adreno 610 phone on 3.4.1 ran at 3-14 fps for 15 s while
  the steps came one by one (90 % picture tried and taken back, outlines gone at 14 s); its player left at 33 s.
- The rule, tried on those recordings: two 2 s windows in a row under 20 fps, from 1 s after landing. 33 hits, about 5 s in; it finds 20 of the 23, 6
  hits later ran at 30 fps and more. One window: 49 hits, 17 of them wrong. Two of 3 s: misses 7 of the 23.
- Draws / triangles, tutorial, machines out of view, weak -> weakest: pad 51 / 25.2k -> 32 / 12.6k, second room 48 / 26.1k -> 25 / 11.6k; 36 % fewer pixels.
- Frame rate, dev build, Intel UHD, phone view 2.81x, one after the other on a PC in use, so noisy. CPU 2x: pad 32 -> 30, second room 20 -> 30 and 20.
  CPU 3x, two rounds: pad 5.5 -> 6.7 and 4.0 -> 8.6, second room 5.0 -> 5.5 and 4.3 -> 7.5. Better in most pairs, how much is not settled.
- **Null:** the HUD's animations, glows and shadows off, or no HUD at all: no difference beyond the noise. Left as they are.
- What is left at CPU 3x: half the time is the browser's own, 22 % the game's steps, 16 % drawing. More pixels or triangles saved will not help a phone
  that waits for its processor.
- Trap: `?tier=` and the other pins go BEFORE the `#` of the address; behind it nothing reads them.
- Not measured: a real phone.

## 2026-12-29 — Weak tier: machines far off think less often (kept, `?perf=ai-far-legacy`)

- Before: unseen machines outside Flux's room at 12 Hz (weak and medium). Blaze, 58 machines: 668 of ~850 thoughts a second went to sleeping, hidden ones.
- Now, weak and weakest only: asleep, hidden and 8 m past its eyes 3 Hz (`napping`); in view from 14 m on, walking or waiting, 10 Hz (`farSeen`), its
  picture run on between two thoughts. Thoughts of hidden sleepers 668 -> 387 a second (the rest: boss, mini-boss, offstage, sky-shoot drones, at every step).
- CPU 3x, Intel UHD, phone view, both arms at the same time, Flux at the far edge of six rooms, 4 s each. Machines (`updateEnemy` + `keepClear` + `tendFoe`), ms per second:
  Blaze, weakest: 101 -> 71 and 96 -> 65; all game steps 368 -> 339 and 345 -> 317; median 10.0 -> 11.9 and 10.1 -> 12.0 fps.
  Magnet, weak, 23 machines: 57 -> 41, steps 222 -> 206; 28.6 -> 29.5 fps (no difference beyond the noise).
- No jumps: machines beyond 12 m, 6,800 pictures: at most 1.1x their own speed between two, as before.
- First try started the naps at 40 m (the same-room sight was in the sum): saved less.
- Not measured: a real phone.

## 2026-12-29 — Medium, weak, weakest: machines more than a room away stopped (kept, `?perf=ai-rooms-legacy`)

- Rooms are counted over the doors, a corridor to the room before its door (`level.owner`). Rule and exceptions: `enemies.mayStop`.
- Is the premise true? Four levels, 16 rooms each, four ways to look: machines 2+ rooms off are 17 m and more away when drawn (middle 37-47 m);
  about 1 in 200 was drawn and within its own sight range. Many were awake, chasing from 4+ rooms away.
- All machine work, ms per second, CPU 3x, Intel UHD, both arms at once: weakest, Blaze 52 -> 36 and 60 -> 45; medium, Magnet 69 -> 58.
  All game steps -6, -4 and -4 %.
- Mean fps, CPU 4x, Blaze, weakest: 11.8 -> 12.3 and 11.1 -> 12.2; with the entry above against neither: 8.2 -> 9.1.
  At CPU 3x the median jumps between 20 and 30 and says nothing (one round 29 -> 20): use the mean.
- No jumps (Magnet, Gale, 16,000 pictures). Not measured: a real phone.

## 2026-12-30 — Where a very weak phone spends its time (measured only, nothing changed; 3.4.3)

- Tool: `pnpm build:trace` + `pnpm trace:serve`, `tools/perf-trace/` (`trace.mjs`, `ab.mjs`, `gpu.mjs`, `audio.mjs`). Report: `reports/weak-phone-trace-3.4.3.html`.
- Model: production build, Intel UHD, 800x390 at 2.81x, `?device=weak&tier=bare`, quiet PC, CPU 12x (4-8 fps) and 4x (37-53 fps), each scene twice.
- The spiral: 4x -> 12x is a processor 3 times slower, but Blaze's logic per frame grows 5.3 -> 45.6 ms (0.8 -> 2.6 steps a frame).
- Switched off, main-thread time per frame at 12x, %, six rounds (tutorial / Blaze / Blaze boss / Gale; - = not tested):
  HUD animations paused -9 / -53 / -7 / -21 (at 4x -28 / -18 / -9 / -20); stage machinery - / -17 / -15 / -2; music notes +1 / -13 / -10 / -;
  display work once a frame -14 / -4 / -4 / -8; HUD sizes remembered -3 / -12 / +5 / -; plain far rooms Gale -2;
  all together -24 / -57 / -43 / -30 (7.7 -> 10.0, 8.8 -> 21.2, 7.7 -> 14.0, 8.6 -> 12.6 fps); control 0 / -7 / -2 / +9.
- Graphics chip 1.9-2.5 ms a frame: walls and floors ~60 %, sky 0.33 ms. Sky drawn last: 0.05-0.08 ms, whole chip time -12 to -23 %.
- Audio thread, ms per second, unthrottled: 111; no echo 38; no music 31. No shader links in play, GC ~0.5 %.
- Traps: (1) the same runs on a busy PC (60-93 % load) gave up to 14x lower fps and a false -30 % for the plain far rooms: check the load before each run.
  (2) Under the CPU brake the profiler books the brake as "(program)": profile at 1x. (3) At 4x on a quiet PC there is one logic step a frame, so savings in the logic do not show.
- Not measured: a real phone; Volt, Tide, Rotor, Neon, Fortress.

## 2026-12-30 — The eight fixes of the weak-phone report, and one game step a picture (kept)

- What: HUD hints move without page layout and rest after 5 s on weak phones; stage machinery more than a room away rests (`?perf=gear-legacy`);
  music and sounds from recordings below the strong tier (`?perf=synth-legacy`); one logic step a picture (`?perf=onestep-legacy`);
  remembered HUD sizes; rooms built in smaller bites; sky drawn last; far rooms as shells on the weakest settings (`?perf=wide-legacy`).
- Tool: `tools/perf-trace/compare.mjs`, instrumented 3.4.3 against the new build, in turns, each run on a PC under 25 % load.
- Tutorial, very weak phone, average of 8 old and 7 new runs: 4.4 -> 6.9 fps (+56 %); frame 271 -> 168 ms; logic 100 -> 52 ms (2.9 steps -> 1);
  layouts a frame 1.30 -> 0.85; pictures over 250 ms 91 -> 50 a minute; game clock 0.41 -> 0.57 of real time. Single runs 2.0-8.7 and 3.6-12.5 fps.
- Blaze, very weak phone, 4 and 4: 8.8 -> 12.8 fps (+45 %); frame 116 -> 79 ms; logic 43 -> 21 ms; layouts 1.23 -> 0.50; over 250 ms 20 -> 20 a minute.
- Tutorial, faster phone, 6 and 7: 47.5 -> 46.5 fps, frame 21.6 -> 21.6 ms: no difference (one step a picture there before, too).
- Sound thread, Blaze, unbraked, ms per second: 108 -> 14.
- Fair with long steps? Blaze played by the bot, 5 seeds each at 10 fps: one step of 0.1 s against three short ones, all ten won, no deaths, 260-312 s.
- Traps: (1) a fixed 12x brake is not a fixed phone: the PC's clock had fallen since the first report and the same build gave 1.3 fps instead of 4.5.
  `compare.mjs` now times a fixed calculation and sets the brake from it; absolute numbers of different sessions do not compare, pairs do.
  (2) Under the hardest brake one page of the new build crashed once. Not seen again in later runs; both builds then stood still for 6 s and more
  at a time, two pages (old and new) got no graphics context, and Windows had logged graphics driver timeouts (LiveKernelEvent 141): cause not proven.
  (3) Lesson freeze-frames stand the world still for a different while in each run: a first Blaze series said +98 %. `compare.mjs` now ends them at once.
- Not measured: boss, Magnet, Gale and the graphics chip with the final build; each fix on its own; a real phone.

## 2026-12-30 — Five more ideas for weak phones, and the room building on its own (cranes kept, the rest null)

- Tools: `ab.mjs` (switch on and off within one page, with a control), `stale.mjs` (missing rooms), `fill.mjs` (room building), `compare.mjs`.
- **Kept: no cranes in the tutorial on weak and very weak devices** (`?perf=cranes-legacy` brings them back). Game code a frame, crane rooms: very weak
  -16 +-4 / -11 +-5 / -5 +-3 % (control +2 / 0 / +2), weak -14 +-4 % (control -1); whole tour -9 +-2 % (control +3 +-4). Draws 66.5 -> 60.6 in those rooms.
  Drawing them is the cost, moving them is not: still but drawn +1 +-3 / -3 +-3 %, hidden but moving -10 +-3 %. They were already drawn from their own room
  or next door only.
- Two pages against each other, with and without cranes: 4x 42.7 -> 50.7 fps (3 pairs, no overlap), but parts that have nothing to do with cranes were
  15-30 % quicker too, so not the cranes' number; 12x 8.0 -> 7.6 fps (5 pairs, single runs 4.8-16.4): no answer.
- **Null: resting cranes nobody sees** (stays in, harmless; saves nothing measurable).
- **Null: no wagons on Blaze's hanging tracks:** -14 +-5 / -8 +-4 % with a control of -12 / -6; weak -13 +-6, control -11 +-8.
- **Null, by ceiling (share of a frame, tutorial / Blaze):** guiding trail 0.3 / 0.6 %; target lock 0.7 / 1.3 %; Atlas 0.2 / 0.4 %; hints 0.5 / 0.8 %.
- **Dropped: visible rooms every 2.1 s:** costs 1.3 / 2.1 % of a frame; a room would be missing in 13.2 / 29.2 % of the pictures.
- **Smaller bites, measured on their own** (`?perf=bites-legacy`), 13 rooms, 3 pairs, every run agrees. Very weak: frame 67 -> 143 ms while building in large
  bites, 76 -> 82 in small; p95 228 -> 139; all rooms 4.7 -> 39.3 s; longest pause 239 -> 366 ms. Faster: 18 -> 36 against 18 -> 18 ms; p95 83 -> 22; 0.9 -> 3.5 s; 89 -> 67 ms.
- Trap: `compare.mjs ... stand` builds no room at all (the first drones count as a fight, which holds the building back). Its +44 % fps was noise.
  Check the count of waiting rooms before and after, not only the frame rate.
- Not measured: a real phone; the longest pause over stretches of equal length.

## 2026-12-30 — A sky dome of 200 triangles on weak and very weak devices (kept, owner's wish; no time saved)

- 720 -> 200 triangles (`?perf=sky-legacy`: the full one): 10 sides instead of 24, no rows where the colour no longer changes (below -22.5 degrees).
- Same picture: old and new swapped in one page, 15 directions in the tutorial and in Gale, every pixel: at most 2 of 255 apart; all 11 levels' colours by calculation and test.
- The limit: 160 triangles (8 sides) show faint corners overhead, 140 (fewer rows) are 6 of 255 off, 120 (6 sides) look angular, 80 are 20 off with bands.
- One picture, very weak phone: tutorial 9,549 -> 9,029 triangles (-5 %), Gale 2,398 -> 1,878 (-22 %). Weak devices also draw the city, not touched.
- Time: null. Graphics chip 1.268 -> 1.258 ms (tutorial), 1.220 -> 1.217 ms (Gale), against a copy of the old dome; 500 pictures each. The sky's cost is its pixels.
- Trap: the first picture after a wait reads 0.15 ms dearer; compare with a control in the same place of the round.

## 2026-12-30 — Machines out of view are not drawn, no see-through charge glow, plainer golem stones (kept)

- Found by the triangle count of the tutorial (`reports/tutorial-triangles-3.5.1.html`): 38 % of the triangles on a very weak phone were never seen,
  most of them machines behind Flux's back or behind a wall. Every skinned body was drawn wherever he looked (`frustumCulled = false`).
- **Now** (`engine/rigSight.ts`, `world/wallSight.ts`, every device; `?perf=rigsight-legacy`: all drawn): a box round its joints as posed, against the view,
  then against walls and shut doors. Hidden for the one render only, by its layer; rings and effects on it stay. Islands in the open sky: the view alone.
- Tutorial, very weak, 17 rooms x 8 directions, machines alive, on and off in turn in one page: 16,498 -> 12,661 triangles (-23 %), 34.7 -> 31.4 draws;
  room 2 24.6k -> 17.0k, room 13 18.3k -> 11.8k. Main thread a picture at 4x slow-down 12.07 -> 11.36 ms (-6 %; three pages: -1.18, -0.35, -0.58 ms;
  88 of 136 views faster). The check itself is 0.02-0.06 ms for all machines on this PC, included above. Graphics chip and frame rate not measured.
- The charge glow at the muzzle is off while wholly see-through: -352 triangles, -1 draw in every picture (every device).
- Crate Golem 4,382 -> 2,914 on weak devices. Two of three triangles of every `stone` have no area (they close its outline): the drawn body leaves them
  out everywhere, same picture; and weak devices cut the ball between the fractures from fewer facets.
- With all three an average picture is 17,643 -> 12,661 triangles (-28 %).
- Same picture? The same moment drawn with and without, every pixel, 200 pictures each in the tutorial (very weak, strong), Blaze, Volt, Neon, Magnet,
  Drill, Cryo, Tide, Fortress, a climb: 11 levels and settings, 2,200 pictures, 12 differ. The two largest photographed: a hound through the slit
  between a shut door's leaves (288 px), Crimson as a speck 100 m off past walls that were not drawn (22 px). The rest are 2-17 px, not photographed.
- Trap: lines at even steps across a machine miss a thin slice past a door post; lines close by each wall corner do not.

## 2026-12-30 — Web workers for parts of the game logic (measured only, not built)

- Asked: way finding, the pup, room visibility, which machines are awake, on one or more workers for very weak phones.
- Very weak model, 10x brake, 3.5.2, ms a picture, tutorial / Blaze (picture 208 / 109): whole logic 64 / 26, preparing the picture 47 / 37, the rest is
  HUD drawing, layout and paint by the browser. The page's main thread is 90-95 % busy.
- What was asked for: tutorial trail 1.1, compass 1.6, room visibility 2.7, pup 1.1, awake check 0.7 = 7 ms (3.4 %); Blaze about 2.6 ms (2.4 %).
  All machines' steps: 13.5 / 6.1 ms (6 %), but they reach into damage, sounds, effects and the walls everywhere.
- Does a worker take work off the page? `tools/perf-trace/workers.mjs`: the same extra work on the page or on 1, 2, 3 real workers, Chrome held to 2 or 8
  efficiency cores, two more threads as graphics driver and compositor, 5 rounds. 60 ms: on the page +63 / +37 ms a picture; on 1 worker +7 / -14, on 2
  +17 / -14, on 3 +24 / -11 (2 / 8 cores). 20 ms: page +18 / +17; 1 worker +7 / +4, 2 +1 / -1, 3 +11 / -6. Single rounds differ by 10-50 ms. So: yes, and more
  than one worker gains nothing. The last 4-core run did not start; the one before it (workers overloaded) agrees: page +100, workers -7 to +6 for 60 ms.
- Answers came 2.5 pictures late at best (median): the page is busy and takes messages late.
- Ceiling of the other way, all of the game with its drawing on ONE worker, HUD on the page: browser trace, 58 -> 35 ms busy a picture (tutorial), 46 -> 28 (Blaze).
  Calculated, not built; 38 of the 440 game files touch the page directly.
- Traps: (1) the DevTools CPU brake does not slow workers (page 4.5 -> 68 ms, worker 6 -> 5.8): with it every worker looks free. (2) It also lets go of the
  core while it holds the page. (3) A loop given a fractional count ran 5x slower on the page. (4) The workers took 3-4x longer in play than set, cause not found:
  the picture times are therefore on the careful side, the lateness may be too high.
- Not measured: a real phone, memory, heat.

## 2026-12-30 — HUD on every second picture on very weak phones (kept)

- Moving HUD parts and HUD values share one turn (`hudTurn`), so the picture between changes nothing on the page. `?perf=hudpace-legacy`: every picture.
- Very weak model, 10x brake, in turns within one page, 3 rounds, time a picture: tutorial -22 % +-2 (11.1 -> 14.7 fps), Blaze -16 % +-6 (19.2 -> 22.3 fps).
- Why it helps: any change, however small, starts styles (2.8 / 2.7 ms), layers and paint (6.1 / 4.1 ms). NOT layout shifts: score 0.007 / 0.002,
  layouts forced by script 0.03 / 0.06 a picture, layout 0.85 / 0.63 ms.
- Null: stopping the endless CSS animations (+5 % +-12, +1 % +-7).
- Ceiling: no HUD at all -44 % +-20 / -37 % +-7. About a quarter of what is left is still the HUD.
- Vue: re-rendering 3-9 % of the game's code, bookkeeping 2-3 %: 4-8 % of a picture at most. Compass 2-3 % (57 re-renders in 100 pictures), transitions 1-4.5 %.
  Not worth a HUD without Vue; the compass is.

## 2026-12-30 — Every section of the game's code on weak and very weak phones (measured only)

- Report: `reports/game-logic-3.5.2.html`. Tools: `build.mjs --profile`, `logic.mjs` (profiles; `TRY=` ideas on and off; `VUE=1` components), `logicReport.mjs`.
- Very weak, average of tutorial, Blaze, Magnet, boss fight, % of the game's code: WebGL 32, HUD 15, machines 12, getting the picture ready 10,
  shots and climbing 7, tutorial 6, Flux 6, level upkeep 4, the rest 9. The game's code is two thirds of a picture, the browser's HUD work most of the rest.
- On and off picture by picture in random order, % of the game's code (control -2 to +4, se 1.2-2.2): no machines' steps -6 to -13, no arm -6 to -14 (ruled out by the owner),
  no HUD values -9 to -15, no fine steps 0 to -6, hints + room visibility every second picture and no way to the boss -6 / -7 (control -2).
- Crimson is 7 % for as long as his duel runs, also when Flux has walked on; posing him once a picture -2.0 / -1.6 (control +1.1 / +0.4).
- Traps: (1) blocks of 44 pictures on, then off: +-7-12 %, useless; pairs in random order: +-1.5 %. (2) The duel ends long before such a test does: hold it open (`DUEL=1`).
  (3) `trace.mjs` crashed the page three times in its last step (profiler after the browser trace); 3 x 45 s of plain play did not crash, heap flat.

## 2026-12-31 — What weak and very weak devices do without in play (kept)

- One switch each in `engine/leanTier.ts` (`?perf=<name>-legacy` puts it back): no compass, level track on every fourth picture; HUD on every second picture on
  weak too, steady, measured less often; hints and visible rooms on every second picture, way to the boss followed instead of searched; Crimson posed once a
  picture; shots, traps, strikes in steps up to 1/15 s with fast shots in hops of 0.9 m; shadows and bolts one draw each, a figure's lit and glowing corners in one
  draw; the cannon's play view; no lesson holograms. On every device: no lesson code once the tutorial is done, wall screens not drawn behind walls.
- All of it, old and new in separate pages side by side, up to 3 rounds, % of the game's own code (drawing calls with it; nothing about the graphics chip):
  very weak tutorial -17 / -15, Blaze -21 / -16, Magnet -11 / -13 / -16; weak tutorial -8 / -6 / -4, Blaze -5 / -9 / -14, Magnet -15 / +5 / -1 (nothing proven).
  Draws so far -19, -22, -15 % and -14, -17, -8 %. In the third round other programs held the PC, two old pages did not load in time.
- Alone, on and off picture by picture, very weak, tutorial / Blaze (control -0.5 / +2.1, se 2): HUD -8.6 / -7.2; small three -3.0 / -1.7; Crimson once -4.9 / +0.5
  (his duel is the tutorial's only). **Null: coarser steps -1.2 / +1.4**, kept on the owner's word.
- Compass read -27 / -23 this way: not to be believed, each change built its strip anew (Vue mount and unmount). Its true share is in the sum above.
- Cannon: 5,111 -> 990 triangles with its ink (very weak: 764 without), 0.5 % of its pixels off at its edge, 0.7 % between its pieces (`tools/models/cannonArm.mjs`).
  Trap: the edge alone is not the picture; the shell's rim against the band went cornered unseen by that number, until the lines between pieces were counted too.
- No shader is built late: 66 programs before and after the first bolts, capsules and shadows.
- Not measured: a real phone, frame rate.

## 2026-12-31 (later) — The Polarity Works' cranes, an angular grab (kept)

- Owner: too many triangles, "quite round" (seen in 1.4.2). Exact, with ink, the crane of the first hall: 1.4.2 13,520; bevelled on 12-27 2,344;
  now 1,424 (-39 %; weak and medium 2,216 -> 1,296). Over seeds 1-8 now 1,400 to 1,528.
- The grab was nearly half of it: three round tubes and drums of 14. Now three four-sided fingers with two bends and a steel tip (26 each) on a six-sided
  hub, an eight-sided head: 1,076 -> 496 with ink.
- All room cranes, the first level's too: the ink round a striped box is a plain box (12 instead of 44), no ink on the girders' posts (as dark as the line), a
  beacon of 8, a cable drum of six sides. The first level's: 1,158 to 1,358 without their crate.
- Frame time not measured: two cranes a level, two draws each as before.
- The magnet rails on the floor, from flat blocks without an underside (10 each: strip, kerbs, coils) instead of rounded boxes: the longest 2,346 -> 472,
  all nine of the level 11,898 -> 2,328 (-80 %). Same picture; the strip now reaches its corners.

## 2026-12-31 (later still) — Belt hall with three ways, entrances of the way on (kept)

- Owner's aim: 70k triangles in the belt hall at most. Whole picture, from the podium / the belts / the easy way: very weak 27 / 27 / 21k, weak 55 / 53 / 47k,
  **strong 148 / 153 / 137k: not reached.** Strong's share at the podium: Shade 19, Trooper 12, Roller 10, six drones 12 with ink, the hall's walls 14 and the same again
  as ink, the next room over the wall 14, belts and parcels 4.
- The balls on the wall posts, all levels: 120 -> 60 triangles each. Podium on strong 156 -> 148k (single picture each, parts exact).
- The cut-corner entrance of every way on: 50 triangles a room (100 with ink), in the room's own mesh, no draw call more. Frame time not measured.
- The red drone in the first four corridors stands in for the next room's machine that used to peek: one machine, as before.

## 2026-12-31 (evening) — Rank boards in the lab, crates out of the sky (kept)

- The boards: up to three draws in the lab (one on a build without a list), none anywhere else; their frames sit in the lab's own mesh. Each face is a canvas of
  512 to 1,536 px across, painted once per change, one a picture. Frame time not measured.
- Sharpness, phone 3x, three boards seen from an angle: painted at the size they cover 0.146 (soft); 1.4x finer and read with a mip bias of -0.6: 0.200 (sharp).
- The sky's crates on weak and very weak: the crate itself while it falls (1.8 s), nothing before and after. No crane model comes back. Frame time not measured.
