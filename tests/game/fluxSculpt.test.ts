// @vitest-environment jsdom
// Flux's sculpt in the game (`fluxPaint.ts`): every slot takes its kit's
// colour and nothing else does, his eyes never change, plain pearl stays as
// painted; the Shade out of him has the drawn one's bones, no cannon, a saber
// where the drawn one's is, and on a weak device at most 5k triangles.
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Color, Vector3, type BufferGeometry, type Object3D } from 'three'
import { buildSculptedRig, parseSculpt } from '@/game/models/sculpted'
import { paintArm, paintSlots, shadeFrom } from '@/game/models/fluxPaint'
import { DEFAULT_HERO_COLORS, HERO_LITE_TRIS, VEX_VISOR, FLUX_HEAD, buildHero, buildViewmodel, type HeroBuildOpts } from '@/game/models/hero'
import { useFluxSculpt } from '@/game/models/figureRigs'
import { SHADE_BLADE, buildShade, poseShade, type ShadeAct } from '@/game/models/newFoes'
import { BASE_COLORS } from '@/game/models/enemies'
import { newMotion } from '@/game/models/motion'
import { coplanarPairs } from './coplanar'

const read = (file: string) => {
  const f = readFileSync(`src/assets/models/figures/${file}`)
  return parseSculpt(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer)
}
const KIT = { main: '#2f8a4a', accent: '#c02020', buster: '#5030a0', core: '#40e0ff', visor: VEX_VISOR }
const trisOf = (root: Object3D): number => {
  let n = 0
  root.traverse((o) => { const g = (o as unknown as { geometry?: BufferGeometry }).geometry; if (g) n += (g.index?.count ?? 0) / 3 })
  return n
}
/** Each piece's mean colour. */
const means = (g: BufferGeometry, parts: ReadonlyArray<[string, number]>): Record<string, Color> => {
  const out: Record<string, Color> = {}
  let at = 0
  for (const [name, tris] of parts) {
    const c = new Color(0, 0, 0)
    for (let k = at; k < at + tris * 3; k++) {
      const i = g.index!.getX(k)
      c.r += g.attributes.color!.getX(i); c.g += g.attributes.color!.getY(i); c.b += g.attributes.color!.getZ(i)
    }
    out[name] = c.multiplyScalar(1 / (tris * 3))
    at += tris * 3
  }
  return out
}
const hueOff = (a: Color, hex: string): number => {
  const h = (c: Color) => c.getHSL({ h: 0, s: 0, l: 0 }).h
  const d = Math.abs(h(a) - h(new Color(hex)))
  return Math.min(d, 1 - d)
}

describe.each(['flux.bin', 'lite/flux.bin', 'fluxArm.bin'])('the colour slots of %s', (file) => {
  const d = read(file)
  it('take the kit, each its own, and leave the rest', () => {
    const was = means(d.body, d.parts)
    const now = means(paintSlots(d, KIT), d.parts)
    const seen = new Set<string>()
    for (const [name] of d.parts) {
      const slot = name.includes(':') ? name.split(':')[0]! : ''
      seen.add(slot)
      if (slot === 'visor') expect(now[name]!.r, name).toBeGreaterThan(3 * now[name]!.g)
      else if (slot) expect(hueOff(now[name]!, KIT[slot as 'main']), name).toBeLessThan(0.04)
      else expect(now[name]!.toArray(), name).toEqual(was[name]!.toArray())
    }
    expect([...seen].sort()).toEqual(file === 'fluxArm.bin' ? ['', 'buster', 'core'] : ['', 'accent', 'buster', 'core', 'main', 'visor'])
  })
  it('stay as painted for plain pearl', () => {
    expect(paintSlots(d, DEFAULT_HERO_COLORS).attributes.color!.array).toEqual(d.body.attributes.color!.array)
  })
})

it('the visor repainted in its own colours comes out as the file has it', () => {
  const d = read('flux.bin')
  const was = means(d.body, d.parts)['visor:band']!
  const now = means(paintSlots(d, { ...DEFAULT_HERO_COLORS, visor: FLUX_HEAD.visor }), d.parts)['visor:band']!
  for (const k of ['r', 'g', 'b'] as const) expect(now[k]).toBeCloseTo(was[k], 2)
})

