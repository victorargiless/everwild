import { migrate, type SavedWorld, type SaveStore } from '../../sim/save'

const DB = 'everwild-terrazas', KEEP = 4, EVERY = 5 * 60_000
const open = () => new Promise<IDBDatabase>((ok, ko) => {
  const r = indexedDB.open(DB, 1)
  r.onupgradeneeded = () => { r.result.createObjectStore('mundos', { keyPath: 'id' }); r.result.createObjectStore('copias', { keyPath: 'k' }) }
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); r.onblocked = () => ko(new Error('bloqueada'))
})
const run = async <T>(store: 'mundos' | 'copias', mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open()
  try { return await new Promise<T>((ok, ko) => { const tx = db.transaction(store, mode), r = f(tx.objectStore(store)); tx.oncomplete = () => ok(r.result); tx.onerror = tx.onabort = () => ko(tx.error) }) } finally { db.close() }
}
interface Copy { k: string; id: string; at: number; w: SavedWorld }

/** Partidas en solitario: IndexedDB con copias de seguridad rotatorias. */
export const localStore: SaveStore & { list(): Promise<SavedWorld[]>; del(id: string): Promise<void> } = {
  async put(w) {
    const old = await run<any>('mundos', 'readonly', (s) => s.get(w.id))
    if (old) {
      const cs = (await run<Copy[]>('copias', 'readonly', (s) => s.getAll())).filter((c) => c.id === w.id).sort((a, b) => a.at - b.at)
      if (!cs.length || Date.now() - cs[cs.length - 1].at > EVERY) { await run('copias', 'readwrite', (s) => s.put({ k: `${w.id}_${Date.now()}`, id: w.id, at: Date.now(), w: old })); for (const c of cs.slice(0, Math.max(0, cs.length + 1 - KEEP))) await run('copias', 'readwrite', (s) => s.delete(c.k)) }
    }
    await run('mundos', 'readwrite', (s) => s.put(w))
  },
  async get(id) {
    const raw = await run<any>('mundos', 'readonly', (s) => s.get(id))
    try { return raw ? migrate(raw) : null } catch (e) {
      for (const c of (await run<Copy[]>('copias', 'readonly', (s) => s.getAll())).filter((c) => c.id === id).sort((a, b) => b.at - a.at)) try { return migrate(c.w) } catch { /* siguiente */ }
      throw e
    }
  },
  async list() { return (await run<any[]>('mundos', 'readonly', (s) => s.getAll())).filter((w) => w?.name).sort((a, b) => b.saved - a.saved) },
  async del(id) { await run('mundos', 'readwrite', (s) => s.delete(id)); for (const c of await run<Copy[]>('copias', 'readonly', (s) => s.getAll())) if (c.id === id) await run('copias', 'readwrite', (s) => s.delete(c.k)) },
}
