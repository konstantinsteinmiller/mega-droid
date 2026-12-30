import type { BossId } from '../models/bosses'
import { sceneQuality } from '../engine/quality'
import {
  Sprite, SpriteMaterial, AdditiveBlending, Color, Mesh, MeshBasicMaterial, SphereGeometry, Group, type Scene, type Frustum
} from 'three'
import type { Enemy, Shot, ShotKind, World, Pickup, PickupKind } from './world'
import type { PlayerStats } from './stats'
import { glowTexture } from '../world/textures'
import { Ricochets } from '../fx/ricochets'
import { SHOT_LOOK } from '../fx/chargedShot'
import { Plasma, PlasmaBursts, foeLook, plasmaLook, type PlasmaLook } from '../fx/plasma'
import { hasLineOfSight, floorAt, groundAt, seesFoe, PILLAR_TOP, type Nav } from '../world/nav'
import { WALL_H, CELL, roofAt, roofOfRoom } from '../world/levelGen'
import { parryWindow, wake, golemShielded, wakeGolem, ROCK_G, tryStun, smashLamp, shove, CHAMPION_HP, scraplingHit, bulwarkParries, BULWARK_PARRY_ANIM, BULWARK_RETURN_SPEED, BULWARK_RETURN_CHARGED } from './enemies'
import { FIRE_ON_ICE, freezeProof, iceGuarded } from './iceGolem'
import { Rubble } from '../fx/rubble'
import { hitBossShield } from '../fx/bossShield'
import { elementWave } from '../fx/groundWave'
import { vexGun } from './vexGuns'
import { sentinelTube } from './sentinelTube'
import { spray } from '../fx/tideWave'
import { FIRE } from '../fx/fireGlow'
import { planToss, planTossTo, tossStep } from './pickupToss'
import { buildShotProp, poseShotProp, shellHeading, isShotStyle, type ShotStyle } from '../fx/weaponShots'
import { pushHud } from '../state/hud'
import { incomingShot } from '../state/damageFeed'
import { buildBolt, buildCapsule } from '../models/props'
import { PickupBatch } from '../fx/pickupBatch'
import { leanOn } from '../engine/leanTier'
import { BASE_COLORS } from '../models/enemies'
import { noteHit } from '../models/motion'
import { PLAYER_R, EYE_H, QUICK_HITS_PER_CHARGE } from './constants'
import { scaleXp } from '../data/enemies'
import { COUNTER, type BossDef } from '../data/bosses'
import { fightHook } from '../dev/hook'
import { weakSpotAt, CRIT_WEAK_SPOT_MUL, WEAK_SPOT_MUL } from '../data/weakspots'

/** An Armour Drone's plating lets this share of a quick shot through: at base
 *  stats a perfect full charge is 4 × 1.5 = 6 quick shots, so a drone one
 *  perfect charge downs takes QUICK_HITS_PER_CHARGE taps. (2.3.1 had the
 *  plating crack after six TINKs instead.) */
/** A boss's shield phase: the shimmer at most this often (s), the words at
 *  most this often (s, longer than any one phase: once a phase). */
export const SHIMMER_EVERY = 0.45
export const BOUNCE_SAY_EVERY = 12
export const PLATE_CHIP = (4 * 1.5) / QUICK_HITS_PER_CHARGE

/** A guard broken by a charge shot or a special weapon: what the hit still does. */
export const GUARD_BROKEN = 0.7
/** …on a Hardhat under its helmet (#124). */
export const HARDHAT_COVERED = 0.3
/** A sky shoot's drone (#178) takes this share of a quick shot (a pellet):
 *  about six to bring one down, where one half charge does it. */
export const SKY_PELLET = 0.34

/** Scratch for a weak spot's position. */
const _weak = { x: 0, y: 0, z: 0, r: 0 }

/**
 * ─── Shots, damage, pickups ──────────────────────────────────────────────────
 *
 * Every projectile in the mission (player pellets and charge shots, enemy
 * bullets, lobbed shells, reflected shots) lives in one pool, as does every
 * pickup. Damage in both directions is resolved here so the rules — guards,
 * crits, block, parry, i-frames — have exactly one home.
 */

export interface CombatHost extends World {
  /** A machine's shot ended on geometry (the boss arena counts these). */
  onShotBlocked?(s: Shot): void
  /** A shot aimed at a machine (`Shot.judge`) has ended: did it strike one? */
  onShotJudged?(charged: boolean, landed: boolean, assisted: boolean): void
  /** What `e` sent at Flux went past him, and it would have struck him. */
  onShotPassed?(e: Enemy): void
  /** A machine a lesson still needs takes no damage at all (the block room's
   *  Trooper until the perfect block is learned): every hit tinks off. */
  lessonShield?(e: Enemy): boolean
  /** A parried shot came home to `e`: the share (0..1) of its max health it
   *  may have left after this hit (the block lesson's volley takes it apart
   *  in even thirds), or undefined for a plain hit. */
  reflectShare?(s: Shot, e: Enemy): number | undefined
  /** The perfect block's window now (s): `parryWindow` of the input device
   *  and the Parry skill (absent: the desktop's, with the skill's bonus). */
  parryWindow?(): number
  scene: Scene
  stats: PlayerStats
  hitStop: number
  onEnemyKilled(e: Enemy, xp: number): void
  /** What `e`, worth `xp` anywhere else, pays here (the first mission). */
  killXp?(e: Enemy, xp: number): number
  /** The spots `e`'s bolts land on as a trail (a tutorial room's last
   *  machine, toward its way on), or null for the usual scatter. */
  boltTrail?(e: Enemy): Array<[number, number]> | null
  onPickup(kind: PickupKind, value: number): void
  onPlayerHurt(amount: number): void
  onPlayerDown(): void
  /** Breakable props (crates / barrels): true if the shot struck one.
   *  `charge` is the shot's charge level (0 = a quick shot). */
  shotHitsProp?(x: number, y: number, z: number, r: number, dmg: number, charge: number): boolean
  /** A lesson's subject (the training drone): struck, turned away, or missed. */
  shotHitsLesson?(s: Shot): 'hit' | 'deflect' | null
  /** A player shot bounced off a guard (TINK): `e`, the machine whose guard
   *  it was (a challenge mini-boss's shield earns its one-time hint). */
  onDeflect?(e: Enemy): void
  /** A stage's targets on the walls (a secret's buttons, `sim/secrets.ts`),
   *  tested along the shot's step before the wall stops it: true if one
   *  caught the shot (it ends there). */
  shotHitsStage?(s: Shot): boolean
  /** A player shot over the walls (`Shot.sky`): true if it struck the city's
   *  traffic (a flying taxi or a parcel drone, #169). It ends there. */
  shotHitsSky?(s: Shot): boolean
  /** A charged player shot just cleared the walls (#181): the city's
   *  traffic near its line may steer into it. */
  lureSky?(s: Shot): void
}

/** As thick as a ceiling is drawn, and then some (m): what is over it has left the room. */
const ROOF_SLAB = 1
/** The farthest a shot goes before it is asked what it hit (m): what a 26 m/s one did in 1/30 s. */
const HOP = 0.9

/** How far a player shot flies on once it has cleared the walls (m): far
 *  enough to reach the outer traffic lanes from the level's edge. */
export const SKY_RUN = 260

/**
 * How high a solid cell's wall visibly stands (m): the top of the tallest
 * walkable room beside it (a corridor's: its floor plus a wall), WALL_H on a
 * flat map. Just off the map's edge, the edge cells' wall (a rig's room
 * that runs to it); a solid cell no walkable one touches: −∞.
 */
export const wallTopAt = (nav: Nav, i: number, j: number): number => {
  const map = nav.map
  const t = map.terrain
  let top = -Infinity
  for (let dj = -1; dj <= 1; dj++) {
    for (let di = -1; di <= 1; di++) {
      const a = i + di, b = j + dj
      if (a < 0 || b < 0 || a >= map.w || b >= map.h) continue
      const k = b * map.w + a
      if (nav.solid[k] === 1) continue
      if (!t) return WALL_H
      const r = map.room[k]!
      top = Math.max(top, r >= 0 ? t.wallTop[r]! : t.floor[k]! + WALL_H + 0.8)
    }
  }
  return top
}

/** Distance from (cx, cz) to the segment (ax, az)–(bx, bz). */
const segDistTo = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number): number => {
  const dx = bx - ax
  const dz = bz - az
  const l2 = dx * dx + dz * dz
  const t = l2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / l2))
  return Math.hypot(ax + dx * t - cx, az + dz * t - cz)
}

/** True if a player shot stepping from (px, pz) to (x, z) at height `y` is
 *  over every wall it crosses: a wall the cell test stops it at, but which
 *  stands lower than the shot, is no wall to it (the level's edge, a low
 *  room's walls under a high one's roof). */
export const overWalls = (nav: Nav, px: number, pz: number, x: number, z: number, y: number, needWall = false): boolean => {
  let wall = false
  const steps = Math.max(1, Math.ceil(Math.hypot(x - px, z - pz) / (CELL * 0.5)))
  for (let n = 0; n <= steps; n++) {
    const u = n / steps
    const i = Math.floor((px + (x - px) * u) / CELL)
    const j = Math.floor((pz + (z - pz) * u) / CELL)
    const k = j * nav.map.w + i
    const inside = i >= 0 && j >= 0 && i < nav.map.w && j < nav.map.h
    // A corner pilaster or a doorway's post on this cell's corners, as high as
    // the walls it stands in (and its cap): below that it stops the shot, above
    // it the shot flies over, like over the wall.
    if (nav.posts) {
      const W1 = nav.map.w + 1
      for (let c = 0; c < 4; c++) {
        const vi = i + (c & 1)
        const vj = j + (c >> 1)
        const r = vi >= 0 && vj >= 0 && vi <= nav.map.w && vj <= nav.map.h ? nav.posts[vj * W1 + vi]! : 0
        if (!r || segDistTo(px, pz, x, z, vi * CELL, vj * CELL) >= r * 0.9) continue
        let top = -Infinity
        for (let d = 0; d < 4; d++) {
          const ci = vi - 1 + (d & 1)
          const cj = vj - 1 + (d >> 1)
          const solid = ci < 0 || cj < 0 || ci >= nav.map.w || cj >= nav.map.h || nav.solid[cj * nav.map.w + ci] === 1
          if (solid) top = Math.max(top, wallTopAt(nav, ci, cj))
        }
        if (y <= top + 0.3) return false
        wall = true
      }
    }
    if (inside && nav.solid[k] !== 1) continue
    if (y <= wallTopAt(nav, i, j)) return false
    wall = true
  }
  // `needWall`: only a wall, a corner post or the map's edge may be what
  // stopped it — a closed door's slab is not passed over this way.
  return wall || !needWall
}

/** The highest wall top of the level (m): a shot above it has nothing left
 *  to strike but the sky. */
export const roofOf = (nav: Nav): number => {
  let top = WALL_H
  // (A room with a ceiling is a tower to the rest: no shot leaves it upwards)
  nav.map.terrain?.wallTop.forEach((y, r) => {
    if (y > top && Number.isFinite(y) && !Number.isFinite(roofOfRoom(nav.map, r))) top = y
  })
  return top
}

/** Height of the player's feet: the climb's floors (`nav.floorAt`, and an
 *  enemy's `floor`) lift everything aimed at him; 0 on a flat map. */
const feetOf = (h: World): number => h.player.y ?? 0
/** A tornado takes along whoever stands this high over its foot (m). */
const TWISTER_UP = 2.2

/**
 * Which machine shots the shield takes — the rule, by how the shot flies, so
 * no machine can opt out of it. Every one that flies AT Flux (a bullet, a
 * homing orb, a thrown rock on its short arc) is blockable and a perfect
 * block sends it back: the block lesson promises exactly that. Only a lobbed
 * shell (a mortar round, a golem's boulder) comes down from above on a spot,
 * with a ring on the floor: a shield softens it, it is never sent back.
 */
export const shotBlockable = (kind: ShotKind): boolean => kind !== 'shell'

/**
 * A held shield takes this share off an attack: a quarter gets through (owner,
 * 2026-12-25: "otherwise the shield is pretty useless and players will only
 * ever dodge"). ONE number for all of them, a machine's or a Master's: a blow,
 * a rush, a shot, a blade, a beam, a wave, a stomp, a charged blast, and
 * whatever comes down on a marked spot. A red ring only says it is
 * better to get out of the way.
 */
export const BLOCK_CUT = 0.75
/** (Owner, 2026-12-23) The Shade landing on him (`light`), a weak blow: more of it. */
export const LIGHT_BLOCK_CUT = 0.9

/**
 * The share a held block takes off a hit — the ONE rule, for every attack.
 * Only a level's own hazard (a flame jet, a crusher, the cold: no machine
 * behind it, and nothing that flies) goes through whole. `lob`: indirect fire,
 * a mortar's shell, a boulder, scrap flung onto a marked spot: from any side,
 * whoever sent it. `proj`: a wave or a beam that is hit-tested as an area.
 * (A Master's homing missile leaves nothing at all: `noChip`, `hitPlayer`.)
 */
export const blockCut = (o: { blockable: boolean; kind?: 'melee' | 'aoe' | 'shot'; lob?: boolean; light?: boolean; proj?: boolean }, fromMachine: boolean): number =>
  o.light ? LIGHT_BLOCK_CUT
    : fromMachine || o.blockable || o.lob || o.proj || o.kind === 'shot' ? BLOCK_CUT : 0

const sphereGeo = new SphereGeometry(1, 12, 8)

/** How charged a player shot is: 0 for a quick pellet; a copied weapon's
 *  shots and reflected shots count as charged. */
/** The Drill Bomb's burst: its reach (m) and the share of its damage the
 *  machines round it take. */
const DRILL_BLAST = 2.5
const DRILL_SPLASH = 0.6
/** The Neon Blade's flight left (s) when it turns back. */
const BLADE_TURN = 0.4
/** A Master's homing missile's flight (s, #188): long enough to cross the
 *  arena and turn, then it burns out. */
