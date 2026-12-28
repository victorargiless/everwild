import { OBRAS, type ObraId } from './craft'
import { hash2, mulberry, vnoise } from './rng'
import { DZ, inForest, N, PLACES, regionOf, T, VOID, ZONES, type Terrain } from './terrain'
import { trailDist } from './trail'

/** Lo construido y colocado a mano. Servidor y clientes comparten posiciones y choques. */
export interface Box { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; id?: string }
export interface Disc { x: number; z: number; r: number; y1: number; id?: string }
/** Lo fijo, más lo que cambia: `extra` son las piezas construidas y las obras; `off`, lo talado o picado. */
export interface Solids { walls: Box[]; floors: Box[]; discs: Disc[]; extra: Box[]; gates: Box[]; off: Set<string>; rev: number; t: Terrain }
/** El solar donde estuvo la casa de Vera. */
export const SOLAR = { x0: 51, z0: 22, x1: 57, z1: 28 }
export type DecorKind = 'olmo' | 'cipres' | 'mata' | 'roca' | 'farola' | 'puesto' | 'caja' | 'tinaja' | 'maceta' | 'banco' | 'valla' | 'pozo' | 'cupula' | 'bancal' | 'cartel' | 'cristal' | 'hongo' | 'columna' | 'tienda' | 'tronco' | 'cofre' | 'boca' | 'gigante' | 'menhir' | 'mojon' | 'veta' | 'colmillo' | 'mural' | 'salida' | 'cactus' | 'colmena' | 'arco' | 'costilla' | 'craneo' | 'barca'
export interface Decor { id: string; kind: DecorKind; x: number; z: number; y: number; s: number; r: number; obra?: ObraId }
const RAD: Partial<Record<DecorKind, number>> = { olmo: 0.32, cipres: 0.35, roca: 0.5, farola: 0.2, caja: 0.42, tinaja: 0.38, maceta: 0.3, pozo: 0.95, cristal: 0.45, hongo: 0.3, columna: 0.4, tienda: 1, tronco: 0.45, cupula: 1.15, cartel: 0.15, boca: 2.5 }

/** Farallones de roca: sitio, radio, base y altura. */
export const BUTTES: { x: number; z: number; r: number; h: number }[] = [
  { x: 48.5, z: 6, r: 5, h: 20 }, { x: 56, z: 9.5, r: 5.2, h: 15 }, { x: 62.5, z: 6.5, r: 4, h: 18 }, { x: 40, z: 3.5, r: 3.6, h: 17 }, { x: 31, z: 4, r: 3.4, h: 13 }, { x: 20, z: 9, r: 3.2, h: 12 }, { x: 19, z: 28, r: 4.8, h: 11.5 }, { x: 5, z: 31, r: 4.4, h: 13 }, { x: -3, z: 44, r: 4.2, h: 18 }, { x: -3, z: 12, r: 4, h: 15 }, { x: 86, z: 6, r: 3.6, h: 16 }, { x: 70, z: 0, r: 3.4, h: 14 },
  { x: 118, z: 56, r: 4.6, h: 15 }, { x: 150, z: 62, r: 5, h: 17 }, { x: 100, z: 108, r: 4.4, h: 14 }, { x: 196, z: 92, r: 5, h: 18 }, { x: 152, z: 122, r: 3.8, h: 13 }, { x: 230, z: 94, r: 5, h: 20 }, { x: 212, z: 168, r: 5.2, h: 16 }, { x: 184, z: 116, r: 4, h: 14 }, { x: 140, z: 152, r: 4.2, h: 12 }, { x: 88, z: 92, r: 3.8, h: 11 },
  { x: 13, z: 158 + DZ, r: 5, h: 22 }, { x: 44, z: 160 + DZ, r: 5.4, h: 24 }, { x: 29, z: 151 + DZ, r: 4.6, h: 20 }, { x: 56, z: 166 + DZ, r: 4.4, h: 17 }, { x: 11, z: 188 + DZ, r: 4, h: 12 },
]
export const VECINOS = [
  { id: 'tila', name: 'Tila', x: 55.5, z: 65.5, yaw: 0.6 }, { id: 'oriol', name: 'Oriol', x: 45.4, z: 42.4, yaw: 0.7 }, { id: 'mina', name: 'Mina', x: 56.4, z: 42.6, yaw: 0.5 }, { id: 'bruno', name: 'Bruno', x: 48.6, z: 24.5, yaw: 1.2 }, { id: 'nahia', name: 'Nahia', x: 8.6, z: 15.9, yaw: 0.9 }, { id: 'vera', name: 'Vera', x: 54.5, z: 30.4, yaw: 0.6 },
  { id: 'candela', name: 'Candela', x: 102.6, z: 70.4, yaw: 0.8 }, { id: 'ivo', name: 'Ivo', x: 27.4, z: 195.4 + DZ, yaw: 0.8 },
] as const
export type VecinoId = (typeof VECINOS)[number]['id']

