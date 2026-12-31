import { reactive, shallowRef } from 'vue'
import type { GameIconName } from '@/components/icons/iconNames'

/**
 * ─── What the lab's rank boards say ──────────────────────────────────────────
 *
 * The hub's Vue layer (`HubBoards.vue`: it has the ranking, the player's name
 * and the language) writes the pages; the lab's boards (`fx/labBoards.ts`)
 * paint them when they change. Every number and word arrives ready to draw.
 *
 * One ranking, honestly shown: the server knows a name, a score (lifetime
 * experience) and a level, so the three boards are its places 1–10, 11–20 and
 * 21–30 (or the ten round the player, once they are on the list further down),
 * never three rankings of which two would be made up.
 */

export interface BoardRow {
  rank: string
  /** 1–3: gold, silver, bronze. */
  medal: number
  name: string
  /** '' where the board has none (a portal's own). */
  level: string
  score: string
  you: boolean
}

export interface BoardPage {
  tone: 'gold' | 'silver' | 'bronze' | 'cyan'
  icon: GameIconName
  title: string
  rows: BoardRow[]
  /** The player's own line at the foot. */
  you: BoardRow | null
  /** Instead of rows: still loading, nobody there yet, not reached. */
  note: string
  /** Only the player's own place (a build without a list to show). */
  place: { rank: string; of: string } | null
}

export interface BoardModel {
  /** Left, middle, right; null: that board stays dark. */
  pages: ReadonlyArray<BoardPage | null>
  /** The columns' names: player, level, score. */
  cols: readonly [string, string, string]
}

/** The pages to paint (null: nothing yet, or locked). */
export const boardModel = shallowRef<BoardModel | null>(null)

export const boardView = reactive({
  /** Which board a tall screen shows (0 left, 1 middle, 2 right). */
  focus: 1,
  /** The screen is tall: one board at a time. */
  single: false
})

/** Rows on a board. */
export const PER_BOARD = 10

/** The three slices of the list (indices into it): its top ten, the next ten,
 *  and the ten after, or the ten round the player (`own`, −1: not on it). */
export const boardSlices = (n: number, own: number): Array<{ from: number; to: number; around: boolean }> => {
  const third = PER_BOARD * 2
  const around = own >= third + PER_BOARD
  const from = around ? Math.min(own - PER_BOARD / 2, Math.max(third, n - PER_BOARD)) : third
  return [
    { from: PER_BOARD, to: Math.min(n, PER_BOARD * 2), around: false },
    { from: 0, to: Math.min(n, PER_BOARD), around: false },
    { from, to: Math.min(n, from + PER_BOARD), around }
  ]
}
