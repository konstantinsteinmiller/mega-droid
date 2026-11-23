<template lang="pug">
  div.workshop.sheet
    div.scroll
      div.section-title {{ t('workshop.tanks') }}
      div.tank-row
        div.tank-ico
          GameIcon(name="flask")
        div.tank-info
          div.tn {{ t('workshop.tankName') }}
          div.td {{ t('workshop.tankDesc') }}
          div.tc {{ t('workshop.owned', { n: profile.inv.tanks, max: stats.tanksMax }) }}
        button.buy(
          type="button"
          :disabled="profile.bolts < TANK_PRICE || profile.inv.tanks >= stats.tanksMax"
          @click="buyTank"
        )
          GameIcon.bi(name="nut")
          span {{ TANK_PRICE }}
      //- Out of bolts for the next upgrade of the best buster: a rewarded
      //- top-up worth two of its upgrades (Pip's catch-up points here).
      //- One video-for-bolts row at a time: the better of the two (`adOffer`).
      div.tank-row.drop(v-if="adOffer === 'upgrade'" data-lesson="bolts-ad")
        div.tank-ico.drop-ico
          GameIcon(name="anvil")
        div.tank-info
          div.tn {{ t('workshop.upgradeAdName') }}
          div.td {{ t('workshop.upgradeAdDesc') }}
        button.buy.ad(
          type="button"
          :disabled="adInFlight"
          :aria-label="t('workshop.dropAria', { n: upgradeAdAmount })"
          @click="claimUpgradeAd"
        )
          RewardAdBadge
          span +{{ upgradeAdAmount }}
          GameIcon.bi(name="nut")
      div.tank-row.drop(v-if="adOffer === 'drop'" data-lesson="bolts-ad")
        div.tank-ico.drop-ico
          GameIcon(name="gift")
        div.tank-info
          div.tn {{ t('workshop.dropName') }}
          div.td {{ t('workshop.dropDesc') }}
          div.tc(v-if="dropLeft > 0") {{ t('workshop.dropCooldown', { t: mmss(dropLeft) }) }}
        button.buy.ad(
          type="button"
          :disabled="dropLeft > 0 || adInFlight"
          :aria-label="t('workshop.dropAria', { n: dropAmount })"
          @click="claimDrop"
        )
          //- A film clapper for "+60" and the nut: signed, like every reward.
          RewardAdBadge
          span +{{ dropAmount }}
          GameIcon.bi(name="nut")
      div.section-title {{ t('workshop.upgrade') }}
      div.cols
        div.list
          button.row(
            v-for="it in items"
            :key="it.id"
            type="button"
            :class="{ sel: selId === it.id }"
            :style="{ '--rc': RARITY_COLOR[it.rarity] }"
            :data-lesson="it.id === profile.inv.equipped.chest ? 'armor' : undefined"
            @click="selId = it.id"
          )
            span.r-ico
              GameIcon(:name="SLOT_ICON[it.slot]")
            span.r-name {{ t(`item.${it.base}`) }}
              span.r-upg(v-if="it.upg") &nbsp;+{{ it.upg }}
            span.r-eq(v-if="isEquipped(it.id)") ●
        div.detail-col(v-if="selected")
          ItemDetail(:item="selected")
            //- One block: what the upgrade buys, and the button that buys it
            //- (the upgrade tour lights both).
            div.upg-block(data-lesson="upgrade")
              div.upg-line(v-if="selected.slot !== 'chip'")
                span {{ t('workshop.next') }}
                span.v {{ mainStat(selected) }} → {{ nextMain }}
              button.btn.upgrade(
                type="button"
                :disabled="selected.upg >= MAX_UPG || profile.bolts < upgradeCost(selected)"
                @click="upgrade"
              )
                template(v-if="selected.upg >= MAX_UPG") {{ t('workshop.maxed') }}
                template(v-else)
                  | {{ t('workshop.upgradeBtn') }}
                  GameIcon.bi(name="nut")
                  | {{ upgradeCost(selected) }}
              //- Upgraded something not worn: put it on right here (a playtester
              //- looked for this button and had to go to the Hero tab).
              button.btn.equip(v-if="!isEquipped(selected.id)" type="button" @click="equip") {{ t('gear.equip') }}
              div.eq-tag(v-else) {{ t('gear.equipped') }}
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import RewardAdBadge from '@/components/atoms/RewardAdBadge.vue'
import GameIcon from '@/components/icons/GameIcon.vue'
import ItemDetail from './ItemDetail.vue'
import { SLOT_ICON } from './gearFormat'
import { profile, saveProfile, computeStats, isEquipped, upgradeItem, itemById, equipItem } from '@/game/state/profile'
import { currentHub } from '@/game/boot'
import { itemPower, mainStat, upgradeCost, MAX_UPG } from '@/game/data/items'
import { RARITY_COLOR } from '@/game/models/palette'
import { sfx } from '@/game/audio/sfx'
import { usePipSupplies, mmss } from './pipSupplies'
import { workshopSel } from './hubLesson'

/** The Workshop: Repair Tanks, and upgrading gear with bolts (+1 … +10,
 *  +8 % main stat per level). Equipped gear is listed first. */
const { t } = useI18n()
const TANK_PRICE = 150

