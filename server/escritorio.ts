import { HOME, LAN, PORT, desk, live } from './escritorio-antes'
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

/** Everwild como programa de Windows: el servidor va dentro y el juego se abre en su propia ventana. */
const note = (e: unknown) => { try { appendFileSync(join(HOME, 'errores.txt'), `${new Date().toISOString()} ${(e as Error)?.stack ?? e}\n`) } catch { /* sin disco no hay nota */ } }
process.on('uncaughtException', note); process.on('unhandledRejection', note)
const URL0 = `http://127.0.0.1:${PORT}/`

function show() {
  if (process.env.EVERWILD_SIN_VENTANA) return
  const e = process.env, roots = [e['ProgramFiles(x86)'], e.ProgramFiles, e.LOCALAPPDATA].filter(Boolean) as string[]
  const app = ['Microsoft\\Edge\\Application\\msedge.exe', 'Google\\Chrome\\Application\\chrome.exe'].flatMap((p) => roots.map((r) => join(r, p))).find((p) => existsSync(p))
  const args = app ? [`--app=${URL0}`, `--user-data-dir=${join(HOME, 'ventana')}`, '--start-maximized', '--no-first-run', '--no-default-browser-check', '--disable-background-mode', '--autoplay-policy=no-user-gesture-required', '--force_high_performance_gpu'] : ['/c', 'start', '', URL0]
  const c = spawn(app ?? 'cmd', args, { detached: true, stdio: 'ignore', windowsHide: !app }); c.on('error', note); c.unref()
}

const already = async () => { try { return (await (await fetch(URL0 + 'everwild', { signal: AbortSignal.timeout(1500) })).text()) === 'everwild' } catch { return false } }
void (async () => {
  if (await already()) { show(); setTimeout(() => process.exit(0), 1500); return }
  const s = await import('./index')
  s.http.on('error', (e) => { note(e); process.exit(1) })
  // La red solo se abre al compartir un mundo; jugando a solas, nada sale de este ordenador
  desk.shared = () => { if (live.lan) return; live.lan = true; const d = s.door(); d.on('error', (e) => { live.lan = false; note(e) }); d.listen(LAN) }
  s.http.on('listening', show); if (s.http.listening) show()
  const born = Date.now(); setInterval(() => { if (!live.open && (live.seen ? Date.now() - live.zero > 6000 : Date.now() - born > 180_000)) void s.quit() }, 1000)
})()
