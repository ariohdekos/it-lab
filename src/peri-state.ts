import { COPY_PERI, DEVICES, flowOf } from './peri-config.ts'
import type { Device, DeviceId, DevicePart, DeviceQuestion, DeviceVariant, PeriPhase } from './peri-config.ts'

export interface PeriNotice { text: string; kind: 'info' | 'success' | 'error' }
export interface PeriState {
  device: DeviceId
  variant: string
  phase: PeriPhase
  strip: string[]
  build: string[]
  answers: number[]
  slips: number
  startedAt: number | null
  finishedAt: number | null
  score: number
  stars: number
  notice: PeriNotice | null
  lastPart: string | null
  powered: boolean
}
export interface PeriBest {
  score: number
  stars: number
  date: string
}

const BEST_KEY = 'peri-best-v1'

export const deviceOf = (id: DeviceId): Device => DEVICES[id]
export const variantOf = (device: Device, id: string): DeviceVariant =>
  device.variants.find(item => item.id === id) ?? device.variants[0]

export const initialPeriState = (device: DeviceId = 'ram', variant?: string): PeriState => {
  const info = deviceOf(device)
  return {
    device, variant: variant ?? info.variants[0].id,
    phase: 'intro', strip: [], build: [], answers: [], slips: 0,
    startedAt: null, finishedAt: null, score: 0, stars: 0, notice: null, lastPart: null,
    powered: true
  }
}

let state = initialPeriState()
const listeners = new Set<() => void>()
const emit = (patch: Partial<PeriState>) => {
  state = { ...state, ...patch }
  listeners.forEach(fn => fn())
}
const currentDevice = () => deviceOf(state.device)
const currentVariant = () => variantOf(currentDevice(), state.variant)

export const stripOrder = (device: Device, variant: string): DevicePart[] => variantOf(device, variant).parts
export const buildOrder = (device: Device, variant: string): DevicePart[] =>
  flowOf(device.id) === 'install'
    ? variantOf(device, variant).parts
    : [...variantOf(device, variant).parts].reverse()
export const questionsOf = (device: Device, variant: string): DeviceQuestion[] => variantOf(device, variant).questions
export const nextStripPart = (s: PeriState): string | null => stripOrder(deviceOf(s.device), s.variant)[s.strip.length]?.id ?? null
export const nextBuildPart = (s: PeriState): string | null => buildOrder(deviceOf(s.device), s.variant)[s.build.length]?.id ?? null
export const currentQuestion = (s: PeriState): DeviceQuestion | null => questionsOf(deviceOf(s.device), s.variant)[s.answers.length] ?? null
export const mistakes = (s: PeriState) => s.slips
export const scoreFor = (slips: number) => Math.max(40, 100 - slips * 5)
export const starsFor = (slips: number) => slips === 0 ? 3 : slips <= 2 ? 2 : 1

const bestKey = (device: DeviceId, variant: string) => `${device}:${variant}`

