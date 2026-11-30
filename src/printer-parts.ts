import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const PALETTE = {
  metal: '#b8b5ad', steel: '#8f938f', dark: '#333733', graphite: '#3d413c',
  accent: '#d86231', wood: '#c7b497', brass: '#b98a55', rubber: '#262a26'
}

export const std = (color: string, options: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: .55, metalness: .05, ...options })

export const box = (w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

export const cylinder = (rTop: number, rBottom: number, h: number, material: THREE.Material, segments = 24) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments), material)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

export const rounded = (w: number, h: number, d: number, radius: number, material: THREE.Material) => {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, radius), material)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

export const canvasTexture = (
  width: number, height: number,
  draw: (context: CanvasRenderingContext2D, width: number, height: number) => void,
  repeat?: [number, number]
) => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (context) draw(context, width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  if (repeat) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(repeat[0], repeat[1])
  }
  return texture
}

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

export const woodTexture = () => canvasTexture(512, 512, (ctx, w, h) => {
  const random = seeded(7)
  ctx.fillStyle = '#b89c72'
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 210; i++) {
    const y = random() * h
    const dark = random() > .45
    ctx.strokeStyle = dark ? `rgba(110,83,54,${.06 + random() * .12})` : `rgba(232,212,176,${.05 + random() * .09})`
    ctx.lineWidth = .6 + random() * 2.2
    ctx.beginPath()
    ctx.moveTo(0, y)
    for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin((x / w) * 6 + i) * (2 + random() * 4))
    ctx.stroke()
  }
  for (let k = 0; k < 3; k++) {
    const x = random() * w, y = random() * h
    for (let r = 4; r < 26; r += 5) {
      ctx.strokeStyle = 'rgba(104,79,52,.16)'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.ellipse(x, y, r * 2.2, r, .3, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
}, [2, 2])

export const pegboardTexture = () => canvasTexture(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#d9d0bd'
  ctx.fillRect(0, 0, w, h)
  for (let y = 16; y < h; y += 32) {
    for (let x = 16; x < w; x += 32) {
      ctx.fillStyle = 'rgba(122,111,92,.34)'
      ctx.beginPath()
      ctx.arc(x, y, 4, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,250,238,.5)'
      ctx.beginPath()
      ctx.arc(x - .8, y - 1, 2.4, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}, [4, 3])

export const peiTexture = () => canvasTexture(256, 256, (ctx, w, h) => {
  const random = seeded(11)
  ctx.fillStyle = '#2b2f2b'
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 2600; i++) {
    const light = random() > .5
    ctx.fillStyle = light ? `rgba(196,200,188,${.05 + random() * .16})` : `rgba(8,10,8,${.1 + random() * .2})`
    const size = .5 + random() * 1.8
    ctx.fillRect(random() * w, random() * h, size, size)
  }
})

export const threadTexture = () => canvasTexture(64, 256, (ctx, w, h) => {
  ctx.fillStyle = '#a7aaa3'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(70,74,70,.5)'
  ctx.lineWidth = 3
  for (let y = -w; y < h + w; y += 14) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y + w)
    ctx.stroke()
  }
}, [1, 12])

export const powderTexture = (tint: string) => canvasTexture(256, 256, (ctx, w, h) => {
  const random = seeded(23)
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 6200; i++) {
    const light = random() > .46
    ctx.fillStyle = light ? `rgba(255,255,255,${.04 + random() * .13})` : `rgba(38,35,30,${.04 + random() * .13})`
    const size = .6 + random() * 1.7
    ctx.fillRect(random() * w, random() * h, size, size)
  }
}, [3, 3])

export const glassStreaks = () => canvasTexture(256, 512, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h)
  const band = (x: number, width: number, alpha: number) => {
    const gradient = ctx.createLinearGradient(x - width, 0, x + width, h)
    gradient.addColorStop(0, 'rgba(255,255,255,0)')
    gradient.addColorStop(.45, `rgba(255,255,255,${alpha})`)
    gradient.addColorStop(.55, `rgba(255,255,255,${alpha * .55})`)
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
  }
  band(58, 74, .16)
  band(148, 36, .1)
  band(214, 20, .07)
  const tint = ctx.createLinearGradient(0, 0, w, h)
  tint.addColorStop(0, 'rgba(214,232,226,.04)')
  tint.addColorStop(1, 'rgba(104,126,120,.07)')
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, w, h)
})

export const glassStreakMaterial = (opacity: number) =>
  new THREE.MeshBasicMaterial({ map: glassStreaks(), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide })

