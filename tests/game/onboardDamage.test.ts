// @vitest-environment jsdom
// #Event-Analysis: the onboarding damage curve, in one place.
import { describe, expect, it } from 'vitest'
import { onboardDamage, TUTORIAL_ENEMY_DAMAGE } from '@/game/sim/mission'

describe('the onboarding curve', () => {
  it('softens the tutorial machines (not its boss), and Blaze for a level 1–2 Flux only', () => {
    expect(onboardDamage({ tutorial: true, sector: 'scrapyard', boss: false, level: 1 })).toBe(TUTORIAL_ENEMY_DAMAGE)
    expect(onboardDamage({ tutorial: true, sector: 'scrapyard', boss: true, level: 1 })).toBe(1)
    expect(onboardDamage({ tutorial: false, sector: 'blaze', boss: false, level: 2 })).toBeLessThan(1)
    expect(onboardDamage({ tutorial: false, sector: 'blaze', boss: false, level: 3 })).toBe(1)
    expect(onboardDamage({ tutorial: false, sector: 'blaze', boss: true, level: 1 })).toBe(1)
    expect(onboardDamage({ tutorial: false, sector: 'cryo', boss: false, level: 1 })).toBe(1)
  })

  it('the Scrapper deals 30 % less on a touch device, wherever it is fought; elsewhere and on a desktop, full', () => {
    expect(onboardDamage({ tutorial: true, sector: 'scrapyard', boss: true, level: 1, bossId: 'scrapper', touch: true })).toBeCloseTo(0.7)
    expect(onboardDamage({ tutorial: false, sector: 'fortress', boss: true, level: 20, bossId: 'scrapper', touch: true })).toBeCloseTo(0.7)
    expect(onboardDamage({ tutorial: true, sector: 'scrapyard', boss: true, level: 1, bossId: 'scrapper', touch: false })).toBe(1)
    expect(onboardDamage({ tutorial: false, sector: 'blaze', boss: true, level: 1, bossId: 'blazeMaster', touch: true })).toBe(1)
  })
})
