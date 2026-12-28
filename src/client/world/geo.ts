import * as THREE from 'three'
import { K, U } from '../render/paint'
import { uvOf } from '../render/sprites'

export type C3 = readonly [number, number, number]
export type V = THREE.Vector3
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** Color de pantalla (0-255) a luz lineal. */
export const rgb = (r: number, g: number, b: number): C3 => [(r / 255) ** 2.2, (g / 255) ** 2.2, (b / 255) ** 2.2]
export const WHITE: C3 = [1, 1, 1]

/** Inclinación de la cámara: fija. El giro va a cuartos de vuelta, y los dibujos planos miran siempre hacia ella. */
export const PITCH = 0.62
export const RIGHT = v3(Math.SQRT1_2, 0, -Math.SQRT1_2)
export const UP = v3(-Math.sin(PITCH) * Math.SQRT1_2, Math.cos(PITCH), -Math.sin(PITCH) * Math.SQRT1_2)
export const BACK = v3(Math.cos(PITCH) * Math.SQRT1_2, Math.sin(PITCH), Math.cos(PITCH) * Math.SQRT1_2)
/** Con estos se dibujan las láminas; los de arriba siguen a la cámara. */
export const RIGHT0 = RIGHT.clone(), UP0 = UP.clone(), BACK0 = BACK.clone()
/** Gira los ejes de la cámara. a: ángulo; 45 grados es la vista de siempre. */
export function turnView(a: number) {
  const s = Math.sin(a), c = Math.cos(a), P = Math.sin(PITCH), Q = Math.cos(PITCH); RIGHT.set(c, 0, -s); UP.set(-P * s, Q, -P * c); BACK.set(Q * s, P, Q * c)
  U.uRight.value.copy(RIGHT); U.uUp.value.copy(UP); U.uBack.value.copy(BACK); U.uTurn.value.set(Math.cos(a - Math.PI / 4), Math.sin(a - Math.PI / 4))
}

