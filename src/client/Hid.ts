/** Lee el mando directamente, sin pasar por el sistema de mandos del navegador. Hace falta que la persona lo elija una vez. */
interface Item { isArray?: boolean; isConstant?: boolean; isRange?: boolean; usages?: number[]; usageMinimum?: number; usageMaximum?: number; reportSize?: number; reportCount?: number; logicalMinimum?: number; logicalMaximum?: number }
interface Report { reportId?: number; items?: Item[] }
interface Coll { usagePage?: number; usage?: number; inputReports?: Report[]; children?: Coll[] }
interface Dev extends EventTarget { opened: boolean; productName: string; vendorId: number; productId: number; collections: Coll[]; open(): Promise<void> }
interface Hid extends EventTarget { getDevices(): Promise<Dev[]>; requestDevice(o: { filters: { usagePage?: number; usage?: number }[] }): Promise<Dev[]> }
const hid = () => (navigator as unknown as { hid?: Hid }).hid
const PADS = [{ usagePage: 1, usage: 5 }, { usagePage: 1, usage: 4 }]
interface Field { bit: number; size: number; use: number; min: number; max: number }

/** Número de `size` bits a partir del bit `bit`. */
export function bits(d: DataView, bit: number, size: number) { let v = 0; for (let i = 0; i < size; i++) { const b = bit + i; if (b >> 3 >= d.byteLength) break; v += ((d.getUint8(b >> 3) >> (b & 7)) & 1) * 2 ** i } return v }

export class Direct {
  /** El mando leído a mano, con la misma forma que los del navegador y en su orden de fábrica. */
  pad: Gamepad | null = null
  get able() { return !!hid() }
  constructor() {
    const h = hid(); if (!h) return
    h.getDevices().then((L) => this.pick(L)).catch(() => {}); h.addEventListener('connect', () => { h.getDevices().then((L) => this.pick(L)).catch(() => {}) }); h.addEventListener('disconnect', (e) => { if (this.dev === (e as Event & { device?: Dev }).device) { this.dev = null; this.pad = null } })
  }
  private dev: Dev | null = null
  /** Abre la lista del navegador. Dice cómo ha ido, en palabras que ayuden. */
  async ask(): Promise<string> {
    const h = hid(); if (!h) return 'Este navegador no permite leer el mando directamente. Prueba con Chrome o Edge.'
    try { const L = await h.requestDevice({ filters: PADS }); if (!L.length) return 'No has elegido ningún mando. Si la lista estaba vacía, es que Windows no lo está viendo: revisa el interruptor del mando y el cable.'; return (await this.pick(L)) ? 'Conectado. Pulsa algo para probarlo.' : 'Lo veo, pero no me deja abrirlo. Cierra Steam y DS4Windows, y vuelve a intentarlo.' } catch (e) { return `No se ha podido conectar: ${(e as Error).message}` }
  }
  private async pick(L: Dev[]): Promise<boolean> { for (const d of L) if (await this.use(d)) return true; return false }
  private async use(d: Dev): Promise<boolean> {
    // La propia ficha del mando dice dónde va cada botón y cada palanca. Algunas ponen 255 con un signo de más, o repiten ejes: vale el primero
    const F = new Map<number, Field[]>(), walk = (c: Coll) => { for (const r of c.inputReports ?? []) { let bit = 0; const L: Field[] = F.get(r.reportId ?? 0) ?? []; if (L.length) continue
      for (const i of r.items ?? []) { const n = i.reportCount ?? 0, size = i.reportSize ?? 0; if (!i.isConstant && !i.isArray) for (let k = 0; k < n; k++) { const lo = i.logicalMinimum ?? 0, hi = i.logicalMaximum ?? 1, use = i.isRange ? (i.usageMinimum ?? 0) + k : i.usages?.[Math.min(k, i.usages.length - 1)] ?? 0; if (use >>> 16 === 1 && L.some((f) => f.use === use)) continue; L.push({ bit: bit + k * size, size, use, min: hi > lo ? lo : 0, max: hi > lo ? hi : 2 ** size - 1 }) } bit += n * size }
      F.set(r.reportId ?? 0, L) } c.children?.forEach(walk) }
    d.collections.forEach(walk); const good = [...F].filter(([, L]) => L.some((f) => f.use >>> 16 === 9) && L.some((f) => f.use === 0x10030)); if (!good.length) return false
    try { if (!d.opened) await d.open() } catch { return false }
    const pad = { id: `${d.productName || 'Mando'} (directo ${d.vendorId.toString(16)}:${d.productId.toString(16)})`, index: 99, connected: true, mapping: '' as GamepadMappingType, timestamp: 0, axes: [0, 0, 0, -1, -1, 0, 0, 0, 0, 3.29], buttons: Array.from({ length: 18 }, () => ({ pressed: false, touched: false, value: 0 })) }
    const map = new Map(good); d.addEventListener('inputreport', (ev) => {
      const e = ev as Event & { reportId: number; data: DataView }, L = map.get(e.reportId); if (!L) return; pad.timestamp = performance.now()
      for (const f of L) { if (f.bit + f.size > e.data.byteLength * 8) continue; let v = bits(e.data, f.bit, f.size); if (f.min < 0 && v >= 2 ** (f.size - 1)) v -= 2 ** f.size; const page = f.use >>> 16, u = f.use & 0xffff
        if (page === 9 && u >= 1 && u <= 18) { const b = pad.buttons[u - 1]; b.pressed = b.touched = v > 0; b.value = v ? 1 : 0 }
        else if (page === 1 && u >= 0x30 && u <= 0x35) pad.axes[u - 0x30] = ((v - f.min) / Math.max(1, f.max - f.min)) * 2 - 1
        else if (page === 1 && u === 0x39) pad.axes[9] = v < f.min || v > f.max ? 3.29 : ((v - f.min) / Math.max(1, f.max - f.min)) * 2 - 1 }
    })
    this.dev = d; this.pad = pad as unknown as Gamepad; return true
  }
}
