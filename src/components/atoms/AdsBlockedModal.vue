<script setup lang="ts">
// ─── AdsBlockedModal ────────────────────────────────────────────────────
//
// Shown when the player tapped a "watch ad" button and:
//   1. The active ad provider returned `false` (no reward granted), AND
//   2. That provider has detected an ad-blocker is interfering with its
//      ad-fetch chain.
//
// Same component services every ad backend the game ships with
// (CrazyGames, GameDistribution, LevelPlay-on-native, Noop) — each
// provider populates its own `isAdsBlocked` ref via SDK-specific
// detection (CG's `sdk.ad.hasAdblock()`, GD's SDK_ERROR `Blocked:`
// pattern, etc.) and `useAds.showRewardedAd()` is the single seam that
// flips the modal-visible flag. Mounted unconditionally in App.vue;
// visibility is purely reactive on the flag.
//
// Wording is kid-safe because the game targets ages 6+. No mention
// of "ad blocker brand X", no urging to disable site-wide — just a
// gentle "we couldn't show your ad, please allow ads here to earn the
// reward". Adult-audience games can swap copy via a simple text edit.

import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { dismissAdsBlockedModal, isAdsBlockedModalShown } from '@/use/useAds'
import FButton from './FButton.vue'

const { t } = useI18n()

// Hostname surfaced to the player so they know which site to allowlist.
// Falls back gracefully when running in a non-browser context (SSR,
// Node tests, Workers) where `window.location` is not a string.
const host = computed(() => {
  try {
    return window.location.host || 'this game'
  } catch {
    return 'this game'
  }
})
</script>

<template lang="pug">
  Teleport(to="body")
    Transition(
      name="ads-blocked-modal"
      enter-active-class="transition-opacity duration-200 ease-out"
      leave-active-class="transition-opacity duration-150 ease-in"
      enter-from-class="opacity-0"
      leave-to-class="opacity-0"
    )
      //- z-[150]: must sit ABOVE every win/lose reward overlay (FReward
      //- z-[100]) and in-game menu (UpgradesModal z-[101], FSpeechBubble
      //- z-[100]) so the ad-blocker explainer is never buried under the
      //- screen that triggered the rewarded tap. Stays below the boot
      //- loader (FLogoProgress z-[200]), which never coexists with it.
      div.fixed.inset-0.flex.items-center.justify-center.p-4(
        class="z-[150]"
        v-if="isAdsBlockedModalShown"
        @click="dismissAdsBlockedModal"
      )
        //- Backdrop
        div.absolute.inset-0(class="bg-black/70 backdrop-blur-sm")

        //- Card
        div.ab-card(@click.stop)
          div.ab-icon 🛡️
          h2.ab-title {{ t('adsBlocked.title') }}
          p.ab-body {{ t('adsBlocked.body') }}
          p.ab-allow
            | {{ t('adsBlocked.allowPrefix') }}
            |
            span.ab-host {{ host }}
            |
            | {{ t('adsBlocked.allowSuffix') }}
          div.ab-actions
            FButton(:label="t('adsBlocked.gotIt')" @click="dismissAdsBlockedModal")
</template>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.ab-card
  position: relative
  box-sizing: border-box
  width: 100%
  max-width: 28rem
  padding: 1.5rem 1.6rem
  text-align: center
  color: var(--ui-text)
  font-family: var(--font-ui)
  filter: drop-shadow(0 0.5em 1em rgba(0, 0, 0, 0.5))
  +tech-plate(var(--ui-cyan), linear-gradient(180deg, var(--ui-deep-2), var(--ui-deep-3)), 1rem)
.ab-icon
  margin-bottom: 0.4rem
  font-size: 3rem
  line-height: 1
.ab-title
  margin: 0 0 0.5rem
  font-size: 1.5rem
  font-weight: 700
  text-transform: uppercase
  letter-spacing: 0.06em
  color: var(--ui-cyan-hi)
.ab-body
  margin: 0 0 1rem
  color: var(--ui-text)
.ab-allow
  margin: 0 0 1.25rem
  font-size: 0.9rem
  color: var(--ui-dim)
.ab-host
  font-weight: 700
  color: var(--ui-gold-hi)
.ab-actions
  display: flex
  justify-content: center
</style>
