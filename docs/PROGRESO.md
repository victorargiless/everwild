# Progreso · versión 0.8.2


## 0.15.0 — Huerto, cocina y despensa

- Huerto: tierra que se planta (siete cultivos), se riega con regadera y crece de verdad, también mientras se duerme. Si se seca, espera; no se muere. Barril, espantapájaros, gallinero y molinillo que riega solo.
- Cocina de leña con siete platos, dos asados más al fuego, secadero para cecina y harina en la mesa.
- Despensa y baúl compartidos por todos los del mundo. Lo guardado a menos de ocho metros cuenta al cocinar y fabricar. No se quitan con cosas dentro.
- Mochila de 40 huecos. La hierba ya no asoma por los suelos ni entre lo construido.
- Probado: reglas (tests/farm.test.ts), recorrido completo en el juego y los tres aspectos. Sin probar en una partida larga: los tiempos y cantidades pueden necesitar ajuste.

## 0.14.5 — Sonido con mando

- El sonido se enciende también con un botón del mando; antes solo con clic o tecla.
- Los volúmenes se cambian con la cruceta, no con la palanca.

## 0.14.4 — Mando: ejes y botones clavados

- Un eje, la cruceta o un botón que llega fijo en un valor ya no cuenta hasta que se mueve de verdad; el centro de las palancas se ajusta solo. Con el Raiju leído directamente, el personaje y los menús se iban hacia abajo.
- Ajustes enseña también hacia dónde se leen las palancas.

## 0.14.3 — Mando leído directamente

- Ajustes → «Buscar mi mando» lee el mando por USB o Bluetooth sin pasar por el sistema de mandos de Chrome (src/client/Hid.ts). El permiso se recuerda. Solo Chrome y Edge.
- Si falta un archivo al abrir justo durante una subida, la página se recarga sola.
- Probado con mandos simulados; falta confirmarlo con el Raiju.

## 0.14.1 — Mandos que no llegan en el orden estándar

- Los de PlayStation sin controlador (p. ej. Razer Raiju) se leen en su orden de fábrica.
- Ajustes dice si se ve el mando y qué se pulsa, y deja configurarlo botón a botón. Se guarda por mando.
- Sin confirmar con un Raiju de verdad.

## 0.14.0 — Mando

- Se juega entero con mando: andar, correr, usar, construir, girar la cámara, menús y foto (src/client/Pad.ts). Al usarlo, los avisos cambian a sus botones; por defecto los de PlayStation, y en Ajustes los de Xbox.
- Probado con un mando simulado, no con uno de verdad. Escribir nombres y mover el mapa sigue siendo con teclado y ratón.

## 0.13.0 — Cámara que gira y cuadrícula al construir

- Z y V giran la cámara a cuartos de vuelta en cualquier momento (en el móvil, un botón). La hierba y las hojas giran con ella; en el prólogo y las escenas se vuelve a la vista de siempre.
- Al construir se ven las casillas alrededor del ratón, y el cuadro de la pieza va pequeño en la esquina.

## 0.12.6 — Tejados que se levantan siempre que toca

- Se levantan también con algún hueco en las paredes (si el 70 % del borde del techo se apoya en una), con desniveles pequeños o roca debajo y en casas de hasta 900 casillas.
- Los porches siguen planos.

## 0.12.5 — Logo e icono

- Logo propio en píxeles (tools/icono.py): la Brasa en forma de llama con una casa dentro, a dos colores. Icono de pestaña, de móvil y de aplicación, con su manifiesto.

## 0.12.4 — Tejado a medida

- Si las paredes cierran la casa, un clic la cubre entera con su forma. Si falta material, cubre lo que puede y dice cuánto queda.
- Mientras falten casillas, el techo se ve plano; al quedar la casa cerrada y cubierta, el tejado se levanta. Los techos sin casa cerrada (porches) quedan planos.
- Quitar un tejado así lo quita entero y devuelve el material.
- Las aristas del tejado van por la diagonal correcta y los postes ya no asoman.
- La partida completa automática (play.py) está adaptada, pero no se ha vuelto a pasar entera.

## 0.12.3 — Lista de mundos con amigos

- «Continuar» y «Mis mundos» enseñan los mundos compartidos en los que ha jugado este navegador; ya no hace falta el código para volver.
- Los mundos creados antes de este cambio se recuperan solos la primera vez que se abre el menú.
- La lista va ligada al navegador: con otro equipo o borrando los datos hay que entrar una vez con el código.

## 0.12.2 — Modo básico

- Tercer aspecto, «Básicos»: colores lisos, sin sombras. Entra solo si el navegador dibuja sin tarjeta gráfica, si una carga anterior no terminó o si preparar los gráficos pasa de 14 s.
- La carga enseña en qué paso va y qué gráfica usa el navegador.
- Sin confirmar: la causa exacta del atasco en el equipo donde se colgaba.

## 0.12.1 · Arranque en equipos modestos
- La calidad se elige midiendo el equipo al abrir (hasta que la persona elija una). Modo ligero automático si va muy lento, si la carga anterior no terminó o con `?ligero`.
- Los sombreadores se compilan en segundo plano y cada aspecto compila solo lo suyo. La lámina de plantas ya no congela la página.

## 0.12.0 · Prólogo con ritmo
- Las cinco frases se cuentan en once planos con cortes secos y cámara más viva: de unos 36 a unos 22 segundos.
- La carta se cierra al instante con el botón, E, Intro, Espacio o Esc; un toque en el papel muestra el texto entero. El papel se pinta una sola vez y ya no atasca.

