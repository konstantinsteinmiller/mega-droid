<template lang="pug">
  //- Reading the rank boards on the lab's wall: the boards themselves are part
  //- of the world (`fx/labBoards.ts`). Here is only the way out, the arrows to
  //- the next board on a tall screen, and the list for a screen reader.
  div.boards(v-if="on" role="dialog" aria-modal="false" :aria-label="t('leaderboard.title')")
    button.b-btn.close(ref="closeEl" type="button" :aria-label="t('hub.back')" @click="close")
      GameIcon(name="close")
    template(v-if="boardView.single")
      button.b-btn.prev(v-if="turn(-1) !== null" type="button" :aria-label="pageTitle(turn(-1))" @click="go(-1)")
        GameIcon(name="left")
      button.b-btn.next(v-if="turn(1) !== null" type="button" :aria-label="pageTitle(turn(1))" @click="go(1)")
        GameIcon(name="right")
    div.sr
      p(v-if="spokenRank") {{ spokenRank }}
      p(v-if="note") {{ note }}
      ol(v-else)
        li(v-for="(r, i) in spoken" :key="i") {{ r }}
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GameIcon from '@/components/icons/GameIcon.vue'
import { profile, lifetimeXp } from '@/game/state/profile'
import { hubDialog } from '@/game/state/hubUi'
import { boardModel, boardSlices, boardView, type BoardPage, type BoardRow } from '@/game/state/hubBoards'
import {
  boardModalEnabled, ensureBoard, leaderboard, leaderboardEnabled, leaderboardFailed, leaderboardListEnabled, leaderboardPending,
  rankFor, rankTotalFor
} from '@/use/useLeaderboard'
import { ensurePortalBoard, portalBoardLabel, portalBoardVisible, portalEntries, portalBoardLoaded } from '@/use/usePortalLeaderboard'
import { playerDisplayName } from '@/use/usePlayerIdentity'
import { formatCount } from '@/utils/localeNumber'
import { flow } from '@/game/flow'
import { currentHub } from '@/game/boot'
import { sfx } from '@/game/audio/sfx'
import { isUnlocked } from './hubUnlocks'

/**
 * ─── What the lab's rank boards say, and reading them ────────────────────────
 *
 * The leaderboard used to be a menu over the lab; since 2026-12-31 it hangs in
 * it. This writes the boards' pages (`state/hubBoards.ts`) from the ranking:
 *
 * - a live list: places 1–10, 11–20 and 21–30 (or the ten round the player),
 *   the player's own line at the foot of the middle board;
 * - a portal's own board (Playgama): its rows, the same way;
 * - neither (Poki, Yandex: a modelled population whose rows would be invented
 *   people): the middle board alone, with the player's own place;
 * - locked until four missions are done: the boards stay dark behind their lock.
 */
const { t, locale } = useI18n()
const on = computed(() => hubDialog.board && flow.screen === 'hub')
const fmt = (n: number): string => formatCount(Math.round(n), locale.value)

/** The name the player's row carries (asked for once the boards are lit: the
 *  first call mints the player's id). */
const ownName = ref('')
const lit = computed(() => boardModalEnabled.value && isUnlocked('leaderboard', profile))
watch(lit, (yes) => {
  if (!yes) return
  void ensurePortalBoard()
  void playerDisplayName().then((name) => { ownName.value = name })
}, { immediate: true })
// (The pill asks for a list that is open; a build without one reads its own here)
if (leaderboardEnabled) void ensureBoard()

/** A build whose own list is modelled shows only a portal's. */
const portalOnly = !leaderboardListEnabled
const title = computed(() => (portalOnly && portalBoardLabel.value) || t('leaderboard.title'))

const rows = computed<BoardRow[]>(() => {
  const medal = (r: number): number => (r <= 3 ? r : 0)
  if (portalOnly) {
    return portalEntries.value.map(e => ({
      rank: fmt(e.rank), medal: medal(e.rank), name: e.name || t('leaderboard.player'), level: '', score: fmt(e.score), you: e.isYou
    }))
  }
  // (By name: the list publishes no ids, a public id would be a public write key)
  return (leaderboard.value?.entries ?? []).map(e => ({
    rank: fmt(e.rank), medal: medal(e.rank), name: e.name, level: String(e.flair), score: fmt(e.score), you: !!ownName.value && e.name === ownName.value
  }))
})
const note = computed(() => {
  if (rows.value.length) return ''
  if (portalOnly) return !portalBoardVisible.value ? t('leaderboard.failed') : portalBoardLoaded.value ? t('leaderboard.empty') : t('leaderboard.loading')
  if (leaderboardPending.value || (!leaderboard.value && !leaderboardFailed.value)) return t('leaderboard.loading')
  return leaderboardFailed.value ? t('leaderboard.failed') : t('leaderboard.empty')
})
/** The player's own line: always there, ranked or not. */
const you = computed<BoardRow>(() => {
  const xp = lifetimeXp()
  // (On a portal's board only its own answer counts, never our count)
  const portal = portalOnly && boardModalEnabled.value
  const rank = portal ? 0 : rankFor(xp)
  const mine = portalOnly && !portal ? undefined : rows.value.find(r => r.you)
  return {
    rank: mine ? mine.rank : rank > 0 ? fmt(rank) : '–', medal: 0, name: t('leaderboard.you'),
    level: portal ? '' : String(profile.level), score: fmt(xp), you: true
  }
})

