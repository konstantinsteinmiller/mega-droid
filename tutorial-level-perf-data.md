# Tutorial level — performance data (2.6.2, 2026-12-17)

Why: the Player Fit Test median fps fell to **35–36** in 2.6.2, the lowest of
every fit test the game has had. Goal: a **55+ median** in the next Fit Test.
Part of #Event-Analysis 2.6.2 (`reports/event-analysis-2.6.2.html`).

Sources:

1. **Poki fit tests:** fps median / average / p95 per test, read from P4D's API
   (`fps_median`, `fps_average`, `fps_p95`). There are 20 tests, about 470
   gameplays each.
2. **Poki playtest recordings:** the logs of 348 recordings, 0.4.0 → 2.6.2.
   Each log has a per-second fps sample (`fps` rows: rolling min | max | mean
   | jitter | current) next to the game's own `tutorial-room` rows. That gives
   fps per room on real player devices. Poki records video during these
   sessions, so the absolute numbers are lower than the fit test's. Compare
   between versions and rooms only.
3. **A bot run of the tutorial on the built 2.6.2 bundle** (`?perfprobe=1`,
   the `cmpnc` autopilot, headless Chrome). It ran in two profiles:
   - *Desktop:* 1280×720, DPR 1, real GPU, no throttle.
   - *Weak:* 915×412 landscape, DPR 2.625, touch, `?device=weak`, CPU 4×.
     The GPU stays the desktop one, so this profile shows the CPU side
     (draw submission, simulation) and not the fill rate.

   For every frame it records draws, triangles, programs linked, long tasks,
   the room Flux is in, and the rooms drawn. It also dumps the scene once per
   room.
4. **Model censuses:** triangles and meshes of the new or changed models,
   built in a vitest harness.

## 1. The trend (Poki Player Fit Tests)

| Version | Date | Devices | fps median | fps avg | fps p95 | Avg playtime |
|---|---|---|---|---|---|---|
| 0.5.2 | 10-07 | desktop | 60 | 64.6 | 142 | 5:31 |
| 0.9.5 | 10-14 | desktop | 60 | 62.8 | 140 | 5:12 |
| 1.0.2 | 11-09 | any | 49 | 46.6 | 91 | 5:25 |
| 1.1.0 | 11-16 | desktop | 60 | 61.4 | 142 | 5:39 |
| 1.1.1 | 11-17 | any | 47 | 45.6 | 89 | 6:25 |
| 1.3.1 | 11-24 | any | 43 | 41.8 | 72 | 5:39 |
| 1.4.1 | 11-25 | any | 40 | 40.7 | 75 | 5:25 |
| 1.4.2 | 11-26 | any | 46 | 44.9 | 85 | 5:13 |
| 1.5.1 | 12-04 | any | 40 | 39.0 | 68 | 5:04 |
| 2.0.2 | 12-05 | any | 52 / 59 | 45.3 / 49.2 | 74 | 2:30 / 3:00 * |
| 2.1.2 | 12-07 | any | 43 | 42.0 | 76 | 5:36 |
| 2.1.3 | 12-08/09 | any | 46 / 44 | 44.6 / 43.0 | 78 / 79 | 5:49 / 5:53 |
| 2.3.1 | 12-13 | any | 49 / 39 | 45.9 / 40.4 | 91 / 72 | 5:39 / 5:51 |
| 2.5.1 | 12-15 | any | 41 / 41 | 40.5 / 41.0 | 76 / 75 | 5:04 / 4:57 |
| **2.6.2** | 12-16/17 | any | **35 / 36** | 38.5 / 38.7 | 88 / 67 | **4:47 / 5:01** |

\* 2.0.2's playtime collapsed (a broken intro), so its fps comes mostly from
the light intro scene and does not compare with the other rows.

Read:
- Every desktop-only test sits at the 60 fps cap. The fps problem is the
  "any device" population: touch devices plus weak laptops (Intel UHD/Iris).
- From 2.1.3 to 2.6.2 the median fell by ~10 fps, and playtime fell from
  5:50 to 4:50 alongside it.
- The two 2.3.1 tests differ by 10 fps (49 vs 39) with the same build. A
  single test carries about ±5 fps of device-mix noise. Judge a fix by two
  tests.
