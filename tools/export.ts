import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildDevice } from '../src/peri-models.ts'
import { DEVICES } from '../src/peri-config.ts'
import type { DeviceId } from '../src/peri-config.ts'
import { buildAtlas, remapUv } from './atlas.ts'
import type { AtlasResult } from './atlas.ts'

/* Build-time exporter: turns the procedural workshop models into open,
 * self-hosted glTF assets. The runtime never imports this file. */

const toStandard = (source: THREE.Material): THREE.Material => {
  const material = source as THREE.MeshPhysicalMaterial
  if (!material.isMeshPhysicalMaterial) return source
  const standard = new THREE.MeshStandardMaterial({
    name: material.name,
    color: material.color?.clone(),
    map: material.map ?? null,
    normalMap: material.normalMap ?? null,
    roughnessMap: material.roughnessMap ?? null,
    metalnessMap: material.metalnessMap ?? null,
    aoMap: material.aoMap ?? null,
    alphaMap: material.alphaMap ?? null,
    emissive: material.emissive?.clone(),
    emissiveMap: material.emissiveMap ?? null,
    emissiveIntensity: material.emissiveIntensity,
    roughness: material.roughness,
    metalness: material.metalness,
    transparent: material.transparent,
    opacity: material.opacity,
    alphaTest: material.alphaTest,
    side: material.side,
    vertexColors: material.vertexColors,
    flatShading: material.flatShading,
    depthWrite: material.depthWrite,
    polygonOffset: material.polygonOffset,
    polygonOffsetFactor: material.polygonOffsetFactor,
    polygonOffsetUnits: material.polygonOffsetUnits
  })
  standard.name = material.name
  return standard
}

const solidBoxes = (meshes: THREE.Mesh[], inverse: THREE.Matrix4) => {
  const boxes: number[][] = []
  meshes.forEach(mesh => {
    if (mesh.userData.ignoreBounds || mesh.userData.decor) return
    const geometry = mesh.geometry
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    if (!geometry.boundingBox) return
    const box = geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld))
    boxes.push([box.min.toArray(), box.max.toArray()].flat())
  })
  return boxes
}

/* Draw calls are the main cost on integrated GPUs. Every material of a device
 * is packed into two shared PBR materials at build time (see atlas.ts): one
 * opaque with colour + metallic-roughness + emissive maps and one translucent.
 * Untextured pieces are baked into the same atlas as solid tiles, so a part
 * becomes a single mesh and the whole device costs two material switches. The
 * original per-mesh boxes travel with the merged mesh so the collision audit
 * stays exact. */
const mergeMeshList = (meshes: THREE.Mesh[], parent: THREE.Object3D, atlas: AtlasResult) => {
  if (!meshes.length) return
  parent.updateWorldMatrix(true, false)
  const inverse = parent.matrixWorld.clone().invert()
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
  for (const mesh of meshes) {
    const source = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial
    if (!source) continue
    const target = source.transparent ? atlas.blend : atlas.opaque
    const tile = atlas.tile(source)
    if (!target || !tile) continue
    const geometry = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone())
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld))
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
    remapUv(geometry, tile)
    const bucket = buckets.get(target) ?? []
    bucket.push(geometry)
    buckets.set(target, bucket)
  }
  const boxes = solidBoxes(meshes, inverse)
  meshes.forEach(mesh => mesh.parent?.remove(mesh))
  buckets.forEach((geometries, material) => {
    if (!geometries.length) return
    const merged = mergeGeometries(geometries, false)
    geometries.forEach(geometry => geometry.dispose())
    if (!merged) return
    const mesh = new THREE.Mesh(merged, material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.userData.solids = boxes
    parent.add(mesh)
  })
}

