import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import WheelCanvas from './WheelCanvas'
import WheelItems from './WheelItems'
import SpinSlider from './SpinSlider'
import Confetti from './Confetti'
import WinnerModal from './WinnerModal'
import ConfirmModal from './ConfirmModal'
import WinnersPanel from './WinnersPanel'
import BacklogPanel from './BacklogPanel'
import UndoNotice from './UndoNotice'
import { DEFAULT_ITEMS } from '../theme'
import { getSnapshot, saveItems } from '../storage'
import {
  appendNames, KEY_MODE2, KEY_MODE2_WINNERS, KEY_MODE2_SPINSEC, KEY_MODE2_BACKLOG, KEY_MODE2_REMOVED, KEY_MODE2_TIMER,
} from '../storageSchema.mjs'
import useWheelSpin from '../useWheelSpin'
import useUndo from '../useUndo'
import { eliminate } from '../elimination.mjs'

const empty = []

export default function Mode2({ data, onBusyChange }) {
  const items = data[KEY_MODE2] ?? DEFAULT_ITEMS
  const removed = data[KEY_MODE2_REMOVED] ?? empty
  const winners = data[KEY_MODE2_WINNERS] ?? empty
  const backlog = data[KEY_MODE2_BACKLOG] ?? empty
  const spinSec = data[KEY_MODE2_SPINSEC] ?? 7
  const timer = data[KEY_MODE2_TIMER] ?? 3
  const active = useMemo(() => {
    const excluded = new Set(removed)
    return items.filter(item => !excluded.has(item))
  }, [items, removed])
  const [spinning, setSpinning] = useState(false)
  const [selection, setSelection] = useState(null)
  const [champion, setChampion] = useState(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const countdownRef = useRef(null)
  const pendingElimination = useRef(null)
  const actionRef = useRef(null)
  const inputRef = useRef(null)
  const restoreFocus = useRef(false)
  const { wheelRef, startSpin } = useWheelSpin()
  const undo = useUndo(data)
  const busy = spinning || selection !== null || champion !== null
  const roundStarted = removed.length > 0
  const roundComplete = roundStarted && active.length === 1
  const editable = !busy && !roundStarted
  const tooFew = active.length < 2
  const selectionName = selection?.name

  useEffect(() => () => clearTimeout(countdownRef.current), [])

  useLayoutEffect(() => {
    if (!restoreFocus.current || champion) return
    restoreFocus.current = false
    const target = tooFew && !roundComplete ? inputRef.current : actionRef.current
    target?.focus()
  }, [selectionName, champion, roundComplete, tooFew])

  function finishElimination() {
    const name = pendingElimination.current
    if (!name) return
    pendingElimination.current = null
    clearTimeout(countdownRef.current)
    countdownRef.current = null

    const current = getSnapshot().data
    const latestItems = current?.[KEY_MODE2] ?? DEFAULT_ITEMS
    const latestRemoved = current?.[KEY_MODE2_REMOVED] ?? empty
    const latestWinners = current?.[KEY_MODE2_WINNERS] ?? empty
    const excluded = new Set(latestRemoved)
    const latestActive = latestItems.filter(item => !excluded.has(item))

    const result = eliminate(latestActive, latestRemoved, latestWinners, name)
    saveItems({ ...result.patch, [KEY_MODE2]: latestItems })
    restoreFocus.current = !result.champion
    setSelection(null)
    setChampion(result.champion)
    if (!result.champion) onBusyChange(false)
  }

  function spin() {
    if (busy || tooFew) return
    undo.clear()
    setSpinning(true)
    onBusyChange(true)
    startSpin(active, spinSec, name => {
      const countdownStarted = performance.now()
      const totalSeconds = timer
      pendingElimination.current = name
      restoreFocus.current = true
      setSpinning(false)
      setSelection({ name, seconds: totalSeconds })

      function tickCountdown() {
        const remainingSeconds = totalSeconds - (performance.now() - countdownStarted) / 1000
        const seconds = Math.max(0, Math.ceil(remainingSeconds))
        if (seconds === 0) {
          finishElimination()
          return
        }
        setSelection(previous => previous && previous.seconds !== seconds ? { name, seconds } : previous)
        const nextBoundaryMs = Math.max(16, Math.ceil((remainingSeconds - (seconds - 1)) * 1000))
        countdownRef.current = setTimeout(tickCountdown, Math.min(2 ** 31 - 1, nextBoundaryMs))
      }

      countdownRef.current = setTimeout(tickCountdown, Math.min(2 ** 31 - 1, 1000))
    })
  }

  function closeChampion() {
    restoreFocus.current = true
    setChampion(null)
    onBusyChange(false)
  }

  function nextRound() {
    restoreFocus.current = true
    undo.clear()
    saveItems({ [KEY_MODE2]: items.filter(item => item !== active[0]), [KEY_MODE2_REMOVED]: [] })
  }

  const removeItem = useCallback(name => {
    const currentItems = getSnapshot().data?.[KEY_MODE2] ?? DEFAULT_ITEMS
    undo.apply({ [KEY_MODE2]: currentItems.filter(item => item !== name) }, { [KEY_MODE2]: currentItems }, `Удалён пункт «${name}»`)
  }, [undo.apply])

  const moveWinners = useCallback(index => {
    const current = getSnapshot().data
    const currentWinners = current?.[KEY_MODE2_WINNERS] ?? empty
    const currentBacklog = current?.[KEY_MODE2_BACKLOG] ?? empty
    const selected = index === undefined ? currentWinners : [currentWinners[index]]
    const history = index === undefined ? [] : currentWinners.filter((_, i) => i !== index)
    const names = appendNames([], selected.map(entry => entry.name))
    const patch = { [KEY_MODE2_WINNERS]: history, [KEY_MODE2_BACKLOG]: appendNames(names, currentBacklog) }
    if (index === undefined) saveItems(patch)
    else undo.apply(patch, { [KEY_MODE2_WINNERS]: currentWinners, [KEY_MODE2_BACKLOG]: currentBacklog }, `Отложен пункт «${names[0]}»`)
  }, [undo.apply])

  const moveAllWinners = useCallback(() => moveWinners(), [moveWinners])

  const moveBacklog = useCallback(index => {
    if (!editable) return
    const current = getSnapshot().data
    const currentItems = current?.[KEY_MODE2] ?? DEFAULT_ITEMS
    const currentBacklog = current?.[KEY_MODE2_BACKLOG] ?? empty
    const selected = index === undefined ? currentBacklog : [currentBacklog[index]]
    const remaining = index === undefined ? [] : currentBacklog.filter((_, i) => i !== index)
    const patch = { [KEY_MODE2]: appendNames(currentItems, selected), [KEY_MODE2_BACKLOG]: remaining }
    if (index === undefined) saveItems(patch)
    else undo.apply(patch, { [KEY_MODE2]: currentItems, [KEY_MODE2_BACKLOG]: currentBacklog }, `На колесе: «${selected[0]}»`)
  }, [editable, undo.apply])

  const moveAllBacklog = useCallback(() => moveBacklog(), [moveBacklog])
  const changeItems = useCallback(next => saveItems({ [KEY_MODE2]: next }), [])
  const changeSpinSec = useCallback(seconds => saveItems({ [KEY_MODE2_SPINSEC]: seconds }), [])
  const changeTimer = useCallback(seconds => saveItems({ [KEY_MODE2_TIMER]: seconds }), [])
  const clearWinners = useCallback(() => saveItems({ [KEY_MODE2_WINNERS]: [] }), [])
  const clearBacklog = useCallback(() => saveItems({ [KEY_MODE2_BACKLOG]: [] }), [])

  const actionLabel = selection ? 'Продолжить сейчас' : roundComplete ? 'Следующий раунд' : spinning ? 'Вращается…' : 'Крутить!'
  const lastRemoved = removed.at(-1)

  return (
    <div className="mode-layout">
      {champion !== null && <Confetti active />}
      {champion && <WinnerModal title="Победитель" winner={champion} onClose={closeChampion} />}
      {confirmReset && (
        <ConfirmModal message="Вернуть на колесо все выбывшие пункты?" confirmLabel="Начать раунд заново"
          onConfirm={() => { undo.clear(); saveItems({ [KEY_MODE2_REMOVED]: [] }); setConfirmReset(false) }}
          onCancel={() => setConfirmReset(false)} />
      )}
      <section className="wheel-controls" aria-label="Розыгрыш на выбывание">
        <WheelCanvas ref={wheelRef} items={active} />
        <div className="round-action">
          <button ref={actionRef} type="button" className={`spin-button${selection ? ' spin-button-neutral' : ''}`}
            onClick={selection ? finishElimination : roundComplete ? nextRound : spin}
            disabled={spinning || champion !== null || (tooFew && !roundComplete)}
            aria-describedby={selection ? 'elimination-pending' : roundComplete ? 'next-round-hint' : 'mode-two-status'}>
            {actionLabel}
          </button>
          {selection && (
            <p id="elimination-pending" className="round-status">
              Выбывает «{selection.name}» <span className="countdown" aria-hidden="true">{selection.seconds} с</span>
            </p>
          )}
          <p id="mode-two-status" className={selection ? 'visually-hidden' : 'round-status'} role="status" aria-atomic="true">
            {lastRemoved ? `Выбыл «${lastRemoved}». На колесе: ${active.length}`
              : tooFew ? 'Добавьте минимум два пункта' : `На колесе: ${active.length}`}
          </p>
          {roundComplete && <p id="next-round-hint" className="muted round-note">В следующем раунде выбывшие вернутся на колесо, а победитель будет удалён из списка.</p>}
        </div>
        {!busy && roundStarted && (
          <button type="button" className="secondary-button" onClick={() => setConfirmReset(true)}>
            Начать раунд заново
          </button>
        )}
        <details className="wheel-settings">
          <summary>Настройки вращения</summary>
          <SpinSlider label="Время вращения" value={spinSec} disabled={busy}
            onChange={changeSpinSec} />
          <SpinSlider label="Время до выбытия" value={timer} disabled={busy}
            onChange={changeTimer} />
          <p className="muted">После каждого вращения выбывает один пункт. Отсчёт можно завершить кнопкой «Продолжить сейчас».</p>
        </details>
      </section>
      <div className="mode-panels">
        <WheelItems title="Список на выбывание" items={items} active={active} removed={removed} highlighted={selectionName}
          editable={editable} inputRef={inputRef} editHint={roundStarted ? 'Чтобы изменить список, начните раунд заново.' : null}
          onChange={changeItems} onRemove={removeItem} />
        <WinnersPanel winners={winners} disabled={busy} onClear={clearWinners}
          onMoveToBacklog={moveWinners} onMoveAllToBacklog={moveAllWinners} />
        <BacklogPanel backlog={backlog} disabled={busy} moveDisabled={!editable}
          onMoveToList={moveBacklog} onMoveAllToList={moveAllBacklog}
          onClear={clearBacklog} />
      </div>
      <UndoNotice message={busy ? null : undo.message} onUndo={undo.undo} />
    </div>
  )
}
