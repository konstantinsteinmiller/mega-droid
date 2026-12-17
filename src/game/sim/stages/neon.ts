import { CELL, cellCenter, type NeonBridge, type NeonSwitch, type Terrain } from '../../world/levelGen'
import { BUTTON_Y } from '../../world/stages/builder'
import type { Plat } from '../../world/nav'
import { buildBridge, buildSwitch, NEON_A, NEON_B, NEON_TIME, type BridgeMesh, type SwitchMesh } from '../../models/stageProps/neon'
import type { ClimbBody, ClimbHost } from '../climb'
import type { Shot } from '../world'
import { segNear } from '../secrets'
import { AtlasCue, type StageFeature } from '../stageFeatures'
import { pulseAt, type PulseState } from '../lightPulse'

/**
 * ─── Bridges of light (the Blackout Boulevard, `world/stages/neon.ts`) ───────
 *
 * A `NeonBridge` is a platform (`nav.plats`, like a crumbling slab) that is
 * floor only while lit. A switched bridge is lit while its room's switch
 * says its group (shoot the switch: group 0 ↔ 1). A clock bridge is lit
 * `on` s of every `period`; FLICKER s before it goes dark it stutters (and
 * buzzes), so a player on it knows to move. Dark, a faint outline stays.
 * Which group each room shows rides in the climb's snapshot.
 */

/** A clock bridge flickers this long before it goes dark (s). */
export const FLICKER = 0.7
/** A switch's hit radius (m) over the shot's own. */
const SWITCH_R = 0.45

/** Is clock bridge `b` lit at `time`? (A switched one: see its room.) */
export const clockLit = (b: NeonBridge, time: number): boolean => {
  const period = b.period ?? 4
  const on = b.on ?? period / 2
  const u = ((((time + (b.phase ?? 0)) % period) + period) % period)
  return u < on
}

/** Is clock bridge `b` about to go dark? */
export const clockFlicker = (b: NeonBridge, time: number): boolean => {
  const period = b.period ?? 4
  const on = b.on ?? period / 2
  const u = ((((time + (b.phase ?? 0)) % period) + period) % period)
  return u < on && u >= on - FLICKER
}

interface BridgeRt {
  def: NeonBridge
  plat: Plat
  mesh: BridgeMesh
  lit: boolean
  x: number
  z: number
  /** The power-on wave's progress (1 = done). */
  wave: number
}

/** The power-on wave's run from the emitters to the middle (s). Only a
 *  look: the deck is solid the moment it lights. */
const WAVE_S = 0.3

/** Which way bridge `d` crosses (the axis whose two ends meet roofs at its
 *  height) and which of those ends do (−, +). */
export const bridgeAxis = (d: NeonBridge, t: Terrain, mapW: number): { alongX: boolean; ends: [boolean, boolean] } => {
  const roof = (i: number, j: number): boolean => {
    if (i < 0 || j < 0 || i >= mapW) return false
    const k = j * mapW + i
    if (k >= t.floor.length || t.pit[k]) return false
    return Math.abs(t.floor[k]! - d.y) < 0.6
  }
  const any = (n: number, f: (s: number) => boolean): boolean => { for (let s = 0; s < n; s++) if (f(s)) return true; return false }
  const xm = any(d.d, s => roof(d.i - 1, d.j + s))
  const xp = any(d.d, s => roof(d.i + d.w, d.j + s))
  const zm = any(d.w, s => roof(d.i + s, d.j - 1))
  const zp = any(d.w, s => roof(d.i + s, d.j + d.d))
  const alongX = +xm + +xp >= +zm + +zp
  return alongX ? { alongX, ends: [xm, xp] } : { alongX, ends: [zp, zm] }
}

interface SwitchRt {
  def: NeonSwitch
  mesh: SwitchMesh
  x: number
  y: number
  z: number
  nx: number
  nz: number
  flash: number
}

const SIDE = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] } as const

