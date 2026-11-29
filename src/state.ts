import {
  ASSEMBLY, COPY, DEFAULT_KIT, KIT_KEYS, MISSIONS, PARTS, PART_IDS, POINTS, PORTS, PORT_IDS, WIRES, WIRE_IDS, WORK, WORK_IDS, WORK_PLACE,
  isKit, kitIssue, kitName, mouseName, partName, partSlot, sameKit
} from './config.ts'
import type { Difficulty, Kit, KitKey, PartId, PortId, ScreenTab, WireId, WorkId, Vec3 } from './config.ts'

export type Phase = 'intro' | 'arranging' | 'assembly' | 'workplace' | 'teardown'
export type Power = 'off' | 'booting' | 'on'
export type LabMode = 'parts' | 'links' | 'work'
export type MissingTarget = PartId | PortId | WorkId
export type LabState = {
  phase: Phase; installed: PartId[]; seating: PartId | null; angles: Record<PartId, number>
  wires: WireId[]; work: WorkId[]; selected: PartId | null; selectedWork: WorkId | null
  source: PortId | null; power: Power
  sound: boolean; mode: LabMode; hint: PartId | PortId | null
  screen: ScreenTab | null; highlight: PartId[]
  lesson: number | null; variants: Kit
  difficulty: Difficulty; errors: number; startedAt: number | null; finishedAt: number | null
  score: number; combo: number; bestCombo: number; slips: number; missions: number; credited: string[]
  viewVersion: number; epoch: number
  notice: { title: string; detail: string; kind: 'info' | 'error' | 'success' }
}
const KIT_KEY = 'schema:kit'
function storedKit(): Kit {
  try {
    const raw = localStorage.getItem(KIT_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (isKit(parsed) && !kitIssue(parsed)) return parsed
    }
  } catch { /* private mode or no storage */ }
  return DEFAULT_KIT
}
function persistKit(kit: Kit) {
  try { localStorage.setItem(KIT_KEY, JSON.stringify(kit)) } catch { /* private mode */ }
}
export const initialState = (epoch = 0, variants: Kit = storedKit()): LabState => ({
  phase: 'intro', installed: [], seating: null, variants,
  angles: Object.fromEntries(PART_IDS.map(id => [id, PARTS[id].initialAngle])) as Record<PartId, number>,
  wires: [], work: [], selected: null, selectedWork: null, source: null, power: 'off',
  sound: false, mode: 'parts', hint: null,
  screen: null, highlight: [], lesson: null, difficulty: 'learn', errors: 0, startedAt: null, finishedAt: null,
  score: 0, combo: 0, bestCombo: 0, slips: 0, missions: 0, credited: [],
  viewVersion: 0, epoch,
  notice: { title: COPY.feedback.initial.title, detail: COPY.feedback.initial.detail, kind: 'info' }
})

const INTERNAL_PARTS: PartId[] = ['board', 'cpu', 'cooler', 'ram', 'gpu', 'ssd', 'psu']

export const workName = (s: LabState, id: WorkId) => id === 'mouse' ? mouseName(s.variants) : WORK[id].name
export function kitLocked(s: LabState, key: KitKey): string | null {
  if (key === 'case') return s.installed.length || s.seating ? COPY.kit.locked.case : null
  if (key === 'mouse') return s.work.includes('mouse') ? COPY.kit.locked.mouse : null
  return s.installed.includes(key) ? COPY.kit.locked[key] : null
}

export function missionCount(s: LabState): number {
  if (s.phase === 'teardown') return s.finishedAt !== null ? MISSIONS.length : MISSIONS.length - 1
  if (!INTERNAL_PARTS.every(id => s.installed.includes(id))) return 0
  if (!WIRE_IDS.every(id => s.wires.includes(id)) || !s.installed.includes('panel')) return 1
  return WORK_IDS.every(id => s.work.includes(id)) ? 3 : 2
}
export function stars(s: LabState): number {
  return s.slips === 0 ? 3 : s.slips <= 3 ? 2 : 1
}

