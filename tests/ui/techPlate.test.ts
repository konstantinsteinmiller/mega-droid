// ─── The tech-plate UI material (#205) ───────────────────────────────────────
//
// jsdom cannot see a missing diagonal, so this holds the source: the plate and
// track mixins draw the edge along their cuts (`tech-cut-strokes`), the tokens
// every plate reads exist, and no state rule nested under a `+tech-plate`
// recolours it through `border-color` / `background` (which would leave the cut
// diagonals in the old colour or wipe them off) — states set --plate-edge /
// --plate-fill.

import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(__dirname, '../..')
const read = (p: string): string => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n')

const walk = (dir: string, out: string[] = []): string[] => {
  for (const f of readdirSync(join(root, dir))) {
    const rel = `${dir}/${f}`
    if (statSync(join(root, rel)).isDirectory()) walk(rel, out)
    else if (rel.endsWith('.vue')) out.push(rel)
  }
  return out
}

describe('the tech plate', () => {
  const tech = read('src/assets/css/_tech.sass')

  it('draws the edge along its cuts', () => {
    const plate = tech.slice(tech.indexOf('=tech-plate'), tech.indexOf('=tech-track'))
    const track = tech.slice(tech.indexOf('=tech-track'), tech.indexOf('=tech-fillbar'))
    expect(plate).toContain('tech-cut-strokes(')
    expect(track).toContain('tech-cut-strokes(')
  })

  it('has its tokens on :root', () => {
    const tokens = read('src/assets/css/tokens.sass')
    for (const t of ['--ui-edge', '--ui-rim-w', '--ui-deep-1', '--ui-deep-2', '--ui-deep-3']) {
      expect(tokens, t).toContain(`${t}:`)
    }
  })

  it('is never recoloured by a state through border-color or background', () => {
    const offenders: string[] = []
    for (const file of walk('src/components')) {
      const src = read(file)
      const at = src.indexOf('<style')
      if (at < 0) continue
      const lines = src.slice(at).split('\n')
      lines.forEach((line, i) => {
        const m = /^(\s*)\+tech-plate/.exec(line)
        if (!m) return
        const indent = m[1]!.length
        // The rule that owns the plate: the nearest shallower line above.
        // Its nested `&.state` blocks are the lines below with deeper indent.
        for (let j = i + 1; j < lines.length; j++) {
          const l = lines[j]!
          if (l.trim() === '') continue
          const ind = l.length - l.trimStart().length
          if (ind < indent) break
          if (ind > indent && /^\s*(border-color|background|background-image)\s*:/.test(l)) {
            offenders.push(`${file}:${at ? src.slice(0, at).split('\n').length + j : j}`)
          }
        }
      })
    }
    expect(offenders).toEqual([])
  })
})
