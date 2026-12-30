import * as THREE from 'three'
import { BUTTES, decor, hitoRing, type Decor } from '../../shared/decor'
import type { WorldInfo } from '../../shared/protocol'
import { hash2, mulberry } from '../../shared/rng'
import { PICKABLE, type Prop, ScatterCache } from '../../shared/scatter'
import { OBRAS, type ObraId } from '../../shared/craft'
import { stepIndex } from '../../shared/story'
import { isCave } from '../../shared/cave'
import { trailDist } from '../../shared/trail'
import { LAND } from '../../shared/land'
import { outside, patch, wildDecor } from '../../shared/wild'
import { C, inForest, N, PLACES, regionOf, T, VOID, type Terrain } from '../../shared/terrain'
import { glowMat, K, paint, U } from '../render/paint'
import { SP } from '../render/sprites'
import { type C3, Geo, rgb, v3, WHITE } from './geo'
import { obraGeo, pieceGeo } from './pieces'

const BRICK: C3 = WHITE, WOOD = rgb(150, 96, 62), WOODD = rgb(104, 62, 44), PLANK = rgb(168, 154, 142), STONE = rgb(178, 172, 168), STONED = rgb(132, 126, 130), TEAL = rgb(74, 166, 154), TEALD = rgb(44, 118, 118), CREAM = rgb(240, 232, 212), GOLD = rgb(226, 166, 66), IRON = rgb(78, 66, 72), BLUE = rgb(66, 124, 184), RED = rgb(190, 62, 48), STRAW = rgb(176, 148, 120), DARK = rgb(52, 28, 32), CLAY = rgb(198, 104, 72)
const tint = (c: C3, k: number): C3 => [c[0] * k, c[1] * k, c[2] * k]
const LEAF: C3[] = [rgb(196, 214, 98), rgb(178, 208, 104), rgb(214, 220, 104), rgb(156, 196, 106)], FALL: C3[] = [rgb(226, 150, 70), rgb(214, 116, 66)], GRASS = rgb(176, 192, 84)

/** Trozo de mundo de 32 m: solo se dibuja si entra en cuadro. */
interface Tile { g: Geo; s: Geo; p: Geo; body?: THREE.Mesh; crown?: THREE.Mesh; picks?: THREE.Mesh; keepG: Float32Array; keepS: Float32Array; keepP: Float32Array; items: Map<string, [number, number]>; ids: string[]; tufts?: Map<string, number[]> }

/** Toda la ciudad, levantada por código sobre el mapa compartido. */
export class City {
  readonly group = new THREE.Group()
  readonly scatter: ScatterCache
  readonly lamps: { p: THREE.Vector3; c: number; i: number; d: number; obra?: ObraId }[] = []
  private cells: Float32Array; private halos!: THREE.Points; private sets = new Map<ObraId, [Geo, Geo]>(); private setM = new Map<ObraId, THREE.Mesh[]>(); private paved = ''
  private sails = new THREE.Group(); private lid = new THREE.Group(); private far = new THREE.Group();
  private lidA = 0; private span = new Map<string, [number, number, number, number, Tile]>(); private tiles = new Map<string, Tile>(); private cur: Tile | null = null; private local = new Map<string, Decor[]>(); private slots = new Array<string>(64).fill(''); private taken = new Set<string>(); private info: WorldInfo | null = null; private home = stepIndex('casa'); private gone = new Set<string>(); private stumps = new Map<string, THREE.Mesh>(); private falls: { o: THREE.Group; t: number; x: number; z: number }[] = []; private things = new Map<string, Decor>(); private works = new Map<ObraId, [THREE.Mesh, THREE.Mesh]>()
  private flame: THREE.Mesh; private glows = new Map<string, { p: THREE.Vector3; c: number; i: number; d: number }[]>()
  readonly solid: THREE.MeshLambertMaterial; readonly leaf: THREE.MeshLambertMaterial

  constructor(readonly t: Terrain, tex: THREE.Texture) {
    this.scatter = new ScatterCache(t); this.solid = paint(); this.leaf = paint({ sprite: tex, side: THREE.DoubleSide })
    const cells = new Float32Array(N * N * 4).fill(0)
    this.cells = cells; const ct = new THREE.DataTexture(cells, N, N, THREE.RGBAFormat, THREE.FloatType); ct.needsUpdate = true; U.uCells.value = ct
    const g = new Geo(), s = new Geo()
this.decks(g); this.landmarks(g, s)
    for (const d of decor(t)) { if (d.obra) { const [G, S] = this.set(d.obra); this.zone = d.obra; this.prop(G, S, d); this.zone = undefined; continue } const k = `${Math.floor(d.x / C)}:${Math.floor(d.z / C)}`; this.local.has(k) ? this.local.get(k)!.push(d) : this.local.set(k, [d]); if (d.kind === 'olmo' || d.kind === 'roca' || d.kind === 'cristal') this.things.set(d.id, d) }
    this.add(g, this.solid); this.add(s, this.leaf)
    for (const [id, [a, b]] of this.sets) this.setM.set(id, [...(a.p.length ? [this.add(a, this.solid)] : []), ...(b.p.length ? [this.add(b, this.leaf)] : [])]); this.repairs()
    this.flame = this.fire(PLACES.camp.x, t.height(PLACES.camp.x, PLACES.camp.z) + 0.78, PLACES.camp.z); this.halo()
  }
  private zone?: ObraId

