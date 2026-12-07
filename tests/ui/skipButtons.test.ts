// Every cutscene skips the same way (owner, 2026-12-07): one skip button
// (`SkipButton`: the word, the glyph, the Space cap on a desktop only) and
// Space skips each of them.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const src = (p: string): string => readFileSync(p, 'utf8')
const LAYERS = [
  'src/components/story/CutsceneLayer.vue',
  'src/components/story/DebriefLayer.vue',
  'src/components/story/EndingLayer.vue',
  'src/components/story/HubSceneLayer.vue',
  'src/components/hud/ExitSkip.vue'
]

describe('the cutscene skip', () => {
  it('every cutscene uses the one skip button, none draws its own', () => {
    for (const f of LAYERS) {
      const s = src(f)
      expect(s, f).toMatch(/SkipButton[.(]/)
      expect(s, f).not.toMatch(/button\.(skip|cutscene-skip)\b/)
      expect(s, f).not.toMatch(/name="skip-forward"/)
    }
  })

  it('the button names Space only where a keyboard is likely', () => {
    const s = src('src/components/atoms/SkipButton.vue')
    expect(s).toMatch(/KeyCap[^\n]*v-if="keyboardLikely"[^\n]*code="Space"/)
    expect(src('src/use/useKeyboardLikely.ts')).toMatch(/pointer: fine/)
  })

  it('Space skips the debrief, the ending and the Lab scenes (not a line step)', () => {
    for (const f of ['src/components/story/DebriefLayer.vue', 'src/components/story/EndingLayer.vue', 'src/components/story/HubSceneLayer.vue']) {
      const s = src(f)
      const onKey = s.match(/const onKey = [\s\S]*?\n\}\n/)?.[0] ?? ''
      expect(onKey, f).toMatch(/'Space'[\s\S]*skip\(\)/)
      expect(s, f).not.toMatch(/e\.code === 'Space'[^\n]*advance\(\)/)
    }
  })
})
