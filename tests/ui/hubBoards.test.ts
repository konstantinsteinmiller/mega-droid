// @vitest-environment jsdom
// What the lab's rank boards say on each kind of build (`HubBoards.vue`): a
// live list, a portal's own board (Playgama), and neither (Poki, Yandex: a
// modelled population, whose rows would be invented people).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en'

const hub = vi.hoisted(() => ({ closeBoard: vi.fn() }))
vi.mock('@/game/boot', () => ({ currentHub: () => hub }))
vi.mock('@/game/audio/sfx', () => ({ sfx: vi.fn() }))
vi.mock('@/game/flow', async () => {
  const { reactive } = await import('vue')
  return { flow: reactive({ screen: 'hub', modal: '' }) }
})
vi.mock('@/use/usePlayerIdentity', () => ({ playerDisplayName: async () => 'P45' }))
const board = vi.hoisted(() => ({ live: true, list: true, modal: true, entries: [] as unknown[], loaded: true, failed: false, rank: 2081 }))
// (Read as they stand when the boards are mounted: one mock for every case)
vi.mock('@/use/useLeaderboard', () => ({
  get leaderboardEnabled() { return board.live },
  get leaderboardListEnabled() { return board.list },
  boardModalEnabled: { get value() { return board.modal } },
  leaderboard: { get value() { return board.loaded ? { entries: board.entries, total: 2500 } : null } },
  leaderboardPending: { get value() { return !board.loaded && !board.failed } },
  leaderboardFailed: { get value() { return board.failed } },
  ensureBoard: vi.fn(async () => {}), rankFor: () => board.rank, rankTotalFor: () => 2500
}))
enableAutoUnmount(afterEach)

const load = async (set: Partial<typeof board>, portal?: { rank: number; name: string; score: number; isYou: boolean }[]) => {
  Object.assign(board, { live: true, list: true, modal: true, loaded: true, failed: false, rank: 2081, entries: [] }, set)
  vi.resetModules()
  if (portal) {
    const p = await import('@/use/usePortalLeaderboard')
    p.setPortalBoard({ label: 'Playgama', mode: () => 'in_game', submit: async () => true, entries: async () => portal })
  }
  const { profile } = await import('@/game/state/profile')
  const { boardModel, boardView } = await import('@/game/state/hubBoards')
  const { hubDialog } = await import('@/game/state/hubUi')
  const Boards = (await import('@/components/hub/HubBoards.vue')).default
  const w = mount(Boards, { attachTo: document.body, global: { plugins: [createI18n({ legacy: false, locale: 'en', fallbackLocale: 'en', messages: { en } })] } })
  const open = async (missions: number) => {
    profile.questsDone = missions
    profile.tips = { 'menu:floor': 0 }
    await flushPromises()
  }
  await open(6)
  return { w, boardModel, boardView, hubDialog, open, pages: () => boardModel.value!.pages }
}
const list = (n: number) => Array.from({ length: n }, (_, i) => ({ rank: i + 1, name: `P${i + 1}`, score: 100000 - i, flair: 40 - Math.floor(i / 5) }))
beforeEach(() => { hub.closeBoard.mockClear(); document.body.innerHTML = '' })

describe('a build with a live list', () => {
  it('fills three boards, the player\'s own line at the foot of the middle one', async () => {
    const m = await load({ entries: list(25) })
    const [l, c, r] = m.pages()
    expect(c!.title).toBe('Leaderboard')
    expect(c!.rows.map(o => o.medal)).toEqual([1, 2, 3, 0, 0, 0, 0, 0, 0, 0])
    expect(c!.rows[0]).toMatchObject({ rank: '1', name: 'P1', level: '40', score: '100,000' })
    expect(c!.you).toMatchObject({ rank: '2,081', name: 'You', you: true })
    expect([l!.title, l!.rows.length, l!.you]).toEqual(['11 – 20', 10, null])
    expect([r!.title, r!.rows.length]).toEqual(['21 – 25', 5])
  })
  it('shows the ten round the player when they stand further down, their row lit', async () => {
    const m = await load({ entries: list(100) })
    const r = m.pages()[2]!
    expect([r.title, r.tone]).toEqual(['40 – 49', 'cyan'])
    expect(r.rows.filter(o => o.you).map(o => o.name)).toEqual(['P45'])
    expect(m.pages()[1]!.you!.rank).toBe('45')
  })
  it('says what is wrong instead of an empty board', async () => {
    expect((await load({ loaded: false })).pages().map(p => p?.note)).toEqual([undefined, en.leaderboard.loading, undefined])
    expect((await load({ loaded: false, failed: true })).pages()[1]!.note).toBe(en.leaderboard.failed)
    expect((await load({ entries: [] })).pages()[1]!.note).toBe(en.leaderboard.empty)
  })
  it('stays dark until four missions are done', async () => {
    const m = await load({ entries: list(100) })
    await m.open(3)
    expect(m.pages()).toEqual([null, null, null])
    await m.open(4)
    expect(m.pages().every(Boolean)).toBe(true)
  })
  it('reads out the list, turns the boards on a tall screen, and closes by Esc, Enter or the button', async () => {
    const m = await load({ entries: list(100) })
    expect(m.w.find('.boards').exists()).toBe(false)
    m.hubDialog.board = true
    m.boardView.single = true
    await flushPromises()
    expect(m.w.findAll('li')).toHaveLength(30)
    expect(m.w.text()).toContain('You are #2,081 of 2,500')
    await m.w.get('.next').trigger('click')
    expect(m.boardView.focus).toBe(2)
    expect(m.w.find('.next').exists()).toBe(false)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }))
    expect(m.boardView.focus).toBe(1)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }))
    await m.w.get('.close').trigger('click')
    expect(hub.closeBoard).toHaveBeenCalledTimes(3)
    m.hubDialog.board = false
  })
})

describe('a build without a list of its own', () => {
  it('shows only the player\'s own place, never a modelled row', async () => {
    const m = await load({ list: false, modal: false, entries: list(100) })
    const [l, c, r] = m.pages()
    expect([l, r]).toEqual([null, null])
    expect(c!.rows).toEqual([])
    expect(c!.place).toEqual({ rank: '#2,081', of: 'of 2,500 players' })
    expect(c!.you!.rank).toBe('2,081')
    expect(c!.you!.level).not.toBe('')
  })
  it('stays dark without a place to show', async () => {
    expect((await load({ list: false, modal: false, rank: 0 })).pages()).toEqual([null, null, null])
  })
  it('shows the portal\'s own rows where it has a board, none of ours', async () => {
    const m = await load({ list: false, entries: list(100) }, [
      { rank: 1, name: 'Ada', score: 1200, isYou: false }, { rank: 2, name: '', score: 300, isYou: true }
    ])
    const [l, c, r] = m.pages()
    expect([l, r]).toEqual([null, null])
    expect(c!.title).toBe('Playgama')
    expect(c!.rows.map(o => [o.name, o.level, o.you])).toEqual([['Ada', '', false], ['Player', '', true]])
    expect(c!.you!.rank).toBe('2')
  })
})
