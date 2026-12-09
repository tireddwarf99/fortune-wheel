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

const NAMES_KEYS = [KEY_MODE1, KEY_MODE2, KEY_MODE2_BACKLOG, KEY_MODE2_REMOVED]
const HISTORY_KEYS = [KEY_MODE1_WINNERS, KEY_MODE2_WINNERS]
const DURATION_KEYS = [KEY_MODE1_SPINSEC, KEY_MODE2_SPINSEC, KEY_MODE2_TIMER]
export const STORAGE_KEYS = [...NAMES_KEYS, ...HISTORY_KEYS, ...DURATION_KEYS]

// Matches RFC 3339, naive ISO datetime, and ISO calendar date — aligned with Rust storage.rs.
const ISO_DATE_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:[Zz]|([+-])(\d{2}):(\d{2}))?)?$/

export function appendNames(existing, candidates) {
  const names = new Set(existing)
  for (const value of candidates) {
    if (typeof value !== 'string') continue
    const name = value.trim()
    if (name) names.add(name)
  }
  return names.size === existing.length ? existing : [...names]
}

function isName(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function isValidDate(value) {
  if (typeof value !== 'string') return false
  const match = ISO_DATE_RE.exec(value)
  if (!match) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const check = new Date(0)
  check.setUTCFullYear(year, month - 1, day)
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return false
  }

  if (match[4] !== undefined) {
    const hour = Number(match[4])
    const minute = Number(match[5])
    const second = Number(match[6])
    if (hour > 23 || minute > 59 || second > 59) return false
  }

  if (match[7] !== undefined) {
    const offHour = Number(match[8])
    const offMinute = Number(match[9])
    if (offHour > 23 || offMinute > 59) return false
  }

  return Number.isFinite(Date.parse(value))
}

export function parseWholeSeconds(value) {
  const seconds = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : value
  return Number.isSafeInteger(seconds) && seconds >= 0 ? seconds : null
}

export function normalizeStorage(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Некорректный формат файла данных.')
  }

  const result = {}
  for (const key of STORAGE_KEYS) {
    if (!Object.hasOwn(data, key)) continue
    const value = data[key]

    if (DURATION_KEYS.includes(key)) {
      const duration = parseWholeSeconds(value)
      if (duration === null) {
        throw new Error(`Некорректное значение: ${key}`)
      }
      result[key] = Math.max(1, duration)
    } else if (NAMES_KEYS.includes(key) && Array.isArray(value) && value.every(isName)) {
      const normalized = appendNames([], value)
      const isClean =
        normalized.length === value.length &&
        normalized.every((item, index) => item === value[index])
      result[key] = isClean ? value : normalized
    } else if (
      HISTORY_KEYS.includes(key) &&
      Array.isArray(value) &&
      value.every(
        (entry) =>
          entry &&
          typeof entry === 'object' &&
          !Array.isArray(entry) &&
          isName(entry.name) &&
          isValidDate(entry.date),
      )
    ) {
      const isClean = value.every(
        (entry) => entry.name === entry.name.trim() && Object.keys(entry).length === 2,
      )
      result[key] = isClean ? value : value.map(({ name, date }) => ({ name: name.trim(), date }))
    } else {
      throw new Error(`Некорректное значение: ${key}`)
    }
  }

  if (result[KEY_MODE2_REMOVED]) {
    if (Object.hasOwn(result, KEY_MODE2)) {
      const items = new Set(result[KEY_MODE2])
      const filtered = result[KEY_MODE2_REMOVED].filter((name) => items.has(name))
      if (filtered.length !== result[KEY_MODE2_REMOVED].length) {
        result[KEY_MODE2_REMOVED] = filtered
      }
    } else {
      delete result[KEY_MODE2_REMOVED]
    }
  }

  return result
}

export function parseLegacyStorage(contents) {
  const data = normalizeStorage(JSON.parse(contents.replace(/^\uFEFF/, '')))
  if (!STORAGE_KEYS.some((key) => Object.hasOwn(data, key))) {
    throw new Error('В файле нет сохранений Колеса Фортуны.')
  }
  return data
}

export function mergeLegacyStorage(current, previous) {
  const patch = {}
  for (const key of STORAGE_KEYS) {
    if (!Object.hasOwn(previous, key)) continue
    if (
      key === KEY_MODE2_REMOVED &&
      (Object.hasOwn(current, KEY_MODE2) || !Object.hasOwn(previous, KEY_MODE2))
    ) {
      continue
    }

    if (!Object.hasOwn(current, key)) {
      patch[key] = previous[key]
    } else if (NAMES_KEYS.includes(key)) {
      const names = appendNames(current[key], previous[key])
      if (names !== current[key]) patch[key] = names
    } else if (HISTORY_KEYS.includes(key)) {
      const toId = ({ name, date }) => JSON.stringify([name, date])
      const known = new Set(current[key].map(toId))
      const added = []
      for (const entry of previous[key]) {
        const identity = toId(entry)
        if (known.has(identity)) continue
        known.add(identity)
        added.push(entry)
      }
      if (added.length) {
        patch[key] = [...current[key], ...added].sort(
          (a, b) => Date.parse(b.date) - Date.parse(a.date),
        )
      }
    }
  }
  return patch
}