export const MISSILE_LIFE = 4
/** A seeker (`fireSeeker`): how much faster than its pace it leaves the tube,
 *  and its turn at its sharpest (rad/s): tighter than its reach on him. */
const SEEKER_POP = 1.6
export const SEEKER_TURN = 6.5

/** A missile slid through (#188): its lock is gone, it flies straight on
 *  (into a wall, `update`) and can no longer touch him. */
const loseLock = (h: World, s: Shot): void => {
  s.homePlayer = false
  s.lost = true
  ;(s.sprite.material as SpriteMaterial).color.set('#9aa4b8')
  h.fx.sparks(s.x, s.y, s.z, '#ffffff', 8, 4, 0.16)
  pushHud({ t: 'text', x: s.x, y: s.y + 0.4, z: s.z, key: 'combat.lockLost', color: '#dfe7ff' })
  h.sfx('tink', s.x, s.z)
}

const chargeLevel = (s: Shot): number =>
  s.weapon === 'drillBomb' ? 2 : s.kind === 'charge3' ? 3 : s.kind === 'charge2' || s.kind === 'reflect' ? 2 : s.kind === 'charge1' || s.weapon ? 1 : 0

/** A wall of fire / wind sliding along the floor (boss attack — slide past it). */
interface Wave {
  active: boolean
  x: number
  z: number
  dx: number
  dz: number
  speed: number
  hw: number
  travel: number
  range: number
  dmg: number
  hit: boolean
  /** It ran at Flux as it left. */
  aimed?: boolean
  color: string
  source: Enemy
  /** Whose wave it is (the Grand Master throws each Master's), and how far it has run since its last bolt or burst (m). */
  as?: BossId
  beat?: number
}

/** An expanding shock ring on the floor (boss attack — slide through it). */
interface RingHazard {
  active: boolean
  x: number
  z: number
  r: number
  speed: number
  maxR: number
  dmg: number
  hit: boolean
  color: string
  source: Enemy
}

/** A part and its size; `other`: every second one is this part instead. */
type Throw = [style: ShotStyle, size: number, other?: ShotStyle]
/** What a Core Master's own attack throws, as the weapon it gave Flux (the
 *  same part in flight), and how much larger than Flux's copy of it. The
 *  chain bolt keeps its own effect. */
const BOSS_SHOT: Record<string, Throw> = {
  droneSwarm: ['swarmDrone', 1.15],
  rotorStorm: ['swarmDrone', 1.15],
  carpetBomb: ['finBomb', 1.25],
  magnetMissiles: ['magnetRed', 1.1, 'magnetBlue'],
  polarStorm: ['magnetRed', 1.1, 'magnetBlue'],
  scrapStorm: ['scrapLump', 1.6],
  scrapToss: ['brokenCrate', 1.4],
  lobBarrage: ['vexShell', 1.3],
  bubbleVolley: ['waterBall', 1.15],
  floodRise: ['waterBall', 1.15],
  bladeBoomerang: ['lightCross', 1.45],
  neonVolley: ['lightPink', 1.05, 'lightViolet'],
  iceVolley: ['iceLance', 1.1],
  iceVolleyBig: ['iceLance', 1.1],
  featherFan: ['feather', 1],
  featherStorm: ['feather', 1],
  razorCyclone: ['windBlade', 1.1],
  drillBombs: ['boreBomb', 1.35],
  quake: ['mineRock', 1.3],
  freezeFloor: ['icicle', 1.7],
  flameBurst: ['flame', 1.15],
  orbStorm: ['voltOrb', 1.15]
}
/** The same for the homing salvo every Master has (the others' stays a glow). */
const SALVO_SHOT: Partial<Record<string, Throw>> = {
  frostMaster: ['icicle', 1.1],
  blazeMaster: ['flame', 1.2],
  voltMaster: ['voltOrb', 1],
  galeMaster: ['feather', 1.15],
  magnetMaster: ['magnetRed', 1.05, 'magnetBlue'],
  tideMaster: ['waterDart', 1.15],
  scrapper: ['brokenCrate', 1.05, 'junk'],
  rotorMaster: ['swarmDrone', 1.05],
  drillMaster: ['boreBomb', 0.8],
  vexMk1: ['vexRocket', 1.1]
}
/** And for a Master's echo in the Twin hall (`sim/enemies.ts`): volley, lob. */
const ECHO_SHOT: Partial<Record<string, Partial<Record<string, Throw>>>> = {
  frostMaster: { volley: ['iceLance', 1.1], lob: ['icicle', 1.7] },
  blazeMaster: { volley: ['flame', 1.15] },
  galeMaster: { volley: ['feather', 1] }
}
/** …and an ordinary machine's, by the attack. */
const KIND_SHOT: Partial<Record<string, Partial<Record<string, Throw>>>> = {
  warden: { cannon: ['coreSlug', 1.15] },
  voltling: { shot: ['voltOrb', 0.7] },
  // What a machine that cannot reach him tears loose and lobs, and the Scrapper's own toss
  hopper: { lobFallback: ['scrapLump', 1.1] },
  roller: { lobFallback: ['scrapLump', 1.1] },
  brute: { lobFallback: ['scrapLump', 1.3], scrapToss: ['junk', 1.25, 'scrapLump'] }
}
/** And for a challenge room's mini-boss, by the attack. */
const MINI_SHOT: Partial<Record<string, Partial<Record<string, Throw>>>> = {
  steelHound: { fireball: ['flame', 1.35] },
  burrowWyrm: { spit: ['moltenRock', 1.05] },
  sentinelPrototype: { seekers: ['seeker', 1], mortar: ['podShell', 1.15] },
  mirrorShade: { charged: ['coreSlug', 1.15] },
  // (Its holograms fire whatever it is doing itself)
  glitchStalker: Object.fromEntries(['', 'blink', 'decoys', 'grid', 'circle', 'ram'].map(a => [a, ['lightPink', 0.9, 'lightViolet'] as Throw]))
}
/** The halo round fire and ice: deep enough in colour that the light added
 *  over the shot never burns it out to white. */
const HALO: Partial<Record<ShotStyle, string>> = { flame: '#c8300a', moltenRock: '#d0440c', icicle: '#2f86cc', voltOrb: '#3a48e0', feather: '#0c8a70', windBlade: '#0c8a70', magnetRed: '#b8142c', magnetBlue: '#1450cc', scrapLump: '#2f4fb0', waterBall: '#0c55b4', waterDart: '#0c55b4', brokenCrate: '#8a4a12', junk: '#8a4a12', lightCross: '#a01288', lightPink: '#a01288', lightViolet: '#4a1cc0', swarmDrone: '#4c8a0c', boreBomb: '#a8560a', mineRock: '#6b4526', vexShell: '#8a1420', vexRocket: '#b8142c', seeker: '#b0480c', podShell: '#8a1420', coreSlug: '#c02a14' }
/** What flies without a halo: fire is its own glow (one over it burns it out to
 *  white), and two dozen bombs at once have their marks on the floor. */
const bare = (style?: string): boolean => style === 'flame' || style === 'finBomb'
/** What breaks into boards and iron where it ends (`fx/scrapWave.ts`), and into stones (`fx/drillWave.ts`). */
const breaks = (s: Shot): boolean => s.prop?.style === 'brokenCrate' || s.prop?.style === 'junk' || s.prop?.style === 'mineRock'
/** The slow orb that hunts Flux: hot pink, a hostile colour (it was all but white). */
const ORB_GLOW = '#ff3f9a'
/** How high a lobbed shell arches (m), and one let go of up in the air. */
const LOB_RISE = 4.5
const DROP_RISE = 0.7
const _head = [0, 0, 0]

/** Low-quality devices get half the special weapons' trail particles. */
const LOW_FX = sceneQuality() === 'low'

export class CombatSystem {
  shots: Shot[] = []
  pickups: Pickup[] = []
  waves: Wave[] = []
  rings: RingHazard[] = []
  readonly root = new Group()
  /** Crate golems' stones in flight and their debris. */
  readonly rubble: Rubble
  /** Weak shots glancing off a guard (`fx/ricochets.ts`). */
  readonly ricochets: Ricochets
  /** What a plasma shot leaves the buster with and ends in. */
  readonly bursts = new PlasmaBursts()
  /** A weak device draws the bolts and capsules together. */
  private batch: PickupBatch | null = null
  /** Plasma nobody flies just now. */
  private idlePlasma: Plasma[] = []
  private host: CombatHost
  /** Where the current shot just TINKed off something (a guard, a shield, a
   *  crate, a training drone's bubble): its middle, for the bounce's normal. */
  private tinkAt: { x: number; y: number; z: number } | null = null

  constructor(host: CombatHost) {
    this.host = host
    host.scene.add(this.root)
    if (leanOn('draws')) this.batch = new PickupBatch(this.root)
    this.rubble = new Rubble(this.root)
    this.ricochets = new Ricochets(host.fx)
    this.root.add(this.ricochets.root, this.bursts.root)
    // Some from the start: their shaders are built behind the loading screen,
    // not by the first shot (more are made if a fight needs them).
    for (let k = 0; k < 10; k++) {
      const p = new Plasma()
      p.root.visible = false
      this.idlePlasma.push(p)
      this.root.add(p.root)
    }
    // The first shot of the pool too (a boulder's halo, a boss's orb: its
    // sprite's shader linked in the middle of a boss fight, 2026-12-26).
    const first = this.acquire()
    first.active = false
    first.sprite.visible = first.core!.visible = false
    // A golem reads the shots in flight to see a charge coming (World.shots)
    host.shots = this.shots
  }

  // ─── Shot pool ─────────────────────────────────────────────────────────────

  private acquire(): Shot {
    let s = this.shots.find(x => !x.active)
    if (!s) {
      const glowMat = new SpriteMaterial({ map: glowTexture(), color: new Color('#ffffff'), transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false })
      const sprite = new Sprite(glowMat)
      sprite.renderOrder = 6
      const core = new Mesh(sphereGeo, new MeshBasicMaterial({ color: new Color('#ffffff'), toneMapped: false }))
      this.root.add(sprite, core)
      s = {
        active: false, owner: 'player', kind: 'pellet', x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0,
        dmg: 0, crit: false, radius: 0.1, life: 0, pierce: 0, hitIds: [], homing: null, turn: 0, source: null,
        blockable: true, sx: 0, sy: 0, sz: 0, tx: 0, tz: 0, t: 0, dur: 0, color: '#ffffff', sprite, core,
        element: 'none', weapon: '', homePlayer: false, destructible: false, burn: 0, freeze: 0
      }
      this.shots.push(s)
    }
    s.active = true
    s.hitIds.length = 0
    s.homing = null
    s.weakOf = null
    s.weakBest = Infinity
    s.source = null
    s.pierce = 0
    s.crit = false
    s.t = 0
    s.pt = 0
    s.element = 'none'
    s.weapon = ''
    s.back = false
    s.sky = false
    s.judge = 0
    s.assisted = false
    s.aimed = false
    s.homePlayer = false
    s.destructible = false
    s.missile = false
    s.seeker = 0
    s.lost = false
    s.burn = 0
    s.freeze = 0
    s.rock = null
    this.dropProp(s)
    s.sprite.visible = true
    s.core!.visible = true
    this.dropPlasma(s)
    return s
  }

  private dropPlasma(s: Shot): void {
    if (!s.plasma) return
    s.plasma.root.visible = false
    this.idlePlasma.push(s.plasma)
    s.plasma = null
  }

  /** Draw it as plasma from here on, a ball of radius `r`. */
  private wear(s: Shot, look: PlasmaLook, r: number): void {
    if (!s.plasma) {
      s.plasma = this.idlePlasma.pop() ?? null
      if (!s.plasma) {
        s.plasma = new Plasma()
        this.root.add(s.plasma.root)
      }
    }
    s.plasma.dress(look, r)
    s.plasma.root.visible = true
    s.sprite.visible = s.core!.visible = false
    this.posePlasma(s, s.x, s.y, s.z)
  }

  /** The buster fires it, but it is another weapon's: the plain glow and core again. */
  plainShot(s: Shot): void {
    this.dropPlasma(s)
    s.sprite.visible = s.core!.visible = true
  }

  private roofNav: Nav | null = null
  private roofY = WALL_H
  /** The level's highest wall top (`roofOf`), worked out once a level. */
  private roof(): number {
    const nav = this.host.nav
    if (nav !== this.roofNav) {
      this.roofNav = nav
      this.roofY = roofOf(nav)
    }
    return this.roofY
  }

  private dropProp(s: Shot): void {
    if (s.prop) s.prop.root.visible = false
    s.prop = null
  }

  /**
   * Fly this shot as a weapon's own part (`fx/weaponShots.ts`) instead of a
   * round core: the glow stays (it is also the parry cue), the body is the
   * drill, magnet, crystal… `size`: against the part's own length.
   */
  setShotStyle(s: Shot, style: string, size = 1, halo = isShotStyle(style) ? HALO[style] : undefined): void {
    if (!isShotStyle(style)) return
    s.props ??= {}
    let p = s.props[style]
    if (!p) {
      p = buildShotProp(style)
      s.props[style] = p
      this.root.add(p.root)
    }
    this.dropProp(s)
    this.dropPlasma(s)
    s.prop = p
    s.propSize = size
    p.root.visible = true
    s.core!.visible = false
    s.sprite.visible = !bare(style)
    if (halo) {
      s.color = halo
      ;(s.sprite.material as SpriteMaterial).color.set(halo)
    }
    // Posed now, so a shot spawned between a sync and the next draws in place.
    poseShotProp(p, s.x, s.y, s.z, s.vx, s.vy, s.vz, size, -s.life)
  }

  /** Counts a Master's shots of two kinds (red, blue, red…). */
  private thrown = 0

  /** A Core Master's own attack throws that Master's weapon. */
  private themeBossShot(s: Shot, e: Enemy): void {
    const t = e.challenge ? MINI_SHOT[e.challenge.spec.id]?.[e.attack] : e.echoOf ? ECHO_SHOT[e.echoOf]?.[e.attack] : !e.bossId ? KIND_SHOT[e.kind]?.[e.attack] : e.attack === 'homingSalvo' ? SALVO_SHOT[e.bossId] : BOSS_SHOT[e.attack]
    if (t) this.setShotStyle(s, t[2] && this.thrown++ % 2 ? t[2] : t[0], t[1])
  }

