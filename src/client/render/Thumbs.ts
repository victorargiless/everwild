import * as THREE from 'three'
import type { PieceId } from '../../shared/craft'
import { ITEMS, type ItemId } from '../../shared/items'
import { BACK0, Geo, PITCH, RIGHT0, UP0, v3 } from '../world/geo'
import { doorLeaf, itemGeo, pieceGeo } from '../world/pieces'
import { U } from './paint'
import { Post } from './Post'

const S = 112
/** Fotografía cada objeto y cada pieza con el mismo pincel del juego. Son los dibujos del menú. */
export class Thumbs {
  private post = new Post(); private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 60); private out = new THREE.WebGLRenderTarget(S, S); private cache = new Map<string, string>(); private busy = false
  constructor(private r: THREE.WebGLRenderer, private solid: THREE.Material, private leaf: THREE.Material) {
    this.post.resize(S, S); this.post.u.span.value = 59; (this.post.u as any).bg.value = 0
    const s = new THREE.DirectionalLight(0xfff0d2, Math.PI * 0.95); s.position.set(-0.5, 0.85, 0.42); this.scene.add(s, s.target)
  }
  clear() { this.cache.clear() }
  get(id: ItemId | PieceId, tone = 0): string {
    const key = `${id}${tone}`, old = this.cache.get(key); if (old) return old; if (this.busy) return ''
    this.busy = true; const g = new Geo(), l = new Geo(); if (id in ITEMS) itemGeo(id as ItemId, g, l); else { pieceGeo(id as PieceId, tone, g, l); if (id === 'puerta') { g.m = new THREE.Matrix4().makeTranslation(-0.38, 0, 0); doorLeaf(tone, g); g.m = null } }
    const add: THREE.Mesh[] = [], box = new THREE.Box3(); for (const [q, m] of [[g, this.solid], [l, this.leaf]] as const) if (q.p.length) { const o = new THREE.Mesh(q.build(), m); o.receiveShadow = false; add.push(o); this.scene.add(o) }
    // Encuadre justo: se proyectan los vértices en pantalla
    const c = this.cam; c.rotation.set(-PITCH, Math.PI / 4, 0, 'YXZ'); c.position.copy(BACK0).multiplyScalar(30); c.updateMatrixWorld(); const v = v3(); for (const o of add) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(c.matrixWorldInverse)) }
    const x = (box.min.x + box.max.x) / 2, y = (box.min.y + box.max.y) / 2, h = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, 0.4) * 0.56; c.left = x - h; c.right = x + h; c.top = y + h; c.bottom = y - h; c.updateProjectionMatrix()
    const keep = [U.uNight, U.uAmbUp, U.uAmbL, U.uAmbR, U.uSunCol].map((u) => (typeof u.value === 'number' ? u.value : u.value.clone())), sw = U.uSense.value.w, ww = U.uWake.value.w; U.uNight.value = 0; U.uAmbUp.value.setRGB(0.46, 0.46, 0.54); U.uAmbL.value.setRGB(0.5, 0.42, 0.42); U.uAmbR.value.setRGB(0.42, 0.33, 0.4); U.uSense.value.w = 0; U.uWake.value.w = 0
    const view = [U.uRight, U.uUp, U.uBack].map((u) => u.value.clone()), turn = U.uTurn.value.clone(); U.uRight.value.copy(RIGHT0); U.uUp.value.copy(UP0); U.uBack.value.copy(BACK0); U.uTurn.value.set(1, 0)
    const R = this.r, sh = R.shadowMap.enabled; this.post.u.unit.value = S / (2 * h); R.shadowMap.autoUpdate = false; R.setRenderTarget(this.post.target); R.setClearColor(0, 0); R.clear(); R.render(this.scene, c); this.post.render(R, this.out); R.shadowMap.autoUpdate = true; void sh
    const px = new Uint8Array(S * S * 4); R.readRenderTargetPixels(this.out, 0, 0, S, S, px); R.setRenderTarget(null); [U.uRight, U.uUp, U.uBack].forEach((u, i) => u.value.copy(view[i])); U.uTurn.value.copy(turn)
    U.uNight.value = keep[0] as number; [U.uAmbUp, U.uAmbL, U.uAmbR, U.uSunCol].forEach((u, i) => u.value.copy(keep[i + 1] as THREE.Color)); U.uSense.value.w = sw; U.uWake.value.w = ww
    const cv = document.createElement('canvas'); cv.width = cv.height = S; const im = new ImageData(S, S); for (let j = 0; j < S; j++) im.data.set(px.subarray((S - 1 - j) * S * 4, (S - j) * S * 4), j * S * 4); cv.getContext('2d')!.putImageData(im, 0, 0)
    for (const o of add) { this.scene.remove(o); o.geometry.dispose() } const url = cv.toDataURL(); this.cache.set(key, url); this.busy = false; return url
  }
}
