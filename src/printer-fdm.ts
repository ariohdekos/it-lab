import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FDM_TYPES, LAYERS, MATERIALS } from './printer-config'
import type { FdmType } from './printer-config'
import type { PrinterState } from './printer-state'
import { buildSpool, box, canvasTexture, cylinder, peiTexture, rounded, std } from './printer-parts'
import type { Machine } from './printer-machines'

const LAYER_H = .036
const BED_TOP = .814
const HEAD_GAP = .34
const PRINT_PLANE = 2.25
const vaseRadius = (t: number) => .32 + .19 * Math.sin(t * Math.PI * 1.75) + .14 * t
const label = (text: string, background = '#242d32', color = '#f2ede0') => canvasTexture(512, 128, (ctx, w, h) => {
  ctx.fillStyle = background; ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = color; ctx.font = 'bold 48px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(text, w / 2, h / 2, w - 24)
})

// Merge only stationary subassemblies; the bed, carriage, fans and screen remain live.
function mergeStatic(group: THREE.Group) {
  group.updateMatrixWorld(true)
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const meshes: THREE.Mesh[] = []
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh) || Array.isArray(object.material) || object.material.transparent || object.parent?.userData.animated) return
    const geometry = object.geometry.clone().applyMatrix4(new THREE.Matrix4().copy(group.matrixWorld).invert().multiply(object.matrixWorld))
    const list = batches.get(object.material) ?? []
    list.push(geometry); batches.set(object.material, list); meshes.push(object)
  })
  meshes.forEach(mesh => { mesh.removeFromParent(); mesh.geometry.dispose() })
  batches.forEach((list, material) => {
    const normalized = list.map(g => g.index ? g.toNonIndexed() : g)
    const geometry = mergeGeometries(normalized, false)!
    new Set([...list, ...normalized]).forEach(g => g.dispose())
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  })
}

