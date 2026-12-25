import { useEffect, useState, useSyncExternalStore } from 'react'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import Mode1 from './components/Mode1.jsx'
import Mode2 from './components/Mode2.jsx'
import { ChooseLegacy, ImportLegacy } from './components/StorageRecovery.jsx'
import UpdateNotifier from './components/UpdateNotifier.jsx'
import { LOCALES, getLocale } from './i18n.js'
import useI18n from './useI18n.js'
import {
  flushBeforeCloseSync,
  flushPendingSaves,
  getSnapshot,
  initStorage,
  saveItems,
  subscribe,
} from './storage.js'

const MODES = [
  { id: 1, labelKey: 'modeSingle' },
  { id: 2, labelKey: 'modeElimination' },
]

const STORAGE_MESSAGE_KEYS = {
  loading: 'storageLoading',
  saving: 'storageSaving',
  saved: 'storageSaved',
  migrated: 'storageMigrated',
}

function StorageStatus({ status, error }) {
  const { t } = useI18n()
  const loadError = status === 'loadError'
  if (!loadError && status !== 'saveError') {
    const key = STORAGE_MESSAGE_KEYS[status]
    return (
      <p className="storage-status" role="status">
        {key ? t(key) : ''}
      </p>
    )
  }

  return (
    <div className="storage-error">
      <p role="alert">{loadError ? t('storageLoadError') : t('storageSaveError')}</p>
      <button
        type="button"
        className="secondary-button"
        onClick={loadError ? () => initStorage() : () => saveItems({})}
      >
        {loadError ? t('storageRetryLoad') : t('storageRetrySave')}
      </button>
      {error && (
        <details>
          <summary>{t('storageDetails')}</summary>
          <p>{error}</p>
        </details>
      )}
    </div>
  )
}

export default function App() {
  const { locale, setLocale, t } = useI18n()
  const [mode, setMode] = useState(1)
  const [mode2Mounted, setMode2Mounted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [importing, setImporting] = useState(false)
  const [updating, setUpdating] = useState(false)
  const { data, status, error, matches } = useSyncExternalStore(subscribe, getSnapshot)

  useEffect(() => {
    document.documentElement.lang = locale
    document.title = t('appTitle')
    if (isTauri()) {
      invoke('set_locale', { locale }).catch(() => {})
    }
  }, [locale, t])

  useEffect(() => {
    if (isTauri()) {
      invoke('set_locale', { locale: getLocale() })
        .catch(() => {})
        .finally(() => initStorage())
    } else {
      initStorage()
    }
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
        <h1>{t('appTitle')}</h1>
        <div className="header-controls">
          <nav aria-label={t('modeNavLabel')} className="mode-switch">
            {MODES.map(({ id, labelKey }) => (
              <button
                key={id}
                type="button"
                disabled={locked || !data}
                aria-pressed={mode === id}
                onClick={() => selectMode(id)}
              >
                {t(labelKey)}
              </button>
            ))}
          </nav>
          <div className="locale-switch" role="group" aria-label={t('languageLabel')}>
            {LOCALES.map(({ id, label, name }) => (
              <button
                key={id}
                type="button"
                aria-pressed={locale === id}
                aria-label={name}
                lang={id}
                onClick={() => setLocale(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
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
