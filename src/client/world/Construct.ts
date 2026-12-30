import * as THREE from 'three'
import { cellsOf, centerOf, WALL_H, type Built, type Builds } from '../../shared/builds'
import { PIECE, type PieceId } from '../../shared/craft'
import { isWet, stageOf } from '../../shared/farm'
import { SOLAR } from '../../shared/decor'
import { VOID } from '../../shared/terrain'
import { glowMat, K } from '../render/paint'
import { BACK, Geo, rgb, v3 } from './geo'
import { doorLeaf, pieceGeo, TONES, type Look3 } from './pieces'

interface Item { b: Built; st: string; root: THREE.Group; leaf?: THREE.Group; open: number; cut: number; pop: number }
const RISE = 0.72

/** Dibuja lo construido: piezas, puertas que se abren, tejados a cuatro aguas y vista de interior. */
export class Construct {
  readonly group = new THREE.Group()
  private items = new Map<string, Item>(); private cache = new Map<string, [THREE.BufferGeometry | null, THREE.BufferGeometry | null]>()
  private roof: THREE.Mesh | null = null; private roofDirty = false; private rope: THREE.Mesh
  private ghost = new THREE.Group(); private ghostKey = ''; private gm: THREE.ShaderMaterial; private foot: THREE.Mesh
  /** Se está señalando el tejado para quitarlo: se ve solo su marca. */
  private bare = false; /** Cuánto se ha levantado cada tejado, de 0 a 1. */
  private risen = new Map<string, number>(); private loaded = false; private sheet: THREE.BufferGeometry | null = null
  inside = false
  constructor(private builds: Builds, private solid: THREE.Material, private leaf: THREE.Material) {
    this.gm = glowMat('void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', 'uniform vec3 uC; uniform float uTime; void main(){ o0=vec4(uC,.5+.1*sin(uTime*5.)); o1=vec4(0.); }', { uC: { value: new THREE.Color() } }, THREE.NormalBlending); this.gm.side = THREE.DoubleSide
    this.foot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.gm); this.foot.renderOrder = 6; this.ghost.add(this.foot); this.ghost.visible = false; this.group.add(this.ghost)
    const g = new Geo(), S = SOLAR, W = rgb(150, 96, 62), R = rgb(244, 226, 190), y = 6, P = [[S.x0, S.z0], [S.x1, S.z0], [S.x1, S.z1], [S.x0, S.z1]]
    P.forEach(([x, z], i) => { g.box(x, y, z, 0.14, 0.72, 0.14, W, K.madera, 0.2, 0.03); g.box(x, y + 0.5, z, 0.2, 0.08, 0.2, rgb(214, 80, 60), K.liso, 0.2); const [a, b] = P[(i + 1) % 4]; let o = v3(x, y + 0.56, z); for (let k = 1; k <= 8; k++) { const f = k / 8, n = v3(x + (a - x) * f, y + 0.56 - Math.sin(f * Math.PI) * 0.17, z + (b - z) * f); g.beam(o, n, 0.045, 0.045, R, K.liso); o = n } })
    this.rope = new THREE.Mesh(g.build(), solid); this.rope.castShadow = true; this.group.add(this.rope)
  }
  /** Hora del mundo: con ella se ve crecer el huerto. */
  now = 0; private growT = 0
  private state(b: Built) { return b.k === 'huerto' ? { crop: b.crop, stage: stageOf(b, this.now), wet: isWet(b, this.now) } : b.k === 'secadero' ? { crop: b.crop, stage: (b.at ?? 0) <= this.now ? 3 : 0, wet: false } : undefined }
  private stamp(b: Built) { const q = this.state(b); return q ? `${q.crop ?? ''}:${q.stage}:${+q.wet}` : '' }
  private geo(k: PieceId, v: number, st?: Look3) { const key = `${k}${v}${st ? `:${st.crop}:${st.stage}:${+st.wet}` : ''}`; let q = this.cache.get(key); if (!q) { const g = new Geo(), s = new Geo(); pieceGeo(k, v, g, s, st); q = [g.p.length ? g.build() : null, s.p.length ? s.build() : null]; this.cache.set(key, q) } return q }
  private model(k: PieceId, v: number, m1: THREE.Material, m2: THREE.Material | null, cast = true, st?: Look3) { const o = new THREE.Group(), [a, b] = this.geo(k, v, st); if (a) { const m = new THREE.Mesh(a, m1); m.castShadow = m.receiveShadow = cast; o.add(m) } if (b && m2) { const m = new THREE.Mesh(b, m2); m.castShadow = m.receiveShadow = cast; o.add(m) } return o }
  private base(b: Pick<Built, 'k' | 'x' | 'z' | 'r'>) { const p = PIECE[b.k]; const y = Math.max(this.builds.y(b.x, b.z), p.layer === 'borde' ? this.builds.y(b.x - (b.r % 2), b.z - (b.r % 2 ? 0 : 1)) : VOID); return p.layer === 'techo' ? y + WALL_H : p.layer === 'objeto' && b.k !== 'cuadro' && this.builds.at('suelo', b.x, b.z) ? y + 0.07 : y }
  private rot(b: Pick<Built, 'k' | 'r'>) { return PIECE[b.k].layer === 'borde' ? (b.r % 2 ? Math.PI / 2 : 0) : (-b.r * Math.PI) / 2 }

  sync(list: Iterable<Built>) { this.risen.clear(); this.loaded = false; this.roofDirty = true; for (const id of [...this.items.keys()]) this.drop(id); for (const b of list) this.put(b, false) }
  put(b: Built, fresh = true) {
    this.drop(b.id); if (PIECE[b.k].layer === 'techo') { this.roofDirty = true; return }
    if (PIECE[b.k].layer === 'borde') this.roofDirty = true
    const [x, z] = centerOf(b), root = this.model(b.k, b.v, this.solid, this.leaf, true, this.state(b)), it: Item = { b, st: this.stamp(b), root, open: 0, cut: 1, pop: fresh ? 0 : 1 }
    root.position.set(x, this.base(b), z); root.rotation.y = this.rot(b)
    if (b.k === 'puerta') { const g = new Geo(); doorLeaf(b.v, g); const m = new THREE.Mesh(g.build(), this.solid); m.castShadow = m.receiveShadow = true; it.leaf = new THREE.Group(); it.leaf.position.set(-0.38, 0, 0); it.leaf.add(m); root.add(it.leaf) }
    this.group.add(root); this.items.set(b.id, it)
  }
  drop(id: string) { const i = this.items.get(id); if (i) { this.group.remove(i.root); this.items.delete(id); if (PIECE[i.b.k].layer === 'borde') this.roofDirty = true } else this.roofDirty = true }

  /** Las casillas sueltas forman un techo plano. Cuando cubren una casa cerrada, el tejado se levanta hacia el centro. */
  private raise() {
    this.roofDirty = false; if (this.roof) { this.group.remove(this.roof); this.roof.geometry.dispose(); this.roof = null }
    const C = new Map<string, Built>(); for (const b of this.builds.all.values()) if (b.k === 'tejado') C.set(`${b.x}:${b.z}`, b); if (!C.size) return
    const has = (x: number, z: number) => C.has(`${x}:${z}`), G = new Map<string, string>(), up = new Map<string, number>()
    const top = new Map<string, number>(); for (const k of C.keys()) G.set(k, '')
    for (const { id, cells } of this.builds.roofs()) { for (const [x, z] of cells) G.set(`${x}:${z}`, id); top.set(id, Math.max(...cells.map(([x, z]) => this.builds.y(x, z))) + WALL_H); up.set(id, this.risen.get(id) ?? (this.loaded ? 0 : 1)) }
    this.risen = up; this.loaded = true
    const same = (x: number, z: number, g: string) => G.get(`${x}:${z}`) === g, L = new Map<string, number>(), ks: [string, number, number][] = []
    for (const b of C.values()) { const g = G.get(`${b.x}:${b.z}`)!; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const x = b.x + i, z = b.z + j, k = `${g}|${x}:${z}`; if (!L.has(k)) { L.set(k, g && same(x, z, g) && same(x - 1, z, g) && same(x, z - 1, g) && same(x - 1, z - 1, g) ? 99 : 0); ks.push([g, x, z]) } } }
    for (let n = 0; n < 12; n++) for (const [g, x, z] of ks) { let m = L.get(`${g}|${x}:${z}`)!; if (!m) continue; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = L.get(`${g}|${x + a}:${z + b}`); if (q !== undefined && (a || b)) m = Math.min(m, q + 1) } L.set(`${g}|${x}:${z}`, m) }
    const g = new Geo(), lift = (id: string) => { const q = (up.get(id) ?? 1) - 1; return 1 + 2.2 * q * q * q + 1.2 * q * q }
    const pt = (x: number, z: number, y: number, id: string) => { const l = L.get(`${id}|${x}:${z}`)!; let ox = 0, oz = 0; if (!l) for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if (!has(x + a, z + b)) { ox += a ? -1 : 1; oz += b ? -1 : 1 } const f = 0.24; return v3(x + Math.sign(ox) * f, y + 0.17 + (l ? (Math.min(l, 4) * RISE - 0.11) * lift(id) : 0), z + Math.sign(oz) * f) }
    for (const b of C.values()) {
      const id = G.get(`${b.x}:${b.z}`)!, y = top.get(id) ?? this.base(b), c = TONES.tejado![b.v % 4], A = pt(b.x, b.z + 1, y, id), B = pt(b.x + 1, b.z + 1, y, id), D = pt(b.x + 1, b.z, y, id), E = pt(b.x, b.z, y, id), dn = v3(0, -0.15, 0)
      Math.abs(A.y - D.y) > Math.abs(B.y - E.y) ? /* Las limas van por la diagonal que sube */ (g.tri(A, B, D, c, K.paja), g.tri(A, D, E, c, K.paja)) : (g.tri(A, B, E, c, K.paja), g.tri(B, D, E, c, K.paja))
      for (const [p, q, x, z] of [[A, B, b.x, b.z + 1], [B, D, b.x + 1, b.z], [D, E, b.x, b.z - 1], [E, A, b.x - 1, b.z]] as [THREE.Vector3, THREE.Vector3, number, number][]) if (!has(x, z)) g.quad(p.clone().add(dn), q.clone().add(dn), q, p, [c[0] * 0.55, c[1] * 0.5, c[2] * 0.5], K.madera)
      g.quad(E.clone().add(dn), D.clone().add(dn), B.clone().add(dn), A.clone().add(dn), rgb(96, 60, 46), K.madera)
    }
    this.roof = new THREE.Mesh(g.build(), this.solid); this.roof.castShadow = this.roof.receiveShadow = true; this.group.add(this.roof)
  }

  update(dt: number, p: THREE.Vector3, folk: THREE.Vector3[], needRope: boolean, hideRoof: boolean) {
    for (const [k, t] of this.risen) if (t < 1) { this.risen.set(k, Math.min(1, t + dt * 1.7)); this.roofDirty = true }
    if (this.roofDirty) this.raise(); this.rope.visible = needRope
    this.inside = !!this.builds.at('techo', Math.floor(p.x), Math.floor(p.z)); const see = this.inside || hideRoof || this.bare; this.bare = false; if (this.roof) this.roof.visible = !see
    if ((this.growT += dt) > 0.6) { this.growT = 0; for (const i of [...this.items.values()]) if ((i.b.k === 'huerto' || i.b.k === 'secadero') && this.stamp(i.b) !== i.st) this.put(i.b, false) }
    const e = 1 - Math.exp(-dt * 10)
    for (const i of this.items.values()) {
      const r = i.root.position
      if (i.pop < 1) { i.pop = Math.min(1, i.pop + dt * 4); const q = i.pop - 1; i.root.scale.setScalar(1 + 2.7 * q * q * q + 1.7 * q * q) }
      if (PIECE[i.b.k].layer === 'borde' && i.b.k !== 'valla') { const front = this.inside && (r.x - p.x) * BACK.x + (r.z - p.z) * BACK.z > 0 && Math.abs(r.x - p.x) + Math.abs(r.z - p.z) < 14; i.cut += ((front ? 0.13 : 1) - i.cut) * e; if (i.pop >= 1) i.root.scale.y = i.cut }
      if (i.leaf) { const near = folk.some((q) => Math.hypot(q.x - r.x, q.z - r.z) < 1.15 && Math.abs(q.y - r.y) < 1.5); i.open += ((near ? 1.75 : 0) - i.open) * e; i.leaf.rotation.y = -i.open }
    }
  }
  /** Muestra dónde quedaría la pieza. */
  preview(b: (Pick<Built, 'k' | 'x' | 'z' | 'r'> & { v: number }) | null, ok: boolean, cells: [number, number][] = []) {
    this.ghost.visible = !!b; if (!b) return
    const key = `${b.k}${b.v}${cells.length ? `:${b.x}:${b.z}:${cells.join(';')}` : ''}`; if (key !== this.ghostKey) { this.ghostKey = key; this.ghost.children.slice(1).forEach((c) => this.ghost.remove(c)); this.sheet?.dispose(); this.sheet = null; let m = this.model(b.k, b.v, this.gm, null, false); if (cells.length) { const g = new Geo(); for (const [x, z] of cells) g.box(x - b.x, 0.02, z - b.z, 0.94, 0.06, 0.94, rgb(255, 255, 255), K.liso); m = new THREE.Group(); m.add(new THREE.Mesh((this.sheet = g.build()), this.gm)) } m.traverse((o) => { o.renderOrder = 6 }); this.ghost.add(m) }
    const [x, z] = centerOf(b), y = this.base(b); this.ghost.position.set(x, y === VOID ? 0 : y + 0.02, z); this.ghost.rotation.y = this.rot(b); (this.gm.uniforms.uC.value as THREE.Color).setRGB(ok ? 0.25 : 1, ok ? 1 : 0.18, ok ? 0.55 : 0.12)
    const p = PIECE[b.k]; this.foot.scale.set(p.layer === 'borde' ? 1 : p.w ?? 1, 1, p.layer === 'borde' ? 0.3 : p.d ?? 1); this.foot.position.y = p.layer === 'techo' ? -WALL_H + 0.05 : 0.05
  }
  /** Marca en rojo la pieza que se va a quitar. */
  mark(b: Built | null, cells: [number, number][] = []) { this.bare = cells.length > 1; this.preview(b, false, cells.length > 1 ? cells : []) }
  emitters() { const out: { p: THREE.Vector3; c: number; i: number; d: number }[] = []; for (const { b, root: { position: r } } of this.items.values()) { if (b.k === 'hoguera') out.push({ p: v3(r.x, r.y + 0.7, r.z), c: 0xff8a35, i: 6, d: 9 }); else if (b.k === 'antorcha') out.push({ p: v3(r.x, r.y + 1.7, r.z), c: 0xffa04a, i: 11, d: 11 }); else if (b.k === 'horno') out.push({ p: v3(r.x, r.y + 0.6, r.z + 0.6), c: 0xff8a35, i: 5, d: 7 }); else if (b.k === 'cocina') out.push({ p: v3(r.x, r.y + 0.8, r.z + 0.5), c: 0xff9440, i: 4, d: 6 }); else if (b.k === 'setaluz') out.push({ p: v3(r.x, r.y + 1.1, r.z), c: 0x7dffc4, i: 5, d: 7 }); else if (b.k === 'farolambar') out.push({ p: v3(r.x, r.y + 1.7, r.z), c: 0xffa53a, i: 7, d: 8 }); else if (b.k === 'concha') out.push({ p: v3(r.x, r.y + 0.8, r.z), c: 0xcfd6ff, i: 3.5, d: 6 }); else if (b.k === 'farol') out.push({ p: v3(r.x, r.y + 2, r.z), c: 0xffc474, i: 8, d: 8.5 }); else if (b.k === 'lampara') out.push({ p: v3(r.x, r.y + 1.3, r.z), c: 0xffc88a, i: 5, d: 7 }); else if (b.k === 'chimenea') out.push({ p: v3(r.x, r.y + 0.6, r.z), c: 0xff9440, i: 5, d: 7 }) } return out }
  fires() { return [...this.items.values()].filter((i) => i.b.k === 'hoguera').map((i) => i.root.position) }
  /** Pieza que hay bajo un punto. */
  pick(x: number, z: number, roof: boolean): Built | null { const X = Math.floor(x), Z = Math.floor(z), B = this.builds, fx = x - X, fz = z - Z, d: [number, Built | undefined][] = [[fz, B.edge(0, X, Z)], [1 - fz, B.edge(0, X, Z + 1)], [fx, B.edge(1, X, Z)], [1 - fx, B.edge(1, X + 1, Z)]]; d.sort((a, b) => a[0] - b[0]); const e = d.find((q) => q[1] && q[0] < 0.3)?.[1]; return (roof ? B.at('techo', X, Z) : null) ?? e ?? B.at('objeto', X, Z) ?? B.at('alfombra', X, Z) ?? B.at('suelo', X, Z) ?? null }
  // ───────── Cuadrícula ─────────
  private net: THREE.Mesh | null = null; private netKey = ''
  private netMat = glowMat('attribute vec2 aE; uniform vec2 uAt; out float a; void main(){ a=smoothstep(8.5,3.,distance(position.xz,uAt))*aE.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z-=.0006*gl_Position.w; }', 'in float a; void main(){ if(a<.02) discard; o0=vec4(vec3(1.,.93,.76),a); o1=vec4(0.); }', { uAt: { value: new THREE.Vector2() } }, THREE.NormalBlending)
  /** Las casillas alrededor de donde se apunta, pegadas al suelo. null: fuera. */
  grid(at: { x: number; z: number } | null, ground: (x: number, z: number) => number, rev: number) {
    if (!at) { if (this.net) this.net.visible = false; return }
    (this.netMat.uniforms.uAt.value as THREE.Vector2).set(at.x, at.z); const X = Math.floor(at.x), Z = Math.floor(at.z), key = `${X}:${Z}:${rev}`; if (this.net) this.net.visible = true; if (key === this.netKey && this.net) return; this.netKey = key
    const p: number[] = [], e: number[] = [], W = 0.022, N = 9, h = (x: number, z: number) => this.builds.y(x, z), ok = (x: number, z: number) => h(x, z) !== VOID
    const strip = (x0: number, z0: number, x1: number, z1: number, cx: number, cz: number) => { // Un lado de la casilla, a la altura del suelo de esa casilla
      const E = 0.004, inx = (v: number) => Math.min(cx + 1 - E, Math.max(cx + E, v)), inz = (v: number) => Math.min(cz + 1 - E, Math.max(cz + E, v)), y0 = ground(inx(x0), inz(z0)) + 0.035, y1 = ground(inx(x1), inz(z1)) + 0.035, dx = x0 === x1 ? W : 0, dz = z0 === z1 ? W : 0
      const A = [x0 - dx, y0, z0 - dz], B = [x0 + dx, y0, z0 + dz], C = [x1 + dx, y1, z1 + dz], D = [x1 - dx, y1, z1 - dz]; p.push(...A, ...B, ...C, ...A, ...C, ...D); for (let i = 0; i < 6; i++) e.push(0.8, 0) }
    for (let x = X - N; x <= X + N; x++) for (let z = Z - N; z <= Z + N; z++) { if (!ok(x, z)) continue; strip(x, z, x + 1, z, x, z); strip(x, z, x, z + 1, x, z); if (h(x + 1, z) !== h(x, z)) strip(x + 1, z, x + 1, z + 1, x, z); if (h(x, z + 1) !== h(x, z)) strip(x, z + 1, x + 1, z + 1, x, z) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(e, 2)); this.netMat.side = THREE.DoubleSide
    if (this.net) { this.net.geometry.dispose(); this.net.geometry = g } else { this.net = new THREE.Mesh(g, this.netMat); this.net.frustumCulled = false; this.net.renderOrder = 5; this.group.add(this.net) }
  }
  footprint(b: Built) { return cellsOf(b) }
}
