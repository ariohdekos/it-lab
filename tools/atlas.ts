import * as THREE from 'three'

/* Build-time texture atlas.
 *
 * The workshop models use a handful of hand-drawn canvas textures per device
 * (brushed metal, PCB, rubber grain, key legends…). Shipping each as its own
 * material costs a texture switch and a draw-call state change for every part.
 * Here every opaque material is packed into one base-colour atlas plus matching
 * metallic-roughness/emissive maps, and every translucent one into a second
 * atlas. The device then renders with two PBR materials in total. UVs are
 * remapped once at export time; the runtime stays untouched. */

export interface AtlasTile {
  u0: number
  v0: number
  uSpan: number
  vSpan: number
}

export interface AtlasResult {
  opaque: THREE.MeshStandardMaterial | null
  blend: THREE.MeshStandardMaterial | null
  tile: (material: THREE.Material) => AtlasTile | null
  stats: { opaque: string; blend: string; materials: number }
}

interface Entry {
  material: THREE.MeshStandardMaterial
  blend: boolean
  image: CanvasImageSource | null
  width: number
  height: number
  repeatX: number
  repeatY: number
  opacity: number
  color: THREE.Color
  emissive: THREE.Color | null
  roughness: number
  metalness: number
}

interface Placed extends Entry {
  x: number
  y: number
  w: number
  h: number
}

const PAD = 4
const MAX_TILE = 512
const NOISE_TILE = 256
const ATLAS_WIDTH = 1024

const imageOf = (material: THREE.MeshStandardMaterial) => {
  const image = material.map?.image as CanvasImageSource & { width?: number; height?: number } | undefined
  if (!image || !image.width || !image.height) return null
  return image
}

const isBlend = (material: THREE.MeshStandardMaterial) => material.transparent === true

const align = (value: number, min: number) => Math.min(2048, Math.max(min, Math.ceil(value / 8) * 8))

const pack = (entries: Entry[]) => {
  const placed: Placed[] = []
  let cursorX = 0
  let cursorY = 0
  let rowHeight = 0
  entries
    .slice()
    .sort((a, b) => b.height - a.height)
    .forEach(entry => {
      const width = entry.width + PAD * 2
      const height = entry.height + PAD * 2
      if (cursorX + width > ATLAS_WIDTH) {
        cursorX = 0
        cursorY += rowHeight
        rowHeight = 0
      }
      placed.push({ ...entry, x: cursorX + PAD, y: cursorY + PAD, w: entry.width, h: entry.height })
      cursorX += width
      rowHeight = Math.max(rowHeight, height)
    })
  const used = cursorY + rowHeight
  return {
    placed,
    width: ATLAS_WIDTH,
    height: align(Math.max(used, 256), 256)
  }
}

const drawTiled = (
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  width: number,
  height: number,
  x: number,
  y: number,
  w: number,
  h: number,
  repeatX: number,
  repeatY: number
) => {
  // Padding must not leave a stretched copy underneath transparent glyphs.
  ctx.save()
  ctx.beginPath()
  ctx.rect(x - PAD, y - PAD, w + PAD * 2, h + PAD * 2)
  ctx.rect(x, y, w, h)
  ctx.clip('evenodd')
  ctx.drawImage(image, x - PAD, y - PAD, w + PAD * 2, h + PAD * 2)
  ctx.restore()
  const tileW = w / repeatX
  const tileH = h / repeatY
  for (let row = 0; row < repeatY; row++) {
    for (let col = 0; col < repeatX; col++) {
      ctx.drawImage(image, x + col * tileW, y + row * tileH, tileW, tileH)
    }
  }
  void width
  void height
}

const makeTexture = (canvas: HTMLCanvasElement, srgb: boolean, mips = true) => {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.anisotropy = 8
  if (!mips) {
    texture.generateMipmaps = false
    texture.minFilter = THREE.LinearFilter
  }
  texture.needsUpdate = true
  return texture
}

