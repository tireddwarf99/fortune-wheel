import { useEffect, useRef, useState } from 'react'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { flushPendingSaves } from '../storage.js'

const UP_TO_DATE_HIDE_MS = 4000

export default function UpdateNotifier({ disabled, onUpdatingChange }) {
  const inTauri = isTauri()
  const [version, setVersion] = useState('')
  const [state, setState] = useState('idle')
  const [nextVersion, setNextVersion] = useState('')
  const [percent, setPercent] = useState(null)
  const [error, setError] = useState('')
  const checkingRef = useRef(false)
  const installingRef = useRef(false)
  const mountedRef = useRef(true)
  const onUpdatingChangeRef = useRef(onUpdatingChange)

  useEffect(() => {
    onUpdatingChangeRef.current = onUpdatingChange
    onUpdatingChange?.(state === 'downloading' || state === 'installing')
  }, [state, onUpdatingChange])

  useEffect(
    () => () => {
      mountedRef.current = false
      checkingRef.current = false
      installingRef.current = false
      onUpdatingChangeRef.current?.(false)
    },
    [],
  )

  useEffect(() => {
    if (!inTauri) return undefined
    let cancelled = false
    invoke('updater_get_version')
      .then((value) => {
        if (!cancelled) setVersion(String(value || ''))
      })
      .catch(() => {
        // Non-critical: version label falls back to generic check button text.
      })
    return () => {
      cancelled = true
    }
  }, [inTauri])

  useEffect(() => {
    if (state !== 'up-to-date') return undefined
    const timer = setTimeout(() => setState('idle'), UP_TO_DATE_HIDE_MS)
    return () => clearTimeout(timer)
  }, [state])

  useEffect(() => {
    if (!inTauri) return undefined
    let cancelled = false
    let unlisten = null

    listen('updater:progress', (event) => {
      if (!installingRef.current) return
      const payload = event.payload
      if (!payload) return
      if (payload.stage === 'installing') {
        setState('installing')
        setPercent(100)
      } else {
        setState('downloading')
        if (typeof payload.percent === 'number') {
          setPercent(payload.percent)
        }
      }
    })
      .then((stop) => {
        if (cancelled) {
          stop()
        } else {
          unlisten = stop
        }
      })
      .catch(() => {
        // Progress percentage stays indeterminate if event listener fails to attach.
      })

    return () => {
      cancelled = true
      unlisten?.()
    }
  }, [inTauri])

  if (!inTauri) return null

  async function checkUpdates() {
    if (disabled || checkingRef.current || installingRef.current) {
      return
    }
    checkingRef.current = true
    setState('checking')
    setError('')
    try {
      const result = await invoke('updater_check')
      if (!mountedRef.current) return
      if (result?.status === 'available') {
        setNextVersion(result.version || '')
        setState('available')
      } else {
        setState('up-to-date')
      }
    } catch (err) {
      if (!mountedRef.current) return
      setError(typeof err === 'string' ? err : err?.message || 'Не удалось проверить обновления.')
      setState('error')
    } finally {
      checkingRef.current = false
    }
  }

  async function installUpdate() {
    if (disabled || installingRef.current || checkingRef.current || state !== 'available') return
    installingRef.current = true
    setState('downloading')
    setPercent(null)
    setError('')
    try {
      await flushPendingSaves()
      if (!mountedRef.current) return
      await invoke('updater_install')
    } catch (err) {
      if (!mountedRef.current) return
      installingRef.current = false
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
      {state === 'up-to-date' && (
        <span className="muted">Актуальная версия{version ? ` (v${version})` : ''}</span>
      )}
      {state === 'available' && (
        <>
          <span className="update-ready">Доступна v{nextVersion}</span>
          <button
            type="button"
            className="secondary-button"
            disabled={disabled}
            onClick={installUpdate}
          >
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
          <span className="update-error" title={error}>
            {error}
          </span>
          <button type="button" className="text-button" disabled={disabled} onClick={checkUpdates}>
            Повторить
          </button>
        </>
      )}
    </div>
  )
}
