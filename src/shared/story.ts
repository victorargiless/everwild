import { HOME_NEEDS, HOUSE_NEEDS, type Builds } from './builds'
import { costOf, OBRA, type ObraId, type PieceId } from './craft'
import { SOLAR, type VecinoId } from './decor'
import type { ItemId } from './items'
import type { Stack } from './protocol'
import { DZ, PLACES } from './terrain'

/** Dos historias a la vez: la tuya, que construyes, y la de Vera y Nahia, que lo intentaron antes. */
export type StepId = 'materiales' | 'hacha' | 'madera' | 'hoguera' | 'tienda' | 'dormir' | 'taller' | 'tablones' | 'escalera' | 'plaza' | 'cazar' | 'cocinar' | 'lavar' | 'solar' | 'casa' | 'hogar' | 'caja' | 'cuadro' | 'bosque' | 'restos' | 'cueva' | 'pasarela' | 'abrigo' | 'cumbre' | 'cristal' | 'faro' | 'encender' | 'puente' | 'isla' | 'libre'
export interface Need { label: string; have: number; n: number; icon?: ItemId | PieceId }
export interface State { inv: Stack[]; b: Builds; obras: string[]; chest: boolean; faro: boolean; hour: number }
export interface Step {
  id: StepId; ch: number; goal: string; how: string; say: string[]
  /** Lo que dice Brasa cuando jugáis dos. */
  duo?: string[]
  /** Adónde ir. Un nombre de recurso o pieza señala lo más cercano de esa clase. */
  at?: [number, number] | ItemId | PieceId
  need?: (s: State) => Need[]
}
const P = PLACES, S: [number, number] = [(SOLAR.x0 + SOLAR.x1) / 2, (SOLAR.z0 + SOLAR.z1) / 2]
const n = (s: State, id: ItemId) => s.inv.reduce((a, k) => a + (k.id === id ? k.n : 0), 0)
const NAMES: Partial<Record<ItemId, string>> = { rama: 'Ramas', piedra: 'Piedras', fibra: 'Fibra', madera: 'Madera', tablon: 'Tablones', tela: 'Tela', resina: 'Resina', cristal: 'Cristal', cuero: 'Cuero', carne: 'Carne' }
const obra = (id: ObraId) => (s: State): Need[] => (s.obras.includes(id) ? [] : costOf(OBRA[id].cost).map(([k, q]) => ({ label: NAMES[k] ?? k, have: n(s, k), n: q, icon: k })))
const by = (id: ObraId): [number, number] => [OBRA[id].x, OBRA[id].z]
export const CHAPTERS = [
  { n: 'Capítulo 1', title: 'La primera noche', sum: 'Haz fuego y duerme a cubierto.' },
  { n: 'Capítulo 2', title: 'Manos a la obra', sum: 'Abre camino, llena la despensa y levanta una plaza.' },
  { n: 'Capítulo 3', title: 'Una casa', sum: 'Constrúyela y haz que sea un hogar.' },
  { n: 'Capítulo 4', title: 'El plan de Vera', sum: 'Descubre qué pasó aquí hace sesenta años.' },
  { n: 'Capítulo 5', title: 'Más allá de las nubes', sum: 'Sigue su rastro por el bosque y hasta la nieve.' },
  { n: 'Capítulo 6', title: 'La otra luz', sum: 'Enciende el faro. Alguien lleva mucho esperando.' },
  { n: 'Epílogo', title: 'Dos sillas', sum: 'La aldea sigue creciendo contigo.' },
]

