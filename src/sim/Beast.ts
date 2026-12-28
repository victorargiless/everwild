import { lerpAngle } from '../shared/math'
import { nearDiscs, resolve, route } from '../shared/movement'
import type { BeastKind, CreatureState, PlayerState } from '../shared/protocol'
import type { ScatterCache } from '../shared/scatter'
import type { Solids } from '../shared/decor'
import { T, VOID } from '../shared/terrain'

const R: Record<BeastKind, { shy: number; run: number; walk: number; body: number; hp: number }> = {
  cabra: { shy: 1.2, run: 4.4, walk: 1.1, body: 0.35, hp: 99 }, conejo: { shy: 3.6, run: 5.2, walk: 1.5, body: 0.2, hp: 1 }, perdiz: { shy: 4, run: 5, walk: 1.2, body: 0.18, hp: 1 }, jabali: { shy: 3, run: 4.8, walk: 1, body: 0.42, hp: 3 }, caballo: { shy: 3.4, run: 6.5, walk: 1.4, body: 0.5, hp: 99 },
}
/** Animal: pasta, pasea por su querencia y huye si te acercas deprisa o si hueles fuerte. */
export class Beast {
  yaw = Math.random() * 6.28; private goal = 0
  mode: 'graze' | 'walk' | 'flee' | 'come' = 'graze'
  private timer = 2 + Math.random() * 6
  speed = 0; hp: number; deadTill = 0
  readonly pos: { x: number; y: number; z: number }
  /** Solo caballos: a quién quieren, cuánto se fían y quién los monta. */
  owner = ''; trust = 0; rider = ''; private path: [number, number][] = []; petAt = -99

  constructor(readonly id: number, readonly kind: BeastKind, private hx: number, private hz: number, private sc: ScatterCache, private s: Solids) {
    // La querencia siempre cae en hierba, aunque la semilla se haya comido el borde
    const t = sc.terrain; let best = 1e9; for (let a = -7; a <= 7; a++) for (let b = -7; b <= 7; b++) { const x = Math.floor(hx) + a, z = Math.floor(hz) + b, d = Math.hypot(a, b); if (d < best && t.type(x, z) === T.hierba && !nearDiscs(s, x + 0.5, z + 0.5).some((q) => Math.hypot(q.x - x - 0.5, q.z - z - 0.5) < q.r + 0.6)) { best = d; this.hx = x + 0.5; this.hz = z + 0.5 } }
    this.pos = { x: this.hx, y: t.height(this.hx, this.hz), z: this.hz }; this.hp = R[kind].hp
  }
  revive() { this.hp = R[this.kind].hp; this.deadTill = 0; this.pos.x = this.hx; this.pos.z = this.hz; this.pos.y = this.sc.terrain.height(this.hx, this.hz); this.mode = 'graze' }
  scare(p: PlayerState) { this.mode = 'flee'; this.timer = 3.5; this.goal = Math.atan2(this.pos.x - p.p[0], this.pos.z - p.p[2]) }
  /** Viene hacia quien silba. */
  call(x: number, z: number): boolean { const p = route(this.sc.terrain, this.s, [this.pos.x, this.pos.z], [x, z]); if (!p.length) return false; this.path = p; this.mode = 'come'; return true }
  settle() { this.hx = this.pos.x; this.hz = this.pos.z; this.mode = 'graze'; this.timer = 6 }

