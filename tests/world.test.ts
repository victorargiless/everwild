import assert from 'node:assert/strict'
import { asks } from '../src/shared/daily'
import { ITEMS } from '../src/shared/items'
import { levelOf, MAX_LEVEL, NONE, passed, type Stats, TRIAL, opensAt, unlocked, xpFor } from '../src/shared/level'
import { test } from 'node:test'
import { Builds, HOUSE_NEEDS, type Built } from '../src/shared/builds'
import { OBRAS, PIECES, type PieceId } from '../src/shared/craft'
import { decor, gates, pois, SOLAR, solids, unbuilt } from '../src/shared/decor'
import { route, travel } from '../src/shared/movement'
import { LAND_OWN } from '../src/shared/land'
import { ScatterCache } from '../src/shared/scatter'
import { STEPS } from '../src/shared/story'
import { PLACES, T, Terrain } from '../src/shared/terrain'
import { mouthOf, patches } from '../src/shared/wild'
import { migrate } from '../src/sim/save'

test('la misma semilla da el mismo mundo y otra lo cambia', () => {
  const a = new ScatterCache(new Terrain(7)), b = new ScatterCache(new Terrain(7)), c = new ScatterCache(new Terrain(8))
  assert.deepEqual(a.all, b.all); assert.notDeepEqual(a.all, c.all); assert.equal(a.find(a.all[5].id), a.all[5])
})

test('con cualquier semilla se puede terminar: caminos y recursos', () => {
  for (let s = 0; s < 25; s++) {
    if (s > 7) break; const t = new Terrain(s * 7919), k = solids(t), all = new ScatterCache(t).all; k.gates = gates(t, []); k.off = new Set(unbuilt([])); const from: [number, number] = [PLACES.inicio.x, PLACES.inicio.z], near = (o: { x: number; z: number }) => Math.hypot(o.x - from[0], o.z - from[1]) < 26
    const walk = (a: [number, number], b: [number, number]) => { let p = a; for (let q = 0; q < 40; q++) { const r = travel(t, k, p, b); if (!r.length) return false; p = r.at(-1)!; if (Math.hypot(p[0] - b[0], p[1] - b[1]) < 1.2) return true } return false }, reach = (x: number, z: number) => walk(from, [x, z])
    // Al empezar solo se pisa la terraza baja, y ahí tiene que haber de todo
    const n: Record<string, number> = {}; for (const o of all) if (near(o) && reach(o.x, o.z)) n[o.kind] = (n[o.kind] ?? 0) + 1
    assert.ok(n.rama >= 6 && n.piedra >= 7 && n.fibra >= 8, `semilla ${s}: ${JSON.stringify(n)}`)
    const trees = decor(t).filter((d) => d.kind === 'olmo' && near(d)); assert.ok(trees.length >= 8, `semilla ${s}: ${trees.length} árboles`)
    assert.ok(!reach(42, 42), 'la escalera corta el paso'); const o1 = ['escalera'], o2 = ['escalera', 'plaza', 'mercado', 'farolas', 'molino', 'faro', 'puente', 'pasarela']
    k.gates = gates(t, o1); k.rev++; assert.ok(reach(42, 42)); assert.ok(!reach(9, 16), 'el puente corta el paso'); assert.ok(!walk([64.5, 833], [30.5, 830.5]), 'el puente colgante corta el paso')
    for (const o of OBRAS) if (o.id !== 'puente' && o.id !== 'derrumbe') assert.ok(reach(o.x, o.z + 0.2) || reach(o.x + 1.5, o.z + 1.5), `${o.id} con semilla ${s}`)
    k.gates = gates(t, o2); k.off = new Set(unbuilt(o2)); k.rev++; for (const q of STEPS) if (Array.isArray(q.at)) assert.ok(reach(...q.at), `${q.id} con semilla ${s}`)
  }
})

