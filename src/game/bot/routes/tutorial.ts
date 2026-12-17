import type { Ctx, Task } from '../ctx'
import { BotStuck } from '../ctx'
import { afterBoss, fightBoss } from './boss'
import { hud } from '../../state/hud'
import { CELL, cellCenter } from '../../world/levelGen'
import { floorAt } from '../../world/nav'
import { roomAt } from '../../sim/lessons'

/**
 * ─── Wake-Up Call: the tutorial, then the Scrapper ───────────────────────────
 *
 * The game tells the way itself: `walk.goal()` says where to walk next and
 * what is there (its lessons, in order), so this route only has to do what
 * each kind of goal needs — the same as a player following the yellow
 * chevrons. It works from any state: it reads the goal afresh every turn.
 */
/**
 * The cliff hall (#215): shoot the blue drone across the pit from the near
 * ledge, wait for the decks to slide out, wall-kick up the first tower (the
 * slide, facing its wall), walk the deck and the ramp down to the far ledge.
 * Does nothing outside the hall, or once the player is across.
 */
function* crossCliff(c: Ctx): Task {
  const m = c.m
  const t = m.map.terrain
  const d = t?.drawbridges?.[0]
  if (!t || !d) return
  const row = Math.floor(c.p.z / CELL) * m.map.w + Math.floor(c.p.x / CELL)
  if (m.map.room[row] !== d.room || c.p.x > cellCenter(d.i)) return
  const deckX = cellCenter(d.i + 1)
  const deckZ = cellCenter(d.j)
  const out = () => floorAt(m.nav, deckX, deckZ) > 1
  if (!out()) {
    // From the ledge's edge, level with the drone.
    const drone = m.enemies.find(e => e.kind === 'heli' && e.hold && e.room === d.room)
    if (!drone) { yield* c.wait(0.3); return }
    yield* c.goto(cellCenter(d.i - 1), d.drone.z, { tol: 0.8 })
    c.log('cliff: shooting the blue drone')
    for (let n = 0; n < 400 && drone.state !== 'dead'; n++) {
      c.shootOnce(drone)
      yield
      m.input.fireHeld = false
      m.input.fireReleased = true
      yield
      yield
      yield
    }
    yield* c.until(out, 8, 'the deck to slide out')
  }
  // The first tower: the foot of its shaft, facing its wall.
  const L = t.ladders.find(l => l.kick)!
  yield* c.goto(cellCenter(L.i), cellCenter(L.j), { tol: 0.4 })
  // Up against the wall (the kick wants him within a stride of it), facing it.
  const wallX = L.di > 0 ? (L.i + 1) * CELL : L.di < 0 ? L.i * CELL : cellCenter(L.i)
  const wallZ = L.dj > 0 ? (L.j + 1) * CELL : L.dj < 0 ? L.j * CELL : cellCenter(L.j)
  for (let n = 0; n < 120 && Math.abs((c.p.x - wallX) * L.di + (c.p.z - wallZ) * L.dj) > 0.45; n++) {
    c.p.yaw = Math.atan2(-L.di, -L.dj)
    c.steer(c.p.x + L.di * 2, c.p.z + L.dj * 2, 0.5)
    yield
  }
  c.stop()
  c.p.yaw = Math.atan2(-L.di, -L.dj)
  yield
  c.log('cliff: wall-kick')
  c.slide()
  yield* c.until(() => c.p.ladder < 0 && c.p.ground && c.p.y > L.y1 - 0.3, 6, 'the kick to reach the tower top')
  // Along the deck and down the ramp, level with the deck.
  const endX = cellCenter(d.i + d.n + 1)
  c.log('cliff: across')
  for (let n = 0; n < 600 && c.p.x < endX; n++) {
    c.p.yaw = Math.atan2(-(endX - c.p.x), -(deckZ - c.p.z))
    c.steer(endX, deckZ)
    yield
  }
  c.stop()
}

