import { get } from './store'

/** Teclado, ratón y táctil reducidos a intenciones. */
export class Input {
  keys = new Set<string>()
  move = { x: 0, y: 0 }
  look = { x: 0, y: 0 }
  zoom = 0
  jump = false
  /** Ratón sobre el mundo, en -1..1. Vale solo mientras se use. */
  mouse = { x: 0, y: 0, on: false, down: false }
  onClick: () => void = () => {}
  onRight: () => void = () => {}
  onKey: (code: string) => void = () => {}
  private drag = false

  constructor(el: HTMLElement) {
    addEventListener('keydown', (e) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement
      if (typing) { if (e.code === 'Escape') this.onKey('Escape'); return }
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && get().screen === 'game') { if (e.code !== 'Space' || !get().panel) e.preventDefault() }
      if (e.repeat) return
      this.keys.add(e.code); if (e.code === 'Space') this.jump = true
      this.onKey(e.code)
    })
    addEventListener('keyup', (e) => this.keys.delete(e.code))
    addEventListener('blur', () => this.keys.clear())
    el.addEventListener('mousedown', (e) => { if (e.button === 0) { this.drag = true;  } })
    addEventListener('mouseup', () => { this.drag = false })
    addEventListener('mousemove', (e) => { if (this.drag) { this.look.x += Math.max(-150, Math.min(150, e.movementX)); this.look.y += Math.max(-150, Math.min(150, e.movementY)) } })
    el.addEventListener('mousemove', (e) => { this.mouse.x = (e.clientX / innerWidth) * 2 - 1; this.mouse.y = 1 - (e.clientY / innerHeight) * 2; this.mouse.on = true })
    el.addEventListener('mousedown', (e) => { if (e.button === 0) { this.mouse.down = true; this.onClick() } })
    addEventListener('mouseup', () => { this.mouse.down = false })
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); this.onRight() })
    el.addEventListener('wheel', (e) => { this.zoom += Math.sign(e.deltaY) }, { passive: true })
  }
  axis() {
    const k = (...c: string[]) => (c.some((x) => this.keys.has(x)) ? 1 : 0)
    return { x: this.move.x + k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), y: this.move.y + k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), run: k('ShiftLeft', 'ShiftRight') > 0 || Math.hypot(this.move.x, this.move.y) > 0.92 }
  }
}
