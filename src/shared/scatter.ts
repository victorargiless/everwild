import { decor } from './decor'
import type { ItemId } from './items'
import { mulberry } from './rng'
import { patches, wildProp } from './wild'
import { CHUNK, DZ, inForest, N, PLACES, regionOf, T, type Terrain, ZONES } from './terrain'

export type Kind = ItemId
export interface Prop { id: string; kind: Kind; x: number; y: number; z: number; rot: number; scale: number; tint: number }
export const PICKABLE = new Set<Kind>(['rama', 'piedra', 'fibra', 'baya', 'seta', 'flor', 'castana', 'miel', 'lirio', 'arcilla', 'espora', 'flornieve', 'fosil', 'tuna', 'arandano', 'ambar', 'trigo', 'perla', 'trufa', 'pina'])
export const chunkOf = (v: number) => Math.floor(v / CHUNK)

/** Lo que se puede recoger. La misma semilla da lo mismo en el servidor y en cada jugador. */
export class ScatterCache {
  readonly all: Prop[] = []
  private map = new Map<string, Prop[]>()
  constructor(readonly terrain: Terrain) {
    const t = terrain, r = mulberry(t.seed ^ 0x9e37), D = decor(t), P = [...Object.values(PLACES), { x: 10.6, z: 50.4 }, { x: 5.7, z: 51.2 }]
    const grid = new Map<number, typeof D>(), key = (x: number, z: number) => (z >> 2) * 128 + (x >> 2); for (const d of D) { const k = key(d.x, d.z); grid.has(k) ? grid.get(k)!.push(d) : grid.set(k, [d]) }
    const about = (x: number, z: number) => { const L: typeof D = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = grid.get(key(x, z) + b * 128 + a); if (q) L.push(...q) } return L }
    const push = (kind: Kind, px: number, pz: number, x: number, z: number, rot: number, tint: number) => { const p = { id: `p${this.all.length}`, kind, x: px, y: t.height(x, z), z: pz, rot, scale: 0.9 + tint * 0.25, tint }; this.all.push(p); const c = `${chunkOf(px)}:${chunkOf(pz)}`; if (!this.map.has(c)) this.map.set(c, []); this.map.get(c)!.push(p) }
    for (let zr = 0; zr < N; zr++) for (let x = 0; x < N; x++) {
      const z = x < 66 && zr > 120 ? zr + DZ : zr, k = r(), px = x + 0.25 + r() * 0.5, pz = z + 0.25 + r() * 0.5, tint = r(), rot = r() * 6.28, ty = t.t[zr * N + x]
      const low = x > 35 && z > 49
      if (ty === T.losa && !t.stair[zr * N + x] && !(x >= 50 && x < 59 && z >= 21 && z < 30) && k < (low ? 0.05 : 0.022) && !about(px, pz).some((d) => Math.hypot(d.x - px, d.z - pz) < 0.9) && !P.some((p) => Math.hypot(p.x - px, p.z - pz) < 2.2)) { push('piedra', px, pz, x, z, rot, tint); continue }
      if (ty !== T.hierba) continue
      const cold = regionOf(x, z) === 1, F = inForest(x, z), zn = F ? ZONES.find((q) => Math.hypot(q.x - px, q.z - pz) < q.r)?.id : undefined
      let tree = 9, any = 9; for (const d of about(px, pz)) { const q = Math.hypot(d.x - px, d.z - pz); if (d.kind === 'olmo' || d.kind === 'cipres') tree = Math.min(tree, q); any = Math.min(any, q) }
      if (any < 0.8 || P.some((p) => Math.hypot(p.x - px, p.z - pz) < 2.2)) continue
      const home = Math.hypot(px - PLACES.inicio.x, pz - PLACES.inicio.z) < 26, kind: Kind | null = home ? (tree < 2.4 ? (k < 0.055 ? 'rama' : k < 0.08 ? 'fibra' : k < 0.1 ? 'piedra' : k < 0.115 ? 'seta' : null) : k < 0.075 ? 'piedra' : k < 0.15 ? 'fibra' : k < 0.17 ? 'baya' : k < 0.19 ? 'flor' : null) : cold ? (k < 0.05 ? 'piedra' : tree < 2.2 && k < 0.12 ? 'rama' : null) : zn === 'setas' ? (k < 0.16 ? 'seta' : k < 0.2 ? 'flor' : null) : zn === 'caballos' ? (k < 0.09 ? 'baya' : k < 0.15 ? 'flor' : k < 0.19 ? 'fibra' : null) : F ? (tree < 2.2 ? (k < 0.09 ? 'rama' : k < 0.12 ? 'seta' : null) : k < 0.035 ? 'fibra' : k < 0.05 ? 'flor' : k < 0.066 ? 'baya' : k < 0.08 ? 'piedra' : null) : tree < 2.2 ? (k < (low ? 0.2 : 0.13) ? 'rama' : k < 0.27 ? 'seta' : null) : k < 0.11 ? 'fibra' : k < 0.16 ? 'flor' : k < 0.19 ? 'baya' : k < (low ? 0.25 : 0.215) ? 'piedra' : null
      if (kind) push(kind, px, pz, x, z, rot, tint)
    }
  }
  /** Todo lo recogible a esa distancia o menos, en cualquier parte del mundo. */
  near(x: number, z: number, r: number): Prop[] { const L: Prop[] = [], ok = (p: Prop) => Math.abs(p.x - x) < r && Math.abs(p.z - z) < r; for (let a = chunkOf(x - r); a <= chunkOf(x + r); a++) for (let b = chunkOf(z - r); b <= chunkOf(z + r); b++) for (const p of this.get(a, b)) if (ok(p)) L.push(p); for (const q of patches(this.terrain, x, z, r)) for (const p of q.props) if (ok(p)) L.push(p); return L }
  get(cx: number, cz: number): Prop[] { return this.map.get(`${cx}:${cz}`) ?? [] }
  find(id: string): Prop | undefined { if (id[0] === 'q') return wildProp(this.terrain, id); const m = /^p(\d{1,5})$/.exec(id); return m ? this.all[+m[1]] : undefined }
}
