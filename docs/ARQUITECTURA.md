# Arquitectura
- `src/shared/`: mapa de bloques (`terrain.ts`), objetos y choques (`decor.ts`), recogibles, movimiento y búsqueda de camino, historia. Lo comparten servidor y clientes.
- `src/sim/GameServer.ts`: el mundo con autoridad. El mismo código corre en Node (cooperativo) y en la página (solitario).
- `src/client/render/paint.ts`: un solo material que pinta piedra, losa, hierba, madera y agua según la clase de superficie. `sprites.ts`: hojas y flores en píxel. `Post.ts`: cielo, contornos y color. La imagen se calcula pequeña y se amplía sin suavizar.
- `src/client/world/City.ts`: levanta la ciudad. `entities/Body.ts`: personajes y cabras.
- Para cambiar la forma de la ciudad: `terrain.ts`. Los tests comprueban que todos los objetivos siguen siendo alcanzables a pie.


## Novedades 0.5 y 0.6
- `src/shared/terrain.ts`: rejilla de 256×256 para las tierras de la historia y, fuera, trozos de 32×32 calculados al vuelo con la semilla.
- `src/shared/cave.ts`: interior de las cuevas. Cada una es un plano de 64×64 guardado en x < -300; entrar es cambiar de sitio. `src/shared/trail.ts`: caminos antiguos.
- `src/shared/wild.ts`: árboles, rocas, claros y cofres de cada trozo lejano. `src/client/world/City.ts` levanta y recoge las mallas alrededor del encuadre.
- `src/shared/level.ts`, `daily.ts`: niveles, retos y pedidos del día. `src/sim/Beast.ts`: animales y caballos.
