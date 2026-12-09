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

/* Shrink a label until it fits the texture width. Ukrainian titles are long,
 * so a fixed font size used to clip text at the canvas edge on several
 * devices. The helper also adds an ellipsis when even the minimum size is
 * still too wide. */
const fitFont = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  start: number,
  min: number,
  weight: number,
  family: string
) => {
  let size = start
  while (size > min) {
    ctx.font = `${weight} ${size}px ${family}`
    if (ctx.measureText(text).width <= maxWidth) break
    size -= 1
  }
  ctx.font = `${weight} ${size}px ${family}`
  let fitted = text
  if (ctx.measureText(fitted).width > maxWidth) {
    while (fitted.length > 4 && ctx.measureText(`${fitted}…`).width > maxWidth) {
      fitted = fitted.slice(0, -1)
    }
    fitted = `${fitted}…`
  }
  return { size, text: fitted }
}

/* Museum-style nameplate used on the scene for every device family. It sits
 * flat on the table in front of the device and is excluded from collision
 * bounds, so it never blocks a pick or a teardown part. */
const plaqueTexture = (title: string, sub: string, accent: string) =>
  canvasTexture(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#1f2522'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = accent
    ctx.fillRect(0, 0, 10, h)
    ctx.textAlign = 'left'
    ctx.fillStyle = '#e9e3d3'
    const head = fitFont(ctx, title, w - 58, 40, 22, 700, '"Arial", sans-serif')
    ctx.fillText(head.text, 28, 66)
    ctx.fillStyle = '#aab1a5'
    const note = fitFont(ctx, sub, w - 58, 21, 12, 600, '"Courier New", monospace')
    ctx.fillText(note.text, 28, 106)
    ctx.fillStyle = accent
    ctx.fillRect(28, 124, 62, 5)
    ctx.strokeStyle = 'rgba(226,219,200,.22)'
    ctx.lineWidth = 2
    ctx.strokeRect(7, 7, w - 14, h - 14)
  })

/* Wide laundry-style strip for flash drives and other shallow devices. */
const stripTexture = (accent: string, title: string, sub: string) =>
  canvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#20261f'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = accent
    ctx.fillRect(0, 0, 14, h)
    ctx.textAlign = 'left'
    ctx.fillStyle = '#f2eddf'
    const head = fitFont(ctx, title, w - 190, 36, 20, 700, '"Arial", sans-serif')
    ctx.fillText(head.text, 30, 56)
    ctx.fillStyle = '#b8c0b2'
    const note = fitFont(ctx, sub, w - 190, 18, 11, 600, '"Courier New", monospace')
    ctx.fillText(note.text, 30, 92)
    ctx.strokeStyle = 'rgba(232,226,208,.3)'
    ctx.lineWidth = 2
    ctx.strokeRect(6, 6, w - 12, h - 12)
    const barRandom = rng(173)
    let x = 372
    while (x < w - 24) {
      const bar = 1 + Math.floor(barRandom() * 4)
      if (barRandom() > .34) {
        ctx.fillStyle = '#e9e4d8'
        ctx.fillRect(x, 48, bar, 38)
      }
      x += bar + 2
    }
  })

/* Transparent silkscreen print used on PCBs to mark sockets and modules. */
const silkTexture = (title: string, sub: string, color = '#e6ecd8') =>
  canvasTexture(512, 96, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    ctx.textAlign = 'left'
    ctx.fillStyle = color
    const head = fitFont(ctx, title, w - 24, 34, 18, 700, '"Courier New", monospace')
    ctx.fillText(head.text, 12, 40)
    ctx.globalAlpha = .85
    const note = fitFont(ctx, sub, w - 24, 18, 11, 600, '"Courier New", monospace')
    ctx.fillText(note.text, 12, 72)
    ctx.globalAlpha = 1
  })

const addPlaque = (root: THREE.Group, title: string, sub: string, accent: string, width = 1.05, z = .9, x = 0, tilt = 0) => {
  const height = width * .31
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({
    map: plaqueTexture(title, sub, accent), roughness: .9, metalness: 0, depthWrite: true,
    polygonOffset: true, polygonOffsetFactor: -2
  }))
  // Flat on the desk by default. A positive tilt leans the card towards the
  // front so low, close cameras (the mouse) can still read it.
  mesh.rotation.x = -Math.PI / 2 + tilt
  mesh.position.set(x, .041 + Math.sin(tilt) * height / 2, z)
  mesh.renderOrder = 4
  mesh.userData.decor = true
  root.add(mesh)
  return mesh
}

/* Drawn millimetre scale for the tiny microSD card. 1 scene unit maps to
 * 15 mm on the card, so the ruler uses the same scale as the model. */
const addScaleRuler = (root: THREE.Group, width: number, label: string, z: number) => {
  const texture = canvasTexture(512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#221f1a'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#d8cdb4'
    ctx.fillStyle = '#d8cdb4'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(18, 54)
    ctx.lineTo(w - 18, 54)
    ctx.stroke()
    for (let i = 0; i <= 15; i++) {
      const x = 18 + i / 15 * (w - 36)
      const tall = i % 5 === 0
      ctx.beginPath()
      ctx.moveTo(x, 54)
      ctx.lineTo(x, tall ? 28 : 40)
      ctx.stroke()
      if (tall) {
        ctx.font = '600 19px "Courier New", monospace'
        ctx.textAlign = 'center'
        ctx.fillText(String(i), x, 22)
      }
    }
    ctx.font = '600 20px "Arial", sans-serif'
    ctx.textAlign = 'right'
    ctx.fillStyle = '#aab1a5'
    ctx.fillText(label, w - 18, 84)
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width * .1875), new THREE.MeshStandardMaterial({
    map: texture, roughness: .9, metalness: 0, depthWrite: true,
    polygonOffset: true, polygonOffsetFactor: -2
  }))
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(0, .041, z)
  mesh.renderOrder = 4
  mesh.userData.decor = true
  root.add(mesh)
  return mesh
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

/* Ergonomic mouse shell. The stations are cross-sections along Z; each one
 * stores half-width, height and vertical centre. Dimensions follow real
 * office mice (≈ 110 × 62 × 34 mm), so the silhouette stays flat instead of
 * the old inflated hemisphere. 1 scene unit ≈ 100 mm. */
const mouseLoft = (stations: Array<{ z: number; w: number; h: number; y: number }>, segments = 32, buttons: boolean | null = false) => {
  const positions: number[] = []
  const indices: number[] = []
  for (const station of stations) {
    for (let i = 0; i < segments; i++) {
      const angle = i / segments * Math.PI * 2
      const ca = Math.cos(angle)
      const sa = Math.sin(angle)
      let x = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / 2.8) * station.w / 2
      if (station.z >= .12 && Math.abs(i - segments / 4) === 1) {
        x = Math.sign(ca) * (station.z > .2 && station.z < .4 ? .038 : .006)
      }
      const inset = buttons ? .004 : 0
      const dip = buttons && sa > 0 ? .009 * Math.sin(Math.abs(x) / (station.w / 2) * Math.PI) : 0
      const y = station.y + Math.sign(sa) * Math.pow(Math.abs(sa), 2 / 2.8) * station.h / 2 - dip
      positions.push(x * (buttons ? .985 : 1), y, station.z + (station.z === .12 ? inset : 0))
    }
  }
  for (let s = 0; s < stations.length - 1; s++) {
    const a = s * segments
    const b = (s + 1) * segments
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments
      const frontTop = stations[s].z >= .12 && i < segments / 2
      if (buttons !== null && frontTop !== buttons) continue
      // Leave a recessed central slot for the wheel; both button surfaces
      // follow exactly the same contour as the rear shell.
      if (buttons && (i === segments / 4 - 1 || i === segments / 4)) continue
      indices.push(a + i, b + j, b + i, a + i, a + j, b + j)
    }
  }
  const first = stations[0]
  const last = stations[stations.length - 1]
  const startCenter = positions.length / 3
  positions.push(0, first.y, first.z)
  const endCenter = positions.length / 3
  positions.push(0, last.y, last.z)
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % segments
    if (!buttons) indices.push(startCenter, j, i)
    const offset = (stations.length - 1) * segments
    if (buttons === null || ((i < segments / 2) === buttons && !(buttons && (i === segments / 4 - 1 || i === segments / 4)))) {
      indices.push(endCenter, offset + i, offset + j)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const surface = geometry.toNonIndexed()
  geometry.dispose()
  return surface
}

