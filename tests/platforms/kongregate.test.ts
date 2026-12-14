// @vitest-environment jsdom
// Kongregate build: the portal rules this integration rests on.
//
//   • No in-game ads (Kongregate forbids third-party ad systems and sells the
//     ads around the frame), so the build resolves to the Noop provider.
//   • Local save, because Kongregate has no web cloud-save API.
//   • No CSP meta tag (vite.config.ts `skipCspMeta`): the gate in
//     tools/kongregate/pack.mjs proves no foreign portal host ships.
//   • Stats are non-negative integers, a cheated save sends none, and the
//     API is driven exactly as the docs show (loadAPI → getAPI → stats.submit,
//     resubmitted on load and on an in-page sign-in).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveCapabilities, type PlatformFlags } from '@/platforms/capabilities'

const allOff: PlatformFlags = {
  isCrazyWeb: false,
  isWaveDash: false,
  isItch: false,
  isGlitch: false,
  isGameDistribution: false,
  isPlaygama: false,
  isGamepix: false,
  isGameMonetize: false,
  isYandex: false,
  isPoki: false,
  isKongregate: false
}

const ENVS = ['VITE_APP_CRAZY_WEB', 'VITE_APP_GAME_DISTRIBUTION', 'VITE_APP_GAME_MONETIZE', 'VITE_APP_YANDEX', 'VITE_APP_POKI', 'VITE_APP_PLAYGAMA', 'VITE_APP_GAMEPIX', 'VITE_APP_GLITCH', 'VITE_APP_NATIVE', 'VITE_APP_KONGREGATE'] as const

describe('Kongregate build', () => {
  beforeEach(() => { for (const k of ENVS) vi.stubEnv(k, '') })
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules() })

  it('shows no in-game ads (Noop provider)', async () => {
    vi.stubEnv('VITE_APP_KONGREGATE', 'true')
    vi.resetModules()
    const { resolveAdProvider } = await import('@/platforms/resolveAdProvider')
    const provider = resolveAdProvider({ flags: { ...allOff, isKongregate: true }, showMediatorAds: false, isNative: false })
    expect(provider.name).toBe('noop')
    expect(provider.isRewardedReady.value).toBe(false)
  })

  it('saves locally', async () => {
    vi.stubEnv('VITE_APP_KONGREGATE', 'true')
    vi.resetModules()
    const { resolveSaveStrategy } = await import('@/platforms/resolveSaveStrategy')
    const strategy = await resolveSaveStrategy({ ...allOff, isKongregate: true })
    expect(strategy.name).toBe('localStorage')
  })

  it('renders on any host (no URL gate), and counts as a platform build', () => {
    const caps = resolveCapabilities({ flags: { ...allOff, isKongregate: true }, hostname: 'game123.konggames.com', glitchLicenseStatus: 'ok' })
    expect(caps.allowedToShowOnKongregate).toBe(true)
    expect(caps.isNotPlatformBuild).toBe(false)
  })

})

describe('kongregateStatsFrom', () => {
  it('maps the save blob to integer Max stats', async () => {
    const { kongregateStatsFrom } = await import('@/utils/kongregatePlugin')
    expect(kongregateStatsFrom({
      ma_level: 12.7,
      ma_story: 3,
      ma_quests_done: 41,
      ma_stats: { kills: 950 },
      ma_world: { seen: ['intro'], ngPlus: 0 }
    })).toEqual({
      initialized: 1,
      HeroLevel: 12,
      SectorsCleared: 3,
      MissionsCompleted: 41,
      EnemiesDestroyed: 950,
      GameComplete: 0
    })
  })

  it('marks the game complete after the ending or in New Game+', async () => {
    const { kongregateStatsFrom } = await import('@/utils/kongregatePlugin')
    expect(kongregateStatsFrom({ ma_world: { seen: ['ending'] } })?.GameComplete).toBe(1)
    expect(kongregateStatsFrom({ ma_world: { seen: [], ngPlus: 2 } })?.GameComplete).toBe(1)
  })

  it('never sends negatives or garbage, and nothing for a cheated save', async () => {
    const { kongregateStatsFrom } = await import('@/utils/kongregatePlugin')
    const s = kongregateStatsFrom({ ma_level: -4, ma_story: 'x', ma_stats: { kills: NaN } })!
    expect(s.HeroLevel).toBe(0)
    expect(s.SectorsCleared).toBe(0)
    expect(s.EnemiesDestroyed).toBe(0)
    expect(kongregateStatsFrom({ ma_level: 50, ma_tutorial: { cheated: true } })).toBeNull()
  })
})

