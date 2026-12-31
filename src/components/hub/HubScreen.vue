<template lang="pug">
  div.hub(ref="root" :class="{ cine: hubUi.cine || hubDialog.board }" :style="{ '--banner-h': hubUi.bannerH + 'px' }")
    div.topbar
      //- The level and its pending pick. On a short landscape screen they move
      //- to the bottom-right corner, under Flux, and the panel takes the top.
      div.who
        div.lvl
          span.lv-num {{ profile.level }}
          div.lv-col
            span.lv-label {{ t('hud.level', { n: profile.level }) }}
            div.xp
              div.xp-fill(:style="{ width: Math.min(100, xp01() * 100) + '%' }")
        button.pill.attr(v-if="profile.hero.pendingAttrs > 0" type="button" @click="flow.modal = 'levelUp'")
          GameIcon.pi(name="star")
          span {{ t('hub.levelUpReady') }}
      div.spacer
      //- Pip has supplies (a rewarded video is ready): his dialog, one tap
      //- away — or one key: "[F] Open" on a keyboard (the hall's captured
      //- mouse cannot reach the pill).
      button.pill.pip(v-if="hubUi.pipReady" type="button" :aria-label="t('hub.pip.aria')" @click="openPip")
        GameIcon.pi(name="gift")
        span.pip-bang !
        template(v-if="keyHint")
          KeyCap.pip-key(code="KeyF")
          span.pip-open {{ t('hub.act.open') }}
      //- #227: the game's mute, right of Pip's pill (the HUD's is not up here).
      GameMuteButton(pill)
      div.pill.bolts(data-lesson="bolts" @pointerdown="registerQaAdTap()")
        GameIcon.pi(name="nut")
        span {{ fmt(profile.bolts) }}
      //- The rank boards on the lab's wall, on builds with a live list only (a
      //- baked board's rows would be invented players; there the results
      //- screen shows the rank badge, and the wall the player's own place). A
      //- tap brings the camera to them. They open after four finished
      //- missions; until then it is a dimmed pill with a lock.
      //- Open, it previews the player's place: "#1,130 / 2,345" on a gold
      //- plate with a medal and a glint (owner, 2026-12-21: like the
      //- leaderboard-badge rank chip, and it must stand out as a ranking).
      button.pill.ranks(
        v-if="boardModalEnabled"
        type="button"
        :class="[menuClass('leaderboard'), { ranked: !!rankLabel }]"
        :aria-label="locked('leaderboard') ? lockedAria('leaderboard', t('leaderboard.title')) : rankAria"
        :aria-disabled="locked('leaderboard') || undefined"
        @pointerenter="hoverLocked('leaderboard', $event)"
        @pointerleave="leaveLocked('leaderboard', $event)"
        @click="openBoard"
      )
        span.rk-medal(v-if="rankLabel" aria-hidden="true")
          GameIcon.pi(name="leaderboard")
        GameIcon.pi(v-else name="leaderboard")
        span.rk-text(v-if="rankLabel" aria-hidden="true")
          span.rk-rank {{ rankLabel }}
          span.rk-of(v-if="rankTotal") {{ rankTotal }}
        span.rk-glint(v-if="rankLabel" aria-hidden="true")
        span.lock(v-if="locked('leaderboard')")
          GameIcon(name="lock")
        span.new-chip(v-if="fresh('leaderboard')") {{ t('gear.new') }}
      //- Kongregate build only, while the player is a guest: Kongregate's own
      //- sign-in box (a guest's stats count on no leaderboard and earn no badge).
      button.pill.kong(v-if="showSignIn" type="button" :aria-label="t('hub.kongSignInAria', { portal: kongPortal })" :title="t('hub.kongSignInAria', { portal: kongPortal })" @click="signIn")
        GameIcon.pi(name="trophy")
        span.kong-text {{ t('hub.kongSignIn') }}
      button.pill.cog(type="button" :aria-label="t('options.title')" @click="$emit('options')")
        GameIcon.pi(name="settings")
    HubBoards
    //- The walk: labels over the places, the stick, and what Flux can do here.
    HubMarkers(@locked="onLockedMark" @hover="onHoverMark" @leave="onLeaveMark")
    div.joy-wrap(v-show="walking")
      Joystick
    HubPrompt
    //- A station's panel (#173): opened at the weapon rack, the forge, the chip
    //- lab. The camera frames Flux beside it, as the old lab did.
    Transition(name="panel")
      div.panel(v-if="tab !== 'missions'" ref="panelEl" :class="`tab-${tab}`")
        div.panel-head
          span.ph-ico(:class="{ face: tab === 'hero' }")
            //- The Armory is Flux's: his own head, the logo's render, not a drawn icon.
            img.ph-face(v-if="tab === 'hero'" :src="FLUX_HEAD" alt="" draggable="false")
            GameIcon(v-else :name="STATION_ICON[tab]")
          span.ph-text
            span.ph-title {{ t(`hub.place.${tab}`) }}
            span.ph-sub {{ t(`hub.tab.${tab}`) }}
          button.ph-close(type="button" data-lesson="tab-missions" :aria-label="t('hub.back')" @click="closePanel")
            GameIcon(name="close")
        Transition(name="tab-fade" mode="out-in")
          HeroTab(v-if="tab === 'hero'" key="h")
          CircuitsTab(v-else-if="tab === 'circuits'" key="c")
          WorkshopTab(v-else key="w")
    HubBanner(v-if="tab !== 'missions'" :key="tab" :panel="panelEl")
    PipDialog
    //- The lock hint: one at a time, while the mouse is over a locked place's
    //- label, or for 3 s after a tap on one (the next tap takes it away
    //- sooner). Placed inside the safe area once it has a size (`placeTip`).
    div.lock-tip(
      v-if="hint"
      ref="tipEl"
      role="tooltip"
      :class="{ below: hintAt.below, placed: hintAt.placed }"
      :style="hintStyle"
    )
      GameIcon.lt-ico(name="lock")
      span.lt-text {{ lockHint(t, hint.id, profile) }}
    HubLesson
    PipNotice
    HubSceneLayer
