import assert from 'node:assert/strict'
import test from 'node:test'
import { eliminate } from '../src/elimination.mjs'
import {
  appendNames, mergeLegacyStorage, normalizeStorage, parseLegacyStorage, KEY_MODE1, KEY_MODE1_WINNERS, KEY_MODE2, KEY_MODE2_REMOVED, KEY_MODE2_WINNERS,
  KEY_MODE1_SPINSEC, KEY_MODE2_BACKLOG, KEY_MODE2_SPINSEC, KEY_MODE2_TIMER,
} from '../src/storageSchema.mjs'
import { chooseIndex, createSpin, spinAngle, normalizeAngle, TWO_PI } from '../src/wheelAnimation.js'

test('normalizes old lists and rejects invalid data instead of substituting defaults', () => {
  const names = ['A', 'B']
  assert.strictEqual(appendNames(names, [' A ', '']), names)
  assert.deepEqual(appendNames(names, [' C ', 'C', 'B']), ['A', 'B', 'C'])
  assert.deepEqual(normalizeStorage({ [KEY_MODE1]: ['A', ' A ', 'B'], [KEY_MODE2_TIMER]: '3' }), {
    [KEY_MODE1]: ['A', 'B'], [KEY_MODE2_TIMER]: 3,
  })
  assert.throws(() => normalizeStorage({ [KEY_MODE1]: null }), /Некорректное значение/)
  assert.throws(() => normalizeStorage({ [KEY_MODE2_WINNERS]: [{ name: 'A', date: 'invalid' }] }))
})

test('preserves custom spin and elimination times above the old 30-second limit', () => {
  const settings = { [KEY_MODE1_SPINSEC]: '90', [KEY_MODE2_SPINSEC]: 2147484, [KEY_MODE2_TIMER]: 120 }
  assert.deepEqual(normalizeStorage(settings), { ...settings, [KEY_MODE1_SPINSEC]: 90 })
  assert.throws(() => normalizeStorage({ [KEY_MODE2_TIMER]: Number.MAX_SAFE_INTEGER + 1 }), /Некорректное значение/)
})

test('trims winner history names, drops orphan removed list, and preserves clean array references', () => {
  const cleanNames = ['A', 'B']
  const cleanHistory = [{ name: 'A', date: '2026-12-09T12:00:00.000Z' }]
  const clean = normalizeStorage({ [KEY_MODE1]: cleanNames, [KEY_MODE1_WINNERS]: cleanHistory })
  assert.strictEqual(clean[KEY_MODE1], cleanNames)
  assert.strictEqual(clean[KEY_MODE1_WINNERS], cleanHistory)

  const dirty = normalizeStorage({
    [KEY_MODE1_WINNERS]: [{ name: ' Alice ', date: '2026-12-09T12:00:00.000Z', extra: 1 }],
    [KEY_MODE2_REMOVED]: ['Orphan'],
  })
  assert.deepEqual(dirty, { [KEY_MODE1_WINNERS]: [{ name: 'Alice', date: '2026-12-09T12:00:00.000Z' }] })
})

test('combines legacy lists and history without replacing current settings or duplicating records', () => {
  const result = { name: 'X', date: '2026-12-08T12:00:00Z' }
  const extra = { name: 'Y', date: '2026-12-09T12:00:00Z' }
  const current = { [KEY_MODE1]: ['A'], [KEY_MODE2]: ['X'], [KEY_MODE2_TIMER]: 5, [KEY_MODE2_WINNERS]: [result] }
  const previous = {
    [KEY_MODE1]: ['A', 'B'], [KEY_MODE2]: ['X', 'Y'], [KEY_MODE2_REMOVED]: ['Y'],
    [KEY_MODE2_TIMER]: 3, [KEY_MODE2_WINNERS]: [result, extra], [KEY_MODE2_BACKLOG]: ['Z'],
  }
  const patch = mergeLegacyStorage(current, previous)
  assert.deepEqual(patch, {
    [KEY_MODE1]: ['A', 'B'], [KEY_MODE2]: ['X', 'Y'], [KEY_MODE2_WINNERS]: [extra, result], [KEY_MODE2_BACKLOG]: ['Z'],
  })
  assert.deepEqual(mergeLegacyStorage({ ...current, ...patch }, previous), {})
  assert.deepEqual(mergeLegacyStorage({}, previous), previous)
  assert.throws(() => parseLegacyStorage('{"another_app":true}'), /нет сохранений/)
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

test('rejects excess random values and lands in the selected sector', () => {
  const values = [0xffffffff, 5]
  const random = { getRandomValues(buffer) { buffer[0] = values.shift() } }
  assert.equal(chooseIndex(3, random), 2)
  assert.equal(values.length, 0)
  for (let count = 2; count <= 100; count++) {
    for (let index = 0; index < count; index++) {
      for (const seconds of [1, 7, 90]) {
        const spin = createSpin(123.45, count, index, seconds, () => index % 2 ? 0.99 : 0.01)
        assert.equal(Math.floor(normalizeAngle(-spinAngle(spin, seconds)) / (TWO_PI / count)), index)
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
    const angle = time => spinAngle(spin, time)
    const velocity = time => (angle(time + dt) - angle(time - dt)) / (2 * dt)
    const cruiseEnd = seconds - spin.brake
    let previous = spin.start
    for (let i = 1; i <= 1000; i++) {
      const next = angle(seconds * i / 1000)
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

test('reports a failed save, retries the latest data, and ignores stale results', async () => {
  const store = await import('../src/storage.js')
  const pending = []
  const bridge = {
    load: async () => ({ data: { [KEY_MODE1]: ['A'] } }),
    save: data => new Promise((resolve, reject) => pending.push({ data, resolve, reject })),
  }
  globalThis.window = { electronStorage: bridge }
  try {
    await store.initStorage()
    const first = store.saveItems({ [KEY_MODE1]: ['A', 'B'] })
    const latest = store.saveItems({ [KEY_MODE2_BACKLOG]: ['C'] })
    pending[0].reject(new Error('disk failure'))
    await first
    assert.equal(store.getSnapshot().status, 'saving')
    pending[1].reject(new Error('disk failure'))
    await latest
    assert.equal(store.getSnapshot().status, 'saveError')
    assert.equal(store.getSnapshot().error, 'disk failure')
    const retry = store.saveItems({})
    const expected = { [KEY_MODE1]: ['A', 'B'], [KEY_MODE2_BACKLOG]: ['C'] }
    assert.deepEqual(pending[2].data, expected)
    pending[2].resolve()
    await retry
    assert.deepEqual(store.getSnapshot(), { data: expected, status: 'saved', error: '' })

    const invalid = await store.saveItems({ [KEY_MODE1]: null })
    assert.equal(invalid, false)
    assert.equal(store.getSnapshot().status, 'saveError')
    assert.deepEqual(store.getSnapshot().data, expected)
    assert.equal(pending.length, 3)
  } finally {
    delete globalThis.window
  }
})
