import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { LAYERS, MATERIALS } from './printer-config'
import type { MaterialId } from './printer-config'
import { layerCount, printer, printSeconds } from './printer-state'

const LAYER_H = .032
const BED_TOP = .72
const HEAD_GAP = .3
const HIT_SLOP = 6
const CAMERA_HOME = new THREE.Vector3(4.2, 3.3, 6.2)
const TARGET_HOME = new THREE.Vector3(-.8, 1.2, 0)

const COLORS = {
  metal: '#b9b6ae', dark: '#3b3f3a', accent: '#d86231',
  desk: '#d5cfc1', bed: '#2e332f', sheet: '#4d534c', screen: '#e08a4f'
}

const profile = (t: number) => .25 + .15 * t + .05 * Math.sin(t * Math.PI * 4)

export class PrinterScene {
  host: HTMLElement
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(40, 1, .1, 120)
  controls: OrbitControls
  root = new THREE.Group()
  bedGroup = new THREE.Group()
  gantry = new THREE.Group()
  head = new THREE.Group()
  spool = new THREE.Group()
  layers: THREE.Mesh[] = []
  liveLayer: THREE.Mesh
  cornerRings: THREE.Mesh[] = []
  cornerPicks: THREE.Mesh[] = []
  spoolPick: THREE.Mesh
  filament!: THREE.Line
  filamentPoints: THREE.Vector3[] = []
  nozzleGlow: THREE.MeshStandardMaterial
  layerMat: THREE.MeshStandardMaterial
  spoolMat: THREE.MeshStandardMaterial
  filamentMat: THREE.LineBasicMaterial
  ledMat: THREE.MeshStandardMaterial

  frame = 0
  last = 0
  printT = 0
  sent = 0
  finishing = false
  lastPhase = ''
  lastMaterial: MaterialId | '' = ''
  lastLoaded = false
  down = { x: 0, y: 0, id: -1 }
  ray = new THREE.Raycaster()
  pointer = new THREE.Vector2()
  disposed = false
  ro: ResizeObserver
  envTarget?: THREE.WebGLRenderTarget
  canvas: HTMLCanvasElement