</template>

<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onUnmounted, watch, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import GameIcon from '@/components/icons/GameIcon.vue'
import type { GameIconName } from '@/components/icons/iconNames'
import HeroTab from './HeroTab.vue'
import CircuitsTab from './CircuitsTab.vue'
import WorkshopTab from './WorkshopTab.vue'
import HubLesson from './HubLesson.vue'
import HubBanner from './HubBanner.vue'
import PipNotice from './PipNotice.vue'
import HubMarkers from './HubMarkers.vue'
import HubPrompt from './HubPrompt.vue'
import PipDialog from './PipDialog.vue'
import GameMuteButton from '@/components/atoms/GameMuteButton.vue'
import Joystick from '@/components/hud/Joystick.vue'
import KeyCap from '@/components/hud/KeyCap.vue'
import HubSceneLayer from '@/components/story/HubSceneLayer.vue'
import { hubTab } from './hubLesson'
import {
  ALL_OPEN, HUB_UNLOCKS, FLOOR_TIP, isFresh, isUnlocked, lockAria, lockHint, needFor, openedTip, placeTip, toAnnounce,
  unlockFloor, unlockedTip, type HubMenu
} from './hubUnlocks'
import { usePipSupplies } from './pipSupplies'
import { profile, xp01, lifetimeXp, saveProfile, markTip } from '@/game/state/profile'
import HubBoards from './HubBoards.vue'
import { boardModalEnabled, ensureBoard, rankFor, rankTotalFor } from '@/use/useLeaderboard'
import { isAnyModalOpen } from '@/use/useModalState'
import { flow } from '@/game/flow'
import { currentHub, input } from '@/game/boot'
import { hud } from '@/game/state/hud'
import { hubUi, hubDialog } from '@/game/state/hubUi'
import type { PlaceState } from '@/game/sim/hubPlaces'
import { formatCount } from '@/utils/localeNumber'
import { sfx } from '@/game/audio/sfx'
import { registerQaAdTap } from '@/use/useQaAdTrigger'
import { useKongregateSignIn } from '@/use/useKongregateSignIn'

/**
 * The hub (#173): Gauss's lab and its Deployment Hall, on foot. The scene is
 * the hub mode (`sim/hub.ts`); this is its UI — the status bar (level, Bolts,
 * the board, Options), the labels over the places, the prompt for the place
 * Flux stands at, a station's panel (Flux's gear at the weapon rack, the
 * Workshop at the forge, Circuits at the chip lab) and Pip's supplies.
 *
 * The stations open one at a time as missions are finished
 * (`hubUnlocks.ts`): a locked one stands dark behind a lock, its label
 * dimmed, and a press on it gives the "no" sound and a hint saying how many
 * missions are left; one that has just opened wears a "new" chip until it is
 * first used.
 */
