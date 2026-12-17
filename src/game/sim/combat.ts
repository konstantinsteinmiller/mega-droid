import { sceneQuality } from '../engine/quality'
import {
  Sprite, SpriteMaterial, AdditiveBlending, Color, Mesh, MeshBasicMaterial, SphereGeometry, Group, type Scene
} from 'three'
import type { Enemy, Shot, ShotKind, World, Pickup, PickupKind } from './world'
import type { PlayerStats } from './stats'
import { glowTexture } from '../world/textures'
import { Ricochets } from '../fx/ricochets'
import { SHOT_LOOK, CHARGE_AURA, buildAura, tintAura, poseAura, type ChargeKind } from '../fx/chargedShot'
import { hasLineOfSight, floorAt, type Nav } from '../world/nav'
import { WALL_H, CELL } from '../world/levelGen'
import { parryWindow, wake, golemShielded, wakeGolem, ROCK_G, tryStun, smashLamp, shove, CHAMPION_HP } from './enemies'
import { Rubble } from '../fx/rubble'
import { planToss, tossStep } from './pickupToss'
import { buildShotProp, poseShotProp, isShotStyle, type ShotStyle } from '../fx/weaponShots'
import { pushHud } from '../state/hud'
import { incomingShot } from '../state/damageFeed'
import { buildBolt, buildCapsule } from '../models/props'
import { BASE_COLORS } from '../models/enemies'
import { noteHit } from '../models/motion'
import { PLAYER_R, EYE_H, QUICK_HITS_PER_CHARGE } from './constants'
import { scaleXp } from '../data/enemies'
import { COUNTER, type BossDef } from '../data/bosses'
import { weakSpotAt, WEAK_SPOT_MUL } from '../data/weakspots'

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
  for (const y of nav.map.terrain?.wallTop ?? []) if (y > top && Number.isFinite(y)) top = y
  return top
}

/** Height of the player's feet: the climb's floors (`nav.floorAt`, and an
 *  enemy's `floor`) lift everything aimed at him; 0 on a flat map. */
const feetOf = (h: World): number => h.player.y ?? 0

/**
 * Which machine shots the shield takes — the rule, by how the shot flies, so
 * no machine can opt out of it. Every one that flies AT Flux (a bullet, a
 * homing orb, a thrown rock on its short arc) is blockable and a perfect
 * block sends it back: the block lesson promises exactly that. Only a lobbed
 * shell (a mortar round, a golem's boulder) comes down from above on a spot,
 * with a ring on the floor: no shield takes it, Flux steps out of the ring.
 */
export const shotBlockable = (kind: ShotKind): boolean => kind !== 'shell'

/** A held block takes this share off a machine's bullet or blow (#136). */
export const BLOCK_CUT = 0.8
/**
 * …but only this share off a blast (#136): a stomp's shockwave, a ring, a
 * fire wave, a shell's landing, a red-ringed rush — the red ring means "get
 * out of the way"; the shield, raised toward the machine, still softens it.
 * Its own named exception, so no machine's attack slips past the shield by
 * accident (the Polarity Works' drones' second orb did, #136).
 */
export const AOE_BLOCK_CUT = 0.3
/**
 * (Owner, 2026-12-15: "the Wall Cannons are not blockable") A machine's
 * lobbed shell — a Wall Cannon's mortar, a golem's boulder — comes down from
 * above, often from a gun behind or beside him: a raised shield takes this
 * share off it whichever way he faces. Not a Master's (its own rules).
 */
export const SHELL_BLOCK_CUT = 0.75

/**
 * The share a held, facing block takes off a hit — the ONE rule, for every
 * attack: a blockable one (every machine bullet, `shotBlockable`, and every
 * blow) BLOCK_CUT; any other machine attack AOE_BLOCK_CUT; a level's own
 * hazard (a trap, a crusher, the cold: no machine behind it) nothing. No
 * attack pierces the shield: one that should must be named here, and stay
 * blockable (a perfect block still reflects it). The one named so far: a
 * Core Master's charged blast (`blast`, #188) — it charges for seconds in
 * its shield bubble with its whole reach filling on the floor, and only
 * running out of that ring is meant to save him.
 */
