import * as THREE from 'three'
import type { BeastKind, Anim, Look } from '../../shared/protocol'
import { K, paint } from '../render/paint'
import type { ItemId } from '../../shared/items'
import { type C3, Geo, rgb, v3 } from '../world/geo'
import { itemGeo } from '../world/pieces'

export const SKINS: C3[] = [rgb(250, 212, 180), rgb(238, 188, 148), rgb(214, 156, 112), rgb(178, 118, 80), rgb(132, 82, 58), rgb(94, 58, 46), rgb(255, 226, 206), rgb(70, 44, 38)]
export const HAIRS: C3[] = [rgb(48, 40, 56), rgb(98, 62, 48), rgb(156, 98, 58), rgb(230, 186, 104), rgb(214, 212, 222), rgb(196, 84, 48), rgb(22, 20, 26), rgb(124, 44, 34), rgb(246, 226, 168), rgb(248, 248, 250), rgb(232, 120, 160), rgb(70, 130, 190), rgb(80, 150, 104), rgb(134, 84, 168)]
export const CLOAKS: C3[] = [rgb(198, 56, 48), rgb(48, 116, 128), rgb(230, 158, 52), rgb(66, 88, 158), rgb(236, 226, 204), rgb(128, 72, 128), rgb(58, 104, 66), rgb(46, 42, 52), rgb(150, 104, 66), rgb(224, 130, 150), rgb(120, 170, 200), rgb(146, 150, 90)]
export const TUNICS: C3[] = [rgb(236, 212, 168), rgb(118, 138, 76), rgb(158, 96, 62), rgb(92, 132, 162), rgb(246, 240, 226), rgb(82, 58, 74), rgb(168, 60, 54), rgb(54, 92, 90), rgb(214, 160, 70), rgb(206, 150, 160), rgb(60, 66, 96), rgb(150, 150, 146)]
export const PANTS: C3[] = [rgb(92, 72, 80), rgb(58, 64, 92), rgb(120, 88, 62), rgb(74, 86, 58), rgb(44, 42, 50), rgb(196, 176, 142), rgb(132, 58, 52), rgb(140, 142, 146)]
export const EYES: C3[] = [rgb(70, 44, 36), rgb(60, 120, 190), rgb(74, 140, 80), rgb(190, 130, 50), rgb(120, 126, 136), rgb(130, 84, 170), rgb(190, 60, 50)]
const BOOT = rgb(96, 58, 46), STRAW = rgb(222, 184, 116), BELT = rgb(122, 76, 48), GOLD = rgb(236, 176, 70), INK = rgb(42, 28, 38), WHITE = rgb(255, 250, 240), PACK = rgb(160, 104, 64)
let MAT: THREE.MeshLambertMaterial | null = null
const mat = () => (MAT ??= paint({ skin: true }))
const RED = rgb(190, 62, 48)
const shade = (c: C3, k: number): C3 => [c[0] * k, c[1] * k, c[2] * k]

const XRAY = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthWrite: false, depthFunc: THREE.GreaterDepth, vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'layout(location=0) out highp vec4 o0; layout(location=1) out highp vec4 o1; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); if(((p.x+p.y)&1)==0) discard; o0=vec4(1.,.6,.2,1.); o1=vec4(0.); }' })

/** Personaje de bolsillo: cabeza grande, capa corta y gestos legibles a treinta y tantos píxeles. */
export class Body {
  readonly root = new THREE.Group()
  glow = 0
  readonly lampAt = new THREE.Object3D()
  private b: Record<string, THREE.Group> = {}
  private lampM = new THREE.Group()
  private key = ''; private phase = 0; private blend = 0; private runK = 0; private t = Math.random() * 9; private act = 0; private air = 0; private lit = 0; private cloakA = 0