defineEmits<{ options: [] }>()
const { t, locale } = useI18n()
/** Flux's head, rendered (the logo's emblem). */
const FLUX_HEAD = `${import.meta.env.BASE_URL}images/logo/mega-droid-emblem-256.webp`
const STATION_ICON: Record<string, GameIconName> = { hero: 'android', circuits: 'chart', workshop: 'anvil' }
// Shared with the upgrade tour (it watches which station is open): 'missions'
// is the walk, no panel. Every visit opens on the walk.
const tab = hubTab
tab.value = 'missions'
const fmt = (n: number) => formatCount(Math.round(n), locale.value)
/** Kongregate guests: the "Sign in" pill (always hidden on other builds). */
const { showSignIn, signIn: openKongSignIn, portal: kongPortal } = useKongregateSignIn()
const signIn = (): void => {
  sfx('uiOpen')
  openKongSignIn()
}

/**
 * The pill's preview of the player's place (open pill only): "#1,130" over
 * "/ 2,345", grouped for the locale. Nothing until there is an honest number
 * (`rankFor` is 0 while unranked or still loading): then it is the plain icon.
 */
const rankLabel = computed(() => {
  if (locked('leaderboard')) return ''
  const r = rankFor(lifetimeXp())
  return r > 0 ? `#${fmt(r)}` : ''
})
const rankTotal = computed(() => {
  const n = rankLabel.value ? rankTotalFor(lifetimeXp()) : 0
  return n > 0 ? `/ ${fmt(n)}` : ''
})
const rankAria = computed(() => rankLabel.value && rankTotal.value
  ? `${t('leaderboard.title')}: ${t('leaderboard.yourRank', { n: fmt(rankFor(lifetimeXp())), total: fmt(rankTotalFor(lifetimeXp())) })}`
  : t('leaderboard.title'))

/** Walking (the stick shows): no panel, dialog or film. */
const walking = computed(() => tab.value === 'missions' && !hubDialog.open && !hubDialog.board && !hubUi.cine && !flow.modal)

const closePanel = (): void => {
  if (tab.value === 'missions') return
  tab.value = 'missions'
  sfx('uiClose')
}

// ── Pip's supplies ──
const sup = usePipSupplies()
watchEffect(() => { hubUi.pipReady = sup.anyOffer.value })
/** A keyboard is in play: the pill names Pip's key. */
const keyHint = computed(() => hud.device !== 'touch' && input.device !== 'touch')
const openPip = (): void => {
  sfx('pipChirp')
  hubDialog.open = true
}

// ── Unlocks ──
const locked = (id: HubMenu) => !isUnlocked(id, profile)
// The live board, once per page load (cached, idempotent): the pill's rank is
// fresh rather than the build's snapshot. Only once the pill is open.
watch(() => boardModalEnabled.value && !locked('leaderboard'), (on) => { if (on) void ensureBoard() }, { immediate: true })
const fresh = (id: HubMenu) => isFresh(profile, id)
const menuClass = (id: HubMenu) => ({ locked: locked(id), fresh: fresh(id) })
/** Menus this build shows that open later (the pill only with a live board). */
const LATER = HUB_UNLOCKS
  .map(m => m.id)
  .filter(id => needFor(id) > 0 && (id !== 'leaderboard' || boardModalEnabled.value))

const lockedAria = (id: HubMenu, name: string) => lockAria(t, id, name, profile)

/**
 * The first lab visit under the unlock rules decides the floor, once. A save
 * that has used the old lab (every menu open from the start) keeps every
 * menu, and none of them is "new" to it; everyone else counts from their
 * finished missions.
 */
const settleFloor = () => {
  if (typeof profile.tips[FLOOR_TIP] === 'number') return
  const floor = unlockFloor(profile)
  profile.tips[FLOOR_TIP] = floor
  for (const m of HUB_UNLOCKS) {
    if (m.need > 0 && floor >= ALL_OPEN) {
      profile.tips[unlockedTip(m.id)] = true
      profile.tips[openedTip(m.id)] = true
    }
  }
  saveProfile()
}

/** A station that opened since the last visit: up goes its "new" chip (until
 *  it is used), with a short fanfare. It waits for anything on top of the
 *  lab (the level-up pick), so the moment is seen. */
