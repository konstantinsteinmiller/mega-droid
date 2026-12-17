/**
 * ─── Input → intents ─────────────────────────────────────────────────────────
 *
 * Raw pointer / keyboard events are folded into ONE mutable `Input` record the
 * sim reads once per step. Nothing here knows about enemies or the HUD — the
 * sim decides what a tap MEANS (fire vs. walk-to vs. interact); this layer only
 * reports that a tap happened and where.
 *
 * Touch model (Blades + a buster):
 *   • LEFT ~45 % of the screen: a floating joystick spawns under the thumb.
 *     A faint resting stick always sits low on the left (`joyHome*`, placed
 *     by the HUD): a press on it grabs the stick at its centre, so a player
 *     who never discovers "drag anywhere" still finds the movement control.
 *   • RIGHT side: the second stick of an FPS (playtest 2026-10-08). A press
 *     shoots and starts charging whenever play allows a shot (`fireMode`) —
 *     no target needed; a drag looks around and KEEPS the charge (it used to
 *     drop it, so following a machine out of the auto-aim killed every
 *     charge, and out of a fight a press only looked or walked); letting go
 *     fires the charge. A short still tap is also reported (`taps`), for
 *     opening a chest or a door in reach — never to walk: there is no
 *     tap-to-walk, the left stick moves.
 *   • HUD buttons write straight into the record (`blockHeld`, `slideQueued`…),
 *     the FIRE button included — it fires whatever is in fire mode, so a crate
 *     or a barrel can be shot with no machine anywhere near.
 *   • On a phone or tablet (`touchFirst`) the device stays TOUCH whatever
 *     arrives: a mouse is treated as a finger (no capture, no mouse hints) and
 *     a keyboard only adds its keys. The touch HUD never swaps out mid-game.
 *
 * Desktop — a first-person shooter, so the mouse is CAPTURED (pointer lock):
 *   • The first click on the scene captures the mouse (that click fires
 *     nothing). Moving the mouse looks, the left button shoots (hold to
 *     charge, release to fire the charge), the right button blocks.
 *   • WASD moves (↑ / ↓ too), ← / → turn, Space slides (the dodge), 1/2 fire
 *     the special weapons (Q fires the first too, taught beside the 1), H
 *     drinks a tank, E interacts, B beams out, Tab switches target. Shift
 *     still blocks, untaught. Ctrl no longer slides —
 *     Ctrl+W, with W held for walking, closes the tab.
 *   • Esc releases the capture (the browser owns that key while it is
 *     captured); the scene treats a lost capture as "pause".
 *   • Where the capture is refused (a sandboxed embed, an old browser), the
 *     mouse falls back to the touch model: drag to look, click to fire —
 *     every click, in a fight or not (walk-to taps stay a touch thing).
 *
 * Mouse buttons are read from MOUSE events, not pointer events: a second
 * button pressed while the first is held (block while charging) arrives as a
 * `pointermove`, never as a `pointerdown`, by the Pointer Events spec.
 */

import { mobileCheck } from '@/utils/function'
import { actionForCode, codesFor, type Action } from './keyBindings'
import { observeKey } from './keyLabels'

