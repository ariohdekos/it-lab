import * as T from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import './part-drag.css'

export type DragPart = { id: string; object: T.Object3D; destination: T.Vector3; axis?: T.Vector3 }
type Held = { part: DragPart; pointer: number; start: T.Vector2; pivot: T.Group; clone: T.Object3D; center: T.Vector3; goal: T.Vector3; plane: T.Plane; offset: T.Vector3; moved: boolean }

// Dragging follows a camera-facing plane; the outlined socket defines depth.
// Release requires proximity, the keyed orientation and the lesson order.
export class PartDrag {
  held: Held | null = null
  selected: string | null = null
  turns = 0
  private ray = new T.Raycaster()
  private pointer = new T.Vector2()
  private box = new T.Box3Helper(new T.Box3(), '#bd8852')
  private panel = document.createElement('div')
  private status = document.createElement('span')
  private rotate = document.createElement('button')
  private cancel = document.createElement('button')
  private message = 'Перетягни деталь до її місця. R — повернути, Esc — скасувати.'
  constructor(host: HTMLElement, private canvas: HTMLCanvasElement, private scene: T.Scene, private camera: T.PerspectiveCamera, private controls: OrbitControls, private parts: () => DragPart[], private accept: (id: string) => boolean, private reject: (text: string) => void) {
    this.box.visible = false
    const material = this.box.material as T.LineBasicMaterial
    material.depthTest = false; material.transparent = true; material.opacity = .85
    this.box.renderOrder = 100
    scene.add(this.box)
    this.panel.className = 'part-drag-tools'
    this.status.setAttribute('role', 'status')
    this.status.textContent = this.message
    this.rotate.type = this.cancel.type = 'button'
    this.rotate.textContent = 'Повернути 90° · R'
    this.rotate.setAttribute('aria-label', 'Повернути вибрану деталь на 90 градусів')
    this.cancel.textContent = 'Скасувати'
    this.rotate.onclick = () => this.turn()
    this.cancel.onclick = () => this.abort()
    this.panel.append(this.status, this.rotate, this.cancel); (host.parentElement ?? host).append(this.panel)
    canvas.style.touchAction = 'none'
    canvas.addEventListener('pointerdown', this.down, true)
    canvas.addEventListener('pointermove', this.move, true)
    canvas.addEventListener('pointerup', this.up, true)
    canvas.addEventListener('pointercancel', this.abort)
    canvas.addEventListener('lostpointercapture', this.lost)
    window.addEventListener('keydown', this.key)
  }
  private cast(x: number, y: number) {
    const r = this.canvas.getBoundingClientRect()
    this.pointer.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1)
    this.ray.setFromCamera(this.pointer, this.camera)
  }
  private project(v: T.Vector3) {
    const p = v.clone().project(this.camera), r = this.canvas.getBoundingClientRect()
    return { x: r.left + (p.x + 1) * r.width / 2, y: r.top + (1 - p.y) * r.height / 2 }
  }
  private say(text: string) { this.message = text; this.status.textContent = text }
  private down = (e: PointerEvent) => {
    if (this.held || !e.isPrimary || e.button !== 0) return
    this.scene.updateMatrixWorld(true); this.cast(e.clientX, e.clientY)
    const parts = this.parts().filter(p => p.object.visible)
    const hits = parts.flatMap(part => this.ray.intersectObject(part.object, true).map(hit => ({ part, distance: hit.distance }))).sort((a, b) => a.distance - b.distance)
    // A small pick tolerance makes thin edge-on boards usable by finger without
    // extending the snap radius or accepting a release outside the socket.
    if (!hits.length) search: for (const radius of [2, 4, 6]) for (const [dx, dy] of [[-radius, 0], [radius, 0], [0, -radius], [0, radius], [-radius, -radius], [radius, -radius], [-radius, radius], [radius, radius]]) {
      this.cast(e.clientX + dx, e.clientY + dy)
      const nearby = parts.flatMap(part => this.ray.intersectObject(part.object, true).map(hit => ({ part, distance: hit.distance }))).sort((a, b) => a.distance - b.distance)
      if (nearby.length) { hits.push(nearby[0]); break search }
    }
    this.cast(e.clientX, e.clientY)
    const part = hits[0]?.part
    if (!part) return
    e.stopImmediatePropagation(); e.preventDefault()
    if (this.selected !== part.id) this.turns = 0
    this.selected = part.id
    const bounds = new T.Box3().setFromObject(part.object)
    const center = bounds.getCenter(new T.Vector3())
    const goal = center.clone().add(part.destination).sub(part.object.position)
    const plane = new T.Plane().setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(new T.Vector3()), center)
    const point = this.ray.ray.intersectPlane(plane, new T.Vector3())
    if (!point) return
    const pivot = new T.Group(), clone = part.object.clone(true)
    clone.traverse(node => {
      if (!(node instanceof T.Mesh)) return
      const preview = (source: T.Material) => { const material = source.clone(); material.depthTest = false; material.depthWrite = false; return material }
      node.material = Array.isArray(node.material) ? node.material.map(preview) : preview(node.material)
      node.renderOrder = 99
    })
    clone.position.sub(center); pivot.add(clone); pivot.position.copy(center); this.scene.add(pivot)
    part.object.visible = false
    this.held = { part, pointer: e.pointerId, start: new T.Vector2(e.clientX, e.clientY), pivot, clone, center, goal, plane, offset: center.clone().sub(point), moved: false }
    this.box.box.copy(bounds).translate(goal.clone().sub(center)); this.box.visible = true
    this.controls.enabled = false
    this.canvas.setPointerCapture(e.pointerId)
    this.orient(); this.say(`Деталь вибрано · ${this.turns * 90}°. Перетягни до контуру; R або кнопка — поворот.`)
  }
  private orient() { if (this.held) this.held.pivot.quaternion.setFromAxisAngle(this.held.part.axis ?? new T.Vector3(0, 1, 0), this.turns * Math.PI / 2) }
  turn() {
    if (!this.selected) { this.say('Спочатку вибери деталь у 3D.'); return }
    this.turns = (this.turns + 1) % 4; this.orient(); this.say(`Орієнтація: ${this.turns * 90}°. Сумісти ключ із роз’ємом.`)
  }
  private near() {
    if (!this.held) return false
    const a = this.project(this.held.pivot.position), b = this.project(this.held.goal)
    return Math.hypot(a.x - b.x, a.y - b.y) <= 24
  }
  private move = (e: PointerEvent) => {
    const h = this.held
    if (!h || e.pointerId !== h.pointer) return
    e.stopImmediatePropagation(); e.preventDefault()
    h.moved ||= Math.hypot(e.clientX - h.start.x, e.clientY - h.start.y) > 6
    this.cast(e.clientX, e.clientY)
    const point = this.ray.ray.intersectPlane(h.plane, new T.Vector3())
    if (point && h.moved) h.pivot.position.copy(point.add(h.offset))
    ;(this.box.material as T.LineBasicMaterial).color.set(this.near() && this.turns === 0 ? '#54aa70' : '#bd8852')
  }
  private finish() {
    const h = this.held
    if (!h) return
    this.held = null; h.part.object.visible = true; h.pivot.removeFromParent(); this.box.visible = false; this.controls.enabled = true
    h.clone.traverse(node => { if (node instanceof T.Mesh) (Array.isArray(node.material) ? node.material : [node.material]).forEach(material => material.dispose()) })
    if (this.canvas.hasPointerCapture(h.pointer)) this.canvas.releasePointerCapture(h.pointer)
  }
  private up = (e: PointerEvent) => {
    const h = this.held
    if (!h || e.pointerId !== h.pointer) return
    e.stopImmediatePropagation(); e.preventDefault()
    const near = this.near(), rotated = this.turns !== 0
    this.finish()
    if (!h.moved) { this.say(`Вибрано деталь · ${this.turns * 90}°. Поверни за потреби, потім перетягни.`); return }
    if (!near || rotated) {
      const text = rotated ? 'Неправильна орієнтація: поверни деталь, сумісти ключ і повтори.' : 'Далеко від цільового місця. Деталь повернуто; підведи її до контуру.'
      this.say(text); this.reject(text); return
    }
    if (this.accept(h.part.id)) {
      h.part.object.position.copy(h.part.destination)
      this.turns = 0; this.say('Деталь суміщено зі слотом. Встановлення підтверджено.')
    } else this.say('Порушено порядок: спочатку підготуй кріплення або від’єднай кабелі.')
  }
  private lost = () => { if (this.held) this.abort() }
  abort = () => { this.finish(); this.turns = 0; this.say('Перетягування скасовано. Деталь повернуто.') }
  private key = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.matches('input, textarea, select')) return
    if (e.key.toLowerCase() === 'r' && this.selected) { e.preventDefault(); this.turn() }
    if (e.key === 'Escape' && this.held) this.abort()
  }
  update() {
    this.panel.hidden = this.parts().length === 0
    this.rotate.disabled = !this.selected
    if (this.held) { this.held.part.object.visible = false; this.controls.enabled = false }
  }
  diagnostics() {
    return { selected: this.selected, turns: this.turns, active: this.held?.part.id ?? null, near: this.near(), message: this.message, parts: this.parts().map(p => {
      const center = new T.Box3().setFromObject(p.object).getCenter(new T.Vector3())
      return { id: p.id, source: this.project(center), target: this.project(center.clone().add(p.destination).sub(p.object.position)) }
    }) }
  }
  dispose() {
    this.finish(); this.panel.remove(); this.box.removeFromParent(); this.box.geometry.dispose(); (this.box.material as T.Material).dispose()
    this.canvas.removeEventListener('pointerdown', this.down, true); this.canvas.removeEventListener('pointermove', this.move, true); this.canvas.removeEventListener('pointerup', this.up, true)
    this.canvas.removeEventListener('pointercancel', this.abort); this.canvas.removeEventListener('lostpointercapture', this.lost); window.removeEventListener('keydown', this.key)
  }
}
