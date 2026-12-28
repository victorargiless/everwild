import { CAVE_X, CS, isCave, makeCave, type Cave } from './cave'
import { LAND, landAt, landOf, type Land } from './land'
import { hash2, hashString, vnoise } from './rng'
import { trailDist } from './trail'

/** La ciudad de terrazas: una rejilla de bloques. Cada celda mide 1 m y sube de medio en medio metro. */
/** Las tierras de la historia caben en una rejilla de N×N. Más allá, el mundo se crea por trozos y no se acaba. */
export const N = 256
/** Lado de cada trozo. */
export const C = 32
/** Dos tierras: el continente (valle y Bosque Hondo) y la Cumbre Blanca, al otro lado de un puente colgante. */
export const REGIONS = [
  { id: 'valle', name: 'El valle', x0: 0, z0: 0, x1: 256, z1: 256, },
  { id: 'cumbre', name: 'La Cumbre Blanca', x0: 8, z0: 786, x1: 60, z1: 854 }, { id: 'cueva', name: 'una cueva', x0: 0, z0: 0, x1: 0, z1: 0 },
] as const
export type RegionId = (typeof REGIONS)[number]['id']
export const regionOf = (x: number, z: number) => (isCave(x) ? 2 : x < 62 && z > 120 ? 1 : 0)
/** La Cumbre Blanca está muy al sur: en la rejilla se guarda más arriba y se desplaza estos metros. */
export const DZ = 640
export const inForest = (x: number, z: number) => x >= 66 && (z > 53 || x > 85)
/** Claros del bosque: aquí hay más de todo. */
export const ZONES: Zone[] = [
  { id: 'cueva', x: 220.5, z: 112.5, r: 8, key: 'z:-1:0' }, { id: 'cueva', x: 938.5, z: 192.5, r: 8, key: 'z:-2:0' },
  { id: 'campamento', x: 104, z: 72, r: 8 }, { id: 'lago', x: 138, z: 98, r: 15 }, { id: 'setas', x: 122, z: 134, r: 11 }, { id: 'ruinas', x: 180, z: 74, r: 11 }, { id: 'caballos', x: 170, z: 142, r: 17 }, { id: 'restos', x: 904, z: 169, r: 9 }, { id: 'cascada', x: 203, z: 158, r: 9 },
]
export const CHUNK = 64
export const WORLD_RADIUS = 200
export const VOID = -40
export const T = { nada: 0, losa: 1, hierba: 2, madera: 3, agua: 4, gruta: 6, pena: 7 } as const
type P2 = [number, number]

export const PLACES = {
  inicio: { x: 113.5, z: 101.5 }, camp: { x: 42, z: 40.5 }, house: { x: 54, z: 14 }, abuelo: { x: 7.5, z: 46 }, hito: { x: 74, z: 11.5 }, mirador: { x: 28.5, z: 16 }, isla: { x: 6, z: 14 }, mercado: { x: 64, z: 44 }, huertos: { x: 50, z: 62 }, molino: { x: 40, z: 13.5 }, estanque: { x: 24, z: 51 }, campamento: { x: 104, z: 72 }, restos: { x: 904, z: 168 }, lago: { x: 138, z: 98 }, setas: { x: 122, z: 134 }, ruinas: { x: 180, z: 74 }, caballos: { x: 170, z: 142 }, cascada: { x: 203, z: 158 }, paso: { x: 45, z: 193 + DZ }, cima: { x: 28.5, z: 159.5 + DZ }, cueva: { x: 938.5, z: 192.5 },
}

