<template lang="pug">
  div.top-status(data-zone="status")
    BossChip.chip
    div.lvl(:aria-label="t('hud.level', { n: hud.level })")
      span.lv-num {{ hud.level }}
      div.xp
        div.xp-fill(:style="{ width: Math.min(100, hud.xp01 * 100) + '%' }")
    div.bolts(:aria-label="t('hud.bolts')" @pointerdown="registerQaAdTap()")
      span.bolt-icon
        GameIcon(name="nut")
      span.bolt-num {{ fmt(hud.bolts) }}
    button.mute(
      type="button"
      :class="{ muted: gameMuted }"
      :aria-label="t(gameMuted ? 'hud.unmute' : 'hud.mute')"
      :aria-pressed="gameMuted"
      @click="onMute"
    )
      GameIcon(:name="gameMuted ? 'sound-off' : 'sound'")
      KeyCap.kc(v-if="desk" code="F2")
    button.help(type="button" :aria-label="t('hud.help')" @click="help")
      GameIcon(name="help")
      KeyCap.kc(v-if="desk" code="F1")
    button.pause(type="button" :aria-label="t('ui.pause')" @click="$emit('pause')")
      GameIcon(name="pause")
      KeyCap.kc(v-if="desk" code="Escape")
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { hud } from '@/game/state/hud'
import GameIcon from '@/components/icons/GameIcon.vue'
import KeyCap from './KeyCap.vue'
import BossChip from './BossChip.vue'
import { formatCount } from '@/utils/localeNumber'
import { registerQaAdTap } from '@/use/useQaAdTrigger'
import { toggleHelp } from '@/game/help'
import { gameMuted, toggleGameMute } from '@/use/useGameMute'
import { noteMuteTap } from '@/use/devCheats'

defineEmits<{ pause: [] }>()
const { t, locale } = useI18n()
const fmt = (n: number) => formatCount(Math.round(n), locale.value)
/** Bring the control glyphs back (the coach's "?"). F1 and "?" do the same
 *  (GameScene's key handler): a captured mouse has no cursor to click with. */
const help = () => toggleHelp()
/** Mouse + keys: both buttons wear their key, like the action buttons. */
const desk = computed(() => hud.device === 'mouse')
const onMute = (): void => {
  noteMuteTap()
  toggleGameMute()
}
</script>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.top-status
  position: absolute
  right: calc(env(safe-area-inset-right, 0px) + clamp(8px, 2.2vmin, 18px))
  top: calc(env(safe-area-inset-top, 0px) + clamp(8px, 2.2vmin, 18px))
  display: flex
  align-items: center
  gap: clamp(6px, 1.4vmin, 10px)
  pointer-events: none
// The level: a rank badge with the XP bar coming out of it. Nothing of it is
// round or gold (testers read the "1" as a coin count): a teal hexagon socket
// (rank, not money) and a cut track tucked under its right edge.
.lvl
  position: relative
  display: flex
  align-items: center
  filter: drop-shadow(0 0 0.35em rgba(63, 230, 198, 0.4))