function buildMouse(variant: string, order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  const ballType = variant === 'ball'
  const laserType = variant === 'laser'
  const shellColor = ballType ? '#c9c0aa' : laserType ? '#303536' : '#4d544f'
  const buttonColor = ballType ? '#cfc6b0' : laserType ? '#383d3f' : '#565d58'
  const trimColor = ballType ? '#6e685b' : '#1d211f'
  const accent = ballType ? '#a87834' : laserType ? '#7b5fbf' : '#c4472f'
  const shellMat = physical(shellColor, .48, .08, .35)
  const buttonMat = physical(buttonColor, .46, .07, .4)
  const trimMat = std(trimColor, { roughness: .58, metalness: .15 })
  const rubber = std('#232722', { roughness: .92, map: grainTexture('#232722', .2, .05, [2, 2]) })
  const green = std('#2f6b52', { roughness: .5, metalness: .08, map: pcbTexture() })
  const brass = std('#b9975b', { metalness: .8, roughness: .28 })
  const chrome = std('#b9c0bc', { metalness: .92, roughness: .18 })
  const ledMat = std(accent, { emissive: accent, emissiveIntensity: .8, roughness: .35 })

  // Ball mice had a tall arched back; optical ones a low office shell; the
  // laser model is a flat ambidextrous wedge. Same device, three silhouettes.
  const stations = ballType
    ? [
        { z: -.56, w: .38, h: .1, y: .1 },
        { z: -.48, w: .52, h: .18, y: .12 },
        { z: -.34, w: .6, h: .27, y: .145 },
        { z: -.12, w: .62, h: .3, y: .16 },
        { z: .12, w: .6, h: .27, y: .155 },
        { z: .34, w: .54, h: .21, y: .14 },
        { z: .5, w: .44, h: .14, y: .115 },
        { z: .58, w: .32, h: .09, y: .09 }
      ]
    : laserType
      ? [
          { z: -.54, w: .4, h: .11, y: .095 },
          { z: -.44, w: .52, h: .21, y: .12 },
          { z: -.2, w: .57, h: .27, y: .135 },
          { z: .12, w: .56, h: .27, y: .135 },
          { z: .32, w: .49, h: .22, y: .12 },
          { z: .5, w: .37, h: .15, y: .1 },
          { z: .57, w: .29, h: .1, y: .08 }
        ]
      : [
          { z: -.56, w: .36, h: .1, y: .09 },
          { z: -.46, w: .5, h: .16, y: .11 },
          { z: -.24, w: .58, h: .23, y: .135 },
          { z: .12, w: .6, h: .25, y: .145 },
          { z: .26, w: .56, h: .21, y: .13 },
          { z: .46, w: .46, h: .15, y: .11 },
          { z: .55, w: .34, h: .09, y: .08 }
        ]
  let ballMesh: THREE.Mesh | null = null
  let wheelMesh: THREE.Group | null = null
  let sensorGlow: THREE.Mesh | null = null

  rig('shell', [0, 1.5, -.08], g => {
    // Slim underbody tucked below the lofted shell (no visible tray edge).
    const base = new THREE.Mesh(mouseLoft(stations.map(s => ({ ...s, z: s.z * .99, w: s.w * .95, h: .035, y: .05 })), 64, null), trimMat)
    base.receiveShadow = true
    g.add(base)
    const lining = new THREE.Mesh(mouseLoft(stations.map(s => ({ ...s, z: s.z * .99, w: s.w * .999, h: s.h - .035, y: s.y })), 64, null), trimMat)
    g.add(lining)
    for (const [x, z] of [[-.16, -.38], [.16, -.38], [-.16, .38], [.16, .38]] as const) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(.036, .036, .018, 14), rubber)
      pad.position.set(x, .032, z)
      g.add(pad)
    }

    const shell = new THREE.Mesh(mouseLoft(stations, 64), shellMat)
    shell.castShadow = shell.receiveShadow = true
    g.add(shell)


    if (!laserType) {
      // Side buttons are typical for office optical and ball mice.
      for (const [z, height] of [[-.2, .06], [.02, .055]] as const) {
        const sideButton = rounded(.022, height, .15, .009, buttonMat)
        sideButton.position.set(-.265, .15, z)
        g.add(sideButton)
      }
    }

    const dpi = rounded(.11, .024, .06, .01, buttonMat)
    dpi.position.set(0, ballType ? .302 : laserType ? .268 : .256, -.25)
    g.add(dpi)
    const dpiMark = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, .005, 12), accent === '#c4472f' ? ledMat : trimMat)
    dpiMark.position.set(0, ballType ? .318 : laserType ? .284 : .271, -.25)
    g.add(dpiMark)

    // Brand plate on the palm rest; each variant gets its own colour and
    // wording so the three mice stay distinguishable at a glance.
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(.36, .1), new THREE.MeshStandardMaterial({
      map: canvasTexture(512, 128, (ctx, w, h) => {
        ctx.fillStyle = shellColor
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = ballType ? '#302c26' : '#f5f1e8'
        ctx.textAlign = 'center'
        ctx.font = 'bold 48px Arial'
        ctx.fillText(ballType ? 'КУЛЬОВА' : laserType ? 'ЛАЗЕРНА' : 'ОПТИЧНА', w / 2, 82)
      }),
      roughness: .8, polygonOffset: true, polygonOffsetFactor: -2
    }))
    badge.rotation.x = -Math.PI / 2
    badge.position.set(0, ballType ? .316 : laserType ? .277 : .266, -.12)
    g.add(badge)

    if (!ballType) {
      // Sensor window belongs underneath, not on the front of the mouse.
      const window = new THREE.Mesh(new THREE.BoxGeometry(.08, .004, .1), ledMat)
      window.position.set(0, .027, .02)
      g.add(window)
      sensorGlow = window
    }

    // Cable for the two wired types; the laser model gets a USB receiver.
    if (!laserType) {
      const cordCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, .1, .58),
        new THREE.Vector3(0, .075, .78),
        new THREE.Vector3(-.08, .045, .98),
        new THREE.Vector3(-.35, .035, 1.08)
      ])
      const cord = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 22, .015, 7), std('#252925', { roughness: .82 }))
      cord.castShadow = true
      g.add(cord)
      const strain = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, .08, 14), trimMat)
      strain.rotation.x = Math.PI / 2
      strain.position.set(0, .1, .61)
      g.add(strain)
    }
  })

  rig('buttons', [0, .95, .14], g => {
    const buttons = new THREE.Mesh(mouseLoft(stations, 64, true), shellMat)
    buttons.castShadow = buttons.receiveShadow = true
    g.add(buttons)
  })

  rig('wheel', [0, .6, .2], g => {
    const wheel = new THREE.Group()
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(ballType ? .062 : .055, ballType ? .062 : .055, .055, 28), rubber)
    tire.rotation.z = Math.PI / 2
    tire.castShadow = true
    wheel.add(tire)
    for (let i = 0; i < 14; i++) {
      const angle = i / 14 * Math.PI * 2
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(.058, .007, .009), std('#31352e', { roughness: .92 }))
      const radius = ballType ? .063 : .056
      ridge.position.set(0, Math.sin(angle) * radius, Math.cos(angle) * radius)
      ridge.rotation.x = -angle
      wheel.add(ridge)
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .06, 16), brass)
    hub.rotation.z = Math.PI / 2
    wheel.add(hub)
    const wheelY = ballType ? .225 : laserType ? .202 : .2
    wheel.position.set(0, wheelY, ballType ? .31 : .32)
    g.add(wheel)
    wheelMesh = wheel

    const holder = rounded(.07, .07, .08, .018, trimMat)
    holder.position.set(0, wheelY - .05, ballType ? .31 : .32)
    g.add(holder)
    const encoder = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, .05, 16), std('#6d746b', { metalness: .5, roughness: .4 }))
    encoder.rotation.z = Math.PI / 2
    encoder.position.set(0, wheelY - .06, (ballType ? .31 : .32) - .07)
    g.add(encoder)
  })

  rig('board', [0, .4, -.04], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(.36, .018, .64), green)
    board.position.set(0, .13, .02)
    board.castShadow = board.receiveShadow = true
    g.add(board)
    const chip = new THREE.Mesh(new THREE.BoxGeometry(.12, .022, .12), std('#23271f', { roughness: .55 }))
    chip.position.set(.08, .15, -.08)
    g.add(chip)
    const chipTop = new THREE.Mesh(new THREE.PlaneGeometry(.1, .095), new THREE.MeshStandardMaterial({ map: chipTexture('LX-24', 'SENSOR MCU'), roughness: .7 }))
    chipTop.rotation.x = -Math.PI / 2
    chipTop.position.set(.08, .163, -.08)
    g.add(chipTop)
    for (const side of [-1, 1]) {
      const encoder = new THREE.Mesh(new THREE.CylinderGeometry(.036, .036, .024, 18), std('#6d746b', { metalness: .45, roughness: .45 }))
      encoder.position.set(side * .13, .145, .13)
      encoder.rotation.z = Math.PI / 2
      g.add(encoder)
    }
    const crystal = new THREE.Mesh(new THREE.BoxGeometry(.04, .016, .02), chrome)
    crystal.position.set(.17, .147, .05)
    g.add(crystal)
    if (laserType) {
      const receiver = rounded(.13, .045, .26, .02, std('#33383a', { roughness: .6, metalness: .2 }))
      receiver.position.set(.42, .07, .08)
      g.add(receiver)
      const plug = new THREE.Mesh(new THREE.BoxGeometry(.11, .035, .11), chrome)
      plug.position.set(.42, .07, .22)
      g.add(plug)
      const tongue = new THREE.Mesh(new THREE.BoxGeometry(.06, .012, .04), std('#d8b36a', { metalness: .8, roughness: .3 }))
      tongue.position.set(.42, .07, .28)
      g.add(tongue)
    }
  })

  if (ballType) {
    rig('ball', [0, .08, .55], g => {
      // The working ball and the two rollers are exposed during teardown.
      const ball = new THREE.Mesh(new THREE.SphereGeometry(.14, 32, 24), std('#8f958c', {
        roughness: .58, metalness: .12, map: grainTexture('#8f958c', .1, .08, [2, 2])
      }))
      ball.position.set(0, .135, .06)
      ball.castShadow = true
      g.add(ball)
      ballMesh = ball
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.135, .015, 10, 30), trimMat)
      ring.rotation.x = Math.PI / 2
      ring.position.set(0, .12, .06)
      g.add(ring)
    })
    rig('rollers', [-.7, .06, .2], g => {
      const rollerMat = std('#b3a993', { roughness: .62, metalness: .18 })
      const rollerX = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, .26, 16), rollerMat)
      rollerX.rotation.z = Math.PI / 2
      rollerX.position.set(0, .105, .2)
      g.add(rollerX)
      const rollerZ = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, .26, 16), rollerMat)
      rollerZ.rotation.x = Math.PI / 2
      rollerZ.position.set(.15, .105, -.06)
      g.add(rollerZ)
      for (const [x, z, rot] of [[-.15, .2, 0], [.15, .2, 0], [.15, -.2, Math.PI / 2]] as const) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(.048, .048, .01, 22), std('#4a4f48', { metalness: .35, roughness: .5 }))
        disc.position.set(x, .105, z)
        disc.rotation.z = rot
        g.add(disc)
      }
    })
  } else {
    rig('sensor', [0, .06, .55], g => {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(.062, .07, .06, 24), std('#2c302c', { roughness: .45, metalness: .35 }))
      housing.position.set(0, .11, .02)
      housing.castShadow = true
      g.add(housing)
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.048, .052, .035, 20), trimMat)
      barrel.position.set(0, .082, .02)
      g.add(barrel)
      const lens = new THREE.Mesh(new THREE.SphereGeometry(.046, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({
        color: '#d7e6df', transparent: true, opacity: .5, roughness: .04, metalness: .15, clearcoat: 1
      }))
      lens.rotation.x = Math.PI
      lens.position.set(0, .078, .02)
      g.add(lens)
      const lensCore = new THREE.Mesh(new THREE.SphereGeometry(.03, 18, 12), std('#1a211e', { roughness: .15, metalness: .5 }))
      lensCore.position.set(0, .074, .02)
      g.add(lensCore)
      const led = new THREE.Mesh(new THREE.SphereGeometry(.016, 12, 10), ledMat)
      led.position.set(0, .13, .1)
      g.add(led)
      sensorGlow = led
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

  addPlaque(
    root,
    ballType ? 'МЕХАНІЧНА · КУЛЬОВА' : laserType ? 'ЛАЗЕРНА' : 'ОПТИЧНА',
    ballType ? 'кулька + два валики · кабель' : laserType ? 'лазерний діод · бездротова' : 'LED + камера · низький корпус',
    accent,
    .74,
    .95,
    .62,
    .7
  )

  const sync = makeSync(rigs, order, (state, dt, clock) => {
    const run = testing(state.phase)
    cursorGroup.visible = run
    if (run) {
      const angle = clock * .8
      cursorGroup.position.set(Math.cos(angle) * .5, .045, .72 + Math.sin(angle) * .3)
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

  addContact(root, 1.25, 1.65, .34, .02)
  return {
    root,
    camera: ballType ? new THREE.Vector3(1.45, 1.2, 2.0) : laserType ? new THREE.Vector3(1.55, 1.12, 2.0) : new THREE.Vector3(1.5, 1.15, 2.0),
    target: new THREE.Vector3(0, ballType ? .17 : laserType ? .13 : .15, .06),
    rigs, picks, sync
  }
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
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.FrontSide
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

  const darkMat = std('#242827', { roughness: .5, metalness: .25 })
  const bodyMat = physical('#3c4140', .34, .5, .28)
  const blackMat = physical('#262a29', .38, .45, .3)
  const chrome = std('#b2b8b5', { metalness: .92, roughness: .18 })
  const green = std('#2f6b52', { roughness: .5, metalness: .08, map: pcbTexture() })
  const grilleMaps = grilleTextures()
  const grilleMat = std('#9ba19c', { metalness: .82, roughness: .34, map: grilleMaps.map, bumpMap: grilleMaps.bump, bumpScale: .015 })
  const foamMat = std('#2d3230', { roughness: .92, metalness: .02 })
  const ledRefs: THREE.Mesh[] = []

  if (variant === 'dynamic') {
    // 1 unit = 150 mm, as for the condenser: 180 mm long, Ø63 mm grille.
    const satin = std('#969eaa', { metalness: .8, roughness: .38 })
    const handle = std('#30343b', { metalness: .45, roughness: .48 })
    const cylinder = (g: THREE.Group, top: number, bottom: number, height: number, y: number, material: THREE.Material, z = 0) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, 48), material)
      mesh.position.set(0, y, z)
      mesh.castShadow = mesh.receiveShadow = true
      g.add(mesh)
      return mesh
    }
    const ring = (g: THREE.Group, radius: number, tube: number, y: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 6, 64), material)
      mesh.rotation.x = Math.PI / 2
      mesh.position.y = y
      mesh.castShadow = true
      g.add(mesh)
    }

    rig('shell', [-.95, .05, -.25], g => {
      // Open lower end: the recessed XLR insert, not a cylinder cap, closes it.
      const body = new THREE.Mesh(new THREE.CylinderGeometry(.116, .085, .765, 64, 1, true), handle)
      body.position.y = .8825
      body.castShadow = body.receiveShadow = true
      g.add(body)
      cylinder(g, .139, .116, .072, 1.301, satin)
      ring(g, .137, .003, 1.335, darkMat)
      const badge = new THREE.Mesh(new THREE.CylinderGeometry(.115, .110, .12, 32, 1, true, -.9, 1.8), std('#ffffff', {
        map: canvasTexture(512, 256, (ctx, w, h) => {
          ctx.fillStyle = '#272c32'; ctx.fillRect(0, 0, w, h)
          ctx.strokeStyle = '#818b95'; ctx.lineWidth = 5; ctx.strokeRect(5, 5, w - 10, h - 10)
          ctx.fillStyle = '#eeeae0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
          ctx.font = 'bold 70px sans-serif'; ctx.fillText('DYNAMIC', w / 2, 88)
          ctx.font = 'bold 65px sans-serif'; ctx.fillText('600 Ω', w / 2, 179)
        }), roughness: .65
      }))
      badge.position.y = 1.16
      g.add(badge)

      // A tapered C-clip embraces the handle; its open mouth faces the user.
      const profile = [[.101, .84], [.125, .84], [.131, .99], [.107, .99], [.101, .84]].map(([r, y]) => new THREE.Vector2(r, y))
      const clip = new THREE.Mesh(new THREE.LatheGeometry(profile, 48, .7, Math.PI * 2 - 1.4), darkMat)
      clip.castShadow = true
      g.add(clip)
      const lug = rounded(.075, .11, .13, .016, darkMat)
      lug.position.set(0, .915, -.17)
      g.add(lug)
      const pivot = cylinder(g, .044, .044, .1, 0, satin)
      pivot.rotation.z = Math.PI / 2
      pivot.position.set(0, .915, -.23)
      const screw = cylinder(g, .032, .032, .012, 0, chrome)
      screw.rotation.z = Math.PI / 2
      screw.position.set(.057, .915, -.23)
      const slot = new THREE.Mesh(new THREE.BoxGeometry(.002, .005, .037), darkMat)
      slot.position.set(.064, .915, -.23)
      g.add(slot)
      cylinder(g, .024, .024, .82, .49, satin, -.23)
      cylinder(g, .035, .035, .08, .49, darkMat, -.23)
      cylinder(g, .34, .37, .06, .045, darkMat, -.23)
      cylinder(g, .35, .35, .012, .009, foamMat, -.23)

      const socketProfile = [[.069, .5], [.087, .5], [.089, .55], [.069, .55], [.069, .5]].map(([r, y]) => new THREE.Vector2(r, y))
      g.add(new THREE.Mesh(new THREE.LatheGeometry(socketProfile, 48), satin))
      cylinder(g, .069, .069, .012, .545, darkMat)
      for (let i = 0; i < 3; i++) {
        const angle = i * Math.PI * 2 / 3
        const pin = cylinder(g, .007, .007, .033, .5225, chrome)
        pin.position.x = Math.sin(angle) * .035
        pin.position.z = Math.cos(angle) * .035
      }
      const key = new THREE.Mesh(new THREE.BoxGeometry(.014, .025, .009), satin)
      key.position.set(0, .52, -.065)
      g.add(key)
    })

    rig('grille', [0, .72, 0], g => {
      // Actual round wire and open apertures; foam sits behind, not on the mesh.
      const wires: THREE.BufferGeometry[] = []
      for (let row = 1; row <= 32; row++) {
        const theta = row / 32 * 2.42
        const latitude = new THREE.TorusGeometry(.21 * Math.sin(theta), .0021, 5, 64)
        latitude.rotateX(Math.PI / 2)
        latitude.translate(0, 1.49 + .21 * Math.cos(theta), 0)
        wires.push(latitude)
      }
      for (let col = 0; col < 56; col++) {
        const phi = col / 56 * Math.PI * 2
        const points = Array.from({ length: 41 }, (_, i) => {
          const theta = i / 40 * 2.42
          const radius = .212 + .0006 * Math.cos(theta / 2.42 * 32 * Math.PI * 2)
          return new THREE.Vector3(radius * Math.sin(theta) * Math.sin(phi), 1.49 + radius * Math.cos(theta), radius * Math.sin(theta) * Math.cos(phi))
        })
        wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, .0021, 5, false))
      }
      const mesh = new THREE.Mesh(mergeGeometries(wires, false)!, satin)
      wires.forEach(geometry => geometry.dispose())
      mesh.castShadow = mesh.receiveShadow = true
      g.add(mesh)
      const foam = new THREE.Mesh(new THREE.SphereGeometry(.196, 48, 32, 0, Math.PI * 2, 0, 2.42), foamMat)
      foam.position.y = 1.49
      g.add(foam)
      ring(g, .211, .004, 1.49, satin)
      ring(g, .14, .004, 1.332, satin)
    })

    rig('capsule', [.52, .35, .25], g => {
      cylinder(g, .097, .09, .15, 1.405, darkMat)
      cylinder(g, .086, .086, .06, 1.37, satin)
      for (let i = 0; i < 5; i++) ring(g, .08, .004, 1.4 + i * .012, std('#b5854f', { metalness: .8, roughness: .35 }))
      const diaphragm = new THREE.Mesh(new THREE.SphereGeometry(.092, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), std('#d8d3c4', { roughness: .45, metalness: .2 }))
      diaphragm.scale.y = .18
      diaphragm.position.y = 1.48
      g.add(diaphragm)
    })

    rig('pcb', [-.55, .12, .5], g => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(.085, .31, .012), green)
      board.position.y = .92
      g.add(board)
      const transformer = rounded(.063, .1, .048, .008, darkMat)
      transformer.position.set(0, .94, .031)
      g.add(transformer)
      for (const x of [-.028, .028]) {
        const lead = new THREE.Mesh(new THREE.BoxGeometry(.006, .24, .006), chrome)
        lead.position.set(x, .92, .013)
        g.add(lead)
      }
    })

    rig('connector', [.8, .02, .58], g => {
      cylinder(g, .068, .068, .17, .415, satin)
      cylinder(g, .068, .038, .1, .28, darkMat)
      for (let i = 0; i < 4; i++) ring(g, .04 + i * .006, .003, .245 + i * .02, darkMat)
      const latch = rounded(.028, .052, .007, .003, chrome)
      latch.position.set(0, .423, .07)
      g.add(latch)
      const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, .23, 0), new THREE.Vector3(.05, .14, .05),
        new THREE.Vector3(.2, .11, -.14), new THREE.Vector3(.12, .16, -.29),
        new THREE.Vector3(.045, .25, -.24), new THREE.Vector3(.045, .11, -.26),
        new THREE.Vector3(.29, .09, -.43), new THREE.Vector3(.43, .025, -.47),
        new THREE.Vector3(.65, .02, -.48)
      ]), 64, .012, 8), foamMat)
      cable.castShadow = true
      g.add(cable)
    })

    addPlaque(root, 'ДИНАМІЧНИЙ · ручний', 'котушка в магніті · XLR · без живлення', '#d86231', 1.15, .72)
    addContact(root, .86, .86, .3, 0)
  } else if (variant === 'condenser') {
    /* 1 unit = 150 mm. Side-address mic: Ø42 × 150 mm, 135 mm desk
     * base, 69 mm shock mount, 72 mm pop filter; capsule faces +Z. */
    const rod = (g: THREE.Group, a: number[], b: number[], radius: number, material = darkMat) => {
      const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b)
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), 12), material)
      mesh.position.copy(start).add(end).multiplyScalar(.5)
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize())
      mesh.castShadow = true
      g.add(mesh)
    }
    rig('shell', [-1.0, .12, -.25], g => {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.43, .45, .065, 48), darkMat)
      base.position.set(0, .045, -.22)
      base.castShadow = base.receiveShadow = true
      g.add(base)
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(.43, .43, .016, 40), foamMat)
      pad.position.set(0, .012, -.22)
      g.add(pad)
      rod(g, [0, .07, -.28], [0, .82, -.28], .027)
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(.043, .043, .1, 20), blackMat)
      collar.position.set(0, .45, -.28)
      g.add(collar)
      const pivot = new THREE.Mesh(new THREE.CylinderGeometry(.062, .062, .11, 24), blackMat)
      pivot.rotation.z = Math.PI / 2
      pivot.position.set(0, .82, -.28)
      g.add(pivot)
      rod(g, [0, .82, -.28], [0, .82, -.22], .032)
      // Two rigid hoops, four struts and crossed elastic suspension cords.
      for (const y of [.7, .98]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(.23, .014, 8, 40), blackMat)
        hoop.rotation.x = Math.PI / 2
        hoop.position.y = y
        g.add(hoop)
        const collar = new THREE.Mesh(new THREE.TorusGeometry(.145, .008, 8, 32), darkMat)
        collar.rotation.x = Math.PI / 2
        collar.position.y = y
        g.add(collar)
      }
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4
        const x = Math.cos(a), z = Math.sin(a)
        rod(g, [x * .23, .7, z * .23], [x * .23, .98, z * .23], .008)
        rod(g, [x * .23, .7, z * .23], [Math.cos(a + .35) * .145, .98, Math.sin(a + .35) * .145], .004, foamMat)
        rod(g, [x * .23, .98, z * .23], [Math.cos(a - .35) * .145, .7, Math.sin(a - .35) * .145], .004, foamMat)
      }
      rod(g, [0, .82, -.23], [0, .7, -.23], .012)
      const body = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .6, 48), bodyMat)
      body.position.y = .88
      body.castShadow = true
      g.add(body)
      const bottom = new THREE.Mesh(new THREE.CylinderGeometry(.14, .1, .08, 32), blackMat)
      bottom.position.y = .54
      g.add(bottom)
      // The filter support terminates at the bottom of its frame, never in its mesh.
      const clamp = rounded(.09, .075, .09, .012, blackMat)
      clamp.position.set(0, .59, -.28)
      g.add(clamp)
      const joints = [[0, .59, -.28], [.32, .66, -.15], [.32, 1.02, .4], [0, 1.1, .4]]
      for (let i = 0; i < joints.length - 1; i++) rod(g, joints[i], joints[i + 1], .012)
      for (const point of joints.slice(1, 3)) {
        const joint = new THREE.Mesh(new THREE.SphereGeometry(.026, 12, 8), blackMat)
        joint.position.set(...point as [number, number, number])
        g.add(joint)
      }
      const frame = new THREE.Mesh(new THREE.TorusGeometry(.24, .016, 10, 48), blackMat)
      frame.position.set(0, 1.34, .4)
      g.add(frame)
      const filterMat = std('#353a38', { map: grilleMaps.map, roughness: .95, metalness: 0 })
      for (const side of [-1, 1]) {
        const mesh = new THREE.Mesh(new THREE.CircleGeometry(.23, 48), filterMat)
        mesh.position.set(0, 1.34, .4 + side * .003)
        if (side < 0) mesh.rotation.y = Math.PI
        g.add(mesh)
      }
    })
    rig('grille', [0, .68, .08], g => {
      const grille = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .4, 48), grilleMat)
      grille.position.y = 1.38
      grille.castShadow = true
      g.add(grille)
      for (const y of [1.185, 1.575]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(.14, .008, 8, 40), darkMat)
        rim.rotation.x = Math.PI / 2
        rim.position.y = y
        g.add(rim)
      }
      for (const x of [-.14, .14]) rod(g, [x, 1.18, 0], [x, 1.58, 0], .007)
    })
    rig('capsule', [.57, .35, .2], g => {
      const capsule = new THREE.Mesh(new THREE.CylinderGeometry(.105, .105, .045, 32), darkMat)
      capsule.rotation.x = Math.PI / 2
      capsule.position.set(0, 1.36, 0)
      g.add(capsule)
      const diaphragm = new THREE.Mesh(new THREE.CircleGeometry(.095, 32), std('#c8ad6b', { metalness: .7, roughness: .4 }))
      diaphragm.position.set(0, 1.36, .024)
      g.add(diaphragm)
      rod(g, [0, 1.18, 0], [0, 1.26, 0], .025)
    })
    rig('pcb', [.55, .05, -.4], g => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(.16, .4, .014), green)
      board.position.y = .87
      g.add(board)
      const chip = rounded(.08, .1, .02, .005, darkMat)
      chip.position.set(0, .93, .017)
      g.add(chip)
      const capacitor = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .09, 16), blackMat)
      capacitor.position.set(.04, .73, .03)
      g.add(capacitor)
    })
    rig('connector', [.8, .02, .7], g => {
      const socket = new THREE.Mesh(new THREE.CylinderGeometry(.065, .065, .12, 24), darkMat)
      socket.position.y = .49
      g.add(socket)
      const plug = new THREE.Mesh(new THREE.CylinderGeometry(.065, .055, .16, 24), blackMat)
      plug.position.y = .35
      g.add(plug)
      const latch = rounded(.035, .05, .02, .004, chrome)
      latch.position.set(0, .37, .064)
      g.add(latch)
      rod(g, [0, .27, 0], [0, .22, 0], .025)
      const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, .24, 0), new THREE.Vector3(.2, .11, .24),
        new THREE.Vector3(.48, .035, .22), new THREE.Vector3(.6, .035, -.16)
      ]), 32, .014, 8), foamMat)
      cable.castShadow = true
      g.add(cable)
    })
    addPlaque(root, 'КОНДЕНСАТОРНИЙ', '48 В · павук · поп-фільтр · XLR', '#3f7bb0', 1.3, .8, 0, .55)
    addContact(root, 1.25, 1.25, .36, -.1)
  } else if (variant === 'lavalier') {
    /* Lavalier (lapel) mic: tiny capsule, tie clip, thin cable and 3.5 mm
     * jack, presented on a small clip stand. 1 unit ≈ 10 cm. */
    const standBase = new THREE.Mesh(new THREE.CylinderGeometry(.11, .12, .03, 28), darkMat)
    standBase.position.y = .015
    standBase.castShadow = true
    const standRod = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, .42, 10), chrome)
    standRod.position.set(0, .23, -.12)
    const standArm = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .14, 8), chrome)
    standArm.rotation.x = Math.PI / 2
    standArm.position.set(0, .43, -.06)

    rig('shell', [0, .34, 0], g => {
      g.add(standBase)
      g.add(standRod)
      g.add(standArm)
      const body = new THREE.Mesh(new THREE.CylinderGeometry(.07, .065, .3, 24), blackMat)
      body.position.y = .6
      body.castShadow = true
      g.add(body)
      const seam = new THREE.Mesh(new THREE.TorusGeometry(.067, .005, 6, 24), chrome)
      seam.rotation.x = Math.PI / 2
      seam.position.y = .49
      g.add(seam)
      // Tie clip: two springy prongs on the back.
      for (const side of [-1, 1]) {
        const prong = new THREE.Mesh(new THREE.BoxGeometry(.014, .28, .012), chrome)
        prong.position.set(side * .045, .56, -.075)
        prong.rotation.x = -.16
        g.add(prong)
      }
      const clipBridge = new THREE.Mesh(new THREE.BoxGeometry(.11, .014, .012), chrome)
      clipBridge.position.set(0, .42, -.085)
      g.add(clipBridge)
    })

    rig('grille', [0, .5, .14], g => {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(.075, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2), grilleMat)
      cap.position.y = .75
      cap.castShadow = true
      g.add(cap)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.074, .006, 8, 28), chrome)
      ring.rotation.x = Math.PI / 2
      ring.position.y = .75
      g.add(ring)
    })

    rig('capsule', [.22, .4, .18], g => {
      const capsule = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .09, 20), darkMat)
      capsule.position.y = .7
      capsule.castShadow = true
      g.add(capsule)
      const diaphragm = new THREE.Mesh(new THREE.CircleGeometry(.04, 24), new THREE.MeshPhysicalMaterial({
        color: '#d8b76a', metalness: .6, roughness: .32, side: THREE.DoubleSide
      }))
      diaphragm.rotation.x = -Math.PI / 2
      diaphragm.position.y = .748
      g.add(diaphragm)
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, .12, 6), std('#b2483a', { roughness: .8 }))
      wire.position.set(.02, .63, 0)
      g.add(wire)
    })

    rig('pcb', [-.24, .28, -.1], g => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(.06, .01, .12), green)
      board.position.y = .56
      board.castShadow = true
      g.add(board)
      const chip = new THREE.Mesh(new THREE.BoxGeometry(.035, .012, .035), std('#1f231f', { roughness: .55 }))
      chip.position.set(0, .57, .02)
      g.add(chip)
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .03, 10), std('#3a4a52', { metalness: .45, roughness: .4 }))
      cap.position.set(0, .575, -.03)
      g.add(cap)
    })

    rig('connector', [.28, .04, .42], g => {
      // Thin cable from the capsule down to a 3.5 mm jack.
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, .46, 0),
        new THREE.Vector3(.08, .3, .06),
        new THREE.Vector3(.26, .12, .14),
        new THREE.Vector3(.4, .09, .18)
      ])
      const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, .012, 8), std('#1c1f1e', { roughness: .85 }))
      cable.castShadow = true
      g.add(cable)
      const plug = new THREE.Mesh(new THREE.CylinderGeometry(.024, .024, .12, 14), chrome)
      plug.rotation.z = Math.PI / 2
      plug.position.set(.47, .09, .18)
      g.add(plug)
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, .05, 10), std('#d2b071', { metalness: .88, roughness: .22 }))
      tip.rotation.z = Math.PI / 2
      tip.position.set(.545, .09, .18)
      g.add(tip)
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .025, 14), std('#2b2e2c', { roughness: .6 }))
      sleeve.rotation.z = Math.PI / 2
      sleeve.position.set(.41, .09, .18)
      g.add(sleeve)
    })

    addPlaque(root, 'LAVALIER · петличковий', 'кліпса на одяг · тонкий кабель · 3,5 мм', '#8f6f3f', .95, .5)
    addContact(root, .62, .55, .34, 0)
  } else {
    /* 1 unit = 200 mm. Headset ≈210 × 200 mm; identical 80 × 96 mm
     * earcups, 24 mm shells, inward-facing cushions and a 140 mm boom.
     * Both cups rest on the desk; the headband joins their upper yokes. */
    rig('shell', [0, .65, -.2], g => {
      const band = new THREE.Mesh(new THREE.TorusGeometry(.44, .027, 10, 48, Math.PI), blackMat)
      band.position.y = .49
      band.scale.y = 1.12
      band.castShadow = true
      g.add(band)
      const pad = new THREE.Mesh(new THREE.TorusGeometry(.415, .025, 10, 48, Math.PI), foamMat)
      pad.position.y = .49
      pad.scale.y = 1.12
      g.add(pad)
      for (const side of [-1, 1]) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .12, 40), blackMat)
        cup.rotation.z = Math.PI / 2
        cup.scale.x = 1.2
        cup.position.set(side * .44, .25, 0)
        cup.castShadow = true
        g.add(cup)
        const cushion = new THREE.Mesh(new THREE.TorusGeometry(.155, .035, 12, 40), foamMat)
        cushion.rotation.y = side * Math.PI / 2
        cushion.scale.y = 1.2
        cushion.position.set(side * .365, .25, 0)
        g.add(cushion)
        const driver = new THREE.Mesh(new THREE.CircleGeometry(.145, 36), darkMat)
        driver.rotation.y = -side * Math.PI / 2
        driver.scale.y = 1.2
        driver.position.set(side * .376, .25, 0)
        g.add(driver)
        const cover = new THREE.Mesh(new THREE.CircleGeometry(.165, 36), bodyMat)
        cover.rotation.y = side * Math.PI / 2
        cover.scale.y = 1.2
        cover.position.set(side * .501, .25, 0)
        g.add(cover)
        const yokeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * .505, .29, -.15),
          new THREE.Vector3(side * .515, .44, -.12),
          new THREE.Vector3(side * .44, .49, 0),
          new THREE.Vector3(side * .515, .44, .12),
          new THREE.Vector3(side * .505, .29, .15)
        ])
        const yoke = new THREE.Mesh(new THREE.TubeGeometry(yokeCurve, 24, .014, 8), darkMat)
        g.add(yoke)
      }
      const boomCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-.49, .22, .08),
        new THREE.Vector3(-.48, .15, .25),
        new THREE.Vector3(-.3, .12, .42),
        new THREE.Vector3(-.1, .14, .44)
      ])
      const boom = new THREE.Mesh(new THREE.TubeGeometry(boomCurve, 28, .012, 8), darkMat)
      boom.castShadow = true
      g.add(boom)
    })

    rig('grille', [-.12, .18, .42], g => {
      const foam = new THREE.Mesh(new THREE.SphereGeometry(.062, 24, 16), foamMat)
      foam.position.set(-.1, .14, .44)
      foam.scale.set(1.35, .85, .85)
      foam.castShadow = true
      g.add(foam)
    })

    rig('capsule', [-.3, .3, .52], g => {
      const capsule = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, .07, 18), darkMat)
      capsule.rotation.z = Math.PI / 2
      capsule.position.set(-.1, .14, .44)
      capsule.castShadow = true
      g.add(capsule)
      const diaphragm = new THREE.Mesh(new THREE.CircleGeometry(.025, 20), std('#d8b76a', { metalness: .6, roughness: .35, side: THREE.DoubleSide }))
      diaphragm.rotation.y = Math.PI / 2
      diaphragm.position.set(-.135, .14, .44)
      g.add(diaphragm)
    })

    rig('pcb', [.52, .24, 0], g => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(.012, .1, .11), green)
      board.position.set(.44, .25, 0)
      board.castShadow = true
      g.add(board)
      const chip = new THREE.Mesh(new THREE.BoxGeometry(.016, .045, .045), std('#1f231f', { roughness: .55 }))
      chip.position.set(.446, .24, .02)
      g.add(chip)
      const jack = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .05, 12), chrome)
      jack.rotation.x = Math.PI / 2
      jack.position.set(.44, .19, -.06)
      g.add(jack)
    })

    rig('connector', [.45, .02, .42], g => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(.44, .12, -.13),
        new THREE.Vector3(.56, .06, -.2),
        new THREE.Vector3(.68, .035, -.05),
        new THREE.Vector3(.62, .035, .2)
      ])
      const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, .009, 8), foamMat)
      cable.castShadow = true
      g.add(cable)
      // USB-A metal shell: 12 × 4.5 × 15 mm, joined to its strain relief.
      const strain = rounded(.035, .032, .05, .006, darkMat)
      strain.position.set(.62, .035, .2)
      g.add(strain)
      const plug = rounded(.08, .045, .11, .009, blackMat)
      plug.position.set(.62, .035, .27)
      g.add(plug)
      for (const y of [.024, .046]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(.06, .003, .075), chrome)
        wall.position.set(.62, y, .36)
        g.add(wall)
      }
      for (const x of [.5915, .6485]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(.003, .022, .075), chrome)
        wall.position.set(x, .035, .36)
        g.add(wall)
      }
      const tongue = new THREE.Mesh(new THREE.BoxGeometry(.047, .006, .064), darkMat)
      tongue.position.set(.62, .031, .355)
      g.add(tongue)
      for (const x of [.604, .615, .626, .637]) {
        const contact = new THREE.Mesh(new THREE.BoxGeometry(.006, .001, .027), std('#c4a15b', { metalness: .8, roughness: .35 }))
        contact.position.set(x, .035, .365)
        g.add(contact)
      }
      for (const x of [.605, .635]) {
        const hole = new THREE.Mesh(new THREE.PlaneGeometry(.011, .013), darkMat)
        hole.rotation.x = -Math.PI / 2
        hole.position.set(x, .0476, .355)
        g.add(hole)
      }
    })

    addPlaque(root, 'ГАРНІТУРА · headset', 'навушники + мікрофон на штанзі', '#5b6f8f', 1.15, .62)
    addContact(root, .95, .62, .34, 0)
  }

  // Sound level bars appear only during the functional test.
  const meter = new THREE.Group()
  const meterAt = variant === 'dynamic'
    ? new THREE.Vector3(-.5, .55, .55)
    : variant === 'condenser'
      ? new THREE.Vector3(-.52, .5, .7)
      : variant === 'lavalier'
        ? new THREE.Vector3(-.34, .55, .4)
        : new THREE.Vector3(-.5, .42, .55)
  for (let i = 0; i < 7; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(.032, .18, .032), std('#df9a5b', { emissive: '#d86231', emissiveIntensity: .5 }))
    bar.position.set(0, .09, i * .06)
    meter.add(bar)
  }
  meter.position.copy(meterAt)
  meter.visible = false
  root.add(meter)
  const bars = meter.children as THREE.Mesh[]

  const sync = makeSync(rigs, order, (state, dt, clock) => {
    const run = testing(state.phase)
    meter.visible = run
    bars.forEach((bar, index) => {
      const scale = run ? .35 + Math.abs(Math.sin(clock * 3.2 + index * .7)) * 1.8 : .25
      bar.scale.y = scale
      bar.position.y = .09 * scale
    })
    ledRefs.forEach((led, index) => {
      const material = led.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = run ? 1.2 + Math.sin(clock * 4 + index) * .8 : .5
    })
    void dt
  })

  const camera = variant === 'lavalier'
    ? new THREE.Vector3(1.05, 1.05, 1.35)
    : variant === 'condenser'
      ? new THREE.Vector3(2.3, 2.1, 2.8)
      : variant === 'headset'
        ? new THREE.Vector3(1.7, 1.45, 1.95)
        : new THREE.Vector3(1.6, 1.5, 2.05)
  const target = variant === 'lavalier'
    ? new THREE.Vector3(0, .42, .1)
    : variant === 'condenser'
      ? new THREE.Vector3(0, .85, .05)
      : variant === 'headset'
        ? new THREE.Vector3(0, .55, .1)
        : new THREE.Vector3(0, .72, 0)
  return { root, camera, target, rigs, picks, sync }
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

