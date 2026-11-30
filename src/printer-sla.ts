import * as THREE from 'three'
import { LAYERS, TECHNOLOGIES } from './printer-config'
import type { PrinterState } from './printer-state'
import {
  box, contactShadow, cylinder, glassStreakMaterial, glowSprite,
  hudPainter, plateLabel, rounded, std
} from './printer-parts'
import type { Machine } from './printer-machines'

const LAYER_H = .045
const RESIN_TOP = 1.06
const PLATE_START = RESIN_TOP + .022

const miniCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(.1, 0, 0),
  new THREE.Vector3(.19, 0, .13),
  new THREE.Vector3(.09, 0, .27),
  new THREE.Vector3(.17, 0, .35),
  new THREE.Vector3(.11, 0, .55),
  new THREE.Vector3(.115, 0, .72),
  new THREE.Vector3(.18, 0, .8),
  new THREE.Vector3(.29, 0, .91),
  new THREE.Vector3(.3, 0, 1)
], false, 'catmullrom', .35)
const miniRadius = (u: number) => miniCurve.getPoint(THREE.MathUtils.clamp(u, 0, 1)).x

const miniBand = (index: number) => {
  const points: THREE.Vector2[] = []
  const steps = 5
  for (let k = 0; k <= steps; k++) {
    const u = (index + k / steps) / LAYERS
    const bevel = k === steps ? .0035 : 0
    points.push(new THREE.Vector2(Math.max(.02, miniRadius(u) - bevel), (k / steps) * LAYER_H))
  }
  return new THREE.LatheGeometry(points, 40)
}

