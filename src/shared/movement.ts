import type { Disc, Solids } from './decor'
import type { ScatterCache } from './scatter'
import { N, regionOf, T, VOID, type Terrain } from './terrain'
import { onTrail, trailAt, TRAILS } from './trail'
import { patches } from './wild'

export const BODY_R = 0.28
export const WALK = 3
export const RUN = 5.6
/** Escalón que se sube andando. */
export const STEP = 0.6

export function groundAt(sc: ScatterCache, s: Solids, x: number, z: number, y: number): number {
  let g = sc.terrain.height(x, z)
  for (const f of s.floors) if (x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1 && f.y1 <= y + STEP && f.y1 > g) g = f.y1
  return g
}

/** Los choques redondos, por casillas de 4 m: el bosque tiene miles de troncos. */
const grids = new WeakMap<Disc[], Map<number, Disc[]>>(), NONE: Disc[] = []
export function nearDiscs(s: Solids, x: number, z: number): Disc[] {
  let g = grids.get(s.discs); if (!g) { g = new Map(); for (const d of s.discs) for (let a = Math.floor((d.x - d.r - 0.8) / 4); a <= (d.x + d.r + 0.8) / 4; a++) for (let b = Math.floor((d.z - d.r - 0.8) / 4); b <= (d.z + d.r + 0.8) / 4; b++) { const k = b * 1024 + a; g.has(k) ? g.get(k)!.push(d) : g.set(k, [d]) } grids.set(s.discs, g) }
  const L = x > -16 && x < 4000 ? g.get(Math.floor(z / 4) * 1024 + Math.floor(x / 4)) ?? NONE : NONE; if (x > 6 && z > 6 && x < N - 6 && z < N - 6) return L
  const out = [...L]; for (const p of patches(s.t, x, z, 5.5)) for (const d of p.discs) if (Math.abs(d.x - x) < d.r + 1.2 && Math.abs(d.z - z) < d.r + 1.2) out.push(d); return out
}

/** Saca el cuerpo de muros, bloques altos y bordes del vacío. */
export function resolve(sc: ScatterCache, s: Solids, p: { x: number; y: number; z: number }, _door = false, R = BODY_R): void {
  const box = (x0: number, x1: number, z0: number, z1: number) => {
    const nx = Math.max(x0, Math.min(p.x, x1)), nz = Math.max(z0, Math.min(p.z, z1)), dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz
    if (d2 >= R * R) return
    if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = nx + (dx / d) * R; p.z = nz + (dz / d) * R; return }
    const l = p.x - x0, r = x1 - p.x, u = p.z - z0, w = z1 - p.z, m = Math.min(l, r, u, w)
    if (m === l) p.x = x0 - R; else if (m === r) p.x = x1 + R; else if (m === u) p.z = z0 - R; else p.z = z1 + R
  }
  for (const w of s.walls) if (!(w.id && s.off.has(w.id)) && p.y + 0.3 < w.y1 && p.y + 1.2 > w.y0) box(w.x0, w.x1, w.z0, w.z1)
  for (const L of [s.extra, s.gates]) for (const w of L) if (w.x1 > p.x - 1 && w.x0 < p.x + 1 && w.z1 > p.z - 1 && w.z0 < p.z + 1 && p.y + 0.12 < w.y1 && p.y + 1.2 > w.y0) box(w.x0, w.x1, w.z0, w.z1)
  for (const d of nearDiscs(s, p.x, p.z)) if (p.y + 0.2 < d.y1 && !(d.id && s.off.has(d.id))) { const dx = p.x - d.x, dz = p.z - d.z, m = d.r + R, q = dx * dx + dz * dz; if (q < m * m && q > 1e-8) { const k = Math.sqrt(q); p.x = d.x + (dx / k) * m; p.z = d.z + (dz / k) * m } }
  const t = sc.terrain, cx = Math.floor(p.x), cz = Math.floor(p.z)
  const bad = (x: number, z: number) => { const h = t.height(x, z); return h === VOID || h > p.y + STEP }
  // Primero los lados y luego las esquinas: así no se engancha al rozar un bloque.
  for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) if (bad(cx + a, cz + b)) box(cx + a, cx + a + 1, cz + b, cz + b + 1)
}

