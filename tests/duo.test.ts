import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_LOOK, PROTOCOL, type ServerMsg } from '../src/shared/protocol'
import { stepIndex } from '../src/shared/story'
import { GameServer, newWorld } from '../src/sim/GameServer'

test('entre dos: un caballo lleva a ambos, y el faro solo se enciende con los dos', () => {
  const w = newWorld('Dúo', 5, 24, 'x', 'DUO'); w.step = stepIndex('encender'); w.obras = ['escalera', 'plaza', 'pasarela', 'faro']; w.hour = 21.5; w.horses = [{ id: 16, owner: 'token-an', x: 113, z: 99 }]
  const g = new GameServer(w, { put: async () => {}, get: async () => null }), log: ServerMsg[][] = [[], []]
  const ids = ['Ana', 'Blai'].map((name, i) => g.join({ send: (m) => log[i].push(m), close() {} }, { t: 'hello', v: PROTOCOL, token: ['token-ana1', 'token-blai'][i], name, look: DEFAULT_LOOK, join: { code: 'DUO' } })!) as [string, string]
  const P = (i: number) => (g as any).players.get(ids[i]), horse = [...(g as any).herd.values()].find((b: any) => b.owner); assert.ok(horse, 'el caballo guardado vuelve')
  horse.pos.x = P(0).p[0] + 1; horse.pos.z = P(0).p[2]; horse.pos.y = P(0).p[1]
  g.handle(ids[0], { t: 'mount', id: horse.id }); assert.equal(horse.rider, ids[0]); g.handle(ids[1], { t: 'mount', id: horse.id }); assert.equal(horse.rider, ids[0]); assert.equal(P(1).seat, ids[0], 'el otro sube detrás')
  const [x0, , z0] = P(0).p; let x = x0; for (let k = 0; k < 40; k++) { g.tick(0.05); x += 0.45; for (const i of [0, 1]) g.handle(ids[i], { t: 'move', n: k, p: [x, g.terrain.height(x, z0), z0], yaw: 1.57, anim: 'ride' }) }
  assert.ok(P(0).p[0] > x0 + 15 && P(1).p[0] > x0 + 15, `van juntos a galope: ${P(0).p[0] - x0}, ${P(1).p[0] - x0}`); assert.ok(Math.abs(horse.pos.x - P(0).p[0]) < 0.6)
  g.handle(ids[0], { t: 'dismount' }); assert.equal(horse.rider, ''); assert.equal(P(1).seat, '')
  P(0).p = [74, g.terrain.height(74, 13.5), 13.5]; g.handle(ids[0], { t: 'use', id: 'faro' }); assert.equal(w.faro, false, 'falta el otro'); assert.ok(log[0].some((m) => m.t === 'note' && m.text.includes('sujeta la lente')))
  P(1).p = [75, g.terrain.height(75, 13.5), 13.5]; g.handle(ids[1], { t: 'use', id: 'faro' }); assert.equal(w.faro, true)
  g.tick(0.5); assert.ok(log.every((L) => L.some((m) => m.t === 'world' && m.patch.faro)))
})
