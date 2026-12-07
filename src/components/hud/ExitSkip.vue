<template lang="pug">
  Transition(name="xs")
    //- The same skip as every cutscene (`SkipButton`), as a sign only.
    SkipButton.exit-skip(v-if="hud.cineSkip" passive)
</template>

<script setup lang="ts">
import { hud } from '@/game/state/hud'
import SkipButton from '@/components/atoms/SkipButton.vue'

/**
 * The exit and boss cutscenes' skip (`sim/exitRun.ts`, `sim/grandMaster.ts`):
 * the cutscenes' own skip button, shown while a press would skip. It is only
 * a sign: the press itself lands anywhere (a tap on the scene, a click, any
 * key — Space, as its cap says), so it takes no pointer events and has
 * nothing to announce.
 */
</script>

<style scoped lang="sass">
.exit-skip
  position: absolute
  inset-inline-end: calc(max(env(safe-area-inset-left, 0px), env(safe-area-inset-right, 0px)) + clamp(14px, 3vmin, 26px))
  bottom: calc(env(safe-area-inset-bottom, 0px) + clamp(14px, 3vmin, 26px))
  z-index: 4
.xs-enter-active, .xs-leave-active
  transition: opacity 0.25s, transform 0.25s
.xs-enter-from, .xs-leave-to
  opacity: 0
  transform: scale(0.8)
</style>
