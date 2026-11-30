import * as THREE from 'three'
import { LAYERS, MATERIALS } from './printer-config'
import type { PrinterState } from './printer-state'
import { buildSpool, box, contactShadow, cylinder, glassStreaks, peiTexture, rounded, std } from './printer-parts'
import type { Machine } from './printer-machines'

const FDM_LAYER_H = .036
const BED_TOP = .814
const HEAD_GAP = .34

const vaseCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(.3, 0, 0),
  new THREE.Vector3(.43, .14, 0),
  new THREE.Vector3(.51, .3, 0),
  new THREE.Vector3(.49, .46, 0),
  new THREE.Vector3(.38, .62, 0),
  new THREE.Vector3(.28, .76, 0),
  new THREE.Vector3(.26, .88, 0),
  new THREE.Vector3(.33, 1, 0)
], false, 'catmullrom', .35)
const vaseRadius = (t: number) => vaseCurve.getPoint(THREE.MathUtils.clamp(t, 0, 1)).x

const vaseBand = (index: number) => {
  const points: THREE.Vector2[] = []
  const steps = 5
  for (let k = 0; k <= steps; k++) {
    const t = (index + k / steps) / LAYERS
    const bevel = k === steps ? .006 : k === 0 ? .005 : 0
    points.push(new THREE.Vector2(Math.max(.06, vaseRadius(t) - bevel), (k / steps) * FDM_LAYER_H))
  }
  return new THREE.LatheGeometry(points, 36)
}

const spoolLabelPainter = () => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const draw = (name: string, color: string) => {
    if (!context) return
    context.clearRect(0, 0, 256, 256)
    context.fillStyle = '#efe4d0'
    context.beginPath()
    context.arc(128, 128, 126, 0, Math.PI * 2)
    context.fill()
    context.strokeStyle = '#b6a78c'
    context.lineWidth = 5
    context.beginPath()
    context.arc(128, 128, 116, 0, Math.PI * 2)
    context.stroke()
    context.fillStyle = '#8a7f6c'
    context.font = '600 19px "Arial", sans-serif'
    context.textAlign = 'center'
    context.fillText('LUMA', 128, 60)
    context.fillStyle = '#2f342e'
    context.font = '700 42px "Arial", sans-serif'
    context.fillText(name, 128, 178)
    context.fillStyle = color
    context.fillRect(58, 192, 140, 8)
    context.fillStyle = '#7d8279'
    context.font = '600 15px "Arial", sans-serif'
    context.fillText('FDM · 1.75 мм', 128, 220)
    texture.needsUpdate = true
  }
  return { texture, draw }
}

