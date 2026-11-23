<template lang="pug">
  div.circuits.sheet
    div.head
      div.boards
        button.board-btn(
          v-for="b in BOARDS"
          :key="b"
          type="button"
          :class="[b, { on: board === b }]"
          @click="board = b; selected = firstOf(b)"
        ) {{ t(`board.${b}`) }}
      div.chips(:class="{ has: chipsAvailable() > 0 }")
        span.chip-ico
        span {{ t('circuits.chips', { n: chipsAvailable() }) }}
    div.body
      div.grid-wrap
        svg.traces(viewBox="0 0 300 300" preserveAspectRatio="none" aria-hidden="true")
          line(
            v-for="n in nodes.filter(x => x.req)"
            :key="n.id"
            :x1="cx(SKILL_BY_ID[n.req.id].pos[0])"
            :y1="cy(SKILL_BY_ID[n.req.id].pos[1])"
            :x2="cx(n.pos[0])"
            :y2="cy(n.pos[1])"
            :class="{ live: rank(n.req.id) >= n.req.rank }"
          )
        button.node(
          v-for="n in nodes"
          :key="n.id"
          type="button"
          :class="{ sel: selected === n.id, locked: !nodeUnlocked(n, profile.hero.skills, profile.hero.weapons), maxed: rank(n.id) >= n.ranks, owned: rank(n.id) > 0, mod: !!n.mod, ready: !!n.mod && rank(n.id) === 0 && nodeUnlocked(n, profile.hero.skills, profile.hero.weapons) }"
          :style="{ left: (cx(n.pos[0]) / 3) + '%', top: (cy(n.pos[1]) / 3) + '%' }"
          @click="selected = n.id"
        )
          span.n-ico
            GameIcon(:name="n.icon")
          span.pips
            span.pip(v-for="k in n.ranks" :key="k" :class="{ on: k <= rank(n.id) }")
      div.detail(v-if="sel")
        div.d-name(:class="{ mod: !!sel.mod }") {{ t(`skill.${sel.id}.name`) }}
        div.d-rank(v-if="!sel.mod") {{ t('circuits.rank', { n: rank(sel.id), max: sel.ranks }) }}
        div.d-desc {{ t(`skill.${sel.id}.desc`) }}
        div.d-req(v-if="sel.mod && !nodeUnlocked(sel, profile.hero.skills, profile.hero.weapons)")
          | {{ t('circuits.requiresBoss', { name: t('boss.galeMaster') }) }}
        div.d-req(v-else-if="sel.req && !nodeUnlocked(sel, profile.hero.skills)")
          | {{ t('circuits.requires', { name: t(`skill.${sel.req.id}.name`), n: sel.req.rank }) }}
        //- A mod is bought with bolts, once: the price wears the nut.
        button.install.buy(
          v-if="sel.mod"
          type="button"
          :disabled="!canBuyMod(sel, profile.hero.skills, profile.bolts, profile.hero.weapons)"
          @click="install"
        )
          span(v-if="rank(sel.id) >= sel.ranks") {{ t('circuits.maxed') }}
          template(v-else)
            span {{ t('circuits.unlock') }}
            span.cost
              GameIcon.ci(name="nut")
              | {{ sel.mod.bolts }}
        button.install(
          v-else
          type="button"
          :disabled="!canRankUp(sel, profile.hero.skills, chipsAvailable())"
          @click="install"
        )
          span {{ rank(sel.id) >= sel.ranks ? t('circuits.maxed') : t('circuits.install') }}
        //- The price wears the nut, like every price in the Workshop.
        button.respec(v-if="spent > 0" type="button" :disabled="profile.bolts < respecCost(profile.hero.skills)" @click="respec")
          span {{ t('circuits.respec') }}
          span.cost
            GameIcon.ci(name="nut")
            | {{ respecCost(profile.hero.skills) }}
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GameIcon from '@/components/icons/GameIcon.vue'
import { SKILLS, SKILL_BY_ID, BOARDS, nodeUnlocked, canRankUp, canBuyMod, chipsSpent, respecCost, type Board } from '@/game/data/skills'
import { circuitsFocus } from './hubLesson'
import { profile, chipsAvailable, rankUpSkill, respecSkills } from '@/game/state/profile'
import { sfx } from '@/game/audio/sfx'

