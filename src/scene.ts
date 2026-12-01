import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { PART_IDS, PORTS, PORT_IDS, WIRES, WIRE_IDS, COLORS, ASSEMBLY, CAMERA, DESK, TOWER, WORK, WORK_IDS, KIT_KEYS, partRest, partSize, partSlot } from './config'
import type { Kit, KitKey, PartId, PortId, Vec3, WorkId } from './config'
import { lab, portAvailable } from './state'
import type { LabState } from './state'
import { box, createBase, createDesk, createMouse, createPart, createWorkstation, label, materials } from './models'
import { TOUR } from './learn'
import { sound } from './audio'

const SHARED_MATERIALS = new Set<THREE.Material>(Object.values(materials))
// Rebuilt models own their geometries and label textures; shared materials from
// the models module must survive because every other part still uses them.
function disposeTree(root: THREE.Object3D) {
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.LineSegments)) return
    o.geometry.dispose()
    const list = Array.isArray(o.material) ? o.material : [o.material]
    for (const m of list) {
      if (SHARED_MATERIALS.has(m)) continue
      Object.values(m).forEach(value => { if (value instanceof THREE.Texture) value.dispose() })
      m.dispose()
    }
  })
  root.removeFromParent()
}

const ZONE_LABEL_SHIFT: Record<WorkId, [number, number]> = {
  monitor: [0, -38], keyboard: [0, 20], mouse: [40, 24],
  speakerL: [-48, -14], speakerR: [48, -14]
}

const IDENTITY = new THREE.Quaternion()
const QUALITY_KEY = 'schema-quality'
const DPR_CAPS = [1.5, 1.25, 1]
const SHADOW_SIZES = [2048, 1024, 512]

export class LabScene {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(38, 1, .1, 200)
  controls: OrbitControls
  workshop = new THREE.Group()
  workmat = new THREE.Group()
  tower = new THREE.Group()
  caseBase: THREE.Group | null = null
  variants = lab.get().variants
  kitKey = KIT_KEYS.map(key => lab.get().variants[key]).join('|')
  desk = new THREE.Group()
  workstation: THREE.Group
  workItems = {} as Record<WorkId, THREE.Group>
  workZones = {} as Record<WorkId, THREE.LineSegments>
  chair: THREE.Object3D | null = null
  workGuide: THREE.Object3D | null = null
  workGuideLabel: THREE.Object3D | null = null
  workDrag: { id: WorkId; offset: THREE.Vector3; x: number; y: number; moved: boolean } | null = null
  monitorOn: THREE.Object3D | null = null
  monitorOff: THREE.Object3D | null = null
  stationLed: THREE.MeshStandardMaterial | null = null
  rim = new THREE.DirectionalLight('#fff2da', 0)
  parts = {} as Record<PartId, THREE.Group>
  bodies = {} as Record<PartId, THREE.Group>
  restPose = {} as Record<PartId, { position: THREE.Vector3; quaternion: THREE.Quaternion }>
  targets = {} as Record<PartId, THREE.LineSegments>
  highlightBox: THREE.LineSegments
  highlightMaterial = new THREE.LineBasicMaterial({ color: COLORS.orange, transparent: true, opacity: .7, depthTest: false })
  cableGroup = new THREE.Group()
  cableGhost: THREE.Mesh | null = null
  ray = new THREE.Raycaster()
  pointer = new THREE.Vector2()
  drag: { id: PartId; offset: THREE.Vector3; x: number; y: number; moved: boolean } | null = null
  wireDrag: { id: PortId; x: number; y: number; moved: boolean } | null = null
  wireEnd = new THREE.Vector3()
  frame = 0
  last = 0
  epoch = 0
  lastWires = ''
  lastPhase = ''
  lastInstalled = ''
  lastPower = 'off'
  disposed = false
  uiObserver?: MutationObserver
  quality = 0
  slowFrames = 0
  slowEMA = 0
  shadowDirty = true
  lastGhostT = 0
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches
  cameraTo = new THREE.Vector3()
  targetTo = new THREE.Vector3()
  cameraMoving = false
  ambient = new THREE.HemisphereLight('#fff9ed', '#888b86', 1.6)
  sun = new THREE.DirectionalLight('#fff8e8', 2.2)
  bootElapsed = 0
  bootEpoch = 0
  bootDone = false
  fans: { object: THREE.Object3D; axis: 'x' | 'y' | 'z'; direction: number }[] = []
  led: THREE.MeshStandardMaterial | null = null
  unsubscribe?: () => void
  onDispose?: () => void

