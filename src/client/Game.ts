import * as THREE from 'three'
import { Builds, cellsOf, centerOf, type Built } from '../shared/builds'
import { AT, OBRAS, PIECE, type ObraId, type PieceId } from '../shared/craft'
import { gates, pois, SOLAR, solids, unbuilt, type Poi, type Solids, VECINOS } from '../shared/decor'
import { ITEMS, type ItemId } from '../shared/items'
import { CAN, CROP, grown, isWet, REACH_STORE, ripe } from '../shared/farm'
import { clamp, damp, lerp, lerpAngle, smooth } from '../shared/math'
import { groundAt, resolve, travel, RUN, STEP, WALK } from '../shared/movement'
import type { Anim, CreatureState, Look, PlayerState, ServerMsg, V3, WorldInfo } from '../shared/protocol'
import { hashString } from '../shared/rng'
import { PICKABLE } from '../shared/scatter'
import { BACK as ARRIVE, CHARLA, FAVORS, isLate, stepIndex } from '../shared/story'
import { ask } from '../shared/daily'
import { levelOf, unlocked } from '../shared/level'
import { isCave } from '../shared/cave'
import { chests, mouthOf } from '../shared/wild'
import { LAND_INFO, LAND_OWN } from '../shared/land'
import { PLACES, T, Terrain, VOID, zoneByKey, zoneName, zoneOf } from '../shared/terrain'
import { newWorld } from '../sim/GameServer'
import type { SavedWorld } from '../sim/save'
import { Sound } from './audio/Sound'
import { Voice } from './audio/Voice'
import { Animal, Body } from './entities/Body'
import { Input } from './Input'
import { LocalLink, SocketLink, type Link } from './net/Link'
import { glowMat, LOOK, paint, restyle, U } from './render/paint'
import { Post } from './render/Post'
import { loadReal, type Real } from './render/real'
import { atlas } from './render/sprites'
import { Thumbs } from './render/Thumbs'
import { Pad } from './Pad'
import { get, persist, recall, say, set, toast, token, type Panel, type Quality, type Style } from './store'
import { Story } from './Story'
import { City } from './world/City'
import { Construct } from './world/Construct'
import { BACK, Geo, PITCH, rgb, RIGHT, turnView, UP, v3 } from './world/geo'

const PLACE_NAMES: Record<string, [string, string]> = {
  solar: ['El solar', 'Cuatro estacas y una cuerda'], plaza: ['La gran terraza', 'Aquí cabe una aldea entera'], mercado: ['Terraza del mercado', 'De momento, solo viento'], huertos: ['Terraza baja', 'Buena tierra y muchos árboles'],
  mirador: ['El mirador', 'Desde aquí se ve la isla'], hito: ['Siete piedras', 'El punto más alto del este'], abuelo: ['El árbol grande', 'Ya estaba aquí antes que nadie'], isla: ['La isla', 'Hay un farol, y está encendido'],
  campamento: ['Campamento de Candela', 'La puerta del Bosque Hondo'], lago: ['El lago', 'Aquí pican de verdad'], setas: ['Claro de las setas', 'Más altas que tú'], ruinas: ['Las ruinas', 'Alguien vivió aquí mucho antes que Vera'], caballos: ['Prado de los caballos', 'Acércate despacio'], cascada: ['La poza', 'El rincón más tranquilo del bosque'], restos: ['La colina de Vera', 'Alguien pasó aquí un invierno entero'], paso: ['La Cumbre Blanca', 'Nieva todo el año'], cima: ['La cima', 'Desde aquí se ve todo. De noche, nada'],
}
const PICK_VERB: Record<string, string> = { rama: 'Recoger rama', piedra: 'Recoger piedra', baya: 'Coger bayas', seta: 'Coger setas', flor: 'Coger flor', fibra: 'Cortar fibra', castana: 'Coger castañas', miel: 'Coger un panal', lirio: 'Coger lirio', arcilla: 'Coger arcilla', espora: 'Coger espora', flornieve: 'Coger flor de nieve', fosil: 'Desenterrar el fósil', tuna: 'Coger higos chumbos', arandano: 'Coger arándanos', ambar: 'Coger ámbar', trigo: 'Segar trigo', perla: 'Coger la perla', trufa: 'Desenterrar la trufa', pina: 'Coger piña' }
/** Alto en píxeles del dibujo: grano más grueso o más fino. */
/** Cuántos píxeles se dibujan en total. Se cuenta la pantalla entera, no solo el alto: así un móvil en vertical no sale más basto que un ordenador. */
const GRAIN: Record<Quality, { n: number; shadow: number }> = { baja: { n: 330e3, shadow: 1024 }, media: { n: 640e3, shadow: 2048 }, alta: { n: 1050e3, shadow: 4096 }, ultra: { n: 1600e3, shadow: 4096 } }
const VECINO_LOOK: Record<string, Look> = {
  tila: { skin: 3, hair: 4, hairStyle: 2, cloak: 2, tunic: 1, beard: false, build: 0.5, sex: 1, face: 0 }, oriol: { skin: 1, hair: 5, hairStyle: 5, cloak: 3, tunic: 2, beard: true, build: 0.5, sex: 0, face: 0 }, mina: { skin: 4, hair: 0, hairStyle: 4, cloak: 1, tunic: 4, beard: false, build: 0.5, sex: 1, face: 0 },
  candela: { skin: 4, hair: 3, hairStyle: 3, cloak: 2, tunic: 5, beard: false, build: 0.5, sex: 1, face: 0 }, ivo: { skin: 0, hair: 5, hairStyle: 5, cloak: 4, tunic: 3, beard: true, build: 1, sex: 0, face: 0 },
  nahia: { skin: 3, hair: 4, hairStyle: 1, cloak: 1, tunic: 0, beard: false, build: 0.5, sex: 1, face: 0 }, vera: { skin: 1, hair: 4, hairStyle: 2, cloak: 0, tunic: 4, beard: false, build: 0, sex: 1, face: 0 }, bruno: { skin: 0, hair: 2, hairStyle: 0, cloak: 4, tunic: 2, beard: true, build: 1, sex: 0, face: 0 },
}
const LEN = 90
/** Relleno mientras no hay texturas fotográficas. */
const blank = () => { const t = new THREE.DataArrayTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, 1); t.needsUpdate = true; return t }
/** Lo que cuentan las pinturas de las cuevas. */
const MURALS = ['Dos figuras de la mano y un sol enorme. La pintura tiene cientos de años. La idea, por lo visto, también.', 'Alguien pintó un caballo y se subió encima. No le salió muy bien el caballo. Se le ve contento.', 'Tres montañas y una persona arriba del todo. Debajo, muchos puntos: quizá estrellas, quizá gente mirando.', 'Hay manos pequeñas al lado de manos grandes. Vinieron en familia.', 'Una marca reciente entre las viejas: una V y una N dentro de un círculo. Hicieron esto antes de perderse.', 'Una hilera de luces cruza la pared. Lleva hasta la entrada. Es un mapa para no perderse a oscuras.', 'Pintaron el bosque entero, árbol a árbol, y se quedaron sin sitio. Aquí tampoco encontraron el final.']
const IDLE = { step: 99, chest: false, faro: true, obras: OBRAS.map((o) => o.id), built: [], felled: [] } as unknown as WorldInfo

interface Remote { body: Body; state: PlayerState; buf: { t: number; p: V3; yaw: number; anim: Anim }[]; speed: number; pos: THREE.Vector3; yaw: number }
interface Beast { body: Animal; buf: { t: number; s: CreatureState }[] }