## 0.11.2 · Letra
- La letra de píxeles es siempre la de los títulos, desde la carga y en los dos aspectos.

## 0.11.0 · Tierras propias y en internet
- Ocho cosas nuevas que solo salen en su tierra: higos chumbos y fósiles (Cañón Rojo), arándanos (Tierras Blancas), ámbar (Castañas), trigo (Praderas), perlas (Mil Lagos), trufas (Setas) y piñas (Bosque Hondo). Dos platos (pan y piñones) y tres piezas (peana con fósil, farol de ámbar y concha con perla). Se reparten con un azar aparte: las partidas guardadas no cambian.
- Al entrar en una tierra se dice qué hay solo allí, y en el mapa hay un álbum «Solo aquí».
- Caja de objetivo más pequeña y transparente.
- Quitada la opción «Texto más grande»: rompía el menú.
- Servidor para Cloudflare (`worker/`): cada mundo es un Durable Object, se guarda allí y tiene copias de los últimos cinco días. Enlace de invitación `?mundo=CÓDIGO`.

## 0.10.1 · Pasos
- Pasos nuevos (talón, punta y un leve crujido según el suelo), unos 17 dB más bajos que los anteriores. Comer tiene su propio sonido.

## 0.10.0 · Personaje
- Arreglado: el casquete del pelo bajaba hasta los ojos en cinco de los seis peinados. La línea del pelo se calcula ahora por ángulo.
- 18 peinados, 14 colores de pelo, 5 barbas, 5 expresiones, 7 colores de ojos, 6 detalles, 6 tocados, 4 formas de capa, pantalón, altura y mochila. Botones para girar y para elegir al azar.
- Las partidas y personajes de antes siguen valiendo: lo que falte toma su valor por defecto. Protocolo 25.

## Programa de Windows
- `Everwild.exe` (`tools/exe.mjs`): servidor y juego en un archivo. Abre una ventana de Edge o Chrome sin barras. Guarda en `Juegos guardados\\Everwild`. A solas no abre la red; al compartir un mundo escucha en el puerto 47832.
- Comprobado en Wine: arranca, crea un mundo compartido, lo guarda y se cierra solo. Sin comprobar: la ventana en un Windows real. No está firmado: el Control inteligente de aplicaciones de Windows 11 lo bloquea.

## 0.9.0 · Aspecto realista
- Nuevo aspecto por defecto: suelo, roca, corteza y losas con materiales fotografiados y relieve; colinas en pendiente en vez de escalones (solo a la vista: las reglas del mundo no cambian); orillas que se hunden en el agua; pinos por pisos; hierba más alta; luz continua; bordes suavizados y más resolución en móvil. Letra Alegreya en los títulos.
- El aspecto de píxeles sigue disponible en Ajustes («Gráficos realistas»).
- Quitados los ruidos continuos de viento, hojas, agua y fuego. Quedan pájaros, grillos, gotas y el crepitar suelto junto a una hoguera.
- Prólogo: en la última escena el personaje ya está de pie.
- Resolución a elegir: Baja, Media, Alta y 4K (3840×2160 reales, también en pantallas menores); baja sola si el equipo no llega.
- Sin comprobar: velocidad en móviles y tarjetas gráficas reales. Los personajes y animales siguen siendo estilizados.

## Funciona y está probado
- Partida completa jugada por un programa con teclado y ratón, sin atajos (`tests/play.py`): 30 pasos de historia, la cueva de Vera, casa, caballo, puente colgante, cumbre, faro, final, salida a tierras lejanas, cofre, guardar y volver.
- Dos navegadores en el mismo mundo (`tests/coop_browser.py`) y reglas de dúo: caballo para dos y faro entre dos (`tests/duo.test.ts`).
- Mundo sin fin: suelo, árboles, caminos y construcción comprobados hasta a 90 km (`tests/world.test.ts`).
- Guardados de versiones anteriores: se convierten.
- Viajes largos: el refugio de Vera está a unos 800 m del campamento y la Cumbre Blanca a unos 750 m del punto de partida, con caminos antiguos entre ellos. La guía va por etapas.
- Cuevas con interior: se entra, hay hierro, cristales, pinturas, a veces un lago, y un cofre al fondo. Comprobado que en todas las de la zona de prueba se llega al cofre.
- Árboles gigantes para ver de lejos y círculos de piedra que señalan cuevas. Un solo mapa: a color lo explorado, en gris lo que falta; se arrastra y se acerca.
- Siete tierras (bosque, nieve, castañas, praderas, lagos, cañón y setas), con materiales y sitios que solo hay en cada una, puentes y muelles.
- Dibujo: resplandor, sombra de contacto, sombras de nubes, agua con profundidad y partículas por tierra.
- Prólogo de cinco escenas contado por la abuela. Ella pone la voz al prólogo y lee su carta (se puede quitar en Ajustes).
- 15 niveles. Del 5 en adelante hacen falta puntos y un reto.

## Límites conocidos
- Las cuevas llegan hasta unos 30 km al este; más allá sigue el mundo, pero sin cuevas.
- Por poniente y por el sur del valle hay acantilado; el mundo sigue sin fin hacia el norte, el este y el sur del bosque.
- La versión del enlace es para una persona. Para dos hace falta ejecutar el servidor de este proyecto o alojarlo en internet.
- No se ha medido la fluidez en un ordenador con tarjeta gráfica. Si va justo, el juego agranda el píxel solo.
- El caballo para dos está probado en las reglas del servidor, no con dos personas reales.

## Pendiente
- Personajes con vuestro aspecto, a partir de fotos.
- Alojar el servidor para jugar por internet.
