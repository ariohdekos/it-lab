import type * as THREE from 'three'
import type { PeriState } from './peri-state'

export interface PartRig {
  group: THREE.Object3D
  offset: THREE.Vector3
  /** 0 = seated in the device, 1 = fully moved to the exploded position. */
  progress: number
}

export interface DeviceModel {
  root: THREE.Object3D
  camera: THREE.Vector3
  target: THREE.Vector3
  rigs: Map<string, PartRig>
  picks: THREE.Object3D[]
  sync: (state: PeriState, dt: number, now: number) => void
}
