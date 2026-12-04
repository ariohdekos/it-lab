import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { AtxId, AtxState } from './atx'
import { PartDrag } from './part-drag'

type V = [number, number, number]
type Solid = { id: string; box: T.Box3 }
// All model coordinates are millimetres. Case 220 × 450 × 430; ATX board
// 305 × 244; PSU 150 × 86 × 140; DIMM 133 × 32; M.2 22 × 80;
// SATA 100 × 70 × 7; GPU 260 × 120 × 40; cooler 130 × 125 × 145.
export class AtxScene {
  renderer: T.WebGLRenderer
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(36, 1, 1, 6000)
  controls: OrbitControls
  groups = new Map<AtxId, T.Group>()
  homes = new Map<AtxId, T.Vector3>()
  solids: Solid[] = []
  private cables: { id: string; points: V[]; radius: number }[] = []
  private materials = new Map<string, T.MeshStandardMaterial>()
  private labelSheet: { canvas: HTMLCanvasElement; texture: T.CanvasTexture; material: T.MeshBasicMaterial; rows: number } | null = null
  private frame = 0
  private observer: ResizeObserver
  private visible = true
  private visibility: IntersectionObserver
  private state: AtxState | null = null
  private exploded = false
  private close = false
  private busy = false
  private cancelMove: (() => void) | null = null
  private targets = new Map<AtxId, T.Vector3>()
  private onBusy: (busy: boolean) => void
  private led: T.MeshStandardMaterial
  private drag: PartDrag
  constructor(private host: HTMLElement, onBusy: (busy: boolean) => void, onDrop: (id: AtxId) => boolean, onReject: (text: string) => void) {
    this.onBusy = onBusy
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: false })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
    this.renderer.setClearColor('#e7e4da')
    this.renderer.outputColorSpace = T.SRGBColorSpace
    host.append(this.renderer.domElement)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true; this.controls.minDistance = 350; this.controls.maxDistance = 2400
    this.controls.maxPolarAngle = Math.PI * .49
    this.scene.add(new T.HemisphereLight('#fffaf0', '#69746e', 2.6))
    const key = new T.DirectionalLight('#ffffff', 3.1); key.position.set(600, 900, 400); this.scene.add(key)
    const fill = new T.DirectionalLight('#d3e4ff', 1.1); fill.position.set(-500, 350, -500); this.scene.add(fill)
    const desk = new T.Group(); this.scene.add(desk)
    this.box(desk, [2200, 12, 1400], [-300, -9, 0], '#cbc4b4')
    const grid = new T.GridHelper(1400, 28, '#bcb5a4', '#c3bcac'); grid.position.y = -2; this.scene.add(grid)
    this.build()
    this.led = this.mat('#799b55')
    this.observer = new ResizeObserver(() => { this.resize() }); this.observer.observe(host)
    this.visibility = new IntersectionObserver(entries => { this.visible = entries[0].isIntersecting }); this.visibility.observe(host)
    this.resize(); this.view()
    this.drag = new PartDrag(host, this.renderer.domElement, this.scene, this.camera, this.controls, () => {
      const state = this.state
      if (!state || this.busy || !['build', 'strip'].includes(state.phase)) return []
      return [...this.homes].filter(([id]) => state.phase === 'strip' ? state.completed.includes(id) : !state.completed.includes(id)).map(([id, home]) => ({ id, object: this.groups.get(id)!, destination: state.phase === 'strip' ? home.clone() : new T.Vector3(), axis: new T.Vector3(1, 0, 0) }))
    }, id => onDrop(id as AtxId), onReject)
    const render = () => {
      this.frame = requestAnimationFrame(render)
      if (!this.visible || document.hidden) return
      this.drag.update()
      this.controls.update()
      this.renderer.render(this.scene, this.camera)
    }
    render()
  }
  private mat(color: string) {
    if (!this.materials.has(color)) this.materials.set(color, new T.MeshStandardMaterial({ color, metalness: ['#aeb5b6', '#bda16b'].includes(color) ? .72 : .2, roughness: .52 }))
    return this.materials.get(color)!
  }
  private box(g: T.Group, size: V, p: V, color = '#303936', solid = false) {
    const mesh = new T.Mesh(new T.BoxGeometry(...size), this.mat(color)); mesh.position.set(...p); g.add(mesh)
    if (solid) this.solids.push({ id: g.name, box: new T.Box3(new T.Vector3(...p).sub(new T.Vector3(...size).multiplyScalar(.5)), new T.Vector3(...p).add(new T.Vector3(...size).multiplyScalar(.5))) })
    return mesh
  }
  private cylinder(g: T.Group, r: number, h: number, p: V, color: string, axis = 'x', sides = 24) {
    const mesh = new T.Mesh(new T.CylinderGeometry(r, r, h, sides), this.mat(color)); mesh.position.set(...p)
    if (axis === 'x') mesh.rotation.z = Math.PI / 2
    if (axis === 'z') mesh.rotation.x = Math.PI / 2
    g.add(mesh); return mesh
  }
  private line(g: T.Group, points: V[], radius = 2, color = '#303936') {
    // Rounded polyline bends stay within their routed corridor (no spline overshoot).
    if (['fan', 'atx24', 'eps', 'pcie', 'sataCable', 'front'].includes(g.name)) this.cables.push({ id: g.name, points, radius })
    const curve = new T.CurvePath<T.Vector3>()
    for (let i = 1; i < points.length; i++) curve.add(new T.LineCurve3(new T.Vector3(...points[i - 1]), new T.Vector3(...points[i])))
    g.add(new T.Mesh(new T.TubeGeometry(curve, points.length * 12, radius, 6, false), this.mat(color)))
  }
  private label(g: T.Group, text: string, p: V, width: number, color = '#e4e7db') {
    if (!this.labelSheet) {
      const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 2048
      const texture = new T.CanvasTexture(canvas); texture.colorSpace = T.SRGBColorSpace
      this.labelSheet = { canvas, texture, rows: 0, material: new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: T.DoubleSide }) }
    }
    const sheet = this.labelSheet, row = sheet.rows++
    const ctx = sheet.canvas.getContext('2d')!; ctx.fillStyle = color; ctx.font = 'bold 30px Arial'; ctx.textAlign = 'center'; ctx.fillText(text, 256, row * 64 + 43)
    sheet.texture.needsUpdate = true
    const geometry = new T.PlaneGeometry(width, width / 8), uv = geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / 32)
    const mesh = new T.Mesh(geometry, sheet.material)
    mesh.rotation.y = Math.PI / 2; mesh.position.set(...p); g.add(mesh)
  }
  private fan(g: T.Group, p: V, radius: number, axis: 'x' | 'z') {
    const f = new T.Group(); f.position.set(...p); if (axis === 'z') f.rotation.y = -Math.PI / 2; g.add(f)
    const ring = new T.Mesh(new T.TorusGeometry(radius, 3, 8, 40), this.mat('#303936')); ring.rotation.y = Math.PI / 2; f.add(ring)
    this.cylinder(f, 10, 8, [0, 0, 0], '#aeb5b6')
    for (let i = 0; i < 9; i++) {
      const angle = i * Math.PI * 2 / 9
      const blade = this.box(f, [3, radius * .7, radius * .26], [0, Math.cos(angle) * radius * .55, Math.sin(angle) * radius * .55], '#596460')
      blade.rotation.x = angle + .35
    }
    for (const y of [-1, 1]) for (const z of [-1, 1]) this.box(f, [10, 8, 8], [0, y * radius, z * radius], '#303936')
  }
  private connector(g: T.Group, p: V, rows: number, cols: number, title?: string) {
    this.box(g, [9, rows * 4.2 + 3, cols * 4.2 + 3], p, '#202926')
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) this.box(g, [1, 2.5, 2.5], [p[0] + 5, p[1] + (r - (rows - 1) / 2) * 4.2, p[2] + (c - (cols - 1) / 2) * 4.2], '#bda16b')
    this.box(g, [4, 3, 6], [p[0] + 4, p[1] + rows * 2.1 + 2, p[2]], '#596460')
    if (title) this.label(g, title, [p[0] + 5.6, p[1] + 13, p[2]], 40)
  }
  private rig(id: AtxId, build: (g: T.Group) => void) {
    const g = new T.Group(); g.name = id; this.groups.set(id, g); this.scene.add(g); build(g)
  }
  private build() {
    const shell = new T.Group(); shell.name = 'case'; this.scene.add(shell)
    this.box(shell, [220, 4, 430], [0, 4, 0], '#596460', true)
    for (const x of [-65, 55]) this.box(shell, [12, 14, 128], [x, 13, -127], '#303936', true)
    for (const y of [35, 115]) this.box(shell, [3, 8, 84], [83, y, 165], '#596460', true)
    this.box(shell, [220, 4, 430], [0, 450, 0], '#596460', true)
    this.box(shell, [4, 442, 430], [-110, 227, 0], '#303936', true)
    // Open rail chassis: cut-outs remain real voids for rear I/O, GPU and cables.
    this.box(shell, [3, 320, 270], [-78, 280, -45], '#596460', true)
    for (const z of [-213, 213]) for (const x of [-104, 104]) this.box(shell, [8, 442, 8], [x, 227, z], '#596460', true)
    for (const y of [14, 442]) this.box(shell, [210, 10, 6], [0, y, -212], '#596460')
    this.box(shell, [200, 426, 5], [0, 227, 210], '#303936', true)
    for (let y = 30; y < 410; y += 12) this.box(shell, [170, 3, 3], [0, y, 214], '#596460')
    this.fan(shell, [0, 160, 199], 53, 'z'); this.fan(shell, [0, 320, 199], 53, 'z')
    this.box(shell, [8, 8, 4], [40, 429, 215], '#799b55')
    this.box(shell, [45, 10, 4], [-25, 429, 215], '#202926')
    this.rig('standoffs', g => {
      for (const y of [125, 267, 410]) for (const z of [-165, -54, 55]) this.cylinder(g, 3, 12, [-70.5, y, z], '#bda16b', 'x', 6)
    })
    this.rig('psu', g => {
      this.box(g, [150, 86, 140], [-3, 63, -127], '#303936', true)
      for (let y = 36; y < 94; y += 6) this.box(g, [1, 2, 112], [72.6, y, -127], '#596460')
      this.label(g, '650 W · 80 PLUS', [73, 74, -130], 112)
      this.box(g, [33, 25, 3], [-25, 68, -198], '#202926')
      this.connector(g, [24, 85, -51], 2, 6)
      this.connector(g, [-28, 85, -51], 2, 4)
    })
    this.rig('board', g => {
      this.box(g, [1.6, 305, 244], [-63.7, 267.5, -55], '#344d43', true)
      // Socket surrounds, not a solid box occupying the CPU seat.
      for (const y of [290, 340]) this.box(g, [8, 4, 54], [-59, y, -68], '#aeb5b6')
      for (const z of [-95, -41]) this.box(g, [8, 54, 4], [-59, 315, z], '#aeb5b6')
      this.line(g, [[-54, 342, -35], [-54, 288, -35], [-54, 284, -42]], 1.5, '#aeb5b6')
      for (const z of [5, 22, 39, 56]) {
        for (const dz of [-3, 3]) this.box(g, [7, 137, 2], [-59, 310, z + dz], '#202926')
        for (const y of [240, 380]) this.box(g, [12, 5, 7], [-56, y, z], '#aeb5b6')
      }
      for (const y of [194, 186]) this.box(g, [8, 2, 150], [-58, y, -78], '#202926')
      this.box(g, [10, 22, 8], [-57, 220, -12], '#202926')
      this.cylinder(g, 3, 3, [-60, 220, -96], '#bda16b')
      this.box(g, [13, 70, 30], [-56, 320, -135], '#596460', true)
      for (let y = 289; y < 351; y += 7) this.box(g, [3, 2, 30], [-48, y, -135], '#aeb5b6')
      this.box(g, [12, 35, 40], [-56, 145, -25], '#596460', true)
      for (const y of [275, 320, 370]) this.box(g, [27, 35, 15], [-48, y, -168], '#aeb5b6', true)
      this.connector(g, [-56, 312, 69], 12, 2, '24-pin')
      this.connector(g, [-56, 407, -128], 2, 4, 'CPU')
      this.connector(g, [-56, 396, -20], 1, 4, 'FAN')
      this.connector(g, [-56, 132, 54], 2, 5, 'F_PANEL')
      for (let i = 0; i < 8; i++) this.cylinder(g, 3.2, 10, [-57, 365, -115 + i * 8], '#aeb5b6')
      for (const y of [125, 267, 410]) for (const z of [-165, -54, 55]) this.cylinder(g, 3.5, 2, [-61.8, y, z], '#aeb5b6')
      this.label(g, 'ATX · DDR5', [-61.5, 255, -50], 85)
    })
    this.rig('cpu', g => {
      this.box(g, [2, 45, 45], [-61, 315, -68], '#344d43', true)
      this.box(g, [5, 37, 37], [-57.5, 315, -68], '#aeb5b6', true)
      this.label(g, 'CPU', [-54.9, 315, -68], 28)
      this.cylinder(g, 2.4, .5, [-59.8, 334, -87], '#bda16b', 'x', 3)
    })
    this.rig('ram', g => {
      for (const z of [22, 56]) {
        this.box(g, [32, 133, 1.4], [-44, 310, z], '#344d43', true)
        this.box(g, [6, 125, 1.5], [-57, 310, z], '#bda16b')
        for (let y = 254; y < 374; y += 17) this.box(g, [16, 12, 3], [-43, y, z + 2], '#202926')
        this.box(g, [3, 133, 5], [-27, 310, z], '#aeb5b6')
      }
    })
    this.rig('m2', g => {
      this.box(g, [1.2, 22, 76], [-59.8, 220, -58], '#344d43', true)
      // Separate edge segments leave a physical M-key notch at the socket end.
      for (const [y, height] of [[215.5, 13], [227.5, 7]]) {
        this.box(g, [1.2, height, 4], [-59.8, y, -18], '#344d43')
        for (let dy = -height / 2 + .65; dy < height / 2; dy += 1.1) this.box(g, [.15, .65, 3.6], [-59.12, y + dy, -18], '#bda16b')
      }
      for (const z of [-75, -52]) this.box(g, [2, 17, 18], [-58.2, 220, z], '#202926')
      this.box(g, [1.8, 12, 12], [-58.3, 220, -31], '#202926')
      this.label(g, 'NAND', [-57.15, 220, -75], 17)
      this.label(g, 'CTRL', [-57.35, 220, -31], 11)
      this.box(g, [.15, 15, 20], [-57.12, 220, -52], '#d9ddce')
      this.label(g, 'NVMe 1 TB', [-57, 220, -52], 19, '#202926')
      for (const y of [211, 229]) for (const z of [-66, -40]) this.box(g, [.9, 1.2, 2], [-58.75, y, z], '#bda16b')
      const eye = new T.Mesh(new T.TorusGeometry(2, .65, 6, 16), this.mat('#bda16b')); eye.rotation.y = Math.PI / 2; eye.position.set(-59, 220, -93); g.add(eye)
      this.cylinder(g, 2, 1.4, [-58.5, 220, -93], '#aeb5b6')
    })
    this.rig('paste', g => this.cylinder(g, 8, .3, [-54.8, 315, -68], '#8e9592'))
    this.rig('cooler', g => {
      this.box(g, [4, 37, 37], [-52.65, 315, -68], '#aeb5b6', true)
      for (const y of [298, 332]) for (const z of [-80, -56]) this.cylinder(g, 3, 128, [13.35, y, z], '#bda16b')
      for (let x = -34; x <= 80; x += 5) this.box(g, [1.4, 125, 86], [x, 315, -68], '#aeb5b6', true)
      this.fan(g, [22, 315, -15], 58, 'z')
      for (const x of [-35, 81]) this.box(g, [3, 120, 8], [x, 315, -13], '#303936')
      this.label(g, 'AIR · 145 mm', [83, 315, -68], 78)
    })
    this.rig('fan', g => {
      this.line(g, [[65, 373, -12], [65, 392, -12], [-42, 392, -12], [-42, 396, -20]], 1.4)
      this.connector(g, [-46, 396, -20], 1, 4)
    })
    this.rig('sata', g => {
      this.box(g, [3, 110, 80], [83, 76, 83], '#596460', true)
      this.box(g, [6, 100, 70], [87.5, 76, 83], '#303936', true)
      this.box(g, [1, 99, 69], [91, 76, 83], '#aeb5b6', true)
      this.box(g, [.15, 64, 51], [91.58, 78, 83], '#d9ddce')
      this.label(g, 'SOLID STATE DRIVE', [91.7, 97, 83], 47, '#202926')
      this.label(g, '2.5” SATA SSD', [91.7, 84, 83], 47, '#202926')
      this.label(g, '1 TB · SATA 6 Gb/s', [91.7, 72, 83], 47, '#202926')
      this.label(g, '100 × 70 × 7 mm', [91.7, 58, 83], 42, '#202926')
      for (const y of [32, 120]) for (const z of [54, 112]) {
        this.cylinder(g, 1.7, .6, [91.6, y, z], '#303936')
        this.box(g, [.1, .45, 2], [91.95, y, z], '#aeb5b6')
      }
      for (const z of [49, 117]) for (const y of [45, 107]) this.cylinder(g, 1.5, .3, [88, y, z], '#aeb5b6', 'z')
      for (const [z, width, pins] of [[70, 11, 7], [92, 23, 15]]) {
        this.box(g, [5, 5, width], [88, 23.5, z], '#202926')
        this.box(g, [1, 2.6, width - 2], [90, 23.5, z], '#344d43')
        for (let i = 0; i < pins; i++) this.box(g, [.2, 2, .65], [90.6, 23.5, z - (pins - 1) * .65 + i * 1.3], '#bda16b')
        this.box(g, [2, 2.6, 1], [89.5, 23.5, z + width / 2 - .5], '#202926')
      }
    })
    this.rig('gpu', g => {
      this.box(g, [116, 2, 260], [2, 189, -60], '#344d43', true)
      this.box(g, [112, 36, 256], [8, 169, -60], '#303936', true)
      for (const z of [-125, -5]) {
        const f = new T.Group(); f.position.set(4, 149, z); f.rotation.z = Math.PI / 2; g.add(f); this.fan(f, [0, 0, 0], 49, 'x')
      }
      this.box(g, [120, 3, 260], [4, 192, -60], '#596460')
      this.box(g, [120, 42, 2], [4, 172, -191], '#aeb5b6')
      this.label(g, 'GPU · PCIe ×16', [65, 169, -60], 145)
      this.connector(g, [62, 182, 43], 2, 4, 'PCIe')
    })
    this.rig('atx24', g => {
      this.line(g, [[24, 85, -45], [24, 111, -45], [-94, 111, -45], [-94, 312, 104], [-36, 312, 104], [-36, 312, 69]], 4)
      this.connector(g, [-45, 312, 69], 12, 2)
    })
    this.rig('eps', g => {
      this.line(g, [[-28, 85, -45], [-28, 110, -45], [-98, 110, -45], [-98, 444, -128], [-42, 444, -128], [-42, 407, -128]], 3)
      this.connector(g, [-45, 407, -128], 2, 4)
    })
    this.rig('pcie', g => {
      this.line(g, [[45, 85, -53], [45, 120, -53], [82, 120, -53], [82, 182, 43], [73, 182, 43]], 3)
      this.connector(g, [73, 182, 43], 2, 4)
    })
    this.rig('sataCable', g => {
      this.line(g, [[0, 85, -52], [0, 16, -52], [91, 16, -52], [91, 16, 90], [91, 22, 90]], 2.4)
      this.line(g, [[-54, 147, 58], [-38, 147, 93], [70, 137, 133], [96, 18, 133], [96, 18, 70], [91, 22, 70]], 1.8, '#b96c48')
      this.box(g, [9, 6, 23], [91, 20, 92], '#202926')
      this.box(g, [9, 6, 11], [91, 20, 70], '#202926')
    })
    this.rig('front', g => {
      for (const [y, z] of [[132, 54], [141, -112], [135, 15]]) {
        this.line(g, [[-54, y, z], [-35, y, z], [-35, 108, z], [-95, 108, 135], [-95, 429, 192], [-25, 429, 205]], 1.6)
        this.connector(g, [-46, y, z], 2, 3)
      }
    })
    this.rig('manage', g => {
      for (const y of [180, 285, 385]) this.box(g, [2, 7, 25], [-103, y, 133], '#bda16b')
    })
    this.rig('panel', g => {
      const glass = new T.MeshPhysicalMaterial({ color: '#c7d6ce', transparent: true, opacity: .17, roughness: .15, depthWrite: false })
      const pane = new T.Mesh(new T.BoxGeometry(3, 434, 414), glass); pane.position.set(113, 227, 0); g.add(pane)
      for (const y of [10, 444]) this.box(g, [5, 9, 420], [113, y, 0], '#303936', true)
      for (const z of [-207, 207]) this.box(g, [5, 426, 8], [113, 227, z], '#303936', true)
      for (const y of [18, 436]) for (const z of [-199, 199]) this.cylinder(g, 4, 6, [117, y, z], '#aeb5b6')
    })
    // Loose components occupy separate bays to the left of the side-entry path.
    const loose: AtxId[] = ['board', 'psu', 'cpu', 'ram', 'm2', 'cooler', 'sata', 'gpu', 'panel']
    const bays: V[] = [[-360, 0, -300], [-360, 0, 0], [-360, 0, 260], [-550, 0, -300], [-550, 0, 0], [-550, 0, 260], [-750, 0, -300], [-750, 0, 0], [-750, 0, 500]]
    const cradles = new T.Group(); this.scene.add(cradles)
    loose.forEach((id, i) => {
      const g = this.groups.get(id)!; const bounds = new T.Box3().setFromObject(g)
      const center = bounds.getCenter(new T.Vector3())
      const size = bounds.getSize(new T.Vector3())
      this.box(cradles, [Math.max(35, size.x + 16), 8, size.z + 16], [bays[i][0], 1, bays[i][2]], '#596460')
      const home = new T.Vector3(bays[i][0] - center.x, 5 - bounds.min.y, bays[i][2] - center.z)
      this.homes.set(id, home)
    })
    // Merge static geometry by material within each independently handled part.
    for (const g of [shell, cradles, ...this.groups.values()]) {
      g.updateMatrixWorld(true)
      const buckets = new Map<T.Material, { meshes: T.Mesh[]; geometries: T.BufferGeometry[] }>()
      g.traverse(o => {
        if (!(o instanceof T.Mesh) || Array.isArray(o.material)) return
        if (o.material !== this.labelSheet?.material && (!(o.material instanceof T.MeshStandardMaterial) || o.material.transparent)) return
        const entry = buckets.get(o.material) ?? { meshes: [], geometries: [] }
        entry.meshes.push(o); entry.geometries.push(o.geometry.clone().applyMatrix4(o.matrixWorld)); buckets.set(o.material, entry)
      })
      for (const [material, { meshes, geometries }] of buckets) {
        const flat = geometries.map(geo => geo.index ? geo.toNonIndexed() : geo)
        const merged = mergeGeometries(flat)
        if (merged) { const mesh = new T.Mesh(merged, material); g.add(mesh); for (const m of meshes) { m.removeFromParent(); m.geometry.dispose() } }
        new Set([...geometries, ...flat]).forEach(geo => geo.dispose())
      }
    }
  }
  resize() {
    const { width, height } = this.host.getBoundingClientRect()
    this.renderer.setSize(width, height); this.camera.aspect = width / Math.max(1, height); this.camera.updateProjectionMatrix()
  }
  view(close = this.close) {
    this.close = close
    const mobile = this.host.clientWidth < 600
    const workspace = this.exploded || this.state?.phase === 'build' || this.state?.phase === 'strip'
    const targetX = workspace && !close ? -330 : 0
    this.controls.target.set(targetX, 220, 0)
    const distance = workspace && !close ? 1.9 : close ? 1 : 1.18
    this.camera.position.set(targetX + 850 * distance, 580 * distance, 780 * distance)
    if (workspace && !close) this.camera.position.set(1500, 1000, 900)
    if (mobile && workspace && !close) this.camera.position.multiplyScalar(1.25)
    this.controls.update()
  }
  setExploded(exploded: boolean) { this.exploded = exploded; if (this.state) this.sync(this.state, false); this.view(false) }
  sync(state: AtxState, animate = true) {
    const phaseChanged = this.state?.phase !== state.phase
    if (phaseChanged || this.drag?.held) this.drag?.abort()
    this.cancelMove?.(); this.state = state
    if (phaseChanged) this.view(false)
    const intro = state.phase === 'intro'
    for (const [id, g] of this.groups) {
      const has = intro || state.completed.includes(id)
      const loose = this.homes.get(id)
      g.visible = !!loose || has
      if (id === 'paste') g.visible = has && !state.completed.includes('cooler') && !intro
      const away = this.exploded || !has
      this.targets.set(id, away && loose ? loose : new T.Vector3())
      if (this.exploded && !loose) g.visible = false
      if (id === 'panel' && intro && !this.exploded) g.visible = false
    }
    this.led.emissive.set(state.completed.includes('boot') ? '#7bce61' : '#000000'); this.led.emissiveIntensity = 1
    const changed = [...this.groups].filter(([id, g]) => g.visible && g.position.distanceTo(this.targets.get(id)!) > .1)
    if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches || changed.length !== 1) {
      for (const [id, g] of this.groups) g.position.copy(this.targets.get(id)!)
      this.busy = false; this.onBusy(false); return
    }
    // Travel above the table to a side-entry corridor, then enter through the
    // open side at the final height, never through the roof or other components.
    const [, group] = changed[0]; const start = group.position.clone(); const end = this.targets.get(changed[0][0])!.clone()
    const installing = end.lengthSq() === 0
    const home = installing ? start : end
    const path = [home, new T.Vector3(home.x, 650, home.z), new T.Vector3(400, 650, 0), new T.Vector3(400, 0, 0), new T.Vector3()]
    if (!installing) path.reverse()
    const began = performance.now(); let raf = 0
    this.busy = true; this.onBusy(true)
    const tick = () => {
      const t = Math.min(1, (performance.now() - began) / 1100)
      const segment = Math.min(3, Math.floor(t * 4))
      group.position.lerpVectors(path[segment], path[segment + 1], t * 4 - segment)
      if (t < 1) raf = requestAnimationFrame(tick)
      else { this.busy = false; this.onBusy(false); this.cancelMove = null }
    }
    raf = requestAnimationFrame(tick)
    this.cancelMove = () => { cancelAnimationFrame(raf); this.busy = false; this.cancelMove = null }
  }
  diagnostics() {
    const boxes = this.solids.filter(s => s.id === 'case' || this.groups.get(s.id as AtxId)?.visible).map(s => ({ id: s.id, box: s.box.clone().translate(this.groups.get(s.id as AtxId)?.position ?? new T.Vector3()) }))
    const collisions: string[] = []
    for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
      if (boxes[a].id === boxes[b].id) continue
      const overlap = boxes[a].box.clone().intersect(boxes[b].box).getSize(new T.Vector3())
      if (Math.min(overlap.x, overlap.y, overlap.z) > .15) collisions.push(`${boxes[a].id}/${boxes[b].id}`)
    }
    for (const cable of this.cables) {
      if (!this.groups.get(cable.id as AtxId)?.visible) continue
      for (let i = 1; i < cable.points.length; i++) {
        const a = new T.Vector3(...cable.points[i - 1]), b = new T.Vector3(...cable.points[i])
        const count = Math.ceil(a.distanceTo(b) / 2)
        for (let j = 0; j <= count; j++) {
          const point = a.clone().lerp(b, j / count)
          for (const solid of boxes) if (solid.id !== cable.id && solid.box.distanceToPoint(point) < cable.radius - .15) collisions.push(`${cable.id}/${solid.id}`)
        }
      }
    }
    return { drag: this.drag.diagnostics(), drawCalls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, dpr: this.renderer.getPixelRatio(), busy: this.busy, collisions: [...new Set(collisions)], bounds: boxes.map(b => ({ id: b.id, min: b.box.min.toArray(), max: b.box.max.toArray() })) }
  }
  dispose() {
    this.drag.dispose()
    this.cancelMove?.(); cancelAnimationFrame(this.frame); this.observer.disconnect(); this.visibility.disconnect(); this.controls.dispose()
    this.scene.traverse(o => { if (o instanceof T.Mesh || o instanceof T.LineSegments) { o.geometry.dispose(); const mats = Array.isArray(o.material) ? o.material : [o.material]; for (const m of mats) { (m as T.MeshStandardMaterial).map?.dispose(); m.dispose() } } })
    this.renderer.dispose(); this.renderer.domElement.remove()
  }
}
