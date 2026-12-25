import assert from 'node:assert/strict'
import test from 'node:test'
import { eliminate, shouldContinueAutoSpin } from '../src/elimination.js'
import {
  detectSystemLocale,
  getDefaultItems,
  getLocale,
  getMessageKeys,
  normalizeLocale,
  setLocale,
  t,
} from '../src/i18n.js'
import {
  KEY_MODE1,
  KEY_MODE1_SPINSEC,
  KEY_MODE1_WINNERS,
  KEY_MODE2,
  KEY_MODE2_BACKLOG,
  KEY_MODE2_REMOVED,
  KEY_MODE2_SPINSEC,
  KEY_MODE2_TIMER,
  KEY_MODE2_WINNERS,
  appendNames,
  mergeLegacyStorage,
  normalizeStorage,
  parseLegacyStorage,
} from '../src/storageSchema.js'
import {
  TWO_PI,
  chooseIndex,
  createSpin,
  normalizeAngle,
  spinAngle,
} from '../src/wheelAnimation.js'

test('normalizes old lists and rejects invalid data instead of substituting defaults', () => {
  const names = ['A', 'B']
  assert.strictEqual(appendNames(names, [' A ', '']), names)
  assert.deepEqual(appendNames(names, [' C ', 'C', 'B']), ['A', 'B', 'C'])
  assert.deepEqual(normalizeStorage({ [KEY_MODE1]: ['A', ' A ', 'B'], [KEY_MODE2_TIMER]: '3' }), {
    [KEY_MODE1]: ['A', 'B'],
    [KEY_MODE2_TIMER]: 3,
  })
  assert.throws(() => normalizeStorage({ [KEY_MODE1]: null }), /Invalid value/)
  assert.throws(() => normalizeStorage({ [KEY_MODE2_TIMER]: -5 }), /Invalid value/)
  assert.throws(() => normalizeStorage({ [KEY_MODE2_WINNERS]: [{ name: 'A', date: 'invalid' }] }))
  assert.throws(() =>
    normalizeStorage({ [KEY_MODE2_WINNERS]: [{ name: 'A', date: 'Dec 9, 2026' }] }),
  )
})

test('validates calendar dates, times, and offsets strictly in parity with Rust storage', () => {
  const validDates = [
    '2024-02-29',
    '2026-12-09',
    '2026-12-09t12:00:00z',
    '2026-12-09T12:00:00.123456+03:00',
    '2026-12-09T23:59:59',
    '2026-12-09t00:00:00',
  ]
  for (const date of validDates) {
    assert.deepEqual(normalizeStorage({ [KEY_MODE1_WINNERS]: [{ name: 'A', date }] }), {
      [KEY_MODE1_WINNERS]: [{ name: 'A', date }],
    })
  }

  const invalidDates = [
    '2026-02-30',
    '2026-02-29',
    '2026-04-31',
    '2026-13-01',
    '2026-12-09 12:00:00Z',
    '2026-12-09T24:00:00Z',
    '2026-12-09T12:00:60Z',
    '2026-12-09T12:00:00+24:00',
    '2026-12-09T12:00:00.',
  ]
  for (const date of invalidDates) {
    assert.throws(
      () => normalizeStorage({ [KEY_MODE1_WINNERS]: [{ name: 'A', date }] }),
      /Invalid value/,
      `expected date to be rejected: ${date}`,
    )
  }
})

test('preserves custom spin and elimination times above the old 30-second limit', () => {
  const settings = {
    [KEY_MODE1_SPINSEC]: '90',
    [KEY_MODE2_SPINSEC]: 2147484,
    [KEY_MODE2_TIMER]: 120,
  }
  assert.deepEqual(normalizeStorage(settings), { ...settings, [KEY_MODE1_SPINSEC]: 90 })
  assert.throws(
    () => normalizeStorage({ [KEY_MODE2_TIMER]: Number.MAX_SAFE_INTEGER + 1 }),
    /Invalid value/,
  )
})