test('la casa cabe en el solar y las reglas de colocación se cumplen', () => {
  const t = new Terrain(3), k = solids(t), b = new Builds(t, k, pois(t)); let i = 0
  const put = (q: PieceId, x: number, z: number, r = 0) => { const p: Built = { id: `t${i++}`, k: q, x, z, r, v: 0 }; assert.equal(b.why(p), null, `${q} ${x},${z}`); b.add(p) }
  const { x0, z0 } = SOLAR; for (let x = 0; x < 4; x++) for (let z = 0; z < 3; z++) { put('suelo', x0 + 1 + x, z0 + 1 + z); put('tejado', x0 + 1 + x, z0 + 1 + z) }
  for (let x = 0; x < 4; x++) { put(x === 1 ? 'ventana' : 'pared', x0 + 1 + x, z0 + 1, 0); put(x === 1 ? 'puerta' : 'pared', x0 + 1 + x, z0 + 4, 0) } for (let z = 0; z < 3; z++) { put('pared', x0 + 1, z0 + 1 + z, 1); put('pared', x0 + 5, z0 + 1 + z, 1) }
  for (const q of HOUSE_NEEDS) assert.ok(b.count(q.k, true) >= q.n, q.label)
  put('cama', x0 + 1, z0 + 1); assert.ok(b.why({ k: 'cama', x: x0 + 1, z: z0 + 2, r: 0 })); assert.ok(b.why({ k: 'suelo', x: 0, z: 0, r: 0 })); assert.ok(b.why({ k: 'hoguera', x: 42, z: 51, r: 0 }), 'no en la escalera')
  assert.ok(route(t, k, [x0 + 2.5, z0 + 7], [x0 + 3.5, z0 + 2.5]).length, 'se entra por la puerta'); assert.ok(route(t, k, [x0 + 3.5, z0 + 6.5], [x0 + 3.5, z0 + 3.5]).length > 4, 'no se atraviesan las paredes')
  assert.equal(new Set(PIECES.map((p) => p.id)).size, PIECES.length)
})

test('el tejado se ajusta a la casa cerrada, con su forma, y no a una abierta', () => {
  const t = new Terrain(3), k = solids(t), b = new Builds(t, k, pois(t)); let i = 0; const { x0, z0 } = SOLAR, X = x0 + 1, Z = z0 + 1
  const inn = (x: number, z: number) => x >= 0 && z >= 0 && x < 4 && z < 4 && !(x > 1 && z > 1), add = (q: PieceId, x: number, z: number, r: number) => b.add({ id: `t${i++}`, k: q, x, z, r, v: 0 })
  for (let x = 0; x <= 4; x++) for (let z = 0; z <= 4; z++) { if (inn(x, z) !== inn(x, z - 1)) add(x === 1 && z === 0 ? 'puerta' : 'pared', X + x, Z + z, 0); if (inn(x, z) !== inn(x - 1, z)) add('pared', X + x, Z + z, 1) }
  const r = b.roofing(X, Z); assert.ok(r.house); assert.equal(r.cells.length, 12); assert.ok(r.cells.every(([x, z]) => inn(x - X, z - Z))); assert.ok(!b.roofing(X + 3, Z + 3).house, 'fuera no es casa')
  b.add({ id: 'q', k: 'tejado', x: X, z: Z, r: 0, v: 0 }); assert.equal(b.roofing(X + 1, Z).cells.length, 11); const w = b.edge(0, X, Z)!; b.remove(w.id); assert.deepEqual(b.roofing(X + 1, Z), { cells: [[X + 1, Z]], house: false })
})

