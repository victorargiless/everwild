import { Builds, centerOf, type Built } from '../shared/builds'
import { AT, costOf, OBRA, PIECE, RECIPES, type Cost, type ObraId, type PieceId } from '../shared/craft'
import { decor, gates, pois, VECINOS, solids, unbuilt, type Decor, type Poi, type Solids } from '../shared/decor'
import { ITEMS, PACK_SLOTS, type ItemId } from '../shared/items'
import { CAN, CROP, DRY_H, fits, grown, isWet, REACH_STORE, ripe, ROOMY, WET_H } from '../shared/farm'
import { clamp } from '../shared/math'
import { resolve, RUN } from '../shared/movement'
import { DEFAULT_LOOK, LOOK_N, PROTOCOL, type ClientMsg, type Look, type PlayerState, type ServerMsg, type Stack, type V3, type WorldInfo } from '../shared/protocol'
import { PICKABLE, ScatterCache } from '../shared/scatter'
import { isLate, done, FAVORS, stepIndex, STEPS, type State, type StepId } from '../shared/story'
import { ask } from '../shared/daily'
import { levelOf, NONE, UNLOCK, unlocked, XP, type Stats, type Vitals } from '../shared/level'
import { isCave } from '../shared/cave'
import { chests, mouthOf, patches, wildDecor } from '../shared/wild'
import { hash2 } from '../shared/rng'
import { DZ, PLACES, regionOf, REGIONS, T, Terrain, VOID } from '../shared/terrain'
import { Beast, HERD } from './Beast'
import { SAVE_VERSION, type SavedWorld, type SaveStore } from './save'

export interface Conn { send(m: ServerMsg): void; close(): void }

interface Player extends PlayerState { token: string; inv: Stack[]; food: number; clean: number; rest: number; water: number; xp: number; st: Stats; bite: number; seat: string; news?: boolean; conn: Conn; last: number; credit: number; chats: number; swing: number }

export const MAX_PLAYERS = 4
const REACH = 2.6
const AUTOSAVE_S = 20

const DISCOVER: { id: string; x: number; z: number; r: number }[] = (['solar', 'plaza', 'mercado', 'huertos', 'mirador', 'abuelo', 'hito', 'isla', 'campamento', 'lago', 'setas', 'ruinas', 'caballos', 'cascada', 'restos', 'paso', 'cima'] as const).map((id) => { const p = PLACES[id === 'solar' ? 'house' : id === 'plaza' ? 'camp' : id]; return { id, x: p.x, z: p.z + (id === 'solar' ? 11 : 0), r: id === 'huertos' ? 9 : 6.5 } })

export function newWorld(name: string, seed: number, dayMinutes: number, id: string, code: string): SavedWorld {
  const now = Date.now()
  return {
    v: SAVE_VERSION, id, code, name: name.trim().slice(0, 32) || 'Tierra sin nombre', seed, created: now, saved: now,
    hour: 16.5, day: 1, dayMinutes: clamp(dayMinutes || 24, 6, 120), taken: {}, felled: {}, built: [], obras: [], chest: false, faro: false, found: [], step: 0, favors: [], players: {},
  }
}

/**
 * Un mundo con autoridad. No sabe nada de red ni de navegador: el mismo código corre
 * en Node (cooperativo) y dentro de la página (solitario). No hay un "modo un jugador" aparte.
 */
export class GameServer {
  readonly terrain: Terrain
  readonly scatter: ScatterCache
  private players = new Map<string, Player>()
  private pois: Map<string, Poi>
  private herd = new Map<number, Beast>(); private wildT = 0; private born = new Map<string, number[]>(); private nextId = 1000
  private solids: Solids
  readonly builds: Builds
  private things: Map<string, Decor>
  private hits = new Map<string, { n: number; at: number }>()
  private clock = 0
  private snapT = 0
  private saveT = 0
  private stepT = 0; private dewT = 0
  private dirty = false
  private chain: Promise<void> = Promise.resolve()

  constructor(readonly w: SavedWorld, private store: SaveStore) {
    this.terrain = new Terrain(w.seed)
    this.scatter = new ScatterCache(this.terrain)
    this.pois = new Map(pois(this.terrain).map((p) => [p.id, p]))
    const s = (this.solids = solids(this.terrain)); s.off = new Set([...Object.keys(w.felled), ...unbuilt(w.obras)]); s.gates = gates(this.terrain, w.obras)
    this.builds = new Builds(this.terrain, s, [...this.pois.values()]); this.builds.set(w.built)
    this.things = new Map(decor(this.terrain).map((d) => [d.id, d]))
HERD.forEach(([k, x, z], n) => this.herd.set(n, new Beast(n, k, x, z, this.scatter, s)))
    for (const h of w.horses ?? []) { let b = this.herd.get(h.id); if (!b && h.id >= 1000) { b = new Beast(h.id, 'caballo', h.x, h.z, this.scatter, s); this.herd.set(h.id, b); this.nextId = Math.max(this.nextId, h.id + 1) } if (b?.kind === 'caballo') { b.owner = h.owner; b.trust = 3; b.pos.x = h.x; b.pos.z = h.z; b.pos.y = this.terrain.height(h.x, h.z); b.settle() } }
  }

  private thing(id: string): Decor | undefined { return id[0] === 'w' ? wildDecor(this.terrain, id) : this.things.get(id) }
  /** Los animales de más allá aparecen al acercarse alguien y se pierden en el bosque cuando os vais. */
  private roam() {
    const ps = [...this.players.values()]
    for (const p of ps) for (const q of patches(this.terrain, p.p[0], p.p[2], 48)) {
      const k = `${q.cx}:${q.cz}`; if (this.born.has(k)) continue; const h = hash2(q.cx + (this.w.day >> 1) * 77, q.cz, this.w.seed ^ 5), x = q.cx * 32 + 16, z = q.cz * 32 + 16, L: Beast['kind'][] = this.terrain.zones(x, z).some((g) => g.id === 'caballos' && Math.hypot(g.x - x, g.z - z) < 26) ? ['caballo', 'caballo'] : this.terrain.biome(x, z) === 1 && h % 10 < 5 ? ['cabra', 'cabra'] : this.terrain.biome(x, z) === 3 && h % 10 < 3 ? ['conejo', 'conejo', 'perdiz'] : this.terrain.biome(x, z) === 2 && h % 10 < 5 ? ['jabali'] : this.terrain.biome(x, z) === 5 ? (h % 10 < 3 ? ['cabra'] : []) : h % 10 < 3 ? ['conejo'] : h % 10 < 5 ? ['perdiz', 'perdiz'] : h % 10 < 7 ? ['jabali'] : h % 10 < 8 ? ['cabra', 'cabra'] : h % 10 < 9 ? ['conejo', 'conejo'] : []
      const ids: number[] = []; L.forEach((kind, i) => { const id = this.nextId++, b = new Beast(id, kind, x - 8 + ((h >>> (4 + i * 3)) % 16), z - 8 + ((h >>> (9 + i * 3)) % 16), this.scatter, this.solids); if (this.terrain.type(b.pos.x, b.pos.z) === T.hierba) { this.herd.set(id, b); ids.push(id) } }); this.born.set(k, ids)
    }
    for (const [k, ids] of this.born) { const [a, b] = k.split(':').map(Number); if (ps.some((p) => Math.abs(p.p[0] - a * 32 - 16) < 130 && Math.abs(p.p[2] - b * 32 - 16) < 130)) continue; for (const id of ids) if (!this.herd.get(id)?.owner) this.herd.delete(id); this.born.delete(k) }
  }