export function installationProblem(state: LabState, id: PartId): string | null {
  if (state.power !== 'off') return COPY.rules.installation.powered
  if (state.installed.includes(id)) return COPY.rules.installation.installed
  if (state.seating) return COPY.rules.installation.seating
  const missing = PARTS[id].dependencies.filter(p => !state.installed.includes(p))
  if (missing.length) return COPY.rules.installation.dependencies(missing.map(p => partName(state.variants, p)))
  if (id === 'panel' && WIRE_IDS.some(w => !state.wires.includes(w))) return COPY.rules.installation.unwiredPanel
  return null
}
export function placementProblem(state: LabState, id: PartId, position: Vec3): string | null {
  const issue = installationProblem(state, id)
  if (issue) return issue
  const slot = partSlot(state.variants, id)
  const d = Math.hypot(...position.map((v, i) => v - slot[i]))
  if (d > ASSEMBLY.snapDistance) return COPY.rules.placement.slot
  const angle = (((state.angles[id] - ASSEMBLY.targetAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
  if (Math.min(angle, Math.PI * 2 - angle) > ASSEMBLY.angleTolerance) return COPY.rules.placement.angle
  return null
}
export function workplaceProblem(state: LabState, id: WorkId, position: Vec3): string | null {
  if (state.power !== 'off') return COPY.rules.work.powered
  if (state.phase !== 'workplace') return COPY.rules.work.slot
  const [x, , z] = WORK[id].target
  const d = Math.hypot(position[0] - x, position[2] - z)
  if (d > WORK_PLACE.snapDistance) return COPY.rules.work.slot
  return null
}
export function portAvailable(s: LabState, id: PortId): boolean {
  const owner = PORTS[id].owner
  if (owner === 'case') return true
  return s.installed.includes(owner) && !s.installed.includes('panel')
}
export function connectionProblem(s: LabState, a: PortId, b: PortId): string | null {
  if (s.power !== 'off') return COPY.rules.connection.powered
  if (a === b) return COPY.rules.connection.samePort
  if (!portAvailable(s, a) || !portAvailable(s, b)) return COPY.rules.connection.unavailable
  if (!WIRE_IDS.some(id => WIRES[id].ends.includes(a) && WIRES[id].ends.includes(b))) return COPY.rules.connection.incompatible(a, b)
  if (s.wires.some(id => WIRES[id].ends.includes(a) || WIRES[id].ends.includes(b))) return COPY.rules.connection.connected
  return null
}
export function missingPower(s: LabState): { label: string; target: MissingTarget }[] {
  const items: { label: string; target: MissingTarget }[] = []
  for (const id of INTERNAL_PARTS) if (!s.installed.includes(id)) items.push({ label: COPY.rules.power.install(partName(s.variants, id)), target: id })
  for (const id of WIRE_IDS) if (!s.wires.includes(id)) items.push({ label: COPY.rules.power.connect(id), target: WIRES[id].ends[0] })
  if (!s.installed.includes('panel')) items.push({ label: COPY.rules.power.closeLid, target: 'panel' })
  for (const id of WORK_IDS) if (!s.work.includes(id)) items.push({ label: COPY.rules.power.placeWork(workName(s, id)), target: id })
  return items
}
const isPortId = (value: string): value is PortId => (PORT_IDS as string[]).includes(value)
const isWorkId = (value: string): value is WorkId => (WORK_IDS as string[]).includes(value)

export function step(s: LabState) {
  if (s.phase === 'teardown') {
    if (s.power !== 'off') return { index: 1, ...COPY.teardown.steps.power }
    if (s.installed.includes('panel')) return { index: 2, ...COPY.teardown.steps.panel }
    if (s.wires.length) return { index: 3, ...COPY.teardown.steps.wiring }
    if (s.installed.length) return { index: 4, ...COPY.teardown.steps.parts }
    if (s.work.length) return { index: 5, ...COPY.teardown.steps.work }
    return { index: 5, ...COPY.teardown.steps.done }
  }
  if (s.power !== 'off') return { index: 5, ...COPY.steps.projecting }
  if (s.phase === 'workplace') return s.work.length === WORK_IDS.length ? { index: 4, ...COPY.steps.workReady } : { index: 4, ...COPY.steps.workplace }
  if (INTERNAL_PARTS.every(id => s.installed.includes(id)) && WIRE_IDS.every(id => s.wires.includes(id))) return { index: 3, ...COPY.steps.ready }
  if (INTERNAL_PARTS.every(id => s.installed.includes(id))) return { index: 2, ...COPY.steps.wiring }
  return { index: 1, ...COPY.steps.assembly }
}
export function progress(s: LabState) { return s.installed.length + s.wires.length + s.work.length }

let state = initialState()
const listeners = new Set<() => void>()
const emit = (patch: Partial<LabState>, award = true) => {
  const before = state.missions
  state = { ...state, ...patch }
  if (award) {
    const next = Math.max(before, missionCount(state))
    if (next > before) {
      const bonus = MISSIONS.slice(before, next).reduce((sum, item) => sum + item.bonus, 0)
      state = { ...state, missions: next, score: state.score + bonus }
    }
  }
  listeners.forEach(fn => fn())
}
const tell = (title: string, detail = '', kind: LabState['notice']['kind'] = 'info') => emit({ notice: { title, detail, kind } })
const reward = (key: string, points: number): Partial<LabState> => {
  if (state.credited.includes(key)) return {}
  const combo = state.combo + 1
  return {
    score: state.score + points + (combo % 5 === 0 ? POINTS.combo : 0),
    combo, bestCombo: Math.max(state.bestCombo, combo),
    credited: [...state.credited, key]
  }
}
const mistake = (): Partial<LabState> => ({
  slips: state.slips + 1, combo: 0, score: Math.max(0, state.score - POINTS.slip),
  ...(state.difficulty === 'control' ? { errors: state.errors + 1 } : {})
})
// The reverse flow ends when the case, wires and desk are all empty; the timer
// stops there and the notice turns into the final summary.
const completeTeardown = () => {
  if (state.phase !== 'teardown' || state.finishedAt !== null) return
  if (state.installed.length || state.wires.length || state.work.length) return
  emit({ finishedAt: Date.now(), selected: null, selectedWork: null })
  tell(COPY.teardown.complete.title, `${COPY.teardown.complete.detail} ${COPY.gamify.summary(state.score, stars(state))}`, 'success')
}

export const lab = {
  get: () => state,
  subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } },
  difficulty(difficulty: Difficulty) {
    if (difficulty === state.difficulty) return
    emit({
      difficulty, hint: null, highlight: [], errors: 0, startedAt: null, finishedAt: null,
      score: 0, combo: 0, bestCombo: 0, slips: 0, missions: 0, credited: []
    })
  },
  start: () => emit({
    phase: 'arranging', hint: null, selected: null, errors: 0, finishedAt: null,
    score: 0, combo: 0, bestCombo: 0, slips: 0, missions: 0, credited: [],
    ...(state.difficulty === 'control' ? { startedAt: null, notice: { title: COPY.feedback.controlStart.title, detail: COPY.feedback.controlStart.detail, kind: 'info' as const } } : {})
  }),
  arranged: () => {
    if (state.phase !== 'arranging') return
    emit({ phase: 'assembly', ...(state.difficulty === 'control' && state.startedAt === null ? { startedAt: Date.now() } : {}) })
  },
  startTeardown(difficulty: Difficulty = state.difficulty) {
    if (state.phase === 'teardown') return
    emit({
      phase: 'teardown', difficulty,
      installed: [...PART_IDS], wires: [...WIRE_IDS], work: [...WORK_IDS],
      angles: Object.fromEntries(PART_IDS.map(id => [id, ASSEMBLY.targetAngle])) as Record<PartId, number>,
      power: 'on', screen: null, mode: 'parts', lesson: null,
      selected: null, selectedWork: null, source: null, hint: null, highlight: [],
      errors: 0, startedAt: difficulty === 'control' ? Date.now() : null, finishedAt: null,
      score: 0, combo: 0, bestCombo: 0, slips: 0, missions: MISSIONS.length - 1, credited: [],
      notice: { ...COPY.teardown.started, kind: 'info' }
    }, false)
  },
  select(id: PartId) {
    if (state.phase !== 'assembly') return
    if (state.power !== 'off') return tell(COPY.feedback.assemblyLocked.title, COPY.feedback.assemblyLocked.detail, 'error')
    if (state.seating) return
    emit({ selected: state.selected === id ? null : id, source: null, mode: 'parts', hint: state.difficulty === 'learn' ? id : null })
    tell(partName(state.variants, id), state.installed.includes(id) ? COPY.feedback.installed : PARTS[id].description)
  },
  rotate() {
    const id = state.selected
    if (!id || state.installed.includes(id) || state.seating || state.power !== 'off') return
    emit({ angles: { ...state.angles, [id]: (state.angles[id] + Math.PI / 2) % (Math.PI * 2) } })
    tell(COPY.feedback.rotated.title, COPY.feedback.rotated.detail)
  },
  attempt(id: PartId, position: Vec3) {
    if (state.phase !== 'assembly') return false
    const issue = placementProblem(state, id, position)
    if (issue) {
      emit({ selected: id, hint: state.difficulty === 'learn' ? id : null, ...mistake() })
      tell(COPY.feedback.placementFailed, issue, 'error')
      return false
    }
    emit({ seating: id, selected: null, hint: null })
    tell(COPY.feedback.seating, partName(state.variants, id))
    return true
  },
  seated(id: PartId, epoch: number) {
    if (epoch !== state.epoch || state.seating !== id) return
    const installed = [...state.installed, id]
    const workplaceReady = id === 'panel' && WIRE_IDS.every(w => state.wires.includes(w))
    emit({
      installed, seating: null, ...reward(id === 'panel' ? 'panel' : `part:${id}`, id === 'panel' ? POINTS.panel : POINTS.part),
      ...(workplaceReady ? { phase: 'workplace' as const, mode: 'work' as const, selectedWork: null } : {})
    })
    if (workplaceReady) tell(COPY.feedback.workplace.title, COPY.feedback.workplace.detail, 'info')
    else tell(COPY.feedback.seated.title(partName(state.variants, id)), id === 'panel' ? COPY.feedback.seated.panel : COPY.feedback.seated.detail, 'success')
  },
  remove(id: PartId) {
    if (state.power !== 'off') return state.phase === 'teardown'
      ? tell(COPY.teardown.powerFirst.title, COPY.teardown.powerFirst.detail, 'error')
      : tell(COPY.feedback.assemblyLocked.title, COPY.feedback.removalPowered, 'error')
    if (!state.installed.includes(id)) return
    if (id !== 'panel' && state.installed.includes('panel')) return tell(COPY.feedback.openLid.title, COPY.feedback.openLid.detail, 'error')
    const wire = state.wires.find(w => WIRES[w].ends.some(p => PORTS[p].owner === id))
    if (wire) return tell(COPY.feedback.disconnectFirst.title, COPY.feedback.disconnectFirst.detail(WIRES[wire].name, partName(state.variants, id)), 'error')
    const dependent = state.installed.find(p => PARTS[p].dependencies.includes(id))
    if (dependent) return tell(COPY.feedback.removeDependent.title, COPY.feedback.removeDependent.detail(partName(state.variants, dependent)), 'error')
    const teardown = state.phase === 'teardown'
    emit({
      installed: state.installed.filter(p => p !== id),
      ...(teardown
        ? { selected: null, hint: null, ...reward(`teardown:part:${id}`, id === 'panel' ? POINTS.panel : POINTS.part) }
        : { selected: id, hint: id, ...(id === 'panel' ? { phase: 'assembly' as const, mode: 'parts' as const, selectedWork: null } : {}) })
    })
    if (teardown) tell(COPY.teardown.removed.title(partName(state.variants, id)), COPY.teardown.removed.detail, 'success')
    else tell(COPY.feedback.removed.title(partName(state.variants, id)), COPY.feedback.removed.detail)
    completeTeardown()
  },
  inspect(id: PartId) {
    if (state.phase !== 'teardown') return
    if (state.power !== 'off') return tell(COPY.teardown.powerFirst.title, COPY.teardown.powerFirst.detail, 'error')
    if (!state.installed.includes(id) || state.seating) return
    if (state.selected === id) { emit({ selected: null }); return }
    emit({ selected: id, selectedWork: null, source: null, hint: null })
    tell(COPY.teardown.inspect.title(partName(state.variants, id)), COPY.teardown.inspect.detail)
  },
  selectStow(id: WorkId) {
    if (state.phase !== 'teardown' || !state.work.includes(id)) return
    if (state.power !== 'off') return tell(COPY.teardown.powerFirst.title, COPY.teardown.powerFirst.detail, 'error')
    if (state.selectedWork === id) { emit({ selectedWork: null }); return }
    emit({ selectedWork: id, selected: null, source: null, mode: 'work', hint: null })
    tell(COPY.teardown.stowSelected.title(workName(state, id)), COPY.teardown.stowSelected.detail)
  },
  stow(id: WorkId) {
    if (state.phase !== 'teardown') return
    if (state.power !== 'off') return tell(COPY.teardown.powerFirst.title, COPY.teardown.powerFirst.detail, 'error')
    if (!state.work.includes(id)) return
    emit({ work: state.work.filter(w => w !== id), selectedWork: null, hint: null, ...reward(`teardown:work:${id}`, POINTS.work) })
    tell(COPY.teardown.stowed.title(workName(state, id)), COPY.teardown.stowed.detail, 'success')
    completeTeardown()
  },
  selectWork(id: WorkId) {
    if (state.phase !== 'workplace') return
    if (state.power !== 'off') return tell(COPY.feedback.workLocked.title, COPY.feedback.workLocked.detail, 'error')
    emit({ selectedWork: state.selectedWork === id ? null : id, selected: null, source: null, mode: 'work', hint: null })
    tell(COPY.feedback.workSelected.title(workName(state, id)), COPY.feedback.workSelected.detail(WORK[id].tip))
  },
  attemptWork(id: WorkId, position: Vec3) {
    if (state.phase !== 'workplace') return false
    if (state.power !== 'off') { tell(COPY.feedback.workLocked.title, COPY.feedback.workLocked.detail, 'error'); return false }
    const issue = workplaceProblem(state, id, position)
    if (issue) { emit({ selectedWork: id, mode: 'work', ...mistake() }); tell(COPY.feedback.workSlotFailed, issue, 'error'); return false }
    const nextWork = state.work.includes(id) ? state.work : [...state.work, id]
    emit({ work: nextWork, selectedWork: null, hint: null, ...reward(`work:${id}`, POINTS.work) })
    const done = nextWork.length === WORK_IDS.length
    tell(COPY.feedback.workPlaced.title(workName(state, id)), done ? COPY.feedback.workPlaced.done : COPY.feedback.workPlaced.detail, 'success')
    return true
  },
  placeWork(id: WorkId) {
    if (state.power !== 'off') return tell(COPY.feedback.workLocked.title, COPY.feedback.workLocked.detail, 'error')
    if (state.phase !== 'workplace') return
    if (state.selectedWork !== id) {
      emit({ selectedWork: id, selected: null, source: null, mode: 'work', hint: null })
      tell(COPY.feedback.workSelected.title(workName(state, id)), COPY.feedback.workSelected.detail(WORK[id].tip))
      return
    }
    lab.attemptWork(id, WORK[id].target)
  },
  mode(mode: LabMode) { emit({ mode, source: null, selected: null, selectedWork: null, hint: null, highlight: [] }) },
  port(id: PortId) {
    if (state.power !== 'off') return tell(COPY.feedback.shutdownFirst, COPY.feedback.wiresLocked, 'error')
    if (!portAvailable(state, id)) {
      emit(mistake())
      return tell(COPY.feedback.portUnavailable.title, COPY.feedback.portUnavailable.detail, 'error')
    }
    if (state.source) return lab.connect(state.source, id)
    emit({ source: id, selected: null, selectedWork: null, mode: 'links', hint: null, highlight: [] })
    tell(COPY.feedback.portSelected.title(id), COPY.feedback.portSelected.detail)
  },
  connect(a: PortId, b: PortId) {
    const issue = connectionProblem(state, a, b)
    if (issue) { tell(COPY.feedback.connectionFailed, issue, 'error'); emit({ source: null, ...mistake() }); return false }
    const id = WIRE_IDS.find(w => WIRES[w].ends.includes(a) && WIRES[w].ends.includes(b))!
    emit({ wires: [...state.wires, id], source: null, hint: null, ...reward(`wire:${id}`, POINTS.wire) })
    tell(COPY.feedback.connected(a, b), WIRES[id].name, 'success')
    return true
  },
  disconnect(id: WireId) {
    if (state.power !== 'off') return tell(COPY.feedback.shutdownFirst, COPY.feedback.disconnectPowered, 'error')
    if (state.installed.includes('panel')) return tell(COPY.feedback.removeLid.title, COPY.feedback.removeLid.detail, 'error')
    emit({
      wires: state.wires.filter(w => w !== id), source: null,
      ...(state.phase === 'teardown' ? reward(`teardown:wire:${id}`, POINTS.wire) : {})
    })
    tell(COPY.feedback.disconnected.title(WIRES[id].name), COPY.feedback.disconnected.detail)
  },
  power() {
    if (state.power !== 'off') {
      emit({
        power: 'off', screen: null, highlight: [], viewVersion: state.viewVersion + 1,
        ...(state.phase === 'teardown' ? reward('teardown:power', POINTS.teardownPower) : {})
      })
      if (state.phase === 'teardown') tell(COPY.feedback.poweredOff.title, COPY.teardown.poweredOff, 'success')
      else tell(COPY.feedback.poweredOff.title, COPY.feedback.poweredOff.detail)
      return
    }
    if (state.phase === 'teardown') return tell(COPY.teardown.noPower.title, COPY.teardown.noPower.detail, 'info')
    const missing = missingPower(state)
    if (missing.length) {
      if (state.difficulty === 'control') {
        emit(mistake())
        return tell(COPY.feedback.powerMissing.title(missing.length), COPY.feedback.powerMissing.controlDetail, 'error')
      }
      const first = missing[0]
      const work = isWorkId(first.target)
      const port = !work && isPortId(first.target)
      const hint = state.difficulty === 'learn'
        ? { hint: port ? first.target as PortId : work ? null : first.target as PartId, selectedWork: work ? first.target as WorkId : null, mode: work ? 'work' as const : port ? 'links' as const : 'parts' as const }
        : {}
      emit(hint)
      return tell(COPY.feedback.powerMissing.title(missing.length), COPY.feedback.powerMissing.detail(first.label, missing.slice(1).map(x => x.label)), 'error')
    }
    emit({ power: 'booting', selected: null, selectedWork: null, source: null, hint: null, screen: null, highlight: [] })
    tell(COPY.feedback.booting.title, COPY.feedback.booting.detail)
  },
  booted(epoch: number) {
    if (state.epoch === epoch && state.power === 'booting') {
      emit({
        power: 'on', screen: 'boot', viewVersion: state.viewVersion + 1,
        finishedAt: state.finishedAt ?? Date.now(), ...reward('boot', POINTS.boot)
      })
      tell(COPY.feedback.booted.title, `${COPY.feedback.booted.detail} ${COPY.gamify.summary(state.score, stars(state))}`, 'success')
    }
  },
  sound() { emit({ sound: !state.sound }) },
  screen(screen: ScreenTab | null) {
    const toggles = (state.screen === null) !== (screen === null)
    emit({ screen, highlight: [], viewVersion: toggles ? state.viewVersion + 1 : state.viewVersion })
  },
  highlight(highlight: PartId[]) {
    const same = highlight.length === state.highlight.length && highlight.every((id, i) => state.highlight[i] === id)
    if (!same) emit({ highlight })
  },
  hint() {
    if (state.difficulty !== 'learn') return tell(COPY.difficulty[state.difficulty].name, COPY.control.hintOff, 'info')
    if (state.phase === 'teardown') {
      if (state.power !== 'off') return tell(COPY.teardown.powerFirst.title, COPY.teardown.powerFirst.detail, 'info')
      if (state.installed.includes('panel')) {
        emit({ selected: 'panel', selectedWork: null, mode: 'parts', hint: 'panel' })
        return tell(COPY.teardown.hint.panel)
      }
      const wire = WIRE_IDS.find(id => state.wires.includes(id))
      if (wire) {
        emit({ mode: 'links', selected: null, selectedWork: null, hint: WIRES[wire].ends[0] })
        return tell(COPY.teardown.hint.wire(WIRES[wire].name))
      }
      const removable = INTERNAL_PARTS.find(p => state.installed.includes(p) && !state.installed.some(other => PARTS[other].dependencies.includes(p)))
      if (removable) {
        emit({ selected: removable, selectedWork: null, mode: 'parts', hint: removable })
        return tell(COPY.teardown.hint.part(partName(state.variants, removable)))
      }
      const item = WORK_IDS.find(id => state.work.includes(id))
      if (item) {
        emit({ mode: 'work', selectedWork: item, selected: null, hint: null })
        return tell(COPY.teardown.hint.work(workName(state, item)))
      }
      return
    }
    if (state.phase === 'workplace') {
      const id = state.selectedWork && !state.work.includes(state.selectedWork)
        ? state.selectedWork
        : WORK_IDS.find(w => !state.work.includes(w))
      if (id) {
        emit({ selectedWork: id, mode: 'work' })
        tell(COPY.feedback.workSelected.title(workName(state, id)), COPY.feedback.workSelected.detail(WORK[id].tip))
      } else tell(COPY.steps.workReady.title, COPY.steps.workReady.hint)
      return
    }
    if (state.source) return emit({ hint: WIRE_IDS.flatMap(w => WIRES[w].ends).find(p => p !== state.source && WIRE_IDS.some(w => WIRES[w].ends.includes(p) && WIRES[w].ends.includes(state.source!)))! })
    const id = state.selected || PART_IDS.find(p => !state.installed.includes(p) && !installationProblem(state, p))
    if (id) { emit({ hint: id }); tell(COPY.feedback.hint.title, COPY.feedback.hint.detail(partName(state.variants, id))) }
    else {
      const item = missingPower(state)[0]
      if (!item) return
      if (isWorkId(item.target)) emit({ selectedWork: item.target, mode: 'work' })
      else emit({ hint: isPortId(item.target) ? item.target : item.target as PartId, mode: isPortId(item.target) ? 'links' : 'parts' })
    }
  },
  view() { emit({ viewVersion: state.viewVersion + 1 }) },
  lesson(index: number | null) {
    emit({ lesson: index, selected: null, selectedWork: null, source: null, hint: null })
  },
  cancel() { emit({ selected: null, selectedWork: null, source: null, hint: null }) },
  kit(next: Kit) {
    if (!isKit(next) || sameKit(next, state.variants)) return false
    const issue = kitIssue(next)
    if (issue) { tell(COPY.kit.blocked.title, issue, 'error'); return false }
    for (const key of KIT_KEYS) {
      if (next[key] === state.variants[key]) continue
      const lock = kitLocked(state, key)
      if (lock) { tell(COPY.kit.lockedTitle, lock, 'error'); return false }
    }
    persistKit(next)
    emit({ variants: next, hint: null, highlight: [] })
    tell(COPY.kit.applied.title, COPY.kit.detail(kitName(next)), 'success')
    return true
  },
  briefSolved(name: string, id: string) {
    if (state.phase === 'intro') return false
    const key = `brief:${id}`
    if (state.credited.includes(key)) return false
    emit({ ...reward(key, POINTS.brief) })
    tell(COPY.brief.solved.title, COPY.brief.solved.detail(name), 'success')
    return true
  },
  home() {
    if (state.phase === 'intro') return
    const sound = state.sound; const difficulty = state.difficulty
    state = { ...initialState(state.epoch + 1, state.variants), sound, difficulty }
    listeners.forEach(fn => fn())
  },
  reset(difficulty: Difficulty = state.difficulty) {
    const sound = state.sound; const epoch = state.epoch + 1
    const base = initialState(epoch, state.variants)
    state = {
      ...base, phase: 'arranging', sound, difficulty,
      notice: difficulty === 'control'
        ? { title: COPY.feedback.controlStart.title, detail: COPY.feedback.controlStart.detail, kind: 'info' }
        : base.notice
    }
    listeners.forEach(fn => fn())
  }
}
