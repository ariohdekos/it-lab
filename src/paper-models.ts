import * as THREE from 'three'
import { rounded, std, canvasTexture } from './printer-parts'
import type { PaperKind, PaperState } from './paper-state'
import { PAPER_DEVICES } from './paper-state'

export function buildPaperMachine(kind: PaperKind) {
  const root = new THREE.Group(), carriage = new THREE.Group(), cutter = new THREE.Group()
  const wide = kind === 'plotter', dot = kind === 'matrix', laser = kind === 'laser'
  const half = wide ? 3.1 : 1.85, deck = wide ? 2.6 : laser ? 1.35 : .64
  const shell = std(dot ? '#c4bc9f' : '#d5d6ce', { roughness: .45 })
  const dark = std('#303b3d', { roughness: .46 }), black = std('#192124', { roughness: .65 })
  const steel = std('#929f9e', { metalness: .8, roughness: .25 }), accent = std('#b54a29')
  const rubber = std('#3c4040', { roughness: .9 }), white = std('#faf8ed', { side: THREE.DoubleSide })
  const parts = Array.from({ length: 4 }, () => new THREE.Group())
  parts.forEach((p, i) => { p.name = PAPER_DEVICES[kind].parts[i]; root.add(p) })
  const rollers: THREE.Mesh[] = []
  const add = (g: THREE.Object3D, size: number[], p: number[], mat: THREE.Material, bevel = .025) => {
    const m = rounded(size[0], size[1], size[2], bevel, mat)
    m.position.set(p[0], p[1], p[2]); m.castShadow = m.receiveShadow = true; g.add(m); return m
  }
  const shaft = (g: THREE.Object3D, x: number, y: number, z: number, length: number, r: number, mat = steel) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, length, 32), mat)
    m.rotation.z = Math.PI / 2; m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m
  }
  const label = (g: THREE.Object3D, text: string, x: number, y: number, z: number, w: number, h: number, bg = '#273738', fg = '#d9e9dd') => {
    const texture = canvasTexture(512, 128, c => {
      c.fillStyle = bg; c.fillRect(0, 0, 512, 128); c.fillStyle = fg; c.font = 'bold 38px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 256, 64)
    })
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std('#ffffff', { map: texture }))
    m.position.set(x, y, z); g.add(m); return m
  }
  // A permanent open service view exposes the paper path; actual machines must stay closed while running.
  if (wide) for (const z of [-.96, .96]) add(root, [half * 2, .22, .13], [0, deck - .34, z], dark)
  else add(root, [half * 2, .22, laser ? 1.4 : 2.05], [0, deck - .34, laser ? .3 : 0], dark, .09)
  for (const x of [-half + .2, half - .2]) {
    add(root, [.4, wide ? .8 : laser ? 1.12 : .74, 2.04], [x, deck + (laser ? -.04 : .03), 0], shell, .09)
    for (let i = 0; i < 8; i++) add(root, [.22, .023, .34], [x, deck - .2 + i * .055, .89], dark, .008)
    for (const z of [-.81, .81]) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .012, 12), steel)
      screw.position.set(x, deck + (laser ? .53 : .4), z); root.add(screw)
    }
  }
  add(root, [half * 2 - .5, .28, .19], [0, deck - .13, 1.02], shell)
  add(root, [half * 2 - .5, .17, .2], [0, deck + .36, -.99], shell)
  label(root, PAPER_DEVICES[kind].model, -half + .69, deck - .12, 1.122, .75, .15, '#d5d6ce', '#303b3d')
  const panel = add(root, [.59, .12, .38], [half - .45, deck + .44, .57], dark)
  panel.rotation.x = .2
  const screen = label(root, 'ГОТОВО', half - .45, deck + .48, .77, .45, .13)
  for (let i = 0; i < 3; i++) add(root, [.042, .028, .05], [half - .6 + i * .15, deck + .52, .65], i === 0 ? std('#67a995', { emissive: '#1c473b' }) : accent)
  const input = new THREE.Group(); root.add(input)
  const guides = new THREE.Group(); root.add(guides)
  const width = wide ? 4.95 : dot ? 2.82 : 2.45
  const paperY = deck + (dot ? .207 : 0)
  const support = (g: THREE.Object3D, w: number, a: number[], b: number[], thickness: number, material: THREE.Material) => {
    const dy = b[0] - a[0], dz = b[1] - a[1]
    const mesh = add(g, [w, thickness, Math.hypot(dy, dz)], [0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2], material, .002)
    mesh.rotation.x = -Math.atan2(dy, dz)
    return mesh
  }
  // The platen, tray and chassis form a continuous load-bearing paper bed.
  add(root, [width + .22, .09, 1.9], [0, paperY - .06, .05], dark)
  for (const x of [-half + .35, half - .35]) {
    add(root, [.18, .28, 1.95], [x, paperY - .2, 0], steel)
    add(root, [.22, .3, .42], [x, deck + .32, .57], shell)
  }
  const exitZ = wide ? 1 : .62, exitAngle = wide ? .65 : .12
  const trayLength = wide ? 2.85 : 2.75
  const receivingTray = support(root, width + .3, [paperY - .03 / Math.cos(exitAngle), exitZ], [paperY - .03 / Math.cos(exitAngle) - trayLength * Math.sin(exitAngle), exitZ + trayLength * Math.cos(exitAngle)], .06, dark)
  for (const x of [-width / 2 - .1, width / 2 + .1]) {
    const rim = support(root, .065, [paperY + .015, exitZ], [paperY + .015 - trayLength * Math.sin(exitAngle), exitZ + trayLength * Math.cos(exitAngle)], .12, steel)
    rim.position.x = x
  }
  let roll: THREE.Mesh | undefined
  if (wide) {
    for (const x of [-2.7, 2.7]) {
      add(root, [.24, 2.2, .32], [x, 1.25, -.15], dark)
      add(root, [.5, .16, 2.3], [x, .18, .1], dark, .06)
      add(root, [.4, .22, 2.05], [x, deck - .34, 0], steel)
      for (const z of [-.8, 1]) shaft(root, x, .09, z, .3, .09, black)
      add(parts[0], [.18, .18, 1.35], [x, 2.24, -1.15], steel)
      add(parts[0], [.18, .48, .2], [x, 2.4, -1.8], steel)
      const brace = support(root, .12, [.65, -.15], [1.2, 2.9], .12, steel)
      brace.position.x = x
    }
    add(root, [5.5, .17, .2], [0, .6, -.15], dark)
    shaft(parts[0], 0, 2.24, -1.8, 5.65, .08)
    roll = shaft(parts[0], 0, 2.24, -1.8, 4.95, .36, white)
    for (const x of [-2.51, 2.51]) shaft(parts[0], x, 2.24, -1.8, .08, .4, black)
    support(input, width, [paperY, -1.8], [paperY, -.82], .012, white)
    support(root, width + .18, [paperY - .06, -1.8], [paperY - .06, -.82], .08, dark)
    shaft(parts[3], 0, deck - .055, .9, 5.45, .025)
    parts[3].add(cutter); add(cutter, [.15, .16, .16], [0, deck + .01, .9], accent)
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(.067, .067, .014, 24), steel)
    blade.rotation.x = Math.PI / 2; blade.position.set(0, deck - .06, .99); cutter.add(blade)
  } else {
    for (const x of [-1.45, 1.45]) for (const z of [-.75, .75]) {
      add(root, [.3, .12, .24], [x, .08, z], rubber)
      add(root, [.24, deck - .45, .24], [x, .14 + (deck - .45) / 2, z], dark)
    }
    if (laser) {
      add(parts[0], [2.7, .09, 1.45], [0, .36, .45], dark)
      add(input, [width, .045, 1.38], [0, .42, .44], white, .005)
    } else {
      support(parts[0], width + .24, [paperY + .985, -1.7], [paperY - .09, -.825], .09, dark)
      support(input, width, [paperY + 1.075, -1.7], [paperY, -.825], .012, white)
      for (const x of [-1.4, 1.4]) {
        add(root, [.12, .55, .2], [x, deck + .12, -.9], steel)
      }
    }
    for (const x of [-1.31, 1.31]) add(guides, [.085, .19, .45], [x, laser ? .53 : deck + .3, laser ? .55 : -.87], accent)
    if (laser) {
      const path = new THREE.CatmullRomCurve3([new THREE.Vector3(0, .45, -.25), new THREE.Vector3(0, .62, -.95), new THREE.Vector3(0, 1.15, -1), new THREE.Vector3(0, paperY, -.825)])
      const positions: number[] = [], indices: number[] = []
      path.getPoints(24).forEach((p, i) => {
        positions.push(-width / 2, p.y, p.z, width / 2, p.y, p.z)
        if (i < 24) { const n = i * 2; indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2) }
      })
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setIndex(indices); geometry.computeVertexNormals()
      input.add(new THREE.Mesh(geometry, white))
      const backing = new THREE.Mesh(geometry, dark)
      backing.position.y = -.035; root.add(backing)
      for (const x of [-1.38, 1.38]) add(root, [.14, .8, .22], [x, .83, -.94], steel)
      add(parts[0], [3.22, .29, .16], [0, .35, 1.22], shell)
      add(parts[0], [.75, .08, .03], [0, .39, 1.31], dark)
      add(root, [3.3, .63, .15], [0, .79, 1.06], shell)
      // Open rear service lid makes the drum, developer and fuser visible without translucent body walls.
      const lid = add(root, [3.1, .095, 1.42], [0, 2.17, -1.13], shell, .06); lid.rotation.x = -1.15
    } else {
      add(root, [2.8, .08, 1.1], [0, .22, 1.25], dark)
    }
  }
  if (dot) {
    rollers.push(shaft(parts[1], 0, deck + .02, -.16, 3.1, .18, rubber))
    shaft(parts[1], 1.92, deck + .02, -.16, .23, .19, dark)
    for (const x of [-1.34, 1.34]) {
      add(parts[0], [.21, .1, .75], [x, deck + .035, -.45], black)
      for (let i = 0; i < 8; i++) {
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(.025, .028, .1, 8), steel)
        pin.position.set(x, paperY - .025, -.75 + i * .085); parts[0].add(pin)
      }
      add(parts[0], [.08, .025, .4], [x + Math.sign(x) * .1, paperY + .025, -.58], accent)
    }
    shaft(parts[2], 0, deck + .4, .28, 3.15, .045)
    parts[2].add(carriage)
    add(carriage, [.42, .3, .35], [0, deck + .51, .27], steel)
    add(carriage, [.22, .12, .38], [0, deck + .32, .01], black)
    for (let i = 0; i < 24; i++) add(carriage, [.011, .06, .011], [(i % 3 - 1) * .024, paperY + .035, -.19 + Math.floor(i / 3) * .013], steel, .001)
    for (const x of [-1.42, 1.42]) add(parts[3], [.24, .16, .37], [x, paperY + .12, .13], black)
    add(parts[3], [2.83, .008, .12], [0, paperY + .008, -.15], std('#4c314a'))
  } else if (laser) {
    const drum = shaft(parts[2], 0, deck + .23, -.15, 2.72, .225, std('#399b8a', { metalness: .6, roughness: .27 }))
    rollers.push(drum)
    add(parts[2], [2.82, .33, .32], [0, deck + .29, -.67], black)
    rollers.push(shaft(parts[2], 0, deck + .23, -.44, 2.7, .09, dark))
    add(parts[1], [2.65, .075, .09], [0, deck + .54, -.15], steel)
    for (let i = 0; i < 20; i++) add(parts[1], [.025, .012, .022], [-1.2 + i * .126, deck + .497, -.15], std('#98d1ed', { emissive: '#427ca2' }), .002)
    for (const z of [.56]) {
      rollers.push(shaft(parts[3], 0, deck + .11, z, 2.67, .105, std('#b76735', { metalness: .4, roughness: .4 })))
      rollers.push(shaft(parts[3], 0, deck - .095, z, 2.67, .095, rubber))
    }
    for (const x of [-1.44, 1.44]) add(parts[3], [.12, .42, .43], [x, deck + .01, .56], accent)
    label(parts[3], 'ГАРЯЧЕ', 0, deck + .29, .79, .63, .14, '#c27a32', '#24272b')
  } else {
    const mechanism = parts[wide ? 1 : 2]
    const rail = parts[1]
    for (const z of [-.19, .21]) shaft(rail, 0, deck + .23, z, half * 2 - .55, .04)
    add(rail, [half * 2 - .55, .045, .025], [0, deck + .38, -.29], black)
    mechanism.add(carriage)
    add(carriage, [.78, .19, .64], [0, deck + .31, .01], dark)
    for (const [i, color] of ['#199fae', '#be3269', '#e9b627', '#232d2f'].entries()) {
      add(carriage, [.16, .34, .34], [-.285 + i * .19, deck + .54, .01], std(color), .018)
      add(carriage, [.11, .025, .22], [-.285 + i * .19, deck + .723, .01], black, .01)
      add(carriage, [.1, .04, .06], [-.285 + i * .19, deck + .17, .08], steel, .005)
    }
    add(root, [half * 2 - .55, .12, .14], [0, deck + .25, -.69], dark)
  }
  const bearingBlocks: THREE.Mesh[] = []
  if (!laser) {
    const railY = deck + (dot ? .4 : .23)
    for (const z of dot ? [.28] : [-.19, .21]) {
      for (const x of [-.25, .25]) shaft(carriage, x, railY, z, .18, .072, accent)
      for (const x of [-half + .3, half - .3]) bearingBlocks.push(add(parts[1], [.18, .32, .18], [x, railY - .08, z], steel))
    }
    const beltY = deck + .4, beltZ = dot ? .46 : -.29
    for (const y of [beltY - .08, beltY + .08]) add(parts[1], [half * 2 - .62, .025, .055], [0, y, beltZ], black, .005)
    for (const x of [-half + .35, half - .35]) {
      const pulley = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .07, 24), accent)
      pulley.rotation.x = Math.PI / 2; pulley.position.set(x, beltY, beltZ); parts[1].add(pulley)
      add(parts[1], [.16, .28, .18], [x, beltY - .16, beltZ], steel)
    }
    add(carriage, [.16, .18, dot ? .25 : .35], [0, beltY, dot ? .37 : -.15], dark)
  } else {
    for (const x of [-1.43, 1.43]) {
      add(parts[2], [.16, .55, 1.02], [x, deck + .2, -.39], dark)
      add(parts[2], [.23, .12, 1.16], [x, deck - .04, -.35], steel)
      add(parts[1], [.12, .26, .15], [x, deck + .44, -.15], steel)
    }
    for (const [y, z, r] of [[deck + .23, -.15, .225], [deck + .23, -.44, .09], [deck + .11, .56, .105], [deck - .095, .56, .095]]) {
      shaft(parts[2], 0, y, z, 3.15, .035)
      for (const x of [-1.44, 1.44]) bearingBlocks.push(add(parts[2], [.12, r * 2 + .08, .16], [x, y, z], steel))
    }
    rollers.push(shaft(parts[2], 0, paperY - .08, -.15, 2.65, .074, rubber))
  }
  if (dot) {
    shaft(parts[0], 0, paperY - .11, -.55, 3.2, .045)
    for (const x of [-1.34, 1.34]) add(parts[0], [.24, .15, .8], [x, paperY - .11, -.45], dark)
  }
  const rollerGroup = parts[wide ? 2 : laser ? 0 : 3]
  const pinchShafts: THREE.Mesh[] = [], pinchRollers: THREE.Mesh[] = []
  for (const z of laser ? [-.76, .82] : [-.49, .48]) {
    rollers.push(shaft(rollerGroup, 0, paperY - .066, z, width + .36, .06, steel))
    pinchShafts.push(shaft(rollerGroup, 0, paperY + .055, z, half * 2 - .4, .025))
    for (const x of [-half + .3, half - .3]) bearingBlocks.push(add(rollerGroup, [.16, .3, .2], [x, paperY - .035, z], dark))
    for (let x = -width / 2 + .14; x < width / 2; x += .4) {
      const roller = shaft(rollerGroup, x, paperY + .055, z, .14, .055, rubber)
      pinchRollers.push(roller); rollers.push(roller)
    }
  }
  const outputTexture = canvasTexture(512, 724, (c, w, h) => {
    c.fillStyle = '#fffdf3'; c.fillRect(0, 0, w, h)
    c.fillStyle = '#27393b'; c.font = 'bold 28px Arial'; c.fillText(wide ? 'ПЛАН МАЙСТЕРНІ' : dot ? 'НАКЛАДНА № 024' : laser ? 'БЕЗПЕЧНА РОБОТА' : 'ІТ-ЛАБОРАТОРІЯ', 38, 60)
    if (wide) {
      c.strokeStyle = '#376b7a'; c.lineWidth = 4; c.strokeRect(44, 108, 422, 516)
      c.strokeRect(55, 120, 175, 230); c.strokeRect(255, 120, 200, 230); c.strokeRect(55, 390, 400, 220)
      for (let i = 0; i < 4; i++) { c.strokeRect(75 + i * 94, 420, 65, 100); c.strokeRect(75 + i * 94, 548, 65, 35) }
      c.lineWidth = 1; c.strokeRect(30, 95, 450, 545); c.font = '18px Arial'; c.fillText('МАСШТАБ 1:50', 50, 677)
    } else if (kind === 'inkjet') {
      for (let i = 0; i < 5; i++) { c.fillStyle = ['#35656c', '#65917b', '#d69446', '#bc5c42', '#d9c2a0'][i]; c.fillRect(38, 110 + i * 75, 436, 72) }
      c.fillStyle = '#ffffff'; c.font = 'bold 78px Arial'; c.fillText('ТВОРИ', 80, 304); c.fillStyle = '#27393b'; c.font = '22px Arial'; c.fillText('ДОСЛІДЖУЙ · ДРУКУЙ', 60, 600)
    } else {
      for (let i = 0; i < 14; i++) {
        const y = 115 + i * 34
        if (dot) { for (let x = 43; x < 460 - (i % 3) * 25; x += 6) for (let row = 0; row < 3; row++) if ((x + row + i) % 5 !== 0) c.fillRect(x, y + row * 4, 2, 2) }
        else { c.fillRect(43, y, 14, 14); c.fillRect(75, y + 2, 350 - (i % 4) * 35, 5); c.fillRect(75, y + 12, 240, 3) }
      }
      if (dot) for (let y = 16; y < h; y += 27) { c.fillStyle = '#8c8b7b'; for (const x of [12, 500]) { c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fill() } }
    }
  })
  const output = new THREE.Mesh(new THREE.PlaneGeometry(width, 1), std('#ffffff', { map: outputTexture, side: THREE.DoubleSide, roughness: .88 }))
  output.rotation.x = -Math.PI / 2; output.receiveShadow = true; root.add(output)
  const blank: THREE.Mesh = add(root, [width, .012, wide ? 1.85 : 1.45], [0, paperY - .006, wide ? .1 : -.1], white, .002)
  if (dot) {
    const sheet = new THREE.Shape()
    sheet.moveTo(-width / 2, -.725); sheet.lineTo(width / 2, -.725); sheet.lineTo(width / 2, .725); sheet.lineTo(-width / 2, .725); sheet.closePath()
    for (const x of [-1.34, 1.34]) for (let i = 0; i < 16; i++) {
      const hole = new THREE.Path(); hole.absarc(x, .65 - i * .085, .031, 0, Math.PI * 2, true); sheet.holes.push(hole)
    }
    blank.geometry.dispose(); blank.geometry = new THREE.ShapeGeometry(sheet)
    blank.rotation.x = -Math.PI / 2
  }
  const bounds = new THREE.Box3(new THREE.Vector3(-half - .25, 0, wide ? -2.3 : -1.95), new THREE.Vector3(half + .25, wide ? 3.5 : laser ? 2.95 : 2.2, 3.5))
  let lastPaperKey = ''
  const sync = (s: PaperState, progress: number, cutProgress: number) => {
    const preview = s.phase === 'intro' || s.phase === 'setup'
    bounds.max.z = 3.5
    input.visible = preview || s.prepared > 0
    blank.visible = preview || s.prepared > 0
    if (roll) roll.visible = preview || s.prepared > 0
    guides.position.x = s.prepared >= 2 ? 0 : .09
    const moving = s.phase === 'printing'
    carriage.position.x = moving && !laser ? Math.sin(progress * Math.PI * (s.quality + 2) * 15) * (half - .83) : -half + .83
    rollers.forEach(r => { r.rotation.x = progress * 42 })
    if (roll) roll.rotation.x = progress * 6
    cutter.position.x = -2.48 + cutProgress * 4.96
    const p = Math.max(.001, progress)
    const length = wide ? s.format === 1 ? 2.65 : 1.88 : 2.58
    output.visible = progress > 0
    output.scale.y = p * length
    output.rotation.x = -Math.PI / 2 + exitAngle
    output.position.set(0, paperY + .006 - p * length * Math.sin(exitAngle) / 2, exitZ + p * length * Math.cos(exitAngle) / 2)
    const key = `${s.quality}-${s.media}`
    if (key !== lastPaperKey) {
      output.material.roughness = s.kind === 'inkjet' && s.media === 1 ? .32 : .88
      output.material.color.set(s.quality === 0 ? '#c6c5bc' : '#ffffff'); lastPaperKey = key
    }
    outputTexture.repeat.y = p
    outputTexture.offset.y = 1 - p
    screen.material.color.set(moving ? '#b5eedc' : '#ffffff')
  }
  return { root, parts, bounds, sync, diagnostics: () => ({ mechanics: { bearingBlocks: bearingBlocks.length, pinchShaftError: Math.max(...pinchRollers.map(r => Math.min(...pinchShafts.map(s => Math.hypot(r.position.y - s.position.y, r.position.z - s.position.z))))), pinchPaperError: Math.max(...pinchRollers.map(r => Math.abs(r.position.y - .055 - paperY))), outputSupported: output.scale.y <= trayLength && Math.abs(output.rotation.x + Math.PI / 2 - receivingTray.rotation.x) < .0001 && output.position.y > receivingTray.position.y - (output.position.z - receivingTray.position.z) * Math.tan(exitAngle) + .03 / Math.cos(exitAngle), outputEntryError: Math.hypot(output.position.y + output.scale.y * Math.sin(exitAngle) / 2 - paperY - .006, output.position.z - output.scale.y * Math.cos(exitAngle) / 2 - exitZ) }, carriageX: carriage.position.x, cutterX: cutter.position.x, rollerAngle: rollers[0]?.rotation.x ?? 0, rollerAxes: [...rollers, ...(roll ? [roll] : [])].map(r => new THREE.Vector3(0, 1, 0).applyQuaternion(r.quaternion).toArray()), outputLength: output.scale.y, outputVisible: output.visible, components: parts.map(p => ({ name: p.name, meshes: p.children.length })) }) }
}
