import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import WheelCanvas from './WheelCanvas.jsx'
import WheelItems from './WheelItems.jsx'
import SpinSlider from './SpinSlider.jsx'
import Confetti from './Confetti.jsx'
import WinnerModal from './WinnerModal.jsx'
import ConfirmModal from './ConfirmModal.jsx'
import WinnersPanel from './WinnersPanel.jsx'
import BacklogPanel from './BacklogPanel.jsx'
import UndoNotice from './UndoNotice.jsx'
import useI18n from '../useI18n.js'
import { saveItems } from '../storage.js'
import {
  KEY_MODE2,
  KEY_MODE2_BACKLOG,
  KEY_MODE2_REMOVED,
  KEY_MODE2_SPINSEC,
  KEY_MODE2_TIMER,
  KEY_MODE2_WINNERS,
  appendNames,
} from '../storageSchema.js'
import useWheelSpin from '../useWheelSpin.js'
import useUndo from '../useUndo.js'
import { eliminate, shouldContinueAutoSpin } from '../elimination.js'

const EMPTY = []
const MAX_TIMEOUT_MS = 2 ** 31 - 1
const AUTO_SPIN_DELAY_MS = 350
const AUTO_SPIN_REDUCED_DELAY_MS = 150

function getActiveItems(data, fallbackItems) {
  const items = data[KEY_MODE2] ?? fallbackItems
  const removed = data[KEY_MODE2_REMOVED] ?? EMPTY
  const excluded = new Set(removed)
  return items.filter((item) => !excluded.has(item))
}

function AutoSpinIcon({ active }) {
  if (active) {
    return (
      <svg className="autospin-icon" viewBox="0 0 16 16" aria-hidden="true">
        <rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor" />
      </svg>
    )
  }

  return (
    <svg
      className="autospin-icon"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M13 8a5 5 0 1 1-1.35-3.42" />
      <path d="M13 2.75V5.5h-2.75" />
    </svg>
  )
}

