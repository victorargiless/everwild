import { useEffect, useRef, useState } from 'react'
import { hash2, vnoise } from '../../shared/rng'

/**
 * El papel de la nota y del cuaderno, pintado píxel a píxel con los colores del bosque:
 * bordes rasgados, dobleces, manchas y, abajo, una escena del mundo.
 */
type Kind = 'carta' | 'cuaderno'
const S = 3
const C = { paper: ['#f4e4bf', '#efdcb2', '#e8d2a3', '#dfc592'], rim: '#b98f5c', burn: '#8a5a3c', fold: '#d9be8c', ink: '#5a3440', pine: ['#2f5a3a', '#3d6e44', '#4f8449'], leaf: ['#8fa83e', '#a9bd4c', '#c3cf63'], autumn: ['#b4552e', '#d0743a'], trunk: '#4c2f2a', grass: ['#6f8f34', '#8aa83f', '#a8c04e'], earth: '#b86a48', snow: ['#dfe9f2', '#f5f8fb', '#b9cadb'], red: '#c43c32', gold: '#ffb23e', wall: '#b5794e', roof: '#c8a25a', night: '#4c5f86' }

/** El papel no cambia: se guarda pintado, y con él la distancia al borde de cada punto. */
let kept: { key: string; paper: HTMLCanvasElement; d: Float32Array } | null = null
function draw(c: HTMLCanvasElement, W: number, H: number, kind: Kind, t: number) {
  const w = Math.ceil(W / S), h = Math.ceil(H / S); if (c.width !== w || c.height !== h) { c.width = w; c.height = h } const G = c.getContext('2d')!; let g = G; g.clearRect(0, 0, w, h)
  const px = (x: number, y: number, a: number, b: number, f: string) => { g.fillStyle = f; g.fillRect(Math.round(x), Math.round(y), a, b) }, seed = kind === 'carta' ? 3 : 11, cold = kind === 'cuaderno'
  // Papel con el borde rasgado
  const m = 5, edge = (u: number, s: number) => m + (vnoise(u / 5, s, seed) - 0.5) * 4 + (vnoise(u / 1.6, s + 9, seed) - 0.5) * 2.2
  const rim = (x: number, y: number) => Math.min(x - edge(y, 1), w - 1 - x - edge(y, 2), y - edge(x, 3), h - 1 - y - edge(x, 4))
  const key = `${kind}:${w}:${h}`
  if (kept?.key !== key) {
    const paper = document.createElement('canvas'); paper.width = w; paper.height = h; kept = { key, paper, d: new Float32Array(w * h) }; g = paper.getContext('2d')!
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = rim(x, y); kept.d[y * w + x] = d; if (d < 0) continue; const n = vnoise(x / 17, y / 13, seed) * 0.7 + vnoise(x / 4, y / 4, seed + 1) * 0.3 + Math.max(0, 7 - d) * 0.05
      let f = C.paper[n > 0.78 ? 3 : n > 0.62 ? 2 : n > 0.42 ? 1 : 0]; if (d < 1.1) f = C.burn; else if (d < 2.1) f = C.rim; else if (Math.abs(y - h * 0.36) < 0.6 || Math.abs(x - w * 0.5) < 0.6) f = hash2(x, y, 5) % 5 ? C.fold : f
      const r = Math.hypot(x - w * 0.86, y - h * 0.3); if (d > 3 && r > 8.5 && r < 10 && hash2(x, y, 8) % 4) f = C.paper[3]
      px(x, y, 1, 1, f)
    }
    g = G
  }
  g.drawImage(kept.paper, 0, 0); const D = kept.d, inside = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -9 : D[(y | 0) * w + (x | 0)])
  // Suelo del bosque en la parte de abajo, recortado por el papel
  const base = h - 16, ground = (x: number) => base + Math.round((vnoise(x / 11, 2, seed) - 0.5) * 7), clip = (x: number, y: number) => inside(x, y) > 2, dot = (x: number, y: number, f: string) => { x = Math.round(x); y = Math.round(y); if (clip(x, y)) px(x, y, 1, 1, f) }
  for (let x = 0; x < w; x++) for (let y = ground(x); y < h; y++) { const k = y - ground(x); dot(x, y, cold ? C.snow[k < 1 ? 1 : hash2(x, y, 3) % 5 ? 0 : 2] : k < 1 ? C.grass[2] : k > 9 ? C.earth : C.grass[hash2(x >> 1, y >> 1, 3) % 3 ? 1 : 0]) }
  const pine = (x: number, H0: number, b = ground(x)) => { for (let i = 0; i < 4; i++) { dot(x, b - i, C.trunk); dot(x + 1, b - i, C.trunk) } for (let i = 0; i < H0; i++) { const y = b - 3 - i, R = Math.max(0, ((H0 - i) / H0) * H0 * 0.34 + ((i % 5) - 2) * -0.55); for (let a = -R; a <= R; a++) { const q = hash2(x + a, y, 4) % 7; dot(x + a, y, cold && (i % 5 === 4 || q === 0) ? C.snow[1] : C.pine[a < -R * 0.2 ? 0 : q < 3 ? 1 : 2]) } } }
  const round = (x: number, R: number, L: string[], b = ground(x)) => { for (let i = 0; i < R + 4; i++) dot(x, b - i, C.trunk); for (let a = -R; a <= R; a++) for (let q = -R; q <= R; q++) if (a * a + q * q < R * R * (0.75 + (hash2(a, q, x) % 40) / 100)) dot(x + a, b - R - 4 + q, L[q > R * 0.35 ? 0 : hash2(a, q, 7) % 3 ? 1 : L.length - 1]) }
  const n = Math.max(2, Math.floor(w / 46)); for (let i = 0; i < n; i++) { const u = i / n; pine(9 + i * 9 - (i % 2) * 2, 22 - i * 5 + (i % 2) * 5); pine(w - 10 - i * 9, 26 - i * 6); if (u > 0.6) break }
  round(Math.round(w * 0.27), 5, cold ? C.pine : C.autumn); if (w > 120) round(Math.round(w * 0.73), 5, cold ? C.pine : C.leaf)
  const mid = Math.round(w / 2), flick = Math.sin(t * 7) * 0.5 + Math.sin(t * 11) * 0.5
  if (kind === 'carta') {
    // El plan de siempre: una casa, dos amigas y un fuego
    const hx = mid - 15, b = ground(hx) - 1; for (let y = 0; y < 8; y++) for (let x = 0; x < 11; x++) dot(hx + x, b - y, y === 0 ? C.trunk : hash2(x >> 2, y, 2) % 4 ? C.wall : '#a2683f'); for (let y = 0; y < 6; y++) for (let x = -2 + y; x < 13 - y; x++) dot(hx + x, b - 8 - y, y % 2 ? C.roof : '#b58e4b'); for (let y = 1; y < 6; y++) for (let x = 2; x < 5; x++) dot(hx + x, b - y, C.trunk); for (const [x, y] of [[7, 4], [8, 4], [7, 5], [8, 5]]) dot(hx + x, b - y, C.gold)
    const girl = (x: number, hair: string, coat: string) => { const y = ground(x) - 1; dot(x, y, C.trunk); dot(x + 2, y, C.trunk); for (let i = 0; i < 4; i++) for (let a = 0; a < 3; a++) dot(x + a, y - 1 - i, coat); for (let i = 0; i < 3; i++) for (let a = 0; a < 3; a++) dot(x + a, y - 5 - i, i > 1 ? hair : '#eab38c'); dot(x - 1, y - 6, hair); dot(x + 3, y - 6, hair) }
    girl(mid + 3, '#a2482c', C.red); girl(mid + 13, '#2e2226', '#2f7d84'); const fx = mid + 9, fy = ground(fx) - 1; dot(fx - 1, fy, C.trunk); dot(fx, fy, C.trunk); dot(fx + 1, fy, C.trunk); dot(fx, fy - 1, '#fff0b0'); dot(fx - 1, fy - 1, C.gold); dot(fx + 1, fy - 1, C.gold); dot(fx, fy - 2, C.gold); dot(fx + (flick > 0 ? 1 : 0), fy - 3, '#e8632c')
  } else {
    // Vera, sola, y muy lejos una luz que no llega a ver
    const x = mid - 6, y = ground(x) - 1; for (let i = 0; i < 9; i++) for (let a = -i; a <= i; a++) if (i > 0) dot(x + a, y - 9 + i, a === -i || a === i ? '#8c4a34' : Math.abs(a) < 2 && i > 4 ? C.trunk : '#c0663f'); const v = x + 14, b = ground(v) - 1; for (let i = 0; i < 4; i++) for (let a = 0; a < 3; a++) dot(v + a, b - i, C.red); for (let i = 0; i < 3; i++) for (let a = 0; a < 3; a++) dot(v + a, b - 4 - i, i > 1 ? '#a2482c' : '#eab38c'); dot(v + 4, b - 2, flick > -0.4 ? C.gold : '#d98a34')
  }
  // Matas, flores y setas a ras de suelo
  for (let x = 4; x < w - 4; x++) { const q = hash2(x, 1, seed) % 23, y = ground(x) - 1; if (cold) { if (q < 2) dot(x, y, C.pine[1]); continue } if (q < 7) { dot(x, y, C.grass[2]); if (q < 3) dot(x, y - 1, C.grass[1]) } else if (q === 7) { dot(x, y, C.grass[0]); dot(x, y - 1, '#e9693f') } else if (q === 8) { dot(x, y, '#f3e3c8'); dot(x, y - 1, C.red); dot(x + 1, y - 1, C.red); dot(x - 1, y - 1, C.red) } }
  // Rama con hojas en una esquina, como prensada entre páginas
  { let x = w - 10, y = 7; for (let i = 0; i < Math.min(30, w * 0.17); i++) { dot(x, y, C.trunk); if (i % 4 === 1) for (const s of [-1, 1]) for (let a = 1; a < 5; a++) for (let b = 0; b < (a === 2 || a === 3 ? 2 : 1); b++) dot(x + a * 0.4 - b, y + s * a + (s < 0 ? b : -b), (cold ? C.pine : i % 8 === 1 ? C.autumn : C.leaf)[a % 2]); x -= 1; y += i % 6 === 5 ? 1 : 0 } }
  // La Brasa: un punto de luz que respira sobre el papel
  { const bx = mid + Math.sin(t * 0.6) * w * 0.3, by = base - 26 + Math.sin(t * 1.1) * 4; if (kind === 'carta') for (let a = -4; a <= 4; a++) for (let q = -4; q <= 4; q++) { const d = Math.hypot(a, q); if (d < 4.2 && clip(Math.round(bx + a), Math.round(by + q))) px(bx + a, by + q, 1, 1, d < 1.1 ? '#fffbe0' : d < 2.2 ? '#ffd05a' : `rgba(255,150,50,${(0.34 - d * 0.06 + flick * 0.03).toFixed(3)})`) } }
}