/**
 * The three circuit boards. Nodes sit on a 3×3 layout with traces from each
 * node's requirement; a trace lights up once the requirement is powered. One
 * Skill Chip per level; tap a node, then Install.
 */
const { t } = useI18n()
const board = ref<Board>('buster')
const firstOf = (b: Board) => SKILLS.find(s => s.board === b)!.id
const selected = ref(firstOf('buster'))
const nodes = computed(() => SKILLS.filter(s => s.board === board.value))
const sel = computed(() => SKILL_BY_ID[selected.value] ?? null)
const rank = (id: string) => profile.hero.skills[id] ?? 0
const spent = computed(() => chipsSpent(profile.hero.skills))
// Opened by Pip's notice: straight onto that node.
watch(circuitsFocus, (id) => {
  const node = id ? SKILL_BY_ID[id] : undefined
  if (!node) return
  board.value = node.board
  selected.value = node.id
  circuitsFocus.value = null
}, { immediate: true })
const cx = (c: number) => 50 + c * 100
const cy = (r: number) => 50 + r * 100
const install = () => {
  if (sel.value && rankUpSkill(sel.value.id)) sfx('levelUp')
  else sfx('denied')
}
const respec = () => {
  if (respecSkills(respecCost(profile.hero.skills))) sfx('uiOpen')
}
</script>

<style scoped lang="sass">
@use './sheet'
@use '@/assets/css/tech' as *
.head
  display: flex
  align-items: center
  justify-content: space-between
  gap: 8px
  flex-wrap: wrap
.boards
  display: flex
  gap: 6px
.board-btn
  min-height: 2.5rem
  padding: 6px 14px
  color: var(--ui-text)
  font-family: var(--font-ui)
  font-weight: 700
  text-transform: uppercase
  letter-spacing: 0.05em
  font-size: clamp(12px, 2.6vmin, 15px)
  opacity: 0.75
  +tech-plate(var(--ui-slate), tech-fill(var(--ui-slate), 20%), 0.5rem, var(--ui-edge), false)
  &.buster
    --plate-edge: #ff9a3c
    --plate-fill: #{tech-fill(#ff9a3c, 30%)}
  &.armor
    --plate-edge: #4fe0a0
    --plate-fill: #{tech-fill(#4fe0a0, 30%)}
  &.core
    --plate-edge: #b98cff
    --plate-fill: #{tech-fill(#b98cff, 30%)}
  &.on
    opacity: 1
    filter: drop-shadow(0 0 0.5em color-mix(in srgb, var(--plate-edge) 60%, transparent))
.chips
  display: flex
  align-items: center
  gap: 6px
  padding: 4px 12px
  font-weight: 700
  +tech-plate(var(--ui-cyan), tech-fill(var(--ui-cyan), 12%), 0.4rem, var(--ui-edge), false)
  font-size: clamp(12px, 2.6vmin, 15px)
  &.has
    color: var(--ui-cyan-hi)
    animation: chip-glow 1.2s ease-in-out infinite
.chip-ico
  width: 14px
  height: 14px
  background: var(--ui-cyan)
  clip-path: polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)
.body
  flex: 1
  min-height: 0
  display: flex
  gap: 12px
  margin-top: 10px
  overflow-y: auto
.grid-wrap
  position: relative
  flex: 0 0 auto
  width: min(46vmin, 300px)
  aspect-ratio: 1
  background: radial-gradient(circle, rgba(36, 58, 99, 0.5), rgba(7, 13, 28, 0.7)), repeating-linear-gradient(0deg, rgba(77, 232, 255, 0.06) 0 1px, transparent 1px 20px), repeating-linear-gradient(90deg, rgba(77, 232, 255, 0.06) 0 1px, transparent 1px 20px)
  border: var(--ui-edge) solid color-mix(in srgb, var(--ui-cyan) 45%, transparent)