  private look(s: Shot, kind: keyof typeof SHOT_LOOK, glowColor?: string): void {
    const L = SHOT_LOOK[kind]!
    glowColor = (s.prop && HALO[s.prop.style]) ?? glowColor
    s.sprite.visible = !bare(s.prop?.style)
    ;(s.sprite.material as SpriteMaterial).color.set(glowColor ?? L.glow)
    s.sprite.scale.setScalar(L.g)
    ;(s.core!.material as MeshBasicMaterial).color.set(L.core)
    s.core!.scale.setScalar(L.r)
    s.color = glowColor ?? L.glow
    s.radius = L.r
    if (!s.prop && (kind === 'enemy' || kind === 'shell' || kind === 'reflect')) this.wear(s, foeLook(kind, s.color), L.r)
  }

  /**
   * A buster shot. `weakOf`: fired with the crosshair on that machine's weak
   * spot (`weakIdx`: which one) — the shot flies at the spot and may land
   * it (×1.5), once. Every other
   * shot, the aim assist's included, can only hit bodies.
   */
  spawnPlayerShot(kind: 'pellet' | 'charge1' | 'charge2' | 'charge3', x: number, y: number, z: number, dx: number, dy: number, dz: number, dmg: number, crit: boolean, target: Enemy | null, weakOf: Enemy | null = null, weakIdx = 0): Shot {
    const s = this.acquire()
    s.owner = 'player'
    s.kind = kind
    s.x = s.px = x
    s.y = s.py = y
    s.z = s.pz = z
    const speed = kind === 'pellet' ? 34 : kind === 'charge1' ? 30 : 28
    s.vx = dx * speed
    s.vy = dy * speed
    s.vz = dz * speed
    s.dmg = dmg
    s.crit = crit
    s.life = 1.4
    s.pierce = kind === 'pellet' ? 0 : kind === 'charge1' ? 1 : 3
    s.homing = weakOf ?? target
    s.weakOf = weakOf
    s.weakIdx = weakIdx
    s.turn = kind === 'pellet' ? 4 : 2.5
    s.blockable = true
    this.look(s, kind, crit ? '#ffd84a' : undefined)
    if (kind !== 'pellet') s.radius *= 1.8
    this.wear(s, plasmaLook(kind, crit), SHOT_LOOK[kind]!.r)
    // Fired from a buster already through the wall (Flux pressed up to it,
    // the muzzle sits ahead of him): the shot ends on that wall, and nothing
    // beyond it is touched.
    if (!hasLineOfSight(this.host.nav, this.host.player.x, this.host.player.z, x, z)) {
      this.wallHit(s)
      this.kill(s)
    }
    return s
  }

  /** Whether what flies from (x, z) along (vx, vz) meets Flux where he stands now. */
  private bearsOn(x: number, z: number, vx: number, vz: number, half = 0.75): boolean {
    const dx = this.host.player.x - x
    const dz = this.host.player.z - z
    const l = Math.hypot(vx, vz) || 1
    return dx * vx + dz * vz > 0 && Math.abs(dx * vz - dz * vx) / l < half
  }

  spawnEnemyShot(e: Enemy, x: number, y: number, z: number, dx: number, dy: number, dz: number, speed: number, dmg: number): Shot {
    const s = this.acquire()
    s.owner = 'enemy'
    s.kind = 'enemy'
    s.x = s.px = x
    s.y = s.py = y
    s.z = s.pz = z
    const l = Math.hypot(dx, dy, dz) || 1
    s.vx = (dx / l) * speed
    s.vy = (dy / l) * speed
    s.vz = (dz / l) * speed
    s.dmg = dmg
    s.life = 3
    s.source = e
    s.aimed = this.bearsOn(x, z, s.vx, s.vz)
    if (e.kind === 'golem') {
      // A crate golem throws a real stone, on an arc (ROCK_G in update)
      s.kind = 'rock'
      s.blockable = shotBlockable(s.kind)
      this.look(s, 'rock')
      s.core!.visible = false
      s.rock = this.rubble.stone(false)
      return s
    }
    s.blockable = shotBlockable(s.kind)
    const glow = e.element === 'fire' ? '#ff7a2a' : e.element === 'ice' ? '#7fe8ff' : e.element === 'volt' ? '#fff04a' : '#ff5a3a'
    this.look(s, 'enemy', glow)
    this.themeBossShot(s, e)
    return s
  }

  spawnWave(e: Enemy, x: number, z: number, dx: number, dz: number, speed: number, hw: number, range: number, dmg: number, color: string, as?: BossId): void {
    const l = Math.hypot(dx, dz) || 1
    let w = this.waves.find(q => !q.active)
    if (!w) {
      w = { active: false, x: 0, z: 0, dx: 0, dz: 0, speed: 0, hw: 0, travel: 0, range: 0, dmg: 0, hit: false, color, source: e }
      this.waves.push(w)
    }
    Object.assign(w, { active: true, x, z, dx: dx / l, dz: dz / l, speed, hw, travel: 0, range, dmg, hit: false, color, source: e, as: as ?? e.bossId, beat: 0, aimed: this.bearsOn(x, z, dx, dz, hw) })
  }

  spawnRing(e: Enemy, x: number, z: number, speed: number, maxR: number, dmg: number, color: string): void {
    let r = this.rings.find(q => !q.active)
    if (!r) {
      r = { active: false, x: 0, z: 0, r: 0, speed: 0, maxR: 0, dmg: 0, hit: false, color, source: e }
      this.rings.push(r)
    }
    Object.assign(r, { active: true, x, z, r: 0.3, speed, maxR, dmg, hit: false, color, source: e })
    // The Frost, the Blaze, the Volt and the Gale Master's rings are ice, fire, lightning and wind, the Magnet Master's his field, the Tide Master's a breaker, the Scrapyard Master's scrap, the Neon Master's tubes of light, the Rotor Master's his wash, the Drill Master's the floor breaking open; the others' are plain.
    const wave = elementWave(this.host, e)
    if (wave) wave.cast(x, z, maxR, speed)
    else this.host.shocks.spawnLinear(x, z, speed, maxR, color)
  }

  /** A slow homing energy orb — can be blocked, parried or shot down. */
  fireOrb(e: Enemy, x: number, y: number, z: number, speed: number, dmg: number): void {
    const h = this.host
    const s = this.spawnEnemyShot(e, x, y, z, h.player.x - x, feetOf(h) + EYE_H - 0.45 - y, h.player.z - z, speed, dmg)
    s.homePlayer = true
    s.aimed = true
    s.destructible = true
    s.life = 5
    s.turn = 1.8
    this.look(s, 'enemy', ORB_GLOW)
    if (s.plasma) this.wear(s, foeLook('orb', ORB_GLOW), 0.2)
    // A Master's weapon in flight keeps a smaller halo (it is also the parry cue).
    s.sprite.scale.setScalar(s.prop ? 0.9 : 1.3)
    s.core!.scale.setScalar(0.2)
    s.radius = 0.25
  }

  /**
   * A Master's homing missile (#188): launched along (dx, dz), it turns at
   * most `turn` rad/s after Flux, so a sidestep late enough outruns its turn.
   * Not to be shot down: a block takes it whole (a perfect one sends it
   * back), and a slide through it breaks its lock — it flies straight on
   * until a wall stops it. Its own pool slot, like every shot.
   */
  fireMissile(e: Enemy, x: number, y: number, z: number, dx: number, dz: number, speed: number, turn: number, dmg: number, color: string): void {
    const s = this.spawnEnemyShot(e, x, y, z, dx, 0, dz, speed, dmg)
    s.homePlayer = true
    s.aimed = true
    s.missile = true
    s.life = MISSILE_LIFE
    s.turn = turn
    this.look(s, 'enemy', color)
    if (s.plasma) this.wear(s, foeLook('orb', color), 0.24)
    s.sprite.scale.setScalar(s.prop ? 1 : 1.5)
    s.core!.scale.setScalar(0.24)
    s.radius = 0.28
  }

  /**
   * The Sentinel Prototype's seeker: a slow missile that pops out of its tube
   * along (dx, dy, dz), tips over and comes after Flux. It turns tighter than
   * he is wide, so no sidestep shakes it off and it never circles him; it
   * can not be shot down. A slide through it breaks its lock, a held shield
   * takes a shot's share, a perfect block all of it (and does not send it
   * back). It ends on a wall, after `life` s, or with its machine.
   */
  fireSeeker(e: Enemy, x: number, y: number, z: number, dx: number, dy: number, dz: number, speed: number, life: number, dmg: number): void {
    const s = this.spawnEnemyShot(e, x, y, z, dx, dy, dz, speed * SEEKER_POP, dmg)
    s.homePlayer = true
    s.aimed = true
    s.missile = true
    s.seeker = speed
    s.life = life
    s.sprite.scale.setScalar(s.prop ? 1.05 : 1.5)
    s.radius = 0.28
  }

  /** A seeker's flight, a tick on: slowing from its launch to its pace, its
   *  nose brought round to him ever more sharply. */
  private seek(s: Shot, dt: number): void {
    const h = this.host
    s.t += dt
    const sp = s.seeker! * (1 + (SEEKER_POP - 1) * Math.exp(-3 * s.t))
    const was = Math.hypot(s.vx, s.vy, s.vz) || 1
    let [x, y, z] = [s.vx / was, s.vy / was, s.vz / was]
    if (s.homePlayer) {
      const ax = h.player.x - s.x
      const ay = feetOf(h) + EYE_H - 0.45 - s.y
      const az = h.player.z - s.z
      const al = Math.hypot(ax, ay, az) || 1
      const cos = Math.max(-1, Math.min(1, (x * ax + y * ay + z * az) / al))
      const turn = Math.min(SEEKER_TURN, 2.2 + 6 * s.t) * dt
      // Across its flight, towards him (dead astern: over its side)
      let [qx, qy, qz] = [ax / al - x * cos, ay / al - y * cos, az / al - z * cos]
      let ql = Math.hypot(qx, qy, qz)
      if (ql < 1e-4) { [qx, qy, qz] = [z, 0, -x]; ql = Math.hypot(qx, qz) || 1 }
      const a = Math.min(turn, Math.acos(cos))
      const [c, n] = [Math.cos(a), Math.sin(a) / ql]
      ;[x, y, z] = [x * c + qx * n, y * c + qy * n, z * c + qz * n]
    }
    s.vx = x * sp
    s.vy = y * sp
    s.vz = z * sp
    // Close up its halo draws in: the white flash says 'now', it does not blind him
    const near = Math.min(1, Math.hypot(h.player.x - s.x, h.player.z - s.z) / 3.2)
    s.sprite.scale.setScalar(1.05 * Math.max(0.4, near))
    if (near < 0.8) return
    // Smoke behind it, and its burner
    if (Math.random() < (LOW_FX ? 0.2 : 0.5)) h.fx.emit({ x: s.x - x * 0.45, y: s.y - y * 0.45, z: s.z - z * 0.45, vy: 0.35, color: '#6b6472', size: 0.2, sizeEnd: 0.5, life: 0.7 })
    if (!s.lost && Math.random() < 0.6) h.fx.emit({ x: s.x - x * 0.4, y: s.y - y * 0.4, z: s.z - z * 0.4, vx: -x, vy: -y, vz: -z, color: '#ff8a3a', size: 0.26, sizeEnd: 0.04, life: 0.22 })
  }

  /** A seeker goes off, on him, his shield or by itself. */
  private burstSeeker(s: Shot): void {
    this.host.fx.orbBurst(s.x, s.y, s.z, '#ff8a3a', 0.45)
    this.host.sfx('explode', s.x, s.z)
    this.kill(s)
  }

