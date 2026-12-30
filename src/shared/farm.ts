import type { Built } from './builds'
import { ITEMS, type ItemId } from './items'

/** Lo que se planta en el huerto. hours: horas de juego con la tierra mojada hasta que madura. n: lo que da cada casilla. */
export interface Crop { id: ItemId; hours: number; n: number }
export const CROPS: Crop[] = [
  { id: 'zanahoria', hours: 24, n: 2 }, { id: 'patata', hours: 30, n: 3 }, { id: 'calabaza', hours: 44, n: 2 }, { id: 'tomate', hours: 36, n: 3 },
  { id: 'trigo', hours: 30, n: 3 }, { id: 'maiz', hours: 44, n: 3 }, { id: 'fresa', hours: 36, n: 4 },
]
export const CROP = Object.fromEntries(CROPS.map((c) => [c.id, c])) as Partial<Record<ItemId, Crop>>
/** Una regada dura un día. La regadera llena da para doce casillas. */
export const WET_H = 24, CAN = 12, DRY_H = 20

/** Horas crecidas. Solo crece mientras la tierra está mojada; si se seca, espera sin morirse. */
export const grown = (b: Built, now: number) => (b.g ?? 0) + Math.max(0, Math.min(now, b.wet ?? 0) - (b.at ?? now))
export const ripe = (b: Built, now: number) => !!b.crop && !!CROP[b.crop] && grown(b, now) >= CROP[b.crop]!.hours
export const isWet = (b: Built, now: number) => (b.wet ?? 0) > now
/** De brote (0) a maduro (3). */
export const stageOf = (b: Built, now: number) => { const c = b.crop && CROP[b.crop]; if (!c) return -1; const f = grown(b, now) / c.hours; return f >= 1 ? 3 : f > 0.6 ? 2 : f > 0.25 ? 1 : 0 }

/** Qué se guarda en cada sitio. La despensa es para comida e ingredientes; el baúl admite todo menos los recuerdos. */
export const ROOMY: Partial<Record<Built['k'], number>> = { despensa: 24, baul: 32 }
export const fits = (k: Built['k'], id: ItemId) => (k === 'despensa' ? ITEMS[id].kind === 'comida' || id === 'trigo' || id === 'harina' || id === 'semilla' || id === 'pina' : k === 'baul' && ITEMS[id].kind !== 'recuerdo')
/** Desde cuántos metros se cocina y se fabrica con lo guardado. */
export const REACH_STORE = 8
