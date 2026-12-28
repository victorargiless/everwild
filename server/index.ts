import { randomInt, randomUUID } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync } from 'node:fs'
import { copyFile, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocketServer, type WebSocket } from 'ws'
import type { ClientMsg, ServerMsg } from '../src/shared/protocol'
import { hashString } from '../src/shared/rng'
import { GameServer, newWorld } from '../src/sim/GameServer'
import { migrate, type SavedWorld, type SaveStore } from '../src/sim/save'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const DIST = join(ROOT, 'dist')
const SAVES = resolve(process.env.EVERWILD_SAVES ?? join(ROOT, 'saves'))
const PORT = Number(process.env.PORT ?? 8787)
const BACKUPS = 8
const BACKUP_EVERY = 10 * 60_000

mkdirSync(join(SAVES, 'copias'), { recursive: true })
/** El programa de escritorio pone aquí sus rutas y se entera de cuándo hace falta abrir la red. */
export const desk: { route?: (req: IncomingMessage, res: ServerResponse) => boolean; shared?: () => void } = (globalThis as unknown as { everwild?: object }).everwild ?? {}

/** Un archivo por mundo. Se escribe aparte y se renombra: un corte de luz no lo deja a medias. */
const store: SaveStore & { load(code: string): Promise<SavedWorld | null> } = {
  async put(w) {
    const file = join(SAVES, `${w.code}.json`)
    if (existsSync(file)) {
      const old = (await copies(w.code)).map((f) => Number(f.split('_')[1].replace('.json', '')))
      if (!old.length || Date.now() - Math.max(...old) > BACKUP_EVERY) {
        await copyFile(file, join(SAVES, 'copias', `${w.code}_${Date.now()}.json`))
        for (const f of (await copies(w.code)).slice(0, -BACKUPS)) await unlink(join(SAVES, 'copias', f))
      }
    }
    await writeFile(file + '.tmp', JSON.stringify(w))
    await rename(file + '.tmp', file)
  },
  async get(id) { return this.load(id) },
  async load(code) {
    const file = join(SAVES, `${code}.json`)
    if (!existsSync(file)) return null
    try { return migrate(JSON.parse(await readFile(file, 'utf8'))) } catch (e) {
      console.error(`[guardado] ${code} dañado: ${(e as Error).message}. Se prueban las copias.`)
      for (const f of (await copies(code)).reverse()) {
        try { const w = migrate(JSON.parse(await readFile(join(SAVES, 'copias', f), 'utf8'))); await copyFile(file, `${file}.roto`); console.log(`[guardado] ${code} recuperado de ${f}`); return w } catch { /* siguiente copia */ }
      }
      throw e
    }
  },
}
async function copies(code: string) { return (await readdir(join(SAVES, 'copias'))).filter((f) => f.startsWith(code + '_')).sort() }

const worlds = new Map<string, Promise<GameServer>>()
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const freshCode = () => { for (;;) { const c = Array.from({ length: 6 }, () => ALPHA[randomInt(ALPHA.length)]).join(''); if (!worlds.has(c) && !existsSync(join(SAVES, c + '.json'))) return c } }

async function open(code: string): Promise<GameServer | null> {
  const live = worlds.get(code)
  if (live) return live
  if (!existsSync(join(SAVES, `${code}.json`))) return null
  const p = store.load(code).then((w) => new GameServer(w!, store))
  worlds.set(code, p)
  p.catch(() => worlds.delete(code))
  return p
}

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png' }
const answer = (req: IncomingMessage, res: ServerResponse) => {
  if (desk.route?.(req, res)) return
  const path = decodeURIComponent((req.url ?? '/').split('?')[0])
  const file = resolve(DIST, '.' + (path === '/' ? '/index.html' : path))
  if (file.startsWith(DIST + sep) && existsSync(file) && extname(file)) {
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  } else { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end(existsSync(DIST) ? 'No existe' : 'Falta compilar el juego: npm run build') }
}
export const http = createServer(answer)

const attend = (ws: WebSocket) => {
  let game: GameServer | null = null, id: string | null = null, hello = false, alive = true, budget = 120
  const conn = { send: (m: ServerMsg) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)) }, close: () => ws.close() }
  const beat = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping() }, 10_000)
  const refill = setInterval(() => { budget = 120 }, 1000)
  ws.on('pong', () => { alive = true })
  ws.on('message', async (raw) => {
    if (--budget < 0) return
    let m: ClientMsg
    try { m = JSON.parse(String(raw)) } catch { return }
    if (!hello) {
      if (m?.t !== 'hello' || !m.join) return ws.close()
      hello = true
      try {
        if ('create' in m.join) {
          const c = m.join.create, code = freshCode()
          const w = newWorld(String(c.name ?? ''), hashString(String(c.seed || randomUUID())), Number(c.dayMinutes), randomUUID(), code)
          const p = Promise.resolve(new GameServer(w, store))
          worlds.set(code, p); game = await p; await game.save(); desk.shared?.()
        } else {
          const code = String(m.join.code).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
          game = await open(code)
          if (!game) { conn.send({ t: 'error', code: 'room', text: `No hay ningún mundo con el código ${code || 'vacío'}.` }); return ws.close() }
          desk.shared?.()
        }
        if (ws.readyState !== ws.OPEN) return
        id = game.join(conn, m)
        if (!id) ws.close(); else console.log(`[${game.w.code}] entra ${m.name} (${game.count})`)
      } catch (e) { console.error(e); conn.send({ t: 'error', code: 'bad', text: 'El servidor no ha podido abrir ese mundo.' }); ws.close() }
      return
    }
    if (game && id) game.handle(id, m)
  })
  ws.on('close', () => { clearInterval(beat); clearInterval(refill); if (game && id) { game.leave(id); console.log(`[${game.w.code}] sale (${game.count})`) } })
  ws.on('error', () => ws.terminate())
}
new WebSocketServer({ server: http, path: '/ws', maxPayload: 16 * 1024 }).on('connection', attend)
/** Otra puerta al mismo servidor, para la red de casa. */
export const door = () => { const h = createServer(answer); new WebSocketServer({ server: h, path: '/ws', maxPayload: 16 * 1024 }).on('connection', attend); return h }

let last = performance.now()
setInterval(async () => {
  const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000)
  last = now
  for (const p of worlds.values()) { try { (await p).tick(dt) } catch (e) { console.error(e) } }
}, 1000 / 30)

export async function quit() {
  for (const p of worlds.values()) try { await (await p).save() } catch (e) { console.error(e) }
  process.exit(0)
}
process.on('SIGINT', quit); process.on('SIGTERM', quit)

http.listen(PORT, process.env.EVERWILD_HOST, () => console.log(`EVERWILD en http://localhost:${PORT} · mundos en ${SAVES}`))