  get count() { return this.players.size }
  /** Quién está dentro ahora mismo. */
  get here() { return [...this.players.values()].map((p) => p.name) }
  private get gameHours() { return this.w.day * 24 + this.w.hour }

  info(): WorldInfo {
    const { id, code, name, seed, hour, day, dayMinutes, chest, faro, found, taken, felled, built, obras, step, favors } = this.w
    return { given: this.w.given ?? [], duo: this.duo, id, code, name, seed, hour, day, dayMinutes, chest, faro, found, built, obras, step, favors, taken: Object.keys(taken), felled: Object.keys(felled) }
  }

  private get flock() { return [...this.herd.values()] }
  /** ¿Es una aventura de dos? Lo es desde que entra la segunda persona. */
  private get duo() { return new Set([...Object.keys(this.w.players), ...[...this.players.values()].map((p) => p.token)]).size > 1 }

  /** Devuelve el id del jugador, o null si no ha podido entrar. */
  join(conn: Conn, hello: Extract<ClientMsg, { t: 'hello' }>): string | null {
    if (hello.v !== PROTOCOL) { conn.send({ t: 'error', code: 'version', text: 'El juego y el servidor son de versiones distintas. Recarga la página.' }); return null }
    const token = String(hello.token).slice(0, 64)
    if (token.length < 8) { conn.send({ t: 'error', code: 'bad', text: 'Identificación no válida.' }); return null }
    // Reconexión: la sesión nueva sustituye a la vieja del mismo jugador.
    for (const p of this.players.values()) if (p.token === token) { const old = p.conn; this.leave(p.id); old.close() }
    if (this.players.size >= MAX_PLAYERS) { conn.send({ t: 'error', code: 'full', text: `Este mundo ya tiene ${MAX_PLAYERS} jugadores.` }); return null }
    const saved = this.w.players[token]
    const n = this.players.size
    // Se despierta en medio del bosque, sin saber dónde.
    const x = PLACES.inicio.x - 0.7 + (n % 2) * 1.4, z = PLACES.inicio.z - Math.floor(n / 2) * 1.4, y0 = this.terrain.height(x, z)
    if (saved && this.terrain.height(saved.p[0], saved.p[2]) === VOID) saved.p = [x, y0, z]; else if (saved) saved.p[1] = this.terrain.height(saved.p[0], saved.p[2])
    const p: Player = {
      id: Math.random().toString(36).slice(2, 10), token, conn, name: cleanName(hello.name), look: cleanLook(hello.look),
      p: saved ? [...saved.p] : [x, y0, z], yaw: saved?.yaw ?? 0.8, anim: 'idle', lantern: false,
      inv: saved?.inv ?? [], food: saved?.food ?? 0.8, clean: saved?.clean ?? 1, rest: saved?.rest ?? 0.7, water: saved?.water ?? 0, xp: saved?.xp ?? 0, st: { ...NONE, ...saved?.st }, bite: 0, seat: '', last: this.clock, credit: 4, chats: 0, swing: 0,
    }
    this.players.set(p.id, p)
    conn.send({ t: 'welcome', me: pub(p), inv: p.inv, vit: vit(p), world: this.info(), players: [...this.players.values()].filter((q) => q !== p).map(pub), fresh: !saved })
    this.cast({ t: 'joined', player: pub(p) }, p.id); if (this.duo) this.cast({ t: 'world', patch: { duo: true }, by: '' })
    this.dirty = true
    return p.id
  }

  leave(id: string) {
    const p = this.players.get(id)
    if (!p) return
    this.dismount(p); this.remember(p)
    this.players.delete(id)
    this.cast({ t: 'left', id, name: p.name })
    this.dirty = true
    if (!this.players.size) void this.save()
  }

  private remember(p: Player) { this.w.players[p.token] = { name: p.name, look: p.look, p: p.p, yaw: p.yaw, inv: p.inv, food: p.food, clean: p.clean, rest: p.rest, water: p.water, xp: p.xp, st: p.st, seen: Date.now() } }
  private cast(m: ServerMsg, except?: string) { for (const p of this.players.values()) if (p.id !== except) p.conn.send(m) }
  private patch(patch: Partial<WorldInfo>, by: string) {
    const { taken: _t, felled: _f, ...rest } = patch
    Object.assign(this.w, rest); this.dirty = true; this.cast({ t: 'world', patch, by })
  }

  handle(id: string, m: ClientMsg) {
    const p = this.players.get(id)
    if (!p || !m || typeof m !== 'object') return
    switch (m.t) {
      case 'move': return this.move(p, m)
      case 'pick': return this.pick(p, String(m.id))
      case 'use': return this.use(p, String(m.id))
      case 'hit': return this.hit(p, String(m.id))
      case 'obra': return this.obra(p, String(m.id))
      case 'craft': return this.craft(p, String(m.id))
      case 'eat': { const d = ITEMS[m.id as ItemId]; if (!d?.food || !this.take(p, m.id, 1)) return; p.food = Math.min(1, p.food + d.food); if (d.rest) p.rest = Math.min(1, p.rest + d.rest); if (d.food > 0.4) this.did.add('comer'); return this.tell(p) }
      case 'build': return this.build(p, m)
      case 'raze': return this.raze(p, String(m.id))
      case 'paint': { const b = this.builds.all.get(String(m.id)); if (!b || !Number.isInteger(m.v) || m.v < 0 || m.v >= (PIECE[b.k].tones ?? 1) || !this.reach(p, b)) return; b.v = m.v; this.dirty = true; return this.cast({ t: 'built', b }) }
      case 'sleep': return this.sleep(p, String(m.id))
      case 'harvest': return this.harvest(p, String(m.id))
      case 'plant': return this.plant(p, String(m.id), m.crop, !!m.all)
      case 'water': return this.water(p, String(m.id))
      case 'fill': return this.fill(p)
      case 'stow': return this.stow(p, m)
      case 'hunt': return this.hunt(p, +m.id)
      case 'pet': return this.pet(p, +m.id)
      case 'feed': return this.feed(p, +m.id)
      case 'mount': return this.mount(p, +m.id)
      case 'dismount': return this.dismount(p)
      case 'whistle': return this.whistle(p)
      case 'loot': return this.loot(p, String(m.id))
      case 'cave': return this.cave(p)
      case 'fish': return this.fish(p)
      case 'wash': return this.wash(p)
      case 'give': return this.giveTo(p, String(m.who))
      case 'bell': { const b = this.builds.all.get(String(m.id)); if (b?.k === 'campana' && this.reach(p, b, 3) && this.clock - p.swing > 1) { p.swing = this.clock; this.cast({ t: 'bell', id: b.id, by: p.name }) } return }
      case 'five': { const q = this.players.get(String(m.id)); if (!q || q === p || Math.hypot(q.p[0] - p.p[0], q.p[2] - p.p[2]) > 2.6 || this.clock - p.swing < 1) return; p.swing = this.clock; const k = `five:${this.w.day}:${[p.token, q.token].sort().join()}`; if (!this.did.has(k)) { this.did.add(k); this.xp(p, 15); this.xp(q, 15) } return this.cast({ t: 'five', a: p.id, b: q.id }) }
      case 'lantern': p.lantern = !!m.on; return
      case 'look': p.look = cleanLook(m.look); p.name = cleanName(m.name); this.dirty = true; return
      case 'chat': {
        const text = String(m.text).replace(/\s+/g, ' ').trim().slice(0, 200)
        if (text && p.chats < 5) { p.chats++; this.cast({ t: 'chat', from: p.name, text }) }
        return
      }
      case 'save': void this.save().then(() => p.conn.send({ t: 'saved' }), () => p.conn.send({ t: 'note', text: 'No se ha podido guardar el mundo.' })); return
    }
  }

