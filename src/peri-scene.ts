import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { DEVICES, DEVICE_IDS } from './peri-config'
import type { DeviceId } from './peri-config'
import { peri, nextBuildPart, nextStripPart, questionsOf } from './peri-state'
import { buildBench } from './peri-bench'
import { loadDevice, lowTier } from './peri-assets'
import type { DeviceModel } from './peri-types'
import { PartDrag } from './part-drag'

const HIT_SLOP = 6
const CLEARANCE = .002
const ZERO = new THREE.Vector3()

// Two solids overlap only if their boxes overlap on every axis. Checking the
// meshes of a part instead of its whole bounding box matters for frames and
// shells: a hollow bezel spans the same box as the layers underneath it, yet
// its bars pass around them without touching.
const boxesCut = (a: THREE.Box3, offsetA: THREE.Vector3, b: THREE.Box3, offsetB: THREE.Vector3) =>
  a.min.x + offsetA.x < b.max.x + offsetB.x - CLEARANCE &&
  b.min.x + offsetB.x < a.max.x + offsetA.x - CLEARANCE &&
  a.min.y + offsetA.y < b.max.y + offsetB.y - CLEARANCE &&
  b.min.y + offsetB.y < a.max.y + offsetA.y - CLEARANCE &&
  a.min.z + offsetA.z < b.max.z + offsetB.z - CLEARANCE &&
  b.min.z + offsetB.z < a.max.z + offsetA.z - CLEARANCE

export class PeriScene {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(40, 1, .05, 160)
  controls: OrbitControls
  model: DeviceModel | null = null
  device: DeviceId
  ready = false
  loading = false
  loadToken = 0
  onReady?: (ready: boolean) => void
  onError?: () => void
  variant: string
  bench = new THREE.Group()
  marker = new THREE.Group()
  frame = 0
  last = 0
  viewDir = new THREE.Vector3(0, 1, 1)
  distance = 4
  viewTarget = new THREE.Vector3()
  homeBox = new THREE.Box3()
  explodedBox = new THREE.Box3()
  rigBoxes = new Map<string, THREE.Box3>()
  rigMeshBoxes = new Map<string, THREE.Box3[]>()
  separatePairs: Array<[string, string]> = []
  staticBoxes: THREE.Box3[] = []
  framePhase = ''
  frameKey = ''
  down = { x: 0, y: 0, id: -1 }
  ray = new THREE.Raycaster()
  pointer = new THREE.Vector2()
  disposed = false
  ro: ResizeObserver
  canvas: HTMLCanvasElement
  highlight: string | null = null
  drag: PartDrag

  io?: IntersectionObserver
  viewIo?: IntersectionObserver
  inView = true
  started = false

