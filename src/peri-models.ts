import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { DeviceId, PeriPhase } from './peri-config.ts'
import type { PeriState } from './peri-state.ts'
import { canvasTexture, contactShadow, pegboardTexture, rounded, std, woodTexture } from './printer-parts'

export interface PartRig {
  group: THREE.Group
  offset: THREE.Vector3
}
export interface DeviceModel {
  root: THREE.Group
  camera: THREE.Vector3
  target: THREE.Vector3
  rigs: Map<string, PartRig>
  picks: THREE.Object3D[]
  sync: (state: PeriState, dt: number, now: number) => void
}

const matTexture = () => canvasTexture(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#323b39'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(126,143,136,.18)'
  ctx.lineWidth = 1
  for (let i = 0; i <= w; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(210,138,86,.35)'
  ctx.lineWidth = 2
  ctx.strokeRect(6, 6, w - 12, h - 12)
}, [3, 2])

const platterTexture = () => canvasTexture(256, 256, (ctx, w, h) => {
  const grad = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2)
  grad.addColorStop(0, '#c9cfca')
  grad.addColorStop(.35, '#a9b0aa')
  grad.addColorStop(.72, '#c4cac4')
  grad.addColorStop(1, '#8e958f')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
  for (let r = 12; r < w / 2; r += 6) {
    ctx.strokeStyle = `rgba(255,255,255,${.03 + (r % 12 === 0 ? .04 : 0)})`
    ctx.lineWidth = 1
    ctx.beginPath(); ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2); ctx.stroke()
  }
  ctx.fillStyle = 'rgba(48,52,48,.55)'
  ctx.beginPath(); ctx.arc(w / 2, h / 2, 20, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = 'rgba(60,66,60,.7)'
  ctx.lineWidth = 5
  ctx.beginPath(); ctx.moveTo(w / 2, 30); ctx.lineTo(w / 2, 86); ctx.stroke()
})

const pcbTexture = () => canvasTexture(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#2f6b52'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(214,196,140,.55)'
  ctx.lineWidth = 2
  for (let i = 0; i < 18; i++) {
    const y = 10 + i * 13
    ctx.beginPath()
    ctx.moveTo(8, y)
    ctx.lineTo(w * .42, y)
    ctx.lineTo(w * .42 + 12, y + 12)
    ctx.lineTo(w - 8, y + 12)
    ctx.stroke()
  }
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(224,206,150,.5)'
    ctx.beginPath()
    ctx.arc(12 + (i * 47) % (w - 24), 12 + (i * 89) % (h - 24), 2.2, 0, Math.PI * 2)
    ctx.fill()
  }
})

const labelTexture = (accent: string) => canvasTexture(256, 128, (ctx, w, h) => {
  ctx.fillStyle = '#efe7d6'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = accent
  ctx.fillRect(0, 0, w, 10)
  ctx.fillStyle = '#3f443e'
  for (let i = 0; i < 4; i++) ctx.fillRect(18, 30 + i * 17, w - 36 - i * 20, 4)
  ctx.strokeStyle = '#b9ad96'
  ctx.lineWidth = 2
  ctx.strokeRect(4, 4, w - 8, h - 8)
})

type Rig = (id: string, offset: [number, number, number], build: (group: THREE.Group) => void) => THREE.Group

function shellPicks(root: THREE.Group, rigs: Map<string, PartRig>, picks: THREE.Object3D[]): Rig {
  return (id, offset, build) => {
    const group = new THREE.Group()
    group.userData.pick = id
    build(group)
    root.add(group)
    rigs.set(id, { group, offset: new THREE.Vector3(...offset) })
    group.traverse(object => { if ((object as THREE.Mesh).isMesh) picks.push(object) })
    return group
  }
}

const isRemoved = (state: PeriState, id: string) => {
  if (state.phase === 'intro' || state.phase === 'done') return false
  if (state.phase === 'strip') return state.strip.includes(id)
  return !state.build.includes(id)
}
const testing = (phase: PeriPhase) => phase === 'test' || phase === 'done'

function makeSync(
  rigs: Map<string, PartRig>,
  extra?: (state: PeriState, dt: number, now: number, t: number) => void
) {
  let clock = 0
  return (state: PeriState, dt: number, now: number) => {
    clock += dt
    const k = 1 - Math.exp(-dt * 7)
    rigs.forEach((rig, id) => {
      const target = isRemoved(state, id) ? rig.offset : new THREE.Vector3(0, 0, 0)
      rig.group.position.lerp(target, k)
    })
    if (extra) extra(state, dt, clock, now)
  }
}

const keyMaterials = ['#d8d3c6', '#e2ddd0', '#cfcabd', '#dcd6c8', '#e6e1d4'].map(color => std(color, { roughness: .72 }))

function buildKeyboardKeys(group: THREE.Group, rows: number, cols: number, pitch: number, capTop: number) {
  const caps: THREE.Mesh[] = []
  const capGeo = new RoundedBoxGeometry(pitch * .82, .055, pitch * .82, 2, .018)
  const legendGeo = new THREE.BoxGeometry(pitch * .34, .006, pitch * .14)
  const legend = std('#5a5f55', { roughness: .9 })
  let n = 0
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === rows - 1 && c >= 5 && c <= 9) continue
      const x = (c - (cols - 1) / 2) * pitch
      const z = (r - (rows - 1) / 2) * pitch
      const cap = new THREE.Mesh(capGeo, keyMaterials[n++ % keyMaterials.length])
      cap.position.set(x, capTop, z)
      cap.castShadow = cap.receiveShadow = true
      group.add(cap)
      caps.push(cap)
      const mark = new THREE.Mesh(legendGeo, legend)
      mark.position.set(x, capTop + .031, z)
      group.add(mark)
    }
  }
  const space = new THREE.Mesh(new RoundedBoxGeometry(pitch * 4.4, .055, pitch * .82, 2, .018), keyMaterials[0])
  space.position.set(0, capTop, ((rows - 1) / 2) * pitch)
  space.castShadow = space.receiveShadow = true
  group.add(space)
  const spaceMark = new THREE.Mesh(new THREE.BoxGeometry(pitch * 1.7, .006, pitch * .12), legend)
  spaceMark.position.set(0, capTop + .031, ((rows - 1) / 2) * pitch)
  group.add(spaceMark)
  caps.push(space)
  return caps
}