// The rewarded bolts (the supply drop or the upgrade top-up): Pip's offer,
// shown here too, where the upgrade tour points at it (`pipSupplies.ts`).
const { dropAmount, dropLeft, upgradeAdAmount, adOffer, claimDrop, claimUpgradeAd, adInFlight } = usePipSupplies()
const stats = computed(() => { void profile.hero.skills; return computeStats() })
const items = computed(() => [...profile.inv.items]
  .sort((a, b) => Number(!!isEquipped(b.id)) - Number(!!isEquipped(a.id)) || itemPower(b) - itemPower(a)))
// Shared with the upgrade tour, which points at rows by what is selected.
// Opening the Workshop selects the buster, as it always has.
const selId = workshopSel
selId.value = profile.inv.equipped.buster
const selected = computed(() => itemById(selId.value))
const nextMain = computed(() => {
  const s = selected.value
  if (!s) return 0
  return mainStat({ ...s, upg: Math.min(MAX_UPG, s.upg + 1) })
})
const equip = () => {
  if (!selected.value) return
  equipItem(selected.value.id)
  currentHub()?.refreshHero()
  sfx('weapon')
}
const buyTank = () => {
  if (profile.bolts < TANK_PRICE || profile.inv.tanks >= stats.value.tanksMax) { sfx('denied'); return }
  profile.bolts -= TANK_PRICE
  profile.inv.tanks++
  saveProfile()
  sfx('tank')
}
const upgrade = () => {
  const s = selected.value
  if (s && upgradeItem(s.id, upgradeCost(s), MAX_UPG)) sfx('levelUp')
  else sfx('denied')
}
</script>

<style scoped lang="sass">
@use './sheet'
@use '@/assets/css/tech' as *
.tank-row
  display: flex
  align-items: center
  gap: 10px
  padding: 12px
  background: rgba(7, 13, 28, 0.55)
  border-inline-start: var(--ui-rim-w) solid var(--ui-slate)
.tank-ico
  box-sizing: border-box
  width: 46px
  aspect-ratio: 8 / 7
  height: auto
  padding: 9px 11px
  color: var(--ui-ok-hi)
  +tech-hex(var(--ui-ok), linear-gradient(180deg, #14553c, #0a2530), var(--ui-edge))
.drop
  margin-top: 8px
.drop-ico
  color: var(--ui-gold-hi)
  +tech-hex(var(--ui-gold), linear-gradient(180deg, #5a4308, #2a1d04), var(--ui-edge))
.tank-info
  flex: 1
.tn
  font-size: clamp(14px, 3vmin, 17px)
.td
  font-size: clamp(11px, 2.4vmin, 13px)
  color: var(--ui-dim)
.tc
  font-size: clamp(11px, 2.4vmin, 13px)
  color: var(--ui-cyan-hi)
.buy
  display: flex
  align-items: center
  gap: 4px
  min-height: 2.5rem
  padding: 8px 16px
  color: var(--ui-gold-hi)
  font-family: var(--font-ui)
  font-weight: 700
  font-size: 12px
  text-transform: uppercase
  letter-spacing: 0.05em
  +tech-plate(var(--ui-gold), tech-fill(var(--ui-gold), 26%), 0.5rem, var(--ui-edge), false)
  &:disabled
    filter: grayscale(0.8) brightness(0.7)
  &.ad
    --plate-edge: var(--ui-cyan)
    --plate-fill: #{tech-fill(var(--ui-cyan), 26%)}
    color: var(--ui-cyan-hi)
.bi
  display: inline-block
  width: 16px
  height: 16px
  vertical-align: -3px
.cols
  display: flex
  gap: 10px
.list
  flex: 1
  min-width: 0
  display: flex
  flex-direction: column
  gap: 4px
  max-height: 40vh
  overflow-y: auto
.row
  display: flex
  align-items: center
  gap: 8px
  padding: 6px 10px
  border-inline-start: var(--ui-rim-w) solid var(--rc)
  background: rgba(7, 13, 28, 0.55)
  color: var(--ui-text)
  text-align: left
  font-family: var(--font-ui)
  font-size: clamp(12px, 2.6vmin, 14px)
  &.sel
    background: linear-gradient(90deg, color-mix(in srgb, var(--rc) 28%, transparent), rgba(7, 13, 28, 0.55))
.r-ico
  width: 18px
  height: 18px
  color: var(--rc)
.r-name
  flex: 1
  color: var(--rc)
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis
.r-upg
  color: var(--ui-gold)
.r-eq
  color: var(--ui-ok)
.detail-col
  flex: 1
  min-width: 0
.upg-block
  display: flex
  flex-direction: column
  gap: 8px
.upg-line
  display: flex
  justify-content: space-between
  font-size: clamp(12px, 2.6vmin, 14px)
  .v
    font-weight: 700
    color: var(--ui-ok)
.btn
  min-height: 2.5rem
  padding: 9px 14px
  font-family: var(--font-ui)
  font-weight: 700
  text-transform: uppercase
  letter-spacing: 0.05em
  font-size: clamp(13px, 2.8vmin, 16px)
  +tech-plate(var(--ui-gold), tech-fill(var(--ui-gold), 26%), 0.55rem)
  &:disabled
    filter: grayscale(0.8) brightness(0.7)
.upgrade
  color: var(--ui-gold-hi)
// The Hero tab's equip button, under the upgrade.
.equip
  --plate-edge: var(--ui-cyan)
  --plate-fill: #{tech-fill(var(--ui-cyan), 26%)}
  color: var(--ui-cyan-hi)
.eq-tag
  text-align: center
  font-family: var(--font-ui)
  font-size: clamp(12px, 2.6vmin, 14px)
  color: var(--ui-ok)
@media (orientation: portrait)
  .cols
    flex-direction: column
</style>
