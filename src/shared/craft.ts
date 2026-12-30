import type { ItemId } from './items'

export type Cost = Partial<Record<ItemId, number>>
export type Station = 'mano' | 'mesa' | 'fuego' | 'cocina'
export interface Recipe { id: ItemId; n: number; cost: Cost; at: Station }
export const RECIPES: Recipe[] = [
  { id: 'hacha', n: 1, cost: { rama: 2, piedra: 2 }, at: 'mano' },
  { id: 'tablon', n: 4, cost: { madera: 1 }, at: 'mesa' },
  { id: 'tela', n: 1, cost: { fibra: 3 }, at: 'mesa' },
  { id: 'pico', n: 1, cost: { madera: 1, piedra: 3 }, at: 'mesa' },
  { id: 'lanza', n: 1, cost: { madera: 1, piedra: 2, fibra: 2 }, at: 'mesa' },
  { id: 'cana', n: 1, cost: { rama: 3, fibra: 3 }, at: 'mesa' },
  { id: 'hachafina', n: 1, cost: { madera: 2, cuero: 2, resina: 2, piedra: 4 }, at: 'mesa' },
  { id: 'picofino', n: 1, cost: { madera: 2, hierro: 4, cuero: 1 }, at: 'mesa' },
  { id: 'lazo', n: 1, cost: { fibra: 6, cuero: 1 }, at: 'mesa' },
  { id: 'abrigo', n: 1, cost: { cuero: 4, tela: 2 }, at: 'mesa' },
  { id: 'regadera', n: 1, cost: { tablon: 2, resina: 1 }, at: 'mesa' },
  { id: 'harina', n: 1, cost: { trigo: 2 }, at: 'mesa' },
  { id: 'carneasada', n: 1, cost: { carne: 1 }, at: 'fuego' },
  { id: 'pescadoasado', n: 1, cost: { pescado: 1 }, at: 'fuego' },
  { id: 'estofado', n: 1, cost: { carne: 2, calabaza: 1, seta: 1 }, at: 'fuego' },
  { id: 'castanasada', n: 1, cost: { castana: 2 }, at: 'fuego' },
  { id: 'pan', n: 1, cost: { trigo: 3 }, at: 'fuego' },
  { id: 'pinones', n: 1, cost: { pina: 2 }, at: 'fuego' },
  { id: 'asado', n: 1, cost: { seta: 2 }, at: 'fuego' },
  { id: 'sopa', n: 1, cost: { calabaza: 1, seta: 1 }, at: 'fuego' },
  { id: 'patataasada', n: 1, cost: { patata: 2 }, at: 'fuego' },
  { id: 'mazorca', n: 1, cost: { maiz: 1 }, at: 'fuego' },
  { id: 'ensalada', n: 1, cost: { tomate: 1, zanahoria: 1 }, at: 'cocina' },
  { id: 'queso', n: 1, cost: { leche: 2 }, at: 'cocina' },
  { id: 'tortilla', n: 1, cost: { huevo: 2, patata: 2 }, at: 'cocina' },
  { id: 'mermelada', n: 2, cost: { fresa: 4 }, at: 'cocina' },
  { id: 'puchero', n: 2, cost: { carne: 1, patata: 2, zanahoria: 2 }, at: 'cocina' },
  { id: 'pizza', n: 2, cost: { harina: 2, tomate: 2, queso: 1 }, at: 'cocina' },
  { id: 'tarta', n: 2, cost: { harina: 2, huevo: 1, leche: 1, fresa: 3 }, at: 'cocina' },
]
export const STATION: Record<Station, string> = { mano: 'A mano', mesa: 'Junto a la mesa de trabajo', fuego: 'Junto a una hoguera', cocina: 'En la cocina' }
/** Piezas que sirven para cada cosa. En la cocina también se asa. */
export const AT: Record<Station, PieceId[]> = { mano: [], mesa: ['mesa'], fuego: ['hoguera', 'chimenea', 'horno', 'cocina'], cocina: ['cocina'] }

