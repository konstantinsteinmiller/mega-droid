// CrazyGames QA (2026-12-07): a covered banner is hidden (never blurred under
// a backdrop, never cleared), one banner at a time, none on the screen that
// follows the results. The rules (`useAdBanners.ts`) and their wiring.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'

beforeEach(() => { vi.resetModules() })

const load = async () => {
  const m = await import('@/use/useModalState')
  const b = await import('@/use/useAdBanners')
  return { ...m, ...b }
}
const src = (p: string): string => readFileSync(p, 'utf8')

describe('which banner may show', () => {
  it('the station banner hides under any modal and shows again when the last one closes', async () => {
    const { stationBannerShown, acquireModalOpen } = await load()
    expect(stationBannerShown.value).toBe(true)
    const pause = acquireModalOpen()
    expect(stationBannerShown.value).toBe(false)
    const confirm = acquireModalOpen()
    pause()
    expect(stationBannerShown.value).toBe(false)
    confirm()
    expect(stationBannerShown.value).toBe(true)
  })

  it('an overlay that is not a modal (a yes-or-no, the tour dim) hides every banner', async () => {
    const { stationBannerShown, modalBannerShown, acquireModalOpen, coverBanners } = await load()
    const pip = acquireModalOpen()
    const uncover = coverBanners()
    expect(stationBannerShown.value).toBe(false)
    expect(modalBannerShown(pip.id)).toBe(false)
    uncover()
    uncover() // idempotent
    expect(modalBannerShown(pip.id)).toBe(true)
    pip()
    expect(stationBannerShown.value).toBe(true)
  })

  it("a modal's own banner shows only while that modal is on top", async () => {
    const { modalBannerShown, acquireModalOpen, topModalId } = await load()
    const pip = acquireModalOpen()
    expect(modalBannerShown(pip.id)).toBe(true)
    const options = acquireModalOpen()
    expect(topModalId.value).toBe(options.id)
    expect(modalBannerShown(pip.id)).toBe(false)
    options()
    expect(modalBannerShown(pip.id)).toBe(true)
    expect(modalBannerShown(0)).toBe(false)
  })

  it('a modal brings no banner of its own while a station banner is up', async () => {
    const { adBanners, modalMayBringBanner } = await load()
    expect(modalMayBringBanner()).toBe(true)
    adBanners.station = true
    expect(modalMayBringBanner()).toBe(false)
  })
})

describe('the wiring', () => {
  it('neither the level-up pick after the results nor Pip’s supplies carries a banner', () => {
    // The modal's own line, quoted values blanked: a bare `banner` attribute asks for one.
    const asksBanner = (f: string): boolean => {
      const line = src(f).split('\n').find(l => /^\s*FModal\(/.test(l)) ?? ''
      expect(line, f).not.toBe('')
      return /\sbanner(?=[\s)])/.test(line.replace(/"[^"]*"/g, '""'))
    }
    expect(asksBanner('src/components/modals/LevelUpModal.vue')).toBe(false)
    expect(asksBanner('src/components/hub/PipDialog.vue')).toBe(false)
  })

  it('both banners are hidden with visibility (kept, not cleared) and request only when shown', () => {
    for (const f of ['src/components/hub/HubBanner.vue', 'src/components/molecules/FModal.vue']) {
      const s = src(f)
      expect(s, f).toMatch(/covered[\s\S]*visibility: hidden/)
      expect(s, f).toMatch(/Pending = true|pending = true/)
    }
    expect(src('src/components/hub/HubBanner.vue')).toMatch(/adBanners\.station = box\.w > 0/)
    expect(src('src/components/molecules/FModal.vue')).toMatch(/modalMayBringBanner\(\)/)
  })

  it('the yes-or-no dialog and the Lab tour dim count as covers', () => {
    expect(src('src/components/atoms/ConfirmDialog.vue')).toMatch(/coverBanners\(\)/)
    expect(src('src/components/hub/HubLesson.vue')).toMatch(/coverBanners\(\)/)
  })
})
