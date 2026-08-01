import { useState, useRef } from "react"
import { GOLD, MUTED, BORDER, SURFACE, TEXT } from "../theme"

/**
 * TimeControl — контрол «−  [N с]  +» для настройки времени.
 *
 * Props:
 *   label      — подпись (например «Таймер удаления»)
 *   value      — текущее значение (число, секунды)
 *   onChange   — callback(newValue: number)
 *   min        — минимум (default 1)
 *   max        — максимум (default 99)
 *   step       — шаг кнопок (default 1)
 *   unit       — единица отображения (default «с»)
 */
export default function TimeControl({
  label,
  value,
  onChange,
  min = 1,
  max = 99,
  step = 1,
  unit = "с",
}) {
  // Внутреннее строковое состояние для поля ввода
  const [inputVal, setInputVal] = useState(String(value))
  const [focused, setFocused]   = useState(false)
  const prevValue = useRef(value)

  // Синхронизируем inputVal когда value меняется снаружи (кнопки)
  if (!focused && prevValue.current !== value) {
    prevValue.current = value
    setInputVal(String(value))
  }

  function clamp(n) {
    return Math.max(min, Math.min(max, Math.round(n)))
  }

  function commit(raw) {
    const n = parseInt(raw, 10)
    if (!isNaN(n)) {
      const clamped = clamp(n)
      onChange(clamped)
      setInputVal(String(clamped))
    } else {
      // Невалидное — откатываем к текущему
      setInputVal(String(value))
    }
  }

  function handleChange(e) {
    setInputVal(e.target.value)
  }

  function handleBlur() {
    setFocused(false)
    commit(inputVal)
  }

  function handleKeyDown(e) {
    if (e.key === "Enter") {
      e.currentTarget.blur()
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      const next = clamp(value + step)
      onChange(next)
      setInputVal(String(next))
    } else if (e.key === "ArrowDown") {
      e.preventDefault()
      const next = clamp(value - step)
      onChange(next)
      setInputVal(String(next))
    }
  }

  function dec() { onChange(clamp(value - step)); setInputVal(String(clamp(value - step))) }
  function inc() { onChange(clamp(value + step)); setInputVal(String(clamp(value + step))) }

  const btnBase = {
    width:        32,
    height:       32,
    flexShrink:   0,
    background:   "transparent",
    border:       `1px solid ${BORDER}`,
    borderRadius: 8,
    color:        GOLD,
    fontSize:     18,
    fontWeight:   700,
    lineHeight:   "1",
    cursor:       "pointer",
    display:      "flex",
    alignItems:   "center",
    justifyContent: "center",
    transition:   "background 0.15s, border-color 0.15s",
    userSelect:   "none",
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, width: "100%" }}>
      {/* Label */}
      <span style={{ color: MUTED, fontSize: 13, alignSelf: "flex-start" }}>{label}</span>

      {/* − input + */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, width: "100%" }}>
        <button
          onClick={dec}
          disabled={value <= min}
          style={{ ...btnBase, opacity: value <= min ? 0.35 : 1 }}
          onMouseEnter={e => { if (value > min) e.currentTarget.style.background = "rgba(245,197,66,0.12)" }}
          onMouseLeave={e => { e.currentTarget.style.background = "transparent" }}
        >−</button>

        <div style={{ flex: 1, position: "relative" }}>
          <input
            type="number"
            min={min}
            max={max}
            value={inputVal}
            onChange={handleChange}
            onFocus={() => setFocused(true)}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            style={{
              width:        "100%",
              boxSizing:    "border-box",
              background:   SURFACE,
              border:       `1px solid ${focused ? GOLD : BORDER}`,
              borderRadius: 8,
              color:        GOLD,
              fontWeight:   700,
              fontSize:     16,
              textAlign:    "center",
              padding:      "5px 4px",
              outline:      "none",
              transition:   "border-color 0.2s",
              /* Убираем стрелки браузера */
              MozAppearance:    "textfield",
              WebkitAppearance: "none",
            }}
          />
          {/* Единица измерения — поверх поля, справа */}
          <span style={{
            position:  "absolute",
            right:     8,
            top:       "50%",
            transform: "translateY(-50%)",
            color:     MUTED,
            fontSize:  12,
            pointerEvents: "none",
          }}>{unit}</span>
        </div>

        <button
          onClick={inc}
          disabled={value >= max}
          style={{ ...btnBase, opacity: value >= max ? 0.35 : 1 }}
          onMouseEnter={e => { if (value < max) e.currentTarget.style.background = "rgba(245,197,66,0.12)" }}
          onMouseLeave={e => { e.currentTarget.style.background = "transparent" }}
        >+</button>
      </div>
    </div>
  )
}
