import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { DEVICES } from './peri-config.ts'
import type { DeviceId, PeriPhase } from './peri-config.ts'
import { canvasTexture, contactShadow, rounded, std } from './printer-parts.ts'
import { makeSync } from './peri-sync.ts'
import type { DeviceModel, PartRig } from './peri-types.ts'

/* ---------- surface helpers ---------- */

const rng = (seed: number) => {
  let value = seed >>> 0
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0
    return value / 4294967296
  }
}

const physical = (color: string, roughness = .45, metalness = .05, clearcoat = .3) =>
  new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat, clearcoatRoughness: .38, envMapIntensity: 1.1 })

const grainTexture = (base: string, dark = .16, light = .09, repeat: [number, number] = [2, 2]) =>
  canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, w, h)
    const random = rng(19)
    for (let i = 0; i < 9000; i++) {
      const bright = random() > .5
      ctx.fillStyle = bright
        ? `rgba(255,255,255,${(light * random()).toFixed(3)})`
        : `rgba(0,0,0,${(dark * random()).toFixed(3)})`
      const size = .6 + random() * 1.5
      ctx.fillRect(random() * w, random() * h, size, size)
    }
  }, repeat)

const brushedTexture = (base: string, repeat: [number, number] = [3, 2]) =>
  canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, w, h)
    const random = rng(31)
    for (let i = 0; i < 2200; i++) {
      const y = random() * h
      const alpha = .02 + random() * .09
      ctx.strokeStyle = random() > .48 ? `rgba(255,255,255,${alpha.toFixed(3)})` : `rgba(0,0,0,${(alpha * .8).toFixed(3)})`
      ctx.lineWidth = .4 + random() * 1.3
      const x = random() * w
      const length = 30 + random() * w
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + length, y + (random() - .5) * 1.6)
      ctx.stroke()
    }
  }, repeat)

const pcbTexture = () => canvasTexture(512, 512, (ctx, w, h) => {
  const fill = ctx.createLinearGradient(0, 0, w, h)
  fill.addColorStop(0, '#1e4f3a')
  fill.addColorStop(.55, '#2a6449')
  fill.addColorStop(1, '#1a4533')
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, w, h)
  const random = rng(53)
  for (let i = 0; i < 4200; i++) {
    ctx.fillStyle = random() > .5 ? `rgba(255,255,255,${(random() * .045).toFixed(3)})` : `rgba(0,0,0,${(random() * .07).toFixed(3)})`
    ctx.fillRect(random() * w, random() * h, 1.4, 1.4)
  }
  ctx.strokeStyle = 'rgba(204,178,112,.5)'
  ctx.lineWidth = 2
  for (let i = 0; i < 46; i++) {
    const y = 8 + random() * (h - 16)
    const x = 8 + random() * (w - 80)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 22 + random() * 34, y)
    ctx.lineTo(x + 32 + random() * 34, y + 10 + random() * 14)
    ctx.lineTo(x + 52 + random() * 40, y + 10 + random() * 14)
    ctx.stroke()
  }
  for (let i = 0; i < 130; i++) {
    const x = 10 + random() * (w - 20)
    const y = 10 + random() * (h - 20)
    ctx.fillStyle = '#bc9c5a'
    ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#10281d'
    ctx.beginPath(); ctx.arc(x, y, 1.1, 0, Math.PI * 2); ctx.fill()
  }
  ctx.strokeStyle = 'rgba(238,232,210,.55)'
  ctx.lineWidth = 1.4
  ctx.strokeRect(10, 10, w - 20, h - 20)
  ctx.fillStyle = 'rgba(240,234,214,.7)'
  ctx.font = '600 12px "Courier New", monospace'
  ctx.fillText('U1', 46, 74)
  ctx.fillText('R12  C4', 330, 62)
  ctx.fillText('J3', 388, 452)
  ctx.fillText('LX-24 REV.B', 24, h - 22)
  for (let i = 0; i < 16; i++) {
    const x = 40 + i * 26
    ctx.fillStyle = 'rgba(214,190,128,.55)'
    ctx.fillRect(x, h - 44, 12, 4)
  }
})

const platterTexture = () => canvasTexture(512, 512, (ctx, w, h) => {
  const grad = ctx.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w / 2)
  grad.addColorStop(0, '#d4dad5')
  grad.addColorStop(.2, '#aeb5af')
  grad.addColorStop(.5, '#cfd5cf')
  grad.addColorStop(.78, '#b3bab4')
  grad.addColorStop(1, '#979e98')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
  const random = rng(71)
  for (let r = 18; r < w / 2; r += 5) {
    ctx.strokeStyle = `rgba(255,255,255,${.02 + (r % 15 === 0 ? .045 : 0)})`
    ctx.lineWidth = .8
    ctx.beginPath(); ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2); ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(110,120,114,.18)'
  for (let i = 0; i < 72; i++) {
    const angle = i / 72 * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(w / 2 + Math.cos(angle) * 40, h / 2 + Math.sin(angle) * 40)
    ctx.lineTo(w / 2 + Math.cos(angle) * (w / 2 - 6), h / 2 + Math.sin(angle) * (h / 2 - 6))
    ctx.stroke()
  }
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = random() > .5 ? `rgba(255,255,255,${(random() * .06).toFixed(3)})` : `rgba(40,44,40,${(random() * .05).toFixed(3)})`
    ctx.fillRect(random() * w, random() * h, 1, 1)
  }
  ctx.fillStyle = 'rgba(56,62,57,.8)'
  ctx.beginPath(); ctx.arc(w / 2, h / 2, 22, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = 'rgba(190,196,190,.6)'
  ctx.beginPath(); ctx.arc(w / 2, h / 2, 8, 0, Math.PI * 2); ctx.fill()
})

const labelTexture = (accent: string, title: string, lines: string[]) => canvasTexture(512, 256, (ctx, w, h) => {
  ctx.fillStyle = '#efe8d8'
  ctx.fillRect(0, 0, w, h)
  const random = rng(97)
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = random() > .5 ? `rgba(255,255,255,${(random() * .1).toFixed(3)})` : `rgba(60,56,44,${(random() * .04).toFixed(3)})`
    ctx.fillRect(random() * w, random() * h, 1, 1)
  }
  ctx.fillStyle = accent
  ctx.fillRect(0, 0, w, 18)
  ctx.fillStyle = '#3b4038'
  ctx.font = '700 36px "Arial", sans-serif'
  ctx.fillText(title, 26, 66)
  ctx.font = '600 17px "Arial", sans-serif'
  lines.forEach((line, index) => {
    ctx.fillStyle = index === 0 ? '#4a4f46' : '#676c61'
    ctx.fillText(line, 26, 100 + index * 26)
  })
  ctx.strokeStyle = '#b6aa93'
  ctx.lineWidth = 3
  ctx.strokeRect(5, 5, w - 10, h - 10)
  const barRandom = rng(113)
  let x = 292
  while (x < w - 22) {
    const bar = 1 + Math.floor(barRandom() * 5)
    if (barRandom() > .38) {
      ctx.fillStyle = '#33372f'
      ctx.fillRect(x, 150, bar, 56)
    }
    x += bar + 2
  }
  ctx.fillStyle = '#53584d'
  ctx.font = '600 12px "Courier New", monospace'
  ctx.fillText('S/N 24-09 117 0842', 292, 226)
  ctx.fillText('MADE IN LAB · REV 3', 26, 226)
})

const warningTexture = () => canvasTexture(128, 128, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = '#d9a441'
  ctx.beginPath()
  ctx.moveTo(w / 2, 8)
  ctx.lineTo(w - 8, h - 12)
  ctx.lineTo(8, h - 12)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#4a4030'
  ctx.lineWidth = 5
  ctx.stroke()
  ctx.fillStyle = '#3a352a'
  ctx.fillRect(w / 2 - 5, 46, 10, 38)
  ctx.beginPath(); ctx.arc(w / 2, 98, 6, 0, Math.PI * 2); ctx.fill()
})

const grilleTextures = () => {
  const draw = (bump: boolean) => canvasTexture(128, 128, (ctx, w, h) => {
    if (bump) {
      ctx.fillStyle = '#efefef'
      ctx.fillRect(0, 0, w, h)
    } else {
      const coat = ctx.createLinearGradient(0, 0, w, h)
      coat.addColorStop(0, '#a4aaa5')
      coat.addColorStop(.5, '#868d88')
      coat.addColorStop(1, '#b1b7b2')
      ctx.fillStyle = coat
      ctx.fillRect(0, 0, w, h)
    }
    const step = 16
    for (let row = 0; row < h / step + 1; row++) {
      for (let col = 0; col < w / step + 1; col++) {
        const cx = col * step + (row % 2 ? step / 2 : 0) + 4
        const cy = row * step + 4
        if (bump) {
          ctx.fillStyle = '#141414'
          ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill()
        } else {
          ctx.fillStyle = '#1b211e'
          ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill()
          ctx.strokeStyle = 'rgba(255,255,255,.42)'
          ctx.lineWidth = 1
          ctx.beginPath(); ctx.arc(cx - .6, cy - .8, 4.2, Math.PI * .8, Math.PI * 1.9); ctx.stroke()
        }
      }
    }
  }, [7, 4])
  const map = draw(false)
  const bump = draw(true)
  bump.colorSpace = THREE.NoColorSpace
  return { map, bump }
}

const knurlTexture = () => canvasTexture(128, 32, (ctx, w, h) => {
  ctx.fillStyle = '#8d938f'
  ctx.fillRect(0, 0, w, h)
  for (let x = 0; x < w; x += 6) {
    ctx.fillStyle = 'rgba(255,255,255,.34)'
    ctx.fillRect(x, 0, 2, h)
    ctx.fillStyle = 'rgba(0,0,0,.4)'
    ctx.fillRect(x + 3, 0, 2, h)
  }
}, [8, 1])

const glassTexture = () => canvasTexture(256, 256, (ctx, w, h) => {
  const grad = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2)
  grad.addColorStop(0, '#132024')
  grad.addColorStop(.32, '#204650')
  grad.addColorStop(.52, '#3d7584')
  grad.addColorStop(.7, '#1b3b44')
  grad.addColorStop(.88, '#0c1619')
  grad.addColorStop(1, '#17262a')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(160,220,230,.35)'
  ctx.lineWidth = 4
  ctx.beginPath(); ctx.arc(w / 2, h / 2, w * .37, 0, Math.PI * 2); ctx.stroke()
  ctx.strokeStyle = 'rgba(210,240,245,.22)'
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.arc(w / 2, h / 2, w * .25, 0, Math.PI * 2); ctx.stroke()
  ctx.fillStyle = 'rgba(235,250,252,.5)'
  ctx.beginPath()
  ctx.ellipse(w * .38, h * .33, w * .1, h * .045, -.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(235,250,252,.24)'
  ctx.beginPath()
  ctx.ellipse(w * .62, h * .68, w * .07, h * .025, -.5, 0, Math.PI * 2)
  ctx.fill()
})

const chipTexture = (text: string, sub = '') => canvasTexture(256, 128, (ctx, w, h) => {
  ctx.fillStyle = '#1e2320'
  ctx.fillRect(0, 0, w, h)
  const random = rng(131)
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = random() > .5 ? `rgba(255,255,255,${(random() * .05).toFixed(3)})` : `rgba(0,0,0,${(random() * .12).toFixed(3)})`
    ctx.fillRect(random() * w, random() * h, 1, 1)
  }
  ctx.fillStyle = '#b9bdb6'
  ctx.font = '700 26px "Courier New", monospace'
  ctx.textAlign = 'center'
  ctx.fillText(text, w / 2, 58)
  if (sub) {
    ctx.font = '600 15px "Courier New", monospace'
    ctx.fillStyle = '#878d85'
    ctx.fillText(sub, w / 2, 84)
  }
  ctx.strokeStyle = 'rgba(190,195,185,.18)'
  ctx.lineWidth = 2
  ctx.strokeRect(10, 10, w - 20, h - 20)
})

const badgeTexture = (title: string, sub: string, accent: string) => canvasTexture(256, 96, (ctx, w, h) => {
  ctx.fillStyle = '#262b27'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = accent
  ctx.fillRect(0, 0, 6, h)
  ctx.fillStyle = '#e9e2d1'
  ctx.font = '700 26px "Arial", sans-serif'
  ctx.fillText(title, 22, 38)
  ctx.fillStyle = '#9aa196'
  ctx.font = '600 13px "Courier New", monospace'
  ctx.fillText(sub, 22, 62)
  ctx.fillStyle = accent
  ctx.fillRect(22, 72, 46, 3)
  ctx.strokeStyle = 'rgba(220,214,198,.18)'
  ctx.lineWidth = 2
  ctx.strokeRect(8, 8, w - 16, h - 16)
})

const membraneTexture = (kind: number) => canvasTexture(512, 160, (ctx, w, h) => {
  const base = kind === 0 ? '#d9d2bd' : kind === 1 ? '#cf9a61' : '#b9c2b7'
  ctx.fillStyle = base
  ctx.fillRect(0, 0, w, h)
  const random = rng(151 + kind)
  for (let i = 0; i < 1100; i++) {
    ctx.fillStyle = random() > .5 ? `rgba(255,255,255,${(random() * .07).toFixed(3)})` : `rgba(40,40,34,${(random() * .05).toFixed(3)})`
    ctx.fillRect(random() * w, random() * h, 1, 1)
  }
  if (kind === 0) {
    ctx.strokeStyle = 'rgba(190,192,184,.85)'
    ctx.lineWidth = 2
    for (let row = 0; row < 5; row++) {
      const y = 18 + row * 28
      ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(w - 8, y); ctx.stroke()
      for (let x = 16; x < w - 8; x += 26) {
        ctx.fillStyle = 'rgba(196,198,189,.9)'
        ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = 'rgba(60,58,48,.5)'
        ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill()
      }
    }
  } else if (kind === 1) {
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 17; col++) {
        if ((row + col) % 3 === 0) continue
        ctx.fillStyle = 'rgba(84,60,34,.35)'
        ctx.beginPath(); ctx.arc(14 + col * 29, 18 + row * 28, 8, 0, Math.PI * 2); ctx.fill()
      }
    }
  } else {
    ctx.strokeStyle = 'rgba(240,240,232,.55)'
    ctx.lineWidth = 3
    for (let i = 0; i < 7; i++) {
      const y = 16 + i * 20
      ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(w - 10, y); ctx.stroke()
    }
  }
})

const keyAtlas = (keys: { label: string; sub?: string; accent?: boolean; mod?: boolean }[]) => {
  const cell = 128
  const cols = 8
  const rows = Math.ceil(keys.length / cols)
  const texture = canvasTexture(cols * cell, rows * cell, (ctx) => {
    ctx.clearRect(0, 0, cols * cell, rows * cell)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    keys.forEach((key, index) => {
      const cx = (index % cols) * cell + cell / 2
      const cy = Math.floor(index / cols) * cell + cell / 2
      ctx.fillStyle = key.accent ? '#f6eeda' : '#41463f'
      ctx.font = key.mod ? '700 25px "Arial", sans-serif' : '700 58px "Arial", sans-serif'
      ctx.fillText(key.label, cx, key.sub ? cy - 15 : cy)
      if (key.sub) {
        ctx.font = '600 25px "Arial", sans-serif'
        ctx.fillStyle = key.accent ? '#f0dfc6' : '#6d7267'
        ctx.fillText(key.sub, cx, cy + 38)
      }
    })
  })
  return { texture, cell, cols, rows }
}