export const STEPS: Step[] = [
  { id: 'materiales', ch: 0, goal: 'Recoge ramas y piedras', how: 'Están por el suelo. Acércate y pulsa E.', say: ['¡Aire! Sesenta años metida en un farol. Soy Brasa. Tu abuela y yo nos conocemos de antiguo.', 'No, yo tampoco sé dónde estamos. Pero sé por dónde se empieza. Sígueme. Yo voy delante y te espero donde toque. Primero, ramas y piedras.'], duo: ['¡Aire! Sesenta años metida en un farol. Soy Brasa. ¿Y venís dos? Como la otra vez.', 'No, yo tampoco sé dónde estamos. Pero sé por dónde se empieza. Seguidme. Yo voy delante y os espero donde toque. Primero, ramas y piedras.'], at: 'rama', need: (s) => [{ label: 'Ramas', have: n(s, 'rama'), n: 2, icon: 'rama' }, { label: 'Piedras', have: n(s, 'piedra'), n: 2, icon: 'piedra' }] },
  { id: 'hacha', ch: 0, goal: 'Fabrica un hacha', how: 'Pulsa Tab, elige Fabricar y toca el hacha.', say: ['Con dos ramas y dos piedras sale un hacha. No es bonita, pero corta.'], need: (s) => [{ label: 'Hacha', have: n(s, 'hacha'), n: 1, icon: 'hacha' }] },
  { id: 'madera', ch: 0, goal: 'Tala un árbol', how: 'Ponte junto a un árbol y pulsa E hasta que caiga.', say: ['Ese árbol de ahí. Dale sin miedo.'], at: 'madera', need: (s) => [{ label: 'Madera', have: n(s, 'madera'), n: 3, icon: 'madera' }] },
  { id: 'hoguera', ch: 0, goal: 'Construye una hoguera', how: 'Pulsa B, elige la hoguera y colócala. Está anocheciendo.', say: ['Pronto será de noche. Haznos un fuego, que yo sola caliento poco.'], need: (s) => [{ label: 'Hoguera', have: s.b.count('hoguera'), n: 1, icon: 'hoguera' }] },
  { id: 'tienda', ch: 0, goal: 'Monta una tienda', how: 'Pulsa B y elige la tienda. La fibra sale de las matas altas.', say: ['Yo salí de una hoguera como esta. La primera que hicieron ellas, en este mismo bosque.', 'Las noches son frías. Monta una tienda y mañana te enseño el resto.'], duo: ['Yo salí de una hoguera como esta. La hicieron dos amigas, en este mismo bosque. Se reían igual que vosotros.', 'Las noches son frías. Montad una tienda. Cabéis los dos si no os movéis mucho.'], need: (s) => [{ label: 'Tienda', have: s.b.count('tienda'), n: 1, icon: 'tienda' }] },
  { id: 'dormir', ch: 0, goal: 'Duerme hasta mañana', how: 'Acércate a la tienda y pulsa E.', say: ['Descansa. Yo vigilo.'], at: 'tienda' },
  { id: 'taller', ch: 1, goal: 'Construye una mesa de trabajo', how: 'Pulsa B y colócala cerca de la hoguera.', say: ['Buenos días. De noche me he acordado: hacia poniente hay una escalera de piedra, medio hundida.', 'Lleva a un valle llano, con sitio para una aldea. Haremos tablones para arreglarla. Primero, una mesa de trabajo.'], need: (s) => [{ label: 'Mesa', have: s.b.count('mesa'), n: 1, icon: 'mesa' }] },
  { id: 'tablones', ch: 1, goal: 'Fabrica seis tablones', how: 'Junto a la mesa, pulsa E. Cada tronco da cuatro.', say: [], at: 'mesa', need: (s) => [{ label: 'Tablones', have: s.obras.includes('escalera') ? 6 : n(s, 'tablon'), n: 6, icon: 'tablon' }] },
  { id: 'escalera', ch: 1, goal: 'Repara la escalera', how: 'Acércate a la escalera hundida y pulsa E.', say: ['Con eso basta. Vamos: es un paseo por el bosque, siempre a poniente.'], at: [OBRA.escalera.x, OBRA.escalera.z + 0.4], need: obra('escalera') },
  { id: 'plaza', ch: 1, goal: 'Levanta la plaza', how: 'Ve al centro de la terraza con los materiales y pulsa E.', say: ['Mira cuánto sitio. Aquí cabe una aldea entera.', 'Toda aldea empieza igual: un suelo firme y un fuego en medio, que se vea de lejos.'], at: [P.camp.x, P.camp.z + 1.6], need: obra('plaza') },
  { id: 'cazar', ch: 1, goal: 'Consigue carne', how: 'Con la lanza, acércate andando, sin correr, y pulsa E.', say: ['Han visto el humo entre los árboles. Ya viene gente. Habrá que darles de cenar.', 'En la mesa de trabajo puedes hacer una lanza. Los conejos se asustan si corres.'], duo: ['Han visto el humo entre los árboles. Ya viene gente. Habrá que darles de cenar.', 'Haced una lanza en la mesa. Que uno los espante hacia el otro: es como mejor se caza.'], need: (s) => [{ label: 'Lanza', have: n(s, 'lanza'), n: 1, icon: 'lanza' }, { label: 'Carne', have: n(s, 'carne'), n: 1, icon: 'carne' }] },
  { id: 'cocinar', ch: 1, goal: 'Asa la carne y come', how: 'Junto a la hoguera pulsa E y asa la carne. Luego cómetela desde la mochila.', say: ['Cruda no, por favor. Al fuego.'], at: 'hoguera' },
  { id: 'lavar', ch: 1, goal: 'Lávate en el estanque', how: 'Está a poniente de la plaza. En la orilla, pulsa E.', say: ['Oye… hueles a jabalí, y ni siquiera has visto uno. En el estanque te lavas.', 'Va en serio: si hueles fuerte, los animales te notan desde lejos.'], at: [24, 47.5] },
  { id: 'solar', ch: 2, goal: 'Busca un sitio para tu casa', how: 'Sube la escalera del fondo de la plaza. Hay cuatro estacas y una cuerda.', say: ['Ahora te toca a ti tener casa. Hay un sitio que… bueno, ven. Es mejor que lo veas.'], at: S },
  { id: 'casa', ch: 2, goal: 'Construye la casa', how: 'Pulsa B, pestaña Casa. Dentro de la cuerda, como tú quieras.', say: ['Estas estacas las clavaron ellas. Nunca llegaron a poner la primera pared.', 'Hazla a tu manera. Yo creo que les gustaría.'], at: S, need: (s) => HOUSE_NEEDS.map((q) => ({ label: q.label, have: s.b.count(q.k, true), n: q.n, icon: q.k[0] })) },
  { id: 'hogar', ch: 2, goal: 'Haz que parezca un hogar', how: 'Pulsa B, pestaña Muebles. Con C cambias el color.', say: ['Ya hay tejado. Pero una casa vacía es solo una caja grande.', 'Una cama, una mesa, dos sillas. Siempre dos, por si viene alguien.'], duo: ['Ya hay tejado. Pero una casa vacía es solo una caja grande.', 'Una cama, una mesa y dos sillas. Mira por dónde, aquí sí que hacen falta las dos.'], at: S, need: (s) => HOME_NEEDS.map((q) => ({ label: q.label, have: s.b.count(q.k, true), n: q.n, icon: q.k[0] })) },
  { id: 'caja', ch: 3, goal: 'Encuentra la caja de tu abuela', how: 'Está entre las raíces del árbol grande, a poniente. Sigue la marca.', say: ['Tu abuela enterró una caja antes de irse. Nunca se lo dije a nadie.', 'Creo que ahora te toca abrirla a ti. Sígueme.'], at: [10.7, 51] },
  { id: 'cuadro', ch: 3, goal: 'Pon el dibujo en tu casa', how: 'Pulsa B, pestaña Muebles, y elige el dibujo.', say: ['Una casa, dos amigas y una luz enorme. Era el plan.', 'Llévalo a casa. Que alguien lo cumpla, aunque sea tarde.'], at: S, need: (s) => [{ label: 'Dibujo colocado', have: s.b.count('cuadro', true), n: 1, icon: 'cuadro' }] },
  { id: 'bosque', ch: 4, goal: 'Busca el campamento de Candela', how: 'Vuelve al bosque, hacia el este.', say: ['La luz grande del dibujo es un faro. Pero le falta la lente, y nadie de aquí sabe de dónde sacarla.', 'Vera entró en el bosque a buscar ayuda y se perdió. Alguien tiene que haberla visto. Hay cazadores al este.'], at: [103.6, 73.4] },
  { id: 'restos', ch: 4, goal: 'Busca el refugio de Vera', how: 'Muy al este, en lo más alto. Sigue el camino de losas viejas.', say: ['Candela dice que hay una tienda vieja muy al este, en la colina más alta.', 'Es un viaje de verdad. Hay un camino antiguo, con montones de piedras que lo marcan. Con un caballo irías mucho mejor: en el prado grande hay varios.'], duo: ['Candela dice que hay una tienda vieja muy al este, en la colina más alta.', 'Es un viaje de verdad. Hay un camino antiguo, marcado con montones de piedras. Con un caballo vais los dos: uno lleva las riendas y el otro se agarra.'], at: [P.restos.x, P.restos.z + 1.8] },
  { id: 'cueva', ch: 4, goal: 'Entra en la cueva de Vera', how: 'Está cerca del refugio. Enciende el farol con F y busca el cofre del fondo.', say: ['Mira la última página: «Lo importante, en la cueva. Donde no llegue la nieve». Es aquí al lado.', 'Dentro no entra ni un rayo de luz. Lleva el farol encendido. Y fíjate en las paredes, que a veces brillan.'], duo: ['Mirad la última página: «Lo importante, en la cueva. Donde no llegue la nieve». Es aquí al lado.', 'Dentro no entra ni un rayo de luz. Farol encendido y no os separéis mucho.'], at: [P.cueva.x, P.cueva.z + 2] },
  { id: 'pasarela', ch: 4, goal: 'Arregla el puente colgante', how: 'Muy al sur, donde se acaba el bosque. Lleva los materiales y pulsa E.', say: ['Cuero y tela para un abrigo. Se estaba preparando.', 'Subió a la Cumbre Blanca a buscar cristal. Quería hacer el faro ella sola.', 'Se pasa por un puente colgante, muy al sur. O se pasaba, vaya.'], at: [57.9, 193 + DZ], need: obra('pasarela') },
  { id: 'abrigo', ch: 4, goal: 'Hazte un abrigo de piel', how: 'El cuero sale de conejos y jabalíes. Se cose en una mesa de trabajo.', say: ['¡Aguanta! Pero allí nieva todo el año. Sin abrigo no das ni tres pasos.'], duo: ['¡Aguanta! Pero allí nieva todo el año. Un abrigo para cada uno, que os conozco.'], need: (s) => [{ label: 'Abrigo', have: n(s, 'abrigo'), n: 1, icon: 'abrigo' }] },
  { id: 'cumbre', ch: 4, goal: 'Cruza a la Cumbre Blanca', how: 'Al otro lado del puente colgante. Con el abrigo puesto.', say: ['Ahora sí. Abróchate, que yo me meto en tu bolsillo.'], at: [45, 193 + DZ] },
  { id: 'cristal', ch: 4, goal: 'Pica tres cristales', how: 'En lo alto de la cumbre, con el pico.', say: ['Qué silencio. Los cristales están arriba del todo, donde da el sol.'], at: 'cristal', need: (s) => [{ label: 'Cristal', have: n(s, 'cristal'), n: 3, icon: 'cristal' }] },
  { id: 'faro', ch: 5, goal: 'Construye el faro', how: 'En el valle, en lo más alto del este. Lleva los materiales y pulsa E.', say: ['Sesenta años buscando una luz que no estaba encendida.', 'Vamos a casa. Hay que terminar ese faro.'], at: [P.hito.x, P.hito.z + 2], need: obra('faro') },
  { id: 'encender', ch: 5, goal: 'Enciende el faro de noche', how: 'Espera a que oscurezca, o duerme. Luego pulsa E junto al faro.', say: ['Listo. Ahora, a esperar a que se haga de noche.'], duo: ['Listo. Cuando sea de noche, uno sujeta la lente y el otro prende. Entre dos, como estaba pensado.'], at: [P.hito.x, P.hito.z + 2] },
  { id: 'puente', ch: 5, goal: 'Repara el puente de la isla', how: 'Sale del mirador, al norte. Lleva los materiales y pulsa E.', say: ['¿Has visto eso? En la isla. Han contestado.', 'Una luz pequeña… No puede ser. Corre, hay que arreglar ese puente.'], at: by('puente'), need: obra('puente') },
  { id: 'isla', ch: 5, goal: 'Cruza hasta la luz', how: 'Al otro lado del puente.', say: ['Ve tú delante. Yo es que… me he puesto nerviosa.'], duo: ['Id vosotros delante. Yo es que… me he puesto nerviosa.'], at: [P.isla.x + 3, P.isla.z + 1.6] },
  { id: 'libre', ch: 6, goal: 'Haz crecer la aldea', how: 'Cada vecino tiene un encargo. Y construye lo que quieras, donde quieras.', say: [] },
]
export const stepIndex = (id: StepId) => STEPS.findIndex((s) => s.id === id)
/** ¿Se duerme hasta la mañana? La primera noche, siempre. */
export const isLate = (h: number, step: number) => STEPS[step].id === 'encender' ? h < 5.5 || h > 20.5 : h > 17 || h < 5.5 || STEPS[step].id === 'dormir'
export const done = (q: Need[]) => q.every((k) => k.have >= k.n)