export const blockCut = (o: { blockable: boolean; blast?: boolean; lob?: boolean }, fromMachine: boolean): number =>
  o.blast ? 0 : o.blockable ? BLOCK_CUT : o.lob && fromMachine ? SHELL_BLOCK_CUT : fromMachine ? AOE_BLOCK_CUT : 0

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
  color: string
  source: Enemy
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

/** What a Core Master's own attack throws, as the weapon it gave Flux (the
 *  same part in flight), and how much larger than Flux's copy of it. The
 *  flame and lightning attacks keep their effects. */
const BOSS_SHOT: Record<string, [ShotStyle, number]> = {
  droneSwarm: ['droneSwarm', 1.1],
  rotorStorm: ['droneSwarm', 1.1],
  magnetMissiles: ['magnetPull', 1.2],
  polarStorm: ['magnetPull', 1.2],
  bubbleVolley: ['bubbleLance', 1.1],
  bladeBoomerang: ['neonBlade', 1.3],
  neonVolley: ['neonBlade', 0.8],
  iceVolley: ['iceLance', 1.1],
  iceVolleyBig: ['iceLance', 1.1],
  featherFan: ['galeGuard', 1],
  featherStorm: ['galeGuard', 1],
  drillBombs: ['drillBomb', 1.5]
}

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
  private host: CombatHost
  /** Where the current shot just TINKed off something (a guard, a shield, a
   *  crate, a training drone's bubble): its middle, for the bounce's normal. */
  private tinkAt: { x: number; y: number; z: number } | null = null

  constructor(host: CombatHost) {
    this.host = host
    host.scene.add(this.root)
    this.rubble = new Rubble(this.root)
    this.ricochets = new Ricochets(host.fx)
    this.root.add(this.ricochets.root)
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
    s.element = 'none'
    s.weapon = ''
    s.back = false
    s.sky = false
    s.homePlayer = false
    s.destructible = false
    s.missile = false
    s.lost = false
    s.burn = 0
    s.freeze = 0
    s.rock = null
    this.dropProp(s)
    s.sprite.visible = true
    s.core!.visible = true
    if (s.aura) s.aura.visible = false
    return s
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
  setShotStyle(s: Shot, style: string, size = 1): void {
    if (!isShotStyle(style)) return
    s.props ??= {}
    let p = s.props[style]
    if (!p) {
      p = buildShotProp(style)
      s.props[style] = p
      this.root.add(p.root)
    }
    this.dropProp(s)
    s.prop = p
    s.propSize = size
    p.root.visible = true
    s.core!.visible = false
    // Posed now, so a shot spawned between a sync and the next draws in place.
    poseShotProp(p, s.x, s.y, s.z, s.vx, s.vy, s.vz, size, -s.life)
  }

  /** A Core Master's own attack throws that Master's weapon. */
  private themeBossShot(s: Shot, e: Enemy): void {
    if (!e.bossId) return
    const t = BOSS_SHOT[e.attack]
    if (t) this.setShotStyle(s, t[0], t[1])
  }

  private look(s: Shot, kind: keyof typeof SHOT_LOOK, glowColor?: string): void {
    const L = SHOT_LOOK[kind]!
    ;(s.sprite.material as SpriteMaterial).color.set(glowColor ?? L.glow)
    s.sprite.scale.setScalar(L.g)
    ;(s.core!.material as MeshBasicMaterial).color.set(L.core)
    s.core!.scale.setScalar(L.r)
    s.color = glowColor ?? L.glow
    s.radius = L.r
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
    if (kind !== 'pellet') {
      s.radius *= 1.8
      if (!s.aura) {
        s.aura = buildAura()
        this.root.add(s.aura)
      }
      tintAura(s.aura, kind, s.color, crit ? '#fff6d0' : SHOT_LOOK[kind]!.core)
      s.aura.visible = true
    }
    // Fired from a buster already through the wall (Flux pressed up to it,
    // the muzzle sits ahead of him): the shot ends on that wall, and nothing
    // beyond it is touched.
    if (!hasLineOfSight(this.host.nav, this.host.player.x, this.host.player.z, x, z)) {
      this.wallHit(s)
      this.kill(s)
    }
    return s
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

  spawnWave(e: Enemy, x: number, z: number, dx: number, dz: number, speed: number, hw: number, range: number, dmg: number, color: string): void {
    const l = Math.hypot(dx, dz) || 1
    let w = this.waves.find(q => !q.active)
    if (!w) {
      w = { active: false, x: 0, z: 0, dx: 0, dz: 0, speed: 0, hw: 0, travel: 0, range: 0, dmg: 0, hit: false, color, source: e }
      this.waves.push(w)
    }
    Object.assign(w, { active: true, x, z, dx: dx / l, dz: dz / l, speed, hw, travel: 0, range, dmg, hit: false, color, source: e })
  }

  spawnRing(e: Enemy, x: number, z: number, speed: number, maxR: number, dmg: number, color: string): void {
    let r = this.rings.find(q => !q.active)
    if (!r) {
      r = { active: false, x: 0, z: 0, r: 0, speed: 0, maxR: 0, dmg: 0, hit: false, color, source: e }
      this.rings.push(r)
    }
    Object.assign(r, { active: true, x, z, r: 0.3, speed, maxR, dmg, hit: false, color, source: e })
    this.host.shocks.spawnLinear(x, z, speed, maxR, color)
  }

  /** A slow homing energy orb — can be blocked, parried or shot down. */
  fireOrb(e: Enemy, x: number, y: number, z: number, speed: number, dmg: number): void {
    const h = this.host
    const s = this.spawnEnemyShot(e, x, y, z, h.player.x - x, feetOf(h) + EYE_H - 0.45 - y, h.player.z - z, speed, dmg)
    s.homePlayer = true
    s.destructible = true
    s.life = 5
    s.turn = 1.8
    this.look(s, 'enemy', '#d3fbff')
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
    s.missile = true
    s.life = MISSILE_LIFE
    s.turn = turn
    this.look(s, 'enemy', color)
    s.sprite.scale.setScalar(s.prop ? 1 : 1.5)
    s.core!.scale.setScalar(0.24)
    s.radius = 0.28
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
      // Flames / gusts along the wave front
      for (let k = 0; k < 5; k++) {
        const o = (Math.random() * 2 - 1) * w.hw
        h.fx.emit({
          x: w.x - w.dz * o, y: 0.2 + Math.random() * 0.4, z: w.z + w.dx * o,
          vy: 2 + Math.random() * 2, color: w.color, size: 0.7, sizeEnd: 0.1, life: 0.35
        })
      }
      const along = (px - w.x) * w.dx + (pz - w.z) * w.dz
      const lat = Math.abs((px - w.x) * -w.dz + (pz - w.z) * w.dx)
      if (!w.hit && Math.abs(along) < 0.7 && lat < w.hw + PLAYER_R * 0.5) {
        w.hit = true
        h.hitPlayer(w.source, w.dmg, { blockable: false, fromX: w.x - w.dx, fromZ: w.z - w.dz, kind: 'aoe' })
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
    s.dmg = dmg
    s.life = dur + 0.5
    s.source = e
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
      s.rock = this.rubble.stone(true)
    } else this.themeBossShot(s, e)
  }

  // ─── Update ────────────────────────────────────────────────────────────────

  update(dt: number): void {
    const h = this.host
    for (const s of this.shots) {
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
      if (s.life <= 0) { this.kill(s); continue }

      if (s.kind === 'shell') {
        s.t += dt
        const k = Math.min(1, s.t / s.dur)
        s.x = s.sx + (s.tx - s.sx) * k
        s.z = s.sz + (s.tz - s.sz) * k
        // Lands on whatever floor is at the target (the climb: a ledge).
        const ty = Math.max(-60, floorAt(h.nav, s.tx, s.tz))
        s.y = s.sy * (1 - k) + ty * k + Math.sin(k * Math.PI) * 4.5
        // A golem's boulder sheds a little dust, not a fuse's sparks
        if (!s.rock) h.fx.emit({ x: s.x, y: s.y, z: s.z, color: '#ffb070', size: 0.35, sizeEnd: 0.05, life: 0.3, vy: 0.5 })
        else if (Math.random() < 0.4) h.fx.emit({ x: s.x, y: s.y, z: s.z, color: '#8a7a62', size: 0.45, sizeEnd: 0.1, life: 0.35, vy: 0.3 })
        if (k >= 1) {
          if (s.rock) {
            h.fx.sparks(s.x, ty + 0.3, s.z, '#b3a386', 16, 6, 0.24)
            h.fx.flash(s.x, ty + 0.4, s.z, '#e8d8b8', 1.8, 0.16)
          } else h.fx.orbBurst(s.x, ty + 0.4, s.z, '#ff7a3a', 0.7)
          h.shocks.spawn(s.x, ty + 0.05, s.z, 2.0, '#ff5a3a', 0.35)
          h.shake(0.3)
          h.sfx(s.rock ? 'stomp' : 'explode', s.x, s.z)
          if (Math.hypot(h.player.x - s.x, h.player.z - s.z) < 1.9 + PLAYER_R) {
            // From the gun that lobbed it (the landing point is often Flux's
            // own feet, no direction). Not the shield's (`shotBlockable`).
            h.hitPlayer(s.source, s.dmg, { blockable: s.blockable, fromX: s.sx, fromZ: s.sz, kind: 'aoe', lob: !s.source?.boss })
          }
          this.kill(s)
        }
        continue
      }

      // A Master's missile (#188) turns toward him at most `turn` rad/s,
      // level with his chest; once its lock is lost it flies straight.
      if (s.missile) {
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
        if (Math.random() < 0.6) h.fx.emit({ x: s.x, y: s.y, z: s.z, color: s.lost ? '#9aa4b8' : s.color, size: 0.4, sizeEnd: 0.05, life: 0.3 })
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
      if (s.kind === 'charge2' || s.kind === 'charge3' || s.kind === 'reflect') {
        h.fx.emit({ x: s.x, y: s.y, z: s.z, color: s.color, size: s.kind === 'charge3' ? 0.9 : 0.6, sizeEnd: 0.05, life: 0.22 })
      }
      // A full charge crackles: sparks jump off it, white and in its colour
      const A = CHARGE_AURA[s.kind as ChargeKind]
      if (A && Math.random() < A.crackle) {
        const a = Math.random() * Math.PI * 2
        const b = (Math.random() - 0.5) * Math.PI
        const r = s.radius * 1.1
        const ox = Math.cos(a) * Math.cos(b)
        const oy = Math.sin(b)
        const oz = Math.sin(a) * Math.cos(b)
        h.fx.emit({
          x: s.x + ox * r, y: s.y + oy * r, z: s.z + oz * r, vx: ox * 3, vy: oy * 3, vz: oz * 3,
          color: Math.random() < 0.5 ? '#ffffff' : s.color, size: 0.2, sizeEnd: 0.02, life: 0.14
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
      const over = s.owner === 'player' && (s.y > this.roof() ||
        (s.y > floorAt(h.nav, s.x, s.z) + 0.02 && !hasLineOfSight(h.nav, s.px, s.pz, s.x, s.z) && overWalls(h.nav, s.px, s.pz, s.x, s.z, s.y, true)) ||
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
      } else if (s.y < floorAt(h.nav, s.x, s.z) + 0.02 || !hasLineOfSight(h.nav, s.px, s.pz, s.x, s.z)) {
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
            if (d < _weak.r + s.radius + 0.12 && hasLineOfSight(h.nav, s.x, s.z, e.x, e.z)) {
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
          if (!hasLineOfSight(h.nav, s.x, s.z, e.x, e.z)) continue
          s.hitIds.push(e.id)
          // A shot that only TINKs off a sleeping golem stops there, piercing or not
          const bounced = golemShielded(e)
          this.tinkAt = null
          this.hitEnemyWithShot(e, s)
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
        }
        if (dx * dx + dy * dy + dz * dz < rr * rr) {
          const r = h.hitPlayer(s.source, s.dmg, { blockable: s.blockable, fromX: s.px, fromZ: s.pz, kind: 'shot', noChip: s.missile })
          if (r === 'parry') {
            s.missile = false
            this.reflect(s)
          } else if (r !== 'miss') this.kill(s)
          else if (s.missile && h.combat.slideT > 0) loseLock(h, s)
        }
      }
    }
    this.updateHazards(dt)
    this.updatePickups(dt)
    this.rubble.update(dt, h.nav)
    this.ricochets.update(dt)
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

  /** Per-frame visual interpolation. */
  sync(alpha: number): void {
    const h = this.host
    for (const s of this.shots) {
      if (!s.active) continue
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
        const shell = s.kind === 'shell'
        // Its remaining life is a free, steady clock (it only counts down)
        poseShotProp(s.prop, x, y, z, shell ? s.x - s.px : s.vx, shell ? s.y - s.py : s.vy, shell ? s.z - s.pz : s.vz, s.propSize ?? 1, -s.life)
      }
      // Player shots start small and grow over their first ~2.5 m, so a
      // charge shot leaving the buster does not white out the screen.
      if (s.owner === 'player' && s.kind !== 'reflect') {
        const L = SHOT_LOOK[s.kind]!
        const d = Math.hypot(x - h.player.x, z - h.player.z)
        const k = Math.min(1, Math.max(0.15, (d - 0.4) / 2.5))
        s.sprite.scale.setScalar(L.g * k * (s.prop ? 0.6 : 1))
        const A = CHARGE_AURA[s.kind as ChargeKind]
        if (s.aura) s.aura.visible = !!A
        if (A) this.syncAura(s, x, y, z, k)
      }
    }
    for (const p of this.pickups) {
      if (!p.active) continue
      p.root.position.set(p.x, p.y, p.z)
    }
  }

  /** A charged shot's tail and rings, at its drawn position, facing along its
   *  flight; `grow` is its sprite's start-small factor. The core throbs. */
  private syncAura(s: Shot, x: number, y: number, z: number, grow: number): void {
    // Its remaining life is a free, steady clock (it only counts down)
    s.core!.scale.setScalar(poseAura(s.aura!, s.kind as ChargeKind, x, y, z, s.vx, s.vy, s.vz, grow, -s.life))
  }

  /** A shot ends on a wall (or the floor) where it last was: sparks, and a
   *  charged one bursts. */
  private wallHit(s: Shot): void {
    const h = this.host
    const y = Math.max(0.1, s.py)
    if (s.rock) {
      h.fx.sparks(s.px, y, s.pz, '#b3a386', 8, 4, 0.2)
      h.sfx('punch', s.px, s.pz)
    } else if (s.kind === 'charge2' || s.kind === 'charge3') {
      h.fx.orbBurst(s.px, y, s.pz, s.color, s.kind === 'charge3' ? 0.7 : 0.5)
    } else {
      h.fx.sparks(s.px, y, s.pz, s.color, s.kind === 'pellet' ? 5 : 12, 4)
      if (s.kind !== 'pellet') h.fx.flash(s.px, y, s.pz, s.color, 1.2, 0.14)
    }
  }

  /** The player's quick shot that has flown longest ends silently, to make room for a new one (the three-in-flight rule must never swallow a click). */
  retireOldestPellet(): void {
    let old: Shot | null = null
    for (const s of this.shots) if (s.active && s.kind === 'pellet' && s.owner === 'player' && (!old || s.life < old.life)) old = s
    if (old) this.kill(old)
  }

  private kill(s: Shot): void {
    if (s.active && s.weapon === 'drillBomb' && s.owner === 'player') this.blast(s)
    s.active = false
    s.sprite.visible = false
    if (s.core) s.core.visible = false
    if (s.aura) s.aura.visible = false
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
    if (s.rock) s.core!.visible = false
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
    const r = tryStun(e, dur)
    if (r.resisted) {
      const h = this.host
      const cy = e.y + (e.floor ?? 0) + e.def.aimY
      h.fx.flash(e.x, cy, e.z, '#7ff4ff', 2.2, 0.22)
      h.fx.sparks(e.x, cy, e.z, '#bff6ff', 14, 6, 0.2)
      h.sfx('tink', e.x, e.z)
    }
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
        // Ice is an element, not a stun: it slows (see `frozenDt`).
        if (s.freeze > 0) {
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
      if ((e.bossShield ?? 0) > 0) h.fx.flash(o.x, o.y, o.z, (e.def as BossDef).color, 1.6, 0.14)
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
    // Weakness: the right copied weapon (bosses ×2.5 + stagger), or the
    // counter element against a sector machine (×1.75).
    let weakMul = 1
    if (o.weapon && e.boss && (e.def as BossDef).weakTo === o.weapon) weakMul = 2.5
    else if (o.element && o.element !== 'none' && e.element !== 'none' && COUNTER[e.element] === o.element) weakMul = 1.75
    if (weakMul > 1) {
      pushHud({ t: 'text', x: o.x, y: o.y + 0.6, z: o.z, key: 'combat.weak', color: '#ff9a2e' })
      if (e.boss && e.state !== 'stun') this.stun(e, 0.9)
    }
    amount *= weakMul
    // A sky shoot's drone (#178) shrugs off most of a quick shot: a well-timed
    // charge is the way to take it down.
    if (e.sky && o.charge === 0 && !o.special) amount *= SKY_PELLET
    // A shot on the weak spot: ×1.5, a crit to the eye and the ear, KRANCK!
    if (o.weakSpot) {
      amount *= WEAK_SPOT_MUL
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
    // the Drone room lost 9.9 % of its players, 2.1.3 1.6 %).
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
      this.stun(e, e.kind === 'brute' ? 0.4 : 0.6)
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
    const xp = Math.round(scaleXp(e.def.xp, e.level) * pay)
    pushHud({ t: 'text', x: e.x, y: cy + 0.8, z: e.z, key: 'combat.xp', color: '#9dff5a', params: { n: xp } })
    // Drops
    const [b0, b1] = e.def.bolts
    let bolts = Math.round((b0 + Math.random() * (b1 - b0)) * h.stats.boltMul * (1 + (e.level - 1) * 0.12) * pay)
    const chunks = Math.min(e.boss ? 10 : 6, Math.max(1, Math.ceil(bolts / 4)))
    for (let k = 0; k < chunks; k++) {
      const v = Math.max(1, Math.round(bolts / (chunks - k)))
      bolts -= v
      this.spawnPickup('bolt', v, e.x, cy, e.z)
    }
    const roll = Math.random()
    if (e.elite) this.spawnPickup(Math.random() < 0.6 ? 'hpBig' : 'weBig', 0, e.x, cy, e.z)
    else if (roll < 0.16) this.spawnPickup('hp', 0, e.x, cy, e.z)
    else if (roll < 0.26) this.spawnPickup('we', 0, e.x, cy, e.z)
    h.onEnemyKilled(e, xp)
  }

  // ─── Pickups ───────────────────────────────────────────────────────────────

  spawnPickup(kind: PickupKind, value: number, x: number, y: number, z: number): void {
    let p = this.pickups.find(q => !q.active && q.kind === kind)
    if (!p) {
      const mesh = kind === 'bolt' ? buildBolt()
        : kind === 'hp' || kind === 'hpBig' ? buildCapsule('hp', kind === 'hpBig')
          : kind === 'we' || kind === 'weBig' ? buildCapsule('we', kind === 'weBig')
            : buildBolt()
      p = { active: false, kind, value, x, y, z, vx: 0, vy: 0, vz: 0, t: 0, root: mesh.root, magnet: false, hx: x, hz: z, ref: 0 }
      this.root.add(p.root)
      this.pickups.push(p)
    }
    // Aimed at open floor in the source's room, never through a wall
    // (`sim/pickupToss.ts`); a bolt shed over a pit still falls into it
    const h = this.host
    planToss(h.nav, kind, x, y, z, { x: h.player.x, z: h.player.z, feet: feetOf(h) }, Math.random, p)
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
      if (!p.active || p.magnet) continue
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