/** Acumulador de caras planas con color, clase de superficie y altura de coronación. */
export class Geo {
  p: number[] = []; n: number[] = []; c: number[] = []; k: number[] = []; t: number[] = []; uv: number[] = []
  /** Cuánto se separa cada vértice de una lámina de su centro, a lo ancho y a lo alto: así puede girar con la cámara. */
  s: number[] = []
  m: THREE.Matrix4 | null = null
  tri(a: V, b: V, c: V, col: C3, k: number, top = 0, N?: [V, V, V]) {
    const q = [a, b, c].map((v) => (this.m ? v.clone().applyMatrix4(this.m) : v)), f = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize()
    q.forEach((v, i) => { this.p.push(v.x, v.y, v.z); const w = N ? (this.m ? N[i].clone().transformDirection(this.m) : N[i]) : f; this.n.push(w.x, w.y, w.z); this.c.push(...col); this.k.push(k); this.t.push(top); this.uv.push(0, 0); this.s.push(0, 0) })
  }
  quad(a: V, b: V, c: V, d: V, col: C3, k: number, top = 0) { this.tri(a, b, c, col, k, top); this.tri(a, c, d, col, k, top) }
  /** Caja apoyada en y. Con giro alrededor de su eje vertical. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: C3, k: number = K.liso, rot = 0, taper = 0, tilt = 0) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, rot, 0, 'YXZ')).setPosition(x, y, z), W = w / 2, D = d / 2, tw = W - taper, td = D - taper, P = (a: number, b: number, c: number) => v3(b ? a * tw : a * W, b * h, b ? c * td : c * D).applyMatrix4(m), top = y + h
    const [a, b, c, e, f, g, i, j] = [P(-1, 0, 1), P(1, 0, 1), P(1, 0, -1), P(-1, 0, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)]
    this.quad(a, b, g, f, col, k, top); this.quad(b, c, i, g, col, k, top); this.quad(c, e, j, i, col, k, top); this.quad(e, a, f, j, col, k, top); this.quad(f, g, i, j, col, k, top); this.quad(e, c, b, a, col, k, top)
  }
  /** Listón entre dos puntos. */
  beam(a: V, b: V, w: number, h: number, col: C3, k: number = K.madera) {
    const d = b.clone().sub(a), L = d.length(); d.normalize(); const s = v3().crossVectors(Math.abs(d.y) > 0.95 ? v3(1, 0, 0) : v3(0, 1, 0), d).normalize(), u = v3().crossVectors(d, s), o = this.m
    const m = new THREE.Matrix4().makeBasis(s, u, d).setPosition(a); this.m = o ? o.clone().multiply(m) : m
    const P = (x: number, y: number, z: number) => v3((x * w) / 2, (y * h) / 2, z * L), F = [P(-1, -1, 0), P(1, -1, 0), P(1, 1, 0), P(-1, 1, 0), P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], t = Math.max(a.y, b.y)
    for (const [q, r, e, f] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]]) this.quad(F[q], F[r], F[e], F[f], col, k, t); this.m = o
  }
  /** Torneado: perfil [radio, altura] alrededor de un eje vertical. Con caras vivas o redondo. */
  lathe(x: number, y: number, z: number, prof: [number, number][], seg: number, col: C3 | ((i: number) => C3), k: number = K.liso, flat = false, sx = 1, sz = 1, rot = 0) {
    const P = (i: number, j: number) => { const a = (j / seg) * Math.PI * 2 + rot; return v3(x + Math.sin(a) * prof[i][0] * sx, y + prof[i][1], z + Math.cos(a) * prof[i][0] * sz) }
    const Nn = (i: number, j: number) => { const a = (j / seg) * Math.PI * 2 + rot, q = prof[Math.max(0, i - 1)], r = prof[Math.min(prof.length - 1, i + 1)], dr = r[0] - q[0], dy = r[1] - q[1]; return v3((Math.sin(a) * dy) / sx, -dr, (Math.cos(a) * dy) / sz).normalize() }
    const top = y + Math.max(...prof.map((q) => q[1]))
    for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = P(i, j), b = P(i, j + 1), c = P(i + 1, j + 1), d = P(i + 1, j), C = typeof col === 'function' ? col(i) : col
      if (flat) { if (prof[i][0] > 1e-4) this.tri(a, b, c, C, k, top); if (prof[i + 1][0] > 1e-4) this.tri(a, c, d, C, k, top) }
      else { const [na, nb, nc, nd] = [Nn(i, j), Nn(i, j + 1), Nn(i + 1, j + 1), Nn(i + 1, j)]; if (prof[i][0] > 1e-4) this.tri(a, b, c, C, k, top, [na, nb, nc]); if (prof[i + 1][0] > 1e-4) this.tri(a, c, d, C, k, top, [na, nc, nd]) }
    }
  }
  ball(x: number, y: number, z: number, r: number, col: C3, k: number = K.liso, sy = 1, sx = 1, sz = 1, seg = 14) { const n = 8; this.lathe(x, y, z, Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [Math.sin(a) * r + (i === 0 || i === n ? 0 : 1e-5), -Math.cos(a) * r * sy] as [number, number] }), seg, col, k, false, sx, sz) }
  /** Dibujo plano de la lámina, de cara a la cámara. n: normal para la luz. */
  sprite(i: number, at: V, w: number, h: number, col: C3, n: V, sway = 0, k = 0, stand = true) {
    const { u0, u1, v0, v1 } = uvOf(i), up = stand ? v3(0, 1 / Math.cos(PITCH), 0) : UP0, o = stand ? 0 : -0.5
    const P = (a: number, b: number) => at.clone().addScaledVector(RIGHT0, a * w).addScaledVector(up, (b + o) * h), q = [P(-0.5, 0), P(0.5, 0), P(0.5, 1), P(-0.5, 1)], U = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
    for (const j of [0, 1, 2, 0, 2, 3]) { this.s.push((j === 0 || j === 3 ? -0.5 : 0.5) * w, stand ? 0 : ((j > 1 ? 1 : 0) - 0.5) * h); this.p.push(q[j].x, q[j].y, q[j].z); this.n.push(n.x, n.y, n.z); this.c.push(...col); this.k.push(k); this.t.push(stand ? (j > 1 ? sway : 0) : sway); this.uv.push(...U[j]) }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), f = (a: number[], s: number) => new THREE.Float32BufferAttribute(a, s)
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('aK', f(this.k, 1)); g.setAttribute('aT', f(this.t, 1)); g.setAttribute('uv', f(this.uv, 2)); if (this.s.some((q) => q)) g.setAttribute('aS', f(this.s, 2)); return g
  }
}
