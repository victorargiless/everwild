import { Fragment, useEffect, useRef, useState } from 'react'
import { ITEMS, PACK_SLOTS, type ItemId } from '../../shared/items'
import { asks } from '../../shared/daily'
import { levelOf, MAX_LEVEL, opensAt, passed, TRIAL, unlocked, unlockLevel, xpFor } from '../../shared/level'
import { MapPanel } from './MapPanel'
import { CROP, CROPS, fits, ROOMY } from '../../shared/farm'
import { AT, CATS, costOf, PIECE, PIECES, RECIPES, STATION, type Cost, type PieceId, type Station } from '../../shared/craft'
import { VECINOS } from '../../shared/decor'
import { CHAPTERS, ECHOES, FAVORS, LETTER, NOTEBOOK, STEPS, stepIndex } from '../../shared/story'
import type { SavedWorld } from '../../sim/save'
import { EYES, PANTS, CLOAKS, HAIRS, SKINS, TUNICS } from '../entities/Body'
import type { Game } from '../Game'
import { localStore } from '../net/idb'
import { DEFAULT_LOOK, LOOK_N, type Shared } from '../../shared/protocol'
import { LEARN, PAD_KEY, type Name, type PadMap } from '../Pad'
import { get, persist, recall, set, token, useUi, type Guide, type Quality, type Settings } from '../store'
import { Letter } from './Letter'
import { TONES, toneCss } from '../world/pieces'

type P = { game: Game }
const partOfDay = (h: number) => (h < 6 ? 'madrugada' : h < 8 ? 'amanecer' : h < 12 ? 'mañana' : h < 15 ? 'mediodía' : h < 18 ? 'tarde' : h < 21 ? 'atardecer' : 'noche')
const rgb = (c: readonly number[]) => `rgb(${c.map((v) => Math.round(255 * Math.min(1, v) ** (1 / 2.2))).join(',')})`

export function App({ game }: { game: Game | null }) {
  const screen = useUi((s) => s.screen), busy = useUi((s) => s.busy), touch = useUi((s) => s.touch), error = useUi((s) => s.error)
  useEffect(() => { const r = document.getElementById('ui')!; r.classList.toggle('is-touch', touch) }, [touch])
  if (!game) return <div className="load"><h1>Everwild</h1><p className="err" style={{ marginTop: 24 }}>{error}</p></div>
  return <>
    {screen === 'loading' && <Loading />}
    {screen === 'title' && <Title game={game} />}
    {screen === 'game' && <Hud game={game} />}
    <Fade />
    {busy && <div className="busy sh" role="status">{busy}</div>}
  </>
}

function Fade() { const on = useUi((s) => s.fade || !!s.cine?.black); return <div className="fade" style={{ opacity: on ? 1 : 0 }} aria-hidden="true" /> }

/** Si la primera carga se alarga, se dice por qué y se ofrece otra salida. */
function Patience() {
  const [n, setN] = useState(0); useEffect(() => { const t = setInterval(() => setN((q) => q + 1), 1000); return () => clearInterval(t) }, [])
  return n < 5 ? null : <p className="wait">Preparando los gráficos. La primera vez tarda un poco más.{n > 14 && <><br /><a href="?ligero">Abrir en modo básico</a></>}</p>
}
function Loading() {
  const v = useUi((s) => s.load), e = useUi((s) => s.error), step = useUi((s) => s.step), gpu = useUi((s) => s.gpu)
  return <div className="load"><h1>Everwild</h1>{e ? <p className="err" style={{ marginTop: 24 }}>{e}</p> : <div className="bar" role="progressbar" aria-label="Preparando la ciudad" aria-valuenow={Math.round(v * 100)}><i style={{ width: `${v * 100}%` }} /></div>}<p className="step">{step}{gpu && <><br />{gpu}</>}</p>{!e && <Patience />}</div>
}

const Range = ({ label, value, min, max, step, show, on }: { label: string; value: number; min: number; max: number; step: number; show?: string; on: (v: number) => void }) =>
  <label className="field"><span>{label}<output>{show}</output></span><input type="range" min={min} max={max} step={step} value={value} style={{ '--v': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => on(+e.target.value)} /></label>
const Check = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) => <button type="button" className="check" role="switch" aria-checked={on} onClick={() => set(!on)}>{label}<i /></button>
function Seg<T extends string | number>({ v, opts, on, label }: { v: T; opts: [T, string][]; on: (v: T) => void; label: string }) { return <div className="field"><span>{label}</span><div className="seg" role="group" aria-label={label}>{opts.map(([k, t]) => <button type="button" key={k} aria-pressed={k === v} onClick={() => on(k)}>{t}</button>)}</div></div> }