const announce = () => {
  if (flow.modal) return
  const ids = toAnnounce(profile, LATER)
  if (!ids.length) return
  for (const id of ids) profile.tips[unlockedTip(id)] = true
  saveProfile()
  if (ids.some(id => !profile.tips[openedTip(id)])) sfx('objective')
}
/** Used once: the chip is gone for good. */
const seen = (id: HubMenu) => {
  if (needFor(id) > 0 && !profile.tips[openedTip(id)]) markTip(openedTip(id))
}
// A station's panel opened (or the board): it has been used.
watch(tab, (id) => { if (id !== 'missions') seen(id) })
watch(() => hubDialog.board, (on) => { if (on) seen('leaderboard') })

const openBoard = (e: MouseEvent) => {
  if (locked('leaderboard')) { denyLocked('leaderboard', e.currentTarget as HTMLElement, e); return }
  sfx('uiOpen')
  hubDialog.board = true
  seen('leaderboard')
}

// ── The lock hint ──
const TIP_TOUCH_MS = 3000
const root = ref<HTMLElement | null>(null)
const panelEl = ref<HTMLElement | null>(null)
const tipEl = ref<HTMLElement | null>(null)
const hint = ref<{ id: HubMenu; touch: boolean } | null>(null)
const hintAt = ref({ x: 0, y: 0, arrow: 0, below: false, placed: false })
let hintAnchor: HTMLElement | null = null
let hintTimer: number | null = null
/** The pointer of the last press: a tap (touch, pen) keeps its hint 3 s. */
let pressedWith = 'mouse'

const clearHintTimer = () => {
  if (hintTimer !== null) clearTimeout(hintTimer)
  hintTimer = null
}
const hideHint = () => {
  clearHintTimer()
  hint.value = null
  hintAnchor = null
}
const px = (v: string | undefined) => parseFloat(v ?? '') || 0
/** Measured once it is on screen: its size decides where it fits. The lab's
 *  own padding is the safe area (`env(safe-area-inset-*)`). */
const placeHint = () => {
  const el = tipEl.value
  if (!el || !hintAnchor) return
  const cs = root.value ? getComputedStyle(root.value) : null
  const safe = { top: px(cs?.paddingTop), right: px(cs?.paddingRight), bottom: px(cs?.paddingBottom), left: px(cs?.paddingLeft) }
  const at = placeTip(
    hintAnchor.getBoundingClientRect(),
    { width: el.offsetWidth, height: el.offsetHeight },
    { width: window.innerWidth, height: window.innerHeight },
    safe
  )
  hintAt.value = { ...at, placed: true }
}
const showHint = (id: HubMenu, el: HTMLElement, touch: boolean) => {
  clearHintTimer()
  hint.value = { id, touch }
  hintAnchor = el
  hintAt.value = { ...hintAt.value, placed: false }
  if (touch) hintTimer = window.setTimeout(hideHint, TIP_TOUCH_MS)
  void nextTick(placeHint)
}
const hintStyle = computed(() => ({
  left: `${hintAt.value.x}px`, top: `${hintAt.value.y}px`, '--arrow': `${hintAt.value.arrow}px`
}))

/** The mouse over a locked menu: its hint, for as long as it stays. */
const hoverLocked = (id: HubMenu, e: PointerEvent) => {
  if (e.pointerType === 'mouse' && locked(id)) showHint(id, e.currentTarget as HTMLElement, false)
}
const leaveLocked = (id: HubMenu, e: PointerEvent) => {
  if (e.pointerType === 'mouse' && hint.value?.id === id && !hint.value.touch) hideHint()
}
/** A press on a locked menu: the "no" sound and its hint. A tap's (or a
 *  key's: `detail` 0) hint leaves by itself. */
const denyLocked = (id: HubMenu, el: HTMLElement, e: MouseEvent) => {
  sfx('denied')
  showHint(id, el, e.detail === 0 || pressedWith !== 'mouse')
}
// The labels over the places speak for their stations.
const onLockedMark = (menu: HubMenu, el: HTMLElement, e: MouseEvent) => denyLocked(menu, el, e)
const onHoverMark = (menu: HubMenu | null, state: PlaceState, e: PointerEvent) => {
  if (menu && state === 'locked') hoverLocked(menu, e)
}
const onLeaveMark = (menu: HubMenu | null, e: PointerEvent) => { if (menu) leaveLocked(menu, e) }
/** Every press, before its target sees it: note the pointer, and take a
 *  tap's hint away (a press on a locked menu then shows its own). */
const onAnyPress = (e: PointerEvent) => {
  pressedWith = e.pointerType || 'mouse'
  if (hint.value?.touch) hideHint()
}
const onResize = () => { if (hint.value) placeHint() }

