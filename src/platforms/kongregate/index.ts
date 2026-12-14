// ─── Kongregate platform module ─────────────────────────────────────────────
//
// Kongregate (kongregate.com, reopened to new games in 2026) hosts the HTML5
// build itself and wraps it in its own page. Its rules shape this build more
// than its SDK does:
//
//   • NO third-party ads and NO in-game ad calls. Kongregate runs the ads
//     around the game frame and shares that revenue. So `hasAds: false`, the
//     Noop provider, and no rewarded button anywhere.
//   • NO outside login, account system or microtransactions. Saves are local.
//   • NO links that leave Kongregate, and every request over HTTPS. The build
//     empties the leaderboard URL, so it makes no external request at all.
//   • Leaderboards and badges come from `stats.submit` (see the plugin).
//
// Heavy code lives in `@/utils/kongregatePlugin` (dynamic import, this build only).

export type { PlatformModule } from '../types'

export {
  kongregatePlugin,
  submitKongregateStats,
  showKongregateRegistration,
  isKongregateReady,
  kongregateIsGuest,
  kongregateUsername,
  KONGREGATE_STATS
} from '@/utils/kongregatePlugin'

export const platform = {
  id: 'kongregate' as const,
  envFlag: 'KONGREGATE',
  capabilities: {
    // No cloud-save API for web games. localStorage in Kongregate's game frame
    // is the save (the default LocalStorageStrategy).
    hasCloudSave: false,
    // Site-level ads only. Nothing in the game may show one.
    hasAds: false,
    // Informational only. NO hostname gate: the frame's own host (Kongregate's
    // game CDN) is not documented, and the preview/sandbox must render too.
    hostnameMatcher: 'kongregate',
    portalEnforcesAgeGate: false,
    childDirectedAdSignal: false,
    needsParentOriginCheck: false
  }
}
