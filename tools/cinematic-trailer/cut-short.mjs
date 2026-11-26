/**
 * The 30 s portrait cut for YouTube Shorts (`pnpm cinematic-trailer --short`):
 * the v2 trailer's score, voices and shots (cut-v2.mjs), recorded again in
 * 720×1280 and cut down to 17.5 bars of 140 BPM = 30.00 s. A Short is judged
 * in its first second, so it opens on a fight, not the slow walk down the hall.
 *
 *   bars  0– 4  the pack blown apart, Vex's roof giving way  (narrator 1)
 *   bars  4– 9  the Blaze Master, a ride, a golem, a Master  (narrator 2)
 *   bars  9–11  the Frost Master falls, its weapon copied    (narrator 4)
 *   bars 11–15  the Grand Master: assembly, prism, core      (Vex, Flux)
 *   + end card  2.5 bars: the logo                           (narrator 6)
 *
 * The score is spliced (`score`): the full-kit body from its bar 4, then its
 * own closing bars under the end card, so it ends and is not just cut off.
 */
import { BPM, BAR_S, VOICE_DIR } from './cut.mjs'
export { BPM, BAR_S, VOICE_DIR }

const vo = (id, beat = 0, gain = 1) => ({ file: `tools/cinematic-trailer/vo-v2/${id}.mp3`, beat, gain })

export const CUT = {
  shots: [
    { id: 'brawl', bars: 2, vo: [vo('n1', 0.5)] },
    { id: 'vex', bars: 2, flash: 0.1 },
    { id: 'blazefight', bars: 2, flash: 0.08, vo: [vo('n2', 0.5)] },
    { id: 'rotor', bars: 1 },
    { id: 'golem', bars: 1 },
    { id: 'volt', bars: 1 },
    { id: 'shatter', bars: 2, flash: 0.12, vo: [vo('n4', 0)] },
    { id: 'gmrise', bars: 2, vo: [{ line: 'vex_laugh_maniacal', beat: 2, gain: 0.7 }] },
    { id: 'prism', bars: 1, flash: 0.12, vo: [vo('f3', 1.5)] },
    { id: 'gmcore', bars: 1, whiteOut: 0.35 }
  ],
  endCard: { bars: 2.5, fadeBars: 1, vo: [vo('n6', -1)] },
  score: [{ fromBar: 4, bars: 15 }, { fromBar: 50, bars: 2.5 }],
  levels: { music: -23, sfx: -16, voice: -15, master: -14, duckDb: 7 }
}
