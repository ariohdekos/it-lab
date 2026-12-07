import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { LAYERS, TECHNOLOGIES } from './printer-config'
import type { FdmType, TechId } from './printer-config'
import { buildMachine } from './printer-machines'
import type { Machine } from './printer-machines'
import { buildWorkshop, contactShadow, woodTexture } from './printer-parts'
import { layerCount, printer, printSeconds } from './printer-state'

const HIT_SLOP = 6

export class PrinterScene {
  host: HTMLElement
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(40, 1, .1, 120)
  controls: OrbitControls
  root = new THREE.Group()
  machine: Machine
  tech: TechId
  frame = 0
  last = 0
  printT = 0
  sent = 0
  finishing = false
  lastPhase = ''
  pullback = 1
  shift = 0
  viewTarget = new THREE.Vector3()
  down = { x: 0, y: 0, id: -1 }
  ray = new THREE.Raycaster()
  pointer = new THREE.Vector2()
  disposed = false
  ro: ResizeObserver
  canvas: HTMLCanvasElement

  constructor(public hostEl: HTMLElement, tech: TechId, fdmType: FdmType = 'open') {
    this.host = hostEl
    this.tech = tech
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.03
    const backdrop = getComputedStyle(document.documentElement).getPropertyValue('--site-bg').trim() || '#e7e3db'
    this.renderer.setClearColor(backdrop)
    this.canvas = this.renderer.domElement
    const label = TECHNOLOGIES[tech].name
    this.canvas.setAttribute('aria-label', `Інтерактивна 3D-модель: ${label}`)
    this.canvas.setAttribute('role', 'img')
    hostEl.prepend(this.canvas)

    this.scene.background = new THREE.Color(backdrop)
    this.scene.fog = new THREE.Fog(backdrop, 20, 44)

    this.buildLights()
    this.buildDesk()
    this.machine = buildMachine(tech, fdmType)
    this.root.add(this.machine.root)
    this.scene.add(this.root)
    this.scene.updateMatrixWorld(true)

    this.camera.aspect = Math.max(.4, hostEl.clientWidth / Math.max(1, hostEl.clientHeight))
    this.updateFraming()
    this.homeCamera()
    this.controls = new OrbitControls(this.camera, this.canvas)
    this.controls.target.copy(this.viewTarget)
    this.controls.enableDamping = true
    this.controls.dampingFactor = .08
    this.controls.enablePan = false
    this.controls.minDistance = 4.2
    this.controls.maxDistance = 18
    this.controls.minPolarAngle = .45
    this.controls.maxPolarAngle = 1.46
    this.controls.autoRotateSpeed = .7

    this.canvas.addEventListener('pointerdown', this.downHandler)
    this.canvas.addEventListener('pointerup', this.upHandler)
    this.canvas.addEventListener('pointermove', this.moveHandler)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(hostEl)
    this.resize()

    ;(window as unknown as { __PRINTER__: unknown }).__PRINTER__ = { read: () => this.diagnostics() }
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.tick)
  }

  buildLights() {
    const hemi = new THREE.HemisphereLight('#f7f2e8', '#8c9084', 1.05)
    const key = new THREE.DirectionalLight('#fff3df', 2.6)
    key.position.set(-4, 9, 6)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.camera.left = -7; key.shadow.camera.right = 7
    key.shadow.camera.top = 7; key.shadow.camera.bottom = -7
    key.shadow.camera.near = 1; key.shadow.camera.far = 26
    key.shadow.normalBias = .025; key.shadow.bias = -.0002
    const rim = new THREE.DirectionalLight('#dfe9e6', 1.1)
    rim.position.set(6, 6, -7)
    const warm = new THREE.PointLight('#ffd6b0', 14, 18, 2)
    warm.position.set(4.2, 4.4, 3.6)
    this.scene.add(hemi, key, rim, warm)
    if (this.tech === 'fdm') {
      const fill = new THREE.DirectionalLight('#edf5ff', 1.8)
      fill.position.set(3, 4, 6)
      this.scene.add(fill)
    }
  }

  buildDesk() {
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(9.4, .4, 5.6),
      new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: .74, metalness: .02 })
    )
    desk.position.set(.4, -.2, .2)
    desk.receiveShadow = true
    desk.castShadow = true
    this.root.add(desk)
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(9.5, .05, 5.7),
      new THREE.MeshStandardMaterial({ color: '#8f7a60', roughness: .8 })
    )
    edge.position.set(.4, -.4, .2)
    edge.receiveShadow = true
    this.root.add(edge)
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({ color: '#c9c4b8', roughness: .98 })
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, -.48, 0)
    floor.receiveShadow = true
    this.root.add(floor)
    const shadow = contactShadow(5.1, 4.7, .55)
    shadow.position.set(0, .0015, .1)
    this.root.add(shadow)
    this.root.add(buildWorkshop())
  }

  downHandler = (event: PointerEvent) => {
    this.down = { x: event.clientX, y: event.clientY, id: event.pointerId }
  }

  upHandler = (event: PointerEvent) => {
    if (event.pointerId !== this.down.id) return
    const moved = Math.hypot(event.clientX - this.down.x, event.clientY - this.down.y)
    this.down.id = -1
    if (moved > HIT_SLOP) return
    const hit = this.pick(event)
    if (!hit) return
    if (hit === 'spool') { printer.loadMaterial(); return }
    const index = Number(hit.split(':')[1])
    if (Number.isFinite(index)) printer.levelCorner(index)
  }

  moveHandler = (event: PointerEvent) => {
    const hit = this.pick(event)
    const s = printer.get()
    const active = hit === 'spool' ? s.phase === 'material' : hit?.startsWith('corner:') ? s.phase === 'prep' : false
    this.canvas.style.cursor = active ? 'pointer' : ''
  }

  pick(event: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect()
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
    this.ray.setFromCamera(this.pointer, this.camera)
    const s = printer.get()
    const targets: THREE.Object3D[] = []
    if (s.phase === 'material' && this.machine.spoolPick) targets.push(this.machine.spoolPick)
    if (s.phase === 'prep' && this.machine.cornerPicks) targets.push(...this.machine.cornerPicks)
    if (!targets.length) return null
    const hit = this.ray.intersectObjects(targets, false)[0]
    return hit ? String(hit.object.userData.pick) : null
  }

  homeCamera() {
    const direction = this.machine.camera.clone().sub(this.machine.target)
    this.camera.position.copy(this.viewTarget).addScaledVector(direction, this.pullback)
  }

  updateFraming() {
    const width = Math.max(1, this.host.clientWidth)
    const aspect = Math.max(.4, this.camera.aspect)
    const narrow = width < 760
    if (this.tech === 'fdm') {
      this.camera.fov = 40
      this.camera.updateProjectionMatrix()
      this.viewTarget.copy(this.machine.target)
      const envelope = this.machine.mechanics!().envelope
      const direction = this.machine.camera.clone().sub(this.machine.target)
      this.pullback = .7
      for (; this.pullback < 3; this.pullback += .025) {
        this.homeCamera()
        this.camera.lookAt(this.viewTarget)
        this.camera.updateMatrixWorld(true)
        const points = [0, 1].flatMap(x => [0, 1].flatMap(y => [0, 1].map(z => new THREE.Vector3(envelope[x][0], envelope[y][1], envelope[z][2]).project(this.camera))))
        if (points.every(p => Math.abs(p.x) < .88 && Math.abs(p.y) < .88)) break
      }
      this.controls?.target.copy(this.viewTarget)
      this.controls && (this.controls.maxDistance = Math.max(18, direction.length() * this.pullback * 1.5))
      return
    }
    this.camera.fov = narrow ? 47 : 40
    this.pullback = narrow ? 1.36 : Math.min(1.6, Math.max(1, 1.55 / aspect))
    this.shift = narrow ? 0 : Math.max(0, 1.5 - aspect) * .6
    this.camera.updateProjectionMatrix()
    this.viewTarget.set(this.machine.target.x - this.shift, this.machine.target.y, this.machine.target.z)
  }

  resize() {
    const width = Math.max(1, this.host.clientWidth)
    const height = Math.max(1, this.host.clientHeight)
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.updateFraming()
    if (!this.lastPhase || this.lastPhase === 'intro' || this.lastPhase === 'done') {
      this.homeCamera()
      this.controls.target.copy(this.viewTarget)
    }
  }

  tick = (now: number) => {
    if (this.disposed) return
    const dt = Math.min(.5, Math.max(0, (now - this.last) / 1000))
    this.last = now
    this.sync(dt)
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
    this.frame = requestAnimationFrame(this.tick)
  }

  sync(dt: number) {
    const s = printer.get()
    const now = performance.now()
    if (s.tech !== this.tech) return

    if (s.phase !== this.lastPhase) {
      if (s.phase === 'printing') {
        this.printT = s.progress * printSeconds(s.tech, s.quality)
        this.sent = s.progress
        this.finishing = false
      }
      if (s.phase === 'done' || s.phase === 'intro') {
        this.homeCamera()
        this.controls.target.copy(this.viewTarget)
      }
      this.controls.autoRotate = s.phase === 'printing' && this.tech !== 'fdm'
      this.lastPhase = s.phase
    }

    let animated = 0
    if (s.phase === 'printing') {
      this.printT += dt
      const duration = printSeconds(s.tech, s.quality)
      const p = Math.min(1, this.printT / duration)
      animated = p
      if (p - this.sent >= .03 || p >= 1) {
        this.sent = p
        printer.progress(p)
      }
      if (p >= 1 && !this.finishing) {
        this.finishing = true
        printer.finish()
      }
    } else {
      this.finishing = false
    }

    const shown = s.phase === 'printing' ? animated : s.progress
    this.machine.sync(s, shown, dt, now)
  }

  project(world: THREE.Vector3) {
    const point = world.clone().project(this.camera)
    const rect = this.host.getBoundingClientRect()
    return { x: rect.left + (point.x * .5 + .5) * rect.width, y: rect.top + (-point.y * .5 + .5) * rect.height }
  }

  diagnostics() {
    this.scene.updateMatrixWorld(true)
    const s = printer.get()
    const spool = this.machine.spoolPick?.getWorldPosition(new THREE.Vector3()) ?? null
    const mechanics = this.machine.mechanics?.()
    const projectedEnvelope = mechanics ? [0, 1].flatMap(x => [0, 1].flatMap(y => [0, 1].map(z => this.project(new THREE.Vector3(mechanics.envelope[x][0], mechanics.envelope[y][1], mechanics.envelope[z][2]))))) : []
    return {
      mechanics, projectedEnvelope,
      state: structuredClone(s),
      tech: this.tech,
      layer: layerCount(),
      total: LAYERS,
      drawCalls: this.renderer.info.render.calls,
      spool: spool ? this.project(spool) : null,
      corners: (this.machine.cornerPicks ?? []).map(pick => this.project(pick.getWorldPosition(new THREE.Vector3()))),
      printing: s.phase === 'printing',
      progress: s.progress
    }
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    this.ro.disconnect()
    this.canvas.removeEventListener('pointerdown', this.downHandler)
    this.canvas.removeEventListener('pointerup', this.upHandler)
    this.canvas.removeEventListener('pointermove', this.moveHandler)
    this.controls.dispose()
    const disposeMaterial = (material: THREE.Material) => {
      Object.values(material).forEach(value => { if (value instanceof THREE.Texture) value.dispose() })
      material.dispose()
    }
    this.scene.traverse(object => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.Line)) return
      object.geometry.dispose()
      const list = Array.isArray(object.material) ? object.material : [object.material]
      list.forEach(disposeMaterial)
    })
    this.renderer.dispose()
    this.canvas.remove()
    const holder = window as unknown as { __PRINTER__?: unknown }
    delete holder.__PRINTER__
  }
}