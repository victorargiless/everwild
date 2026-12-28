import { existsSync, mkdirSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { homedir, networkInterfaces } from 'node:os'
import { extname, join } from 'node:path'
import { getAsset } from 'node:sea'

/** Preparación del programa de escritorio. Se carga antes que el servidor. */
export const PORT = 47831, LAN = 47832
const old = join(homedir(), 'Saved Games')
export const HOME = join(existsSync(old) ? old : homedir(), 'Everwild')
mkdirSync(HOME, { recursive: true })
process.env.EVERWILD_SAVES = join(HOME, 'mundos compartidos'); process.env.PORT = String(PORT); process.env.EVERWILD_HOST = '127.0.0.1'

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.png': 'image/png' }
export const live = { open: 0, seen: false, zero: Date.now(), lan: false }
/** Direcciones de este ordenador en la red, sin las de máquinas virtuales. */
const addresses = () => Object.entries(networkInterfaces()).filter(([n]) => !/vEthernet|VirtualBox|VMware|WSL|Loopback/i.test(n)).flatMap(([, l]) => l ?? []).filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map((a) => `ws://${a.address}:${LAN}/ws`)

export const desk = {
  shared: undefined as undefined | (() => void),
  route(req: IncomingMessage, res: ServerResponse) {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0]), mine = /^(::ffff:)?127\./.test(req.socket.remoteAddress ?? '')
    if (path === '/everwild') { res.end('everwild'); return true }
    if (path === '/red' && mine) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(live.lan ? addresses() : [])); return true }
    // Mientras la ventana siga abierta, esta respuesta no termina: así se sabe cuándo cerrar
    if (path === '/vivo' && mine) { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write(':\n\n'); live.open++; live.seen = true; res.on('close', () => { live.open--; live.zero = Date.now() }); return true }
    const file = path === '/' ? 'index.html' : path.slice(1)
    try {
      let b = Buffer.from(getAsset(file)); if (file === 'index.html') b = Buffer.from(b.toString('utf8').replace('</body>', "<script>new EventSource('/vivo')</script></body>"))
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': b.length, 'cache-control': 'no-cache' }); res.end(b)
    } catch { res.writeHead(404); res.end('No existe') }
    return true
  },
}
;(globalThis as unknown as { everwild: object }).everwild = desk