// ── Keys: Esc leaves a station's panel, Enter uses the place Flux stands at ──
const typing = (e: KeyboardEvent): boolean => {
  const tag = (e.target as HTMLElement | null)?.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}
const onKey = (e: KeyboardEvent) => {
  if (flow.screen !== 'hub' || e.repeat || typing(e) || isAnyModalOpen.value || flow.modal) return
  if (e.code === 'Escape' && tab.value !== 'missions') {
    e.preventDefault()
    closePanel()
  } else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && tab.value === 'missions' && !hubDialog.open) {
    // A focused button takes its own Enter.
    if ((e.target as HTMLElement | null)?.tagName === 'BUTTON') return
    e.preventDefault()
    currentHub()?.interact()
  }
}

// A cloud save loaded on top brings its own tips (and maybe a new count).
watch(() => profile.tips, () => { settleFloor(); announce() })
watch(() => flow.modal, announce)

onMounted(() => {
  // Pending attribute picks are offered as soon as the hub opens.
  if (profile.hero.pendingAttrs > 0 && !flow.modal) flow.modal = 'levelUp'
  settleFloor()
  announce()
  window.addEventListener('pointerdown', onAnyPress, true)
  window.addEventListener('resize', onResize)
  window.addEventListener('keydown', onKey)
})
onUnmounted(() => {
  clearHintTimer()
  window.removeEventListener('pointerdown', onAnyPress, true)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('keydown', onKey)
})
</script>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
// A plate on a pseudo-element: the chips carry locks, "new" chips and glows
// that hang outside them, which a clip-path on the chip itself would cut off.
=plate-behind($tone, $c: 0.55rem, $amount: 18%)
  isolation: isolate
  &::before
    content: ''
    position: absolute
    inset: 0
    z-index: -1
    pointer-events: none
    +tech-plate($tone, tech-fill($tone, $amount), $c, var(--ui-edge), false)
.hub
  position: absolute
  inset: 0
  pointer-events: none
  color: #fff
  font-family: var(--font-ui)
  padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) var(--safe-left)
  // The resting joystick's centre (`Joystick.vue`), as on the mission HUD.
  --joy-home-x: 104px
  --joy-home-y: max(104px, 13vh)
// A film moment (the landing, the turn from the briefing): the status bar
// steps back with everything else.
.hub.cine .topbar
  opacity: 0
  pointer-events: none
.topbar
  position: relative
  z-index: 5
  pointer-events: auto
  // A small screen draws the Lab's blocks at a share of their size
  // (`use/useUiScale.ts`); the tour's overlay stays unscaled and measures them.
  +ui-zoom
  display: flex
  align-items: center
  gap: clamp(6px, 1.4vmin, 10px)
  padding: clamp(8px, 2vmin, 14px)
  transition: opacity 0.3s
.spacer
  flex: 1
// A tablet (a big touch screen): the buttons of the top right are ~40% larger,
// a fingertip's size. The level badge on the left keeps its own.
@media (pointer: coarse) and (min-width: 700px) and (min-height: 600px)
  .topbar .pill
    zoom: 1.4
// Its children sit in the top bar's row as if it were not there.
.who
  display: contents
.lvl
  position: relative
  display: flex
  align-items: center
  gap: 8px
  padding: 4px 14px 4px 6px
  +plate-behind(var(--ui-cyan), 0.6rem, 14%)