export function readBest(device: DeviceId, variant: string): PeriBest | null {
  try {
    const raw = localStorage.getItem(BEST_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const all = parsed as Record<string, Partial<PeriBest>>
    const best = all[bestKey(device, variant)]
    if (!best || typeof best.score !== 'number' || typeof best.stars !== 'number') return null
    return best as PeriBest
  } catch { return null }
}
function saveBest(next: PeriBest) {
  try {
    const raw = localStorage.getItem(BEST_KEY)
    const all: Record<string, PeriBest> = raw ? JSON.parse(raw) : {}
    const key = bestKey(state.device, state.variant)
    const best = all[key]
    if (!best || next.score > best.score) all[key] = next
    localStorage.setItem(BEST_KEY, JSON.stringify(all))
  } catch { /* private mode */ }
}

export const peri = {
  get: () => state,
  subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } },
  selectDevice(device: DeviceId) {
    if (state.phase !== 'intro' || state.device === device) return false
    state = initialPeriState(device)
    listeners.forEach(fn => fn())
    return true
  },
  selectVariant(variant: string) {
    if (state.phase !== 'intro') return false
    const device = currentDevice()
    if (!device.variants.some(item => item.id === variant)) return false
    state = initialPeriState(device.id, variant)
    listeners.forEach(fn => fn())
    return true
  },
  start() {
    if (state.phase !== 'intro' && state.phase !== 'done') return false
    const install = flowOf(state.device) === 'install'
    emit({
      phase: install ? 'build' : 'strip', strip: [], build: [], answers: [], slips: 0,
      startedAt: Date.now(), finishedAt: null, score: 0, stars: 0, powered: true,
      notice: install ? { text: COPY_PERI.install.text, kind: 'info' } : { text: COPY_PERI.strip.text, kind: 'info' },
      lastPart: null
    })
    return true
  },
  dragError(text: string) {
    if (state.phase !== 'strip' && state.phase !== 'build') return
    emit({ slips: state.slips + 1, notice: { text, kind: 'error' } })
  },
  pick(id: string) {
    const device = currentDevice()
    const variant = currentVariant()
    if (state.phase === 'strip') {
      const expected = nextStripPart(state)
      if (!expected) return false
      if (id !== expected) {
        const name = variant.parts.find(part => part.id === expected)?.name ?? ''
        emit({
          slips: state.slips + 1, lastPart: id,
          notice: { text: variant.parts.some(part => part.id === id) ? COPY_PERI.strip.wrong(name) : COPY_PERI.strip.wrongPart, kind: 'error' }
        })
        return false
      }
      const strip = [...state.strip, id]
      const done = strip.length === variant.parts.length
      emit({
        strip, lastPart: id,
        phase: done ? 'build' : 'strip',
        notice: done
          ? { text: COPY_PERI.strip.done, kind: 'success' }
          : { text: `${variant.parts.find(part => part.id === id)?.role ?? ''}`, kind: 'info' }
      })
      return true
    }
    if (state.phase === 'build') {
      const install = flowOf(state.device) === 'install'
      const copy = install ? COPY_PERI.install : COPY_PERI.build
      const expected = nextBuildPart(state)
      if (!expected) return false
      if (id !== expected) {
        const name = variant.parts.find(part => part.id === expected)?.name ?? ''
        emit({
          slips: state.slips + 1, lastPart: id,
          notice: { text: copy.wrong(name), kind: 'error' }
        })
        return false
      }
      const build = [...state.build, id]
      const done = build.length === variant.parts.length
      emit({
        build, lastPart: id,
        phase: done ? 'test' : 'build',
        notice: done
          ? { text: `${copy.done} ${variant.testLine}`, kind: 'success' }
          : { text: `${variant.parts.find(part => part.id === id)?.role ?? ''}`, kind: 'info' }
      })
      return true
    }
    return false
  },
  answer(option: number) {
    if (state.phase !== 'test') return false
    const question = currentQuestion(state)
    if (!question) return false
    if (option !== question.answer) {
      emit({
        slips: state.slips + 1,
        notice: { text: `${COPY_PERI.test.wrong} ${question.explain}`, kind: 'error' }
      })
      return false
    }
    const answers = [...state.answers, option]
    const total = questionsOf(currentDevice(), state.variant).length
    const done = answers.length === total
    const score = scoreFor(state.slips)
    const stars = starsFor(state.slips)
    if (done) saveBest({ score, stars, date: new Date().toISOString() })
    emit({
      answers,
      phase: done ? 'done' : 'test',
      finishedAt: done ? Date.now() : null,
      score: done ? score : 0,
      stars: done ? stars : 0,
      powered: done ? true : state.powered,
      notice: { text: `${COPY_PERI.test.correct} ${question.explain}`, kind: 'success' }
    })
    return true
  },
  restart() {
    if (state.phase === 'intro') return
    const install = flowOf(state.device) === 'install'
    emit({
      phase: install ? 'build' : 'strip', strip: [], build: [], answers: [], slips: 0,
      startedAt: Date.now(), finishedAt: null, score: 0, stars: 0, powered: true,
      notice: install ? { text: COPY_PERI.install.text, kind: 'info' } : { text: COPY_PERI.strip.text, kind: 'info' },
      lastPart: null
    })
  },
  setPower(value: boolean) {
    if (state.powered === value) return false
    emit({ powered: value })
    return true
  },
  home() {
    state = initialPeriState(state.device, state.variant)
    listeners.forEach(fn => fn())
  },
  reset() {
    state = initialPeriState()
    listeners.forEach(fn => fn())
  }
}