- The GPUs in the 2.4–2.6 playtests (60 sessions: 30 desktop, 24 phones,
  6 tablets) were Mali-G57/G52/G72/G68, Intel UHD 620/630/750, Iris Xe,
  Adreno 618, Radeon iGPU and PowerVR. That is a weak-device audience.

## 2. Real devices, per room (playtest recordings)

Each cell is the median over sessions of (fps in the room ÷ the session's own
median fps). Dividing by the session median takes out the device mix. Below
1.00 means the room is slower than the rest of that player's session.

| Room | 2.1.2 | 2.3.0 | 2.4.0 | 2.5.1 | 2.6.2 | Screen / new thing in it |
|---|---|---|---|---|---|---|
| r0 start pad | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | beam-in, Vex warship drop (2.6) |
| **r1 charge room** | 1.00 | 1.00 | 1.00 | **0.85** | **0.83** | charge lesson screen (2.5), warship parked over its door (2.6) |
| r2 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | |
| **r3 shield hall** | 1.00 | 1.00 | 1.00 | 0.97 | **0.83** | Perfect Block screen at its side door (2.3), Scrapper cameo (2.6) |
| r4 | 1.00 | 1.00 | 1.00 | 1.00 | 1.22 | |
| **r6 stomper yard** | 1.00 | 1.00 | 1.00 | 0.93 | **0.78** | slide lesson screen (2.5) |
| r11 cliff hall | 1.08 | 1.00 | 1.12 | 1.00 | 1.04 | wall-kick screen (2.5) |
| r15 | 1.00 | 1.00 | 1.07 | 0.95 | 1.00 | copied-weapon screen (2.5) |

The sample is 3–24 sessions per cell. The rows from r4 on are thin, and many
desktop sessions are pinned at a 60 cap (a ratio of 1.00 regardless).

Session medians on touch devices, tutorial play: 2.1.2 **39**, 2.3.0 **40**,
2.4.0 **23**, 2.5.1 **20**, 2.6.2 **30**. These are 5–15 sessions each, under
the video recorder.

Room-entry dips (2.4–2.6 recordings: fps in the 4 s after entering vs the 6 s
before; the share of entries with a drop of 40 %+):

| Room | Entries | Before | Min after | Dip ≥ 40 % |
|---|---|---|---|---|
| r0 | 9 | 59 | 12 | 89 % |
| r1 | 42 | 59 | 33 | 48 % |
| r3 | 22 | 58 | 42 | 41 % |
| r6 | 12 | 59 | 31 | 42 % |
| r15 | 8 | 60 | 45 | 50 % |
| r2, r4, r5, r7–r12 | 9–30 | 52–60 | 44–59 | 0–13 % |

The rooms that dip on entry (r1, r3, r6, r15) are rooms with an animated
lesson screen. r0 is the beam-in.

## 3. The bot run, room by room (build 2.6.2)

The bot cleared the tutorial in 191 s (desktop) and 238 s (weak). It visited
rooms 0–12 and the arena (15). "between" is corridor time
(`playtestRoom() = -1`).

### A. Desktop (1280×720, DPR 1, no throttle)

