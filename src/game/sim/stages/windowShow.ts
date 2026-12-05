import {
  AdditiveBlending, Box3, BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh,
  MeshBasicMaterial, OctahedronGeometry, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3, type Material, type Object3D
} from 'three'
import { CELL, cellCenter, type Terrain } from '../../world/levelGen'
import { THEMES } from '../../world/themes'
import {
  ACTOR, BURST_AT, CLASH, FROZEN, GUARD, IMPACTS, JETS, LIFT_AT, PARRY_AT, REBORN_AT, RIVAL_PATH, SHOTS, SHOW_LEN, TOWER,
  FLAME_DIVE, showAt, type ShotFx, type ShotKind, type ShowFrame
} from '../../world/showFight'
import { buildRival, poseRival } from '../../models/rival'
import { buildSteelHound, HOUND_SCALE, poseSteelHound } from '../../models/miniBoss/steelHound'
import { arenaParts, ARENA_NEAR, SIDE_LIFT, ceilingAt } from '../../models/showArena'
import { buildLift, type LiftMesh } from '../../models/climbProps'
import { buildBarrier, type BarrierFx } from '../../models/barrier'
import { staticProp, type Rig } from '../../models/kit'
import { toonVC, glowVC } from '../../models/toon'
import { buildChargedShot, type ChargedShotFx } from '../../fx/chargedShot'
import { makeFlameMaterial, setFlame } from '../../fx/flameCone'
import { makeBlobShadow } from '../../fx/markers'
import type { ParticleSpec } from '../../fx/particles'
import type { ClimbBody, ClimbHost } from '../climb'
import type { StageFeature } from '../stageFeatures'

/**
 * ─── The window show (#221, #222: the Wake-Up Call's second room) ───────────
 *
 * Through the window in the second room's wall, a sealed boss arena: the
 * Crimson (Flux grown up, an arm cannon) against a Steel Hound, on a loop
 * (`world/showFight.ts`), among wall-kick towers, lifts, flame jets and
 * pillars (`models/showArena.ts`). The player may only watch: the arena lies
 * beyond the wall (outside the map's cells, nothing of it is solid or
 * reachable) and holds nothing the sim knows. It hangs on the room's own prop
 * group, so it is drawn only while that room is. The loop starts when Flux
 * first comes near, so he sees it from its opening; it stands still while he
 * is far. Silent, as through glass.
 *
 * Behind VITE_APP_FIGHT_SHOW_OFF (`world/stages/tutorial.ts` cuts the window
 * only then, `sim/stageFeatures.ts` builds this only then).
 */

/** The arena floor's rise over the room's floor (m): the window's sill hides none of the fighters. */
const LIFT = 0.45
/** Not stepped when Flux is this far (m); the loop starts when he first comes this near. */
const AWAKE_R = 48
const WAKE_R = 15

interface Look { core: string; halo: string; spark: string }
const WEAPON: Record<ShotKind, Look> = {
  buster: { core: '#eaffb0', halo: '#9dff5a', spark: '#d6ff9a' },
  charged: { core: '#e6fbff', halo: '#3ce0ff', spark: '#bff9ff' },
  giga: { core: '#fff6d6', halo: '#b46cff', spark: '#e8d0ff' },
  reflect: { core: '#ffffff', halo: '#ffd23a', spark: '#fff0a0' },
  flame: { core: '#fff2b0', halo: '#ff7a1a', spark: '#ffb050' },
  ice: { core: '#f2fcff', halo: '#7fcfff', spark: '#d8f4ff' },
  thunder: { core: '#ffffff', halo: '#ffe94a', spark: '#fff39a' },
  fireball: { core: '#ffe9a0', halo: '#ff5a1a', spark: '#ffa040' }
}

/** One shot of the fight: its meshes, and how they fly. */
interface ShotMesh {
  root: Group
  pose(s: ShotFx, mx: number, my: number, mz: number, t: number): void
  hide(): void
}