test('trims winner history names, drops orphan removed list and unknown keys, and preserves clean array references', () => {
  const cleanNames = ['A', 'B']
  const cleanHistory = [{ name: 'A', date: '2026-12-09T12:00:00.000Z' }]
  const clean = normalizeStorage({ [KEY_MODE1]: cleanNames, [KEY_MODE1_WINNERS]: cleanHistory })
  assert.strictEqual(clean[KEY_MODE1], cleanNames)
  assert.strictEqual(clean[KEY_MODE1_WINNERS], cleanHistory)

  const dirty = normalizeStorage({
    [KEY_MODE1_WINNERS]: [{ name: ' Alice ', date: '2026-12-09T12:00:00.000Z', extra: 1 }],
    [KEY_MODE2_REMOVED]: ['Orphan'],
    unknown_field: 'ignored',
  })
  assert.deepEqual(dirty, {
    [KEY_MODE1_WINNERS]: [{ name: 'Alice', date: '2026-12-09T12:00:00.000Z' }],
  })
})

test('combines legacy lists and history without replacing current settings or duplicating records', () => {
  const result = { name: 'X', date: '2026-12-08T12:00:00Z' }
  const extra = { name: 'Y', date: '2026-12-09T12:00:00Z' }
  const current = {
    [KEY_MODE1]: ['A'],
    [KEY_MODE2]: ['X'],
    [KEY_MODE2_TIMER]: 5,
    [KEY_MODE2_WINNERS]: [result],
  }
  const previous = {
    [KEY_MODE1]: ['A', 'B'],
    [KEY_MODE2]: ['X', 'Y'],
    [KEY_MODE2_REMOVED]: ['Y'],
    [KEY_MODE2_TIMER]: 3,
    [KEY_MODE2_WINNERS]: [result, extra],
    [KEY_MODE2_BACKLOG]: ['Z'],
  }
  const patch = mergeLegacyStorage(current, previous)
  assert.deepEqual(patch, {
    [KEY_MODE1]: ['A', 'B'],
    [KEY_MODE2]: ['X', 'Y'],
    [KEY_MODE2_WINNERS]: [extra, result],
    [KEY_MODE2_BACKLOG]: ['Z'],
  })
  assert.deepEqual(mergeLegacyStorage({ ...current, ...patch }, previous), {})
  assert.deepEqual(mergeLegacyStorage({}, previous), previous)
  assert.throws(() => parseLegacyStorage('{"another_app":true}'), /Fortune Wheel saves/)
})

test('commits the last elimination and its winner together', () => {
  const date = '2026-12-09T12:00:00.000Z'
  const first = eliminate(['A', 'B', 'C'], [], [], 'B', date)
  assert.deepEqual(first, { champion: null, patch: { [KEY_MODE2_REMOVED]: ['B'] } })
  const last = eliminate(['A', 'C'], first.patch[KEY_MODE2_REMOVED], [], 'A', date)
  assert.deepEqual(last, {
    champion: 'C',
    patch: { [KEY_MODE2_REMOVED]: ['B', 'A'], [KEY_MODE2_WINNERS]: [{ name: 'C', date }] },
  })
})

test('continues survival auto-spin only while active and at least two items remain without a champion', () => {
  assert.equal(shouldContinueAutoSpin(true, 4, null), true)
  assert.equal(shouldContinueAutoSpin(true, 2, null), true)
  assert.equal(shouldContinueAutoSpin(true, 1, null), false)
  assert.equal(shouldContinueAutoSpin(true, 1, 'C'), false)
  assert.equal(shouldContinueAutoSpin(true, 2, 'C'), false)
  assert.equal(shouldContinueAutoSpin(false, 4, null), false)
})

test('rejects excess random values and lands in the selected sector', () => {
  const values = [0xffffffff, 5]
  const random = {
    getRandomValues(buffer) {
      buffer[0] = values.shift()
    },
  }
  assert.equal(chooseIndex(3, random), 2)
  assert.equal(values.length, 0)
  for (let count = 2; count <= 100; count++) {
    for (let index = 0; index < count; index++) {
      for (const seconds of [1, 7, 90]) {
        const spin = createSpin(123.45, count, index, seconds, () => (index % 2 ? 0.99 : 0.01))
        assert.equal(
          Math.floor(normalizeAngle(-spinAngle(spin, seconds)) / (TWO_PI / count)),
          index,
        )
        assert.equal(Math.floor(normalizeAngle(-spin.target) / (TWO_PI / count)), index)
      }
    }
  }
  const long = createSpin(0, 137, 136, Number.MAX_SAFE_INTEGER)
  assert.equal(Math.floor(normalizeAngle(-long.target) / (TWO_PI / 137)), 136)
})

