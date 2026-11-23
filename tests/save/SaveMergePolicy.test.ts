import { describe, expect, it } from 'vitest'
import {
  applyBonusCoins,
  computeMeta,
  decideMerge,
  parseMeta,
  SAVE_KEYS,
  SCHEMA_VERSION,
  serializeMeta,
  type SaveMeta
} from '@/utils/save/SaveMergePolicy'

// Tiny in-memory snapshot reader used by every test below. Lets each
// scenario describe its localStorage state as a plain object literal.
const reader = (snap: Record<string, string>): { get: (k: string) => string | null } => ({
  get: (k: string) => (k in snap ? snap[k]! : null)
})

// Score formula under test:
//   story × 5000 + level × 1000 + missionsDone × 40 + floor(bolts / 100)
// …and exactly 0 while the save shows no progress at all (level 1, nothing done).
describe('SaveMergePolicy.computeMeta', () => {
  it('returns score=0 for a fresh install (level 1, nothing done)', () => {
    const meta = computeMeta(reader({}), '2026-04-27T10:00:00Z')
    expect(meta).toEqual({
      savedAt: '2026-04-27T10:00:00Z',
      progressScore: 0,
      schemaVersion: SCHEMA_VERSION,
      maxStage: 0
    })
    expect(computeMeta(reader({ [SAVE_KEYS.LEVEL]: '1' })).progressScore).toBe(0)
  })

  it('counts story sectors at 5000 and level at 1000', () => {
    const meta = computeMeta(reader({ [SAVE_KEYS.STORY]: '2', [SAVE_KEYS.LEVEL]: '7' }))
    expect(meta.progressScore).toBe(2 * 5000 + 7 * 1000)
    expect(meta.maxStage).toBe(7)
  })

  it('floors garbage values instead of throwing', () => {
    expect(computeMeta(reader({ [SAVE_KEYS.STORY]: '-3' })).progressScore).toBe(0)
    expect(computeMeta(reader({ [SAVE_KEYS.STORY]: 'abc' })).progressScore).toBe(0)
    expect(computeMeta(reader({ [SAVE_KEYS.LEVEL]: 'x' })).progressScore).toBe(0)
  })

  it('breaks ties between equal story/level saves on missions done', () => {
    const a = computeMeta(reader({ [SAVE_KEYS.LEVEL]: '4', [SAVE_KEYS.QUESTS_DONE]: '12' }))
    const b = computeMeta(reader({ [SAVE_KEYS.LEVEL]: '4', [SAVE_KEYS.QUESTS_DONE]: '3' }))
    expect(a.progressScore).toBe(4000 + 480)
    expect(b.progressScore).toBe(4000 + 120)
    expect(a.progressScore).toBeGreaterThan(b.progressScore)
  })

  it('counts the wallet only by the hundred', () => {
    const meta = computeMeta(reader({ [SAVE_KEYS.COINS]: '999' }))
    // bolts alone are progress, so level 1 counts too
    expect(meta.progressScore).toBe(1000 + 9)
  })

  it('combines every term per the formula', () => {
    const meta = computeMeta(reader({
      [SAVE_KEYS.STORY]: '3',
      [SAVE_KEYS.LEVEL]: '12',
      [SAVE_KEYS.QUESTS_DONE]: '20',
      [SAVE_KEYS.COINS]: '1250'
    }))
    expect(meta.progressScore).toBe(15000 + 12000 + 800 + 12)
    expect(meta.maxStage).toBe(12)
  })

  it('reads the fields out of the consolidated state blob', () => {
    const meta = computeMeta(reader({
      mega_droid_state: JSON.stringify({ [SAVE_KEYS.LEVEL]: 5, [SAVE_KEYS.STORY]: 1 })
    }))
    expect(meta.progressScore).toBe(5000 + 5000)
  })
})

describe('SaveMergePolicy.parseMeta / serializeMeta', () => {
  it('round-trips a valid meta blob', () => {
    const meta: SaveMeta = {
      savedAt: '2026-04-27T18:30:00Z',
      progressScore: 1234,
      schemaVersion: SCHEMA_VERSION,
      maxStage: 4
    }
    expect(parseMeta(serializeMeta(meta))).toEqual(meta)
  })

  it('returns null for null / empty / non-string inputs', () => {
    expect(parseMeta(null)).toBeNull()
    expect(parseMeta(undefined)).toBeNull()
    expect(parseMeta('')).toBeNull()
  })

  it('returns null for malformed JSON', () => {
    expect(parseMeta('{nope')).toBeNull()
  })

  it('returns null when required fields are missing or wrong-typed', () => {
    expect(parseMeta(JSON.stringify({}))).toBeNull()
    expect(parseMeta(JSON.stringify({ savedAt: 'x', progressScore: 'oops', schemaVersion: 1, maxStage: 1 }))).toBeNull()
    expect(parseMeta(JSON.stringify({ savedAt: 'x', progressScore: NaN, schemaVersion: 1, maxStage: 1 }))).toBeNull()
  })
})