/** La nota que tu abuela te metió en la mochila. */
export const LETTER = ['Si lees esto, has llegado. Yo también desperté así: sola, entre los árboles y sin saber dónde.', 'Te he metido un farol en la mochila. Dentro va la chispa de nuestra primera hoguera. Fíate de ella: sabe el camino mejor que yo.', 'De joven quise hacerme ahí una casa con mi mejor amiga.', 'No nos salió. A lo mejor a ti sí.', 'Tu abuela, Vera']

/** El cuaderno de Vera, en su refugio del bosque. */
export const NOTEBOOK = ['Día 3. Me he caído por un barranco. Tengo el brazo roto y no sé volver. La gente de aquí es buena. Me han enseñado a cazar. Se me da fatal.', 'Día 41. Cada noche busco nuestra luz y no la veo. De noche todos los árboles son iguales. Una hoguera es muy poca cosa desde tan lejos. Haría falta un faro.', 'Día 60. En la Cumbre Blanca hay un cristal clarísimo. Con tres trozos se haría una lente que se vería desde cualquier sitio. En cuanto pueda andar, subo. Lo importante lo he dejado en la cueva, donde no llegue la nieve.', 'Nahia: si lees esto, no me esperes despierta. Bueno, sí. Espérame.']

/** La intrahistoria: ecos de Vera y Nahia, sesenta años antes, en el mismo sitio donde estás tú. */
export interface Echo { step: StepId; title: string; pose: 'sentadas' | 'baile' | 'cuerda' | 'orillas' | 'sola' | 'restos' | 'cima'; text: string[] }
export const ECHOES: Echo[] = [
  { step: 'tienda', title: 'El primer fuego', pose: 'sentadas', text: ['Hace sesenta años, en este bosque, dos amigas encendieron su primer fuego.', 'Vera llevaba las cerillas. Nahia, las ideas. Se rieron tanto que se les apagó tres veces.'] },
  { step: 'solar', title: 'La plaza que no fue', pose: 'baile', text: ['«Aquí la plaza», dijo Nahia, y la midió bailando.', 'No tenían ni una piedra puesta. Les daba igual.'] },
  { step: 'casa', title: 'Cuatro estacas', pose: 'cuerda', text: ['Clavaron cuatro estacas y ataron una cuerda. «Una casa para dos.»', 'Era lo único que les dio tiempo a hacer.'] },
  { step: 'caja', title: 'La tormenta', pose: 'orillas', text: ['Una noche, la tormenta partió el puente. Nahia estaba en la isla. Vera, a este lado.', 'Vera entró en el bosque a buscar ayuda. «Vuelvo enseguida», gritó.'] },
  { step: 'bosque', title: 'Los árboles iguales', pose: 'sola', text: ['Se perdió. Durante semanas intentó volver.', 'Pero de noche, sin una luz, todos los árboles son iguales.'] },
  { step: 'cueva', title: 'El Bosque Hondo', pose: 'restos', text: ['Vera pasó aquí el invierno, con un brazo roto y un cuaderno.', '«Querida Nahia: he tardado un poco. No te enfades. He pensado cómo arreglarlo.»'] },
  { step: 'faro', title: 'La cumbre', pose: 'cima', text: ['Subió hasta aquí y buscó la luz de Nahia toda la noche. No vio nada.', 'No sabía que Nahia encendía un farol cada noche. Era demasiado pequeño para verse desde tan lejos.'] },
]

