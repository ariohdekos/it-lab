import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { buildBench } from './peri-bench'
import { buildPaperMachine } from './paper-models'
import { PAPER_DEVICES, paperDuration } from './paper-state'
import type { PaperState, PaperAction, PaperKind } from './paper-state'

export class PaperScene {
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(39, 1, .1, 100)
  renderer: THREE.WebGLRenderer
  controls: OrbitControls
  machine: ReturnType<typeof buildPaperMachine>
  observer: ResizeObserver
  frame = 0
  lastPhase = ''
  started = 0
  sent = -1
  highlight: THREE.BoxHelper | null = null
  constructor(private host: HTMLElement, kind: PaperKind, private read: () => PaperState, private dispatch: (action: PaperAction) => void) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
    this.renderer.setClearColor('#e7e3db')
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    const canvas = this.renderer.domElement
    canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `3D-модель: ${PAPER_DEVICES[kind].name}. Обертайте перетягуванням.`)
    host.append(canvas)
    this.scene.add(new THREE.HemisphereLight('#fff5e4', '#777e75', 2))
    const key = new THREE.DirectionalLight('#fff3e0', 3)
    key.position.set(-4, 8, 5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024)
    Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: .1, far: 30 })
    key.shadow.normalBias = .035
    const fill = new THREE.DirectionalLight('#dceef4', 1.8); fill.position.set(5, 5, 3)
    this.scene.add(key, fill)
    const bench = buildBench()
    if (kind === 'plotter') {
      bench.position.y = -.05
      // Standing plotter uses the workshop floor rather than a tabletop.
      bench.children.slice(0, 4).forEach(object => { object.visible = false })
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshStandardMaterial({ color: '#c9c4b8', roughness: .95 }))
      floor.rotation.x = -Math.PI / 2; floor.position.y = -.025; floor.receiveShadow = true; this.scene.add(floor)
    }
    this.scene.add(bench)
    this.machine = buildPaperMachine(kind); this.scene.add(this.machine.root)
    this.machine.sync(read(), 0, 0)
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true; this.controls.enablePan = false
    this.controls.minPolarAngle = .25; this.controls.maxPolarAngle = 1.48
    this.controls.minDistance = 5; this.controls.maxDistance = 25
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(host); this.resize()
    ;(window as unknown as { __PAPER__: unknown }).__PAPER__ = { read: () => ({ state: this.read(), ...this.machine.diagnostics(), drawCalls: this.renderer.info.render.calls, envelope: this.projectEnvelope() }) }
    this.frame = requestAnimationFrame(this.tick)
  }
  corners() {
    const { min, max } = this.machine.bounds
    return [min.x, max.x].flatMap(x => [min.y, max.y].flatMap(y => [min.z, max.z].map(z => new THREE.Vector3(x, y, z))))
  }
  projectEnvelope() { return this.corners().map(p => p.project(this.camera).toArray()) }
  resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight)
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix()
    this.home()
  }
  home() {
    const center = this.machine.bounds.getCenter(new THREE.Vector3())
    const direction = new THREE.Vector3(4.8, 4.2, 7)
    for (let distance = .5; distance < 4; distance += .025) {
      this.camera.position.copy(center).addScaledVector(direction, distance)
      this.camera.lookAt(center); this.camera.updateMatrixWorld(true)
      if (this.projectEnvelope().every(([x, y]) => Math.abs(x) < .9 && Math.abs(y) < .9)) break
    }
    this.controls.target.copy(center); this.controls.update()
  }
  select(index: number | null) {
    if (this.highlight) { this.scene.remove(this.highlight); this.highlight.geometry.dispose(); (this.highlight.material as THREE.Material).dispose(); this.highlight = null }
    if (index !== null) { this.highlight = new THREE.BoxHelper(this.machine.parts[index], '#bd4f28'); this.scene.add(this.highlight) }
  }
  tick = (now: number) => {
    const s = this.read()
    if (s.phase !== this.lastPhase) { this.started = now; this.sent = -1; this.lastPhase = s.phase }
    let progress = s.progress, cut = s.cutProgress
    if (s.phase === 'printing' || s.phase === 'cutting') {
      const value = Math.min(1, (now - this.started) / (s.phase === 'printing' ? paperDuration(s) * 1000 : 2600))
      if (s.phase === 'printing') progress = value; else cut = value
      if (value - this.sent >= .025 || value === 1) { this.sent = value; this.dispatch({ type: s.phase === 'printing' ? 'progress' : 'cutProgress', value }) }
    }
    const maxZ = this.machine.bounds.max.z
    this.machine.sync(s, progress, cut)
    if (this.machine.bounds.max.z !== maxZ) this.home()
    this.highlight?.update(); this.controls.update(); this.renderer.render(this.scene, this.camera)
    this.frame = requestAnimationFrame(this.tick)
  }
  dispose() {
    cancelAnimationFrame(this.frame); this.observer.disconnect(); this.controls.dispose(); this.select(null)
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>()
    this.scene.traverse(o => {
      if (o instanceof THREE.Mesh) { geometries.add(o.geometry); (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => materials.add(m)) }
      if (o instanceof THREE.DirectionalLight) o.shadow.dispose()
    })
    materials.forEach(m => { Object.values(m).forEach(v => { if (v instanceof THREE.Texture) textures.add(v) }); m.dispose() })
    geometries.forEach(g => g.dispose()); textures.forEach(t => t.dispose())
    this.renderer.dispose(); this.renderer.domElement.remove()
    delete (window as unknown as { __PAPER__?: unknown }).__PAPER__
  }
}
