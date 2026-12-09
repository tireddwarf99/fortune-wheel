export const KEY_MODE1 = 'fortune_mode1_items'
export const KEY_MODE1_WINNERS = 'fortune_mode1_winners'
export const KEY_MODE1_SPINSEC = 'fortune_mode1_spinsec'
export const KEY_MODE2 = 'fortune_mode2_items'
export const KEY_MODE2_WINNERS = 'fortune_mode2_winners'
export const KEY_MODE2_SPINSEC = 'fortune_mode2_spinsec'
export const KEY_MODE2_BACKLOG = 'fortune_mode2_backlog'
export const KEY_MODE2_REMOVED = 'fortune_mode2_removed'
export const KEY_MODE2_TIMER = 'fortune_mode2_timer'
export const MAX_STORAGE_FILE_BYTES = 5 * 1024 * 1024

const namesKeys = [KEY_MODE1, KEY_MODE2, KEY_MODE2_BACKLOG, KEY_MODE2_REMOVED]
const historyKeys = [KEY_MODE1_WINNERS, KEY_MODE2_WINNERS]
const durationKeys = [KEY_MODE1_SPINSEC, KEY_MODE2_SPINSEC, KEY_MODE2_TIMER]
export const STORAGE_KEYS = [...namesKeys, ...historyKeys, ...durationKeys]

export function appendNames(existing, candidates) {
  const names = new Set(existing)
  for (const value of candidates) {
    const name = value.trim()
    if (name) names.add(name)
  }
  return names.size === existing.length ? existing : [...names]
}

function isName(value) {
  return typeof value === 'string' && value.trim().length > 0
}

export function parseWholeSeconds(value) {
  const seconds = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : value
  return Number.isSafeInteger(seconds) ? seconds : null
}

export function normalizeStorage(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Некорректный формат файла данных.')
  }
  const result = { ...data }
  for (const key of STORAGE_KEYS) {
    if (!Object.hasOwn(data, key)) continue
    const value = data[key]
    if (durationKeys.includes(key)) {
      const duration = parseWholeSeconds(value)
      if (duration === null) throw new Error(`Некорректное значение: ${key}`)
      result[key] = Math.max(1, duration)
    } else if (namesKeys.includes(key) && Array.isArray(value) && value.every(isName)) {
      const normalized = appendNames([], value)
      result[key] = normalized.length === value.length && normalized.every((item, index) => item === value[index])
        ? value
        : normalized
    } else if (historyKeys.includes(key) && Array.isArray(value) && value.every(entry =>
      entry && typeof entry === 'object' && !Array.isArray(entry) &&
      isName(entry.name) && typeof entry.date === 'string' && Number.isFinite(Date.parse(entry.date))
    )) {
      const alreadyNormalized = value.every(entry => entry.name === entry.name.trim() && Object.keys(entry).length === 2)
      result[key] = alreadyNormalized ? value : value.map(({ name, date }) => ({ name: name.trim(), date }))
    } else {
      throw new Error(`Некорректное значение: ${key}`)
    }
  }
  if (result[KEY_MODE2_REMOVED]) {
    if (Object.hasOwn(result, KEY_MODE2)) {
      const items = new Set(result[KEY_MODE2])
      const filtered = result[KEY_MODE2_REMOVED].filter(name => items.has(name))
      if (filtered.length !== result[KEY_MODE2_REMOVED].length) result[KEY_MODE2_REMOVED] = filtered
    } else {
      delete result[KEY_MODE2_REMOVED]
    }
  }
  return result
}

export function parseLegacyStorage(contents) {
  const data = normalizeStorage(JSON.parse(contents.replace(/^\uFEFF/, '')))
  if (!STORAGE_KEYS.some(key => Object.hasOwn(data, key))) {
    throw new Error('В файле нет сохранений Колеса Фортуны.')
  }
  return data
}

export function mergeLegacyStorage(current, previous) {
  const patch = {}
  for (const key of STORAGE_KEYS) {
    if (!Object.hasOwn(previous, key)) continue
    if (key === KEY_MODE2_REMOVED && (Object.hasOwn(current, KEY_MODE2) || !Object.hasOwn(previous, KEY_MODE2))) continue

    if (!Object.hasOwn(current, key)) {
      patch[key] = previous[key]
    } else if (namesKeys.includes(key)) {
      const names = appendNames(current[key], previous[key])
      if (names !== current[key]) patch[key] = names
    } else if (historyKeys.includes(key)) {
      const id = ({ name, date }) => JSON.stringify([name, date])
      const known = new Set(current[key].map(id))
      const added = []
      for (const entry of previous[key]) {
        const identity = id(entry)
        if (known.has(identity)) continue
        known.add(identity)
        added.push(entry)
      }
      if (added.length) patch[key] = [...current[key], ...added].sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    }
  }
  return patch
}