const torxGeometry = () => {
  const shape = new THREE.Shape()
  for (let i = 0; i < 12; i++) {
    const radius = i % 2 === 0 ? .022 : .011
    const angle = i / 12 * Math.PI * 2
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  return new THREE.ExtrudeGeometry(shape, { depth: .008, bevelEnabled: false })
}

const placedGeometry = (
  geometry: THREE.BufferGeometry,
  position: THREE.Vector3,
  rotation?: THREE.Euler,
  scale?: THREE.Vector3
) => {
  const clone = geometry.index ? geometry.toNonIndexed() : geometry.clone()
  const matrix = new THREE.Matrix4()
  matrix.compose(
    position,
    new THREE.Quaternion().setFromEuler(rotation ?? new THREE.Euler()),
    scale ?? new THREE.Vector3(1, 1, 1)
  )
  clone.applyMatrix4(matrix)
  return clone
}

const mergeInto = (
  group: THREE.Group,
  geometries: THREE.BufferGeometry[],
  material: THREE.Material,
  shadows = false
) => {
  if (!geometries.length) return null
  const merged = mergeGeometries(geometries, false)
  geometries.forEach(geometry => geometry.dispose())
  if (!merged) return null
  const mesh = new THREE.Mesh(merged, material)
  mesh.castShadow = shadows
  mesh.receiveShadow = shadows
  group.add(mesh)
  return mesh
}

const addContact = (root: THREE.Group, w: number, d: number, opacity = .34, z = 0) => {
  const shadow = contactShadow(w, d, opacity)
  shadow.position.set(0, .032, z)
  shadow.renderOrder = 2
  shadow.userData.ignoreBounds = true
  root.add(shadow)
}

type Rig = (id: string, offset: [number, number, number], build: (group: THREE.Group) => void) => THREE.Group

function shellPicks(root: THREE.Group, rigs: Map<string, PartRig>, picks: THREE.Object3D[]): Rig {
  return (id, offset, build) => {
    const group = new THREE.Group()
    group.userData.pick = id
    build(group)
    root.add(group)
    rigs.set(id, { group, offset: new THREE.Vector3(...offset), progress: 0 })
    group.traverse(object => { if ((object as THREE.Mesh).isMesh) picks.push(object) })
    return group
  }
}

const testing = (phase: PeriPhase) => phase === 'test' || phase === 'done'

/* ---------- keyboard keycaps ---------- */

interface KeySpec {
  w: number
  label: string
  sub?: string
  accent?: boolean
  mod?: boolean
}

const key = (w: number, label: string, sub?: string, options: { accent?: boolean; mod?: boolean } = {}): KeySpec =>
  ({ w, label, sub, ...options })

function buildKeyboardKeys(
  group: THREE.Group,
  layout: KeySpec[][],
  pitch: number,
  capTop: number,
  capMaterials: THREE.Material[],
  legendMaterial: THREE.Material,
  atlas: ReturnType<typeof keyAtlas>
) {
  const animated: THREE.Mesh[] = []
  const capBuckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const legendGeometries: THREE.BufferGeometry[] = []
  const capGeometries = new Map<number, THREE.BufferGeometry>()
  const geometryFor = (width: number) => {
    const keyCode = Math.round(width * 100)
    let geometry = capGeometries.get(keyCode)
    if (!geometry) {
      geometry = new RoundedBoxGeometry(Math.max(.05, width * pitch - .012), .055, pitch - .014, 3, .014)
      capGeometries.set(keyCode, geometry)
    }
    return geometry
  }
  const cellUv = (index: number) => {
    const col = index % atlas.cols
    const atlasRow = Math.floor(index / atlas.cols)
    return {
      u0: col / atlas.cols,
      u1: (col + 1) / atlas.cols,
      vTop: 1 - atlasRow / atlas.rows,
      vBottom: 1 - (atlasRow + 1) / atlas.rows
    }
  }
  let index = 0
  layout.forEach((row, rowIndex) => {
    const rowWidth = row.reduce((sum, item) => sum + item.w, 0)
    let cursor = -rowWidth * pitch / 2
    const z = (rowIndex - (layout.length - 1) / 2) * pitch
    row.forEach(spec => {
      const width = spec.w * pitch
      const x = cursor + width / 2
      cursor += width
      const material = spec.accent
        ? capMaterials[5]
        : spec.mod ? capMaterials[4] : capMaterials[index % 4]
      const side = Math.min(width * .7, pitch * .92)
      const uvCell = cellUv(index)
      const animateKey = spec.w <= 2.25 && index % 9 === 4 && animated.length < 7
      if (animateKey) {
        const cap = new THREE.Mesh(geometryFor(spec.w), material)
        cap.position.set(x, capTop, z)
        cap.castShadow = cap.receiveShadow = true
        cap.userData.keyW = spec.w
        const legendGeometry = new THREE.PlaneGeometry(1, 1)
        const uv = legendGeometry.attributes.uv as THREE.BufferAttribute
        uv.setXY(0, uvCell.u0, uvCell.vTop)
        uv.setXY(1, uvCell.u1, uvCell.vTop)
        uv.setXY(2, uvCell.u0, uvCell.vBottom)
        uv.setXY(3, uvCell.u1, uvCell.vBottom)
        uv.needsUpdate = true
        const legend = new THREE.Mesh(legendGeometry, legendMaterial)
        legend.scale.set(side, side, 1)
        legend.rotation.x = -Math.PI / 2
        legend.position.y = .0284
        legend.renderOrder = 3
        cap.add(legend)
        group.add(cap)
        animated.push(cap)
      } else {
        const bucket = capBuckets.get(material) ?? []
        bucket.push(placedGeometry(geometryFor(spec.w), new THREE.Vector3(x, capTop, z)))
        capBuckets.set(material, bucket)
        const legendGeometry = new THREE.PlaneGeometry(1, 1)
        const uv = legendGeometry.attributes.uv as THREE.BufferAttribute
        uv.setXY(0, uvCell.u0, uvCell.vTop)
        uv.setXY(1, uvCell.u1, uvCell.vTop)
        uv.setXY(2, uvCell.u0, uvCell.vBottom)
        uv.setXY(3, uvCell.u1, uvCell.vBottom)
        uv.needsUpdate = true
        legendGeometries.push(placedGeometry(
          legendGeometry,
          new THREE.Vector3(x, capTop + .0284, z),
          new THREE.Euler(-Math.PI / 2, 0, 0),
          new THREE.Vector3(side, side, 1)
        ))
        legendGeometry.dispose()
      }
      index++
    })
  })
  capBuckets.forEach((geometries, material) => mergeInto(group, geometries, material, true))
  mergeInto(group, legendGeometries, legendMaterial)
  return animated
}

/* ---------- mouse ---------- */

function buildMouse(variant: string, order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const shellMat = physical('#3a3833', .42, .12, .6)
  const shellTop = physical('#45433d', .38, .1, .7)
  const buttonMat = physical('#4b4842', .4, .1, .65)
  const trimMat = std('#1f221f', { roughness: .55, metalness: .18 })
  const rubber = std('#232722', { roughness: .92, map: grainTexture('#232722', .2, .05, [2, 2]) })
  const gripMat = std('#3b3f39', { roughness: .9, map: grainTexture('#3b3f39', .16, .08, [2, 4]) })
  const green = std('#2f6b52', { roughness: .5, metalness: .08, map: pcbTexture() })
  const brass = std('#b9975b', { metalness: .8, roughness: .28 })
  const chrome = std('#b9c0bc', { metalness: .92, roughness: .18 })
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#d7e6df', transparent: true, opacity: .5, roughness: .04, metalness: .15,
    clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.4
  })

  let ballMesh: THREE.Mesh | null = null
  let wheelMesh: THREE.Group | null = null
  let sensorGlow: THREE.Mesh | null = null

  rig('shell', [0, 1.5, -.08], g => {
    const base = rounded(.76, .05, 1.18, .09, trimMat)
    base.position.y = .055
    base.receiveShadow = true
    g.add(base)

    for (const [x, z] of [[-.3, -.42], [.3, -.42], [-.3, .42], [.3, .42]] as const) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .02, 14), rubber)
      pad.position.set(x, .02, z)
      g.add(pad)
    }

    const body = rounded(.8, .33, 1.24, .19, shellMat)
    body.position.set(0, .235, .01)
    body.castShadow = body.receiveShadow = true
    g.add(body)

    const nose = rounded(.72, .2, .24, .09, shellMat)
    nose.position.set(0, .24, .55)
    nose.castShadow = true
    g.add(nose)

    const hump = new THREE.Mesh(new THREE.SphereGeometry(.34, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), shellTop)
    hump.scale.set(1, .56, 1.06)
    hump.position.set(0, .335, -.11)
    hump.castShadow = true
    g.add(hump)

    // A dark parting line separates the upper shell from the base.
    const seam = rounded(.806, .012, 1.246, .19, trimMat)
    seam.position.set(0, .142, .01)
    g.add(seam)

    for (const side of [-1, 1]) {
      const grip = rounded(.05, .17, .5, .022, gripMat)
      grip.position.set(side * .4, .24, -.05)
      grip.castShadow = true
      g.add(grip)
      for (let i = 0; i < 4; i++) {
        const groove = new THREE.Mesh(new THREE.BoxGeometry(.006, .012, .33), trimMat)
        groove.position.set(side * .425, .2 + i * .026, -.05)
        g.add(groove)
      }
    }

    for (const [z, height] of [[-.2, .075], [.02, .07]] as const) {
      const sideButton = rounded(.024, height, .19, .01, buttonMat)
      sideButton.position.set(-.414, .325, z)
      g.add(sideButton)
      const sideSeam = new THREE.Mesh(new THREE.BoxGeometry(.006, height * .7, .16), trimMat)
      sideSeam.position.set(-.428, .325, z)
      g.add(sideSeam)
    }

    const dpi = rounded(.13, .03, .075, .012, buttonMat)
    dpi.position.set(0, .408, -.07)
    g.add(dpi)
    const dpiMark = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .006, 12), trimMat)
    dpiMark.position.set(0, .425, -.07)
    g.add(dpiMark)

    const logoRing = new THREE.Mesh(new THREE.TorusGeometry(.028, .005, 8, 24), chrome)
    logoRing.rotation.x = -Math.PI / 2
    logoRing.position.set(0, .415, -.44)
    g.add(logoRing)

    const noseTrim = rounded(.66, .022, .05, .01, trimMat)
    noseTrim.position.set(0, .135, .665)
    g.add(noseTrim)
    for (let i = 0; i < 5; i++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(.08, .012, .012), trimMat)
      vent.position.set(-.28 + i * .14, .11, .668)
      g.add(vent)
    }
  })

  rig('buttons', [0, .95, .14], g => {
    for (const side of [-1, 1]) {
      const button = rounded(.355, .066, .5, .05, buttonMat)
      button.position.set(side * .19, .405, .262)
      button.rotation.x = -.08
      button.castShadow = button.receiveShadow = true
      g.add(button)
      const front = rounded(.32, .03, .07, .015, shellMat)
      front.position.set(side * .19, .385, .505)
      front.rotation.x = -.2
      g.add(front)
    }
    const split = new THREE.Mesh(new THREE.BoxGeometry(.02, .054, .49), trimMat)
    split.position.set(0, .412, .262)
    g.add(split)
    const groove = new THREE.Mesh(new THREE.BoxGeometry(.75, .008, .5), trimMat)
    groove.position.set(0, .389, .262)
    g.add(groove)
    for (const side of [-1, 1]) {
      const stem = new THREE.Mesh(new THREE.BoxGeometry(.06, .03, .06), std('#c4543f', { roughness: .55 }))
      stem.position.set(side * .19, .365, .2)
      g.add(stem)
    }
  })

  rig('wheel', [0, .6, .2], g => {
    const wheel = new THREE.Group()
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .075, 32), rubber)
    tire.rotation.z = Math.PI / 2
    tire.castShadow = true
    wheel.add(tire)
    for (let i = 0; i < 18; i++) {
      const angle = i / 18 * Math.PI * 2
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(.078, .009, .011), std('#31352e', { roughness: .92 }))
      ridge.position.set(0, Math.sin(angle) * .069, Math.cos(angle) * .069)
      ridge.rotation.x = -angle
      wheel.add(ridge)
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.021, .021, .08, 18), brass)
    hub.rotation.z = Math.PI / 2
    wheel.add(hub)
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.055, .006, 8, 24), chrome)
      ring.position.x = side * .04
      ring.rotation.y = Math.PI / 2
      wheel.add(ring)
    }
    wheel.position.set(0, .433, .19)
    g.add(wheel)
    wheelMesh = wheel

    const holder = rounded(.095, .13, .09, .022, trimMat)
    holder.position.set(0, .34, .19)
    g.add(holder)
    const encoder = new THREE.Mesh(new THREE.CylinderGeometry(.038, .038, .07, 18), std('#6d746b', { metalness: .5, roughness: .4 }))
    encoder.rotation.z = Math.PI / 2
    encoder.position.set(0, .33, .12)
    g.add(encoder)
  })

  rig('board', [0, .4, -.04], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(.52, .022, .92), green)
    board.position.set(0, .12, .02)
    board.castShadow = board.receiveShadow = true
    g.add(board)
    const chip = new THREE.Mesh(new THREE.BoxGeometry(.14, .028, .14), std('#23271f', { roughness: .55 }))
    chip.position.set(.1, .145, -.1)
    chip.castShadow = true
    g.add(chip)
    const chipTop = new THREE.Mesh(new THREE.PlaneGeometry(.12, .11), new THREE.MeshStandardMaterial({ map: chipTexture('LX-24', 'SENSOR MCU'), roughness: .7 }))
    chipTop.rotation.x = -Math.PI / 2
    chipTop.position.set(.1, .16, -.1)
    g.add(chipTop)
    for (const side of [-1, 1]) {
      const encoder = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .028, 20), std('#6d746b', { metalness: .45, roughness: .45 }))
      encoder.position.set(side * .16, .14, .16)
      encoder.rotation.z = Math.PI / 2
      g.add(encoder)
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .05, 10), chrome)
      shaft.position.set(side * .16, .14, .16)
      shaft.rotation.z = Math.PI / 2
      g.add(shaft)
    }
    for (const [x, z] of [[-.17, -.28], [-.17, -.19], [-.06, -.33]] as const) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.017, .017, .04, 10), std('#b9b2a0', { metalness: .5, roughness: .4 }))
      cap.position.set(x, .148, z)
      g.add(cap)
    }
    const crystal = new THREE.Mesh(new THREE.BoxGeometry(.05, .02, .025), chrome)
    crystal.position.set(.2, .142, .06)
    g.add(crystal)
    const plug = rounded(.2, .08, .12, .02, std('#8d938c', { metalness: .65, roughness: .35 }))
    plug.position.set(0, .13, -.44)
    g.add(plug)
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(.13, .02, .06), std('#d8b36a', { metalness: .8, roughness: .3 }))
    tongue.position.set(0, .13, -.5)
    g.add(tongue)
  })

  if (variant === 'ball') {
    rig('ball', [0, .08, .55], g => {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(.15, 36, 26), std('#8f958c', {
        roughness: .58, metalness: .12, map: grainTexture('#8f958c', .1, .08, [2, 2])
      }))
      ball.position.set(0, .1, .06)
      ball.castShadow = true
      g.add(ball)
      ballMesh = ball
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.135, .018, 10, 32), trimMat)
      ring.rotation.x = Math.PI / 2
      ring.position.set(0, .085, .06)
      g.add(ring)
    })
    rig('rollers', [-.7, .06, .2], g => {
      const rollerMat = std('#b3a993', { roughness: .62, metalness: .18 })
      const rollerX = new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, .3, 18), rollerMat)
      rollerX.rotation.z = Math.PI / 2
      rollerX.position.set(0, .11, .2)
      g.add(rollerX)
      const rollerZ = new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, .3, 18), rollerMat)
      rollerZ.rotation.x = Math.PI / 2
      rollerZ.position.set(.18, .11, -.06)
      g.add(rollerZ)
      for (const [x, z, rot] of [[-.18, .2, 0], [.18, .2, 0], [.18, -.2, Math.PI / 2]] as const) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .012, 24), std('#4a4f48', { metalness: .35, roughness: .5 }))
        disc.position.set(x, .11, z)
        disc.rotation.z = rot
        g.add(disc)
        for (let i = 0; i < 12; i++) {
          const slot = new THREE.Mesh(new THREE.BoxGeometry(.006, .014, .012), trimMat)
          const angle = i / 12 * Math.PI * 2
          slot.position.set(x + (rot === 0 ? 0 : Math.cos(angle) * .045), .11 + (rot === 0 ? Math.sin(angle) * .045 : 0), z + (rot === 0 ? 0 : Math.sin(angle) * .045))
          slot.rotation.z = rot
          g.add(slot)
        }
      }
      const spring = new THREE.Mesh(new THREE.TorusGeometry(.07, .006, 6, 20), chrome)
      spring.rotation.x = Math.PI / 2
      spring.position.set(-.05, .11, .34)
      g.add(spring)
    })
  } else {
    const laser = variant === 'laser'
    rig('sensor', [0, .06, .55], g => {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(.078, .088, .08, 28), std('#2c302c', { roughness: .45, metalness: .35 }))
      housing.position.set(0, .13, .02)
      housing.castShadow = true
      g.add(housing)
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.06, .065, .05, 24), trimMat)
      barrel.position.set(0, .095, .02)
      g.add(barrel)
      const lens = new THREE.Mesh(new THREE.SphereGeometry(.058, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass)
      lens.rotation.x = Math.PI
      lens.position.set(0, .09, .02)
      g.add(lens)
      const lensCore = new THREE.Mesh(new THREE.SphereGeometry(.038, 20, 12), std('#1a211e', { roughness: .15, metalness: .5 }))
      lensCore.position.set(0, .085, .02)
      g.add(lensCore)
      const led = new THREE.Mesh(new THREE.SphereGeometry(.022, 14, 10), std(laser ? '#7b5fbf' : '#d84a35', {
        emissive: laser ? '#7d5bd6' : '#e0472b', emissiveIntensity: 1.4, roughness: .25
      }))
      led.position.set(0, .14, .13)
      g.add(led)
      sensorGlow = led
      const ledRing = new THREE.Mesh(new THREE.TorusGeometry(.03, .006, 8, 20), trimMat)
      ledRing.rotation.x = -Math.PI / 2
      ledRing.position.set(0, .14, .13)
      g.add(ledRing)
      const boardClip = new THREE.Mesh(new THREE.BoxGeometry(.2, .01, .26), green)
      boardClip.position.set(0, .14, .02)
      g.add(boardClip)
      const ir = new THREE.Mesh(new THREE.SphereGeometry(.012, 10, 8), std('#b85a3c', { emissive: '#a3422a', emissiveIntensity: .6 }))
      ir.position.set(-.09, .14, .12)
      g.add(ir)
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

  const sync = makeSync(rigs, order, (state, dt, clock) => {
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

  addContact(root, 1.15, 1.6, .36, .03)
  return { root, camera: new THREE.Vector3(1.75, 1.45, 2.65), target: new THREE.Vector3(0, .26, 0), rigs, picks, sync }
}

/* ---------- keyboard ---------- */

function buildKeyboard(variant: string, order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const pitch = .17
  const top = .245
  const caseMat = physical('#3a3f3a', .5, .09, .25)
  const caseDark = std('#262a27', { roughness: .68, metalness: .12 })
  const rimMat = std('#585f59', { metalness: .55, roughness: .38, map: brushedTexture('#6a716b', [4, 2]) })
  const plateMat = std('#9aa09a', { metalness: .8, roughness: .3, map: brushedTexture('#a5aba5', [4, 1]) })
  const boardMat = std('#2f6b52', { roughness: .5, metalness: .08, map: pcbTexture() })
  const rubber = std('#2c302c', { roughness: .9, map: grainTexture('#2c302c', .18, .04, [2, 2]) })
  const capNoise = grainTexture('#ffffff', .06, .04, [1, 1])
  const capColors = ['#ded8c9', '#d5cfc0', '#e4ded0', '#d9d3c4']
  const capMaterials = [
    ...capColors.map(color => physical(color, .48, .02, .2)),
    physical('#b9b3a4', .5, .03, .18),
    physical('#c25a32', .42, .05, .4)
  ]
  capMaterials.forEach(material => { (material as THREE.MeshPhysicalMaterial).map = capNoise })
  let pressIndexes: THREE.Mesh[] = []
  let statusLeds: THREE.Mesh[] = []

  const layout: KeySpec[][] = [
    [
      key(1, 'Esc', undefined, { accent: true, mod: true }),
      key(1, '1', '!'), key(1, '2', '"'), key(1, '3', '№'), key(1, '4', ';'), key(1, '5', '%'),
      key(1, '6', ':'), key(1, '7', '?'), key(1, '8', '*'), key(1, '9', '('), key(1, '0', ')'),
      key(1, '-', '_'), key(1, '=', '+'), key(2, 'Backspace', undefined, { mod: true })
    ],
    [
      key(1.5, 'Tab', undefined, { mod: true }),
      key(1, 'Q', 'Й'), key(1, 'W', 'Ц'), key(1, 'E', 'У'), key(1, 'R', 'К'), key(1, 'T', 'Е'),
      key(1, 'Y', 'Н'), key(1, 'U', 'Г'), key(1, 'I', 'Ш'), key(1, 'O', 'Щ'), key(1, 'P', 'З'),
      key(1, '[', 'Х'), key(1, ']', 'Ї'), key(1.5, '\\', '/')
    ],
    [
      key(1.75, 'Caps', undefined, { mod: true }),
      key(1, 'A', 'Ф'), key(1, 'S', 'І'), key(1, 'D', 'В'), key(1, 'F', 'А'), key(1, 'G', 'П'),
      key(1, 'H', 'Р'), key(1, 'J', 'О'), key(1, 'K', 'Л'), key(1, 'L', 'Д'),
      key(1, ';', 'Ж'), key(1, "'", 'Є'), key(2.25, 'Enter', undefined, { mod: true })
    ],
    [
      key(2.25, 'Shift', undefined, { mod: true }),
      key(1, 'Z', 'Я'), key(1, 'X', 'Ч'), key(1, 'C', 'С'), key(1, 'V', 'М'), key(1, 'B', 'И'),
      key(1, 'N', 'Т'), key(1, 'M', 'Ь'), key(1, ',', 'Б'), key(1, '.', 'Ю'), key(1, '/', '.'),
      key(2.75, 'Shift', undefined, { mod: true })
    ],
    [
      key(1.25, 'Ctrl', undefined, { mod: true }), key(1.25, 'Win', undefined, { mod: true }),
      key(1.25, 'Alt', undefined, { mod: true }), key(6.25, 'Space', undefined, { mod: true }),
      key(1.25, 'Alt', undefined, { mod: true }), key(1.25, 'Fn', undefined, { mod: true }),
      key(1.25, 'Menu', undefined, { mod: true }), key(1.25, 'Ctrl', undefined, { mod: true })
    ]
  ]
  const atlas = keyAtlas(layout.flat())
  const legendMaterial = new THREE.MeshStandardMaterial({
    map: atlas.texture, transparent: true, roughness: .82, metalness: 0,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide
  })

  // The bottom tray stays on the bench; only the top bezel is a removable part,
  // so it can rise straight up without dragging the layers through the tray.
  const trayFloor = rounded(2.66, .04, .94, .04, caseMat)
  trayFloor.position.y = .035
  root.add(trayFloor)
  for (const side of [-1, 1]) {
    const wallX = rounded(.06, .035, .96, .015, caseMat)
    wallX.position.set(side * 1.31, .0725, 0)
    root.add(wallX)
    const wallZ = rounded(2.68, .035, .06, .015, caseMat)
    wallZ.position.set(0, .0725, side * .44)
    root.add(wallZ)
    const seamZ = new THREE.Mesh(new THREE.BoxGeometry(2.7, .012, .03), caseDark)
    seamZ.position.set(0, .084, side * .476)
    root.add(seamZ)
    const seamX = new THREE.Mesh(new THREE.BoxGeometry(.03, .012, .94), caseDark)
    seamX.position.set(side * 1.34, .084, 0)
    root.add(seamX)
  }
  for (const [x, z] of [[-1.18, -.4], [1.18, -.4], [-1.18, .4], [1.18, .4]] as const) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .018, 14), rubber)
    foot.position.set(x, .012, z)
    root.add(foot)
  }
  const badgeMesh = new THREE.Mesh(new THREE.PlaneGeometry(.34, .08), new THREE.MeshStandardMaterial({ map: badgeTexture('ЛЮМА', '60 · MECH', '#d86231'), roughness: .7 }))
  badgeMesh.position.set(0, .072, .472)
  root.add(badgeMesh)

  rig('case', [0, 1.15, 0], g => {
    // A frame, not a plate: the switches and plate sit in its opening, so the
    // bezel lifts off vertically without touching the layers underneath.
    for (const side of [-1, 1]) {
      const barZ = new THREE.Mesh(new THREE.BoxGeometry(2.7, .04, .055), rimMat)
      barZ.position.set(0, .152, side * .4625)
      barZ.castShadow = barZ.receiveShadow = true
      g.add(barZ)
      const barX = new THREE.Mesh(new THREE.BoxGeometry(.05, .04, .86), rimMat)
      barX.position.set(side * 1.325, .152, 0)
      barX.castShadow = barX.receiveShadow = true
      g.add(barX)
    }
    for (let i = 0; i < 3; i++) {
      const led = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .006, 12), std('#8fd0a0', { emissive: '#7acf93', emissiveIntensity: .5 }))
      led.position.set(1.02 + i * .07, .174, -.44)
      g.add(led)
      statusLeds.push(led)
    }
  })

  rig('keycaps', [0, 1.2, 0], g => {
    pressIndexes = buildKeyboardKeys(g, layout, pitch, top, capMaterials, legendMaterial, atlas)
  })

  if (variant === 'membrane') {
    rig('membrane', [0, .58, 0], g => {
      const films = [
        std('#d8d1bd', { roughness: .45, transparent: true, opacity: .88, map: membraneTexture(0) }),
        std('#cf9a61', { roughness: .5, transparent: true, opacity: .8, map: membraneTexture(1) }),
        std('#b9c2b7', { roughness: .55, transparent: true, opacity: .86, map: membraneTexture(2) })
      ]
      films.forEach((material, index) => {
        const sheet = new THREE.Mesh(new THREE.BoxGeometry(2.5, .008, .82), material)
        sheet.position.y = .185 + index * .015
        g.add(sheet)
      })
      const tail = new THREE.Mesh(new THREE.BoxGeometry(.42, .012, .1), std('#d8d1bd', { roughness: .5, map: membraneTexture(0) }))
      tail.position.set(.95, .2, .32)
      g.add(tail)
      const domeGeo = new THREE.SphereGeometry(.043, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)
      const domeMat = std('#8f948b', { roughness: .72, map: grainTexture('#8f948b', .12, .1, [1, 1]) })
      const contactGeo = new THREE.CylinderGeometry(.024, .024, .004, 12)
      const contactMat = std('#393d36', { roughness: .6 })
      const domeGeometries: THREE.BufferGeometry[] = []
      const contactGeometries: THREE.BufferGeometry[] = []
      layout.forEach((row, rowIndex) => {
        const rowWidth = row.reduce((sum, item) => sum + item.w, 0)
        let cursor = -rowWidth * pitch / 2
        const z = (rowIndex - (layout.length - 1) / 2) * pitch
        row.forEach(spec => {
          const width = spec.w * pitch
          const x = cursor + width / 2
          cursor += width
          domeGeometries.push(placedGeometry(
            domeGeo,
            new THREE.Vector3(x, .222, z),
            undefined,
            new THREE.Vector3(1, .62, 1)
          ))
          contactGeometries.push(placedGeometry(contactGeo, new THREE.Vector3(x, .219, z)))
        })
      })
      mergeInto(g, domeGeometries, domeMat)
      mergeInto(g, contactGeometries, contactMat)
    })
  } else {
    rig('switches', [0, .72, 0], g => {
      const housingGeo = new RoundedBoxGeometry(.118, .1, .118, 2, .012)
      const housingMat = std('#2f332e', { roughness: .5, metalness: .15 })
      const topGeo = new RoundedBoxGeometry(.096, .026, .096, 2, .008)
      const topMat = std('#555c55', { roughness: .42, metalness: .1 })
      const stemMat = std('#c4543f', { roughness: .45, map: grainTexture('#c4543f', .12, .06, [1, 1]) })
      // The stem stays inside the cap when the keyboard is assembled: its top
      // sits below the legend plane, so red stems cannot poke through keycaps.
      const stemGeo = new THREE.BoxGeometry(.034, .042, .034)
      const pinGeo = new THREE.CylinderGeometry(.005, .005, .024, 6)
      const pinMat = std('#c9b98a', { metalness: .8, roughness: .3 })
      const stabGeo = new RoundedBoxGeometry(.05, .05, .04, 2, .008)
      const stabMat = std('#343934', { roughness: .6 })
      const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
      const add = (material: THREE.Material, geometry: THREE.BufferGeometry, position: THREE.Vector3) => {
        const bucket = buckets.get(material) ?? []
        bucket.push(placedGeometry(geometry, position))
        buckets.set(material, bucket)
      }
      layout.forEach((row, rowIndex) => {
        const rowWidth = row.reduce((sum, item) => sum + item.w, 0)
        let cursor = -rowWidth * pitch / 2
        const z = (rowIndex - (layout.length - 1) / 2) * pitch
        row.forEach(spec => {
          const width = spec.w * pitch
          const x = cursor + width / 2
          cursor += width
          add(housingMat, housingGeo, new THREE.Vector3(x, .19, z))
          add(topMat, topGeo, new THREE.Vector3(x, .242, z))
          add(stemMat, stemGeo, new THREE.Vector3(x, .247, z))
          add(pinMat, pinGeo, new THREE.Vector3(x - .035, .13, z + .025))
          add(pinMat, pinGeo, new THREE.Vector3(x + .035, .13, z + .025))
          if (spec.w >= 1.75) {
            add(stabMat, stabGeo, new THREE.Vector3(x - (width / 2 - .085), .195, z))
            add(stabMat, stabGeo, new THREE.Vector3(x + (width / 2 - .085), .195, z))
          }
        })
      })
      buckets.forEach((geometries, material) => mergeInto(g, geometries, material))
    })
    rig('plate', [0, .42, 0], g => {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(2.56, .018, .84), plateMat)
      plate.position.y = .165
      plate.castShadow = plate.receiveShadow = true
      g.add(plate)
      for (let i = 0; i < 6; i++) {
        const screw = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .012, 12), std('#6d736c', { metalness: .65, roughness: .32 }))
        screw.position.set(-1.15 + i * .46, .178, .39)
        g.add(screw)
      }
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .02, 12), std('#3c423c', { metalness: .5, roughness: .45 }))
        post.position.set(side * .55, .176, .34)
        g.add(post)
      }
    })
  }

  rig('pcb', [0, .28, 0], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.48, .022, .78), boardMat)
    board.position.y = .135
    board.castShadow = board.receiveShadow = true
    g.add(board)
    const controller = new THREE.Mesh(new THREE.BoxGeometry(.22, .035, .16), std('#1f231f', { roughness: .55 }))
    controller.position.set(-.72, .162, .05)
    controller.castShadow = true
    g.add(controller)
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.19, .13), new THREE.MeshStandardMaterial({ map: chipTexture('KB-60', 'MCU'), roughness: .7 }))
    label.rotation.x = -Math.PI / 2
    label.position.set(-.72, .181, .05)
    g.add(label)
    const crystal = new THREE.Mesh(new THREE.BoxGeometry(.09, .02, .04), std('#b9b2a0', { metalness: .6, roughness: .35 }))
    crystal.position.set(-.5, .158, .1)
    g.add(crystal)
    for (const [x, z] of [[-.35, -.2], [-.2, -.25], [.1, .26], [.28, .24], [.7, -.18]] as const) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.024, .024, .045, 12), std('#b9b2a0', { metalness: .55, roughness: .38 }))
      cap.position.set(x, .17, z)
      g.add(cap)
    }
    const usb = rounded(.17, .075, .12, .02, std('#8d938c', { metalness: .75, roughness: .3 }))
    usb.position.set(-.95, .172, -.27)
    g.add(usb)
    const usbSlot = new THREE.Mesh(new THREE.BoxGeometry(.11, .02, .05), std('#151a17', { roughness: .7 }))
    usbSlot.position.set(-1.04, .172, -.27)
    g.add(usbSlot)
    const reset = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .02, 10), std('#7d837c', { metalness: .6, roughness: .35 }))
    reset.position.set(.85, .16, .22)
    g.add(reset)
  })

  rig('cable', [.35, .06, .95], g => {
    const braid = grainTexture('#2a2e2a', .22, .04, [1, 24])
    const cableMat = std('#2a2e2a', { roughness: .82, map: braid })
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.18, .13, -.16),
      new THREE.Vector3(1.65, .1, -.2),
      new THREE.Vector3(2.05, .06, -.05),
      new THREE.Vector3(2.6, .035, .25)
    ])
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, .017, 10), cableMat)
    cable.castShadow = true
    g.add(cable)
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(.028, .033, .09, 14), rubber)
    boot.rotation.z = Math.PI / 2
    boot.position.set(1.22, .13, -.16)
    g.add(boot)
    const plug = rounded(.16, .08, .1, .02, std('#2f332e', { roughness: .55, metalness: .15 }))
    plug.position.set(2.68, .045, .3)
    g.add(plug)
    const shell = rounded(.1, .05, .075, .012, std('#aeb4b0', { metalness: .85, roughness: .22 }))
    shell.position.set(2.79, .045, .3)
    g.add(shell)
    const contacts = new THREE.Mesh(new THREE.BoxGeometry(.02, .012, .045), std('#d8b36a', { metalness: .85, roughness: .25 }))
    contacts.position.set(2.845, .045, .3)
    g.add(contacts)
  })

  const sync = makeSync(rigs, order, (state, dt, clock) => {
    const run = testing(state.phase)
    pressIndexes.forEach((cap, index) => {
      const target = run ? top - (Math.sin(clock * 3 + index) > .82 ? .035 : 0) : top
      cap.position.y += (target - cap.position.y) * Math.min(1, dt * 14)
    })
    statusLeds.forEach((led, index) => {
      const material = led.material as THREE.MeshStandardMaterial
      const blink = run ? .6 + Math.max(0, Math.sin(clock * 2.4 + index * 1.3)) * 1.3 : .35
      material.emissiveIntensity = blink
    })
  })

  addContact(root, 3.0, 1.2, .38, .02)
  return { root, camera: new THREE.Vector3(.4, 3.3, 3.6), target: new THREE.Vector3(0, .2, 0), rigs, picks, sync }
}

