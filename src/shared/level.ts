import type { PieceId } from './craft'
import type { ItemId } from './items'
import { stepIndex, type StepId } from './story'

/** Experiencia y niveles. Construir, recoger, cocinar o cazar suma; cada nivel abre algo nuevo. */
export const MAX_LEVEL = 15
/** Los tres primeros llegan solos. A partir de ahí hacen falta más puntos y superar un reto. */
const NEED = [0, 40, 100, 180, 340, 560, 840, 1200, 1650, 2200, 2900, 3750, 4800, 6100, 7700]
export const xpFor = (l: number) => NEED[l - 1]
export interface Stats { talar: number; cazar: number; pescar: number; cocinar: number; construir: number; lugares: number; pedidos: number; domar: number; cofres: number; jabalies: number; cuevas: number }
export const NONE: Stats = { talar: 0, cazar: 0, pescar: 0, cocinar: 0, construir: 0, lugares: 0, pedidos: 0, domar: 0, cofres: 0, jabalies: 0, cuevas: 0 }
export const TRIAL: Partial<Record<number, [keyof Stats, number, string]>> = {
  5: ['cocinar', 3, 'Cocina tres platos'], 6: ['cazar', 5, 'Caza cinco animales'], 7: ['lugares', 8, 'Descubre ocho lugares'], 8: ['domar', 1, 'Doma un caballo'], 9: ['pescar', 6, 'Pesca seis peces'], 10: ['pedidos', 5, 'Cumple cinco pedidos de los vecinos'],
  11: ['cofres', 3, 'Abre tres cofres'], 12: ['construir', 90, 'Ten noventa piezas construidas'], 13: ['jabalies', 10, 'Caza diez jabalíes'], 14: ['cuevas', 6, 'Explora seis cuevas'], 15: ['lugares', 40, 'Descubre cuarenta lugares'],
}
export const passed = (l: number, st: Stats) => { const t = TRIAL[l]; return !t || st[t[0]] >= t[1] }
export function levelOf(xp: number, st: Stats) { let l = 1; while (l < MAX_LEVEL && xp >= xpFor(l + 1) && passed(l + 1, st)) l++; return l }
export const XP = { recoger: 1, talar: 6, fabricar: 3, cocinar: 4, obra: 40, paso: 20, encargo: 30, pedido: 25, presa: 10, jabali: 25, pescar: 8, lugar: 15, mimo: 2, cosechar: 4 }

type Key = ItemId | PieceId
/** Nivel en que se abre cada cosa. Si la historia la pide antes, se abre entonces: nunca se queda nadie atascado. */
export const UNLOCK: Partial<Record<Key, [number, StepId?]>> = {
  mesa: [2, 'taller'], tablon: [2, 'taller'], tela: [2, 'taller'], lanza: [2, 'cazar'], banco: [2], bancal: [2],
  huerto: [2, 'taller'], regadera: [2, 'taller'], zanahoria: [2, 'taller'], patata: [2, 'taller'], patataasada: [2], baul: [3], despensa: [3], barril: [3], calabaza: [3], secadero: [3], espantapajaros: [4], tomate: [4], trigo: [4], harina: [4], cocina: [5], ensalada: [5], queso: [5], gallinero: [5], tortilla: [5], maiz: [6], mazorca: [6], puchero: [6], fresa: [7], mermelada: [7], pizza: [7], tarta: [8], aspersor: [9],
  farol: [3], maceta: [3], cana: [3, 'cazar'], pescadoasado: [3, 'cazar'], carneasada: [2, 'cazar'], sopa: [3],
  pico: [4, 'casa'], suelo: [4, 'casa'], pared: [4, 'casa'], ventana: [4, 'casa'], puerta: [4, 'casa'], tejado: [4, 'casa'],
  cama: [5, 'hogar'], comedor: [5, 'hogar'], silla: [5, 'hogar'], lampara: [5, 'hogar'], cuadro: [5, 'cuadro'], tina: [6], estante: [6], alfombra: [6], estofado: [6],
  chimenea: [7], camino: [7], abrigo: [7, 'abrigo'], lazo: [6], muro: [8], hachafina: [8], picofino: [9], muneco: [4], setaluz: [5], horno: [6], colmena: [7], estanque: [8], castanasada: [3], pinones: [3], pan: [4], peana: [5], farolambar: [6], concha: [7], antorcha: [8], arco: [9], campana: [9], fuente: [10], estandarte: [11], estatua: [12], farolillos: [13], reloj: [14], globito: [15],
}
export const unlockLevel = (k: Key) => UNLOCK[k]?.[0] ?? 1
export function unlocked(k: Key, level: number, step: number) { const u = UNLOCK[k]; return !u || level >= u[0] || (!!u[1] && step >= stepIndex(u[1])) }
export const opensAt = (l: number) => (Object.entries(UNLOCK) as [Key, [number]][]).filter(([, u]) => u[0] === l).map(([k]) => k)

export interface Vitals { food: number; clean: number; rest: number; xp: number; st: Stats; /** Agua que queda en la regadera. */ water: number }
