// ─── Save merge policy ────────────────────────────────────────────────────
//
// Decides what to do when a hydrate brings back remote data that disagrees
// with the local snapshot. Pure module — no Vue, no I/O, no side effects.
// Strategies call into this; the SaveManager wires the result back into
// localStorage via the LocalStorageAccessor it owns.
//
// Each persisted save now carries a meta blob (`__save_meta__`) alongside
// the player's actual keys. The blob lets the next hydrate score local vs.
// remote and pick a winner deterministically without prompting.
//
// Score formula (Mega Droid):
//   storySectors   × 5000   (Core Masters defeated — the headline number)
// + heroLevel      × 1000
// + missionsDone   ×   40
// + floor(bolts / 100)
//
// Story progress dominates because it is the one thing a player can never
// re-earn quickly; level is next; the mission counter and the wallet only
// break ties between two saves at the same story beat and level.
//
// Conflict policy:
//   - higher score wins
//   - tie on score → newer savedAt wins
//   - same time too → keep local (no needless writes)
//   - if remote wins and local had ANY progress (score > 0), the player
//     gets bonus bolts = winner.maxStage (hero level) × 50 to soften the loss

import { LEVEL_KEY, STORY_KEY, QUESTS_DONE_KEY, BOLTS_KEY, RESET_AT_KEY } from '@/keys'
import { STATE_KEY, STATE_FIELD_PREFIX } from '@/use/useGameState'

/** Where the meta blob is stored in localStorage / on the remote backend.
 *  NOT prefixed with `__save_internal__` — this key needs to round-trip
 *  through the strategy's mirror just like player data. */
export const META_KEY = '__save_meta__'

/** Bumped when the meta blob's shape changes in a non-additive way. */
export const SCHEMA_VERSION = 1

// ─── Game-specific keys the score formula needs to read ────────────────────
//
// Sourced from `src/keys.ts` (single source of truth shared with the
// composables that own these keys). Importing keeps this module pure (no
// Vue imports — `keys.ts` is a flat constants file) AND eliminates the
// drift risk the previous duplicated declaration had.

// ─── Types ─────────────────────────────────────────────────────────────────

export interface SaveMeta {
  /** ISO timestamp of when this save was generated. */
  savedAt: string
  /** Output of the score formula above. */
  progressScore: number
  schemaVersion: number
  /** Hero level the save represents — used to compute the conflict bonus.
   *  (Field name kept from the shared save-layer contract.) */
  maxStage: number
  /**
   * Epoch ms of the save's last "Reset progress" (absent / 0 = never reset).
   * A save from a later reset is a new life and beats any score of an earlier
   * one — otherwise a reset (score 0) would lose every merge against the cloud
   * copy of the run it just wiped.
   */
  resetAt?: number
  /**
   * Cloud `savedAt` for which this client already received the conflict
   * bonus. Prevents repeat farming: if a player force-closes and reopens
   * (cloud unchanged, local possibly cleared), the strategy still sees
   * `remote-wins` would award `+N coins` — but if `bonusReceivedFor`
   * matches the cloud's `savedAt`, the bonus is suppressed because we
   * already paid it out. The flag is written into the META blob and
   * round-trips through cloud + IDB backup, so it survives whichever
   * partition the OS happens to clear.
   *
   * Optional for back-compat with legacy save blobs that predate this
   * field — `parseMeta` accepts records without it.
   */
  bonusReceivedFor?: string
}

/** Narrow read-only view over a localStorage snapshot. */
export interface SnapshotReader {
  get(key: string): string | null
}

/**
 * Hydrate-time merge resolution. The SaveManager's job is to:
 *   - apply the chosen side's keys to local
 *   - if `bonusCoins > 0`, add that to the merged COINS_KEY value
 *   - schedule a flush back to remote when the chosen side is local
 */
export type MergeResolution =
/** Remote had higher progress; overwrite local. Bonus may be 0 if local was empty. */
  | { kind: 'remote-wins'; bonusCoins: number }
  /** Local had higher progress; keep local and push it to remote on next flush. */
  | { kind: 'local-wins' }
  /** Local was empty; remote is the seed. Same as remote-wins but no bonus and no "loss". */
  | { kind: 'remote-only' }
  /** Remote returned no data; nothing to merge. */
  | { kind: 'local-only' }
  /** Both sides identical; keep local, skip the rewrite. */
  | { kind: 'tie-keep-local' }