/* ---------- webcam ---------- */

function buildWebcam(order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const shellMat = physical('#33383a', .38, .18, .5)
  const bezel = physical('#252a2c', .32, .22, .55)
  const topPlate = std('#454b4d', { metalness: .7, roughness: .3, map: brushedTexture('#555b5d', [3, 1]) })
  const chrome = std('#b4bbb8', { metalness: .9, roughness: .2 })
  const rubber = std('#262b27', { roughness: .9, map: grainTexture('#262b27', .18, .04, [2, 2]) })
  const green = std('#2f6b52', { roughness: .5, metalness: .08, map: pcbTexture() })
  const knurl = std('#7d8481', { metalness: .8, roughness: .32, map: knurlTexture() })
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#dfeef2', map: glassTexture(), transparent: true, opacity: .92, roughness: .05,
    metalness: .1, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.5
  })
  const grilleMaps = grilleTextures()
  const grilleMat = std('#9aa09b', { metalness: .7, roughness: .38, map: grilleMaps.map, bumpMap: grilleMaps.bump, bumpScale: .012 })
  let led: THREE.Mesh | null = null
  let lensRing: THREE.Mesh | null = null
  let shutter: THREE.Mesh | null = null
  let flash: THREE.Mesh | null = null

  rig('stand', [0, .02, -.5], g => {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(.3, .32, .055, 32), shellMat)
    foot.position.y = .04
    foot.castShadow = foot.receiveShadow = true
    g.add(foot)
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(.305, .305, .012, 32), rubber)
    pad.position.y = .012
    g.add(pad)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(.17, .19, .03, 28), chrome)
    collar.position.y = .073
    g.add(collar)
    const column = rounded(.15, .3, .12, .03, shellMat)
    column.position.set(0, .22, 0)
    column.castShadow = true
    g.add(column)
    const columnTop = rounded(.11, .24, .09, .025, shellMat)
    columnTop.position.set(0, .43, 0)
    columnTop.castShadow = true
    g.add(columnTop)
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .05, 18), knurl)
    knob.rotation.z = Math.PI / 2
    knob.position.set(.1, .34, 0)
    g.add(knob)
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.075, 24, 18), chrome)
    ball.position.set(0, .53, 0)
    ball.castShadow = true
    g.add(ball)
    const socket = new THREE.Mesh(new THREE.SphereGeometry(.088, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2), bezel)
    socket.position.set(0, .55, 0)
    g.add(socket)
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .22, 22), chrome)
    hinge.rotation.z = Math.PI / 2
    hinge.position.set(0, .57, 0)
    g.add(hinge)
    for (const side of [-1, 1]) {
      const jaw = rounded(.13, .16, .06, .02, bezel)
      jaw.position.set(side * .16, .05, -.28)
      g.add(jaw)
      const jawPad = rounded(.1, .12, .012, .01, rubber)
      jawPad.position.set(side * .16, .05, -.305)
      g.add(jawPad)
    }
  })

  rig('cable', [.7, .05, 0], g => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, .58, -.2),
      new THREE.Vector3(0, .35, -.6),
      new THREE.Vector3(.3, .05, -.95),
      new THREE.Vector3(.95, .03, -.75)
    ])
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 44, .022, 10), rubber)
    cable.castShadow = true
    g.add(cable)
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.024, .006, 6, 14), std('#333834', { roughness: .85 }))
      ring.position.set(0, .57 - i * .055, -.2 - i * .015)
      ring.rotation.x = Math.PI / 2
      g.add(ring)
    }
    const plug = rounded(.2, .1, .12, .02, std('#2d312e', { roughness: .55, metalness: .15 }))
    plug.position.set(1.06, .045, -.74)
    g.add(plug)
    const shield = rounded(.13, .075, .09, .015, std('#aeb4b0', { metalness: .85, roughness: .22 }))
    shield.position.set(1.19, .045, -.74)
    g.add(shield)
    for (let i = 0; i < 4; i++) {
      const contact = new THREE.Mesh(new THREE.BoxGeometry(.012, .012, .045), std('#d8b36a', { metalness: .85, roughness: .25 }))
      contact.position.set(1.255, .055 - i * .008, -.74)
      g.add(contact)
    }
  })

  rig('shell', [0, .95, 0], g => {
    const body = rounded(1.12, .34, .34, .13, shellMat)
    body.position.set(0, .64, 0)
    body.castShadow = body.receiveShadow = true
    g.add(body)
    const upper = rounded(.92, .055, .27, .05, topPlate)
    upper.position.set(0, .807, .02)
    upper.castShadow = true
    g.add(upper)
    // Two cheek plates instead of one slab: the lens barrel passes through the
    // opening between them, so the bezel can rise without slicing the optics.
    for (const side of [-1, 1]) {
      const cheek = rounded(.355, .26, .06, .04, bezel)
      cheek.position.set(side * .3525, .64, .17)
      cheek.castShadow = true
      g.add(cheek)
    }
    const seam = rounded(1.125, .012, .345, .13, std('#1b1f20', { roughness: .6 }))
    seam.position.set(0, .58, 0)
    g.add(seam)
    const ledHole = new THREE.Mesh(new THREE.CylinderGeometry(.024, .024, .012, 14), std('#202423', { roughness: .4 }))
    ledHole.rotation.x = Math.PI / 2
    ledHole.position.set(.4, .75, .2)
    g.add(ledHole)
    led = new THREE.Mesh(new THREE.SphereGeometry(.02, 14, 10), std('#4f8d6a', { emissive: '#3f9b6f', emissiveIntensity: .5 }))
    led.position.set(.4, .75, .208)
    g.add(led)
    const mic = new THREE.Mesh(new THREE.CircleGeometry(.055, 24), grilleMat)
    mic.position.set(-.34, .64, .204)
    g.add(mic)
    const micHoles = new THREE.Group()
    for (let i = 0; i < 7; i++) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .004, 6), std('#111514', { roughness: .9 }))
      hole.rotation.x = Math.PI / 2
      const angle = i / 7 * Math.PI * 2
      hole.position.set(-.34 + Math.cos(angle) * .085, .64 + Math.sin(angle) * .085, .202)
      micHoles.add(hole)
    }
    g.add(micHoles)
    shutter = new THREE.Mesh(new THREE.BoxGeometry(.34, .026, .1), bezel)
    ;(shutter as THREE.Mesh).position.set(0, .823, .03)
    g.add(shutter)
    const grip = new THREE.Mesh(new THREE.BoxGeometry(.07, .022, .05), std('#6a716d', { metalness: .6, roughness: .35 }))
    grip.position.set(.15, .84, .03)
    g.add(grip)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(.012, .05, .12), std('#171b1c', { roughness: .7 }))
        slot.position.set(side * .56, .64, -.06 + i * .08)
        g.add(slot)
      }
    }
    for (const [x, z] of [[-.44, -.17], [.44, -.17], [-.44, .14], [.44, .14]] as const) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .01, 8), chrome)
      screw.rotation.x = Math.PI / 2
      screw.position.set(x, .64, z)
      g.add(screw)
    }
  })

  rig('lens', [0, .62, .28], g => {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.15, .16, .2, 36), bezel)
    barrel.rotation.x = Math.PI / 2
    barrel.position.set(0, .64, .27)
    barrel.castShadow = true
    g.add(barrel)
    const focus = new THREE.Mesh(new THREE.CylinderGeometry(.162, .162, .055, 36), knurl)
    focus.rotation.x = Math.PI / 2
    focus.position.set(0, .64, .3)
    g.add(focus)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.155, .014, 12, 40), chrome)
    ring.position.set(0, .64, .375)
    g.add(ring)
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(.118, .118, .02, 28), std('#161a19', { roughness: .3, metalness: .4 }))
    inner.rotation.x = Math.PI / 2
    inner.position.set(0, .64, .36)
    g.add(inner)
    const element = new THREE.Mesh(new THREE.CircleGeometry(.112, 36), glass)
    element.position.set(0, .64, .377)
    g.add(element)
    const iris = new THREE.Mesh(new THREE.CircleGeometry(.046, 28), std('#070d0e', { roughness: .15, metalness: .5 }))
    iris.position.set(0, .64, .3785)
    g.add(iris)
    lensRing = focus as unknown as THREE.Mesh
  })

  rig('sensor', [0, .35, .06], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(.62, .02, .24), green)
    board.position.set(0, .6, .02)
    board.castShadow = true
    g.add(board)
    const sensor = new THREE.Mesh(new THREE.BoxGeometry(.17, .03, .15), std('#252a28', { roughness: .45 }))
    sensor.position.set(0, .62, .02)
    sensor.castShadow = true
    g.add(sensor)
    const windowMesh = new THREE.Mesh(new THREE.PlaneGeometry(.1, .08), new THREE.MeshPhysicalMaterial({
      color: '#7fa8c4', transparent: true, opacity: .55, roughness: .05, metalness: .2, clearcoat: 1
    }))
    windowMesh.rotation.x = -Math.PI / 2
    windowMesh.position.set(0, .637, .02)
    g.add(windowMesh)
    const chip = new THREE.Mesh(new THREE.BoxGeometry(.1, .025, .1), std('#1d211f', { roughness: .55 }))
    chip.position.set(.22, .62, .04)
    g.add(chip)
    const chipTop = new THREE.Mesh(new THREE.PlaneGeometry(.08, .08), new THREE.MeshStandardMaterial({ map: chipTexture('HD-1080', 'ISP'), roughness: .7 }))
    chipTop.rotation.x = -Math.PI / 2
    chipTop.position.set(.22, .633, .04)
    g.add(chipTop)
    for (const [x, z] of [[-.2, -.06], [-.2, .09], [.26, -.06]] as const) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .03, 10), std('#b9b2a0', { metalness: .5, roughness: .4 }))
      cap.position.set(x, .625, z)
      g.add(cap)
    }
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(.08, .004, .17), std('#c9a45c', { metalness: .6, roughness: .4 }))
    ribbon.position.set(-.26, .612, .02)
    g.add(ribbon)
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

  const sync = makeSync(rigs, order, (state, dt, clock) => {
    const run = testing(state.phase)
    if (led) {
      const material = led.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = run ? 1.4 + Math.sin(clock * 5) * .8 : .5
    }
    if (lensRing) lensRing.rotation.y = run ? clock * 1.6 : 0
    if (shutter) shutter.position.x += ((run ? -.2 : 0) - shutter.position.x) * Math.min(1, dt * 4)
    if (flash) {
      const material = flash.material as THREE.MeshBasicMaterial
      const pulse = run ? Math.max(0, Math.sin(clock * 1.2)) ** 6 : 0
      material.opacity = pulse * .8
    }
  })

  addContact(root, 1.35, .98, .35, .02)
  return { root, camera: new THREE.Vector3(1.9, 1.75, 2.7), target: new THREE.Vector3(0, .55, 0), rigs, picks, sync }
}

