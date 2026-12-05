import { BufferGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3, type Material, type Object3D } from 'three'
import { CELL, cellCenter, type Terrain } from '../../world/levelGen'
import { scrapArenaParts, SCRAP_NEAR as ARENA_NEAR, SCRAP_STAGE_Z, SCRAP_CEIL } from '../../models/scrapArena'
import { buildBossRig, poseBoss } from '../../models/bosses'
import { staticProp, rbox, paint, type Rig } from '../../models/kit'
import { toonVC, glowVC } from '../../models/toon'
import { makeBlobShadow } from '../../fx/markers'
import type { ClimbBody, ClimbHost } from '../climb'
import type { Particles } from '../../fx/particles'
import type { StageFeature } from '../stageFeatures'

/**
 * ─── The boss window (#Event-Analysis 2026-12-05: "a visible goal") ─────────
 *
 * The Wake-Up Call's charge room has a window in its north wall. Beyond it, a
 * replica of the Scrapyard boss room (`models/scrapArena.ts`) where the
 * Scrapper, the tutorial's boss, paces and shows off its attacks on a loop
 * (`SHOW`): the stomp, the scrap toss, the charge. The goal of the whole
 * level, in sight from the first minute. Pure scenery, outside the
 * map's cells: nothing of it is solid, reachable or known to the sim. It hangs
 * on the room's own prop group, so it is drawn only while that room is, and
 * it only moves while Flux is near.
 */

/** The arena floor's rise over the room's floor (m): the sill hides none of him. */
const LIFT = 0.45
/** Stepped only while Flux is this near (m). */
const AWAKE_R = 40
/** The show's loop (s), and its beats: [from, to, what]. He starts at the left. */
const LOOP = 14
type Beat = 'walk' | 'stomp' | 'toss' | 'idle' | 'tele' | 'charge'
const SHOW: ReadonlyArray<readonly [number, number, Beat, number, number]> = [
  // [t0, t1, beat, x at t0, x at t1]
  [0, 3, 'walk', -4, 0],
  [3, 4.2, 'stomp', 0, 0],
  [4.2, 6, 'walk', 0, 4],
  [6, 7.4, 'toss', 4, 4],
  [7.4, 8.4, 'idle', 4, 4],
  [8.4, 9.4, 'tele', 4, 4],
  [9.4, 10.6, 'charge', 4, -4],
  [10.6, 14, 'idle', -4, -4]
]
/** The stomp's and the toss's moments (s into their beat). */
const STOMP_HIT = 0.8
const TOSS_AT = 0.55
const TOSS_FLIGHT = 0.9
/** Where the tossed scrap lands (arena frame). */
const TOSS_TO = { x: -1.5, z: 0.9 }
/** The lamps' blink (s per cycle). */
const BLINK = 1.4

export class BossPreview implements StageFeature {
  private readonly arena = new Group()
  private readonly parent: Object3D
  private readonly boss: Rig
  private readonly shade: Mesh
  private readonly lampMat: MeshBasicMaterial
  private readonly junk: Array<Material | BufferGeometry> = []
  private readonly fx: Particles
  private readonly scrap: Mesh
  private readonly v = new Vector3()
  private clock = 0
  private lastBeatT = 0

  constructor(host: ClimbHost, t: Terrain) {
    const boss = t.windows!.filter(q => q.show === 'boss')
    const w = boss[0]!
    const cells = boss.filter(q => q.room === w.room && q.side === w.side)
    const north = w.side === 'n'
    const cx = cells.reduce((s, q) => s + cellCenter(q.i), 0) / cells.length
    const wallZ = (north ? w.j : w.j + 1) * CELL
    const floorY = t.floor[w.j * host.map.w + w.i]!
    this.arena.position.set(cx, floorY + LIFT, wallZ + (north ? -ARENA_NEAR : ARENA_NEAR))
    this.arena.rotation.y = north ? 0 : Math.PI
    this.parent = host.propParent(cx, wallZ + (north ? CELL : -CELL))

    this.fx = host.fx
    const parts = scrapArenaParts()
    const toon = toonVC()
    const glow = glowVC()
    for (const [list, lit, outline] of [[parts.flat, parts.glow, 0], [parts.inked, [], 0.026]] as const) {
      const g = staticProp(list, [...lit], toon, glow, outline)
      g.traverse(o => { if (o instanceof Mesh) this.junk.push(o.geometry) })
      this.arena.add(g)
    }
    // The tossed scrap: a rusty block, hidden until thrown.
    const sg = paint(rbox(0.6, 0.45, 0.5, 0.12), '#8a5a32')
    this.junk.push(sg)
    this.scrap = new Mesh(sg, toon)
    this.scrap.visible = false
    this.arena.add(this.scrap)

    // Red warning lamps along the back wall: the room is Vex's, and it is waiting.
    this.lampMat = new MeshBasicMaterial({ color: '#ff3048', toneMapped: false })
    this.junk.push(this.lampMat)
    const lampGeo = new SphereGeometry(0.22, 10, 8)
    this.junk.push(lampGeo)
    for (const x of [-6, -4.5, 4.5, 6]) {
      const lamp = new Mesh(lampGeo, this.lampMat)
      lamp.position.set(x, SCRAP_CEIL - 0.9, -6.9)
      this.arena.add(lamp)
    }

    this.boss = buildBossRig('scrapper')
    this.shade = makeBlobShadow(1.4)
    this.arena.add(this.boss.root, this.shade)
    this.pose(0)
    this.parent.add(this.arena)
  }

