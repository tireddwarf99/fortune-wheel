import { memo, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import useI18n from '../useI18n.js'
import { registerBeforeCloseFlush } from '../storage.js'
import { parseWholeSeconds } from '../storageSchema.js'

const DEFAULT_SLIDER_MAX = 30
const SLIDER_DEBOUNCE_MS = 250

const SpinSlider = memo(function SpinSlider({ label, value, onChange, disabled }) {
  const { t } = useI18n()
  const id = useId()
  const errorId = `${id}-error`
  const [draft, setDraft] = useState(null)
  const [dragValue, setDragValue] = useState(null)
  const [hasError, setHasError] = useState(false)
  const [sliderMax, setSliderMax] = useState(DEFAULT_SLIDER_MAX)
  const [prevDisabled, setPrevDisabled] = useState(disabled)
  const pendingValueRef = useRef(null)
  const draftRef = useRef(null)
  const timerRef = useRef(null)
  const onChangeRef = useRef(onChange)
  const valueRef = useRef(value)
  const disabledRef = useRef(disabled)

  if (disabled !== prevDisabled) {
    setPrevDisabled(disabled)
    if (disabled) {
      setDragValue(null)
      setDraft(null)
      setHasError(false)
    }
  }

  useLayoutEffect(() => {
    onChangeRef.current = onChange
    valueRef.current = value
    disabledRef.current = disabled
    draftRef.current = disabled ? null : draft
    if (disabled) {
      clearTimeout(timerRef.current)
      timerRef.current = null
      pendingValueRef.current = null
    }
  }, [onChange, value, disabled, draft])

  const activeValue = disabled ? value : (dragValue ?? value)
  const max = Math.max(sliderMax, activeValue)

  const flushPendingValue = useCallback(() => {
    clearTimeout(timerRef.current)
    timerRef.current = null
    const next = pendingValueRef.current
    if (next === null) return
    pendingValueRef.current = null
    if (!disabledRef.current && next !== valueRef.current) {
      onChangeRef.current(next)
    }
  }, [])

  const flushSlider = useCallback(() => {
    if (pendingValueRef.current === null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
      return
    }
    setDragValue(null)
    flushPendingValue()
  }, [flushPendingValue])

  useEffect(() => {
    const flushOnClose = () => {
      flushSlider()
      if (disabledRef.current || draftRef.current === null) return
      const seconds = parseWholeSeconds(draftRef.current)
      draftRef.current = null
      setDraft(null)
      if (seconds !== null && seconds >= 1 && seconds !== valueRef.current) {
        onChangeRef.current(seconds)
      }
    }
    const unregister = registerBeforeCloseFlush(flushOnClose)
    return () => {
      unregister()
      flushPendingValue()
    }
  }, [flushPendingValue, flushSlider])

  function commit() {
    if (draft === null) return
    setDraft(null)
    if (disabled) return

    const seconds = parseWholeSeconds(draft)
    if (seconds === null || seconds < 1) {
      setHasError(true)
      return
    }

    setHasError(false)
    setSliderMax(Math.max(DEFAULT_SLIDER_MAX, seconds))
    if (seconds !== value) onChange(seconds)
  }

  function moveSlider(event) {
    const next = Number(event.target.value)
    setSliderMax(max)
    setDraft(null)
    setHasError(false)
    setDragValue(next)
    pendingValueRef.current = next
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(flushSlider, SLIDER_DEBOUNCE_MS)
  }

  return (
    <div className="slider">
      <div className="slider-label">
        <label htmlFor={id}>{label}</label>
        <div className="duration-entry">
          <input
            id={id}
            type="text"
            inputMode="numeric"
            value={draft ?? activeValue}
            disabled={disabled}
            aria-invalid={hasError}
            aria-describedby={hasError ? errorId : undefined}
            onChange={(event) => {
              setDraft(event.target.value)
              setHasError(false)
            }}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
              if (event.key === 'Escape') {
                setDraft(null)
                setHasError(false)
              }
            }}
          />
          <span aria-hidden="true">{t('secondsUnit')}</span>
        </div>
      </div>
      <input
        type="range"
        min={1}
        max={max}
        step={1}
        value={activeValue}
        disabled={disabled}
        aria-label={t('sliderAria', { label })}
        aria-valuetext={t('secondsShort', { seconds: activeValue })}
        onChange={moveSlider}
        onPointerUp={flushSlider}
        onPointerCancel={flushSlider}
        onKeyUp={flushSlider}
        onBlur={flushSlider}
        style={{ '--val': `${((activeValue - 1) / (max - 1)) * 100}%` }}
      />
      <div aria-hidden="true" className="slider-limits">
        <span>{t('secondsShort', { seconds: 1 })}</span>
        <span>{t('secondsShort', { seconds: max })}</span>
      </div>
      {hasError && (
        <p id={errorId} className="input-error" role="alert">
          {t('sliderError')}
        </p>
      )}
    </div>
  )
})

export default SpinSlider