const cache = new WeakMap<Terrain, Decor[]>()
export function decor(t: Terrain): Decor[] {
  const old = cache.get(t); if (old) return old
  const out: Decor[] = [], r = mulberry(t.seed ^ 0x51ed), taken = new Set<number>()
  let zone: ObraId | undefined
  const add = (kind: DecorKind, x: number, z: number, s = 1, rot = 0) => { const y = t.height(x, z); if (y === VOID) return; out.push({ id: `d${out.length}`, kind, x, z, y, s, r: rot, ...(zone ? { obra: zone } : {}) }); taken.add(t.at(x, z)) }
  const F = (...a: [number, number][]) => a.forEach(([x, z]) => add('farola', x, z))
  zone = 'farolas'
  F([39.4, 53.6], [45.4, 72], [50.6, 72.5], [36.6, 39], [47.6, 35.5], [52.6, 35.6], [31.6, 45.6], [55.5, 45], [73, 50.5], [40.6, 28.6], [35.4, 28.6], [29.6, 13.5], [29.6, 18.6], [13.4, 13.6], [47.4, 21.5], [65.2, 25.4], [71.3, 24.4], [77.5, 20.6], [17.5, 45.6], [28.6, 40.4], [58.6, 30.6])
  zone = 'mercado'
  add('puesto', 60.5, 39.5, 1, 0); add('puesto', 66, 38.6, 1, 1); add('puesto', 71.5, 44.5, 1, 2); add('caja', 63.2, 38.6); add('caja', 64, 38.3, 0.8, 0.4); add('tinaja', 58.3, 39); add('tinaja', 57.4, 39.6, 0.8); add('caja', 69, 45.4, 1, 0.3); add('tinaja', 73, 47.5); add('pozo', 66, 47.6); add('banco', 60.6, 46, 1, 0); add('tinaja', 67.6, 49.4, 1.1); add('maceta', 62.6, 50.2); add('maceta', 55.4, 38.4, 1.1)
  zone = 'plaza'
  add('banco', 38.4, 44.4, 1, 0); add('banco', 46.6, 39.4, 1, 1); add('maceta', 53.2, 34.8); add('maceta', 47.3, 34.8, 1.1); add('banco', 36.2, 41, 1, 1); add('maceta', 36.6, 33.4, 1.2); add('maceta', 44.4, 48.8); add('maceta', 39.4, 48.8)
  zone = 'molino'
  add('caja', 43, 17.4); add('caja', 42.4, 18.2, 0.8, 0.4); add('tinaja', 36.6, 14.2); add('banco', 32.5, 20.5, 1, 0)
  zone = undefined
  // Piedras sueltas donde se necesitan al principio, y algún ciprés
  for (const [x, z] of [[46.6, 57.4], [57.4, 61.6], [38.6, 57.6], [34.4, 41.4], [51.4, 38.4], [45.4, 46.6], [69.4, 28.6]]) add('roca', x, z, 0.95, x)
  for (const [x, z] of [[26.4, 157.6], [31, 158.4], [25.6, 161.6], [32.6, 163], [22.4, 160.4], [36.6, 158.6], [34.4, 172.6], [50.4, 173.6]]) add('cristal', x, z + DZ, 0.9 + ((x * 7) % 3) * 0.12, x)
  // Claros del bosque: cada uno con lo suyo
  add('tienda', 106.6, 68.6); add('tienda', 100.6, 67.6, 0.9, 1); add('tronco', 105.4, 74.4, 1, 0); add('tronco', 101.6, 74.8, 1, 1); add('caja', 108.6, 71.4); add('tinaja', 99.4, 70)
  for (let i = 0; i < 13; i++) { const a = i * 2.4, q = 2.5 + (i % 5) * 1.7; add('hongo', 122 + Math.cos(a) * q, 134 + Math.sin(a) * q, 0.9 + ((i * 3) % 5) * 0.22, i) }
  for (const [x, z] of [[173.5, 69.5], [177.5, 69.5], [182.5, 69.5], [186.5, 69.5], [173.5, 78.5], [177.5, 78.5], [186.5, 78.5], [173.5, 74]]) add('columna', x, z, 0.6 + (hash2(x | 0, z | 0, 3) % 60) / 100, x); add('tinaja', 180.5, 70.4, 1.1); add('pozo', 183, 75)
  add('tronco', 146.4, 108.4, 1, 1); add('tronco', 129.4, 108.6, 1, 0); add('tronco', 163, 134, 1, 0); add('tronco', 200, 150.6, 1, 1)
  for (const k of ZONES) if (k.id === 'cueva' && k.x < N) add('boca', k.x, k.z - 1.2)
  add('cipres', 38.6, 31, 0.9); add('cipres', 40.4, 31, 0.8); add('cipres', 62.4, 20.4, 0.9)
  // Bosquecillos: en la hierba, lejos de los pasos
  const cell = new Map<number, Decor[]>(), at = (x: number, z: number) => (z >> 2) * 128 + (x >> 2); const index = (d: Decor) => { const k = at(d.x, d.z); cell.has(k) ? cell.get(k)!.push(d) : cell.set(k, [d]) }; out.forEach(index)
  const about = (x: number, z: number) => { const L: Decor[] = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = cell.get(at(x, z) + b * 128 + a); if (q) L.push(...q) } return L }
  const near = (x: number, z: number, d: number) => Math.hypot(PLACES.inicio.x - x, PLACES.inicio.z - z) < 5.5 || ZONES.some((q) => Math.hypot(q.x - x, q.z - z) < q.r * (q.id === 'caballos' ? 0.9 : q.id === 'setas' ? 0.5 : 0.8)) || Object.values(PLACES).some((p) => p !== PLACES.huertos && p !== PLACES.house && p !== PLACES.mercado && Math.hypot(p.x - x, p.z - z) < d) || (x > 49 && x < 59 && z > 20 && z < 30) || VECINOS.some((p) => Math.hypot(p.x - x, p.z - z) < 1.6)
  for (let zr = 0; zr < N; zr++) for (let x = 0; x < N; x++) {
    const at0 = zr * N + x, z = x < 66 && zr > 120 ? zr + DZ : zr; if (t.t[at0] !== T.hierba) continue
    const h = t.h[at0], k = r(), px = x + 0.3 + r() * 0.4, pz = z + 0.3 + r() * 0.4, s = r()
    let steps = false, edge = false; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = t.height(px + a, pz + b); if (Math.abs(q - h) === 0.5) steps = true; if (q < h - 1) edge = true }
    if ((steps && !inForest(x, z)) || near(px, pz, 2.4) || taken.has(at0) || trailDist(px, pz) < 2.2 || BUTTES.some((b) => Math.hypot(b.x - px, b.z - pz) < b.r + 0.6)) continue
    const L = about(x, z), n0 = out.length; if (L.some((d) => Math.hypot(d.x - px, d.z - pz) < (d.kind === 'puesto' ? 1.8 : 1)) || L.some((d) => (d.kind === 'olmo' || d.kind === 'bancal') && Math.hypot(d.x - px, d.z - pz) < (d.kind === 'bancal' ? 1.9 : 2.7))) continue
    const wild = hash2(x >> 2, z >> 2, t.seed) % 100, R = regionOf(x, z), F = inForest(x, z)
    if (R && k > 0.972) { add('roca', px, pz, 0.6 + s * 0.6, r() * 6); continue }
    const gv = vnoise(x / 22, z / 22, 21), home = Math.hypot(PLACES.inicio.x - x, PLACES.inicio.z - z) < 28; if (k < (home ? 0.055 : F ? (gv > 0.6 ? 0.17 : gv > 0.46 ? 0.035 : 0.006) : R ? 0.03 : wild < 45 ? 0.07 : 0.025)) add('olmo', px, pz, 0.8 + s * 0.45, r() * 6)
    else if (!R && k < 0.06 + (edge ? 0.1 : 0.05)) add('mata', px, pz, 0.7 + s * 0.6, r() * 6)
    else if (k > 0.978) add('roca', px, pz, 0.5 + s * 0.6, r() * 6)
    else if (k > 0.968 && wild > 60) add('cipres', px, pz, 0.8 + s * 0.4)
    if (out.length > n0) index(out[n0])
  }
  cache.set(t, out); return out
}