.lv-num
  position: relative
  z-index: 1
  flex: 0 0 auto
  display: grid
  place-items: center
  width: clamp(26px, 5.6vmin, 34px)
  aspect-ratio: 8 / 7
  color: #c8fff4
  font-family: var(--font-ui)
  font-weight: 700
  font-size: clamp(10px, 2.2vmin, 13px)
  +tech-hex(#3fe6c6, linear-gradient(180deg, #14554f, #0a2530), var(--ui-edge))
.xp
  margin-left: -8px
  // The tucked-under end stays out of the fill's width.
  padding-left: 8px
  box-sizing: border-box
  width: clamp(44px, 10.5vmin, 74px)
  height: clamp(10px, 2.2vmin, 13px)
  +tech-track(#3fe6c6, 0.3rem, var(--ui-edge))
  border-left: 0
.xp-fill
  height: 100%
  background: linear-gradient(90deg, #3fe6c6, #9dff5a)
  transition: width 0.3s ease-out
  +tech-track-fill(0.3rem, var(--ui-edge))
.bolts
  // Takes taps for the hidden QA ad trigger (useQaAdTrigger), so a tap here
  // never turns the view either.
  pointer-events: auto
  display: flex
  align-items: center
  gap: 4px
  box-sizing: border-box
  padding: 3px 12px 3px 8px
  color: var(--ui-text)
  font-family: var(--font-ui)
  font-weight: 700
  font-size: clamp(11px, 2.3vmin, 14px)
  +tech-plate(var(--ui-gold), tech-fill(var(--ui-gold), 16%), 0.5rem, var(--ui-edge), false)
.bolt-icon
  width: clamp(18px, 4vmin, 24px)
  height: clamp(18px, 4vmin, 24px)
  color: var(--ui-gold)
// The three chips are one plate each, in a tone of their own so the one that
// teaches (cyan), the one that silences (slate) and the one that pauses
// (blue) are never read as a set of the same thing. Muted, the plate dims and
// the glyph crosses out — the state is on the button, not in a toast. A
// clip-path eats a box-shadow, so the halo is a filter.
.mute, .help, .pause
  position: relative
  // The plate is the ::before, so the key tucked under the button is not cut
  // off by the plate's clip-path.
  isolation: isolate
  pointer-events: auto
  box-sizing: border-box
  flex: 0 0 auto
  border: 0
  background: none
  color: var(--chip-hi)
  filter: drop-shadow(0 0 0.4em color-mix(in srgb, var(--chip-tone) 35%, transparent))
  &::before
    content: ''
    position: absolute
    inset: 0
    z-index: -1
    pointer-events: none
  &:active
    transform: translateY(2px)
.mute, .help
  width: clamp(34px, 7.4vmin, 44px)
  height: clamp(34px, 7.4vmin, 44px)
  padding: clamp(6px, 1.5vmin, 9px)
  &::before
    +tech-plate(var(--chip-tone), tech-fill(var(--chip-tone), 24%), 0.5rem, var(--ui-edge), false)
.pause
  width: clamp(38px, 8.4vmin, 50px)
  height: clamp(38px, 8.4vmin, 50px)
  padding: clamp(7px, 1.7vmin, 11px)
  &::before
    +tech-plate(var(--chip-tone), tech-fill(var(--chip-tone), 24%), 0.55rem, var(--ui-edge), false)
.mute
  --chip-tone: var(--ui-slate)
  --chip-hi: var(--ui-slate-hi)
  &.muted
    color: #ff9a8a
    &::before
      --plate-edge: #6b4a52
      --plate-fill: #{tech-fill(#6b4a52, 22%)}
.help
  --chip-tone: var(--ui-cyan)
  --chip-hi: var(--ui-cyan-hi)
.pause
  --chip-tone: var(--ui-blue)
  --chip-hi: var(--ui-blue-hi)
// The key that works the button, tucked on its bottom rim (as on the action
// buttons): Esc pauses, F1 brings the control glyphs back, F2 mutes. A size
// smaller than theirs, so "Esc" stays inside the pause button's width. Nested,
// so it outranks KeyCap's own font size on specificity.
.mute .kc, .help .kc, .pause .kc
  position: absolute
  left: 50%
  bottom: -0.6em
  transform: translateX(-50%)
  font-size: clamp(9px, 1.9vmin, 12px)
  pointer-events: none
// Portrait: the row is already as wide as a 320 px phone allows, so the boss
// chip steps down under its right end — clear of the compass strip, which
// drops to the same height but stays centred and narrower.
@media (max-aspect-ratio: 1/1)
  .top-status
    gap: clamp(4px, 1.2vmin, 8px)
  .chip
    position: absolute
    right: 0
    top: calc(100% + 10px)
// The narrowest phones: shave the pills rather than let the row run into the
// energy bars at the left edge.
@media (max-width: 380px)
  .xp
    width: 34px
  .bolts
    padding-right: 7px
  .mute, .help
    width: 30px
    height: 30px
    padding: 5px
  .pause
    width: 33px
    height: 33px
    padding: 6px
</style>
