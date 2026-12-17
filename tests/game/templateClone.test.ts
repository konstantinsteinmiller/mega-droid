// Cached geometry templates are kept as plain BufferGeometry. three's
// `clone()` is `new this.constructor().copy(this)`: on a SphereGeometry it
// first builds a default 32×16 sphere and throws it away. Cloning cached
// spheres that way was most of a tutorial room's build, a 0.3–0.5 s freeze as
// the rooms streamed in after control (2026-12-16).

import { describe, expect, it } from 'vitest'
import { BufferGeometry, SphereGeometry } from 'three'
import { asPlain, paint, sph } from '@/game/models/kit'
import { DECOR, decorParts, type DecorKind } from '@/game/models/decorProps'

describe('geometry templates clone cheaply', () => {
  it('asPlain keeps the shape and drops the generator class', () => {
    const s = paint(new SphereGeometry(1, 12, 8), '#ff0000')
    const p = asPlain(s)
    expect(p.constructor).toBe(BufferGeometry)
    expect(p.getAttribute('position').count).toBe(s.getAttribute('position').count)
    expect(p.getAttribute('color')).toBeTruthy()
    expect(p.index?.count).toBe(s.index?.count)
    // A plain geometry passes through untouched.
    expect(asPlain(p)).toBe(p)
    // A kit sphere is a generator class: the case this exists for.
    expect(asPlain(sph(0.3, 10, 6)).constructor).toBe(BufferGeometry)
  })

  it("every decor prop's clones are plain geometry", () => {
    for (const kind of Object.keys(DECOR) as DecorKind[]) {
      const parts = decorParts(kind)
      for (const g of [...parts.toon, ...parts.glow]) expect(g.constructor, kind).toBe(BufferGeometry)
    }
  })
})
