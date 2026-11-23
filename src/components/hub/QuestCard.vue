<template lang="pug">
  div.qcard(:class="{ story, climb }" :style="{ '--c1': SECTOR_COLOR[quest.sector] }")
    //- A story mission wears its Master's face and colour (#103).
    MasterPortrait.q-face(v-if="story" :id="boss" state="next" :size="52")
    div.q-icon(v-else)
      GameIcon(:name="ICON[quest.template]")
    div.q-body
      div.q-title {{ questTitle(t, quest) }}
      div.q-desc {{ t(`quest.desc.${quest.template}`, params) }}
      div.q-meta
        //- A climb ends in a rematch: the boss named on the card, in the
        //- boss's red, so the tower is not read as one more job.
        span.chip.rematch(v-if="climb") {{ t('quest.rematch', { boss: params.boss }) }}
        span.chip.master(v-if="story") {{ params.boss }}
        span.chip.sector {{ t(`sector.${quest.sector}`) }}
        span.chip.lvl {{ t('enemy.level', { n: quest.level }) }}
        span.chip.xp {{ t('combat.xp', { n: quest.reward.xp }) }}
        //- A reward, signed like the XP beside it: a bare "⚡ 140" was read
        //- as a price.
        span.chip.bolt
          | +{{ quest.reward.bolts }}
          GameIcon.mini(name="nut")
    div.q-actions
      //- On a keyboard the key that deploys ("[E] Deploy", as the stations'
      //- "[E] Open"); on touch the play sign.
      button.deploy(type="button" @click="$emit('deploy')")
        KeyCap.k(v-if="keyHint" code="KeyE")
        GameIcon.mini(v-else name="play")
        span {{ t('hub.deploy') }}
      button.reroll(v-if="!story" type="button" :aria-label="t('hub.reroll')" @click="$emit('reroll')")
        GameIcon(name="replay")
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import GameIcon from '@/components/icons/GameIcon.vue'
import KeyCap from '@/components/hud/KeyCap.vue'
import type { Quest } from '@/game/data/quests'
import { QUEST_ICON, questTitle } from './questFormat'
import { SECTOR_COLOR } from '@/game/data/signature'
import { SECTOR_BY_ID } from '@/game/data/regions'
import MasterPortrait from '@/components/atoms/MasterPortrait.vue'
import type { BossId } from '@/game/models/bosses'

const props = defineProps<{ quest: Quest; story?: boolean; keyHint?: boolean }>()
defineEmits<{ deploy: []; reroll: [] }>()
const { t } = useI18n()
const ICON = QUEST_ICON
const boss = computed(() => SECTOR_BY_ID[props.quest.sector].boss as BossId)
/** A Tower Run: its own livery (hazard stripes, a climbing arrow). */
const climb = computed(() => props.quest.template === 'climb')
const params = computed(() => ({
  n: props.quest.count,
  target: props.quest.target
    ? (props.quest.template === 'kill' ? t(`enemyPlural.${props.quest.target}`, props.quest.count) : t(`enemy.${props.quest.target}`))
    : '',
  sector: t(`sector.${props.quest.sector}`),
  boss: t(`boss.${SECTOR_BY_ID[props.quest.sector].boss}`)
}))
</script>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.qcard
  container-type: inline-size
  display: grid
  grid-template-columns: auto 1fr auto
  align-items: center
  gap: 10px
  padding: 14px
  +tech-plate(var(--ui-cyan), linear-gradient(90deg, color-mix(in srgb, var(--c1) 34%, var(--ui-deep-2)), var(--ui-deep-3) 70%), 0.7rem, var(--ui-edge))
  // A story mission: framed in its Master's signature colour.
  &.story
    --plate-edge: var(--c1)
.q-icon
  box-sizing: border-box
  width: clamp(40px, 9vmin, 54px)
  aspect-ratio: 8 / 7
  height: auto
  padding: 9px 12px
  color: var(--ui-cyan-hi)
  +tech-hex(var(--ui-cyan), linear-gradient(180deg, var(--ui-deep-1), var(--ui-deep-3)), var(--ui-edge))
.story .q-icon
  color: #ffb4b4
  --hex-edge: var(--ui-danger)
// The climb: a hazard-striped rim (the tower's ledges) and an amber arrow up.
.qcard.climb
  --plate-edge: #ffc21a
.climb .q-icon
  color: #ffe08a
  --hex-edge: #ffc21a
.chip.rematch
  background: rgba(192, 16, 31, 0.55)
  color: #ffe0e0
.q-title
  font-size: clamp(14px, 3vmin, 18px)
  font-weight: 700
  letter-spacing: 0.04em
  text-shadow: var(--ui-text-outline)
.q-desc
  font-size: clamp(11px, 2.4vmin, 14px)
  color: var(--ui-dim)
  line-height: 1.25
.q-meta
  display: flex
  flex-wrap: wrap
  gap: 4px
  margin-top: 4px
.chip
  display: inline-flex
  align-items: center
  gap: 3px
  padding: 1px 8px
  background: rgba(7, 13, 28, 0.6)
  border-inline-start: var(--ui-edge) solid currentColor
  font-weight: 700
  font-size: clamp(9px, 2vmin, 12px)
  &.xp
    color: #9dff5a
  &.bolt
    color: var(--ui-gold)
  &.lvl
    color: var(--ui-cyan-hi)
.mini
  width: 1.1em
  height: 1.1em
.q-actions
  display: flex
  flex-direction: column
  gap: 6px
  align-items: stretch
.deploy
  display: flex
  align-items: center
  gap: 5px
  min-height: 2.5rem
  padding: clamp(7px, 1.6vmin, 10px) clamp(12px, 2.6vmin, 18px)
  color: var(--ui-gold-hi)
  font-family: var(--font-ui)
  font-weight: 700
  text-transform: uppercase
  letter-spacing: 0.05em
  font-size: clamp(12px, 2.6vmin, 15px)
  +tech-plate(var(--ui-gold), tech-fill(var(--ui-gold), 28%), 0.55rem)
  &:active
    transform: translateY(2px)
.k
  font-size: 0.9em
.reroll
  align-self: center
  width: 30px
  height: 30px
  box-sizing: border-box
  padding: 5px
  color: var(--ui-slate-hi)
  +tech-plate(var(--ui-slate), tech-fill(var(--ui-slate), 22%), 0.4rem, var(--ui-edge), false)
// Narrow card (a phone held upright): the actions drop under the text as a
// full-width row, so the description is not squeezed into a sliver.
@container (max-width: 340px)
  .q-actions
    grid-column: 1 / -1
    flex-direction: row
    align-items: center
  .deploy
    flex: 1
    justify-content: center
</style>
