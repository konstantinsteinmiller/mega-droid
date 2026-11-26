/**
 * One shot of the cinematic trailer. Which one comes from `TRAILER_SHOT`
 * (set by tools/cinematic-trailer/make.mjs); the shots themselves live in
 * `_shots.mjs`. `stage` runs in real time and is not recorded; `play` is the
 * shot on camera.
 */
import { SHOTS } from './_shots.mjs'
import { play, startAudioLog } from './_drive.mjs'

/**
 * Portrait takes (the Shorts cut) get a longer lens: the game widens a phone's
 * view to 96° so a player sees to the sides, which leaves every subject tiny
 * on camera. An optical change in the renderer, not a crop: still native sharp.
 * The arm cannon has its own camera and keeps its size.
 */
const PORTRAIT_LENS = 76
const lens = (ctx) => ctx.evaluate((fov) => {
  const m = window.__trailer.m()
  const cam = m?.camera
  if (!cam || cam.aspect >= 1) return
  cam.fov = fov
  cam.updateProjectionMatrix()
  // Particles are sized in pixels from the lens.
  m.fx?.setScale(window.innerHeight * Math.min(2, window.devicePixelRatio), fov)
}, PORTRAIT_LENS)

const shotFor = () => {
  const id = process.env.TRAILER_SHOT
  const shot = SHOTS[id]
  if (!shot) throw new Error(`TRAILER_SHOT=${id ?? '(unset)'} — pick one of: ${Object.keys(SHOTS).join(', ')}`)
  return { id, ...shot }
}

export default {
  id: 'trailer-shot',
  label: 'one trailer shot',

  async setup(ctx) {
    const shot = shotFor()
    ctx.log.step(`shot ${shot.id}`)
    await shot.stage(ctx)
  },

  async record(ctx) {
    const shot = shotFor()
    await lens(ctx)
    await startAudioLog(ctx)
    await shot.play?.(ctx)
    // Whatever is left of the shot plays on; the recorder stops at --duration.
    await play(ctx, ctx.durationMs + 1000)
  }
}