// Helper meshes (sound meters, test cursors, activity LEDs) hang under groups
// that the builder hides with visible = false. Their children still report
// visible = true, so walk the whole chain before baking anything in.
const shown = (object: THREE.Object3D, top: THREE.Object3D) => {
  let node: THREE.Object3D | null = object
  while (node) {
    if (!node.visible) return false
    if (node === top) return true
    node = node.parent
  }
  return false
}

const consolidate = (group: THREE.Object3D, atlas: AtlasResult) => {
  const meshes: THREE.Mesh[] = []
  group.traverse(object => {
    const mesh = object as THREE.Mesh
    if (mesh.isMesh && shown(mesh, group) && !object.userData.ignoreBounds) meshes.push(mesh)
  })
  mergeMeshList(meshes, group, atlas)
}

const prepare = (root: THREE.Object3D) => {
  const seen = new Map<THREE.Material, THREE.Material>()
  root.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    if (!shown(mesh, root)) return
    if (object.userData.ignoreBounds) {
      object.visible = false
      return
    }
    // Decorative scene labels stay visible but must not join collision bounds.
    if (object.userData.decor) {
      const deco = (mesh.material as THREE.MeshStandardMaterial)
      if (deco) deco.polygonOffset = true
      return
    }
    mesh.castShadow = true
    mesh.receiveShadow = true
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const replaced = list.map(material => {
      if (!seen.has(material)) seen.set(material, toStandard(material))
      return seen.get(material) as THREE.Material
    })
    mesh.material = Array.isArray(mesh.material) ? replaced : replaced[0]
  })
}

const exportGlb = async (device: DeviceId, variant: string) => {
  const model = buildDevice(device, variant)
  const root = model.root
  root.name = `${device}-${variant}`
  root.userData.peri = {
    version: 1,
    device,
    variant,
    camera: model.camera.toArray(),
    target: model.target.toArray(),
    parts: [...model.rigs].map(([id, rig]) => ({ id, offset: rig.offset.toArray() }))
  }
  model.rigs.forEach((rig, id) => {
    rig.group.name = id
    rig.group.userData.pick = id
    rig.group.userData.offset = rig.offset.toArray()
  })
  root.updateMatrixWorld(true)
  prepare(root)
  const materials: THREE.MeshStandardMaterial[] = []
  root.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !shown(mesh, root) || object.userData.ignoreBounds) return
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    list.forEach(material => materials.push(material as THREE.MeshStandardMaterial))
  })
  const atlas = buildAtlas(materials)
  console.log(`${device}-${variant}: ${atlas.stats.materials} source materials → ${atlas.stats.opaque}; ${atlas.stats.blend}`)
  model.rigs.forEach(rig => consolidate(rig.group, atlas))
  const rigGroups = new Set<THREE.Object3D>()
  model.rigs.forEach(rig => rigGroups.add(rig.group))
  const loose: THREE.Mesh[] = []
  root.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !shown(mesh, root) || object.userData.ignoreBounds) return
    let node = mesh.parent
    while (node && node !== root) {
      if (rigGroups.has(node)) return
      node = node.parent
    }
    loose.push(mesh)
  })
  mergeMeshList(loose, root, atlas)
  root.updateMatrixWorld(true)
  const exporter = new GLTFExporter()
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(root, result => {
      if (result instanceof ArrayBuffer) resolve(result)
      else reject(new Error('Expected binary glTF'))
    }, reject, { binary: true, onlyVisible: true, maxTextureSize: 2048 })
  })
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return { base64: btoa(binary), bytes: bytes.length }
}

declare global {
  interface Window {
    __EXPORT__: (device: DeviceId, variant: string) => Promise<{ base64: string; bytes: number }>
  }
}

window.__EXPORT__ = exportGlb
document.getElementById('status')!.textContent = 'Готово до експорту.'

export const VARIANTS: { device: DeviceId; variant: string }[] = DEVICES
  ? Object.entries(DEVICES).flatMap(([device, item]) =>
      item.variants.map(variant => ({ device: device as DeviceId, variant: variant.id }))
    )
  : []