const glowTexture = () => canvasTexture(128, 128, (ctx, w, h) => {
  const gradient = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(.32, 'rgba(255,255,255,.55)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, h)
})

export const glowSprite = (color: string, size: number, opacity = .8) => {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false })
  )
  mesh.renderOrder = 3
  return mesh
}

export const plateLabel = (text: string) => {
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

export function hudPainter(model: string, accent = '#d86231') {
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
  const draw = (phase: string, progress: number, line: string) => {
    if (!context) return
    const backdrop = context.createLinearGradient(0, 0, 0, 216)
    backdrop.addColorStop(0, '#101613')
    backdrop.addColorStop(1, '#1b221c')
    context.fillStyle = backdrop
    context.fillRect(0, 0, 384, 216)
    context.fillStyle = accent
    context.fillRect(0, 0, 384, 4)
    context.fillStyle = '#f2e7d4'
    context.font = '600 22px "Arial", sans-serif'
    context.fillText(model, 22, 40)
    context.fillStyle = '#93a08f'
    context.font = '600 11px "Arial", sans-serif'
    context.textAlign = 'right'
    context.fillText(status[phase] ?? 'ГОТОВО', 362, 38)
    context.textAlign = 'left'
    context.fillStyle = '#f6ecd9'
    context.font = '700 30px "Arial", sans-serif'
    context.fillText(line, 22, 112)
    context.fillStyle = '#2b332c'
    context.fillRect(22, 160, 340, 12)
    context.fillStyle = accent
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

const radialTexture = () => canvasTexture(256, 256, (ctx, w, h) => {
  const gradient = ctx.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w / 2)
  gradient.addColorStop(0, 'rgba(28,26,22,.72)')
  gradient.addColorStop(.58, 'rgba(28,26,22,.34)')
  gradient.addColorStop(1, 'rgba(28,26,22,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, h)
})

export const contactShadow = (w: number, d: number, opacity = .55) => {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: radialTexture(), transparent: true, opacity, depthWrite: false })
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.renderOrder = 1
  return mesh
}

export function buildSpool(radius: number, width: number, color: string) {
  const group = new THREE.Group()
  const flangeMat = std('#4a4038', { roughness: .7, metalness: .15 })
  const bodyMat = std(color, { roughness: .62, metalness: .02 })
  for (const z of [-width / 2, width / 2]) {
    const flange = cylinder(radius, radius, .028, flangeMat, 40)
    flange.rotation.x = Math.PI / 2
    flange.position.z = z
    group.add(flange)
  }
  const hub = cylinder(.09, .09, width + .06, flangeMat, 20)
  hub.rotation.x = Math.PI / 2
  group.add(hub)
  const wound = cylinder(radius * .93, radius * .93, width - .03, bodyMat, 40)
  wound.rotation.x = Math.PI / 2
  wound.castShadow = true
  group.add(wound)
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(radius * .945, .012, 8, 44), bodyMat)
    rib.position.z = -width / 2 + .05 + i * (width - .1) / 2
    group.add(rib)
  }
  const lip = new THREE.Mesh(new THREE.TorusGeometry(radius - .01, .02, 8, 44), std('#6a5545', { roughness: .6 }))
  lip.position.z = width / 2 + .014
  group.add(lip)
  return { group, bodyMat }
}

