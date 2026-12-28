import { DurableObject } from 'cloudflare:workers'
import type { ClientMsg, ServerMsg, Shared } from '../src/shared/protocol'
import { hashString } from '../src/shared/rng'
import { GameServer, newWorld } from '../src/sim/GameServer'
import { migrate, type SavedWorld, type SaveStore } from '../src/sim/save'

/** Everwild en internet. El Worker sirve el juego y manda a cada jugador a su mundo; cada mundo es un objeto que vive solo mientras alguien juega. */
interface Env { ASSETS: Fetcher; MUNDOS: DurableObjectNamespace<Mundo> }
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', clean = (s: string | null) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
/** Mundos de antes de que hubiera lista: se preguntan una vez por persona, para que nadie pierda el suyo. */
const ANTIGUOS = ['107c84c1263f1b287567b0e36427b30064042052dfcadc674389cf0ce156142d', '3406803640eb59643d61911e1a090a07f6213988e0df2da62c34f103d14a74a4', '7044f895ad633cb2bcc309834d14c30df6ae79756075c790e593d3d94f581ffa', '8fcdccbe3370c76a466f0e8cb5ecaa4cd44dec7e5c9475b5f29e5da7878b1829']
/** Cada persona tiene su propio objeto con la lista de sus mundos. Los dos puntos impiden que coincida con un código. */
const persona = (token: string) => `persona:${token}`
const fresh = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => ALPHA[b % 32]).join('')

export default {
  async fetch(req: Request, env: Env) {
    const u = new URL(req.url); if (u.pathname === '/mundos') return mine(req, env, u); if (u.pathname !== '/ws') return env.ASSETS.fetch(req)
    if (req.headers.get('upgrade') !== 'websocket') return new Response('Aquí solo se entra jugando.', { status: 426 })
    const o = req.headers.get('origin'); if (o && new URL(o).host !== u.host) return new Response('Origen no permitido', { status: 403 })
    const code = clean(u.searchParams.get('mundo')) || fresh(), q = new URL(req.url); q.searchParams.set('mundo', code)
    return env.MUNDOS.getByName(code).fetch(new Request(q, req))
  },
} satisfies ExportedHandler<Env>

/** La lista de mundos de quien pregunta. Se identifica con la misma clave con la que juega. */
async function mine(req: Request, env: Env, u: URL) {
  const o = req.headers.get('origin'); if (req.method !== 'POST' || (o && new URL(o).host !== u.host)) return new Response('No permitido', { status: 403 })
  let b: { token?: unknown; quitar?: unknown }; try { const s = await req.text(); if (s.length > 400) throw 0; b = JSON.parse(s) } catch { return new Response('Petición no válida', { status: 400 }) }
  if (typeof b?.token !== 'string' || b.token.length < 16 || b.token.length > 64) return new Response('Petición no válida', { status: 400 })
  const p = env.MUNDOS.getByName(persona(b.token)); if (typeof b.quitar === 'string') await p.quita(clean(b.quitar))
  return Response.json(await p.lista(b.token), { headers: { 'cache-control': 'no-store' } })
}

const DAY = 86_400_000, KEEP = 5
export class Mundo extends DurableObject<Env> {
  private game: Promise<GameServer | null> | null = null; private live: GameServer | null = null; private timer: ReturnType<typeof setInterval> | null = null; private last = 0
  /** El mundo se guarda en trozos: un valor no puede pasar de 2 MB. Una copia por día, y se quedan las cinco últimas. */
  private store: SaveStore = { put: async (w) => { const s = JSON.stringify(w), day = Math.floor(Date.now() / DAY); this.write('mundo', s); if ((await this.ctx.storage.get<number>('dia')) !== day) { this.write(`copia:${day}`, s); await this.ctx.storage.put('dia', day); for (const k of [...(await this.ctx.storage.list({ prefix: 'copia:' })).keys()]) if (Number(k.split(':')[1]) <= day - KEEP) await this.ctx.storage.delete(k) } }, get: async () => this.read() }
  private write(k: string, s: string) { const n = 400_000, o: Record<string, string> = {}; for (let i = 0; i * n < s.length || !i; i++) o[`${k}:${String(i).padStart(3, '0')}`] = s.slice(i * n, (i + 1) * n); o[`${k}:n`] = String(Object.keys(o).length); void this.ctx.storage.put(o) }
  private async text(k: string) { const n = Number((await this.ctx.storage.get<string>(`${k}:n`)) ?? 0); let s = ''; for (let i = 0; i < n; i++) s += (await this.ctx.storage.get<string>(`${k}:${String(i).padStart(3, '0')}`)) ?? ''; return s }
  private async read(): Promise<SavedWorld | null> {
    const s = await this.text('mundo'); if (!s) return null
    try { return migrate(JSON.parse(s)) } catch (e) { console.error('Guardado dañado, se prueban las copias', e); const today = Math.floor(Date.now() / DAY); for (let d = today; d > today - KEEP; d--) try { const c = await this.text(`copia:${d}`); if (c) return migrate(JSON.parse(c)) } catch { /* la siguiente */ } throw e }
  }
  private open() { return (this.game ??= this.read().then((w) => (this.live = w ? new GameServer(w, this.store) : null)).catch((e) => { this.game = null; throw e })) }
  private run() { if (this.timer) return; this.last = Date.now(); this.timer = setInterval(() => { const now = Date.now(), dt = Math.min(0.25, (now - this.last) / 1000); this.last = now; try { this.live?.tick(dt) } catch (e) { console.error(e) } }, 1000 / 30) }
  /** Se ha ido el último: se guarda y se deja de gastar. */
  private async rest() { if (!this.live || this.live.count) return; if (this.timer) { clearInterval(this.timer); this.timer = null } await this.live.save(); if (!this.live.count) { this.game = null; this.live = null } else this.run() }

