import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ATX_BUNDLES, atxNext } from './atx'
import type { AtxBundle, AtxId, AtxState } from './atx'

type V = [number, number, number]
export const CABLE_TIES = [310, 385, 250, 340, 290, 190, 150]
const colors = ['#424e60', '#697451', '#566a79', '#826c52', '#b96c48', '#6a5b49', '#c88b57']

function rounded(points: V[]) {
  const path = new T.CurvePath<T.Vector3>()
  const p = points.map(v => new T.Vector3(...v))
  let previous = p[0]
  for (let i = 1; i < p.length - 1; i++) {
    const radius = Math.min(9, p[i].distanceTo(p[i - 1]) / 3, p[i].distanceTo(p[i + 1]) / 3)
    const before = p[i].clone().add(p[i - 1].clone().sub(p[i]).normalize().multiplyScalar(radius))
    const after = p[i].clone().add(p[i + 1].clone().sub(p[i]).normalize().multiplyScalar(radius))
    path.add(new T.LineCurve3(previous, before))
    path.add(new T.QuadraticBezierCurve3(before, p[i], after))
    previous = after
  }
  path.add(new T.LineCurve3(previous, p.at(-1)!))
  return path
}

export class AtxCables {
  private entries: { id: AtxBundle; rig: AtxId; mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>; strap: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>; progress: number; target: number; points: V[]; anchor: T.Vector3 }[] = []
  private state: AtxState | null = null
  private pointer: { x: number; y: number; id: AtxBundle | null } | null = null
  private hovered: AtxBundle | null = null
  private last = performance.now()
  constructor(private canvas: HTMLCanvasElement, private camera: T.Camera, groups: Map<AtxId, T.Group>, private onSecure: (id: AtxBundle) => void) {
    ATX_BUNDLES.forEach(({ id }, i) => {
      const rig: AtxId = id === 'atx24' || id === 'eps' || id === 'pcie' ? id : 'sataCable'
      const mesh = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color: colors[i], roughness: .75 }))
      const strap = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color: '#8b9f91', roughness: .9 }))
      groups.get(rig)!.add(mesh)
      groups.get('manage')!.add(strap)
      this.entries.push({ id, rig, mesh, strap, progress: 0, target: 0, points: [], anchor: new T.Vector3() })
      this.geometry(i)
    })
    canvas.addEventListener('pointerdown', this.down)
    canvas.addEventListener('pointerup', this.up)
    canvas.addEventListener('pointermove', this.move)
    canvas.addEventListener('pointercancel', this.cancel)
    canvas.addEventListener('pointerleave', this.cancel)
  }
  private active() { return this.state?.phase === 'build' && atxNext(this.state) === 'manage' }
  private pick(x: number, y: number) {
    if (!this.active()) return null
    const rect = this.canvas.getBoundingClientRect(), ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2), this.camera)
    const available = this.entries.filter(e => !this.state!.secured.includes(e.id))
    const hits = ray.intersectObjects(available.flatMap(e => [e.mesh, e.strap]), false)
    if (hits[0]) return available.find(e => e.mesh === hits[0].object || e.strap === hits[0].object)!.id
    // A small touch target around the visible hanging section, not the whole chassis.
    return available.map(e => ({ id: e.id, distance: this.screen(e.anchor).distanceTo(new T.Vector2(x, y)) })).sort((a, b) => a.distance - b.distance).find(e => e.distance <= 18)?.id ?? null
  }
  private down = (event: PointerEvent) => { if (event.button === 0) this.pointer = { x: event.clientX, y: event.clientY, id: this.pick(event.clientX, event.clientY) } }
  private up = (event: PointerEvent) => {
    const start = this.pointer; this.pointer = null
    if (start?.id && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8 && this.active()) this.onSecure(start.id)
  }
  private move = (event: PointerEvent) => { this.hovered = this.pick(event.clientX, event.clientY) }
  private cancel = () => { this.pointer = null; this.hovered = null }
  private route(i: number, amount: number): V[] {
    const y = CABLE_TIES[i], z = 118 + i * 7
    const starts: V[][] = [
      [[24, 85, -45], [24, 110, -45], [-98, 110, -45]],
      [[-28, 85, -45], [-28, 110, -45], [-98, 110, -45]],
      [[45, 85, -45], [45, 110, -45], [-98, 110, -45]],
      [[0, 85, -45], [0, 110, -45], [-98, 110, -45]],
      [[-49, 148, 54], [-38, 148, 54], [-38, 148, 100], [-98, 148, 100], [-98, 110, 100]],
      [[-5, 85, -45], [-5, 110, -45], [-98, 110, -45]],
      [[-49, 132, 30], [-38, 132, 30], [-38, 132, 103], [-98, 132, 103], [-98, 110, 103]]
    ]
    const ends: V[][] = [
      [[-98, 350, z], [-36, 350, z], [-36, 312, z], [-36, 312, 69], [-41, 312, 69]],
      [[-98, 444, z], [-98, 444, -128], [-42, 444, -128], [-42, 407, -128]],
      [[-98, 270, z], [77, 270, z], [77, 182, z], [77, 182, 43], [73, 182, 43]],
      [[-98, 360, z], [76, 360, z], [76, 208, z], [96, 208, z], [96, 219, 139], [91, 224, 139]],
      [[-98, 310, z], [76, 310, z], [76, 212, z], [100, 212, z], [100, 219, 117], [91, 224, 117]],
      [[-98, 210, z], [-98, 95, z], [-98, 95, 38], [-12, 95, 38], [-12, 47, 38], [-12, 47, 48]],
      [[-98, 170, z], [-98, 91, z], [-98, 91, 33], [12, 91, 33], [12, 47, 33], [12, 47, 48]]
    ]
    const slack = 1 - amount
    const anchor: V = [-98 + slack * (70 + i * 9), y - slack * 26, z + slack * 12]
    this.entries[i].anchor.set(...anchor)
    return [...starts[i], [-98, 110, z], [-98 + slack * 45, 118, z + slack * 12], anchor, [-98, y + 12, z], ...ends[i]]
  }
  private geometry(i: number) {
    const e = this.entries[i], path = rounded(this.route(i, e.progress))
    e.points = path.getSpacedPoints(Math.ceil(path.getLength() / 2)).map(p => p.toArray() as V)
    const strands: T.BufferGeometry[] = []
    for (let wire = 0; wire < 3; wire++) {
      const geometry = new T.TubeGeometry(path, 180, i === 4 ? .65 : .95, 5, false)
      geometry.translate(Math.cos(wire * Math.PI * 2 / 3) * 1.05, 0, Math.sin(wire * Math.PI * 2 / 3) * 1.05)
      strands.push(geometry)
    }
    e.mesh.geometry.dispose(); e.mesh.geometry = mergeGeometries(strands)!
    strands.forEach(g => g.dispose())
    const z = 118 + i * 7, y = CABLE_TIES[i], p = e.progress
    // Ribbon wraps the channel cross-section; its free end folds across the bundle.
    const cross: [number, number][] = [[-104, z - 3.4], [-104, z + 3.4], [-93.5, z + 3.4], [-93.5 + (1 - p) * 22, z + 3.4 - p * 6.8], [-104 + (1 - p) * 32.5, z - 3.4 + (1 - p) * 6.8]]
    const vertices: number[] = []
    for (let j = 1; j < cross.length; j++) {
      const [ax, az] = cross[j - 1], [bx, bz] = cross[j]
      vertices.push(ax, y - 4, az, bx, y - 4, bz, bx, y + 4, bz, ax, y - 4, az, bx, y + 4, bz, ax, y + 4, az)
    }
    const ribbon = new T.BufferGeometry(); ribbon.setAttribute('position', new T.Float32BufferAttribute(vertices, 3)); ribbon.computeVertexNormals()
    e.strap.material.side = T.DoubleSide
    e.strap.geometry.dispose(); e.strap.geometry = ribbon
  }
  sync(state: AtxState, animate: boolean) {
    this.state = state
    this.entries.forEach((e, i) => {
      e.target = state.phase === 'intro' || state.secured.includes(e.id) ? 1 : 0
      if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        if (e.progress !== e.target) { e.progress = e.target; this.geometry(i) }
      }
    })
  }
  update() {
    const now = performance.now(), dt = Math.min(.1, (now - this.last) / 1000); this.last = now
    this.entries.forEach((e, i) => {
      if (e.progress !== e.target) {
        const sign = Math.sign(e.target - e.progress)
        e.progress = sign > 0 ? Math.min(e.target, e.progress + dt * 2) : Math.max(e.target, e.progress - dt * 2)
        this.geometry(i)
      }
      e.strap.material.emissive.set(e.id === this.hovered && this.active() ? '#957f29' : e.progress === 1 ? '#254936' : '#000000')
      e.mesh.material.emissive.set(e.id === this.hovered && this.active() ? '#2c3524' : '#000000')
    })
  }
  get moving() { return this.entries.some(e => e.progress !== e.target) }
  get paths() { return this.entries.map(e => ({ id: e.rig, points: e.points, radius: 2 })) }
  private screen(point: T.Vector3) {
    const rect = this.canvas.getBoundingClientRect(), projected = point.clone().project(this.camera)
    return new T.Vector2(rect.left + (projected.x + 1) * rect.width / 2, rect.top + (1 - projected.y) * rect.height / 2)
  }
  diagnostics() {
    return this.entries.map((e, i) => ({
      id: e.id, inChannel: e.anchor.x < -94 && Math.abs(e.anchor.z - (118 + i * 7)) < 3,
      strapClosed: e.progress === 1, progress: e.progress, length: e.points.slice(1).reduce((sum, p, j) => sum + new T.Vector3(...p).distanceTo(new T.Vector3(...e.points[j])), 0),
      anchor: e.anchor.toArray(), source: this.screen(e.anchor).toArray(),
      start: e.points[0], end: e.points.at(-1), route: e.points
    }))
  }
  dispose() {
    this.canvas.removeEventListener('pointerdown', this.down)
    this.canvas.removeEventListener('pointerup', this.up)
    this.canvas.removeEventListener('pointermove', this.move)
    this.canvas.removeEventListener('pointercancel', this.cancel)
    this.canvas.removeEventListener('pointerleave', this.cancel)
  }
}
