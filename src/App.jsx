import { useEffect, useState, useSyncExternalStore } from 'react'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import Mode1 from './components/Mode1.jsx'
import Mode2 from './components/Mode2.jsx'
import { ChooseLegacy, ImportLegacy } from './components/StorageRecovery.jsx'
import UpdateNotifier from './components/UpdateNotifier.jsx'
import {
  flushBeforeCloseSync,
  flushPendingSaves,
  getSnapshot,
  initStorage,
  saveItems,
  subscribe,
} from './storage.js'

const MODES = [
  { id: 1, label: 'Один выбор' },
  { id: 2, label: 'На выбывание' },
]

const STORAGE_MESSAGES = {
  loading: 'Загрузка списков…',
  saving: 'Сохранение…',
  saved: 'Изменения сохранены',
  migrated: 'Старые сохранения перенесены.',
}

function StorageStatus({ status, error }) {
  const loadError = status === 'loadError'
  if (!loadError && status !== 'saveError') {
    return (
      <p className="storage-status" role="status">
        {STORAGE_MESSAGES[status] ?? ''}
      </p>
    )
  }

  return (
    <div className="storage-error">
      <p role="alert">
        {loadError
          ? 'Не удалось загрузить списки. Проверьте доступ к файлу сохранений или восстановите его из резервной копии.'
          : 'Изменения не сохранены. Проверьте доступ к папке сохранений и свободное место на диске.'}
      </p>
      <button
        type="button"
        className="secondary-button"
        onClick={loadError ? () => initStorage() : () => saveItems({})}
      >
        {loadError ? 'Повторить загрузку' : 'Повторить сохранение'}
      </button>
      {error && (
        <details>
          <summary>Технические подробности</summary>
          <p>{error}</p>
        </details>
      )}
    </div>
  )
}

export default function App() {
  const [mode, setMode] = useState(1)
  const [mode2Mounted, setMode2Mounted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [importing, setImporting] = useState(false)
  const [updating, setUpdating] = useState(false)
  const { data, status, error, matches } = useSyncExternalStore(subscribe, getSnapshot)

  useEffect(() => {
    initStorage()
  }, [])

  useEffect(() => {
    if (!isTauri()) return undefined
    let cancelled = false
    let unlisten = null

    listen('app:before-close', async (event) => {
      const reqId = Number(event.payload)
      if (!Number.isSafeInteger(reqId)) return
      const pending = flushBeforeCloseSync()
      try {
        if (pending) {
          await invoke('storage_ack_close', { reqId, pending: true }).catch(() => {})
          await flushPendingSaves()
        }
      } finally {
        await invoke('storage_ack_close', { reqId, pending: false }).catch(() => {})
      }
    })
      .then((stop) => {
        if (cancelled) {
          stop()
        } else {
          unlisten = stop
        }
      })
      .catch(() => {})

    return () => {
      cancelled = true
      unlisten?.()
    }
  }, [])

  function selectMode(id) {
    if (id === 2) setMode2Mounted(true)
    setMode(id)
  }

  const locked = busy || importing || updating

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>Колесо Фортуны</h1>
        <nav aria-label="Режим розыгрыша" className="mode-switch">
          {MODES.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              disabled={locked || !data}
              aria-pressed={mode === id}
              onClick={() => selectMode(id)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main>
        <div className="storage-toolbar">
          <StorageStatus status={status} error={error} />
          <div className="toolbar-actions">
            <UpdateNotifier disabled={busy || importing} onUpdatingChange={setUpdating} />
            {data && <ImportLegacy disabled={locked} onImportingChange={setImporting} />}
          </div>
        </div>
        {status === 'chooseLegacy' && <ChooseLegacy matches={matches} error={error} />}
        {data && (
          <div inert={importing || updating}>
            <div hidden={mode !== 1}>
              <Mode1 data={data} onBusyChange={setBusy} />
            </div>
            {mode2Mounted && (
              <div hidden={mode !== 2}>
                <Mode2 data={data} onBusyChange={setBusy} />
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
