// Which sculpts a scene waits for (models/bossModels.ts), and that it never
// waits for longer than it must: none where no sculpted boss appears, a cap on
// a slow line, the boss as drawn when the file does not come, and only the
// light file on a weak device.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { bossModelsReady, cameosIn, cameosReady, figuresIn, figuresReady, holoModelsReady, mastersIn, projectionReady } from '@/game/models/bossModels'
import { FIGURE_FACES, FIGURE_SCULPTS, HOLO_SCULPTS, LITE_FIGURES, LITE_SCULPTS, SCULPTS, SMALL_SCULPTS } from '@/game/models/hdFiles'
import { Group, Scene, Vector3, type Mesh } from 'three'
import { GATE_HOLO_H, HOLO_BOB, HOLO_LIFT, PAD_TOP, holoSpot } from '@/game/models/hubHall'
import { GATE_DEPTH, GATE_HALF, HALL_END, POIS } from '@/game/world/hubLayout'
import { VexHologram } from '@/game/fx/vexHologram'
import { buildBossRig, buildHallRig, buildHoloBossRig, hasSmallRig, isHdBoss, poseBoss, useHallRig, useHdRig, useHoloRig, useSmallRig, type BossId } from '@/game/models/bosses'
import { buildMasterHolo } from '@/game/models/hubHolo'
import { figureRig, useFigureRig } from '@/game/models/figureRigs'
import { STEEL_HOUND } from '@/game/sim/miniBoss/steelHound'
import { buildEnemyRig } from '@/game/models/enemies'
import { colorsFor } from '@/game/sim/enemies'
import { SECTORS } from '@/game/data/regions'
import type { Rig } from '@/game/models/kit'
import { setDeviceTier } from '@/game/engine/sceneTier'
import { generateStage, STAGE_LENGTH, type StageSector } from '@/game/world/stages'

const bin = (path: string): ArrayBuffer => {
  const f = readFileSync(path)
  return f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer
}
const answer = (path: string) => ({ ok: true, arrayBuffer: async () => bin(path) }) as Response

afterEach(() => {
  vi.unstubAllGlobals()
  useHdRig('blazeMaster', null)
  setDeviceTier(null)
})

describe('the sculpts a scene waits for', () => {
  it('are its own sector\'s Master, and in the Fortress the two of the echoes', () => {
    expect(mastersIn('blaze')).toEqual(['blazeMaster'])
    expect(mastersIn('scrapyard')).toEqual(['scrapper'])
    expect(mastersIn('fortress').sort()).toEqual(['blazeMaster', 'frostMaster', 'vexMk1'])
    const echoes = [0, 7].flatMap(seed => generateStage('fortress', seed).terrain!.foes.flatMap(f => f.echo ?? []))
    // (His own Shade is drawn by code: nothing to wait for)
    for (const id of echoes.filter(x => x !== 'mirrorShade')) expect(mastersIn('fortress')).toContain(id)
  })

  it('every sculpt has a light version for weak devices', () => {
    expect(Object.keys(LITE_SCULPTS).sort()).toEqual(Object.keys(SCULPTS).sort())
  })

  it('nothing is fetched for a mission without a sculpted boss', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    // (Every sector's boss has one by now)
    await bossModelsReady([])
    await bossModelsReady(['nobody' as BossId])
    expect(f).not.toHaveBeenCalled()
  })

  it('a file that never comes holds nobody up, and one that fails leaves the drawn boss', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 }) as Response))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await bossModelsReady(['blazeMaster'])
    expect(isHdBoss('blazeMaster')).toBe(false)
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    setDeviceTier('weak')
    const t = performance.now()
    await bossModelsReady(['blazeMaster'], 60)
    expect(performance.now() - t).toBeLessThan(1500)
    expect(isHdBoss('blazeMaster')).toBe(false)
  })

  it('he is asked for again after a failure, and stands in once he is here', async () => {
    const f = vi.fn(async () => answer('src/assets/models/blaze-master.bin'))
    vi.stubGlobal('fetch', f)
    setDeviceTier('strong')
    await bossModelsReady(['blazeMaster'])
    expect(f).toHaveBeenCalledWith(SCULPTS.blazeMaster)
    expect(isHdBoss('blazeMaster')).toBe(true)
  })
})

