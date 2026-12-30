import { BufferAttribute, type BufferGeometry, type Frustum, type Object3D } from 'three'
import type { Pickup, PickupKind } from '../sim/world'
import { merge } from '../models/kit'
import { batchToon, litOf } from '../models/oneDraw'
import { buildBolt, buildCapsule, type PropMesh } from '../models/props'
import { outlineMat } from '../models/toon'
import { DrawBatch } from './drawBatch'

/** Bolts and capsules lying about, each kind in one draw (and one for its ink):
 *  `drawBatch.ts`. The game goes on moving each one's `root`; it is in no scene. */
export class PickupBatch {
  private readonly by = new Map<PickupKind, DrawBatch[]>()

  constructor(root: Object3D) {
    const mat = batchToon()
    // (A thickness of its own: a material shared with plain meshes would switch programs)
    const ink = outlineMat(0.0121)
    const add = (kind: PickupKind, p: PropMesh): void => {
      const body = p.body!.geometry
      const geo = p.glow ? merge([plain(body), plain(p.glow.geometry)]) : body
      litOf(geo, p.glow ? cornersOf(body) : cornersOf(geo))
      this.by.set(kind, [new DrawBatch(root, geo, mat), new DrawBatch(root, body, ink, 48, -1)])
    }
    add('bolt', buildBolt())
    add('hp', buildCapsule('hp', false))
    add('hpBig', buildCapsule('hp', true))
    add('we', buildCapsule('we', false))
    add('weBig', buildCapsule('we', true))
  }

  /** What lies there now, as `view` sees it. */
  sync(pickups: readonly Pickup[], view: Frustum): void {
    for (const l of this.by.values()) for (const b of l) b.begin()
    for (const p of pickups) {
      const l = p.active ? this.by.get(p.kind) ?? this.by.get('bolt')! : null
      if (!l) continue
      p.root.updateMatrix()
      for (const b of l) b.add(p.root.position, 0.45, p.root.matrix, view)
    }
    for (const l of this.by.values()) for (const b of l) b.end()
  }
}

const cornersOf = (g: BufferGeometry): number => g.index ? g.index.count : g.attributes.position!.count
/** Without what the other part has not got (`merge` wants the same attributes). */
const plain = (g: BufferGeometry): BufferGeometry => {
  const c = g.clone()
  for (const k of Object.keys(c.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') c.deleteAttribute(k)
  if (!c.index) c.setIndex(new BufferAttribute(Uint16Array.from({ length: c.attributes.position!.count }, (_, i) => i), 1))
  return c
}
