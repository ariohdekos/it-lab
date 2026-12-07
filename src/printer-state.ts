import { COPY3D, LAYERS, MATERIALS, POINTS, TECHNOLOGIES } from './printer-config.ts'
import type { FdmType, Material, QualityId, TechId } from './printer-config.ts'

export type PrinterPhase = 'intro' | 'material' | 'prep' | 'setup' | 'printing' | 'done'

export interface PrinterNotice { text: string; kind: 'info' | 'success' | 'error' }
export interface PrinterState {
  tech: TechId
  fdmType: FdmType
  phase: PrinterPhase
  material: string
  quality: QualityId
  nozzle: number
  bed: number
  loaded: boolean
  prep: string[]
  progress: number
  attempts: number
  startedAt: number | null
  finishedAt: number | null
  score: number
  stars: number
  notice: PrinterNotice | null
}
export interface BestPrint {
  score: number
  stars: number
  material: string
  quality: QualityId
  date: string
}

const BEST_KEY = 'printer-best-v2'

const materialDefaults = (material: Material) => ({
  nozzle: material.recommended?.nozzle ?? 0,
  bed: material.recommended?.bed ?? 0
})

export const initialPrinterState = (tech: TechId = 'fdm', fdmType: FdmType = 'open'): PrinterState => {
  const first = TECHNOLOGIES[tech].materials[0]
  return {
    tech, fdmType, phase: 'intro', material: first.id, quality: 'standard',
    ...materialDefaults(first),
    loaded: false, prep: [], progress: 0, attempts: 0,
    startedAt: null, finishedAt: null, score: 0, stars: 0, notice: null
  }
}

let state = initialPrinterState()
const listeners = new Set<() => void>()
const emit = (patch: Partial<PrinterState>) => {
  state = { ...state, ...patch }
  listeners.forEach(fn => fn())
}
const techOf = (id: TechId) => TECHNOLOGIES[id]
const materialOf = (tech: TechId, id: string): Material =>
  techOf(tech).materials.find(material => material.id === id) ?? techOf(tech).materials[0]

export const inRange = (material: string, nozzle: number, bed: number) => {
  const fdm = MATERIALS[material]
  if (!fdm?.nozzle || !fdm.bed) return true
  return nozzle >= fdm.nozzle[0] && nozzle <= fdm.nozzle[1] && bed >= fdm.bed[0] && bed <= fdm.bed[1]
}
export const canPrint = () => !techOf(state.tech).hasTemps || inRange(state.material, state.nozzle, state.bed)
export const printSeconds = (tech: TechId, quality: QualityId) =>
  Math.round(techOf(tech).seconds * techOf(tech).qualities[quality].factor)
export const scoreFor = (attempts: number) => Math.max(40, 100 - attempts * POINTS.slip)
export const starsFor = (attempts: number) => attempts === 0 ? 3 : attempts <= 2 ? 2 : 1
export const layerCount = () => Math.min(LAYERS, Math.max(0, Math.ceil(state.progress * LAYERS)))

