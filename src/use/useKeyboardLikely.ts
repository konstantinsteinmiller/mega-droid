import { ref } from 'vue'

/**
 * A keyboard is likely: a mouse or trackpad (a fine, hovering pointer), or a
 * key was pressed at some point. The skip buttons name their key (Space) only
 * then; a phone or a tablet sees just the button.
 */
export const keyboardLikely = ref(typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches)

if (typeof window !== 'undefined' && !keyboardLikely.value) {
  const seen = (): void => {
    keyboardLikely.value = true
    window.removeEventListener('keydown', seen, true)
  }
  window.addEventListener('keydown', seen, true)
}