describe('SaveMergePolicy.decideMerge', () => {
  const meta = (overrides: Partial<SaveMeta>): SaveMeta => ({
    savedAt: '2026-04-27T12:00:00Z',
    progressScore: 0,
    schemaVersion: SCHEMA_VERSION,
    maxStage: 1,
    ...overrides
  })

  it('returns \'local-only\' when remote is null (network unreachable etc.)', () => {
    expect(decideMerge(meta({ progressScore: 5000 }), null)).toEqual({ kind: 'local-only' })
  })

  it('returns \'remote-only\' when local is null (truly fresh device)', () => {
    expect(decideMerge(null, meta({ progressScore: 5000 }))).toEqual({ kind: 'remote-only' })
  })

  it('returns \'remote-wins\' with bonus when remote score > local score AND local had progress', () => {
    const local = meta({ progressScore: 2000, maxStage: 4 })
    const remote = meta({ progressScore: 8000, maxStage: 12 })
    // bonus = remote.maxStage * 50 = 12 * 50 = 600
    expect(decideMerge(local, remote)).toEqual({ kind: 'remote-wins', bonusCoins: 600 })
  })

  it('returns \'remote-wins\' with NO bonus when local was completely empty (score 0)', () => {
    const local = meta({ progressScore: 0, maxStage: 1 })
    const remote = meta({ progressScore: 8000, maxStage: 12 })
    expect(decideMerge(local, remote)).toEqual({ kind: 'remote-wins', bonusCoins: 0 })
  })

  it('returns \'local-wins\' when local score > remote (player advanced offline)', () => {
    const local = meta({ progressScore: 8000 })
    const remote = meta({ progressScore: 2000 })
    expect(decideMerge(local, remote)).toEqual({ kind: 'local-wins' })
  })

  it('returns \'remote-wins\' (bonus 0) when scores tie but remote savedAt is newer', () => {
    const local = meta({ progressScore: 5000, savedAt: '2026-04-27T10:00:00Z' })
    const remote = meta({ progressScore: 5000, savedAt: '2026-04-27T11:00:00Z' })
    expect(decideMerge(local, remote)).toEqual({ kind: 'remote-wins', bonusCoins: 0 })
  })

  it('returns \'tie-keep-local\' when scores AND timestamps match', () => {
    const local = meta({ progressScore: 5000, savedAt: '2026-04-27T10:00:00Z' })
    const remote = meta({ progressScore: 5000, savedAt: '2026-04-27T10:00:00Z' })
    expect(decideMerge(local, remote)).toEqual({ kind: 'tie-keep-local' })
  })

  it('returns \'tie-keep-local\' when scores match and local savedAt is newer', () => {
    const local = meta({ progressScore: 5000, savedAt: '2026-04-27T11:00:00Z' })
    const remote = meta({ progressScore: 5000, savedAt: '2026-04-27T10:00:00Z' })
    expect(decideMerge(local, remote)).toEqual({ kind: 'tie-keep-local' })
  })

  it('falls back to \'tie-keep-local\' when timestamps are unparseable on a score tie', () => {
    const local = meta({ progressScore: 5000, savedAt: 'garbage' })
    const remote = meta({ progressScore: 5000, savedAt: 'also garbage' })
    expect(decideMerge(local, remote)).toEqual({ kind: 'tie-keep-local' })
  })
})

describe('SaveMergePolicy.applyBonusCoins', () => {
  it('adds the bonus to whatever coin total is in storage', () => {
    expect(applyBonusCoins(reader({ [SAVE_KEYS.COINS]: '300' }), 100)).toBe('400')
  })

  it('treats missing / unparseable coin storage as zero', () => {
    expect(applyBonusCoins(reader({}), 250)).toBe('250')
    expect(applyBonusCoins(reader({ [SAVE_KEYS.COINS]: 'oops' }), 250)).toBe('250')
  })

  it('clamps negative bonuses to zero (defensive)', () => {
    expect(applyBonusCoins(reader({ [SAVE_KEYS.COINS]: '500' }), -100)).toBe('500')
  })
})

describe('SaveMergePolicy reset marker (resetAt)', () => {
  const base = { schemaVersion: 1, savedAt: '2026-09-20T00:00:00.000Z' }
  it('a later reset beats a higher score of the earlier life, in both directions', () => {
    const reset = { ...base, progressScore: 0, maxStage: 0, resetAt: 2000 }
    const old = { ...base, progressScore: 12000, maxStage: 7 }
    expect(decideMerge(reset, old).kind).toBe('local-wins')
    expect(decideMerge(old, reset)).toEqual({ kind: 'remote-wins', bonusCoins: 0 })
  })
  it('equal resets fall back to the score rule', () => {
    const a = { ...base, progressScore: 100, maxStage: 2, resetAt: 2000 }
    const b = { ...base, progressScore: 900, maxStage: 3, resetAt: 2000 }
    expect(decideMerge(a, b).kind).toBe('remote-wins')
  })
  it('computeMeta reads the stamp from the blob and parseMeta keeps it', () => {
    const blob = JSON.stringify({ ma_level: 1, ma_reset_at: 1234 })
    const m = computeMeta({ get: (k) => (k === 'mega_droid_state' ? blob : null) })
    expect(m.resetAt).toBe(1234)
    expect(parseMeta(serializeMeta(m))?.resetAt).toBe(1234)
    expect(computeMeta({ get: () => null }).resetAt).toBeUndefined()
  })
})
