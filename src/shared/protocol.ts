import type { Built } from './builds'
import type { ObraId, PieceId } from './craft'
import type { PoiId } from './decor'
import type { ItemId } from './items'
import type { Vitals } from './level'

/** Súbelo si cambia el formato de los mensajes: servidor y cliente deben coincidir. */
export const PROTOCOL = 26

export interface Look { skin: number; hair: number; hairStyle: number; cloak: number; tunic: number; beard: number | boolean; build: number; sex: number; face: number
  /** Añadidos después: quien viene de una partida antigua puede no traerlos. */
  hat?: number; eyes?: number; extra?: number; pants?: number; gar?: number; bag?: boolean; tall?: number }
/** Cuántas opciones hay de cada cosa. Lo usan el servidor, para no aceptar nada raro, y la pantalla del personaje. */
export const LOOK_N = { skin: 8, hair: 14, hairStyle: 18, cloak: 12, tunic: 12, beard: 6, face: 5, hat: 7, eyes: 7, extra: 7, pants: 8, gar: 4 } as const
export const DEFAULT_LOOK: Look = { skin: 1, hair: 1, hairStyle: 0, cloak: 0, tunic: 0, beard: 0, build: 0.5, sex: 0, face: 0, hat: 0, eyes: 0, extra: 0, pants: 0, gar: 0, bag: true, tall: 1 }

export type Anim = 'idle' | 'walk' | 'run' | 'air' | 'gather' | 'chop' | 'sit' | 'fish' | 'ride'
export type V3 = [number, number, number]
export interface Stack { id: ItemId; n: number }
export interface PlayerState { id: string; name: string; look: Look; p: V3; yaw: number; anim: Anim; lantern: boolean }
export type BeastKind = 'cabra' | 'conejo' | 'perdiz' | 'jabali' | 'caballo'
export interface CreatureState { id: number; kind: BeastKind; p: V3; yaw: number; speed: number; graze: boolean; owner?: string; trust?: number; rider?: string }

export interface WorldInfo {
  id: string; code: string; name: string; seed: number
  hour: number; day: number; dayMinutes: number
  taken: string[]
  /** Árboles talados y rocas picadas que aún no han vuelto. */
  felled: string[]
  built: Built[]; obras: ObraId[]
  /** Caja de Vera abierta y faro encendido. */
  chest: boolean; faro: boolean
  found: string[]
  /** Paso de la historia y encargos cumplidos. */
  step: number; favors: string[]
  /** Pedidos del día ya entregados. `duo`: aquí juegan dos o más. */
  given: string[]; duo: boolean
}

export type ClientMsg =
  | { t: 'hello'; v: number; token: string; name: string; look: Look; join: { code: string } | { create: { name: string; seed: string; dayMinutes: number } } }
  | { t: 'move'; n: number; p: V3; yaw: number; anim: Anim }
  | { t: 'pick'; id: string } | { t: 'hit'; id: string }
  | { t: 'use'; id: PoiId } | { t: 'obra'; id: ObraId }
  | { t: 'craft'; id: ItemId } | { t: 'eat'; id: ItemId }
  | { t: 'build'; k: PieceId; x: number; z: number; r: number; v: number } | { t: 'raze'; id: string } | { t: 'paint'; id: string; v: number }
  | { t: 'hunt'; id: number } | { t: 'pet'; id: number } | { t: 'feed'; id: number } | { t: 'mount'; id: number } | { t: 'dismount' } | { t: 'whistle' }
  | { t: 'fish' } | { t: 'loot'; id: string } | { t: 'cave' } | { t: 'wash' } | { t: 'give'; who: string } | { t: 'bell'; id: string } | { t: 'five'; id: string }
  | { t: 'sleep'; id: string } | { t: 'harvest'; id: string }
  | { t: 'plant'; id: string; crop: ItemId; all: boolean } | { t: 'water'; id: string } | { t: 'fill' } | { t: 'stow'; id: string; item: ItemId; n: number; out: boolean }
  | { t: 'lantern'; on: boolean }
  | { t: 'chat'; text: string }
  | { t: 'look'; look: Look; name: string }
  | { t: 'save' }

/** Un mundo compartido en la lista de alguien que ha jugado en él. */
export interface Shared { code: string; name: string; day: number; saved: number; friends: string[]; here: string[] }
export type ServerMsg =
  | { t: 'welcome'; me: PlayerState; inv: Stack[]; vit: Vitals; world: WorldInfo; players: PlayerState[]; fresh: boolean }
  | { t: 'snap'; now: number; hour: number; day: number; players: PlayerState[]; creatures: CreatureState[] }
  | { t: 'joined'; player: PlayerState } | { t: 'left'; id: string; name: string }
  | { t: 'fix'; p: V3 }
  | { t: 'hunted'; id: number; by: string; hit: boolean; dead: boolean } | { t: 'bell'; id: string; by: string } | { t: 'five'; a: string; b: string }
  | { t: 'level'; id: string; name: string; level: number }
  | { t: 'taken'; id: string; by: string } | { t: 'back'; id: string }
  | { t: 'hit'; id: string; by: string; left: number } | { t: 'felled'; id: string; by: string }
  | { t: 'inv'; inv: Stack[]; got?: Stack[]; vit: Vitals; made?: ItemId }
  | { t: 'world'; patch: Partial<WorldInfo>; by: string }
  | { t: 'built'; b: Built } | { t: 'razed'; id: string }
  | { t: 'slept'; name: string; morning: boolean }
  | { t: 'found'; place: string; by: string }
  | { t: 'chat'; from: string; text: string }
  | { t: 'note'; text: string }
  | { t: 'saved' }
  | { t: 'error'; code: 'version' | 'room' | 'full' | 'bad'; text: string }