function buildMouse(variant: string): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const shellMat = std('#3a3833', { roughness: .5, metalness: .08 })
  const buttonMat = std('#4b4842', { roughness: .46, metalness: .08 })
  const trimMat = std('#20231f', { roughness: .55, metalness: .12 })
  const rubber = std('#242822', { roughness: .88 })
  const green = std('#2f6b52', { roughness: .55, map: pcbTexture() })
  const brass = std('#b9975b', { metalness: .7, roughness: .32 })
  const glass = std('#d7e6df', { transparent: true, opacity: .45, roughness: .08, metalness: .2 })

  let ballMesh: THREE.Mesh | null = null
  let wheelMesh: THREE.Group | null = null
  let sensorGlow: THREE.Mesh | null = null

  rig('shell', [0, 1.5, -.08], g => {
    const base = rounded(.76, .06, 1.2, .09, trimMat)
    base.position.y = .05
    base.receiveShadow = true
    g.add(base)
    const body = rounded(.8, .34, 1.24, .19, shellMat)
    body.position.set(0, .23, .01)
    body.castShadow = body.receiveShadow = true
    g.add(body)
    const hump = new THREE.Mesh(new THREE.SphereGeometry(.33, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2), shellMat)
    hump.scale.set(1.0, .62, 1.05)
    hump.position.set(0, .32, -.14)
    hump.castShadow = true
    g.add(hump)
    const nose = rounded(.72, .13, .08, .035, trimMat)
    nose.position.set(0, .12, .61)
    g.add(nose)
    for (const side of [-1, 1]) {
      const grip = rounded(.04, .12, .5, .02, std('#454842', { roughness: .85 }))
      grip.position.set(side * .4, .21, -.02)
      g.add(grip)
    }
    const mark = new THREE.Mesh(new THREE.CylinderGeometry(.026, .026, .01, 16), trimMat)
    mark.rotation.x = Math.PI / 2
    mark.position.set(0, .38, -.54)
    g.add(mark)
  })

  rig('buttons', [0, .95, .14], g => {
    for (const side of [-1, 1]) {
      const button = rounded(.355, .07, .48, .05, buttonMat)
      button.position.set(side * .19, .405, .262)
      button.rotation.x = -.08
      button.castShadow = button.receiveShadow = true
      g.add(button)
    }
    const split = new THREE.Mesh(new THREE.BoxGeometry(.022, .05, .48), trimMat)
    split.position.set(0, .412, .262)
    g.add(split)
    const groove = new THREE.Mesh(new THREE.BoxGeometry(.75, .012, .5), trimMat)
    groove.position.set(0, .388, .262)
    g.add(groove)
  })

  rig('wheel', [0, .6, .2], g => {
    const wheel = new THREE.Group()
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(.068, .068, .07, 28), rubber)
    tire.rotation.z = Math.PI / 2
    tire.castShadow = true
    wheel.add(tire)
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .076, 16), brass)
    hub.rotation.z = Math.PI / 2
    wheel.add(hub)
    for (let i = 0; i < 14; i++) {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(.07, .01, .012), std('#31352e', { roughness: .9 }))
      const angle = i / 14 * Math.PI * 2
      ridge.position.set(0, Math.sin(angle) * .066, Math.cos(angle) * .066)
      ridge.rotation.x = -angle
      wheel.add(ridge)
    }
    wheel.position.set(0, .43, .19)
    g.add(wheel)
    wheelMesh = wheel
    const holder = new THREE.Mesh(new THREE.BoxGeometry(.09, .15, .09), trimMat)
    holder.position.set(0, .33, .19)
    g.add(holder)
  })

  rig('board', [0, .4, -.04], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(.52, .026, .92), green)
    board.position.set(0, .12, .02)
    board.castShadow = board.receiveShadow = true
    g.add(board)
    const chip = new THREE.Mesh(new THREE.BoxGeometry(.14, .026, .14), std('#23271f', { roughness: .6 }))
    chip.position.set(.1, .145, -.1)
    g.add(chip)
    for (const side of [-1, 1]) {
      const encoder = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .028, 20), std('#6d746b', { metalness: .4, roughness: .5 }))
      encoder.position.set(side * .16, .14, .16)
      encoder.rotation.z = Math.PI / 2
      g.add(encoder)
    }
    const plug = rounded(.2, .1, .14, .02, std('#2b2f2a', { roughness: .8 }))
    plug.position.set(0, .12, -.4)
    g.add(plug)
  })

  if (variant === 'ball') {
    rig('ball', [0, .08, .55], g => {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(.15, 32, 24), std('#8f958c', { roughness: .6, metalness: .1 }))
      ball.position.set(0, .1, .06)
      ball.castShadow = true
      g.add(ball)
      ballMesh = ball
    })
    rig('rollers', [-.7, .06, .2], g => {
      const rollerMat = std('#b3a993', { roughness: .65 })
      const rollerX = new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, .3, 16), rollerMat)
      rollerX.rotation.z = Math.PI / 2
      rollerX.position.set(0, .11, .2)
      g.add(rollerX)
      const rollerZ = new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, .3, 16), rollerMat)
      rollerZ.rotation.x = Math.PI / 2
      rollerZ.position.set(.18, .11, -.06)
      g.add(rollerZ)
      for (const [x, z, rot] of [[-.18, .2, 0], [.18, .2, 0], [.18, -.2, Math.PI / 2]] as const) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .012, 20), std('#4a4f48', { metalness: .3, roughness: .5 }))
        disc.position.set(x, .11, z)
        disc.rotation.z = rot
        g.add(disc)
      }
    })
  } else {
    const laser = variant === 'laser'
    rig('sensor', [0, .06, .55], g => {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(.078, .088, .08, 24), std('#2c302c', { roughness: .5, metalness: .3 }))
      housing.position.set(0, .13, .02)
      g.add(housing)
      const lens = new THREE.Mesh(new THREE.SphereGeometry(.058, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), glass)
      lens.rotation.x = Math.PI
      lens.position.set(0, .09, .02)
      g.add(lens)
      const led = new THREE.Mesh(new THREE.SphereGeometry(.022, 12, 10), std(laser ? '#7b5fbf' : '#d84a35', { emissive: laser ? '#7d5bd6' : '#e0472b', emissiveIntensity: 1.4, roughness: .3 }))
      led.position.set(0, .14, .13)
      g.add(led)
      sensorGlow = led
      const boardClip = new THREE.Mesh(new THREE.BoxGeometry(.2, .01, .26), green)
      boardClip.position.set(0, .14, .02)
      g.add(boardClip)
    })
  }

  // A flat pointer gliding over the mat shows that the mouse drives the cursor.
  const cursorGroup = new THREE.Group()
  const arrowShape = new THREE.Shape()
  arrowShape.moveTo(0, .12)
  arrowShape.lineTo(.08, -.085)
  arrowShape.lineTo(.014, -.04)
  arrowShape.lineTo(.014, -.115)
  arrowShape.lineTo(-.014, -.115)
  arrowShape.lineTo(-.014, -.04)
  arrowShape.lineTo(-.08, -.085)
  arrowShape.closePath()
  const arrow = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), std('#f5efdf', { roughness: .55, emissive: '#f0e3c6', emissiveIntensity: .35 }))
  arrow.rotation.x = -Math.PI / 2
  cursorGroup.add(arrow)
  cursorGroup.position.set(.0, .045, .62)
  cursorGroup.visible = false
  root.add(cursorGroup)

  const sync = makeSync(rigs, (state, dt, clock) => {
    const run = testing(state.phase)
    cursorGroup.visible = run
    if (run) {
      const angle = clock * .8
      cursorGroup.position.set(Math.cos(angle) * .5, .045, .62 + Math.sin(angle) * .3)
      cursorGroup.rotation.y = -angle
    }
    if (wheelMesh) wheelMesh.rotation.x = run ? clock * 1.4 : 0
    if (ballMesh) ballMesh.rotation.z = run ? clock * .8 : 0
    if (sensorGlow) {
      const material = sensorGlow.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = run ? 1.1 + Math.sin(clock * 4) * .9 : 1.4
    }
    void dt
  })

  return { root, camera: new THREE.Vector3(1.75, 1.45, 2.65), target: new THREE.Vector3(0, .26, 0), rigs, picks, sync }
}

