import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react'
import WheelCanvas from './WheelCanvas.jsx'
import WheelItems from './WheelItems.jsx'
import SpinSlider from './SpinSlider.jsx'
import Confetti from './Confetti.jsx'
import WinnerModal from './WinnerModal.jsx'
import WinnersPanel from './WinnersPanel.jsx'
import UndoNotice from './UndoNotice.jsx'
import { DEFAULT_ITEMS } from '../theme.js'
import { saveItems, updateItems } from '../storage.js'
import { KEY_MODE1, KEY_MODE1_SPINSEC, KEY_MODE1_WINNERS } from '../storageSchema.js'
import useWheelSpin from '../useWheelSpin.js'
import useUndo from '../useUndo.js'

const EMPTY = []

export default function Mode1({ data, onBusyChange }) {
  const statusId = useId()
  const items = data[KEY_MODE1] ?? DEFAULT_ITEMS
  const winners = data[KEY_MODE1_WINNERS] ?? EMPTY
  const spinSec = data[KEY_MODE1_SPINSEC] ?? 7
  const [spinning, setSpinning] = useState(false)
  const [winner, setWinner] = useState(null)
  const [showResult, setShowResult] = useState(false)
  const actionRef = useRef(null)
  const inputRef = useRef(null)
  const restoreFocusRef = useRef(false)
  const dataRef = useRef(data)
  const { wheelRef, startSpin } = useWheelSpin()
  const {
    apply: applyUndo,
    undo: performUndo,
    clear: clearUndo,
    message: undoMessage,
  } = useUndo(data)
  const tooFew = items.length < 2

  useLayoutEffect(() => {
    dataRef.current = data
  }, [data])

  useLayoutEffect(() => {
    if (!restoreFocusRef.current || showResult) return
    restoreFocusRef.current = false
    const target = tooFew ? inputRef.current : actionRef.current
    target?.focus()
  }, [showResult, tooFew])

  const changeItems = useCallback((next) => {
    saveItems({ [KEY_MODE1]: next })
    setWinner(null)
  }, [])

  const removeItem = useCallback(
    (name) => {
      const currentItems = dataRef.current[KEY_MODE1] ?? DEFAULT_ITEMS
      applyUndo(
        { [KEY_MODE1]: currentItems.filter((item) => item !== name) },
        { [KEY_MODE1]: currentItems },
        `Удалён пункт «${name}»`,
      )
      setWinner(null)
    },
    [applyUndo],
  )

  const changeSpinSec = useCallback((seconds) => saveItems({ [KEY_MODE1_SPINSEC]: seconds }), [])
  const clearWinners = useCallback(() => saveItems({ [KEY_MODE1_WINNERS]: [] }), [])

  function spin() {
    if (spinning || showResult || tooFew) return
    clearUndo()
    setWinner(null)
    setSpinning(true)
    onBusyChange(true)
    startSpin(items, spinSec, (name) => {
      updateItems((current) => {
        const currentWinners = current[KEY_MODE1_WINNERS] ?? EMPTY
        return {
          [KEY_MODE1_WINNERS]: [{ name, date: new Date().toISOString() }, ...currentWinners],
        }
      })
      setWinner(name)
      setShowResult(true)
      setSpinning(false)
    })
  }

  function closeResult() {
    restoreFocusRef.current = true
    setShowResult(false)
    onBusyChange(false)
  }

  function handleRemoveWinner() {
    removeItem(winner)
    closeResult()
  }

  return (
    <div className="mode-layout">
      {showResult && <Confetti />}
      {showResult && (
        <WinnerModal
          title="Победитель"
          winner={winner}
          onClose={closeResult}
          onRemove={handleRemoveWinner}
        />
      )}
      <section className="wheel-controls" aria-label="Розыгрыш">
        <WheelCanvas ref={wheelRef} items={items} />
        <div className="round-action">
          <button
            ref={actionRef}
            type="button"
            onClick={spin}
            disabled={spinning || showResult || tooFew}
            aria-describedby={statusId}
            className="spin-button"
          >
            {spinning ? 'Вращается…' : 'Крутить!'}
          </button>
          <p id={statusId} className="round-status" role="status">
            {tooFew ? 'Добавьте минимум два пункта' : `На колесе: ${items.length}`}
          </p>
        </div>
        <details className="wheel-settings">
          <summary>Настройки вращения</summary>
          <SpinSlider
            label="Время вращения"
            value={spinSec}
            disabled={spinning}
            onChange={changeSpinSec}
          />
          <p className="muted">После вращения можно удалить победителя из списка этого режима.</p>
        </details>
      </section>
      <div className="mode-panels">
        <WheelItems
          title="Список для одного выбора"
          items={items}
          highlighted={winner}
          editable={!spinning}
          inputRef={inputRef}
          onChange={changeItems}
          onRemove={removeItem}
        />
        <WinnersPanel winners={winners} disabled={spinning} onClear={clearWinners} />
      </div>
      <UndoNotice message={spinning ? null : undoMessage} onUndo={performUndo} />
    </div>
  )
}