describe('the Crimson, the Steel Hound and Flux', () => {
  afterEach(() => { for (const id of ['crimson', 'steelHound'] as const) useFigureRig(id, null) })

  it('are fetched where they are shown, and nowhere else', () => {
    // Flux, his cannon and the Shade in every mission; his hologram where a lesson may be held
    const flux = ['flux', 'fluxArm', 'shade']
    expect(figuresIn('scrapyard', true, true)).toEqual([...flux, 'fluxHolo', 'crimson', 'steelHound', 'bulwark'])
    expect(figuresIn('scrapyard', true, false)).toEqual([...flux, 'fluxHolo', 'bulwark']) // the duel switched off
    expect(figuresIn('blaze', false, true)).toEqual([...flux, 'steelHound', 'bulwark'])
    expect(figuresIn('cryo', false, true)).toEqual([...flux, 'icebreakerBrute', 'iceGolem', 'bulwark', 'stalker'])
    expect(figuresIn('volt', false, true)).toEqual([...flux, 'arcSpider', 'bulwark'])
    expect(figuresIn('magnet', false, true)).toEqual([...flux, 'lodestoneGolem', 'bulwark'])
    expect(figuresIn('drill', false, true)).toEqual([...flux, 'burrowWyrm', 'bulwark'])
    expect(figuresIn('tide', false, true)).toEqual([...flux, 'pufferMatriarch', 'bulwark'])
    expect(figuresIn('neon', false, true)).toEqual([...flux, 'glitchStalker', 'bulwark', 'stalker'])
    expect(figuresIn('rotor', false, true)).toEqual([...flux, 'sawGyro', 'bulwark', 'stalker'])
    // (The Grand Master Bot at the end of its story only, not on a job there)
    expect(figuresIn('fortress', false, true)).toEqual([...flux, 'sentinelPrototype', 'warden', 'crimson', 'stalker'])
    expect(figuresIn('fortress', false, true, true)).toEqual([...flux, 'fluxHolo', 'sentinelPrototype', 'warden', 'crimson', 'stalker', 'grandMaster'])
    expect(figuresIn('gale', false, true)).toEqual([...flux, 'bulwark'])
    expect(figuresIn('gale', false, true, true)).toEqual([...flux, 'fluxHolo', 'bulwark'])
  })

  it('have a light version each, the Shade a light one only (else it is Flux\'s body), and nobody in review is in the game', () => {
    expect(Object.keys(FIGURE_SCULPTS).sort()).toEqual(['arcSpider', 'bulwark', 'burrowWyrm', 'crimson', 'flux', 'fluxArm', 'fluxArmView', 'glitchStalker', 'grandMaster', 'iceGolem', 'icebreakerBrute', 'lodestoneGolem', 'pufferMatriarch', 'sawGyro', 'sentinelPrototype', 'stalker', 'steelHound', 'warden'])
    expect(Object.keys(LITE_FIGURES).sort()).toEqual(['arcSpider', 'bulwark', 'burrowWyrm', 'crimson', 'flux', 'glitchStalker', 'grandMaster', 'iceGolem', 'icebreakerBrute', 'lodestoneGolem', 'pufferMatriarch', 'sawGyro', 'sentinelPrototype', 'shade', 'stalker', 'steelHound', 'warden'])
    expect(FIGURE_FACES.steelHound).toBeTruthy()
    expect(FIGURE_FACES.icebreakerBrute).toBeTruthy()
    expect(FIGURE_FACES.arcSpider).toBeTruthy()
    expect(FIGURE_FACES.lodestoneGolem).toBeTruthy()
    expect(FIGURE_FACES.burrowWyrm).toBeTruthy()
    expect(FIGURE_FACES.pufferMatriarch).toBeTruthy()
    expect(FIGURE_FACES.glitchStalker).toBeTruthy()
    expect(FIGURE_FACES.sawGyro).toBeTruthy()
    expect(FIGURE_FACES.sentinelPrototype).toBeTruthy()
  })

  it('are drawn in code until their file is here; a weak device gets the light one, another the full one', async () => {
    const tris = (r: Rig) => r.mesh.geometry.index!.count / 3
    expect(figureRig('steelHound')).toBeNull()
    const drawn = tris(STEEL_HOUND.build())
    const f = vi.fn(async (url: string) => answer(`src/assets/models/figures/${url === LITE_FIGURES.steelHound ? 'lite/' : ''}steelHound.bin`))
    vi.stubGlobal('fetch', f)
    setDeviceTier('weak')
    await figuresReady(['steelHound'])
    const light = tris(STEEL_HOUND.build())
    expect(light).toBeLessThan(9000)
    setDeviceTier('strong')
    await figuresReady(['steelHound'])
    const full = tris(STEEL_HOUND.build())
    expect(full).toBeGreaterThan(light * 1.5)
    expect(full).toBeLessThan(drawn)
    await figuresReady(['steelHound'])
    expect(f.mock.calls.map(c => c[0])).toEqual([LITE_FIGURES.steelHound, FIGURE_SCULPTS.steelHound])
  })
})

