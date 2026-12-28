import type { Decor, DecorKind, Disc } from './decor'
import { LAND } from './land'
import { hash2, mulberry, vnoise } from './rng'
import type { Prop } from './scatter'
import { isCave } from './cave'
import { C, DZ, N, T, VOID, ZONES, type Terrain, type Zone } from './terrain'
import { onTrail, trailAt, trailDist, trailLength, TRAILS } from './trail'

/** Lo que hay en cada trozo del mundo sin fin: árboles, rocas, torres de piedra y cosas que recoger. Siempre sale igual. */
export interface Patch { cx: number; cz: number; decor: Decor[]; props: Prop[]; discs: Disc[]; tower: { x: number; z: number; r: number; h: number } | null }
/** ¿Se crea sobre la marcha? Todo, menos el valle, el bosque de la historia y la Cumbre Blanca. */
export const outside = (cx: number, cz: number) => (cx < 0 || cz < 0 || cx * C >= N || cz * C >= N) && !(cx >= 0 && cx < 2 && cz * C > DZ + 100 && cz * C < DZ + N)
const RAD: Partial<Record<DecorKind, number>> = { olmo: 0.32, cipres: 0.35, roca: 0.5, cristal: 0.45, hongo: 0.3, columna: 0.4, tienda: 1, tronco: 0.45, caja: 0.42, tinaja: 0.38, pozo: 0.95, cofre: 0.45, boca: 2.5, gigante: 2, menhir: 0.5, mojon: 0.35, veta: 0.5, colmillo: 0.4, cactus: 0.3, colmena: 0.45, costilla: 0.35, craneo: 1.3 }
const book = new WeakMap<Terrain, Map<number, Patch>>()
const tower = (t: Terrain, cx: number, cz: number) => { const h = hash2(cx, cz, t.seed ^ 0x51); if (!outside(cx, cz)) return null; const K = t.land(cx * C + 16, cz * C + 16).k; if (K === LAND.canon ? h % 5 > 2 : K === LAND.pradera || K === LAND.lagos ? h % 14 : h % 7) return null; const x = cx * C + 9 + ((h >>> 5) % 14), z = cz * C + 9 + ((h >>> 12) % 14), r = 3.4 + ((h >>> 18) % 18) / 10, y = t.height(x, z); return y === VOID || x < 96 || t.zones(x, z).some((k) => Math.hypot(k.x - x, k.z - z) < k.r + r + 3) || trailDist(x, z) < r + 4 || ZONES.some((k) => Math.hypot(k.x - x, k.z - z) < 30) ? null : { x, z, r, h: y + 8 + ((h >>> 22) % 9) } }

/** Tesoro de los refugios y las ruinas. */
export const chestAt = (k: Zone): [number, number] | null => (k.key && (k.id === 'campamento' || k.id === 'ruinas' || k.id === 'cristales') ? [k.x + 2, k.z + 1] : null)

