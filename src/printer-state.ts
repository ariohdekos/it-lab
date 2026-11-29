import { COPY3D, LAYERS, MATERIALS, POINTS, PRINT_SECONDS, SPEEDS } from './printer-config.ts'
import type { MaterialId, SpeedId } from './printer-config.ts'

export type PrinterPhase = 'intro' | 'filament' | 'level' | 'settings' | 'printing' | 'done'

export interface PrinterNotice { text: string; kind: 'info' | 'success' | 'error' }
export interface PrinterState {
  phase: PrinterPhase
  material: MaterialId
  nozzle: number
  bed: number
  speed: SpeedId
  loaded: boolean
  leveled: number[]
  progress: number
  attempts: number
  startedAt: number | null
  finishedAt: number | null
  score: number
  stars: number
  notice: PrinterNotice | null
}
export interface BestPrint { score: number; stars: number; material: MaterialId; date: string }

const BEST_KEY = 'printer-best'

export const initialPrinterState = (): PrinterState => ({
  phase: 'intro', material: 'pla',
  nozzle: MATERIALS.pla.recommended.nozzle, bed: MATERIALS.pla.recommended.bed,
  speed: 'standard', loaded: false, leveled: [], progress: 0, attempts: 0,
  startedAt: null, finishedAt: null, score: 0, stars: 0, notice: null
})

let state = initialPrinterState()
const listeners = new Set<() => void>()
const emit = (patch: Partial<PrinterState>) => {
  state = { ...state, ...patch }
  listeners.forEach(fn => fn())
}

export const inRange = (material: MaterialId, nozzle: number, bed: number) => {
  const m = MATERIALS[material]
  return nozzle >= m.nozzle[0] && nozzle <= m.nozzle[1] && bed >= m.bed[0] && bed <= m.bed[1]
}
export const canPrint = () => inRange(state.material, state.nozzle, state.bed)
export const printSeconds = (speed: SpeedId) => Math.round(PRINT_SECONDS * SPEEDS[speed].factor)
export const scoreFor = (attempts: number) => Math.max(40, 100 - attempts * POINTS.slip)
export const starsFor = (attempts: number) => attempts === 0 ? 3 : attempts <= 2 ? 2 : 1
export const layerCount = () => Math.min(LAYERS, Math.max(0, Math.ceil(state.progress * LAYERS)))

export function readBest(): BestPrint | null {
  try {
    const raw = localStorage.getItem(BEST_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const best = parsed as Partial<BestPrint>
    if (typeof best.score !== 'number' || typeof best.stars !== 'number' || typeof best.material !== 'string') return null
    return best as BestPrint
  } catch { return null }
}
function saveBest(next: BestPrint) {
  try {
    const best = readBest()
    if (!best || next.score > best.score) localStorage.setItem(BEST_KEY, JSON.stringify(next))
  } catch { /* private mode */ }
}

export const printer = {
  get: () => state,
  subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } },
  start() {
    if (state.phase !== 'intro' && state.phase !== 'done') return
    emit({
      phase: 'filament', loaded: false, leveled: [], progress: 0, attempts: 0,
      startedAt: null, finishedAt: null, score: 0, stars: 0, notice: null
    })
  },
  loadFilament() {
    if (state.phase !== 'filament') return false
    emit({ loaded: true, phase: 'level', notice: { text: COPY3D.filament.done, kind: 'success' } })
    return true
  },
  levelCorner(index: number) {
    if (state.phase !== 'level' || index < 0 || index > 3 || state.leveled.includes(index)) return false
    const leveled = [...state.leveled, index]
    if (leveled.length === 4) {
      emit({ leveled, phase: 'settings', notice: { text: COPY3D.level.done, kind: 'success' } })
    } else emit({ leveled })
    return true
  },
  material(material: MaterialId) {
    if (state.phase !== 'settings') return
    const m = MATERIALS[material]
    emit({ material, nozzle: m.recommended.nozzle, bed: m.recommended.bed, notice: null })
  },
  nozzle(value: number) {
    if (state.phase !== 'settings') return
    emit({ nozzle: Math.round(Math.min(280, Math.max(170, value))), notice: null })
  },
  bed(value: number) {
    if (state.phase !== 'settings') return
    emit({ bed: Math.round(Math.min(120, Math.max(0, value))), notice: null })
  },
  speed(speed: SpeedId) {
    if (state.phase !== 'settings') return
    emit({ speed, notice: null })
  },
  recommended() {
    if (state.phase !== 'settings') return
    const m = MATERIALS[state.material]
    emit({ nozzle: m.recommended.nozzle, bed: m.recommended.bed, notice: { text: COPY3D.settings.ok, kind: 'success' } })
  },
  print() {
    if (state.phase !== 'settings') return false
    if (!canPrint()) {
      emit({ attempts: state.attempts + 1, notice: { text: COPY3D.settings.blocked, kind: 'error' } })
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
    saveBest({ score, stars, material: state.material, date: new Date().toISOString() })
    emit({ phase: 'done', progress: 1, finishedAt: Date.now(), score, stars })
  },
  cancel() {
    if (state.phase !== 'printing') return
    emit({ phase: 'settings', progress: 0, startedAt: null, notice: { text: COPY3D.printing.cancelled, kind: 'info' } })
  },
  reset() {
    const material = state.material
    const speed = state.speed
    state = {
      ...initialPrinterState(), material, speed,
      nozzle: MATERIALS[material].recommended.nozzle, bed: MATERIALS[material].recommended.bed
    }
    listeners.forEach(fn => fn())
  }
}