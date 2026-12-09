import { useEffect, useState, useSyncExternalStore } from 'react'
import Mode1 from './components/Mode1'
import Mode2 from './components/Mode2'
import { ChooseLegacy, ImportLegacy } from './components/StorageRecovery'
import UpdateNotifier from './components/UpdateNotifier'
import { getSnapshot, initStorage, saveItems, subscribe } from './storage'

const modes = [{ id: 1, label: 'Один выбор' }, { id: 2, label: 'На выбывание' }]
const storageMessages = {
  loading: 'Загрузка списков…', saving: 'Сохранение…', saved: 'Изменения сохранены', migrated: 'Старые сохранения перенесены.',
}

function StorageStatus({ status, error }) {
  const loadError = status === 'loadError'
  if (!loadError && status !== 'saveError') {
    return <p className="storage-status" role="status">{storageMessages[status]}</p>
  }

  return (
    <div className="storage-error">
      <p role="alert">
        {loadError
          ? 'Не удалось загрузить списки. Проверьте доступ к файлу сохранений или восстановите его из резервной копии.'
          : 'Изменения не сохранены. Проверьте доступ к папке сохранений и свободное место на диске.'}
      </p>
      <button type="button" className="secondary-button" onClick={loadError ? initStorage : () => saveItems({})}>
        {loadError ? 'Повторить загрузку' : 'Повторить сохранение'}
      </button>
      {error && <details><summary>Технические подробности</summary><p>{error}</p></details>}
    </div>
  )
}

export default function App() {
  const [mode, setMode] = useState(1)
  const [mode2Mounted, setMode2Mounted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [importing, setImporting] = useState(false)
  const { data, status, error, matches } = useSyncExternalStore(subscribe, getSnapshot)

  useEffect(() => { initStorage() }, [])

  function selectMode(id) {
    if (id === 2) setMode2Mounted(true)
    setMode(id)
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>Колесо Фортуны</h1>
        <nav aria-label="Режим розыгрыша" className="mode-switch">
          {modes.map(({ id, label }) => (
            <button key={id} type="button" disabled={busy || importing || !data} aria-pressed={mode === id} onClick={() => selectMode(id)}>
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main>
        <div className="storage-toolbar">
          <StorageStatus status={status} error={error} />
          <div className="toolbar-actions">
            <UpdateNotifier disabled={busy || importing} />
            {data && <ImportLegacy disabled={busy || importing} onImportingChange={setImporting} />}
          </div>
        </div>
        {status === 'chooseLegacy' && <ChooseLegacy matches={matches} error={error} />}
        {data && (
          <div inert={importing ? '' : undefined}>
            <div hidden={mode !== 1}><Mode1 data={data} onBusyChange={setBusy} /></div>
            {mode2Mounted && <div hidden={mode !== 2}><Mode2 data={data} onBusyChange={setBusy} /></div>}
          </div>
        )}
      </main>
    </div>
  )
}