test('el tejado se levanta aunque falte alguna pared, pero no en un porche ni a medias', () => {
  const t = new Terrain(3), k = solids(t), b = new Builds(t, k, pois(t)); let i = 0; const X = SOLAR.x0 + 1, Z = SOLAR.z0 + 1, add = (q: PieceId, x: number, z: number, r = 0) => b.add({ id: `t${i++}`, k: q, x: X + x, z: Z + z, r, v: 0 })
  for (let n = 0; n < 4; n++) { add('pared', n, 0); add('pared', n, 4); add('pared', 0, n, 1); add('pared', 4, n, 1) }
  for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) if (x + z < 6) add('tejado', x, z)
  assert.equal(b.roofs().length, 0, 'falta una casilla'); add('tejado', 3, 3); assert.equal(b.roofs()[0].cells.length, 16)
  b.remove(b.edge(0, X, Z)!.id); b.remove(b.edge(1, X + 4, Z + 2)!.id); assert.equal(b.room(X, Z), null); assert.equal(b.roofs()[0].cells.length, 16, 'con dos huecos también')
  for (let n = 0; n < 4; n++) for (const e of [b.edge(0, X + n, Z), b.edge(0, X + n, Z + 4), b.edge(1, X, Z + n)]) if (e) b.remove(e.id)
  assert.equal(b.roofs().length, 0, 'un porche queda plano')
})

test('un mundo de la versión anterior se conserva; uno futuro o roto se rechaza', () => {
  const w = migrate({ v: 1, seed: 5, id: 'x', name: 'Mío', players: { a: { name: 'V', inv: [{ id: 'junco', n: 3 }, { id: 'objetoquitado', n: 1 }] } }, step: 9 })
  assert.equal(w.v, 5); assert.equal(w.step, 0); assert.deepEqual(w.players.a.inv, [{ id: 'fibra', n: 3 }]); assert.throws(() => migrate({ v: 99, seed: 5 })); assert.throws(() => migrate('roto'))
})

test('los pedidos diarios siempre se pueden cumplir y tienen premio', () => {
  for (let d = 1; d < 400; d++) for (const a of asks(d, STEPS.length - 1)) assert.ok(a.id in ITEMS && a.n > 0 && a.gift.id in ITEMS, JSON.stringify(a))
})
test('subir de nivel abre cosas y la historia nunca queda bloqueada', () => {
  for (let l = 2; l <= MAX_LEVEL; l++) { const st = { ...NONE }; for (let q = 2; q <= l; q++) { const c = TRIAL[q]; if (c) st[c[0] as keyof Stats] = Math.max(st[c[0]], c[1]) } assert.equal(levelOf(xpFor(l), st), l); if (TRIAL[l]) assert.ok(levelOf(1e6, NONE) < 5 && passed(l, st)); assert.ok(opensAt(l).length, `nivel ${l} vacío`) }
  for (const k of ['mesa', 'lanza', 'suelo', 'pared', 'ventana', 'puerta', 'tejado', 'cama', 'comedor', 'silla', 'lampara', 'cuadro', 'tela', 'abrigo', 'pico'] as const) assert.ok(unlocked(k, 1, STEPS.length - 1), k)
})

test('el mundo no se acaba: muy lejos hay suelo, caminos, árboles y se puede construir', () => {
  const t = new Terrain(77), k = solids(t), b = new Builds(t, k, pois(t)), sc = new ScatterCache(t)
  for (const [x, z] of [[1200, 300], [5000, -4000], [40000, 90000], [300, -9000], [20000, 77]]) {
    let g = 0, tree = 0; for (let i = 0; i < 400; i++) if (t.height(x + (i % 20), z + ((i / 20) | 0)) > 0) g++
    assert.equal(g, 400, `${x},${z}`); for (const p of patches(t, x, z, 40)) tree += p.decor.length; assert.ok(tree > 20, `${tree} cosas en ${x},${z}`)
    const L = sc.near(x, z, 30); assert.ok(L.length > 5); assert.deepEqual(sc.find(L[0].id), L[0]); assert.deepEqual(new ScatterCache(new Terrain(77)).near(x, z, 30).map((q) => q.id), L.map((q) => q.id))
    let ok = false; for (let i = 0; i < 200 && !ok; i++) ok = !b.why({ k: 'hoguera', x: x + (i % 14), z: z + ((i / 14) | 0), r: 0 }); assert.ok(ok, `no se puede construir en ${x},${z}`)
    let far = 0; for (const [a, c] of [[60, 0], [-60, 0], [0, 60], [0, -60], [45, 45]]) if (route(t, k, [x + 0.5, z + 0.5], [x + a, z + c]).length) far++; assert.ok(far >= 2, `encerrado en ${x},${z}`)
  }
  assert.ok(route(t, k, [230, 140], [330, 150]).length > 60, 'se sale andando de las tierras de la historia')
})

