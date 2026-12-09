import { useEffect, useState } from 'react'

function getTauriInvoke() {
  return typeof window !== 'undefined' ? window.__TAURI_INTERNALS__?.invoke : null
}

export default function UpdateNotifier({ disabled }) {
  const invoke = getTauriInvoke()
  const [version, setVersion] = useState('')
  const [state, setState] = useState('idle') // idle | checking | up-to-date | available | downloading | installing | error
  const [nextVersion, setNextVersion] = useState('')
  const [percent, setPercent] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!invoke) return
    invoke('updater_get_version').then(v => setVersion(String(v || ''))).catch(() => {})
  }, [invoke])

  useEffect(() => {
    if (state !== 'up-to-date') return
    const timer = setTimeout(() => setState('idle'), 4000)
    return () => clearTimeout(timer)
  }, [state])

  useEffect(() => {
    if (!invoke) return
    let unlisten
    import('@tauri-apps/api/event')
      .then(({ listen }) => listen('updater:progress', event => {
        const payload = event.payload
        if (!payload) return
        if (payload.stage === 'installing') {
          setState('installing')
          setPercent(100)
        } else {
          setState('downloading')
          if (typeof payload.percent === 'number') setPercent(payload.percent)
        }
      }))
      .then(stop => { unlisten = stop })
      .catch(() => {})
    return () => { unlisten?.() }
  }, [invoke])

  if (!invoke) return null

  async function checkUpdates() {
    if (disabled || state === 'checking' || state === 'downloading' || state === 'installing') return
    setState('checking')
    setError('')
    try {
      const result = await invoke('updater_check')
      if (result?.status === 'available') {
        setNextVersion(result.version || '')
        setState('available')
      } else {
        setState('up-to-date')
      }
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Не удалось проверить обновления.')
      setState('error')
    }
  }

  async function installUpdate() {
    if (disabled || state !== 'available') return
    setState('downloading')
    setPercent(0)
    setError('')
    try {
      await invoke('updater_install')
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Не удалось установить обновление.')
      setState('error')
    }
  }

  return (
    <div className="update-control" role="status" aria-live="polite">
      {state === 'idle' && (
        <button type="button" className="text-button" disabled={disabled} onClick={checkUpdates}>
          {version ? `v${version} · Обновления` : 'Проверить обновления'}
        </button>
      )}
      {state === 'checking' && <span className="muted">Проверка обновлений…</span>}
      {state === 'up-to-date' && <span className="muted">Актуальная версия{version ? ` (v${version})` : ''}</span>}
      {state === 'available' && (
        <>
          <span className="update-ready">Доступна v{nextVersion}</span>
          <button type="button" className="secondary-button" disabled={disabled} onClick={installUpdate}>
            Обновить
          </button>
        </>
      )}
      {state === 'downloading' && (
        <span className="muted">Загрузка обновления{percent !== null ? `… ${percent}%` : '…'}</span>
      )}
      {state === 'installing' && <span className="muted">Установка и перезапуск…</span>}
      {state === 'error' && (
        <>
          <span className="update-error" title={error}>{error}</span>
          <button type="button" className="text-button" disabled={disabled} onClick={checkUpdates}>
            Повторить
          </button>
        </>
      )}
    </div>
  )
}
