import * as THREE from 'three'
import { centerOf } from '../shared/builds'
import { costOf, OBRAS, PIECE, RECIPES, type Cost, type PieceId } from '../shared/craft'
import { SOLAR } from '../shared/decor'
import { ITEMS, type ItemId } from '../shared/items'
import { clamp, damp, smooth } from '../shared/math'
import { MAX_LEVEL, passed, TRIAL, xpFor } from '../shared/level'
import { route, travel } from '../shared/movement'
import { LAND } from '../shared/land'
import { mouthOf } from '../shared/wild'
import type { Look, WorldInfo } from '../shared/protocol'
import { PICKABLE } from '../shared/scatter'
import { ANSWER, CHAPTERS, ECHOES, FAVORS, FINAL, prologue, STEPS, stepIndex, type Echo, type Need, type Shot, type State } from '../shared/story'
import { PLACES, regionOf, type Terrain } from '../shared/terrain'
import { Body } from './entities/Body'
import type { Game } from './Game'
import { U } from './render/paint'
import { get, persist, recall, set, toast } from './store'

export interface Mark { p: THREE.Vector3; title: string; short: string }
type P2 = [number, number]
/** Lo que falta por hacer ahora mismo, en forma de lista de materiales. */
export interface Plan { needs: Need[]; missing: { id: ItemId; n: number }[]; go: P2 | null; tip: string | null }

const VERA: Look = { skin: 1, hair: 5, hairStyle: 3, cloak: 0, tunic: 4, beard: false, build: 0, sex: 1, face: 0 }, NAHIA: Look = { skin: 3, hair: 0, hairStyle: 1, cloak: 1, tunic: 0, beard: false, build: 0.5, sex: 1, face: 0 }

/** Guion en marcha: planos de cine, ecos, voz de la Brasa y guía. */
export class Story {
  readonly group = new THREE.Group()
  private cine: { shots: Shot[]; i: number; t: number; wait: number; cut: boolean; /** Escena (los planos `more` no cuentan) y su tiempo. */ sc: number; st: number; end: () => void; cue?: (i: number, t: number, dt: number) => void } | null = null
  private queue: { who: string; text: string }[] = []; private subT = 0; private gap = 0
  private ember: THREE.Points; private trail: THREE.Vector3[] = Array.from({ length: 16 }, () => new THREE.Vector3(0, -99, 0))
  private dots: THREE.Points
  readonly at = new THREE.Vector3(0, -99, 0)
  private born = 0
  senseT = 0; private senseC = 0; marks: Mark[] = []
  private ghosts: Body[] = []; private ghostK = { value: 0 }; private cast: Body[] = []
  private tips = new Set<string>(recall<string[]>('consejos', []))
  private planT = 0; plan: Plan = { needs: [], missing: [], go: null, tip: null }; private path: P2[] = []

