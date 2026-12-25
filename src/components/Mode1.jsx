import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react'
import WheelCanvas from './WheelCanvas.jsx'
import WheelItems from './WheelItems.jsx'
import SpinSlider from './SpinSlider.jsx'
import Confetti from './Confetti.jsx'
import WinnerModal from './WinnerModal.jsx'
import WinnersPanel from './WinnersPanel.jsx'
import UndoNotice from './UndoNotice.jsx'
import useI18n from '../useI18n.js'
import { saveItems, updateItems } from '../storage.js'
import { KEY_MODE1, KEY_MODE1_SPINSEC, KEY_MODE1_WINNERS } from '../storageSchema.js'
import useWheelSpin from '../useWheelSpin.js'
import useUndo from '../useUndo.js'

const EMPTY = []

export default function Mode1({ data, onBusyChange }) {
  const { t, defaultItems } = useI18n()
  const statusId = useId()
  const items = data[KEY_MODE1] ?? defaultItems
  const winners = data[KEY_MODE1_WINNERS] ?? EMPTY
  const spinSec = data[KEY_MODE1_SPINSEC] ?? 7
  const [spinning, setSpinning] = useState(false)
  const [winner, setWinner] = useState(null)
  const [showResult, setShowResult] = useState(false)
  const actionRef = useRef(null)
  const inputRef = useRef(null)
  const restoreFocusRef = useRef(false)
  const dataRef = useRef(data)
  const defaultItemsRef = useRef(defaultItems)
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
    defaultItemsRef.current = defaultItems
  }, [data, defaultItems])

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
      const currentItems = dataRef.current[KEY_MODE1] ?? defaultItemsRef.current
      applyUndo(
        { [KEY_MODE1]: currentItems.filter((item) => item !== name) },
        { [KEY_MODE1]: currentItems },
        { key: 'undoRemoved', params: { name } },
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
          title={t('winnerTitle')}
          winner={winner}
          onClose={closeResult}
          onRemove={handleRemoveWinner}
        />
      )}
      <section className="wheel-controls" aria-label={t('wheelDrawLabel')}>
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
            {spinning ? t('spinningStatus') : t('spinAction')}
          </button>
          <p id={statusId} className="round-status" role="status">
            {tooFew ? t('tooFewItems') : t('onWheelCount', { count: items.length })}
          </p>
        </div>
        <details className="wheel-settings">
          <summary>{t('spinSettings')}</summary>
          <SpinSlider
            label={t('spinDuration')}
            value={spinSec}
            disabled={spinning}
            onChange={changeSpinSec}
          />
          <p className="muted">{t('mode1SettingsNote')}</p>
        </details>
      </section>
      <div className="mode-panels">
        <WheelItems
          title={t('mode1ListTitle')}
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