const driveLabelTexture = (accent: string, title: string, sub: string, lines: string[]) =>
  canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#232722'
    ctx.fillRect(0, 0, w, h)
    const random = rng(257)
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = random() > .5 ? `rgba(255,255,255,${(random() * .04).toFixed(3)})` : `rgba(0,0,0,${(random() * .12).toFixed(3)})`
      ctx.fillRect(random() * w, random() * h, 1, 1)
    }
    ctx.fillStyle = accent
    ctx.fillRect(0, 0, 14, h)
    ctx.textAlign = 'left'
    ctx.fillStyle = '#f2eddf'
    const head = fitFont(ctx, title, w - 210, 44, 24, 700, '"Arial", sans-serif')
    ctx.fillText(head.text, 34, 72)
    ctx.fillStyle = '#c9d0c4'
    const note = fitFont(ctx, sub, w - 210, 22, 12, 600, '"Arial", sans-serif')
    ctx.fillText(note.text, 34, 106)
    ctx.font = '600 18px "Courier New", monospace'
    ctx.fillStyle = '#8f998b'
    lines.forEach((line, index) => ctx.fillText(line, 34, 140 + index * 24))
    ctx.fillStyle = accent
    ctx.fillRect(34, 206, 72, 6)
    ctx.strokeStyle = 'rgba(226,219,200,.25)'
    ctx.lineWidth = 2
    ctx.strokeRect(7, 7, w - 14, h - 14)
    const barRandom = rng(263)
    let x = 336
    while (x < w - 24) {
      const bar = 1 + Math.floor(barRandom() * 5)
      if (barRandom() > .36) {
        ctx.fillStyle = '#e9e4d8'
        ctx.fillRect(x, 120, bar, 70)
      }
      x += bar + 2
    }
    ctx.fillStyle = '#8f998b'
    ctx.font = '600 14px "Courier New", monospace'
    ctx.fillText('S/N 24-09 117 0842', 336, 214)
  })