test('las cuevas: se llega a la boca, se recorren hasta el cofre y son siempre las mismas', () => {
  const t = new Terrain(91), k = solids(t), u = new Terrain(91); let n = 0; for (let i = -2; i < 24; i++) for (let j = -12; j < 24; j++) { const c = t.cave(i, j); if (!c) continue; n++; assert.ok(route(t, k, c.entry, c.chest).length > 8, `cueva ${i},${j}`); const [x, z] = mouthOf(t.zones0(i, j)!); assert.ok(t.type(x, z) !== T.nada); assert.deepEqual(u.cave(i, j)!.chest, c.chest); assert.ok(c.decor.some((d) => d.kind === 'veta' || d.kind === 'cristal')) }
  assert.ok(n > 60, `${n} cuevas`); assert.ok(t.cave(-1, 0) && t.cave(-2, 0), 'las dos de la historia')
})
test('una partida de antes de crecer el mundo sigue: la cumbre se muda con lo que hubiera en ella', () => {
  const w = migrate({ v: 3, seed: 5, id: 'x', name: 'M', step: 22, found: ['lago', 'z:4:4', 'c:4:4'], built: [{ id: 'b', k: 'hoguera', x: 28, z: 194, r: 0, v: 0 }, { id: 'c', k: 'mesa', x: 40, z: 60, r: 0, v: 0 }], horses: [], players: { a: { name: 'V', p: [30, 2, 195], inv: [] } } })
  assert.equal(STEPS[w.step].id, 'cumbre'); assert.equal(w.built[0].z, 834); assert.equal(w.built[1].z, 60); assert.equal(w.players.a.p[2], 835); assert.deepEqual(w.found, ['lago']); assert.ok(new Terrain(5).height(30, 835) > 0)
})

test('las tierras: ninguna toca a otra igual, y cada una da lo que solo se encuentra en ella', () => {
  for (const seed of [3, 77]) { const t = new Terrain(seed), sc = new ScatterCache(t), own = ['', 'flornieve', 'castana', 'miel', 'lirio', 'arcilla', 'espora'], seen = new Set<number>(), got: Record<string, Set<number>> = {}
    for (let i = 1; i < 6; i++) for (let j = 0; j < 5; j++) { const l = t.landAt(i, j); seen.add(l.k); for (const [a, b] of [[1, 0], [0, 1]]) assert.notEqual(l.k, t.landAt(i + a, j + b).k); for (const p of sc.near(l.x, l.z, 90)) if (own.includes(p.kind)) (got[p.kind] ??= new Set()).add(t.biome(Math.floor(p.x), Math.floor(p.z))) }
    assert.equal(seen.size, 7); own.forEach((k, n) => { if (n) assert.deepEqual([...(got[k] ?? [])], [n], `${k} semilla ${seed}`) })
    LAND_OWN.forEach((L, n) => L.forEach((k) => { const at = new Set<number>(); for (let i = 1; i < 8; i++) for (let j = 0; j < 7; j++) { const l = t.landAt(i, j); if (l.k !== n && i > 3) continue; for (const p of sc.near(l.x, l.z, 95)) if (p.kind === k) at.add(t.biome(Math.floor(p.x), Math.floor(p.z))) } assert.deepEqual([...at], [n], `${k} solo en ${n}, semilla ${seed}`) })) }
})
