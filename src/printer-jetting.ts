import * as THREE from 'three'
import { LAYERS, TECHNOLOGIES } from './printer-config'
import type { PrinterState } from './printer-state'
import {
  box, contactShadow, cylinder, glassStreakMaterial, glowSprite,
  hudPainter, plateLabel, rounded, std
} from './printer-parts'
import type { Machine } from './printer-machines'

const LAYER_H = .028
const TRAY_START = 1.99
const PART_SCALE = 1.5
const jetPalette = ['#e2763a', '#3f8f86', '#d7b46a', '#7a6fb0']

const partCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(.22, 0, 0),
  new THREE.Vector3(.3, 0, .12),
  new THREE.Vector3(.26, 0, .3),
  new THREE.Vector3(.2, 0, .5),
  new THREE.Vector3(.24, 0, .7),
  new THREE.Vector3(.3, 0, .88),
  new THREE.Vector3(.28, 0, 1)
], false, 'catmullrom', .35)
const partRadius = (u: number) => partCurve.getPoint(THREE.MathUtils.clamp(u, 0, 1)).x

const partBand = (index: number) => {
  const points: THREE.Vector2[] = []
  const steps = 4
  for (let k = 0; k <= steps; k++) {
    const u = (index + k / steps) / LAYERS
    const bevel = k === steps ? .0025 : 0
    points.push(new THREE.Vector2(Math.max(.02, partRadius(u) - bevel) * PART_SCALE, (k / steps) * LAYER_H))
  }
  return new THREE.LatheGeometry(points, 36)
}

