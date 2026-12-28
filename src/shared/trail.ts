/** Caminos antiguos: losas medio comidas por la hierba que unen los lugares de la historia. */
type P2 = readonly [number, number]
interface Trail { a: P2; b: P2; big: number; small: number }
export const TRAILS: Trail[] = [
  { a: [106, 76], b: [901, 173], big: 20, small: 4 }, // del campamento al refugio de Vera
  { a: [106, 86], b: [92, 833], big: 9, small: 3 }, // bosque abajo, hasta el puente colgante
  { a: [899, 182], b: [94, 829], big: 26, small: 5 }, // del refugio al puente
]
const LEN = TRAILS.map((t) => Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]))
const bend = (i: number, u: number) => { const t = TRAILS[i], e = Math.max(0, Math.min(1, u / 60, (LEN[i] - u) / 60)); return e * (t.big * Math.sin(u / 44 + i * 2) + t.small * Math.sin(u / 15 + i)) }
export const trailLength = (i: number) => LEN[i]
/** Punto del camino i a u metros de su inicio. off: hacia un lado. */
export function trailAt(i: number, u: number, off = 0): [number, number] { const { a, b } = TRAILS[i], L = LEN[i], q = Math.max(0, Math.min(L, u)), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, v = bend(i, q) + off; return [a[0] + dx * q - dz * v, a[1] + dz * q + dx * v] }
/** Metros recorridos y distancia al camino i. */
export function onTrail(i: number, x: number, z: number): { u: number; d: number } { const { a, b } = TRAILS[i], L = LEN[i], dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, u = (x - a[0]) * dx + (z - a[1]) * dz, q = Math.max(0, Math.min(L, u)), v = -(x - a[0]) * dz + (z - a[1]) * dx; return { u: q, d: Math.hypot(u - q, v - bend(i, q)) } }
/** Distancia al camino más cercano, o 99 si queda lejos. */
export function trailDist(x: number, z: number) { let m = 99; if (x < 60 || z < 40 || x > 960 || z > 880) return m; for (let i = 0; i < TRAILS.length; i++) m = Math.min(m, onTrail(i, x, z).d); return m }