  constructor(public host: HTMLElement, device: DeviceId, variant: string, hooks: { onReady?: (ready: boolean) => void; onError?: () => void } = {}) {
    this.device = device
    this.variant = variant
    this.onReady = hooks.onReady
    this.onError = hooks.onError
    const low = lowTier()
    this.renderer = new THREE.WebGLRenderer({ antialias: !low, alpha: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 1.25 : 1.5))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = low ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.2
    const backdrop = getComputedStyle(document.documentElement).getPropertyValue('--site-bg').trim() || '#e7e3db'
    this.renderer.setClearColor(backdrop)
    this.canvas = this.renderer.domElement
    this.canvas.setAttribute('aria-label', `Інтерактивна 3D-модель: ${DEVICES[device].name}`)
    this.canvas.setAttribute('role', 'img')
    host.prepend(this.canvas)

    this.scene.background = new THREE.Color(backdrop)
    this.scene.fog = new THREE.Fog(backdrop, 24, 55)

    this.buildLights()
    this.bench.add(buildBench())
    this.scene.add(this.bench)
    this.buildMarker()
    this.scene.add(this.marker)
    this.scene.updateMatrixWorld(true)

    this.camera.aspect = Math.max(.4, host.clientWidth / Math.max(1, host.clientHeight))
    this.viewTarget.set(0, .2, 0)
    this.camera.position.set(2.1, 1.8, 2.9)
    this.camera.lookAt(this.viewTarget)

    this.controls = new OrbitControls(this.camera, this.canvas)
    this.controls.target.copy(this.viewTarget)
    this.controls.enableDamping = true
    this.controls.dampingFactor = .08
    this.controls.enablePan = false
    this.controls.minDistance = 2.2
    this.controls.maxDistance = 11
    this.controls.minPolarAngle = .35
    this.controls.maxPolarAngle = 1.45
    this.controls.autoRotateSpeed = .6
    this.drag = new PartDrag(host, this.canvas, this.scene, this.camera, this.controls, () => {
      const s = peri.get()
      if (!this.model || !this.ready || !['ram', 'hdd', 'ssd', 'usb', 'microsd'].includes(s.device) || !['strip', 'build'].includes(s.phase)) return []
      return [...this.model.rigs].filter(([id]) => s.phase === 'strip' ? !s.strip.includes(id) : !s.build.includes(id)).map(([id, rig]) => ({ id, object: rig.group, destination: s.phase === 'strip' ? rig.offset.clone() : new THREE.Vector3() }))
    }, id => {
      const removing = peri.get().phase === 'strip'
      const accepted = peri.pick(id)
      const rig = this.model?.rigs.get(id)
      if (accepted && rig) rig.progress = removing ? 1 : 0
      return accepted
    }, text => peri.dragError(text))

    this.canvas.addEventListener('pointerdown', this.downHandler)
    this.canvas.addEventListener('pointerup', this.upHandler)
    this.canvas.addEventListener('pointermove', this.moveHandler)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(host)
    this.resize()

    ;(window as unknown as { __PERI__: unknown }).__PERI__ = {
      read: () => this.diagnostics(),
      boxes: () => this.motionSnapshot(),
      pickAt: (x: number, y: number) => this.pickAt(x, y),
      stats: () => this.stats()
    }
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.tick)