export function Letter({ kind, text, label, close }: { kind: Kind; text: string[]; label: string; close: () => void }) {
  const [now, setNow] = useState(false), box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = box.current!, still = matchMedia('(prefers-reduced-motion: reduce)').matches; let on = true, last = -1, id = 0
    const paint = (ms: number) => { if (!on) return; const k = Math.floor(ms / 125); if (k !== last) { last = k; draw(cv.current!, el.offsetWidth, el.offsetHeight, kind, still ? 1 : k / 8) } if (!still) id = requestAnimationFrame(paint) }
    id = requestAnimationFrame(paint); const ro = new ResizeObserver(() => { last = -1; if (still) paint(0) }); ro.observe(el); return () => { on = false; cancelAnimationFrame(id); ro.disconnect() }
  }, [kind])
  return <div className={`veil letter ${kind}${now ? ' done' : ''}`} onClick={() => setNow(true)}><div className="lwrap"><div className="lpaper" ref={box}><canvas ref={cv} aria-hidden="true" /><div className="ltext">{text.map((p, i) => <p key={p} className={kind === 'carta' && i === text.length - 1 ? 'sign' : ''} style={{ animationDelay: `${0.1 + i * 0.16}s` }}>{p}</p>)}</div></div><button type="button" className="go" autoFocus onPointerDown={(e) => { if (e.button === 0) close() }} onClick={close}>{label}</button></div></div>
}