// The level wears the mission HUD's rank badge (`TopStatus`): a teal hexagon
// socket, never the gold disc that read as a coin beside the Bolts.
.lv-num
  position: relative
  z-index: 1
  flex: 0 0 auto
  display: grid
  place-items: center
  width: clamp(30px, 6.6vmin, 38px)
  aspect-ratio: 8 / 7
  color: #c8fff4
  font-family: var(--font-ui)
  font-weight: 700
  font-size: max(var(--type-min), clamp(11px, 2.4vmin, 14px))
  +tech-hex(#3fe6c6, linear-gradient(180deg, #14554f, #0a2530), var(--ui-edge))
.lv-col
  display: flex
  flex-direction: column
  gap: 3px
.lv-label
  font-size: max(var(--type-min), clamp(11px, 2.4vmin, 14px))
  font-weight: 700
  letter-spacing: 0.06em
  text-transform: uppercase
.xp
  box-sizing: border-box
  width: clamp(70px, 18vmin, 130px)
  height: 10px
  +tech-track(#3fe6c6, 0.25rem, var(--ui-edge))
// Starts in the badge's teal, as on the mission HUD.
.xp-fill
  height: 100%
  background: linear-gradient(90deg, #3fe6c6, #9dff5a)
  +tech-track-fill(0.25rem, var(--ui-edge))
.pill
  position: relative
  display: flex
  align-items: center
  gap: 6px
  padding: 6px 14px
  --pill-tone: var(--ui-cyan)
  color: var(--ui-text)
  font-weight: 700
  font-size: max(var(--type-min), clamp(12px, 2.6vmin, 15px))
  isolation: isolate
  &::before
    content: ''
    position: absolute
    inset: 0
    z-index: -1
    pointer-events: none
    +tech-plate(var(--pill-tone), tech-fill(var(--pill-tone), 18%), 0.55rem, var(--ui-edge), false)
  +tap-area
  .pi
    width: clamp(16px, 3.6vmin, 22px)
    height: clamp(16px, 3.6vmin, 22px)
.bolts
  --pill-tone: var(--ui-gold)
.bolts .pi
  color: var(--ui-gold)
.attr
  --pill-tone: var(--ui-gold)
  color: var(--ui-gold-hi)
  animation: pill-pulse 1.2s ease-in-out infinite
.cog, .ranks
  padding: 6px
// Kongregate's sign-in: the trophy in gold, the word in the pill's text colour.
.kong
  --pill-tone: var(--ui-gold)
  .pi
    color: var(--ui-gold)
// An upright phone: the row is full (a ranked player's plate pushed the cog
// off the screen), so the rank docks just under the bar's right end, below the
// cog, and Kongregate's pill under that. The pending level-up docks under the
// level it belongs to.
@media (orientation: portrait) and (max-width: 560px)
  .topbar .attr
    position: absolute
    top: 100%
    left: clamp(8px, 2vmin, 14px)
  .topbar .ranks, .kong
    position: absolute
    top: 100%
    right: clamp(8px, 2vmin, 14px)
  .kong
    top: calc(100% + 52px)
  .topbar .xp
    width: 56px
.ranks
  position: relative
  --pill-tone: var(--ui-gold)
  .pi
    color: var(--ui-gold)
// Ranked: a gold plate, a medal socket, the place over the population, and a
// glint that sweeps across now and then (transform only: the compositor's).
.ranks.ranked
  gap: 7px
  padding: 4px 13px 4px 5px
  &::before
    +tech-plate(var(--ui-gold-hi), linear-gradient(180deg, #8a5e12 0%, #4a300a 58%, #2b1b05 100%), 0.55rem, 2px, false)
    filter: drop-shadow(0 0 0.35em rgba(255, 205, 0, 0.45))
  .rk-medal
    display: grid
    place-items: center
    flex: 0 0 auto
    width: clamp(26px, 5.6vmin, 32px)
    aspect-ratio: 8 / 7
    +tech-hex(#fff3b8, linear-gradient(180deg, #ffe98f 0%, #ffcd00 55%, #c98a00 100%), 2px)
    .pi
      width: 62%
      height: 62%
      color: var(--ui-ink)
.rk-text
  display: flex
  flex-direction: column
  align-items: flex-start
  gap: 1px
  line-height: 1
  font-variant-numeric: tabular-nums
.rk-rank
  color: #fff6d8
  font-family: var(--font-ui)
  font-weight: 800
  font-size: max(var(--type-min), clamp(13px, 2.9vmin, 16px))
  text-shadow: var(--ui-text-outline)
.rk-of
  color: #ffe08a
  font-family: var(--font-ui)
  font-weight: 700
  font-size: max(var(--type-min), clamp(9px, 2vmin, 11px))
  text-shadow: var(--ui-text-outline)
.rk-glint
  position: absolute
  inset: 0
  z-index: -1
  overflow: hidden
  pointer-events: none
  +tech-cut(0.55rem)
  &::after
    content: ''
    position: absolute
    top: 0
    bottom: 0
    left: 0
    width: 40%
    background: linear-gradient(100deg, rgba(255, 240, 180, 0) 0%, rgba(255, 240, 180, 0.38) 50%, rgba(255, 240, 180, 0) 100%)
    transform: translateX(-120%) skewX(-18deg)
    animation: rk-glint 5.5s ease-in-out 1.2s infinite
@keyframes rk-glint
  0%
    transform: translateX(-120%) skewX(-18deg)
  22%, 100%
    transform: translateX(320%) skewX(-18deg)
// Pip's supplies: his purple, a "!" that pulses.
.pip
  position: relative
  padding: 6px 12px
  --pill-tone: #b46cff
  color: #e6d6ff
  animation: pill-pulse 1.2s ease-in-out infinite
.pip-bang
  font-family: var(--font-pixel)
  font-size: max(var(--type-min), 12px)
.pip-key
  margin-left: 2px
  font-size: max(var(--type-min), 0.85em)
.pip-open
  font-family: var(--font-ui)
  font-size: max(var(--type-min), clamp(11px, 2.4vmin, 14px))
@keyframes pill-pulse
  50%
    transform: scale(1.06)
.joy-wrap
  position: absolute
  inset: 0
  pointer-events: none

// ── A station's panel ──
.panel
  position: absolute
  z-index: 4
  pointer-events: auto
  +ui-zoom
  display: flex
  flex-direction: column
  min-height: 0
  min-width: 0
.panel-head
  position: relative
  display: flex
  align-items: center
  gap: 8px
  padding: 8px 10px 8px 8px
  margin-bottom: 6px
  +plate-behind(var(--ui-cyan), 0.7rem, 20%)
.ph-ico
  box-sizing: border-box
  width: clamp(30px, 6.4vmin, 38px)
  aspect-ratio: 8 / 7
  height: auto
  padding: 7px 9px
  color: var(--ui-cyan-hi)
  +tech-hex(var(--ui-cyan), linear-gradient(180deg, var(--ui-deep-1), var(--ui-deep-3)), var(--ui-edge))
  // Flux's head fills the socket (absolute, so the picture's own size never
  // sets the socket's).
  &.face
    position: relative
  .ph-face
    position: absolute
    inset: 12% 12% 8%
    width: 76%
    height: 80%
    object-fit: contain
.ph-text
  flex: 1
  display: flex
  flex-direction: column
  line-height: 1.1
.ph-title
  font-size: max(var(--type-min), clamp(14px, 3vmin, 18px))
  font-weight: 700
  text-transform: uppercase
  letter-spacing: 0.08em
  text-shadow: var(--ui-text-outline)
.ph-sub
  font-size: max(var(--type-min), clamp(10px, 2.2vmin, 12px))
  color: var(--ui-dim)
// The plate is the ::before: a clip-path on the button itself also clips the
// area that takes the click, and a press on a cut corner or the very edge of
// the box it shows fell through. The button keeps its whole square, plus a
// few px round it, and the press moves the plate, not the button.
.ph-close
  position: relative
  isolation: isolate
  box-sizing: border-box
  width: clamp(34px, 7.4vmin, 42px)
  height: clamp(34px, 7.4vmin, 42px)
  padding: 8px
  border: 0
  background: none
  color: var(--ui-danger-hi)
  cursor: pointer
  &::before
    content: ''
    position: absolute
    inset: 0
    z-index: -1
    pointer-events: none
    +tech-plate(var(--ui-danger), tech-fill(var(--ui-danger), 40%), 0.5rem, var(--ui-edge), false)
  &::after
    content: ''
    position: absolute
    inset: min(-6px, calc((100% - var(--tap)) / 2))
  &:active::before
    transform: translateY(2px)
.panel-enter-active, .panel-leave-active
  transition: opacity 0.2s, transform 0.2s
.panel-enter-from, .panel-leave-to
  opacity: 0
  transform: translateY(14px)
.tab-fade-enter-active, .tab-fade-leave-active
  transition: opacity 0.15s, transform 0.15s
.tab-fade-enter-from, .tab-fade-leave-to
  opacity: 0
  transform: translateY(8px)
// Landscape: the panel is a left column, Flux stands on the right. The
// blocks are zoomed by --ui-scale and a zoomed vw is a zoomed one too: divide
// it back out, so the column keeps its share of the screen.
@media (orientation: landscape)
  .panel
    left: calc(var(--safe-left) + clamp(8px, 2vmin, 14px))
    top: calc((env(safe-area-inset-top, 0px) + clamp(56px, 11vmin, 76px)) / var(--ui-scale, 1))
    bottom: calc((env(safe-area-inset-bottom, 0px) + clamp(8px, 2vmin, 14px)) / var(--ui-scale, 1))
    width: min(calc(56vw / var(--ui-scale, 1)), 620px)
// A phone on its side: the column takes a little more of a short screen.
@media (orientation: landscape) and (max-height: 540px)
  .panel
    width: min(calc(62vw / var(--ui-scale, 1)), 620px)
// Portrait: the panel is a bottom sheet under Flux.
@media (orientation: portrait)
  .panel
    left: clamp(8px, 2vmin, 14px)
    right: clamp(8px, 2vmin, 14px)
    bottom: calc((env(safe-area-inset-bottom, 0px) + clamp(8px, 2vmin, 14px)) / var(--ui-scale, 1))
    max-height: 66vh
    justify-content: flex-end

// ── Locked menus: in place, dimmed, with a lock ──
.pill.locked .pi
  color: #8b98ba
  opacity: 0.45
.lock
  position: absolute
  right: -8px
  bottom: -5px
  width: 17px
  height: 17px
  padding: 2px
  border-radius: 50%
  background: var(--ui-ink)
  color: var(--ui-slate-hi)
.ranks .lock
  right: -6px
  bottom: -7px
  width: 16px
  height: 16px

// ── Just opened: a glow and a "new" chip until the first visit ──
.new-chip
  position: absolute
  left: 50%
  bottom: -12px
  transform: translateX(-50%)
  padding: 1px 6px
  color: var(--ui-ink)
  font-family: var(--font-ui)
  font-weight: 700
  font-size: max(var(--type-min), 9px)
  line-height: 12px
  +tech-plate(var(--ui-gold), linear-gradient(180deg, var(--ui-gold-hi), var(--ui-gold)), 0.25rem, 1px, false)
  white-space: nowrap
  pointer-events: none
.pill.fresh
  animation: fresh-glow 1.3s ease-in-out infinite
@keyframes fresh-glow
  0%, 100%
    filter: drop-shadow(0 0 0 rgba(255, 216, 74, 0))
  50%
    filter: drop-shadow(0 0 0.7em rgba(255, 216, 74, 0.85))

// ── The lock hint ──
.lock-tip
  position: fixed
  z-index: 20
  display: flex
  align-items: center
  gap: 6px
  max-width: min(280px, calc(100vw - var(--safe-left) - env(safe-area-inset-right, 0px) - 16px))
  padding: 7px 14px
  color: var(--ui-text)
  font-size: max(var(--type-min), clamp(12px, 2.6vmin, 14px))
  line-height: 1.25
  filter: drop-shadow(0 0 0.6em rgba(77, 232, 255, 0.3))
  pointer-events: none
  // The plate is the ::before: the pointer below hangs outside it, which the
  // plate's clip-path would cut off.
  isolation: isolate
  &::before
    content: ''
    position: absolute
    inset: 0
    z-index: -1
    pointer-events: none
    +tech-plate(var(--ui-cyan), linear-gradient(180deg, var(--ui-deep-2), var(--ui-deep-3)), 0.6rem, var(--ui-edge), false)
  // Measured before it is shown, so it never flashes in the wrong spot.
  visibility: hidden
  &.placed
    visibility: visible
    animation: tip-in 0.14s ease-out
  // The pointer, at the control's centre (`--arrow`).
  &::after
    content: ''
    position: absolute
    left: var(--arrow)
    top: 100%
    width: 9px
    height: 9px
    background: var(--ui-deep-3)
    border: solid var(--ui-cyan)
    border-width: 0 var(--ui-edge) var(--ui-edge) 0
    transform: translate(-50%, -50%) rotate(45deg)
  &.below::after
    top: 0
    transform: translate(-50%, -50%) rotate(225deg)
.lt-ico
  flex: none
  width: 14px
  height: 14px
@keyframes tip-in
  from
    opacity: 0
    transform: translateY(4px)

@media (prefers-reduced-motion: reduce)
  .pill.fresh, .pip, .attr, .rk-glint::after
    animation: none
  .pill.fresh
    filter: drop-shadow(0 0 0.5em rgba(255, 216, 74, 0.85))
  .lock-tip.placed
    animation: none

// A phone on its side: the level goes to the bottom-right corner, out of the
// panel's way, and the small pills stand a finger apart.
@media (orientation: landscape) and (max-height: 540px)
  .topbar
    gap: calc(var(--tap) * 0.42)
  .who
    position: fixed
    right: calc(env(safe-area-inset-right, 0px) + clamp(8px, 2vmin, 14px))
    // Above the station banner when one is up (`hubUi.bannerH`).
    bottom: calc(env(safe-area-inset-bottom, 0px) + clamp(8px, 2vmin, 14px) + var(--banner-h, 0px) / var(--ui-scale, 1))
    display: flex
    flex-direction: row-reverse
    align-items: center
    gap: clamp(6px, 1.4vmin, 10px)
</style>