export class Game {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, LEN * 2)
  readonly input: Input
  readonly sound: Sound
  readonly voice: Voice
  view!: { terrain: Terrain; scatter: City['scatter']; solids: Solids; taken: Set<string>; dirty: boolean; city: City; seed: number }
  private post = new Post()
  private sun = new THREE.DirectionalLight(0xffffff, 1)
  private lights = [0, 1, 2, 3].map(() => new THREE.PointLight(0xffffff, 0, 10, 1.3))
  private tex = atlas()
  private motes: THREE.Points
  body!: Body
  private folk = new Map<string, { body: Body; yaw: number; base: number; said: number }>()
  private quality: Quality = 'alta'
  private link: Link | null = null
  world: WorldInfo | null = null
  private remotes = new Map<string, Remote>(); private beasts = new Map<number, Beast>(); private spots: Poi[] = []
  private target: { kind: 'pick' | 'use' | 'talk' | 'hit' | 'obra' | 'piece' | 'beast' | 'water' | 'five' | 'off' | 'reel' | 'loot' | 'cave' | 'look' | 'mural'; id: string; what: string } | null = null
  builds!: Builds; construct!: Construct; thumbs!: Thumbs
  pos = new THREE.Vector3(); private vel = new THREE.Vector3(); private grounded = true
  yaw = 0; camYaw = Math.PI / 4; /** Cuartos de vuelta que ha dado la cámara. */ private quarter = 0
  /** Centro del encuadre y alto visible en metros. */
  focus = new THREE.Vector3(); zoom = 17; private zoomNow = 17
  private anim: Anim = 'idle'; private speed = 0; private actT = 0; private lantern = false; private breath = 1; private tired = false
  private sendT = 0; private seq = 0; private stepD = 0; private clock = 0; private srvClock = 0; hour = 9.5; private wakeR = 0; private hudT = 0; private slow = 0; private coarse = 0
  photo = { on: false, hour: 8, zoom: 17, pos: new THREE.Vector3() }
  titleView: 'home' | 'look' = 'home'
  /** En la pantalla del personaje: de cerca para la cara y el pelo, y cuánto se ha girado. */
  lookNear = false; lookYaw = 0; private lookTurn = 0
  private raf = 0; private prev = 0; unit = 24; private H = 480
  readonly onFrame = new Set<() => void>()
  story: Story
  explored = new Set<number>()
  me = ''; mounted: number | null = null; behind: string | null = null; private offT = 0
  seat: THREE.Vector3 | null = null
  /** Pesca: cuánto falta para que pique y cuánto dura el tirón. */
  fishing: { t: number; bite: number; at: THREE.Vector3 } | null = null
  private spear: { m: THREE.Mesh; a: THREE.Vector3; b: THREE.Vector3; t: number } | null = null; private flies!: THREE.Points; private float!: THREE.Mesh

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })
    const r = this.renderer; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.setPixelRatio(1); r.info.autoReset = false
    this.input = new Input(canvas); this.input.onKey = (c) => this.key(c); this.input.onClick = () => { if (get().build) this.place() }; this.input.onRight = () => this.stopBuild(); this.sound = new Sound(get().settings.vol); this.voice = new Voice(() => this.sound.mic, (q) => this.sound.duck(q)); this.voice.load(); this.voice.on = get().settings.voice ?? true; this.story = new Story(this)
    const s = this.sun; s.castShadow = true; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.035; const c = s.shadow.camera; c.left = c.bottom = -30; c.right = c.top = 30; c.near = 1; c.far = 120; this.scene.add(s, s.target, ...this.lights, this.story.group)
    this.motes = this.dust(); this.scene.add(this.motes); this.extras()
    addEventListener('resize', () => this.resize()); for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => this.sound.start(), { passive: true })
  }

  /** Lanza en vuelo, corcho de la caña y las moscas de quien no se lava. */
  private extras() {
    const g = new Geo(); g.beam(v3(0, 0, -0.75), v3(0, 0, 0.6), 0.06, 0.06, rgb(168, 108, 68)); g.beam(v3(0, 0, 0.55), v3(0, 0, 0.85), 0.12, 0.09, rgb(182, 174, 168)); const m = new THREE.Mesh(g.build(), paint({ skin: true })); m.castShadow = true; m.visible = false; m.frustumCulled = false; this.scene.add(m); this.spear = { m, a: v3(), b: v3(), t: 9 }
    const f = new Geo(); f.ball(0, 0, 0, 0.12, rgb(214, 70, 54)); f.ball(0, -0.05, 0, 0.115, rgb(244, 240, 230)); this.float = new THREE.Mesh(f.build(), m.material as THREE.Material); this.float.visible = false; this.scene.add(this.float)
    const p = new THREE.BufferGeometry(); p.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24), 3)); p.setAttribute('aK', new THREE.BufferAttribute(Float32Array.from({ length: 8 }, (_, i) => i), 1))
    this.flies = new THREE.Points(p, glowMat('attribute float aK; uniform float uTime; void main(){ float a=aK*2.4+uTime*(2.+mod(aK,3.)); vec4 w=modelMatrix*vec4(sin(a)*(.35+.05*aK),1.05+sin(uTime*3.+aK*2.)*.22,cos(a*1.3)*.4,1.); gl_Position=projectionMatrix*viewMatrix*w; gl_PointSize=2.; }', 'void main(){ o0=vec4(.03,.015,.02,1.); o1=vec4(0.); }', {}, THREE.NormalBlending)); this.flies.frustumCulled = false; this.flies.visible = false; this.scene.add(this.flies)
  }
  /**
   * Qué calidad aguanta este equipo: se dibujan unos fotogramas en la más baja y se cronometran.
   * Si la carga anterior no llegó a terminar, se entra directamente en modo ligero.
   */
  private async measure() {
    const gl = this.renderer.getContext(), px = new Uint8Array(4), frame = () => { const t = performance.now(); this.step(0.016); this.draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t }
    const beat = () => new Promise((r) => setTimeout(r, 0)); frame(); await beat(); const T = [frame()]; await beat(); while (T.length < 5 && T[0] < 220) { T.push(frame()); await beat() } // La primera no cuenta: ahí se termina de compilar
    return Math.min(...T)
  }
  /** Prepara los sombreadores en segundo plano, sin congelar la página. Dice si ha dado tiempo. */
  private async warm(ms: number) {
    this.renderer.setRenderTarget(this.post.target); const p = this.renderer.compileAsync(this.scene, this.camera); this.renderer.setRenderTarget(null)
    return Promise.race([Promise.all([p, this.post.warm(this.renderer)]).then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), ms))])
  }
  /** Colores lisos, sin sombras y a poca resolución. Se recuerda para la próxima vez. */
  private async basic() { this.lite = true; this.setup('baja'); await this.setStyle('simple'); const n = { ...get().settings, quality: 'baja' as Quality, style: 'simple' as const }; set({ settings: n }); if (!this.card().soft) persist('settings', n) }
  /** La tarjeta que usa el navegador; si dibuja con el procesador, no puede con el aspecto completo. */
  private card() { const gl = this.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), n = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; return { n, soft: /swiftshader|basic render|llvmpipe|softpipe|software/i.test(n) } }
  lite = false; private knock = 0; readonly pad = new Pad(this)
  async init(seed = hashString('everwild')) {
    const s = get().settings, q = new URLSearchParams(location.search), stuck = recall<{ n: number }>('arranque', { n: 0 }).n > 0, test = q.has('manual'), card = this.card()
    this.lite = q.has('ligero') || (!test && (stuck || s.style === 'simple' || (card.soft && !s.picked)))
    persist('arranque', { n: 1 }); addEventListener('pagehide', () => { if (get().screen === 'loading' && performance.now() < 6000) persist('arranque', { n: 0 }) })
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); persist('arranque', { n: 1 }); set({ busy: null, screen: 'loading', error: 'Este equipo se ha quedado sin memoria gráfica. Recarga la página y entrará en modo básico.' }) })
    // Se espera a que el paso se vea en pantalla antes de empezarlo: si algo se atasca, se sabe dónde
    const tick = (v: number, step: string) => { set({ load: v, step }); return new Promise<void>((r) => { const go = () => setTimeout(r, 0); if (document.hidden) go(); else { requestAnimationFrame(go); setTimeout(r, 200) } }) }
    set({ gpu: card.n.replace(/^ANGLE \(|\)$/g, '') })
    const choose = !s.picked && s.quality !== 'ultra' && !this.lite && !test, L = this.lite ? ' · básico' : ''; await tick(0.1, `1 de 7 · Lienzo${L}`); this.setup(this.lite || choose ? 'baja' : s.quality); U.uMat.value = blank(); U.uNor.value = blank()
    await tick(0.2, `2 de 7 · Texturas${L}`); if (this.lite) await this.basic(); else await this.setStyle(s.style ?? 'real')
    await tick(0.3, `3 de 7 · Terreno${L}`); this.openView(seed); await tick(0.7, `4 de 7 · Vecinos${L}`)
    this.body = new Body(get().look, true); this.scene.add(this.body.root)
    for (const v of VECINOS) { const b = new Body(VECINO_LOOK[v.id]); b.root.position.set(v.x, this.view.terrain.height(v.x, v.z), v.z); this.scene.add(b.root); this.folk.set(v.id, { body: b, yaw: v.yaw, base: v.yaw, said: -1 }) }
    if (!test) {
      await tick(0.8, `5 de 7 · Ciudad${L}`); this.step(0.016); await tick(0.85, `6 de 7 · Luces y sombras${L}`); const ok = await this.warm(this.lite ? 45_000 : 14_000)
      if (!ok && !this.lite) { await tick(0.88, '6 de 7 · Luces y sombras · básico'); await this.basic(); await this.warm(45_000) }
      await tick(0.95, `7 de 7 · Primera imagen${this.lite ? ' · básico' : ''}`)
      if (choose && !this.lite) { const ms = await this.measure(); if (ms > 70) { await this.basic(); await this.warm(45_000) } else { const best: Quality = ms < 6 && !get().touch ? 'alta' : ms < 15 ? 'media' : 'baja'; if (best !== 'baja') this.setup(best); set({ settings: { ...get().settings, quality: best } }) } }
      setTimeout(() => persist('arranque', { n: 0 }), 4000)
    }
    await tick(1, 'Listo'); set({ screen: 'title' })
    if (this.lite) toast({ kind: 'note', text: card.soft ? 'Tu navegador no está usando la tarjeta gráfica. Actívala en Ajustes de Chrome → Sistema → «Usar aceleración por gráficos» y reinícialo: se verá mucho mejor.' : 'Gráficos básicos para que vaya fluido. Se cambia en Ajustes.' }, card.soft ? 16000 : 6000)
  }
  private setup(q: Quality) { this.quality = q; const s = this.sun.shadow; s.mapSize.set(GRAIN[q].shadow, GRAIN[q].shadow); s.map?.dispose(); s.map = null; this.coarse = 0; this.resize() }
  private openView(seed: number) {
    if (this.view?.seed === seed) return
    if (this.view) { this.scene.remove(this.view.city.group); this.view.city.dispose() }
    const t = new Terrain(seed), city = new City(t, this.tex); this.last.set(1e6, 0, 0); this.scene.add(city.group); this.view = { terrain: t, scatter: city.scatter, solids: solids(t), taken: new Set(), dirty: true, city, seed }; this.spots = pois(t); this.builds = new Builds(t, this.view.solids, this.spots); if (this.construct) this.scene.remove(this.construct.group); this.construct = new Construct(this.builds, city.solid, city.leaf); this.scene.add(this.construct.group); this.thumbs = new Thumbs(this.renderer, city.solid, city.leaf); if (this.real && this.photos) city.setReal(true, this.photos.plants)
  }
  async setQuality(q: Quality) { if (q !== this.quality) this.setup(q) }

  // ───────── Aspecto ─────────
  private photos: Real | null = null; private real = false
  /** Realista o píxel. Las texturas se descargan la primera vez; si fallan, se queda el píxel. */
  async setStyle(style: Style) {
    let real = style === 'real'; LOOK.plain = style === 'simple'; this.lite = LOOK.plain; this.renderer.shadowMap.enabled = !LOOK.plain
    if (real && !this.photos) try { this.photos = await loadReal() } catch { real = false }
    this.real = real; document.documentElement.dataset.look = real ? 'real' : 'pixel'; U.uReal.value = real ? 1 : 0; this.post.style(real); restyle(); if (this.photos) { U.uMat.value = this.photos.color; U.uNor.value = this.photos.relief }
    this.renderer.shadowMap.type = real ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; this.renderer.domElement.style.imageRendering = real ? 'auto' : 'pixelated'
    if (this.view) { this.view.city.setReal(real, real ? this.photos!.plants : this.tex); this.last.set(1e6, 0, 0); this.view.dirty = true; this.thumbs.clear() } this.resize()
  }
  resize() {
    const dpr = devicePixelRatio || 1, W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr), R = this.real, k = R ? Math.max(this.quality === 'ultra' ? 0.5 : 1, Math.sqrt((W * H) / { baja: 750e3, media: 1600e3, alta: 3700e3, ultra: 8294400 }[this.quality])) * (1 + this.coarse * 0.28) : Math.max(1, Math.round(Math.sqrt((W * H) / GRAIN[this.quality].n))) + this.coarse, w = Math.max(64, Math.ceil(W / k) + 2), h = Math.max(64, Math.ceil(H / k) + 2)
    this.renderer.setSize(w, h, false); this.H = h; const c = this.renderer.domElement; c.style.width = `${(w * k) / dpr}px`; c.style.height = `${(h * k) / dpr}px`; c.style.left = `${(W - w * k) / 2 / dpr}px`; c.style.top = `${(H - h * k) / 2 / dpr}px`; this.cssPx = k / dpr
    this.post.smooth = R ? (this.quality === 'baja' || this.quality === 'ultra' || this.coarse > 1 ? 2 : 4) : 0; this.post.resize(w, h); this.camera.userData.a = w / h
  }

  // ───────── Partidas ─────────
  async playLocal(w: SavedWorld) { set({ busy: 'Desplegando el mapa…', error: null }); await new Promise((r) => setTimeout(r, 20)); this.openView(w.seed); const l = new LocalLink(w, { token, name: get().name || 'Caminante', look: get().look }); this.attach(l); l.start() }
  newLocal(name: string, seed: string, dayMinutes: number) { return this.playLocal(newWorld(name, hashString(seed.trim() || String(Math.random())), dayMinutes, crypto.randomUUID(), 'SOLO')) }
  playRemote(url: string, join: { code: string } | { create: { name: string; seed: string; dayMinutes: number } }) { set({ busy: 'Buscando el servidor…', error: null }); const l = new SocketLink(url, { token, name: get().name || 'Caminante', look: get().look }, join); this.attach(l); l.start() }
  private attach(l: Link) { this.link?.close(); this.link = l; l.onMsg = (m) => { if (this.link === l) this.msg(m) }; l.onState = (s) => { if (this.link === l) set({ lost: s === 'lost' }) } }
  quit() {
    this.blow = null; this.mounted = this.behind = null; this.seat = null; this.fishing = null; this.link?.close(); this.link = null; this.world = null; this.story.reset()
    for (const r of this.remotes.values()) this.scene.remove(r.body.root); this.remotes.clear(); for (const b of this.beasts.values()) this.scene.remove(b.body.root); this.beasts.clear()
    this.view.taken = new Set(); this.view.dirty = true; this.photo.on = false; this.lantern = false; this.wakeR = 0; U.uWake.value.set(0, 0, 0, 0); this.hour = 9.5; this.builds.set([]); this.construct.sync([]); this.mow(); this.view.city.setFelled([]);
    set({ screen: 'title', panel: null, world: null, prompt: null, inv: [], mates: [], plan: null, build: null, lost: false, chat: [], hud: true })
  }

  private msg(m: ServerMsg) {
    switch (m.t) {
      case 'welcome': {
        this.openView(m.world.seed); const again = this.world?.id === m.world.id
        this.world = m.world; this.me = m.me.id; this.mounted = this.behind = null; this.seat = null; this.fishing = null; this.view.taken = new Set(m.world.taken); this.view.dirty = true; this.hour = m.world.hour
        for (const r of this.remotes.values()) this.scene.remove(r.body.root); this.remotes.clear(); m.players.forEach((p) => this.addRemote(p))
        this.pos.set(...m.me.p); this.vel.set(0, 0, 0); this.yaw = m.me.yaw
        if (!again) { this.explored = new Set(this.loadMap(m.world.id)); this.lands = recall<string[]>('tierras.' + m.world.id, []); this.landNow = ''; this.sights = recall<string[]>('vistas.' + m.world.id, []); this.wakeR = m.world.faro ? 200 : 0; this.zoom = 15 }
        this.regate(); this.builds.set(m.world.built); this.construct.sync(m.world.built); this.mow(); this.view.city.setFelled(m.world.felled)
        this.body.setLook(m.me.look)
        set({ screen: 'game', panel: again ? get().panel : null, inv: m.inv, ...m.vit, seen: [...new Set([...recall<ItemId[]>('vistos.' + m.world.id, []), ...m.inv.map((i) => i.id)])], build: null, busy: null, error: null, world: { name: m.world.name, code: m.world.code, remote: this.link!.remote, found: m.world.found, obras: m.world.obras, favors: m.world.favors, step: m.world.step, given: m.world.given, duo: m.world.duo } })
        if (!again) { this.quarter = 0; this.story.begin(m.fresh) } this.snapCam(); return
      }
      case 'error': this.link?.close(); this.link = null; set({ busy: null, error: m.text }); if (get().screen === 'game') { this.quit(); set({ error: m.text }) } return
      case 'snap': {
        if (!this.world) return
        this.srvClock = m.now; this.world.day = m.day; const d = m.hour - this.hour; if (Math.abs(d) > 0.2) this.hour = m.hour; else this.hour += d * 0.05
        for (const p of m.players) { const r = this.remotes.get(p.id); if (!r) continue; if (JSON.stringify(r.state.look) !== JSON.stringify(p.look)) r.body.setLook(p.look); r.state = p; r.buf.push({ t: m.now, p: p.p, yaw: p.yaw, anim: p.anim }); if (r.buf.length > 30) r.buf.shift() }
        for (const c of m.creatures) { let b = this.beasts.get(c.id); if (!b) { b = { body: new Animal(c.kind, c.id), buf: [] }; this.beasts.set(c.id, b); this.scene.add(b.body.root) } b.buf.push({ t: m.now, s: c }); if (b.buf.length > 30) b.buf.shift() }
        const ids = new Set(m.creatures.map((c) => c.id)); for (const [id, b] of this.beasts) if (!ids.has(id)) { this.scene.remove(b.body.root); this.beasts.delete(id) }
        const mine = m.creatures.find((c) => c.rider === this.me); if (this.offT <= 0) this.mounted = mine?.id ?? null
        if (!this.horse && m.creatures.some((c) => c.owner === token.slice(0, 8))) this.horse = true
        return
      }
      case 'joined': this.addRemote(m.player); toast({ kind: 'note', text: `${m.player.name} ha llegado a la aldea` }); return
      case 'left': { const r = this.remotes.get(m.id); if (r) { this.scene.remove(r.body.root); this.remotes.delete(m.id) } toast({ kind: 'note', text: `${m.name} se ha ido` }); return }
      case 'fix': { const far = Math.hypot(m.p[0] - this.pos.x, m.p[2] - this.pos.z) > 40; this.pos.set(...m.p); this.vel.set(0, 0, 0); if (far) { this.mounted = this.behind = null; this.grounded = true; this.snapCam(); this.story.jump(); setTimeout(() => set({ fade: false }), 350) } return }
      case 'hunted': { const b = this.beasts.get(m.id), p = this.remotes.get(m.by)?.pos ?? this.pos; if (b) { this.throwAt(p, b.body.root.position, m.hit); if (m.by === this.me && !m.hit) toast({ kind: 'note', text: 'Se ha escapado. Mejor cuando no corre.' }, 2600) } return }
      case 'bell': this.sound.bell(); if (get().panel === null) toast({ kind: 'note', text: `${m.by} toca la campana.` }); return
      case 'five': { const A = m.a === this.me ? this.body : this.remotes.get(m.a)?.body, B = m.b === this.me ? this.body : this.remotes.get(m.b)?.body; A?.chop(); B?.chop(); this.sound.make(); if (m.a === this.me || m.b === this.me) toast({ kind: 'note', text: '¡Chócala!' }, 1800); return }
      case 'level': if (m.id === this.me) { toast({ kind: 'level', text: `Nivel ${m.level}`, sub: String(m.level) }, 6500); this.sound.awaken() } else toast({ kind: 'note', text: `${m.name} ha subido al nivel ${m.level}.` }, 4200); return
      case 'taken': this.view.taken.add(m.id); this.view.dirty = true; return
      case 'back': if (m.id[0] === 'd') { this.view.solids.off.delete(m.id); this.view.solids.rev++; this.view.city.back(m.id); this.world!.felled = this.world!.felled.filter((q) => q !== m.id) } else { this.view.taken.delete(m.id); this.view.dirty = true } return
      case 'hit': { const d = this.view.city.thing(m.id); if (d && Math.hypot(d.x - this.pos.x, d.z - this.pos.z) < 22) { this.sound.chop(d.kind === 'roca'); this.view.city.shake(m.id); if (m.by === this.me) this.pad.buzz(0.35, 70) } return }
      case 'felled': { const d = this.view.city.thing(m.id)!, by = this.remotes.get(m.by)?.pos ?? this.pos; this.view.solids.off.add(m.id); this.view.solids.rev++; this.world!.felled.push(m.id); this.view.city.fell(m.id, true, by); if (Math.hypot(d.x - this.pos.x, d.z - this.pos.z) < 22) this.sound.fall(d.kind === 'roca'); return }
      case 'built': { const old = this.builds.all.get(m.b.id); if (old) this.builds.remove(old.id); this.builds.add(m.b); this.construct.put(m.b, !old); if (!old) this.mow(); if (m.b.store || m.b.k === 'huerto') set({ rev: get().rev + 1 }); if (!old && this.world) this.world.built.push(m.b); if (!old && Math.hypot(m.b.x - this.pos.x, m.b.z - this.pos.z) < 22) { const now = performance.now(); if (now - this.knock < 45) return; this.knock = now; m.b.k === 'hoguera' ? this.sound.ignite() : this.sound.place() } return }
      case 'razed': this.builds.remove(m.id); this.construct.drop(m.id); this.mow(); if (performance.now() - this.knock > 45) { this.knock = performance.now(); this.sound.wood(false) } return
      case 'slept': toast({ kind: 'note', text: m.morning ? `${m.name} ha dormido. Amanece.` : `${m.name} ha descansado hasta la noche.` }, 4200); return
      case 'inv': {
        const seen = [...new Set([...get().seen, ...m.inv.map((i) => i.id)])]; if (seen.length !== get().seen.length && this.world) persist('vistos.' + this.world.id, seen)
        set({ inv: m.inv, ...m.vit, seen }); if (m.made) this.sound.make(); else if (m.got) this.sound.pick(); for (const q of m.got ?? []) toast({ kind: 'got', item: q.id, text: ITEMS[q.id].name, sub: `+${q.n}` }); this.story.fresh(); return
      }
      case 'world': {
        if (!this.world) return
        const step0 = this.world.step, fav0 = this.world.favors, faro0 = this.world.faro; Object.assign(this.world, m.patch)
        if (m.patch.obras) { this.regate(); this.sound.make(); if (m.patch.obras.includes('plaza')) this.sound.ignite() }
        if (m.patch.faro && !faro0) { this.wakeR = 0.1; this.sound.awaken(); this.story.lit() }
        if (m.patch.step !== undefined) { if (m.patch.step === stepIndex('libre') && step0 < m.patch.step) this.story.finale(); this.story.advanced(step0, m.patch.step) }
        if (m.patch.favors) for (const id of m.patch.favors.filter((q) => !fav0.includes(q))) { const f = FAVORS.find((q) => q.id === id)!, v = VECINOS.find((q) => q.id === f.who)!; toast({ kind: 'done', text: f.text }, 3600); this.story.speak(v.name, f.thanks); this.sound.discover() }
        set({ world: { ...get().world!, obras: this.world.obras, favors: this.world.favors, step: this.world.step, given: this.world.given, duo: this.world.duo } }); this.story.fresh(); return
      }
      case 'found': { const zk = m.place.split(':'), Z = zk[0] === 'z' ? zoneByKey(m.place, this.world!.seed) : null, n = zk[0] === 'g' ? null : Z ? zoneName(Z) : PLACE_NAMES[m.place]; if (n) { toast({ kind: 'place', text: n[0], sub: n[1] }, 4600); this.sound.discover() } const w = get().world; if (w && this.world) { this.world.found = [...this.world.found, m.place]; set({ world: { ...w, found: this.world.found } }) } return }
      case 'chat': say(m.from, m.text); return
      case 'note': toast({ kind: 'note', text: m.text }, 4200); if (get().build) this.sound.no(); return
      case 'saved': toast({ kind: 'note', text: 'Mundo guardado' }); return
    }
  }
  private addRemote(p: PlayerState) { const body = new Body(p.look, true); this.scene.add(body.root); this.remotes.set(p.id, { body, state: p, buf: [], speed: 0, pos: new THREE.Vector3(...p.p), yaw: p.yaw }) }

  /** ¿Has domado alguno? Entonces puedes silbarle. */
  horse = false
  get level() { return levelOf(get().xp, get().st) }
  open(k: ItemId | PieceId) { return unlocked(k, this.level, this.world?.step ?? 0) }
  private throwAt(a: THREE.Vector3, b: THREE.Vector3, hit: boolean) { const s = this.spear!; s.a.copy(a).setY(a.y + 0.9); s.b.copy(b).setY(b.y + (hit ? 0.35 : 0.05)); if (!hit) s.b.add(v3(0.7, 0, 0.5)); s.t = 0; s.m.visible = true; this.sound.toss() }
  whistle() { this.sound.whistle(); this.send({ t: 'whistle' }) }
  private regate() { const s = this.view.solids, w = this.world!; s.gates = gates(this.view.terrain, w.obras); s.off = new Set([...w.felled, ...unbuilt(w.obras)]); s.rev++ }

  // ───────── Construir ─────────
  /** Entra en modo construcción con una pieza, o para quitar piezas si es null. */
  startBuild(k: PieceId | null) { this.panel(null); this.turn = 0; set({ build: { k, v: k ? recall<Record<string, number>>('tonos', {})[k] ?? 0 : 0, why: null, label: null } }); this.input.mouse.down = false }
  stopBuild() { if (get().build) { set({ build: null }); this.construct.preview(null, false) } }
  private turn = 0; private spot: Pick<Built, 'k' | 'x' | 'z' | 'r'> | null = null; private under: Built | null = null; private lastPut = ''
  /** Gira la cámara un cuarto de vuelta. */
  spin(d: 1 | -1) { if (get().screen !== 'game' || this.story.active) return; this.quarter += d; this.sound.step('hierba', false) }
  private swing(dt: number) { const free = get().screen === 'game' && !this.story.active, to = Math.PI / 4 + (free ? this.quarter * Math.PI / 2 : 0), d = to - this.camYaw; if (!d) return; this.camYaw = !free || Math.abs(d) < 0.002 ? to : this.camYaw + d * damp(9, dt); turnView(this.camYaw) }
  rotate() { this.turn = (this.turn + 1) & 3 }
  tone(v?: number) { const b = get().build; if (!b?.k) return; const n = PIECE[b.k].tones ?? 1, q = v ?? (b.v + 1) % n; set({ build: { ...b, v: q } }); persist('tonos', { ...recall<Record<string, number>>('tonos', {}), [b.k]: q }) }
  /** Punto del mundo bajo el ratón: se baja por el rayo hasta tocar suelo. */
  private point(): { x: number; z: number } | null {
    const m = this.input.mouse; if (!m.on) return null; const o = v3(m.x, m.y, -1).unproject(this.camera), t = this.view.terrain
    for (let i = 0; i < 1600; i++) { o.addScaledVector(BACK, -0.1); if (o.y < 24 && t.height(o.x, o.z) >= o.y) return { x: o.x, z: o.z }; if (o.y < 0) return null }
    return null
  }
  private roofKey = ''; private roofSeen: ReturnType<Builds['roofing']> | null = null
  private roofAt(x: number, z: number) { const k = `${x}:${z}:${this.view.solids.rev}`; if (k !== this.roofKey || !this.roofSeen) { this.roofKey = k; this.roofSeen = this.builds.roofing(x, z) } return this.roofSeen }
  private aimBuild() {
    const b = get().build; if (!b || get().panel) { if (!b) this.construct.preview(null, false); return }
    const p = this.point(), q = p ?? { x: this.pos.x + Math.sin(this.yaw) * 1.6, z: this.pos.z + Math.cos(this.yaw) * 1.6 }
    if (!b.k) { this.under = this.construct.pick(q.x, q.z, !this.construct.inside); const all = this.under?.k === 'tejado' ? this.builds.roofOf(this.under) : []; this.construct.mark(this.under, all.map((c) => [c.x, c.z])); const why = this.under ? null : 'Apunta a una pieza', label = this.under ? (all.length > 1 ? 'Tejado entero' : PIECE[this.under.k].name) : null; if (why !== b.why || label !== b.label) set({ build: { ...b, why, label } }); return }
    const d = PIECE[b.k]; let x = Math.floor(q.x), z = Math.floor(q.z), r = this.turn
    if (d.layer === 'borde') { const fx = q.x - x, fz = q.z - z; if (p) { const L: [number, number, number, number][] = [[fz, x, z, 0], [1 - fz, x, z + 1, 0], [fx, x, z, 1], [1 - fx, x + 1, z, 1]]; L.sort((a, c) => a[0] - c[0]); [, x, z, r] = L[0] } else r = this.turn & 1 }
    else { const w = r % 2 ? d.d ?? 1 : d.w ?? 1, D = r % 2 ? d.w ?? 1 : d.d ?? 1; x = Math.round(q.x - w / 2); z = Math.round(q.z - D / 2) }
    this.spot = { k: b.k, x, z, r }; const c = centerOf(this.spot), have = Object.entries(d.cost).every(([k, n]) => get().inv.reduce((s, i) => s + (i.id === k ? i.n : 0), 0) >= n!)
    const roof = b.k === 'tejado' ? this.roofAt(x, z) : null, n = roof?.cells.length ?? 0, label = !roof ? null : !roof.house ? 'Cabe una casilla. Cierra las paredes y la cubrirá entera' : `Cubre toda la casa: ${n} casillas`
    const why = (roof?.house ? (n ? null : 'Esta casa ya está cubierta') : this.builds.why(this.spot)) ?? (Math.hypot(c[0] - this.pos.x, c[1] - this.pos.z) > 7.8 ? 'Demasiado lejos. Acércate' : have ? null : 'Te faltan materiales')
    this.construct.preview({ ...this.spot, v: b.v }, !why, roof?.house ? roof.cells : []); const times = roof?.house ? Math.max(1, n) : 1; if (why !== b.why || label !== b.label || times !== (b.times ?? 1)) set({ build: { ...b, why, label, times } })
    // Con el botón apretado se van poniendo piezas seguidas
    const key = `${x}:${z}:${r}`; if (this.input.mouse.down && !why && key !== this.lastPut && d.layer !== 'objeto') this.place()
  }
  place() {
    const b = get().build; if (!b || this.story.active) return
    if (!b.k) { if (this.under) this.send({ t: 'raze', id: this.under.id }); else this.sound.no(); return }
    if (b.why || !this.spot) { this.sound.no(); return }
    this.lastPut = `${this.spot.x}:${this.spot.z}:${this.spot.r}`; this.send({ t: 'build', ...this.spot, v: b.v }); this.yaw = Math.atan2(this.spot.x + 0.5 - this.pos.x, this.spot.z + 0.5 - this.pos.z); this.body.gather()
  }

  // ───────── Órdenes ─────────
  panel(p: Panel) { if (p) this.stopBuild(); if (get().panel === 'foto' && p !== 'foto') this.photo.on = false; if (p === 'foto') { this.photo.on = true; this.photo.hour = this.hour; this.photo.zoom = this.zoom; this.photo.pos.copy(this.focus) } set({ panel: p, prompt: null }); this.input.keys.clear() }
  private key(c: string) {
    const s = get(); if (s.screen !== 'game') return
    if (this.story.active) { if (['Escape', 'Enter', 'Space', 'KeyE'].includes(c)) this.story.skip(); return }
    if (s.build && !s.panel) { if (c === 'KeyZ' || c === 'KeyV') return this.spin(c === 'KeyZ' ? -1 : 1); if (c === 'Escape') return this.stopBuild(); if (c === 'KeyE' || c === 'Enter') return this.place(); if (c === 'KeyR') return this.rotate(); if (c === 'KeyC') return this.tone(); if (c === 'KeyX') return this.startBuild(null) }
    if ((c === 'KeyZ' || c === 'KeyV') && (!s.panel || s.panel === 'foto')) return this.spin(c === 'KeyZ' ? -1 : 1)
    if (c === 'Escape') return this.panel(s.panel ? null : 'pausa')
    const toggles: Record<string, Panel> = { Tab: 'mochila', KeyI: 'mochila', KeyB: 'construir', KeyM: 'mapa', KeyP: 'foto', KeyJ: 'historia' }
    if (toggles[c]) return this.panel(s.panel === toggles[c] || (c === 'Tab' && s.panel && ['fabricar', 'construir', 'historia'].includes(s.panel)) ? null : toggles[c])
    if (c === 'KeyH') return set({ hud: !s.hud })
    if (s.panel) { if (['KeyE', 'Enter', 'Space'].includes(c) && (s.panel === 'carta' || s.panel === 'cuaderno')) this.panel(null); return }
    if (c === 'KeyE') this.interact(); if (c === 'KeyQ') this.story.sense(); if (c === 'KeyF') this.toggleLantern(); if (c === 'KeyG') this.whistle(); if (c === 'KeyX' && this.builds.all.size) this.startBuild(null)
    if ((c === 'Enter' || c === 'KeyT') && s.world?.remote) this.panel('chat')
  }
  send(m: Parameters<Link['send']>[0]) { this.link?.send(m) }
  get lit() { return this.lantern }
  herd() { return [...this.beasts.values()].map((b) => b.body.root.position) }
  toggleLantern() { this.lantern = !this.lantern; this.send({ t: 'lantern', on: this.lantern }) }
  interact() {
    const t = this.target; if (!t || this.actT > 0) return
    if (t.kind === 'off') { if (this.seat) { this.pos.copy(this.seat); this.seat = null } else { this.send({ t: 'dismount' }); this.mounted = this.behind = null; this.offT = 0.7; this.pos.x += Math.cos(this.yaw) * 0.8; this.pos.z -= Math.sin(this.yaw) * 0.8 } return }
    if (t.kind === 'reel') { const f = this.fishing!; if (f.bite > 0) { this.send({ t: 'fish' }); this.sound.splash() } else toast({ kind: 'note', text: 'Demasiado pronto. Espera a que se hunda el corcho.' }, 2400); this.fishing = null; this.actT = 0.6; return }
    if (t.kind === 'loot') { this.actT = 0.8; this.body.gather(); this.sound.make(); this.send({ t: 'loot', id: t.id }); return }
    if (t.kind === 'cave') { this.actT = 0.9; set({ fade: true }); this.sound.step('piedra', true); setTimeout(() => { this.send({ t: 'cave' }); setTimeout(() => set({ fade: false }), 1500) }, 420); return }
    if (t.kind === 'look') return this.lookout(t.id)
    if (t.kind === 'mural') { const L = MURALS; return this.story.speak('En la pared', L[(Math.abs(Math.floor(this.pos.x / 64)) * 7 + Math.abs(Math.floor(this.pos.z / 64)) * 3) % L.length]) }
    if (t.kind === 'five') { this.actT = 0.5; this.send({ t: 'five', id: t.id }); return }
    if (t.kind === 'water') {
      if (t.id === 'llenar') return this.fillCan()
      if (t.id === 'lavar') { this.actT = 1.1; this.body.gather(); this.sound.splash(); this.send({ t: 'wash' }); toast({ kind: 'note', text: 'Como nuevo.' }, 1800); return }
      const w = this.shore(3.2); if (w) { this.yaw = Math.atan2(w.x - this.pos.x, w.z - this.pos.z); this.fishing = { t: 2.4 + Math.random() * 4.5, bite: 0, at: w }; this.sound.splash() } return
    }
    if (t.kind === 'beast') {
      const c = this.beasts.get(+t.id)?.buf.at(-1)?.s; if (!c) return; const P = this.beasts.get(c.id)!.body.root.position; this.yaw = Math.atan2(P.x - this.pos.x, P.z - this.pos.z)
      if (c.kind === 'cabra') { this.actT = 0.6; this.body.gather(); this.send({ t: 'pet', id: c.id }); return }
      if (c.kind === 'caballo') { if (!c.owner) { this.actT = 0.6; this.body.gather(); this.send({ t: 'feed', id: c.id }) } else { this.offT = 0; this.send({ t: 'mount', id: c.id }); if (c.rider) this.behind = c.rider } return }
      this.actT = 0.75; this.body.hold('lanza'); this.holdT = 1.2; this.body.chop(); this.chopping = 0.4; this.send({ t: 'hunt', id: c.id }); return
    }
    if (t.kind === 'talk') return this.talk(t.id)
    if (t.kind === 'pick') { this.actT = 0.45; this.body.gather(); this.send({ t: 'pick', id: t.id }); return }
    if (t.kind === 'hit') { const d = this.view.city.thing(t.id)!, tool: ItemId = d.kind === 'olmo' ? (this.owns('hachafina') ? 'hachafina' : 'hacha') : this.owns('picofino') ? 'picofino' : 'pico'; if (!this.owns(tool)) { toast({ kind: 'note', text: tool === 'hacha' ? 'Hace falta un hacha. Fabrícala: Tab, Fabricar.' : 'Hace falta un pico. Se hace en la mesa de trabajo.' }, 4200); this.sound.no(); return } this.actT = 0.42; this.body.hold(tool); this.holdT = 2.5; this.body.chop(); this.chopping = 0.4; this.yaw = Math.atan2(d.x - this.pos.x, d.z - this.pos.z); this.blow = { at: this.clock + 0.17, id: t.id }; return }
    if (t.kind === 'obra') { this.actT = 0.6; this.body.gather(); this.send({ t: 'obra', id: t.id as ObraId }); return }
    if (t.kind === 'piece') {
      const b = this.builds.all.get(t.id); if (!b) return
      if (b.k === 'mesa' || AT.fuego.includes(b.k)) return this.panel('fabricar'); if (b.k === 'bancal' || b.k === 'colmena' || b.k === 'gallinero' || b.k === 'secadero') { this.actT = 0.45; this.body.gather(); return this.send({ t: 'harvest', id: b.id }) }
      if (b.k === 'despensa' || b.k === 'baul') { set({ box: b.id }); this.sound.wood(true); return this.panel('guardar') }
      if (b.k === 'barril') return this.fillCan()
      if (b.k === 'huerto') {
        const now = this.now; if (!b.crop) { set({ box: b.id }); return this.panel('plantar') }
        if (ripe(b, now)) { this.actT = 0.4; this.body.gather(); return this.send({ t: 'harvest', id: b.id }) }
        if (isWet(b, now)) { const h = CROP[b.crop]!.hours - grown(b, now), dry = (b.wet ?? 0) - now; return toast({ kind: 'note', text: `${ITEMS[b.crop].name}: ${h > dry ? `crece bien. Vuelve a regar en unas ${Math.ceil(dry)} horas.` : `le faltan unas ${Math.ceil(h)} horas. Ya no hace falta regar.`}` }) }
        if (!this.owns('regadera')) { this.sound.no(); return toast({ kind: 'note', text: 'Tiene sed. Hace falta una regadera: se hace en la mesa de trabajo.' }, 4200) }
        if (get().water <= 0) { this.sound.no(); return toast({ kind: 'note', text: 'La regadera está vacía. Llénala en la orilla o en un barril.' }, 4200) }
        this.actT = 0.5; this.body.hold('regadera'); this.holdT = 1.4; this.body.gather(); this.sound.splash(); return this.send({ t: 'water', id: b.id })
      }
      if (b.k === 'tina' || b.k === 'fuente' || b.k === 'estanque') { this.actT = 1.1; this.body.gather(); this.sound.splash(); this.send({ t: 'wash' }); return } if (b.k === 'campana') return this.send({ t: 'bell', id: b.id })
      if (b.k === 'reloj') { const h = this.hour; return toast({ kind: 'note', text: h > 19.5 || h < 6 ? 'De noche, un reloj de sol es una mesa.' : `Son las ${Math.floor(h)}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}.` }) }
      if (b.k === 'silla' || b.k === 'banco') { const c = centerOf(b), y = this.view.terrain.height(c[0], c[1]), q = b.r & 3, a = (-q * Math.PI) / 2; this.seat = this.pos.clone(); this.pos.set(c[0], y, c[1]); this.yaw = a; if (b.k === 'banco' && this.mates().some((m) => Math.hypot(m.pos.x - c[0], m.pos.z - c[1]) < 0.7)) { this.pos.x += Math.cos(a) * 0.45; this.pos.z -= Math.sin(a) * 0.45 } return }
      set({ fade: true }); setTimeout(() => { this.send({ t: 'sleep', id: b.id }); setTimeout(() => set({ fade: false }), 900) }, 700); return
    }
    if (t.id === 'restos') { this.send({ t: 'use', id: 'restos' }); return this.panel('cuaderno') }
    this.send({ t: 'use', id: t.id as Poi['id'] })
  }
  /** Sitios vistos de lejos y aún sin pisar. Salen en el mapa. */
  sights: string[] = []
  /** Tierras por las que ya has pasado: la primera vez sale su nombre. */
  lands: string[] = []; private landNow = ''
  private border() { const p = this.pos; if (isCave(p.x) || p.x < 90 || this.story.active) return; const l = this.view.terrain.land(p.x, p.z), k = `${l.i}:${l.j}`; if (l.w < 0.3 || k === this.landNow) return; this.landNow = k; if (this.lands.includes(k)) return; this.lands = [...this.lands, k]; persist('tierras.' + this.world!.id, this.lands); if (k === '0:0') return; toast({ kind: 'place', text: LAND_INFO[l.k][0], sub: `Solo aquí: ${LAND_OWN[l.k].map((q) => ITEMS[q].name.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' y $1')}` }, 6500); this.sound.discover() }
  private lookout(id: string) {
    const [kind, key] = id.split('|'), p = this.pos, w = this.world!, a = Math.floor(p.x / 88), b = Math.floor(p.z / 88), L: { k: string; d: number; what: string; way: string }[] = [], NAMES: Record<string, string> = { lago: 'un lago', ruinas: 'unas ruinas', setas: 'setas gigantes', caballos: 'caballos sueltos', campamento: 'un campamento vacío', cristales: 'algo que brilla', cascada: 'una poza', cueva: 'una cueva', gigante: 'otro árbol enorme', menhires: 'un círculo de piedras', colmenas: 'un colmenar', arco: 'un arco de piedra', huesos: 'unos huesos gigantes' }
    for (let i = a - 7; i <= a + 7; i++) for (let j = b - 7; j <= b + 7; j++) { const z = zoneOf(i, j, w.seed); if (!z || z.key === key || w.found.includes(z.key!) || (kind === 'menhires' && z.id !== 'cueva')) continue; const dx = z.x - p.x, dz = z.z - p.z; L.push({ k: z.key!, d: Math.hypot(dx, dz), what: NAMES[z.id], way: ['al este', 'al sureste', 'al sur', 'al suroeste', 'al oeste', 'al noroeste', 'al norte', 'al noreste'][(Math.round(Math.atan2(dz, dx) / 0.7854) + 8) % 8] }) }
    L.sort((q, r) => q.d - r.d); const S = L.slice(0, kind === 'menhires' ? 2 : 3); this.sights = [...new Set([...this.sights, ...S.map((q) => q.k)])]; persist('vistas.' + w.id, this.sights); this.actT = 0.6; this.body.gather(); this.sound.sense()
    const say = S.map((q) => `${q.what} ${q.way}, a unos ${Math.round(q.d / 10) * 10} metros`); this.story.speak(kind === 'menhires' ? 'Las piedras' : 'Desde arriba', say.length ? `${kind === 'menhires' ? 'Zumban flojito. Notas algo:' : 'A la vista:'} ${say.slice(0, -1).join('; ')}${say.length > 1 ? '; y ' : ''}${say.at(-1)}. Lo apunto en el mapa.` : 'Por aquí ya lo conoces todo.')
  }
  /** Horas de juego desde el primer día. Con ellas crece el huerto. */
  get now() { return (this.world?.day ?? 1) * 24 + this.hour }
  private mow() { const L = new Set<string>(); for (const b of this.builds.all.values()) { const l = PIECE[b.k].layer; if (l === 'suelo' || l === 'objeto') for (const [x, z] of cellsOf(b)) L.add(`${x}:${z}`) } this.view.city.mow(L) }
  private fillCan() { if (!this.owns('regadera')) { this.sound.no(); return toast({ kind: 'note', text: 'Aquí se llena la regadera. Se hace en la mesa de trabajo.' }, 4200) } this.actT = 0.8; this.body.hold('regadera'); this.holdT = 1.4; this.body.gather(); this.sound.splash(); this.send({ t: 'fill' }); toast({ kind: 'note', text: 'Regadera llena.' }, 1800) }
  /** Cuánto hay de algo en las despensas y baúles cercanos. */
  stored(id: ItemId) { return this.builds.stores(this.pos.x, this.pos.z, REACH_STORE).reduce((n, b) => n + (b.store!.find((k) => k.id === id)?.n ?? 0), 0) }
  plant(crop: ItemId, all: boolean) { this.send({ t: 'plant', id: get().box, crop, all }); this.panel(null); this.actT = 0.6; this.body.gather(); this.sound.pick() }
  stow(item: ItemId, n: number, out: boolean) { this.send({ t: 'stow', id: get().box, item, n, out }); this.sound.wood(!out) }
  private plotVerb(b: Built) { const now = this.now; return !b.crop ? 'Plantar' : ripe(b, now) ? `Cosechar ${ITEMS[b.crop].name.toLowerCase()}` : isWet(b, now) ? `Mirar cómo crece` : 'Regar' }
  private holdT = 0; private chopping = 0; private blow: { at: number; id: string } | null = null
  owns(id: ItemId) { return get().inv.some((q) => q.id === id) }