describe('the Bulwarks', () => {
  afterEach(() => { useFigureRig('bulwark', null) })
  const load = async (tier: 'weak' | 'strong') => {
    setDeviceTier(tier)
    vi.stubGlobal('fetch', vi.fn(async (url: string) => answer(`src/assets/models/figures/${url === LITE_FIGURES.bulwark ? 'lite/' : ''}bulwark.bin`)))
    await figuresReady(['bulwark'])
  }
  const tris = (r: Rig): number => (r.mesh.geometry.index!.count + (r.outline as Mesh).geometry.index!.count) / 3
  const colour = (r: Rig, name: RegExp): number[] => {
    const g = r.mesh.geometry
    const sum = [0, 0, 0]
    let [at, n] = [0, 0]
    for (const [part, t] of r.mesh.userData.parts as Array<[string, number]>) {
      if (name.test(part)) for (let k = at; k < at + t * 3; k++, n++) for (let a = 0; a < 3; a++) sum[a]! += g.attributes.color!.getComponent(g.index!.getX(k), a)
      at += t * 3
    }
    expect(n).toBeGreaterThan(0)
    return sum.map(v => v / n)
  }

  it('are fetched for every stage one stands in, and for no other', () => {
    for (const sector of Object.keys(STAGE_LENGTH) as StageSector[]) {
      const has = [0, 7].some(seed => generateStage(sector, seed).terrain!.foes.some(f => f.kind === 'bulwark'))
      expect(figuresIn(sector, false, true).includes('bulwark'), sector).toBe(has)
    }
  })

  it('are sculpted once the file is here, a weak device\'s from the light one, all of a colour from one geometry', async () => {
    const drawn = tris(buildEnemyRig('bulwark'))
    await load('weak')
    expect(tris(buildEnemyRig('bulwark'))).toBeLessThan(2500)
    await load('strong')
    const [a, b] = [0, 1].map(() => buildEnemyRig('bulwark', colorsFor('bulwark', 'none', false)))
    expect(tris(a!)).toBeGreaterThan(4000)
    expect(tris(a!)).toBeLessThan(drawn)
    expect(a!.mesh.geometry).toBe(b!.mesh.geometry)
  })

  it.each(['weak', 'strong'] as const)('an elite\'s trim is gold, an elemental one wears its element, its shield too (%s device)', async (tier) => {
    await load(tier)
    const of = (element: 'none' | 'ice', elite = false) => buildEnemyRig('bulwark', colorsFor('bulwark', element, elite))
    const [plain, elite, ice] = [of('none'), of('none', true), of('ice')]
    expect(colour(elite, /^accent/)[1]).toBeGreaterThan(colour(plain, /^accent/)[1]! * 1.3)
    for (const p of [/^main/, /^deep/, /^metal/, /^pane/, /^eye/]) expect(colour(elite, p)).toEqual(colour(plain, p))
    for (const p of [/^main/, /^deep/, /^pane/]) {
      const [from, to] = [colour(plain, p), colour(ice, p)] as [number[], number[]]
      expect(from[0]).toBeGreaterThan(from[2]! * 2)
      expect(to[2]).toBeGreaterThan(from[2]! * 2)
      expect(to[2]).toBeGreaterThanOrEqual(to[0]! * 0.95)
    }
    expect(colour(ice, /^metal/)).toEqual(colour(plain, /^metal/))
  })
})