export interface Input {
  // Movement (joystick or keys), x = strafe right, y = forward. |v| ≤ 1.
  moveX: number
  moveY: number
  /** Keyboard turning (← / →): −1..1, + = turn right. */
  turn: number
  /** Accumulated look delta in pixels since last consume. */
  lookDX: number
  lookDY: number
  /** Screen-space taps since last consume (CSS px, relative to the surface). */
  taps: Array<{ x: number; y: number }>
  /** Fire button state (touch press on the right side, the left mouse button). */
  fireHeld: boolean
  firePressed: boolean
  fireReleased: boolean
  /** The press turned into a look drag: drop the charge without firing it. */
  fireCancelled: boolean
  /** Screen position of the current fire press (aim hint for free-aim). */
  fireX: number
  fireY: number
  blockHeld: boolean
  blockPressed: boolean
  slideQueued: boolean
  /** A special weapon's button: 1, 2 the slots, 3 the borrowed weapon. */
  weaponQueued: 0 | 1 | 2 | 3
  tankQueued: boolean
  /** The interact key (F): a chest, a door in a mission; Pip in the lab. */
  interactQueued: boolean
  /** The fire key (E) went down: the lab's talk key, where nothing fires. */
  fireKeyQueued: boolean
  beamQueued: boolean
  swipe: -1 | 0 | 1
  pauseQueued: boolean
  mapQueued: boolean
  /** Any fresh press on the scene this step — a touch, a mouse button, a key
   *  (not a modifier or F-key on its own). A cutscene's skip. */
  anyPressed: boolean
  // Joystick visual state (read by the HUD)
  joyActive: boolean
  joyOriginX: number
  joyOriginY: number
  joyX: number
  joyY: number
  /** The resting stick's centre and grab radius (surface px); 0 radius = none. */
  joyHomeX: number
  joyHomeY: number
  joyHomeR: number
  /** True once the player has provided any real input (onboarding, Poki gate). */
  touched: boolean
  /** A key went down since the input was made (sticky): the coach's "no keys
   *  yet" card (`Coach.keysAlarm`). */
  keyed: boolean
  /** Last input device family, for control hints. */
  device: 'touch' | 'mouse'
  /** Desktop: the mouse is captured — movement looks, the left button fires. */
  locked: boolean
  /** The capture is refused here (or unsupported): the mouse drags to look. */
  lockRefused: boolean
}

/** Best first guess before any pointer event arrives, so the very first
 *  control hint on a phone already names the touch controls. */
const guessDevice = (): Input['device'] => {
  if (typeof navigator !== 'undefined' && mobileCheck()) return 'touch'
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse'
}

/**
 * A phone or tablet: the touch controls are THE controls here, whatever input
 * arrives. The UA check covers phones; `pointer: coarse` with touch points
 * covers an iPad asking for the desktop site. A touch-screen laptop (a fine
 * primary pointer) stays a desktop.
 */
export const touchFirst = (): boolean => {
  if (typeof navigator === 'undefined') return false
  if (mobileCheck()) return true
  return (navigator.maxTouchPoints ?? 0) > 0 &&
    typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
}

/**
 * A mouse event a touch made: the browser's compatibility mousedown / mouseup
 * after a tap. Chrome flags them (`sourceCapabilities.firesTouchEvents`); the
 * time check covers the rest. Read as a real mouse, a long press on the view
 * turned the device to 'mouse' and the touch HUD swapped for the desktop one
 * mid-game (the compatibility events of a press come at its END, past the
 * old 900 ms window from its start).
 */
const fromTouch = (e: MouseEvent, lastTouchAt: number): boolean =>
  (e as MouseEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } }).sourceCapabilities?.firesTouchEvents === true ||
  performance.now() - lastTouchAt < 900

const lockSupported = (): boolean =>
  typeof document !== 'undefined' && 'pointerLockElement' in document &&
  typeof HTMLElement !== 'undefined' && typeof HTMLElement.prototype.requestPointerLock === 'function'

export const createInput = (): Input => ({
  moveX: 0, moveY: 0, turn: 0, lookDX: 0, lookDY: 0, taps: [],
  fireHeld: false, firePressed: false, fireReleased: false, fireCancelled: false, fireX: 0, fireY: 0,
  blockHeld: false, blockPressed: false, slideQueued: false, weaponQueued: 0, tankQueued: false,
  interactQueued: false, fireKeyQueued: false, beamQueued: false, swipe: 0, pauseQueued: false, mapQueued: false, anyPressed: false,
  joyActive: false, joyOriginX: 0, joyOriginY: 0, joyX: 0, joyY: 0, joyHomeX: 0, joyHomeY: 0, joyHomeR: 0,
  // A phone never captures the mouse: there, a mouse is a finger.
  touched: false, keyed: false, device: guessDevice(), locked: false, lockRefused: !lockSupported() || touchFirst()
})