const labelTexture = (text: string) => {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const context = canvas.getContext('2d')
  if (context) {
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#ece2cf'
    context.font = '600 26px "Arial", sans-serif'
    context.textBaseline = 'middle'
    context.fillText(text, 8, 34)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

const screenPainter = () => {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 216
  const context = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const status: Record<string, string> = {
    intro: 'ГОТОВО', material: 'МАТЕРІАЛ', prep: 'ПІДГОТОВКА',
    setup: 'РЕЖИМ', printing: 'ДРУК', done: 'ЗАВЕРШЕНО'
  }
  const draw = (nozzle: number, bed: number, phase: string, progress: number) => {
    if (!context) return
    const backdrop = context.createLinearGradient(0, 0, 0, 216)
    backdrop.addColorStop(0, '#101613')
    backdrop.addColorStop(1, '#1b221c')
    context.fillStyle = backdrop
    context.fillRect(0, 0, 384, 216)
    context.fillStyle = '#d86231'
    context.fillRect(0, 0, 384, 4)
    context.fillStyle = '#f2e7d4'
    context.font = '600 22px "Arial", sans-serif'
    context.fillText('LUMA F1', 22, 40)
    context.fillStyle = '#93a08f'
    context.font = '600 11px "Arial", sans-serif'
    context.textAlign = 'right'
    context.fillText(status[phase] ?? 'ГОТОВО', 362, 38)
    context.textAlign = 'left'
    context.fillStyle = '#f6ecd9'
    context.font = '700 46px "Arial", sans-serif'
    context.fillText(`${nozzle}°`, 22, 118)
    context.fillStyle = '#c9d0c2'
    context.font = '600 12px "Arial", sans-serif'
    context.fillText('СОПЛО', 24, 138)
    context.fillStyle = '#f6ecd9'
    context.font = '700 46px "Arial", sans-serif'
    context.fillText(`${bed}°`, 204, 118)
    context.fillStyle = '#c9d0c2'
    context.font = '600 12px "Arial", sans-serif'
    context.fillText('СТІЛ', 206, 138)
    context.fillStyle = '#2b332c'
    context.fillRect(22, 160, 340, 12)
    context.fillStyle = '#d86231'
    context.fillRect(22, 160, 340 * THREE.MathUtils.clamp(progress, 0, 1), 12)
    context.fillStyle = '#93a08f'
    context.font = '600 11px "Arial", sans-serif'
    context.fillText(phase === 'printing' ? 'ШАР ЗА ШАРОМ' : 'СИСТЕМА ГОТОВА', 22, 196)
    context.textAlign = 'right'
    context.fillText(`${Math.round(progress * 100)}%`, 362, 196)
    context.textAlign = 'left'
    texture.needsUpdate = true
  }
  return { texture, draw }
}

export function buildFdm(): Machine {
  const root = new THREE.Group()
  const bedGroup = new THREE.Group()
  const gantry = new THREE.Group()
  const head = new THREE.Group()
  const spool = new THREE.Group()
  const layers: THREE.Mesh[] = []
  const cornerRings: THREE.Mesh[] = []
  const cornerPicks: THREE.Object3D[] = []
  const filamentPoints: THREE.Vector3[] = []
  let screenKey = ''
  const screws: THREE.Mesh[] = []
  let lastMaterial = ''
  let lastLoaded = false

  const metal = std('#a6a59c', { metalness: .68, roughness: .3 })
  const steel = std('#9aa09a', { metalness: .78, roughness: .26 })
  const dark = std('#353a34', { metalness: .3, roughness: .5 })
  const graphite = std('#3d423c', { metalness: .25, roughness: .55 })
  const rubber = std('#232723', { roughness: .85, metalness: .05 })
  const accent = std('#d86231', { roughness: .48, metalness: .12 })
  const heater = std('#2c302c', { roughness: .7, metalness: .2 })
  const brass = std('#b07a45', { metalness: .72, roughness: .32 })
  const glass = std('#dfe9e4', { transparent: true, opacity: .05, roughness: .05, metalness: .3, envMapIntensity: .8, side: THREE.DoubleSide })
  const streakMat = new THREE.MeshBasicMaterial({ map: glassStreaks(), transparent: true, opacity: .32, depthWrite: false, side: THREE.DoubleSide })
  const frontStreakMat = new THREE.MeshBasicMaterial({ map: glassStreaks(), transparent: true, opacity: .14, depthWrite: false, side: THREE.DoubleSide })
  const layerMat = std(MATERIALS.pla.color, { roughness: .62, metalness: .02, side: THREE.DoubleSide })
  const filamentMat = new THREE.LineBasicMaterial({ color: MATERIALS.pla.color })
  const nozzleGlow = std('#e8a274', { emissive: '#f07a35', emissiveIntensity: 0, roughness: .4 })
  const ledMat = std('#ffb27a', { emissive: '#e8702f', emissiveIntensity: 1.1, roughness: .4 })
  const threadMat = std('#a6a9a2', { metalness: .68, roughness: .34 })
  const pei = std('#3a3f3a', { map: peiTexture(), roughness: .86, metalness: .02 })

  root.add(contactShadow(4.9, 4.4, .5).translateY(.001))

  const base = rounded(3.16, .48, 3.16, .07, graphite)
  base.position.y = .29
  root.add(base)
  root.add(box(2.98, .03, 2.98, std('#4a4f48', { metalness: .35, roughness: .5 }), 0, .545, 0))
  for (const [x, z] of [[-1.34, -1.34], [1.34, -1.34], [-1.34, 1.34], [1.34, 1.34]] as const) {
    const foot = cylinder(.07, .075, .05, rubber, 14)
    foot.position.set(x, .025, z)
    root.add(foot)
  }

  const screen = screenPainter()
  const bezel = rounded(.66, .38, .05, .03, std('#1b201c', { roughness: .35, metalness: .3 }))
  bezel.position.set(.64, .34, 1.585)
  root.add(bezel)
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(.56, .3),
    new THREE.MeshBasicMaterial({ map: screen.texture, toneMapped: false })
  )
  screenMesh.position.set(.64, .34, 1.612)
  root.add(screenMesh)
  const knob = cylinder(.078, .078, .05, accent, 24)
  knob.rotation.x = Math.PI / 2
  knob.position.set(1.2, .33, 1.61)
  root.add(knob)
  root.add(box(.012, .045, .012, dark, 1.2, .35, 1.638))
  root.add(box(.07, .032, .02, std('#a63f2c', { roughness: .45 }), 1.42, .23, 1.6))
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(.62, .155),
    new THREE.MeshBasicMaterial({ map: labelTexture('LUMA F1'), transparent: true, toneMapped: false })
  )
  plate.position.set(-.62, .35, 1.582)
  root.add(plate)
  root.add(box(.5, .014, .03, ledMat, 0, .565, 1.5))

  const post = (x: number, z: number) => {
    const column = box(.13, 2.44, .13, metal, x, 1.78, z)
    root.add(column)
    for (const [dx, dz] of [[-.033, .066], [.033, .066], [-.066, 0], [.066, 0]] as const) {
      root.add(box(.014, 2.44, .014, std('#8c8982', { metalness: .6, roughness: .4 }), x + dx, 1.78, z + dz))
    }
  }
  for (const [x, z] of [[-1.42, -1.42], [1.42, -1.42], [-1.42, 1.42], [1.42, 1.42]] as const) post(x, z)
  for (const z of [-1.42, 1.42]) root.add(box(2.96, .13, .13, metal, 0, 2.99, z))
  for (const x of [-1.42, 1.42]) root.add(box(.13, .13, 2.96, metal, x, 2.99, 0))
  for (const [x, z] of [[-1.34, -1.34], [1.34, -1.34], [-1.34, 1.34], [1.34, 1.34]] as const) {
    const bracket = box(.26, .26, .016, steel, x + (x > 0 ? -.08 : .08), 2.86, z + (z > 0 ? -.08 : .08))
    bracket.rotation.y = Math.PI / 4
    root.add(bracket)
    const screw = cylinder(.016, .016, .022, steel, 6)
    screw.position.set(x + (x > 0 ? -.14 : .14), 2.9, z + (z > 0 ? -.14 : .14))
    root.add(screw)
    const lower = box(.24, .2, .016, steel, x + (x > 0 ? -.08 : .08), .66, z + (z > 0 ? -.08 : .08))
    lower.rotation.y = Math.PI / 4
    root.add(lower)
  }

  const backGlass = box(2.68, 2.24, .015, glass, 0, 1.75, -1.4)
  root.add(backGlass)
  const sideGlass = box(.015, 1.5, 2.2, glass, 1.4, 1.48, -.12)
  root.add(sideGlass)
  const sideStreaks = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 1.44), streakMat)
  sideStreaks.rotation.y = Math.PI / 2
  sideStreaks.position.set(1.409, 1.48, -.12)
  root.add(sideStreaks)
  const doorHandleMat = std('#747a73', { metalness: .62, roughness: .34 })

  const doorFrame = std('#8f938c', { metalness: .64, roughness: .34 })
  root.add(box(2.68, .055, .05, doorFrame, 0, .62, 1.4))
  root.add(box(2.68, .055, .05, doorFrame, 0, 2.91, 1.4))
  root.add(box(.055, 2.35, .05, doorFrame, -1.31, 1.765, 1.4))
  root.add(box(.055, 2.35, .05, doorFrame, 1.31, 1.765, 1.4))
  const frontGlass = box(2.57, 2.29, .01, glass, 0, 1.765, 1.4)
  root.add(frontGlass)
  const frontStreaks = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 2.28), frontStreakMat)
  frontStreaks.position.set(0, 1.765, 1.407)
  root.add(frontStreaks)
  const doorHandle = box(.035, .52, .035, doorHandleMat, 1.12, 1.62, 1.46)
  root.add(doorHandle)
  for (const y of [1.39, 1.85]) root.add(box(.05, .035, .07, doorFrame, 1.12, y, 1.43))
  for (const y of [.95, 2.35]) root.add(box(.06, .09, .06, doorFrame, -1.34, y, 1.43))

  for (const x of [-1.18, 1.18]) {
    const screwRod = cylinder(.034, .034, 2.12, threadMat, 14)
    screwRod.position.set(x, 1.62, -1.2)
    root.add(screwRod)
    screws.push(screwRod)
    const coupler = cylinder(.056, .056, .12, accent, 16)
    coupler.position.set(x, .62, -1.2)
    root.add(coupler)
    const guide = cylinder(.016, .016, 2.16, steel, 10)
    guide.position.set(x - Math.sign(x) * .16, 1.62, -1.2)
    root.add(guide)
  }
  const rearCable = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.2, .3, -1.5), new THREE.Vector3(-1.65, .12, -1.8),
      new THREE.Vector3(-2.15, .05, -1.95), new THREE.Vector3(-2.5, .02, -1.7)
    ]), 20, .022, 8),
    rubber
  )
  rearCable.castShadow = true
  root.add(rearCable)

  for (const x of [-.56, .56]) {
    const rail = cylinder(.032, .032, 2.28, steel, 12)
    rail.rotation.x = Math.PI / 2
    rail.position.set(x, .69, 0)
    root.add(rail)
  }

  bedGroup.add(box(2.04, .045, 2.04, std('#484d47', { metalness: .35, roughness: .48 }), 0, .71, 0))
  bedGroup.add(box(1.98, .055, 1.98, heater, 0, .757, 0))
  bedGroup.add(box(1.9, .012, 1.9, pei, 0, .808, 0))
  for (const [x, z] of [[-.86, -.86], [.86, -.86], [-.86, .86], [.86, .86]] as const) {
    const spring = new THREE.Mesh(new THREE.TorusGeometry(.034, .009, 6, 14), steel)
    spring.rotation.x = Math.PI / 2
    spring.position.set(x, .685, z)
    bedGroup.add(spring)
    const levelKnob = cylinder(.05, .05, .035, accent, 16)
    levelKnob.position.set(x, .655, z)
    bedGroup.add(levelKnob)
  }
  const bedCable = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(.3, .73, -.92), new THREE.Vector3(.55, .66, -1.2),
      new THREE.Vector3(.82, .6, -1.42), new THREE.Vector3(1.05, .58, -1.5)
    ]), 16, .017, 8),
    rubber
  )
  bedCable.castShadow = true
  bedGroup.add(bedCable)

  for (const [x, z] of [[-.8, -.8], [.8, -.8], [-.8, .8], [.8, .8]] as const) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(.062, .09, 26),
      new THREE.MeshBasicMaterial({ color: '#d86231', transparent: true, opacity: .95, side: THREE.DoubleSide })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.set(x, BED_TOP + .006, z)
    bedGroup.add(ring)
    cornerRings.push(ring)
    const pick = new THREE.Mesh(new THREE.SphereGeometry(.3, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
    pick.userData.pick = `corner:${cornerRings.length - 1}`
    pick.position.copy(ring.position)
    bedGroup.add(pick)
    cornerPicks.push(pick)
  }

  gantry.add(box(2.9, .13, .16, metal, 0, 0, 0))
  gantry.add(box(2.74, .036, .05, steel, 0, .012, .1))
  gantry.add(box(2.78, .026, .018, rubber, 0, -.02, -.1))
  for (const side of [-1, 1]) gantry.add(box(.16, .24, .22, dark, side * 1.4, 0, 0))

  head.add(box(.3, .3, .16, graphite, 0, .04, .06))
  for (let i = 0; i < 6; i++) head.add(box(.22, .018, .24, metal, 0, .16 + i * .028, 0))
  head.add(box(.16, .1, .18, metal, 0, .1, 0))
  head.add(box(.115, .115, .115, brass, 0, -.045, 0))
  head.add(box(.135, .06, .135, rubber, 0, -.125, 0))
  const nozzle = new THREE.Mesh(new THREE.ConeGeometry(.042, .11, 14), nozzleGlow)
  nozzle.rotation.x = Math.PI
  nozzle.position.y = -.205
  head.add(nozzle)

  const fanShroud = cylinder(.088, .088, .06, dark, 22)
  fanShroud.rotation.z = Math.PI / 2
  fanShroud.position.set(-.21, .04, .02)
  head.add(fanShroud)
  const fanRot = new THREE.Group()
  fanRot.position.set(-.245, .04, .02)
  for (let i = 0; i < 6; i++) {
    const blade = box(.006, .062, .022, std('#6d716b', { roughness: .6 }), 0, 0, 0)
    blade.rotation.x = (i / 6) * Math.PI * 2
    blade.position.y = Math.cos(blade.rotation.x) * .036
    blade.position.z = Math.sin(blade.rotation.x) * .036
    fanRot.add(blade)
  }
  head.add(fanRot)
  const grille = new THREE.Mesh(new THREE.TorusGeometry(.072, .006, 6, 24), steel)
  grille.rotation.y = Math.PI / 2
  grille.position.set(-.278, .04, .02)
  head.add(grille)
  head.add(box(.1, .07, .17, dark, .17, -.07, .09))
  head.add(box(.032, .07, .03, std('#3a6fa3', { roughness: .5 }), .14, .02, .16))
  head.add(box(.05, .012, .012, ledMat, 0, .24, .16))
  gantry.add(head)
  gantry.position.y = 2.05
  root.add(bedGroup, gantry)

  const chain: THREE.Mesh[] = []
  for (let i = 0; i < 14; i++) {
    const link = box(.075, .05, .09, std('#2e332e', { roughness: .6 }), -1.3, 2.2, -.02)
    root.add(link)
    chain.push(link)
  }

  const post2 = rounded(.13, 2.06, .13, .03, metal)
  post2.position.set(2.6, 1.03, -.6)
  root.add(post2)
  root.add(rounded(.5, .06, .46, .025, graphite).translateX(2.6).translateY(.03).translateZ(-.6))
  root.add(box(.46, .055, .1, metal, 2.37, 2.0, -.6))
  const brace = box(.05, .56, .05, metal, 2.48, 1.74, -.6)
  brace.rotation.z = -.62
  root.add(brace)
  const hub = cylinder(.07, .07, .46, dark, 18)
  hub.rotation.x = Math.PI / 2
  hub.position.set(2.12, 2.0, -.6)
  root.add(hub)
  const spoolParts = buildSpool(.56, .3, MATERIALS.pla.color)
  spool.add(spoolParts.group)
  spool.position.set(2.12, 2.0, -.6)
  root.add(spool)
  const spoolCap = cylinder(.075, .075, .02, accent, 20)
  spoolCap.rotation.x = Math.PI / 2
  spoolCap.position.set(2.12, 2.0, -.36)
  root.add(spoolCap)

  const spoolLabel = spoolLabelPainter()
  spoolLabel.draw(MATERIALS.pla.name, MATERIALS.pla.color)
  const spoolFace = new THREE.Mesh(
    new THREE.CircleGeometry(.42, 44),
    std('#ffffff', { map: spoolLabel.texture, roughness: .82, metalness: 0 })
  )
  spoolFace.position.z = .17
  spool.add(spoolFace)

  root.add(box(.2, .025, .06, steel, 1.33, 3.06, -.58))
  const guideRoller = cylinder(.04, .04, .08, accent, 18)
  guideRoller.rotation.x = Math.PI / 2
  guideRoller.position.set(1.25, 3.07, -.58)
  root.add(guideRoller)

  const spoolPick = new THREE.Mesh(new THREE.SphereGeometry(.8, 12, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  spoolPick.userData.pick = 'spool'
  spoolPick.position.copy(spool.position)
  root.add(spoolPick)

  for (let i = 0; i < LAYERS; i++) {
    const layer = new THREE.Mesh(vaseBand(i), layerMat)
    layer.position.y = BED_TOP + i * FDM_LAYER_H
    layer.castShadow = true
    layer.visible = false
    bedGroup.add(layer)
    layers.push(layer)
  }
  const brim = cylinder(.66, .68, .007, layerMat, 44)
  brim.position.y = BED_TOP + .0035
  brim.visible = false
  bedGroup.add(brim)

  const rim = new THREE.Mesh(new THREE.TorusGeometry(vaseRadius(1), .013, 10, 48), layerMat)
  rim.rotation.x = Math.PI / 2
  rim.position.y = BED_TOP + LAYERS * FDM_LAYER_H
  rim.castShadow = true
  rim.visible = false
  bedGroup.add(rim)

  const arcPositions = new Float32Array(46 * 3)
  const arcGeometry = new THREE.BufferGeometry()
  arcGeometry.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3))
  const arc = new THREE.Line(arcGeometry, new THREE.LineBasicMaterial({ color: '#ffb98c', transparent: true, opacity: .95 }))
  arc.frustumCulled = false
  arc.visible = false
  bedGroup.add(arc)

  for (let i = 0; i < 24; i++) filamentPoints.push(new THREE.Vector3())
  const filament = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(filamentPoints),
    filamentMat
  )
  filament.frustumCulled = false
  filament.visible = false
  root.add(filament)

  const updateFilament = () => {
    const start = new THREE.Vector3(2.12, 2.58, -.6)
    head.updateWorldMatrix(true, false)
    const end = head.localToWorld(new THREE.Vector3(0, .3, 0))
    const guide = new THREE.Vector3(1.25, 3.11, -.58)
    const bow = new THREE.Vector3((guide.x + end.x) * .5, (guide.y + end.y) * .5 + .16, (guide.z + end.z) * .5 + .1)
    const curve = new THREE.CatmullRomCurve3([start, guide, bow, end], false, 'catmullrom', .28)
    curve.getPoints(filamentPoints.length - 1).forEach((point, index) => filamentPoints[index].copy(point))
    const attr = filament.geometry.getAttribute('position') as THREE.BufferAttribute
    filamentPoints.forEach((point, index) => attr.setXYZ(index, point.x, point.y, point.z))
    attr.needsUpdate = true
    filament.geometry.computeBoundingSphere()
  }

  const updateChain = () => {
    const start = new THREE.Vector3(-1.3, gantry.position.y + .08, -.06)
    const end = new THREE.Vector3(head.position.x, gantry.position.y + .24, -.04)
    const mid = start.clone().lerp(end, .5)
    mid.y += .28
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end)
    chain.forEach((link, index) => {
      const t = (index + .5) / chain.length
      link.position.copy(curve.getPoint(t))
      const tangent = curve.getTangent(t)
      link.rotation.z = Math.atan2(tangent.y, tangent.x)
    })
  }

  const sync = (s: PrinterState, shown: number, dt: number, now: number) => {
    if (s.material !== lastMaterial) {
      const material = MATERIALS[s.material] ?? MATERIALS.pla
      layerMat.color.set(material.color)
      spoolParts.bodyMat.color.set(material.color)
      filamentMat.color.set(material.color)
      spoolLabel.draw(material.name, material.color)
      lastMaterial = s.material
    }
    if (s.loaded !== lastLoaded) {
      filament.visible = s.loaded
      lastLoaded = s.loaded
    }
    cornerRings.forEach((ring, index) => {
      const mat = ring.material as THREE.MeshBasicMaterial
      const leveled = s.prep.includes(`corner:${index}`)
      mat.color.set(leveled ? '#6f8a5e' : '#d86231')
      mat.opacity = leveled ? .9 : .5 + .5 * (.5 + .5 * Math.sin(now / 320 + index))
    })

    const { complete, target } = (() => {
      const done = shown >= 1 ? LAYERS : Math.floor(shown * LAYERS)
      const current = Math.min(LAYERS - 1, Math.floor(shown * LAYERS))
      return { complete: done, target: s.phase === 'printing' ? current : -1 }
    })()
    layers.forEach((layer, index) => {
      layer.visible = index < complete || index === target
      layer.scale.y = index === target ? Math.max(.06, shown * LAYERS - index) : 1
    })
    brim.visible = shown > .002
    brim.scale.set(1, 1, 1)
    rim.visible = complete >= LAYERS

    if (s.phase === 'printing') {
      const t = Math.min(1, shown)
      const idx = Math.min(LAYERS - 1, Math.floor(t * LAYERS))
      const within = t >= 1 ? 1 : t * LAYERS - idx
      const radius = vaseRadius((idx + Math.max(0, Math.min(1, within))) / LAYERS)
      const angle = idx * 1.9 + within * Math.PI * 2 * 3
      const headX = Math.cos(angle) * radius
      const bedZ = -Math.sin(angle) * radius
      const gantryY = BED_TOP + (idx + within) * FDM_LAYER_H + HEAD_GAP
      head.position.x += (headX - head.position.x) * Math.min(1, dt * 12)
      gantry.position.y += (gantryY - gantry.position.y) * Math.min(1, dt * 12)
      bedGroup.position.z += (bedZ - bedGroup.position.z) * Math.min(1, dt * 12)
      if (Math.abs(spool.rotation.z) > 1e6) spool.rotation.z = 0
      spool.rotation.z -= dt * 1.8
      screws.forEach(screw => { screw.rotation.y += dt * 6 })
      fanRot.rotation.x += dt * 22
      nozzleGlow.emissiveIntensity = .7 + .5 * Math.sin(now / 90)
      ledMat.emissiveIntensity = 1 + .55 * Math.sin(now / 140)
      updateChain()

      const pos = arc.geometry.getAttribute('position') as THREE.BufferAttribute
      const y = BED_TOP + (idx + within) * FDM_LAYER_H + .004
      for (let k = 0; k < 46; k++) {
        const a = angle - (1 - k / 45) * 1.5
        pos.setXYZ(k, Math.cos(a) * radius, y, -Math.sin(a) * radius)
      }
      pos.needsUpdate = true
      arc.visible = t < 1
    } else {
      const headHome = s.phase === 'done' ? -1.15 : -1.05
      head.position.x += (headHome - head.position.x) * Math.min(1, dt * 6)
      gantry.position.y += (2.05 - gantry.position.y) * Math.min(1, dt * 6)
      bedGroup.position.z += (0 - bedGroup.position.z) * Math.min(1, dt * 6)
      nozzleGlow.emissiveIntensity *= .92
      fanRot.rotation.x += dt * (s.phase === 'setup' ? 6 : 0)
      ledMat.emissiveIntensity = s.phase === 'material' ? 1 + .55 * Math.sin(now / 140) : 1
      arc.visible = false
      updateChain()
    }

    if (s.loaded) {
      filament.visible = true
      updateFilament()
    } else filament.visible = false

    const progress = s.phase === 'printing' ? shown : s.progress
    const key = `${s.phase}|${s.material}|${s.nozzle}|${s.bed}|${Math.round(progress * 100)}`
    if (screenKey !== key) {
      screenKey = key
      screen.draw(s.nozzle, s.bed, s.phase, progress)
    }
  }

  return {
    root,
    camera: new THREE.Vector3(4.5, 3.5, 6.95),
    target: new THREE.Vector3(-.85, 1.3, 0),
    spoolPick,
    cornerPicks,
    sync
  }
}