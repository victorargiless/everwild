import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Built } from '../src/shared/builds'
import { PIECES, RECIPES, type PieceId } from '../src/shared/craft'
import { CROP, CROPS, stageOf } from '../src/shared/farm'
import { ITEMS } from '../src/shared/items'
import { DEFAULT_LOOK, PROTOCOL, type ServerMsg } from '../src/shared/protocol'
import { T } from '../src/shared/terrain'
import { GameServer, newWorld } from '../src/sim/GameServer'

const setup = () => {
  const got: ServerMsg[] = [], w = newWorld('Huerto', 7, 24, 'w', 'ABCDEF'), s: any = new GameServer(w, { put: async () => {}, get: async () => null })
  const id = s.join({ send: (m: ServerMsg) => got.push(m), close() {} }, { t: 'hello', v: PROTOCOL, token: 'x'.repeat(20), name: 'V', look: DEFAULT_LOOK, join: { code: 'ABCDEF' } }), p = s.players.get(id); p.xp = 1e5; w.step = 12; p.st = Object.fromEntries(Object.keys(p.st).map((k) => [k, 999]))
  let spot: [number, number] = [0, 0]; const X = Math.floor(p.p[0]), Z = Math.floor(p.p[2]); out: for (let r = 0; r < 200; r++) for (let a = -r; a <= r; a++) for (const b of [-r, r]) { let ok = true; for (let i = 0; i < 9 && ok; i++) for (let j = 0; j < 9 && ok; j++) if (s.terrain.type(X + a + i, Z + b + j) !== T.hierba || s.builds.why({ k: 'hoguera', x: X + a + i, z: Z + b + j, r: 0 })) ok = false; if (ok) { spot = [X + a, Z + b]; break out } }
  p.p = [spot[0] + 4.5, s.terrain.height(...spot), spot[1] + 4.5]; let n = 0
  const put = (k: PieceId, i: number, j: number, more: Partial<Built> = {}): Built => { const b: Built = { id: `t${n++}`, k, x: spot[0] + i, z: spot[1] + j, r: 0, v: 0, ...more }; w.built.push(b); s.builds.add(b); return b }
  const have = (i: string) => p.inv.filter((k: any) => k.id === i).reduce((a: number, k: any) => a + k.n, 0), pass = (h: number) => { w.hour += h; while (w.hour >= 24) { w.hour -= 24; w.day++ } }, now = () => w.day * 24 + w.hour, add = (i: string, q: number) => s.give(p, i, q)
  return { s, w, p, id, put, have, pass, now, add, got, do: (m: any) => s.handle(id, m) }
}

