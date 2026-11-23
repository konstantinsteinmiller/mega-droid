<template lang="pug">
  div.loot(:class="{ compact, up: cmp.upgrade }" :style="{ '--rc': RARITY_COLOR[item.rarity] }")
    span.l-ico
      GameIcon(:name="SLOT_ICON[item.slot]")
    div.l-body
      div.l-head
        span.l-name {{ t(`item.${item.base}`) }}
        span.l-badge(v-if="cmp.upgrade")
          GameIcon(name="up")
          | {{ t('loot.upgrade') }}
      div.l-sub
        span.l-rar {{ t(`rarity.${item.rarity}`) }}
        span.l-lvl {{ t('enemy.level', { n: item.ilvl }) }}
      //- Measured against the equipped piece: say so, or "−28 armour" reads
      //- as the item's own stat (#158).
      div.l-vs(v-if="cmp.vs && chips.shown.length") {{ t('loot.vsEquipped') }}
      ul.l-deltas(v-if="chips.shown.length")
        li(v-for="(l, i) in chips.shown" :key="l.key" :class="{ tail: i === chips.shown.length - 1 && chips.hidden > 0 }")
          span.chip(:class="l.delta > 0 ? 'plus' : 'minus'") {{ formatStatDelta(t, l.key, l.delta, locale) }}
          //- "+n more" kept on the last chip's row: never alone on a line.
          span.chip.more(v-if="i === chips.shown.length - 1 && chips.hidden > 0") {{ t('loot.more', { n: chips.hidden }) }}
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import GameIcon from '@/components/icons/GameIcon.vue'
import { RARITY_COLOR } from '@/game/models/palette'
import { equipped } from '@/game/state/profile'
import { compareItems, deltaChips, rivalFor } from '@/game/data/itemCompare'
import type { Item } from '@/game/data/items'
import { SLOT_ICON, formatStatDelta } from '@/components/hub/gearFormat'

/**
 * A found item at a glance: its slot's icon in its rarity's colour, its name,
 * and what it would change against the piece it would replace (`itemCompare`)
 * — green for more, red for less — with an "Upgrade!" badge when it is better
 * overall. The in-mission loot card and the results screen both show it.
 */
const props = defineProps<{ item: Item; compact?: boolean }>()
const { t, locale } = useI18n()
const cmp = computed(() => compareItems(props.item, rivalFor(props.item, equipped)))
/** Chips shown, gains first; the rest count as "+n more" (the workshop has them all). */
const chips = computed(() => deltaChips(cmp.value, props.compact ? 3 : 4))
</script>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.loot
  display: flex
  align-items: flex-start
  gap: clamp(8px, 2vmin, 12px)
  min-width: 0
.l-ico
  flex: none
  width: clamp(48px, 11vmin, 64px)
  height: clamp(48px, 11vmin, 64px)
  padding: 10px
  box-sizing: border-box
  color: #fff
  filter: drop-shadow(0 0 0.5em color-mix(in srgb, var(--rc) 55%, transparent))
  +tech-plate(var(--rc), tech-fill(var(--rc), 34%), 0.5em, var(--ui-edge), false)
  :deep(.game-icon)
    width: 100%
    height: 100%
.compact .l-ico
  width: clamp(36px, 8vmin, 46px)
  height: clamp(36px, 8vmin, 46px)
  padding: 7px
  filter: none
.l-body
  display: flex
  flex-direction: column
  gap: 2px
  min-width: 0
.l-head
  display: flex
  align-items: center
  flex-wrap: wrap
  gap: 6px
.l-name
  font-size: clamp(15px, 3.4vmin, 20px)
  color: var(--rc)
  text-shadow: var(--ui-text-outline)
  line-height: 1.1
.compact .l-name
  font-size: clamp(13px, 2.8vmin, 16px)
.l-badge
  display: inline-flex
  align-items: center
  gap: 3px
  padding: 2px 9px 2px 5px
  color: #0e2a14
  font-size: clamp(11px, 2.3vmin, 13px)
  font-weight: 700
  white-space: nowrap
  +tech-plate(#3fcf5a, linear-gradient(180deg, #b8ff9a, #3fcf5a), 0.35em, 1px, false)
  :deep(.game-icon)
    width: 1.1em
    height: 1.1em
.l-sub
  display: flex
  gap: 8px
  font-size: clamp(11px, 2.3vmin, 13px)
  color: #cfe0ff
.l-rar
  color: var(--rc)
.l-vs
  margin-top: 4px
  font-size: clamp(10px, 2.1vmin, 12px)
  color: #9fb3d8
  text-transform: uppercase
  letter-spacing: 0.04em
.l-deltas
  display: flex
  flex-wrap: wrap
  gap: 4px
  margin: 4px 0 0
  padding: 0
  list-style: none
  li
    display: flex
    gap: 4px
    white-space: nowrap
  .chip
    padding: 1px 8px
    font-size: clamp(11px, 2.3vmin, 13px)
    line-height: 1.5
    +tech-plate(var(--ui-slate), linear-gradient(180deg, var(--ui-deep-2), var(--ui-deep-3)), 0.35em, 1px, false)
  .plus
    color: #8dff7a
  .minus
    color: #ff8a8a
  .more
    color: #cfe0ff
.l-vs + .l-deltas
  margin-top: 2px
</style>