export function patch(t: Terrain, cx: number, cz: number): Patch {
  let m = book.get(t); if (!m) book.set(t, (m = new Map())); const key = cz * 1048576 + cx, old = m.get(key); if (old) return old
  if (m.size > 500) for (const k of [...m.keys()].slice(0, 250)) m.delete(k)
  const p: Patch = { cx, cz, decor: [], props: [], discs: [], tower: tower(t, cx, cz) }; m.set(key, p); if (!outside(cx, cz)) return p
  if (isCave(cx * C)) return inside(t, p)
  const r = mulberry(hash2(cx, cz, t.seed)), x0 = cx * C, z0 = cz * C, zs = t.zones(x0 + C / 2, z0 + C / 2).filter((k) => Math.abs(k.x - x0 - C / 2) < C + k.r && Math.abs(k.z - z0 - C / 2) < C + k.r), here = (x: number, z: number) => x >= x0 && x < x0 + C && z >= z0 && z < z0 + C
  const add = (kind: DecorKind, x: number, z: number, s = 1, rot = 0) => { if (!here(x, z)) return; const y = t.height(x, z); if (y === VOID || t.type(x, z) === T.agua) return; p.decor.push({ id: `w:${cx}:${cz}:${p.decor.length}`, kind, x, z, y, s, r: rot }) }
  for (const k of zs) {
    const c = chestAt(k); if (c) add('cofre', c[0], c[1], 1, 0.4)
    if (k.id === 'setas') for (let i = 0; i < 12; i++) { const a = i * 2.4, q = 2.4 + (i % 5) * 1.7; add('hongo', k.x + Math.cos(a) * q, k.z + Math.sin(a) * q, 0.9 + ((i * 3) % 5) * 0.22, i) }
    if (k.id === 'ruinas') { for (const [x, z] of [[-6.5, -4.5], [-2.5, -4.5], [2.5, -4.5], [6.5, -4.5], [-6.5, 4.5], [-2.5, 4.5], [6.5, 4.5], [-6.5, 0]]) add('columna', k.x + x, k.z + z, 0.5 + (hash2(k.x + x, k.z + z, 3) % 70) / 100, x); add('tinaja', k.x - 3, k.z - 2.4) }
    if (k.id === 'campamento') { add('tienda', k.x - 2.6, k.z - 2, 1, 1); add('tronco', k.x + 0.4, k.z + 2.6, 1, 0); add('caja', k.x - 0.4, k.z - 3); add('tinaja', k.x - 4, k.z + 1) }
    if (k.id === 'cristales') for (let i = 0; i < 7; i++) { const a = i * 2.4 + 1, q = 3 + (i % 3) * 1.8; add('cristal', k.x + Math.cos(a) * q, k.z + Math.sin(a) * q, 0.8 + (i % 3) * 0.2, i) }
    if (k.id === 'cueva') add('boca', k.x, k.z - 1.2, 1, k.key === 'z:-2:0' ? 1 : 0)
    if (k.id === 'gigante') { add('gigante', k.x, k.z - 1.5, 1, k.x); for (let i = 0; i < 5; i++) add('hongo', k.x + Math.cos(i * 1.3 + 0.4) * 4.6, k.z + Math.sin(i * 1.3 + 0.4) * 4.6, 0.4 + (i % 3) * 0.15, i) }
    if (k.id === 'menhires') for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + 0.3; add('menhir', k.x + Math.cos(a) * 5.2, k.z + Math.sin(a) * 5.2, 0.8 + (hash2(i, k.x, 5) % 60) / 100, 1.57 - a) }
    if (k.id === 'colmenas') for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.4, q = 3 + (i % 2) * 3; add('colmena', k.x + Math.cos(a) * q, k.z + Math.sin(a) * q, 1, a) }
    if (k.id === 'arco') { add('arco', k.x, k.z, 1, k.x); const y = t.height(k.x, k.z); for (const q of [-4.2, 4.2]) if (here(k.x + q, k.z)) p.discs.push({ x: k.x + q, z: k.z, r: 1.5, y1: y + 9 }) }
    if (k.id === 'huesos') { add('craneo', k.x - 5.6, k.z, 1, 0); for (let i = 0; i < 6; i++) for (const q of [-1, 1]) add('costilla', k.x - 2.4 + i * 1.7, k.z + q * 2, 1.15 - Math.abs(i - 2) * 0.16, q) }
    if (k.id === 'lago' && here(k.x + 2, k.z + 2.2)) p.decor.push({ id: `w:${cx}:${cz}:${p.decor.length}`, kind: 'barca', x: k.x + 2, z: k.z + 2.2, y: t.height(k.x + 2, k.z + 2.2), s: 1, r: 0.3 })
    if (k.id === 'lago' || k.id === 'cascada') { add('tronco', k.x + k.r * 1.02, k.z + 2, 1, 1); add('tronco', k.x - k.r * 1.05, k.z - 3, 1, 0) }
  }
  for (let i = 0; i < TRAILS.length; i++) { const u = onTrail(i, x0 + C / 2, z0 + C / 2); if (u.d < 60) for (let k = Math.max(1, Math.floor((u.u - 40) / 42)); k * 42 < Math.min(trailLength(i), u.u + 40); k++) { const [x, z] = trailAt(i, k * 42, k % 2 ? 2.3 : -2.3); add('mojon', x, z, 0.9 + (k % 3) * 0.15, k) } }
  const road = trailDist(x0 + C / 2, z0 + C / 2) < 50
  const T0 = [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => tower(t, cx + a, cz + b))).filter((q) => !!q)
  for (let z = z0; z < z0 + C; z++) for (let x = x0; x < x0 + C; x++) {
    const k = r(), px = x + 0.25 + r() * 0.5, pz = z + 0.25 + r() * 0.5, s = r(), rot = r() * 6.28, ty = t.type(x, z), K = t.biome(x, z); if (ty === T.agua || ty === T.madera || t.height(x, z) === VOID) continue
    if (T0.some((b) => Math.hypot(b.x - px, b.z - pz) < b.r + 0.7)) continue
    const zn = zs.find((q) => Math.hypot(q.x - px, q.z - pz) < q.r), gv = vnoise(x / 24, z / 24, (t.seed % 61) + 21), cold = K === 1, big = K === LAND.setas, free = (d: number) => !p.decor.some((q) => Math.abs(q.x - px) < d && Math.abs(q.z - pz) < d)
    if (ty === T.hierba && !zn && (k < 0.2 || k > 0.94) && !(road && trailDist(px, pz) < 2.4) && !(px < 84 && Math.abs(pz - 193 - DZ) < 4.5)) {
      // Muchos menos árboles, y en grupos: entre arboleda y arboleda queda campo abierto
      const T1 = K === LAND.bosque ? (gv > 0.6 ? 0.17 : gv > 0.46 ? 0.035 : 0.006) : K === LAND.nieve ? (gv > 0.6 ? 0.1 : 0.012) : K === LAND.otono ? (gv > 0.56 ? 0.12 : 0.016) : K === LAND.lagos ? (gv > 0.62 ? 0.05 : 0.01) : K === LAND.pradera ? 0.0035 : 0.002
      if (big && k < 0.045) { if (free(2.2)) { add('hongo', px, pz, 0.7 + s * 1.2, rot); continue } }
      else if (K === LAND.canon && k < 0.02) { if (free(2)) { add('cactus', px, pz, 0.8 + s * 0.6, rot); continue } }
      else if (k < T1) { if (free(1.9)) { add('olmo', px, pz, 0.8 + s * 0.45, rot); continue } }
      else if (k > (K === LAND.canon ? 0.972 : 0.988)) { if (free(1.2)) { add('roca', px, pz, 0.5 + s * 0.6, rot); continue } } else if (k > 0.955 && !cold && K !== LAND.canon && !big) { if (free(1.2)) { add('mata', px, pz, 0.7 + s * 0.6, rot); continue } }
    }
    if (!free(0.7)) continue
    const own = K === LAND.pradera ? 'miel' : K === LAND.nieve ? 'flornieve' : K === LAND.otono ? 'castana' : K === LAND.canon ? 'arcilla' : big ? 'espora' : K === LAND.lagos && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => t.type(x + a, z + b) === T.agua) ? 'lirio' : null
    if (ty === T.hierba && own && r() < (own === 'lirio' ? 0.16 : own === 'miel' ? (zn?.id === 'colmenas' ? 0.05 : 0.0012) : own === 'castana' ? 0.03 : 0.02)) { p.props.push({ id: `q:${cx}:${cz}:${p.props.length}`, kind: own, x: px, y: t.height(x, z), z: pz, rot, scale: 1, tint: s }); continue }
    const u = r() * (K === LAND.canon ? 3 : 1), kind = zn?.id === 'setas' ? (u < 0.15 ? 'seta' : u < 0.18 ? 'flor' : null) : zn?.id === 'caballos' ? (u < 0.09 ? 'baya' : u < 0.15 ? 'flor' : u < 0.19 ? 'fibra' : null) : cold ? (u < 0.035 ? 'piedra' : u < 0.07 ? 'rama' : null) : u < 0.045 ? 'rama' : u < 0.075 ? 'fibra' : u < 0.09 ? 'flor' : u < 0.105 ? 'baya' : u < 0.12 ? 'piedra' : u < 0.132 ? 'seta' : null
    if (kind) p.props.push({ id: `q:${cx}:${cz}:${p.props.length}`, kind, x: px, y: t.height(x, z), z: pz, rot, scale: 0.9 + s * 0.25, tint: s })
  }
  // Lo propio de cada tierra. Va al final y con su propio azar: así no se mueve nada de las partidas que ya existen
  const r2 = mulberry(hash2(cx, cz, t.seed ^ 0x6b1d)), grove = (x: number, z: number) => vnoise(x / 9, z / 9, (t.seed % 53) + 5)
  for (let z = z0; z < z0 + C; z++) for (let x = x0; x < x0 + C; x++) {
    const u = r2(), a = r2(), b = r2(), rot = r2() * 6.28; if (u > 0.2 || t.type(x, z) !== T.hierba || t.height(x, z) === VOID) continue
    const K = t.biome(x, z), px = x + 0.25 + a * 0.5, pz = z + 0.25 + b * 0.5, zid = zs.find((q) => Math.hypot(q.x - px, q.z - pz) < q.r)?.id, g = grove(x, z), shore = K === LAND.lagos && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => t.type(x + i, z + j) === T.agua)
    const kind = K === LAND.canon ? (u < (zid === 'huesos' ? 0.02 : 0.0011) ? 'fosil' : u > 0.1 && u < 0.112 ? 'tuna' : null) : K === LAND.nieve ? (g > 0.6 && u < 0.05 ? 'arandano' : null) : K === LAND.otono ? (u < 0.0018 ? 'ambar' : null) : K === LAND.pradera ? (g > 0.68 && u < 0.16 ? 'trigo' : null) : shore ? (u < 0.014 ? 'perla' : null) : K === LAND.setas ? (u < 0.0022 ? 'trufa' : null) : K === LAND.bosque && x > 90 ? (p.decor.some((d) => d.kind === 'olmo' && Math.abs(d.x - px) < 2.4 && Math.abs(d.z - pz) < 2.4) && u < 0.06 ? 'pina' : null) : null
    if (!kind || T0.some((q) => Math.hypot(q.x - px, q.z - pz) < q.r + 0.7) || p.decor.some((q) => Math.abs(q.x - px) < 0.7 && Math.abs(q.z - pz) < 0.7) || p.props.some((q) => Math.abs(q.x - px) < 0.7 && Math.abs(q.z - pz) < 0.7)) continue
    p.props.push({ id: `q:${cx}:${cz}:${p.props.length}`, kind, x: px, y: t.height(x, z), z: pz, rot, scale: 1, tint: a })
  }
  for (const d of p.decor) { const q = RAD[d.kind]; if (q) p.discs.push({ x: d.x, z: d.z, r: q * d.s, y1: d.y + 3, ...(d.kind === 'olmo' || d.kind === 'roca' || d.kind === 'cristal' || d.kind === 'veta' ? { id: d.id } : {}) }) }
  if (p.tower) p.discs.push({ x: p.tower.x, z: p.tower.z, r: p.tower.r, y1: 999 })
  return p
}
/** Lo que hay dentro de una cueva. */
function inside(t: Terrain, p: Patch): Patch {
  const x0 = p.cx * C, z0 = p.cz * C, c = t.caveAt(x0, z0); if (!c) return p; const here = (q: { x: number; z: number }) => q.x >= x0 && q.x < x0 + C && q.z >= z0 && q.z < z0 + C
  for (const d of c.decor) if (here(d)) { const q = { id: `w:${p.cx}:${p.cz}:${p.decor.length}`, kind: d.kind, x: d.x, z: d.z, y: t.height(d.x, d.z), s: d.s, r: d.r }, R = RAD[d.kind]; p.decor.push(q); if (R) p.discs.push({ x: d.x, z: d.z, r: R * d.s, y1: q.y + 3, ...(d.kind === 'cristal' || d.kind === 'veta' ? { id: q.id } : {}) }) }
  for (const d of c.picks) if (here(d)) p.props.push({ id: `q:${p.cx}:${p.cz}:${p.props.length}`, kind: d.kind, x: d.x, y: t.height(d.x, d.z), z: d.z, rot: 0, scale: 1, tint: 0.5 })
  return p
}
/** Cofres al alcance: los de los claros y, bajo tierra, el del fondo de la cueva. */
export function chests(t: Terrain, x: number, z: number): { key: string; x: number; z: number }[] { const c = t.caveAt(x, z); if (c) return [{ key: `z:${c.i}:${c.j}`, x: c.chest[0], z: c.chest[1] }]; return t.zones(x, z).flatMap((k) => { const q = chestAt(k); return q ? [{ key: k.key!, x: q[0], z: q[1] }] : [] }) }
/** Delante de la boca de la cueva. */
export const mouthOf = (k: Zone): [number, number] => [k.x, k.z + 2]
const parse = (id: string) => id.split(':').map(Number)
export function wildDecor(t: Terrain, id: string): Decor | undefined { const [, a, b, i] = parse(id); return Number.isInteger(a) && Number.isInteger(b) && outside(a, b) && Math.abs(a) < 1e5 && Math.abs(b) < 1e5 ? patch(t, a, b).decor[i] : undefined }
export function wildProp(t: Terrain, id: string): Prop | undefined { const [, a, b, i] = parse(id); return Number.isInteger(a) && Number.isInteger(b) && outside(a, b) && Math.abs(a) < 1e5 && Math.abs(b) < 1e5 ? patch(t, a, b).props[i] : undefined }
export function* patches(t: Terrain, x: number, z: number, r: number) { for (let a = Math.floor((x - r) / C); a <= Math.floor((x + r) / C); a++) for (let b = Math.floor((z - r) / C); b <= Math.floor((z + r) / C); b++) if (outside(a, b)) yield patch(t, a, b) }