test('accelerates smoothly, cruises at a steady speed and brakes across durations', () => {
  const dt = 0.001
  for (const seconds of [1, 7, 90]) {
    const spin = createSpin(0, 12, 3, seconds, () => 0.5)
    const angle = (time) => spinAngle(spin, time)
    const velocity = (time) => (angle(time + dt) - angle(time - dt)) / (2 * dt)
    const cruiseEnd = seconds - spin.brake
    let previous = spin.start
    for (let i = 1; i <= 1000; i++) {
      const next = angle((seconds * i) / 1000)
      assert(next >= previous)
      previous = next
    }
    assert(Math.abs(velocity(0)) < 0.001)
    assert(Math.abs(velocity(seconds)) < 0.001)
    assert(Math.abs(velocity((spin.ramp + cruiseEnd) / 2) - spin.speed) < 0.0001)
    for (const join of [spin.ramp, cruiseEnd]) {
      assert(Math.abs(velocity(join) - spin.speed) < 0.001)
      assert(Math.abs(angle(join + dt) + angle(join - dt) - 2 * angle(join)) < 0.00001)
    }
    if (seconds === 1) assert(spin.speed / TWO_PI < 4)
    if (seconds === 90) assert((spin.end - angle(72)) / TWO_PI > 30)
  }
})

test('serializes saves in order, reports failures, retries latest data, and ignores stale results', async () => {
  const { createStorage } = await import('../src/storage.js')

  const pending = []
  const store = createStorage({
    load: async () => ({ data: { [KEY_MODE1]: ['A'] } }),
    save: (data) => new Promise((resolve, reject) => pending.push({ data, resolve, reject })),
  })

  await store.initStorage()

  const first = store.saveItems({ [KEY_MODE1]: ['A', 'B'] })
  await Promise.resolve()
  assert.equal(pending.length, 1)

  // Queue a second save while the first write is still in flight.
  const latest = store.saveItems({ [KEY_MODE2_BACKLOG]: ['C'] })
  await Promise.resolve()

  // Second save must wait for the first save to settle so writes cannot finish out of order.
  assert.equal(pending.length, 1)
  pending[0].reject(new Error('disk failure'))
  await first
  assert.equal(store.getSnapshot().status, 'saving')

  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(pending.length, 2)
  pending[1].reject(new Error('disk failure'))
  await latest
  assert.equal(store.getSnapshot().status, 'saveError')
  assert.equal(store.getSnapshot().error, 'disk failure')

  const retry = store.saveItems({})
  await Promise.resolve()
  const expected = { [KEY_MODE1]: ['A', 'B'], [KEY_MODE2_BACKLOG]: ['C'] }
  assert.deepEqual(pending[2].data, expected)
  pending[2].resolve()
  await retry
  assert.deepEqual(store.getSnapshot(), { data: expected, status: 'saved', error: '' })

  // Invalid save while a valid write is in flight must not let the earlier write clear saveError.
  const inFlight = store.saveItems({ [KEY_MODE1_SPINSEC]: 12 })
  await Promise.resolve()
  assert.equal(pending.length, 4)

  const invalid = await store.saveItems({ [KEY_MODE1]: null })
  assert.equal(invalid, false)
  assert.equal(store.getSnapshot().status, 'saveError')
  assert.equal(pending.length, 4)

  pending[3].resolve()
  await inFlight
  assert.equal(store.getSnapshot().status, 'saveError')
})

