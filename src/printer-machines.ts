import * as THREE from 'three'
import type { FdmType, TechId } from './printer-config'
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
  mechanics?: () => { type: FdmType; bed: number[]; head: number[]; nozzle: number[]; printTop: number; envelope: number[][]; feed: { points: number[][]; inlet: number[]; spool: number[]; radius: number } }
  sync(s: PrinterState, shown: number, dt: number, now: number): void
}

export function buildMachine(tech: TechId, fdmType: FdmType = 'open'): Machine {
  switch (tech) {
    case 'sla': return buildSla()
    case 'sls': return buildPowder('sls')
    case 'slm': return buildPowder('slm')
    case 'mj': return buildJetting()
    case 'bj': return buildPowder('bj')
    default: return buildFdm(fdmType)
  }
}