  private updateHazards(dt: number): void {
    const h = this.host
    const px = h.player.x
    const pz = h.player.z
    for (const w of this.waves) {
      if (!w.active) continue
      const step = w.speed * dt
      w.x += w.dx * step
      w.z += w.dz * step
      w.travel += step
      // The Gale Master's is a tornado (`fx/wind.ts`), with a little dust at its foot
      const wind = w.as === 'galeMaster' ? h.wind : null
      const ground = h.map.terrain ? Math.max(-60, groundAt(h.map, w.x, w.z)) : 0
      wind?.twister(w, w.x, w.z, w.hw, ground)
      // The Tide Master's is a breaker (`fx/tideWave.ts`), spray off its lip
      const tide = w.as === 'tideMaster' ? h.tide : null
      tide?.surge(w, w.x, w.z, w.dx, w.dz, w.hw)
      for (let k = 0; tide && k < (LOW_FX ? 1 : 2); k++) {
        const o = (Math.random() * 2 - 1) * w.hw
        spray(h.fx, w.x - w.dz * o, w.z + w.dx * o, w.dx * 4, w.dz * 4, tide.waterline)
      }
      // The Neon Master's is a fence of light (`fx/neonWave.ts`)
      const neon = w.as === 'neonMaster' ? h.neon : null
      neon?.fence(w, w.x, w.z, w.dx, w.dz, w.hw)
      // The Rotor Master's is a roll of air (`fx/rotorWave.ts`)
      const rotor = w.as === 'rotorMaster' ? h.rotor : null
      rotor?.roll(w, w.x, w.z, w.dx, w.dz, w.hw)
      // The Grand Master's own: broken ground heaving along (the Drill Master's
      // foot and core), a fence of bolts (the Volt Master's)
      const drill = w.as === 'drillMaster' ? h.drill : null
      drill?.mound(w, w.x, w.z, w.hw / 0.85)
      const volt = w.as === 'voltMaster' ? h.volt : null
      if ((drill || volt) && (w.beat = (w.beat ?? 0) + step) > (volt ? 0.9 : 1.3)) {
        w.beat = 0
        drill?.burst(w.x, 0.1, w.z, 0.7)
        const up = 0.15 + Math.random() * 0.9
        volt?.strike(w.x + w.dz * w.hw, up, w.z - w.dx * w.hw, w.x - w.dz * w.hw, 1.2 - up, w.z + w.dx * w.hw)
      }
      // Flames / gusts along the wave front
      for (let k = 0; k < (tide || neon || rotor || drill ? 0 : wind ? 1 : volt ? 2 : 5); k++) {
        const o = (Math.random() * 2 - 1) * w.hw
        h.fx.emit({
          x: w.x - w.dz * o, y: FIRE.y + Math.random() * FIRE.ySpread, z: w.z + w.dx * o,
          vy: FIRE.rise + Math.random() * FIRE.riseSpread, color: wind ? '#5fcfb4' : w.color, size: wind ? 0.24 : FIRE.size, sizeEnd: FIRE.sizeEnd, life: FIRE.life
        })
      }
      const along = (px - w.x) * w.dx + (pz - w.z) * w.dz
      const lat = Math.abs((px - w.x) * -w.dz + (pz - w.z) * w.dx)
      if (!w.hit && Math.abs(along) < 0.7 && lat < w.hw + PLAYER_R * 0.5) {
        w.hit = true
        w.aimed = false
        // (A tornado stands taller than a dock: whoever is up there is in it too)
        const up = wind && feetOf(h) - ground > -0.5 && feetOf(h) - ground < TWISTER_UP ? feetOf(h) : undefined
        h.hitPlayer(w.source, w.dmg, { blockable: false, fromX: w.x - w.dx, fromZ: w.z - w.dz, kind: 'aoe', proj: true, ...(up === undefined ? {} : { floorY: up }) })
      }
      if (w.aimed && along < -0.7) {
        w.aimed = false
        h.onShotPassed?.(w.source)
      }
      if (w.travel > w.range || !hasLineOfSight(h.nav, w.x - w.dx * step, w.z - w.dz * step, w.x, w.z)) w.active = false
    }
    for (const r of this.rings) {
      if (!r.active) continue
      r.r += r.speed * dt
      const d = Math.hypot(px - r.x, pz - r.z)
      if (!r.hit && Math.abs(d - r.r) < 0.6) {
        r.hit = true
        h.hitPlayer(r.source, r.dmg, { blockable: false, fromX: r.x, fromZ: r.z, kind: 'aoe' })
      }
      if (r.r >= r.maxR) r.active = false
    }
  }

  private readonly readied = new Set<string>()

  /** Build what this machine throws while the level loads (hidden): its first
   *  shot must not compile a shader in the middle of a fight. */
  readyShots(e: Enemy): void {
    const own = !e.challenge && !e.echoOf && !e.bossId ? Object.values(KIND_SHOT[e.kind] ?? {}) : e.challenge ? Object.values(MINI_SHOT[e.challenge.spec.id] ?? {}) : e.echoOf ? Object.values(ECHO_SHOT[e.echoOf] ?? {}) : e.bossId === 'vexMk1' ? [BOSS_SHOT.flameBurst, BOSS_SHOT.orbStorm, BOSS_SHOT.iceVolley, BOSS_SHOT.lobBarrage, SALVO_SHOT.vexMk1] : [SALVO_SHOT[e.bossId ?? '']]
    for (const t of own) if (t) for (const id of [t[0], t[2]]) if (id && !this.readied.has(id)) { this.readied.add(id); this.root.add(buildShotProp(id).root) }
  }

  lobShell(e: Enemy, tx: number, tz: number, dur: number, dmg: number): void {
    const s = this.acquire()
    s.owner = 'enemy'
    s.kind = 'shell'
    s.sx = e.x
    s.sy = (e.floor ?? 0) + 1.0
    s.sz = e.z
    s.x = s.px = s.sx
    s.y = s.py = s.sy
    s.z = s.pz = s.sz
    s.tx = tx
    s.tz = tz
    s.t = 0
    s.dur = dur
    s.rise = LOB_RISE
    s.dmg = dmg
    s.life = dur + 0.5
    s.source = e
    s.aimed = Math.hypot(this.host.player.x - tx, this.host.player.z - tz) < 1.9 + PLAYER_R
    s.blockable = shotBlockable(s.kind)
    this.look(s, 'shell')
    if (e.kind === 'golem') {
      // The golem's boulder, from over its head, in a faint dust halo: grey
      // and close round the stone (a 1.5 m brown one tinted the whole boulder
      // into a muddy blob as it flew at the camera, owner 2026-12-14)
      s.sy = s.y = s.py = (e.floor ?? 0) + 2.05 * e.rig.root.scale.x
      s.core!.visible = false
      ;(s.sprite.material as SpriteMaterial).color.set('#8a8478')
      s.sprite.scale.setScalar(0.95)
      this.dropPlasma(s)
      s.sprite.visible = true
      s.rock = this.rubble.stone(true)
    } else this.themeBossShot(s, e)
    // Dr. Vex's shells leave the two tubes on his back, in turn
    // (the Sentinel Prototype's the four of its pod)
    const tube = s.prop?.style === 'vexShell' ? vexGun(e, this.thrown++ % 2 ? 'lobL' : 'lobR') : s.prop?.style === 'podShell' ? sentinelTube(e, this.thrown++).from : null
    if (tube) {
      s.sx = s.x = s.px = tube.x
      s.sy = s.y = s.py = tube.y
      s.sz = s.z = s.pz = tube.z
      this.host.fx.flash(tube.x, tube.y, tube.z, '#ffb070', 1.2, 0.12)
    }
    // Bombs dropped by a Master who hovers over it all: from under him, hardly up first
    if (s.prop?.style === 'finBomb' && e.y > 1.5) {
      s.sy = s.y = s.py = (e.floor ?? 0) + e.y + 0.4
      s.rise = DROP_RISE
    }
  }

  // ─── Update ────────────────────────────────────────────────────────────────