| Room | s | fps med | p95 ms | max ms | draws med/max | tris med/max | rooms drawn | progs | long tasks n/ms | >50/>100 ms |
|---|---|---|---|---|---|---|---|---|---|---|
| between | 45.0 | 59 | 16.9 | 300 | 185/315 | 714k/1216k | 7/10 | 0 | 1/55 | 5/3 |
| 0 | 11.7 | **36** | 66.9 | **667** | 152/264 | 574k/879k | 3 | 0 | **6/990** | 26/13 |
| 1 | 8.2 | **27** | 66.7 | 550 | 243/295 | 691k/800k | 4 | 0 | 1/58 | 22/10 |
| 2 | 7.9 | 57 | 16.9 | 267 | 220/263 | 712k/849k | 6 | 1 | 0 | 2/1 |
| 3 | 8.3 | 53 | 16.9 | 431 | 176/274 | 711k/838k | 7 | 0 | 0 | 5/3 |
| 4 | 6.9 | 57 | 16.8 | 333 | 171/**329** | 804k/**1202k** | **10** | 2 | 1/342 | 2/1 |
| 5 | 6.9 | 59 | 16.9 | 50 | 188/247 | **944k**/1037k | 9 | 0 | 1/56 | 1/0 |
| 6 | 7.5 | 59 | 16.8 | 83 | 159/192 | 607k/844k | 7 | 0 | 0 | 3/0 |
| 7 | 14.7 | 59 | 16.8 | 183 | 121/158 | 545k/598k | 5 | 0 | 0 | 1/1 |
| 8 | 7.9 | 60 | 16.8 | 19 | 98/137 | 459k/560k | 5 | 0 | 0 | 0/0 |
| 9 | 9.2 | 60 | 16.8 | 35 | 48/164 | 352k/688k | 5 | 0 | 0 | 0/0 |
| 10 | 3.2 | 59 | 16.8 | 67 | 251/260 | 678k/732k | 6 | 0 | 0 | 1/0 |
| 11 | 24.2 | 60 | 16.8 | 66 | 227/283 | 833k/951k | 8 | 0 | 1/77 | 1/0 |
| 12 | 19.0 | 59 | 16.8 | 167 | 200/249 | 798k/832k | 7 | 0 | 2/150 | 3/1 |
| 15 arena | 7.4 | 57 | 17.4 | 100 | 111/275 | 535k/829k | 6/12 | 0 | 0 | 4/1 |

The first 8 s (beam-in) ran at 26.9 fps, with a p95 of 100 ms and a worst
frame of 667 ms. There were 17 frames over 50 ms and long tasks of 86, 423,
135, 84 and 189 ms.

### B. Weak (915×412 @2.625, touch, `?device=weak`, CPU 4×)

| Room | s | fps med | p95 ms | max ms | draws med/max | tris med/max | rooms drawn | progs | >50/>100 ms |
|---|---|---|---|---|---|---|---|---|---|
| between | 45.2 | 14.6 | 133 | 283 | 114/208 | 138k/215k | 7/10 | 0 | 412/109 |
| 0 | 22.4 | **9.5** | 217 | **950** | 129/247 | 142k/504k | 3 | 0 | 196/68 |
| 1 | 9.8 | **7.7** | 201 | 250 | **169**/212 | 146k/195k | 4 | 0 | 75/52 |
| 2 | 18.6 | 8.2 | 167 | 433 | 157/181 | 173k/179k | 6 | 1 | 152/113 |
| 3 | 8.4 | 16.3 | 133 | 201 | 127/169 | 105k/111k | 7 | 0 | 57/26 |
| 4 | 8.6 | 12.0 | 101 | 133 | 108/197 | 107k/183k | 10 | 0 | 96/14 |
| 5 | 7.5 | 17.4 | 100 | 317 | 118/171 | 161k/201k | 9 | 2 | 62/7 |
| 6 | 11.0 | 11.0 | 133 | 267 | 110/128 | 143k/241k | 7 | 0 | 117/34 |
| 7 | 20.5 | 13.6 | 101 | 316 | 85/121 | 133k/143k | 5 | 0 | 232/18 |
| 8 | 8.4 | 19.8 | 68 | 117 | 58/94 | 123k/129k | 5 | 0 | 60/1 |
| 9 | 9.4 | 20.8 | 67 | 133 | 35/106 | 114k/189k | 5 | 0 | 68/3 |
| 10 | 3.5 | 13.1 | 115 | 149 | 175/180 | 217k/218k | 6 | 0 | 40/3 |
| 11 | 31.7 | 24.6 | 83 | 384 | 149/188 | 222k/256k | 8 | 0 | 115/23 |
| 12 | 18.6 | 29.0 | 67 | 367 | 115/181 | 155k/223k | 7 | 0 | 55/7 |
| 15 arena | 8.4 | 21.0 | 100 | 233 | 78/188 | 161k/257k | 6/12 | 0 | 63/8 |

Beam-in on the weak profile: 6.7 fps, a median frame of 83 ms, a worst
frame of 950 ms, and one long task of 953 ms at 3.5 s.

Read:
- **The weak tier already cuts triangles to ~20 % of desktop** (lite decor,
  0.6 kit detail). Even so, every room sits at 8–29 fps under 4× CPU. The GPU
  here is a fast desktop one, so **the frame is bound by the CPU side: draw
  submission (100–175 draws) plus the simulation**, not by triangles.
