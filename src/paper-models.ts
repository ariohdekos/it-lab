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
  let roll: THREE.Mesh | undefined
  if (wide) {
    for (const x of [-2.5, 2.5]) {
      add(root, [.17, 2.2, .27], [x, 1.25, -.15], dark)
      add(root, [.45, .14, 1.65], [x, .18, 0], dark, .06)
      for (const z of [-.6, .6]) shaft(root, x, .09, z, .2, .09, black)
      add(parts[0], [.14, .85, .18], [x, 1.97, .12], steel)
      add(root, [.09, .09, 1.65], [x, .96, .5], steel)
    }
    add(root, [5.1, .17, .15], [0, .6, -.15], dark)
    shaft(parts[0], 0, 1.62, .12, 5.35, .08)
    roll = shaft(parts[0], 0, 1.62, .12, 4.95, .36, white)
    for (const x of [-2.51, 2.51]) shaft(parts[0], x, 1.62, .12, .08, .4, black)
    const web = add(input, [width, .012, .99], [0, 2.29, -.265], white, .002); web.rotation.x = .678
    add(root, [5.05, .04, .85], [0, .89, .8], std('#625b4b', { roughness: 1 }), .03)
    shaft(parts[3], 0, deck - .055, .9, 5.45, .025)
    parts[3].add(cutter); add(cutter, [.15, .16, .16], [0, deck + .01, .9], accent)
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(.067, .067, .014, 24), steel)
    blade.rotation.x = Math.PI / 2; blade.position.set(0, deck - .06, .99); cutter.add(blade)
  } else {
    for (const x of [-1.45, 1.45]) for (const z of [-.75, .75]) add(root, [.3, .12, .24], [x, .08, z], rubber)
    const tray = add(parts[0], [2.7, .09, laser ? 1.45 : 1.5], [0, laser ? .36 : paperY + .54, laser ? .45 : -1.18], dark)
    if (!laser) tray.rotation.x = .92
    const supply = add(input, [width, .045, 1.38], [0, laser ? .42 : paperY + .59, laser ? .44 : -1.15], white, .005)
    if (!laser) supply.rotation.x = .92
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
    for (let i = 0; i < 18; i++) add(root, [.07, .065, .08], [-half + .4 + i * (half * 2 - .8) / 18, deck + .31, -.69], black, .007)
  }
  const rollerGroup = parts[wide ? 2 : laser ? 0 : 3]
  for (const z of [-.49, .48]) {
    shaft(rollerGroup, 0, paperY - .06, z, width + .36, .035)
    for (let x = -width / 2 + .14; x < width / 2; x += .4) rollers.push(shaft(rollerGroup, x, paperY + .055, z, .14, .055, rubber))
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
  const bounds = new THREE.Box3(new THREE.Vector3(-half - .25, 0, -1.95), new THREE.Vector3(half + .25, wide ? 3.5 : laser ? 2.95 : 2.2, 3.4))
  let lastPaperKey = ''
  const sync = (s: PaperState, progress: number, cutProgress: number) => {
    const preview = s.phase === 'intro' || s.phase === 'setup'
    bounds.max.z = preview || s.phase === 'load' ? 1.9 : 3.4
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
    output.position.set(0, paperY + .014, .62 + p * length / 2 + (s.phase === 'done' && wide ? .13 : 0))
    if (wide) { output.rotation.x = -Math.PI / 2 + .65; output.position.y -= p * length * Math.sin(.65) / 2; output.position.z = 1 + p * length * Math.cos(.65) / 2 + (s.phase === 'done' ? .13 : 0) }
    const key = `${s.quality}-${s.media}`
    if (key !== lastPaperKey) {
      output.material.roughness = s.kind === 'inkjet' && s.media === 1 ? .32 : .88
      output.material.color.set(s.quality === 0 ? '#c6c5bc' : '#ffffff'); lastPaperKey = key
    }
    outputTexture.repeat.y = p
    outputTexture.offset.y = 1 - p
    screen.material.color.set(moving ? '#b5eedc' : '#ffffff')
  }
  return { root, parts, bounds, sync, diagnostics: () => ({ carriageX: carriage.position.x, cutterX: cutter.position.x, rollerAngle: rollers[0]?.rotation.x ?? 0, rollerAxes: [...rollers, ...(roll ? [roll] : [])].map(r => new THREE.Vector3(0, 1, 0).applyQuaternion(r.quaternion).toArray()), outputLength: output.scale.y, outputVisible: output.visible, components: parts.map(p => ({ name: p.name, meshes: p.children.length })) }) }
}
