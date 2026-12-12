/**
 * The game's own canvases (a wall screen's caption, `fx/blockScreen.ts`) draw
 * text outside Vue: they read it through this hook, which `main.ts` points at
 * vue-i18n once it exists. Before that (and in tests) a key reads as English
 * from the fallback the caller gives.
 */
type Translate = (key: string) => string

let translate: Translate | null = null

export const setGameTranslator = (fn: Translate): void => {
  translate = fn
}

/** The text of `key` in the player's language, `fallback` without a translator. */
export const gameText = (key: string, fallback: string): string => {
  const s = translate?.(key)
  return s && s !== key ? s : fallback
}
