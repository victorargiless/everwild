import { smooth } from '../../shared/math'

export interface Volumes { music: number; effects: number; ambient: number }
export type Track = 'camino' | 'noche' | 'hogar' | 'final'
type Step = 'hierba' | 'madera' | 'piedra' | 'agua'

/** Todo el sonido se sintetiza: viento, agua, pájaros, grillos, pasos y música. */
export class Sound {
  private ac: AudioContext | null = null
  private bus!: Record<keyof Volumes, GainNode>
  private noise!: AudioBuffer
  private verb!: ConvolverNode
  private bird = 3
  private cricket = 0
  private crack = 0
  constructor(private vol: Volumes) {}

  /** El navegador solo deja sonar tras un gesto de la persona. */
  /** El navegador ya deja sonar. */
  get ready() { return this.ac?.state === 'running' }
  start() {
    if (this.ac) { void this.ac.resume(); return }
    try { this.ac = new AudioContext() } catch { return }
    const a = this.ac, out = a.createDynamicsCompressor(); out.connect(a.destination)
    const mk = () => { const g = a.createGain(); g.connect(out); return g }
    this.bus = { music: mk(), effects: mk(), ambient: mk() }
    this.noise = a.createBuffer(1, a.sampleRate * 4, a.sampleRate); const d = this.noise.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = l * 0.6 + w * 0.4; d[i] = l }
    const ir = a.createBuffer(2, a.sampleRate * 3.4, a.sampleRate); for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 2.6) }
    this.verb = a.createConvolver(); this.verb.buffer = ir; const wet = a.createGain(); wet.gain.value = 0.5; this.verb.connect(wet); wet.connect(this.bus.music)
    this.setVolumes(this.vol)
  }
  /** Entrada de la voz: limpia, con una pizca de eco. */
  private micIn: GainNode | null = null
  get mic() { const a = this.ac; if (!a) return null; if (!this.micIn) { const g = (this.micIn = a.createGain()), s = a.createGain(); g.gain.value = 1.15; s.gain.value = 0.2; g.connect(a.destination); g.connect(s); s.connect(this.verb) } return { ac: a, to: this.micIn as AudioNode } }
  /** Baja la música mientras alguien habla. */
  duck(on: boolean) { if (this.ac) this.bus.music.gain.setTargetAtTime(this.vol.music ** 1.6 * (on ? 0.4 : 1), this.ac.currentTime, on ? 0.15 : 0.6) }
  setVolumes(v: Volumes) { this.vol = v; if (this.ac) for (const k of ['music', 'effects', 'ambient'] as const) this.bus[k].gain.setTargetAtTime(v[k] ** 1.6, this.ac.currentTime, 0.05) }

  private tone(f: number, f2: number, t: number, len: number, vol: number, type: OscillatorType, to: AudioNode, pan = 0, att = 0.01) {
    const a = this.ac!, o = a.createOscillator(), g = a.createGain(), p = a.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + len); p.pan.value = pan; o.connect(g); g.connect(p); p.connect(to); o.start(t); o.stop(t + len + 0.05)
  }
  private burst(type: BiquadFilterType, f: number, q: number, len: number, vol: number, rate = 1, to: AudioNode = this.bus.effects, when = 0) {
    const a = this.ac!, t = a.currentTime + when, s = a.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = rate; const fl = a.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = a.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(fl); fl.connect(g); g.connect(to); s.start(t, Math.random() * 3, len + 0.05)
  }

  /**
   * Un paso de verdad, casi imperceptible: el talón se apoya sordo, un instante después rueda la punta,
   * y entre medias cruje un poco lo que se pisa. Nunca hay dos iguales.
   */
  step(k: Step, run: boolean) {
    if (!this.ac) return
    const v = (run ? 0.08 : 0.054) * (0.75 + Math.random() * 0.5), r = 0.88 + Math.random() * 0.24, gap = run ? 0.045 : 0.085
    const grains = (n: number, f: number, len: number, vol: number, span: number) => { for (let i = 0; i < n; i++) this.burst('bandpass', f * (0.7 + Math.random() * 0.7), 1.1, len * (0.6 + Math.random() * 0.8), vol * (0.4 + Math.random() * 0.6), 1, this.bus.effects, Math.random() * span) }
    if (k === 'agua') { this.burst('lowpass', 520 * r, 0.7, 0.2, v * 1.3, 0.8); grains(4, 900, 0.07, v * 0.6, 0.16); return }
    const heel = k === 'madera' ? 210 : k === 'piedra' ? 260 : 130
    this.burst('lowpass', heel * r, 0.9, 0.085, v * 2.2); this.burst('lowpass', heel * 1.5 * r, 0.8, 0.07, v * 1.1, 1, this.bus.effects, gap)
    if (k === 'hierba') grains(5, 1700, 0.035, v * 0.5, gap + 0.05); else if (k === 'piedra') grains(3, 1300, 0.022, v * 0.45, gap + 0.03); else grains(1, 700, 0.03, v * 0.5, gap)
  }
  /** Bocado. */
  chew() { for (let i = 0; i < 3; i++) this.burst('bandpass', 1100 + Math.random() * 700, 0.9, 0.07, 0.12, 1, this.bus.effects, i * 0.17) }
  pick() { if (!this.ac) return; this.burst('highpass', 1900, 0.6, 0.16, 0.24); const t = this.ac.currentTime; this.tone(523, 525, t + 0.05, 0.5, 0.055, 'sine', this.verb); this.tone(784, 786, t + 0.13, 0.7, 0.045, 'sine', this.verb) }
  wood(open: boolean) { if (!this.ac) return; this.tone(open ? 170 : 210, open ? 260 : 140, this.ac.currentTime, 0.35, 0.03, 'sawtooth', this.bus.effects); this.burst('lowpass', 300, 4, 0.16, 0.7, 0.8, undefined, open ? 0 : 0.22) }
  ignite() { if (!this.ac) return; this.burst('lowpass', 1200, 0.5, 0.9, 0.8, 0.7) }
  discover() { if (!this.ac) return; const t = this.ac.currentTime; ;[293.7, 440, 587.3, 880].forEach((f, i) => { this.tone(f, f * 1.001, t + i * 0.19, 2.6, 0.075, 'sine', this.verb, 0, 0.04); this.tone(f * 2, f * 2, t + i * 0.19, 1.4, 0.014, 'triangle', this.verb) }) }
  awaken() { if (!this.ac) return; const t = this.ac.currentTime; this.tone(55, 55, t, 7, 0.4, 'sine', this.verb, 0, 1.2); ;[146.8, 220, 293.7, 370, 440, 587.3, 740, 880].forEach((f, i) => this.tone(f, f, t + 0.4 + i * 0.32, 5.5, 0.075, 'sine', this.verb, Math.sin(i * 2) * 0.6, 0.5)) }

  // ───────── Música ─────────
  /** Cuatro piezas grabadas para el juego con el mismo tema. Se funden entre sí según el momento. */
  private want: Track = 'hogar'; private forced: Track | null = null; private tracks = new Map<Track, { el: HTMLAudioElement; g: GainNode; v: number }>()
  mood(t: Track) { this.want = t }
  scene(t: Track | null) { this.forced = t; if (t === 'final') { const q = this.tracks.get('final'); if (q) q.el.currentTime = 0 } }
  get playing() { return [...this.tracks].filter(([, t]) => !t.el.paused).map(([k, t]) => [k, t.v, t.el.currentTime] as const) }
  private score(dt: number) {
    const now = this.forced ?? this.want; if (!this.tracks.has(now)) { const el = new Audio(new URL(`musica/${now}.mp3`, document.baseURI).href); el.loop = now !== 'final'; el.preload = 'auto'; const g = this.ac!.createGain(); g.gain.value = 0; this.ac!.createMediaElementSource(el).connect(g); g.connect(this.bus.music); this.tracks.set(now, { el, g, v: 0 }) }
    for (const [k, t] of this.tracks) { const on = k === now; t.v = Math.max(0, Math.min(1, t.v + (on ? dt / 3.5 : -dt / 3))); t.g.gain.setTargetAtTime(t.v * 0.85, this.ac!.currentTime, 0.1); if (on && t.el.paused && !t.el.ended) void t.el.play().catch(() => {}); if (!on && t.v <= 0 && !t.el.paused) t.el.pause() }
  }
  chop(stone: boolean) { if (!this.ac) return; const r = 0.92 + Math.random() * 0.16; if (stone) { this.burst('bandpass', 3200 * r, 3, 0.12, 0.9); this.tone(1900 * r, 1500, this.ac.currentTime, 0.12, 0.05, 'triangle', this.bus.effects) } else { this.burst('lowpass', 700 * r, 2, 0.12, 1.3); this.tone(190 * r, 90, this.ac.currentTime, 0.12, 0.28, 'triangle', this.bus.effects) } }
  fall(stone: boolean) { if (!this.ac) return; for (let i = 0; i < 7; i++) this.burst(stone ? 'lowpass' : 'bandpass', stone ? 500 : 900 + i * 240, 1, 0.1, 0.4, 1, undefined, i * 0.09); if (!stone) this.burst('lowpass', 260, 1, 0.6, 1.6, 0.7, undefined, 0.75) }
  place() { if (!this.ac) return; const t = this.ac.currentTime; this.burst('lowpass', 900, 2, 0.08, 1); this.tone(150, 90, t, 0.11, 0.25, 'sine', this.bus.effects); this.tone(587, 588, t + 0.06, 0.3, 0.04, 'triangle', this.bus.effects) }
  make() { if (!this.ac) return; const t = this.ac.currentTime; for (let i = 0; i < 3; i++) this.burst('bandpass', 1500 + i * 300, 3, 0.07, 0.8, 1, undefined, i * 0.13); [440, 554, 659].forEach((f, i) => this.tone(f, f, t + 0.42 + i * 0.07, 0.5, 0.05, 'triangle', this.bus.effects)) }
  splash() { if (!this.ac) return; const t = this.ac.currentTime; for (let i = 0; i < 5; i++) { const f = 500 + Math.random() * 900; this.tone(f, f * 1.7, t + i * 0.05, 0.09, 0.05, 'sine', this.bus.effects) } }
  toss() { if (!this.ac) return; const t = this.ac.currentTime; this.tone(420, 170, t, 0.18, 0.06, 'triangle', this.bus.effects); this.tone(150, 90, t + 0.24, 0.12, 0.14, 'sine', this.bus.effects) }
  whistle() { if (!this.ac) return; const t = this.ac.currentTime; this.tone(1300, 1900, t, 0.18, 0.05, 'sine', this.bus.effects); this.tone(1500, 2300, t + 0.22, 0.34, 0.06, 'sine', this.bus.effects) }
  bell() { if (!this.ac) return; const t = this.ac.currentTime; for (const [f, g] of [[523, 0.14], [1046, 0.07], [1413, 0.05], [2093, 0.02]]) this.tone(f, f, t, 3.4, g, 'sine', this.verb) }
  no() { if (!this.ac) return; const t = this.ac.currentTime; this.tone(196, 185, t, 0.14, 0.09, 'triangle', this.bus.effects); this.tone(165, 156, t + 0.12, 0.2, 0.09, 'triangle', this.bus.effects) }

  /** La Mirada: una quinta que se abre. */
  sense() { const a = this.ac; if (!a) return; const t = a.currentTime; for (const [i, f] of [293.7, 440, 587.3, 880].entries()) this.tone(f * 0.985, f, t + i * 0.09, 2.6, 0.05, 'sine', this.verb, i * 0.3 - 0.45, 0.2) }
  /** La Brasa no habla: chisporrotea. Unas notas cortas marcan que hay texto. */
  voice(n: number) { const a = this.ac; if (!a) return; const t = a.currentTime, k = Math.min(9, 3 + (n / 14) | 0), N = [587.3, 659.3, 740, 880, 987.8]; for (let i = 0; i < k; i++) { const f = N[(Math.random() * 5) | 0]; this.tone(f, f * (0.96 + Math.random() * 0.1), t + i * (0.09 + Math.random() * 0.05), 0.2, 0.022, 'triangle', this.verb, 0.15, 0.01) } }

  private drip = 1
  update(dt: number, e: { forest: number; shore: number; height: number; hour: number; fire: number; wind: number; indoor: number; cave?: number }) {
    const a = this.ac
    if (!a || a.state !== 'running') return
    const t = a.currentTime, out = Math.max(0, 1 - e.indoor * 0.72), day = smooth(5.4, 7, e.hour) * (1 - smooth(19.4, 20.8, e.hour)), night = 1 - smooth(5, 6.2, e.hour) * (1 - smooth(19.8, 21.2, e.hour))
    if (e.fire > 0.05 && (this.crack -= dt) < 0) { this.crack = 0.05 + Math.random() * 0.4; this.burst('bandpass', 1800 + Math.random() * 2500, 2, 0.03, 0.3 * e.fire * Math.random(), 1, this.bus.ambient) }
    // Gotas que resuenan
    if (e.cave && (this.drip -= dt) < 0) { this.drip = 0.7 + Math.random() * 2.6; const f = 900 + Math.random() * 900; this.tone(f, f * 1.7, t, 0.09, 0.05, 'sine', this.verb, Math.random() * 1.6 - 0.8, 0.004) }
    if ((this.bird -= dt) < 0) {
      this.bird = 0.8 + Math.random() * (7 - e.forest * 3.5)
      if (day > 0.2) { const base = 2100 + Math.random() * 2300, n = 2 + ((Math.random() * 5) | 0), pan = Math.random() * 1.6 - 0.8, v = (0.012 + Math.random() * 0.026) * day * out * (0.35 + e.forest * 0.65), up = Math.random() > 0.5; for (let i = 0; i < n; i++) this.tone(base * (1 + (up ? i : -i) * 0.045), base * (0.82 + Math.random() * 0.4), t + i * (0.1 + Math.random() * 0.06), 0.09, v, 'sine', this.bus.ambient, pan) }
      else if (night > 0.6 && Math.random() < 0.22) { const p = Math.random() * 1.4 - 0.7; this.tone(390, 350, t, 0.4, 0.028 * out, 'sine', this.verb, p, 0.06); this.tone(385, 335, t + 0.65, 0.8, 0.032 * out, 'sine', this.verb, p, 0.06) }
    }
    if (night > 0.3 && (this.cricket -= dt) < 0) { this.cricket = 0.35 + Math.random() * 0.5; const p = Math.random() * 1.8 - 0.9; for (let i = 0; i < 3; i++) this.tone(4300, 4250, t + i * 0.045, 0.035, 0.008 * night * out, 'sine', this.bus.ambient, p, 0.004) }
    this.score(dt)
  }
}
