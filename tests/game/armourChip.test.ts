// @vitest-environment jsdom
// The Drone room's Armour Drone (tutorial only): a quick shot TINKs on its
// plating and only PLATE_CHIP of it gets through, so a drone one perfect
// charged shot downs takes 15–20 taps (2026-12-14; 2.3.1 cracked the plating
// after six TINKs). A charged shot gets through whole, as before.
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/game/world/textures', async (orig) => {
  const { Texture } = await import('three')
  return { ...(await orig<object>()), glowTexture: () => new Texture(), ringTexture: () => new Texture() }
})
import { Scene } from 'three'
import { generateWakeUpCall } from '@/game/world/stages/tutorial'
import { createNav } from '@/game/world/nav'
import { CombatSystem, PLATE_CHIP, type CombatHost } from '@/game/sim/combat'
import { createEnemy } from '@/game/sim/enemies'
import { hudEvents } from '@/game/state/hud'
import type { Enemy, World } from '@/game/sim/world'

/** Buster damage 10 at base stats: a perfect full charge 10 × 4 × 1.5 = 60. */
const BUSTER = 10
const PERFECT = BUSTER * 4 * 1.5

const rig = () => {
  const map = generateWakeUpCall(1)
  const e = createEnemy('heli', 2, 30, 30, 7, { armored: true })
  e.hp = e.maxHp = PERFECT
  const stub = (): void => {}
  const w = {
    scene: new Scene(), map, nav: createNav(map), time: 0, player: { x: 30, z: 36, y: 0 }, enemies: [e],
    fx: { emit: stub, sparks: stub, orbBurst: stub, flash: stub, riseRing: stub },
    stats: { critChance: 0, critMul: 1.5, piercing: false }, hitStop: 0, sfx: stub, shake: stub, onDeflect: stub,
    onEnemyKilled: stub
  } as unknown as World & CombatHost
  const sys = new CombatSystem(w)
  ;(sys as unknown as { killEnemy(e: Enemy): void }).killEnemy = (x: Enemy) => { x.hp = 0; x.state = 'dead' }
  return { e: e as Enemy, sys }
}
const tap = { crit: false, charge: 0, fromX: 30, fromZ: 36, x: 30, y: 1.9, z: 31, color: '#fff' }

describe('an Armour Drone\'s plating', () => {
  it('lets a share of each quick shot through: a one-perfect-charge drone takes 15–20 taps, each with a TINK', () => {
    const { e, sys } = rig()
    hudEvents.length = 0
    let taps = 0
    while (e.state !== 'dead' && taps < 100) { sys.damageEnemy(e, BUSTER, tap); taps++ }
    expect(taps).toBeGreaterThanOrEqual(15)
    expect(taps).toBeLessThanOrEqual(20)
    expect(hudEvents.filter(h => h.t === 'text' && h.key === 'combat.tink').length).toBe(taps)
    expect(PLATE_CHIP).toBeLessThan(0.5)
  })

  it('a perfect charged shot gets through whole and downs it at once', () => {
    const { e, sys } = rig()
    sys.damageEnemy(e, PERFECT, { ...tap, charge: 2, crit: true })
    expect(e.state).toBe('dead')
    expect(e.armored).toBe(true)
  })
})