function buildSsd(variant: string, order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  /* Real 2.5″ SATA SSD: 100 × 69.85 × 7 mm. One scene unit is 100 mm,
   * so the case is 1.0 × .699 × .07. */
  const L = 1
  const W = .699
  const H = .072

  const shellMat = std('#343b3d', { metalness: .65, roughness: .38, map: brushedTexture('#343b3d', [3, 2]) })
  const shellDark = std('#202729', { metalness: .55, roughness: .45 })
  const socketMat = std('#24282a', { roughness: .6, metalness: .16 })
  const dark = std('#2b302c', { roughness: .55, metalness: .2 })
  const green = std('#2f6b52', { roughness: .5, metalness: .08, map: pcbTexture() })
  const chipMat = std('#20241f', { roughness: .5, metalness: .1 })
  const gold = std('#d0a95f', { metalness: .88, roughness: .27 })
  const screwMat = std('#3f4541', { metalness: .65, roughness: .34 })
  const torx = torxGeometry()
  const leds: THREE.Mesh[] = []

  // Bottom aluminium tub (0–28 % of the height).
  const base = rounded(L, H * .4, W, .018, shellMat)
  base.position.y = H * .2
  base.receiveShadow = true
  root.add(base)
  const foot = new THREE.Mesh(new THREE.BoxGeometry(.9, .008, .6), std('#2a2f2b', { roughness: .9 }))
  foot.position.y = H * .405
  root.add(foot)
  const gasket = rounded(L * .985, .004, W * .985, .02, std('#333834', { roughness: .8 }))
  gasket.position.y = H * .44
  root.add(gasket)

  // The SATA connector housing is part of the case, so it stays in place while
  // the lid, board and chips lift away.
  rig('connector', [.64, .16, 0], g => {
    // L-shaped SATA shroud: short 7-pin data block + taller 15-pin power block.
    const data = rounded(.075, H * .55, .19, .008, socketMat)
    data.position.set(.5375, H * .34, .145)
    g.add(data)
    const power = rounded(.075, H * .72, .29, .008, socketMat)
    power.position.set(.5375, H * .36, -.135)
    g.add(power)
    const divider = new THREE.Mesh(new THREE.BoxGeometry(.075, H * .55, .03), std('#141819', { roughness: .7 }))
    divider.position.set(.5375, H * .34, .02)
    g.add(divider)
    const dataPins: THREE.BufferGeometry[] = []
    for (let i = 0; i < 7; i++) {
      dataPins.push(placedGeometry(new THREE.BoxGeometry(.005, .006, .022), new THREE.Vector3(.5775, H * .34, .075 + i * .024)))
    }
    mergeInto(g, dataPins, gold, true)
    const powerPins: THREE.BufferGeometry[] = []
    for (let i = 0; i < 15; i++) {
      powerPins.push(placedGeometry(new THREE.BoxGeometry(.005, .006, .013), new THREE.Vector3(.5775, H * .36, -.263 + i * .018)))
    }
    mergeInto(g, powerPins, gold, true)
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(.02, .004, .15), gold)
    tongue.position.set(.56, H * .31, .145)
    g.add(tongue)
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(.11, .05), new THREE.MeshStandardMaterial({
      map: chipTexture('SATA', 'III · 6G'), roughness: .8, polygonOffset: true, polygonOffsetFactor: -1
    }))
    mark.rotation.y = -Math.PI / 2
    mark.position.set(.506, H * .35, -.135)
    g.add(mark)
  })

  rig('cables', [.7, .2, .58], g => {
    const dataMat = std('#8d3830', { roughness: .82 })
    const powerMat = std('#252927', { roughness: .85 })
    const dataCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(.62, H * .34, .145),
      new THREE.Vector3(.83, H * .33, .3),
      new THREE.Vector3(1.08, H * .2, .52)
    ])
    const powerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(.62, H * .36, -.135),
      new THREE.Vector3(.84, H * .33, -.34),
      new THREE.Vector3(1.1, H * .2, -.6)
    ])
    const data = new THREE.Mesh(new THREE.TubeGeometry(dataCurve, 20, .017, 8), dataMat)
    data.castShadow = true
    g.add(data)
    const power = new THREE.Mesh(new THREE.TubeGeometry(powerCurve, 20, .024, 8), powerMat)
    power.castShadow = true
    g.add(power)
    for (const [z, x, y, width] of [[.145, .615, H * .34, .19], [-.135, .615, H * .36, .29]] as const) {
      const plug = rounded(.07, .043, width, .004, socketMat)
      plug.position.set(x, y, z)
      g.add(plug)
    }
  })

  rig('lid', [0, .92, 0], g => {
    const lid = rounded(L, .008, W, .003, shellMat)
    lid.position.y = H - .004
    lid.castShadow = lid.receiveShadow = true
    g.add(lid)
    for (const z of [-W / 2 + .006, W / 2 - .006]) {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(L, .035, .012), shellDark)
      rim.position.set(0, .0465, z); g.add(rim)
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(.012, .035, W - .024), shellDark)
    back.position.set(-.494, .0465, 0); g.add(back)
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.76, .44), new THREE.MeshStandardMaterial({
      map: driveLabelTexture('#205979', '2.5 SATA SSD · 1 TB', 'SOLID STATE DRIVE · 6 Gb/s', ['3D NAND · no moving parts', '100 × 70 × 7 mm', 'DATA 7-pin / POWER 15-pin']),
      roughness: .82, polygonOffset: true, polygonOffsetFactor: -3
    }))
    label.rotation.x = -Math.PI / 2
    label.position.set(-.08, H + .0001, .015)
    g.add(label)
    for (const [x, z] of [[-.43, -.3], [.43, -.3], [-.43, .3], [.43, .3]] as const) {
      // Recessed screw well + Torx head, as on a real 2.5″ drive.
      const well = new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, .006, 16), std('#4a504c', { roughness: .6 }))
      well.position.set(x, H * .99, z)
      g.add(well)
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(.024, .024, .008, 12), screwMat)
      screw.position.set(x, H * 1.015, z)
      g.add(screw)
      const star = new THREE.Mesh(torx, std('#aeb4af', { metalness: .82, roughness: .28 }))
      star.scale.setScalar(.5)
      star.rotation.x = -Math.PI / 2
      star.position.set(x, H * 1.021, z)
      g.add(star)
    }
    const seal = new THREE.Mesh(new THREE.CircleGeometry(.04, 18), std('#c8a15f', { roughness: .7 }))
    seal.rotation.x = -Math.PI / 2
    seal.position.set(.4, H * 1.003, -.26)
    g.add(seal)
  })

  rig('pcb', [0, .34, 0], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(L * .94, .012, W * .89), green)
    board.position.y = H * .56
    board.castShadow = true
    g.add(board)
    for (let i = 0; i < 7; i++) {
      const trace = new THREE.Mesh(new THREE.BoxGeometry(.5, .003, .006), std('#c9a45c', { metalness: .55, roughness: .4, transparent: true, opacity: .55 }))
      trace.position.set(-.1 + (i % 2) * .08, H * .567, -.27 + i * .09)
      g.add(trace)
    }
    for (const [x, z] of [[-.39, -.24], [.39, -.24], [-.39, .24], [.39, .24]] as const) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(.026, .026, .006, 14), gold)
      hole.position.set(x, H * .567, z)
      g.add(hole)
    }
  })

  rig('nand', [0, .58, .42], g => {
    for (const [x, z, label] of [[-.3, -.16, 'NAND'], [-.3, .16, 'NAND'], [.02, -.16, 'NAND'], [.02, .16, 'NAND']] as const) {
      const chip = new THREE.Mesh(new RoundedBoxGeometry(.23, .012, .21, 2, .003), chipMat)
      chip.position.set(x, .0524, z)
      chip.castShadow = true
      g.add(chip)
      const top = new THREE.Mesh(new THREE.PlaneGeometry(.17, .14), new THREE.MeshStandardMaterial({
        map: chipTexture(label, '128G · 3D'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
      }))
      top.rotation.x = -Math.PI / 2
      top.position.set(x, .0585, z)
      g.add(top)
    }
  })

  rig('controller', [0, .58, -.42], g => {
    const chip = new THREE.Mesh(new RoundedBoxGeometry(.26, .014, .26, 2, .003), chipMat)
    chip.position.set(.32, .0534, 0)
    chip.castShadow = true
    g.add(chip)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.2, .2), new THREE.MeshStandardMaterial({
      map: chipTexture('LX-500', '8 CH · SATA'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
    }))
    top.rotation.x = -Math.PI / 2
    top.position.set(.32, .0605, 0)
    g.add(top)
    const dram = new THREE.Mesh(new THREE.BoxGeometry(.13, .01, .09), chipMat)
    dram.position.set(.12, .0514, -.24)
    g.add(dram)
    const led = new THREE.Mesh(new THREE.BoxGeometry(.018, .01, .018), std('#8fd0a0', { emissive: '#7acf93', emissiveIntensity: .6 }))
    led.position.set(.45, .0514, .1)
    g.add(led)
    leds.push(led)
  })

  const activity = new THREE.Group()
  for (let i = 0; i < 4; i++) {
    const led = new THREE.Mesh(new THREE.BoxGeometry(.016, .01, .016), std('#9cd8ac', { emissive: '#7acf93', emissiveIntensity: 0 }))
    led.position.set(-.36 + i * .1, H * .85, -.28)
    activity.add(led)
    leds.push(led)
  }
  activity.visible = false
  root.add(activity)

  // Keep the SATA interface self-explanatory from the front.
  addPlaque(root, 'SSD 2,5″ SATA', '100 × 70 × 7 мм · SATA III · NAND', '#3f6b58', .9, .62)
  addContact(root, 1.35, 1.05, .36, 0)

  const sync = makeSync(rigs, order, (state, dt, clock) => {
    const run = testing(state.phase)
    activity.visible = run
    leds.forEach((led, index) => {
      const material = led.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = run ? 1.5 * (Math.sin(clock * 9 + index * 1.7) > .1 ? 1 : .05) : .5
    })
    void dt
  })

  return { root, camera: new THREE.Vector3(1.5, 1.2, 1.78), target: new THREE.Vector3(-.02, .08, .04), rigs, picks, sync }
}

