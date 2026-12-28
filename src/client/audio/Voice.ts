/** Voz en off grabada. Cada texto apunta a un trozo de un archivo de public/voz. */
interface Clip { file: 'prologo' | 'carta'; a: number; b: number }
const CLIPS: Record<string, Clip> = {
  'Hay un bosque que no sale en ningún mapa.': { file: 'prologo', a: 0, b: 3.2 },
  'Allí, mi mejor amiga y yo quisimos levantar una casa.': { file: 'prologo', a: 3.5, b: 8.2 },
  'Pero una noche… el bosque nos separó.': { file: 'prologo', a: 8.55, b: 12.1 },
  'Volví sola. Y nunca se lo conté a nadie.': { file: 'prologo', a: 12.45, b: 16.3 },
  'Ahora te toca a ti.': { file: 'prologo', a: 16.7, b: 18.5 },
  carta: { file: 'carta', a: 0, b: 32 },
}
/** Suena por el mismo canal que el resto del juego: así también funciona en el móvil sin otro toque. */
export class Voice {
  on = true; readonly played: string[] = []
  private raw = new Map<string, Promise<ArrayBuffer>>(); private buf = new Map<string, Promise<AudioBuffer>>(); private src: AudioBufferSourceNode | null = null; private until = 0; private turn = 0
  constructor(private out: () => { ac: AudioContext; to: AudioNode } | null, private duck: (on: boolean) => void) {}
  /** Se descarga por adelantado; se descodifica cuando ya hay sonido. */
  load() { for (const f of ['prologo', 'carta']) if (!this.raw.has(f)) { const p = fetch(new URL(`voz/${f}.mp3`, document.baseURI).href).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer() }); p.catch(() => this.raw.delete(f)); this.raw.set(f, p) } }
  private ready(f: string, ac: AudioContext) { this.load(); let b = this.buf.get(f); if (!b) { b = this.raw.get(f)!.then((d) => ac.decodeAudioData(d.slice(0))); b.catch(() => this.buf.delete(f)); this.buf.set(f, b) } return b }
  get busy() { if (!this.until) return false; if (performance.now() > this.until) { this.stop(); return false } return true }
  stop() { this.turn++; if (this.src) { try { this.src.stop() } catch { /* ya había acabado */ } this.src = null } if (this.until) this.duck(false); this.until = 0 }
  say(text: string) {
    this.stop(); const c = CLIPS[text], o = this.out(); if (!this.on || !c || !o) return
    const me = this.turn; this.until = performance.now() + 3000; this.duck(true)
    this.ready(c.file, o.ac).then((b) => { if (me !== this.turn) return; const s = o.ac.createBufferSource(), len = Math.min(c.b, b.duration) - c.a; s.buffer = b; s.connect(o.to); s.start(0, c.a, len); this.src = s; this.played.push(text); this.until = performance.now() + len * 1000 }).catch(() => { if (me === this.turn) this.stop() })
  }
}