export function buildSla(): Machine {
  const root = new THREE.Group()
  const plateGroup = new THREE.Group()
  const layers: THREE.Mesh[] = []
  let lastMaterial = ''
  let screenKey = ''

  const metal = std('#9ea39d', { metalness: .72, roughness: .3 })
  const steel = std('#82887f', { metalness: .8, roughness: .26 })
  const graphite = std('#3d413c', { metalness: .28, roughness: .55 })
  const dark = std('#2f342f', { metalness: .35, roughness: .5 })
  const shell = std('#5c635c', { metalness: .18, roughness: .64 })
  const rubber = std('#232723', { roughness: .85 })
  const accent = std('#d86231', { roughness: .48, metalness: .12 })
  const plateMat = std('#a9aea7', { metalness: .86, roughness: .34 })
  const sandblast = std('#c4c8c0', { metalness: .55, roughness: .66 })
  const resinMat = std('#d08048', { transparent: true, opacity: .62, roughness: .16, metalness: .08, emissive: '#4d1a00', emissiveIntensity: .16, side: THREE.DoubleSide, depthWrite: false })
  const surfaceMat = std('#e08f57', { transparent: true, opacity: .85, roughness: .07, metalness: .2, emissive: '#5c1f00', emissiveIntensity: .14 })
  const glassMat = std('#e2ece6', { transparent: true, opacity: .07, roughness: .05, metalness: .3, envMapIntensity: .8, side: THREE.DoubleSide, depthWrite: false })
  const hoodMat = std('#e8a06a', { transparent: true, opacity: .07, roughness: .06, metalness: .2, side: THREE.DoubleSide, depthWrite: false })
  const uvMat = std('#3a2f55', { emissive: '#8a5bff', emissiveIntensity: .5, roughness: .45 })
  const modelMat = std('#b7b5ad', { roughness: .4, metalness: .05, side: THREE.DoubleSide })
  const bottleMat = std('#e9dfcc', { roughness: .55, metalness: .02 })

  root.add(contactShadow(3.8, 3.4, .5).translateY(.002))
  for (const [x, z] of [[-1.06, -.9], [1.06, -.9], [-1.06, .9], [1.06, .9]] as const) {
    const foot = cylinder(.062, .068, .05, rubber, 12)
    foot.position.set(x, .025, z)
    root.add(foot)
  }

  const base = rounded(2.6, .15, 2.1, .03, graphite)
  base.position.y = .09
  root.add(base)
  const body = rounded(2.44, .46, 1.96, .05, shell)
  body.position.y = .4
  root.add(body)
  root.add(box(2.5, .05, 2.02, metal, 0, .655, 0))

  root.add(box(2.3, .3, .04, dark, 0, .33, 1.0))
  const hud = hudPainter('LUMA R2')
  const bezel = rounded(.64, .34, .04, .02, std('#1b201c', { roughness: .35, metalness: .3 }))
  bezel.position.set(.55, .34, 1.02)
  root.add(bezel)
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(.54, .26), new THREE.MeshBasicMaterial({ map: hud.texture, toneMapped: false }))
  screenMesh.position.set(.55, .34, 1.042)
  root.add(screenMesh)
  const brand = new THREE.Mesh(new THREE.PlaneGeometry(.56, .14), new THREE.MeshBasicMaterial({ map: plateLabel('LUMA R2'), transparent: true, toneMapped: false }))
  brand.position.set(-.55, .36, 1.024)
  root.add(brand)
  const knob = cylinder(.07, .07, .045, accent, 22)
  knob.rotation.x = Math.PI / 2
  knob.position.set(1.05, .33, 1.032)
  root.add(knob)

  root.add(box(1.96, .07, 1.54, dark, 0, .685, .06))
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.36), uvMat)
  lcd.rotation.x = -Math.PI / 2
  lcd.position.set(0, .724, .06)
  root.add(lcd)
  root.add(box(1.86, .012, 1.42, glassMat, 0, .732, .06))
  for (const x of [-.93, .93]) root.add(box(.07, .44, 1.44, graphite, x, .952, .06))
  for (const z of [-.66, .78]) root.add(box(1.94, .44, .07, graphite, 0, .952, z))
  root.add(box(2.02, .028, 1.56, metal, 0, 1.187, .06))
  for (const [x, z] of [[-.93, -.66], [.93, -.66], [-.93, .78], [.93, .78]] as const) {
    const screw = cylinder(.026, .026, .02, steel, 10)
    screw.position.set(x, 1.202, z)
    root.add(screw)
  }

  const resin = box(1.8, .32, 1.36, resinMat, 0, .9, .06)
  root.add(resin)
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.36), surfaceMat)
  surface.rotation.x = -Math.PI / 2
  surface.position.set(0, 1.062, .06)
  root.add(surface)
  const resinGlow = glowSprite('#8a5bff', 1.5, .12)
  resinGlow.rotation.x = -Math.PI / 2
  resinGlow.position.set(0, 1.066, .06)
  resinGlow.visible = false
  root.add(resinGlow)

  const tower = rounded(.52, 2.44, .46, .04, metal)
  tower.position.set(0, 1.84, -1.08)
  root.add(tower)
  root.add(box(.34, 2.24, .02, graphite, 0, 1.86, -.843))
  root.add(box(.12, .08, .12, steel, 0, 3.04, -.9))
  const screwRod = cylinder(.026, .026, 2.16, std('#a3a8a1', { metalness: .8, roughness: .28 }), 12)
  screwRod.position.set(0, 1.86, -.8)
  root.add(screwRod)
  const motor = cylinder(.095, .095, .2, dark, 18)
  motor.position.set(0, .74, -.8)
  root.add(motor)
  const coupler = cylinder(.04, .04, .09, accent, 14)
  coupler.position.set(0, .87, -.8)
  root.add(coupler)
  const bearingTop = box(.14, .1, .14, dark, 0, 2.9, -.8)
  root.add(bearingTop)

  plateGroup.add(rounded(1.62, .05, 1.2, .015, plateMat))
  plateGroup.add(box(1.5, .008, 1.08, sandblast, 0, .029, 0))
  plateGroup.add(box(.5, .05, .08, metal, 0, .06, .62))
  for (const x of [-.18, .18]) {
    const plateKnob = cylinder(.028, .028, .03, accent, 12)
    plateKnob.rotation.x = Math.PI / 2
    plateKnob.position.set(x, .06, .66)
    plateGroup.add(plateKnob)
  }
  plateGroup.add(box(.42, .32, .3, dark, 0, .17, -.92))
  plateGroup.add(box(.18, .07, .56, metal, 0, .05, -.62))
  plateGroup.position.set(0, PLATE_START, .06)
  root.add(plateGroup)

  for (let i = 0; i < LAYERS; i++) {
    const layer = new THREE.Mesh(miniBand(i), modelMat)
    layer.position.y = -(i + 1) * LAYER_H
    layer.castShadow = true
    layer.visible = false
    plateGroup.add(layer)
    layers.push(layer)
  }
  const cap = new THREE.Mesh(new THREE.CircleGeometry(miniRadius(1), 40), modelMat)
  cap.rotation.x = Math.PI / 2
  cap.position.y = -LAYERS * LAYER_H + .001
  cap.visible = false
  plateGroup.add(cap)

  const hoodMesh = rounded(2.18, 1.86, 1.62, .05, hoodMat)
  hoodMesh.position.set(0, 1.63, .1)
  hoodMesh.castShadow = hoodMesh.receiveShadow = false
  root.add(hoodMesh)
  const hoodFront = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.76), glassStreakMaterial(.09))
  hoodFront.position.set(0, 1.63, .912)
  root.add(hoodFront)
  const hoodSide = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 1.76), glassStreakMaterial(.16))
  hoodSide.rotation.y = Math.PI / 2
  hoodSide.position.set(1.095, 1.63, .1)
  root.add(hoodSide)
  root.add(box(2.24, .05, 1.7, metal, 0, .7, .1))
  const lid = rounded(2.26, .12, 1.72, .03, graphite)
  lid.position.set(0, 2.63, .1)
  root.add(lid)
  root.add(box(.5, .055, .08, dark, 0, 2.71, .1))

  const bottle = new THREE.Group()
  const bottleBody = cylinder(.19, .18, .44, bottleMat, 22)
  bottleBody.position.y = .23
  bottle.add(bottleBody)
  const bottleBand = cylinder(.185, .185, .06, std('#d08048', { roughness: .3, metalness: .05 }), 22)
  bottleBand.position.y = .07
  bottle.add(bottleBand)
  const neck = cylinder(.07, .07, .08, bottleMat, 16)
  neck.position.y = .49
  bottle.add(neck)
  const bottleCap = cylinder(.085, .085, .05, accent, 16)
  bottleCap.position.y = .55
  bottle.add(bottleCap)
  const bottleLabel = new THREE.Mesh(new THREE.PlaneGeometry(.24, .1), new THREE.MeshBasicMaterial({ map: plateLabel('RESIN'), transparent: true, toneMapped: false }))
  bottleLabel.position.set(0, .27, .182)
  bottle.add(bottleLabel)
  bottle.position.set(-2.1, 0, .5)
  root.add(bottle)
  const bottleShadow = contactShadow(.55, .55, .3)
  bottleShadow.position.set(-2.1, .003, .5)
  root.add(bottleShadow)

  root.add(box(.34, .13, .24, std('#f0ece2', { roughness: .85 }), -2.52, .065, -.45))
  root.add(box(.3, .02, .2, std('#3d6f8f', { roughness: .7 }), -2.52, .135, -.45))

  const spoolPick = new THREE.Mesh(new THREE.SphereGeometry(.34, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  spoolPick.position.set(-2.1, .3, .5)
  spoolPick.userData.pick = 'spool'
  root.add(spoolPick)

  const sync = (s: PrinterState, shown: number, _dt: number, now: number) => {
    const material = TECHNOLOGIES[s.tech].materials.find(item => item.id === s.material) ?? TECHNOLOGIES[s.tech].materials[0]
    if (s.material !== lastMaterial) {
      const clear = s.material === 'resin-clear'
      modelMat.color.set(material.color)
      modelMat.transparent = clear
      modelMat.opacity = clear ? .62 : 1
      modelMat.roughness = clear ? .12 : .4
      modelMat.needsUpdate = true
      resinMat.color.set(material.color)
      resinMat.opacity = clear ? .4 : .62
      surfaceMat.color.set(material.color)
      lastMaterial = s.material
    }
    const printing = s.phase === 'printing'
    const lift = shown * LAYERS * LAYER_H + (printing ? Math.sin(now / 320) * .006 : 0)
    plateGroup.position.y = PLATE_START + lift
    const complete = shown >= 1 ? LAYERS : Math.floor(shown * LAYERS)
    const target = Math.min(LAYERS - 1, Math.floor(shown * LAYERS))
    layers.forEach((layer, index) => { layer.visible = index < complete || (printing && index === target) })
    cap.visible = complete >= LAYERS
    uvMat.emissiveIntensity = printing ? .9 + .35 * Math.sin(now / 160) : .4
    resinGlow.visible = printing
    if (printing) (resinGlow.material as THREE.MeshBasicMaterial).opacity = .1 + .05 * Math.sin(now / 200)

    const progress = printing ? shown : s.progress
    const key = `${s.phase}|${s.material}|${Math.round(progress * 100)}`
    if (key !== screenKey) {
      screenKey = key
      hud.draw(s.phase, progress, printing ? `${Math.round(progress * LAYERS)} / ${LAYERS} шарів` : material.name)
    }
  }

  return {
    root,
    camera: new THREE.Vector3(4.35, 3.35, 6.4),
    target: new THREE.Vector3(-.8, 1.35, 0),
    spoolPick,
    sync
  }
}
