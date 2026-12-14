// ─── Kongregate guest sign-in, for the UI ──────────────────────────────────
//
// Kongregate asks games to offer guests its OWN sign-in / register box
// (`kongregate.services.showRegistrationBox()`, docs: concepts-handling-guests):
// a guest's stats do not count, so a guest earns no leaderboard place and no
// badge. The hub shows a "Sign in" pill while the player is a guest, and the
// plugin's `login` listener resubmits every stat the moment they sign in.
//
// Kept apart from the plugin so a component can import it in EVERY build: the
// plugin is reached only through a dynamic import behind the
// `VITE_APP_KONGREGATE` literal, which folds to `false` elsewhere, so no other
// build carries the plugin, its API URL or the name "Kongregate" in code.

import { computed, ref, watch, type ComputedRef } from 'vue'

const IS_KONGREGATE_BUILD = import.meta.env.VITE_APP_KONGREGATE === 'true'
/** The portal's name for the `{portal}` placeholder. A brand, never
 *  translated, and folded to '' on every other build so their bundles do not
 *  name Kongregate (the locale strings carry only the placeholder). */
const PORTAL_NAME = IS_KONGREGATE_BUILD ? 'Kongregate' : ''

/** The guest-pill condition, filled from the plugin once it is loaded. */
const guestWaiting = ref(false)
let open: (() => void) | null = null
let wired = false

const wire = (): void => {
  if (wired) return
  wired = true
  if (!IS_KONGREGATE_BUILD) return
  void import('@/utils/kongregatePlugin').then((m) => {
    open = m.showKongregateRegistration
    // Ready AND a guest: off kongregate.com the API never connects, so a
    // local preview shows no button that could not do anything.
    const sync = (): void => { guestWaiting.value = m.isKongregateReady.value && m.kongregateIsGuest.value }
    sync()
    watch([m.isKongregateReady, m.kongregateIsGuest], sync)
  })
}

export interface KongregateSignIn {
  /** Show the sign-in pill: Kongregate build, API connected, player a guest. */
  showSignIn: ComputedRef<boolean>
  /** Open Kongregate's sign-in / register box. */
  signIn: () => void
  /** The portal's name, for the `{portal}` placeholder in the pill's label. */
  portal: string
}

export const useKongregateSignIn = (): KongregateSignIn => {
  wire()
  return {
    showSignIn: computed(() => IS_KONGREGATE_BUILD && guestWaiting.value),
    signIn: () => { open?.() },
    portal: PORTAL_NAME
  }
}
