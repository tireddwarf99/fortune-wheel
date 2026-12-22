import { KEY_MODE2_REMOVED, KEY_MODE2_WINNERS } from './storageSchema.js'

export function eliminate(active, removed, history, selected, date = new Date().toISOString()) {
  const remaining = active.filter((item) => item !== selected)
  const champion = remaining.length === 1 ? remaining[0] : null
  const patch = { [KEY_MODE2_REMOVED]: [...removed, selected] }
  if (champion) {
    patch[KEY_MODE2_WINNERS] = [{ name: champion, date }, ...history]
  }
  return { champion, patch }
}

export function shouldContinueAutoSpin(autoSpin, remainingCount, champion) {
  return Boolean(autoSpin) && !champion && remainingCount >= 2
}