function buildKeyboard(variant: string): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const pitch = .17
  const rows = 5
  const cols = 15
  const top = .245
  const caseMat = std('#3a3f3a', { roughness: .55, metalness: .08 })
  const plateMat = std('#9aa09a', { metalness: .75, roughness: .3 })
  const boardMat = std('#2f6b52', { roughness: .55, map: pcbTexture() })
  const rubber = std('#2c302c', { roughness: .86 })
  let pressIndexes: THREE.Mesh[] = []

  rig('case', [0, .12, 0], g => {
    const tray = rounded(2.66, .13, .94, .05, caseMat)
    tray.position.y = .085
    g.add(tray)
    const rim = rounded(2.7, .03, .98, .04, std('#4a504a', { roughness: .5 }))
    rim.position.y = .155
    g.add(rim)
  })

  rig('keycaps', [0, 1.2, 0], g => {
    const caps = buildKeyboardKeys(g, rows, cols, pitch, top)
    pressIndexes = caps.filter((_, index) => index % 9 === 3).slice(0, 7)
  })

  if (variant === 'membrane') {
    rig('membrane', [0, .58, 0], g => {
      const film = std('#c9c3b1', { roughness: .3, transparent: true, opacity: .55 })
      const film2 = std('#d8a06a', { roughness: .35, transparent: true, opacity: .45 })
      const film3 = std('#bfc7bb', { roughness: .35, transparent: true, opacity: .5 })
      ;[[.185, film], [.2, film2], [.215, film3]].forEach(([y, material]) => {
        const sheet = new THREE.Mesh(new THREE.BoxGeometry(2.5, .008, .82), material as THREE.Material)
        sheet.position.y = y as number
        g.add(sheet)
      })
      const domeGeo = new THREE.SphereGeometry(.043, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)
      const domeMat = std('#8f948b', { roughness: .7 })
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (r === rows - 1 && c >= 5 && c <= 9) continue
          const dome = new THREE.Mesh(domeGeo, domeMat)
          dome.position.set((c - (cols - 1) / 2) * pitch, .222, (r - (rows - 1) / 2) * pitch)
          dome.scale.y = .65
          g.add(dome)
        }
      }
    })
  } else {
    rig('switches', [0, .72, 0], g => {
      const housingGeo = new RoundedBoxGeometry(.118, .1, .118, 2, .012)
      const housingMat = std('#2f332e', { roughness: .55 })
      const stemMat = std('#c4543f', { roughness: .5 })
      const stemGeo = new THREE.BoxGeometry(.035, .045, .035)
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (r === rows - 1 && c >= 5 && c <= 9) continue
          const x = (c - (cols - 1) / 2) * pitch
          const z = (r - (rows - 1) / 2) * pitch
          const housing = new THREE.Mesh(housingGeo, housingMat)
          housing.position.set(x, .19, z)
          g.add(housing)
          const stem = new THREE.Mesh(stemGeo, stemMat)
          stem.position.set(x, .252, z)
          g.add(stem)
        }
      }
      const spaceHousing = new THREE.Mesh(housingGeo, housingMat)
      spaceHousing.position.set(0, .19, ((rows - 1) / 2) * pitch)
      g.add(spaceHousing)
    })
    rig('plate', [0, .42, 0], g => {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(2.56, .018, .84), plateMat)
      plate.position.y = .165
      plate.castShadow = plate.receiveShadow = true
      g.add(plate)
      for (let i = 0; i < 6; i++) {
        const screw = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .012, 10), std('#6d736c', { metalness: .6, roughness: .35 }))
        screw.position.set(-1.15 + i * .46, .178, .39)
        g.add(screw)
      }
    })
  }

  rig('pcb', [0, .28, 0], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.48, .022, .78), boardMat)
    board.position.y = .135
    board.castShadow = board.receiveShadow = true
    g.add(board)
    const usb = new THREE.Mesh(new THREE.BoxGeometry(.14, .07, .1), std('#8d938c', { metalness: .5, roughness: .4 }))
    usb.position.set(-.95, .17, -.25)
    g.add(usb)
  })

  rig('cable', [.35, .06, .95], g => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.18, .13, -.16),
      new THREE.Vector3(1.65, .1, -.2),
      new THREE.Vector3(2.05, .06, -.05),
      new THREE.Vector3(2.6, .035, .25)
    ])
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 30, .017, 8), rubber)
    cable.castShadow = true
    g.add(cable)
    const plug = rounded(.16, .08, .1, .02, std('#2f332e', { roughness: .6 }))
    plug.position.set(2.68, .045, .3)
    g.add(plug)
  })

  const sync = makeSync(rigs, (state, dt, clock) => {
    const run = testing(state.phase)
    pressIndexes.forEach((cap, index) => {
      const target = run ? top - (Math.sin(clock * 3 + index) > .82 ? .035 : 0) : top
      cap.position.y += (target - cap.position.y) * Math.min(1, dt * 14)
    })
  })

  return { root, camera: new THREE.Vector3(.4, 3.3, 3.6), target: new THREE.Vector3(0, .2, 0), rigs, picks, sync }
}