/** Quién vive ya en la aldea, según el paso. */
export const BACK: Record<VecinoId, StepId> = { tila: 'taller', oriol: 'cazar', mina: 'solar', bruno: 'casa', nahia: 'isla', vera: 'libre', candela: 'cazar', ivo: 'cumbre' }
/** Qué dicen: al llegar, a media historia y al final. */
export const CHARLA: Record<VecinoId, [string[], string[], string[]]> = {
  tila: [['Vi humo entre los árboles y pensé: ¿quién está tan loco como para vivir aquí? Y aquí me tienes, con mis semillas.', 'Si me haces bancales, te lleno esto de calabazas. Con una seta y una hoguera sale una sopa buenísima.'], ['Tu plaza ya tiene ruido. Eso es buena señal.'], ['Las dos señoras me han robado una calabaza. He hecho como que no lo veía.']],
  oriol: [['Yo era farolero en la ciudad. Me quedé sin trabajo cuando pusieron la luz eléctrica.', 'Aquí hacen falta farolas. Si traes el material, yo las reparto por toda la aldea.'], ['Algunas noches, desde la isla… nada. Serán imaginaciones mías.'], ['Sesenta años encendiendo un farol cada noche. Eso sí que es oficio.']],
  mina: [['Traigo tres cajas de cosas para vender y ningún sitio donde venderlas.', 'La terraza de ahí abajo sería un mercado precioso. ¿Me ayudas?'], ['Todo el mundo pregunta por tu casa. Tú haz como que no lo sabes.'], ['Vera regatea. Nahia no. Hacen muy buen equipo.']],
  bruno: [['Soy carpintero. Las paredes van en los bordes de las casillas, y poco más tengo que decirte.', 'Si una pieza no te gusta, quítala con la X. Te devuelve todo el material.'], ['Buen tejado. Mejor que el mío, y no se lo digas a nadie.'], ['Me han pedido una mecedora para dos. Eso no existe. La estoy haciendo.']],
  candela: [['Cazo aquí desde niña. El jabalí avisa antes de correr: si levanta la cabeza, quieto.', 'Arriba, entre los pinos, hay una tienda vieja. Nunca he querido tocarla.'], ['Los caballos de aquí se fían de quien no tiene prisa. Tres bayas y un lazo.', 'La de la tienda vieja se quedó un invierno en mi casa. Mi abuela le enseñó a cazar.'], ['¿Así que volvió? Mi abuela tenía razón: decía que esa era de las que vuelven.']],
  ivo: [['Cierra la puerta, que entra frío. Ah, no, que no hay puerta.', 'Los cristales están arriba. Con el pico salen enteros.'], ['Desde aquí, de noche, no se ve ni una luz. Es bonito. Y un poco triste.'], ['¡Se ve! Tu faro se ve desde aquí. Ahora sé dónde vivís.']],
  nahia: [['Encendía el farol cada noche, por si acaso.', 'Dijo «vuelvo enseguida». Yo la conozco: llega tarde a todo.'], ['¿Ese faro lo has hecho tú?'], ['Sesenta años y lo primero que me dice es que he puesto mal la mesa.', 'Me he pedido la silla de la ventana. Ella dice que era la suya. No pienso moverme.']],
  vera: [[''], [''], ['No sabía si seguiría aquí. No me atrevía ni a preguntártelo.', 'La casa es más bonita que la del dibujo. No se lo digas a Nahia, que el dibujo era suyo.', 'Pensé que venía a pedir perdón. Y resulta que me tenía guardado el sitio.']],
}

