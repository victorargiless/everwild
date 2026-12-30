import { PIECE, type Piece, type PieceId } from './craft'
import type { ItemId } from './items'
import type { Stack } from './protocol'
import { nearDiscs } from './movement'
import { SOLAR, type Box, type Poi, type Solids } from './decor'
import { T, VOID, type Terrain } from './terrain'

/** Una pieza colocada. x, z: casilla. r: cuarto de vuelta. En los bordes, r par = lado norte; impar = lado oeste. */
export interface Built { id: string; k: PieceId; x: number; z: number; r: number; v: number; by?: string; at?: number
  /** Huerto: qué crece, horas crecidas y hasta cuándo está mojado. En el secadero, qué cuelga y cuánto. */
  crop?: ItemId; g?: number; wet?: number
  /** Lo guardado en una despensa o un baúl. */
  store?: Stack[] }
export const WALL_H = 2.2

export function cellsOf(b: Pick<Built, 'k' | 'x' | 'z' | 'r'>): [number, number][] { const p = PIECE[b.k], w = p.w ?? 1, d = p.d ?? 1, [W, D] = b.r % 2 ? [d, w] : [w, d], out: [number, number][] = []; for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) out.push([b.x + i, b.z + j]); return out }
/** Centro de la pieza en el mundo. */
export function centerOf(b: Pick<Built, 'k' | 'x' | 'z' | 'r'>): [number, number] { const p = PIECE[b.k]; if (p.layer === 'borde') return b.r % 2 ? [b.x, b.z + 0.5] : [b.x + 0.5, b.z]; const c = cellsOf(b); return [c.reduce((s, q) => s + q[0] + 0.5, 0) / c.length, c.reduce((s, q) => s + q[1] + 0.5, 0) / c.length] }

const slotsOf = (b: Pick<Built, 'k' | 'x' | 'z' | 'r'>) => { const p = PIECE[b.k]; return p.layer === 'borde' ? [`b${b.r % 2}:${b.x}:${b.z}`] : cellsOf(b).map(([x, z]) => `${b.k === 'alfombra' ? 'a' : p.layer[0]}:${x}:${z}`) }

/** Lo que cierra una casa. Las vallas y los adornos no sostienen un tejado. */
const WALLS: PieceId[] = ['pared', 'ventana', 'puerta', 'muro', 'arco'], ROOM = 900

/** Todo lo construido, con índice por casilla. Mismo código en servidor y cliente. */
export class Builds {
  readonly all = new Map<string, Built>()
  private slot = new Map<string, string>()
  constructor(private t: Terrain, private s: Solids, private spots: Poi[]) {}
  set(list: Built[]) { this.all.clear(); this.slot.clear(); for (const b of list) this.put(b); this.refresh() }
  private put(b: Built) { this.all.set(b.id, b); for (const k of slotsOf(b)) this.slot.set(k, b.id) }
  add(b: Built) { this.put(b); this.refresh() }
  remove(id: string) { const b = this.all.get(id); if (!b) return; this.all.delete(id); for (const k of slotsOf(b)) if (this.slot.get(k) === id) this.slot.delete(k); this.refresh() }
  at(layer: 'suelo' | 'alfombra' | 'objeto' | 'techo', x: number, z: number) { const id = this.slot.get(`${layer[0]}:${x}:${z}`); return id ? this.all.get(id) : undefined }
  edge(side: 0 | 1, x: number, z: number) { const id = this.slot.get(`b${side}:${x}:${z}`); return id ? this.all.get(id) : undefined }