test('does not write an empty profile on fresh start and keeps valid legacy localStorage keys when others are corrupt', async () => {
  const { createStorage } = await import('../src/storage.js')

  const savedCalls = []
  const storeEmpty = createStorage({
    load: async () => ({ data: null, matches: [] }),
    save: async (data, options) => {
      savedCalls.push({ data, options })
    },
  })

  globalThis.window = {
    localStorage: {
      getItem(key) {
        return key === KEY_MODE1 ? '{corrupt json' : null
      },
    },
  }

  try {
    await storeEmpty.initStorage()
    assert.equal(savedCalls.length, 0)
    assert.deepEqual(storeEmpty.getSnapshot(), { data: {}, status: 'ready', error: '' })

    // Valid keys must survive even when another legacy key has invalid schema or malformed JSON.
    const rawKeys = {
      [KEY_MODE1]: JSON.stringify(['Alice', 'Bob']),
      [KEY_MODE1_SPINSEC]: JSON.stringify(-5),
      [KEY_MODE2]: JSON.stringify(['X', 'Y']),
      [KEY_MODE2_REMOVED]: JSON.stringify(['X', 'Orphan']),
      [KEY_MODE2_WINNERS]: '{broken',
    }
    globalThis.window = {
      localStorage: {
        getItem(key) {
          return Object.hasOwn(rawKeys, key) ? rawKeys[key] : null
        },
      },
    }

    const storePartial = createStorage({
      load: async () => ({ data: null, matches: [] }),
      save: async (data, options) => {
        savedCalls.push({ data, options })
      },
    })
    await storePartial.initStorage()
    assert.equal(savedCalls.length, 1)
    assert.deepEqual(savedCalls[0], {
      data: {
        [KEY_MODE1]: ['Alice', 'Bob'],
        [KEY_MODE2]: ['X', 'Y'],
        [KEY_MODE2_REMOVED]: ['X'],
      },
      options: { migration: true },
    })
    assert.deepEqual(storePartial.getSnapshot(), {
      data: {
        [KEY_MODE1]: ['Alice', 'Bob'],
        [KEY_MODE2]: ['X', 'Y'],
        [KEY_MODE2_REMOVED]: ['X'],
      },
      status: 'ready',
      error: '',
    })
  } finally {
    delete globalThis.window
  }
})

test('propagates failure to all coalesced saves including importLegacyFile', async () => {
  const { createStorage } = await import('../src/storage.js')

  const pending = []
  const store = createStorage({
    load: async () => ({ data: { [KEY_MODE1]: ['A'] } }),
    save: (data) => new Promise((resolve, reject) => pending.push({ data, resolve, reject })),
  })

  await store.initStorage()

  // First write starts immediately.
  const first = store.saveItems({ [KEY_MODE1]: ['A', 'B'] })
  await Promise.resolve()
  assert.equal(pending.length, 1)

  // Queue an import and another save while the first write is still in flight so they coalesce.
  const importPromise = store.importLegacyFile(JSON.stringify({ [KEY_MODE2_BACKLOG]: ['Old'] }))
  const third = store.saveItems({ [KEY_MODE1_SPINSEC]: 15 })
  await Promise.resolve()
  assert.equal(pending.length, 1)

  // First write succeeds; coalesced batch (import + third) starts as a single write.
  pending[0].resolve()
  assert.equal(await first, true)
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(pending.length, 2)
  assert.deepEqual(pending[1].data, {
    [KEY_MODE1]: ['A', 'B'],
    [KEY_MODE2_BACKLOG]: ['Old'],
    [KEY_MODE1_SPINSEC]: 15,
  })

  // Coalesced write fails -> BOTH callers must observe failure, never a false positive.
  pending[1].reject(new Error('disk full'))
  assert.equal(await third, false)
  assert.equal(await importPromise, 'unsaved')
  assert.equal(store.getSnapshot().status, 'saveError')
  assert.equal(store.getSnapshot().error, 'disk full')
})

test('fails honestly in browser mode when localStorage is unavailable', async () => {
  const { createStorage } = await import('../src/storage.js')

  globalThis.window = {
    get localStorage() {
      throw new Error('SecurityError: storage disabled')
    },
  }

  try {
    const store = createStorage(null)
    await store.initStorage()
    assert.deepEqual(store.getSnapshot(), { data: {}, status: 'ready', error: '' })

    const ok = await store.saveItems({ [KEY_MODE1]: ['A'] })
    assert.equal(ok, false)
    assert.equal(store.getSnapshot().status, 'saveError')
    assert.match(store.getSnapshot().error, /unavailable/)

    const imported = await store.importLegacyFile(JSON.stringify({ [KEY_MODE2]: ['X'] }))
    assert.equal(imported, 'unsaved')
  } finally {
    delete globalThis.window
  }
})