/** Encargos: así crece la aldea. */
export interface Favor { id: string; who: VecinoId; from: StepId; text: string; at?: [number, number]; need: (s: State) => Need[]; gift: Stack[]; thanks: string }
const built = (id: ObraId, icon: PieceId | ItemId) => (s: State): Need[] => [{ label: OBRA[id].name, have: s.obras.includes(id) ? 1 : 0, n: 1, icon }]
export const FAVORS: Favor[] = [
  { id: 'bancales', who: 'tila', from: 'taller', text: 'Construye dos bancales', need: (s) => [{ label: 'Bancales', have: s.b.count('bancal'), n: 2, icon: 'bancal' }], gift: [{ id: 'calabaza', n: 3 }, { id: 'seta', n: 3 }], thanks: 'Mira qué tierra. Te he dejado calabazas.' },
  { id: 'farolas', who: 'oriol', from: 'solar', text: 'Pon farolas en toda la aldea', at: by('farolas'), need: built('farolas', 'farol'), gift: [{ id: 'resina', n: 4 }], thanks: 'Esta noche no se cae nadie por las escaleras.' },
  { id: 'mercado', who: 'mina', from: 'solar', text: 'Levanta el mercado', at: by('mercado'), need: built('mercado', 'comedor'), gift: [{ id: 'tela', n: 6 }], thanks: '¡Abierto! Toma, tela de la buena.' },
  { id: 'molino', who: 'bruno', from: 'casa', text: 'Construye el molino del mirador', at: by('molino'), need: built('molino', 'tablon'), gift: [{ id: 'tablon', n: 12 }], thanks: 'Gira a la primera. Te he serrado unos tablones con él.' },
  { id: 'atajo', who: 'mina', from: 'solar', text: 'Abre el atajo de los huertos con el pico', at: by('derrumbe'), need: built('derrumbe', 'pico'), gift: [{ id: 'piedra', n: 6 }], thanks: 'Ya no hay que dar toda la vuelta.' },
  { id: 'tina', who: 'mina', from: 'hogar', text: 'Pon una bañera en tu casa', need: (s) => [{ label: 'Bañera', have: s.b.count('tina'), n: 1, icon: 'tina' }], gift: [{ id: 'flor', n: 4 }, { id: 'tela', n: 2 }], thanks: 'Ahora sí que da gusto ir de visita.' },
  { id: 'cueros', who: 'candela', from: 'restos', text: 'Reúne seis cueros para Candela', need: (s) => [{ label: 'Cuero', have: n(s, 'cuero'), n: 6, icon: 'cuero' }], gift: [{ id: 'cuero', n: 2 }, { id: 'baya', n: 6 }], thanks: 'Quédatelos. Solo quería saber si eras capaz.' },
  { id: 'fuego', who: 'ivo', from: 'cristal', text: 'Haz una hoguera en la Cumbre Blanca', at: [28, 194 + DZ], need: (s) => [{ label: 'Hoguera en la cumbre', have: [...s.b.all.values()].filter((b) => b.k === 'hoguera' && b.x > 0 && b.x < 60 && b.z > 500).length, n: 1, icon: 'hoguera' }], gift: [{ id: 'cristal', n: 3 }], thanks: 'Treinta años con frío y resulta que era así de fácil.' },
  { id: 'macetas', who: 'nahia', from: 'libre', text: 'Alegra la aldea con cuatro macetas', need: (s) => [{ label: 'Macetas', have: s.b.count('maceta'), n: 4, icon: 'maceta' }], gift: [{ id: 'tela', n: 6 }, { id: 'resina', n: 6 }], thanks: 'En la isla solo tenía piedras. Me las sé de memoria.' },
]

