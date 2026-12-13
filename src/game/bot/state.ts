import { ref } from 'vue'

/**
 * Whether the bot (`bot/index.ts`, loaded on first use) is playing. Its own
 * tiny module so the scene can read it without loading the bot: while it
 * plays, the mouse stays free (no capture, no "click to continue" veil) and
 * Esc / P leave the run going (`views/GameScene.vue`).
 */
export const botActive = ref(false)
