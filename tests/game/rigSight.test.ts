// @vitest-environment jsdom
// Machines out of view or wholly behind walls are not drawn (owner, 2026-12-30),
// and never one that shows.
import { describe, expect, it } from 'vitest'
import { Box3, Frustum, Group, Matrix4, PerspectiveCamera, Vector3, type BufferGeometry } from 'three'
import { RigSight, rigBox } from '@/game/engine/rigSight'
import { behindWalls, shutDoor, wallGrid } from '@/game/world/wallSight'
import { CELL, Cell, WALL_H, type MapData } from '@/game/world/levelGen'
import { facesOf, rbox, stone } from '@/game/models/kit'
import { buildGolem, buildEnemyRig } from '@/game/models/enemies'
import { stoneGeo } from '@/game/fx/rubble'
import type { Rig } from '@/game/models/kit'

const tris = (r: Rig): number => r.mesh.geometry.index!.count / 3

/** Every vertex where the pose puts it. */
const holds = (r: Rig, box: Box3): number => {
  const v = new Vector3()
  const pos = r.mesh.geometry.attributes.position!
  let worst = 0
  for (let i = 0; i < pos.count; i++) {
    r.mesh.getVertexPosition(i, v).applyMatrix4(r.mesh.matrixWorld)
    worst = Math.max(worst, box.distanceToPoint(v))
  }
  return worst
}

describe('the box round a machine', () => {
  it.each(['heli', 'hardhat', 'trooper', 'turret', 'roller', 'hopper', 'golem', 'brute'] as const)('holds the %s in any pose', (kind) => {
    const r = buildEnemyRig(kind)
    const box = new Box3()
    let seed = 7
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5
    for (let n = 0; n < 6; n++) {
      for (const b of Object.values(r.bones)) {
        b.rotation.set(rnd() * 4, rnd() * 4, rnd() * 4)
        b.position.x += rnd()
        b.position.y += rnd()
        if (n > 3) b.scale.set(1 + rnd(), 1 + rnd(), 1 + rnd())
      }
      r.root.position.set(rnd() * 90, rnd() * 9, rnd() * 90)
      r.root.scale.setScalar(1.3)
      r.root.updateMatrixWorld(true)
      r.mesh.skeleton.update()
      expect(holds(r, rigBox(r.mesh, box))).toBeLessThan(0.001)
    }
  })

  it('in the pose it was built in, it is close round it', () => {
    const r = buildEnemyRig('trooper')
    r.root.updateMatrixWorld(true)
    const size = rigBox(r.mesh, new Box3()).getSize(new Vector3())
    expect(size.y).toBeLessThan(3)
    expect(Math.max(size.x, size.z)).toBeLessThan(2.6)
  })
})

/** Two rooms of 4 x 4 cells with a wall between them, a door in it at row 2. */
const twoRooms = (): MapData => {
  const w = 11
  const h = 6
  const cell = new Uint8Array(w * h).fill(Cell.Void)
  for (let j = 1; j < 5; j++) for (const i of [1, 2, 3, 4, 6, 7, 8, 9]) cell[j * w + i] = Cell.Room
  cell[2 * w + 5] = Cell.Corridor
  return { w, h, cell, room: new Int16Array(w * h), doors: [{ id: 0, i: 5, j: 2, axis: 'x', dir: 1, from: 0, to: 1, boss: false }] } as unknown as MapData
}
const at = (i: number): number => (i + 0.5) * CELL