const range = (from: number, to: number): string => `${fmt(from)} – ${fmt(to)}`
const pages = computed<Array<BoardPage | null>>(() => {
  const blank = { place: null, you: null, note: '' }
  if (!boardModalEnabled.value) {
    const xp = lifetimeXp()
    const rank = rankFor(xp)
    if (!leaderboardEnabled || rank <= 0) return [null, null, null]
    return [null, {
      ...blank, tone: 'gold', icon: 'leaderboard', title: t('leaderboard.title'), rows: [], you: you.value,
      place: { rank: `#${fmt(rank)}`, of: t('leaderboard.of', { n: fmt(rankTotalFor(xp)) }) }
    }, null]
  }
  if (!lit.value) return [null, null, null]
  const list = rows.value
  const middle: BoardPage = { ...blank, tone: 'gold', icon: 'trophy', title: title.value, rows: list.slice(0, 10), you: you.value, note: note.value }
  const [left, , right] = boardSlices(list.length, list.findIndex(r => r.you))
  const side = (s: typeof left, tone: BoardPage['tone']): BoardPage | null => (s!.to <= s!.from ? null : {
    ...blank, tone: s!.around ? 'cyan' : tone, icon: s!.around ? 'android' : 'star', title: range(s!.from + 1, s!.to), rows: list.slice(s!.from, s!.to)
  })
  return [side(left, 'silver'), middle, side(right, 'bronze')]
})
watch([pages, locale], () => {
  boardModel.value = { pages: pages.value, cols: [t('leaderboard.player'), t('leaderboard.flair'), t('leaderboard.score')] }
}, { immediate: true })
// The UI's font arrives with its language: what was painted before it, again.
const repaint = (): void => { if (boardModel.value) boardModel.value = { ...boardModel.value, pages: pages.value.map(p => p && { ...p }) } }
document.fonts?.addEventListener?.('loadingdone', repaint)

// ── A tall screen: one board at a time ──
/** The board `d` further along, null at the end or where it is dark. */
const turn = (d: number): number | null => {
  const i = boardView.focus + d
  return pages.value[i] ? i : null
}
const pageTitle = (i: number | null): string => (i === null ? '' : pages.value[i]?.title ?? '')
const go = (d: number): void => {
  const i = turn(d)
  if (i === null) return
  boardView.focus = i
  sfx('uiClick')
}

// ── A screen reader's list ──
const say = (r: BoardRow): string => `${r.rank}. ${r.name}: ${r.score}`
const spoken = computed(() => (on.value ? pages.value.slice().sort((a, b) => Number(b?.tone === 'gold') - Number(a?.tone === 'gold')).flatMap(p => p?.rows.map(say) ?? []) : []))
const spokenRank = computed(() => {
  const xp = lifetimeXp()
  const rank = portalOnly ? 0 : rankFor(xp)
  return rank > 0 ? t('leaderboard.yourRank', { n: fmt(rank), total: fmt(rankTotalFor(xp)) }) : ''
})

// ── In and out ──
const closeEl = ref<HTMLButtonElement | null>(null)
const close = (): void => currentHub()?.closeBoard()
const onKey = (e: KeyboardEvent): void => {
  if (e.repeat || flow.modal) return
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
    if (!boardView.single) return
    go(e.code === 'ArrowLeft' ? -1 : 1)
  } else if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'NumpadEnter') {
    // (A focused arrow takes its own Enter)
    if (e.code !== 'Escape' && (e.target as HTMLElement | null)?.tagName === 'BUTTON') return
    close()
  } else return
  e.preventDefault()
  e.stopImmediatePropagation()
}
watch(on, (yes) => {
  if (!yes) { window.removeEventListener('keydown', onKey, true); return }
  // The newest list, each time they are read (cached, and a failed read is tried again).
  void ensureBoard()
  void ensurePortalBoard()
  window.addEventListener('keydown', onKey, true)
  void nextTick(() => closeEl.value?.focus({ preventScroll: true }))
}, { immediate: true })
onUnmounted(() => {
  window.removeEventListener('keydown', onKey, true)
  document.fonts?.removeEventListener?.('loadingdone', repaint)
  boardModel.value = null
})
</script>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.boards
  position: absolute
  inset: 0
  z-index: 6
  pointer-events: none
.b-btn
  position: absolute
  +ui-zoom
  display: grid
  place-items: center
  width: 48px
  height: 48px
  padding: 11px
  color: var(--ui-cyan-hi)
  pointer-events: auto
  cursor: pointer
  +tech-plate(var(--ui-cyan), tech-fill(var(--ui-cyan), 26%), 0.6rem, var(--ui-edge), false)
  &:focus-visible
    outline: 3px solid var(--ui-gold)
    outline-offset: 2px
.close
  top: calc(env(safe-area-inset-top, 0px) + 10px)
  right: calc(env(safe-area-inset-right, 0px) + 10px)
.prev, .next
  bottom: calc(env(safe-area-inset-bottom, 0px) + 28px)
.prev
  left: calc(50% - 76px)
.next
  left: calc(50% + 28px)
// Read aloud, never drawn.
.sr
  position: absolute
  width: 1px
  height: 1px
  overflow: hidden
  clip-path: inset(50%)
  white-space: nowrap
</style>
