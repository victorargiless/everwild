import type { Game } from './Game'
import { Direct } from './Hid'
import { get, set, toast, type Panel } from './store'

/** Botones de la disposición estándar, que comparten los mandos de Xbox, PlayStation y casi todos los demás. */
const B = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 } as const
export type Name = keyof typeof B
/** De dónde sale un botón: un botón numerado, o un eje que se aparta de su reposo (gatillos y crucetas de algunos mandos). */
type Src = { b: number } | { a: number; v: number; r: number }
/** Lo que aprende la configuración a mano. Palancas: eje y sentido. */
export interface PadMap { keys: Partial<Record<Name, Src>>; axes: ([number, number] | null)[] }
/** Los de PlayStation sin controlador llegan en su orden de fábrica, con la cruceta en un solo eje. */
const RAW = { x: 0, a: 1, b: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, l3: 10, r3: 11 } as const
const HAT: [number, Name[]][] = [[-1, ['up']], [-0.714, ['up', 'right']], [-0.429, ['right']], [-0.143, ['down', 'right']], [0.143, ['down']], [0.429, ['down', 'left']], [0.714, ['left']], [1, ['up', 'left']]]
/** Lo que pide la configuración, en orden. */
export const LEARN: [Name | 0 | 1 | 2 | 3, string][] = [['a', '✕'], ['b', '○'], ['x', '□'], ['y', '△'], ['lb', 'L1'], ['rb', 'R1'], ['lt', 'L2'], ['rt', 'R2'], ['back', 'Share o Create'], ['start', 'Options'], ['up', 'Cruceta arriba'], ['down', 'Cruceta abajo'], ['left', 'Cruceta izquierda'], ['right', 'Cruceta derecha'], [0, 'Palanca izquierda, hacia la derecha'], [1, 'Palanca izquierda, hacia abajo'], [2, 'Palanca derecha, hacia la derecha'], [3, 'Palanca derecha, hacia abajo']]
export type PadKind = '' | 'xbox' | 'ps'
/** Cómo se llama cada botón en el mando que se está usando. */
export const PAD_KEY: Record<'xbox' | 'ps', Record<'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'lt' | 'rt' | 'start' | 'back', string>> = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', start: '≡', back: '⧉' },
  ps: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', start: 'Options', back: 'Create' },
}
const TABS: Panel[] = ['mochila', 'fabricar', 'construir', 'historia'], DEAD = 0.22
const dead = (x: number, y: number): [number, number] => { const l = Math.hypot(x, y); if (l < DEAD) return [0, 0]; const k = Math.min(1, (l - DEAD) / (0.95 - DEAD)) / l; return [x * k, y * k] }