  update(whole: number): void {
    const h = this.host
    for (const s of this.shots) for (let k = 0, n = s.active ? this.hops(s, whole) : 1, dt = whole / n; k < n && (k === 0 || s.active); k++) {
      if (!s.active) {
        // Ended elsewhere (a Gale Guard leaf ate it): its stone crumbles too
        if (s.rock) this.kill(s)
        if (s.prop) this.dropProp(s)
        continue
      }
      s.px = s.x
      s.py = s.y
      s.pz = s.z
      s.life -= dt
      if (s.seeker && s.owner === 'enemy' && (s.life <= 0 || s.source?.state === 'dead')) { this.burstSeeker(s); continue }
      if (s.life <= 0) { this.kill(s); continue }

      if (s.kind === 'shell') {
        s.pt = s.t
        s.t += dt
        const k = Math.min(1, s.t / s.dur)
        s.x = s.sx + (s.tx - s.sx) * k
        s.z = s.sz + (s.tz - s.sz) * k
        // Lands on whatever floor is at the target (the climb: a ledge).
        const ty = Math.max(-60, floorAt(h.nav, s.tx, s.tz))
        s.y = s.sy * (1 - k) + ty * k + Math.sin(k * Math.PI) * (s.rise ?? LOB_RISE)
        const ice = s.prop?.style === 'icicle'
        // A golem's boulder sheds a little dust, not a fuse's sparks
        if (ice) h.fx.emit({ x: s.x + (Math.random() - 0.5) * 0.3, y: s.y, z: s.z + (Math.random() - 0.5) * 0.3, color: '#a8e6ff', size: 0.3, sizeEnd: 0.05, life: 0.4, gravity: 2 })
        // (Nor does a bomb: two dozen of them fall at once)
        else if (!s.rock && !breaks(s) && s.prop?.style !== 'finBomb') h.fx.emit({ x: s.x, y: s.y, z: s.z, color: '#ffb070', size: 0.35, sizeEnd: 0.05, life: 0.3, vy: 0.5 })
        else if (s.rock && Math.random() < 0.4) h.fx.emit({ x: s.x, y: s.y, z: s.z, color: '#8a7a62', size: 0.45, sizeEnd: 0.1, life: 0.35, vy: 0.3 })
        if (k >= 1) {
          if (s.rock || breaks(s)) {
            h.fx.sparks(s.x, ty + 0.3, s.z, '#b3a386', 16, 6, 0.24)
            h.fx.flash(s.x, ty + 0.4, s.z, '#e8d8b8', 1.8, 0.16)
          } else if (ice) {
            // It shatters: splinters and a puff of cold
            h.fx.sparks(s.x, ty + 0.3, s.z, '#dff7ff', 20, 7, 0.26)
            h.fx.sparks(s.x, ty + 0.2, s.z, '#5fb4e8', 10, 3.5, 0.6)
            h.fx.flash(s.x, ty + 0.4, s.z, '#8fdcff', 1.8, 0.16)
          } else {
            h.fx.orbBurst(s.x, ty + 0.4, s.z, '#ff7a3a', 0.7)
            if (s.prop?.style === 'podShell') s.source?.spill?.(s.x, ty, s.z, 1.15)
            // Fire and bits of its casing
            if (s.prop?.style === 'vexShell' || s.prop?.style === 'podShell') {
              h.fx.sparks(s.x, ty + 0.3, s.z, '#e8dccb', 8, 7, 0.16)
              for (let q = 0; q < (LOW_FX ? 5 : 12); q++) h.fx.emit({ x: s.x + (Math.random() - 0.5) * 1.2, y: ty + 0.2, z: s.z + (Math.random() - 0.5) * 1.2, vy: FIRE.rise + Math.random() * 3, color: FIRE.color, size: 0.9, sizeEnd: FIRE.sizeEnd, life: 0.45 })
            }
          }
          h.shocks.spawn(s.x, ty + 0.05, s.z, 2.0, ice ? '#9fe8ff' : '#ff5a3a', 0.35)
          h.shake(0.3)
          h.sfx(s.rock || breaks(s) ? 'stomp' : 'explode', s.x, s.z)
          if (Math.hypot(h.player.x - s.x, h.player.z - s.z) < 1.9 + PLAYER_R) {
            // From the gun that lobbed it (the landing point is often Flux's
            // own feet, no direction). Not the shield's (`shotBlockable`).
            h.hitPlayer(s.source, s.dmg, { blockable: s.blockable, fromX: s.sx, fromZ: s.sz, kind: 'aoe', lob: true, floorY: ty })
          } else if (s.aimed && s.source) h.onShotPassed?.(s.source)
          this.kill(s)
        }
        continue
      }

      // A Master's missile (#188) turns toward him at most `turn` rad/s,
      // level with his chest; once its lock is lost it flies straight.
      if (s.seeker) this.seek(s, dt)
      else if (s.missile) {
        if (s.homePlayer) {
          const want = Math.atan2(h.player.x - s.x, h.player.z - s.z)
          const sp = Math.hypot(s.vx, s.vz) || 1
          let da = want - Math.atan2(s.vx, s.vz)
          while (da > Math.PI) da -= Math.PI * 2
          while (da < -Math.PI) da += Math.PI * 2
          const a = Math.atan2(s.vx, s.vz) + Math.max(-s.turn * dt, Math.min(s.turn * dt, da))
          s.vx = Math.sin(a) * sp
          s.vz = Math.cos(a) * sp
          s.vy = (feetOf(h) + EYE_H - 0.45 - s.y) * 2
        } else s.vy = 0
        if (s.prop?.style === 'icicle') {
          // A few flakes, not a cloud
          if (Math.random() < 0.4) h.fx.emit({ x: s.x + (Math.random() - 0.5) * 0.3, y: s.y + (Math.random() - 0.5) * 0.3, z: s.z + (Math.random() - 0.5) * 0.3, color: '#7cc8f0', size: 0.16, sizeEnd: 0.03, life: 0.45, gravity: 2 })
        } else if (s.prop?.style !== 'flame' && Math.random() < 0.6) h.fx.emit({ x: s.x, y: s.y, z: s.z, color: s.lost ? '#9aa4b8' : s.color, size: 0.4, sizeEnd: 0.05, life: 0.3 })
      } else if (s.homePlayer) {
        // Enemy orbs curve toward the player
        const ax = h.player.x - s.x
        const ay = feetOf(h) + EYE_H - 0.45 - s.y
        const az = h.player.z - s.z
        const al = Math.hypot(ax, ay, az) || 1
        const sp = Math.hypot(s.vx, s.vy, s.vz)
        const k = Math.min(1, s.turn * dt)
        s.vx += ((ax / al) * sp - s.vx) * k
        s.vy += ((ay / al) * sp - s.vy) * k
        s.vz += ((az / al) * sp - s.vz) * k
        if (Math.random() < 0.5) h.fx.emit({ x: s.x, y: s.y, z: s.z, color: '#d3fbff', size: 0.35, sizeEnd: 0.05, life: 0.25 })
      }
      // Embers off a molten rock
      if (s.prop?.style === 'moltenRock' && Math.random() < (LOW_FX ? 0.25 : 0.55)) {
        h.fx.emit({ x: s.x + (Math.random() - 0.5) * 0.25, y: s.y + (Math.random() - 0.5) * 0.25, z: s.z + (Math.random() - 0.5) * 0.25, vx: s.vx * 0.25, vz: s.vz * 0.25, color: Math.random() < 0.5 ? '#ff7a1c' : '#ffb02e', size: 0.3, sizeEnd: 0.04, life: 0.35, gravity: 1.5 })
      }
      // Homing (gentle — a tap should hit what it was aimed at, strafing or not)
      if (s.homing && s.homing.state !== 'dead') {
        const e = s.homing
        // A weak-spot shot keeps to the spot; any other, to the body's middle.
        const onWeak = s.weakOf === e
        if (onWeak) weakSpotAt(e, _weak, s.weakIdx)
        const ax = (onWeak ? _weak.x : e.x) - s.x
        const ay = (onWeak ? _weak.y : e.y + (e.floor ?? 0) + e.def.aimY) - s.y
        const az = (onWeak ? _weak.z : e.z) - s.z
        const al = Math.hypot(ax, ay, az) || 1
        const sp = Math.hypot(s.vx, s.vy, s.vz)
        const k = Math.min(1, s.turn * dt)
        s.vx += ((ax / al) * sp - s.vx) * k
        s.vy += ((ay / al) * sp - s.vy) * k
        s.vz += ((az / al) * sp - s.vz) * k
        const nl = Math.hypot(s.vx, s.vy, s.vz) || 1
        s.vx = (s.vx / nl) * sp
        s.vy = (s.vy / nl) * sp
        s.vz = (s.vz / nl) * sp
      }

      // The Neon Blade turns at half its flight and sweeps back through the
      // same machines (it may hit each again).
      if (s.weapon === 'neonBlade' && s.owner === 'player' && !s.back && s.life < BLADE_TURN) {
        s.back = true
        s.vx = -s.vx
        s.vy = -s.vy
        s.vz = -s.vz
        s.hitIds.length = 0
      }
      // A golem's rock falls along its arc (a parried one flies back straight)
      if (s.kind === 'rock') s.vy -= ROCK_G * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.z += s.vz * dt

      // The Flame Wave hugs the floor it rolls over (a step up or down, a
      // ramp); over a gap it holds its height. Fired upward it flies its
      // aim and is left alone.
      if (s.weapon === 'flameWave' && s.vy === 0) {
        const f = floorAt(h.nav, s.x, s.z, s.y + 0.6)
        if (f > -Infinity && Math.abs(f + 0.45 - s.y) < 1.2) s.y = f + 0.45
      }
      // A copied weapon's own trail: what it IS reads in flight.
      if (s.kind === 'special') this.specialTrail(s)
      // Trails for charged shots
      if (s.kind === 'reflect') h.fx.emit({ x: s.x, y: s.y, z: s.z, color: s.color, size: 0.6, sizeEnd: 0.05, life: 0.22 })
      // A charge sheds embers that hang in the air behind it, the more the fuller
      const lvl = s.plasma ? chargeLevel(s) : 0
      if (lvl && Math.random() < (s.crit ? 0.4 : 0.1) + lvl * 0.3 - (LOW_FX ? 0.3 : 0)) {
        const a = Math.random() * Math.PI * 2
        const ox = Math.cos(a)
        const oy = Math.sin(a)
        const oz = Math.random() - 0.5
        const r = s.radius * 0.7
        const L = s.plasma!.look
        h.fx.emit({
          x: s.x + ox * r, y: s.y + oy * r, z: s.z + oz * r, vx: ox * 1.6 + s.vx * 0.1, vy: oy * 1.6 + s.vy * 0.1, vz: oz * 2 + s.vz * 0.1,
          color: Math.random() < 0.4 ? L.hot : Math.random() < 0.5 ? L.accent : L.glow, size: 0.1 + lvl * 0.03, sizeEnd: 0.02, life: 0.25 + Math.random() * 0.25, gravity: 1.5, drag: 2
        })
      }

      // A wall button sits on the wall's face: its test comes first, or the
      // wall would always stop the shot short of it.
      if (s.owner === 'player' && h.shotHitsStage?.(s)) {
        this.kill(s)
        continue
      }

      // Over every wall top (#169): nothing in the level stops it, and it
      // flies on into the sky — over the walls there is no roof, so a shot
      // the walls no longer stop must not end at its usual range either.
      // A player shot the cell test would stop, but which flies over the
      // walls there (lower than the level's highest roof: a low room's
      // walls, the level's edge), is out over them too: no invisible wall
      // stops it. Its own visible walls still do, below their tops.
      // (Over a cover pillar it flies on; under a ceiling it is never over the walls)
      const high = s.y > floorAt(h.nav, s.x, s.z) + PILLAR_TOP
      const stopped = !hasLineOfSight(h.nav, s.px, s.pz, s.x, s.z, !high)
      const covered = h.map.terrain?.roofs ? Math.min(roofAt(h.map, s.px, s.pz), roofAt(h.map, s.x, s.z)) : Infinity
      const over = s.owner === 'player' && !(s.y < covered + ROOF_SLAB && covered < Infinity) && (s.y > this.roof() ||
        (s.y > floorAt(h.nav, s.x, s.z) + 0.02 && stopped && overWalls(h.nav, s.px, s.pz, s.x, s.z, s.y, true)) ||
        (!!s.sky && s.y > floorAt(h.nav, s.x, s.z) + 0.02 && overWalls(h.nav, s.px, s.pz, s.x, s.z, s.y)))
      if (over) {
        if (!s.sky) {
          s.sky = true
          s.life = Math.max(s.life, SKY_RUN / (Math.hypot(s.vx, s.vy, s.vz) || 1))
          if (chargeLevel(s) > 0) h.lureSky?.(s)
        }
        if (h.shotHitsSky?.(s)) {
          this.kill(s)
          continue
        }
      } else if (s.y < floorAt(h.nav, s.x, s.z) + 0.02 || stopped || (s.y > covered && s.py <= covered + ROOF_SLAB)) {
        this.wallHit(s)
        if (s.owner === 'enemy') h.onShotBlocked?.(s)
        this.kill(s)
        continue
      }

      if (s.owner === 'player') {
        // Shooting down orbs
        let popped = false
        for (const o of this.shots) {
          if (!o.active || o.owner !== 'enemy' || !o.destructible) continue
          const rr = o.radius + s.radius + 0.25
          if ((o.x - s.x) ** 2 + (o.y - s.y) ** 2 + (o.z - s.z) ** 2 < rr * rr) {
            h.fx.sparks(o.x, o.y, o.z, '#d3fbff', 10, 5)
            this.kill(o)
            s.judge = 0
            popped = true
            break
          }
        }
        if (popped && s.pierce <= 0) { this.kill(s); continue }
        this.tinkAt = null
        const lesson = h.shotHitsLesson?.(s)
        if (lesson === 'deflect') this.bounce(s)
        if (lesson === 'deflect' || (lesson === 'hit' && s.pierce <= 0)) { this.kill(s); continue }
        if (lesson === 'hit') s.pierce--
        this.tinkAt = null
        if (h.shotHitsProp?.(s.x, s.y, s.z, s.radius, s.dmg, chargeLevel(s))) {
          h.fx.sparks(s.x, s.y, s.z, s.color, 6, 4)
          this.bounce(s)
          if (s.pierce <= 0) { this.kill(s); continue }
          s.pierce--
        }
        for (const e of h.enemies) {
          if (e.state === 'dead' || e.offstage || e.buried || s.hitIds.includes(e.id)) continue
          // A challenge mini-boss's own parts first: a shield drone or a decoy
          // takes the shot, or a blinked-out body lets it by.
          const own = e.challenge?.spec.behaviour.shot?.(h, e, e.challenge.mem, s)
          if (own === 'pass') continue
          if (own === 'catch') { this.kill(s); break }
          // A shot aimed at this machine's weak spot: on the spot, it lands
          // there; still closing on it, the body does not catch it first;
          // once it has passed it by, it is an ordinary shot.
          if (s.weakOf === e) {
            weakSpotAt(e, _weak, s.weakIdx)
            const d = Math.hypot(_weak.x - s.x, _weak.y - s.y, _weak.z - s.z)
            if (d < _weak.r + s.radius + 0.12 && seesFoe(h.nav, s.x, s.z, e)) {
              s.hitIds.push(e.id)
              s.weakOf = null
              this.tinkAt = null
              this.hitEnemyWithShot(e, s, true)
              this.bounce(s)
              if (s.pierce <= 0) { this.kill(s); break }
              s.pierce--
              continue
            }
            if (d < (s.weakBest ?? Infinity) - 0.001) {
              s.weakBest = d
              continue
            }
            s.weakOf = null
          }
          const ex = e.x - s.x
          const ey = e.y + (e.floor ?? 0) + e.def.aimY * (e.elite ? 1.18 : 1) - s.y
          const ez = e.z - s.z
          const rr = e.def.hitR * (e.elite ? 1.18 : 1) + s.radius
          if (ex * ex + ey * ey + ez * ez > rr * rr) continue
          // Close enough, but the wall it stopped short of stands between:
          // a (fat, charged) shot must not reach a machine behind it
          if (!seesFoe(h.nav, s.x, s.z, e)) continue
          // A Bulwark's shield parries it back at him (`bulwarkParries`).
          if (e.kind === 'bulwark' && bulwarkParries(e, chargeLevel(s), !!s.weapon, s.px, s.pz, h.player.x, h.player.z, Math.random())) {
            this.returnShot(s, e)
            break
          }
          s.hitIds.push(e.id)
          // A shot that only TINKs off a sleeping golem stops there, piercing or not
          const bounced = golemShielded(e)
          this.tinkAt = null
          const plasma = s.plasma?.look
          this.hitEnemyWithShot(e, s)
          // What only TINKed did not go off
          if (plasma) this.bursts.spawn(plasma, s.x, s.y, s.z, this.tinkAt ? 0.4 : 1, 0.6)
          if (plasma && !this.tinkAt && chargeLevel(s) >= 2) {
            h.fx.sparks(s.x, s.y, s.z, plasma.accent, LOW_FX ? 6 : 14, 9, 0.2)
            if (s.crit || s.kind === 'charge3') h.shake(0.3)
          }
          this.bounce(s)
          if (bounced || s.pierce <= 0) { this.kill(s); break }
          s.pierce--
        }
      } else {
        // A missile slid through (#188) has lost him: it only finds a wall now.
        if (s.lost) continue
        const dx = h.player.x - s.x
        const dy = feetOf(h) + EYE_H - 0.45 - s.y
        const dz = h.player.z - s.z
        const rr = 0.5 + s.radius
        // Late-window flash: the shot glints white when a block now would parry
        // — timed to the moment it TOUCHES him (rr out), not to his middle. Timed
        // to the middle, a slow orb (4 m/s) glinted 0.1 s before it landed: a
        // press on the glint always came in after the hit.
        const eta = Math.max(0, Math.hypot(dx, dy, dz) - rr) / (Math.hypot(s.vx, s.vy, s.vz) || 1)
        incomingShot(h.player, s.x, s.z, s.px, s.pz, s.vx, s.vz) // an off-screen shot whizzes from its side
        if (s.blockable && eta < (h.parryWindow?.() ?? parryWindow('mouse', h.stats.parryBonus))) {
          ;(s.sprite.material as SpriteMaterial).color.set('#ffffff')
          s.plasma?.tell()
        }
        if (dx * dx + dy * dy + dz * dz < rr * rr) {
          const r = h.hitPlayer(s.source, s.dmg, { blockable: s.blockable, fromX: s.px, fromZ: s.pz, kind: 'shot', noChip: s.missile && !s.seeker })
          // (A seeker that meets him just after another hit goes off for nothing: it does not hang in his face)
          if (s.seeker && !(r === 'miss' && h.combat.slideT > 0)) this.burstSeeker(s)
          else if (r === 'parry') {
            s.missile = false
            this.reflect(s)
          } else if (r !== 'miss') this.kill(s)
          else if (s.missile && h.combat.slideT > 0) loseLock(h, s)
        } else if (s.aimed && dx * s.vx + dz * s.vz < 0) {
          s.aimed = false
          if (s.source) h.onShotPassed?.(s.source)
        }
      }
    }
    const dt = whole
    this.updateHazards(dt)
    this.updatePickups(dt)
    this.rubble.update(dt, h.nav)
    this.ricochets.update(dt)
    this.bursts.update(dt)
  }

  /**
   * Something the shot struck just TINKed (it took nothing): note its middle.
   * The shot loop then sends a quick shot glancing off it (`bounce`). Hosts
   * call it for their own guards (a crate, a crane's load, a training drone).
   */
  noteTink(x: number, y: number, z: number): void {
    this.tinkAt = { x, y, z }
  }

  /** A quick shot that just TINKed glances off to the side
   *  instead of vanishing where it struck (`fx/ricochets.ts`). */
  private bounce(s: Shot): void {
    const t = this.tinkAt
    this.tinkAt = null
    if (!t || s.owner !== 'player' || s.kind !== 'pellet') return
    this.ricochets.spawn(s.x, s.y, s.z, s.vx, s.vy, s.vz, s.x - t.x, s.y - t.y, s.z - t.z, s.color)
  }

  /** In how many hops a shot goes this step: none longer than what it is meant to
   *  hit is wide, or it would be past it (a weak device's step is up to 1/15 s). */
  private hops(s: Shot, dt: number): number {
    const n = s.kind === 'shell' || dt < 0.034 ? 1 : Math.max(1, Math.ceil(Math.hypot(s.vx, s.vy, s.vz) * dt / HOP - 0.05))
    s.hops = n
    return n
  }

  /** What lies about, as this picture's view sees it (`fx/pickupBatch.ts`). */
  syncPickups(view: Frustum): void { this.batch?.sync(this.pickups, view) }

  /** Per-frame visual interpolation. */
  sync(whole: number): void {
    const h = this.host
    for (const s of this.shots) {
      if (!s.active) continue
      // (It ran the last step in hops: the picture runs on the last of them)
      const alpha = Math.max(0, 1 - (1 - whole) * (s.hops ?? 1))
      const x = s.px + (s.x - s.px) * alpha
      const y = s.py + (s.y - s.py) * alpha
      const z = s.pz + (s.z - s.pz) * alpha
      s.sprite.position.set(x, y, z)
      s.core!.position.set(x, y, z)
      if (s.rock) {
        // Tumbling on the way (its remaining life is a free, steady clock)
        s.rock.position.set(x, y, z)
        s.rock.rotation.set(s.life * 9, s.life * 4, s.life * 6)
      }
      if (s.prop) {
        // A lobbed shell has no velocity of its own: it noses along its arc.
        // (Worked out from the arc, drawn frame by drawn frame: its ticks'
        // steps would turn it over in jerks.)
        const [vx, vy, vz] = s.kind === 'shell'
          ? shellHeading(Math.min(1, ((s.pt ?? s.t) + (s.t - (s.pt ?? s.t)) * alpha) / s.dur), s.dur, s.rise ?? LOB_RISE, s.sx, s.sy, s.sz, s.tx, Math.max(-60, floorAt(h.nav, s.tx, s.tz)), s.tz, _head)
          : [s.vx, s.vy, s.vz]
        // Its remaining life is a free, steady clock (it only counts down)
        poseShotProp(s.prop, x, y, z, vx!, vy!, vz!, s.propSize ?? 1, -s.life)
      }
      // Player shots start small and grow over their first ~2.5 m, so a
      // charge shot leaving the buster does not white out the screen.
      if (s.owner === 'player' && s.kind !== 'reflect') {
        const L = SHOT_LOOK[s.kind]!
        const d = Math.hypot(x - h.player.x, z - h.player.z)
        const k = Math.min(1, Math.max(0.15, (d - 0.4) / 2.5))
        s.sprite.scale.setScalar(L.g * k * (s.prop ? 0.6 : 1))
      }
      if (s.plasma) this.posePlasma(s, x, y, z)
    }
    for (const p of this.pickups) {
      if (!p.active) continue
      p.root.position.set(p.x, p.y, p.z)
    }
  }

