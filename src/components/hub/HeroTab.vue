<template lang="pug">
  div.hero.sheet
    div.scroll
      //- The name plate: whose panel this is. His name is also a plain word
      //- ("flux"), so it wears his face and says what he is under it.
      div.plate
        span.p-face
          img.fi(:src="FLUX_HEAD" alt="" draggable="false")
        div.p-id
          div.p-name {{ t('hub.tab.hero') }}
          div.p-role {{ t('hero.role') }}
      button.attr-cta(v-if="profile.hero.pendingAttrs > 0" type="button" @click="flow.modal = 'levelUp'")
        | {{ t('hero.attrPending', { n: profile.hero.pendingAttrs }) }}
      div.section-title {{ t('hero.weapons') }}
      div.wslots
        button.wslot(
          v-for="i in [0, 1]"
          :key="i"
          type="button"
          :class="{ on: wSlot === i }"
          :style="profile.hero.slots[i] ? { '--wc': WEAPONS[profile.hero.slots[i]].color } : {}"
          @click="wSlot = i"
        )
          span.ws-orb
          span.ws-name {{ profile.hero.slots[i] ? t(`weapon.${profile.hero.slots[i]}.name`) : t('hero.weaponSlot', { n: i + 1 }) }}
      div.wlist(v-if="profile.hero.weapons.length")
        button.wrow(
          v-for="w in profile.hero.weapons"
          :key="w"
          type="button"
          :style="{ '--wc': WEAPONS[w].color }"
          :class="{ eq: profile.hero.slots.includes(w) }"
          @click="assign(w)"
        )
          span.ws-orb
          span.wr-name {{ t(`weapon.${w}.name`) }}
          span.wr-rank {{ t('hero.weaponRank', { n: weaponRank(profile.hero.weaponXp[w] ?? 0, WEAPONS[w]) }) }}
          span.wr-desc {{ t(`weapon.${w}.desc`) }}
      div.empty-note(v-else) {{ t('hero.noWeapons') }}
      div.slots
        button.slot(
          v-for="s in EQUIP_SLOTS"
          :key="s"
          type="button"
          :class="{ on: slot === s, empty: !equipped(s) }"
          :style="equipped(s) ? { '--rc': RARITY_COLOR[equipped(s)?.rarity ?? 'standard'] } : {}"
          @click="pickSlot(s)"
        )
          span.s-ico
            GameIcon(:name="SLOT_ICON[s]")
          span.s-lvl(v-if="equipped(s)") {{ equipped(s)?.ilvl }}
          span.s-new(v-if="freshIn(s)") !
      div.cols
        div.list
          div.section-title {{ t(`slot.${slotKind(slot)}`) }}
          button.row(
            v-for="it in items"
            :key="it.id"
            type="button"
            :class="{ sel: selId === it.id, eq: isEquipped(it.id) }"
            :style="{ '--rc': RARITY_COLOR[it.rarity] }"
            @click="select(it.id)"
          )
            span.r-name {{ t(`item.${it.base}`) }}
              span.r-upg(v-if="it.upg") &nbsp;+{{ it.upg }}
            span.r-meta {{ t('enemy.level', { n: it.ilvl }) }}
            //- Better than the piece worn: two "Scout Helmet Lv. 1" rows looked
            //- the same until one was opened (playtest 2026-10-06).
            span.r-better(v-if="!isEquipped(it.id) && better(it)" :title="t('loot.upgrade')")
              GameIcon(name="up")
            span.r-tag(v-if="isEquipped(it.id)") {{ t('gear.equipped') }}
            span.r-new(v-else-if="profile.inv.fresh.includes(it.id)") {{ t('gear.new') }}
          div.empty-note(v-if="!items.length") {{ t('gear.emptySlot') }}
        div.detail-col(v-if="selected")
          ItemDetail(:item="selected" :compare="compareTo")
            div.actions
              button.btn.equip(v-if="!isEquipped(selected.id)" type="button" @click="equip") {{ t('gear.equip') }}
              button.btn.unequip(v-else-if="selected.slot === 'chip'" type="button" @click="unequip") {{ t('gear.unequip') }}
              //- What salvaging pays, signed and wearing the nut like every
              //- Bolts reward.
              button.btn.salvage(v-if="!isEquipped(selected.id)" type="button" @click="salvaging = true")
                span {{ t('gear.salvage') }}
                span.gain
                  | +{{ salvageValue(selected) }}
                  GameIcon.bi(name="nut")
      div.section-title {{ t('hero.stats') }}
      div.stats
        div.stat(v-for="s in statRows" :key="s.k" :class="s.dir")
          span.k {{ t(s.k) }}
          span.vals
            span.v(:class="{ old: s.dir }") {{ s.v }}
            //- A piece selected in the list above: what the stat would be with it
            //- on, green where it gains, red where it loses.
            template(v-if="s.dir")
              span.arrow(aria-hidden="true")
              span.v.next {{ s.next }}
              span.d(:aria-label="s.delta") {{ s.delta }}
      div.section-title {{ t('hero.attributes') }}
      div.attrs
        div.attr(v-for="a in ATTRS" :key="a" :class="a")
          GameIcon.ai(:name="ATTR_ICON[a]")
          span.an {{ t(`attr.${a}.name`) }}
          span.av {{ profile.hero.attrs[a] }}
    ConfirmDialog(
      v-if="salvaging && selected"
      :title="t('gear.salvageAsk')"
      :confirm-label="t('gear.salvage')"
      danger
      @confirm="salvage"
      @cancel="salvaging = false"
    ) {{ t('gear.salvageBody', { item: t(`item.${selected.base}`), n: salvageValue(selected) }) }}
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import GameIcon from '@/components/icons/GameIcon.vue'
import ItemDetail from './ItemDetail.vue'
import { SLOT_ICON } from './gearFormat'
import { compareItems, rivalFor } from '@/game/data/itemCompare'
import type { Item } from '@/game/data/items'
import {
  profile, computeStats, armorTotal, equipped, isEquipped, equipItem, unequipChip, salvageItem, markSeen, itemById,
  type EquipSwap
} from '@/game/state/profile'
import { ATTR_ICON, type Attr } from '@/game/data/progression'
import { EQUIP_SLOTS, itemPower, salvageValue, type EquipSlot, type Slot } from '@/game/data/items'
import ConfirmDialog from '@/components/atoms/ConfirmDialog.vue'
import { RARITY_COLOR } from '@/game/models/palette'
import { flow } from '@/game/flow'
import { currentHub } from '@/game/boot'
import { sfx } from '@/game/audio/sfx'
import { saveProfile } from '@/game/state/profile'
import { WEAPONS, weaponRank, type WeaponId } from '@/game/data/weapons'