/* ---------- microphone ---------- */

function buildMic(variant: string, order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const bodyMat = physical('#3c4140', .34, .5, .28)
  const darkMat = std('#242827', { roughness: .5, metalness: .25 })
  const chrome = std('#b2b8b5', { metalness: .92, roughness: .18 })
  const green = std('#2f6b52', { roughness: .5, metalness: .08, map: pcbTexture() })
  const grilleMaps = grilleTextures()
  const grilleMat = std('#9ba19c', { metalness: .82, roughness: .34, map: grilleMaps.map, bumpMap: grilleMaps.bump, bumpScale: .015 })
  let led: THREE.Mesh | null = null
  let bars: THREE.Mesh[] = []

  const base = new THREE.Mesh(new THREE.CylinderGeometry(.24, .27, .05, 32), darkMat)
  base.position.y = .025
  base.castShadow = base.receiveShadow = true
  root.add(base)
  const basePad = new THREE.Mesh(new THREE.CylinderGeometry(.255, .258, .014, 32), std('#1b1f1d', { roughness: .92 }))
  basePad.position.y = .006
  root.add(basePad)
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(.235, .008, 8, 36), chrome)
  baseRing.rotation.x = Math.PI / 2
  baseRing.position.y = .052
  root.add(baseRing)

  rig('grille', [0, .8, 0], g => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(.2, 44, 28, 0, Math.PI * 2, 0, Math.PI / 2), grilleMat)
    mesh.position.y = 1.08
    mesh.castShadow = true
    g.add(mesh)
    const cap = new THREE.Mesh(new THREE.CircleGeometry(.055, 28), chrome)
    cap.rotation.x = -Math.PI / 2
    cap.position.y = 1.282
    g.add(cap)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.198, .008, 8, 40), chrome)
    rim.rotation.x = Math.PI / 2
    rim.position.y = 1.081
    g.add(rim)
    const band = new THREE.Mesh(new THREE.CylinderGeometry(.206, .206, .035, 36), chrome)
    band.position.y = 1.005
    g.add(band)
    const seam = new THREE.Mesh(new THREE.TorusGeometry(.203, .004, 6, 40), std('#5a605d', { metalness: .6, roughness: .4 }))
    seam.rotation.x = Math.PI / 2
    seam.position.y = 1.135
    g.add(seam)
  })

  rig('shell', [-.6, .05, -.12], g => {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(.2, .17, .82, 32), bodyMat)
    body.position.y = .62
    body.castShadow = body.receiveShadow = true
    g.add(body)
    for (const y of [.35, .62, .9]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.196, .011, 10, 32), chrome)
      ring.rotation.x = Math.PI / 2
      ring.position.y = y
      g.add(ring)
    }
    const seam = new THREE.Mesh(new THREE.CylinderGeometry(.202, .202, .006, 32), std('#202522', { roughness: .6, metalness: .3 }))
    seam.position.y = .52
    g.add(seam)
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(.2, .075), new THREE.MeshStandardMaterial({
      map: badgeTexture(variant === 'dynamic' ? 'DYNAMIC' : 'CONDENSER', variant === 'dynamic' ? 'DM-10 · 600 Ω' : 'CM-20 · 48 V', '#d86231'),
      roughness: .65
    }))
    badge.position.set(0, .73, .198)
    g.add(badge)
    const switchPlate = new THREE.Mesh(new THREE.BoxGeometry(.09, .035, .05), std('#b6bcb8', { metalness: .7, roughness: .3 }))
    switchPlate.position.set(.17, .72, .06)
    g.add(switchPlate)
    const toggle = new THREE.Mesh(new THREE.BoxGeometry(.04, .022, .03), std('#d8d3c4', { roughness: .5 }))
    toggle.position.set(.17, .742, .062)
    g.add(toggle)
    led = new THREE.Mesh(new THREE.SphereGeometry(.017, 12, 10), std('#d7683f', { emissive: '#d86231', emissiveIntensity: .5 }))
    led.position.set(.17, .69, .115)
    g.add(led)
    for (let i = 0; i < 4; i++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(.07, .008, .012), std('#1b1f1d', { roughness: .7 }))
      vent.position.set(-.17, .3 + i * .028, .11)
      g.add(vent)
    }
  })

  rig('capsule', [0, .5, .3], g => {
    const capsule = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, .22, 28), darkMat)
    capsule.position.y = .72
    capsule.castShadow = true
    g.add(capsule)
    if (variant === 'dynamic') {
      const magnet = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .085, 28), std('#555a56', { metalness: .7, roughness: .35 }))
      magnet.position.y = .665
      g.add(magnet)
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.085, .085, .02, 24), chrome)
      pole.position.y = .715
      g.add(pole)
      for (let i = 0; i < 4; i++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(.092, .006, 8, 28), std('#b5854f', { metalness: .85, roughness: .28 }))
        coil.rotation.x = Math.PI / 2
        coil.position.y = .61 + i * .022
        g.add(coil)
      }
      const diaphragm = new THREE.Mesh(new THREE.SphereGeometry(.101, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), std('#d8d3c4', { roughness: .5, metalness: .05 }))
      diaphragm.scale.y = .22
      diaphragm.position.y = .742
      g.add(diaphragm)
      const surround = new THREE.Mesh(new THREE.TorusGeometry(.098, .008, 8, 30), std('#9c9687', { roughness: .6 }))
      surround.rotation.x = Math.PI / 2
      surround.position.y = .743
      g.add(surround)
    } else {
      const backplate = new THREE.Mesh(new THREE.CylinderGeometry(.104, .104, .008, 28), std('#c9b98a', { metalness: .8, roughness: .25 }))
      backplate.position.y = .69
      g.add(backplate)
      const backHoles = new THREE.Mesh(new THREE.CircleGeometry(.096, 28), new THREE.MeshStandardMaterial({
        map: grilleMaps.map, metalness: .8, roughness: .3
      }))
      backHoles.rotation.x = -Math.PI / 2
      backHoles.position.y = .695
      g.add(backHoles)
      const spacer = new THREE.Mesh(new THREE.TorusGeometry(.092, .007, 8, 28), chrome)
      spacer.rotation.x = Math.PI / 2
      spacer.position.y = .72
      g.add(spacer)
      const diaphragm = new THREE.Mesh(new THREE.CircleGeometry(.093, 32), new THREE.MeshPhysicalMaterial({
        color: '#d8b76a', metalness: .65, roughness: .3, transparent: true, opacity: .72,
        clearcoat: 1, clearcoatRoughness: .2, side: THREE.DoubleSide
      }))
      diaphragm.rotation.x = -Math.PI / 2
      diaphragm.position.y = .755
      g.add(diaphragm)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.104, .008, 8, 30), std('#c9b98a', { metalness: .8, roughness: .25 }))
      ring.rotation.x = Math.PI / 2
      ring.position.y = .757
      g.add(ring)
    }
    for (const [x, z, color] of [[-.05, .04, '#b2483a'], [.05, .04, '#2f3c35']] as const) {
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, .14, 6), std(color, { roughness: .8 }))
      wire.position.set(x, .6, z)
      g.add(wire)
    }
  })

  rig('pcb', [.55, .4, 0], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(.16, .012, .32), green)
    board.position.y = .52
    board.castShadow = true
    g.add(board)
    const chip = new THREE.Mesh(new THREE.BoxGeometry(.08, .02, .08), std('#1f231f', { roughness: .55 }))
    chip.position.set(0, .536, .06)
    g.add(chip)
    const chipTop = new THREE.Mesh(new THREE.PlaneGeometry(.065, .065), new THREE.MeshStandardMaterial({ map: chipTexture('MX-2', 'PREAMP'), roughness: .7 }))
    chipTop.rotation.x = -Math.PI / 2
    chipTop.position.set(0, .547, .06)
    g.add(chipTop)
    const trimmer = new THREE.Mesh(new THREE.CylinderGeometry(.026, .026, .02, 14), std('#8e9188', { metalness: .55, roughness: .35 }))
    trimmer.position.set(.04, .537, -.09)
    g.add(trimmer)
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(.024, .024, .055, 14), std('#3a4a52', { metalness: .45, roughness: .4 }))
    cap.position.set(-.045, .55, -.03)
    g.add(cap)
    const connector = new THREE.Mesh(new THREE.BoxGeometry(.05, .03, .05), std('#d8d3c4', { roughness: .55 }))
    connector.position.set(0, .54, -.14)
    g.add(connector)
  })

  rig('connector', [0, .02, .62], g => {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .16, 24), chrome)
    housing.position.y = .12
    housing.castShadow = true
    g.add(housing)
    const insert = new THREE.Mesh(new THREE.CylinderGeometry(.095, .095, .03, 24), std('#1d211f', { roughness: .55 }))
    insert.position.y = .21
    g.add(insert)
    for (let i = 0; i < 3; i++) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .05, 10), std('#d2b071', { metalness: .88, roughness: .22 }))
      const angle = i / 3 * Math.PI * 2 + Math.PI / 2
      pin.position.set(Math.cos(angle) * .045, .235, Math.sin(angle) * .045)
      g.add(pin)
    }
    const lock = new THREE.Mesh(new THREE.BoxGeometry(.03, .06, .05), chrome)
    lock.position.set(.115, .14, 0)
    g.add(lock)
    const collar = new THREE.Mesh(new THREE.TorusGeometry(.105, .008, 8, 28), std('#8d938f', { metalness: .7, roughness: .35 }))
    collar.rotation.x = Math.PI / 2
    collar.position.y = .045
    g.add(collar)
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

  const sync = makeSync(rigs, order, (state, dt, clock) => {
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

  addContact(root, .76, .76, .36, 0)
  return { root, camera: new THREE.Vector3(1.9, 1.8, 2.5), target: new THREE.Vector3(0, .72, 0), rigs, picks, sync }
}

/* ---------- hard drive ---------- */

function buildHdd(order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const cast = std('#7d837f', { metalness: .6, roughness: .42, map: brushedTexture('#8b918d', [3, 2]) })
  const castDark = std('#636966', { metalness: .55, roughness: .48, map: brushedTexture('#707672', [3, 2]) })
  const chrome = std('#c2c7c3', { metalness: .95, roughness: .14 })
  const platterMat = std('#c3c9c3', { metalness: .96, roughness: .1, map: platterTexture() })
  const green = std('#2f6b52', { roughness: .5, metalness: .08, map: pcbTexture() })
  const rubber = std('#2a2e2a', { roughness: .92, map: grainTexture('#2a2e2a', .18, .04, [2, 2]) })
  const screwMat = std('#4a4f4b', { metalness: .6, roughness: .36 })
  const torx = torxGeometry()
  let platters: THREE.Group | null = null
  let actuator: THREE.Group | null = null
  let pcbLed: THREE.Mesh | null = null

  const floor = rounded(1.98, .055, 1.34, .05, castDark)
  floor.position.y = .0825
  root.add(floor)
  for (const side of [-1, 1]) {
    const wallX = rounded(.1, .24, 1.34, .035, castDark)
    wallX.position.set(side * .94, .215, 0)
    root.add(wallX)
    const wallZ = rounded(1.78, .24, .1, .035, castDark)
    wallZ.position.set(0, .215, side * .62)
    root.add(wallZ)
  }
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(.245, .255, .04, 36), castDark)
  pedestal.position.set(-.15, .13, -.05)
  pedestal.receiveShadow = true
  root.add(pedestal)
  for (const [x, z] of [[-.88, -.58], [.88, -.58], [-.88, .58], [.88, .58]] as const) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(.07, .075, .04, 18), rubber)
    foot.position.set(x, .025, z)
    foot.castShadow = true
    root.add(foot)
  }
  // The seal runs around the rim only: the cavity stays open, so the platters
  // and the actuator can leave through the top without cutting a cover plate.
  const gasketMat = std('#333834', { roughness: .8 })
  for (const side of [-1, 1]) {
    const sealX = rounded(1.96, .014, .05, .006, gasketMat)
    sealX.position.set(0, .338, side * .645)
    root.add(sealX)
    const sealZ = rounded(.05, .014, 1.24, .006, gasketMat)
    sealZ.position.set(side * .955, .338, 0)
    root.add(sealZ)
  }
  for (let i = 0; i < 5; i++) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(.05, .09, .012), std('#3d423f', { roughness: .7 }))
    vent.position.set(-.6 + i * .3, .21, -.677)
    root.add(vent)
  }

  rig('lid', [0, 1.25, 0], g => {
    const lid = rounded(1.98, .07, 1.34, .06, cast)
    lid.position.y = .35
    lid.castShadow = lid.receiveShadow = true
    g.add(lid)
    const stamp = rounded(1.84, .012, 1.2, .05, std('#8a908c', { metalness: .6, roughness: .36, map: brushedTexture('#959b97', [4, 2]) }))
    stamp.position.y = .387
    g.add(stamp)
    for (const [x, z] of [[-.82, -.52], [.82, -.52], [-.82, .52], [.82, .52], [0, .58], [0, -.58]] as const) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(.036, .036, .022, 14), screwMat)
      screw.position.set(x, .392, z)
      g.add(screw)
      const star = new THREE.Mesh(torx, chrome)
      star.rotation.x = -Math.PI / 2
      star.position.set(x, .404, z)
      g.add(star)
    }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.04, .5), new THREE.MeshStandardMaterial({
      map: labelTexture('#c8a15f', 'HDD 3,5″ · 1 TB', ['SATA III · 7200 rpm', 'Серія LX · 3,5 дюйма', 'Не відкривати: пил шкодить']),
      roughness: .82, polygonOffset: true, polygonOffsetFactor: -1
    }))
    label.rotation.x = -Math.PI / 2
    label.position.set(-.18, .395, .03)
    g.add(label)
    const seal = new THREE.Mesh(new THREE.PlaneGeometry(.24, .16), new THREE.MeshStandardMaterial({
      map: labelTexture('#8fac93', 'WARRANTY', ['SEAL · 2024']),
      roughness: .85, polygonOffset: true, polygonOffsetFactor: -1
    }))
    seal.rotation.x = -Math.PI / 2
    seal.position.set(.64, .395, -.34)
    g.add(seal)
    const breather = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, .01, 16), std('#3a3f3b', { metalness: .5, roughness: .5 }))
    breather.position.set(.52, .395, .44)
    g.add(breather)
    const filter = new THREE.Mesh(new THREE.CircleGeometry(.018, 14), std('#ded7c5', { roughness: .9 }))
    filter.rotation.x = -Math.PI / 2
    filter.position.set(.52, .402, .44)
    g.add(filter)
    const warn = new THREE.Mesh(new THREE.PlaneGeometry(.17, .17), new THREE.MeshStandardMaterial({
      map: warningTexture(), transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -1
    }))
    warn.rotation.x = -Math.PI / 2
    warn.rotation.z = -.1
    warn.position.set(.78, .396, .18)
    g.add(warn)
  })

  rig('platters', [0, .85, 0], g => {
    const disc = new THREE.Group()
    const plate1 = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .022, 64), platterMat)
    plate1.position.y = .032
    plate1.castShadow = true
    disc.add(plate1)
    const plate2 = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .022, 64), platterMat)
    plate2.position.y = .075
    plate2.castShadow = true
    disc.add(plate2)
    const spacer = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .05, 28), castDark)
    spacer.position.y = .055
    disc.add(spacer)
    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(.135, .135, .022, 28), chrome)
    clamp.position.y = .101
    disc.add(clamp)
    for (let i = 0; i < 6; i++) {
      const angle = i / 6 * Math.PI * 2
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .01, 8), screwMat)
      screw.position.set(Math.cos(angle) * .095, .113, Math.sin(angle) * .095)
      disc.add(screw)
    }
    disc.position.set(-.15, .19, -.05)
    g.add(disc)
    platters = disc
  })

  rig('actuator', [.8, 1, .35], g => {
    const arm = new THREE.Group()
    const pivot = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .1, 28), castDark)
    pivot.position.y = .03
    pivot.castShadow = true
    arm.add(pivot)
    const bearing = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .11, 20), chrome)
    bearing.position.y = .04
    arm.add(bearing)
    const beam = new THREE.Mesh(new THREE.BoxGeometry(.82, .03, .1), chrome)
    beam.position.set(-.34, .07, .04)
    beam.castShadow = true
    arm.add(beam)
    const head = new THREE.Mesh(new THREE.BoxGeometry(.09, .045, .08), std('#3c4240', { metalness: .5, roughness: .35 }))
    head.position.set(-.78, .055, .06)
    arm.add(head)
    const headTip = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .012, 12), std('#d8d3c4', { metalness: .8, roughness: .18 }))
    headTip.position.set(-.78, .034, .06)
    arm.add(headTip)
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .05, 18), std('#b5854f', { metalness: .8, roughness: .28 }))
    coil.position.set(-.53, .09, .02)
    arm.add(coil)
    const magnet = new THREE.Mesh(new THREE.BoxGeometry(.26, .08, .2), std('#4b504c', { metalness: .65, roughness: .32 }))
    magnet.position.set(.18, .05, .27)
    arm.add(magnet)
    const magnetTop = new THREE.Mesh(new THREE.BoxGeometry(.2, .012, .14), chrome)
    magnetTop.position.set(.18, .096, .27)
    arm.add(magnetTop)
    const flex = new THREE.Mesh(new THREE.BoxGeometry(.28, .006, .09), std('#b9975b', { metalness: .6, roughness: .4 }))
    flex.position.set(-.1, .105, -.08)
    flex.rotation.y = -.22
    arm.add(flex)
    const preamp = new THREE.Mesh(new THREE.BoxGeometry(.055, .018, .055), std('#1f231f', { roughness: .55 }))
    preamp.position.set(.05, .12, .1)
    arm.add(preamp)
    arm.position.set(.44, .25, .12)
    arm.rotation.y = -.35
    g.add(arm)
    actuator = arm
  })

  rig('spindle', [0, .35, 0], g => {
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(.2, .22, .12, 32), cast)
    motor.position.set(-.15, .19, -.05)
    motor.castShadow = true
    g.add(motor)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, .03, 28), chrome)
    collar.position.set(-.15, .255, -.05)
    g.add(collar)
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .09, 24), chrome)
    hub.position.set(-.15, .275, -.05)
    g.add(hub)
    for (let i = 0; i < 3; i++) {
      const angle = i / 3 * Math.PI * 2
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .012, 8), screwMat)
      screw.position.set(-.15 + Math.cos(angle) * .06, .322, -.05 + Math.sin(angle) * .06)
      g.add(screw)
    }
  })

  rig('pcb', [0, 0, .85], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, .025, 1.05), green)
    board.position.y = .027
    board.castShadow = true
    g.add(board)
    for (const [x, z, w, d, label] of [
      [-.35, .1, .26, .26, 'CTRL'], [.15, -.18, .2, .18, 'DRAM'], [.48, .16, .16, .16, 'VCM']
    ] as const) {
      const chip = new THREE.Mesh(new THREE.BoxGeometry(w, .04, d), std('#1f231f', { roughness: .55 }))
      chip.position.set(x, .05, z)
      chip.castShadow = true
      g.add(chip)
      const top = new THREE.Mesh(new THREE.PlaneGeometry(w * .8, d * .8), new THREE.MeshStandardMaterial({ map: chipTexture(label, 'LX-HDD'), roughness: .7 }))
      top.rotation.x = -Math.PI / 2
      top.position.set(x, .071, z)
      g.add(top)
    }
    for (const [x, z] of [[-.62, -.32], [-.5, -.4], [.02, .38], [.32, .34]] as const) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.034, .034, .07, 14), std('#2f4a55', { metalness: .55, roughness: .35 }))
      cap.position.set(x, .065, z)
      g.add(cap)
    }
    const inductor = new THREE.Mesh(new THREE.BoxGeometry(.11, .04, .11), std('#4a4f4b', { roughness: .5 }))
    inductor.position.set(.44, .05, -.34)
    g.add(inductor)
    const sata = new THREE.Mesh(new THREE.BoxGeometry(.38, .09, .14), std('#2c302c', { roughness: .55, metalness: .2 }))
    sata.position.set(.58, .065, -.56)
    g.add(sata)
    const sataShield = new THREE.Mesh(new THREE.BoxGeometry(.4, .01, .16), chrome)
    sataShield.position.set(.58, .113, -.56)
    g.add(sataShield)
    const power = new THREE.Mesh(new THREE.BoxGeometry(.34, .07, .1), std('#2c302c', { roughness: .55, metalness: .2 }))
    power.position.set(.58, .06, -.68)
    g.add(power)
    for (let i = 0; i < 7; i++) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(.012, .018, .05), std('#d2b071', { metalness: .85, roughness: .25 }))
      pin.position.set(.45 + i * .022, .083, -.56)
      g.add(pin)
    }
    for (let i = 0; i < 5; i++) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(.014, .02, .06), std('#d2b071', { metalness: .85, roughness: .25 }))
      pin.position.set(.46 + i * .058, .078, -.69)
      g.add(pin)
    }
    for (const [x, z] of [[-.7, -.44], [.7, -.44], [-.7, .44], [.7, .44]] as const) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .012, 8), screwMat)
      screw.position.set(x, .073, z)
      g.add(screw)
    }
    pcbLed = new THREE.Mesh(new THREE.SphereGeometry(.018, 12, 10), std('#7fb98a', { emissive: '#79c48e', emissiveIntensity: .5 }))
    pcbLed.position.set(-.62, .07, .3)
    g.add(pcbLed)
    // The board hangs just below the casting; lift the assembled group so the
    // exploded board rests on the bench instead of sinking into the mat.
    for (const child of g.children) child.position.y += .014
  })

  const sync = makeSync(rigs, order, (state, dt, clock) => {
    const run = testing(state.phase)
    if (platters) platters.rotation.y = run ? clock * 9 : 0
    if (actuator) actuator.rotation.y = -.35 + (run ? Math.sin(clock * 2.2) * .16 : 0)
    if (pcbLed) {
      const material = pcbLed.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = run ? 1.4 + Math.sin(clock * 6) * .9 : .5
    }
    void dt
  })

  addContact(root, 2.2, 1.55, .38, .02)
  return { root, camera: new THREE.Vector3(2.4, 2.15, 2.75), target: new THREE.Vector3(0, .25, 0), rigs, picks, sync }
}