function buildWebcam(): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const shellMat = std('#33383a', { roughness: .42, metalness: .15 })
  const bezel = std('#252a2c', { roughness: .35, metalness: .2 })
  const chrome = std('#a9b0ae', { metalness: .85, roughness: .22 })
  const glass = std('#9fc3d8', { transparent: true, opacity: .5, roughness: .05, metalness: .35 })
  const green = std('#2f6b52', { roughness: .55, map: pcbTexture() })
  const rubber = std('#262b27', { roughness: .9 })
  let led: THREE.Mesh | null = null
  let lensRing: THREE.Mesh | null = null
  let flash: THREE.Mesh | null = null

  rig('stand', [0, .02, -.5], g => {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(.3, .32, .06, 28), shellMat)
    foot.position.y = .04
    g.add(foot)
    const column = rounded(.14, .42, .11, .03, shellMat)
    column.position.set(0, .27, 0)
    g.add(column)
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .24, 20), chrome)
    hinge.rotation.z = Math.PI / 2
    hinge.position.set(0, .5, 0)
    g.add(hinge)
  })

  rig('cable', [0, .05, .45], g => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, .58, -.2),
      new THREE.Vector3(0, .35, -.6),
      new THREE.Vector3(.3, .05, -.95),
      new THREE.Vector3(.95, .03, -.75)
    ])
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 34, .022, 8), rubber)
    cable.castShadow = true
    g.add(cable)
    const plug = rounded(.2, .1, .12, .02, std('#2d312e', { roughness: .6 }))
    plug.position.set(1.06, .045, -.74)
    g.add(plug)
    const pin = new THREE.Mesh(new THREE.BoxGeometry(.09, .03, .05), chrome)
    pin.position.set(1.18, .045, -.74)
    g.add(pin)
  })

  rig('shell', [0, .95, 0], g => {
    const body = rounded(1.12, .34, .34, .13, shellMat)
    body.position.set(0, .64, 0)
    g.add(body)
    const face = rounded(1.06, .26, .06, .1, bezel)
    face.position.set(0, .64, .17)
    g.add(face)
    const ledHole = new THREE.Mesh(new THREE.CylinderGeometry(.024, .024, .012, 14), std('#202423', { roughness: .4 }))
    ledHole.rotation.x = Math.PI / 2
    ledHole.position.set(.4, .75, .2)
    g.add(ledHole)
    led = new THREE.Mesh(new THREE.SphereGeometry(.02, 12, 10), std('#4f8d6a', { emissive: '#3f9b6f', emissiveIntensity: .5 }))
    led.position.set(.4, .75, .21)
    g.add(led)
    const grille = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .015, 18), std('#1f2322', { roughness: .8 }))
    grille.rotation.x = Math.PI / 2
    grille.position.set(-.34, .64, .2)
    g.add(grille)
    for (let i = 0; i < 5; i++) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .006, 6), std('#111514', { roughness: .9 }))
      hole.rotation.x = Math.PI / 2
      hole.position.set(-.39 + i * .025, .64, .207)
      g.add(hole)
    }
  })

  rig('lens', [0, .62, .28], g => {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.15, .16, .2, 32), bezel)
    barrel.rotation.x = Math.PI / 2
    barrel.position.set(0, .64, .27)
    g.add(barrel)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.155, .015, 10, 36), chrome)
    ring.position.set(0, .64, .37)
    g.add(ring)
    const glassDisc = new THREE.Mesh(new THREE.CircleGeometry(.11, 28), glass)
    glassDisc.position.set(0, .64, .375)
    g.add(glassDisc)
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .02, 24), std('#161a19', { roughness: .3, metalness: .4 }))
    inner.rotation.x = Math.PI / 2
    inner.position.set(0, .64, .365)
    g.add(inner)
    lensRing = ring as unknown as THREE.Mesh
  })

  rig('sensor', [0, .35, .06], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(.62, .02, .24), green)
    board.position.set(0, .6, .02)
    board.castShadow = true
    g.add(board)
    const sensor = new THREE.Mesh(new THREE.BoxGeometry(.17, .03, .15), std('#252a28', { roughness: .5 }))
    sensor.position.set(0, .62, .02)
    g.add(sensor)
    const windowMesh = new THREE.Mesh(new THREE.PlaneGeometry(.1, .08), glass)
    windowMesh.rotation.x = -Math.PI / 2
    windowMesh.position.set(0, .637, .02)
    g.add(windowMesh)
    const chip = new THREE.Mesh(new THREE.BoxGeometry(.1, .025, .1), std('#1d211f', { roughness: .6 }))
    chip.position.set(.22, .62, .04)
    g.add(chip)
  })

  const flashSprite = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({
    map: canvasTexture(128, 128, (ctx, w, h) => {
      const gradient = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2)
      gradient.addColorStop(0, 'rgba(255,255,255,.95)')
      gradient.addColorStop(.4, 'rgba(255,255,255,.35)')
      gradient.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, w, h)
    }),
    transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
  }))
  flashSprite.position.set(0, .64, .55)
  root.add(flashSprite)
  flash = flashSprite as unknown as THREE.Mesh

  const sync = makeSync(rigs, (state, dt, clock) => {
    const run = testing(state.phase)
    if (led) {
      const material = led.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = run ? 1.4 + Math.sin(clock * 5) * .8 : .5
    }
    if (lensRing) lensRing.rotation.z = run ? clock * 1.6 : 0
    if (flash) {
      const material = flash.material as THREE.MeshBasicMaterial
      const pulse = run ? Math.max(0, Math.sin(clock * 1.2)) ** 6 : 0
      material.opacity = pulse * .8
    }
    void dt
  })

  return { root, camera: new THREE.Vector3(1.9, 1.75, 2.7), target: new THREE.Vector3(0, .55, 0), rigs, picks, sync }
}