/**
 * Reset the one-shot edges after the sim consumed them.
 *
 * NOT the look deltas: those are applied by the mission's RENDER, which runs
 * after this every frame and zeroes them itself. Clearing them here threw the
 * drag away on every frame that ran a logic step — at 60 Hz nearly all of
 * them — so the camera only moved on the odd step-less frame and felt stuck.
 */
export const consumeEdges = (i: Input): void => {
  i.taps.length = 0
  i.firePressed = false
  i.fireReleased = false
  i.fireCancelled = false
  i.blockPressed = false
  i.slideQueued = false
  i.weaponQueued = 0
  i.tankQueued = false
  i.interactQueued = false
  i.fireKeyQueued = false
  i.beamQueued = false
  i.swipe = 0
  i.pauseQueued = false
  i.mapQueued = false
  i.anyPressed = false
}

export interface InputOptions {
  /** Whether a right-side press should be reported as a FIRE press (combat /
   *  a target in sight) rather than as a look/tap gesture. Read per press. */
  fireMode: () => boolean
  /** Whether capturing the mouse makes sense right now (a mission in play,
   *  nothing on top of it). Read on every click. */
  canLock?: () => boolean
  /** The capture was lost without the game asking (Esc, a system dialog). */
  onLockLost?: () => void
  /** Every capture change: taken, or ended (`asked` = the game released it). */
  onLockChange?: (locked: boolean, asked: boolean) => void
  /** Joystick radius in CSS px. */
  joyRadius?: number
}

const TAP_MAX_MS = 280
const TAP_MAX_MOVE = 14
/** A fire press that travels this far becomes a look drag (px). */
const DRAG_TO_LOOK_MOUSE = 10
const DRAG_TO_LOOK_TOUCH = 16
/** One captured mouse event moving further than this is a platform glitch
 *  (Chrome and Firefox both emit the odd huge `movementX` right after the
 *  capture engages or the window regains focus) — dropped, not applied. */
const LOOK_SPIKE = 280
/** A refused capture this soon after the player released one is the browser's
 *  re-capture cooldown, not a refusal of the feature. */
const RELOCK_COOLDOWN_MS = 2500
/** Keys that are never "a press" for a skip: modifiers, and F1 / F2 (help,
 *  mute), which have their own jobs. */
const NOT_A_PRESS = new Set(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'F1', 'F2'])

// ─── Pointer lock (module state: there is one document) ─────────────────────

let lockEl: HTMLElement | null = null
let releasing = false
let lastUnlockAt = -1e9
let lastLockAt = -1e9
/** The pending request rode a real gesture, and not the post-release
 *  cooldown — so a refusal of it means the platform refuses captures. */
let requestCounts = false

/** The mouse is captured by the game right now. */
export const isPointerLocked = (): boolean =>
  typeof document !== 'undefined' && !!lockEl && document.pointerLockElement === lockEl

/** The capture ended within the last `ms` (so an Esc keydown that arrives
 *  with it is the release, not a second press). */
export const unlockedRecently = (ms = 400): boolean => performance.now() - lastUnlockAt < ms

/** Hand the mouse back (a modal, the hub, an ad). Not treated as "lost". */
export const releasePointerLock = (): void => {
  if (!isPointerLocked()) return
  releasing = true
  document.exitPointerLock()
}

/**
 * Capture the mouse, if the platform allows it. Must run inside a user
 * gesture (a click or a key press, or within a few seconds of one). A refusal
 * right after the player released the capture is Chrome's cooldown, so only
 * a refusal with no recent release switches the mouse to drag-look for good.
 */
export const requestPointerLock = (input: Input): void => {
  const el = lockEl
  if (!el || input.lockRefused || isPointerLocked()) return
  // Without a live gesture (e.g. the pause menu closed by Esc, which is not
  // one) the browser says no by rule; do not ask, and do not count it.
  const activation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation
  if (activation && !activation.isActive) return
  requestCounts = performance.now() - lastUnlockAt >= RELOCK_COOLDOWN_MS
  const refuse = () => {
    if (requestCounts && !isPointerLocked()) input.lockRefused = true
  }
  try {
    const r = (el.requestPointerLock as (o?: unknown) => Promise<void> | void).call(el)
    if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(refuse)
  } catch {
    refuse()
  }
}