/* ---------- memory: RAM modules ---------- */

const ramLabel = (title: string, spec: string, accent: string) =>
  new THREE.MeshStandardMaterial({
    map: canvasTexture(512, 192, (ctx, w, h) => {
      ctx.fillStyle = '#20251f'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = accent
      ctx.fillRect(0, 0, 12, h)
      ctx.textAlign = 'left'
      ctx.fillStyle = '#f0ebdc'
      const head = fitFont(ctx, title, w - 190, 56, 30, 700, '"Arial", sans-serif')
      ctx.fillText(head.text, 30, 72)
      ctx.fillStyle = '#c6cdc0'
      const line = fitFont(ctx, spec, w - 190, 25, 14, 600, '"Arial", sans-serif')
      ctx.fillText(line.text, 30, 106)
      ctx.fillStyle = '#98a193'
      ctx.font = '600 18px "Courier New", monospace'
      ctx.fillText('Серія LX · DDR · 288 контактів', 30, 138)
      ctx.fillStyle = accent
      ctx.fillRect(30, 156, 70, 6)
      ctx.strokeStyle = 'rgba(230,224,206,.3)'
      ctx.lineWidth = 2
      ctx.strokeRect(7, 7, w - 14, h - 14)
      const barRandom = rng(191)
      let x = 388
      while (x < w - 24) {
        const bar = 1 + Math.floor(barRandom() * 5)
        if (barRandom() > .35) {
          ctx.fillStyle = '#e6e2d6'
          ctx.fillRect(x, 52, bar, 70)
        }
        x += bar + 2
      }
      ctx.fillStyle = '#8b9486'
      ctx.font = '600 14px "Courier New", monospace'
      ctx.fillText('S/N 24-09 117 0842', 388, 148)
    }),
    roughness: .82, polygonOffset: true, polygonOffsetFactor: -2
  })

function buildRam(variant: string, order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  /* Real DIMM: 133.35 × 31.25 mm, PCB ≈ 1.2 mm. One scene unit is 50 mm,
   * so the module is 2.6 long × .61 high, and chips add ~.02 per side. */
  const L = 2.6
  const PCB_H = .54
  const PCB_T = .024
  const ddr5 = variant === 'ddr5'
  const baseY = ddr5 ? .10 : .19
  // DDR4 and DDR5 keyways sit on opposite sides of the centre line.
  const notch = ddr5 ? .34 : -.24
  const notches: Array<[number, string]> = [[0, 'A1'], [0, 'B1']]
  void notches

  const boardMat = std('#173a2b', { roughness: .58, metalness: .08, map: pcbTexture() })
  const moduleMat = std(ddr5 ? '#161a18' : '#173a2b', { roughness: .55, metalness: .1, map: pcbTexture() })
  const slotMat = std('#191d1a', { roughness: .62, metalness: .08 })
  const chipMat = std('#1c211d', { roughness: .5, metalness: .12 })
  const gold = std('#d0a95f', { metalness: .9, roughness: .24 })
  const latchMat = physical('#e7e1d1', .52, .02, .18)
  const screwMat = std('#4b504b', { metalness: .65, roughness: .34 })
  const traceMat = std('#c7a25a', { metalness: .5, roughness: .4, transparent: true, opacity: .45 })

  const board = rounded(L + .34, .06, 1.5, .03, boardMat)
  board.position.y = .03
  board.receiveShadow = true
  root.add(board)
  for (const [x, z] of [[-1.36, -.62], [1.36, -.62], [-1.36, .62], [1.36, .62]] as const) {
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .01, 18), gold)
    hole.position.set(x, .065, z)
    root.add(hole)
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(.024, .024, .012, 12), screwMat)
    screw.position.set(x, .072, z)
    root.add(screw)
  }
  for (let i = 0; i < 14; i++) {
    const trace = new THREE.Mesh(new THREE.BoxGeometry(.1 + (i % 3) * .08, .003, .01), traceMat)
    trace.position.set(-1.15 + (i % 5) * .55, .064, -.32 + Math.floor(i / 5) * .26)
    root.add(trace)
  }

  const stripZ = [-.36, .36]
  stripZ.forEach((z, index) => {
    if (ddr5) {
      const floor = rounded(2.78, .035, .16, .006, slotMat)
      floor.position.set(0, .0775, z); root.add(floor)
      for (const side of [-1, 1]) {
        const wall = rounded(2.78, .12, .035, .005, slotMat)
        wall.position.set(0, .14, z + side * .0575); root.add(wall)
      }
      const keyway = new THREE.Mesh(new THREE.BoxGeometry(.06, .055, .08), slotMat)
      keyway.position.set(notch, .1225, z); root.add(keyway)
    } else {
      const slot = rounded(2.78, .12, .15, .012, slotMat)
      slot.position.set(0, .12, z)
      root.add(slot)
      const channel = new THREE.Mesh(new THREE.BoxGeometry(2.56, .035, .09), std('#0c100d', { roughness: .85 }))
      channel.position.set(0, .185, z)
      root.add(channel)
      const key = new THREE.Mesh(new THREE.BoxGeometry(.07, .055, .14), slotMat)
      key.position.set(notch, .185, z)
      root.add(key)
      for (const side of [-1, 1]) {
        const pin = new THREE.Mesh(new THREE.BoxGeometry(1.05, .006, .025), gold)
        pin.position.set(side * .67, .188, z)
        root.add(pin)
      }
    }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.24, .1), new THREE.MeshStandardMaterial({
      map: chipTexture(index === 0 ? 'A1' : 'B1', index === 0 ? 'CHANNEL A' : 'CHANNEL B'),
      roughness: .76, polygonOffset: true, polygonOffsetFactor: -1
    }))
    label.rotation.x = -Math.PI / 2
    label.position.set(0, .062, z + (index === 0 ? -.2 : .2))
    root.add(label)
  })

  const dual = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .14), new THREE.MeshStandardMaterial({
    map: silkTexture('DUAL CHANNEL', 'A1 + B1 · шина ширша вдвічі', '#f0d8a8'),
    transparent: true, roughness: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
  }))
  dual.rotation.x = -Math.PI / 2
  dual.position.set(0, .064, .64)
  root.add(dual)

  const buildModule = (id: string, z: number) => rig(id, [0, 1.05, 0], g => {
    // PCB with the key notch cut out of the contact edge.
    const shape = new THREE.Shape()
    shape.moveTo(-L / 2, 0)
    shape.lineTo(notch - .036, 0)
    shape.lineTo(notch - .036, .062)
    shape.lineTo(notch + .036, .062)
    shape.lineTo(notch + .036, 0)
    shape.lineTo(L / 2, 0)
    shape.lineTo(L / 2, PCB_H - .03)
    shape.lineTo(L / 2 - .03, PCB_H)
    shape.lineTo(-L / 2 + .03, PCB_H)
    shape.lineTo(-L / 2, PCB_H - .03)
    shape.closePath()
    const pcb = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: PCB_T, bevelEnabled: false }), moduleMat)
    pcb.position.set(0, baseY, z - PCB_T / 2)
    pcb.castShadow = pcb.receiveShadow = true
    g.add(pcb)

    // Gold contact row, interrupted by the key notch.
    const segments: Array<[number, number]> = [[-L / 2, notch - .038], [notch + .038, L / 2]]
    const contacts: THREE.BufferGeometry[] = []
    for (const [x0, x1] of segments) {
      contacts.push(placedGeometry(new THREE.BoxGeometry(x1 - x0, .072, PCB_T + .006), new THREE.Vector3((x0 + x1) / 2, baseY + .036, z)))
    }
    mergeInto(g, contacts, gold, true)
    for (const side of [-1, 1]) {
      const notchEdge = new THREE.Mesh(new THREE.BoxGeometry(.006, .07, PCB_T + .006), std('#0d110e', { roughness: .75 }))
      notchEdge.position.set(notch + side * .039, baseY + .035, z)
      g.add(notchEdge)
    }

    // Eight DRAM chips per side.
    const chipGeo = new RoundedBoxGeometry(.2, .13, .014, 2, .005)
    const chipXs = [-1.05, -.79, -.53, -.27, -.01, .25, .51, .77]
    const chips: THREE.BufferGeometry[] = []
    for (const side of [-1, 1]) {
      chipXs.forEach((x, i) => {
        // Leave the DDR5 PMIC area on the front clear.
        if (ddr5 && side > 0 && x > .4) return
        chips.push(placedGeometry(chipGeo, new THREE.Vector3(x, baseY + .3, z + side * (PCB_T / 2 + .008))))
        void i
      })
    }
    mergeInto(g, chips, chipMat, true)
    chipGeo.dispose()

    if (ddr5) {
      // PMIC + inductors, the most recognisable DDR5 difference up close.
      const pmic = new THREE.Mesh(new RoundedBoxGeometry(.22, .1, .02, 2, .004), chipMat)
      pmic.position.set(.55, baseY + .44, z + PCB_T / 2 + .012)
      g.add(pmic)
      for (const x of [.85, 1.05]) {
        const coil = new THREE.Mesh(new THREE.BoxGeometry(.09, .07, .045), std('#43494a', { metalness: .5, roughness: .4 }))
        coil.position.set(x, baseY + .3, z + PCB_T / 2 + .025)
        g.add(coil)
      }
      const aluminium = std('#63747c', { metalness: .72, roughness: .34 })
      const ribs = std('#33454d', { metalness: .7, roughness: .4 })
      for (const side of [-1, 1]) {
        const spreader = rounded(2.44, .40, .035, .018, aluminium)
        spreader.position.set(0, baseY + .34, z + side * .083)
        spreader.castShadow = true; g.add(spreader)
        for (const x of [-1.1, -.96, -.82, .82, .96, 1.1]) {
          const fin = rounded(.065, .35, .025, .009, ribs)
          fin.position.set(x, baseY + .36, z + side * .11)
          fin.rotation.z = side * -.13; g.add(fin)
        }
        const label = new THREE.Mesh(new THREE.PlaneGeometry(1.25, .27), ramLabel('DDR5 · 16 GB', '5600 MT/s · 1.1 В', '#b04a22'))
        label.rotation.y = side < 0 ? Math.PI : 0
        label.position.set(0, baseY + .35, z + side * .102)
        g.add(label)
      }
      const crown = rounded(2.46, .055, .20, .016, ribs)
      crown.position.set(0, baseY + .565, z); crown.castShadow = true; g.add(crown)
      for (let i = 0; i < 12; i++) {
        const ridge = rounded(.085, .025, .21, .007, aluminium)
        ridge.position.set(-1.1 + i * .2, baseY + .602, z); g.add(ridge)
      }
    } else {
      const label = new THREE.Mesh(new THREE.PlaneGeometry(1.15, .38), ramLabel('DDR4 · 8 GB', '2666 MT/s · CL16 · 1.2 В', '#8a6a2f'))
      label.position.set(-.02, baseY + .35, z + PCB_T / 2 + .0305)
      g.add(label)
      const sticker = new THREE.Mesh(new THREE.PlaneGeometry(.35, .12), new THREE.MeshStandardMaterial({
        map: chipTexture('DDR4', '1.2 V'), roughness: .8, polygonOffset: true, polygonOffsetFactor: -1
      }))
      sticker.position.set(-.9, baseY + .4, z + PCB_T / 2 + .0312)
      g.add(sticker)
    }

    const led = new THREE.Mesh(new THREE.BoxGeometry(.04, .014, .04), std('#e0c078', {
      emissive: '#d9a13d', emissiveIntensity: .5, roughness: .35
    }))
    led.position.set(-1.16, baseY + PCB_H - .03, z + PCB_T / 2 + .01)
    g.add(led)
  })
  buildModule('dimm-a', -.36)
  buildModule('dimm-b', .36)

  const buildLatch = (id: string, z: number) => rig(id, [0, .36, 0], g => {
    for (const side of [-1, 1]) {
      const x = side * (ddr5 ? 1.365 : 1.4)
      const clip = rounded(.075, ddr5 ? .22 : .3, .19, .022, latchMat)
      clip.position.set(x, ddr5 ? .25 : .3, z)
      clip.castShadow = true
      g.add(clip)
      const head = rounded(.13, .08, .24, .025, latchMat)
      head.position.set(x, ddr5 ? .39 : .48, z)
      g.add(head)
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(.055, .07, .08), latchMat)
      tooth.position.set(x - side * (ddr5 ? .0375 : .045), ddr5 ? .3 : .19, z)
      g.add(tooth)
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .16, 12), std('#c9c3b2', { roughness: .6 }))
      hinge.rotation.x = Math.PI / 2
      hinge.position.set(x, .15, z)
      g.add(hinge)
    }
  })
  buildLatch('latch-a', -.36)
  buildLatch('latch-b', .36)

  addPlaque(
    root,
    ddr5 ? 'RAM DDR5' : 'RAM DDR4',
    ddr5 ? '133,35 × 31,25 мм · ключ праворуч · PMIC' : '133,35 × 31,25 мм · ключ ліворуч · 8 ГБ',
    ddr5 ? '#b04a22' : '#8a6a2f',
    1.3,
    1.02
  )
  addContact(root, 3.25, 1.85, .38, .02)

  const sync = makeSync(rigs, order, undefined, { install: true })
  return { root, camera: new THREE.Vector3(2.15, 1.9, 2.6), target: new THREE.Vector3(0, .42, .06), rigs, picks, sync }
}

