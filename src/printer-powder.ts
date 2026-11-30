import * as THREE from 'three'
import { LAYERS, TECHNOLOGIES } from './printer-config'
import type { PrinterState } from './printer-state'
import {
  box, contactShadow, cylinder, glowSprite, hudPainter, plateLabel,
  powderTexture, rounded, std
} from './printer-parts'
import type { Machine } from './printer-machines'

const LAYER_H = .026
const POWDER_TOP = 1.0
const PIT_BOTTOM = .75
const PIT_HALF = .66
const PART_BASE = .76
const partScale = { sls: 1.3, slm: 1.45, bj: 1.35 } as const

const skins = {
  sls: { name: 'LUMA P1', shell: '#c9c8c0', pad: '#b3b2a9', accent: '#c25a32', powder: '#d7d3c6', laser: '#ff7a3c', glow: '#ff8a4a' },
  slm: { name: 'LUMA M2', shell: '#717774', pad: '#5c625e', accent: '#5f8fa3', powder: '#9aa0a4', laser: '#bdefff', glow: '#9fe4ff' },
  bj: { name: 'LUMA B1', shell: '#d8d2c2', pad: '#c3bcaa', accent: '#4f7483', powder: '#d8c9a8', laser: '#7fc6d9', glow: '#9fd8e6' }
} as const