  constructor(look: Look, private see = false, private over?: THREE.Material) { this.root.add(this.lampAt); this.lampAt.position.set(0.3, 0.75, 0.5); this.setLook(look) }
  private part(n: string, parent: string | null, at: [number, number, number], f: (g: Geo) => void) {
    const o = new THREE.Group(), g = new Geo(); f(g); if (g.p.length) { const m = new THREE.Mesh(g.build(), this.over ?? mat()); m.castShadow = !this.over; m.receiveShadow = !this.over; o.add(m); if (this.see) { const x = new THREE.Mesh(m.geometry, XRAY); x.renderOrder = 1; m.renderOrder = 2; o.add(x) } }
    o.position.set(...at); (parent ? this.b[parent] : this.root).add(o); this.b[n] = o; return o
  }
  setLook(l: Look) {
    const k = JSON.stringify(l); if (k === this.key) return; this.key = k; this.held = null; this.tool = null
    if (this.b.hip) { this.root.remove(this.b.hip, this.b.legL, this.b.legR); this.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose?.()) } this.b = {}
    this.root.scale.setScalar(l.tall ?? 1)
    const sk = SKINS[l.skin], hr = HAIRS[l.hair], ck = CLOAKS[l.cloak], tn = TUNICS[l.tunic], pt = PANTS[l.pants ?? 0], gar = l.gar ?? 0, w = 0.9 + l.build * 0.22, P = K.persona
    for (const [n, s] of [['legL', 1], ['legR', -1]] as const) this.part(n, null, [s * 0.1 * w, 0.42, 0], (g) => { g.lathe(0, -0.26, 0, [[0.085, 0], [0.1, 0.28]], 7, pt, P); g.lathe(0, -0.4, 0, [[0.095, 0], [0.1, 0.2], [0.115, 0.22]], 7, BOOT, P); g.box(0, -0.42, 0.045, 0.17, 0.1, 0.26, BOOT, P, 0, 0.02) })
    this.part('hip', null, [0, 0.4, 0], (g) => { g.lathe(0, -0.1, 0, [[0.24 * w, 0], [0.2 * w, 0.14], [0.19 * w, 0.3], [0.13, 0.44]], 9, tn, P); g.lathe(0, 0.03, 0, [[0.216 * w, 0], [0.21 * w, 0.07]], 9, BELT, P); g.box(0, 0.03, 0.2 * w, 0.08, 0.08, 0.04, GOLD, P) })
    this.part('cloak', 'hip', [0, 0.38, -0.02], (g) => { if (gar > 1) return; const n = 9, len = gar === 1 ? -0.66 : -0.42, wide = gar === 1 ? 0.35 : 0.31; for (let i = 0; i < n; i++) { const a = -2.0 + (i / n) * 4.0 + Math.PI, b = -2.0 + ((i + 1) / n) * 4.0 + Math.PI, Q = (q: number, r: number, y: number) => v3(Math.sin(q) * r, y, Math.cos(q) * r), lo = (q: number) => wide * w + (Math.round((q + 9) * 4) % 2) * 0.03, c = i % 3 === 1 ? shade(ck, 0.82) : ck; g.quad(Q(a, lo(a), len), Q(b, lo(b), len), Q(b, 0.15, 0.02), Q(a, 0.15, 0.02), c, P); g.quad(Q(b, lo(b), len), Q(a, lo(a), len), Q(a, 0.15, 0.02), Q(b, 0.15, 0.02), shade(ck, 0.45), P) } })
    this.part('chest', 'hip', [0, 0.34, 0], (g) => { if (gar < 3) { g.lathe(0, -0.05, 0, [[0.18, 0], [0.225, 0.05], [0.2, 0.12], [0.12, 0.15]], 9, ck, P); g.lathe(0.03, -0.02, 0.16, [[0.04, 0], [0.05, 0.03], [0, 0.06]], 6, GOLD, P); g.box(0.12, -0.24, 0.15, 0.1, 0.25, 0.05, shade(ck, 0.88), P, 0.1) } else g.lathe(0, 0.02, 0, [[0.15, 0], [0.13, 0.08]], 9, shade(tn, 0.8), P); if (l.bag !== false) { g.box(0, -0.3, -0.25, 0.3, 0.3, 0.16, PACK, P, 0, 0.03); g.box(0, -0.1, -0.27, 0.32, 0.12, 0.2, shade(PACK, 0.72), P, 0, 0.02); g.beam(v3(-0.2, -0.35, -0.26), v3(0.2, -0.35, -0.26), 0.12, 0.12, tn, P) } })
    for (const [n, s] of [['armL', 1], ['armR', -1]] as const) this.part(n, 'chest', [s * 0.21 * w, 0.02, 0], (g) => { g.lathe(0, -0.2, 0, [[0.062, 0], [0.075, 0.2], [0.03, 0.24]], 7, tn, P); g.lathe(0, -0.27, 0, [[0.066, 0], [0.068, 0.09]], 7, BELT, P); g.ball(0, -0.31, 0.01, 0.062, sk, P, 1, 1, 1, 7) })
    this.part('head', 'hip', [0, 0.46, 0.01], (g) => this.face(g, l, sk, hr, ck))
    this.part('lamp', 'hip', [0.24 * w, 0.02, 0.08], (g) => { g.box(0, -0.18, 0, 0.1, 0.03, 0.1, INK, P); g.box(0, -0.15, 0, 0.075, 0.1, 0.075, rgb(255, 200, 100), P); g.box(0, -0.05, 0, 0.1, 0.035, 0.1, INK, P, 0, 0.02) }); this.lampM = this.b.lamp
  }
  /** Cabeza, cara, pelo y tocado. El centro de la cabeza está en y = 0,26 y los ojos miran a +z. */
  private face(g: Geo, l: Look, sk: C3, hr: C3, ck: C3) {
    const P = K.persona, S = Math.sin, C = Math.cos, H2 = shade(hr, 0.8), H3 = shade(hr, 0.62), PI = Math.PI, style = l.hairStyle, hat = l.hat ?? (style === 5 ? 1 : 0), beard = Number(l.beard), extra = l.extra ?? 0, ey = EYES[l.eyes ?? 0], mix = (a: C3, b: C3, k: number): C3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
    /** Punto de la cara más próximo a la cámara para una x y una y. */
    const Z = (x: number, y: number) => 0.278 * Math.sqrt(Math.max(0, 1 - (x / 0.296) ** 2 - ((y - 0.26) / 0.273) ** 2))
    const on = (x: number, y: number, w: number, h: number, c: C3, out = 0.006, d = 0.03) => g.box(x, y - h / 2, Z(x, y) - d / 2 + out, w, h, d, c, P, x * 2.2)
    const low = hat === 1 || hat === 2 || hat === 3 || hat === 6 // Con sombrero, lo que sobresale por arriba se aplasta
    // ── Cara
    g.ball(0, 0.26, 0, 0.29, sk, P, 0.94, 1.02, 0.96, 20); g.ball(0, 0.175, 0.272, 0.026, mix(sk, rgb(214, 110, 90), 0.22), P, 0.8, 1, 1, 7)
    const f = l.face, brow = mix(hr, INK, 0.25)
    for (const s of [-1, 1]) {
      g.ball(s * 0.295, 0.22, 0, 0.055, sk, P, 1.2, 0.7, 1, 7); const x = s * 0.105, patch = extra === 3 && s === 1
      if (f === 1) { on(x - 0.022, 0.228, 0.036, 0.022, INK); on(x + 0.022, 0.228, 0.036, 0.022, INK); on(x, 0.244, 0.036, 0.022, INK) } // Ojos que sonríen
      else if (!patch) { const h = f === 2 ? 0.066 : f === 3 ? 0.138 : 0.116, y = f === 2 ? 0.208 : 0.23, W = f === 3 ? 0.074 : 0.064; on(x, y, W, h, INK, 0.008); on(x, y - h * 0.2, W * 0.72, h * 0.46, ey, 0.014); on(x + 0.014, y + h * 0.26, 0.024, h * 0.27, WHITE, 0.019); if (f === 2) on(x, 0.25, 0.084, 0.026, shade(sk, 0.82), 0.012) }
      const by = f === 3 ? 0.35 : f === 4 ? 0.312 : f === 1 ? 0.328 : 0.322, lean = f === 4 ? 0.02 : f === 3 ? -0.008 : -0.003; on(x - 0.022, by - s * lean, 0.046, 0.022, brow, 0.012); on(x + 0.022, by + s * lean, 0.046, 0.022, brow, 0.012)
      on(s * 0.17, 0.142, 0.06, 0.03, mix(sk, rgb(226, 96, 84), 0.38), 0.003)
    }
    const M = shade(sk, 0.42); if (f === 3) g.ball(0, 0.092, 0.225, 0.026, M, P, 1, 1, 0.8, 7); else if (f === 1) { on(0, 0.098, 0.09, 0.034, M); on(0, 0.104, 0.07, 0.014, WHITE, 0.012) } else { on(0, 0.098, 0.05, 0.016, M); if (f !== 4) for (const s of [-1, 1]) on(s * 0.034, 0.105, 0.022, 0.016, M) }
    // ── Pelo: casquete con la línea del pelo alta en la frente, a media oreja a los lados y baja en la nuca
    const cup = (front: number, side: number, back: number, R = 0.325, rip = 0.01, col: [C3, C3] = [hr, H2], inner = 0.262) => {
      const N = 36, M = 9, st = (a: number, b: number, t: number) => { const q = Math.max(0, Math.min(1, (t - a) / (b - a))); return q * q * (3 - 2 * q) }, edge = (a: number) => { const t = Math.abs(a) / PI; return front + (side - front) * st(0.17, 0.4, t) + (back - side) * st(0.46, 0.78, t) }
      const V = (j: number, i: number) => { const a = (j / N) * PI * 2 - PI, e = edge(a), end = i === M, p = e * Math.min(1, i / (M - 1)) + (end ? 0.05 : 0), r = end ? inner : R + rip * S(a * 9) * (i / M) + rip * 0.6 * S(a * 17 + 2) * Math.min(1, i / 3); return [v3(S(a) * S(p) * r, 0.27 + C(p) * r, C(a) * S(p) * r - 0.014), v3(S(a) * S(p), end ? -0.8 : C(p), C(a) * S(p)).normalize()] as const }
      for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const [a, na] = V(j, i + 1), [b, nb] = V(j + 1, i + 1), [c, nc] = V(j + 1, i), [d, nd] = V(j, i), q = i === M - 1 ? shade(col[1], 0.8) : j % 3 === 1 ? col[1] : col[0]; g.tri(a, b, c, q, P, 0, [na, nb, nc]); if (i) g.tri(a, c, d, q, P, 0, [na, nc, nd]) }
    }
    /** Mechón: nace en (x, y, z), apunta hacia el lado a, y tilt lo separa de la cabeza (0 cuelga, -3,14 de punta). */
    const lock = (x: number, y: number, z: number, a: number, L: number, k = 0.09, tilt = 0, c = Math.round(a * 7) & 1 ? H2 : hr) => { const m = g.m; g.m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, a, 0, 'YXZ')).setPosition(x, y, z); g.lathe(0, -L, 0, [[0, 0], [k * 0.55, L * 0.32], [k * 0.95, L * 0.7], [k, L * 0.86], [k * 0.6, L], [0, L * 1.02]], 7, c, P); g.m = m }
    /** Melena: cae por detrás y a los lados, sin tapar la cara. */
    const mane = (bottom: number, from = 1.35, r1 = 0.33, wave = 0) => { const N = 22, M = 6, V = (j: number, i: number, k: number) => { const a = from + (j / N) * (PI * 2 - from * 2), t = i / M, jag = i === M ? (j % 2 ? 0.045 : 0) : 0, r = (0.322 + (r1 - 0.322) * t + 0.03 * S(Math.min(1, t * 3) * PI) * Math.min(1, Math.abs(S(a)) * 1.2) + 0.012 * S(a * 8) + wave * S(t * 11 + a * 3) * t) * k; return v3(S(a) * r, 0.36 + (bottom - 0.36) * t + jag, C(a) * r * 0.96 - 0.02) }
      for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const a = V(j, i, 1), b = V(j + 1, i, 1), c = V(j + 1, i + 1, 1), d = V(j, i + 1, 1), n = (v: THREE.Vector3) => v3(v.x, 0.05, v.z).normalize(), q = j % 3 === 1 ? H2 : hr; g.tri(d, c, b, q, P, 0, [n(d), n(c), n(b)]); g.tri(d, b, a, q, P, 0, [n(d), n(b), n(a)]); const e = [V(j, i, 0.86), V(j + 1, i, 0.86), V(j + 1, i + 1, 0.86), V(j, i + 1, 0.86)]; g.quad(e[0], e[1], e[2], e[3], H3, P); if (i === M - 1) g.quad(e[3], e[2], c, d, H3, P) } }
    const fringe = (xs: number[], L = 0.15) => { if (!low) for (const x of xs) lock(x, 0.53, 0.165, x * 2.4, L, 0.07, -0.62) }
    const braid = (x: number, y: number, z: number, n: number, dx: number, dz: number) => { for (let i = 0; i < n; i++) g.ball(x + dx * i + (i % 2 ? 0.014 : -0.014), y - i * 0.085, z + dz * i, 0.074 - i * 0.004, i % 2 ? hr : H2, P, 0.95, 1, 1, 9); g.lathe(x + dx * n, y - n * 0.085 + 0.01, z + dz * n, [[0.045, 0], [0.045, 0.05]], 8, ck, P); lock(x + dx * n, y - n * 0.085 + 0.02, z + dz * n, 0, 0.1, 0.045) }
    if (style === 7) { /* Calvo */ } else if (style === 6) cup(1.0, 1.44, 1.95, 0.301, 0, [mix(sk, hr, 0.62), mix(sk, hr, 0.54)], 0.285)
    else if (style === 12) { cup(1.05, 1.42, 1.9, 0.3, 0, [mix(sk, hr, 0.5), mix(sk, hr, 0.42)], 0.285); if (!low) for (let i = 0; i < 11; i++) { const p = -0.85 + i * 0.27, r = 0.27; for (const s of [-1, 1]) lock(s * 0.022, 0.27 + C(p) * r, -S(p) * r - 0.01, p < 0 ? 0 : PI, 0.24 - Math.abs(i - 4) * 0.012, 0.075, PI + Math.abs(p), i % 2 ? hr : H2) } }
    else if (style === 16 && !low) { cup(0.95, 1.5, 2.15, 0.44, 0.012, [hr, H2], 0.27); for (let i = 0; i < 60; i++) { const u = (i + 0.5) / 60, a = i * 2.4, y = 1 - u * 1.5, q = Math.sqrt(Math.max(0, 1 - y * y)), z = C(a) * q; if (z > 0.25 && y < 0.56) continue; g.ball(S(a) * q * 0.4, 0.27 + y * 0.4, z * 0.4 - 0.014, 0.085, i % 3 ? hr : H2, P, 1, 1, 1, 7) } }
    else {
      const big = style === 9; cup(big ? 1.2 : 0.98, 1.5, style === 5 || style === 14 ? 1.95 : 2.2, style === 5 ? 0.316 : 0.325, style === 9 ? 0.006 : 0.01)
      switch (style) {
        case 0: if (!low) for (let i = 0; i < 17; i++) { const a = i * 2.4, u = 0.25 + (i / 17) * 0.95, r = 0.27; if (C(a) > 0.55 && u > 0.7) continue; lock(S(a) * S(u) * r, 0.27 + C(u) * r, C(a) * S(u) * r - 0.014, a, 0.21, 0.095, -PI + u * 1.35) } fringe([-0.17, -0.07, 0.04, 0.14]); break
        case 1: mane(-0.2, 1.22, 0.345); fringe([-0.2, -0.13, 0.12, 0.2], 0.17); break
        case 2: braid(0, 0.12, -0.33, 5, 0, -0.012); fringe([-0.18, -0.06, 0.08], 0.15); break
        case 3: g.lathe(0, 0.42, -0.335, [[0.06, 0], [0.06, 0.06]], 9, ck, P); for (let i = 0; i < 5; i++) lock((i - 2) * 0.035, 0.46, -0.34, PI + (i - 2) * 0.22, 0.5 - Math.abs(i - 2) * 0.05, 0.085, -0.3); fringe([-0.16, 0.1, 0.18], 0.15); break
        case 4: for (let i = 0; i < 44; i++) { const u = (i + 0.5) / 44, a = i * 2.4, y = 1 - u * 1.45, q = Math.sqrt(Math.max(0, 1 - y * y)), z = C(a) * q; if ((z > 0.3 && y < 0.55) || (low && y > 0.25)) continue; g.ball(S(a) * q * 0.32, 0.27 + y * 0.31, z * 0.31 - 0.014, 0.098, i % 3 ? hr : H2, P, 1, 1, 1, 9) } break
        case 5: if (!hat) fringe([-0.14, -0.04, 0.06, 0.15], 0.11); break
        case 8: mane(0.03, 1.12, 0.36); fringe([-0.19, -0.1, 0.02, 0.13], 0.15); break
        case 9: mane(-0.1, 1.12, 0.345); break
        case 10: if (!low) { g.ball(0, 0.63, -0.13, 0.125, hr, P, 0.92, 1, 1, 12); g.lathe(0, 0.545, -0.13, [[0.095, 0], [0.095, 0.035]], 10, ck, P); for (let i = 0; i < 5; i++) g.ball(S(i * 1.26) * 0.07, 0.65, -0.13 + C(i * 1.26) * 0.07, 0.07, i % 2 ? H2 : hr, P, 1, 1, 1, 7) } fringe([-0.21, 0.2], 0.17); break
        case 11: for (const s of [-1, 1]) braid(s * 0.3, 0.12, 0.03, 5, s * 0.004, 0.012); fringe([-0.12, 0.12], 0.13); break
        case 13: for (let i = 0; i < 26; i++) { const a = 1.3 + ((i * 0.618) % 1) * (PI * 2 - 2.6), L = 0.42 + ((i * 7) % 5) * 0.03, x = S(a) * 0.3, z = C(a) * 0.29 - 0.02, m = g.m; g.m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.07, a, 0, 'YXZ')).setPosition(x, 0.36, z); g.lathe(0, -L, 0, [[0, 0], [0.032, 0.03], [0.03, L * 0.4], [0.036, L * 0.7], [0.03, L]], 6, i % 2 ? hr : H2, P); if (i % 4 === 0) g.lathe(0, -L + 0.07, 0, [[0.04, 0], [0.04, 0.035]], 6, GOLD, P); g.m = m } for (const [x, q] of [[-0.19, -0.5], [0.17, 0.4]]) lock(x, 0.5, 0.17, q, 0.22, 0.045, -0.4); break
        case 14: if (!low) for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.047, r = i % 2; lock(x, 0.46 + r * 0.04, 0.17 - r * 0.07, x * 1.5, 0.25 - Math.abs(i - 4) * 0.016, 0.085, -2.55 - r * 0.4) } break
        case 15: if (!low) for (const s of [-1, 1]) { g.ball(s * 0.2, 0.57, -0.06, 0.115, hr, P, 0.95, 1, 1, 12); g.ball(s * 0.2, 0.6, -0.06, 0.09, H2, P, 1, 1, 1, 9); g.lathe(s * 0.17, 0.49, -0.05, [[0.08, 0], [0.08, 0.03]], 9, ck, P) } fringe([-0.14, -0.02, 0.1], 0.14); for (const s of [-1, 1]) lock(s * 0.26, 0.4, 0.1, s * 1.1, 0.27, 0.05, -0.12); break
        case 17: mane(-0.3, 1.2, 0.375, 0.022); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.ball(s * (0.265 + (i % 2) * 0.02), 0.32 - i * 0.1, 0.1 + i * 0.008, 0.062, i % 2 ? hr : H2, P, 1.15, 1, 1, 8); fringe([-0.18, -0.1, 0.15], 0.15); break
      }
    }
    // ── Barba
    if (beard === 1 || beard === 4 || beard === 5) { const c = beard === 5 ? mix(sk, hr, 0.55) : hr, c2 = shade(c, 0.85), N = 20, R = beard === 5 ? 1.02 : 1.1, V = (j: number, i: number) => { const a = -1.75 + (j / N) * 3.5, top = 0.115 + 0.13 * Math.pow(Math.abs(a) / 1.75, 1.6) + (Math.abs(a) < 0.3 ? -0.032 : 0), t = i / 5, y = top + (-0.005 - top) * t, r = Math.sqrt(Math.max(0, 1 - ((y - 0.26) / 0.29) ** 2)) * (i === 0 ? 0.97 : R); return v3(S(a) * 0.296 * r, y, C(a) * 0.278 * r) }
      for (let j = 0; j < N; j++) for (let i = 0; i < 5; i++) g.quad(V(j, i + 1), V(j + 1, i + 1), V(j + 1, i), V(j, i), j % 3 === 1 ? c2 : c, P)
      if (beard !== 5) { g.ball(0, 0.03, 0.15, 0.13, c, P, 0.75, 1.15, 1, 10) } }
    if (beard === 4) for (let i = 0; i < 5; i++) lock((i - 2) * 0.06, 0.05, 0.2 - Math.abs(i - 2) * 0.02, (i - 2) * 0.1, 0.3 - Math.abs(i - 2) * 0.05, 0.06, -0.12)
    if (beard === 2) { lock(0, 0.075, 0.235, 0, 0.12, 0.055, -0.1); on(0, 0.066, 0.075, 0.03, hr, 0.014) }
    if (beard === 1 || beard === 2 || beard === 3 || beard === 4) for (const s of [-1, 1]) { const w = beard === 3 ? 0.078 : 0.06; on(s * 0.036, 0.134, w, 0.032, hr, 0.018); if (beard === 3) on(s * 0.088, 0.122, 0.04, 0.026, H2, 0.018) }
    // ── Detalles
    if (extra === 1) for (const s of [-1, 1]) for (const [x, y] of [[0.13, 0.172], [0.165, 0.182], [0.195, 0.165], [0.15, 0.155]]) on(s * x, y, 0.013, 0.013, shade(sk, 0.62), 0.007)
    if (extra === 2) { for (const s of [-1, 1]) { const x = s * 0.105, m = g.m; g.m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(PI / 2, x * 2.2, 0, 'YXZ')).setPosition(x, 0.228, Z(x, 0.228) + 0.02); g.lathe(0, 0, 0, [[0.076, 0], [0.092, 0], [0.092, 0.016], [0.076, 0.016], [0.076, 0]], 18, INK, P); g.m = m; g.beam(v3(s * 0.19, 0.24, 0.235), v3(s * 0.3, 0.25, 0), 0.014, 0.02, INK, P) } g.beam(v3(-0.026, 0.236, 0.3), v3(0.026, 0.236, 0.3), 0.014, 0.018, INK, P) }
    if (extra === 3) { on(0.105, 0.228, 0.125, 0.13, INK, 0.022); const T = (a: number) => v3(S(a) * 0.306, 0.3 + S(a) * -0.03 + C(a) * 0.035, C(a) * 0.29); for (let i = 0; i < 18; i++) { const a = (i / 18) * PI * 2, b = ((i + 1) / 18) * PI * 2; g.beam(T(a), T(b), 0.02, 0.026, INK, P) } }
    if (extra === 4) { on(-0.155, 0.19, 0.016, 0.1, mix(sk, rgb(170, 60, 60), 0.6), 0.008); for (const y of [0.165, 0.19, 0.215]) on(-0.155, y, 0.04, 0.01, mix(sk, rgb(170, 60, 60), 0.5), 0.01) }
    if (extra === 5) { on(-0.17, 0.165, 0.092, 0.036, rgb(240, 206, 160), 0.01); on(-0.17, 0.165, 0.032, 0.036, rgb(252, 236, 210), 0.013) }
    if (extra === 6) for (const s of [-1, 1]) { g.ball(s * 0.325, 0.155, 0.01, 0.026, GOLD, P, 1, 1, 1, 7); g.ball(s * 0.325, 0.118, 0.01, 0.018, ck, P, 1.3, 1, 1, 7) }
    // ── Tocado
    const D = shade(ck, 0.75)
    if (hat === 1) { g.lathe(0, 0.4, -0.02, [[0.325, 0], [0.348, 0.03], [0.345, 0.09], [0.32, 0.1]], 20, D, P); g.lathe(0, 0.49, -0.02, [[0.325, 0], [0.29, 0.09], [0.19, 0.17], [0.08, 0.205], [0, 0.21]], 20, ck, P); g.ball(0, 0.73, -0.02, 0.07, WHITE, P, 1, 1, 1, 9) }
    if (hat === 2) { cup(0.93, 1.72, 2.6, 0.372, 0.004, [ck, shade(ck, 0.92)], 0.31); lock(0, 0.56, -0.2, PI, 0.24, 0.13, -1.0, ck); g.lathe(0, -0.06, -0.02, [[0.25, 0], [0.29, 0.05], [0.24, 0.12]], 16, D, P, false, 1, 0.9) }
    if (hat === 3) { const m = g.m; g.m = new THREE.Matrix4().makeRotationX(-0.12).setPosition(0, 0.455, -0.03); g.lathe(0, 0, 0, [[0.27, -0.01], [0.45, 0.005], [0.465, 0.025], [0.45, 0.035], [0.3, 0.03]], 26, STRAW, P); g.lathe(0, 0.025, 0, [[0.3, 0], [0.295, 0.06]], 22, ck, P); g.lathe(0, 0.085, 0, [[0.292, 0], [0.26, 0.1], [0.17, 0.145], [0, 0.135]], 22, STRAW, P); g.m = m }
    if (hat === 4) { const R = style === 4 || style === 16 ? 0.35 : 0.322; g.lathe(0, 0.39, -0.014, [[R - 0.02, 0], [R, 0.005], [R - 0.012, 0.055], [R - 0.035, 0.06]], 24, ck, P); for (const q of [-0.25, 0.2]) lock(q * 0.12, 0.42, -0.31, PI + q, 0.22, 0.035, -0.35, D) }
    if (hat === 5) { const F: C3[] = [rgb(250, 246, 236), rgb(232, 92, 84), rgb(250, 190, 70), rgb(190, 130, 210)]; for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2, x = S(a) * 0.285, z = C(a) * 0.285 - 0.014; g.ball(x, 0.478, z, 0.042, rgb(74, 118, 58), P, 0.8, 1, 1, 7); if (i % 2 === 0) { const c = F[(i / 2) % 4]; for (let q = 0; q < 5; q++) { const b = (q / 5) * PI * 2; g.ball(S(a) * 0.315 + C(a) * C(b) * 0.032, 0.495 + S(b) * 0.032, C(a) * 0.315 - 0.014 - S(a) * C(b) * 0.032, 0.025, c, P, 1, 1, 1, 6) } g.ball(S(a) * 0.332, 0.495, C(a) * 0.332 - 0.014, 0.018, GOLD, P, 1, 1, 1, 6) } } }
    if (hat === 6) { cup(1.0, 1.4, 1.95, 0.337, 0, [ck, ck], 0.3); g.ball(0, 0.2, -0.335, 0.05, D, P, 0.9, 1.1, 1, 8); for (const s of [-1, 1]) lock(s * 0.03, 0.2, -0.33, PI + s * 0.45, 0.18, 0.05, -0.3, ck); for (let i = 0; i < 12; i++) { const a = i * 2.4, p = 0.35 + (i / 12) * 0.75; g.ball(S(a) * S(p) * 0.33, 0.27 + C(p) * 0.33, C(a) * S(p) * 0.33 - 0.014, 0.018, WHITE, P, 1, 1, 1, 6) } }
  }
  /** Lleva la herramienta en la mano mientras la usa. */
  hold(id: ItemId | null) { if (id === this.held) return; this.held = id; if (this.tool) { this.b.armR.remove(this.tool); this.tool = null } if (id) { const g = new Geo(); itemGeo(id, g, new Geo()); g.k.fill(K.persona); const m = new THREE.Mesh(g.build(), mat()); m.castShadow = true; m.scale.setScalar(0.82); m.rotation.set(1.1, 0.785, 0); m.position.set(0, -0.36, 0.1); this.tool = m; this.b.armR.add(m) } }
  private held: ItemId | null = null; private tool: THREE.Mesh | null = null; private chopT = 0; private sitK = 0
  chop() { this.chopT = 1 }
  gather() { this.act = 1 }
  update(dt: number, anim: Anim, speed: number, lantern: boolean) {
    const b = this.b, S = Math.sin, k = 1 - Math.exp(-dt * 11); this.t += dt
    const mv = anim === 'walk' || anim === 'run'; this.blend += ((mv ? Math.min(1, speed / 1.5) : 0) - this.blend) * k; this.runK += ((anim === 'run' ? 1 : 0) - this.runK) * k; this.air += ((anim === 'air' ? 1 : 0) - this.air) * k
    if (anim === 'gather' && this.act <= 0) this.act = 1; this.act = Math.max(0, this.act - dt * 1.6); this.phase += dt * speed * (2.9 - this.runK * 0.5)
    const p = this.phase, w = this.blend, R = this.runK, a = S(p) * w * (0.62 + R * 0.35), br = S(this.t * 2) * (1 - w), ga = S(Math.PI * Math.min(1, 1 - this.act)) * (this.act > 0 ? 1 : 0), hop = Math.abs(S(p)) * w * (0.045 + R * 0.05)
    b.legL.rotation.x = -a - this.air * 0.5; b.legR.rotation.x = a + this.air * 0.35; for (const n of ['legL', 'legR']) b[n].position.y = 0.42 + hop * 0.6 - ga * 0.08
    b.hip.position.y = 0.4 + hop - ga * 0.12 + br * 0.006; b.hip.rotation.set(R * 0.17 * w + ga * 0.75, S(p) * 0.1 * w, 0); b.hip.scale.set(1, 1 + br * 0.012, 1)
    b.armL.rotation.set(a * 1.05 - ga * 0.8 - this.air * 0.6, 0, 0.16 + this.air * 0.6); b.armR.rotation.set(-a * 1.05 - ga * 1.3 - this.air * 0.6, 0, -0.16 - this.air * 0.6)
    if (anim === 'chop' && this.chopT <= 0) this.chopT = 1; if (this.chopT > 0) { this.chopT = Math.max(0, this.chopT - dt * 2.5); const u = 1 - this.chopT, q = u < 0.45 ? -2.7 * (u / 0.45) : -2.7 + 3.1 * Math.min(1, (u - 0.45) / 0.22) - 0.4 * Math.max(0, (u - 0.67) / 0.33); b.armR.rotation.set(q, 0, -0.1); b.armL.rotation.set(q * 0.8, 0, -0.25); b.hip.rotation.x = u < 0.45 ? -0.2 * (u / 0.45) : 0.35 * (1 - u); b.hip.rotation.y = -0.2 }
    this.sitK += ((anim === 'sit' || anim === 'ride' ? 1 : 0) - this.sitK) * k; if (this.sitK > 0.01) { const q = this.sitK, ride = anim === 'ride'; for (const [n, e] of [['legL', 1], ['legR', -1]] as const) { b[n].rotation.set(-1.35 * q * (ride ? 0.55 : 1), 0, e * q * (ride ? 0.5 : 0.08)); b[n].position.y = 0.42 - 0.1 * q } b.hip.position.y = 0.4 - 0.1 * q + (ride ? Math.abs(S(this.t * 9)) * 0.05 * Math.min(1, speed / 4) : 0); b.armL.rotation.set(-0.5 * q, 0, 0.16); b.armR.rotation.set(-0.5 * q, 0, -0.16) }
    if (anim === 'fish') { b.armR.rotation.set(-1.15 + S(this.t * 2) * 0.04, 0, -0.1); b.armL.rotation.set(-0.95, 0, 0.2) }
    b.head.rotation.set(-0.24 - R * 0.1 * w - ga * 0.25 + br * 0.012, S(this.t * 0.5) * 0.16 * (1 - w), S(p) * 0.03 * w); this.cloakA += ((w * (0.14 + R * 0.36) + this.air * 0.5) - this.cloakA) * k; b.cloak.rotation.x = this.cloakA + S(this.t * 3 + p) * 0.03
    this.lampM.rotation.x = S(p * 0.9) * 0.3 * w; this.lit += ((lantern ? 1 : 0) - this.lit) * k; this.glow = this.lit * 4.2 * (0.95 + S(this.t * 9) * 0.04)
  }
}