export interface Zone { id: string; x: number; z: number; r: number; key?: string }
const SIZE: Record<string, number> = { lago: 15, ruinas: 11, setas: 11, caballos: 16, campamento: 8, cristales: 9, cascada: 9, cueva: 8, gigante: 9, menhires: 9, colmenas: 10, arco: 10, huesos: 11 }
/** Qué se puede encontrar en cada tierra. Lo que solo sale en una lista, solo existe ahí. */
const FAR: string[][] = [['campamento', 'cueva', 'gigante', 'ruinas', 'lago', 'menhires'], ['cristales', 'cueva', 'campamento', 'cristales', 'menhires'], ['gigante', 'ruinas', 'campamento', 'cueva', 'cascada'], ['caballos', 'colmenas', 'menhires', 'caballos', 'colmenas'], ['lago', 'cascada', 'lago', 'campamento'], ['arco', 'huesos', 'cueva', 'arco', 'ruinas'], ['setas', 'cueva', 'setas', 'cristales']]
/** El claro del cuadro (i, j), si cae fuera de las tierras de la historia. */
export function zoneOf(i: number, j: number, seed: number): Zone | null {
  const h = hash2(i, j, seed ^ 0x77), x = (i + 0.5) * 88 + ((h >>> 4) % 34) - 17, z = (j + 0.5) * 88 + ((h >>> 11) % 34) - 17
  if (x < 112 || (x < N + 20 && z > -20 && z < N + 20) || h % 9 === 0 || ZONES.some((k) => k.x > N && Math.hypot(k.x - x, k.z - z) < 64) || (x < 140 && Math.abs(z - 193 - DZ) < 45)) return null
  const L = FAR[landOf(x, z, seed).k]; let id = L[(h >>> 17) % L.length]; if (id === 'cueva' && i > 350) id = 'ruinas'; const r = SIZE[id]; return { id, x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5, r, key: `z:${i}:${j}` }
}
const OF = ['del Alba', 'de la Luna', 'del Zorro', 'de los Vientos', 'del Silencio', 'de la Niebla', 'del Cuervo', 'de las Moras', 'del Búho', 'de la Brisa', 'del Musgo', 'de la Escarcha', 'del Lince', 'de las Estrellas', 'del Eco', 'del Sauce'], NAME: Record<string, [string, string]> = { lago: ['Lago', 'Agua fresca y buena pesca'], ruinas: ['Ruinas', 'Alguien pasó por aquí antes'], setas: ['Claro', 'Setas más altas que tú'], caballos: ['Prado', 'Caballos salvajes. Acércate despacio'], campamento: ['Refugio', 'Un campamento abandonado'], cristales: ['Cristales', 'Brillan hasta de noche'], cascada: ['Poza', 'Un buen sitio para parar'], cueva: ['Cueva', 'La boca respira aire frío'], gigante: ['Gigante', 'Desde ahí arriba se tiene que ver todo'], menhires: ['Círculo', 'Las piedras están tibias'], colmenas: ['Colmenar', 'Huele a miel desde lejos'], arco: ['Arco', 'Lo ha hecho el viento, y ha tardado lo suyo'], huesos: ['Huesos', 'De algo muy, muy grande'] }
const OWN: Record<string, [string, string]> = { 'z:-1:0': ['Cueva del Zorro', 'La boca respira aire frío'], 'z:-2:0': ['Cueva de Vera', 'Hay una V tallada en la entrada'] }
/** El sitio que corresponde a una clave del estilo «z:4:7». */
export function zoneByKey(key: string, seed: number): Zone | null { const own = ZONES.find((k) => k.key === key); if (own) return own; const [, i, j] = key.split(':').map(Number); return Number.isInteger(i) && Number.isInteger(j) ? zoneOf(i, j, seed) : null }
export function zoneName(k: Zone): [string, string] { if (k.key && OWN[k.key]) return OWN[k.key]; const [i, j] = (k.key ?? 'z:0:0').split(':').slice(1).map(Number); return [`${NAME[k.id][0]} ${OF[hash2(i, j, 19) % OF.length]}`, NAME[k.id][1]] }

export class Terrain {
  readonly h = new Float32Array(N * N).fill(VOID)
  readonly t = new Uint8Array(N * N)
  /** Celdas sin relleno debajo: puentes y muelle. */
  readonly thin = new Uint8Array(N * N)
  readonly path = new Uint8Array(N * N)
  readonly stair = new Uint8Array(N * N)