  /** El cliente predice su movimiento; aquí se comprueba que sea posible. */
  private move(p: Player, m: Extract<ClientMsg, { t: 'move' }>) {
    const q = m.p
    if (!Array.isArray(q) || q.length !== 3 || !q.every(Number.isFinite) || !Number.isFinite(m.yaw)) return
    p.credit = Math.min(p.credit + (this.clock - p.last) * RUN * (this.flock.some((h) => h.rider === p.id || (h.rider && h.rider === p.seat)) ? 2.4 : 1.25), 12)
    p.last = this.clock
    const d = Math.hypot(q[0] - p.p[0], q[2] - p.p[2])
    const ground = this.terrain.height(q[0], q[2])
    if (d > p.credit || ground === VOID || q[1] < ground - 0.7 || q[1] > ground + 14) { p.conn.send({ t: 'fix', p: p.p }); return }
    if (regionOf(q[0], q[2]) === 1 && q[0] < 51 && !this.has(p, 'abrigo')) { p.conn.send({ t: 'fix', p: [53.4, 2, 193 + DZ] }); p.p = [53.4, 2, 193 + DZ]; return this.note(p, 'Hace un frío que pela. Sin un abrigo de piel no se puede seguir.') }
    p.credit -= d
    p.p = [q[0], q[1], q[2]]; p.yaw = m.yaw
    const h = this.flock.find((b) => b.rider === p.id); if (h) { h.pos.x = q[0]; h.pos.y = ground; h.pos.z = q[2]; h.yaw = m.yaw; h.speed = m.anim === 'ride' ? Math.min(11, d / Math.max(0.03, this.clock - (p.bite || this.clock - 0.05))) : 0; p.bite = this.clock }
    if (['idle', 'walk', 'run', 'air', 'gather', 'chop', 'sit', 'fish', 'ride'].includes(m.anim)) p.anim = m.anim
    for (const s of DISCOVER) if (!this.w.found.includes(s.id) && Math.hypot(q[0] - s.x, q[2] - s.z) < s.r) {
      this.w.found.push(s.id); this.dirty = true; this.cast({ t: 'found', place: s.id, by: p.name }); for (const o of this.players.values()) this.xp(o, XP.lugar, 'lugares')
    }
    for (const k of this.terrain.zones(q[0], q[2])) if (k.key && !this.w.found.includes(k.key) && Math.hypot(q[0] - k.x, q[2] - k.z) < k.r + 2) { this.w.found.push(k.key); this.dirty = true; this.cast({ t: 'found', place: k.key, by: p.name }); for (const o of this.players.values()) this.xp(o, XP.lugar, 'lugares') }
  }

  private near(p: Player, x: number, y: number, z: number, r: number) { return Math.hypot(p.p[0] - x, p.p[2] - z) < r && Math.abs(p.p[1] - y) < 2.4 }

  private pick(p: Player, id: string) {
    const prop = this.scatter.find(id)
    // Dos personas pueden pulsar a la vez: solo la primera se lo lleva.
    if (!prop || !PICKABLE.has(prop.kind) || this.w.taken[id] !== undefined || !this.near(p, prop.x, prop.y, prop.z, REACH)) return
    const item = prop.kind as ItemId
    const n = item === 'baya' || item === 'castana' ? 3 : item === 'arcilla' || item === 'tuna' || item === 'trigo' ? 2 : item === 'arandano' ? 3 : item === 'fibra' ? 2 : 1
    if (!this.give(p, item, n)) { p.conn.send({ t: 'note', text: 'La mochila está llena.' }); return }
    this.w.taken[id] = this.gameHours + 24 * 1.5
    this.dirty = true
    this.cast({ t: 'taken', id, by: p.id })
    const seed = (item === 'fibra' && Math.random() < 0.3) || (item === 'flor' && Math.random() < 0.5), got: Stack[] = [{ id: item, n }]; if (seed && this.give(p, 'semilla', 1)) got.push({ id: 'semilla', n: 1 })
    this.xp(p, XP.recoger); this.tell(p, got)
  }
  /** Suma experiencia y avisa a todos cuando alguien sube de nivel. */
  private xp(p: Player, n: number, did?: keyof Stats, k = 1) { const a = levelOf(p.xp, p.st); p.xp = Math.max(0, p.xp + n); if (did) p.st = { ...p.st, [did]: Math.max(0, p.st[did] + k) }; p.news = true; const b = levelOf(p.xp, p.st); this.dirty = true; if (b > a) this.cast({ t: 'level', id: p.id, name: p.name, level: b }) }
  private locked(p: Player, k: string) { if (unlocked(k as ItemId, levelOf(p.xp, p.st), this.w.step)) return false; this.note(p, `Se abre en el nivel ${UNLOCK[k as ItemId]![0]}.`); return true }
  private tell(p: Player, got?: Stack[], made?: ItemId) { p.conn.send({ t: 'inv', inv: p.inv, vit: vit(p), ...(got ? { got } : {}), ...(made ? { made } : {}) }); p.news = false }
  private note(p: Player, text: string) { p.conn.send({ t: 'note', text }) }
  private has(p: Player, id: ItemId, n = 1) { return p.inv.reduce((s, k) => s + (k.id === id ? k.n : 0), 0) >= n }
  private pay(p: Player, c: Cost): boolean { const L = costOf(c); if (!L.every(([id, n]) => this.has(p, id, n))) return false; for (const [id, n] of L) this.take(p, id, n); return true }
  private reach(p: Player, b: Pick<Built, 'k' | 'x' | 'z' | 'r'>, r = 8) { const c = centerOf(b); return Math.hypot(c[0] - p.p[0], c[1] - p.p[2]) < r }