function gearShape(): THREE.Shape {
  const shape = new THREE.Shape()
  const teeth = 12
  const steps = teeth * 4
  for (let i = 0; i <= steps; i++) {
    const angle = i / steps * Math.PI * 2
    const radius = i % 4 < 2 ? .46 : .35
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  const hole = new THREE.Path()
  hole.absarc(0, 0, .12, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  return shape
}

function bracketShape(): THREE.Shape {
  const shape = new THREE.Shape()
  shape.moveTo(-.42, -.28)
  shape.lineTo(.42, -.28)
  shape.lineTo(.42, -.08)
  shape.lineTo(-.18, -.08)
  shape.lineTo(-.18, .3)
  shape.lineTo(-.42, .3)
  shape.closePath()
  for (const [x, y, r] of [[-.31, .1, .055], [.28, -.18, .06]] as const) {
    const hole = new THREE.Path()
    hole.absarc(x, y, r, 0, Math.PI * 2, true)
    shape.holes.push(hole)
  }
  return shape
}

function moldShape(): THREE.Shape {
  const shape = new THREE.Shape()
  shape.moveTo(-.44, -.3)
  shape.lineTo(.44, -.3)
  shape.lineTo(.44, .3)
  shape.lineTo(-.44, .3)
  shape.closePath()
  const hole = new THREE.Path()
  hole.moveTo(-.3, -.16)
  hole.lineTo(-.3, .16)
  hole.lineTo(.3, .16)
  hole.lineTo(.3, -.16)
  hole.closePath()
  shape.holes.push(hole)
  return shape
}

const upAxis = new THREE.Vector3(0, 1, 0)
const placeBeam = (mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) => {
  const direction = to.clone().sub(from)
  const length = direction.length()
  mesh.position.copy(from).addScaledVector(direction, .5)
  mesh.scale.set(1, length, 1)
  mesh.quaternion.setFromUnitVectors(upAxis, direction.normalize())
}

export function buildPowder(kind: 'sls' | 'slm' | 'bj'): Machine {
  const root = new THREE.Group()
  const layers: THREE.Mesh[] = []
  const droplets: THREE.Mesh[] = []
  let lastMaterial = ''
  let screenKey = ''
  const skin = skins[kind]

  const metal = std('#a4a8a2', { metalness: .7, roughness: .3 })
  const steel = std('#8b908a', { metalness: .78, roughness: .26 })
  const graphite = std('#3d413c', { metalness: .28, roughness: .55 })
  const dark = std('#2c302c', { metalness: .3, roughness: .52 })
  const shell = std(skin.shell, { metalness: .22, roughness: .6 })
  const pad = std(skin.pad, { metalness: .35, roughness: .5 })
  const accent = std(skin.accent, { roughness: .5, metalness: .12 })
  const rubber = std('#232723', { roughness: .85 })
  const powderMat = std(skin.powder, { roughness: .97, metalness: .03, map: powderTexture(skin.powder) })
  const pitMat = std('#4c514b', { metalness: .45, roughness: .55 })
  const partMat = std('#ddd9cd', kind === 'slm'
    ? { metalness: .88, roughness: .3 }
    : { metalness: .02, roughness: kind === 'bj' ? .96 : .9 })
  const ledMat = std(skin.glow, { emissive: skin.glow, emissiveIntensity: .8, roughness: .4 })
  const hud = hudPainter(skin.name)

  root.add(contactShadow(4.4, 3.8, .5).translateY(.002))
  for (const [x, z] of [[-1.24, -1.02], [1.24, -1.02], [-1.24, 1.02], [1.24, 1.02]] as const) {
    const foot = cylinder(.068, .074, .05, rubber, 12)
    foot.position.set(x, .025, z)
    root.add(foot)
  }
  const plinth = rounded(3.38, .16, 2.56, .03, graphite)
  plinth.position.y = .09
  root.add(plinth)
  const body = rounded(3.2, .74, 2.4, .06, shell)
  body.position.y = .55
  root.add(body)
  root.add(box(3.02, .06, 2.22, pad, 0, .93, 0))

  root.add(box(2.8, .46, .04, dark, 0, .55, 1.215))
  const bezel = rounded(.62, .34, .04, .02, std('#1b201c', { roughness: .35, metalness: .3 }))
  bezel.position.set(.62, .56, 1.22)
  root.add(bezel)
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(.52, .26), new THREE.MeshBasicMaterial({ map: hud.texture, toneMapped: false }))
  screenMesh.position.set(.62, .56, 1.243)
  root.add(screenMesh)
  const brand = new THREE.Mesh(new THREE.PlaneGeometry(.58, .15), new THREE.MeshBasicMaterial({ map: plateLabel(skin.name), transparent: true, toneMapped: false }))
  brand.position.set(-.6, .58, 1.238)
  root.add(brand)
  const power = cylinder(.055, .055, .04, accent, 18)
  power.rotation.x = Math.PI / 2
  power.position.set(1.2, .56, 1.24)
  root.add(power)
  for (let i = 0; i < 5; i++) root.add(box(.02, .22, .02, std('#20241f', { roughness: .8 }), -1.2 + i * .045, .55, 1.237))
  root.add(box(.5, .015, .02, ledMat, 0, .78, 1.24))

  for (const z of [-.95, .95]) root.add(box(2.36, .12, .08, graphite, 0, 1.02, z))
  for (const x of [-1.14, 1.14]) root.add(box(.08, .12, 1.98, graphite, x, 1.02, 0))

  const powderPanel = (w: number, d: number, x: number, z: number) => {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, d), powderMat)
    panel.rotation.x = -Math.PI / 2
    panel.position.set(x, POWDER_TOP, z)
    panel.receiveShadow = true
    root.add(panel)
  }
  powderPanel(2.12, .37, 0, -.845)
  powderPanel(2.12, .37, 0, .845)
  powderPanel(.4, 1.32, -.86, 0)
  powderPanel(.4, 1.32, .86, 0)
  for (const x of [-PIT_HALF, PIT_HALF]) root.add(box(.035, .25, 1.32, pitMat, x, PIT_BOTTOM + .125, 0))
  for (const z of [-PIT_HALF, PIT_HALF]) root.add(box(1.32, .25, .035, pitMat, 0, PIT_BOTTOM + .125, z))
  root.add(box(1.34, .02, 1.34, std('#383d38', { roughness: .8 }), 0, PIT_BOTTOM + .005, 0))

  const recoater = new THREE.Group()
  recoater.add(box(2.4, .075, .11, metal, 0, 0, 0))
  recoater.add(box(.26, .09, .16, dark, -1.13, 0, 0))
  recoater.add(box(.26, .09, .16, dark, 1.13, 0, 0))
  if (kind === 'bj') {
    const roller = cylinder(.05, .05, 2.2, steel, 20)
    roller.rotation.z = Math.PI / 2
    roller.position.y = -.07
    recoater.add(roller)
  } else {
    const blade = box(2.2, .035, .045, std('#b9bcb4', { metalness: .7, roughness: .3 }), 0, -.05, 0)
    recoater.add(blade)
  }
  recoater.position.set(0, kind === 'bj' ? 1.62 : 1.58, -.96)
  root.add(recoater)
  for (const x of [-1.2, 1.2]) root.add(box(.05, .05, 2.1, steel, x, 1.59, 0))

  for (const [x, z] of [[-1.48, -1.12], [1.48, -1.12], [-1.48, 1.12], [1.48, 1.12]] as const) {
    root.add(box(.07, 1.55, .07, metal, x, 1.7, z))
  }
  root.add(box(2.96, 1.3, .06, pad, 0, 1.75, -1.17))
  const canopy = rounded(3.02, .16, 2.24, .04, shell)
  canopy.position.y = 2.55
  root.add(canopy)
  root.add(box(3.06, .03, 2.28, pad, 0, 2.64, 0))
  const canopyBrand = new THREE.Mesh(new THREE.PlaneGeometry(.66, .16), new THREE.MeshBasicMaterial({ map: plateLabel(skin.name), transparent: true, toneMapped: false }))
  canopyBrand.position.set(0, 2.56, 1.122)
  root.add(canopyBrand)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) root.add(box(.3, .018, .014, std('#8f938c', { metalness: .5, roughness: .4 }), side * (.9 + i * .07), 2.56, 1.124))
  }

  let beam: THREE.Mesh | null = null
  let beamCore: THREE.Mesh | null = null
  let spot: THREE.Mesh | null = null
  let spotCore: THREE.Mesh | null = null
  let headBar: THREE.Group | null = null
  let headCar: THREE.Group | null = null

  if (kind !== 'bj') {
    const scanner = new THREE.Group()
    scanner.add(box(.6, .26, .44, graphite, 0, 0, 0))
    scanner.add(box(.34, .06, .3, std('#3d4650', { metalness: .7, roughness: .25 }), 0, -.15, 0))
    const lens = cylinder(.075, .095, .07, std('#ffffff', { emissive: skin.glow, emissiveIntensity: 1.5, roughness: .2 }), 18)
    lens.position.y = -.205
    scanner.add(lens)
    scanner.position.set(0, 2.3, -.55)
    root.add(scanner)

    beam = new THREE.Mesh(
      new THREE.CylinderGeometry(.008, .022, 1, 8),
      new THREE.MeshBasicMaterial({ color: skin.laser, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false })
    )
    beam.visible = false
    root.add(beam)
    beamCore = new THREE.Mesh(
      new THREE.CylinderGeometry(.003, .007, 1, 6),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false })
    )
    beamCore.visible = false
    root.add(beamCore)

    spot = glowSprite(skin.glow, .36, .85)
    spot.rotation.x = -Math.PI / 2
    spot.visible = false
    root.add(spot)
    spotCore = new THREE.Mesh(new THREE.SphereGeometry(.04, 12, 10), std('#ffffff', { emissive: skin.glow, emissiveIntensity: 3.2 }))
    spotCore.visible = false
    root.add(spotCore)
  } else {
    headBar = new THREE.Group()
    headBar.add(box(2.5, .07, .08, metal, 0, 0, 0))
    for (const x of [-1.22, 1.22]) headBar.add(box(.14, .16, .26, dark, x, 0, 0))
    headCar = new THREE.Group()
    headCar.add(box(.5, .24, .34, graphite, 0, -.02, 0))
    headCar.add(box(.44, .05, .28, std('#4a4f49', { metalness: .4, roughness: .5 }), 0, -.17, 0))
    headCar.add(box(.4, .015, .03, accent, 0, -.145, .1))
    for (let i = 0; i < 7; i++) {
      const nozzle = cylinder(.008, .008, .02, steel, 6)
      nozzle.position.set(-.18 + i * .06, -.2, -.05)
      headCar.add(nozzle)
    }
    headBar.add(headCar)
    headBar.position.set(0, 2.2, -.96)
    root.add(headBar)
    for (const x of [-1.22, 1.22]) root.add(box(.06, .06, 2.0, steel, x, 2.2, 0))

    const dropMat = std(skin.laser, { transparent: true, opacity: .85, emissive: skin.glow, emissiveIntensity: .4, roughness: .25 })
    for (let i = 0; i < 8; i++) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(.022, 8, 6), dropMat)
      drop.visible = false
      root.add(drop)
      droplets.push(drop)
    }
  }

  if (kind === 'sls') {
    const filter = cylinder(.1, .1, .46, std('#5c615c', { metalness: .4, roughness: .5 }), 18)
    filter.position.set(1.72, .78, .4)
    root.add(filter)
    root.add(box(.16, .05, .16, dark, 1.72, 1.04, .4))
    const filterLabel = new THREE.Mesh(new THREE.PlaneGeometry(.2, .09), new THREE.MeshBasicMaterial({ map: plateLabel('FILTER'), transparent: true, toneMapped: false }))
    filterLabel.position.set(1.72, .82, .503)
    root.add(filterLabel)
  }

  if (kind === 'slm') {
    const tankMat = std('#7f9a9e', { metalness: .5, roughness: .42 })
    const tank = cylinder(.17, .17, 1.0, tankMat, 20)
    tank.position.set(-2.15, .52, -.4)
    root.add(tank)
    const shoulder = cylinder(.1, .17, .16, tankMat, 20)
    shoulder.position.set(-2.15, 1.1, -.4)
    root.add(shoulder)
    const valve = cylinder(.045, .045, .14, steel, 12)
    valve.position.set(-2.15, 1.25, -.4)
    root.add(valve)
    const gauge = new THREE.Mesh(new THREE.CircleGeometry(.055, 18), std('#0e1210', { roughness: .3, metalness: .3 }))
    gauge.position.set(-2.15, 1.14, -.226)
    root.add(gauge)
    const gaugeRing = new THREE.Mesh(new THREE.TorusGeometry(.055, .008, 8, 20), steel)
    gaugeRing.position.set(-2.15, 1.14, -.222)
    root.add(gaugeRing)
    const needle = box(.006, .04, .004, accent, -2.15, 1.15, -.219)
    needle.rotation.z = .5
    root.add(needle)
    const tankLabel = new THREE.Mesh(new THREE.PlaneGeometry(.18, .08), new THREE.MeshBasicMaterial({ map: plateLabel('Ar'), transparent: true, toneMapped: false }))
    tankLabel.position.set(-2.15, .78, -.226)
    root.add(tankLabel)
    const hose = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(-2.15, 1.32, -.4), new THREE.Vector3(-1.98, 1.5, -.28),
        new THREE.Vector3(-1.76, 1.4, -.08), new THREE.Vector3(-1.61, 1.16, .02)
      ]), 18, .018, 8),
      rubber
    )
    hose.castShadow = true
    root.add(hose)
    const tankShadow = contactShadow(1.0, 1.0, .4)
    tankShadow.position.set(-2.15, .003, -.4)
    root.add(tankShadow)
  }

  if (kind === 'bj') {
    for (const x of [-.72, .72]) {
      const hopper = cylinder(.34, .12, .3, std('#b9c2c6', { metalness: .4, roughness: .5 }), 4)
      hopper.rotation.y = Math.PI / 4
      hopper.position.set(x, 2.8, -.78)
      root.add(hopper)
      const powderCap = new THREE.Mesh(new THREE.CircleGeometry(.24, 4), powderMat)
      powderCap.rotation.x = -Math.PI / 2
      powderCap.rotation.z = Math.PI / 4
      powderCap.position.set(x, 2.952, -.78)
      root.add(powderCap)
    }
    const binder = cylinder(.1, .1, .42, std('#8fc6d4', { transparent: true, opacity: .8, roughness: .3, metalness: .05 }), 16)
    binder.position.set(1.74, .8, -.55)
    root.add(binder)
    root.add(cylinder(.06, .06, .07, accent, 12).translateX(1.74).translateY(1.045).translateZ(-.55))
    const binderLabel = new THREE.Mesh(new THREE.PlaneGeometry(.2, .09), new THREE.MeshBasicMaterial({ map: plateLabel('BINDER'), transparent: true, toneMapped: false }))
    binderLabel.position.set(1.74, .86, -.445)
    root.add(binderLabel)
  }

  const shape = kind === 'sls' ? gearShape() : kind === 'slm' ? bracketShape() : moldShape()
  const geo = new THREE.ExtrudeGeometry(shape, { depth: LAYER_H * .7, bevelEnabled: false, curveSegments: 18 })
  const scale = partScale[kind]
  for (let i = 0; i < LAYERS; i++) {
    const layer = new THREE.Mesh(geo, partMat)
    layer.rotation.x = -Math.PI / 2
    layer.scale.setScalar(scale)
    layer.position.y = PART_BASE + i * LAYER_H
    layer.castShadow = layer.receiveShadow = true
    layer.visible = false
    root.add(layer)
    layers.push(layer)
  }

  const sync = (s: PrinterState, shown: number, _dt: number, now: number) => {
    const material = TECHNOLOGIES[s.tech].materials.find(item => item.id === s.material) ?? TECHNOLOGIES[s.tech].materials[0]
    if (s.material !== lastMaterial) {
      partMat.color.set(material.color)
      partMat.metalness = kind === 'slm' ? .88 : .02
      partMat.roughness = kind === 'slm' ? .3 : kind === 'bj' ? .96 : .9
      lastMaterial = s.material
    }
    const printing = s.phase === 'printing'
    const complete = shown >= 1 ? LAYERS : Math.floor(shown * LAYERS)
    const target = Math.min(LAYERS - 1, Math.floor(shown * LAYERS))
    layers.forEach((layer, index) => { layer.visible = index < complete || (printing && index === target) })

    const top = PART_BASE + Math.max(1, shown * LAYERS) * LAYER_H
    recoater.position.z = printing ? Math.sin(now / 650) * .96 : -.96
    ledMat.emissiveIntensity = printing ? 1 + .45 * Math.sin(now / 150) : .8

    if (beam && beamCore && spot && spotCore) {
      const active = printing && shown < 1
      beam.visible = beamCore.visible = spot.visible = spotCore.visible = active
      if (active) {
        const angle = now / 300
        const radius = kind === 'sls' ? .26 + .24 * Math.abs(Math.sin(now / 900)) : .4
        const px = Math.cos(angle) * radius
        const pz = Math.sin(angle) * radius * .78
        const from = new THREE.Vector3(0, 2.09, -.55)
        const to = new THREE.Vector3(px, top + .008, pz)
        placeBeam(beam, from, to)
        placeBeam(beamCore, from, to)
        spot.position.set(px, top + .012, pz)
        spotCore.position.set(px, top + .012, pz)
      }
    }

    if (headBar && headCar) {
      headBar.position.z = printing ? Math.sin(now / 620) * .92 - .04 : -.96
      headCar.position.x = printing ? Math.sin(now / 340) * .55 : 0
      droplets.forEach((drop, index) => {
        drop.visible = printing && shown < 1
        if (!drop.visible) return
        const phase = (now / 320 + index / droplets.length) % 1
        drop.position.set(
          headCar!.position.x + (index - 3.5) * .12,
          2.0 - phase * (2.0 - top - .02),
          headBar!.position.z
        )
      })
    }

    const progress = printing ? shown : s.progress
    const key = `${s.phase}|${s.material}|${Math.round(progress * 100)}`
    if (key !== screenKey) {
      screenKey = key
      hud.draw(s.phase, progress, printing ? `${Math.round(progress * LAYERS)} / ${LAYERS} шарів` : material.name)
    }
  }

  return {
    root,
    camera: new THREE.Vector3(4.7, 4.15, 6.5),
    target: new THREE.Vector3(-.85, 1.15, 0),
    sync
  }
}
