<template lang="pug">
  //- The level track under the compass: Flux's head walks right as the walk
  //- to the boss room shortens; the boss's face waits at the end.
  div.level-track(v-if="shown" :class="{ steps: STEPS < 1000 }" aria-hidden="true" data-zone="level-track")
    div.lane
      span.done(:style="{ transform: `scaleX(${at})` }")
      span.walk(:style="{ transform: `translateX(${at * 100}%)` }")
        img.flux(:src="FLUX_HEAD" alt="" draggable="false")
    //- The tutorial's spy cams (Event-Analysis 2.1.3): an eye each, lit red once
    //- caught. ON the track, never under it: the locked machine's name has the
    //- row below, and an eye before its number read as "Lv. -1".
    div.cams(v-if="hud.spyCams.length")
      svg.eye(v-for="(c, k) in hud.spyCams" :key="k" :class="{ caught: c }" viewBox="0 0 24 16")
        path(d="M1 8 C6 1 18 1 23 8 C18 15 6 15 1 8 Z")
        circle(cx="12" cy="8" r="3.6")
    MasterPortrait.goal(:id="boss" :size="22")
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { hud } from '@/game/state/hud'
import MasterPortrait from '@/components/atoms/MasterPortrait.vue'
import type { BossId } from '@/game/models/bosses'
import { levelTrackShown } from './levelTrack'
import { leanOn } from '@/game/engine/leanTier'

/**
 * How far the end of the level is (owner, 2026-12-07: players could not tell
 * how close the boss room was and quit too early). `hud.levelProgress` is the
 * share of the walk from the start to the boss room's door already behind
 * Flux (`Mission.writeLevelProgress`). No numbers and no frame: a thin lane,
 * his head, the boss's portrait. Gone once the boss bar takes the place
 * (the fight has begun) and once the mission's objective is done.
 */
const FLUX_HEAD = `${import.meta.env.BASE_URL}images/logo/mega-droid-emblem-256.webp`
const boss = computed(() => hud.missionBoss as BossId)
const shown = computed(levelTrackShown)
// (A weak device moves it in steps of about a pixel, without a glide: a glide
// keeps the browser painting in every picture)
const STEPS = leanOn('compass') ? 250 : 1000
const at = computed(() => Math.round(Math.max(0, Math.min(1, hud.levelProgress)) * STEPS) / STEPS)
</script>

<style scoped lang="sass">
// Right under the compass strip (owner, 2026-12-27): its distance labels hug the
// strip, and the head's clear rim is all that comes near them (Compass.vue).
.level-track
  --head: clamp(16px, 3.2vmin, 21px)
  position: relative
  display: flex
  align-items: center
  gap: 4px
  width: 72%
  margin: 5px auto 0
  pointer-events: none
.lane
  position: relative
  flex: 1
  height: 3px
  // Room for the head at both ends.
  margin: 0 calc(var(--head) / 2)
  border-radius: 2px
  background: rgba(255, 255, 255, 0.2)
  box-shadow: 0 1px 0 rgba(20, 26, 51, 0.8)
.done
  position: absolute
  inset: 0
  transform-origin: 0 50%
  border-radius: inherit
  background: linear-gradient(90deg, rgba(127, 244, 255, 0.35), #7ff4ff)
  box-shadow: 0 0 6px rgba(127, 244, 255, 0.6)
  transition: transform 0.4s linear
// As wide as the lane, so its share of the way is its shift in per cent.
.walk
  position: absolute
  inset: 0
  transition: transform 0.4s linear
.flux
  position: absolute
  left: 0
  top: 50%
  width: var(--head)
  height: var(--head)
  object-fit: contain
  transform: translate(-50%, -50%)
  filter: drop-shadow(0 1px 0 #141a33) drop-shadow(0 0 3px rgba(127, 244, 255, 0.6))
.goal
  flex: none
.cams
  flex: none
  display: flex
  gap: 3px
.eye
  width: clamp(12px, 2.6vmin, 18px)
  height: auto
  filter: drop-shadow(0 1px 0 #141a33)
  path
    fill: rgba(20, 26, 51, 0.7)
    stroke: rgba(255, 255, 255, 0.45)
    stroke-width: 1.6
  circle
    fill: rgba(255, 255, 255, 0.35)
  &.caught
    path
      fill: #4a1e2a
      stroke: #ff5a6a
    circle
      fill: #ff3048
.steps .done, .steps .walk
  transition: none
@media (prefers-reduced-motion: reduce)
  .done, .walk
    transition: none
</style>