export function buildWorkshop() {
  const group = new THREE.Group()

  const board = box(5.3, 3.1, .05, std('#d3c7b0', { map: pegboardTexture(), roughness: .92, metalness: 0 }), 1.55, 1.62, -2.4)
  group.add(board)
  const trimMat = std('#8a7a63', { roughness: .8 })
  group.add(box(5.42, .07, .09, trimMat, 1.55, 3.19, -2.4))
  group.add(box(5.42, .07, .09, trimMat, 1.55, .08, -2.4))
  group.add(box(.07, 3.1, .09, trimMat, -1.12, 1.62, -2.4))
  group.add(box(.07, 3.1, .09, trimMat, 4.22, 1.62, -2.4))

  const steel = std('#7b807a', { metalness: .7, roughness: .32 })
  const darkSteel = std('#4b504a', { metalness: .55, roughness: .4 })
  const orange = std('#c25a32', { roughness: .55, metalness: .05 })
  const paperMat = std('#f1e7d4', { roughness: .9, metalness: 0 })

  const hookMat = std('#6d706a', { metalness: .7, roughness: .35 })
  for (const x of [.24, .64, 1.04, 1.44, 1.84, 2.24, 2.64]) {
    const hook = cylinder(.011, .011, .1, hookMat, 8)
    hook.rotation.x = Math.PI / 2
    hook.position.set(x, 2.6, -2.32)
    group.add(hook)
  }

  group.add(box(.46, .58, .03, std('#8b7b63', { roughness: .85 }), .28, 2.24, -2.36))
  group.add(box(.4, .52, .02, paperMat, .28, 2.24, -2.34))
  group.add(box(.1, .05, .03, darkSteel, .28, 2.5, -2.32))
  for (let i = 0; i < 5; i++) {
    group.add(box(.27 - i * .035, .012, .01, std('#9aa096', { roughness: .9 }), .28, 2.41 - i * .062, -2.328))
  }

  group.add(box(.5, .035, .02, steel, 1.02, 2.48, -2.34))
  for (let i = 0; i < 3; i++) {
    const x = .88 + i * .14
    group.add(box(.05, .15, .04, orange, x, 2.37, -2.32))
    const shaft = cylinder(.007, .007, .21, steel, 8)
    shaft.position.set(x, 2.19, -2.32)
    group.add(shaft)
    const tip = cylinder(.004, .007, .05, steel, 8)
    tip.position.set(x, 2.06, -2.32)
    group.add(tip)
  }

  const wrench = new THREE.Group()
  wrench.add(box(.045, .32, .02, steel, 0, 0, 0))
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(.055, .012, 8, 20), steel)
  ringA.position.y = .18
  wrench.add(ringA)
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(.065, .014, 8, 20), steel)
  ringB.position.y = -.18
  wrench.add(ringB)
  wrench.position.set(1.46, 2.3, -2.33)
  wrench.rotation.z = .14
  group.add(wrench)

  group.add(box(.32, .04, .02, darkSteel, 1.93, 2.48, -2.34))
  for (let i = 0; i < 4; i++) {
    const key = cylinder(.007, .007, .22 + i * .028, steel, 6)
    key.position.set(1.83 + i * .066, 2.34, -2.32)
    group.add(key)
  }

  group.add(box(.5, .045, .025, steel, 2.42, 2.26, -2.33))
  group.add(box(.04, .17, .03, steel, 2.2, 2.33, -2.32))
  group.add(box(.04, .11, .03, steel, 2.62, 2.3, -2.32))
  group.add(box(.075, .1, .04, std('#3f4440', { roughness: .5 }), 2.42, 2.34, -2.32))

  const tapeHook = cylinder(.012, .012, .16, darkSteel, 8)
  tapeHook.rotation.x = Math.PI / 2
  tapeHook.position.set(2.72, 1.98, -2.34)
  group.add(tapeHook)
  const tape = new THREE.Mesh(new THREE.TorusGeometry(.1, .045, 10, 26), orange)
  tape.position.set(2.72, 1.98, -2.28)
  group.add(tape)
  const core = cylinder(.052, .052, .06, paperMat, 16)
  core.rotation.x = Math.PI / 2
  core.position.set(2.72, 1.98, -2.28)
  group.add(core)

  group.add(box(.62, .1, .34, std('#4a443b', { roughness: .8 }), -2.35, .05, 1.2))
  group.add(box(.58, .03, .3, std('#2f3330', { roughness: .9 }), -2.35, .1, 1.2))
  const driver = box(.05, .05, .34, std('#c2603a', { roughness: .6 }), -2.42, .13, 1.22)
  driver.rotation.y = .25
  group.add(driver)
  const shaft = cylinder(.012, .012, .2, std('#a9ada7', { metalness: .8, roughness: .25 }), 10)
  shaft.rotation.z = Math.PI / 2
  shaft.rotation.y = .25
  shaft.position.set(-2.24, .13, 1.13)
  group.add(shaft)

  const paper = new THREE.Mesh(new THREE.PlaneGeometry(.5, .34), paperMat)
  paper.rotation.x = -Math.PI / 2
  paper.rotation.z = .2
  paper.position.set(2.05, .003, 1.43)
  paper.receiveShadow = true
  group.add(paper)
  const pencil = cylinder(.012, .012, .28, std('#c98a3a', { roughness: .55 }), 8)
  pencil.rotation.z = Math.PI / 2
  pencil.rotation.y = .55
  pencil.position.set(2.14, .016, 1.35)
  group.add(pencil)

  for (const [x, z, w, d] of [[-2.35, 1.2, 1.2, .7], [2.05, 1.43, .8, .6]] as const) {
    const shadow = contactShadow(w, d, .32)
    shadow.position.set(x, .002, z)
    group.add(shadow)
  }
  return group
}