/** Los animales: cabra, conejo, perdiz, jabalí y caballo. */
export class Animal {
  readonly root = new THREE.Group(); private legs: THREE.Group[] = []; private head = new THREE.Group(); private p = 0; private g = 0; private tack: THREE.Mesh | null = null
  constructor(readonly kind: BeastKind, i: number) {
    const P = K.persona, add = (f: (g: Geo) => void, to: THREE.Object3D) => { const g = new Geo(); f(g); const m = new THREE.Mesh(g.build(), mat()); m.castShadow = m.receiveShadow = true; to.add(m); return m }
    const leg = (x: number, y: number, z: number, h: number, w: number, c: C3, d: C3) => { const l = new THREE.Group(); l.position.set(x, y, z); add((g) => { g.box(0, -h, 0, w, h + 0.03, w * 1.1, c, P); g.box(0, -y, 0, w * 1.15, 0.09, w * 1.25, d, P) }, l); this.root.add(l); this.legs.push(l) }
    if (kind === 'cabra') {
      const W = i % 3 === 0 ? rgb(150, 104, 78) : i % 3 === 1 ? rgb(244, 236, 220) : rgb(214, 196, 172), D = rgb(86, 62, 60), H = rgb(206, 186, 150)
      add((g) => { g.ball(0, 0.55, 0, 0.27, W, P, 0.92, 0.9, 1.5); g.ball(0, 0.62, -0.34, 0.17, W, P); g.box(0, 0.72, -0.48, 0.07, 0.16, 0.08, W, P, 0, 0, -0.5); if (i % 3 === 1) g.ball(0.1, 0.63, 0.02, 0.2, rgb(190, 140, 104), P, 0.8, 0.9, 1.2) }, this.root)
      for (const [x, z] of [[0.13, 0.27], [-0.13, 0.27], [0.13, -0.27], [-0.13, -0.27]]) leg(x, 0.42, z, 0.34, 0.09, W, D)
      this.head.position.set(0, 0.7, 0.36); add((g) => { g.beam(v3(0, -0.08, -0.08), v3(0, 0.18, 0.08), 0.17, 0.2, W, P); g.ball(0, 0.24, 0.16, 0.14, W, P, 0.95, 0.9, 1.35, 9); g.box(0, 0.13, 0.31, 0.11, 0.1, 0.08, H, P); g.box(0, 0.02, 0.27, 0.05, 0.12, 0.05, W, P); for (const s of [-1, 1]) { g.beam(v3(s * 0.06, 0.34, 0.1), v3(s * 0.11, 0.5, 0), 0.06, 0.06, H, P); g.beam(v3(s * 0.11, 0.49, 0.01), v3(s * 0.14, 0.52, -0.12), 0.045, 0.045, H, P); g.box(s * 0.17, 0.24, 0.08, 0.12, 0.05, 0.07, W, P); g.box(s * 0.105, 0.24, 0.24, 0.03, 0.05, 0.04, INK, P) } }, this.head)
    } else if (kind === 'conejo') {
      const W = [rgb(176, 136, 104), rgb(238, 230, 220), rgb(140, 112, 98)][i % 3]
      add((g) => { g.ball(0, 0.19, -0.04, 0.17, W, P, 0.95, 0.95, 1.25, 9); g.ball(0, 0.2, -0.25, 0.075, WHITE, P, 1, 1, 1, 7); for (const s of [-1, 1]) g.ball(s * 0.1, 0.07, -0.08, 0.08, W, P, 0.7, 0.7, 1.5, 7) }, this.root)
      for (const x of [0.06, -0.06]) leg(x, 0.13, 0.13, 0.1, 0.06, W, shade(W, 0.8))
      this.head.position.set(0, 0.28, 0.16); add((g) => { g.ball(0, 0.03, 0.03, 0.12, W, P, 0.92, 0.95, 1.05, 9); for (const s of [-1, 1]) { g.beam(v3(s * 0.05, 0.1, 0), v3(s * 0.08, 0.36, -0.06), 0.065, 0.045, W, P); g.box(s * 0.085, 0.04, 0.105, 0.03, 0.045, 0.03, INK, P) } g.box(0, 0, 0.145, 0.035, 0.03, 0.03, rgb(226, 146, 142), P) }, this.head)
    } else if (kind === 'perdiz') {
      const W = rgb(172, 122, 84), D = rgb(112, 76, 62)
      add((g) => { g.ball(0, 0.24, 0, 0.17, W, P, 0.95, 0.92, 1.2, 9); g.ball(0, 0.21, 0.07, 0.14, rgb(226, 196, 156), P, 0.9, 0.9, 1, 8); g.beam(v3(0, 0.26, -0.14), v3(0, 0.32, -0.32), 0.15, 0.05, D, P); for (const s of [-1, 1]) g.ball(s * 0.14, 0.25, -0.03, 0.11, D, P, 0.4, 0.8, 1.3, 7) }, this.root)
      for (const x of [0.06, -0.06]) leg(x, 0.13, 0, 0.12, 0.035, rgb(222, 140, 70), rgb(222, 140, 70))
      this.head.position.set(0, 0.38, 0.1); add((g) => { g.ball(0, 0.06, 0.02, 0.085, D, P, 1, 1, 1, 8); g.box(0, 0.04, 0.11, 0.04, 0.035, 0.07, rgb(230, 150, 60), P); g.beam(v3(0, 0.12, 0), v3(0, 0.22, -0.07), 0.03, 0.03, RED, P); for (const s of [-1, 1]) g.box(s * 0.06, 0.065, 0.065, 0.025, 0.03, 0.025, INK, P) }, this.head)
    } else if (kind === 'jabali') {
      const W = i % 2 ? rgb(104, 74, 64) : rgb(84, 66, 66), D = rgb(56, 40, 44)
      add((g) => { g.ball(0, 0.52, -0.02, 0.34, W, P, 0.92, 0.92, 1.35, 11); g.ball(0, 0.6, 0.2, 0.28, shade(W, 0.86), P, 0.92, 0.95, 1, 10); for (let q = 0; q < 6; q++) g.box(0, 0.78 - q * 0.02, 0.28 - q * 0.12, 0.08, 0.14, 0.1, D, P, 0, 0, -0.4); g.beam(v3(0, 0.6, -0.44), v3(0.05, 0.42, -0.54), 0.04, 0.04, D, P) }, this.root)
      for (const [x, z] of [[0.17, 0.24], [-0.17, 0.24], [0.17, -0.26], [-0.17, -0.26]]) leg(x, 0.34, z, 0.28, 0.12, W, D)
      this.head.position.set(0, 0.55, 0.42); add((g) => { g.ball(0, 0, 0.06, 0.2, W, P, 0.9, 0.95, 1.2, 9); g.box(0, -0.12, 0.28, 0.17, 0.16, 0.18, rgb(178, 122, 112), P, 0, 0.02); for (const s of [-1, 1]) { g.beam(v3(s * 0.09, -0.08, 0.3), v3(s * 0.15, 0.04, 0.36), 0.04, 0.04, WHITE, P); g.beam(v3(s * 0.11, 0.12, 0), v3(s * 0.19, 0.27, -0.03), 0.1, 0.05, D, P); g.box(s * 0.12, 0.05, 0.22, 0.03, 0.04, 0.03, INK, P); g.box(s * 0.04, -0.07, 0.375, 0.03, 0.03, 0.01, INK, P) } }, this.head)
    } else {
      const W = [rgb(156, 98, 66), rgb(232, 222, 206), rgb(96, 70, 66), rgb(200, 150, 100)][i % 4], M = i % 4 === 1 ? rgb(176, 160, 150) : rgb(66, 44, 44), D = rgb(66, 50, 52)
      add((g) => { g.ball(0, 1, 0, 0.36, W, P, 0.86, 0.92, 1.75, 12); g.ball(0, 1.02, -0.44, 0.31, W, P, 0.95, 0.95, 1, 10); g.ball(0, 1.02, 0.44, 0.29, W, P, 0.92, 1, 1, 10); g.beam(v3(0, 1.16, -0.72), v3(0, 0.5, -0.9), 0.15, 0.13, M, P) }, this.root)
      for (const [x, z] of [[0.17, 0.46], [-0.17, 0.46], [0.17, -0.46], [-0.17, -0.46]]) leg(x, 0.78, z, 0.72, 0.13, W, D)
      this.head.position.set(0, 1.16, 0.56); add((g) => { g.beam(v3(0, -0.14, -0.1), v3(0, 0.52, 0.26), 0.25, 0.34, W, P); g.ball(0, 0.58, 0.34, 0.17, W, P, 0.9, 0.95, 1.1, 9); g.beam(v3(0, 0.56, 0.36), v3(0, 0.38, 0.66), 0.19, 0.2, W, P); g.box(0, 0.28, 0.66, 0.17, 0.13, 0.1, shade(W, 0.72), P); for (let q = 0; q < 6; q++) g.box(0, 0.6 - q * 0.115, 0.1 - q * 0.062, 0.07, 0.17, 0.13, M, P, 0, 0, 0.3); g.box(0, 0.66, 0.4, 0.09, 0.12, 0.09, M, P); for (const s of [-1, 1]) { g.beam(v3(s * 0.08, 0.7, 0.26), v3(s * 0.1, 0.86, 0.24), 0.07, 0.05, W, P); g.box(s * 0.145, 0.55, 0.42, 0.03, 0.055, 0.05, INK, P) } }, this.head)
      this.tack = add((g) => { g.box(0, 1.27, 0.02, 0.5, 0.07, 0.64, RED, P, 0, 0.02); g.box(0, 1.33, 0, 0.36, 0.08, 0.5, rgb(120, 74, 54), P, 0, 0.03); g.lathe(0, 0.62, 0.02, [[0.32, 0], [0.33, 0.7]], 10, rgb(120, 74, 54), P, false, 1, 0.2) }, this.root); this.tack.visible = false
    }
    this.root.add(this.head)
  }
  tame(on: boolean) { if (this.tack) this.tack.visible = on }
  update(dt: number, speed: number, graze: boolean) {
    const big = this.kind === 'caballo', hop = this.kind === 'conejo'; this.p += dt * speed * (big ? 2 : hop ? 5 : 4.5); const a = Math.min(big ? 0.75 : 0.7, speed * (big ? 0.16 : 0.4))
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.p + (i === 1 || i === 2 ? Math.PI : 0)) * a }); this.g += ((graze ? 1 : 0) - this.g) * Math.min(1, dt * 3)
    this.head.rotation.x = this.g * ((big ? 1.35 : hop || this.kind === 'perdiz' ? 0.6 : 1.15) + Math.sin(this.p + performance.now() / 260) * 0.05) + (big ? Math.sin(this.p * 2) * a * 0.12 : 0)
    this.root.children[0].position.y = hop ? 0 : Math.abs(Math.sin(this.p)) * a * 0.06; this.bob = hop ? Math.abs(Math.sin(this.p * 0.6)) * Math.min(0.28, speed * 0.09) : 0
  }
  /** Saltito de los conejos. */
  bob = 0
}