  constructor(private g: Game) {
    const G = new THREE.BufferGeometry(), n = this.trail.length
    G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); G.setAttribute('aK', new THREE.BufferAttribute(Float32Array.from({ length: n }, (_, i) => i / n), 1))
    this.ember = new THREE.Points(G, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uPx: { value: 800 }, uB: { value: 0 } },
      vertexShader: 'attribute float aK; uniform float uTime,uPx,uB; out float vK; void main(){ vK=aK; vec3 q=position+vec3(sin(uTime*5.+aK*31.),sin(uTime*4.+aK*17.),cos(uTime*6.+aK*23.))*aK*.09; vec4 m=viewMatrix*vec4(q,1.); m.z+=.6; gl_Position=projectionMatrix*m; gl_PointSize=aK<.01?uPx*uB*1.9:max(2.,uPx*.09*(1.-aK)); }',
      fragmentShader: 'layout(location=0) out highp vec4 o0; layout(location=1) out highp vec4 o1; uniform float uTime,uB; in float vK; void main(){ o1=vec4(0.); float d=length(gl_PointCoord-.5)*2.; if(vK>.01){ o0=vec4(vec3(1.2,.5,.12)*(1.-vK)*uB,1.); return; } float a=max(0.,1.-d); float fl=.9+.1*sin(uTime*9.); vec3 c=vec3(1.1,.42,.08)*floor(a*a*6.)/6.*.55; if(d<.2) c+=vec3(1.4,.9,.35); if(d<.1) c+=vec3(.6,.8,.6); o0=vec4(c*uB*fl,1.); }',
    })); this.ember.frustumCulled = false; this.ember.renderOrder = 7; this.group.add(this.ember)
    const D = new THREE.BufferGeometry(); D.setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 3).fill(-99), 3)); D.setAttribute('aK', new THREE.BufferAttribute(Float32Array.from({ length: 14 }, (_, i) => i), 1))
    this.dots = new THREE.Points(D, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uPx: { value: 24 } }, vertexShader: 'attribute float aK; uniform float uTime,uPx; out float a; void main(){ a=.35+.65*pow(max(0.,sin(aK*.55-uTime*4.)),3.); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); gl_PointSize=uPx*(.17+.06*a); }', fragmentShader: 'layout(location=0) out highp vec4 o0; layout(location=1) out highp vec4 o1; in float a; void main(){ vec2 p=abs(gl_PointCoord-.5)*2.; if(p.x+p.y*1.7>1.) discard; o0=vec4(1.,.66,.16,a); o1=vec4(0.); }' })); this.dots.frustumCulled = false; this.dots.renderOrder = 5; this.group.add(this.dots)
  }

  get bodies() { return this.cast }
  get active() { return !!this.cine }
  get hour() { const s = this.cine?.shots[this.cine.i]; return s && s.hour >= 0 ? s.hour : -1 }
  get step() { return this.g.world?.step ?? 0 }
  /** Brasa sale del farol nada más llegar. */
  get awake() { return !!this.g.world && !this.cine && get().panel !== 'carta' }
  private get T(): Terrain { return this.g.view.terrain }
  private state(): State { const w = this.g.world!; return { inv: get().inv, b: this.g.builds, obras: w.obras, chest: w.chest, faro: w.faro, hour: this.g.hour } }

  // ───────── Sucesos ─────────
  begin(fresh: boolean) { this.reset(); this.at.set(0, -99, 0); this.born = this.awake ? 1 : 0; if (fresh) this.prologue(); else this.chapter() }
  /** Cinco escenas: el bosque que cuentan, las dos amigas, la noche que se pierden, la vuelta y tú despertando. */
  private prologue() {
    const T = this.T, near = Array.from({ length: 30 }, (_, i) => T.landAt(1 + (i % 6), (i / 6) | 0)).filter((l) => l.k === LAND.setas).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0] ?? { x: 300, z: 300 }, W: [number, number, number] = [near.x, Math.max(2, T.height(near.x, near.z)), near.z]
    const mk = (l: Look) => { const b = new Body(l); this.group.add(b.root); this.cast.push(b); return b }, v = mk(VERA), n = mk(NAHIA), put = (b: Body, x: number, z: number, yaw: number) => { b.root.visible = true; b.root.position.set(x, Math.max(T.height(x, z), 0), z); b.root.rotation.y = yaw }
    this.play(prologue(W), () => { this.clear(); this.g.body.root.rotation.x = 0; this.g.body.root.visible = true; this.g.panel('carta'); this.say(0) }, (i, t, dt) => {
      const me = this.g.body.root; me.visible = i === 4; v.root.visible = n.root.visible = false; for (const c of this.fire) c.visible = i === 1
      if (i === 1) { put(v, 53, 28.8, 2.2); put(n, 55.2, 28.9, -2.0); v.update(dt, t % 1.6 < 1 ? 'gather' : 'idle', 0, false); n.update(dt, t > 3.3 ? 'chop' : 'idle', 0, false) }
      if (i === 2) { const u = Math.min(1, t / 4.4); put(v, 118.7 + u * 2.2, 88.6 + u * 6.6, 0.32); put(n, 117.3 - u * 7.6, 87.6 - u * 3.4, -1.99); v.update(dt, 'run', 2.6, true); n.update(dt, 'run', 2.6, true) }
      if (i === 3) { const u = Math.min(1, t / 6); put(v, 143.4 + u * 7.2, 98, 1.57); v.root.position.y = Math.max(...[-0.4, 0, 0.4].map((q) => T.height(v.root.position.x + q, 98))); v.update(dt, 'walk', 1.2, true) }
      if (i === 4) { me.position.copy(this.g.pos); me.rotation.x = 0; me.rotation.y = this.g.yaw + Math.sin(t * 1.7) * 0.6 }
    }); this.g.sound.scene('noche')
  }
  private fire: THREE.Object3D[] = []
  private say(i: number) { const s = STEPS[i]; this.queue.push(...((this.g.world?.duo && s.duo) || s.say).map((text) => ({ who: 'Brasa', text }))) }
  reset() { this.g.voice?.stop(); this.cine = this.due = null; this.queue = []; this.subT = this.senseT = 0; this.marks = []; this.path = []; this.clear(); U.uSense.value.set(0, 0, 0, 0); set({ cine: null, sub: null }) }
  chapter() { const c = CHAPTERS[STEPS[this.step].ch]; toast({ kind: 'place', text: c.title, sub: `${c.n}. ${c.sum}` }, 5600) }

  advanced(from: number, to: number) {
    if (to <= from) return
    const id = STEPS[to].id, say = () => { this.say(to); if (STEPS[to].ch !== STEPS[from].ch) this.chapter() }
    this.planT = 0; this.g.sound.discover(); toast({ kind: 'done', text: STEPS[from].goal }, 3600)
    if (id === 'puente' || id === 'libre') return
    const e = ECHOES.find((q) => stepIndex(q.step) > from && stepIndex(q.step) <= to); if (e) this.due = { e, say, t: 1.3 }; else say()
  }
  /** El faro prende y alguien contesta. */
  lit() { this.play(ANSWER, () => { this.chapter(); this.say(stepIndex('puente')) }) }
  finale() {
    const T = this.T, I = PLACES.isla, mk = (l: Look) => { const b = new Body(l); this.group.add(b.root); this.cast.push(b); return b }, old = { hair: 4, hairStyle: 2 }, n1 = mk({ ...NAHIA, ...old, hairStyle: 1 }), v1 = mk({ ...VERA, ...old })
    const place = (b: Body, x: number, z: number, yaw: number) => { b.root.position.set(x, T.height(x, z), z); b.root.rotation.y = yaw }
    n1.root.visible = v1.root.visible = false
    this.play(FINAL, () => { this.clear(); this.chapter(); this.g.sound.scene(null) }, (i, t, dt) => {
      const me = this.g.body.root; n1.root.visible = v1.root.visible = i > 0
      if (i === 0) { me.position.set(I.x + 3.5, T.height(I.x + 3.5, I.z + 2.6), I.z + 2.6); me.rotation.y = -2.2 }
      // Vera sale de entre los árboles, siguiendo la luz
      if (i === 1) { const x = 82 - Math.min(1, t / 9.5) * 17.5; place(v1, x, 61.6, -1.57); v1.update(dt, 'walk', 1.7, true); place(n1, 57.6, 61.4, 1.5); n1.update(0, 'idle', 0, true); me.position.set(56.6, T.height(56.6, 59.2), 59.2); me.rotation.y = 1.4 }
      if (i === 2) { place(v1, 59.1, 61.6, -1.5); place(n1, 58, 61.5, 1.6); me.position.set(56.8, T.height(56.8, 59.2), 59.2); me.rotation.y = 1.3 }
      if (i === 3) { place(v1, 53.4, 29.3, 2.9); place(n1, 54.4, 29.5, -2.9); me.position.set(55.6, 6, 30.2); me.rotation.y = -2.5 }
      n1.update(dt, 'idle', 0, false); if (i !== 1) v1.update(dt, 'idle', 0, i === 2)
    }); this.g.sound.scene('final')
  }

  // ───────── Ecos ─────────
  /** Un eco espera a que termines lo que tienes entre manos: nunca corta una construcción ni un menú. */
  private due: { e: Echo; say: () => void; t: number } | null = null
  /** Dos siluetas de luz repiten lo que hicieron aquí. */
  echo(e: Echo, end: () => void) {
    this.clear(); const T = this.T, C = PLACES.camp, S = SOLAR, f = this.g.builds.near(['hoguera'], this.g.pos.x, this.g.pos.z, 99), [fx, fz] = f ? centerOf(f) : [48, 62]
    const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uG: this.ghostK, uTime: U.uTime }, vertexShader: 'out vec3 n; out float y; void main(){ n=normalize(normalMatrix*normal); vec4 w=modelMatrix*vec4(position,1.); y=w.y; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'layout(location=0) out highp vec4 o0; layout(location=1) out highp vec4 o1; in vec3 n; in float y; uniform float uG,uTime; void main(){ float f=1.-abs(n.z); o0=vec4(vec3(1.25,.66,.2)*(.2+f*.7)*uG*(.78+.22*step(.0,sin(y*26.+uTime*3.))),1.); o1=vec4(0.); }' })
    const [a, b] = [VERA, NAHIA].map((l) => { const q = new Body(l, false, mat); this.group.add(q.root); this.ghosts.push(q); return q }); this.ghostK.value = 0
    const put = (q: Body, x: number, z: number, yaw: number) => { q.root.position.set(x, T.height(x, z), z); q.root.rotation.y = yaw }
    let y = 0; const c: P2 = e.pose === 'sentadas' ? [fx, fz] : e.pose === 'baile' ? [C.x, C.z + 2.4] : e.pose === 'cuerda' ? [S.x0 + 3, S.z1 + 0.4] : e.pose === 'orillas' ? [20, 16] : [61, 64], wide = e.pose === 'orillas' ? 17 : 8.5
    y = Math.max(2, T.height(c[0], c[1])); if (e.pose === 'restos') { c[0] = PLACES.restos.x + 0.8; c[1] = PLACES.restos.z + 0.8 } if (e.pose === 'cima') { c[0] = PLACES.cima.x; c[1] = PLACES.cima.z } if (e.pose === 'restos' || e.pose === 'cima') y = T.height(c[0], c[1])
    const shot = (text: string, i: number): Shot => ({ at: [c[0], y + 1, c[1]], to: [c[0] + (i ? 0.6 : -0.4), y + 1, c[1] + 0.3], z0: wide + 1.5 - i, z1: wide - i, hour: e.pose === 'baile' || e.pose === 'cuerda' ? 17.6 : 20.7, s: 3.4 + text.length * 0.058, text })
    this.play(e.text.map(shot), () => { this.clear(); end() }, (_i, _t, dt) => {
      const t = U.uTime.value
      if (e.pose === 'sentadas') { put(a, fx - 0.95, fz + 0.25, 1.7); put(b, fx + 0.35, fz + 0.95, 3.4); for (const q of [a, b]) q.root.position.y -= 0.24 }
      if (e.pose === 'baile') { put(a, c[0] + Math.sin(t * 1.7) * 0.62, c[1] + Math.cos(t * 1.7) * 0.62, t * 1.7 + Math.PI); put(b, c[0] - Math.sin(t * 1.7) * 0.62, c[1] - Math.cos(t * 1.7) * 0.62, t * 1.7) }
      if (e.pose === 'cuerda') { put(a, S.x0 + 0.5, S.z1 + 0.6, 1.4); put(b, S.x1 - 0.4, S.z1 + 0.6, -1.4) }
      if (e.pose === 'orillas') { put(b, 16.6, 16, 1.57); put(a, 23.6, 16, -1.57) }
      if (e.pose === 'restos') { put(a, c[0] + 1.2, c[1] + 0.9, 3.6); a.root.position.y -= 0.2; b.root.position.y = -99 }
      if (e.pose === 'cima') { put(a, c[0], c[1], 0.6); b.root.position.y = -99 }
      if (e.pose === 'sola') { put(a, 61, 64, 0.5); b.root.position.y = -99 }
      const me = this.g.body.root; me.visible = [a, b].every((q) => Math.hypot(q.root.position.x - me.position.x, q.root.position.z - me.position.z) > 1.3)
      for (const [i, q] of [a, b].entries()) q.update(dt, e.pose === 'baile' ? 'walk' : e.pose === 'cuerda' && i ? 'gather' : 'idle', e.pose === 'baile' ? 1.6 : 0, false)
    }); this.g.sound.scene('noche')
  }
  replay(e: Echo) { this.g.panel(null); this.echo(e, () => this.g.panel('historia')) }
  private clear() { for (const b of [...this.ghosts, ...this.cast]) this.group.remove(b.root); this.ghosts = []; this.cast = []; this.g.sound?.scene(null) }

  // ───────── Cine ─────────
  private play(shots: Shot[], end: () => void, cue?: (i: number, t: number, dt: number) => void) { this.cine = { shots, i: 0, t: 0, wait: 0, cut: true, sc: 0, st: 0, end, cue }; this.g.stopBuild(); this.g.input.keys.clear(); this.queue = []; if (get().panel) this.g.panel(null); set({ cine: { text: '', black: true }, sub: null, prompt: null }) }
  skip() { const c = this.cine; if (!c) return; this.g.voice.stop(); this.cine = null; this.g.body.root.visible = true; set({ cine: null }); this.g.snapCam(); c.end() }
  camera(dt: number) {
    const c = this.cine!, s = c.shots[c.i], u = clamp(c.t / s.s, 0, 1), k = 1 - (1 - u) ** 1.9, m = (i: number) => s.at[i] + (s.to[i] - s.at[i]) * k // Arranca con brío y se asienta
    this.g.frame(new THREE.Vector3(m(0), m(1), m(2)), s.z0 + (s.z1 - s.z0) * k, Math.max(s.z0, s.z1)); c.cue?.(c.sc, c.st, dt); this.ghostK.value += (1 - this.ghostK.value) * damp(1.4, dt)
    if (c.cut) { c.wait += dt; if (c.wait > 0.3) { c.cut = false; c.t = 0; set({ cine: { text: s.text, black: false } }); this.g.voice.say(s.text) } return }
    c.t += dt; c.st += dt; const next = c.shots[c.i + 1], last = !next?.more
    // La frase siempre termina: si la voz va más lenta, espera el último plano de la escena
    if (last && this.g.voice.busy && c.t < s.s + 7 && c.t > s.s - 0.35) c.t = s.s - 0.35
    if (last && c.t > s.s - 0.3 && !get().cine?.black) set({ cine: { text: '', black: true } })
    if (c.t < s.s) return
    if (!next) return this.skip()
    c.i++; c.t = 0; if (last) { c.sc++; c.st = 0; c.cut = true; c.wait = 0 }
  }
  speak(who: string, text: string) { this.subT = 2 + text.length * 0.055; set({ sub: { who, text } }); this.g.sound.voice(text.length) }

  // ───────── Guía ─────────
  /** De qué sale cada cosa y dónde está lo más cercano. */
  private source(id: ItemId): { go: P2 | null; tip: string } {
    const g = this.g, p = g.pos, y0 = p.y, inv = get().inv, has = (i: ItemId) => inv.reduce((s, k) => s + (k.id === i ? k.n : 0), 0)
    const R0 = regionOf(p.x, p.z), near = (L0: Iterable<{ x: number; z: number; y: number }>) => { const all = [...L0], L = all.filter((q) => regionOf(q.x, q.z) === R0); if (!L.length && all.length) return [all[0].x, all[0].z] as P2; let b: P2 | null = null, bd = 1e9; const c: { d: number; q: P2 }[] = []; for (const q of L) c.push({ d: Math.hypot(q.x - p.x, q.z - p.z) + Math.abs(q.y - y0) * 5, q: [q.x, q.z] }); c.sort((a, b) => a.d - b.d); for (const k of c.slice(0, 7)) if (k.d < bd && route(this.T, g.view.solids, [p.x, p.z], k.q).length) { b = k.q; bd = k.d; break } return b }
    if (PICKABLE.has(id as never)) return { go: near(this.lying(id, 34) ?? this.lying(id, 110) ?? []), tip: ITEMS[id].from }
    if (id === 'madera' || id === 'resina') { if (!has('hacha')) return { go: null, tip: 'Fabrica un hacha (Tab, Fabricar).' }; return { go: near(g.view.city.standing('olmo')), tip: 'Tala un árbol: ponte al lado y pulsa E.' } }
    if (id === 'hierro') { const v = near(g.view.city.standing('veta')); return { go: v, tip: ITEMS[id].from } }
    if (id === 'cristal') return !has('pico') ? { go: null, tip: 'Hace falta un pico. Se hace en la mesa de trabajo.' } : { go: near(g.view.city.standing('cristal')), tip: 'En lo alto de la Cumbre Blanca, con el pico.' }
    if (id === 'cuero' || id === 'carne') {
      if (!has('lanza')) return { ...this.make('lanza'), tip: 'Fabrica una lanza en la mesa de trabajo.' }
      const L = [...g.prey()].filter((q) => id === 'carne' || q.kind !== 'perdiz').map((q) => q.p); return { go: near(L) ?? (R0 === 1 ? [30, 830] : [86, 68]), tip: L.length ? 'Acércate despacio y pulsa E.' : id === 'cuero' ? 'Conejos y jabalíes. En el Bosque Hondo hay muchos.' : 'Hay conejos por la hierba.' }
    }
    if (id === 'lanza' || id === 'abrigo' || id === 'pico') return this.make(id)
    if (id === 'tablon' || id === 'tela') { const raw: ItemId = id === 'tablon' ? 'madera' : 'fibra', m = g.builds.near(['mesa'], p.x, p.z, 999); if (has(raw) < (id === 'tablon' ? 1 : 3)) return this.source(raw); const far = m && Math.hypot(m.x - p.x, m.z - p.z) > 26, bench = far && !this.lack(PIECE.mesa.cost).length; return bench ? { go: null, tip: 'La mesa de trabajo queda lejos. Pon otra aquí (B, Campamento).' } : m ? { go: centerOf(m), tip: `Haz ${id === 'tablon' ? 'tablones' : 'tela'} en la mesa de trabajo.` } : { go: null, tip: 'Construye una mesa de trabajo (B).' } }
    return { go: null, tip: ITEMS[id].from }
  }
  /** Para fabricar algo: primero los materiales y luego la mesa. */
  private make(id: ItemId): { go: P2 | null; tip: string } { const p = this.g.pos, L = this.lack(RECIPES.find((q) => q.id === id)!.cost); if (L.length) return this.source(L[0].id); const m = this.g.builds.near(['mesa'], p.x, p.z, 999); return m && regionOf(m.x, m.z) === regionOf(p.x, p.z) && Math.hypot(m.x - p.x, m.z - p.z) < 60 ? { go: centerOf(m), tip: `Fabrica: ${ITEMS[id].name.toLowerCase()}, en la mesa de trabajo.` } : { go: null, tip: 'La mesa queda lejos. Pon otra aquí (B, Campamento).' } }
  private lying(id: ItemId, r: number) { const g = this.g, L = g.view.scatter.near(g.pos.x, g.pos.z, r).filter((q) => q.kind === id && !g.view.taken.has(q.id)); return L.length ? L : null }
  private lack(c: Cost, times = 1) { const inv = get().inv; return costOf(c).map(([id, n]) => ({ id, n: n * times - inv.reduce((s, k) => s + (k.id === id ? k.n : 0), 0) })).filter((q) => q.n > 0) }
  private think(): Plan {
    const q = this.aimAt(), p = this.g.pos, c = this.T.caveAt(p.x, p.z), vera = STEPS[this.step].id === 'cueva'
    if (!c) return q.go && regionOf(q.go[0], q.go[1]) === 2 ? { ...q, go: null } : q
    if (vera && c.i === -2 && c.j === 0) return { ...q, go: c.chest, tip: this.g.lit ? 'El cofre está al fondo.' : 'No se ve nada. Enciende el farol con F.' }
    return q.go && regionOf(q.go[0], q.go[1]) !== 2 ? { ...q, go: c.entry, tip: 'Eso está fuera. La salida es la escalera.' } : q
  }
  /** Salto de sitio: el camino de antes ya no vale. */
  jump() { this.path = []; this.goal0 = null; this.planT = 0; this.at.set(this.g.pos.x - 0.5, this.g.pos.y + 1.5, this.g.pos.z + 0.5); for (const v of this.trail) v.copy(this.at) }
  private aimAt(): Plan {
    const w = this.g.world!, s = STEPS[w.step], st = this.state(), needs = s.need?.(st) ?? [], first = needs.find((q) => q.have < q.n)
    if (s.id === 'libre') { const f = this.favor(); if (!f) return { needs: [], missing: [], go: null, tip: null }; const o = OBRAS.find((q) => q.x === f.at?.[0]), st1 = f.need(st)[0], pc = !o && st1.icon && st1.icon in PIECE ? PIECE[st1.icon as PieceId] : null, m = o ? this.lack(o.cost) : pc ? this.lack(pc.cost, Math.max(1, st1.n - st1.have)) : []; const src = m[0] && this.source(m[0].id); return { needs: f.need(st), missing: m, go: src ? src.go : f.at ?? null, tip: src?.tip ?? (pc ? `Ya tienes el material. Pulsa B y elige ${pc.name.toLowerCase()}.` : null) } }
    // Si el paso pide una pieza, hay que tener con qué hacerla
    const piece = first?.icon && first.icon in PIECE ? (first.icon as PieceId) : null, tool = s.id === 'hacha' || s.id === 'abrigo' ? RECIPES.find((q) => q.id === s.id)! : s.id === 'cazar' && first?.icon === 'lanza' ? RECIPES.find((q) => q.id === 'lanza')! : null
    const missing = piece ? this.lack(PIECE[piece].cost) : tool ? this.lack(tool.cost) : first && (first.icon! in ITEMS) ? [{ id: first.icon as ItemId, n: first.n - first.have }] : []
    // Lejos de casa, con la obra al otro lado: primero, volver
    if (Array.isArray(s.at) && regionOf(s.at[0], s.at[1]) !== regionOf(this.g.pos.x, this.g.pos.z) && missing[0]?.id !== 'cristal') return { needs, missing: [], go: s.at, tip: null }
    if (missing.length && s.id !== 'cuadro') { const q = this.source(missing[0].id); return { needs, missing: piece || tool ? missing : [], go: q.go, tip: q.tip } }
    if (tool && tool.at === 'mesa') return { needs, missing: [], ...this.make(tool.id) }
    if (s.id === 'cocinar') { const f = this.g.builds.near(['hoguera', 'chimenea', 'horno', 'cocina'], this.g.pos.x, this.g.pos.z, 999), cooked = get().inv.find((k) => (ITEMS[k.id].food ?? 0) > 0.4); if (cooked) return { needs, missing: [], go: null, tip: `Abre la mochila (Tab) y cómete: ${ITEMS[cooked.id].name.toLowerCase()}.` }; const raw = st.inv.some((k) => k.id === 'carne' || k.id === 'pescado'); if (!raw) { const q = this.source('carne'); return { needs, missing: [], go: q.go, tip: q.tip } } return { needs, missing: [], go: f ? centerOf(f) : null, tip: f ? null : 'Haz otra hoguera (B, Campamento).' } }
    const a = s.at; let go: P2 | null = null; if (Array.isArray(a)) go = a; else if (a && a in PIECE) { const b = this.g.builds.near([a as PieceId], this.g.pos.x, this.g.pos.z, 999); if (b) go = centerOf(b) } else if (a) go = this.source(a as ItemId).go
    return { needs, missing: [], go, tip: null }
  }
  /** Encargo que toca: el elegido en el menú o el primero pendiente. */
  pinned: string | null = null
  favor() { const w = this.g.world!, L = FAVORS.filter((f) => !w.favors.includes(f.id) && w.step >= stepIndex(f.from)); return L.find((f) => f.id === this.pinned) ?? L[0] ?? null }
  goal() { return this.plan.go }
  private next(): P2 | null { const q = this.plan.go; if (!q) return null; if (!this.path.length) return q; return this.path[Math.min(this.path.length - 1, this.where() + 5)] }
  private part = false; private goal0: P2 | null = null; private rev0 = -1
  /** Cuánto te has apartado del camino. */
  private off() { const p = this.g.pos, c = this.path[this.where()]; return c ? Math.hypot(c[0] - p.x, c[1] - p.z) : 99 }
  private where() { const p = this.g.pos; let b = 0, bd = 1e9; this.path.forEach((c, i) => { const d = Math.hypot(c[0] - p.x, c[1] - p.z); if (d < bd) { bd = d; b = i } }); return b }
  private once(id: string, text: string) { if (this.tips.has(id) || !this.awake || this.queue.length || this.subT > 0) return; this.tips.add(id); persist('consejos', [...this.tips]); this.queue.push({ who: 'Brasa', text }) }

  sense() {
    if (this.senseT > 1) return
    const g = this.g, p = g.pos, out: (Mark & { d: number })[] = [], add = (title: string, short: string, x: number, y: number, z: number, r: number) => { const d = Math.hypot(x - p.x, z - p.z); if (d < r) out.push({ title, short, p: new THREE.Vector3(x, y, z), d }) }
    for (const q of g.view.scatter.near(p.x, p.z, 11)) if (!g.view.taken.has(q.id)) add(ITEMS[q.kind].name, ITEMS[q.kind].note, q.x, q.y + 0.3, q.z, 11)
    for (const d of g.view.city.standing('olmo')) add('Árbol', 'Con el hacha: madera, ramas y resina.', d.x, d.y + 1.2, d.z, 9); for (const d of g.view.city.standing('veta')) add('Veta de hierro', 'Con el pico: hierro.', d.x, d.y + 0.5, d.z, 11); for (const d of g.view.city.standing('cristal')) add('Cristal', 'Con el pico: cristal claro.', d.x, d.y + 0.8, d.z, 11); for (const d of g.view.city.standing('roca')) add('Roca', 'Con el pico: piedra.', d.x, d.y + 0.4, d.z, 11)
    for (const o of OBRAS) if (!g.world!.obras.includes(o.id)) add(o.name, 'Se puede construir aquí.', o.x, this.T.height(o.x, o.z) + 1, o.z, 16)
    this.marks = out.sort((a, b) => a.d - b.d).slice(0, 26); this.senseT = 9; this.senseC = 0; g.sound.sense()
  }

  update(dt: number, w: WorldInfo | null) {
    const g = this.g, s = get(), p = g.pos, sun = U.uNight.value
    if (this.senseT > 0) { this.senseT = Math.max(0, this.senseT - dt); this.senseC += dt; U.uSense.value.set(p.x, p.z, this.senseC * 9, smooth(0, 0.3, this.senseC) * smooth(0, 1.5, this.senseT)) } else { U.uSense.value.w = 0; if (this.marks.length) this.marks = [] }
    if (w && !this.cine && s.screen === 'game') {
      if (this.due && !s.build && !s.panel && (this.due.t -= dt) <= 0) { const q = this.due; this.due = null; this.echo(q.e, q.say); return }
      if (this.subT > 0) { if ((this.subT -= dt) <= 0) { set({ sub: null }); this.gap = 0.45 } }
      else if ((this.gap -= dt) <= 0 && this.queue.length && (!s.panel || s.panel === 'mapa')) { const t = this.queue.shift()!; this.subT = 1.9 + t.text.length * 0.052; set({ sub: t }); g.sound.voice(t.text.length) }
      if ((this.planT -= dt) <= 0) {
        this.planT = 0.5; this.plan = this.think(); const go = this.plan.go, rev = g.view.solids.rev, on = this.path.length > 1 && go && this.goal0 && Math.hypot(go[0] - this.goal0[0], go[1] - this.goal0[1]) < 0.3 && this.rev0 === rev && this.off() < 2.2 && !(this.part && this.path.length - this.where() < 14)
        if (!on) { this.path = go ? travel(this.T, g.view.solids, [p.x, p.z], go) : []; { const e = this.path.at(-1); this.part = !!e && !!go && Math.hypot(e[0] - go[0], e[1] - go[1]) > 2 } this.goal0 = go; this.rev0 = rev }
        const key = JSON.stringify([this.plan.needs, this.plan.missing, this.plan.tip]); if (key !== this.planKey) { this.planKey = key; set({ plan: { needs: this.plan.needs, missing: this.plan.missing, tip: this.plan.tip } }) }
        if (g.hour > 20.3 && !g.lit && this.step > stepIndex('dormir')) this.once('noche', 'Se nos echa la noche encima. Enciende tu farol con F, o duerme.')
        if (s.food < 0.25) this.once('hambre', 'Te suenan las tripas. Come algo desde la mochila. Asado llena mucho más.')
        if (s.clean < 0.25) this.once('limpieza', 'Llevas moscas. Con cariño: busca agua. Así no cazas ni un caracol.')
        if (s.rest < 0.2) this.once('sueno', 'Se te cierran los ojos. Duerme un rato en la tienda o en la cama.')
        { const l = g.level + 1; if (l > 4 && l <= MAX_LEVEL && s.xp >= xpFor(l) && !passed(l, s.st)) this.once('reto' + l, `Para el nivel ${l} no bastan los puntos. ${TRIAL[l]![2]}.`) }
        if (!this.T.caveAt(p.x, p.z) && this.T.zones(p.x, p.z).some((k) => k.id === 'cueva' && Math.hypot(mouthOf(k)[0] - p.x, mouthOf(k)[1] - p.z) < 14)) this.once('cueva', 'Esa boca negra es una cueva. Dentro hay hierro, cristales y a veces un cofre. Lleva el pico y enciende el farol.')
        if (g.level >= 6) this.once('caballo', 'Ya sabes tratar a un caballo. Lleva bayas y un lazo, y acércate andando.')
        if (g.horse) this.once('silbar', 'Pulsa G y tu caballo viene.')
        if (w.duo && g.mates().some((m) => m.pos.distanceTo(p) < 1.4)) this.once('duo', 'Si os ponéis juntos y pulsas E, chocáis los cinco. Cada día suma experiencia a los dos.')
        if (this.step > stepIndex('taller') && s.inv.some((i) => i.id === 'semilla')) this.once('huerto', 'Semillas. Con tierra de huerto y una regadera tendrías comida todos los días. Pulsa B, pestaña Huerto.')
        if (this.step >= stepIndex('taller') && s.inv.some((i) => i.id === 'seta')) this.once('cocina', 'Con esas setas y la hoguera se cena bien. Acércate al fuego y pulsa E.')
      }
    }
    // Rastro en el suelo hasta el objetivo
    const guide = s.settings.guide, show = !!w && !this.cine && !g.photo.on && s.screen === 'game', A = this.dots.geometry.attributes.position as THREE.BufferAttribute; (this.dots.material as THREE.ShaderMaterial).uniforms.uPx.value = g.unit; this.dots.visible = show && guide === 'completa' && this.path.length > 2
    if (this.dots.visible) { const b = this.where(); for (let i = 0; i < 14; i++) { const j = b + 1 + i * 0.75, a = this.path[Math.floor(j)], c = this.path[Math.min(this.path.length - 1, Math.floor(j) + 1)]; if (!a || !c || j > this.path.length - 1) { A.setXYZ(i, 0, -99, 0); continue } const f = j % 1, x = a[0] + (c[0] - a[0]) * f, z = a[1] + (c[1] - a[1]) * f; A.setXYZ(i, x, Math.max(this.T.height(a[0], a[1]), this.T.height(c[0], c[1])) + 0.12, z) } A.needsUpdate = true }
    // La Brasa vuela: delante si hay adónde ir, junto al hombro si no
    const U1 = (this.ember.material as THREE.ShaderMaterial).uniforms, on = show && this.awake
    this.born += ((on ? 1 : 0) - this.born) * damp(1.4, dt); U1.uB.value = this.born * (0.8 + sun * 0.35); U1.uPx.value = g.unit; this.ember.visible = this.born > 0.02
    if (on) {
      const n = guide !== 'ninguna' ? this.next() : null, to = new THREE.Vector3(p.x - 0.5, p.y + 1.5, p.z + 0.5)
      if (n) { const dx = n[0] - p.x, dz = n[1] - p.z, d = Math.hypot(dx, dz), k = Math.min(d, 4); if (d > 1.1) { to.set(p.x + (dx / d) * k, 0, p.z + (dz / d) * k); to.y = Math.max(this.T.height(to.x, to.z), p.y - 1) + 1.25 } }
      to.y += Math.sin(U.uTime.value * 1.7) * 0.12; to.x += Math.sin(U.uTime.value * 1.1) * 0.16; to.z += Math.cos(U.uTime.value * 0.9) * 0.16
      if (this.at.y < -50 || this.at.distanceTo(to) > 40) this.at.copy(to); this.at.lerp(to, damp(2.3, dt))
      this.trail[0].copy(this.at); for (let i = 1; i < this.trail.length; i++) this.trail[i].lerp(this.trail[i - 1], damp(13, dt))
      const a = this.ember.geometry.attributes.position as THREE.BufferAttribute; this.trail.forEach((v, i) => a.setXYZ(i, v.x, v.y, v.z)); a.needsUpdate = true
    }
  }
  private planKey = ''
  /** Vuelve a pensar qué toca en cuanto cambia algo. */
  fresh() { this.planT = 0 }
  get light() { return this.ember.visible ? this.born * (0.8 + U.uNight.value * 3) : 0 }
}