test('flushes registered before-close handlers and awaits coalesced nextBatch writes', async () => {
  const { createStorage } = await import('../src/storage.js')

  const pending = []
  const store = createStorage({
    load: async () => ({ data: { [KEY_MODE1]: ['A'] } }),
    save: (data) => new Promise((resolve, reject) => pending.push({ data, resolve, reject })),
  })
  await store.initStorage()

  let sliderDraft = 42
  const unregister = store.registerBeforeCloseFlush(() => {
    if (sliderDraft !== null) {
      const value = sliderDraft
      sliderDraft = null
      store.saveItems({ [KEY_MODE1_SPINSEC]: value })
    }
  })

  // Start write #1, then trigger close flush which queues sliderDraft into nextBatch.
  const first = store.saveItems({ [KEY_MODE1]: ['A', 'B'] })
  await Promise.resolve()
  assert.equal(pending.length, 1)

  let flushDone = false
  const flushPromise = store.flushPendingSaves().then(() => {
    flushDone = true
  })

  // Completing only write #1 must NOT resolve flushPendingSaves while nextBatch is pending.
  pending[0].resolve()
  await first
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(flushDone, false)
  assert.equal(pending.length, 2)
  assert.deepEqual(pending[1].data, { [KEY_MODE1]: ['A', 'B'], [KEY_MODE1_SPINSEC]: 42 })

  pending[1].resolve()
  await flushPromise
  assert.equal(flushDone, true)
  assert.equal(store.hasPendingSaves(), false)

  unregister()
  assert.equal(store.flushBeforeCloseSync(), false)
})

test('handles initStorage retry, chooseLegacy failure/re-entrancy, updateItems, and importLegacyFile edge branches', async () => {
  const { createStorage } = await import('../src/storage.js')

  let loadAttempt = 0
  let resolveChoose
  let chooseCalls = 0
  const store = createStorage({
    load: async () => {
      loadAttempt += 1
      if (loadAttempt === 1) throw new Error('temporary read error')
      return { data: null, matches: ['C:\\old1\\fortune-data.json', 'C:\\old2\\fortune-data.json'] }
    },
    chooseLegacy: async (source) => {
      chooseCalls += 1
      if (chooseCalls === 1) throw new Error('file missing')
      return new Promise((resolve) => {
        resolveChoose = () =>
          resolve({
            data: { [KEY_MODE2]: ['A', 'B'], [KEY_MODE2_REMOVED]: ['A'] },
            migratedFrom: source,
          })
      })
    },
    save: async () => {},
  })

  // Before data loads, importLegacyFile and updateItems reject cleanly.
  assert.equal(await store.importLegacyFile('{}'), 'unavailable')
  assert.equal(await store.updateItems(() => ({ [KEY_MODE1]: ['X'] })), false)

  // First load fails, retry succeeds into chooseLegacy.
  await store.initStorage()
  assert.equal(store.getSnapshot().status, 'loadError')
  await store.initStorage()
  assert.equal(store.getSnapshot().status, 'chooseLegacy')
  assert.equal(store.getSnapshot().matches.length, 2)

  // Failed chooseLegacy preserves matches and surfaces error.
  await store.chooseLegacy('C:\\old1\\fortune-data.json')
  assert.equal(store.getSnapshot().status, 'chooseLegacy')
  assert.equal(store.getSnapshot().matches.length, 2)
  assert.equal(store.getSnapshot().error, 'file missing')

  // Concurrent chooseLegacy call while first is in flight is ignored.
  const choosing = store.chooseLegacy('C:\\old2\\fortune-data.json')
  await store.chooseLegacy('C:\\old1\\fortune-data.json')
  assert.equal(chooseCalls, 2)
  resolveChoose()
  await choosing
  assert.equal(store.getSnapshot().status, 'migrated')

  // Edge branches of importLegacyFile and updateItems.
  assert.equal(await store.importLegacyFile('not json'), 'invalid')
  assert.equal(
    await store.importLegacyFile(JSON.stringify({ [KEY_MODE2]: ['A', 'B'] })),
    'noChanges',
  )
  assert.equal(
    await store.importLegacyFile(JSON.stringify({ [KEY_MODE2]: ['A', 'B', 'C'] })),
    'roundInProgress',
  )
  assert.equal(await store.updateItems(() => null), false)
  assert.equal(await store.updateItems(() => ({ [KEY_MODE1]: ['Winner'] })), true)
  assert.deepEqual(store.getSnapshot().data[KEY_MODE1], ['Winner'])
})