- **Draw calls have about doubled on the weak tier since 2.0.x.**
  PERF-LEDGER 2026-12-04 measured ~47–70 draws in the same profile. The
  2026-10-07 entry got the tutorial's first room down to 50. Now the median
  is 108–175 in most rooms (129 in room 0, 169 in the charge room).
- **The slowest rooms are r0–r2**: the first 40 seconds, where a first-timer
  decides whether to stay.

### Programs linked after the loader (mid-level shader compiles)

128 programs were linked during the loader (124 on weak).

| When | Room | Program | Profile |
|---|---|---|---|
| 27 s / 42 s | r2 | `lambert` (MeshLambertMaterial; the tutorial's wall-bulge prop is the one Lambert material in the tutorial code) | both |
| 61 s / 99 s | r4 / r5 | `basic` + one ShaderMaterial variant | both |
| after the tutorial | results → next stage | weak: 15 programs (city GLOW, VEHICLE, WINDOWS, OCTAVES; srgb and srgb-linear twins); desktop: 2 | both |

Three compiles land in the tutorial proper. Each one stalls a Mali or Adreno
phone for 50–300 ms. The 15 compiles at the next stage's start happen behind
the mission loading overlay, but they still freeze it.

### What fills the frame (desktop dumps)

- **Room 4** (the peak) has **10 of 17 room groups drawn**
  ([2,3,4,5,6,11,13,14,15,16]) and 490 visible meshes, 1.39 M triangles in
  the scene and 1.18 M in the frustum. Its 133 outline meshes carry 575 k
  triangles.
- **Room 5:** 9 rooms drawn ([3,4,5,6,7,11,12,13,15]); 888 k triangles in the
  frustum. The level is toon meshes (225 k) plus their **outline hulls
  (221 k)**, then the sky city shader (122 k), then the skinned enemies (70 k
  + 57 k outline).
- **Room 11:** 8 rooms drawn ([6,9,10,11,12,13,14,15]); the same make-up.
- **Outlines:** ~105–133 outline meshes, **35–40 % of every heavy room's
  triangles**.
- **Lights:** 2 lights, no shadow-casting lights. Instanced, skinned and
  transparent meshes number about 9, 6–35 and 17–62.
- **Scene objects:** from room 0 to room 15, unique geometries grew from 561
  to 719 and materials from 480 to 594. Textures stayed flat at 13.

**Drawn in every room, whatever the portals say** (whole-scene visible
triangles, desktop):

| Thing | Tris | Note |
|---|---|---|
| Sky city (traffic + blimp) | 72–124 k, 13 meshes | full scenery on desktop; 4 calls on the low tier |
| Exit hero | 42 k | |
| Scrap pup | 29 k, 28 meshes | **was 6.8 k / 8 meshes in 2.3.1** (model census) |
| Room crane | 24 k | |
| Scrapper cameo | 14.2 k (2 skinned meshes) + 3 crates × 3 k | **on the scene root from the mission's start: drawn from room 0 on** (the probe listed its rig twice, as "boss.rig" and as "cameo"; likely the same object) |
| Vex's warship | 7.9 k toon + 2.1 k glow (model census); 18 k in the dump | rooms 0–4 |

### Why so many rooms are drawn (the "walled-in" question)

Portal culling (PERF-LEDGER entry 1) hides every room behind a shut door. The
tutorial is a *terrain* map, though, and for terrain maps
`world/roomSight.ts` adds, per room, every room a sight line reaches over the
real wall tops, **always drawn, whatever the doors do**, plus every room
within one cell. The result is 6–10 of the tutorial's 17 rooms drawn in most
places, and 12 in the arena. Each room is merged into a few large meshes, so
the frustum keeps all of a room's triangles as soon as any part of it is on
screen. The walls hide those rooms from the eye, but the GPU still draws
them.

## 4. What changed, and when (the code side)

| Since | Change | Cost |
|---|---|---|
| 2.3.x | Perfect Block wall screen (side room off r3) | a **1024×640 canvas redrawn 24×/s** and re-uploaded as a texture each time, with mipmaps regenerated (default filter) and 8× anisotropy |
| 2.5.1 | Four more lesson screens: r1 charge, r6 slide, r11 kick, r15 weapon | same cost, each live within 14 m of Flux, **even when it is behind him** |
| 2.5.1 | Spy cams with pulsing additive lens flares | small (transparent sprites) |
| 2.5–2.6 | Scrap pup "cuter model", runs in front of Flux through every room (#223) | 6.8 k → **29 k triangles, 8 → 28 meshes** (12 of them outlines), always in view |
| 2.6.2 | Vex's warship drops the ambush and parks over r1's exit door (#223) | ~10 k triangles hanging in view in r0–r1 |
| 2.6.2 | Scrapper cameo in r3 (#224) | skinned boss rig + 3 crates (~23 k triangles, ~11 draws) on the scene root, **outside portal culling**, from the start |
| 2.3.x | Rocks remodelled as fractured stone, rubble, slide decals, cranes, champion drone room | more meshes per room |
| weak tier | Outline watchdog | only for the `weak` device class, decided **once** in the first 3 s after landing, and only under **15 fps**. The 20–45 fps players get nothing. |

## 5. The three highest-priority fixes (55+ median)

Each one goes through the PERF-LEDGER procedure: a `?perf=` baseline arm,
interleaved A/B with `scripts/perf-mission.mjs`, the weak profile plus a
SwiftShader run, then two Fit tests.

1. **Draw only what the walls let through (the tutorial's room sight).**
   - In the tutorial, limit `roomSight` to the rooms a door joins, plus real
     sight lines only where the map is open (the cliff hall's pit and towers).
     Everywhere else, pure portals, as in the labyrinth.
   - Put the Scrapper cameo, its crates, the exit hero and the crane under
     their rooms' groups, so portals hide them too.
   - Expected: rooms drawn **7–10 → 2–4**. On the weak tier that is roughly
     **−40 % draws and −50 % triangles** in rooms 2–5 and 11–15. This lever
     is the biggest, it covers every device, and nothing the player sees
     changes.
2. **Stop paying every frame for the new show pieces.**
   - Lesson and block screens:
     - Bake each loop once into a small atlas (e.g. 24 frames at 512×320)
       and flip UVs. No canvas redraw, no upload, and no mipmaps
       (`generateMipmaps = false`, linear filter).
     - At minimum, run at 12 Hz at 512×320, and only while the screen is in
       the frustum and faces Flux.
     - On the weak tier, a still frame.
   - The scrap pup: merge its rigid parts into **≤ 4 draws** (a body and a
     head, each with one outline). Cut it to **≤ 8 k triangles** on lite
     tiers.
   - Build the cameo when Flux reaches r2 and dispose of it after its leap.
   - Put the Lambert and basic programs (r2, r4/r5) into the boot precompile,
     and warm the next stage's city programs behind the results screen.
   - Expected: the r1/r3/r6/r15 dips (−15 to −22 % in the recordings, and
     the 40 %+ entry dips) go away, and the first 40 seconds lose ~30 draws
     and ~40 k triangles.
3. **A measured quality ladder for every device, not only "weak, under
   15 fps".**
   - Run the watchdog on every device and target 55 fps. Use the median frame
     over rolling 4 s windows, re-checked on each room entry, with hysteresis.
     Step down in this order:
     1. Lite decor (the decorative room parts, hidden at runtime).
     2. Outlines off on rooms other than Flux's own.
     3. All outlines off (35–40 % of the triangles).
     4. The sky city on the low scenery set (13 → 4 calls, −100 k triangles).
     5. Actors outside Flux's room animated at 30 Hz.
   - Remember the step per device (localStorage), so a returning player
     starts where they ended.
   - The pixel ratio is **not** on this ladder: the render rule says never
     draw below the display's own ratio.
   - Expected: weak laptops (UHD 620/630, Iris Xe) and mid phones
     (Mali-G57/G52) reach the 55–60 cap after a step or two. The median
     moves because those devices are the median.

Not in the top three, but cheap:
- Smooth the beam-in. It has a 667–950 ms hitch, 4–6 long tasks, and the
  first 8 s run at 27 fps on desktop and 7 fps on weak, at the moment a
  first-timer gets control. Spread `stepBackfill` thinner over the first
  10 s, or hold it until the ambush is over.
- Drop the 8× anisotropy on the screen textures.