/* ---------- solid state drive ---------- */

function buildSsd(variant: string, order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const shellMat = std('#5b615e', { metalness: .62, roughness: .4, map: brushedTexture('#6a706c', [4, 2]) })
  const shellDark = std('#474d49', { metalness: .55, roughness: .48, map: brushedTexture('#555b57', [4, 2]) })
  const dark = std('#2b302c', { roughness: .55, metalness: .2 })
  const green = std('#2f6b52', { roughness: .5, metalness: .08, map: pcbTexture() })
  const chipMat = std('#20241f', { roughness: .5, metalness: .1 })
  const gold = std('#d0a95f', { metalness: .88, roughness: .27 })
  const screwMat = std('#41463f', { metalness: .6, roughness: .36 })
  const torx = torxGeometry()
  let leds: THREE.Mesh[] = []

  const base = rounded(1.08, .07, .74, .03, shellMat)
  base.position.y = .035
  base.receiveShadow = true
  root.add(base)
  const foot = new THREE.Mesh(new THREE.BoxGeometry(.9, .016, .6), std('#242925', { roughness: .85 }))
  foot.position.y = .078
  root.add(foot)
  const gasket = rounded(1.06, .008, .72, .028, std('#333834', { roughness: .8 }))
  gasket.position.y = .177
  root.add(gasket)

  rig('cables', [-.9, .34, .55], g => {
    const dataMat = std('#8d3830', { roughness: .78 })
    const powerMat = std('#2b2e2b', { roughness: .8 })
    const dataCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-.58, .11, .04),
      new THREE.Vector3(-.86, .12, .18),
      new THREE.Vector3(-1.16, .075, .4)
    ])
    const powerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-.58, .11, -.2),
      new THREE.Vector3(-.9, .1, -.38),
      new THREE.Vector3(-1.2, .06, -.58)
    ])
    const data = new THREE.Mesh(new THREE.TubeGeometry(dataCurve, 22, .022, 8), dataMat)
    data.castShadow = true
    g.add(data)
    const power = new THREE.Mesh(new THREE.TubeGeometry(powerCurve, 22, .026, 8), powerMat)
    power.castShadow = true
    g.add(power)
    const sata = rounded(.15, .08, .13, .01, std('#c4b99b', { roughness: .6 }))
    sata.position.set(-.6, .11, .04)
    g.add(sata)
    const powerPlug = rounded(.15, .07, .15, .01, std('#c4b99b', { roughness: .6 }))
    powerPlug.position.set(-.6, .11, -.2)
    g.add(powerPlug)
    for (let i = 0; i < 4; i++) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(.012, .016, .05), std('#d2b071', { metalness: .8, roughness: .3 }))
      pin.position.set(-.62, .11, -.17 + i * .022)
      g.add(pin)
    }
  })

  rig('lid', [0, .95, 0], g => {
    const lid = rounded(1.1, .05, .75, .03, shellMat)
    lid.position.y = .215
    lid.castShadow = lid.receiveShadow = true
    g.add(lid)
    const stamp = rounded(.98, .008, .64, .025, std('#666c68', { metalness: .6, roughness: .36, map: brushedTexture('#737975', [4, 2]) }))
    stamp.position.y = .243
    g.add(stamp)
    for (const side of [-1, 1]) {
      if (side < 0) {
        // Cut-out for the SATA port: the left end wall splits around the
        // connector instead of running through it when the lid is lifted.
        for (const zc of [-.3075, .3075]) {
          const wallX = new THREE.Mesh(new THREE.BoxGeometry(.03, .14, .135), shellDark)
          wallX.position.set(-.535, .17, zc)
          wallX.castShadow = true
          g.add(wallX)
        }
      } else {
        const wallX = new THREE.Mesh(new THREE.BoxGeometry(.03, .14, .75), shellDark)
        wallX.position.set(.535, .17, 0)
        wallX.castShadow = true
        g.add(wallX)
      }
      const wallZ = new THREE.Mesh(new THREE.BoxGeometry(1.1, .14, .03), shellDark)
      wallZ.position.set(0, .17, side * .36)
      g.add(wallZ)
    }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.74, .4), new THREE.MeshStandardMaterial({
      map: labelTexture('#8fac93', variant === 'sata25' ? 'SSD 2,5″ · 500 GB' : 'SSD 2,5″', ['SATA III · 6 Гбіт/с', 'NAND 3D · серія LX', 'Не кидати: дані цінні']),
      roughness: .82, polygonOffset: true, polygonOffsetFactor: -1
    }))
    label.rotation.x = -Math.PI / 2
    label.position.set(-.08, .249, .02)
    g.add(label)
    const seal = new THREE.Mesh(new THREE.CircleGeometry(.045, 18), std('#c8a15f', { roughness: .7 }))
    seal.rotation.x = -Math.PI / 2
    seal.position.set(.42, .248, -.28)
    g.add(seal)
    for (const [x, z] of [[-.46, -.3], [.46, -.3], [-.46, .3], [.46, .3]] as const) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(.026, .026, .014, 12), screwMat)
      screw.position.set(x, .247, z)
      g.add(screw)
      const star = new THREE.Mesh(torx, std('#b8bdb8', { metalness: .8, roughness: .3 }))
      star.scale.setScalar(.55)
      star.rotation.x = -Math.PI / 2
      star.position.set(x, .256, z)
      g.add(star)
    }
  })

  rig('pcb', [0, .35, 0], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(.98, .022, .64), green)
    board.position.y = .1
    board.castShadow = true
    g.add(board)
    for (let i = 0; i < 6; i++) {
      const trace = new THREE.Mesh(new THREE.BoxGeometry(.5, .004, .008), std('#c9a45c', { metalness: .55, roughness: .4, transparent: true, opacity: .55 }))
      trace.position.set(-.1 + (i % 2) * .1, .113, -.26 + i * .1)
      g.add(trace)
    }
    for (const [x, z] of [[-.4, -.24], [.4, -.24], [-.4, .24], [.4, .24]] as const) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, .01, 14), std('#c9a45c', { metalness: .7, roughness: .35 }))
      hole.position.set(x, .114, z)
      g.add(hole)
    }
    const pad = new THREE.Mesh(new THREE.BoxGeometry(.34, .004, .22), std('#3a4a3f', { roughness: .7 }))
    pad.position.set(-.22, .113, 0)
    g.add(pad)
  })

  rig('nand', [0, .62, .4], g => {
    for (const [x, z, label] of [[-.3, -.16, 'NAND'], [-.3, .16, 'NAND'], [.02, -.16, 'NAND'], [.02, .16, 'NAND']] as const) {
      const chip = new THREE.Mesh(new RoundedBoxGeometry(.24, .05, .22, 2, .008), chipMat)
      chip.position.set(x, .14, z)
      chip.castShadow = true
      g.add(chip)
      const top = new THREE.Mesh(new THREE.PlaneGeometry(.18, .15), new THREE.MeshStandardMaterial({
        map: chipTexture(label, '128G · 3D'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
      }))
      top.rotation.x = -Math.PI / 2
      top.position.set(x, .166, z)
      g.add(top)
      const notch = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .052, 8), std('#3a3f3a', { roughness: .7 }))
      notch.position.set(x - .1, .14, z - .09)
      g.add(notch)
    }
    for (const [x, z] of [[-.08, -.02], [-.1, .26], [.14, .3]] as const) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .022, 8), std('#b9b2a0', { metalness: .5, roughness: .4 }))
      cap.position.set(x, .125, z)
      g.add(cap)
    }
  })

  rig('controller', [0, .62, -.4], g => {
    const chip = new THREE.Mesh(new RoundedBoxGeometry(.26, .055, .26, 2, .009), chipMat)
    chip.position.set(.3, .14, 0)
    chip.castShadow = true
    g.add(chip)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.2, .2), new THREE.MeshStandardMaterial({
      map: chipTexture('LX-500', '8 CH · SATA'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
    }))
    top.rotation.x = -Math.PI / 2
    top.position.set(.3, .169, 0)
    g.add(top)
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .056, 10), std('#4a504a', { roughness: .5 }))
    dot.position.set(.3, .14, -.1)
    g.add(dot)
    const dram = new THREE.Mesh(new THREE.BoxGeometry(.13, .035, .09), chipMat)
    dram.position.set(.12, .13, -.24)
    g.add(dram)
    const led = new THREE.Mesh(new THREE.BoxGeometry(.02, .012, .02), std('#8fd0a0', { emissive: '#7acf93', emissiveIntensity: .6 }))
    led.position.set(.44, .17, .1)
    g.add(led)
    leds.push(led)
    for (const [x, z] of [[.1, .22], [.18, .18]] as const) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .02, 8), std('#b9b2a0', { metalness: .5, roughness: .4 }))
      cap.position.set(x, .125, z)
      g.add(cap)
    }
  })

  rig('connector', [-.8, .16, 0], g => {
    const block = new THREE.Mesh(new THREE.BoxGeometry(.16, .12, .42), dark)
    block.position.set(-.52, .11, 0)
    block.castShadow = true
    g.add(block)
    const divider = new THREE.Mesh(new THREE.BoxGeometry(.17, .1, .03), std('#41463f', { metalness: .5, roughness: .45 }))
    divider.position.set(-.52, .11, -.06)
    g.add(divider)
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(.1, .018, .22), gold)
    tongue.position.set(-.6, .11, .09)
    g.add(tongue)
    const power = new THREE.Mesh(new THREE.BoxGeometry(.1, .018, .13), gold)
    power.position.set(-.6, .11, -.22)
    g.add(power)
    for (let i = 0; i < 7; i++) {
      const contact = new THREE.Mesh(new THREE.BoxGeometry(.008, .008, .03), std('#8a6c33', { metalness: .85, roughness: .3 }))
      contact.position.set(-.6, .121, .02 + i * .026)
      g.add(contact)
    }
    const shield = new THREE.Mesh(new THREE.BoxGeometry(.17, .09, .02), std('#9aa09b', { metalness: .8, roughness: .3 }))
    shield.position.set(-.52, .11, .215)
    g.add(shield)
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.13, .06), new THREE.MeshStandardMaterial({ map: chipTexture('SATA', 'III · 6G'), roughness: .8 }))
    label.rotation.y = Math.PI / 2
    label.position.set(-.439, .115, -.06)
    g.add(label)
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

  const sync = makeSync(rigs, order, (state, dt, clock) => {
    const run = testing(state.phase)
    activity.visible = run
    leds.forEach((led, index) => {
      const material = led.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = run ? 1.5 * (Math.sin(clock * 9 + index * 1.7) > .1 ? 1 : .05) : .5
    })
    void dt
  })

  addContact(root, 1.3, .95, .36, 0)
  return { root, camera: new THREE.Vector3(1.95, 1.7, 2.4), target: new THREE.Vector3(0, .15, 0), rigs, picks, sync }
}