describe('the Glow Stalkers and the Grand Master Bot', () => {
  afterEach(() => { for (const id of ['stalker', 'grandMaster'] as const) useFigureRig(id, null) })
  const load = async (tier: 'weak' | 'strong', id: 'stalker' | 'grandMaster') => {
    setDeviceTier(tier)
    vi.stubGlobal('fetch', vi.fn(async (url: string) => answer(`src/assets/models/figures/${url === LITE_FIGURES[id] ? 'lite/' : ''}${id}.bin`)))
    await figuresReady([id])
  }
  const tris = (r: Rig): number => (r.mesh.geometry.index!.count + (r.outline as Mesh).geometry.index!.count) / 3
  const of = (element: 'none' | 'ice', elite = false) => buildEnemyRig('stalker', colorsFor('stalker', element, elite))

  it('the Stalkers are fetched for every sector one can stand in, and for no other', () => {
    for (const s of SECTORS) {
      const stage = s.id in STAGE_LENGTH && [0, 7].some(seed => generateStage(s.id as StageSector, seed).terrain!.foes.some(f => f.kind === 'stalker'))
      const rolled = s.encounters.kinds.some(([k]) => k === 'stalker')
      expect(figuresIn(s.id, false, true).includes('stalker'), s.id).toBe(stage || rolled)
    }
    expect(figuresIn('scrapyard', true, true)).not.toContain('stalker')
  })

  it('a Stalker is sculpted once the file is here, light on a weak device, all of a colour from one geometry', async () => {
    const drawn = tris(of('none'))
    await load('weak', 'stalker')
    expect(tris(of('none'))).toBeLessThan(2600)
    await load('strong', 'stalker')
    expect(tris(of('none'))).toBeGreaterThan(4000)
    expect(tris(of('none'))).toBeLessThan(drawn)
    expect(of('none').mesh.geometry).toBe(of('none').mesh.geometry)
    // (An elite's and an elemental one's are other colours of the same shape)
    const col = (r: Rig) => [...r.mesh.geometry.attributes.color!.array.slice(0, 1e5)].join()
    const plain = of('none')
    for (const other of [of('none', true), of('ice')]) {
      expect(tris(other)).toBe(tris(plain))
      expect(col(other)).not.toBe(col(plain))
    }
  })

  it('the giant\'s skeleton is a new one for every fight, a weak device\'s from the light file', async () => {
    expect(figureRig('grandMaster')).toBeNull()
    await load('weak', 'grandMaster')
    expect(tris(figureRig('grandMaster')!)).toBeLessThan(15000)
    await load('strong', 'grandMaster')
    const [a, b] = [figureRig('grandMaster')!, figureRig('grandMaster')!]
    expect(tris(a)).toBeGreaterThan(30000)
    expect(tris(a)).toBeLessThan(40000)
    expect(a.mesh.geometry).toBe(b.mesh.geometry)
    expect(a.bones.giant).toBeTruthy()
    expect(a.bones.giant).not.toBe(b.bones.giant)
  })
})