describe('the first-person cannon', () => {
  it('stands where the drawn one does and changes colour in place', () => {
    const box = (vm: ReturnType<typeof buildViewmodel>) => { const g = (vm.root.children[0] as unknown as { geometry: BufferGeometry }).geometry; g.computeBoundingBox(); return g.boundingBox! }
    const drawn = box(buildViewmodel())
    const d = read('fluxArm.bin')
    useFluxSculpt('fluxArm', c => paintArm(d, c))
    try {
      const vm = buildViewmodel()
      const now = box(vm)
      expect(now.min.distanceTo(drawn.min)).toBeLessThan(0.012)
      expect(now.max.distanceTo(drawn.max)).toBeLessThan(0.012)
      const g = () => (vm.root.children[0] as unknown as { geometry: BufferGeometry }).geometry.attributes.color!.array
      const before = g()
      vm.setColors({ ...DEFAULT_HERO_COLORS, buster: '#ff0000' })
      expect(g()).not.toEqual(before)
    } finally { useFluxSculpt('fluxArm', null) }
  })
  it('has a play view of under 1,000 triangles with its ink, as big as the whole one from behind', () => {
    const whole = read('fluxArm.bin')
    const d = read('fluxArmView.bin')
    const n = (g: BufferGeometry) => g.index!.count / 3
    expect(n(d.body) + n(d.hull)).toBeLessThan(1000)
    for (const g of [whole.body, d.body]) g.computeBoundingBox()
    // (Its far end faces away: cut)
    for (const k of ['x', 'y'] as const) expect(d.body.boundingBox!.max[k], k).toBeCloseTo(whole.body.boundingBox!.max[k], 1)
    useFluxSculpt('fluxArm', c => paintArm(whole, c))
    useFluxSculpt('fluxArmView', c => paintArm(d, c))
    try {
      const first = (vm: ReturnType<typeof buildViewmodel>) => (vm.root.children[0] as unknown as { geometry: BufferGeometry }).geometry
      const vm = buildViewmodel(DEFAULT_HERO_COLORS, true)
      expect(n(first(vm))).toBeLessThan(n(first(buildViewmodel())) / 3)
      vm.setColors({ ...DEFAULT_HERO_COLORS, buster: '#ff0000' })
      expect(n(first(vm))).toBe(n(paintArm(d, DEFAULT_HERO_COLORS).toon))
    } finally { useFluxSculpt('fluxArm', null); useFluxSculpt('fluxArmView', null) }
  })
  it.each(['fluxArm.bin', 'fluxArmView.bin'])('has no two surfaces in one plane (%s)', (file) => {
    const d = read(file)
    let o = 0
    const parts = d.parts.map(([, n]) => { const g = d.body.clone(); g.clearGroups(); g.setIndex([...d.body.index!.array.slice(o, o += n * 3)]); return g })
    expect(coplanarPairs(parts, 0.001).map(q => `${d.parts[q.a]![0]} / ${d.parts[q.b]![0]}`)).toEqual([])
  })
})

describe.each([['flux.bin', 20000], ['lite/flux.bin', 9000], ['lite/shade.bin', HERO_LITE_TRIS]] as const)('the Shade out of %s', (file, max) => {
  const d = read(file)
  const make = () => {
    useFluxSculpt('shade', (c, o) => buildSculptedRig(shadeFrom(d, c, o)))
    try { return buildShade(BASE_COLORS.shade) } finally { useFluxSculpt('shade', null) }
  }
  it(`has at most ${max} triangles, his bones, and both arms`, () => {
    const now = make()
    const was = buildHero(DEFAULT_HERO_COLORS, { saber: { blade: SHADE_BLADE, hilt: '#9aa3b8' } } as HeroBuildOpts)
    expect(trisOf(now.root)).toBeLessThanOrEqual(max)
    for (const r of [now, was]) r.root.updateMatrixWorld(true)
    for (const k in was.bones) expect(now.bones[k]!.getWorldPosition(new Vector3()).distanceTo(was.bones[k]!.getWorldPosition(new Vector3())), k).toBeLessThan(1e-3)
    const skin = now.mesh.geometry.attributes.skinIndex!
    const names = now.mesh.skeleton.bones.map(b => b.name)
    const n: Record<string, number> = {}
    for (let i = 0; i < skin.count; i++) n[names[skin.getX(i)]!] = (n[names[skin.getX(i)]!] ?? 0) + 1
    expect(n.shoulderR).toBe(n.shoulderL)
    expect(n.elbowR).toBeGreaterThan(n.elbowL!)
  })
  it('holds the saber where the drawn one does, in every act', () => {
    const now = make()
    const was = buildShade(BASE_COLORS.shade, false)
    const blade = new Color(SHADE_BLADE)
    const mid = (r: typeof now): Vector3 => {
      r.root.updateMatrixWorld(true)
      r.mesh.skeleton.update()
      const c = r.mesh.geometry.attributes.color!
      const v = new Vector3()
      const sum = new Vector3()
      let n = 0
      for (let i = 0; i < c.count; i++) {
        if (Math.abs(c.getX(i) - blade.r) + Math.abs(c.getY(i) - blade.g) + Math.abs(c.getZ(i) - blade.b) > 0.02) continue
        sum.add(r.mesh.getVertexPosition(i, v).applyMatrix4(r.mesh.matrixWorld))
        n++
      }
      expect(n).toBeGreaterThan(20)
      return sum.multiplyScalar(1 / n)
    }
    for (const act of ['idle', 'crouch', 'air', 'strike', 'windup', 'slash', 'recover'] as ShadeAct[]) {
      for (const r of [now, was]) poseShade(r, act, 0.6, 0, 1, 1.2, Object.assign(newMotion(1), { walk: 0 }))
      expect(mid(now).distanceTo(mid(was)), act).toBeLessThan(0.12)
    }
  })
})
it('every file is there', () => { for (const f of ['flux', 'fluxArm', 'fluxArmView', 'lite/flux', 'lite/shade']) expect(existsSync(`src/assets/models/figures/${f}.bin`)).toBe(true) })
