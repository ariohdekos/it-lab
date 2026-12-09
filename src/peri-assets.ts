import * as THREE from 'three'
import { DEVICES, flowOf } from './peri-config'
import type { DeviceId } from './peri-config'
import { makeSync } from './peri-sync'
import type { DeviceModel, PartRig } from './peri-types'

/* Device geometry ships as open, meshopt-compressed glTF files in
 * public/models. Only the selected device is fetched, and only once the lab
 * scene is actually on screen. */

interface PeriExtras {
  version: number
  device: DeviceId
  variant: string
  camera: [number, number, number]
  target: [number, number, number]
  parts: { id: string; offset: [number, number, number] }[]
}

const base = new URL(import.meta.env.BASE_URL, document.baseURI)

export const lowTier = () => {
  const params = new URLSearchParams(location.search)
  if (params.has('lod')) return params.get('lod') !== '0'
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  const cores = navigator.hardwareConcurrency
  return Boolean((memory && memory <= 4) || (cores && cores <= 4) || matchMedia('(pointer: coarse)').matches)
}

export function modelUrl(device: DeviceId, variant: string, lod = lowTier()) {
  return new URL(`models/${device}-${variant}${lod ? '-lod' : ''}.glb`, base).href
}

let loadSeq = 0
export async function loadDevice(device: DeviceId, variant: string, lod = lowTier()): Promise<DeviceModel> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js')
  ])
  await MeshoptDecoder.ready
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const gltf = await loader.loadAsync(modelUrl(device, variant, lod))
  let root: THREE.Object3D = gltf.scene
  if (!root.userData.peri) {
    const node = gltf.scene.children.find(child => child.userData.peri)
    if (node) root = node
  }
  gltf.scene.remove(root)
  const extras = root.userData.peri as PeriExtras | undefined
  if (!extras?.parts?.length) throw new Error(`No part metadata in ${device}/${variant}`)

  const rigs = new Map<string, PartRig>()
  for (const part of extras.parts) {
    const group = root.getObjectByName(part.id)
    if (!group) continue
    group.position.set(0, 0, 0)
    rigs.set(part.id, {
      group,
      offset: new THREE.Vector3().fromArray(part.offset),
      progress: 0
    })
  }

  const picks: THREE.Object3D[] = []
  root.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    // The exported keyboard atlas has one transparent legend layer. Its shadow
    // on the cap looks like a second, offset glyph, not a physical detail.
    const keycaps = rigs.get('keycaps')?.group
    const keyboardLegend = device === 'keyboard' && keycaps?.getObjectById(mesh.id) !== undefined && materials.every(material => material.transparent)
    if (keyboardLegend) {
      mesh.castShadow = mesh.receiveShadow = false
      materials.forEach(material => {
        material.side = THREE.FrontSide
        material.depthWrite = false
        material.polygonOffset = true
        material.polygonOffsetFactor = -2
      })
    }
    for (const material of materials) {
      const standard = material as THREE.MeshStandardMaterial
      if (!standard.metalnessMap) standard.metalness = Math.min(standard.metalness, .08)
      standard.shadowSide = THREE.FrontSide
    }
  })
  rigs.forEach(rig => rig.group.traverse(object => {
    if ((object as THREE.Mesh).isMesh) picks.push(object)
  }))

  const order = DEVICES[device].variants.find(item => item.id === variant)?.parts.map(part => part.id) ?? []
  const sync = makeSync(rigs, order, undefined, { install: flowOf(device) === 'install' })
  return {
    root,
    camera: new THREE.Vector3().fromArray(extras.camera),
    target: new THREE.Vector3().fromArray(extras.target),
    rigs,
    picks,
    sync
  }
}

