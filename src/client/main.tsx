import '@fontsource/kalam/latin-400.css'
import '@fontsource/jersey-20/latin-400.css'
import '@fontsource/alegreya/latin-700.css'
import '@fontsource/alegreya-sans/latin-400.css'
import '@fontsource/alegreya-sans/latin-500.css'
import '@fontsource/alegreya-sans/latin-700.css'
import './ui/style.css'
import { createRoot } from 'react-dom/client'
import { Game } from './Game'
import { get, set } from './store'
import { App } from './ui/App'

const canvas = document.getElementById('world') as HTMLCanvasElement
let game: Game | null = null
try { game = new Game(canvas) } catch { set({ error: 'Este navegador no puede mostrar gráficos 3D. Activa la aceleración por hardware o prueba con Chrome, Edge o Firefox actualizados.' }) }
// Los textos no salen hasta tener sus letras: así no se ve otra tipografía un instante
const fonts = Promise.race([Promise.all(['400 20px "Jersey 20"', '700 20px "Alegreya"', '400 16px "Alegreya Sans"', '500 16px "Alegreya Sans"', '700 16px "Alegreya Sans"', '400 16px "Kalam"'].map((f) => document.fonts.load(f, 'Añá'))).catch(() => {}), new Promise((r) => setTimeout(r, 4000))])
void fonts.then(() => createRoot(document.getElementById('ui')!).render(<App game={game} />))
if (game) {
  const g = game, manual = new URLSearchParams(location.search).has('manual')
  // Con ?manual el bucle lo mueven las pruebas, fotograma a fotograma.
  if (manual) Object.assign(window, { __ew: g, __state: get })
  fonts.then(() => g.init()).then(() => { if (!manual) g.start() }, (e) => { console.error(e); set({ error: 'No se ha podido preparar la ciudad. Recarga la página; si se repite, baja la calidad gráfica del navegador.' }) })
}
