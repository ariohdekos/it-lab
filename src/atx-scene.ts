import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { atxNext } from './atx'
import type { AtxBundle, AtxId, AtxState } from './atx'
import { PartDrag } from './part-drag'
import { AtxCables, CABLE_TIES } from './atx-cables'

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
  private inspection: 'board' | 'sata' | 'm2' | 'hdd' | null = null
  private busy = false
  private cancelMove: (() => void) | null = null
  private targets = new Map<AtxId, T.Vector3>()
  private onBusy: (busy: boolean) => void
  private led: T.MeshStandardMaterial
  private drag: PartDrag
  private harness: AtxCables
  private channelCover = new T.Group()
  constructor(private host: HTMLElement, onBusy: (busy: boolean) => void, onDrop: (id: AtxId) => boolean, onReject: (text: string) => void, onSecure: (id: AtxBundle) => void) {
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
    this.harness = new AtxCables(this.renderer.domElement, this.camera, this.groups, onSecure)
    this.groups.get('manage')!.add(this.channelCover)
    this.box(this.channelCover, [1, 300, 2], [-88, 270, 109], '#596460')
    for (const y of [123, 417]) this.box(this.channelCover, [1, 4, 68], [-88, y, 143], '#596460')
    const cover = new T.Mesh(new T.BoxGeometry(.5, 290, 64), new T.MeshPhysicalMaterial({ color: '#aeb5b6', transparent: true, opacity: .12, depthWrite: false }))
    cover.position.set(-88, 270, 143); this.channelCover.add(cover)
    this.led = this.mat('#799b55')
    this.observer = new ResizeObserver(() => { this.resize() }); this.observer.observe(host)
    this.visibility = new IntersectionObserver(entries => { this.visible = entries[0].isIntersecting }); this.visibility.observe(host)
    this.resize(); this.view()
    this.drag = new PartDrag(host, this.renderer.domElement, this.scene, this.camera, this.controls, () => {
      const state = this.state
      if (!state || this.busy || atxNext(state) === 'manage' || !['build', 'strip'].includes(state.phase)) return []
      return [...this.homes].filter(([id]) => state.phase === 'strip' ? state.completed.includes(id) : !state.completed.includes(id)).map(([id, home]) => ({ id, object: this.groups.get(id)!, destination: state.phase === 'strip' ? home.clone() : new T.Vector3(), axis: new T.Vector3(1, 0, 0) }))
    }, id => onDrop(id as AtxId), onReject)
    const render = () => {
      this.frame = requestAnimationFrame(render)
      if (!this.visible || document.hidden) return
      this.drag.update()
      this.harness.update()
      this.channelCover.visible = !!this.state?.completed.includes('manage') && !this.harness.moving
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
  private label(g: T.Group, text: string, p: V, width: number, color = '#e4e7db', height = width / 8) {
    if (!this.labelSheet) {
      const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 4096
      const texture = new T.CanvasTexture(canvas); texture.colorSpace = T.SRGBColorSpace
      this.labelSheet = { canvas, texture, rows: 0, material: new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: T.DoubleSide }) }
    }
    const sheet = this.labelSheet, row = sheet.rows++
    const ctx = sheet.canvas.getContext('2d')!; ctx.fillStyle = color; ctx.font = 'bold 48px Arial'; ctx.textAlign = 'center'
    ctx.fillText(text, 256, row * 64 + 48, 480)
    sheet.texture.needsUpdate = true
    const geometry = new T.PlaneGeometry(width, height), uv = geometry.getAttribute('uv')
    const textWidth = Math.min(480, ctx.measureText(text).width) + 4
    for (let i = 0; i < uv.count; i++) {
      uv.setX(i, .5 + (uv.getX(i) - .5) * textWidth / 512)
      uv.setY(i, 1 - (row + 1 - uv.getY(i)) / 64)
    }
    const mesh = new T.Mesh(geometry, sheet.material)
    mesh.rotation.y = Math.PI / 2; mesh.position.set(...p); g.add(mesh)
    return mesh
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
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const y = p[1] + (r - (rows - 1) / 2) * 4.2, z = p[2] + (c - (cols - 1) / 2) * 4.2
      this.box(g, [.3, 3.3, 3.3], [p[0] + 4.65, y, z], '#596460')
      this.box(g, [.35, 2.6, 2.6], [p[0] + 4.85, y, z], '#202926')
      this.box(g, [.2, 1, 1], [p[0] + 5.1, y, z], '#bda16b')
    }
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
    for (const x of [-55, 55]) {
      this.box(shell, [4, 60, 151], [x, 49, 125], '#596460', true)
      this.box(shell, [12, 3, 151], [x < 0 ? -49 : 49, 33, 125], '#aeb5b6')
    }
    for (const z of [58, 190]) this.box(shell, [106, 5, 8], [0, 23, z], '#596460')
    this.box(shell, [4, 210, 8], [83, 280, 174], '#596460', true)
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
      this.connector(g, [45, 85, -51], 2, 4)
      this.connector(g, [0, 85, -51], 2, 4)
    })
    this.rig('board', g => {
      this.box(g, [1.6, 305, 244], [-63.7, 267.5, -55], '#344d43', true)
      // Recessed LGA contact field stays behind the installed CPU substrate.
      this.box(g, [.6, 46, 46], [-62.5, 315, -68], '#202926')
      for (let y = 295; y <= 335; y += 2.4) for (let z = -88; z <= -48; z += 2.4) {
        if (Math.abs(y - 315) < 7 && Math.abs(z + 68) < 7) continue
        this.box(g, [.18, .9, 1.2], [-62.1, y, z], '#bda16b')
      }
      for (const y of [289, 341]) this.box(g, [7, 5, 58], [-59.4, y, -68], '#202926')
      for (const z of [-96, -40]) this.box(g, [7, 57, 4], [-59.4, 315, z], '#202926')
      for (const y of [291, 339]) this.box(g, [2, 4, 52], [-54.8, y, -68], '#aeb5b6')
      for (const z of [-93, -43]) this.box(g, [2, 50, 4], [-54.8, 315, z], '#aeb5b6')
      this.cylinder(g, 2, 42, [-56, 342, -68], '#aeb5b6', 'z')
      this.line(g, [[-54, 342, -35], [-54, 288, -35], [-54, 284, -42]], 1.3, '#aeb5b6')
      this.box(g, [3, 9, 4], [-54, 285, -41], '#202926')
      for (const y of [288, 342]) for (const z of [-96, -40]) this.cylinder(g, 1.5, 1, [-55, y, z], '#aeb5b6')
      this.label(g, 'LGA / CPU', [-62.7, 278, -70], 27)
      for (const [index, z] of [5, 22, 39, 56].entries()) {
        this.box(g, [1.8, 139, 8], [-61.9, 310, z], '#202926')
        for (const dz of [-3, 3]) this.box(g, [9, 137, 2], [-58.3, 310, z + dz], '#202926')
        for (let y = 246; y < 375; y += 2) for (const dz of [-1.7, 1.7]) this.box(g, [3.5, .65, .28], [-58.6, y, z + dz], '#bda16b')
        this.box(g, [5, 2, 4], [-60, 303, z], '#202926')
        for (const y of [239, 381]) {
          this.box(g, [10, 6, 8], [-58, y, z], '#202926')
          const latch = this.box(g, [7, 7, 6], [-53, y, z], '#596460')
          latch.rotation.z = y < 310 ? -.22 : .22
          this.cylinder(g, 1.2, 8.4, [-57, y, z], '#aeb5b6', 'z')
        }
        this.label(g, ['A1', 'A2', 'B1', 'B2'][index], [-62.7, 231, z], 7)
      }
      this.label(g, 'DDR5', [-62.7, 398, 31], 25)
      for (const [y, z, length] of [[190, -78, 150], [166, -126, 42], [130, -119, 42]]) {
        this.box(g, [1.8, 10, length + 4], [-61.9, y, z], '#202926')
        for (const dy of [-4, 4]) this.box(g, [9, 2, length], [-58.3, y + dy, z], '#202926')
        for (const end of [-1, 1]) this.box(g, [9, 8, 2], [-58.3, y, z + end * length / 2], '#202926')
        for (let dz = -length / 2 + 3; dz < length / 2 - 2; dz += 2) for (const dy of [-2.7, 2.7]) this.box(g, [3, .3, .65], [-58.5, y + dy, z + dz], '#bda16b')
        this.box(g, [5, 6, 2], [-59, y, z - length / 2 + 17], '#202926')
        if (length > 100) {
          this.box(g, [8, 12, 9], [-57.5, y, z + length / 2 + 5], '#596460')
          this.box(g, [2, 5, 6], [-52.5, y + 4, z + length / 2 + 5], '#202926')
        }
      }
      this.box(g, [.6, 7, 36], [-62.4, 176, -78], '#202926')
      this.label(g, 'PCIe x16', [-62, 176, -78], 31, '#e4e7db', 5)
      this.label(g, 'PCIe x1', [-62.7, 153, -120], 24)
      // M-key socket: floor, roof and end walls, rather than a solid plug.
      this.box(g, [1.5, 25, 8], [-62.1, 220, -12], '#202926')
      this.box(g, [1.6, 25, 8], [-56.8, 220, -12], '#202926')
      for (const y of [207, 233]) this.box(g, [6.8, 2, 8], [-59.4, y, -12], '#202926')
      this.box(g, [3, 2, 6], [-59.5, 223.5, -13], '#202926')
      for (let y = 209; y < 232; y += 1.2) {
        if (y > 222 && y < 225) continue
        this.box(g, [.35, .65, 5], [-60.8, y, -13], '#bda16b')
      }
      this.cylinder(g, 2.8, 2, [-61.7, 220, -93], '#bda16b', 'x', 6)
      this.box(g, [.6, 7, 43], [-62.4, 240, -59], '#202926')
      this.label(g, 'M.2 / 2280', [-62, 240, -59], 38, '#e4e7db', 5)
      this.label(g, 'M KEY', [-55.8, 237, -11], 15, '#e4e7db', 3)
      this.box(g, [13, 70, 30], [-56, 320, -135], '#596460', true)
      for (let y = 289; y < 351; y += 5) this.box(g, [5, 1.5, 30], [-47, y, -135], '#aeb5b6')
      this.box(g, [10, 20, 75], [-57.5, 390, -70], '#596460')
      for (let z = -104; z < -35; z += 5) this.box(g, [5, 20, 1.5], [-50, 390, z], '#aeb5b6')
      for (let y = 294; y < 345; y += 12) {
        this.box(g, [5, 8, 8], [-60, y, -110], '#202926')
        this.cylinder(g, 2.8, 7, [-59, y, -103], '#aeb5b6')
      }
      this.box(g, [12, 35, 40], [-56, 145, -25], '#596460', true)
      for (let z = -42; z < -7; z += 5) this.box(g, [2, 31, 1.5], [-49, 145, z], '#aeb5b6')
      for (const y of [275, 320, 370]) {
        this.box(g, [27, 35, 15], [-48, y, -168], '#aeb5b6', true)
        for (const dy of [-9, 9]) {
          this.box(g, [16, 6, .6], [-46, y + dy, -175.8], '#202926')
          this.box(g, [11, 1.5, .8], [-46, y + dy, -176.2], '#344d43')
          for (const dx of [-4, -1.3, 1.3, 4]) this.box(g, [1, .5, .4], [-46 + dx, y + dy, -176.7], '#bda16b')
        }
        this.box(g, [14, 26, .3], [-34.4, y, -168], '#202926').rotation.y = Math.PI / 2
      }
      this.connector(g, [-56, 312, 69], 12, 2)
      this.connector(g, [-56, 407, -128], 2, 4)
      this.connector(g, [-56, 396, -20], 1, 4)
      this.connector(g, [-56, 132, 54], 2, 5)
      this.label(g, 'ATX 24P', [-62.7, 350, 53], 22)
      this.label(g, 'EPS 8P', [-62.7, 418, -128], 22)
      this.label(g, 'CPU FAN', [-62.7, 408, -17], 22)
      this.label(g, 'F_PANEL', [-62.7, 119, 49], 24)
      for (const [y, z] of [[148, 54], [132, 30]]) {
        this.box(g, [9, 12, 17], [-58, y, z], '#202926')
        this.box(g, [.4, 7, 12], [-53.3, y, z], '#303936')
        this.box(g, [.5, 4, 9], [-53, y - 1, z], '#bda16b')
        this.box(g, [.6, 3, 3], [-52.9, y + 2, z + 5], '#202926')
      }
      this.label(g, 'SATA', [-62.7, 177, 54], 19)
      this.cylinder(g, 12, 3, [-61.3, 252, -125], '#202926')
      this.cylinder(g, 10, 2.5, [-58.6, 252, -125], '#aeb5b6')
      for (const y of [241, 263]) this.box(g, [4, 3, 7], [-58.5, y, -125], '#202926')
      this.box(g, [.7, 3, 8], [-57, 252, -117], '#aeb5b6')
      this.label(g, '+  CR2032', [-57.25, 252, -126], 16, '#202926')
      for (let i = 0; i < 8; i++) {
        this.cylinder(g, 3.2, 10, [-57, 365, -115 + i * 8], '#202926')
        this.cylinder(g, 2.9, .7, [-51.6, 365, -115 + i * 8], '#aeb5b6')
        this.box(g, [.1, .5, 3], [-51.2, 365, -115 + i * 8], '#202926')
      }
      for (const y of [125, 267, 410]) for (const z of [-165, -54, 55]) {
        this.cylinder(g, 3.5, 1.2, [-62.2, y, z], '#bda16b')
        this.cylinder(g, 2.1, 1.3, [-60.9, y, z], '#aeb5b6')
        this.box(g, [.15, .6, 2.7], [-60.2, y, z], '#202926')
      }
      for (let z = -150; z < -55; z += 6) this.box(g, [.08, 15, .25], [-62.84, 270, z], '#596460')
      this.label(g, 'ATX REV 1.0', [-62.7, 119, -65], 30)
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
      this.box(g, [1.6, 22, 76], [-59.8, 220, -58], '#244d69', true)
      for (const y of [209.2, 230.8]) this.box(g, [.3, .4, 72], [-58.9, y, -57], '#bda16b')
      // Separate edge segments leave a physical M-key notch at the socket end.
      for (const [y, height] of [[215.5, 13], [227.5, 7]]) {
        this.box(g, [1.2, height, 4], [-59.8, y, -18], '#244d69')
        for (let dy = -height / 2 + .65; dy < height / 2; dy += 1.1) this.box(g, [.15, .65, 3.6], [-59.12, y + dy, -18], '#bda16b')
      }
      for (const z of [-79, -53]) this.box(g, [2.4, 16, 16], [-57.8, 220, z], '#202926')
      this.box(g, [2.4, 12, 12], [-57.8, 220, -31], '#202926')
      this.label(g, 'NAND', [-56.5, 220, -79], 13, '#e4e7db', 3)
      this.label(g, 'CTRL', [-56.5, 220, -31], 10, '#e4e7db', 2.8)
      this.box(g, [3.4, 18, 28], [-54.8, 220, -55], '#596460')
      for (const y of [212, 228]) this.box(g, [1.5, 1, 28], [-52.4, y, -55], '#aeb5b6')
      this.box(g, [.2, 13.5, 26], [-53, 220, -55], '#d9ddce')
      this.label(g, 'LAB NVMe', [-52.8, 223, -55], 24, '#202926', 3.8)
      this.label(g, '1 TB', [-52.8, 217, -55], 21, '#202926', 5)
      for (const y of [211, 229]) for (const z of [-66, -40]) this.box(g, [.9, 1.2, 2], [-58.5, y, z], '#bda16b')
      const eye = new T.Mesh(new T.TorusGeometry(2, .65, 6, 16), this.mat('#bda16b')); eye.rotation.y = Math.PI / 2; eye.position.set(-59, 220, -93); g.add(eye)
      this.cylinder(g, 2.3, 1.4, [-58.3, 220, -93], '#aeb5b6')
      this.box(g, [.2, .65, 3.2], [-57.5, 220, -93], '#202926')
      this.box(g, [.2, 3.2, .65], [-57.5, 220, -93], '#202926')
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
    this.rig('hdd', g => {
      this.box(g, [101.6, 25, 147], [0, 51, 125], '#303936', true)
      const lid = this.box(g, [100, 1.6, 145], [0, 64.3, 125], '#aeb5b6')
      lid.geometry.dispose(); lid.geometry = new RoundedBoxGeometry(100, 1.6, 145, 2, 1)
      this.cylinder(g, 38, .5, [0, 65.4, 141], '#596460', 'y', 48)
      this.cylinder(g, 35, .5, [0, 65.7, 141], '#aeb5b6', 'y', 48)
      this.box(g, [77, .3, 53], [0, 66, 121], '#d9ddce')
      this.label(g, 'HDD  2 TB', [0, 66.3, 132], 66, '#202926', 13).rotation.set(-Math.PI / 2, 0, Math.PI)
      this.label(g, '3.5” SATA · 7200 RPM', [0, 66.3, 114], 68, '#202926', 6).rotation.set(-Math.PI / 2, 0, Math.PI)
      this.box(g, [83, 1.6, 67], [0, 37.5, 89], '#344d43')
      for (const x of [-23, 9, 29]) this.box(g, [13, 2, 15], [x, 35.8, 88], '#202926')
      for (const x of [-43, 43]) for (const z of [62, 125, 187]) {
        this.cylinder(g, 2.2, .8, [x, 65.4, z], '#202926', 'y')
        this.box(g, [2.5, .2, .6], [x, 65.9, z], '#aeb5b6')
      }
      for (const x of [-52, 52]) for (const z of [68, 120, 181]) {
        this.cylinder(g, 1.3, 10, [x, 49, z], '#aeb5b6')
        this.cylinder(g, 2.5, 1.4, [Math.sign(x) * 57.8, 49, z], '#aeb5b6')
        this.box(g, [.3, .6, 3], [Math.sign(x) * 58.6, 49, z], '#202926')
      }
      for (const [x, width, pins] of [[-12, 23, 15], [12, 11, 7]]) {
        this.box(g, [width, 6, 4], [x, 47, 51], '#202926')
        this.box(g, [width - 2, 2, .5], [x, 47, 48.7], '#344d43')
        for (let n = 0; n < pins; n++) this.box(g, [.65, 1.2, .2], [x + (n - (pins - 1) / 2) * 1.3, 47, 48.3], '#bda16b')
        this.box(g, [1.2, 3, 1], [x + width / 2 - 1, 48, 48.4], '#202926')
      }
      this.label(g, 'HDD · 3.5”', [51, 51, 124], 72, '#e4e7db', 11)
    })
    this.rig('sata', g => {
      for (const z of [44, 120]) {
        this.box(g, [3, 110, 6], [83, 76, z], '#596460', true)
        this.box(g, [8, 110, 2], [87, 76, z], '#596460')
        for (const y of [45, 107]) {
          this.box(g, [6, 9, 5], [87, y, z < 83 ? 48 : 118], '#596460')
          this.cylinder(g, 1.6, 1, [88, y, z < 83 ? 43.5 : 122.5], '#aeb5b6', 'z')
        }
      }
      for (const y of [24, 128]) this.box(g, [3, 5, 76], [83, y, 83], '#596460')
      const body = this.box(g, [6, 100, 70], [87.5, 76, 83], '#303936', true)
      body.geometry.dispose(); body.geometry = new RoundedBoxGeometry(6, 100, 70, 2, .8)
      this.box(g, [.2, 98, 68], [90.57, 76, 83], '#202926')
      const lid = this.box(g, [.8, 98.8, 68.8], [91.05, 76, 83], '#596460', true)
      lid.geometry.dispose(); lid.geometry = new RoundedBoxGeometry(.8, 98.8, 68.8, 2, .3)
      this.box(g, [.12, 72, 54], [91.52, 78, 83], '#d9ddce')
      this.label(g, 'SSD', [91.62, 99, 83], 37, '#202926', 18)
      this.label(g, '1 TB', [91.62, 77, 83], 37, '#202926', 16)
      this.label(g, '2.5” SATA', [91.62, 58, 83], 45, '#202926', 10)
      for (const y of [32, 120]) for (const z of [54, 112]) {
        this.cylinder(g, 1.25, .3, [91.45, y, z], '#202926')
        this.box(g, [.1, .35, 1.5], [91.64, y, z], '#aeb5b6')
        this.box(g, [.1, 1.5, .35], [91.64, y, z], '#aeb5b6')
      }
      // One SATA housing, with separate recessed 7- and 15-pin L-keyed bays.
      this.box(g, [5.5, 1.5, 43], [87.5, 25.4, 85], '#202926')
      for (const [z, width, pins] of [[70, 11, 7], [92, 23, 15]]) {
        this.box(g, [1, 5, width], [85.2, 23.5, z], '#202926')
        this.box(g, [1, 5, width], [90.2, 23.5, z], '#202926')
        for (const end of [-1, 1]) this.box(g, [5, 5, 1], [87.7, 23.5, z + end * width / 2], '#202926')
        this.box(g, [1, 3, width - 2], [88, 23.5, z], '#344d43')
        for (let i = 0; i < pins; i++) this.box(g, [.18, 2.6, .55], [88.6, 23.5, z - (pins - 1) * .65 + i * 1.3], '#bda16b')
        this.box(g, [2, 3, 1.2], [88.8, 23.5, z + width / 2 - 1.2], '#202926')
      }
      const mount = new T.Vector3(0, 204, 47)
      for (const child of g.children) child.position.add(mount)
      for (const solid of this.solids.filter(s => s.id === 'sata')) solid.box.translate(mount)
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
    this.rig('atx24', g => this.connector(g, [-45, 312, 69], 12, 2))
    this.rig('eps', g => this.connector(g, [-45, 407, -128], 2, 4))
    this.rig('pcie', g => this.connector(g, [73, 182, 43], 2, 4))
    this.rig('sataCable', g => {
      this.box(g, [9, 6, 23], [91, 224, 139], '#202926')
      this.box(g, [9, 6, 11], [91, 224, 117], '#202926')
      this.box(g, [23, 5, 7], [-12, 47, 48], '#202926')
      this.box(g, [11, 5, 7], [12, 47, 48], '#202926')
      for (const [y, z] of [[148, 54], [132, 30]]) this.box(g, [9, 7, 12], [-49, y, z], '#202926')
    })
    this.rig('front', g => {
      for (const [y, z] of [[132, 54], [141, -112], [135, 15]]) {
        this.line(g, [[-54, y, z], [-35, y, z], [-35, 108, z], [-95, 108, 135], [-95, 429, 192], [-25, 429, 205]], 1.6)
        this.connector(g, [-46, y, z], 2, 3)
      }
    })
    this.rig('manage', g => {
      for (const z of [109, 177]) this.box(g, [8, 310, 3], [-103, 270, z], '#596460')
      CABLE_TIES.forEach((y, i) => {
        const z = 118 + i * 7
        // Four sides leave a real opening for each threaded strap.
        for (const dz of [-4.7, 4.7]) this.box(g, [3, 14, 1.4], [-105, y, z + dz], '#aeb5b6')
        for (const dy of [-6.3, 6.3]) this.box(g, [3, 1.4, 10], [-105, y + dy, z], '#aeb5b6')
        this.cylinder(g, 1.5, 1, [-103, y + 10, z], '#aeb5b6')
      })
      this.label(g, 'CABLE CHANNEL', [-103, 429, 143], 62)
    })
    this.rig('panel', g => {
      const glass = new T.MeshPhysicalMaterial({ color: '#c7d6ce', transparent: true, opacity: .17, roughness: .15, depthWrite: false })
      const pane = new T.Mesh(new T.BoxGeometry(3, 434, 414), glass); pane.position.set(113, 227, 0); g.add(pane)
      for (const y of [10, 444]) this.box(g, [5, 9, 420], [113, y, 0], '#303936', true)
      for (const z of [-207, 207]) this.box(g, [5, 426, 8], [113, 227, z], '#303936', true)
      for (const y of [18, 436]) for (const z of [-199, 199]) this.cylinder(g, 4, 6, [117, y, z], '#aeb5b6')
    })
    // Loose components occupy separate bays to the left of the side-entry path.
    const loose: AtxId[] = ['board', 'psu', 'cpu', 'ram', 'm2', 'cooler', 'sata', 'gpu', 'panel', 'hdd']
    const bays: V[] = [[-360, 0, -300], [-360, 0, 0], [-360, 0, 260], [-550, 0, -300], [-550, 0, 0], [-550, 0, 260], [-750, 0, -300], [-750, 0, 0], [-750, 0, 500], [-950, 0, 100]]
    const cradles = new T.Group(); this.scene.add(cradles)
    loose.forEach((id, i) => {
      const g = this.groups.get(id)!; const bounds = new T.Box3().setFromObject(g)
      const center = bounds.getCenter(new T.Vector3())
      const size = bounds.getSize(new T.Vector3())
      this.box(cradles, [Math.max(35, size.x + 16), 8, size.z + 16], [bays[i][0], 1, bays[i][2]], '#596460')
      const home = new T.Vector3(bays[i][0] - center.x, 5 - bounds.min.y, bays[i][2] - center.z)
      this.homes.set(id, home)
    })
    // Vertex colours retain individual finishes without one draw call per paint colour.
    const finishes = new Map<string, T.MeshStandardMaterial>()
    for (const g of [shell, cradles, ...this.groups.values()]) {
      g.updateMatrixWorld(true)
      const buckets = new Map<T.Material, { meshes: T.Mesh[]; geometries: T.BufferGeometry[] }>()
      g.traverse(o => {
        if (!(o instanceof T.Mesh) || Array.isArray(o.material)) return
        if (o.material !== this.labelSheet?.material && (!(o.material instanceof T.MeshStandardMaterial) || o.material.transparent)) return
        const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld)
        let material = o.material
        if (material instanceof T.MeshStandardMaterial && material !== this.materials.get('#799b55')) {
          const key = `${material.metalness}/${material.roughness}`
          if (!finishes.has(key)) finishes.set(key, new T.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, metalness: material.metalness, roughness: material.roughness }))
          const color = material.color, count = geometry.getAttribute('position').count
          const colors = new Float32Array(count * 3)
          for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3)
          geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
          material = finishes.get(key)!
        }
        const entry = buckets.get(material) ?? { meshes: [], geometries: [] }
        entry.meshes.push(o); entry.geometries.push(geometry); buckets.set(material, entry)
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
  inspect(id: 'board' | 'sata' | 'm2' | 'hdd') {
    if (!this.state || this.state.phase !== 'intro') return
    this.sync(this.state, false)
    this.inspection = id
    const storage = id === 'hdd' || id === 'sata'
    for (const child of this.scene.children) if (child instanceof T.Group) child.visible = storage ? ['case', 'hdd', 'sata', 'sataCable', 'manage', 'psu', 'board'].includes(child.name) : child === this.groups.get(id) || id === 'm2' && child === this.groups.get('board')
    const group = this.groups.get(id)!
    group.position.set(0, 0, 0)
    const center = new T.Box3().setFromObject(group).getCenter(new T.Vector3())
    if (id === 'm2') center.set(-57, 218, -54)
    this.controls.target.copy(center)
    this.controls.minDistance = id === 'board' ? 220 : 75
    const distance = id === 'board' ? 580 : id === 'm2' ? 170 : id === 'hdd' ? 270 : 225
    this.camera.position.copy(center).add(id === 'hdd' ? new T.Vector3(distance * .65, distance * .8, -distance * .6) : id === 'm2' ? new T.Vector3(distance, distance * .4, -distance * .5) : new T.Vector3(distance, distance * .3, distance * .35))
    this.controls.update()
  }
  cableView() {
    this.exploded = false
    if (this.state) this.sync(this.state, false)
    this.controls.minDistance = 220
    this.controls.target.set(-62, 265, 142)
    this.camera.position.set(468, 290, -58)
    this.controls.update()
  }
  view(close = this.close) {
    if (this.inspection && this.state) this.sync(this.state, false)
    this.controls.minDistance = 350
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
    if (this.inspection) {
      this.inspection = null
      for (const child of this.scene.children) if (child instanceof T.Group) child.visible = true
    }
    const phaseChanged = this.state?.phase !== state.phase
    if (phaseChanged || this.drag?.held) this.drag?.abort()
    this.cancelMove?.(); this.state = state
    this.harness.sync(state, animate && !phaseChanged)
    if (phaseChanged) this.view(false)
    const intro = state.phase === 'intro'
    for (const [id, g] of this.groups) {
      const has = intro || state.completed.includes(id)
      const loose = this.homes.get(id)
      g.visible = !!loose || has
      if (id === 'manage') g.visible = !this.exploded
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
    const path = changed[0][0] === 'hdd'
      ? [home, new T.Vector3(home.x, 650, home.z), new T.Vector3(400, 650, 0), new T.Vector3(400, 100, 0), new T.Vector3(0, 100, 0), new T.Vector3()]
      : [home, new T.Vector3(home.x, 650, home.z), new T.Vector3(400, 650, 0), new T.Vector3(400, 0, 0), new T.Vector3()]
    if (!installing) path.reverse()
    const began = performance.now(); let raf = 0
    this.busy = true; this.onBusy(true)
    const tick = () => {
      const t = Math.min(1, (performance.now() - began) / 1100)
      const segments = path.length - 1
      const segment = Math.min(segments - 1, Math.floor(t * segments))
      group.position.lerpVectors(path[segment], path[segment + 1], t * segments - segment)
      if (t < 1) raf = requestAnimationFrame(tick)
      else { this.busy = false; this.onBusy(false); this.cancelMove = null }
    }
    raf = requestAnimationFrame(tick)
    this.cancelMove = () => { cancelAnimationFrame(raf); this.busy = false; this.cancelMove = null }
  }
  diagnostics() {
    let inspectionFits = true
    if (this.inspection) {
      const bounds = new T.Box3().setFromObject(this.groups.get(this.inspection)!)
      for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
        const p = new T.Vector3(x, y, z).project(this.camera)
        if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || p.z < -1 || p.z > 1) inspectionFits = false
      }
    }
    const boxes = this.solids.filter(s => s.id === 'case' || this.groups.get(s.id as AtxId)?.visible).map(s => ({ id: s.id, box: s.box.clone().translate(this.groups.get(s.id as AtxId)?.position ?? new T.Vector3()) }))
    const collisions: string[] = []
    for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
      if (boxes[a].id === boxes[b].id) continue
      const overlap = boxes[a].box.clone().intersect(boxes[b].box).getSize(new T.Vector3())
      if (Math.min(overlap.x, overlap.y, overlap.z) > .15) collisions.push(`${boxes[a].id}/${boxes[b].id}`)
    }
    for (const cable of [...this.cables, ...this.harness.paths]) {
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
    return { inspectionFits, drag: this.drag.diagnostics(), cableManagement: this.harness.diagnostics(), channelClosed: this.channelCover.visible, drawCalls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, dpr: this.renderer.getPixelRatio(), busy: this.busy || this.harness.moving, collisions: [...new Set(collisions)], bounds: boxes.map(b => ({ id: b.id, min: b.box.min.toArray(), max: b.box.max.toArray() })) }
  }
  dispose() {
    this.harness.dispose()
    this.drag.dispose()
    this.cancelMove?.(); cancelAnimationFrame(this.frame); this.observer.disconnect(); this.visibility.disconnect(); this.controls.dispose()
    this.scene.traverse(o => { if (o instanceof T.Mesh || o instanceof T.LineSegments) { o.geometry.dispose(); const mats = Array.isArray(o.material) ? o.material : [o.material]; for (const m of mats) { (m as T.MeshStandardMaterial).map?.dispose(); m.dispose() } } })
    this.renderer.dispose(); this.renderer.domElement.remove()
  }
}
