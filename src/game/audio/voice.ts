import { audio, duckMusic } from './engine'
import { VOICE_FILES } from '../assets/overrides'
import { VOICE_ALIASES } from './voiceAliases'
import { registerOneShotSource } from '@/use/useAssets'
import { englishVoice, hasOwnVoice } from '@/use/useEnglishVoice'

/**
 * ─── Voice-overs ─────────────────────────────────────────────────────────────
 *
 * Atlas, Vex and Gauss speak lines (a speech bubble or caption first; a
 * recorded voice is an optional layer on top), and Flux barks when he is hit
 * (`barks.ts`, no bubble):
 *
 *   public/audio/voice/en/<line id>.ogg     English
 *   public/audio/voice/de/<line id>.ogg     German
 *
 * `<line id>` is the line's i18n key (`atlas.lowHp`, `story.atlas.goodMorning`
 * — voice-todo.md lists every one with its text). German players hear the
 * German files; every other language hears English — the bubble is always in
 * the player's language.
 *
 * It never fails loudly. The build lists the files that exist (see
 * `assets/overrides.ts`), so a missing line is never requested and never
 * logs a 404. A file that fails to fetch or decode is forgotten silently,
 * and that line stays a bubble. Nothing here throws.
 *
 * Voices play on the voice bus, under the same volume, mute, pause and ad
 * gates as every sound; an ad hard-stops one mid-line.
 *
 * Two channels: 'line' (one speaker at a time: a new line cuts the last, and
 * the music steps back) and 'bark' (Flux's yelps: never cut a line, never
 * duck the music, one at a time among themselves).
 */

export type VoiceLang = 'en' | 'de' | 'es' | 'zh' | 'fr'

/** True in the CrazyGames build, which leaves the French and Mandarin voice-overs out. */
export const NO_FR_ZH_VOICE = import.meta.env.VITE_APP_CRAZY_WEB === 'true'

/** The voice language for a UI locale: German, Spanish, French or Mandarin (zh-TW
 *  too: the same spoken language, its subtitles stay Traditional), English
 *  for the rest. */
export const voiceLangFor = (locale: string | null | undefined): VoiceLang => {
  const l = (locale ?? '').toLowerCase()
  if (l.startsWith('de')) return 'de'
  if (l.startsWith('es')) return 'es'
  // The CrazyGames build ships no French or Mandarin files (the portal caps an
  // upload at 1500 files): those players are on the English-voice opt-in.
  if (l.startsWith('zh')) return NO_FR_ZH_VOICE ? 'en' : 'zh'
  if (l.startsWith('fr')) return NO_FR_ZH_VOICE ? 'en' : 'fr'
  return 'en'
}

/** English voice for this locale: its own language, or a player of another
 *  language who said yes to it (`useEnglishVoice`; never assumed). */
export const englishVoiceAllowed = (locale: string, choice: boolean | null = englishVoice.value): boolean =>
  hasOwnVoice(locale) || choice === true

export const currentLocale = (): string => {
  try {
    const g = (window as unknown as { __i18n?: { global?: { locale?: { value?: string } | string } } }).__i18n?.global
    const l = g?.locale
    return typeof l === 'string' ? l : (l?.value ?? 'en')
  } catch { return 'en' }
}

export const voiceLang = (): VoiceLang => voiceLangFor(currentLocale())

/** The file for a line in a language, if one was dropped in. English stands
 *  in for a line that has no file in the player's language yet. A line with
 *  the same words as another plays that line's file (`voiceAliases.ts`): one
 *  recording per sentence. */
export const voiceUrl = (id: string, lang: VoiceLang = voiceLang(), files = VOICE_FILES, aliases = VOICE_ALIASES): string | null => {
  // A language with no voice-over hears English only if the player said yes:
  // otherwise the line is its bubble alone (a null is the silent path).
  if (lang === 'en' && !englishVoiceAllowed(currentLocale())) return null
  const own = (g: VoiceLang) => files.get(g)?.get(aliases[g]?.[id] ?? id)
  return own(lang) ?? (lang !== 'en' ? own('en') ?? null : null)
}

const buffers = new Map<string, AudioBuffer>()
const failed = new Set<string>()
const loading = new Map<string, Promise<AudioBuffer | null>>()

