import type { ItemId } from './items'
import { hash2 } from './rng'

/** Tierras: el mundo se reparte en comarcas de unos 200 m, cada una con su paisaje y con cosas que no hay en las demás. */
export const LAND = { bosque: 0, nieve: 1, otono: 2, pradera: 3, lagos: 4, canon: 5, setas: 6 } as const
export const LAND_INFO: [string, string][] = [['Bosque Hondo', 'Árboles viejos y claros tranquilos'], ['Tierras Blancas', 'Solo aquí crecen flores de nieve'], ['Bosque de las Castañas', 'Siempre es otoño. Hay castañas por el suelo'], ['Las Praderas', 'Flores, caballos y miel'], ['Los Mil Lagos', 'Puentes, buena pesca y lirios de agua'], ['El Cañón Rojo', 'Barro bueno y huesos muy viejos'], ['Bosque de Setas', 'Suelta esporas. De noche brilla solo']]
/** Lo que solo se encuentra en cada tierra. */
export const LAND_OWN: ItemId[][] = [['pina'], ['flornieve', 'arandano'], ['castana', 'ambar'], ['miel', 'trigo'], ['lirio', 'perla'], ['arcilla', 'tuna', 'fosil'], ['espora', 'trufa']]
export interface Land { k: number; i: number; j: number; x: number; z: number; w: number }
const S = 200, centers = new Map<number, [number, number]>()
const center = (i: number, j: number, seed: number): [number, number] => { const key = (j + 5000) * 20000 + i + 5000, o = centers.get(key); if (o && lastSeed === seed) return o; if (lastSeed !== seed || centers.size > 4000) { centers.clear(); lastSeed = seed } const h = hash2(i, j, seed ^ 0x1a4d), c: [number, number] = i === 0 && j === 0 ? [130, 100] : [i * S + 130 + (h % 80) - 40, j * S + 100 + ((h >>> 9) % 80) - 40]; centers.set(key, c); return c }
let lastSeed = -1
/** Las siete se turnan de forma que nunca hay dos iguales pegadas; el orden cambia con la semilla. */
const kind = (i: number, j: number, seed: number) => { const n = (((i + 3 * j) % 7) + 7) % 7; if (!n) return 0; const order = [1, 2, 3, 4, 5, 6]; for (let a = 5; a > 0; a--) { const b = hash2(a, 7, seed) % (a + 1); [order[a], order[b]] = [order[b], order[a]] } return order[n - 1] }
const kinds = new Map<number, number>(); let kindSeed = -1
const kindOf = (i: number, j: number, seed: number) => { if (kindSeed !== seed) { kinds.clear(); kindSeed = seed; for (let n = 0; n < 7; n++) kinds.set(n, kind(n, 0, seed)) } return kinds.get((((i + 3 * j) % 7) + 7) % 7)! }
/** Comarca de un punto. w va de 0 en la frontera a 1 bien adentro. */
export function landOf(x: number, z: number, seed: number): Land {
  const a = Math.floor((x - 30) / S), b = Math.floor(z / S); let d1 = 1e9, d2 = 1e9, I = a, J = b, C: [number, number] = [0, 0]
  for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) { const c = center(i, j, seed), d = Math.hypot(c[0] - x, c[1] - z); if (d < d1) { d2 = d1; d1 = d; I = i; J = j; C = c } else if (d < d2) d2 = d }
  return { k: kindOf(I, J, seed), i: I, j: J, x: C[0], z: C[1], w: Math.min(1, (d2 - d1) / 44) }
}
/** La comarca número (i, j). */
export const landAt = (i: number, j: number, seed: number): Land => { const c = center(i, j, seed); return { k: kindOf(i, j, seed), i, j, x: c[0], z: c[1], w: 1 } }
