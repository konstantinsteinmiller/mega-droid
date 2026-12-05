// 2.0.2 regression: the canvas's own CSS size rule ended up nested under the
// weak-device `.small-pf` block, so with that mode off the canvas showed at
// its BACKING size (css × dpr). On any screen above 1× the view overflowed
// down-right: the arm cannon went off screen and shots missed the crosshair.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

describe('the game canvas fills its host in CSS pixels', () => {
  it('sizes the canvas under .canvas-host itself, not under a mode class', () => {
    const src = readFileSync('src/views/GameScene.vue', 'utf8').replace(/\r\n/g, '\n')
    const block = src.match(/^\.canvas-host\n((?: {2}.*\n|\/\/.*\n)*)/m)?.[1] ?? ''
    // Only the host's own indented lines (stop at the next top-level rule).
    const own = block.split('\n').filter(l => l.startsWith('  ')).join('\n')
    expect(own).toMatch(/:deep\(canvas\)\n\s{4}display: block\n\s{4}width: 100%\n\s{4}height: 100%/)
  })
})