  /** A plasma shot where it is drawn, small as it leaves the buster (`sync`), and its light on the floor. */
  private posePlasma(s: Shot, x: number, y: number, z: number): void {
    const h = this.host
    const d = Math.hypot(x - h.player.x, z - h.player.z)
    // (One that comes at him draws in a little at the last, not to blind him)
    const grow = s.owner === 'enemy' ? Math.min(1, 0.55 + d / 3) : s.kind === 'reflect' ? 1 : Math.min(1, Math.max(0.15, (d - 0.4) / 2.5))
    // Its life runs down: turned round, it is a clock
    s.plasma!.pose(x, y, z, s.vx, s.vy, s.vz, grow, 6 - s.life)
    s.plasma!.lightFloor(x, y, z, floorAt(h.nav, x, z), grow)
  }

  /** A shot ends on a wall (or the floor) where it last was: sparks, and a
   *  charged one bursts. */
  private wallHit(s: Shot): void {
    const h = this.host
    const y = Math.max(0.1, s.py)
    if (s.rock) {
      h.fx.sparks(s.px, y, s.pz, '#b3a386', 8, 4, 0.2)
      h.sfx('punch', s.px, s.pz)
    } else if (s.plasma) {
      const lvl = chargeLevel(s)
      this.bursts.spawn(s.plasma.look, s.px, y, s.pz, 0.8, 0.35, s.owner === 'enemy')
      h.fx.sparks(s.px, y, s.pz, s.color, [5, 9, 14, 22][lvl]!, 4 + lvl, 0.18)
    } else {
      h.fx.sparks(s.px, y, s.pz, s.color, 12, 4)
      h.fx.flash(s.px, y, s.pz, s.color, 1.2, 0.14)
    }
  }

  /** The player's quick shot that has flown longest ends silently, to make room for a new one (the three-in-flight rule must never swallow a click). */
  retireOldestPellet(): void {
    let old: Shot | null = null
    for (const s of this.shots) if (s.active && s.kind === 'pellet' && s.owner === 'player' && (!old || s.life < old.life)) old = s
    if (old) {
      old.judge = 0
      this.kill(old)
    }
  }

  private kill(s: Shot): void {
    if (s.active && s.weapon === 'drillBomb' && s.owner === 'player') this.blast(s)
    s.active = false
    if (s.judge) {
      const landed = s.hitIds.length > 0
      // (What it was meant for fell to something else on the way: no miss)
      if (landed || s.homing?.state !== 'dead') this.host.onShotJudged?.(s.judge === 2, landed, !!s.assisted)
      s.judge = 0
    }
    s.sprite.visible = false
    if (s.core) s.core.visible = false
    this.dropPlasma(s)
    if (breaks(s)) {
      const floor = Math.max(-60, floorAt(this.host.nav, s.x, s.z))
      ;(s.prop?.style === 'mineRock' ? this.host.drill : this.host.scrap)?.burst(s.x, Math.max(floor + 0.2, s.y), s.z, s.kind === 'shell' ? 1.15 : 0.7, floor)
    } else if (s.prop?.style === 'moltenRock') {
      const floor = Math.max(-60, floorAt(this.host.nav, s.x, s.z))
      s.source?.spill?.(s.x, Math.max(floor + 0.15, s.y), s.z, 0.75)
    } else if (s.prop?.style === 'boreBomb' && s.kind === 'shell') this.host.drill?.burst(s.x, Math.max(-60, floorAt(this.host.nav, s.x, s.z)) + 0.15, s.z, 1.1, Math.max(-60, floorAt(this.host.nav, s.x, s.z)))
    this.dropProp(s)
    if (s.rock) {
      // A stone breaks where it ends: on a wall, the floor, Flux, a golem
      this.rubble.crumble(s.x, s.y, s.z, s.kind === 'shell' ? 7 : 4)
      this.rubble.drop(s.rock)
      s.rock = null
    }
  }

  /** A Drill Bomb bursts: every machine within DRILL_BLAST takes part of
   *  its damage (the one it struck took the full hit already), and the
   *  blast cracks open cracked rock in reach. */
  private blast(s: Shot): void {
    const h = this.host
    h.fx.orbBurst(s.x, s.y, s.z, '#ffb12a', 1.2)
    h.fx.sparks(s.x, s.y, s.z, '#ffe08a', 18, 8, 0.26)
    h.fx.sparks(s.x, s.y, s.z, '#8a6a52', 12, 5, 0.3)
    h.shake(0.25)
    h.sfx('explode', s.x, s.z)
    for (const e of h.enemies) {
      if (e.state === 'dead' || e.offstage || e.buried || s.hitIds.includes(e.id)) continue
      const ey = e.y + (e.floor ?? 0) + e.def.aimY
      if ((e.x - s.x) ** 2 + (ey - s.y) ** 2 + (e.z - s.z) ** 2 > (DRILL_BLAST + e.def.hitR) ** 2) continue
      if (!hasLineOfSight(h.nav, s.x, s.z, e.x, e.z)) continue
      e.lastWeapon = 'drillBomb'
      this.damageEnemy(e, Math.round(s.dmg * DRILL_SPLASH), { crit: false, charge: 2, fromX: s.x, fromZ: s.z, x: e.x, y: ey, z: e.z, color: '#ffb12a', special: true, weapon: 'drillBomb' })
    }
    h.shotHitsProp?.(s.x, s.y, s.z, DRILL_BLAST, s.dmg, 2)
  }

  /**
   * A Bulwark's shield parries a shot of Flux's: it flies back at him as the
   * Bulwark's own (blockable, and a perfect block sends it back again), with
   * a flare on the shield and the parry's ring.
   */
  private returnShot(s: Shot, e: Enemy): void {
    const h = this.host
    const charged = chargeLevel(s) >= 1
    const ey = e.y + (e.floor ?? 0) + e.def.aimY * (e.elite ? 1.18 : 1)
    // From the shield's face, a little in front of the droid.
    const x = e.x + Math.sin(e.yaw) * 0.8
    const z = e.z + Math.cos(e.yaw) * 0.8
    this.kill(s)
    const back = this.spawnEnemyShot(e, x, ey, z, h.player.x - x, feetOf(h) + EYE_H - 0.45 - ey, h.player.z - z, BULWARK_RETURN_SPEED, Math.max(1, Math.round(e.dmg * (charged ? BULWARK_RETURN_CHARGED : 1) * (e.returnMul ?? 1))))
    back.life = 2
    this.look(back, 'enemy', '#ff8a4a')
    if (charged) this.wear(back, foeLook('shell', '#ff8a4a'), 0.2)
    e.flash = Math.max(e.flash, 0.5)
    // The shove (`bulwarkShove`): its shield punched out at the shot.
    e.parryAnim = BULWARK_PARRY_ANIM
    h.fx.flash(x, ey, z, '#ff6a3a', 1.8, 0.16)
    h.fx.sparks(x, ey, z, '#ffd0a0', 12, 6, 0.16)
    pushHud({ t: 'text', x: e.x, y: ey + 1.1, z: e.z, key: 'combat.parry', color: '#ff8a4a' })
    h.sfx('parry', e.x, e.z)
    noteHit(e.mo, e.anim, charged ? 0.8 : 0.45, e.x, e.z, e.yaw, s.px, s.pz, true)
  }

  /** Parried enemy shot flies back at its owner, twice as hard. */
  private reflect(s: Shot): void {
    s.owner = 'player'
    s.kind = 'reflect'
    s.vx = -s.vx * 1.6
    s.vy = -s.vy
    s.vz = -s.vz * 1.6
    s.dmg = Math.round(this.host.stats.busterDmg * 2.5 + s.dmg)
    s.homing = s.source
    s.weakOf = null
    s.turn = 8
    s.life = 2
    s.hitIds.length = 0
    this.look(s, 'reflect')
    // A parried rock goes back as a rock, lit cyan
    if (s.rock) {
      this.dropPlasma(s)
      s.core!.visible = false
      s.sprite.visible = true
    }
  }

  // ─── Damage to enemies ─────────────────────────────────────────────────────

  /**
   * The special weapons' flight: Flame Wave rolls along the floor in real
   * fire (rising flames, embers); Ice Lance leaves frost mist and glinting
   * shards; Scrap Burst sheds hot metal chips that fall; the thrown Gale
   * leaves swirl. A few pooled particles a step (half on low quality).
   */
  private specialTrail(s: Shot): void {
    const fx = this.host.fx
    const k = LOW_FX ? 0.5 : 1
    const r = Math.random
    switch (s.weapon) {
      case 'flameWave':
        {
          // The wave's face stands across its travel: flames spread sideways
          // to it (and along its rise when it climbs).
          const hl = Math.hypot(s.vx, s.vz) || 1
          const sx = -s.vz / hl
          const sz = s.vx / hl
          const sp = Math.hypot(s.vx, s.vy, s.vz) || 1
          for (let n = 0; n < 4; n++) {
            if (r() > k) continue
            const w = (r() - 0.5) * 1.4
            const a = (r() - 0.5) * 0.7
            fx.emit({ x: s.x + sx * w + (s.vx / sp) * a, y: s.y - 0.3 + r() * 0.3 + (s.vy / sp) * a, z: s.z + sz * w + (s.vz / sp) * a, vx: s.vx * 0.15, vy: 1.8 + r() * 1.6, vz: s.vz * 0.15, color: r() < 0.35 ? '#fff27a' : r() < 0.6 ? '#ffa23a' : '#ff5a1f', size: 0.7 + r() * 0.4, sizeEnd: 0.05, life: 0.45 + r() * 0.2 })
          }
        }
        if (r() < 0.3 * k) fx.emit({ x: s.x, y: s.y, z: s.z, vx: (r() - 0.5) * 3, vy: 2.5 + r() * 2, vz: (r() - 0.5) * 3, color: '#ffd35a', size: 0.12, sizeEnd: 0.02, life: 0.7, gravity: 6 })
        break
      case 'iceLance':
        if (r() < 0.8 * k) fx.emit({ x: s.x, y: s.y, z: s.z, vx: (r() - 0.5) * 0.6, vy: (r() - 0.5) * 0.6, vz: (r() - 0.5) * 0.6, color: '#dffbff', size: 0.5, sizeEnd: 0.9, life: 0.35 })
        if (r() < 0.5 * k) fx.emit({ x: s.x + (r() - 0.5) * 0.3, y: s.y + (r() - 0.5) * 0.3, z: s.z + (r() - 0.5) * 0.3, color: r() < 0.5 ? '#ffffff' : '#8ff2ff', size: 0.16, sizeEnd: 0.02, life: 0.5, gravity: 2 })
        break
      case 'scrapBurst':
        if (r() < 0.45 * k) fx.emit({ x: s.x, y: s.y, z: s.z, vx: (r() - 0.5) * 2.5, vy: 1 + r() * 1.5, vz: (r() - 0.5) * 2.5, color: r() < 0.5 ? '#c9d3e6' : '#ffb04a', size: 0.14, sizeEnd: 0.03, life: 0.45, gravity: 9 })
        break
      case 'magnetPull':
        // Field lines: red and blue sparks curling round the shot.
        if (r() < 0.7 * k) {
          const a = s.life * 24
          const red = r() < 0.5
          fx.emit({ x: s.x + Math.cos(a) * 0.3 * (red ? 1 : -1), y: s.y + Math.sin(a) * 0.3, z: s.z, color: red ? '#ff4a5e' : '#5a8cff', size: 0.22, sizeEnd: 0.02, life: 0.3 })
        }
        break
      case 'droneSwarm':
        // A rotor's whirl of lime sparks and a thin exhaust.
        if (r() < 0.6 * k) {
          const a = s.life * 50
          fx.emit({ x: s.x + Math.cos(a) * 0.25, y: s.y + 0.1, z: s.z + Math.sin(a) * 0.25, color: '#b8ff5a', size: 0.14, sizeEnd: 0.02, life: 0.2 })
        }
        break
      case 'neonBlade':
        // A spinning arc of light: sparks round it, magenta and cyan.
        if (r() < 0.8 * k) {
          const a = s.life * 40
          fx.emit({ x: s.x + Math.cos(a) * 0.45, y: s.y, z: s.z + Math.sin(a) * 0.45, color: r() < 0.5 ? '#ff3fd2' : '#3ff4ff', size: 0.24, sizeEnd: 0.02, life: 0.22 })
        }
        break
      case 'bubbleLance':
        // Little bubbles shed behind it, rising.
        if (r() < 0.7 * k) fx.emit({ x: s.x + (r() - 0.5) * 0.6, y: s.y + (r() - 0.5) * 0.4, z: s.z + (r() - 0.5) * 0.6, vy: 1.2 + r(), color: r() < 0.5 ? '#bff0ff' : '#5fd2ff', size: 0.16, sizeEnd: 0.05, life: 0.6 })
        break
      case 'drillBomb':
        // Grit and sparks off the spinning bit.
        if (r() < 0.6 * k) fx.emit({ x: s.x, y: s.y, z: s.z, vx: (r() - 0.5) * 3, vy: 1 + r() * 1.5, vz: (r() - 0.5) * 3, color: r() < 0.5 ? '#ffd35a' : '#8a6a52', size: 0.13, sizeEnd: 0.02, life: 0.4, gravity: 8 })
        break
      case 'galeGuard':
        if (r() < 0.6 * k) {
          const a = s.life * 20
          fx.emit({ x: s.x + Math.cos(a) * 0.35, y: s.y + Math.sin(a) * 0.35, z: s.z, color: '#bffff2', size: 0.28, sizeEnd: 0.02, life: 0.3 })
        }
        break
    }
  }