/** Planos de cine: adónde mira la cámara, con qué zoom y a qué hora. */
export interface Shot { at: [number, number, number]; to: [number, number, number]; z0: number; z1: number; hour: number; s: number; text: string
  /** Otro plano de la misma escena: corte seco, y la frase y la voz siguen. */
  more?: boolean }
type P3 = [number, number, number]
const H = P.hito, I = P.isla, H0 = P.inicio
/** El prólogo: cinco frases de la abuela contadas en once planos cortos. `wild`: claro del Bosque de Setas de este mundo. */
export const prologue = (wild: [number, number, number]): Shot[] => {
  const [x, y, z] = wild, cut = (at: P3, to: P3, z0: number, z1: number, s: number, hour: number, text = ''): Shot => ({ at, to, z0, z1, hour, s, text, more: !text })
  return [
    cut([x - 16, y + 1.5, z + 6], [x - 1, y + 1.5, z - 1], 21, 14, 2, 22.6, 'Hay un bosque que no sale en ningún mapa.'),
    cut([x + 4, y + 1.2, z + 3], [x + 2, y + 1.2, z + 1], 8.5, 6.5, 1.7, 22.6),
    cut([58, 6.8, 31], [54, 6.7, 28], 17, 10, 1.8, 18.1, 'Allí, mi mejor amiga y yo quisimos levantar una casa.'),
    cut([53, 6.9, 28.8], [53.3, 6.9, 28.6], 5.4, 4.6, 1.5, 18.1),
    cut([55.4, 6.9, 28.9], [55, 6.9, 28.7], 5.2, 6.4, 1.8, 18.1),
    cut([119.4, 3.4, 90], [119.6, 3.4, 90.4], 7, 8.5, 1.2, 23, 'Pero una noche… el bosque nos separó.'),
    cut([119.4, 3.4, 91], [120, 3.4, 92.8], 5.2, 5.8, 1.1, 23),
    cut([119.5, 3.6, 91], [120.5, 3.6, 92], 13, 19, 1.7, 23),
    cut([150, 3.2, 97], [147, 3.2, 98], 19, 12, 2, 18.7, 'Volví sola. Y nunca se lo conté a nadie.'),
    cut([146.6, 3.4, 98], [148.4, 3.4, 98], 5.4, 5, 2.2, 18.7),
    cut([H0.x + 5, 4, H0.z - 3], [H0.x, 3.5, H0.z], 17, 7.5, 2.7, 16.5, 'Ahora te toca a ti.'),
  ]
}
/** Al encender el faro, alguien responde desde la isla. */
export const ANSWER: Shot[] = [
  { at: [H.x, 11.5, H.z], to: [H.x, 12.5, H.z], z0: 15, z1: 21, hour: 21.6, s: 6.5, text: '' },
  { at: [22, 9, 18], to: [I.x + 2, 9, I.z + 2], z0: 24, z1: 13, hour: 21.6, s: 8.5, text: 'Y al otro lado del puente roto, una luz pequeña contestó.' },
]
export const FINAL: Shot[] = [
  { at: [I.x + 2, 8.6, I.z + 2], to: [I.x + 2, 8.6, I.z + 1.6], z0: 9, z1: 7, hour: 21.4, s: 8.5, text: '«Encendía el farol cada noche», dijo Nahia. «Por si acaso.»' },
  { at: [72, 3.4, 61], to: [64, 3.2, 61], z0: 15, z1: 12, hour: 21.8, s: 9, text: 'Y esa noche, por fin, alguien encontró el camino entre los árboles.' },
  { at: [58.6, 3, 61.6], to: [58.2, 3, 61.6], z0: 8.5, z1: 6.5, hour: 21.8, s: 8.5, text: '«Has tardado», dijo Nahia.   «Ya estoy aquí», dijo Vera.' },
  { at: [54, 7.2, 26], to: [54, 7.2, 25.5], z0: 16, z1: 10, hour: 22.4, s: 9, text: 'En la casa había dos sillas. Siempre dos, por si venía alguien.' },
]
