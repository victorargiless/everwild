import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import WebSocket from 'ws'
import { DEFAULT_LOOK, PROTOCOL, type ClientMsg, type ServerMsg, type V3 } from '../src/shared/protocol'
import { ScatterCache } from '../src/shared/scatter'
import { Builds } from '../src/shared/builds'
import { pois, solids } from '../src/shared/decor'
import { Terrain } from '../src/shared/terrain'

const PORT = 8911
let dir: string, srv: ChildProcess

async function up() {
  srv = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(PORT), EVERWILD_SAVES: dir } })
  await new Promise<void>((ok, ko) => { srv.stdout!.on('data', (d) => String(d).includes('EVERWILD en') && ok()); srv.stderr!.on('data', (d) => console.error(String(d))); srv.on('exit', () => ko(new Error('el servidor no arranca'))) })
}
async function down() { const p = new Promise((r) => srv.once('exit', r)); srv.kill('SIGTERM'); await p }

class Client {
  msgs: ServerMsg[] = []
  pos: V3 = [0, 0, 0]
  n = 0
  private constructor(private ws: WebSocket, readonly token: string) {}
  static async open(token: string, name: string, join: Extract<ClientMsg, { t: 'hello' }>['join']) {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`)
    const c = new Client(ws, token)
    ws.on('message', (d) => { const m = JSON.parse(String(d)) as ServerMsg; c.msgs.push(m); if (m.t === 'welcome') c.pos = m.me.p; if (m.t === 'fix') c.pos = m.p })
    await new Promise((r) => ws.once('open', r))
    c.send({ t: 'hello', v: PROTOCOL, token, name, look: DEFAULT_LOOK, join })
    return c
  }
  send(m: ClientMsg) { this.ws.send(JSON.stringify(m)) }
  async wait<T extends ServerMsg['t']>(t: T, ok: (m: Extract<ServerMsg, { t: T }>) => boolean = () => true, ms = 4000): Promise<Extract<ServerMsg, { t: T }>> {
    const end = Date.now() + ms
    while (Date.now() < end) { const m = this.msgs.find((m) => m.t === t && ok(m as any)); if (m) return m as any; await new Promise((r) => setTimeout(r, 15)) }
    throw new Error(`no ha llegado «${t}»`)
  }
  /** Camina de verdad, a velocidad de carrera, hasta el punto. */
  async walk(t: Terrain, x: number, z: number) {
    for (;;) {
      const dx = x - this.pos[0], dz = z - this.pos[2], d = Math.hypot(dx, dz)
      if (d < 0.5) return
      const s = Math.min(d, 6.2 * 0.05), nx = this.pos[0] + (dx / d) * s, nz = this.pos[2] + (dz / d) * s
      this.pos = [nx, t.height(nx, nz), nz]
      this.send({ t: 'move', n: this.n++, p: this.pos, yaw: 0, anim: 'run' })
      await new Promise((r) => setTimeout(r, 50))
    }
  }
  close() { return new Promise((r) => { this.ws.once('close', r); this.ws.close() }) }
}

before(async () => { dir = await mkdtemp(join(tmpdir(), 'everwild-')); await up() })
after(down)

test('dos clientes independientes comparten, chocan, se caen, vuelven y nada se pierde', { timeout: 120_000 }, async () => {
  const a = await Client.open('token-de-ana', 'Ana', { create: { name: 'Prueba', seed: 'raíz', dayMinutes: 24 } })
  const wa = await a.wait('welcome'), code = wa.world.code
  const b = await Client.open('token-de-blai', 'Blai', { code })
  const wb = await b.wait('welcome')
  assert.equal(wb.world.seed, wa.world.seed)
  assert.equal(wb.players[0].name, 'Ana')
  assert.equal((await a.wait('joined')).player.name, 'Blai')

  const t = new Terrain(wa.world.seed), sc = new ScatterCache(t)
  // Movimiento visto por el otro cliente
  await a.walk(t, 111, 98)
  await b.wait('snap', (m) => m.players.some((p) => p.name === 'Ana' && Math.abs(p.p[2] - 98) < 1))

  // Un salto imposible se rechaza
  a.send({ t: 'move', n: 1, p: [20, 5, 40], yaw: 0, anim: 'run' })
  await a.wait('fix')

  // Los dos intentan coger lo mismo a la vez: solo uno lo consigue
  const near = sc.all.filter((p) => ['rama', 'flor', 'baya'].includes(p.kind)).sort((p, q) => Math.hypot(p.x - 113, p.z - 101) - Math.hypot(q.x - 113, q.z - 101))
  const far = near[near.length - 1]
  a.send({ t: 'pick', id: far.id })
  const target = near[0]
  await Promise.all([a.walk(t, target.x + 0.6, target.z), b.walk(t, target.x - 0.6, target.z)])
  a.send({ t: 'pick', id: target.id }); b.send({ t: 'pick', id: target.id })
  await a.wait('taken', (m) => m.id === target.id); await b.wait('taken', (m) => m.id === target.id)
  await new Promise((r) => setTimeout(r, 200))
  const got = [a, b].filter((c) => c.msgs.some((m) => m.t === 'inv' && m.got))
  assert.equal(got.length, 1, 'solo uno recibe el objeto')
  assert.ok(!a.msgs.some((m) => m.t === 'taken' && m.id === far.id), 'no se recoge a distancia')

  // Construir juntos: se ve en los dos lados, se cobra una vez y se respetan las reglas
  const pick = async (kind: string, n: number) => { const L = sc.all.filter((p) => p.kind === kind && Math.hypot(p.x - 113, p.z - 101) < 22 && p.id !== target.id).sort((p, q) => Math.hypot(p.x - b.pos[0], p.z - b.pos[2]) - Math.hypot(q.x - b.pos[0], q.z - b.pos[2])).slice(0, n); for (const p of L) { await b.walk(t, p.x, p.z); b.send({ t: 'pick', id: p.id }); await new Promise((r) => setTimeout(r, 60)) } }
  await pick('rama', 6); await pick('piedra', 8)
  const builds = new Builds(t, solids(t), pois(t)); let spot: [number, number] | null = null; for (let x = 108; x < 122 && !spot; x++) for (let z = 96; z < 110 && !spot; z++) if (!builds.why({ k: 'hoguera', x, z, r: 0 })) spot = [x, z]
  assert.ok(spot); await b.walk(t, spot[0] + 0.5, spot[1] + 2.5)
  b.send({ t: 'build', k: 'tejado', x: spot[0], z: spot[1], r: 0, v: 0 }); await b.wait('note', (m) => m.text.includes('nivel'))
  b.send({ t: 'build', k: 'hoguera', x: spot[0], z: spot[1], r: 0, v: 0 }); const made = await a.wait('built', (m) => m.b.k === 'hoguera')
  a.send({ t: 'build', k: 'hoguera', x: spot[0], z: spot[1], r: 0, v: 0 }); await new Promise((r) => setTimeout(r, 200)); assert.equal(a.msgs.filter((m) => m.t === 'built').length, 1)
  assert.ok(wb.world.duo || b.msgs.some((m) => m.t === 'world' && m.patch.duo), 'sabe que es una aventura de dos')
  // Chocar los cinco: hace falta estar juntos
  const mb = await b.wait('welcome'); a.send({ t: 'five', id: mb.me.id }); await a.walk(t, b.pos[0] + 0.8, b.pos[2]); a.send({ t: 'five', id: mb.me.id }); await b.wait('five')
  a.send({ t: 'chat', text: '  hola   Blai ' })
  assert.equal((await b.wait('chat')).text, 'hola Blai')

  // Reconexión con el mismo jugador
  const kept = [...b.pos]
  await b.close()
  assert.equal((await a.wait('left')).name, 'Blai')
  const b2 = await Client.open('token-de-blai', 'Blai', { code })
  const back = await b2.wait('welcome')
  assert.ok(Math.hypot(back.me.p[0] - kept[0], back.me.p[2] - kept[2]) < 0.6, 'vuelve donde estaba')
  await a.close(); await b2.close()

  // Apagar el servidor y volver a encenderlo
  await down(); await up()
  const again = await Client.open(got[0].token, 'X', { code })
  const w = await again.wait('welcome')
  assert.ok(w.world.built.some((q) => q.id === made.b.id)); assert.ok(w.world.taken.includes(target.id)); assert.ok(w.inv.length > 0)
  await again.close()

  // Archivo corrupto: se recupera de la copia
  await down()
  const good = await readFile(join(dir, `${code}.json`), 'utf8')
  if (!(await readdir(join(dir, 'copias'))).length) await writeFile(join(dir, 'copias', `${code}_1.json`), good)
  await writeFile(join(dir, `${code}.json`), good.slice(0, 50))
  await up()
  const saved = await Client.open('token-de-ana', 'Ana', { code })
  assert.equal((await saved.wait('welcome')).world.name, 'Prueba')
  const bad = await Client.open('token-de-otro', 'Otro', { code: 'ZZZZZZ' })
  assert.equal((await bad.wait('error')).code, 'room')
  await saved.close()
})