  /** A special weapon's impact, in its own look. */
  private specialImpact(s: Shot): void {
    const fx = this.host.fx
    switch (s.weapon) {
      case 'flameWave':
        fx.orbBurst(s.x, s.y + 0.3, s.z, '#ff7a2a', 0.9)
        fx.sparks(s.x, s.y + 0.4, s.z, '#ffd35a', 10, 6, 0.2)
        break
      case 'iceLance':
        fx.flash(s.x, s.y, s.z, '#dffbff', 1.6, 0.14)
        fx.sparks(s.x, s.y, s.z, '#bff6ff', 14, 7, 0.22)
        break
      case 'scrapBurst':
        fx.sparks(s.x, s.y, s.z, '#c9d3e6', 8, 6, 0.18)
        break
      case 'galeGuard':
        fx.sparks(s.x, s.y, s.z, '#7fffc8', 10, 5, 0.2)
        break
      case 'droneSwarm':
        fx.orbBurst(s.x, s.y, s.z, '#b8ff5a', 0.6)
        break
      case 'neonBlade':
        fx.sparks(s.x, s.y, s.z, '#ff3fd2', 10, 6, 0.18)
        break
      case 'bubbleLance':
        fx.flash(s.x, s.y, s.z, '#bff0ff', 1.4, 0.12)
        fx.sparks(s.x, s.y, s.z, '#5fd2ff', 12, 5, 0.2)
        break
      case 'magnetPull':
        fx.sparks(s.x, s.y, s.z, '#ff4a5e', 8, 5, 0.18)
        fx.sparks(s.x, s.y, s.z, '#5a8cff', 8, 5, 0.18)
        break
    }
  }

  /** A stun from the player's weapons, with diminishing returns: the chain's
   *  end shows as a cyan shield flash (the machine shrugged it off). */
  private stun(e: Enemy, dur: number): void {
    if (tryStun(e, dur).resisted) this.shrugOff(e)
  }

  private shrugOff(e: Enemy): void {
    const h = this.host
    const cy = e.y + (e.floor ?? 0) + e.def.aimY
    h.fx.flash(e.x, cy, e.z, '#7ff4ff', 2.2, 0.22)
    h.fx.sparks(e.x, cy, e.z, '#bff6ff', 14, 6, 0.2)
    h.sfx('tink', e.x, e.z)
  }

  /** The Ice Lance lands: a white flash, a ring of frost and shards flying out of the hit. */
  private freezeBurst(e: Enemy, s: Shot): void {
    const fx = this.host.fx
    const k = LOW_FX ? 0.5 : 1
    const cy = e.y + (e.floor ?? 0) + e.def.aimY
    fx.flash(e.x, cy, e.z, '#bff4ff', 2.2 * Math.max(0.8, e.def.radius), 0.16)
    fx.riseRing(e.x, (e.floor ?? 0) + 0.1, e.z, '#dffbff', Math.max(0.7, e.def.radius * 1.3), Math.round(20 * k))
    for (let n = 0, m = Math.round(22 * k); n < m; n++) {
      const a = Math.random() * Math.PI * 2
      const sp = 2 + Math.random() * 4
      fx.emit({ x: s.x, y: s.y, z: s.z, vx: Math.cos(a) * sp, vy: 1 + Math.random() * 3.5, vz: Math.sin(a) * sp, color: n % 3 === 0 ? '#ffffff' : n % 3 === 1 ? '#bff4ff' : '#6fd8ff', size: 0.2 + Math.random() * 0.16, sizeEnd: 0.03, life: 0.55 + Math.random() * 0.3, gravity: 7 })
    }
    this.host.sfx('tink', e.x, e.z)
  }

  private hitEnemyWithShot(e: Enemy, s: Shot, weakSpot = false): void {
    if (s.kind === 'special') {
      this.specialImpact(s)
      e.lastWeapon = s.weapon
      this.damageEnemy(e, s.dmg, { crit: s.crit, charge: 1, fromX: s.px, fromZ: s.pz, x: s.x, y: s.y, z: s.z, color: s.color, element: s.element, special: true, weapon: s.weapon })
      // A golem the hit only woke catches no burn and no freeze either
      if (e.state !== 'dead' && !golemShielded(e)) {
        if (s.burn > 0) { e.burnT = 3; e.burnDps = s.burn }
        // Ice is an element, not a stun: it takes half their pace (see `chill`).
        if (s.freeze > 0 && freezeProof(e)) this.shrugOff(e)
        else if (s.freeze > 0) {
          // A fresh freeze bursts into ice at the hit (#203); a refresh only tops the clock up.
          if (e.frozenT <= 0) this.freezeBurst(e, s)
          e.frozenT = Math.max(e.frozenT, s.freeze)
        }
      }
      return
    }
    e.lastWeapon = ''
    const lvl = s.kind === 'charge3' ? 3 : s.kind === 'charge2' ? 2 : s.kind === 'charge1' ? 1 : s.kind === 'reflect' ? 2 : 0
    const share = s.kind === 'reflect' ? this.host.reflectShare?.(s, e) : undefined
    this.damageEnemy(e, s.dmg, { crit: s.crit, charge: lvl, fromX: s.px, fromZ: s.pz, x: s.x, y: s.y, z: s.z, color: s.color, element: s.element, weakSpot, share })
  }

  /** When the shield's shimmer and its words last showed (`shieldBounce`). */
  private shimmerAt = -99
  private bounceSaidAt = -99

  /** A shot bounced off a boss's shield phase: a shimmer round it (at most
   *  every SHIMMER_EVERY s) and "Shots bounce! Dodge!" (at most every
   *  BOUNCE_SAY_EVERY s: once a phase). */
  private shieldBounce(e: Enemy): void {
    const h = this.host
    if (h.time - this.shimmerAt >= SHIMMER_EVERY) {
      this.shimmerAt = h.time
      h.fx.riseRing(e.x, (e.floor ?? 0) + 0.2, e.z, '#dfe7ff', Math.max(1, e.def.radius * 1.5), 18)
    }
    if (h.time - this.bounceSaidAt >= BOUNCE_SAY_EVERY) {
      this.bounceSaidAt = h.time
      pushHud({ t: 'toast', key: 'combat.shieldBounce', color: '#dfe7ff' })
    }
  }

  damageEnemy(e: Enemy, amount: number, o: { crit: boolean; charge: number; fromX: number; fromZ: number; x: number; y: number; z: number; color: string; element?: string; special?: boolean; weapon?: string; weakSpot?: boolean; share?: number }): void {
    const h = this.host
    // A boss not yet in the arena takes nothing and shows nothing.
    if (e.state === 'dead' || e.offstage || e.buried) return
    // Bosses are untouchable during their entrance and their phase-2 roar,
    // a challenge's mini-boss during its entrance.
    // and inside the shield bubble of a charged blast (#188).
    if ((e.boss && (e.state === 'idle' || e.state === 'alert' || (e.state === 'act' && e.attack === 'roar') || (e.bossShield ?? 0) > 0)) ||
      (e.challenge && (e.state === 'idle' || e.state === 'alert')) || h.lessonShield?.(e)) {
      h.fx.sparks(o.x, o.y, o.z, '#ffffff', 6, 4, 0.14)
      // The bubble lights where it was struck (#188)
      if ((e.bossShield ?? 0) > 0 && e.shieldMesh) hitBossShield(e.shieldMesh, o.x, o.y, o.z)
      // A boss's shield phase (its roar, a charged blast's bubble), not its
      // entrance: a shimmer round it, and once a phase the words (playtest
      // 2026-12-14: two of the tablet's three boss downs came in one).
      if (e.boss && e.state !== 'idle' && e.state !== 'alert') this.shieldBounce(e)
      pushHud({ t: 'text', x: o.x, y: o.y + 0.3, z: o.z, key: 'combat.tink', color: '#dfe7ff' })
      h.sfx('tink', e.x, e.z)
      this.noteTink(e.x, e.y + (e.floor ?? 0) + e.def.aimY, e.z)
      return
    }
    // A crate golem asleep or still unfolding takes nothing: the first hit of
    // anything only wakes it, with the deflect's TINK (never the coach's
    // "charge it" nudge — a charge is no key here)
    if (golemShielded(e)) {
      h.fx.sparks(o.x, o.y, o.z, '#ffffff', 8, 5, 0.15)
      h.fx.flash(o.x, o.y, o.z, '#fff6dc', 0.8, 0.1)
      pushHud({ t: 'text', x: o.x, y: o.y + 0.3, z: o.z, key: 'combat.tink', color: '#dfe7ff' })
      h.sfx('tink', e.x, e.z)
      this.noteTink(e.x, e.y + (e.floor ?? 0) + e.def.aimY, e.z)
      wakeGolem(h, e)
      return
    }
    if (!e.awake) wake(h, e)
    e.lastCharge = o.charge
    // Weakness: the right copied weapon (bosses ×2.5 + stagger), or the
    // counter element against a sector machine (×1.75).
    let weakMul = 1
    if (o.weapon && e.boss && (e.def as BossDef).weakTo === o.weapon) weakMul = 2.5
    else if (e.iceFoe && o.weapon === 'flameWave') weakMul = FIRE_ON_ICE
    else if (o.element && o.element !== 'none' && e.element !== 'none' && COUNTER[e.element] === o.element) weakMul = 1.75
    if (weakMul > 1) {
      pushHud({ t: 'text', x: o.x, y: o.y + 0.6, z: o.z, key: 'combat.weak', color: '#ff9a2e' })
      if (e.boss && e.state !== 'stun') this.stun(e, 0.9)
    }
    amount *= weakMul
    // A sky shoot's drone (#178) shrugs off most of a quick shot: a well-timed
    // charge is the way to take it down.
    if (e.sky && o.charge === 0 && !o.special) amount *= SKY_PELLET
    // A shot on the weak spot: ×1.5 (×1.25 for one that crits anyway), a crit to the eye and the ear, KRANCK!
    if (o.weakSpot) {
      amount *= o.crit ? CRIT_WEAK_SPOT_MUL : WEAK_SPOT_MUL
      o = { ...o, crit: true }
      pushHud({ t: 'kranck', x: o.x, y: o.y + 0.35, z: o.z })
    }
    // ── Guards ──
    let guarded = false
    if (e.guardBreakT <= 0) {
      if (e.kind === 'hardhat' && e.guard > 0.55) guarded = true
      // A Polar Pup's shut shell, a Warden's shutters: from any side.
      if ((e.kind === 'polar' || e.kind === 'warden') && e.guard > 0.55) guarded = true
      // The Gatekeeper's armour: from the front only (its back is open).
      if (e.kind === 'gatekeeper' && e.guard > 0.55) {
        let d = Math.atan2(o.fromX - e.x, o.fromZ - e.z) - e.yaw
        while (d > Math.PI) d -= Math.PI * 2
        while (d < -Math.PI) d += Math.PI * 2
        if (Math.abs(d) < 1.3) guarded = true
      }
      // A challenge mini-boss's own guard (an Icebreaker's ice shield).
      const ch = e.challenge
      if (ch?.spec.behaviour.guarded?.(e, ch.mem, o.fromX, o.fromZ)) guarded = true
      if (iceGuarded(e, o.fromX, o.fromZ)) guarded = true
      if (e.kind === 'trooper' && e.guard > 0.55) {
        const toShot = Math.atan2(o.fromX - e.x, o.fromZ - e.z)
        let d = toShot - e.yaw
        while (d > Math.PI) d -= Math.PI * 2
        while (d < -Math.PI) d += Math.PI * 2
        if (Math.abs(d) < 1.25) guarded = true
      }
    }
    const breaks = o.charge >= 2 || (o.charge >= 1 && h.stats.piercing) || o.special
    // An Armour Drone's plating: a quick shot TINKs on it and only PLATE_CHIP
    // of it gets through (any charge whole, the charge room's lesson). A phone
    // player tapping away at it heard TINK for minutes (Event-Analysis 2.3.1:
    // the old Drone room lost 9.9 % of its players, 2.1.3 1.6 %).
    const plated = !!e.armored && o.charge === 0 && !o.special
    if (plated) {
      amount *= PLATE_CHIP
      h.fx.sparks(o.x, o.y, o.z, '#9fd0ff', 5, 4, 0.12)
      pushHud({ t: 'text', x: o.x, y: o.y + 0.3, z: o.z, key: 'combat.tink', color: '#dfe7ff' })
      h.sfx('tink', e.x, e.z)
      // The coach still says a charge is the way (`CombatHost.onDeflect`).
      h.onDeflect?.(e)
    }
    if (guarded && !breaks) {
      // TINK — the defence holds; the shot skips off. A mini-boss's shield
      // flares in its own colour where the shot struck (#153): the eye reads
      // "shielded", not "missed".
      h.fx.sparks(o.x, o.y, o.z, '#ffffff', 7, 5, 0.14)
      if (e.challenge) h.fx.flash(o.x, o.y, o.z, e.challenge.spec.def.color, 1.6, 0.16)
      pushHud({ t: 'text', x: o.x, y: o.y + 0.3, z: o.z, key: 'combat.tink', color: '#dfe7ff' })
      h.sfx('tink', e.x, e.z)
      // The body takes it on the guard (view-only, `models/trooperAct.ts`)
      noteHit(e.mo, e.anim, o.charge >= 1 ? 0.8 : 0.45, e.x, e.z, e.yaw, o.fromX, o.fromZ, true)
      h.onDeflect?.(e)
      this.noteTink(e.x, e.y + (e.floor ?? 0) + e.def.aimY, e.z)
      return
    }
    let dmg = amount * e.def.armor
    let crit = o.crit
    // Stunned before this hit (the guard break below stuns it: that is no
    // bonus on the very hit that broke it).
    const wasStunned = e.state === 'stun'
    if (!crit && h.stats.critChance > 0 && Math.random() < h.stats.critChance) {
      crit = true
      dmg *= h.stats.critMul
    }
    if (guarded && breaks) {
      e.guardBreakT = 1.6
      e.guard = 0
      this.stun(e, 1.1)
      // The Hardhat's helmet takes most of it (#124): the break opens it up
      // for the next shots, the hit itself does little.
      dmg *= e.kind === 'hardhat' ? HARDHAT_COVERED : GUARD_BROKEN
      pushHud({ t: 'text', x: o.x, y: o.y + 0.5, z: o.z, key: 'combat.guardBreak', color: '#ffd84a' })
      h.sfx('guardBreak', e.x, e.z)
    }
    if (wasStunned) dmg *= 1.25
    dmg = Math.max(1, Math.round(dmg))
    // A set share left (`CombatHost.reflectShare`): exactly that, whatever the
    // guard, the stun or the armour made of the hit.
    if (o.share !== undefined) dmg = Math.max(1, e.hp - Math.floor(e.maxHp * o.share))
    // A Scrapling: one charged shot, or ten quick ones (`scraplingHit`).
    if (e.kind === 'scrapling') dmg = scraplingHit(e, o.charge, !!o.special)
    // A Voltling's health is one full charge as it came (`sim/voltlings.ts`): one is enough, whatever he has now.
    if (e.kind === 'voltling' && o.charge >= 2) dmg = Math.max(dmg, e.hp)
    e.hp -= dmg
    e.flash = 1
    // The body's reaction (view-only): a chip shot small, a charge or a guard break full
    noteHit(e.mo, e.anim, o.charge >= 2 || guarded || o.special ? 1 : o.charge >= 1 ? 0.6 : 0.3, e.x, e.z, e.yaw, o.fromX, o.fromZ, false)
    // Magnet Pull yanks a flyer out of its hover: a short stun (it sags).
    if (o.weapon === 'magnetPull' && e.def.fly > 0 && !e.boss && e.hp > 0) this.stun(e, 0.8)
    // A Searchlight Drone's lamp is its weak spot: a shot on it puts the light out.
    if (o.weakSpot && e.spot && e.hp > 0) smashLamp(h, e)
    e.hurtAt = h.time
    // Knockback + stagger
    const kb = o.charge >= 2 ? 0.35 : 0.08
    const kx = e.x - o.fromX
    const kz = e.z - o.fromZ
    const kl = Math.hypot(kx, kz) || 1
    // Never into a wall or up onto a block (`shove`), dead or alive.
    shove(h, e, (kx / kl) * kb, (kz / kl) * kb)
    if (o.charge >= 2 && !e.boss && e.hp > 0 && (e.state === 'tele' || e.state === 'engage' || e.state === 'act')) {
      // A full charge interrupts: telegraphs can be cancelled by timing it —
      // with diminishing returns (`tryStun`), never forever.
      this.stun(e, e.kind === 'brute' || e.iceFoe ? 0.4 : 0.6)
    }
    pushHud({ t: 'damage', x: o.x, y: o.y + 0.2, z: o.z, amount: dmg, crit, weak: weakMul > 1, toPlayer: false })
    h.fx.sparks(o.x, o.y, o.z, crit ? '#ffd84a' : o.color, o.charge >= 2 ? 16 : 7, o.charge >= 2 ? 7 : 5, o.charge >= 2 ? 0.24 : 0.16)
    h.fx.flash(o.x, o.y, o.z, crit ? '#ffd84a' : o.color, o.charge >= 2 ? 1.5 : 0.7, 0.1)
    h.sfx(crit ? 'crit' : o.charge >= 2 ? 'hitHeavy' : 'hit', e.x, e.z)
    if (o.charge >= 2) {
      h.shake(0.18)
      h.hitStop = Math.max(h.hitStop, crit ? 0.09 : 0.05)
    }
    if (e.hp <= 0) this.killEnemy(e)
  }