    if (typeof IntersectionObserver === 'function') {
      this.io = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) this.startLoad()
      }, { rootMargin: '120px' })
      this.io.observe(host)
      this.viewIo = new IntersectionObserver(entries => {
        this.inView = entries.some(entry => entry.isIntersecting)
      }, { threshold: 0 })
      this.viewIo.observe(host)
      setTimeout(() => this.startLoad(), 2500)
    } else {
      this.startLoad()
    }
  }

  startLoad() {
    if (this.started) return
    this.started = true
    this.io?.disconnect()
    void this.load()
  }

  private setReady(value: boolean) {
    if (this.ready === value) return
    this.ready = value
    this.onReady?.(value)
  }

  async load() {
    const token = ++this.loadToken
    const device = this.device
    const variant = this.variant
    this.loading = true
    this.setReady(false)
    try {
      const model = await loadDevice(device, variant)
      if (token !== this.loadToken || this.disposed) {
        disposeObject(model.root)
        return
      }
      if (this.model) {
        this.scene.remove(this.model.root)
        disposeObject(this.model.root)
      }
      this.model = model
      this.scene.add(model.root)
      this.canvas.setAttribute('aria-label', `Інтерактивна 3D-модель: ${DEVICES[device].name}`)
      this.measureModel()
      this.frameKey = ''
      this.framePhase = ''
      this.updateFraming()
      this.homeCamera()
      this.controls.target.copy(this.viewTarget)
      this.controls.autoRotate = false
      this.loading = false
      this.setReady(true)
    } catch (error) {
      if (token !== this.loadToken || this.disposed) return
      this.loading = false
      console.error('Device model failed to load', error)
      this.onError?.()
    }
  }

  stats() {
    const info = this.renderer.info
    return {
      ready: this.ready,
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? 0,
      device: this.device,
      variant: this.variant,
      lowTier: lowTier()
    }
  }

  buildLights() {
    const hemi = new THREE.HemisphereLight('#fff8ec', '#8a8f80', 4.2)
    const key = new THREE.DirectionalLight('#fff3df', 4.6)
    key.position.set(-4, 9, 6)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.camera.left = -8; key.shadow.camera.right = 8
    key.shadow.camera.top = 8; key.shadow.camera.bottom = -8
    key.shadow.camera.near = 1; key.shadow.camera.far = 30
    key.shadow.normalBias = .02; key.shadow.bias = -.0002
    const fill = new THREE.PointLight('#f4eee2', 20, 20, 2)
    fill.position.set(2.8, 3.6, 4.2)
    this.scene.add(hemi, key, fill)
  }

  buildMarker() {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(.22, .018, 8, 32),
      new THREE.MeshBasicMaterial({ color: '#e0743c', transparent: true, opacity: .9, depthWrite: false, depthTest: false })
    )
    ring.rotation.x = Math.PI / 2
    ring.name = 'marker-ring'
    this.marker.add(ring)
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(.24, .34, 32),
      new THREE.MeshBasicMaterial({ color: '#e0743c', transparent: true, opacity: .18, side: THREE.DoubleSide, depthWrite: false, depthTest: false })
    )
    halo.rotation.x = Math.PI / 2
    halo.name = 'marker-halo'
    this.marker.add(halo)
    const hit = new THREE.Mesh(
      new THREE.CircleGeometry(.34, 24),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false, colorWrite: false })
    )
    hit.rotation.x = -Math.PI / 2
    hit.name = 'marker-hit'
    this.marker.add(hit)
    this.marker.visible = false
    this.marker.renderOrder = 12
  }

  rebuild(device: DeviceId, variant: string) {
    if (this.device === device && this.variant === variant) return
    if (this.model) {
      this.scene.remove(this.model.root)
      disposeObject(this.model.root)
      this.model = null
    }
    this.device = device
    this.variant = variant
    this.rigBoxes.clear()
    this.rigMeshBoxes.clear()
    this.staticBoxes = []
    this.separatePairs = []
    this.homeBox.makeEmpty()
    this.explodedBox.makeEmpty()
    this.frameKey = ''
    this.framePhase = ''
    void this.load()
  }

  measureModel() {
    if (!this.model) return
    this.model.root.updateMatrixWorld(true)
    const home = new THREE.Box3()
    const exploded = new THREE.Box3()
    this.rigBoxes.clear()
    this.rigMeshBoxes.clear()
    this.staticBoxes = []
    this.model.rigs.forEach((rig, id) => {
      const box = new THREE.Box3().setFromObject(rig.group)
      this.rigBoxes.set(id, box.clone())
      const position = rig.group.position
      const solids: THREE.Box3[] = []
      rig.group.traverse(object => {
        const mesh = object as THREE.Mesh
        if (!mesh.isMesh || mesh.userData.ignoreBounds || mesh.userData.decor) return
        const material = mesh.material as THREE.Material | THREE.Material[]
        if (!Array.isArray(material) && material.transparent && material.opacity === 0) return
        const stored = mesh.userData.solids as number[][] | undefined
        if (Array.isArray(stored)) {
          for (const raw of stored) {
            if (raw.length !== 6) continue
            solids.push(new THREE.Box3(new THREE.Vector3(raw[0], raw[1], raw[2]), new THREE.Vector3(raw[3], raw[4], raw[5])))
          }
          return
        }
        const geometry = mesh.geometry
        if (!geometry.boundingBox) geometry.computeBoundingBox()
        if (!geometry.boundingBox) return
        solids.push(geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld).translate(position.clone().negate()))
      })
      this.rigMeshBoxes.set(id, solids)
      home.union(box)
      exploded.union(box.clone().translate(rig.offset))
    })
    const ids = [...this.rigBoxes.keys()]
    this.separatePairs = []
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = this.rigBoxes.get(ids[i])
        const b = this.rigBoxes.get(ids[j])
        if (a && b && !boxesCut(a, ZERO, b, ZERO)) this.separatePairs.push([ids[i], ids[j]])
      }
    }
    this.model.root.children.forEach(child => {
      if (child.userData.pick || child.userData.ignoreBounds || child.userData.decor || child instanceof THREE.Group) return
      if (!(child instanceof THREE.Mesh)) return
      const material = child.material as THREE.Material
      if (material.transparent && material.opacity === 0) return
      const stored = child.userData.solids as number[][] | undefined
      if (Array.isArray(stored)) {
        for (const raw of stored) {
          if (raw.length !== 6) continue
          const box = new THREE.Box3(new THREE.Vector3(raw[0], raw[1], raw[2]), new THREE.Vector3(raw[3], raw[4], raw[5]))
          this.staticBoxes.push(box)
          home.union(box)
          exploded.union(box)
        }
        return
      }
      const box = new THREE.Box3().setFromObject(child)
      this.staticBoxes.push(box.clone())
      home.union(box)
      exploded.union(box)
    })
    this.homeBox.copy(home)
    this.explodedBox.copy(exploded)
  }

  currentBox() {
    const state = peri.get()
    const open = state.phase === 'strip' || state.phase === 'build'
    const box = new THREE.Box3()
    if (!this.model) return box
    if (!open) {
      box.copy(this.homeBox)
      return box
    }
    this.model.rigs.forEach((rig, id) => {
      const source = this.rigBoxes.get(id)
      if (!source) return
      const out = state.phase === 'strip' ? state.strip.includes(id) : !state.build.includes(id)
      box.union(out ? source.clone().translate(rig.offset) : source)
    })
    this.staticBoxes.forEach(item => box.union(item))
    return box
  }

  homeCamera() {
    this.camera.position.copy(this.viewTarget).addScaledVector(this.viewDir, this.distance)
  }

  updateFraming() {
    const width = Math.max(1, this.host.clientWidth)
    const height = Math.max(1, this.host.clientHeight)
    const narrow = width < 760
    this.camera.aspect = width / height
    if (!this.model) {
      this.camera.fov = narrow ? 52 : 40
      this.camera.setViewOffset(width, height, 0, 0, width, height)
      return
    }
    const phase = peri.get().phase
    const open = phase === 'strip' || phase === 'build' || phase === 'test'
    const box = this.currentBox()
    this.camera.fov = narrow ? 52 : 40
    this.camera.aspect = width / height
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    this.viewTarget.copy(center)
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    const fillWidth = narrow ? (open ? .8 : .72) : (open ? .44 : .4)
    const fillHeight = narrow ? (open ? .3 : .34) : (open ? .66 : .58)
    const horizontal = Math.hypot(size.x, size.z)
    const byWidth = horizontal / (2 * tan * this.camera.aspect * fillWidth)
    const byHeight = size.y / (2 * tan * fillHeight)
    this.distance = Math.max(byWidth, byHeight, narrow ? 2.4 : 3.2)
    const direction = this.model.camera.clone().sub(this.model.target).normalize()
    this.viewDir.copy(direction)
    const focusX = narrow ? .5 : .72
    const focusY = narrow ? (open ? .24 : .7) : .5
    this.camera.setViewOffset(width, height, -(focusX - .5) * width, -(focusY - .5) * height, width, height)
  }

  resize() {
    const width = Math.max(1, this.host.clientWidth)
    const height = Math.max(1, this.host.clientHeight)
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.updateFraming()
    this.homeCamera()
    this.controls.target.copy(this.viewTarget)
  }

  pickId(event: PointerEvent) {
    if (!this.model) return null
    const rect = this.canvas.getBoundingClientRect()
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
    this.ray.setFromCamera(this.pointer, this.camera)
    const expected = this.targetPart()
    if (expected) {
      const rig = this.model.rigs.get(expected)
      if (rig && this.ray.intersectObject(rig.group, true).length) return expected
      if (this.marker.visible && this.ray.intersectObjects(this.marker.children, false).length) return expected
    }
    const hit = this.ray.intersectObjects(this.model.picks, false)[0]
    if (!hit) return null
    let node: THREE.Object3D | null = hit.object
    while (node && !node.userData.pick) node = node.parent
    return node ? String(node.userData.pick) : null
  }

  pickAt(x: number, y: number) {
    return this.pickId({ clientX: x, clientY: y } as PointerEvent)
  }

  downHandler = (event: PointerEvent) => {
    this.down = { x: event.clientX, y: event.clientY, id: event.pointerId }
  }

  upHandler = (event: PointerEvent) => {
    if (event.pointerId !== this.down.id) return
    const moved = Math.hypot(event.clientX - this.down.x, event.clientY - this.down.y)
    this.down.id = -1
    if (moved > HIT_SLOP) return
    const state = peri.get()
    if (state.phase !== 'strip' && state.phase !== 'build') return
    const id = this.pickId(event)
    if (id) peri.pick(id)
  }

  moveHandler = (event: PointerEvent) => {
    const state = peri.get()
    const active = state.phase === 'strip' || state.phase === 'build'
    this.canvas.style.cursor = active && this.pickId(event) ? 'pointer' : ''
  }

  tick = (now: number) => {
    if (this.disposed) return
    const dt = Math.min(.05, Math.max(0, (now - this.last) / 1000))
    this.last = now
    if (document.hidden || !this.inView) {
      this.frame = requestAnimationFrame(this.tick)
      return
    }
    if (this.model && !this.loading) {
      if (!this.drag.held) this.sync(dt)
      this.drag.update()
      this.controls.update()
      this.renderer.render(this.scene, this.camera)
    }
    this.frame = requestAnimationFrame(this.tick)
  }

  targetPart() {
    const state = peri.get()
    if (state.phase === 'strip') return nextStripPart(state)
    if (state.phase === 'build') return nextBuildPart(state)
    return null
  }

  sync(dt: number) {
    const state = peri.get()
    if (state.device !== this.device || state.variant !== this.variant) this.rebuild(state.device, state.variant)
    if (!this.model) return
    const frameKey = `${state.phase}:${state.strip.length}:${state.build.length}`
    if (frameKey !== this.frameKey) {
      const reset = state.phase !== this.framePhase
      this.frameKey = frameKey
      this.framePhase = state.phase
      this.updateFraming()
      if (reset) {
        this.homeCamera()
      } else {
        const dir = this.camera.position.clone().sub(this.controls.target)
        if (dir.lengthSq() > 0) {
          dir.normalize()
          this.camera.position.copy(this.viewTarget).addScaledVector(dir, this.distance)
        } else {
          this.homeCamera()
        }
      }
      this.controls.target.copy(this.viewTarget)
    }
    this.model.sync(state, dt, performance.now())
    this.controls.autoRotate = state.phase === 'test'
    this.controls.enabled = state.phase !== 'intro' || state.device === this.device

    const targetId = this.targetPart()
    if (targetId !== this.highlight) {
      this.highlight = targetId
      this.marker.visible = Boolean(targetId)
    }
    if (targetId) {
      const rig = this.model.rigs.get(targetId)
      if (rig) {
        this.scene.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(rig.group)
        const center = box.getCenter(new THREE.Vector3())
        const size = box.getSize(new THREE.Vector3())
        const scale = Math.max(.6, Math.min(3.2, Math.max(size.x, size.z) * .75))
        const top = box.max.y + .07
        this.marker.position.set(center.x, top, center.z)
        const pulse = 1 + Math.sin(performance.now() / 260) * .08
        const ring = this.marker.getObjectByName('marker-ring')
        const halo = this.marker.getObjectByName('marker-halo')
        const hit = this.marker.getObjectByName('marker-hit')
        if (ring) ring.scale.setScalar(scale * pulse)
        if (halo) halo.scale.setScalar(scale * (1.15 + Math.sin(performance.now() / 340) * .1))
        if (hit) hit.scale.setScalar(scale * 1.15)
        this.marker.rotation.y += dt * .8
      }
    }
  }

  project(world: THREE.Vector3) {
    const point = world.clone().project(this.camera)
    const rect = this.host.getBoundingClientRect()
    return { x: rect.left + (point.x * .5 + .5) * rect.width, y: rect.top + (-point.y * .5 + .5) * rect.height }
  }

  partCuts() {
    const cuts: string[] = []
    if (!this.model) return cuts
    for (const [a, b] of this.separatePairs) {
      const rigA = this.model.rigs.get(a)
      const rigB = this.model.rigs.get(b)
      if (!rigA || !rigB) continue
      const listA = this.rigMeshBoxes.get(a) ?? []
      const listB = this.rigMeshBoxes.get(b) ?? []
      search: for (const solidA of listA) {
        for (const solidB of listB) {
          if (boxesCut(solidA, rigA.group.position, solidB, rigB.group.position)) {
            cuts.push(`${a}/${b}`)
            break search
          }
        }
      }
    }
    return cuts
  }

  motionSnapshot() {
    const state = peri.get()
    const boxes: Record<string, { min: number[]; max: number[] }> = {}
    if (!this.model) return { boxes, motion: {}, settled: true, phase: state.phase, cuts: [] }
    const motion: Record<string, number> = {}
    let settled = true
    this.model?.rigs.forEach((rig, id) => {
      const home = this.rigBoxes.get(id)
      const box = home
        ? home.clone().translate(rig.group.position)
        : new THREE.Box3().setFromObject(rig.group)
      boxes[id] = { min: box.min.toArray(), max: box.max.toArray() }
      motion[id] = rig.progress
      const target = state.phase === 'strip' && state.strip.includes(id)
        ? 1
        : state.phase === 'build' && !state.build.includes(id) ? 1 : 0
      if (Math.abs(rig.progress - target) > .004) settled = false
    })
    return { boxes, motion, settled, phase: state.phase, cuts: this.partCuts() }
  }

  diagnostics() {
    this.scene.updateMatrixWorld(true)
    const state = peri.get()
    const keyboardLegends: { castShadow: boolean; receiveShadow: boolean; side: number; vertices: number }[] = []
    if (this.device === 'keyboard') this.model?.rigs.get('keycaps')?.group.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      if (materials.every(material => material.transparent)) keyboardLegends.push({ castShadow: object.castShadow, receiveShadow: object.receiveShadow, side: materials[0].side, vertices: object.geometry.attributes.position.count })
    })
    const targets: Record<string, { x: number; y: number }> = {}
    const boxes: Record<string, { min: number[]; max: number[] }> = {}
    const homeBoxes: Record<string, { min: number[]; max: number[] }> = {}
    const motion: Record<string, number> = {}
    let settled = true
    this.model?.rigs.forEach((rig, id) => {
      const home = this.rigBoxes.get(id)
      const box = home
        ? home.clone().translate(rig.group.position)
        : new THREE.Box3().setFromObject(rig.group)
      targets[id] = this.project(box.getCenter(new THREE.Vector3()))
      boxes[id] = { min: box.min.toArray(), max: box.max.toArray() }
      const homeBox = this.rigBoxes.get(id)
      if (homeBox) homeBoxes[id] = { min: homeBox.min.toArray(), max: homeBox.max.toArray() }
      motion[id] = rig.progress
      const target = state.phase === 'strip' && state.strip.includes(id)
        ? 1
        : state.phase === 'build' && !state.build.includes(id) ? 1 : 0
      if (Math.abs(rig.progress - target) > .004) settled = false
    })
    const visibleBox = new THREE.Box3()
    for (const box of Object.values(boxes)) visibleBox.union(new THREE.Box3(new THREE.Vector3(...box.min), new THREE.Vector3(...box.max)))
    const projectedBounds = []
    if (!visibleBox.isEmpty()) {
      for (const x of [visibleBox.min.x, visibleBox.max.x]) for (const y of [visibleBox.min.y, visibleBox.max.y]) for (const z of [visibleBox.min.z, visibleBox.max.z]) {
        projectedBounds.push(this.project(new THREE.Vector3(x, y, z)))
      }
    }
    return {
      keyboardLegends,
      drag: this.drag.diagnostics(),
      projectedBounds,
      state: structuredClone(state),
      device: this.device,
      variant: this.variant,
      ready: this.ready,
      phase: state.phase,
      next: this.targetPart(),
      drawCalls: this.renderer.info.render.calls,
      targets,
      boxes,
      homeBoxes,
      motion,
      cuts: this.partCuts(),
      settled,
      questions: questionsOf(DEVICES[this.device], this.variant),
      devices: DEVICE_IDS,
      marker: this.marker.visible ? this.project(this.marker.position) : null
    }
  }

  dispose() {
    this.drag.dispose()
    this.disposed = true
    this.loadToken++
    this.io?.disconnect()
    this.viewIo?.disconnect()
    cancelAnimationFrame(this.frame)
    this.ro.disconnect()
    this.canvas.removeEventListener('pointerdown', this.downHandler)
    this.canvas.removeEventListener('pointerup', this.upHandler)
    this.canvas.removeEventListener('pointermove', this.moveHandler)
    this.controls.dispose()
    this.scene.traverse(object => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.Line)) return
      object.geometry.dispose()
      const list = Array.isArray(object.material) ? object.material : [object.material]
      list.forEach(material => {
        Object.values(material).forEach(value => { if (value instanceof THREE.Texture) value.dispose() })
        material.dispose()
      })
    })
    this.renderer.dispose()
    this.canvas.remove()
    const holder = window as unknown as { __PERI__?: unknown }
    delete holder.__PERI__
  }
}

function disposeObject(root: THREE.Object3D) {
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    object.geometry.dispose()
    const list = Array.isArray(object.material) ? object.material : [object.material]
    list.forEach(material => {
      Object.values(material).forEach(value => { if (value instanceof THREE.Texture) value.dispose() })
      material.dispose()
    })
  })
}