export function* tutorialRoute(c: Ctx): Task {
  const m = c.m
  let said = ''
  let lastNull = -9
  for (;;) {
    // The Master is down (wherever it fell): the weapon lesson, then the beam.
    if (m.boss && m.boss.state === 'dead') { yield* afterBoss(c); return }
    if (m.boss && m.bossStarted) { yield* fightBoss(c); continue }
    yield* crossCliff(c)
    const walk = m.walk
    const g = walk?.goal() ?? null
    if (!g) {
      // Nothing to walk to: a lesson is moving in, or a scene has the moment.
      if (m.time - lastNull > 3) { lastNull = m.time; c.log(`no goal; gel=${(walk as unknown as { gel: string }).gel} hp=${Math.round(m.combat.hp)} lesson=${JSON.stringify((hud.lesson as { id?: string } | null)?.id)}`) }
      // The gel lesson: the trap left Flux low, and a gel is the way on.
      if (hud.lesson && (hud.lesson as { id?: string }).id === 'gel') c.press('tank')
      yield* c.wait(0.4)
      continue
    }
    const now = `${g.kind} ${g.x.toFixed(1)},${g.z.toFixed(1)}`
    if (now !== said) { said = now; c.log(`goal ${now}`) }
    switch (g.kind) {
      case 'drone': {
        const d = m.lessons.target?.alive ? m.lessons.target : null
        if (!d) { yield* c.wait(0.3); break }
        if (c.dist(d.x, d.z) > 9) yield* c.goto(d.x, d.z, { tol: 7 })
        // Quick shots skip off its bubble; a charged shot pops it.
        yield* c.chargeShot(d, 2)
        break
      }
      case 'machine': {
        // (A held drone is the cliff hall's: its own step, `crossCliff`.)
        // Else the goal room's own machines, then one in sight: the bot chased
        // a far, unseen bonus drone (and a Hardhat rooms off) for 40 s while
        // the goal's golem walked about (playthroughs, 2026-12-15).
        const gr = roomAt(m.map, g.x, g.z)
        const e = c.foes().find(x => !x.hold && Math.hypot(x.x - g.x, x.z - g.z) < 3) ??
          c.foes({ room: gr }).find(x => !x.hold && !x.bonus) ??
          c.foes().find(x => !x.hold && !x.bonus && c.sees(x))
        if (!e) {
          const cliff = m.map.terrain?.drawbridges?.[0]
          if (cliff && Math.hypot(cliff.drone.x - g.x, cliff.drone.z - g.z) < 3) yield* c.goto(cellCenter(cliff.i - 1), cliff.drone.z, { tol: 0.8 })
          // None in sight: on toward the goal, where its machine is.
          else if (c.dist(g.x, g.z) > 5) yield* c.goto(g.x, g.z, { tol: 4 })
          else yield* c.wait(0.2)
          break
        }
        yield* c.kill(e, { charge: e.kind === 'trooper' ? 2 : undefined, timeout: 60 })
        break
      }
      case 'crate': {
        // The glowing crate: only a charged shot breaks it.
        yield* c.goto(g.x, g.z, { tol: 6 })
        c.face(g.x, g.z, 0.8)
        const i = m.input
        i.firePressed = true
        i.fireHeld = true
        yield
        for (let n = 0; n < 90; n++) { c.face(g.x, g.z, 0.8); i.fireHeld = true; yield }
        i.fireHeld = false
        i.fireReleased = true
        yield
        { const cr = m.lessons.crateAt as unknown as { hp: number; y: number; broken: boolean; x: number; z: number } | null; c.log(`crate shot: broken=${m.lessons.crateBroken} hp=${cr?.hp} y=${cr?.y} me ${c.p.x.toFixed(1)},${c.p.z.toFixed(1)} yaw ${c.p.yaw.toFixed(2)} pitch ${c.p.pitch.toFixed(2)} los=${cr ? c.sees(cr) : "-"}`) }
        yield* c.wait(0.5)
        break
      }
      case 'chest': {
        yield* c.goto(g.x, g.z, { tol: 1.6 })
        c.face(g.x, g.z, 0.5)
        c.press('interact')
        yield* c.wait(0.6)
        break
      }
      case 'gap': {
        // The take-off arrow, then on to the door out: the walk's path runs
        // over the edge, and the leap carries him across.
        yield* c.goto(g.x, g.z, { tol: 0.8 })
        const gate = (m.walk as unknown as { current?: { door: number } | null } | null)?.current
        const d = gate ? m.map.doors[gate.door] : undefined
        if (d) yield* c.goto(cellCenter(d.i), cellCenter(d.j), { tol: 1.2, patience: 10 })
        break
      }
      case 'plate':
      case 'room':
      case 'door':
        yield* c.goto(g.x, g.z, { tol: 0.8 })
        yield* c.wait(0.2)
        break
      case 'objective': {
        // The boss shutter. Open (the last lesson opens it), walk in to the
        // Master; shut, stand at it and ask it open.
        const door = m.doors.find(d => Math.hypot(d.x - g.x, d.z - g.z) < 3)
        if (door && door.open > 0.9 && m.boss) {
          yield* c.goto(m.boss.x, m.boss.z, { tol: 6, patience: 12 })
          yield* c.wait(0.3)
          break
        }
        yield* c.goto(g.x, g.z, { tol: 2.2 })
        c.face(g.x, g.z, 1.2)
        c.press('interact')
        yield* c.wait(1)
        break
      }
      default:
        throw new BotStuck(`unknown goal ${g.kind}`)
    }
    yield
  }
}