const MOVE_ACTIONS = new Set<Action>(['forward', 'back', 'left', 'right', 'turnLeft', 'turnRight'])
export const attachInput = (surface: HTMLElement, input: Input, opts: InputOptions): (() => void) => {
  const keys = new Set<string>()
  /** The order the held keys went down in (a counter, not a clock: two keys can
   *  share a millisecond). Drives "last pressed wins" and the lost-release check. */
  const pressSeq = new Map<string, number>()
  let seq = 0
  let lastCtrlAt = -1e9
  const joyR = opts.joyRadius ?? 56
  let joyId: number | null = null
  let lookId: number | null = null
  let lookStartX = 0
  let lookStartY = 0
  let lookLastX = 0
  let lookLastY = 0
  let lookStartT = 0
  let lookMoved = 0
  let lookIsFire = false
  /** A touch fire press that has started dragging: it looks, charge kept. */
  let fireLooking = false
  /** Unlocked mouse fallback: a left-button press in progress. */
  let mouseDrag = false
  let skipNextLook = false
  /** Last touch press or release: a touch also emits compatibility mouse events. */
  let lastTouchAt = -1e9
  /** Phone / tablet: a mouse is a finger, and the device never turns 'mouse'. */
  const touchOnly = touchFirst()
  /** Pointer events this build reads as touch (see `touchOnly`). */
  const asTouch = (e: PointerEvent) => e.pointerType !== 'mouse' || touchOnly
  lockEl = surface

  const rect = () => surface.getBoundingClientRect()
  /** Any key bound to the action is down (see `keyBindings.ts`). */
  const held = (a: Action): boolean => codesFor(a).some(c => keys.has(c))
  /** Press order of the newest held key bound to the action. */
  const pressedAt = (a: Action): number =>
    Math.max(-1, ...codesFor(a).filter(c => keys.has(c)).map(c => pressSeq.get(c) ?? -1))

  const updateKeysMove = () => {
    if (input.joyActive) return
    let x = 0
    let y = 0
    // Opposite keys: the one pressed LAST wins (hold A, tap D → right; let go
    // of D → straight back to left). Cancelling to a stop made a held key feel
    // dead whenever its opposite was touched.
    const axis = (neg: Action, pos: Action): number => {
      const n = held(neg)
      const p = held(pos)
      if (n && p) return pressedAt(pos) > pressedAt(neg) ? 1 : -1
      return p ? 1 : n ? -1 : 0
    }
    x = axis('left', 'right')
    y = axis('back', 'forward')
    // ← / → TURN: the keyboard-only way to look around (a trackpad player
    // who never finds the drag still has one).
    input.turn = axis('turnLeft', 'turnRight')
    const l = Math.hypot(x, y)
    input.moveX = l > 0 ? x / l : 0
    input.moveY = l > 0 ? y / l : 0
  }

  // ── The look / fire gesture shared by touch and the unlocked mouse ──
  const gestureDown = (x: number, y: number, mouse = false) => {
    lookStartX = lookLastX = x
    lookStartY = lookLastY = y
    lookStartT = performance.now()
    lookMoved = 0
    fireLooking = false
    // A free mouse has no FIRE button of its own: its left click always
    // shoots (a drag still looks). Deciding it by `fireMode` made every click
    // on a sleeping crate golem a walk-to — the tutorial's last room could
    // not be cleared (playtest 2026-10-07).
    lookIsFire = mouse || opts.fireMode()
    if (lookIsFire) {
      input.fireHeld = true
      input.firePressed = true
      input.fireX = x
      input.fireY = y
    }
  }
  const gestureMove = (x: number, y: number, mouse: boolean) => {
    const dx = x - lookLastX
    const dy = y - lookLastY
    lookLastX = x
    lookLastY = y
    lookMoved += Math.abs(dx) + Math.abs(dy)
    if (lookIsFire && !mouse) {
      // Touch: past the drag threshold the press looks too, and the charge
      // stays held (the fire knob's rule, one look rate). The travel so far
      // counts, so the view does not lag the finger.
      if (fireLooking) {
        input.lookDX += dx
        input.lookDY += dy
      } else if (Math.hypot(x - lookStartX, y - lookStartY) > DRAG_TO_LOOK_TOUCH) {
        fireLooking = true
        input.lookDX += x - lookStartX
        input.lookDY += y - lookStartY
      }
      input.fireX = x
      input.fireY = y
    } else if (lookIsFire && Math.hypot(x - lookStartX, y - lookStartY) > DRAG_TO_LOOK_MOUSE) {
      // It is a drag after all: look, and drop the charge unfired. The
      // travel so far counts, so the view does not lag the finger.
      lookIsFire = false
      input.fireHeld = false
      input.fireCancelled = true
      input.lookDX += x - lookStartX
      input.lookDY += y - lookStartY
    } else if (!lookIsFire) {
      input.lookDX += dx
      input.lookDY += dy
    } else {
      input.fireX = x
      input.fireY = y
    }
  }
  const gestureUp = (x: number, y: number) => {
    const dt = performance.now() - lookStartT
    if (lookIsFire) {
      input.fireHeld = false
      input.fireReleased = true
    }
    if (dt < TAP_MAX_MS && lookMoved < TAP_MAX_MOVE) input.taps.push({ x, y })
  }

  // ── Touch / pen: pointer events ──
  const onDown = (e: PointerEvent) => {
    if (!asTouch(e)) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    input.touched = true
    input.device = 'touch'
    input.anyPressed = true
    lastTouchAt = performance.now()
    const r = rect()
    const x = e.clientX - r.left
    const y = e.clientY - r.top
    const leftZone = x < r.width * 0.45
    const onHome = input.joyHomeR > 0 && Math.hypot(x - input.joyHomeX, y - input.joyHomeY) <= input.joyHomeR
    if ((leftZone || onHome) && joyId === null) {
      joyId = e.pointerId
      input.joyActive = true
      // On the resting stick: grab it by its centre, so the first touch is
      // already a push in the finger's direction. Anywhere else: float.
      input.joyOriginX = onHome ? input.joyHomeX : x
      input.joyOriginY = onHome ? input.joyHomeY : y
      input.joyX = 0
      input.joyY = 0
      if (onHome) stickTo(x, y)
      try { surface.setPointerCapture(e.pointerId) } catch { /* ignore */ }
      e.preventDefault()
      return
    }
    if (lookId !== null) return
    lookId = e.pointerId
    gestureDown(x, y)
    try { surface.setPointerCapture(e.pointerId) } catch { /* ignore */ }
    e.preventDefault()
  }

  /** Point the stick at a finger position (surface px). */
  const stickTo = (x: number, y: number) => {
    let dx = x - input.joyOriginX
    let dy = y - input.joyOriginY
    const l = Math.hypot(dx, dy)
    // The base stays LOCKED where the thumb first landed (CG QA: a base that
    // followed the finger read as a broken stick). A thumb past the rim pins
    // the knob to the rim in its direction: full speed, base unmoved.
    if (l > joyR) {
      dx *= joyR / l
      dy *= joyR / l
    }
    input.joyX = dx / joyR
    input.joyY = dy / joyR
    const mag = Math.min(1, Math.hypot(input.joyX, input.joyY))
    // Small dead zone, then an ease so fine steps are possible.
    const dz = 0.12
    const eased = mag < dz ? 0 : Math.pow((mag - dz) / (1 - dz), 1.25)
    const nx = mag > 0 ? input.joyX / mag : 0
    const ny = mag > 0 ? input.joyY / mag : 0
    input.moveX = nx * eased
    input.moveY = -ny * eased
  }

  const onMove = (e: PointerEvent) => {
    if (!asTouch(e)) return
    const r = rect()
    const x = e.clientX - r.left
    const y = e.clientY - r.top
    if (e.pointerId === joyId) {
      stickTo(x, y)
      e.preventDefault()
      return
    }
    if (e.pointerId === lookId) {
      gestureMove(x, y, false)
      e.preventDefault()
    }
  }

  const onUp = (e: PointerEvent) => {
    if (!asTouch(e)) return
    lastTouchAt = performance.now()
    if (e.pointerId === joyId) {
      joyId = null
      input.joyActive = false
      input.moveX = 0
      input.moveY = 0
      updateKeysMove()
      return
    }
    if (e.pointerId === lookId) {
      const r = rect()
      gestureUp(e.clientX - r.left, e.clientY - r.top)
      lookId = null
    }
  }

  // ── Mouse: captured (FPS) or, where refused, drag-to-look ──
  /** Mouse buttons holding block: 1 the middle, 2 the right. */
  let blockButtons = 0
  /** The fire key (E) holds the fire press. */
  let fireKeys = false
  const onMouseDown = (e: MouseEvent) => {
    if (touchOnly || fromTouch(e, lastTouchAt)) return
    input.touched = true
    input.device = 'mouse'
    input.anyPressed = true
    // A mouse press: a stick left behind by a lost touch release lets go.
    if (input.joyActive) { input.joyActive = false; joyId = null; updateKeysMove() }
    // The middle button (the wheel click) blocks too, untaught: an
    // alternative for players whose right button fights a gesture browser.
    // Its press is also what stops autoscroll.
    if (e.button === 1 || e.button === 2) {
      // The press is the game's: no menu, no in-page gesture (hold right +
      // drag down opened a new tab in Opera mid-block). A gesture draws with
      // a free cursor, so a free mouse is captured by this press too, as by a
      // left click; unlike that one, it still blocks. Opera's own gestures
      // never see this cancel: the navigation guard (`useBrowserGuard`) makes
      // their back / close harmless while captured.
      e.preventDefault()
      if (!input.locked && !input.lockRefused && (opts.canLock?.() ?? false)) requestPointerLock(input)
      blockButtons |= e.button === 1 ? 1 : 2
      input.blockHeld = true
      input.blockPressed = true
      return
    }
    if (e.button !== 0) return
    if (input.locked) {
      input.fireHeld = true
      input.firePressed = true
      const r = rect()
      input.fireX = r.width / 2
      input.fireY = r.height / 2
      return
    }
    // Not captured yet: this click captures (and fires nothing).
    if (!input.lockRefused && (opts.canLock?.() ?? false)) {
      requestPointerLock(input)
      return
    }
    const r = rect()
    mouseDrag = true
    gestureDown(e.clientX - r.left, e.clientY - r.top, true)
  }

  const onMouseMove = (e: MouseEvent) => {
    if (touchOnly) return
    if (input.locked) {
      if (skipNextLook) { skipNextLook = false; return }
      const dx = e.movementX || 0
      const dy = e.movementY || 0
      if (Math.abs(dx) > LOOK_SPIKE || Math.abs(dy) > LOOK_SPIKE) return
      input.lookDX += dx
      input.lookDY += dy
      return
    }
    if (!mouseDrag) return
    const r = rect()
    gestureMove(e.clientX - r.left, e.clientY - r.top, true)
  }

  const onMouseUp = (e: MouseEvent) => {
    if (touchOnly || (!input.locked && !mouseDrag && blockButtons === 0 && fromTouch(e, lastTouchAt))) return
    if (e.button === 1 || e.button === 2) {
      // Block stays held while either blocking button still is.
      blockButtons &= ~(e.button === 1 ? 1 : 2)
      if (blockButtons === 0) input.blockHeld = false
      return
    }
    if (e.button !== 0) return
    if (input.locked) {
      if (input.fireHeld) {
        input.fireHeld = false
        input.fireReleased = true
      }
      return
    }
    if (!mouseDrag) return
    mouseDrag = false
    const r = rect()
    gestureUp(e.clientX - r.left, e.clientY - r.top)
  }

  const onLockChange = () => {
    const locked = document.pointerLockElement === surface
    if (locked === input.locked) return
    // A capture that lands while play may not take it — a menu opened between
    // the request and the grant (the pause menu's Abandon, then the results):
    // handed straight back. Kept, it hid the cursor over the results screen
    // and its Continue ignored every click (playtest 2026-10-06).
    if (locked && opts.canLock && !opts.canLock()) {
      document.exitPointerLock()
      return
    }
    input.locked = locked
    if (locked) {
      lastLockAt = performance.now()
      skipNextLook = true
      mouseDrag = false
      input.device = 'mouse'
      opts.onLockChange?.(true, false)
      return
    }
    lastUnlockAt = performance.now()
    // A held charge dies with the capture; the shield drops.
    if (input.fireHeld) {
      input.fireHeld = false
      input.fireCancelled = true
    }
    input.blockHeld = false
    blockButtons = 0
    // Ctrl+Esc (Strg+Esc): the player only wants the mouse back, no pause.
    const asked = releasing || ctrlHeld()
    releasing = false
    opts.onLockChange?.(false, asked)
    if (!asked) opts.onLockLost?.()
  }

  const ctrlHeld = () => keys.has('ControlLeft') || keys.has('ControlRight') ||
    performance.now() - lastCtrlAt < 600

  const onLockError = () => {
    if (requestCounts && !isPointerLocked()) input.lockRefused = true
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
    input.touched = true
    input.keyed = true
    if (!touchOnly) input.device = 'mouse'
    // Every real key teaches the layout its label (`keyLabels.ts`).
    if (!touchOnly) observeKey(e)
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') lastCtrlAt = performance.now()
    if (e.code === 'Escape' && e.ctrlKey) {
      // Ctrl+Esc hands the mouse back without the pause menu (#192).
      if (isPointerLocked()) releasePointerLock()
      e.preventDefault()
      return
    }
    const act = actionForCode(e.code)
    if (!e.repeat && act && !touchOnly) {
      // A key of the game is a fresh start for the movement: a stick whose
      // finger never came up, or a key whose release the browser swallowed,
      // must not keep Flux walking (#192 stuck walk).
      if (input.joyActive) { input.joyActive = false; joyId = null }
      // Only NON-movement keys are dropped here (so W+A then Space still runs
      // and a movement key is never taken away by a guess): a held movement
      // key stays held until ITS keyup, a blur, or the proof below.
      for (const c of [...keys]) {
        const a = actionForCode(c)
        if (!a || !MOVE_ACTIONS.has(a)) { keys.delete(c); pressSeq.delete(c) }
      }
    }
    if (e.repeat) {
      // The OS repeats only the key that went down LAST. A repeat of X while a
      // key pressed AFTER X is still "held" proves that key's keyup was lost
      // (swallowed by a shortcut, a focus flicker, an overlay): drop it. No
      // timer, so a long genuine hold of W with A tapped on top is never touched.
      const mine = pressSeq.get(e.code)
      if (mine !== undefined) {
        {
          let dropped = false
          for (const c of [...keys]) if (c !== e.code && (pressSeq.get(c) ?? -1) > mine) { keys.delete(c); pressSeq.delete(c); dropped = true }
          if (dropped) updateKeysMove()
        }
      }
    } else {
      // A fresh press (of a key we thought held too: its keyup was lost).
      pressSeq.set(e.code, ++seq)
    }
    if (e.repeat && keys.has(e.code)) return
    keys.add(e.code)
    if (!e.repeat && !NOT_A_PRESS.has(e.code)) input.anyPressed = true
    // Through the bindings (`keyBindings.ts`): physical keys, rebindable.
    switch (act) {
      case 'slide':
        input.slideQueued = true
        e.preventDefault()
        break
      case 'block':
        input.blockHeld = true
        input.blockPressed = true
        break
      case 'weapon1':
        input.weaponQueued = 1
        break
      case 'weapon2':
        input.weaponQueued = 2
        break
      case 'weapon3':
        input.weaponQueued = 3
        break
      case 'tank':
        input.tankQueued = true
        break
      case 'interact':
        input.interactQueued = true
        break
      case 'fire':
        // The left button's key: held, it charges; let go, it fires. Aimed
        // through the middle, as a captured mouse is.
        input.fireKeyQueued = true
        fireKeys = true
        if (!input.fireHeld) {
          input.fireHeld = true
          input.firePressed = true
          const r = rect()
          input.fireX = r.width / 2
          input.fireY = r.height / 2
        }
        break
      case 'beam':
        input.beamQueued = true
        break
      case 'target':
        input.swipe = 1
        e.preventDefault()
        break
      case 'map':
        input.mapQueued = true
        break
      case null:
        // P pauses, unless a rebinding gave it an action. Esc does NOT: it is
        // the browser's own fullscreen / mouse-capture exit (portal rule).
        if (e.code === 'KeyP') input.pauseQueued = true
        break
    }
    updateKeysMove()
  }

  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code)
    pressSeq.delete(e.code)
    // macOS never sends the keyup of a key released while Command is down:
    // letting go of Command is the moment to forget every held key.
    if (e.code === 'MetaLeft' || e.code === 'MetaRight') { keys.clear(); pressSeq.clear() }
    if (actionForCode(e.code) === 'block' && !held('block')) input.blockHeld = false
    if (fireKeys && actionForCode(e.code) === 'fire' && !held('fire')) {
      fireKeys = false
      if (input.fireHeld) {
        input.fireHeld = false
        input.fireReleased = true
      }
    }
    updateKeysMove()
  }

  const onVisibility = () => { if (document.hidden) onBlur() }
  const onLostCapture = (e: PointerEvent) => { if (e.pointerId === joyId || e.pointerId === lookId) onUp(e) }

  const onBlur = () => {
    keys.clear()
    pressSeq.clear()
    input.moveX = 0
    input.moveY = 0
    input.turn = 0
    if (input.fireHeld) {
      input.fireHeld = false
      input.fireCancelled = true
    }
    input.blockHeld = false
    blockButtons = 0
    fireKeys = false
    input.joyActive = false
    joyId = null
    lookId = null
    mouseDrag = false
  }

  const onContext = (e: Event) => e.preventDefault()

  surface.addEventListener('pointerdown', onDown, { passive: false })
  surface.addEventListener('pointermove', onMove, { passive: false })
  surface.addEventListener('pointerup', onUp)
  surface.addEventListener('pointercancel', onUp)
  surface.addEventListener('mousedown', onMouseDown)
  document.addEventListener('mousemove', onMouseMove)
  window.addEventListener('mouseup', onMouseUp)
  surface.addEventListener('contextmenu', onContext)
  document.addEventListener('pointerlockchange', onLockChange)
  document.addEventListener('pointerlockerror', onLockError)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  document.addEventListener('visibilitychange', onVisibility)
  surface.addEventListener('lostpointercapture', onLostCapture)

  return () => {
    releasePointerLock()
    if (lockEl === surface) lockEl = null
    surface.removeEventListener('pointerdown', onDown)
    surface.removeEventListener('pointermove', onMove)
    surface.removeEventListener('pointerup', onUp)
    surface.removeEventListener('pointercancel', onUp)
    surface.removeEventListener('mousedown', onMouseDown)
    document.removeEventListener('mousemove', onMouseMove)
    window.removeEventListener('mouseup', onMouseUp)
    surface.removeEventListener('contextmenu', onContext)
    document.removeEventListener('pointerlockchange', onLockChange)
    document.removeEventListener('pointerlockerror', onLockError)
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', onBlur)
    document.removeEventListener('visibilitychange', onVisibility)
    surface.removeEventListener('lostpointercapture', onLostCapture)
  }
}

/** When the capture last engaged (ms, `performance.now()`); for tests / QA. */
export const lastPointerLockAt = (): number => lastLockAt