export default function Mode2({ data, onBusyChange }) {
  const { t, defaultItems } = useI18n()
  const pendingId = useId()
  const statusId = useId()
  const nextRoundHintId = useId()
  const items = data[KEY_MODE2] ?? defaultItems
  const removed = data[KEY_MODE2_REMOVED] ?? EMPTY
  const winners = data[KEY_MODE2_WINNERS] ?? EMPTY
  const backlog = data[KEY_MODE2_BACKLOG] ?? EMPTY
  const spinSec = data[KEY_MODE2_SPINSEC] ?? 7
  const timer = data[KEY_MODE2_TIMER] ?? 3
  const active = useMemo(() => {
    const excluded = new Set(removed)
    return items.filter((item) => !excluded.has(item))
  }, [items, removed])

  const [spinning, setSpinning] = useState(false)
  const [autoSpin, setAutoSpin] = useState(false)
  const [selection, setSelection] = useState(null)
  const [champion, setChampion] = useState(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const countdownRef = useRef(null)
  const autoSpinTimerRef = useRef(null)
  const autoSpinRef = useRef(false)
  const pendingEliminationRef = useRef(null)
  const actionRef = useRef(null)
  const autoSpinButtonRef = useRef(null)
  const inputRef = useRef(null)
  const restoreFocusRef = useRef(false)
  const dataRef = useRef(data)
  const defaultItemsRef = useRef(defaultItems)
  const onBusyChangeRef = useRef(onBusyChange)
  const { wheelRef, startSpin } = useWheelSpin()
  const {
    apply: applyUndo,
    undo: performUndo,
    clear: clearUndo,
    message: undoMessage,
  } = useUndo(data)

  const busy = spinning || selection !== null || champion !== null || autoSpin
  const roundStarted = removed.length > 0
  const roundComplete = roundStarted && active.length === 1
  const editable = !busy && !roundStarted
  const tooFew = active.length < 2
  const selectionName = selection?.name

  useLayoutEffect(() => {
    dataRef.current = data
    defaultItemsRef.current = defaultItems
    onBusyChangeRef.current = onBusyChange
  }, [data, defaultItems, onBusyChange])

  useEffect(() => {
    onBusyChangeRef.current(busy)
  }, [busy])

  useEffect(
    () => () => {
      clearTimeout(countdownRef.current)
      clearTimeout(autoSpinTimerRef.current)
      pendingEliminationRef.current = null
      autoSpinRef.current = false
      onBusyChangeRef.current(false)
    },
    [],
  )

  useLayoutEffect(() => {
    if (!restoreFocusRef.current || champion) return
    restoreFocusRef.current = false
    const target = tooFew && !roundComplete ? inputRef.current : actionRef.current
    target?.focus()
  }, [selectionName, champion, roundComplete, tooFew])

  function stopAutoSpin() {
    clearTimeout(autoSpinTimerRef.current)
    autoSpinTimerRef.current = null
    autoSpinRef.current = false
    setAutoSpin(false)
  }

  function finishElimination() {
    const name = pendingEliminationRef.current
    if (!name) return
    pendingEliminationRef.current = null
    clearTimeout(countdownRef.current)
    countdownRef.current = null

    const current = dataRef.current
    const fallback = defaultItemsRef.current
    const latestItems = current[KEY_MODE2] ?? fallback
    const latestRemoved = current[KEY_MODE2_REMOVED] ?? EMPTY
    const latestWinners = current[KEY_MODE2_WINNERS] ?? EMPTY
    const latestActive = getActiveItems(current, fallback)

    const result = eliminate(latestActive, latestRemoved, latestWinners, name)
    saveItems({ ...result.patch, [KEY_MODE2]: latestItems })
    setSelection(null)

    if (result.champion) {
      stopAutoSpin()
      setChampion(result.champion)
      return
    }

    const remainingCount = latestActive.length - 1
    if (shouldContinueAutoSpin(autoSpinRef.current, remainingCount, result.champion)) {
      if (document.activeElement === actionRef.current) {
        autoSpinButtonRef.current?.focus()
      }
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const delay = reducedMotion ? AUTO_SPIN_REDUCED_DELAY_MS : AUTO_SPIN_DELAY_MS
      autoSpinTimerRef.current = setTimeout(() => {
        autoSpinTimerRef.current = null
        if (!autoSpinRef.current) return
        const nextActive = getActiveItems(dataRef.current, defaultItemsRef.current)
        if (nextActive.length < 2) {
          stopAutoSpin()
          return
        }
        startRoundSpin(nextActive)
      }, delay)
      return
    }

    if (autoSpinRef.current) {
      stopAutoSpin()
    }
    restoreFocusRef.current = true
  }

  function startRoundSpin(candidates) {
    if (candidates.length < 2) {
      stopAutoSpin()
      return
    }
    clearTimeout(autoSpinTimerRef.current)
    autoSpinTimerRef.current = null
    clearUndo()
    setSpinning(true)

    const current = dataRef.current
    const currentSpinSec = current[KEY_MODE2_SPINSEC] ?? 7
    const currentTimer = current[KEY_MODE2_TIMER] ?? 3

    startSpin(candidates, currentSpinSec, (name) => {
      const countdownStarted = performance.now()
      const totalSeconds = currentTimer
      pendingEliminationRef.current = name
      if (!autoSpinRef.current) {
        restoreFocusRef.current = true
      }
      setSpinning(false)
      setSelection({ name, seconds: totalSeconds })

      function tickCountdown() {
        const remainingSeconds = totalSeconds - (performance.now() - countdownStarted) / 1000
        const seconds = Math.max(0, Math.ceil(remainingSeconds))
        if (seconds === 0) {
          finishElimination()
          return
        }
        setSelection((previous) =>
          previous && previous.seconds !== seconds ? { name, seconds } : previous,
        )
        const nextBoundaryMs = Math.max(16, Math.ceil((remainingSeconds - (seconds - 1)) * 1000))
        countdownRef.current = setTimeout(tickCountdown, Math.min(MAX_TIMEOUT_MS, nextBoundaryMs))
      }

      countdownRef.current = setTimeout(tickCountdown, 1000)
    })
  }

  function spin() {
    if (busy || tooFew) return
    startRoundSpin(active)
  }

  function toggleAutoSpin() {
    if (autoSpinRef.current) {
      stopAutoSpin()
      return
    }
    if (champion !== null || tooFew) return
    autoSpinRef.current = true
    setAutoSpin(true)
    if (!spinning && selection === null) {
      startRoundSpin(active)
    }
  }

  function closeChampion() {
    restoreFocusRef.current = true
    setChampion(null)
  }

  function nextRound() {
    restoreFocusRef.current = true
    clearUndo()
    saveItems({
      [KEY_MODE2]: items.filter((item) => item !== active[0]),
      [KEY_MODE2_REMOVED]: [],
    })
  }

  const removeItem = useCallback(
    (name) => {
      if (!editable) return
      const currentItems = dataRef.current[KEY_MODE2] ?? defaultItemsRef.current
      applyUndo(
        { [KEY_MODE2]: currentItems.filter((item) => item !== name) },
        { [KEY_MODE2]: currentItems },
        { key: 'undoRemoved', params: { name } },
      )
    },
    [editable, applyUndo],
  )

  const moveWinner = useCallback(
    (index) => {
      if (busy) return
      const current = dataRef.current
      const currentWinners = current[KEY_MODE2_WINNERS] ?? EMPTY
      const currentBacklog = current[KEY_MODE2_BACKLOG] ?? EMPTY
      const entry = currentWinners[index]
      if (!entry) return

      const names = appendNames([], [entry.name])
      applyUndo(
        {
          [KEY_MODE2_WINNERS]: currentWinners.filter((_, i) => i !== index),
          [KEY_MODE2_BACKLOG]: appendNames(names, currentBacklog),
        },
        { [KEY_MODE2_WINNERS]: currentWinners, [KEY_MODE2_BACKLOG]: currentBacklog },
        { key: 'undoDeferred', params: { name: names[0] } },
      )
    },
    [busy, applyUndo],
  )

  const moveBacklog = useCallback(
    (index) => {
      if (!editable) return
      const current = dataRef.current
      const currentItems = current[KEY_MODE2] ?? defaultItemsRef.current
      const currentBacklog = current[KEY_MODE2_BACKLOG] ?? EMPTY
      if (index !== undefined && !currentBacklog[index]) return

      const selected = index === undefined ? currentBacklog : [currentBacklog[index]]
      const remaining = index === undefined ? [] : currentBacklog.filter((_, i) => i !== index)
      const patch = {
        [KEY_MODE2]: appendNames(currentItems, selected),
        [KEY_MODE2_BACKLOG]: remaining,
      }
      if (index === undefined) {
        saveItems(patch)
      } else {
        applyUndo(
          patch,
          { [KEY_MODE2]: currentItems, [KEY_MODE2_BACKLOG]: currentBacklog },
          { key: 'undoReturnedToWheel', params: { name: selected[0] } },
        )
      }
    },
    [editable, applyUndo],
  )

  const moveAllBacklog = useCallback(() => moveBacklog(), [moveBacklog])
  const changeItems = useCallback(
    (next) => {
      if (!editable) return
      saveItems({ [KEY_MODE2]: next })
    },
    [editable],
  )
  const changeSpinSec = useCallback((seconds) => saveItems({ [KEY_MODE2_SPINSEC]: seconds }), [])
  const changeTimer = useCallback((seconds) => saveItems({ [KEY_MODE2_TIMER]: seconds }), [])
  const clearWinners = useCallback(() => saveItems({ [KEY_MODE2_WINNERS]: [] }), [])
  const clearBacklog = useCallback(() => saveItems({ [KEY_MODE2_BACKLOG]: [] }), [])

  function handleConfirmReset() {
    clearUndo()
    saveItems({ [KEY_MODE2_REMOVED]: [] })
    setConfirmReset(false)
  }

  const actionLabel = selection
    ? t('continueNow')
    : roundComplete
      ? t('nextRound')
      : spinning
        ? t('spinningStatus')
        : autoSpin
          ? t('autoSpinRunning')
          : t('spinAction')
  const lastRemoved = removed.at(-1)
  const baseStatus = lastRemoved
    ? t('eliminatedStatus', { name: lastRemoved, count: active.length })
    : tooFew
      ? t('tooFewItems')
      : t('onWheelCount', { count: active.length })
  const statusText = autoSpin ? t('autoSpinStatusPrefix', { status: baseStatus }) : baseStatus

  return (
    <div className="mode-layout">
      {champion && <Confetti />}
      {champion && (
        <WinnerModal title={t('winnerTitle')} winner={champion} onClose={closeChampion} />
      )}
      {confirmReset && (
        <ConfirmModal
          message={t('restartRoundConfirm')}
          confirmLabel={t('restartRound')}
          onConfirm={handleConfirmReset}
          onCancel={() => setConfirmReset(false)}
        />
      )}
      <section className="wheel-controls" aria-label={t('eliminationDrawLabel')}>
        <WheelCanvas ref={wheelRef} items={active} />
        <div className="round-action">
          <div className="round-action-buttons">
            <button
              ref={actionRef}
              type="button"
              className={`spin-button${selection ? ' spin-button-neutral' : ''}`}
              onClick={selection ? finishElimination : roundComplete ? nextRound : spin}
              disabled={
                spinning ||
                champion !== null ||
                (tooFew && !roundComplete) ||
                (autoSpin && !selection)
              }
              aria-describedby={selection ? pendingId : roundComplete ? nextRoundHintId : statusId}
            >
              {actionLabel}
            </button>
            {!roundComplete && (
              <button
                ref={autoSpinButtonRef}
                type="button"
                className={`autospin-button${autoSpin ? ' autospin-button-active' : ''}`}
                aria-pressed={autoSpin}
                disabled={!autoSpin && (champion !== null || tooFew)}
                onClick={toggleAutoSpin}
              >
                <AutoSpinIcon active={autoSpin} />
                <span>{autoSpin ? t('stopAutoSpin') : t('autoSpin')}</span>
              </button>
            )}
          </div>
          {selection && (
            <p id={pendingId} className="round-status">
              {t('eliminatingItem', { name: selection.name })}{' '}
              <span className="countdown" aria-hidden="true">
                {t('secondsShort', { seconds: selection.seconds })}
              </span>
            </p>
          )}
          <p
            id={statusId}
            className={selection ? 'visually-hidden' : 'round-status'}
            role="status"
            aria-atomic="true"
          >
            {statusText}
          </p>
          {roundComplete && (
            <p id={nextRoundHintId} className="muted round-note">
              {t('nextRoundNote')}
            </p>
          )}
        </div>
        {!busy && roundStarted && (
          <button type="button" className="secondary-button" onClick={() => setConfirmReset(true)}>
            {t('restartRound')}
          </button>
        )}
        <details className="wheel-settings">
          <summary>{t('spinSettings')}</summary>
          <SpinSlider
            label={t('spinDuration')}
            value={spinSec}
            disabled={busy}
            onChange={changeSpinSec}
          />
          <SpinSlider
            label={t('eliminationDelay')}
            value={timer}
            disabled={busy}
            onChange={changeTimer}
          />
          <p className="muted">{t('mode2SettingsNote')}</p>
        </details>
      </section>
      <div className="mode-panels">
        <WheelItems
          title={t('mode2ListTitle')}
          items={items}
          active={active}
          removed={removed}
          highlighted={selectionName}
          editable={editable}
          inputRef={inputRef}
          editHint={roundStarted ? t('mode2EditHint') : null}
          onChange={changeItems}
          onRemove={removeItem}
        />
        <WinnersPanel
          winners={winners}
          disabled={busy}
          onClear={clearWinners}
          onMoveToBacklog={moveWinner}
        />
        <BacklogPanel
          backlog={backlog}
          disabled={busy}
          moveDisabled={!editable}
          onMoveToList={moveBacklog}
          onMoveAllToList={moveAllBacklog}
          onClear={clearBacklog}
        />
      </div>
      <UndoNotice message={busy ? null : undoMessage} onUndo={performUndo} />
    </div>
  )
}