// ─── Helpers ──────────────────────────────────────────────────────────────

const safeInt = (v: string | null, fallback: number): number => {
  if (v == null) return fallback
  const n = parseInt(v, 10)
  return Number.isFinite(n) ? n : fallback
}

const safeJson = <T>(v: string | null, fallback: T): T => {
  if (v == null) return fallback
  try {
    return JSON.parse(v) as T
  } catch {
    return fallback
  }
}

// ─── Public API ────────────────────────────────────────────────────────────

/**
 * Compute a fresh meta blob from the current localStorage snapshot.
 * Pure — no side effects.
 */
/** Pull a sub-field out of the consolidated `mega_droid_state` blob if present.
 *  Falls through to a top-level read for back-compat with any pre-migration
 *  snapshot that still has individual keys (e.g. the score formula was just
 *  invoked between BlobStorage construction and the first migration write). */
const readField = (read: SnapshotReader, field: string): string | null => {
  const blob = read.get(STATE_KEY)
  if (blob != null) {
    try {
      const parsed = JSON.parse(blob)
      if (parsed && typeof parsed === 'object' && field in parsed) {
        const v = (parsed as Record<string, unknown>)[field]
        if (v == null) return null
        return typeof v === 'string' ? v : JSON.stringify(v)
      }
    } catch { /* fall through to direct read */ }
  }
  return read.get(field)
}

export const computeMeta = (
  read: SnapshotReader,
  savedAt: string = new Date().toISOString()
): SaveMeta => {
  // A brand-new local snapshot (level 1, nothing done) scores exactly 1000 for
  // the level term; `hasProgress` below is what decides "fresh", not zero.
  const level = Math.max(1, safeInt(readField(read, LEVEL_KEY), 1))
  const story = Math.max(0, safeInt(readField(read, STORY_KEY), 0))
  const done = Math.max(0, safeInt(readField(read, QUESTS_DONE_KEY), 0))
  const bolts = Math.max(0, safeInt(readField(read, BOLTS_KEY), 0))
  const hasProgress = level > 1 || story > 0 || done > 0 || bolts > 0

  const progressScore = hasProgress
    ? story * 5000 + level * 1000 + done * 40 + Math.floor(bolts / 100)
    : 0

  const meta: SaveMeta = { savedAt, progressScore, schemaVersion: SCHEMA_VERSION, maxStage: hasProgress ? level : 0 }
  const resetAt = Math.max(0, safeInt(readField(read, RESET_AT_KEY), 0))
  if (resetAt > 0) meta.resetAt = resetAt
  return meta
}

/**
 * Parse a meta blob from a stored value. Returns null for missing /
 * malformed blobs (treat as "no prior meta exists" — typically a save
 * that predates this layer or a value the SDK never wrote).
 */
export const parseMeta = (raw: string | null | undefined): SaveMeta | null => {
  if (!raw) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null
  const m = parsed as Partial<SaveMeta>
  if (
    typeof m.savedAt !== 'string' ||
    typeof m.progressScore !== 'number' || !Number.isFinite(m.progressScore) ||
    typeof m.schemaVersion !== 'number' || !Number.isFinite(m.schemaVersion) ||
    typeof m.maxStage !== 'number' || !Number.isFinite(m.maxStage)
  ) return null
  const out: SaveMeta = {
    savedAt: m.savedAt,
    progressScore: m.progressScore,
    schemaVersion: m.schemaVersion,
    maxStage: m.maxStage
  }
  if (typeof m.resetAt === 'number' && Number.isFinite(m.resetAt) && m.resetAt > 0) {
    out.resetAt = m.resetAt
  }
  if (typeof m.bonusReceivedFor === 'string') {
    out.bonusReceivedFor = m.bonusReceivedFor
  }
  return out
}

export const serializeMeta = (meta: SaveMeta): string => JSON.stringify(meta)

/**
 * Compare local and remote metas, return the resolution.
 *
 * Rules (in order):
 *   1. No remote → 'local-only'
 *   2. No local  → 'remote-only'  (nothing to lose; no bonus needed)
 *   2b. a later `resetAt` wins outright (see `SaveMeta.resetAt`)
 *   3. remote.score > local.score → 'remote-wins' with bonus = remote.maxStage * 50 if local had any progress
 *   4. local.score > remote.score → 'local-wins'
 *   5. Equal scores → newer savedAt wins (no bonus on score-tie wins)
 *   6. Equal everything → 'tie-keep-local'
 */
