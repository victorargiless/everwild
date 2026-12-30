import { useSyncExternalStore } from 'react'
import type { ItemId } from '../shared/items'
import { NONE, type Stats } from '../shared/level'
import { DEFAULT_LOOK, type Look, type Stack } from '../shared/protocol'
import type { PieceId } from '../shared/craft'
import type { Need } from '../shared/story'
import type { Volumes } from './audio/Sound'

export type Quality = 'baja' | 'media' | 'alta' | 'ultra'
export type Guide = 'completa' | 'discreta' | 'ninguna'
export type Style = 'real' | 'pixel' | 'simple'
export interface Settings { quality: Quality; /** La ha elegido la persona, no el juego. */ picked?: boolean; auto: boolean; vol: Volumes; voice?: boolean; style?: Style; /** Qué botones se enseñan con mando. */ buttons?: 'ps' | 'xbox'; /** Mandos configurados a mano, por su nombre. */ padMap?: Record<string, import('./Pad').PadMap>; guide: Guide }
export interface Toast { id: number; kind: 'got' | 'note' | 'place' | 'done' | 'level'; text: string; sub?: string; item?: ItemId }
export type Panel = 'cuaderno' | null | 'pausa' | 'mochila' | 'fabricar' | 'construir' | 'historia' | 'mapa' | 'foto' | 'carta' | 'chat' | 'plantar' | 'guardar'
export interface Ui {
  screen: 'loading' | 'title' | 'game'
  load: number
  /** En qué paso va la carga y con qué gráfica: si algo se atasca, se lee en pantalla. */
  step: string; gpu: string
  /** Mando en uso, para enseñar sus botones. Vacío: teclado y ratón. */
  pad: '' | 'xbox' | 'ps'
  panel: Panel
  prompt: { key: string; text: string } | null
  inv: Stack[]; toasts: Toast[]; chat: { id: number; from: string; text: string; at: number }[]
  mates: { id: string; name: string; dist: number }[]
  world: { name: string; code: string; remote: boolean; found: string[]; obras: string[]; favors: string[]; step: number; given: string[]; duo: boolean } | null
  /** Lo que falta para el objetivo. */
  plan: { needs: Need[]; missing: { id: ItemId; n: number }[]; tip: string | null } | null
  /** Modo construcción: pieza elegida, color y si cabe donde se apunta. */
  build: { k: PieceId | null; v: number; why: string | null; label: string | null; /** Piezas que pone un solo clic. */ times?: number } | null
  food: number; clean: number; rest: number; water: number; xp: number; st: Stats; /** Huerto, despensa o baúl que se está mirando, y contador para repintar cuando cambia algo guardado. */ box: string; rev: number; seen: ItemId[]
  /** Plano de cine y frase de la Brasa en pantalla. */
  cine: { text: string; black: boolean } | null
  sub: { who: string; text: string } | null
  fade: boolean
  lost: boolean; busy: string | null; error: string | null; locked: boolean; touch: boolean; hud: boolean
  day: number; hour: number; breath: number
  look: Look; name: string; settings: Settings
}

const read = <T,>(k: string, d: T): T => { try { const v = JSON.parse(localStorage.getItem('terrazas.' + k) ?? 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? { ...d, ...v } : v ?? d } catch { return d } }
export const recall = read
export const persist = (k: string, v: unknown) => { try { localStorage.setItem('terrazas.' + k, JSON.stringify(v)) } catch { /* sin almacenamiento: dura esta sesión */ } }

const touch = matchMedia('(pointer: coarse)').matches
let state: Ui = {
  screen: 'loading', load: 0, step: 'Abriendo', gpu: '', pad: '', panel: null, prompt: null, inv: [], toasts: [], chat: [], mates: [], world: null, lost: false, busy: null, error: null, locked: false, touch, hud: true, cine: null, sub: null, plan: null, build: null, food: 1, clean: 1, rest: 1, water: 0, box: '', rev: 0, xp: 0, st: NONE, seen: [], fade: false,
  day: 1, hour: 8, breath: 1, look: read('look', DEFAULT_LOOK), name: read('name', ''),
  settings: read('settings', { quality: touch ? 'media' : 'alta', auto: true, vol: { music: 0.6, effects: 0.8, ambient: 0.8 }, guide: 'completa' }),
}
const subs = new Set<() => void>()
export const get = () => state
export const set = (p: Partial<Ui>) => { state = { ...state, ...p }; for (const f of subs) f() }
export const useUi = <T,>(f: (s: Ui) => T): T => useSyncExternalStore((c) => { subs.add(c); return () => subs.delete(c) }, () => f(state))
let tid = 1
export const toast = (t: Omit<Toast, 'id'>, ms = 3200) => { const id = tid++; set({ toasts: [...state.toasts.slice(-4), { ...t, id }] }); setTimeout(() => set({ toasts: state.toasts.filter((x) => x.id !== id) }), ms) }
export const say = (from: string, text: string) => set({ chat: [...state.chat.slice(-40), { id: tid++, from, text, at: Date.now() }] })

/** Identidad del jugador: secreta, aleatoria y guardada en este navegador. */
export const token = (() => { let t = read<string>('token', ''); if (typeof t !== 'string' || t.length < 16) { t = Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, '0')).join(''); persist('token', t) } return t })()
