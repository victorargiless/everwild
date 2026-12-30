import type { Built } from '../shared/builds'
import type { ObraId } from '../shared/craft'
import type { Stats } from '../shared/level'
import { ITEMS } from '../shared/items'
import type { Look, Stack, V3 } from '../shared/protocol'

/** Formato del guardado. Cada cambio añade una migración: nunca se descarta una partida antigua. */
export const SAVE_VERSION = 5

export interface SavedPlayer { name: string; look: Look; p: V3; yaw: number; inv: Stack[]; food: number; clean?: number; rest?: number; water?: number; xp?: number; st?: Partial<Stats>; seen: number }
export interface SavedWorld {
  v: number; id: string; code: string; name: string; seed: number
  created: number; saved: number
  hour: number; day: number; dayMinutes: number
  /** Recursos recogidos → instante de juego (horas) en que vuelven a crecer. */
  taken: Record<string, number>
  /** Talados y picados → instante en que vuelven. */
  felled: Record<string, number>
  built: Built[]; obras: ObraId[]
  chest: boolean; faro: boolean
  found: string[]
  step: number; favors: string[]
  given?: string[]
  /** Caballos domados: número del animal, dueño y dónde quedó. */
  horses?: { id: number; owner: string; x: number; z: number }[]
  players: Record<string, SavedPlayer>
}

const MIGRATIONS: Record<number, (w: any) => any> = {
  // La historia y las reglas son nuevas: se conserva el mundo, su nombre y la mochila, y se empieza el capítulo 1.
  // El globo pasa a ser un puente colgante; quien estuviera en el muelle vuelve al punto de partida.
  // El mundo crece: la Cumbre Blanca se va al sur y la historia pasa por una cueva. Lo talado vuelve a brotar.
  // Las tierras: cambian los sitios lejanos; las cuevas de la historia se quedan como estaban.
  4: (w) => ({ ...w, v: 5, taken: {}, felled: {}, found: (w.found ?? []).filter((f: string) => !/^[zcg]:(?!-)/.test(f)) }),
  3: (w) => { const far = (x: number, z: number) => (x < 62 && z > 120 ? z + 640 : z); return { ...w, v: 4, step: w.step >= 20 ? w.step + 1 : w.step, taken: {}, felled: {}, found: (w.found ?? []).filter((f: string) => !/^[zc]:/.test(f)), built: (w.built ?? []).map((b: any) => ({ ...b, z: far(b.x, b.z) })), horses: (w.horses ?? []).map((h: any) => ({ ...h, z: far(h.x, h.z) })), players: Object.fromEntries(Object.entries(w.players ?? {}).map(([k, p]: [string, any]) => [k, { ...p, p: [p.p[0], p.p[1], far(p.p[0], p.p[2])] }])) } },
  2: (w) => ({ ...w, v: 3, obras: (w.obras ?? []).map((o: string) => (o === 'globo' ? 'pasarela' : o)) }),
  1: (w) => ({ v: 2, id: w.id, code: w.code, name: w.name, seed: w.seed, created: w.created, saved: w.saved, hour: 16.5, day: 1, dayMinutes: w.dayMinutes, taken: {}, felled: {}, built: [], obras: [], chest: false, faro: false, found: [], step: 0, favors: [],
    players: Object.fromEntries(Object.entries(w.players ?? {}).map(([k, p]: [string, any]) => [k, { ...p, p: [51, 2, 80], food: 1, inv: (p.inv ?? []).map((s: any) => ({ ...s, id: s.id === 'junco' ? 'fibra' : s.id })).filter((s: any) => s.id in ITEMS) }])) }),
}

export function migrate(raw: unknown): SavedWorld {
  let w = raw as any
  if (!w || typeof w !== 'object' || typeof w.v !== 'number' || typeof w.seed !== 'number') throw new Error('Guardado ilegible')
  if (w.v > SAVE_VERSION) throw new Error('Este mundo se guardó con una versión más nueva del juego')
  while (w.v < SAVE_VERSION) w = MIGRATIONS[w.v](w)
  return w as SavedWorld
}

/** Dónde se guarda. En solitario es IndexedDB; en cooperativo, el disco del servidor. */
export interface SaveStore {
  put(w: SavedWorld): Promise<void>
  get(id: string): Promise<SavedWorld | null>
}
