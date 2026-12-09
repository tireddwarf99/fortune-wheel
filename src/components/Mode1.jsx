import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import WheelCanvas from './WheelCanvas'
import WheelItems from './WheelItems'
import SpinSlider from './SpinSlider'
import Confetti from './Confetti'
import WinnerModal from './WinnerModal'
import WinnersPanel from './WinnersPanel'
import UndoNotice from './UndoNotice'
import { DEFAULT_ITEMS } from '../theme'
import { getSnapshot, saveItems } from '../storage'
import { KEY_MODE1, KEY_MODE1_WINNERS, KEY_MODE1_SPINSEC } from '../storageSchema.mjs'
import useWheelSpin from '../useWheelSpin'
import useUndo from '../useUndo'

const empty = []

export default function Mode1({ data, onBusyChange }) {
  const items = data[KEY_MODE1] ?? DEFAULT_ITEMS
  const winners = data[KEY_MODE1_WINNERS] ?? empty
  const spinSec = data[KEY_MODE1_SPINSEC] ?? 7
  const [spinning, setSpinning] = useState(false)
  const [winner, setWinner] = useState(null)
  const [showResult, setShowResult] = useState(false)
  const actionRef = useRef(null)
  const inputRef = useRef(null)
  const restoreFocus = useRef(false)
  const { wheelRef, startSpin } = useWheelSpin()
  const undo = useUndo(data)
  const tooFew = items.length < 2

  useLayoutEffect(() => {
    if (!restoreFocus.current || showResult) return
    restoreFocus.current = false
    const target = tooFew ? inputRef.current : actionRef.current
    target?.focus()
  }, [showResult, tooFew])

  const changeItems = useCallback(next => {
    saveItems({ [KEY_MODE1]: next })
    setWinner(null)
  }, [])

  const removeItem = useCallback(name => {
    const currentItems = getSnapshot().data?.[KEY_MODE1] ?? DEFAULT_ITEMS
    undo.apply({ [KEY_MODE1]: currentItems.filter(item => item !== name) }, { [KEY_MODE1]: currentItems }, `Удалён пункт «${name}»`)
    setWinner(null)
  }, [undo.apply])

  const changeSpinSec = useCallback(seconds => saveItems({ [KEY_MODE1_SPINSEC]: seconds }), [])
  const clearWinners = useCallback(() => saveItems({ [KEY_MODE1_WINNERS]: [] }), [])

  function spin() {
    if (spinning || showResult || tooFew) return
    undo.clear()
    setWinner(null)
    setSpinning(true)
    onBusyChange(true)
    startSpin(items, spinSec, name => {
      const currentWinners = getSnapshot().data?.[KEY_MODE1_WINNERS] ?? empty
      saveItems({ [KEY_MODE1_WINNERS]: [{ name, date: new Date().toISOString() }, ...currentWinners] })
      setWinner(name)
      setShowResult(true)
      setSpinning(false)
    })
  }

  function closeResult() {
    restoreFocus.current = true
    setShowResult(false)
    onBusyChange(false)
  }

  return (
    <div className="mode-layout">
      {showResult && <Confetti active />}
      {showResult && (
        <WinnerModal title="Победитель" winner={winner} onClose={closeResult}
          onRemove={() => { removeItem(winner); closeResult() }} />
      )}
      <section className="wheel-controls" aria-label="Розыгрыш">
        <WheelCanvas ref={wheelRef} items={items} />
        <div className="round-action">
          <button ref={actionRef} type="button" onClick={spin} disabled={spinning || showResult || tooFew}
            aria-describedby="mode-one-status" className="spin-button">
            {spinning ? 'Вращается…' : 'Крутить!'}
          </button>
          <p id="mode-one-status" className="round-status" role="status">
            {tooFew ? 'Добавьте минимум два пункта' : `На колесе: ${items.length}`}
          </p>
        </div>
        <details className="wheel-settings">
          <summary>Настройки вращения</summary>
          <SpinSlider label="Время вращения" value={spinSec} disabled={spinning}
            onChange={changeSpinSec} />
          <p className="muted">После вращения можно удалить победителя из списка этого режима.</p>
        </details>
      </section>
      <div className="mode-panels">
        <WheelItems title="Список для одного выбора" items={items} highlighted={winner} editable={!spinning}
          inputRef={inputRef} onChange={changeItems} onRemove={removeItem} />
        <WinnersPanel winners={winners} disabled={spinning} onClear={clearWinners} />
      </div>
      <UndoNotice message={spinning ? null : undo.message} onUndo={undo.undo} />
    </div>
  )
}