/* ---------- memory: RAM modules ---------- */

const ramLabel = (title: string, spec: string, accent: string) =>
  new THREE.MeshStandardMaterial({
    map: labelTexture(accent, title, [spec, 'Серія LX · DDR', 'Не торкатися контактів']),
    roughness: .82, polygonOffset: true, polygonOffsetFactor: -1
  })

function buildRam(variant: string, order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const ddr5 = variant === 'ddr5'
  const notch = ddr5 ? .18 : -.16
  const boardMat = std('#1d3f2e', { roughness: .58, metalness: .08, map: pcbTexture() })
  const moduleMat = std('#18382a', { roughness: .55, metalness: .1, map: pcbTexture() })
  const slotMat = std('#191d1a', { roughness: .62, metalness: .08 })
  const chipMat = std('#1c211d', { roughness: .5, metalness: .12 })
  const gold = std('#d0a95f', { metalness: .9, roughness: .24 })
  const latchMat = physical('#e7e1d1', .52, .02, .18)
  const screwMat = std('#4b504b', { metalness: .65, roughness: .34 })
  const traceMat = std('#c7a25a', { metalness: .5, roughness: .4, transparent: true, opacity: .45 })

  const board = rounded(2.8, .09, 1.55, .035, boardMat)
  board.position.y = .045
  board.receiveShadow = true
  root.add(board)
  for (const [x, z] of [[-1.24, -.66], [1.24, -.66], [-1.24, .66], [1.24, .66]] as const) {
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .012, 18), gold)
    hole.position.set(x, .096, z)
    root.add(hole)
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(.026, .026, .014, 12), screwMat)
    screw.position.set(x, .104, z)
    root.add(screw)
  }
  for (let i = 0; i < 12; i++) {
    const trace = new THREE.Mesh(new THREE.BoxGeometry(.12 + (i % 3) * .08, .004, .012), traceMat)
    trace.position.set(-1.0 + (i % 4) * .55, .094, -.28 + Math.floor(i / 4) * .3)
    root.add(trace)
  }
  const stripZ = [-.36, .36]
  stripZ.forEach((z, index) => {
    const slot = rounded(2.22, .17, .16, .014, slotMat)
    slot.position.set(0, .135, z)
    root.add(slot)
    const key = new THREE.Mesh(new THREE.BoxGeometry(.07, .055, .17), slotMat)
    key.position.set(notch, .205, z)
    root.add(key)
    for (const side of [-1, 1]) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(.9, .008, .022), gold)
      pin.position.set(side * .55, .224, z)
      root.add(pin)
    }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.24, .11), new THREE.MeshStandardMaterial({
      map: chipTexture(index === 0 ? 'A1' : 'B1', index === 0 ? 'CHANNEL A' : 'CHANNEL B'),
      roughness: .76, polygonOffset: true, polygonOffsetFactor: -1
    }))
    label.rotation.x = -Math.PI / 2
    label.position.set(0, .094, z + (index === 0 ? -.24 : .24))
    root.add(label)
  })
  const dual = new THREE.Mesh(new THREE.PlaneGeometry(1.05, .15), new THREE.MeshStandardMaterial({
    map: labelTexture('#b04a22', 'DUAL CHANNEL', ['A1 + B1 · шина ширша вдвічі']),
    roughness: .78, polygonOffset: true, polygonOffsetFactor: -1
  }))
  dual.rotation.x = -Math.PI / 2
  dual.position.set(0, .095, .62)
  root.add(dual)
  const powerLed = new THREE.Mesh(new THREE.BoxGeometry(.05, .018, .05), std('#d6b36a', {
    emissive: '#d9a13d', emissiveIntensity: .5, roughness: .35
  }))
  powerLed.position.set(-1.18, .099, .56)
  root.add(powerLed)

  const moduleLabels: THREE.Mesh[] = []
  const buildModule = (id: string, z: number) => rig(id, [0, z < 0 ? .82 : 1.02, 0], g => {
    const pcb = rounded(1.85, .95, .045, .008, moduleMat)
    pcb.position.set(0, .6, z)
    pcb.castShadow = pcb.receiveShadow = true
    g.add(pcb)
    const gap = .11
    const leftEnd = notch - gap / 2
    const rightStart = notch + gap / 2
    const contacts: THREE.BufferGeometry[] = [
      placedGeometry(new THREE.BoxGeometry(leftEnd + .925, .07, .055), new THREE.Vector3((leftEnd - .925) / 2, .145, z)),
      placedGeometry(new THREE.BoxGeometry(.925 - rightStart, .07, .055), new THREE.Vector3((rightStart + .925) / 2, .145, z))
    ]
    mergeInto(g, contacts, gold, true)
    for (const side of [-1, 1]) {
      const notchEdge = new THREE.Mesh(new THREE.BoxGeometry(.012, .07, .05), std('#101511', { roughness: .7 }))
      notchEdge.position.set(notch + side * (gap / 2 + .004), .145, z)
      g.add(notchEdge)
    }
    const chips: THREE.BufferGeometry[] = []
    const chipGeo = new RoundedBoxGeometry(.17, .14, .024, 2, .008)
    for (let i = 0; i < 8; i++) {
      chips.push(placedGeometry(chipGeo, new THREE.Vector3(-.77 + i * .22, .58, z + .034)))
      if (i % 2 === (z < 0 ? 0 : 1)) chips.push(placedGeometry(chipGeo, new THREE.Vector3(-.77 + i * .22, .58, z - .034)))
    }
    mergeInto(g, chips, chipMat, true)
    chipGeo.dispose()
    if (ddr5) {
      const pmic = new RoundedBoxGeometry(.2, .12, .03, 2, .006)
      const pmicMesh = new THREE.Mesh(pmic, chipMat)
      pmicMesh.position.set(.52, .26, z + .038)
      g.add(pmicMesh)
      for (const x of [.35, .7]) {
        const coil = new THREE.Mesh(new THREE.BoxGeometry(.1, .075, .055), std('#4b504b', { metalness: .5, roughness: .4 }))
        coil.position.set(x, .25, z + .04)
        g.add(coil)
      }
    }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.82, .27), ramLabel(
      ddr5 ? 'DDR5 · 16 GB' : 'DDR4 · 8 GB',
      ddr5 ? '5600 MT/s · 1.1 В' : '2666 MT/s · 1.2 В',
      ddr5 ? '#b04a22' : '#8a6a2f'
    ))
    label.position.set(.22, .76, z + .026)
    g.add(label)
    moduleLabels.push(label)
    const led = new THREE.Mesh(new THREE.BoxGeometry(.05, .018, .05), std('#e0c078', {
      emissive: '#d9a13d', emissiveIntensity: .5, roughness: .35
    }))
    led.position.set(-.76, .86, z + .03)
    g.add(led)
  })
  buildModule('dimm-a', -.36)
  buildModule('dimm-b', .36)

  const buildLatch = (id: string, z: number) => rig(id, [.3, z < 0 ? .38 : .55, 0], g => {
    const clip = rounded(.075, .34, .2, .022, latchMat)
    clip.position.set(1.0, .34, z)
    clip.castShadow = true
    g.add(clip)
    const head = rounded(.13, .075, .25, .025, latchMat)
    head.position.set(1.0, .52, z)
    g.add(head)
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(.055, .07, .09), latchMat)
    tooth.position.set(.958, .21, z)
    g.add(tooth)
  })
  buildLatch('latch-a', -.36)
  buildLatch('latch-b', .36)

  const sync = makeSync(rigs, order, undefined, { install: true })
  addContact(root, 3.1, 1.9, .38, .02)
  return { root, camera: new THREE.Vector3(2.55, 2.25, 3.0), target: new THREE.Vector3(0, .42, 0), rigs, picks, sync }
}

