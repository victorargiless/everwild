import { PROTOCOL, type ClientMsg, type Look, type ServerMsg } from '../../shared/protocol'
import { GameServer } from '../../sim/GameServer'
import type { SavedWorld } from '../../sim/save'
import { localStore } from './idb'

export type LinkState = 'on' | 'lost' | 'closed'
/** Hilo con el servidor. El juego no sabe si el servidor está en la página o en otra máquina. */
export interface Link { send(m: ClientMsg): void; onMsg: (m: ServerMsg) => void; onState: (s: LinkState) => void; readonly remote: boolean; tick(dt: number): void; close(): void }
export interface Who { token: string; name: string; look: Look }

export class LocalLink implements Link {
  onMsg: (m: ServerMsg) => void = () => {}
  onState: (s: LinkState) => void = () => {}
  readonly remote = false
  private g: GameServer
  private id: string | null = null
  private q: ServerMsg[] = []
  constructor(w: SavedWorld, private who: Who) {
    this.g = new GameServer(w, localStore)
    addEventListener('pagehide', this.bye); document.addEventListener('visibilitychange', this.bye)
  }
  private bye = () => { if (this.id && document.visibilityState !== 'visible') void this.g.save().catch(() => {}) }
  start() { this.id = this.g.join({ send: (m) => this.q.push(structuredClone(m)), close() {} }, { t: 'hello', v: PROTOCOL, ...this.who, join: { code: '' } }) }
  send(m: ClientMsg) { if (this.id) this.g.handle(this.id, structuredClone(m)) }
  tick(dt: number) { this.g.tick(dt); const q = this.q; this.q = []; for (const m of q) this.onMsg(m) }
  close() { removeEventListener('pagehide', this.bye); document.removeEventListener('visibilitychange', this.bye); if (this.id) this.g.leave(this.id); this.id = null }
}

export class SocketLink implements Link {
  onMsg: (m: ServerMsg) => void = () => {}
  onState: (s: LinkState) => void = () => {}
  readonly remote = true
  private ws: WebSocket | null = null
  private code: string | null = null
  private tries = 0
  private dead = false
  private timer = 0
  constructor(private url: string, private who: Who, private join: { code: string } | { create: { name: string; seed: string; dayMinutes: number } }) {}
  start() {
    let ws: WebSocket
    const code = this.code ?? ('code' in this.join ? this.join.code : null), at = code ? `${this.url}${this.url.includes('?') ? '&' : '?'}mundo=${encodeURIComponent(code)}` : this.url // Así se sabe a qué mundo va antes de abrirlo
    try { ws = new WebSocket(at) } catch { this.onMsg({ t: 'error', code: 'bad', text: 'La dirección del servidor no es válida.' }); return }
    this.ws = ws
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, ...this.who, join: this.code ? { code: this.code } : this.join }))
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data) as ServerMsg
      if (m.t === 'welcome') { this.code = m.world.code; this.tries = 0; this.onState('on') }
      if (m.t === 'error') this.dead = true
      this.onMsg(m)
    }
    ws.onclose = () => {
      if (this.dead) return
      if (!this.code) { this.dead = true; this.onMsg({ t: 'error', code: 'bad', text: 'No se puede conectar con el servidor. Comprueba que está en marcha.' }); return }
      // Se cayó en plena partida: se reintenta solo, cada vez con más calma.
      this.onState('lost'); this.timer = window.setTimeout(() => this.start(), Math.min(8000, 600 * 2 ** this.tries++))
    }
  }
  /** Quieto no hace falta repetir veinte veces por segundo que sigues en el mismo sitio: basta con dos. */
  private lastMove = ''; private lastAt = 0
  send(m: ClientMsg) { if (this.ws?.readyState !== WebSocket.OPEN) return; if (m.t === 'move') { const k = JSON.stringify([m.p, m.yaw, m.anim]), now = performance.now(); if (k === this.lastMove && now - this.lastAt < 500) return; this.lastMove = k; this.lastAt = now } this.ws.send(JSON.stringify(m)) }
  tick() {}
  close() { this.dead = true; clearTimeout(this.timer); this.ws?.close(); this.onState('closed') }
}