export class NeonFeature implements StageFeature {
  private readonly host: ClimbHost
  readonly bridges: BridgeRt[] = []
  readonly switches: SwitchRt[] = []
  /** The lit group of each room with a switch. */
  readonly group = new Map<number, 0 | 1>()
  private readonly cues: AtlasCue[] = []
  private readonly t: Terrain
  /** The blackout this frame (null: the stage has none). */
  private pulse: PulseState | null = null
  private wasWarning = false

  constructor(host: ClimbHost, t: Terrain) {
    this.host = host
    this.t = t
    const nav = host.nav
    for (const d of t.neon ?? []) {
      const x0 = d.i * CELL
      const z0 = d.j * CELL
      const plat: Plat = { x0, z0, x1: x0 + d.w * CELL, z1: z0 + d.d * CELL, top: d.y, dx: 0, dz: 0 }
      nav.plats!.push(plat)
      // Built along local X; a bridge across Z is turned a quarter (local +X
      // is then world −Z, so its ends are given +Z first).
      const ax = bridgeAxis(d, t, host.map.w)
      const len = (ax.alongX ? d.w : d.d) * CELL
      const wid = (ax.alongX ? d.d : d.w) * CELL
      const mesh = buildBridge(len, wid, d.group === 1 ? NEON_B : NEON_A, ax.ends)
      const x = x0 + (d.w * CELL) / 2
      const z = z0 + (d.d * CELL) / 2
      mesh.root.position.set(x, d.y, z)
      if (!ax.alongX) mesh.root.rotation.y = Math.PI / 2
      host.propParent(x, z).add(mesh.root)
      this.bridges.push({ def: d, plat, mesh, lit: true, x, z, wave: 1 })
      if (d.group !== undefined && !this.group.has(d.room)) this.group.set(d.room, 0)
    }
    for (const d of t.neonSwitches ?? []) {
      const [sx, sz] = SIDE[d.side]
      const x = cellCenter(d.i) + sx * (CELL / 2 - 0.08)
      const z = cellCenter(d.j) + sz * (CELL / 2 - 0.08)
      const y = t.floor[d.j * host.map.w + d.i]! + BUTTON_Y
      const mesh = buildSwitch()
      mesh.root.position.set(x, y, z)
      mesh.root.rotation.y = Math.atan2(-sx, -sz)
      host.propParent(x, z).add(mesh.root)
      this.switches.push({ def: d, mesh, x, y, z, nx: -sx, nz: -sz, flash: 0 })
      if (!this.group.has(d.room)) this.group.set(d.room, 0)
    }
    const clock = this.bridges.find(b => b.def.group === undefined)
    if (clock) this.cues.push(new AtlasCue(host, 'hint.neon.blink', clock.x, clock.z, clock.def.y, 6))
    const pulseBridge = this.bridges.find(b => b.def.pulse)
    if (pulseBridge) this.cues.push(new AtlasCue(host, 'hint.neon.blackout', pulseBridge.x, pulseBridge.z, pulseBridge.def.y, 7))
    const sw = this.switches[0]
    if (sw) this.cues.push(new AtlasCue(host, 'hint.neon.switch', sw.x, sw.z, sw.y - BUTTON_Y, 6))
    // The wall-kick shaft's foot: the one line that teaches it.
    const kick = t.ladders.find(l => l.kick)
    if (kick) this.cues.push(new AtlasCue(host, 'hint.neon.kick', cellCenter(kick.i), cellCenter(kick.j), kick.y0, 4))
    this.apply(0)
  }

  update(dt: number, time: number, p: ClimbBody, playing: boolean): void {
    for (const s of this.switches) s.flash = Math.max(0, s.flash - dt)
    if (this.t.blackout) this.blackout(time, p)
    this.apply(time, dt)
    for (const c of this.cues) c.update(p, playing)
  }

  shot(s: Shot): boolean {
    for (const w of this.switches) {
      if ((s.px - w.x) * w.nx + (s.pz - w.z) * w.nz < -0.05) continue
      if (!segNear(s.px, s.py, s.pz, s.x, s.y, s.z, w.x, w.y, w.z, SWITCH_R + s.radius)) continue
      const g = this.group.get(w.def.room) ?? 0
      this.group.set(w.def.room, g === 0 ? 1 : 0)
      w.flash = 0.3
      this.host.sfx('uiClick', w.x, w.z)
      this.host.sfx('energy', w.x, w.z)
      return true
    }
    return false
  }