/* ---------- memory: ROM / BIOS ---------- */

function buildRom(order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const boardMat = std('#1d4230', { roughness: .56, metalness: .08, map: pcbTexture() })
  const socketMat = std('#1a1e1b', { roughness: .6, metalness: .08 })
  const chipMat = std('#20241f', { roughness: .5, metalness: .1 })
  const metal = std('#b8bdb8', { metalness: .88, roughness: .24 })
  const gold = std('#d0a95f', { metalness: .9, roughness: .25 })
  const blue = std('#2f5b7c', { roughness: .55, metalness: .08 })
  const greenLed = std('#7fc693', { emissive: '#6fbf87', emissiveIntensity: .5, roughness: .4 })

  const board = rounded(2.1, .085, 1.25, .03, boardMat)
  board.position.y = .0425
  board.receiveShadow = true
  root.add(board)
  for (const [x, z] of [[-.92, -.5], [.92, -.5], [-.92, .5], [.92, .5]] as const) {
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .012, 16), gold)
    hole.position.set(x, .09, z)
    root.add(hole)
  }
  const socket = rounded(.44, .08, .44, .02, socketMat)
  socket.position.set(0, .105, 0)
  root.add(socket)
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(.46, .04, .03), socketMat)
    wall.position.set(0, .12, side * .225)
    root.add(wall)
    const wallX = new THREE.Mesh(new THREE.BoxGeometry(.03, .04, .44), socketMat)
    wallX.position.set(side * .225, .12, 0)
    root.add(wallX)
  }
  const socketNotch = new THREE.Mesh(new THREE.BoxGeometry(.09, .03, .03), std('#d8d2c0', { roughness: .7 }))
  socketNotch.position.set(-.27, .115, 0)
  root.add(socketNotch)
  for (let i = 0; i < 8; i++) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(.018, .012, .07), gold)
    pin.position.set(-.19 + i * .055, .148, .225)
    root.add(pin)
  }
  const holder = new THREE.Mesh(new THREE.CylinderGeometry(.185, .185, .025, 28), socketMat)
  holder.position.set(.7, .1, .2)
  root.add(holder)
  const holderRing = new THREE.Mesh(new THREE.TorusGeometry(.17, .014, 8, 28), metal)
  holderRing.rotation.x = Math.PI / 2
  holderRing.position.set(.7, .12, .2)
  root.add(holderRing)
  const pcie = rounded(1.0, .06, .09, .01, socketMat)
  pcie.position.set(0, .1, -.44)
  root.add(pcie)
  const pcieSlot = new THREE.Mesh(new THREE.BoxGeometry(.92, .012, .03), std('#0d1210', { roughness: .8 }))
  pcieSlot.position.set(0, .135, -.44)
  root.add(pcieSlot)
  for (let i = 0; i < 2; i++) {
    const sata = new THREE.Mesh(new THREE.BoxGeometry(.22, .085, .16), std('#1a1e1b', { roughness: .6 }))
    sata.position.set(.55 + i * .26, .09, .42)
    root.add(sata)
    for (let j = 0; j < 5; j++) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(.014, .012, .045), gold)
      pin.position.set(.47 + i * .26 + j * .025, .105, .42)
      root.add(pin)
    }
  }
  for (let i = 0; i < 3; i++) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .05, 8), gold)
    pin.position.set(-.72 + i * .05, .12, .32)
    root.add(pin)
  }
  const jumper = new THREE.Mesh(new THREE.BoxGeometry(.08, .045, .05), blue)
  jumper.position.set(-.72, .145, .32)
  root.add(jumper)
  const label = new THREE.Mesh(new THREE.PlaneGeometry(.72, .2), new THREE.MeshStandardMaterial({
    map: labelTexture('#8fac93', 'BIOS / UEFI', ['Флеш-пам’ять запуску · 16 МБ', 'CMOS: час і налаштування']),
    roughness: .8, polygonOffset: true, polygonOffsetFactor: -1
  }))
  label.rotation.x = -Math.PI / 2
  label.position.set(-.42, .09, -.22)
  root.add(label)
  const cmosLabel = new THREE.Mesh(new THREE.PlaneGeometry(.3, .12), new THREE.MeshStandardMaterial({
    map: chipTexture('CMOS', 'CR2032'), roughness: .8, polygonOffset: true, polygonOffsetFactor: -1
  }))
  cmosLabel.rotation.x = -Math.PI / 2
  cmosLabel.position.set(.7, .09, -.08)
  root.add(cmosLabel)
  const led = new THREE.Mesh(new THREE.BoxGeometry(.05, .018, .05), greenLed)
  led.position.set(-.9, .09, .32)
  root.add(led)

  rig('clip', [0, .72, 0], g => {
    const bar = rounded(.38, .026, .06, .01, metal)
    bar.position.set(0, .238, 0)
    bar.castShadow = true
    g.add(bar)
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(.05, .09, .025), metal)
      leg.position.set(side * .17, .205, .0)
      g.add(leg)
      const foot = new THREE.Mesh(new THREE.BoxGeometry(.07, .025, .12), metal)
      foot.position.set(side * .17, .17, .0)
      g.add(foot)
    }
  })

  rig('bios', [0, .62, 0], g => {
    const chip = rounded(.32, .075, .32, .012, chipMat)
    chip.position.set(0, .17, 0)
    chip.castShadow = true
    g.add(chip)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.27, .27), new THREE.MeshStandardMaterial({
      map: chipTexture('BIOS', 'UEFI · 16 MB'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
    }))
    top.rotation.x = -Math.PI / 2
    top.position.set(0, .209, 0)
    g.add(top)
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .012, 12), std('#c8c2b0', { roughness: .5 }))
    dot.position.set(-.11, .211, -.11)
    g.add(dot)
  })

  rig('battery', [.42, .5, .42], g => {
    const cell = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .045, 32), std('#c9cdc7', { metalness: .82, roughness: .28 }))
    cell.position.set(.7, .14, .2)
    cell.castShadow = true
    g.add(cell)
    const face = new THREE.Mesh(new THREE.CylinderGeometry(.155, .155, .003, 32), std('#8d938c', { metalness: .6, roughness: .4 }))
    face.position.set(.7, .164, .2)
    g.add(face)
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(.16, .08), new THREE.MeshStandardMaterial({
      map: chipTexture('CR2032', '3V'), roughness: .8
    }))
    mark.rotation.x = -Math.PI / 2
    mark.position.set(.7, .167, .2)
    g.add(mark)
  })

  const sync = makeSync(rigs, order)
  addContact(root, 2.3, 1.5, .36, .02)
  return { root, camera: new THREE.Vector3(2.05, 2.0, 2.35), target: new THREE.Vector3(0, .16, 0), rigs, picks, sync }
}

/* ---------- memory: cache levels ---------- */

const cacheLabelTexture = (name: string, detail: string, accent: string) => canvasTexture(256, 128, (ctx, w, h) => {
  ctx.fillStyle = '#20262b'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = accent
  ctx.lineWidth = 5
  ctx.strokeRect(6, 6, w - 12, h - 12)
  ctx.fillStyle = '#e9e4d6'
  ctx.font = '700 42px "Arial", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(name, w / 2, 58)
  ctx.fillStyle = '#aeb6b0'
  ctx.font = '600 20px "Arial", sans-serif'
  ctx.fillText(detail, w / 2, 92)
})

function buildCache(order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const packageMat = std('#1c4330', { roughness: .55, metalness: .1, map: pcbTexture() })
  const dieMat = std('#303b44', { roughness: .35, metalness: .35 })
  const metal = std('#b9bfba', { metalness: .9, roughness: .22 })
  const gold = std('#d0a95f', { metalness: .9, roughness: .25 })
  const l1Mat = std('#d9a13d', { roughness: .4, metalness: .2, emissive: '#7a5418', emissiveIntensity: .25 })
  const l2Mat = std('#8e9f8a', { roughness: .44, metalness: .22, emissive: '#39452f', emissiveIntensity: .2 })
  const l3Mat = std('#5d7280', { roughness: .48, metalness: .25, emissive: '#283640', emissiveIntensity: .18 })

  const pack = rounded(1.3, .08, 1.3, .03, packageMat)
  pack.position.y = .04
  pack.receiveShadow = true
  root.add(pack)
  const die = rounded(.64, .035, .64, .008, dieMat)
  die.position.y = .098
  root.add(die)
  for (let i = 0; i < 22; i++) {
    const side = i % 4
    const t = (i % 6) / 5 - .5
    const pad = new THREE.Mesh(new THREE.BoxGeometry(side < 2 ? .06 : .018, .008, side < 2 ? .018 : .06), gold)
    pad.position.set(side < 2 ? t * 1.1 : (side === 2 ? .575 : -.575), .085, side < 2 ? (side === 0 ? -.575 : .575) : t * 1.1)
    root.add(pad)
  }
  for (const side of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.22, .075, .06), metal)
    bar.position.set(0, .145, side * .63)
    root.add(bar)
    const barX = new THREE.Mesh(new THREE.BoxGeometry(.06, .075, 1.22), metal)
    barX.position.set(side * .63, .145, 0)
    root.add(barX)
  }
  const cpuLabel = new THREE.Mesh(new THREE.PlaneGeometry(.5, .18), new THREE.MeshStandardMaterial({
    map: labelTexture('#8fac93', 'CPU · КЕШ', ['L1 · L2 · L3 усередині']),
    roughness: .8, polygonOffset: true, polygonOffsetFactor: -1
  }))
  cpuLabel.rotation.x = -Math.PI / 2
  cpuLabel.position.set(0, .083, .518)
  root.add(cpuLabel)

  const layer = (id: string, size: number, y: number, height: number, material: THREE.Material, name: string, detail: string, accent: string, offset: [number, number, number]) =>
    rig(id, offset, g => {
      const slab = rounded(size, height, size, .012, material)
      slab.position.y = y
      slab.castShadow = true
      g.add(slab)
      const label = new THREE.Mesh(new THREE.PlaneGeometry(size * .82, size * .34), new THREE.MeshStandardMaterial({
        map: cacheLabelTexture(name, detail, accent), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
      }))
      label.rotation.x = -Math.PI / 2
      label.position.y = y + height / 2 + .004
      g.add(label)
    })
  layer('l3', .66, .135, .055, l3Mat, 'L3', '≈15 нс · 4–32 МБ', '#7b98a8', [0, .24, 0])
  layer('l2', .44, .19, .045, l2Mat, 'L2', '≈5 нс · 0,5–2 МБ', '#a9b5a4', [0, .42, 0])
  layer('l1', .26, .24, .04, l1Mat, 'L1', '≈1 нс · десятки КБ', '#d9a13d', [0, .6, 0])

  const sync = makeSync(rigs, order)
  addContact(root, 1.55, 1.55, .34, 0)
  return { root, camera: new THREE.Vector3(1.7, 1.85, 1.95), target: new THREE.Vector3(0, .19, 0), rigs, picks, sync }
}

/* ---------- memory: USB flash drive ---------- */