describe('the Fortress\'s Wardens', () => {
  afterEach(() => { useFigureRig('warden', null) })
  const load = async (tier: 'weak' | 'strong') => {
    setDeviceTier(tier)
    vi.stubGlobal('fetch', vi.fn(async (url: string) => answer(`src/assets/models/figures/${url === LITE_FIGURES.warden ? 'lite/' : ''}warden.bin`)))
    await figuresReady(['warden'])
  }
  const tris = (r: Rig): number => (r.mesh.geometry.index!.count + (r.outline as Mesh).geometry.index!.count) / 3
  /** The mean colour of a piece. */
  const colour = (r: Rig, name: RegExp): [number, number, number] => {
    const g = r.mesh.geometry
    const sum: [number, number, number] = [0, 0, 0]
    let [at, n] = [0, 0]
    for (const [part, t] of r.mesh.userData.parts as Array<[string, number]>) {
      if (name.test(part)) for (let k = at; k < at + t * 3; k++, n++) for (let a = 0; a < 3; a++) sum[a]! += g.attributes.color!.getComponent(g.index!.getX(k), a)
      at += t * 3
    }
    expect(n).toBeGreaterThan(0)
    return sum.map(v => v / n) as [number, number, number]
  }

  it('are sculpted once the file is here, a weak device\'s from the light one, all of a colour from one geometry', async () => {
    const drawn = tris(buildEnemyRig('warden'))
    await load('weak')
    expect(tris(buildEnemyRig('warden'))).toBeLessThan(2500)
    await load('strong')
    const [a, b] = [0, 1].map(() => buildEnemyRig('warden', colorsFor('warden', 'none', false)))
    expect(tris(a!)).toBeGreaterThan(3500)
    expect(tris(a!)).toBeLessThan(drawn)
    expect(a!.mesh.geometry).toBe(b!.mesh.geometry)
  })

  it.each(['weak', 'strong'] as const)('an elite\'s core is gold, an elemental one wears its element (%s device)', async (tier) => {
    await load(tier)
    const of = (o: { elite?: boolean; element?: 'ice' }) => buildEnemyRig('warden', colorsFor('warden', o.element ?? 'none', !!o.elite))
    const [plain, elite, ice] = [of({}), of({ elite: true }), of({ element: 'ice' })]
    const [red, gold, white] = [plain, elite, ice].map(r => colour(r, /^core/)) as [[number, number, number], [number, number, number], [number, number, number]]
    expect(red[0]).toBeGreaterThan(red[1] * 2)
    expect(gold[1]).toBeGreaterThan(gold[0] * 0.5)
    expect(gold[2]).toBeLessThan(gold[1] * 0.75)
    expect(white[2]).toBeGreaterThan(white[0] * 0.9)
    // Its eyes and its black stay an elite's
    for (const p of [/^eye/, /^dome/, /^thigh/, /^barrel/]) expect(colour(elite, p)).toEqual(colour(plain, p))
    // Ice-blue armour, steel as it was
    const [from, to] = [colour(plain, /^dome/), colour(ice, /^dome/)]
    expect(to[2]).toBeGreaterThan(from[2] * 2)
    expect(to[2]).toBeGreaterThan(to[0] * 1.5)
    expect(colour(ice, /^barrel/)).toEqual(colour(plain, /^barrel/))
  })
})

describe('Dr. Vex as a hologram', () => {
  afterEach(() => { useHoloRig('vexMk1', null) })
  const light = async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer('src/assets/models/lite/vex-mk1.bin')))
    await projectionReady()
  }

  it('hangs over the gate\'s pad clear of the floor and of every wall, drawn or sculpted, without the damage of his second phase', async () => {
    const poi = POIS.find(p => p.kind === 'gate')!
    const [x, z] = holoSpot(poi)
    for (const sculpted of [false, true]) {
      if (sculpted) await light()
      const h = buildMasterHolo('vexMk1', '#ff2d3f', GATE_HOLO_H)
      h.root.updateMatrixWorld(true)
      const v = new Vector3()
      let [low, out] = [Infinity, 0]
      for (const m of h.root.children as Mesh[]) for (let i = 0; i < m.geometry.attributes.position!.count; i++) {
        v.fromBufferAttribute(m.geometry.attributes.position!, i).applyMatrix4(m.matrixWorld)
        low = Math.min(low, v.y)
        out = Math.max(out, Math.hypot(v.x, v.z))
      }
      expect(HOLO_LIFT - HOLO_BOB + low).toBeGreaterThan(PAD_TOP + 0.1)
      // (He turns: his widest point can face any wall)
      expect(z + out).toBeLessThan(HALL_END + GATE_DEPTH)
      expect(Math.abs(x) + out).toBeLessThan(GATE_HALF)
      const rig = buildHallRig('vexMk1')
      poseBoss(rig, 'vexMk1', 0.3, 'idle', 0)
      expect(rig.bones.crack!.scale.x).toBeLessThan(0.01)
    }
  })

  it('under his ship is the light sculpt once it is here, else the pod drawn in code', async () => {
    const tris = () => {
      const h = new VexHologram(new Scene())
      const n = (h as unknown as { rig: Rig }).rig.mesh.geometry.index!.count / 3
      h.step(0.1, new Group(), 1, 0, 0, 10)
      h.dispose()
      return n
    }
    setDeviceTier('strong')
    expect(tris()).toBeGreaterThan(30000)
    await light()
    expect(tris()).toBeLessThan(10500)
    // (Built again after the first was thrown away)
    expect(tris()).toBeLessThan(10500)
  })
})