  tick(dt: number, players: (PlayerState & { clean: number })[], hour: number) {
    if (this.rider) return
    const { pos } = this, k = R[this.kind], t = this.sc.terrain
    if (this.mode === 'come') {
      while (this.path.length > 1 && Math.hypot(this.path[0][0] - pos.x, this.path[0][1] - pos.z) < 0.6) this.path.shift()
      const [x, z] = this.path[0], d = Math.hypot(x - pos.x, z - pos.z); if (this.path.length === 1 && d < 1.9) { this.speed = 0; return this.settle() }
      this.speed += (6 - this.speed) * Math.min(1, dt * 3); this.yaw = Math.atan2(x - pos.x, z - pos.z); const m = Math.min(d, this.speed * dt); pos.x += Math.sin(this.yaw) * m; pos.z += Math.cos(this.yaw) * m; const h = t.height(pos.x, pos.z); if (h !== VOID) pos.y += (h - pos.y) * Math.min(1, dt * 14); return
    }
    let near = 1e9, ax = 0, az = 0
    if (!this.owner) for (const p of players) { const dx = pos.x - p.p[0], dz = pos.z - p.p[2], d = (Math.hypot(dx, dz) * (p.anim === 'run' ? 0.5 : 1)) / (p.clean < 0.25 ? 1.7 : 1); if (d < near) { near = d; ax = dx; az = dz } }
    // Un caballo que ya se fía un poco deja que te acerques andando
    if (near < (this.trust > 0 ? 1 : k.shy * (this.kind === 'cabra' || this.kind === 'caballo' ? 0.55 : 1))) { this.mode = 'flee'; this.timer = 2.5; this.goal = Math.atan2(ax, az) + Math.sin(this.id * 7 + pos.x) * 0.4 }
    else if ((this.timer -= dt) <= 0) {
      this.mode = this.mode !== 'walk' && Math.random() < (hour > 6 && hour < 21 ? 0.55 : 0.3) ? 'walk' : 'graze'; this.timer = 4 + Math.random() * 8
      const hx = this.hx - pos.x, hz = this.hz - pos.z; this.goal = Math.hypot(hx, hz) > (this.owner ? 2.5 : 5) ? Math.atan2(hx, hz) : Math.random() * 6.28
    }
    const want = this.mode === 'flee' ? k.run : this.mode === 'walk' ? k.walk : 0
    this.speed += (want - this.speed) * Math.min(1, dt * 3); if (this.speed < 0.02) return
    this.yaw = lerpAngle(this.yaw, this.goal, Math.min(1, dt * (this.mode === 'flee' ? 5 : 1.6)))
    const nx = pos.x + Math.sin(this.yaw) * this.speed * dt, nz = pos.z + Math.cos(this.yaw) * this.speed * dt, h = t.height(nx, nz)
    if (h === VOID || Math.abs(h - pos.y) > 0.3 || (t.type(nx, nz) !== T.hierba && !this.owner)) { this.goal += 1.3; return }
    pos.x = nx; pos.z = nz; pos.y = h; resolve(this.sc, this.s, pos, false, k.body); pos.y = Math.max(h, t.height(pos.x, pos.z))
  }

  state(): CreatureState {
    const r = (v: number) => Math.round(v * 100) / 100
    return { id: this.id, kind: this.kind, p: [r(this.pos.x), r(this.pos.y), r(this.pos.z)], yaw: r(this.yaw), speed: r(this.speed), graze: this.mode === 'graze', ...(this.owner ? { owner: this.owner } : {}), ...(this.trust ? { trust: this.trust } : {}), ...(this.rider ? { rider: this.rider } : {}) }
  }
}
/** Dónde vive cada uno. */
export const HERD: [BeastKind, number, number][] = [
  ['cabra', 25, 37], ['cabra', 34, 25], ['cabra', 76.5, 31], ['cabra', 24, 832], ['cabra', 44, 814], ['cabra', 98, 62], ['cabra', 112, 80],
  ['conejo', 57, 70], ['conejo', 40, 64], ['conejo', 60, 56], ['conejo', 20, 38], ['conejo', 34, 45], ['perdiz', 62, 64], ['perdiz', 45, 60], ['perdiz', 42, 25], ['perdiz', 70, 30],
  ['caballo', 78, 64], ['caballo', 164, 138], ['caballo', 172, 146], ['caballo', 176, 138], ['caballo', 168, 150], ['caballo', 150, 104],
  ['jabali', 116, 92], ['jabali', 126, 112], ['jabali', 150, 80], ['jabali', 166, 96], ['jabali', 192, 104], ['jabali', 206, 124], ['jabali', 186, 132], ['jabali', 214, 84], ['jabali', 150, 134],
  ['conejo', 84, 70], ['conejo', 94, 76], ['conejo', 108, 64], ['conejo', 118, 76], ['conejo', 130, 84], ['conejo', 148, 112], ['conejo', 170, 84], ['conejo', 186, 90], ['conejo', 198, 140], ['conejo', 120, 122], ['conejo', 160, 118],
  ['perdiz', 90, 62], ['perdiz', 124, 100], ['perdiz', 158, 146], ['perdiz', 182, 152], ['perdiz', 204, 100], ['perdiz', 142, 76],
  ['conejo', 36, 836], ['conejo', 20, 818], ['conejo', 46, 820],
]