  /** Un golpe de hacha o de pico. El servidor lleva la cuenta. */
  private hit(p: Player, id: string) {
    const d = this.thing(id); if (!d || this.w.felled[id] !== undefined || !this.near(p, d.x, d.y, d.z, 2.3) || this.clock - p.swing < 0.38) return
    const tree = d.kind === 'olmo'; if (!tree && d.kind !== 'roca' && d.kind !== 'cristal' && d.kind !== 'veta') return
    const fine = this.has(p, tree ? 'hachafina' : 'picofino'); if (!fine && !this.has(p, tree ? 'hacha' : 'pico')) return this.note(p, tree ? 'Hace falta un hacha.' : 'Hace falta un pico.')
    p.swing = this.clock; const h = this.hits.get(id), n = (h && this.clock - h.at < 20 ? h.n : 0) + (fine ? 2 : 1), left = 4 - n
    this.hits.set(id, { n, at: this.clock }); this.cast({ t: 'hit', id, by: p.id, left })
    if (left > 0) return
    this.hits.delete(id); this.w.felled[id] = this.gameHours + 24 * 3; this.solids.off.add(id); this.solids.rev++; this.dirty = true; this.cast({ t: 'felled', id, by: p.id }); p.clean = Math.max(0, p.clean - 0.012); this.xp(p, XP.talar, 'talar')
    this.gift(p, d.kind === 'cristal' ? [{ id: 'cristal', n: 1 }, { id: 'piedra', n: 2 }] : d.kind === 'veta' ? [{ id: 'hierro', n: 2 }, { id: 'piedra', n: 2 }] : tree ? [{ id: 'madera', n: 4 }, { id: 'rama', n: 2 }, { id: 'resina', n: 1 }] : [{ id: 'piedra', n: 5 }])
  }
  private gift(p: Player, L: Stack[]) { const got = L.filter((g) => this.give(p, g.id, g.n)); if (got.length < L.length) this.note(p, 'La mochila está llena.'); this.tell(p, got) }

  private craft(p: Player, id: string) {
    const r = RECIPES.find((q) => q.id === id); if (!r || this.locked(p, id)) return
    if (r.at !== 'mano' && !this.builds.near(AT[r.at], p.p[0], p.p[2], 4)) return this.note(p, { mesa: 'Ponte junto a una mesa de trabajo.', fuego: 'Ponte junto a una hoguera.', cocina: 'Eso se hace en una cocina de leña.' }[r.at])
    if (ITEMS[r.id].kind === 'herramienta' && this.has(p, r.id)) return this.note(p, 'Ya tienes una.')
    if (!this.room(p, r.id, r.n)) return this.note(p, 'La mochila está llena.')
    if (!this.payNear(p, r.cost)) return this.note(p, 'Te faltan materiales.')
    this.give(p, r.id, r.n); const hot = r.at === 'fuego' || r.at === 'cocina'; if (hot) this.did.add('cocinar'); hot ? this.xp(p, XP.cocinar, 'cocinar') : this.xp(p, r.id === 'tablon' ? 2 : XP.fabricar); this.tell(p, [{ id: r.id, n: r.n }], r.id)
  }

