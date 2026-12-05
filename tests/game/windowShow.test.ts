// @vitest-environment jsdom
// #221 / #222: the second room's window onto a fight — the Crimson (Flux grown
// up, an arm cannon) against a Steel Hound in an arena with wall-kick towers,
// lifts, flame jets and pillars, on a loop. The player may only watch. Behind
// VITE_APP_FIGHT_SHOW_OFF.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Texture, Vector3 } from 'three'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { mirrorX } from '@/game/world/stages/builder'
import { Cell, CELL } from '@/game/world/levelGen'
import {
  ACTOR, BURNS, BURST_AT, CHARGES, CLASH, FROZEN, GUARD, HITS, IMPACTS, JETS, LIFT_AT, PARRY_AT, REBORN_AT, SHOTS, SHOW_LEN, TOWER,
  liftY, originOf, showAt
} from '@/game/world/showFight'
import { buildSteelHound, HOUND_SCALE, poseSteelHound } from '@/game/models/miniBoss/steelHound'
import { buildRival, newRivalPose, poseRival, rivalParts, RIVAL_HEIGHT } from '@/game/models/rival'
import { arenaParts, PILLARS } from '@/game/models/showArena'
import { WindowShow } from '@/game/sim/stages/windowShow'
import { buildStageFeatures } from '@/game/sim/stageFeatures'
import { hostFor, body } from './climbCheck'
import { coplanarOverlaps } from './coplanar'

// jsdom has no 2D canvas for the shots' glow sprite and the shadows.
vi.mock('@/game/world/textures', async (original) => ({ ...await original<typeof import('@/game/world/textures')>(), glowTexture: () => new Texture() }))

const run = { openSecret: () => {}, secretOpen: () => false, holdCrushers: () => {}, crushersHeld: () => false }
const features = (flag: 'true' | 'false') => {
  vi.stubEnv('VITE_APP_FIGHT_SHOW_OFF', flag)
  const m = generateWakeUpCall(1)
  return { m, feats: buildStageFeatures(hostFor(m, 'scrapyard'), m.terrain!, run) }
}
beforeEach(() => { vi.stubEnv('VITE_APP_FIGHT_SHOW_OFF', 'true') })
afterEach(() => { vi.unstubAllEnvs() })

/** Every 20 ms of one loop. */
const loop = function* () { for (let t = 0; t < SHOW_LEN; t += 0.02) yield t }

describe('the feature flag', () => {
  it('on: a window and its show; off: a plain wall and nothing behind it', () => {
    const fight = (m: ReturnType<typeof generateWakeUpCall>) => (m.terrain!.windows ?? []).filter(w => w.show !== 'boss')
    const on = features('true')
    expect(fight(on.m)).toHaveLength(4)
    expect(on.feats.some(f => f instanceof WindowShow)).toBe(true)
    const off = features('false')
    expect(fight(off.m)).toHaveLength(0)
    expect(off.feats.some(f => f instanceof WindowShow)).toBe(false)
  })
})

describe('the window in the salvage bay', () => {
  // (#Event-Analysis: a new start pad came first, so the salvage bay is room 2 now.)
  it('four cells side by side of the salvage bay north wall, open to the void', () => {
    for (const m of [generateWakeUpCall(1), mirrorX(generateWakeUpCall(1))]) {
      const w = m.terrain!.windows!.filter(q => q.show !== 'boss')
      expect(w).toHaveLength(4)
      for (const q of w) {
        expect(q.room).toBe(2)
        expect(q.side).toBe('n')
        const k = q.j * m.w + q.i
        expect(m.cell[k]).toBe(Cell.Room)
        expect(m.room[k]).toBe(2)
        expect(m.cell[(q.j - 1) * m.w + q.i]).toBe(Cell.Void)
        expect(q.j).toBe(m.rooms[2]!.z0)
      }
      const is = w.map(q => q.i).sort((a, b) => a - b)
      expect(is[3]! - is[0]!).toBe(3)
    }
  })
})