/** Camino más corto andando, de celda a celda. Lo usa la guía. Busca en una ventana alrededor de los dos puntos. */
export function route(t: Terrain, s: Solids, from: [number, number], to: [number, number], pad = 48): [number, number][] {
  const span = Math.max(Math.abs(from[0] - to[0]), Math.abs(from[1] - to[1])); if (span > 330) return []
  const G = pad < 48 ? 32 : 64, W = (Math.ceil((span + 2 * pad) / G) + 1) * G, ox = Math.floor((Math.min(from[0], to[0]) - pad) / 32) * 32, oz = Math.floor((Math.min(from[1], to[1]) - pad) / 32) * 32
  const c = (x: number, z: number) => (Math.floor(z) - oz) * W + Math.floor(x) - ox, A = c(from[0], from[1]), B = c(to[0], to[1]), prev = new Int32Array(W * W).fill(-1), q = [B]; prev[B] = B
  const { shut, H } = blocked(t, s, ox, oz, W), thin = new Set(s.extra.filter((w) => w.x1 - w.x0 < 0.3 || w.z1 - w.z0 < 0.3).map((w) => `${w.x1 - w.x0 < 0.3 ? 1 : 0}:${Math.round(w.x0 + 0.07)}:${Math.round(w.z0 + 0.07)}`))
  const wall = (x: number, z: number, a: number, b: number) => thin.size > 0 && thin.has(a ? `1:${(a > 0 ? x + 1 : x) + ox}:${z + oz}` : `0:${x + ox}:${(b > 0 ? z + 1 : z) + oz}`)
  for (let k = 0; k < q.length && prev[A] < 0; k++) { const i = q[k], x = i % W, z = (i / W) | 0; for (const [a, b] of DIR) { const X = x + a, Z = z + b, j = Z * W + X; if (X < 0 || Z < 0 || X >= W || Z >= W || prev[j] >= 0 || H[j] === VOID || (shut[j] && j !== A) || H[i] - H[j] > STEP || wall(x, z, a, b)) continue; prev[j] = i; q.push(j) } }
  if (prev[A] < 0) return []
  const out: [number, number][] = []; for (let i = A; i !== B; i = prev[i]) out.push([(i % W) + ox + 0.5, ((i / W) | 0) + oz + 0.5]); out.push(to); return out
}
/** Hacia un sitio lejano, por etapas: devuelve el camino entero si está cerca, o el tramo siguiente. Prefiere los caminos antiguos. */
export function travel(t: Terrain, s: Solids, from: [number, number], to: [number, number]): [number, number][] {
  const d = Math.hypot(to[0] - from[0], to[1] - from[1]), under = regionOf(from[0], from[1]) === 2 || regionOf(to[0], to[1]) === 2
  if (under || d < 240) { const r = route(t, s, from, to); if (r.length || under || d < 120) return r }
  let wp: [number, number] | null = null, best = 220
  for (let i = 0; i < TRAILS.length; i++) { const a = onTrail(i, ...from), b = onTrail(i, ...to); if (b.d > 130 || Math.abs(a.u - b.u) < 60 || a.d >= best || (a.d > 40 && a.d > d * 0.7)) continue; best = a.d; wp = trailAt(i, a.d > 14 ? a.u : a.u + Math.sign(b.u - a.u) * Math.min(80, Math.abs(b.u - a.u))) }
  if (wp && Math.hypot(wp[0] - from[0], wp[1] - from[1]) > 110) { const r = route(t, s, from, wp); if (r.length) return r; wp = null }
  const k = Math.min(1, 80 / d), [x, z] = wp ?? [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]
  for (const [a, b] of [[0, 0], [4, 0], [0, 4], [-5, 0], [0, -5], [12, 12], [-12, 12], [12, -12], [-12, -12], [26, 0], [0, 26], [-26, 0], [0, -26]]) { const X = Math.floor(x + a) + 0.5, Z = Math.floor(z + b) + 0.5; if (t.height(X, Z) === VOID || t.type(X, Z) === T.agua || nearDiscs(s, X, Z).some((q) => !(q.id && s.off.has(q.id)) && Math.hypot(q.x - X, q.z - Z) < q.r + 0.5)) continue; const r = route(t, s, from, [X, Z], 28); if (r.length) return r }
  return []
}
const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const memo = new WeakMap<Solids, { key: string; shut: Uint8Array; H: Float32Array }[]>()
function blocked(t: Terrain, s: Solids, ox: number, oz: number, W: number) {
  const key = `${s.rev}:${ox}:${oz}:${W}`, list = memo.get(s) ?? []; const old = list.find((q) => q.key === key); if (old) return old
  const m = new Uint8Array(W * W), H = new Float32Array(W * W); for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) H[z * W + x] = t.height(x + ox, z + oz)
  const mark = (x0: number, x1: number, z0: number, z1: number, f: (X: number, Z: number, h: number) => boolean) => { for (let z = Math.max(0, Math.floor(z0) - oz); z <= Math.min(W - 1, z1 - oz); z++) for (let x = Math.max(0, Math.floor(x0) - ox); x <= Math.min(W - 1, x1 - ox); x++) if (f(x + ox + 0.5, z + oz + 0.5, H[z * W + x])) m[z * W + x] = 1 }
  const disc = (d: Disc) => { if (!(d.id && s.off.has(d.id))) mark(d.x - d.r - 1, d.x + d.r + 1, d.z - d.r - 1, d.z + d.r + 1, (X, Z, h) => h + 0.2 < d.y1 && Math.hypot(d.x - X, d.z - Z) < d.r + 0.3) }
  for (const w of s.walls) if (!(w.id && s.off.has(w.id))) mark(w.x0 - 1, w.x1 + 1, w.z0 - 1, w.z1 + 1, (X, Z, h) => h + 0.3 < w.y1 && h + 1.2 > w.y0 && X > w.x0 - 0.3 && X < w.x1 + 0.3 && Z > w.z0 - 0.3 && Z < w.z1 + 0.3)
  s.discs.forEach(disc); for (const p of patches(t, ox + W / 2, oz + W / 2, W / 2 - 1)) p.discs.forEach(disc)
  for (const L of [s.extra, s.gates]) for (const w of L) mark(w.x0 - 0.2, w.x1 + 0.2, w.z0 - 0.2, w.z1 + 0.2, (X, Z) => X > w.x0 - 0.28 && X < w.x1 + 0.28 && Z > w.z0 - 0.28 && Z < w.z1 + 0.28)
  const e = { key, shut: m, H }; memo.set(s, [e, ...list.filter((q) => q.key.startsWith(`${s.rev}:`))].slice(0, 6)); return e
}