export function readBest(tech: TechId): BestPrint | null {
  try {
    const raw = localStorage.getItem(BEST_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const all = parsed as Record<string, Partial<BestPrint>>
    const best = all[tech]
    if (!best || typeof best.score !== 'number' || typeof best.stars !== 'number' || typeof best.material !== 'string') return null
    return best as BestPrint
  } catch { return null }
}
function saveBest(next: BestPrint) {
  try {
    const raw = localStorage.getItem(BEST_KEY)
    const all: Record<string, BestPrint> = raw ? JSON.parse(raw) : {}
    const best = all[state.tech]
    if (!best || next.score > best.score) all[state.tech] = next
    localStorage.setItem(BEST_KEY, JSON.stringify(all))
  } catch { /* private mode */ }
}

export const printer = {
  get: () => state,
  subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } },
  selectTech(tech: TechId) {
    if (state.phase !== 'intro' || state.tech === tech) return false
    state = initialPrinterState(tech, state.fdmType)
    listeners.forEach(fn => fn())
    return true
  },
  selectFdm(fdmType: FdmType) {
    if (state.phase !== 'intro' || state.tech !== 'fdm' || state.fdmType === fdmType) return false
    emit({ fdmType })
    return true
  },
  start() {
    if (state.phase !== 'intro' && state.phase !== 'done') return
    const material = materialOf(state.tech, state.material)
    emit({
      phase: 'material', material: material.id,
      ...materialDefaults(material),
      loaded: false, prep: [], progress: 0, attempts: 0,
      startedAt: null, finishedAt: null, score: 0, stars: 0, notice: null
    })
  },
  material(id: string) {
    if (state.phase !== 'material') return
    if (!techOf(state.tech).materials.some(material => material.id === id)) return
    const material = materialOf(state.tech, id)
    emit({ material: id, ...materialDefaults(material), notice: null })
  },
  loadMaterial() {
    if (state.phase !== 'material') return false
    emit({
      loaded: true, phase: 'prep',
      notice: { text: techOf(state.tech).materialDone, kind: 'success' }
    })
    return true
  },
  prepTask(id: string) {
    const tech = techOf(state.tech)
    if (state.phase !== 'prep' || !tech.prep.some(task => task.id === id) || state.prep.includes(id)) return false
    const prep = [...state.prep, id]
    if (prep.length === tech.prep.length) {
      emit({ prep, phase: 'setup', notice: { text: tech.prepDone, kind: 'success' } })
    } else emit({ prep })
    return true
  },
  levelCorner(index: number) {
    if (state.tech !== 'fdm' || index < 0 || index > 3) return false
    return printer.prepTask(`corner:${index}`)
  },
  quality(quality: QualityId) {
    if (state.phase !== 'setup') return
    emit({ quality, notice: null })
  },
  nozzle(value: number) {
    if (state.phase !== 'setup' || !techOf(state.tech).hasTemps) return
    emit({ nozzle: Math.round(Math.min(280, Math.max(170, value))), notice: null })
  },
  bed(value: number) {
    if (state.phase !== 'setup' || !techOf(state.tech).hasTemps) return
    emit({ bed: Math.round(Math.min(120, Math.max(0, value))), notice: null })
  },
  recommended() {
    if (state.phase !== 'setup') return
    const tech = techOf(state.tech)
    const quality = tech.recommendedQuality
    if (tech.hasTemps) {
      const material = materialOf(state.tech, state.material)
      emit({
        quality,
        ...materialDefaults(material),
        notice: { text: COPY3D.setup.ok, kind: 'success' }
      })
      return
    }
    const q = tech.qualities[quality]
    emit({
      quality,
      notice: { text: `Рекомендований режим: ${q.name.toLowerCase()}, шар ${q.layer}.`, kind: 'success' }
    })
  },
  print() {
    if (state.phase !== 'setup') return false
    if (!canPrint()) {
      emit({ attempts: state.attempts + 1, notice: { text: COPY3D.setup.blocked, kind: 'error' } })
      return false
    }
    emit({ phase: 'printing', progress: 0, startedAt: Date.now(), notice: null })
    return true
  },
  progress(progress: number) {
    if (state.phase !== 'printing') return
    emit({ progress: Math.min(1, Math.max(0, Math.round(progress * 1000) / 1000)) })
  },
  finish() {
    if (state.phase !== 'printing') return
    const score = scoreFor(state.attempts)
    const stars = starsFor(state.attempts)
    saveBest({
      score, stars, material: state.material, quality: state.quality,
      date: new Date().toISOString()
    })
    emit({ phase: 'done', progress: 1, finishedAt: Date.now(), score, stars })
  },
  cancel() {
    if (state.phase !== 'printing') return
    emit({
      phase: 'setup', progress: 0, startedAt: null,
      notice: { text: COPY3D.printing.cancelled, kind: 'info' }
    })
  },
  reset() {
    const { tech, fdmType, material, quality } = state
    const chosen = materialOf(tech, material)
    state = {
      ...initialPrinterState(tech, fdmType),
      material: chosen.id,
      ...materialDefaults(chosen),
      quality
    }
    listeners.forEach(fn => fn())
  }
}