const _fwd = new Vector3(0, 0, 1)
const _up = new Vector3(0, 1, 0)
const _d = new Vector3()
const clamp01 = (u: number): number => Math.max(0, Math.min(1, u))
/** A steady scatter in −1..1 from a seed (the view's sparks and debris keep their ways). */
const hash = (n: number): number => { const s = Math.sin(n * 127.1 + 31.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1 }

export class WindowShow implements StageFeature {
  private readonly arena = new Group()
  /** The arena's standing pieces' box in the world (nothing of it is on the map's side of the wall). */
  readonly bounds = new Box3()
  private readonly rival: Rig
  private readonly hound: Rig
  private readonly parent: Object3D
  private readonly junk: Array<Material | BufferGeometry> = []
  private readonly lift: LiftMesh
  private readonly sideLift: LiftMesh
  private readonly shotMesh: ShotMesh[] = []
  private readonly bolt: Mesh[] = []
  private readonly orb = new Group()
  private orbRings: Mesh[] = []
  private readonly beams: Array<{ core: Mesh; halo: Mesh }> = []
  private clashOrb!: Group
  private readonly booms: Array<{ root: Group; core: Mesh; coreMat: MeshBasicMaterial; ring: Mesh; ringMat: MeshBasicMaterial }> = []
  private readonly muzzleFlash: Mesh
  private readonly shield: BarrierFx
  private readonly ice = new Group()
  private readonly iceBits: Array<{ mesh: Mesh; x: number; y: number; z: number }> = []
  private readonly debris: Mesh[] = []
  private readonly beamIn: Mesh
  private readonly jets: Array<{ root: Group; mats: ShaderMaterial[]; glow: MeshBasicMaterial }> = []
  private readonly rivalShade: Mesh
  private readonly houndShade: Mesh
  /** The show's own clock (s): it starts when Flux first comes near. */
  private clock = 0
  private woken = false
  private last = -1
  private tick = 0
  private readonly _v = new Vector3()
  private readonly _m = new Vector3()
  private readonly spec: ParticleSpec = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, color: new Color(), size: 0.3, sizeEnd: 0.05, life: 0.3, gravity: 0, drag: 0 }
  private readonly colors = new Map<string, Color>()

  constructor(private readonly host: ClimbHost, t: Terrain) {
    const fight = t.windows!.filter(q => q.show !== 'boss')
    const w = fight[0]!
    const cells = fight.filter(q => q.room === w.room && q.side === w.side && (w.side === 'n' || w.side === 's' ? q.j === w.j : q.i === w.i))
    const north = w.side === 'n'
    // The window's middle, on the wall's plane.
    const cx = cells.reduce((s, q) => s + cellCenter(q.i), 0) / cells.length
    const wallZ = (north ? w.j : w.j + 1) * CELL
    const floorY = t.floor[w.j * host.map.w + w.i]!
    this.arena.position.set(cx, floorY + LIFT, wallZ + (north ? -ARENA_NEAR : ARENA_NEAR))
    this.arena.rotation.y = north ? 0 : Math.PI
    // The room's own group: drawn with the room, hidden with it.
    this.parent = host.propParent(cx, wallZ + (north ? CELL : -CELL))

    const parts = arenaParts()
    const toon = toonVC()
    const glow = glowVC()
    for (const [list, lit, outline] of [[parts.flat, parts.glow, 0], [parts.inked, [], 0.026]] as const) {
      const g = staticProp(list, [...lit], toon, glow, outline)
      g.traverse(o => { if (o instanceof Mesh) this.keep(o.geometry) })
      this.arena.add(g)
    }
    this.arena.updateWorldMatrix(true, true)
    this.bounds.setFromObject(this.arena)

    this.lift = buildLift(THEMES.scrapyard, LIFT_AT.hw, LIFT_AT.hd, true)
    this.sideLift = buildLift(THEMES.scrapyard, SIDE_LIFT.hw, SIDE_LIFT.hd, true)
    this.lift.root.position.set(LIFT_AT.x, LIFT_AT.low, LIFT_AT.z)
    this.sideLift.root.position.set(SIDE_LIFT.x, 0.4, SIDE_LIFT.z)
    this.arena.add(this.lift.root, this.sideLift.root)
    this.buildJets()
    this.buildShafts()

    this.rival = buildRival()
    this.rival.root.scale.setScalar(ACTOR)
    this.hound = buildSteelHound()
    this.rivalShade = makeBlobShadow(0.6)
    this.houndShade = makeBlobShadow(1.35)
    this.arena.add(this.rival.root, this.hound.root, this.rivalShade, this.houndShade)

    // The cannon's charge: a core, a halo and two rings, riding the muzzle.
    const core = this.ball(1, '#ffffff', 1)
    const halo = this.ball(1.7, '#5fe6ff', 0.45, true)
    this.orbRings = [0, 1].map(() => new Mesh(this.keep(new TorusGeometry(2.1, 0.1, 5, 28)), this.light('#bff9ff', 0.8, true)))
    this.orb.add(core, halo, ...this.orbRings)
    this.orb.visible = false
    this.arena.add(this.orb)
    this.muzzleFlash = this.ball(1, '#ffffff', 0.9, true)
    this.muzzleFlash.visible = false
    this.arena.add(this.muzzleFlash)

    this.buildShots()
    this.buildClash()
    this.buildBooms()
    this.buildIce()
    this.shield = buildBarrier({ free: 0.8 })
    this.arena.add(this.shield.root)
    this.shield.root.traverse(o => { if (o instanceof Mesh) { this.keep(o.geometry); this.keep(o.material as Material) } })
    for (const l of [this.lift, this.sideLift]) {
      l.root.traverse(o => { if (o instanceof Mesh) this.keep(o.geometry) })
      this.keep(l.lampMat)
    }

    // Bolts and plates thrown out when the hound bursts.
    const chunk = this.keep(new OctahedronGeometry(0.17))
    for (let n = 0; n < 22; n++) {
      const m = new Mesh(chunk, this.light(['#9a5a32', '#c27a2c', '#8e9aa3', '#ffd24a'][n % 4]!, 1))
      m.visible = false
      this.arena.add(m)
      this.debris.push(m)
    }
    this.beamIn = new Mesh(this.keep(new CylinderGeometry(1.3, 1.3, 6, 24, 1, true)), this.light('#ff9a3a', 0.4, true))
    this.beamIn.visible = false
    this.arena.add(this.beamIn)

    this.parent.add(this.arena)
    this.frame(0)
  }

  // ─── Building ──────────────────────────────────────────────────────────────

  private keep<T extends Material | BufferGeometry>(x: T): T {
    this.junk.push(x)
    return x
  }

  /** An unlit material: solid, or see-through (additive for light). */
  private light(hex: string, opacity = 1, additive = false): MeshBasicMaterial {
    const clear = opacity < 1 || additive
    const m = new MeshBasicMaterial({ color: new Color(hex), transparent: clear, opacity, depthWrite: !clear, toneMapped: false })
    if (additive) m.blending = AdditiveBlending
    return this.keep(m)
  }

  private ball(r: number, hex: string, opacity: number, additive = false): Mesh {
    return new Mesh(this.keep(new SphereGeometry(r, 14, 10)), this.light(hex, opacity, additive))
  }

  /** A flame jet in each grate: two crossed sheets of the game's fire, and the grate's warning glow. */
  private buildJets(): void {
    const sheet = this.keep(new PlaneGeometry(1.05, 2.5))
    const disc = this.keep(new CylinderGeometry(0.38, 0.38, 0.02, 20))
    for (const j of JETS) {
      const root = new Group()
      root.position.set(j.x, 0, j.z)
      const mats: ShaderMaterial[] = []
      for (const yaw of [0, Math.PI / 2]) {
        const mat = this.keep(makeFlameMaterial({ core: '#fff3b0', mid: '#ff7a1f', edge: '#c8200a' }, true))
        const m = new Mesh(sheet, mat)
        m.position.y = 1.3
        m.rotation.y = yaw + 0.3
        m.visible = false
        root.add(m)
        mats.push(mat)
      }
      const glow = this.light('#ff6a1a', 0.2, true)
      const d = new Mesh(disc, glow)
      d.position.y = 0.075
      root.add(d)
      this.arena.add(root)
      this.jets.push({ root, mats, glow })
    }
  }

  /** Three soft shafts of light from the lamps down to the stage. */
  private buildShafts(): void {
    const mat = this.light('#ffe2a8', 0.045, true)
    mat.side = DoubleSide
    for (const x of [-5.4, 0, 5.4]) {
      const h = ceilingAt(-1.8) - 0.3
      const shaft = new Mesh(this.keep(new ConeGeometry(1.7, h, 20, 1, true)), mat)
      shaft.position.set(x, h / 2 + 0.05, -1.8)
      this.arena.add(shaft)
    }
  }

  /** One thing per shot of `SHOTS`, hidden until it flies. */
  private buildShots(): void {
    for (const s of SHOTS) {
      const shot = s.kind === 'buster' || s.kind === 'charged' || s.kind === 'giga'
        ? this.energyShot(s.kind)
        : this.weaponShot(s.kind)
      shot.hide()
      this.arena.add(shot.root)
      this.shotMesh.push(shot)
    }
    // The Thunder Arc: a chain of bright segments, set along a jagged line each frame.
    const seg = this.keep(new BoxGeometry(1, 1, 1))
    for (let n = 0; n < 24; n++) {
      const m = new Mesh(seg, this.light(n < 12 ? '#ffffff' : WEAPON.thunder.halo, n < 12 ? 1 : 0.5, n >= 12))
      m.visible = false
      this.arena.add(m)
      this.bolt.push(m)
    }
  }

  /** Flux's own shots (`fx/chargedShot.ts`), in his hands. */
  private energyShot(kind: 'buster' | 'charged' | 'giga'): ShotMesh {
    const look = kind === 'charged' ? 'charge2' : kind === 'giga' ? 'charge3' : 'charge1'
    const fx: ChargedShotFx = buildChargedShot(look)
    const root = new Group()
    root.add(fx.root)
    fx.root.traverse(o => {
      const mat = (o as Mesh).material as Material | undefined
      if (mat) this.keep(mat)
    })
    const size = kind === 'giga' ? 1.55 : kind === 'charged' ? 1.5 : 1.25
    // The giant shot drags a beam back to the cannon.
    const beam = kind === 'giga' ? new Mesh(this.keep(new CylinderGeometry(0.2, 0.42, 1, 16, 1, true)), this.light('#d8b0ff', 0.6, true)) : null
    if (beam) root.add(beam)
    return {
      root,
      pose: (s, mx, my, mz, t) => {
        root.visible = true
        fx.fly(s.x, s.y, s.z, s.dx, s.dy, s.dz, t, size * (0.55 + 0.45 * Math.min(1, s.u * 5)))
        if (beam) this.stretch(beam, mx, my, mz, s.x, s.y, s.z, 1 + 0.2 * Math.sin(t * 60))
      },
      hide: () => { root.visible = false; fx.hide() }
    }
  }

  /** The copied weapons, the hound's fireballs and the one parried home (gold). */
  private weaponShot(kind: 'flame' | 'ice' | 'thunder' | 'fireball' | 'reflect'): ShotMesh {
    const root = new Group()
    const body = new Group()
    root.add(body)
    const w = WEAPON[kind]
    const flames: ShaderMaterial[] = []
    // The Flame Wave's fire out of the cannon's mouth: a cone, narrow at the
    // muzzle (its base, v = 0), flaring toward the wave it feeds.
    let stream: Mesh | null = null
    let streamMat: ShaderMaterial | null = null
    if (kind === 'flame') {
      streamMat = this.keep(makeFlameMaterial({ core: '#ffc23a', mid: '#ff6410', edge: '#b01804' }))
      stream = new Mesh(this.keep(new CylinderGeometry(0.46, 0.13, 1, 16, 6, true).translate(0, 0.5, 0)), streamMat)
      root.add(stream)
      // A wall of fire along the floor: tongues across its path, leaning back.
      const sheet = this.keep(new PlaneGeometry(0.85, 1.7))
      for (let n = -2; n <= 2; n++) {
        const mat = this.keep(makeFlameMaterial({ core: '#fff7c0', mid: '#ff8a1f', edge: '#d02a0a' }, true))
        const m = new Mesh(sheet, mat)
        m.position.set(n * 0.34, 0.5 - Math.abs(n) * 0.1, -Math.abs(n) * 0.22)
        m.rotation.y = n * 0.35
        body.add(m)
        flames.push(mat)
      }
      body.add(this.ball(0.55, w.halo, 0.35, true))
    } else if (kind === 'ice') {
      const spear = new Mesh(this.keep(new ConeGeometry(0.17, 1.5, 6)), this.light(w.core))
      spear.rotation.x = Math.PI / 2
      const aura = new Mesh(this.keep(new ConeGeometry(0.4, 2.1, 6)), this.light(w.halo, 0.45, true))
      aura.rotation.x = Math.PI / 2
      body.add(spear, aura)
      for (const [x, y, z] of [[0.32, 0.2, -0.5], [-0.3, -0.18, -0.85], [0.12, -0.3, -1.2], [-0.15, 0.3, -1.4]] as const) {
        const shard = new Mesh(this.keep(new OctahedronGeometry(0.13)), this.light(w.halo, 0.85))
        shard.position.set(x, y, z)
        body.add(shard)
      }
    } else if (kind === 'fireball' || kind === 'reflect') {
      const home = kind === 'reflect'
      body.add(this.ball(home ? 0.26 : 0.2, w.core, 1), this.ball(home ? 0.55 : 0.4, w.halo, 0.6, true))
      const mat = this.keep(makeFlameMaterial(home ? { core: '#ffffff', mid: '#ffd23a', edge: '#d88a10' } : { core: '#fff0a0', mid: '#ff7a1f', edge: '#a81808' }))
      // The tail streams back from the ball.
      const tail = new Mesh(this.keep(new ConeGeometry(0.34, 1.5, 14, 6, true)), mat)
      tail.rotation.x = -Math.PI / 2
      tail.position.z = -0.75
      body.add(tail)
      flames.push(mat)
    } else {
      body.add(this.ball(0.28, w.core, 0.9, true), this.ball(0.7, w.halo, 0.35, true))
    }
    return {
      root,
      pose: (s, mx, my, mz, t) => {
        root.visible = true
        const size = 0.3 + 0.8 * Math.min(1, s.u * 2.5)
        // The Flame Wave: its sheets centred on the shot as it leaves the
        // muzzle, standing on the floor once it is down.
        const down = Math.min(1, s.u / FLAME_DIVE)
        body.position.set(s.x, kind === 'flame' ? s.y - (0.5 * size * (1 - down) + 0.35 * down) : s.y, s.z)
        if (stream && streamMat) {
          const power = 1.3 * Math.max(0, Math.min(1, (0.85 - s.u) / 0.3))
          _d.set(s.x - mx, s.y - my, s.z - mz)
          const len = _d.length()
          stream.visible = power > 0 && len > 0.02
          stream.position.set(mx, my, mz)
          if (stream.visible) stream.quaternion.setFromUnitVectors(_up, _d.multiplyScalar(1 / len))
          stream.scale.set(1, Math.max(0.02, len), 1)
          setFlame(streamMat, power, t)
        }
        _d.set(s.dx, kind === 'flame' ? 0 : s.dy, s.dz).normalize()
        body.quaternion.setFromUnitVectors(_fwd, _d)
        for (const [n, m] of flames.entries()) setFlame(m, 1.25, t + n * 0.37)
        if (kind === 'flame') body.scale.setScalar(size)
        else body.scale.setScalar(1 + 0.08 * Math.sin(t * 40))
      },
      hide: () => { root.visible = false }
    }
  }

  private buildClash(): void {
    const tube = this.keep(new CylinderGeometry(1, 1, 1, 14, 1, true))
    for (const [core, halo] of [['#e6fbff', '#2ccfff'], ['#fff2b0', '#ff5a14']] as const) {
      const a = new Mesh(tube, this.light(core, 0.95, true))
      const b = new Mesh(tube, this.light(halo, 0.5, true))
      a.visible = b.visible = false
      this.arena.add(a, b)
      this.beams.push({ core: a, halo: b })
    }
    this.clashOrb = new Group()
    this.clashOrb.add(this.ball(0.34, '#ffffff', 1), this.ball(0.62, '#fff0c0', 0.55, true))
    for (let n = 0; n < 3; n++) this.clashOrb.add(new Mesh(this.keep(new TorusGeometry(0.75, 0.035, 4, 32)), this.light(n % 2 ? '#ff9a3a' : '#6fe8ff', 0.8, true)))
    this.clashOrb.visible = false
    this.arena.add(this.clashOrb)
  }

  private buildBooms(): void {
    const core = this.keep(new SphereGeometry(1, 16, 12))
    const ring = this.keep(new TorusGeometry(1, 0.07, 5, 36))
    for (let n = 0; n < 8; n++) {
      const root = new Group()
      const coreMat = this.light('#ffffff', 0.8, true)
      const ringMat = this.light('#ffffff', 0.9, true)
      const c = new Mesh(core, coreMat)
      const r = new Mesh(ring, ringMat)
      root.add(c, r)
      root.visible = false
      this.arena.add(root)
      this.booms.push({ root, core: c, coreMat, ring: r, ringMat })
    }
  }

  /** The frost that holds the hound: crystals round its body. */
  private buildIce(): void {
    const geo = this.keep(new OctahedronGeometry(1))
    const mat = this.light('#bfeaff', 0.55)
    const rim = this.light('#6fd0ff', 0.5, true)
    for (let n = 0; n < 20; n++) {
      const m = new Mesh(geo, n % 3 === 0 ? rim : mat)
      const x = hash(n) * 0.75
      const y = 0.15 + (n % 5) * 0.34 + hash(n + 40) * 0.15
      const z = hash(n + 80) * 1.5
      m.scale.set(0.16 + 0.1 * Math.abs(hash(n + 3)), 0.34 + 0.22 * Math.abs(hash(n + 9)), 0.16 + 0.1 * Math.abs(hash(n + 5)))
      m.rotation.set(hash(n + 11) * 0.8, hash(n + 13) * 3, hash(n + 17) * 0.8)
      this.ice.add(m)
      this.iceBits.push({ mesh: m, x, y, z })
    }
    this.ice.visible = false
    this.arena.add(this.ice)
  }

  // ─── Running ───────────────────────────────────────────────────────────────

  update(dt: number, _time: number, p: ClimbBody, _playing: boolean): void {
    const dx = p.x - this.arena.position.x
    const dz = p.z - this.arena.position.z
    const d2 = dx * dx + dz * dz
    if (d2 > AWAKE_R * AWAKE_R) return
    if (d2 < WAKE_R * WAKE_R) this.woken = true
    if (!this.woken || !this.parent.visible || dt <= 0) return
    this.clock += dt
    this.frame(this.clock)
  }

  private frame(time: number): void {
    const f = showAt(time)
    const t = ((time % SHOW_LEN) + SHOW_LEN) % SHOW_LEN
    const dt = this.last < 0 ? 1 / 60 : Math.min(0.1, (t - this.last + SHOW_LEN) % SHOW_LEN)
    const r = f.rival
    const h = f.hound
    this.rival.root.position.set(r.x, r.y, r.z)
    this.rival.root.rotation.y = r.yaw
    poseRival(this.rival, r.pose)
    this.hound.root.position.set(h.x, h.y, h.z)
    this.hound.root.rotation.y = h.yaw
    this.hound.root.scale.setScalar(HOUND_SCALE * ACTOR * h.scale)
    this.hound.root.visible = h.scale > 0.01
    poseSteelHound(this.hound, h.pose)
    // It flashes white when struck, and turns pale blue frozen.
    this.hound.material.emissive.setRGB(0.75 * h.flash, 0.75 * h.flash + 0.14 * h.frozen, 0.75 * h.flash + 0.34 * h.frozen)

    this.lift.root.position.y = f.lift
    this.sideLift.root.position.y = f.sideLift
    for (const l of [this.lift, this.sideLift]) {
      if (l.column) l.column.scale.y = Math.max(0.05, l.root.position.y - 0.5)
      l.lampMat.color.set(Math.floor(t * 5) & 1 ? '#ffb02a' : '#8dff7a')
    }
    this.shade(this.rivalShade, r.x, r.y, r.z, f.lift, 0.55)
    this.shade(this.houndShade, h.x, h.y, h.z, f.lift, 1.35 * h.scale)

    // Where the cannon's mouth really is (shots leave from it).
    this.rival.root.updateWorldMatrix(true, true)
    this.local(this.rival.bones.muzzle!, this._m)
    this.frameJets(f, time)
    this.frameOrb(f, t)
    this.frameShots(f.shots, t)
    this.frameClash(f, t)
    this.frameBooms(t)
    this.frameIce(f, t)
    this.frameShield(f, t, dt, time)
    this.frameDeath(t)
    this.frameParticles(f, t, dt)
    this.last = t
  }

  /** A bone's place in the arena's frame. */
  private local(o: Object3D, out: Vector3): Vector3 {
    o.getWorldPosition(out)
    return this.arena.worldToLocal(out)
  }

  /** A shadow on what is under an actor: the floor, a tower's deck or the lift's. */
  private shade(m: Mesh, x: number, y: number, z: number, lift: number, size: number): void {
    let floor = 0
    if (Math.abs(Math.abs(x) - TOWER.x) < TOWER.hw && z < TOWER.z1 + 0.1 && y > TOWER.top - 0.1) floor = TOWER.top
    else if (Math.abs(x - LIFT_AT.x) < LIFT_AT.hw && Math.abs(z - LIFT_AT.z) < LIFT_AT.hd && y > lift - 0.1) floor = lift
    const high = Math.max(0, y - floor)
    m.position.set(x, floor + 0.09, z)
    m.scale.setScalar(Math.max(0.001, size * (1 - Math.min(0.55, high * 0.18))))
    m.visible = size > 0.05
  }

  private frameJets(f: ShowFrame, time: number): void {
    for (const [n, jet] of this.jets.entries()) {
      const { burn, warn } = f.jets[n]!
      for (const [k, mat] of jet.mats.entries()) {
        const m = jet.root.children[k] as Mesh
        m.visible = burn > 0.01
        m.scale.y = 0.25 + 0.75 * burn
        m.position.y = 1.25 * m.scale.y + 0.06
        setFlame(mat, 1.3 * burn, time + k * 0.4)
      }
      jet.glow.opacity = burn > 0.01 ? 0.85 : 0.08 + warn * (0.35 + 0.35 * Math.sin(time * 24))
    }
  }

  /** The charge at the muzzle: grows as he holds it, rings spinning round it. */
  private frameOrb(f: ShowFrame, t: number): void {
    const k = f.charge
    this.orb.visible = k > 0.02
    this.muzzleFlash.visible = false
    for (const s of SHOTS) {
      if (s.by !== 'rival' || s.kind === 'reflect') continue
      const age = t - s.t
      if (age < 0 || age >= 0.1) continue
      this.muzzleFlash.visible = true
      this.muzzleFlash.position.copy(this._m)
      this.muzzleFlash.scale.setScalar((s.kind === 'buster' ? 0.3 : 0.7) * (1 - age / 0.1) + 0.05)
      ;(this.muzzleFlash.material as MeshBasicMaterial).color.set(WEAPON[s.kind].halo)
    }
    if (!this.orb.visible) return
    const giant = t > 16 && t < 18.5
    const s = (0.04 + 0.13 * k) * (giant ? 1.5 : 1)
    this.orb.position.copy(this._m)
    this.orb.scale.setScalar(s * (1 + 0.1 * Math.sin(t * 40)))
    const tint = giant ? '#b46cff' : '#5fe6ff'
    ;((this.orb.children[1] as Mesh).material as MeshBasicMaterial).color.set(tint)
    for (const [n, ring] of this.orbRings.entries()) {
      ring.visible = k > 0.2
      ring.rotation.set(t * (5 + n * 3), t * (7 - n * 4), n * 1.2)
      ;(ring.material as MeshBasicMaterial).color.set(tint)
    }
  }

  private frameShots(shots: ShotFx[], t: number): void {
    const live = new Set<number>()
    let seg = 0
    for (const s of shots) {
      live.add(s.id)
      this.shotMesh[s.id]!.pose(s, this._m.x, this._m.y, this._m.z, t)
      if (s.kind !== 'thunder') continue
      // From the muzzle to the hound, jagged and flickering: a white core, a yellow glow round it.
      const flick = Math.floor(t * 30)
      let px = this._m.x
      let py = this._m.y
      let pz = this._m.z
      for (let n = 1; n <= 12; n++) {
        const k = n / 12
        const jag = n < 12 ? 0.34 : 0
        const nx = this._m.x + (s.x - this._m.x) * k + hash(n + flick * 13) * jag
        const ny = this._m.y + (s.y - this._m.y) * k + hash(n + 50 + flick * 13) * jag
        const nz = this._m.z + (s.z - this._m.z) * k + hash(n + 99 + flick * 13) * jag
        for (const [m, w] of [[this.bolt[seg]!, 0.07], [this.bolt[seg + 12]!, 0.2]] as const) {
          m.visible = true
          this.stretch(m, px, py, pz, nx, ny, nz, w, true)
        }
        seg++
        px = nx
        py = ny
        pz = nz
      }
    }
    for (const [id, m] of this.shotMesh.entries()) if (!live.has(id)) m.hide()
    for (; seg < 12; seg++) this.bolt[seg]!.visible = this.bolt[seg + 12]!.visible = false
  }

  /** Lay a unit piece from a to b: a box along its +Z, or a cylinder along its +Y, `w` thick. */
  private stretch(m: Mesh, ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, box = false): void {
    _d.set(bx - ax, by - ay, bz - az)
    const len = _d.length() || 0.001
    m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)
    m.quaternion.setFromUnitVectors(box ? _fwd : _up, _d.multiplyScalar(1 / len))
    if (box) m.scale.set(w, w, len)
    else m.scale.set(w, len, w)
  }

  private frameClash(f: ShowFrame, t: number): void {
    const c = f.clash
    for (const b of this.beams) b.core.visible = b.halo.visible = !!c
    this.clashOrb.visible = !!c
    if (!c) return
    const ends = [this._m, c.to] as const
    for (const [n, b] of this.beams.entries()) {
      const e = ends[n]!
      const throb = 1 + 0.22 * Math.sin(t * 55 + n * 2)
      this.stretch(b.core, e.x, e.y, e.z, c.meet.x, c.meet.y, c.meet.z, 0.09 * throb * c.k)
      this.stretch(b.halo, e.x, e.y, e.z, c.meet.x, c.meet.y, c.meet.z, 0.24 * (2 - throb) * c.k)
    }
    this.clashOrb.position.set(c.meet.x, c.meet.y, c.meet.z)
    this.clashOrb.scale.setScalar((0.7 + 0.5 * ((t - CLASH[0]) / (CLASH[1] - CLASH[0]))) * (1 + 0.12 * Math.sin(t * 47)))
    for (let n = 2; n < this.clashOrb.children.length; n++) this.clashOrb.children[n]!.rotation.set(t * (4 + n), t * (9 - n), n)
  }

  /** Flashes and shock rings where things land — every one a pure function of the time. */
  private frameBooms(t: number): void {
    let n = 0
    const boom = (age: number, life: number, x: number, y: number, z: number, hex: string, size: number): void => {
      if (age < 0 || age >= life || n >= this.booms.length) return
      const b = this.booms[n++]!
      const u = age / life
      b.root.visible = true
      b.root.position.set(x, y, z)
      b.core.scale.setScalar(size * (0.25 + 0.55 * Math.sqrt(u)))
      b.coreMat.color.set(hex)
      b.coreMat.opacity = 0.85 * (1 - u) * (1 - u)
      b.ring.scale.setScalar(size * (0.35 + 1.5 * u))
      b.ring.rotation.set(0.35, u * 0.8, 0)
      b.ringMat.color.set(hex)
      b.ringMat.opacity = 0.95 * (1 - u)
    }
    for (const i of IMPACTS) {
      const big = i.kind === 'giga' ? 2.6 : i.kind === 'charged' ? 1.3 : i.kind === 'buster' ? 0.45 : i.kind === 'fireball' ? 0.9 : 1.1
      boom(t - i.t, i.kind === 'giga' ? 0.75 : i.kind === 'buster' ? 0.18 : 0.38, i.to.x, i.to.y, i.to.z, WEAPON[i.kind].halo, big)
    }
    const end = showAt(CLASH[1] - 0.02).clash!.meet
    boom(t - CLASH[1], 0.6, end.x, end.y, end.z, '#ffe8b0', 2.2)
    const dead = showAt(BURST_AT - 0.02).hound
    boom(t - BURST_AT, 0.7, dead.x, dead.y + 1, dead.z, '#ff8a2a', 2.8)
    boom(t - BURST_AT - 0.16, 0.6, dead.x + 0.7, dead.y + 1.4, dead.z + 0.3, '#fff0a0', 1.6)
    for (; n < this.booms.length; n++) this.booms[n]!.root.visible = false
  }

  private frameIce(f: ShowFrame, t: number): void {
    const gone = t - FROZEN[1]
    this.ice.visible = f.hound.frozen > 0 || (gone >= 0 && gone < 0.5)
    if (!this.ice.visible) return
    const h = showAt(FROZEN[0]).hound
    this.ice.position.set(h.x, h.y, h.z)
    this.ice.rotation.y = h.yaw
    // Grown out of the lance; blown apart at the shatter.
    const grow = gone >= 0 ? Math.max(0, 1 - gone * 2) : f.hound.frozen
    for (const [n, b] of this.iceBits.entries()) {
      const fly = gone >= 0 ? gone : 0
      b.mesh.position.set(b.x * (1 + fly * 5), b.y + fly * (2.5 + hash(n) * 2) - 7 * fly * fly, b.z * (1 + fly * 3))
      b.mesh.scale.setScalar(1)
      b.mesh.scale.set(0.16 + 0.1 * Math.abs(hash(n + 3)), 0.34 + 0.22 * Math.abs(hash(n + 9)), 0.16 + 0.1 * Math.abs(hash(n + 5))).multiplyScalar(grow)
    }
  }

  private frameShield(f: ShowFrame, t: number, dt: number, time: number): void {
    const r = f.rival
    this.local(this.rival.bones.ward!, this._v)
    this.shield.root.position.set(this._v.x + Math.sin(r.yaw) * 0.3, this._v.y, this._v.z + Math.cos(r.yaw) * 0.3)
    // The dome bulges toward its root's −Z: at the hound.
    this.shield.root.rotation.y = r.yaw + Math.PI
    if (this.crossed(PARRY_AT, t)) this.shield.impact('parry')
    this.shield.update(dt, t >= GUARD[0] && t < GUARD[1], 1, time)
  }

  /** The burst's bolts and plates, and the beam that brings the hound back. */
  private frameDeath(t: number): void {
    const age = t - BURST_AT
    const h = showAt(BURST_AT - 0.02).hound
    for (const [n, m] of this.debris.entries()) {
      m.visible = age >= 0 && age < 1.5
      if (!m.visible) continue
      const vx = hash(n) * 4.5
      const vy = 2.5 + Math.abs(hash(n + 21)) * 4.5
      const vz = hash(n + 57) * 1.6
      const y = h.y + 1 + vy * age - 6 * age * age
      m.position.set(h.x + vx * age, Math.max(0.1, y), h.z + vz * age)
      m.rotation.set(age * 9 + n, age * 7, n)
      m.scale.setScalar(Math.max(0.01, (1 - age / 1.5) * (0.6 + Math.abs(hash(n + 5)))))
    }
    const back = t - (REBORN_AT - 0.35)
    this.beamIn.visible = back >= 0 && back < 1.1
    if (this.beamIn.visible) {
      const spot = showAt(REBORN_AT + 1).hound
      this.beamIn.position.set(spot.x, 3, spot.z)
      const k = Math.sin(Math.PI * clamp01(back / 1.1))
      this.beamIn.scale.set(k, 1, k)
    }
  }

  private crossed(at: number, t: number): boolean {
    if (this.last < 0) return false
    return this.last <= t ? this.last < at && at <= t : at > this.last || at <= t
  }

  /** One particle at a point of the arena's frame. */
  private spark(x: number, y: number, z: number, hex: string, vx: number, vy: number, vz: number, size: number, life: number, gravity = 0): void {
    let c = this.colors.get(hex)
    if (!c) this.colors.set(hex, c = new Color(hex))
    this._v.set(x, y, z)
    this.arena.localToWorld(this._v)
    const s = this.spec
    s.x = this._v.x
    s.y = this._v.y
    s.z = this._v.z
    const flip = this.arena.rotation.y === 0 ? 1 : -1
    s.vx = vx * flip
    s.vy = vy
    s.vz = vz * flip
    s.color = c
    s.size = size
    s.sizeEnd = size * 0.2
    s.life = life
    s.gravity = gravity
    s.drag = 1.5
    this.host.fx.emit(s)
  }

  private burst(x: number, y: number, z: number, hex: string, n: number, speed: number, size: number): void {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2
      const e = (Math.random() - 0.35) * 2
      const v = speed * (0.35 + Math.random() * 0.75)
      this.spark(x, y, z, hex, Math.cos(a) * v, e * v, Math.sin(a) * v * 0.6, size * (0.6 + Math.random() * 0.8), 0.25 + Math.random() * 0.35, 8)
    }
  }

  private frameParticles(f: ShowFrame, t: number, dt: number): void {
    const r = f.rival
    const h = f.hound
    // What lands.
    for (const i of IMPACTS) {
      if (!this.crossed(i.t, t)) continue
      const n = i.kind === 'giga' ? 40 : i.kind === 'charged' ? 24 : i.kind === 'buster' ? 6 : 16
      this.burst(i.to.x, i.to.y, i.to.z, WEAPON[i.kind].spark, n, i.kind === 'giga' ? 9 : 6, 0.2)
    }
    if (this.crossed(CLASH[1], t)) {
      const end = showAt(CLASH[1] - 0.02).clash!.meet
      this.burst(end.x, end.y, end.z, '#ffffff', 30, 8, 0.28)
      this.burst(end.x, end.y, end.z, '#ff9a3a', 20, 6, 0.3)
    }
    if (this.crossed(FROZEN[1], t)) this.burst(h.x, h.y + 1, h.z, '#d8f4ff', 36, 6, 0.24)
    if (this.crossed(BURST_AT, t)) {
      this.burst(h.x, h.y + 1, h.z, '#ff7a1a', 44, 9, 0.5)
      this.burst(h.x, h.y + 1, h.z, '#ffe08a', 24, 6, 0.4)
    }
    // His landings kick up dust.
    for (let n = 1; n < RIVAL_PATH.length; n++) {
      const m = RIVAL_PATH[n]!
      if (m.move !== 'leap' || !this.crossed(m.t, t)) continue
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2
        this.spark(m.x, m.y + 0.1, m.z, '#c8d4f0', Math.cos(a) * 2.6, 0.5, Math.sin(a) * 1.6, 0.26, 0.34)
      }
    }
    // The rest streams: at a steady rate, whatever the frame rate.
    this.tick += dt * 30
    while (this.tick >= 1) {
      this.tick -= 1
      if (r.pose.thrust > 0.3) {
        this.local(this.rival.bones.pack!, this._v)
        const px = this._v.x
        const py = this._v.y
        const pz = this._v.z
        this.spark(px - Math.sin(r.yaw) * 0.12, py - 0.3, pz - Math.cos(r.yaw) * 0.12, '#ffb040', hash(t * 91) * 0.5, -3.4, hash(t * 53) * 0.5, 0.2, 0.22)
      }
      // The charge draws motes in to the muzzle.
      if (f.charge > 0.2) {
        const a = Math.random() * Math.PI * 2
        const e = (Math.random() - 0.5) * Math.PI
        const x = Math.cos(a) * Math.cos(e) * 0.8
        const y = Math.sin(e) * 0.8
        const z = Math.sin(a) * Math.cos(e) * 0.8
        this.spark(this._m.x + x, this._m.y + y, this._m.z + z, t > 16 ? '#d8b0ff' : '#9ff0ff', -x * 4, -y * 4, -z * 4, 0.12, 0.2)
      }
      if (f.breath > 0.3) {
        for (let k = 0; k < 4; k++) {
          const sp = 5 + Math.random() * 3
          this.spark(h.x + Math.sin(h.yaw) * 1.6, h.y + 1.4, h.z + Math.cos(h.yaw) * 1.6, k & 1 ? '#ff6a1a' : '#ffc04a',
            Math.sin(h.yaw) * sp, -1.6 + Math.random() * 1.4, Math.cos(h.yaw) * sp + (Math.random() - 0.5), 0.45, 0.55)
        }
      }
      if (f.clash) {
        this.burst(f.clash.meet.x, f.clash.meet.y, f.clash.meet.z, Math.random() < 0.5 ? '#9ff0ff' : '#ffb050', 3, 5, 0.18)
      }
      f.jets.forEach((j, n) => {
        if (j.burn > 0.5) this.spark(JETS[n]!.x + (Math.random() - 0.5) * 0.4, 1.4 + Math.random(), JETS[n]!.z, '#ffb050', 0, 2.5, 0, 0.16, 0.4)
      })
      // Embers drifting up off the lava channel.
      if (Math.random() < 0.3) this.spark(-9 + Math.random() * 18, 0.05, -6.7, '#ff9a3a', (Math.random() - 0.5) * 0.3, 1.1, 0, 0.13, 1.4)
    }
  }

  dispose(): void {
    this.arena.removeFromParent()
    for (const j of this.junk) j.dispose()
    for (const rig of [this.rival, this.hound]) {
      rig.mesh.geometry.dispose()
      rig.material.dispose()
      rig.glowMaterial.dispose()
    }
  }
}