/** Fetch and decode one file (once). Resolves null on any failure, silently. */
const load = (url: string): Promise<AudioBuffer | null> => {
  const hit = buffers.get(url)
  if (hit) return Promise.resolve(hit)
  if (failed.has(url)) return Promise.resolve(null)
  const busy = loading.get(url)
  if (busy) return busy
  const a = audio()
  // No unlocked context yet: try again later (never a failure to remember).
  if (!a) return Promise.resolve(null)
  const p = (async (): Promise<AudioBuffer | null> => {
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error('missing')
      const data = await res.arrayBuffer()
      const buf = await new Promise<AudioBuffer>((resolve, reject) => {
        try {
          const r = a.ctx.decodeAudioData(data, resolve, reject)
          if (r && typeof (r as Promise<AudioBuffer>).then === 'function') (r as Promise<AudioBuffer>).then(resolve, reject)
        } catch (e) { reject(e) }
      })
      buffers.set(url, buf)
      return buf
    } catch {
      failed.add(url)
      return null
    } finally {
      loading.delete(url)
    }
  })()
  loading.set(url, p)
  return p
}

/** Warm the files for these lines (the ones that exist), in the background. */
export const preloadVoices = (ids: readonly string[]): void => {
  for (const id of ids) prefetchVoice(id)
}

export type VoiceState = 'none' | 'loading' | 'ready'

/**
 * Load one line's recording ON DEMAND — called when the line is queued, a
 * moment before its bubble pops — and say where it stands: 'ready' (decoded,
 * it will play), 'loading' (worth a short wait), or 'none' (no file, no
 * audio yet, or it failed: the bubble goes up on its own).
 */
export const prefetchVoice = (id: string): VoiceState => {
  const url = voiceUrl(id)
  if (!url || failed.has(url)) return 'none'
  if (buffers.has(url)) return 'ready'
  if (!loading.has(url)) {
    if (!audio()) return 'none'
    void load(url)
  }
  return loading.has(url) ? 'loading' : buffers.has(url) ? 'ready' : 'none'
}

export type VoiceChannel = 'line' | 'bark'

const current: Record<VoiceChannel, AudioBufferSourceNode | null> = { line: null, bark: null }

/** Stop what a channel is saying (the line by default), if anything. */
export const stopVoice = (channel: VoiceChannel = 'line'): void => {
  try { current[channel]?.stop() } catch { /* already stopped */ }
  current[channel] = null
}

/** Someone is speaking a line right now (barks wait their turn). */
export const isSpeaking = (): boolean => current.line != null

/**
 * Speak a line now, if its file is ready: returns how long it lasts (s), or
 * null when there is no voice for it (no file, not decoded yet, no audio) —
 * the caller shows the bubble either way. A line not decoded yet is fetched
 * for next time. Cuts off what the same channel is still saying: one speaker
 * at a time.
 */
export const playVoice = (id: string, channel: VoiceChannel = 'line'): number | null => {
  try {
    const url = voiceUrl(id)
    if (!url) return null
    const buf = buffers.get(url)
    if (!buf) {
      void load(url)
      return null
    }
    const a = audio()
    if (!a) return null
    stopVoice(channel)
    const src = a.ctx.createBufferSource()
    src.buffer = buf
    src.connect(a.voice)
    src.start()
    // The music steps back while someone speaks (a yelp is too short to matter).
    if (channel === 'line') duckMusic(buf.duration)
    src.onended = () => { if (current[channel] === src) current[channel] = null }
    registerOneShotSource(src)
    current[channel] = src
    return buf.duration
  } catch {
    return null
  }
}

/** The newest line asked of each channel: a late one that was overtaken stays silent. */
const asked: Record<VoiceChannel, number> = { line: 0, bark: 0 }

/**
 * Speak a line that sits on a clock (a cutscene's): `playVoice`, except that
 * a recording still loading starts the moment it has loaded, if that is
 * within `grace` seconds and nothing else was asked for meanwhile. Late by a
 * moment beats a caption with no voice (the intro's "Good morning, Flux"
 * went unvoiced when its file was asked for too late).
 */
export const playVoiceSoon = (id: string, grace = 1.5, channel: VoiceChannel = 'line'): void => {
  const mine = ++asked[channel]
  if (playVoice(id, channel) !== null) return
  const url = voiceUrl(id)
  if (!url) return
  const since = performance.now()
  void load(url).then((buf) => {
    if (buf && asked[channel] === mine && performance.now() - since <= grace * 1000) playVoice(id, channel)
  })
}

/** Test seam. */
export const __resetVoices = (): void => {
  buffers.clear()
  failed.clear()
  loading.clear()
  current.line = null
  current.bark = null
}