export function buildAtlas(materials: THREE.MeshStandardMaterial[]): AtlasResult {
  const seen = new Set<THREE.Material>()
  const entries: Entry[] = []
  for (const material of materials) {
    if (!material || seen.has(material)) continue
    seen.add(material)
    const image = imageOf(material)
    const repeat = material.map?.repeat
    const repeatX = Math.max(1, Math.round(repeat?.x ?? 1))
    const repeatY = Math.max(1, Math.round(repeat?.y ?? 1))
    const blend = isBlend(material)
    const sourceWidth = image && 'width' in image ? (image.width as number) ?? 256 : 8
    const sourceHeight = image && 'height' in image ? (image.height as number) ?? 256 : 8
    const limit = repeatX > 1 || repeatY > 1 ? NOISE_TILE : MAX_TILE
    const scale = Math.min(1, limit / Math.max(sourceWidth, sourceHeight))
    entries.push({
      material,
      blend,
      image,
      width: Math.max(8, Math.round(sourceWidth * scale)),
      height: Math.max(8, Math.round(sourceHeight * scale)),
      repeatX,
      repeatY,
      opacity: material.transparent ? material.opacity : 1,
      color: (material.color ?? new THREE.Color(1, 1, 1)).clone(),
      emissive: material.emissive && material.emissive.getHex() !== 0
        ? material.emissive.clone().multiplyScalar(Math.min(1.5, material.emissiveIntensity ?? 1))
        : null,
      roughness: material.roughness ?? .55,
      metalness: material.metalness ?? .05
    })
  }

  const tiles = new Map<THREE.Material, AtlasTile>()
  const output: { opaque: THREE.MeshStandardMaterial | null; blend: THREE.MeshStandardMaterial | null } = { opaque: null, blend: null }
  const stats: string[] = []

  for (const blend of [false, true]) {
    const group = entries.filter(entry => entry.blend === blend)
    if (!group.length) {
      stats.push(blend ? 'blend: –' : 'opaque: –')
      continue
    }
    const { placed, width, height } = pack(group)
    const colorCanvas = document.createElement('canvas')
    colorCanvas.width = width
    colorCanvas.height = height
    const color = colorCanvas.getContext('2d')!
    const mrCanvas = document.createElement('canvas')
    mrCanvas.width = Math.max(8, width >> 2)
    mrCanvas.height = Math.max(8, height >> 2)
    const mr = mrCanvas.getContext('2d')!
    const emissiveCanvas = document.createElement('canvas')
    emissiveCanvas.width = Math.max(8, width >> 2)
    emissiveCanvas.height = Math.max(8, height >> 2)
    const emissive = emissiveCanvas.getContext('2d')!
    emissive.fillStyle = '#000'
    emissive.fillRect(0, 0, emissiveCanvas.width, emissiveCanvas.height)
    if (!blend) {
      color.fillStyle = '#ffffff'
      color.fillRect(0, 0, width, height)
      mr.fillStyle = 'rgb(0,140,140)'
      mr.fillRect(0, 0, mrCanvas.width, mrCanvas.height)
    } else {
      color.clearRect(0, 0, width, height)
      mr.clearRect(0, 0, mrCanvas.width, mrCanvas.height)
    }

    placed.forEach((tile: Placed) => {
      const tint = tile.color
      const tinted = tint.r < .995 || tint.g < .995 || tint.b < .995
      if (tile.image) {
        color.save()
        color.globalAlpha = blend ? tile.opacity : 1
        drawTiled(color, tile.image, width, height, tile.x, tile.y, tile.w, tile.h, tile.repeatX, tile.repeatY)
        if (!blend && tinted) {
          color.globalCompositeOperation = 'multiply'
          color.globalAlpha = 1
          color.fillStyle = `#${tint.getHexString()}`
          color.fillRect(tile.x - PAD, tile.y - PAD, tile.w + PAD * 2, tile.h + PAD * 2)
        }
        color.restore()
      } else {
        color.save()
        color.globalAlpha = blend ? tile.opacity : 1
        color.fillStyle = `#${tint.getHexString()}`
        color.fillRect(tile.x - PAD, tile.y - PAD, tile.w + PAD * 2, tile.h + PAD * 2)
        color.restore()
      }
      const mx = Math.round(tile.x / 4)
      const my = Math.round(tile.y / 4)
      const mw = Math.max(1, Math.round(tile.w / 4))
      const mh = Math.max(1, Math.round(tile.h / 4))
      const roughness = Math.max(0, Math.min(1, tile.roughness))
      const metalness = Math.max(0, Math.min(.6, tile.metalness))
      mr.fillStyle = `rgb(0,${Math.round(roughness * 255)},${Math.round(metalness * 255)})`
      mr.fillRect(mx, my, mw, mh)
      if (tile.emissive) {
        emissive.fillStyle = `#${tile.emissive.getHexString()}`
        emissive.fillRect(mx, my, mw, mh)
      }
      tiles.set(tile.material, {
        u0: tile.x / width,
        v0: (height - tile.y - tile.h) / height,
        uSpan: tile.w / width,
        vSpan: tile.h / height
      })
    })

    if (!blend) {
      output.opaque = new THREE.MeshStandardMaterial({
        name: 'atlas-opaque',
        map: makeTexture(colorCanvas, true),
        metalnessMap: makeTexture(mrCanvas, false),
        roughnessMap: makeTexture(mrCanvas, false),
        emissiveMap: makeTexture(emissiveCanvas, true),
        emissive: new THREE.Color(1, 1, 1),
        emissiveIntensity: 1,
        metalness: 1,
        roughness: 1,
        side: THREE.FrontSide
      })
      stats.push(`opaque: ${group.length} tiles → ${width}×${height}`)
    } else {
      output.blend = new THREE.MeshStandardMaterial({
        name: 'atlas-blend',
        map: makeTexture(colorCanvas, true, false),
        transparent: true,
        opacity: 1,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        roughness: .62,
        metalness: .05
      })
      stats.push(`blend: ${group.length} tiles → ${width}×${height}`)
    }
  }

  return {
    ...output,
    tile: material => tiles.get(material) ?? null,
    stats: { opaque: stats[0] ?? '', blend: stats[1] ?? '', materials: seen.size }
  }
}

/* Rewrites a geometry's UVs into atlas space and drops unused channels so all
 * merged meshes share one attribute layout. */
export function remapUv(geometry: THREE.BufferGeometry, tile: AtlasTile) {
  const position = geometry.getAttribute('position')
  let uv = geometry.getAttribute('uv') as THREE.BufferAttribute | undefined
  if (!uv) {
    uv = new THREE.BufferAttribute(new Float32Array(position.count * 2), 2)
    geometry.setAttribute('uv', uv)
  }
  const wrap = (value: number) => {
    if (value >= 0 && value <= 1) return value
    return value - Math.floor(value)
  }
  for (let index = 0; index < uv.count; index++) {
    const u = wrap(uv.getX(index))
    const v = wrap(uv.getY(index))
    uv.setXY(index, tile.u0 + u * tile.uSpan, tile.v0 + v * tile.vSpan)
  }
  uv.needsUpdate = true
  geometry.deleteAttribute('uv1')
  geometry.deleteAttribute('uv2')
  geometry.deleteAttribute('tangent')
  geometry.deleteAttribute('color')
}