/* ---------- memory: ROM / BIOS ---------- */

const biosLabelTexture = () => canvasTexture(512, 256, (ctx, w, h) => {
  ctx.fillStyle = '#e8e2d2'
  ctx.fillRect(0, 0, w, h)
  const random = rng(233)
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = random() > .5 ? `rgba(255,255,255,${(random() * .08).toFixed(3)})` : `rgba(60,56,44,${(random() * .05).toFixed(3)})`
    ctx.fillRect(random() * w, random() * h, 1, 1)
  }
  ctx.fillStyle = '#2f5b45'
  ctx.fillRect(0, 0, w, 16)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#232a24'
  ctx.font = '700 118px "Arial", sans-serif'
  ctx.fillText('BIOS', 30, 124)
  ctx.fillStyle = '#3d4a3f'
  ctx.font = '600 27px "Arial", sans-serif'
  ctx.fillText('UEFI · 16 MB', 32, 168)
  ctx.font = '600 24px "Courier New", monospace'
  ctx.fillStyle = '#5a6559'
  ctx.fillText('DIP-8 · 8 ніжок · 3.3 V', 32, 204)
  ctx.fillStyle = '#2f5b45'
  ctx.fillRect(32, 230, 84, 7)
  ctx.strokeStyle = '#b6aa93'
  ctx.lineWidth = 3
  ctx.strokeRect(6, 6, w - 12, h - 12)
  const barRandom = rng(239)
  let x = 360
  while (x < w - 24) {
    const bar = 1 + Math.floor(barRandom() * 5)
    if (barRandom() > .36) {
      ctx.fillStyle = '#333a32'
      ctx.fillRect(x, 182, bar, 52)
    }
    x += bar + 2
  }
})

const memoryLabel = (group: THREE.Group, text: string, x: number, y: number, z: number, width: number, depth = .18) => {
  const map = canvasTexture(256, Math.max(64, Math.min(256, Math.round(256 * depth / width))), (ctx, w, h) => {
    ctx.fillStyle = '#142922'; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#fff8df'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    const font = fitFont(ctx, text, w - 16, Math.floor(h * .72), 12, 700, 'Arial')
    ctx.fillText(font.text, w / 2, h / 2)
  })
  const label = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), std('#ffffff', { map, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }))
  label.rotation.x = -Math.PI / 2; label.position.set(x, y, z); group.add(label)
}

const memoryArrow = (group: THREE.Group, from: [number, number], to: [number, number], color: string) => {
  const start = new THREE.Vector3(from[0], .088, from[1])
  const end = new THREE.Vector3(to[0], .088, to[1])
  const direction = end.clone().sub(start).normalize()
  const material = std(color, { roughness: .8 })
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, start.distanceTo(end) - .08, 8), material)
  shaft.position.copy(start.clone().add(end).multiplyScalar(.5).addScaledVector(direction, -.04))
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction)
  const tip = new THREE.Mesh(new THREE.ConeGeometry(.045, .08, 12), material)
  tip.position.copy(end.clone().addScaledVector(direction, -.04)); tip.quaternion.copy(shaft.quaternion)
  group.add(shaft, tip)
}

function buildRom(order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  /* A DIP-8 BIOS chip on a small motherboard fragment. One scene unit is
   * 25 mm, so the chip body is ≈ 9 × 6 mm (.37 × .25) and stands .16 high.
   * Eight legs go into an eight-pin socket with pin-1 marks. */
  const boardMat = std('#1d4230', { roughness: .56, metalness: .08, map: pcbTexture() })
  const socketMat = std('#1a1e1b', { roughness: .6, metalness: .08 })
  const chipMat = std('#20241f', { roughness: .5, metalness: .1 })
  const metal = std('#b8bdb8', { metalness: .88, roughness: .24 })
  const gold = std('#d0a95f', { metalness: .9, roughness: .25 })
  const blue = std('#2f5b7c', { roughness: .55, metalness: .08 })
  const greenLed = std('#7fc693', { emissive: '#6fbf87', emissiveIntensity: .5, roughness: .4 })
  const legMat = std('#c9cec9', { metalness: .85, roughness: .28 })

  const board = rounded(2.2, .07, 1.5, .026, boardMat)
  board.position.y = .035
  board.receiveShadow = true
  root.add(board)
  for (const [x, z] of [[-.82, -.42], [.82, -.42], [-.82, .42], [.82, .42]] as const) {
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .01, 16), gold)
    hole.position.set(x, .072, z)
    root.add(hole)
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .012, 12), std('#4b504b', { metalness: .65, roughness: .34 }))
    screw.position.set(x, .078, z)
    root.add(screw)
  }

  // Silkscreen outline and labels make the socket read as BIOS on a board.
  for (const [w, d, x, z] of [[.56, .02, 0, -.24], [.56, .02, 0, .24], [.02, .5, -.28, 0], [.02, .5, .28, 0]] as const) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(w, .003, d), std('#d8dfc4', { roughness: .8 }))
    line.position.set(x, .0715, z)
    root.add(line)
  }
  const silk = new THREE.Mesh(new THREE.PlaneGeometry(.56, .105), new THREE.MeshStandardMaterial({
    map: silkTexture('BIOS / UEFI', 'флеш-пам’ять запуску · 16 МБ'),
    transparent: true, roughness: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
  }))
  silk.rotation.x = -Math.PI / 2
  silk.position.set(.56, .0718, -.31)
  root.add(silk)
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(.045, .09, 4), std('#d8dfc4', { roughness: .8 }))
  arrow.rotation.x = -Math.PI / 2
  arrow.rotation.z = Math.PI / 4
  arrow.position.set(-.33, .073, -.2)
  root.add(arrow)

  // Eight-pin socket: plastic base, two rows of four contacts, pin-1 notch.
  const socket = rounded(.5, .07, .4, .014, socketMat)
  socket.position.set(0, .1, 0)
  root.add(socket)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const hole = new THREE.Mesh(new THREE.BoxGeometry(.032, .012, .045), std('#0a0d0b', { roughness: .9 }))
      hole.position.set(-.15 + i * .1, .137, side * .16)
      root.add(hole)
      const contact = new THREE.Mesh(new THREE.BoxGeometry(.05, .008, .012), gold)
      contact.position.set(-.15 + i * .1, .139, side * .182)
      root.add(contact)
    }
  }
  const pinOne = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .012, 12), std('#d8dfc4', { roughness: .7 }))
  pinOne.position.set(-.21, .14, -.14)
  root.add(pinOne)

  // CMOS battery in a proper holder.
  const holder = new THREE.Mesh(new THREE.CylinderGeometry(.185, .185, .028, 32), socketMat)
  holder.position.set(.55, .085, .3)
  root.add(holder)
  const holderRing = new THREE.Mesh(new THREE.TorusGeometry(.168, .015, 8, 32), metal)
  holderRing.rotation.x = Math.PI / 2
  holderRing.position.set(.55, .102, .3)
  root.add(holderRing)
  const cmosLabel = new THREE.Mesh(new THREE.PlaneGeometry(.3, .12), new THREE.MeshStandardMaterial({
    map: chipTexture('CMOS', 'CR2032 · 3V'), roughness: .8, polygonOffset: true, polygonOffsetFactor: -1
  }))
  cmosLabel.rotation.x = -Math.PI / 2
  cmosLabel.position.set(.55, .074, .1)
  root.add(cmosLabel)

  // Clear-CMOS jumper and a power LED.
  for (let i = 0; i < 3; i++) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .05, 8), gold)
    pin.position.set(-.62 + i * .05, .075, .34)
    root.add(pin)
  }
  const jumper = new THREE.Mesh(new THREE.BoxGeometry(.075, .04, .045), blue)
  jumper.position.set(-.62, .098, .34)
  root.add(jumper)
  const led = new THREE.Mesh(new THREE.BoxGeometry(.045, .016, .045), greenLed)
  led.position.set(-.8, .062, .34)
  root.add(led)

  // Two spring clips press the package ends without covering the label.
  rig('clip', [0, .72, 0], g => {
    for (const side of [-1, 1]) {
      const x = side * .21
      const top = new THREE.Mesh(new THREE.BoxGeometry(.04, .014, .4), metal)
      top.position.set(x, .292, 0)
      top.castShadow = true
      g.add(top)
      for (const z of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(.032, .17, .018), metal)
        arm.position.set(x, .21, z * .19)
        g.add(arm)
        const foot = new THREE.Mesh(new THREE.BoxGeometry(.055, .018, .04), metal)
        foot.position.set(x, .13, z * .19)
        g.add(foot)
      }
    }
  })

  rig('bios', [0, .42, 0], g => {
    const body = new THREE.Mesh(new RoundedBoxGeometry(.37, .15, .25, 2, .012), chipMat)
    body.position.set(0, .205, 0)
    body.castShadow = true
    g.add(body)
    // Pin-1 notch and dot, the classic DIP orientation marks.
    const notch = new THREE.Mesh(new THREE.BoxGeometry(.055, .03, .006), std('#0c0f0d', { roughness: .9 }))
    notch.position.set(-.13, .24, -.126)
    g.add(notch)
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .01, 12), std('#cfc9b6', { roughness: .5 }))
    dot.position.set(-.14, .283, .07)
    g.add(dot)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.31, .2), new THREE.MeshStandardMaterial({
      map: biosLabelTexture(),
      roughness: .78, polygonOffset: true, polygonOffsetFactor: -3
    }))
    top.rotation.x = -Math.PI / 2
    top.position.set(.01, .2845, 0)
    g.add(top)
    // DIP shoulders bend down into the socket's two rows of holes.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = -.15 + i * .1
        const shoulder = new THREE.Mesh(new THREE.BoxGeometry(.012, .012, .04), legMat)
        shoulder.position.set(x, .17, side * .145)
        g.add(shoulder)
        const pin = new THREE.Mesh(new THREE.BoxGeometry(.012, .075, .012), legMat)
        pin.position.set(x, .1325, side * .16)
        g.add(pin)
      }
    }
  })

  rig('battery', [.3, .28, .28], g => {
    const cell = new THREE.Mesh(new THREE.CylinderGeometry(.155, .155, .04, 32), std('#c9cdc7', { metalness: .82, roughness: .28 }))
    cell.position.set(.55, .125, .3)
    cell.castShadow = true
    g.add(cell)
    const face = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, .003, 32), std('#8d938c', { metalness: .6, roughness: .4 }))
    face.position.set(.55, .147, .3)
    g.add(face)
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(.16, .08), new THREE.MeshStandardMaterial({
      map: chipTexture('CR2032', '3V'), roughness: .8
    }))
    mark.rotation.x = -Math.PI / 2
    mark.position.set(.55, .15, .3)
    g.add(mark)
  })

  const chipset = rounded(.48, .075, .38, .02, chipMat)
  chipset.position.set(-.65, .1075, -.12); root.add(chipset)
  memoryLabel(root, 'ЧІПСЕТ', -.65, .148, -.12, .44, .16)
  const rtc = rounded(.28, .04, .2, .01, chipMat)
  rtc.position.set(-.2, .09, .43); root.add(rtc)
  memoryLabel(root, 'CMOS', -.2, .114, .43, .26, .12)
  memoryLabel(root, 'BIOS', 0, .075, -.4, .46, .18)
  memoryLabel(root, 'ПРОГРАМА ЗАПУСКУ', -.46, .075, -.62, 1.15, .16)
  memoryLabel(root, 'БАТАРЕЯ · 3 В', .65, .075, .59, .68, .16)
  memoryArrow(root, [-.28, -.12], [-.4, -.12], '#eeb14a')
  memoryArrow(root, [.35, .43], [-.04, .43], '#69cad6')
  memoryArrow(root, [-.36, .43], [-.65, .1], '#69cad6')
  addContact(root, 2.35, 1.65, .36, .02)

  return { root, camera: new THREE.Vector3(.8, 1.8, 2.2), target: new THREE.Vector3(0, .15, .02), rigs, picks, sync: makeSync(rigs, order) }
}

