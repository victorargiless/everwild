/** Aleatoriedad reproducible: la misma semilla da siempre el mismo mundo. */
export type Rng = () => number

export function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

export function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  return (h ^ (h >>> 13)) >>> 0
}

export function mulberry(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Ruido suave en 0..1. */
export function vnoise(x: number, z: number, k = 0) { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), q = k * 131 + 7; return (((hash2(i, j, q) % 1024) * (1 - s) + (hash2(i + 1, j, q) % 1024) * s) * (1 - t) + ((hash2(i, j + 1, q) % 1024) * (1 - s) + (hash2(i + 1, j + 1, q) % 1024) * s) * t) / 1023 }