  // ───────── Trozos: el mundo se levanta delante de ti y se recoge detrás ─────────
  private load(cx: number, cz: number) {
    const t = this.t, key = `${cx}:${cz}`, q: Tile = { g: new Geo(), s: new Geo(), p: new Geo(), keepG: null!, keepS: null!, keepP: null!, items: new Map(), ids: [] }; this.cur = q; this.tiles.set(key, q)
    const P = outside(cx, cz) ? patch(t, cx, cz) : null, x0 = cx * C, z0 = cz * C, thing = (d: Decor) => d.kind === 'olmo' || d.kind === 'roca' || d.kind === 'cristal' || d.kind === 'veta'
    if (P && isCave(x0)) { const L = P.decor.flatMap((d) => (d.kind === 'cristal' ? [{ p: v3(d.x + 0.3, d.y + 1, d.z + 0.3), c: 0x6cc8ff, i: 3.4, d: 6 }] : d.kind === 'hongo' ? [{ p: v3(d.x + 0.2, d.y + 0.9, d.z + 0.2), c: 0x7dffb4, i: 2.2, d: 4.5 }] : d.kind === 'salida' ? [{ p: v3(d.x + 0.5, d.y + 2.6, d.z + 0.6), c: 0xffe6b8, i: 9, d: 9 }] : d.kind === 'mural' ? [{ p: v3(d.x, d.y + 1.6, d.z + 0.6), c: 0xffb070, i: 3, d: 4.5 }] : [])); if (L.length) this.glows.set(key, L); this.rock(cx, cz) } else { this.blocks(cx, cz); if (this.real) this.slopes(cx, cz) }
    if (P && !isCave(x0) && x0 > 90) { const L = P.decor.filter((d, i) => d.kind === 'hongo' && i % 3 === 0 && t.biome(d.x, d.z) === LAND.setas).map((d) => ({ p: v3(d.x + 0.3, d.y + 1.2, d.z + 0.3), c: 0x7dffd0, i: 4, d: 6 })); if (L.length) this.glows.set(key, L) }
    BUTTES.forEach((b, i) => { if (Math.floor(b.x / C) === cx && Math.floor(b.z / C) === cz) this.butte(b, i) }); if (P?.tower) this.butte(P.tower, hash2(cx, cz, 9) % 997)
    for (const d of P ? P.decor : this.local.get(key) ?? []) { const a = q.g.p.length, b = q.s.p.length; this.prop(q.g, q.s, this.real ? { ...d, y: d.y + this.ground(d.x, d.z) - this.t.height(d.x, d.z) } : d); if (thing(d)) { this.span.set(d.id, [a, q.g.p.length, b, q.s.p.length, q]); this.things.set(d.id, d); q.ids.push(d.id) } }
    this.greenery(cx, cz); this.pickables(q, P ? P.props : this.scatter.near(x0 + C / 2, z0 + C / 2, C / 2 + 0.01).filter((o) => o.id[0] === 'p' && Math.floor(o.x / C) === cx && Math.floor(o.z / C) === cz)); this.cur = null
    const mk = (geo: Geo, m: THREE.Material): [THREE.Mesh | undefined, Float32Array] => { if (!geo.p.length) return [undefined, new Float32Array()]; const o = this.add(geo, m); o.geometry.computeBoundingSphere(); o.frustumCulled = true; return [o, (o.geometry.attributes.position.array as Float32Array).slice()] }
    ;[q.body, q.keepG] = mk(q.g, this.solid); [q.crown, q.keepS] = mk(q.s, this.leaf); [q.picks, q.keepP] = mk(q.p, this.leaf); q.g = q.s = q.p = null!; for (const c of this.mown) { const [x, z] = c.split(':').map(Number); if (Math.floor(x / C) === cx && Math.floor(z / C) === cz) this.cut(q, c, true) }
    for (const id of q.ids) if (this.gone.has(id)) { this.gone.delete(id); this.fell(id, false) } this.showPicks(q)
  }
  private unload(key: string) { const q = this.tiles.get(key)!; this.tiles.delete(key); this.glows.delete(key); for (const m of [q.body, q.crown, q.picks]) if (m) { this.group.remove(m); m.geometry.dispose() } for (const id of q.ids) { this.span.delete(id); if (id[0] === 'w') this.things.delete(id); const st = this.stumps.get(id); if (st) { this.group.remove(st); st.geometry.dispose(); this.stumps.delete(id) } } }
  /** Mantiene levantado lo que rodea al encuadre. `all`: de golpe, al llegar a un sitio. */
  stream(x: number, z: number, all = false) {
    const cx = Math.floor(x / C), cz = Math.floor(z / C), want: [number, number, number][] = []; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const X = cx + a, Z = cz + b; if (this.tiles.has(`${X}:${Z}`)) continue; const d = Math.max(Math.abs(X * C + 16 - x), Math.abs(Z * C + 16 - z)); want.push([d, X, Z]) }
    want.sort((a, b) => a[0] - b[0]); const now = all ? want : want.slice(0, 1); for (const [, X, Z] of now) this.load(X, Z)
    if (this.tiles.size > 34) for (const k of [...this.tiles.keys()]) { const [a, b] = k.split(':').map(Number); if (Math.abs(a - cx) > 3 || Math.abs(b - cz) > 3) this.unload(k) }
    // El pincel lee el suelo de una rejilla que da la vuelta: se reescribe la parte que cambia
    let dirty = false; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const X = cx + a, Z = cz + b, i = (Z & 7) * 8 + (X & 7), k = `${X}:${Z}`; if (this.slots[i] === k) continue; this.slots[i] = k; dirty = true; this.paint(X, Z) } if (dirty) U.uCells.value!.needsUpdate = true
  }
  private paint(cx: number, cz: number) { const t = this.t; for (let z = cz * C; z < (cz + 1) * C; z++) for (let x = cx * C; x < (cx + 1) * C; x++) { const j = ((z & 255) * 256 + (x & 255)) * 4, b = t.biome(x, z); this.cells[j] = this.paved0(x, z); this.cells[j + 1] = t.height(x, z); this.cells[j + 2] = b === 1 ? 1 : 0; this.cells[j + 3] = b } }
  private set(id: ObraId) { let q = this.sets.get(id); if (!q) this.sets.set(id, (q = [new Geo(), new Geo()])); return q }
  private add(g: Geo, m: THREE.Material, to: THREE.Object3D = this.group) { const q = new THREE.Mesh(g.build(), m); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; to.add(q); return q }

  /** Prepara por adelantado lo que rodea a lo ya levantado, un trozo cada vez, para no dar tirones. */
  private warmed = new Set<string>()
  warm(x: number, z: number) { const cx = Math.floor(x / C), cz = Math.floor(z / C); if (this.warmed.size > 600) this.warmed.clear(); for (let r = 3; r <= 5; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const k = `${cx + a}:${cz + b}`; if (this.warmed.has(k)) continue; this.warmed.add(k); if (outside(cx + a, cz + b)) { patch(this.t, cx + a, cz + b); return } } }

  // ───────── Colinas suaves (aspecto realista) ─────────
  real = false
  /** ¿Es suelo natural, de los que se funden en pendiente con el de al lado? */
  private soft(x: number, z: number) { if (x < 66) return false; const ty = this.t.type(x, z); return (ty === T.hierba || ty === T.losa) && !this.t.isThin(x, z) && this.t.height(x, z) !== VOID }
  /** Altura del vértice (X, Z): la media de sus cuatro casillas. NaN si ahí hay un corte. */
  private corner(X: number, Z: number): number { let s = 0, n = 0, lo = 1e9, hi = -1e9, w = 1e9; for (let a = -1; a < 1; a++) for (let b = -1; b < 1; b++) { const q = this.t.height(X + a, Z + b), ty = this.t.type(X + a, Z + b); if (q === VOID || ty === T.madera) continue; if (ty === T.agua) { w = Math.min(w, q); continue } if (!this.soft(X + a, Z + b)) return NaN; s += q; n++; lo = Math.min(lo, q); hi = Math.max(hi, q) } if (!n || hi - lo > 1.05) return NaN; return w < 1e9 ? Math.min(s / n, w - 0.34) : s / n }
  /** Altura a la que se ve el suelo en un punto cualquiera. */
  ground(x: number, z: number): number { const X = Math.floor(x), Z = Math.floor(z), h = this.t.height(X, Z); if (!this.real || !this.soft(X, Z)) return h; const u = x - X, v = z - Z, c = (a: number, b: number) => { const q = this.corner(X + a, Z + b); return Number.isNaN(q) ? h : q }; return (c(0, 0) * (1 - u) + c(1, 0) * u) * (1 - v) + (c(0, 1) * (1 - u) + c(1, 1) * u) * v }
  /** Lo que se apoya en el suelo sigue la pendiente; lo que está en el aire o en una obra, no. */
  stand(x: number, z: number, y: number) { if (!this.real) return y; const h = this.t.height(x, z); return Math.abs(y - h) < 0.56 ? this.ground(x, z) : y }
  private on(x: number, z: number, y: number) { return v3(x, this.real ? this.ground(x, z) + y - this.t.height(x, z) : y, z) }
  private slopes(cx: number, cz: number) {
    const { g } = this.cur!, t = this.t, W = C + 3, x0 = cx * C - 1, z0 = cz * C - 1, K0 = new Float32Array(W * W); for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) K0[j * W + i] = this.corner(x0 + i, z0 + j)
    const at = (X: number, Z: number, h: number) => { const q = K0[(Z - z0) * W + X - x0]; return Number.isNaN(q) || q === undefined ? h : q }
    // Agua: la orilla la dibuja el terreno al hundirse; la lámina se mete un poco por debajo de la tierra
    const wet = (X: number, Z: number) => t.type(X, Z) === T.agua, near = (X: number, Z: number) => { let m = 9; for (let a = -4; a < 4; a++) for (let b = -4; b < 4; b++) { const d = Math.hypot(a < 0 ? a + 1 : a, b < 0 ? b + 1 : b); if (d < m && !wet(X + a, Z + b)) m = d } return Math.max(0, 1 - m / 3.4) }
    const lvl = (X: number, Z: number, d: number) => { let s = 0, n = 0, lo = 1e9, hi = -1e9; for (let a = -1; a < 1; a++) for (let b = -1; b < 1; b++) if (wet(X + a, Z + b)) { const q = t.height(X + a, Z + b); s += q; n++; lo = Math.min(lo, q); hi = Math.max(hi, q) } return n && hi - lo < 1.05 ? s / n - 0.12 : d }
    for (let z = cz * C; z < (cz + 1) * C; z++) for (let x = cx * C; x < (cx + 1) * C; x++) {
      const own = wet(x, z); let y = own ? t.height(x, z) - 0.12 : 1e9; if (x < 66 && !own) continue
      if (!own) { if (!this.soft(x, z)) continue; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (wet(x + a, z + b)) y = Math.min(y, t.height(x + a, z + b) - 0.12); if (y > 1e8 || t.height(x, z) < y) continue }
      const c = own ? [near(x, z + 1), near(x + 1, z + 1), near(x + 1, z), near(x, z)] : [1, 1, 1, 1]
      const L = (a: number, b: number) => v3(x + a, lvl(x + a, z + b, y), z + b); g.quad(L(0, 1), L(1, 1), L(1, 0), L(0, 0), WHITE, K.agua); const n = g.t.length; [c[0], c[1], c[2], c[0], c[2], c[3]].forEach((q, i) => { g.t[n - 6 + i] = q })
      if (own) for (const [dx, dz] of [[1, 0], [0, 1]]) { const q = t.height(x + dx, z + dz); if (q === VOID || !wet(x + dx, z + dz) || q - 0.12 >= y - 1.01) continue; const o = v3(x + 0.5 + dx / 2, 0, z + 0.5 + dz / 2), e = v3(dz, 0, -dx).multiplyScalar(0.5); g.quad(v3(o.x - e.x, q - 0.12, o.z - e.z), v3(o.x + e.x, q - 0.12, o.z + e.z), v3(o.x + e.x, y, o.z + e.z), v3(o.x - e.x, y, o.z - e.z), WHITE, K.agua, 0.35) }
    }
    for (let z = cz * C; z < (cz + 1) * C; z++) for (let x = cx * C; x < (cx + 1) * C; x++) {
      if (!this.soft(x, z)) continue; const h = t.height(x, z), P = (a: number, b: number) => v3(x + a, at(x + a, z + b, h), z + b), N0 = (a: number, b: number) => { const X = x + a, Z = z + b, m = at(X, Z, h); return v3(at(Math.max(x0, X - 1), Z, m) - at(Math.min(x0 + W - 1, X + 1), Z, m), 2, at(X, Math.max(z0, Z - 1), m) - at(X, Math.min(z0 + W - 1, Z + 1), m)).normalize() }
      const A = P(0, 1), B = P(1, 1), D = P(1, 0), E = P(0, 0), nA = N0(0, 1), nB = N0(1, 1), nD = N0(1, 0), nE = N0(0, 0)
      if (Math.abs(A.y - D.y) < Math.abs(B.y - E.y)) { g.tri(A, B, D, WHITE, K.suelo, 0, [nA, nB, nD]); g.tri(A, D, E, WHITE, K.suelo, 0, [nA, nD, nE]) } else { g.tri(A, B, E, WHITE, K.suelo, 0, [nA, nB, nE]); g.tri(B, D, E, WHITE, K.suelo, 0, [nB, nD, nE]) }
      for (const [dx, dz, p, q] of [[1, 0, B, D], [0, 1, A, B], [-1, 0, E, A], [0, -1, D, E]] as const) {
        const X = x + dx, Z = z + dz, o = t.height(X, Z), soft = this.soft(X, Z), low = (v: THREE.Vector3) => (o === VOID ? -14 : soft ? at(v.x, v.z, o) : o - 0.12); if (t.type(X, Z) === T.agua) continue
        const a = low(p), b = low(q); if (a > p.y - 0.02 && b > q.y - 0.02) continue; g.quad(v3(p.x, Math.min(a, p.y), p.z), v3(q.x, Math.min(b, q.y), q.z), q, p, WHITE, K.roca, Math.max(p.y, q.y) + 0.4)
      }
    }
  }
  /** Cambia el aspecto y vuelve a levantar lo que hay alrededor. */
  setReal(on: boolean, plants: THREE.Texture) { this.leaf.map = plants; if (this.leaf.alphaToCoverage !== on) { this.leaf.alphaToCoverage = on; this.leaf.needsUpdate = true } if (on === this.real) return; this.real = on; for (const k of [...this.tiles.keys()]) this.unload(k); this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.userData.stay) m.visible = true }) }

  // ───────── Bloques ─────────
  /** Suelo y paredes de una cueva. */
  private rock(cx: number, cz: number) {
    const t = this.t, { g } = this.cur!, r = mulberry(hash2(cx, cz, 33)), A = rgb(150, 146, 170), B = rgb(118, 112, 142)
    for (let z = cz * C; z < (cz + 1) * C; z++) for (let x = cx * C; x < (cx + 1) * C; x++) {
      const h = t.height(x, z), ty = t.type(x, z); if (h === VOID) continue; const water = ty === T.agua, y = water ? h - 0.12 : h, wall = ty === T.pena
      g.quad(v3(x, y, z + 1), v3(x + 1, y, z + 1), v3(x + 1, y, z), v3(x, y, z), WHITE, water ? K.agua : K.suelo)
      for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const q = t.height(x + dx, z + dz), b = q === VOID ? -9 : q; if (b >= y) continue; const o = v3(x + 0.5 + dx / 2, 0, z + 0.5 + dz / 2), e = v3(dz, 0, -dx).multiplyScalar(0.5), P = (k: number, Y: number) => v3(o.x + e.x * k, Y, o.z + e.z * k)
        g.quad(P(-1, b), P(1, b), P(1, y), P(-1, y), wall ? A : B, K.roca, y)
        if (dx + dz > 0 && wall && y - b > 1.5) for (let k = 0; k < 2; k++) if (r() < 0.6) { const w = 0.5 + r() * 0.7, H = 0.5 + r() * (y - b) * 0.7; g.box(o.x + e.x * (r() - 0.5), b, o.z + e.z * (r() - 0.5), dx ? 0.3 + r() * 0.3 : w, H, dx ? w : 0.3 + r() * 0.3, tint(A, 0.8 + r() * 0.3), K.roca, r() * 0.5, 0.1) }
      }
    }
  }
  private blocks(cx: number, cz: number) {
    const t = this.t, H = (x: number, z: number) => t.height(x, z), r = mulberry(hash2(cx, cz, 31)), { g, s } = this.cur!
    const rail = (o: THREE.Vector3, e: THREE.Vector3) => { const y = t.height(o.x - 0.01, o.z - 0.01) > 0 ? Math.max(t.height(o.x - 0.3, o.z - 0.3), t.height(o.x + 0.3, o.z + 0.3)) : 0, a = o.clone().sub(e).setY(y), b = o.clone().add(e).setY(y); if ((Math.floor(o.x) + Math.floor(o.z)) % 2 === 0) g.box(a.x, y - 0.6, a.z, 0.13, 1.25, 0.13, WOOD, K.madera); g.beam(a.setY(y + 0.52), b.setY(y + 0.52), 0.08, 0.08, WOODD) }
    for (let z = cz * C; z < (cz + 1) * C; z++) for (let x = cx * C; x < (cx + 1) * C; x++) {
      const h = t.height(x, z), ty = t.type(x, z); if (h === VOID) continue
      if (t.isThin(x, z) || (this.real && (this.soft(x, z) || ty === T.agua))) continue
      const water = ty === T.agua, y = water ? h - 0.12 : h
      g.quad(v3(x, y, z + 1), v3(x + 1, y, z + 1), v3(x + 1, y, z), v3(x, y, z), WHITE, water ? K.agua : K.suelo)
      for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const q = H(x + dx, z + dz), thin = q !== VOID && t.isThin(x + dx, z + dz), b = q === VOID || thin ? -14 : this.real && (this.soft(x + dx, z + dz) || t.type(x + dx, z + dz) === T.agua) ? q - 0.4 : q; if (b >= y || (this.real && water)) continue
        const o = v3(x + 0.5 + dx / 2, 0, z + 0.5 + dz / 2), e = v3(dz, 0, -dx).multiplyScalar(0.5), P = (k: number, Y: number, out = 0) => v3(o.x + e.x * k + dx * out, Y, o.z + e.z * k + dz * out)
        g.quad(P(-1, b), P(1, b), P(1, y), P(-1, y), ty === T.madera ? WOODD : BRICK, ty === T.madera ? K.madera : K.muro, y)
        if (dx + dz < 0 && ty === T.madera) { if (t.type(x + dx, z + dz) === T.agua) rail(o, e); continue }
        if (dx + dz < 0) { if (ty === T.hierba && q === VOID) for (let k = 0; k < 2; k++) s.sprite(SP.mata[(r() * 3) | 0], P(r() - 0.5, y, -0.08), 0.6 + r() * 0.35, 0.4 + r() * 0.3, GRASS, v3(0, 1, 0), 0.6, 1); continue }
        const drop = y - b
        if (ty === T.madera) { // Puente: baranda hacia el agua
          if (t.type(x + dx, z + dz) === T.agua) rail(o, e); continue }
        if (ty === T.hierba) { g.quad(P(-1, y - 1.15, 0.05), P(1, y - 1.15, 0.05), P(1, y + 0.02, 0.07), P(-1, y + 0.02, 0.07), WHITE, K.fleco, y + 0.02); g.quad(P(-1, y + 0.02, 0.07), P(1, y + 0.02, 0.07), P(1, y + 0.02, -0.2), P(-1, y + 0.02, -0.2), WHITE, K.prado); if (r() < 0.8) s.sprite(SP.mata[(r() * 3) | 0], P(r() - 0.5, y - 0.02, 0.02), 0.5 + r() * 0.4, 0.28 + r() * 0.28, GRASS, v3(0, 1, 0), 0.6, 1) }
        else if (drop >= 1.5 && !water) {
          // Sillares que sobresalen y pretil mellado
          const a = hash2(x + dx, z + dz, 5) % 100
          if (a < 34) { const w = 1.02, dp = 0.1 + r() * 0.12, hh = 0.9; g.box(o.x + dx * (dp / 2 - 0.2), y - hh + 0.005, o.z + dz * (dp / 2 - 0.2), dx ? dp + 0.4 : w, hh + (a < 14 ? 0.16 : 0), dx ? w : dp + 0.4, BRICK, K.muro, 0, 0.03) }
        }
        if (drop >= 3 && !inForest(x, z)) for (let Y = y - 2 - r(); Y > Math.max(b, -9); Y -= 1 + ((r() * 3) | 0)) if (r() < 0.24) { const w = 0.7 + r() * 0.9, dp = 0.07 + r() * 0.12, yy = Math.floor(Y); g.box(o.x + e.x * (r() - 0.5) * 0.5, yy + 0.03, o.z + e.z * (r() - 0.5) * 0.5, dx ? dp * 2 : w, 0.94, dx ? w : dp * 2, BRICK, K.muro, 0, 0.03) }
      }
    }
  }
  private decks(g: Geo) {
    const r = mulberry(31)
    // Puente y muelle: tablones sobre vigas
    const deck = (x0: number, z0: number, x1: number, z1: number, y: number, along: 'x' | 'z') => {
      const L = along === 'x' ? x1 - x0 : z1 - z0, W = along === 'x' ? z1 - z0 : x1 - x0, at = (a: number, b: number) => (along === 'x' ? [x0 + a, z0 + b] : [x0 + b, z0 + a])
      for (let a = 0; a < L - 0.01; a += 0.27) { if (along === 'x' && a > 3.9 && a < 7.9) continue; const [x, z] = at(a + 0.135, W / 2), w = W + (r() - 0.5) * 0.2, c = tint(PLANK, 0.72 + r() * 0.5); g.box(x, y - 0.12, z, along === 'x' ? 0.25 : w, 0.12, along === 'x' ? w : 0.25, c, K.madera, (r() - 0.5) * 0.03) }
      for (const b of [0.25, W - 0.25]) { const p = at(0, b), q = at(L, b); g.beam(v3(p[0], y - 0.24, p[1]), v3(q[0], y - 0.24, q[1]), 0.18, 0.22, WOODD) }
      for (let a = 0.3; a < L; a += 2.9) for (const b of [0, W]) { const p = at(a, b); g.box(p[0], y - 0.7, p[1], 0.17, 1.55, 0.17, WOOD, K.madera, 0.1); g.box(p[0], y + 0.85, p[1], 0.23, 0.08, 0.23, WOODD, K.madera) }
      for (const b of [0, W]) for (let a = 0.3; a + 2.9 < L; a += 2.9) { const p = at(a, b), q = at(a + 2.9, b); let o = v3(p[0], y + 0.72, p[1]); for (let k = 1; k <= 5; k++) { const f = k / 5, n = v3(p[0] + (q[0] - p[0]) * f, y + 0.72 - Math.sin(f * Math.PI) * 0.22, p[1] + (q[1] - p[1]) * f); g.beam(o, n, 0.06, 0.06, STRAW, K.liso); o = n } }
    }
    deck(14, 15, 26, 17, 8, 'x'); deck(48, 832, 67, 834, 2, 'x')
    for (const [x, z] of [[51.6, 832.3], [51.6, 833.7], [56.6, 832.3], [56.6, 833.7], [62, 832.3], [62, 833.7]]) g.beam(v3(x, 1.8, z), v3(x, -14, z), 0.34, 0.34, WOODD)
    for (const x of [17.5, 22.5]) for (const z of [15.4, 16.6]) g.beam(v3(x, 7.8, z), v3(x, -14, z), 0.3, 0.3, WOODD)
    // Cascada del estanque
    g.quad(v3(21, -14, 54.06), v3(27, -14, 54.06), v3(27, 4.4, 54.06), v3(21, 4.4, 54.06), rgb(120, 200, 200), K.muro, 4.4)
  }
  private niche(g: Geo, p: THREE.Vector3, dx: number, dz: number, w: number, h: number, lit = false) {
    const m = g.m; g.m = new THREE.Matrix4().makeRotationY(Math.atan2(dx, dz)).setPosition(p)
    g.box(0, 0, 0, w, h, 0.03, lit ? TEAL : DARK, lit ? K.ventana : K.liso); g.box(0, h, 0.03, w + 0.2, 0.14, 0.12, CLAY, K.liso); g.box(0, -0.1, 0.05, w + 0.24, 0.1, 0.18, CLAY, K.liso)
    if (lit) { g.box(0, 0, 0.03, 0.05, h, 0.03, WOODD, K.liso); g.box(0, h * 0.5, 0.03, w, 0.05, 0.03, WOODD, K.liso); for (const s of [-1, 1]) g.box(s * (w / 2 + 0.05), -0.02, 0.03, 0.1, h + 0.04, 0.08, WOOD, K.madera) }
    g.m = m
  }

  // ───────── Farallones ─────────
  private butte(b: { x: number; z: number; r: number; h: number }, bi: number) {
    { const { g, s } = this.cur!
      const r = mulberry(900 + bi * 7), n = 7 + ((b.r * 1.6) | 0)
      const column = (x: number, z: number, R: number, top: number, cap: boolean) => {
        const seg = 10, j = Array.from({ length: seg }, (_, i) => (i % 2 ? 0.87 : 1.03) + r() * 0.12), rows: [number, number][] = [[1.2, -14], [1.1, top * 0.1], [0.98, top * 0.35], [0.9, top * 0.58], [0.98, top * 0.76], [1.1, top - R * 0.55], [1.08, top - R * 0.2], [0.94, top]], tw = r() * 6
        const P = (i: number, k: number) => { const a = (k / seg) * 6.283 + tw + Math.sin(i * 1.7 + bi) * 0.05, q = rows[i][0] * R * j[(k + seg) % seg] * (0.975 + 0.05 * ((hash2(i, k % seg, bi) % 100) / 100)); return v3(x + Math.sin(a) * q, rows[i][1], z + Math.cos(a) * q) }
        const tone = (0.94 + r() * 0.12), C: C3 = [tone, tone, tone]
        for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < seg; k++) { const a = P(i, k), c = P(i, k + 1), d = P(i + 1, k + 1), e = P(i + 1, k), n = c.clone().sub(a).cross(e.clone().sub(a)).normalize(), m = d.clone().sub(c).cross(e.clone().sub(c)).normalize(), q = n.add(m).normalize(), o = (v: THREE.Vector3) => v3(v.x - x, 0, v.z - z).normalize().multiplyScalar(0.55).add(q).normalize(); g.tri(a, c, d, C, K.roca, top, [o(a), o(c), o(d)]); g.tri(a, d, e, C, K.roca, top, [o(a), o(d), o(e)]) }
        const o = v3(x, top + 0.12, z)
        for (let k = 0; k < seg; k++) { const a = P(rows.length - 1, k), c = P(rows.length - 1, k + 1); g.tri(a, c, o, WHITE, cap ? K.prado : K.roca, top + 3)
          if (cap) { const d = a.clone().sub(v3(x, top, z)).setY(0).normalize().multiplyScalar(0.12), e = c.clone().sub(v3(x, top, z)).setY(0).normalize().multiplyScalar(0.12); g.quad(a.clone().add(d).setY(top - 1.15), c.clone().add(e).setY(top - 1.15), c.clone().add(e).setY(top + 0.03), a.clone().add(d).setY(top + 0.03), WHITE, K.fleco, top + 0.03); g.quad(a.clone().add(d).setY(top + 0.03), c.clone().add(e).setY(top + 0.03), c, a, WHITE, K.prado) } }
        if (cap) for (let k = 0; k < 2 + R * 1.5; k++) { const a = r() * 6.28, q = r() * R * 0.75; s.sprite(r() < 0.6 ? SP.mata[(r() * 3) | 0] : SP.flor[(r() * 4) | 0], v3(x + Math.cos(a) * q, top + 0.05, z + Math.sin(a) * q), 0.6, 0.5, r() < 0.6 ? GRASS : WHITE, v3(0, 1, 0), 0.5) }
        if (cap && R > 1) { const k = r(); if (k < 0.45) this.bush(s, x + (r() - 0.5) * R, top, z + (r() - 0.5) * R, 0.7 + r() * 0.5, r); else if (k < 0.75) this.tree(g, s, x, top, z, 0.75 + r() * 0.3, r) }
      }
      column(b.x, b.z, b.r * 0.62, b.h, true)
      for (let k = 0; k < n; k++) { const a = (k / n) * 6.283 + r() * 0.3, q = b.r * (0.66 + r() * 0.1), f = 0.5 + r() * 0.46; column(b.x + Math.sin(a) * q, b.z + Math.cos(a) * q, b.r * (0.27 + r() * 0.14), Math.max(b.h * f, 2), r() < 0.72) }
    }
  }

  // ───────── Vegetación ─────────
  private clump(s: Geo, x: number, y: number, z: number, R: number, n: number, col: C3, r: () => number, sway: number, sp: readonly number[] = SP.hoja) {
    for (let i = 0; i < n; i++) { const a = r() * 6.283, u = r() * 1.7 - 0.7, q = Math.sqrt(Math.max(0, 1 - Math.min(1, u * u))), N3 = v3(Math.cos(a) * q, u, Math.sin(a) * q), f = 0.72 + r() * 0.28; s.sprite(sp[(r() * sp.length) | 0], v3(x + N3.x * R * f, y + N3.y * R * f * 0.86, z + N3.z * R * f), R * 0.98, R * 0.98, col, N3.clone().multiplyScalar(0.8).add(v3(0, 0.2, 0)).normalize(), sway, 0, false) }
  }
  private bush(s: Geo, x: number, y: number, z: number, k: number, r: () => number) { const c = LEAF[(r() * 4) | 0], n = 2 + ((r() * 3) | 0); for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + r(), q = i ? 0.38 * k : 0; this.clump(s, x + Math.cos(a) * q, y + 0.3 * k + r() * 0.12, z + Math.sin(a) * q, (0.36 + r() * 0.12) * k, 9, c, r, 0.3) } }
  private tree(g: Geo, s: Geo, x: number, y: number, z: number, k: number, r: () => number) {
    const gold = r() < (this.fall ? 0.8 : 0.09), sp = gold ? SP.dorado : SP.hoja, c = gold ? FALL[(r() * 2) | 0] : LEAF[(r() * 4) | 0], lx = (r() - 0.5) * 0.5 * k, lz = (r() - 0.5) * 0.5 * k, h = (1.35 + r() * 0.5) * k, a = v3(x, y - 0.1, z), m = v3(x + lx * 0.4, y + h * 0.55, z + lz * 0.4), t = v3(x + lx, y + h, z + lz), W = 0.2 * k
    g.beam(a, m, W * 1.15, W * 1.15, WOODD, K.corteza); g.beam(m, t, W * 0.8, W * 0.8, WOODD, K.corteza)
    const n = 4 + ((r() * 3) | 0); this.clump(s, t.x, t.y + 0.55 * k, t.z, 0.72 * k, 20, c, r, 1, sp)
    for (let i = 0; i < n; i++) { const b = (i / n) * 6.283 + r() * 0.6, q = (0.55 + r() * 0.25) * k, p = v3(t.x + Math.cos(b) * q, t.y + (r() - 0.2) * 0.5 * k, t.z + Math.sin(b) * q); g.beam(m, p, W * 0.4, W * 0.4, WOODD); this.clump(s, p.x, p.y + 0.12, p.z, (0.44 + r() * 0.18) * k, 12, c, r, 1, sp) }
  }
  /** Conífera del Bosque Hondo: alta, oscura y en pisos. */
  private fall = false
  private pine(g: Geo, s: Geo, x: number, y: number, z: number, k: number, r: () => number) {
    const h = (3 + r() * 1.7) * k, c = [rgb(92, 138, 78), rgb(78, 124, 80), rgb(112, 150, 82)][(r() * 3) | 0], W = 0.2 * k, n = 4 + ((r() * 2) | 0); { const R = this.real; g.beam(v3(x, y - 0.1, z), v3(x + (r() - 0.5) * 0.2, y + h * (R ? 0.62 : 0.8), z), W * (R ? 0.8 : 1), W * (R ? 0.8 : 1), WOODD, K.pino) }
    if (this.real) { const N = 9; for (let i = 0; i < N; i++) { const u = i / N, R = (1 - u * 0.86) * 0.98 * k, Y = y + h * (0.2 + u * 0.8), m = 10 - Math.floor(i * 0.7), sh = tint(c, 0.72 + u * 0.4); for (let q = 0; q < m; q++) { const a = (q / m) * 6.283 + i * 0.9 + r() * 0.3, N3 = v3(Math.cos(a), 0.55, Math.sin(a)), f = q % 3 ? 0.62 : 0.3; s.sprite(SP.pino[(r() * 2) | 0], v3(x + Math.cos(a) * R * f, Y - R * 0.16 + (f < 0.5 ? 0.1 : 0), z + Math.sin(a) * R * f), R * 0.98 + 0.1, R * 0.8 + 0.12, sh, N3.normalize(), 0.6, 0, false) } } s.sprite(SP.pino[0], v3(x, y + h * 0.94, z), 0.34 * k, 0.62 * k, c, v3(0, 1, 0), 0.8, 0, false); return }
    for (let i = 0; i < n; i++) { const u = i / n, R = (1 - u * 0.78) * 0.92 * k, Y = y + h * (0.3 + u * 0.72), m = 9 - i; for (let q = 0; q < m; q++) { const a = (q / m) * 6.283 + i * 0.7 + r() * 0.3, N3 = v3(Math.cos(a), 0.35, Math.sin(a)); s.sprite(SP.pino[(r() * 2) | 0], v3(x + Math.cos(a) * R * 0.62, Y - R * 0.12, z + Math.sin(a) * R * 0.62), R * 0.95, R * 0.72, c, N3.normalize(), 0.7, 0, false) } }
    s.sprite(SP.pino[0], v3(x, y + h * 1.08, z), 0.5 * k, 0.6 * k, c, v3(0, 1, 0), 0.9, 0, false)
  }
  /** En realista las matas son más altas y finas. */
  private get gw() { return this.real ? 1.35 : 1 }
  private get gh() { return this.real ? 1.55 : 1 }
  private greenery(cx: number, cz: number) {
    const t = this.t, r = mulberry(hash2(cx, cz, 77)), D = this.local.get(`${cx}:${cz}`) ?? [], { s } = this.cur!
    for (let z = cz * C; z < (cz + 1) * C; z++) for (let x = cx * C; x < (cx + 1) * C; x++) {
      const h = t.height(x, z), ty = t.type(x, z); if (h === VOID) continue; if (ty === T.hierba) {
        if (t.biome(x, z) === 1) { if (r() < 0.14) s.sprite(SP.mata[(r() * 3) | 0], this.on(x + r(), z + r(), h), 0.4, 0.26, GRASS, v3(0, 1, 0), 0.4, 1); continue }
        const B = t.biome(x, z)
        if (B === LAND.pradera) { const low = hash2(x >> 2, z >> 2, 9) % 100; for (let k = 0; k < 3; k++) { const p = this.on(x + r(), z + r(), h); if (low < 70 && r() < 0.55) s.sprite(r() < 0.16 ? SP.lumbrera : SP.flor[low % 4], p, 0.85, 0.72, WHITE, v3(0, 1, 0), 0.6, 1); else if (r() < 0.6) s.sprite(SP.mata[(r() * 3) | 0], p, 0.45 * this.gw, (0.34 + r() * 0.2) * this.gh, GRASS, v3(0, 1, 0), 0.6, 1) } continue }
        if (B === LAND.canon) { if (r() < 0.12) s.sprite(SP.cardo, this.on(x + r(), z + r(), h), 0.55, 0.45, rgb(200, 170, 110), v3(0, 1, 0), 0.4, 1); continue }
        if (B === LAND.setas) { if (r() < 0.5) s.sprite(r() < 0.3 ? SP.helecho : SP.mata[(r() * 3) | 0], this.on(x + r(), z + r(), h), 0.6, 0.42, rgb(150, 180, 150), v3(0, 1, 0), 0.5, 1); continue }
        if (B === LAND.lagos && r() < 0.5 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => t.type(x + a, z + b) === T.agua)) { for (let k = 0; k < 2; k++) s.sprite(SP.junco, this.on(x + r(), z + r(), h - 0.05), 0.9, 1.15 + r() * 0.5, WHITE, v3(0, 1, 0), 0.8, 1); continue }
        const n = (r() < 0.75 ? 1 + ((r() * 3) | 0) : 0) + (this.real ? 1 : 0)
        for (let k = 0; k < n; k++) { const p = this.on(x + r(), z + r(), h), q = r(), low = hash2(x >> 1, z >> 1, 9) % 100; if (q < 0.1 && low < 45) s.sprite(SP.flor[low % 4], p, 0.62, 0.52, WHITE, v3(0, 1, 0), 0.6, 1); else if (q < 0.14) s.sprite(SP.helecho, p, 0.8, 0.6, rgb(130, 170, 80), v3(0, 1, 0), 0.5, 1); else s.sprite(SP.mata[(r() * 3) | 0], p, (0.42 + r() * 0.35) * this.gw, (0.22 + r() * 0.26) * this.gh, GRASS, v3(0, 1, 0), 0.6, 1) }
      } else if (ty === T.agua) { if (t.biome(x, z) === LAND.lagos && hash2(x >> 2, z >> 2, 4) % 100 < 34 && r() < 0.4) s.sprite(r() < 0.24 ? SP.lirio : SP.nenufar, v3(x + 0.2 + r() * 0.6, h - 0.14, z + 0.2 + r() * 0.6), 0.75, 0.6, WHITE, v3(0, 1, 0), 0) }
      else if (ty === T.losa && r() < 0.1) { const wall = [[-1, 0], [0, -1]].find(([a, b]) => t.height(x + a, z + b) > h + 0.6); if (wall && !D.some((d) => Math.hypot(d.x - x - 0.5, d.z - z - 0.5) < 0.8)) { const p = v3(x + (wall[0] ? 0.12 : r()), h, z + (wall[1] ? 0.12 : r())); r() < 0.5 ? this.bush(s, p.x, h - 0.1, p.z, 0.45, r) : s.sprite(SP.flor[(r() * 4) | 0], p, 0.6, 0.55, WHITE, v3(0, 1, 0), 0.5, 1) } }
    }
  }
  private pickables(q: Tile, L: Prop[]) {
    const s = q.p, W: Record<string, [number, number, number]> = { rama: [SP.rama, 0.8, 0.62], piedra: [SP.piedra, 0.62, 0.5], baya: [SP.baya, 0.95, 0.8], seta: [SP.seta, 0.6, 0.55], flor: [SP.lumbrera, 0.7, 0.75], fibra: [SP.fibra, 0.95, 0.95], castana: [SP.castana, 0.62, 0.55], miel: [SP.miel, 0.72, 0.72], lirio: [SP.lirio, 0.85, 0.85], arcilla: [SP.arcilla, 0.72, 0.65], espora: [SP.espora, 0.75, 0.8], flornieve: [SP.flornieve, 0.7, 0.75], fosil: [SP.fosil, 0.72, 0.68], tuna: [SP.tuna, 0.85, 0.9], arandano: [SP.arandano, 0.85, 0.7], ambar: [SP.ambar, 0.55, 0.55], trigo: [SP.trigo, 0.95, 1.15], perla: [SP.perla, 0.62, 0.6], trufa: [SP.trufa, 0.55, 0.5], pina: [SP.pina, 0.42, 0.5] }
    for (const p of L) if (PICKABLE.has(p.kind)) { const w = W[p.kind], a = s.p.length; s.sprite(w[0], this.on(p.x, p.z, p.y), w[1] * p.scale * 1.18, w[2] * p.scale * 1.18, WHITE, v3(0, 1, 0), p.kind === 'piedra' ? 0 : 0.4, 2); q.items.set(p.id, [a, s.p.length]) }
  }
  private showPicks(q: Tile) { if (!q.picks) return; const a = q.picks.geometry.attributes.position as THREE.BufferAttribute, arr = a.array as Float32Array; arr.set(q.keepP); for (const [id, k] of q.items) if (this.taken.has(id)) arr.fill(-99, k[0], k[1]); a.needsUpdate = true }
  setTaken(ids: Set<string>) { this.taken = ids; for (const q of this.tiles.values()) this.showPicks(q) }

  // ───────── Lugares ─────────
  private landmarks(g: Geo, s: Geo) {
    const t = this.t, r = mulberry(5), { camp: C, abuelo: A, hito: H, isla: I, molino: M } = PLACES
    // Brasero de la plaza, sobre un disco grabado
    { const [g] = this.set('plaza'), y = t.height(C.x, C.z); g.lathe(C.x, y, C.z, [[1.5, 0], [1.42, 0.14], [0, 0.141]], 16, STONE, K.liso, true); g.lathe(C.x, y + 0.14, C.z, [[0.42, 0], [0.3, 0.12], [0.26, 0.3], [0.7, 0.52], [0.8, 0.72], [0.66, 0.72], [0.5, 0.58], [0, 0.56]], 12, (i) => (i > 3 && i < 5 ? GOLD : STONED), K.liso, true); for (let k = 0; k < 5; k++) { const a = k * 1.3; g.beam(v3(C.x + Math.cos(a) * 0.45, y + 0.74, C.z + Math.sin(a) * 0.45), v3(C.x - Math.cos(a) * 0.2, y + 0.98, C.z - Math.sin(a) * 0.2), 0.09, 0.09, WOODD) } }
    // El Abuelo
    { const y = t.height(A.x, A.z), P = (a: number, q: number, h: number) => v3(A.x + Math.cos(a) * q, y + h, A.z + Math.sin(a) * q)
      g.lathe(A.x, y - 0.3, A.z, [[2.5, 0], [1.9, 0.9], [1.55, 2.2], [1.4, 3.8], [1.55, 5.2], [1.1, 6]], 11, rgb(140, 92, 66), K.madera, true)
      for (let k = 0; k < 11; k++) { const a = (k / 11) * 6.283 + r() * 0.3, L = 3 + r() * 1.3; g.beam(P(a, 1.1, 1.9), P(a, 2.1, 0.75), 0.75, 0.6, rgb(134, 88, 64)); g.beam(P(a, 2.0, 0.85), P(a + 0.2, L, -0.12), 0.5, 0.42, rgb(126, 82, 60)) }
      const c = LEAF[0], c2 = LEAF[1]
      for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283 + r() * 0.4, q = 2.7 + r() * 1.1, e = P(a, q, 6.3 + r() * 1.6); g.beam(P(a, 0.8, 4.8), e, 0.5, 0.45, rgb(126, 82, 60)); this.clump(s, e.x, e.y + 0.6, e.z, 1.5 + r() * 0.4, 46, k % 2 ? c : c2, r, 0.8); this.clump(s, e.x + Math.cos(a) * 1.1, e.y - 0.1, e.z + Math.sin(a) * 1.1, 0.95, 20, k % 2 ? c2 : c, r, 0.9) }
      this.clump(s, A.x, y + 9, A.z, 2.5, 90, c, r, 0.7); this.clump(s, A.x + 0.8, y + 10.8, A.z - 0.4, 1.6, 44, LEAF[2], r, 0.8)
      for (let k = 0; k < 12; k++) { const a = r() * 6.28, q = 2.6 + r() * 2.2, p = P(a, q, 6 + r()); g.beam(p, p.clone().add(v3(0, -1 - r() * 1.2, 0)), 0.03, 0.03, WOODD, K.liso); g.lathe(p.x, p.y - 1.5 - r() * 0.3, p.z, [[0.02, 0.3], [0.12, 0.26], [0.13, 0.04], [0, 0]].reverse() as [number, number][], 7, GOLD, K.brillo, true) }
      // Arcón y losa
      const K1 = new Geo(); g.box(10.6, y, 49.7, 0.9, 0.42, 0.58, WOOD, K.madera, 0.5); for (const q of [-0.28, 0.28]) g.box(10.6 + q * Math.cos(0.5), y, 49.7 - q * Math.sin(0.5), 0.09, 0.44, 0.62, GOLD, K.liso, 0.5)
      K1.box(0, 0, 0.29, 0.94, 0.2, 0.62, WOOD, K.madera, 0, 0.06); for (const q of [-0.28, 0.28]) K1.box(q, 0, 0.29, 0.09, 0.22, 0.66, GOLD, K.liso, 0, 0.06); this.add(K1, this.solid, this.lid); this.lid.position.set(10.6 - Math.sin(0.5) * 0.29, y + 0.42, 49.7 - Math.cos(0.5) * 0.29); this.lid.rotation.y = 0.5; this.group.add(this.lid) }
    // El Hito
    { const y = t.height(H.x, H.z); g.lathe(H.x, y, H.z, [[2.2, 0], [2.1, 0.16], [0, 0.161]], 18, STONE, K.liso, true); for (const q of hitoRing()) this.stele(g, H.x + q.x, y - 0.05, H.z + q.z, q.h * 1.15, 0.75, 0.5, -q.a + 1.57, 0) }
    // La isla: el otro farol
    { const y = t.height(I.x, I.z), F = new Geo(); F.box(0, 0, 0, 0.14, 1.9, 0.14, WOODD, K.madera); F.beam(v3(0, 1.85, 0), v3(0.5, 1.85, 0), 0.08, 0.08, WOODD); F.box(0.45, 1.25, 0, 0.24, 0.06, 0.24, IRON, K.liso); F.box(0.45, 1.31, 0, 0.17, 0.26, 0.17, rgb(255, 196, 96), 14); F.lathe(0.45, 1.57, 0, [[0.19, 0], [0.07, 0.14], [0, 0.18]], 4, IRON, K.liso, true, 1, 1, 0.785); this.add(F, this.solid, this.far); this.far.position.set(I.x, y, I.z); this.far.rotation.y = -0.5; this.group.add(this.far) }
    // Molino
    { const [g] = this.set('molino'), y = 8; g.box(M.x, y, M.z - 0.1, 2.8, 0.9, 2.8, BRICK, K.muro); g.lathe(M.x, y + 0.9, M.z - 0.1, [[1.35, 0], [1.2, 1.6], [1.02, 3.4], [1.02, 3.55]], 10, rgb(236, 222, 200), K.liso, true); g.lathe(M.x, y + 4.4, M.z - 0.1, [[1.35, 0], [0.8, 0.8], [0.1, 1.45], [0, 1.5]], 10, (i) => (i % 2 ? TEAL : TEALD), K.liso, true); g.ball(M.x, y + 6, M.z - 0.1, 0.13, GOLD); this.niche(g, v3(M.x, y + 2, M.z + 1.08), 0, 1, 0.42, 0.6, true); g.box(M.x, y, M.z + 1.35, 0.9, 1.5, 0.12, WOOD, K.madera)
      const S = new Geo(); S.ball(0, 0, 0.1, 0.2, GOLD); for (let k = 0; k < 4; k++) { S.m = new THREE.Matrix4().makeRotationZ((k * Math.PI) / 2); S.box(0, 0, 0, 0.1, 2.5, 0.08, WOODD, K.liso); S.box(0.3, 0.6, 0.02, 0.5, 1.85, 0.04, CREAM, K.liso); for (let q = 0; q < 5; q++) S.box(0.3, 0.6 + q * 0.45, 0.05, 0.54, 0.05, 0.04, WOOD, K.liso) } S.m = null
      this.add(S, this.solid, this.sails); this.sails.position.set(M.x, y + 4.1, M.z + 1.25); this.group.add(this.sails) }
    // El refugio de Vera: una tienda comida por el tiempo, un fuego apagado y su cuaderno
    { const x = PLACES.restos.x, z = PLACES.restos.z - 1.4, y = t.height(x, z), m = g.m; g.m = new THREE.Matrix4().makeRotationY(0.5).setPosition(x, y, z); pieceGeo('tienda', 3, g, s); g.m = new THREE.Matrix4().makeTranslation(x + 2.2, y, z + 0.9); pieceGeo('hoguera', 0, g, s); g.m = m; for (let i = 0; i < 7; i++) { const a = i * 0.9; s.sprite(SP.mata[i % 3], v3(x + Math.cos(a) * 1.35, y, z + Math.sin(a) * 1.3), 0.8, 0.6, GRASS, v3(0, 1, 0), 0.5, 1) } this.bush(s, x - 1.3, y, z + 0.5, 0.7, r)
      g.box(x + 0.9, y, z + 1.9, 0.42, 0.08, 0.32, rgb(150, 60, 54), K.liso, 0.4); g.box(x + 0.9, y + 0.08, z + 1.9, 0.38, 0.03, 0.29, CREAM, K.liso, 0.4) }
    { const { x, z } = PLACES.campamento, y = t.height(x, z), m = g.m; g.m = new THREE.Matrix4().makeTranslation(x, y, z); pieceGeo('hoguera', 0, g, s); g.m = m; g.lathe(x, y + 0.12, z, [[0.2, 0], [0.24, 0.16], [0.1, 0.42], [0, 0.6]], 6, rgb(255, 168, 60), 14, true) }
  }
  private stele(g: Geo, x: number, y: number, z: number, h: number, w: number, d: number, rot: number, mark = 0.75) {
    const m = g.m, r = mulberry((x * 91 + z * 17) | 0); g.m = new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z).multiply(new THREE.Matrix4().makeRotationZ((r() - 0.5) * 0.08))
    const n = 5; for (let i = 0; i < n; i++) { const k = i / n, q = 1 - k * k * 0.22; g.box((r() - 0.5) * 0.04, (h * i) / n, 0, w * q, h / n + 0.01, d * q, rgb(214, 206, 212), K.liso, (r() - 0.5) * 0.05, i === n - 1 ? 0.12 : 0.015) }
    if (mark) { const s = h / 2.5, o = g.uv.length; g.quad(v3(-w * 0.42, 0.05, d * 0.52 + 0.02), v3(w * 0.42, 0.05, d * 0.52 + 0.02), v3(w * 0.36, h * 0.95, d * 0.46 + 0.02), v3(-w * 0.36, h * 0.95, d * 0.46 + 0.02), WHITE, K.marca, y + h); const q = [[-w * 0.42, 0.05], [w * 0.42, 0.05], [w * 0.36, h * 0.95], [-w * 0.42, 0.05], [w * 0.36, h * 0.95], [-w * 0.36, h * 0.95]]; q.forEach(([a, b], i) => { g.uv[o + i * 2] = a / s; g.uv[o + i * 2 + 1] = b / s }) }
    g.m = m
  }
  private lantern(g: Geo, x: number, y: number, z: number, k = 1) { g.box(x, y, z, 0.24 * k, 0.06, 0.24 * k, IRON, K.liso); g.box(x, y + 0.06, z, 0.17 * k, 0.26 * k, 0.17 * k, rgb(255, 196, 96), K.brillo); g.lathe(x, y + 0.06 + 0.26 * k, z, [[0.19 * k, 0], [0.07, 0.14 * k], [0, 0.18 * k]], 4, IRON, K.liso, true, 1, 1, 0.785) }

  private prop(g: Geo, s: Geo, d: Decor) {
    const { x, y, z } = d, k = d.s, r = mulberry(((x * 131 + z * 977) * 8) | 0)
    switch (d.kind) {
      case 'olmo': { const B = this.t.biome(x, z); if (B === 2 && r() < 0.7) { this.fall = true; this.tree(g, s, x, y, z, k * 1.1, r); this.fall = false; return } return B === 1 || (inForest(x, z) && r() < 0.62) ? this.pine(g, s, x, y, z, k * (regionOf(x, z) ? 0.8 : 1.05), r) : this.tree(g, s, x, y, z, k, r) }
      case 'cofre': { const m = g.m; g.m = new THREE.Matrix4().makeRotationY(0.4).setPosition(x, y, z); g.box(0, 0, 0, 0.95, 0.44, 0.6, WOOD, K.madera); g.box(0, 0.44, 0, 0.99, 0.2, 0.64, tint(WOOD, 0.82), K.madera, 0, 0.06); for (const q of [-0.3, 0.3]) g.box(q, 0, 0, 0.1, 0.65, 0.68, GOLD, K.liso); g.box(0, 0.34, 0.31, 0.16, 0.18, 0.05, GOLD, K.liso); g.m = m; return }
      case 'cristal': for (let i = 0; i < 5; i++) { const a = i * 2.4, q = i ? 0.26 : 0, H = (i ? 0.45 + r() * 0.4 : 1.15) * k, m = g.m; g.m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(i ? Math.sin(a) * 0.35 : 0, a, i ? Math.cos(a) * 0.35 : 0.08)).setPosition(x + Math.cos(a) * q * k, y - 0.05, z + Math.sin(a) * q * k); g.lathe(0, 0, 0, [[0.13 * k, 0], [0.17 * k, H * 0.6], [0, H]], 5, [rgb(190, 236, 244), rgb(150, 214, 232), rgb(226, 248, 250)][i % 3], 14, true); g.m = m } return
      case 'cactus': { const G = rgb(104, 150, 92), G2 = rgb(84, 126, 82), H = (1.3 + r() * 0.7) * k, col = (a: THREE.Vector3, b: THREE.Vector3, w: number) => { g.beam(a, b, w, w, G, K.liso); g.beam(a.clone().add(v3(0.02, 0, 0.02)), b.clone().add(v3(0.02, 0.03, 0.02)), w * 0.72, w * 1.06, G2, K.liso) }; col(v3(x, y - 0.1, z), v3(x, y + H, z), 0.3 * k); for (const q of r() < 0.3 ? [1] : [-1, 1]) { const h0 = H * (0.35 + r() * 0.25), a = d.r; const e = v3(x + Math.cos(a) * 0.42 * k * q, y + h0, z + Math.sin(a) * 0.42 * k * q); col(v3(x, y + h0, z), e, 0.2 * k); col(e, e.clone().add(v3(0, 0.5 * k, 0)), 0.2 * k) } if (r() < 0.6) g.ball(x, y + H + 0.06, z, 0.11 * k, rgb(236, 96, 140), K.liso, 0.7); return }
      case 'colmena': { const Y = rgb(226, 170, 84); for (const q of [-0.26, 0.26]) g.box(x + q, y, z, 0.1, 0.34, 0.5, WOODD, K.madera); g.lathe(x, y + 0.32, z, [[0.44, 0], [0.5, 0.14], [0.47, 0.3], [0.5, 0.36], [0.42, 0.54], [0.44, 0.6], [0.28, 0.8], [0, 0.92]], 12, (i) => (i % 2 ? tint(Y, 0.8) : Y), K.paja, true); g.box(x + 0.1, y + 0.42, z + 0.44, 0.2, 0.16, 0.1, DARK, K.liso); return }
      case 'arco': { const S = rgb(236, 214, 200); let o: THREE.Vector3 | null = null; for (let i = 0; i <= 12; i++) { const a = Math.PI * (i / 12), n = v3(x + Math.cos(a) * (4.4 + r() * 0.3), y - 0.3 + Math.sin(a) * (6.4 + r() * 0.4), z + (r() - 0.5) * 0.3); if (o) { const W = 1.5 + Math.abs(Math.cos(a)) * 1.1; g.beam(o, n.clone().add(n.clone().sub(o).multiplyScalar(0.18)), W, W, tint(S, 0.88 + r() * 0.2), K.roca) } o = n } for (const q of [-4.4, 4.4]) g.lathe(x + q, y - 0.2, z, [[1.7, 0], [1.6, 0.8], [1.1, 1.8], [0, 2.4]], 8, S, K.roca, true, 1, 1, r() * 6); return }
      case 'costilla': { const c = rgb(240, 230, 208), q = d.r, P = [v3(x, y - 0.3, z), v3(x + 0.1, y + 1.3 * k, z + q * 0.45), v3(x + 0.1, y + 2.5 * k, z + q * 0.1), v3(x, y + 3.2 * k, z - q * 0.75)]; for (let i = 0; i < 3; i++) g.beam(P[i], P[i + 1], 0.34 - i * 0.07, 0.34 - i * 0.07, tint(c, 1 - i * 0.03), K.liso); return }
      case 'craneo': { const c = rgb(244, 234, 212), D = rgb(70, 40, 40); g.lathe(x, y - 0.1, z, [[1.1, 0], [1.3, 0.7], [1.05, 1.5], [0.4, 1.95], [0, 2]], 10, c, K.liso, true, 1.1, 0.95, 0.2); g.box(x - 1.3, y, z, 1.6, 0.75, 1.3, tint(c, 0.94), K.liso, 0, 0.12); g.box(x - 0.1, y + 0.75, z + 1.08, 0.62, 0.55, 0.2, D, K.liso); g.box(x - 1.55, y + 0.45, z + 0.62, 0.3, 0.2, 0.1, D, K.liso); for (let i = 0; i < 5; i++) g.box(x - 2 + i * 0.3, y - 0.05, z + 0.62, 0.13, 0.32, 0.13, WHITE, K.liso); for (const q of [-1, 1]) g.beam(v3(x + 0.4, y + 1.5, z + q * 0.7), v3(x + 0.9, y + 2.3, z + q * 1.7), 0.28, 0.28, tint(c, 0.9), K.liso); return }
      case 'barca': { const m = g.m; g.m = new THREE.Matrix4().makeRotationY(d.r).setPosition(x, y - 0.02, z); g.box(0, 0, 0, 1.9, 0.1, 0.62, WOODD, K.madera); for (const q of [-1, 1]) { g.box(0, 0, q * 0.36, 1.9, 0.36, 0.09, WOOD, K.madera); g.beam(v3(0.95, 0.2, q * 0.36), v3(1.4, 0.3, 0), 0.09, 0.34, WOOD); g.beam(v3(-0.95, 0.2, q * 0.36), v3(-1.3, 0.28, 0), 0.09, 0.34, WOOD) } for (const q of [-0.4, 0.35]) g.box(q, 0.24, 0, 0.2, 0.06, 0.7, PLANK, K.madera); g.beam(v3(-0.5, 0.4, -0.3), v3(0.7, 0.44, 0.7), 0.06, 0.06, PLANK); g.m = m; return }
      case 'boca': { // Un montón de roca con una boca negra que mira a la cámara
        const S = rgb(222, 206, 200), Z = z + 2.25; g.lathe(x, y - 0.1, z - 0.3, [[2.7, 0], [2.55, 1.1], [2.1, 2.3], [1.2, 3.2], [0, 3.6]], 9, S, K.roca, true, 1.1, 1, 0.3); g.lathe(x - 2.3, y - 0.1, z + 0.9, [[1.25, 0], [1.15, 0.9], [0.7, 1.7], [0, 2]], 7, tint(S, 0.92), K.roca, true, 1, 1, 0.8); g.lathe(x + 2.2, y - 0.1, z + 1, [[1.1, 0], [1, 0.7], [0.6, 1.3], [0, 1.5]], 7, S, K.roca, true, 1, 1, 0.2)
        const N0 = 9, arc = Array.from({ length: N0 + 1 }, (_, i) => { const a = Math.PI * (1 - i / N0); return v3(x + Math.cos(a) * 1.02, y + 0.75 + Math.sin(a) * 1.05, Z) }), pts = [v3(x - 1.02, y, Z), ...arc, v3(x + 1.02, y, Z)]; for (let i = 0; i < pts.length - 1; i++) g.tri(v3(x, y, Z), pts[i + 1], pts[i], rgb(16, 10, 20), 14)
        for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if (a.distanceTo(b) < 0.1) continue; const o = a.clone().add(b).multiplyScalar(0.5).sub(v3(x, y + 0.6, Z)).setZ(0).normalize().multiplyScalar(0.2); g.beam(a.clone().add(o).setZ(Z - 0.5), a.clone().add(o).setZ(Z + 0.28), 0.42 + r() * 0.16, 0.42 + r() * 0.14, tint(S, 0.8 + r() * 0.3), K.roca) }
        for (let i = 0; i < 6; i++) this.bush(s, x - 2.6 + i * 1.05 + r() * 0.3, y + (i > 1 && i < 4 ? 2.6 + r() * 0.5 : 0), z + (i > 1 && i < 4 ? 0.6 : 1.7 - r()), 0.5 + r() * 0.3, r)
        if (d.r) { const c = rgb(255, 176, 74); g.beam(v3(x + 1.75, y + 1.6, Z + 0.05), v3(x + 1.95, y + 1, Z + 0.15), 0.1, 0.1, c, 14); g.beam(v3(x + 2.15, y + 1.6, Z + 0.05), v3(x + 1.95, y + 1, Z + 0.15), 0.1, 0.1, c, 14) } return }
      case 'gigante': { const P = (a: number, q: number, h: number) => v3(x + Math.cos(a) * q, y + h, z + Math.sin(a) * q), W = rgb(132, 90, 68); g.lathe(x, y - 0.3, z, [[2.2, 0], [1.55, 1], [1.2, 2.6], [1.05, 5.5], [1.1, 8], [0.7, 9]], 11, W, K.madera, true)
        for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + r() * 0.3; g.beam(P(a, 0.9, 1.9), P(a, 1.9, 0.6), 0.7, 0.55, W); g.beam(P(a, 1.8, 0.7), P(a + 0.2, 2.6 + r(), -0.12), 0.45, 0.4, tint(W, 0.9)) } for (let i = 0; i < 9; i++) g.beam(P(0.6, 1.5 - i * 0.03, 0.7 + i * 0.75), P(0.95, 1.5 - i * 0.03, 0.7 + i * 0.75), 0.14, 0.12, rgb(196, 150, 104))
        const c = this.t.biome(x, z) === 2 ? FALL : LEAF; for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + r() * 0.4, q = 2.4 + r() * 1.3, e = P(a, q, 8.6 + r() * 2); g.beam(P(a, 0.7, 7), e, 0.45, 0.4, W); this.clump(s, e.x, e.y + 0.5, e.z, 1.45 + r() * 0.4, 42, c[i % 2], r, 0.8); this.clump(s, e.x + Math.cos(a) * 1.2, e.y - 0.3, e.z + Math.sin(a) * 1.2, 0.9, 18, c[(i + 1) % 2], r, 0.9) } this.clump(s, x, y + 11.6, z, 2.4, 90, c[0], r, 0.7); this.clump(s, x + 0.5, y + 13.2, z - 0.3, 1.5, 40, c[1], r, 0.8); return }
      case 'menhir': return this.stele(g, x, y - 0.05, z, 2.3 * k, 0.8, 0.5, d.r, 0.75)
      case 'mojon': for (let i = 0, Y = y - 0.04; i < 4; i++) { const R = (0.4 - i * 0.075) * k, H = 0.2 * k; g.lathe(x + (r() - 0.5) * 0.08, Y, z + (r() - 0.5) * 0.08, [[R * 0.85, 0], [R, H * 0.5], [R * 0.8, H], [0, H]], 7, tint(rgb(214, 204, 200), 0.85 + r() * 0.25), K.liso, true, 1, 0.85, r() * 6); Y += H * 0.92 } return
      case 'veta': { const S = rgb(150, 144, 164); for (let i = 0; i < 3; i++) { const R = (0.5 - i * 0.11) * k, q = i ? 0.42 : 0, X = x + Math.cos(d.r + i * 2.6) * q, Z = z + Math.sin(d.r + i * 2.6) * q; g.lathe(X, y - 0.05, Z, [[R * 1.05, 0], [R * 1.1, R * 0.7], [R * 0.7, R * 1.4], [0, R * 1.6]], 6, S, K.roca, true, 1, 1, r() * 6); for (let j = 0; j < 4; j++) { const a = 0.785 + (r() - 0.5) * 2.4, u = 0.3 + r() * 0.8; g.box(X + Math.sin(a) * R * 0.98, y + R * u, Z + Math.cos(a) * R * 0.98, 0.15, 0.12, 0.15, j % 2 ? rgb(236, 150, 88) : rgb(250, 208, 160), 14, a) } } return }
      case 'colmillo': for (let i = 0; i < 3; i++) { const R = (i ? 0.17 : 0.32) * k, H = (i ? 0.6 + r() * 0.4 : 1.5 + r() * 0.8) * k, a = d.r + i * 2.3, q = i ? 0.42 : 0; g.lathe(x + Math.cos(a) * q, y - 0.05, z + Math.sin(a) * q, [[R, 0], [R * 0.7, H * 0.35], [R * 0.45, H * 0.7], [0, H]], 6, rgb(170, 164, 186), K.roca, true, 1, 1, r() * 6) } return
      case 'salida': { for (const q of [-0.32, 0.32]) g.beam(v3(x + q, y, z + 0.15), v3(x + q, y + 5.2, z - 0.35), 0.12, 0.12, WOOD); for (let i = 0; i < 13; i++) g.beam(v3(x - 0.34, y + 0.35 + i * 0.38, z + 0.12 - i * 0.036), v3(x + 0.34, y + 0.35 + i * 0.38, z + 0.12 - i * 0.036), 0.08, 0.08, PLANK); g.lathe(x, y + 0.02, z + 0.3, [[1.15, 0], [0, 0.01]], 14, rgb(150, 128, 92), 14, true); return }
      case 'mural': { const W0 = z - 0.45, c = rgb(236, 172, 104), c2 = rgb(238, 226, 206), R0 = rgb(214, 92, 66), b = (X: number, Y: number, w: number, h: number, q = c, rot = 0) => { const m = g.m; g.m = new THREE.Matrix4().makeRotationZ(rot).setPosition(x + X, y + Y, W0); g.box(0, -h / 2, 0, w, h, 0.05, q, 14); g.m = m }, man = (X: number, Y: number, q: C3) => { b(X, Y, 0.09, 0.34, q); b(X, Y + 0.27, 0.15, 0.15, q); b(X - 0.08, Y - 0.28, 0.06, 0.26, q, -0.35); b(X + 0.08, Y - 0.28, 0.06, 0.26, q, 0.35); b(X + 0.13, Y + 0.08, 0.05, 0.26, q, -0.9); b(X - 0.13, Y + 0.08, 0.05, 0.26, q, 0.9) }
        const v = hash2(x, z, 8) % 3; if (v === 0) { man(-0.5, 0.9, c); man(0.05, 0.9, c); b(0.75, 1.7, 0.3, 0.3, c2, 0.78); for (let i = 0; i < 8; i++) { const a = i * 0.785; b(0.75 + Math.cos(a) * 0.4, 1.7 + Math.sin(a) * 0.4, 0.2, 0.05, c2, a) } }
        else if (v === 1) { b(0, 1.05, 0.8, 0.3, R0); b(0.48, 1.32, 0.13, 0.42, R0, -0.6); b(0.66, 1.5, 0.3, 0.13, R0); for (const q of [-0.32, -0.2, 0.2, 0.32]) b(q, 0.75, 0.06, 0.4, R0); b(-0.5, 1, 0.06, 0.4, R0, 0.5); man(-0.02, 1.62, c) } else { for (const [q, h] of [[-0.6, 0.7], [0, 1.1], [0.6, 0.6]]) { b(q - 0.17, 0.75 + h / 4, 0.07, h * 0.75, c2, -0.45); b(q + 0.17, 0.75 + h / 4, 0.07, h * 0.75, c2, 0.45) } man(0, 1.85, c); for (let i = 0; i < 5; i++) b(-0.8 + i * 0.4, 2.35 + (i % 2) * 0.12, 0.08, 0.08, c, 0.78) } return }
      case 'hongo': { if (isCave(x) || (this.t.biome(x, z) === LAND.setas && x > 90 && r() < 0.3)) { for (let i = 0; i < 4; i++) { const a = d.r + i * 1.7, q = i ? 0.3 : 0, H = (i ? 0.5 : 1) * k, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; g.lathe(X, y, Z, [[0.09 * k, 0], [0.06 * k, H]], 6, rgb(150, 170, 176), K.liso, true); g.lathe(X, y + H * 0.92, Z, [[0.07 * k, 0.03], [0.42 * k * (i ? 0.7 : 1), 0], [0.3 * k * (i ? 0.7 : 1), 0.18 * k], [0, 0.28 * k]], 9, rgb(110, 236, 176), 14, true) } return }  const H = (1.1 + r() * 0.7) * k, wild = x > 90 && this.t.biome(x, z) === LAND.setas, c = (wild ? [rgb(136, 96, 190), rgb(84, 156, 178), rgb(206, 96, 146)] : [rgb(206, 78, 62), rgb(222, 144, 72), rgb(150, 104, 158)])[(r() * 3) | 0]; g.lathe(x, y, z, [[0.26 * k, 0], [0.17 * k, H * 0.4], [0.2 * k, H]], 8, CREAM, K.liso, true); g.lathe(x, y + H * 0.92, z, [[0.2 * k, 0.05], [0.86 * k, 0], [0.8 * k, 0.24 * k], [0.45 * k, 0.5 * k], [0, 0.6 * k]], 11, (i) => (i < 1 ? rgb(238, 214, 184) : c), K.liso, true); for (let i = 0; i < 7; i++) { const a = i * 2.4, q = (0.25 + (i % 3) * 0.19) * k; g.ball(x + Math.cos(a) * q, y + H * 0.92 + (0.55 - (q / k) ** 2 * 0.52) * k, z + Math.sin(a) * q, 0.09 * k, wild ? rgb(150, 255, 214) : CREAM, wild ? 14 : K.liso, 1.2, 0.45, 1.2, 6) } return }
      case 'columna': { const H = 2.6 * k; g.box(x, y, z, 0.95, 0.22, 0.95, STONED); for (let i = 0; i * 0.5 < H; i++) g.lathe(x + (r() - 0.5) * 0.04, y + 0.22 + i * 0.5, z + (r() - 0.5) * 0.04, [[0.34, 0], [0.36, 0.06], [0.33, 0.44], [0, 0.46]], 10, tint(STONE, 0.88 + r() * 0.22), K.liso, true); if (r() < 0.6) this.bush(s, x + 0.4, y, z + 0.4, 0.45, r); if (r() < 0.5) { g.m = new THREE.Matrix4().makeRotationZ(1.57).setPosition(x + 1.2, y + 0.3, z + 0.5); g.lathe(0, 0, 0, [[0.33, 0], [0.33, 0.9], [0, 0.9]], 10, tint(STONE, 0.9), K.liso, true); g.m = null } return }
      case 'tienda': { const m = g.m; g.m = new THREE.Matrix4().makeRotationY(d.r ? 0.9 : -0.4).setPosition(x, y, z); pieceGeo('tienda', d.r ? 1 : 2, g, s); g.m = m; return }
      case 'tronco': { const a = d.r ? v3(0, 0, 0.95) : v3(0.95, 0, 0), c = v3(x, y + 0.22, z); g.beam(c.clone().sub(a), c.clone().add(a), 0.44, 0.44, WOODD); s.sprite(SP.helecho, v3(x + 0.3, y, z + 0.4), 0.7, 0.5, rgb(130, 170, 80), v3(0, 1, 0), 0.4, 1); return }
      case 'mata': return this.bush(s, x, y, z, k, r)
      case 'cipres': { g.box(x, y, z, 0.16, 0.4, 0.16, WOODD, K.liso); for (let i = 0; i < 5; i++) { const q = 1 - i / 5; this.clump(s, x, y + (0.4 + i * 0.42) * k, z, (0.2 + q * 0.34) * k, 11, rgb(78, 128, 84), r, 0.3) } return }
      case 'roca': { const n = 1 + ((r() * 3) | 0); for (let i = 0; i < n; i++) { const R = (0.32 + r() * 0.25) * k * (i ? 0.6 : 1); g.lathe(x + (i ? (r() - 0.5) * 1.1 : 0), y - 0.05, z + (i ? (r() - 0.5) * 1.1 : 0), [[R * 1.05, 0], [R * 1.1, R * 0.5], [R * 0.75, R * 1.05], [0, R * 1.25]], 6, WHITE, K.roca, true, 1, 1, r() * 6) } return }
      case 'farola': g.box(x, y, z, 0.32, 0.16, 0.32, STONED); g.box(x, y + 0.16, z, 0.1, 1.75, 0.1, IRON); g.beam(v3(x, y + 1.85, z), v3(x + 0.26, y + 1.95, z + 0.26), 0.06, 0.06, IRON, K.liso); this.lantern(g, x + 0.26, y + 1.5, z + 0.26, 1.15); this.lamps.push({ p: v3(x + 0.3, y + 1.7, z + 0.3), c: 0xffc474, i: 9, d: 8.5, obra: this.zone }); return
      case 'caja': g.box(x, y, z, 0.72 * k, 0.62 * k, 0.72 * k, WOOD, K.madera, d.r); for (const h of [0.04, 0.5]) g.box(x, y + h * k, z, 0.76 * k, 0.1 * k, 0.76 * k, WOODD, K.madera, d.r); return
      case 'tinaja': g.lathe(x, y, z, [[0.2 * k, 0], [0.36 * k, 0.25 * k], [0.38 * k, 0.55 * k], [0.2 * k, 0.8 * k], [0.24 * k, 0.9 * k], [0.15 * k, 0.9 * k]], 9, r() < 0.5 ? (i) => (i % 2 ? TEAL : TEALD) : (i) => (i === 1 ? CREAM : CLAY), K.liso, true); return
      case 'maceta': g.lathe(x, y, z, [[0.2 * k, 0], [0.3 * k, 0.35 * k], [0.34 * k, 0.35 * k], [0.34 * k, 0.43 * k], [0, 0.44 * k]], 8, CLAY, K.liso, true); r() < 0.5 ? this.clump(s, x, y + 0.62 * k, z, 0.36 * k, 12, LEAF[3], r, 0.3) : this.bush(s, x, y + 0.36 * k, z, 0.7 * k, r); for (let i = 0; i < 5; i++) s.sprite(SP.flor[1 + (i % 3)], v3(x + (r() - 0.5) * 0.5, y + 0.45 * k + r() * 0.2, z + (r() - 0.5) * 0.5), 0.45, 0.45, WHITE, v3(0, 1, 0), 0.3); return
      case 'banco': { const a = d.r ? 1.571 : 0; g.box(x, y + 0.34, z, 1.6, 0.1, 0.5, PLANK, K.madera, a); for (const q of [-0.6, 0.6]) g.box(x + (d.r ? 0 : q), y, z + (d.r ? q : 0), d.r ? 0.42 : 0.16, 0.34, d.r ? 0.16 : 0.42, STONED); return }
      case 'cartel': g.box(x, y, z, 0.12, 1.3, 0.12, WOODD, K.madera); g.box(x + 0.05, y + 0.95, z + 0.05, 0.95, 0.34, 0.09, WOOD, K.madera, 0.6); g.box(x, y + 0.58, z + 0.05, 0.75, 0.28, 0.08, WOOD, K.madera, -0.25); return
      case 'pozo': g.lathe(x, y, z, [[0.95, 0], [0.9, 0.62], [1, 0.62], [1, 0.76], [0.72, 0.76], [0.72, 0.4], [0, 0.4]], 12, (i) => (i > 4 ? TEALD : STONE), K.liso, true); for (const q of [-0.85, 0.85]) g.box(x + q, y + 0.6, z, 0.12, 1.5, 0.12, WOOD, K.madera); g.lathe(x, y + 2, z, [[1.35, 0], [0, 0.75]], 4, CLAY, K.paja, true, 1, 0.8, 0.785); g.beam(v3(x - 0.85, y + 1.7, z), v3(x + 0.85, y + 1.7, z), 0.12, 0.12, WOODD); g.beam(v3(x, y + 1.7, z), v3(x, y + 1.1, z), 0.03, 0.03, STRAW, K.liso); g.lathe(x, y + 0.85, z, [[0.12, 0], [0.17, 0.26], [0.13, 0.26]], 8, WOODD); return
      case 'cupula': { g.lathe(x, y, z, [[1.2 * k, 0], [1.2 * k, 0.45 * k], [1.08 * k, 0.45 * k], [1.08 * k, 0.55 * k]], 12, CLAY, K.liso, true); g.lathe(x, y + 0.5 * k, z, [[1.05 * k, 0], [1 * k, 0.4 * k], [0.8 * k, 0.75 * k], [0.45 * k, 1 * k], [0.12 * k, 1.1 * k], [0.12 * k, 1.2 * k]], 10, (i) => (i % 2 ? CREAM : rgb(222, 214, 200)), K.liso, true); g.ball(x, y + 1.78 * k, z, 0.12 * k, GOLD); this.niche(g, v3(x, y + 0.02, z + 1.1 * k), 0, 1, 0.5 * k, 0.5 * k, true); return }
      case 'bancal': { for (const q of [-1, 1]) { g.box(x, y, z + q * 0.76, 2.24, 0.3, 0.1, WOOD, K.madera); g.box(x + q * 1.07, y, z, 0.1, 0.3, 1.5, WOOD, K.madera) } g.box(x, y, z, 2.05, 0.22, 1.42, rgb(110, 70, 54), K.madera); const kind = [SP.calabaza, SP.col, SP.espiga][(r() * 3) | 0]; for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) s.sprite(kind, v3(x - 0.84 + a * 0.42 + (r() - 0.5) * 0.08, y + 0.2, z - 0.48 + b * 0.46), kind === SP.espiga ? 0.5 : 0.46, kind === SP.espiga ? 0.62 : 0.4, WHITE, v3(0, 1, 0), 0.3); return }
      case 'puesto': {
        const o = g.m; g.m = new THREE.Matrix4().makeRotationY(d.r === 2 ? Math.PI / 2 : 0).setPosition(x, y, z); const col = [BLUE, RED, TEAL][d.r | 0]
        g.box(0, 0, 0.1, 2.6, 0.75, 0.8, WOOD, K.madera); g.box(0, 0.75, 0.12, 2.8, 0.09, 0.95, PLANK, K.madera); for (const a of [-1.25, 1.25]) { g.box(a, 0, 0.62, 0.11, 2.1, 0.11, WOODD, K.madera); g.box(a, 0, -0.5, 0.11, 2.5, 0.11, WOODD, K.madera) }
        g.quad(v3(-1.45, 1.98, 0.95), v3(1.45, 1.98, 0.95), v3(1.45, 2.55, -0.6), v3(-1.45, 2.55, -0.6), col, K.toldo); [-1.45, 1.45, 1.45, -1.45, 1.45, -1.45].forEach((a, i) => { g.uv[g.uv.length - 12 + i * 2] = a }); for (let i = 0; i < 9; i++) { const a = -1.45 + i * 0.322; g.tri(v3(a, 1.98, 0.95), v3(a + 0.161, 1.72, 0.97), v3(a + 0.322, 1.98, 0.95), i % 2 ? CREAM : col, K.liso) } g.quad(v3(-1.45, 2.53, -0.6), v3(1.45, 2.53, -0.6), v3(1.45, 1.96, 0.95), v3(-1.45, 1.96, 0.95), col, K.liso)
        const goods = [[rgb(226, 120, 50), rgb(206, 60, 50), rgb(222, 180, 70)], [TEAL, CREAM, CLAY], [rgb(150, 190, 80), rgb(206, 60, 50), rgb(230, 150, 60)]][d.r | 0]; for (let i = 0; i < 3; i++) { const bx = -0.85 + i * 0.85; g.box(bx, 0.84, 0.2, 0.68, 0.14, 0.62, WOODD, K.madera); for (let q = 0; q < 7; q++) g.ball(bx + ((q % 3) - 1) * 0.19, 1 + (q > 5 ? 0.12 : 0), 0.06 + Math.floor(q / 3) * 0.17, 0.11, goods[i], K.liso, 1, 1, 1, 7) }
        this.lantern(g, 1.1, 1.45, 0.75, 0.8); g.m = o; this.lamps.push({ p: v3(x + 0.6, y + 1.8, z + 1), c: 0xffb060, i: 4, d: 6, obra: this.zone }); return }
    }
  }

  // ───────── Luces ─────────
  fire(x: number, y: number, z: number) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.1), glowMat('out vec2 u; void main(){ u=uv; vec4 c=modelViewMatrix*vec4(0.,.75,0.,1.); gl_Position=projectionMatrix*(c+vec4(position.xy,.8,0.)); }',
      'in vec2 u; uniform float uTime,uFire; void main(){ vec2 g=floor(u*vec2(26.,36.))/vec2(26.,36.); vec2 p=vec2(g.x*2.-1.,g.y); float t=floor(uTime*10.)/10.*2.; float w=vn(vec2(p.x*2.4,p.y*3.-t*1.6))*.65+vn(vec2(p.x*6.,p.y*6.-t*2.6))*.35; p.x+=(w-.5)*.8*p.y; float d=1.-abs(p.x)/(.62*(1.-p.y*.9)+.001); float a=d*smoothstep(1.,.2,p.y+w*.5)*uFire; if(a<.12) discard; vec3 c=a>.62?s(255.,240.,170.):a>.4?s(255.,190.,70.):a>.24?s(244.,120.,40.):s(196.,62.,36.); o0=vec4(c*1.5,1.); o1=vec4(0.); }', {}, THREE.NormalBlending))
    m.position.set(x, y, z); m.frustumCulled = false; m.renderOrder = 3; this.group.add(m); return m
  }
  private halo() {
    const L = this.lamps, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(L.flatMap((l) => [l.p.x, l.p.y - 0.1, l.p.z]), 3))
    const p = new THREE.Points(g, glowMat('uniform float uPx; uniform float uNight; void main(){ gl_Position=projectionMatrix*(modelViewMatrix*vec4(position,1.)+vec4(0.,0.,1.2,0.)); gl_PointSize=uPx*2.6; }', 'uniform float uNight,uLit; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=max(0.,1.-d); a=floor(a*a*7.)/7.; o0=vec4(vec3(1.,.5,.16)*a*.6*uNight*uLit,1.); o1=vec4(0.); }', { uPx: this.px }))
    p.frustumCulled = false; p.renderOrder = 4; this.group.add(p); this.halos = p
  }
  readonly px = { value: 24 }

  /** Hasta que no se levanta la aldea, las losas están comidas por la hierba. */
  private pave(w: WorldInfo) {
    this.info = w; const key = `${w.obras.join()}${w.step > this.home}`; if (key === this.paved) return; this.paved = key; const on = (o: ObraId) => w.obras.includes(o)
    for (const k of this.slots) if (k) this.paint(...(k.split(':').map(Number) as [number, number])); U.uCells.value!.needsUpdate = true
    const a = this.halos.geometry.attributes.position as THREE.BufferAttribute; this.lamps.forEach((l, i) => a.setXYZ(i, l.p.x, !l.obra || on(l.obra) ? l.p.y - 0.1 : -99, l.p.z)); a.needsUpdate = true
  }
  private paved0(x: number, z: number): number {
    const t = this.t, ty = t.type(x, z); if (ty !== T.losa) return ty; if (t.isStair(x, z)) return T.losa; if (x > 90 || z > 90 || !this.info) return trailDist(x + 0.5, z + 0.5) < 1.5 ? T.losa : 5
    const w = this.info, on = (o: ObraId) => w.obras.includes(o), h = t.height(x, z), z1 = x >= 29 && x < 54 && z >= 28 && z < 50 && h === 4 ? on('plaza') : x >= 54 && x < 74 && z >= 36 && z < 52 && h === 3 ? on('mercado') : h === 8 && x > 25 && x < 45 ? on('molino') : h === 8 && x > 60 ? on('faro') : h === 6 && x > 43 ? w.step > this.home : h === 8 ? on('puente') : on('farolas'); return z1 ? T.losa : 5
  }
  /** Cada obra tiene dos caras: rota y arreglada. */
  private repairs() { for (const o of OBRAS) { const m = [false, true].map((f) => { const g = new Geo(); obraGeo(o.id, f, g, (x, z) => this.t.height(x, z)); if (!g.p.length) g.box(0, -60, 0, 0.1, 0.1, 0.1, WHITE); return this.add(g, this.solid) }) as [THREE.Mesh, THREE.Mesh]; this.works.set(o.id, m) } }

  // ───────── Talar y picar ─────────
  shake(id: string) { const d = this.things.get(id); if (d) U.uHit.value.set(d.x, d.z, U.uTime.value, d.kind === 'olmo' ? 1.5 : 0.9) }