/* ---------- memory: cache levels ---------- */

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

  const board = rounded(2.7, .08, 1.9, .03, packageMat)
  board.position.y = .04; root.add(board)
  const socket = rounded(1.55, .075, 1.4, .025, dieMat)
  socket.position.set(-.48, .1175, -.02); root.add(socket)
  const pack = rounded(1.36, .04, 1.22, .018, packageMat)
  pack.position.set(-.48, .175, -.02); root.add(pack)
  // The rear half of the heat spreader remains seated; the front is a
  // teaching cutaway, not a claim that cache consists of removable plates.
  const lid = rounded(1.22, .09, .46, .025, metal)
  lid.position.set(-.48, .24, -.36); root.add(lid)
  memoryLabel(root, 'CPU', -.48, .288, -.36, .46, .2)
  const die = rounded(1.2, .025, .55, .009, dieMat)
  die.position.set(-.48, .2075, .18); root.add(die)
  for (const side of [-1, 1]) {
    const frame = rounded(.055, .055, 1.35, .008, metal)
    frame.position.set(-.48 + side * .735, .1725, -.02); root.add(frame)
    const end = rounded(1.5, .055, .045, .008, metal)
    end.position.set(-.48, .1725, -.02 + side * .675); root.add(end)
  }
  const lever = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 1.22, 12), metal)
  lever.rotation.x = Math.PI / 2; lever.position.set(.32, .15, -.02); root.add(lever)
  for (let i = 0; i < 12; i++) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(.045, .008, .026), gold)
    pad.position.set(-1.03 + i * .1, .199, .54); root.add(pad)
  }
  const core = rounded(.25, .12, .38, .01, std('#bf6743', { roughness: .5 }))
  core.position.set(-.96, .28, .18); root.add(core)
  memoryLabel(root, 'ЯДРО', -.96, .343, .18, .23, .2)
  const layer = (id: string, x: number, height: number, material: THREE.Material, offset: number) =>
    rig(id, [0, offset, 0], g => {
      const block = rounded(.25, height, .38, .012, material)
      block.position.set(x, .22 + height / 2, .18); block.castShadow = true; g.add(block)
      memoryLabel(g, id.toUpperCase(), x, .223 + height, .18, .23, .2)
    })
  layer('l1', -.66, .10, l1Mat, .6)
  layer('l2', -.36, .07, l2Mat, .42)
  layer('l3', -.06, .04, l3Mat, .24)
  for (const z of [-.38, .18]) {
    const dimmSocket = rounded(.72, .08, .13, .009, dieMat)
    dimmSocket.position.set(.87, .12, z); root.add(dimmSocket)
    const dimm = rounded(.65, .32, .035, .008, packageMat)
    dimm.position.set(.87, .27, z); root.add(dimm)
    for (const x of [.65, .87, 1.09]) {
      const chip = rounded(.14, .17, .025, .005, dieMat)
      chip.position.set(x, .29, z + .028); root.add(chip)
    }
    for (const x of [.49, 1.25]) {
      const latch = rounded(.06, .15, .16, .012, metal)
      latch.position.set(x, .155, z); root.add(latch)
    }
  }
  memoryLabel(root, 'RAM', .87, .085, .46, .62, .2)
  memoryArrow(root, [.32, .46], [.52, .46], '#eeb14a')
  memoryLabel(root, 'ЯДРО → L1 → L2 → L3 → RAM', 0, .085, .78, 2.4, .2)
  memoryLabel(root, 'СОКЕТ LGA', -.48, .085, -.82, 1.2, .14)
  const sync = makeSync(rigs, order)
  addContact(root, 2.85, 2.05, .34, 0)
  return { root, camera: new THREE.Vector3(.75, 2.7, 3.1), target: new THREE.Vector3(0, .19, 0), rigs, picks, sync }
}

/* ---------- memory: USB flash drive ---------- */

/* USB-A flash drive. Real proportions: 12 × 5 × 55 mm body plus a 12 mm
 * metal plug; 1 scene unit = 40 mm. The old model was a 94 × 10 × 26 mm
 * "brick", so the new shell is long, thin and recognisable. */
function buildUsb(order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  /* Real USB-A flash drive: body ≈ 40 × 12 × 6 mm, connector 12 mm long.
   * One scene unit is 40 mm, so the body is 1.0 × .30 × .16 and the metal
   * plug is .30 (.12 wide) at the front. The cap sits on the tail so the
   * connector stays visible in the assembled view. */
  const shellMat = std('#24384a', { roughness: .42, metalness: .18, map: brushedTexture('#2d4458', [5, 1]) })
  const shellDark = std('#17242f', { roughness: .52, metalness: .2 })
  const boardMat = std('#1e4a34', { roughness: .55, metalness: .08, map: pcbTexture() })
  const chipMat = std('#1c201c', { roughness: .5, metalness: .12 })
  const metal = std('#bcc1bc', { metalness: .92, roughness: .2 })
  const gold = std('#d0a95f', { metalness: .9, roughness: .24 })
  const plastic = std('#2c5f9e', { roughness: .55 })
  const capMat = physical('#b6482f', .46, .06, .35)
  const capDark = std('#8d3424', { roughness: .55 })
  const ledMat = std('#8fd0a0', { emissive: '#7acf93', emissiveIntensity: .55, roughness: .4 })

  // Lower half of the plastic body stays on the desk during teardown.
  const bottom = rounded(1.0, .07, .30, .03, shellDark)
  bottom.position.set(-.45, .055, 0)
  bottom.castShadow = bottom.receiveShadow = true
  root.add(bottom)
  const seam = new THREE.Mesh(new THREE.BoxGeometry(.99, .007, .305), std('#0d151b', { roughness: .7 }))
  seam.position.set(-.45, .091, 0)
  root.add(seam)

  rig('shell', [0, .62, -.04], g => {
    const lid = rounded(1.0, .07, .30, .03, shellMat)
    lid.position.set(-.45, .145, 0)
    lid.castShadow = true
    g.add(lid)
    // A wide printed strip runs along the top, like a real brand label.
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.52, .115), new THREE.MeshStandardMaterial({
      map: stripTexture('#c8a15f', 'LX 64 GB', 'USB 3.0 · 5 Гбіт/с'),
      roughness: .82, polygonOffset: true, polygonOffsetFactor: -2
    }))
    label.rotation.x = -Math.PI / 2
    label.position.set(-.5, .1845, 0)
    g.add(label)
    // Detachable cap parked on the tail with its lanyard loop.
    const cap = rounded(.24, .18, .34, .05, capMat)
    cap.position.set(-1.07, .10, 0)
    cap.castShadow = true
    g.add(cap)
    const rim = new THREE.Mesh(new THREE.BoxGeometry(.02, .13, .285), capDark)
    rim.position.set(-.955, .10, 0)
    g.add(rim)
    const clip = new THREE.Mesh(new THREE.BoxGeometry(.05, .03, .09), capDark)
    clip.position.set(-1.02, .185, .06)
    g.add(clip)
    const loop = new THREE.Mesh(new THREE.TorusGeometry(.045, .009, 8, 18), metal)
    loop.rotation.y = Math.PI / 2
    loop.position.set(-1.19, .09, .13)
    g.add(loop)
  })

  rig('pcb', [0, .42, 0], g => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.02, .012, .22), boardMat)
    board.position.set(-.43, .10, 0)
    board.castShadow = true
    g.add(board)
    // USB-A plug: 12 × 12 mm metal shell with the classic two square holes.
    const plug = new THREE.Mesh(new THREE.BoxGeometry(.30, .10, .26), metal)
    plug.position.set(.20, .105, 0)
    plug.castShadow = true
    g.add(plug)
    const plugFace = new THREE.Mesh(new THREE.BoxGeometry(.012, .075, .22), plastic)
    plugFace.position.set(.352, .105, 0)
    g.add(plugFace)
    for (const z of [-.062, .062]) {
      const hole = new THREE.Mesh(new THREE.BoxGeometry(.032, .005, .03), std('#111714', { roughness: .8 }))
      hole.position.set(.17, .157, z)
      g.add(hole)
    }
    for (let i = 0; i < 4; i++) {
      const contact = new THREE.Mesh(new THREE.BoxGeometry(.006, .014, .028), gold)
      contact.position.set(.359, .09, -.06 + i * .04)
      g.add(contact)
    }
    const led = new THREE.Mesh(new THREE.BoxGeometry(.025, .009, .025), ledMat)
    led.position.set(-.06, .112, .08)
    g.add(led)
  })

  rig('nand', [0, .84, .24], g => {
    const chip = new RoundedBoxGeometry(.20, .026, .15, 2, .005)
    const mesh = new THREE.Mesh(chip, chipMat)
    mesh.position.set(-.70, .119, 0)
    mesh.castShadow = true
    g.add(mesh)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.16, .11), new THREE.MeshStandardMaterial({
      map: chipTexture('NAND', '64 GB · MLC'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
    }))
    top.rotation.x = -Math.PI / 2
    top.position.set(-.70, .1335, 0)
    g.add(top)
  })

  rig('controller', [0, .84, -.22], g => {
    const chip = new RoundedBoxGeometry(.13, .024, .13, 2, .005)
    const mesh = new THREE.Mesh(chip, chipMat)
    mesh.position.set(-.38, .118, 0)
    mesh.castShadow = true
    g.add(mesh)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.1, .1), new THREE.MeshStandardMaterial({
      map: chipTexture('LX-30', 'USB 3.0'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
    }))
    top.rotation.x = -Math.PI / 2
    top.position.set(-.38, .1315, 0)
    g.add(top)
  })

  addPlaque(root, 'USB-флешка · USB-A', '40 × 12 × 6 мм · ковпачок на хвості', '#4d81b0', .92, .66)

  const sync = makeSync(rigs, order)
  addContact(root, 1.5, .86, .28, -.1)
  return {
    root,
    camera: new THREE.Vector3(1.05, .86, 1.42),
    target: new THREE.Vector3(-.18, .10, .02),
    rigs, picks, sync
  }
}
/* ---------- memory: microSD card ---------- */

const microSdLabel = () => canvasTexture(512, 320, (ctx, w, h) => {
  ctx.fillStyle = '#1d3d59'
  ctx.fillRect(0, 0, w, h)
  const random = rng(211)
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = random() > .5 ? `rgba(255,255,255,${(random() * .06).toFixed(3)})` : `rgba(0,0,0,${(random() * .1).toFixed(3)})`
    ctx.fillRect(random() * w, random() * h, 1, 1)
  }
  ctx.strokeStyle = '#d8e2e8'
  ctx.lineWidth = 6
  ctx.strokeRect(10, 10, w - 20, h - 20)
  // White notch marking the contact side.
  ctx.fillStyle = '#eef3f5'
  ctx.beginPath()
  ctx.moveTo(w - 78, 24)
  ctx.quadraticCurveTo(w - 24, 24, w - 24, 78)
  ctx.lineTo(w - 24, 120)
  ctx.quadraticCurveTo(w - 90, 96, w - 78, 24)
  ctx.fill()
  ctx.fillStyle = '#f3f7f9'
  ctx.font = '700 58px "Arial", sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText('microSDHC', 34, 92)
  ctx.font = '700 70px "Arial", sans-serif'
  ctx.fillStyle = '#ffd98a'
  ctx.fillText('64 GB', 34, 180)
  ctx.fillStyle = '#dce8ee'
  ctx.font = '600 27px "Arial", sans-serif'
  ctx.fillText('Class 10 · U1 · A1', 34, 232)
  ctx.font = '600 22px "Courier New", monospace'
  ctx.fillStyle = '#a8c4d6'
  ctx.fillText('15 × 11 × 1 мм · NAND', 34, 274)
  ctx.fillStyle = '#ffd98a'
  ctx.fillRect(34, 290, 90, 6)
})