test('el huerto: se planta, solo crece mojado, no se muere y se cosecha', () => {
  const g = setup(), L = [[3, 4], [4, 4], [5, 4], [3, 5]].map(([a, b]) => g.put('huerto', a, b)); const b = L[1]
  g.do({ t: 'plant', id: b.id, crop: 'zanahoria', all: true }); assert.ok(!b.crop, 'sin semillas no'); g.add('semilla', 3); g.do({ t: 'plant', id: b.id, crop: 'zanahoria', all: true }); assert.equal(L.filter((q) => q.crop).length, 3, 'hasta donde llegan las semillas'); assert.equal(g.have('semilla'), 0)
  g.pass(100); assert.equal(stageOf(b, g.now()), 0, 'seco no crece'); g.do({ t: 'water', id: b.id }); assert.equal(stageOf(b, g.now()), 0); g.add('regadera', 1); g.do({ t: 'water', id: b.id }); assert.ok(!b.wet, 'vacía'); g.put('barril', 4, 6); g.do({ t: 'fill' }); assert.equal(g.p.water, 12)
  g.do({ t: 'water', id: b.id }); assert.equal(g.p.water, 9, 'riega las tres de alrededor'); g.do({ t: 'harvest', id: b.id }); assert.equal(g.have('zanahoria'), 0); g.pass(12); assert.equal(stageOf(b, g.now()), 1); g.pass(13); assert.equal(stageOf(b, g.now()), 3)
  g.do({ t: 'harvest', id: b.id }); assert.equal(g.have('zanahoria'), CROP.zanahoria!.n); assert.ok(g.have('semilla') >= 1); assert.ok(!b.crop); g.put('espantapajaros', 7, 4); g.do({ t: 'harvest', id: L[0].id }); assert.equal(g.have('zanahoria'), CROP.zanahoria!.n * 2 + 1)
})
test('dos riegos sumados y el molinillo riega solo', () => {
  const g = setup(), b = g.put('huerto', 4, 4); g.add('semilla', 5); g.add('regadera', 1); g.p.water = 12; g.do({ t: 'plant', id: b.id, crop: 'maiz', all: false }); g.do({ t: 'water', id: b.id }); g.pass(30); assert.notEqual(stageOf(b, g.now()), 3); g.do({ t: 'water', id: b.id }); g.pass(21); assert.equal(stageOf(b, g.now()), 3)
  const c = g.put('huerto', 2, 4); g.put('aspersor', 3, 6); g.do({ t: 'plant', id: c.id, crop: 'maiz', all: false }); for (let i = 0; i < 10; i++) { g.pass(6); for (let k = 0; k < 70; k++) g.s.tick(0.05) } assert.equal(stageOf(c, g.now()), 3)
})
test('despensa: solo comida, se saca, no se quita llena y se cocina con lo de dentro', () => {
  const g = setup(), d = g.put('despensa', 4, 2), k = g.put('cocina', 4, 5); g.add('patata', 5); g.add('huevo', 3); g.add('piedra', 9)
  g.do({ t: 'stow', id: d.id, item: 'piedra', n: 9, out: false }); assert.equal(g.have('piedra'), 9); g.do({ t: 'stow', id: d.id, item: 'patata', n: 5, out: false }); g.do({ t: 'stow', id: d.id, item: 'huevo', n: 99, out: false }); assert.equal(g.have('huevo'), 0); assert.deepEqual(d.store, [{ id: 'patata', n: 5 }, { id: 'huevo', n: 3 }])
  g.do({ t: 'raze', id: d.id }); assert.ok(g.s.builds.all.has(d.id), 'llena no se quita'); g.do({ t: 'craft', id: 'tortilla' }); assert.equal(g.have('tortilla'), 1); assert.deepEqual(d.store, [{ id: 'patata', n: 3 }, { id: 'huevo', n: 1 }]); g.do({ t: 'craft', id: 'tortilla' }); assert.equal(g.have('tortilla'), 1)
  g.do({ t: 'stow', id: d.id, item: 'patata', n: 1, out: true }); assert.equal(g.have('patata'), 1); g.do({ t: 'stow', id: d.id, item: 'patata', n: 50, out: true }); g.do({ t: 'stow', id: d.id, item: 'huevo', n: 50, out: true }); assert.equal(g.have('patata'), 3); g.do({ t: 'raze', id: d.id }); assert.ok(!g.s.builds.all.has(d.id)); void k
  for (const bad of [{ n: -1 }, { n: 1.5 }, { n: NaN }, { item: 'nada' }, { item: 'constructor' }]) g.do({ t: 'stow', id: k.id, item: 'patata', n: 1, out: false, ...bad })
})
test('secadero y gallinero', () => {
  const g = setup(), d = g.put('secadero', 4, 5), h = g.put('gallinero', 4, 3, { at: 0 }); g.add('carne', 6); g.do({ t: 'harvest', id: d.id }); assert.equal(g.have('carne'), 2); g.do({ t: 'harvest', id: d.id }); assert.equal(g.have('cecina'), 0); g.pass(21); g.do({ t: 'harvest', id: d.id }); assert.equal(g.have('cecina'), 4); assert.ok(!d.crop)
  g.do({ t: 'harvest', id: h.id }); g.do({ t: 'harvest', id: h.id }); assert.equal(g.have('huevo'), 3)
})
test('todo lo que piden las recetas y las piezas existe y se puede conseguir', () => {
  const made = new Set(RECIPES.map((r) => r.id)); for (const r of [...RECIPES, ...PIECES]) for (const k of Object.keys(r.cost)) assert.ok(k in ITEMS, k); for (const c of CROPS) assert.ok(!made.has(c.id))
})