function buildUsb(order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const shellMat = std('#3a4a55', { roughness: .48, metalness: .32, map: brushedTexture('#4a5a66', [4, 1]) })
  const shellDark = std('#2a353d', { roughness: .55, metalness: .25 })
  const boardMat = std('#1e4a34', { roughness: .55, metalness: .08, map: pcbTexture() })
  const chipMat = std('#1c201c', { roughness: .5, metalness: .12 })
  const metal = std('#bcc1bc', { metalness: .92, roughness: .2 })
  const gold = std('#d0a95f', { metalness: .9, roughness: .24 })
  const plastic = std('#20251f', { roughness: .65 })
  const ledMat = std('#8fd0a0', { emissive: '#7acf93', emissiveIntensity: .55, roughness: .4 })

  const base = rounded(2.7, .06, 1.2, .03, std('#2c322d', { roughness: .7, metalness: .15 }))
  base.position.y = .03
  base.receiveShadow = true
  root.add(base)
  const portBody = rounded(.38, .3, .38, .035, metal)
  portBody.position.set(1.05, .2, 0)
  portBody.castShadow = portBody.receiveShadow = true
  root.add(portBody)
  const portMouth = new THREE.Mesh(new THREE.BoxGeometry(.05, .19, .27), std('#0e1311', { roughness: .8 }))
  portMouth.position.set(.86, .2, 0)
  root.add(portMouth)
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(.11, .035, .22), plastic)
  tongue.position.set(.81, .2, 0)
  root.add(tongue)
  for (let i = 0; i < 4; i++) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(.06, .006, .025), gold)
    pin.position.set(.8, .22, -.075 + i * .05)
    root.add(pin)
  }
  const portLed = new THREE.Mesh(new THREE.BoxGeometry(.04, .016, .04), ledMat)
  portLed.position.set(1.05, .355, .12)
  root.add(portLed)
  const portLabel = new THREE.Mesh(new THREE.PlaneGeometry(.28, .1), new THREE.MeshStandardMaterial({
    map: chipTexture('USB 3.0', 'HOST PORT'), roughness: .8, polygonOffset: true, polygonOffsetFactor: -1
  }))
  portLabel.rotation.x = -Math.PI / 2
  portLabel.position.set(1.05, .062, .35)
  root.add(portLabel)

  const bottom = rounded(1.32, .14, .36, .05, shellMat)
  bottom.position.set(-.2, .16, 0)
  bottom.castShadow = bottom.receiveShadow = true
  root.add(bottom)
  const bottomSeam = new THREE.Mesh(new THREE.BoxGeometry(1.3, .012, .37), shellDark)
  bottomSeam.position.set(-.2, .232, 0)
  root.add(bottomSeam)

  rig('shell', [0, .62, 0], g => {
    const lid = rounded(1.34, .04, .38, .05, shellMat)
    lid.position.set(-.2, .315, 0)
    lid.castShadow = true
    g.add(lid)
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.62, .16), new THREE.MeshStandardMaterial({
      map: labelTexture('#c8a15f', 'LX 64 GB', ['USB 3.0 · 5 Гбіт/с', 'NAND · контролер всередині']),
      roughness: .8, polygonOffset: true, polygonOffsetFactor: -1
    }))
    label.rotation.x = -Math.PI / 2
    label.position.set(-.36, .336, 0)
    g.add(label)
    const loop = new THREE.Mesh(new THREE.TorusGeometry(.055, .012, 8, 20), metal)
    loop.rotation.y = Math.PI / 2
    loop.position.set(-.87, .3, 0)
    g.add(loop)
  })

  rig('pcb', [0, .42, 0], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.12, .022, .3), boardMat)
    board.position.set(-.26, .247, 0)
    board.castShadow = true
    g.add(board)
    const plug = new THREE.Mesh(new THREE.BoxGeometry(.3, .13, .27), metal)
    plug.position.set(.46, .247, 0)
    g.add(plug)
    const plugFace = new THREE.Mesh(new THREE.BoxGeometry(.02, .1, .22), plastic)
    plugFace.position.set(.61, .247, 0)
    g.add(plugFace)
    for (let i = 0; i < 4; i++) {
      const contact = new THREE.Mesh(new THREE.BoxGeometry(.2, .008, .022), gold)
      contact.position.set(.47, .316, -.075 + i * .05)
      g.add(contact)
    }
    const led = new THREE.Mesh(new THREE.BoxGeometry(.035, .014, .035), ledMat)
    led.position.set(-.06, .262, .12)
    g.add(led)
    for (const [x, z] of [[-.72, .1], [-.55, -.1], [-.2, .12]] as const) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .025, 8), std('#b9b2a0', { metalness: .5, roughness: .4 }))
      cap.position.set(x, .263, z)
      g.add(cap)
    }
  })

  rig('nand', [0, .84, .28], g => {
    const chip = new RoundedBoxGeometry(.22, .035, .18, 2, .006)
    const mesh = new THREE.Mesh(chip, chipMat)
    mesh.position.set(-.55, .272, 0)
    mesh.castShadow = true
    g.add(mesh)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.17, .13), new THREE.MeshStandardMaterial({
      map: chipTexture('NAND', '64 GB · MLC'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
    }))
    top.rotation.x = -Math.PI / 2
    top.position.set(-.55, .291, 0)
    g.add(top)
  })

  rig('controller', [0, .84, -.24], g => {
    const chip = new RoundedBoxGeometry(.17, .035, .17, 2, .006)
    const mesh = new THREE.Mesh(chip, chipMat)
    mesh.position.set(-.24, .272, 0)
    mesh.castShadow = true
    g.add(mesh)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.13, .13), new THREE.MeshStandardMaterial({
      map: chipTexture('LX-30', 'USB 3.0'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
    }))
    top.rotation.x = -Math.PI / 2
    top.position.set(-.24, .291, 0)
    g.add(top)
  })

  const sync = makeSync(rigs, order)
  addContact(root, 2.9, 1.45, .34, 0)
  return { root, camera: new THREE.Vector3(2.2, 1.8, 2.25), target: new THREE.Vector3(.25, .2, 0), rigs, picks, sync }
}

/* ---------- memory: microSD card ---------- */

function buildMicroSd(order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const bodyMat = std('#262b31', { roughness: .52, metalness: .12 })
  const boardMat = std('#1e4a34', { roughness: .55, metalness: .08, map: pcbTexture() })
  const chipMat = std('#1c201c', { roughness: .5, metalness: .12 })
  const gold = std('#d0a95f', { metalness: .9, roughness: .24 })
  const labelMat = new THREE.MeshStandardMaterial({
    map: labelTexture('#c8a15f', 'microSD · 64 GB', ['Class 10 · U1 · A1', 'Енергонезалежна NAND']),
    roughness: .8, polygonOffset: true, polygonOffsetFactor: -1
  })

  const shape = new THREE.Shape()
  shape.moveTo(-.5, -.34)
  shape.lineTo(.38, -.34)
  shape.lineTo(.5, -.22)
  shape.lineTo(.5, .34)
  shape.lineTo(-.5, .34)
  shape.closePath()
  const slab = (depth: number, material: THREE.Material) => {
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 2 })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.rotation.x = -Math.PI / 2
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }

  const tray = rounded(1.7, .04, 1.3, .04, std('#2c322d', { roughness: .7, metalness: .15 }))
  tray.position.y = .02
  tray.receiveShadow = true
  root.add(tray)
  const bottom = slab(.03, bodyMat)
  bottom.position.y = .04
  root.add(bottom)
  for (let i = 0; i < 8; i++) {
    const contact = new THREE.Mesh(new THREE.BoxGeometry(.055, .008, .09), gold)
    contact.position.set(-.32 + i * .092, .075, -.25)
    root.add(contact)
  }
  const reader = rounded(.34, .2, .5, .02, std('#22272b', { roughness: .6, metalness: .15 }))
  reader.position.set(.86, .13, 0)
  root.add(reader)
  const readerSlot = new THREE.Mesh(new THREE.BoxGeometry(.05, .02, .4), std('#0d1210', { roughness: .8 }))
  readerSlot.position.set(.69, .14, 0)
  root.add(readerSlot)

  rig('shell', [0, .52, 0], g => {
    const top = slab(.028, bodyMat)
    top.position.y = .108
    g.add(top)
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.66, .4), labelMat)
    label.rotation.x = -Math.PI / 2
    label.position.set(0, .138, .02)
    g.add(label)
    const edge = new THREE.Mesh(new THREE.BoxGeometry(.86, .006, .04), std('#d8d2c0', { roughness: .7 }))
    edge.position.set(0, .139, -.22)
    g.add(edge)
  })

  rig('board', [0, .34, 0], g => {
    const pcb = slab(.02, boardMat)
    pcb.position.y = .066
    pcb.scale.set(.96, 1, .96)
    g.add(pcb)
    for (let i = 0; i < 8; i++) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(.045, .006, .06), gold)
      pad.position.set(-.32 + i * .092, .077, -.25)
      g.add(pad)
    }
  })

  rig('nand', [0, .72, .22], g => {
    const chip = new THREE.Mesh(new RoundedBoxGeometry(.3, .028, .26, 2, .006), chipMat)
    chip.position.set(-.12, .09, .02)
    chip.castShadow = true
    g.add(chip)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.24, .2), new THREE.MeshStandardMaterial({
      map: chipTexture('NAND', '64 GB'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
    }))
    top.rotation.x = -Math.PI / 2
    top.position.set(-.12, .105, .02)
    g.add(top)
  })

  rig('controller', [0, .72, -.22], g => {
    const chip = new THREE.Mesh(new RoundedBoxGeometry(.16, .028, .16, 2, .006), chipMat)
    chip.position.set(.26, .09, -.12)
    chip.castShadow = true
    g.add(chip)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.12, .12), new THREE.MeshStandardMaterial({
      map: chipTexture('CTRL', 'SDXC'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
    }))
    top.rotation.x = -Math.PI / 2
    top.position.set(.26, .105, -.12)
    g.add(top)
  })

  const sync = makeSync(rigs, order)
  addContact(root, 1.9, 1.5, .3, 0)
  return { root, camera: new THREE.Vector3(1.55, 1.55, 1.75), target: new THREE.Vector3(.1, .09, 0), rigs, picks, sync }
}

/* ---------- memory: M.2 NVMe SSD ---------- */

function buildM2Ssd(variant: string, order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const short = variant === 'm2-2242'
  const length = short ? .9 : 1.7
  const right = -.9 + length
  const center = (-.9 + right) / 2
  const boardMat = std('#1d4230', { roughness: .56, metalness: .08, map: pcbTexture() })
  const cardMat = std('#203f2e', { roughness: .55, metalness: .1, map: pcbTexture() })
  const chipMat = std('#1c201c', { roughness: .5, metalness: .12 })
  const gold = std('#d0a95f', { metalness: .9, roughness: .24 })
  const slotMat = std('#181c19', { roughness: .62 })
  const metal = std('#b9bfba', { metalness: .9, roughness: .22 })
  const dark = std('#2b302c', { roughness: .55, metalness: .2 })

  const base = rounded(3.0, .07, 1.2, .03, boardMat)
  base.position.y = .035
  base.receiveShadow = true
  root.add(base)
  for (let i = 0; i < 14; i++) {
    const trace = new THREE.Mesh(new THREE.BoxGeometry(.1 + (i % 3) * .1, .004, .012), std('#c7a25a', { metalness: .5, roughness: .4, transparent: true, opacity: .42 }))
    trace.position.set(-1.2 + (i % 5) * .55, .074, -.24 + Math.floor(i / 5) * .24)
    root.add(trace)
  }
  const slot = rounded(.22, .11, .56, .015, slotMat)
  slot.position.set(-1.02, .1, 0)
  root.add(slot)
  const slotMouth = new THREE.Mesh(new THREE.BoxGeometry(.05, .05, .46), std('#0d1210', { roughness: .8 }))
  slotMouth.position.set(-.9, .11, 0)
  root.add(slotMouth)
  const key = new THREE.Mesh(new THREE.BoxGeometry(.07, .06, .06), slotMat)
  key.position.set(-.9, .12, -.14)
  root.add(key)
  const standoff = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .055, 14), metal)
  standoff.position.set(right + .045, .085, 0)
  root.add(standoff)
  const boardLabel = new THREE.Mesh(new THREE.PlaneGeometry(.92, .16), new THREE.MeshStandardMaterial({
    map: labelTexture('#8fac93', short ? 'M.2 · 2242' : 'M.2 · 2280', ['PCIe 4.0 · NVMe', short ? '22 × 42 мм · компактний' : '22 × 80 мм · швидкий']),
    roughness: .8, polygonOffset: true, polygonOffsetFactor: -1
  }))
  boardLabel.rotation.x = -Math.PI / 2
  boardLabel.position.set(-1.45, .073, .42)
  root.add(boardLabel)

  rig('screw', [0, .78, 0], g => {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .025, 16), metal)
    screw.position.set(right + .045, .185, 0)
    screw.castShadow = true
    g.add(screw)
    const head = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .012, 12), std('#6d736c', { metalness: .7, roughness: .3 }))
    head.position.set(right + .045, .202, 0)
    g.add(head)
  })

  rig('label', [0, .58, 0], g => {
    const plate = rounded(length * .92, .028, .44, .012, dark)
    plate.position.set(center, .198, 0)
    plate.castShadow = true
    g.add(plate)
    const label = new THREE.Mesh(new THREE.PlaneGeometry(length * .6, .3), new THREE.MeshStandardMaterial({
      map: labelTexture('#c8a15f', short ? 'M.2 2242 · 512 GB' : 'M.2 2280 · 1 TB', ['NVMe · PCIe 4.0', 'NAND 3D · серія LX']),
      roughness: .8, polygonOffset: true, polygonOffsetFactor: -1
    }))
    label.rotation.x = -Math.PI / 2
    label.position.set(center - .12, .214, 0)
    g.add(label)
  })

  rig('nand', [0, .48, .3], g => {
    const xs = short ? [-.55] : [-.35, .05]
    xs.forEach((x, index) => {
      const chip = new THREE.Mesh(new RoundedBoxGeometry(.28, .035, .34, 2, .008), chipMat)
      chip.position.set(x, .17, 0)
      chip.castShadow = true
      g.add(chip)
      const top = new THREE.Mesh(new THREE.PlaneGeometry(.22, .26), new THREE.MeshStandardMaterial({
        map: chipTexture('NAND', index === 0 ? '512G · 3D' : '512G · 3D'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
      }))
      top.rotation.x = -Math.PI / 2
      top.position.set(x, .189, 0)
      g.add(top)
    })
  })

  rig('controller', [0, .48, -.3], g => {
    const x = short ? -.18 : .52
    const chip = new THREE.Mesh(new RoundedBoxGeometry(.26, .04, .3, 2, .008), chipMat)
    chip.position.set(x, .172, 0)
    chip.castShadow = true
    g.add(chip)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.2, .24), new THREE.MeshStandardMaterial({
      map: chipTexture('LX-900', 'PCIe 4.0'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
    }))
    top.rotation.x = -Math.PI / 2
    top.position.set(x, .194, 0)
    g.add(top)
  })

  rig('pcb', [0, .34, 0], g => {
    const board = rounded(length, .026, .5, .012, cardMat)
    board.position.set(center, .145, 0)
    board.castShadow = true
    g.add(board)
    const fingers: THREE.BufferGeometry[] = [
      placedGeometry(new THREE.BoxGeometry(.18, .012, .18), new THREE.Vector3(-.84, .16, -.15)),
      placedGeometry(new THREE.BoxGeometry(.18, .012, .18), new THREE.Vector3(-.84, .16, .14))
    ]
    mergeInto(g, fingers, gold, true)
    for (const [x, z] of [[-.1, .2], [.2, .2], [.5, .2], [.7, -.2]] as const) {
      if (x > right) continue
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .025, 8), std('#b9b2a0', { metalness: .5, roughness: .4 }))
      cap.position.set(x, .163, z)
      g.add(cap)
    }
  })

  rig('connector', [-.55, .14, 0], g => {
    const block = new THREE.Mesh(new THREE.BoxGeometry(.14, .06, .5), dark)
    block.position.set(-.88, .145, 0)
    block.castShadow = true
    g.add(block)
    const edge = new THREE.Mesh(new THREE.BoxGeometry(.05, .02, .46), gold)
    edge.position.set(-.82, .145, 0)
    g.add(edge)
    const notch = new THREE.Mesh(new THREE.BoxGeometry(.08, .04, .05), std('#0d1210', { roughness: .8 }))
    notch.position.set(-.82, .145, -.14)
    g.add(notch)
  })

  const sync = makeSync(rigs, order)
  addContact(root, short ? 2.2 : 3.1, 1.45, .34, 0)
  return {
    root,
    camera: short ? new THREE.Vector3(2.15, 1.8, 2.15) : new THREE.Vector3(2.7, 2.0, 2.45),
    target: new THREE.Vector3(short ? -.15 : .1, .16, 0),
    rigs, picks, sync
  }
}

export function buildDevice(device: DeviceId, variant: string): DeviceModel {
  const order = DEVICES[device].variants.find(item => item.id === variant)?.parts.map(part => part.id) ?? []
  switch (device) {
    case 'ram': return buildRam(variant, order)
    case 'rom': return buildRom(order)
    case 'cache': return buildCache(order)
    case 'usb': return buildUsb(order)
    case 'microsd': return buildMicroSd(order)
    case 'ssd': return variant === 'sata25' ? buildSsd(variant, order) : buildM2Ssd(variant, order)
    case 'keyboard': return buildKeyboard(variant, order)
    case 'webcam': return buildWebcam(order)
    case 'mic': return buildMic(variant, order)
    case 'hdd': return buildHdd(order)
    default: return buildMouse(variant, order)
  }
}

