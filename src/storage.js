// ─── Ключи localStorage (старый формат) ──────────────────────────────────────
export const KEY_MODE1         = "fortune_mode1_items"
export const KEY_MODE1_WINNERS = "fortune_mode1_winners"
export const KEY_MODE1_SPINSEC = "fortune_mode1_spinsec"
export const KEY_MODE2         = "fortune_mode2_items"
export const KEY_MODE2_WINNERS = "fortune_mode2_winners"
export const KEY_MODE2_SPINSEC = "fortune_mode2_spinsec"
export const KEY_MODE2_BACKLOG = "fortune_mode2_backlog"

const ALL_KEYS = [
  KEY_MODE1, KEY_MODE1_WINNERS, KEY_MODE1_SPINSEC,
  KEY_MODE2, KEY_MODE2_WINNERS, KEY_MODE2_SPINSEC,
  KEY_MODE2_BACKLOG,
]

// ─── Определение среды ────────────────────────────────────────────────────────
// window.electronStorage появляется через preload.cjs только в Electron
const isElectron = typeof window !== 'undefined' && !!window.electronStorage

// ─── Внутренний кэш (только для Electron режима) ─────────────────────────────
// Хранит всё содержимое fortune-data.json в памяти, чтобы синхронные
// геттеры (loadItems) работали сразу после инициализации.
let _cache = null
let _initialized = false

// ─── Миграция из localStorage → файл ─────────────────────────────────────────
/**
 * Собирает все данные из localStorage и возвращает объект.
 * Возвращает null если данных нет вообще.
 */
function collectLocalStorage() {
  try {
    const result = {}
    let hasAny = false
    for (const key of ALL_KEYS) {
      const raw = localStorage.getItem(key)
      if (raw !== null) {
        try { result[key] = JSON.parse(raw) } catch { result[key] = raw }
        hasAny = true
      }
    }
    return hasAny ? result : null
  } catch {
    return null
  }
}

// ─── Инициализация хранилища ──────────────────────────────────────────────────
/**
 * Вызывается один раз при старте приложения (из App.jsx).
 * В Electron:
 *   1. Читает fortune-data.json
 *   2. Если файл пустой — ищет данные в localStorage и мигрирует их
 * В браузере (dev):
 *   Ничего не делает (работает обычный localStorage)
 */
export async function initStorage() {
  if (!isElectron) {
    _initialized = true
    return { migrated: false }
  }

  // Загрузить из файла
  const fileData = await window.electronStorage.load()
  const hasFileData = fileData && Object.keys(fileData).length > 0

  if (hasFileData) {
    // Данные уже в файле — просто используем их
    _cache = fileData
    _initialized = true
    return { migrated: false }
  }

  // Файл пустой — попробуем перенести из localStorage
  const lsData = collectLocalStorage()
  if (lsData) {
    // Миграция: записываем в файл
    await window.electronStorage.save(lsData)
    _cache = lsData
    _initialized = true
    console.log('[storage] Migrated data from localStorage to fortune-data.json')
    return { migrated: true, keys: Object.keys(lsData) }
  }

  // Нет данных нигде — стартуем с чистого листа
  _cache = {}
  _initialized = true
  return { migrated: false }
}

// ─── Синхронный геттер (для useState инициализаторов) ────────────────────────
/**
 * Читает значение по ключу.
 * В Electron: из _cache (заполняется при initStorage)
 * В браузере: из localStorage
 */
export function loadItems(key, fallback) {
  if (isElectron) {
    // Если кэш готов — берём из него
    if (_cache && key in _cache) return _cache[key]
    // Кэш ещё не готов (очень ранний вызов) — вернём fallback,
    // данные появятся после initStorage через setState в App.jsx
    return fallback
  }
  // Браузер / dev режим
  try {
    const raw = localStorage.getItem(key)
    if (raw !== null) return JSON.parse(raw)
  } catch {}
  return fallback
}

// ─── Запись значения ──────────────────────────────────────────────────────────
/**
 * Сохраняет значение по ключу.
 * В Electron: обновляет кэш и записывает весь объект в файл асинхронно.
 * В браузере: пишет в localStorage.
 */
export function saveItems(key, value) {
  if (isElectron) {
    _cache = { ...(_cache || {}), [key]: value }
    // fire-and-forget: не ждём промис, UI не блокируем
    window.electronStorage.save(_cache).catch(e =>
      console.error('[storage:save] error:', e)
    )
    return
  }
  // Браузер / dev режим
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}