/**
 * Flux's gear and stats, under his name plate. Six sockets across the top
 * (buster, helmet, chest, boots, two chips); tap one to list what fits it, tap
 * an item to compare it with what is equipped, then Equip or Salvage.
 * Equipping repaints Flux in the lab behind the menu.
 */
/** Flux's head, rendered (the logo's emblem). */
const FLUX_HEAD = `${import.meta.env.BASE_URL}images/logo/mega-droid-emblem-256.webp`
const { t } = useI18n()
const ATTRS: Attr[] = ['hp', 'we', 'power']
const slot = ref<EquipSlot>('buster')
const selId = ref<string | null>(profile.inv.equipped.buster)
const slotKind = (s: EquipSlot): Slot => (s === 'chip1' || s === 'chip2' ? 'chip' : s)
const items = computed(() => profile.inv.items
  .filter(i => i.slot === slotKind(slot.value))
  .sort((a, b) => Number(!!isEquipped(b.id)) - Number(!!isEquipped(a.id)) || itemPower(b) - itemPower(a)))
const selected = computed(() => itemById(selId.value))
const compareTo = computed(() => {
  const s = selected.value
  if (!s || isEquipped(s.id)) return null
  // The piece it would replace (a chip: the weaker socket), as the loot card.
  return rivalFor(s, equipped)
})
const freshIn = (s: EquipSlot) => profile.inv.items.some(i => i.slot === slotKind(s) && profile.inv.fresh.includes(i.id))