describe('the fight (a pure loop)', () => {
  it('is the same every time round, and every number is finite', () => {
    for (let t = 0.013; t < SHOW_LEN; t += 0.17) {
      const nums: number[] = []
      const walk = (v: unknown): void => {
        if (typeof v === 'number') nums.push(v)
        else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x)
      }
      walk(showAt(t))
      const first = nums.splice(0)
      walk(showAt(t + SHOW_LEN * 3))
      expect(nums.length, `t=${t}`).toBe(first.length)
      for (const [n, v] of first.entries()) {
        expect(Number.isFinite(v), `t=${t}`).toBe(true)
        expect(nums[n]!, `t=${t}`).toBeCloseTo(v, 2)
      }
    }
  })

  it('nothing teleports: both move and turn smoothly, round the loop\'s seam too', () => {
    let prev = showAt(SHOW_LEN - 0.02)
    for (const t of loop()) {
      const f = showAt(t)
      for (const who of ['rival', 'hound'] as const) {
        const a = prev[who]
        const b = f[who]
        if (who === 'hound' && (f.hound.scale < 0.99 || prev.hound.scale < 0.99)) continue
        expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), `${who} jumps at ${t.toFixed(2)}`).toBeLessThan(0.45)
        const turned = Math.abs(Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)))
        expect(turned, `${who} snaps round at ${t.toFixed(2)}`).toBeLessThan(0.75)
      }
      prev = f
    }
  })

  it('never clips: he keeps out of the hound, the towers, the pillars and the burning jets', () => {
    for (const t of loop()) {
      const f = showAt(t)
      const r = f.rival
      const h = f.hound
      const when = t.toFixed(2)
      // The hound is about 3.4 m long and 1.3 wide along its facing, 2.1 high; he is half a metre round, 2.2 high (both a tenth over their build).
      if (h.scale > 0.5) {
        const dx = r.x - h.x
        const dz = r.z - h.z
        const along = Math.abs(dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw))
        const across = Math.abs(dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw))
        const level = r.y < h.y + 2.1 && r.y + 2.2 > h.y
        expect(along < 1.7 + 0.45 && across < 0.65 + 0.45 && level, `into the hound at ${when}`).toBe(false)
      }
      for (const s of [-1, 1]) {
        const inside = Math.abs(r.x - s * TOWER.x) < TOWER.hw + 0.2 && r.z > TOWER.z0 - 0.2 && r.z < TOWER.z1 + 0.2 && r.y < TOWER.top - 0.05
        expect(inside, `into a tower at ${when}`).toBe(false)
      }
      for (const p of PILLARS) expect(Math.hypot(r.x - p.x, r.z - p.z), `into a pillar at ${when}`).toBeGreaterThan(0.75)
      for (const [n, j] of JETS.entries()) {
        if (f.jets[n]!.burn < 0.2) continue
        const scorched = Math.abs(r.x - j.x) < 0.6 && Math.abs(r.z - j.z) < 0.75 && r.y < 1.6
        expect(scorched, `in a flame at ${when}`).toBe(false)
      }
      // On the lift, he stands on its deck.
      if (t > 9.75 && t < 11.9) expect(r.y).toBeCloseTo(liftY(t), 2)
      expect(r.y).toBeGreaterThanOrEqual(-0.001)
      // Under the ceiling, inside the walls.
      expect(r.y).toBeLessThan(2.7)
      expect(Math.abs(r.x)).toBeLessThan(8)
      expect(Math.abs(h.x)).toBeLessThan(8)
    }
  })

  it('neither model pokes into the other or into a tower, tail, muzzle and all', () => {
    const rival = buildRival()
    const hound = buildSteelHound()
    rival.root.scale.setScalar(ACTOR)
    const v = new Vector3()
    const world = (rig: typeof rival, bone: string, x = 0, y = 0, z = 0): Vector3 => rig.bones[bone]!.localToWorld(v.set(x, y, z)).clone()
    const inTower = (p: Vector3): boolean =>
      Math.abs(Math.abs(p.x) - TOWER.x) < TOWER.hw && p.z > TOWER.z0 && p.z < TOWER.z1 && p.y < TOWER.top - 0.12
    for (const t of loop()) {
      const f = showAt(t)
      rival.root.position.set(f.rival.x, f.rival.y, f.rival.z)
      rival.root.rotation.y = f.rival.yaw
      poseRival(rival, f.rival.pose)
      hound.root.position.set(f.hound.x, f.hound.y, f.hound.z)
      hound.root.rotation.y = f.hound.yaw
      hound.root.scale.setScalar(HOUND_SCALE * ACTOR * f.hound.scale)
      poseSteelHound(hound, f.hound.pose)
      rival.root.updateWorldMatrix(true, true)
      hound.root.updateWorldMatrix(true, true)
      const when = t.toFixed(2)
      const his = [world(rival, 'muzzle'), world(rival, 'ward'), world(rival, 'head'), world(rival, 'hips'), world(rival, 'ankleL'), world(rival, 'ankleR')]
      for (const p of his) expect(inTower(p), `he is in a tower at ${when}: part ${his.indexOf(p)} at ${p.toArray().map(n => n.toFixed(2))}`).toBe(false)
      if (f.hound.scale < 0.99) continue
      // The hound's tail to its tip, its snout, its body.
      const its = [world(hound, 'tail1'), world(hound, 'tail2', 0, 0, -0.35), world(hound, 'head', 0, 0, 0.55), world(hound, 'body', 0, 0, -0.7)]
      for (const p of its) expect(inTower(p), `the hound is in a tower at ${when}`).toBe(false)
      // Nothing of his inside the hound's trunk (its body and head, 1.7 m forward, 0.95 back).
      for (const p of his) {
        const dx = p.x - f.hound.x
        const dz = p.z - f.hound.z
        const ahead = dx * Math.sin(f.hound.yaw) + dz * Math.cos(f.hound.yaw)
        const side = Math.abs(dx * Math.cos(f.hound.yaw) - dz * Math.sin(f.hound.yaw))
        const inside = ahead > -0.95 && ahead < 1.9 && side < 0.6 && p.y > f.hound.y && p.y < f.hound.y + 2.0
        expect(inside, `he is in the hound at ${when}`).toBe(false)
      }
    }
  })

  it('he fights like Flux with a cannon: charged shots, buster fire and copied weapons; the hound shoots back', () => {
    const his = new Set(SHOTS.filter(s => s.by === 'rival').map(s => s.kind))
    for (const k of ['buster', 'charged', 'giga', 'ice', 'flame', 'thunder', 'reflect']) expect(his, k).toContain(k)
    expect(SHOTS.filter(s => s.by === 'hound' && s.kind === 'fireball').length).toBeGreaterThanOrEqual(4)
    for (const [n, s] of SHOTS.entries()) {
      expect(showAt(s.t + s.fly * 0.5).shots.some(x => x.id === n), `shot ${n} (${s.kind}) in the air`).toBe(true)
    }
    // Every shot at the hound ends on it.
    for (const i of IMPACTS.filter(x => x.onHound)) {
      const h = showAt(i.t + 0.001).hound
      expect(Math.hypot(i.to.x - h.x, i.to.z - h.z), `${i.kind} at ${i.t.toFixed(2)}`).toBeLessThan(0.7)
    }
    expect(HITS.length).toBeGreaterThanOrEqual(11)
    for (const [a, b] of CHARGES) {
      expect(showAt(b - 0.05).charge).toBeGreaterThan(0.9)
      expect(showAt(a - 0.1).charge).toBe(0)
    }
    // The cannon is up at every shot of his own.
    for (const s of SHOTS) if (s.by === 'rival' && s.kind !== 'reflect') expect(showAt(s.t).rival.pose.aim, `${s.kind} at ${s.t}`).toBeGreaterThan(0.8)
  })

  it('jumps between attacks and fires from the air', () => {
    const own = SHOTS.filter(s => s.by === 'rival' && s.kind !== 'reflect')
    expect(own.filter(s => showAt(s.t).rival.y > 0.35).length).toBeGreaterThanOrEqual(6)
    let flips = 0
    let kicked = false
    for (const t of loop()) {
      const p = showAt(t).rival.pose
      if (p.flip > 3) flips++
      if (p.wall > 0.9) kicked = true
    }
    expect(flips).toBeGreaterThan(0)
    expect(kicked).toBe(true)
  })

  it('the Flame Wave comes out of the cannon, then runs along the floor', () => {
    const n = SHOTS.findIndex(s => s.kind === 'flame')
    const wave = SHOTS[n]!
    const rival = buildRival()
    rival.root.scale.setScalar(ACTOR)
    const at = (time: number) => {
      const f = showAt(time)
      rival.root.position.set(f.rival.x, f.rival.y, f.rival.z)
      rival.root.rotation.y = f.rival.yaw
      poseRival(rival, f.rival.pose)
      rival.root.updateWorldMatrix(true, true)
      return { muzzle: rival.bones.muzzle!.getWorldPosition(new Vector3()), shot: f.shots.find(s => s.id === n)! }
    }
    const first = at(wave.t + 0.001)
    expect(first.muzzle.y).toBeGreaterThan(0.8)
    expect(first.muzzle.distanceTo(new Vector3(first.shot.x, first.shot.y, first.shot.z))).toBeLessThan(0.45)
    const late = at(wave.t + wave.fly * 0.8)
    expect(late.shot.y).toBeLessThan(0.5)
  })

  it('parries a fireball back into the hound with his shield', () => {
    const n = SHOTS.findIndex(s => s.by === 'hound')
    const ball = SHOTS[n]!
    expect(ball.to).toBe('shield')
    expect(ball.t + ball.fly).toBeCloseTo(PARRY_AT, 1)
    expect(showAt(PARRY_AT).guard).toBe(true)
    expect(showAt(PARRY_AT).rival.pose.guard).toBeGreaterThan(0.9)
    expect(GUARD[0]).toBeLessThan(PARRY_AT)
    const back = SHOTS.find(s => s.kind === 'reflect')!
    const from = originOf(back)
    expect(Math.hypot(from.x - IMPACTS[n]!.to.x, from.y - IMPACTS[n]!.to.y, from.z - IMPACTS[n]!.to.z)).toBeLessThan(0.4)
  })

  it('clashes beam against fire, and freezes it with the lance', () => {
    const mid = showAt((CLASH[0] + CLASH[1]) / 2)
    expect(mid.clash).toBeTruthy()
    const { from, to, meet } = mid.clash!
    expect(meet.x).toBeGreaterThan(Math.min(from.x, to.x))
    expect(meet.x).toBeLessThan(Math.max(from.x, to.x))
    expect(showAt(CLASH[1] + 0.05).clash).toBeNull()
    const a = showAt(FROZEN[0] + 0.3)
    const b = showAt(FROZEN[1] - 0.1)
    expect(a.hound.frozen).toBe(1)
    expect(JSON.stringify(a.hound.pose)).toBe(JSON.stringify(b.hound.pose))
  })

  it('every flame jet has its turn', () => {
    for (const [n] of JETS.entries()) expect(BURNS.some(([j]) => j === n)).toBe(true)
    for (const [j, a, b] of BURNS) expect(showAt((a + b) / 2).jets[j]!.burn).toBeGreaterThan(0.9)
  })

  it('walks without sliding, and the hound bursts once and is rebuilt', () => {
    expect(Math.abs(showAt(13.45).rival.pose.phase - showAt(12.75).rival.pose.phase)).toBeGreaterThan(2)
    expect(showAt(8.0).rival.pose.phase).toBeCloseTo(showAt(8.4).rival.pose.phase, 3)
    expect(showAt(BURST_AT - 0.1).hound.scale).toBeCloseTo(1)
    expect(showAt(BURST_AT + 0.3).hound.scale).toBeLessThan(0.01)
    expect(showAt(REBORN_AT + 0.7).hound.scale).toBeCloseTo(1)
    expect(LIFT_AT.high).toBeGreaterThan(LIFT_AT.low)
  })
})

