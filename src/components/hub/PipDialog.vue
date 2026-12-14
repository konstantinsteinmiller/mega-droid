<template lang="pug">
  //- Pip's supplies (#173): the lab's rewarded offers, handed out by Pip in
  //- his own dialog — a video for bolts, a video for a Repair Gel on the next
  //- mission (`pipSupplies.ts` for the rules). Opened from the "!" over him.
  //- No CrazyGames banner under it (owner's call, 2026-12-10): the offer is
  //- the ad here, and the dialog stays uncluttered.
  FModal(:model-value="hubDialog.open" :title="t('hub.pip.title')" @update:model-value="(v) => !v && close()")
    div.pip
      div.say {{ t('hub.pip.hello') }}
      //- Bolts: the upgrade top-up, or the supply drop (never both).
      div.row(v-if="sup.adOffer.value === 'upgrade'" data-pip="bolts")
        div.ico.drop
          GameIcon(name="anvil")
        div.info
          div.n {{ t('workshop.upgradeAdName') }}
          div.d {{ t('workshop.upgradeAdDesc') }}
        button.claim(
          type="button"
          :disabled="sup.adInFlight.value"
          :aria-label="t('workshop.dropAria', { n: sup.upgradeAdAmount.value })"
          @click="sup.claimUpgradeAd"
        )
          RewardAdBadge
          span +{{ sup.upgradeAdAmount.value }}
          GameIcon.bi(name="nut")
      div.row(v-else-if="sup.adOffer.value === 'drop'" data-pip="bolts")
        div.ico.drop
          GameIcon(name="gift")
        div.info
          div.n {{ t('workshop.dropName') }}
          div.d {{ t('workshop.dropDesc') }}
          div.c(v-if="sup.dropLeft.value > 0") {{ t('workshop.dropCooldown', { t: mmss(sup.dropLeft.value) }) }}
        button.claim(
          type="button"
          :disabled="sup.dropLeft.value > 0 || sup.adInFlight.value"
          :aria-label="t('workshop.dropAria', { n: sup.dropAmount.value })"
          @click="sup.claimDrop"
        )
          RewardAdBadge
          span +{{ sup.dropAmount.value }}
          GameIcon.bi(name="nut")
      //- Gel for the road.
      div.row.ready(v-if="sup.giftReady.value" data-pip="gel-ready")
        div.ico.gel
          GameIcon(name="flask")
        div.info
          div.n.ok {{ t('hub.gift.ready') }}
          div.d {{ t('hub.gift.readyDesc') }}
      div.row(v-else-if="sup.giftOffer.value" data-pip="gel")
        div.ico.gel
          GameIcon(name="flask")
        div.info
          div.n {{ t('hub.gift.name') }}
          div.d {{ t('hub.gift.desc') }}
        button.claim(
          type="button"
          :disabled="sup.adInFlight.value"
          :aria-label="t('hub.gift.aria')"
          @click="sup.claimGift"
        )
          RewardAdBadge
          span +1
          GameIcon.bi(name="flask")
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import FModal from '@/components/molecules/FModal.vue'
import GameIcon from '@/components/icons/GameIcon.vue'
import RewardAdBadge from '@/components/atoms/RewardAdBadge.vue'
import { hubDialog } from '@/game/state/hubUi'
import { sfx } from '@/game/audio/sfx'
import { usePipSupplies, mmss } from './pipSupplies'

const { t } = useI18n()
const sup = usePipSupplies()
const close = (): void => {
  if (!hubDialog.open) return
  hubDialog.open = false
  sfx('uiClose')
}
</script>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.pip
  display: flex
  flex-direction: column
  gap: 10px
  min-width: min(440px, 80vw)
  color: #fff
  font-family: var(--font-ui)
.say
  padding: 0.65em 1.1em
  color: var(--ui-text)
  font-size: clamp(13px, 2.8vmin, 16px)
  +tech-plate(#b46cff, tech-fill(#b46cff, 22%), 0.6rem, var(--ui-edge), false)
.row
  display: flex
  align-items: center
  gap: 10px
  padding: 12px
  background: rgba(7, 13, 28, 0.55)
  border-inline-start: var(--ui-rim-w) solid var(--ui-slate)
  &.ready
    border-inline-start-color: var(--ui-ok)
.ico
  flex: none
  box-sizing: border-box
  width: 46px
  aspect-ratio: 8 / 7
  height: auto
  padding: 9px 11px
  &.gel
    color: var(--ui-ok-hi)
    +tech-hex(var(--ui-ok), linear-gradient(180deg, #14553c, #0a2530), var(--ui-edge))
  &.drop
    color: var(--ui-gold-hi)
    +tech-hex(var(--ui-gold), linear-gradient(180deg, #5a4308, #2a1d04), var(--ui-edge))
.info
  flex: 1
  min-width: 0
.n
  font-size: clamp(14px, 3vmin, 17px)
  &.ok
    color: var(--ui-ok)
.d
  font-size: clamp(11px, 2.4vmin, 13px)
  color: var(--ui-dim)
.c
  font-size: clamp(11px, 2.4vmin, 13px)
  color: var(--ui-cyan-hi)
.claim
  display: flex
  align-items: center
  gap: 4px
  min-height: 2.5rem
  padding: 8px 16px
  color: var(--ui-cyan-hi)
  font-family: var(--font-ui)
  font-weight: 700
  font-size: 12px
  cursor: pointer
  +tech-plate(var(--ui-cyan), tech-fill(var(--ui-cyan), 26%), 0.5rem, var(--ui-edge), false)
  &:disabled
    filter: grayscale(0.8) brightness(0.7)
.bi
  display: inline-block
  width: 16px
  height: 16px
  vertical-align: -3px
</style>