/** Mando: se mira en cada fotograma. En el juego manda sobre el personaje; en los menús, mueve la selección. */
export class Pad {
  private was = new Set<Name>(); private moving = false; private held = 0; private dir = ''
  constructor(private g: Game) {
    const off = () => { if (get().pad) { set({ pad: '' }); delete document.documentElement.dataset.pad } }
    addEventListener('keydown', (e) => { if (e.isTrusted) off() }); addEventListener('mousemove', (e) => { if (e.isTrusted && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) off() }); addEventListener('pointerdown', (e) => { if (e.isTrusted) off() })
  }
  /** Los símbolos los elige la persona: Windows suele presentar los mandos de PlayStation como si fueran de Xbox. */
  private get kind(): PadKind { return get().settings.buttons ?? 'ps' }
  /** Un toque de vibración, si el mando sabe. */
  buzz(force: number, ms: number) { if (!get().pad) return; const p = this.now() as (Gamepad & { vibrationActuator?: { playEffect(t: string, o: object): Promise<unknown> } }) | null; p?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: force, weakMagnitude: force * 0.6 }).catch(() => {}) }
  private asked = false; private at = -1; readonly direct = new Direct()
  /** El mando que se está tocando; si no se toca ninguno, el último. */
  now(): Gamepad | null {
    let L: Gamepad[] = []; try { L = [...navigator.getGamepads()].filter((p): p is Gamepad => !!p?.connected) } catch { /* este navegador no deja */ } if (this.direct.pad) L.push(this.direct.pad)
    const hot = L.find((p) => p.buttons.some((b) => b.pressed)); if (hot) this.at = hot.index; return L.find((p) => p.index === this.at) ?? L.find((p) => p.mapping === 'standard') ?? L[0] ?? null
  }
  // ───────── De qué fiarse ─────────
  /** Lo que se sabe de cada mando: valores vistos en cada eje, su centro, la cruceta en reposo y los botones que llegaron ya apretados. */
  private known = new Map<string, { vals: Set<number>[]; mid: number[]; last: number[]; since: number[]; hat: number | null; jam: Set<number>; fresh: boolean }>()
  private learn(p: Gamepad) {
    const key = `${p.index}:${p.id}`; let k = this.known.get(key); if (!k) this.known.set(key, (k = { vals: [], mid: [], last: [], since: [], hat: null, jam: new Set(), fresh: true })); const K = k, t = performance.now()
    if (!p.timestamp) return K
    if (K.fresh) { K.fresh = false; p.buttons.forEach((b, i) => { if (b.pressed) K.jam.add(i) }) }
    for (const i of K.jam) if (!p.buttons[i]?.pressed) K.jam.delete(i)
    p.axes.forEach((v, i) => { (K.vals[i] ??= new Set()).size < 8 && K.vals[i].add(Math.round(v * 40)); if (Math.abs(v - (K.last[i] ?? 9)) > 0.025) { K.last[i] = v; K.since[i] = t } else if (t - K.since[i] > 600 && Math.abs(v) < 0.4) K.mid[i] = v })
    const h = p.axes[9]; if (h !== undefined && K.hat === null && h !== 0) K.hat = h; return K
  }
  /** Traduce lo que manda el mando a nuestros botones, sea cual sea su orden. */
  read(p: Gamepad): { on: Set<Name>; l: [number, number]; r: [number, number] } {
    const K = this.learn(p), on = new Set<Name>(), ax = (i: number) => p.axes[i] ?? 0, down = (i: number) => { const q = p.buttons[i]; return !!q && !K.jam.has(i) && (q.pressed || q.value > 0.45) }
    // Una palanca de verdad pasa por muchos valores. Un eje clavado en un extremo, no: ese no cuenta
    const st = (i: number, sure = false) => { const v = ax(i), m = K.mid[i] ?? 0; return !sure && (K.vals[i]?.size ?? 0) < 4 ? 0 : Math.max(-1, Math.min(1, (v - m) / (1 - Math.abs(m)))) }, own = get().settings.padMap?.[p.id]
    if (own) {
      for (const [n, q] of Object.entries(own.keys) as [Name, Src][]) if ('b' in q ? down(q.b) : Math.abs(q.r) > 1.05 ? Math.abs(ax(q.a) - q.v) < 0.3 : (ax(q.a) - q.r) / (q.v - q.r) > 0.4) on.add(n)
      const A = own.axes.map((q) => (q ? st(q[0], true) * q[1] : 0)); return { on, l: dead(A[0] ?? 0, A[1] ?? 0), r: dead(A[2] ?? 0, A[3] ?? 0) }
    }
    if (p.mapping === 'standard') { for (const [n, i] of Object.entries(B) as [Name, number][]) if (down(i)) on.add(n); return { on, l: dead(st(0), st(1)), r: dead(st(2), st(3)) } }
    for (const [n, i] of Object.entries(RAW) as [Name, number][]) if (down(i)) on.add(n)
    if (p.axes.length > 9) { const h = Math.abs(ax(9) - (K.hat ?? 9)) < 0.06 ? null : HAT.find(([v]) => Math.abs(ax(9) - v) < 0.06); h?.[1].forEach((n) => on.add(n)) } else ([['up', 14], ['down', 15], ['left', 16], ['right', 17]] as [Name, number][]).forEach(([n, i]) => { if (down(i)) on.add(n) })
    return { on, l: dead(st(0), st(1)), r: p.axes.length > 5 ? dead(st(2), st(5)) : dead(st(2), st(3)) }
  }

  // ───────── Configurar a mano ─────────
  learning = false; private rest: number[] = []; private lock = true
  /** Empieza a escuchar: guarda cómo están los ejes en reposo. */
  listen(on: boolean) { this.learning = on; this.rest = [...(this.now()?.axes ?? [])]; this.lock = true }
  /** Lo primero que se mueva desde el reposo, o null. Hay que soltar entre uno y otro. */
  heard(axis: boolean): Src | null {
    const p = this.now(); if (!p) return null; if (this.rest.length !== p.axes.length) this.rest = [...p.axes]
    const b = p.buttons.findIndex((q) => q.pressed || q.value > 0.6), a = p.axes.findIndex((v, i) => Math.abs(v - (this.rest[i] ?? 0)) > 0.6), still = b < 0 && !p.axes.some((v, i) => Math.abs(v - (this.rest[i] ?? 0)) > 0.25)
    if (this.lock) { if (still) this.lock = false; return null }
    const got: Src | null = !axis && b >= 0 ? { b } : a >= 0 && Math.abs(p.axes[a] - (this.rest[a] ?? 0)) > 0.75 ? { a, v: p.axes[a], r: this.rest[a] } : null; if (got) this.lock = true; return got
  }

  poll(dt: number) {
    const p = this.now(), { input } = this.g; if (!p) { if (this.moving) { this.moving = false; input.move = { x: 0, y: 0 } } return }
    if (this.learning) { this.was = new Set(Object.keys(B) as Name[]); return }
    const { on, l: [lx, ly], r: [rx, ry] } = this.read(p), hit = (n: Name) => on.has(n) && !this.was.has(n)
    if (on.size || lx || ly || rx || ry) { const k = this.kind; if (get().pad !== k) { set({ pad: k }); document.documentElement.dataset.pad = k } }
    // Con el mando también hay que encender el sonido. Si el navegador no lo da por bueno, se pide un clic, una sola vez
    if (on.size && !this.was.size && !this.g.sound.ready) { this.g.sound.start(); if (!this.asked) { this.asked = true; setTimeout(() => { if (!this.g.sound.ready) toast({ kind: 'note', text: 'Haz un clic con el ratón o pulsa una tecla para activar el sonido.' }, 9000) }, 900) } }
    if (get().pad) { const s = get(); s.screen === 'game' && !s.panel ? this.play(hit, on, lx, ly, rx, ry, dt) : s.screen !== 'loading' && this.menu(hit, on, lx, ly, dt) }
    this.was = on
  }
  private stick(x: number, y: number) { if (x || y) this.moving = true; else if (!this.moving) return; else this.moving = false; this.g.input.move = { x, y: -y } }

  private play(hit: (n: Name) => boolean, on: Set<Name>, lx: number, ly: number, rx: number, ry: number, dt: number) {
    const { g } = this, { input } = g, key = input.onKey, s = get(), el = document.activeElement as HTMLElement | null; if (el && el !== document.body) el.blur()
    if (g.story.active) { this.stick(0, 0); if (hit('a') || hit('b') || hit('start')) key('Escape'); return }
    // A medio gas se anda; con el gatillo derecho, se corre
    const k = on.has('rt') ? 1 / Math.max(0.01, Math.hypot(lx, ly)) : 0.9; this.stick(lx || ly ? lx * k : 0, lx || ly ? ly * k : 0)
    if (hit('lb')) g.spin(-1); if (hit('rb')) g.spin(1); if (hit('start') && !s.build) return key('Escape')
    if (s.build) {
      const m = input.mouse; if (rx || ry) { if (!m.on) { m.x = 0; m.y = 0; m.on = true } m.x = Math.max(-0.95, Math.min(0.95, m.x + rx * dt * 0.75)); m.y = Math.max(-0.9, Math.min(0.9, m.y - ry * dt * 1.2)) } else if (lx || ly) m.on = false
      if (hit('a')) g.place(); m.down = on.has('a') && !!s.build.k; if (hit('x')) key('KeyR'); if (hit('y')) key('KeyC'); if (hit('lt')) g.startBuild(null); if (hit('back')) key('KeyB'); if (hit('b')) { m.down = m.on = false; key('Escape') } return
    }
    input.zoom += ry * dt * 6
    if (hit('a')) { if (s.prompt) key('KeyE'); else input.jump = true } if (hit('b')) input.jump = true; if (hit('x')) { input.mouse.on = false; key('KeyB') } if (hit('y')) key('Tab'); if (hit('back')) key('KeyM')
    if (hit('lt')) key('KeyQ'); if (hit('up') || hit('r3')) key('KeyF'); if (hit('down')) key('KeyG'); if (hit('left')) key('KeyJ'); if (hit('right')) key('KeyP')
  }

  // ───────── Menús ─────────
  private seen(e: HTMLElement) {
    const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || (e as HTMLButtonElement).disabled || getComputedStyle(e).visibility === 'hidden') return false
    const h = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))); if (h && r.top + r.height / 2 >= 0 && r.top + r.height / 2 <= innerHeight && (h === e || e.contains(h) || h.contains(e) && h.tagName === 'LABEL')) return true
    for (let q = e.parentElement; q; q = q.parentElement) if (q.scrollHeight > q.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(q).overflowY)) return true; return false
  }
  private items() { return [...document.querySelectorAll<HTMLElement>('#ui button,#ui a[href],#ui input,#ui select')].filter((e) => this.seen(e)) }
  private focus(e: HTMLElement) { e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }
  private step(d: 'up' | 'down' | 'left' | 'right') {
    const at = document.activeElement as HTMLInputElement | null, L = this.items(); if (!L.length) return
    if (!at || !L.includes(at)) return this.focus(L.find((e) => e.closest('.menu,.go')) ?? L[0])
    if (at.type === 'range' && (d === 'left' || d === 'right')) { const n = +at.value + (d === 'right' ? 1 : -1) * Math.max(+at.step || 1, (+at.max - +at.min) / 20); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(at, String(Math.max(+at.min, Math.min(+at.max, n)))); at.dispatchEvent(new Event('input', { bubbles: true })); return }
    const a = at.getBoundingClientRect(), v = d === 'up' || d === 'down', s = d === 'up' || d === 'left' ? -1 : 1; let best: HTMLElement | null = null, bd = 1e9
    for (const e of L) { if (e === at) continue; const r = e.getBoundingClientRect(), main = v ? (s > 0 ? r.top - a.bottom : a.top - r.bottom) : s > 0 ? r.left - a.right : a.left - r.right; if (main < -6) continue
      const gap = v ? Math.max(0, r.left - a.right, a.left - r.right) : Math.max(0, r.top - a.bottom, a.top - r.bottom), off = v ? Math.abs(r.left - a.left) : Math.abs(r.top + r.height / 2 - a.top - a.height / 2), q = Math.max(0, main) + gap * 3 + off * 0.25; if (q < bd) { bd = q; best = e } }
    if (best) this.focus(best)
  }
  private menu(hit: (n: Name) => boolean, on: Set<Name>, lx: number, ly: number, dt: number) {
    const s = get(), key = this.g.input.onKey; this.stick(s.panel === 'foto' ? lx * 0.9 : 0, s.panel === 'foto' ? ly * 0.9 : 0)
    if (s.panel === 'carta' || s.panel === 'cuaderno') { if (hit('a') || hit('b') || hit('start')) key('KeyE'); return }
    const d = on.has('up') || (ly < -0.6 && s.panel !== 'foto') ? 'up' : on.has('down') || (ly > 0.6 && s.panel !== 'foto') ? 'down' : on.has('left') || (lx < -0.6 && s.panel !== 'foto') ? 'left' : on.has('right') || (lx > 0.6 && s.panel !== 'foto') ? 'right' : ''
    // Los volúmenes solo con la cruceta: con la palanca es fácil bajarlos sin querer
    if ((d === 'left' || d === 'right') && !on.has(d) && (document.activeElement as HTMLInputElement | null)?.type === 'range') return
    if (d !== this.dir) { this.dir = d; this.held = 0.38; if (d) this.step(d) } else if (d && (this.held -= dt) <= 0) { this.held = 0.12; this.step(d) }
    const at = document.activeElement as HTMLElement | null; if (!at || at === document.body || !at.isConnected) { const L = this.items(), f = L.find((e) => e.closest('.menu')) ?? L.find((e) => e.classList.contains('go')) ?? L.find((e) => !e.matches('.back')) ?? L[0]; if (f) this.focus(f) }
    if (hit('a')) { const e = document.activeElement as HTMLElement | null; if (e && e !== document.body && !(e instanceof HTMLInputElement)) e.click() }
    const i = TABS.indexOf(s.panel); if (i >= 0 && (hit('lb') || hit('rb'))) this.g.panel(TABS[(i + (hit('rb') ? 1 : TABS.length - 1)) % TABS.length])
    if (s.panel === 'foto') { if (hit('lb')) this.g.spin(-1); if (hit('rb')) this.g.spin(1) }
    if (hit('b') || (hit('start') && s.screen === 'game')) { if (s.screen === 'game') { at?.blur(); this.g.panel(null) } else this.items().find((e) => e.classList.contains('back'))?.click() }
    if (s.panel && ((hit('y') && s.panel === 'mochila') || (hit('back') && s.panel === 'mapa'))) this.g.panel(null)
  }
}