  /** Las casillas de la casa que rodean las paredes, o null si por algún lado queda abierta. */
  room(x: number, z: number): [number, number][] | null {
    const y = this.y(x, z), seen = new Set([`${x}:${z}`]), L: [number, number][] = [[x, z]], wall = (s: 0 | 1, a: number, b: number) => { const e = this.edge(s, a, b); return !!e && WALLS.includes(e.k) }; if (y === VOID) return null
    for (let i = 0; i < L.length; i++) { const [a, b] = L[i]; if (L.length > ROOM || Math.abs(this.y(a, b) - y) > 1.1) return null
      for (const [s, p, q, m, n] of [[0, a, b, a, b - 1], [0, a, b + 1, a, b + 1], [1, a, b, a - 1, b], [1, a + 1, b, a + 1, b]] as [0 | 1, number, number, number, number][]) { const k = `${m}:${n}`; if (!seen.has(k) && !wall(s, p, q)) { seen.add(k); L.push([m, n]) } } }
    return L.sort((p, q) => p[0] - q[0] || p[1] - q[1])
  }
  /** Lo que cubre un tejado puesto aquí: toda la casa si está cerrada; si no, una casilla. */
  roofing(x: number, z: number): { cells: [number, number][]; house: boolean } { const r = this.room(x, z); return r ? { cells: r.filter(([a, b]) => !this.at('techo', a, b) && !this.why({ k: 'tejado', x: a, z: b, r: 0 })), house: true } : { cells: this.at('techo', x, z) ? [] : [[x, z]], house: false } }
  /**
   * Los tejados terminados: casas cerradas y cubiertas del todo, y también las que tienen algún hueco en las paredes
   * si casi todo el borde del techo se apoya en una. Lo demás (porches, techos a medias) se queda plano.
   */
  roofs(): { id: string; cells: [number, number][] }[] {
    const out: { id: string; cells: [number, number][] }[] = [], seen = new Set<string>(), wall = (s: 0 | 1, a: number, b: number) => { const e = this.edge(s, a, b); return !!e && WALLS.includes(e.k) }
    for (const b of this.all.values()) {
      if (b.k !== 'tejado' || seen.has(`${b.x}:${b.z}`)) continue
      const r = this.room(b.x, b.z); if (r) { const all = r.every(([x, z]) => this.at('techo', x, z)); for (const [x, z] of r) seen.add(`${x}:${z}`); if (all) out.push({ id: `${r[0]}`, cells: r }); continue }
      const L: [number, number][] = [[b.x, b.z]]; seen.add(`${b.x}:${b.z}`); let edge = 0, held = 0
      for (let i = 0; i < L.length; i++) { const [a, c] = L[i]; for (const [s, p, q, m, n] of [[0, a, c, a, c - 1], [0, a, c + 1, a, c + 1], [1, a, c, a - 1, c], [1, a + 1, c, a + 1, c]] as [0 | 1, number, number, number, number][]) { const w = wall(s, p, q), over = this.at('techo', m, n); if (w || !over) { edge++; if (w) held++ } else if (!seen.has(`${m}:${n}`)) { seen.add(`${m}:${n}`); L.push([m, n]) } } }
      if (L.length >= 4 && held / edge >= 0.7) { L.sort((p, q) => p[0] - q[0] || p[1] - q[1]); out.push({ id: `${L[0]}`, cells: L }) }
    }
    return out
  }
  /** Los trozos de tejado que se quitan juntos. */
  roofOf(b: Built): Built[] { return (this.room(b.x, b.z) ?? [[b.x, b.z]]).map(([x, z]) => this.at('techo', x, z)).filter((q): q is Built => !!q) }

  /** Por qué no cabe, o null si cabe. */
  why(b: Pick<Built, 'k' | 'x' | 'z' | 'r'>): string | null {
    const p: Piece = PIECE[b.k], cells = p.layer === 'borde' ? ([[b.x, b.z]] as [number, number][]) : cellsOf(b), y0 = this.y(b.x, b.z), t = this.t
    for (const k of slotsOf(b)) if (this.slot.has(k)) return 'Ya hay algo ahí'
    if (p.layer === 'borde') { const o: [number, number] = b.r % 2 ? [b.x - 1, b.z] : [b.x, b.z - 1]; if (y0 === VOID && this.y(...o) === VOID) return 'Ahí no hay suelo'; const c = centerOf(b); return this.clash(c[0] - 0.3, c[0] + 0.3, c[1] - 0.3, c[1] + 0.3, true) }
    for (const [x, z] of cells) {
      if (t.height(x, z) === VOID) return 'Ahí no hay suelo'
      if (p.layer === 'techo') continue // Va apoyado en las paredes: da igual lo que haya debajo
      if (t.type(x, z) === T.agua || t.type(x, z) === T.pena || t.isThin(x, z)) return 'Ahí no aguanta'
      if (Math.abs(this.y(x, z) - y0) > 0.01) return 'El terreno no está llano'
      if (p.layer === 'objeto') { const o = this.edge(0, x, z), q = this.edge(1, x, z); if (cells.length > 1 && ((o && cells.some((c) => c[0] === x && c[1] === z - 1)) || (q && cells.some((c) => c[0] === x - 1 && c[1] === z)))) return 'Hay una pared en medio' }
    }
    if (p.layer === 'techo') return null
    const xs = cells.map((c) => c[0]), zs = cells.map((c) => c[1]); return this.clash(Math.min(...xs) + 0.08, Math.max(...xs) + 0.92, Math.min(...zs) + 0.08, Math.max(...zs) + 0.92, false)
  }
  private clash(x0: number, x1: number, z0: number, z1: number, thin: boolean): string | null {
    const far = (x: number, z: number, r: number) => { const dx = x - Math.max(x0, Math.min(x, x1)), dz = z - Math.max(z0, Math.min(z, z1)); return dx * dx + dz * dz >= r * r }
    // Donde irá una obra tampoco se construye.
    for (const d of new Set([[x0, z0], [x1, z0], [x0, z1], [x1, z1]].flatMap(([a, b]) => nearDiscs(this.s, a, b)))) if (!(d.id?.startsWith('d') && this.s.off.has(d.id)) && !far(d.x, d.z, d.r)) return d.id?.startsWith('d') ? 'Estorba un árbol o una roca' : 'Ahí no cabe'
    for (const w of this.s.walls) if (x1 > w.x0 && x0 < w.x1 && z1 > w.z0 && z0 < w.z1) return 'Ahí no cabe'
    for (const p of this.spots) if (!thin && !far(p.x, p.z, 0.9)) return 'Deja libre ese sitio'
    const st = this.t; for (let x = Math.floor(x0); x <= Math.floor(x1); x++) for (let z = Math.floor(z0); z <= Math.floor(z1); z++) { const h = st.height(x, z); if (h !== VOID && st.isStair(x, z)) return 'Estorbaría en la escalera' }
    return null
  }
  y(x: number, z: number) { return this.t.height(x, z) }