function buildMicroSd(order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  /* Real microSD: 15 × 11 × 1 mm. One scene unit is exactly 15 mm, so the
   * card is 1.0 long, 11/15 = .733 wide and 1/15 = .067 thick. The 0–15 mm
   * ruler in front of it uses the same scale. */
  const L = 1
  const W = 11 / 15
  const T = 1 / 15

  const bodyMat = std('#262b31', { roughness: .48, metalness: .16 })
  const boardMat = std('#1e4a34', { roughness: .55, metalness: .08, map: pcbTexture() })
  const chipMat = std('#1c201c', { roughness: .5, metalness: .12 })
  const gold = std('#d8b366', { metalness: .92, roughness: .2 })
  const labelMat = new THREE.MeshStandardMaterial({
    map: microSdLabel(), roughness: .78, polygonOffset: true, polygonOffsetFactor: -3
  })

  // Rounded card outline with the characteristic 45° chamfer on one corner.
  const shape = new THREE.Shape()
  shape.moveTo(-L / 2, -W / 2)
  shape.lineTo(L / 2 - .13, -W / 2)
  shape.lineTo(L / 2, -W / 2 + .13)
  shape.lineTo(L / 2, W / 2)
  shape.lineTo(-L / 2, W / 2)
  shape.closePath()
  const slab = (depth: number, material: THREE.Material) => {
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 2 })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.rotation.x = -Math.PI / 2
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }

  // Bottom shell: 0.33 mm moulded plastic with a slight lip.
  const bottom = slab(T * .33, bodyMat)
  bottom.position.y = T * .33
  root.add(bottom)

  // Eight gold contact strips along one long edge, visible once the lid lifts.
  rig('board', [0, .26, 0], g => {
    const pcb = slab(T * .12, boardMat)
    pcb.position.y = T * .45
    pcb.scale.set(.985, 1, .975)
    g.add(pcb)
    const contacts: THREE.BufferGeometry[] = []
    for (let i = 0; i < 8; i++) {
      contacts.push(placedGeometry(
        new THREE.BoxGeometry(.084, .003, .17),
        new THREE.Vector3(-.42 + i * .12, T * .57, W * .36)
      ))
    }
    mergeInto(g, contacts, gold, true)
    // Two contact guide rails make the row read as a real microSD pinout.
    for (const x of [-.47, .47]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(.012, .004, .2), std('#0f2a1d', { roughness: .7 }))
      rail.position.set(x, T * .575, W * .36)
      g.add(rail)
    }
  })

  rig('nand', [.18, .62, .22], g => {
    const chip = new THREE.Mesh(new RoundedBoxGeometry(.34, .009, .3, 2, .003), chipMat)
    chip.position.set(-.09, .0425, 0)
    chip.castShadow = true
    g.add(chip)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.27, .23), new THREE.MeshStandardMaterial({
      map: chipTexture('NAND', '64 GB · 3D'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
    }))
    top.rotation.x = -Math.PI / 2
    top.position.set(-.09, .0472, 0)
    g.add(top)
  })

  rig('controller', [-.16, .62, -.22], g => {
    const chip = new THREE.Mesh(new RoundedBoxGeometry(.17, .008, .16, 2, .003), chipMat)
    chip.position.set(.3, .042, -.06)
    chip.castShadow = true
    g.add(chip)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.12, .11), new THREE.MeshStandardMaterial({
      map: chipTexture('CTRL', 'SDXC'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
    }))
    top.rotation.x = -Math.PI / 2
    top.position.set(.3, .0464, -.06)
    g.add(top)
  })

  rig('shell', [0, .48, 0], g => {
    const lid = slab(T * .27, bodyMat)
    lid.position.y = T * .73
    g.add(lid)
    // Printed label covers most of the lid, leaving a dark plastic border.
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.84, .52), labelMat)
    label.rotation.x = -Math.PI / 2
    label.position.set(0, T + .0012, .025)
    g.add(label)
    // Tiny laser-etched serial under the label.
    const serial = new THREE.Mesh(new THREE.PlaneGeometry(.46, .045), new THREE.MeshStandardMaterial({
      map: chipTexture('LX-64G', 'S/N 04 117'), roughness: .8, polygonOffset: true, polygonOffsetFactor: -1
    }))
    serial.rotation.x = -Math.PI / 2
    serial.position.set(-.14, T + .0014, .31)
    g.add(serial)
  })

  // Millimetre ruler and museum label sit on the table, outside collision bounds.
  addScaleRuler(root, .9, '15 мм · microSD', .6)
  addPlaque(root, 'microSD', '15 × 11 × 1 мм · 8 контактів · NAND', '#2f5b7c', .62, .9)

  const sync = makeSync(rigs, order)
  addContact(root, 1.35, 1.15, .34, .0)
  return {
    root,
    camera: new THREE.Vector3(1.12, 1.22, 1.62),
    target: new THREE.Vector3(0, .055, .1),
    rigs, picks, sync
  }
}

/* ---------- memory: M.2 NVMe SSD ---------- */

function buildM2Ssd(variant: string, order: string[]): DeviceModel {
  const root = new THREE.Group()
  const rigs = new Map<string, PartRig>()
  const picks: THREE.Object3D[] = []
  const rig = shellPicks(root, rigs, picks)

  /* Real M.2: 22 mm wide. One scene unit is 50 mm, so width = .44,
   * 2280 = 80 mm → 1.6 long, 2242 = 42 mm → .84 long, PCB ≈ .018 thick. */
  const short = variant === 'm2-2242'
  const L = short ? .84 : 1.6
  const W = .44
  const T = .018
  const left = -L / 2
  const right = L / 2
  const keyM = .095
  const keyB = -.14
  const keyW = .05
  const keyDepth = .04
  const stripL = .075
  const bodyLeft = left + stripL

  const boardMat = std('#1d4230', { roughness: .56, metalness: .08, map: pcbTexture() })
  const cardMat = std('#204634', { roughness: .52, metalness: .1, map: pcbTexture() })
  const chipMat = std('#1c201c', { roughness: .5, metalness: .12 })
  const gold = std('#d0a95f', { metalness: .9, roughness: .24 })
  const grooveMat = std('#7b6433', { metalness: .8, roughness: .35 })
  const slotMat = std('#181c19', { roughness: .6, metalness: .12 })
  const metal = std('#b9bfba', { metalness: .9, roughness: .22 })

  // Host board: a narrow motherboard strip, not a display pedestal.
  const hostLen = L + .3
  const host = rounded(hostLen, .035, .66, .016, boardMat)
  host.position.y = .0175
  host.receiveShadow = true
  root.add(host)
  for (let i = 0; i < 10; i++) {
    const trace = new THREE.Mesh(new THREE.BoxGeometry(.12 + (i % 3) * .08, .003, .01), std('#c7a25a', { metalness: .5, roughness: .4, transparent: true, opacity: .4 }))
    trace.position.set(-hostLen / 2 + .14 + (i % 5) * .28, .036, -.245 + Math.floor(i / 5) * .22)
    root.add(trace)
  }

  // M.2 socket with a keyed tab that matches the module notch.
  const slot = rounded(.1, .09, .55, .012, slotMat)
  slot.position.set(left - .045, .075, 0)
  root.add(slot)
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(.04, .04, .46), std('#0d1210', { roughness: .85 }))
  mouth.position.set(left + .005, .076, 0)
  root.add(mouth)
  const notchKeys = short ? [keyB, keyM] : [keyM]
  for (const z of notchKeys) {
    const tab = new THREE.Mesh(new THREE.BoxGeometry(.045, .035, keyW), slotMat)
    tab.position.set(left - .01, .078, z)
    root.add(tab)
  }
  const standoff = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .06, 14), metal)
  standoff.position.set(right, .05, 0)
  root.add(standoff)
  const screwHole = new THREE.Mesh(new THREE.CylinderGeometry(.019, .019, .012, 12), std('#101410', { roughness: .7 }))
  screwHole.position.set(right, .08, 0)
  root.add(screwHole)

  // Silkscreen length marking on the exposed edge of the host board.
  const silk = new THREE.Mesh(new THREE.PlaneGeometry(.78, .1), new THREE.MeshStandardMaterial({
    map: silkTexture(short ? '2242 · 42 мм · B + M' : '2280 · 80 мм · ключ M', 'M.2 · PCIe 4.0 · NVMe'),
    transparent: true, roughness: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
  }))
  silk.rotation.x = -Math.PI / 2
  silk.position.set(.12, .0372, .278)
  root.add(silk)

  // Gold edge connector with the key notches cut between its segments.
  const segments: Array<[number, number]> = short
    ? [[-W / 2, keyB - keyW / 2], [keyB + keyW / 2, keyM - keyW / 2], [keyM + keyW / 2, W / 2]]
    : [[-W / 2, keyM - keyW / 2], [keyM + keyW / 2, W / 2]]
  rig('connector', [-.55, .12, 0], g => {
    const strip: THREE.BufferGeometry[] = []
    const fingers: THREE.BufferGeometry[] = []
    const grooves: THREE.BufferGeometry[] = []
    for (const [z0, z1] of segments) {
      const width = z1 - z0
      strip.push(placedGeometry(
        new THREE.BoxGeometry(stripL, T, width),
        new THREE.Vector3(left + stripL / 2, .076, (z0 + z1) / 2)
      ))
      fingers.push(placedGeometry(
        new THREE.BoxGeometry(stripL - .012, .004, width),
        new THREE.Vector3(left + stripL / 2, .0865, (z0 + z1) / 2)
      ))
      for (let z = z0 + .01; z < z1 - .004; z += .014) {
        grooves.push(placedGeometry(
          new THREE.BoxGeometry(stripL - .014, .002, .0025),
          new THREE.Vector3(left + stripL / 2, .089, z)
        ))
      }
    }
    mergeInto(g, strip, cardMat, true)
    mergeInto(g, fingers, gold, true)
    mergeInto(g, grooves, grooveMat, true)
  })

  rig('pcb', [0, .3, 0], g => {
    // Board body starts where the gold edge strip ends; the strip itself is
    // the removable "connector" part of the lesson.
    const shape = new THREE.Shape()
    shape.moveTo(bodyLeft, -W / 2)
    shape.lineTo(right, -W / 2)
    shape.lineTo(right, -.045)
    shape.absarc(right, 0, .045, -Math.PI / 2, Math.PI / 2, true)
    shape.lineTo(right, W / 2)
    shape.lineTo(bodyLeft, W / 2)
    shape.closePath()
    const board = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 10 }), cardMat)
    board.rotation.x = -Math.PI / 2
    board.position.y = .067
    board.castShadow = board.receiveShadow = true
    g.add(board)
    // Passives near the controller.
    for (const [x, z] of [[-.24, .14], [-.24, -.14], [.06, .17], [.2, -.17], [.42, .16]] as const) {
      if (x > right - .1 || x < bodyLeft + .05) continue
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .018, 8), std('#b9b2a0', { metalness: .5, roughness: .4 }))
      cap.position.set(x, .085, z)
      g.add(cap)
    }
  })

  rig('nand', [0, .52, .3], g => {
    const xs = short ? [-.22] : [-.52, -.14]
    xs.forEach((x, index) => {
      const chip = new THREE.Mesh(new RoundedBoxGeometry(short ? .24 : .28, .03, .34, 2, .006), chipMat)
      chip.position.set(x, .1, 0)
      chip.castShadow = true
      g.add(chip)
      const top = new THREE.Mesh(new THREE.PlaneGeometry(.22, .26), new THREE.MeshStandardMaterial({
        map: chipTexture('NAND', index === 0 ? '512G · 3D' : '512G · 3D'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
      }))
      top.rotation.x = -Math.PI / 2
      top.position.set(x, .116, 0)
      g.add(top)
    })
  })

  rig('controller', [0, .52, -.3], g => {
    const x = short ? .02 : .24
    const chip = new THREE.Mesh(new RoundedBoxGeometry(short ? .20 : .24, .032, .3, 2, .006), chipMat)
    chip.position.set(x, .101, 0)
    chip.castShadow = true
    g.add(chip)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.18, .24), new THREE.MeshStandardMaterial({
      map: chipTexture('LX-900', 'PCIe 4.0'), roughness: .7, polygonOffset: true, polygonOffsetFactor: -1
    }))
    top.rotation.x = -Math.PI / 2
    top.position.set(x, .118, 0)
    g.add(top)
    if (short) {
      const dram = new THREE.Mesh(new THREE.BoxGeometry(.1, .02, .06), chipMat)
      dram.position.set(.02, .095, -.18)
      g.add(dram)
    }
  })

  // Peel-off sticker near the screw end: the chips and both key notches stay
  // visible, which is the whole point for this lesson.
  rig('label', [0, .62, 0], g => {
    const lx = short ? .3 : .56
    const plane = short ? new THREE.PlaneGeometry(.20, .28) : new THREE.PlaneGeometry(.4, .32)
    const sticker = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({
      map: badgeTexture(short ? 'M.2 2242' : 'NVMe SSD', short ? '512 GB · B + M' : '2280 · 1 TB · M', '#205979'),
      roughness: .8, metalness: .05, polygonOffset: true, polygonOffsetFactor: -2
    }))
    sticker.rotation.x = -Math.PI / 2
    sticker.position.set(lx, .0891, 0)
    g.add(sticker)
    const edge = new THREE.Mesh(new THREE.BoxGeometry(plane.parameters.width, .004, plane.parameters.height), chipMat)
    edge.position.set(lx, .087, 0)
    g.add(edge)
  })

  rig('screw', [0, .78, 0], g => {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .016, 16), metal)
    screw.position.set(right, .093, 0)
    screw.castShadow = true
    g.add(screw)
    const head = new THREE.Mesh(new THREE.CylinderGeometry(.027, .027, .012, 12), std('#6d736c', { metalness: .7, roughness: .3 }))
    head.position.set(right, .107, 0)
    g.add(head)
  })

  addPlaque(
    root,
    short ? 'M.2 2242 · ключ B + M' : 'M.2 2280 · ключ M',
    short ? '22 × 42 мм · дві виїмки' : '22 × 80 мм · одна виїмка',
    '#3f6b58', short ? .9 : 1.05, short ? .5 : .58
  )
  addContact(root, hostLen + .2, 1.0, .34, 0)

  return {
    root,
    camera: short ? new THREE.Vector3(1.08, 1.02, 1.55) : new THREE.Vector3(1.35, 1.15, 1.95),
    target: new THREE.Vector3(0, .09, .02),
    rigs, picks, sync: makeSync(rigs, order)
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