  constructor(public hostEl: HTMLElement) {
    this.host = hostEl
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    const backdrop = getComputedStyle(document.documentElement).getPropertyValue('--site-bg').trim() || '#e7e3db'
    this.renderer.setClearColor(backdrop)
    this.canvas = this.renderer.domElement
    this.canvas.setAttribute('aria-label', 'Інтерактивна 3D-модель 3D-принтера')
    this.canvas.setAttribute('role', 'img')
    hostEl.prepend(this.canvas)

    const env = new RoomEnvironment()
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.envTarget = pmrem.fromScene(env, .04)
    this.scene.environment = this.envTarget.texture
    this.scene.environmentIntensity = .5
    env.dispose(); pmrem.dispose()

    this.scene.background = new THREE.Color(backdrop)
    this.scene.fog = new THREE.Fog(backdrop, 20, 44)

    this.camera.position.copy(CAMERA_HOME)
    this.controls = new OrbitControls(this.camera, this.canvas)
    this.controls.target.copy(TARGET_HOME)
    this.controls.enableDamping = true
    this.controls.dampingFactor = .08
    this.controls.enablePan = false
    this.controls.minDistance = 4.4
    this.controls.maxDistance = 11
    this.controls.minPolarAngle = .45
    this.controls.maxPolarAngle = 1.46
    this.controls.autoRotateSpeed = .7

    this.layerMat = new THREE.MeshStandardMaterial({ color: MATERIALS.pla.color, roughness: .55, metalness: .05 })
    this.spoolMat = new THREE.MeshStandardMaterial({ color: MATERIALS.pla.color, roughness: .5, metalness: .05 })
    this.filamentMat = new THREE.LineBasicMaterial({ color: MATERIALS.pla.color })
    this.nozzleGlow = new THREE.MeshStandardMaterial({ color: '#f2a06a', emissive: '#e07a3a', emissiveIntensity: 0, roughness: .4 })
    this.ledMat = new THREE.MeshStandardMaterial({ color: '#f6b27a', emissive: '#e07a3a', emissiveIntensity: 1.2, roughness: .4 })

    this.buildLights()
    this.buildDesk()
    this.buildPrinter()
    this.buildSpool()
    this.buildLayers()
    this.buildFilament()
    this.liveLayer = this.makeLiveLayer()
    this.root.add(this.bedGroup, this.gantry, this.spool, this.filament)
    this.scene.add(this.root)
    this.scene.updateMatrixWorld(true)

    this.cornerPicks = this.cornerRings.map((ring, index) => {
      const pick = new THREE.Mesh(new THREE.SphereGeometry(.26, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
      pick.userData.pick = `corner:${index}`
      pick.position.copy(ring.position)
      this.bedGroup.add(pick)
      return pick
    })
    this.spoolPick = new THREE.Mesh(new THREE.SphereGeometry(.8, 12, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
    this.spoolPick.userData.pick = 'spool'
    this.spoolPick.position.copy(this.spool.position)
    this.root.add(this.spoolPick)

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

  /* ---------- build ---------- */

  buildLights() {
    const hemi = new THREE.HemisphereLight('#f7f2e8', '#8c9084', 1.05)
    const key = new THREE.DirectionalLight('#fff3df', 2.6)
    key.position.set(-4, 9, 6)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.camera.left = -7; key.shadow.camera.right = 7
    key.shadow.camera.top = 7; key.shadow.camera.bottom = -7
    key.shadow.camera.near = 1; key.shadow.camera.far = 26
    key.shadow.normalBias = .025; key.shadow.bias = -.0002
    const rim = new THREE.DirectionalLight('#dfe9e6', 1.1)
    rim.position.set(6, 6, -7)
    this.scene.add(hemi, key, rim)
  }

  buildDesk() {
    const desk = new THREE.Mesh(new THREE.BoxGeometry(9.4, .4, 5.6), new THREE.MeshStandardMaterial({ color: COLORS.desk, roughness: .94 }))
    desk.position.set(.4, -.22, .2)
    desk.receiveShadow = true
    desk.castShadow = true
    this.root.add(desk)
    const edge = new THREE.Mesh(new THREE.BoxGeometry(9.5, .05, 5.7), new THREE.MeshStandardMaterial({ color: '#c3bdb0', roughness: .9 }))
    edge.position.set(.4, -.42, .2)
    this.root.add(edge)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#cfcabe', roughness: .98 }))
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, -.48, 0)
    floor.receiveShadow = true
    this.root.add(floor)
  }

  buildPrinter() {
    const metal = new THREE.MeshStandardMaterial({ color: COLORS.metal, metalness: .62, roughness: .32 })
    const dark = new THREE.MeshStandardMaterial({ color: COLORS.dark, metalness: .35, roughness: .55 })
    const accent = new THREE.MeshStandardMaterial({ color: COLORS.accent, roughness: .5, metalness: .1 })
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.05, .14, 3.05), dark)
    base.position.y = .07
    base.castShadow = base.receiveShadow = true
    this.root.add(base)
    const plate = new THREE.Mesh(new THREE.BoxGeometry(2.7, .03, 2.7), new THREE.MeshStandardMaterial({ color: '#474b45', roughness: .6, metalness: .3 }))
    plate.position.y = .155
    plate.receiveShadow = true
    this.root.add(plate)
    for (const [x, z] of [[-1.44, -1.44], [1.44, -1.44], [-1.44, 1.44], [1.44, 1.44]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(.1, 2.7, .1), metal)
      post.position.set(x, 1.45, z)
      post.castShadow = true
      this.root.add(post)
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(.09, .11, .05, 12), dark)
      foot.position.set(x, .03, z)
      this.root.add(foot)
    }
    for (const z of [-1.44, 1.44]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.0, .09, .09), metal)
      bar.position.set(0, 2.8, z)
      bar.castShadow = true
      this.root.add(bar)
    }
    for (const x of [-1.44, 1.44]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(.09, .09, 3.0), metal)
      bar.position.set(x, 2.8, 0)
      this.root.add(bar)
    }
    // Y rails and carriage under the bed
    for (const x of [-.62, .62]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(.06, .05, 2.5), metal)
      rail.position.set(x, .19, 0)
      this.root.add(rail)
    }
    const carriage = new THREE.Mesh(new THREE.BoxGeometry(1.9, .08, 1.9), dark)
    carriage.position.y = .26
    carriage.castShadow = true
    this.bedGroup.add(carriage)
    const bedPlate = new THREE.Mesh(new THREE.BoxGeometry(1.95, .06, 1.95), new THREE.MeshStandardMaterial({ color: COLORS.bed, roughness: .82 }))
    bedPlate.position.y = BED_TOP - .04
    bedPlate.castShadow = bedPlate.receiveShadow = true
    this.bedGroup.add(bedPlate)
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.8, .02, 1.8), new THREE.MeshStandardMaterial({ color: COLORS.sheet, roughness: .9 }))
    sheet.position.y = BED_TOP - .005
    sheet.receiveShadow = true
    this.bedGroup.add(sheet)
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.98, .012, .06), accent)
    trim.position.set(0, BED_TOP - .012, .95)
    this.bedGroup.add(trim)
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .05, 16), accent)
    knob.rotation.x = Math.PI / 2
    knob.position.set(.8, BED_TOP - .09, 1.0)
    this.bedGroup.add(knob)

    // Z rails and lead screws
    for (const x of [-1.32, 1.32]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(.07, 2.35, .07), metal)
      rail.position.set(x, 1.5, -.02)
      this.root.add(rail)
    }
    for (const x of [-1.2, 1.2]) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, 2.3, 10), metal)
      screw.position.set(x, 1.5, -1.05)
      this.root.add(screw)
      const coupler = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .1, 12), accent)
      coupler.position.set(x, .32, -1.05)
      this.root.add(coupler)
    }

    // X gantry: crossbar + moving carriage/head
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(2.75, .11, .16), metal)
    crossbar.castShadow = true
    this.gantry.add(crossbar)
    for (const side of [-1, 1]) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(.16, .22, .24), dark)
      block.position.set(side * 1.33, 0, -.02)
      this.gantry.add(block)
    }
    const carriageHead = new THREE.Mesh(new THREE.BoxGeometry(.34, .26, .34), dark)
    carriageHead.position.y = .04
    carriageHead.castShadow = true
    this.head.add(carriageHead)
    const extruder = new THREE.Mesh(new THREE.BoxGeometry(.2, .16, .2), accent)
    extruder.position.set(0, .2, 0)
    this.head.add(extruder)
    const hotend = new THREE.Mesh(new THREE.BoxGeometry(.12, .16, .12), new THREE.MeshStandardMaterial({ color: '#8f8a7e', metalness: .8, roughness: .3 }))
    hotend.position.y = -.15
    this.head.add(hotend)
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(.045, .12, 12), this.nozzleGlow)
    nozzle.rotation.x = Math.PI
    nozzle.position.y = -.27
    this.head.add(nozzle)
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .04, 16), this.ledMat)
    fan.rotation.z = Math.PI / 2
    fan.position.set(.2, .06, .1)
    this.head.add(fan)
    this.gantry.add(this.head)
    this.gantry.position.y = 1.95
    this.root.add(this.gantry)

    // Bed level markers at the four corners
    for (const [x, z] of [[-.78, -.78], [.78, -.78], [-.78, .78], [.78, .78]]) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(.085, .115, 24),
        new THREE.MeshBasicMaterial({ color: COLORS.accent, transparent: true, opacity: .95, side: THREE.DoubleSide })
      )
      ring.rotation.x = -Math.PI / 2
      ring.position.set(x, BED_TOP + .006, z)
      this.bedGroup.add(ring)
      this.cornerRings.push(ring)
    }

    // Control box with a glowing display
    const control = new THREE.Mesh(new THREE.BoxGeometry(.62, .3, .34), dark)
    control.position.set(2.35, .15, 1.15)
    control.castShadow = true
    this.root.add(control)
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(.36, .16), new THREE.MeshStandardMaterial({ color: COLORS.screen, emissive: '#c96a2f', emissiveIntensity: .55, roughness: .4 }))
    screen.position.set(2.35, .2, 1.326)
    this.root.add(screen)

    const tools = new THREE.Mesh(new THREE.BoxGeometry(.5, .06, .18), new THREE.MeshStandardMaterial({ color: '#8d8a80', roughness: .8 }))
    tools.position.set(-2.2, .045, 1.25)
    this.root.add(tools)
  }

  buildSpool() {
    const dark = new THREE.MeshStandardMaterial({ color: COLORS.dark, metalness: .4, roughness: .5 })
    const post = new THREE.Mesh(new THREE.BoxGeometry(.08, 1.9, .08), new THREE.MeshStandardMaterial({ color: COLORS.metal, metalness: .6, roughness: .35 }))
    post.position.set(2.62, .95, -.55)
    post.castShadow = true
    this.root.add(post)
    const base = new THREE.Mesh(new THREE.BoxGeometry(.5, .06, .5), dark)
    base.position.set(2.62, .03, -.55)
    this.root.add(base)
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.5, .05, .05), dark)
    arm.position.set(2.42, 1.78, -.55)
    this.root.add(arm)
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .34, 16), dark)
    hub.rotation.x = Math.PI / 2
    hub.position.set(2.22, 1.78, -.55)
    this.root.add(hub)

    const rim = new THREE.Mesh(new THREE.TorusGeometry(.55, .07, 10, 40), this.spoolMat)
    rim.castShadow = true
    this.spool.add(rim)
    for (const z of [-.11, .11]) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .03, 32), dark)
      disc.rotation.x = Math.PI / 2
      disc.position.z = z
      disc.castShadow = true
      this.spool.add(disc)
    }
    this.spool.position.set(2.22, 1.78, -.55)
  }

  buildLayers() {
    const geo = new THREE.CylinderGeometry(1, 1, LAYER_H * .9, 26)
    for (let i = 0; i < LAYERS; i++) {
      const mesh = new THREE.Mesh(geo, this.layerMat)
      const r = profile(i / (LAYERS - 1))
      mesh.scale.set(r, 1, r)
      mesh.position.set(0, BED_TOP + (i + .5) * LAYER_H, 0)
      mesh.castShadow = true
      mesh.visible = false
      this.bedGroup.add(mesh)
      this.layers.push(mesh)
    }
  }

  makeLiveLayer() {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, LAYER_H * .92, 26), this.layerMat)
    mesh.visible = false
    this.bedGroup.add(mesh)
    return mesh
  }

  buildFilament() {
    for (let i = 0; i < 24; i++) this.filamentPoints.push(new THREE.Vector3())
    const geo = new THREE.BufferGeometry().setFromPoints(this.filamentPoints)
    this.filament = new THREE.Line(geo, this.filamentMat)
    this.filament.frustumCulled = false
    this.filament.visible = false
  }

  /* ---------- interaction ---------- */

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
    const s = printer.get()
    if (hit === 'spool') { if (s.phase === 'filament') printer.loadFilament(); return }
    const index = Number(hit.split(':')[1])
    if (Number.isFinite(index)) printer.levelCorner(index)
  }

  moveHandler = (event: PointerEvent) => {
    const hit = this.pick(event)
    const s = printer.get()
    const active = hit === 'spool' ? s.phase === 'filament' : hit?.startsWith('corner:') ? s.phase === 'level' : false
    this.canvas.style.cursor = active ? 'pointer' : ''
  }

  pick(event: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect()
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
    this.ray.setFromCamera(this.pointer, this.camera)
    const s = printer.get()
    const targets: THREE.Object3D[] = []
    if (s.phase === 'filament') targets.push(this.spoolPick)
    if (s.phase === 'level') targets.push(...this.cornerPicks)
    if (!targets.length) return null
    const hit = this.ray.intersectObjects(targets, false)[0]
    return hit ? String(hit.object.userData.pick) : null
  }

  /* ---------- animation ---------- */

  resize() {
    const width = Math.max(1, this.host.clientWidth)
    const height = Math.max(1, this.host.clientHeight)
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.fov = width < 760 ? 47 : 40
    this.camera.updateProjectionMatrix()
  }

  tick = (now: number) => {
    if (this.disposed) return
    const dt = Math.min(.05, Math.max(0, (now - this.last) / 1000))
    this.last = now
    this.sync(dt)
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
    this.frame = requestAnimationFrame(this.tick)
  }

  sync(dt: number) {
    const s = printer.get()
    const now = performance.now()

    if (s.phase !== this.lastPhase) {
      if (s.phase === 'printing') {
        this.printT = s.progress * printSeconds(s.speed)
        this.sent = s.progress
        this.finishing = false
      }
      if (s.phase === 'done') {
        this.liveLayer.visible = false
        this.camera.position.copy(CAMERA_HOME)
        this.controls.target.copy(TARGET_HOME)
      }
      this.controls.autoRotate = s.phase === 'printing'
      this.lastPhase = s.phase
    }

    if (s.material !== this.lastMaterial) {
      const color = MATERIALS[s.material].color
      this.layerMat.color.set(color)
      this.spoolMat.color.set(color)
      this.filamentMat.color.set(color)
      this.lastMaterial = s.material
    }
    if (s.loaded !== this.lastLoaded) {
      this.filament.visible = s.loaded
      this.lastLoaded = s.loaded
    }

    this.cornerRings.forEach((ring, index) => {
      const mat = ring.material as THREE.MeshBasicMaterial
      const leveled = s.leveled.includes(index)
      mat.color.set(leveled ? '#6f8a5e' : COLORS.accent)
      mat.opacity = leveled ? .9 : .55 + .45 * (0.5 + 0.5 * Math.sin(now / 320 + index))
    })

    let animated = 0
    if (s.phase === 'printing') {
      this.printT += dt
      const duration = printSeconds(s.speed)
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
    const layerPos = shown * LAYERS
    const complete = shown >= 1 ? LAYERS : Math.floor(shown * LAYERS)
    const target = Math.min(LAYERS - 1, Math.floor(layerPos))

    this.layers.forEach((layer, index) => {
      layer.visible = index < complete || (s.phase === 'printing' && index === target && shown > 0)
      if (index === target && s.phase === 'printing' && shown > 0) {
        const r = profile(this.visT(shown, target))
        layer.scale.set(r, 1, r)
      } else {
        const r = profile(index / (LAYERS - 1))
        layer.scale.set(r, 1, r)
      }
    })

    if (s.phase === 'printing') {
      const t = Math.min(1, shown)
      const idx = Math.min(LAYERS - 1, Math.floor(t * LAYERS))
      const within = t >= 1 ? 1 : t * LAYERS - idx
      const radius = profile(this.visT(t, idx))
      const angle = idx * 1.9 + within * Math.PI * 2 * 3
      const headX = Math.cos(angle) * radius
      const bedZ = -Math.sin(angle) * radius
      const gantryY = BED_TOP + t * LAYERS * LAYER_H + HEAD_GAP
      this.head.position.x += (headX - this.head.position.x) * Math.min(1, dt * 12)
      this.gantry.position.y += (gantryY - this.gantry.position.y) * Math.min(1, dt * 12)
      this.bedGroup.position.z += (bedZ - this.bedGroup.position.z) * Math.min(1, dt * 12)
      if (Math.abs(this.spool.rotation.z) > 1e6) this.spool.rotation.z = 0
      this.spool.rotation.z -= dt * 1.8
      this.liveLayer.visible = t < 1
      if (t < 1) {
        this.liveLayer.scale.set(radius, Math.max(.05, within), radius)
        this.liveLayer.position.set(0, BED_TOP + (idx + Math.max(.05, within) / 2) * LAYER_H, 0)
      }
      this.nozzleGlow.emissiveIntensity = .6 + .5 * Math.sin(now / 90)
      this.ledMat.emissiveIntensity = 1 + .6 * Math.sin(now / 140)
    } else {
      const headHome = s.phase === 'done' ? -1.15 : 0
      this.head.position.x += (headHome - this.head.position.x) * Math.min(1, dt * 6)
      this.gantry.position.y += (1.95 - this.gantry.position.y) * Math.min(1, dt * 6)
      this.bedGroup.position.z += (0 - this.bedGroup.position.z) * Math.min(1, dt * 6)
      this.liveLayer.visible = false
      this.nozzleGlow.emissiveIntensity *= .9
      this.ledMat.emissiveIntensity = s.phase === 'filament' ? 1 + .6 * Math.sin(now / 140) : 1.1
    }

    if (s.loaded) this.updateFilament()
    else this.filament.visible = false
  }

  visT(shown: number, layerIndex: number) {
    const t = Math.min(1, shown)
    return (layerIndex + Math.max(0, Math.min(1, t * LAYERS - layerIndex))) / LAYERS
  }

  updateFilament() {
    this.filament.visible = true
    const start = new THREE.Vector3(2.22, 1.78 + .55, -.55)
    this.head.updateWorldMatrix(true, false)
    const end = this.head.localToWorld(new THREE.Vector3(0, .3, 0))
    const control = start.clone().lerp(end, .5)
    control.y += .55
    control.x += .25
    const curve = new THREE.QuadraticBezierCurve3(start, control, end)
    curve.getPoints(this.filamentPoints.length - 1).forEach((point, index) => {
      this.filamentPoints[index].copy(point)
    })
    const attr = this.filament.geometry.getAttribute('position') as THREE.BufferAttribute
    this.filamentPoints.forEach((point, index) => attr.setXYZ(index, point.x, point.y, point.z))
    attr.needsUpdate = true
    this.filament.geometry.computeBoundingSphere()
  }

  project(world: THREE.Vector3) {
    const point = world.clone().project(this.camera)
    const rect = this.host.getBoundingClientRect()
    return { x: rect.left + (point.x * .5 + .5) * rect.width, y: rect.top + (-point.y * .5 + .5) * rect.height }
  }

  diagnostics() {
    this.scene.updateMatrixWorld(true)
    const spoolPoint = this.spool.children[0].getWorldPosition(new THREE.Vector3())
    const s = printer.get()
    return {
      state: structuredClone(s),
      layer: layerCount(),
      drawCalls: this.renderer.info.render.calls,
      spool: this.project(spoolPoint),
      corners: this.cornerPicks.map(pick => this.project(pick.getWorldPosition(new THREE.Vector3()))),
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
    this.liveLayer.geometry.dispose()
    this.envTarget?.dispose()
    this.renderer.dispose()
    this.canvas.remove()
    const holder = window as unknown as { __PRINTER__?: unknown }
    delete holder.__PRINTER__
  }
}