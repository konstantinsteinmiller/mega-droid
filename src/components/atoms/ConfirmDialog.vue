<template lang="pug">
  Teleport(to="body")
    div.confirm-dialog(role="dialog" aria-modal="true" :aria-label="title" @pointerdown.self="emit('cancel')")
      div.box
        div.title {{ title }}
        p.body
          slot
        div.actions
          FButton(:type="danger ? 'danger' : 'primary'" :label="confirmLabel" @click="emit('confirm')")
          FButton(type="secondary" :label="t('cancel')" @click="emit('cancel')")
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import FButton from './FButton.vue'
import { coverBanners } from '@/use/useAdBanners'

/**
 * A yes-or-no before something that cannot be undone (salvaging an item):
 * the question, what it costs, the action in its own colour, and Cancel.
 * A tap beside the box or Esc cancels; only the button confirms.
 */
defineProps<{ title: string; confirmLabel: string; danger?: boolean }>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()
const { t } = useI18n()
const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape') { e.stopPropagation(); emit('cancel') }
}
// It covers the screen: any ad banner under it is hidden meanwhile.
let uncover: (() => void) | null = null
onMounted(() => { window.addEventListener('keydown', onKey, true); uncover = coverBanners() })
onUnmounted(() => { window.removeEventListener('keydown', onKey, true); uncover?.(); uncover = null })
</script>

<style scoped lang="sass">
@use '@/assets/css/tech' as *
.confirm-dialog
  position: fixed
  inset: 0
  // Above a modal (FModal sits at 110): Options asks before wiping the save.
  z-index: 120
  display: grid
  place-items: center
  padding: 16px
  background: rgba(4, 8, 18, 0.74)
.box
  box-sizing: border-box
  width: min(88vw, 420px)
  padding: 18px 22px
  +tech-plate(var(--ui-cyan), linear-gradient(180deg, var(--ui-deep-2), var(--ui-deep-3)), 0.9rem)
  display: flex
  flex-direction: column
  gap: 12px
  text-align: center
  color: var(--ui-text)
  font-family: var(--font-ui)
.title
  font-size: clamp(17px, 3.6vmin, 22px)
  font-weight: 700
  text-transform: uppercase
  letter-spacing: 0.06em
  color: var(--ui-cyan-hi)
.body
  margin: 0
  color: var(--ui-dim)
  font-size: clamp(13px, 2.8vmin, 16px)
  line-height: 1.35
.actions
  display: flex
  flex-wrap: wrap
  justify-content: center
  gap: 10px
</style>