function buildMic(variant: string): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const bodyMat = std('#3c4140', { roughness: .38, metalness: .45 })
  const darkMat = std('#242827', { roughness: .55, metalness: .2 })
  const chrome = std('#aeb4b1', { metalness: .85, roughness: .2 })
  const grilleMat = std('#8b918d', { metalness: .7, roughness: .35 })
  const green = std('#2f6b52', { roughness: .55, map: pcbTexture() })
  let led: THREE.Mesh | null = null
  let bars: THREE.Mesh[] = []

  const base = new THREE.Mesh(new THREE.CylinderGeometry(.24, .27, .05, 28), darkMat)
  base.position.y = .025
  base.receiveShadow = true
  root.add(base)

  rig('grille', [0, .8, 0], g => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(.2, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#9aa09b', metalness: .65, roughness: .35, wireframe: true }))
    mesh.position.y = 1.08
    mesh.castShadow = true
    g.add(mesh)
    for (let i = 0; i < 5; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.2 * Math.cos(i * .12), .009, 8, 32), grilleMat)
      ring.rotation.x = Math.PI / 2
      ring.position.y = 1.08 + Math.sin(i / 4 * Math.PI / 2) * .19
      g.add(ring)
    }
    const top = new THREE.Mesh(new THREE.SphereGeometry(.075, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), grilleMat)
    top.position.y = 1.27
    g.add(top)
    const band = new THREE.Mesh(new THREE.CylinderGeometry(.205, .205, .03, 28), chrome)
    band.position.y = 1.01
    g.add(band)
  })

  rig('shell', [-.6, .05, -.12], g => {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(.2, .17, .82, 28), bodyMat)
    body.position.y = .62
    body.castShadow = true
    g.add(body)
    for (const y of [.35, .62, .9]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.195, .012, 8, 28), chrome)
      ring.rotation.x = Math.PI / 2
      ring.position.y = y
      g.add(ring)
    }
    const switchPlate = new THREE.Mesh(new THREE.BoxGeometry(.09, .035, .05), std('#b6bcb8', { metalness: .7, roughness: .3 }))
    switchPlate.position.set(.17, .72, .06)
    g.add(switchPlate)
    led = new THREE.Mesh(new THREE.SphereGeometry(.016, 10, 8), std('#d7683f', { emissive: '#d86231', emissiveIntensity: .5 }))
    led.position.set(.17, .69, .11)
    g.add(led)
  })

  rig('capsule', [0, .5, .3], g => {
    const capsule = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, .22, 24), darkMat)
    capsule.position.y = .72
    g.add(capsule)
    if (variant === 'dynamic') {
      const magnet = new THREE.Mesh(new THREE.TorusGeometry(.095, .035, 12, 24), std('#5a5f5b', { metalness: .6, roughness: .4 }))
      magnet.rotation.x = Math.PI / 2
      magnet.position.y = .68
      g.add(magnet)
      for (let i = 0; i < 3; i++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(.09, .008, 8, 24), std('#b5854f', { metalness: .8, roughness: .3 }))
        coil.rotation.x = Math.PI / 2
        coil.position.y = .63 + i * .028
        g.add(coil)
      }
      const diaphragm = new THREE.Mesh(new THREE.CircleGeometry(.1, 24), std('#d8d3c4', { roughness: .5 }))
      diaphragm.rotation.x = -Math.PI / 2
      diaphragm.position.y = .79
      g.add(diaphragm)
    } else {
      for (const y of [.68, .75]) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(.105, .105, .008, 24), std('#c9b98a', { metalness: .75, roughness: .25 }))
        plate.position.y = y
        g.add(plate)
      }
      const spacer = new THREE.Mesh(new THREE.TorusGeometry(.09, .01, 8, 24), chrome)
      spacer.rotation.x = Math.PI / 2
      spacer.position.y = .715
      g.add(spacer)
    }
  })

  rig('pcb', [.55, .4, 0], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(.16, .012, .32), green)
    board.position.y = .52
    g.add(board)
    const chip = new THREE.Mesh(new THREE.BoxGeometry(.08, .02, .08), std('#1f231f', { roughness: .6 }))
    chip.position.set(0, .54, .06)
    g.add(chip)
    const trimmer = new THREE.Mesh(new THREE.CylinderGeometry(.026, .026, .02, 12), std('#8e9188', { metalness: .5, roughness: .4 }))
    trimmer.position.set(.04, .54, -.09)
    g.add(trimmer)
  })

  rig('connector', [0, .02, .62], g => {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .16, 20), chrome)
    housing.position.y = .12
    g.add(housing)
    for (let i = 0; i < 3; i++) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .035, 8), std('#c9ab6d', { metalness: .85, roughness: .25 }))
      const angle = i / 3 * Math.PI * 2
      pin.position.set(Math.cos(angle) * .045, .035, Math.sin(angle) * .045)
      g.add(pin)
    }
  })

  // Sound level bars appear only during the functional test.
  const meter = new THREE.Group()
  for (let i = 0; i < 7; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(.035, .18, .035), std('#df9a5b', { emissive: '#d86231', emissiveIntensity: .5 }))
    bar.position.set(-.45 + i * .08, .55, .55)
    meter.add(bar)
    bars.push(bar)
  }
  meter.visible = false
  root.add(meter)

  const sync = makeSync(rigs, (state, dt, clock) => {
    const run = testing(state.phase)
    meter.visible = run
    bars.forEach((bar, index) => {
      const scale = run ? .35 + Math.abs(Math.sin(clock * 3.2 + index * .7)) * 1.8 : .25
      bar.scale.y = scale
      bar.position.y = .1 + .09 * scale
    })
    if (led) {
      const material = led.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = run ? 1.2 + Math.sin(clock * 4) * .8 : .5
    }
    void dt
  })

  return { root, camera: new THREE.Vector3(1.9, 1.8, 2.5), target: new THREE.Vector3(0, .72, 0), rigs, picks, sync }
}

