import { useEffect, useRef, useState } from 'react'
import { isCave } from '../../shared/cave'
import { ITEMS } from '../../shared/items'
import { LAND_INFO, LAND_OWN } from '../../shared/land'
import { inForest, PLACES, T as CT, VOID, zoneByKey, zoneName } from '../../shared/terrain'
import { vnoise } from '../../shared/rng'
import type { Game } from '../Game'
import { get, useUi } from '../store'

const LABEL: Record<string, [string, number, number]> = { plaza: ['Plaza', PLACES.camp.x, PLACES.camp.z - 4], solar: ['Tu casa', 54, 25], restos: ['Refugio de Vera', PLACES.restos.x, PLACES.restos.z], paso: ['Cumbre Blanca', 45, PLACES.paso.z], campamento: ['Candela', 104, 72], lago: ['El lago', 138, 98], hito: ['Siete piedras', PLACES.hito.x, PLACES.hito.z], isla: ['La isla', PLACES.isla.x + 1, PLACES.isla.z], setas: ['Setas gigantes', 122, 134], ruinas: ['Ruinas', 180, 74], caballos: ['Caballos', 170, 142], cascada: ['La poza', 203, 158], cima: ['Cristales', PLACES.cima.x, PLACES.cima.z], mercado: ['Mercado', PLACES.mercado.x, PLACES.mercado.z], huertos: ['Terraza baja', PLACES.huertos.x, PLACES.huertos.z], mirador: ['Mirador', PLACES.molino.x - 4, PLACES.molino.z], abuelo: ['Árbol grande', PLACES.abuelo.x, PLACES.abuelo.z] }
type Tri = [string, string, string]
const COL: Record<number, Tri> = { [CT.losa]: ['#d5876a', '#a8583e', '#7c3c32'], [CT.hierba]: ['#a5b84c', '#a8583e', '#7c3c32'], [CT.madera]: ['#b8a494', '#7d5a44', '#5e4238'], [CT.agua]: ['#58b4b0', '#a8583e', '#7c3c32'], [CT.gruta]: ['#a19dbb', '#4c485e', '#383448'], [CT.pena]: ['#4a4560', '#2c2838', '#221e2c'] }
const GREY: Tri[] = ['#77727a', '#7d7880', '#837e86', '#89848c', '#8f8a92', '#959098'].map((c) => [c, '#5a555e', '#4b464f'])
const LANDS: Record<number, Tri> = { 3: ['#cfc657', '#a8683e', '#7c4432'], 4: ['#6f9f58', '#7a5a3e', '#584232'], 5: ['#dc8f5c', '#a8583e', '#7c3c32'], 6: ['#7f78b0', '#574e80', '#423a62'] }
const SNOW: Tri = ['#e8eef4', '#93a6bd', '#6d7f98'], FALL: Tri = ['#c39a48', '#8a4e38', '#653228'], WOOD: Tri = ['#86a046', '#8a4e38', '#653228']

