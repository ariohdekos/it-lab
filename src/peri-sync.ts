import type { PartRig } from './peri-types'
import type { PeriState } from './peri-state'
import type { PeriPhase } from './peri-config'

const isRemoved = (state: PeriState, id: string) => {
  if (state.phase === 'intro' || state.phase === 'done') return false
  if (state.phase === 'strip') return state.strip.includes(id)
  return !state.build.includes(id)
}

/* Parts leave in the order they were taught (top first) and come back in the
 * opposite order. Only one part travels at a time, so a part can never cut
 * through a neighbour that is still in place or already parked. */
export function makeSync(
  rigs: Map<string, PartRig>,
  order: string[],
  extra?: (state: PeriState, dt: number, now: number, t: number) => void,
  options: { install?: boolean } = {}
) {
  const stripRank = new Map<string, number>()
  const buildRank = new Map<string, number>()
  order.forEach((id, index) => {
    stripRank.set(id, index)
    buildRank.set(id, order.length - 1 - index)
  })
  const ids = [...rigs.keys()]
  const install = Boolean(options.install)
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const speed = 1 / (reduced ? .16 : .38)
  let clock = 0
  return (state: PeriState, dt: number, now: number) => {
    clock += dt
    if (state.phase === 'intro') {
      rigs.forEach(rig => { rig.progress = 0 })
    } else if (install) {
      // Installation devices start with their parts on the bench. Clicking a
      // module or a latch seats it; the first wrong click never moves anything.
      let seating: string | null = null
      let lifting: string | null = null
      for (const id of ids) {
        const rig = rigs.get(id)
        if (!rig) continue
        const want = state.build.includes(id) ? 0 : 1
        if (Math.abs(rig.progress - want) < .0001) continue
        if (want === 0) {
          if (seating === null || (stripRank.get(id) ?? 0) < (stripRank.get(seating) ?? 0)) seating = id
        } else if (lifting === null || (stripRank.get(id) ?? 0) > (stripRank.get(lifting) ?? 0)) {
          lifting = id
        }
      }
      const move = seating ?? lifting
      if (move) {
        const rig = rigs.get(move)
        if (rig) {
          const step = dt * speed
          rig.progress = move === seating
            ? Math.max(0, rig.progress - step)
            : Math.min(1, rig.progress + step)
        }
      }
    } else {
      let leaving: string | null = null
      let returning: string | null = null
      for (const id of ids) {
        const rig = rigs.get(id)
        if (!rig) continue
        if (isRemoved(state, id)) {
          if (rig.progress < 1 && (leaving === null || (stripRank.get(id) ?? 0) < (stripRank.get(leaving) ?? 0))) {
            leaving = id
          }
        } else if (rig.progress > 0 && (returning === null || (buildRank.get(id) ?? 0) < (buildRank.get(returning) ?? 0))) {
          returning = id
        }
      }
      const move = leaving ?? returning
      if (move) {
        const rig = rigs.get(move)
        if (rig) {
          const step = dt * speed
          rig.progress = move === leaving
            ? Math.min(1, rig.progress + step)
            : Math.max(0, rig.progress - step)
        }
      }
    }
    rigs.forEach(rig => {
      const p = rig.progress
      const eased = p * p * (3 - 2 * p)
      rig.group.position.copy(rig.offset).multiplyScalar(eased)
    })
    if (extra) extra(state, dt, clock, now)
  }
}

export const phaseIsTesting = (phase: PeriPhase) => phase === 'test' || phase === 'done'