export type PieceId = 'huerto' | 'barril' | 'aspersor' | 'espantapajaros' | 'gallinero' | 'cocina' | 'despensa' | 'baul' | 'secadero' | 'peana' | 'farolambar' | 'concha' | 'hoguera' | 'tienda' | 'mesa' | 'suelo' | 'pared' | 'ventana' | 'puerta' | 'tejado' | 'cama' | 'comedor' | 'silla' | 'estante' | 'alfombra' | 'lampara' | 'chimenea' | 'cuadro' | 'maceta' | 'farol' | 'banco' | 'valla' | 'bancal' | 'tina' | 'camino' | 'muro' | 'arco' | 'campana' | 'fuente' | 'estandarte' | 'estatua' | 'farolillos' | 'reloj' | 'globito' | 'antorcha' | 'horno' | 'estanque' | 'colmena' | 'setaluz' | 'muneco'
export type Cat = 'Campamento' | 'Casa' | 'Muebles' | 'Huerto' | 'Cocina' | 'Exterior'
/** celda: ocupa casillas. borde: va entre dos casillas. */
export interface Piece { id: PieceId; name: string; cat: Cat; note: string; cost: Cost; layer: 'suelo' | 'borde' | 'objeto' | 'techo'; w?: number; d?: number; solid?: number; light?: number; tones?: number }
export const PIECES: Piece[] = [
  { id: 'huerto', name: 'Tierra de huerto', cat: 'Huerto', note: 'Planta semillas y riégalas cada día. Pon varias juntas: se pisa sin estropear nada.', cost: { rama: 1, fibra: 1 }, layer: 'objeto' },
  { id: 'barril', name: 'Barril de agua', cat: 'Huerto', note: 'Para llenar la regadera sin ir hasta la orilla.', cost: { tablon: 4, resina: 1 }, layer: 'objeto', solid: 1 },
  { id: 'espantapajaros', name: 'Espantapájaros', cat: 'Huerto', note: 'Cada casilla a menos de seis pasos da una pieza más.', cost: { rama: 3, fibra: 4, tela: 1 }, layer: 'objeto', solid: 1.6, tones: 4 },
  { id: 'gallinero', name: 'Gallinero', cat: 'Huerto', note: 'Tres huevos al día.', cost: { tablon: 6, fibra: 6 }, layer: 'objeto', w: 2, solid: 1.1, tones: 4 },
  { id: 'aspersor', name: 'Molinillo de riego', cat: 'Huerto', note: 'Riega solo todo lo que tenga a tres casillas. Se acabó la regadera.', cost: { hierro: 4, tablon: 4, resina: 2 }, layer: 'objeto', solid: 1.4 },
  { id: 'cocina', name: 'Cocina de leña', cat: 'Cocina', note: 'Para tortillas, pucheros, pizza y tarta. También asa.', cost: { piedra: 10, tablon: 4, resina: 1 }, layer: 'objeto', w: 2, solid: 1, light: 1, tones: 4 },
  { id: 'despensa', name: 'Despensa', cat: 'Cocina', note: 'Guarda comida. Si está cerca del fuego, se cocina con lo que haya dentro.', cost: { tablon: 6, tela: 1 }, layer: 'objeto', solid: 1.6, tones: 6 },
  { id: 'secadero', name: 'Secadero', cat: 'Cocina', note: 'Cuelga hasta cuatro carnes. En un día son cecina, perfecta para viajar.', cost: { rama: 6, fibra: 3 }, layer: 'objeto', w: 2, solid: 1.4 },
  { id: 'baul', name: 'Baúl', cat: 'Muebles', note: 'Guarda materiales y herramientas. Lo comparten todos los del mundo.', cost: { tablon: 6, resina: 1 }, layer: 'objeto', solid: 0.7, tones: 6 },
  { id: 'hoguera', name: 'Hoguera', cat: 'Campamento', note: 'Da luz, calor y sirve para cocinar.', cost: { piedra: 4, rama: 3 }, layer: 'objeto', solid: 0.45, light: 1 },
  { id: 'tienda', name: 'Tienda', cat: 'Campamento', note: 'Para dormir hasta que amanezca.', cost: { rama: 4, fibra: 4 }, layer: 'objeto', w: 2, d: 2, solid: 1.1, tones: 4 },
  { id: 'mesa', name: 'Mesa de trabajo', cat: 'Campamento', note: 'Aquí se hacen tablones, tela y el pico.', cost: { madera: 3, piedra: 2 }, layer: 'objeto', w: 2, solid: 0.9 },
  { id: 'suelo', name: 'Suelo', cat: 'Casa', note: 'La base de cualquier casa.', cost: { tablon: 1 }, layer: 'suelo', tones: 4 },
  { id: 'pared', name: 'Pared', cat: 'Casa', note: 'Va en el borde de la casilla.', cost: { tablon: 2 }, layer: 'borde', solid: 2.2, tones: 6 },
  { id: 'ventana', name: 'Ventana', cat: 'Casa', note: 'De noche se ve encendida.', cost: { tablon: 2, resina: 1 }, layer: 'borde', solid: 2.2, tones: 6 },
  { id: 'puerta', name: 'Puerta', cat: 'Casa', note: 'Se abre sola al acercarse.', cost: { tablon: 3 }, layer: 'borde', tones: 6 },
  { id: 'tejado', name: 'Tejado', cat: 'Casa', note: 'Con la casa cerrada la cubre entera, y al acabar se levanta el tejado.', cost: { tablon: 1, fibra: 1 }, layer: 'techo', tones: 4 },
  { id: 'cama', name: 'Cama', cat: 'Muebles', note: 'Para dormir bajo techo.', cost: { tablon: 3, tela: 2 }, layer: 'objeto', d: 2, solid: 0.5, tones: 6 },
  { id: 'comedor', name: 'Mesa', cat: 'Muebles', note: 'Con mantel y dos tazas.', cost: { tablon: 2 }, layer: 'objeto', solid: 0.7, tones: 6 },
  { id: 'silla', name: 'Silla', cat: 'Muebles', note: 'Que haya una por persona.', cost: { tablon: 1 }, layer: 'objeto', solid: 0.5, tones: 6 },
  { id: 'estante', name: 'Estantería', cat: 'Muebles', note: 'Tarros, libros y polvo.', cost: { tablon: 2 }, layer: 'objeto', solid: 1.6, tones: 6 },
  { id: 'alfombra', name: 'Alfombra', cat: 'Muebles', note: 'Se puede pisar.', cost: { tela: 2 }, layer: 'suelo', w: 2, d: 2, tones: 6 },
  { id: 'lampara', name: 'Lámpara', cat: 'Muebles', note: 'Luz de interior.', cost: { resina: 1, rama: 1 }, layer: 'objeto', solid: 0.5, light: 1, tones: 6 },
  { id: 'chimenea', name: 'Chimenea', cat: 'Muebles', note: 'Calienta la casa. También cocina.', cost: { piedra: 8 }, layer: 'objeto', solid: 2, light: 1 },
  { id: 'cuadro', name: 'El dibujo', cat: 'Muebles', note: 'Una casa, dos amigas y una luz enorme.', cost: { dibujo: 1, tablon: 1 }, layer: 'objeto', solid: 0.8 },
  { id: 'maceta', name: 'Maceta', cat: 'Exterior', note: 'Con flores de la terraza.', cost: { piedra: 1, flor: 1 }, layer: 'objeto', solid: 0.6, tones: 6 },
  { id: 'farol', name: 'Farol', cat: 'Exterior', note: 'Se enciende solo cada noche.', cost: { madera: 1, resina: 1 }, layer: 'objeto', solid: 1.8, light: 1 },
  { id: 'antorcha', name: 'Brasero de hierro', cat: 'Exterior', note: 'Mucha luz. Va bien para marcar cuevas.', cost: { hierro: 3, resina: 2 }, layer: 'objeto', solid: 1.2, light: 1 },
  { id: 'horno', name: 'Horno de barro', cat: 'Cocina', note: 'Cocina y da calor. El barro sale del Cañón Rojo.', cost: { arcilla: 6, piedra: 4 }, layer: 'objeto', solid: 1.3, light: 1 },
  { id: 'setaluz', name: 'Lámpara de setas', cat: 'Muebles', note: 'Luz suave que no se apaga nunca. Con esporas del Bosque de Setas.', cost: { espora: 3, piedra: 1 }, layer: 'objeto', solid: 0.8, light: 1 },
  { id: 'colmena', name: 'Colmena', cat: 'Huerto', note: 'Da miel cada dos días. La primera sale de Las Praderas.', cost: { tablon: 3, miel: 2 }, layer: 'objeto', solid: 1 },
  { id: 'estanque', name: 'Estanque de lirios', cat: 'Exterior', note: 'Para lavarse, o para mirar. Los lirios son de Los Mil Lagos.', cost: { piedra: 8, lirio: 3 }, layer: 'objeto', w: 2, d: 2, solid: 0.4 },
  { id: 'muneco', name: 'Muñeco de nieve', cat: 'Exterior', note: 'Con flores de las Tierras Blancas no se derrite.', cost: { flornieve: 3, rama: 2 }, layer: 'objeto', solid: 1.2 },
  { id: 'peana', name: 'Fósil en su peana', cat: 'Muebles', note: 'Como en un museo, pero en casa. El fósil sale del Cañón Rojo.', cost: { fosil: 1, piedra: 3 }, layer: 'objeto', solid: 0.9 },
  { id: 'farolambar', name: 'Farol de ámbar', cat: 'Exterior', note: 'Luz de miel. Con ámbar del Bosque de las Castañas.', cost: { ambar: 2, rama: 3 }, layer: 'objeto', solid: 1.5, light: 1 },
  { id: 'concha', name: 'Concha con perla', cat: 'Exterior', note: 'Brilla de noche. La perla es de Los Mil Lagos.', cost: { perla: 1, piedra: 5 }, layer: 'objeto', solid: 0.7, light: 1 },
  { id: 'banco', name: 'Banco', cat: 'Exterior', note: 'Para mirar las nubes.', cost: { tablon: 2 }, layer: 'objeto', w: 2, solid: 0.45, tones: 4 },
  { id: 'valla', name: 'Valla', cat: 'Exterior', note: 'Va en el borde de la casilla.', cost: { rama: 1 }, layer: 'borde', solid: 0.8, tones: 4 },
  { id: 'bancal', name: 'Bancal', cat: 'Huerto', note: 'Da calabazas cada dos días, sin regar.', cost: { tablon: 2, fibra: 1 }, layer: 'objeto', w: 2, solid: 0.35 },
  { id: 'tina', name: 'Bañera', cat: 'Muebles', note: 'Para lavarte sin ir hasta el agua.', cost: { tablon: 6, piedra: 4, resina: 1 }, layer: 'objeto', w: 2, solid: 0.6 },
  { id: 'camino', name: 'Camino', cat: 'Exterior', note: 'Losas para marcar por dónde se va.', cost: { piedra: 1 }, layer: 'suelo', tones: 4 },
  { id: 'muro', name: 'Muro de piedra', cat: 'Casa', note: 'Más caro que la madera. Y más bonito.', cost: { piedra: 3 }, layer: 'borde', solid: 2.2, tones: 4 },
  { id: 'arco', name: 'Arco de flores', cat: 'Exterior', note: 'Se pasa por debajo.', cost: { tablon: 3, flor: 4 }, layer: 'borde' },
  { id: 'campana', name: 'Campana', cat: 'Exterior', note: 'Pulsa E y la oye toda la aldea.', cost: { madera: 2, cristal: 1, piedra: 2 }, layer: 'objeto', solid: 1.8 },
  { id: 'fuente', name: 'Fuente', cat: 'Exterior', note: 'También sirve para lavarse.', cost: { piedra: 16, cristal: 1 }, layer: 'objeto', w: 2, d: 2, solid: 0.9 },
  { id: 'estandarte', name: 'Estandarte', cat: 'Exterior', note: 'Con el color de tu aldea.', cost: { madera: 1, tela: 3 }, layer: 'objeto', solid: 1.8, tones: 6 },
  { id: 'estatua', name: 'Estatua de cabra', cat: 'Exterior', note: 'La alcaldesa oficiosa.', cost: { piedra: 24 }, layer: 'objeto', solid: 1.6 },
  { id: 'farolillos', name: 'Farolillos', cat: 'Exterior', note: 'Van en el borde. Cuelga varios seguidos.', cost: { rama: 2, resina: 2, tela: 1 }, layer: 'borde', light: 1, tones: 4 },
  { id: 'reloj', name: 'Reloj de sol', cat: 'Exterior', note: 'Pulsa E y te dice la hora.', cost: { piedra: 12, cristal: 1 }, layer: 'objeto', solid: 0.9 },
  { id: 'globito', name: 'Globo de adorno', cat: 'Exterior', note: 'De tela, y no va a ninguna parte.', cost: { tela: 8, cuero: 2, fibra: 4 }, layer: 'objeto', solid: 1, tones: 4 },
]
export const PIECE = Object.fromEntries(PIECES.map((p) => [p.id, p])) as Record<PieceId, Piece>
export const CATS: Cat[] = ['Campamento', 'Casa', 'Muebles', 'Huerto', 'Cocina', 'Exterior']