/** Un solo mapa: a color lo que has pisado y en gris lo que queda. Se arrastra y se acerca. */
export function MapPanel({ game }: { game: Game }) {
  const ref = useRef<HTMLCanvasElement>(null), act = useRef<{ zoom(k: number): void; me(): void; all(): void }>(null!), found = useUi((s) => s.world!.found), touch = useUi((s) => s.touch)
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!, base = document.createElement('canvas'), b = base.getContext('2d')!, t = game.view.terrain, cave = t.caveAt(game.pos.x, game.pos.z), P = game.pos
    // El mapa es una pieza con contorno: las tierras de la historia y, si has ido más lejos, también hasta allí
    const B = cave ? [cave.x0, cave.z0, cave.x0 + 64, cave.z0 + 64] : [0, -50, 1000, 900], seen: [number, number][] = []
    for (const k of game.explored) { const x = ((k % 65536) - 32768) * 4, z = (Math.floor(k / 65536) - 32768) * 4; if (isCave(x) !== !!cave || (cave && (x < B[0] || x >= B[2] || z < B[1] || z >= B[3]))) continue; seen.push([x, z]); if (!cave) { B[1] = Math.min(B[1], z - 70); B[2] = Math.max(B[2], x + 70); B[3] = Math.max(B[3], z + 70) } }
    seen.sort((a, q) => a[0] + a[1] - q[0] - q[1])
    const within = (x: number, z: number) => { if (cave) return x >= B[0] && z >= B[1] && x < B[2] && z < B[3]; const m = Math.min(z - B[1], B[2] - x, B[3] - z); return m > 0 && (m > 40 || m > vnoise(x / 26, z / 26, 77) * 40) }
    // Vista: centro (en metros) y píxeles por metro. `shot`: con qué vista se dibujó el fondo.
    let W = 1, H = 1, d = 1, cx = 0, cz = 0, S = 1, min = 0.3, shot = { cx: 0, cz: 0, S: 0 }, stale = 0, id = 0
    const all = () => { // Todo el viaje de la historia, y también donde estés si te has ido más lejos
      const [x0, z0, x1, z1] = B, u0 = cave ? x0 - z1 : Math.min(-850, 66 - z1), u1 = x1 - z0, v0 = x0 + z0 + (cave ? 0 : 40), v1 = x1 + z1
      S = min = Math.min((W - 24 * d) / (u1 - u0), (H - 150 * d) / ((v1 - v0) * 0.5)); cx = (u0 + u1 + v0 + v1) / 4; cz = (v0 + v1 - u0 - u1) / 4; stale = 1
    }
    // De lejos se exagera el relieve; de cerca, las alturas son las de verdad
    const V = () => Math.max(0.8, Math.min(cave ? 0.8 : 4.5, 1.7 / (S / d) ** 0.8))
    const X = (x: number, z: number) => (x - cx - z + cz) * S + W / 2, Y = (x: number, z: number, h: number) => (x - cx + z - cz) * S * 0.5 - h * S * V() + H / 2
    const bake = () => {
      b.clearRect(0, 0, W, H); shot = { cx, cz, S }; stale = 0
      const cell = (x: number, z: number, h: number, q: number, k: Tri, thin: boolean, rim = 0) => {
        const e = (rim || (thin ? 0.25 : Math.max(1.9, q * 0.4))) * S * V(), x0 = X(x, z + q), y0 = Y(x, z + q, h), x1 = X(x + q, z + q), y1 = Y(x + q, z + q, h), x2 = X(x + q, z), y2 = Y(x + q, z, h), x3 = X(x, z), y3 = Y(x, z, h)
        b.fillStyle = k[1]; b.beginPath(); b.moveTo(x0, y0); b.lineTo(x1, y1); b.lineTo(x1, y1 + e); b.lineTo(x0, y0 + e); b.fill(); b.fillStyle = k[2]; b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.lineTo(x2, y2 + e); b.lineTo(x1, y1 + e); b.fill()
        b.fillStyle = b.strokeStyle = k[0]; b.lineWidth = 0.8; b.beginPath(); b.moveTo(x0, y0); b.lineTo(x1, y1); b.lineTo(x2, y2); b.lineTo(x3, y3); b.closePath(); b.fill(); b.stroke()
      }
      let Q = 1; while (Q * S < 3.2 * d && Q < 128) Q *= 2; const q = Math.min(4, Q), A = W / S / 2 + 8, Bz = H / S + 60 // medio ancho y medio alto, en metros
      const each = (s: number, f: (x: number, z: number) => void) => { for (let v = Math.floor((cx + cz - Bz) / s); v <= (cx + cz + Bz) / s; v++) for (let u = Math.floor((cx - cz - A) / s); u <= (cx - cz + A) / s; u++) if ((u + v) % 2 === 0) f(((u + v) / 2) * s, ((v - u) / 2) * s) }
      // Primero, en gris, todo lo que hay; encima, a color, lo que has pisado
      const mid = Q >> 1, rim = 9
      each(Q, (x, z) => { if (!within(x, z)) return; const [h] = t.peek(x + mid, z + mid); if (h === VOID) return; const edge = !cave && (!within(x + Q, z) || !within(x, z + Q)); cell(x, z, h, Q, GREY[Math.max(0, Math.min(5, Math.floor((h - 1.5) / 1.2)))], false, edge ? rim : 0) })
      const color = (x: number, z: number) => { const X0 = x + (q >> 1), Z0 = z + (q >> 1), [h, ty] = t.peek(X0, Z0); if (h === VOID) return; const bio = t.biome(X0, Z0); cell(x, z, h, q, ty !== CT.hierba ? COL[ty] ?? COL[CT.losa] : bio === 1 ? SNOW : bio === 2 ? FALL : LANDS[bio] ? LANDS[bio] : inForest(X0, Z0) ? WOOD : COL[ty], t.isThin(X0, Z0)) }
      if (q === 4) for (const [x, z] of seen) color(x, z); else each(q, (x, z) => { if (isCave(x) === !!cave && game.known(x, z)) color(x, z) })
      if (S > 2.4 * d) for (const o of game.view.city.standing('olmo')) if (game.known(o.x, o.z)) { const x = X(o.x, o.z), y = Y(o.x, o.z, o.y), r = S * 0.55; b.fillStyle = t.biome(o.x, o.z) === 1 ? '#7f9a94' : '#4e6e34'; b.beginPath(); b.moveTo(x, y - r * 3); b.lineTo(x + r, y); b.lineTo(x - r, y); b.fill() }
    }
    const size = () => { d = Math.min(2, devicePixelRatio || 1); W = c.width = base.width = Math.round(c.clientWidth * d); H = c.height = base.height = Math.round(c.clientHeight * d) }
    const zoom = (k: number, px = W / 2, py = H / 2) => { const n = Math.max(min * 0.8, Math.min(12 * d, S * k)), f = 1 / S - 1 / n, a = (px - W / 2) * f, e = ((py - H / 2) * 2) * f; cx += (a + e) / 2; cz += (e - a) / 2; S = n; stale = performance.now() }
    const pan = (dx: number, dy: number) => { const a = -dx / S, e = (-dy * 2) / S; cx += (a + e) / 2; cz += (e - a) / 2; cx = Math.max(B[0], Math.min(B[2], cx)); cz = Math.max(B[1], Math.min(B[3], cz)); stale = performance.now() }
    act.current = { zoom, me: () => { cx = P.x; cz = P.z; S = Math.max(S, 4 * d); stale = 1 }, all }
    const paint = () => {
      id = requestAnimationFrame(paint); if (stale && performance.now() - stale > 110) bake()
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = false; const k = S / shot.S; g.drawImage(base, X(shot.cx, shot.cz) - (W / 2) * k, Y(shot.cx, shot.cz, 0) - (H / 2) * k, W * k, H * k)
      g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 5 * d; g.strokeStyle = 'rgba(48,24,30,.92)'; g.font = document.documentElement.dataset.look === 'real' ? `700 ${17 * d}px "Alegreya", serif` : `400 ${19 * d}px "Jersey 20", sans-serif`
      const at = (x: number, z: number): [number, number] => [X(x, z), Y(x, z, Math.max(0, t.peek(Math.floor(x), Math.floor(z))[0]))], boxes: number[][] = []
      // Los nombres no se pisan: al acercar van saliendo los demás
      const name = (text: string, x: number, y: number, col: string) => { const w = g.measureText(text).width / 2 + 5 * d, h = 11 * d; if (x < -w || x > W + w || y < 0 || y > H + h) return; x = Math.max(w, Math.min(W - w, x)); if (boxes.some((q) => Math.abs(q[0] - x) < q[2] + w && Math.abs(q[1] - y) < q[3] + h)) return; boxes.push([x, y, w, h]); g.strokeText(text, x, y); g.fillStyle = col; g.fillText(text, x, y) }
      const [mx, my] = at(P.x, P.z), goal = get().settings.guide === 'completa' ? game.story.goal() : null
      boxes.push([mx, my - 8 * d, 9 * d, 9 * d])
      if (goal && isCave(goal[0]) === !!cave) { let [x, y] = at(goal[0], goal[1]); x = Math.max(24 * d, Math.min(W - 24 * d, x)); y = Math.max(64 * d, Math.min(H - 80 * d, y)); const r = (8 + Math.sin(performance.now() / 260) * 1.6) * d; g.fillStyle = '#ffb23e'; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.stroke(); g.fill(); name('Objetivo', Math.max(44 * d, Math.min(W - 44 * d, x)), y - 14 * d, '#ffcf83') }
      for (const m of game.mates()) if (isCave(m.pos.x) === !!cave) { const [x, y] = at(m.pos.x, m.pos.z); g.fillStyle = '#7fe0d0'; g.strokeRect(x - 5 * d, y - 10 * d, 10 * d, 10 * d); g.fillRect(x - 5 * d, y - 10 * d, 10 * d, 10 * d); name(m.name, x, y - 16 * d, '#7fe0d0') }
      if (!cave) {
        for (const [f, l] of Object.entries(LABEL)) if (found.includes(f)) { const [x, y] = at(l[1], l[2]); name(l[0], x, y - 8 * d, '#fff3dc') }
        for (const f of found) { const Z = f[0] === 'z' ? zoneByKey(f, t.seed) : null; if (Z) { const [x, y] = at(Z.x, Z.z); name(zoneName(Z)[0], x, y - 8 * d, '#fff3dc') } }
        for (const k of game.lands) { const [i, j] = k.split(':').map(Number); if (k === '0:0') continue; const l = t.landAt(i, j), [x, y] = at(l.x, l.z); name(LAND_INFO[l.k][0], x, y, '#ffd9a0') }
        for (const f of game.sights) { const Z = found.includes(f) ? null : zoneByKey(f, t.seed); if (Z) { const [x, y] = at(Z.x, Z.z); name(`¿${zoneName(Z)[0].split(' ')[0]}?`, x, y, '#bfe6dc') } }
        if (S > 2.4 * d) for (const q of game.builds.all.values()) if (q.k === 'suelo' || q.k === 'tejado') { const [x, y] = at(q.x + 0.5, q.z + 0.5); g.fillStyle = '#7a4a34'; g.fillRect(x - S * 0.6, y - S * 0.5, S * 1.2, S * 0.7) }
      }
      g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(mx, my); g.lineTo(mx - 8 * d, my - 16 * d); g.lineTo(mx + 8 * d, my - 16 * d); g.closePath(); g.stroke(); g.fill()
    }
    const pts = new Map<number, [number, number]>(), xy = (e: { clientX: number; clientY: number }): [number, number] => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * d, (e.clientY - r.top) * d] }
    const down = (e: PointerEvent) => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, xy(e)) }, up = (e: PointerEvent) => { pts.delete(e.pointerId) }
    const move = (e: PointerEvent) => { const o = pts.get(e.pointerId); if (!o) return; const n = xy(e), other = [...pts].find(([i]) => i !== e.pointerId)?.[1]; if (other) { const a = Math.hypot(o[0] - other[0], o[1] - other[1]), q = Math.hypot(n[0] - other[0], n[1] - other[1]); if (a > 4) zoom(q / a, (n[0] + other[0]) / 2, (n[1] + other[1]) / 2); pan((n[0] - o[0]) / 2, (n[1] - o[1]) / 2) } else pan(n[0] - o[0], n[1] - o[1]); pts.set(e.pointerId, n) }
    const wheel = (e: WheelEvent) => { e.preventDefault(); e.stopPropagation(); zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0022), ...xy(e)) }
    const again = () => { size(); all() }
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', wheel, { passive: false }); addEventListener('resize', again)
    size(); all(); bake(); paint(); return () => { cancelAnimationFrame(id); removeEventListener('resize', again) }
  }, [game, found])
  return <div className="veil mapfull"><canvas ref={ref} aria-label="Mapa del mundo: a color lo explorado, en gris lo que falta" />
    <p className="mapkey"><i style={{ background: '#a5b84c' }} />Explorado<i style={{ background: '#89848c' }} />Por explorar{!touch && <span>Arrastra para moverte. Rueda para acercar.</span>}</p>
    <Lands game={game} />
    <div className="mapbtns"><button type="button" aria-label="Acercar" onClick={() => act.current.zoom(1.6)}>+</button><button type="button" aria-label="Alejar" onClick={() => act.current.zoom(1 / 1.6)}>−</button><button type="button" onClick={() => act.current.me()}>Dónde estoy</button><button type="button" onClick={() => act.current.all()}>Ver todo</button><button type="button" onClick={() => game.panel(null)}>Cerrar</button></div></div>
}

/** Álbum de tierras: lo que solo hay en cada una. Lo que aún no has tenido en la mano sale tapado. */
function Lands({ game }: { game: Game }) {
  const [open, setOpen] = useState(false), seen = useUi((s) => s.seen), t = game.view.terrain, been = new Set([0, ...game.lands.map((k) => { const [i, j] = k.split(':').map(Number); return t.landAt(i, j).k })])
  const all = LAND_OWN.flat(), got = all.filter((i) => seen.includes(i)).length
  return <div className="lands"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Solo aquí <b>{got}/{all.length}</b></button>
    {open && <ul>{LAND_OWN.map((L, k) => <li key={k} className={been.has(k) ? '' : 'far'}><strong>{been.has(k) ? LAND_INFO[k][0] : 'Tierra sin descubrir'}</strong><span>{L.map((i) => <em key={i} className={seen.includes(i) ? 'have' : ''}>{seen.includes(i) ? <img src={game.thumbs.get(i)} alt="" /> : <i>?</i>}{been.has(k) ? ITEMS[i].name : '???'}</em>)}</span></li>)}</ul>}</div>
}