export function buildJetting(): Machine {
  const root = new THREE.Group()
  const tray = new THREE.Group()
  const head = new THREE.Group()
  const layers: THREE.Mesh[] = []
  let lastMaterial = ''
  let screenKey = ''

  const shell = std('#d8d4ca', { roughness: .6, metalness: .08 })
  const shellDeep = std('#c9c4b8', { roughness: .62, metalness: .1 })
  const graphite = std('#3d413c', { metalness: .28, roughness: .55 })
  const dark = std('#2c302c', { metalness: .3, roughness: .52 })
  const metal = std('#a4a8a2', { metalness: .7, roughness: .3 })
  const steel = std('#8b908a', { metalness: .78, roughness: .26 })
  const rubber = std('#232723', { roughness: .85 })
  const accent = std('#d86231', { roughness: .48, metalness: .12 })
  const pad = std('#b3b2a9', { metalness: .35, roughness: .5 })
  const glassMat = std('#e2ece6', { transparent: true, opacity: .07, roughness: .05, metalness: .3, envMapIntensity: .8, side: THREE.DoubleSide, depthWrite: false })
  const uvMat = std('#c9b6ff', { emissive: '#8a5bff', emissiveIntensity: .8, roughness: .32 })
  const ledMat = std('#dfe9ff', { emissive: '#a8c4ff', emissiveIntensity: .9, roughness: .4 })
  const layerMats = jetPalette.map(color => std(color, { roughness: .35, metalness: .05 }))
  const hud = hudPainter('LUMA J5')

  root.add(contactShadow(4.1, 3.6, .5).translateY(.002))
  for (const [x, z] of [[-1.22, -1.0], [1.22, -1.0], [-1.22, 1.0], [1.22, 1.0]] as const) {
    const foot = cylinder(.068, .074, .05, rubber, 12)
    foot.position.set(x, .025, z)
    root.add(foot)
  }
  const plinth = rounded(3.26, .5, 2.54, .06, graphite)
  plinth.position.y = .25
  root.add(plinth)
  const body = rounded(3.12, .84, 2.42, .06, shell)
  body.position.y = .93
  root.add(body)
  root.add(box(2.96, .06, 2.26, pad, 0, 1.38, 0))

  root.add(box(2.8, .52, .04, dark, 0, .86, 1.215))
  const bezel = rounded(.68, .36, .04, .02, std('#1b201c', { roughness: .35, metalness: .3 }))
  bezel.position.set(.72, .88, 1.22)
  root.add(bezel)
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(.58, .28), new THREE.MeshBasicMaterial({ map: hud.texture, toneMapped: false }))
  screenMesh.position.set(.72, .88, 1.243)
  root.add(screenMesh)
  const brand = new THREE.Mesh(new THREE.PlaneGeometry(.6, .15), new THREE.MeshBasicMaterial({ map: plateLabel('LUMA J5'), transparent: true, toneMapped: false }))
  brand.position.set(-.55, .98, 1.238)
  root.add(brand)
  root.add(box(.12, .06, .03, accent, 1.28, .74, 1.24))
  root.add(box(.12, .06, .03, std('#4a4f49', { roughness: .5 }), 1.28, .86, 1.24))

  const shelf = box(.4, .06, .95, metal, 1.7, .62, .1)
  root.add(shelf)
  for (const [z, color, label] of [[.38, '#d86231', 'MODEL'], [-.28, '#3f8f86', 'SUPPORT']] as const) {
    const cart = new THREE.Group()
    const cartBody = cylinder(.14, .14, .5, std(color, { roughness: .5, metalness: .05 }), 18)
    cartBody.position.y = .25
    cart.add(cartBody)
    const cartCap = cylinder(.1, .1, .06, std('#2f342f', { roughness: .5 }), 18)
    cartCap.position.y = .53
    cart.add(cartCap)
    const cartLabel = new THREE.Mesh(new THREE.PlaneGeometry(.2, .09), new THREE.MeshBasicMaterial({ map: plateLabel(label), transparent: true, toneMapped: false }))
    cartLabel.position.set(0, .3, .145)
    cart.add(cartLabel)
    cart.position.set(1.72, .67, z)
    root.add(cart)
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.72, 1.12, z), new THREE.Vector3(1.86, 1.34, z + .06),
        new THREE.Vector3(1.6, 1.48, .12), new THREE.Vector3(1.45, 1.44, .06)
      ]), 16, .017, 8),
      rubber
    )
    tube.castShadow = true
    root.add(tube)
  }

  root.add(box(2.94, 1.32, .06, pad, 0, 2.06, -1.19))
  for (const x of [-1.43, 1.43]) root.add(box(.015, 1.3, 2.2, glassMat, x, 2.06, 0))
  root.add(box(2.76, 1.3, .012, glassMat, 0, 2.06, 1.16))
  const frontStreak = new THREE.Mesh(new THREE.PlaneGeometry(2.74, 1.28), glassStreakMaterial(.1))
  frontStreak.position.set(0, 2.06, 1.168)
  root.add(frontStreak)
  const sideStreak = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 1.28), glassStreakMaterial(.16))
  sideStreak.rotation.y = Math.PI / 2
  sideStreak.position.set(1.438, 2.06, 0)
  root.add(sideStreak)

  for (const [x, z] of [[-1.43, -1.14], [1.43, -1.14], [-1.43, 1.14], [1.43, 1.14]] as const) {
    root.add(box(.07, 1.36, .07, metal, x, 2.06, z))
  }
  for (const y of [1.41, 2.72]) {
    for (const z of [-1.14, 1.14]) root.add(box(2.9, .07, .07, metal, 0, y, z))
    for (const x of [-1.43, 1.43]) root.add(box(.07, .07, 2.22, metal, x, y, 0))
  }
  root.add(box(.03, .4, .04, steel, 1.12, 1.98, 1.2))
  for (const y of [1.79, 2.17]) root.add(box(.05, .035, .06, metal, 1.12, y, 1.18))
  root.add(box(2.5, .025, .02, ledMat, 0, 2.69, 1.12))

  const canopy = rounded(3.02, .18, 2.32, .05, shellDeep)
  canopy.position.y = 2.83
  root.add(canopy)
  for (const z of [-.55, .55]) {
    for (let i = 0; i < 3; i++) root.add(box(.7, .016, .14, std('#4a4f49', { roughness: .7 }), -.62 + i * .62, 2.925, z))
  }
  root.add(box(.6, .06, .09, dark, 0, 2.94, 1.02))

  root.add(box(.32, 1.4, .3, metal, 0, 2.05, -1.0))
  const zScrew = cylinder(.026, .026, 1.3, steel, 12)
  zScrew.position.set(0, 2.05, -.82)
  root.add(zScrew)
  root.add(box(2.5, .08, .1, metal, 0, 2.42, -.16))

  head.add(box(.5, .24, .34, graphite, 0, 0, 0))
  head.add(box(.44, .045, .28, std('#4a4f49', { metalness: .4, roughness: .5 }), 0, -.16, 0))
  head.add(box(.4, .015, .03, accent, 0, -.14, .1))
  for (let i = 0; i < 5; i++) {
    const nozzle = cylinder(.008, .008, .02, steel, 6)
    nozzle.position.set(-.16 + i * .08, -.185, -.05)
    head.add(nozzle)
  }
  for (const z of [-.21, .21]) head.add(box(.5, .04, .075, uvMat, 0, -.12, z))
  head.add(box(.1, .05, .12, dark, 0, .14, 0))
  const uvGlow = glowSprite('#b28cff', .9, .09)
  uvGlow.rotation.x = -Math.PI / 2
  uvGlow.position.set(0, -.24, 0)
  uvGlow.visible = false
  head.add(uvGlow)
  head.position.set(0, 2.27, -.16)
  root.add(head)

  tray.add(rounded(1.52, .05, 1.22, .015, metal))
  tray.add(box(1.58, .03, 1.28, dark, 0, -.035, 0))
  tray.add(box(.24, .08, .4, dark, 0, .03, -.64))
  tray.add(box(.12, .06, .5, metal, 0, .04, -.84))
  tray.position.set(0, TRAY_START, 0)
  root.add(tray)

  for (let i = 0; i < LAYERS; i++) {
    const layerMaterial = layerMats[Math.floor(i / 5) % layerMats.length]
    const layer = new THREE.Mesh(partBand(i), layerMaterial)
    layer.position.y = (i + .5) * LAYER_H
    layer.castShadow = true
    layer.visible = false
    tray.add(layer)
    layers.push(layer)
  }
  const cap = new THREE.Mesh(new THREE.CircleGeometry(partRadius(1) * PART_SCALE, 36), layerMats[0])
  cap.rotation.x = -Math.PI / 2
  cap.position.y = LAYERS * LAYER_H + .001
  cap.visible = false
  tray.add(cap)

  const spoolPick = new THREE.Mesh(new THREE.SphereGeometry(.4, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  spoolPick.position.set(1.72, .95, .05)
  spoolPick.userData.pick = 'spool'
  root.add(spoolPick)

  const sync = (s: PrinterState, shown: number, _dt: number, now: number) => {
    const material = TECHNOLOGIES[s.tech].materials.find(item => item.id === s.material) ?? TECHNOLOGIES[s.tech].materials[0]
    if (s.material !== lastMaterial) {
      const clear = s.material === 'mj-clear'
      const flex = s.material === 'mj-flex'
      layerMats.forEach((item, index) => {
        item.color.set(clear ? '#bcd8e0' : jetPalette[index])
        item.transparent = clear
        item.opacity = clear ? .78 : 1
        item.roughness = flex ? .85 : clear ? .22 : .35
        item.needsUpdate = true
      })
      if (!clear) layerMats[0].color.set(material.color)
      lastMaterial = s.material
    }
    const printing = s.phase === 'printing'
    tray.position.y = TRAY_START - shown * LAYERS * LAYER_H
    const complete = shown >= 1 ? LAYERS : Math.floor(shown * LAYERS)
    const target = Math.min(LAYERS - 1, Math.floor(shown * LAYERS))
    layers.forEach((layer, index) => { layer.visible = index < complete || (printing && index === target) })
    cap.visible = complete >= LAYERS
    head.position.x = printing ? Math.sin(now / 420) * .85 : 0
    uvMat.emissiveIntensity = printing ? 1.1 + .5 * Math.sin(now / 130) : .55
    ledMat.emissiveIntensity = printing ? 1 + .3 * Math.sin(now / 170) : .9
    uvGlow.visible = printing
    if (printing) (uvGlow.material as THREE.MeshBasicMaterial).opacity = .07 + .04 * Math.sin(now / 130)

    const progress = printing ? shown : s.progress
    const key = `${s.phase}|${s.material}|${Math.round(progress * 100)}`
    if (key !== screenKey) {
      screenKey = key
      hud.draw(s.phase, progress, printing ? `${Math.round(progress * LAYERS)} / ${LAYERS} шарів` : material.name)
    }
  }

  return {
    root,
    camera: new THREE.Vector3(4.0, 3.45, 6.05),
    target: new THREE.Vector3(-.55, 1.6, 0),
    spoolPick,
    sync
  }
}