  save(): unknown {
    return { group: [...this.group.entries()], cues: this.cues.map(c => (c.said ? 1 : 0)) }
  }

  restore(s: unknown): void {
    const o = s as { group?: unknown; cues?: unknown } | null
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o.group)) for (const e of o.group) if (Array.isArray(e) && this.group.has(e[0])) this.group.set(e[0], e[1] === 1 ? 1 : 0)
    if (Array.isArray(o.cues)) this.cues.forEach((c, i) => { c.said = (o.cues as unknown[])[i] === 1 })
    this.apply(0)
  }

  /** The stage goes dark on its clock, except in the boss arena (the
   *  Master's fight keeps its lights): the mission dims the scene, and the
   *  warning plays its whine once a cycle. */
  private blackout(time: number, p: ClimbBody): void {
    const st = pulseAt(time, this.t.blackout!)
    this.pulse = st
    const map = this.host.map
    const k = Math.floor(p.z / CELL) * map.w + Math.floor(p.x / CELL)
    const room = map.room[k] ?? -1
    const inArena = room >= 0 && map.rooms[room]?.role === 'boss'
    if (!inArena) this.host.stageDark?.(st.dark01)
    if (st.warning && !this.wasWarning && !inArena) this.host.sfx('relayOut', p.x, p.z)
    this.wasWarning = st.warning
  }

  /** Light and solidity of every bridge, and the switches' rings. */
  private apply(time: number, dt = 0): void {
    NEON_TIME.value = time
    for (const b of this.bridges) {
      const d = b.def
      let lit: boolean
      let flicker = false
      // Lit: the share of the light still to go; dark: how far it has charged.
      let timer = 1
      if (d.group !== undefined) lit = (this.group.get(d.room) ?? 0) === d.group
      else if (d.pulse) {
        // Out with the blackout; it stutters through the warning's dips.
        lit = !(this.pulse?.out ?? false)
        flicker = !!this.pulse?.warning
        const spec = this.t.blackout
        if (spec && this.pulse) {
          const c = this.pulse.u
          const light = spec.period - spec.dark
          timer = c < spec.warn ? (spec.warn - c) / light
            : c < spec.warn + spec.dark ? (c - spec.warn) / spec.dark
            : (spec.period - c + spec.warn) / light
        }
      } else {
        lit = clockLit(d, time)
        flicker = clockFlicker(d, time)
        const period = d.period ?? 4
        const on = d.on ?? period / 2
        const u = ((((time + (d.phase ?? 0)) % period) + period) % period)
        timer = u < on ? (on - u) / on : (u - on) / (period - on)
      }
      if (lit !== b.lit) {
        b.lit = lit
        b.plat.top = lit ? d.y : -1e4
        if (lit) {
          b.wave = 0
          this.host.fx.riseRing(b.x, d.y + 0.05, b.z, d.group === 1 ? NEON_B : NEON_A, 0.8, 10)
        }
      }
      b.wave = Math.min(1, b.wave + dt / WAVE_S)
      const u = b.mesh.u
      u.level.value = lit ? 1 : 0
      u.timer.value = Math.max(0, Math.min(1, timer))
      // The stutter, under three dips a second (no strobe).
      u.glitch.value = flicker ? 0.55 + 0.45 * Math.sin(time * 17) : 0
      u.wave.value = b.wave
      b.mesh.lens.color.set(d.group === 1 ? NEON_B : NEON_A).multiplyScalar(lit ? (flicker && Math.sin(time * 17) > 0 ? 0.5 : 1.3) : 0.3)
      if (flicker && Math.sin(time * 45) > 0.97) this.host.sfx('uiClick', b.x, b.z)
    }
    for (const s of this.switches) {
      const g = this.group.get(s.def.room) ?? 0
      s.mesh.ring.color.set(g === 1 ? NEON_B : NEON_A).multiplyScalar(1 + s.flash * 3)
    }
  }
}
