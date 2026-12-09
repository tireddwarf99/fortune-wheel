import { KEY_MODE2, KEY_MODE2_REMOVED, mergeLegacyStorage, normalizeStorage, parseLegacyStorage, STORAGE_KEYS } from './storageSchema.mjs'

const browserKey = 'fortune_state'
const listeners = new Set()
let snapshot = { data: null, status: 'loading', error: '' }
let loadPromise
let saveVersion = 0

function publish(next) {
  snapshot = next
  for (const listener of listeners) listener()
}

export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getSnapshot() {
  return snapshot
}

function loadLegacy() {
  const legacy = {}
  for (const key of STORAGE_KEYS) {
    const raw = localStorage.getItem(key)
    if (raw !== null) legacy[key] = JSON.parse(raw)
  }
  return normalizeStorage(legacy)
}

function describe(error) {
  return error instanceof Error ? error.message : String(error)
}

function getBridge() {
  if (typeof window === 'undefined') return null
  if (window.electronStorage) return window.electronStorage
  const tauri = window.__TAURI_INTERNALS__
  if (tauri?.invoke) {
    return {
      load: () => tauri.invoke('storage_load'),
      chooseLegacy: source => tauri.invoke('storage_choose_legacy', { source }),
      save: data => tauri.invoke('storage_save', { data }),
    }
  }
  return null
}

export function initStorage() {
  if (loadPromise) return loadPromise
  if (snapshot.status !== 'loading' || snapshot.data !== null || snapshot.error !== '') {
    publish({ data: null, status: 'loading', error: '' })
  }
  loadPromise = Promise.resolve().then(async () => {
    const bridge = getBridge()
    const loaded = bridge ? await bridge.load() : { data: JSON.parse(localStorage.getItem(browserKey)) }
    if (loaded.matches?.length) {
      publish({ data: null, status: 'chooseLegacy', matches: loaded.matches, error: '' })
      return
    }
    const data = loaded.data === null ? loadLegacy() : normalizeStorage(loaded.data)
    if (bridge && loaded.data === null) {
      if (Object.keys(data).length > 0) await bridge.save(data)
      else await bridge.save(data).catch(() => {})
    }
    publish({ data, status: loaded.migratedFrom ? 'migrated' : 'ready', error: '' })
  }).catch(error => {
    loadPromise = undefined
    publish({ data: null, status: 'loadError', error: describe(error) })
  })
  return loadPromise
}

export async function chooseLegacy(source) {
  if (snapshot.status !== 'chooseLegacy') return
  const { matches } = snapshot
  publish({ data: null, status: 'loading', error: '' })
  try {
    const bridge = getBridge()
    const result = await bridge.chooseLegacy(source)
    publish({ data: normalizeStorage(result.data), status: result.migratedFrom ? 'migrated' : 'ready', error: '' })
  } catch (error) {
    publish({ data: null, status: 'chooseLegacy', matches, error: describe(error) })
  }
}

export async function importLegacyFile(contents) {
  if (snapshot.data === null) return 'unavailable'
  let previous
  try {
    previous = parseLegacyStorage(contents)
  } catch {
    return 'invalid'
  }
  const patch = mergeLegacyStorage(snapshot.data, previous)
  if (patch[KEY_MODE2] && snapshot.data[KEY_MODE2_REMOVED]?.length) return 'roundInProgress'
  if (Object.keys(patch).length === 0) return 'noChanges'
  return await saveItems(patch) ? 'imported' : 'unsaved'
}

export async function saveItems(patch) {
  if (snapshot.data === null) return false
  let data
  try {
    data = normalizeStorage({ ...snapshot.data, ...patch })
  } catch (error) {
    publish({ ...snapshot, status: 'saveError', error: describe(error) })
    return false
  }
  const version = ++saveVersion
  publish({ data, status: 'saving', error: '' })
  try {
    const bridge = getBridge()
    if (bridge) await bridge.save(data)
    else localStorage.setItem(browserKey, JSON.stringify(data))
    if (version === saveVersion) publish({ data, status: 'saved', error: '' })
    return true
  } catch (error) {
    if (version === saveVersion) publish({ data, status: 'saveError', error: describe(error) })
    return false
  }
}