export const decideMerge = (
  localMeta: SaveMeta | null,
  remoteMeta: SaveMeta | null
): MergeResolution => {
  if (!remoteMeta) return { kind: 'local-only' }
  if (!localMeta) return { kind: 'remote-only' }

  // A later "Reset progress" is a new life: it beats any score of the one it
  // wiped, in either direction (a reset on another device reaches this one too).
  // No bonus — nothing was surpassed, the player chose to start over.
  const lr = localMeta.resetAt ?? 0
  const rr = remoteMeta.resetAt ?? 0
  if (rr > lr) return { kind: 'remote-wins', bonusCoins: 0 }
  if (lr > rr) return { kind: 'local-wins' }

  if (remoteMeta.progressScore > localMeta.progressScore) {
    const bonus = localMeta.progressScore > 0 ? remoteMeta.maxStage * 50 : 0
    return { kind: 'remote-wins', bonusCoins: bonus }
  }
  if (localMeta.progressScore > remoteMeta.progressScore) {
    return { kind: 'local-wins' }
  }

  // Equal scores → newer timestamp wins. No bonus on a score-tie win
  // because no progress was actually surpassed.
  const lt = Date.parse(localMeta.savedAt)
  const rt = Date.parse(remoteMeta.savedAt)
  if (Number.isFinite(rt) && Number.isFinite(lt) && rt > lt) {
    return { kind: 'remote-wins', bonusCoins: 0 }
  }
  return { kind: 'tie-keep-local' }
}

/**
 * Add the bonus to the local bolt total. Returns the new value as a string
 * ready to be written back to BOLTS_KEY. Caller does the write (a stray
 * top-level `ma_bolts` key is folded into the blob by `useGameState`).
 */
export const applyBonusCoins = (read: SnapshotReader, bonus: number): string => {
  const current = safeInt(readField(read, BOLTS_KEY), 0)
  return String(current + Math.max(0, bonus))
}

/** Bonus path: read the bolt total out of the state blob if it exists. */
export const readCoinTotal = (read: SnapshotReader): number => {
  return safeInt(readField(read, BOLTS_KEY), 0)
}

/**
 * Allowlist of keys that participate in the persisted payload.
 *
 * Replacing the old "anything not internal" rule because that let
 * unrelated localStorage entries — vConsole layout, ad-tech experiment
 * flags (`prebid11_*`, `dummy_*_exp`, `li-module-enabled`, `bid_pf_*`),
 * dev toggles, and whatever the next library decides to scribble — get
 * mirrored to the cloud. The CrazyGames Data Module then included all
 * of that in its upload, ballooning the POST body and giving QA a
 * misleading picture of what the game stores.
 *
 * Single-blob model: every persisted gameplay value lives inside the
 * `mega_droid_state` localStorage entry (see `useGameState.ts`). The cloud
 * therefore mirrors exactly TWO keys — the state blob and the meta blob.
 * The pre-rename state key (`LEGACY_KEYS.STATE`) is deliberately NOT payload:
 * it is only ever read and re-filed by the migration (`src/legacyKeys.ts`),
 * never mirrored, so no layer can write the old name back.
 *
 * Individual `ma_*` field keys are also accepted as payload so any stray
 * per-key write (defensive, or a mid-migration snapshot from an older client)
 * round-trips safely instead of being silently dropped.
 */
const PAYLOAD_PREFIXES = [STATE_FIELD_PREFIX] as const

export const isPayloadKey = (key: string): boolean => {
  if (key === META_KEY) return true
  if (key === STATE_KEY) return true
  for (const prefix of PAYLOAD_PREFIXES) {
    if (key.startsWith(prefix)) return true
  }
  return false
}

// Re-exported so tests / other modules don't have to re-declare them.
export const SAVE_KEYS = {
  LEVEL: LEVEL_KEY,
  STORY: STORY_KEY,
  QUESTS_DONE: QUESTS_DONE_KEY,
  /** The currency field — named COINS for the shared save-layer contract. */
  COINS: BOLTS_KEY
} as const
