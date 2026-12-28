import { hash2, mulberry, vnoise } from './rng'

/** Cuevas: cada una es un plano de 64×64 con salas y pasillos, guardado lejos del mundo de arriba. */
export const CAVE_X = -24000
export const CS = 64
export const isCave = (x: number) => x < -300
export const GRUTA = 6, PENA = 7, AGUA = 4, NADA = -40
export type CaveDecor = 'cristal' | 'veta' | 'hongo' | 'colmillo' | 'mural' | 'cofre' | 'salida'
export interface Cave { i: number; j: number; x0: number; z0: number; h: Float32Array; t: Uint8Array; rooms: { x: number; z: number; r: number; y: number; depth: number }[]; entry: [number, number]; chest: [number, number]; mural: [number, number] | null; decor: { kind: CaveDecor; x: number; z: number; s: number; r: number }[]; picks: { kind: 'seta' | 'piedra'; x: number; z: number }[] }
export const caveIndex = (x: number, z: number): [number, number] => [Math.floor((x - CAVE_X) / CS), Math.floor(z / CS)]

export function makeCave(i: number, j: number, seed: number): Cave {
  const r = mulberry(hash2(i, j, seed ^ 0xca7e)), h = new Float32Array(CS * CS).fill(NADA), t = new Uint8Array(CS * CS), x0 = CAVE_X + i * CS, z0 = j * CS, q = hash2(i, j, 3) % 997
  const rooms: Cave['rooms'] = [{ x: 49, z: 49, r: 5, y: 2, depth: 0 }], links: [number, number][] = [], want = i < 0 ? 4 - i : 5 + ((r() * 5) | 0)
  // Se va hacia el fondo: casi siempre se sigue desde la última sala, y a veces sale un ramal
  for (let k = 0; k < 400 && rooms.length < want; k++) {
    const from = r() < 0.68 ? rooms.length - 1 : (r() * rooms.length) | 0, o = rooms[from], a = r() * 6.283, d = 12 + r() * 7, R = 3.4 + r() * 2.8, x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d
    if (x < 10 || z < 10 || x > 54 || z > 54 || rooms.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + R + 3.4)) continue
    rooms.push({ x, z, r: R, y: 2 + 0.5 * ((o.depth + 1) % 2), depth: o.depth + 1 }); links.push([from, rooms.length - 1])
  }
  const set = (x: number, z: number, y: number, ty: number) => { if (x > 2 && z > 2 && x < CS - 2 && z < CS - 2) { h[z * CS + x] = y; t[z * CS + x] = ty } }
  for (const [a, b] of links) { const A = rooms[a], B = rooms[b], L = Math.hypot(B.x - A.x, B.z - A.z), nx = -(B.z - A.z) / L, nz = (B.x - A.x) / L; for (let k = 0; k <= L * 3; k++) { const u = k / (L * 3), w = Math.sin(u * Math.PI) * (vnoise(u * 3, a + b * 7, q) - 0.5) * 7, cx = A.x + (B.x - A.x) * u + nx * w, cz = A.z + (B.z - A.z) * u + nz * w; for (let zz = -2; zz <= 2; zz++) for (let xx = -2; xx <= 2; xx++) if (Math.hypot(xx, zz) < 1.5) set(Math.floor(cx + xx), Math.floor(cz + zz), u < 0.5 ? A.y : B.y, GRUTA) } }
  for (const p of rooms) for (let z = Math.floor(p.z - p.r - 1); z <= p.z + p.r + 1; z++) for (let x = Math.floor(p.x - p.r - 1); x <= p.x + p.r + 1; x++) if (Math.hypot(x + 0.5 - p.x, z + 0.5 - p.z) < p.r * (0.74 + vnoise(x / 2.5, z / 2.5, q) * 0.5)) set(x, z, p.y, GRUTA)
  const deep = rooms.reduce((a, b) => (b.depth > a.depth ? b : a)), side = rooms.filter((p) => p !== deep && p !== rooms[0]), lake = side.find((p) => p.r > 4.3)
  if (lake) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) if (t[z * CS + x] === GRUTA && Math.hypot(x + 0.5 - lake.x, z + 0.5 - lake.z) < lake.r * 0.62) set(x, z, lake.y - 0.5, AGUA)
  const floor = (x: number, z: number) => x >= 0 && z >= 0 && x < CS && z < CS && (t[z * CS + x] === GRUTA || t[z * CS + x] === AGUA)
  // Paredes: solo por detrás, como una maqueta abierta. Si taparían otra sala, se quedan bajas.
  const walls: [number, number, number][] = []
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) if (!floor(x, z)) { let y = 0; for (const [a, b] of [[1, 0], [0, 1], [1, 1], [2, 0], [0, 2], [2, 1], [1, 2]]) if (floor(x + a, z + b)) y = Math.max(y, h[(z + b) * CS + x + a]); if (!y) continue; let low = false; for (let k = 1; k < 8; k++) if (floor(x - k, z - k) || (k < 4 && (floor(x - k, z) || floor(x, z - k)))) low = true; walls.push([x, z, low ? y + 0.9 : y + 2.6 + (hash2(x >> 1, z >> 1, q) % 5) * 0.4]) }
  for (const [x, z, y] of walls) { h[z * CS + x] = y; t[z * CS + x] = PENA }
  const decor: Cave['decor'] = [], W = (x: number) => x0 + x, Z = (z: number) => z0 + z, E = rooms[0], chest: [number, number] = [W(Math.floor(deep.x) + 0.5), Z(Math.floor(deep.z) + 0.5)], entry: [number, number] = [W(E.x), Z(E.z + 0.5)]
  decor.push({ kind: 'cofre', x: chest[0], z: chest[1], s: 1, r: 0 }, { kind: 'salida', x: W(E.x - 1.2), z: Z(E.z - 1.4), s: 1, r: 0 })
  // Un mural en una pared del fondo, mirando a la cámara
  let mural: Cave['mural'] = null; const M = side.length ? side[side.length - 1] : deep; for (let z = Math.floor(M.z); z > 1 && !mural; z--) { const x = Math.floor(M.x); if (t[z * CS + x] === PENA) { if (t[(z + 1) * CS + x] === GRUTA && h[z * CS + x] > M.y + 2) mural = [W(x + 0.5), Z(z + 1.5)]; break } }
  if (mural) decor.push({ kind: 'mural', x: mural[0], z: mural[1], s: 1, r: 0 })
  const free = (x: number, z: number, d: number) => !decor.some((k) => Math.hypot(k.x - x, k.z - z) < d) && Math.hypot(entry[0] - x, entry[1] - z) > 2.2
  for (const p of rooms) {
    const n = 3 + ((p.r * 0.9) | 0) + (p === deep ? 2 : 0)
    for (let k = 0, put = 0; k < 40 && put < n; k++) { // Pegado a las paredes: el centro queda libre para pasar
      const a = r() * 6.283, d = p.r * (0.62 + r() * 0.3), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, u = r(); if (t[Math.floor(z) * CS + Math.floor(x)] !== GRUTA || !free(W(x), Z(z), 1.5)) continue
      if (links.some(([m, o]) => { const A = rooms[m], B = rooms[o]; if (A !== p && B !== p) return false; const q = A === p ? B : A, e = Math.atan2(q.z - p.z, q.x - p.x); return Math.abs(Math.atan2(Math.sin(a - e), Math.cos(a - e))) < 0.62 })) continue
      const kind: CaveDecor = u < 0.22 ? 'veta' : u < 0.46 ? 'cristal' : u < 0.78 ? 'hongo' : 'colmillo'; decor.push({ kind, x: W(x), z: Z(z), s: kind === 'hongo' ? 0.45 + r() * 0.4 : 0.8 + r() * 0.35, r: r() * 6 }); put++
    }
  }
  // Que nada tape el paso: si no se llega al cofre, se quita lo que estorba
  const clear = () => { const no = new Uint8Array(CS * CS); for (const d of decor) if (!['cofre', 'salida', 'mural'].includes(d.kind)) for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) { const X = Math.floor(d.x - x0) + x, Zz = Math.floor(d.z - z0) + z; if (Math.hypot(X + 0.5 + x0 - d.x, Zz + 0.5 + z0 - d.z) < 0.5 * d.s + 0.32) no[Zz * CS + X] = 1 } const s = Math.floor(entry[1] - z0) * CS + Math.floor(entry[0] - x0), e = Math.floor(chest[1] - z0) * CS + Math.floor(chest[0] - x0), L = [s]; no[s] = 1; for (let k = 0; k < L.length; k++) for (const q of [1, -1, CS, -CS]) { const n = L[k] + q; if (n === e) return true; if (!no[n] && (t[n] === GRUTA || t[n] === AGUA)) { no[n] = 1; L.push(n) } } return false }
  if (!clear()) decor.splice(0, decor.length, ...decor.filter((d) => ['cofre', 'salida', 'mural'].includes(d.kind)))
  const picks: Cave['picks'] = []; for (const p of rooms) for (let k = 0; k < 4; k++) { const a = r() * 6.283, d = r() * p.r * 0.7, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (t[Math.floor(z) * CS + Math.floor(x)] === GRUTA && free(W(x), Z(z), 1.1)) picks.push({ kind: r() < 0.55 ? 'seta' : 'piedra', x: W(x), z: Z(z) }) }
  return { i, j, x0, z0, h, t, rooms, entry, chest, mural, decor, picks }
}