  private build(p: Player, m: Extract<ClientMsg, { t: 'build' }>) {
    const d = PIECE[m.k as PieceId]; if (!d || ![m.x, m.z, m.r, m.v].every(Number.isInteger) || Math.abs(m.x) > 1e7 || Math.abs(m.z) > 1e7 || this.locked(p, m.k)) return
    const b: Built = { id: `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, k: d.id, x: m.x, z: m.z, r: m.r & 3, v: clamp(m.v, 0, (d.tones ?? 1) - 1), by: p.id }
    if (this.w.built.length >= 1500) return this.note(p, 'Ya no caben más construcciones en este mundo.')
    if (!this.reach(p, b)) return this.note(p, 'Queda demasiado lejos.')
    if (d.id === 'tejado' && this.builds.room(b.x, b.z)) return this.cover(p, b)
    const why = this.builds.why(b); if (why) return this.note(p, why)
    for (const q of this.players.values()) if (d.solid && d.layer === 'objeto') { const c = centerOf(b); if (Math.hypot(q.p[0] - c[0], q.p[2] - c[1]) < 0.55) return this.note(p, 'Hay alguien ahí.') }
    if (!this.pay(p, d.cost)) return this.note(p, 'Te faltan materiales.')
    if (d.id === 'bancal' || d.id === 'colmena' || d.id === 'gallinero') b.at = this.gameHours + 24
    this.w.built.push(b); this.builds.add(b); this.dirty = true; this.cast({ t: 'built', b }); this.xp(p, worth(d.cost), 'construir'); this.tell(p)
  }
  /** Un tejado a la medida de la casa. Si no llega el material, cubre lo que puede y dice cuánto falta. */
  private cover(p: Player, b: Built) {
    const { cells } = this.builds.roofing(b.x, b.z), cost = PIECE.tejado.cost; if (!cells.length) return this.note(p, 'Esta casa ya está cubierta.')
    const free = 1500 - this.w.built.length; let n = 0
    for (const [x, z] of cells) { if (n >= free || !this.pay(p, cost)) break; const q: Built = { ...b, id: `${b.id}${n.toString(36)}`, x, z, r: 0 }; this.w.built.push(q); this.builds.add(q); this.cast({ t: 'built', b: q }); n++ }
    if (!n) return this.note(p, free <= 0 ? 'Ya no caben más construcciones en este mundo.' : 'Te faltan materiales.')
    this.dirty = true; this.xp(p, worth(cost) * n, 'construir', n); this.tell(p); if (n < cells.length) { const f = cells.length - n; this.note(p, n >= free ? 'Ya no caben más construcciones en este mundo.' : `Faltan ${f} casillas por cubrir: ${costOf(cost).map(([k, c]) => `${ITEMS[k].name} ${c * f}`).join(' y ')}.`) }
  }
  /** Quitar devuelve todo el material: probar no cuesta. */
  private raze(p: Player, id: string) {
    const b = this.builds.all.get(id); if (!b || !this.reach(p, b)) return
    if (b.k === 'tejado') {
      const L = this.builds.roofOf(b), cost = costOf(PIECE.tejado.cost), got = new Map<ItemId, number>(), gone = new Set<string>()
      for (const q of L) { const back: [ItemId, number][] = []; for (const [k, n] of cost) if (this.give(p, k, n)) back.push([k, n]); if (back.length < cost.length) { for (const [k, n] of back) this.take(p, k, n); break } for (const [k, n] of back) got.set(k, (got.get(k) ?? 0) + n); gone.add(q.id) }
      for (const i of gone) { this.builds.remove(i); this.cast({ t: 'razed', id: i }) } this.w.built = this.w.built.filter((q) => !gone.has(q.id)); this.dirty = true
      if (gone.size) this.xp(p, -worth(PIECE.tejado.cost) * gone.size, 'construir', -gone.size); if (gone.size < L.length) this.note(p, 'La mochila está llena: el resto del tejado se queda puesto.')
      return this.tell(p, [...got].map(([k, n]) => ({ id: k, n })))
    }
    if (b.store?.length) return this.note(p, 'Hay cosas dentro. Vacíalo antes de quitarlo.')
    if (b.k === 'secadero' && b.crop) return this.note(p, 'Recoge antes lo que está colgado.')
    if (b.k === 'huerto' && b.crop) this.give(p, 'semilla', 1)
    this.w.built = this.w.built.filter((q) => q.id !== id); this.builds.remove(id); this.dirty = true; this.cast({ t: 'razed', id }); this.xp(p, -worth(PIECE[b.k].cost), 'construir', -1); this.gift(p, costOf(PIECE[b.k].cost).map(([k, n]) => ({ id: k, n })))
  }
  private sleep(p: Player, id: string) {
    const b = this.builds.all.get(id); if (!b || (b.k !== 'tienda' && b.k !== 'cama') || !this.reach(p, b, 4)) return
    const h = this.w.hour, late = isLate(h, this.w.step), to = late ? 7.5 : 21; if (h > to) this.w.day++
    this.w.hour = to; this.dirty = true; p.rest = 1; this.tell(p); if (late) { this.did.add('dormir'); for (const q of this.players.values()) { q.rest = 1; q.food = Math.max(0.35, q.food - 0.15); this.tell(q) } }
    this.cast({ t: 'slept', name: p.name, morning: late })
  }
  private harvest(p: Player, id: string) {
    const b = this.builds.all.get(id); if (!b || !this.reach(p, b, 3)) return
    if (b.k === 'huerto') return this.reap(p, b); if (b.k === 'secadero') return this.dry(p, b)
    if (b.k === 'gallinero') { if ((b.at ?? 0) > this.gameHours) return this.note(p, 'Aún no han puesto. Vuelve mañana.'); if (!this.give(p, 'huevo', 3)) return this.note(p, 'La mochila está llena.'); b.at = this.gameHours + 24; this.xp(p, XP.cosechar); this.tell(p, [{ id: 'huevo', n: 3 }]); return this.shown(b) }
    if (b.k !== 'bancal' && b.k !== 'colmena') return
    if ((b.at ?? 0) > this.gameHours) return this.note(p, b.k === 'colmena' ? 'Las abejas aún están en ello.' : 'Todavía están verdes.')
    b.at = this.gameHours + 48; this.dirty = true; this.cast({ t: 'built', b }); this.xp(p, XP.cosechar); this.gift(p, [b.k === 'colmena' ? { id: 'miel', n: 2 } : { id: 'calabaza', n: 3 }])
  }
  private shown(b: Built) { this.dirty = true; this.cast({ t: 'built', b }) }
  private room(p: Player, id: ItemId, n: number) { const max = ITEMS[id].stack; return p.inv.reduce((s, k) => s + (k.id === id ? max - k.n : 0), 0) + (PACK_SLOTS - p.inv.length) * max >= n }
  /** Paga con la mochila y, si no llega, con lo guardado cerca. */
  private payNear(p: Player, c: Cost): boolean {
    const S = this.builds.stores(p.p[0], p.p[2], REACH_STORE), inv = (id: ItemId) => p.inv.reduce((s, k) => s + (k.id === id ? k.n : 0), 0), L = costOf(c)
    if (!L.every(([id, n]) => inv(id) + S.reduce((s, b) => s + (b.store!.find((k) => k.id === id)?.n ?? 0), 0) >= n)) return false
    const hit = new Set<Built>(); for (const [id, n] of L) { const own = Math.min(n, inv(id)); if (own) this.take(p, id, own); let left = n - own; for (const b of S) { const k = b.store!.find((q) => q.id === id); if (!k || !left) continue; const a = Math.min(left, k.n); k.n -= a; left -= a; hit.add(b) } }
    for (const b of hit) { b.store = b.store!.filter((k) => k.n > 0); this.shown(b) } return true
  }

  // ───────── Huerto y despensa ─────────
  private plant(p: Player, id: string, crop: ItemId, all: boolean) {
    const b = this.builds.all.get(id); if (!b || b.k !== 'huerto' || b.crop || !this.reach(p, b, 3) || !Object.hasOwn(CROP, crop) || this.locked(p, crop)) return
    let n = 0; for (const q of all ? this.builds.plots(b).filter((k) => !k.crop) : [b]) { if (!this.take(p, 'semilla', 1)) break; q.crop = crop; q.g = 0; q.at = this.gameHours; this.sprinkle(q); this.shown(q); n++ }
    if (!n) return this.note(p, 'No te quedan semillas. A veces salen al coger fibra o flores.'); this.xp(p, n); this.tell(p)
  }
  private soak(b: Built) { b.g = grown(b, this.gameHours); b.at = this.gameHours; b.wet = this.gameHours + WET_H }
  private water(p: Player, id: string) {
    const b = this.builds.all.get(id), now = this.gameHours; if (!b || b.k !== 'huerto' || !this.reach(p, b, 3)) return
    if (!this.has(p, 'regadera')) return this.note(p, 'Hace falta una regadera. Se hace en la mesa de trabajo.')
    if (p.water <= 0) return this.note(p, 'La regadera está vacía. Llénala en la orilla o en un barril.')
    let n = 0; for (const [a, c] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const q = this.builds.at('objeto', b.x + a, b.z + c); if (q?.k !== 'huerto' || !q.crop || ripe(q, now) || (q.wet ?? 0) > now + 8 || p.water <= 0) continue; this.soak(q); p.water--; n++; this.shown(q) }
    if (n) { this.xp(p, 1); this.tell(p) }
  }
  private fill(p: Player) { if (!this.has(p, 'regadera') || (!this.shore(p) && !this.builds.near(['barril', 'fuente', 'estanque'], p.p[0], p.p[2], 2.6))) return; p.water = CAN; this.dirty = true; this.tell(p) }
  /** ¿Lo riega un molinillo? Llega a tres casillas. */
  private sprinkle(b: Built) { if ((b.wet ?? 0) < this.gameHours + 14 && [...this.builds.all.values()].some((q) => q.k === 'aspersor' && Math.max(Math.abs(q.x - b.x), Math.abs(q.z - b.z)) <= 3)) { this.soak(b); return true } return false }
  private reap(p: Player, b: Built) {
    const c = b.crop && CROP[b.crop], now = this.gameHours; if (!c) return
    if (!ripe(b, now)) return this.note(p, isWet(b, now) ? 'Todavía está verde.' : 'Tiene sed. Riégalo.')
    const c0 = centerOf(b), n = c.n + (this.builds.near(['espantapajaros'], c0[0], c0[1], 6) ? 1 : 0), seeds = Math.random() < 0.5 ? 2 : 1
    if (!this.give(p, c.id, n)) return this.note(p, 'La mochila está llena.')
    delete b.crop; delete b.g; const got: Stack[] = [{ id: c.id, n }]; if (this.give(p, 'semilla', seeds)) got.push({ id: 'semilla', n: seeds }); this.xp(p, XP.cosechar); this.tell(p, got); this.shown(b)
  }
  private dry(p: Player, b: Built) {
    const now = this.gameHours; if (!b.crop) { const n = Math.min(4, p.inv.reduce((s, k) => s + (k.id === 'carne' ? k.n : 0), 0)); if (!n) return this.note(p, 'Trae carne cruda para colgarla.'); this.take(p, 'carne', n); b.crop = 'cecina'; b.g = n; b.at = now + DRY_H; this.tell(p); return this.shown(b) }
    if ((b.at ?? 0) > now) return this.note(p, `Le faltan unas ${Math.ceil(b.at! - now)} horas.`)
    if (!this.give(p, 'cecina', b.g ?? 1)) return this.note(p, 'La mochila está llena.'); this.xp(p, XP.cocinar, 'cocinar'); this.tell(p, [{ id: 'cecina', n: b.g ?? 1 }]); delete b.crop; delete b.g; this.shown(b)
  }
  private stow(p: Player, m: Extract<ClientMsg, { t: 'stow' }>) {
    const b = this.builds.all.get(String(m.id)), id = m.item, max = b && ROOMY[b.k]; if (!b || !max || !Object.hasOwn(ITEMS, id) || !Number.isInteger(m.n) || m.n < 1 || !this.reach(p, b, 4)) return
    const S = (b.store ??= []), k = S.find((q) => q.id === id)
    if (m.out) { if (!k) return; let n = Math.min(m.n, k.n); while (n > 0 && !this.room(p, id, n)) n--; if (!n) return this.note(p, 'La mochila está llena.'); this.give(p, id, n); k.n -= n; b.store = S.filter((q) => q.n > 0) }
    else { if (!fits(b.k, id)) return this.note(p, 'Eso no va aquí.'); if (!k && S.length >= max) return this.note(p, 'No cabe nada más.'); const n = Math.min(m.n, 9999 - (k?.n ?? 0), p.inv.reduce((s, q) => s + (q.id === id ? q.n : 0), 0)); if (n < 1) return; this.take(p, id, n); k ? (k.n += n) : S.push({ id, n }) }
    this.tell(p); this.shown(b)
  }
  private obra(p: Player, id: string) {
    const o = OBRA[id as ObraId]; if (!o || this.w.obras.includes(o.id) || this.w.step < stepIndex(o.from as StepId) || !this.near(p, o.x, this.terrain.height(o.x, o.z), o.z, o.r + 0.8)) return
    if (o.tool && !this.has(p, o.tool)) return this.note(p, `Hace falta un ${ITEMS[o.tool].name.toLowerCase()}.`)
    if (!this.pay(p, o.cost)) return this.note(p, 'Te faltan materiales.')
    this.patch({ obras: [...this.w.obras, o.id] }, p.id); this.solids.gates = gates(this.terrain, this.w.obras); this.solids.off.delete(`o:${o.id}`); this.solids.rev++; this.free(o); o.id === 'derrumbe' ? this.gift(p, [{ id: 'piedra', n: 8 }]) : this.tell(p); this.cast({ t: 'note', text: o.done }); for (const q of this.players.values()) { this.xp(q, XP.obra); this.tell(q) } void this.save().catch(() => {})
  }

  /** Si alguien estaba justo donde se levanta la obra, se le aparta. */
  private free(o: { x: number; z: number }) { for (const q of this.players.values()) { const v = { x: q.p[0], y: q.p[1], z: q.p[2] }; resolve(this.scatter, this.solids, v); if (Math.hypot(v.x - q.p[0], v.z - q.p[2]) > 0.01 && Math.hypot(v.x - o.x, v.z - o.z) < 14) { q.p = [v.x, v.y, v.z]; q.conn.send({ t: 'fix', p: q.p }) } } }

  private use(p: Player, id: string) {
    const o = this.pois.get(id); if (!o || !this.near(p, o.x, o.y, o.z, o.r + 0.6)) return
    switch (o.id) {
      case 'caja':
        if (this.w.step < stepIndex('caja')) return this.note(p, 'Una caja vieja, atada con un cordel. Pone «Vera». Mejor no tocarla todavía.')
        if (this.w.chest) return this.note(p, 'Vacía. Huele a lápices de colores.')
        this.patch({ chest: true }, p.id); return this.gift(p, [{ id: 'dibujo', n: 1 }])
      case 'faro':
        if (!this.w.obras.includes('faro')) return this.obra(p, 'faro')
        if (this.w.faro) return this.note(p, 'Gira despacio, sin hacer ruido.')
        if (this.w.step < stepIndex('encender')) return this.note(p, 'Está listo, pero aún no es el momento.')
        if (this.w.hour > 5.5 && this.w.hour < 20) return this.note(p, 'De día no se vería. Espera a la noche, o duerme.')
        // Entre dos se enciende entre dos: uno sujeta la lente y el otro prende.
        if (this.players.size > 1 && [...this.players.values()].some((q) => Math.hypot(q.p[0] - o.x, q.p[2] - o.z) > 7)) return this.note(p, 'Uno sujeta la lente y el otro prende la llama. Esperad a estar todos.')
        this.patch({ faro: true }, p.id); void this.save().catch(() => {}); return
      case 'restos': this.did.add('restos'); return
    }
  }

  // ───────── Animales ─────────
  private beast(id: number, p: Player, r: number) { const b = this.herd.get(id); return b && !b.deadTill && Math.hypot(b.pos.x - p.p[0], b.pos.z - p.p[2]) < r && Math.abs(b.pos.y - p.p[1]) < 2.2 ? b : null }
  private hunt(p: Player, id: number) {
    const b = this.beast(id, p, 7.5); if (!b || !['conejo', 'perdiz', 'jabali'].includes(b.kind) || !this.has(p, 'lanza') || this.clock - p.swing < 0.8) return
    p.swing = this.clock; const hit = b.mode !== 'flee' || Math.random() < 0.6; if (hit) b.hp--
    this.cast({ t: 'hunted', id, by: p.id, hit, dead: b.hp <= 0 }); b.scare(p); if (b.hp > 0) return
    b.deadTill = this.gameHours + 16; p.clean = Math.max(0, p.clean - 0.06); if (b.kind === 'jabali') this.xp(p, 0, 'jabalies'); this.xp(p, b.kind === 'jabali' ? XP.jabali : XP.presa, 'cazar')
    this.gift(p, b.kind === 'jabali' ? [{ id: 'carne', n: 4 }, { id: 'cuero', n: 3 }] : b.kind === 'conejo' ? [{ id: 'carne', n: 1 }, { id: 'cuero', n: 1 }] : [{ id: 'carne', n: 2 }])
  }
  private pet(p: Player, id: number) {
    const b = this.beast(id, p, 2.6); if (!b || (b.kind !== 'cabra' && !b.owner)) return; b.mode = 'graze'
    if (b.kind === 'caballo' || this.gameHours - b.petAt < 10) return this.note(p, b.kind === 'caballo' ? 'Resopla, contento.' : 'Se deja querer. Leche ya no le queda hasta mañana.')
    b.petAt = this.gameHours; this.xp(p, XP.mimo); this.gift(p, [{ id: 'leche', n: 1 }])
  }
  /** Tres bayas con calma y se fía. A la cuarta, el lazo. */
  private feed(p: Player, id: number) {
    const b = this.beast(id, p, 2.8); if (!b || b.kind !== 'caballo' || b.owner) return
    if (!unlocked('lazo', levelOf(p.xp, p.st), this.w.step)) return this.note(p, `Aún no se fía de ti. Vuelve en el nivel ${UNLOCK.lazo![0]}.`)
    if (b.trust < 3) { if (!this.take(p, 'baya', 1)) return this.note(p, 'Le gustan las bayas. No llevas ninguna.'); b.trust++; b.mode = 'graze'; this.tell(p); return this.note(p, ['', 'Se la come sin quitarte ojo.', 'Se acerca un paso.', 'Baja la cabeza. Ahora, el lazo.'][b.trust]) }
    if (!this.has(p, 'lazo')) return this.note(p, 'Te falta un lazo. Se hace en la mesa de trabajo.')
    b.owner = p.token.slice(0, 8); b.settle(); this.xp(p, 40, 'domar'); this.stable(); this.tell(p); this.cast({ t: 'note', text: `${p.name} ha domado un caballo.` })
  }
  private mount(p: Player, id: number) {
    const b = this.beast(id, p, 3); if (!b || b.kind !== 'caballo' || !b.owner || this.flock.some((h) => h.rider === p.id)) return
    if (b.rider) { if (b.rider !== p.id) { p.seat = b.rider } return } // ya lo lleva alguien: se sube detrás
    b.rider = p.id; b.mode = 'graze'; p.bite = this.clock
  }
  private dismount(p: Player) { p.seat = ''; for (const b of this.flock) if (b.rider === p.id) { b.rider = ''; b.speed = 0; b.settle(); this.stable(); for (const q of this.players.values()) if (q.seat === p.id) q.seat = '' } }
  private whistle(p: Player) {
    const b = this.flock.filter((h) => h.owner === p.token.slice(0, 8) && !h.rider).sort((x, y) => Math.hypot(x.pos.x - p.p[0], x.pos.z - p.p[2]) - Math.hypot(y.pos.x - p.p[0], y.pos.z - p.p[2]))[0]
    if (!b) return this.note(p, this.flock.some((h) => h.owner) ? 'Nadie contesta al silbido.' : 'Todavía no tienes caballo.')
    if (!b.call(p.p[0], p.p[2])) this.note(p, regionOf(b.pos.x, b.pos.z) !== regionOf(p.p[0], p.p[2]) ? `Tu caballo se quedó en ${REGIONS[regionOf(b.pos.x, b.pos.z)].name}.` : 'No encuentra por dónde venir.')
  }
  private stable() { this.w.horses = this.flock.filter((b) => b.owner).map((b) => ({ id: b.id, owner: b.owner, x: b.pos.x, z: b.pos.z })); this.dirty = true }

  // ───────── Agua, viajes y pedidos ─────────
  private shore(p: Player, r = 1.9) { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.hypot(a, b) <= r && this.terrain.type(p.p[0] + a, p.p[2] + b) === T.agua) return true; return false }
  private fish(p: Player) { if (!this.has(p, 'cana') || !this.shore(p, 2.9) || this.clock - p.swing < 1.5) return; p.swing = this.clock; this.xp(p, XP.pescar, 'pescar'); this.gift(p, [{ id: 'pescado', n: 1 }]) }
  private wash(p: Player) { if (!this.shore(p) && !this.builds.near(['tina', 'fuente', 'estanque'], p.p[0], p.p[2], 2.6)) return; p.clean = 1; this.did.add('lavar'); this.tell(p); this.dirty = true }
  /** Cofres de los refugios y las ruinas: uno por sitio, para quien llegue primero. */
  private loot(p: Player, key: string) {
    const c = chests(this.terrain, p.p[0], p.p[2]).find((q) => q.key === key), tag = `c${key.slice(1)}`; if (!c || this.w.found.includes(tag) || Math.hypot(c.x - p.p[0], c.z - p.p[2]) > 2.8) return
    const h = hash2(c.x, c.z, 61), deep = isCave(c.x), L: Stack[][] = key === 'z:-2:0' ? [[{ id: 'cuero', n: 4 }, { id: 'tela', n: 2 }]] : deep ? [[{ id: 'hierro', n: 4 }, { id: 'cristal', n: 2 }], [{ id: 'hierro', n: 3 }, { id: 'cuero', n: 4 }], [{ id: 'tela', n: 6 }, { id: 'hierro', n: 3 }], [{ id: 'cristal', n: 3 }, { id: 'resina', n: 6 }]] : [[{ id: 'tela', n: 4 }, { id: 'resina', n: 4 }], [{ id: 'cuero', n: 3 }, { id: 'tablon', n: 12 }], [{ id: 'cristal', n: 2 }, { id: 'tela', n: 3 }], [{ id: 'estofado', n: 2 }, { id: 'cuero', n: 2 }], [{ id: 'piedra', n: 14 }, { id: 'resina', n: 5 }]]
    this.w.found.push(tag); this.cast({ t: 'found', place: tag, by: p.name }); this.xp(p, 20, 'cofres'); this.gift(p, L[h % L.length].map((q) => ({ ...q })))
  }
  /** Entrar o salir de una cueva. El caballo espera fuera. */
  private cave(p: Player) {
    const t = this.terrain, [x, , z] = p.p, c = t.caveAt(x, z); let to: [number, number] | null = null
    if (c) { const k = t.zones0(c.i, c.j); if (k && Math.hypot(x - c.entry[0], z - c.entry[1]) < 3.4) to = mouthOf(k) }
    else { const k = t.zones(x, z).find((q) => q.id === 'cueva' && Math.hypot(mouthOf(q)[0] - x, mouthOf(q)[1] - z) < 3), q = k?.key ? t.cave(...(k.key.split(':').slice(1).map(Number) as [number, number])) : null; if (k && q) { to = q.entry; const tag = `g${k.key!.slice(1)}`; if (!this.w.found.includes(tag)) { this.w.found.push(tag); this.dirty = true; this.cast({ t: 'found', place: tag, by: p.name }); for (const o of this.players.values()) this.xp(o, 20, 'cuevas') } } }
    if (!to) return
    this.dismount(p); p.p = [to[0], t.height(...to), to[1]]; p.credit = 4; p.conn.send({ t: 'fix', p: p.p }); this.dirty = true
  }
  private giveTo(p: Player, who: string) {
    const v = VECINOS.find((q) => q.id === who), a = v && ask(this.w.day, v.id, this.w.step), key = `${this.w.day}:${who}`; if (!v || !a || !this.near(p, v.x, this.terrain.height(v.x, v.z), v.z, 3) || this.w.given?.includes(key)) return
    if (!this.take(p, a.id, a.n)) return this.note(p, 'Aún no lo tienes todo.')
    this.patch({ given: [...(this.w.given ?? []).filter((q) => q.startsWith(`${this.w.day}:`)), key] }, p.id); this.xp(p, XP.pedido, 'pedidos'); this.gift(p, [{ ...a.gift }])
  }

  private did = new Set<string>()
  private state(p: Player): State { return { inv: p.inv, b: this.builds, obras: this.w.obras, chest: this.w.chest, faro: this.w.faro, hour: this.w.hour } }
  /** ¿Se ha cumplido el paso actual? */
  private met(i: number): boolean {
    const s = STEPS[i], ps = [...this.players.values()]
    switch (s.id) {
      case 'materiales': if (ps.some((p) => this.has(p, 'hacha'))) return true; break
      case 'dormir': return this.did.has('dormir')
      case 'cocinar': return this.did.has('comer')
      case 'lavar': return this.did.has('lavar')
      case 'restos': return this.did.has('restos')
      case 'cueva': return this.w.found.includes('c:-2:0')
      case 'pasarela': return this.w.obras.includes('pasarela')
      case 'bosque': return ps.some((p) => Math.hypot(p.p[0] - PLACES.campamento.x, p.p[2] - PLACES.campamento.z) < 9)
      case 'cumbre': return ps.some((p) => regionOf(p.p[0], p.p[2]) === 1)
      case 'escalera': case 'plaza': case 'faro': case 'puente': return this.w.obras.includes(s.id)
      case 'solar': { const [x, z] = s.at as [number, number]; return ps.some((p) => Math.hypot(p.p[0] - x, p.p[2] - z) < 6 && p.p[1] > 5.5) }
      case 'caja': return this.w.chest
      case 'isla': { const [x, z] = s.at as [number, number]; return ps.some((p) => Math.hypot(p.p[0] - x, p.p[2] - z) < 3) }
      case 'encender': return this.w.faro
      case 'libre': return false
    }
    return ps.some((p) => done(s.need!(this.state(p))))
  }
  private advance() {
    let s = this.w.step
    while (s < STEPS.length - 1 && this.met(s)) { s++; if (STEPS[s].id === 'dormir') this.did.delete('dormir'); if (STEPS[s].id === 'lavar') this.did.delete('lavar'); for (const p of this.players.values()) { this.xp(p, XP.paso); this.tell(p) } }
    if (s !== this.w.step) { this.patch({ step: s }, ''); void this.save().catch(() => {}) }
    for (const f of FAVORS) if (s >= stepIndex(f.from) && !this.w.favors.includes(f.id)) { const p = [...this.players.values()].find((q) => done(f.need(this.state(q)))); if (p) { this.patch({ favors: [...this.w.favors, f.id] }, p.id); for (const q of this.players.values()) this.xp(q, XP.encargo); for (const q of this.players.values()) this.gift(q, f.gift.map((g) => ({ ...g }))) } }
  }

  private give(p: Player, id: ItemId, n: number): boolean {
    const max = ITEMS[id].stack
    const room = p.inv.reduce((s, k) => s + (k.id === id ? max - k.n : 0), 0) + (PACK_SLOTS - p.inv.length) * max
    if (room < n) return false
    for (const k of p.inv) if (k.id === id && n) { const a = Math.min(n, max - k.n); k.n += a; n -= a }
    while (n > 0) { const a = Math.min(n, max); p.inv.push({ id, n: a }); n -= a }
    this.dirty = true
    return true
  }

  private take(p: Player, id: ItemId, n: number): boolean {
    if (p.inv.reduce((s, k) => s + (k.id === id ? k.n : 0), 0) < n) return false
    for (const k of p.inv) if (k.id === id && n) { const a = Math.min(n, k.n); k.n -= a; n -= a }
    p.inv = p.inv.filter((k) => k.n > 0)
    this.dirty = true
    return true
  }

  tick(dt: number) {
    this.clock += dt
    if (this.players.size) {
      this.w.hour += (dt * 24) / (this.w.dayMinutes * 60)
      if (this.w.hour >= 24) { this.w.hour -= 24; this.w.day++ }
      const ps = [...this.players.values()]
      for (const d of this.flock) { if (!d.deadTill) { if (ps.some((p) => Math.abs(p.p[0] - d.pos.x) < 60 && Math.abs(p.p[2] - d.pos.z) < 60)) d.tick(dt, ps, this.w.hour) } else if (this.gameHours > d.deadTill && !ps.some((p) => Math.hypot(p.p[0] - d.pos.x, p.p[2] - d.pos.z) < 9)) d.revive() }
      if ((this.wildT += dt) > 0.7) { this.wildT = 0; this.roam() }
      if ((this.stepT += dt) > 0.3) { this.stepT = 0; this.advance() }
      if ((this.dewT += dt) > 3) { this.dewT = 0; if (this.builds.count('aspersor')) for (const b of this.builds.all.values()) if (b.k === 'huerto' && b.crop && !ripe(b, this.gameHours) && this.sprinkle(b)) this.shown(b) }
      const H = dt / (this.w.dayMinutes * 60) // fracción de día
      for (const p of ps) { const a = [p.food, p.clean, p.rest]; p.food = Math.max(0, p.food - H * 0.75); p.clean = Math.max(0, p.clean - H * 0.42); p.rest = Math.max(0, p.rest - H * 0.6); if ([p.food, p.clean, p.rest].some((v, i) => Math.floor(v * 25) !== Math.floor(a[i] * 25))) this.tell(p) }
      for (const p of ps) if (p.news) this.tell(p)
      for (const p of ps) p.chats = Math.max(0, p.chats - dt)
    }
    if ((this.snapT += dt) >= 1 / 15) {
      this.snapT = 0
      // A cada uno, solo los animales que tiene cerca
      const all = [...this.players.values()].map(pub), H = this.flock.filter((d) => !d.deadTill).map((d) => d.state())
      for (const p of this.players.values()) p.conn.send({ t: 'snap', now: this.clock, hour: this.w.hour, day: this.w.day, players: all, creatures: H.filter((c) => Math.abs(c.p[0] - p.p[0]) < 42 && Math.abs(c.p[2] - p.p[2]) < 42) })
    }
    if ((this.saveT += dt) >= AUTOSAVE_S) {
      this.saveT = 0
      for (const [id, t] of Object.entries(this.w.taken)) if (t <= this.gameHours) { delete this.w.taken[id]; this.dirty = true; this.cast({ t: 'back', id }) }
      for (const [id, t] of Object.entries(this.w.felled)) if (t <= this.gameHours && !this.covered(id)) { delete this.w.felled[id]; this.solids.off.delete(id); this.solids.rev++; this.dirty = true; this.cast({ t: 'back', id }) }
      if (this.dirty) void this.save().catch(() => this.cast({ t: 'note', text: 'No se ha podido guardar el mundo.' }))
    }
  }

  /** Un árbol no rebrota dentro de una casa ni encima de alguien. */
  private covered(id: string) { const d = this.thing(id)!; for (const b of this.builds.all.values()) { const c = centerOf(b); if (Math.hypot(c[0] - d.x, c[1] - d.z) < 1.6) return true } return [...this.players.values()].some((p) => Math.hypot(p.p[0] - d.x, p.p[2] - d.z) < 1.5) }

  /** Las escrituras van en cola: nunca hay dos guardados pisándose. */
  save(): Promise<void> {
    for (const p of this.players.values()) this.remember(p)
    this.w.saved = Date.now()
    this.dirty = false
    const copy = structuredClone(this.w)
    const run = this.chain.then(() => this.store.put(copy))
    this.chain = run.catch(() => { this.dirty = true })
    return run
  }
}

const pub = ({ id, name, look, p, yaw, anim, lantern }: Player): PlayerState => ({ id, name, look, p: p.map((v) => Math.round(v * 1000) / 1000) as V3, yaw: Math.round(yaw * 1000) / 1000, anim, lantern })
const vit = (p: Player): Vitals => ({ food: p.food, clean: p.clean, rest: p.rest, water: p.water, xp: p.xp, st: p.st })
const worth = (c: Cost) => clamp(costOf(c).reduce((n, [, q]) => n + q, 0), 1, 12)
const cleanName = (s: unknown) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 20) || 'Caminante'
function cleanLook(l: any): Look {
  const n = (v: unknown, max: number, d: number) => (Number.isInteger(v) ? clamp(v as number, 0, max) : d)
  const D = DEFAULT_LOOK
  const N = LOOK_N, q = (k: keyof typeof N) => n(l?.[k], N[k] - 1, Number(D[k]))
  return {
    skin: q('skin'), hair: q('hair'), hairStyle: q('hairStyle'), cloak: q('cloak'), tunic: q('tunic'), face: q('face'), eyes: q('eyes'), extra: q('extra'), pants: q('pants'), gar: q('gar'), sex: n(l?.sex, 1, D.sex),
    // Antes la barba era sí o no, y el gorro contaba como peinado
    beard: l?.beard === true ? 1 : q('beard'), hat: l?.hat === undefined && l?.hairStyle === 5 ? 1 : q('hat'), bag: l?.bag !== false,
    build: Number.isFinite(l?.build) ? clamp(l.build, 0, 1) : D.build, tall: Number.isFinite(l?.tall) ? clamp(l.tall, 0.9, 1.1) : 1,
  }
}