type Page = 'menu' | 'nuevo' | 'mundos' | 'amigo' | 'aspecto' | 'ajustes'
function Title({ game }: P) {
  const [page, go] = useState<Page>(INVITED.length === 6 ? 'amigo' : 'menu'), [worlds, setW] = useState<SavedWorld[]>([]), [noSave, setNo] = useState(false), error = useUi((s) => s.error)
  const [shared, setSh] = useState<Shared[]>([])
  const load = () => localStore.list().then(setW, () => setNo(true))
  useEffect(() => { void load(); if (__COOP__) void myShared().then(setSh) }, [])
  const join = (code: string) => game.playRemote(HERE, { code }), last = shared.reduce<Shared | null>((a, w) => (!a || w.saved > a.saved ? w : a), null), solo = worlds[0] && !(last && last.saved > worlds[0].saved) ? worlds[0] : null
  const to = (p: Page) => { set({ error: null }); game.titleView = p === 'aspecto' ? 'look' : 'home'; go(p) }
  useEffect(() => () => { game.titleView = 'home' }, [game])
  const open = async (id: string) => { try { const w = await localStore.get(id); if (w) await game.playLocal(w) } catch (e) { set({ busy: null, error: (e as Error).message }) } }
  return <main className="title sh">
    {error && <p className="err" role="alert">{error}</p>}
    {page === 'menu' && <>
      <h1>Everwild</h1>
      <p className="lead">Una tierra nueva entre las nubes. Constrúyela.</p>
      <nav className="menu">
        {solo ? <button type="button" onClick={() => open(solo.id)}>Continuar<small>{solo.name}, día {solo.day}</small></button>
          : last && <button type="button" onClick={() => join(last.code)}>Continuar<small>{last.name}, día {last.day}{last.friends.length > 0 && `, con ${last.friends.join(' y ')}`}{last.here.length > 0 && '. Hay alguien dentro'}</small></button>}
        <button type="button" onClick={() => to('nuevo')}>Mundo nuevo</button>
        {worlds.length + shared.length > 0 && <button type="button" onClick={() => to('mundos')}>Mis mundos</button>}
        {__COOP__ && <button type="button" onClick={() => to('amigo')}>Jugar con un amigo</button>}
        <button type="button" onClick={() => to('aspecto')}>Personaje</button>
        <button type="button" onClick={() => to('ajustes')}>Ajustes</button>
      </nav>
      {noSave && <p className="note" style={{ marginTop: 16, maxWidth: '27rem' }}>Este navegador no deja guardar datos. Puedes jugar, pero el mundo se perderá al cerrar.</p>}
    </>}
    {page === 'nuevo' && <NewWorld back={() => to('menu')} go={(n, s, d) => void game.newLocal(n, s, d)} />}
    {page === 'mundos' && <section className="sheet"><h2>Mis mundos</h2>{shared.length > 0 && <><h3>Con amigos</h3><ul className="worlds">{shared.map((w) => <SharedWorld key={w.code} w={w} open={() => join(w.code)} del={() => void myShared(w.code).then(setSh)} />)}</ul></>}{shared.length > 0 && worlds.length > 0 && <h3>En solitario</h3>}<ul className="worlds">{worlds.map((w) => <World key={w.id} w={w} open={() => open(w.id)} del={() => localStore.del(w.id).then(load)} />)}</ul><button type="button" className="back" onClick={() => to('menu')}>Volver</button></section>}
    {page === 'amigo' && <Coop game={game} back={() => to('menu')} />}
    {page === 'aspecto' && <LookPage game={game} back={() => to('menu')} />}
    {page === 'ajustes' && <section className="sheet"><h2>Ajustes</h2><SettingsForm game={game} /><button type="button" className="back" onClick={() => to('menu')}>Volver</button></section>}
  </main>
}
function World({ w, open, del }: { w: SavedWorld; open: () => void; del: () => void }) {
  const [ask, setAsk] = useState(false)
  return <li><button type="button" className="w" onClick={open}><b>{w.name}</b><small>Día {w.day}. Guardado el {new Date(w.saved).toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</small></button>
    {ask ? <><button type="button" className="del" onClick={del}>Borrar para siempre</button><button type="button" className="del" onClick={() => setAsk(false)}>No</button></> : <button type="button" className="del" onClick={() => setAsk(true)}>Borrar</button>}</li>
}
/** Los mundos compartidos en los que ha jugado este navegador. Sin servidor de internet, la lista queda vacía. */
const HERE = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
async function myShared(quitar?: string): Promise<Shared[]> { if (import.meta.env.MODE === 'artifact') return []; try { const r = await fetch('/mundos', { method: 'POST', body: JSON.stringify({ token, quitar }) }), l = r.ok ? await r.json() : []; return Array.isArray(l) ? l : [] } catch { return [] } }
function SharedWorld({ w, open, del }: { w: Shared; open: () => void; del: () => void }) {
  const [ask, setAsk] = useState(false)
  return <li><button type="button" className="w" onClick={open}><b>{w.name}</b><small>Día {w.day}{w.friends.length > 0 && `. Con ${w.friends.join(' y ')}`}. {w.here.length > 0 ? `Dentro ahora: ${w.here.join(' y ')}` : `Código ${w.code}`}</small></button>
    {ask ? <><button type="button" className="del" onClick={del}>Quitar de mi lista</button><button type="button" className="del" onClick={() => setAsk(false)}>No</button></> : <button type="button" className="del" onClick={() => setAsk(true)}>Quitar</button>}</li>
}
function NewWorld({ back, go }: { back: () => void; go: (n: string, s: string, d: number) => void }) {
  const [n, setN] = useState(''), [s, setS] = useState(''), [d, setD] = useState(24)
  return <form className="sheet" onSubmit={(e) => { e.preventDefault(); go(n, s, d) }}><h2>Mundo nuevo</h2>
    <label className="field"><span>Nombre</span><input type="text" value={n} maxLength={32} onChange={(e) => setN(e.target.value)} placeholder="Tierra sin nombre" autoFocus /></label>
    <label className="field"><span>Semilla</span><input type="text" value={s} maxLength={40} onChange={(e) => setS(e.target.value)} placeholder="Al azar" /></label>
    <Range label="Duración del día" value={d} min={6} max={60} step={2} show={`${d} min`} on={setD} />
    <div className="row"><button type="button" className="back" onClick={back}>Volver</button><button className="go">Emprender el viaje</button></div></form>
}
/** Solo en el programa de escritorio: la dirección que necesita el amigo para entrar. */
function Red() {
  const [l, setL] = useState<string[]>([])
  useEffect(() => { if (location.port === '47831') fetch('/red').then((r) => r.json()).then(setL).catch(() => { /* sin red */ }) }, [])
  return l.length ? <>Servidor para tu amigo, si estáis en la misma red: <b style={{ color: 'var(--bone)', userSelect: 'text' }}>{l.slice(0, 2).join(' o ')}</b><br /></> : null
}
/** Código que viene en un enlace de invitación: …/?mundo=ABC123 */
const INVITED = (new URLSearchParams(location.search).get('mundo') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
/** Publicado en internet, el servidor es siempre el de la propia página. */
const HOSTED = location.protocol === 'https:' && import.meta.env.MODE !== 'artifact'
function Invite({ code }: { code: string }) {
  const [ok, setOk] = useState(false), url = `${location.origin}/?mundo=${code}`
  return HOSTED ? <button type="button" onClick={() => { void navigator.clipboard.writeText(url).then(() => { setOk(true); setTimeout(() => setOk(false), 2500) }) }}>{ok ? 'Enlace copiado. Pégaselo a tu amigo' : 'Copiar enlace para tu amigo'}</button> : null
}
function Coop({ game, back }: P & { back: () => void }) {
  const [code, setC] = useState(INVITED), [n, setN] = useState(''), [s, setS] = useState(''), [mode, setM] = useState<'entrar' | 'crear'>('entrar')
  const [url, setU] = useState(() => { try { return (!HOSTED && localStorage.getItem('terrazas.server')) || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws` } catch { return '' } })
  const run = () => { try { localStorage.setItem('terrazas.server', url) } catch { /* no pasa nada */ } game.playRemote(url, mode === 'entrar' ? { code } : { create: { name: n, seed: s, dayMinutes: 24 } }) }
  return <form className="sheet" onSubmit={(e) => { e.preventDefault(); run() }}><h2>Jugar con un amigo</h2>
    <Seg label="¿Quién abre el mundo?" v={mode} on={setM} opts={[['entrar', 'Tengo un código'], ['crear', 'Lo creo yo']]} />
    {mode === 'entrar' ? <label className="field"><span>Código del mundo</span><input type="text" className="code" value={code} maxLength={6} autoFocus onChange={(e) => setC(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /></label>
      : <><label className="field"><span>Nombre del mundo</span><input type="text" value={n} maxLength={32} onChange={(e) => setN(e.target.value)} placeholder="Tierra sin nombre" /></label><label className="field"><span>Semilla</span><input type="text" value={s} maxLength={40} onChange={(e) => setS(e.target.value)} placeholder="Al azar" /></label></>}
    {!HOSTED && <label className="field"><span>Servidor</span><input type="text" value={url} onChange={(e) => setU(e.target.value)} /></label>}
    <div className="row"><button type="button" className="back" onClick={back}>Volver</button><button className="go" disabled={mode === 'entrar' && code.length < 6}>{mode === 'entrar' ? 'Entrar' : 'Crear y entrar'}</button></div></form>
}
const LOOKS = {
  hairStyle: ['Revuelto', 'Largo', 'Trenza', 'Coleta', 'Rizos', 'Corto', 'Rapado', 'Calvo', 'Media melena', 'Flequillo', 'Moño', 'Dos trenzas', 'Cresta', 'Rastas', 'Tupé', 'Dos moños', 'Afro', 'Ondulado'],
  beard: ['Sin barba', 'Barba', 'Perilla', 'Bigote', 'Barba larga', 'De tres días'], face: ['Tranquila', 'Alegre', 'Con sueño', 'Sorprendida', 'Decidida'],
  extra: ['Nada', 'Pecas', 'Gafas', 'Parche', 'Cicatriz', 'Tirita', 'Pendientes'], hat: ['Nada', 'Gorro', 'Capucha', 'Sombrero', 'Cinta', 'Flores', 'Pañuelo'], gar: ['Capa', 'Capa larga', 'Solo bufanda', 'Sin capa'],
} as const
function LookPage({ game, back }: P & { back: () => void }) {
  const look = { ...DEFAULT_LOOK, ...useUi((s) => s.look) }, name = useUi((s) => s.name), up = (p: Partial<typeof look>) => game.setLook({ ...look, ...p }, name), [tab, setTab] = useState<'cara' | 'pelo' | 'ropa'>('cara')
  const show = (t: typeof tab) => { setTab(t); game.lookNear = t !== 'ropa' }; useEffect(() => { game.lookNear = true; game.lookYaw = 0; return () => { game.lookNear = false } }, [])
  const Sw = ({ label, k, cs }: { label: string; k: 'skin' | 'hair' | 'cloak' | 'tunic' | 'eyes' | 'pants'; cs: readonly (readonly number[])[] }) => <div className="field"><span>{label}</span><div className="sw">{cs.map((c, i) => <button type="button" key={i} aria-label={`${label} ${i + 1}`} aria-pressed={look[k] === i} style={{ background: rgb(c) }} onClick={() => up({ [k]: i })} />)}</div></div>
  const Pick = ({ label, k }: { label: string; k: keyof typeof LOOKS }) => <div className="field"><span>{label}</span><div className="opts">{LOOKS[k].map((t, i) => <button type="button" key={t} aria-pressed={Number(look[k]) === i} onClick={() => up({ [k]: i })}>{t}</button>)}</div></div>
  const dice = () => { const r = (n: number) => Math.floor(Math.random() * n), N = LOOK_N, some = (n: number, p: number) => (Math.random() < p ? 1 + r(n - 1) : 0); up({ skin: r(N.skin), hair: r(N.hair), hairStyle: r(N.hairStyle), eyes: r(N.eyes), face: r(N.face), beard: some(N.beard, 0.3), extra: some(N.extra, 0.45), hat: some(N.hat, 0.35), cloak: r(N.cloak), tunic: r(N.tunic), pants: r(N.pants), gar: r(N.gar), bag: Math.random() < 0.7, build: r(3) / 2, tall: [0.92, 1, 1.08][r(3)] }) }
  return <section className="sheet look"><h2>Personaje</h2>
    <div className="row turn"><button type="button" onClick={() => { game.lookYaw -= 0.8 }}>Girar</button><button type="button" onClick={dice}>Al azar</button></div>
    <Seg label="" v={tab} on={show} opts={[['cara', 'Cara'], ['pelo', 'Pelo'], ['ropa', 'Ropa']]} />
    {tab === 'cara' && <><label className="field"><span>Nombre</span><input type="text" value={name} maxLength={20} placeholder="Caminante" onChange={(e) => game.setLook(look, e.target.value)} /></label>
      <Sw label="Piel" k="skin" cs={SKINS} /><Sw label="Ojos" k="eyes" cs={EYES} /><Pick label="Expresión" k="face" /><Pick label="Detalle" k="extra" /></>}
    {tab === 'pelo' && <><Pick label="Peinado" k="hairStyle" /><Sw label="Color del pelo" k="hair" cs={HAIRS} /><Pick label="Barba" k="beard" /><Pick label="En la cabeza" k="hat" /></>}
    {tab === 'ropa' && <><Pick label="Capa" k="gar" /><Sw label="Color de la capa y los adornos" k="cloak" cs={CLOAKS} /><Sw label="Túnica" k="tunic" cs={TUNICS} /><Sw label="Pantalón" k="pants" cs={PANTS} />
      <Seg label="Complexión" v={look.build} on={(v) => up({ build: v })} opts={[[0, 'Ligera'], [0.5, 'Media'], [1, 'Robusta']]} /><Seg label="Altura" v={look.tall ?? 1} on={(v) => up({ tall: v })} opts={[[0.92, 'Baja'], [1, 'Media'], [1.08, 'Alta']]} />
      <Check label="Mochila" on={look.bag !== false} set={(bag) => up({ bag })} /></>}
    <button type="button" className="back" onClick={back}>Volver</button></section>
}
/** Dice si se ve el mando y qué se está pulsando. Desde aquí se configura botón a botón. */
function PadBox({ game, map, save }: P & { map: Record<string, PadMap>; save: (m: Record<string, PadMap>) => void }) {
  const [see, setSee] = useState<{ id: string; on: string } | null>(null), [at, setAt] = useState(-1), draft = useRef<PadMap>({ keys: {}, axes: [] }), step = useRef(-1), G = game.pad, [said, say] = useState('')
  const seek = <button type="button" onClick={() => { say('Elige tu mando en la lista que ha abierto el navegador.'); void G.direct.ask().then(say) }}>{see ? 'No responde, conectarlo directamente' : 'Buscar mi mando'}</button>
  const go = (n: number) => {
    if (n >= LEARN.length) { const id = G.now()?.id; if (id) save({ ...map, [id]: draft.current }); n = -1 } if (n < 0) G.listen(false); step.current = n; setAt(n)
  }
  useEffect(() => { let raf = 0, last = ''; const f = () => {
    raf = requestAnimationFrame(f); const p = G.now(), names = PAD_KEY[get().settings.buttons ?? 'ps'] as Record<string, string>, more: Record<string, string> = { up: '▲', down: '▼', left: '◀', right: '▶', l3: 'L3', r3: 'R3' }
    if (step.current >= 0) { const [k] = LEARN[step.current], src = G.heard(typeof k === 'number'); if (src) { if (typeof k !== 'number') draft.current.keys[k as Name] = src; else if ('a' in src) draft.current.axes[k] = [src.a, Math.sign(src.v - src.r)]; go(step.current + 1) } }
    const q = p && G.read(p), way = ([x, y]: [number, number]) => (Math.hypot(x, y) < 0.3 ? '' : Math.abs(x) > Math.abs(y) ? (x > 0 ? '▶' : '◀') : y > 0 ? '▼' : '▲'), on = q ? [...[...q.on].map((n) => names[n] ?? more[n]), way(q.l) && `palanca izquierda ${way(q.l)}`, way(q.r) && `palanca derecha ${way(q.r)}`].filter(Boolean).join(', ') : '', key = p ? p.id + on : ''; if (key !== last) { last = key; setSee(p ? { id: p.id.replace(/\s*\(.*/, '') || 'Mando', on } : null) }
  }; raf = requestAnimationFrame(f); return () => { cancelAnimationFrame(raf); G.listen(false) } }, [])
  const id = G.now()?.id
  return <div className="padbox">{at >= 0
    ? <><p>{at + 1} de {LEARN.length}. {typeof LEARN[at][0] === 'number' ? 'Mueve: ' : 'Pulsa: '}<b>{LEARN[at][1]}</b></p><div className="row"><button type="button" onClick={() => go(at + 1)}>No lo tiene</button><button type="button" onClick={() => go(-1)}>Cancelar</button></div></>
    : see ? <><p>Mando detectado: <b>{see.id}</b>. {see.on ? <>Pulsas {see.on}</> : 'Pulsa algo para probarlo.'}</p><div className="row"><button type="button" onClick={() => { draft.current = { keys: {}, axes: [] }; G.listen(true); go(0) }}>Configurar botones</button>{id && map[id] && <button type="button" onClick={() => { const { [id]: _, ...m } = map; save(m) }}>Volver a los de fábrica</button>}{seek}</div>{said && <p role="status">{said}</p>}</>
      : <><p>No veo ningún mando. Conéctalo y pulsa un botón con esta página abierta.</p><div className="row">{seek}</div>{said && <p role="status">{said}</p>}</>}</div>
}
function SettingsForm({ game }: P) {
  const s = useUi((u) => u.settings)
  const up = (p: Partial<Settings>) => { const n = { ...get().settings, ...p }; set({ settings: n }); persist('settings', n); if (p.voice !== undefined) { game.voice.on = p.voice; if (!p.voice) game.voice.stop() } if (p.vol) game.sound.setVolumes(p.vol); if (p.style) void game.setStyle(p.style); if (p.quality) void game.setQuality(p.quality) }
  const pc = (v: number) => `${Math.round(v * 100)} %`
  return <>
    <Seg<Quality> label="Resolución" v={s.quality} on={(quality) => up({ quality, picked: true })} opts={[['baja', 'Baja'], ['media', 'Media'], ['alta', 'Alta'], ['ultra', '4K']]} />
    <Check label="Bajar la resolución si va lento" on={s.auto} set={(auto) => up({ auto })} />
    <Seg<Guide> label="Guía" v={s.guide} on={(guide) => up({ guide })} opts={[['completa', 'Completa'], ['discreta', 'Discreta'], ['ninguna', 'Ninguna']]} />
    <p className="note" style={{ marginTop: '-.6rem' }}>{{ completa: 'El objetivo siempre a la vista, y la Brasa va delante.', discreta: 'El objetivo aparece un momento. La Brasa va delante.', ninguna: 'Sin objetivos ni luz que guíe. El diario sigue ahí.' }[s.guide]}</p>
    <Range label="Música" value={s.vol.music} min={0} max={1} step={0.05} show={pc(s.vol.music)} on={(music) => up({ vol: { ...s.vol, music } })} />
    <Check label="Voz de la abuela" on={s.voice ?? true} set={(voice) => up({ voice })} />
    <Range label="Efectos" value={s.vol.effects} min={0} max={1} step={0.05} show={pc(s.vol.effects)} on={(effects) => up({ vol: { ...s.vol, effects } })} />
    <Range label="Naturaleza" value={s.vol.ambient} min={0} max={1} step={0.05} show={pc(s.vol.ambient)} on={(ambient) => up({ vol: { ...s.vol, ambient } })} />
    <Seg<'real' | 'pixel' | 'simple'> label="Gráficos" v={s.style ?? 'real'} opts={[['real', 'Realistas'], ['pixel', 'Píxel'], ['simple', 'Básicos']]} on={(style) => up({ style, picked: true })} />
    <Seg<'ps' | 'xbox'> label="Botones del mando" v={s.buttons ?? 'ps'} opts={[['ps', 'PlayStation'], ['xbox', 'Xbox']]} on={(buttons) => { up({ buttons }); if (get().pad) set({ pad: buttons }) }} />
    <PadBox game={game} map={s.padMap ?? {}} save={(padMap) => up({ padMap })} />
  </>
}

// ───────── Dibujos ─────────
/** Dibujo de un objeto o pieza, hecho con el propio motor del juego. */
const Pic = ({ game, id, v = 0 }: P & { id: ItemId | PieceId; v?: number }) => <img src={game.thumbs.get(id, v)} alt="" draggable={false} />
const nameOf = (id: ItemId | PieceId) => (id in ITEMS ? ITEMS[id as ItemId].name : PIECE[id as PieceId].name)
const useHave = () => { const inv = useUi((s) => s.inv); return (id: ItemId) => inv.reduce((a, k) => a + (k.id === id ? k.n : 0), 0) }
/** ¿Se puede ya, o hace falta subir de nivel? */
const useLevel = () => { const xp = useUi((s) => s.xp), st = useUi((s) => s.st); return levelOf(xp, st) }
const useOpen = () => { const lv = useLevel(), step = useUi((s) => s.world?.step ?? 0); return (id: ItemId | PieceId) => unlocked(id, lv, step) }
function CostRow({ game, cost, times = 1, near = false }: P & { cost: Cost; times?: number; /** Cuenta también lo guardado cerca. */ near?: boolean }) { const own = useHave(), have = (id: ItemId) => own(id) + (near ? game.stored(id) : 0); return <ul className="cost">{costOf(cost).map(([id, n]) => <li key={id} className={have(id) >= n * times ? '' : 'no'} title={ITEMS[id].name}><Pic game={game} id={id} /><b>{have(id)}/{n * times}</b><span>{ITEMS[id].name}</span></li>)}</ul> }

// ───────── Dentro del mundo ─────────
function Hud({ game }: P) {
  const u = useUi((s) => s), { panel } = u, off = !u.hud && !panel
  const [hint, setHint] = useState(true)
  const padOn = useUi((s) => s.pad); useEffect(() => { setHint(true); const t = setTimeout(() => setHint(false), 16000); return () => clearTimeout(t) }, [padOn])
  const place = u.toasts.filter((t) => t.kind === 'place').at(-1), notes = u.toasts.filter((t) => t.kind === 'note'), gots = u.toasts.filter((t) => t.kind === 'got'), ok = u.toasts.filter((t) => t.kind === 'done').at(-1), up = u.toasts.filter((t) => t.kind === 'level').at(-1), now = Date.now()
  if (u.cine) return <Cinema game={game} />
  return <>
    {u.touch && !panel && <Touch game={game} />}
    {!off && !panel && <>
      <Sight game={game} /><Compass game={game} />
      {!u.build && u.settings.guide !== 'ninguna' && <Goal game={game} key={u.world?.step} />}
      {ok && <div className="ok" key={ok.id} role="status"><i>✓</i>{ok.text}</div>}
      {up && <div className="lvl" key={up.id} role="status"><small>Has subido de nivel</small><h2>{up.text}</h2>{opensAt(+up.sub!).length > 0 && <><p>Ahora puedes hacer</p><ul>{opensAt(+up.sub!).slice(0, 8).map((id) => <li key={id}><Pic game={game} id={id} />{nameOf(id)}</li>)}</ul></>}</div>}
      <div className="clock"><b>Día {u.day}</b><span>{partOfDay(u.hour)}</span></div>
      {u.prompt && !u.build && <div className="prompt"><kbd>{u.pad ? PAD_KEY[u.pad].a : 'E'}</kbd>{u.prompt.text}</div>}
      <div className="gots" aria-live="polite">{gots.slice(-4).map((t) => <div className="got" key={t.id}><Pic game={game} id={t.item!} />{t.text} <b>{t.sub}</b></div>)}</div>
      {place && !up && <div className="place" key={place.id} role="status"><h2>{place.text}</h2><p>{place.sub}</p></div>}
      {u.build ? <BuildBar game={game} /> : <Hotbar game={game} />}
      {!u.touch && <div className="hint" style={{ opacity: hint && !u.sub && !u.build ? 1 : 0 }}>{u.pad ? <PadHint k={u.pad} /> : <><kbd>W A S D</kbd> caminar&ensp;<kbd>Mayús</kbd> correr&ensp;<kbd>E</kbd> usar<br /><kbd>Tab</kbd> mochila&ensp;<kbd>B</kbd> construir&ensp;<kbd>M</kbd> mapa<br /><kbd>Q</kbd> qué es cada cosa&ensp;<kbd>F</kbd> farol&ensp;<kbd>G</kbd> silbar&ensp;<kbd>Z</kbd> <kbd>V</kbd> girar la cámara&ensp;<kbd>Esc</kbd> pausa</>}</div>}
    </>}
    <div className="notes" role="status">{notes.slice(-2).map((t) => <p key={t.id}>{t.text}</p>)}</div>
    {u.sub && (!panel || panel === 'mapa') && <div className="sub" role="status" key={u.sub.text}><b>{u.sub.who}</b> {u.sub.text}</div>}
    {u.world?.remote && !off && <Chat game={game} lines={u.chat.filter((c) => panel === 'chat' || now - c.at < 12000).slice(-7)} />}
    {u.lost && <div className="lost">Se ha cortado la conexión. Volviendo a entrar…</div>}
    {panel === 'pausa' && <Pause game={game} />}{panel === 'mapa' && <MapPanel game={game} />}{panel === 'foto' && <Photo game={game} />}
    {(panel === 'mochila' || panel === 'fabricar' || panel === 'construir' || panel === 'historia') && <Bag game={game} tab={panel} />}
    {panel === 'plantar' && <Plant game={game} />}{panel === 'guardar' && <Box game={game} />}
    {(panel === 'carta' || panel === 'cuaderno') && <Reading game={game} text={panel === 'carta' ? LETTER : NOTEBOOK} />}
  </>
}

/** Barra de abajo: lo que llevas, siempre a la vista. */
const BAR: ItemId[] = ['rama', 'piedra', 'fibra', 'madera', 'tablon', 'tela', 'resina']
function Hotbar({ game }: P) {
  const pad = useUi((s) => s.pad), have = useHave(), seen = useUi((s) => s.seen), food = useUi((s) => s.food), clean = useUi((s) => s.clean), rest = useUi((s) => s.rest), xp = useUi((s) => s.xp), breath = useUi((s) => s.breath), touch = useUi((s) => s.touch), lv = useLevel(), at = xpFor(lv), to = xpFor(lv + 1), tools = (['hacha', 'hachafina', 'pico', 'lanza', 'cana', 'lazo', 'regadera'] as ItemId[]).filter(have), water = useUi((s) => s.water)
  return <div className="bar2">
    <button type="button" className="level" onClick={() => game.panel('historia')} title={`Nivel ${lv}`} aria-label={`Nivel ${lv}`}><b>{lv}</b><i><em style={{ height: `${lv >= MAX_LEVEL ? 100 : Math.min(1, (xp - at) / (to - at)) * 100}%` }} /></i></button>
    <div className="vital">{([['Comida', food, '#e88a3c'], ['Limpieza', clean, '#6cc4d0'], ['Sueño', rest, '#b49ae0']] as const).map(([n, v, c]) => <Fragment key={n}><span>{n}</span><i className={v < 0.2 ? 'low' : ''}><b style={{ width: `${v * 100}%`, background: c }} /></i></Fragment>)}{breath < 0.98 && <><span>Aliento</span><i><b className="air" style={{ width: `${breath * 100}%` }} /></i></>}</div>
    <button type="button" className="things" onClick={() => game.panel('mochila')} aria-label="Abrir la mochila">{BAR.filter((id) => seen.includes(id)).map((id) => <span key={id} className={have(id) ? '' : 'zero'}><Pic game={game} id={id} /><em>{have(id)}</em></span>)}{tools.map((id) => <span key={id} className="tool"><Pic game={game} id={id} />{id === 'regadera' && <em>{water}</em>}</span>)}{!touch && <kbd>{pad ? PAD_KEY[pad].y : 'Tab'}</kbd>}</button>
    {!touch && <button type="button" className="mk" onClick={() => game.panel('construir')}>Construir <kbd>{pad ? PAD_KEY[pad].x : 'B'}</kbd></button>}
  </div>
}
function PadHint({ k }: { k: 'xbox' | 'ps' }) {
  const n = PAD_KEY[k]
  return <><kbd>{n.a}</kbd> usar y saltar&ensp;<kbd>{n.rt}</kbd> correr&ensp;<kbd>{n.lb}</kbd> <kbd>{n.rb}</kbd> girar la cámara<br /><kbd>{n.x}</kbd> construir&ensp;<kbd>{n.y}</kbd> mochila&ensp;<kbd>{n.back}</kbd> mapa&ensp;<kbd>{n.start}</kbd> pausa<br /><kbd>{n.lt}</kbd> qué es cada cosa&ensp;<kbd>▲</kbd> farol&ensp;<kbd>▼</kbd> silbar</>
}
function BuildBar({ game }: P) {
  const pad = useUi((s) => s.pad), b = useUi((s) => s.build)!, touch = useUi((s) => s.touch), d = b.k && PIECE[b.k], tones = b.k ? TONES[b.k] : undefined
  return <div className="bb">
    {d ? <><div className="bbp"><Pic game={game} id={b.k!} v={b.v} /></div><div className="bbt"><h3>{d.name}</h3><CostRow game={game} cost={(b.times ?? 1) > 1 ? Object.fromEntries(Object.entries(d.cost).map(([k, n]) => [k, n! * b.times!])) : d.cost} />{tones && <div className="tones" role="group" aria-label="Color">{tones.map((c, i) => <button type="button" key={i} aria-label={`Color ${i + 1}`} aria-pressed={i === b.v} style={{ background: toneCss(c) }} onClick={() => game.tone(i)} />)}</div>}</div></>
      : <div className="bbt"><h3>Quitar piezas</h3><p>{b.label ?? 'Apunta a lo que quieras quitar'}. Te devuelve todo el material.</p></div>}
    <p className={b.why ? 'why' : 'why good'} role="status">{b.why ?? (d ? b.label ?? 'Aquí cabe' : 'Listo')}</p>
    <div className="keys">{touch ? <><button type="button" className="go" onClick={() => game.place()}>{d ? 'Poner' : 'Quitar'}</button>{d && <button type="button" onClick={() => game.rotate()}>Girar</button>}<button type="button" onClick={() => game.spin(1)}>Cámara</button><button type="button" onClick={() => game.panel('construir')}>Piezas</button>{d && <button type="button" onClick={() => game.startBuild(null)}>Borrar</button>}<button type="button" onClick={() => game.stopBuild()}>Salir</button></>
      : pad ? <><span><kbd>{PAD_KEY[pad].a}</kbd> {d ? 'poner' : 'quitar'}</span>{d && <><span><kbd>{PAD_KEY[pad].x}</kbd> girar la pieza</span>{tones && <span><kbd>{PAD_KEY[pad].y}</kbd> color</span>}<span><kbd>{PAD_KEY[pad].lt}</kbd> quitar piezas</span></>}<span><kbd>Palanca derecha</kbd> apuntar</span><span><kbd>{PAD_KEY[pad].lb}</kbd> <kbd>{PAD_KEY[pad].rb}</kbd> cámara</span><span><kbd>{PAD_KEY[pad].b}</kbd> salir</span></> : <><span><kbd>Clic</kbd> {d ? 'poner' : 'quitar'}</span>{d && <><span><kbd>R</kbd> girar la pieza</span>{tones && <span><kbd>C</kbd> color</span>}<span><kbd>X</kbd> quitar piezas</span></>}<span><kbd>Z</kbd> <kbd>V</kbd> girar la cámara</span><span><kbd>B</kbd> piezas</span><span><kbd>Esc</kbd> salir</span></>}</div>
  </div>
}

// ───────── Menú visual ─────────
type Tab = 'mochila' | 'fabricar' | 'construir' | 'historia'
const TABS: [Tab, string][] = [['mochila', 'Mochila'], ['fabricar', 'Fabricar'], ['construir', 'Construir'], ['historia', 'Historia']]
function Bag({ game, tab }: P & { tab: Tab }) {
  return <div className="veil bag"><div className="book"><nav className="tabs" role="tablist">{TABS.map(([k, t]) => <button type="button" role="tab" key={k} aria-selected={k === tab} onClick={() => game.panel(k)}>{t}</button>)}<button type="button" className="shut" onClick={() => game.panel(null)}>Cerrar</button></nav>
    {tab === 'mochila' ? <Pack game={game} /> : tab === 'fabricar' ? <Craft game={game} /> : tab === 'construir' ? <Pieces game={game} /> : <Tale game={game} />}</div></div>
}
function Pack({ game }: P) {
  const inv = useUi((s) => s.inv), food = useUi((s) => s.food), [sel, setSel] = useState<ItemId | null>(null), s = inv.find((q) => q.id === sel) ?? inv[0], d = s && ITEMS[s.id], groups = [['Herramientas', ['herramienta', 'recuerdo']], ['Materiales', ['recurso']], ['Comida', ['comida']]] as const
  const uses = s ? [...RECIPES.filter((q) => q.cost[s.id]).map((q) => q.id as ItemId | PieceId), ...PIECES.filter((q) => q.cost[s.id]).map((q) => q.id)].slice(0, 12) : []
  return <div className="two"><div className="grid-side">{inv.length === 0 && <p className="empty">Aún no llevas nada. Hay ramas y piedras por el suelo.</p>}{groups.map(([t, ks]) => { const L = inv.filter((q) => (ks as readonly string[]).includes(ITEMS[q.id].kind)); return L.length ? <section key={t}><h3>{t}</h3><div className="cells">{L.map((q, i) => <button type="button" key={q.id + i} className="cell" aria-pressed={q === s} onClick={() => setSel(q.id)}><Pic game={game} id={q.id} />{ITEMS[q.id].stack > 1 && <em>{q.n}</em>}<span>{ITEMS[q.id].name}</span></button>)}</div></section> : null })}<p className="fine">{inv.length} de {PACK_SLOTS} huecos</p></div>
    {d && <article className="card"><div className="big"><Pic game={game} id={s.id} /></div><h2>{d.name}</h2><p>{d.note}</p><p className="fine">{d.from}.</p>{d.food && <button type="button" className="go" onClick={() => game.eat(s.id)}>Comer{food > 0.95 ? ' (no tienes hambre)' : ''}</button>}{uses.length > 0 && <><h3>Sirve para</h3><div className="uses">{uses.map((id) => <span key={id} title={nameOf(id)}><Pic game={game} id={id} /></span>)}</div></>}</article>}</div>
}
function Craft({ game }: P) {
  const open = useOpen(), have = useHave(), rev = useUi((s) => s.rev), all = (id: ItemId) => have(id) + game.stored(id), [sel, setSel] = useState<ItemId>(() => (AT.cocina.includes(game.builds.near(['mesa', ...AT.fuego], game.pos.x, game.pos.z, 4)?.k as PieceId) ? 'ensalada' : have('hacha') ? 'tablon' : 'hacha')), q = RECIPES.find((x) => x.id === sel)!, p = game.pos, near = (s: Station) => s === 'mano' || !!game.builds.near(AT[s], p.x, p.z, 4), can = (x: typeof q) => costOf(x.cost).every(([id, n]) => all(id) >= n), own = ITEMS[q.id].kind === 'herramienta' && have(q.id) > 0
  return <div className="two"><div className="grid-side" data-rev={rev}>{(near('cocina') ? ['cocina', 'fuego', 'mano', 'mesa'] : ['mano', 'mesa', 'fuego', 'cocina'] as Station[]).map((x) => x as Station).map((s) => <section key={s}><h3>{STATION[s]}{!near(s) && <small> · ahora estás lejos</small>}</h3><div className="cells">{RECIPES.filter((x) => x.at === s).map((x) => <button type="button" key={x.id} className={`cell ${open(x.id) ? (can(x) && near(s) ? 'can' : 'cant') : 'lock'}`} aria-pressed={x.id === sel} onClick={() => setSel(x.id)}><Pic game={game} id={x.id} />{!open(x.id) && <u>Nivel {unlockLevel(x.id)}</u>}{x.n > 1 && <em>×{x.n}</em>}<span>{ITEMS[x.id].name}</span></button>)}</div></section>)}</div>
    <article className="card"><div className="big"><Pic game={game} id={q.id} /></div><h2>{ITEMS[q.id].name}{q.n > 1 && ` ×${q.n}`}</h2><p>{ITEMS[q.id].note}</p><CostRow game={game} cost={q.cost} near /><button type="button" className="go" disabled={!open(q.id) || !can(q) || !near(q.at) || own} onClick={() => game.craft(q.id)}>{!open(q.id) ? `Se abre en el nivel ${unlockLevel(q.id)}` : own ? 'Ya tienes una' : !near(q.at) ? STATION[q.at] : can(q) ? 'Fabricar' : 'Faltan materiales'}</button><p className="fine">Tienes {have(q.id)}.{costOf(q.cost).some(([id]) => game.stored(id)) && ' Cuenta también lo que hay guardado aquí cerca.'}</p></article></div>
}
/** Qué se planta en esta casilla, o en todas las que estén juntas y vacías. */
function Plant({ game }: P) {
  const open = useOpen(), have = useHave(), id = useUi((s) => s.box), b = game.builds.all.get(id), seeds = have('semilla'), [sel, setSel] = useState<ItemId>(() => recall<{ id: ItemId }>('cultivo', { id: 'zanahoria' }).id), c = CROP[sel] ?? CROPS[0], d = ITEMS[c.id], free = b ? game.builds.plots(b).filter((q) => !q.crop).length : 0, n = Math.min(free, seeds)
  const go = (all: boolean) => { persist('cultivo', { id: c.id }); game.plant(c.id, all) }
  useEffect(() => { if (!b || b.crop) game.panel(null) })
  return <div className="veil bag"><div className="book"><nav className="tabs"><h2>¿Qué plantas?</h2><button type="button" className="shut" onClick={() => game.panel(null)}>Cerrar</button></nav><div className="two">
    <div className="grid-side"><div className="cells">{CROPS.map((x) => <button type="button" key={x.id} className={`cell ${open(x.id) ? (seeds ? 'can' : 'cant') : 'lock'}`} aria-pressed={x.id === c.id} onClick={() => setSel(x.id)}><Pic game={game} id={x.id} />{!open(x.id) && <u>Nivel {unlockLevel(x.id)}</u>}<span>{ITEMS[x.id].name}</span></button>)}</div><p className="fine">Tienes {seeds} {seeds === 1 ? 'semilla' : 'semillas'}. Salen a veces al coger fibra o flores, y siempre al cosechar.</p></div>
    <article className="card"><div className="big"><Pic game={game} id={c.id} /></div><h2>{d.name}</h2><p>{d.note}</p><p>Cada casilla da {c.n}. Tarda {c.hours <= 24 ? 'un día' : c.hours <= 30 ? 'poco más de un día' : c.hours <= 36 ? 'día y medio' : 'casi dos días'} con la tierra mojada.</p>
      <button type="button" className="go" disabled={!open(c.id) || !seeds} onClick={() => go(true)}>{!open(c.id) ? `Se abre en el nivel ${unlockLevel(c.id)}` : !seeds ? 'No tienes semillas' : n > 1 ? `Plantar ${n} casillas` : 'Plantar'}</button>{n > 1 && open(c.id) && <button type="button" className="back" onClick={() => go(false)}>Plantar solo esta</button>}</article></div></div></div>
}
/** Despensa o baúl: a un lado lo tuyo, al otro lo guardado. Un clic lo pasa. */
function Box({ game }: P) {
  const inv = useUi((s) => s.inv), id = useUi((s) => s.box), rev = useUi((s) => s.rev), [one, setOne] = useState(false), b = game.builds.all.get(id), k = b?.k ?? 'baul', sum = new Map<ItemId, number>()
  useEffect(() => { if (!b) game.panel(null) }); for (const q of inv) if (fits(k, q.id)) sum.set(q.id, (sum.get(q.id) ?? 0) + q.n)
  const mine = [...sum], kept = b?.store ?? [], bulk = mine.filter(([i]) => ITEMS[i].kind !== 'herramienta'), cell = (i: ItemId, n: number, out: boolean) => <button type="button" key={i} className="cell" onClick={() => game.stow(i, one ? 1 : n, out)} aria-label={`${out ? 'Coger' : 'Guardar'} ${ITEMS[i].name}`}><Pic game={game} id={i} /><em>{n}</em><span>{ITEMS[i].name}</span></button>
  return <div className="veil bag"><div className="book"><nav className="tabs"><h2>{PIECE[k].name}</h2><button type="button" className="shut" onClick={() => game.panel(null)}>Cerrar</button></nav><div className="two swap" data-rev={rev}>
    <div className="grid-side"><h3>Tu mochila</h3>{mine.length ? <div className="cells">{mine.map(([i, n]) => cell(i, n, false))}</div> : <p className="empty">{k === 'despensa' ? 'No llevas comida.' : 'No llevas nada que guardar.'}</p>}</div>
    <div className="grid-side kept"><h3>Guardado</h3>{kept.length ? <div className="cells">{kept.map((q) => cell(q.id, q.n, true))}</div> : <p className="empty">Está vacío.</p>}<p className="fine">{kept.length} de {ROOMY[k]} huecos</p></div></div>
    <div className="swapbar"><button type="button" className="go" disabled={!bulk.length} onClick={() => { for (const [i, n] of bulk) game.stow(i, n, false) }}>{k === 'despensa' ? 'Guardar toda la comida' : 'Guardar todo menos herramientas'}</button><button type="button" className="back" aria-pressed={one} onClick={() => setOne(!one)}>{one ? 'Cada clic pasa: 1' : 'Cada clic pasa: todo'}</button></div></div></div>
}
function Pieces({ game }: P) {
  const open = useOpen(), have = useHave(), step = useUi((s) => s.world!.step), first = STEPS[step].need?.({ inv: get().inv, b: game.builds, obras: game.world!.obras, chest: game.world!.chest, faro: game.world!.faro, hour: game.hour }).find((n) => n.have < n.n)?.icon, want = first && first in PIECE ? (first as PieceId) : null, [sel, setSel] = useState<PieceId>(want ?? 'hoguera'), [cat, setCat] = useState(PIECE[want ?? 'hoguera'].cat), d = PIECE[sel], can = (c: Cost) => costOf(c).every(([id, n]) => have(id) >= n), tones = TONES[sel], [v, setV] = useState(0)
  return <div className="two"><div className="grid-side"><div className="cats" role="group" aria-label="Clase de pieza">{CATS.map((c) => <button type="button" key={c} aria-pressed={c === cat} onClick={() => { setCat(c); setSel(PIECES.find((q) => q.cat === c)!.id) }}>{c}</button>)}</div><div className="cells">{PIECES.filter((q) => q.cat === cat).map((q) => <button type="button" key={q.id} className={`cell ${!open(q.id) ? 'lock' : can(q.cost) ? 'can' : 'cant'} ${q.id === want ? 'want' : ''}`} aria-pressed={q.id === sel} onClick={() => { setSel(q.id); setV(0) }} onDoubleClick={() => open(q.id) && can(q.cost) && game.startBuild(q.id)}><Pic game={game} id={q.id} />{!open(q.id) && <u>Nivel {unlockLevel(q.id)}</u>}<span>{q.name}</span></button>)}</div></div>
    <article className="card"><div className="big"><Pic game={game} id={sel} v={v} /></div><h2>{d.name}</h2><p>{d.note}</p><CostRow game={game} cost={d.cost} />{tones && <div className="tones" role="group" aria-label="Color">{tones.map((c, i) => <button type="button" key={i} aria-label={`Color ${i + 1}`} aria-pressed={i === v} style={{ background: toneCss(c) }} onClick={() => setV(i)} />)}</div>}<button type="button" className="go" disabled={!open(sel) || !can(d.cost)} onClick={() => { game.startBuild(sel); if (tones) game.tone(v) }}>{!open(sel) ? `Se abre en el nivel ${unlockLevel(sel)}` : can(d.cost) ? 'Colocar' : 'Faltan materiales'}</button><button type="button" className="back" onClick={() => game.startBuild(null)}>Quitar piezas</button></article></div>
}
/** Las dos historias, una al lado de la otra: la tuya y la de ellas. */
function Tale({ game }: P) {
  const w = useUi((s) => s.world)!, s = STEPS[w.step], heard = ECHOES.filter((e) => stepIndex(e.step) <= w.step), jobs = FAVORS.filter((f) => w.step >= stepIndex(f.from)), pin = game.story.favor()?.id, st = useUi((s) => s.st), xp = useUi((s) => s.xp), lv = useLevel(), today = useUi((s) => s.day), have = useHave(), want = asks(today, w.step)
  return <div className="tale"><section><h2>Tu historia</h2><ol className="chs">{CHAPTERS.slice(0, s.ch + 1).map((c, i) => <li key={c.n} className={i === s.ch ? 'now' : ''}><h3>{c.title}</h3><ul>{STEPS.filter((q) => q.ch === i && stepIndex(q.id) <= w.step).map((q) => <li key={q.id} className={stepIndex(q.id) < w.step ? 'did' : 'cur'}>{q.goal}</li>)}</ul></li>)}</ol><button type="button" className="back" onClick={() => game.panel('carta')}>Releer la nota de tu abuela</button></section>
    <section><h2>Hace sesenta años</h2>{heard.length ? heard.map((e) => <div className="echo" key={e.title}><h3>{e.title}</h3>{e.text.map((t) => <p key={t}>{t}</p>)}<button type="button" className="back" onClick={() => game.story.replay(e)}>Volver a verlo</button></div>) : <p className="fine">Alguien estuvo aquí antes que tú. Lo irás descubriendo mientras construyes.</p>}</section>
    <section><h2>Nivel {lv}</h2><div className="xpbar"><b style={{ width: `${lv >= MAX_LEVEL ? 100 : Math.min(1, (xp - xpFor(lv)) / (xpFor(lv + 1) - xpFor(lv))) * 100}%` }} /></div>{lv < MAX_LEVEL ? <><p className="fine">Para el nivel {lv + 1}:</p><ul className="trial"><li className={xp >= xpFor(lv + 1) ? 'did' : ''}><span>Puntos</span><b>{Math.min(xp, xpFor(lv + 1))}/{xpFor(lv + 1)}</b></li>{TRIAL[lv + 1] && <li className={passed(lv + 1, st) ? 'did' : ''}><span>{TRIAL[lv + 1]![2]}</span><b>{Math.min(st[TRIAL[lv + 1]![0]], TRIAL[lv + 1]![1])}/{TRIAL[lv + 1]![1]}</b></li>}</ul><p className="fine">Se abrirá:</p><div className="uses">{opensAt(lv + 1).map((id) => <span key={id} title={nameOf(id)}><Pic game={game} id={id} /></span>)}</div></> : <p className="fine">Has llegado al nivel más alto.</p>}
      {want.length > 0 && <><h2 className="gap">Hoy piden</h2><ul className="jobs asks">{want.map((a) => { const ok = w.given.includes(`${today}:${a.who}`), v = VECINOS.find((q) => q.id === a.who)!; return <li key={a.who} className={ok ? 'did' : ''}><div><Pic game={game} id={a.id} /><p><b>{a.n} de {ITEMS[a.id].name.toLowerCase()}</b><span>{v.name}, {a.why}{ok ? '. Entregado' : `. Tienes ${have(a.id)}`}</span></p><i>a cambio</i><Pic game={game} id={a.gift.id} /></div></li> })}</ul></>}
      <h2 className="gap">Encargos</h2>{jobs.length ? <ul className="jobs">{jobs.map((f) => { const ok = w.favors.includes(f.id); return <li key={f.id} className={ok ? 'did' : ''}><button type="button" disabled={ok} aria-pressed={!ok && f.id === pin} onClick={() => { game.story.pinned = f.id; game.story.fresh(); game.panel(null) }}><b>{f.text}</b><span>{VECINOS.find((v) => v.id === f.who)!.name}{ok ? '. Hecho' : ''}</span></button></li> })}</ul> : <p className="fine">Cuando llegue gente, te pedirá cosas. Así crece la aldea.</p>}</section></div>
}
function Chat({ game, lines }: P & { lines: { id: number; from: string; text: string }[] }) {
  const open = useUi((s) => s.panel === 'chat'), [t, setT] = useState('')
  return <div className="chat sh"><div aria-live="polite">{lines.map((l) => <div key={l.id}><b>{l.from}</b> {l.text}</div>)}</div>
    {open && <form onSubmit={(e) => { e.preventDefault(); game.chat(t); setT(''); game.panel(null) }}><input type="text" autoFocus maxLength={200} value={t} onChange={(e) => setT(e.target.value)} aria-label="Mensaje" placeholder="Escribe y pulsa Intro" /></form>}</div>
}
function Pause({ game }: P) {
  const w = useUi((s) => s.world)!, mates = useUi((s) => s.mates), [opt, setOpt] = useState(false)
  return <div className="veil sh"><section className="sheet">
    {opt ? <><h2>Ajustes</h2><SettingsForm game={game} /><button type="button" className="back" onClick={() => setOpt(false)}>Volver</button></> : <>
      <h2>{w.name}</h2>
      {w.remote && <p className="note"><Red />Código para tu amigo: <b className="serif" style={{ fontSize: '1.7rem', color: 'var(--bone)', letterSpacing: '.12em' }}>{w.code}</b><br />{mates.length ? `Contigo: ${mates.map((m) => m.name).join(', ')}` : 'Ahora mismo estás a solas.'}</p>}
      {w.remote && <Invite code={w.code} />}
      <nav className="menu"><button type="button" onClick={() => game.panel(null)}>Seguir</button><button type="button" onClick={() => game.save()}>Guardar ahora<small>También se guarda solo cada 20 segundos</small></button><button type="button" onClick={() => game.panel('historia')}>Historia</button><button type="button" onClick={() => game.panel('mapa')}>Mapa</button><button type="button" onClick={() => game.panel('foto')}>Cámara de fotos</button><button type="button" onClick={() => setOpt(true)}>Ajustes</button><button type="button" onClick={() => game.quit()}>Guardar y salir</button></nav></>}
  </section></div>
}
const Reading = ({ game, text }: P & { text: string[] }) => { useEffect(() => { if (text === LETTER) game.voice.say('carta'); return () => game.voice.stop() }, [game, text]); return <Letter kind={text === LETTER ? 'carta' : 'cuaderno'} text={text} label={text === LETTER ? 'Guardar la nota' : 'Cerrar el cuaderno'} close={() => game.panel(null)} /> }

/** Plano de cine: bandas, texto y salida. */
function Cinema({ game }: P) {
  const c = useUi((s) => s.cine)!, touch = useUi((s) => s.touch)
  return <div className="cinema" onClick={() => game.story.skip()}><p className="sh" key={c.text} role="status">{c.text}</p><button type="button">{touch ? 'Toca para saltar' : <>Saltar <kbd>{get().pad ? PAD_KEY[get().pad as 'xbox'].a : 'Esc'}</kbd></>}</button></div>
}

/** Objetivo actual, con lo que falta dibujado. */
function Goal({ game }: P) {
  const w = useUi((s) => s.world)!, guide = useUi((s) => s.settings.guide), plan = useUi((s) => s.plan), touch = useUi((s) => s.touch), [on, setOn] = useState(true), s = STEPS[w.step], free = s.id === 'libre', f = free ? game.story.favor() : null
  useEffect(() => { setOn(true); if (guide !== 'discreta') return; const t = setTimeout(() => setOn(false), 14000); return () => clearTimeout(t) }, [guide, s])
  const how = touch ? s.how.replace('Pulsa Tab, elige', 'Toca Mochila, elige').replace(/[Pp]ulsa B(,| y) /, 'Toca Construir$1 ').replace(/pulsa E/g, 'toca Usar').replace('Con C cambias el color.', '') : s.how
  return <button type="button" className="goal" style={{ opacity: on ? 1 : 0, visibility: on ? 'visible' : 'hidden' }} onClick={() => game.panel('historia')}><small>{CHAPTERS[s.ch].title}</small><b>{f ? f.text : s.goal}</b><span>{plan?.tip ?? (f ? `Encargo de ${VECINOS.find((v) => v.id === f.who)!.name}.` : how)}</span>
    {plan && plan.needs.length > 0 && <ul className="needs">{plan.needs.map((n) => <li key={n.label} className={n.have >= n.n ? 'did' : ''}>{n.icon && <Pic game={game} id={n.icon} />}<em>{n.label}</em><strong>{Math.min(n.have, n.n)}/{n.n}</strong></li>)}</ul>}
    {plan && plan.missing.length > 0 && <p className="miss">Te falta {plan.missing.map((m) => <i key={m.id}><Pic game={game} id={m.id} />{m.n}</i>)}</p>}</button>
}

/** La Mirada: nombre y sentido de lo que hay alrededor, sobre la imagen. */
function Sight({ game }: P) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!, v = game.camera.position.clone(), v3 = v.clone(); let clean = true
    const wrap = (t: string, w: number) => { const out: string[] = []; let l = ''; for (const k of t.split(' ')) { if (l && g.measureText(l + ' ' + k).width > w) { out.push(l); l = k } else l = l ? l + ' ' + k : k } return [...out, l] }
    const draw = () => {
      const S = game.story, go = get().settings.guide === 'completa' && !get().build ? S.goal() : null; if (S.senseT <= 0 && !go) { if (!clean) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); clean = true } return }
      clean = false; const w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio || 1), big = 1
      if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d) }
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.lineJoin = 'round'
      if (go) { // Flecha sobre el objetivo; si está fuera de cuadro, en el borde y apuntando hacia él
        const y0 = Math.max(0, game.view.terrain.height(go[0], go[1])); v.set(go[0], y0 + 1.9, go[1]).project(game.camera); let x = (v.x * 0.5 + 0.5) * w, y = (0.5 - v.y * 0.5) * h; const m = 54, out = x < m || x > w - m || y < 130 || y > h - 120, k = Math.sin(performance.now() / 220) * 5, dist = Math.hypot(go[0] - game.pos.x, go[1] - game.pos.z); let a = Math.PI / 2
        if (out) { a = Math.atan2(y - h / 2, x - w / 2); x = Math.max(m, Math.min(w - m, x)); y = Math.max(130, Math.min(h - 120, y)) } else y += k
        if (dist > 1.5 || out) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(17, 0); g.lineTo(-7, -14); g.lineTo(-2, 0); g.lineTo(-7, 14); g.closePath(); g.lineWidth = 6; g.strokeStyle = 'rgba(58,28,38,.95)'; g.stroke(); g.fillStyle = '#ffb23e'; g.fill(); g.restore(); if (dist > 5) { g.font = '700 14px "Alegreya Sans", sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = 'rgba(58,28,38,.9)'; g.strokeText(`${Math.round(dist)} m`, x, y + (out ? 34 : -20)); g.fillStyle = '#fff3dc'; g.fillText(`${Math.round(dist)} m`, x, y + (out ? 34 : -20)) } }
      }
      const seen = new Set<string>(), boxes: [number, number, number, number][] = [], age = 9 - S.senseT
      for (const m of S.marks) {
        const dist = v3.copy(m.p).distanceTo(game.pos), a = Math.max(0, Math.min(1, (age * 9 - dist) / 3)) * Math.min(1, S.senseT / 1.2); if (a <= 0) continue
        v.copy(m.p).project(game.camera); if (v.z > 1 || Math.abs(v.x) > 1.02 || Math.abs(v.y) > 1.02) continue
        const x = (v.x * 0.5 + 0.5) * w, y = (0.5 - v.y * 0.5) * h, r = 11; g.globalAlpha = a
        const gr = g.createRadialGradient(x, y, 0, x, y, r * 2.2); gr.addColorStop(0, 'rgba(255,214,140,.95)'); gr.addColorStop(0.22, 'rgba(242,165,65,.6)'); gr.addColorStop(1, 'rgba(242,120,30,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 2.2, 0, 7); g.fill()
        if (seen.has(m.title)) continue
        const L = m, f1 = `500 ${20 * big}px "Jersey 20", sans-serif`, f2 = `400 ${15 * big}px "Alegreya Sans", sans-serif`; g.font = f2; const lines = wrap(L.short, 170 * big); g.font = f1; const bw = Math.max(g.measureText(L.title).width, 0) , H = (22 + lines.length * 17) * big, left = x > w - 210; let by = y - r - 30 - H
        g.font = f2; const W = Math.max(bw, ...lines.map((l) => g.measureText(l).width)), bx = left ? x - 14 - W : x + 14
        for (let k = 0; k < 7; k++) { const hit = boxes.find((b) => bx < b[0] + b[2] + 10 && bx + W + 10 > b[0] && by < b[1] + b[3] + 6 && by + H + 6 > b[1]); if (!hit) break; by = hit[1] - H - 8 }
        if (by < 64) continue
        seen.add(m.title); boxes.push([bx, by, W, H]); g.shadowColor = 'rgba(5,14,12,.95)'; g.shadowBlur = 7
        g.strokeStyle = 'rgba(242,165,65,.8)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y - r * 0.6); g.lineTo(x, by + 4); g.stroke()
        g.textAlign = left ? 'right' : 'left'; const tx = left ? x - 10 : x + 10; g.fillStyle = '#ffcf83'; g.font = f1; g.fillText(L.title, tx, by + 17 * big); g.fillStyle = '#efe7d3'; g.font = f2; for (let k = 0; k < 2; k++) lines.forEach((l, i) => g.fillText(l, tx, by + (36 + i * 17) * big)); g.shadowBlur = 0
      }
      g.globalAlpha = 1
    }
    game.onFrame.add(draw); return () => { game.onFrame.delete(draw) }
  }, [game])
  return <canvas ref={ref} className="sight" aria-hidden="true" />
}

function Photo({ game }: P) {
  const [h, setH] = useState(game.photo.hour), [z, setZ] = useState(game.photo.zoom), touch = useUi((s) => s.touch)
  return <><div className="drag" style={{ cursor: 'grab' }} onPointerMove={(e) => { if (e.buttons || e.pointerType === 'touch') { game.input.look.x += e.movementX; game.input.look.y += e.movementY } }} />
    <aside className="photo sh"><h2>Cámara</h2>
      <Range label="Hora" value={h} min={0} max={23.9} step={0.1} show={`${Math.floor(h)}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`} on={(v) => { setH(v); game.photo.hour = v }} />
      <Range label="Encuadre" value={z} min={5} max={60} step={0.5} show={`${Math.round(z)} m`} on={(v) => { setZ(v); game.photo.zoom = v }} />
      <p className="note">{touch ? 'Arrastra para mover el encuadre.' : 'Arrastra o usa W A S D para mover el encuadre.'} La luz cambia solo aquí, no en el mundo.</p>
      <button type="button" className="back" onClick={() => game.panel(null)}>Cerrar</button></aside></>
}

function Compass({ game }: P) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!
    const draw = () => {
      const w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio || 1)
      if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d) }
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.shadowColor = 'rgba(5,14,12,.9)'; g.shadowBlur = 5
      const span = 1.9, at = (a: number) => { let q = (a - head) % 6.2832; if (q > 3.1416) q -= 6.2832; if (q < -3.1416) q += 6.2832; return q / span }, head = -game.camYaw
      const put = (a: number, f: (x: number) => void) => { const u = at(a); if (Math.abs(u) < 0.5) { g.globalAlpha = Math.min(1, (0.5 - Math.abs(u)) * 5); f(w / 2 + u * w) } }
      for (let i = 0; i < 24; i++) put((i * Math.PI) / 12, (x) => { if (i % 6 === 0) { g.fillStyle = i ? '#efe7d3' : '#f2a541'; g.font = `500 21px "Jersey 20", sans-serif`; g.fillText('NESO'[[0, 1, 2, 3][i / 6]], x, 19) } else { g.fillStyle = 'rgba(239,231,211,.6)'; g.fillRect(x - 0.5, 9, 1, i % 3 ? 5 : 9) } })
      for (const m of game.mates()) { const dx = m.pos.x - game.pos.x, dz = m.pos.z - game.pos.z; put(Math.atan2(dx, -dz), (x) => { g.fillStyle = m.lantern ? '#ffc766' : '#9ed3c2'; g.beginPath(); g.arc(x, 29, 4, 0, 7); g.fill(); g.font = '500 12px "Alegreya Sans", sans-serif'; g.fillText(`${m.name} ${Math.round(Math.hypot(dx, dz))} m`, x, 43) }) }
      const q = get().settings.guide === 'completa' ? game.story.goal() : null
      if (q) { const dx = q[0] - game.pos.x, dz = q[1] - game.pos.z, a = Math.atan2(dx, -dz), d = Math.hypot(dx, dz); let e = at(a); e = Math.max(-0.485, Math.min(0.485, e)); const x = w / 2 + e * w; g.globalAlpha = 1; g.fillStyle = '#f2a541'; g.beginPath(); g.moveTo(x, 23); g.lineTo(x + 5, 29); g.lineTo(x, 35); g.lineTo(x - 5, 29); g.closePath(); g.fill(); if (d > 6) { g.font = '700 12px "Alegreya Sans", sans-serif'; g.textAlign = e < -0.45 ? 'left' : e > 0.45 ? 'right' : 'center'; g.fillText(`${Math.round(d)} m`, x, 43) } }
      g.globalAlpha = 1
    }
    game.onFrame.add(draw); return () => { game.onFrame.delete(draw) }
  }, [game])
  return <canvas ref={ref} className="compass" aria-hidden="true" />
}



function Touch({ game }: P) {
  const knob = useRef<HTMLElement>(null), id = useRef(-1), lastP = useRef(new Map<number, [number, number]>()), prompt = useUi((s) => s.prompt), build = useUi((s) => !!s.build)
  const mv = (e: React.PointerEvent) => { if (e.pointerId !== id.current) return; const r = e.currentTarget.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 48, y = (e.clientY - r.top - r.height / 2) / 48; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l } game.input.move = { x, y: -y }; knob.current!.style.transform = `translate(${x * 42}px,${y * 42}px)` }
  const end = () => { id.current = -1; game.input.move = { x: 0, y: 0 }; if (knob.current) knob.current.style.transform = '' }
  useEffect(() => () => { game.input.move = { x: 0, y: 0 } }, [game])
  return <>
    <div className="drag" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); lastP.current.set(e.pointerId, [e.clientX, e.clientY]) }} onPointerMove={(e) => { const p = lastP.current.get(e.pointerId); if (!p) return; game.input.look.x += (e.clientX - p[0]) * 2; game.input.look.y += (e.clientY - p[1]) * 2; lastP.current.set(e.pointerId, [e.clientX, e.clientY]) }} onPointerUp={(e) => lastP.current.delete(e.pointerId)} onPointerCancel={(e) => lastP.current.delete(e.pointerId)} />
    <div className="topbtn"><button type="button" onClick={() => game.panel('pausa')}>Menú</button><button type="button" onClick={() => game.panel('mochila')}>Mochila</button></div>
    <div className="stick" onPointerDown={(e) => { id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); mv(e) }} onPointerMove={mv} onPointerUp={end} onPointerCancel={end}><i ref={knob} /></div>
    <div className="pad" style={build ? { display: 'none' } : undefined}><button type="button" onClick={() => game.toggleLantern()}>Farol</button>{game.horse && <button type="button" onClick={() => game.whistle()}>Silbar</button>}<button type="button" onClick={() => game.panel('construir')}>Cons&shy;truir</button><button type="button" onClick={() => game.story.sense()}>Mirar</button><button type="button" onClick={() => game.spin(1)}>Vuelta</button><button type="button" onClick={() => { game.input.jump = true }}>Saltar</button><button type="button" className="act" disabled={!prompt} onClick={() => game.interact()}>Usar</button></div>
  </>
}