/** Arreglos del mundo: abren caminos o ponen en marcha algo. */
export type ObraId = 'escalera' | 'plaza' | 'mercado' | 'farolas' | 'molino' | 'derrumbe' | 'puente' | 'faro' | 'pasarela'
export interface Obra { id: ObraId; name: string; verb: string; x: number; z: number; r: number; cost: Cost; tool?: ItemId; block?: [number, number, number, number]; done: string; from: string }
export const OBRAS: Obra[] = [
  { id: 'escalera', name: 'Escalera', verb: 'Reparar la escalera', x: 42, z: 53.6, r: 2.4, cost: { tablon: 6 }, block: [40, 50, 44, 53], done: 'La escalera aguanta. Hay camino hacia arriba.', from: 'escalera' },
  { id: 'plaza', name: 'Plaza', verb: 'Levantar la plaza', x: 42, z: 40.5, r: 2.6, cost: { piedra: 8, rama: 2 }, done: 'La plaza está lista y el brasero arde.', from: 'plaza' },
  { id: 'mercado', name: 'Mercado', verb: 'Levantar el mercado', x: 63.5, z: 43, r: 2.6, cost: { tablon: 8, tela: 3 }, done: 'Hay mercado. Ya huele a pan.', from: 'solar' },
  { id: 'farolas', name: 'Farolas', verb: 'Poner las farolas', x: 47.4, z: 42.6, r: 1.9, cost: { madera: 3, resina: 4 }, done: 'Veinte farolas por toda la aldea. Se encienden solas.', from: 'solar' },
  { id: 'molino', name: 'Molino', verb: 'Construir el molino', x: 40, z: 15.8, r: 2, cost: { tablon: 12, piedra: 8, tela: 3 }, done: 'El molino gira. Se ve desde todas partes.', from: 'casa' },
  { id: 'derrumbe', name: 'Atajo', verb: 'Despejar el derrumbe', x: 61.5, z: 53.6, r: 2.3, cost: {}, tool: 'pico', block: [60, 52, 63, 53], done: 'Atajo abierto. Entre los cascotes había piedra buena.', from: 'taller' },
  { id: 'puente', name: 'Puente', verb: 'Reparar el puente', x: 24.6, z: 16, r: 2.2, cost: { tablon: 8, fibra: 4 }, block: [18, 15, 22, 17], done: 'El puente vuelve a llegar a la isla.', from: 'puente' },
  { id: 'faro', name: 'Faro', verb: 'Construir el faro', x: 74, z: 11.5, r: 2.6, cost: { tablon: 8, piedra: 10, resina: 4, cristal: 3 }, done: 'El faro está listo. Solo falta que se haga de noche.', from: 'faro' },
  { id: 'pasarela', name: 'Puente colgante', verb: 'Arreglar el puente colgante', x: 57.4, z: 833, r: 2.2, cost: { tablon: 10, fibra: 6, cuero: 2 }, block: [52, 832, 56, 834], done: 'El puente colgante se mueve un poco. Aguanta mucho.', from: 'pasarela' },
]
export const OBRA = Object.fromEntries(OBRAS.map((o) => [o.id, o])) as Record<ObraId, Obra>
export const costOf = (c: Cost) => Object.entries(c) as [ItemId, number][]