  /**
   * A hit of the Crimson's (`sim/crimson.ts`): `dmg` as it is, no guard, no
   * crit, no number over it, nothing of Flux's score. The machine jolts and
   * flashes. `kill`: he may finish it; else the last of it is left to Flux.
   */
  allyHit(e: Enemy, dmg: number, o: { x: number; y: number; z: number; color: string; heavy: boolean; fromX: number; fromZ: number }, kill = false): void {
    const h = this.host
    if (e.state === 'dead' || e.offstage || e.buried) return
    h.fx.sparks(o.x, o.y, o.z, o.color, o.heavy ? 16 : 7, o.heavy ? 7 : 5, o.heavy ? 0.24 : 0.16)
    h.fx.flash(o.x, o.y, o.z, o.color, o.heavy ? 1.3 : 0.6, 0.1)
    h.sfx(o.heavy ? 'hitHeavy' : 'hit', e.x, e.z)
    if (e.state === 'alert' || e.state === 'idle') return
    e.flash = Math.max(e.flash, o.heavy ? 0.9 : 0.5)
    noteHit(e.mo, e.anim, o.heavy ? 0.8 : 0.3, e.x, e.z, e.yaw, o.fromX, o.fromZ, false)
    const had = e.hp
    e.hp = Math.max(kill ? 0 : 1, e.hp - Math.round(dmg))
    fightHook.log?.ally(e, had - e.hp)
    e.hurtAt = h.time
    if (e.hp <= 0) this.killEnemy(e)
  }

  killEnemy(e: Enemy): void {
    const h = this.host
    e.hp = 0
    e.state = 'dead'
    e.deathT = 0
    e.ring.visible = false
    // A Master goes down with nothing of its own left live: no shield bubble
    // on the wreck, none of its shots, missiles or shock rings still flying
    // (#188 left them to the room after the fight).
    if (e.boss) {
      e.bossShield = 0
      if (e.shieldMesh) e.shieldMesh.visible = false
      this.clearHostile(e)
    }
    // The Warden's crawlers run on its core: they drop with it.
    for (const o of e.brood ?? []) if (o.state !== 'dead') this.killEnemy(o)
    const cy = e.y + (e.floor ?? 0) + e.def.aimY
    const col = e.boss ? (e.def as BossDef).color : e.elite ? '#ffd84a' : e.golem ? e.golem.wood : BASE_COLORS[e.kind].main
    h.fx.orbBurst(e.x, cy, e.z, col, e.boss ? 2 : e.elite ? 1.4 : e.def.radius > 0.8 ? 1.2 : 1)
    // A golem breaks up into its crate's planks and its stone
    if (e.golem) this.rubble.burst(e.x, cy, e.z, e.golem.wood, e.golem.trim)
    // Every other machine falls apart into its own parts (the host's
    // `fx/shatter.ts`); a few dark chips fly with them.
    else if (!e.boss) this.rubble.burst(e.x, cy, e.z, col, '#2a2d3e', 0, 4)
    h.shake(e.boss ? 0.8 : e.elite ? 0.4 : 0.2)
    h.sfx(e.boss ? 'death' : 'explode', e.x, e.z)
    if (e.boss) h.hitStop = Math.max(h.hitStop, 0.35)
    // A sky shoot's drone pays nothing on its own (its round pays, once:
    // a failed round must not be a bolt farm).
    // A drone a Repair Drone rebuilt pays nothing the second time (no farm).
    if (e.sky || e.rebuilt) {
      h.onEnemyKilled(e, 0)
      return
    }
    const pay = e.elite ? 3 : e.champion ? CHAMPION_HP : 1
    const worth = Math.round(scaleXp(e.def.xp, e.level) * pay)
    const xp = h.killXp?.(e, worth) ?? worth
    pushHud({ t: 'text', x: e.x, y: cy + 0.8, z: e.z, key: 'combat.xp', color: '#9dff5a', params: { n: xp } })
    // Drops
    const [b0, b1] = e.def.bolts
    let bolts = Math.round((b0 + Math.random() * (b1 - b0)) * h.stats.boltMul * (1 + (e.level - 1) * 0.12) * pay)
    const trail = e.boss ? null : h.boltTrail?.(e) ?? null
    if (trail?.length) {
      // A room's last machine (Event-Analysis 2.8.3): a bolt on every spot
      // of the way on, a bolt each at least.
      for (let k = 0; k < trail.length; k++) {
        const v = Math.max(1, Math.round(bolts / (trail.length - k)))
        bolts = Math.max(0, bolts - v)
        this.spawnPickup('bolt', v, e.x, cy, e.z, trail[k])
      }
    } else {
      const chunks = Math.min(e.boss ? 10 : 6, Math.max(1, Math.ceil(bolts / 4)))
      for (let k = 0; k < chunks; k++) {
        const v = Math.max(1, Math.round(bolts / (chunks - k)))
        bolts -= v
        this.spawnPickup('bolt', v, e.x, cy, e.z)
      }
    }
    const roll = Math.random()
    if (e.elite) this.spawnPickup(Math.random() < 0.6 ? 'hpBig' : 'weBig', 0, e.x, cy, e.z)
    else if (roll < 0.16) this.spawnPickup('hp', 0, e.x, cy, e.z)
    else if (roll < 0.26) this.spawnPickup('we', 0, e.x, cy, e.z)
    h.onEnemyKilled(e, xp)
  }

  // ─── Pickups ───────────────────────────────────────────────────────────────

  spawnPickup(kind: PickupKind, value: number, x: number, y: number, z: number, at?: readonly [number, number]): void {
    let p = this.pickups.find(q => !q.active && q.kind === kind)
    if (!p) {
      const mesh = this.batch ? { root: new Group() }
        : kind === 'bolt' ? buildBolt()
        : kind === 'hp' || kind === 'hpBig' ? buildCapsule('hp', kind === 'hpBig')
          : kind === 'we' || kind === 'weBig' ? buildCapsule('we', kind === 'weBig')
            : buildBolt()
      p = { active: false, kind, value, x, y, z, vx: 0, vy: 0, vz: 0, t: 0, root: mesh.root, magnet: false, hx: x, hz: z, ref: 0 }
      if (!this.batch) this.root.add(p.root)
      this.pickups.push(p)
    }
    // Aimed at open floor in the source's room, never through a wall
    // (`sim/pickupToss.ts`); a bolt shed over a pit still falls into it
    const h = this.host
    if (at) planTossTo(h.nav, kind, x, y, z, at[0], at[1], p)
    else planToss(h.nav, kind, x, y, z, { x: h.player.x, z: h.player.z, feet: feetOf(h) }, Math.random, p)
    p.trail = !!at
    p.active = true
    p.value = value
    p.x = x
    p.y = y
    p.z = z
    p.t = 0
    p.magnet = false
    p.root.visible = true
    p.root.scale.setScalar(1)
  }

  private updatePickups(dt: number): void {
    const h = this.host
    const px = h.player.x
    const pz = h.player.z
    const magnetR = 2.4 * h.stats.magnetMul
    for (const p of this.pickups) {
      if (!p.active) continue
      p.t += dt
      const dx = px - p.x
      const dz = pz - p.z
      const d = Math.hypot(dx, dz)
      if (p.t > 0.45 && d < magnetR) p.magnet = true
      if (p.magnet) {
        const sp = 9 + p.t * 4
        p.x += (dx / (d || 1)) * Math.min(d, sp * dt)
        p.z += (dz / (d || 1)) * Math.min(d, sp * dt)
        p.y += (feetOf(h) + EYE_H - 0.6 - p.y) * Math.min(1, dt * 8)
      } else if (p.trail && p.t > 1.5 && p.vy === 0 && Math.abs(p.vx) + Math.abs(p.vz) < 0.01) {
        // A room's bolt trail lies on fixed floor waiting to be walked over:
        // settled, it is not stepped again (two floor reads and a wall test a
        // bolt, every frame, for nine bolts a room; 2.8.3 frame-rate pass).
        p.vx = 0
        p.vz = 0
      } else {
        // Toss, bounce, settle
        tossStep(h.nav, p, dt)
        if (Number.isNaN(p.ref) && p.t < 0.6 && !hasLineOfSight(h.nav, px, pz, p.x, p.z)) {
          // A free toss into a wall: stop horizontally
          p.vx = 0
          p.vz = 0
        }
        const [cx, cz] = [p.x, p.z]
        if (isNaN(cx) || isNaN(cz)) p.active = false
      }
      p.root.rotation.y += dt * 3
      if (p.kind !== 'bolt') p.root.position.y = p.y + Math.sin(p.t * 4) * 0.05
      if (d < 0.75 && p.t > 0.3) {
        p.active = false
        p.root.visible = false
        h.onPickup(p.kind, p.value)
      }
      // Despawn very old loose pickups far from the player
      if (p.t > 90 && d > 20) {
        p.active = false
        p.root.visible = false
      }
    }
  }

  /** After a fight: every visible drop nearby flies to the player (casual QoL —
   *  nobody should have to hoover a room by hand). */
  vacuum(r: number): void {
    const h = this.host
    for (const p of this.pickups) {
      if (!p.active || p.magnet || p.trail) continue
      if (Math.hypot(p.x - h.player.x, p.z - h.player.z) > r) continue
      if (!hasLineOfSight(h.nav, h.player.x, h.player.z, p.x, p.z)) continue
      p.magnet = true
      p.t = Math.max(p.t, 0.5)
    }
  }

  /** Every machine shot, wave and shock ring in flight (only `source`'s, when
   *  given) gone at once: a Master's fall, the exit's start. */
  clearHostile(source: Enemy | null = null): void {
    for (const s of this.shots) if (s.active && s.owner === 'enemy' && (!source || s.source === source)) this.kill(s)
    for (const w of this.waves) if (!source || w.source === source) w.active = false
    for (const r of this.rings) if (!source || r.source === source) r.active = false
  }

  clear(): void {
    for (const s of this.shots) this.kill(s)
    for (const p of this.pickups) {
      p.active = false
      p.root.visible = false
    }
    this.rubble.clear()
    this.ricochets.clear()
  }
}