export function buildFdm(type: FdmType = 'open'): Machine {
  const closed = type === 'closed'
  const root = new THREE.Group(), frame = new THREE.Group(), bedGroup = new THREE.Group(), bedHardware = new THREE.Group()
  const gantry = new THREE.Group(), bridge = new THREE.Group(), head = new THREE.Group(), headBody = new THREE.Group()
  const spool = new THREE.Group(), fans: THREE.Group[] = []
  const layers: THREE.Mesh[] = [], cornerPicks: THREE.Object3D[] = [], cornerRings: THREE.Mesh[] = []
  root.add(frame, bedGroup, gantry, spool); bedGroup.add(bedHardware); gantry.add(bridge, head); head.add(headBody)
  const metal = std('#555e66', { metalness: .65, roughness: .36 })
  const steel = std('#b3bdc3', { metalness: .8, roughness: .25 })
  const dark = std('#252b31', { metalness: .35, roughness: .48 })
  const rubber = std('#151b20', { roughness: .85 })
  const accent = std(closed ? '#80aa82' : '#dd7744', { metalness: .2, roughness: .48 })
  const brass = std('#b68b4d', { metalness: .7, roughness: .34 })
  const glass = std('#b0ced4', { transparent: true, opacity: .17, depthWrite: false, roughness: .16, metalness: .3, side: THREE.DoubleSide })
  const pei = std('#b9a16d', { bumpMap: peiTexture(), bumpScale: .012, roughness: .88, metalness: .15 })
  const carbon = std('#23272b', { metalness: .4, roughness: .42 })
  const printMat = std(MATERIALS.pla.color, { roughness: .62, side: THREE.DoubleSide })
  const addBox = (g: THREE.Group, size: number[], at: number[], mat = dark) => g.add(box(size[0], size[1], size[2], mat, at[0], at[1], at[2]))
  const rod = (g: THREE.Group, a: number[], b: number[], radius: number, mat = steel) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b)
    const mesh = cylinder(radius, radius, start.distanceTo(end), mat, 16)
    mesh.position.copy(start).add(end).multiplyScalar(.5)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize())
    mesh.castShadow = true; g.add(mesh)
  }
  const plaque = (g: THREE.Group, text: string, size: number[], at: number[]) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), std('#ffffff', { map: label(text), roughness: .6 }))
    mesh.position.set(...at as [number, number, number]); g.add(mesh)
    return mesh
  }
  const extrusion = (g: THREE.Group, a: number[], size: number[]) => {
    addBox(g, size, a, metal)
    // Real recessed-looking T-slot channels and colored end caps.
    if (size[1] > size[0]) {
      for (const dx of [-.04, .04]) addBox(g, [.018, size[1] - .05, .014], [a[0] + dx, a[1], a[2] + size[2] / 2], rubber)
      addBox(g, [size[0] + .01, .025, size[2] + .01], [a[0], a[1] + size[1] / 2, a[2]], accent)
    } else addBox(g, [size[0] - .08, .026, .014], [a[0], a[1], a[2] + size[2] / 2], rubber)
  }
  const fan = (g: THREE.Group, at: number[], radius: number) => {
    addBox(g, [radius * 2.4, radius * 2.4, .075], at, dark)
    const circle = new THREE.Mesh(new THREE.CircleGeometry(radius, 32), rubber)
    circle.position.set(at[0], at[1], at[2] + .04); g.add(circle)
    const rotor = new THREE.Group(); rotor.userData.animated = true; rotor.position.set(at[0], at[1], at[2] + .05); g.add(rotor); fans.push(rotor)
    for (let i = 0; i < 7; i++) {
      const angle = i * Math.PI * 2 / 7
      const blade = box(radius * .36, radius * .85, .012, metal, Math.sin(angle) * radius * .48, Math.cos(angle) * radius * .48, 0)
      blade.rotation.z = -angle + .4; rotor.add(blade)
    }
    for (const r of [radius * .45, radius * .85]) {
      const guard = new THREE.Mesh(new THREE.TorusGeometry(r, .006, 5, 28), steel)
      guard.position.set(at[0], at[1], at[2] + .065); g.add(guard)
    }
    for (const side of [-1, 1]) rod(g, [at[0] + side * radius, at[1], at[2] + .068], [at[0], at[1] + side * radius, at[2] + .068], .005, steel)
  }

  // Low electronics deck, rubber feet and serviceable front panel.
  const base = rounded(closed ? 2.94 : 3.18, .38, closed ? 2.94 : 3.22, .055, dark)
  base.position.y = .28; frame.add(base)
  for (const x of [-1.22, 1.22]) for (const z of [-1.2, 1.2]) rod(frame, [x, .025, z], [x, .1, z], .11, rubber)
  for (let i = 0; i < 9; i++) addBox(frame, [.024, .1, .008], [-.98 + i * .07, .28, closed ? 1.475 : 1.615], rubber)
  const frontZ = closed ? 1.48 : 1.63
  plaque(frame, FDM_TYPES[type].model, [.7, .18], [-.7, closed ? 3.28 : .44, frontZ + .01])
  const power = cylinder(.04, .04, .02, accent, 24); power.rotation.x = Math.PI / 2; power.position.set(1.21, .27, frontZ); frame.add(power)
  plaque(frame, '⏻', [.07, .07], [1.21, .27, frontZ + .015])

  const screenCanvas = document.createElement('canvas'); screenCanvas.width = 512; screenCanvas.height = 256
  const screenTexture = new THREE.CanvasTexture(screenCanvas); screenTexture.colorSpace = THREE.SRGBColorSpace
  const screenGroup = new THREE.Group()
  screenGroup.position.set(closed ? .67 : 1.34, closed ? 3.27 : .49, frontZ + .035)
  if (!closed) screenGroup.rotation.x = -.25
  const bezel = rounded(.82, .42, .1, .025, dark); screenGroup.add(bezel)
  const display = new THREE.Mesh(new THREE.PlaneGeometry(.62, .31), new THREE.MeshBasicMaterial({ map: screenTexture, toneMapped: false }))
  display.position.set(-.065, 0, .055); screenGroup.add(display)
  for (const y of [-.1, 0, .1]) {
    const button = cylinder(.024, .024, .018, accent, 16); button.rotation.x = Math.PI / 2; button.position.set(.315, y, .058); screenGroup.add(button)
  }
  frame.add(screenGroup)

  const screwAt = closed ? [[-1.14, -.99], [1.14, -.99], [0, 1.04]] : [[-1.18, -.2], [1.18, -.2]]
  for (const [x, z] of screwAt) {
    rod(frame, [x, .5, z], [x, 3.18, z], .027)
    // Helical thread is geometry, rather than plain silver cylinders.
    const helix = Array.from({ length: 401 }, (_, i) => new THREE.Vector3(x + Math.cos(i * Math.PI / 5) * .032, .53 + i / 400 * 2.59, z + Math.sin(i * Math.PI / 5) * .032))
    frame.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix), 400, .006, 4), steel))
    addBox(frame, [.18, .15, .18], [x, .55, z], dark)
    rod(frame, [x, .61, z], [x, .72, z], .052, accent)
  }

  if (!closed) {
    for (const x of [-1.38, 1.38]) {
      extrusion(frame, [x, 1.88, -.2], [.18, 2.8, .2])
      addBox(frame, [.34, .12, .5], [x, .52, -.2], dark)
      for (const z of [-.37, -.03]) rod(frame, [x, .565, z], [x, .59, z], .028, steel)
    }
    extrusion(frame, [0, 3.3, -.2], [2.96, .18, .2])
    plaque(frame, 'OPEN · X / Y / Z', [.94, .13], [.4, 3.3, -.09])
    // Y carriage, timing belt and front tensioner below the heated bed.
    for (const x of [-.35, .35]) rod(frame, [x, .62, -1.25], [x, .62, 1.3], .035)
    addBox(frame, [.055, .02, 2.7], [0, .63, 0], rubber)
    addBox(frame, [.26, .13, .22], [0, .62, 1.3], dark)
    rod(frame, [0, .62, 1.39], [0, .62, 1.48], .057, accent)
    extrusion(bridge, [0, 0, -.18], [2.75, .14, .18])
    addBox(bridge, [2.55, .025, .016], [0, .01, -.075], rubber)
    for (const x of [-1.25, 1.25]) {
      addBox(bridge, [.23, .32, .15], [x, 0, -.19], dark)
      for (const y of [-.09, .09]) rod(bridge, [x, y, -.18], [x, y, -.03], .05, rubber)
    }
  } else {
    // Continuous enclosure: smoked side windows, solid rear, roof and hinged glass door.
    for (const x of [-1.38, 1.38]) for (const z of [-1.38, 1.38]) addBox(frame, [.16, 2.82, .16], [x, 1.87, z], dark)
    for (const y of [.51, 3.2]) {
      for (const z of [-1.4, 1.4]) addBox(frame, [2.9, .16, .15], [0, y, z], dark)
      for (const x of [-1.4, 1.4]) addBox(frame, [.15, .16, 2.9], [x, y, 0], dark)
    }
    for (const z of [-1.32, 1.32]) addBox(frame, [2.88, .22, .24], [0, 3.35, z], metal)
    for (const x of [-1.32, 1.32]) addBox(frame, [.24, .22, 2.4], [x, 3.35, 0], metal)
    addBox(frame, [2.5, .018, 2.45], [0, 3.47, 0], glass)
    // Four solid sections leave a real 0.12-wide feedthrough at (0.72, 3.03).
    addBox(frame, [2.6, 2.445, .065], [0, 1.7475, -1.4], dark)
    addBox(frame, [2.6, .085, .065], [0, 3.1325, -1.4], dark)
    addBox(frame, [1.96, .12, .065], [-.32, 3.03, -1.4], dark)
    addBox(frame, [.52, .12, .065], [1.04, 3.03, -1.4], dark)
    for (const x of [-1.43, 1.43]) {
      addBox(frame, [.024, 2.48, 2.6], [x, 1.86, 0], glass)
      addBox(frame, [.04, .24, 2.6], [x, .62, 0], metal)
      for (let i = 0; i < 11; i++) addBox(frame, [.045, .07, .13], [x, .62, -.9 + i * .18], rubber)
      addBox(frame, [.08, .055, .42], [x, 3.16, 0], rubber)
    }
    addBox(frame, [2.58, 2.5, .025], [0, 1.86, 1.425], glass)
    for (const x of [-1.285, 1.285]) addBox(frame, [.028, 2.5, .028], [x, 1.86, 1.425], metal)
    for (const y of [.61, 3.11]) addBox(frame, [2.58, .026, .028], [0, y, 1.425], metal)
    for (const y of [1, 2.6]) addBox(frame, [.1, .19, .09], [-1.32, y, 1.45], metal)
    for (const y of [1.45, 1.82]) addBox(frame, [.06, .045, .14], [1.08, y, 1.49], dark)
    addBox(frame, [.065, .42, .065], [1.08, 1.635, 1.58], dark)
    plaque(frame, 'CORE XY', [.62, .15], [0, 3.28, 1.49])
    // Parallel carbon X rods ride on Y rails. Two belt levels run around corner idlers.
    for (const x of [-1.14, 1.14]) rod(frame, [x, 2.59, -1.15], [x, 2.59, 1.15], .036, carbon)
    for (const z of [-.13, .13]) rod(bridge, [-1.17, 0, z], [1.17, 0, z], .034, carbon)
    for (const [y, z] of [[.15, -.08], [.21, .08]]) {
      rod(bridge, [-1.19, y, z], [1.19, y, z], .009, rubber)
      for (const x of [-1.19, 1.19]) rod(bridge, [x, y - .025, z], [x, y + .025, z], .045, steel)
    }
    for (const z of [-1.445, -1.355]) {
      const grommet = new THREE.Mesh(new THREE.TorusGeometry(.046, .014, 8, 24), rubber)
      grommet.position.set(.72, 3.03, z); frame.add(grommet)
    }
    for (const y of [2.74, 2.8]) {
      for (const x of [-1.19, 1.19]) rod(frame, [x, y, -1.2], [x, y, 1.2], .009, rubber)
      for (const z of [-1.2, 1.2]) rod(frame, [-1.19, y, z], [1.19, y, z], .009, rubber)
    }
    for (const x of [-1.19, 1.19]) for (const z of [-1.2, 1.2]) rod(frame, [x, 2.71, z], [x, 2.84, z], .05, steel)
    for (const x of [-1.14, 1.14]) addBox(bridge, [.17, .19, .32], [x, 0, 0], dark)
    fan(frame, [.78, 1.9, -1.34], .24)
    addBox(frame, [1.2, .028, .035], [-.3, 3.04, -1.31], std('#e3f5e8', { emissive: '#cce5d4', emissiveIntensity: .8 }))
  }

  // Heated aluminum sandwich with removable textured PEI sheet and pull tab.
  const bedSize = closed ? 1.92 : 2.04
  addBox(bedHardware, [bedSize, .05, bedSize], [0, .73, 0], metal)
  addBox(bedHardware, [bedSize - .04, .038, bedSize - .04], [0, .774, 0], rubber)
  addBox(bedHardware, [bedSize - .06, .016, bedSize - .06], [0, .806, 0], pei)
  addBox(bedHardware, [.36, .016, .12], [0, .806, bedSize / 2], pei)
  const peiMark = plaque(bedHardware, 'PEI · HOT', [.45, .11], [0, .816, .8]); peiMark.rotation.x = -Math.PI / 2
  if (!closed) for (const x of [-.8, .8]) for (const z of [-.8, .8]) {
    rod(bedHardware, [x, .61, z], [x, .7, z], .026, steel)
    rod(bedHardware, [x, .61, z], [x, .64, z], .071, accent)
    for (let i = 0; i < 4; i++) {
      const spring = new THREE.Mesh(new THREE.TorusGeometry(.03, .006, 5, 16), steel)
      spring.rotation.x = Math.PI / 2; spring.position.set(x, .65 + i * .012, z); bedHardware.add(spring)
    }
  }
  else for (const [x, z] of screwAt) {
    rod(bedHardware, [x, .69, z], [0, .69, 0], .04, metal)
    rod(bedHardware, [x, .64, z], [x, .76, z], .065, brass)
  }
  if (!closed) for (const x of [-.35, .35]) for (const z of [-.55, .55]) addBox(bedHardware, [.17, .12, .2], [x, .65, z], dark)
  for (const [x, z] of [[-.8, -.8], [.8, -.8], [-.8, .8], [.8, .8]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(.046, .071, 24), new THREE.MeshBasicMaterial({ color: '#e58042', side: THREE.DoubleSide }))
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, BED_TOP + .004, z); bedGroup.add(ring); cornerRings.push(ring)
    const pick = new THREE.Mesh(new THREE.SphereGeometry(.22, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
    pick.userData.pick = `corner:${cornerPicks.length}`; pick.position.copy(ring.position); bedGroup.add(pick); cornerPicks.push(pick)
  }

  // Direct-drive extruder, heatsink, guarded fan, two cooling ducts and exposed brass nozzle.
  addBox(headBody, [.38, .39, .28], [0, .1, 0], dark)
  addBox(headBody, [.4, .085, .3], [0, .325, 0], accent)
  for (let i = 0; i < 5; i++) addBox(headBody, [.18, .017, .2], [0, -.05 - i * .026, 0], steel)
  addBox(headBody, [.17, .07, .17], [0, -.21, 0], rubber)
  const nozzle = new THREE.Mesh(new THREE.ConeGeometry(.043, .12, 16), brass)
  nozzle.rotation.x = Math.PI; nozzle.position.y = -.28; headBody.add(nozzle)
  fan(head, [0, .115, .17], .12)
  for (const x of [-.19, .19]) {
    addBox(headBody, [.1, .24, .18], [x, -.08, .12], dark)
    addBox(headBody, [.13, .04, .12], [x * .75, -.21, .09], accent)
  }
  rod(headBody, [0, .34, 0], [0, .41, 0], .035, steel)
  plaque(headBody, closed ? 'XY' : 'DIRECT', [.24, .055], [0, .305, .155])

  const spoolParts = buildSpool(.5, .28, MATERIALS.pla.color); spool.add(spoolParts.group)
  spool.position.set(closed ? .72 : -.55, closed ? 2.45 : 3.93, closed ? -1.83 : -.2)
  const axleZ = closed ? [-2.05, -1.36] : [-.53, .025]
  rod(frame, [spool.position.x, spool.position.y, axleZ[0]], [spool.position.x, spool.position.y, axleZ[1]], .065, steel)
  for (const z of axleZ) rod(frame, [spool.position.x, spool.position.y, z - .015], [spool.position.x, spool.position.y, z + .015], .105, accent)
  if (closed) {
    addBox(frame, [.34, .5, .08], [.72, 2.22, -1.48], metal)
    rod(frame, [.72, 2.02, -1.52], [.72, 2.45, -1.61], .055, metal)
    for (const x of [.61, .83]) rod(frame, [x, 2.08, -1.54], [x, 2.08, -1.43], .028, steel)
  } else {
    addBox(frame, [.42, .1, .48], [-.55, 3.43, -.3], metal)
    addBox(frame, [.18, .58, .1], [-.55, 3.72, -.48], metal)
    rod(frame, [-.73, 3.48, -.48], [-.55, 3.92, -.48], .045, steel)
    for (const x of [-.69, -.41]) rod(frame, [x, 3.38, -.2], [x, 3.49, -.2], .028, steel)
    rod(frame, [.2, 3.3, -.08], [.2, 3.55, .2], .035, metal)
    const eye = new THREE.Mesh(new THREE.TorusGeometry(.055, .016, 8, 24), steel)
    eye.rotation.x = Math.PI / 2; eye.position.set(.2, 3.55, .28); frame.add(eye)
  }
  const spoolFace = new THREE.Mesh(new THREE.CircleGeometry(.32, 32), std('#ffffff', { map: label('PLA · 1.75', '#ddd4bd', '#273138'), roughness: .8 }))
  spoolFace.position.z = .155; spool.add(spoolFace)
  const spoolPick = new THREE.Mesh(new THREE.SphereGeometry(.56, 12, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  spoolPick.userData.pick = 'spool'; spoolPick.position.copy(spool.position); root.add(spoolPick)
  const filament = new THREE.Mesh(new THREE.BufferGeometry(), std(MATERIALS.pla.color, { roughness: .5 }))
  filament.frustumCulled = false; root.add(filament)
  let feedPoints: number[][] = [], feedEnd: number[] = [], feedKey = ''
  const chain: THREE.Mesh[] = []
  for (let i = 0; i < 24; i++) { const link = box(.09, .05, .09, rubber, 0, 0, 0); chain.push(link); root.add(link) }
  const bedCable = new THREE.Mesh(new THREE.BufferGeometry(), rubber); root.add(bedCable)
  let cableKey = ''

  for (let i = 0; i < LAYERS; i++) {
    const points = Array.from({ length: 5 }, (_, k) => new THREE.Vector2(vaseRadius((i + k / 4) / LAYERS) - (k === 0 || k === 4 ? .004 : 0), k / 4 * LAYER_H))
    const mesh = new THREE.Mesh(new THREE.LatheGeometry(points, 36), printMat)
    mesh.position.y = BED_TOP + i * LAYER_H; mesh.visible = false; mesh.castShadow = true; bedGroup.add(mesh); layers.push(mesh)
  }
  const brim = cylinder(.6, .6, .008, printMat, 36); brim.position.y = BED_TOP + .004; bedGroup.add(brim)
  let lastMaterial = '', screenKey = '', printTop = BED_TOP
  const sync = (s: PrinterState, shown: number, dt: number, now: number) => {
    if (s.material !== lastMaterial) {
      const material = MATERIALS[s.material] ?? MATERIALS.pla
      printMat.color.set(material.color); spoolParts.bodyMat.color.set(material.color); filament.material.color.set(material.color)
      const previous = (spoolFace.material as THREE.MeshStandardMaterial).map
      ;(spoolFace.material as THREE.MeshStandardMaterial).map = label(`${material.name} · 1.75`, '#ddd4bd', '#273138'); previous?.dispose()
      lastMaterial = s.material
    }
    const printing = s.phase === 'printing', height = shown * LAYERS * LAYER_H
    const theta = shown * LAYERS * Math.PI * 6, radius = vaseRadius(shown)
    head.position.x = printing ? Math.cos(theta) * radius : -.85
    gantry.position.set(0, closed ? PRINT_PLANE + HEAD_GAP : printing ? BED_TOP + height + HEAD_GAP : 2.05, closed && printing ? Math.sin(theta) * radius : 0)
    bedGroup.position.set(0, closed ? (printing || s.phase === 'done' ? PRINT_PLANE - BED_TOP - height : .65) : 0, !closed && printing ? -Math.sin(theta) * radius : 0)
    printTop = BED_TOP + bedGroup.position.y + height
    layers.forEach((layer, i) => { layer.visible = i < Math.ceil(shown * LAYERS); layer.scale.y = Math.max(.02, Math.min(1, shown * LAYERS - i)) })
    brim.visible = shown > 0
    cornerRings.forEach((ring, i) => { ring.visible = s.phase === 'prep'; (ring.material as THREE.MeshBasicMaterial).color.set(s.prep.includes(`corner:${i}`) ? '#77a575' : '#e58042') })
    if (printing) { spool.rotation.z -= dt * .6; fans.forEach(f => f.rotation.z += dt * 18) }
    root.updateMatrixWorld(true)
    const end = head.localToWorld(new THREE.Vector3(0, .41, 0))
    const nextFeedKey = end.toArray().join(',')
    if (nextFeedKey !== feedKey) {
      const path = new THREE.CurvePath<THREE.Vector3>()
      if (closed) {
        const start = spool.position.clone().add(new THREE.Vector3(0, .465, 0))
        const outside = new THREE.Vector3(.72, 3.03, -1.55)
        const inside = new THREE.Vector3(.72, 3.03, -1.25)
        path.add(new THREE.CubicBezierCurve3(start, new THREE.Vector3(.72, 3.08, -1.83), new THREE.Vector3(.72, 3.03, -1.68), outside))
        path.add(new THREE.LineCurve3(outside, inside))
        path.add(new THREE.CubicBezierCurve3(inside, new THREE.Vector3(.72, 3.22, -.95), end.clone().add(new THREE.Vector3(0, .22, 0)), end))
      } else {
        const start = spool.position.clone().add(new THREE.Vector3(.465, 0, 0))
        const guide = new THREE.Vector3(.2, 3.55, .28)
        path.add(new THREE.CubicBezierCurve3(start, new THREE.Vector3(.2, 4.2, -.2), new THREE.Vector3(.2, 3.85, .28), guide))
        path.add(new THREE.CubicBezierCurve3(guide, new THREE.Vector3(.2, 3.02, .28), end.clone().add(new THREE.Vector3(0, .25, 0)), end))
      }
      filament.geometry.dispose()
      filament.geometry = new THREE.TubeGeometry(path, 96, .012, 8, false)
      feedPoints = path.getPoints(160).map(p => p.toArray())
      feedEnd = end.toArray(); feedKey = nextFeedKey
    }
    filament.visible = true
    const a = new THREE.Vector3(-1.22, gantry.position.y + .1, closed ? -.95 : -.2)
    const b = head.localToWorld(new THREE.Vector3(0, .28, -.14))
    const chainCurve = new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, .5).add(new THREE.Vector3(0, .22, -.15)), b)
    chain.forEach((link, i) => {
      const p = chainCurve.getPoint(i / 24), q = chainCurve.getPoint((i + 1) / 24)
      link.position.copy(p).add(q).multiplyScalar(.5)
      link.scale.x = p.distanceTo(q) / .09 * .96
      link.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), q.sub(p).normalize())
    })
    const key = bedGroup.position.toArray().map(v => v.toFixed(3)).join(',')
    if (key !== cableKey) {
      const from = bedGroup.localToWorld(new THREE.Vector3(.7, .77, -.94))
      const cable = new THREE.CatmullRomCurve3([from, from.clone().add(new THREE.Vector3(.1, -.1, -.18)), new THREE.Vector3(1.12, .55, -1.2), new THREE.Vector3(1.12, .48, -1.25)])
      bedCable.geometry.dispose(); bedCable.geometry = new THREE.TubeGeometry(cable, 24, .018, 6); cableKey = key
    }
    const displayKey = `${s.phase}|${s.nozzle}|${s.bed}|${Math.round(shown * 100)}`
    if (displayKey !== screenKey) {
      const ctx = screenCanvas.getContext('2d')!
      ctx.fillStyle = '#142126'; ctx.fillRect(0, 0, 512, 256)
      ctx.fillStyle = closed ? '#99d5a9' : '#f2a375'; ctx.font = 'bold 42px Arial'; ctx.fillText(FDM_TYPES[type].model, 22, 56)
      ctx.fillStyle = '#eff2df'; ctx.font = 'bold 49px Arial'; ctx.fillText(`${s.nozzle}° / ${s.bed}°`, 22, 130)
      ctx.font = '26px Arial'; ctx.fillText(printing ? `ДРУК · ${Math.round(shown * 100)}%` : 'СОПЛО / СТІЛ', 22, 191)
      ctx.fillStyle = '#708577'; ctx.fillRect(22, 217, 468, 14); ctx.fillStyle = '#e99555'; ctx.fillRect(22, 217, 468 * shown, 14)
      screenTexture.needsUpdate = true; screenKey = displayKey
    }
    void now
  }
  for (const group of [frame, bridge, headBody, bedHardware]) mergeStatic(group)
  const envelope = closed ? [[-1.52, 0, -2.1], [1.54, 3.5, 1.7]] : [[-1.6, 0, -1.62], [1.8, 4.48, 1.78]]
  return {
    root, camera: new THREE.Vector3(5, 4.2, 6.8), target: new THREE.Vector3(0, closed ? 1.75 : 2.24, 0), spoolPick, cornerPicks, sync,
    mechanics: () => ({ type, bed: bedGroup.position.toArray(), head: head.getWorldPosition(new THREE.Vector3()).toArray(), nozzle: head.localToWorld(new THREE.Vector3(0, -HEAD_GAP, 0)).toArray(), printTop, envelope, feed: { points: feedPoints, inlet: feedEnd, spool: spool.position.toArray(), radius: .465 } })
  }
}