describe('the Crimson (Flux grown up)', () => {
  it('no two of his parts lie in one plane (no z-fighting)', () => {
    const b = rivalParts()
    b.build()
    expect(coplanarOverlaps(b.partGeometries)).toBe(0)
  })

  it('is an adult with an arm cannon on his right and no sword; mane, pack and shield hand on bones of their own', () => {
    const r = buildRival()
    expect(r.height).toBe(RIVAL_HEIGHT)
    expect(RIVAL_HEIGHT).toBeGreaterThan(1.8)
    expect(r.bones.saber).toBeUndefined()
    for (const bone of ['muzzle', 'ward', 'tail0', 'tail3', 'flameL', 'flameR', 'pack', 'kneeL', 'ankleR']) expect(r.bones[bone], bone).toBeTruthy()
    r.root.updateWorldMatrix(true, true)
    // Facing +Z, his right hand is toward −X.
    expect(r.bones.muzzle!.getWorldPosition(new Vector3()).x).toBeLessThan(-0.2)
    const before = r.bones.tail0!.quaternion.clone()
    poseRival(r, { ...newRivalPose(), run: 1, phase: 1, time: 1 })
    expect(r.bones.tail0!.quaternion.equals(before)).toBe(false)
  })

  it('raises the cannon at his target; relaxed, it hangs by his side', () => {
    const r = buildRival()
    const v = new Vector3()
    poseRival(r, { ...newRivalPose(), aim: 1, time: 1 })
    r.root.updateWorldMatrix(true, true)
    r.bones.muzzle!.getWorldPosition(v)
    expect(v.z).toBeGreaterThan(0.7)
    expect(v.y).toBeGreaterThan(1.2)
    expect(v.y).toBeLessThan(1.9)
    poseRival(r, { ...newRivalPose(), time: 1 })
    r.root.updateWorldMatrix(true, true)
    r.bones.muzzle!.getWorldPosition(v)
    expect(v.y).toBeLessThan(1.1)
    expect(Math.abs(v.z)).toBeLessThan(0.5)
  })

  it('stands on the floor, and the pack flames only while he thrusts', () => {
    const r = buildRival()
    poseRival(r, newRivalPose())
    r.root.updateWorldMatrix(true, true)
    expect(r.bones.ankleL!.getWorldPosition(new Vector3()).y).toBeCloseTo(0.12, 1)
    expect(r.bones.flameL!.scale.y).toBeLessThan(0.01)
    poseRival(r, { ...newRivalPose(), thrust: 1, time: 1 })
    expect(r.bones.flameL!.scale.y).toBeGreaterThan(0.5)
  })
})

describe('the arena behind the glass', () => {
  it('has no two faces in one plane', () => {
    expect(coplanarOverlaps(arenaParts().toon)).toBe(0)
  })

  it('runs the fight while Flux is near, outside the grid, and cleans up', () => {
    const { m, feats } = features('true')
    const show = feats.find((f): f is WindowShow => f instanceof WindowShow)!
    const near = body(36, 9, 0, 0)
    for (let t = 0; t < SHOW_LEN * 1.1; t += 0.05) show.update(0.05, t, near, true)
    const far = body(500, 500, 0, 0)
    expect(() => show.update(1 / 60, 3, far, true)).not.toThrow()
    expect(show.bounds.max.z).toBeLessThanOrEqual(m.rooms[1]!.z0 * CELL + 0.01)
    show.dispose()
  })
})