private hide(id: string, off: boolean) { const q = this.span.get(id); if (!q) return; const t = q[4]; for (const [m, keep, a, b] of [[t.body, t.keepG, q[0], q[1]], [t.crown, t.keepS, q[2], q[3]]] as const) { if (b <= a || !m) continue; const at = m.geometry.attributes.position as THREE.BufferAttribute, arr = at.array as Float32Array; off ? arr.fill(-99, a, b) : arr.set(keep.subarray(a, b), a); at.addUpdateRange(a, b - a); at.needsUpdate = true } }
  // La hierba no asoma por el suelo de una casa ni entre lo plantado
  private mown = new Set<string>()
  private cut(q: Tile, cell: string, off: boolean) {
    if (!q.crown) return; const G = q.crown.geometry.attributes, K = G.aK.array
    if (!q.tufts) { q.tufts = new Map(); for (let i = 0; i < K.length; i += 6) if (K[i] === 1) { const k = `${Math.floor((q.keepS[i * 3] + q.keepS[i * 3 + 3]) / 2)}:${Math.floor((q.keepS[i * 3 + 2] + q.keepS[i * 3 + 5]) / 2)}`, L = q.tufts.get(k); L ? L.push(i * 3) : q.tufts.set(k, [i * 3]) } }
    const at = G.position as THREE.BufferAttribute, arr = at.array as Float32Array; for (const a of q.tufts.get(cell) ?? []) { off ? arr.fill(-99, a, a + 18) : arr.set(q.keepS.subarray(a, a + 18), a); at.addUpdateRange(a, 18); at.needsUpdate = true }
  }
  mow(cells: Set<string>) {
    const go = (c: string, off: boolean) => { const [x, z] = c.split(':').map(Number), q = this.tiles.get(`${Math.floor(x / C)}:${Math.floor(z / C)}`); if (q) this.cut(q, c, off) }
    for (const c of this.mown) if (!cells.has(c)) go(c, false); for (const c of cells) if (!this.mown.has(c)) go(c, true); this.mown = cells
  }
  setFelled(ids: string[]) { for (const id of [...this.gone]) if (!ids.includes(id)) this.back(id); for (const id of ids) this.fell(id, false) }
  fell(id: string, show: boolean, from?: THREE.Vector3) {
    if (this.gone.has(id)) return; this.gone.add(id); const d = this.things.get(id), q = this.span.get(id); if (!d || !q) return
    if (show) { // El árbol cae de verdad: se copia su trozo de malla y se vuelca
      const o = new THREE.Group(); o.position.set(d.x, d.y, d.z); for (const [m, keep, a, b, mat] of [[q[4].body, q[4].keepG, q[0], q[1], this.solid], [q[4].crown, q[4].keepS, q[2], q[3], this.leaf]] as const) if (b > a && m) { const g = new THREE.BufferGeometry(); for (const [n, at] of Object.entries(m.geometry.attributes) as [string, THREE.BufferAttribute][]) { const arr = (n === 'position' ? keep : (at.array as Float32Array)).slice((a / 3) * at.itemSize, (b / 3) * at.itemSize); if (n === 'position') for (let i = 0; i < arr.length; i += 3) { arr[i] -= d.x; arr[i + 1] -= d.y; arr[i + 2] -= d.z } g.setAttribute(n, new THREE.BufferAttribute(arr, at.itemSize)) } const k = new THREE.Mesh(g, mat); k.castShadow = true; k.frustumCulled = false; o.add(k) }
      this.group.add(o); const dx = from ? d.x - from.x : 1, dz = from ? d.z - from.z : -1, n = Math.hypot(dx, dz) || 1; this.falls.push({ o, t: 0, x: dx / n, z: dz / n }) }
    this.hide(id, true)
    if (d.kind === 'olmo') { const g = new Geo(); g.lathe(0, 0, 0, [[0.24, -0.05], [0.18, 0.24], [0, 0.25]], 8, WOODD, K.madera, true); g.box(0, 0.235, 0, 0.2, 0.03, 0.2, rgb(222, 170, 112), K.liso, 0.4); const m = this.add(g, this.solid); m.position.copy(this.on(d.x, d.z, d.y)); this.stumps.set(id, m) }
  }
  back(id: string) { if (!this.gone.delete(id)) return; this.hide(id, false); const m = this.stumps.get(id); if (m) { this.group.remove(m); m.geometry.dispose(); this.stumps.delete(id) } }
  thing(id: string): Decor | undefined { return this.things.get(id) ?? (id[0] === 'w' ? wildDecor(this.t, id) : undefined) }
  *standing(kind: 'olmo' | 'roca' | 'cristal' | 'veta') { for (const d of this.things.values()) if (d.kind === kind && !this.gone.has(d.id)) yield d }

  update(dt: number, w: WorldInfo, time: number) {
    const e = 1 - Math.exp(-dt * 5)
    this.lidA += ((w.chest ? 1.8 : 0) - this.lidA) * e; this.lid.rotation.set(-this.lidA, 0.5, 0, 'YXZ')
    this.pave(w); for (const [id, m] of this.setM) for (const q of m) q.visible = w.obras.includes(id); this.far.visible = w.faro
    U.uFire.value += ((w.obras.includes('plaza') ? 1 : 0) - U.uFire.value) * e; U.uFaro.value += ((w.faro ? 1 : 0) - U.uFaro.value) * (1 - Math.exp(-dt * 1.2)); U.uLit.value += ((w.obras.includes('farolas') || w.obras.includes('mercado') || w.obras.includes('molino') ? 1 : 0) - U.uLit.value) * (1 - Math.exp(-dt * 0.8)); this.flame.visible = U.uFire.value > 0.03
    this.sails.rotation.z = -time * 0.5;
    for (const [id, [a, b]] of this.works) { const f = w.obras.includes(id); a.visible = !f; b.visible = f }
    this.falls = this.falls.filter((f) => { f.t += dt; const a = Math.min(1.5, f.t * f.t * 2.6); f.o.quaternion.setFromAxisAngle(v3(f.z, 0, -f.x), a); f.o.scale.setScalar(f.t > 1.15 ? Math.max(0.01, 1 - (f.t - 1.15) * 3) : 1); if (f.t < 1.5) return true; this.group.remove(f.o); f.o.traverse((o) => (o as THREE.Mesh).geometry?.dispose?.()); return false })
  }
  emitters(w: WorldInfo | null) {
    const C = PLACES.camp, H = PLACES.hito, I = PLACES.isla, n = U.uNight.value, L = U.uLit.value, out = this.lamps.filter((l) => !l.obra || w?.obras.includes(l.obra)).map((l) => ({ ...l, i: l.i * n * L })); if (w?.faro) out.push({ p: v3(I.x + 0.4, 9.6, I.z + 0.4), c: 0xffa04a, i: 2 + n * 9, d: 9 })
    if (U.uFire.value > 0.05) out.push({ p: v3(C.x, 5.9, C.z), c: 0xff8a35, i: U.uFire.value * (3 + n * 12) * (0.92 + Math.sin(U.uTime.value * 11) * 0.06), d: 12 }); if (U.uFaro.value > 0.05) out.push({ p: v3(H.x + 1.6, 13, H.z + 1.6), c: 0xffd890, i: U.uFaro.value * (4 + n * 30), d: 22 })
    for (const [k, L] of this.glows) { const f = isCave(+k.split(':')[0] * 32) ? 1 : U.uNight.value; if (f > 0.05) for (const l of L) out.push({ ...l, i: l.i * (f as number) }) }
    return out
  }
  dispose() { this.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.() }) }
}