describe('the Scrapper\'s two little clones', () => {
  it('come with him where he fights, and only there', async () => {
    const f = vi.fn(async (url: string) => answer(url.includes('small') ? 'src/assets/models/small/scrapper.bin' : 'src/assets/models/scrapper.bin'))
    vi.stubGlobal('fetch', f)
    setDeviceTier('strong')
    await bossModelsReady(['scrapper'])
    expect(f.mock.calls.map(c => c[0])).toEqual([SCULPTS.scrapper])
    expect(hasSmallRig('scrapper')).toBe(false)
    await bossModelsReady(['scrapper'], 8000, true)
    expect(f).toHaveBeenLastCalledWith(SMALL_SCULPTS.scrapper)
    const count = (r: Rig): number => r.mesh.geometry.index!.count / 3 + (r.outline as Mesh).geometry.index!.count / 3
    expect(count(buildEnemyRig('scrapling'))).toBeLessThan(4500)
    useSmallRig('scrapper', null)
    useHdRig('scrapper', null)
    // Without the file: as drawn
    expect(count(buildEnemyRig('scrapling'))).toBeGreaterThan(4500)
  })
})

describe('the Lab hall', () => {
  it('shows its holograms by their own light figures, one draw each, on a strong device too (owner, 2026-12-27)', async () => {
    setDeviceTier('strong')
    const f = vi.fn(async (url: string) => answer(url.replace(/^\//, '').replace(/\?.*$/, '')))
    vi.stubGlobal('fetch', f)
    await holoModelsReady()
    const ten = Object.keys(HOLO_SCULPTS) as BossId[]
    expect(ten.length).toBeGreaterThanOrEqual(10)
    // (Not one full file; one fetched before is not fetched again)
    expect(f.mock.calls.length).toBeGreaterThan(0)
    for (const [url] of f.mock.calls) expect(ten.map(id => HOLO_SCULPTS[id])).toContain(url)
    for (const id of ten) {
      const parts = buildMasterHolo(id, '#ffffff', 1).root.children as Mesh[]
      // (Dr. Vex's cockpit is see-through: a second one)
      expect(parts.length, id).toBeLessThanOrEqual(id === 'vexMk1' ? 2 : 1)
      expect(parts.reduce((n, m) => n + m.geometry.index!.count / 3, 0), id).toBeLessThan(4000)
      // (…and it changes nothing for the fight)
      expect(isHdBoss(id), id).toBe(false)
      useHallRig(id, null)
    }
  })
})

describe('a Master caught at work in his level', () => {
  it('is his light sculpt on a strong device too; the fight keeps the full one (owner, 2026-12-26)', async () => {
    setDeviceTier('strong')
    vi.stubGlobal('fetch', vi.fn(async (url: string) => answer(url.replace(/^\//, '').replace(/\?.*$/, ''))))
    for (const [sector, tutorial, id] of [['scrapyard', true, 'scrapper'], ['cryo', false, 'frostMaster']] as const) {
      expect(cameosIn(sector, tutorial)).toEqual([id])
      await cameosReady(sector, tutorial)
      await bossModelsReady([id])
      const tris = (r: Rig): number => r.mesh.geometry.index!.count / 3
      expect(tris(buildHoloBossRig(id)), id).toBeLessThan(10500)
      expect(tris(buildBossRig(id)), id).toBeGreaterThan(tris(buildHoloBossRig(id)) * 1.8)
      useHoloRig(id, null)
      useHdRig(id, null)
    }
    // (His light file never comes in this file: a test above hangs it for good)
    expect(cameosIn('blaze', false)).toEqual(['blazeMaster'])
    // Nobody is at work in the others, nor in the Scrapyard's later missions
    expect(cameosIn('volt', false)).toEqual([])
    expect(cameosIn('scrapyard', false)).toEqual([])
  })
})

describe('a weak device', () => {
  it('downloads the light version and never the full one', async () => {
    vi.resetModules()
    const f = vi.fn(async () => answer('src/assets/models/lite/blaze-master.bin'))
    vi.stubGlobal('fetch', f)
    const tier = await import('@/game/engine/sceneTier')
    tier.setDeviceTier('weak')
    const m = await import('@/game/models/bossModels')
    await m.bossModelsReady(['blazeMaster'])
    expect(f.mock.calls.map(c => (c as unknown[])[0])).toEqual([LITE_SCULPTS.blazeMaster])
  })
})
