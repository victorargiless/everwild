# EVERWILD

Despiertas en medio de un bosque sin fin. Haz fuego, construye tu casa, levanta una aldea y descubre qué les pasó a Vera y Nahia hace sesenta años. Para una persona o para dos. Vista isométrica con aspecto realista o de píxel.

## Jugar
Necesitas Node 22 o posterior.
```
npm install
npm run build
npm start
```
Abre http://localhost:8787. Para jugar con otra persona en la misma red: **Jugar con un amigo → Lo creo yo**, y pásale el código y la dirección de tu ordenador (`http://TU-IP:8787`). 

## En internet (Cloudflare, plan gratuito)
Conecta este repositorio en Cloudflare → Workers y Pages → Crear → Importar un repositorio. Orden de compilación: `npm run build`. Orden de despliegue: `npx wrangler deploy`. Cada cambio que llega a `main` se publica solo. Para probarlo en local: `npm run cloudflare`.

| Tecla | Acción | Tecla | Acción |
|---|---|---|---|
| W A S D | Caminar | Mayús | Correr |
| E | Usar, recoger, hablar | Q | Qué es cada cosa |
| F | Farol | Espacio | Saltar |
| B | Construir | J | Historia, niveles y encargos |
| R / C / X | Girar, color y quitar piezas | G | Silbar al caballo |
| M | Mapa | Clic | Colocar pieza |
| Tab | Mochila y fabricar | P | Cámara de fotos |
| Rueda | Acercar o alejar | Esc | Pausa |

## Desarrollo
`npm run dev` · `npm test` · con el servidor en marcha: `python3 tests/play.py` juega la historia entera y `python3 tests/coop_browser.py` prueba dos jugadores.