test('Preact applies boolean inert prop (regression for empty-string inert bug)', async () => {
  const { createElement, render } = await import('preact/compat')
  const attrs = {}
  let inertVal = false
  const makeNode = (tag) => ({
    tag,
    nodeType: 1,
    namespaceURI: 'http://www.w3.org/1999/xhtml',
    childNodes: [],
    attributes: [],
    get inert() {
      return inertVal
    },
    set inert(value) {
      inertVal = Boolean(value)
      if (inertVal) attrs.inert = ''
      else delete attrs.inert
    },
    setAttribute(k, v) {
      attrs[k] = v
    },
    removeAttribute(k) {
      delete attrs[k]
    },
    appendChild(child) {
      this.childNodes.push(child)
    },
    insertBefore(child) {
      this.childNodes.push(child)
    },
    removeChild() {},
  })

  const prevDocument = globalThis.document
  const div = makeNode('div')
  const root = makeNode('root')
  globalThis.document = {
    createElementNS: () => div,
    createTextNode: (data) => ({ nodeType: 3, data }),
  }

  try {
    // Boolean true must enable inert; false must disable it.
    render(createElement('div', { inert: true }), root)
    assert.equal(div.inert, true)
    assert.equal(attrs.inert, '')

    render(createElement('div', { inert: false }), root)
    assert.equal(div.inert, false)
    assert.equal(Object.hasOwn(attrs, 'inert'), false)

    // Verify App.jsx passes boolean expression rather than empty string workaround.
    const fs = await import('node:fs')
    const appSource = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
    assert.match(appSource, /<div\s+inert=\{importing \|\| updating\}>/)
  } finally {
    if (prevDocument === undefined) delete globalThis.document
    else globalThis.document = prevDocument
  }
})

test('provides complete English and Ukrainian localization without Russian fallback', () => {
  const { en, uk } = getMessageKeys()
  assert.deepEqual([...en].sort(), [...uk].sort())

  assert.equal(normalizeLocale('uk-UA'), 'uk')
  assert.equal(normalizeLocale('en-GB'), 'en')
  assert.equal(normalizeLocale('ru-RU'), null)

  assert.equal(detectSystemLocale(['uk-UA', 'en-US']), 'uk')
  assert.equal(detectSystemLocale(['en-US', 'uk-UA']), 'en')
  assert.equal(detectSystemLocale(['ru-RU']), 'en')
  assert.equal(detectSystemLocale(['de-DE', 'uk']), 'uk')
  assert.equal(detectSystemLocale([]), 'en')

  const previous = getLocale()
  try {
    setLocale('en')
    assert.equal(getLocale(), 'en')
    assert.equal(t('appTitle'), 'Fortune Wheel')
    assert.deepEqual(getDefaultItems(), ['Item 1', 'Item 2', 'Item 3', 'Item 4', 'Item 5'])
    assert.throws(() => normalizeStorage({ [KEY_MODE1]: null }), /Invalid value/)

    setLocale('uk')
    assert.equal(getLocale(), 'uk')
    assert.equal(t('appTitle'), 'Колесо Фортуни')
    assert.deepEqual(getDefaultItems(), ['Пункт 1', 'Пункт 2', 'Пункт 3', 'Пункт 4', 'Пункт 5'])
    assert.throws(() => normalizeStorage({ [KEY_MODE1]: null }), /Некоректне значення/)
  } finally {
    setLocale(previous)
  }
})
