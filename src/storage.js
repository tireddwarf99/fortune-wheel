import { invoke, isTauri } from '@tauri-apps/api/core'
import { t } from './i18n.js'
import {
  KEY_MODE2,
  KEY_MODE2_REMOVED,
  STORAGE_KEYS,
  mergeLegacyStorage,
  normalizeStorage,
  parseLegacyStorage,
} from './storageSchema.js'

const BROWSER_KEY = 'fortune_state'

function getBrowserStorage() {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage ?? null
  } catch {
    return null
  }
}

function loadLegacyBrowserStorage() {
  const storage = getBrowserStorage()
  if (!storage) return {}
  const result = {}
  let rawRemoved
  let hasRemoved = false

  for (const key of STORAGE_KEYS) {
    const raw = storage.getItem(key)
    if (raw === null) continue
    try {
      const parsed = JSON.parse(raw)
      if (key === KEY_MODE2_REMOVED) {
        rawRemoved = parsed
        hasRemoved = true
      } else {
        Object.assign(result, normalizeStorage({ [key]: parsed }))
      }
    } catch {
      // Skip malformed legacy browser key without discarding other valid keys.
    }
  }

  if (hasRemoved && Object.hasOwn(result, KEY_MODE2)) {
    try {
      Object.assign(
        result,
        normalizeStorage({
          [KEY_MODE2]: result[KEY_MODE2],
          [KEY_MODE2_REMOVED]: rawRemoved,
        }),
      )
    } catch {
      // Skip malformed legacy removed list while preserving mode 2 items.
    }
  }

  return result
}

function loadBrowserStorage() {
  const storage = getBrowserStorage()
  if (!storage) return null
  const raw = storage.getItem(BROWSER_KEY)
  if (raw === null) return null
  return JSON.parse(raw)
}

function describe(error) {
  return error instanceof Error ? error.message : String(error)
}

function createTauriBridge() {
  return {
    load: () => invoke('storage_load'),
    chooseLegacy: (source) => invoke('storage_choose_legacy', { source }),
    save: (data, options) =>
      invoke('storage_save', { data, migration: Boolean(options?.migration) }),
  }
}

export function createStorage(bridgeOverride) {
  const listeners = new Set()
  const beforeCloseFlushers = new Set()

  let snapshot = { data: null, status: 'loading', error: '' }
  let loadPromise
  let saveVersion = 0
  let saveQueue = Promise.resolve()
  let nextBatch = null
  let inFlightCount = 0

  function getBridge() {
    if (bridgeOverride !== undefined) return bridgeOverride
    return isTauri() ? createTauriBridge() : null
  }

  function publish(next) {
    snapshot = next
    for (const listener of listeners) {
      listener()
    }
  }

  function subscribe(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  function getSnapshot() {
    return snapshot
  }

  function registerBeforeCloseFlush(fn) {
    beforeCloseFlushers.add(fn)
    return () => beforeCloseFlushers.delete(fn)
  }

  function hasPendingSaves() {
    return inFlightCount > 0 || nextBatch !== null
  }

  function flushBeforeCloseSync() {
    for (const fn of beforeCloseFlushers) {
      fn()
    }
    return hasPendingSaves()
  }

  async function flushPendingSaves() {
    flushBeforeCloseSync()
    while (hasPendingSaves()) {
      await saveQueue
    }
  }

  function initStorage() {
    if (loadPromise) return loadPromise
    if (snapshot.status !== 'loading' || snapshot.data !== null || snapshot.error !== '') {
      publish({ data: null, status: 'loading', error: '' })
    }

    loadPromise = Promise.resolve()
      .then(async () => {
        const bridge = getBridge()
        const loaded = bridge ? await bridge.load() : { data: loadBrowserStorage() }
        if (loaded.matches?.length) {
          publish({ data: null, status: 'chooseLegacy', matches: loaded.matches, error: '' })
          return
        }
        const data =
          loaded.data === null ? loadLegacyBrowserStorage() : normalizeStorage(loaded.data)
        if (bridge && loaded.data === null && Object.keys(data).length > 0) {
          await bridge.save(data, { migration: true })
        }
        publish({ data, status: loaded.migratedFrom ? 'migrated' : 'ready', error: '' })
      })
      .catch((error) => {
        loadPromise = undefined
        publish({ data: null, status: 'loadError', error: describe(error) })
      })

    return loadPromise
  }

  async function chooseLegacy(source) {
    if (snapshot.status !== 'chooseLegacy') return
    const { matches } = snapshot
    publish({ data: null, status: 'loading', error: '' })
    try {
      const bridge = getBridge()
      if (!bridge) throw new Error(t('errStorageUnavailable'))
      const result = await bridge.chooseLegacy(source)
      publish({
        data: normalizeStorage(result.data),
        status: result.migratedFrom ? 'migrated' : 'ready',
        error: '',
      })
    } catch (error) {
      publish({ data: null, status: 'chooseLegacy', matches, error: describe(error) })
    }
  }

  async function importLegacyFile(contents) {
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
    return (await saveItems(patch)) ? 'imported' : 'unsaved'
  }

  function updateItems(updater) {
    if (snapshot.data === null) return Promise.resolve(false)
    const patch = updater(snapshot.data)
    if (!patch) return Promise.resolve(false)
    return saveItems(patch)
  }

  function saveItems(patch) {
    if (snapshot.data === null) return Promise.resolve(false)
    let data
    try {
      data = normalizeStorage({ ...snapshot.data, ...patch })
    } catch (error) {
      saveVersion += 1
      publish({ ...snapshot, status: 'saveError', error: describe(error) })
      return Promise.resolve(false)
    }

    const version = ++saveVersion
    publish({ data, status: 'saving', error: '' })

    // Coalesce snapshots that arrive while a previous write is still in flight;
    // every coalesced caller resolves with the actual outcome of the latest write.
    if (nextBatch) {
      nextBatch.data = data
      nextBatch.version = version
      return nextBatch.promise
    }

    const batch = { data, version, promise: null }
    nextBatch = batch

    const executeBatch = async () => {
      if (nextBatch === batch) nextBatch = null
      const { data: snapshotData, version: snapshotVersion } = batch
      inFlightCount += 1
      try {
        const bridge = getBridge()
        if (bridge) {
          await bridge.save(snapshotData)
        } else {
          const storage = getBrowserStorage()
          if (!storage) {
            throw new Error(t('errBrowserStorageUnavailable'))
          }
          storage.setItem(BROWSER_KEY, JSON.stringify(snapshotData))
        }
        if (snapshotVersion === saveVersion) {
          publish({ data: snapshotData, status: 'saved', error: '' })
        }
        return true
      } catch (error) {
        if (snapshotVersion === saveVersion) {
          publish({ data: snapshotData, status: 'saveError', error: describe(error) })
        }
        return false
      } finally {
        inFlightCount -= 1
      }
    }

    batch.promise = saveQueue.then(executeBatch)
    saveQueue = batch.promise
    return batch.promise
  }

  return {
    subscribe,
    getSnapshot,
    initStorage,
    chooseLegacy,
    importLegacyFile,
    updateItems,
    saveItems,
    registerBeforeCloseFlush,
    hasPendingSaves,
    flushBeforeCloseSync,
    flushPendingSaves,
  }
}

const defaultStorage = createStorage()

export const {
  subscribe,
  getSnapshot,
  initStorage,
  chooseLegacy,
  importLegacyFile,
  updateItems,
  saveItems,
  registerBeforeCloseFlush,
  flushBeforeCloseSync,
  flushPendingSaves,
} = defaultStorage