  update(dt: number, _time: number, p: ClimbBody, _playing: boolean): void {
    const dx = p.x - this.arena.position.x
    const dz = p.z - this.arena.position.z
    if (dx * dx + dz * dz > AWAKE_R * AWAKE_R || !this.parent.visible || dt <= 0) return
    this.clock += dt
    this.pose(this.clock)
    this.effects()
  }

  /** The beat at loop time `u`, and how far into it (0–1, and seconds). */
  private beatAt(u: number): { b: (typeof SHOW)[number]; k: number; s: number } {
    const b = SHOW.find(x => u < x[1]) ?? SHOW[SHOW.length - 1]!
    const s = u - b[0]
    return { b, k: Math.min(1, s / (b[1] - b[0])), s }
  }

  /** His place and pose on the show's loop. */
  private pose(t: number): void {
    const u = t % LOOP
    const { b, k } = this.beatAt(u)
    const [, , beat, x0, x1] = b
    const ease = beat === 'charge' ? k : k * k * (3 - 2 * k)
    const x = x0 + (x1 - x0) * ease
    const r = this.boss.root
    r.position.set(x, 0, SCRAP_STAGE_Z)
    // Along his way while he moves, the window (+z) otherwise.
    const moving = beat === 'walk' || beat === 'charge'
    r.rotation.y = moving ? (x1 > x0 ? Math.PI / 2 : -Math.PI / 2) : beat === 'tele' ? -Math.PI / 2 : 0
    if (beat === 'charge') r.rotation.x = 0.18
    else r.rotation.x = 0
    this.shade.position.set(x, 0.02, SCRAP_STAGE_Z)
    const act = beat === 'walk' || beat === 'charge' ? 'walk'
      : beat === 'tele' ? 'tele'
      : beat === 'stomp' ? (k < 0.55 ? 'tele' : 'attack')
      : beat === 'toss' ? (k < 0.35 ? 'tele' : 'attack')
      : 'idle'
    poseBoss(this.boss, 'scrapper', beat === 'charge' ? t * 2.2 : t, act, k, undefined)
    const on = (t % BLINK) / BLINK < 0.5
    this.lampMat.color.set(on ? '#ff3048' : '#5a1018')
  }

  /** A point of the arena's frame in the world (for the particles). */
  private world(x: number, y: number, z: number): Vector3 {
    this.arena.updateMatrixWorld()
    return this.arena.localToWorld(this.v.set(x, y, z))
  }

  /** The attacks' effects, at their moments in the loop. */
  private effects(): void {
    const t = this.clock
    const u = t % LOOP
    const prev = this.lastBeatT
    this.lastBeatT = u
    const crossed = (at: number) => (prev <= u ? prev < at && u >= at : prev < at || u >= at)
    const fx = this.fx
    const bx = this.boss.root.position.x
    const bz = SCRAP_STAGE_Z
    // The stomp: a shock ring and sparks round his feet.
    if (crossed(3 + STOMP_HIT)) {
      const p = this.world(bx, 0.15, bz)
      fx.riseRing(p.x, p.y, p.z, '#ffc21a', 1.6, 26)
      fx.sparks(p.x, p.y + 0.3, p.z, '#ffd27a', 18, 7, 0.22)
      fx.flash(p.x, p.y + 0.4, p.z, '#ffe08a', 2.2, 0.15)
    }
    // The toss: the scrap leaves his hand and arcs to the floor near the window.
    const tossFrom = 6 + TOSS_AT
    const sT = u - tossFrom
    if (sT >= 0 && sT <= TOSS_FLIGHT) {
      const k = sT / TOSS_FLIGHT
      const sx = 4 + (TOSS_TO.x - 4) * k
      const sz = bz + (TOSS_TO.z - bz) * k
      const sy = 2.6 + 2.4 * Math.sin(k * Math.PI) - 2.3 * k
      this.scrap.visible = true
      this.scrap.position.set(sx, sy, sz)
      this.scrap.rotation.set(k * 7, k * 5, 0)
    } else if (this.scrap.visible) {
      this.scrap.visible = false
      const p = this.world(TOSS_TO.x, 0.3, TOSS_TO.z)
      fx.orbBurst(p.x, p.y, p.z, '#ff9a3a', 1.1)
      fx.sparks(p.x, p.y, p.z, '#ffb050', 14, 6, 0.2)
    }
    // The charge: dust and sparks off his feet as he barrels across.
    if (u >= 9.4 && u < 10.6 && Math.random() < 0.6) {
      const p = this.world(bx, 0.2, bz)
      fx.emit({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0.8, vz: 0, color: '#8a8f9e', size: 0.6, sizeEnd: 1.4, life: 0.6 })
      if (Math.random() < 0.4) fx.sparks(p.x, p.y, p.z, '#ffc21a', 3, 4, 0.14)
    }
  }

  dispose(): void {
    this.arena.removeFromParent()
    for (const j of this.junk) j.dispose()
    this.boss.mesh.geometry.dispose()
    this.boss.material.dispose()
    this.boss.glowMaterial.dispose()
  }
}
