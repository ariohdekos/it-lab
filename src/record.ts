import type { Difficulty } from './config'

export type RunRecord = { stars: number; score: number; bestCombo: number; slips: number }

const key = (difficulty: Difficulty, reverse: boolean) => `schema:record:${difficulty}:${reverse ? 'reverse' : 'build'}`

export function readRecord(difficulty: Difficulty, reverse: boolean): RunRecord | null {
  try {
    const raw = localStorage.getItem(key(difficulty, reverse))
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<RunRecord>
    if (typeof value.stars !== 'number' || typeof value.score !== 'number') return null
    return {
      stars: Math.min(3, Math.max(1, Math.round(value.stars))),
      score: Math.max(0, Math.round(value.score)),
      bestCombo: typeof value.bestCombo === 'number' ? Math.max(0, Math.round(value.bestCombo)) : 0,
      slips: typeof value.slips === 'number' ? Math.max(0, Math.round(value.slips)) : 0
    }
  } catch {
    return null
  }
}

export function saveRecord(difficulty: Difficulty, reverse: boolean, result: RunRecord): boolean {
  const previous = readRecord(difficulty, reverse)
  const better = !previous || result.stars > previous.stars || (result.stars === previous.stars && result.score > previous.score)
  if (!better) return false
  try { localStorage.setItem(key(difficulty, reverse), JSON.stringify(result)) } catch {}
  return true
}

export const recordLabel = (record: RunRecord) => `${record.stars}/3 · ${record.score} балів`