function buildHdd(): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const cast = std('#7d837f', { metalness: .55, roughness: .45 })
  const castDark = std('#636966', { metalness: .5, roughness: .5 })
  const chrome = std('#c2c7c3', { metalness: .92, roughness: .16 })
  const platterMat = std('#c3c9c3', { metalness: .95, roughness: .12, map: platterTexture() })
  const green = std('#2f6b52', { roughness: .55, map: pcbTexture() })
  const rubber = std('#2a2e2a', { roughness: .9 })
  let platters: THREE.Group | null = null
  let actuator: THREE.Group | null = null
  let pcbLed: THREE.Mesh | null = null

  const chassis = rounded(1.98, .28, 1.34, .07, castDark)
  chassis.position.y = .19
  chassis.receiveShadow = true
  root.add(chassis)
  for (const [x, z] of [[-.88, -.58], [.88, -.58], [-.88, .58], [.88, .58]] as const) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(.07, .075, .04, 16), rubber)
    foot.position.set(x, .025, z)
    root.add(foot)
  }

  rig('lid', [0, 1.25, 0], g => {
    const lid = rounded(1.98, .065, 1.34, .06, cast)
    lid.position.y = .345
    lid.castShadow = lid.receiveShadow = true
    g.add(lid)
    for (const [x, z] of [[-.82, -.52], [.82, -.52], [-.82, .52], [.82, .52], [0, .58]] as const) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .02, 12), std('#4a4f4b', { metalness: .5, roughness: .4 }))
      screw.position.set(x, .39, z)
      g.add(screw)
    }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.95, .45), new THREE.MeshStandardMaterial({ map: labelTexture('#c8a15f'), roughness: .85 }))
    label.rotation.x = -Math.PI / 2
    label.position.set(-.15, .391, .05)
    g.add(label)
    const warning = new THREE.Mesh(new THREE.ConeGeometry(.07, .12, 3), std('#c4823f', { emissive: '#b06a2a', emissiveIntensity: .25 }))
    warning.rotation.z = Math.PI
    warning.position.set(.66, .392, .35)
    g.add(warning)
  })

  rig('platters', [0, .85, 0], g => {
    const disc = new THREE.Group()
    const plate1 = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .022, 56), platterMat)
    plate1.position.y = .032
    disc.add(plate1)
    const plate2 = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .022, 56), platterMat)
    plate2.position.y = .075
    disc.add(plate2)
    const spacer = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .05, 24), castDark)
    spacer.position.y = .055
    disc.add(spacer)
    disc.position.set(-.15, .19, -.05)
    g.add(disc)
    platters = disc
  })

  rig('actuator', [0, .65, -.35], g => {
    const arm = new THREE.Group()
    const pivot = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .1, 24), castDark)
    pivot.position.y = .03
    arm.add(pivot)
    const beam = new THREE.Mesh(new THREE.BoxGeometry(.82, .032, .1), chrome)
    beam.position.set(-.34, .07, .04)
    arm.add(beam)
    const head = new THREE.Mesh(new THREE.BoxGeometry(.09, .05, .08), std('#3c4240', { metalness: .4, roughness: .4 }))
    head.position.set(-.78, .06, .06)
    arm.add(head)
    const headTip = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .012, 10), std('#d8d3c4', { metalness: .7, roughness: .2 }))
    headTip.position.set(-.78, .03, .06)
    arm.add(headTip)
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .05, 16), std('#b5854f', { metalness: .75, roughness: .3 }))
    coil.position.set(-.53, .09, .02)
    arm.add(coil)
    const magnet = new THREE.Mesh(new THREE.BoxGeometry(.26, .08, .2), std('#4b504c', { metalness: .6, roughness: .35 }))
    magnet.position.set(.18, .05, .34)
    arm.add(magnet)
    arm.position.set(.66, .25, .32)
    arm.rotation.y = -.35
    g.add(arm)
    actuator = arm
  })

  rig('spindle', [0, .35, 0], g => {
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(.2, .22, .12, 28), cast)
    motor.position.set(-.15, .19, -.05)
    g.add(motor)
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .09, 20), chrome)
    hub.position.set(-.15, .26, -.05)
    g.add(hub)
    for (let i = 0; i < 3; i++) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .012, 8), std('#4d524e', { metalness: .5, roughness: .4 }))
      const angle = i / 3 * Math.PI * 2
      screw.position.set(-.15 + Math.cos(angle) * .065, .31, -.05 + Math.sin(angle) * .065)
      g.add(screw)
    }
  })

  rig('pcb', [0, .12, .6], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, .025, 1.05), green)
    board.position.y = .027
    board.rotation.x = 0
    g.add(board)
    for (const [x, z, w, d] of [[-.35, .1, .26, .26], [.15, -.18, .2, .18], [.48, .16, .16, .16]] as const) {
      const chip = new THREE.Mesh(new THREE.BoxGeometry(w, .04, d), std('#1f231f', { roughness: .6 }))
      chip.position.set(x, .05, z)
      g.add(chip)
    }
    const sata = new THREE.Mesh(new THREE.BoxGeometry(.36, .09, .12), std('#2c302c', { roughness: .6 }))
    sata.position.set(.6, .06, -.58)
    g.add(sata)
    for (let i = 0; i < 7; i++) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(.012, .02, .05), std('#c9ab6d', { metalness: .8, roughness: .3 }))
      pin.position.set(.45 + i * .022, .08, -.58)
      g.add(pin)
    }
    pcbLed = new THREE.Mesh(new THREE.SphereGeometry(.018, 10, 8), std('#7fb98a', { emissive: '#79c48e', emissiveIntensity: .5 }))
    pcbLed.position.set(-.62, .07, .3)
    g.add(pcbLed)
  })

  const sync = makeSync(rigs, (state, dt, clock) => {
    const run = testing(state.phase)
    if (platters) platters.rotation.y = run ? clock * 9 : 0
    if (actuator) actuator.rotation.y = -.35 + (run ? Math.sin(clock * 2.2) * .16 : 0)
    if (pcbLed) {
      const material = pcbLed.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = run ? 1.4 + Math.sin(clock * 6) * .9 : .5
    }
    void dt
  })

  return { root, camera: new THREE.Vector3(2.4, 2.15, 2.75), target: new THREE.Vector3(0, .25, 0), rigs, picks, sync }
}