  // ───────── La lista de una persona ─────────
  async anota(code: string) { const m = (await this.ctx.storage.get<Record<string, number>>('mios')) ?? {}; m[code] = Date.now(); await this.ctx.storage.put('mios', m) }
  async quita(code: string) { const m = (await this.ctx.storage.get<Record<string, number>>('mios')) ?? {}; delete m[code]; await this.ctx.storage.put('mios', m) }
  async lista(token: string): Promise<Shared[]> {
    const M = this.env.MUNDOS
    if (!(await this.ctx.storage.get('antiguos'))) { const L = await Promise.all(ANTIGUOS.map(async (id) => { try { return await M.get(M.idFromString(id)).ficha(token) } catch (e) { console.error(e); return null } })); for (const f of L) if (f) await this.anota(f.code); await this.ctx.storage.put('antiguos', true) }
    const m = (await this.ctx.storage.get<Record<string, number>>('mios')) ?? {}, codes = Object.keys(m).sort((a, b) => m[b] - m[a]).slice(0, 30)
    return (await Promise.all(codes.map((c) => M.getByName(c).ficha(token).catch(() => null)))).filter((f): f is Shared => !!f)
  }
  /** Lo que se enseña de este mundo a quien ya ha jugado en él; a nadie más. */
  async ficha(token: string): Promise<Shared | null> {
    if (this.live) await this.live.save(); const w = await this.read(); if (!w?.players[token]) return null
    return { code: w.code, name: w.name, day: w.day, saved: w.saved, friends: Object.entries(w.players).filter(([t]) => t !== token).map(([, p]) => p.name).slice(0, 5), here: this.live?.here ?? [] }
  }

  async fetch(req: Request) {
    const code = clean(new URL(req.url).searchParams.get('mundo')), pair = new WebSocketPair(), ws = pair[1]; ws.accept(); this.attend(ws, code)
    return new Response(null, { status: 101, webSocket: pair[0] })
  }
  private attend(ws: WebSocket, code: string) {
    let game: GameServer | null = null, id: string | null = null, hello = false, budget = 120, seen = Date.now(), over = false
    const conn = { send: (m: ServerMsg) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)) }, close: () => ws.close() }
    const beat = setInterval(() => { budget = 120; if (Date.now() - seen > 25_000) { ws.close(1001, 'sin señal'); bye() } }, 1000)
    const bye = () => { if (over) return; over = true; clearInterval(beat); if (game && id) { game.leave(id); void this.rest() } }
    ws.addEventListener('close', bye); ws.addEventListener('error', bye)
    ws.addEventListener('message', async (e) => {
      seen = Date.now(); if (--budget < 0 || typeof e.data !== 'string' || e.data.length > 16384) return
      let m: ClientMsg; try { m = JSON.parse(e.data) } catch { return }
      if (hello) { if (game && id) game.handle(id, m); return }
      if (m?.t !== 'hello' || !m.join) return ws.close()
      hello = true
      try {
        game = await this.open()
        if ('create' in m.join) { if (!game) { const c = m.join.create, w = newWorld(String(c.name ?? ''), hashString(String(c.seed || crypto.randomUUID())), Number(c.dayMinutes), crypto.randomUUID(), code); game = this.live = new GameServer(w, this.store); this.game = Promise.resolve(game); await game.save() } else { conn.send({ t: 'error', code: 'bad', text: 'Ese código ya estaba cogido. Prueba otra vez.' }); return ws.close() } }
        if (!game) { this.game = null; conn.send({ t: 'error', code: 'room', text: `No hay ningún mundo con el código ${code}.` }); return ws.close() }
        if (over) return void this.rest()
        id = game.join(conn, m); if (!id) return ws.close(); this.run(); this.ctx.waitUntil(this.env.MUNDOS.getByName(persona(String(m.token).slice(0, 64))).anota(code))
      } catch (err) { console.error(err); conn.send({ t: 'error', code: 'bad', text: 'El servidor no ha podido abrir ese mundo.' }); ws.close() }
    })
  }
}
