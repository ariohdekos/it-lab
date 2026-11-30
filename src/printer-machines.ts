import * as THREE from 'three'
import type { TechId } from './printer-config'
import type { PrinterState } from './printer-state'
import { buildFdm } from './printer-fdm'
import { buildSla } from './printer-sla'
import { buildPowder } from './printer-powder'
import { buildJetting } from './printer-jetting'

export interface Machine {
  root: THREE.Group
  camera: THREE.Vector3
  target: THREE.Vector3
  spoolPick?: THREE.Object3D
  cornerPicks?: THREE.Object3D[]
  sync(s: PrinterState, shown: number, dt: number, now: number): void
}

export function buildMachine(tech: TechId): Machine {
  switch (tech) {
    case 'sla': return buildSla()
    case 'sls': return buildPowder('sls')
    case 'slm': return buildPowder('slm')
    case 'mj': return buildJetting()
    case 'bj': return buildPowder('bj')
    default: return buildFdm()
  }
}