export function hitoRing() { return Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2 + 0.5; return { x: Math.cos(a) * 4.6, z: Math.sin(a) * 4.6, a, h: [1.9, 1.5, 2.2, 1.1, 1.8, 2.1, 1.4][i] } }) }

export function solids(t: Terrain): Solids {
  const walls: Box[] = [{ x0: 38.6, x1: 41.4, z0: 12, z1: 14.8, y0: 8, y1: 14, id: 'o:molino' }], discs: Disc[] = []
  for (const d of decor(t)) {
    const r = RAD[d.kind]; if (r) discs.push({ x: d.x, z: d.z, r: r * d.s, y1: d.y + 3, ...(d.kind === 'olmo' || d.kind === 'roca' || d.kind === 'cristal' ? { id: d.id } : d.obra ? { id: `o:${d.obra}` } : {}) })
    if (d.kind === 'puesto') { const w = d.r === 2 ? 0.55 : 1.35, q = d.r === 2 ? 1.35 : 0.55; walls.push({ x0: d.x - w, x1: d.x + w, z0: d.z - q, z1: d.z + q, y0: d.y, y1: d.y + 2.4, id: `o:${d.obra}` }) }
    if (d.kind === 'bancal') walls.push({ x0: d.x - 1.1, x1: d.x + 1.1, z0: d.z - 0.8, z1: d.z + 0.8, y0: d.y - 1, y1: d.y + 0.32 })
    if (d.kind === 'banco') { const a = d.r ? 0.28 : 0.8, b = d.r ? 0.8 : 0.28; walls.push({ x0: d.x - a, x1: d.x + a, z0: d.z - b, z1: d.z + b, y0: d.y, y1: d.y + 0.45, id: `o:${d.obra}` }) }
  }
  for (const b of BUTTES) discs.push({ x: b.x, z: b.z, r: b.r, y1: 99 })
  const { camp: C, abuelo: A, hito: H, isla: I } = PLACES
  discs.push({ x: C.x, z: C.z, r: 0.8, y1: t.height(C.x, C.z) + 1, id: 'o:plaza' }, { x: A.x, z: A.z, r: 2.1, y1: 99 }, { x: H.x, z: H.z, r: 1.05, y1: 99, id: 'o:faro' }, { x: I.x, z: I.z, r: 0.25, y1: 99 }, { x: 10.6, z: 49.7, r: 0.4, y1: 7.6 }, { x: PLACES.restos.x, z: PLACES.restos.z - 1.4, r: 1.3, y1: 99 })
  for (const s of hitoRing()) discs.push({ x: H.x + s.x, z: H.z + s.z, r: 0.42, y1: 99 })
  const floors: Box[] = []
  return { walls, floors, discs, extra: [], gates: [], off: new Set(), rev: 0, t }
}

export type PoiId = 'faro' | 'caja' | 'restos'
export interface Poi { id: PoiId; x: number; y: number; z: number; r: number }
export function pois(t: Terrain): Poi[] {
  const y = (x: number, z: number) => t.height(x, z), { hito: H } = PLACES
  return [{ id: 'faro', x: H.x, y: y(H.x, H.z) + 1, z: H.z, r: 2.6 }, { id: 'caja', x: 10.6, y: 7.4, z: 49.7, r: 1.7 }, { id: 'restos', x: PLACES.restos.x, y: y(PLACES.restos.x, PLACES.restos.z) + 0.5, z: PLACES.restos.z + 0.8, r: 2 }]
}
/** Lo que aún no existe no estorba. */
export const unbuilt = (done: string[]) => OBRAS.filter((o) => !done.includes(o.id)).map((o) => `o:${o.id}`)
/** Cierra los pasos que siguen rotos. */
export function gates(t: Terrain, done: string[]): Box[] { return OBRAS.filter((o) => o.block && !done.includes(o.id)).map((o) => { const [x0, z0, x1, z1] = o.block!, y = t.height(x0 + 0.5, z0 + 0.5); return { x0, x1, z0, z1, y0: y - 3, y1: y + 4 } }) }