function buildSsd(): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const shellMat = std('#5b615e', { metalness: .55, roughness: .42 })
  const dark = std('#2b302c', { roughness: .6 })
  const green = std('#2f6b52', { roughness: .55, map: pcbTexture() })
  const chipMat = std('#20241f', { roughness: .55 })
  const gold = std('#c9a45c', { metalness: .85, roughness: .3 })
  let leds: THREE.Mesh[] = []

  const base = rounded(1.08, .07, .74, .03, shellMat)
  base.position.y = .035
  base.receiveShadow = true
  root.add(base)
  const foot = new THREE.Mesh(new THREE.BoxGeometry(.9, .016, .6), dark)
  foot.position.y = .078
  root.add(foot)

  rig('lid', [0, .95, 0], g => {
    const lid = rounded(1.1, .045, .75, .03, shellMat)
    lid.position.y = .215
    lid.castShadow = lid.receiveShadow = true
    g.add(lid)
    // A closed clamshell: the side walls lift away with the lid.
    for (const side of [-1, 1]) {
      const wallX = new THREE.Mesh(new THREE.BoxGeometry(.03, .12, .75), shellMat)
      wallX.position.set(side * .535, .155, 0)
      g.add(wallX)
      const wallZ = new THREE.Mesh(new THREE.BoxGeometry(1.1, .12, .03), shellMat)
      wallZ.position.set(0, .155, side * .36)
      g.add(wallZ)
    }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.62, .34), new THREE.MeshStandardMaterial({ map: labelTexture('#8fac93'), roughness: .85 }))
    label.rotation.x = -Math.PI / 2
    label.position.set(-.08, .24, 0)
    g.add(label)
    for (const [x, z] of [[-.46, -.3], [.46, -.3], [-.46, .3], [.46, .3]] as const) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(.026, .026, .012, 10), std('#41463f', { metalness: .5, roughness: .4 }))
      screw.position.set(x, .24, z)
      g.add(screw)
    }
  })

  rig('pcb', [0, .35, 0], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(.98, .022, .64), green)
    board.position.y = .1
    board.castShadow = true
    g.add(board)
    const mount = new THREE.Mesh(new THREE.BoxGeometry(.9, .012, .56), std('#276048', { roughness: .6 }))
    mount.position.y = .112
    g.add(mount)
  })

  rig('nand', [0, .62, .4], g => {
    for (const [x, z] of [[-.3, -.16], [-.3, .16], [.02, -.16], [.02, .16]] as const) {
      const chip = new THREE.Mesh(new THREE.BoxGeometry(.24, .05, .22), chipMat)
      chip.position.set(x, .14, z)
      chip.castShadow = true
      g.add(chip)
      const notch = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .052, 8), std('#3a3f3a', { roughness: .7 }))
      notch.position.set(x - .1, .14, z - .09)
      g.add(notch)
    }
  })

  rig('controller', [0, .62, -.4], g => {
    const chip = new THREE.Mesh(new THREE.BoxGeometry(.26, .055, .26), chipMat)
    chip.position.set(.3, .14, 0)
    chip.castShadow = true
    g.add(chip)
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .056, 10), std('#4a504a', { roughness: .5 }))
    dot.position.set(.3, .14, -.1)
    g.add(dot)
    const led = new THREE.Mesh(new THREE.BoxGeometry(.02, .012, .02), std('#8fd0a0', { emissive: '#7acf93', emissiveIntensity: .6 }))
    led.position.set(.44, .17, .1)
    g.add(led)
    leds.push(led)
  })

  rig('connector', [-.8, .16, 0], g => {
    const block = new THREE.Mesh(new THREE.BoxGeometry(.16, .12, .42), dark)
    block.position.set(-.52, .11, 0)
    g.add(block)
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(.1, .02, .24), gold)
    tongue.position.set(-.6, .11, .04)
    g.add(tongue)
    const power = new THREE.Mesh(new THREE.BoxGeometry(.1, .02, .14), gold)
    power.position.set(-.6, .11, -.2)
    g.add(power)
  })

  // Activity LEDs on the NAND chips flicker during the speed test.
  const activity = new THREE.Group()
  for (let i = 0; i < 4; i++) {
    const led = new THREE.Mesh(new THREE.BoxGeometry(.018, .012, .018), std('#9cd8ac', { emissive: '#7acf93', emissiveIntensity: 0 }))
    led.position.set(-.36 + i * .1, .245, -.28)
    activity.add(led)
    leds.push(led)
  }
  activity.visible = false
  root.add(activity)

  const sync = makeSync(rigs, (state, dt, clock) => {
    const run = testing(state.phase)
    activity.visible = run
    leds.forEach((led, index) => {
      const material = led.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = run ? 1.5 * (Math.sin(clock * 9 + index * 1.7) > .1 ? 1 : .05) : .5
    })
    void dt
  })

  return { root, camera: new THREE.Vector3(1.95, 1.7, 2.4), target: new THREE.Vector3(0, .15, 0), rigs, picks, sync }
}