describe('behind walls', () => {
  it('a machine past the wall is hidden, one in sight of the open door is not', () => {
    const g = wallGrid(twoRooms())!
    // Behind the solid part of the wall
    expect(behindWalls(g, at(2), 1.6, at(4), at(8), at(4), 0.6, 2)).toBe(true)
    // In the same room
    expect(behindWalls(g, at(1), 1.6, at(1), at(4), at(4), 0.6, 2)).toBe(false)
    // Straight through the open doorway; shut, it hides him
    expect(behindWalls(g, at(2), 1.6, at(2), at(8), at(2), 0.6, 2)).toBe(false)
    shutDoor(g, 0, true)
    expect(behindWalls(g, at(2), 1.6, at(2), at(8), at(2), 0.6, 2)).toBe(true)
    shutDoor(g, 0, false)
    expect(behindWalls(g, at(2), 1.6, at(2), at(8), at(2), 0.6, 2)).toBe(false)
  })

  it('never hides what shows: checked against thousands of lines to it', () => {
    const g = wallGrid(twoRooms())!
    const m = twoRooms()
    const open = (x: number, z: number): boolean => m.cell[Math.floor(z / CELL) * m.w + Math.floor(x / CELL)] !== Cell.Void
    let seed = 3
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647
    let hid = 0
    for (let n = 0; n < 1500; n++) {
      const ex = CELL + rnd() * CELL * 4
      const ez = CELL + rnd() * CELL * 4
      const x = CELL * 5.3 + rnd() * CELL * 4.4
      const z = x < CELL * 6.3 ? CELL * 2.5 : CELL * 1.3 + rnd() * CELL * 3.4
      const r = 0.3 + rnd() * 0.9
      const top = 1 + rnd() * 2
      if (!behindWalls(g, ex, 1.6, ez, x, z, r, top)) continue
      hid++
      for (let k = 0; k < 60; k++) {
        // A straight walk in small steps, every one of them on open floor?
        const a = rnd() * Math.PI * 2
        const px = x + Math.cos(a) * r
        const pz = z + Math.sin(a) * r
        let clear = true
        for (let s = 0; s <= 1 && clear; s += 0.0004) clear = open(ex + (px - ex) * s, ez + (pz - ez) * s)
        expect(clear).toBe(false)
      }
    }
    expect(hid).toBeGreaterThan(300)
  })

  it('one that rises over the wall shows, and so does all under an eye above it', () => {
    const g = wallGrid(twoRooms())!
    expect(behindWalls(g, at(2), 1.6, at(4), at(8), at(4), 0.6, WALL_H * 6)).toBe(false)
    expect(behindWalls(g, at(2), 60, at(4), at(8), at(4), 0.6, 2)).toBe(false)
  })

  it('over the open sky the walls hide nothing', () => {
    expect(wallGrid({ ...twoRooms(), terrain: { clouds: true } } as unknown as MapData)).toBeNull()
  })
})

describe('hidden for one picture', () => {
  it('behind the eye it is out by its layer, and back after the render', () => {
    const r = buildEnemyRig('hardhat')
    const scene = new Group()
    scene.add(r.root)
    const cam = new PerspectiveCamera(70, 1.8, 0.05, 200)
    cam.position.set(0, 1.6, 0)
    const sight = new RigSight()
    const view = new Frustum()
    const see = (x: number, z: number): boolean => {
      r.root.position.set(x, 0, z)
      scene.updateMatrixWorld(true)
      cam.updateMatrixWorld()
      view.setFromProjectionMatrix(new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
      return !sight.hide(r, view, cam.position, null)
    }
    expect(see(0, -6)).toBe(true)
    r.outline!.layers.mask = 0
    expect(see(0, 6)).toBe(false)
    expect(r.mesh.layers.mask).toBe(0)
    expect(r.root.visible).toBe(true)
    sight.restore()
    expect(r.mesh.layers.mask).toBe(1)
    // (Its ink was out already: it stays out)
    expect(r.outline!.layers.mask).toBe(0)
  })
})

describe('the crate golem\'s stones', () => {
  const area = (g: BufferGeometry): { real: number; flat: number } => {
    const p = g.attributes.position!
    const I = g.index!
    const out = { real: 0, flat: 0 }
    const v = [new Vector3(), new Vector3(), new Vector3()] as const
    for (let i = 0; i < I.count; i += 3) {
      v.forEach((q, k) => q.fromBufferAttribute(p, I.getX(i + k)))
      if (v[1].sub(v[0]).cross(v[2].sub(v[0])).length() > 1e-9) out.real++
      else out.flat++
    }
    return out
  }

  it('a body is drawn without the triangles that have no area, and loses no other', () => {
    for (const seed of [3, 5, 7, 9, 11, 12, 13]) {
      const g = stone(0.3, seed)
      const all = area(g)
      expect(all.flat).toBeGreaterThan(all.real)
      expect(area(facesOf(g))).toEqual({ real: all.real, flat: 0 })
    }
    const box = rbox(1, 1, 1, 0.1)
    expect(facesOf(box)).toBe(box)
  })

  it('on a weak device they are plainer, as large as the full ones, their outline still closed', () => {
    const full = buildGolem(undefined, false)
    const lite = buildGolem(undefined, true)
    expect(tris(lite)).toBeLessThan(tris(full) - 150)
    const size = (r: Rig): Vector3 => { r.mesh.geometry.computeBoundingBox(); return r.mesh.geometry.boundingBox!.getSize(new Vector3()) }
    expect(size(lite).distanceTo(size(full))).toBeLessThan(0.08)
    expect(area(lite.outline!.geometry).flat).toBeGreaterThan(100)
    expect(stoneGeo(0.34, 9, true).index!.count).toBeLessThan(stoneGeo(0.34, 9, false).index!.count * 0.8)
  })
})
