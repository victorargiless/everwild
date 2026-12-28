import type { ItemId } from './items'
import type { Stack } from './protocol'
import { hash2 } from './rng'
import { VECINOS, type VecinoId } from './decor'
import { BACK, stepIndex } from './story'

/** Cada día, cada vecino pide algo distinto. Sale del número de día: todos ven lo mismo. */
const POOL: [ItemId, number, string][] = [['rama', 6, 'para el fuego'], ['fibra', 6, 'para remendar'], ['flor', 4, 'para la mesa'], ['seta', 4, 'para la cena'], ['baya', 6, 'para mermelada'], ['piedra', 6, 'para un murete'], ['tablon', 8, 'para arreglos'], ['carne', 2, 'para el guiso'], ['pescado', 2, 'que hoy toca pescado'], ['leche', 2, 'para hacer queso'], ['calabaza', 3, 'para la despensa'], ['cuero', 2, 'para unas botas'], ['carneasada', 2, 'que hoy no cocino'], ['sopa', 1, 'que tengo frío']]
/** Cuando ya habéis viajado, piden cosas de otras tierras. */
const EXOTIC: typeof POOL = [['miel', 2, 'para las tostadas'], ['castana', 5, 'que me recuerdan a casa'], ['lirio', 2, 'para el jarrón'], ['arcilla', 4, 'para hacer platos'], ['espora', 2, 'para leer de noche'], ['flornieve', 2, 'para un regalo'], ['trigo', 6, 'que quiero hacer pan'], ['tuna', 3, 'que nunca los he probado'], ['arandano', 4, 'para una tarta'], ['pina', 4, 'para encender el fuego']]
const GIFTS: Stack[] = [{ id: 'tela', n: 3 }, { id: 'resina', n: 3 }, { id: 'tablon', n: 8 }, { id: 'cuero', n: 1 }, { id: 'calabaza', n: 2 }]
export interface Ask { who: VecinoId; id: ItemId; n: number; why: string; gift: Stack }
export function ask(day: number, who: VecinoId, step: number): Ask | null {
  if (step < Math.max(stepIndex('solar'), stepIndex(BACK[who]) + 1)) return null
  const i = VECINOS.findIndex((v) => v.id === who), h = hash2(day, i * 7 + 3, 41), p = step >= stepIndex('faro') && h % 3 === 0 ? EXOTIC[(h >>> 9) % EXOTIC.length] : POOL[h % (step >= stepIndex('caja') ? POOL.length : 9)]
  return { who, id: p[0], n: p[1], why: p[2], gift: GIFTS[(h >>> 5) % GIFTS.length] }
}
export const asks = (day: number, step: number) => VECINOS.map((v) => ask(day, v.id, step)).filter((q): q is Ask => !!q)
