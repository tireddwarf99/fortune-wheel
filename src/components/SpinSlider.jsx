import { memo, useEffect, useId, useRef, useState } from 'react'
import { parseWholeSeconds } from '../storageSchema.mjs'

const defaultSliderMax = 30
const sliderDebounceMs = 250

const SpinSlider = memo(function SpinSlider({ label, value, onChange, disabled }) {
  const id = useId()
  const errorId = `${id}-error`
  const [draft, setDraft] = useState(null)
  const [dragValue, setDragValue] = useState(null)
  const [error, setError] = useState('')
  const [sliderMax, setSliderMax] = useState(defaultSliderMax)
  const pendingValueRef = useRef(null)
  const timerRef = useRef(null)
  const onChangeRef = useRef(onChange)
  const valueRef = useRef(value)
  onChangeRef.current = onChange
  valueRef.current = value

  const activeValue = dragValue ?? value
  const max = Math.max(sliderMax, activeValue)

  function flushSlider() {
    clearTimeout(timerRef.current)
    timerRef.current = null
    const next = pendingValueRef.current
    if (next === null) return
    pendingValueRef.current = null
    setDragValue(null)
    if (next !== valueRef.current) onChangeRef.current(next)
  }

  useEffect(() => () => {
    clearTimeout(timerRef.current)
    if (pendingValueRef.current !== null && pendingValueRef.current !== valueRef.current) {
      onChangeRef.current(pendingValueRef.current)
    }
  }, [])

  function commit() {
    if (draft === null) return
    setDraft(null)
    if (disabled) return

    const seconds = parseWholeSeconds(draft)
    if (seconds === null || seconds < 1) {
      setError('Введите целое число секунд от 1.')
      return
    }

    setError('')
    setSliderMax(Math.max(defaultSliderMax, seconds))
    if (seconds !== value) onChange(seconds)
  }

  function moveSlider(event) {
    const next = Number(event.target.value)
    setSliderMax(max)
    setDraft(null)
    setError('')
    setDragValue(next)
    pendingValueRef.current = next
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(flushSlider, sliderDebounceMs)
  }

  return (
    <div className="slider">
      <div className="slider-label">
        <label htmlFor={id}>{label}</label>
        <div className="duration-entry">
          <input id={id} type="text" inputMode="numeric" value={draft ?? activeValue} disabled={disabled}
            aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined}
            onChange={event => { setDraft(event.target.value); setError('') }} onBlur={commit}
            onKeyDown={event => {
              if (event.key === 'Enter') event.currentTarget.blur()
              if (event.key === 'Escape') { setDraft(null); setError('') }
            }} />
          <span aria-hidden="true">с</span>
        </div>
      </div>
      <input type="range" min={1} max={max} step={1} value={activeValue} disabled={disabled}
        aria-label={`${label} (ползунок)`} aria-valuetext={`${activeValue} с`} onChange={moveSlider}
        onPointerUp={flushSlider} onPointerCancel={flushSlider} onKeyUp={flushSlider} onBlur={flushSlider}
        style={{ '--val': `${((activeValue - 1) / (max - 1)) * 100}%` }} />
      <div aria-hidden="true" className="slider-limits"><span>1 с</span><span>{max} с</span></div>
      {error && <p id={errorId} className="input-error" role="alert">{error}</p>}
    </div>
  )
})

export default SpinSlider