private talk(id: string) {
    const f = this.folk.get(id)!, v = VECINOS.find((q) => q.id === id)!, w = this.world!, k = w.step >= stepIndex('libre') ? 2 : w.step >= stepIndex('hogar') ? 1 : 0, L = CHARLA[v.id][k], say = (t: string) => this.story.speak(v.name, t)
    const a = this.wants(id); if (a && this.count(a.id) >= a.n) { this.send({ t: 'give', who: id }); this.actT = 0.5; this.body.gather(); return say('¡Justo lo que necesitaba! Toma, para ti.') }
    const job = FAVORS.find((q) => q.who === v.id && !w.favors.includes(q.id) && w.step >= stepIndex(q.from)), lines = [...(get().clean < 0.2 ? ['Oye, sin ofender… ¿cuánto hace que no te lavas?'] : []), ...L, ...(job ? [`${job.text}. ¿Me ayudas?`] : []), ...(a ? [`¿Me traes ${a.n} de ${ITEMS[a.id].name.toLowerCase()}? Es ${a.why}.`] : [])]
    f.said = (f.said + 1) % lines.length; say(lines[f.said]); if (job && f.said === lines.length - 1 - (a ? 1 : 0)) this.story.pinned = job.id
  }
  /** Lo que pide hoy este vecino, si aún no se lo han dado. */
  wants(id: string) { const w = this.world!; const a = ask(w.day, id as never, w.step); return a && !w.given.includes(`${w.day}:${id}`) ? a : null }
  count(id: ItemId) { return get().inv.reduce((n, k) => n + (k.id === id ? k.n : 0), 0) }
  eat(id: ItemId) { if (this.owns(id)) { this.send({ t: 'eat', id }); this.breath = 1; this.tired = false; this.sound.chew() } }
  craft(id: ItemId) { this.send({ t: 'craft', id }) }
  save() { this.send({ t: 'save' }) }
  chat(text: string) { if (text.trim()) this.send({ t: 'chat', text }) }
  setLook(look: Look, name: string) { set({ look, name }); persist('look', look); persist('name', name); this.body.setLook(look); this.send({ t: 'look', look, name: name || 'Caminante' }) }

  // ───────── Bucle ─────────
  start() { this.prev = performance.now(); const f = (t: number) => { this.raf = requestAnimationFrame(f); const dt = Math.min(0.1, (t - this.prev) / 1000); this.prev = t; if (get().screen !== 'loading' && this.view) { this.adapt(dt); this.pad.poll(dt); this.step(Math.min(dt, 0.05)); this.draw() } }; this.raf = requestAnimationFrame(f) }
  stop() { cancelAnimationFrame(this.raf) }
  /** Si el equipo no llega, engorda el píxel antes que perder fluidez. */
  private adapt(dt: number) { if (!get().settings.auto || document.hidden) return; this.slow = lerp(this.slow || dt, dt, 0.04); const bad = this.slow > 1 / 16; if ((this.hudT += dt) < (bad ? 1.2 : 3)) return; this.hudT = 0; if (this.slow <= 1 / 38) return
    // Primero se afinan las sombras; el píxel solo engorda si hace falta
    const s = this.sun.shadow; if (s.mapSize.x > 1024) { s.mapSize.set(1024, 1024); s.map?.dispose(); s.map = null } else if (this.coarse < (this.real ? 4 : 2)) { this.coarse = Math.min(4, this.coarse + (bad ? 2 : 1)); this.resize() } else if (bad && this.real) { void this.setStyle('pixel'); toast({ kind: 'note', text: 'He puesto gráficos más sencillos para que vaya fluido. Se cambia en Ajustes.' }, 6000) } }

  step(dt: number) {
    this.clock += dt; this.srvClock += dt; U.uTime.value += dt; U.uWind.value = 0.45 + 0.35 * Math.sin(this.clock * 0.23)
    const s = get(), game = s.screen === 'game' && !!this.world; this.link?.tick(dt)
    if (game && this.world) {
      this.hour += (dt * 24) / (this.world.dayMinutes * 60); if (this.hour >= 24) this.hour -= 24
      this.player(dt, !s.panel && !this.story.active); this.others(dt); this.findTarget(); this.explore(); if (this.tickN % 20 === 0) this.border()
      if (this.story.active) this.story.camera(dt); else if (this.photo.on) this.photoCam(dt); else this.follow(dt)
    } else { this.titleCam(dt); this.input.zoom = 0 }
    this.construct.now = this.now; this.swing(dt); if (game) { this.aimBuild(); { const b = get().build, q = b && !get().panel ? this.point() ?? this.pos : null; this.construct.grid(q, (x, z) => this.view.city.ground(x, z), this.view.solids.rev) } const b = get().build; this.construct.update(dt, this.pos, [this.pos, ...[...this.remotes.values()].map((q) => q.pos)], this.world!.step <= stepIndex('casa') && this.builds.count('tejado', true) < 1, !!b?.k && PIECE[b.k].layer !== 'techo' && Math.hypot(this.pos.x - (SOLAR.x0 + 3), this.pos.z - (SOLAR.z0 + 3)) < 12) }
    if ((this.holdT -= dt) <= 0) this.body.hold(null); this.chopping -= dt; if (this.blow && this.clock >= this.blow.at) { this.send({ t: 'hit', id: this.blow.id }); this.blow = null }
    this.offT -= dt; { const q = this.spear!; if ((q.t += dt * 3.6) < 1) { q.m.position.lerpVectors(q.a, q.b, q.t); q.m.position.y += Math.sin(q.t * Math.PI) * 0.5; q.m.lookAt(q.b) } else if (q.t > 5) q.m.visible = false }
    const dirty = game && get().clean < 0.22; this.flies.visible = dirty && this.body.root.visible; if (dirty) this.flies.position.copy(this.body.root.position)
    { const f = this.fishing; this.float.visible = !!f; if (f) { const bit = f.bite; f.t -= dt; if (f.t <= 0 && f.bite <= 0) { if (bit < 0) f.t = 2 + Math.random() * 4; f.bite = f.t > 0 ? 0 : 1.15; if (f.bite > 0) { this.sound.splash(); f.t = 99 } } else if (f.bite > 0 && (f.bite -= dt) <= 0) { f.t = 2 + Math.random() * 4; f.bite = 0 } this.float.position.set(f.at.x, f.at.y + (f.bite > 0 ? -0.09 : 0.02) + Math.sin(this.clock * 2.6) * 0.02, f.at.z); if (this.speed > 0.6) this.fishing = null } }
    { const f = this.focus, far = Math.hypot(f.x - this.last.x, f.z - this.last.z) > 40; this.view.city.stream(f.x, f.z, far); if (++this.tickN % 6 === 0) this.view.city.warm(f.x, f.z); this.last.copy(f) }
    this.view.city.update(dt, this.world ?? IDLE, this.clock)
    if (this.view.dirty) { this.view.dirty = false; this.view.city.setTaken(this.view.taken) }
    for (const [id, f] of this.folk) { f.body.root.visible = !this.world || (this.world.step >= stepIndex(ARRIVE[id as keyof typeof ARRIVE]) && !this.story.active); const p = f.body.root.position, d = this.world ? Math.hypot(p.x - this.pos.x, p.z - this.pos.z) : 9; f.yaw = lerpAngle(f.yaw, d < 2.6 ? Math.atan2(this.pos.x - p.x, this.pos.z - p.z) : f.base + Math.sin(this.clock * 0.3 + id.length) * 0.3, damp(4, dt)); f.body.root.rotation.y = f.yaw; f.body.update(dt, 'idle', 0, U.uNight.value > 0.6) }
    if (this.wakeR > 0) this.wakeR = Math.min(200, this.wakeR + dt * (5 + this.wakeR * 0.3)); U.uWake.value.set(PLACES.hito.x, PLACES.hito.z, this.wakeR, this.wakeR > 0 ? 1 : 0)
    this.ambience(dt); this.story.update(dt, game ? this.world : null)
    this.light(this.photo.on ? this.photo.hour : this.story.hour >= 0 ? this.story.hour : game ? this.hour : this.titleHour); this.gloom(); this.aim(); this.lamps()
    this.motes.position.copy(this.focus); if (this.tickN % 15 === 0) U.uLand.value = isCave(this.focus.x) || this.focus.x < 66 ? (this.focus.z > 700 && !isCave(this.focus.x) ? 1 : 0) : this.view.terrain.biome(Math.floor(this.focus.x), Math.floor(this.focus.z)); for (const f of this.onFrame) f()
  }
  private last = new THREE.Vector3(1e6, 0, 0); private tickN = 0
  private titleHour = 8.4

  /** Encuadre: la cámara avanza de píxel en píxel, así el dibujo no tiembla. */
  private aim() {
    const z = this.zoomNow, a = this.camera.userData.a ?? 1.6, c = this.camera, px = z / this.H; this.unit = this.H / z
    c.left = (-z * a) / 2; c.right = (z * a) / 2; c.top = z / 2; c.bottom = -z / 2; c.updateProjectionMatrix()
    const f = this.focus, x = Math.round(f.dot(RIGHT) / px) * px, y = Math.round(f.dot(UP) / px) * px, d = f.dot(BACK), at = v3().addScaledVector(RIGHT, x).addScaledVector(UP, y).addScaledVector(BACK, d)
    // El dibujo va de píxel en píxel y lo que sobra se desplaza en pantalla: la cámara se desliza sin saltos
    { const X = (x - f.dot(RIGHT)) / px * this.cssPx, Y = (f.dot(UP) - y) / px * this.cssPx; this.renderer.domElement.style.transform = `translate(${(X * this.push).toFixed(2)}px,${(Y * this.push).toFixed(2)}px) scale(${this.push.toFixed(4)})` }
    c.position.copy(at).addScaledVector(BACK, LEN); c.rotation.set(-PITCH, this.camYaw, 0, 'YXZ'); c.updateMatrixWorld()
    const s = this.sun, r = Math.min(46, Math.max(z, z * a) * 0.62 + 6), q = s.shadow.camera; if (Math.abs(q.right - r) > 0.5) { q.left = q.bottom = -r; q.right = q.top = r; q.updateProjectionMatrix() }
    const tx = (2 * r) / s.shadow.mapSize.x, L = s.position.clone().sub(s.target.position).normalize(), m = new THREE.Matrix4().lookAt(L, v3(), v3(0, 1, 0)), X = v3().setFromMatrixColumn(m, 0), Y = v3().setFromMatrixColumn(m, 1), g = at.clone(), sx = Math.round(g.dot(X) / tx) * tx - g.dot(X), sy = Math.round(g.dot(Y) / tx) * tx - g.dot(Y); g.addScaledVector(X, sx).addScaledVector(Y, sy)
    s.target.position.copy(g); s.position.copy(g).addScaledVector(L, 60); s.target.updateMatrixWorld()
    this.post.u.span.value = c.far - c.near; this.post.u.unit.value = this.unit; const S = Math.SQRT2 * Math.sin(this.camYaw), K = Math.SQRT2 * Math.cos(this.camYaw), up = clamp((f.x * S + f.z * K) / 2 - 22, -30, 48); this.post.u.pan.value.set((f.x * K - f.z * S) * 0.006, -up * 0.0085 * (17 / z) ** 0.4 - 0.02); this.view.city.px.value = this.unit; this.motePx.value = this.unit
  }
  private light(h: number) {
    const day = smooth(5.6, 7.4, h) * (1 - smooth(18.6, 20.6, h)), warm = Math.max(smooth(5.4, 6.8, h) * (1 - smooth(6.8, 9, h)), smooth(16.4, 18.6, h) * (1 - smooth(19, 20.6, h))), n = 1 - day; U.uNight.value = n
    const C = (r: number, g: number, b: number) => new THREE.Color(r, g, b), mix = (a: THREE.Color, b: THREE.Color, k: number) => a.clone().lerp(b, k)
    const sun = mix(mix(C(1, 0.94, 0.8), C(1.1, 0.7, 0.42), warm), C(0.2, 0.3, 0.6), n); U.uSunCol.value.copy(sun)
    const up = mix(mix(C(0.42, 0.43, 0.52), C(0.44, 0.37, 0.47), warm), C(0.13, 0.17, 0.4), n), l = mix(mix(C(0.46, 0.38, 0.38), C(0.42, 0.3, 0.36), warm), C(0.085, 0.11, 0.29), n), r = mix(mix(C(0.39, 0.3, 0.37), C(0.33, 0.24, 0.36), warm), C(0.06, 0.08, 0.23), n)
    U.uAmbUp.value.copy(up); U.uAmbL.value.copy(l); U.uAmbR.value.copy(r); U.uMistC.value.copy(mix(mix(C(0.5, 0.74, 0.82), C(0.86, 0.56, 0.46), warm * 0.8), C(0.045, 0.055, 0.15), n))
    const a = (clamp(h, 6, 19) - 12.5) / 6.5, d = n > 0.6 ? v3(-0.5, 0.8, 0.35) : v3(-0.5 - a * 0.12, 0.85 - Math.abs(a) * 0.32, 0.42 + a * 0.1); d.normalize(); this.sun.position.copy(this.sun.target.position).addScaledVector(d, 60); this.sun.color.copy(sun); this.sun.intensity = Math.PI * 0.92; U.uSunDir.value.copy(d)
  }
  /** Bajo tierra no hay sol ni cielo: solo lo que brilla y lo que lleves encendido. */
  private gloom() {
    const on = isCave(this.focus.x); U.uCave.value = on ? 1 : 0; if (!on) return
    U.uNight.value = 0.75; U.uSunCol.value.setRGB(0.1, 0.12, 0.2); U.uAmbUp.value.setRGB(0.1, 0.11, 0.2); U.uAmbL.value.setRGB(0.075, 0.075, 0.14); U.uAmbR.value.setRGB(0.05, 0.05, 0.11); U.uMistC.value.setRGB(0.004, 0.0035, 0.008); this.sun.color.setRGB(0.1, 0.12, 0.2)
  }
  private lamps() {
    const all = [...this.view.city.emitters(this.world ?? IDLE), ...this.construct.emitters()]; for (const b of [this.body, ...[...this.remotes.values()].map((r) => r.body), ...[...this.folk.values()].map((f) => f.body), ...this.story.bodies]) if (b.glow > 0.05 && b.root.visible) all.push({ p: b.lampAt.getWorldPosition(v3()), c: 0xffa850, i: b.glow, d: 7 })
    if (this.story.light > 0.05) all.push({ p: this.story.at, c: 0xff8a34, i: this.story.light, d: 6 })
    const f = this.focus; all.sort((a, b) => b.i / (8 + b.p.distanceToSquared(f)) - a.i / (8 + a.p.distanceToSquared(f))); this.lights.forEach((l, i) => { const e = all[i]; if (!e || e.i < 0.03) { l.intensity = 0; return } l.position.copy(e.p); l.color.setHex(e.c); l.distance = e.d; l.intensity = e.i })
  }
  draw() { const r = this.renderer; r.info.reset(); r.setRenderTarget(this.post.target); r.setClearColor(0, 0); r.clear(); r.render(this.scene, this.camera); this.post.render(r) }

  private player(dt: number, control: boolean) {
    const { input, pos, vel } = this, sc = this.view.scatter, so = this.view.solids; if (control) this.zoom = clamp(this.zoom * 1.12 ** input.zoom, 9, 30); input.look.x = input.look.y = 0
    const a = control ? input.axis() : { x: 0, y: 0, run: false }, mag = Math.min(1, Math.hypot(a.x, a.y)); this.actT = Math.max(0, this.actT - dt)
    if (this.breath <= 0) this.tired = true; if (this.breath > 0.3) this.tired = false
    const run = a.run && !this.tired && get().food > 0, ride = this.mounted !== null, want = this.actT > 0 || this.fishing && mag < 0.2 ? 0 : mag * (ride ? (a.run ? 9.6 : 6) : run ? RUN : WALK), n = Math.hypot(a.x, a.y) || 1, dx = (RIGHT.x * a.x - Math.sin(this.camYaw) * a.y) / n, dz = (RIGHT.z * a.x - Math.cos(this.camYaw) * a.y) / n, k = damp(this.grounded ? 12 : 3, dt)
    if (this.seat && mag > 0.2) { pos.copy(this.seat); this.seat = null }
    const lead = this.behind ? this.remotes.get(this.behind) : null; if (this.behind && !lead) this.behind = null
    if (this.seat || lead) { // Sentado, o agarrado detrás de quien lleva las riendas
      vel.set(0, 0, 0); if (lead) { this.yaw = lead.yaw; pos.set(lead.pos.x - Math.sin(lead.yaw) * 0.42, lead.pos.y, lead.pos.z - Math.cos(lead.yaw) * 0.42) } this.speed = lead ? lead.speed : 0; this.anim = lead ? 'ride' : 'sit'
      this.body.root.position.copy(pos); this.body.root.position.y = this.view.city.stand(pos.x, pos.z, pos.y); if (lead) this.body.root.position.y += 0.93; this.body.root.rotation.y = this.yaw; this.body.update(dt, this.anim, this.speed, this.lantern); U.uFeet.value[0].copy(pos)
      if ((this.sendT += dt) > 1 / 20) { this.sendT = 0; this.send({ t: 'move', n: this.seq++, p: [pos.x, pos.y, pos.z], yaw: this.yaw, anim: this.anim }) } return
    }
    vel.x += (dx * want - vel.x) * k; vel.z += (dz * want - vel.z) * k
    if (input.jump && this.grounded && control && this.actT <= 0) { vel.y = 5.4; this.grounded = false } input.jump = false
    const ox = pos.x, oz = pos.z; pos.x += vel.x * dt; pos.z += vel.z * dt; resolve(sc, so, pos, false, ride ? 0.42 : undefined)
    let g = groundAt(sc, so, pos.x, pos.z, pos.y); if (g === VOID) { pos.x = ox; pos.z = oz; g = groundAt(sc, so, ox, oz, pos.y) }
    if (this.grounded && pos.y - g < STEP + 0.05) pos.y += (g - pos.y) * damp(18, dt); else { this.grounded = false; vel.y -= 16 * dt; pos.y += vel.y * dt; if (pos.y <= g) { pos.y = g; this.grounded = true; if (vel.y < -4) this.foot(true); vel.y = 0 } }
    const real = Math.hypot(pos.x - ox, pos.z - oz) / Math.max(dt, 1e-4); this.speed = lerp(this.speed, real, damp(14, dt)); this.breath = clamp(this.breath + dt * (run && !ride && this.speed > 3.6 ? -0.045 * (get().rest < 0.15 ? 2 : 1) : (mag ? 0.09 : 0.2) * (get().food < 0.2 || get().rest < 0.15 ? 0.4 : 1)), 0, 1)
    if (mag && want > 0) this.yaw = lerpAngle(this.yaw, Math.atan2(dx, dz), damp(14, dt))
    this.anim = ride ? 'ride' : this.fishing ? 'fish' : !this.grounded ? 'air' : this.chopping > 0 ? 'chop' : this.actT > 0 ? 'gather' : this.speed > 3.9 ? 'run' : this.speed > 0.25 ? 'walk' : 'idle'
    if (this.grounded) { this.stepD += this.speed * dt; if (this.stepD > (ride ? 1.9 : this.anim === 'run' ? 1.5 : 1)) { this.stepD = 0; this.foot(this.anim === 'run') } }
    if (this.fishing) { this.body.hold('cana'); this.holdT = 0.3 }
    this.body.root.position.copy(pos); if (this.grounded) this.body.root.position.y = this.view.city.stand(pos.x, pos.z, pos.y); if (ride) this.body.root.position.y += 0.93; this.body.root.rotation.y = this.yaw; this.body.update(dt, this.anim, this.speed, this.lantern); U.uFeet.value[0].copy(pos)
    if ((this.sendT += dt) > 1 / 20) { this.sendT = 0; this.send({ t: 'move', n: this.seq++, p: [pos.x, pos.y, pos.z], yaw: this.yaw, anim: this.anim }) }
  }
  private foot(run: boolean) { const t = this.view.terrain.type(this.pos.x, this.pos.z); this.sound.step(t === T.agua ? 'agua' : t === T.madera || this.pos.y > this.view.terrain.height(this.pos.x, this.pos.z) + 0.3 ? 'madera' : t === T.losa ? 'piedra' : 'hierba', run) }

  private others(dt: number) {
    const at = this.srvClock - 0.14; let i = 1
    const pair = <X extends { t: number }>(b: X[]): [X, X, number] | null => { if (!b.length) return null; let j = b.length - 1; while (j > 0 && b[j - 1].t > at) j--; const q = b[j], p = b[Math.max(0, j - 1)]; return [p, q, q.t > p.t ? clamp((at - p.t) / (q.t - p.t), 0, 1) : 1] }
    const list: { id: string; name: string; dist: number }[] = []
    for (const r of this.remotes.values()) {
      const c = pair(r.buf); if (c) { const [a, b, t] = c, ox = r.pos.x, oz = r.pos.z; r.pos.set(lerp(a.p[0], b.p[0], t), lerp(a.p[1], b.p[1], t), lerp(a.p[2], b.p[2], t)); r.yaw = lerpAngle(a.yaw, b.yaw, t); r.speed = lerp(r.speed, Math.min(9, Math.hypot(r.pos.x - ox, r.pos.z - oz) / Math.max(dt, 1e-3)), damp(9, dt)) }
      r.body.root.position.copy(r.pos); if (r.state.anim !== 'air') r.body.root.position.y = this.view.city.stand(r.pos.x, r.pos.z, r.pos.y); if (r.state.anim === 'ride') r.body.root.position.y += 0.93; r.body.root.rotation.y = r.yaw; r.body.update(dt, r.state.anim, r.speed, r.state.lantern); if (i < 4) U.uFeet.value[i++].copy(r.pos); list.push({ id: r.state.id, name: r.state.name, dist: Math.round(r.pos.distanceTo(this.pos)) })
    }
    while (i < 4) U.uFeet.value[i++].set(0, -99, 0)
    if (JSON.stringify(list) !== JSON.stringify(get().mates)) set({ mates: list })
    for (const b of this.beasts.values()) { const c = pair(b.buf); if (!c) continue; const [p, q, t] = c, R = b.body.root; R.position.set(lerp(p.s.p[0], q.s.p[0], t), lerp(p.s.p[1], q.s.p[1], t), lerp(p.s.p[2], q.s.p[2], t)); R.rotation.y = lerpAngle(p.s.yaw, q.s.yaw, t); const c2 = q.s, rider = c2.rider ? (c2.rider === this.me ? (this.mounted !== null ? { pos: this.pos, yaw: this.yaw, speed: this.speed } : null) : this.remotes.get(c2.rider)) : null; if (rider) { R.position.copy(rider.pos); R.rotation.y = rider.yaw } R.position.y = this.view.city.stand(R.position.x, R.position.z, R.position.y); b.body.tame(!!c2.owner); b.body.update(dt, rider ? rider.speed : lerp(p.s.speed, q.s.speed, t), !rider && q.s.graze); R.position.y += b.body.bob }
  }
  mates() { return [...this.remotes.values()].map((r) => ({ name: r.state.name, pos: r.pos, lantern: r.state.lantern, body: r.body })) }
  *prey() { for (const b of this.beasts.values()) { const c = b.buf.at(-1)?.s; if (c && (c.kind === 'conejo' || c.kind === 'perdiz' || c.kind === 'jabali')) yield { kind: c.kind, p: b.body.root.position } } }

  private findTarget() {
    const s = get(); if (s.panel || s.build || this.story.active) { this.target = null; if (s.prompt) set({ prompt: null }); return }
    if (this.fishing) { this.target = { kind: 'reel', id: '', what: this.fishing.bite > 0 ? '¡Tira!' : 'Recoger la caña' }; if (s.prompt?.text !== this.target.what) set({ prompt: { key: 'E', text: this.target.what } }); return }
    if (this.mounted !== null || this.behind || this.seat) { const what = this.seat ? 'Levantarte' : 'Bajar del caballo'; this.target = { kind: 'off', id: '', what }; if (s.prompt?.text !== what) set({ prompt: { key: 'E', text: what } }); return }
    const p = this.pos, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), w = this.world!; let best = 1e9, t: typeof this.target = null
    const score = (x: number, y: number, z: number, r: number) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); return d > r || Math.abs(y - p.y) > 1.9 ? 1e9 : d - ((dx * fx + dz * fz) / Math.max(d, 0.2)) * 0.9 }
    const put = (v: number, x: NonNullable<typeof t>) => { if (v < best && v < 1e6) { best = v; t = x } }, dark = isLate(this.hour, w.step), T0 = this.view.terrain
    for (const o of this.spots) if ((o.id !== 'faro' || w.obras.includes('faro'))) put(score(o.x, o.y, o.z, o.r) - 0.5, { kind: 'use', id: o.id, what: { faro: w.faro ? 'Mirar el faro' : 'Encender el faro', caja: w.chest ? 'Mirar en la caja' : 'Abrir la caja de Vera', restos: 'Leer el cuaderno de Vera' }[o.id] })
    for (const o of OBRAS) if (!w.obras.includes(o.id) && w.step >= stepIndex(o.from as never)) put(score(o.x, T0.height(o.x, o.z), o.z, o.r) - 0.6, { kind: 'obra', id: o.id, what: o.verb })
    for (const b of this.builds.all.values()) { const what = ({ hoguera: 'Cocinar', chimenea: 'Cocinar', horno: 'Cocinar', colmena: 'Coger miel', estanque: 'Lavarte', mesa: 'Usar la mesa de trabajo', tienda: dark ? 'Dormir hasta mañana' : 'Descansar hasta la noche', cama: dark ? 'Dormir hasta mañana' : 'Descansar hasta la noche', bancal: 'Cosechar', cocina: 'Cocinar', despensa: 'Abrir la despensa', baul: 'Abrir el baúl', gallinero: 'Coger huevos', secadero: b.crop ? 'Recoger la cecina' : 'Colgar carne', barril: 'Llenar la regadera', huerto: b.k === 'huerto' ? this.plotVerb(b) : '', tina: 'Lavarte', fuente: 'Lavarte', silla: 'Sentarte', banco: 'Sentarte', campana: 'Tocar la campana', reloj: 'Mirar la hora' } as Partial<Record<PieceId, string>>)[b.k]; if (!what) continue; const c = centerOf(b); put(score(c[0], T0.height(c[0], c[1]), c[1], PIECE[b.k].w || PIECE[b.k].d ? 2.1 : b.k === 'huerto' ? 1.35 : 1.6) + (what === 'Mirar cómo crece' ? 0.8 : 0), { kind: 'piece', id: b.id, what }) }
    if (this.chopping < -0.1 || this.target?.kind === 'hit') for (const k of ['olmo', 'roca', 'cristal', 'veta'] as const) for (const d of this.view.city.standing(k)) if (Math.abs(d.x - p.x) < 2 && Math.abs(d.z - p.z) < 2) put(score(d.x, d.y, d.z, 1.65) + 0.25, { kind: 'hit', id: d.id, what: k === 'olmo' ? 'Talar' : k === 'cristal' ? 'Picar el cristal' : k === 'veta' ? 'Picar la veta' : 'Picar' })
    const spear = this.owns('lanza'); for (const [id, b] of this.beasts) { const c = b.buf.at(-1)?.s, q = b.body.root.position; if (!c) continue
      if (c.kind === 'cabra') put(score(q.x, q.y, q.z, 1.6), { kind: 'beast', id: String(id), what: 'Acariciar' })
      else if (c.kind === 'caballo') put(score(q.x, q.y, q.z, 2.5) - 0.3, { kind: 'beast', id: String(id), what: c.owner ? (c.rider ? 'Subir detrás' : 'Montar') : (c.trust ?? 0) < 3 ? `Darle bayas (${c.trust ?? 0} de 3)` : 'Echarle el lazo' })
      else if (spear) { const v = score(q.x, q.y, q.z, 6.2); if (v < 1e6) put(v * 0.25 + 0.75, { kind: 'beast', id: String(id), what: `Cazar ${{ conejo: 'conejo', perdiz: 'perdiz', jabali: 'jabalí' }[c.kind]}` }) } }
    if (this.shore(1.85) && this.owns('regadera') && s.water < CAN && w.step !== stepIndex('lavar')) put(1.1, { kind: 'water', id: 'llenar', what: 'Llenar la regadera' })
    else if (this.shore(1.85)) put(w.step === stepIndex('lavar') ? -1 : 1.15, { kind: 'water', id: s.clean > 0.6 && this.owns('cana') && w.step !== stepIndex('lavar') ? 'pescar' : 'lavar', what: s.clean > 0.6 && this.owns('cana') && w.step !== stepIndex('lavar') ? 'Pescar' : 'Lavarte' })
    for (const [id, m] of this.remotes) put(score(m.pos.x, m.pos.y, m.pos.z, 1.5) + 0.3, { kind: 'five', id, what: `Chocar los cinco con ${m.state.name}` })
    for (const v of VECINOS) { if (w.step < stepIndex(ARRIVE[v.id])) continue; const q = score(v.x, this.view.terrain.height(v.x, v.z) + 0.5, v.z, 1.7); if (q < best) { best = q; t = { kind: 'talk', id: v.id, what: (() => { const a = this.wants(v.id); return a && this.count(a.id) >= a.n ? `Dar ${a.n} de ${ITEMS[a.id].name.toLowerCase()} a ${v.name}` : `Hablar con ${v.name}` })() } } }
    for (const c of chests(T0, p.x, p.z)) if (!w.found.includes(`c${c.key.slice(1)}`)) put(score(c.x, T0.height(c.x, c.z), c.z, 2.4) - 1.2, { kind: 'loot', id: c.key, what: 'Abrir el cofre' })
    const under = T0.caveAt(p.x, p.z); if (under) { const [x, z] = under.entry; put(score(x, T0.height(x, z), z, 2.4) - 1.6, { kind: 'cave', id: '', what: 'Salir de la cueva' }); if (under.mural) { const [a, b] = under.mural; put(score(a, T0.height(a, b), b, 2.2) - 0.5, { kind: 'mural', id: '', what: 'Mirar la pintura' }) } }
    else for (const z of T0.zones(p.x, p.z)) { if (z.id === 'cueva') { const [a, b] = mouthOf(z); put(score(a, T0.height(a, b), b, 2.4) - 2.6, { kind: 'cave', id: '', what: 'Entrar en la cueva' }) } else if (z.id === 'gigante') put(score(z.x, T0.height(z.x, z.z + 1.6), z.z + 1.6, 2.4) - 2.2, { kind: 'look', id: `gigante|${z.key}`, what: 'Trepar y mirar lejos' }); else if (z.id === 'menhires') put(score(z.x, T0.height(z.x, z.z), z.z, 2.8) - 2.2, { kind: 'look', id: `menhires|${z.key}`, what: 'Escuchar las piedras' }) }
    for (const q of this.view.scatter.near(p.x, p.z, 1.5)) { if (!PICKABLE.has(q.kind) || this.view.taken.has(q.id)) continue; const v = score(q.x, q.y, q.z, 1.35); if (v < best) { best = v; t = { kind: 'pick', id: q.id, what: PICK_VERB[q.kind] } } }
    this.target = t; const text = t?.what ?? null; if (text !== (s.prompt?.text ?? null)) set({ prompt: text ? { key: 'E', text } : null })
  }

  /** Punto de agua más cercano dentro de ese radio. */
  private shore(r: number): THREE.Vector3 | null { const t = this.view.terrain, p = this.pos; let b: THREE.Vector3 | null = null, bd = r; for (let a = -Math.ceil(r); a <= r; a++) for (let c = -Math.ceil(r); c <= r; c++) { const x = Math.floor(p.x) + a + 0.5, z = Math.floor(p.z) + c + 0.5, d = Math.hypot(x - p.x, z - p.z); if (d < bd && d > 0.5 && t.type(x, z) === T.agua && Math.abs(t.height(x, z) - p.y) < 1.2) { bd = d; b = v3(x, t.height(x, z), z) } } return b }

  // ───────── Cámara ─────────
  private follow(dt: number, snap = false) { this.push = 1; const k = snap ? 1 : damp(5, dt), p = this.pos, lead = 0.28; this.focus.x += (p.x + this.vel.x * lead - this.focus.x) * k; this.focus.z += (p.z + this.vel.z * lead - this.focus.z) * k; this.focus.y += (p.y + 1.4 - this.focus.y) * (snap ? 1 : damp(4, dt)); this.zoomNow += (this.zoom - this.zoomNow) * (snap ? 1 : damp(6, dt)); if (Math.abs(this.zoom - this.zoomNow) < 0.02) this.zoomNow = this.zoom }
  snapCam() { this.follow(0, true) }
  frame(p: THREE.Vector3, z: number, wide = z) { if (this.real) wide = z; this.focus.copy(p); this.push = wide / z; this.zoomNow = wide * Math.max(1, Math.min(1.45, 0.95 / (this.camera.userData.a ?? 1.6))) }
  private photoCam(dt: number) { this.push = 1; const a = this.input.axis(), v = (a.run ? 16 : 7) * dt, c = this.photo.pos; c.addScaledVector(RIGHT, a.x * v - this.input.look.x * 0.02).addScaledVector(v3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)), a.y * v * 1.6 + this.input.look.y * 0.03); this.input.look.x = this.input.look.y = 0; c.x = clamp(c.x, this.pos.x - 60, this.pos.x + 60); c.z = clamp(c.z, this.pos.z - 60, this.pos.z + 60); this.photo.zoom = clamp(this.photo.zoom * 1.12 ** this.input.zoom, 5, 60); this.input.zoom = 0; this.focus.copy(c); this.zoomNow = this.photo.zoom }
  private titleCam(dt: number) {
    this.push = 1; const t = this.clock, b = this.body, a = this.camera.userData.a ?? 1.6, look = this.titleView === 'look', y = this.view.terrain.height(37.5, 34.5), wide = a > 1.1
    b.root.position.set(37.5, y, 34.5); this.lookTurn += (this.lookYaw - this.lookTurn) * damp(6, dt); b.root.rotation.y = look ? 0.8 + this.lookTurn + Math.sin(t * 0.5) * 0.14 : 0.6; b.update(dt, 'idle', 0, false)
    const to = look ? v3(37.5, y + (this.lookNear ? 1.05 : 0.75), 34.5).addScaledVector(RIGHT, wide ? (this.lookNear ? -0.55 : -0.95) : 0).addScaledVector(UP, wide ? 0 : this.lookNear ? -0.8 : -1.3) : v3(49, 9.5, 18.5).addScaledVector(RIGHT, wide ? -7 : 0)
    const z = look ? (this.lookNear ? (wide ? 2.1 : 3.3) : wide ? 3.6 : 5) : wide ? 25 : 32, k = this.titled ? damp(3, dt) : 1; this.titled = true; this.focus.lerp(to, k); this.zoomNow += (z - this.zoomNow) * k; if (this.focus.distanceTo(to) < 0.03 && Math.abs(z - this.zoomNow) < 0.03) { this.focus.copy(to); this.zoomNow = z }
  }
  private titled = false; private cssPx = 1
  /** Acercamiento de cine: se amplía la imagen ya dibujada, para que los píxeles no hiervan. */
  push = 1
  private motePx = { value: 24 }

  private dust() {
    const n = 260, g = new THREE.BufferGeometry(), f = (k: number) => new THREE.Float32BufferAttribute(Float32Array.from({ length: n * k }, () => Math.random()), k); g.setAttribute('position', f(3)); g.setAttribute('aR', f(4))
    const p = new THREE.Points(g, glowMat(`attribute vec4 aR; uniform float uTime,uNight,uLand,uPx; out float a; out vec3 col; void main(){ float L=floor(uLand+.5), T=uTime; vec3 B=vec3(34.,11.,34.), v=vec3(.3+aR.x*.4,-.08,.12); a=step(aR.y,.12); col=vec3(1.,.96,.78); float sz=.05;
        if(abs(L-1.)<.1){ v=vec3(.5+aR.x*.5,-1.1-aR.z*.7,.3); a=step(aR.y,.85); col=vec3(.95,.98,1.1); sz=.06+aR.w*.05; } // nieve
        else if(abs(L-2.)<.1){ v=vec3(.6+aR.x*.7,-.55-aR.z*.35,.3); a=step(aR.y,.42); col=mix(vec3(.85,.32,.06),vec3(.95,.6,.12),aR.w); sz=.11; } // hojas
        else if(abs(L-3.)<.1){ v=vec3(.7,-.05,.4); a=step(aR.y,.3); col=mix(vec3(1.,.97,.9),vec3(1.,.55,.6),step(.6,aR.w)); sz=.08; } // pétalos
        else if(abs(L-5.)<.1){ v=vec3(1.6+aR.x,0.,.7); a=step(aR.y,.3); col=vec3(.9,.56,.34); sz=.045; } // polvo
        else if(abs(L-6.)<.1){ v=vec3(.1,.22+aR.z*.2,.06); a=step(aR.y,.5)*(.4+.6*step(.0,sin(T*(1.+aR.x)+aR.w*40.))); col=vec3(.3,1.2,.85)*(1.+uNight); sz=.06; } // esporas
        else if(uNight>.5){ v*=.25; a=pow(max(sin(T*(.8+aR.x)+aR.w*40.),0.),3.)*step(aR.y,.3); col=vec3(1.6,1.8,.4); sz=.08; } // luciérnagas
        vec3 q=position*B+v*T+vec3(sin(T*(.8+aR.y)+aR.z*30.)*.5,sin(T*(.3+aR.y)+aR.w*30.)*.35,cos(T*(.6+aR.x)+aR.w*20.)*.4); vec3 w=modelMatrix[3].xyz; q=w+mod(q-w,B)-B*.5; if(L>.5&&L<5.5) col*=mix(1.,.28,uNight); gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); gl_PointSize=max(1.5,uPx*sz); }`, 'in float a; in vec3 col; void main(){ if(a<.3) discard; o0=vec4(col,1.); o1=vec4(0.); }', { uPx: this.motePx }, THREE.NormalBlending)); p.frustumCulled = false; return p
  }
  private ambience(dt: number) {
    const p = get().screen === 'game' ? this.pos : this.focus, t = this.view.terrain, C = PLACES.camp, near = this.construct.fires().reduce((m, f) => Math.min(m, Math.hypot(f.x - p.x, f.z - p.z)), 99), E = PLACES.estanque
    this.sound.update(dt, { forest: t.forest(p.x, p.z), cave: isCave(p.x) ? 1 : 0, shore: isCave(p.x) ? 40 : Math.min(40, Math.hypot(p.x - E.x, p.z - E.z) * 4), height: Math.max(0, p.y) * 4, hour: this.hour, wind: U.uWind.value, fire: Math.max(smooth(8, 1.2, near), this.world?.obras.includes('plaza') ? smooth(9, 1.5, Math.hypot(p.x - C.x, p.z - C.z)) : 0), indoor: isCave(p.x) ? 1.3 : this.construct.inside ? 0.6 : 0 })
    this.sound.mood(get().screen !== 'game' ? 'hogar' : U.uNight.value > 0.55 ? 'noche' : this.construct.inside || (this.world && this.world.step >= stepIndex('hogar') && Math.hypot(p.x - 54, p.z - 26) < 9) ? 'hogar' : 'camino')
    if ((this.clock * 2) % 1 < dt * 2) { const h = Math.floor(this.hour), s = get(); if (h !== s.hour || this.world?.day !== s.day || Math.abs(s.breath - this.breath) > 0.02) set({ hour: h, day: this.world?.day ?? 1, breath: this.breath }) }
  }

  // ───────── Mapa ─────────
  private loadMap(id: string): number[] { try { return JSON.parse(localStorage.getItem('terrazas.mapa2.' + id) ?? '[]') } catch { return [] } }
  private explore() { const n = this.explored.size, cx = Math.floor(this.pos.x / 4), cz = Math.floor(this.pos.z / 4), r = 5; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (a * a + b * b <= r * r + 1) this.explored.add((cz + b + 32768) * 65536 + cx + a + 32768); if (this.explored.size > n && this.world && (this.mapN += this.explored.size - n) > 14) { this.mapN = 0; try { localStorage.setItem('terrazas.mapa2.' + this.world.id, JSON.stringify([...this.explored])) } catch { /* dura esta sesión */ } } }
  private mapN = 0
  /** ¿Has pasado por aquí? El mapa se apunta en cuadros de 4 m. */
  known(x: number, z: number) { return this.explored.has((Math.floor(z / 4) + 32768) * 65536 + Math.floor(x / 4) + 32768) }
  /** Camino andando hasta un punto, celda a celda. */
  way(x: number, z: number) { return travel(this.view.terrain, this.view.solids, [this.pos.x, this.pos.z], [x, z]) }
  get stats() { return { anim: this.anim, ...this.renderer.info.render } }
}