.traces
  position: absolute
  inset: 0
  width: 100%
  height: 100%
  line
    stroke: rgba(127, 244, 255, 0.18)
    stroke-width: 6
    stroke-linecap: round
    &.live
      stroke: #7ff4ff
      filter: drop-shadow(0 0 4px #7ff4ff)
.node
  position: absolute
  transform: translate(-50%, -50%)
  width: 26%
  aspect-ratio: 1
  // A node is a round tech plate: a ring in its tone over a deep fill. No
  // clip-path (the selection outline and the pulse ring sit outside it).
  --n-tone: var(--ui-slate)
  box-sizing: border-box
  border-radius: 50%
  border: var(--ui-rim-w) solid var(--n-tone)
  background: tech-fill(var(--n-tone), 18%)
  color: var(--ui-slate-hi)
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  box-shadow: inset 0 0 0.9em color-mix(in srgb, var(--n-tone) 30%, transparent), inset 0 0.12em 0 rgba(255, 255, 255, 0.12)
  &.owned
    --n-tone: var(--ui-cyan)
    color: var(--ui-cyan-hi)
    box-shadow: inset 0 0 0.9em color-mix(in srgb, var(--n-tone) 40%, transparent), 0 0 0.7em color-mix(in srgb, var(--n-tone) 35%, transparent)
  &.maxed
    --n-tone: var(--ui-gold)
    color: var(--ui-gold-hi)
    box-shadow: inset 0 0 0.9em color-mix(in srgb, var(--n-tone) 40%, transparent), 0 0 0.7em color-mix(in srgb, var(--n-tone) 35%, transparent)
  // A mod wears the epic violet (the prototype tier's), and pulses while it
  // can be bought.
  &.mod
    --n-tone: #b46cff
    color: #e7d2ff
  &.mod.ready
    animation: mod-pulse 1.4s ease-in-out infinite
  &.mod.owned
    background: tech-fill(#b46cff, 42%)
  &.locked
    filter: grayscale(0.9) brightness(0.55)
  &.sel
    outline: var(--ui-rim-w) solid var(--ui-gold)
    outline-offset: 2px
@keyframes mod-pulse
  0%, 100%
    box-shadow: 0 0 0 0 rgba(180, 108, 255, 0.7)
  50%
    box-shadow: 0 0 0 9px rgba(180, 108, 255, 0)
@media (prefers-reduced-motion: reduce)
  .node.mod.ready
    animation: none
    outline: 3px solid #d38bff
.d-name.mod
  color: #d38bff
.install.buy
  display: inline-flex
  align-items: center
  gap: 8px
  --plate-edge: #b46cff
  --plate-fill: #{tech-fill(#b46cff, 34%)}
  color: #e7d2ff
.n-ico
  width: 46%
  height: 46%
.pips
  display: flex
  gap: 2px
  margin-top: 2px
.pip
  width: 5px
  height: 5px
  border-radius: 50%
  background: rgba(0, 0, 0, 0.45)
  &.on
    background: #fff
    box-shadow: 0 0 4px #fff
.detail
  flex: 1
  min-width: 140px
  display: flex
  flex-direction: column
  gap: 6px
.d-name
  font-size: clamp(15px, 3.2vmin, 19px)
.d-rank
  font-weight: 700
  font-size: clamp(10px, 2.2vmin, 12px)
  color: var(--ui-cyan-hi)
.d-desc
  font-size: clamp(12px, 2.6vmin, 15px)
  color: var(--ui-text)
  line-height: 1.3
.d-req
  font-size: clamp(11px, 2.4vmin, 13px)
  color: #ff9a8a
.install, .respec
  min-height: 2.5rem
  padding: 8px 14px
  font-family: var(--font-ui)
  font-weight: 700
  text-transform: uppercase
  letter-spacing: 0.05em
  font-size: clamp(13px, 2.8vmin, 16px)
  +tech-plate(var(--ui-cyan), tech-fill(var(--ui-cyan), 26%), 0.55rem)
  &:disabled
    filter: grayscale(0.8) brightness(0.7)
.install
  color: var(--ui-cyan-hi)
.respec
  margin-top: auto
  display: flex
  align-items: center
  justify-content: center
  gap: 8px
  --plate-edge: var(--ui-slate)
  --plate-fill: #{tech-fill(var(--ui-slate), 24%)}
  color: var(--ui-slate-hi)
  font-size: clamp(11px, 2.4vmin, 13px)
.cost
  display: inline-flex
  align-items: center
  gap: 3px
  color: var(--ui-gold)
  // Nested, so it outranks GameIcon's own 100% sizing on specificity.
  .ci
    width: 1.15em
    height: 1.15em
@media (orientation: portrait)
  .body
    flex-direction: column
    align-items: center
  .detail
    width: 100%
@keyframes chip-glow
  50%
    box-shadow: 0 0 12px rgba(127, 244, 255, 0.6)
</style>