  constructor(readonly seed = hashString('everwild')) {
    const rect = (x0: number, z0: number, x1: number, z1: number, h: number, t: number, thin = 0) => { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { const i = z * N + x; this.h[i] = h; this.t[i] = t; this.thin[i] = thin } }
    const { losa: L, hierba: H, madera: M, agua: A } = T
    // Terrazas, de abajo arriba
    rect(36, 50, 66, 74, 2, H); rect(48, 74, 54, 76, 2, H)
    rect(54, 36, 74, 52, 3, L); rect(12, 34, 30, 56, 5, H); rect(30, 29, 54, 50, 4, L)
    rect(26, 22, 36, 30, 6, H); rect(39, 22, 46, 29, 6, H); rect(44, 8, 66, 32, 6, L)
    rect(26, 8, 44, 22, 8, H); rect(66, 20, 80, 34, 6, H); rect(66, 3, 83, 20, 8, H)
    rect(1, 38, 14, 57, 7, H); rect(1, 7, 14, 24, 8, H); rect(14, 15, 26, 17, 8, M, 1)
    // Plazoletas y senderos de losa
    rect(46, 52, 50, 74, 2, L); rect(40, 53, 44, 58, 2, L); rect(44, 55, 46, 58, 2, L); rect(50, 60, 63, 63, 2, L); rect(60, 53, 63, 60, 2, L)
    rect(17, 41, 30, 45, 5, L); rect(17, 45, 21, 50, 5, L); rect(30, 13, 44, 19, 8, L); rect(35, 19, 40, 22, 8, L); rect(26, 15, 30, 17, 8, L)
    rect(66, 25, 77, 28, 6, L); rect(71, 23, 76, 25, 6, L); rect(70, 7, 78, 16, 8, L); rect(72, 16, 75, 20, 8, L); rect(5, 14, 14, 17, 8, L); rect(9, 45, 14, 50, 7, L)
    // Praderas dentro de la piedra
    rect(33, 43, 37, 47, 4, H); rect(46, 36, 50, 39, 4, H); rect(47, 45, 52, 49, 4, H); rect(31, 32, 34, 36, 4, H); rect(44, 22, 47, 32, 6, H); rect(58, 26, 65, 31, 6, H); rect(68, 38, 72, 41, 3, H); rect(56, 47, 59, 51, 3, H)
    // Arriates en alto y repisas: la ciudad nunca es plana
    rect(30, 29, 34, 32, 5.5, H); rect(34, 29, 36, 31, 4.5, L); rect(31, 32, 33, 34, 5, H); rect(52, 45, 54, 50, 5, H); rect(50, 48, 52, 50, 4.5, H); rect(70, 36, 74, 39, 4.5, H); rect(74 - 2, 39, 74, 41, 3.5, H); rect(56, 50, 59, 52, 3.5, H); rect(63, 27, 66, 32, 6.5, H); rect(47, 38, 49, 40, 4.5, H); rect(41, 8, 44, 11, 9, H); rect(30, 8, 34, 10, 9, H); rect(78, 14, 83, 20, 8.5, H); rect(1, 38, 5, 41, 8, H); rect(26, 34, 30, 37, 5.5, H); rect(36, 68, 41, 74, 2.5, H); rect(62, 66, 66, 71, 2.5, H)
    rect(21, 48, 27, 54, 4.5, A)
    this.wild(seed)
    // La Cumbre Blanca
    rect(16, 184, 50, 202, 2, H); rect(48, 192, 66, 194, 2, M, 1); rect(14, 166, 38, 184, 5, H); rect(38, 168, 54, 184, 4, H); rect(19, 155, 39, 166, 8, H)
    rect(29, 192, 33, 202, 2, L); rect(21, 190, 30, 193, 2, L); rect(16, 169, 21, 174, 5.5, H); rect(43, 187, 49, 193, 2.5, H); rect(48, 170, 54, 176, 4.5, H); rect(32, 157, 38, 161, 8.5, H)
    // Escaleras: cada fila, medio metro
    const st = (x0: number, z0: number, x1: number, z1: number, hs: number[], axis: 'x' | 'z') => { for (let k = 0; k < hs.length; k++) axis === 'z' ? rect(x0, z0 + k, x1, z0 + k + 1, hs[k], L) : rect(x0 + k, z0, x0 + k + 1, z1, hs[k], L); for (let z = z0 - (axis === 'z' ? 1 : 0); z < (axis === 'z' ? z0 + hs.length + 1 : z1); z++) for (let x = x0 - (axis === 'x' ? 1 : 0); x < (axis === 'x' ? x0 + hs.length + 1 : x1); x++) this.stair[z * N + x] = 1 }
    st(40, 50, 44, 53, [3.5, 3, 2.5], 'z'); st(60, 52, 63, 53, [2.5], 'z'); st(54, 40, 55, 44, [3.5], 'x'); st(48, 32, 52, 35, [5.5, 5, 4.5], 'z')
    st(36, 22, 39, 29, [7.5, 7, 6.5, 6, 5.5, 5, 4.5], 'z'); st(30, 41, 31, 45, [4.5], 'x'); st(14, 46, 17, 49, [6.5, 6, 5.5], 'x'); st(72, 20, 75, 23, [7.5, 7, 6.5], 'z')
    st(22, 184, 25, 189, [4.5, 4, 3.5, 3, 2.5], 'z'); st(38, 177, 39, 180, [4.5], 'x'); st(26, 166, 29, 171, [7.5, 7, 6.5, 6, 5.5], 'z')
    // El borde de las praderas se desgasta: ninguna terraza acaba en línea recta.
    const eat = (x: number, z: number) => { const i = z * N + x; if (this.t[i] !== H || x > 250 || z > 250 || (z < 3 && x > 85)) return; const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => { const X = x + a, Z = z + b; return X < 0 || Z < 0 || X >= N || Z >= N || this.h[Z * N + X] === VOID }).length; if (open >= 1 && hash2(x >> 1, z >> 1, 77) % 100 < (open > 1 ? 74 : 34)) out.push(i) }
    const out: number[] = []; for (let r = 0; r < 2; r++) { for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) eat(x, z); for (const i of out) { this.h[i] = VOID; this.t[i] = 0 } out.length = 0 }
    for (let i = 0; i < N * N; i++) this.path[i] = this.t[i] === L || this.t[i] === M ? 1 : 0
  }

  /** El Bosque Hondo dentro de la rejilla de la historia. */
  private wild(_seed: number) {
    for (let z = 0; z < N; z++) for (let x = 66; x < N; x++) { const i = z * N + x; if (this.h[i] !== VOID) continue; const c = this.cell(x, z); this.h[i] = c[0]; this.t[i] = c[1] }
    // El agua del lago está a un solo nivel
    const y = this.h[98 * N + 138]; for (let z = 82; z < 114; z++) for (let x = 122; x < 154; x++) { const i = z * N + x; if (Math.hypot((x - 138) / 13, (z - 98) / 11) < 1) { if (this.t[i] === T.agua) this.h[i] = y; else if (this.t[i] === T.madera) this.h[i] = y + 0.5 } }
  }
  /** Colinas de medio metro en medio metro, ríos, claros y sierras. Vale para cualquier punto: el mundo no tiene borde por ahí. */
  private cell(x: number, z: number): [number, number] {
    const q = this.seed % 97, coast = z > 71 ? 66 + vnoise(z / 9, 3, q) * 12 : z > 53 ? 66 : 87 + vnoise(z / 7, 5, q) * 9; const pass = Math.abs(z - 193 - DZ) < 7 && x < 92; if (x < (pass ? 66 : coast)) return [VOID, 0]
    const far = Math.max(0, x - 236, -8 - z, z - 236), big = Math.min(1, far / 70)
    const raw = (x: number, z: number) => { const e = Math.min(1, Math.max(0, (x - 70) / 14)), n = vnoise(x / 34, z / 34, q) * 0.65 + vnoise(x / 13, z / 13, q + 1) * 0.35, w = Math.max(0, 1 - Math.hypot(x - 904, z - 168) / 44); return Math.max(0, n - 0.4) * 13 * e + w * 8 + (big ? Math.max(0, vnoise(x / 90, z / 90, q + 9) - 0.5) * 26 * big : 0) }
    let h = raw(x + 0.5, z + 0.5), zone: Zone | null = null; for (const k of this.zones(x, z)) { const u = Math.hypot(x + 0.5 - k.x, z + 0.5 - k.z); if (u >= k.r * 1.5) continue; const c = Math.min(1, (k.r * 1.5 - u) / (k.r * 0.6)); h += (raw(k.x, k.z) - h) * c; if (u < k.r * 1.4) zone = k }
    // Cada tierra tiene su relieve: los lagos y las praderas son llanos; el cañón, escalonado
    const land = this.land(x + 0.5, z + 0.5), K = land.k; if (K === LAND.lagos) h *= 1 - land.w * 0.8; else if (K === LAND.pradera) h *= 1 - land.w * 0.5; else if (K === LAND.canon) h *= 1 + land.w * 0.35
    if (pass) h *= Math.min(1, Math.max(0, (x - 74) / 18))
    const dx = Math.hypot(x - 113.5, z - 101.5); if (dx < 9) h += (raw(113.5, 101.5) - h) * Math.min(1, (9 - dx) / 4)
    h = 2 + Math.floor(h * 2) / 2
    const k = Math.round((x - 138) / 230), rx = 138 + 230 * k + (14 + (k & 1) * 9) * Math.sin(z / 17 + k * 2) + 6 * Math.sin(z / 7 + k), D = zone ? Math.hypot(x + 0.5 - zone.x, z + 0.5 - zone.z) : 99
    const story = x < N && z >= 0 && z < N, lake = zone?.id === 'lago' ? (story ? Math.hypot((x - 138) / 12, (z - 98) / 10) : D / (zone.r * 0.85)) + (vnoise(x / 4, z / 4, q + 3) - 0.5) * 0.3 < 1 : zone?.id === 'cascada' && Math.hypot(x - zone.x - 2, z - zone.z) + vnoise(x / 3, z / 3, 5) < 5
    const pond = K === LAND.lagos && land.w > 0.25 && !zone && !pass && vnoise(x / 17, z / 17, q + 11) > 0.55
    const wet = lake || pond || !pass && (Math.abs(x - rx) < 1.5 + vnoise(x / 5, z / 5, q + 4) * 0.8 && !(zone && !story && D < zone.r))
    const stone = zone?.id === 'ruinas' && Math.abs(x - zone.x) < 8 && Math.abs(z - zone.z) < 6 && vnoise(x / 2.4, z / 2.4, q + 6) > 0.32
    // Puentes: donde el camino cruza el agua, cada tanto en los ríos, muelles en los lagos y pasarelas de isla en isla
    const pier = zone?.id === 'lago' && Math.abs(z + 0.5 - zone.z) < 1 && x > zone.x - 1, walk = pond && (Math.abs((((z + 7 * Math.sin(x / 21)) % 46) + 46) % 46 - 23) < 1 || Math.abs((((x + 7 * Math.sin(z / 23)) % 58) + 58) % 58 - 29) < 1), ford = !lake && !pond && (((z % 52) + 52) % 52 | 0) === 26 || !lake && !pond && (((z % 52) + 52) % 52 | 0) === 27
    if (wet && (pier || walk || ford)) return [h, T.madera]
    const td = trailDist(x + 0.5, z + 0.5); if (td < 1.5 && !lake && (wet || (td < 1.3 && vnoise(x / 1.7, z / 1.7, q + 8) > 0.3))) return [h, wet ? T.madera : T.losa]
    return [wet ? h - 0.5 : h, wet ? T.agua : stone ? T.losa : T.hierba]
  }
  /** Claros de por aquí: los de la historia y uno por cada cuadro de 88 m del resto del mundo. */
  zones(x: number, z: number): Zone[] {
    const a = Math.floor(x / 88), b = Math.floor(z / 88), key = b * 4096 + a, old = this.zc.get(key); if (old) return old
    const out: Zone[] = [...ZONES].filter((k) => Math.abs(k.x - (a + 0.5) * 88) < 88 && Math.abs(k.z - (b + 0.5) * 88) < 88)
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) { const k = zoneOf(i, j, this.seed); if (k) out.push(k) }
    this.zc.set(key, out); return out
  }
  private caves = new Map<string, Cave | null>()
  /** El interior de una cueva, si en ese cuadro hay una. */
  cave(i: number, j: number): Cave | null { const key = `z:${i}:${j}`; let c = this.caves.get(key); if (c === undefined) { if (this.caves.size > 40) this.caves.clear(); this.caves.set(key, (c = zoneByKey(key, this.seed)?.id === 'cueva' ? makeCave(i, j, this.seed) : null)) } return c }
  /** El claro donde está la boca de esa cueva. */
  zones0(i: number, j: number) { return zoneByKey(`z:${i}:${j}`, this.seed) }
  caveAt(x: number, z: number) { return isCave(x) ? this.cave(Math.floor((x - CAVE_X) / CS), Math.floor(z / CS)) : null }
  private under(x: number, z: number, what: 'h' | 't') { const c = this.caveAt(x, z); return c ? c[what][(z - c.z0) * CS + x - c.x0] : what === 'h' ? VOID : 0 }
  private zc = new Map<number, Zone[]>()
  private chunks = new Map<number, { h: Float32Array; t: Uint8Array }>()
  private chunk(cx: number, cz: number) {
    const key = cz * 1048576 + cx; let c = this.chunks.get(key); if (c) return c
    if (this.chunks.size > 900) for (const k of [...this.chunks.keys()].slice(0, 450)) this.chunks.delete(k)
    c = { h: new Float32Array(C * C), t: new Uint8Array(C * C) }; for (let z = 0; z < C; z++) for (let x = 0; x < C; x++) { const q = this.cell(cx * C + x, cz * C + z); c.h[z * C + x] = q[0]; c.t[z * C + x] = q[1] }
    this.chunks.set(key, c); return c
  }

  /** Índice en la rejilla de la historia, o -1. */
  at(x: number, z: number) { x = Math.floor(x); z = Math.floor(z); if (x < 66 && z > 120) { z -= DZ; if (z <= 120) return -1 } return x < 0 || z < 0 || x >= N || z >= N ? -1 : z * N + x }
  height(x: number, z: number): number { x = Math.floor(x); z = Math.floor(z); const i = this.at(x, z); if (i >= 0) return this.h[i]; if (x < 66) return isCave(x) ? this.under(x, z, 'h') : VOID; const cx = Math.floor(x / C), cz = Math.floor(z / C); return this.chunk(cx, cz).h[(z - cz * C) * C + x - cx * C] }
  type(x: number, z: number): number { x = Math.floor(x); z = Math.floor(z); const i = this.at(x, z); if (i >= 0) return this.t[i]; if (x < 66) return isCave(x) ? this.under(x, z, 't') : 0; const cx = Math.floor(x / C), cz = Math.floor(z / C); return this.chunk(cx, cz).t[(z - cz * C) * C + x - cx * C] }
  /** Altura y suelo de una casilla sin guardar el trozo: para el mapa, que mira miles de sitios lejanos. */
  peek(x: number, z: number): [number, number] { const i = this.at(x, z); if (i >= 0) return [this.h[i], this.t[i]]; if (x < 66) return isCave(x) ? [this.under(x, z, 'h'), this.under(x, z, 't')] : [VOID, 0]; return this.cell(x, z) }
  isThin(x: number, z: number) { const i = this.at(x, z); return i >= 0 && this.thin[i] === 1 }
  isStair(x: number, z: number) { const i = this.at(x, z); return i >= 0 && this.stair[i] === 1 }
  /** Qué tierra es: 0 bosque, 1 nieve, 2 otoño, 3 pradera, 4 lagos, 5 cañón, 6 setas. */
  biome(x: number, z: number): number { const reg = regionOf(x, z); if (reg) return reg === 1 ? 1 : 0; return x < 66 ? 0 : this.land(x, z).k }
  landAt(i: number, j: number): Land { return landAt(i, j, this.seed) }
  land(x: number, z: number): Land { return landOf(x, z, this.seed) }
  /** Verdor alrededor, 0..1: da el sonido de hojas. */
  forest(x: number, z: number) { let s = 0; for (const [a, b] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]] as P2[]) if (this.type(x + a, z + b) === T.hierba) s += 0.2; return s }
}