export function buildDevice(device: DeviceId, variant: string): DeviceModel {
  switch (device) {
    case 'keyboard': return buildKeyboard(variant)
    case 'webcam': return buildWebcam()
    case 'mic': return buildMic(variant)
    case 'hdd': return buildHdd()
    case 'ssd': return buildSsd()
    default: return buildMouse(variant)
  }
}

export function buildBench() {
  const group = new THREE.Group()

  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(12, .4, 8),
    new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: .76, metalness: .02 })
  )
  desk.position.set(0, -.2, 0)
  desk.receiveShadow = desk.castShadow = true
  group.add(desk)
  const edge = new THREE.Mesh(new THREE.BoxGeometry(12.1, .06, 8.1), std('#8f7a60', { roughness: .8 }))
  edge.position.y = -.42
  edge.receiveShadow = true
  group.add(edge)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), std('#c9c4b8', { roughness: .98 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -.47
  floor.receiveShadow = true
  group.add(floor)

  const mat = rounded(6.6, .05, 4.4, .22, std('#6d746c', { roughness: .86, map: matTexture() }))
  mat.position.y = .005
  mat.receiveShadow = true
  group.add(mat)

  const board = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 3.4, .06),
    new THREE.MeshStandardMaterial({ map: pegboardTexture(), roughness: .92, metalness: 0 })
  )
  board.position.set(0, 1.8, -3.7)
  board.receiveShadow = true
  group.add(board)
  const trim = std('#8a7a63', { roughness: .8 })
  group.add(new THREE.Mesh(new THREE.BoxGeometry(8.58, .09, .1), trim).translateY(3.53).translateZ(-3.7))
  group.add(new THREE.Mesh(new THREE.BoxGeometry(8.58, .09, .1), trim).translateY(.08).translateZ(-3.7))

  const steel = std('#7b807a', { metalness: .7, roughness: .32 })
  for (let i = 0; i < 5; i++) {
    const driver = new THREE.Group()
    driver.add(new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .26, 10), steel).translateY(.13))
    const handle = rounded(.055, .2, .055, .02, std(['#c25a32', '#3f6f74', '#b8a04f'][i % 3] as string))
    handle.position.y = .38
    driver.add(handle)
    driver.position.set(-3.1 + i * .34, 2.25, -3.62)
    group.add(driver)
  }
  const tray = rounded(1.1, .06, .6, .04, std('#3f4440', { roughness: .7 }))
  tray.position.set(-3.8, .07, -1.6)
  group.add(tray)
  for (let i = 0; i < 9; i++) {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .02, 10), std('#a9ada7', { metalness: .7, roughness: .3 }))
    screw.position.set(-4.18 + (i % 3) * .12, .11, -1.75 + Math.floor(i / 3) * .12)
    group.add(screw)
  }
  const partsBox = rounded(.7, .28, .5, .03, std('#c7b8a0', { roughness: .85 }))
  partsBox.position.set(3.9, .14, -1.6)
  group.add(partsBox)
  const boxLid = rounded(.74, .04, .54, .02, std('#b6a58c', { roughness: .85 }))
  boxLid.position.set(3.9, .3, -1.6)
  group.add(boxLid)

  const shadow = contactShadow(6.8, 4.8, .4)
  shadow.position.y = .031
  group.add(shadow)
  return group
}