const pickSlot = (s: EquipSlot) => {
  slot.value = s
  selId.value = profile.inv.equipped[s] ?? items.value[0]?.id ?? null
  sfx('uiClick')
}
/** Better overall than the piece it would replace (the loot card's own test). */
const better = (it: Item): boolean => compareItems(it, rivalFor(it, equipped)).upgrade

const select = (id: string) => {
  selId.value = id
  markSeen(id)
  sfx('uiClick')
  // Its card and the Equip button into view: on a small phone they sat below
  // the fold, and the tap seemed to do nothing (playtest 2026-10-06).
  void nextTick(() => document.querySelector('.detail-col .actions')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
}
const equip = () => {
  if (!selected.value) return
  const socket = slot.value === 'chip1' || slot.value === 'chip2' ? slot.value : undefined
  equipItem(selected.value.id, socket)
  currentHub()?.refreshHero()
  sfx('weapon')
}
const unequip = () => {
  const s = selected.value ? isEquipped(selected.value.id) : null
  if (s === 'chip1' || s === 'chip2') unequipChip(s)
  sfx('uiClick')
}
/** Salvage asks first: the item is gone for good (a playtest note). */
const salvaging = ref(false)
const salvage = () => {
  salvaging.value = false
  const s = selected.value
  if (!s) return
  if (salvageItem(s.id, salvageValue(s))) {
    sfx('bolt')
    selId.value = items.value[0]?.id ?? null
  }
}

// ── Special weapon loadout ──
const wSlot = ref<0 | 1>(0)
const assign = (w: WeaponId) => {
  const slots = profile.hero.slots
  const other = wSlot.value === 0 ? 1 : 0
  if (slots[other] === w) slots[other] = slots[wSlot.value]
  slots[wSlot.value] = w
  saveProfile()
  currentHub()?.refreshHero()
  sfx('weapon')
}

const pct = (v: number) => `${Math.round(v * 100)}%`
/** The Systems rows: the stats as worn, and — with an unworn piece selected in
 *  the list — what each would become with it on (`dir` up / down, the new
 *  value, the signed change). Higher is better for every one of them. */
const statRows = computed(() => {
  void profile.level
  void profile.inv.equipped
  const sel = selected.value
  const swap = sel && !isEquipped(sel.id)
    ? { slot: sel.slot === 'chip' ? (slot.value === 'chip2' ? 'chip2' : 'chip1') : sel.slot, id: sel.id } as EquipSwap
    : undefined
  const rowsOf = (sw?: EquipSwap) => {
    const s = computeStats(undefined, sw)
    return [
      { k: 'hero.stat.hp', n: s.maxHp, text: String(s.maxHp) },
      { k: 'hero.stat.we', n: s.maxWe, text: String(s.maxWe) },
      { k: 'hero.stat.power', n: s.maxPower, text: String(s.maxPower) },
      { k: 'hero.stat.damage', n: Math.round(s.busterDmg * s.pelletMul), text: String(Math.round(s.busterDmg * s.pelletMul)) },
      { k: 'hero.stat.charge', n: Math.round(s.busterDmg * 4 * s.chargeDmgMul), text: String(Math.round(s.busterDmg * 4 * s.chargeDmgMul)) },
      { k: 'hero.stat.armor', n: armorTotal(sw), text: String(armorTotal(sw)) },
      { k: 'hero.stat.crit', n: Math.round(s.critChance * 100), text: pct(s.critChance) },
      { k: 'hero.stat.tanks', n: 0, text: `${profile.inv.tanks}/${s.tanksMax}` }
    ]
  }
  const now = rowsOf()
  const after = swap ? rowsOf(swap) : null
  return now.map((r, i) => {
    const a = after?.[i]
    const d = a ? a.n - r.n : 0
    if (!a || d === 0) return { k: r.k, v: r.text, dir: '', next: '', delta: '' }
    // Percent rows (crit) read as points: "+5%".
    const unit = r.text.endsWith('%') ? '%' : ''
    return { k: r.k, v: r.text, dir: d > 0 ? 'up' : 'down', next: a.text, delta: `${d > 0 ? '+' : '−'}${Math.abs(d)}${unit}` }
  })
})
</script>

<style scoped lang="sass">
@use './sheet'
@use '@/assets/css/tech' as *
// The name plate: a pearl portrait disc with his face glyph (the hub tab's
// glyph), the name in the display face and what he is under it. It scrolls
// away with the panel, so it costs short landscape nothing once read.
.plate
  flex: 0 0 auto
  display: flex
  align-items: center
  gap: clamp(8px, 1.8vmin, 12px)
  padding: clamp(4px, 1vmin, 7px) 14px clamp(4px, 1vmin, 7px) clamp(5px, 1vmin, 8px)
  background: linear-gradient(90deg, rgba(77, 232, 255, 0.22), rgba(77, 232, 255, 0) 85%)
  border-inline-start: var(--ui-rim-w) solid var(--ui-cyan)
.p-face
  flex: 0 0 auto
  display: grid
  place-items: center
  width: clamp(34px, 8vmin, 50px)
  aspect-ratio: 8 / 7
  // His head in a hexagon socket.
  +tech-hex(var(--ui-cyan), linear-gradient(180deg, var(--ui-deep-1), var(--ui-deep-3)), var(--ui-edge))
  // Flux's head, rendered: the logo's emblem, not a drawn icon.
  position: relative
  .fi
    position: absolute
    inset: 10% 12% 6%
    width: 76%
    height: 84%
    object-fit: contain
.p-id
  display: flex
  flex-direction: column
  // Each line as wide as its text: a right-to-left descriptor stays next
  // to the name instead of flying to the far edge.
  align-items: flex-start
  min-width: 0
.p-name
  font-family: var(--font-ui)
  font-size: clamp(18px, 4.4vmin, 28px)
  line-height: 1
  letter-spacing: 0.08em
  text-transform: uppercase
  font-weight: 700
  color: var(--ui-text)
  text-shadow: var(--ui-text-outline), 0 0 12px rgba(77, 232, 255, 0.55)
.p-role
  margin-top: 3px
  font-family: var(--font-ui)
  font-size: clamp(10px, 2.3vmin, 13px)
  line-height: 1.15
  color: var(--ui-cyan-hi)
.attr-cta
  padding: 10px 14px
  color: var(--ui-gold-hi)
  font-family: var(--font-ui)
  font-weight: 700
  text-transform: uppercase
  letter-spacing: 0.05em
  font-size: clamp(13px, 2.8vmin, 16px)
  +tech-plate(var(--ui-gold), tech-fill(var(--ui-gold), 28%), 0.55rem, var(--ui-edge), false)
  animation: cta 1.2s ease-in-out infinite
.wslots
  display: grid
  grid-template-columns: 1fr 1fr
  gap: 8px
.wslot
  display: flex
  align-items: center
  gap: 8px
  padding: 8px 12px
  color: var(--ui-text)
  font-family: var(--font-ui)
  font-weight: 700
  font-size: clamp(12px, 2.6vmin, 15px)
  +tech-plate(var(--wc, var(--ui-slate)), tech-fill(var(--wc, var(--ui-slate)), 14%), 0.5rem, var(--ui-edge), false)
  &.on
    --plate-edge: var(--ui-gold)
    --plate-fill: #{tech-fill(var(--ui-gold), 22%)}
.ws-orb
  flex: 0 0 auto
  width: 20px
  height: 20px
  border-radius: 50%
  background: radial-gradient(circle, #fff 0%, var(--wc, var(--ui-slate)) 70%)
  box-shadow: 0 0 8px var(--wc, transparent)
.wlist
  display: flex
  flex-direction: column
  gap: 4px
.wrow
  display: grid
  grid-template-columns: auto 1fr auto
  align-items: center
  gap: 2px 8px
  padding: 6px 10px
  border-inline-start: var(--ui-rim-w) solid var(--wc)
  background: rgba(7, 13, 28, 0.55)
  color: var(--ui-text)
  text-align: left
  font-family: var(--font-ui)
  &.eq
    background: linear-gradient(90deg, color-mix(in srgb, var(--wc) 22%, transparent), rgba(7, 13, 28, 0.55))
.wr-name
  font-size: clamp(12px, 2.6vmin, 15px)
.wr-rank
  font-weight: 700
  font-size: clamp(9px, 2vmin, 11px)
  color: var(--ui-gold)
.wr-desc
  grid-column: 2 / 4
  font-size: clamp(10px, 2.2vmin, 12px)
  color: var(--ui-dim)
// Six tiles always share the card's width: `minmax(0, 1fr)` lets a column
// shrink below its content's size (plain `1fr` cannot, and the sixth tile ran
// off the card on an iPad — CG QA).
.slots
  display: grid
  grid-template-columns: repeat(6, minmax(0, 1fr))
  gap: clamp(4px, 1vmin, 8px)
.slot
  position: relative
  min-width: 0
  aspect-ratio: 1
  color: var(--ui-text)
  padding: 0
  // The glyph is centred by the grid, not by percentage heights (which an
  // aspect-ratio box does not resolve in Safari: the icon sat low).
  display: grid
  place-items: center
  --slot-tone: var(--rc, var(--ui-slate))
  // The "new" dot hangs off the corner, which a clip-path here would cut: the
  // plate is a pseudo-element behind the content.
  isolation: isolate
  &::before
    content: ''
    position: absolute
    inset: 0
    z-index: -1
    pointer-events: none
    +tech-plate(var(--slot-tone), tech-fill(var(--slot-tone), 14%), 0.5rem, var(--ui-edge), false)
  &.on::before
    --plate-edge: var(--ui-text)
    --plate-fill: #{tech-fill(var(--ui-cyan), 34%)}
  &.empty
    color: #5d6a82
.s-ico
  display: block
  width: 62%
  aspect-ratio: 1
  height: auto
  :deep(svg), :deep(.game-icon)
    display: block
    width: 100%
    height: 100%
.s-lvl
  position: absolute
  right: 2px
  bottom: 1px
  font-weight: 700
  font-size: 9px
.s-new
  position: absolute
  right: -5px
  top: -6px
  width: 16px
  height: 16px
  border-radius: 50%
  background: var(--ui-danger)
  border: 2px solid var(--ui-ink)
  font-size: 9px
  line-height: 12px
.cols
  display: flex
  gap: 10px
.list
  flex: 1
  min-width: 0
  display: flex
  flex-direction: column
  gap: 4px
.row
  display: flex
  align-items: center
  gap: 8px
  padding: 7px 10px
  border-inline-start: var(--ui-rim-w) solid var(--rc)
  background: rgba(7, 13, 28, 0.55)
  color: var(--ui-text)
  text-align: left
  font-family: var(--font-ui)
  font-size: clamp(12px, 2.6vmin, 14px)
  &.sel
    background: linear-gradient(90deg, color-mix(in srgb, var(--rc) 28%, transparent), rgba(7, 13, 28, 0.55))
.r-name
  color: var(--rc)
  flex: 1
  min-width: 0
  overflow: hidden
  text-overflow: ellipsis
  white-space: nowrap
.r-upg
  color: var(--ui-gold)
.r-meta
  font-weight: 700
  font-size: 0.75em
  color: var(--ui-cyan-hi)
.r-tag
  font-size: 0.75em
  color: var(--ui-ok)
.r-better
  display: inline-flex
  width: 1.1em
  height: 1.1em
  color: var(--ui-ok)
.r-new
  font-size: 0.7em
  padding: 1px 6px
  font-weight: 700
  +tech-plate(var(--ui-danger), tech-fill(var(--ui-danger), 55%), 0.25rem, 1px, false)
.empty-note
  color: #7f8ba3
  font-size: clamp(12px, 2.6vmin, 14px)
.detail-col
  flex: 1
  min-width: 0
.actions
  display: flex
  gap: 8px
  flex-wrap: wrap
.btn
  flex: 1
  min-height: 2.5rem
  padding: 8px 12px
  color: var(--ui-text)
  font-family: var(--font-ui)
  font-weight: 700
  text-transform: uppercase
  letter-spacing: 0.05em
  font-size: clamp(12px, 2.6vmin, 15px)
  +tech-plate(var(--ui-cyan), tech-fill(var(--ui-cyan), 26%), 0.5rem)
  &:active
    transform: translateY(2px)
.equip
  color: var(--ui-cyan-hi)
.unequip
  --plate-edge: var(--ui-slate)
  --plate-fill: #{tech-fill(var(--ui-slate), 24%)}
  color: var(--ui-slate-hi)
.salvage
  display: inline-flex
  align-items: center
  justify-content: center
  gap: 6px
  --plate-edge: #ff9a3c
  --plate-fill: #{tech-fill(#ff9a3c, 26%)}
  color: #ffd2a0
.gain
  display: inline-flex
  align-items: center
  gap: 2px
  // Nested, so it outranks GameIcon's own 100% sizing on specificity.
  .bi
    width: 1.05em
    height: 1.05em
.stats
  display: grid
  grid-template-columns: repeat(2, 1fr)
  gap: 4px 12px
  padding: 8px 12px
  background: rgba(7, 13, 28, 0.55)
  border-inline-start: var(--ui-rim-w) solid var(--ui-slate)
.stat
  display: flex
  justify-content: space-between
  align-items: baseline
  gap: 8px
  font-size: clamp(12px, 2.6vmin, 15px)
.k
  color: var(--ui-dim)
.vals
  display: inline-flex
  align-items: baseline
  justify-content: flex-end
  flex-wrap: wrap
  gap: 0 0.4em
.v
  font-weight: 700
  color: var(--ui-cyan-hi)
// A piece is selected: the stat as worn fades back, the one it would become
// is coloured — green gains, red loses — with the signed change after it.
.v.old
  color: var(--ui-dim)
  font-weight: 500
.arrow
  align-self: center
  width: 0
  height: 0
  border-block: 0.32em solid transparent
  border-inline-start: 0.45em solid var(--ui-dim)
[dir="rtl"] .arrow
  transform: scaleX(-1)
.d
  font-size: 0.82em
  font-weight: 700
  padding: 0 0.4em
  border-radius: 0
.stat.up
  .v.next, .d
    color: var(--ui-ok)
  .d
    background: color-mix(in srgb, var(--ui-ok) 16%, transparent)
  .arrow
    border-inline-start-color: var(--ui-ok)
.stat.down
  .v.next, .d
    color: var(--ui-danger-hi)
  .d
    background: color-mix(in srgb, var(--ui-danger) 18%, transparent)
  .arrow
    border-inline-start-color: var(--ui-danger)
.stat.up, .stat.down
  .k
    color: var(--ui-text)
.attrs
  display: grid
  grid-template-columns: repeat(3, 1fr)
  gap: 8px
.attr
  display: flex
  align-items: center
  gap: 6px
  padding: 8px 12px
  font-size: clamp(12px, 2.6vmin, 14px)
  font-weight: 700
  +tech-plate(var(--ui-slate), tech-fill(var(--ui-slate), 20%), 0.5rem, var(--ui-edge), false)
  &.hp
    --plate-edge: var(--ui-danger)
    --plate-fill: #{tech-fill(var(--ui-danger), 40%)}
  &.we
    --plate-edge: var(--ui-blue)
    --plate-fill: #{tech-fill(var(--ui-blue), 40%)}
  &.power
    --plate-edge: var(--ui-ok)
    --plate-fill: #{tech-fill(var(--ui-ok), 34%)}
.ai
  width: 20px
  height: 20px
.av
  margin-left: auto
  font-weight: 700
@media (orientation: portrait)
  .cols
    flex-direction: column
// A phone on its side: the plate is one slim line, the gear tiles stop at a
// thumb's width, so the list and the item card come up into view.
@media (orientation: landscape) and (max-height: 540px)
  .plate
    padding: 2px 10px 2px 2px
  .p-face
    width: 32px
  .p-id
    flex-direction: row
    align-items: baseline
    gap: 8px
  .p-name
    font-size: 18px
  .p-role
    margin-top: 0
    font-size: 11px
  .slots
    grid-template-columns: repeat(6, minmax(0, 46px))
  // Half a narrow column: the name gets the row's whole first line (the
  // level and the equipped tag beside it squeezed it to "Stan…"), the level
  // and the tag go under it.
  .row
    flex-wrap: wrap
    row-gap: 2px
  .r-name
    flex-basis: 100%
    white-space: normal
    line-height: 1.15
    hyphens: auto
@keyframes cta
  50%
    transform: scale(1.03)
</style>
