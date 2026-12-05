/**
 * Debug labels on the page (the bot's badge, the cheat toast) are for a
 * developer's own machine only: a portal build (CrazyGames QA, production)
 * never shows them, even with a cheat or the bot switched on.
 */
export const isLocalhost = (): boolean => {
  if (typeof location === 'undefined') return false
  const h = location.hostname
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1' || h.endsWith('.localhost')
}