  /** Vuelca las piezas en los choques del mundo. */
  private refresh() {
    const out: Box[] = []
    for (const b of this.all.values()) {
      const p = PIECE[b.k], y = Math.max(this.y(b.x, b.z), p.layer === 'borde' ? this.y(b.x - (b.r % 2), b.z - (b.r % 2 ? 0 : 1)) : VOID); if (!p.solid || y === VOID) continue
      if (p.layer === 'borde') { out.push(b.r % 2 ? { x0: b.x - 0.09, x1: b.x + 0.09, z0: b.z - 0.05, z1: b.z + 1.05, y0: y - 0.5, y1: y + p.solid } : { x0: b.x - 0.05, x1: b.x + 1.05, z0: b.z - 0.09, z1: b.z + 0.09, y0: y - 0.5, y1: y + p.solid }); continue }
      const c = cellsOf(b), e = p.id === 'farol' || p.id === 'lampara' || p.id === 'silla' || p.id === 'maceta' ? 0.3 : 0.14; out.push({ x0: Math.min(...c.map((q) => q[0])) + e, x1: Math.max(...c.map((q) => q[0])) + 1 - e, z0: Math.min(...c.map((q) => q[1])) + e, z1: Math.max(...c.map((q) => q[1])) + 1 - e, y0: y - 0.5, y1: y + p.solid })
    }
    this.s.extra = out; this.s.rev++
  }
  near(k: PieceId[], x: number, z: number, r: number): Built | undefined { let best: Built | undefined, d = r; for (const b of this.all.values()) if (k.includes(b.k)) { const c = centerOf(b), q = Math.hypot(c[0] - x, c[1] - z); if (q < d) { d = q; best = b } } return best }
  /** Las casillas de huerto pegadas a esta, de cerca a lejos. */
  plots(b: Built): Built[] { const L = [b], seen = new Set([b.id]); for (let i = 0; i < L.length && L.length < 60; i++) for (const [a, c] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { const q = this.at('objeto', L[i].x + a, L[i].z + c); if (q?.k === 'huerto' && !seen.has(q.id)) { seen.add(q.id); L.push(q) } } return L }
  /** Despensas y baúles a mano. */
  stores(x: number, z: number, r: number): Built[] { return [...this.all.values()].filter((b) => { if (!b.store?.length) return false; const c = centerOf(b); return Math.hypot(c[0] - x, c[1] - z) < r }) }
  count(k: PieceId | PieceId[], solar = false) { const K = Array.isArray(k) ? k : [k]; let n = 0; for (const b of this.all.values()) if (K.includes(b.k) && (!solar || inSolar(b))) n++; return n }
}
/** ¿Está en el solar de Vera? Los bordes del perímetro también cuentan. */
export const inSolar = (b: Pick<Built, 'x' | 'z'>) => b.x >= SOLAR.x0 && b.x <= SOLAR.x1 && b.z >= SOLAR.z0 && b.z <= SOLAR.z1

/** Lo que pide la casa de Vera. */
export const HOUSE_NEEDS: { label: string; k: PieceId[]; n: number }[] = [{ label: 'Suelo', k: ['suelo'], n: 12 }, { label: 'Paredes', k: ['pared', 'ventana'], n: 12 }, { label: 'Ventana', k: ['ventana'], n: 1 }, { label: 'Puerta', k: ['puerta'], n: 1 }, { label: 'Tejado', k: ['tejado'], n: 12 }]
export const HOME_NEEDS: { label: string; k: PieceId[]; n: number }[] = [{ label: 'Cama', k: ['cama'], n: 1 }, { label: 'Mesa', k: ['comedor'], n: 1 }, { label: 'Sillas', k: ['silla'], n: 2 }, { label: 'Lámpara', k: ['lampara', 'chimenea'], n: 1 }]