  constructor(public host: HTMLElement) {
    try { const saved = Number(localStorage.getItem(QUALITY_KEY)); if (saved >= 1 && saved <= 2) this.quality = saved } catch { /* private mode */ }
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.dprCap()))
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1
    const backdrop = getComputedStyle(document.documentElement).getPropertyValue('--site-bg').trim() || '#e7e3db'
    this.renderer.setClearColor(backdrop)
    host.prepend(this.renderer.domElement)
    const env = new RoomEnvironment(); const pmrem = new THREE.PMREMGenerator(this.renderer)
    const envTarget = pmrem.fromScene(env, .04); this.scene.environment = envTarget.texture; this.scene.environmentIntensity = .42
    env.dispose(); pmrem.dispose()
    this.onDispose = () => envTarget.dispose()
    this.scene.background = new THREE.Color(backdrop)
    this.scene.fog = new THREE.Fog(backdrop, 28, 70)
    this.scene.add(this.ambient, this.sun)
    this.sun.position.set(-3, 12, 5); this.sun.castShadow = true
    this.sun.shadow.mapSize.set(this.shadowSize(), this.shadowSize())
    // The scene is mostly static; re-render the shadow map only on motion.
    this.sun.shadow.autoUpdate = false
    this.sun.shadow.camera.left = -11; this.sun.shadow.camera.right = 11; this.sun.shadow.camera.top = 11; this.sun.shadow.camera.bottom = -11
    this.sun.shadow.normalBias = .025; this.sun.shadow.bias = -.00015; this.sun.shadow.blurSamples = 12
    const fill = new THREE.DirectionalLight('#e5eff1', 1.1); fill.position.set(5, 6, -5); this.scene.add(fill)
    this.rim.position.set(-5, 8, -7); this.scene.add(this.rim)

    const desk = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ color: COLORS.desk, roughness: .92 }))
    desk.rotation.x = -Math.PI / 2; desk.receiveShadow = true; this.workshop.add(desk)
    const mat = this.workmat
    box(mat, [13.2, .045, 13.8], [-2.2, -.005, 1.3], new THREE.MeshStandardMaterial({ color: '#bdbbb0', roughness: .96 }), .17)
    const lineMat = new THREE.LineBasicMaterial({ color: '#aeafa3', transparent: true, opacity: .23 })
    const vertices: number[] = []
    for (let x = -8.7; x <= 4.3; x += .55) vertices.push(x, .023, -5.5, x, .023, 8.1)
    for (let z = -5.5; z <= 8.1; z += .55) vertices.push(-8.8, .023, z, 4.4, .023, z)
    mat.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)), lineMat))
    label(mat, 'SCHEMA / PC WORKSHOP', [-4.1, .03, 7.9], 2.7, '#7c8074')
    label(mat, 'PC-01 — ARCHITECTURE LAB', [-3.9, .03, -5.25], 2.6, '#7c8074')
    this.workshop.add(mat)
    this.workstation = createWorkstation(this.variants); this.workstation.visible = false
    this.desk = createDesk()
    this.tower.name = 'tower'
    this.tower.position.set(TOWER.position[0], DESK.top + 2.9 * TOWER.scale, TOWER.position[1])
    this.tower.rotation.set(0, Math.PI / 2, Math.PI / 2)
    this.tower.scale.setScalar(TOWER.scale)
    this.caseBase = createBase(this.variants.case)
    this.tower.add(this.caseBase, this.cableGroup)
    this.scene.add(this.workshop, this.desk, this.tower, this.workstation)
    this.tower.updateMatrixWorld(true)
    const towerQ = this.tower.getWorldQuaternion(new THREE.Quaternion())
    for (const id of PART_IDS) {
      const { at, euler } = partRest(this.variants, id)
      this.restPose[id] = {
        position: this.tower.worldToLocal(new THREE.Vector3(...at)),
        quaternion: towerQ.clone().invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...euler)))
      }
      const [x, y, z] = partSlot(this.variants, id), [w, h, d] = partSize(this.variants, id)
      this.slotVec[id] = new THREE.Vector3(x, y, z)
      this.partBounds[id] = new THREE.Box3(new THREE.Vector3(x - w / 2, y - h / 2, z - d / 2), new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2))
    }
    this.monitorOn = this.workstation.getObjectByName('monitorScreenOn') ?? null
    this.monitorOff = this.workstation.getObjectByName('monitorScreenOff') ?? null
    const stationLed = this.workstation.getObjectByName('monitorLed') as THREE.Mesh | undefined
    this.stationLed = stationLed ? stationLed.material as THREE.MeshStandardMaterial : null
    this.chair = this.workstation.getObjectByName('chair') ?? null
    this.workGuide = this.workstation.getObjectByName('workGuide') ?? null
    this.workGuideLabel = this.workstation.getObjectByName('workGuideLabel') ?? null
    for (const id of WORK_IDS) {
      const group = this.workstation.getObjectByName(id)
      if (group instanceof THREE.Group) this.workItems[id] = group
      const [w, d] = WORK[id].footprint
      const zone = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(w, .01, d)),
        new THREE.LineBasicMaterial({ color: COLORS.orange, transparent: true, opacity: .35, depthTest: false })
      )
      zone.position.set(WORK[id].target[0], DESK.top + .04, WORK[id].target[2])
      zone.visible = false; zone.renderOrder = 9
      this.workZones[id] = zone; this.scene.add(zone)
    }

    const unit = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1))
    this.highlightBox = new THREE.LineSegments(unit, this.highlightMaterial)
    this.highlightBox.visible = false; this.highlightBox.renderOrder = 12
    this.tower.add(this.highlightBox)

    for (const id of PART_IDS) {
      const group = new THREE.Group()
      group.position.copy(this.restPose[id].position)
      group.quaternion.copy(this.restPose[id].quaternion)
      const body = createPart(id, this.variants); group.add(body)
      this.parts[id] = group; this.bodies[id] = body; this.tower.add(group)
      const edge = new THREE.EdgesGeometry(new THREE.BoxGeometry(...partSize(this.variants, id)))
      const target = new THREE.LineSegments(edge, new THREE.LineBasicMaterial({ color: COLORS.orange, transparent: true, opacity: .8, depthTest: false }))
      target.position.set(...partSlot(this.variants, id)); target.visible = false; target.renderOrder = 10; this.targets[id] = target; this.tower.add(target)
    }
    const led = this.scene.getObjectByName('powerLed') as THREE.Mesh | undefined
    this.led = led ? led.material as THREE.MeshStandardMaterial : null
    this.collectFans()

    const canvas = this.renderer.domElement
    canvas.setAttribute('aria-label', 'Інтерактивна 3D-збірка комп’ютера'); canvas.setAttribute('role', 'img')
    canvas.addEventListener('pointerdown', this.down, true)
    window.addEventListener('pointermove', this.move)
    window.addEventListener('pointerup', this.up)
    window.addEventListener('pointercancel', this.cancelPointer)
    window.addEventListener('keydown', this.key)
    host.addEventListener('pointerdown', this.portDown)
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true; this.controls.dampingFactor = .075
    this.controls.minDistance = 3.2; this.controls.maxDistance = 42
    this.controls.minPolarAngle = .18; this.controls.maxPolarAngle = 1.32
    this.controls.enablePan = false; this.controls.touches.ONE = THREE.TOUCH.ROTATE; this.controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE
    this.controls.addEventListener('start', this.stopCamera)
    // OrbitControls moves the camera on its own; without marking the frame dirty
    // the canvas kept the old image while the user rotated, which read as a freeze.
    this.controls.addEventListener('change', this.orbitChange)
    this.resetCamera(true)
    window.addEventListener('resize', this.resize); this.resize()
    document.addEventListener('visibilitychange', this.visible)
    this.unsubscribe = lab.subscribe(() => this.syncSound())
    this.uiObserver = new MutationObserver(() => { this.dirty = true })
    this.uiObserver.observe(host, { childList: true, subtree: true })
    this.frame = requestAnimationFrame(this.animate)
    ;(window as unknown as { __SCHEMA__: unknown }).__SCHEMA__ = { read: () => this.diagnostics() }
  }
  syncSound() {
    const s = lab.get()
    sound.update(s.sound, s.power !== 'off')
  }
  collectFans() {
    this.fans = []
    for (const [name, axis, direction] of [['fanRotor', 'y', 1], ['gpuFanA', 'y', 1], ['gpuFanB', 'y', -1], ['psuFan', 'y', 1], ['caseFanRotor', 'z', 1]] as const) {
      const object = this.scene.getObjectByName(name)
      if (object) this.fans.push({ object, axis, direction })
    }
  }
  applyKit(next: Kit) {
    const prev = this.variants
    this.variants = next
    const changed = (key: KitKey) => prev[key] !== next[key]
    // The side panel looks different per case, so a case swap has to rebuild it too.
    if (changed('case')) { this.rebuildCase(); this.rebuildPart('panel') }
    for (const id of ['cooler', 'gpu'] as const) if (changed(id)) this.rebuildPart(id)
    if (changed('mouse')) this.rebuildMouse()
    this.collectFans()
    this.shadowDirty = true; this.dirty = true
  }
  rebuildCase() {
    if (this.caseBase) disposeTree(this.caseBase)
    this.caseBase = createBase(this.variants.case)
    this.tower.add(this.caseBase)
    const led = this.scene.getObjectByName('powerLed') as THREE.Mesh | undefined
    this.led = led ? led.material as THREE.MeshStandardMaterial : null
  }
  rebuildPart(id: 'cooler' | 'gpu' | 'panel') {
    const group = this.parts[id]
    disposeTree(this.bodies[id])
    const body = createPart(id, this.variants); group.add(body); this.bodies[id] = body
    const [x, y, z] = partSlot(this.variants, id), size = partSize(this.variants, id)
    this.slotVec[id].set(x, y, z)
    this.partBounds[id].set(
      new THREE.Vector3(x - size[0] / 2, y - size[1] / 2, z - size[2] / 2),
      new THREE.Vector3(x + size[0] / 2, y + size[1] / 2, z + size[2] / 2)
    )
    const target = this.targets[id]
    target.geometry.dispose()
    target.geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(...size))
    target.position.set(x, y, z)
    const { at, euler } = partRest(this.variants, id)
    const towerQ = this.tower.getWorldQuaternion(new THREE.Quaternion())
    this.restPose[id] = {
      position: this.tower.worldToLocal(new THREE.Vector3(...at)),
      quaternion: towerQ.invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...euler)))
    }
    group.position.copy(this.restPose[id].position)
    group.quaternion.copy(this.restPose[id].quaternion)
  }
  rebuildMouse() {
    const old = this.workItems.mouse
    if (!old) return
    const mouse = createMouse(this.variants.mouse)
    mouse.position.copy(old.position); mouse.rotation.copy(old.rotation); mouse.visible = old.visible
    this.workstation.add(mouse)
    disposeTree(old)
    this.workItems.mouse = mouse
  }
  resetCamera(immediate = false) {
    const s = lab.get()
    if (s.lesson !== null) { this.focusChapter(s.lesson, immediate); return }
    this.resetToPhase(immediate)
  }
  resetToPhase(immediate = false) {
    const w = this.host.clientWidth, h = this.host.clientHeight
    // Portrait tablets use the wide intro shot too: the desktop framing crops
    // half the tower sideways at those aspect ratios.
    const portraitTablet = w <= 1100 && h > w * 1.1
    const s = lab.get(); const narrow = w < 760 || (s.phase === 'intro' && portraitTablet)
    const view = s.phase === 'intro' ? CAMERA.intro
      : s.screen ? CAMERA.screen
      : s.power !== 'off' ? CAMERA.powered
      : s.phase === 'workplace' ? CAMERA.workplace
      : s.phase === 'teardown' ? CAMERA.workplace
      : CAMERA.assemble
    const [cx, cy, cz] = narrow ? view.mobile : view.camera
    const target = narrow && view.mobileTarget ? view.mobileTarget : view.target
    const shift = s.screen && !narrow ? 1.7 : 0
    this.cameraTo.set(cx + shift, cy, cz)
    this.targetTo.set(target[0] + shift, target[1], target[2])
    this.camera.fov = s.phase === 'intro' ? narrow ? 47 : 33 : s.screen ? 46 : narrow && s.phase === 'assembly' ? 50 : narrow && (s.phase === 'workplace' || s.phase === 'teardown') ? 48 : 42
    if (s.phase === 'intro' && !narrow && s.lesson === null) this.clearHeroColumn()
    this.camera.updateProjectionMatrix()
    if (immediate || this.reduced) { this.camera.position.copy(this.cameraTo); this.controls.target.copy(this.targetTo); this.cameraMoving = false }
    else this.cameraMoving = true
    this.controls.update()
  }
  focusChapter(index: number, immediate = false) {
    const chapter = TOUR[index]
    if (!chapter || !chapter.focus.length) { this.resetToPhase(immediate); return }
    this.camera.fov = this.host.clientWidth < 760 ? 50 : 40
    this.camera.updateProjectionMatrix()
    const box = new THREE.Box3()
    for (const name of chapter.focus) {
      if (name.startsWith('part:')) {
        const id = name.slice(5) as PartId
        const point = this.tower.localToWorld(new THREE.Vector3(...partSlot(this.variants, id)))
        const half = new THREE.Vector3(...partSize(this.variants, id)).multiplyScalar(.5 * TOWER.scale)
        box.expandByPoint(point.clone().add(half)); box.expandByPoint(point.clone().sub(half))
      } else {
        const point = this.anchor(name)
        box.expandByPoint(point.clone().setY(point.y + .45)); box.expandByPoint(point.clone().setY(point.y - .75))
      }
    }
    const zones = chapter.focus.every(name => name.startsWith('zone:'))
    const center = box.getCenter(new THREE.Vector3())
    if (!zones) {
      // Keep the highlighted part near the middle so the whole case stays in frame.
      const towerY = this.tower.getWorldPosition(new THREE.Vector3()).y
      center.y = THREE.MathUtils.clamp(center.y, towerY - .2, towerY + .2)
    }
    const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, .42)
    const distance = THREE.MathUtils.clamp(radius / Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * 1.45, 10.2, 20)
    // Keep the angle the teacher is already looking from so switching chapters
    // never spins the camera back to a fixed side.
    const offset = this.camera.position.clone().sub(this.controls.target)
    const flat = Math.hypot(offset.x, offset.z)
    const fallback = this.cameraTo.clone().sub(this.targetTo)
    const azimuth = flat > 1e-3 ? Math.atan2(offset.x, offset.z) : Math.atan2(fallback.x, fallback.z)
    let elevation = flat > 1e-3
      ? Math.atan2(offset.y, flat)
      : Math.atan2(fallback.y, Math.hypot(fallback.x, fallback.z))
    if (!Number.isFinite(elevation)) elevation = zones ? .7 : .28
    elevation = THREE.MathUtils.clamp(elevation, THREE.MathUtils.degToRad(zones ? 30 : 10), THREE.MathUtils.degToRad(zones ? 62 : 42))
    const direction = new THREE.Vector3(
      Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(azimuth) * Math.cos(elevation)
    )
    this.targetTo.copy(center)
    this.cameraTo.copy(center).addScaledVector(direction, distance)
    if (immediate || this.reduced) { this.camera.position.copy(this.cameraTo); this.controls.target.copy(this.targetTo); this.cameraMoving = false }
    else this.cameraMoving = true
    this.controls.update()
  }
  stopCamera = () => { this.cameraMoving = false }
  orbitChange = () => { this.orbitActive = true; this.dirty = true }
  // On the intro screen the hero copy owns the left column, so truck the camera
  // sideways until the nearest desk items clear it instead of sliding underneath.
  clearHeroColumn() {
    const w = this.host.clientWidth, h = this.host.clientHeight
    const safe = Math.max(430, w * .3)
    const probe = new THREE.PerspectiveCamera(this.camera.fov, w / h, .5, 60)
    probe.position.copy(this.cameraTo); probe.lookAt(this.targetTo); probe.updateMatrixWorld(true)
    const point = new THREE.Vector3(); let left = Infinity
    for (const id of WORK_IDS) {
      const [fw, fd] = WORK[id].footprint, [x, , z] = WORK[id].target
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        point.set(x + sx * fw / 2, DESK.top, z + sz * fd / 2).project(probe)
        left = Math.min(left, (point.x + 1) * w / 2)
      }
    }
    const deficit = safe - left
    if (deficit <= 0) return
    const forward = this.targetTo.clone().sub(this.cameraTo).normalize()
    const right = new THREE.Vector3(-forward.z, 0, forward.x).normalize()
    const focal = h / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)
    const [kx, , kz] = WORK.keyboard.target
    const depth = new THREE.Vector3(kx, DESK.top, kz).sub(this.cameraTo).dot(forward)
    const shift = Math.min(deficit, w * .22) * depth / focal
    this.cameraTo.addScaledVector(right, -shift); this.targetTo.addScaledVector(right, -shift)
  }
  dprCap() { return DPR_CAPS[this.quality] }
  shadowSize() { return Math.min(SHADOW_SIZES[this.quality], this.mobile ? 1024 : 2048) }
  applyQuality(tier: number) {
    this.quality = THREE.MathUtils.clamp(Math.round(tier), 0, 2)
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.dprCap()))
    if (this.sun.shadow.mapSize.x !== this.shadowSize()) {
      this.sun.shadow.mapSize.set(this.shadowSize(), this.shadowSize())
      this.sun.shadow.map?.dispose(); this.sun.shadow.map = null
    }
    this.shadowDirty = true
    this.dirty = true
    try { localStorage.setItem(QUALITY_KEY, String(this.quality)) } catch { /* private mode */ }
  }
  // Step down resolution and shadow detail when frames stay slow, so weak
  // laptop GPUs trade sharpness for a stable lesson instead of stuttering.
  adaptQuality(delta: number) {
    if (this.quality >= 2) return
    this.slowEMA = this.slowEMA ? this.slowEMA * .92 + delta * .08 : delta
    this.slowFrames = this.slowEMA > .042 ? this.slowFrames + 1 : 0
    if (this.slowFrames < 45) return
    this.slowFrames = 0; this.slowEMA = 0
    this.applyQuality(this.quality + 1)
  }
  resize = () => {
    const w = this.host.clientWidth, h = this.host.clientHeight
    this.mobile = w < 760
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.renderer.setSize(w, h)
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.dprCap()))
    this.resetCamera(true)
    this.dirty = true
  }
  visible = () => { this.dirty = true }
  setRay(x: number, y: number) {
    const b = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set((x - b.left) / b.width * 2 - 1, -(y - b.top) / b.height * 2 + 1)
    this.ray.setFromCamera(this.pointer, this.camera)
  }
  intersection(x: number, y: number, height: number) {
    this.setRay(x, y); return this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3())
  }
  facePoint(x: number, y: number, worldZ: number) {
    this.setRay(x, y)
    const hit = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -worldZ), new THREE.Vector3())
    return hit ? this.tower.worldToLocal(hit) : null
  }
  slotDepth(id: PartId) { return this.tower.localToWorld(new THREE.Vector3(...partSlot(this.variants, id))).z }
  down = (e: PointerEvent) => {
    const s = lab.get()
    if (e.button !== 0 || (s.phase !== 'assembly' && s.phase !== 'workplace' && s.phase !== 'teardown')) return
    this.setRay(e.clientX, e.clientY)
    const hits = this.ray.intersectObjects(this.scene.children, true)
    // Without slot hints, a touch on the case places the selected part where the student aims.
    if (e.pointerType === 'touch' && s.difficulty !== 'learn' && s.phase === 'assembly' && s.power === 'off' && s.selected && !s.installed.includes(s.selected) && !s.seating) {
      const onTower = hits.some(hit => {
        let object: THREE.Object3D | null = hit.object
        while (object) { if (object === this.tower) return true; object = object.parent }
        return false
      })
      if (onTower) {
        const point = this.facePoint(e.clientX, e.clientY, this.slotDepth(s.selected))
        if (point) { lab.attempt(s.selected, point.toArray() as Vec3); e.stopImmediatePropagation(); return }
      }
    }
    for (const hit of hits) {
      let obj: THREE.Object3D | null = hit.object
      while (obj) {
        if (obj.userData.control === 'power') {
          lab.power(); e.stopImmediatePropagation(); return
        }
        const work = obj.userData.workItem as WorkId | undefined
        if (work && (s.phase === 'workplace' || s.phase === 'teardown') && s.lesson === null) {
          if (s.phase === 'teardown') {
            if (s.power === 'off') lab.selectStow(work)
            e.stopImmediatePropagation(); return
          }
          if (s.power !== 'off') return
          if (s.selectedWork !== work) lab.selectWork(work)
          if (e.pointerType !== 'touch') {
            const point = this.intersection(e.clientX, e.clientY, DESK.top + .35)
            if (point) this.workDrag = { id: work, offset: this.workItems[work].position.clone().sub(point).setY(0), x: e.clientX, y: e.clientY, moved: false }
          }
          this.controls.enabled = false; this.cameraMoving = false; e.stopImmediatePropagation(); return
        }
        const id = obj.userData.part as PartId | undefined
        if (id && (s.phase === 'assembly' || s.phase === 'teardown') && s.lesson === null) {
          if (s.phase === 'teardown') {
            if (!s.installed.includes(id)) { e.stopImmediatePropagation(); return }
            if (s.power !== 'off' || e.pointerType === 'touch') { lab.inspect(id); e.stopImmediatePropagation(); return }
            const point = this.facePoint(e.clientX, e.clientY, this.slotDepth(id))
            if (point) this.drag = { id, offset: this.parts[id].position.clone().sub(point), x: e.clientX, y: e.clientY, moved: false }
            this.controls.enabled = false; this.cameraMoving = false; e.stopImmediatePropagation(); return
          }
          if (s.power !== 'off') return
          if (s.selected !== id) lab.select(id)
          if (!s.installed.includes(id) && !s.seating && e.pointerType !== 'touch') {
            const point = this.facePoint(e.clientX, e.clientY, this.slotDepth(id))
            if (point) this.drag = { id, offset: new THREE.Vector3(), x: e.clientX, y: e.clientY, moved: false }
          }
          this.controls.enabled = false; this.cameraMoving = false; e.stopImmediatePropagation(); return
        }
        obj = obj.parent
      }
      if (hit.object instanceof THREE.Mesh) return
    }
  }
  portDown = (e: PointerEvent) => {
    const element = (e.target as HTMLElement).closest<HTMLElement>('[data-port]')
    if (!element || lab.get().power !== 'off') return
    const id = element.dataset.port as PortId
    if (lab.get().source && lab.get().source !== id) { lab.port(id); return }
    this.wireDrag = { id, x: e.clientX, y: e.clientY, moved: false }
    if (!lab.get().source) lab.port(id)
    this.wireEnd.set(...PORTS[id].position)
    this.controls.enabled = false; this.cameraMoving = false
    e.preventDefault()
  }
  move = (e: PointerEvent) => {
    if (this.wireDrag) {
      this.wireDrag.moved ||= Math.hypot(e.clientX - this.wireDrag.x, e.clientY - this.wireDrag.y) > 8
      const p = this.facePoint(e.clientX, e.clientY, this.tower.localToWorld(new THREE.Vector3(0, .95, 0)).z); if (p) this.wireEnd.copy(p)
    }
    if (this.workDrag) {
      this.workDrag.moved ||= Math.hypot(e.clientX - this.workDrag.x, e.clientY - this.workDrag.y) > 6
      const point = this.intersection(e.clientX, e.clientY, DESK.top + .35)
      if (point && this.workDrag.moved) {
        const item = this.workItems[this.workDrag.id]
        item.position.set(point.x + this.workDrag.offset.x, DESK.top, point.z + this.workDrag.offset.z)
      }
      this.renderer.domElement.style.cursor = 'grabbing'
    }
    if (!this.drag) return
    this.drag.moved ||= Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y) > 6
    const point = this.facePoint(e.clientX, e.clientY, this.slotDepth(this.drag.id))
    if (point && this.drag.moved) this.parts[this.drag.id].position.copy(point.add(this.drag.offset))
    this.renderer.domElement.style.cursor = 'grabbing'
  }
  up = (e: PointerEvent) => {
    if (this.wireDrag?.moved) {
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-port]')
      if (target) lab.connect(this.wireDrag.id, target.dataset.port as PortId)
      else lab.cancel()
    }
    if (this.workDrag?.moved) {
      const item = this.workItems[this.workDrag.id]
      lab.attemptWork(this.workDrag.id, [item.position.x, 0, item.position.z])
    }
    if (this.drag?.moved) {
      const s = lab.get()
      if (s.phase === 'teardown') {
        const id = this.drag.id
        const p = this.parts[id].position, slot = partSlot(this.variants, id)
        if (Math.hypot(p.x - slot[0], p.y - slot[1], p.z - slot[2]) > .5) lab.remove(id)
      } else lab.attempt(this.drag.id, this.parts[this.drag.id].position.toArray() as Vec3)
    } else if (this.drag && lab.get().phase === 'teardown') lab.inspect(this.drag.id)
    this.drag = null; this.workDrag = null; this.wireDrag = null; this.controls.enabled = true; this.renderer.domElement.style.cursor = ''
  }
  cancelPointer = () => { this.drag = null; this.workDrag = null; this.wireDrag = null; this.controls.enabled = true; lab.cancel() }
  key = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).matches('input, textarea, select')) return
    if (e.key.toLowerCase() === 'r') lab.rotate()
    else if (e.key === 'Escape') this.cancelPointer()
  }
  project(position: THREE.Vector3) {
    const p = position.clone().project(this.camera)
    return { x: (p.x + 1) * this.host.clientWidth / 2, y: (-p.y + 1) * this.host.clientHeight / 2, visible: p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1 }
  }
  anchor(name: string): THREE.Vector3 {
    if (name.startsWith('part:')) {
      const world = this.parts[name.slice(5) as PartId].getWorldPosition(new THREE.Vector3())
      return world.add(new THREE.Vector3(0, .3, 0))
    }
    if (name.startsWith('slot:')) return this.tower.localToWorld(new THREE.Vector3(...partSlot(this.variants, name.slice(5) as PartId))).add(new THREE.Vector3(0, .15, 0))
    if (name.startsWith('port:')) return this.tower.localToWorld(new THREE.Vector3(...PORTS[name.slice(5) as PortId].position))
    if (name.startsWith('zone:')) return new THREE.Vector3(WORK[name.slice(5) as WorkId].target[0], DESK.top + .16, WORK[name.slice(5) as WorkId].target[2])
    if (name === 'power') return this.tower.localToWorld(new THREE.Vector3(3.02, .95, 1.68))
    return new THREE.Vector3(.9, 1.7, 1.02)
  }
  // Labels are React-managed but positioned imperatively. Only touch the DOM
  // when a value actually changes, so an idle scene produces no style invalidation.
  labelStyle(el: HTMLElement, visible: boolean, transform?: string) {
    let prev = this.labelWrites.get(el)
    if (!prev) { prev = { t: el.style.transform, v: el.style.visibility }; this.labelWrites.set(el, prev) }
    const v = visible ? 'visible' : 'hidden'
    if (prev.v !== v) { el.style.visibility = v; prev.v = v }
    if (transform !== undefined && prev.t !== transform) { el.style.transform = transform; prev.t = transform }
  }
  updateLabels() {
    const s = lab.get()
    const narrow = this.host.clientWidth < 760
    let paired: PortId | null = null
    if (s.source) {
      for (const id of WIRE_IDS) {
        const ends = WIRES[id].ends
        if (ends.includes(s.source)) paired = ends[0] === s.source ? ends[1] : ends[0]
      }
    }
    const root = this.host.querySelector<HTMLElement>('.scene-labels')
    if (root !== this.labelRoot) {
      this.labelRoot = root
      this.labelEls = root ? Array.from(root.querySelectorAll<HTMLElement>('[data-anchor]')) : []
    }
    if (!root) return
    const partLabels: { el: HTMLElement; x: number; y: number }[] = []
    const portLabels: { el: HTMLElement; x: number; y: number }[] = []
    for (const el of this.labelEls) {
      const name = el.dataset.anchor; if (!name) continue
      const point = this.project(this.anchor(name))
      const port = name.startsWith('port:') ? name.slice(5) as PortId : null
      const part = name.startsWith('part:') ? name.slice(5) as PartId : null
      const slot = name.startsWith('slot:') ? name.slice(5) as PartId : null
      const zone = name.startsWith('zone:') ? name.slice(5) as WorkId : null
      let visible = point.visible && (s.phase === 'assembly' || s.phase === 'workplace' || s.phase === 'teardown')
      if (port) visible &&= s.phase === 'assembly' && (s.mode === 'links' || s.hint === port) && portAvailable(s, port) && s.power === 'off'
      if (part) visible &&= s.phase === 'assembly' && s.mode === 'parts' && !s.installed.includes(part) && !s.seating && s.power === 'off'
      if (slot) visible &&= s.phase === 'assembly' && s.difficulty === 'learn' && (s.selected === slot || s.hint === slot) && !s.installed.includes(slot) && !s.seating
      if (zone) visible &&= s.phase === 'workplace' && !s.work.includes(zone) && s.power === 'off'
      if (name === 'power') visible = point.visible && ((s.phase === 'assembly' && s.power === 'off') || (s.phase === 'teardown' && s.power !== 'off'))
      const shift = zone ? ZONE_LABEL_SHIFT[zone] : null
      const x = point.x + (shift?.[0] ?? 0), y = point.y + (shift?.[1] ?? 0)
      if (part) { if (visible) partLabels.push({ el, x, y }); this.labelStyle(el, visible); continue }
      if (port) {
        // On a phone eight chips bury the case; the rail starts the link, so show
        // only the source, its partner and the currently hinted port.
        if (narrow) visible &&= port === s.source || port === paired || port === s.hint
        if (visible) portLabels.push({ el, x, y })
        this.labelStyle(el, visible)
        continue
      }
      this.labelStyle(el, visible, `translate(${x}px, ${y}px) translate(-50%, -50%)`)
    }
    const uiText = Number(document.documentElement.style.getPropertyValue('--ui-text')) || 1
    const gapY = 27 * uiText, gapX = 168 * uiText
    const taken: { x: number; y: number }[] = []
    partLabels.sort((a, b) => a.y - b.y || a.x - b.x)
    for (const l of partLabels) {
      for (let step = 0; step < 3; step++) {
        const y = l.y + step * gapY
        if (!taken.some(p => Math.abs(p.x - l.x) < gapX && Math.abs(p.y - y) < gapY)) {
          l.y = y; taken.push({ x: l.x, y }); break
        }
      }
      this.labelStyle(l.el, true, `translate(${l.x}px, ${l.y}px) translate(-50%, -50%)`)
    }
    // Port chips sit close together on narrow screens; nudge the colliding ones
    // by at most one row/column so a zoomed-out view never scatters them off the case.
    const chips: { x: number; y: number }[] = []
    const ring: [number, number][] = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]]
    portLabels.sort((a, b) => a.y - b.y || a.x - b.x)
    const chipKey = String(uiText)
    for (const l of portLabels) {
      // Chip size is measured once per text scale instead of forcing a layout
      // read for every visible port on every frame.
      let size = this.chipSizes.get(l.el)
      if (!size || size.key !== chipKey) {
        size = { key: chipKey, w: l.el.offsetWidth || 48, h: l.el.offsetHeight || 40 }
        this.chipSizes.set(l.el, size)
      }
      const chipH = size.h + 6, chipW = size.w + 6
      let placed = false
      for (const [ox, oy] of ring) {
        const x = l.x + ox * chipW, y = l.y + oy * chipH
        if (!chips.some(p => Math.abs(p.x - x) < chipW && Math.abs(p.y - y) < chipH)) {
          l.x = x; l.y = y; chips.push({ x, y }); placed = true; break
        }
      }
      if (!placed) chips.push({ x: l.x, y: l.y })
      this.labelStyle(l.el, true, `translate(${l.x}px, ${l.y}px) translate(-50%, -50%)`)
    }
  }
  makeCable(points: Vec3[], color: string, radius = .032) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, radius, 7, false), new THREE.MeshStandardMaterial({ color, roughness: .55, emissive: new THREE.Color(color), emissiveIntensity: .18 }))
    mesh.castShadow = true; return mesh
  }
  rebuildCables() {
    this.cableGroup.children.forEach(o => { const m = o as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose() })
    this.cableGroup.clear()
    const s = lab.get()
    for (const id of s.phase === 'intro' ? WIRE_IDS : s.wires) {
      const c = WIRES[id]
      this.cableGroup.add(this.makeCable([PORTS[c.ends[0]].position, ...c.route, PORTS[c.ends[1]].position], c.color))
    }
    this.shadowDirty = true
  }
  updateHighlight(time: number) {
    const s = lab.get()
    if (!s.highlight.length) { this.highlightBox.visible = false; return }
    // The highlighted slots never move, so the box is rebuilt only when the
    // selection changes; the pulse stays a single opacity write per frame.
    const key = s.highlight.join(',')
    if (key !== this.highlightKey) {
      this.highlightKey = key
      const bounds = this.partBounds[s.highlight[0]].clone()
      for (let i = 1; i < s.highlight.length; i++) bounds.union(this.partBounds[s.highlight[i]])
      bounds.expandByScalar(.07)
      bounds.getCenter(this.highlightCenter); bounds.getSize(this.highlightSize)
      this.highlightBox.position.copy(this.highlightCenter); this.highlightBox.scale.copy(this.highlightSize)
    }
    this.highlightMaterial.opacity = .55 + Math.sin(time / 240) * .22
    this.highlightBox.visible = true
  }
  animate = (time: number) => {
    if (this.disposed) return
    this.frame = requestAnimationFrame(this.animate)
    if (document.hidden) { this.last = time; return }
    // Camera moves deserve a full-rate frame; the idle scene stays at ~30 fps.
    const orbiting = this.orbitActive
    this.orbitActive = false
    if (!this.drag && time - this.last < (orbiting ? 15 : 30)) return
    const delta = Math.min((time - (this.last || time)) / 1000, .05); this.last = time
    this.adaptQuality(delta)
    const s = lab.get()
    const kitKey = KIT_KEYS.map(key => s.variants[key]).join('|')
    if (kitKey !== this.kitKey) { this.kitKey = kitKey; this.applyKit(s.variants) }
    const showcase = s.phase === 'intro' || s.lesson !== null
    if (s.epoch !== this.epoch) {
      this.epoch = s.epoch; this.cancelPointer(); this.shadowDirty = true
      PART_IDS.forEach(id => {
        this.parts[id].position.copy(this.restPose[id].position)
        this.parts[id].quaternion.copy(this.restPose[id].quaternion)
      })
      this.lastPhase = ''; this.bootElapsed = 0; this.bootDone = false; this.lastInstalled = ''; this.lastPower = 'off'
    }
    const phaseKey = `${s.phase}:${s.power}:${s.screen ? 'screen' : 'stage'}`
    if (phaseKey !== this.lastPhase || s.viewVersion !== this.lastViewVersion) { this.lastPhase = phaseKey; this.lastViewVersion = s.viewVersion; this.shadowDirty = true; this.resetCamera() }
    if (s.lesson !== this.lastLesson) { this.lastLesson = s.lesson; this.shadowDirty = true; this.resetCamera() }
    if (s.power === 'booting') {
      if (this.bootEpoch !== s.epoch) { this.bootEpoch = s.epoch; this.bootElapsed = 0; this.bootDone = false }
      this.bootElapsed = Math.min(2.4, this.bootElapsed + delta)
      if (this.bootElapsed >= 2.4 && !this.bootDone) { this.bootDone = true; lab.booted(s.epoch) }
    }
    if (s.power !== this.lastPower) {
      if (s.power === 'booting') sound.boot()
      this.lastPower = s.power; this.shadowDirty = true
    }
    const closedYaw = s.phase === 'workplace' ? 0 : Math.PI / 2
    const yawBefore = this.tower.rotation.y
    this.tower.rotation.y = this.reduced ? closedYaw : THREE.MathUtils.lerp(this.tower.rotation.y, closedYaw, 1 - Math.exp(-delta * 3.4))
    let shadowMoved = !!this.drag?.moved || !!this.workDrag?.moved
    if (Math.abs(this.tower.rotation.y - yawBefore) > 1e-5) shadowMoved = true
    const installed = s.installed.join(',')
    if (installed !== this.lastInstalled) {
      if (s.installed.length !== (this.lastInstalled ? this.lastInstalled.split(',').length : 0)) sound.click()
      this.lastInstalled = installed; this.shadowDirty = true
    }
    sound.update(s.sound, s.power !== 'off')
    this.workmat.visible = s.phase !== 'intro'
    this.rim.intensity = s.phase === 'intro' ? 1.6 : 0
    this.scene.environmentIntensity = s.phase === 'intro' ? .6 : .42
    if (!this.drag && !this.workDrag && !this.wireDrag) this.controls.enabled = true
    if (this.cameraMoving) {
      const k = 1 - Math.exp(-delta * 3.7)
      this.camera.position.lerp(this.cameraTo, k); this.controls.target.lerp(this.targetTo, k)
      if (this.camera.position.distanceTo(this.cameraTo) < .025) this.cameraMoving = false
    }
    let settled = true
    const ease = this.reduced ? 1 : 1 - Math.exp(-delta * 10)
    for (const id of PART_IDS) {
      const part = this.parts[id], body = this.bodies[id], placed = showcase || s.installed.includes(id) || s.seating === id
      const destination = placed ? this.slotVec[id] : this.restPose[id].position
      if (this.drag?.id !== id || !this.drag.moved) part.position.lerp(destination, ease)
      part.quaternion.slerp(placed || this.drag?.id === id ? IDENTITY : this.restPose[id].quaternion, ease)
      const angleBefore = body.rotation.y
      body.rotation.y = placed ? ASSEMBLY.targetAngle : s.angles[id]
      if (Math.abs(body.rotation.y - angleBefore) > 1e-4) shadowMoved = true
      const away = part.position.distanceTo(destination)
      if (away > .002) shadowMoved = true
      if (away > .015) settled = false
      if (s.seating === id && part.position.distanceTo(destination) < .015) lab.seated(id, s.epoch)
      this.targets[id].visible = s.phase === 'assembly' && !placed && s.difficulty === 'learn' && (s.selected === id || s.hint === id) && s.power === 'off'
    }
    if (s.phase === 'arranging' && settled) lab.arranged()
    const workplace = s.phase === 'workplace'
    let zonePulse = false
    for (const id of WORK_IDS) {
      const workItem = this.workItems[id]; if (!workItem) continue
      const placed = s.work.includes(id)
      const layout = s.phase === 'intro' || s.lesson !== null || placed ? WORK[id].target : WORK[id].home
      const yaw = s.phase === 'intro' || s.lesson !== null || placed ? WORK[id].yaw : WORK[id].homeYaw
      const px = workItem.position.x, pz = workItem.position.z, pyaw = workItem.rotation.y
      if (this.workDrag?.id !== id || !this.workDrag.moved) {
        workItem.position.x = THREE.MathUtils.lerp(workItem.position.x, layout[0], ease)
        workItem.position.z = THREE.MathUtils.lerp(workItem.position.z, layout[2], ease)
        workItem.position.y = THREE.MathUtils.lerp(workItem.position.y, DESK.top, ease)
      }
      workItem.rotation.y = THREE.MathUtils.lerp(workItem.rotation.y, yaw, ease)
      if (Math.abs(workItem.position.x - px) > 1e-4 || Math.abs(workItem.position.z - pz) > 1e-4 || Math.abs(workItem.rotation.y - pyaw) > 1e-4) shadowMoved = true
      const zone = this.workZones[id]
      if (zone) {
        zone.visible = workplace && s.power === 'off' && !placed
        if (zone.visible) zonePulse = true
        ;(zone.material as THREE.LineBasicMaterial).opacity = s.selectedWork === id ? .9 : .34 + Math.sin(time / 330) * .07
      }
    }
    const wires = (showcase ? WIRE_IDS : s.wires).join(','); if (wires !== this.lastWires) { this.lastWires = wires; this.rebuildCables() }
    const ghosting = !!this.wireDrag?.moved && !!s.source
    if (!ghosting && this.cableGhost) { this.cableGhost.geometry.dispose(); (this.cableGhost.material as THREE.Material).dispose(); this.cableGhost.removeFromParent(); this.cableGhost = null }
    // Rebuild the dragged cable at ~18 Hz instead of every frame; rebuilding a
    // TubeGeometry per frame visibly stutters while the teacher links ports.
    if (ghosting && (!this.cableGhost || time - this.lastGhostT > 55)) {
      if (this.cableGhost) { this.cableGhost.geometry.dispose(); (this.cableGhost.material as THREE.Material).dispose(); this.cableGhost.removeFromParent() }
      const start = PORTS[this.wireDrag!.id].position, end = this.wireEnd.toArray() as Vec3
      this.cableGhost = this.makeCable([start, [start[0], start[1] + .28, start[2]], [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2, (start[2] + end[2]) / 2], end], COLORS.orange, .024)
      this.tower.add(this.cableGhost); this.lastGhostT = time
    }
    const powered = s.power !== 'off'
    this.workstation.visible = s.phase === 'intro' || powered || workplace || s.phase === 'teardown' || s.lesson !== null
    if (this.chair) this.chair.visible = workplace
    if (this.workGuide) this.workGuide.visible = workplace && !powered
    if (this.workGuideLabel) this.workGuideLabel.visible = workplace && !powered
    if (this.monitorOn && this.monitorOff) { const lit = s.power === 'on'; this.monitorOn.visible = lit; this.monitorOff.visible = !lit }
    if (this.stationLed) this.stationLed.emissiveIntensity = s.power === 'on' ? 1 : s.power === 'booting' && Math.sin(time / 110) > 0 ? .3 : 0
    const fanSpeed = powered ? (1 - Math.exp(-(this.bootElapsed + (s.power === 'on' ? 3 : 0)) * 2.4)) : 0
    if (!this.reduced) for (const fan of this.fans) fan.object.rotation[fan.axis] += fan.direction * delta * 26 * fanSpeed
    if (this.led) this.led.emissiveIntensity = powered ? (s.power === 'booting' && Math.sin(time / 90) > 0 ? .35 : 1.1) : 0
    this.updateHighlight(time)
    if (s.phase === 'intro') { this.ambient.intensity = 1; this.sun.intensity = 3.2 } else { this.ambient.intensity = 1.6; this.sun.intensity = 2.2 }
    this.controls.update()
    const poweredNow = s.power !== 'off'
    const animating = this.cameraMoving || !!this.drag || !!this.workDrag || !!this.wireDrag || this.highlightBox.visible || zonePulse || (poweredNow && !this.reduced) || s.power === 'booting' || s.phase === 'arranging'
    const uiText = Number(document.documentElement.style.getPropertyValue('--ui-text')) || 1
    if (uiText !== this.lastUiText) { this.lastUiText = uiText; this.dirty = true }
    // Nothing on screen changes while the camera and the lab are at rest, so the
    // frame is skipped instead of re-rendering an identical WebGL image. The
    // state is re-read because the loop itself can emit (seated, booted, arranged).
    const latest = lab.get()
    const changed = latest !== s || s !== this.lastState || shadowMoved || this.dirty || animating
    this.lastState = latest; this.dirty = false
    if (!changed) return
    this.updateLabels()
    if (this.shadowDirty || shadowMoved) { this.sun.shadow.needsUpdate = true; this.shadowDirty = false }
    this.renderer.render(this.scene, this.camera)
  }
  lastViewVersion = -1
  lastLesson: number | null | undefined = undefined
  lastState: LabState | null = null
  lastUiText = 1
  dirty = true
  orbitActive = false
  slotVec = {} as Record<PartId, THREE.Vector3>
  partBounds = {} as Record<PartId, THREE.Box3>
  highlightKey = ''
  highlightCenter = new THREE.Vector3()
  highlightSize = new THREE.Vector3()
  labelRoot: HTMLElement | null = null
  labelEls: HTMLElement[] = []
  labelWrites = new WeakMap<HTMLElement, { t: string; v: string }>()
  chipSizes = new WeakMap<HTMLElement, { key: string; w: number; h: number }>()
  diagnostics() {
    const s = lab.get()
    return { state: structuredClone(s), parts: Object.fromEntries(PART_IDS.map(id => { const world = this.parts[id].getWorldPosition(new THREE.Vector3()); return [id, { world: world.toArray(), local: this.parts[id].position.toArray(), screen: this.project(world), slot: this.project(this.tower.localToWorld(new THREE.Vector3(...partSlot(this.variants, id)))), angle: this.bodies[id].rotation.y }] })), work: Object.fromEntries(WORK_IDS.map(id => [id, { world: this.workItems[id]?.position.toArray(), screen: this.workItems[id] ? this.project(this.workItems[id].position) : null, placed: s.work.includes(id) }])), ports: Object.fromEntries(PORT_IDS.map(id => [id, { screen: this.project(this.tower.localToWorld(new THREE.Vector3(...PORTS[id].position))), available: portAvailable(s, id) }])), controls: { position: this.camera.position.toArray(), target: this.controls.target.toArray(), enabled: this.controls.enabled, yaw: this.tower.rotation.y }, powered: s.power, workplace: s.phase === 'workplace', fans: this.fans.length, highlight: this.highlightBox.visible, panel: this.bodies.panel.userData.kind, drawCalls: this.renderer.info.render.calls, quality: this.quality }
  }
  dispose() {
    this.disposed = true; cancelAnimationFrame(this.frame)
    this.uiObserver?.disconnect()
    this.unsubscribe?.()
    sound.dispose()
    window.removeEventListener('resize', this.resize); window.removeEventListener('pointermove', this.move); window.removeEventListener('pointerup', this.up); window.removeEventListener('pointercancel', this.cancelPointer); window.removeEventListener('keydown', this.key)
    document.removeEventListener('visibilitychange', this.visible)
    this.host.removeEventListener('pointerdown', this.portDown); this.renderer.domElement.removeEventListener('pointerdown', this.down, true)
    this.controls.dispose(); this.onDispose?.()
    const textures = new Set<THREE.Texture>()
    this.scene.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) { o.geometry.dispose(); const mats = Array.isArray(o.material) ? o.material : [o.material]; mats.forEach(m => { Object.values(m).forEach(value => { if (value instanceof THREE.Texture) textures.add(value) }); m.dispose() }) } })
    textures.forEach(texture => texture.dispose())
    this.renderer.dispose(); this.renderer.domElement.remove()
  }
}