describe('kongregatePlugin', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_APP_KONGREGATE', 'true')
    vi.resetModules()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    delete (window as any).kongregateAPI
    delete (window as any).kongregate
    document.getElementById('kongregate-api')?.remove()
  })

  const fakeKong = (guest = false) => {
    const submits: Array<[string, number]> = []
    let onLogin: (() => void) | null = null
    let isGuest = guest
    const api = {
      services: {
        isGuest: () => isGuest,
        getUsername: () => (isGuest ? 'Guest' : 'flux_fan'),
        getUserId: () => (isGuest ? 0 : 42),
        addEventListener: (_t: string, cb: () => void) => { onLogin = cb },
        showRegistrationBox: vi.fn()
      },
      stats: { submit: (n: string, v: number) => { submits.push([n, v]) } }
    }
    ;(window as any).kongregateAPI = { loadAPI: (cb: () => void) => cb(), getAPI: () => api }
    return { api, submits, signIn: () => { isGuest = false; onLogin?.() } }
  }

  it('connects, exposes window.kongregate and resubmits every stat on load', async () => {
    const { setStates } = await import('@/use/useGameState')
    setStates({ ma_level: 7, ma_story: 1, ma_quests_done: 5, ma_stats: { kills: 120 } })
    const k = fakeKong()
    const { kongregatePlugin, isKongregateReady, kongregateUsername } = await import('@/utils/kongregatePlugin')
    await kongregatePlugin()
    expect(isKongregateReady.value).toBe(true)
    expect((window as any).kongregate).toBe(k.api)
    expect(kongregateUsername.value).toBe('flux_fan')
    expect(k.submits).toEqual(expect.arrayContaining([
      ['initialized', 1], ['HeroLevel', 7], ['SectorsCleared', 1], ['MissionsCompleted', 5], ['EnemiesDestroyed', 120]
    ]))
    // Zero stats are not sent.
    expect(k.submits.find(([n]) => n === 'GameComplete')).toBeUndefined()
  })

  it('sends only what changed, and everything again on an in-page sign-in', async () => {
    const { setStates } = await import('@/use/useGameState')
    setStates({ ma_level: 3, ma_story: 0, ma_quests_done: 0, ma_stats: { kills: 0 } })
    const k = fakeKong(true)
    const { kongregatePlugin, kongregateIsGuest } = await import('@/utils/kongregatePlugin')
    await kongregatePlugin()
    expect(kongregateIsGuest.value).toBe(true)
    k.submits.length = 0

    setStates({ ma_level: 4 })
    await Promise.resolve()
    await new Promise(r => setTimeout(r, 0))
    expect(k.submits).toEqual([['HeroLevel', 4]])

    k.submits.length = 0
    k.signIn()
    expect(kongregateIsGuest.value).toBe(false)
    expect(k.submits).toEqual(expect.arrayContaining([['initialized', 1], ['HeroLevel', 4]]))
  })

  it('injects the documented API script once when it is not on the page', async () => {
    const { kongregatePlugin } = await import('@/utils/kongregatePlugin')
    void kongregatePlugin()
    void kongregatePlugin()
    const tags = document.querySelectorAll('script#kongregate-api')
    expect(tags.length).toBe(1)
    expect((tags[0] as HTMLScriptElement).src).toBe('https://cdn1.kongregate.com/javascripts/kongregate_api.js')
  })
})

describe('useKongregateSignIn (the hub pill)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    delete (window as any).kongregateAPI
    delete (window as any).kongregate
  })

  const flush = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0)) }

  it('shows for a connected guest, opens Kongregate\'s box, and hides after sign-in', async () => {
    vi.stubEnv('VITE_APP_KONGREGATE', 'true')
    vi.resetModules()
    let guest = true
    let onLogin: (() => void) | null = null
    const showRegistrationBox = vi.fn()
    ;(window as any).kongregateAPI = {
      loadAPI: (cb: () => void) => cb(),
      getAPI: () => ({
        services: {
          isGuest: () => guest,
          getUsername: () => (guest ? 'Guest' : 'flux_fan'),
          getUserId: () => 0,
          addEventListener: (_t: string, cb: () => void) => { onLogin = cb },
          showRegistrationBox
        },
        stats: { submit: () => {} }
      })
    }
    const { kongregatePlugin } = await import('@/utils/kongregatePlugin')
    await kongregatePlugin()
    const { useKongregateSignIn } = await import('@/use/useKongregateSignIn')
    const { showSignIn, signIn } = useKongregateSignIn()
    await flush()
    expect(showSignIn.value).toBe(true)

    signIn()
    expect(showRegistrationBox).toHaveBeenCalledTimes(1)

    guest = false
    onLogin!()
    await flush()
    expect(showSignIn.value).toBe(false)
  })

  it('stays hidden when the API never connects (off kongregate.com)', async () => {
    vi.stubEnv('VITE_APP_KONGREGATE', 'true')
    vi.resetModules()
    const { useKongregateSignIn } = await import('@/use/useKongregateSignIn')
    const { showSignIn } = useKongregateSignIn()
    await flush()
    expect(showSignIn.value).toBe(false)
  })

  it('is always hidden on other builds', async () => {
    vi.stubEnv('VITE_APP_KONGREGATE', '')
    vi.resetModules()
    const { useKongregateSignIn } = await import('@/use/useKongregateSignIn')
    expect(useKongregateSignIn().showSignIn.value).toBe(false)
  })
})
