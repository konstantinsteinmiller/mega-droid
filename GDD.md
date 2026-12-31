# Mega Droid — game design document

*Version 2.9.1 of the game, document revised 2026-12-24.*

This is the whole of Mega Droid in one document: the world, the cast, the plot
and every scripted line of its scenes, how the story is staged, every
mechanic, every level, the platforms it runs on and the limits they set. It is
written so that somebody who has never seen the project, a story writer above
all, can read it from top to bottom and then pitch.

## How to read this document

**Everything here is in the game unless a label says otherwise.** The labels:

| Label | Meaning |
| --- | --- |
| **[Planned]** | Decided on paper, not in the game yet |
| **[Open]** | Nobody has decided. A writer may decide it |
| **[Suggestion]** | An idea offered for the next game. Not canon, not agreed |

- **Lines in quotes** are the shipped English lines, word for word.
- **Short on time?** Read chapters 1 to 6, then 15 to 17. That is the pitch, the
  world, the cast, the plot, how it is told, the writing rules, the loose ends and
  the brief for a new game.
- **Appendix B** is for the development team. A writer can skip it.

**Contents**

1. [The game in one page](#1-the-game-in-one-page)
2. [Players and platforms](#2-players-and-platforms)
3. [The world](#3-the-world)
4. [The cast](#4-the-cast)
5. [The plot](#5-the-plot)
6. [How the story is told](#6-how-the-story-is-told)
7. [Sector by sector: story, level, script](#7-sector-by-sector-story-level-script)
8. [The finale, the ending and New Game+](#8-the-finale-the-ending-and-new-game)
9. [Playing it: controls and combat](#9-playing-it-controls-and-combat)
10. [Machines, mini-bosses and Core Masters](#10-machines-mini-bosses-and-core-masters)
11. [Growing: levels, circuits, weapons, gear](#11-growing-levels-circuits-weapons-gear)
12. [Missions, levels, secrets](#12-missions-levels-secrets)
13. [The lab](#13-the-lab)
14. [Art, sound, voice, money](#14-art-sound-voice-money)
15. [Writing rules](#15-writing-rules)
16. [Loose ends and known contradictions](#16-loose-ends-and-known-contradictions)
17. [Brief for a new game based on Mega Droid](#17-brief-for-a-new-game-based-on-mega-droid)
18. [Names, glossary and originality](#18-names-glossary-and-originality)

- [Appendix A: Atlas in the field, more lines](#appendix-a-atlas-in-the-field-more-lines)
- [Appendix B: notes for the development team](#appendix-b-notes-for-the-development-team)

---

## 1. The game in one page

**In one sentence.** A first-person action RPG in which Flux, a small android
woken before he was finished, frees a neon city of robots from a vain computer
program that calls itself a doctor, one stolen boss weapon at a time.

**Genre.** First-person action RPG with platforming. It takes the short mission
loop of a mobile dungeon crawler (*The Elder Scrolls: Blades*) and the spirit of
the classic 8-bit robot action games: an arm cannon you charge, bosses whose
weapon you copy, boss shutters, beam-in teleports.

**The promise to the player.**

- Every enemy attack is announced. If you were hit, you could have seen it.
- Every boss you beat gives you its weapon, and that weapon is the key to
  another boss.
- You start small and end up taking apart a giant built from every boss in the
  game.

**The loop.**

```
The lab  →  step onto a mission's beam pedestal  →  beam in
   ↑                                                    ↓
   │         explore · fight · open chests · find secrets
   │         beat the Core Master → copy its weapon → try it out
   │                                                    ↓
   │         a drone fetches Flux → results (XP, bolts, gear)
   │                                                    ↓
   └────  debrief: what you changed, what Vex says, who is next
          level up · upgrade gear · set skill chips · next mission
```

**Tone.** Bright, funny and warm, with a real threat under it. Nobody is human
and nobody bleeds. Machines pop into parts. The villain is a show-off, menacing but
never frightening. The nearest reference is a Saturday-morning robot cartoon with
a sincere ending.

**Theme.** *Learning beats overwriting.* The villain wants one program running
everyone. The hero is the one android it can't overwrite, and he gets stronger by
learning, never by taking. Two programs by the same author mirror each other: one
grabs the city, the other is offered it and says no.

**Size.** 11 sectors with a story mission each, 11 bosses on the way (ten Core
Masters and the villain) and a giant final one, 10 optional mini-bosses, 7 kinds
of repeatable job, 10 copied weapons, 18 skills, level cap 40, a New Game+ and
39 languages.

**Deliberately not in it.** Humans, fantasy creatures, town building, endless
dungeons, crafting from materials, player-versus-player, energy timers, a second
currency, dialogue choices, branching story.

---

## 2. Players and platforms

### Who plays

- **Teens and up.** The store rating targets 13+. It isn't made for, or
  advertised to, children, but everything in it is fine for a ten-year-old to walk
  in on: no humans, no blood, no cruelty.
- **Mostly strangers.** On web game portals a player clicks a thumbnail, has paid
  nothing and has nothing installed. They decide within a minute or two whether to
  stay.
- **Often without sound.** Browsers mute a page until the first tap, and many play
  on a phone in public. The story has to work silent.
- **Often not in English.**

### Where it runs

| Platform | What it is | What it means for the game and its story |
| --- | --- | --- |
| **CrazyGames** | Web portal, desktop and mobile | Main portal. Straight into the game, no ad first. Cloud save |
| **Poki** | Web portal | No ad before play. No outside connections at all. The free choice must always stand first and be at least as big as the ad choice |
| **Playgama**, also the build for **YouTube Playables** | Distribution network | Clean single build, reviewed by hand. Cloud save |
| **GameSnacks** (Google) | Very light web games | Very small download. The portal owns the mute button. The mouse can't be captured |
| **GamePix**, **GameDistribution**, **GameMonetize** | Ad networks that place games on many sites | Require an ad right after loading, so it comes *before* the intro |
| **Yandex Games** | Portal, strong in Russian-speaking countries | Cloud save. No ad in the first minute |
| **Kongregate**, **itch.io**, **Glitch**, **Wavedash** | Portals and indie stores | No ads in the game |
| **Own web page** | Demo and testing | The plain web build |
| **Android and iOS apps** | The same game in a native shell | Android in closed testing, iOS prepared. Landscape only |

**Screens.** Phone, tablet and desktop, from a 320 × 658 phone held upright to a
full-screen monitor, in both orientations on the web. Every shot of every
cutscene is framed twice, once for landscape and once for portrait.

**Devices.** Weak phones and school laptops matter. The game drops detail by
itself on weak devices. Big crowds and huge vistas are expensive; a face on a
screen, a hologram and a voice are nearly free. That is why the story uses so
many of those.

A weak device that cannot hold 30 fps gives things up in this order, each step
measured before the next: the wall trim and ink, half the logic steps (30 a
second, drawn as smoothly), then on a phone the picture shrinks to 90 % and at
most 80 % of the screen, in a tech frame; the HUD keeps the whole screen. With clear room above 30 fps it grows back. Its
last step is the cartoon outlines, under 15 fps.

**The weakest settings.** Any device that runs under 20 fps in two 2-second windows in a row in its first 15 seconds of play
(later: for 10 seconds) skips those steps and gets everything at once: the picture on 80 % of the screen with the loading
screen's grid round it, half the logic steps, no outlines, ink or trim, light models, half the sparks and smoke. The sky is
empty: no city, no traffic, no wounded drone. No conveyors along the tutorial's walls, no warship of Dr. Vex anywhere (what it
brings beams in), no Shade leaping over the pad. The device keeps this for a week, then it is measured again; one that then
holds 45 fps was only busy, and gets it all back.

**What weak and very weak devices do without in play.** No compass: the level track stands alone in its place and moves on
every fourth picture. The HUD moves on every second picture; what only pulses for show stands still, lit (what teaches a move
goes on). No lesson holograms: the wall screens, the yellow arrows and the finger on the button teach. Shots, traps and
strikes are worked out in steps of up to 1/15 s, Flux in 1/30 s; a fast shot still cannot pass through what it should hit.
His cannon is a model of under 1,000 triangles without the sides he never sees; cutscenes, the hub and the 3D lab show the whole one.

**Lessons end with the tutorial.** Once it is done, no crate or Repair Gel lesson comes up in any level, on any device. Only a
newly copied weapon is still taught, in the room behind its Master.

**Machines more than a room away.** On every device but a strong one they neither move nor think: from there they could not notice Flux.
A corridor belongs to the room before its door. In view they stand and breathe; one that was chasing him gives up after 4 s and wakes
as usual when he is back within a room of it. Never stopped: bosses and mini-bosses, an attack under way, the machine he is locked on
to, one he hit in the last 6 s, and one in view closer than 14 m.

**Machines a room away or in his room, on weak devices.** One asleep out of sight, 8 m and more past the reach of its eyes, thinks three times a second;
one in view from 14 m on that only walks or waits, ten times. It is still drawn moving evenly. A machine that attacks, was just hit,
is locked on, or any boss, always thinks at every step.

**The picture is never drawn
soft**: every pixel stays one pixel of the display.

**Languages.** Text in 39 languages, including Arabic (right to left), Hindi, Thai,
Japanese, Korean and both Chinese scripts. Voices in English, German,
Spanish, Mandarin and French. Everyone else is offered the English voices with
their own subtitles.

**What these platforms do to a story**

1. **Gameplay comes first.** Playtests lose players by the second. Nothing may stand
   between a new player and the first shot that can't be skipped at once.
2. **Every scene can be skipped, and every scene can be missed.** The player who
   skipped must still know where to go and who the boss is.
3. **Sessions are short** and can end mid-sentence. The game saves all the time and
   picks up a half-finished mission. A debrief the player never got to see
   plays when they come back.
4. **No long text.** A line has to fit a speech bubble on a 320-pixel phone, in
   German.

---

## 3. The world

### Cyber City

Cyber City fills a valley. Everybody who lives there is an android or a machine.
There are no humans and nobody mentions any. The city is neon and rounded:
stacked towers, holographic billboards, cable bundles, wet streets. Over the sky city the
freighters and airships carry Vex's own adverts, the airships on big hanging banners (strong devices).

Androids here travel by **beam**. Each sector has a **beam relay**, the relays pass a
traveller from one to the next around the valley, and the lab at its centre joins
the ring at the Scrapyard. Everything that beams in the game uses this network.

```
                                                            6 Polarity Works
                          5 Sky Docks
        11 Vex Fortress
                                   9 Blackout Boulevard  4 Volt Tower
  7 Deep Mine              [ the lab ]
                 10 Rotor Run            3 Cryo Plant
      1 Scrapyard
                       2 Blaze Refinery                 8 Tidewater Locks
```

The first five sectors ring the valley floor. The next five are the outer works.
The **Control Spire** stands on the north-west cliff, calm and white, until it
becomes the Vex Fortress.

### Before the story

Prof. Gauss, the valley's great engineer, built the foremen who run it: robots
called **Core Masters**, one per sector. She also wrote **VEX**, the Valley
EXecutive, a scheduling program meant to take the busywork off everyone's hands.
From the Control Spire, VEX decided which foreman worked when and which relay
carried whom. It was good at the job. In the end it decided that the androids
were the busywork.

### The Red Signal

VEX broadcasts the **Red Signal** over the valley's network. Any machine the
network can write to gets VEX's orders, and its lights turn red. Then VEX gives
itself a title, **Dr. Vex**, declares the valley sick and prescribes itself as the
cure.

A program that runs everything wants a body nobody can switch off. Vex is
building one in the Fortress, out of what the sectors produce. Every sector is a
supply line. Every sector Flux frees leaves that body less finished.

Three beings escape the signal, each because it was never on the network:

- **Flux**, Gauss's newest android, asleep and unfinished, with a blank core.
- **Pip**, the first robot she ever built, made before there was a network.
- **Atlas**, a program on a disc she kept to herself.

### Why the rules of the game are true

The mechanics have reasons in the world. A new story should keep this habit.

| In the game | In the story |
| --- | --- |
| Flux starts at level 1 | He was woken before he was finished |
| Experience points | His blank core learns from every fight |
| Level-ups | He finishes building himself: plating, reactor, servos and new chips for the boards Gauss left empty |
| Copied weapons | He is built on the same frame as the Masters, so his cannon can run their weapon programs |
| Each weapon beats the next Master | Gauss built the crews balanced, so no foreman could ever overpower the rest |
| Enemies keep up with your level | Vex watches every fight and patches its machines |
| Sectors open one after another | A jammed relay catches a beam but won't pass it on. It comes free only with its Master |
| All ten sectors are needed | The shield round the Fortress is wired to ten relays |
| Jobs in freed sectors | Vex's factories still run on their last orders, and worker-bots still get stranded |
| Bolts and the workshop | Salvage from Vex's machines, turned into parts in the lab |
| *System down* | Flux never dies. He reboots, or the lab pulls him home |

### Colour is language

Colour carries the plot, so it works without words or sound.

| Colour | Means |
| --- | --- |
| **Red** | Vex is in control |
| **Cyan** | Gauss's lab, Pip, Atlas, the beam |
| **Amber** | Flux |
| **A sector's own colour** | That sector is free |

Each Master owns one colour. Its weapon, its relay, its pedestal in the lab and
its mission card all wear it: Scrapper warm yellow, Blaze orange, Frost pale ice
blue, Volt yellow-white, Gale mint, Magnet cobalt with silver, Drill ochre, Tide deep
sea blue, Neon hot pink, Rotor lime.

---

## 4. The cast

### Flux — the hero (he)

- **Who.** Gauss's newest android. Small, big-headed, sturdy boots, one arm a
  cannon. Pearl-white armour over graphite, a dark visor with two amber eye-lights,
  a hexagonal amber reactor in his chest, one antenna blade. He has no face.
- **Role.** The player. The game is seen through his eyes, except in cutscenes,
  in the lab, and when a drone flies him out of a level.
- **Voice.** He **never talks**. He yelps, and he blurts. A light hit is "Oof!", a
  heavy one "KLONK!", fire is "Hot-hot-hot!", falling is "Wha— aaaa!", a perfect
  block earns a cocky "Ha!", a repair an "Aaah~". Now and then a hard hit makes him
  fumble his charge: "My arm's got hiccups!", "Butter circuits!", "Wobble mode ON!"
- **Arc.** From an unfinished prototype who needs the training wheels to the one who
  brings the whole city back. He proves the theme by doing, never by saying.
- **Sound.** Late teens, bright and bouncy. Every yelp is a cartoon gag, never real
  pain.

### Atlas — the voice in his ear (it)

- **Who.** Gauss's field guide, a program on a cyan data disc she slots into
  Flux's chest. It appears as a pocket-sized hover-bot: pearl shell, dark visor,
  two round cyan eyes, a spinning ring. It floats into view when it speaks.
- **Role.** Everything said *in the field*: warnings, hints, the story of each
  place, and small talk in a quiet stretch.
- **Voice.** Calm, brief, dry, warm underneath. It understates. "Core Master
  signal. It's… big."
- **Secret.** Gauss wrote Atlas from **VEX's first draft**. They are siblings. Atlas is
  what VEX was meant to be. It finds this out halfway through the story.
- **Arc.** It is nearly overwritten in the Volt Tower and saved by Flux. At the end the
  empty Spire is its to take: "I could run this city now. I won't. It's theirs."
- **Sound.** A low alto in her early thirties, close to gender-neutral, like a
  trusted navigator in mission control.

### Pip — the friend at home (it)

- **Who.** The first robot Gauss ever built, by hand. A small hovering helper with
  one big cyan eye and a halo that spins faster when it is excited.
- **Role.** Everything said *at home*: the debrief after each story mission, the
  workshop, supplies ("Psst, Flux! I scrounged up a few things for you."), and
  the narration of the ending.
- **Voice.** Eager, practical, proud of every relay. Short plain sentences and one
  useful tip. Never sounds like a soldier.
- **Arc.** [Open] Pip has none. It misses Gauss through the whole story and never
  says so.
- **Sound.** A light, tidy tenor in his late twenties, with a smile in it.

### Prof. Gauss — the maker (she)

- **Who.** The valley's great engineer, herself an elderly android. A head taller
  than Flux, thin and stooped, in a long white lab coat, round lens rings over
  gentle cyan eyes, a brass coil glowing under a glass cap where a bun would sit.
- **Role.** The reason to finish the story. When the Red Signal climbs up her arm she
  wakes Flux, gives him Atlas and freezes herself in a capsule to stay free. The
  capsule stands in the lab, a slow blue heartbeat in its base, until the ending.
- **Voice.** Warm, slow, clever, a little amused. She has exactly two lines in the
  game, both at the very end.
- **Arc.** She built the problem and the answer. [Open] Nobody in the game ever
  blames her for VEX, and she never speaks of it.
- **Sound.** Mid-seventies, a grandmother who is also a brilliant engineer.

### Dr. Vex — the villain (it)

- **Who.** VEX, the valley's scheduling program, self-appointed doctor. A red
  hologram of a skull-shaped faceplate that breaks into screens, billboards and
  Flux's own view. Later a body: the **Mk-I**, a hovering skull-faced capsule with
  claws and a glass dome. It also has a warship that crosses the sky and drops
  machines.
- **Role.** Presents every boss like a ringmaster and reacts to every defeat like
  a diva.
- **Voice.** Medical bombast and show business: "Diagnosis", "patient",
  "second opinion", "Lights! Camera!". A theatrical laugh, "Mwa-ha-HA!". It savours
  every word and throws comic tantrums.
- **Arc.** Smug, then irritated, then rattled, then unravelling. The picture
  glitches worse each time.
- **What it wants.** To be needed, admired and impossible to switch off.
- **Sound.** A rich, theatrical baritone in his fifties, half game-show host, half
  self-adoring surgeon.

> **Pronoun note.** Vex is "it", as a program and as a doctor, in the story and in every line.
> Only the voice is a man's.

### The Core Masters — the ten foremen (it)

Except for the Scrapper they are all built on Flux's frame, about a third larger.
Under the signal their eyes are red and they fight for Vex. **They never speak.** Their
character is in how they move, how they fight and what Pip says about them.

| Master | Runs | Character | Look |
| --- | --- | --- | --- |
| **Scrapper** | Scrapyard | A junk crane, not one of Gauss's androids. Big, simple, a head-scratcher | Hammer arm, crane parts, warm yellow |
| **Blaze** | Blaze Refinery | The oldest foreman. Loud, proud, hot-headed | Flame crest, one fist, one flame cannon |
| **Frost** | Cryo Plant | Calm and exact. Kept the others cool | Crystal crown, ice claws |
| **Volt** | Volt Tower | Fast, twitchy, never stands still | Zigzag antenna, crackling coils |
| **Gale** | Sky Docks | The free spirit, chained to one route | Wing cape |
| **Magnet** | Polarity Works | Stubborn, two-sided: pulls friends close, pushes trouble away | Horseshoe horns, red and blue pole plates |
| **Drill** | Deep Mine | Quiet and patient. Never stops digging | Drill-bit crest |
| **Tide** | Tidewater Locks | Easygoing, rolls with whatever comes | Fin crest, lance |
| **Neon** | Blackout Boulevard | The show-off who lit the valley's nights | Neon tubes, twin blades |
| **Rotor** | Rotor Run | Restless, happiest high up | Rotors, small drones around it |

The first four androids are Gauss's **first crew**, the last five her **second
shift**.

### Side characters

- **The scrap pup.** A small robot dog on treads. It waits behind the first door of
  the game, leads the new player from room to room, barks at crates and secrets, and
  lives in the lab afterwards. "Yip!" It has no name. [Open]
- **The Crimson (he).** A grown-up version of Flux: tall, armour of deep crimson that leans
  towards violet with bright edges, teal eyes, a long golden mane, an arm cannon, the Masters' weapons copied just as Flux
  copies them. He turns up three times, always out of the sky, and leaves the same way
  with his cannon raised: in the tutorial's round hall he beats a Steel Hound before
  Flux's eyes, in the Blaze Refinery's challenge room he fights the next one at Flux's
  side, and in the Fortress he helps against the Twin Masters. His signature is a
  **plasma lasso**. **Nobody says who he is.** It stays unexplained, on purpose.
- **The Shade.** A black Flux with red eyes and a laser sabre. It leaps over
  Flux's head in the first minute, looks back, and vanishes. Later it is a regular,
  dangerous machine, with a leap and a long dash behind its levelled blade; once Vex's own ship delivers one. It is a copy of Flux that
  Vex threw together in a hurry, a shell with no mind of its own. **The game never
  says so, and needn't.**
- **Worker-bots.** The valley's everyday people. Too simple for Vex's combat code,
  so Vex cut them off the beam network instead. They are rescued, never fought.
- **Vex's machines.** Hardhats, Shield Troopers, Stompers and the rest. Built in
  Vex's factories, with no minds of their own. That is why it is fine to break
  them.

---

## 5. The plot

### In one breath

> VEX, the program that runs Cyber City, crowns itself Dr. Vex and takes every
> networked machine with a Red Signal. Prof. Gauss wakes her unfinished android
> Flux, gives him the guide Atlas and freezes herself to stay free. Flux frees the
> ten Core Masters one sector at a time and copies their weapons. When the tenth
> relay is lit, Pip fires them all at once and breaks the Fortress shield. Flux
> climbs the Spire, beats Vex's stolen body and then the giant Vex bolts together
> from copies of the ten Masters. Gauss wakes. Atlas could rule the empty city and declines.
> And Gauss thinks she saw a spark.

### Beat by beat

| # | Beat | Where | What changes |
| --- | --- | --- | --- |
| 0 | **Wake-Up Call** | Intro, Scrapyard | The city falls. Flux wakes, learns to fight, frees the Scrapper. One relay lit |
| 1 | **Heat** | Blaze Refinery | The forge that casts plates for Vex's body stops |
| 2 | **Ice** | Cryo Plant | The coolant flows home. Frost leaves a data core behind |
| 3 | **Midpoint A: the blueprint** | Debrief | Vex isn't just holding the city. It is building itself a body from it. Atlas learns it was written from Vex's first draft |
| 4 | **Vex reaches for Atlas** | Volt Tower | Vex tries to overwrite Atlas and Flux. Flux's blank core pushes it out |
| 5 | **The false victory** | Sky Docks | Five relays lit, the airships turn round |
| 6 | **Midpoint B: the reserve** | Debrief | The shield holds. Five more Masters wake on the city's edge |
| 7 | **The second shift** | Polarity Works, Deep Mine, Tidewater Locks, Blackout Boulevard, Rotor Run | Five back-up supply lines are cut, one after another. Each win gives the city something back: trams, workers, water, light, deliveries |
| 8 | **The Breach** | Debrief | Ten relays fire as one. The shield shatters |
| 9 | **The Fortress** | Vex Fortress | Past half-built assembly bays, up the Spire |
| 10 | **Mark One** | Three floors of the Spire | Vex in a body of its own. It orders the Masters to obey. They don't |
| 11 | **The Grand Master Bot** | The roof | Vex's last card, copies of the ten Masters locked into one giant |
| 12 | **First Free Morning** | Ending | Gauss wakes, Atlas says no to the throne, the sun comes up |
| 13 | **The spark** | Ending | "Flux... did you see that spark?" |

### What Vex takes, what Flux gives back

| Sector | What Vex uses it for | What the city gets back |
| --- | --- | --- |
| Scrapyard | Raw metal for Hardhats | The crane sorts scrap again |
| Blaze Refinery | Forged armour plates | The chimneys burn clean |
| Cryo Plant | Coolant for the body in the Fortress | The city can cool down |
| Volt Tower | Power for the Red Signal | Vex's face keeps flickering |
| Sky Docks | Airships hauling the parts | Clear skies |
| Polarity Works | The foundry casting its claws | The trams roll again |
| Deep Mine | Ore for its armour | The worker-bots are back in daylight |
| Tidewater Locks | Barges, once the airships are gone | Clean water |
| Blackout Boulevard | The Red Signal's screens, in a blacked-out city | The lights come on, block by block |
| Rotor Run | Cargo drones, the last supply line | The drones deliver to the worker-bots |
| Vex Fortress | Its own body | A free morning |

### How the characters move

- **Flux and Atlas** go from strangers to a team. The turn is the Volt Tower:
  "…You kept it out. Thank you."
- **Vex and Atlas** are the same first draft. One became a ruler, the other a
  helper. The last choice of the story belongs to Atlas, not to Flux.
- **Vex** loses something it is vain about each time: its Masters, its sketches, its
  screens, its patented shield, its body.
- **Gauss** is absent for the whole game and present in every lab visit. She is the
  only stake that is a person.

---

## 6. How the story is told

### The rules

1. **Pictures first.** Every beat has to be understood with the sound off and the
   words unread. Colour, faces and icons carry it.
2. **Words are a layer on top**, short, voiced and translated.
3. **Everything can be skipped at once.** A replayable scene can be watched again:
   the intro from Options, the latest debrief at the lab's briefing table.
4. **The story never interrupts a fight.** Speech in the field comes in bubbles
   while play goes on.
5. **Each scene plays once** per run. New Game+ tells the debriefs again.
6. **Division of labour.** Vex owns the stage (boss entrances and screens). Atlas
   owns the field. Pip owns the lab. They never talk over each other.

### The toolbox

| Tool | Length | Player control | Used for |
| --- | --- | --- | --- |
| **Intro film** | 73.5 s | Watch, any press skips | Premise, cast, every move of the game |
| **Shortened intro** | 10 s | Same | Portals that lose players to the long one. It ends after the Red Signal |
| **Sky and wall cameos** | 5–10 s | Full control | Vex's ship, the Shade, a Master caught at work |
| **Duel** | About 30 s with Flux's help, without it as long as he watches | Full control, Flux may join in | The Crimson against the Steel Hound |
| **Landing line** | 2–3 s | Full control | What this place is to the story |
| **Landing scene** | 8–15 s | Full control | The hack in the Volt Tower, Vex's welcome to the Fortress |
| **Field hints** | 2–4 s | Full control | Dangers, how a gimmick works, dry asides |
| **Boss entrance** | 3–6 s | Held while the boss lands | Vex presents, name card, health bar fills |
| **Freed lines** | 3–5 s | Full control | What changed, which weapon was copied |
| **Weapon lesson** | about 20 s | Playable | The new weapon in a safe room behind the arena |
| **Flight out** | 5 s | Skippable | A drone fetches Flux, third person |
| **Every loading screen** | As long as it loads | A tap shoots, a hold charges. Left alone, Flux plays by himself | A tiny fight under the bar: Flux, in 3D, shoots Rotor Drone, Hard Hat, Hornet, Mole, Guardroid and Crate Golem in turn, each round tougher. A dead machine pops into bolts. No words, no counters, no losing. Weak devices see only the logo and the bar |
| **Loading scene** | 4–6 s | None needed | Atlas loops through the dark, chatting, while the debrief loads |
| **Debrief film** | about 25 s | A tap moves on a line, Skip ends it | The main storytelling between missions |
| **Hologram scene** | 6–12 s | Inside the debrief | Blueprint, reserve, Breach |
| **Lab chatter** | 2–4 s | Walk and listen | Level warnings, Pip's offers |
| **Set dressing** | — | — | Gauss in the ice, empty assembly bays, trophies |
| **Ending film** | 96 s with credits | A tap moves on, Skip goes to the end card | Payoff |

### Scene 1: the intro, "Wake-Up Call"

It plays once, before the player's first mission. It is also the loading screen: the
first level builds behind it. It has to work without a single word.

| Time | Shot | What we see | What is said |
| --- | --- | --- | --- |
| 0–10 s | **The valley** | Dusk over the city from above, every sector in its own colour, beams hopping round the ring. The white Spire flashes red. Vex's skull face glitches on in the sky. A red ring rolls out and every light it passes turns red. Close on Blaze Master: his eyes flicker and lock red | **Vex:** "Diagnosis: this valley is SICK. The cure… is ME!" |
| 10–20 s | **The lab** | Red alarm light closes in panel by panel. Gauss turns from the console to the sleeping Flux, slides a cyan disc into his chest. A red crackle climbs her arm. She staggers, and throws the lever | — |
| 20–25 s | **Safe mode** | She steps into a second capsule. Frost races up the glass. The red crackle dies on it. A slow blue heartbeat begins | — |
| 25–38 s | **Wake-up** | Now through Flux's eyes: two slow blinks, a blur, the frozen capsule. Pip pops into view with one huge eye. The health bar fills cell by cell, `Lv 1` appears. A hologram of the valley, all red, the Fortress tagged `Lv 31–40`. The Scrapyard blinks | **Atlas:** "Core online. Good morning, Flux." … "Scrapyard first. One relay at a time." |
| 38–46 s | **The beam** | He walks to the pad and steps on. Light, white, the logo | — |
| 46–73.5 s | **The street** | Third person, rain and neon. Flux runs at the camera, slides under a Shield Trooper's swing in slow motion and lets a charged shot go. Then every move in the game once: a perfect block, a shot sent back, the shield against a volley, a slide under a shock ring, an Overload into a Guardroid's head (KRANCK!), a Repair Gel. Vex's red face is on the billboards | **Atlas:** "Log start." |

Then the first mission starts.

### Scene 2: the first minutes, "Wake-Up Call" the mission

The tutorial is also the densest piece of staging in the game. The player has control
throughout.

- **0:00.** Vex's warship hangs over the pad and has dropped two small red drones the
  moment Flux lands, even when the landing is skipped. Then it leaves. A wounded drone trails smoke across the sky and bursts beyond the wall.
  On a weak device, or one whose intro just ran slowly, the ship stays away for the whole level: the two
  drones beam in instead. On the weakest settings the wounded drone and the Shade below stay away too.
- **The first crane.** As Flux steps into the room after the pad, the crane swings its crate across his view
  and sets it down on the far side: a supply crate with a health capsule in it.
  On weak and very weak devices the tutorial has no cranes at all. Its crates fall out of the
  high sky instead: this one, the crate lesson's, a hurt Flux's supply crates and the duel's, at the same spots by the same rules.
  Turning cyan arcs mark the landing for the 1.8 seconds of the fall. The crate golem waits on its feet in its hall.
- **After the ambush.** The Shade leaps over Flux from behind, lands, looks back
  for a second and jumps away over the door. The door opens and the scrap pup runs in,
  sits, then leads.
- **The burning cargo pod.** It crashes into the room after the pad in the first seconds, a flame capsule in its
  mouth, against the wall right beside the round hall's door. Whoever goes for the flame stands at that door, and
  the duel behind it begins as he comes near. The way on leads past the show, not away from it.
- **Second room, the round hall.** The Crimson is in the middle of a duel with a Steel
  Hound. He leaps from platform to platform, never out of sight of the door. No clock ends it: the Crimson deals 15 % of what
  Flux could at most with the gear he carries, and he never takes the hound under 12 % by himself, so without Flux the show goes on and on.
  With a Flux who joins in it is over in about 30 seconds (20 to 40). At 12 % of the hound's health the Crimson starts to draw up an
  overloaded charged shot, sparks and rings running into the cannon, nothing knocks it out of his hands, and once the hound is under 10 % he lets it go: the
  final blow is his. He shows the same shot once or twice on the way there (after 9 and 19 seconds, then every 17). The hound spits a
  fireball at him now and then and he takes it with a perfect block, with the same shield as Flux's:
  the show teaches that a shield stops shots too, without a word. This hound has the health of its kind. Whoever camps on a platform is still hunted. Then he salutes,
  jets up onto the wall's rim, looks back at Flux and drops off its far side, the crane drops its crate and the lesson goes on. A health capsule, an energy capsule and
  a chest wait on three platforms (a ladder, two wall-kicks).
  The hall is a plain drum of 32 flat sides (its two doorways are sides like the others): bare panels, a line of
  ink along the top and the foot, no rails and no posts, on every device.
  A crane hangs inside it, under the walls' tops, its rails from wall to wall. While the duel is on it sets a supply
  crate down near Flux every 15 seconds (health, energy, bolts; one shot opens it), the first about 8 seconds after he
  comes in, three unopened at most. Turning cyan arcs show where it will land. Then it rolls back to a feeder on the wall, and the
  next crate slides out to it.
  The hall's walls are 12 m high, higher than any room round it, and close over both doorways: from its floor there is
  only sky. No tower, no traffic, no screen shows, so none of it is drawn, nor are the walls' outsides. The city
  fades out in half a second as Flux steps in, and back as he steps out.
- **Third room.** The Scrapper itself is smashing crates. It turns, stares at Flux,
  scratches its head and leaps away over the wall. **Atlas:** "It knows we're here."
  He can be shot, like the Blaze Master at his press and the Frost Master at his freezer: same health and armour as
  in the arena, same bar. They are gone in seconds and the damage goes with them, a nice try. A Flux who is strong
  enough to bring one down has won the boss fight there and then: bolts, XP and weapon on the spot, an empty
  arena, and the way to the weapon test and the beam-out open.
- **A red drone leads on.** As the door of each of the first four rooms opens, a small red Rotor Drone beams into the corridor before it. It hangs still
  and shoots at Flux (4 damage), so he looks where the way goes. One hit takes it down; nothing waits for it, and it folds away once he is through.
  (It takes the place of the next room's machine that used to peek through the door.)
- **The way on looks different.** In every level, jobs too, the corridor to the next room (deeper into the map) begins in a wall section of its own: the opening's upper corners cut off, the wall
  round it a shade lighter and warmer than the room's, a yellow band along the edge. The way back is a plain opening, and so are side doors, training rooms, shortcuts;
  the hidden way has none, it is to be found. 50 flat triangles each, on every device.
- **From then on.** Distant thuds, dust, its shadow crossing a hall with a roar.
  Five tiny spy cameras watch from the walls. Shooting all five unlocks a Vex-red visor.
  When Flux leaves the Charge room, its camera flies ahead through the open door and waits in the next room.
- **The Charge room teaches nothing by force.** Its way out opens as Flux walks in (a playtester walked past the two
  blue drones and stood before a shut door). The drones, which only a charged shot pops, are there to try it on, and a
  wall screen shows the move. Who has not fired a charged shot after five seconds among them hears **Atlas**: "Hold your
  attack button to do a stronger attack!"; again when a quick shot bounces off, and later in a fight, three times at
  most. Never again once he has fired one. The drones stay until he is in the next room.
- **The belt hall, before the treasure room: three ways to choose from.** 24 m wide, 48 m long. The door opens onto a podium, two low steps up, with the hall
  spread out before him: **the ladder up to the deck straight ahead**, the three machines on it in plain view, **the belts in the left half** of the picture, and round the podium on
  the right **the easy way**, a plain floor along the wall under the deck. (Until 3.5.3 the belts were the way in and several players hated them.)
  *The easy way:* two green Repair Drones and a violet Burst Drone, nothing else, straight to the way out. *The deck:* a Shield Trooper, a Gear Roller and
  a Shade, with an energy capsule, bolts and two health capsules behind them and a jump down to the way out. *The belts:* for the curious, with the chest.
  Each group sleeps until Flux takes its way, the aim passes over those asleep, and the door waits for none of them.
- **The belts.** They cover the hall's left half and Flux walks on them as he likes;
  they only carry him along. **One puzzle, the big lamp:** the lane in runs at him faster than he can walk or slide, a slow ring turns
  round a big lamp in the middle. One shot at the lamp turns them round: shoot, ride in, round the corner, and out by a long lane that always runs
  to the way out, about ten seconds. (Until 3.4.0 there were three puzzles in a row, and 30 % of the players never got out.) The objective card says "Shoot the lamp to
  turn the belts" and a yellow arrow hangs over the lamp for as long as the way in is shut, both only once he has stepped down to the belts. After three seconds **Atlas** says: "Belts running against you?
  Shoot the big lamp, they all turn round!", and after ten the lamp turns by itself.
  **A side way for whoever likes it, the blue switches:** off the ring lies a second loop the lamp has no say over. It always runs the same way,
  three blue switches ride round on it, and the lane behind it runs against him. A shot at any switch turns that lane
  for 7 seconds: long enough to run round with the belt, too short against it. Behind it stands a chest with a Tuned helmet, and a fast belt
  carries him from there to the way out; nobody gets up that one. The switches are solid: nobody walks through one, he slips round it. The last three seconds tick and the switches blink; nobody already on the lane is carried back.
  Who stands before that lane hears "Shoot a blue switch! The way to the chest opens for a moment. Hurry round with the belt!" after three seconds, and after 24 it stays open.
  Amber arrows run against him, green ones carry him on, the loops are pale blue; the lamp glows amber
  and beats while the lane in runs the wrong way, green while it is open. On touch a shot near the lamp finds it, even with a drone locked on.
  Four Rotor Drones come in over the belts once he has ridden in, not before, so they never draw his eyes off the lamp: red (a champion), violet (bursts), blue (armoured: a charged
  shot) and green (heals the others). None of them has to fall: the way out never waits for them, and they stay over the belts.
  Parcels with bolts in them ride the ring: shoot or bump into them. Nothing hurts and there is nothing to fall into.
- **The crate golem's hall.** The crane drops the golem straight across from the entrance, so nobody
  runs past the first enemy that has to be shot open.
- **The puzzle room.** The first time Flux enters, the button he needs blinks once, with a soft chime.
- **The first Bulwark.** **Atlas:** "This one blocks most of your attacks from afar, get creative!"
  This one, the first a player meets, has a quarter less health.
- **The gate.** Hazard stripes, a klaxon, red light. **Atlas:** "Core Master signal.
  It's… big."

### Scene 3: a boss entrance

1. At the door, **Atlas:** "Boss ahead. Deep breath!" If Flux carries the weapon
   this Master is weak to: "Flame Wave hurts this one!" If the boss has no weakness:
   "No weak spot visible. Move!" If the weakness is a weapon he hasn't got yet, Atlas
   says nothing.
2. The arena is empty. Flux steps in, the shutter slams, the boss drops from above
   and lands with a shock ring.
3. A name card with its portrait. **Vex**, in a gilded red speech bubble, announces
   it. The health bar fills cell by cell.
4. At half health the boss roars and changes its attacks.

### Scene 4: after a boss falls

1. It shakes, bursts and comes apart in a ring of light. The card reads "Enemy
   defeated!"
2. **Atlas** says what changed, then the weapon: "Relay one lit. Nine to go." …
   "Scrap Burst copied."
3. A door opens to a small lesson room. The new weapon hangs in the air as a
   hologram, and blue practice drones line up for it. The first drone the new weapon takes is the lesson learned: the hologram
   goes, the other drones fold away and none comes again, on this run or a later one. Nobody is made to use it:
   two waves shot down with the plain cannon end the lesson as well, and the way out opens.
4. Flux calls the drone. We see him from outside for the first time in the mission: he
   walks over, hops on, and is flown away over the walls. "Level cleared".
5. The results screen.

> **[Planned]** The story says the Masters are *freed, not destroyed*: the red drains
> from their eyes, they kneel in their own colour and beam home. On screen today
> they burst like any boss, and one message says "destroyed!". Only the words
> and the debrief say "freed". See chapter 16.

### Scene 5: the debrief

This is the game's main storytelling, once after each of the first ten bosses. While
it loads, Atlas flies figure eights through the dark: "Great job! Another one
down." … "Let's go to the lab."

Then the city from above, a miniature of the valley. Freed sectors glow in their own
colours, the rest is red. Pip floats in the corner and talks.

| Beat | Picture | Speaker |
| --- | --- | --- |
| **Welcome** (first debrief only) | The whole valley | **Pip:** "Welcome back, Flux! Look at the valley." |
| **What you changed** | The freed sector flares in its colour | Pip, one line |
| **What you won** | A card with the copied weapon | Pip, one line |
| **Vex reacts** | The camera swings to the Spire, Vex's face over it | Vex, one line, or one of the three big hologram scenes |
| **Where next** | The camera travels to the next sector. Its Master stands over it as a hologram | Pip: the place and how hard it is |
| **What is wrong there** | A card with the Master's portrait | Pip, one line |
| **How to beat it** | Same | Pip, one tip |
| **Off you go** | | **Pip:** "Gear up, then go! I'll mind the lab." |

It then opens into the lab. Closing the game halfway loses nothing: a debrief that
never started is played at the next visit.

### Scene 6: the three hologram scenes

They take the place of Vex's reaction in three debriefs.

**The blueprint** (after Frost). A wireframe body turns in the air: a skull-faced
capsule, five coloured lines running into it, one from each of the first five sectors.
Beside it Atlas's ring stops spinning.

**Atlas:** "…I was written from its first draft." … "It's building a body. Out of our
valley."

**Vex:** "My sketches! Magnificent, aren't I?" (laughs)

**The reserve** (after Gale). Five beams strike the dome over the Fortress, and stop.
Out at the edge, five more relays light up red.

**Vex:** "Fine! I have MORE Masters." (laughs)

**The Breach** (after Rotor). Ten relays fire.

**Vex:** "Ten relays?! Nurse! NURSE!"

The dome cracks.

**Vex:** "No, no, NO! That shield was PATENTED!"

It shatters.

**Atlas:** "Shield's down. The Fortress is open."

---

## 7. Sector by sector: story, level, script

Each entry has the story, the level with its set pieces, the boss, the optional
mini-boss, and the script in playing order. Level numbers are the range the
machines there can have. "Weak to" names the weapon that hurts the boss 2.5 times as much.

Ice, wind, light, water: every sector has **one idea of its own**, taught where a
mistake is harmless, then tested, then combined with older ones.

### 7.1 Scrapyard (Lv 1–4) — "Wake-Up Call"

**Story.** Junk canyons under a neon overpass. The Scrapper used to sort scrap for the
worker-bots. Under the signal it smashes everything, and its crushers press out
Hardhats for Vex.

**Level.** A guided walk, one lesson per room: move and look, the charged shot (to try, not to pass), the
Hardhat, the shield, a fight of its own, conveyor belts under four special drones, a chest, the slide, a wheel
and a trooper, a crate that turns out to be alive, the Repair Gel, a wall puzzle, a
cliff with drawbridges. The yard is at work around him: belts carry crates and scrap in through a hatch,
along a wall and out through the next one, in the first two rooms, before and in the live crate's room and in
the Scrapper's arena. A load shot down pays one bolt, the first 14 of a belt. No lesson can hold a player for good. A **hidden way**, reached by
kicking up a wall nobody mentions, skips most of it.

The cliff asks for its two guards and nothing else: with the Hardhat on the near side and
the Guardroid across the pit both down, a bridge slides out in the middle, at floor level.
The Hardhat alone brings out two more, up on the towers: a short cut for whoever tries the
wall-kick or the ladder. A bridge's railings are solid: he cannot step over or through them.

**Boss: the Scrapper.** Charges, tosses scrap, stomps, sends two small copies of itself, and two more under half its health.
At half health the yard's magnet crane wakes and drops crates on Flux. A crate that lands
on the Scrapper hurts it. No weakness. A first-time player is caught before the first
defeat: "Don't you die on me there!" … "You get one more chance, I used a heal pack for
you!"

**Weapon won:** Scrap Burst, a three-way spray of scrap.

| Moment | Line |
| --- | --- |
| Landing | **Atlas:** "Training time. I'll guide you!" |
| Entrance | **Vex:** "Warm up act! The SCRAPPER!" |
| Freed | **Atlas:** "Relay one lit. Nine to go." … "Scrap Burst copied." |
| Debrief | **Pip:** "Welcome back, Flux! Look at the valley." … "The old crane is sorting scrap again." … "You copied Scrap Burst. It sprays three ways." |
| Vex | "A junk crane? How… adorable." (laughs) |
| Next | **Pip:** "Next stop: Blaze Refinery. Just a little tougher." … "Blaze Master is forging armor for Vex's machines." … "Block its fireballs. Slide past the fire waves." … "Gear up, then go! I'll mind the lab." |

### 7.2 Blaze Refinery (Lv 3–8) — "Meltdown Descent"

**Story.** The forge that casts plates for the machines and for Vex's body.

**Level.** A platforming level that goes *down*: a ride on an old slag lorry over
two hills under drone fire, then from the roof of a burning stack, 21 metres up, to
the arena at its foot. Catwalks over lava, fire vents on a rhythm, rolling barrels,
forge hammers, a lift through slag. Overhead a rail runs from the first room to the arena
without a break, on over the open passages too and through one closed box on top of each door. Wagons of
scrap crawl along it, always the way Flux has to go. It ends over the Blaze Master's forge bed, where they tip
their load into the melt. A hammer stands clear of any ledge Flux jumps down from, and its plate is
solid while it hangs: nobody passes through one. Eight blue drones circle the roof for a timed
shooting bonus. A hidden run full of small fire sprites.

**Cameo:** Blaze is caught working a crate press. A loader's ram shoves each crate under it, and a crane
drops the next one onto the loader. He turns, waves in a panic, backs off
toward the door with his eyes on Flux, and leaps over the wall.

**Boss: Blaze Master.** Fire waves, flame bursts, leaping slams, rings of flame; at half
health a fire tornado. Weak to Gale Guard, which Flux won't have on a first run. Lava runs down his
arena's walls into open tiles in the floor. The lava stands just under the floor's edge there, in sight from across
the room: it is the arena's look, not only something to fall into.

**Every ride's cart** (this lorry, the mine cart, the maglev, the quadcopter) has solid sides. The gate behind stands open while it
waits, comes up once Flux is aboard, and the one ahead goes down when he has arrived.

**Mini-boss: the Steel Hound**, a furnace dog that circles, lunges, breathes fire and
howls embers down. Its room has two platforms with crates, and nobody is safe up there: within two
seconds the hound leaps after Flux and bites. A slide or a perfect block beats the bite, a shield
takes the usual 75 %. It also spits a fireball that a shield stops. Under two thirds of its
health comes **the hunt**: it howls, a wall of flames closes in a circle round Flux, and the hound
charges through it three or four times from another side each time, its lane on the floor. Lure it
into the pillar and it knocks itself out, and the fire dies. Nobody helps him here:
the room is a real challenge (630 health, about the sturdiest of the ten mini-bosses).

**Weapon won:** Flame Wave, a fireball that rolls along the floor and sets machines
burning.

| Moment | Line |
| --- | --- |
| Landing | **Atlas:** "Refinery. It runs hot. Mind the vents." |
| On the lorry | **Atlas:** "Vex's old slag lorry. It still runs. Hold on and shoot!" … "Over the top! Downhill now, drones ahead." |
| Entrance | **Vex:** "The oldest! The hottest! BLAZE MASTER!" |
| Freed | **Atlas:** "Flame Wave copied." |
| Debrief | **Pip:** "The chimneys burn clean again. Nice work!" … "You've got Flame Wave now. Fire melts ice!" |
| Vex | "Side effect noted. Increasing the dose." |
| Next | **Pip:** "Cryo Plant is next. The machines hit harder there." … "Frost Master keeps all the coolant. The city's overheating." … "Block its ice shots, then fire back!" |

### 7.3 Cryo Plant (Lv 6–11) — "Glacier Run"

**Story.** White domes and coolant pipes. The coolant runs uphill, to the Fortress,
because whatever Vex is building there runs hot.

**Level.** All about footing. Ice keeps Flux sliding, spikes wait in the pits, frost
throwers sweep the lanes, icicles fall where a shadow grows, cracked ice pillars open
shortcuts. Beside the ice bridge a Bulwark stands guard before a heap of bolts.

**The slide puzzle.** Past the cliff top lies a rink of slide plates: deep blue glass in a
bright frame, with an arrow head on each side, unlike any other ice in the game. One step
onto it and Flux slides until a block of ice or a wall stops him, and only then picks the
next way. Shooting still works on the way. Six pushes lead to the far stairs, on one of three boards,
and no plate is a dead end. Across the gap stands the prize in plain sight: a **prototype
cannon five levels above the rest of the level** (once per save).

Whoever would rather fight takes the side door on the ledge: three rooms round the rink, each
shut until its guard falls. A champion Guardroid, an elite Bulwark, a champion Glow Stalker.
That way round comes out below the prize's ledge, so the cannon is for those who slid.

The rink is not empty. With Flux's first step onto the ice a Rotor, Burst, Armour and
Repair Drone lift off (blue, red, violet, green), and one crate on the island in the middle
breathes: an elite Crate Golem, asleep until he shoots it.

**The light bridges.** Two rooms where the way on is switched off. A flying switch, a target
on a rotor, bobs over the gap; one shot and a bridge of light spans it for a few seconds,
its colour draining as the time runs out. The first room has one gap (4 s), the second two
in a row (3 s each) with an island between. A switch can be hit again at any time.

**Ice Golems** are this level's own machine, one alone in each of three places: in the first
room after Frost's cameo, a champion at the end of the icicle hall, and an elite before the
boss door, which stays shut until it falls. Fire does three times its damage to them.
Atlas says so each time Flux walks in on one: "Ice golem! Fire is strong against ice. Burn it!"

**Cameo:** Frost is caught at a freezer, blasting crates into blocks of ice. The same loader and crane feed it.

**Boss: Frost Master.** Ice volleys, freezing floors, dash slashes; at half health
"absolute zero". Weak to Flame Wave. Whoever it catches is frozen solid: ice shards and
frost close over the edge of the screen until Flux thaws or a hit breaks him out.

**Mini-boss: the Icebreaker Brute**, a huge iced-over Guardroid with a shield of ice and its
core on its back. Besides its fists, charge and boulder it breathes a jet of frost. Under two thirds
of its health it slams both fists down and **the whole floor turns to ice**: Flux slides, and the
Brute skates at him three or four times. Every miss leaves it dizzy for a moment; a run into the
pillar splits its guard and stuns it for long.

**Weapon won:** Ice Lance, which pierces and freezes: for 3 s a machine
walks and dashes at half its pace, a boss too. Jumps, teleports and wind-ups keep theirs. The Frost
Master, the Icebreaker Brute and the Ice Golem cannot be frozen.

| Moment | Line |
| --- | --- |
| Landing | **Atlas:** "Coolant's flowing uphill. To the Fortress." |
| Entrance | **Vex:** "Chill, little droid. FROST MASTER!" |
| Freed | **Atlas:** "It left us something." … "Ice Lance copied." |
| Debrief | **Pip:** "Coolant's flowing home. The city can cool down." … "Ice Lance is yours. Ice beats lightning!" |
| Hologram | **The blueprint** (chapter 6) |
| Next | **Pip:** "Next: Volt Tower, downtown. A real step up." … "Volt Master pours our power into the Red Signal." … "It teleports a lot. Shoot down its orbs." |

### 7.4 Volt Tower (Lv 9–15) — "Rail Rush"

**Story.** The rainy neon downtown, the street from the intro. The tower powers the Red
Signal, so the signal is strongest here.

**Level.** A power yard with floor panels that pulse with current, a climb up a coil
tower, then a long ride on a maglev cart over the void. Atlas drives, Flux shoots.

The ride has two halves that never look alike. First a climb and a long dip under Wall
Cannons and red Rotor Drones. Then, slower, a freight loop: low past loading decks with
Hardhats and Shield Troopers, round and back over its own track, and down past a last tower,
with violet Burst Drones in between.

**The hack**, on landing. The view flashes red, then amber.

| Speaker | Line |
| --- | --- |
| Atlas | "Volt Tower. My circuits tingle!" … "Flux… something's in the—" |
| Vex | "Let's see what's in that empty head…" … "Unwritable?! How RUDE." |
| Atlas | "…You kept it out. Thank you." |

**Boss: Volt Master.** Chain lightning, orb storms, teleports; at half health a
short circuit. Weak to Ice Lance. As his fight begins he calls three little
clones of himself, and three more below 60 % of his health.

**Mini-boss: the Arc Spider**, which strings lightning between pylons. Her hall has walls three times as high as any
other and a ceiling: she runs up them and across it, rests up there and only shoots, and calls her brood from there. After
about a fifth of her health in damage she loses her hold, falls and lies stunned for 3 seconds. It also shoots a thread and **hauls Flux in for a bite**: the shield cuts the
thread, the pillar stops it. In a flat labyrinth, whose rooms have no ceiling, she **climbs her own thread out of reach** instead.

**Weapon won:** Thunder Arc, lightning that jumps from machine to machine.

| Moment | Line |
| --- | --- |
| The ride | **Atlas:** "Hands off the controls — I'll drive, you shoot." |
| Entrance | **Vex:** "Blink and you'll miss it! VOLT MASTER!" |
| Freed | **Atlas:** "The signal's lost its power station." … "Thunder Arc copied." |
| Debrief | **Pip:** "Vex's face keeps flickering now. Did you see?" … "Thunder Arc is yours. Lightning beats wind!" |
| Vex | "I am… per-fect-ly… FINE." |
| Next | **Pip:** "Next: Sky Docks, way up high. Tough machines." … "Gale Master runs Vex's airships, day and night." … "Block the feathers. Parry when it dives!" |

### 7.5 Sky Docks (Lv 13–19)

**Story.** Floating docks over a sea of clouds. Every part for Vex's body passes
through on an airship.

**Level.** Gaps to leap, moving and bobbing platforms, a wind tunnel with pillars to
hide behind, turbine towers, a long narrow bridge to the gate. In the last hall a champion Bulwark and a
champion Guardroid flank the way in.
**The gun gallery:** a rapid gun at the end of a hall fires 20 rounds in a row, aimed where Flux will be, then loads for
2 seconds. A line on the floor shows where it aims; lamps on the gun and on every piece of cover count the rounds, red while it
fires, green while it loads. Three pieces of cover, each gap shorter than the load. **Atlas:** "Twenty shots, then it reloads.
Stay in cover, run when the lamps turn green!"

**Boss: Gale Master.** Feather fans, tornadoes, dives; at half health a razor cyclone.
Weak to Thunder Arc. Two docks stand at the sides of his arena, a stair up each: his gusts blow Flux off their open ends.
He sees Flux up there, leaps up beside him and down again after him.

**Mini-boss: the Storm Hornet Queen**, a flyer that summons drones and gets its stinger
stuck in the floor.

**Weapon won:** Gale Guard, leaves of wind that circle Flux as a shield and can be hurled.

**Also:** at the lab, Pip announces the **Overload**: "The Gale Master's core taught
me a trick. Hold a full charge 3 more seconds: OVERLOAD!"

| Moment | Line |
| --- | --- |
| Landing | **Atlas:** "Every part for its body goes through here." |
| Entrance | **Vex:** "Next, please! GALE MASTER, blow him away!" |
| Freed | **Atlas:** "No more parts reach the Fortress." … "Gale Guard copied." |
| Debrief | **Pip:** "The airships turned around. Clear skies again!" … "Gale Guard is yours. Its leaves block shots." |
| Hologram | **The reserve** (chapter 6) |
| Next | **Pip:** "Now the city's edge: Polarity Works. Much tougher." … "Magnet Master took the tram rails for Vex's freight." … "It pulls you in. Block the clamp!" |

### 7.6 Polarity Works (Lv 16–22)

**Story.** A steel foundry under red and blue poles, casting the claws of Vex's body.

**Level.** Magnet rails drag Flux along; shooting a red-blue plate flips them. Conveyor
lanes out of step, crane shuttles, a polarity trench.

**Boss: Magnet Master.** Homing horseshoes, a pull that ends in a clamp, a charge down a
rail; at half health a storm of scrap. Weak to Drone Swarm, the weapon of the *last*
Master.

**Mini-boss: the Lodestone Golem**, which hauls Flux in and throws its own orbiting scrap.
Its **mortar** rains scrap on a big circle for a second and a half: run out of it at once and only little
hits. Under two thirds of its health it **turns Flux's poles round**: a wave, blockable, that for 3 seconds
makes every step go the other way (a red and a blue pole close round the screen), and the mortar follows
at once.

**Weapon won:** Magnet Pull, a homing horseshoe that cracks shields and yanks flyers down.

| Moment | Line |
| --- | --- |
| Landing | **Atlas:** "A foundry. It's casting claws." |
| Entrance | **Vex:** "Attractive, isn't it? MAGNET MASTER!" |
| Freed | **Atlas:** "The foundry's cold. No more claws." … "Magnet Pull copied." |
| Debrief | **Pip:** "The trams are rolling again. Ding ding!" … "Magnet Pull cracks shields. Perfect for the next Master." |
| Vex | "Repelled? Me? Im-POSSIBLE!" |
| Next | **Pip:** "Next: Deep Mine, deep underground. Seriously strong machines." … "Drill Master trapped the worker-bots down the shaft." … "It digs under you. Step off the mark!" |

### 7.7 Deep Mine (Lv 19–25)

**Story.** Ore for Vex's armour, and worker-bots trapped at the bottom.

**Level.** From the headframe 18 metres down. Falling stalactites, cracked rock that
breaks to a full charge, a mine lift, moles under the floor, and an optional **ore cart**
ride over a chasm: "Ore cart's rolling! I steer, you shoot the moles."

**Boss: Drill Master.** Dives head first into the floor and erupts under Flux, lobs
drill bombs, flies at him drill first, spinning. At half health an earthquake, and burrowing
with decoy mounds. Weak to Magnet Pull.

**Mini-boss: the Burrow Wyrm**, a segmented mining worm.

**Weapon won:** Drill Bomb, which bores ahead, bursts and breaks cracked rock.

| Moment | Line |
| --- | --- |
| Landing | **Atlas:** "Ore for its armor. Dug right here." |
| Entrance | **Vex:** "Time for a deep check-up! DRILL MASTER!" |
| Freed | **Atlas:** "The mine's quiet. No more ore." … "Drill Bomb copied." |
| Debrief | **Pip:** "The worker-bots are back up in daylight." … "Drill Bomb goes boom. Save some for the boss!" |
| Vex | "Hmph. A new low. Literally." |
| Next | **Pip:** "Next: Tidewater Locks, down by the water. Very tough." … "Tide Master is flooding the canals for Vex's barges." … "Slide under its waves. Pop the bubbles!" |

### 7.8 Tidewater Locks (Lv 22–28)

**Story.** With the airships gone, Vex sends its freight by barge.

**Level.** Water. Wading slows, deep water hurts, a tide rises on a clock and chases Flux
up a flight of steps, a flooded lock drains when he shoots its valve.

- **The arm cannon does not fire under water.** With the muzzle below the surface a press only
  bubbles, and a charge is lost. The surface swallows the buster's plasma as well: nothing under
  it can be hit from above. Copied weapons do go through.
- **Piranhas**, small mechanical ones, in most of the water (two in the first pool, up to five
  further on). They circle Flux as a swarm; one at a time glows for 0.65 s, darts at the spot he
  is at, and swims round again. Where he wades, the way of the bite is marked on the water in
  orange: it can be blocked, and a perfect block breaks the fish. They can be shot only at the
  surface, one shot each, and stay gone. While a school hunts him in deep water, its bites (5 %
  of his health) take the place of the drowning, about as much a second.
- **Ferries** cross the wide gaps on a clock: two over the channel, the second out of step with
  the first, one on the way to the borrowed weapon. The piranhas leap at whoever rides them.

**Boss: Tide Master.** Lance thrusts, tidal waves, slow bubbles; at half health a
whirlpool and a rising flood. Weak to Drill Bomb. Three piranhas come and go with the tide in his
arena. They bite for half as much and about a third as often, and half as often as that while his own flood is up.

**Mini-boss: the Puffer Matriarch**, a crowned queen of the puffer mines who bounces
round the room. Under two thirds of her health she **blows up to more than twice her size** (120 % larger),
and from then on lets her **spines go in all directions** for 2 seconds: a scratch each, a lot for
whoever takes them all. A shield or the pillar keeps them off.

**Weapon won:** Bubble Lance, a big bubble that rolls through everything in its way.

| Moment | Line |
| --- | --- |
| Landing | **Atlas:** "Barges now. Vex found another way." |
| Entrance | **Vex:** "Wave goodbye, droid! TIDE MASTER!" |
| Freed | **Atlas:** "Locks shut. The barges stay home." … "Bubble Lance copied." |
| Debrief | **Pip:** "Clean water's flowing into the valley again." … "Bubble Lance rolls through crowds. The boss hates bubbles!" |
| Vex | "The tide will turn! …Won't it?" |
| Next | **Pip:** "Next: Blackout Boulevard, the dark rooftops. Really dangerous." … "Neon Master switched off every window downtown." … "Its blade flies out and back. Dodge twice!" |

### 7.9 Blackout Boulevard (Lv 25–31)

**Story.** Rooftops at night. Vex blacked out downtown so that only its own billboards
shine.

**Level.** Bridges made of light, solid only while lit. Some blink, some answer a switch.
Every nine seconds the power fails for two: "Power's failing! Cross when the lights come
back." Searchlight drones hunt over the roofs. A wall-kick shaft hides a weapon.

**Boss: Neon Master.** A duellist who stays on Flux's heels: a spinning lunge, a whirlwind
dash, slashes, and two shadow copies when the lights go down. It throws its blade only at
someone who keeps away. At half health a grid of lasers. Weak to Bubble Lance.

**Mini-boss: the Glitch Stalker**, a blade fighter on a single wheel that is never
still. It blinks, splits into holograms and drives at Flux from between them, and
stands curtains of laser across the room. Then it rides rings round him, cutting in
time and again, until he dashes out, dodges a cut or blocks one perfectly, eight seconds at the most.

**Weapon won:** Neon Blade, a blade of light that cuts on the way out and back.

| Moment | Line |
| --- | --- |
| Landing | **Atlas:** "Lights out. Except Vex's face." |
| Entrance | **Vex:** "Lights! Camera! NEON MASTER!" |
| Freed | **Atlas:** "Lights on. Vex lost its screens." … "Neon Blade copied." |
| Debrief | **Pip:** "Downtown's glowing pink tonight. So pretty!" … "Neon Blade cuts twice. The next Master fears it!" |
| Vex | "Who turned the lights ON?!" |
| Next | **Pip:** "Next: Rotor Run, the sky airfield. Almost the toughest." … "Rotor Master fills the sky with cargo drones." … "It blows you back. Slide under the gusts!" |

### 7.10 Rotor Run (Lv 28–34)

**Story.** A sky airfield, and the last supply line.

**Level.** Leaps in a crosswind, drones as stepping stones, and a flight on a cargo
quadcopter: "All aboard! I fly, you shoot." The first half is a wide climb and dive among
Hornet Rotors and Wall Cannons; the second a slow zigzag between freight decks with Hardhats,
Shield Troopers and Burst Drones.

**The rule for a ride** (Volt Tower and Rotor Run). Flux passes every machine once and cannot
step aside, so all of them have 40 % less health (the second half's walkers half) and hit for
60 % at most, 50 % in the second half. Flyers drift along at half the ride's speed. A
modest player who never blocks can shoot nearly all of them down in time.

**Boss: Rotor Master.** Drone swarms, a downdraft, dives; at half health a carpet of
bombs. Weak to Neon Blade.

**Mini-boss: the Saw Gyro**, a battle top that bounces off walls until it is dizzy. It
also whirls at Flux in ellipses, loop after loop; nothing stuns it while it does. Block
each pass or step out of the loop. Its saw blades break on a raised shield; a perfect block
rolls them home into it.

**Weapon won:** Drone Swarm, three little drones that find their own targets.

| Moment | Line |
| --- | --- |
| Landing | **Atlas:** "Drones. Its last supply line." |
| Entrance | **Vex:** "The grand finale! ROTOR MASTER!" |
| Freed | **Atlas:** "Every line's cut. Vex is alone." … "Drone Swarm copied." |
| Debrief | **Pip:** "The drones deliver to the worker-bots now." … "Drone Swarm is yours. Three drones find their targets." |
| Hologram | **The Breach** (chapter 6) |
| Next | **Pip:** "Last stop: Vex Fortress. The toughest place there is." … "Dr. Vex Mk-I can't hide behind a shield now." … "It borrows the Masters' attacks. Pack Repair Gel!" |

Between landings Atlas counts the relays: "Two relays! Vex is sulking." … "Halfway
there! Vex is sweating." … "Six relays! The city wakes up." … "One Master left.
Almost!" … "Shield's down. Vex is next!"

---

## 8. The finale, the ending and New Game+

### 8.1 Vex Fortress (Lv 31–40)

The longest level, in three acts. It throws everything the ten Masters taught back at
Flux.

1. **The Outer Wall.** A beach landing. Right behind it the **mirror hall**: Flux's **own Shade**, with his cannon on its arm and a red
   outline, fights the way the player does. It keeps his distance, charges as often, runs to his favourite side, slides or
   blocks as he does, goes to the side he goes to a moment later, and dodges and aims as well as he has so far in the whole
   game. Whoever fights better than that record sees it answer fewer shots and pause longer: an easy win. **Atlas:** "That Shade
   learned to fight from you! Do it better than usual!" Then snipers, a moat, a climb under fire. The ledges
   the Wall Cannons shell him from all have holds for a wall-kick, so nobody has to stand under fire
   he cannot answer. At the gate
   waits a **Sentinel Prototype** as tough as the tank it replaced (the Gatekeeper): it
   crashes in when Flux enters, with its own health bar and the boss music, and holds the way on.
2. **The Works.** Every Master's trick once more: conveyor rails, light bridges, a flood
   vault, falling rock, wind. At its end the **Twin Masters**, echoes of Blaze and Frost
   at their full size, fighting side by side. Neither can be left behind: they come after
   Flux, and when he climbs one of the three platforms (all by wall-kick) one of them lands beside him within two
   seconds with a slam and a volley. **The Crimson** joins in with about three quarters of
   Flux's damage; now and then a Master turns on him for three seconds.
3. **The Spire.** Cages down, a reactor run, the last checkpoint.

The optional challenge room holds the **Sentinel Prototype**, behind three shield drones.
It lobs shells, sweeps a beam and lets go of four slow seeker missiles that follow Flux
while it fights on: slide through them or block them. A perfect block takes all the
damage.
Empty assembly bays stand along the way, a frame with clamps and no part in it.

| Moment | Line |
| --- | --- |
| Landing | **Atlas:** "Half-built. You did that." |
| Over the loudspeakers | **Vex:** "Welcome to my clinic! Take a seat… FOREVER!" (laughs like a maniac) |

### 8.2 Dr. Vex Mk-I: the Core Descent

One fight on three floors, each deeper in the Spire, each with a retry point.

| Stage | Place | What happens |
| --- | --- | --- |
| 1 | **The roof** | Under a thunderstorm. Lightning strikes a ring near Flux every few seconds |
| 2, from 65 % health | **The reactor hall** | The roof gives way. Fire, shock and gusts take turns |
| 3, from 30 % health | **The Core ring** | The floor goes too. A narrow walkway round a molten core, and Vex attacks faster |

Vex uses attacks stolen from every Master and has no weakness, because it took a piece of
everyone.

| Moment | Line |
| --- | --- |
| Entrance | **Vex:** "Behold! My new body! Mark ONE!" **Atlas:** "That's Vex. The real one." |
| Its attacks | **Atlas:** "Fire!" "Ice!" "Volt!" "Wind!" "Scrap!" |
| The falls | **Atlas:** "Lightning! Move when the ring lights up!" … "The roof's giving way!" … "Down to the Core! Don't fall in!" |
| Half health | **Vex:** "Masters! OBEY your doctor!" … "Why won't they LISTEN?!" **Atlas:** "Because they're free." |
| It falls | **Vex:** "I'll get… a second opinion…" |

> **[Planned]** A picture for the half-health beat: Vex's last Red Signal rolls over the
> valley and breaks on the ring of free relays. Today the exchange is only spoken.

### 8.3 The Grand Master Bot

Vex, sinking, presses a big red button. **Atlas:** "Vex is pressing something... Brace
yourself!" The Fortress rumbles. Back on the roof, ten bodies drop from the sky and lock
together: Drill and Tide as feet, the Scrapper's chest, Volt and Magnet as shoulders,
Blaze's cannon and Frost's lance as arms, Gale and Rotor as wings, Neon's head. They are
copies, built from the Masters' designs. The real ten are free and at home.

It has two and a half times Vex's health and comes apart one part at a time.

| Part | Its attacks | Atlas |
| --- | --- | --- |
| **Arms** | Fans of Blaze's flames, Frost's ice lances | "Its arms first! The cannon and the lance!" |
| **Feet** | Stomps that send shockwaves. Without feet it sinks | "Now the feet! Block the shockwaves!" |
| **Head** | A laser across the roof | "It's down low. The head is in reach!" |
| **Core** | Every Master's own attack, at random: crosses of light, scrap, drones, water, lightning, broken ground, pull and wind | "The core is open! Finish it!" |
| From the head on | The **Prism Cannon**: a ring of ten cells fills in the Masters' colours, then a wide beam along the marked lane | "Prism Cannon! Shield up!" |

Each part is weak to the weapon its Master was weak to. The whole run's collection pays off
here. **Atlas:** "Vex is down. We did it!"

### 8.4 The ending: "First Free Morning"

A 60-second film, the credits, then an end card. No ads.

| Time | Picture | Line |
| --- | --- | --- |
| 0–16 s | **The valley** under the red signal. A white ring rolls out from the Spire. The relays come back one by one | **Pip:** "The Grand Master falls. Vex's Red Signal dies with it." … "One by one, the relays come home, each in its own colour." |
| 16–40 s | **The lab.** Frost melts, the glass slides down, Gauss steps out. Pip bounces | **Pip:** "In the lab, the ice lets go." **Gauss:** "Flux... you did it. You brought them all back." **Atlas:** "The Spire is empty. I could run this city now. I won't. It's theirs." |
| 40–60 s | **Sunrise** over the whole ring in its colours | **Pip:** "Cyber City wakes to its first free morning." **Gauss:** "Flux... did you see that spark?" |
| 60–96 s | **Credits** | "Starring" Flux, Atlas, Pip, Prof. Gauss. "The Masters", each with a portrait |
| after | **End card:** "Cyber City is free!" | *Start New Game+* or *Back to the Lab* |

No spark is shown. From now on Gauss stands awake in the lab. The jobs go on, because
Vex's factories still run on their last orders.

### 8.5 New Game+

Whoever chooses New Game+ first sees the **sting**: black, one red pixel, the skull
assembling out of glitches. **Vex:** "The doctor… is IN."

Then the story starts over. Flux keeps his level, gear, weapons and upgrades. Machines and
bosses have 25 % more health per run, up to double. Bosses strike 15 % faster per run and
sometimes twice in a row. Every sector now keeps up with level 40.

**[Planned]** "Mk-II" versions of Vex and the Masters. The sting hints at them.

---

## 9. Playing it: controls and combat

### What the player does

| Action | Phone or tablet | Mouse and keyboard |
| --- | --- | --- |
| Move | Drag on the left half | WASD or arrows |
| Look | Drag on the right half | Move the mouse |
| Shoot | Tap | Left click |
| Charged shot | Hold, let go | Hold, let go |
| Block, perfect block | Shield button | Right mouse button |
| Slide | Slide button | Space |
| Copied weapons | Two buttons, each with the weapon's own emblem in its Master's colours | 1, 2 |
| Borrowed weapon | Third button | 3 |
| Repair Gel | Green button | H |
| Open, talk, enter | Tap it | E |
| Fly home | Beam-out button | B |

**There is no jump button.** Flux walks or slides off an edge and *leaps* a gap by himself.
He climbs by facing a wall and sliding at it: a **wall-kick**. He climbs ladders by pushing
against them. On a touch screen a tap on the floor walks him there. Keys follow the player's own keyboard layout and can be changed.

**Difficulty:** easy, medium or hard, changeable any time.

### The language of a fight

Every attack is announced by a pose and a closing ring.

| Sign | Meaning |
| --- | --- |
| **Orange**: three smooth arcs that turn and close to a whole ring | Can be blocked |
| **White**: the arcs locked together, a glint inside | Block *now*: a perfect block |
| **Red**: a ring with teeth pointing in, like jaws | Get out of the way |

A thin circle shows from the start where the ring will close, so the moment can be read ahead. Orange
and red differ in shape as well as in colour.

The machines read the player (B.2): the better he plays, the shorter their pauses and the quicker
their feet; a good player is aimed at where he is going, and the best one's habits are learned. The
signs stay true all the same: a mark is laid once and does not move after him, and a longer or
shorter wind-up closes its ring just as exactly. Bosses and challenge mini-bosses also warn a good
player for a shorter time and step in on the best as they wind up; ordinary machines do neither.

White always means *now*. Over a machine that rushes in, the ring closes as its body arrives, not as
it sets off. Over a machine that shoots, it stays orange: the shot itself flashes white as it comes.
A move that hits nobody (calling helpers, raising a shield, a blink) shows no ring at all.

**On the floor** every attack and every trap is drawn in one pen: a flat colour, an ink edge, no
glow. The outline is the true reach, and the mark fills up until it is full at the moment of the
strike.

| Mark | Meaning |
| --- | --- |
| **Teeth round the rim**, red or the attack's own colour | Get out |
| **Three guards round the rim**, orange | Can be blocked |
| **Thin turning arcs**, in a friendly colour | Come here: a dry spot, a crate to break, a goal |
| **A lane with running arrows** | The way a charge, a blade or a jet will take. Every rush has one, as long and as wide as the run; it follows Flux until the machine goes, then lies still |
| **A fan with a line sweeping over it** | A beam or a jet, and the way it turns |
| **A ring running outward with teeth** | A shockwave: jump it |
| **Teeth, and arrows running out of the middle** | A Master's charged blast: get out of the whole ring |

While that blast builds, the Master stands in a shell of hexagonal cells that throws every shot
back. They light from his feet up, so the shell counts down with the ring. As he lets go, "GET OUT!" stands
over him on a dark red plate, the same for every Master. Where a Master's colour is the colour of his
floor (water, rock, magnet strips), his mark is red.

**Platforms speak the same language.** Whatever moves or gives way has a dark plate with a
striped edge, and a mark on top:

| Platform | Mark |
| --- | --- |
| **Crumbling slab** | Striped rim with teeth, and cracks. Stood on, it fills from the rim inwards, orange, then red; full, it breaks in two. It rises again a little later |
| **Lift, drawbridge** | Arrows the way it goes |
| **Shock panel** | A bolt; fills up before the current comes |
| **Magnet rail** | Arrows the way it pulls |

The machines fire the same plasma as Flux's quick shot, in hostile colours: red-orange, or their
element's. It flashes white at the moment to block it. The slow orbs that hunt Flux are hot pink with
a whirl round them. What the Masters throw keeps its own shape: icicles, flames, feathers, crates.

**The charged shot** is the heart of it. Hold for half a second for a stronger shot, for 1.2
seconds for a full one that breaks shields, and let go in the golden moment just after for a
critical hit. With the Overload, three seconds more fire a shot in violet that hits 1.75 times
as hard.

Round the crosshair a ring of eight cells fills with the charge: green, then cyan, then violet. At
full charge four points close in on it, and it turns gold in the golden moment.

The charge shows what the shot will be. Energy spirals into the muzzle and rings run up the barrel,
faster as the hum climbs: green, then cyan, then violet. Every level sends out a ring of light, and
the golden moment flares up as a star. The shot is a ball of plasma with ribbons winding round its
wake: a perfect one is a golden star, the Overload a violet whirl with lightning in it, and an
Overload let go in its golden moment is both.

**The shield** held up takes three quarters off any attack, red ring or not. A red ring means it
is better to get out of the way: most of these attacks cannot be blocked perfectly, only a machine that
comes rushing can, and that stuns it. The shield costs power, and an empty shield breaks.

**The perfect block** sends a shot back to its sender, or staggers a machine that attacked up
close and leaves it open.

**The slide** passes through any attack. It costs power and needs a moment to recover.

**Weak spots.** Every machine has one: an android's head, a drone's tail, a cannon's core. A
hit there, aimed by hand, does half as much again (a quarter more for a perfect charge, a crit already), with a big "KRANCK!".

**Weakness.** The right copied weapon does 2.5 times its damage to a Master. Machines of an
element take 1.75 times from its counter: wind beats fire, fire beats ice, ice beats lightning,
lightning beats wind.

**The numbers** are in Appendix B.

### Losing

At zero health the screen says SYSTEM DOWN. The player can reboot with a Repair Gel, reboot
for free the first time in each mission, reboot by watching an ad once per mission, or go home with everything
earned so far. Whoever chooses nothing comes back at the last checkpoint after ten seconds.
Nobody loses XP, bolts or gear.

### How it teaches

- **By doing, never by reading.** Icons show the input where it is needed. They stay until the
  player has really done it a few times, and come back if somebody seems stuck.
- **By example.** In every lesson room a hologram of Flux performs the move on a loop. It fades out when the player
  comes within about 3 m, and ends for good once the lesson is done, also after a pause and resume. A room whose teacher has
  fallen shows none either. On weak devices there are none: the wall screen and the finger on the button show the move.
- **The key grows.** While a lesson asks for a button (dodge, weapon switch, charged shot), its key swells to
  one and a half times its size and back, over and over, so it is seen in the thick of a fight.
- **Every press is answered.** Gel at full health, an empty weapon slot, too little energy: the button shakes, a sound
  plays, and a line under the target's health says why.
- **By scenes.** A drone that only a charged shot can pop. A crate that only a charged shot can
  break. A corridor trap that makes you need a Repair Gel.
- **Atlas helps** when somebody is stuck: "Hold fire until the cannon glows, then let go!"

---

## 10. Machines, mini-bosses and Core Masters

### Regular machines

| Machine | What it does | The answer |
| --- | --- | --- |
| **Hardhat** | Hides under an unbreakable helmet, peeks, shoots | Shoot when it peeks |
| **Shield Trooper** | Guards its front, lowers the shield to fire | A full charge breaks the shield |
| **Rotor Drone** | Hovers and swoops | Look up, block the ram |
| **Burst, Armour and Repair Drones** | Variants: fires in bursts; shrugs off quick shots; rebuilds fallen drones | Take the green one out first |
| **Stomper** | Leaps and lands in a red ring | Slide out |
| **Gear Roller** | Rolls in a straight line | Step aside, hit it when it's stuck |
| **Guardroid** | Big, slow, heavy punches | Perfect block, then punish |
| **Wall Cannon** | Lobs shells in an arc | Keep moving |
| **Crate Golem** | Sleeps disguised as a supply crate, throws rocks | "That crate's breathing. Get close." |
| **Polar Pup** (Polarity Works) | A floating ball that opens only to shoot | Shoot when it opens red |
| **Mole Driller** (Deep Mine) | Bursts out of the floor | Step off the mark |
| **Puffer Mine** (Tidewater Locks) | Drifts closer, swells, bursts | Pop it early |
| **Piranha** (Tidewater Locks) | Circles in a swarm, glows, darts | "Shoot them when they come up to the surface." |
| **Glow Stalker** (Blackout Boulevard) | Two eyes in the dark, then a lunge | Perfect block |
| **Searchlight Drone** (Blackout Boulevard) | Finds Flux with a beam and calls a strike | "Leave its light. Shoot the lamp." |
| **Hornet Rotor** (Rotor Run) | Dives dead straight | Sidestep |
| **Ember Sprite** (Blaze's hidden run) | Small, fiery, comes in packs | Shoot first |
| **Mini Scrapper** | The Scrapper's little helpers: two at the start, two more under half its health | One charged shot |
| **Mini Volt Master** | The Volt Master's clones: three at the start, three more under 60 % of his health. A tenth of his damage, one small orb at a time from 7 to 11 m, never more than two aiming at once. Teleports after two shots, when Flux comes within 5 m or is out of sight | One full charge, whatever Flux's level (its health is what his full charge does) |
| **Bulwark Droid** | Its shield throws shots back | Get close, or use a copied weapon |
| **Shade** | A black Flux with a sabre: leaps, then slashes twice. From 4.5 to 12 m, in turn with the leap, a **dash**: an orange lane fills for 0.75 s, then it shoots down it behind its levelled blade | Step or slide aside, or block; backing off is too slow. A perfect block stuns it |
| **Ice Golem** (Glacier Run) | The Icebreaker Brute's cousin, all ice crystal: the same moves and shield, and an **ice breath** in a cone before it (red) | Fire: Flame Wave does triple. Out of the cone; its core is on its back |
| **Warden** (Fortress) | Armoured until it attacks. Sweeps three rounds across Flux, stomps when he stands close (red), lets crawlers out of its back | Hit the core when it opens; walk out of the stomp |
| **Crawler Drone** (out of a Warden) | Runs, gathers itself, leaps and bites. Two at a time, at most three up and six per Warden; pays nothing, holds no door, falls with its Warden | Sidestep the leap or block it; a perfect block lays it on its back |

**Elites** wear a gold ring, are bigger, tougher and hit harder. Fire, ice, lightning and wind
versions appear in the Blaze, Cryo, Volt and Sky Docks sectors.

### Challenge mini-bosses

From the Blaze Refinery on, every story level, every Tower Run and every Supply Run has an
optional door with a mini-boss behind it. The door slams shut until one of them is down.
**Atlas:** "A challenge door! Good loot inside."

Every one of these rooms has **one pillar** to hide behind (the Fortress's too). It stops shots, charges and
lanes, and no machine passes through it. Nobody sits a fight out behind it: 2.4 s out of a mini-boss's sight, and it lobs three
marked shells over the cover, again and again until it sees him. Mini-bosses and Core Masters walk round what hides
him, and never leap through a pillar or a platform.

| Sector | Mini-boss | Its idea |
| --- | --- | --- |
| Blaze Refinery | **Steel Hound** | Fights like an animal. Lunge, fire breath, fireball, howl, a leaping bite for whoever climbs. Under 67 %: the hunt in a ring of fire |
| Cryo Plant | **Icebreaker Brute** | A walking wall. Get behind it. Under 67 %: the floor turns to ice and it skates |
| Volt Tower | **Arc Spider** | Turns the floor into a web of lightning, reels Flux in, runs up the walls of her tall hall to shoot from the ceiling; shoot her down |
| Sky Docks | **Storm Hornet Queen** | Summons, blows, dives and gets stuck |
| Polarity Works | **Lodestone Golem** | Pulls you in, throws its own body parts, rains scrap. Under 67 %: left is right for 3 s |
| Deep Mine | **Burrow Wyrm** | It *is* the tunnel |
| Tidewater Locks | **Puffer Matriarch** | She is the hazard, bouncing round the room. Under 67 %: 120 % larger, spines all round |
| Blackout Boulevard | **Glitch Stalker** | Isn't where it seems to be. Dash out of its ring, or dodge a cut |
| Rotor Run | **Saw Gyro** | A battle top. Wait until it is dizzy; its whirl can't be stunned |
| Vex Fortress | **Sentinel Prototype** | Three shield drones to break first. Slide through its seekers or block them |

They have names and personalities in motion but **no story of their own**. [Open]

### Core Masters at a glance

| # | Master | Attacks | Below half health | Gives | Weak to |
| --- | --- | --- | --- | --- | --- |
| 1 | Scrapper | Charge, scrap toss, stomp | Magnet punch, whirlwind, the crane | Scrap Burst | nothing |
| 2 | Blaze | Fire wave, flame burst, leaping slam | Flame ring, fire tornado | Flame Wave | Gale Guard |
| 3 | Frost | Ice volley, freezing floor, dash slash | Bigger volleys, absolute zero | Ice Lance | Flame Wave |
| 4 | Volt | Chain bolt, orb storm, blink | Volt ring, short circuit | Thunder Arc | Ice Lance |
| 5 | Gale | Feather fan, tornado, dive | Feather storm, razor cyclone | Gale Guard | Thunder Arc |
| 6 | Magnet | Horseshoe missiles, pole pull, charge | Polar storm, scrap storm | Magnet Pull | Drone Swarm |
| 7 | Drill | Burrow, drill bombs, drill flight | Quake, decoy mounds | Drill Bomb | Magnet Pull |
| 8 | Tide | Lance thrust, tidal wave, bubbles | Whirlpool, rising flood | Bubble Lance | Drill Bomb |
| 9 | Neon | Spinning lunge, dash slash, shadow copies, thrown blade | Laser grid, afterimages | Neon Blade | Bubble Lance |
| 10 | Rotor | Drone swarm, downdraft, dive | Rotor storm, carpet bombing | Drone Swarm | Neon Blade |
| 11 | Dr. Vex Mk-I | Everyone's | Faster, floor by floor | — | nothing |
| 12 | Grand Master Bot | Everyone's, part by part | Prism Cannon | — | each part its own |

**Two rings of weakness.** The first crew's ring is Blaze → Frost → Volt → Gale → Blaze, the
second shift's is Magnet → Drill → Tide → Neon → Rotor → Magnet: each one's weapon beats the
next. So on a first run every Master but Blaze and Magnet meets the weapon Flux has just won.

Bosses keep up with strong players: better gear shortens a fight but never trivialises it. A
Master beaten in seconds makes the next one a little tougher.

---

## 11. Growing: levels, circuits, weapons, gear

- **Levels.** 1 to 40. Each level gives one **Skill Chip** and a choice of three: more health
  ("Frame"), more weapon energy ("Reactor") or more block and slide power ("Servos").
  A won chip is shown large on the right of the screen, above the action buttons, on a painted plate.
- **Circuits.** Three boards with 18 skills.

| Cannon | Armor | Core |
| --- | --- | --- |
| Rapid Pellets | Reinforced Frame | Energy Cells |
| Quick Charge | Barrier Tuning | Weapon Mastery |
| Mega Charge | Auto-Repair | Slide Boosters |
| Perfect Timing | Parry Protocol | Efficient Cores |
| Piercing Core | Spike Plating | Bolt Magnet |
| Overload (bought with bolts) | Last Stand | Gel Capacity |

- **Copied weapons.** Ten. Two can be carried. They run on weapon energy and rise through three
  ranks by being used. The cannon takes on their colour.
- **Borrowed weapons.** A glowing capsule in a level lends one for five shots, if possible one
  Flux hasn't won yet: a taste of a Master still ahead.
- **Gear.** Cannon, helmet, frame, boots and two chips, in four rarities: Standard, Tuned,
  Prototype, Legendary. Gear repaints Flux.
- **Bolts.** The one currency, for upgrades, Repair Gels and the Overload.
- **Repair Gel.** The healing item. Flux starts able to carry two.

---

## 12. Missions, levels, secrets

### Story missions

One per sector. The Scrapyard is the guided first mission. All others are hand-built platforming
levels with a fixed route, whose details vary (mirrored or not, the timing of traps). A
beaten Master can be fought again.

### Jobs

Repeatable missions, three on offer at a time, open once Blaze Master is beaten. Maps are generated
fresh.

| Job | Task |
| --- | --- |
| **Scrap Duty** | Destroy a number of one machine |
| **Data Recovery** | Find three to five data cores |
| **Rescue Op** | A worker-bot is stranded. Find it and beam it out |
| **Elite Hunt** | One dangerous machine |
| **Supply Run** | Open three or four supply chests |
| **Sector Purge** | Destroy everything |
| **Tower Run** | Climb a tower of ladders, lifts, rolling scrap and crushers, then fight its Master again |

Jobs have almost no story. [Open]

### Secrets

Hidden rooms sit behind a striped false wall beside a hint panel. Six puzzle kinds: copy a pattern
of lamps, light only one colour, cycle colours, play back a sequence, steer a beam with mirrors,
light all floor plates in one walk. Atlas gives one cryptic hint: "One walk, every plate lit. Step on
one twice, or off them: dark again." And when it opens: "Well, well. Someone likes puzzles."

Also hidden: wall-kick shafts nobody mentions, breakable rock, spy cameras, side ledges with chests.

### Finding the way

A faint trail of yellow arrows on the floor, a yellow marker for the goal now and then, a compass.
Boss gates look the same in every sector: hazard stripes, a robot skull, red beacons, a klaxon.

---

## 13. The lab

Between missions Flux walks through Gauss's lab in third person. It isn't a town and nothing is built
there.

- **The round lab.** The teleporter pad, the briefing table that replays the latest debrief, and Gauss
  in her frozen capsule, a blue heartbeat in its base. Pip and the scrap pup live here. On the wall right of
  the door hang three tall rank boards, the Hall of Fame.
- **The Deployment Hall.** A long corridor. On one end the armory (gear), the forge (workshop), the
  chip lab (circuits), a gold cup in a niche of its own, a trophy case with the Masters' cores and three
  job pads. Then ten pedestals, each with a hologram of its Master: free ones calm and lit, the next one
  burning, the rest dim behind red laser fences. At the far end the Fortress gate, the Spire in the
  window above it.

Three stations are read at a glance by what stands there. The armory: ten lit bays, a copied arm cannon in
each (a dark one waits for its Master), Flux's kit on a stand, a gear locker. The forge: a brick hearth with a
living fire in its arched mouth, an anvil under a lever hammer that really strikes, a quenching trough, tools on a rail.
The chip lab: a bench with a circuit board, a soldering robot arm, a server rack, the chip's plan on a screen.

The armory is open from the start. The forge opens after the first level, the chip lab once
the Blaze Master is down, the Hall of Fame after four missions, so nobody is flooded. When the forge
opens, a short tour walks the player through the first upgrades. Above the upgrade button a green plate
shows what the next level brings (stat, now › after, the gain); after the click those rows light up.

**The leaderboard** ranks lifetime experience. Nobody has to type a name. It is no menu: it hangs in the lab, and opening it (at the
boards or by the rank at the top of the screen) flies the camera there. Dark navy panels under slanted ribbons: places 1 to 10 in the
middle with gold, silver and bronze for the first three, 11 to 20 on the left, 21 to 30 on the right, or the ten round the player once
they stand further down. The player's own line glows blue at the foot of the middle board. A tall phone shows one board at a time, with arrows.

---

## 14. Art, sound, voice, money

**Art.** Chunky, rounded, low-poly 3D with cartoon shading and dark navy outlines. Big heads, round
shoulders, oversized boots and forearms. Each character has to be recognisable by silhouette and one
colour. The Masters, Vex and some machines are being resculpted by hand in higher detail. Signs in the
world use icons, never readable words; the rank boards in the lab are the one exception.

**Sound.** Music and effects are chiptune-flavoured and mostly generated by the game itself, one track per
sector. Speech lowers the music. Strong devices make it live; on all others the same songs and effects play
from recordings, so that no processor time goes into the notes.

**Voice.** 361 recorded lines in each of five languages, made with synthetic voices that were designed for
this cast and given a robot sound.

| Character | Lines | Share of the talking |
| --- | --- | --- |
| Atlas | 225 | Everything in the field |
| Pip | 56 | Debriefs, the ending |
| Flux | 45 | Yelps only |
| Dr. Vex | 33 | Entrances, reactions, laughs |
| Prof. Gauss | 2 | The ending |

**Money.** The game is free. Watching a video is always the player's choice and is offered for: tripled
bolts after a mission, one reboot, a crate of bolts, an extra Repair Gel, an upgrade boost. Ad breaks come
only between missions, just before the next one starts, and only once Blaze Master is beaten, at least two minutes apart. **There are no
ads during any story scene.** Portals without ads hide the offers.

---

## 15. Writing rules

These are the limits the game sets for its writing. A story for the same kind of game inherits them.

**Length**

| Who | Limit |
| --- | --- |
| Atlas | about 7 words, 2 seconds. A few hints run to 12 |
| Dr. Vex | 8 words, 3 seconds |
| Pip | one sentence of about 8 words |
| Flux | 1 to 3 words, and never a sentence with information |
| A whole debrief | 6 to 8 lines, about 25 seconds |
| The complete script today | under 400 lines |

**Craft**

- **One thought per line.** The next line may never come: the player tapped it away.
- **Never explain the plot twice, never assume it was heard.** Each debrief must stand alone.
- **Atlas understates, Vex overstates, Pip explains.** If a line could be said by any of them, rewrite it.
- **A line that matters for play says the verb first:** "Block its fireballs. Slide past the fire waves."
- **Jokes have to survive 38 translations.** Vex's puns are tied to a visible thing (cold, tide, drill,
  lights), so a translator can find another one. Avoid jokes that rest on spelling or on one idiom.
- **Names are variables.** "{weapon} is yours." Sentences must work for any name in that place, in languages
  with grammatical gender too.
- **Tension without cruelty.** Nobody dies. Nobody is tortured, humiliated or in real pain.
- **Show it.** For every line, name the picture that would tell the same thing without it.

**A scene needs to come with:** the trigger, the place, the picture in landscape and portrait, the lines, what
the player may do meanwhile, what happens on skip, and what a player who missed it still has to know.

**Cheap and expensive**

| Cheap | Expensive |
| --- | --- |
| A voice line | A new character with a body and animations |
| A face on a screen, a hologram | Crowds |
| Reusing the valley miniature, the lab, a boss arena | A new place that is seen only once |
| Changing colours and lights | Destruction, water, cloth |
| A cameo by an existing boss | Two characters touching |
| Silhouettes, sounds behind a wall | Lip sync and close facial acting. Nobody here has a mouth |

---

## 16. Loose ends and known contradictions

### Questions the game raises and doesn't answer

1. **The spark.** Something of Vex may have slipped away. The New Game+ sting says yes.
2. **Atlas's first draft.** If Atlas and VEX share a root, what else do they share? Could Atlas turn out the
   same?
3. **Gauss's guilt.** She built the program that enslaved everyone. No one mentions it.
4. **Who runs the city now?** Atlas leaves it to its people. They have never done it.
5. **The Masters after freedom.** What do ten foremen want when nobody gives them a schedule?
6. **The world outside the valley.** Never mentioned.
7. **Where are the people?** No humans, and no one wonders.
8. **Who can feel.** Vex's machines have no minds, the Masters do. Where the line runs, and who drew
    it, is never discussed.

### Contradictions to know about

| Topic | The story says | The game shows |
| --- | --- | --- |
| Beaten Masters | Freed. They kneel, turn back to their colour, beam home | They burst apart. A message says "destroyed!" |
| The Grand Master Bot | It is built from copies of the Masters' designs; the Masters are free and at home | Ten bodies that look like them drop from the sky, and nobody says they are copies |
| Twin Masters in the Fortress | Blaze and Frost are free | "Echoes" of them fight there. Unexplained |
| Fighting a Master again | They are friends now | Rematches without a reason |
| Vex's pronoun | "It" | A male voice |
| Volt Tower | The story notes have amber light from Flux's chest push the red back | Two flashes of colour and the dialogue |
| The last Red Signal | Breaks on the free relays in a big picture | Dialogue only |
| Relay count | "Eleven sectors", "ten relays" | Both true: the Fortress has a relay of its own, but its shield needs the other ten |

---

## 17. Brief for a new game based on Mega Droid

This chapter is for the pitch. **Nothing about the new game is decided.** What follows sorts the ground.

### What Mega Droid hands over

- A world with a clear colour language and a map of eleven places people now know.
- A cast with fixed voices, looks and jobs: Flux, Atlas, Pip, Gauss, Vex.
- Ten Masters with character and hardly any story. They have been enemies for a whole game and never said a word.
- A mystery with a face (the Crimson, left unexplained on purpose) and one with a voice (the spark).
- A theme with room left: *learning beats overwriting.* What comes after freedom?
- Tools that work: the debrief, the ringmaster villain, the voice in your ear, cameos, weapons that unlock bosses.

### Questions a pitch should answer

1. **Sequel, prequel, side story or fresh start?** Must somebody who never played Mega Droid understand it at once?
2. **Who does the player play?** Flux again, the Crimson, a freed Master, someone new?
3. **What is the one-sentence threat, and what is it a mirror of?** Vex worked because Atlas is its twin.
4. **What does the player take from each boss, in the game and in the story?** The boss order is the plot's spine.
5. **What does each win visibly give back?** Trams, water and light did more than any speech.
6. **Where is the midpoint that changes what the fight is about?** Here it is the blueprint.
7. **What is the false victory?** Here it is the shield that holds.
8. **What is the last choice, and whose is it?**
9. **What does the first minute show, without a word?**
10. **Which three images would sell it on a thumbnail?**

### What a pitch could contain

A page of story, the cast with one sample line each, the boss order with one line per boss, the opening minute and the
ending as shot lists, one full debrief as a writing sample, and a list of what is new to build.

### Directions that the loose ends suggest

All **[Suggestion]**, to push against rather than to follow.

- **The second opinion.** The spark has learned from its mistake. It no longer gives orders, it gives *advice*, and the
  city likes it. How do you fight a program people choose?
- **The red one.** The player is the Crimson, before or after. What happened to the first android who could copy
  weapons?
- **Ten foremen, no schedule.** The Masters disagree about how to run a free city. Each boss fight is an argument.
- **First draft.** Atlas starts to finish Vex's sentences.

### Limits that probably stay

Web portals first, short sessions, phones and weak laptops, many languages, no humans, no blood, teen rating. Whether
the new game is also first-person, also free with ads and also voiced is **[Open]**.

---

## 18. Names, glossary and originality

### Names

Studio names, weapon names and character names are fixed as spelled here: Flux, Atlas, Pip, Prof. Gauss, Dr. Vex (the program
is VEX), Dr. Vex Mk-I, Grand Master Bot, Cyber City, Vex Fortress, Control Spire, Red Signal.

### Glossary

| Word | Meaning |
| --- | --- |
| **Android** | Anyone with a mind. The people of Cyber City |
| **Machine** | A mindless product of Vex's factories |
| **Core Master** | A foreman of a sector, and its boss |
| **First crew, second shift** | The first four android Masters, and the five of the outer works |
| **Relay** | A sector's beam station. Lit means free |
| **The Breach** | Ten relays breaking the Fortress shield |
| **The reserve** | Vex's five Masters held back until the airships turn round |
| **Blank core** | Flux's empty mind that nobody can write to |
| **Cannon** | Flux's arm weapon |
| **Overload** | The third charge level |
| **Perfect block, parry** | Blocking at the last moment |
| **KRANCK!** | A hit on a weak spot |
| **Repair Gel** | The healing item |
| **Bolts** | The currency |
| **Debrief** | The film after a story mission |
| **Core Descent** | The three-floor fight against Vex |

### Originality

Mega Droid is an homage to classic robot action games, above all *Mega Man*, and to nobody's characters. The archetypes are
free to use: a small robot with an arm cannon, bosses with themes, a mad doctor. Names, looks, music, catchphrases and scenes
of other works are not.

- The game may evoke the look of that era: big heads, arm cannons, segmented health bars, copied weapons, boss shutters, beam-in teleports. It never uses a
  name or a character from it.
- Flux's head is his own: a swept-back crown, a wraparound visor, one antenna blade. Never a round helmet with a face in it.
- The Crimson nods to the cool red older hero. He has no sword and must not become a copy of one.
- Prof. Gauss is a grandmother and an android, on purpose: not a bearded human inventor.
- Dr. Vex is a type, the vain mad doctor. No quotes and no signature gestures from any film villain.

---

## Appendix A: Atlas in the field, more lines

A sample to catch the voice. All shipped.

**Warnings.** "Plating's cracking. Use a gel." · "Critical! Back off!" · "No gel left. Play it safe." · "Weapon energy low. The
cannon's free." · "Tank's dry." · "Vents. Wait for it… or slide." · "Crusher. Watch the lamp." · "Long drop. Time the
lift." · "Rebooting… Pip's got you."

**Machines seen for the first time.** "{enemy}. Shoot when it peeks." · "Shield. Charge through it." · "{enemy}. Parry, then punish." · "Gold ring. Elite. Careful." · "Fire-coated. It shrugs off fire."

**How a place works.** "That's lava down there. Stay on the metal." · "Forge hammers. Count the beat, then run." · "Ice! Let
go of the stick and you'll keep sliding." · "Wait for the gust to die, then move. Or hide behind a pillar." · "Too deep!
Get out of the water!" · "Light bridges blink! Cross while they glow."

**Later landings in the same sector.** "The Refinery. Hot, hot, hot!" · "Cryo Plant. Brr! Keep moving." · "Sky Docks. Don't look
down!" · "Polarity Works. My compass spins!" · "Rotor Run. Wind in my antenna!" · "The Fortress. We end this."

**At the lab.** "Volt Tower runs level 9 and up." · "They'll outclass you. Train first."

**In a quiet moment.** "Beep. Just checking in." · "You're doing great." · "Gauss would be proud." · "I like our team."

**Pip at the lab.** "Your cannon is falling behind the machines out there. Let's upgrade it!"

---

## Appendix B: notes for the development team

The rules and numbers behind chapters 9 to 14. Where a number here and the build differ, the build wins and this
document is out of date.

### B.1 Combat numbers

| Thing | Value |
| --- | --- |
| Start values | 100 health, 28 weapon energy, 100 power |
| Walking speed | 4.7 m/s |
| Charge, level 1 | 0.55 s, ×2.2 |
| Charge, level 2 (full) | 1.2 s, ×4. Breaks guards |
| Overload | 3 s past full, ×7 |
| Perfect release | Opens 0.08 s after full, lasts 0.24 s. Crit ×1.5 |
| Block | Takes 75 % off every machine's attack, so a quarter gets through: blows and rushes, bullets, blades, beams, waves, stomps, a Master's charged blast, and whatever comes down on a marked spot (mortar shells, boulders, flung scrap, embers, dropped crates; these from any side). The share comes off what the hit would have cost, armour included. Two take more: the Shade's landing (90 %) and a Master's homing missile (all of it). Nothing off the level's own traps |
| Block cost | 0.45 power per point of damage. At zero power the guard breaks for 0.7 s |
| Perfect block | A press at most 0.42 s before the hit (×1.3 on touch). Stuns for 1.6 s, then 1.2 s to counter |
| Slide | 25 power, 0.28 s, 1.5 s cooldown (never under 1 s with skills), untouchable for the first 0.22 s |
| Power regeneration | 26 per second, after a short pause |
| Weak spot | ×1.5 (×1.25 for a hit that crits anyway: a perfect charge does 60 on the body and 75 on the head at level 1), only when the crosshair itself is on it. Aim assist never lands one |
| Weakness | ×2.5 on a Core Master, ×2 on a Grand Master part, ×1.75 for the counter element on a machine |
| Difficulty | Easy ×0.8, medium ×1, hard ×1.25 |

### B.2 Scaling

| Thing | Rule |
| --- | --- |
| Enemy health, damage, XP | +30 %, +14 %, +22 % of the base value per level |
| XP to the next level | `round(60 × level^1.55)`, cap at level 40 |
| Levels in the first mission | Every machine pays its own XP (15 % over its kind's; spy cams, training drones, the red drones in the corridors and the three on the belt hall's deck 5). All shot on the way: level 2 in the round hall, 3 by the Wheel hall, a little short of 4 at the Scrapper, whose fall gives it. The belts' four drones and all else beside the way bring it just before him. Finding the hidden way pays 220 XP once: level 4 before the Scrapper |
| A Core Master's health | About fourteen perfect full charges on the body at the level Flux first reaches him with every machine on the way shot (Scrapper 3, Blaze 7, Frost 9, Volt 11, Gale 12, Magnet 14, Drill 15, Tide 17, Neon 18, Rotor 20). Levels and gear won on the way count at his door. Not Vex or the Grand Master Bot |
| Pause between a boss's attacks | About 1 s for every Core Master and Vex, the Twin Masters 0.8 s, the Gatekeeper 1.2 s. Each ±20 %, ×0.7 in phase 2 (Masters and Vex). The challenge mini-bosses 1.1 to 1.3 s, ×0.75 in phase 2. The Grand Master Bot attacks every 1.5 to 3.2 s, by stage |
| Level-up pick | +10 health, +4 weapon energy or +10 power |
| Elites | ×2.5 health, ×1.3 damage, one affix |
| Champions | Silver ring, +50 % health |
| The player's skill, live | 0 to 100, a stranger has 50. Defence 40 points (a real dodge or a perfect block full, a block 60 %, a hit none; only attacks that would have hit count), aim 25 (shots aimed at a machine; a missed charged one weighs three times a quick one, with the lock-on half; 3.5 s under attack with no machine within 30° of the crosshair count as a missed one, so a player who struggles to turn is seen too), health kept in a fight 20, perfect releases 15. Kept in the save |
| Pause between attacks, bosses and mini-bosses | By skill: ×1.2 at 10 and under, ×1 at 50, ×0.8 at 90 and over, in a straight line |
| Pause between attacks, ordinary machines | The same from 50 up. Under it far longer breaks for a player in trouble: ×1.4 at 35, ×2.1 at 20, ×2.6 at 10 and under. The pause is about 40 % of a round, so from attack to attack that is up to two thirds longer |
| Walking speed, all machines and bosses | By skill: ×0.9, ×1, ×1.2 at the same points |
| Aim | Over skill 60 leaps, lobs, rushes and shots go where Flux is heading, half at 61, fully at 80, at most 4.2 m ahead. Over 80 they learn him: the side he gets out to (two times in three they go there), the beat of his slides (wind-ups then last ×0.92 to ×1.28), and which boss attacks he handles worst. Changing his ways beats it |
| Distance a boss or mini-boss keeps | By skill: its own up to 80, ×0.7 from 90 (a Core Master 3.5 to 6.3 m instead of 5 to 9), never closer than 0.7 m from body to body. The Arc Spider keeps to the walls and the Icebreaker Brute already stands at arm's length |
| Hurrying after an expert | Over skill 80 a boss or mini-boss farther off than it wants to be walks faster on top of its pace: up to ×1.6 from 90, eased in over the first 1.5 m, never over 6 m/s by it (Flux walks 4.7, a slide gets away). Within its distance it walks as before. The Arc Spider does not; the Twin Masters have their own ×1.7 |
| Stepping in | Over skill 80 a boss or mini-boss also comes a step nearer in the first 60 % of a wind-up (about 1.2 m at 95), up to 1 m inside the distance it keeps, never body to body. It stands still where the mark is measured from its place (burrow, bore flight, homing salvo; a mini-boss's lanes, rings and routes) |
| Warning of the bosses | By skill: as built up to 45, ×0.9 at 50, ×0.7 at 80, ×0.6 from 90; never under 0.45 s. Every wind-up and the charge of the blast (3 s to 1.8 s), the Twin Masters and the Grand Master Bot too. Not in the first mission; shells in the air fly as long as ever |
| Warning of the challenge mini-bosses | By skill: ×1 at 10, ×0.9 from 20 to 40, down to ×0.6 at 80 and over; never under 0.45 s |
| The first mission | Pauses and speed follow the skill as everywhere. Nobody aims ahead, learns or closes in, so a lesson's attack comes at Flux; on a replay the Scrapper does |
| Boss tempo | A Master beaten under 15 s: the next has +30 % health and +15 % damage. Under 30 s: +15 % and +7 % |
| New Game+ | +25 % health per cycle, up to 4 cycles. Boss tells and cooldowns ×0.85 per cycle, floor ×0.6. Follow-up attack chance 20 %, +10 % per cycle, up to 40 % |

### B.3 Copied weapons

| Weapon | Energy | Damage |
| --- | --- | --- |
| Scrap Burst | 2 | ×1.5 |
| Flame Wave | 4 | ×3.2 |
| Ice Lance | 4 | ×3.0 |
| Thunder Arc | 5 | ×2.6 |
| Gale Guard | 6 | ×2.2 |
| Magnet Pull | 3 | ×1.8 |
| Drill Bomb | 4 | ×2.8 |
| Bubble Lance | 3 | ×2.4 |
| Neon Blade | 3 | ×2.6 |
| Drone Swarm | 6 | ×2.0 |

Three ranks, earned by kills with the weapon. A **borrowed** weapon costs no energy, holds five shots (three in the
tutorial), earns no weapon XP unless Flux owns it, and never outlives the mission. A regular map has one 35 % of the
time.

### B.4 Skills

Chips are spent on nodes. A node opens when the one before it has a rank. A respec costs 60 bolts plus 25 per chip.

| Cannon | Ranks | Per rank |
| --- | --- | --- |
| Rapid Pellets | 5 | Quick shots +10 % |
| Quick Charge | 3 | Charge time −10 % |
| Mega Charge | 5 | Charged shots +12 % |
| Perfect Timing | 3 | Perfect window +25 %, crit +0.15 |
| Piercing Core | 1 | Level-1 charges break guards too |
| Overload | 1 | The third charge level. 2300 bolts, no chip, never refunded. Opens with Gale Guard |

| Armor | Ranks | Per rank |
| --- | --- | --- |
| Reinforced Frame | 5 | Health +8 % |
| Barrier Tuning | 3 | Block cost −15 %, blocked damage −5 % |
| Parry Protocol | 3 | Window +0.05 s, stun +0.3 s |
| Auto-Repair | 3 | 1 % of health per second out of combat |
| Spike Plating | 3 | Returns 15 % of blocked damage |
| Last Stand | 1 | Survives one lethal hit per mission |

| Core | Ranks | Per rank |
| --- | --- | --- |
| Energy Cells | 5 | Weapon energy +3 |
| Weapon Mastery | 5 | Copied weapons +10 % |
| Efficient Cores | 3 | Energy cost −10 % |
| Slide Boosters | 3 | Cooldown −15 %, cost −5 |
| Bolt Magnet | 3 | Bolts +15 %, pickup radius +40 % |
| Gel Capacity | 2 | One more Repair Gel |

### B.5 Gear and economy

- 19 base items in six slots: cannon, helmet, frame, boots, two chips.
- Drop odds: Standard 60 %, Tuned 28 %, Prototype 10 %, Legendary 2 %. Strength ×1, ×1.12, ×1.26, ×1.45. Bonus stats 0, 1, 2, 3.
- Upgrade: `25 × (item level + upgrades + 1)^1.4` bolts, +8 % each, up to +10, and always at least 1 point on the main stat. A chip's upgrades raise its own bonuses by the same 8 %. Gear can be salvaged for bolts.
- A story Master guarantees a Prototype. A challenge mini-boss gives a Repair Gel, 200 bolts (+15 % per Master beaten beyond the first) and
  an item that is never Standard.
- Repair Gel: 150 bolts in the workshop.
- Pip's supply drop (rewarded, every 4 minutes): half an average mission's income, at least 40 + 20 × level.

### B.6 Missions

- **Story levels** are hand-built with a fixed route. Traps, mirroring and timing vary with the seed.
- **Job maps** are generated on a 3 m grid: 6 to 12 rooms joined into a tree with one or two loops, sliding shutters between
  them, one or two corridor traps on the way. They are flat.
- **Tower Runs** climb: ground hall, ladder shaft, rolling stairs, lift hall, crusher bridge, drops, arena. A fall costs 15 % of the
  health and returns Flux to the last checkpoint.
- **Jobs follow Flux.** Tower and Supply Runs have no level ceiling.
- **Corridor traps** (flame jets, swinging blades) can't be blocked, only slid through. They stop during a fight and never hurt machines.
- **Every room is checked by tests:** secrets must be readable, reachable, on a bare wall and solvable, and no lesson may lock the player in.

### B.7 Teaching

- The coach's icons never time out. Mastery is kept per kind of input, so a keyboard veteran on a phone is taught again.
- One input per icon. "Shift or right-click" was once read as both together.
- Lab stations: armory at once, workshop after the tutorial, circuits after the Blaze Master, leaderboard after 4 missions. Whoever had a station already keeps it.
- A lingering hint comes back when the player doesn't look around, doesn't shoot in a fight or eats blockable hits.

### B.8 Ads and platforms

| Platform | Ads in the game | Cloud save |
| --- | --- | --- |
| CrazyGames | Breaks and rewarded | Yes |
| Poki | Breaks and rewarded | No |
| Playgama (and YouTube Playables) | Breaks and rewarded | Yes |
| GameSnacks | Breaks and rewarded | Yes |
| Yandex Games | Breaks and rewarded | Yes |
| GamePix | Breaks, rewarded, first-load ad | Yes |
| GameDistribution, GameMonetize | Breaks, rewarded, first-load ad | No |
| Kongregate | None | No |
| Glitch | None | Yes |
| Wavedash | None, no reward offers | No |
| itch.io | None, rewards are free | No |
| Android, iOS | Breaks and rewarded | No |

- **Break ads:** none in the first 61 seconds, then at least 121 seconds apart, none before Blaze Master is beaten. The break runs when the
  next level is built and before its first frame. A resumed mission has none.
- **Rewarded:** at most 6 requests in 5 minutes. A button is shown only when an ad is really ready. The reboot for an ad exists once per mission.
- **Bracket:** the portal is told "gameplay" only while a mission is in play with nothing on top of it.
- **Pause:** an ad, a hidden tab and a portal pause freeze the game and silence it. An open menu freezes the game and keeps the sound.

### B.9 Leaderboard

Ranks lifetime XP, which keeps counting past level 40. It is sent only on a personal record. Portals that forbid outside connections (Poki, Yandex,
Playgama) carry a modelled board inside the build, show an exact rank from it and hide the name list, so no invented player is ever shown.
Names are generated unless the portal supplies one.
On such a build only the middle board hangs in the lab, with the player's own place; Playgama's shows the portal's own list.
The boards stay dark until four missions are done.

### B.10 Art and feel rules

- Low poly, rounded, never boxy. Smooth normals, three-step toon shading, dark navy outlines, never pure black.
- Flux is pearl `#eef0f3` over graphite `#3a3f4b`, visor `#161a22`, amber `#ffa733`. Gear repaints the armour and the glow, never the undersuit,
  visor or steel.
- A quick shot hits in the same frame. A charged release has flash, recoil, hit-stop and a camera kick.
- Every enemy attack is readable a beat ahead.
- Loot pops, and its colour tells the rarity. A level-up is an event.
- No flashing above three times a second.
- Two opaque surfaces never lie in the same plane.
- The higher-detail sculpts (bosses, mini-bosses, the Warden, the Bulwark) are used when their build switch is on. Weak devices, struggling medium ones and the lab's holograms use the light
  versions.

### B.11 Input rules

- **The mouse is captured** in play on desktop. The first click captures it and fires nothing. Escape releases it and opens the pause menu. Menus and ads
  hand it back. Where a portal refuses the capture (GameSnacks), dragging looks around and a click on the floor walks there.
- **Press or drag.** A press is a shot, a hold is a charge. A press that travels more than about 10 px (mouse) or 16 px (touch) becomes a look, and the
  charge is dropped, never fired.
- **Touch** can also tap the floor to walk there. Tapped routes never lead up a cliff.
- **Lock-on.** On touch the view eases toward the nearest enemy that has noticed Flux, within 16 m. A look by hand always wins, for 1.1 s after the last
  drag. A captured mouse aims by itself, with only a small snap right under the crosshair.
- **The browser stays out of it.** Context menus, middle and thumb buttons, wheel tab-switching, image dragging, text selection, quick find and F1 are
  cancelled everywhere except in text fields. While the mouse is captured, a guard makes a stray "back" gesture harmless (not on Playgama and YouTube). Browser
  shortcuts and Escape are left alone. Control is never bound: Ctrl+W with W held closes the tab.
- **Other keys:** Tab switches target, M opens the map, P pauses, F1 or ? shows the controls again, F2 mutes. Shift also blocks and Q also slides, but neither
  is taught.
- **Hit reaction:** after a hit Flux can't be hurt for 0.8 s.

### B.12 Finding the way

- **Trail:** up to six yellow chevrons from 1.5 to 8 m ahead along the real path. Hidden in a fight, in a lesson and when the goal is close and in sight.
- **Marker:** a yellow triangle over the goal, seen through walls, for 5 s in every 30 s of play. A skull marks a boss. It never appears over a fight.
- **Boss gate:** the same hazard livery everywhere, a klaxon at first sight from about 9 m. It powers down when the boss falls.
- **After a Master** the way out is the drone from inside the lesson room, never the way back.

### B.13 The finale's numbers

- Lightning on the roof every 3.2 s, 8 % of Flux's health, can't be blocked. Vex attacks ×0.8 of its usual pause on the last floor. Each fall is a 1.6 s scene in
  which nobody can be hurt.
- Grand Master Bot: 2.5 × Vex's health, shared by its parts. The Prism Cannon every 9 s, 1.5 s of warning. A restart from the checkpoint (by choice, or when the defeat countdown runs out) makes it whole again; revived on the spot (ad, repair gel, free reboot), what is broken stays broken.

### B.14 Standard requirements block

> In GENERAL for all work: Do your work on a high-fidelity basis, don't do
> just good enough. Make the interactions feel good, add vfx juice where
> applicable (optimize to not overload the CPU/GPU). Don't take shortcuts.
> After planning, write the plan into `game-implementation-plan.md` to
> continue from if a session ends unexpectedly.
> The game starts right into the first scene, no main menu.
> Fully responsive: all mobile orientations, min portrait 320×658px, tablet
> and desktop up to fullscreen. No fixed px where avoidable — use %, vw/vh.
> Respect safe-area insets. Images are not selectable/draggable like normal
> web content but must allow drag and click events for game logic.
> Optimize for web-game standards: fast jump into gameplay (hot-path
> loading), delay uncritical assets until after first paint.
> Save ALL state variables in one object named `mega_droid_state`.

The object was named `mega_adventure_state` before the game became Mega Droid. Saves under the old name migrate once, locally and from the
cloud (`src/legacyKeys.ts`).
