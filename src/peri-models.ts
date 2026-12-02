import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { DEVICES } from './peri-config.ts'
import type { DeviceId, PeriPhase } from './peri-config.ts'
import type { PeriState } from './peri-state.ts'
import { canvasTexture, contactShadow, pegboardTexture, rounded, std, woodTexture } from './printer-parts'

export interface PartRig {
  group: THREE.Group
  offset: THREE.Vector3
  /** 0 = seated in the device, 1 = fully moved to the exploded position. */
  progress: number
}
export interface DeviceModel {
  root: THREE.Group
  camera: THREE.Vector3
  target: THREE.Vector3
  rigs: Map<string, PartRig>
  picks: THREE.Object3D[]
  sync: (state: PeriState, dt: number, now: number) => void
}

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

const isRemoved = (state: PeriState, id: string) => {
  if (state.phase === 'intro' || state.phase === 'done') return false
  if (state.phase === 'strip') return state.strip.includes(id)
  return !state.build.includes(id)
}
const testing = (phase: PeriPhase) => phase === 'test' || phase === 'done'

/* Parts leave in the order they were taught (top first) and come back in the
 * opposite order. Only one part travels at a time, so a part can never cut
 * through a neighbour that is still in place or already parked. */
function makeSync(
  rigs: Map<string, PartRig>,
  order: string[],
  extra?: (state: PeriState, dt: number, now: number, t: number) => void
) {
  const stripRank = new Map<string, number>()
  const buildRank = new Map<string, number>()
  order.forEach((id, index) => {
    stripRank.set(id, index)
    buildRank.set(id, order.length - 1 - index)
  })
  const ids = [...rigs.keys()]
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const speed = 1 / (reduced ? .16 : .38)
  let clock = 0
  return (state: PeriState, dt: number, now: number) => {
    clock += dt
    if (state.phase === 'intro') {
      rigs.forEach(rig => { rig.progress = 0 })
    } else {
      let leaving: string | null = null
      let returning: string | null = null
      for (const id of ids) {
        const rig = rigs.get(id)
        if (!rig) continue
        if (isRemoved(state, id)) {
          if (rig.progress < 1 && (leaving === null || (stripRank.get(id) ?? 0) < (stripRank.get(leaving) ?? 0))) {
            leaving = id
          }
        } else if (rig.progress > 0 && (returning === null || (buildRank.get(id) ?? 0) < (buildRank.get(returning) ?? 0))) {
          returning = id
        }
      }
      const move = leaving ?? returning
      if (move) {
        const rig = rigs.get(move)
        if (rig) {
          const step = dt * speed
          rig.progress = move === leaving
            ? Math.min(1, rig.progress + step)
            : Math.max(0, rig.progress - step)
        }
      }
    }
    rigs.forEach(rig => {
      const p = rig.progress
      const eased = p * p * (3 - 2 * p)
      rig.group.position.copy(rig.offset).multiplyScalar(eased)
    })
    if (extra) extra(state, dt, clock, now)
  }
}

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

function buildSsd(order: string[]): DeviceModel {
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
      map: labelTexture('#8fac93', 'SSD 2,5″ · 500 GB', ['SATA III · 6 Гбіт/с', 'NAND 3D · серія LX', 'Не кидати: дані цінні']),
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

export function buildDevice(device: DeviceId, variant: string): DeviceModel {
  const order = DEVICES[device].variants.find(item => item.id === variant)?.parts.map(part => part.id) ?? []
  switch (device) {
    case 'keyboard': return buildKeyboard(variant, order)
    case 'webcam': return buildWebcam(order)
    case 'mic': return buildMic(variant, order)
    case 'hdd': return buildHdd(order)
    case 'ssd': return buildSsd(order)
    default: return buildMouse(variant, order)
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

  const mat = rounded(6.6, .05, 4.4, .22, std('#6d746c', { roughness: .86, map: grainTexture('#6d746c', .12, .08, [3, 2]) }))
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
